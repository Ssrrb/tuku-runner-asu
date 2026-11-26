import * as THREE from 'three';
import { ShibuyaLevel, XZ } from './levelData';

function lgh(e: number, t: number): number {
  const n = Math.sin(e * 127.1 + t * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function h21(x: number, y: number): number {
  let px = (x * 127.1) % 1.0;
  let py = (y * 311.7) % 1.0;
  if (px < 0) px += 1;
  if (py < 0) py += 1;
  const d = px * (px + 34.12) + py * (py + 34.12);
  px += d;
  py += d;
  const v = (px * py) % 1.0;
  return v < 0 ? v + 1 : v;
}

function vn(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  let fx = x - ix;
  let fy = y - iy;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  const a = h21(ix, iy);
  const b = h21(ix + 1, iy);
  const c = h21(ix, iy + 1);
  const d = h21(ix + 1, iy + 1);
  return a + (b - a) * fx + (c + (d - c) * fx - (a + (b - a) * fx)) * fy;
}

class SeededRng {
  private s: number;
  constructor(seed: number) {
    this.s = (seed >>> 0) || 1;
  }
  next(): number {
    let x = this.s;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.s = x >>> 0;
    return this.s / 4294967296;
  }
}

function lerpRgb(c0: [number, number, number], c1: [number, number, number], t: number): string {
  const r = Math.round(c0[0] + (c1[0] - c0[0]) * t);
  const g = Math.round(c0[1] + (c1[1] - c0[1]) * t);
  const b = Math.round(c0[2] + (c1[2] - c0[2]) * t);
  return `rgb(${r},${g},${b})`;
}

function configureTex(
  tex: THREE.Texture,
  srgb: boolean,
  aniso: number,
  repeat = false,
): THREE.Texture {
  tex.flipY = false;
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = aniso;
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  } else {
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
  }
  tex.needsUpdate = true;
  return tex;
}

export class WorldTextures {
  facadeBase!: THREE.CanvasTexture;
  facadeGlow!: THREE.CanvasTexture;
  glassBase!: THREE.CanvasTexture;
  glassGlow!: THREE.CanvasTexture;
  brickBase!: THREE.CanvasTexture;
  brickGlow!: THREE.CanvasTexture;
  shopBase!: THREE.CanvasTexture;
  shopGlow!: THREE.CanvasTexture;
  ground!: THREE.CanvasTexture;
  wallRun!: THREE.CanvasTexture;
  hazardStripe!: THREE.CanvasTexture;
  sidewalk!: THREE.DataTexture;
  asphaltNormal!: THREE.DataTexture;
  sidewalkRough!: THREE.DataTexture;
  wetAsphalt!: THREE.DataTexture;
  readonly googleGlyphs: THREE.CanvasTexture[] = [];

  private static readonly signCache = new Map<string, THREE.CanvasTexture>();

  static create(level: ShibuyaLevel, maxAniso = 4, isSoftwareGl = false): WorldTextures {
    const t = new WorldTextures();
    const aniso = Math.min(4, Math.max(1, maxAniso));

    const f = facade(7, false, false, aniso);
    t.facadeBase = f[0];
    t.facadeGlow = f[1];
    const g = facade(19, true, false, aniso);
    t.glassBase = g[0];
    t.glassGlow = g[1];
    const br = facade(31, false, true, aniso);
    t.brickBase = br[0];
    t.brickGlow = br[1];
    const sh = storefront(aniso);
    t.shopBase = sh[0];
    t.shopGlow = sh[1];

    t.ground = groundTex(level, aniso);
    t.wallRun = wallRunTex(aniso);
    t.hazardStripe = hazardTex(aniso);
    t.asphaltNormal = asphaltNormalTex(aniso);

    const sw = sidewalkTex(aniso);
    t.sidewalk = sw[0];
    t.sidewalkRough = sw[1];

    t.wetAsphalt = wetRoughnessTex(
      isSoftwareGl ? 512 : 1024,
      aniso,
      level.overview.bounds as Record<string, number>,
    );
    for (const ch of ['M', 'E', 'R', 'C', '4', '★']) {
      t.googleGlyphs.push(glyphTex(ch));
    }
    return t;
  }

  static async loadAsset(path: string, srgb = true): Promise<THREE.Texture> {
    const loader = new THREE.TextureLoader();
    const url = path.startsWith('/') ? path : `/${path}`;
    const tex = await loader.loadAsync(url);
    tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  static bladeSign(text: string): THREE.CanvasTexture {
    const key = `blade:${text}`;
    const cached = WorldTextures.signCache.get(key);
    if (cached) return cached;
    const w = 192;
    const h = 768;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const c = canvas.getContext('2d')!;
    c.fillStyle = '#070B15';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#091020';
    c.fillRect(6, 8, 180, 752);
    c.strokeStyle = '#FFFFFF';
    c.lineWidth = 7;
    c.strokeRect(16, 18, 160, 732);
    c.strokeStyle = 'rgba(255,255,255,0.45)';
    c.lineWidth = 2.5;
    c.strokeRect(26, 28, 140, 712);

    const chars = [...text].filter((e) => e !== ' ');
    const o = 652 / Math.max(1, chars.length);
    const latin = /^[A-ZÁÉÍÓÚÑ0-9 .°]+$/i.test(text);
    const size = Math.max(
      latin ? 38 : 54,
      Math.min(latin ? 78 : 108, Math.floor(o * (latin ? 0.84 : 0.82))),
    );
    for (let i = 0; i < chars.length; i++) {
      paintCentered(c, chars[i], size, 900, '#FFFFFF', 96, 58 + o * (i + 0.5), chars[i] === 'ー');
    }
    const tex = configureTex(new THREE.CanvasTexture(canvas), true, 1, false) as THREE.CanvasTexture;
    WorldTextures.signCache.set(key, tex);
    return tex;
  }

  static wideBillboard(text: string, index: number): THREE.CanvasTexture {
    const sub = index % 2 === 0 ? 'ASUNCIÓN VIVO' : 'CENTRO HISTÓRICO';
    const key = `wide:${text}:${sub}`;
    const cached = WorldTextures.signCache.get(key);
    if (cached) return cached;
    const w = 512;
    const h = 256;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const c = canvas.getContext('2d')!;
    c.fillStyle = '#080D18';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#0B1324';
    c.fillRect(8, 8, 496, 240);
    c.strokeStyle = 'rgba(255,255,255,0.08)';
    c.lineWidth = 2;
    for (let y = 22; y < 240; y += 16) {
      c.beginPath();
      c.moveTo(18, y);
      c.lineTo(w - 18, y);
      c.stroke();
    }
    c.strokeStyle = '#FFFFFF';
    c.lineWidth = 8;
    c.strokeRect(18, 18, 476, 220);

    const short = text.length <= 4;
    paintCentered(c, text, short ? 104 : 54, 900, '#FFFFFF', 256, short ? 104 : 108, false, 448);
    paintCentered(c, sub, 28, 700, 'rgba(255,255,255,0.82)', 256, 192, false, 440);
    const tex = configureTex(new THREE.CanvasTexture(canvas), true, 1, false) as THREE.CanvasTexture;
    WorldTextures.signCache.set(key, tex);
    return tex;
  }

  static tallBillboard(text: string): THREE.CanvasTexture {
    const key = `tall:${text}`;
    const cached = WorldTextures.signCache.get(key);
    if (cached) return cached;
    const w = 256;
    const h = 640;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const c = canvas.getContext('2d')!;
    c.fillStyle = '#080D18';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#0B1324';
    c.fillRect(8, 8, 240, 624);
    c.strokeStyle = '#FFFFFF';
    c.lineWidth = 8;
    c.strokeRect(18, 18, 220, 604);
    c.strokeStyle = 'rgba(255,255,255,0.42)';
    c.lineWidth = 3;
    c.strokeRect(30, 30, 196, 580);

    const chars = [...text].filter((e) => e !== ' ');
    const a = 536 / Math.max(1, chars.length);
    const latin = /^[A-ZÁÉÍÓÚÑ0-9 .°]+$/i.test(text);
    const size = Math.max(
      latin ? 36 : 48,
      Math.min(latin ? 80 : 96, Math.floor(a * (latin ? 0.84 : 0.82))),
    );
    for (let i = 0; i < chars.length; i++) {
      paintCentered(c, chars[i], size, 900, '#FFFFFF', 128, 54 + a * (i + 0.5), chars[i] === 'ー');
    }
    const tex = configureTex(new THREE.CanvasTexture(canvas), true, 1, false) as THREE.CanvasTexture;
    WorldTextures.signCache.set(key, tex);
    return tex;
  }

  dispose(): void {
    this.facadeBase.dispose();
    this.facadeGlow.dispose();
    this.glassBase.dispose();
    this.glassGlow.dispose();
    this.brickBase.dispose();
    this.brickGlow.dispose();
    this.shopBase.dispose();
    this.shopGlow.dispose();
    this.ground.dispose();
    this.wallRun.dispose();
    this.hazardStripe.dispose();
    this.sidewalk.dispose();
    this.asphaltNormal.dispose();
    this.sidewalkRough.dispose();
    this.wetAsphalt.dispose();
    for (const g of this.googleGlyphs) g.dispose();
  }
}

function paintCentered(
  c: CanvasRenderingContext2D,
  text: string,
  size: number,
  weight: number,
  color: string,
  cx: number,
  cy: number,
  rotate = false,
  maxWidth = 1e9,
): void {
  c.save();
  c.translate(cx, cy);
  if (rotate) c.rotate(Math.PI / 2);
  c.font = `${weight} ${size}px Inter, NotoSansJP, sans-serif`;
  c.fillStyle = color;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  const w = c.measureText(text).width;
  const k = w > maxWidth ? maxWidth / w : 1;
  c.scale(k, 1);
  c.fillText(text, 0, 0);
  c.restore();
}

function facade(
  seed: number,
  glass: boolean,
  brick: boolean,
  aniso: number,
): [THREE.CanvasTexture, THREE.CanvasTexture] {
  const w = 256, h = 512, cols = 8, rows = 16;
  const rng = new SeededRng(seed);
  const cBase = document.createElement('canvas');
  cBase.width = w;
  cBase.height = h;
  const cGlow = document.createElement('canvas');
  cGlow.width = w;
  cGlow.height = h;
  const cb = cBase.getContext('2d')!;
  const ce = cGlow.getContext('2d')!;

  cb.fillStyle = brick ? '#3A2A2E' : glass ? '#1B2D57' : '#17264A';
  cb.fillRect(0, 0, w, h);
  ce.fillStyle = brick ? '#140F16' : glass ? '#0E1A3A' : '#0B1531';
  ce.fillRect(0, 0, w, h);

  if (brick) {
    cb.fillStyle = '#2C2024';
    for (let y = 0; y < h; y += 8) {
      cb.fillRect(0, y, w, 1.5);
    }
  }

  const cw = w / cols;
  const chh = h / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const rx = c * cw + cw * 0.18;
      const ry = r * chh + chh * 0.22;
      const rw = cw * 0.64;
      const rh = chh * 0.5;
      const roll = rng.next();
      let base: string;
      let glow: string;
      if (roll < 0.22) {
        base = '#FFD08A';
        glow = lerpRgb([255, 180, 90], [255, 226, 168], rng.next());
      } else if (roll < 0.38) {
        base = '#A9D2FF';
        glow = lerpRgb([111, 168, 255], [207, 230, 255], rng.next());
      } else {
        base = '#0E1830';
        glow = '#060C1C';
      }
      cb.fillStyle = base;
      cb.fillRect(rx, ry, rw, rh);
      ce.fillStyle = glow;
      ce.fillRect(rx, ry, rw, rh);
    }
  }
  cb.fillStyle = brick ? '#4A3638' : '#223766';
  for (let r = 0; r <= rows; r++) {
    cb.fillRect(0, r * chh - 1.5, w, 3);
  }
  return [
    configureTex(new THREE.CanvasTexture(cBase), true, aniso, true) as THREE.CanvasTexture,
    configureTex(new THREE.CanvasTexture(cGlow), true, aniso, true) as THREE.CanvasTexture,
  ];
}

