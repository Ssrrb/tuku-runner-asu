import * as THREE from 'three';

export interface AsuncionVehicleRig {
  node: THREE.Group;
  wheels: THREE.Mesh[];
  wheelRadius: number;
  isBus: boolean;
  disposables: Array<{ dispose: () => void }>;
}

const BUS_LINE_CONFIGS: Record<
  string,
  { line: string; dest: string; bodyHex: string; stripeHex: string; accentHex: string }
> = {
  Colectivo12: {
    line: '12',
    dest: '12 · PALMA · CENTRO',
    bodyHex: '#F8FAFC',
    stripeHex: '#DC2626',
    accentHex: '#0284C7',
  },
  Colectivo27: {
    line: '27',
    dest: '27 · COSTANERA · A/C',
    bodyHex: '#EFF6FF',
    stripeHex: '#16A34A',
    accentHex: '#F59E0B',
  },
  Colectivo30: {
    line: '30',
    dest: '30 · AV. ESPAÑA',
    bodyHex: '#FEF9C3',
    stripeHex: '#EA580C',
    accentHex: '#2563EB',
  },
};

function makeStdMat(
  disposables: Array<{ dispose: () => void }>,
  params: THREE.MeshStandardMaterialParameters,
): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial(params);
  disposables.push(m);
  return m;
}

function makeLedSignTex(
  text: string,
  fgHex: string,
  bgHex = '#070B14',
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.strokeStyle = fgHex;
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, c.width - 8, c.height - 8);
  ctx.fillStyle = fgHex;
  ctx.font = '800 40px "JetBrainsMono", "Inter", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, c.width * 0.5, c.height * 0.52);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function addWheelPair(
  group: THREE.Group,
  wheels: THREE.Mesh[],
  disposables: Array<{ dispose: () => void }>,
  tireGeo: THREE.BufferGeometry,
  rimGeo: THREE.BufferGeometry,
  tireMat: THREE.Material,
  rimMat: THREE.Material,
  halfTrack: number,
  y: number,
  z: number,
): void {
  for (const sx of [-1, 1]) {
    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.position.set(sx * halfTrack, y, z);
    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.position.set(sx * 0.04, 0, 0);
    tire.add(rim);
    group.add(tire);
    wheels.push(tire);
  }
  disposables.push(tireGeo, rimGeo);
}

/**
 * Multi-part articulated Asunción Colectivo (Línea 12 / 27 / 30).
 * Roof is flat and equipped with AC pods + luminous rail guides so Tuku can roof-surf it!
 * Dimensions match heroSim.ts kVehicleDims: [2.42, 3.12, 9.4]
 */
