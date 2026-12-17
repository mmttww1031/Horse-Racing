import * as THREE from 'three';
import { RacecourseId, RacecourseSpec } from '../types/game';

export const WORLD_SCALE = 0.92;

export interface CourseProfilePoint {
  u: number;
  x: number;
  y: number;
  z: number;
  fx: number;
  fy: number;
  fz: number;
  rx: number; // Inward->Outward unit vector (or inside->outside)
  rz: number;
  curvature: number;
  slope: number;
  camberHeightM: number;
}

export interface CourseFeatureAnnotation {
  u: number;
  label: string;
  kind: 'uphill' | 'downhill' | 'sharp_turn' | 'false_straight' | 'landmark';
}

export interface CourseProfileData {
  course: RacecourseSpec;
  points: CourseProfilePoint[];
  straightU: number;
  finishU: number;
  trackWidthWorld: number;
  halfWidthWorld: number;
  worldPerLateralM: number;
  minElevM: number;
  maxElevM: number;
  annotations: CourseFeatureAnnotation[];
  sampleAtU: (u: number) => {
    x: number;
    y: number;
    z: number;
    fx: number;
    fy: number;
    fz: number;
    rx: number;
    rz: number;
    curvature: number;
    slope: number;
    camberHeightM: number;
  };
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - edge0) / Math.max(1e-6, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function getCourseElevation(course: RacecourseSpec, u: number): number {
  const w = ((u % 1) + 1) % 1;
  switch (course.id) {
    case 'tokyo': {
      // Famous "大坂" steep +4.4m uphill ramp in Tokyo's 525m home straight (~450m out to ~210m out),
      // holding a high plateau past the Winning Post (finishU ~ 0.21), then sweeping smoothly down through Turn 1-2.
      const climbUp = smoothstep(0.015, 0.118, w);
      const dropAfterWire = 1 - smoothstep(0.245, 0.43, w);
      const plateau = w < 0.25 ? climbUp : dropAfterWire;
      const backHollow = -1.35 * Math.sin(smoothstep(0.42, 0.86, w) * Math.PI);
      return plateau * 4.45 + backHollow;
    }
    case 'longchamp': {
      // Iconic ParisLongchamp 9.5m relief:
      // 1) Low Seine meadow after Turn 1 (u ~ 0.27..0.40) -> -2.2m
      // 2) Steep "La Montée" backstretch climb (u ~ 0.40..0.63) -> +6.8m!
      // 3) Fast "La Descente" plunge (u ~ 0.63..0.81) -> -1.0m
      // 4) False Straight & final bend -> Home Straight (+1.9m rise to +1.8m finish!)
      if (w < 0.21) {
        // Home straight rising steadily toward historic pavilion finish
        const t = smoothstep(0.0, 0.19, w);
        return -0.2 + t * 2.0;
      }
      if (w < 0.40) {
        // Descent from pavilion into lower Seine meadow
        const t = smoothstep(0.21, 0.39, w);
        return THREE.MathUtils.lerp(1.8, -2.3, t);
      }
      if (w < 0.63) {
        // Steep La Montée uphill climb!
        const t = smoothstep(0.40, 0.61, w);
        return THREE.MathUtils.lerp(-2.3, 6.8, t);
      }
      if (w < 0.81) {
        // Dramatic La Descente downhill sweep into the False Straight
        const t = smoothstep(0.63, 0.80, w);
        return THREE.MathUtils.lerp(6.8, -1.0, t);
      }
      // Fausse Ligne Droite & sweeping final bend into straight
      const t = smoothstep(0.81, 1.0, w);
      return THREE.MathUtils.lerp(-1.0, -0.2, t);
    }
    case 'ascot': {
      // Royal Ascot: Swooping downhill into Swinley Bottom (-3.8m around u = 0.46..0.58),
      // then a relentless +7.8m uphill grind around Swinley Bend & all the way up the 500m Royal Straight (+4.0m)!
      if (w < 0.24) {
        // Climbing all the way up the Royal Straight to the +4.0m Winning Post plateau
        const t = smoothstep(0.0, 0.19, w);
        return THREE.MathUtils.lerp(0.8, 4.0, t);
      }
      if (w < 0.50) {
        // Dropping down Old Paddock Turn into Swinley Bottom valley
        const t = smoothstep(0.24, 0.48, w);
        return THREE.MathUtils.lerp(4.0, -3.8, t);
      }
      if (w < 0.60) {
        return -3.8;
      }
      // Relentless Swinley Turn & straight approach climb
      const t = smoothstep(0.60, 1.0, w);
      return THREE.MathUtils.lerp(-3.8, 0.8, t);
    }
    case 'happy_valley': {
      // Wong Nai Chung Road backstretch climb (+3.1m) + fast downhill drop into sharp Home Turn -> flat 312m straight
      if (w < 0.24) {
        return smoothstep(0.04, 0.22, w) * 0.4;
      }
      if (w < 0.40) {
        return THREE.MathUtils.lerp(0.4, 3.1, smoothstep(0.24, 0.40, w));
      }
      if (w < 0.64) {
        return 3.1 + Math.sin(((w - 0.40) / 0.24) * Math.PI) * 0.35;
      }
      if (w < 0.94) {
        return THREE.MathUtils.lerp(3.1, 0.0, smoothstep(0.64, 0.92, w));
      }
      return 0.0;
    }
    case 'shatin_awt': {
      // Gently crowned inner all-weather ring
      return Math.sin(w * Math.PI * 2) * 0.35 + 0.15;
    }
    case 'shatin_turf':
    default: {
      // Fair, subtly undulating Hong Kong championship turf course
      return Math.sin(w * Math.PI * 2 - 0.35) * 0.55 + 0.3;
    }
  }
}

/**
 * Generates normalized dense XZ loop waypoints where segment [0 -> straightCount] is the Home Straight
 * moving along +X, at z = -baseZ * course.direction (so dir=+1 turns right/clockwise on XZ, dir=-1 turns left/counter-clockwise).
 */
function buildVenueRawPointsXZ(course: RacecourseSpec): {
  pts: { x: number; z: number; isStraight: boolean }[];
  homeStraightLenWorld: number;
} {
  const dir = course.direction; // +1 = Right-handed (Clockwise in XZ), -1 = Left-handed (Tokyo)
  const targetPerimeter = course.circumferenceM * WORLD_SCALE;
  const straightLen = course.straightLengthM * WORLD_SCALE;
  const halfS = straightLen * 0.5;

  const raw: { x: number; z: number; isStraight: boolean }[] = [];
  const pushStraight = (x0: number, x1: number, zConst: number, steps: number) => {
    for (let i = 0; i < steps; i++) {
      const t = i / steps;
      raw.push({ x: x0 + (x1 - x0) * t, z: zConst, isStraight: true });
    }
  };

  if (course.id === 'happy_valley') {
    // Compact asymmetric urban kidney/teardrop oval:
    // Tight Clubhouse Bend (right after home straight!), slightly pinched Wong Nai Chung backstretch, tight Home Turn
    const r = Math.max(76, (targetPerimeter - 2 * straightLen) / (2 * Math.PI));
    const straightZ = -r;
    pushStraight(-halfS, halfS, straightZ, 26);
    // Tight Clubhouse Bend + Wong Nai Chung curved backstretch + tight Village Turn
    const arcSteps = 90;
    for (let i = 0; i < arcSteps; i++) {
      const t = i / arcSteps; // 0..1 from (+halfS, -r) around bottom back to (-halfS, -r)
      const angle = t * Math.PI * 2;
      if (t < 0.27) {
        // Sharp East/Clubhouse Turn (pinched radius)
        const a = (t / 0.27) * Math.PI;
        raw.push({
          x: halfS + Math.sin(a) * (r * 0.92),
          z: -r + (1 - Math.cos(a)) * r,
          isStraight: false,
        });
      } else if (t < 0.71) {
        // Slightly inward-waisted Wong Nai Chung backstretch (authentic HV kidney waist!)
        const bt = (t - 0.27) / 0.44;
        const x = halfS - bt * straightLen;
        const kidneyIndent = Math.sin(bt * Math.PI) * 18;
        raw.push({
          x,
          z: r - kidneyIndent,
          isStraight: false,
        });
      } else {
        // Tight Village / Home Turn back onto the 312m straight
        const a = ((t - 0.71) / 0.29) * Math.PI;
        raw.push({
          x: -halfS - Math.sin(a) * (r * 0.96),
          z: r - (1 - Math.cos(a)) * r,
          isStraight: false,
        });
      }
      void angle;
    }
  } else if (course.id === 'longchamp') {
    // Historic Longchamp asymmetric loop with REAL angled "Fausse Ligne Droite" (False Straight)!
    const rMain = 148;
    const straightZ = -rMain;
    pushStraight(-halfS, halfS, straightZ, 30);

    // Build smooth sculptural control polygon around Turn 1 -> Seine -> La Montée -> Petit Bois -> Fausse Ligne Droite -> Final Turn
    const polyControls: THREE.Vector3[] = [
      new THREE.Vector3(halfS, 0, -rMain),
      new THREE.Vector3(halfS + 145, 0, -rMain + 52),
      new THREE.Vector3(halfS + 185, 0, -10),
      new THREE.Vector3(halfS + 125, 0, 148),
      new THREE.Vector3(10, 0, 188),
      new THREE.Vector3(-195, 0, 215), // Climbing La Montée west-southwest
      new THREE.Vector3(-390, 0, 195), // Petit Bois apex
      new THREE.Vector3(-470, 0, 88),  // Descending La Descente
      // GENUINE FAUSSE LIGNE DROITE (straight diagonal run that looks like the home straight!)
      new THREE.Vector3(-415, 0, -25),
      new THREE.Vector3(-345, 0, -108),
      // Final sharp turn right onto the true 533m home straight!
      new THREE.Vector3(-halfS - 32, 0, -rMain + 6),
      new THREE.Vector3(-halfS, 0, -rMain),
    ];
    const subCurve = new THREE.CatmullRomCurve3(polyControls, false, 'centripetal', 0.45);
    const subPts = subCurve.getSpacedPoints(110);
    // Skip first and last point to join smoothly with pushStraight
    for (let i = 1; i < subPts.length - 1; i++) {
      raw.push({ x: subPts[i].x, z: subPts[i].z, isStraight: false });
    }
  } else if (course.id === 'ascot') {
    // Royal Ascot's iconic swept-triangular Berkshire outline (Swinley Bottom deep south-west pocket!)
    const straightZ = -135;
    pushStraight(-halfS, halfS, straightZ, 28);

    const ascotControls: THREE.Vector3[] = [
      new THREE.Vector3(halfS, 0, straightZ),
      new THREE.Vector3(halfS + 125, 0, -96),
      new THREE.Vector3(halfS + 158, 0, 18), // Old Paddock Bend
      new THREE.Vector3(halfS + 68, 0, 138),
      new THREE.Vector3(-90, 0, 245),       // Sweeping down toward Swinley Bottom
      new THREE.Vector3(-275, 0, 272),      // Swinley Bottom deep apex!
      new THREE.Vector3(-378, 0, 155),      // Swinley Turn sweeping sharply upward
      new THREE.Vector3(-355, 0, -20),
      new THREE.Vector3(-halfS - 72, 0, -120),
      new THREE.Vector3(-halfS, 0, straightZ),
    ];
    const subCurve = new THREE.CatmullRomCurve3(ascotControls, false, 'centripetal', 0.5);
    const subPts = subCurve.getSpacedPoints(102);
    for (let i = 1; i < subPts.length - 1; i++) {
      raw.push({ x: subPts[i].x, z: subPts[i].z, isStraight: false });
    }
  } else {
    // Clean Stadium Oval for Sha Tin Turf, Sha Tin AWT, and Tokyo (large sweeping bends & grand straight)
    const turnR = Math.max(92, (targetPerimeter - 2 * straightLen) / (2 * Math.PI));
    const straightZ = -turnR;
    pushStraight(-halfS, halfS, straightZ, 28);
    // East Turn (curving +Z for dir=1)
    const turnSteps = 28;
    for (let i = 0; i < turnSteps; i++) {
      const a = (i / turnSteps) * Math.PI;
      raw.push({
        x: halfS + Math.sin(a) * turnR,
        z: -Math.cos(a) * turnR,
        isStraight: false,
      });
    }
    // Backstretch
    for (let i = 0; i < 28; i++) {
      const t = i / 28;
      raw.push({
        x: halfS - t * straightLen,
        z: turnR,
        isStraight: false,
      });
    }
    // West Turn
    for (let i = 0; i < turnSteps; i++) {
      const a = (i / turnSteps) * Math.PI;
      raw.push({
        x: -halfS - Math.sin(a) * turnR,
        z: Math.cos(a) * turnR,
        isStraight: false,
      });
    }
  }

  // Measure raw perimeter in XZ and rescale uniformly so total perimeter matches targetPerimeter EXACTLY!
  let rawLen = 0;
  for (let i = 0; i < raw.length; i++) {
    const a = raw[i];
    const b = raw[(i + 1) % raw.length];
    rawLen += Math.hypot(b.x - a.x, b.z - a.z);
  }
  const scaleFactor = targetPerimeter / Math.max(1, rawLen);

  // Center the bounding box nicely around (0, 0) while remembering straight world length
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  raw.forEach((p) => {
    p.x *= scaleFactor;
    p.z *= scaleFactor * dir;
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.z < minZ) minZ = p.z;
    if (p.z > maxZ) maxZ = p.z;
  });
  const cx = (minX + maxX) * 0.5;
  const cz = (minZ + maxZ) * 0.5;
  raw.forEach((p) => {
    p.x -= cx;
    p.z -= cz;
  });

  // Measure scaled straight length directly
  let straightScaled = 0;
  for (let i = 0; i < raw.length - 1; i++) {
    if (!raw[i].isStraight) break;
    straightScaled += Math.hypot(raw[i + 1].x - raw[i].x, raw[i + 1].z - raw[i].z);
  }

  return { pts: raw, homeStraightLenWorld: straightScaled };
}