function storefront(aniso: number): [THREE.CanvasTexture, THREE.CanvasTexture] {
  const w = 256, h = 128;
  const cBase = document.createElement('canvas');
  cBase.width = w;
  cBase.height = h;
  const cGlow = document.createElement('canvas');
  cGlow.width = w;
  cGlow.height = h;
  const cb = cBase.getContext('2d')!;
  const ce = cGlow.getContext('2d')!;
  cb.fillStyle = '#1A1418';
  cb.fillRect(0, 0, w, h);
  ce.fillStyle = '#000000';
  ce.fillRect(0, 0, w, h);

  const rng = new SeededRng(5);
  for (let i = 0; i < 4; i++) {
    const x = i * 64;
    const lit = rng.next() < 0.8;
    const warm = lerpRgb([255, 184, 102], [255, 224, 176], rng.next());
    cb.fillStyle = lit ? warm : '#2A2230';
    cb.fillRect(x + 5, 22, 54, 100);
    ce.fillStyle = lit ? warm : '#0A0810';
    ce.fillRect(x + 5, 22, 54, 100);
    cb.fillStyle = '#15111A';
    cb.fillRect(x + 31, 22, 3, 100);
    ce.fillStyle = '#000000';
    ce.fillRect(x + 31, 22, 3, 100);
    cb.fillStyle = '#2B2230';
    cb.fillRect(x, 6, 64, 12);
  }
  return [
    configureTex(new THREE.CanvasTexture(cBase), true, aniso, true) as THREE.CanvasTexture,
    configureTex(new THREE.CanvasTexture(cGlow), true, aniso, true) as THREE.CanvasTexture,
  ];
}

