import * as THREE from 'three';
import { createGlowProp, GlowProp } from './worldGlb';

export interface AsuncionLandmarkResult {
  group: THREE.Group;
  colliders: number[][];
  disposables: Array<{ dispose: () => void }>;
  update?: (time: number) => void;
}

export interface FinaleLandmarkResult extends AsuncionLandmarkResult {
  rooftop: THREE.Vector3;
  letters: GlowProp[];
  beaconMat: THREE.MeshStandardMaterial;
  araiMat?: THREE.MeshStandardMaterial;
}

function makeMat(
  disposables: Array<{ dispose: () => void }>,
  opts: THREE.MeshStandardMaterialParameters,
): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial(opts);
  disposables.push(m);
  return m;
}

function addPart(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  disposables: Array<{ dispose: () => void }>,
  pos?: [number, number, number],
  rot?: [number, number, number],
  name?: string,
): THREE.Mesh {
  disposables.push(geo);
  const mesh = new THREE.Mesh(geo, mat);
  if (name) mesh.name = name;
  if (pos) mesh.position.set(pos[0], pos[1], pos[2]);
  if (rot) mesh.rotation.set(rot[0], rot[1], rot[2]);
  parent.add(mesh);
  return mesh;
}

function makeParaguayFlagTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 320;
  const ctx = c.getContext('2d')!;
  const stripeH = c.height / 3;
  ctx.fillStyle = '#D52B1E';
  ctx.fillRect(0, 0, c.width, stripeH);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, stripeH, c.width, stripeH);
  ctx.fillStyle = '#0038A8';
  ctx.fillRect(0, stripeH * 2, c.width, stripeH + 2);

  // Coat of arms emblem at center
  const cx = c.width * 0.5;
  const cy = c.height * 0.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 34, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#15803D';
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, 16, 0, Math.PI * 2);
  ctx.fillStyle = '#FACC15';
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Panteón Nacional de los Héroes (Calle Palma y Chile, Asunción)
 * Includes flickering bronze Llama Eterna brazier at the portico.
 */
