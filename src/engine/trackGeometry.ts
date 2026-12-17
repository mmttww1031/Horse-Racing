import * as THREE from 'three';
import { GoingType, RacecourseSpec, WeatherType } from '../types/game';
import { CourseProfileData, getCourseProfile } from './courseProfile';

export interface BuiltTrack {
  group: THREE.Group;
  profile: CourseProfileData;
  totalLoopLengthM: number;
  startLoopDistM: number;
  finishLoopDistM: number;
  gateDoors: THREE.Object3D[];
  updateStartGate: (minRunnerDistM: number, dt: number) => void;
  sampleAtRaceDistance: (
    raceDistM: number,
    lateralFromInnerRailM: number,
    outPos: THREE.Vector3,
    outForward: THREE.Vector3,
    outRight: THREE.Vector3
  ) => { curvature: number; slope: number };
  getMinimapPoints: () => { x: number; z: number; y: number; slope: number; curvature: number }[];
  getMinimapPos: (raceDistM: number, lateralM: number) => { x: number; z: number };
  dispose: () => void;
}

/**
 * 建立高擬真 3D 六大賽道與專屬地標實景系統：
 * - 抑制草地與泥地受環境貼圖產生之灰白泛光 (envMapIntensity = 0.08)，呈現飽滿自然草綠與沙田暖沙泥色
 * - 賽道下方精準下挖地形並以護坡銜接，徹底杜絕任何地形穿模透綠
 * - 1024px 高解析草皮修剪條紋／泥地耙痕貼圖 + 微凹凸法線細節 + 動態雲層天穹
 * - 專屬實景地標：沙田棕櫚樹與內外雙環、快活谷六大射燈與摩天樓群、東京大坂陡坡與富士山大欅、隆尚假直路秋林與鐵塔、雅士谷皇家看台
 */
