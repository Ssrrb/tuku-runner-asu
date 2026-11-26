import * as THREE from 'three';
import { createGlowProp, GlowProp } from './worldGlb';

export interface AsuncionLandmarkResult {
  group: THREE.Group;
  colliders: number[][];
  disposables: Array<{ dispose: () => void }>;
}

export interface Mercado4LandmarkResult extends AsuncionLandmarkResult {
  rooftop: THREE.Vector3;
  letters: GlowProp[];
  beaconMat: THREE.MeshStandardMaterial;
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

/**
 * Panteón Nacional de los Héroes (Calle Palma y Chile, Asunción)
 * Bottom-center grounded pivot at (0, 0, 0). Facing +Z by default.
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

  // Stepped granite base plinth
  addPart(group, new THREE.BoxGeometry(24, 1.4, 24), plinthMat, disposables, [0, 0.7, 0]);
  addPart(group, new THREE.BoxGeometry(20.5, 1.0, 20.5), stoneMat, disposables, [0, 1.9, 0]);

  // Main neoclassical octagonal nave
  addPart(group, new THREE.CylinderGeometry(9.2, 9.5, 11.2, 8), warmFacadeMat, disposables, [0, 8.0, 0], [0, Math.PI / 8, 0]);
  // Corner pilasters / cornice ring
  addPart(group, new THREE.CylinderGeometry(9.8, 9.8, 0.9, 8), stoneMat, disposables, [0, 13.7, 0], [0, Math.PI / 8, 0]);

  // Portico projection with 4 Corinthian-style columns & pediment
  addPart(group, new THREE.BoxGeometry(11.4, 0.8, 4.4), plinthMat, disposables, [0, 2.5, 9.6]);
  for (const cx of [-4.2, -1.5, 1.5, 4.2]) {
    addPart(group, new THREE.CylinderGeometry(0.42, 0.48, 8.8, 12), warmFacadeMat, disposables, [cx, 7.2, 10.9]);
    addPart(group, new THREE.BoxGeometry(1.15, 0.55, 1.15), goldTrimMat, disposables, [cx, 11.7, 10.9]);
  }
  addPart(group, new THREE.BoxGeometry(11.8, 1.3, 4.2), stoneMat, disposables, [0, 12.6, 9.7]);
  addPart(group, new THREE.CylinderGeometry(0.1, 6.2, 2.8, 4), stoneMat, disposables, [0, 14.4, 9.7], [0, Math.PI / 4, 0]);

  // Warm sanctuary archway entrance
  addPart(group, new THREE.BoxGeometry(3.4, 6.2, 0.8), windowGlowMat, disposables, [0, 5.8, 8.9]);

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
  };
}

/**
 * Palacio de López (Seat of the Government, facing Bahía de Asunción)
 * Bottom-center grounded pivot at (0, 0, 0).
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
  addPart(group, new THREE.CylinderGeometry(0.12, 0.16, 6.5, 8), trimMat, disposables, [0, 31.4, -2]);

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
    colliders: [[x - hx, x + hx, 0, 34, z - hz, z + hz]],
    disposables,
  };
}

/**
 * Mercado Municipal N° 4 (Av. Silvio Pettirossi y Av. Perú) — Finale Landing Pavilion
 * Includes rooftop landing platform, Podium_PinBeaconRing, and 6 interactive glowing nodes.
 */
export function buildMercado4Landmark(
  x: number,
  z: number,
  yaw: number,
): Mercado4LandmarkResult {
  const group = new THREE.Group();
  group.name = 'MercadoMunicipal4Landmark';
  group.position.set(x, 0, z);
  group.rotation.y = yaw;
  const disposables: Array<{ dispose: () => void }> = [];

  const roofY = 18.0;

  const hallMat = makeMat(disposables, {
    color: '#1E293B',
    roughness: 0.62,
    metalness: 0.28,
    emissive: '#0F172A',
    emissiveIntensity: 0.5,
  });
  const concreteMat = makeMat(disposables, {
    color: '#2B394F',
    roughness: 0.78,
    metalness: 0.16,
  });
  const roofDeckMat = makeMat(disposables, {
    color: '#172234',
    roughness: 0.36,
    metalness: 0.42,
    emissive: '#0B1628',
    emissiveIntensity: 0.6,
  });
  const canopyOrange = makeMat(disposables, {
    color: '#FF6B1A',
    emissive: '#FF4F00',
    emissiveIntensity: 0.9,
    roughness: 0.35,
  });
  const canopyCyan = makeMat(disposables, {
    color: '#38BDF8',
    emissive: '#0284C7',
    emissiveIntensity: 0.85,
    roughness: 0.35,
  });
  const canopyGold = makeMat(disposables, {
    color: '#FBBC05',
    emissive: '#D97706',
    emissiveIntensity: 0.85,
    roughness: 0.35,
  });
  const beaconMat = makeMat(disposables, {
    color: '#4285F4',
    emissive: '#4285F4',
    emissiveIntensity: 1.6,
    roughness: 0.22,
    metalness: 0.4,
  });

  // Main bustling market pavilion base + vaulted side wings
  addPart(group, new THREE.BoxGeometry(34, roofY, 30), hallMat, disposables, [0, roofY * 0.5, 0]);
  addPart(group, new THREE.BoxGeometry(36.5, 1.2, 32.5), concreteMat, disposables, [0, roofY - 0.6, 0]);
  addPart(group, new THREE.BoxGeometry(32, 0.3, 28), roofDeckMat, disposables, [0, roofY + 0.15, 0]);

  // Colorful street-level market awnings along the front & sides
  const awningMats = [canopyOrange, canopyGold, canopyCyan, canopyOrange, canopyGold];
  for (let i = -2; i <= 2; i++) {
    addPart(
      group,
      new THREE.BoxGeometry(6.2, 0.5, 4.2),
      awningMats[i + 2],
      disposables,
      [i * 6.5, 4.8, 16.5],
      [0.24, 0, 0],
    );
  }

  // Rooftop landing beacon ring (right at local center (0, roofY, 0))
  addPart(
    group,
    new THREE.TorusGeometry(4.2, 0.24, 12, 48),
    beaconMat,
    disposables,
    [0, roofY + 0.35, 0],
    [Math.PI / 2, 0, 0],
    'Podium_PinBeaconRing',
  );
  addPart(
    group,
    new THREE.RingGeometry(2.4, 3.0, 40),
    beaconMat,
    disposables,
    [0, roofY + 0.32, 0],
    [-Math.PI / 2, 0, 0],
  );

  // Iconic "MERCADO 4" Neon Crown Portal rising above the back edge of the rooftop
  addPart(group, new THREE.BoxGeometry(1.4, 11.5, 1.4), concreteMat, disposables, [-11.5, roofY + 5.75, -10.5]);
  addPart(group, new THREE.BoxGeometry(1.4, 11.5, 1.4), concreteMat, disposables, [11.5, roofY + 5.75, -10.5]);
  addPart(group, new THREE.BoxGeometry(25.2, 1.3, 1.8), concreteMat, disposables, [0, roofY + 11.2, -10.5]);

  // Banner sign "MERCADO N° 4 · ASUNCIÓN"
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
  ctx.font = '900 102px Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('MERCADO 4', 512, 104);
  ctx.fillStyle = '#FBBC05';
  ctx.font = '700 40px Inter, sans-serif';
  ctx.fillText('ASUNCIÓN · CENTRO VIVO', 512, 188);

  const bannerTex = new THREE.CanvasTexture(bannerCanvas);
  bannerTex.colorSpace = THREE.SRGBColorSpace;
  bannerTex.needsUpdate = true;
  disposables.push(bannerTex);

  const bannerMat = makeMat(disposables, {
    color: '#FFFFFF',
    map: bannerTex,
    emissive: '#FFFFFF',
    emissiveMap: bannerTex,
    emissiveIntensity: 1.25,
    roughness: 0.25,
  });
  addPart(group, new THREE.BoxGeometry(22.4, 5.2, 0.55), bannerMat, disposables, [0, roofY + 7.6, -10.5]);

  // 6 interactive neon crown nodes (ignite sequentially on approach!)
  const crownColors = ['#D52B1E', '#FFFFFF', '#0038A8', '#FF6B1A', '#FBBC05', '#34A853'];
  const letters: GlowProp[] = [];
  for (let i = 0; i < 6; i++) {
    const colHex = crownColors[i];
    const lx = -9.5 + i * 3.8;
    const ly = roofY + 12.9;
    const lz = -10.5;

    const coreMat = makeMat(disposables, {
      color: '#1C273B',
      emissive: colHex,
      emissiveIntensity: 0.14,
      roughness: 0.24,
      metalness: 0.2,
    });
    const haloMat = makeMat(disposables, {
      color: colHex,
      emissive: colHex,
      emissiveIntensity: 0.08,
      transparent: true,
      opacity: 0.32,
      roughness: 0.15,
    });

    addPart(group, new THREE.OctahedronGeometry(1.05, 0), coreMat, disposables, [lx, ly, lz], undefined, `Core_M4_${i}`);
    addPart(group, new THREE.SphereGeometry(1.45, 12, 10), haloMat, disposables, [lx, ly, lz], undefined, `NeonLetter_M4_${i}`);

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

  const rooftop = new THREE.Vector3(x, roofY, z);
  const c = Math.abs(Math.cos(yaw));
  const s = Math.abs(Math.sin(yaw));
  const hx = c * 18 + s * 16;
  const hz = s * 18 + c * 16;

  return {
    group,
    colliders: [[x - hx, x + hx, 0, roofY + 14, z - hz, z + hz]],
    disposables,
    rooftop,
    letters,
    beaconMat,
  };
}
