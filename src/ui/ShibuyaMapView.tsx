import { useEffect, useRef, useState } from 'react';
import { ShibuyaLevel, XZ } from '../game/levelData';

const TEX = 4096;
const BASE_PX_PER_METER = 1.373;
const CENTER_X = 50.0;
const CENTER_Z = 115.0;

interface PolyPt {
  x: number;
  y: number;
}

class Poly {
  readonly pts: PolyPt[];
  readonly cum: number[];

  constructor(pts: PolyPt[]) {
    this.pts = pts;
    this.cum = [0];
    for (let i = 1; i < pts.length; i++) {
      const dx = pts[i].x - pts[i - 1].x;
      const dy = pts[i].y - pts[i - 1].y;
      this.cum.push(this.cum[this.cum.length - 1] + Math.hypot(dx, dy));
    }
  }

  get length(): number {
    return this.cum[this.cum.length - 1] ?? 0;
  }

  at(s: number): PolyPt {
    if (this.pts.length === 0) return { x: 0, y: 0 };
    if (s <= 0) return this.pts[0];
    if (s >= this.length) return this.pts[this.pts.length - 1];
    let lo = 0;
    let hi = this.cum.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (this.cum[mid] <= s) lo = mid;
      else hi = mid;
    }
    const seg = Math.max(1e-6, this.cum[hi] - this.cum[lo]);
    const t = (s - this.cum[lo]) / seg;
    return {
      x: this.pts[lo].x + (this.pts[hi].x - this.pts[lo].x) * t,
      y: this.pts[lo].y + (this.pts[hi].y - this.pts[lo].y) * t,
    };
  }
}

interface Streak {
  poly: Poly;
  rgb: string;
  speed: number;
  width: number;
  phase: number;
}

interface MapCache {
  level: ShibuyaLevel;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  spanX: number;
  spanZ: number;
  canvas: HTMLCanvasElement;
  streaks: Streak[];
  finalBeacon: XZ;
}

const mapCacheStore = new WeakMap<ShibuyaLevel, MapCache>();

function dCoord(x: number, minX: number, spanX: number): number {
  return ((x - minX) / spanX) * TEX;
}

function fCoord(z: number, minZ: number, spanZ: number): number {
  return ((z - minZ) / spanZ) * TEX;
}

function quadBounds(q: PolyPt[]): { left: number; top: number; right: number; bottom: number } {
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  for (const p of q) {
    if (p.x < left) left = p.x;
    if (p.y < top) top = p.y;
    if (p.x > right) right = p.x;
    if (p.y > bottom) bottom = p.y;
  }
  return { left, top, right, bottom };
}

function satOverlap(a: PolyPt[], b: PolyPt[], gap: number): boolean {
  const ra = quadBounds(a);
  const rb = quadBounds(b);
  if (
    ra.right + gap <= rb.left ||
    ra.left - gap >= rb.right ||
    ra.bottom + gap <= rb.top ||
    ra.top - gap >= rb.bottom
  ) {
    return false;
  }
  for (const poly of [a, b]) {
    for (let i = 0; i < poly.length; i++) {
      const p0 = poly[i];
      const p1 = poly[(i + 1) % poly.length];
      const ax = -(p1.y - p0.y);
      const ay = p1.x - p0.x;
      const len = Math.hypot(ax, ay);
      if (len < 1e-9) continue;
      const nx = ax / len;
      const ny = ay / len;
      let amin = Infinity;
      let amax = -Infinity;
      for (const p of a) {
        const v = p.x * nx + p.y * ny;
        if (v < amin) amin = v;
        if (v > amax) amax = v;
      }
      let bmin = Infinity;
      let bmax = -Infinity;
      for (const p of b) {
        const v = p.x * nx + p.y * ny;
        if (v < bmin) bmin = v;
        if (v > bmax) bmax = v;
      }
      if (amax + gap <= bmin || bmax + gap <= amin) return false;
    }
  }
  return true;
}

function rectQuad(x0: number, y0: number, x1: number, y1: number): PolyPt[] {
  return [
    { x: x0, y: y0 },
    { x: x1, y: y0 },
    { x: x1, y: y1 },
    { x: x0, y: y1 },
  ];
}