export function buildRacecourse3D(
  course: RacecourseSpec,
  raceDistanceM: number,
  weather: WeatherType,
  going: GoingType,
  maxAnisotropy: number
): BuiltTrack {
  const group = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];

  const profile = getCourseProfile(course);
  const {
    points: lut,
    finishU,
    trackWidthWorld,
    halfWidthWorld,
    worldPerLateralM,
  } = profile;
  const LUT_SIZE = lut.length;

  const finishLoopDistM = finishU * course.circumferenceM;
  const startLoopDistM = finishLoopDistM - raceDistanceM;

  const sampleAtRaceDistance = (
    raceDistM: number,
    lateralFromInnerRailM: number,
    outPos: THREE.Vector3,
    outForward: THREE.Vector3,
    outRight: THREE.Vector3
  ): { curvature: number; slope: number } => {
    const loopDistM = startLoopDistM + raceDistM;
    const uRaw = loopDistM / course.circumferenceM;
    const s = profile.sampleAtU(uRaw);

    const lateralRatio = THREE.MathUtils.clamp(lateralFromInnerRailM / course.trackWidthM, 0, 1);
    const camberOffsetY = (lateralRatio - 0.45) * s.camberHeightM;
    const offsetWorld = -halfWidthWorld + lateralFromInnerRailM * worldPerLateralM;

    outPos.set(
      s.x + s.rx * offsetWorld,
      s.y + camberOffsetY,
      s.z + s.rz * offsetWorld
    );
    outForward.set(s.fx, s.fy, s.fz).normalize();
    outRight.set(s.rx, 0, s.rz).normalize();

    return {
      curvature: s.curvature,
      slope: s.slope,
    };
  };

  // Helper: nearest centerline sample height for bulletproof terrain clearance
  const coarseSamples: { x: number; y: number; z: number }[] = [];
  for (let i = 0; i < LUT_SIZE; i += 4) {
    coarseSamples.push({ x: lut[i].x, y: lut[i].y, z: lut[i].z });
  }
  const nearestTrackInfo = (wx: number, wz: number): { dist: number; y: number } => {
    let bestD2 = Infinity;
    let bestY = 0;
    for (let i = 0; i < coarseSamples.length; i++) {
      const c = coarseSamples[i];
      const dx = wx - c.x;
      const dz = wz - c.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestD2) {
        bestD2 = d2;
        bestY = c.y;
      }
    }
    return { dist: Math.sqrt(bestD2), y: bestY };
  };

  const smoothstep = (e0: number, e1: number, x: number) => {
    const t = THREE.MathUtils.clamp((x - e0) / Math.max(1e-5, e1 - e0), 0, 1);
    return t * t * (3 - 2 * t);
  };

  // Terrain sits comfortably BELOW track ribbon near the track corridor so terrain triangles NEVER poke through banked curves or dirt!
  const groundHeightAt = (wx: number, wz: number): number => {
    const { dist, y: trackY } = nearestTrackInfo(wx, wz);

    let naturalY = 0;
    if (course.id === 'shatin_turf' || course.id === 'shatin_awt') {
      const northWall = wz < -240 ? smoothstep(-240, -980, wz) : 0;
      const lionRock =
        Math.exp(-Math.pow((wx - 80) / 260, 2)) * 96 +
        Math.exp(-Math.pow((wx + 310) / 220, 2)) * 68 +
        Math.exp(-Math.pow((wx - 430) / 280, 2)) * 84;
      const southHills = wz > 360 ? smoothstep(360, 1100, wz) * 44 : 0;
      const ripple = Math.sin(wx * 0.012) * Math.cos(wz * 0.012) * 8;
      naturalY = northWall * (lionRock + 26 + ripple) + southHills - 0.55;
    } else if (course.id === 'happy_valley') {
      const bowlRim = smoothstep(235, 760, Math.hypot(wx, wz));
      const slopeWave = 48 + Math.sin(wx * 0.011 + 0.5) * 18 + Math.cos(wz * 0.014) * 16;
      naturalY = bowlRim * slopeWave - 0.35;
    } else if (course.id === 'tokyo') {
      naturalY =
        Math.sin(wx * 0.0065) * 3.2 +
        Math.cos(wz * 0.0075) * 2.4 +
        smoothstep(380, 1200, Math.hypot(wx, wz)) * 18 -
        0.5;
    } else if (course.id === 'longchamp') {
      const hill =
        Math.exp(-Math.pow((wx + 240) / 340, 2) - Math.pow((wz - 220) / 280, 2)) * 15 +
        Math.sin(wx * 0.0055 + 0.8) * Math.cos(wz * 0.006) * 5.2;
      naturalY = hill - 0.6;
    } else {
      const swinleyHollow =
        -Math.exp(-Math.pow((wx + 210) / 260, 2) - Math.pow((wz - 210) / 220, 2)) * 5.5;
      const rolling = Math.sin(wx * 0.005) * 3.4 + Math.cos(wz * 0.006) * 3.0;
      naturalY = swinleyHollow + rolling - 0.4;
    }

    // Subterranean track bed clearance inside corridor (covers dual Sha Tin ring too!)
    const bedOuterReach =
      course.id === 'shatin_turf' || course.id === 'shatin_awt'
        ? halfWidthWorld + 36
        : halfWidthWorld + 14;
    const bedDepth = dist < bedOuterReach ? 1.95 : 0.35;
    const bedBlend = smoothstep(bedOuterReach - 4, bedOuterReach + 24, dist);
    const outerBlend = smoothstep(bedOuterReach + 24, bedOuterReach + 120, dist);
    const closeApronY = trackY - THREE.MathUtils.lerp(bedDepth, 0.32, bedBlend);
    return THREE.MathUtils.lerp(closeApronY, naturalY, outerBlend);
  };

  // --- 0. Atmospheric Gradient Sky Dome with Realistic Drifting Clouds / Night Stars ---
  const isNight = course.isNight || weather === 'night_clear' || weather === 'night_rain';
  const isHeavyRain = weather === 'heavy_rain';
  const isRain = weather === 'light_rain' || isHeavyRain || weather === 'night_rain';

  const skyGeo = new THREE.SphereGeometry(2100, 36, 22);
  const skyTop = isNight
    ? new THREE.Color(0x040914)
    : isHeavyRain
    ? new THREE.Color(0x2a3540)
    : isRain
    ? new THREE.Color(0x4b5d6d)
    : weather === 'overcast_wind'
    ? new THREE.Color(0x527494)
    : course.sceneryStyle === 'longchamp'
    ? new THREE.Color(0x2e64a3)
    : new THREE.Color(0x1e64b0);

  const skyMid = isNight
    ? new THREE.Color(0x0f1f3a)
    : isHeavyRain
    ? new THREE.Color(0x4b5863)
    : isRain
    ? new THREE.Color(0x748896)
    : weather === 'overcast_wind'
    ? new THREE.Color(0x8ea6b8)
    : course.sceneryStyle === 'longchamp'
    ? new THREE.Color(0x8db2d6)
    : new THREE.Color(0x78b9eb);

  const skyHorizon = isNight
    ? new THREE.Color(0x212c48)
    : isHeavyRain
    ? new THREE.Color(0x63707a)
    : isRain
    ? new THREE.Color(0x8ea0ab)
    : course.sceneryStyle === 'longchamp'
    ? new THREE.Color(0xedd0a6)
    : new THREE.Color(0xd7eaf7);

  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTop: { value: skyTop },
      uMid: { value: skyMid },
      uHorizon: { value: skyHorizon },
      uSunDir: { value: new THREE.Vector3(-0.65, isNight ? -0.4 : 0.28, -0.58).normalize() },
      uSunIntensity: { value: isNight || isRain ? 0.0 : 1.0 },
      uNight: { value: isNight ? 1.0 : 0.0 },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uTop;
      uniform vec3 uMid;
      uniform vec3 uHorizon;
      uniform vec3 uSunDir;
      uniform float uSunIntensity;
      uniform float uNight;
      varying vec3 vWorldPos;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i + vec2(0.0,0.0)), hash(i + vec2(1.0,0.0)), u.x),
                   mix(hash(i + vec2(0.0,1.0)), hash(i + vec2(1.0,1.0)), u.x), u.y);
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p *= 2.05;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 d = normalize(vWorldPos);
        float h = clamp(d.y, 0.0, 1.0);
        vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.22, h));
        col = mix(col, uTop, smoothstep(0.18, 0.78, h));

        if (uNight < 0.5) {
          vec2 cloudUv = d.xz / (d.y + 0.16) * 1.4;
          float c = fbm(cloudUv + vec2(1.7, 3.2));
          float wisps = smoothstep(0.50, 0.78, c) * smoothstep(0.03, 0.22, h) * (1.0 - smoothstep(0.55, 0.92, h));
          vec3 cloudCol = mix(vec3(0.98, 0.98, 1.0), vec3(0.75, 0.80, 0.86), 1.0 - uSunIntensity);
          col = mix(col, cloudCol, wisps * 0.62);
        } else {
          vec2 starUv = d.xz / (d.y + 0.25) * 85.0;
          float s = hash(floor(starUv));
          if (s > 0.994 && h > 0.15) {
            col += vec3(0.85, 0.90, 1.0) * (s - 0.994) * 140.0;
          }
        }

        if (uSunIntensity > 0.01) {
          float sunDot = max(dot(d, uSunDir), 0.0);
          col += vec3(1.0, 0.88, 0.64) * pow(sunDot, 18.0) * 0.42 * uSunIntensity;
          col += vec3(1.0, 0.97, 0.88) * smoothstep(0.9965, 0.9993, sunDot) * 0.9 * uSunIntensity;
        }
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  disposables.push(skyGeo, skyMat);
  group.add(new THREE.Mesh(skyGeo, skyMat));

  // --- 1. Sculpted Textured Surrounding Terrain (Crisp Deep Emerald Lawn, Zero Gray Washout!) ---
  const createMeadowTexture = (): THREE.CanvasTexture => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle =
      course.sceneryStyle === 'longchamp'
        ? '#456B2B'
        : isNight
        ? '#14381E'
        : '#27682E';
    ctx.fillRect(0, 0, 512, 512);
    // Subtle parkland lawn stripes so infield feels manicured rather than noisy
    for (let y = 0; y < 512; y += 64) {
      if ((y / 64) % 2 === 0) {
        ctx.fillStyle = 'rgba(12, 42, 16, 0.10)';
        ctx.fillRect(0, y, 512, 64);
      }
    }
    for (let i = 0; i < 24000; i++) {
      const px = Math.random() * 512;
      const py = Math.random() * 512;
      const r = Math.random();
      ctx.fillStyle =
        r < 0.5
          ? 'rgba(12,42,14,0.28)'
          : r < 0.88
          ? 'rgba(84,158,64,0.16)'
          : 'rgba(72,62,36,0.14)';
      ctx.fillRect(px, py, 2, 5);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(190, 190);
    tex.anisotropy = maxAnisotropy;
    disposables.push(tex);
    return tex;
  };

  const meadowTex = createMeadowTexture();
  const terrainSize = 3200;
  const terrainSegs = 124;
  const groundGeo = new THREE.PlaneGeometry(terrainSize, terrainSize, terrainSegs, terrainSegs);
  groundGeo.rotateX(-Math.PI / 2);
  const gPos = groundGeo.attributes.position as THREE.BufferAttribute;
  const gColors = new Float32Array(gPos.count * 3);

  const cBase = new THREE.Color(0xf4f8f2);
  const cValley = new THREE.Color(0xd2e4cc);
  const cMountain = new THREE.Color(
    course.sceneryStyle === 'longchamp' ? 0x8d7b56 : isNight ? 0x263b2f : 0x4f704c
  );
  const cTmp = new THREE.Color();

  for (let i = 0; i < gPos.count; i++) {
    const wx = gPos.getX(i);
    const wz = gPos.getZ(i);
    const wy = groundHeightAt(wx, wz);
    gPos.setY(i, wy);

    const hillMix = smoothstep(8, 72, wy);
    const lowMix = smoothstep(0, -4, wy);
    cTmp.copy(cBase).lerp(cValley, lowMix * 0.35).lerp(cMountain, hillMix);
    const shadeNoise = Math.sin(wx * 0.025) * Math.cos(wz * 0.025) * 0.035;
    cTmp.offsetHSL(0, 0, shadeNoise);
    gColors[i * 3] = cTmp.r;
    gColors[i * 3 + 1] = cTmp.g;
    gColors[i * 3 + 2] = cTmp.b;
  }
  groundGeo.setAttribute('color', new THREE.BufferAttribute(gColors, 3));
  groundGeo.computeVertexNormals();

  const groundMat = new THREE.MeshStandardMaterial({
    map: meadowTex,
    vertexColors: true,
    roughness: 0.96,
    metalness: 0,
    envMapIntensity: 0.06,
  });
  disposables.push(groundGeo, groundMat);
  const groundMesh = new THREE.Mesh(groundGeo, groundMat);
  groundMesh.receiveShadow = true;
  group.add(groundMesh);

  // --- 2. High-Resolution 1024px Course-Tailored Surface & Bump Textures ---
  const createSurfaceTextures = (
    surface: 'turf' | 'dirt'
  ): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } => {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 1024;
    const ctx = canvas.getContext('2d')!;

    const bumpCanvas = document.createElement('canvas');
    bumpCanvas.width = 512;
    bumpCanvas.height = 512;
    const bctx = bumpCanvas.getContext('2d')!;
    bctx.fillStyle = '#808080';
    bctx.fillRect(0, 0, 512, 512);

    if (surface === 'dirt') {
      const isMuddy = going === 'muddy_dirt';
      // Unmistakable warm Hong Kong All-Weather Track golden-terracotta sandy dirt!
      const baseSand = isMuddy ? '#634123' : '#B87B44';
      const innerCompacted = isMuddy ? '#4D3018' : '#985F2E';
      const outerCushion = isMuddy ? '#75502F' : '#CE9459';

      const latGrad = ctx.createLinearGradient(0, 0, 1024, 0);
      latGrad.addColorStop(0, innerCompacted);
      latGrad.addColorStop(0.28, baseSand);
      latGrad.addColorStop(0.85, baseSand);
      latGrad.addColorStop(1, outerCushion);
      ctx.fillStyle = latGrad;
      ctx.fillRect(0, 0, 1024, 1024);

      // Longitudinal harrow rake ridges
      for (let x = 0; x < 1024; x += 14) {
        ctx.fillStyle = x % 28 === 0 ? 'rgba(54,28,8,0.18)' : 'rgba(255,222,175,0.13)';
        ctx.fillRect(x, 0, 5, 1024);
      }
      // Subtle transverse harrow pattern for crisp speed sense
      for (let y = 0; y < 1024; y += 64) {
        ctx.fillStyle = 'rgba(72,40,14,0.09)';
        ctx.fillRect(0, y, 1024, 6);
      }
      // Fine sand & fiber flecks
      for (let i = 0; i < 42000; i++) {
        const px = Math.random() * 1024;
        const py = Math.random() * 1024;
        ctx.fillStyle = Math.random() < 0.5 ? 'rgba(56,30,10,0.30)' : 'rgba(248,214,168,0.24)';
        ctx.fillRect(px, py, 2, 4);
      }
      for (let i = 0; i < 18000; i++) {
        bctx.fillStyle = Math.random() < 0.5 ? '#585858' : '#A8A8A8';
        bctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 3);
      }
    } else {
      const isWet = going === 'soft' || going === 'yielding';
      let bandA = isWet ? '#185926' : '#217434';
      let bandB = isWet ? '#206E30' : '#2B8C41';
      if (course.sceneryStyle === 'longchamp') {
        bandA = isWet ? '#235221' : '#2F6E2A';
        bandB = isWet ? '#2E632B' : '#3C8534';
      } else if (course.sceneryStyle === 'ascot') {
        bandA = isWet ? '#16542B' : '#1E6E37';
        bandB = isWet ? '#1F6836' : '#298546';
      } else if (course.sceneryStyle === 'tokyo') {
        bandA = isWet ? '#1A5E2D' : '#237A3A';
        bandB = isWet ? '#237338' : '#2E9148';
      } else if (course.sceneryStyle === 'happy_valley') {
        bandA = isWet ? '#16562C' : '#1E6F36';
        bandB = isWet ? '#1F6A37' : '#288846';
      }

      // Crisp stadium cross-mowed emerald stripes
      for (let y = 0; y < 1024; y += 128) {
        ctx.fillStyle = (y / 128) % 2 === 0 ? bandA : bandB;
        ctx.fillRect(0, y, 1024, 128);
      }
      // Longitudinal racing lane mowing tracks
      for (let x = 0; x < 1024; x += 128) {
        ctx.fillStyle = (x / 128) % 2 === 0 ? 'rgba(0,0,0,0.065)' : 'rgba(255,255,245,0.045)';
        ctx.fillRect(x, 0, 128, 1024);
      }
      // Thousands of vibrant grass blades (avoid dark muddy blacks!)
      for (let i = 0; i < 46000; i++) {
        const px = Math.random() * 1024;
        const py = Math.random() * 1024;
        ctx.fillStyle =
          Math.random() < 0.5 ? 'rgba(18,74,24,0.22)' : 'rgba(165,236,112,0.18)';
        ctx.fillRect(px, py, 2, 7);
      }
      // Subtle authentic worn earth patina near inside rail (x = 0..84)
      const railWear = ctx.createLinearGradient(0, 0, 92, 0);
      railWear.addColorStop(0, 'rgba(104,84,42,0.26)');
      railWear.addColorStop(1, 'rgba(104,84,42,0)');
      ctx.fillStyle = railWear;
      ctx.fillRect(0, 0, 92, 1024);

      for (let i = 0; i < 20000; i++) {
        bctx.fillStyle = Math.random() < 0.5 ? '#666666' : '#9B9B9B';
        bctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 5);
      }
    }

    const repeatCount = Math.round(course.circumferenceM / 14);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(1, repeatCount);
    map.anisotropy = maxAnisotropy;

    const bumpMap = new THREE.CanvasTexture(bumpCanvas);
    bumpMap.wrapS = THREE.RepeatWrapping;
    bumpMap.wrapT = THREE.RepeatWrapping;
    bumpMap.repeat.set(2, repeatCount * 2);
    bumpMap.anisotropy = maxAnisotropy;

    disposables.push(map, bumpMap);
    return { map, bumpMap };
  };

  // Build Main Banked Track Surface + Contiguous Grass/Stone Embankment Shoulders
  const mainTextures = createSurfaceTextures(course.surface);
  const trackGeo = new THREE.BufferGeometry();
  const tPos: number[] = [];
  const tUv: number[] = [];
  const tIdx: number[] = [];

  const skirtGeo = new THREE.BufferGeometry();
  const skPos: number[] = [];
  const skCol: number[] = [];
  const skIdx: number[] = [];
  const skirtGrassColor = new THREE.Color(
    course.sceneryStyle === 'longchamp' ? 0x3b6629 : isNight ? 0x163d24 : 0x296e32
  );
  const skirtDirtBermColor = new THREE.Color(0x9a6d3f);
  const skirtStoneColor = new THREE.Color(0x706758); // Warm sandstone-earth retaining wall

  // Ensure upward (+Y) face winding on both clockwise (dir=+1) and counter-clockwise (dir=-1) courses!
  const flipWinding = lut[0].rz * lut[0].fx - lut[0].rx * lut[0].fz < 0;

  for (let i = 0; i <= LUT_SIZE; i++) {
    const pt = lut[i % LUT_SIZE];
    const vCoord = i / LUT_SIZE;
    const innerEdgeY = pt.y - 0.45 * pt.camberHeightM;
    const outerEdgeY = pt.y + 0.55 * pt.camberHeightM;

    const inEdgeW = halfWidthWorld + 1.3;
    const outEdgeW = halfWidthWorld + 1.3;

    const inX = pt.x - pt.rx * inEdgeW;
    const inZ = pt.z - pt.rz * inEdgeW;
    const outX = pt.x + pt.rx * outEdgeW;
    const outZ = pt.z + pt.rz * outEdgeW;

    tPos.push(inX, innerEdgeY, inZ, outX, outerEdgeY, outZ);
    tUv.push(0, vCoord, 1, vCoord);

    if (i < LUT_SIZE) {
      const b = i * 2;
      if (flipWinding) {
        tIdx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
      } else {
        tIdx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
      }
    }

    // Tuck skirt cleanly below terrain corridor (never overlaps Sha Tin companion track!)
    const farInW = halfWidthWorld + 7.2;
    const farOutW = halfWidthWorld + 8.6;
    const fInX = pt.x - pt.rx * farInW;
    const fInZ = pt.z - pt.rz * farInW;
    const fOutX = pt.x + pt.rx * farOutW;
    const fOutZ = pt.z + pt.rz * farOutW;

    const fInY = pt.y - 2.05;
    const fOutY = pt.y - 2.05;

    skPos.push(
      fInX, fInY, fInZ,
      inX, innerEdgeY - 0.04, inZ,
      outX, outerEdgeY - 0.04, outZ,
      fOutX, fOutY, fOutZ
    );

    const isSteepWall = Math.abs(pt.y) > 1.7 || Math.abs(pt.slope) > 0.017;
    const shoulderCol =
      course.surface === 'dirt'
        ? skirtDirtBermColor
        : isSteepWall
        ? skirtStoneColor
        : skirtGrassColor;
    skCol.push(
      skirtGrassColor.r, skirtGrassColor.g, skirtGrassColor.b,
      shoulderCol.r, shoulderCol.g, shoulderCol.b,
      shoulderCol.r, shoulderCol.g, shoulderCol.b,
      skirtGrassColor.r, skirtGrassColor.g, skirtGrassColor.b
    );

    if (i < LUT_SIZE) {
      const sb = i * 4;
      if (flipWinding) {
        skIdx.push(sb, sb + 4, sb + 1, sb + 1, sb + 4, sb + 5);
        skIdx.push(sb + 2, sb + 6, sb + 3, sb + 3, sb + 6, sb + 7);
      } else {
        skIdx.push(sb, sb + 1, sb + 4, sb + 1, sb + 5, sb + 4);
        skIdx.push(sb + 2, sb + 3, sb + 6, sb + 3, sb + 7, sb + 6);
      }
    }
  }

  trackGeo.setAttribute('position', new THREE.Float32BufferAttribute(tPos, 3));
  trackGeo.setAttribute('uv', new THREE.Float32BufferAttribute(tUv, 2));
  trackGeo.setIndex(tIdx);
  trackGeo.computeVertexNormals();

  skirtGeo.setAttribute('position', new THREE.Float32BufferAttribute(skPos, 3));
  skirtGeo.setAttribute('color', new THREE.Float32BufferAttribute(skCol, 3));
  skirtGeo.setIndex(skIdx);
  skirtGeo.computeVertexNormals();

  const isWetGoing = going === 'soft' || going === 'yielding' || going === 'muddy_dirt';
  const trackMat = new THREE.MeshStandardMaterial({
    map: mainTextures.map,
    bumpMap: mainTextures.bumpMap,
    bumpScale: course.surface === 'dirt' ? 0.24 : 0.14,
    roughness: isWetGoing ? 0.68 : course.surface === 'dirt' ? 0.95 : 0.92,
    metalness: 0.0,
    envMapIntensity: 0.05,
  });
  const skirtMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.95,
    metalness: 0.0,
    envMapIntensity: 0.06,
  });
  disposables.push(trackGeo, trackMat, skirtGeo, skirtMat);

  const trackMesh = new THREE.Mesh(trackGeo, trackMat);
  trackMesh.receiveShadow = true;
  const skirtMesh = new THREE.Mesh(skirtGeo, skirtMat);
  skirtMesh.receiveShadow = true;
  group.add(skirtMesh, trackMesh);

  // --- 3. Companion Inner/Outer Track for Sha Tin (Real Inner Dirt + Outer Turf Dual Ring!) ---
  const railMat = new THREE.MeshStandardMaterial({
    color: 0xf7f7f2,
    roughness: 0.3,
    metalness: 0.08,
  });
  disposables.push(railMat);

  if (course.id === 'shatin_turf' || course.id === 'shatin_awt') {
    const isMainTurf = course.id === 'shatin_turf';
    const compTextures = createSurfaceTextures(isMainTurf ? 'dirt' : 'turf');
    const compGeo = new THREE.BufferGeometry();
    const cPos: number[] = [];
    const cUv: number[] = [];
    const cIdx: number[] = [];
    const innerEdgeOff = isMainTurf ? -(halfWidthWorld + 26) : halfWidthWorld + 11;
    const outerEdgeOff = isMainTurf ? -(halfWidthWorld + 9.5) : halfWidthWorld + 32;

    const compRailInnerPts: THREE.Vector3[] = [];
    const compRailOuterPts: THREE.Vector3[] = [];

    for (let i = 0; i <= LUT_SIZE; i++) {
      const pt = lut[i % LUT_SIZE];
      const vCoord = i / LUT_SIZE;
      const pInX = pt.x + pt.rx * innerEdgeOff;
      const pInZ = pt.z + pt.rz * innerEdgeOff;
      const pOutX = pt.x + pt.rx * outerEdgeOff;
      const pOutZ = pt.z + pt.rz * outerEdgeOff;
      const compY = pt.y - 0.12;

      cPos.push(pInX, compY, pInZ, pOutX, compY, pOutZ);
      cUv.push(0, vCoord, 1, vCoord);
      if (i % 6 === 0 && i < LUT_SIZE) {
        compRailInnerPts.push(new THREE.Vector3(pInX, compY + 0.92, pInZ));
        compRailOuterPts.push(new THREE.Vector3(pOutX, compY + 0.92, pOutZ));
      }
      if (i < LUT_SIZE) {
        const b = i * 2;
        if (flipWinding) {
          cIdx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
        } else {
          cIdx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
        }
      }
    }
    compGeo.setAttribute('position', new THREE.Float32BufferAttribute(cPos, 3));
    compGeo.setAttribute('uv', new THREE.Float32BufferAttribute(cUv, 2));
    compGeo.setIndex(cIdx);
    compGeo.computeVertexNormals();
    const compMat = new THREE.MeshStandardMaterial({
      map: compTextures.map,
      bumpMap: compTextures.bumpMap,
      bumpScale: isMainTurf ? 0.22 : 0.14,
      roughness: 0.93,
      metalness: 0.0,
      envMapIntensity: 0.05,
    });
    const compRailInGeo = new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3(compRailInnerPts, true),
      180,
      0.08,
      5,
      true
    );
    const compRailOutGeo = new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3(compRailOuterPts, true),
      180,
      0.08,
      5,
      true
    );
    disposables.push(compGeo, compMat, compRailInGeo, compRailOutGeo);
    const compMesh = new THREE.Mesh(compGeo, compMat);
    compMesh.receiveShadow = true;
    group.add(
      compMesh,
      new THREE.Mesh(compRailInGeo, railMat),
      new THREE.Mesh(compRailOutGeo, railMat)
    );
  }

  // --- 4. Dual-Bar White Rails, Dense Posts & Inner Boxwood Hedge ---
  const buildRailTube = (isOuter: boolean, heightY: number, radius: number) => {
    const pts: THREE.Vector3[] = [];
    const side = isOuter ? 1 : -1;
    for (let i = 0; i < LUT_SIZE; i += 4) {
      const pt = lut[i];
      const baseEdgeY = pt.y + (isOuter ? 0.55 : -0.45) * pt.camberHeightM;
      pts.push(
        new THREE.Vector3(
          pt.x + pt.rx * side * (halfWidthWorld + 0.55),
          baseEdgeY + heightY,
          pt.z + pt.rz * side * (halfWidthWorld + 0.55)
        )
      );
    }
    const tubeGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 280, radius, 6, true);
    disposables.push(tubeGeo);
    group.add(new THREE.Mesh(tubeGeo, railMat));
  };
  buildRailTube(false, 1.15, 0.11);
  buildRailTube(false, 0.62, 0.065);
  buildRailTube(true, 1.15, 0.11);
  buildRailTube(true, 0.62, 0.065);

  const postGeo = new THREE.CylinderGeometry(0.055, 0.068, 1.2, 6);
  const postMat = new THREE.MeshStandardMaterial({ color: 0xe9e9e2, roughness: 0.42 });
  disposables.push(postGeo, postMat);

  const postStep = 3;
  const postCount = Math.floor(LUT_SIZE / postStep) * 2;
  const postInst = new THREE.InstancedMesh(postGeo, postMat, postCount);
  const dummy = new THREE.Object3D();
  let pIdx = 0;
  for (let i = 0; i < LUT_SIZE; i += postStep) {
    const pt = lut[i];
    for (const side of [-1, 1]) {
      const edgeY = pt.y + (side > 0 ? 0.55 : -0.45) * pt.camberHeightM;
      dummy.position.set(
        pt.x + pt.rx * side * (halfWidthWorld + 0.55),
        edgeY + 0.58,
        pt.z + pt.rz * side * (halfWidthWorld + 0.55)
      );
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      if (pIdx < postCount) postInst.setMatrixAt(pIdx++, dummy.matrix);
    }
  }
  postInst.instanceMatrix.needsUpdate = true;
  postInst.computeBoundingSphere();
  group.add(postInst);

  const hedgeGeo = new THREE.BoxGeometry(1.1, 0.84, 4.2);
  const hedgeMat = new THREE.MeshStandardMaterial({
    color: course.sceneryStyle === 'longchamp' ? 0x2f5421 : 0x1c4f28,
    roughness: 0.92,
    envMapIntensity: 0.08,
  });
  disposables.push(hedgeGeo, hedgeMat);
  const hedgeStep = 4;
  const hedgeCount = Math.floor(LUT_SIZE / hedgeStep);
  const hedgeInst = new THREE.InstancedMesh(hedgeGeo, hedgeMat, hedgeCount);
  let hIdx = 0;
  for (let i = 0; i < LUT_SIZE; i += hedgeStep) {
    const pt = lut[i];
    const edgeY = pt.y - 0.45 * pt.camberHeightM;
    dummy.position.set(
      pt.x - pt.rx * (halfWidthWorld + 2.3),
      edgeY + 0.28,
      pt.z - pt.rz * (halfWidthWorld + 2.3)
    );
    dummy.rotation.set(0, Math.atan2(pt.fx, pt.fz), 0);
    dummy.scale.set(1, 0.85 + (i % 3) * 0.1, 1.15);
    dummy.updateMatrix();
    if (hIdx < hedgeCount) hedgeInst.setMatrixAt(hIdx++, dummy.matrix);
  }
  hedgeInst.instanceMatrix.needsUpdate = true;
  hedgeInst.computeBoundingSphere();
  group.add(hedgeInst);

  // --- 5. Winning Post, Judge's Photo-Finish Box & Checkered Finish Line ---
  const finPos = new THREE.Vector3();
  const finFwd = new THREE.Vector3();
  const finRight = new THREE.Vector3();
  sampleAtRaceDistance(raceDistanceM, course.trackWidthM * 0.5, finPos, finFwd, finRight);
  const finSample = profile.sampleAtU(finishU);

  // Checkered Finish Strip Texture
  const finCanvas = document.createElement('canvas');
  finCanvas.width = 256;
  finCanvas.height = 32;
  const fctx = finCanvas.getContext('2d')!;
  fctx.fillStyle = '#FFFFFF';
  fctx.fillRect(0, 0, 256, 32);
  fctx.fillStyle = '#B8332A';
  for (let x = 0; x < 256; x += 16) {
    if ((x / 16) % 2 === 0) fctx.fillRect(x, 0, 16, 10);
    else fctx.fillRect(x, 22, 16, 10);
  }
  const finTex = new THREE.CanvasTexture(finCanvas);
  finTex.colorSpace = THREE.SRGBColorSpace;
  finTex.wrapS = THREE.RepeatWrapping;
  finTex.repeat.set(6, 1);

  const finStripGeo = new THREE.PlaneGeometry(trackWidthWorld + 1.8, 1.05);
  finStripGeo.rotateX(-Math.PI / 2);
  const finStripMat = new THREE.MeshStandardMaterial({
    map: finTex,
    roughness: 0.48,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  disposables.push(finTex, finStripGeo, finStripMat);
  const finishStrip = new THREE.Mesh(finStripGeo, finStripMat);
  finishStrip.position.copy(finPos);
  finishStrip.position.y += 0.05;
  finishStrip.rotation.y = Math.atan2(finFwd.x, finFwd.z);
  group.add(finishStrip);

  const winPostGroup = new THREE.Group();
  const postPrimaryColor =
    course.sceneryStyle === 'ascot'
      ? 0x162f6b
      : course.sceneryStyle === 'tokyo'
      ? 0xf5f5f0
      : course.sceneryStyle === 'longchamp'
      ? 0x7c532c
      : 0xb8332a;
  const pillarGeo = new THREE.CylinderGeometry(0.3, 0.42, 7.8, 12);
  const plinthGeo = new THREE.BoxGeometry(1.4, 0.9, 1.4);
  const pillarMat = new THREE.MeshStandardMaterial({
    color: postPrimaryColor,
    roughness: 0.34,
    metalness: 0.25,
  });
  const goldTrimMat = new THREE.MeshStandardMaterial({
    color: 0xc9a24b,
    roughness: 0.22,
    metalness: 0.85,
  });
  const discGeo = new THREE.CylinderGeometry(1.2, 1.2, 0.26, 24);
  discGeo.rotateZ(Math.PI / 2);
  const finialGeo = new THREE.ConeGeometry(0.45, 1.1, 8);
  disposables.push(pillarGeo, plinthGeo, pillarMat, goldTrimMat, discGeo, finialGeo);

  for (const side of [-1, 1]) {
    const edgeY = finSample.y + (side > 0 ? 0.55 : -0.45) * finSample.camberHeightM;
    const p = new THREE.Vector3(
      finSample.x + finSample.rx * side * (halfWidthWorld + 1.6),
      edgeY,
      finSample.z + finSample.rz * side * (halfWidthWorld + 1.6)
    );
    const plinth = new THREE.Mesh(plinthGeo, goldTrimMat);
    plinth.position.set(p.x, p.y + 0.45, p.z);
    const pillar = new THREE.Mesh(pillarGeo, pillarMat);
    pillar.position.set(p.x, p.y + 4.3, p.z);
    const disc = new THREE.Mesh(discGeo, goldTrimMat);
    disc.position.set(p.x, p.y + 8.1, p.z);
    disc.rotation.y = Math.atan2(finFwd.x, finFwd.z);
    const finial = new THREE.Mesh(finialGeo, goldTrimMat);
    finial.position.set(p.x, p.y + 9.4, p.z);
    winPostGroup.add(plinth, pillar, disc, finial);
  }

  // Judge's Photo-Finish Booth overlooking the Winning Post
  const judgePos = finPos.clone().addScaledVector(finRight, halfWidthWorld + 8.5);
  const judgeBaseGeo = new THREE.BoxGeometry(3.8, 5.2, 4.2);
  const judgeCabGeo = new THREE.BoxGeometry(4.4, 3.2, 4.8);
  const judgeRoofGeo = new THREE.BoxGeometry(5.2, 0.7, 5.6);
  const judgeBoothMat = new THREE.MeshStandardMaterial({ color: 0xebe6da, roughness: 0.55 });
  const judgeGlassMat = new THREE.MeshStandardMaterial({ color: 0x1e3848, roughness: 0.14, metalness: 0.8 });
  disposables.push(judgeBaseGeo, judgeCabGeo, judgeRoofGeo, judgeBoothMat, judgeGlassMat);

  const judgeGroup = new THREE.Group();
  judgeGroup.position.set(judgePos.x, groundHeightAt(judgePos.x, judgePos.z), judgePos.z);
  judgeGroup.rotation.y = Math.atan2(finFwd.x, finFwd.z);
  const jBase = new THREE.Mesh(judgeBaseGeo, judgeBoothMat);
  jBase.position.y = 2.6;
  const jCab = new THREE.Mesh(judgeCabGeo, judgeGlassMat);
  jCab.position.y = 6.8;
  const jRoof = new THREE.Mesh(judgeRoofGeo, pillarMat);
  jRoof.position.y = 8.7;
  judgeGroup.add(jBase, jCab, jRoof);
  winPostGroup.add(judgeGroup);

  group.add(winPostGroup);

  // --- 6. Furlong Markers & Trackside Corner / Slope Warning Boards ---
  const poleGeo = new THREE.CylinderGeometry(0.11, 0.11, 3.6, 8);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0xf5f5f0, roughness: 0.35 });
  const signGeo = new THREE.BoxGeometry(1.9, 1.0, 0.16);
  const turfLineGeo = new THREE.PlaneGeometry(trackWidthWorld, 0.32);
  turfLineGeo.rotateX(-Math.PI / 2);
  const turfLineMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
  });
  disposables.push(poleGeo, poleMat, signGeo, turfLineGeo, turfLineMat);

  const maxPoleRem = Math.min(raceDistanceM - 100, course.circumferenceM - 160);
  for (let rem = 200; rem <= maxPoleRem; rem += 200) {
    const mp = new THREE.Vector3();
    const mf = new THREE.Vector3();
    const mr = new THREE.Vector3();
    sampleAtRaceDistance(raceDistanceM - rem, course.trackWidthM * 0.5, mp, mf, mr);

    const line = new THREE.Mesh(turfLineGeo, turfLineMat);
    line.position.set(mp.x, mp.y + 0.04, mp.z);
    line.rotation.y = Math.atan2(mf.x, mf.z);
    group.add(line);

    const inP = new THREE.Vector3();
    sampleAtRaceDistance(raceDistanceM - rem, 0, inP, mf, mr);
    const polePos = inP.clone().addScaledVector(mr, -1.9);

    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 64;
    const c = canvas.getContext('2d')!;
    c.fillStyle = rem <= 400 ? '#B8332A' : '#0B261E';
    c.fillRect(0, 0, 128, 64);
    c.strokeStyle = '#DFBE72';
    c.lineWidth = 5;
    c.strokeRect(3, 3, 122, 58);
    c.fillStyle = '#FFFFFF';
    c.font = 'bold 32px monospace';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(`${rem}m`, 64, 34);
    const sTex = new THREE.CanvasTexture(canvas);
    sTex.colorSpace = THREE.SRGBColorSpace;
    const sMat = new THREE.MeshStandardMaterial({ map: sTex, roughness: 0.35 });
    disposables.push(sTex, sMat);

    const pole = new THREE.Mesh(poleGeo, poleMat);
    pole.position.set(polePos.x, polePos.y + 1.8, polePos.z);
    group.add(pole);

    const sign = new THREE.Mesh(signGeo, sMat);
    sign.position.set(polePos.x, polePos.y + 3.4, polePos.z);
    sign.rotation.y = Math.atan2(mf.x, mf.z);
    group.add(sign);
  }

  // Venue-Specific Trackside Slope & Corner Warning Boards
  const warnSignGeo = new THREE.BoxGeometry(3.4, 1.45, 0.2);
  const warnPoleGeo = new THREE.CylinderGeometry(0.12, 0.14, 3.8, 8);
  disposables.push(warnSignGeo, warnPoleGeo);

  const placeFeatureBoard = (
    uPos: number,
    title: string,
    bgHex: string,
    borderHex: string,
    sideSign: -1 | 1 = 1
  ) => {
    const s = profile.sampleAtU(uPos);
    const distFromCenter = halfWidthWorld + 3.2;
    const bx = s.x + s.rx * sideSign * distFromCenter;
    const bz = s.z + s.rz * sideSign * distFromCenter;
    const by = s.y + (sideSign > 0 ? 0.55 : -0.45) * s.camberHeightM;

    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 96;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, 256, 96);
    ctx.strokeStyle = borderHex;
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, 248, 88);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 34px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, 128, 49);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      emissive: isNight ? 0xffffff : 0x000000,
      emissiveMap: tex,
      emissiveIntensity: isNight ? 0.55 : 0,
      roughness: 0.35,
    });
    disposables.push(tex, mat);

    const pole = new THREE.Mesh(warnPoleGeo, poleMat);
    pole.position.set(bx, by + 1.9, bz);
    const board = new THREE.Mesh(warnSignGeo, mat);
    board.position.set(bx, by + 3.7, bz);
    board.rotation.y = Math.atan2(s.fx, s.fz);
    group.add(pole, board);
  };

  profile.annotations.forEach((ann) => {
    if (ann.kind === 'uphill') {
      placeFeatureBoard(ann.u, `▲ ${ann.label}`, '#7A1F19', '#DFBE72', 1);
    } else if (ann.kind === 'downhill') {
      placeFeatureBoard(ann.u, `▼ ${ann.label}`, '#174A3B', '#72D6A3', 1);
    } else if (ann.kind === 'sharp_turn' || ann.kind === 'false_straight') {
      placeFeatureBoard(ann.u, `↪ ${ann.label}`, '#996A12', '#FFF3B0', 1);
    }
  });

  // --- 7. Numbered Starting Stalls (起跑閘廂) ---
  const gateDoors: THREE.Object3D[] = [];
  const startCenter = new THREE.Vector3();
  const startFwd = new THREE.Vector3();
  const startRight = new THREE.Vector3();
  sampleAtRaceDistance(0, course.trackWidthM * 0.5, startCenter, startFwd, startRight);

  const stallsGroup = new THREE.Group();
  stallsGroup.position.copy(startCenter);
  stallsGroup.rotation.set(0, Math.atan2(startFwd.x, startFwd.z), 0);

  const frameMat = new THREE.MeshStandardMaterial({ color: 0xebe7dc, metalness: 0.45, roughness: 0.32 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x0b261e, roughness: 0.45 });
  const doorMat = new THREE.MeshStandardMaterial({ color: 0xc9a24b, metalness: 0.65, roughness: 0.25 });
  disposables.push(frameMat, roofMat, doorMat);

  // Numbered Overhead Starting Beam Texture
  const gateBannerCanvas = document.createElement('canvas');
  gateBannerCanvas.width = 768;
  gateBannerCanvas.height = 64;
  const gctx = gateBannerCanvas.getContext('2d')!;
  gctx.fillStyle = '#0B261E';
  gctx.fillRect(0, 0, 768, 64);
  gctx.fillStyle = '#C9A24B';
  gctx.fillRect(0, 0, 768, 5);
  gctx.fillRect(0, 59, 768, 5);
  gctx.fillStyle = '#F5F2EA';
  gctx.font = 'bold 34px monospace';
  gctx.textAlign = 'center';
  gctx.textBaseline = 'middle';
  const stallCount = 12;
  for (let i = 0; i < stallCount; i++) {
    gctx.fillText(String(i + 1), (i + 0.5) * (768 / stallCount), 33);
  }
  const gateBannerTex = new THREE.CanvasTexture(gateBannerCanvas);
  gateBannerTex.colorSpace = THREE.SRGBColorSpace;
  const gateBannerMat = new THREE.MeshStandardMaterial({ map: gateBannerTex, roughness: 0.4 });
  const topBeamGeo = new THREE.BoxGeometry(trackWidthWorld * 0.94, 0.72, 3.0);
  disposables.push(gateBannerTex, gateBannerMat, topBeamGeo);

  const topBeam = new THREE.Mesh(topBeamGeo, [roofMat, roofMat, roofMat, roofMat, gateBannerMat, gateBannerMat]);
  topBeam.position.set(0, 3.35, -0.4);
  stallsGroup.add(topBeam);

  const stallSpacing = (trackWidthWorld * 0.88) / stallCount;
  const dividerGeo = new THREE.BoxGeometry(0.12, 2.8, 2.8);
  const doorGeo = new THREE.BoxGeometry(stallSpacing * 0.46, 2.2, 0.08);
  disposables.push(dividerGeo, doorGeo);

  for (let i = 0; i <= stallCount; i++) {
    const lx = -trackWidthWorld * 0.44 + i * stallSpacing;
    const div = new THREE.Mesh(dividerGeo, frameMat);
    div.position.set(lx, 1.45, -0.4);
    stallsGroup.add(div);

    if (i < stallCount) {
      const leftPivot = new THREE.Group();
      leftPivot.position.set(lx + 0.08, 1.2, 0.95);
      const lDoor = new THREE.Mesh(doorGeo, doorMat);
      lDoor.position.set(stallSpacing * 0.23, 0, 0);
      leftPivot.add(lDoor);
      leftPivot.userData.side = -1;
      stallsGroup.add(leftPivot);
      gateDoors.push(leftPivot);

      const rightPivot = new THREE.Group();
      rightPivot.position.set(lx + stallSpacing - 0.08, 1.2, 0.95);
      const rDoor = new THREE.Mesh(doorGeo, doorMat);
      rDoor.position.set(-stallSpacing * 0.23, 0, 0);
      rightPivot.add(rDoor);
      rightPivot.userData.side = 1;
      stallsGroup.add(rightPivot);
      gateDoors.push(rightPivot);
    }
  }
  group.add(stallsGroup);

  let gateTowProgress = 0;
  const gateBasePos = startCenter.clone();
  const gateBaseYaw = Math.atan2(startFwd.x, startFwd.z);
  const updateStartGate = (minRunnerDistM: number, dt: number) => {
    if (minRunnerDistM > 18) {
      gateTowProgress = Math.min(1, gateTowProgress + dt * 0.55);
      const ease = gateTowProgress * gateTowProgress * (3 - 2 * gateTowProgress);
      const parkOffset = (halfWidthWorld + 22) * ease;
      stallsGroup.position.set(
        gateBasePos.x + startRight.x * parkOffset - startFwd.x * (ease * 6),
        gateBasePos.y,
        gateBasePos.z + startRight.z * parkOffset - startFwd.z * (ease * 6)
      );
      stallsGroup.rotation.y = gateBaseYaw + ease * 0.38;
      if (minRunnerDistM > 90 && stallsGroup.visible) {
        stallsGroup.visible = false;
      }
    }
  };

  // --- 8. Venue-Specific Architectural Grandstand & Giant Tote Board ---
  const standBaseOffset = course.id === 'shatin_awt' ? halfWidthWorld + 54 : halfWidthWorld + 30;
  const standAnchor = finPos.clone().addScaledVector(finRight, standBaseOffset);
  const standLen = course.straightLengthM * 0.92 * 0.72;
  const standGroundY = groundHeightAt(standAnchor.x, standAnchor.z);

  const grandstandGroup = new THREE.Group();
  const concreteMat = new THREE.MeshStandardMaterial({
    color:
      course.sceneryStyle === 'ascot'
        ? 0x944030
        : course.sceneryStyle === 'longchamp'
        ? 0xe0cfb6
        : 0xd8d5cb,
    roughness: 0.72,
    metalness: 0.08,
  });
  const trimSteelMat = new THREE.MeshStandardMaterial({
    color:
      course.sceneryStyle === 'shatin' || course.sceneryStyle === 'happy_valley'
        ? 0x0b261e
        : course.sceneryStyle === 'ascot' || course.sceneryStyle === 'tokyo'
        ? 0xe9eef2
        : 0x6b4726,
    roughness: 0.36,
    metalness: course.sceneryStyle === 'longchamp' ? 0.12 : 0.55,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: isNight ? 0xf5d68c : 0x2a516a,
    emissive: isNight ? 0xc2933e : 0x0b1a24,
    emissiveIntensity: isNight ? 0.8 : 0.16,
    roughness: 0.12,
    metalness: 0.88,
  });

  const crowdCanvas = document.createElement('canvas');
  crowdCanvas.width = 256;
  crowdCanvas.height = 128;
  const cctx = crowdCanvas.getContext('2d')!;
  cctx.fillStyle = '#25332D';
  cctx.fillRect(0, 0, 256, 128);
  const crowdColors = ['#F4F2EA', '#C9A24B', '#B8332A', '#3B6E8C', '#D8C3A5', '#2E5A47', '#E88D48'];
  for (let row = 4; row < 124; row += 8) {
    for (let col = 2; col < 254; col += 5) {
      if (Math.random() < 0.84) {
        cctx.fillStyle = crowdColors[Math.floor(Math.random() * crowdColors.length)];
        cctx.fillRect(col, row, 3, 5);
      }
    }
  }
  const crowdTex = new THREE.CanvasTexture(crowdCanvas);
  crowdTex.colorSpace = THREE.SRGBColorSpace;
  crowdTex.wrapS = THREE.RepeatWrapping;
  crowdTex.repeat.set(7, 1);
  const crowdMat = new THREE.MeshStandardMaterial({ map: crowdTex, roughness: 0.86 });

  const lowerDeckGeo = new THREE.BoxGeometry(standLen, 7.5, 19);
  const upperDeckGeo = new THREE.BoxGeometry(standLen, 13.5, 14);
  const glassBoxGeo = new THREE.BoxGeometry(standLen - 8, 9.2, 1.8);
  const roofGeo = new THREE.BoxGeometry(standLen + 16, 2.2, 36);
  const fasciaGeo = new THREE.BoxGeometry(standLen + 16, 1.4, 0.9);
  const columnGeo = new THREE.CylinderGeometry(0.55, 0.72, 24.5, 8);
  const ribGeo = new THREE.BoxGeometry(1.1, 1.4, 34);
  disposables.push(
    concreteMat,
    trimSteelMat,
    glassMat,
    crowdTex,
    crowdMat,
    lowerDeckGeo,
    upperDeckGeo,
    glassBoxGeo,
    roofGeo,
    fasciaGeo,
    columnGeo,
    ribGeo
  );

  const lowerDeck = new THREE.Mesh(lowerDeckGeo, crowdMat);
  lowerDeck.position.set(0, 3.75, -5.5);
  const upperDeck = new THREE.Mesh(upperDeckGeo, concreteMat);
  upperDeck.position.set(0, 14.5, 4.5);
  const glassFacade = new THREE.Mesh(glassBoxGeo, glassMat);
  glassFacade.position.set(0, 15.2, -3.2);
  const roof = new THREE.Mesh(roofGeo, trimSteelMat);
  roof.position.set(0, 25.2, -3.8);
  const goldFascia = new THREE.Mesh(fasciaGeo, goldTrimMat);
  goldFascia.position.set(0, 24.4, -21.5);
  grandstandGroup.add(lowerDeck, upperDeck, glassFacade, roof, goldFascia);

  const pierCount = 7;
  for (let i = 0; i < pierCount; i++) {
    const px = -standLen * 0.45 + (i / (pierCount - 1)) * standLen * 0.9;
    const col = new THREE.Mesh(columnGeo, trimSteelMat);
    col.position.set(px, 12.2, -13.5);
    const rib = new THREE.Mesh(ribGeo, concreteMat);
    rib.position.set(px, 24.2, -4.0);
    grandstandGroup.add(col, rib);
  }

  if (course.sceneryStyle === 'ascot') {
    const flagPoleGeo = new THREE.CylinderGeometry(0.08, 0.1, 7.5, 6);
    const pennantGeo = new THREE.BoxGeometry(3.2, 1.6, 0.08);
    const bluePennantMat = new THREE.MeshStandardMaterial({ color: 0x16387a, roughness: 0.65 });
    const redPennantMat = new THREE.MeshStandardMaterial({ color: 0xa61c28, roughness: 0.65 });
    disposables.push(flagPoleGeo, pennantGeo, bluePennantMat, redPennantMat);
    for (let i = 0; i < 6; i++) {
      const fx = -standLen * 0.42 + (i / 5) * standLen * 0.84;
      const fp = new THREE.Mesh(flagPoleGeo, goldTrimMat);
      fp.position.set(fx, 29.8, -16.5);
      const fl = new THREE.Mesh(pennantGeo, i % 2 === 0 ? bluePennantMat : redPennantMat);
      fl.position.set(fx + 1.6, 32.4, -16.5);
      grandstandGroup.add(fp, fl);
    }
  }

  if (course.sceneryStyle === 'tokyo') {
    const archGeo = new THREE.TorusGeometry(standLen * 0.46, 0.85, 8, 28, Math.PI);
    const archMesh = new THREE.Mesh(archGeo, trimSteelMat);
    archMesh.position.set(0, 26.2, -12);
    archMesh.scale.set(1.0, 0.28, 1.0);
    disposables.push(archGeo);
    grandstandGroup.add(archMesh);
  }

  grandstandGroup.position.set(
    standAnchor.x - finFwd.x * (standLen * 0.22),
    standGroundY,
    standAnchor.z - finFwd.z * (standLen * 0.22)
  );
  grandstandGroup.rotation.y = Math.atan2(finRight.x, finRight.z);
  group.add(grandstandGroup);

  // Home Straight Hoarding Boards
  const boardCanvas = document.createElement('canvas');
  boardCanvas.width = 512;
  boardCanvas.height = 64;
  const bctx = boardCanvas.getContext('2d')!;
  bctx.fillStyle = course.sceneryStyle === 'ascot' ? '#12295A' : '#0B261E';
  bctx.fillRect(0, 0, 512, 64);
  bctx.fillStyle = '#C9A24B';
  bctx.fillRect(0, 0, 512, 6);
  bctx.fillRect(0, 58, 512, 6);
  bctx.fillStyle = '#F5F2EA';
  bctx.font = 'bold 26px serif';
  bctx.textAlign = 'center';
  bctx.textBaseline = 'middle';
  bctx.fillText(`${course.name}  ·  ${course.characteristics[2] ?? 'CHAMPIONSHIP'}`, 256, 33);
  const boardTex = new THREE.CanvasTexture(boardCanvas);
  boardTex.colorSpace = THREE.SRGBColorSpace;
  boardTex.wrapS = THREE.RepeatWrapping;
  boardTex.repeat.set(8, 1);
  const boardMat = new THREE.MeshStandardMaterial({
    map: boardTex,
    emissive: isNight ? 0xffffff : 0x000000,
    emissiveMap: boardTex,
    emissiveIntensity: isNight ? 0.45 : 0,
    roughness: 0.42,
  });
  const boardGeo = new THREE.BoxGeometry(standLen, 1.5, 0.3);
  disposables.push(boardTex, boardMat, boardGeo);

  const hoarding = new THREE.Mesh(boardGeo, boardMat);
  const hoardPos = finPos
    .clone()
    .addScaledVector(finRight, halfWidthWorld + 4.5)
    .addScaledVector(finFwd, -standLen * 0.22);
  hoarding.position.set(hoardPos.x, groundHeightAt(hoardPos.x, hoardPos.z) + 0.9, hoardPos.z);
  hoarding.rotation.y = Math.atan2(finRight.x, finRight.z);
  group.add(hoarding);

  // Giant Infield Diamond Vision Screen
  const screenCanvas = document.createElement('canvas');
  screenCanvas.width = 512;
  screenCanvas.height = 192;
  const sctx = screenCanvas.getContext('2d')!;
  sctx.fillStyle = '#081C15';
  sctx.fillRect(0, 0, 512, 192);
  sctx.strokeStyle = '#C9A24B';
  sctx.lineWidth = 8;
  sctx.strokeRect(8, 8, 496, 176);
  sctx.fillStyle = '#DFBE72';
  sctx.font = 'bold 38px serif';
  sctx.textAlign = 'center';
  sctx.fillText(course.name, 256, 78);
  sctx.fillStyle = '#F5F2EA';
  sctx.font = 'bold 26px monospace';
  sctx.fillText(`${raceDistanceM}M · LIVE BROADCAST`, 256, 134);
  const screenTex = new THREE.CanvasTexture(screenCanvas);
  screenTex.colorSpace = THREE.SRGBColorSpace;
  const screenMat = new THREE.MeshStandardMaterial({
    map: screenTex,
    emissive: 0xffffff,
    emissiveMap: screenTex,
    emissiveIntensity: isNight ? 0.95 : 0.42,
    roughness: 0.22,
  });
  const screenGeo = new THREE.BoxGeometry(42, 14, 1.8);
  const screenLegGeo = new THREE.CylinderGeometry(1.0, 1.25, 12, 8);
  const screenLegMat = new THREE.MeshStandardMaterial({ color: 0x2b3330, metalness: 0.65, roughness: 0.35 });
  disposables.push(screenTex, screenMat, screenGeo, screenLegGeo, screenLegMat);

  const screenGroup = new THREE.Group();
  const screenMesh = new THREE.Mesh(screenGeo, screenMat);
  screenMesh.position.y = 16;
  const legL = new THREE.Mesh(screenLegGeo, screenLegMat);
  legL.position.set(-12, 6, 0);
  const legR = new THREE.Mesh(screenLegGeo, screenLegMat);
  legR.position.set(12, 6, 0);
  screenGroup.add(screenMesh, legL, legR);
  const screenAnchor = finPos
    .clone()
    .addScaledVector(finRight, -(halfWidthWorld + (course.id === 'shatin_turf' ? 48 : 30)));
  screenGroup.position.set(
    screenAnchor.x,
    groundHeightAt(screenAnchor.x, screenAnchor.z),
    screenAnchor.z
  );
  screenGroup.rotation.y = Math.atan2(finRight.x, finRight.z);
  group.add(screenGroup);

  // --- 9. Venue-Specific Iconic Scenery & Landmarks ---
  if (course.sceneryStyle === 'shatin') {
    const lakeW = course.id === 'shatin_awt' ? 54 : 74;
    const pondGeo = new THREE.CircleGeometry(lakeW, 36);
    pondGeo.rotateX(-Math.PI / 2);
    const pondMat = new THREE.MeshStandardMaterial({
      color: isNight ? 0x0d2638 : 0x165a78,
      roughness: 0.08,
      metalness: 0.48,
    });
    const bridgeGeo = new THREE.BoxGeometry(lakeW * 1.45, 0.9, 3.6);
    const bridgeMat = new THREE.MeshStandardMaterial({ color: 0x875c36, roughness: 0.8 });
    const pavRoofGeo = new THREE.ConeGeometry(8.5, 4.2, 8);
    const pavRoofMat = new THREE.MeshStandardMaterial({ color: 0x124536, roughness: 0.45 });
    const pavBaseGeo = new THREE.CylinderGeometry(5.5, 6.0, 3.4, 8);
    disposables.push(pondGeo, pondMat, bridgeGeo, bridgeMat, pavRoofGeo, pavRoofMat, pavBaseGeo);

    const pondY = groundHeightAt(0, 0) + 0.14;
    const pond = new THREE.Mesh(pondGeo, pondMat);
    pond.position.set(0, pondY, 0);
    const bridge = new THREE.Mesh(bridgeGeo, bridgeMat);
    bridge.position.set(0, pondY + 1.2, 0);
    const pavBase = new THREE.Mesh(pavBaseGeo, concreteMat);
    pavBase.position.set(lakeW * 0.25, pondY + 1.7, -lakeW * 0.22);
    const pavRoof = new THREE.Mesh(pavRoofGeo, pavRoofMat);
    pavRoof.position.set(lakeW * 0.25, pondY + 5.2, -lakeW * 0.22);
    group.add(pond, bridge, pavBase, pavRoof);

    // Shing Mun River (城門河) Ribbon Outside Backstretch
    const riverGeo = new THREE.PlaneGeometry(1650, 95);
    riverGeo.rotateX(-Math.PI / 2);
    const riverMat = new THREE.MeshStandardMaterial({
      color: 0x185a78,
      roughness: 0.1,
      metalness: 0.5,
    });
    disposables.push(riverGeo, riverMat);
    const river = new THREE.Mesh(riverGeo, riverMat);
    river.position.set(0, -0.3, 310);
    group.add(river);
  } else if (course.sceneryStyle === 'happy_valley') {
    const pitchCanvas = document.createElement('canvas');
    pitchCanvas.width = 512;
    pitchCanvas.height = 256;
    const pctx = pitchCanvas.getContext('2d')!;
    pctx.fillStyle = '#1D6B37';
    pctx.fillRect(0, 0, 512, 256);
    for (let x = 0; x < 512; x += 32) {
      if ((x / 32) % 2 === 0) {
        pctx.fillStyle = 'rgba(255,255,255,0.06)';
        pctx.fillRect(x, 0, 32, 256);
      }
    }
    pctx.strokeStyle = 'rgba(245,248,242,0.78)';
    pctx.lineWidth = 4;
    pctx.strokeRect(20, 20, 472, 216);
    pctx.beginPath();
    pctx.moveTo(256, 20);
    pctx.lineTo(256, 236);
    pctx.stroke();
    pctx.beginPath();
    pctx.arc(256, 128, 36, 0, Math.PI * 2);
    pctx.stroke();
    pctx.strokeRect(20, 74, 48, 108);
    pctx.strokeRect(444, 74, 48, 108);
    const pitchTex = new THREE.CanvasTexture(pitchCanvas);
    pitchTex.colorSpace = THREE.SRGBColorSpace;
    const pitchGeo = new THREE.PlaneGeometry(175, 92);
    pitchGeo.rotateX(-Math.PI / 2);
    const pitchMat = new THREE.MeshStandardMaterial({ map: pitchTex, roughness: 0.88, envMapIntensity: 0.08 });
    disposables.push(pitchTex, pitchGeo, pitchMat);
    const pitch = new THREE.Mesh(pitchGeo, pitchMat);
    pitch.position.set(0, groundHeightAt(0, 0) + 0.16, 0);
    group.add(pitch);

    const bldgGeo = new THREE.BoxGeometry(1, 1, 1);
    const winCanvas = document.createElement('canvas');
    winCanvas.width = 128;
    winCanvas.height = 256;
    const wctx = winCanvas.getContext('2d')!;
    wctx.fillStyle = '#0B1320';
    wctx.fillRect(0, 0, 128, 256);
    for (let y = 8; y < 248; y += 10) {
      for (let x = 6; x < 122; x += 13) {
        if (Math.random() < 0.68) {
          wctx.fillStyle = Math.random() < 0.72 ? '#F7D98C' : '#94D4EE';
          wctx.fillRect(x, y, 8, 5);
        }
      }
    }
    const winTex = new THREE.CanvasTexture(winCanvas);
    winTex.colorSpace = THREE.SRGBColorSpace;
    const bldgMat = new THREE.MeshStandardMaterial({
      map: winTex,
      emissive: 0xffe4a8,
      emissiveMap: winTex,
      emissiveIntensity: 0.88,
      roughness: 0.32,
      metalness: 0.4,
    });
    const crownGeo = new THREE.BoxGeometry(1, 1, 1);
    const crownMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    disposables.push(bldgGeo, winTex, bldgMat, crownGeo, crownMat);

    const bldgCount = 80;
    const bldgInst = new THREE.InstancedMesh(bldgGeo, bldgMat, bldgCount);
    const crownInst = new THREE.InstancedMesh(crownGeo, crownMat, bldgCount);
    const neonPalette = [0xf7d279, 0x7bd3ea, 0xff7b6b, 0x8ef0b8];
    const neonColor = new THREE.Color();

    for (let i = 0; i < bldgCount; i++) {
      const lutIdx = Math.floor((i / bldgCount) * LUT_SIZE);
      const pt = lut[lutIdx];
      const depthLayer = i % 3;
      const distOut = halfWidthWorld + 56 + depthLayer * 48 + ((i * 11) % 24);
      const bx = pt.x + pt.rx * distOut;
      const bz = pt.z + pt.rz * distOut;
      const gy = groundHeightAt(bx, bz);
      const h = 72 + ((i * 43) % 150) + depthLayer * 24;
      const w = 22 + ((i * 19) % 22);
      const d = 22 + ((i * 13) % 20);
      const yaw = Math.atan2(pt.fx, pt.fz);

      dummy.position.set(bx, gy + h * 0.5 - 2, bz);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(w, h, d);
      dummy.updateMatrix();
      bldgInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(bx, gy + h - 0.5, bz);
      dummy.scale.set(w * 0.68, 2.8, d * 0.68);
      dummy.updateMatrix();
      crownInst.setMatrixAt(i, dummy.matrix);
      neonColor.setHex(neonPalette[i % neonPalette.length]);
      crownInst.setColorAt(i, neonColor);
    }
    bldgInst.instanceMatrix.needsUpdate = true;
    bldgInst.computeBoundingSphere();
    crownInst.instanceMatrix.needsUpdate = true;
    if (crownInst.instanceColor) crownInst.instanceColor.needsUpdate = true;
    crownInst.computeBoundingSphere();
    group.add(bldgInst, crownInst);

    const pylonBaseGeo = new THREE.CylinderGeometry(1.1, 1.4, 5, 8);
    const pylonShaftGeo = new THREE.CylinderGeometry(0.55, 1.0, 44, 8);
    const crossArmGeo = new THREE.BoxGeometry(10.5, 0.8, 1.6);
    const lampGeo = new THREE.BoxGeometry(9.6, 4.0, 1.2);
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xfff8e7 });
    const beamGeo = new THREE.ConeGeometry(28, 56, 16, 1, true);
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xfff2cf,
      transparent: true,
      opacity: 0.065,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    const pylonMat = new THREE.MeshStandardMaterial({ color: 0x56606b, metalness: 0.78, roughness: 0.28 });
    disposables.push(pylonBaseGeo, pylonShaftGeo, crossArmGeo, lampGeo, lampMat, beamGeo, beamMat, pylonMat);

    for (let i = 0; i < 8; i++) {
      const idx = Math.floor((i / 8) * LUT_SIZE);
      const pt = lut[idx];
      const px = pt.x + pt.rx * (halfWidthWorld + 14);
      const pz = pt.z + pt.rz * (halfWidthWorld + 14);
      const py = groundHeightAt(px, pz);

      const tower = new THREE.Group();
      tower.position.set(px, py, pz);
      tower.lookAt(pt.x, py, pt.z);

      const pBase = new THREE.Mesh(pylonBaseGeo, pylonMat);
      pBase.position.y = 2.5;
      const pShaft = new THREE.Mesh(pylonShaftGeo, pylonMat);
      pShaft.position.y = 24;
      const pArm = new THREE.Mesh(crossArmGeo, pylonMat);
      pArm.position.y = 46;
      const pLamp = new THREE.Mesh(lampGeo, lampMat);
      pLamp.position.set(0, 48.2, 0.6);
      pLamp.rotation.x = 0.42;

      const beam = new THREE.Mesh(beamGeo, beamMat);
      beam.position.set(0, 26, 14);
      beam.rotation.x = -0.52;

      tower.add(pBase, pShaft, pArm, pLamp, beam);
      group.add(tower);
    }
  } else if (course.sceneryStyle === 'tokyo') {
    const keyakiSample = profile.sampleAtU(0.84);
    const kx = keyakiSample.x - keyakiSample.rx * (halfWidthWorld + 22);
    const kz = keyakiSample.z - keyakiSample.rz * (halfWidthWorld + 22);
    const ky = groundHeightAt(kx, kz);

    const keyakiGroup = new THREE.Group();
    keyakiGroup.position.set(kx, ky, kz);
    const kTrunkGeo = new THREE.CylinderGeometry(1.1, 1.9, 9.5, 10);
    const kCanopyGeo = new THREE.DodecahedronGeometry(6.8, 1);
    const kTrunkMat = new THREE.MeshStandardMaterial({ color: 0x3b2a1c, roughness: 0.94, envMapIntensity: 0.1 });
    const kLeafMat = new THREE.MeshStandardMaterial({
      color: 0x246b34,
      roughness: 0.88,
      flatShading: true,
      envMapIntensity: 0.08,
    });
    disposables.push(kTrunkGeo, kCanopyGeo, kTrunkMat, kLeafMat);

    const kTrunk = new THREE.Mesh(kTrunkGeo, kTrunkMat);
    kTrunk.position.y = 4.6;
    keyakiGroup.add(kTrunk);
    const canopyOffsets = [
      [0, 12.8, 0, 1.15],
      [4.2, 10.6, 2.5, 0.85],
      [-4.2, 10.8, -2.2, 0.88],
      [2.1, 11.4, -4.1, 0.82],
    ];
    canopyOffsets.forEach(([ox, oy, oz, sc]) => {
      const c = new THREE.Mesh(kCanopyGeo, kLeafMat);
      c.position.set(ox, oy, oz);
      c.scale.set(sc * 1.15, sc * 0.72, sc * 1.15);
      keyakiGroup.add(c);
    });
    group.add(keyakiGroup);

    const fujiGroup = new THREE.Group();
    fujiGroup.position.set(-1080, -25, -620);
    const fujiBaseGeo = new THREE.ConeGeometry(460, 265, 24);
    const fujiSnowGeo = new THREE.ConeGeometry(165, 98, 24);
    const fujiBaseMat = new THREE.MeshStandardMaterial({
      color: 0x2f4359,
      roughness: 0.95,
      flatShading: true,
      envMapIntensity: 0.1,
    });
    const fujiSnowMat = new THREE.MeshStandardMaterial({
      color: 0xf4f7fb,
      roughness: 0.72,
      flatShading: true,
    });
    disposables.push(fujiBaseGeo, fujiSnowGeo, fujiBaseMat, fujiSnowMat);

    const fujiBase = new THREE.Mesh(fujiBaseGeo, fujiBaseMat);
    fujiBase.position.y = 132;
    const fujiSnow = new THREE.Mesh(fujiSnowGeo, fujiSnowMat);
    fujiSnow.position.y = 216;
    fujiGroup.add(fujiBase, fujiSnow);
    group.add(fujiGroup);
  } else if (course.sceneryStyle === 'longchamp') {
    const eiffelGroup = new THREE.Group();
    eiffelGroup.position.set(820, groundHeightAt(820, -480) - 4, -480);
    const ironMat = new THREE.MeshStandardMaterial({
      color: 0x4b4238,
      metalness: 0.65,
      roughness: 0.48,
    });
    const legGeo = new THREE.BoxGeometry(7.5, 86, 7.5);
    const deck1Geo = new THREE.BoxGeometry(46, 5, 46);
    const midGeo = new THREE.CylinderGeometry(8.5, 20, 74, 4);
    midGeo.rotateY(Math.PI / 4);
    const deck2Geo = new THREE.BoxGeometry(20, 4.5, 20);
    const spireGeo = new THREE.CylinderGeometry(1.2, 8.5, 130, 4);
    spireGeo.rotateY(Math.PI / 4);
    const beaconGeo = new THREE.SphereGeometry(2.6, 8, 8);
    const beaconMat = new THREE.MeshBasicMaterial({ color: 0xffdf96 });
    disposables.push(ironMat, legGeo, deck1Geo, midGeo, deck2Geo, spireGeo, beaconGeo, beaconMat);

    const legCoords = [
      [-18, -18],
      [18, -18],
      [-18, 18],
      [18, 18],
    ];
    legCoords.forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(legGeo, ironMat);
      leg.position.set(lx * 0.72, 41, lz * 0.72);
      leg.lookAt(0, 120, 0);
      eiffelGroup.add(leg);
    });
    const d1 = new THREE.Mesh(deck1Geo, ironMat);
    d1.position.y = 78;
    const mid = new THREE.Mesh(midGeo, ironMat);
    mid.position.y = 116;
    const d2 = new THREE.Mesh(deck2Geo, ironMat);
    d2.position.y = 153;
    const spire = new THREE.Mesh(spireGeo, ironMat);
    spire.position.y = 218;
    const beacon = new THREE.Mesh(beaconGeo, beaconMat);
    beacon.position.y = 285;
    eiffelGroup.add(d1, mid, d2, spire, beacon);
    group.add(eiffelGroup);
  }

  // --- 10. Multi-Tiered Venue Trees + Hong Kong Tropical Palms ---
  const trunkGeo = new THREE.CylinderGeometry(0.24, 0.44, 5.2, 7);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x422d1e, roughness: 0.94, envMapIntensity: 0.08 });
  const lowCrownGeo =
    course.sceneryStyle === 'ascot'
      ? new THREE.DodecahedronGeometry(3.8, 1)
      : new THREE.ConeGeometry(3.3, 5.8, 9);
  const topCrownGeo =
    course.sceneryStyle === 'ascot'
      ? new THREE.DodecahedronGeometry(2.8, 1)
      : new THREE.ConeGeometry(2.3, 4.8, 9);
  const foliageMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.92,
    flatShading: true,
    envMapIntensity: 0.06,
  });
  disposables.push(trunkGeo, trunkMat, lowCrownGeo, topCrownGeo, foliageMat);

  const treeCount = course.sceneryStyle === 'longchamp' ? 190 : 145;
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
  const lowCrowns = new THREE.InstancedMesh(lowCrownGeo, foliageMat, treeCount);
  const topCrowns = new THREE.InstancedMesh(topCrownGeo, foliageMat, treeCount);
  const tmpColor = new THREE.Color();

  for (let i = 0; i < treeCount; i++) {
    const lutIdx = Math.floor((i / treeCount) * LUT_SIZE);
    const pt = lut[lutIdx];
    const isOuter = i % 4 !== 0;
    const offset = isOuter
      ? halfWidthWorld + (course.id === 'shatin_awt' ? 42 : 20) + (i % 6) * 14
      : -(halfWidthWorld + (course.id === 'shatin_turf' ? 36 : 16) + (i % 4) * 9);

    let tx = pt.x + pt.rx * offset;
    let tz = pt.z + pt.rz * offset;
    if (isOuter && Math.hypot(tx - grandstandGroup.position.x, tz - grandstandGroup.position.z) < standLen * 0.62) {
      tx += pt.rx * 58;
      tz += pt.rz * 58;
    }
    const ty = groundHeightAt(tx, tz);
    const sc = 0.85 + ((i * 13) % 10) * 0.068;

    dummy.position.set(tx, ty + 2.5 * sc, tz);
    dummy.rotation.set(0, i * 1.1, 0);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);

    dummy.position.set(tx, ty + (course.sceneryStyle === 'ascot' ? 6.0 : 6.2) * sc, tz);
    dummy.scale.set(sc * 1.12, sc, sc * 1.12);
    dummy.updateMatrix();
    lowCrowns.setMatrixAt(i, dummy.matrix);

    dummy.position.set(tx, ty + (course.sceneryStyle === 'ascot' ? 8.8 : 9.6) * sc, tz);
    dummy.rotation.set(0, i * 1.1 + 0.45, 0);
    dummy.scale.set(sc * 0.92, sc, sc * 0.92);
    dummy.updateMatrix();
    topCrowns.setMatrixAt(i, dummy.matrix);

    if (course.sceneryStyle === 'longchamp') {
      const autumn = [0xb8521e, 0xd48526, 0x3b6322, 0x94381c, 0xdea62e];
      tmpColor.setHex(autumn[i % autumn.length]);
    } else if (course.sceneryStyle === 'ascot') {
      const oak = [0x1c4d24, 0x26612d, 0x16401d, 0x2f6e32];
      tmpColor.setHex(oak[i % oak.length]);
    } else if (course.sceneryStyle === 'tokyo') {
      const jp = [0x1a4d28, 0x245e33, 0x154021, 0x2b6e3a];
      tmpColor.setHex(jp[i % jp.length]);
    } else {
      const hk = [0x184b26, 0x215c2e, 0x143e1f, 0x286b35];
      tmpColor.setHex(hk[i % hk.length]);
    }
    lowCrowns.setColorAt(i, tmpColor);
    tmpColor.multiplyScalar(1.1);
    topCrowns.setColorAt(i, tmpColor);
  }
  trunks.instanceMatrix.needsUpdate = true;
  lowCrowns.instanceMatrix.needsUpdate = true;
  topCrowns.instanceMatrix.needsUpdate = true;
  if (lowCrowns.instanceColor) lowCrowns.instanceColor.needsUpdate = true;
  if (topCrowns.instanceColor) topCrowns.instanceColor.needsUpdate = true;
  trunks.computeBoundingSphere();
  lowCrowns.computeBoundingSphere();
  topCrowns.computeBoundingSphere();
  group.add(trunks, lowCrowns, topCrowns);

  // Iconic Hong Kong Tropical Palms (Real Arching Multi-Frond Crowns for Sha Tin & Happy Valley!)
  if (course.sceneryStyle === 'shatin' || course.sceneryStyle === 'happy_valley') {
    const createPalmCrownGeo = () => {
      const pArr: number[] = [];
      const idxArr: number[] = [];
      let vCursor = 0;
      const bladeCount = 8;
      for (let b = 0; b < bladeCount; b++) {
        const yaw = (b / bladeCount) * Math.PI * 2;
        const cosY = Math.cos(yaw);
        const sinY = Math.sin(yaw);
        const segs = 4;
        for (let s = 0; s <= segs; s++) {
          const t = s / segs;
          const r = 0.25 + t * 3.1;
          const yOff = Math.sin(t * Math.PI * 0.78) * 1.1 - t * t * 1.45;
          const halfW = (1 - t * 0.78) * 0.56 * Math.sin(Math.max(0.2, t) * Math.PI * 0.85);
          const lx = r * cosY;
          const lz = r * sinY;
          const px = -sinY * halfW;
          const pz = cosY * halfW;
          pArr.push(lx - px, yOff - 0.1, lz - pz, lx, yOff + 0.08, lz, lx + px, yOff - 0.1, lz + pz);
          if (s < segs) {
            const row = vCursor + s * 3;
            idxArr.push(row, row + 3, row + 1, row + 1, row + 3, row + 4);
            idxArr.push(row + 1, row + 4, row + 2, row + 2, row + 4, row + 5);
          }
        }
        vCursor += (segs + 1) * 3;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pArr, 3));
      g.setIndex(idxArr);
      g.computeVertexNormals();
      return g;
    };

    const palmCount = 42;
    const pTrunkGeo = new THREE.CylinderGeometry(0.18, 0.34, 8.2, 7);
    const pTrunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4632, roughness: 0.92, envMapIntensity: 0.08 });
    const frondGeo = createPalmCrownGeo();
    const frondMat = new THREE.MeshStandardMaterial({
      color: 0x266b30,
      roughness: 0.85,
      side: THREE.DoubleSide,
      envMapIntensity: 0.06,
    });
    disposables.push(pTrunkGeo, pTrunkMat, frondGeo, frondMat);

    const pTrunks = new THREE.InstancedMesh(pTrunkGeo, pTrunkMat, palmCount);
    const pFronds = new THREE.InstancedMesh(frondGeo, frondMat, palmCount * 2);

    for (let i = 0; i < palmCount; i++) {
      const lutIdx = Math.floor((i / palmCount) * LUT_SIZE);
      const pt = lut[lutIdx];
      const off = i % 2 === 0 ? -(halfWidthWorld + 11) : halfWidthWorld + (course.id === 'shatin_awt' ? 37 : 15);
      const px = pt.x + pt.rx * off;
      const pz = pt.z + pt.rz * off;
      const py = groundHeightAt(px, pz);
      const sc = 0.88 + (i % 4) * 0.12;

      dummy.position.set(px, py + 4.1 * sc, pz);
      dummy.rotation.set((i % 3 - 1) * 0.04, i * 0.7, 0);
      dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      pTrunks.setMatrixAt(i, dummy.matrix);

      dummy.position.set(px, py + 8.1 * sc, pz);
      dummy.rotation.set(0, i * 0.9, 0);
      dummy.scale.set(sc * 1.1, sc, sc * 1.1);
      dummy.updateMatrix();
      pFronds.setMatrixAt(i * 2, dummy.matrix);

      dummy.position.set(px, py + 8.5 * sc, pz);
      dummy.rotation.set(0, i * 0.9 + 0.39, 0);
      dummy.scale.set(sc * 0.82, sc * 1.1, sc * 0.82);
      dummy.updateMatrix();
      pFronds.setMatrixAt(i * 2 + 1, dummy.matrix);
    }
    pTrunks.instanceMatrix.needsUpdate = true;
    pFronds.instanceMatrix.needsUpdate = true;
    pTrunks.computeBoundingSphere();
    pFronds.computeBoundingSphere();
    group.add(pTrunks, pFronds);
  }

  const minimapPoints: { x: number; z: number; y: number; slope: number; curvature: number }[] = [];
  for (let i = 0; i < LUT_SIZE; i += 6) {
    minimapPoints.push({
      x: lut[i].x,
      z: lut[i].z,
      y: lut[i].y,
      slope: lut[i].slope,
      curvature: lut[i].curvature,
    });
  }
  const tmpMiniPos = new THREE.Vector3();
  const tmpMiniF = new THREE.Vector3();
  const tmpMiniR = new THREE.Vector3();
  const getMinimapPos = (raceDistM: number, lateralM: number) => {
    sampleAtRaceDistance(raceDistM, lateralM, tmpMiniPos, tmpMiniF, tmpMiniR);
    return { x: tmpMiniPos.x, z: tmpMiniPos.z };
  };

  return {
    group,
    profile,
    totalLoopLengthM: course.circumferenceM,
    startLoopDistM,
    finishLoopDistM,
    gateDoors,
    updateStartGate,
    sampleAtRaceDistance,
    getMinimapPoints: () => minimapPoints,
    getMinimapPos,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
