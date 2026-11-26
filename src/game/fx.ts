import * as THREE from 'three';
import { mulberry32 } from './osmCity';

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

export interface FxFrame {
  time: number;
  mapsMorph: number;
  heroX: number;
  heroY: number;
  heroZ: number;
  heroYaw: number;
  groundY: number;
  speed: number;
  overcharge: number;
  skyDrop: boolean;
  finale: boolean;
  railGrind: boolean;
  wallRun: boolean;
  sparksActive: boolean;
  heroVisible: boolean;
  rainVisible: boolean;
  petalMode: 'petals' | 'fireflies' | 'rain';
  rainIntensity: number;
  sparkX: number;
  sparkY: number;
  sparkZ: number;
  camX: number;
  camY: number;
  camZ: number;
  pixelSize: number;
  driftCars: ReadonlyArray<{ x: number; y: number; z: number; yaw: number }>;
}

export function createFxFrame(): FxFrame {
  return {
    time: 0,
    mapsMorph: 1,
    heroX: 0,
    heroY: 0,
    heroZ: 0,
    heroYaw: 0,
    groundY: 0,
    speed: 0,
    overcharge: 0,
    skyDrop: false,
    finale: false,
    railGrind: false,
    wallRun: false,
    sparksActive: false,
    heroVisible: true,
    rainVisible: true,
    petalMode: 'petals',
    rainIntensity: 0.15,
    sparkX: 0,
    sparkY: 0,
    sparkZ: 0,
    camX: 0,
    camY: 6,
    camZ: 0,
    pixelSize: 0.0016,
    driftCars: [],
  };
}

class VelocityBillboardBatch {
  readonly mesh: THREE.Mesh;
  readonly posSizeData: Float32Array;
  readonly dirLenData: Float32Array;
  readonly colorData: Float32Array;
  private readonly posSizeAttr: THREE.InstancedBufferAttribute;
  private readonly dirLenAttr: THREE.InstancedBufferAttribute;
  private readonly colorAttr: THREE.InstancedBufferAttribute;
  private readonly geo: THREE.InstancedBufferGeometry;
  private readonly mat: THREE.ShaderMaterial;

