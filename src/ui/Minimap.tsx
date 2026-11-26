import { useEffect, useRef } from 'react';
import { AppPhase, GameState, streetHeaderLabel } from '../game/gameState';
import { ShibuyaLevel, XZ } from '../game/levelData';
import { MlitShield } from './StreetPill';
import { GlassDock, Ui } from './UiTokens';

interface MinimapLabel {
  id: string;
  text: string;
  kind: string;
  x: number;
  z: number;
  color: string;
}

interface MinimapData {
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  roads: XZ[][];
  rails: XZ[][];
  river: XZ[][];
  waterPolygons: XZ[][];
  buildings: XZ[][];
  googleHero: XZ[] | null;
  parks: XZ[][];
  route: XZ[];
  routeS: number[];
  length: number;
  start: XZ;
  finalBeacon: XZ;
  googleTower: XZ;
  startHeading: number;
  finalBeaconYaw: number;
  pinGates: [number, XZ][];
  labels: MinimapLabel[];
}

const minimapCache = new WeakMap<ShibuyaLevel, MinimapData>();

function getMinimapData(level: ShibuyaLevel): MinimapData {
  const existing = minimapCache.get(level);
  if (existing) return existing;

  const b = level.minimap.bounds as Record<string, any>;
  const minX = Number(b.minX);
  const maxX = Number(b.maxX);
  const minZ = Number(b.minZ);
  const maxZ = Number(b.maxZ);

  const uv = (l: any[]): XZ[] =>
    l.map((p) => ({
      x: minX + Number(p[0]) * (maxX - minX),
      z: minZ + Number(p[1]) * (maxZ - minZ),
    }));

  const uvLines = (list: any): XZ[][] => {
    if (!Array.isArray(list) || list.length === 0) return [];
    if (Array.isArray(list[0]) && typeof list[0][0] === 'number') return [uv(list)];
    return list.map((l: any[]) => uv(l));
  };

  const roads = uvLines(level.minimap.roads);
  const rails = uvLines(level.minimap.rails);
  let river = uvLines(level.minimap.river);
  if (river.length === 0 && (level.meta.shibuyaRiver as any)?.points) {
    river = [ShibuyaLevel.pts((level.meta.shibuyaRiver as any).points)];
  }
  const rawWaters =
    (level.minimap.waterPolygons as any[] | undefined) ??
    (level.overview.waterPolygons as any[] | undefined) ??
    [];
  const waterPolygons: XZ[][] = rawWaters
    .map((w) => ShibuyaLevel.pts(Array.isArray(w) ? w : w?.points))
    .filter((pts) => pts.length >= 3);

  const buildings: XZ[][] = [];
  let googleHero: XZ[] | null = null;
  for (const bd of level.buildings) {
    const fp = bd.footprint;
    if (!Array.isArray(fp) || fp.length < 3) continue;
    if (bd.isGoogleHero === true) googleHero = ShibuyaLevel.pts(fp);
    else buildings.push(ShibuyaLevel.pts(fp));
  }

  const parks: XZ[][] = ((level.overview.parks as any[]) ?? []).map((p) =>
    ShibuyaLevel.pts(p.points),
  );

  const route: XZ[] = level.waypoints.map((w) => ({ x: w.x, z: w.z }));
  const routeS: number[] = level.waypoints.map((w) => w.s);
  const length = level.routeLength;
  const first = level.waypoints[0];
  const start: XZ = { x: first.x, z: first.z };
  const startHeading = Math.atan2(first.tx, first.tz);
  const fb = level.route.finalBeacon as Record<string, any>;
  const fbPos = fb.pos as number[];
  const finalBeacon: XZ = { x: Number(fbPos[0]), z: Number(fbPos[2]) };
  const finalBeaconYaw = Number(fb.yaw ?? -1.925);
  const gtPos = (level.meta.googleTower as any).position as number[];
  const googleTower: XZ = { x: Number(gtPos[0]), z: Number(gtPos[2]) };

  const pinGates: [number, XZ][] = ((level.route.pinGates as any[]) ?? []).map((g) => {
    const p = g.pos as number[];
    return [Number(g.s), { x: Number(p[0]), z: Number(p[2]) }];
  });

  const priority: Record<string, number> = {
    lm_mercado4: 0,
    lm_panteon: 1,
    lm_palacio: 2,
    pk_bicentenario: 3,
    st_costanera: 4,
    wt_bahia: 5,
    st_peru: 6,
    st_pettirossi: 7,
    st_palma: 8,
    pk_uruguaya: 9,
  };

  const src =
    (level.meta.mapLabels as any[] | undefined) ??
    (level.minimap.landmarks as any[]);
  const labels: MinimapLabel[] = [];
  for (const e of src) {
    const id = String(e.id ?? e.shortLabel ?? e.label);
    if (!(id in priority)) continue;
    const isGoal = id === 'lm_mercado4';
    labels.push({
      id,
      text: isGoal ? 'MERCADO 4' : String(e.shortLabel ?? e.label).toUpperCase(),
      kind: String(e.kind ?? 'landmark'),
      x: Number(e.x),
      z: Number(e.z),
      color: String(e.color ?? '#8AB4F8'),
    });
  }
  labels.sort((a, b) => priority[a.id] - priority[b.id]);

  const built: MinimapData = {
    bounds: { minX, maxX, minZ, maxZ },
    roads,
    rails,
    river,
    waterPolygons,
    buildings,
    googleHero,
    parks,
    route,
    routeS,
    length,
    start,
    finalBeacon,
    googleTower,
    startHeading,
    finalBeaconYaw,
    pinGates,
    labels,
  };
  minimapCache.set(level, built);
  return built;
}