export function buildPanteonDeLosHeroes(
  x: number,
  z: number,
  yaw: number,
): AsuncionLandmarkResult {
  const group = new THREE.Group();
  group.name = 'PanteonNacionalDeLosHeroes';
  group.position.set(x, 0, z);
  group.rotation.y = yaw;
  const disposables: Array<{ dispose: () => void }> = [];

  const stoneMat = makeMat(disposables, {
    color: '#D8CFC2',
    roughness: 0.78,
    metalness: 0.06,
    emissive: '#3D2E1E',
    emissiveIntensity: 0.36,
  });
  const warmFacadeMat = makeMat(disposables, {
    color: '#EDE4D3',
    roughness: 0.68,
    metalness: 0.05,
    emissive: '#6E5130',
    emissiveIntensity: 0.34,
  });
  const plinthMat = makeMat(disposables, {
    color: '#3A4556',
    roughness: 0.84,
    metalness: 0.12,
  });
  const domeMat = makeMat(disposables, {
    color: '#7A543E',
    roughness: 0.44,
    metalness: 0.28,
    emissive: '#2B1B12',
    emissiveIntensity: 0.28,
  });
  const goldTrimMat = makeMat(disposables, {
    color: '#F59E0B',
    roughness: 0.26,
    metalness: 0.78,
    emissive: '#F59E0B',
    emissiveIntensity: 0.95,
  });
  const windowGlowMat = makeMat(disposables, {
    color: '#FFE8B8',
    roughness: 0.2,
    metalness: 0.1,
    emissive: '#FFB347',
    emissiveIntensity: 1.85,
  });
  const flameOuterMat = makeMat(disposables, {
    color: '#FF7A1A',
    emissive: '#FF5500',
    emissiveIntensity: 3.4,
    transparent: true,
    opacity: 0.88,
    roughness: 0.2,
  });
  const flameCoreMat = makeMat(disposables, {
    color: '#FFFBEB',
    emissive: '#FDE047',
    emissiveIntensity: 4.5,
    roughness: 0.1,
  });

  // Stepped granite base plinth
  addPart(group, new THREE.BoxGeometry(24, 1.4, 24), plinthMat, disposables, [0, 0.7, 0]);
  addPart(group, new THREE.BoxGeometry(20.5, 1.0, 20.5), stoneMat, disposables, [0, 1.9, 0]);

  // Main neoclassical octagonal nave
  addPart(group, new THREE.CylinderGeometry(9.2, 9.5, 11.2, 8), warmFacadeMat, disposables, [0, 8.0, 0], [0, Math.PI / 8, 0]);
  addPart(group, new THREE.CylinderGeometry(9.8, 9.8, 0.9, 8), stoneMat, disposables, [0, 13.7, 0], [0, Math.PI / 8, 0]);

  // Portico projection with 4 Corinthian-style columns & pediment
  addPart(group, new THREE.BoxGeometry(11.4, 0.8, 4.4), plinthMat, disposables, [0, 2.5, 9.6]);
  for (const cx of [-4.2, -1.5, 1.5, 4.2]) {
    addPart(group, new THREE.CylinderGeometry(0.42, 0.48, 8.8, 12), warmFacadeMat, disposables, [cx, 7.2, 10.9]);
    addPart(group, new THREE.BoxGeometry(1.15, 0.55, 1.15), goldTrimMat, disposables, [cx, 11.7, 10.9]);
  }
  addPart(group, new THREE.BoxGeometry(11.8, 1.3, 4.2), stoneMat, disposables, [0, 12.6, 9.7]);
  addPart(group, new THREE.CylinderGeometry(0.1, 6.2, 2.8, 4), stoneMat, disposables, [0, 14.4, 9.7], [0, Math.PI / 4, 0]);

  // Sanctuary archway entrance
  addPart(group, new THREE.BoxGeometry(3.4, 6.2, 0.8), windowGlowMat, disposables, [0, 5.8, 8.9]);

  // Llama Eterna bronze brazier & flickering flame at the plaza steps
  addPart(group, new THREE.CylinderGeometry(0.65, 0.9, 1.35, 10), plinthMat, disposables, [0, 2.1, 12.9]);
  addPart(group, new THREE.CylinderGeometry(0.92, 0.55, 0.48, 12), goldTrimMat, disposables, [0, 2.95, 12.9]);
  const flameOuter = addPart(group, new THREE.ConeGeometry(0.55, 1.85, 10), flameOuterMat, disposables, [0, 4.05, 12.9], undefined, 'LlamaEternaOuter');
  const flameCore = addPart(group, new THREE.ConeGeometry(0.32, 1.25, 8), flameCoreMat, disposables, [0, 3.82, 12.9], undefined, 'LlamaEternaCore');

  // Drum + clerestory arched windows
  addPart(group, new THREE.CylinderGeometry(6.3, 6.5, 4.6, 16), warmFacadeMat, disposables, [0, 16.4, 0]);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    addPart(
      group,
      new THREE.BoxGeometry(1.3, 2.4, 0.45),
      windowGlowMat,
      disposables,
      [Math.sin(a) * 6.3, 16.5, Math.cos(a) * 6.3],
      [0, a, 0],
    );
  }

  // Dome + cupola lantern + spire
  addPart(group, new THREE.SphereGeometry(6.35, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.52), domeMat, disposables, [0, 18.6, 0]);
  addPart(group, new THREE.CylinderGeometry(1.65, 1.8, 3.2, 12), warmFacadeMat, disposables, [0, 26.0, 0]);
  addPart(group, new THREE.CylinderGeometry(1.15, 1.15, 1.9, 12), windowGlowMat, disposables, [0, 26.0, 0]);
  addPart(group, new THREE.ConeGeometry(1.9, 2.8, 12), goldTrimMat, disposables, [0, 28.9, 0]);

  // Tricolor Paraguay uplight accent band at base cornice
  for (const [idx, hex] of ['#D52B1E', '#FFFFFF', '#0038A8'].entries()) {
    const stripMat = makeMat(disposables, {
      color: hex,
      emissive: hex,
      emissiveIntensity: 1.9,
      roughness: 0.25,
    });
    addPart(group, new THREE.BoxGeometry(11.6, 0.28, 0.24), stripMat, disposables, [0, 12.15 + idx * 0.28, 11.85]);
  }

  return {
    group,
    colliders: [[x - 13, x + 13, 0, 30, z - 13, z + 13]],
    disposables,
    update(time: number) {
      const f1 = 1 + 0.22 * Math.sin(time * 13.7) + 0.12 * Math.cos(time * 23.1);
      const f2 = 1 + 0.18 * Math.cos(time * 17.3);
      flameOuter.scale.set(0.94 + 0.1 * Math.sin(time * 9.2), f1, 0.94 + 0.1 * Math.cos(time * 11.1));
      flameOuter.rotation.z = Math.sin(time * 8.4) * 0.08;
      flameCore.scale.set(1, f2, 1);
      flameOuterMat.emissiveIntensity = 3.1 + 0.9 * Math.sin(time * 15.3);
    },
  };
}

/**
 * Palacio de López (Seat of the Government, facing Bahía de Asunción)
 * Features an animated waving Paraguayan Tricolor flag atop the central watchtower.
 */
