import * as THREE from 'three';
import { AoKanbanFace } from './aokanban';
import { GlbLibrary } from './glbLibrary';
import { ShibuyaLevel } from './levelData';
import { MediaScreen } from './mediaScreen';
import { MeshBuf } from './meshBuf';
import { NeonArchRig } from './neonArch';
import { WorldTextures } from './worldTextures';

function dnum(v: unknown, fb = 0): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fb;
}

const SIGN_TEXTS = ['NEON', 'NEON SCRAMBLE', 'ネオン', 'ネオンスクランブル', 'ネオン・スクランブル'];
const SIGN_PALETTE = ['#FF4F00', '#4285F4', '#EA4335', '#FBBC05', '#34A853', '#38BDF8'];

export interface GlowProp {
  core: boolean;
  material: THREE.MeshStandardMaterial;
  baseEmissive: THREE.Color;
  litScale: number;
  letterIndex: number;
  lit: boolean;
  glow: number;
  flash: number;
  color: THREE.Color;
  setLit: (v: boolean, pulse?: number) => void;
}

export function createGlowProp(
  material: THREE.MeshStandardMaterial,
  baseEmissive: THREE.Color,
  opts?: { litScale?: number; letterIndex?: number; core?: boolean; color?: THREE.Color },
): GlowProp {
  const gp: GlowProp = {
    core: opts?.core ?? false,
    material,
    baseEmissive: baseEmissive.clone(),
    litScale: opts?.litScale ?? 2.2,
    letterIndex: opts?.letterIndex ?? -1,
    lit: false,
    glow: 0,
    flash: 0,
    color: opts?.color ? opts.color.clone() : new THREE.Color(0.0, 0.5, 1.0),
    setLit(v: boolean, pulse = 1.0) {
      gp.lit = v;
      const k = v ? gp.litScale * pulse : 1.0;
      gp.material.emissive.copy(gp.baseEmissive);
      gp.material.emissiveIntensity = k;
    },
  };
  return gp;
}

export interface RingProp {
  node: THREE.Object3D;
  glow: GlowProp;
  data: Record<string, any>;
}

export class NeonSign {
  lit = false;
  flash = 0;
  glow = 0.08;

  constructor(
    readonly routeS: number,
    readonly material: THREE.MeshStandardMaterial,
    readonly neon: THREE.Color,
    readonly pos: THREE.Vector3,
  ) {}

  apply(time: number, index: number): void {
    const litF = Math.max(0, Math.min(1, (this.glow - 0.14) / 0.48));
    const f = 0.95 + 0.05 * Math.sin(time * 7 + index * 2.1);
    const k = (1.2 + 1.4 * this.glow) * f * 0.6;
    const lr = (this.neon.r * 0.75 + 0.25 * Math.min(1, this.neon.r)) * k;
    const lg = (this.neon.g * 0.75 + 0.25 * Math.min(1, this.neon.g)) * k;
    const lb = (this.neon.b * 0.75 + 0.25 * Math.min(1, this.neon.b)) * k;
    const dr = 0.055;
    const dg = 0.081;
    const db = 0.133;
    this.material.emissive.setRGB(
      dr + (lr - dr) * litF,
      dg + (lg - dg) * litF,
      db + (lb - db) * litF,
    );
    this.material.emissiveIntensity = 1;
  }
}

export interface GlbWorldHost {
  readonly level: ShibuyaLevel;
  readonly root: THREE.Group;
  readonly rings: RingProp[];
  readonly pinGates: GlowProp[];
  readonly archRigs: NeonArchRig[];
  readonly googleLetters: GlowProp[];
  beaconMat: THREE.MeshStandardMaterial | null;
  araiMat: THREE.MeshStandardMaterial | null;
  inScramblePlaza: (x: number, z: number) => boolean;
  insideBuilding: (x: number, z: number, pad: number) => boolean;
}

export class GlbWorld {
  constructor(
    private readonly world: GlbWorldHost,
    private readonly lib: GlbLibrary,
  ) {}

