import {
  ActiveRaceConfig,
  GoingType,
  RaceResult,
  RaceRunner,
  RunnerFinishEntry,
  TacticInstruction,
} from '../types/game';

export interface PlayerInputState {
  steer: number; // -1 (toward inner rail), 0, +1 (toward outer rail)
  paceUp: boolean;
  paceDown: boolean;
  crouch: boolean;
  whipTrigger: boolean;
  gateTrigger: boolean;
}

export interface RunnerSimState {
  runner: RaceRunner;
  distanceM: number;       // Progress along race centerline (0 -> totalDistanceM)
  laneM: number;           // Lateral distance from inner rail (1.2 -> trackWidth - 1.5)
  lateralVel: number;
  speedMps: number;
  stamina: number;         // 0..100
  anaerobic: number;       // 0..100
  paceLevel: number;       // 0=Hold, 1=Steady, 2=Urge, 3=Drive
  aiEffort: number;        // Smooth tactical cruising/sprinting effort 0..3
  aiTargetGapM: number;    // Authentic tactical gap behind leader during early/mid race
  gallopPhase: number;
  whipCooldown: number;    // seconds remaining
  whipAnim: number;        // 0..1
  whipCount: number;
  whipWarning: boolean;
  isDrafting: boolean;
  isBoxedIn: boolean;
  isCrouching: boolean;
  finished: boolean;
  finishTime: number;
  draftingSeconds: number;
  extraCornerMeters: number;
  earlyPosSum: number;
  earlySamples: number;
  sectionalMarks: number[];
  nextSectionalM: number;
  aiTargetLaneM: number;
  aiLaneLockTimer: number; // Prevents rapid left-right lane jitter/oscillation
  aiStraightFanned: boolean;
  aiDecisionTimer: number;
  aiSwingOutDistM: number;
  aiSprintDistM: number;
  aiRaceFormMod: number;
  gateDelaySec: number;
  gateLaunchSpeed: number;
  bumpCooldown: number;
  bumpRoll: number;
  checkedTimer: number;
  minorBumpCount: number;
  severeInterferenceCount: number;
  interferenceScore: number;
  interferedVictims: string[];
}

export interface RaceSimulation {
  phase: 'countdown' | 'gate_ready' | 'racing' | 'photo_finish' | 'finished';
  countdownTimer: number;
  lastCountdownBeep: number;
  gateCursor: number;
  gateCursorDir: number;
  gateBreakGrade: 'perfect' | 'good' | 'slow' | null;
  gateReactWindowSec: number; // Brief window right as gates fly open for player bonus reaction
  playerGateBoosted: boolean;
  elapsedSec: number;
  runners: RunnerSimState[];
  calloutText: string;
  calloutTimer: number;
  photoFinishTimer: number;
  lastWhipFlash: number; // 0..1 visual camera surge intensity
  lastCollisionImpact: number; // 0..1 decaying physical bump feedback
  finalStraightTriggered: boolean;
  paceScenario: 'slow' | 'normal' | 'brisk' | 'breakaway';
  frontTempoBias: number; // Varied front-runner pace mood per race (-0.14 .. +0.34)
  breakawayRunnerId: string | null;
  breakawayAnnounced: boolean;
}

export interface RaceStepCallbacks {
  onCountdownBeep?: (isUrgent: boolean) => void;
  onGateOpen: () => void;
  onWhip: () => void;
  onPaceShift?: (up: boolean) => void;
  onCollision?: (severity: number, isSevere: boolean) => void;
  onFinalStraight?: () => void;
  onPlayerFinish?: (position: number) => void;
}

const GOING_DRAG: Record<GoingType, number> = {
  good_to_firm: 0.982,
  good: 1.0,
  yielding: 1.028,
  soft: 1.060,
  standard_dirt: 1.012,
  muddy_dirt: 1.052,
};

const CLASS_SPEED_MULT: Record<ActiveRaceConfig['offer']['raceClass'], number> = {
  C5: 0.984,
  C4: 0.992,
  C3: 1.000,
  C2: 1.006,
  C1: 1.012,
  G3: 1.017,
  G2: 1.022,
  G1: 1.028,
};

interface SituationalModifiers {
  speedMult: number;
  midCruiseMod: number;
  drainMult: number;
}

function getSituationalRaceModifiers(config: ActiveRaceConfig): SituationalModifiers {
  const dist = config.offer.distance;
  // Authentic HKJC speed profile: brisk sprints (~1.015), steady miles (~0.996), controlled staying (~0.972)
  const distNorm = Math.max(0, Math.min(1, (dist - 1000) / 1400));
  const distSpeedMult = 1.015 - distNorm * 0.043;
  const distCruiseMod = 0.08 - distNorm * 0.24;

  const classMult = CLASS_SPEED_MULT[config.offer.raceClass] ?? 1.0;

  const isTightTrack = config.course.id === 'happy_valley' || config.course.surface === 'dirt';
  const courseSpeedMult = isTightTrack ? 0.992 : 1.0;
  const courseCruiseMod = isTightTrack ? -0.05 : 0.0;

  const isHeavyRain = config.weather === 'heavy_rain' || config.weather === 'night_rain';
  const isLightRain = config.weather === 'light_rain';
  const weatherSpeedMult = isHeavyRain ? 0.986 : isLightRain ? 0.995 : 1.0;

  const isSoftGround =
    config.going === 'soft' || config.going === 'yielding' || config.going === 'muddy_dirt';
  const groundCruiseMod =
    config.going === 'soft' || config.going === 'muddy_dirt'
      ? -0.09
      : config.going === 'yielding'
      ? -0.05
      : config.going === 'good_to_firm'
      ? 0.04
      : 0.0;

  const windCruiseMod = config.windSpeedMps > 2.5 ? -0.06 : 0;

  return {
    speedMult: distSpeedMult * classMult * courseSpeedMult * weatherSpeedMult,
    midCruiseMod: distCruiseMod + courseCruiseMod + groundCruiseMod + windCruiseMod,
    drainMult: isSoftGround ? 1.04 : dist >= 1800 ? 0.95 : 1.0,
  };
}

// Fast, authentic thoroughbred visual tempo (1.72x) with controlled mid-race stamina economy
export const RACE_PACING_SCALE = 1.72;
export const WHIP_COOLDOWN_SEC = 0.78;