export function buildPalacioDeLopez(
  x: number,
  z: number,
  yaw: number,
): AsuncionLandmarkResult {
  const group = new THREE.Group();
  group.name = 'PalacioDeLopez';
  group.position.set(x, 0, z);
  group.rotation.y = yaw;
  const disposables: Array<{ dispose: () => void }> = [];

  const creamMat = makeMat(disposables, {
    color: '#F4EDE2',
    roughness: 0.65,
    metalness: 0.05,
    emissive: '#7C5D34',
    emissiveIntensity: 0.36,
  });
  const trimMat = makeMat(disposables, {
    color: '#D7CCBA',
    roughness: 0.72,
    metalness: 0.08,
    emissive: '#473621',
    emissiveIntensity: 0.25,
  });
  const terraceMat = makeMat(disposables, {
    color: '#2A3446',
    roughness: 0.82,
    metalness: 0.14,
  });
  const roofMat = makeMat(disposables, {
    color: '#6E3B31',
    roughness: 0.62,
    metalness: 0.14,
  });
  const winGlowMat = makeMat(disposables, {
    color: '#FFE5B4',
    roughness: 0.18,
    metalness: 0.12,
    emissive: '#FFAA33',
    emissiveIntensity: 1.7,
  });
  const flagRed = makeMat(disposables, { color: '#D52B1E', emissive: '#D52B1E', emissiveIntensity: 1.5 });
  const flagWhite = makeMat(disposables, { color: '#FFFFFF', emissive: '#E2E8F0', emissiveIntensity: 1.4 });
  const flagBlue = makeMat(disposables, { color: '#0038A8', emissive: '#2563EB', emissiveIntensity: 1.6 });

  // Grand riverside terrace
  addPart(group, new THREE.BoxGeometry(58, 1.6, 28), terraceMat, disposables, [0, 0.8, 0]);
  // Central two-story body
  addPart(group, new THREE.BoxGeometry(44, 11.4, 14), creamMat, disposables, [0, 7.3, -2]);
  // Flanking U-wings
  addPart(group, new THREE.BoxGeometry(11, 10.6, 20), creamMat, disposables, [-21.5, 6.9, 1]);
  addPart(group, new THREE.BoxGeometry(11, 10.6, 20), creamMat, disposables, [21.5, 6.9, 1]);

  // Cornice & balustrade roofline
  addPart(group, new THREE.BoxGeometry(46, 0.9, 15.2), trimMat, disposables, [0, 13.3, -2]);
  addPart(group, new THREE.BoxGeometry(56, 0.7, 1.2), roofMat, disposables, [0, 13.9, 4.9]);

  // Front colonnade columns along the central gallery
  for (let i = -5; i <= 5; i++) {
    const cx = i * 3.1;
    addPart(group, new THREE.CylinderGeometry(0.32, 0.36, 10.5, 10), trimMat, disposables, [cx, 6.9, 5.5]);
  }
  // Illuminated arcade bays
  for (let i = -4; i <= 4; i++) {
    addPart(group, new THREE.BoxGeometry(1.6, 3.2, 0.4), winGlowMat, disposables, [i * 3.4, 5.0, 4.85]);
    addPart(group, new THREE.BoxGeometry(1.6, 3.0, 0.4), winGlowMat, disposables, [i * 3.4, 10.1, 4.85]);
  }

  // Iconic central belvedere watchtower
  addPart(group, new THREE.BoxGeometry(8.6, 9.8, 8.6), creamMat, disposables, [0, 18.4, -2]);
  addPart(group, new THREE.BoxGeometry(9.4, 0.85, 9.4), trimMat, disposables, [0, 23.5, -2]);
  addPart(group, new THREE.BoxGeometry(4.8, 4.8, 4.8), creamMat, disposables, [0, 26.2, -2]);
  addPart(group, new THREE.BoxGeometry(2.4, 2.4, 8.85), winGlowMat, disposables, [0, 19.6, -2]);
  addPart(group, new THREE.CylinderGeometry(0.12, 0.16, 7.2, 8), trimMat, disposables, [0, 31.8, -2]);

  // Waving Paraguayan Tricolor Flag atop the belvedere
  const flagTex = makeParaguayFlagTexture();
  disposables.push(flagTex);
  const flagGeo = new THREE.PlaneGeometry(4.8, 2.9, 10, 4);
  flagGeo.translate(2.4, 0, 0);
  const flagMat = makeMat(disposables, {
    color: '#FFFFFF',
    map: flagTex,
    emissive: '#FFFFFF',
    emissiveMap: flagTex,
    emissiveIntensity: 0.48,
    roughness: 0.55,
    side: THREE.DoubleSide,
  });
  const flagMesh = addPart(group, flagGeo, flagMat, disposables, [0, 33.7, -2], undefined, 'PalacioTricolorFlag');
  const posAttr = flagGeo.getAttribute('position') as THREE.BufferAttribute;
  const basePos = new Float32Array(posAttr.array as Float32Array);

  // Paraguayan tricolor architectural lighting strip
  addPart(group, new THREE.BoxGeometry(36, 0.35, 0.3), flagRed, disposables, [0, 12.6, 5.65]);
  addPart(group, new THREE.BoxGeometry(36, 0.35, 0.3), flagWhite, disposables, [0, 12.95, 5.65]);
  addPart(group, new THREE.BoxGeometry(36, 0.35, 0.3), flagBlue, disposables, [0, 13.3, 5.65]);

  const c = Math.abs(Math.cos(yaw));
  const s = Math.abs(Math.sin(yaw));
  const hx = c * 30 + s * 15;
  const hz = s * 30 + c * 15;

  return {
    group,
    colliders: [[x - hx, x + hx, 0, 36, z - hz, z + hz]],
    disposables,
    update(time: number) {
      for (let i = 0; i < posAttr.count; i++) {
        const bx = basePos[i * 3];
        const by = basePos[i * 3 + 1];
        const u = bx / 4.8;
        const wave = Math.sin(bx * 1.4 - time * 5.2 + by * 0.6) * 0.42 * u;
        const lift = Math.cos(bx * 0.9 - time * 3.7) * 0.14 * u;
        posAttr.setZ(i, wave);
        posAttr.setY(i, by + lift);
      }
      posAttr.needsUpdate = true;
      flagMesh.rotation.y = Math.sin(time * 0.65) * 0.12;
    },
  };
}