const profileCache = new Map<RacecourseId, CourseProfileData>();

export function getCourseProfile(course: RacecourseSpec): CourseProfileData {
  const cached = profileCache.get(course.id);
  if (cached) return cached;

  const { pts: rawPts, homeStraightLenWorld } = buildVenueRawPointsXZ(course);

  // Build smooth XZ closed curve first so arc-length sampling `u` is pure & exact
  const xzVecs = rawPts.map((p) => new THREE.Vector3(p.x, 0, p.z));
  const xzCurve = new THREE.CatmullRomCurve3(xzVecs, true, 'centripetal', 0.5);
  const totalCurveLen = xzCurve.getLength();

  const straightU = THREE.MathUtils.clamp(homeStraightLenWorld / Math.max(1, totalCurveLen), 0.12, 0.36);
  const finishU = straightU * 0.84;

  // Center XZ centroid precisely around (0,0) across dense samples for clean radial outward normal checks
  const LUT_SIZE = 720;
  const sampledXZ: THREE.Vector3[] = [];
  let sumX = 0;
  let sumZ = 0;
  for (let i = 0; i < LUT_SIZE; i++) {
    const u = i / LUT_SIZE;
    const p = xzCurve.getPointAt(u);
    sampledXZ.push(p);
    sumX += p.x;
    sumZ += p.z;
  }
  const centroidX = sumX / LUT_SIZE;
  const centroidZ = sumZ / LUT_SIZE;

  const points3D = sampledXZ.map((p, i) => {
    const u = i / LUT_SIZE;
    return new THREE.Vector3(p.x - centroidX, getCourseElevation(course, u), p.z - centroidZ);
  });

  const trackWidthWorld = course.trackWidthM * 0.78;
  const halfWidthWorld = trackWidthWorld * 0.5;
  const worldPerLateralM = trackWidthWorld / course.trackWidthM;

  const points: CourseProfilePoint[] = [];
  const up = new THREE.Vector3(0, 1, 0);
  const fwd = new THREE.Vector3();
  const fwdNext = new THREE.Vector3();
  const outVec = new THREE.Vector3();
  const segWorldLen = totalCurveLen / LUT_SIZE;

  let minElevM = Infinity;
  let maxElevM = -Infinity;

  // Signed area check for reliable 2D outward normal (works cleanly even on non-convex kidney / triangular shapes!)
  let signedArea = 0;
  for (let i = 0; i < LUT_SIZE; i++) {
    const a = points3D[i];
    const b = points3D[(i + 1) % LUT_SIZE];
    signedArea += a.x * b.z - b.x * a.z;
  }
  // If signedArea > 0 in (x,z), forward cross up points OUTWARD; if < 0, negate
  const outwardCrossSign = signedArea >= 0 ? -1 : 1;

  for (let i = 0; i < LUT_SIZE; i++) {
    const pPrev = points3D[(i - 1 + LUT_SIZE) % LUT_SIZE];
    const p = points3D[i];
    const pNext = points3D[(i + 1) % LUT_SIZE];
    const pNext2 = points3D[(i + 2) % LUT_SIZE];

    fwd.subVectors(pNext, pPrev).normalize();
    fwdNext.subVectors(pNext2, p).normalize();

    outVec.crossVectors(fwd, up).normalize().multiplyScalar(outwardCrossSign);

    const dAngle = Math.acos(THREE.MathUtils.clamp(fwd.x * fwdNext.x + fwd.z * fwdNext.z, -1, 1));
    const curvature = dAngle / Math.max(0.05, segWorldLen);

    // Banking/camber: sharper turns tilt the outer rail visibly higher than the inner rail
    const camberGain =
      course.id === 'happy_valley'
        ? 4.8
        : course.id === 'shatin_awt'
        ? 4.0
        : course.id === 'longchamp' || course.id === 'ascot'
        ? 3.2
        : 2.2;
    const maxCamberM =
      course.id === 'happy_valley'
        ? 1.45
        : course.id === 'shatin_awt'
        ? 1.15
        : 0.95;
    const camberHeightM = THREE.MathUtils.clamp(
      (curvature - 0.0018) * trackWidthWorld * camberGain * 14,
      0,
      maxCamberM
    );

    if (p.y < minElevM) minElevM = p.y;
    if (p.y > maxElevM) maxElevM = p.y;

    points.push({
      u: i / LUT_SIZE,
      x: p.x,
      y: p.y,
      z: p.z,
      fx: fwd.x,
      fy: fwd.y,
      fz: fwd.z,
      rx: outVec.x,
      rz: outVec.z,
      curvature,
      slope: fwd.y,
      camberHeightM,
    });
  }

  // Smooth camber lightly so straight-to-bend transitions feel silky
  const rawCamber = points.map((pt) => pt.camberHeightM);
  const win = 10;
  for (let i = 0; i < LUT_SIZE; i++) {
    let acc = 0;
    for (let k = -win; k <= win; k++) {
      acc += rawCamber[(i + k + LUT_SIZE) % LUT_SIZE];
    }
    points[i].camberHeightM = acc / (win * 2 + 1);
  }

  const annotations: CourseFeatureAnnotation[] = [];
  if (course.id === 'happy_valley') {
    annotations.push(
      { u: straightU + 0.04, label: '急轉入彎', kind: 'sharp_turn' },
      { u: 0.45, label: '黃泥涌上斜 +3m', kind: 'uphill' },
      { u: 0.85, label: '急彎落坡出直路', kind: 'downhill' }
    );
  } else if (course.id === 'shatin_awt') {
    annotations.push(
      { u: straightU + 0.05, label: '內圈急轉彎', kind: 'sharp_turn' },
      { u: 0.78, label: '高傾角泥地彎', kind: 'sharp_turn' }
    );
  } else if (course.id === 'tokyo') {
    annotations.push(
      { u: 0.065, label: '大坂陡坡 +4.4m', kind: 'uphill' },
      { u: 0.84, label: '大欅樹三彎', kind: 'landmark' }
    );
  } else if (course.id === 'longchamp') {
    annotations.push(
      { u: 0.50, label: 'Montée 爬升 +9m', kind: 'uphill' },
      { u: 0.71, label: 'Descente 急落坡', kind: 'downhill' },
      { u: 0.86, label: '假直路彎道陷阱', kind: 'false_straight' }
    );
  } else if (course.id === 'ascot') {
    annotations.push(
      { u: 0.52, label: 'Swinley 谷底 -3.8m', kind: 'downhill' },
      { u: 0.88, label: '皇家直路長爬坡 +7.8m', kind: 'uphill' }
    );
  } else {
    annotations.push(
      { u: 0.11, label: '430m 闊大終點直路', kind: 'landmark' },
      { u: 0.62, label: '馬鞍山背幕寬彎', kind: 'landmark' }
    );
  }

  const sampleAtU = (uRaw: number) => {
    const u = ((uRaw % 1) + 1) % 1;
    const fIdx = u * LUT_SIZE;
    const i0 = Math.floor(fIdx) % LUT_SIZE;
    const i1 = (i0 + 1) % LUT_SIZE;
    const alpha = fIdx - Math.floor(fIdx);
    const a = points[i0];
    const b = points[i1];

    const fx = THREE.MathUtils.lerp(a.fx, b.fx, alpha);
    const fy = THREE.MathUtils.lerp(a.fy, b.fy, alpha);
    const fz = THREE.MathUtils.lerp(a.fz, b.fz, alpha);
    const fLen = Math.hypot(fx, fy, fz) || 1;

    const rx = THREE.MathUtils.lerp(a.rx, b.rx, alpha);
    const rz = THREE.MathUtils.lerp(a.rz, b.rz, alpha);
    const rLen = Math.hypot(rx, rz) || 1;

    return {
      x: THREE.MathUtils.lerp(a.x, b.x, alpha),
      y: THREE.MathUtils.lerp(a.y, b.y, alpha),
      z: THREE.MathUtils.lerp(a.z, b.z, alpha),
      fx: fx / fLen,
      fy: fy / fLen,
      fz: fz / fLen,
      rx: rx / rLen,
      rz: rz / rLen,
      curvature: THREE.MathUtils.lerp(a.curvature, b.curvature, alpha),
      slope: THREE.MathUtils.lerp(a.slope, b.slope, alpha),
      camberHeightM: THREE.MathUtils.lerp(a.camberHeightM, b.camberHeightM, alpha),
    };
  };

  const result: CourseProfileData = {
    course,
    points,
    straightU,
    finishU,
    trackWidthWorld,
    halfWidthWorld,
    worldPerLateralM,
    minElevM,
    maxElevM,
    annotations,
    sampleAtU,
  };
  profileCache.set(course.id, result);
  return result;
}