function obbQuad(
  cx: number,
  cy: number,
  fx: number,
  fy: number,
  nx: number,
  ny: number,
  l: number,
  d: number,
): PolyPt[] {
  return [
    { x: cx - fx * l - nx * d, y: cy - fy * l - ny * d },
    { x: cx + fx * l - nx * d, y: cy + fy * l - ny * d },
    { x: cx + fx * l + nx * d, y: cy + fy * l + ny * d },
    { x: cx - fx * l + nx * d, y: cy - fy * l + ny * d },
  ];
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rad = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function buildMapCache(level: ShibuyaLevel): MapCache {
  const ov = level.overview as Record<string, any>;
  const b = ov.bounds as Record<string, any>;
  const minX = Number(b.minX);
  const maxX = Number(b.maxX);
  const minZ = Number(b.minZ);
  const maxZ = Number(b.maxZ);
  const spanX = maxX - minX;
  const spanZ = maxZ - minZ;

  const d = (x: number) => dCoord(x, minX, spanX);
  const f = (z: number) => fCoord(z, minZ, spanZ);
  const pt = (q: XZ): PolyPt => ({ x: d(q.x), y: f(q.z) });

  const routeLines: XZ[][] = [level.waypoints.map((w) => ({ x: w.x, z: w.z }))];
  const streaks: Streak[] = [];
  const rails = ov.rails as Record<string, any>;

  const addStreaks = (
    lines: XZ[][],
    rgb: string,
    speed: number,
    width: number,
    perLine: number,
    minLen: number,
  ) => {
    let seed = 0;
    for (const l of lines) {
      const poly = new Poly(l.map(pt));
      if (poly.length < minLen) continue;
      for (let i = 0; i < perLine; i++) {
        seed++;
        streaks.push({
          poly,
          rgb,
          speed: speed * (0.85 + 0.3 * (((seed * 37) % 11) / 10)),
          width,
          phase: (seed * 0.618 + i / perLine) % 1.0,
        });
      }
    }
  };

  addStreaks(ShibuyaLevel.lines(rails.metro), '216, 200, 255', 520, 14, 2, 500);
  addStreaks(ShibuyaLevel.lines(rails.inokashira), '214, 243, 255', 520, 14, 2, 300);
  addStreaks(ShibuyaLevel.lines(rails.ginza), '255, 235, 194', 520, 14, 2, 300);
  addStreaks(ShibuyaLevel.lines(rails.yamanote), '217, 255, 227', 560, 14, 2, 500);
  addStreaks(routeLines, '255, 255, 255', 640, 22, 10, 100);

  const offscreen = document.createElement('canvas');
  offscreen.width = TEX;
  offscreen.height = TEX;
  const ctx = offscreen.getContext('2d', { willReadFrequently: true })!;

  const strokeLines = (lines: XZ[][], color: string, w: number, dash?: number[]) => {
    if (lines.length === 0) return;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = w;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (dash) ctx.setLineDash(dash);
    ctx.beginPath();
    for (const l of lines) {
      if (l.length < 2) continue;
      ctx.moveTo(d(l[0].x), f(l[0].z));
      for (let i = 1; i < l.length; i++) {
        ctx.lineTo(d(l[i].x), f(l[i].z));
      }
    }
    ctx.stroke();
    ctx.restore();
  };

  const tracePoly = (pts: XZ[]) => {
    ctx.beginPath();
    ctx.moveTo(d(pts[0].x), f(pts[0].z));
    for (let i = 1; i < pts.length; i++) {
      ctx.lineTo(d(pts[i].x), f(pts[i].z));
    }
    ctx.closePath();
  };

  // Base + grid
  ctx.fillStyle = '#171E29';
  ctx.fillRect(0, 0, TEX, TEX);

  ctx.strokeStyle = 'rgba(138, 180, 248, 0.045)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i <= 20; i++) {
    const t = (i / 20) * TEX;
    ctx.moveTo(t, 0);
    ctx.lineTo(t, TEX);
    ctx.moveTo(0, t);
    ctx.lineTo(TEX, t);
  }
  ctx.stroke();

  // Parks
  for (const pk of (ov.parks as any[]) ?? []) {
    const pts = ShibuyaLevel.pts(pk.points);
    if (pts.length < 3) continue;
    tracePoly(pts);
    ctx.fillStyle = '#1B3B2B';
    ctx.fill();
    ctx.strokeStyle = '#2A5E44';
    ctx.lineWidth = 4;
    ctx.stroke();
    let cx = 0;
    let cy = 0;
    for (const q of pts) {
      cx += d(q.x);
      cy += f(q.z);
    }
    cx /= pts.length;
    cy /= pts.length;
    ctx.fillStyle = 'rgba(52, 168, 83, 0.34)';
    for (let e = -2; e <= 2; e++) {
      ctx.beginPath();
      ctx.arc(cx + e * 14, cy + ((e * 19) % 24), 7, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // River
  const river = ShibuyaLevel.pts((ov.river as any)?.points);
  if (river.length >= 2) {
    strokeLines([river], '#1A3A63', 52);
    strokeLines([river], '#26538A', 28);
  }

  // Station platforms
  for (const st of (ov.stations as any[]) ?? []) {
    const pts = ShibuyaLevel.pts(st.points);
    if (pts.length < 3) continue;
    tracePoly(pts);
    ctx.fillStyle = '#222D3D';
    ctx.fill();
    ctx.strokeStyle = '#364963';
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  // Buildings
  ctx.fillStyle = '#1E2736';
  ctx.strokeStyle = '#2A374C';
  ctx.lineWidth = 2;
  for (const bPoly of (ov.buildings as any[]) ?? []) {
    const pts = ShibuyaLevel.pts(bPoly);
    if (pts.length < 3) continue;
    tracePoly(pts);
    ctx.fill();
    ctx.stroke();
  }
  for (const bd of level.buildings) {
    if (bd.isGoogleHero !== true) continue;
    const pts = ShibuyaLevel.pts(bd.footprint);
    if (pts.length < 3) continue;
    tracePoly(pts);
    ctx.fillStyle = '#223E6E';
    ctx.fill();
    ctx.strokeStyle = '#60A5FA';
    ctx.lineWidth = 6;
    ctx.stroke();
  }

  // Roads
  const roads = ov.roads as Record<string, any>;
  const ped = ShibuyaLevel.lines(roads.pedestrian);
  const local = ShibuyaLevel.lines(roads.local);
  const secondary = ShibuyaLevel.lines(roads.secondary);
  const arterial = ShibuyaLevel.lines(roads.arterial);
  const expressway = ShibuyaLevel.lines(roads.expressway);
  strokeLines(ped, '#202A3A', 7);
  strokeLines(local, '#1D2634', 18);
  strokeLines(local, '#283447', 12);
  strokeLines(secondary, '#263348', 30);
  strokeLines(secondary, '#384862', 21);
  strokeLines(arterial, '#2B364A', 42);
  strokeLines(arterial, '#445572', 31);

  // Scramble plaza + crosswalk stripes
  const scramble = ShibuyaLevel.pts(level.streets.scramblePolygon);
  if (scramble.length >= 3) {
    tracePoly(scramble);
    ctx.fillStyle = '#3E4E68';
    ctx.fill();
  }
  const cws = ((ov.crosswalks as any[]) ?? (level.streets.crosswalks as any[]) ?? []);
  for (const cw of cws) {
    const s0 = cw.start as number[];
    const s1 = cw.end as number[];
    const i0 = d(Number(s0[0]));
    const a0 = f(Number(s0[1]));
    const i1 = d(Number(s1[0]));
    const a1 = f(Number(s1[1]));
    const px = i1 - i0;
    const my = a1 - a0;
    const h = Math.hypot(px, my);
    if (h < 6) continue;
    const nx = -(my / h);
    const ny = px / h;
    const y = (Number(cw.width ?? 9) / spanX) * TEX * 0.48;
    const count = Math.max(8, Math.min(18, Math.trunc(Number(cw.stripeCount ?? 12))));
    ctx.strokeStyle = 'rgba(226, 236, 248, 0.85)';
    ctx.lineWidth = Math.max(3, (h / count) * 0.45);
    ctx.beginPath();
    for (let e = 0; e < count; e++) {
      const t = (e + 0.5) / count;
      const cx = i0 + px * t;
      const cy = a0 + my * t;
      ctx.moveTo(cx - nx * y, cy - ny * y);
      ctx.lineTo(cx + nx * y, cy + ny * y);
    }
    ctx.stroke();
  }

  strokeLines(expressway, '#4A3B1E', 52);
  strokeLines(expressway, '#8E6E2B', 34);
  strokeLines(expressway, '#C59F47', 4, [24, 20]);

  const yamanote = ShibuyaLevel.lines(rails.yamanote);
  strokeLines(ShibuyaLevel.lines(rails.metro), '#8B5CF6', 8, [16, 12]);
  strokeLines(ShibuyaLevel.lines(rails.inokashira), '#38BDF8', 9, [20, 12]);
  strokeLines(ShibuyaLevel.lines(rails.ginza), '#F59E0B', 10, [22, 12]);
  strokeLines(yamanote, '#173D24', 18);
  strokeLines(yamanote, '#34A853', 11, [26, 12]);

  strokeLines(arterial, 'rgba(56, 189, 248, 0.20)', 22);
  strokeLines(secondary, 'rgba(56, 189, 248, 0.14)', 12);
  strokeLines(routeLines, 'rgba(56, 189, 248, 0.34)', 56);
  strokeLines(routeLines, 'rgba(255, 255, 255, 0.88)', 28);
  strokeLines(routeLines, '#4285F4', 20);
  strokeLines(routeLines, '#93C5FD', 6);

  const fbPos = (level.route.finalBeacon as any)?.pos as number[] | undefined;
  const finalBeacon: XZ = fbPos
    ? { x: Number(fbPos[0]), z: Number(fbPos[2]) }
    : { x: 242.89, z: 257.3 };
  const bt = { x: d(finalBeacon.x), y: f(finalBeacon.z) };
  ctx.fillStyle = 'rgba(66, 133, 244, 0.25)';
  ctx.beginPath();
  ctx.arc(bt.x, bt.y, 42, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#EA4335';
  ctx.beginPath();
  ctx.arc(bt.x, bt.y, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 6;
  ctx.stroke();

  // Collision-aware labeler
  paintLabels(ctx, level, minX, spanX, minZ, spanZ, expressway, yamanote, bt);

  // Pre-bake cool-night color matrix once into the 4096px cache canvas
  // [1.15, 0, 0, -7; 0, 1.2, 0, -6; 0.15, 0, 1.15, -4]
  const img = ctx.getImageData(0, 0, TEX, TEX);
  const data = img.data;
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const bl = data[i + 2];
    data[i] = r * 1.15 - 7;
    data[i + 1] = g * 1.2 - 6;
    data[i + 2] = r * 0.15 + bl * 1.15 - 4;
  }
  ctx.putImageData(img, 0, 0);

  return {
    level,
    minX,
    maxX,
    minZ,
    maxZ,
    spanX,
    spanZ,
    canvas: offscreen,
    streaks,
    finalBeacon,
  };
}

function paintLabels(
  ctx: CanvasRenderingContext2D,
  level: ShibuyaLevel,
  minX: number,
  spanX: number,
  minZ: number,
  spanZ: number,
  expressway: XZ[][],
  yamanote: XZ[][],
  beacon: PolyPt,
): void {
  const d = (x: number) => dCoord(x, minX, spanX);
  const f = (z: number) => fCoord(z, minZ, spanZ);
  const k = (px: number) => minX + (px / TEX) * spanX;
  const a = (py: number) => minZ + (py / TEX) * spanZ;
  const dX = TEX / spanX;
  const dZ = TEX / spanZ;

  const expSegs: number[][] = [];
  for (const l of expressway) {
    for (let i = 0; i < l.length - 1; i++) {
      expSegs.push([l[i].x, l[i].z, l[i + 1].x, l[i + 1].z]);
    }
  }
  const yamSegs: number[][] = [];
  for (const l of yamanote) {
    for (let i = 0; i < l.length - 1; i++) {
      yamSegs.push([l[i].x, l[i].z, l[i + 1].x, l[i + 1].z]);
    }
  }

  const expZ = (x: number): number => {
    let best = -Infinity;
    for (const r of expSegs) {
      const lo = Math.min(r[0], r[2]);
      const hi = Math.max(r[0], r[2]);
      if (x >= lo - 2 && x <= hi + 2 && Math.abs(r[2] - r[0]) > 0.001) {
        const t = Math.max(0, Math.min(1, (x - r[0]) / (r[2] - r[0])));
        const z = r[1] + (r[3] - r[1]) * t;
        if (z > best) best = z;
      }
    }
    return Number.isFinite(best) ? best : 259 - x * 0.4;
  };

  const expDist = (x: number, z: number): number => {
    let best = Infinity;
    for (const r of expSegs) {
      const ax = r[2] - r[0];
      const az = r[3] - r[1];
      const l2 = ax * ax + az * az;
      const t = l2 > 1e-6 ? Math.max(0, Math.min(1, ((x - r[0]) * ax + (z - r[1]) * az) / l2)) : 0;
      const px = r[0] + t * ax;
      const pz = r[1] + t * az;
      const dd = (x - px) * (x - px) + (z - pz) * (z - pz);
      if (dd < best) best = dd;
    }
    return Math.sqrt(best);
  };

  const yamX = (z: number): number => {
    let best = Infinity;
    for (const r of yamSegs) {
      const lo = Math.min(r[1], r[3]);
      const hi = Math.max(r[1], r[3]);
      if (z >= lo - 2 && z <= hi + 2 && Math.abs(r[3] - r[1]) > 0.001) {
        const t = Math.max(0, Math.min(1, (z - r[1]) / (r[3] - r[1])));
        const x = r[0] + (r[2] - r[0]) * t;
        if (x < best) best = x;
      }
    }
    return Number.isFinite(best) ? best : 154;
  };

  const placed: PolyPt[][] = [];
  const routeBoxes: PolyPt[][] = [];
  const reserve = (x0: number, y0: number, x1: number, y1: number) => {
    placed.push(rectQuad(x0, y0, x1, y1));
  };

  const pe = d(-416.5);
  const me = d(516.5);
  const fTop = f(-148.4);
  const he = f(376.4);

  const nearViewEdge = (q: PolyPt[]): boolean => {
    const r = quadBounds(q);
    if (!(r.right > pe && r.left < me) || !(r.bottom > fTop && r.top < he)) return false;
    return r.left < pe + 32 || r.right > me - 32 || r.top < fTop + 32 || r.bottom > he - 32;
  };

  const collides = (q: PolyPt[], gap: number, avoidRoute: boolean): boolean => {
    if (nearViewEdge(q)) return true;
    for (const o of placed) {
      if (satOverlap(q, o, gap)) return true;
    }
    if (avoidRoute) {
      for (const o of routeBoxes) {
        if (satOverlap(q, o, 4)) return true;
      }
    }
    return false;
  };

  const route = level.waypoints;
  const start = route.length > 0 ? route[0] : null;
  const se = d(start?.x ?? -48);
  const ce = f(start?.z ?? -5.2);
  reserve(se - 92, ce - 92, se + 92, ce + 92);
  reserve(beacon.x - 108, beacon.y - 108, beacon.x + 108, beacon.y + 108);
  reserve(d(-22), f(-22), d(36), f(22));
  reserve(d(-144), f(251), d(244), f(368));
  reserve(d(-412), f(336), d(-238), f(376));
  const districtAvoid = rectQuad(d(-302), f(-148), d(-124), f(-112));

  for (let e = 0; e < route.length - 1; e++) {
    const t = route[e];
    const n = route[e + 1];
    const rx = n.x - t.x;
    const rz = n.z - t.z;
    const steps = Math.max(1, Math.ceil(Math.hypot(rx, rz) / 14));
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const ox = d(t.x + rx * u);
      const oy = f(t.z + rz * u);
      routeBoxes.push(rectQuad(ox - 28, oy - 28, ox + 28, oy + 28));
    }
  }

  const ring: PolyPt[] = [{ x: 0, y: 0 }];
  for (const r of [56, 108, 160, 215, 275, 340, 368, 410, 480]) {
    for (let t = 0; t < 16; t++) {
      const ang = (t / 16) * Math.PI * 2;
      ring.push({ x: Math.round(Math.cos(ang) * r), y: Math.round(Math.sin(ang) * r) });
    }
  }

  const grid: [number, number, number][] = [];
  for (let e = -340; e <= 220; e += 28) {
    for (let t = -280; t <= 340; t += 36) {
      grid.push([t, e, t * t + e * e]);
    }
  }
  grid.sort((x, y) => x[2] - y[2]);

  const setFont = (size: number, weight: number) => {
    ctx.font = `${weight} ${size}px "Inter", "NotoSansJP", sans-serif`;
    ctx.textBaseline = 'middle';
  };

  const drawText = (
    text: string,
    x: number,
    y: number,
    size: number,
    weight: number,
    color: string,
    align: CanvasTextAlign = 'center',
  ) => {
    setFont(size, weight);
    ctx.textAlign = align;
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  };

  const drawOutlined = (
    text: string,
    x: number,
    y: number,
    size: number,
    weight: number,
    color: string,
    align: CanvasTextAlign = 'center',
  ) => {
    setFont(size, weight);
    ctx.textAlign = align;
    ctx.strokeStyle = 'rgba(11, 18, 32, 0.94)';
    ctx.lineWidth = 9;
    ctx.lineJoin = 'round';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  };

  const drawShield = (s: string, sx: number, sy: number, size: number) => {
    ctx.save();
    ctx.translate(sx, sy);
    ctx.strokeStyle = '#FFFFFF';
    const label = (txt: string, fs: number, col: string, dy = 1) => {
      setFont(fs, 900);
      ctx.textAlign = 'center';
      ctx.fillStyle = col;
      ctx.fillText(txt, 0, dy);
    };

    if (s === '3') {
      const e = size * 0.46;
      drawRoundedRectPath(ctx, -e, -e, e * 2, e * 2, size * 0.18);
      ctx.fillStyle = '#D97706';
      ctx.fill();
      ctx.lineWidth = Math.max(2.5, size * 0.085);
      ctx.stroke();
      label('3', Math.round(size * 0.5), '#FFFFFF');
    } else if (s === '305') {
      const t = size * 0.62;
      const n = size * 0.5;
      ctx.beginPath();
      ctx.moveTo(-t * 0.56, -n);
      ctx.lineTo(t * 0.56, -n);
      ctx.lineTo(t, 0);
      ctx.lineTo(t * 0.56, n);
      ctx.lineTo(-t * 0.56, n);
      ctx.lineTo(-t, 0);
      ctx.closePath();
      ctx.fillStyle = '#F59E0B';
      ctx.fill();
      ctx.lineWidth = Math.max(2.5, size * 0.08);
      ctx.stroke();
      label('305', Math.round(size * 0.44), '#0B1220');
    } else if (s === '246') {
      const t = size * 0.54;
      ctx.beginPath();
      ctx.moveTo(-t * 0.88, -t * 0.58);
      ctx.quadraticCurveTo(0, -t * 0.96, t * 0.88, -t * 0.58);
      ctx.quadraticCurveTo(t * 1.02, t * 0.25, 0, t * 0.96);
      ctx.quadraticCurveTo(-t * 1.02, t * 0.25, -t * 0.88, -t * 0.58);
      ctx.closePath();
      ctx.fillStyle = '#003C82';
      ctx.fill();
      ctx.lineWidth = Math.max(2.5, size * 0.085);
      ctx.stroke();
      label('246', Math.round(size * 0.4), '#FFFFFF', -size * 0.04);
    } else if (s === 'LOOP') {
      const t = size * 0.72;
      const n = size * 0.44;
      drawRoundedRectPath(ctx, -t, -n, t * 2, n * 2, n);
      ctx.fillStyle = '#16A34A';
      ctx.fill();
      ctx.lineWidth = Math.max(2.5, size * 0.075);
      ctx.stroke();
      label('LOOP', Math.round(size * 0.36), '#FFFFFF');
    } else {
      const t = size * 0.46;
      drawRoundedRectPath(ctx, -t, -t, t * 2, t * 2, size * 0.14);
      ctx.fillStyle = '#047857';
      ctx.fill();
      ctx.lineWidth = Math.max(2.5, size * 0.08);
      ctx.stroke();
      label(s, Math.round(size * 0.46), '#FFFFFF');
    }
    ctx.restore();
  };

  const labels = [...((level.overview.labels as any[]) ?? [])].sort(
    (x, y) => Number(x.priority ?? 99) - Number(y.priority ?? 99),
  );

  for (const t of labels) {
    const text = (t.label ?? t.shortLabel) as string | undefined;
    if (!text) continue;
    const kind = String(t.kind ?? '');
    const r = d(Number(t.x));
    const i = f(Number(t.z));
    const isDistrict = kind === 'district';
    const isPill = kind === 'landmark' || kind === 'google_hq' || kind === 'station';
    const isTransit = kind === 'transit';
    const isExpy = kind === 'expressway';
    const angle = Number(t.angleRad ?? 0);
    const rotated = !isPill && !isDistrict && kind !== 'park' && Math.abs(angle) > 0.02;
    let rot = rotated ? Math.atan2(Math.sin(angle) * dZ, Math.cos(angle) * dX) : 0;
    while (rot > Math.PI * 0.5) rot -= Math.PI;
    while (rot < -Math.PI * 0.5) rot += Math.PI;

    const h = isPill ? 34 : isDistrict ? 27 : isExpy ? 25 : isTransit ? 26 : 25;
    const weight = isPill ? 800 : 700;
    setFont(h, weight);
    const tw = Math.ceil(ctx.measureText(text).width);
    const color = String(t.color ?? '#8AB4F8');
    const shield = typeof t.shield === 'string' ? t.shield.trim().toUpperCase() : '';
    const hasShield = shield.length > 0;

    if (isPill) {
      const w = tw + 54;
      const hh = h + 24;
      const landmarkish = kind === 'google_hq' || kind === 'landmark';
      let at: PolyPt | null = null;
      for (const strict of [true, false]) {
        for (const o of ring) {
          const cx = r + o.x;
          const cy = i + o.y;
          const q = rectQuad(cx - w * 0.5, cy - hh * 0.5, cx + w * 0.5, cy + hh * 0.5);
          if (collides(q, 8, true)) continue;
          if (strict && landmarkish) {
            const n = k(cx - w * 0.45);
            const mid = k(cx);
            const e = k(cx + w * 0.45);
            const az = a(cy);
            if (
              expDist(n, az) < 16 ||
              expDist(mid, az) < 16 ||
              expDist(e, az) < 16 ||
              (kind === 'google_hq' && (n < yamX(az) + 32 || e > 396))
            ) {
              continue;
            }
          }
          at = { x: cx, y: cy };
          break;
        }
        if (at) break;
      }
      if (!at) continue;
      const left = at.x - w * 0.5;
      const top = at.y - hh * 0.5;
      reserve(left, top, left + w, top + hh);
      drawRoundedRectPath(ctx, left, top, w, hh, hh * 0.5);
      ctx.fillStyle = 'rgba(11, 18, 32, 0.92)';
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(left + 23, at.y, 8.2, 0, Math.PI * 2);
      ctx.fill();
      drawText(text, left + 40, at.y + 1, h, weight, '#F8FAFC', 'left');
    } else if (isDistrict) {
      const w = tw + 18;
      const hh = h + 12;
      const ox = (w * 0.5) / dX;
      const oz = (hh * 0.5) / dZ;
      const southOfExpy = Number(t.z) > expZ(Number(t.x)) + 4;
      let at: PolyPt | null = null;
      for (const strict of [true, false]) {
        for (const g of grid) {
          const cx = r + g[0];
          const cy = i + g[1];
          const mx = k(cx);
          const mz = a(cy);
          if (southOfExpy) {
            const top = mz - oz;
            const x0 = mx - ox;
            const x1 = mx + ox;
            const yx = yamX(mz);
            if (x1 > (strict ? yx - 5.5 : 168)) continue;
            if (top < expZ(x0) + 6.2 || top < expZ(mx) + 6.2 || top < expZ(x1) + 6.2) continue;
          }
          const q = rectQuad(cx - w * 0.5, cy - hh * 0.5, cx + w * 0.5, cy + hh * 0.5);
          if (strict && satOverlap(q, districtAvoid, 4)) continue;
          if (collides(q, 6, true)) continue;
          at = { x: cx, y: cy };
          break;
        }
        if (at) break;
      }
      if (!at) continue;
      reserve(at.x - w * 0.5, at.y - hh * 0.5, at.x + w * 0.5, at.y + hh * 0.5);
      drawOutlined(text, at.x, at.y, h, weight, 'rgba(164, 184, 210, 0.78)');
    } else if (rotated) {
      const plainTransit = isTransit && !hasShield;
      const shieldBox = hasShield ? (shield === 'LOOP' ? 36 : 38) : 0;
      const shieldW = hasShield ? (shield === 'LOOP' ? 56 : 48) : 0;
      const shieldGap = hasShield ? 10 : 0;
      const w = (hasShield ? shieldW + shieldGap : plainTransit ? 24 : 0) + tw + 14;
      const hh = Math.max(h + 10, hasShield ? shieldBox + 4 : h + 10);
      const l = w * 0.5;
      const dd = hh * 0.5;
      const fx = Math.cos(rot);
      const fy = Math.sin(rot);
      const nx = -fy;
      const ny = fx;
      const along = isExpy
        ? [0, -140, -260, -380, -450, -500, -560, 140, 260, -640]
        : [0, 48, -48, 96, -96, 148, -148, 200, -200, 260, -260];
      const across = isExpy
        ? [0, -20, 20, -38, 38]
        : plainTransit
          ? [-26, 26, -42, 42, 0, -60, 60]
          : [0, 34, -34, 54, -54, 72, -72];
      let at: PolyPt | null = null;
      let box: PolyPt[] | null = null;
      for (const avoidRoute of [true, false]) {
        for (const tt of across) {
          for (const n of along) {
            const cx = r + fx * n + nx * tt;
            const cy = i + fy * n + ny * tt;
            const q = obbQuad(cx, cy, fx, fy, nx, ny, l, dd);
            if (!collides(q, avoidRoute ? 6 : 5, avoidRoute)) {
              at = { x: cx, y: cy };
              box = q;
              break;
            }
          }
          if (at) break;
        }
        if (at) break;
      }
      if (!at || !box) continue;
      placed.push(box);
      const txtColor = isExpy
        ? '#FCD34D'
        : isTransit
          ? color
          : kind === 'water'
            ? '#7DD3FC'
            : kind === 'park'
              ? '#6EE7B7'
              : '#DCE6F4';
      ctx.save();
      ctx.translate(at.x, at.y);
      ctx.rotate(rot);
      const m0 = -w * 0.5 + 7;
      if (hasShield) {
        drawShield(shield, m0 + shieldW * 0.5, 0, shieldBox);
        drawOutlined(text, m0 + shieldW + shieldGap, 0, h, weight, txtColor, 'left');
      } else if (plainTransit) {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(m0 + 8, 0, 7.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#0B1220';
        ctx.lineWidth = 3;
        ctx.stroke();
        drawOutlined(text, m0 + 22, 0, h, weight, txtColor, 'left');
      } else {
        drawOutlined(text, 0, 0, h, weight, txtColor);
      }
      ctx.restore();
    } else {
      const w = tw + 18;
      const hh = h + 12;
      let at: PolyPt | null = null;
      for (const o of ring) {
        const cx = r + o.x;
        const cy = i + o.y;
        if (!collides(rectQuad(cx - w * 0.5, cy - hh * 0.5, cx + w * 0.5, cy + hh * 0.5), 6, true)) {
          at = { x: cx, y: cy };
          break;
        }
      }
      if (!at) continue;
      reserve(at.x - w * 0.5, at.y - hh * 0.5, at.x + w * 0.5, at.y + hh * 0.5);
      const col = isExpy
        ? '#FCD34D'
        : kind === 'park'
          ? '#6EE7B7'
          : kind === 'water'
            ? '#7DD3FC'
            : '#CBD5E1';
      drawOutlined(text, at.x, at.y, h, weight, col);
    }
  }
}

function paintStreaks(ctx: CanvasRenderingContext2D, cache: MapCache, time: number): void {
  const tail = 190;
  const segs = 10;
  ctx.lineCap = 'round';
  for (const st of cache.streaks) {
    const len = st.poly.length;
    const period = len + 900;
    const head = ((time * st.speed + st.phase * period) % period) - 200;
    for (let i = 0; i < segs; i++) {
      const s0 = head - (tail * (i + 1)) / segs;
      const s1 = head - (tail * i) / segs;
      if (s1 < 0 || s0 > len) continue;
      const a = 1 - i / segs;
      const p0 = st.poly.at(Math.max(0, Math.min(len, s0)));
      const p1 = st.poly.at(Math.max(0, Math.min(len, s1)));

      // Soft outer glow pass (avoids slow per-frame shadowBlur on 4096 space)
      ctx.strokeStyle = `rgba(${st.rgb}, ${(0.28 * a).toFixed(3)})`;
      ctx.lineWidth = st.width * 2.6;
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.stroke();

      // Core streak pass
      ctx.strokeStyle = `rgba(${st.rgb}, ${(0.95 * a).toFixed(3)})`;
      ctx.lineWidth = st.width * (0.5 + 0.5 * a);
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.stroke();
    }
  }
}

function paintRings(ctx: CanvasRenderingContext2D, cache: MapCache, time: number): void {
  const wp = cache.level.waypoints;
  const startX = dCoord(wp.length > 0 ? wp[0].x : -48, cache.minX, cache.spanX);
  const startY = fCoord(wp.length > 0 ? wp[0].z : -5.2, cache.minZ, cache.spanZ);
  const bx = dCoord(cache.finalBeacon.x, cache.minX, cache.spanX);
  const by = fCoord(cache.finalBeacon.z, cache.minZ, cache.spanZ);
  const pulse = 0.5 + 0.5 * Math.sin(time * 2.4);

  const ring = (x: number, y: number, r: number, color: string, w: number) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
  };

  // Scramble start
  ring(startX, startY, 127, `rgba(226, 210, 170, ${(0.62 + 0.1 * pulse).toFixed(3)})`, 16);
  ring(startX, startY, 58, 'rgba(120, 178, 235, 0.45)', 7);
  ring(startX, startY, 36, 'rgba(240, 160, 50, 0.9)', 5);

  ctx.fillStyle = 'rgba(255, 236, 214, 0.35)';
  ctx.beginPath();
  ctx.arc(startX, startY, 38, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#FFF1E2';
  ctx.beginPath();
  ctx.arc(startX, startY, 15, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#FF9A4D';
  ctx.beginPath();
  ctx.arc(startX, startY, 7, 0, Math.PI * 2);
  ctx.fill();

  // Google beacon
  ring(bx, by, 120, `rgba(110, 165, 245, ${(0.72 + 0.12 * pulse).toFixed(3)})`, 13);
  ring(bx, by, 70, 'rgba(222, 168, 205, 0.6)', 9);

  ctx.fillStyle = 'rgba(255, 190, 170, 0.25)';
  ctx.beginPath();
  ctx.arc(bx, by, 32, 0, Math.PI * 2);
  ctx.fill();
}

export function ShibuyaMapView({ level, time }: { level: ShibuyaLevel; time: number }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [fontsReady, setFontsReady] = useState(false);

  useEffect(() => {
    let alive = true;
    void document.fonts.ready.then(() => {
      if (alive) setFontsReady(true);
    });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let cache = mapCacheStore.get(level);
    if (!cache && fontsReady) {
      cache = buildMapCache(level);
      mapCacheStore.set(level, cache);
    }
    if (!cache) {
      // Render base fill immediately while fonts resolve
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#131A25';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      return;
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    const pw = Math.max(1, Math.round(w * dpr));
    const ph = Math.max(1, Math.round(h * dpr));
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const s = Math.min(w / 1280, h / 720);
    const k = BASE_PX_PER_METER * s;

    ctx.fillStyle = '#131A25';
    ctx.fillRect(0, 0, w, h);

    ctx.translate(w / 2 - CENTER_X * k, h / 2 - CENTER_Z * k);
    ctx.scale(k, k);
    ctx.translate(cache.minX, cache.minZ);
    ctx.scale(cache.spanX / TEX, cache.spanZ / TEX);

    ctx.drawImage(cache.canvas, 0, 0);
    paintStreaks(ctx, cache, time);
    paintRings(ctx, cache, time);
    ctx.restore();
  }, [level, time, fontsReady]);

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 z-[5] h-full w-full block"
    />
  );
}