/**
 * Centro Cultural de la República El Cabildo (Av. República y Alberdi)
 */
export function buildElCabildo(
  x: number,
  z: number,
  yaw: number,
): AsuncionLandmarkResult {
  const group = new THREE.Group();
  group.name = 'CentroCulturalElCabildo';
  group.position.set(x, 0, z);
  group.rotation.y = yaw;
  const disposables: Array<{ dispose: () => void }> = [];

  const stuccoMat = makeMat(disposables, {
    color: '#EFE5D5',
    roughness: 0.7,
    metalness: 0.04,
    emissive: '#594226',
    emissiveIntensity: 0.3,
  });
  const tileRoofMat = makeMat(disposables, {
    color: '#8C3F2D',
    roughness: 0.68,
    metalness: 0.1,
  });
  const baseMat = makeMat(disposables, { color: '#334155', roughness: 0.8 });
  const winGlowMat = makeMat(disposables, {
    color: '#FFE6B0',
    emissive: '#FFB347',
    emissiveIntensity: 1.55,
    roughness: 0.2,
  });

  // Base step & main neoclassical two-story block
  addPart(group, new THREE.BoxGeometry(36, 1.0, 18), baseMat, disposables, [0, 0.5, 0]);
  addPart(group, new THREE.BoxGeometry(33, 9.6, 14), stuccoMat, disposables, [0, 5.8, -0.6]);
  // Terracotta pitched roof + central pediment
  addPart(group, new THREE.BoxGeometry(34.5, 1.4, 15.2), tileRoofMat, disposables, [0, 11.2, -0.6]);
  addPart(group, new THREE.CylinderGeometry(0.1, 5.2, 2.2, 4), stuccoMat, disposables, [0, 12.6, 5.6], [0, Math.PI / 4, 0]);

  // 7 colonial arched colonnade columns & warm arcade windows
  for (let i = -3; i <= 3; i++) {
    const cx = i * 4.4;
    addPart(group, new THREE.CylinderGeometry(0.3, 0.34, 9.2, 10), stuccoMat, disposables, [cx, 5.6, 6.8]);
    if (i < 3) {
      const wx = cx + 2.2;
      addPart(group, new THREE.BoxGeometry(1.7, 2.9, 0.35), winGlowMat, disposables, [wx, 3.6, 6.45]);
      addPart(group, new THREE.BoxGeometry(1.7, 2.6, 0.35), winGlowMat, disposables, [wx, 8.1, 6.45]);
    }
  }

  const c = Math.abs(Math.cos(yaw));
  const s = Math.abs(Math.sin(yaw));
  const hx = c * 18 + s * 9;
  const hz = s * 18 + c * 9;

  return {
    group,
    colliders: [[x - hx, x + hx, 0, 15, z - hz, z + hz]],
    disposables,
  };
}

/**
 * Mercado Municipal N° 4 (Mid-route vibrant landmark near Av. Perú)
 */
