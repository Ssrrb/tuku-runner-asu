import * as THREE from 'three';
import { ASUNCION_LANDMARKS_GEO, latLonToXZ } from './asuncionGeo';
import { OverpassPayload } from './overpassOsm';

export type OsmSourceMode = 'bundled' | 'overpass';

interface RawWP {
  x: number;
  y: number;
  z: number;
  tx: number;
  tz: number;
  s: number;
  width: number;
  surface: string;
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

function distToSegment(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): number {
  const dx = bx - ax;
  const dz = bz - az;
  const l2 = dx * dx + dz * dz;
  const t =
    l2 > 1e-6 ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2)) : 0;
  return Math.hypot(px - (ax + t * dx), pz - (az + t * dz));
}

function minDistToPolyline(
  px: number,
  pz: number,
  pts: { x: number; z: number }[],
): number {
  let best = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const d = distToSegment(px, pz, pts[i].x, pts[i].z, pts[i + 1].x, pts[i + 1].z);
    if (d < best) best = d;
  }
  return best;
}

function sampleAtS(
  wps: RawWP[],
  s: number,
): {
  x: number;
  y: number;
  z: number;
  tx: number;
  tz: number;
  rx: number;
  rz: number;
  yaw: number;
} {
  if (wps.length === 0) {
    return { x: 0, y: 0, z: 0, tx: 0, tz: -1, rx: 1, rz: 0, yaw: Math.PI };
  }
  const clamped = Math.max(0, Math.min(wps[wps.length - 1].s, s));
  let idx = 0;
  while (idx < wps.length - 2 && wps[idx + 1].s < clamped) idx++;
  const a = wps[idx];
  const b = wps[Math.min(wps.length - 1, idx + 1)];
  const span = Math.max(1e-5, b.s - a.s);
  const t = Math.max(0, Math.min(1, (clamped - a.s) / span));
  const x = a.x + (b.x - a.x) * t;
  const y = a.y + (b.y - a.y) * t;
  const z = a.z + (b.z - a.z) * t;
  let tx = a.tx + (b.tx - a.tx) * t;
  let tz = a.tz + (b.tz - a.tz) * t;
  const len = Math.hypot(tx, tz) || 1;
  tx /= len;
  tz /= len;
  const rx = -tz;
  const rz = tx;
  const yaw = Math.atan2(tx, tz);
  return { x, y, z, tx, tz, rx, rz, yaw };
}

/**
 * Generates the Centro de Asunción -> Palacio -> Costanera -> Oficina de Arai route
 * over real OpenStreetMap geometry (bundled OSM or live Overpass sync).
 */