export function createRaceSimulation(config: ActiveRaceConfig): RaceSimulation {
  const usableWidth = config.course.trackWidthM - 2.6;
  const fieldSize = config.runners.length;

  let frontRankCounter = 0;
  let stalkerRankCounter = 0;
  let midRankCounter = 0;
  let closerRankCounter = 0;

  const simRunners: RunnerSimState[] = config.runners.map((runner) => {
    const laneNorm = (runner.draw - 0.5) / Math.max(1, fieldSize);
    const startLane = 1.4 + laneNorm * usableWidth * 0.85;
    const style = runner.horse.runningStyle;

    let targetGapM = 0;
    let initEffort = 1.0;
    let aiGateLaunch = 7.4;
    let gateDelay = 0.06;

    // Scale early tactical spacing by race distance so 1000m-1200m sprints stay compact while 1600m-2400m stretch naturally
    const distGapScale = Math.max(0.62, Math.min(1.12, config.offer.distance / 1600));

    if (style === 'front') {
      targetGapM = (frontRankCounter * 2.0 + Math.random() * 1.2) * distGapScale; // Lead pack: 0 - 1.5 lengths
      frontRankCounter++;
      initEffort = 1.85;
      aiGateLaunch = 8.6 + (runner.jockeyStats.gate / 100) * 1.8 + Math.random() * 0.5;
      gateDelay = Math.max(0.01, 0.07 - (runner.jockeyStats.gate / 100) * 0.05);
    } else if (style === 'stalker') {
      targetGapM = (4.8 + stalkerRankCounter * 1.9 + Math.random() * 1.4) * distGapScale; // 2 - 4 lengths behind
      stalkerRankCounter++;
      initEffort = 1.28;
      aiGateLaunch = 7.5 + (runner.jockeyStats.gate / 100) * 1.5 + Math.random() * 0.5;
      gateDelay = Math.max(0.03, 0.12 - (runner.jockeyStats.gate / 100) * 0.06);
    } else if (style === 'midfield') {
      targetGapM = (10.5 + midRankCounter * 2.1 + Math.random() * 1.6) * distGapScale; // 4.5 - 6.5 lengths behind
      midRankCounter++;
      initEffort = 0.95;
      aiGateLaunch = 6.6 + (runner.jockeyStats.gate / 100) * 1.3 + Math.random() * 0.5;
      gateDelay = Math.max(0.05, 0.16 - (runner.jockeyStats.gate / 100) * 0.07);
    } else {
      // Closer: settles 7 - 9.5 lengths off the pace (or ~5 lengths in sprints) before unleashing big kick
      targetGapM = (16.2 + closerRankCounter * 2.2 + Math.random() * 1.8) * distGapScale;
      closerRankCounter++;
      initEffort = 0.58;
      aiGateLaunch = 5.6 + (runner.jockeyStats.gate / 100) * 1.2 + Math.random() * 0.5;
      gateDelay = Math.max(0.07, 0.2 - (runner.jockeyStats.gate / 100) * 0.07);
    }

    // Spread committed racing lanes cleanly so horses run in natural smooth tracks without weaving
    const laneSlot = runner.clothNumber % 4;
    const initialBandLane =
      style === 'front'
        ? 1.55 + (runner.clothNumber % 3) * 1.35
        : style === 'stalker'
        ? 2.1 + laneSlot * 1.55
        : style === 'midfield'
        ? 2.5 + laneSlot * 1.8
        : 2.2 + (runner.clothNumber % 3) * 1.7;

    return {
      runner,
      distanceM: 0,
      laneM: startLane,
      lateralVel: 0,
      speedMps: 0,
      stamina: 100,
      anaerobic: 100,
      paceLevel: runner.isPlayer ? 1 : Math.round(initEffort),
      aiEffort: initEffort,
      aiTargetGapM: targetGapM,
      gallopPhase: Math.random() * Math.PI * 2,
      whipCooldown: 0,
      whipAnim: 0,
      whipCount: 0,
      whipWarning: false,
      isDrafting: false,
      isBoxedIn: false,
      isCrouching: false,
      finished: false,
      finishTime: 0,
      draftingSeconds: 0,
      extraCornerMeters: 0,
      earlyPosSum: 0,
      earlySamples: 0,
      sectionalMarks: [],
      nextSectionalM: 400,
      aiTargetLaneM: Math.min(usableWidth, initialBandLane),
      aiLaneLockTimer: 1.6 + Math.random() * 1.2, // Hold steady racing line out of the stalls!
      aiStraightFanned: false,
      aiDecisionTimer: 0.25 + Math.random() * 0.25,
      aiSwingOutDistM:
        style === 'closer'
          ? config.offer.distance - Math.min(620, config.offer.distance * 0.45)
          : style === 'midfield'
          ? config.offer.distance - Math.min(540, config.offer.distance * 0.4)
          : config.offer.distance - Math.min(440, config.offer.distance * 0.34),
      aiSprintDistM:
        style === 'closer'
          ? Math.min(640, config.offer.distance * 0.48) + Math.random() * 55
          : style === 'midfield'
          ? Math.min(560, config.offer.distance * 0.43) + Math.random() * 50
          : Math.min(460, config.offer.distance * 0.36) + Math.random() * 45,
      aiRaceFormMod: runner.isPlayer ? 0 : (Math.random() - 0.46) * 0.26,
      gateDelaySec: runner.isPlayer ? 0 : gateDelay,
      gateLaunchSpeed: aiGateLaunch,
      bumpCooldown: 0,
      bumpRoll: 0,
      checkedTimer: 0,
      minorBumpCount: 0,
      severeInterferenceCount: 0,
      interferenceScore: 0,
      interferedVictims: [],
    };
  });

  // Roll per-race front-runner pace personality so each race feels fresh & unpredictable
  const aiFrontRunners = simRunners.filter((sr) => !sr.runner.isPlayer && sr.runner.horse.runningStyle === 'front');
  const scenarioRoll = Math.random();
  let paceScenario: RaceSimulation['paceScenario'] = 'normal';
  let frontTempoBias = (Math.random() - 0.5) * 0.14;
  let breakawayRunnerId: string | null = null;

  if (scenarioRoll < 0.19) {
    paceScenario = 'slow';
    frontTempoBias = -0.15 - Math.random() * 0.08;
  } else if (scenarioRoll < 0.42) {
    paceScenario = 'brisk';
    frontTempoBias = 0.14 + Math.random() * 0.12;
  } else if (scenarioRoll > 0.80 && aiFrontRunners.length > 0) {
    paceScenario = 'breakaway';
    frontTempoBias = 0.24 + Math.random() * 0.12;
    const chosen = aiFrontRunners[Math.floor(Math.random() * aiFrontRunners.length)];
    breakawayRunnerId = chosen.runner.id;
    chosen.aiEffort = 2.15;
    chosen.aiTargetGapM = 0;
  }

  return {
    phase: 'countdown',
    countdownTimer: 3.1,
    lastCountdownBeep: 4,
    gateCursor: 0.5,
    gateCursorDir: 1,
    gateBreakGrade: null,
    gateReactWindowSec: 0,
    playerGateBoosted: false,
    elapsedSec: 0,
    runners: simRunners,
    calloutText: '各駒已入閘，準備 3、2、1 倒數開閘！',
    calloutTimer: 3.2,
    photoFinishTimer: 0,
    lastWhipFlash: 0,
    lastCollisionImpact: 0,
    finalStraightTriggered: false,
    paceScenario,
    frontTempoBias,
    breakawayRunnerId,
    breakawayAnnounced: false,
  };
}

/**
 * 每幀真實賽馬陣形與流暢穩健物理步進：
 * - 經典 3、2、1 倒數開閘，開閘瞬間點擊可獲額外反應彈閘加成
 * - 對手馬匹穩定保持線道，僅於真正受阻且有空位時平滑切換一條線並鎖定 2.2 秒以上，徹底杜絕左右瘋狂搖擺
 * - 維持領放 / 前置 / 居中 / 後追真實馬群拉開陣形
 */
