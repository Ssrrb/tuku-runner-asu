import * as THREE from 'three';
import { ASUNCION_LANDMARKS_GEO, latLonToXZ } from './asuncionGeo';
import { BacheSpec, CollectibleSpec, LomadaSpec } from './asuncionProps';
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
 * Generates the real Google Maps corridor from Panteón Nacional de los Héroes
 * -> Calle Palma / 25 de Mayo -> Plaza Uruguaya -> Av. Perú -> Av. España
 * -> Av. España y Av. Brasilia (ITAÚ España / Oficina de Arai · Google)
 * over OpenStreetMap road geometry (bundled OSM or live Overpass sync).
 */
export function buildAsuncionLevelJson(
  overpass: OverpassPayload,
  osmMode: OsmSourceMode = 'bundled',
): Record<string, any> {
  const controlGeo: [number, number][] = [
    [-25.28284, -57.63496], // Inicio: Frente al Panteón Nacional de los Héroes (Palma y Chile)
    [-25.28325, -57.63420], // Calle Palma
    [-25.28420, -57.63254], // Calle Palma / 25 de Mayo (Centro)
    [-25.28543, -57.63038], // 25 de Mayo frente a Plaza Uruguaya
    [-25.28635, -57.62875], // 25 de Mayo y Paraguarí
    [-25.28764, -57.62648], // 25 de Mayo y Av. Perú
    [-25.28592, -57.62531], // Av. Perú y Eligio Ayala
    [-25.28454, -57.62433], // Av. Perú y Av. España
    [-25.28492, -57.62263], // Av. España (tramo oeste)
    [-25.28542, -57.62032], // Av. España y Estados Unidos
    [-25.28580, -57.61856], // Av. España (Iglesia San José / UniNorte)
    [-25.28621, -57.61667], // Av. España y Gral. Santos
    [-25.28668, -57.61409], // Av. España (Las Mercedes)
    [-25.28714, -57.61168], // Av. España y Padre Cardozo
    [-25.28750, -57.60956], // Av. España y Kubitschek
    [-25.28796, -57.60671], // Av. España y Sacramento
    [-25.28832, -57.60448], // Av. España (Superseis / Templo)
    [-25.28829, -57.60260], // Recta final Av. España
    [-25.28828, -57.60224], // Esquina Av. España y Av. Brasilia (ITAÚ España / Oficina de Arai)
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

  const waypoints: RawWP[] = [];
  for (let i = 0; i < rawPts.length; i++) {
    const s = rawS[i];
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
      y: 0,
      z: Number(rawPts[i].z.toFixed(2)),
      tx: Number(tx.toFixed(4)),
      tz: Number(tz.toFixed(4)),
      width: 16.0,
      surface: 'street',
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
  const [cabX, cabZ] = latLonToXZ(
    ASUNCION_LANDMARKS_GEO.cabildo.lat,
    ASUNCION_LANDMARKS_GEO.cabildo.lon,
  );
  const [uruX, uruZ] = latLonToXZ(
    ASUNCION_LANDMARKS_GEO.plazaUruguaya.lat,
    ASUNCION_LANDMARKS_GEO.plazaUruguaya.lon,
  );
  const [sanJoseX, sanJoseZ] = latLonToXZ(
    ASUNCION_LANDMARKS_GEO.iglesiaSanJose.lat,
    ASUNCION_LANDMARKS_GEO.iglesiaSanJose.lon,
  );
  const [itauX, itauZ] = latLonToXZ(
    ASUNCION_LANDMARKS_GEO.itauEspana.lat,
    ASUNCION_LANDMARKS_GEO.itauEspana.lon,
  );
  const [araiX, araiZ] = latLonToXZ(
    ASUNCION_LANDMARKS_GEO.oficinaArai.lat,
    ASUNCION_LANDMARKS_GEO.oficinaArai.lon,
  );

  // Panteón portico (+Z local) faces SSE toward start plaza / Calle Palma
  const wFirst = waypoints[0];
  const panYaw = Number(Math.atan2(wFirst.x - panX, wFirst.z - panZ).toFixed(4));

  // Oficina Arai (+Z local front) faces West back along Av. España toward the incoming runner
  const wLast = waypoints[waypoints.length - 1];
  const facingYaw = Number(Math.atan2(-wLast.tx, -wLast.tz).toFixed(4));
  const rooftopY = 22.1;
  const beaconX = Number((araiX + 10.8 * Math.sin(facingYaw)).toFixed(2));
  const beaconZ = Number((araiZ + 10.8 * Math.cos(facingYaw)).toFixed(2));
  const signX = Number((araiX + 6.5 * Math.sin(facingYaw)).toFixed(2));
  const signZ = Number((araiZ + 6.5 * Math.cos(facingYaw)).toFixed(2));

  // Drift loop at Plaza de la Democracia / Panteón start plaza
  const startS = sampleAtS(waypoints, 52);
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

  const launchStartS = Math.round(totalLen - 115);
  const launchEndS = Math.round(totalLen - 14);
  const grindRails = [
    makeRail('rail_palma', 190, 380, -3.6, 1.35, 1.35, 'street_rail', false),
    makeRail('rail_uruguaya', 640, 860, 3.6, 1.45, 2.0, 'ramp_rail', false),
    makeRail('rail_peru', 1120, 1340, -3.6, 1.35, 1.35, 'street_rail', false),
    makeRail('rail_sanjose', 1780, 2040, 3.6, 1.35, 1.5, 'street_rail', false),
    makeRail('rail_lasmercedes', 2480, 2740, -3.6, 1.35, 1.35, 'street_rail', false),
    makeRail('rail_espana_este', 3060, 3360, 3.6, 1.35, 1.6, 'street_rail', false),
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
    makeWall('wall_uruguaya', 515, 635, 1, 'rail_uruguaya'),
    makeWall('wall_peru', 995, 1115, -1, 'rail_peru'),
    makeWall('wall_sanjose', 1655, 1775, 1, 'rail_sanjose'),
    makeWall('wall_lasmercedes', 2355, 2475, -1, 'rail_lasmercedes'),
    makeWall('wall_espana_este', 2935, 3055, 1, 'rail_espana_este'),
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
    makeTransfer('wall_uruguaya', 'rail_uruguaya', 635, 650, 1, 3.6),
    makeTransfer('wall_peru', 'rail_peru', 1115, 1130, -1, -3.6),
    makeTransfer('wall_sanjose', 'rail_sanjose', 1775, 1790, 1, 3.6),
    makeTransfer('wall_lasmercedes', 'rail_lasmercedes', 2475, 2490, -1, -3.6),
    makeTransfer('wall_espana_este', 'rail_espana_este', 3055, 3070, 1, 3.6),
  ];

  // Boost rings
  const ringConfigs: Array<[number, number, number, string, string]> = [
    [140, 0, 2.2, '#38BDF8', 'IMPULSO PALMA'],
    [450, -3.6, 2.2, '#FF4F00', 'PLAZA URUGUAYA'],
    [920, 3.6, 2.2, '#38BDF8', 'CRUCE AV. PERÚ'],
    [1430, 0, 2.2, '#FBBC05', 'GIRO AV. ESPAÑA'],
    [1920, -3.6, 2.2, '#38BDF8', 'IGLESIA SAN JOSÉ'],
    [2260, 3.6, 2.2, '#FF4F00', 'GRAL. SANTOS'],
    [2820, 0, 2.2, '#38BDF8', 'AV. KUBITSCHEK'],
    [3420, 0, 2.2, '#FBBC05', 'RECTA BRASILIA'],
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
    [280, 0, '#FF4F00', 'PORTAL HÉROES'],
    [760, 0, '#34A853', 'PORTAL URUGUAYA'],
    [1250, 0, '#FBBC05', 'PORTAL AV. PERÚ'],
    [1880, 0, '#38BDF8', 'PORTAL SAN JOSÉ'],
    [2600, 0, '#FF4F00', 'PORTAL LAS MERCEDES'],
    [3240, 0, '#4285F4', 'PORTAL AV. ESPAÑA'],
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
  const portalSpecs: number[] = [410, 955, 1520, 2150, 2860, 3490];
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
    [250, 0],
    [560, -3.6],
    [890, 0],
    [1210, 3.6],
    [1590, 0],
    [1980, -3.6],
    [2310, 0],
    [2690, 3.6],
    [3000, 0],
    [3320, -3.6],
    [3510, 0],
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

  // Authentic Asunción traffic lanes along the full ground corridor
  const hazards = [
    { type: 'taxi_lane', s: 120, endS: 1410, laneIndex: -1, vehicleType: 'TaxiAmarilloAsu' },
    { type: 'taxi_lane', s: 170, endS: 1410, laneIndex: 0, vehicleType: 'Colectivo12' },
    { type: 'taxi_lane', s: 220, endS: 1410, laneIndex: 1, vehicleType: 'MotocarroDelivery' },
    { type: 'taxi_lane', s: 1450, endS: launchStartS - 50, laneIndex: -1, vehicleType: 'Colectivo27' },
    { type: 'taxi_lane', s: 1490, endS: launchStartS - 50, laneIndex: 0, vehicleType: 'TaxiAmarilloAsu' },
    { type: 'taxi_lane', s: 1530, endS: launchStartS - 50, laneIndex: 1, vehicleType: 'Colectivo30' },
  ];

  // Lomadas (launch speed-bumps) placed along ground street stretches
  const lomadaSpots: Array<[number, number]> = [
    [215, 0],
    [490, 3.6],
    [710, -3.6],
    [1045, 0],
    [1310, 3.6],
    [1560, 0],
    [1830, -3.6],
    [2090, 0],
    [2410, 3.6],
    [2670, 0],
    [2910, -3.6],
    [3180, 0],
    [3450, 3.6],
  ];
  const lomadas: LomadaSpec[] = lomadaSpots.map(([ls, lat], idx) => {
    const sp = sampleAtS(waypoints, ls);
    return {
      id: `lomada_${idx}`,
      s: ls,
      lateral: lat,
      x: Number((sp.x + sp.rx * lat).toFixed(2)),
      y: Number(sp.y.toFixed(2)),
      z: Number((sp.z + sp.rz * lat).toFixed(2)),
      yaw: Number(sp.yaw.toFixed(3)),
      width: 3.1,
    };
  });

  // Baches (glistening street puddles) on alternating lanes
  const bacheSpots: Array<[number, number]> = [
    [180, -3.6],
    [340, 3.6],
    [600, 0],
    [830, 3.6],
    [1160, -3.6],
    [1400, 3.6],
    [1625, 0],
    [1950, -3.6],
    [2210, 3.6],
    [2530, -3.6],
    [2790, 0],
    [3100, 3.6],
    [3380, -3.6],
  ];
  const baches: BacheSpec[] = bacheSpots.map(([bs, lat], idx) => {
    const sp = sampleAtS(waypoints, bs);
    return {
      id: `bache_${idx}`,
      s: bs,
      lateral: lat,
      x: Number((sp.x + sp.rx * lat).toFixed(2)),
      y: Number(sp.y.toFixed(2)),
      z: Number((sp.z + sp.rz * lat).toFixed(2)),
      radius: 1.45,
    };
  });

  // Collectibles: Chipas Doradas, Guampas de Tereré, and Escudos Ñandutí
  const collectibles: CollectibleSpec[] = [];
  let cId = 0;

  // Arcs of 5 chipas over each lomada
  for (const l of lomadas) {
    for (let k = -2; k <= 2; k++) {
      const cs = l.s + 2.5 + (k + 2) * 3.8;
      const sp = sampleAtS(waypoints, cs);
      const arcH = 1.2 + Math.sin(((k + 2) / 4) * Math.PI) * 2.2;
      collectibles.push({
        id: `chipa_${cId++}`,
        kind: 'chipa',
        s: cs,
        lateral: l.lateral,
        x: Number((sp.x + sp.rx * l.lateral).toFixed(2)),
        y: Number((sp.y + arcH).toFixed(2)),
        z: Number((sp.z + sp.rz * l.lateral).toFixed(2)),
      });
    }
  }

  // Lane streams of chipas along Centro, Plaza Uruguaya, Av. Perú & Av. España
  const streamSpots: Array<[number, number, number]> = [
    [110, 0, 4],
    [540, -3.6, 5],
    [1080, 0, 5],
    [1690, 3.6, 5],
    [2180, 0, 5],
    [2750, -3.6, 5],
    [3280, 0, 5],
  ];
  for (const [ss, lat, count] of streamSpots) {
    for (let k = 0; k < count; k++) {
      const cs = ss + k * 7.5;
      const sp = sampleAtS(waypoints, cs);
      collectibles.push({
        id: `chipa_${cId++}`,
        kind: 'chipa',
        s: cs,
        lateral: lat,
        x: Number((sp.x + sp.rx * lat).toFixed(2)),
        y: Number((sp.y + 0.95).toFixed(2)),
        z: Number((sp.z + sp.rz * lat).toFixed(2)),
      });
    }
  }

  // Guampas de Tereré every ~320m to charge Tereré Turbo
  const terereSpots: Array<[number, number]> = [
    [265, -3.6],
    [580, 0],
    [910, 3.6],
    [1280, 0],
    [1610, -3.6],
    [1960, 0],
    [2320, 3.6],
    [2640, 0],
    [2980, -3.6],
    [3350, 3.6],
  ];
  for (const [ts, lat] of terereSpots) {
    const sp = sampleAtS(waypoints, ts);
    collectibles.push({
      id: `terere_${cId++}`,
      kind: 'terere',
      s: ts,
      lateral: lat,
      x: Number((sp.x + sp.rx * lat).toFixed(2)),
      y: Number((sp.y + 1.05).toFixed(2)),
      z: Number((sp.z + sp.rz * lat).toFixed(2)),
    });
  }

  // Escudos Ñandutí (crash protection shields) at 5 checkpoints
  const escudoSpots: Array<[number, number]> = [
    [430, 0],
    [1010, 3.6],
    [1720, -3.6],
    [2440, 0],
    [3140, -3.6],
  ];
  for (const [es, lat] of escudoSpots) {
    const sp = sampleAtS(waypoints, es);
    collectibles.push({
      id: `escudo_${cId++}`,
      kind: 'escudo',
      s: es,
      lateral: lat,
      x: Number((sp.x + sp.rx * lat).toFixed(2)),
      y: Number((sp.y + 1.15).toFixed(2)),
      z: Number((sp.z + sp.rz * lat).toFixed(2)),
    });
  }

  // Street segments for StreetPill & Minimap header
  const streetSegments = [
    {
      sStart: 0,
      sEnd: 430,
      ja: 'Panteón de los Héroes',
      en: 'Palma y Chile',
      shortEn: 'CALLE PALMA',
      shield: 'CENTRO',
      isRail: false,
    },
    {
      sStart: 430,
      sEnd: 1030,
      ja: 'Plaza Uruguaya',
      en: 'Calle 25 de Mayo',
      shortEn: '25 DE MAYO',
      shield: 'PY02',
      isRail: false,
    },
    {
      sStart: 1030,
      sEnd: 1435,
      ja: 'Av. Perú',
      en: 'Camino a Av. España',
      shortEn: 'AV. PERÚ',
      shield: 'PY01',
      isRail: false,
    },
    {
      sStart: 1435,
      sEnd: 2340,
      ja: 'Av. España',
      en: 'San José · Gral. Santos',
      shortEn: 'AV. ESPAÑA',
      shield: 'ESP',
      isRail: false,
    },
    {
      sStart: 2340,
      sEnd: totalLen - 250,
      ja: 'Av. España',
      en: 'Las Mercedes · Brasilia',
      shortEn: 'AV. ESPAÑA',
      shield: 'ESP',
      isRail: false,
    },
    {
      sStart: totalLen - 250,
      sEnd: totalLen + 20,
      ja: 'Oficina de Arai · Google',
      en: 'ITAÚ · Av. España y Brasilia',
      shortEn: 'OFICINA ARAI',
      shield: 'ARAI',
      isRail: false,
    },
  ];

  // Crosswalks at key intersections
  const crosswalkS = [60, 350, 620, 1020, 1425, 1930, 2270, 2840, 3440];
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
      const off = 9.4 * side;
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

  const trafficGantries: any[] = [280, 990, 1445, 2260, 3120].map((gs) => {
    const sp = sampleAtS(waypoints, gs);
    return {
      pos: [Number(sp.x.toFixed(2)), Number(sp.y.toFixed(2)), Number(sp.z.toFixed(2))],
      yaw: Number(sp.yaw.toFixed(3)),
    };
  });

  const roadSigns: any[] = [
    {
      s: 130,
      mainJa: '25 DE MAYO',
      mainEn: 'PLAZA URUGUAYA · AV. PERÚ',
      routeShield: 'PY02',
      subDirections: ['↑ Plaza Uruguaya', '→ Av. España [ESP]'],
      lateral: 10.2,
    },
    {
      s: 990,
      mainJa: 'AV. PERÚ',
      mainEn: 'CONEXIÓN AV. ESPAÑA',
      routeShield: 'PY01',
      subDirections: ['↑ Av. España [ESP]', '→ Las Mercedes'],
      lateral: -10.2,
    },
    {
      s: 1470,
      mainJa: 'AV. ESPAÑA',
      mainEn: 'SAN JOSÉ · GRAL. SANTOS',
      routeShield: 'ESP',
      subDirections: ['↑ Av. Brasilia [ARAI]', '← Centro Histórico'],
      lateral: 10.2,
    },
    {
      s: 3160,
      mainJa: 'AV. ESPAÑA Y BRASILIA',
      mainEn: 'ITAÚ · OFICINA ARAI',
      routeShield: 'ARAI',
      subDirections: ['↑ ITAÚ España', '→ Meta Arai · Google'],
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
    '25 DE MAYO',
    'URUGUAYA',
    'AV. PERÚ',
    'SAN JOSÉ',
    'AV. ESPAÑA',
    'ITAÚ ESPAÑA',
    'ARAI · GOOGLE',
  ];
  const bladeSigns: any[] = [];
  for (let i = 0; i < 16; i++) {
    const bs = 160 + i * 215;
    if (bs > totalLen - 140) break;
    const sp = sampleAtS(waypoints, bs);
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
    { id: 'bill_asu_0', s: 320, text: 'CALLE PALMA', side: -1, tall: false },
    { id: 'bill_asu_1', s: 730, text: 'PLAZA URUGUAYA', side: 1, tall: true },
    { id: 'bill_asu_2', s: 1240, text: 'AV. PERÚ', side: -1, tall: false },
    { id: 'bill_asu_3', s: 2290, text: 'AV. ESPAÑA', side: 1, tall: true },
    { id: 'bill_asu_4', s: Math.round(totalLen - 320), text: 'ARAI · GOOGLE', side: -1, tall: false },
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

  // Real OpenStreetMap water + Bahía de Asunción (horizon backdrop)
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

  // 100% Real OSM roads, parks & buildings (zero rail lines)
  const roads = {
    arterial: overpass.roads.arterial,
    secondary: overpass.roads.secondary,
    local: overpass.roads.local,
    pedestrian: overpass.roads.pedestrian,
    expressway: [],
  };

  const parks = overpass.parks;

  // Filter real OSM building footprints so none collide with the playable track or hero landmarks
  const isClearForBuilding = (cx: number, cz: number, radiusPad: number): boolean => {
    if (minDistToPolyline(cx, cz, waypoints) < 16.5 + radiusPad) return false;
    if (Math.hypot(cx - panX, cz - panZ) < 22 + radiusPad) return false;
    if (Math.hypot(cx - palX, cz - palZ) < 38 + radiusPad) return false;
    if (Math.hypot(cx - cabX, cz - cabZ) < 24 + radiusPad) return false;
    if (Math.hypot(cx - uruX, cz - uruZ) < 18 + radiusPad) return false;
    if (Math.hypot(cx - sanJoseX, cz - sanJoseZ) < 20 + radiusPad) return false;
    if (Math.hypot(cx - itauX, cz - itauZ) < 18 + radiusPad) return false;
    if (Math.hypot(cx - araiX, cz - araiZ) < 38 + radiusPad) return false;
    if (Math.hypot(cx - driftCenter[0], cz - driftCenter[2]) < 24 + radiusPad) return false;
    return true;
  };

  const buildings = overpass.buildings.filter((b) => {
    const rad = Math.max(8, Math.sqrt(b.area) * 0.52);
    return isClearForBuilding(b.center[0], b.center[1], rad);
  });

  // Bounds enclosing Panteón de los Héroes through Av. España & Brasilia + downtown backdrop
  const bounds = {
    minX: -2280,
    maxX: 2280,
    minZ: -1450,
    maxZ: 1450,
  };

  const minimapBounds = { ...bounds };

  const [catX, catZ] = latLonToXZ(
    ASUNCION_LANDMARKS_GEO.catedral.lat,
    ASUNCION_LANDMARKS_GEO.catedral.lon,
  );
  const [gsX, gsZ] = latLonToXZ(
    ASUNCION_LANDMARKS_GEO.edificioItaipu.lat,
    ASUNCION_LANDMARKS_GEO.edificioItaipu.lon,
  );
  const [bahiaX, bahiaZ] = latLonToXZ(-25.2718, -57.6260);
  const [palmaMidX, palmaMidZ] = latLonToXZ(-25.2842, -57.6325);
  const [peruMidX, peruMidZ] = latLonToXZ(-25.2859, -57.6253);
  const [espMidX, espMidZ] = latLonToXZ(-25.2869, -57.6125);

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
      id: 'lm_arai',
      label: 'Oficina de Arai · Google',
      shortLabel: 'OFICINA ARAI',
      kind: 'google_hq',
      x: araiX,
      z: araiZ,
      color: '#4285F4',
      priority: 2,
    },
    {
      id: 'lm_itau_espana',
      label: 'ITAÚ España · Brasilia',
      shortLabel: 'ITAÚ ESPAÑA',
      kind: 'landmark',
      x: itauX,
      z: itauZ,
      color: '#EC7000',
      priority: 3,
    },
    {
      id: 'pk_uruguaya',
      label: 'Plaza Uruguaya',
      shortLabel: 'PLAZA URUGUAYA',
      kind: 'park',
      x: uruX,
      z: uruZ,
      color: '#6EE7B7',
      priority: 4,
    },
    {
      id: 'st_espana',
      label: 'Av. España',
      shortLabel: 'AV. ESPAÑA',
      kind: 'road',
      shield: 'ESP',
      x: espMidX,
      z: espMidZ,
      angleRad: 0.19,
      color: '#DCE6F4',
      priority: 5,
    },
    {
      id: 'st_peru',
      label: 'Av. Perú',
      shortLabel: 'AV. PERÚ',
      kind: 'road',
      shield: 'PY01',
      x: peruMidX,
      z: peruMidZ,
      angleRad: -1.0,
      color: '#DCE6F4',
      priority: 6,
    },
    {
      id: 'st_palma',
      label: 'Palma · 25 de Mayo',
      shortLabel: '25 DE MAYO',
      kind: 'road',
      x: palmaMidX,
      z: palmaMidZ,
      angleRad: 0.56,
      color: '#DCE6F4',
      priority: 7,
    },
    {
      id: 'lm_sanjose',
      label: 'Iglesia San José',
      shortLabel: 'SAN JOSÉ',
      kind: 'landmark',
      x: sanJoseX,
      z: sanJoseZ,
      color: '#FBBC05',
      priority: 8,
    },
    {
      id: 'lm_palacio',
      label: 'Palacio de López',
      shortLabel: 'PALACIO',
      kind: 'landmark',
      x: palX,
      z: palZ,
      color: '#FBBC05',
      priority: 9,
    },
    {
      id: 'wt_bahia',
      label: 'Bahía de Asunción',
      shortLabel: 'BAHÍA',
      kind: 'water',
      x: bahiaX,
      z: bahiaZ,
      color: '#7DD3FC',
      priority: 10,
    },
    {
      id: 'lm_cabildo',
      label: 'El Cabildo',
      shortLabel: 'EL CABILDO',
      kind: 'landmark',
      x: cabX,
      z: cabZ,
      color: '#F59E0B',
      priority: 11,
    },
    {
      id: 'ds_catedral',
      label: 'LA CATEDRAL',
      shortLabel: 'LA CATEDRAL',
      kind: 'district',
      x: catX + 60,
      z: catZ + 60,
      priority: 12,
    },
    {
      id: 'ds_lasmercedes',
      label: 'LAS MERCEDES',
      shortLabel: 'LAS MERCEDES',
      kind: 'district',
      x: gsX + 360,
      z: gsZ + 120,
      priority: 13,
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
        panteon: { x: panX, z: panZ, yaw: panYaw },
        palacio: { x: palX, z: palZ, yaw: 0.32 },
        cabildo: { x: cabX, z: cabZ, yaw: 0.34 },
        plazaUruguaya: { x: uruX, z: uruZ, yaw: 0.56 },
        iglesiaSanJose: { x: sanJoseX, z: sanJoseZ, yaw: -2.95 },
        itauEspana: { x: itauX, z: itauZ, yaw: -3.02 },
        oficinaArai: { x: araiX, z: araiZ, yaw: facingYaw, rooftopY },
      },
      heroArchSlots: {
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
      lomadas,
      baches,
      collectibles,
      streetSegments,
      scrambleDriftLoop: {
        center: driftCenter,
        semiAxes: [14.5, 11.5],
        angleRad: 0.56,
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
        [wFirst.x - 24, wFirst.z - 24],
        [wFirst.x + 28, wFirst.z - 24],
        [wFirst.x + 28, wFirst.z + 24],
        [wFirst.x - 24, wFirst.z + 24],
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
        yamanote: [],
      },
      labels: mapLabels,
    },
    minimap: {
      bounds: minimapBounds,
      roads: toUvLines([...roads.arterial, ...roads.secondary]),
      rails: [],
      river: [],
      waterPolygons,
      landmarks: mapLabels,
    },
    buildings,
  };
}
