import * as THREE from 'three';
import { GlbLibrary } from './glbLibrary';

function dnum(v: unknown, fb = 0): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fb;
}

function ss(a: number, b: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

interface CurtainLane {
  lane: number;
  minX: number;
  maxX: number;
  rail: THREE.MeshBasicMaterial;
  chev: THREE.MeshBasicMaterial;
  chevTex: THREE.DataTexture;
  nodes: THREE.Mesh[];
  alpha: number;
}

const LANE_BOUNDS = [
  { minX: -5.45, maxX: -1.8, cx: -3.625, w: 3.65 },
  { minX: -1.8, maxX: 1.8, cx: 0.0, w: 3.6 },
  { minX: 1.8, maxX: 5.45, cx: 3.625, w: 3.65 },
] as const;

export class NeonArchRig {
  private constructor(
    readonly index: number,
    readonly s: number,
    readonly x: number,
    readonly groundY: number,
    readonly z: number,
    readonly yaw: number,
    readonly jp: boolean,
  ) {}

  orangeColor!: THREE.Color;
  cyanColor!: THREE.Color;
  crestColor!: THREE.Color;
  orangeMat: THREE.MeshStandardMaterial | null = null;
  cyanMat: THREE.MeshStandardMaterial | null = null;
  crestMat: THREE.MeshStandardMaterial | null = null;
  glassMat: THREE.MeshStandardMaterial | null = null;
  readonly lanes: CurtainLane[] = [];
  readonly disposables: Array<{ dispose: () => void }> = [];

  lit = false;
  flash = 0;
  ignite = 0;

  get rightX(): number {
    return -Math.cos(this.yaw);
  }
  get rightZ(): number {
    return Math.sin(this.yaw);
  }
  get fwdX(): number {
    return Math.sin(this.yaw);
  }
  get fwdZ(): number {
    return Math.cos(this.yaw);
  }

  private static sharedPlane: THREE.PlaneGeometry | null = null;
  private static curtainTexCache = new Map<boolean, { rails: THREE.DataTexture; chev: THREE.DataTexture }>();

  static build(
    props: THREE.Object3D,
    parent: THREE.Object3D,
    r: Record<string, any>,
    index: number,
  ): NeonArchRig | null {
    const t = GlbLibrary.template(props, 'NeonSlideArch');
    if (!t) return null;
    const p = r.pos as number[];
    const gy = r.groundY != null ? dnum(r.groundY) : dnum(p[1]);
    const yaw = dnum(r.yaw);
    const jp = r.style === 'torii_neon_jp' || r.crestNodeName === 'NeonArch_CrestJP';
    const rig = new NeonArchRig(index, dnum(r.s), dnum(p[0]), gy, dnum(p[2]), yaw, jp);

    t.position.set(rig.x, gy, rig.z);
    t.rotation.y = yaw + Math.PI;
    const enCrest = t.getObjectByName('NeonArch_CrestEN');
    const jpCrest = t.getObjectByName('NeonArch_CrestJP');
    if (enCrest) enCrest.visible = !jp;
    if (jpCrest) jpCrest.visible = jp;

    rig.cyanColor = new THREE.Color(jp ? '#00C8FF' : '#00E5FF');
    rig.orangeColor = new THREE.Color(jp ? '#FF6200' : '#FF3D00');
    rig.crestColor = new THREE.Color(jp ? '#FFB300' : '#FF3D00');

    const mat = (name: string, rough = 0.16, metal = 0.06): THREE.MeshStandardMaterial => {
      const n = t.getObjectByName(name) as THREE.Mesh | undefined;
      const orig = n?.isMesh ? (Array.isArray(n.material) ? n.material[0] : n.material) : null;
      const m = orig ? GlbLibrary.clonePbr(orig) : new THREE.MeshStandardMaterial();
      m.map = null;
      m.emissiveMap = null;
      m.roughness = rough;
      m.metalness = metal;
      m.emissiveIntensity = 1;
      if (n?.isMesh) n.material = m;
      rig.disposables.push(m);
      return m;
    };

    rig.orangeMat = mat('NeonArch_PlasmaOrange');
    rig.cyanMat = mat('NeonArch_PlasmaCyan');
    rig.crestMat = mat(jp ? 'NeonArch_CrestJP' : 'NeonArch_CrestEN', 0.16, 0.08);
    rig.glassMat = mat('NeonArch_GlassShell', 0.08, 0.12);
    rig.glassMat.color.set('#DCEEFF');
    rig.glassMat.opacity = 0.22;
    rig.glassMat.transparent = true;
    parent.add(t);

    if (!NeonArchRig.sharedPlane) {
      NeonArchRig.sharedPlane = new THREE.PlaneGeometry(1, 1.32);
    }
    const geo = NeonArchRig.sharedPlane;
    let texPair = NeonArchRig.curtainTexCache.get(jp);
    if (!texPair) {
      texPair = NeonArchRig.curtainTextures(jp);
      NeonArchRig.curtainTexCache.set(jp, texPair);
    }

    for (let k = 0; k < 3; k++) {
      const lb = LANE_BOUNDS[k];
      const cx = rig.x + rig.rightX * lb.cx;
      const cz = rig.z + rig.rightZ * lb.cx;
      const chevTex = texPair.chev.clone();
      chevTex.needsUpdate = true;
      chevTex.repeat.set(2, 2.1);

      const railMat = new THREE.MeshBasicMaterial({
        map: texPair.rails,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const chevMat = new THREE.MeshBasicMaterial({
        map: chevTex,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      });

      const n1 = new THREE.Mesh(geo, railMat);
      n1.name = `NeonArchLaserCurtain_${index}_${k}`;
      n1.position.set(cx, gy + 1.84, cz);
      n1.rotation.y = yaw + Math.PI;
      n1.scale.set(lb.w, 1, 1);

      const n2 = new THREE.Mesh(geo, chevMat);
      n2.name = `NeonArchLaserChevrons_${index}_${k}`;
      n2.position.set(cx, gy + 1.84, cz);
      n2.rotation.y = yaw + Math.PI;
      n2.scale.set(lb.w, 1, 1);

      parent.add(n1, n2);
      rig.disposables.push(chevTex, railMat, chevMat);
      rig.lanes.push({
        lane: k - 1,
        minX: lb.minX,
        maxX: lb.maxX,
        rail: railMat,
        chev: chevMat,
        chevTex,
        nodes: [n1, n2],
        alpha: 1,
      });
    }

    rig.apply(0, 0);
    return rig;
  }

  apply(r: number, n: number): void {
    r = Math.max(0, Math.min(1, r));
    const f = Math.max(0, Math.min(1, this.flash));
    const lerpColor = (m: THREE.MeshStandardMaterial | null, darkHex: string, col: THREE.Color, t: number, emK: number) => {
      if (!m) return;
      m.color.set(darkHex).lerp(col, Math.max(0, Math.min(1, t)));
      m.emissive.copy(col);
      m.emissiveIntensity = emK;
    };

    lerpColor(this.orangeMat, '#2A1A14', this.orangeColor, 0.28 + r * 0.72, 0.42 + n * 0.16 + (2.15 - (0.42 + n * 0.16)) * r + f * 0.45);
    lerpColor(this.cyanMat, '#122436', this.cyanColor, 0.28 + r * 0.72, 0.36 + n * 0.14 + (2.05 - (0.36 + n * 0.14)) * r + f * 0.4);
    lerpColor(this.crestMat, '#2A1F18', this.crestColor, 0.32 + r * 0.68, 0.45 + n * 0.12 + (2.35 - (0.45 + n * 0.12)) * r + f * 0.45);

    if (this.glassMat) {
      this.glassMat.opacity = 0.18 + (0.24 - 0.18) * r + f * 0.06;
      this.glassMat.emissive.set('#60A5FA');
      this.glassMat.emissiveIntensity = 0.04 + (0.18 - 0.04) * r + f * 0.14;
    }
  }

  sync(
    dt: number,
    time: number,
    heroS: number,
    finale: boolean,
    portalDone: boolean,
    mapsMorph: number,
    cars: ReadonlyArray<{ x: number; z: number }>,
  ): void {
    const a = this.s - heroS;
    if (finale) {
      this.lit = true;
      this.flash = 0;
      this.ignite = 1;
    } else {
      if (portalDone) this.lit = true;
      if (this.flash > 0) this.flash = Math.max(0, this.flash - dt * 2.1);
      const pre = a <= 35 ? Math.max(0, Math.min(1, 1 - Math.max(0, a) / 35)) : 0;
      const target = this.lit ? 1.0 : pre * 0.85;
      this.ignite += (target - this.ignite) * Math.max(0.12, Math.min(1, dt * 8));
      if (a < 0 && a > -45 && !this.lit && mapsMorph > 0.35) {
        this.lit = true;
        this.ignite = 1;
      }
    }
    const pulse = 0.5 + 0.5 * Math.sin(time * 4.4 - this.index * 1.3);
    this.apply(this.ignite, pulse);

    const want = [1.0, 1.0, 1.0];
    for (const c of cars) {
      const dx = c.x - this.x;
      const dz = c.z - this.z;
      if (dx * dx + dz * dz > 324) continue;
      const along = Math.abs(dx * this.fwdX + dz * this.fwdZ);
      if (along >= 6.2) continue;
      const lat = dx * this.rightX + dz * this.rightZ;
      const u = along <= 4.1 ? 0.0 : ss(4.1, 6.2, along);
      for (let k = 0; k < 3; k++) {
        const l = this.lanes[k];
        if (lat + 1.35 >= l.minX && lat - 1.35 <= l.maxX && u < want[k]) want[k] = u;
      }
    }

    const ig = Math.max(0, Math.min(1.15, this.ignite * 0.7 + this.flash * 0.45));
    for (let k = 0; k < 3; k++) {
      const l = this.lanes[k];
      const w = want[k];
      if (dt <= 0 || w === 0) {
        l.alpha = w;
      } else {
        const rate = Math.max(0, Math.min(1, dt * (w < l.alpha ? 28 : 12)));
        l.alpha += (w - l.alpha) * rate;
        if (Math.abs(l.alpha - w) < 0.01) l.alpha = w;
      }
      const pulseL = 0.88 + 0.12 * Math.sin(time * 5.2 + l.lane * 1.1);
      const boost = 1.08 + ig * 0.46;
      const alphaK = Math.max(0, Math.min(0.86 / 0.92, l.alpha * (0.64 + 0.22 * ig) * pulseL));
      for (const m of [l.rail, l.chev]) {
        m.color.setRGB(boost, boost, boost);
        m.opacity = alphaK;
      }
      l.chevTex.offset.y = ((time * 1.35 + l.lane * 0.14) % 1.0);
      const show = l.alpha > 0.008 && mapsMorph > 0.03;
      for (const nd of l.nodes) nd.visible = show;
    }
  }

  reset(): void {
    this.lit = false;
    this.flash = 0;
    this.ignite = 0;
    for (const l of this.lanes) l.alpha = 1;
  }

  igniteNow(): void {
    this.lit = true;
    this.flash = 1;
    this.ignite = 1;
  }

  dispose(): void {
    for (const d of this.disposables) d.dispose();
  }

  private static curtainTextures(jp: boolean): { rails: THREE.DataTexture; chev: THREE.DataTexture } {
    const a = new THREE.Color(jp ? '#1E88FF' : '#00D4FF');
    const b = new THREE.Color(jp ? '#FF6200' : '#FF3D00');
    const enc = (v: number) => {
      v = Math.max(0, Math.min(1, v));
      const s = v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
      return Math.max(0, Math.min(255, Math.round(s * 255)));
    };

    const w = 64;
    const h = 128;
    const railsPx = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y++) {
      const v = 1 - (y + 0.5) / h;
      const bottom = 1 - ss(0, 0.11, v);
      const top = ss(0.89, 1, v);
      const rl = Math.max(bottom, top * 0.85);
      const scan = 0.72 + 0.28 * Math.sin(v * 56);
      const k = Math.max(0, Math.min(1, bottom * 0.88));
      let r = a.r + (b.r - a.r) * k;
      let g = a.g + (b.g - a.g) * k;
      let bl = a.b + (b.b - a.b) * k;
      const wk = Math.max(0, Math.min(0.18, bottom * 0.12));
      r += (1.0 - r) * wk;
      g += (0.92 - g) * wk;
      bl += (0.78 - bl) * wk;
      for (let x = 0; x < w; x++) {
        const u = (x + 0.5) / w;
        const edge = ss(0, 0.055, u) * (1 - ss(0.945, 1, u));
        const dens = (0.14 + 0.78 * rl) * scan * edge;
        const o = (y * w + x) * 4;
        railsPx[o] = enc(r);
        railsPx[o + 1] = enc(g);
        railsPx[o + 2] = enc(bl);
        railsPx[o + 3] = Math.round(Math.max(0, Math.min(1, dens)) * 255);
      }
    }

    const cw = 64;
    const ch = 64;
    const chevPx = new Uint8Array(cw * ch * 4);
    for (let y = 0; y < ch; y++) {
      const gy = (1 - (y + 0.5) / ch) - 0.5;
      for (let x = 0; x < cw; x++) {
        const gx = (x + 0.5) / cw - 0.5;
        const d = Math.abs(gy - Math.abs(gx) * 0.68);
        const c = 1 - ss(0.035, 0.115, d);
        const k = Math.max(0, Math.min(1, c * 0.78));
        const o = (y * cw + x) * 4;
        chevPx[o] = enc(a.r + (b.r - a.r) * k);
        chevPx[o + 1] = enc(a.g + (b.g - a.g) * k);
        chevPx[o + 2] = enc(a.b + (b.b - a.b) * k);
        chevPx[o + 3] = Math.round(0.48 * c * 0.86 * 255);
      }
    }

    const mk = (px: Uint8Array, tw: number, th: number, repeat: boolean) => {
      const tex = new THREE.DataTexture(px, tw, th, THREE.RGBAFormat);
      tex.flipY = true;
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.magFilter = THREE.LinearFilter;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.generateMipmaps = true;
      tex.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
      tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
      tex.needsUpdate = true;
      return tex;
    };

    return {
      rails: mk(railsPx, w, h, false),
      chev: mk(chevPx, cw, ch, true),
    };
  }
}