export function stepRaceSimulation(
  sim: RaceSimulation,
  config: ActiveRaceConfig,
  input: PlayerInputState,
  realDt: number,
  sampleTrackCurvSlope: (distM: number, laneM: number) => { curvature: number; slope: number },
  callbacks: RaceStepCallbacks
) {
  const clampedRealDt = Math.min(0.05, Math.max(0.001, realDt));
  const simDt = clampedRealDt * RACE_PACING_SCALE;
  const totalDist = config.offer.distance;
  const maxLaneM = config.course.trackWidthM - 1.3;
  const minLaneM = 1.25;

  if (sim.calloutTimer > 0) {
    sim.calloutTimer = Math.max(0, sim.calloutTimer - clampedRealDt);
  }
  if (sim.lastWhipFlash > 0) {
    sim.lastWhipFlash = Math.max(0, sim.lastWhipFlash - clampedRealDt * 2.6);
  }
  if (sim.lastCollisionImpact > 0) {
    sim.lastCollisionImpact = Math.max(0, sim.lastCollisionImpact - clampedRealDt * 3.4);
  }

  const difficulty = config.difficulty || 'normal';
  const gateOpenWindow = difficulty === 'easy' ? 0.62 : difficulty === 'hard' ? 0.3 : 0.42;
  const postGateWindow = difficulty === 'easy' ? 0.68 : difficulty === 'hard' ? 0.32 : 0.45;

  // --- Phase 1 & 2: Classic 3 - 2 - 1 Race Start Countdown ---
  if (sim.phase === 'countdown' || sim.phase === 'gate_ready') {
    sim.countdownTimer -= clampedRealDt;
    const currentSecMark = Math.ceil(sim.countdownTimer);
    if (currentSecMark < sim.lastCountdownBeep && currentSecMark >= 1) {
      sim.lastCountdownBeep = currentSecMark;
      callbacks.onCountdownBeep?.(currentSecMark === 1);
    }

    if (sim.countdownTimer <= 1.0 && sim.phase === 'countdown') {
      sim.phase = 'gate_ready';
      sim.calloutText = '準備開閘……1！';
      sim.calloutTimer = 1.1;
    }

    const player = sim.runners.find((r) => r.runner.isPlayer)!;
    const openGates = (grade: 'perfect' | 'good', launchSpeed: number, msg: string) => {
      sim.gateBreakGrade = grade;
      sim.playerGateBoosted = grade === 'perfect';
      player.gateDelaySec = 0;
      player.speedMps = launchSpeed;
      sim.runners.forEach((r) => {
        if (!r.runner.isPlayer) {
          r.speedMps = r.gateLaunchSpeed;
        }
      });
      sim.phase = 'racing';
      sim.gateReactWindowSec = grade === 'perfect' ? 0 : postGateWindow;
      sim.calloutText = msg;
      sim.calloutTimer = 2.0;
      callbacks.onGateOpen();
    };

    // If player reacts right at the final split-second ("1 -> GO!") they nail a perfect break
    if (input.gateTrigger) {
      input.gateTrigger = false;
      if (sim.countdownTimer <= gateOpenWindow) {
        sim.lastWhipFlash = 0.72;
        openGates('perfect', 9.6, '開閘！反應極佳，順勢彈出搶位！');
        return;
      } else {
        sim.calloutText = `請待倒數至開閘！(${Math.max(1, currentSecMark)})`;
        sim.calloutTimer = 0.9;
      }
    }

    // Automatic official gate release right at 0 ("3 -> 2 -> 1 -> 開閘！")
    if (sim.countdownTimer <= 0) {
      openGates('good', 7.6, '開閘！各駒飛馳出閘！（瞬間點擊／空白鍵可再催前）');
    }
    return;
  }

  if (sim.phase === 'finished') return;

  // Brief post-open reaction window: tapping whip/space within 0.45s after gate opens grants snappy start surge
  if (sim.gateReactWindowSec > 0) {
    sim.gateReactWindowSec = Math.max(0, sim.gateReactWindowSec - clampedRealDt);
  }

  // --- Phase 3: Active High-Stakes Competitive Racing Physics ---
  sim.elapsedSec += simDt;

  const sortedByDist = [...sim.runners].sort((a, b) => b.distanceM - a.distanceM);
  const player = sim.runners.find((r) => r.runner.isPlayer)!;

  if (!sim.finalStraightTriggered && totalDist - player.distanceM <= 420 && !player.finished) {
    sim.finalStraightTriggered = true;
    callbacks.onFinalStraight?.();
    sim.calloutText = '進入最後四百米直路衝刺！後上群馬開始發力，把握時機出鞭！';
    sim.calloutTimer = 2.6;
  }

  if (!player.finished) {
    if (input.paceUp) {
      const next = Math.min(3, player.paceLevel + 1);
      if (next !== player.paceLevel) {
        player.paceLevel = next;
        callbacks.onPaceShift?.(true);
      }
      input.paceUp = false;
    }
    if (input.paceDown) {
      const next = Math.max(0, player.paceLevel - 1);
      if (next !== player.paceLevel) {
        player.paceLevel = next;
        callbacks.onPaceShift?.(false);
      }
      input.paceDown = false;
    }
    player.isCrouching = input.crouch;

    if (input.whipTrigger) {
      input.whipTrigger = false;
      if (sim.gateReactWindowSec > 0 && !sim.playerGateBoosted) {
        sim.playerGateBoosted = true;
        sim.gateReactWindowSec = 0;
        sim.gateBreakGrade = 'perfect';
        player.speedMps += 2.2;
        sim.lastWhipFlash = 0.72;
        sim.calloutText = '完美彈閘加速！迅速搶佔理想位置！';
        sim.calloutTimer = 1.6;
        callbacks.onPaceShift?.(true);
      } else if (player.whipCooldown <= 0.14) {
        player.whipCount++;
        player.whipAnim = 1.0;
        player.whipCooldown = WHIP_COOLDOWN_SEC;
        sim.lastWhipFlash = 0.85;
        callbacks.onWhip();

        const whipPower = 0.68 + (player.runner.jockeyStats.whip / 100) * 0.56;
        const kickFactor = 0.72 + (player.runner.horse.kick / 100) * 0.54;

        if (player.whipCount > 7 && !player.whipWarning) {
          player.whipWarning = true;
          sim.calloutText = '競賽小組警告：用鞭超過上限，賽後將影響評分並削弱馬匹平衡！';
          sim.calloutTimer = 2.5;
        } else if (player.stamina <= 4) {
          sim.calloutText = '坐騎氣力已盡，打鞭無法再加速！';
          sim.calloutTimer = 1.6;
        } else if (totalDist - player.distanceM <= 520) {
          sim.calloutText = '直路精準打鞭催策！坐騎全力加速追趕！';
          sim.calloutTimer = 1.3;
        }

        const energyFactor =
          player.stamina <= 4 ? 0 : player.anaerobic > 12 ? 1.0 : 0.4;
        const overwhipFactor = player.whipCount > 7 ? 0 : 1.0;
        const diffWhipMult = difficulty === 'easy' ? 1.06 : difficulty === 'hard' ? 0.97 : 1.0;
        const boost = 0.92 * whipPower * kickFactor * energyFactor * overwhipFactor * diffWhipMult;
        player.speedMps += boost;
        player.anaerobic = Math.max(0, player.anaerobic - 14);
        player.stamina = Math.max(0, player.stamina - 2.4);
      }
    }
  }

  const goingDrag = GOING_DRAG[config.going];
  const isHeavySurface =
    config.going === 'soft' || config.going === 'yielding' || config.going === 'muddy_dirt';
  const sit = getSituationalRaceModifiers(config);

  const packFrontRunner = sortedByDist[0];
  const packSecondRunner = sortedByDist[1];
  const packFrontDistM = packFrontRunner?.distanceM ?? 0;
  const breakawayGapM =
    packFrontRunner && packSecondRunner ? packFrontRunner.distanceM - packSecondRunner.distanceM : 0;
  const isBreakawayActive =
    breakawayGapM >= 10.5 &&
    packFrontDistM >= 260 &&
    totalDist - packFrontDistM >= 360;

  if (isBreakawayActive && !sim.breakawayAnnounced && packFrontRunner) {
    sim.breakawayAnnounced = true;
    sim.calloutText = `「${packFrontRunner.runner.horse.name}」發動大逃戰術狂放領先！主馬群開始加力追趕！`;
    sim.calloutTimer = 3.0;
  }

  for (let idx = 0; idx < sim.runners.length; idx++) {
    const r = sim.runners[idx];
    if (r.gateDelaySec > 0) {
      r.gateDelaySec = Math.max(0, r.gateDelaySec - simDt);
      continue;
    }

    if (r.whipCooldown > 0) r.whipCooldown = Math.max(0, r.whipCooldown - clampedRealDt);
    if (r.whipAnim > 0) r.whipAnim = Math.max(0, r.whipAnim - clampedRealDt * 3.2);
    if (r.aiLaneLockTimer > 0) r.aiLaneLockTimer = Math.max(0, r.aiLaneLockTimer - clampedRealDt);
    if (r.bumpCooldown > 0) r.bumpCooldown = Math.max(0, r.bumpCooldown - clampedRealDt);
    if (r.checkedTimer > 0) r.checkedTimer = Math.max(0, r.checkedTimer - clampedRealDt);
    if (Math.abs(r.bumpRoll) > 0.001) {
      r.bumpRoll *= Math.max(0, 1 - clampedRealDt * 7.5);
    } else {
      r.bumpRoll = 0;
    }

    const remainingM = Math.max(0, totalDist - r.distanceM);
    const progress = Math.min(1, r.distanceM / totalDist);
    const { curvature, slope } = sampleTrackCurvSlope(r.distanceM, r.laneM);

    let drafting = false;
    let blockedSpeedCap = Infinity;
    let blockedLeft = false;
    let blockedRight = false;
    let straightAheadBlocked = false;

    for (let j = 0; j < sim.runners.length; j++) {
      if (j === idx) continue;
      const other = sim.runners[j];
      const dz = other.distanceM - r.distanceM;
      const dx = other.laneM - r.laneM;

      if (dz > 1.6 && dz < 8.5 && Math.abs(dx) < 1.65) {
        drafting = true;
      }
      if (dz > 0.35 && dz < 2.35 && Math.abs(dx) < 0.88) {
        blockedSpeedCap = Math.min(blockedSpeedCap, other.speedMps * 0.99);
      }
      if (dz > 0.35 && dz < 6.8 && Math.abs(dx) < 1.15 && other.speedMps <= r.speedMps + 0.5) {
        straightAheadBlocked = true;
      }
      if (Math.abs(dz) < 2.1) {
        // AI lane-awareness margin, or hard rail pin check
        const railLockedLeft = other.laneM <= minLaneM + 0.38;
        const railLockedRight = other.laneM >= maxLaneM - 0.38;
        if (dx > -1.28 && dx < 0 && (!r.runner.isPlayer || railLockedLeft)) blockedLeft = true;
        if (dx > 0 && dx < 1.28 && (!r.runner.isPlayer || railLockedRight)) blockedRight = true;
      }
    }

    r.isDrafting = drafting && !r.finished;
    r.isBoxedIn = blockedSpeedCap < Infinity && !r.finished;

    // --- Calm, Committed Thoroughbred AI Line & Pacing (ZERO jitter / fishtailing!) ---
    if (!r.runner.isPlayer && !r.finished) {
      r.aiDecisionTimer -= clampedRealDt;
      if (r.aiDecisionTimer <= 0) {
        r.aiDecisionTimer = 0.28 + Math.random() * 0.24;
        const style = r.runner.horse.runningStyle;
        const myRank = sortedByDist.indexOf(r) + 1;
        const gapBehindLeader = packFrontDistM - r.distanceM;

        if (remainingM > r.aiSprintDistM) {
          // Smoothly ease into a realistic mid-race breather after the 220m break, then wind up approaching the home turn
          const approachingStraight = remainingM < r.aiSprintDistM + 150 ? 0.34 : 0;
          const isDesignatedBreakaway = sim.breakawayRunnerId === r.runner.id;

          if (style === 'front') {
            if (isDesignatedBreakaway) {
              // Breakaway (大逃) pushes aggressively out front, paying extra solo stamina risk
              const runawayEffort = THREE_CLAMP(1.88 + sit.midCruiseMod * 0.45 + approachingStraight * 0.4, 1.62, 2.22);
              r.aiEffort = r.distanceM < 240 ? 2.28 : runawayEffort;
            } else {
              const cruiseLead = THREE_CLAMP(1.30 + sit.midCruiseMod + sim.frontTempoBias + approachingStraight, 0.96, 1.85);
              const cruisePress = THREE_CLAMP(1.42 + sit.midCruiseMod + sim.frontTempoBias + approachingStraight, 1.05, 1.95);
              const earlyBreakEffort = THREE_CLAMP(1.86 + sit.midCruiseMod * 0.5 + sim.frontTempoBias * 0.4, 1.50, 2.12);
              const desiredPace =
                r.distanceM < 220 ? earlyBreakEffort : myRank === 1 ? cruiseLead : cruisePress;
              // If chasing a runaway leader, pressers burn extra stamina to contain the gap (may backfire!)
              const chaseBoost = isBreakawayActive && myRank <= 5 ? 0.26 : 0;
              r.aiEffort =
                gapBehindLeader > r.aiTargetGapM + 3
                  ? Math.min(2.12, desiredPace + 0.28 + chaseBoost)
                  : Math.min(2.10, desiredPace + chaseBoost);
            }
          } else {
            // Smoothly coil closer from 36% race distance into the home turn so closers aren't stranded
            const coilFactor = progress < 0.36 ? 1.0 : Math.max(0.35, 1.0 - (progress - 0.36) * 1.9);
            const desiredGap = r.aiTargetGapM * coilFactor;
            const gapError = gapBehindLeader - desiredGap;
            // Stalkers & front-chasers spend extra mid-race stamina chasing a big breakaway (potentially backfiring late), while patient closers stay calmer!
            const breakawayChaseEffort =
              isBreakawayActive && gapBehindLeader > 11
                ? style === 'stalker'
                  ? 0.32
                  : style === 'midfield'
                  ? 0.16
                  : 0.06
                : 0;
            const baseCruise =
              style === 'stalker'
                ? THREE_CLAMP(1.06 + sit.midCruiseMod * 0.65 + sim.frontTempoBias * 0.35 + approachingStraight + breakawayChaseEffort, 0.84, 1.82)
                : style === 'midfield'
                ? THREE_CLAMP(0.92 + sit.midCruiseMod * 0.5 + approachingStraight + breakawayChaseEffort, 0.72, 1.52)
                : THREE_CLAMP(0.68 + sit.midCruiseMod * 0.4 + approachingStraight + breakawayChaseEffort, 0.50, 1.24);
            r.aiEffort = Math.max(0.15, Math.min(2.08, baseCruise + gapError * 0.082));
          }
          r.paceLevel = Math.round(r.aiEffort);
          r.isCrouching = true;

          // Committed lane changes ONLY when lock timer expired AND genuinely needed (never oscillating!)
          if (r.aiLaneLockTimer <= 0) {
            if (r.isBoxedIn) {
              if (!blockedRight && r.laneM < maxLaneM - 2.4) {
                r.aiTargetLaneM = Math.min(maxLaneM - 1.4, r.laneM + 2.0);
                r.aiLaneLockTimer = 2.2 + Math.random() * 0.8;
              } else if (!blockedLeft && r.laneM > minLaneM + 2.0) {
                r.aiTargetLaneM = Math.max(minLaneM + 0.3, r.laneM - 1.8);
                r.aiLaneLockTimer = 2.2 + Math.random() * 0.8;
              }
            } else if (curvature > 0.002 && !blockedLeft && r.laneM > 3.6) {
              // Calmly ease 1 lane closer to rail on sweeping turns if clear
              r.aiTargetLaneM = Math.max(minLaneM + 0.6, r.laneM - 1.4);
              r.aiLaneLockTimer = 2.6 + Math.random() * 0.8;
            }
          }
        } else {
          // HOME STRAIGHT SPRINT PHASE:
          // AI commits to FULL DRIVE to the wire (never artificially downshifting below player!)
          r.aiEffort = 3.0;
          r.paceLevel = 3;
          r.isCrouching = true;

          // Clean, decisive fan-out turning for home + agile straight gap-seeking without bulldozing rivals!
          if (!r.aiStraightFanned && r.distanceM > r.aiSwingOutDistM) {
            r.aiStraightFanned = true;
            if (myRank > 2 || r.isBoxedIn) {
              const preferredWideLane =
                style === 'closer'
                  ? 6.4 + (r.runner.clothNumber % 4) * 2.0
                  : style === 'midfield'
                  ? 4.6 + (r.runner.clothNumber % 4) * 1.7
                  : 2.2 + (r.runner.clothNumber % 3) * 1.4;
              if (!blockedRight || r.isBoxedIn) {
                r.aiTargetLaneM = Math.min(
                  maxLaneM - 1.0,
                  Math.max(r.laneM, preferredWideLane)
                );
              }
            }
            r.aiLaneLockTimer = 0.85;
          } else if (r.aiLaneLockTimer <= 0 && (r.isBoxedIn || straightAheadBlocked)) {
            // Probe candidate corridors inside/outside cleanly; only shift into genuinely safe open gaps!
            const probeOffsets = r.runner.clothNumber % 2 === 0 ? [1.65, 2.75, -1.6, -2.6] : [-1.6, 1.65, -2.6, 2.75];
            let chosenLane: number | null = null;
            for (let pIdx = 0; pIdx < probeOffsets.length; pIdx++) {
              const cand = r.laneM + probeOffsets[pIdx];
              if (cand < minLaneM + 0.25 || cand > maxLaneM - 0.5) continue;
              let laneClear = true;
              for (let k = 0; k < sim.runners.length; k++) {
                if (k === idx) continue;
                const other = sim.runners[k];
                const kDz = other.distanceM - r.distanceM;
                // Must be clear at target lane AND not cutting directly across someone's nose/flank
                if (Math.abs(kDz) < 2.25 && Math.abs(other.laneM - cand) < 1.18) {
                  laneClear = false;
                  break;
                }
                const minL = Math.min(r.laneM, cand);
                const maxL = Math.max(r.laneM, cand);
                if (Math.abs(kDz) < 1.9 && other.laneM >= minL - 0.45 && other.laneM <= maxL + 0.45) {
                  laneClear = false;
                  break;
                }
              }
              if (laneClear) {
                chosenLane = cand;
                break;
              }
            }
            if (chosenLane !== null) {
              r.aiTargetLaneM = chosenLane;
              r.aiLaneLockTimer = 0.72;
            } else {
              // Stay patiently behind if genuinely pocketed (cannot always find an opening!)
              r.aiLaneLockTimer = 0.42;
            }
          }

          if (
            remainingM < 490 &&
            r.whipCooldown <= 0 &&
            r.stamina > 4 &&
            r.whipCount < 7
          ) {
            r.whipCount++;
            r.whipAnim = 1.0;
            r.whipCooldown = 0.84 + Math.random() * 0.28;
            const aiWhipPower = 0.7 + (r.runner.jockeyStats.whip / 100) * 0.56;
            const aiKickFactor = 0.72 + (r.runner.horse.kick / 100) * 0.56;
            const aiEnergy = r.anaerobic > 12 ? 1.0 : 0.42;
            r.speedMps += 0.95 * aiWhipPower * aiKickFactor * aiEnergy;
            r.anaerobic = Math.max(0, r.anaerobic - 14);
            r.stamina = Math.max(0, r.stamina - 2.3);
          }
        }
      }

      // Smooth deadzone & gradual lateral velocity so rival horses track calmly and naturally
      const laneErr = r.aiTargetLaneM - r.laneM;
      const desiredLatVel =
        Math.abs(laneErr) < 0.14
          ? 0
          : THREE_CLAMP(laneErr * 0.9, -1, 1) * 2.15;
      r.lateralVel += (desiredLatVel - r.lateralVel) * Math.min(1, clampedRealDt * 4.5);
    } else if (r.runner.isPlayer && !r.finished) {
      r.aiEffort = r.paceLevel;
      const agility = 6.6 + (r.runner.jockeyStats.balance / 100) * 2.4;
      const desiredLatVel = input.steer * agility;
      r.lateralVel += (desiredLatVel - r.lateralVel) * Math.min(1, clampedRealDt * 13.5);
    } else {
      r.lateralVel *= Math.max(0, 1 - clampedRealDt * 5);
    }

    const prevLaneM = r.laneM;
    let nextLatVel = r.lateralVel;
    if (nextLatVel < 0 && blockedLeft) nextLatVel = Math.max(0, nextLatVel);
    if (nextLatVel > 0 && blockedRight) nextLatVel = Math.min(0, nextLatVel);
    r.laneM = Math.max(minLaneM, Math.min(maxLaneM, r.laneM + nextLatVel * clampedRealDt));
    // Keep lateralVel synchronized with ACTUAL displacement so blocked/rail horses never tilt visually!
    r.lateralVel = (r.laneM - prevLaneM) / clampedRealDt;

    // --- Golden Triangle Thoroughbred Velocity Physics ---
    // Symmetric rules for Player & AI: realistic tight finishes (nose to ~7 lengths across field)
    const horse = r.runner.horse;
    const jStats = r.runner.jockeyStats;
    const ratingNorm = (horse.rating - 25) / 110;
    const rivalDiffSpeed =
      !r.runner.isPlayer
        ? difficulty === 'easy'
          ? -0.14
          : difficulty === 'hard'
          ? 0.12
          : 0
        : 0;
    const baseTopSpeed =
      16.85 +
      (horse.speed / 100) * 1.18 +
      ratingNorm * 0.55 +
      (jStats.balance / 100) * 0.25 +
      (jStats.affinity / 100) * 0.22 +
      r.aiRaceFormMod +
      rivalDiffSpeed;

    const weightAdvantage = (126 - r.runner.carriedWeightLbs) * 0.0075;
    const aptitudeRatio = isHeavySurface ? (horse.goingAptitude - 65) / 100 : 0;
    const surfaceSpeedMult = 1 / goingDrag + aptitudeRatio * 0.028;

    // When stamina <= 5%, extra Drive (Pace 3) loses its sprint bonus symmetrically for BOTH player and AI!
    const rawEffortVal = r.runner.isPlayer ? r.paceLevel : r.aiEffort;
    const effortVal = r.stamina <= 5 ? Math.min(rawEffortVal, 2.0) : rawEffortVal;
    // Reward saved anaerobic energy & high kick stat with a genuine late-race turn of foot!
    const freshKickBonus = r.anaerobic > 25 && r.stamina > 22 ? 0.016 : 0;
    const maxDriveMult = 1.072 + (horse.kick / 100) * 0.056 + freshKickBonus;
    let paceTargetMult = 0.970;
    if (effortVal <= 1) {
      paceTargetMult = 0.905 + effortVal * (0.970 - 0.905);
    } else if (effortVal <= 2) {
      paceTargetMult = 0.970 + (effortVal - 1) * (1.014 - 0.970);
    } else {
      paceTargetMult = 1.014 + (effortVal - 2) * (maxDriveMult - 1.014);
    }

    const windPenalty = config.windSpeedMps * (r.isDrafting ? 0.008 : 0.052);
    const crouchBonus = r.isCrouching ? 0.16 : 0;
    const draftSpeedAssist = r.isDrafting ? 0.20 : 0;
    const slopeEffect = -slope * 4.2;

    // Realistic HKJC fatigue curve: front-runners who burn below 34% stamina start softening, giving closers a fair shot!
    const staminaFactor =
      r.stamina > 34
        ? 1.0
        : r.stamina > 12
        ? 0.935 + (r.stamina - 12) * (0.065 / 22)
        : 0.885 + r.stamina * (0.05 / 12);

    const isTightCourse = config.course.id === 'happy_valley' || config.course.surface === 'dirt';
    const outerCentrifugal = curvature * r.laneM * (isTightCourse ? 0.26 : 0.16);

    let targetSpeed = r.finished
      ? 12.0
      : (baseTopSpeed +
          weightAdvantage +
          crouchBonus +
          draftSpeedAssist +
          slopeEffect -
          windPenalty -
          outerCentrifugal) *
        sit.speedMult *
        paceTargetMult *
        surfaceSpeedMult *
        staminaFactor;

    if (targetSpeed > blockedSpeedCap) {
      targetSpeed = blockedSpeedCap;
    }
    if (r.checkedTimer > 0) {
      targetSpeed *= 0.92;
    }

    const accelRate =
      r.speedMps < targetSpeed
        ? 3.8 + (horse.kick / 100) * 1.9 + (jStats.whip / 100) * 0.55
        : 3.4;
    r.speedMps += (targetSpeed - r.speedMps) * Math.min(1, clampedRealDt * accelRate);
    r.speedMps = Math.max(0, Math.min(25.0, r.speedMps));

    // --- Calibrated Stamina Budget (Balanced across ALL classes C5..G1 and distances 1000m..2400m!) ---
    if (!r.finished) {
      const distanceScale = Math.pow(1600 / Math.max(1000, totalDist), 1.08);
      // Narrower, authentic endurance edge (~16% spread from stamina 40->95) so high-rating horses don't carry excessive leftover stamina
      const staminaEnduranceMult = THREE_CLAMP(1.08 - ((horse.stamina - 40) / 60) * 0.17, 0.90, 1.12);
      // Higher-rated / higher-class horses race at sharper intensity & speed pressure
      const classIntensityMult = 0.92 + ratingNorm * 0.18;
      const baseDrainPerSec =
        1.12 * distanceScale * sit.drainMult * staminaEnduranceMult * classIntensityMult;

      let paceDrainMult = 0.52;
      if (rawEffortVal <= 1) {
        paceDrainMult = 0.34 + rawEffortVal * (0.52 - 0.34);
      } else if (rawEffortVal <= 2) {
        paceDrainMult = 0.52 + (rawEffortVal - 1) * (0.86 - 0.52);
      } else {
        paceDrainMult = 0.86 + (rawEffortVal - 2) * (1.70 - 0.86);
      }

      const paceSkillSave = THREE_CLAMP(1 - ((jStats.pace - 50) / 100) * 0.14, 0.92, 1.03);
      const weightDrainMod = 1 - weightAdvantage * 0.2;
      const draftSave = r.isDrafting ? 0.64 : 1.0;
      const crouchSave = r.isCrouching ? 0.91 : 1.0;
      const goingDrain = isHeavySurface ? 1.15 - (horse.goingAptitude / 100) * 0.15 : 1.0;
      const uphillDrain = slope > 0.01 ? 1 + slope * 4.5 : 1.0;
      // Solo breakaway (大逃) faces extra aerodynamic & mental pressure when far clear ahead (fair difficulty for both Player & AI!)
      const isSoloRunaway =
        packFrontRunner === r && breakawayGapM >= 10.5 && remainingM > 360;
      const soloRunawayDrain = isSoloRunaway ? 1.14 : 1.0;

      const playerDiffDrain = r.runner.isPlayer
        ? difficulty === 'easy'
          ? 0.88
          : difficulty === 'hard'
          ? 1.09
          : 1.0
        : 1.0;

      const totalDrain =
        baseDrainPerSec *
        paceDrainMult *
        paceSkillSave *
        weightDrainMod *
        draftSave *
        crouchSave *
        goingDrain *
        uphillDrain *
        soloRunawayDrain *
        playerDiffDrain;

      r.stamina = Math.max(0, r.stamina - totalDrain * simDt);

      if (rawEffortVal <= 1.18 && r.stamina > 28) {
        r.anaerobic = Math.min(100, r.anaerobic + (r.isDrafting ? 5.6 : 2.6) * simDt);
      }
      if (r.isDrafting) {
        r.draftingSeconds += simDt;
      }
    }

    // Advance along centerline with realistic corner outer-lane ground loss (stronger on tight HV bends, gentler on big Sha Tin/Tokyo curves)
    const cornerGroundMult = isTightCourse ? 1.65 : 1.15;
    const laneExtraRatio =
      curvature > 0.0005 ? Math.max(0, (r.laneM - minLaneM) * curvature * cornerGroundMult) : 0;
    const rawStepM = r.speedMps * simDt;
    const centerlineStepM = rawStepM / (1 + laneExtraRatio);
    const groundLostThisTick = rawStepM - centerlineStepM;

    if (!r.finished && groundLostThisTick > 0) {
      r.extraCornerMeters += groundLostThisTick;
    }

    r.distanceM += centerlineStepM;
    r.gallopPhase += (r.speedMps / 16.0) * 19.6 * clampedRealDt;

    if (!r.finished && r.distanceM >= r.nextSectionalM && r.nextSectionalM <= totalDist) {
      r.sectionalMarks.push(sim.elapsedSec);
      r.nextSectionalM += 400;
    }

    if (!r.finished && progress > 0.25 && progress < 0.65) {
      r.earlyPosSum += sortedByDist.indexOf(r) + 1;
      r.earlySamples++;
    }

    if (!r.finished && r.distanceM >= totalDist) {
      r.finished = true;
      const overshoot = r.distanceM - totalDist;
      r.finishTime = Math.max(0.1, sim.elapsedSec - overshoot / Math.max(1, r.speedMps));
      if (r.sectionalMarks.length === 0 || totalDist % 400 !== 0) {
        r.sectionalMarks.push(r.finishTime);
      }
      if (r.runner.isPlayer) {
        sim.phase = 'photo_finish';
        sim.photoFinishTimer = 2.4;
        const playerPos =
          sim.runners.filter((x) => x.finished && x.finishTime < r.finishTime).length + 1;
        callbacks.onPlayerFinish?.(playerPos);
        sim.calloutText =
          playerPos === 1
            ? '衝過終點！漂亮奪得頭馬！'
            : playerPos <= 3
            ? `衝過終點！勇奪第 ${playerPos} 名跑入三甲！`
            : `衝過終點！最終以第 ${playerPos} 名完賽`;
        sim.calloutTimer = 4.0;
      }
    }
  }

  // --- Pairwise Physical Horse-to-Horse Collision & Interference Resolution ---
  // Horses can genuinely rub shoulders and nudge rivals off their line, while reckless shoving or cutting off triggers Stewards' Inquiry!
  const SEP_LANE_M = 1.06;
  const SEP_DIST_M = 2.04;
  for (let i = 0; i < sim.runners.length; i++) {
    const a = sim.runners[i];
    if (a.finished || a.gateDelaySec > 0) continue;

    for (let j = i + 1; j < sim.runners.length; j++) {
      const b = sim.runners[j];
      if (b.finished || b.gateDelaySec > 0) continue;

      const dz = b.distanceM - a.distanceM;
      const dx = b.laneM - a.laneM;
      const absDz = Math.abs(dz);
      const absDx = Math.abs(dx);

      if (absDz >= SEP_DIST_M || absDx >= SEP_LANE_M) continue;

      const penX = SEP_LANE_M - absDx;
      const penZ = SEP_DIST_M - absDz;

      // Determine lateral separation direction cleanly
      const signX =
        absDx > 0.03
          ? Math.sign(dx)
          : a.lateralVel !== b.lateralVel
          ? Math.sign(b.lateralVel - a.lateralVel) || 1
          : a.runner.clothNumber < b.runner.clothNumber
          ? 1
          : -1;

      const closingLat = (a.lateralVel - b.lateralVel) * signX;
      const isSideContact = absDz < 1.65 || absDx >= 0.45;

      if (isSideContact) {
        // Momentum & balance sharing: active aggressor pushes rival off their line, never a rigid brick wall!
        const aPush = Math.max(0.4, Math.abs(a.lateralVel) * 0.55 + (a.runner.jockeyStats.balance / 100) * 0.6);
        const bPush = Math.max(0.4, Math.abs(b.lateralVel) * 0.55 + (b.runner.jockeyStats.balance / 100) * 0.6);
        const totalPush = aPush + bPush;

        // Share displacement: aggressor moves rival more than itself (up to 64% push onto victim!)
        let moveA = -signX * penX * (bPush / totalPush);
        let moveB = signX * penX * (aPush / totalPush);

        // If one horse hits the inner or outer rail, absorb overflow on the other
        const nextA = THREE_CLAMP(a.laneM + moveA, minLaneM, maxLaneM);
        const remA = a.laneM + moveA - nextA;
        a.laneM = nextA;

        const nextB = THREE_CLAMP(b.laneM + moveB - remA, minLaneM, maxLaneM);
        const remB = b.laneM + moveB - remA - nextB;
        b.laneM = nextB;
        a.laneM = THREE_CLAMP(a.laneM - remB, minLaneM, maxLaneM);

        // Actually knock AI off its committed line instead of snapping right back
        if (!a.runner.isPlayer) {
          a.aiTargetLaneM = THREE_CLAMP(a.laneM + moveA * 0.5, minLaneM + 0.2, maxLaneM - 0.2);
          a.aiLaneLockTimer = Math.max(a.aiLaneLockTimer, 0.55);
        }
        if (!b.runner.isPlayer) {
          b.aiTargetLaneM = THREE_CLAMP(b.laneM + moveB * 0.5, minLaneM + 0.2, maxLaneM - 0.2);
          b.aiLaneLockTimer = Math.max(b.aiLaneLockTimer, 0.55);
        }

        // Visual shoulder roll & elastic velocity impulse
        const impactMag = THREE_CLAMP(Math.abs(closingLat) / 4.2 + penX * 0.45, 0.15, 1.0);
        if (Math.abs(closingLat) > 0.5 || penX > 0.14) {
          a.bumpRoll = THREE_CLAMP(-signX * impactMag * 0.24, -0.26, 0.26);
          b.bumpRoll = THREE_CLAMP(signX * impactMag * 0.24, -0.26, 0.26);
          a.lateralVel = a.lateralVel * 0.65 - signX * impactMag * 1.1;
          b.lateralVel = b.lateralVel * 0.65 + signX * impactMag * 1.1;
          a.speedMps = Math.max(8, a.speedMps - impactMag * 0.38);
          b.speedMps = Math.max(8, b.speedMps - impactMag * 0.38);
        }

        // Check Stewards' Interference if Player is involved in this contact
        if (a.runner.isPlayer || b.runner.isPlayer) {
          const playerRunner = a.runner.isPlayer ? a : b;
          const rivalRunner = a.runner.isPlayer ? b : a;
          const pSignToRival = rivalRunner.laneM >= playerRunner.laneM ? 1 : -1;
          const playerSteerTowardRival = playerRunner.lateralVel * pSignToRival;
          const playerAheadDiff = playerRunner.distanceM - rivalRunner.distanceM;
          const cuttingAcrossRival =
            playerAheadDiff > 0.15 &&
            playerAheadDiff < 1.95 &&
            playerSteerTowardRival > 1.85;

          if (playerRunner.bumpCooldown <= 0 && (closingLat > 0.6 || penX > 0.12)) {
            const isSevere =
              (playerSteerTowardRival > 2.4 && closingLat > 2.75) || cuttingAcrossRival;

            if (isSevere) {
              const sev = THREE_CLAMP(
                (closingLat - 2.0) * 0.36 + (cuttingAcrossRival ? 0.95 : 0.42),
                0.85,
                1.85
              );
              playerRunner.severeInterferenceCount++;
              playerRunner.interferenceScore += sev;
              playerRunner.bumpCooldown = 0.78;
              if (!playerRunner.interferedVictims.includes(rivalRunner.runner.horse.name)) {
                playerRunner.interferedVictims.push(rivalRunner.runner.horse.name);
              }
              rivalRunner.checkedTimer = 0.62;
              rivalRunner.speedMps = Math.max(8, rivalRunner.speedMps * 0.925);
              sim.lastCollisionImpact = 0.92;
              callbacks.onCollision?.(0.9, true);
              sim.calloutText = `競賽小組留意：碰撞動作過大，嚴重影響「${rivalRunner.runner.horse.name}」路線！`;
              sim.calloutTimer = 2.6;
            } else {
              playerRunner.minorBumpCount++;
              playerRunner.bumpCooldown = 0.52;
              sim.lastCollisionImpact = Math.max(sim.lastCollisionImpact, 0.34);
              callbacks.onCollision?.(0.32, false);
              if (sim.calloutTimer <= 0.2) {
                sim.calloutText = `雙駒貼身碰撞角力（「${rivalRunner.runner.horse.name}」）`;
                sim.calloutTimer = 1.4;
              }
            }
          }
        }
      } else {
        // Longitudinal heel-clip / cutting right across nose
        const front = dz >= 0 ? b : a;
        const back = dz >= 0 ? a : b;
        const relFrontSpeed = back.speedMps - front.speedMps;

        back.distanceM = Math.max(0, back.distanceM - penZ * 0.55);
        front.distanceM += penZ * 0.15;
        if (relFrontSpeed > 0.2) {
          back.speedMps = Math.max(8, front.speedMps * 0.955);
          back.checkedTimer = Math.max(back.checkedTimer, 0.42);
        }

        // If front horse is player and cut sideways right across back's nose -> careless crossing penalty!
        if (front.runner.isPlayer && Math.abs(front.lateralVel) > 2.25 && front.bumpCooldown <= 0) {
          front.severeInterferenceCount++;
          front.interferenceScore += 1.15;
          front.bumpCooldown = 0.78;
          if (!front.interferedVictims.includes(back.runner.horse.name)) {
            front.interferedVictims.push(back.runner.horse.name);
          }
          back.checkedTimer = 0.65;
          sim.lastCollisionImpact = 0.85;
          callbacks.onCollision?.(0.85, true);
          sim.calloutText = `競賽小組留意：過早切線搶位，迫使「${back.runner.horse.name}」勒避！`;
          sim.calloutTimer = 2.6;
        } else if (back.runner.isPlayer && back.bumpCooldown <= 0 && relFrontSpeed > 0.8) {
          // Player clipped heels from behind
          back.minorBumpCount++;
          back.bumpCooldown = 0.55;
          sim.lastCollisionImpact = Math.max(sim.lastCollisionImpact, 0.48);
          callbacks.onCollision?.(0.45, false);
        }
      }
    }
  }

  if (sim.phase === 'photo_finish') {
    sim.photoFinishTimer -= clampedRealDt;
    const allDone = sim.runners.every((r) => r.finished);
    if (sim.photoFinishTimer <= 0 || allDone) {
      sim.runners.forEach((r) => {
        if (!r.finished) {
          const rem = Math.max(0, totalDist - r.distanceM);
          r.finished = true;
          r.finishTime = sim.elapsedSec + rem / Math.max(16.2, r.speedMps);
        }
      });
      sim.phase = 'finished';
    }
  }
}