export function buildMercado4Landmark(
  x: number,
  z: number,
  yaw: number,
): AsuncionLandmarkResult {
  const group = new THREE.Group();
  group.name = 'MercadoMunicipal4Landmark';
  group.position.set(x, 0, z);
  group.rotation.y = yaw;
  const disposables: Array<{ dispose: () => void }> = [];

  const roofY = 14.0;
  const hallMat = makeMat(disposables, {
    color: '#1E293B',
    roughness: 0.62,
    metalness: 0.25,
    emissive: '#0F172A',
    emissiveIntensity: 0.45,
  });
  const concreteMat = makeMat(disposables, {
    color: '#2B394F',
    roughness: 0.78,
    metalness: 0.16,
  });
  const canopyOrange = makeMat(disposables, { color: '#FF6B1A', emissive: '#FF4F00', emissiveIntensity: 0.9, roughness: 0.35 });
  const canopyCyan = makeMat(disposables, { color: '#38BDF8', emissive: '#0284C7', emissiveIntensity: 0.85, roughness: 0.35 });
  const canopyGold = makeMat(disposables, { color: '#FBBC05', emissive: '#D97706', emissiveIntensity: 0.85, roughness: 0.35 });

  addPart(group, new THREE.BoxGeometry(30, roofY, 24), hallMat, disposables, [0, roofY * 0.5, 0]);
  addPart(group, new THREE.BoxGeometry(32, 1.0, 26), concreteMat, disposables, [0, roofY - 0.5, 0]);

  const awningMats = [canopyOrange, canopyGold, canopyCyan, canopyOrange, canopyGold];
  for (let i = -2; i <= 2; i++) {
    addPart(
      group,
      new THREE.BoxGeometry(5.6, 0.45, 3.8),
      awningMats[i + 2],
      disposables,
      [i * 5.8, 4.4, 13.5],
      [0.24, 0, 0],
    );
  }

  const bannerCanvas = document.createElement('canvas');
  bannerCanvas.width = 1024;
  bannerCanvas.height = 256;
  const ctx = bannerCanvas.getContext('2d')!;
  ctx.fillStyle = '#0B1324';
  ctx.fillRect(0, 0, 1024, 256);
  ctx.strokeStyle = '#FF6B1A';
  ctx.lineWidth = 12;
  ctx.strokeRect(14, 14, 996, 228);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 100px Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('MERCADO 4', 512, 102);
  ctx.fillStyle = '#FBBC05';
  ctx.font = '700 38px Inter, sans-serif';
  ctx.fillText('CORAZÓN DE ASUNCIÓN', 512, 186);

  const bannerTex = new THREE.CanvasTexture(bannerCanvas);
  bannerTex.colorSpace = THREE.SRGBColorSpace;
  bannerTex.needsUpdate = true;
  disposables.push(bannerTex);

  const bannerMat = makeMat(disposables, {
    color: '#FFFFFF',
    map: bannerTex,
    emissive: '#FFFFFF',
    emissiveMap: bannerTex,
    emissiveIntensity: 1.2,
    roughness: 0.25,
  });
  addPart(group, new THREE.BoxGeometry(20, 4.8, 0.55), bannerMat, disposables, [0, roofY + 3.2, 11.8]);

  const c = Math.abs(Math.cos(yaw));
  const s = Math.abs(Math.sin(yaw));
  const hx = c * 16 + s * 13;
  const hz = s * 16 + c * 13;

  return {
    group,
    colliders: [[x - hx, x + hx, 0, roofY + 6, z - hz, z + hz]],
    disposables,
  };
}

/**
 * Oficina de Arai · Google (Av. España y Brasilia) — Finale Rooftop Landing Tower
 * Includes rooftop landing deck at `rooftopY`, Podium_PinBeaconRing, 6 interactive
 * neon crown crystals, and luminous Arai · Google sign board.
 */