export function buildAsuncionLevelJson(
  overpass: OverpassPayload,
  osmMode: OsmSourceMode = 'bundled',
): Record<string, any> {
  // Real-world OSM road corridor from Panteón de los Héroes to Oficina de Arai (Av. España & Brasilia)
  const controlGeo: [number, number][] = [
    [-25.28255, -57.63480], // Inicio: Panteón Nacional de los Héroes (Palma y Chile)
    [-25.28090, -57.63575], // Calle Chile Norte
    [-25.27915, -57.63685], // Plaza de Armas / El Paraguayo Independiente
    [-25.27752, -57.63807], // Frente al Palacio de López
    [-25.27620, -57.63690], // Curva Palacio -> Costanera Oeste
    [-25.27555, -57.63350], // Av. Costanera Oeste
    [-25.27525, -57.62950], // Parque Bicentenario Costanera
    [-25.27555, -57.62450], // Costanera Viaducto Bahía
    [-25.27610, -57.61860], // Costanera Este -> Av. Artigas
    [-25.27820, -57.61640], // Av. Artigas Norte
    [-25.28030, -57.61600], // Av. Artigas y Av. Perú
    [-25.28340, -57.61635], // Av. Perú Norte
    [-25.28623, -57.61667], // Av. Perú y Av. España
    [-25.28705, -57.61290], // Av. España Oeste
    [-25.28758, -57.60920], // Av. España Centro
    [-25.28820, -57.60540], // Av. España Este
    [-25.28824, -57.60330], // Recta final Av. España
    [-25.28826, -57.60245], // Rampa de lanzamiento -> Torre Arai · Google
  ];

  const ctrlPts = controlGeo.map(([lat, lon]) => {
    const [x, z] = latLonToXZ(lat, lon);
    return new THREE.Vector3(x, 0, z);
  });

  const curve = new THREE.CatmullRomCurve3(ctrlPts, false, 'centripetal', 0.45);
  const approxLen = curve.getLength();
  const sampleCount = Math.max(240, Math.round(approxLen / 14));
  const rawPts = curve.getPoints(sampleCount);

  const rawS: number[] = [0];
  for (let i = 1; i < rawPts.length; i++) {
    rawS.push(rawS[i - 1] + rawPts[i].distanceTo(rawPts[i - 1]));
  }
  const totalLen = rawS[rawS.length - 1];

  // Costanera elevated viaduct section over Bahía de Asunción
  const elevStart = 1220;
  const elevPeakStart = 1320;
  const elevPeakEnd = 2540;
  const elevEnd = 2640;

  const waypoints: RawWP[] = [];
  for (let i = 0; i < rawPts.length; i++) {
    const s = rawS[i];
    let y = 0;
    if (s > elevStart && s < elevEnd) {
      if (s < elevPeakStart) {
        y = 7.5 * smoothstep(elevStart, elevPeakStart, s);
      } else if (s <= elevPeakEnd) {
        y = 7.5;
      } else {
        y = 7.5 * (1 - smoothstep(elevPeakEnd, elevEnd, s));
      }
    }
    const prev = rawPts[Math.max(0, i - 1)];
    const next = rawPts[Math.min(rawPts.length - 1, i + 1)];
    let tx = next.x - prev.x;
    let tz = next.z - prev.z;
    const tl = Math.hypot(tx, tz) || 1;
    tx /= tl;
    tz /= tl;

    waypoints.push({
      s: Number(s.toFixed(2)),
      x: Number(rawPts[i].x.toFixed(2)),
      y: Number(y.toFixed(2)),
      z: Number(rawPts[i].z.toFixed(2)),
      tx: Number(tx.toFixed(4)),
      tz: Number(tz.toFixed(4)),
      width: y > 1.0 ? 13.5 : 16.0,
      surface: y > 1.0 ? 'viaduct' : 'street',
    });
  }

  // Real Landmark coordinates
  const [panX, panZ] = latLonToXZ(
    ASUNCION_LANDMARKS_GEO.panteon.lat,
    ASUNCION_LANDMARKS_GEO.panteon.lon,
  );
  const [palX, palZ] = latLonToXZ(
    ASUNCION_LANDMARKS_GEO.palacio.lat,
    ASUNCION_LANDMARKS_GEO.palacio.lon,
  );
  const [araiX, araiZ] = latLonToXZ(
    ASUNCION_LANDMARKS_GEO.oficinaArai.lat,
    ASUNCION_LANDMARKS_GEO.oficinaArai.lon,
  );
  const [cabX, cabZ] = latLonToXZ(
    ASUNCION_LANDMARKS_GEO.cabildo.lat,
    ASUNCION_LANDMARKS_GEO.cabildo.lon,
  );

  // GoogleStreamTower (+Z local front) faces West back along Av. España toward the incoming runner
  const wLast = waypoints[waypoints.length - 1];
  const facingYaw = Number(Math.atan2(-wLast.tx, -wLast.tz).toFixed(4));
  const rooftopY = 22.1; // Podium_TerraceDeck height in google_shibuya_tower.glb
  const beaconX = Number((araiX + 10.8 * Math.sin(facingYaw)).toFixed(2));
  const beaconZ = Number((araiZ + 10.8 * Math.cos(facingYaw)).toFixed(2));
  const signX = Number((araiX + 6.5 * Math.sin(facingYaw)).toFixed(2));
  const signZ = Number((araiZ + 6.5 * Math.cos(facingYaw)).toFixed(2));

  // Drift loop at Plaza de la Democracia / Panteón start plaza
  const startS = sampleAtS(waypoints, 48);
  const driftCenter = [
    Number((startS.x + startS.rx * 18).toFixed(2)),
    0,
    Number((startS.z + startS.rz * 18).toFixed(2)),
  ];
  const driftPoints: number[][] = [];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    driftPoints.push([
      Number((driftCenter[0] + Math.cos(a) * 14.5).toFixed(2)),
      0,
      Number((driftCenter[2] + Math.sin(a) * 11.5).toFixed(2)),
    ]);
  }
  const driftCars = [
    { id: 'drift_asu_0', vehicleType: 'DriftWidebodyOrange', phase0: 0.0, underglow: '#FF4F00' },
    { id: 'drift_asu_1', vehicleType: 'GtrMidnightBlue', phase0: 0.5, underglow: '#38BDF8' },
  ];

  // Grind rails along the route + final launch rail onto Arai · Google tower rooftop
  const makeRail = (
    id: string,
    startSVal: number,
    endSVal: number,
    lateral: number,
    hStart: number,
    hEnd: number,
    kind = 'street_rail',
    heroRailLaunch = false,
  ) => {
    const steps = Math.max(6, Math.round((endSVal - startSVal) / 14));
    const pts: number[][] = [];
    const posts: any[] = [];
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const curS = startSVal + (endSVal - startSVal) * u;
      const sp = sampleAtS(waypoints, curS);
      const y = sp.y + hStart + (hEnd - hStart) * (heroRailLaunch ? smoothstep(0, 1, u) : u);
      const rx = sp.x + sp.rx * lateral;
      const rz = sp.z + sp.rz * lateral;
      pts.push([Number(rx.toFixed(2)), Number(y.toFixed(2)), Number(rz.toFixed(2))]);
      if (i % 2 === 0 || i === steps) {
        posts.push({
          x: Number(rx.toFixed(2)),
          z: Number(rz.toFixed(2)),
          yBase: Number(sp.y.toFixed(2)),
          yTop: Number(y.toFixed(2)),
          cantilevered: false,
        });
      }
    }
    return {
      id,
      startS: startSVal,
      endS: endSVal,
      lateral,
      kind,
      heroRailLaunch,
      points: pts,
      posts,
    };
  };

  const launchStartS = Math.max(totalLen - 115, 4200);
  const launchEndS = Math.max(totalLen - 18, launchStartS + 75);
  const grindRails = [
    makeRail('rail_palma', 210, 390, -3.6, 1.35, 1.35, 'street_rail', false),
    makeRail('rail_palacio', 760, 960, 3.6, 1.45, 2.2, 'ramp_rail', false),
    makeRail('rail_costanera_sky_1', 1420, 1840, -3.6, 1.6, 1.6, 'yamanote_sky_rail', false),
    makeRail('rail_costanera_sky_2', 2050, 2460, 3.6, 1.6, 1.6, 'yamanote_sky_rail', false),
    makeRail('rail_artigas', 2980, 3240, -3.6, 1.35, 1.35, 'street_rail', false),
    makeRail('rail_peru', 3560, 3820, 3.6, 1.35, 1.35, 'street_rail', false),
    makeRail('rail_espana', 4320, 4640, -3.6, 1.35, 1.6, 'street_rail', false),
    makeRail('rail_arai_launch', launchStartS, launchEndS, 0, 1.2, rooftopY - 0.6, 'hero_launch', true),
  ];

  // Wall runs + wall-to-rail transfers
  const makeWall = (
    id: string,
    startSVal: number,
    endSVal: number,
    side: number,
    transfersToRailId?: string,
  ) => {
    const steps = 6;
    const lateralOffset = 6.6;
    const pts: number[][] = [];
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const sp = sampleAtS(waypoints, startSVal + (endSVal - startSVal) * u);
      pts.push([
        Number((sp.x + sp.rx * side * lateralOffset).toFixed(2)),
        Number((sp.y + 0.6).toFixed(2)),
        Number((sp.z + sp.rz * side * lateralOffset).toFixed(2)),
      ]);
    }
    return {
      id,
      startS: startSVal,
      endS: endSVal,
      side,
      lateralOffset,
      height: 5.4,
      transfersToRailId: transfersToRailId ?? null,
      points: pts,
    };
  };

  const wallRuns = [
    makeWall('wall_cabildo', 640, 755, 1, 'rail_palacio'),
    makeWall('wall_costanera', 1060, 1190, -1),
    makeWall('wall_artigas', 2840, 2975, -1, 'rail_artigas'),
    makeWall('wall_peru', 3430, 3555, 1, 'rail_peru'),
    makeWall('wall_espana', 4180, 4315, -1, 'rail_espana'),
  ];

  const makeTransfer = (
    wallRunId: string,
    railId: string,
    wallEndS: number,
    landS: number,
    side: number,
    lateralTo: number,
  ) => {
    const ws = sampleAtS(waypoints, wallEndS);
    const rs = sampleAtS(waypoints, landS);
    const lx = ws.x + ws.rx * side * 5.8;
    const lz = ws.z + ws.rz * side * 5.8;
    const rx = rs.x + rs.rx * lateralTo;
    const rz = rs.z + rs.rz * lateralTo;
    return {
      wallRunId,
      railId,
      side,
      lateralFrom: side * 5.8,
      lateralTo,
      landS,
      label: 'SALTO A RIEL',
      bonusPts: 1200,
      launchPos: [lx, ws.y + 2.2, lz],
      apexPos: [(lx + rx) * 0.5, Math.max(ws.y, rs.y) + 4.4, (lz + rz) * 0.5],
      landPos: [rx, rs.y + 1.5, rz],
    };
  };

  const wallToRailTransfers = [
    makeTransfer('wall_cabildo', 'rail_palacio', 755, 770, 1, 3.6),
    makeTransfer('wall_artigas', 'rail_artigas', 2975, 2990, -1, -3.6),
    makeTransfer('wall_peru', 'rail_peru', 3555, 3570, 1, 3.6),
    makeTransfer('wall_espana', 'rail_espana', 4315, 4330, -1, -3.6),
  ];

  // Boost rings
  const ringConfigs: Array<[number, number, number, string, string]> = [
    [150, 0, 2.2, '#38BDF8', 'IMPULSO PALMA'],
    [480, -3.6, 2.2, '#FF4F00', 'ANILLO CHILE'],
    [1010, 3.6, 2.4, '#38BDF8', 'MIRADOR PALACIO'],
    [1360, 0, 3.4, '#FBBC05', 'VIADUCTO BAHÍA'],
    [1940, -3.6, 2.4, '#38BDF8', 'COSTANERA TURBO'],
    [2510, 3.6, 2.4, '#FBBC05', 'MIRADOR COSTANERA'],
    [3320, 0, 2.2, '#FF4F00', 'CRUCE ARTIGAS'],
    [3960, 3.6, 2.2, '#38BDF8', 'GIRO AV. ESPAÑA'],
    [4780, 0, 2.2, '#FBBC05', 'RECTA BRASILIA'],
    [launchStartS - 24, 0, 2.6, '#4285F4', 'LLEGADA ARAI · GOOGLE'],
  ];
  const boostRings = ringConfigs.map(([rs, lat, dy, color, label], idx) => {
    const sp = sampleAtS(waypoints, rs);
    return {
      id: `ring_${idx}`,
      s: rs,
      lateral: lat,
      pos: [
        Number((sp.x + sp.rx * lat).toFixed(2)),
        Number((sp.y + dy).toFixed(2)),
        Number((sp.z + sp.rz * lat).toFixed(2)),
      ],
      bottomY: Number(sp.y.toFixed(2)),
      groundY: Number(sp.y.toFixed(2)),
      yaw: Number(sp.yaw.toFixed(3)),
      color,
      label,
      bonusPts: 400,
      bonusKv: 2.5,
      elevatedOverTraffic: false,
    };
  });

  // Pin gates
  const gateConfigs: Array<[number, number, string, string]> = [
    [300, 0, '#FF4F00', 'PORTAL HÉROES'],
    [860, 0, '#4285F4', 'PORTAL LÓPEZ'],
    [1640, 0, '#38BDF8', 'PORTAL COSTANERA'],
    [2740, 0, '#34A853', 'PORTAL ARTIGAS'],
    [3720, 0, '#FBBC05', 'PORTAL AV. PERÚ'],
    [4540, 0, '#4285F4', 'PORTAL AV. ESPAÑA'],
  ];
  const pinGates = gateConfigs.map(([gs, lat, color, label], idx) => {
    const sp = sampleAtS(waypoints, gs);
    return {
      id: `gate_${idx}`,
      s: gs,
      lateral: lat,
      pos: [
        Number((sp.x + sp.rx * lat).toFixed(2)),
        Number(sp.y.toFixed(2)),
        Number((sp.z + sp.rz * lat).toFixed(2)),
      ],
      groundY: Number(sp.y.toFixed(2)),
      yaw: Number(sp.yaw.toFixed(3)),
      color,
      label,
      postHalfSpan: 6.2,
      clearWidth: 11.4,
      clearHeight: 7.4,
    };
  });

  // Slide portals
  const portalSpecs: number[] = [430, 1140, 2690, 3380, 4080, 4920];
  const slidePortals = portalSpecs.map((ps, idx) => {
    const sp = sampleAtS(waypoints, ps);
    return {
      id: `portal_${idx}`,
      s: ps,
      pos: [Number(sp.x.toFixed(2)), Number(sp.y.toFixed(2)), Number(sp.z.toFixed(2))],
      groundY: Number(sp.y.toFixed(2)),
      yaw: Number(sp.yaw.toFixed(3)),
      solidArchTopY: 6.4,
    };
  });

  // Street barriers
  const barrierSpecs: Array<[number, number]> = [
    [260, 0],
    [570, -3.6],
    [930, 0],
    [1100, 3.6],
    [2800, 0],
    [3140, -3.6],
    [3490, 0],
    [3880, 3.6],
    [4260, 0],
    [4680, -3.6],
    [5040, 0],
  ];
  const streetBarriers = barrierSpecs.map(([bs, lat], idx) => {
    const sp = sampleAtS(waypoints, bs);
    return {
      id: `barrier_${idx}`,
      s: bs,
      lateral: lat,
      laneIndex: Math.round(lat / 3.6),
      pos: [
        Number((sp.x + sp.rx * lat).toFixed(2)),
        Number(sp.y.toFixed(2)),
        Number((sp.z + sp.rz * lat).toFixed(2)),
      ],
      groundY: Number(sp.y.toFixed(2)),
      yaw: Number(sp.yaw.toFixed(3)),
      width: 2.9,
      height: 1.15,
      depth: 0.9,
    };
  });

  // Taxi / fleet lanes along ground sections
  const hazards = [
    { type: 'taxi_lane', s: 120, endS: 1160, laneIndex: -1, vehicleType: 'CrownComfortTaxi' },
    { type: 'taxi_lane', s: 150, endS: 1160, laneIndex: 1, vehicleType: 'TunerPearlSilver' },
    {
      type: 'taxi_lane',
      s: 2700,
      endS: launchStartS - 50,
      laneIndex: -1,
      vehicleType: 'CrownComfortTaxi',
    },
    {
      type: 'taxi_lane',
      s: 2700,
      endS: launchStartS - 50,
      laneIndex: 0,
      vehicleType: 'PandaHatch86',
    },
    {
      type: 'taxi_lane',
      s: 2700,
      endS: launchStartS - 50,
      laneIndex: 1,
      vehicleType: 'CrownComfortTaxi',
    },
  ];

  // Street segments for StreetPill & Minimap header
  const streetSegments = [
    {
      sStart: 0,
      sEnd: 520,
      ja: 'Panteón de los Héroes',
      en: 'Palma y Chile',
      shortEn: 'CALLE PALMA',
      shield: 'CENTRO',
      isRail: false,
    },
    {
      sStart: 520,
      sEnd: 1180,
      ja: 'Palacio de López',
      en: 'El Paraguayo Indep.',
      shortEn: 'PALACIO DE LÓPEZ',
      shield: 'PY02',
      isRail: false,
    },
    {
      sStart: 1180,
      sEnd: 2680,
      ja: 'Costanera de Asunción',
      en: 'Av. José Asunción Flores',
      shortEn: 'COSTANERA',
      shield: 'COST',
      isRail: true,
    },
    {
      sStart: 2680,
      sEnd: 3920,
      ja: 'Av. Artigas y Av. Perú',
      en: 'Corredor Las Mercedes',
      shortEn: 'ARTIGAS · PERÚ',
      shield: 'PY01',
      isRail: false,
    },
    {
      sStart: 3920,
      sEnd: totalLen - 260,
      ja: 'Av. España',
      en: 'Camino a Brasilia',
      shortEn: 'AV. ESPAÑA',
      shield: 'ESP',
      isRail: false,
    },
    {
      sStart: totalLen - 260,
      sEnd: totalLen + 20,
      ja: 'Oficina de Arai · Google',
      en: 'Av. España y Brasilia',
      shortEn: 'OFICINA ARAI',
      shield: 'ARAI',
      isRail: false,
    },
  ];

  // Crosswalks at key intersections
  const crosswalkS = [60, 360, 710, 1040, 2750, 3260, 3890, 4440, 4980];
  const crosswalks = crosswalkS.map((cs) => {
    const sp = sampleAtS(waypoints, cs);
    return {
      start: [
        Number((sp.x - sp.rx * 7.5).toFixed(2)),
        Number((sp.z - sp.rz * 7.5).toFixed(2)),
      ],
      end: [
        Number((sp.x + sp.rx * 7.5).toFixed(2)),
        Number((sp.z + sp.rz * 7.5).toFixed(2)),
      ],
      width: 6.5,
      stripeCount: 10,
    };
  });

  // Street props along the track
  const streetLamps: any[] = [];
  for (let s = 40; s < totalLen - 60; s += 55) {
    const sp = sampleAtS(waypoints, s);
    for (const side of [-1, 1]) {
      const off = (sp.y > 1 ? 7.2 : 9.4) * side;
      streetLamps.push({
        pos: [
          Number((sp.x + sp.rx * off).toFixed(2)),
          Number(sp.y.toFixed(2)),
          Number((sp.z + sp.rz * off).toFixed(2)),
        ],
        yaw: Number((sp.yaw + (side > 0 ? Math.PI : 0)).toFixed(3)),
      });
    }
  }

  const trafficGantries: any[] = [280, 980, 2860, 3660, 4560].map((gs) => {
    const sp = sampleAtS(waypoints, gs);
    return {
      pos: [Number(sp.x.toFixed(2)), Number(sp.y.toFixed(2)), Number(sp.z.toFixed(2))],
      yaw: Number(sp.yaw.toFixed(3)),
    };
  });

  const roadSigns: any[] = [
    {
      s: 130,
      mainJa: 'PALACIO DE LÓPEZ',
      mainEn: 'COSTANERA · BAHÍA',
      routeShield: 'COST',
      subDirections: ['↑ Costanera Norte', '→ Av. España [ESP]'],
      lateral: 10.2,
    },
    {
      s: 1090,
      mainJa: 'AV. COSTANERA',
      mainEn: 'BAHÍA DE ASUNCIÓN',
      routeShield: 'COST',
      subDirections: ['↑ Parque Bicentenario', '→ Centro Histórico'],
      onViaduct: true,
      style: 'viaduct_green',
      lateral: 9.8,
    },
    {
      s: 2660,
      mainJa: 'AV. ARTIGAS · PERÚ',
      mainEn: 'HACIA AV. ESPAÑA',
      routeShield: 'PY01',
      subDirections: ['↑ Av. España [ESP]', '← Plaza Uruguaya'],
      lateral: -10.2,
    },
    {
      s: 3980,
      mainJa: 'AV. ESPAÑA',
      mainEn: 'OFICINA ARAI · GOOGLE',
      routeShield: 'ARAI',
      subDirections: ['↑ Av. Brasilia', '→ Meta Arai · Google'],
      lateral: 10.2,
    },
  ].map((rs) => {
    const sp = sampleAtS(waypoints, rs.s);
    return {
      ...rs,
      pos: [
        Number((sp.x + sp.rx * rs.lateral).toFixed(2)),
        Number(sp.y.toFixed(2)),
        Number((sp.z + sp.rz * rs.lateral).toFixed(2)),
      ],
      groundY: Number(sp.y.toFixed(2)),
      yaw: Number((sp.yaw + Math.PI).toFixed(3)),
    };
  });

  const pedestrianRails: any[] = [];
  for (let s = 90; s < totalLen - 120; s += 130) {
    const sp = sampleAtS(waypoints, s);
    if (sp.y > 0.3) continue;
    for (const side of [-1, 1]) {
      pedestrianRails.push({
        pos: [
          Number((sp.x + sp.rx * side * 7.6).toFixed(2)),
          0.18,
          Number((sp.z + sp.rz * side * 7.6).toFixed(2)),
        ],
        yaw: Number(sp.yaw.toFixed(3)),
      });
    }
  }

  const bladeTexts = [
    'PALMA',
    'ASUNCIÓN',
    'HÉROES',
    'COSTANERA',
    'ARTIGAS',
    'AV. PERÚ',
    'AV. ESPAÑA',
    'ARAI · GOOGLE',
  ];
  const bladeSigns: any[] = [];
  for (let i = 0; i < 20; i++) {
    const bs = 180 + i * 245;
    if (bs > totalLen - 140) break;
    const sp = sampleAtS(waypoints, bs);
    if (sp.y > 1.5) continue;
    const side = i % 2 === 0 ? 1 : -1;
    bladeSigns.push({
      id: `blade_asu_${i}`,
      s: bs,
      routeS: bs,
      text: bladeTexts[i % bladeTexts.length],
      pos: [
        Number((sp.x + sp.rx * side * 12.6).toFixed(2)),
        8.2,
        Number((sp.z + sp.rz * side * 12.6).toFixed(2)),
      ],
      yaw: Number((sp.yaw + (side > 0 ? -Math.PI / 2 : Math.PI / 2)).toFixed(3)),
      width: 1.4,
      height: 6.4,
    });
  }

  const wallBillboards: any[] = [
    { id: 'bill_asu_0', s: 340, text: 'CALLE PALMA', side: -1, tall: false },
    { id: 'bill_asu_1', s: 910, text: 'PALACIO DE LÓPEZ', side: 1, tall: true },
    { id: 'bill_asu_2', s: 3340, text: 'AV. PERÚ', side: -1, tall: false },
    { id: 'bill_asu_3', s: 4480, text: 'AV. ESPAÑA', side: 1, tall: true },
    { id: 'bill_asu_4', s: Math.round(totalLen - 340), text: 'ARAI · GOOGLE', side: -1, tall: false },
  ].map((wb) => {
    const sp = sampleAtS(waypoints, wb.s);
    return {
      id: wb.id,
      s: wb.s,
      routeS: wb.s,
      text: wb.text,
      nodeName: wb.tall ? 'NeonBillboardTall' : 'NeonBillboardWide',
      pos: [
        Number((sp.x + sp.rx * wb.side * 13.5).toFixed(2)),
        11.5,
        Number((sp.z + sp.rz * wb.side * 13.5).toFixed(2)),
      ],
      yaw: Number((sp.yaw + (wb.side > 0 ? -Math.PI / 2 : Math.PI / 2)).toFixed(3)),
      width: wb.tall ? 4.3 : 11.5,
      height: wb.tall ? 10.5 : 5.0,
    };
  });

  // Elevated Costanera viaduct bays
  const yamanoteViaductBays: any[] = [];
  for (let s = elevPeakStart; s <= elevPeakEnd; s += 24) {
    const sp = sampleAtS(waypoints, s);
    yamanoteViaductBays.push({
      pos: [Number(sp.x.toFixed(2)), 0, Number(sp.z.toFixed(2))],
      yaw: Number(sp.yaw.toFixed(3)),
    });
  }

  // Real OpenStreetMap water + Bahía de Asunción (OSM encodes Bahía as a multipolygon relation)
  const toLine = (coords: [number, number][]) => coords.map(([lat, lon]) => latLonToXZ(lat, lon));
  const bahiaWaterPoly = toLine([
    [-25.2680, -57.6460],
    [-25.2680, -57.5960],
    [-25.2768, -57.5960],
    [-25.2756, -57.6125],
    [-25.2754, -57.6190],
    [-25.2746, -57.6245],
    [-25.2742, -57.6315],
    [-25.2750, -57.6365],
    [-25.2766, -57.6388],
    [-25.2772, -57.6460],
  ]);

  const waterPolygons = [
    { name: 'Bahía de Asunción', points: bahiaWaterPoly },
    ...overpass.waterPolygons,
  ];

  // 100% Real OSM roads, parks & buildings (no synthetic grid)
  const roads = {
    arterial: overpass.roads.arterial,
    secondary: overpass.roads.secondary,
    local: overpass.roads.local,
    pedestrian: overpass.roads.pedestrian,
    expressway: [waypoints.filter((w) => w.y > 2.0).map((w) => [w.x, w.z])].filter(
      (l) => l.length >= 2,
    ),
  };

  const parks = overpass.parks;

  // Filter real OSM building footprints so none collide with the playable track or hero landmarks
  const isClearForBuilding = (cx: number, cz: number, radiusPad: number): boolean => {
    if (minDistToPolyline(cx, cz, waypoints) < 16.5 + radiusPad) return false;
    if (Math.hypot(cx - panX, cz - panZ) < 22 + radiusPad) return false;
    if (Math.hypot(cx - palX, cz - palZ) < 38 + radiusPad) return false;
    if (Math.hypot(cx - araiX, cz - araiZ) < 38 + radiusPad) return false;
    if (Math.hypot(cx - driftCenter[0], cz - driftCenter[2]) < 24 + radiusPad) return false;
    return true;
  };

  const buildings = overpass.buildings.filter((b) => {
    const rad = Math.max(8, Math.sqrt(b.area) * 0.52);
    return isClearForBuilding(b.center[0], b.center[1], rad);
  });

  // Bounds enclosing ASUNCION_BBOX, Bahía de Asunción, Panteón & Oficina de Arai
  const bounds = {
    minX: -2280,
    maxX: 2280,
    minZ: -1450,
    maxZ: 1450,
  };

  const minimapBounds = { ...bounds };

  const [bicX, bicZ] = latLonToXZ(
    ASUNCION_LANDMARKS_GEO.parqueBicentenario.lat,
    ASUNCION_LANDMARKS_GEO.parqueBicentenario.lon,
  );
  const [uruX, uruZ] = latLonToXZ(
    ASUNCION_LANDMARKS_GEO.plazaUruguaya.lat,
    ASUNCION_LANDMARKS_GEO.plazaUruguaya.lon,
  );
  const [bahiaX, bahiaZ] = latLonToXZ(-25.2718, -57.6260);
  const [costMidX, costMidZ] = latLonToXZ(-25.2755, -57.6255);
  const [artMidX, artMidZ] = latLonToXZ(-25.2795, -57.6162);
  const [espMidX, espMidZ] = latLonToXZ(-25.2876, -57.6095);
  const [palmaX, palmaZ] = latLonToXZ(-25.2836, -57.6320);

  const mapLabels = [
    {
      id: 'lm_panteon',
      label: 'Panteón de los Héroes',
      shortLabel: 'PANTEÓN',
      kind: 'landmark',
      x: panX,
      z: panZ,
      color: '#FF6B1A',
      priority: 1,
    },
    {
      id: 'lm_palacio',
      label: 'Palacio de López',
      shortLabel: 'PALACIO',
      kind: 'landmark',
      x: palX,
      z: palZ,
      color: '#FBBC05',
      priority: 2,
    },
    {
      id: 'lm_arai',
      label: 'Oficina de Arai · Google',
      shortLabel: 'OFICINA ARAI',
      kind: 'google_hq',
      x: araiX,
      z: araiZ,
      color: '#4285F4',
      priority: 3,
    },
    {
      id: 'wt_bahia',
      label: 'Bahía de Asunción',
      shortLabel: 'BAHÍA',
      kind: 'water',
      x: bahiaX,
      z: bahiaZ,
      color: '#7DD3FC',
      priority: 4,
    },
    {
      id: 'pk_bicentenario',
      label: 'Parque Bicentenario',
      shortLabel: 'BICENTENARIO',
      kind: 'park',
      x: bicX,
      z: bicZ,
      color: '#34A853',
      priority: 5,
    },
    {
      id: 'st_costanera',
      label: 'Av. Costanera',
      shortLabel: 'COSTANERA',
      kind: 'road',
      shield: 'COST',
      x: costMidX,
      z: costMidZ,
      angleRad: 0.04,
      color: '#38BDF8',
      priority: 6,
    },
    {
      id: 'st_artigas',
      label: 'Av. Artigas · Perú',
      shortLabel: 'ARTIGAS · PERÚ',
      kind: 'road',
      shield: 'PY01',
      x: artMidX,
      z: artMidZ,
      angleRad: 1.48,
      color: '#DCE6F4',
      priority: 7,
    },
    {
      id: 'st_espana',
      label: 'Av. España',
      shortLabel: 'AV. ESPAÑA',
      kind: 'road',
      shield: 'ESP',
      x: espMidX,
      z: espMidZ,
      angleRad: 0.14,
      color: '#DCE6F4',
      priority: 8,
    },
    {
      id: 'st_palma',
      label: 'Calle Palma',
      shortLabel: 'CALLE PALMA',
      kind: 'road',
      x: palmaX,
      z: palmaZ,
      angleRad: 0.34,
      color: '#DCE6F4',
      priority: 9,
    },
    {
      id: 'pk_uruguaya',
      label: 'Plaza Uruguaya',
      shortLabel: 'PLAZA URUGUAYA',
      kind: 'park',
      x: uruX,
      z: uruZ,
      color: '#6EE7B7',
      priority: 10,
    },
    {
      id: 'ds_catedral',
      label: 'LA CATEDRAL',
      shortLabel: 'LA CATEDRAL',
      kind: 'district',
      x: cabX + 80,
      z: cabZ + 120,
      priority: 11,
    },
    {
      id: 'ds_sanroque',
      label: 'LAS MERCEDES',
      shortLabel: 'LAS MERCEDES',
      kind: 'district',
      x: artMidX + 260,
      z: artMidZ + 220,
      priority: 12,
    },
  ];

  const toUv = (pts: number[][]) =>
    pts.map(([x, z]) => [
      (x - bounds.minX) / (bounds.maxX - bounds.minX),
      (z - bounds.minZ) / (bounds.maxZ - bounds.minZ),
    ]);

  const toUvLines = (lines: number[][][]) => lines.map((l) => toUv(l));

  return {
    meta: {
      city: 'Asunción',
      country: 'Paraguay',
      osmSource: osmMode,
      buildingCount: buildings.length,
      mapLabels,
      googleTower: {
        position: [araiX, 0, araiZ],
        rooftopBeacon: [beaconX, rooftopY, beaconZ],
        signCenter: [signX, 30.6, signZ],
        facingYaw,
      },
      asuncionLandmarks: {
        panteon: { x: panX, z: panZ, yaw: 0.34 },
        palacio: { x: palX, z: palZ, yaw: 0.32 },
        oficinaArai: { x: araiX, z: araiZ, yaw: facingYaw, rooftopY },
      },
      heroArchSlots: {
        yamanoteViaductBays,
        shopfrontBlocks: [],
      },
      waterPolygons,
    },
    route: {
      length: Number(totalLen.toFixed(2)),
      waypoints,
      grindRails,
      wallRuns,
      wallToRailTransfers,
      boostRings,
      pinGates,
      slidePortals,
      streetBarriers,
      hazards,
      streetSegments,
      scrambleDriftLoop: {
        center: driftCenter,
        semiAxes: [14.5, 11.5],
        angleRad: 0.34,
        cars: driftCars,
        points: driftPoints,
      },
      heroGoogleLaunch: {
        triggerS: launchStartS,
        igniteStartS: Math.max(0, totalLen - 260),
        igniteEndS: Math.max(0, totalLen - 25),
      },
      finalBeacon: {
        pos: [beaconX, rooftopY, beaconZ],
        yaw: facingYaw,
      },
      streetProps: {
        streetLamps,
        trafficGantries,
        roadSigns,
        pedestrianRails,
        bladeSigns,
        wallBillboards,
      },
    },
    streets: {
      ways: [...roads.arterial, ...roads.secondary].slice(0, 120).map((pts) => ({
        lanes: 2,
        width: 10,
        points: pts,
      })),
      crosswalks,
      scramblePolygon: [
        [panX - 24, panZ - 24],
        [panX + 28, panZ - 24],
        [panX + 28, panZ + 24],
        [panX - 24, panZ + 24],
      ],
    },
    overview: {
      bounds,
      parks,
      stations: [],
      buildings: buildings.map((b) => b.footprint),
      roads,
      waterPolygons,
      crosswalks,
      rails: {
        metro: [],
        inokashira: [],
        ginza: [],
        yamanote: roads.expressway,
      },
      labels: mapLabels,
    },
    minimap: {
      bounds: minimapBounds,
      roads: toUvLines([...roads.arterial, ...roads.secondary]),
      rails: toUvLines(roads.expressway),
      river: [],
      waterPolygons,
      landmarks: mapLabels,
    },
    buildings,
  };
}
