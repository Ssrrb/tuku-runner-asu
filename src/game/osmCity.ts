import * as THREE from 'three';
import { ShibuyaLevel, XZ } from './levelData';
import { MeshBuf, triangulatePolygon } from './meshBuf';

function dnum(v: unknown, fb = 0): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fb;
}

export function mulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t = (t + 1831565813) >>> 0;
    let e = Math.imul(t ^ (t >>> 15), 1 | t);
    e = ((e + Math.imul(e ^ (e >>> 7), 61 | e)) >>> 0) ^ e;
    return ((e ^ (e >>> 14)) >>> 0) / 4294967296.0;
  };
}

export class FacadeTex {
  constructor(
    readonly map: THREE.CanvasTexture,
    readonly emissive: THREE.CanvasTexture,
    readonly roughness: THREE.DataTexture,
  ) {}

  static create(seed: number, kind: 'tower' | 'commercial' | 'low'): FacadeTex {
    const r = mulberry32(seed);
    const size = 1024;
    const cb = document.createElement('canvas');
    cb.width = size;
    cb.height = size;
    const ce = document.createElement('canvas');
    ce.width = size;
    ce.height = size;
    const cr = document.createElement('canvas');
    cr.width = size;
    cr.height = size;

    const s = cb.getContext('2d')!;
    const l = ce.getContext('2d')!;
    const dd = cr.getContext('2d')!;

    dd.fillStyle = '#C2C2C2';
    dd.fillRect(0, 0, size, size);

    const tower = kind === 'tower';
    const commercial = kind === 'commercial';
    const low = kind === 'low';
    s.fillStyle = tower ? '#2E405E' : commercial ? '#3A465C' : '#6A4E42';
    s.fillRect(0, 0, size, size);
    l.fillStyle = low ? '#1C1512' : '#151D2C';
    l.fillRect(0, 0, size, size);

    const f = tower ? 16 : commercial ? 12 : 8;
    const p = tower ? 20 : commercial ? 16 : 12;
    const m = size / f;
    const h = size / p;

    for (let e = 0; e < f; e++) {
      const t = e * m;
      const n = e % 4 === 0;
      s.fillStyle = low ? (n ? '#533B31' : '#5E4438') : n ? '#1A2538' : '#1F2B40';
      s.fillRect(t, 0, n ? 9 : 5, size);
      s.fillStyle = low ? '#8A6352' : '#364A6B';
      s.fillRect(t + (n ? 9 : 5), 0, 2, size);
    }

    for (let e = 0; e < p; e++) {
      const t = e * h;
      const band = tower && (e === 6 || e === 13);
      const lit = tower && (e === 5 || e === 12);
      const c = lit ? 0.82 : tower ? 0.46 : commercial ? 0.36 : 0.34;
      const u = !band && (lit || r() < 0.72);
      const pr = r();
      const g = lit
        ? '#DCEBFF'
        : low
          ? pr < 0.55
            ? '#FFE0A6'
            : '#FFC27A'
          : pr < 0.44
            ? '#CBE2FF'
            : pr < 0.76
              ? '#FFD699'
              : pr < 0.9
                ? '#9AD0FF'
                : '#FFB57A';
      const bh = band ? h * 0.84 : lit ? h * 0.16 : h * 0.26;
      s.fillStyle = band ? '#162033' : tower ? '#1B2A42' : low ? '#7C5A4B' : '#1D293E';
      s.fillRect(0, t, size, bh);
      s.fillStyle = tower ? '#435C82' : low ? '#A17864' : '#354868';
      s.fillRect(0, t + bh - 3, size, 3);
      dd.fillStyle = '#C2C2C2';
      dd.fillRect(0, t, size, bh + 2);

      if (band) {
        s.fillStyle = '#101726';
        for (let y = t + 8; y < t + bh - 6; y += 6) {
          s.fillRect(4, y, 1016, 2);
        }
        continue;
      }

      for (let k = 0; k < f; k++) {
        const ii = k % 4 === 0 ? 11.0 : 7.0;
        const ax = k * m + ii;
        const fy = t + bh + 2;
        const pw = Math.max(8.0, m - ii - 4);
        const vh = Math.max(10.0, h - bh - 5);
        if (tower) {
          const grad = s.createLinearGradient(0, fy, 0, fy + vh);
          grad.addColorStop(0, '#152544');
          grad.addColorStop(0.55, '#20365D');
          grad.addColorStop(1, '#12203A');
          s.fillStyle = grad;
        } else {
          s.fillStyle = low ? '#3E2B24' : '#1D2C45';
        }
        s.fillRect(ax, fy, pw, vh);
        dd.fillStyle = tower ? '#212121' : '#292929';
        dd.fillRect(ax, fy, pw, vh);

        if (pw > 28) {
          const mx = Math.round(ax + pw * 0.5);
          s.fillStyle = '#182336';
          s.fillRect(mx, fy, 2, vh);
          dd.fillStyle = '#B8B8B8';
          dd.fillRect(mx, fy, 2, vh);
        }

        if (u && r() < c) {
          const colHex = tower && !lit && r() < 0.25 ? '#FFD699' : g;
          const alpha = lit ? 0.44 + r() * 0.28 : 0.24 + r() * 0.52;
          const grad = l.createLinearGradient(0, fy, 0, fy + vh);
          const hexToRgba = (hx: string) => {
            const v = parseInt(hx.slice(1), 16);
            return `rgba(${(v >> 16) & 255},${(v >> 8) & 255},${v & 255},${alpha.toFixed(3)})`;
          };
          grad.addColorStop(0, hexToRgba('#F3F8FF'));
          grad.addColorStop(0.22, hexToRgba(colHex));
          grad.addColorStop(0.76, hexToRgba(colHex));
          grad.addColorStop(1, hexToRgba('#202D44'));
          l.fillStyle = grad;
          l.fillRect(ax + 2, fy + 2, pw - 4, vh - 4);

          if (tower && !lit && r() < 0.45) {
            l.fillStyle = 'rgba(8,14,26,0.26)';
            l.fillRect(ax + 2, fy + vh * 0.68, pw - 4, Math.max(3, vh * 0.3));
          }
          if (r() < 0.38) {
            l.fillStyle = 'rgba(7,11,20,0.42)';
            l.fillRect(ax + 2, fy + 2, pw - 4, Math.max(4, vh * (0.24 + r() * 0.25)));
          }
          if (pw > 28) {
            l.fillStyle = 'rgba(0,0,0,0.85)';
            l.fillRect(Math.round(ax + pw * 0.5), fy, 2, vh);
          }
        }
      }
    }

    const rdata = dd.getImageData(0, 0, size, size).data;
    const mr = new Uint8Array(rdata.length);
    for (let k = 0; k < rdata.length; k += 4) {
      mr[k] = 255;
      mr[k + 1] = rdata[k + 1];
      mr[k + 2] = 255;
      mr[k + 3] = 255;
    }

    const configure = <T extends THREE.Texture>(tex: T, srgb: boolean): T => {
      tex.flipY = false;
      tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.anisotropy = 4;
      tex.needsUpdate = true;
      return tex;
    };

    const mapTex = configure(new THREE.CanvasTexture(cb), true);
    const emTex = configure(new THREE.CanvasTexture(ce), true);
    const rTex = new THREE.DataTexture(mr, size, size, THREE.RGBAFormat);
    rTex.magFilter = THREE.LinearFilter;
    rTex.minFilter = THREE.LinearMipmapLinearFilter;
    rTex.generateMipmaps = true;
    configure(rTex, false);

    return new FacadeTex(mapTex, emTex, rTex);
  }