function THREE_CLAMP(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function evaluateTactic(
  tactic: TacticInstruction,
  avgEarlyRank: number,
  fieldSize: number,
  draftRatioPct: number,
  finalPos: number
): { met: boolean; summary: string } {
  if (finalPos === 1) {
    return { met: true, summary: '成功奪冠！練馬師與馬主對你的臨場發揮讚不絕口。' };
  }
  switch (tactic) {
    case 'lead':
      if (avgEarlyRank <= 2.8) {
        return { met: true, summary: '忠實執行前領戰術，成功於早段搶佔主動權。' };
      }
      return { met: false, summary: '練馬師原定搶放領先，但早段守位偏後，未能發揮前速優勢。' };
    case 'stalk':
      if (avgEarlyRank >= 1.5 && avgEarlyRank <= 5.2) {
        return { met: true, summary: '穩守前置好位，步速掌握得宜，深得練馬師信任。' };
      }
      return { met: false, summary: '早段走位與原定前置部署略有出入，練馬師希望下次更緊貼前駒。' };
    case 'cover_mid':
      if (draftRatioPct >= 12 || (avgEarlyRank >= 3.5 && avgEarlyRank <= fieldSize * 0.78)) {
        return { met: true, summary: '居中成功尋找遮擋省力，末段走勢凌厲。' };
      }
      return { met: false, summary: '中段較長時間暴露於外疊受風，未能充分留力。' };
    case 'close_late':
      if (avgEarlyRank >= fieldSize * 0.45) {
        return { met: true, summary: '早段沉著留後節省氣量，直路展現優秀後勁。' };
      }
      return { met: false, summary: '早段過於急進消耗體力，削弱了直路最後四百米的爆發力。' };
  }
}

export function finalizeRaceResult(sim: RaceSimulation, config: ActiveRaceConfig): RaceResult {
  const ordered = [...sim.runners].sort((a, b) => a.finishTime - b.finishTime);
  const winnerTime = ordered[0].finishTime;

  const playerSim = ordered.find((r) => r.runner.isPlayer)!;
  const origPlayerPos = ordered.indexOf(playerSim) + 1;

  // --- HKJC Stewards' Inquiry & Interference Penalty Evaluation ---
  let stewardRuling: 'none' | 'reprimand' | 'demoted' = 'none';
  let stewardFineHKD = 0;
  let demotedFromPosition: number | undefined;
  let officialOrdered = [...ordered];

  const victimText =
    playerSim.interferedVictims.length > 0
      ? `（受影響馬匹：${playerSim.interferedVictims.join('、')}）`
      : '';

  const difficulty = config.difficulty || 'normal';
  const demoteScoreThreshold = difficulty === 'easy' ? 4.2 : difficulty === 'hard' ? 2.5 : 3.2;
  const demoteSevereCount = difficulty === 'easy' ? 4 : difficulty === 'hard' ? 2 : 3;
  const repScoreThreshold = difficulty === 'easy' ? 2.1 : difficulty === 'hard' ? 1.15 : 1.5;

  if (playerSim.interferenceScore >= demoteScoreThreshold || playerSim.severeInterferenceCount >= demoteSevereCount) {
    stewardRuling = 'demoted';
    const demotePlaces = playerSim.interferenceScore >= 4.6 ? 4 : 2;
    const targetIdx = Math.min(ordered.length - 1, origPlayerPos - 1 + demotePlaces);
    if (targetIdx > origPlayerPos - 1) {
      demotedFromPosition = origPlayerPos;
      officialOrdered.splice(origPlayerPos - 1, 1);
      officialOrdered.splice(targetIdx, 0, playerSim);
    }
    stewardFineHKD = 12000;
  } else if (playerSim.interferenceScore >= repScoreThreshold || playerSim.severeInterferenceCount >= 1) {
    stewardRuling = 'reprimand';
    stewardFineHKD = 6000;
  }

  const playerPos = officialOrdered.indexOf(playerSim) + 1;

  const standings: RunnerFinishEntry[] = officialOrdered.map((r, idx) => {
    const diff = r.finishTime - winnerTime;
    const lengths = diff * 5.6;
    let marginText = '—';
    if (r.runner.isPlayer && demotedFromPosition) {
      marginText = `原第 ${demotedFromPosition} 名（貶第 ${idx + 1} 名）`;
    } else if (idx > 0) {
      if (lengths < 0.12) marginText = '鼻位';
      else if (lengths < 0.3) marginText = '短馬頭位';
      else if (lengths < 0.6) marginText = '頸位';
      else marginText = `${lengths.toFixed(1)} 馬位`;
    }
    return {
      clothNumber: r.runner.clothNumber,
      horseName: r.runner.horse.name,
      jockeyName: r.runner.jockeyName,
      isPlayer: r.runner.isPlayer,
      position: idx + 1,
      finishTime: r.finishTime,
      marginText,
      winOdds: r.runner.winOdds,
      rating: r.runner.horse.rating,
      silkPrimary: r.runner.horse.silkPrimary,
      silkSecondary: r.runner.horse.silkSecondary,
    };
  });

  let stewardSummary = '全場走線清白合規，未有任何不當碰撞紀錄。';
  if (stewardRuling === 'demoted') {
    stewardSummary = demotedFromPosition
      ? `競賽小組研訊裁定：比賽中出現多次大幅度碰撞或切線搶位，嚴重阻礙對手推進${victimText}，名次由第 ${demotedFromPosition} 名貶低至第 ${playerPos} 名，並罰款 HK$ ${stewardFineHKD.toLocaleString()}！`
      : `競賽小組研訊裁定：比賽中嚴重影響對手路線${victimText}，予以嚴厲譴責並罰款 HK$ ${stewardFineHKD.toLocaleString()}！`;
  } else if (stewardRuling === 'reprimand') {
    stewardSummary = `競賽小組研訊裁定：策騎變線動作過大並造成較重碰撞${victimText}，裁定不小心策騎警告及罰款 HK$ ${stewardFineHKD.toLocaleString()}。`;
  } else if (playerSim.minorBumpCount > 0) {
    stewardSummary = `途中雖有 ${playerSim.minorBumpCount} 次輕微貼身擦碰，惟屬正常賽道角力且未影響對手推進，競賽小組裁定無違規。`;
  }

  const splits: number[] = [];
  let prev = 0;
  for (const mark of playerSim.sectionalMarks) {
    const seg = mark - prev;
    if (seg > 5) {
      splits.push(Number(seg.toFixed(2)));
      prev = mark;
    }
  }
  const final400mTime =
    splits.length > 0 ? splits[splits.length - 1] : Number((playerSim.finishTime / 4).toFixed(2));

  const draftingRatioPct = Math.round(
    (playerSim.draftingSeconds / Math.max(1, playerSim.finishTime)) * 100
  );
  const avgEarlyRank =
    playerSim.earlySamples > 0 ? playerSim.earlyPosSum / playerSim.earlySamples : playerPos;
  const tacticEval = evaluateTactic(
    config.offer.tacticInstruction,
    avgEarlyRank,
    officialOrdered.length,
    draftingRatioPct,
    playerPos
  );

  const purseDist = [0.57, 0.22, 0.115, 0.06, 0.035];
  const horsePrize = playerPos <= 5 ? config.offer.purseHKD * purseDist[playerPos - 1] : 0;
  const rawJockeyShare = Math.round(horsePrize * 0.1) + 2200;
  const jockeyShare = Math.max(0, rawJockeyShare - stewardFineHKD);

  const beatExpectation = config.offer.expectedFinish - playerPos;
  const classRepMult =
    config.offer.raceClass === 'G1'
      ? 2.8
      : config.offer.raceClass === 'G2'
      ? 2.0
      : config.offer.raceClass === 'G3'
      ? 1.6
      : config.offer.raceClass === 'C1'
      ? 1.35
      : 1.0;

  let repDelta = 0;
  if (playerPos === 1) repDelta = Math.round(18 * classRepMult);
  else if (playerPos === 2) repDelta = Math.round(10 * classRepMult);
  else if (playerPos === 3) repDelta = Math.round(6 * classRepMult);
  else if (beatExpectation >= 2) repDelta = Math.round(4 * classRepMult);
  else if (playerPos >= officialOrdered.length - 1 && beatExpectation <= -3) repDelta = -5;
  else repDelta = 1;

  let trustDelta = 0;
  if (playerPos === 1) trustDelta = 11;
  else if (playerPos <= 3) trustDelta = 6;
  else if (beatExpectation >= 1) trustDelta = 3;
  else if (beatExpectation <= -3) trustDelta = -4;
  else trustDelta = 1;

  if (tacticEval.met) trustDelta += 3;
  if (playerSim.whipWarning) trustDelta -= 2;
  if (stewardRuling === 'reprimand') {
    repDelta -= 8;
    trustDelta -= 3;
  } else if (stewardRuling === 'demoted') {
    repDelta -= 18;
    trustDelta -= 6;
  }

  if (difficulty === 'easy') {
    if (repDelta > 0) repDelta = Math.round(repDelta * 1.25);
    if (trustDelta > 0) trustDelta += 1;
  } else if (difficulty === 'hard') {
    if (repDelta > 0) repDelta = Math.max(1, Math.round(repDelta * 0.85));
    else if (repDelta < 0) repDelta = Math.round(repDelta * 1.15);
  }

  // Slowed, realistic mastery-XP progression (every ~3-5 strong races converts into +1 stat point)
  const statDeltas: RaceResult['statDeltas'] = {};
  const statXpGains: RaceResult['statXpGains'] = {};

  if (sim.gateBreakGrade === 'perfect') statXpGains.gate = 28;
  if (draftingRatioPct >= 16) statXpGains.pace = 26;
  if (playerSim.extraCornerMeters < 10 && playerPos <= 5 && stewardRuling === 'none') {
    statXpGains.positioning = 26;
  }
  if (playerPos <= 3 && !playerSim.whipWarning && stewardRuling !== 'demoted') {
    statXpGains.whip = 24;
  }
  if (playerPos === 1 && stewardRuling === 'none') {
    statXpGains.balance = 24;
    statXpGains.affinity = 26;
  } else if (playerPos <= 5 && stewardRuling === 'none') {
    statXpGains.affinity = 10;
  }

  if (playerPos >= officialOrdered.length && beatExpectation <= -4) {
    statDeltas.pace = -1;
  }
  if (stewardRuling === 'reprimand') {
    statDeltas.positioning = -1;
  } else if (stewardRuling === 'demoted') {
    statDeltas.positioning = -1;
    statDeltas.balance = -1;
  }

  return {
    offer: config.offer,
    playerPosition: playerPos,
    demotedFromPosition,
    fieldSize: officialOrdered.length,
    finishTime: Number(playerSim.finishTime.toFixed(2)),
    sectionalSplits: splits,
    final400mTime,
    gateBreakGrade: sim.gateBreakGrade || 'good',
    draftingSeconds: Number(playerSim.draftingSeconds.toFixed(1)),
    draftingRatioPct,
    extraCornerMeters: Number(playerSim.extraCornerMeters.toFixed(1)),
    whipCount: playerSim.whipCount,
    whipPenalty: playerSim.whipWarning,
    minorBumpCount: playerSim.minorBumpCount,
    severeInterferenceCount: playerSim.severeInterferenceCount,
    stewardRuling,
    stewardSummary,
    stewardFineHKD,
    tacticMet: tacticEval.met && stewardRuling !== 'demoted',
    tacticSummary: tacticEval.summary,
    prizeMoneyShareHKD: jockeyShare,
    reputationDelta: repDelta,
    trainerTrustDelta: trustDelta,
    statDeltas,
    statXpGains,
    standings,
  };
}
