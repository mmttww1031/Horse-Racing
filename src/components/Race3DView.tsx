import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  AlertTriangle,
  Camera,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Volume2,
  VolumeX,
  Wind,
  Zap,
} from 'lucide-react';
import {
  ActiveRaceConfig,
  CameraMode,
  LiveRaceTelemetry,
  RaceResult,
  ReplayData,
  ReplayFrame,
  getGoingLabel,
  getRaceClassLabel,
  getWeatherLabel,
} from '../types/game';
import { buildRacecourse3D, BuiltTrack } from '../engine/trackGeometry';
import {
  ArticulatedHorseRig,
  buildArticulatedHorse,
  updateHorseAnimation,
} from '../engine/horseModel';
import {
  PlayerInputState,
  RACE_PACING_SCALE,
  WHIP_COOLDOWN_SEC,
  createRaceSimulation,
  finalizeRaceResult,
  stepRaceSimulation,
} from '../engine/racePhysics';
import { RaceAudioEngine } from '../engine/audioEngine';

interface Race3DViewProps {
  config: ActiveRaceConfig;
  replayData?: ReplayData | null;
  onComplete: (result: RaceResult, replay: ReplayData) => void;
  onAbort: () => void;
}

const PACE_LABELS = ['留力', '均速', '推騎', '全力衝刺'];

// Module-scope reusable math helpers (Zero-GC per frame)
const _pos = new THREE.Vector3();
const _fwd = new THREE.Vector3();
const _right = new THREE.Vector3();
const _screenRight = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _camTargetPos = new THREE.Vector3();
const _camLookTarget = new THREE.Vector3();
const _curLook = new THREE.Vector3();
const _tmpCurvPos = new THREE.Vector3();
const _tmpCurvFwd = new THREE.Vector3();
const _tmpCurvRight = new THREE.Vector3();
const _tvAnchorPos = new THREE.Vector3();
const _tvAnchorFwd = new THREE.Vector3();
const _tvAnchorRight = new THREE.Vector3();
const _tvCenterPos = new THREE.Vector3();

function formatClock(sec: number): string {
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  return `${mins > 0 ? `${mins}:` : '0:'}${rem < 10 ? '0' : ''}${rem.toFixed(1)}`;
}