export function buildOficinaAraiLandmark(
  x: number,
  z: number,
  yaw: number,
  rooftopY = 22.1,
): FinaleLandmarkResult {
  const group = new THREE.Group();
  group.name = 'OficinaDeAraiGoogleTower';
  group.position.set(x, 0, z);
  group.rotation.y = yaw;
  const disposables: Array<{ dispose: () => void }> = [];

  const podiumMat = makeMat(disposables, {
    color: '#172133',
    roughness: 0.52,
    metalness: 0.36,
    emissive: '#0B1322',
    emissiveIntensity: 0.45,
  });
  const glassMat = makeMat(disposables, {
    color: '#0F2442',
    roughness: 0.14,
    metalness: 0.78,
    emissive: '#1D4ED8',
    emissiveIntensity: 0.36,
  });
  const terracottaFinMat = makeMat(disposables, {
    color: '#B45338',
    roughness: 0.58,
    metalness: 0.18,
    emissive: '#7C2D12',
    emissiveIntensity: 0.24,
  });
  const deckMat = makeMat(disposables, {
    color: '#111C2D',
    roughness: 0.32,
    metalness: 0.46,
    emissive: '#0E1F38',
    emissiveIntensity: 0.55,
  });
  const beaconMat = makeMat(disposables, {
    color: '#4285F4',
    emissive: '#4285F4',
    emissiveIntensity: 1.65,
    roughness: 0.2,
    metalness: 0.4,
  });

  // Grand Podium Deck (roof sits exactly at rooftopY)
  addPart(group, new THREE.BoxGeometry(38, rooftopY, 34), podiumMat, disposables, [0, rooftopY * 0.5, 0]);
  addPart(group, new THREE.BoxGeometry(34, 0.32, 30), deckMat, disposables, [0, rooftopY + 0.16, 0]);

  // Architectural glass tower spine rising behind the landing deck
  addPart(group, new THREE.BoxGeometry(26, 26, 13), glassMat, disposables, [0, rooftopY + 13, -10.5]);
  // Paraguayan terracotta sun-louvers framing the curtain wall
  for (let i = -3; i <= 3; i++) {
    addPart(group, new THREE.BoxGeometry(0.65, 25.5, 1.2), terracottaFinMat, disposables, [i * 3.8, rooftopY + 12.8, -3.6]);
  }
  // Upper crown truss
  addPart(group, new THREE.BoxGeometry(28.5, 1.6, 14.5), podiumMat, disposables, [0, rooftopY + 26.2, -10.5]);

  // Glowing Landing Beacon Ring positioned at +Z forward deck matching beaconX/beaconZ
  const deckBeaconZ = 10.8;
  addPart(
    group,
    new THREE.TorusGeometry(4.4, 0.26, 12, 48),
    beaconMat,
    disposables,
    [0, rooftopY + 0.38, deckBeaconZ],
    [Math.PI / 2, 0, 0],
    'Podium_PinBeaconRing',
  );
  addPart(
    group,
    new THREE.RingGeometry(2.5, 3.1, 40),
    beaconMat,
    disposables,
    [0, rooftopY + 0.34, deckBeaconZ],
    [-Math.PI / 2, 0, 0],
  );

  // Luminous "OFICINA DE ARAI · GOOGLE" facade billboard facing incoming runner (+Z)
  const signCanvas = document.createElement('canvas');
  signCanvas.width = 1024;
  signCanvas.height = 256;
  const sctx = signCanvas.getContext('2d')!;
  sctx.fillStyle = '#070D1B';
  sctx.fillRect(0, 0, 1024, 256);
  sctx.strokeStyle = '#4285F4';
  sctx.lineWidth = 10;
  sctx.strokeRect(12, 12, 1000, 232);
  sctx.fillStyle = '#FFFFFF';
  sctx.font = '900 84px Inter, sans-serif';
  sctx.textAlign = 'center';
  sctx.textBaseline = 'middle';
  sctx.fillText('OFICINA ARAI', 512, 96);
  sctx.fillStyle = '#7DD3FC';
  sctx.font = '700 38px Inter, sans-serif';
  sctx.fillText('GOOGLE · AV. ESPAÑA Y BRASILIA', 512, 182);

  const signTex = new THREE.CanvasTexture(signCanvas);
  signTex.colorSpace = THREE.SRGBColorSpace;
  signTex.needsUpdate = true;
  disposables.push(signTex);

  const araiMat = makeMat(disposables, {
    color: '#FFFFFF',
    map: signTex,
    emissive: '#FFFFFF',
    emissiveMap: signTex,
    emissiveIntensity: 1.2,
    roughness: 0.22,
  });
  addPart(group, new THREE.BoxGeometry(22.4, 5.4, 0.55), araiMat, disposables, [0, rooftopY + 9.2, -3.2], undefined, 'OficinaAraiSignBoard');

  // 6 interactive neon crown crystals (G-o-o-g-l-e palette!)
  const crownColors = ['#4285F4', '#EA4335', '#FBBC05', '#4285F4', '#34A853', '#EA4335'];
  const letters: GlowProp[] = [];
  for (let i = 0; i < 6; i++) {
    const colHex = crownColors[i];
    const lx = -10.0 + i * 4.0;
    const ly = rooftopY + 28.4;
    const lz = -8.5;

    const coreMat = makeMat(disposables, {
      color: '#1C273B',
      emissive: colHex,
      emissiveIntensity: 0.14,
      roughness: 0.22,
      metalness: 0.22,
    });
    const haloMat = makeMat(disposables, {
      color: colHex,
      emissive: colHex,
      emissiveIntensity: 0.08,
      transparent: true,
      opacity: 0.34,
      roughness: 0.15,
    });

    addPart(group, new THREE.OctahedronGeometry(1.15, 0), coreMat, disposables, [lx, ly, lz], undefined, `Core_Arai_${i}`);
    addPart(group, new THREE.SphereGeometry(1.55, 12, 10), haloMat, disposables, [lx, ly, lz], undefined, `NeonLetter_Arai_${i}`);

    letters.push(
      createGlowProp(coreMat, new THREE.Color(colHex), {
        litScale: 1.0,
        letterIndex: i,
        core: true,
      }),
    );
    letters.push(
      createGlowProp(haloMat, new THREE.Color(colHex), {
        litScale: 1.0,
        letterIndex: i,
        core: false,
      }),
    );
  }

  const beaconX = x + deckBeaconZ * Math.sin(yaw);
  const beaconZ = z + deckBeaconZ * Math.cos(yaw);
  const rooftop = new THREE.Vector3(beaconX, rooftopY, beaconZ);

  const c = Math.abs(Math.cos(yaw));
  const s = Math.abs(Math.sin(yaw));
  const hx = c * 20 + s * 18;
  const hz = s * 20 + c * 18;

  return {
    group,
    colliders: [[x - hx, x + hx, 0, rooftopY + 29, z - hz, z + hz]],
    disposables,
    rooftop,
    letters,
    beaconMat,
    araiMat,
  };
}

