import * as THREE from 'three';

const SLOTS = 12;
const EXT = 6;

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(a: number, b: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function fract(v: number): number {
  return v - Math.floor(v);
}

function hash21(px: number, py: number): number {
  let x = fract(px * 127.1);
  let y = fract(py * 311.7);
  const d = x * (x + 34.12) + y * (y + 34.12);
  x += d;
  y += d;
  return fract(x * y);
}

function valNoise(px: number, py: number): number {
  const ix = Math.floor(px);
  const iy = Math.floor(py);
  const fx = px - ix;
  const fy = py - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash21(ix, iy);
  const b = hash21(ix + 1, iy);
  const c = hash21(ix, iy + 1);
  const d = hash21(ix + 1, iy + 1);
  return lerp(lerp(a, b, ux), lerp(c, d, ux), uy);
}

function wetSheen(x: number, z: number): number {
  let qx = x * 0.028;
  let qy = z * 0.028;
  let v = valNoise(qx, qy) * 0.44;
  const oct: [number, number, number, number][] = [
    [2.15, 11.3, 7.1, 0.30],
    [2.08, 23.7, 17.9, 0.17],
    [2.12, 5.1, 13.4, 0.09],
  ];
  for (const o of oct) {
    const rx = 0.8 * qx + 0.6 * qy;
    const ry = -0.6 * qx + 0.8 * qy;
    qx = rx * o[0] + o[1];
    qy = ry * o[0] + o[2];
    v += valNoise(qx, qy) * o[3];
  }
  return smoothstep(0.28, 0.78, v);
}

export class GroundBounce {
  private readonly nodes: THREE.Mesh[] = [];
  private readonly mats: THREE.MeshBasicMaterial[] = [];
  private readonly pos: (THREE.Vector3 | null)[] = new Array(SLOTS).fill(null);
  private readonly col: THREE.Color[] = Array.from({ length: SLOTS }, () => new THREE.Color(0, 0, 0));
  private readonly tex: THREE.DataTexture;
  private readonly geo: THREE.PlaneGeometry;
  private cursor = 0;

  constructor(parent: THREE.Object3D) {
    this.tex = GroundBounce.falloffTexture();
    this.geo = new THREE.PlaneGeometry(1, 1);
    this.geo.rotateX(-Math.PI / 2);
    for (let i = 0; i < SLOTS + 2; i++) {
      const m = new THREE.MeshBasicMaterial({
        map: this.tex,
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const n = new THREE.Mesh(this.geo, m);
      n.name = `NeonBounce_${i}`;
      n.visible = false;
      n.frustumCulled = false;
      parent.add(n);
      this.nodes.push(n);
      this.mats.push(m);
    }
    this.reset();
  }

  reset(): void {
    this.cursor = 0;
    for (let i = 0; i < SLOTS; i++) {
      this.pos[i] = null;
    }
  }

  push(x: number, z: number, color: THREE.Color): void {
    const n = this.cursor % SLOTS;
    this.cursor++;
    if (!this.pos[n]) this.pos[n] = new THREE.Vector3();
    this.pos[n]!.set(x, 0, z);
    this.col[n].copy(color);
  }

  pushHex(x: number, z: number, hex: string): void {
    this.push(x, z, new THREE.Color(hex));
  }

  sync(opts: {
    visible: boolean;
    cam: THREE.Vector3;
    hero: THREE.Vector3;
    heroColor: THREE.Color;
    heroPower: number;
    towerPower: number;
    finalePower: number;
    time: number;
  }): void {
    if (!opts.visible) {
      for (const n of this.nodes) n.visible = false;
      return;
    }
    const { cam, hero, heroColor, heroPower, towerPower, finalePower, time } = opts;
    const altAtten = 1 - smoothstep(18, 75, cam.y);
    const boost = 1 + 0.18 * finalePower;

    const place = (
      i: number,
      x: number,
      z: number,
      a: number,
      b: number,
      c: number,
      k: number,
      r: number,
      g: number,
      bl: number,
    ) => {
      const dx = cam.x - x;
      const dz = cam.z - z;
      const dist = Math.sqrt(dx * dx + dz * dz + cam.y * cam.y);
      const vy = Math.max(0, Math.min(1, cam.y / Math.max(dist, 1e-3)));
      const fresnel = Math.pow(Math.max(1 - vy, 1e-4), 3.6);
      const pMask = wetSheen(x, z);
      const wet = lerp(0.10, 0.54, pMask) * (0.14 + 0.86 * fresnel) * (0.12 + 0.88 * altAtten);
      const ripple = 0.93 + 0.07 * Math.sin(x * 4.2 + time * 3.4) * Math.cos(z * 3.9 - time * 2.8);
      let amp = (k / c) * wet * ripple * boost;
      if (amp < 1e-5) {
        this.nodes[i].visible = false;
        return;
      }
      const peak = amp * Math.max(r, g, bl);
      if (peak > 0) amp *= 1 / (1 + peak * 0.55);
      const sx = 2 * EXT * Math.sqrt(c / a);
      const sz = (2 * EXT * Math.sqrt(c)) / b;
      const yaw = Math.atan2(dx, dz);
      const n = this.nodes[i];
      n.visible = true;
      n.position.set(x, 0.045, z);
      n.rotation.y = yaw;
      n.scale.set(sx, 1, sz);
      this.mats[i].color.setRGB(r * amp, g * amp, bl * amp);
      this.mats[i].opacity = 1;
    };

    for (let i = 0; i < SLOTS; i++) {
      const p = this.pos[i];
      if (!p) {
        this.nodes[i].visible = false;
        continue;
      }
      const c = this.col[i];
      place(i, p.x, p.z, 4.6, 0.48, 28, 2.4, c.r, c.g, c.b);
    }

    place(
      SLOTS,
      hero.x,
      hero.z,
      3.8,
      0.62,
      Math.max(0, hero.y) * 4.4 + 8.5,
      heroPower * 0.56,
      heroColor.r,
      heroColor.g,
      heroColor.b,
    );

    if (towerPower > 0.001) {
      const t1 = 0.5 + 0.5 * Math.sin(241.1 * 0.14 + time * 1.6);
      const t2 = 0.5 + 0.5 * Math.cos(260.9 * 0.12 - time * 1.4);
      const r = lerp(lerp(0.08, 0.92, t1), 0.78, t2);
      const g = lerp(lerp(0.28, 0.52, t1), 0.10, t2);
      const b = lerp(lerp(0.88, 0.01, t1), 0.07, t2);
      place(SLOTS + 1, 241.1, 260.9, 1, 1, 260, towerPower * 52, r, g, b);
    } else {
      this.nodes[SLOTS + 1].visible = false;
    }
  }

  dispose(): void {
    this.tex.dispose();
    this.geo.dispose();
    for (const m of this.mats) m.dispose();
  }

  private static falloffTexture(): THREE.DataTexture {
    const n = 192;
    const px = new Uint8Array(n * n * 4);
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const x = (((i + 0.5) / n) * 2 - 1) * EXT;
        const y = (((j + 0.5) / n) * 2 - 1) * EXT;
        const edge = Math.max(Math.abs(x), Math.abs(y));
        const v = (1 / (1 + x * x + y * y)) * (1 - smoothstep(EXT * 0.72, EXT, edge));
        const e = v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
        const b = Math.max(0, Math.min(255, Math.round(e * 255)));
        const k = (j * n + i) * 4;
        px[k] = b;
        px[k + 1] = b;
        px[k + 2] = b;
        px[k + 3] = 255;
      }
    }
    const tex = new THREE.DataTexture(px, n, n, THREE.RGBAFormat);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    tex.needsUpdate = true;
    return tex;
  }
}