  constructor(
    name: string,
    capacity: number,
    texture: THREE.Texture,
    additive: boolean,
  ) {
    this.posSizeData = new Float32Array(capacity * 4);
    this.dirLenData = new Float32Array(capacity * 4);
    this.colorData = new Float32Array(capacity * 4);

    this.geo = new THREE.InstancedBufferGeometry();
    const base = new THREE.PlaneGeometry(1, 1);
    this.geo.index = base.index;
    this.geo.setAttribute('position', base.getAttribute('position'));
    this.geo.setAttribute('uv', base.getAttribute('uv'));

    this.posSizeAttr = new THREE.InstancedBufferAttribute(this.posSizeData, 4);
    this.posSizeAttr.setUsage(THREE.DynamicDrawUsage);
    this.dirLenAttr = new THREE.InstancedBufferAttribute(this.dirLenData, 4);
    this.dirLenAttr.setUsage(THREE.DynamicDrawUsage);
    this.colorAttr = new THREE.InstancedBufferAttribute(this.colorData, 4);
    this.colorAttr.setUsage(THREE.DynamicDrawUsage);

    this.geo.setAttribute('aPosSize', this.posSizeAttr);
    this.geo.setAttribute('aDirLen', this.dirLenAttr);
    this.geo.setAttribute('aColor', this.colorAttr);
    this.geo.instanceCount = 0;

    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: texture },
      },
      vertexShader: `
        attribute vec4 aPosSize;
        attribute vec4 aDirLen;
        attribute vec4 aColor;
        varying vec2 vUv;
        varying vec4 vColor;
        void main() {
          vUv = uv;
          vColor = aColor;
          vec3 center = aPosSize.xyz;
          float w = aPosSize.w;
          vec3 dir = aDirLen.xyz;
          float len = aDirLen.w;
          vec3 toCam = cameraPosition - center;
          vec3 side = cross(toCam, dir);
          float sl = length(side);
          side = sl > 1e-5 ? (side / sl) : vec3(1.0, 0.0, 0.0);
          vec3 worldPos = center + side * (position.x * w) + dir * (position.y * len);
          gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D uMap;
        varying vec2 vUv;
        varying vec4 vColor;
        void main() {
          vec4 t = texture2D(uMap, vUv);
          float a = t.a * vColor.a;
          if (a < 0.002) discard;
          gl_FragColor = vec4(t.rgb * vColor.rgb, a);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });

    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.name = name;
    this.mesh.frustumCulled = false;
  }

  setInstance(
    i: number,
    cx: number,
    cy: number,
    cz: number,
    w: number,
    len: number,
    dx: number,
    dy: number,
    dz: number,
    r: number,
    g: number,
    b: number,
    a: number,
  ): void {
    const o = i * 4;
    this.posSizeData[o] = cx;
    this.posSizeData[o + 1] = cy;
    this.posSizeData[o + 2] = cz;
    this.posSizeData[o + 3] = w;

    this.dirLenData[o] = dx;
    this.dirLenData[o + 1] = dy;
    this.dirLenData[o + 2] = dz;
    this.dirLenData[o + 3] = len;

    this.colorData[o] = r;
    this.colorData[o + 1] = g;
    this.colorData[o + 2] = b;
    this.colorData[o + 3] = a;
  }

  commit(count: number): void {
    this.geo.instanceCount = count;
    this.posSizeAttr.needsUpdate = true;
    this.dirLenAttr.needsUpdate = true;
    this.colorAttr.needsUpdate = true;
  }

  dispose(): void {
    this.geo.dispose();
    this.mat.dispose();
  }
}

interface Spark {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  floorY: number;
  age: number;
  life: number;
  tint: number; // 0 = fire/gold, 1 = cyan water/shield, 2 = emerald terere, 3 = red/white/blue firework
}

interface ArcBolt {
  active: boolean;
  timer: number;
  duration: number;
  from: THREE.Vector3;
  to: THREE.Vector3;
}

export class NeonFx {
  static readonly kTrail = 30;
  static readonly kSparks = 220;
  static readonly kArcs = 4;
  static readonly kArcSegs = 12;
  static readonly kSmokeTrails = 8;
  static readonly kSmokePts = 18;
  static readonly kRain = 340;

  private readonly rng: () => number;
  private fxSeed = 99;
  private rand(): number {
    this.fxSeed = (Math.imul(this.fxSeed, 1664525) + 1013904223) >>> 0;
    return this.fxSeed / 4294967296;
  }

  private readonly trailBatch: VelocityBillboardBatch;
  private readonly trail: THREE.Vector3[] = Array.from(
    { length: NeonFx.kTrail },
    () => new THREE.Vector3(-48, 0.6, -5.2),
  );
  private trailInit = false;

  private readonly sparkBatch: VelocityBillboardBatch;
  private readonly sparks: Spark[] = Array.from({ length: NeonFx.kSparks }, () => ({
    active: false,
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    floorY: 0,
    age: 0,
    life: 0.35,
    tint: 0,
  }));
  private sparkCursor = 0;
  private sparkAccum = 0;

  private readonly shadowNode: THREE.Mesh;
  private readonly shadowMat: THREE.MeshBasicMaterial;

  private readonly arcBatch: VelocityBillboardBatch;
  private readonly arcBolts: ArcBolt[] = Array.from({ length: NeonFx.kArcs }, () => ({
    active: false,
    timer: 0,
    duration: 0.24,
    from: new THREE.Vector3(),
    to: new THREE.Vector3(),
  }));
  private arcCursor = 0;

  private readonly ringNode: THREE.Mesh;
  private readonly ringMat: THREE.MeshBasicMaterial;
  private mapsWaveTime = -1;
  private finaleShockTime = -1;

  private readonly rainBatch: VelocityBillboardBatch;
  private readonly rainSeeds = new Float32Array(NeonFx.kRain * 4);

  private readonly smokeBatch: VelocityBillboardBatch;
  private readonly smoke = Array.from({ length: NeonFx.kSmokeTrails }, () => ({
    initialized: false,
    points: Array.from({ length: NeonFx.kSmokePts }, () => new THREE.Vector3(0, -99, 0)),
  }));

  private readonly _a = new THREE.Vector3();
  private readonly _b = new THREE.Vector3();
  private readonly _c = new THREE.Vector3();
  private readonly _ca = new THREE.Color(0xff6b1a);
  private readonly _cb = new THREE.Color(0x38bdf8);
  private readonly _arcCol = new THREE.Color(0xffe6b5);
  private readonly _rainCol = new THREE.Color(0x9ec5fe);
  private readonly disposables: Array<{ dispose: () => void }> = [];

  constructor(root: THREE.Object3D, seed = 14598366) {
    this.rng = mulberry32(seed + 509);

    const trailTex = NeonFx.profileTexture((u) => Math.pow(Math.max(1 - Math.abs(u * 2 - 1), 1e-4), 1.65));
    this.trailBatch = new VelocityBillboardBatch('PegmanPlasmaSlipstream', NeonFx.kTrail, trailTex, true);
    root.add(this.trailBatch.mesh);
    this.disposables.push(trailTex, this.trailBatch);

    const sparkTex = NeonFx.sparkTexture();
    this.sparkBatch = new VelocityBillboardBatch('BallisticAnisotropicFootSparks', NeonFx.kSparks, sparkTex, true);
    root.add(this.sparkBatch.mesh);
    this.disposables.push(sparkTex, this.sparkBatch);

    const shadowTex = NeonFx.contactShadowTexture();
    const shadowGeo = new THREE.PlaneGeometry(1.55, 1.55);
    shadowGeo.rotateX(-Math.PI / 2);
    this.shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
    });
    this.shadowNode = new THREE.Mesh(shadowGeo, this.shadowMat);
    this.shadowNode.name = 'PegmanGroundContactShadow';
    root.add(this.shadowNode);
    this.disposables.push(shadowTex, shadowGeo, this.shadowMat);

    const arcTex = NeonFx.profileTexture((u) => Math.pow(1 - Math.abs(u * 2 - 1), 0.6));
    this.arcBatch = new VelocityBillboardBatch('NeonElectricArcBolts', NeonFx.kArcs * NeonFx.kArcSegs, arcTex, true);
    root.add(this.arcBatch.mesh);
    this.disposables.push(arcTex, this.arcBatch);

    const ringGeo = new THREE.RingGeometry(0.82, 1, 48);
    ringGeo.rotateX(-Math.PI / 2);
    this.ringMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.26, 0.52, 0.96),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.ringNode = new THREE.Mesh(ringGeo, this.ringMat);
    this.ringNode.name = 'ShibuyaShockwaveRing';
    this.ringNode.visible = false;
    root.add(this.ringNode);
    this.disposables.push(ringGeo, this.ringMat);

    for (let e = 0; e < NeonFx.kRain; e++) {
      this.rainSeeds[e * 4] = (this.rng() - 0.5) * 62;
      this.rainSeeds[e * 4 + 1] = this.rng() * 28;
      this.rainSeeds[e * 4 + 2] = (this.rng() - 0.5) * 62;
      this.rainSeeds[e * 4 + 3] = 22 + this.rng() * 14;
    }
    const rainTex = NeonFx.profileTexture((u) => Math.min(1, (1 - Math.abs(u * 2 - 1)) * 1.6));
    this.rainBatch = new VelocityBillboardBatch('ShibuyaRainStreaks', NeonFx.kRain, rainTex, false);
    root.add(this.rainBatch.mesh);
    this.disposables.push(rainTex, this.rainBatch);

    const smokeTex = NeonFx.smokeTexture();
    this.smokeBatch = new VelocityBillboardBatch(
      'ScrambleDriftTireSmoke',
      NeonFx.kSmokeTrails * (NeonFx.kSmokePts - 1),
      smokeTex,
      false,
    );
    root.add(this.smokeBatch.mesh);
    this.disposables.push(smokeTex, this.smokeBatch);
  }

  reset(): void {
    for (const a of this.arcBolts) {
      a.active = false;
      a.timer = 0;
    }
    this.ringNode.visible = false;
    this.mapsWaveTime = -1;
    this.finaleShockTime = -1;
    for (const s of this.sparks) s.active = false;
    for (const t of this.smoke) t.initialized = false;
    this.trailInit = false;
  }

  resetTrail(x: number, y: number, z: number): void {
    for (const p of this.trail) p.set(x, y, z);
    this.trailInit = true;
  }

  spawnArc(from: THREE.Vector3, to: THREE.Vector3, duration = 0.24): void {
    if (from.distanceToSquared(to) > 1296) return;
    const a = this.arcBolts[this.arcCursor % NeonFx.kArcs];
    this.arcCursor++;
    a.active = true;
    a.timer = 0;
    a.duration = duration;
    a.from.copy(from);
    a.to.copy(to);
  }

  sparkBurst(e: THREE.Vector3, count: number, n = 1, r = 2.8, floor = 0, tint = 0): void {
    for (let k = 0; k < count; k++) {
      const t = this.rand() * Math.PI * 2;
      const a = (2.8 + this.rand() * 6.8) * n;
      this.spawnSpark(
        e.x + (this.rand() - 0.5) * 0.35,
        e.y + 0.15 + this.rand() * 0.4,
        e.z + (this.rand() - 0.5) * 0.35,
        Math.cos(t) * a,
        r + this.rand() * 4.5,
        Math.sin(t) * a,
        0.26 + this.rand() * 0.32,
        floor,
        tint,
      );
    }
  }

  waterSplash(e: THREE.Vector3): void {
    this.sparkBurst(e, 26, 1.3, 4.2, Math.max(0, e.y - 0.1), 1);
  }

  shieldBurst(e: THREE.Vector3): void {
    this.sparkBurst(e, 32, 1.85, 3.6, Math.max(0, e.y - 0.5), 1);
    if (this.mapsWaveTime < 0 && this.finaleShockTime < 0) {
      this.ringNode.position.set(e.x, Math.max(0.12, e.y), e.z);
      this.ringMat.color.setHex(0x38bdf8);
      this.ringNode.scale.setScalar(1.8);
      this.ringMat.opacity = 0.62;
      this.ringNode.visible = true;
      this.mapsWaveTime = 0.72;
    }
  }

  chipaBurst(e: THREE.Vector3, tint = 0): void {
    this.sparkBurst(e, 14, 0.95, 2.5, Math.max(0, e.y - 0.6), tint);
  }

  finaleFireworks(center: THREE.Vector3): void {
    for (let b = 0; b < 3; b++) {
      const ang = (b / 3) * Math.PI * 2 + this.rand() * 0.8;
      const ox = center.x + Math.cos(ang) * (5 + this.rand() * 6);
      const oy = center.y + 4.5 + this.rand() * 5;
      const oz = center.z + Math.sin(ang) * (5 + this.rand() * 6);
      for (let k = 0; k < 22; k++) {
        const theta = this.rand() * Math.PI * 2;
        const phi = this.rand() * Math.PI - Math.PI * 0.5;
        const spd = 4.5 + this.rand() * 7.5;
        this.spawnSpark(
          ox,
          oy,
          oz,
          Math.cos(theta) * Math.cos(phi) * spd,
          Math.sin(phi) * spd + 2.5,
          Math.sin(theta) * Math.cos(phi) * spd,
          0.55 + this.rand() * 0.45,
          center.y,
          3 + (b % 3), // 3=red, 4=white, 5=blue tricolor firework
        );
      }
    }
  }

  mapsExtrudeWave(x: number, z: number): void {
    this.mapsWaveTime = 0;
    this.ringNode.position.set(x, 0.25, z);
    this.ringMat.color.setHex(0x4285f4);
    this.ringNode.visible = true;
  }

  finaleShock(x: number, z: number): void {
    this.finaleShockTime = 0;
    this.ringNode.position.set(x, 22.18, z);
    this.ringMat.color.setHex(0xff4f00);
    this.ringNode.visible = true;
    this.finaleFireworks(this._a.set(x, 22.2, z));
  }

  roofVault(t: THREE.Vector3): void {
    this.sparkBurst(t, 26, 1.55, 4.4, Math.max(0, t.y - 1.65));
    if (this.mapsWaveTime < 0 && this.finaleShockTime < 0) {
      this.ringNode.position.set(t.x, Math.max(0.08, t.y - 1.55), t.z);
      this.ringMat.color.setHex(0x38bdf8);
      this.ringNode.scale.setScalar(2.2);
      this.ringMat.opacity = 0.48;
      this.ringNode.visible = true;
      this.mapsWaveTime = 0.85;
    }
    this.spawnArc(t, this._a.set(t.x, t.y + 1.1, t.z), 0.2);
  }

  private spawnSpark(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    life = 0.32,
    floorY = 0,
    tint = 0,
  ): void {
    const u = this.sparks[this.sparkCursor];
    this.sparkCursor = (this.sparkCursor + 1) % NeonFx.kSparks;
    u.active = true;
    u.x = x;
    u.y = y;
    u.z = z;
    u.vx = vx;
    u.vy = vy;
    u.vz = vz;
    u.floorY = floorY;
    u.age = 0;
    u.life = Math.max(0.08, life);
    u.tint = tint;
  }

  update(dt: number, f: FxFrame): void {
    const camX = f.camX;
    const camY = f.camY;
    const camZ = f.camZ;
    const visible = f.mapsMorph > 0.03;

    // --- trail
    const sx = f.heroX;
    const sy = f.heroY + 0.92;
    const sz = f.heroZ;
    const u = this.trail[0].distanceToSquared(this._a.set(sx, sy, sz));
    if (!this.trailInit || u > 16) {
      this.resetTrail(sx, sy, sz);
    } else if (dt > 0 && u >= 0.0064) {
      for (let e = NeonFx.kTrail - 1; e > 0; e--) {
        this.trail[e].copy(this.trail[e - 1]);
      }
      this.trail[0].set(sx, sy, sz);
    }

    const drop = f.skyDrop;
    const intensity =
      f.mapsMorph <= 0.03 || f.finale || (!drop && f.speed < 3)
        ? 0.0
        : drop
          ? 0.55
          : Math.max(0.16, Math.min(0.92, 0.24 + f.speed / 42));
    this.trailBatch.mesh.visible = intensity > 0.02;
    if (this.trailBatch.mesh.visible) {
      const oc = f.overcharge;
      const width = drop ? 0.28 : 0.21 + oc * 0.14;
      let n = 0;
      for (let r = 0; r < NeonFx.kTrail - 1; r++) {
        const p0 = this.trail[r];
        const p1 = this.trail[r + 1];
        this._b.subVectors(p0, p1);
        const len = this._b.length();
        if (len < 1e-4) continue;
        const l0 = r / 29;
        const l1 = (r + 1) / 29;
        const lm = (l0 + l1) * 0.5;
        const hw = Math.pow(Math.max(0, 1 - lm), 1.35) * width;
        const along = smoothstep(0, 0.14, lm) * (1 - smoothstep(0.55, 1.0, lm));
        const alpha = along * Math.max(0, Math.min(1, intensity)) * 0.44;
        const mixT = Math.max(0, Math.min(1, lm * 0.6 + oc * 0.55));
        const gain = 1.30 + 0.65 * oc;
        this.trailBatch.setInstance(
          n++,
          (p0.x + p1.x) * 0.5,
          (p0.y + p1.y) * 0.5,
          (p0.z + p1.z) * 0.5,
          hw * 2,
          len * 1.04,
          this._b.x / len,
          this._b.y / len,
          this._b.z / len,
          lerp(this._ca.r, this._cb.r, mixT) * gain,
          lerp(this._ca.g, this._cb.g, mixT) * gain,
          lerp(this._ca.b, this._cb.b, mixT) * gain,
          alpha,
        );
      }
      this.trailBatch.commit(n);
      this.trailBatch.mesh.visible = n > 0;
    }

    // --- sparks
    const rate =
      f.sparksActive || f.railGrind || f.wallRun ? 92.0 : f.overcharge > 0.45 ? 34.0 : 0.0;
    if (rate > 0 && dt > 0 && f.mapsMorph > 0.3) {
      this.sparkAccum += rate * dt;
      const t = Math.min(8, Math.floor(this.sparkAccum));
      this.sparkAccum -= t;
      const rail = f.railGrind;
      const ax = rail ? f.heroX : f.sparkX;
      const ay = rail ? f.heroY : f.sparkY;
      const az = rail ? f.heroZ : f.sparkZ;
      const cx = -Math.sin(f.heroYaw);
      const cz = -Math.cos(f.heroYaw);
      for (let e = 0; e < t; e++) {
        this.spawnSpark(
          ax + (this.rand() - 0.5) * (rail ? 0.12 : 0.24),
          ay + (rail ? 0.03 : 0.05),
          az + (this.rand() - 0.5) * (rail ? 0.12 : 0.24),
          cx * (5.5 + this.rand() * 7.5) + (this.rand() - 0.5) * 3.8,
          1.8 + this.rand() * 3.8,
          cz * (5.5 + this.rand() * 7.5) + (this.rand() - 0.5) * 3.8,
          0.26 + this.rand() * 0.34,
          f.groundY,
        );
      }
    }
    this.updateSparks(dt);

    // --- arcs
    {
      let n = 0;
      for (const t of this.arcBolts) {
        if (t.active) {
          t.timer += dt;
          if (t.timer >= t.duration) t.active = false;
        }
        if (!t.active) continue;
        this._a.copy(t.from);
        for (let e = 0; e < NeonFx.kArcSegs; e++) {
          const k = (e + 1) / NeonFx.kArcSegs;
          this._b.copy(t.from).multiplyScalar(1 - k).addScaledVector(t.to, k);
          if (e < NeonFx.kArcSegs - 1) {
            const j = 0.65 * Math.sin(k * Math.PI);
            this._b.x += (this.rand() - 0.5) * j;
            this._b.y += (this.rand() - 0.5) * j;
            this._b.z += (this.rand() - 0.5) * j;
          }
          this._c.subVectors(this._b, this._a);
          const len = this._c.length();
          if (len > 1e-4) {
            const dist = Math.hypot(this._a.x - camX, this._a.y - camY, this._a.z - camZ);
            this.arcBatch.setInstance(
              n++,
              (this._a.x + this._b.x) * 0.5,
              (this._a.y + this._b.y) * 0.5,
              (this._a.z + this._b.z) * 0.5,
              Math.max(0.004, dist * f.pixelSize * 1.6),
              len,
              this._c.x / len,
              this._c.y / len,
              this._c.z / len,
              this._arcCol.r * 1.6,
              this._arcCol.g * 1.6,
              this._arcCol.b * 1.6,
              0.95,
            );
          }
          this._a.copy(this._b);
        }
      }
      this.arcBatch.commit(n);
      this.arcBatch.mesh.visible = n > 0;
    }

    // --- shockwave
    if (this.mapsWaveTime >= 0) {
      this.mapsWaveTime += dt;
      const e = this.mapsWaveTime / 1.15;
      if (e >= 1) {
        this.mapsWaveTime = -1;
        this.ringNode.visible = false;
      } else {
        this.ringNode.scale.setScalar(4 + e * 165);
        this.ringMat.opacity = (1 - e) * 0.72;
      }
    } else if (this.finaleShockTime >= 0) {
      this.finaleShockTime += dt;
      const e = this.finaleShockTime / 1.8;
      if (e >= 1) {
        this.finaleShockTime = -1;
        this.ringNode.visible = false;
      } else {
        this.ringNode.scale.setScalar(3 + e * 220);
        this.ringMat.opacity = (1 - e) * 0.85;
      }
    }

    // --- contact shadow
    this.shadowNode.visible = visible && f.heroVisible;
    if (this.shadowNode.visible) {
      const h = Math.max(0, f.heroY - f.groundY);
      this.shadowNode.position.set(f.heroX, f.groundY + 0.028, f.heroZ);
      const r = 1 + Math.min(0.65, h * 0.14);
      this.shadowNode.scale.set(r, 1, r);
      this.shadowMat.opacity = Math.max(0, Math.min(0.64, 0.64 * Math.exp(-0.95 * h)));
    }

    // --- weather atmosphere: Tajy petals / nocturnal fireflies / storm rain
    {
      const morph = Math.max(0, Math.min(1, f.mapsMorph));
      if (f.petalMode === 'petals') {
        const count = Math.floor(NeonFx.kRain * 0.45);
        for (let e = 0; e < count; e++) {
          const a = this.rainSeeds[e * 4];
          const o0 = this.rainSeeds[e * 4 + 1];
          const s0 = this.rainSeeds[e * 4 + 2];
          const spd = 2.6 + (this.rainSeeds[e * 4 + 3] % 2.4);
          const l = (((o0 - f.time * spd) % 24) + 24) % 24;
          const sway = Math.sin(f.time * 1.4 + e * 0.9) * 1.3;
          const px = camX + a + sway;
          const py = Math.max(0.2, camY - 8 + l);
          const pz = camZ + s0 + Math.cos(f.time * 1.1 + e) * 1.1;
          const gold = e % 4 === 0;
          this.rainBatch.setInstance(
            e,
            px,
            py,
            pz,
            0.11,
            0.19,
            0.35,
            -0.88,
            0.25,
            gold ? 0.98 : 0.96,
            gold ? 0.80 : 0.45,
            gold ? 0.15 : 0.72,
            0.62 * morph,
          );
        }
        this.rainBatch.commit(count);
      } else if (f.petalMode === 'fireflies') {
        const count = Math.floor(NeonFx.kRain * 0.32);
        for (let e = 0; e < count; e++) {
          const a = this.rainSeeds[e * 4];
          const o0 = this.rainSeeds[e * 4 + 1];
          const s0 = this.rainSeeds[e * 4 + 2];
          const l = (((o0 + f.time * 0.85) % 22) + 22) % 22;
          const px = camX + a + Math.sin(f.time * 0.9 + e) * 1.6;
          const py = Math.max(0.3, camY - 9 + l);
          const pz = camZ + s0 + Math.cos(f.time * 0.8 + e * 1.3) * 1.6;
          const tw = 0.45 + 0.55 * Math.sin(f.time * 4.2 + e * 2.1);
          const cyan = e % 3 === 0;
          this.rainBatch.setInstance(
            e,
            px,
            py,
            pz,
            0.09,
            0.09,
            0,
            1,
            0,
            cyan ? 0.25 : 0.98,
            cyan ? 0.82 : 0.88,
            cyan ? 1.0 : 0.35,
            0.58 * tw * morph,
          );
        }
        this.rainBatch.commit(count);
      } else {
        const alpha = (0.08 + 0.32 * Math.max(0.2, f.rainIntensity)) * morph;
        const lx = -0.22;
        const ly = -1.75;
        const lz = -0.14;
        const len = Math.sqrt(lx * lx + ly * ly + lz * lz);
        const dx = lx / len;
        const dy = ly / len;
        const dz = lz / len;
        for (let e = 0; e < NeonFx.kRain; e++) {
          const a = this.rainSeeds[e * 4];
          const o0 = this.rainSeeds[e * 4 + 1];
          const s0 = this.rainSeeds[e * 4 + 2];
          const c0 = this.rainSeeds[e * 4 + 3] * (0.95 + 0.55 * f.rainIntensity);
          const l = (((o0 - f.time * c0) % 28) + 28) % 28;
          const px = camX + a;
          const py = Math.max(0.2, camY - 10 + l);
          const pz = camZ + s0;
          const dist = Math.sqrt(a * a + (py - camY) * (py - camY) + s0 * s0);
          this.rainBatch.setInstance(
            e,
            px + lx * 0.5,
            py + ly * 0.5,
            pz + lz * 0.5,
            Math.max(0.015, dist * f.pixelSize * 1.55),
            len,
            dx,
            dy,
            dz,
            this._rainCol.r,
            this._rainCol.g,
            this._rainCol.b,
            alpha,
          );
        }
        this.rainBatch.commit(NeonFx.kRain);
      }
      this.rainBatch.mesh.visible = f.rainVisible && morph > 0.04;
    }

    // --- drift smoke
    this.smokeBatch.mesh.visible = visible;
    if (visible) this.syncSmoke(dt, f);
  }

  private updateSparks(dt: number): void {
    let a = 0;
    const drag = Math.exp(-1.8 * dt);
    for (const l of this.sparks) {
      if (!l.active) continue;
      l.age += dt;
      if (l.age >= l.life) {
        l.active = false;
        continue;
      }
      l.vy -= 9.81 * dt;
      l.vx *= drag;
      l.vz *= drag;
      l.x += l.vx * dt;
      l.y += l.vy * dt;
      l.z += l.vz * dt;
      if (l.y < l.floorY + 0.02) {
        l.y = l.floorY + 0.02;
        if (l.vy < -0.6) {
          l.vy = -l.vy * 0.42;
          l.vx *= 0.82;
          l.vz *= 0.82;
        } else {
          l.vy = 0;
        }
      }
      const sp = Math.sqrt(l.vx * l.vx + l.vy * l.vy + l.vz * l.vz);
      const heat = Math.max(0, Math.min(1, 1 - l.age / l.life));
      const len = Math.max(0.16, Math.min(1.35, 0.18 + sp * 0.072));
      const w = 0.036 * (0.75 + heat * 0.55);
      let r = 1.0;
      let g = lerp(0.4, 1.0, heat);
      let b = lerp(0.22, 1.0, heat);
      if (l.tint === 1) {
        r = lerp(0.15, 0.72, heat);
        g = lerp(0.68, 0.96, heat);
        b = 1.0;
      } else if (l.tint === 2) {
        r = lerp(0.08, 0.45, heat);
        g = 1.0;
        b = lerp(0.45, 0.82, heat);
      } else if (l.tint === 3) {
        r = 1.0;
        g = lerp(0.16, 0.45, heat);
        b = lerp(0.16, 0.35, heat);
      } else if (l.tint === 4) {
        r = 1.0;
        g = 1.0;
        b = 1.0;
      } else if (l.tint === 5) {
        r = lerp(0.18, 0.55, heat);
        g = lerp(0.42, 0.78, heat);
        b = 1.0;
      }
      const gain = 1.8 + 1.4 * heat;
      this.sparkBatch.setInstance(
        a++,
        l.x,
        l.y,
        l.z,
        w,
        len,
        sp > 1e-4 ? l.vx / sp : 0,
        sp > 1e-4 ? l.vy / sp : 1,
        sp > 1e-4 ? l.vz / sp : 0,
        r * gain,
        g * gain,
        b * gain,
        Math.max(0, Math.min(1, heat * 1.15)),
      );
    }
    this.sparkBatch.commit(a);
    this.sparkBatch.mesh.visible = a > 0;
  }

  private syncSmoke(dt: number, f: FxFrame): void {
    let n = 0;
    const cars = f.driftCars;
    const s = Math.min(4, cars.length);
    for (let ci = 0; ci < s; ci++) {
      const c = cars[ci];
      const yaw = c.yaw;
      const u = Math.sin(yaw);
      const dd = Math.cos(yaw);
      const fx = dd;
      const pz = -u;
      for (let e = 0; e < 2; e++) {
        const l = this.smoke[ci * 2 + e];
        const h = e === 0 ? -0.78 : 0.78;
        const g = c.x - u * 1.38 + fx * h;
        const y0 = c.y + 0.16;
        const v = c.z - dd * 1.38 + pz * h;
        const p0 = l.points[0];
        const b = (g - p0.x) * (g - p0.x) + (v - p0.z) * (v - p0.z);
        if (!l.initialized || b > 25) {
          for (let k = 0; k < NeonFx.kSmokePts; k++) {
            l.points[k].set(g, y0 + k * 0.04, v);
          }
          l.initialized = true;
        } else if (dt > 0 && b > 0.12) {
          for (let k = NeonFx.kSmokePts - 1; k > 0; k--) {
            l.points[k].copy(l.points[k - 1]);
            l.points[k].y += 0.045;
          }
          l.points[0].set(g, y0, v);
        }
        for (let k = 0; k < NeonFx.kSmokePts - 1; k++) {
          const a0 = l.points[k];
          const a1 = l.points[k + 1];
          this._b.subVectors(a0, a1);
          const len = this._b.length();
          if (len < 1e-4) continue;
          const um = (k + 0.5) / 17;
          const hw = 0.22 + um * 0.68;
          const along = smoothstep(0, 0.16, um) * (1 - smoothstep(0.32, 1.0, um));
          const billow = 0.5 + 0.35 * Math.sin(f.time * 2.2 + k * 0.9 + ci * 1.7 + e);
          const alpha = along * (0.38 + 0.62 * billow) * 0.32 * 0.6;
          this.smokeBatch.setInstance(
            n++,
            (a0.x + a1.x) * 0.5,
            (a0.y + a1.y) * 0.5,
            (a0.z + a1.z) * 0.5,
            hw * 2,
            len * 1.05,
            this._b.x / len,
            this._b.y / len,
            this._b.z / len,
            lerp(0.58, 0.84, billow),
            lerp(0.68, 0.89, billow),
            lerp(0.82, 0.96, billow),
            alpha,
          );
        }
      }
    }
    this.smokeBatch.commit(n);
    this.smokeBatch.mesh.visible = n > 0;
  }

  dispose(): void {
    for (const d of this.disposables) d.dispose();
  }

  private static profileTexture(across: (u: number) => number): THREE.DataTexture {
    const w = 32;
    const h = 32;
    const px = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const u = (x + 0.5) / w;
        const i = (y * w + x) * 4;
        px[i] = 255;
        px[i + 1] = 255;
        px[i + 2] = 255;
        px[i + 3] = Math.max(0, Math.min(255, Math.round(across(u) * 255)));
      }
    }
    const tex = new THREE.DataTexture(px, w, h, THREE.RGBAFormat);
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    return tex;
  }

  private static sparkTexture(): THREE.DataTexture {
    const w = 8;
    const h = 64;
    const px = new Uint8Array(w * h * 4);
    const enc = (v: number) => {
      const c = v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
      return Math.max(0, Math.min(255, Math.round(c * 255)));
    };
    for (let y = 0; y < h; y++) {
      const along = 1 - (y + 0.5) / h;
      const t = smoothstep(0.45, 0.95, along);
      const r = 1.0;
      const g = lerp(0.76, 0.96, t);
      const b = lerp(0.18, 0.86, t);
      const a = Math.sin(along * Math.PI);
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        px[i] = enc(r);
        px[i + 1] = enc(g);
        px[i + 2] = enc(b);
        px[i + 3] = Math.round(a * 255);
      }
    }
    const tex = new THREE.DataTexture(px, w, h, THREE.RGBAFormat);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    return tex;
  }

  static underglowTexture(): THREE.DataTexture {
    const w = 128;
    const h = 256;
    const px = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const dx = (x + 0.5 - 64) / 0.5;
        const dy = y + 0.5 - 128;
        const r = Math.hypot(dx, dy);
        const t = Math.max(0, Math.min(1, (r - 10) / (118 - 10)));
        const a =
          r > 118
            ? 0.0
            : t < 0.45
              ? lerp(0.92, 0.48, t / 0.45)
              : lerp(0.48, 0.0, (t - 0.45) / 0.55);
        const i = (y * w + x) * 4;
        px[i] = 255;
        px[i + 1] = 255;
        px[i + 2] = 255;
        px[i + 3] = Math.round(a * 255);
      }
    }
    const tex = new THREE.DataTexture(px, w, h, THREE.RGBAFormat);
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    tex.needsUpdate = true;
    return tex;
  }

  static contactShadowTexture(): THREE.DataTexture {
    const n = 128;
    const px = new Uint8Array(n * n * 4);
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const r = Math.hypot(x + 0.5 - 64, y + 0.5 - 64);
        const t = Math.max(0, Math.min(1, (r - 4) / (61.44 - 4)));
        const a = t < 0.55 ? lerp(0.85, 0.52, t / 0.55) : lerp(0.52, 0.0, (t - 0.55) / 0.45);
        const i = (y * n + x) * 4;
        px[i] = 2;
        px[i + 1] = 5;
        px[i + 2] = 12;
        px[i + 3] = Math.round(a * 255);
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

  private static smokeTexture(): THREE.DataTexture {
    const w = 64;
    const h = 64;
    const px = new Uint8Array(w * h * 4);
    const rng = mulberry32(5);
    const grid = Array.from({ length: 81 }, () => rng());
    const noise = (x: number, y: number) => {
      const ix = Math.floor(x);
      const iy = Math.floor(y);
      const fx = x - ix;
      const fy = y - iy;
      const g = (a: number, b: number) => grid[(b % 8) * 9 + (a % 8)];
      const sx = fx * fx * (3 - 2 * fx);
      const sy = fy * fy * (3 - 2 * fy);
      return lerp(lerp(g(ix, iy), g(ix + 1, iy), sx), lerp(g(ix, iy + 1), g(ix + 1, iy + 1), sx), sy);
    };
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const u = (x + 0.5) / w;
        const v = (y + 0.5) / h;
        const fbm = noise(u * 4, v * 8) * 0.62 + noise(u * 8 + 3.4, v * 16) * 0.38;
        const across = Math.pow(Math.max(1 - Math.abs(u * 2 - 1), 1e-4), 1.55);
        const billow = smoothstep(0.24, 0.84, fbm);
        const a = across * (0.38 + 0.62 * billow);
        const i = (y * w + x) * 4;
        px[i] = 255;
        px[i + 1] = 255;
        px[i + 2] = 255;
        px[i + 3] = Math.max(0, Math.min(255, Math.round(a * 255)));
      }
    }
    const tex = new THREE.DataTexture(px, w, h, THREE.RGBAFormat);
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    return tex;
  }
}
