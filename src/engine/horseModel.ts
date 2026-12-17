import * as THREE from 'three';
import { CoatColor, RaceRunner, SilkPattern } from '../types/game';

export interface ArticulatedHorseRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  neckPivot: THREE.Group;
  headPivot: THREE.Group;
  tailPivot: THREE.Group;
  tailMidPivot: THREE.Group;
  jockeyPivot: THREE.Group;
  whipArmPivot: THREE.Group;
  legs: {
    flUpper: THREE.Group;
    flLower: THREE.Group;
    frUpper: THREE.Group;
    frLower: THREE.Group;
    blUpper: THREE.Group;
    blLower: THREE.Group;
    brUpper: THREE.Group;
    brLower: THREE.Group;
  };
  dispose: () => void;
}

const COAT_PALETTES: Record<
  CoatColor,
  { base: string; shade: string; highlight: string; darkHex: number; maneHex: number; blazeHex: number }
> = {
  bay: {
    base: '#6E371B',
    shade: '#46200D',
    highlight: '#8E4E2B',
    darkHex: 0x26140b,
    maneHex: 0x120e0c,
    blazeHex: 0xede6da,
  },
  dark_bay: {
    base: '#382012',
    shade: '#1F1008',
    highlight: '#573521',
    darkHex: 0x160d08,
    maneHex: 0x0c0a09,
    blazeHex: 0xe6dfd4,
  },
  chestnut: {
    base: '#9B481F',
    shade: '#6E2E0F',
    highlight: '#BC6437',
    darkHex: 0x622a0f,
    maneHex: 0x54220b,
    blazeHex: 0xf4eee4,
  },
  grey: {
    base: '#B8BCC2',
    shade: '#868B94',
    highlight: '#D6DAE0',
    darkHex: 0x656970,
    maneHex: 0x4b4f56,
    blazeHex: 0xf4f6f8,
  },
  black: {
    base: '#1E2024',
    shade: '#101114',
    highlight: '#353840',
    darkHex: 0x0f1012,
    maneHex: 0x08090a,
    blazeHex: 0xe8e8ea,
  },
  roan: {
    base: '#7D5A4E',
    shade: '#523830',
    highlight: '#9E7B6E',
    darkHex: 0x3b261f,
    maneHex: 0x211815,
    blazeHex: 0xeee8de,
  },
};

/**
 * 程序化生成帶毛髮微紋理與肌肉光澤漸層的純血馬披毛貼圖
 */