function segRect(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  l: number,
  t: number,
  r: number,
  b: number,
): boolean {
  const inside = (x: number, y: number) => x >= l && x <= r && y >= t && y <= b;
  if (inside(ax, ay) || inside(bx, by)) return true;
  const inter = (
    px: number,
    py: number,
    qx: number,
    qy: number,
    cx: number,
    cy: number,
    dx: number,
    dy: number,
  ) => {
    const cross = (ox: number, oy: number, ux: number, uy: number, vx: number, vy: number) =>
      (ux - ox) * (vy - oy) - (uy - oy) * (vx - ox);
    const d1 = cross(cx, cy, dx, dy, px, py);
    const d2 = cross(cx, cy, dx, dy, qx, qy);
    const d3 = cross(px, py, qx, qy, cx, cy);
    const d4 = cross(px, py, qx, qy, dx, dy);
    return d1 * d2 < 0 && d3 * d4 < 0;
  };
  return (
    inter(ax, ay, bx, by, l, t, r, t) ||
    inter(ax, ay, bx, by, r, t, r, b) ||
    inter(ax, ay, bx, by, r, b, l, b) ||
    inter(ax, ay, bx, by, l, b, l, t)
  );
}

const W = 244;
const H = 136;

export function MinimapPill({
  state,
  level,
  compact = false,
}: {
  state: GameState;
  level: ShibuyaLevel;
  compact?: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const camRef = useRef<{ cx: number | null; cz: number | null; lastPhase: AppPhase | null; skyDropStart: number }>({
    cx: null,
    cz: null,
    lastPhase: null,
    skyDropStart: 0,
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pw = Math.round(W * dpr);
    const ph = Math.round(H * dpr);
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const data = getMinimapData(level);
    const cam = camRef.current;
    if (state.phase !== cam.lastPhase) {
      if (state.phase === AppPhase.skyDrop) cam.skyDropStart = state.elapsed;
      cam.lastPhase = state.phase;
    }

    const finale = state.phase === AppPhase.finale;
    const skyDrop = state.phase === AppPhase.skyDrop;
    const sweepT = skyDrop ? Math.max(0, Math.min(1, (state.elapsed - cam.skyDropStart) / 1.4)) : 1;
    const eased = 1 - Math.pow(1 - sweepT, 3);

    const beacon = data.finalBeacon;
    const heroNearBeacon = Math.hypot(state.heroX - beacon.x, state.heroZ - beacon.z) <= 65;
    const heroShown = !finale || heroNearBeacon;
    const hx = heroShown ? state.heroX : finale ? beacon.x : data.start.x;
    const hz = heroShown ? state.heroZ : finale ? beacon.z : data.start.z;
    const heading = heroShown ? state.heroHeading : finale ? data.finalBeaconYaw : data.startHeading;
    const zoom = finale ? 0.16 : skyDrop ? 0.20 + 0.08 * eased : 0.27;
    const { minX, maxX, minZ, maxZ } = data.bounds;

    let tx: number;
    let tz: number;
    if (finale) {
      tx = beacon.x;
      tz = beacon.z;
    } else {
      tx = Math.max(minX + 160, Math.min(maxX - 160, hx + Math.sin(heading) * 38));
      tz = Math.max(minZ + 120, Math.min(maxZ - 120, hz + Math.cos(heading) * 38));
    }

    if (cam.cx == null || cam.cz == null || Math.hypot(tx - cam.cx, tz - cam.cz) > 120) {
      cam.cx = tx;
      cam.cz = tz;
    } else {
      cam.cx += (tx - cam.cx) * 0.16;
      cam.cz += (tz - cam.cz) * 0.16;
    }

    const cx = cam.cx;
    const cz = cam.cz;
    const tX = (x: number) => W * 0.5 + (x - cx) * zoom;
    const tZ = (z: number) => H * 0.5 + (z - cz) * zoom;

    const traceLines = (lines: XZ[][], close = false) => {
      ctx.beginPath();
      for (const l of lines) {
        if (l.length < 2) continue;
        ctx.moveTo(tX(l[0].x), tZ(l[0].z));
        for (let i = 1; i < l.length; i++) {
          ctx.lineTo(tX(l[i].x), tZ(l[i].z));
        }
        if (close) ctx.closePath();
      }
    };

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.fillStyle = Ui.surfaceMaps;
    ctx.fillRect(0, 0, W, H);

    // Water Polygons (Bahía de Asunción)
    if (data.waterPolygons.length > 0) {
      traceLines(data.waterPolygons, true);
      ctx.fillStyle = '#152F54';
      ctx.fill();
      ctx.strokeStyle = '#294D7A';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }

    // Grid
    ctx.strokeStyle = 'rgba(138, 180, 248, 0.045)';
    ctx.lineWidth = 0.75;
    ctx.lineCap = 'butt';
    ctx.beginPath();
    const gXStart = Math.floor(minX / 100) * 100;
    for (let e = gXStart; e <= maxX; e += 100) {
      const n = tX(e);
      if (n >= -2 && n <= W + 2) {
        ctx.moveTo(n, 0);
        ctx.lineTo(n, H);
      }
    }
    const gZStart = Math.floor(minZ / 100) * 100;
    for (let e = gZStart; e <= maxZ; e += 100) {
      const n = tZ(e);
      if (n >= -2 && n <= H + 2) {
        ctx.moveTo(0, n);
        ctx.lineTo(W, n);
      }
    }
    ctx.stroke();

    // Parks
    traceLines(data.parks, true);
    ctx.fillStyle = '#1B342A';
    ctx.fill();

    // River fallback
    if (data.river.length > 0) {
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      traceLines(data.river);
      ctx.strokeStyle = '#294D7A';
      ctx.lineWidth = 6;
      ctx.stroke();
      ctx.strokeStyle = '#1D3A5F';
      ctx.lineWidth = 4.4;
      ctx.stroke();
    }
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Buildings
    traceLines(data.buildings, true);
    ctx.fillStyle = '#283345';
    ctx.fill();
    ctx.strokeStyle = 'rgba(100, 122, 152, 0.24)';
    ctx.lineWidth = 0.65;
    ctx.stroke();

    if (data.googleHero) {
      traceLines([data.googleHero], true);
      ctx.fillStyle = 'rgba(66, 133, 244, 0.30)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(138, 180, 248, 0.72)';
      ctx.lineWidth = 1.05;
      ctx.stroke();
    }

    // Roads
    traceLines(data.roads);
    ctx.strokeStyle = '#151B25';
    ctx.lineWidth = 2.3;
    ctx.stroke();
    ctx.strokeStyle = '#3A475C';
    ctx.lineWidth = 1.3;
    ctx.stroke();

    // Rails
    ctx.save();
    ctx.lineCap = 'butt';
    traceLines(data.rails);
    ctx.strokeStyle = 'rgba(52, 168, 83, 0.28)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = 'rgba(52, 168, 83, 0.72)';
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.restore();

    // Route: travelled (orange) + remaining (blue)
    const pts = data.route;
    const n = pts.length;
    const activeRouteS = finale ? data.length : state.routeS;
    let k = 0;
    if (n >= 2) {
      const s = Math.max(0, Math.min(data.length, activeRouteS));
      let i = 0;
      while (i < n - 2 && data.routeS[i + 1] <= s) i++;
      const seg = Math.max(1e-6, data.routeS[i + 1] - data.routeS[i]);
      k = finale ? n - 1 : i + Math.max(0, Math.min(1, (s - data.routeS[i]) / seg));
    }
    const a = Math.min(n - 1, Math.max(0, Math.floor(k)));
    const j = k - a;
    let mx = pts[a].x;
    let mz = pts[a].z;
    if (a < n - 1 && j > 0) {
      mx += (pts[a + 1].x - mx) * j;
      mz += (pts[a + 1].z - mz) * j;
    }

    if (!finale && a < n - 1) {
      ctx.beginPath();
      ctx.moveTo(tX(mx), tZ(mz));
      for (let e = a + 1; e < n; e++) ctx.lineTo(tX(pts[e].x), tZ(pts[e].z));
      ctx.strokeStyle = 'rgba(66, 133, 244, 0.28)';
      ctx.lineWidth = 5.2;
      ctx.stroke();
      ctx.strokeStyle = '#4285F4';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(138, 180, 248, 0.85)';
      ctx.lineWidth = 0.85;
      ctx.stroke();
    }

    if (k > 0.02 || finale) {
      ctx.beginPath();
      ctx.moveTo(tX(pts[0].x), tZ(pts[0].z));
      for (let e = 1; e <= a; e++) ctx.lineTo(tX(pts[e].x), tZ(pts[e].z));
      if (!finale && a < n - 1) ctx.lineTo(tX(mx), tZ(mz));
      ctx.strokeStyle = 'rgba(255, 79, 0, 0.34)';
      ctx.lineWidth = 5.8;
      ctx.stroke();
      ctx.strokeStyle = '#FF4F00';
      ctx.lineWidth = 2.6;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 198, 166, 0.88)';
      ctx.lineWidth = 0.9;
      ctx.stroke();
    }

    // Pin gates
    const travelled = finale ? data.length : activeRouteS;
    for (const [gs, gp] of data.pinGates) {
      const x = tX(gp.x);
      const y = tZ(gp.z);
      if (x < -6 || x > 250 || y < -6 || y > 142) continue;
      const lit = finale || travelled >= gs;
      ctx.fillStyle = lit ? '#FF4F00' : '#8AB4F8';
      ctx.beginPath();
      ctx.arc(x, y, lit ? 2.3 : 1.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Google tower 4-colour ring
    const ee = tX(data.googleTower.x);
    const te = tZ(data.googleTower.z);
    if (ee >= -12 && ee <= 256 && te >= -12 && te <= 148) {
      const cols = [Ui.gBlue, Ui.gRed, Ui.gYellow, Ui.gGreen];
      ctx.lineCap = 'butt';
      ctx.lineWidth = 1.9;
      for (let i = 0; i < 4; i++) {
        ctx.strokeStyle = cols[i];
        ctx.beginPath();
        ctx.arc(ee, te, 5.2, i * Math.PI * 0.5, (i + 1) * Math.PI * 0.5);
        ctx.stroke();
      }
      ctx.fillStyle = finale ? '#FFF3EC' : '#E2E8F0';
      ctx.beginPath();
      ctx.arc(ee, te, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Labels (max 3)
    const ne = tX(hx);
    const re = tZ(hz);
    const placed: [number, number, number, number][] = [
      [ne - 12, re - 12, ne + 12, re + 12],
      [ee - 10, te - 10, ee + 10, te + 10],
      [126, 109, W, H],
    ];

    const routeCrosses = (l: number, t: number, r: number, b: number) => {
      for (let i = 1; i < pts.length; i++) {
        if (
          segRect(
            tX(pts[i - 1].x),
            tZ(pts[i - 1].z),
            tX(pts[i].x),
            tZ(pts[i].z),
            l,
            t,
            r,
            b,
          )
        ) {
          return true;
        }
      }
      return false;
    };

    ctx.font = '600 10.5px "Inter", "NotoSansJP", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    let drawn = 0;
    for (const l of data.labels) {
      if (drawn >= 3) break;
      const c = tX(l.x);
      const y = tZ(l.z);
      if (c < -4 || c > 248 || y < -4 || y > 140) continue;
      const isGoal = l.id === 'lm_mercado4';
      if (isGoal && c >= 126 && y >= 109) continue;

      const tw = ctx.measureText(l.text).width;
      const d = (tw + 8) * 0.5;
      let cand: [number, number][];
      if (l.id === 'lm_panteon') {
        const e = Math.ceil(d + 10);
        cand = [[-e, 0], [-e, 12], [-e, -12], [0, 22], [0, -22], [e, 10], [0, 26]];
      } else if (isGoal) {
        const e = Math.ceil(d + 15);
        cand = [[e, -4], [e, -13], [e, 4], [-e, -6], [-e, -14], [0, -21]];
      } else if (l.id === 'pk_bicentenario') {
        const e = Math.ceil(d + 10);
        cand = [[0, 0], [e, 0], [0, -14], [0, 14], [-e, 0]];
      } else {
        const e = Math.ceil(d + 9);
        cand = [[0, 0], [0, -14], [0, 14], [e, 0], [-e, 0], [e, -12], [-e, -12], [e, 12], [-e, 12]];
      }

      let hit: [number, number, number, number] | null = null;
      let ax = 0;
      let ay = 0;
      for (const o of cand) {
        const px = c + o[0];
        const py = y + o[1];
        const rLeft = px - d;
        const rTop = py - 6.5;
        const rRight = px + d;
        const rBottom = py + 6.5;
        if (rLeft < 6 || rRight > 238 || rTop < 6 || rBottom > 130) continue;
        const il = rLeft - 4;
        const it = rTop - 4;
        const ir = rRight + 4;
        const ib = rBottom + 4;
        if (placed.some((p) => !(ir <= p[0] || il >= p[2] || ib <= p[1] || it >= p[3]))) continue;
        if (routeCrosses(rLeft - 5, rTop - 5, rRight + 5, rBottom + 5)) continue;
        hit = [rLeft, rTop, rRight, rBottom];
        ax = px;
        ay = py;
        break;
      }
      if (!hit) continue;
      placed.push(hit);
      drawn++;

      const fillCol = isGoal
        ? '#E8F0FE'
        : l.kind === 'water'
          ? '#7DD3FC'
          : l.id === 'lm_panteon'
            ? '#FF6B2B'
            : l.color;

      ctx.strokeStyle = 'rgba(17, 23, 34, 0.92)';
      ctx.lineWidth = 3.2;
      ctx.lineJoin = 'round';
      ctx.strokeText(l.text, ax, ay);
      ctx.fillStyle = fillCol;
      ctx.fillText(l.text, ax, ay);
    }

    // Hero marker
    ctx.save();
    ctx.translate(ne, re);
    ctx.fillStyle = 'rgba(253, 191, 45, 0.28)';
    ctx.beginPath();
    ctx.arc(0, 0, 8.6, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.rotate(-heading);
    ctx.beginPath();
    ctx.moveTo(0, 8);
    ctx.lineTo(-4.2, -2.2);
    ctx.lineTo(0, 0.5);
    ctx.lineTo(4.2, -2.2);
    ctx.closePath();
    ctx.fillStyle = '#FDBF2D';
    ctx.fill();
    ctx.strokeStyle = Ui.surfaceMaps;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = '#FDBF2D';
    ctx.beginPath();
    ctx.arc(0, 0, 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = Ui.surfaceMaps;
    ctx.lineWidth = 1.3;
    ctx.stroke();

    ctx.fillStyle = '#CE592C';
    ctx.beginPath();
    ctx.arc(0, 0, 1.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Sky-drop scan sweep
    if (skyDrop && !finale) {
      const nn = Math.max(0, Math.min(1, sweepT / 0.84));
      const r = sweepT > 0.8 ? Math.max(0, Math.min(1, 1 - (sweepT - 0.8) / 0.2)) : 1;
      const i = nn * 272 - 14;
      const grad = ctx.createLinearGradient(i - 50, 0, i, 0);
      grad.addColorStop(0, 'rgba(255, 79, 0, 0)');
      grad.addColorStop(0.55, `rgba(255, 79, 0, ${(0.16 * r).toFixed(3)})`);
      grad.addColorStop(1, `rgba(66, 133, 244, ${(0.36 * r).toFixed(3)})`);
      ctx.fillStyle = grad;
      ctx.fillRect(i - 50, 0, 50, H);

      if (i >= 0 && i <= W) {
        ctx.strokeStyle = `rgba(138, 180, 248, ${(0.95 * r).toFixed(3)})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, H);
        ctx.stroke();
      }
      if (sweepT > 0.65) {
        const q = Math.max(0, Math.min(1, (sweepT - 0.65) / 0.35));
        ctx.strokeStyle = `rgba(253, 191, 45, ${((1 - q) * 0.85).toFixed(3)})`;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(ne, re, 6 + q * 14, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    ctx.restore();
  });

  const header = state.street ? streetHeaderLabel(state.street) : 'Panteón de los Héroes · Palma';
  const shield = state.street?.shield ?? '';

  return (
    <GlassDock
      className={`rounded-[16px] pt-[7px] px-2.5 pb-2 ${compact ? 'w-[224px]' : 'w-[264px]'}`}
    >
      <div className="flex flex-col items-stretch">
        <div className="flex min-h-[19px] items-center px-0.5">
          <span
            className={`font-ui truncate font-semibold leading-[1.25] text-[#F1F5F9] ${
              compact ? 'text-[11px]' : 'text-[12px]'
            }`}
          >
            {header}
          </span>
          {shield.length > 0 && (
            <span className={compact ? 'ml-1 shrink-0' : 'ml-[5px] shrink-0'}>
              <MlitShield shield={shield} />
            </span>
          )}
        </div>

        <div
          className={`relative mt-[5px] overflow-hidden rounded-[10px] ${
            compact ? 'h-[118px] w-[204px]' : 'h-[136px] w-[244px]'
          }`}
        >
          <canvas ref={canvasRef} className="block h-full w-full" />
          <div className="pointer-events-none absolute right-1 bottom-1 rounded-[4px] border border-[#94A3B8]/[0.24] bg-[#0B0F19]/[0.96] px-1.5 py-0.5">
            <span className="font-ui block text-[11px] font-medium leading-[1.15] text-[#CBD5E1]">
              © OpenStreetMap
            </span>
          </div>
        </div>
      </div>
    </GlassDock>
  );
}