export function buildAsuncionColectivo(type: string): AsuncionVehicleRig {
  const cfg = BUS_LINE_CONFIGS[type] ?? BUS_LINE_CONFIGS.Colectivo27;
  const group = new THREE.Group();
  group.name = type;
  const wheels: THREE.Mesh[] = [];
  const disposables: Array<{ dispose: () => void }> = [];

  const bodyMat = makeStdMat(disposables, {
    color: cfg.bodyHex,
    roughness: 0.34,
    metalness: 0.18,
  });
  const stripeMat = makeStdMat(disposables, {
    color: cfg.stripeHex,
    emissive: cfg.stripeHex,
    emissiveIntensity: 0.18,
    roughness: 0.32,
    metalness: 0.15,
  });
  const darkTrimMat = makeStdMat(disposables, {
    color: '#111827',
    roughness: 0.65,
    metalness: 0.3,
  });
  const glassMat = makeStdMat(disposables, {
    color: '#0F172A',
    emissive: '#38BDF8',
    emissiveIntensity: 0.24,
    roughness: 0.12,
    metalness: 0.65,
  });
  const headMat = makeStdMat(disposables, {
    color: '#FFFBEB',
    emissive: '#FEF08A',
    emissiveIntensity: 3.2,
    roughness: 0.15,
  });
  const tailMat = makeStdMat(disposables, {
    color: '#EF4444',
    emissive: '#EF4444',
    emissiveIntensity: 2.8,
    roughness: 0.2,
  });
  const surfAccentMat = makeStdMat(disposables, {
    color: cfg.accentHex,
    emissive: cfg.accentHex,
    emissiveIntensity: 0.9,
    roughness: 0.28,
  });

  const addBox = (
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    rx = 0,
  ) => {
    const geo = new THREE.BoxGeometry(w, h, d);
    disposables.push(geo);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    if (rx !== 0) m.rotation.x = rx;
    group.add(m);
    return m;
  };

  // Lower chassis + bumpers
  addBox(2.38, 0.56, 9.25, darkTrimMat, 0, 0.54, 0);
  // Main passenger hull
  addBox(2.40, 1.98, 9.15, bodyMat, 0, 1.81, 0);
  // Characteristic Paraguayan line stripe wrap
  addBox(2.43, 0.42, 9.18, stripeMat, 0, 1.24, 0);
  addBox(2.43, 0.16, 9.18, surfAccentMat, 0, 2.74, 0);

  // Panoramic tinted windows (sides + front + rear)
  addBox(2.44, 0.92, 8.2, glassMat, 0, 2.12, -0.15);
  addBox(2.14, 1.15, 0.16, glassMat, 0, 2.02, 4.58);
  addBox(2.02, 0.85, 0.14, glassMat, 0, 2.14, -4.58);

  // Roof deck & twin AC condenser pods (visual roof-surf runway)
  addBox(2.26, 0.16, 8.95, bodyMat, 0, 2.88, 0);
  addBox(1.42, 0.24, 2.15, darkTrimMat, 0, 3.06, -1.35);
  addBox(1.42, 0.24, 1.85, darkTrimMat, 0, 3.06, 1.65);

  // Glowing LED route board on front & rear crown
  const signTex = makeLedSignTex(cfg.dest, '#FDE047');
  disposables.push(signTex);
  const signMat = makeStdMat(disposables, {
    color: '#FFFFFF',
    map: signTex,
    emissive: '#FFFFFF',
    emissiveMap: signTex,
    emissiveIntensity: 1.55,
    roughness: 0.25,
  });
  addBox(1.75, 0.34, 0.08, signMat, 0, 2.74, 4.59);

  // Headlights, turn amber pods & brake light bars
  addBox(0.42, 0.22, 0.1, headMat, -0.82, 0.86, 4.62);
  addBox(0.42, 0.22, 0.1, headMat, 0.82, 0.86, 4.62);
  addBox(0.55, 0.22, 0.1, tailMat, -0.78, 0.96, -4.62);
  addBox(0.55, 0.22, 0.1, tailMat, 0.78, 0.96, -4.62);

  // Dual wheel bogies
  const tireGeo = new THREE.CylinderGeometry(0.48, 0.48, 0.34, 16);
  tireGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.36, 12);
  rimGeo.rotateZ(Math.PI / 2);
  const tireMat = makeStdMat(disposables, { color: '#0F172A', roughness: 0.88 });
  const rimMat = makeStdMat(disposables, { color: '#CBD5E1', roughness: 0.28, metalness: 0.82 });

  addWheelPair(group, wheels, disposables, tireGeo, rimGeo, tireMat, rimMat, 1.12, 0.48, 2.85);
  addWheelPair(group, wheels, disposables, tireGeo, rimGeo, tireMat, rimMat, 1.12, 0.48, -2.55);

  return { node: group, wheels, wheelRadius: 0.48, isBus: true, disposables };
}

/**
 * Bright Yellow Asunción Taxi with TAXI roof crown & side checker band.
 * Dimensions match kVehicleDims: [1.88, 1.68, 4.7]
 */
export function buildAsuncionYellowTaxi(): AsuncionVehicleRig {
  const group = new THREE.Group();
  group.name = 'TaxiAmarilloAsu';
  const wheels: THREE.Mesh[] = [];
  const disposables: Array<{ dispose: () => void }> = [];

  const yellowMat = makeStdMat(disposables, {
    color: '#FACC15',
    roughness: 0.28,
    metalness: 0.22,
    emissive: '#422006',
    emissiveIntensity: 0.15,
  });
  const cabinMat = makeStdMat(disposables, {
    color: '#0F172A',
    emissive: '#38BDF8',
    emissiveIntensity: 0.2,
    roughness: 0.12,
    metalness: 0.72,
  });
  const trimMat = makeStdMat(disposables, { color: '#1E293B', roughness: 0.7 });
  const taxiCrownMat = makeStdMat(disposables, {
    color: '#FEF9C3',
    emissive: '#FDE047',
    emissiveIntensity: 2.2,
    roughness: 0.2,
  });
  const headMat = makeStdMat(disposables, {
    color: '#FFFFFF',
    emissive: '#FEF3C7',
    emissiveIntensity: 3.0,
  });
  const tailMat = makeStdMat(disposables, {
    color: '#EF4444',
    emissive: '#EF4444',
    emissiveIntensity: 2.8,
  });

  const addBox = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number) => {
    const geo = new THREE.BoxGeometry(w, h, d);
    disposables.push(geo);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    group.add(m);
  };

  addBox(1.86, 0.56, 4.58, yellowMat, 0, 0.62, 0);
  addBox(1.88, 0.14, 4.62, trimMat, 0, 0.34, 0);
  // Sedan cabin greenhouse
  addBox(1.58, 0.58, 2.38, yellowMat, 0, 1.18, -0.15);
  addBox(1.62, 0.44, 2.02, cabinMat, 0, 1.18, -0.15);
  // Glowing TAXI roof lightbox
  addBox(0.68, 0.22, 0.34, taxiCrownMat, 0, 1.56, 0.1);
  // Lights
  addBox(0.36, 0.16, 0.08, headMat, -0.64, 0.68, 2.3);
  addBox(0.36, 0.16, 0.08, headMat, 0.64, 0.68, 2.3);
  addBox(0.42, 0.16, 0.08, tailMat, -0.62, 0.72, -2.3);
  addBox(0.42, 0.16, 0.08, tailMat, 0.62, 0.72, -2.3);

  const tireGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.24, 14);
  tireGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.20, 0.20, 0.26, 10);
  rimGeo.rotateZ(Math.PI / 2);
  const tireMat = makeStdMat(disposables, { color: '#0B1120', roughness: 0.88 });
  const rimMat = makeStdMat(disposables, { color: '#E2E8F0', roughness: 0.25, metalness: 0.8 });

  addWheelPair(group, wheels, disposables, tireGeo, rimGeo, tireMat, rimMat, 0.86, 0.34, 1.38);
  addWheelPair(group, wheels, disposables, tireGeo, rimGeo, tireMat, rimMat, 0.86, 0.34, -1.35);

  return { node: group, wheels, wheelRadius: 0.34, isBus: false, disposables };
}