function createCoatTexture(coat: CoatColor): THREE.CanvasTexture {
  const pal = COAT_PALETTES[coat];
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, pal.highlight);
  grad.addColorStop(0.55, pal.base);
  grad.addColorStop(1, pal.shade);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle thoroughbred coat sheen & dappled muscle grain
  for (let i = 0; i < 3600; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    ctx.fillStyle = Math.random() < 0.5 ? 'rgba(255,245,230,0.06)' : 'rgba(15,8,4,0.09)';
    ctx.fillRect(x, y, 5, 1.5);
  }
  if (coat === 'grey' || coat === 'roan') {
    for (let i = 0; i < 65; i++) {
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.beginPath();
      ctx.arc(Math.random() * 256, Math.random() * 256, 4 + Math.random() * 7, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSilkTexture(primary: string, secondary: string, pattern: SilkPattern): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = primary;
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = secondary;

  if (pattern === 'stripes') {
    for (let x = 0; x < 128; x += 26) ctx.fillRect(x, 0, 12, 128);
  } else if (pattern === 'hoops') {
    for (let y = 0; y < 128; y += 26) ctx.fillRect(0, y, 128, 12);
  } else if (pattern === 'sash') {
    ctx.beginPath();
    ctx.moveTo(0, 16);
    ctx.lineTo(112, 128);
    ctx.lineTo(128, 112);
    ctx.lineTo(16, 0);
    ctx.closePath();
    ctx.fill();
  } else if (pattern === 'diamonds') {
    for (let y = 16; y < 128; y += 32) {
      for (let x = 16; x < 128; x += 32) {
        ctx.beginPath();
        ctx.moveTo(x, y - 11);
        ctx.lineTo(x + 11, y);
        ctx.lineTo(x, y + 11);
        ctx.lineTo(x - 11, y);
        ctx.closePath();
        ctx.fill();
      }
    }
  } else if (pattern === 'chevron') {
    ctx.beginPath();
    ctx.moveTo(0, 48);
    ctx.lineTo(64, 92);
    ctx.lineTo(128, 48);
    ctx.lineTo(128, 72);
    ctx.lineTo(64, 116);
    ctx.lineTo(0, 72);
    ctx.closePath();
    ctx.fill();
  } else {
    const cx = 64, cy = 64, spikes = 5, outerR = 30, innerR = 13;
    ctx.beginPath();
    for (let i = 0; i < spikes * 2; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a = (i * Math.PI) / spikes - Math.PI / 2;
      if (i === 0) ctx.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      else ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSaddleClothTexture(clothNumber: number, isPlayer: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = isPlayer ? '#F8E9BE' : '#F4F3EE';
  ctx.fillRect(0, 0, 128, 96);
  ctx.strokeStyle = isPlayer ? '#B8332A' : '#163529';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 120, 88);
  ctx.fillStyle = '#111815';
  ctx.font = 'bold 56px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(clothNumber), 64, 52);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
  grad.addColorStop(0, 'rgba(0,0,0,0.58)');
  grad.addColorStop(0.6, 'rgba(0,0,0,0.24)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(canvas);
}

let sharedShadowTex: THREE.CanvasTexture | null = null;

/**
 * 建構具肌肉光澤質感、韁繩、護腿繃帶與流線純血比例的 3D 賽馬與騎師
 */
export function buildArticulatedHorse(runner: RaceRunner): ArticulatedHorseRig {
  const root = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];

  const pal = COAT_PALETTES[runner.horse.coat];
  const coatTex = createCoatTexture(runner.horse.coat);
  const coatMat = new THREE.MeshPhysicalMaterial({
    map: coatTex,
    roughness: 0.42,
    metalness: 0.04,
    clearcoat: 0.28, // Subtle healthy thoroughbred glossy coat sheen!
    clearcoatRoughness: 0.45,
  });
  const lowerLegMat = new THREE.MeshStandardMaterial({
    color: pal.darkHex,
    roughness: 0.56,
  });
  const wrapMat = new THREE.MeshStandardMaterial({
    color: runner.isPlayer ? 0xf2ecd8 : 0xe4e2da,
    roughness: 0.78,
  });
  const maneMat = new THREE.MeshStandardMaterial({
    color: pal.maneHex,
    roughness: 0.86,
  });
  const blazeMat = new THREE.MeshStandardMaterial({
    color: pal.blazeHex,
    roughness: 0.65,
  });
  const hoofMat = new THREE.MeshStandardMaterial({
    color: 0x141210,
    roughness: 0.74,
    metalness: 0.12,
  });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: 0x09090b,
    roughness: 0.1,
    metalness: 0.3,
  });
  const leatherMat = new THREE.MeshStandardMaterial({
    color: 0x22140d,
    roughness: 0.32,
    metalness: 0.14,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0xdce0e5,
    roughness: 0.18,
    metalness: 0.92,
  });

  const silkTex = createSilkTexture(
    runner.horse.silkPrimary,
    runner.horse.silkSecondary,
    runner.horse.silkPattern
  );
  const silkMat = new THREE.MeshStandardMaterial({
    map: silkTex,
    roughness: 0.38,
    metalness: 0.06,
  });
  const clothTex = createSaddleClothTexture(runner.clothNumber, runner.isPlayer);
  const clothMat = new THREE.MeshStandardMaterial({
    map: clothTex,
    roughness: 0.72,
  });
  const breechesMat = new THREE.MeshStandardMaterial({
    color: 0xf4f2eb,
    roughness: 0.76,
  });
  const helmetMat = new THREE.MeshStandardMaterial({
    color: runner.horse.silkPrimary,
    roughness: 0.16,
    metalness: 0.25,
  });
  const helmetStripeMat = new THREE.MeshStandardMaterial({
    color: runner.horse.silkSecondary,
    roughness: 0.22,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xd8a888,
    roughness: 0.65,
  });

  disposables.push(
    coatTex,
    coatMat,
    lowerLegMat,
    wrapMat,
    maneMat,
    blazeMat,
    hoofMat,
    eyeMat,
    leatherMat,
    metalMat,
    silkTex,
    silkMat,
    clothTex,
    clothMat,
    breechesMat,
    helmetMat,
    helmetStripeMat,
    skinMat
  );

  if (!sharedShadowTex) {
    sharedShadowTex = createContactShadowTexture();
  }
  const shadowGeo = new THREE.PlaneGeometry(1.55, 3.0);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: sharedShadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.65,
  });
  disposables.push(shadowGeo, shadowMat);
  const shadowDisc = new THREE.Mesh(shadowGeo, shadowMat);
  shadowDisc.position.set(0, 0.03, 0);
  root.add(shadowDisc);

  // Subtle gold arc indicator under player horse
  if (runner.isPlayer) {
    const ringGeo = new THREE.RingGeometry(0.9, 1.02, 32);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xdfbe72,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    disposables.push(ringGeo, ringMat);
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.set(0, 0.045, 0);
    root.add(ring);
  }

  const bodyPivot = new THREE.Group();
  bodyPivot.position.set(0, 1.4, 0);
  root.add(bodyPivot);

  // 1. Athletic Thoroughbred Torso
  const barrelGeo = new THREE.CapsuleGeometry(0.3, 0.98, 12, 18);
  barrelGeo.rotateX(Math.PI / 2);
  const chestGeo = new THREE.SphereGeometry(0.32, 14, 12);
  const withersGeo = new THREE.SphereGeometry(0.24, 12, 10);
  const rumpGeo = new THREE.SphereGeometry(0.33, 14, 12);
  disposables.push(barrelGeo, chestGeo, withersGeo, rumpGeo);

  const barrel = new THREE.Mesh(barrelGeo, coatMat);
  barrel.scale.set(0.84, 1.04, 1.0);
  barrel.castShadow = true;
  bodyPivot.add(barrel);

  const chest = new THREE.Mesh(chestGeo, coatMat);
  chest.position.set(0, -0.02, 0.55);
  chest.scale.set(0.82, 1.04, 1.05);
  chest.castShadow = true;
  bodyPivot.add(chest);

  const withers = new THREE.Mesh(withersGeo, coatMat);
  withers.position.set(0, 0.16, 0.45);
  withers.scale.set(0.74, 0.85, 1.12);
  bodyPivot.add(withers);

  const rump = new THREE.Mesh(rumpGeo, coatMat);
  rump.position.set(0, 0.05, -0.55);
  rump.scale.set(0.86, 1.02, 1.18);
  rump.castShadow = true;
  bodyPivot.add(rump);

  // Contoured Saddle Cloth + Racing Saddle + Breastplate + Girth
  const clothGeo = new THREE.BoxGeometry(0.54, 0.35, 0.5);
  const saddleGeo = new THREE.BoxGeometry(0.45, 0.1, 0.48);
  const girthGeo = new THREE.TorusGeometry(0.305, 0.02, 6, 18);
  disposables.push(clothGeo, saddleGeo, girthGeo);

  const clothMesh = new THREE.Mesh(clothGeo, clothMat);
  clothMesh.position.set(0, 0.13, 0.04);
  bodyPivot.add(clothMesh);

  const saddle = new THREE.Mesh(saddleGeo, leatherMat);
  saddle.position.set(0, 0.31, 0.05);
  bodyPivot.add(saddle);

  const girth = new THREE.Mesh(girthGeo, leatherMat);
  girth.position.set(0, 0.0, 0.18);
  girth.scale.set(0.86, 1.05, 1.0);
  bodyPivot.add(girth);

  // 2. Arched Neck, Flowing Mane & Detailed Head (+Z)
  const neckPivot = new THREE.Group();
  neckPivot.position.set(0, 0.12, 0.66);
  bodyPivot.add(neckPivot);

  const neckGeo = new THREE.CylinderGeometry(0.11, 0.225, 0.88, 12);
  const maneGeo = new THREE.BoxGeometry(0.04, 0.8, 0.14);
  const reinGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.82, 5);
  disposables.push(neckGeo, maneGeo, reinGeo);

  const neckMesh = new THREE.Mesh(neckGeo, coatMat);
  neckMesh.position.set(0, 0.29, 0.28);
  neckMesh.rotation.x = 0.78;
  neckMesh.scale.set(0.76, 1, 1.14);
  neckMesh.castShadow = true;
  neckPivot.add(neckMesh);

  const maneMesh = new THREE.Mesh(maneGeo, maneMat);
  maneMesh.position.set(0, 0.38, 0.18);
  maneMesh.rotation.x = 0.78;
  neckPivot.add(maneMesh);

  // Racing reins running along both sides of neck
  for (const side of [-1, 1]) {
    const rein = new THREE.Mesh(reinGeo, leatherMat);
    rein.position.set(side * 0.14, 0.36, 0.26);
    rein.rotation.x = 1.28;
    neckPivot.add(rein);
  }

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.57, 0.58);
  neckPivot.add(headPivot);

  const skullGeo = new THREE.SphereGeometry(0.132, 10, 10);
  const snoutGeo = new THREE.CylinderGeometry(0.065, 0.112, 0.43, 10);
  snoutGeo.rotateX(Math.PI / 2);
  const noseTipGeo = new THREE.SphereGeometry(0.065, 8, 8);
  const blazeGeo = new THREE.BoxGeometry(0.034, 0.02, 0.35);
  const earGeo = new THREE.ConeGeometry(0.03, 0.14, 6);
  const eyeGeo = new THREE.SphereGeometry(0.021, 6, 6);
  const bridleRingGeo = new THREE.TorusGeometry(0.076, 0.011, 6, 12);
  const bitGeo = new THREE.CylinderGeometry(0.011, 0.011, 0.19, 6);
  bitGeo.rotateZ(Math.PI / 2);
  disposables.push(skullGeo, snoutGeo, noseTipGeo, blazeGeo, earGeo, eyeGeo, bridleRingGeo, bitGeo);

  const headTilt = new THREE.Group();
  headTilt.rotation.x = 0.5;
  headPivot.add(headTilt);

  const skull = new THREE.Mesh(skullGeo, coatMat);
  skull.scale.set(0.84, 0.96, 1.06);
  headTilt.add(skull);

  const snout = new THREE.Mesh(snoutGeo, coatMat);
  snout.position.set(0, -0.01, 0.24);
  snout.scale.set(0.88, 0.95, 1);
  snout.castShadow = true;
  headTilt.add(snout);

  const noseTip = new THREE.Mesh(noseTipGeo, lowerLegMat);
  noseTip.position.set(0, -0.015, 0.46);
  headTilt.add(noseTip);

  const blaze = new THREE.Mesh(blazeGeo, blazeMat);
  blaze.position.set(0, 0.095, 0.21);
  blaze.rotation.x = 0.12;
  headTilt.add(blaze);

  const noseband = new THREE.Mesh(bridleRingGeo, leatherMat);
  noseband.position.set(0, -0.01, 0.36);
  headTilt.add(noseband);

  const bit = new THREE.Mesh(bitGeo, metalMat);
  bit.position.set(0, -0.04, 0.4);
  headTilt.add(bit);

  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(earGeo, coatMat);
    ear.position.set(side * 0.066, 0.145, -0.02);
    ear.rotation.z = -side * 0.15;
    ear.rotation.x = 0.2;
    headTilt.add(ear);

    const eye = new THREE.Mesh(eyeGeo, eyeMat);
    eye.position.set(side * 0.098, 0.04, 0.08);
    headTilt.add(eye);
  }

  // 3. Multi-Segment Streaming Tail
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.15, -0.85);
  bodyPivot.add(tailPivot);

  const tailTopGeo = new THREE.CylinderGeometry(0.052, 0.085, 0.44, 8);
  const tailLowGeo = new THREE.ConeGeometry(0.092, 0.66, 8);
  tailLowGeo.rotateX(Math.PI);
  disposables.push(tailTopGeo, tailLowGeo);

  const tailTop = new THREE.Mesh(tailTopGeo, maneMat);
  tailTop.position.set(0, -0.14, -0.14);
  tailTop.rotation.x = 0.65;
  tailPivot.add(tailTop);

  const tailMidPivot = new THREE.Group();
  tailMidPivot.position.set(0, -0.31, -0.29);
  tailPivot.add(tailMidPivot);

  const tailLow = new THREE.Mesh(tailLowGeo, maneMat);
  tailLow.position.set(0, -0.25, -0.16);
  tailLow.rotation.x = 0.55;
  tailMidPivot.add(tailLow);

  // 4. Four Articulated Legs with Authentic Racing Leg Wraps / Bandages
  const upperLegGeo = new THREE.CylinderGeometry(0.086, 0.05, 0.62, 10);
  const jointGeo = new THREE.SphereGeometry(0.05, 8, 8);
  const lowerLegGeo = new THREE.CylinderGeometry(0.044, 0.035, 0.6, 8);
  const wrapGeo = new THREE.CylinderGeometry(0.049, 0.045, 0.26, 8);
  const hoofMeshGeo = new THREE.CylinderGeometry(0.045, 0.058, 0.11, 8);
  disposables.push(upperLegGeo, jointGeo, lowerLegGeo, wrapGeo, hoofMeshGeo);

  const buildLeg = (x: number, z: number, isHind: boolean) => {
    const upper = new THREE.Group();
    upper.position.set(x, -0.12, z);

    const upperMesh = new THREE.Mesh(upperLegGeo, coatMat);
    upperMesh.position.set(0, -0.3, 0);
    if (isHind) upperMesh.scale.set(1.12, 1.0, 1.28);
    upperMesh.castShadow = true;
    upper.add(upperMesh);

    const joint = new THREE.Mesh(jointGeo, coatMat);
    joint.position.set(0, -0.6, 0);
    upper.add(joint);

    const lower = new THREE.Group();
    lower.position.set(0, -0.6, 0);

    const lowerMesh = new THREE.Mesh(lowerLegGeo, lowerLegMat);
    lowerMesh.position.set(0, -0.3, 0);
    lowerMesh.castShadow = true;
    lower.add(lowerMesh);

    // Classic white racing leg wraps on front legs
    if (!isHind) {
      const wrap = new THREE.Mesh(wrapGeo, wrapMat);
      wrap.position.set(0, -0.32, 0);
      lower.add(wrap);
    }

    const hoof = new THREE.Mesh(hoofMeshGeo, hoofMat);
    hoof.position.set(0, -0.61, 0.02);
    lower.add(hoof);

    upper.add(lower);
    bodyPivot.add(upper);
    return { upper, lower };
  };

  const fl = buildLeg(-0.18, 0.53, false);
  const fr = buildLeg(0.18, 0.53, false);
  const bl = buildLeg(-0.2, -0.53, true);
  const br = buildLeg(0.2, -0.53, true);

  // 5. Jockey in Tight Aerodynamic Hong Kong Racing Crouch
  const jockeyPivot = new THREE.Group();
  jockeyPivot.position.set(0, 0.37, 0.08);
  bodyPivot.add(jockeyPivot);

  const torsoGeo = new THREE.CapsuleGeometry(0.145, 0.35, 6, 12);
  const headJGeo = new THREE.SphereGeometry(0.125, 12, 10);
  const visorGeo = new THREE.BoxGeometry(0.14, 0.048, 0.09);
  const thighGeo = new THREE.CapsuleGeometry(0.068, 0.28, 6, 8);
  const bootGeo = new THREE.CylinderGeometry(0.048, 0.04, 0.32, 8);
  const armGeo = new THREE.CapsuleGeometry(0.046, 0.35, 6, 8);
  const whipGeo = new THREE.CylinderGeometry(0.007, 0.013, 0.64, 6);
  disposables.push(torsoGeo, headJGeo, visorGeo, thighGeo, bootGeo, armGeo, whipGeo);

  const jTorso = new THREE.Mesh(torsoGeo, silkMat);
  jTorso.position.set(0, 0.3, 0.16);
  jTorso.rotation.x = 1.18;
  jTorso.castShadow = true;
  jockeyPivot.add(jTorso);

  const jHeadGroup = new THREE.Group();
  jHeadGroup.position.set(0, 0.45, 0.45);
  jockeyPivot.add(jHeadGroup);

  const jFace = new THREE.Mesh(headJGeo, skinMat);
  jFace.scale.set(0.86, 0.9, 0.9);
  jHeadGroup.add(jFace);

  const jHelmet = new THREE.Mesh(headJGeo, helmetMat);
  jHelmet.position.set(0, 0.035, -0.01);
  jHelmet.scale.set(1.03, 0.95, 1.05);
  jHeadGroup.add(jHelmet);

  const jPeak = new THREE.Mesh(visorGeo, helmetStripeMat);
  jPeak.position.set(0, 0.04, 0.11);
  jPeak.scale.set(1.0, 0.45, 1.1);
  jHeadGroup.add(jPeak);

  const jGoggles = new THREE.Mesh(visorGeo, metalMat);
  jGoggles.position.set(0, 0.0, 0.1);
  jHeadGroup.add(jGoggles);

  for (const side of [-1, 1]) {
    const thigh = new THREE.Mesh(thighGeo, breechesMat);
    thigh.position.set(side * 0.22, 0.1, 0.05);
    thigh.rotation.x = 0.88;
    jockeyPivot.add(thigh);

    const boot = new THREE.Mesh(bootGeo, leatherMat);
    boot.position.set(side * 0.24, -0.06, -0.02);
    boot.rotation.x = -0.4;
    jockeyPivot.add(boot);
  }

  const leftArm = new THREE.Mesh(armGeo, silkMat);
  leftArm.position.set(-0.16, 0.29, 0.42);
  leftArm.rotation.x = 1.3;
  jockeyPivot.add(leftArm);

  const whipArmPivot = new THREE.Group();
  whipArmPivot.position.set(0.16, 0.34, 0.28);
  jockeyPivot.add(whipArmPivot);

  const rightArm = new THREE.Mesh(armGeo, silkMat);
  rightArm.position.set(0, -0.03, 0.16);
  rightArm.rotation.x = 1.3;
  whipArmPivot.add(rightArm);

  const whipMesh = new THREE.Mesh(whipGeo, leatherMat);
  whipMesh.position.set(0.05, 0.0, -0.14);
  whipMesh.rotation.x = -1.2;
  whipArmPivot.add(whipMesh);

  return {
    root,
    bodyPivot,
    neckPivot,
    headPivot,
    tailPivot,
    tailMidPivot,
    jockeyPivot,
    whipArmPivot,
    legs: {
      flUpper: fl.upper,
      flLower: fl.lower,
      frUpper: fr.upper,
      frLower: fr.lower,
      blUpper: bl.upper,
      blLower: bl.lower,
      brUpper: br.upper,
      brLower: br.lower,
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}

/**
 * 零垃圾回收高能四拍奔跑動力學（加入轉向頭頸側轉與強烈加速衝刺肢體張力）
 */
export function updateHorseAnimation(
  rig: ArticulatedHorseRig,
  phase: number,
  speedNorm: number,
  isCrouching: boolean,
  isPushing: boolean,
  whipAnim: number,
  turnBankRad: number,
  slopeRad: number,
  steerHeadYawRad = 0
) {
  const amp = 0.1 + speedNorm * 0.72;

  const pFL = phase;
  const pFR = phase + 0.55;
  const pBL = phase + Math.PI + 0.25;
  const pBR = phase + Math.PI + 0.8;

  rig.legs.flUpper.rotation.x = -Math.sin(pFL) * amp;
  rig.legs.flLower.rotation.x = Math.max(0, Math.cos(pFL)) * (amp * 1.3);

  rig.legs.frUpper.rotation.x = -Math.sin(pFR) * amp;
  rig.legs.frLower.rotation.x = Math.max(0, Math.cos(pFR)) * (amp * 1.3);

  rig.legs.blUpper.rotation.x = -Math.sin(pBL) * (amp * 1.02);
  rig.legs.blLower.rotation.x = -Math.max(0, Math.sin(pBL)) * (amp * 0.72) + 0.12;

  rig.legs.brUpper.rotation.x = -Math.sin(pBR) * (amp * 1.02);
  rig.legs.brLower.rotation.x = -Math.max(0, Math.sin(pBR)) * (amp * 0.72) + 0.12;

  const bounce = Math.abs(Math.sin(phase)) * (0.04 + speedNorm * 0.14);
  rig.bodyPivot.position.y = 1.36 + bounce;
  rig.bodyPivot.rotation.x = -slopeRad + Math.cos(phase) * (0.035 + speedNorm * 0.085);
  rig.bodyPivot.rotation.z = turnBankRad;

  // Neck stretches aggressively forward at high speed AND subtly turns into lane changes!
  rig.neckPivot.rotation.x =
    Math.sin(phase - 0.4) * (0.06 + speedNorm * 0.17) + (isPushing ? 0.16 : 0.04);
  rig.neckPivot.rotation.y = steerHeadYawRad * 0.75;
  rig.headPivot.rotation.x = -Math.sin(phase - 0.4) * (0.05 + speedNorm * 0.1);
  rig.headPivot.rotation.y = steerHeadYawRad * 0.55;

  rig.tailPivot.rotation.x = 0.25 + speedNorm * 0.55 + Math.sin(phase) * 0.12;
  rig.tailMidPivot.rotation.x = 0.18 + speedNorm * 0.42 + Math.cos(phase * 1.6) * 0.18;

  const pump = isPushing ? Math.sin(phase) * 0.17 : Math.sin(phase) * 0.04;
  rig.jockeyPivot.position.y = (isCrouching ? 0.31 : 0.37) - bounce * 0.3;
  rig.jockeyPivot.rotation.x = (isCrouching ? 0.26 : 0.06) + pump;

  if (whipAnim > 0.01) {
    rig.whipArmPivot.rotation.x = -Math.sin(whipAnim * Math.PI) * 1.65;
    rig.whipArmPivot.rotation.z = -Math.sin(whipAnim * Math.PI) * 0.42;
  } else {
    rig.whipArmPivot.rotation.x = isPushing ? Math.sin(phase) * 0.25 : 0;
    rig.whipArmPivot.rotation.z = 0;
  }
}