export const Race3DView: React.FC<Race3DViewProps> = ({
  config,
  replayData = null,
  onComplete,
  onAbort,
}) => {
  const isReplay = Boolean(replayData);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const mountRef = useRef<HTMLDivElement | null>(null);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const [contextLost, setContextLost] = useState(false);
  const [hudHidden, setHudHidden] = useState(false);
  const [muted, setMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(() => {
    if (typeof document === 'undefined') return false;
    const doc = document as Document & { webkitFullscreenElement?: Element | null };
    return Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
  });
  const [crouchToggled, setCrouchToggled] = useState(false);
  const [steerUiState, setSteerUiState] = useState<'left' | 'right' | null>(null);
  const [minimapPath, setMinimapPath] = useState<string>('');
  const [minimapBounds, setMinimapBounds] = useState({ minX: -100, maxX: 100, minZ: -100, maxZ: 100 });
  const [minimapHighlights, setMinimapHighlights] = useState<{ d: string; color: string }[]>([]);
  const [minimapFinish, setMinimapFinish] = useState<{ x: number; z: number } | null>(null);
  const [elevSparkPath, setElevSparkPath] = useState<string>('');
  const [elevSparkDot, setElevSparkDot] = useState<{ x: number; y: number; slopePct: number }>({
    x: 0,
    y: 22,
    slopePct: 0,
  });
  const [minimapDots, setMinimapDots] = useState<{ x: number; z: number; isPlayer: boolean; color: string }[]>([]);

  // Replay playback UI & mutable engine refs
  const defaultPlayerIdx = Math.max(0, config.runners.findIndex((r) => r.isPlayer));
  const [replayPaused, setReplayPaused] = useState(false);
  const [replaySpeed, setReplaySpeed] = useState<0.5 | 1 | 2>(1);
  const [replayTimeUi, setReplayTimeUi] = useState(0);
  const [replayFocusIdx, setReplayFocusIdx] = useState(defaultPlayerIdx);
  const replayPausedRef = useRef(false);
  const replaySpeedRef = useRef<number>(1);
  const replayTimeRef = useRef(0);
  const replayFocusIdxRef = useRef(defaultPlayerIdx);

  const inputRef = useRef<PlayerInputState>({
    steer: 0,
    paceUp: false,
    paceDown: false,
    crouch: false,
    whipTrigger: false,
    gateTrigger: false,
  });
  const keysHeldRef = useRef<{
    left: boolean;
    right: boolean;
    shift: boolean;
    crouchToggle: boolean;
    analogSteer: number | null; // For smooth mobile thumb-slide steering!
  }>({
    left: false,
    right: false,
    shift: false,
    crouchToggle: false,
    analogSteer: null,
  });
  const cameraModeRef = useRef<CameraMode>(replayData ? 'tv_director' : 'tactical');
  const audioRef = useRef<RaceAudioEngine | null>(null);

  const [telemetry, setTelemetry] = useState<LiveRaceTelemetry>(() => ({
    phase: replayData ? 'racing' : 'countdown',
    countdownVal: 3,
    gateCursor: 0.5,
    gateBreakGrade: null,
    elapsedSec: 0,
    distanceCoveredM: 0,
    distanceRemainingM: config.offer.distance,
    totalDistanceM: config.offer.distance,
    position: 1,
    fieldSize: config.runners.length,
    speedKmh: 0,
    staminaPct: 100,
    anaerobicReservePct: 100,
    paceLevel: 1,
    isDrafting: false,
    isBoxedIn: false,
    isCrouching: false,
    laneNormalized: 0.5,
    whipCooldownPct: 0,
    whipSweetSpot: true,
    whipCount: 0,
    whipWarning: false,
    minorBumpCount: 0,
    severeInterferenceCount: 0,
    cameraMode: replayData ? 'tv_director' : 'tactical',
    calloutText: replayData
      ? '電視直播重播：自動切換多機位鏡頭，亦可調節倍速與跟拍馬匹'
      : '各駒已入閘，準備 3、2、1 倒數開閘！',
    standings: [],
  }));

  useEffect(() => {
    const syncFs = () => {
      const doc = document as Document & { webkitFullscreenElement?: Element | null };
      setIsFullscreen(Boolean(doc.fullscreenElement || doc.webkitFullscreenElement));
    };
    syncFs();
    document.addEventListener('fullscreenchange', syncFs);
    document.addEventListener('webkitfullscreenchange', syncFs);
    return () => {
      document.removeEventListener('fullscreenchange', syncFs);
      document.removeEventListener('webkitfullscreenchange', syncFs);
    };
  }, []);

  const toggleFullscreen = async () => {
    try {
      const doc = document as Document & {
        webkitFullscreenElement?: Element | null;
        webkitExitFullscreen?: () => Promise<void>;
      };
      const el = (document.documentElement || rootRef.current) as HTMLElement & {
        webkitRequestFullscreen?: () => Promise<void>;
      };
      if (!doc.fullscreenElement && !doc.webkitFullscreenElement) {
        if (el.requestFullscreen) {
          await el.requestFullscreen();
        } else if (el.webkitRequestFullscreen) {
          await el.webkitRequestFullscreen();
        }
      } else {
        if (doc.exitFullscreen) {
          await doc.exitFullscreen();
        } else if (doc.webkitExitFullscreen) {
          await doc.webkitExitFullscreen();
        }
      }
    } catch {
      // Ignore browser permission restrictions cleanly
    }
  };

  const cycleCamera = () => {
    const order: CameraMode[] = ['tactical', 'tv_director', 'chase', 'jockey', 'broadcast'];
    cameraModeRef.current = order[(order.indexOf(cameraModeRef.current) + 1) % order.length];
  };

  const toggleMute = () => {
    audioRef.current?.resume();
    setMuted((prev) => {
      const next = !prev;
      audioRef.current?.setMuted(next);
      return next;
    });
  };

  const toggleCrouch = () => {
    audioRef.current?.resume();
    setCrouchToggled((prev) => {
      const next = !prev;
      keysHeldRef.current.crouchToggle = next;
      return next;
    });
  };

  // Multi-touch safe pointer handlers for Left / Right mobile thumb steering
  const setSteerLeft = (active: boolean) => {
    keysHeldRef.current.left = active;
    if (active) {
      keysHeldRef.current.right = false;
      setSteerUiState('left');
    } else if (!keysHeldRef.current.right) {
      setSteerUiState(null);
    }
  };
  const setSteerRight = (active: boolean) => {
    keysHeldRef.current.right = active;
    if (active) {
      keysHeldRef.current.left = false;
      setSteerUiState('right');
    } else if (!keysHeldRef.current.left) {
      setSteerUiState(null);
    }
  };

  // Smooth thumb-slide steering across the entire left steer pad!
  const steerPadRef = useRef<HTMLDivElement | null>(null);
  const handleSteerPadPointer = (e: React.PointerEvent<HTMLDivElement> | null, isDownOrMove: boolean) => {
    audioRef.current?.resume();
    if (!isDownOrMove || !e) {
      keysHeldRef.current.analogSteer = null;
      keysHeldRef.current.left = false;
      keysHeldRef.current.right = false;
      setSteerUiState(null);
      return;
    }
    const el = steerPadRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const norm = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1; // -1 .. +1
    const clamped = Math.max(-1, Math.min(1, norm * 1.35));
    keysHeldRef.current.analogSteer = Math.abs(clamped) < 0.12 ? 0 : clamped;
    setSteerUiState(clamped < -0.12 ? 'left' : clamped > 0.12 ? 'right' : null);
  };

  const triggerPrimaryAction = () => {
    audioRef.current?.resume();
    if (telemetry.phase === 'countdown' || telemetry.phase === 'gate_ready') {
      inputRef.current.gateTrigger = true;
    } else if (telemetry.phase === 'racing') {
      inputRef.current.whipTrigger = true;
    }
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      const probeCanvas = document.createElement('canvas');
      const gl = probeCanvas.getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = config.course.isNight ? 1.12 : 1.04;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth, container.clientHeight);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const handleContextRestored = () => setContextLost(false);
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    const scene = new THREE.Scene();
    const isRain =
      config.weather === 'light_rain' ||
      config.weather === 'heavy_rain' ||
      config.weather === 'night_rain';
    const isHeavyRain = config.weather === 'heavy_rain';
    const isNight =
      config.course.isNight || config.weather === 'night_clear' || config.weather === 'night_rain';

    const fogColorHex = isNight
      ? 0x131d30
      : isHeavyRain
      ? 0x5c6973
      : isRain
      ? 0x8295a2
      : config.course.sceneryStyle === 'longchamp'
      ? 0xe6c99e
      : 0xdceaf5;

    scene.background = new THREE.Color(fogColorHex);
    scene.fog = new THREE.FogExp2(
      fogColorHex,
      isHeavyRain ? 0.0028 : isRain ? 0.0018 : isNight ? 0.0011 : 0.00032
    );

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envRT = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    pmremGenerator.dispose();

    // Rich Broadcast Outdoor Lighting (Warm Golden Sun + Cool Sky Fill + Dramatic Back Rim)
    const hemiLight = new THREE.HemisphereLight(
      isNight ? 0x45608c : isRain ? 0xa5bac9 : 0xcce8ff,
      isNight ? 0x163820 : 0x2f5f2e,
      isNight ? 0.72 : isRain ? 0.92 : 0.74
    );
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(
      isNight ? 0xfff0d0 : isRain ? 0xdce7f0 : 0xfff1cf,
      isNight ? 1.75 : isRain ? 1.25 : 2.35
    );
    keyLight.position.set(110, 155, 85);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.width = isSoftwareGl ? 1024 : 2048;
    keyLight.shadow.mapSize.height = isSoftwareGl ? 1024 : 2048;
    keyLight.shadow.camera.near = 10;
    keyLight.shadow.camera.far = 360;
    const d = 52;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);
    scene.add(keyLight.target);

    const rimLight = new THREE.DirectionalLight(isNight ? 0x90beff : 0xd6ecff, isNight ? 0.85 : 0.55);
    rimLight.position.set(-90, 65, -80);
    scene.add(rimLight);

    const camera = new THREE.PerspectiveCamera(
      58,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.2,
      2400
    );

    // Build 3D Track & Articulated Thoroughbreds
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const builtTrack: BuiltTrack = buildRacecourse3D(
      config.course,
      config.offer.distance,
      config.weather,
      config.going,
      maxAniso
    );
    scene.add(builtTrack.group);

    const miniPts = builtTrack.getMinimapPoints();
    if (miniPts.length > 0) {
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      miniPts.forEach((p) => {
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.z < minZ) minZ = p.z;
        if (p.z > maxZ) maxZ = p.z;
      });
      const pad = 28;
      setMinimapBounds({ minX: minX - pad, maxX: maxX + pad, minZ: minZ - pad, maxZ: maxZ + pad });
      setMinimapPath(
        miniPts.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.z.toFixed(1)}`).join(' ') + ' Z'
      );
      const hi: { d: string; color: string }[] = [];
      for (let i = 0; i < miniPts.length; i++) {
        const p = miniPts[i];
        const pNext = miniPts[(i + 1) % miniPts.length];
        if (Math.abs(p.slope) > 0.014 || p.curvature > 0.0062) {
          hi.push({
            d: `M ${p.x.toFixed(1)} ${p.z.toFixed(1)} L ${pNext.x.toFixed(1)} ${pNext.z.toFixed(1)}`,
            color: p.slope > 0.014 ? '#E05A47' : p.slope < -0.014 ? '#4BB584' : '#E5B24C',
          });
        }
      }
      setMinimapHighlights(hi);
      setMinimapFinish(builtTrack.getMinimapPos(config.offer.distance, config.course.trackWidthM * 0.5));

      const eMin = Math.min(-0.8, builtTrack.profile.minElevM);
      const eMax = Math.max(1.2, builtTrack.profile.maxElevM);
      const eSpan = Math.max(2.0, eMax - eMin);
      const sparkCoords: string[] = [];
      const sparkSamples = 48;
      for (let s = 0; s <= sparkSamples; s++) {
        const frac = s / sparkSamples;
        const distM = frac * config.offer.distance;
        const u = builtTrack.profile.finishU - (config.offer.distance - distM) / config.course.circumferenceM;
        const sp = builtTrack.profile.sampleAtU(u);
        const sx = frac * 180;
        const sy = 26 - ((sp.y - eMin) / eSpan) * 20;
        sparkCoords.push(`${s === 0 ? 'M' : 'L'} ${sx.toFixed(1)} ${sy.toFixed(1)}`);
      }
      setElevSparkPath(sparkCoords.join(' '));
    }

    const horseRigs: ArticulatedHorseRig[] = config.runners.map((runner) => {
      const rig = buildArticulatedHorse(runner);
      scene.add(rig.root);
      return rig;
    });

    // --- High-Speed Wind / Speed Streaks around Camera during Sprints! ---
    const streakCount = 46;
    const streakGeo = new THREE.BufferGeometry();
    const streakPos = new Float32Array(streakCount * 6); // 2 vertices per line segment
    const streakData = Array.from({ length: streakCount }, () => ({
      angle: Math.random() * Math.PI * 2,
      radius: 2.6 + Math.random() * 4.5,
      zOff: Math.random() * 24,
    }));
    streakGeo.setAttribute('position', new THREE.BufferAttribute(streakPos, 3));
    const streakMat = new THREE.LineBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    });
    const speedStreaks = new THREE.LineSegments(streakGeo, streakMat);
    speedStreaks.frustumCulled = false;
    scene.add(speedStreaks);

    // --- Dynamic 3D Rain Particles ---
    let rainPoints: THREE.Points | null = null;
    let rainGeo: THREE.BufferGeometry | null = null;
    let rainMat: THREE.PointsMaterial | null = null;
    const rainCount = isHeavyRain ? 950 : isRain ? 450 : 0;
    if (rainCount > 0) {
      rainGeo = new THREE.BufferGeometry();
      const rPos = new Float32Array(rainCount * 3);
      for (let i = 0; i < rainCount; i++) {
        rPos[i * 3] = (Math.random() - 0.5) * 70;
        rPos[i * 3 + 1] = Math.random() * 28;
        rPos[i * 3 + 2] = (Math.random() - 0.5) * 70;
      }
      rainGeo.setAttribute('position', new THREE.BufferAttribute(rPos, 3));
      rainMat = new THREE.PointsMaterial({
        color: 0xdbeaf7,
        size: isHeavyRain ? 0.24 : 0.16,
        transparent: true,
        opacity: isHeavyRain ? 0.68 : 0.45,
        depthWrite: false,
      });
      rainPoints = new THREE.Points(rainGeo, rainMat);
      rainPoints.frustumCulled = false;
      scene.add(rainPoints);
    }

    // --- Richer Turf / Dirt / Mud Hoof Kickback Spray ---
    const sprayCount = 210;
    const sprayGeo = new THREE.BufferGeometry();
    const sprayPos = new Float32Array(sprayCount * 3);
    const sprayVel = new Float32Array(sprayCount * 3);
    const sprayLife = new Float32Array(sprayCount);
    for (let i = 0; i < sprayCount; i++) {
      sprayPos[i * 3 + 1] = -999;
      sprayLife[i] = 0;
    }
    sprayGeo.setAttribute('position', new THREE.BufferAttribute(sprayPos, 3));
    const sprayCanvas = document.createElement('canvas');
    sprayCanvas.width = 64;
    sprayCanvas.height = 64;
    const spCtx = sprayCanvas.getContext('2d')!;
    const spGrad = spCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
    spGrad.addColorStop(0, 'rgba(255,255,255,1)');
    spGrad.addColorStop(0.55, 'rgba(255,255,255,0.75)');
    spGrad.addColorStop(1, 'rgba(255,255,255,0)');
    spCtx.fillStyle = spGrad;
    spCtx.fillRect(0, 0, 64, 64);
    const sprayTex = new THREE.CanvasTexture(sprayCanvas);

    const sprayColor =
      config.course.surface === 'dirt'
        ? isRain || config.going === 'muddy_dirt'
          ? 0x6b4728
          : 0xb87e48
        : isRain
        ? 0xdcebf7
        : 0x2f752b;
    const sprayMat = new THREE.PointsMaterial({
      color: sprayColor,
      map: sprayTex,
      size: config.course.surface === 'dirt' ? 0.54 : 0.36,
      transparent: true,
      opacity: 0.85,
      alphaTest: 0.04,
      depthWrite: false,
    });
    const sprayPoints = new THREE.Points(sprayGeo, sprayMat);
    sprayPoints.frustumCulled = false;
    scene.add(sprayPoints);
    let sprayCursor = 0;

    const sim = replayData ? null : createRaceSimulation(config);
    const replayFrames: ReplayFrame[] = [];
    let lastReplaySampleSec = -1;
    let replayCursorIdx = 0;

    if (replayData) {
      cameraModeRef.current = 'tv_director';
      replayPausedRef.current = false;
      replaySpeedRef.current = 1;
      replayTimeRef.current = replayData.frames[0]?.t ?? 0;
      replayFocusIdxRef.current = defaultPlayerIdx;
      setReplayPaused(false);
      setReplaySpeed(1);
      setReplayTimeUi(replayTimeRef.current);
      setReplayFocusIdx(defaultPlayerIdx);
    } else {
      cameraModeRef.current = 'tactical';
    }

    const audio = new RaceAudioEngine();
    audio.init(isRain);
    audio.resume();
    audioRef.current = audio;

    // Guarantee Web Audio unlocks immediately on the very first touch/click anywhere on screen
    const unlockAudioOnGesture = () => {
      audio.resume();
    };
    window.addEventListener('pointerdown', unlockAudioOnGesture, { passive: true });
    window.addEventListener('touchstart', unlockAudioOnGesture, { passive: true });

    let gateOpenProgress = replayData ? 1 : 0;
    if (replayData) {
      const swingAngle = Math.PI * 0.48;
      builtTrack.gateDoors.forEach((door) => {
        door.rotation.y = (door.userData.side as number) * swingAngle;
      });
    }
    let finishedDispatched = false;
    let hudTimer = 0;
    let camInitialized = false;
    let lastCamMode: CameraMode = cameraModeRef.current;
    let lastTvShotId = -1;

    const sampleCurvSlope = (distM: number, laneM: number) =>
      builtTrack.sampleAtRaceDistance(distM, laneM, _tmpCurvPos, _tmpCurvFwd, _tmpCurvRight);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const onKeyDown = (e: KeyboardEvent) => {
      audio.resume();
      if (e.code === 'KeyF') {
        void toggleFullscreen();
        return;
      }
      if (e.code === 'KeyC') {
        cycleCamera();
        return;
      }
      if (e.code === 'KeyH') {
        setHudHidden((c) => !c);
        return;
      }
      if (e.code === 'KeyM') {
        toggleMute();
        return;
      }
      if (replayData) {
        if (e.code === 'Space') {
          e.preventDefault();
          const nextP = !replayPausedRef.current;
          replayPausedRef.current = nextP;
          setReplayPaused(nextP);
        }
        return;
      }
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') setSteerLeft(true);
      if (e.code === 'ArrowRight' || e.code === 'KeyD') setSteerRight(true);
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') keysHeldRef.current.shift = true;
      if (e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        inputRef.current.paceUp = true;
      }
      if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        e.preventDefault();
        inputRef.current.paceDown = true;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        if (sim && (sim.phase === 'countdown' || sim.phase === 'gate_ready')) {
          inputRef.current.gateTrigger = true;
        } else if (sim && sim.phase === 'racing') {
          inputRef.current.whipTrigger = true;
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') setSteerLeft(false);
      if (e.code === 'ArrowRight' || e.code === 'KeyD') setSteerRight(false);
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') keysHeldRef.current.shift = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    const clock = new THREE.Clock();
    let frameId = 0;
    let unmounted = false;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (unmounted) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (unmounted) return;
      const dt = Math.min(0.05, clock.getDelta());

      // Reusable per-frame visual snapshot fields (shared cleanly between Live Sim and Instant Replay)
      let activePhase: LiveRaceTelemetry['phase'] = 'racing';
      let activeElapsedSec = 0;
      let activeWhipFlash = 0;
      let activeCollisionImpact = 0;
      let activeCalloutText = '';
      let focusRunnerIdx = defaultPlayerIdx;
      let focusRunnerDistM = 0;
      let focusRunnerSpeedMps = 0;
      let focusRunnerGallop = 0;
      let focusRunnerCrouch = false;
      let focusRunnerPaceLevel = 1;
      const runnerStatesForFrame: {
        distanceM: number;
        laneM: number;
        lateralVel: number;
        speedMps: number;
        gallopPhase: number;
        whipAnim: number;
        bumpRoll: number;
        isCrouching: boolean;
        paceLevel: number;
      }[] = new Array(config.runners.length);

      if (replayData && replayData.frames.length > 0) {
        const frames = replayData.frames;
        const maxT = frames[frames.length - 1].t;
        if (!replayPausedRef.current) {
          replayTimeRef.current = Math.min(
            maxT,
            replayTimeRef.current + dt * RACE_PACING_SCALE * replaySpeedRef.current
          );
          if (replayTimeRef.current >= maxT) {
            replayPausedRef.current = true;
            setReplayPaused(true);
            setReplayTimeUi(maxT);
          }
        }
        const t = replayTimeRef.current;
        if (replayCursorIdx >= frames.length - 1 || frames[replayCursorIdx].t > t) {
          replayCursorIdx = 0;
        }
        while (replayCursorIdx < frames.length - 2 && frames[replayCursorIdx + 1].t < t) {
          replayCursorIdx++;
        }
        const f0 = frames[replayCursorIdx];
        const f1 = frames[Math.min(frames.length - 1, replayCursorIdx + 1)];
        const span = Math.max(0.0001, f1.t - f0.t);
        const alpha = f0 === f1 ? 0 : Math.max(0, Math.min(1, (t - f0.t) / span));

        activeElapsedSec = t;
        activeWhipFlash = f0.whipFlash + (f1.whipFlash - f0.whipFlash) * alpha;
        activeCollisionImpact = f0.collisionImpact + (f1.collisionImpact - f0.collisionImpact) * alpha;
        activeCalloutText = f0.calloutText || f1.calloutText || '';
        focusRunnerIdx = Math.max(0, Math.min(config.runners.length - 1, replayFocusIdxRef.current));

        let minRunnerDistM = Infinity;
        for (let i = 0; i < config.runners.length; i++) {
          const s0 = f0.runners[i];
          const s1 = f1.runners[i] || s0;
          const distM = s0.distanceM + (s1.distanceM - s0.distanceM) * alpha;
          if (distM < minRunnerDistM) minRunnerDistM = distM;
          runnerStatesForFrame[i] = {
            distanceM: distM,
            laneM: s0.laneM + (s1.laneM - s0.laneM) * alpha,
            lateralVel: s0.lateralVel + (s1.lateralVel - s0.lateralVel) * alpha,
            speedMps: s0.speedMps + (s1.speedMps - s0.speedMps) * alpha,
            gallopPhase: s0.gallopPhase + (s1.gallopPhase - s0.gallopPhase) * alpha,
            whipAnim: s0.whipAnim + (s1.whipAnim - s0.whipAnim) * alpha,
            bumpRoll: s0.bumpRoll + (s1.bumpRoll - s0.bumpRoll) * alpha,
            isCrouching: alpha > 0.5 ? s1.isCrouching : s0.isCrouching,
            paceLevel: alpha > 0.5 ? s1.paceLevel : s0.paceLevel,
          };
        }
        builtTrack.updateStartGate(minRunnerDistM, dt);
      } else if (sim) {
        const playerSim = sim.runners.find((r) => r.runner.isPlayer)!;
        builtTrack.sampleAtRaceDistance(playerSim.distanceM, playerSim.laneM, _pos, _fwd, _right);
        _screenRight.crossVectors(_fwd, _up).normalize();
        const laneSign = _screenRight.dot(_right) >= 0 ? 1 : -1;

        const visualSteer =
          keysHeldRef.current.analogSteer !== null
            ? keysHeldRef.current.analogSteer
            : (keysHeldRef.current.right ? 1 : 0) - (keysHeldRef.current.left ? 1 : 0);
        inputRef.current.steer = visualSteer * laneSign;
        inputRef.current.crouch = keysHeldRef.current.shift || keysHeldRef.current.crouchToggle;

        stepRaceSimulation(sim, config, inputRef.current, dt, sampleCurvSlope, {
          onCountdownBeep: (isUrgent) => audio.playCountdownBeep(isUrgent),
          onGateOpen: () => audio.playGateBell(),
          onWhip: () => audio.playWhipCrack(),
          onPaceShift: (up) => audio.playPaceShift(up),
          onCollision: (severity) => audio.playCollisionBump(severity),
          onFinalStraight: () => audio.playFinalStraightCue(),
          onPlayerFinish: (pos) => audio.playFinishCheer(pos),
        });

        if (sim.phase !== 'countdown' && sim.phase !== 'gate_ready') {
          if (gateOpenProgress < 1) {
            gateOpenProgress = Math.min(1, gateOpenProgress + dt * 5.2);
            const swingAngle = gateOpenProgress * (Math.PI * 0.48);
            builtTrack.gateDoors.forEach((door) => {
              door.rotation.y = (door.userData.side as number) * swingAngle;
            });
          }
          let minRunnerDistM = Infinity;
          for (let i = 0; i < sim.runners.length; i++) {
            if (sim.runners[i].distanceM < minRunnerDistM) {
              minRunnerDistM = sim.runners[i].distanceM;
            }
          }
          builtTrack.updateStartGate(minRunnerDistM, dt);
        }

        // Capture accurate 20 Hz instant replay frames in memory only
        if (
          (sim.phase === 'racing' || sim.phase === 'photo_finish' || sim.phase === 'finished') &&
          (lastReplaySampleSec < 0 ||
            sim.elapsedSec - lastReplaySampleSec >= 0.05 ||
            sim.phase === 'finished')
        ) {
          lastReplaySampleSec = sim.elapsedSec;
          replayFrames.push({
            t: sim.elapsedSec,
            whipFlash: sim.lastWhipFlash,
            collisionImpact: sim.lastCollisionImpact,
            calloutText: sim.calloutTimer > 0 ? sim.calloutText : '',
            runners: sim.runners.map((r) => ({
              distanceM: r.distanceM,
              laneM: r.laneM,
              lateralVel: r.lateralVel,
              speedMps: r.speedMps,
              gallopPhase: r.gallopPhase,
              whipAnim: r.whipAnim,
              bumpRoll: r.bumpRoll,
              isCrouching: r.isCrouching,
              paceLevel: r.paceLevel,
            })),
          });
        }

        activePhase = sim.phase;
        activeElapsedSec = sim.elapsedSec;
        activeWhipFlash = sim.lastWhipFlash;
        activeCollisionImpact = sim.lastCollisionImpact;
        activeCalloutText = sim.calloutTimer > 0 ? sim.calloutText : '';
        focusRunnerIdx = defaultPlayerIdx;
        for (let i = 0; i < sim.runners.length; i++) {
          const rs = sim.runners[i];
          runnerStatesForFrame[i] = {
            distanceM: rs.distanceM,
            laneM: rs.laneM,
            lateralVel: rs.lateralVel,
            speedMps: rs.speedMps,
            gallopPhase: rs.gallopPhase,
            whipAnim: rs.whipAnim,
            bumpRoll: rs.bumpRoll,
            isCrouching: rs.isCrouching,
            paceLevel: rs.paceLevel,
          };
        }
      }

      const focusState = runnerStatesForFrame[focusRunnerIdx];
      focusRunnerDistM = focusState.distanceM;
      focusRunnerSpeedMps = focusState.speedMps;
      focusRunnerGallop = focusState.gallopPhase;
      focusRunnerCrouch = focusState.isCrouching;
      focusRunnerPaceLevel = focusState.paceLevel;

      let focusWorldX = 0;
      let focusWorldY = 0;
      let focusWorldZ = 0;
      let focusFwdX = 1;
      let focusFwdY = 0;
      let focusFwdZ = 0;
      let focusRightX = 0;
      let focusRightZ = 1;
      let focusCurv = 0;
      let focusVisLatVel = 0;

      for (let i = 0; i < config.runners.length; i++) {
        const rs = runnerStatesForFrame[i];
        const runnerMeta = config.runners[i];
        const rig = horseRigs[i];
        const { curvature, slope } = builtTrack.sampleAtRaceDistance(
          rs.distanceM,
          rs.laneM,
          _pos,
          _fwd,
          _right
        );

        _screenRight.crossVectors(_fwd, _up).normalize();
        const rLaneSign = _screenRight.dot(_right) >= 0 ? 1 : -1;
        const visLatVel = rs.lateralVel * rLaneSign;
        const effectiveVisLat = Math.abs(visLatVel) < 0.22 ? 0 : visLatVel;

        const steerYawOffset = runnerMeta.isPlayer
          ? THREE.MathUtils.clamp(-effectiveVisLat * 0.04, -0.24, 0.24)
          : THREE.MathUtils.clamp(-effectiveVisLat * 0.022, -0.1, 0.1);
        const baseYaw = Math.atan2(_fwd.x, _fwd.z);

        rig.root.position.copy(_pos);
        rig.root.rotation.set(0, baseYaw + steerYawOffset, 0);

        const speedNorm = Math.min(1, rs.speedMps / 21.0);
        const latBankScale = runnerMeta.isPlayer ? 0.046 : 0.022;
        const bankRad = THREE.MathUtils.clamp(
          effectiveVisLat * latBankScale +
            curvature * 2.4 * config.course.direction +
            rs.bumpRoll * rLaneSign,
          runnerMeta.isPlayer ? -0.32 : -0.24,
          runnerMeta.isPlayer ? 0.32 : 0.24
        );
        const slopeRad = Math.atan(slope);

        updateHorseAnimation(
          rig,
          rs.gallopPhase,
          speedNorm,
          rs.isCrouching,
          rs.paceLevel >= 2 && activePhase === 'racing',
          rs.whipAnim,
          bankRad,
          slopeRad,
          steerYawOffset * (runnerMeta.isPlayer ? 1.35 : 0.9)
        );

        const kickActive =
          activePhase === 'racing' &&
          (!replayData || !replayPausedRef.current) &&
          rs.speedMps > 8 &&
          Math.random() < (i === focusRunnerIdx ? 0.85 : 0.26);
        if (kickActive) {
          const k = sprayCursor % sprayCount;
          sprayCursor++;
          sprayPos[k * 3] = _pos.x - _fwd.x * 1.2 + (Math.random() - 0.5) * 0.65;
          sprayPos[k * 3 + 1] = _pos.y + 0.16;
          sprayPos[k * 3 + 2] = _pos.z - _fwd.z * 1.2 + (Math.random() - 0.5) * 0.65;
          sprayVel[k * 3] = -_fwd.x * 3.5 + (Math.random() - 0.5) * 1.6;
          sprayVel[k * 3 + 1] = 2.4 + Math.random() * 2.6;
          sprayVel[k * 3 + 2] = -_fwd.z * 3.5 + (Math.random() - 0.5) * 1.6;
          sprayLife[k] = 0.52;
        }

        if (i === focusRunnerIdx) {
          focusWorldX = _pos.x;
          focusWorldY = _pos.y;
          focusWorldZ = _pos.z;
          focusFwdX = _fwd.x;
          focusFwdY = _fwd.y;
          focusFwdZ = _fwd.z;
          focusRightX = _screenRight.x;
          focusRightZ = _screenRight.z;
          focusCurv = curvature;
          focusVisLatVel = visLatVel;
        }
      }

      keyLight.position.set(focusWorldX + 65, focusWorldY + 115, focusWorldZ + 55);
      keyLight.target.position.set(focusWorldX, focusWorldY, focusWorldZ);
      keyLight.target.updateMatrixWorld();

      // Update hoof kickback particles
      for (let i = 0; i < sprayCount; i++) {
        if (sprayLife[i] > 0) {
          sprayLife[i] -= dt;
          sprayVel[i * 3 + 1] -= 11.0 * dt;
          sprayPos[i * 3] += sprayVel[i * 3] * dt;
          sprayPos[i * 3 + 1] += sprayVel[i * 3 + 1] * dt;
          sprayPos[i * 3 + 2] += sprayVel[i * 3 + 2] * dt;
          if (sprayLife[i] <= 0) sprayPos[i * 3 + 1] = -999;
        }
      }
      sprayGeo.attributes.position.needsUpdate = true;

      // Update 3D Rain
      if (rainPoints && rainGeo) {
        const attr = rainGeo.attributes.position as THREE.BufferAttribute;
        const arr = attr.array as Float32Array;
        const fallSpeed = isHeavyRain ? 32 : 22;
        for (let i = 0; i < rainCount; i++) {
          arr[i * 3 + 1] -= fallSpeed * dt;
          arr[i * 3] += config.windSpeedMps * 0.4 * dt;
          if (arr[i * 3 + 1] < focusWorldY - 1) {
            arr[i * 3] = focusWorldX + (Math.random() - 0.5) * 62;
            arr[i * 3 + 1] = focusWorldY + 18 + Math.random() * 14;
            arr[i * 3 + 2] = focusWorldZ + (Math.random() - 0.5) * 62;
          }
        }
        attr.needsUpdate = true;
      }

      // --- Dynamic Adrenaline Racing Camera & Authentic Multi-Angle TV Broadcast Director ---
      const mode = cameraModeRef.current;
      const speedNorm = Math.min(1, focusRunnerSpeedMps / 22);
      const whipFovBoost = activeWhipFlash * 6.5;
      const paceFovBoost = focusRunnerPaceLevel === 3 ? 5.5 : focusRunnerPaceLevel === 2 ? 2.0 : 0;

      let tvShotId = -1;
      let tvFov = 36;
      if (mode === 'tv_director') {
        let packLeadDist = focusRunnerDistM;
        for (let i = 0; i < runnerStatesForFrame.length; i++) {
          if (runnerStatesForFrame[i].distanceM > packLeadDist) {
            packLeadDist = runnerStatesForFrame[i].distanceM;
          }
        }
        const totalRaceDist = config.offer.distance;
        const straightLen = config.course.straightLengthM;
        const remainFromLead = totalRaceDist - packLeadDist;
        const hasManualFocus = Boolean(replayData && focusRunnerIdx !== defaultPlayerIdx);
        const tvTargetDist = hasManualFocus
          ? focusRunnerDistM * 0.72 + packLeadDist * 0.28
          : Math.max(packLeadDist - 14, packLeadDist * 0.66 + focusRunnerDistM * 0.34);
        const trackMidLane = config.course.trackWidthM * 0.48;

        const straightMidCutoff = Math.max(195, straightLen - 95);
        if (packLeadDist < 120) {
          tvShotId = 0; // Gate break front-three-quarter angle
          tvFov = 38;
          builtTrack.sampleAtRaceDistance(
            52,
            config.course.trackWidthM + 5.5,
            _tvAnchorPos,
            _tvAnchorFwd,
            _tvAnchorRight
          );
          _camTargetPos.set(_tvAnchorPos.x, _tvAnchorPos.y + 3.8, _tvAnchorPos.z);
          builtTrack.sampleAtRaceDistance(
            Math.max(4, tvTargetDist + 6),
            trackMidLane,
            _tvCenterPos,
            _tvAnchorFwd,
            _tvAnchorRight
          );
          _camLookTarget.set(_tvCenterPos.x, _tvCenterPos.y + 1.45, _tvCenterPos.z);
        } else if (remainFromLead <= 125) {
          tvShotId = 1; // Outer-rail side-on parallel finish tracking camera
          tvFov = 38;
          const sideDist = hasManualFocus
            ? Math.min(totalRaceDist + 8, focusRunnerDistM)
            : Math.min(
                totalRaceDist + 8,
                Math.max(packLeadDist - 4, packLeadDist * 0.74 + focusRunnerDistM * 0.26)
              );
          builtTrack.sampleAtRaceDistance(
            sideDist,
            config.course.trackWidthM + 12.5,
            _tvAnchorPos,
            _tvAnchorFwd,
            _tvAnchorRight
          );
          _camTargetPos.set(_tvAnchorPos.x, _tvAnchorPos.y + 3.6, _tvAnchorPos.z);
          builtTrack.sampleAtRaceDistance(
            sideDist,
            trackMidLane,
            _tvCenterPos,
            _tvAnchorFwd,
            _tvAnchorRight
          );
          _camLookTarget.set(_tvCenterPos.x, _tvCenterPos.y + 1.35, _tvCenterPos.z);
        } else if (remainFromLead <= straightLen + 90 && remainFromLead > straightMidCutoff) {
          tvShotId = 2; // Classic head-on telephoto down the home straight
          tvFov = 26;
          const headOnDist = totalRaceDist - Math.max(135, straightLen * 0.36);
          builtTrack.sampleAtRaceDistance(
            headOnDist,
            trackMidLane,
            _tvAnchorPos,
            _tvAnchorFwd,
            _tvAnchorRight
          );
          _camTargetPos.set(_tvAnchorPos.x, _tvAnchorPos.y + 5.4, _tvAnchorPos.z);
          builtTrack.sampleAtRaceDistance(
            tvTargetDist + 2,
            trackMidLane,
            _tvCenterPos,
            _tvAnchorFwd,
            _tvAnchorRight
          );
          _camLookTarget.set(_tvCenterPos.x, _tvCenterPos.y + 1.5, _tvCenterPos.z);
        } else if (remainFromLead <= straightMidCutoff && remainFromLead > 125) {
          tvShotId = 3; // Elevated grandstand gantry tracking the home straight sprint
          tvFov = 34;
          builtTrack.sampleAtRaceDistance(
            tvTargetDist + 10,
            config.course.trackWidthM + 10.5,
            _tvAnchorPos,
            _tvAnchorFwd,
            _tvAnchorRight
          );
          _camTargetPos.set(_tvAnchorPos.x, _tvAnchorPos.y + 11.5, _tvAnchorPos.z);
          builtTrack.sampleAtRaceDistance(
            tvTargetDist + 3,
            trackMidLane,
            _tvCenterPos,
            _tvAnchorFwd,
            _tvAnchorRight
          );
          _camLookTarget.set(_tvCenterPos.x, _tvCenterPos.y + 1.35, _tvCenterPos.z);
        } else if (Math.floor(activeElapsedSec / 7.2) % 2 === 0) {
          tvShotId = 4; // Infield telephoto pan across backstretch / turns
          tvFov = 31;
          builtTrack.sampleAtRaceDistance(
            tvTargetDist + 7,
            -11.5,
            _tvAnchorPos,
            _tvAnchorFwd,
            _tvAnchorRight
          );
          _camTargetPos.set(_tvAnchorPos.x, _tvAnchorPos.y + 6.2, _tvAnchorPos.z);
          builtTrack.sampleAtRaceDistance(
            tvTargetDist + 3,
            trackMidLane,
            _tvCenterPos,
            _tvAnchorFwd,
            _tvAnchorRight
          );
          _camLookTarget.set(_tvCenterPos.x, _tvCenterPos.y + 1.35, _tvCenterPos.z);
        } else {
          tvShotId = 5; // Outer apron camera car tracking alongside the field
          tvFov = 39;
          builtTrack.sampleAtRaceDistance(
            tvTargetDist - 5,
            config.course.trackWidthM + 8.5,
            _tvAnchorPos,
            _tvAnchorFwd,
            _tvAnchorRight
          );
          _camTargetPos.set(_tvAnchorPos.x, _tvAnchorPos.y + 4.6, _tvAnchorPos.z);
          builtTrack.sampleAtRaceDistance(
            tvTargetDist + 10,
            trackMidLane,
            _tvCenterPos,
            _tvAnchorFwd,
            _tvAnchorRight
          );
          _camLookTarget.set(_tvCenterPos.x, _tvCenterPos.y + 1.4, _tvCenterPos.z);
        }
      }

      const targetFov =
        mode === 'tv_director'
          ? tvFov
          : mode === 'jockey'
          ? 65 + speedNorm * 11 + whipFovBoost
          : mode === 'tactical'
          ? 60 + speedNorm * 9 + paceFovBoost * 0.65 + whipFovBoost * 0.75
          : mode === 'broadcast'
          ? 44
          : 57 + speedNorm * 12 + paceFovBoost + whipFovBoost;

      const isTvCut =
        mode !== lastCamMode || (mode === 'tv_director' && tvShotId !== lastTvShotId);
      lastCamMode = mode;
      lastTvShotId = tvShotId;

      if (!camInitialized || isTvCut) {
        camera.fov = targetFov;
      } else {
        camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 5.5, dt);
      }
      camera.updateProjectionMatrix();

      const gallopBob =
        activePhase === 'racing' ? Math.sin(focusRunnerGallop) * 0.045 * speedNorm : 0;

      if (mode === 'tv_director') {
        // _camTargetPos and _camLookTarget are already populated above
      } else if (mode === 'chase') {
        const backDist = 5.15 - speedNorm * 0.65 - activeWhipFlash * 0.35;
        const height = 2.25 + (focusRunnerCrouch ? -0.22 : 0) + gallopBob;
        _camTargetPos.set(
          focusWorldX - focusFwdX * backDist + focusRightX * (focusVisLatVel * 0.06),
          focusWorldY + height,
          focusWorldZ - focusFwdZ * backDist + focusRightZ * (focusVisLatVel * 0.06)
        );
        _camLookTarget.set(
          focusWorldX + focusFwdX * 18 + focusRightX * (focusVisLatVel * 0.22),
          focusWorldY + 1.55 + focusFwdY * 7,
          focusWorldZ + focusFwdZ * 18 + focusRightZ * (focusVisLatVel * 0.22)
        );
      } else if (mode === 'tactical') {
        const backDist = 6.75 - speedNorm * 0.55 - activeWhipFlash * 0.25;
        const height = 3.55 + gallopBob * 0.65;
        _camTargetPos.set(
          focusWorldX - focusFwdX * backDist + focusRightX * (focusVisLatVel * 0.045),
          focusWorldY + height,
          focusWorldZ - focusFwdZ * backDist + focusRightZ * (focusVisLatVel * 0.045)
        );
        _camLookTarget.set(
          focusWorldX + focusFwdX * 17.5 + focusRightX * (focusVisLatVel * 0.16),
          focusWorldY + 1.35 + focusFwdY * 6.5,
          focusWorldZ + focusFwdZ * 17.5 + focusRightZ * (focusVisLatVel * 0.16)
        );
      } else if (mode === 'jockey') {
        _camTargetPos.set(
          focusWorldX - focusFwdX * 1.9 + focusRightX * 0.5,
          focusWorldY + 2.08 + gallopBob * 1.3,
          focusWorldZ - focusFwdZ * 1.9 + focusRightZ * 0.5
        );
        _camLookTarget.set(
          focusWorldX + focusFwdX * 26,
          focusWorldY + 1.65,
          focusWorldZ + focusFwdZ * 26
        );
      } else {
        _camTargetPos.set(
          focusWorldX - focusFwdX * 3.0 + focusRightX * 14.5,
          focusWorldY + 5.8,
          focusWorldZ - focusFwdZ * 3.0 + focusRightZ * 14.5
        );
        _camLookTarget.set(
          focusWorldX + focusFwdX * 8,
          focusWorldY + 1.4,
          focusWorldZ + focusFwdZ * 8
        );
      }

      if (!camInitialized || isTvCut) {
        camera.position.copy(_camTargetPos);
        _curLook.copy(_camLookTarget);
        camInitialized = true;
      } else {
        const isSideFinishCam = mode === 'tv_director' && tvShotId === 1;
        const dampLambda = isSideFinishCam ? 22 : mode === 'jockey' ? 14 : mode === 'tv_director' ? 8.5 : 9.5;
        const lookLambda = isSideFinishCam ? 22 : mode === 'tv_director' ? 9.0 : 12;
        camera.position.x = THREE.MathUtils.damp(camera.position.x, _camTargetPos.x, dampLambda, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _camTargetPos.y, dampLambda, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _camTargetPos.z, dampLambda, dt);

        _curLook.x = THREE.MathUtils.damp(_curLook.x, _camLookTarget.x, lookLambda, dt);
        _curLook.y = THREE.MathUtils.damp(_curLook.y, _camLookTarget.y, lookLambda, dt);
        _curLook.z = THREE.MathUtils.damp(_curLook.z, _camLookTarget.z, lookLambda, dt);
      }
      camera.lookAt(_curLook);
      if (mode === 'chase' || mode === 'tactical') {
        const rollMult = mode === 'tactical' ? 0.5 : 1.0;
        const bumpShake =
          activeCollisionImpact > 0.02
            ? Math.sin(activeElapsedSec * 62) * activeCollisionImpact * 0.028
            : 0;
        const camRoll = THREE.MathUtils.clamp(
          (-focusVisLatVel * 0.008 - focusCurv * 1.2 * config.course.direction) * rollMult +
            bumpShake,
          -0.085,
          0.085
        );
        camera.rotation.z += camRoll;
      }

      // --- Update 3D Peripheral Speed Wind Streaks ---
      const streakIntensity =
        activePhase === 'racing' &&
        mode !== 'broadcast' &&
        mode !== 'tv_director' &&
        (!replayData || !replayPausedRef.current)
          ? Math.max(0, (focusRunnerSpeedMps - 16.2) / 4.2) + activeWhipFlash * 0.45
          : 0;
      streakMat.opacity = Math.min(0.42, streakIntensity * 0.34);
      if (streakMat.opacity > 0.01) {
        const sArr = (streakGeo.attributes.position as THREE.BufferAttribute).array as Float32Array;
        const streakSpeed = 38 + focusRunnerSpeedMps * 2.2;
        const streakLen = 2.4 + streakIntensity * 2.6;
        for (let i = 0; i < streakCount; i++) {
          const sd = streakData[i];
          sd.zOff -= streakSpeed * dt;
          if (sd.zOff < -2) {
            sd.zOff = 20 + Math.random() * 8;
            sd.angle = Math.random() * Math.PI * 2;
            sd.radius = 2.4 + Math.random() * 4.2;
          }
          const rx = Math.cos(sd.angle) * sd.radius;
          const ry = Math.sin(sd.angle) * (sd.radius * 0.55) + 1.6;
          const baseX = focusWorldX + focusRightX * rx + focusFwdX * sd.zOff;
          const baseY = focusWorldY + ry;
          const baseZ = focusWorldZ + focusRightZ * rx + focusFwdZ * sd.zOff;
          sArr[i * 6] = baseX;
          sArr[i * 6 + 1] = baseY;
          sArr[i * 6 + 2] = baseZ;
          sArr[i * 6 + 3] = baseX - focusFwdX * streakLen;
          sArr[i * 6 + 4] = baseY - focusFwdY * streakLen;
          sArr[i * 6 + 5] = baseZ - focusFwdZ * streakLen;
        }
        streakGeo.attributes.position.needsUpdate = true;
      }

      let nearbyRivals = 0;
      for (let i = 0; i < runnerStatesForFrame.length; i++) {
        if (i !== focusRunnerIdx && Math.abs(runnerStatesForFrame[i].distanceM - focusRunnerDistM) < 9.5) {
          nearbyRivals++;
        }
      }

      const audioActive = replayData
        ? !replayPausedRef.current && replayTimeRef.current < replayData.durationSec - 0.1
        : sim!.phase === 'racing' || sim!.phase === 'photo_finish';

      audio.updateContinuous(
        dt,
        focusRunnerSpeedMps * 1.15,
        Math.min(1, focusRunnerDistM / config.offer.distance),
        config.course.surface,
        config.going,
        audioActive,
        nearbyRivals
      );

      renderer.render(scene, camera);

      hudTimer += dt;
      if (hudTimer >= 0.06 || (sim && sim.phase === 'finished')) {
        hudTimer = 0;

        if (replayData) {
          setReplayTimeUi(replayTimeRef.current);
          const rankedReplay = runnerStatesForFrame
            .map((rs, idx) => ({ rs, runner: config.runners[idx], idx }))
            .sort((a, b) => b.rs.distanceM - a.rs.distanceM);
          const leaderDist = rankedReplay[0].rs.distanceM;
          const focusRank = rankedReplay.findIndex((x) => x.idx === focusRunnerIdx) + 1;

          setTelemetry((prev) => ({
            ...prev,
            phase: 'racing',
            elapsedSec: activeElapsedSec,
            distanceCoveredM: Math.min(config.offer.distance, Math.round(focusRunnerDistM)),
            distanceRemainingM: Math.max(0, Math.round(config.offer.distance - focusRunnerDistM)),
            position: focusRank,
            speedKmh: Math.round(focusRunnerSpeedMps * 3.6),
            paceLevel: focusRunnerPaceLevel,
            isCrouching: focusRunnerCrouch,
            cameraMode: cameraModeRef.current,
            calloutText: activeCalloutText,
            standings: rankedReplay.slice(0, 5).map((x) => ({
              clothNumber: x.runner.clothNumber,
              name: x.runner.horse.name,
              isPlayer: x.runner.isPlayer,
              gapLengths: Number(((leaderDist - x.rs.distanceM) / 2.4).toFixed(1)),
              progress: Math.min(1, x.rs.distanceM / config.offer.distance),
              laneNorm: x.rs.laneM / config.course.trackWidthM,
              silkPrimary: x.runner.horse.silkPrimary,
            })),
          }));

          const fProg = Math.max(0, Math.min(1, focusRunnerDistM / Math.max(1, config.offer.distance)));
          const fU = builtTrack.profile.finishU - (config.offer.distance - focusRunnerDistM) / config.course.circumferenceM;
          const fElev = builtTrack.profile.sampleAtU(fU);
          const eMin = Math.min(-0.8, builtTrack.profile.minElevM);
          const eMax = Math.max(1.2, builtTrack.profile.maxElevM);
          const eSpan = Math.max(2.0, eMax - eMin);
          setElevSparkDot({
            x: fProg * 180,
            y: 26 - ((fElev.y - eMin) / eSpan) * 20,
            slopePct: Number((fElev.slope * 100).toFixed(1)),
          });

          setMinimapDots(
            runnerStatesForFrame.map((rs, idx) => {
              const mp = builtTrack.getMinimapPos(rs.distanceM, rs.laneM);
              const isFocus = idx === focusRunnerIdx;
              return {
                x: mp.x,
                z: mp.z,
                isPlayer: isFocus,
                color: isFocus ? '#DFBE72' : config.runners[idx].horse.silkPrimary,
              };
            })
          );
        } else if (sim) {
          const playerSim = sim.runners.find((r) => r.runner.isPlayer)!;
          const ranked = [...sim.runners].sort((a, b) =>
            a.finished && b.finished ? a.finishTime - b.finishTime : b.distanceM - a.distanceM
          );
          const leaderDist = ranked[0].distanceM;
          const playerRank = ranked.findIndex((r) => r.runner.isPlayer) + 1;

          setTelemetry({
            phase: sim.phase,
            countdownVal: Math.max(0, Math.ceil(sim.countdownTimer)),
            gateCursor: sim.gateCursor,
            gateBreakGrade: sim.gateBreakGrade,
            elapsedSec: sim.elapsedSec,
            distanceCoveredM: Math.min(config.offer.distance, Math.round(playerSim.distanceM)),
            distanceRemainingM: Math.max(0, Math.round(config.offer.distance - playerSim.distanceM)),
            totalDistanceM: config.offer.distance,
            position: playerRank,
            fieldSize: sim.runners.length,
            speedKmh: Math.round(playerSim.speedMps * 3.6),
            staminaPct: Math.round(playerSim.stamina),
            anaerobicReservePct: Math.round(playerSim.anaerobic),
            paceLevel: playerSim.paceLevel,
            isDrafting: playerSim.isDrafting,
            isBoxedIn: playerSim.isBoxedIn,
            isCrouching: playerSim.isCrouching,
            laneNormalized: Math.max(0, Math.min(1, playerSim.laneM / config.course.trackWidthM)),
            whipCooldownPct: Math.min(100, Math.round((playerSim.whipCooldown / WHIP_COOLDOWN_SEC) * 100)),
            whipSweetSpot: playerSim.whipCooldown <= 0.14,
            whipCount: playerSim.whipCount,
            whipWarning: playerSim.whipWarning,
            minorBumpCount: playerSim.minorBumpCount,
            severeInterferenceCount: playerSim.severeInterferenceCount,
            cameraMode: cameraModeRef.current,
            calloutText: sim.calloutTimer > 0 ? sim.calloutText : '',
            standings: ranked.slice(0, 5).map((r) => ({
              clothNumber: r.runner.clothNumber,
              name: r.runner.horse.name,
              isPlayer: r.runner.isPlayer,
              gapLengths: Number(((leaderDist - r.distanceM) / 2.4).toFixed(1)),
              progress: Math.min(1, r.distanceM / config.offer.distance),
              laneNorm: r.laneM / config.course.trackWidthM,
              silkPrimary: r.runner.horse.silkPrimary,
            })),
          });

          const pProg = Math.max(0, Math.min(1, playerSim.distanceM / Math.max(1, config.offer.distance)));
          const pU = builtTrack.profile.finishU - (config.offer.distance - playerSim.distanceM) / config.course.circumferenceM;
          const pElev = builtTrack.profile.sampleAtU(pU);
          const eMin = Math.min(-0.8, builtTrack.profile.minElevM);
          const eMax = Math.max(1.2, builtTrack.profile.maxElevM);
          const eSpan = Math.max(2.0, eMax - eMin);
          setElevSparkDot({
            x: pProg * 180,
            y: 26 - ((pElev.y - eMin) / eSpan) * 20,
            slopePct: Number((pElev.slope * 100).toFixed(1)),
          });

          setMinimapDots(
            sim.runners.map((r) => {
              const mp = builtTrack.getMinimapPos(r.distanceM, r.laneM);
              return {
                x: mp.x,
                z: mp.z,
                isPlayer: r.runner.isPlayer,
                color: r.runner.isPlayer ? '#DFBE72' : r.runner.horse.silkPrimary,
              };
            })
          );
        }
      }

      if (sim && sim.phase === 'finished' && !finishedDispatched) {
        finishedDispatched = true;
        const result = finalizeRaceResult(sim, config);
        const replayPayload: ReplayData = {
          config,
          frames: replayFrames,
          durationSec: sim.elapsedSec,
        };
        window.setTimeout(() => {
          onCompleteRef.current(result, replayPayload);
        }, 400);
        return;
      }

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      unmounted = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointerdown', unlockAudioOnGesture);
      window.removeEventListener('touchstart', unlockAudioOnGesture);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      audio.dispose();
      builtTrack.dispose();
      horseRigs.forEach((r) => r.dispose());
      streakGeo.dispose();
      streakMat.dispose();
      sprayGeo.dispose();
      sprayTex.dispose();
      sprayMat.dispose();
      rainGeo?.dispose();
      rainMat?.dispose();
      envRT.dispose();
      renderer.dispose();
    };
  }, [config, replayData, defaultPlayerIdx]);

  const progressPct = Math.round(
    (telemetry.distanceCoveredM / Math.max(1, telemetry.totalDistanceM)) * 100
  );
  const isPreStart = !isReplay && (telemetry.phase === 'countdown' || telemetry.phase === 'gate_ready');

  return (
    <div ref={rootRef} className="relative w-full h-dvh overflow-hidden bg-[#081C15] select-none touch-none">
      {/* Isolated WebGL Canvas */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {contextLost && (
        <div className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-[#081C15] text-[#F5F2EA] p-6 text-center">
          <AlertTriangle className="w-10 h-10 text-[#C9A24B] mb-3" />
          <h2 className="text-xl font-serif-hk font-bold mb-2">3D 渲染內容暫時中斷</h2>
          <button
            onClick={onAbort}
            className="px-5 py-2.5 bg-[#C9A24B] text-[#081C15] font-semibold rounded-md"
          >
            返回賽程大廳
          </button>
        </div>
      )}

      {/* Compact Top Broadcast Bar with Extra-Large Remaining Distance Display */}
      <div className="absolute top-0 left-0 right-0 z-20 flex items-center justify-between gap-2 sm:gap-4 px-3 sm:px-5 py-2 bg-[#081C15]/92 border-b border-[#C9A24B]/35">
        <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
          {/* Rank Badge */}
          <div className="flex items-baseline gap-0.5 shrink-0 pr-2.5 sm:pr-3 border-r border-[#C9A24B]/25">
            <span className="font-mono-num text-xl sm:text-2xl font-bold text-[#DFBE72] leading-none">
              {telemetry.position}
            </span>
            <span className="font-mono-num text-[11px] text-[#B8C7BE]">/{telemetry.fieldSize}</span>
          </div>

          {/* Race Title & Time */}
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#F5F2EA] truncate">
              <span className="truncate">{config.offer.raceName}</span>
              <span className="hidden sm:inline text-[#C9A24B]">·</span>
              <span className="hidden sm:inline text-[#DFBE72] shrink-0">
                {getRaceClassLabel(config.offer.raceClass)}
              </span>
            </div>
            <div className="flex items-center gap-1.5 text-[11px] text-[#B8C7BE] truncate">
              <span className="font-mono-num text-[#F5F2EA]/90">{formatClock(telemetry.elapsedSec)}</span>
              <span className="hidden md:inline">· {config.course.name}</span>
              <span className="hidden lg:inline">
                · {getGoingLabel(config.going)} · {getWeatherLabel(config.weather)}
              </span>
            </div>
          </div>
        </div>

        {/* PROMINENT LARGE REMAINING DISTANCE READOUT (Always Crystal Clear on Mobile & Desktop!) */}
        <div className="flex items-center gap-3 sm:gap-4 shrink-0">
          <div
            className={`flex items-baseline gap-1.5 px-3 py-1 rounded-md border ${
              telemetry.distanceRemainingM <= 400
                ? 'bg-[#B8332A]/25 border-[#E5594D]/60'
                : 'bg-[#0F2E23] border-[#C9A24B]/45'
            }`}
          >
            <span className="text-[11px] sm:text-xs font-medium text-[#B8C7BE]">剩餘</span>
            <span
              className={`font-mono-num text-2xl sm:text-3xl font-black tracking-tight leading-none ${
                telemetry.distanceRemainingM <= 400 ? 'text-[#FF8A7A]' : 'text-[#DFBE72]'
              }`}
            >
              {telemetry.distanceRemainingM}
            </span>
            <span className="text-xs sm:text-sm font-bold text-[#F5F2EA]">米</span>
          </div>

          {/* Center Progress Strip (Desktop) */}
          <div className="hidden lg:block w-36">
            <div className="h-1.5 w-full bg-[#143B2E] rounded-full overflow-hidden">
              <div className="h-full bg-[#C9A24B]" style={{ width: `${progressPct}%` }} />
            </div>
            <div className="flex justify-between text-[10px] font-mono-num text-[#B8C7BE] mt-0.5">
              <span>起點</span>
              <span>{progressPct}%</span>
              <span>終點</span>
            </div>
          </div>
        </div>

        {/* Right Utility Buttons */}
        <div className="flex items-center gap-1.5 shrink-0">
          {isReplay && (
            <span className="hidden sm:inline-block px-2 py-0.5 text-[11px] font-bold bg-[#C9A24B] text-[#081C15] rounded">
              當場重播
            </span>
          )}
          <button
            onClick={cycleCamera}
            className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#F5F2EA] bg-[#12372C] hover:bg-[#194A3B] border border-[#C9A24B]/30 rounded whitespace-nowrap"
            title="切換鏡頭 (C)"
          >
            <Camera className="w-3.5 h-3.5 text-[#C9A24B]" />
            <span className="text-[11px] sm:text-xs">
              {telemetry.cameraMode === 'chase'
                ? '追隨'
                : telemetry.cameraMode === 'tactical'
                ? '高追'
                : telemetry.cameraMode === 'tv_director'
                ? '電視直播'
                : telemetry.cameraMode === 'jockey'
                ? '肩後'
                : '側面'}
            </span>
          </button>
          <button
            onClick={toggleFullscreen}
            className="p-1.5 sm:p-2 text-[#F5F2EA] bg-[#12372C] hover:bg-[#194A3B] border border-[#C9A24B]/30 rounded"
            title={isFullscreen ? '退出全螢幕 (F)' : '全螢幕顯示 (F)'}
            aria-label="切換全螢幕"
          >
            {isFullscreen ? (
              <Minimize2 className="w-4 h-4 text-[#DFBE72]" />
            ) : (
              <Maximize2 className="w-4 h-4 text-[#C9A24B]" />
            )}
          </button>
          <button
            onClick={toggleMute}
            className="p-1.5 sm:p-2 text-[#F5F2EA] bg-[#12372C] hover:bg-[#194A3B] border border-[#C9A24B]/30 rounded"
            aria-label="切換賽事音效"
          >
            {muted ? <VolumeX className="w-4 h-4 text-[#B8C7BE]" /> : <Volume2 className="w-4 h-4 text-[#C9A24B]" />}
          </button>
          <button
            onClick={onAbort}
            className="px-2.5 py-1.5 text-xs font-medium text-[#B8C7BE] hover:text-[#F5F2EA] bg-[#12372C] border border-white/10 rounded whitespace-nowrap"
          >
            {isReplay ? '返回賽果' : '退出'}
          </button>
        </div>
      </div>

      {/* Live Commentary Callout */}
      {telemetry.calloutText && (
        <div className="absolute top-16 sm:top-[68px] left-1/2 -translate-x-1/2 z-20 pointer-events-none max-w-[92vw]">
          <div className="px-4 py-1.5 bg-[#081C15]/92 border border-[#C9A24B]/55 text-xs sm:text-sm font-medium text-[#F5F2EA] rounded shadow-lg text-center truncate">
            {telemetry.calloutText}
          </div>
        </div>
      )}

      {/* Classic 3 - 2 - 1 Race Start Countdown Card */}
      {isPreStart && (
        <div className="absolute top-28 sm:top-32 left-1/2 -translate-x-1/2 z-30 w-[min(340px,88vw)] bg-[#081C15]/94 border border-[#C9A24B]/65 rounded-xl p-5 text-center shadow-2xl">
          <div className="text-xs text-[#DFBE72] mb-1">
            {config.offer.horse.name} · 第 {config.offer.draw} 檔
          </div>
          <div className="text-sm font-serif-hk font-semibold text-[#F5F2EA] mb-2">
            準備開閘
          </div>
          <div className="font-mono-num text-6xl sm:text-7xl font-black text-[#DFBE72] leading-none my-2 drop-shadow-[0_2px_12px_rgba(201,162,75,0.45)]">
            {Math.max(1, telemetry.countdownVal)}
          </div>
          <p className="text-[11px] sm:text-xs text-[#B8C7BE] mt-2 mb-3">
            倒數結束自動彈閘 · 開閘瞬間點擊可獲加速先機
          </p>
          <button
            onPointerDown={(e) => {
              e.preventDefault();
              triggerPrimaryAction();
            }}
            className="w-full py-2.5 bg-[#C9A24B] active:bg-[#DFBE72] text-[#081C15] font-bold text-sm rounded-lg transition-colors"
          >
            開閘搶佔先機（或按空白鍵）
          </button>
        </div>
      )}

      {/* Compact Top-Left Standings & Track Minimap (Desktop / Tablet only so Mobile viewport stays spacious!) */}
      {!hudHidden && telemetry.phase === 'racing' && (
        <div className="hidden md:flex flex-col gap-2 absolute top-16 left-4 z-20 pointer-events-none w-48">
          <div className="bg-[#081C15]/88 border border-[#C9A24B]/25 rounded p-2.5">
            <div className="flex items-center justify-between text-[11px] text-[#B8C7BE] pb-1 mb-1 border-b border-[#C9A24B]/15">
              <span>前列走位</span>
              <span className="font-mono-num">馬位</span>
            </div>
            <div className="space-y-1">
              {telemetry.standings.map((s, i) => (
                <div
                  key={s.clothNumber}
                  className={`flex items-center justify-between text-xs ${
                    s.isPlayer ? 'text-[#DFBE72] font-bold' : 'text-[#F5F2EA]/85'
                  }`}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="font-mono-num w-3 text-[#B8C7BE]">{i + 1}</span>
                    <span
                      className="w-2.5 h-2.5 rounded-xs shrink-0 border border-white/20"
                      style={{ backgroundColor: s.silkPrimary }}
                    />
                    <span className="truncate">{s.name}</span>
                  </div>
                  <span className="font-mono-num text-[11px] shrink-0">
                    {i === 0 ? '領先' : `-${s.gapLengths}`}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {minimapPath && (
            <div className="bg-[#081C15]/88 border border-[#C9A24B]/25 rounded p-2 space-y-1.5">
              <svg
                viewBox={`${minimapBounds.minX} ${minimapBounds.minZ} ${minimapBounds.maxX - minimapBounds.minX} ${minimapBounds.maxZ - minimapBounds.minZ}`}
                className="w-full h-20 overflow-visible"
              >
                <path d={minimapPath} fill="none" stroke="rgba(201,162,75,0.35)" strokeWidth="14" />
                {minimapHighlights.map((h, i) => (
                  <path key={i} d={h.d} fill="none" stroke={h.color} strokeWidth="7" strokeLinecap="round" />
                ))}
                {minimapFinish && (
                  <circle cx={minimapFinish.x} cy={minimapFinish.z} r="13" fill="#B8332A" stroke="#FFFFFF" strokeWidth="3.5" />
                )}
                {minimapDots.map((dot, idx) => (
                  <circle
                    key={idx}
                    cx={dot.x}
                    cy={dot.z}
                    r={dot.isPlayer ? 16 : 9}
                    fill={dot.color}
                    stroke={dot.isPlayer ? '#FFFFFF' : '#081C15'}
                    strokeWidth={dot.isPlayer ? 4 : 2}
                  />
                ))}
              </svg>
              {elevSparkPath && (
                <div className="pt-1 border-t border-[#C9A24B]/15">
                  <div className="flex items-center justify-between text-[9px] font-mono-num text-[#B8C7BE] mb-0.5">
                    <span>高低坡度</span>
                    <span
                      className={
                        elevSparkDot.slopePct > 1.0
                          ? 'text-[#FF8A7A] font-bold'
                          : elevSparkDot.slopePct < -1.0
                          ? 'text-[#72D6A3] font-bold'
                          : 'text-[#DFBE72]'
                      }
                    >
                      {elevSparkDot.slopePct > 0 ? `+${elevSparkDot.slopePct}% 上斜` : elevSparkDot.slopePct < 0 ? `${elevSparkDot.slopePct}% 落斜` : '平地'}
                    </span>
                  </div>
                  <svg viewBox="0 0 180 32" className="w-full h-6 bg-black/25 rounded-xs">
                    <path d={elevSparkPath} fill="none" stroke="rgba(223,190,114,0.65)" strokeWidth="2" />
                    <circle
                      cx={elevSparkDot.x}
                      cy={elevSparkDot.y}
                      r="3.2"
                      fill="#DFBE72"
                      stroke="#FFFFFF"
                      strokeWidth="1.2"
                    />
                  </svg>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ==================== BOTTOM BAR: INSTANT REPLAY TRANSPORT OR LIVE DUAL-THUMB RACING CONTROLS ==================== */}
      <div className="absolute bottom-3 sm:bottom-4 inset-x-0 z-30 px-2.5 sm:px-5 pointer-events-none flex flex-col items-center">
        {isReplay && replayData ? (
          <div className="pointer-events-auto w-full max-w-3xl bg-[#081C15]/94 border border-[#C9A24B]/50 rounded-xl p-3 sm:p-4 shadow-2xl space-y-2.5">
            <div className="flex items-center gap-3">
              <input
                type="range"
                min={0}
                max={Math.max(0.1, replayData.durationSec)}
                step={0.05}
                value={replayTimeUi}
                onChange={(e) => {
                  const nextT = Number(e.target.value);
                  replayTimeRef.current = nextT;
                  setReplayTimeUi(nextT);
                }}
                className="flex-1 accent-[#C9A24B] cursor-pointer"
                aria-label="重播時間軸"
              />
              <span className="font-mono-num text-xs text-[#DFBE72] shrink-0">
                {formatClock(replayTimeUi)} / {formatClock(replayData.durationSec)}
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => {
                    if (replayTimeRef.current >= replayData.durationSec - 0.1) {
                      replayTimeRef.current = 0;
                      setReplayTimeUi(0);
                      replayPausedRef.current = false;
                      setReplayPaused(false);
                    } else {
                      const nextP = !replayPausedRef.current;
                      replayPausedRef.current = nextP;
                      setReplayPaused(nextP);
                    }
                  }}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 bg-[#C9A24B] hover:bg-[#DFBE72] text-[#081C15] font-bold text-xs rounded-md transition-colors"
                >
                  {replayPaused ? <Play className="w-3.5 h-3.5 fill-current" /> : <Pause className="w-3.5 h-3.5" />}
                  <span>{replayPaused ? '播放' : '暫停'}</span>
                </button>

                <button
                  onClick={() => {
                    replayTimeRef.current = 0;
                    setReplayTimeUi(0);
                    replayPausedRef.current = false;
                    setReplayPaused(false);
                  }}
                  className="p-1.5 bg-[#12372C] hover:bg-[#194A3B] text-[#F5F2EA] border border-[#C9A24B]/30 rounded-md"
                  title="從頭重播"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-[#DFBE72]" />
                </button>

                <div className="flex items-center rounded-md overflow-hidden border border-[#C9A24B]/30">
                  {([0.5, 1, 2] as const).map((spd) => (
                    <button
                      key={spd}
                      onClick={() => {
                        replaySpeedRef.current = spd;
                        setReplaySpeed(spd);
                      }}
                      className={`px-2 py-1 text-[11px] font-mono-num font-bold transition-colors ${
                        replaySpeed === spd
                          ? 'bg-[#C9A24B] text-[#081C15]'
                          : 'bg-[#12372C] text-[#B8C7BE] hover:text-[#F5F2EA]'
                      }`}
                    >
                      {spd}x
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={replayFocusIdx}
                  onChange={(e) => {
                    const idx = Number(e.target.value);
                    replayFocusIdxRef.current = idx;
                    setReplayFocusIdx(idx);
                  }}
                  className="px-2.5 py-1.5 bg-[#12372C] border border-[#C9A24B]/35 rounded-md text-xs text-[#F5F2EA] max-w-[175px]"
                  aria-label="切換跟拍馬匹"
                >
                  {config.runners.map((r, idx) => (
                    <option key={r.id} value={idx}>
                      {r.clothNumber}號 {r.horse.name}{r.isPlayer ? ' (你)' : ''}
                    </option>
                  ))}
                </select>
                <button
                  onClick={onAbort}
                  className="px-3 py-1.5 bg-[#143B2E] hover:bg-[#1E5442] border border-[#C9A24B]/45 text-[#DFBE72] font-semibold text-xs rounded-md whitespace-nowrap"
                >
                  結束重播
                </button>
              </div>
            </div>
          </div>
        ) : (
          <>
            {/* Desktop Collapse Toggle */}
            <button
              onClick={() => setHudHidden((h) => !h)}
              className="hidden sm:flex pointer-events-auto items-center gap-1 px-3 py-0.5 mb-1.5 bg-[#081C15]/92 border border-[#C9A24B]/35 rounded text-[11px] text-[#DFBE72] hover:text-[#F5F2EA]"
            >
              {hudHidden ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              <span>{hudHidden ? '展開操控介面 (H)' : '收合介面 (H)'}</span>
            </button>

            {!hudHidden && (
              <div className="w-full max-w-5xl flex flex-col gap-2 pointer-events-none">
                {/* Compact Status Telemetry Strip (Stamina + Burst + Speed + Alerts) */}
                <div className="mx-auto w-full max-w-xl bg-[#081C15]/90 border border-[#C9A24B]/35 rounded-lg px-3.5 py-2 pointer-events-auto">
                  <div className="flex items-center justify-between gap-3">
                    {/* Stamina & Anaerobic bars */}
                    <div className="flex-1 space-y-1.5 min-w-0">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-[#B8C7BE]">體力</span>
                        <div className="flex items-center gap-2 font-mono-num">
                          {telemetry.severeInterferenceCount > 0 && (
                            <span className="text-[#FF7B72] flex items-center gap-0.5 font-bold">
                              <AlertTriangle className="w-3 h-3" /> 嚴重碰撞×{telemetry.severeInterferenceCount}
                            </span>
                          )}
                          {telemetry.isDrafting && (
                            <span className="text-[#72D6A3] flex items-center gap-0.5 font-semibold">
                              <Shield className="w-3 h-3" /> 遮擋
                            </span>
                          )}
                          {telemetry.isBoxedIn && (
                            <span className="text-[#E88D48] flex items-center gap-0.5 font-semibold">
                              <AlertTriangle className="w-3 h-3" /> 受困
                            </span>
                          )}
                          <span
                            className={
                              telemetry.staminaPct < 22 ? 'text-[#E5594D] font-bold' : 'text-[#F5F2EA] font-semibold'
                            }
                          >
                            {telemetry.staminaPct}%
                          </span>
                        </div>
                      </div>
                      <div className="h-2 w-full bg-[#12372C] rounded-xs overflow-hidden">
                        <div
                          className={`h-full transition-all duration-100 ${
                            telemetry.staminaPct < 22
                              ? 'bg-[#B8332A]'
                              : telemetry.staminaPct < 45
                              ? 'bg-[#D49B38]'
                              : 'bg-[#2E8B57]'
                          }`}
                          style={{ width: `${telemetry.staminaPct}%` }}
                        />
                      </div>
                      <div className="flex items-center gap-2">
                        <Zap className="w-3 h-3 text-[#C9A24B] shrink-0" />
                        <div className="h-1.5 flex-1 bg-[#12372C] rounded-xs overflow-hidden">
                          <div
                            className="h-full bg-[#C9A24B]"
                            style={{ width: `${telemetry.anaerobicReservePct}%` }}
                          />
                        </div>
                        <span className="font-mono-num text-[10px] text-[#DFBE72]">
                          {telemetry.anaerobicReservePct}%
                        </span>
                      </div>
                    </div>

                    {/* Speed & Pace Indicator */}
                    <div className="flex items-center gap-3 pl-3 border-l border-[#C9A24B]/20 shrink-0">
                      <div className="text-right">
                        <div className="font-mono-num text-xl sm:text-2xl font-bold text-[#F5F2EA] leading-none">
                          {telemetry.speedKmh}
                        </div>
                        <div className="text-[10px] text-[#B8C7BE]">km/h</div>
                      </div>
                      <div className="text-center min-w-[54px]">
                        <div className="text-xs font-bold text-[#DFBE72]">
                          {PACE_LABELS[telemetry.paceLevel]}
                        </div>
                        <div className="flex items-center justify-center gap-0.5 mt-1">
                          {[0, 1, 2, 3].map((lvl) => (
                            <span
                              key={lvl}
                              className={`h-1.5 w-3 rounded-xs ${
                                lvl <= telemetry.paceLevel
                                  ? lvl === 3
                                    ? 'bg-[#B8332A]'
                                    : 'bg-[#C9A24B]'
                                  : 'bg-[#1A4235]'
                              }`}
                            />
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Dual-Thumb Control Row: Left Thumb (Steering Pad) + Right Thumb (Pace & Whip Pad) */}
                <div className="w-full flex items-end justify-between gap-2 sm:gap-4 pointer-events-none">
                  {/* LEFT THUMB ZONE: Wide Slide-and-Hold Steering Pad */}
                  <div
                    ref={steerPadRef}
                    onPointerDown={(e) => {
                      e.currentTarget.setPointerCapture(e.pointerId);
                      handleSteerPadPointer(e, true);
                    }}
                    onPointerMove={(e) => {
                      if (e.buttons > 0 || e.pressure > 0) {
                        handleSteerPadPointer(e, true);
                      }
                    }}
                    onPointerUp={(e) => {
                      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                        e.currentTarget.releasePointerCapture(e.pointerId);
                      }
                      handleSteerPadPointer(e, false);
                    }}
                    onPointerCancel={() => handleSteerPadPointer(null, false)}
                    className="pointer-events-auto touch-none flex items-center gap-1.5 p-1.5 bg-[#081C15]/92 border border-[#C9A24B]/40 rounded-xl shadow-xl"
                  >
                    <div
                      className={`flex flex-col items-center justify-center w-16 h-16 sm:w-20 sm:h-16 rounded-lg border transition-colors ${
                        steerUiState === 'left'
                          ? 'bg-[#C9A24B] text-[#081C15] border-[#DFBE72]'
                          : 'bg-[#12372C] text-[#F5F2EA] border-[#C9A24B]/30'
                      }`}
                    >
                      <ChevronLeft className="w-6 h-6" />
                      <span className="text-[11px] font-bold leading-none">左移</span>
                    </div>
                    <div
                      className={`flex flex-col items-center justify-center w-16 h-16 sm:w-20 sm:h-16 rounded-lg border transition-colors ${
                        steerUiState === 'right'
                          ? 'bg-[#C9A24B] text-[#081C15] border-[#DFBE72]'
                          : 'bg-[#12372C] text-[#F5F2EA] border-[#C9A24B]/30'
                      }`}
                    >
                      <ChevronRight className="w-6 h-6" />
                      <span className="text-[11px] font-bold leading-none">右移</span>
                    </div>
                  </div>

                  {/* RIGHT THUMB ZONE: Ergonomic Pace Up/Down + Crouch Toggle + Big Golden Whip/Gate Button */}
                  <div className="pointer-events-auto touch-none flex items-center gap-1.5 sm:gap-2 p-1.5 bg-[#081C15]/92 border border-[#C9A24B]/40 rounded-xl shadow-xl">
                    {/* Pace Up / Down Stacked Pair */}
                    <div className="flex flex-col gap-1">
                      <button
                        onPointerDown={(e) => {
                          e.preventDefault();
                          audioRef.current?.resume();
                          inputRef.current.paceUp = true;
                        }}
                        className="flex items-center justify-center gap-1 px-3 h-7.5 bg-[#143B2E] active:bg-[#C9A24B] active:text-[#081C15] text-[#F5F2EA] border border-[#C9A24B]/35 rounded-md text-xs font-bold whitespace-nowrap"
                      >
                        <ChevronUp className="w-3.5 h-3.5" /> 推騎
                      </button>
                      <button
                        onPointerDown={(e) => {
                          e.preventDefault();
                          audioRef.current?.resume();
                          inputRef.current.paceDown = true;
                        }}
                        className="flex items-center justify-center gap-1 px-3 h-7.5 bg-[#12372C] active:bg-[#C9A24B] active:text-[#081C15] text-[#C7D4CC] border border-[#C9A24B]/25 rounded-md text-xs font-bold whitespace-nowrap"
                      >
                        <ChevronDown className="w-3.5 h-3.5" /> 留力
                      </button>
                    </div>

                    {/* One-Tap Crouch Toggle (Super Mobile Friendly!) */}
                    <button
                      onPointerDown={(e) => {
                        e.preventDefault();
                        toggleCrouch();
                      }}
                      className={`flex flex-col items-center justify-center w-14 h-16 sm:w-16 rounded-lg border text-[11px] font-bold transition-colors whitespace-nowrap ${
                        crouchToggled || telemetry.isCrouching
                          ? 'bg-[#1E5C45] border-[#DFBE72] text-[#F5F2EA]'
                          : 'bg-[#12372C] border-[#C9A24B]/30 text-[#B8C7BE]'
                      }`}
                    >
                      <Wind className="w-4 h-4 mb-0.5" />
                      <span>伏身</span>
                    </button>

                    {/* Primary Big Golden Whip / Gate Break Action Button with live Cooldown Fill */}
                    <button
                      onPointerDown={(e) => {
                        e.preventDefault();
                        triggerPrimaryAction();
                      }}
                      className={`relative overflow-hidden flex flex-col items-center justify-center min-w-[88px] sm:min-w-[112px] h-16 px-3 rounded-lg border-2 font-bold transition-colors whitespace-nowrap ${
                        isPreStart
                          ? 'bg-[#C9A24B] active:bg-[#DFBE72] border-[#F5E2A8] text-[#081C15]'
                          : telemetry.whipWarning
                          ? 'bg-[#B8332A] active:bg-[#D14137] border-[#E5594D] text-[#F5F2EA]'
                          : telemetry.whipSweetSpot
                          ? 'bg-[#C9A24B] active:bg-[#DFBE72] border-[#F5E2A8] text-[#081C15]'
                          : 'bg-[#12372C] border-[#C9A24B]/40 text-[#DFBE72]'
                      }`}
                    >
                      {!isPreStart && !telemetry.whipSweetSpot && (
                        <div
                          className="absolute inset-y-0 left-0 bg-[#C9A24B]/25 pointer-events-none"
                          style={{ width: `${Math.max(0, 100 - telemetry.whipCooldownPct)}%` }}
                        />
                      )}
                      <span className="relative z-10 text-sm sm:text-base leading-tight">
                        {isPreStart
                          ? '彈閘起跑'
                          : telemetry.staminaPct <= 10
                          ? '力竭催策'
                          : '打鞭衝刺'}
                      </span>
                      <span className="relative z-10 font-mono-num text-[10px] opacity-90 mt-0.5">
                        {isPreStart
                          ? '空白鍵'
                          : !telemetry.whipSweetSpot
                          ? '節奏蓄力...'
                          : `${telemetry.whipCount}/7`}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