  dispose(): void {
    this.map.dispose();
    this.emissive.dispose();
    this.roughness.dispose();
  }
}

export interface CityWorldHost {
  readonly level: ShibuyaLevel;
  readonly root: THREE.Group;
}

export class OsmCity {
  constructor(private readonly world: CityWorldHost) {}

  get level(): ShibuyaLevel {
    return this.world.level;
  }

  readonly bounds: number[][] = [];
  readonly disposables: Array<{ dispose: () => void }> = [];

  build(): void {
    const towers = new MeshBuf();
    const mids = new MeshBuf();
    const lows = new MeshBuf();
    const crowns = new MeshBuf();
    const beacons: THREE.Vector3[] = [];

    const wallQuad = (
      b: MeshBuf,
      ax: number,
      az: number,
      bx: number,
      bz: number,
      y0: number,
      y1: number,
      nx: number,
      nz: number,
    ) => {
      const n = new THREE.Vector3(nx, 0, nz);
      const useZ = Math.abs(nx) > 0.5;
      const ua = (useZ ? az : ax) / 18;
      const ub = (useZ ? bz : bx) / 18;
      b.quad(
        new THREE.Vector3(ax, y0, az),
        new THREE.Vector3(bx, y0, bz),
        new THREE.Vector3(bx, y1, bz),
        new THREE.Vector3(ax, y1, az),
        n,
        { u0: ua, u1: ub, v0: -y0 / 22, v1: -y1 / 22 },
      );
    };

    const _e1 = new THREE.Vector3();
    const _e2 = new THREE.Vector3();
    const _en = new THREE.Vector3();

    const extrude = (b: MeshBuf, pts0: XZ[], h: number) => {
      const pts = [...pts0];
      if (
        pts.length > 3 &&
        Math.abs(pts[0].x - pts[pts.length - 1].x) < 1e-3 &&
        Math.abs(pts[0].z - pts[pts.length - 1].z) < 1e-3
      ) {
        pts.pop();
      }
      if (pts.length < 3) return;
      let area = 0;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        area += pts[j].x * pts[i].z - pts[i].x * pts[j].z;
      }
      const sg = area >= 0 ? 1.0 : -1.0;
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i];
        const c = pts[(i + 1) % pts.length];
        const dx = c.x - a.x;
        const dz = c.z - a.z;
        const len = Math.hypot(dx, dz);
        if (len < 0.05) continue;
        wallQuad(b, a.x, a.z, c.x, c.z, 0, h, (dz / len) * sg, (-dx / len) * sg);
      }
      const flat: number[] = [];
      for (const q of pts) flat.push(q.x, q.z);
      const tris = triangulatePolygon(flat);
      const base = b.vertexCount;
      const up = new THREE.Vector3(0, 1, 0);
      for (const q of pts) {
        b.vertex(new THREE.Vector3(q.x, h, q.z), up, q.x * 0.04, q.z * 0.04);
      }
      for (let i = 0; i + 2 < tris.length; i += 3) {
        const p0 = pts[tris[i]];
        const p1 = pts[tris[i + 1]];
        const p2 = pts[tris[i + 2]];
        _e1.set(p1.x - p0.x, 0, p1.z - p0.z);
        _e2.set(p2.x - p0.x, 0, p2.z - p0.z);
        _en.crossVectors(_e1, _e2);
        if (_en.y >= 0) {
          b.tri(base + tris[i], base + tris[i + 1], base + tris[i + 2]);
        } else {
          b.tri(base + tris[i], base + tris[i + 2], base + tris[i + 1]);
        }
      }
    };

    for (const o of this.level.buildings) {
      if (o.isGoogleHero === true || o.replacedByHeroArch === true) continue;
      const s = ShibuyaLevel.pts(o.footprint);
      if (s.length < 3) continue;
      const c = Math.max(10.0, Math.min(235.0, dnum(o.height, 22)));
      const hero = o.isHeroSkyscraper === true;
      const style = o.archStyle;
      const target =
        style === 'modern_glass_tower' || hero || c >= 58
          ? towers
          : style === 'commercial_midrise' || c >= 26
            ? mids
            : lows;
      extrude(target, s, c);

      let mnx = 1e9;
      let mxx = -1e9;
      let mnz = 1e9;
      let mxz = -1e9;
      for (const q of s) {
        mnx = Math.min(mnx, q.x);
        mxx = Math.max(mxx, q.x);
        mnz = Math.min(mnz, q.z);
        mxz = Math.max(mxz, q.z);
      }
      const crownH = hero ? 7.4 : c >= 58 ? 4.8 : 2.2;
      this.bounds.push([mnx, mxx, mnz, mxz, c + crownH]);

      const cen = o.center as number[];
      const v = dnum(cen[0]);
      const y = dnum(cen[1]);
      const b = Math.max(3.0, Math.min(14.0, Math.sqrt(dnum(o.area, 250)) * 0.34));
      const fy = dnum(o.facingYaw);

      if (hero) {
        const e = Math.max(8.0, (mxx - mnx) * 0.68);
        const t = Math.max(8.0, (mxz - mnz) * 0.68);
        const a = 3.2;
        const l = 2.6;
        const p = 1.6;
        crowns.box(
          new THREE.Vector3(v, c + a * 0.5, y),
          new THREE.Vector3(Math.min(b * 1.45, e), a, Math.min(b * 1.25, t)),
          fy,
        );
        const u = Math.min(b * 1.05, e * 0.72);
        const d = Math.min(b * 0.92, t * 0.72);
        crowns.box(new THREE.Vector3(v, c + a + l * 0.5, y), new THREE.Vector3(u, l, d), fy);
        crowns.box(
          new THREE.Vector3(v, c + a + l + p * 0.5, y),
          new THREE.Vector3(u * 0.48, p, d * 0.48),
          fy,
        );
        const sw = Math.min(b * 1.56, e * 1.04);
        const cw = Math.min(b * 1.36, t * 1.04);
        const ce = Math.cos(fy);
        const se = Math.sin(fy);
        const rot = (lx: number, ly: number, lz: number) =>
          new THREE.Vector3(v + lx * ce + lz * se, ly, y - lx * se + lz * ce);
        for (const k of [-1.0, 1.0]) {
          crowns.box(rot(0, c + a + 0.15, k * cw * 0.5), new THREE.Vector3(sw, 0.55, 0.55), fy);
          crowns.box(rot(k * sw * 0.5, c + a + 0.15, 0), new THREE.Vector3(0.55, 0.55, cw), fy);
        }
        const w = u * 0.46;
        const tt = d * 0.46;
        const oy = c + a + l + 0.55;
        for (const ex of [-1.0, 1.0]) {
          for (const ez of [-1.0, 1.0]) {
            beacons.push(rot(ex * w, oy, ez * tt));
          }
        }
      } else {
        crowns.box(new THREE.Vector3(v, c + crownH * 0.5, y), new THREE.Vector3(b, crownH, b * 0.85), fy);
      }

      const C = hero ? 1.65 : c >= 58 ? 1.15 : 0.72;
      for (let e = 0; e < s.length; e++) {
        const t = s[e];
        const n = s[(e + 1) % s.length];
        const dx = n.x - t.x;
        const dz = n.z - t.z;
        const len = Math.hypot(dx, dz);
        if (len < 1.2) continue;
        crowns.box(
          new THREE.Vector3((t.x + n.x) * 0.5, c + C * 0.5, (t.z + n.z) * 0.5),
          new THREE.Vector3(0.42, C, len + 0.18),
          Math.atan2(dx, dz),
        );
      }
      if (!hero && c >= 55) beacons.push(new THREE.Vector3(v, c + crownH + 0.65, y));
    }

    const tw = FacadeTex.create(14598366 + 11, 'tower');
    const cm = FacadeTex.create(14598366 + 23, 'commercial');
    const lo = FacadeTex.create(14598366 + 37, 'low');
    this.disposables.push(tw, cm, lo);

    const makeMat = (t: FacadeTex, base: string, em: string, ei: number, metal: number) => {
      const m = new THREE.MeshStandardMaterial({
        color: new THREE.Color(base),
        map: t.map,
        emissive: new THREE.Color(em),
        emissiveMap: t.emissive,
        emissiveIntensity: ei,
        roughness: 1.0,
        roughnessMap: t.roughness,
        metalness: metal,
        side: THREE.DoubleSide,
      });
      this.disposables.push(m);
      return m;
    };

    const addBuf = (b: MeshBuf, m: THREE.Material, name: string) => {
      if (b.isEmpty) return;
      const geo = b.build();
      this.disposables.push(geo);
      const mesh = new THREE.Mesh(geo, m);
      mesh.name = name;
      this.world.root.add(mesh);
    };

    addBuf(towers, makeMat(tw, '#9AB4DC', '#A8CEFF', 0.78, 0.3), 'OsmAsuncionTowers');
    addBuf(mids, makeMat(cm, '#A8B7CC', '#FFE2B3', 0.68, 0.22), 'OsmAsuncionMidrise');
    addBuf(lows, makeMat(lo, '#D6B298', '#FFD494', 0.65, 0.1), 'OsmAsuncionBlocks');

    const crownMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#3B2A26'),
      roughness: 0.74,
      metalness: 0.22,
      emissive: new THREE.Color('#140E0C'),
      emissiveIntensity: 1.0,
      side: THREE.DoubleSide,
    });
    this.disposables.push(crownMat);
    addBuf(crowns, crownMat, 'OsmRooftopCrowns');

    if (beacons.length > 0) {
      const geo = new THREE.SphereGeometry(0.62, 10, 8);
      const mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color('#FF2222'),
        emissive: new THREE.Color('#FF1E1E'),
        emissiveIntensity: 4.2,
        roughness: 0.2,
      });
      const im = new THREE.InstancedMesh(geo, mat, beacons.length);
      im.name = 'SkyscraperAviationBeacons';
      const dummy = new THREE.Matrix4();
      for (let i = 0; i < beacons.length; i++) {
        dummy.makeTranslation(beacons[i].x, beacons[i].y, beacons[i].z);
        im.setMatrixAt(i, dummy);
      }
      im.instanceMatrix.needsUpdate = true;
      im.computeBoundingSphere();
      this.world.root.add(im);
      this.disposables.push(geo, mat);
    }
  }
}