/**
 * Plaza Uruguaya — Historic Glorieta & Colonial Park Pavilion (25 de Mayo y Antequera)
 */
export function buildPlazaUruguayaPavilion(
  x: number,
  z: number,
  yaw: number,
): AsuncionLandmarkResult {
  const group = new THREE.Group();
  group.name = 'PlazaUruguayaPavilion';
  group.position.set(x, 0, z);
  group.rotation.y = yaw;
  const disposables: Array<{ dispose: () => void }> = [];

  const stoneMat = makeMat(disposables, {
    color: '#D6CCBC',
    roughness: 0.78,
    metalness: 0.06,
    emissive: '#3C2F1E',
    emissiveIntensity: 0.28,
  });
  const ironMat = makeMat(disposables, {
    color: '#1E293B',
    roughness: 0.42,
    metalness: 0.72,
  });
  const tileRoofMat = makeMat(disposables, {
    color: '#9A3F2B',
    roughness: 0.64,
    metalness: 0.12,
    emissive: '#451A03',
    emissiveIntensity: 0.22,
  });
  const lanternMat = makeMat(disposables, {
    color: '#FEF3C7',
    emissive: '#FBBF24',
    emissiveIntensity: 2.1,
    roughness: 0.2,
  });

  // Raised octagonal stone promenade plinth
  addPart(group, new THREE.CylinderGeometry(11.5, 12.2, 0.85, 8), stoneMat, disposables, [0, 0.42, 0]);
  addPart(group, new THREE.CylinderGeometry(7.2, 7.6, 0.7, 8), stoneMat, disposables, [0, 1.18, 0]);

  // 8 wrought-iron pavilion columns & warm lanterns
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const px = Math.sin(a) * 6.2;
    const pz = Math.cos(a) * 6.2;
    addPart(group, new THREE.CylinderGeometry(0.16, 0.22, 5.4, 8), ironMat, disposables, [px, 4.2, pz]);
    addPart(group, new THREE.SphereGeometry(0.28, 10, 8), lanternMat, disposables, [px, 6.2, pz]);
  }

  // Octagonal colonial terracotta roof & finial spire
  addPart(group, new THREE.CylinderGeometry(0.45, 7.8, 3.2, 8), tileRoofMat, disposables, [0, 8.5, 0]);
  addPart(group, new THREE.CylinderGeometry(0.1, 0.22, 1.8, 8), ironMat, disposables, [0, 10.7, 0]);
  addPart(group, new THREE.SphereGeometry(0.35, 10, 8), lanternMat, disposables, [0, 7.2, 0]);

  // Park benches & green lawn trim
  const lawnMat = makeMat(disposables, { color: '#14532D', roughness: 0.85 });
  addPart(group, new THREE.CylinderGeometry(14.5, 14.5, 0.14, 16), lawnMat, disposables, [0, 0.07, 0]);

  return {
    group,
    colliders: [[x - 10, x + 10, 0, 11, z - 10, z + 10]],
    disposables,
  };
}

/**
 * Iglesia San José (Av. España y San José) — Twin-tower landmark along Av. España
 */