  get level(): ShibuyaLevel {
    return this.world.level;
  }
  get ref(): THREE.Group {
    return this.world.root;
  }

  rooftop = new THREE.Vector3(242.89, 22, 257.3);
  media: MediaScreen | null = null;
  readonly signs: NeonSign[] = [];
  readonly colliders: number[][] = [];
  readonly disposables: Array<{ dispose: () => void }> = [];

  private signFaces: { signs: any[]; slots: THREE.Matrix4[] } | null = null;
  private tower: THREE.Object3D | null = null;

  private boxCollider(x: number, z: number, yaw: number, hx: number, hz: number, y0: number, y1: number): void {
    const c = Math.abs(Math.cos(yaw));
    const sn = Math.abs(Math.sin(yaw));
    const ex = c * hx + sn * hz;
    const ez = sn * hx + c * hz;
    this.colliders.push([x - ex, x + ex, y0, y1, z - ez, z + ez]);
  }

  build(): void {
    this.googleTower();
    this.heroArchitecture();
    this.streetProps();
    this.pinGates();
    this.boostRings();
    this.slideArches();
  }

  buildSignFaces(): void {
    const sf = this.signFaces;
    const t = GlbLibrary.template(this.lib.props, 'AoKanbanSign');
    if (!sf || !t) return;
    const face = GlbLibrary.meshNodes(t).filter((e) => e.node.name === 'AoKanban_SignFace');
    if (face.length === 0) return;
    const { node, rel } = face[0];
    const tmp = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scale = new THREE.Vector3();

    for (let i = 0; i < sf.signs.length && i < sf.slots.length; i++) {
      const tex = AoKanbanFace.create(sf.signs[i] as Record<string, any>);
      const m = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: tex,
        emissive: 0xffffff,
        emissiveMap: tex,
        emissiveIntensity: 0.78,
        roughness: 0.36,
        metalness: 0.08,
        side: THREE.DoubleSide,
      });
      this.disposables.push(tex, m);
      tmp.multiplyMatrices(sf.slots[i], rel);
      tmp.decompose(pos, quat, scale);
      const mesh = new THREE.Mesh(node.geometry, m);
      mesh.name = `AoKanbanFace_${i}`;
      mesh.position.copy(pos);
      mesh.quaternion.copy(quat);
      mesh.scale.copy(scale);
      this.ref.add(mesh);
    }
  }

  buildSigns(): void {
    const props = this.level.route.streetProps as Record<string, any>;
    const shopfrontBlocks = ((this.level.meta.heroArchSlots as any)?.shopfrontBlocks ?? []) as any[];
    const hosts = new Map<string, Record<string, any>>();
    for (const b of shopfrontBlocks) {
      hosts.set(String(b.id), b);
    }

    const textFor = (t: unknown, i: number) =>
      typeof t === 'string' && SIGN_TEXTS.includes(t) ? t : SIGN_TEXTS[i % SIGN_TEXTS.length];

    const signMat = (tex: THREE.Texture) => {
      const m = new THREE.MeshStandardMaterial({
        color: new THREE.Color().setRGB(0.032, 0.048, 0.088),
        emissive: 0xffffff,
        emissiveMap: tex,
        emissiveIntensity: 1,
        roughness: 0.3,
        metalness: 0.1,
        side: THREE.DoubleSide,
      });
      this.disposables.push(m);
      return m;
    };

    const blade = new MeshBuf();
    const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    blade.quad(v(0.12, -0.5, 0.5), v(0.12, -0.5, -0.5), v(0.12, 0.5, -0.5), v(0.12, 0.5, 0.5), v(1, 0, 0), {
      u0: 0,
      u1: 1,
      v0: 1,
      v1: 0,
    });
    blade.quad(v(-0.12, -0.5, -0.5), v(-0.12, -0.5, 0.5), v(-0.12, 0.5, 0.5), v(-0.12, 0.5, -0.5), v(-1, 0, 0), {
      u0: 0,
      u1: 1,
      v0: 1,
      v1: 0,
    });
    for (const sz of [-0.5, 0.5]) {
      blade.quad(v(-0.12, -0.5, sz), v(0.12, -0.5, sz), v(0.12, 0.5, sz), v(-0.12, 0.5, sz), v(0, 0, sz * 2), {
        u0: 0.01,
        u1: 0.02,
        v0: 0.01,
        v1: 0.02,
      });
    }
    blade.quad(v(-0.12, 0.5, -0.5), v(0.12, 0.5, -0.5), v(0.12, 0.5, 0.5), v(-0.12, 0.5, 0.5), v(0, 1, 0), {
      u0: 0.01,
      u1: 0.02,
      v0: 0.01,
      v1: 0.02,
    });
    const bladeGeo = blade.build();
    this.disposables.push(bladeGeo);
    const bracketBuf = new MeshBuf();

    const blades = (props.bladeSigns ?? []) as Record<string, any>[];
    for (let r = 0; r < blades.length; r++) {
      const t = blades[r];
      const a = Math.max(4.0, Math.min(9.6, dnum(t.height, 6.4)));
      const u = Math.max(1.0, Math.min(1.8, dnum(t.width, 1.4)));
      const d = (t.wallPoint ?? t.pos) as number[];
      const f = (t.wallNormal as number[] | undefined) ?? [
        Math.sin(dnum(t.yaw)),
        0,
        Math.cos(dnum(t.yaw)),
      ];
      const nx = dnum(f[0]);
      const nz = dnum(f[2]);
      const p = Math.atan2(nx, nz);
      let m = 0.16;
      const h = hosts.get(String(t.hostId));
      if (h) {
        if (h.nodeName === 'ShibuyaShopfrontBlockA') {
          const hp = h.pos as number[];
          const e = dnum(d[0]) - dnum(hp[0]);
          const z = dnum(d[2]) - dnum(hp[2]);
          m = e * Math.cos(dnum(h.yaw)) - z * Math.sin(dnum(h.yaw)) < 0 ? 1.24 : 0.16;
        } else {
          m = 0.8;
        }
      }
      const g =
        t.id === 'blade_46'
          ? 24.4
          : t.id === 'blade_47'
            ? 22.8
            : t.id === 'blade_74'
              ? 43.3
              : dnum(d[1]);
      const y = m + u * 0.5;
      const text = textFor(t.text, r);
      const color = new THREE.Color((t.accent as string | undefined) ?? SIGN_PALETTE[r % SIGN_PALETTE.length]);
      const mat = signMat(WorldTextures.bladeSign(text));
      const mesh = new THREE.Mesh(bladeGeo, mat);
      mesh.name = String(t.id ?? 'blade');
      mesh.position.set(dnum(d[0]) + nx * y, g, dnum(d[2]) + nz * y);
      mesh.rotation.y = p;
      mesh.scale.set(1, a, u);
      this.ref.add(mesh);

      const cy = Math.cos(p);
      const sy = Math.sin(p);
      for (const e of [-1.0, 1.0]) {
        const len = m + 0.354;
        const off = -0.35 + len * 0.5;
        const lx = 0.0;
        const lz = off;
        bracketBuf.box(
          new THREE.Vector3(dnum(d[0]) + lx * cy + lz * sy, g + e * a * 0.34, dnum(d[2]) - lx * sy + lz * cy),
          new THREE.Vector3(0.12, 0.14, len),
          p,
        );
      }

      const s = new NeonSign(
        dnum(t.routeS, dnum(t.s)),
        mat,
        color,
        new THREE.Vector3(dnum(d[0]) + nx * y, g, dnum(d[2]) + nz * y),
      );
      s.apply(0, r);
      this.signs.push(s);
    }

    const bills = (props.wallBillboards ?? []) as Record<string, any>[];
    let wideIdx = 0;
    let tallIdx = 0;
    for (const t of bills) {
      const tall = t.nodeName === 'NeonBillboardTall';
      const e = tall ? tallIdx++ : wideIdx++;
      const tpl = GlbLibrary.template(this.lib.arch, tall ? 'NeonBillboardTall' : 'NeonBillboardWide');
      if (!tpl) continue;
      const aW = tall ? 4.34 : 12.08;
      const oH = tall ? 11.5 : 5.2;
      const r = (t.wallPoint ?? t.pos) as number[];
      const c = (t.wallNormal as number[] | undefined) ?? [
        Math.sin(dnum(t.yaw)),
        0,
        Math.cos(dnum(t.yaw)),
      ];
      const l = Math.atan2(dnum(c[0]), dnum(c[2]));
      const u = Math.max(2.5, Math.min(16.0, dnum(t.width, aW)));
      const d = Math.max(3.0, Math.min(14.0, dnum(t.height, oH)));
      const h = hosts.get(String(t.hostId));
      const b = !h ? 0.0 : h.nodeName === 'ShibuyaShopfrontBlockA' ? 0.72 : 1.12;
      const sY = t.id === 'billboard_29' ? 22.6 : dnum(r[1]);
      const x = t.id === 'billboard_40' ? 0.32 : 1.0;

      tpl.position.set(dnum(r[0]) + dnum(c[0]) * b, sY - d * 0.5, dnum(r[2]) + dnum(c[2]) * b);
      tpl.rotation.y = l;
      tpl.scale.set(u / aW, d / oH, x);

      const text = textFor(t.text, e);
      const tex = tall ? WorldTextures.tallBillboard(text) : WorldTextures.wideBillboard(text, e);
      const mat = signMat(tex);
      const screen = tpl.getObjectByName(tall ? 'NeonBillboardTall_ScreenSurface' : 'NeonBillboardWide_ScreenSurface') as
        | THREE.Mesh
        | undefined;
      if (screen?.isMesh) {
        screen.material = mat;
      }
      this.ref.add(tpl);

      const color = new THREE.Color(
        (t.accent as string | undefined) ?? SIGN_PALETTE[(e + (tall ? 2 : 0)) % SIGN_PALETTE.length],
      );
      const tt = b + (tall ? 0.73 : 0.76) * x;
      const s = new NeonSign(
        dnum(t.routeS, dnum(t.s)),
        mat,
        color,
        new THREE.Vector3(dnum(r[0]) + dnum(c[0]) * tt, sY, dnum(r[2]) + dnum(c[2]) * tt),
      );
      s.apply(0, e);
      this.signs.push(s);
    }

    if (!bracketBuf.isEmpty) {
      const geo = bracketBuf.build();
      const mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color('#1B2434'),
        roughness: 0.48,
        metalness: 0.74,
      });
      const m = new THREE.Mesh(geo, mat);
      m.name = 'KanjiBladeBrackets';
      this.ref.add(m);
      this.disposables.push(geo, mat);
    }
  }

  updateSigns(
    heroS: number,
    dt: number,
    time: number,
    opts?: { finale?: boolean; reset?: boolean },
  ): NeonSign[] {
    const finale = opts?.finale ?? false;
    const reset = opts?.reset ?? false;
    const ignited: NeonSign[] = [];
    for (let i = 0; i < this.signs.length; i++) {
      const e = this.signs[i];
      const n = e.routeS - heroS;
      if (finale) {
        e.lit = true;
        e.flash = 0;
        e.glow = 1.15;
      } else if (reset && n > 38) {
        e.lit = false;
        e.flash = 0;
        e.glow = 0.08;
      } else if (n <= 38) {
        if (e.lit) {
          if (e.flash > 0) {
            e.flash = Math.max(0, e.flash - dt * 3.8);
            e.glow = 1.08 + (1.46 - 1.08) * e.flash;
          } else if (e.glow < 1.05) {
            e.glow = 1.08;
          }
        } else {
          e.lit = true;
          e.flash = 1;
          e.glow = 1.46;
          if (n > -18) ignited.push(e);
        }
      }
      e.apply(time, i);
    }
    return ignited;
  }

  private googleTower(): void {
    const slot = (this.level.meta.heroArchSlots as Record<string, any>).googleStreamTower as Record<string, any>;
    const t = GlbLibrary.template(this.lib.googleTower, 'GoogleStreamTower');
    if (!t) return;
    const r = dnum(slot.yaw, 2.68);
    const pos = slot.pos as number[];
    const x = dnum(pos[0]) - Math.sin(r) * 29;
    const z = dnum(pos[2]) - Math.cos(r) * 29;
    t.position.set(x, 0, z);
    t.rotation.y = r;
    this.rooftop.set(x + 10.8 * Math.sin(r), 22, z + 10.8 * Math.cos(r));

    const order = ['G', 'o1', 'o2', 'g', 'l', 'e'];
    const colors = ['#1064FF', '#EE1F19', '#FFB300', '#1064FF', '#16A34A', '#EE1F19'];

    for (let i = 0; i < 6; i++) {
      for (const prefix of ['NeonLetter_', 'Core_']) {
        const n = t.getObjectByName(`${prefix}${order[i]}`);
        if (!n) continue;
        const core = prefix === 'Core_';
        GlbLibrary.forEachMaterial(n, (_name, _mesh, mat, setMat) => {
          const m = GlbLibrary.clonePbr(mat);
          m.color.set(core ? '#1C273B' : colors[i]);
          if (!core) {
            m.transparent = true;
            m.opacity = 0.32;
          }
          m.emissive.set(colors[i]);
          m.emissiveIntensity = core ? 0.14 : 0.08;
          setMat(m);
          this.disposables.push(m);
          this.world.googleLetters.push(
            createGlowProp(m, new THREE.Color(colors[i]), {
              litScale: 1.0,
              letterIndex: i,
              core,
            }),
          );
        });
      }
    }

    const ring = t.getObjectByName('Podium_PinBeaconRing') as THREE.Mesh | undefined;
    if (ring?.isMesh) {
      const orig = Array.isArray(ring.material) ? ring.material[0] : ring.material;
      const m = GlbLibrary.clonePbr(orig);
      ring.material = m;
      this.world.beaconMat = m;
      this.disposables.push(m);
    }

    this.ref.add(t);
    this.tower = t;
  }

  async buildAraiLogo(): Promise<void> {
    const t = this.tower;
    if (!t) return;
    const tex = await WorldTextures.loadAsset('/assets/images/arai_logo_light.png', true);
    const w = 11.0;
    const h = (w * 380) / 2072;
    const cy = 25.9;
    const z = 6.4;
    const q = new MeshBuf();
    q.quad(
      new THREE.Vector3(-w / 2, cy - h / 2, z),
      new THREE.Vector3(w / 2, cy - h / 2, z),
      new THREE.Vector3(w / 2, cy + h / 2, z),
      new THREE.Vector3(-w / 2, cy + h / 2, z),
      new THREE.Vector3(0, 0, 1),
    );
    const geo = q.build();
    const m = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex,
      emissive: 0xffffff,
      emissiveMap: tex,
      emissiveIntensity: 0.25,
      roughness: 0.4,
      transparent: true,
      side: THREE.DoubleSide,
    });
    this.world.araiMat = m;
    const mesh = new THREE.Mesh(geo, m);
    mesh.name = 'AraiLogo';
    t.add(mesh);
    this.disposables.push(tex, geo, m);
  }

  private heroArchitecture(): void {
    const slots = this.level.meta.heroArchSlots as Record<string, any>;
    const bb: Record<string, [number, number, number]> = {
      ScrambleCornerLandmark: [13.32, 11.3, 34.0],
      Shibuya109Landmark: [12.5, 12.5, 34.0],
      ScrambleMediaFacade: [15.62, 10.5, 42.06],
    };

    const place = (node: string, s: Record<string, any> | undefined) => {
      if (!s) return;
      const t = GlbLibrary.template(this.lib.arch, node);
      if (!t) return;
      const p = s.pos as number[];
      const sc = s.scale as number[] | undefined;
      t.position.set(dnum(p[0]), dnum(p[1]), dnum(p[2]));
      t.rotation.y = dnum(s.yaw);
      if (sc) t.scale.set(dnum(sc[0], 1), dnum(sc[1], 1), dnum(sc[2], 1));

      if (node === 'ScrambleMediaFacade') {
        const ms = t.getObjectByName('MediaScreenSurface') as THREE.Mesh | undefined;
        if (ms?.isMesh) {
          const m = new THREE.MeshStandardMaterial({
            color: 0xffffff,
            emissive: 0xffffff,
            emissiveIntensity: 1.55,
            roughness: 0.16,
            metalness: 0.08,
            side: THREE.DoubleSide,
          });
          ms.material = m;
          this.media = new MediaScreen(m);
          this.disposables.push(m, this.media);
        }
      }
      this.ref.add(t);
      const b = bb[node];
      const sx = sc ? dnum(sc[0], 1) : 1;
      const sz = sc ? dnum(sc[2], 1) : 1;
      this.boxCollider(dnum(p[0]), dnum(p[2]), dnum(s.yaw), b[0] * sx, b[1] * sz, 0, b[2]);
    };

    place('ScrambleCornerLandmark', slots.scrambleCorner);
    place('Shibuya109Landmark', slots.shibuya109);
    place('ScrambleMediaFacade', slots.scrambleMediaFacade);

    const mats = (list: any[], yawOffset = 0): THREE.Matrix4[] =>
      list.map((s) =>
        GlbLibrary.slot(
          dnum(s.pos[0]),
          dnum(s.pos[1]),
          dnum(s.pos[2]),
          dnum(s.yaw) + yawOffset,
          Array.isArray(s.scale)
            ? new THREE.Vector3(dnum(s.scale[0], 1), dnum(s.scale[1], 1), dnum(s.scale[2], 1))
            : undefined,
        ),
      );

    const bays = (slots.yamanoteViaductBays ?? []) as any[];
    for (const t of bays) {
      const r = dnum(t.yaw);
      const sc = t.scale as number[] | undefined;
      const o = 6.5 * (sc ? dnum(sc[0], 1) : 1);
      const sl = 12.2 * (sc ? dnum(sc[2], 1) : 1);
      const cx = Math.abs(Math.cos(r)) * o + Math.abs(Math.sin(r)) * sl;
      const lz = Math.abs(Math.sin(r)) * o + Math.abs(Math.cos(r)) * sl;
      const p = t.pos as number[];
      this.colliders.push([dnum(p[0]) - cx, dnum(p[0]) + cx, 5.5, 8.6, dnum(p[2]) - lz, dnum(p[2]) + lz]);
    }

    const blocks = (slots.shopfrontBlocks ?? []) as any[];
    for (const b of blocks) {
      const a = b.nodeName === 'ShibuyaShopfrontBlockA';
      const hx = a ? (8.1 + 7.16) * 0.5 : (7.39 + 7.12) * 0.5;
      const hz = a ? (7.39 + 6.08) * 0.5 : (7.39 + 6.28) * 0.5;
      const h = a ? 25.98 : 32.04;
      const sc = b.scale as number[] | undefined;
      const p = b.pos as number[];
      this.boxCollider(
        dnum(p[0]),
        dnum(p[2]),
        dnum(b.yaw),
        hx * (sc ? dnum(sc[0], 1) : 1),
        hz * (sc ? dnum(sc[2], 1) : 1),
        0,
        Math.max(12, h) * (sc ? dnum(sc[1], 1) : 1),
      );
    }

    const bay = GlbLibrary.template(this.lib.arch, 'YamanoteViaductBay');
    if (bay) this.ref.add(GlbLibrary.instance(bay, mats(bays), { name: 'YamanoteViaductBay' }));

    for (const kind of ['ShibuyaShopfrontBlockA', 'ShibuyaShopfrontBlockB']) {
      const t = GlbLibrary.template(this.lib.arch, kind);
      if (!t) continue;
      this.ref.add(
        GlbLibrary.instance(t, mats(blocks.filter((b) => b.nodeName === kind)), { name: kind }),
      );
    }
  }

  private groundSlots(list: any[], yawOffset = 0, roadSign = false): THREE.Matrix4[] {
    const out: THREE.Matrix4[] = [];
    for (const s of list) {
      const p = s.pos as number[];
      let y = roadSign ? dnum(s.groundY, dnum(p[1])) : dnum(p[1]);
      const lift = roadSign
        ? s.onViaduct !== true &&
          y < 0.3 &&
          !this.world.inScramblePlaza(dnum(p[0]), dnum(p[2])) &&
          dnum(s.lateral) <= 11.4
        : y < 0.3 && !this.world.inScramblePlaza(dnum(p[0]), dnum(p[2]));
      if (lift) y = 0.18;
      out.push(GlbLibrary.slot(dnum(p[0]), y, dnum(p[2]), dnum(s.yaw) + yawOffset));
    }
    return out;
  }

  private streetProps(): void {
    const props = this.level.route.streetProps as Record<string, any>;
    const inst = (
      node: string,
      slots: THREE.Matrix4[],
      opts?: {
        filter?: (n: string) => boolean;
        mat?: (n: string, m: THREE.Material) => THREE.Material;
      },
    ) => {
      const t = GlbLibrary.template(this.lib.props, node);
      if (!t) return;
      this.ref.add(
        GlbLibrary.instance(t, slots, {
          name: node,
          filter: opts?.filter,
          materialFor: opts?.mat,
        }),
      );
    };

    const emissive = (m: THREE.Material, hex: string, k: number) => {
      const c = GlbLibrary.clonePbr(m);
      c.emissive.set(hex);
      c.emissiveIntensity = k;
      this.disposables.push(c);
      return c;
    };

    inst('TrafficGantry', this.groundSlots(props.trafficGantries as any[], -Math.PI / 2), {
      mat: (n, m) => {
        if (n === 'Gantry_SignalGreen') return emissive(m, '#22C55E', 3.2);
        if (n === 'Gantry_SignalAmber') return emissive(m, '#F59E0B', 0.35);
        if (n === 'Gantry_SignalRed') return emissive(m, '#EF4444', 0.25);
        return m;
      },
    });

    const signSlots = this.groundSlots(props.roadSigns as any[], 0, true);
    inst('AoKanbanSign', signSlots, {
      filter: (n) => n !== 'AoKanban_SignFace',
      mat: (n, m) => (n === 'AoKanban_LampLens' ? emissive(m, '#FFF4DC', 3) : m),
    });
    this.signFaces = { signs: props.roadSigns as any[], slots: signSlots };

    inst('PedestrianRail', this.groundSlots(props.pedestrianRails as any[], -Math.PI / 2), {
      filter: (n) => n === 'PedRail_PostsAndBars' || n === 'PedRail_TopHandrail',
    });

    inst('StreetLampTokyo', this.groundSlots(props.streetLamps as any[], -Math.PI / 2), {
      mat: (n, m) => (n === 'Lamp_LedLens' ? emissive(m, '#DCEEFF', 4.6) : m),
    });

    const wps = this.level.waypoints;
    const vend: THREE.Matrix4[] = [];
    const poles: THREE.Matrix4[] = [];
    for (let e = 2; e < wps.length - 4; e += 4) {
      const t = wps[e];
      if (t.s < 46 || t.y > 0.3 || this.world.inScramblePlaza(t.x, t.z)) continue;
      const n = wps[Math.min(wps.length - 1, e + 1)];
      const rx = n.x - t.x;
      const iz = n.z - t.z;
      const a = Math.hypot(rx, iz);
      if (a < 0.2) continue;
      const o = iz / a;
      const s = -rx / a;
      const c = e % 8 === 2 ? 1.0 : -1.0;
      const f = t.x + o * c * 9;
      const p = t.z + s * c * 9;
      if (this.world.inScramblePlaza(f, p) || this.world.insideBuilding(f, p, 1.5)) continue;
      const yaw = Math.atan2(-o * c, -s * c);
      if (vend.length < 14 && e % 8 === 2) {
        vend.push(GlbLibrary.slot(f, 0.18, p, yaw));
      } else if (poles.length < 14) {
        poles.push(GlbLibrary.slot(f, 0.18, p, yaw));
      }
    }
    inst('VendingAlcove', vend, {
      mat: (n, m) => (n === 'Vending_Display' ? emissive(m, '#E0F2FE', 2) : m),
    });
    inst('TransformerPole', poles);
  }

  private pinGates(): void {
    for (const g of (this.level.route.pinGates ?? []) as Record<string, any>[]) {
      const t = GlbLibrary.template(this.lib.props, 'PinGateArch');
      if (!t) return;
      const p = g.pos as number[];
      const sx = Math.max(1.0, Math.min(2.35, dnum(g.postHalfSpan, 5.6) / 2.65));
      const sy = Math.min(Math.max(dnum(g.clearHeight, 7.87) / 6.35, 0.95), 1.25);
      t.position.set(dnum(p[0]), dnum(g.groundY, dnum(p[1])), dnum(p[2]));
      t.rotation.y = dnum(g.yaw);
      t.scale.set(sx, sy, 1);

      const glow = this.litMaterial(t, 'PinGate_PlasmaTube', (g.color as string | undefined) ?? '#FF4F00');
      glow.glow = 0.16;
      this.world.pinGates.push(glow);
      this.ref.add(t);
    }
  }

  private glassSleeve(t: THREE.Object3D, meshName: string): void {
    const n = t.getObjectByName(meshName) as THREE.Mesh | undefined;
    if (!n?.isMesh) return;
    const m = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#DCEEFF'),
      transparent: true,
      opacity: 0.2,
      roughness: 0.08,
      metalness: 0.1,
      emissive: new THREE.Color('#60A5FA'),
      emissiveIntensity: 0.06,
      depthWrite: false,
    });
    n.material = m;
    this.disposables.push(m);
  }

  private litMaterial(t: THREE.Object3D, meshName: string, hex: string): GlowProp {
    this.glassSleeve(t, meshName.replace('PlasmaTube', 'GlassTube'));
    const n = t.getObjectByName(meshName) as THREE.Mesh | undefined;
    const orig = n?.isMesh ? (Array.isArray(n.material) ? n.material[0] : n.material) : null;
    const m = orig ? GlbLibrary.clonePbr(orig) : new THREE.MeshStandardMaterial();
    const c = new THREE.Color(hex);
    m.color.setRGB(0, 0, 0);
    m.map = null;
    m.metalness = 0;
    m.roughness = 1;
    m.emissiveMap = null;
    m.emissive.copy(c);
    m.emissiveIntensity = 0.9;
    if (n?.isMesh) n.material = m;
    this.disposables.push(m);
    return createGlowProp(m, c, { litScale: 3.0, color: c });
  }

  private boostRings(): void {
    for (const m of (this.level.route.boostRings ?? []) as Record<string, any>[]) {
      const t = GlbLibrary.template(this.lib.props, 'NeonBoostRing');
      if (!t) return;
      const p = m.pos as number[];
      const y =
        m.bottomY != null
          ? dnum(m.bottomY)
          : m.groundY != null
            ? dnum(m.groundY)
            : dnum(p[1]) > 7.8
              ? 7.5
              : 0.0;
      t.position.set(dnum(p[0]), y, dnum(p[2]));
      t.rotation.y = dnum(m.yaw);
      const glow = this.litMaterial(t, 'BoostRing_PlasmaTube', (m.color as string | undefined) ?? '#38BDF8');
      glow.glow = 0.72;
      this.ref.add(t);
      this.world.rings.push({ node: t, glow, data: m });
    }
  }

  private slideArches(): void {
    let k = 0;
    for (const r of (this.level.route.slidePortals ?? []) as Record<string, any>[]) {
      const rig = NeonArchRig.build(this.lib.props, this.ref, r, k++);
      if (rig) this.world.archRigs.push(rig);
    }
  }

  dispose(): void {
    for (const d of this.disposables) d.dispose();
  }
}