/**
 * Agile Asunción Delivery Motocarro / Moto-flete.
 * Dimensions match kVehicleDims: [1.36, 1.54, 2.95]
 */
export function buildAsuncionMotocarro(): AsuncionVehicleRig {
  const group = new THREE.Group();
  group.name = 'MotocarroDelivery';
  const wheels: THREE.Mesh[] = [];
  const disposables: Array<{ dispose: () => void }> = [];

  const frameMat = makeStdMat(disposables, { color: '#EA580C', roughness: 0.38, metalness: 0.35 });
  const cargoMat = makeStdMat(disposables, { color: '#F8FAFC', roughness: 0.44, metalness: 0.1 });
  const stripeMat = makeStdMat(disposables, { color: '#16A34A', emissive: '#16A34A', emissiveIntensity: 0.35 });
  const darkMat = makeStdMat(disposables, { color: '#111827', roughness: 0.72 });
  const headMat = makeStdMat(disposables, { color: '#FFFFFF', emissive: '#FDE68A', emissiveIntensity: 3.2 });
  const tailMat = makeStdMat(disposables, { color: '#EF4444', emissive: '#EF4444', emissiveIntensity: 2.8 });

  const addBox = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number) => {
    const geo = new THREE.BoxGeometry(w, h, d);
    disposables.push(geo);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    group.add(m);
  };

  // Chassis & rear delivery cargo box
  addBox(1.16, 0.24, 2.45, darkMat, 0, 0.42, 0);
  addBox(1.28, 0.94, 1.48, cargoMat, 0, 0.98, -0.52);
  addBox(1.30, 0.16, 1.50, stripeMat, 0, 1.15, -0.52);
  // Rider fairing, windscreen & handlebars
  addBox(0.54, 0.72, 0.85, frameMat, 0, 0.84, 0.65);
  addBox(0.84, 0.10, 0.14, darkMat, 0, 1.24, 0.95);
  addBox(0.24, 0.18, 0.12, headMat, 0, 0.96, 1.15);
  addBox(0.32, 0.14, 0.08, tailMat, -0.44, 0.64, -1.28);
  addBox(0.32, 0.14, 0.08, tailMat, 0.44, 0.64, -1.28);

  const tireGeo = new THREE.CylinderGeometry(0.30, 0.30, 0.18, 12);
  tireGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.20, 8);
  rimGeo.rotateZ(Math.PI / 2);
  const tireMat = makeStdMat(disposables, { color: '#0B1120', roughness: 0.88 });
  const rimMat = makeStdMat(disposables, { color: '#CBD5E1', roughness: 0.3, metalness: 0.8 });

  // Single front wheel + rear dual wheels
  const fTire = new THREE.Mesh(tireGeo, tireMat);
  fTire.position.set(0, 0.30, 1.05);
  fTire.add(new THREE.Mesh(rimGeo, rimMat));
  group.add(fTire);
  wheels.push(fTire);

  addWheelPair(group, wheels, disposables, tireGeo, rimGeo, tireMat, rimMat, 0.56, 0.30, -0.82);

  return { node: group, wheels, wheelRadius: 0.30, isBus: false, disposables };
}