export function buildIglesiaSanJose(
  x: number,
  z: number,
  yaw: number,
): AsuncionLandmarkResult {
  const group = new THREE.Group();
  group.name = 'IglesiaSanJose';
  group.position.set(x, 0, z);
  group.rotation.y = yaw;
  const disposables: Array<{ dispose: () => void }> = [];

  const facadeMat = makeMat(disposables, {
    color: '#EFE8DA',
    roughness: 0.68,
    metalness: 0.05,
    emissive: '#6B5232',
    emissiveIntensity: 0.32,
  });
  const trimMat = makeMat(disposables, {
    color: '#D4C7B2',
    roughness: 0.72,
    metalness: 0.08,
  });
  const roofMat = makeMat(disposables, {
    color: '#7C3828',
    roughness: 0.66,
    metalness: 0.1,
  });
  const roseGlassMat = makeMat(disposables, {
    color: '#FEF08A',
    emissive: '#F59E0B',
    emissiveIntensity: 1.8,
    roughness: 0.2,
  });

  // Nave & stepped base
  addPart(group, new THREE.BoxGeometry(20, 0.9, 26), trimMat, disposables, [0, 0.45, 0]);
  addPart(group, new THREE.BoxGeometry(17.5, 11.2, 22), facadeMat, disposables, [0, 6.5, -1.5]);
  addPart(group, new THREE.CylinderGeometry(0.2, 10.5, 3.6, 4), roofMat, disposables, [0, 13.8, -1.5], [0, Math.PI / 4, 0]);

  // Twin bell towers flanking the Av. España facade (+Z)
  for (const sx of [-6.4, 6.4]) {
    addPart(group, new THREE.BoxGeometry(4.2, 18.0, 4.2), facadeMat, disposables, [sx, 9.8, 8.6]);
    addPart(group, new THREE.BoxGeometry(4.6, 0.7, 4.6), trimMat, disposables, [sx, 19.0, 8.6]);
    addPart(group, new THREE.ConeGeometry(2.4, 4.2, 4), roofMat, disposables, [sx, 21.4, 8.6], [0, Math.PI / 4, 0]);
    addPart(group, new THREE.BoxGeometry(1.4, 2.6, 0.35), roseGlassMat, disposables, [sx, 15.8, 10.65]);
  }

  // Central portal & glowing rose window
  addPart(group, new THREE.BoxGeometry(4.0, 5.8, 0.7), roseGlassMat, disposables, [0, 3.8, 9.3]);
  addPart(group, new THREE.CylinderGeometry(1.8, 1.8, 0.45, 16), roseGlassMat, disposables, [0, 9.4, 9.5], [Math.PI / 2, 0, 0]);

  const c = Math.abs(Math.cos(yaw));
  const s = Math.abs(Math.sin(yaw));
  const hx = c * 11 + s * 14;
  const hz = s * 11 + c * 14;

  return {
    group,
    colliders: [[x - hx, x + hx, 0, 23, z - hz, z + hz]],
    disposables,
  };
}

/**
 * ITAÚ España (Esquina Av. España y Av. Brasilia) — Corner bank landmark marking the goal intersection
 */
export function buildItauEspanaLandmark(
  x: number,
  z: number,
  yaw: number,
): AsuncionLandmarkResult {
  const group = new THREE.Group();
  group.name = 'ItauEspanaBrasiliaCorner';
  group.position.set(x, 0, z);
  group.rotation.y = yaw;
  const disposables: Array<{ dispose: () => void }> = [];

  const slateMat = makeMat(disposables, {
    color: '#1E293B',
    roughness: 0.48,
    metalness: 0.32,
  });
  const glassMat = makeMat(disposables, {
    color: '#0F2942',
    roughness: 0.14,
    metalness: 0.76,
    emissive: '#1E40AF',
    emissiveIntensity: 0.35,
  });
  const itauOrangeMat = makeMat(disposables, {
    color: '#EC7000',
    emissive: '#FF6B00',
    emissiveIntensity: 1.35,
    roughness: 0.24,
    metalness: 0.2,
  });

  // Ground-floor glass pavilion & upper cornice
  addPart(group, new THREE.BoxGeometry(19, 8.6, 15), glassMat, disposables, [0, 4.3, 0]);
  addPart(group, new THREE.BoxGeometry(20.4, 2.1, 16.4), slateMat, disposables, [0, 9.6, 0]);
  // Signature Itaú orange fascia ribbon around the corner canopy
  addPart(group, new THREE.BoxGeometry(20.8, 0.75, 16.8), itauOrangeMat, disposables, [0, 8.9, 0]);

  // Crisp glowing "ITAÚ · AV. ESPAÑA Y BRASILIA" corner signboard
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#EC7000';
  ctx.fillRect(0, 0, 512, 192);
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, 492, 172);
  ctx.fillStyle = '#0B2545';
  ctx.font = '900 72px Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('ITAÚ ESPAÑA', 256, 76);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 30px Inter, sans-serif';
  ctx.fillText('AV. ESPAÑA Y BRASILIA', 256, 138);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  disposables.push(tex);

  const signMat = makeMat(disposables, {
    color: '#FFFFFF',
    map: tex,
    emissive: '#FFFFFF',
    emissiveMap: tex,
    emissiveIntensity: 1.05,
    roughness: 0.25,
  });
  addPart(group, new THREE.BoxGeometry(11.2, 3.8, 0.45), signMat, disposables, [0, 11.8, 7.9]);

  const c = Math.abs(Math.cos(yaw));
  const s = Math.abs(Math.sin(yaw));
  const hx = c * 11 + s * 9;
  const hz = s * 11 + c * 9;

  return {
    group,
    colliders: [[x - hx, x + hx, 0, 14, z - hz, z + hz]],
    disposables,
  };
}