function glyphTex(ch: string): THREE.CanvasTexture {
  const w = 128, h = 160;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext('2d')!;
  c.fillStyle = '#000000';
  c.fillRect(0, 0, w, h);
  c.font = '600 132px Inter, sans-serif';
  c.fillStyle = '#FFFFFF';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(ch, w / 2, h / 2 - 4);
  return configureTex(new THREE.CanvasTexture(canvas), true, 1, false) as THREE.CanvasTexture;
}

function wetRoughnessTex(
  n: number,
  aniso: number,
  bounds?: Record<string, number>,
): THREE.DataTexture {
  const minX = Number(bounds?.minX ?? -1250);
  const maxX = Number(bounds?.maxX ?? 1350);
  const minZ = Number(bounds?.minZ ?? -1550);
  const maxZ = Number(bounds?.maxZ ?? 1750);
  const spanX = Math.max(100, maxX - minX);
  const spanZ = Math.max(100, maxZ - minZ);
  const px = new Uint8Array(n * n * 4);
  const smooth = (e0: number, e1: number, x: number) => {
    const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  };
  for (let j = 0; j < n; j++) {
    const wz = minZ + ((j + 0.5) / n) * spanZ;
    for (let i = 0; i < n; i++) {
      const wx = minX + ((i + 0.5) / n) * spanX;
      let qx = wx * 0.028;
      let qz = wz * 0.028;
      let v = vn(qx, qz) * 0.44;
      let rx = 0.8 * qx + 0.6 * qz;
      let rz = -0.6 * qx + 0.8 * qz;
      qx = rx * 2.15 + 11.3;
      qz = rz * 2.15 + 7.1;
      v += vn(qx, qz) * 0.30;
      rx = 0.8 * qx + 0.6 * qz;
      rz = -0.6 * qx + 0.8 * qz;
      qx = rx * 2.08 + 23.7;
      qz = rz * 2.08 + 17.9;
      v += vn(qx, qz) * 0.17;
      rx = 0.8 * qx + 0.6 * qz;
      rz = -0.6 * qx + 0.8 * qz;
      qx = rx * 2.12 + 5.1;
      qz = rz * 2.12 + 13.4;
      v += vn(qx, qz) * 0.09;
      const wet = smooth(0.28, 0.78, v);
      const micro = vn(wx * 0.24 + 3.7, wz * 0.24 - 5.1);
      const fine = vn(wx * 0.72 - 9.2, wz * 0.72 + 4.4);
      const breakup = Math.max(0, Math.min(1, wet * (0.68 + 0.56 * micro) - 0.10 * (1 - fine)));
      const rough = 0.68 + (0.34 - 0.68) * breakup;
      const o = (j * n + i) * 4;
      px[o] = 255;
      px[o + 1] = Math.round(rough * 255);
      px[o + 2] = 15;
      px[o + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(px, n, n, THREE.RGBAFormat);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  return configureTex(tex, false, aniso, false) as THREE.DataTexture;
}

function asphaltNormalTex(aniso: number): THREE.DataTexture {
  const n = 512;
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  const sample = (e: number, t: number, per: number): number => {
    const r = Math.floor(e);
    const i = Math.floor(t);
    const a = e - r;
    const o = t - i;
    const s = a * a * (3 - 2 * a);
    const cc = o * o * (3 - 2 * o);
    const l = ((r % per) + per) % per;
    const u = (l + 1) % per;
    const d = ((i % per) + per) % per;
    const f = (d + 1) % per;
    const p = lgh(l * 17.0 + per * 3, d * 31.0 + 7);
    const m = lgh(u * 17.0 + per * 3, d * 31.0 + 7);
    const h = lgh(l * 17.0 + per * 3, f * 31.0 + 7);
    const g = lgh(u * 17.0 + per * 3, f * 31.0 + 7);
    return lerp(lerp(p, m, s), lerp(h, g, s), cc);
  };
  const hgt = new Float32Array(n * n);
  for (let e = 0; e < n; e++) {
    for (let t = 0; t < n; t++) {
      const r = t / n;
      const i = e / n;
      const o = sample(r * 6, i * 6, 6);
      const l = sample(r * 12 + 3.1, i * 12 + 1.7, 12);
      const u = sample(r * 24 + 5.3, i * 24 + 4.9, 24);
      const d = o * 0.5 + l * 0.32 + u * 0.18;
      const f = lgh(Math.floor(t * 1.13) & 511, Math.floor(e * 1.13) & 511) - 0.5;
      const p = lgh((t * 2 + 17) & 511, (e * 2 + 31) & 511) - 0.5;
      hgt[e * n + t] = (d - 0.5) * 0.1 + (f * 0.45 + p * 0.28) * 0.72;
    }
  }
  const out = new Uint8Array(n * n * 4);
  for (let e = 0; e < n; e++) {
    const t0 = (e - 1 + n) & 511;
    const n1 = (e + 1) & 511;
    for (let r = 0; r < n; r++) {
      const i0 = (r - 1 + n) & 511;
      const a1 = (r + 1) & 511;
      const cx = (hgt[e * n + a1] - hgt[e * n + i0]) * 1.45;
      const ly = (hgt[n1 * n + r] - hgt[t0 * n + r]) * 1.45;
      const u = Math.sqrt(cx * cx + ly * ly + 1);
      const k = (e * n + r) * 4;
      out[k] = Math.max(0, Math.min(255, Math.round(((-cx / u) * 0.5 + 0.5) * 255)));
      out[k + 1] = Math.max(0, Math.min(255, Math.round(((-ly / u) * 0.5 + 0.5) * 255)));
      out[k + 2] = Math.max(128, Math.min(255, Math.round(((1 / u) * 0.5 + 0.5) * 255)));
      out[k + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(out, n, n, THREE.RGBAFormat);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  return configureTex(tex, false, aniso, true) as THREE.DataTexture;
}

function sidewalkTex(aniso: number): [THREE.DataTexture, THREE.DataTexture] {
  const n = 512;
  const col = new Uint8Array(n * n * 4);
  const mr = new Uint8Array(n * n * 4);
  for (let k = 0; k < n * n; k++) {
    col[k * 4] = 0x1b;
    col[k * 4 + 1] = 0x22;
    col[k * 4 + 2] = 0x30;
    col[k * 4 + 3] = 255;
    mr[k * 4] = 255;
    mr[k * 4 + 1] = 0x76;
    mr[k * 4 + 2] = 255;
    mr[k * 4 + 3] = 255;
  }
  for (let e = 0; e < 8; e++) {
    for (let t = 0; t < 8; t++) {
      const r = lgh(t * 19.0 + 5, e * 23.0 + 11);
      const a = Math.round(28 + r * 14);
      const o = Math.round(72 + (1 - r) * 58);
      for (let y = e * 64 + 2; y < e * 64 + 62; y++) {
        for (let x = t * 64 + 2; x < t * 64 + 62; x++) {
          const k = (y * n + x) * 4;
          col[k] = a;
          col[k + 1] = a + 6;
          col[k + 2] = a + 15;
          mr[k + 1] = o;
        }
      }
    }
  }
  for (let g = 0; g <= n; g += 64) {
    for (let d = -1; d <= 1; d++) {
      const q = g + d;
      if (q < 0 || q >= n) continue;
      for (let z = 0; z < n; z++) {
        for (const k of [(z * n + q) * 4, (q * n + z) * 4]) {
          col[k] = 0x0f;
          col[k + 1] = 0x14;
          col[k + 2] = 0x1e;
        }
      }
    }
  }
  const cTex = new THREE.DataTexture(col, n, n, THREE.RGBAFormat);
  cTex.magFilter = THREE.LinearFilter;
  cTex.minFilter = THREE.LinearMipmapLinearFilter;
  cTex.generateMipmaps = true;

  const rTex = new THREE.DataTexture(mr, n, n, THREE.RGBAFormat);
  rTex.magFilter = THREE.LinearFilter;
  rTex.minFilter = THREE.LinearMipmapLinearFilter;
  rTex.generateMipmaps = true;
  return [
    configureTex(cTex, true, aniso, true) as THREE.DataTexture,
    configureTex(rTex, false, aniso, true) as THREE.DataTexture,
  ];
}

function hazardTex(aniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const c = canvas.getContext('2d')!;
  c.fillStyle = '#161E2E';
  c.fillRect(0, 0, 256, 128);
  c.save();
  c.beginPath();
  c.rect(0, 22, 256, 84);
  c.clip();
  c.fillStyle = '#111722';
  c.fillRect(0, 22, 256, 84);
  c.fillStyle = '#F59E0B';
  for (let e = -128; e < 384; e += 48) {
    c.beginPath();
    c.moveTo(e, 128);
    c.lineTo(e + 24, 128);
    c.lineTo(e + 24 + 92.16, 0);
    c.lineTo(e + 92.16, 0);
    c.closePath();
    c.fill();
  }
  c.restore();
  c.fillStyle = '#2A364D';
  c.fillRect(0, 18, 256, 5);
  c.fillRect(0, 105, 256, 5);
  c.fillStyle = 'rgba(255,255,255,0.22)';
  c.fillRect(0, 23, 256, 2);
  return configureTex(new THREE.CanvasTexture(canvas), true, aniso, true) as THREE.CanvasTexture;
}

function wallRunTex(aniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const r = canvas.getContext('2d')!;
  r.fillStyle = '#09111E';
  r.fillRect(0, 0, 512, 256);
  r.strokeStyle = 'rgba(56,189,248,0.25)';
  r.lineWidth = 3;
  for (let y = 24; y < 256; y += 32) {
    r.beginPath();
    r.moveTo(0, y);
    r.lineTo(512, y);
    r.stroke();
  }
  r.lineWidth = 14;
  r.lineCap = 'round';
  r.lineJoin = 'round';
  for (let e = 0; e < 4; e++) {
    const t = 74 + e * 124;
    r.strokeStyle = e % 2 === 0 ? '#FF4F00' : '#38BDF8';
    r.beginPath();
    r.moveTo(t - 28, 56);
    r.lineTo(t + 28, 128);
    r.lineTo(t - 28, 200);
    r.stroke();
  }
  return configureTex(new THREE.CanvasTexture(canvas), true, aniso, true) as THREE.CanvasTexture;
}

function groundTex(level: ShibuyaLevel, aniso: number): THREE.CanvasTexture {
  const ov = level.overview;
  const b = ov.bounds as Record<string, any>;
  const minX = Number(b.minX);
  const maxX = Number(b.maxX);
  const minZ = Number(b.minZ);
  const maxZ = Number(b.maxZ);
  const c = 2048;
  const sx = c / (maxX - minX);
  const sz = c / (maxZ - minZ);
  const px = (q: XZ) => (q.x - minX) * sx;
  const pz = (q: XZ) => (q.z - minZ) * sz;
  const w = (px4096: number) => px4096 * 0.5;

  const canvas = document.createElement('canvas');
  canvas.width = c;
  canvas.height = c;
  const cv = canvas.getContext('2d')!;
  cv.fillStyle = '#171E29';
  cv.fillRect(0, 0, c, c);

  const strokeLines = (lines: XZ[][], col: string, width: number) => {
    cv.strokeStyle = col;
    cv.lineWidth = width;
    cv.lineCap = 'round';
    cv.lineJoin = 'round';
    cv.beginPath();
    for (const l of lines) {
      if (l.length < 2) continue;
      cv.moveTo(px(l[0]), pz(l[0]));
      for (let i = 1; i < l.length; i++) {
        cv.lineTo(px(l[i]), pz(l[i]));
      }
    }
    cv.stroke();
  };

  const fillPoly = (pts: XZ[], fill: string, stroke: string, sw: number) => {
    if (pts.length < 3) return;
    cv.beginPath();
    cv.moveTo(px(pts[0]), pz(pts[0]));
    for (let i = 1; i < pts.length; i++) {
      cv.lineTo(px(pts[i]), pz(pts[i]));
    }
    cv.closePath();
    cv.fillStyle = fill;
    cv.fill();
    cv.strokeStyle = stroke;
    cv.lineWidth = sw;
    cv.stroke();
  };

  for (const wp of (ov.waterPolygons as any[]) ?? []) {
    fillPoly(ShibuyaLevel.pts(wp.points), '#132E52', '#265891', w(8));
  }
  for (const park of (ov.parks as any[]) ?? []) {
    fillPoly(ShibuyaLevel.pts(park.points), '#1B3B2B', '#2A5E44', w(4));
  }
  const river = ov.river;
  if (river) {
    const rl = [ShibuyaLevel.pts(river.points)];
    strokeLines(rl, '#1A3A63', w(42));
    strokeLines(rl, '#26538A', w(24));
  }
  for (const st of (ov.stations as any[]) ?? []) {
    fillPoly(ShibuyaLevel.pts(st.points), '#222D3D', '#364963', w(3));
  }
  const roads = ov.roads as Record<string, any>;
  const rl = (k: string) => ShibuyaLevel.lines(roads[k]);
  strokeLines(rl('pedestrian'), '#202A3A', w(6));
  strokeLines(rl('local'), '#1D2634', w(11));
  strokeLines(rl('local'), '#283447', w(7));
  strokeLines(rl('secondary'), '#263348', w(17));
  strokeLines(rl('secondary'), '#384862', w(12));
  strokeLines(rl('arterial'), '#2B364A', w(25));
  strokeLines(rl('arterial'), '#445572', w(18));

  const streets = level.streets;
  const poly = streets.scramblePolygon;
  if (Array.isArray(poly) && poly.length >= 3) {
    const pts = ShibuyaLevel.pts(poly);
    cv.beginPath();
    cv.moveTo(px(pts[0]), pz(pts[0]));
    for (let i = 1; i < pts.length; i++) cv.lineTo(px(pts[i]), pz(pts[i]));
    cv.closePath();
    cv.fillStyle = '#3E4E68';
    cv.fill();
  }

  const cws = ((ov.crosswalks ?? streets.crosswalks) as any[]) ?? [];
  for (const cw of cws) {
    const s = cw.start as number[];
    const e = cw.end as number[];
    const ax = px({ x: Number(s[0]), z: Number(s[1]) });
    const az = pz({ x: Number(s[0]), z: Number(s[1]) });
    const bx = px({ x: Number(e[0]), z: Number(e[1]) });
    const bz = pz({ x: Number(e[0]), z: Number(e[1]) });
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 3) continue;
    const ux = dx / len;
    const uz = dz / len;
    const nx = -uz;
    const nz = ux;
    const half = Number(cw.width ?? 9) * sx * 0.48;
    const count = Math.max(8, Math.min(18, Math.round(Number(cw.stripeCount ?? 12))));
    cv.strokeStyle = 'rgba(226,236,248,0.85)';
    cv.lineWidth = Math.max(1.5, (len / count) * 0.45);
    cv.beginPath();
    for (let i = 0; i < count; i++) {
      const f = (i + 0.5) / count;
      const mx = ax + dx * f;
      const mz = az + dz * f;
      cv.moveTo(mx - nx * half, mz - nz * half);
      cv.lineTo(mx + nx * half, mz + nz * half);
    }
    cv.stroke();
  }
  strokeLines(rl('expressway'), '#4A3B1E', w(30));
  strokeLines(rl('expressway'), '#8E6E2B', w(20));

  return configureTex(new THREE.CanvasTexture(canvas), true, aniso, false) as THREE.CanvasTexture;
}
