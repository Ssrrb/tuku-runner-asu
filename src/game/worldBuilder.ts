import * as THREE from 'three';
import { GlbLibrary } from './glbLibrary';
import { ShibuyaLevel, XZ } from './levelData';
import { MeshBuf, triangulatePolygon } from './meshBuf';
import { NeonArchRig } from './neonArch';
import { mulberry32, OsmCity } from './osmCity';
import { RouteSpline } from './routeSpline';
import { GlbWorld, GlowProp, RingProp } from './worldGlb';
import { WorldTextures } from './worldTextures';

function dnum(v: unknown, fb = 0): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fb;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export class ShibuyaWorld {
  readonly root = new THREE.Group();
  glbWorld!: GlbWorld;
  readonly rings: RingProp[] = [];
  readonly pinGates: GlowProp[] = [];
  readonly archRigs: NeonArchRig[] = [];
  readonly googleLetters: GlowProp[] = [];
  readonly railMats: THREE.MeshStandardMaterial[] = [];
  readonly wallRunMats: THREE.MeshStandardMaterial[] = [];
  beaconMat: THREE.MeshStandardMaterial | null = null;
  araiMat: THREE.MeshStandardMaterial | null = null;
  asphaltMat: THREE.MeshStandardMaterial | null = null;
  waterMat: THREE.MeshStandardMaterial | null = null;
  readonly waterUniforms = {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(-0.62, 0.14, -0.77).normalize() },
    uSunCol: { value: new THREE.Color('#FFD27D') },
  };

  mapsOverlay!: THREE.Mesh;
  mapsOverlayMat!: THREE.MeshStandardMaterial;
  readonly dropPin: THREE.Mesh[] = [];

  private readonly footprintBoxes: number[][] = [];
  private readonly disposables: Array<{ dispose: () => void }> = [];
  private city: OsmCity | null = null;

  constructor(
    readonly level: ShibuyaLevel,
    readonly spline: RouteSpline,
    readonly tex: WorldTextures,
    readonly glb: GlbLibrary,
  ) {
    this.root.name = 'shibuya_world';
  }

  buildCity(): void {
    this.city = new OsmCity(this);
    this.city.build();
    this.footprintBoxes.push(...this.city.bounds);
  }

  build(): void {
    this.ground();
    this.grindRails();
    this.wallRuns();
    this.river();
    this.waterPolygons();
    this.secondaryRoads();
    this.transferGuides();
    this.ringPiers();
    this.barriers();
    this.distantSkyline();
    this.glbWorld = new GlbWorld(this, this.glb);
    this.glbWorld.build();
  }

  get photoColliders(): number[][] {
    return [
      ...this.footprintBoxes.map((b) => [b[0], b[1], 0.0, b.length > 4 ? b[4] : 30.0, b[2], b[3]]),
      ...this.glbWorld.colliders,
    ];
  }

  inScramblePlaza = (x: number, z: number): boolean => {
    const w0 = this.level.waypoints[0];
    if (!w0) return false;
    return Math.hypot(x - w0.x, z - w0.z) <= 32;
  };

  insideBuilding = (x: number, z: number, pad: number): boolean => {
    for (const b of this.footprintBoxes) {
      if (x > b[0] - pad && x < b[1] + pad && z > b[2] - pad && z < b[3] + pad) {
        return true;
      }
    }
    return false;
  };

  private addBuf(b: MeshBuf, m: THREE.Material, name: string): void {
    if (b.isEmpty) return;
    const geo = b.build();
    const mesh = new THREE.Mesh(geo, m);
    mesh.name = name;
    this.root.add(mesh);
    this.disposables.push(geo);
  }

  private ground(): void {
    const up = new THREE.Vector3(0, 1, 0);
    const b = this.level.overview.bounds as Record<string, number>;
    const minX = Number(b.minX);
    const maxX = Number(b.maxX);
    const minZ = Number(b.minZ);
    const maxZ = Number(b.maxZ);
    const pad = 450;
    const gMinX = minX - pad;
    const gMaxX = maxX + pad;
    const gMinZ = minZ - pad;
    const gMaxZ = maxZ + pad;

    // Wet asphalt sized dynamically to cover full downtown Asunción bounds.
    this.tex.wetAsphalt.repeat.set(1, 1);
    const spanMax = Math.max(gMaxX - gMinX, gMaxZ - gMinZ);
    const normRep = Math.max(240, Math.round(spanMax / 4.2));
    this.tex.asphaltNormal.repeat.set(normRep, normRep);

    const asphalt = new MeshBuf();
    asphalt.quad(
      new THREE.Vector3(gMinX, 0, gMinZ),
      new THREE.Vector3(gMaxX, 0, gMinZ),
      new THREE.Vector3(gMaxX, 0, gMaxZ),
      new THREE.Vector3(gMinX, 0, gMaxZ),
      up,
      { u0: 0, v0: 0, u1: 1, v1: 1 },
    );
    const asphaltMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#111C2D'),
      emissive: new THREE.Color('#08101E'),
      emissiveIntensity: 0.24,
      roughness: 1.0,
      roughnessMap: this.tex.wetAsphalt,
      metalness: 1.0,
      metalnessMap: this.tex.wetAsphalt,
      normalMap: this.tex.asphaltNormal,
      normalScale: new THREE.Vector2(0.1, 0.1),
      envMapIntensity: 0.24,
      side: THREE.DoubleSide,
    });
    this.asphaltMat = asphaltMat;
    this.disposables.push(asphaltMat);
    this.addBuf(asphalt, asphaltMat, 'AsuncionMirrorWetAsphalt');

    // DarkModeMapsGround overlay; fades out during sky drop.
    const buf = new MeshBuf();
    buf.quad(
      new THREE.Vector3(minX, 0.055, minZ),
      new THREE.Vector3(maxX, 0.055, minZ),
      new THREE.Vector3(maxX, 0.055, maxZ),
      new THREE.Vector3(minX, 0.055, maxZ),
      up,
      { u0: 0, v0: 0, u1: 1, v1: 1 },
    );
    const overlayGeo = buf.build();
    this.mapsOverlayMat = new THREE.MeshStandardMaterial({
      color: 0x000000,
      map: this.tex.ground,
      emissive: 0xffffff,
      emissiveMap: this.tex.ground,
      emissiveIntensity: 1.0,
      transparent: true,
      opacity: 1,
      roughness: 1,
      metalness: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.mapsOverlay = new THREE.Mesh(overlayGeo, this.mapsOverlayMat);
    this.mapsOverlay.name = 'maps_overlay';
    this.root.add(this.mapsOverlay);
    this.disposables.push(overlayGeo, this.mapsOverlayMat);

    // Google Maps drop-pin rings at the start waypoint.
    const w0 = this.level.waypoints[0];
    const mkRing = (r0: number, r1: number, hex: string, op: number, y: number) => {
      const geo = r0 <= 0 ? new THREE.CircleGeometry(r1, 64) : new THREE.RingGeometry(r0, r1, 64);
      geo.rotateX(-Math.PI / 2);
      const m = new THREE.MeshBasicMaterial({
        color: new THREE.Color(hex),
        transparent: true,
        opacity: op,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(geo, m);
      mesh.position.set(w0.x, y, w0.z);
      this.root.add(mesh);
      this.dropPin.push(mesh);
      this.disposables.push(geo, m);
    };

    mkRing(0, 10.5, '#FBBC05', 0.22, 0.095);
    mkRing(9.2, 10.6, '#FBBC05', 0.96, 0.096);
    mkRing(10.8, 11.6, '#FDE68A', 0.56, 0.097);
    mkRing(0, 3.4, '#FF4F00', 0.98, 0.098);
    mkRing(3.4, 4.0, '#FFFFFF', 0.92, 0.099);

    this.sidewalksAndMarkings();
  }

  private sidewalksAndMarkings(): void {
    const wps = this.level.waypoints;
    const side = new MeshBuf();
    const curbs = new MeshBuf();
    const paint = new MeshBuf();
    const n = 7.25;
    const r = 4.4;
    const i = 0.18;
    const a = 0.24;

    for (let o = 0; o < wps.length - 1; o++) {
      const s0 = wps[o];
      const c = wps[o + 1];
      if (s0.y > 0.25 || c.y > 0.25) continue;
      const l = (s0.x + c.x) * 0.5;
      const u = (s0.z + c.z) * 0.5;
      if (this.inScramblePlaza(l, u)) continue;
      const dx = c.x - s0.x;
      const dz = c.z - s0.z;
      const p = Math.hypot(dx, dz);
      if (p < 0.8) continue;
      const m = dx / p;
      const h = dz / p;
      const g = -h;
      const gz = m;
      const yaw = Math.atan2(m, h);
      const y = p + 0.85;
      for (const e of [-1.0, 1.0]) {
        const ox = l + g * e * 9.45;
        const oz = u + gz * e * 9.45;
        if (this.inScramblePlaza(ox, oz)) continue;
        side.box(new THREE.Vector3(ox, i * 0.5, oz), new THREE.Vector3(r, i, y), yaw, {
          uScale: r / 2.2,
          vScale: y / 2.2,
        });
        const fx = l + g * e * (n - a * 0.35);
        const fz = u + gz * e * (n - a * 0.35);
        curbs.box(new THREE.Vector3(fx, i * 0.44, fz), new THREE.Vector3(a, i * 0.88, y), yaw);
      }
    }

    const sideMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#232C3C'),
      map: this.tex.sidewalk,
      roughness: 0.78,
      roughnessMap: this.tex.sidewalkRough,
      metalness: 0.06,
      emissive: new THREE.Color('#0A101A'),
      emissiveIntensity: 1,
      side: THREE.DoubleSide,
    });
    const curbMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#B45338'),
      roughness: 0.65,
      metalness: 0.08,
      emissive: new THREE.Color('#3F1910'),
      emissiveIntensity: 0.25,
      side: THREE.DoubleSide,
    });
    this.disposables.push(sideMat, curbMat);
    this.addBuf(side, sideMat, 'ShibuyaGraniteSidewalks');
    this.addBuf(curbs, curbMat, 'AsuncionPaintedCurbs');

    const flat = (x: number, z: number, w: number, len: number, yaw: number, y = 0.025) => {
      paint.box(new THREE.Vector3(x, y, z), new THREE.Vector3(w, 0.004, len), yaw);
    };

    for (const cw of (this.level.streets.crosswalks ?? []) as any[]) {
      const st = cw.start as number[];
      const en = cw.end as number[];
      const ax = dnum(st[0]);
      const az = dnum(st[1]);
      const sx = dnum(en[0]) - ax;
      const sz = dnum(en[1]) - az;
      const len = Math.hypot(sx, sz);
      if (len < 1.5) continue;
      const ux = sx / len;
      const uz = sz / len;
      const w = Math.max(3.5, Math.min(10.5, dnum(cw.width, 8)));
      const cnt = cw.stripeCount != null ? Math.round(Number(cw.stripeCount)) : Math.max(4, Math.floor(len / 1.65));
      const g = Math.max(0.56, Math.min(0.9, (len / Math.max(1, cnt)) * 0.48));
      const yaw = Math.atan2(ux, uz);
      for (let e = 0; e < cnt; e++) {
        const t = (e + 0.5) / cnt;
        paint.box(new THREE.Vector3(ax + sx * t, 0.025, az + sz * t), new THREE.Vector3(w, 0.004, g), yaw);
      }
    }

    let acc = 0;
    for (let e = 0; e < wps.length - 1; e++) {
      const p0 = wps[e];
      const p1 = wps[e + 1];
      if (p0.y > 0.25 || p1.y > 0.25) continue;
      const dx = p1.x - p0.x;
      const dz = p1.z - p0.z;
      const c = Math.hypot(dx, dz);
      if (c < 0.5) continue;
      const l = dx / c;
      const u = dz / c;
      const d = -u;
      const f = l;
      const yaw = Math.atan2(l, u);
      for (let k = 0; k < c; k += 1.5) {
        acc += 1.5;
        if (acc < 7.5) continue;
        acc = 0;
        const rx = p0.x + l * k;
        const rz = p0.z + u * k;
        if (this.inScramblePlaza(rx, rz)) continue;
        for (const o of [-1.8, 1.8, -5.4, 5.4]) {
          const edge = Math.abs(o) > 4;
          flat(rx + d * o, rz + f * o, edge ? 0.16 : 0.18, edge ? 4.4 : 2.6, yaw, 0.022);
        }
      }
    }

    let o = 0;
    let sb = 0;
    const up = new THREE.Vector3(0, 1, 0);
    const e1 = new THREE.Vector3();
    const e2 = new THREE.Vector3();
    const cr = new THREE.Vector3();

    for (let e = 0; e < wps.length - 1; e++) {
      const p0 = wps[e];
      const p1 = wps[e + 1];
      if (p0.y > 0.25 || p1.y > 0.25) continue;
      const dx = p1.x - p0.x;
      const dz = p1.z - p0.z;
      const u = Math.hypot(dx, dz);
      if (u < 0.8) continue;
      const d = dx / u;
      const f = dz / u;
      const px = -f;
      const pz = d;
      const yaw = Math.atan2(d, f);
      o += u;
      sb += u;
      const gx = (p0.x + p1.x) * 0.5;
      const gz = (p0.z + p1.z) * 0.5;
      if (this.inScramblePlaza(gx, gz)) continue;
      if (o >= 40) {
        o = 0;
        for (const lat of [-3.6, 0.0, 3.6]) {
          const ax = gx + px * lat;
          const az = gz + pz * lat;
          const k = 0.96;
          flat(ax - d * 0.55 * k, az - f * 0.55 * k, 0.32 * k, 2.55 * k, yaw, 0.024);
          const hp = (l2: number, fw: number) =>
            new THREE.Vector3(ax + px * l2 * k + d * fw * k, 0.024, az + pz * l2 * k + f * fw * k);
          const q0 = hp(-0.74, 0.45);
          const q1 = hp(0, 1.95);
          const q2 = hp(0.74, 0.45);
          const h0 = paint.vertex(q0, up, 0, 0);
          const h1 = paint.vertex(q1, up, 0.5, 1);
          const h2 = paint.vertex(q2, up, 1, 0);
          e1.subVectors(q1, q0);
          e2.subVectors(q2, q0);
          cr.crossVectors(e1, e2);
          if (cr.y >= 0) {
            paint.tri(h0, h1, h2);
          } else {
            paint.tri(h0, h2, h1);
          }
        }
      }
      if (sb >= 95) {
        sb = 0;
        flat(gx, gz, 10.8, 0.46, yaw, 0.023);
      }
    }

    const paintMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#DCE4EE'),
      emissive: new THREE.Color('#1A2438'),
      emissiveIntensity: 0.12,
      roughness: 0.34,
      metalness: 0.04,
      side: THREE.DoubleSide,
    });
    this.disposables.push(paintMat);
    this.addBuf(paint, paintMat, 'ScrambleCrosswalksSAT');
  }

  private prism(walls: MeshBuf, roofs: MeshBuf, fp: XZ[], y0: number, y1: number): void {
    const pts = [...fp];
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
    const sign = area >= 0 ? 1.0 : -1.0;
    let u = 0;
    const tileW = 5.6;
    const tileH = 28.8;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz);
      if (len < 0.05) continue;
      const nx = (dz / len) * sign;
      const nz = (-dx / len) * sign;
      const n = new THREE.Vector3(nx, 0, nz);
      walls.quad(
        new THREE.Vector3(a.x, y0, a.z),
        new THREE.Vector3(b.x, y0, b.z),
        new THREE.Vector3(b.x, y1, b.z),
        new THREE.Vector3(a.x, y1, a.z),
        n,
        {
          u0: u / tileW,
          u1: (u + len) / tileW,
          v0: 1 - y0 / tileH,
          v1: 1 - y1 / tileH,
        },
      );
      u += len;
    }
    const flat: number[] = [];
    for (const q of pts) flat.push(q.x, q.z);
    const tris = triangulatePolygon(flat);
    const base = roofs.vertexCount;
    const up = new THREE.Vector3(0, 1, 0);
    for (const q of pts) {
      roofs.vertex(new THREE.Vector3(q.x, y1, q.z), up, q.x / 20, q.z / 20);
    }
    const e1 = new THREE.Vector3();
    const e2 = new THREE.Vector3();
    const cr = new THREE.Vector3();
    for (let i = 0; i + 2 < tris.length; i += 3) {
      const p0 = pts[tris[i]];
      const p1 = pts[tris[i + 1]];
      const p2 = pts[tris[i + 2]];
      e1.set(p1.x - p0.x, 0, p1.z - p0.z);
      e2.set(p2.x - p0.x, 0, p2.z - p0.z);
      cr.crossVectors(e1, e2);
      if (cr.y >= 0) {
        roofs.tri(base + tris[i], base + tris[i + 1], base + tris[i + 2]);
      } else {
        roofs.tri(base + tris[i], base + tris[i + 2], base + tris[i + 1]);
      }
    }
  }

  private grindRails(): void {
    const steel = new MeshBuf();
    const concrete = new MeshBuf();
    const girders = new MeshBuf();
    const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    const bar = (
      m: MeshBuf,
      x0: number,
      y0: number,
      z0: number,
      x1: number,
      y1: number,
      z1: number,
      c = 0.095,
    ) => {
      if (Math.hypot(x1 - x0, y1 - y0, z1 - z0) < 0.08) return;
      m.cylinder(v(x0, y0, z0), v(x1, y1, z1), c, c * 1.12);
    };

    for (const r of (this.level.route.grindRails ?? []) as Record<string, any>[]) {
      const pts = (r.points as number[][]).map((p) => v(dnum(p[0]), dnum(p[1]), dnum(p[2])));
      const isHero = r.heroRailLaunch === true;
      const radius = isHero ? 0.14 : 0.105;
      const rb = new MeshBuf();
      this.tube(rb, pts, radius * 1.06);
      const rm = new THREE.MeshStandardMaterial({
        color: new THREE.Color(isHero ? '#38BDF8' : '#2E405E'),
        emissive: new THREE.Color(isHero ? '#38BDF8' : '#FF4F00'),
        emissiveIntensity: isHero ? 1.55 : 0.72,
        metalness: 0.72,
        roughness: 0.18,
      });
      this.railMats.push(rm);
      this.disposables.push(rm);
      this.addBuf(rb, rm, `GrindRail_${r.id}`);

      if (isHero || r.kind === 'ramp_rail') {
        this.tube(
          girders,
          pts.map((p) => v(p.x, Math.max(0.14, p.y - 0.28), p.z)),
          isHero ? 0.28 : 0.15,
          6,
        );
      }

      for (const p of (r.posts ?? []) as Record<string, any>[]) {
        const x = dnum(p.x);
        const z = dnum(p.z);
        const n = dnum(p.yBase);
        const a = dnum(p.yTop, 1);
        const o = Math.max(0.18, a - n);
        if (p.cantilevered === true && p.railX != null && p.railZ != null) {
          const rx = dnum(p.railX, x);
          const rz = dnum(p.railZ, z);
          concrete.box(v(x, n + 0.17, z), v(0.68, 0.34, 0.68), 0);
          const c = Math.max(0.4, o - 0.12);
          steel.cylinder(v(x, n + 0.24, z), v(x, n + 0.24 + c, z), 0.15, 0.2);
          const u = a - 0.12;
          bar(steel, x, u, z, rx, u, rz, 0.095);
          const mx = x + (rx - x) * 0.64;
          const mz = z + (rz - z) * 0.64;
          bar(steel, x, Math.max(n + 2.65, u - 0.95), z, mx, u - 0.04, mz, 0.068);
          steel.cylinder(v(rx, a - 0.14, rz), v(rx, a, rz), 0.11, 0.13);
        } else if (o > 2.2) {
          concrete.box(v(x, n + 0.225, z), v(1.85, 0.45, 1.85), 0);
          const top = a - (isHero ? 0.34 : 0.16);
          const cap = Math.max(n + 0.55, top - 0.44);
          const sh = Math.max(0.28, cap - (n + 0.45));
          concrete.cylinder(v(x, n + 0.45, z), v(x, n + 0.45 + sh, z), 0.36, 0.52);
          const ch = Math.max(0.18, top - cap);
          concrete.cylinder(
            v(x, (top + cap) / 2 - ch / 2, z),
            v(x, (top + cap) / 2 + ch / 2, z),
            isHero ? 0.42 : 0.52,
            0.36,
          );
        } else if (isHero && n >= 20) {
          steel.cylinder(v(x, n, z), v(x, n + 0.14, z), 0.26, 0.34, 12);
          const h = Math.max(0.14, o - 0.16);
          steel.cylinder(v(x, n, z), v(x, n + h, z), 0.11, 0.14);
        } else {
          steel.cylinder(v(x, n, z), v(x, n + 0.06, z), 0.16, 0.18);
          const h = Math.max(0.14, o - (isHero ? 0.16 : 0.06));
          steel.cylinder(v(x, n, z), v(x, n + h, z), 0.065, 0.085, 6);
        }
      }
    }

    const steelMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#334155'),
      metalness: 0.78,
      roughness: 0.42,
    });
    const girderMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#1E2A3F'),
      metalness: 0.68,
      roughness: 0.48,
    });
    const concreteMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#2B3952'),
      metalness: 0.16,
      roughness: 0.74,
    });
    this.disposables.push(steelMat, girderMat, concreteMat);
    this.addBuf(steel, steelMat, 'GrindRailCantileverPiers');
    this.addBuf(girders, girderMat, 'GrindRailStructuralGirders');
    this.addBuf(concrete, concreteMat, 'HeroLaunchConcretePiers');
  }

  private tube(buf: MeshBuf, pts: THREE.Vector3[], r: number, sides = 8): void {
    const dense: THREE.Vector3[] = [];
    for (let i = 0; i + 1 < pts.length; i++) {
      const p0 = pts[Math.max(0, i - 1)];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[Math.min(pts.length - 1, i + 2)];
      for (let k = 0; k < 4; k++) {
        const t = k / 4;
        const t2 = t * t;
        const t3 = t2 * t;
        dense.push(
          new THREE.Vector3(
            0.5 * (p1.x * 2 + (p2.x - p0.x) * t + (p0.x * 2 - p1.x * 5 + p2.x * 4 - p3.x) * t2 + (p1.x * 3 - p0.x - p2.x * 3 + p3.x) * t3),
            0.5 * (p1.y * 2 + (p2.y - p0.y) * t + (p0.y * 2 - p1.y * 5 + p2.y * 4 - p3.y) * t2 + (p1.y * 3 - p0.y - p2.y * 3 + p3.y) * t3),
            0.5 * (p1.z * 2 + (p2.z - p0.z) * t + (p0.z * 2 - p1.z * 5 + p2.z * 4 - p3.z) * t2 + (p1.z * 3 - p0.z - p2.z * 3 + p3.z) * t3),
          ),
        );
      }
    }
    dense.push(pts[pts.length - 1]);

    let prevN = new THREE.Vector3(0, 1, 0);
    const rings: number[][] = [];
    const ringPos: THREE.Vector3[][] = [];
    const ringDir: THREE.Vector3[][] = [];

    for (let i = 0; i < dense.length; i++) {
      const t = new THREE.Vector3()
        .subVectors(dense[Math.min(dense.length - 1, i + 1)], dense[Math.max(0, i - 1)])
        .normalize();
      let side = new THREE.Vector3().crossVectors(t, prevN);
      if (side.lengthSq() < 1e-6) side.crossVectors(t, new THREE.Vector3(1, 0, 0));
      side.normalize();
      const nrm = new THREE.Vector3().crossVectors(side, t).normalize();
      prevN = nrm;
      const ring: number[] = [];
      const rp: THREE.Vector3[] = [];
      const rd: THREE.Vector3[] = [];
      for (let k = 0; k < sides; k++) {
        const a = (k / sides) * Math.PI * 2;
        const dir = new THREE.Vector3()
          .copy(nrm)
          .multiplyScalar(Math.cos(a))
          .addScaledVector(side, Math.sin(a));
        const wp = new THREE.Vector3().copy(dense[i]).addScaledVector(dir, r);
        ring.push(buf.vertex(wp, dir, k / sides, i / 4));
        rp.push(wp);
        rd.push(dir);
      }
      rings.push(ring);
      ringPos.push(rp);
      ringDir.push(rd);
    }

    const e1 = new THREE.Vector3();
    const e2 = new THREE.Vector3();
    const cr = new THREE.Vector3();
    for (let i = 0; i + 1 < rings.length; i++) {
      for (let k = 0; k < sides; k++) {
        const k1 = (k + 1) % sides;
        const a = rings[i][k];
        const b = rings[i][k1];
        const c = rings[i + 1][k1];
        const d = rings[i + 1][k];
        e1.subVectors(ringPos[i][k1], ringPos[i][k]);
        e2.subVectors(ringPos[i + 1][k1], ringPos[i][k]);
        cr.crossVectors(e1, e2);
        if (cr.dot(ringDir[i][k]) >= 0) {
          buf.tri(a, b, c);
          buf.tri(a, c, d);
        } else {
          buf.tri(a, c, b);
          buf.tri(a, d, c);
        }
      }
    }
  }

  private wallRuns(): void {
    const pylons = new MeshBuf();
    for (const wr of (this.level.route.wallRuns ?? []) as Record<string, any>[]) {
      const panels = new MeshBuf();
      const a = wr.points as number[][];
      const sH = dnum(wr.height, 5.4);
      for (let e = 0; e + 1 < a.length; e++) {
        const t = a[e];
        const n = a[e + 1];
        const ix = dnum(n[0]) - dnum(t[0]);
        const cz = dnum(n[2]) - dnum(t[2]);
        const l = Math.hypot(ix, cz);
        if (l < 0.2) continue;
        const u = Math.atan2(ix, cz);
        const dx = (dnum(t[0]) + dnum(n[0])) * 0.5;
        const fy = (dnum(t[1]) + dnum(n[1])) * 0.5 + sH * 0.46;
        const pz = (dnum(t[2]) + dnum(n[2])) * 0.5;
        const hw = 0.09;
        const hh = sH * 0.39;
        const hl = (l + 0.15) / 2;
        const ca = Math.cos(u);
        const sa = Math.sin(u);
        const p = (lx: number, ly: number, lz: number) =>
          new THREE.Vector3(dx + lx * ca + lz * sa, fy + ly, pz - lx * sa + lz * ca);
        for (const sd of [-1.0, 1.0]) {
          const nrm = new THREE.Vector3(sd * ca, 0, -sd * sa);
          panels.quad(p(sd * hw, -hh, -hl), p(sd * hw, -hh, hl), p(sd * hw, hh, hl), p(sd * hw, hh, -hl), nrm, {
            u0: l / 10,
            u1: 0,
            v0: 1,
            v1: 0,
          });
        }
        if (e % 2 === 0 || e === a.length - 2) {
          const base = dnum(t[1]) > 5 ? 7.5 : 0.0;
          const h = Math.max(1.0, dnum(t[1]) + sH * 0.85 - base);
          pylons.box(new THREE.Vector3(dnum(t[0]), base + h * 0.5, dnum(t[2])), new THREE.Vector3(0.32, h, 0.32), 0);
        }
      }

      const m = new THREE.MeshStandardMaterial({
        color: new THREE.Color('#0F1C32'),
        map: this.tex.wallRun,
        emissive: new THREE.Color('#38BDF8'),
        emissiveMap: this.tex.wallRun,
        emissiveIntensity: 0.95,
        roughness: 0.14,
        metalness: 0.35,
        transparent: true,
        opacity: 0.84,
        side: THREE.DoubleSide,
      });
      this.wallRunMats.push(m);
      this.disposables.push(m);
      this.addBuf(panels, m, `WallRunPanel_${wr.id}`);
    }

    const pylonMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#1C2536'),
      roughness: 0.5,
      metalness: 0.72,
    });
    this.disposables.push(pylonMat);
    this.addBuf(pylons, pylonMat, 'WallRunSupportPylons');
  }

  private ringPiers(): void {
    const o = new MeshBuf();
    const bar = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, c: number) => {
      o.cylinder(new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y1, z1), c, c);
    };

    for (const t of (this.level.route.boostRings ?? []) as Record<string, any>[]) {
      if (t.elevatedOverTraffic !== true || t.pierX == null || t.pierZ == null) continue;
      const pos = t.pos as number[];
      const gy = t.groundY != null ? dnum(t.groundY) : dnum(pos[1]) > 7.8 ? 7.5 : 0.0;
      const r = t.bottomY != null ? dnum(t.bottomY) : gy;
      const s = r - gy;
      if (s < 0.5) continue;
      const l = dnum(pos[0]);
      const u = dnum(pos[2]);
      const px = dnum(t.pierX);
      const pz = dnum(t.pierZ);
      const yaw = dnum(t.yaw);
      const m = s + 0.34;
      o.box(new THREE.Vector3(px, gy + m * 0.5, pz), new THREE.Vector3(0.28, m, 0.28), yaw);
      o.box(new THREE.Vector3(px, gy + 0.11, pz), new THREE.Vector3(0.62, 0.22, 0.62), yaw);
      const yb = r + 0.08;
      const vx = l - px;
      const vz = u - pz;
      const b = Math.hypot(vx, vz);
      if (b > 0.1) {
        o.box(
          new THREE.Vector3((px + l) / 2, yb, (pz + u) / 2),
          new THREE.Vector3(0.24, 0.2, b + 0.36),
          Math.atan2(vx, vz),
        );
        const tt = gy + (s >= 2.2 ? 1.94 : 1.69);
        bar(px, Math.max(tt, r - 0.31), pz, lerp(px, l, 0.48), r + 0.04, lerp(pz, u, 0.48), 0.075);
        bar(px, r + 0.3, pz, lerp(px, l, 0.62), yb + 0.06, lerp(pz, u, 0.62), 0.055);
      }
      o.box(new THREE.Vector3(l, r + 0.06, u), new THREE.Vector3(0.84, 0.16, 0.48), yaw);
    }

    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#1B2434'),
      metalness: 0.78,
      roughness: 0.42,
    });
    this.disposables.push(mat);
    this.addBuf(o, mat, 'BoostRingCantileverPiers');
  }

  private transferGuides(): void {
    const buf = new MeshBuf();
    const transfers = (this.level.route.wallToRailTransfers ?? []) as Record<string, any>[];
    for (const t of transfers) {
      const vec = (k: string) => {
        const p = t[k] as number[] | undefined;
        return p ? new THREE.Vector3(dnum(p[0]), dnum(p[1]), dnum(p[2])) : null;
      };
      const a = vec('launchPos');
      const b = vec('apexPos');
      const c = vec('landPos');
      if (!a || !b || !c || a.distanceTo(c) > 28) continue;
      const q = (u: number) =>
        new THREE.Vector3()
          .addScaledVector(a, (1 - u) * (1 - u))
          .addScaledVector(b, 2 * u * (1 - u))
          .addScaledVector(c, u * u);
      for (let e = 0; e < 6; e++) {
        const t0 = 0.14 + (e / 6) * 0.72;
        const t1 = Math.min(0.88, t0 + 0.068);
        const pts: THREE.Vector3[] = [];
        for (let k = 0; k <= 4; k++) pts.push(q(t0 + ((t1 - t0) * k) / 4));
        this.tube(buf, pts, 0.032, 5);
      }
    }
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#38BDF8'),
      transparent: true,
      opacity: 0.3,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.disposables.push(mat);
    this.addBuf(buf, mat, 'WallToRailTransferGuides');
  }

  private secondaryRoads(): void {
    const ways = (this.level.streets.ways ?? []) as Record<string, any>[];
    const wps = this.level.waypoints;
    const routeDist = (x: number, z: number) => {
      let best = Infinity;
      for (let i = 0; i + 1 < wps.length; i++) {
        const a = wps[i];
        const o = wps[i + 1];
        if (a.y > 0.35 && o.y > 0.35) continue;
        const sx = o.x - a.x;
        const sz = o.z - a.z;
        const l = sx * sx + sz * sz;
        const u = l > 1e-6 ? Math.max(0, Math.min(1, ((x - a.x) * sx + (z - a.z) * sz) / l)) : 0;
        const dx = x - (a.x + u * sx);
        const dz = z - (a.z + u * sz);
        best = Math.min(best, dx * dx + dz * dz);
      }
      return Math.sqrt(best);
    };

    const buf = new MeshBuf();
    const marks = new MeshBuf();
    const up = new THREE.Vector3(0, 1, 0);
    const rect = (m: MeshBuf, x: number, z: number, l: number, u: number, w: number, len: number, y: number) => {
      const hw = w / 2;
      const hl = len / 2;
      const p = (a: number, b: number) => new THREE.Vector3(x + u * a + l * b, y, z - l * a + u * b);
      m.quad(p(-hw, -hl), p(hw, -hl), p(hw, hl), p(-hw, hl), up);
    };

    for (const w of ways) {
      if (w.lanes == null) continue;
      const pts = w.points as number[][] | undefined;
      if (!pts || pts.length < 2) continue;
      const width = Math.max(5.2, Math.min(15.5, dnum(w.width, 9)));
      const radiates = w.radiatesFromScramble === true;
      if (radiates || dnum(w.lanes) >= 2 || dnum(w.width) >= 9) {
        for (let e = 0; e + 1 < pts.length; e++) {
          const i0 = pts[e];
          const a0 = pts[e + 1];
          const ix = dnum(i0[0]);
          const iz = dnum(i0[1]);
          const ox = dnum(a0[0]) - ix;
          const oz = dnum(a0[1]) - iz;
          const c = Math.hypot(ox, oz);
          if (c < 4.5) continue;
          const l = ox / c;
          const u = oz / c;
          for (let t = 3; t < c - 3; t += 11.5) {
            const nx = ix + l * t;
            const nz = iz + u * t;
            if (this.inScramblePlaza(nx, nz) || routeDist(nx, nz) < 11.5) {
              continue;
            }
            rect(marks, nx, nz, l, u, 0.22, 3.4, 0.021);
          }
          if (radiates && e === 0 && c >= 10) {
            const sx = ix + l * 4;
            const sz = iz + u * 4;
            if (!this.inScramblePlaza(sx, sz) && routeDist(sx, sz) >= 12.5) {
              rect(marks, sx, sz, l, u, Math.max(5.0, Math.min(10.0, width * 0.78)), 0.42, 0.021);
            }
          }
        }
      }

      for (let e = 0; e + 1 < pts.length; e++) {
        const n = pts[e];
        const r = pts[e + 1];
        const nx = dnum(n[0]);
        const nz = dnum(n[1]);
        const ox = dnum(r[0]) - nx;
        const oz = dnum(r[1]) - nz;
        const c = Math.hypot(ox, oz);
        if (c < 1.2) continue;
        const l = ox / c;
        const u = oz / c;
        const f = Math.max(1, Math.ceil(c / 14));
        const pl = c / f;
        for (let k = 0; k < f; k++) {
          const rr = (k + 0.5) * pl;
          const cx = nx + l * rr;
          const cz = nz + u * rr;
          if (this.inScramblePlaza(cx, cz) || routeDist(cx, cz) < 11.5) {
            continue;
          }
          const hw = width / 2;
          const hl = (pl + 0.9) / 2;
          const p = (a: number, b: number) => new THREE.Vector3(cx + u * a + l * b, 0.012, cz - l * a + u * b);
          buf.quad(p(-hw, -hl), p(hw, -hl), p(hw, hl), p(-hw, hl), up);
        }
      }
    }

    const markMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#DCE4EE'),
      emissive: new THREE.Color('#1A2438'),
      emissiveIntensity: 0.12,
      roughness: 0.34,
      metalness: 0.04,
      side: THREE.DoubleSide,
    });
    const roadMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#162236'),
      emissive: new THREE.Color('#0A1221'),
      emissiveIntensity: 0.22,
      roughness: 0.48,
      metalness: 0.06,
      envMapIntensity: 0.24,
      side: THREE.DoubleSide,
    });
    this.disposables.push(markMat, roadMat);
    this.addBuf(marks, markMat, 'SecondaryRoadMarkings');
    this.addBuf(buf, roadMat, 'SecondaryOsmRoads');
  }

  private river(): void {
    const r = this.level.meta.shibuyaRiver as Record<string, any> | undefined;
    const pts = (r?.points ?? []) as number[][];
    if (pts.length < 2) return;
    const n = dnum(r?.width, 12) * 0.5;
    const water = new MeshBuf();
    const curbs = new MeshBuf();
    const up = new THREE.Vector3(0, 1, 0);

    for (let e = 0; e + 1 < pts.length; e++) {
      const a = pts[e];
      const o = pts[e + 1];
      const dx = dnum(o[0]) - dnum(a[0]);
      const dz = dnum(o[1]) - dnum(a[1]);
      const l = Math.hypot(dx, dz);
      if (l < 1) continue;
      const u = Math.atan2(dx, dz);
      const cx = (dnum(a[0]) + dnum(o[0])) * 0.5;
      const cz = (dnum(a[1]) + dnum(o[1])) * 0.5;
      const ca = Math.cos(u);
      const sa = Math.sin(u);
      const hl = (l + 2) / 2;
      const p = (lx: number, lz: number) => new THREE.Vector3(cx + lx * ca + lz * sa, 0.014, cz - lx * sa + lz * ca);
      water.quad(p(-n, -hl), p(n, -hl), p(n, hl), p(-n, hl), up, {
        u0: 0,
        v0: 0,
        u1: (n * 2) / 6,
        v1: (l + 2) / 6,
      });
      for (const sd of [-1.0, 1.0]) {
        const off = sd * (n + 0.35);
        curbs.box(new THREE.Vector3(cx + off * ca, 0.21, cz - off * sa), new THREE.Vector3(0.65, 0.42, l + 1.2), u);
      }
    }

    const waterMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#07182F'),
      emissive: new THREE.Color('#0C284D'),
      emissiveIntensity: 0.34,
      metalness: 0.28,
      roughness: 0.08,
      side: THREE.DoubleSide,
    });
    const curbMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#243045'),
      roughness: 0.72,
      metalness: 0.3,
    });
    this.disposables.push(waterMat, curbMat);
    this.addBuf(water, waterMat, 'ShibuyaRiverWater');
    this.addBuf(curbs, curbMat, 'ShibuyaRiverCurbs');
  }

  private waterPolygons(): void {
    const polys = (this.level.overview.waterPolygons ?? []) as any[];
    if (polys.length === 0) return;

    const water = new MeshBuf();
    const quay = new MeshBuf();
    const up = new THREE.Vector3(0, 1, 0);
    const e1 = new THREE.Vector3();
    const e2 = new THREE.Vector3();
    const cr = new THREE.Vector3();

    for (const wp of polys) {
      const pts = ShibuyaLevel.pts(wp.points);
      if (pts.length < 3) continue;
      if (
        pts.length > 3 &&
        Math.hypot(pts[0].x - pts[pts.length - 1].x, pts[0].z - pts[pts.length - 1].z) < 0.5
      ) {
        pts.pop();
      }
      if (pts.length < 3) continue;

      const flat: number[] = [];
      for (const p of pts) flat.push(p.x, p.z);
      const tris = triangulatePolygon(flat);
      const base = water.vertexCount;
      for (const p of pts) {
        water.vertex(new THREE.Vector3(p.x, 0.018, p.z), up, p.x * 0.02, p.z * 0.02);
      }
      for (let i = 0; i + 2 < tris.length; i += 3) {
        const p0 = pts[tris[i]];
        const p1 = pts[tris[i + 1]];
        const p2 = pts[tris[i + 2]];
        e1.set(p1.x - p0.x, 0, p1.z - p0.z);
        e2.set(p2.x - p0.x, 0, p2.z - p0.z);
        cr.crossVectors(e1, e2);
        if (cr.y >= 0) {
          water.tri(base + tris[i], base + tris[i + 1], base + tris[i + 2]);
        } else {
          water.tri(base + tris[i], base + tris[i + 2], base + tris[i + 1]);
        }
      }

      for (let i = 0; i < pts.length; i++) {
        const a = pts[i];
        const b = pts[(i + 1) % pts.length];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const len = Math.hypot(dx, dz);
        if (len < 2) continue;
        quay.box(
          new THREE.Vector3((a.x + b.x) * 0.5, 0.18, (a.z + b.z) * 0.5),
          new THREE.Vector3(0.9, 0.36, len + 0.5),
          Math.atan2(dx, dz),
        );
      }
    }

    const waterMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#133154'),
      emissive: new THREE.Color('#3D274D'),
      emissiveIntensity: 0.42,
      metalness: 0.52,
      roughness: 0.14,
      side: THREE.DoubleSide,
    });
    const wUniforms = this.waterUniforms;
    waterMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = wUniforms.uTime;
      shader.uniforms.uSunDir = wUniforms.uSunDir;
      shader.uniforms.uSunCol = wUniforms.uSunCol;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
           varying vec3 vWaterWorldPos;`,
        )
        .replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
           vWaterWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
           uniform float uTime;
           uniform vec3 uSunDir;
           uniform vec3 uSunCol;
           varying vec3 vWaterWorldPos;`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
           float w1 = sin(vWaterWorldPos.x * 0.18 + uTime * 1.7 + vWaterWorldPos.z * 0.11);
           float w2 = cos(vWaterWorldPos.z * 0.24 - uTime * 2.1 + vWaterWorldPos.x * 0.08);
           vec3 wNorm = normalize(vec3((w1 - w2) * 0.075, 1.0, (w1 + w2) * 0.075));
           vec3 viewDirW = normalize(cameraPosition - vWaterWorldPos);
           vec3 halfSun = normalize(normalize(uSunDir) + viewDirW);
           float glint = pow(max(dot(wNorm, halfSun), 0.0), 48.0);
           float fres = pow(1.0 - max(dot(wNorm, viewDirW), 0.0), 3.0);
           totalEmissiveRadiance += uSunCol * (glint * 0.85 + fres * 0.16);`,
        );
    };
    this.waterMat = waterMat;
    const quayMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#27354C'),
      roughness: 0.72,
      metalness: 0.25,
    });
    this.disposables.push(waterMat, quayMat);
    this.addBuf(water, waterMat, 'BahiaDeAsuncionWater');
    this.addBuf(quay, quayMat, 'BahiaDeAsuncionQuay');
  }

  private distantSkyline(): void {
    const b = this.level.overview.bounds as Record<string, number>;
    const minX = Number(b.minX ?? -1250);
    const maxX = Number(b.maxX ?? 1350);
    const minZ = Number(b.minZ ?? -1550);
    const maxZ = Number(b.maxZ ?? 1750);
    const cx0 = (minX + maxX) * 0.5;
    const cz0 = (minZ + maxZ) * 0.5;
    const baseR = Math.max(maxX - minX, maxZ - minZ) * 0.52;

    const rnd = mulberry32(14598366 + 77);
    const walls = new MeshBuf();
    const dummyRoofs = new MeshBuf();
    for (let e = 0; e < 96; e++) {
      const t = (e / 96) * Math.PI * 2 + (rnd() - 0.5) * 0.035;
      const r = baseR + rnd() * 240;
      const a = 24 + rnd() * 34;
      const o = 22 + rnd() * 30;
      const h = 48 + Math.pow(rnd(), 1.25) * 195;
      const cx = cx0 + Math.cos(t) * r;
      const cz = cz0 + Math.sin(t) * r;
      // Leave Bahía de Asunción northern horizon open water
      if (cz < minZ + 380) continue;
      const ca = Math.cos(-t);
      const sa = Math.sin(-t);
      const c = (lx: number, lz: number): XZ => ({
        x: cx + lx * ca + lz * sa,
        z: cz - lx * sa + lz * ca,
      });
      this.prism(walls, dummyRoofs, [c(-a / 2, -o / 2), c(a / 2, -o / 2), c(a / 2, o / 2), c(-a / 2, o / 2)], -0.5, h - 0.5);
    }

    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#243656'),
      map: this.tex.glassBase,
      emissive: new THREE.Color('#7FB3F2'),
      emissiveMap: this.tex.glassGlow,
      emissiveIntensity: 0.52 * 1.6,
      roughness: 0.68,
      metalness: 0.24,
      side: THREE.DoubleSide,
    });
    this.disposables.push(mat);
    this.addBuf(walls, mat, 'DistantAsuncionSkyline360');
  }

  private barriers(): void {
    const frame = new MeshBuf();
    const stripes = new MeshBuf();
    const beacons = new MeshBuf();

    for (const b of (this.level.route.streetBarriers ?? []) as Record<string, any>[]) {
      const pos = b.pos as number[] | undefined;
      if (!pos) continue;
      const o = dnum(pos[0]);
      const c = dnum(pos[2]);
      const l = b.groundY != null ? dnum(b.groundY) : dnum(pos[1]);
      const u = dnum(b.yaw);
      const d = dnum(b.width, 2.8);
      const f = dnum(b.height, 1.15);
      const p = dnum(b.depth, 0.9);
      const m = p * 0.48;
      const h = p * 0.34;
      const g = p * 0.19;
      const top = f - 0.14;
      const cu = Math.cos(u);
      const su = Math.sin(u);
      const w = (x: number, y: number, z: number) =>
        new THREE.Vector3(o + x * cu + z * su, l + y, c - x * su + z * cu);
      const dirW = (x: number, y: number, z: number) =>
        new THREE.Vector3(x * cu + z * su, y, -x * su + z * cu);

      const prof: [number, number][] = [
        [m, 0.0],
        [m, 0.16],
        [h, 0.36],
        [g, top],
        [-g, top],
        [-h, 0.36],
        [-m, 0.16],
        [-m, 0.0],
      ];
      const ex = Math.max(0.8, d - 0.18) / 2;
      for (let k = 0; k < prof.length; k++) {
        const a0 = prof[k];
        const bq = prof[(k + 1) % prof.length];
        const nz = bq[1] - a0[1];
        const ny = -(bq[0] - a0[0]);
        const nl = Math.hypot(nz, ny);
        if (nl < 1e-6) continue;
        frame.quad(
          w(-ex, a0[1], a0[0]),
          w(ex, a0[1], a0[0]),
          w(ex, bq[1], bq[0]),
          w(-ex, bq[1], bq[0]),
          dirW(0, ny / nl, nz / nl),
        );
      }
      for (const sx of [-ex, ex]) {
        const n = dirW(Math.sign(sx), 0, 0);
        const cIdx = frame.vertex(w(sx, top * 0.5, 0), n, 0.5, 0.5);
        const ring = prof.map((q) => frame.vertex(w(sx, q[1], q[0]), n, 0, 0));
        for (let k = 0; k < ring.length; k++) {
          const i0 = ring[k];
          const i1 = ring[(k + 1) % ring.length];
          if (sx > 0) frame.tri(cIdx, i0, i1);
          else frame.tri(cIdx, i1, i0);
        }
      }
      for (const e of [-1.0, 1.0]) {
        frame.box(w(d * 0.45 * e, 0.09, 0), new THREE.Vector3(0.2, 0.18, p * 1.04), u);
      }

      const sw = d * 0.88;
      const sh = 0.36;
      const sY = 0.36 + (top - 0.36) * 0.44;
      const sZ = h + (g - h) * 0.44 + 0.068;
      const ang = Math.atan2(h - g, Math.max(0.2, top - 0.36));
      for (const e of [1.0, -1.0]) {
        const upY = Math.cos(ang);
        const upZ = -Math.sin(ang) * e;
        const nY = Math.sin(ang);
        const nZ = Math.cos(ang) * e;
        const q = (x: number, y: number) => w(x * e, sY + y * upY, sZ * e + y * upZ);
        stripes.quad(q(-sw / 2, -sh / 2), q(sw / 2, -sh / 2), q(sw / 2, sh / 2), q(-sw / 2, sh / 2), dirW(0, nY, nZ), {
          u0: 0,
          u1: 2.2,
          v0: 1,
          v1: 0,
        });
      }
      beacons.box(w(0, f - 0.08, 0), new THREE.Vector3(d * 0.94, 0.14, g * 1.85), u);
    }

    const frameMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#202B3D'),
      roughness: 0.56,
      metalness: 0.38,
    });
    const stripeMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.tex.hazardStripe,
      emissive: new THREE.Color('#F59E0B'),
      emissiveMap: this.tex.hazardStripe,
      emissiveIntensity: 0.52,
      roughness: 0.34,
      metalness: 0.18,
      side: THREE.DoubleSide,
    });
    const beaconMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#FF5A1A'),
      emissive: new THREE.Color('#FF4F00'),
      emissiveIntensity: 2.2,
      roughness: 0.24,
    });
    this.disposables.push(frameMat, stripeMat, beaconMat);
    this.addBuf(frame, frameMat, 'StreetBarrierFrames');
    this.addBuf(stripes, stripeMat, 'StreetBarrierHazardStripes');
    this.addBuf(beacons, beaconMat, 'StreetBarrierWarningBeacons');
  }

  dispose(): void {
    this.city?.disposables.forEach((d) => d.dispose());
    this.glbWorld?.dispose();
    for (const r of this.archRigs) r.dispose();
    for (const d of this.disposables) d.dispose();
  }
}
