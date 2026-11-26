import * as THREE from 'three';
import { CalloutAccent, GameState, AppPhase, ParkourMove, StreetSegment } from './gameState';
import { ShibuyaLevel } from './levelData';
import { Polyline3, RouteSample, RouteSpline } from './routeSpline';

export const kGravity = 27.0;
export const kJumpV = 10.8;
export const kDoubleJumpV = 9.4;
export const kRailVaultV = 18.5;
export const kSlideTime = 0.62;
export const kDropTime = 3.5;
export const kStumbleTime = 0.65;
export const kInvulnTime = 1.15;
export const kLaneW = 3.6;
export const kNearMissMinSpeed = 22.0;

function clamp(v: number, a: number, b: number): number {
  return v < a ? a : v > b ? b : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function smootherstep(x: number): number {
  const t = clamp(x, 0, 1);
  return t * t * t * (t * (6 * t - 15) + 10);
}

export enum SimMove {
  skyDrop,
  sprint,
  vault,
  slide,
  railGrind,
  wallRun,
  stumble,
  pinBeacon,
  finaleOrbit,
}

export class RailRt {
  readonly data: Record<string, any>;
  readonly id: string;
  readonly startS: number;
  readonly endS: number;
  readonly lateral: number;
  readonly isHero: boolean;
  readonly isSky: boolean;
  readonly line: Polyline3;

  constructor(data: Record<string, any>) {
    this.data = data;
    this.id = String(data.id);
    this.startS = Number(data.startS);
    this.endS = Number(data.endS);
    this.lateral = Number(data.lateral);
    this.isHero = data.heroRailLaunch === true;
    this.isSky = data.kind === 'yamanote_sky_rail';
    this.line = new Polyline3(
      (data.points as any[]).map((p) => new THREE.Vector3(Number(p[0]), Number(p[1]), Number(p[2]))),
    );
  }

  get tube(): number {
    return this.isHero ? 0.14 : 0.105;
  }

  u(s: number): number {
    return clamp((s - this.startS) / Math.max(1, this.endS - this.startS), 0, 1);
  }
}

export class WallRt {
  readonly data: Record<string, any>;
  readonly id: string;
  readonly startS: number;
  readonly endS: number;
  readonly side: number;
  readonly lateralOffset: number;
  readonly y: number;
  readonly line: Polyline3;
  readonly transfersTo: string | null;

  constructor(data: Record<string, any>) {
    this.data = data;
    this.id = String(data.id);
    this.startS = Number(data.startS);
    this.endS = Number(data.endS);
    this.side = Number(data.side);
    this.lateralOffset = Number(data.lateralOffset);
    const pts = data.points as any[];
    this.y = Number(pts[0][1]);
    this.line = new Polyline3(
      pts.map((p) => new THREE.Vector3(Number(p[0]), Number(p[1]), Number(p[2]))),
    );
    this.transfersTo = (data.transfersToRailId as string) ?? null;
  }
}

export class TransferRt {
  readonly data: Record<string, any>;
  readonly railIdx: number;
  readonly wallIdx: number;

  constructor(data: Record<string, any>, railIdx: number, wallIdx: number) {
    this.data = data;
    this.railIdx = railIdx;
    this.wallIdx = wallIdx;
  }

  v(k: string): THREE.Vector3 {
    const p = this.data[k] as number[];
    return new THREE.Vector3(Number(p[0]), Number(p[1]), Number(p[2]));
  }
}

export const kVehicleDims: Record<string, readonly [number, number, number]> = {
  CrownComfortTaxi: [1.879, 1.689, 4.7],
  DriftWidebodyOrange: [2.075, 1.315, 4.708],
  GtrMidnightBlue: [2.075, 1.358, 4.739],
  PandaHatch86: [1.96, 1.314, 4.471],
  TunerPearlSilver: [2.055, 1.27, 4.676],
  Colectivo12: [2.42, 3.12, 9.4],
  Colectivo27: [2.42, 3.12, 9.4],
  Colectivo30: [2.42, 3.12, 9.4],
  TaxiAmarilloAsu: [1.88, 1.68, 4.7],
  MotocarroDelivery: [1.36, 1.54, 2.95],
};

export const kFleetTypes = [
  'TaxiAmarilloAsu',
  'Colectivo12',
  'TaxiAmarilloAsu',
  'Colectivo27',
  'MotocarroDelivery',
  'Colectivo30',
] as const;

export class Vehicle {
  readonly type: string;
  readonly laneIndex: number;
  readonly width: number;
  readonly height: number;
  readonly length: number;

  startS = 0;
  endS = 100;
  laneLateral = 0;
  speed = 13.4;
  dir = 1;
  lateral = 0;
  s = 0;
  x = 0;
  y = 0;
  z = 0;
  yaw = 0;
  active = true;
  nearMissCd = 0;
  roofVaultCd = 0;
  hoodCd = 0;

  constructor(type: string, laneIndex: number) {
    this.type = type;
    this.laneIndex = laneIndex;
    const d = kVehicleDims[type] ?? kVehicleDims.TaxiAmarilloAsu;
    this.width = d[0];
    this.height = d[1];
    this.length = d[2];
  }

  get isBus(): boolean {
    return this.type.startsWith('Colectivo');
  }
}

export class DriftCar {
  readonly id: string;
  readonly type: string;
  readonly underglow: string;
  phase: number;
  speed = 13.5;
  x = 0;
  z = 0;
  yaw = 0;
  nearMissCd = 0;

  constructor(id: string, type: string, phase: number, underglow: string) {
    this.id = id;
    this.type = type;
    this.phase = phase;
    this.underglow = underglow;
  }
}

export class SimEvent {
  readonly kind: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly index: number;
  readonly value: number;

  constructor(kind: string, x: number, y: number, z: number, index = 0, value = 0) {
    this.kind = kind;
    this.x = x;
    this.y = y;
    this.z = z;
    this.index = index;
    this.value = value;
  }
}

interface BotOut {
  jump: boolean;
  slide: boolean;
  targetLateral: number;
}

function shortJa(ja: string): string {
  return ja;
}

function miniEn(en: string): string {
  return en;
}

export class HeroSim {
  readonly level: ShibuyaLevel;
  readonly state: GameState;
  readonly spline: RouteSpline;
  readonly rails: RailRt[];
  readonly walls: WallRt[];
  readonly transfers: TransferRt[];
  readonly rings: any[];
  readonly barriers: any[];
  readonly portals: any[];
  readonly gates: any[];
  readonly lomadas: any[];
  readonly baches: any[];
  readonly collectibles: any[];
  readonly segments: StreetSegment[];
  readonly taxis: Vehicle[] = [];
  readonly drift: DriftCar[] = [];
  readonly driftCenter: any[];
  readonly driftAxes: any[];
  readonly driftAngle: number;
  readonly rooftop: THREE.Vector3;
  private readonly driftLoop: Polyline3;
  private readonly groundBarriers: { s: number; lane: number; bypass: number }[];

  // Hero state
  s = 0;
  prevS = 0;
  lateral = 0;
  lateralVel = 0;
  targetLateral = 0;
  laneIndex = 0;
  x = -48;
  y = 300;
  z = -5.2;
  vy = 0;
  groundY = 0;
  grounded = false;
  jumpCount = 0;
  slideTimer = 0;
  stumbleTimer = 0;
  invulnTimer = 0;
  fastFall = false;
  speed = 0;
  move: SimMove = SimMove.skyDrop;
  flipStyle = 'none';
  flipPhase = 0;
  bank = 0;
  yaw = 1.485;
  gaitPhase = 0;
  timeSinceLand = 99;
  wallSide = 1;
  pitch = 0;
  activeRail = -1;
  pendingRail = -1;
  activeWall = -1;
  activeTransfer = -1;
  railCd = 0;
  wallCd = 0;
  canRoofVault = false;
  finaleFlip = false;
  finaleStartS = 0;
  finaleStartY = 0;
  transferStartS = 0;
  transferEndS = 0;
  tStart = new THREE.Vector3();
  tApex = new THREE.Vector3();
  tEnd = new THREE.Vector3();

  // Game
  voltage = 0;
  boostBonus = 0;
  trauma = 0;
  hitStop = 0;
  dropClock = 0;
  elapsed = 0;
  routeComplete = false;
  googleStarted = false;
  googleClock = 0;
  readonly railsDone = new Set<string>();
  readonly wallsDone = new Set<string>();
  ringHit: boolean[] = [];
  gateLit: boolean[] = [];
  portalDone: boolean[] = [];
  barrierDone: boolean[] = [];
  transferDone: boolean[] = [];
  collected: boolean[] = [];
  lomadaCd: number[] = [];
  bacheCd: number[] = [];
  surfVehicle: Vehicle | null = null;
  private surfExitCd = 0;
  private surfScoreAccum = 0;
  nearMisses = 0;
  stumbles = 0;

  private _jump = false;
  private _slide = false;
  inLeft = false;
  inRight = false;

  readonly events: SimEvent[] = [];
  readonly ledger: string[] = [];
  private readonly bldgSignLit = new Set<number>();
  private corridorSigns = 0;

  private readonly now = new RouteSample();
  private readonly tmp = new RouteSample();
  private readonly tmpVec = new THREE.Vector3();
  private readonly tmpTan = new THREE.Vector3();
  private _dropVy = 0;
  private _deflectUntil = -1;

  constructor(level: ShibuyaLevel, state: GameState) {
    this.level = level;
    this.state = state;
    this.spline = new RouteSpline(level.waypoints);
    const r = level.route;
    this.rails = (r.grindRails as any[]).map((d) => new RailRt(d));
    this.walls = (r.wallRuns as any[]).map((d) => new WallRt(d));
    this.transfers = (r.wallToRailTransfers as any[]).map(
      (d) =>
        new TransferRt(
          d,
          this.rails.findIndex((x) => x.id === d.railId),
          this.walls.findIndex((x) => x.id === d.wallRunId),
        ),
    );
    this.rings = [...(r.boostRings as any[])];
    this.barriers = [...(r.streetBarriers as any[])];
    this.portals = [...(r.slidePortals as any[])];
    this.gates = [...(r.pinGates as any[])];
    this.lomadas = [...((r.lomadas as any[]) ?? [])];
    this.baches = [...((r.baches as any[]) ?? [])];
    this.collectibles = [...((r.collectibles as any[]) ?? [])];
    this.segments = (r.streetSegments as any[]).map((seg) => ({
      sStart: Number(seg.sStart),
      sEnd: Number(seg.sEnd),
      ja: shortJa(String(seg.ja)),
      miniEn: miniEn(String(seg.en)),
      shield: (seg.shield as string) ?? null,
      shortEn: String(seg.shortEn ?? ''),
      isRail: seg.isRail === true,
    }));

    const loop = r.scrambleDriftLoop as Record<string, any>;
    this.driftCenter = loop.center as any[];
    this.driftAxes = loop.semiAxes as any[];
    this.driftAngle = Number(loop.angleRad);
    for (const c of loop.cars as any[]) {
      this.drift.push(
        new DriftCar(String(c.id), String(c.vehicleType), Number(c.phase0), String(c.underglow)),
      );
    }
    const loopPts = (loop.points as any[]).map(
      (p) => new THREE.Vector3(Number(p[0]), 0, Number(p[2])),
    );
    loopPts.push(loopPts[0].clone());
    this.driftLoop = new Polyline3(loopPts);

    const b = (level.meta.googleTower as Record<string, any>).rooftopBeacon as number[];
    this.rooftop = new THREE.Vector3(Number(b[0]), Number(b[1] ?? 18), Number(b[2]));

    this.groundBarriers = this.barriers
      .filter((e) => Number(e.groundY ?? 0) <= 0.35)
      .map((e) => {
        const rawLi =
          e.laneIndex != null
            ? Math.round(Number(e.laneIndex))
            : Math.round(Number(e.lateral ?? 0) / kLaneW);
        const li = Math.max(-1, Math.min(1, rawLi));
        const bi = li === 0 ? 1 : 0;
        return {
          s: Number(e.s),
          lane: li,
          bypass: kLaneW * bi,
        };
      });

    this.reset();
  }

  reset(): void {
    this._deflectUntil = -1;
    this.s = 0;
    this.prevS = 0;
    this.lateral = 0;
    this.lateralVel = 0;
    this.targetLateral = 0;
    this.laneIndex = 0;
    this.vy = 0;
    this.grounded = false;
    this.jumpCount = 0;
    this.slideTimer = 0;
    this.stumbleTimer = 0;
    this.invulnTimer = 0;
    this.fastFall = false;
    this.speed = 0;
    this.move = SimMove.skyDrop;
    this.flipStyle = 'none';
    this.flipPhase = 0;
    this.bank = 0;
    this.gaitPhase = 0;
    this.timeSinceLand = 99;
    this.activeRail = -1;
    this.pendingRail = -1;
    this.activeWall = -1;
    this.activeTransfer = -1;
    this.railCd = 0;
    this.wallCd = 0;
    this.finaleFlip = false;
    this.voltage = 1.8;
    this.boostBonus = 0;
    this.trauma = 0;
    this.hitStop = 0;
    this.dropClock = 0;
    this.routeComplete = false;
    this.googleStarted = false;
    this.googleClock = 0;
    this.railsDone.clear();
    this.wallsDone.clear();
    this.ringHit = new Array<boolean>(this.rings.length).fill(false);
    this.gateLit = new Array<boolean>(this.gates.length).fill(false);
    this.portalDone = new Array<boolean>(this.portals.length).fill(false);
    this.barrierDone = new Array<boolean>(this.barriers.length).fill(false);
    this.transferDone = new Array<boolean>(this.transfers.length).fill(false);
    this.collected = new Array<boolean>(this.collectibles.length).fill(false);
    this.lomadaCd = new Array<number>(this.lomadas.length).fill(0);
    this.bacheCd = new Array<number>(this.baches.length).fill(0);
    this.surfVehicle = null;
    this.surfExitCd = 0;
    this.surfScoreAccum = 0;
    this.nearMisses = 0;
    this.stumbles = 0;
    this.ledger.length = 0;
    this.bldgSignLit.clear();
    this.corridorSigns = 0;
    this.setupTraffic();
    this.spline.sample(0, this.now);
    this.x = this.now.x;
    this.z = this.now.z;
    this.y = 312;
    this.yaw = this.now.yaw;
  }

  private groundSpans(): [number, number][] {
    const out: [number, number][] = [];
    const t = this.spline.length;
    let n = -1;
    const smp = new RouteSample();
    for (let r = 0; r <= t; r += 1) {
      this.spline.sample(r, smp);
      const ok = smp.y <= 0.35 && smp.halfWidth >= 5.4;
      if (ok && n < 0) {
        n = r;
      } else if (!ok && n >= 0) {
        const a = n < 20 ? 85.0 : n;
        const b = Math.min(r - 1, t - 65.0);
        if (b - a >= 45) out.push([a, b]);
        n = -1;
      }
    }
    if (n >= 0) {
      const b = t - 65.0;
      if (b - n >= 45) out.push([n, b]);
    }
    return out;
  }

  private weave(lane: number, t: number): [number, number] {
    const r = kLaneW * lane;
    for (const o of this.groundBarriers) {
      if (o.lane !== lane) continue;
      const os = o.s;
      const s0 = os - 28, c = os - 6, l = os + 6, u = os + 24;
      if (t < s0 || t > u) continue;
      const d = o.bypass - r;
      if (t < c) {
        const e = clamp((t - s0) / 22, 0, 1);
        return [r + d * smootherstep(e), (d * 30 * e * e * (1 - e) * (1 - e)) / 22];
      }
      if (t <= l) return [o.bypass, 0];
      const f = clamp((t - l) / 18, 0, 1);
      return [r + d * (1 - smootherstep(f)), (d * -30 * f * f * (1 - f) * (1 - f)) / 18];
    }
    return [r, 0];
  }

  private setupTraffic(): void {
    this.taxis.length = 0;
    const spans = this.groundSpans();
    const buckets = new Map<string, Vehicle[]>();
    const bucket = (span: number, lane: number): Vehicle[] => {
      const key = `${span}:${lane}`;
      let arr = buckets.get(key);
      if (!arr) {
        arr = [];
        buckets.set(key, arr);
      }
      return arr;
    };
    const smp = new RouteSample();
    for (const o of this.level.route.hazards as any[]) {
      if (this.taxis.length >= 32) break;
      if (o.type !== 'taxi_lane') continue;
      const os = Number(o.s);
      const mid = lerp(os, Number(o.endS ?? os + 60), 0.5);
      if (this.spline.sample(mid, smp).y > 0.35) continue;
      const lat = Number(o.lateral ?? 0);
      const rawLane =
        o.laneIndex != null ? Math.round(Number(o.laneIndex)) : lat < -1.8 ? -1 : lat > 1.8 ? 1 : 0;
      const lane = Math.max(-1, Math.min(1, rawLane));
      let si = spans.findIndex((e) => os >= e[0] - 25 && os <= e[1] + 25);
      if (si < 0) si = os < 500 ? 0 : Math.max(0, spans.length - 1);
      const v = new Vehicle(String(o.vehicleType ?? kFleetTypes[this.taxis.length % kFleetTypes.length]), lane);
      this.taxis.push(v);
      bucket(si, lane).push(v);
    }
    const caps: [number, number, number][] = [
      [0, -1, 6],
      [0, 0, 6],
      [0, 1, 6],
      [1, -1, 5],
      [1, 0, 4],
      [1, 1, 5],
    ];
    for (const c of caps) {
      if (spans.length === 0) break;
      const b = bucket(Math.min(c[0], spans.length - 1), c[1]);
      while (b.length < c[2] && this.taxis.length < 32) {
        const v = new Vehicle(kFleetTypes[this.taxis.length % kFleetTypes.length], c[1]);
        this.taxis.push(v);
        b.push(v);
      }
    }
    const slotCfg: Array<{
      count: number;
      speed: number;
      phase: number;
      lanes: Record<number, number[]>;
    }> = [
      {
        count: 7.0,
        speed: 13.4,
        phase: 0.0,
        lanes: {
          [-1]: [0.0, 1, 2, 3, 5, 6],
          [0]: [0.5, 1.5, 2.5, 3.5, 5.5, 6.5],
          [1]: [0.0, 1, 2, 4, 5, 6],
        },
      },
      {
        count: 6.0,
        speed: 14.4,
        phase: 0.1,
        lanes: {
          [-1]: [0.0, 1, 2, 3, 5],
          [0]: [0.5, 1.5, 3.5, 4.5],
          [1]: [0.0, 1, 2, 4, 5],
        },
      },
    ];
    buckets.forEach((items, key) => {
      const [sStr, lStr] = key.split(':');
      const spanIdx = Number(sStr);
      const lane = Number(lStr);
      const span = spans[spanIdx];
      const o = Math.max(40.0, span[1] - span[0]);
      const cfg = slotCfg[spanIdx % 2];
      const l = o / cfg.count;
      const lanes = cfg.lanes[lane] ?? [0, 1, 2, 3, 4, 5];
      for (let e = 0; e < items.length; e++) {
        const v = items[e];
        v.startS = span[0];
        v.endS = span[1];
        v.laneLateral = kLaneW * lane;
        v.speed = cfg.speed;
        const slot = e < lanes.length ? lanes[e] : e + (lane === 0 ? 0.5 : 0);
        v.s = span[0] + (((slot + cfg.phase) * l) % o);
        v.lateral = this.weave(lane, v.s)[0];
      }
    });
  }

  private emit(kind: string, opts?: { px?: number; py?: number; pz?: number; index?: number; value?: number }): void {
    this.events.push(
      new SimEvent(
        kind,
        opts?.px ?? this.x,
        opts?.py ?? this.y,
        opts?.pz ?? this.z,
        opts?.index ?? 0,
        opts?.value ?? 0,
      ),
    );
  }

  releaseLane(dir: number): void {
    if (dir < 0) this.inLeft = false;
    else this.inRight = false;
  }

  pressJump(): void {
    this._jump = true;
  }

  pressSlide(): void {
    this._slide = true;
  }

  moveLane(dir: number): void {
    if (this.state.autoPilot) return;
    if (this.state.phase !== AppPhase.playing) return;
    if (this.activeRail >= 0 && dir !== 0) {
      const r = this.rails[this.activeRail];
      if (!r.isHero) {
        this.activeRail = -1;
        this.railCd = 0.35;
        this.grounded = false;
        this.jumpCount = 1;
        this.vy = 5.8;
        this.move = SimMove.vault;
      } else {
        return;
      }
    }
    if (dir < 0) {
      this.inLeft = true;
      this.inRight = false;
    } else {
      this.inRight = true;
      this.inLeft = false;
    }
    const prev = this.laneIndex;
    this.laneIndex = Math.max(-1, Math.min(1, this.laneIndex + dir));
    if (this.laneIndex !== prev) {
      this.state.dismissOnboarding();
      this.emit('laneChange', { value: dir });
    }
  }

  activateTerereTurbo(): boolean {
    if (this.state.phase !== AppPhase.playing || this.state.terereCharge < 0.5) return false;
    this.state.terereCharge = Math.max(0, this.state.terereCharge - 0.5);
    this.state.terereTurboTimer = 4.5;
    this.speed = Math.max(this.speed, 52);
    this.boostBonus = Math.max(this.boostBonus, 6.5);
    this.voltage = 15;
    this.trauma = Math.max(this.trauma, 0.28);
    this.emit('terereTurbo', { py: this.y + 0.6 });
    this.state.showCallout('¡TERERÉ TURBO!', {
      bonus: 'VELOCIDAD MÁXIMA',
      accent: CalloutAccent.neonSlide,
    });
    this.state.notifyListeners();
    return true;
  }

  step(dtRaw: number): void {
    const dt = clamp(dtRaw, 0.001, 0.05);
    this.elapsed += dt;
    this.trauma = Math.max(0, this.trauma - dt * 1.9);
    if (this.surfExitCd > 0) this.surfExitCd = Math.max(0, this.surfExitCd - dt);
    if (this.state.terereTurboTimer > 0) {
      this.state.terereTurboTimer = Math.max(0, this.state.terereTurboTimer - dt);
    }
    for (let i = 0; i < this.lomadaCd.length; i++) {
      if (this.lomadaCd[i] > 0) this.lomadaCd[i] = Math.max(0, this.lomadaCd[i] - dt);
    }
    for (let i = 0; i < this.bacheCd.length; i++) {
      if (this.bacheCd[i] > 0) this.bacheCd[i] = Math.max(0, this.bacheCd[i] - dt);
    }
    if (this.boostBonus > 0) {
      this.boostBonus = Math.max(0, this.boostBonus * Math.exp(-dt / (1.65 * 0.36)) - 0.65 * dt);
    }
    this.updateTraffic(dt);
    if (this.state.phase === AppPhase.mapsTitle || this.state.phase === AppPhase.loading) {
      return;
    }
    if (this.hitStop > 0) {
      this.hitStop = Math.max(0, this.hitStop - dt);
      return;
    }
    if (this.routeComplete || this.state.phase === AppPhase.finale) {
      this.move = SimMove.finaleOrbit;
      this.syncState();
      return;
    }
    if (this.state.phase === AppPhase.skyDrop) {
      this.stepSkyDrop(dt);
      this.syncState();
      return;
    }
    const pY = this.y;
    const pGrounded = this.grounded;
    this.stepParkour(dt);
    this.resolveCollisions(pY, pGrounded);
    this.checkLomadasAndBaches();
    this.checkCollectibles();
    this.checkRings();
    this.checkNearMiss();
    this.checkGates();
    this.checkBuildingSigns();
    this.checkGoogle(dt);
    this.syncState();
  }

  private stepSkyDrop(dt: number): void {
    if (this.dropClock <= 0) this.emit('mapsExtrude');
    this.dropClock = Math.min(kDropTime, this.dropClock + dt);
    const n = this.dropClock;
    this.move = SimMove.skyDrop;
    this.prevS = this.s;
    this._jump = false;
    this._slide = false;
    this.spline.sample(0, this.now);
    if (n < 0.9) {
      this.y = this.now.y + lerp(312, 272, smootherstep(n / 0.9));
      this._dropVy = -44 * (n / 0.9);
      this.speed = 0;
      this.grounded = false;
    } else if (n < 3.05) {
      const r = clamp((n - 0.9) / 2.15, 0, 1);
      const o = this.y;
      this.y = this.now.y + 272 * Math.pow(1 - r, 1.75);
      this._dropVy = (this.y - o) / Math.max(1e-4, dt);
      this.speed = 0;
      this.grounded = false;
    } else if (n < 3.28) {
      if (!this.grounded) {
        this.grounded = true;
        this.timeSinceLand = 0;
        this.trauma = Math.max(this.trauma, 0.32);
        this.voltage = Math.max(this.voltage, 3.6);
        this.emit('skyDropLand', { value: 1 });
      }
      this.timeSinceLand += dt;
      this.speed = lerp(0, 9, smoothstep(0.2, 1, clamp((n - 3.05) / 0.23, 0, 1)));
      this.s += this.speed * dt;
      this.spline.sample(this.s, this.now);
      this.y = this.now.y;
    } else {
      this.grounded = true;
      this.timeSinceLand += dt;
      this.speed = lerp(9, 24, smoothstep(0, 1, clamp((n - 3.28) / 0.22, 0, 1)));
      this.s += this.speed * dt;
      this.gaitPhase += (this.speed / 2.2) * Math.PI * 2 * dt;
      this.spline.sample(this.s, this.now);
      this.y = this.now.y;
    }
    this.groundY = this.now.y;
    this.vy = this.grounded ? 0 : this._dropVy;
    this.x = this.now.x + this.now.rx * this.lateral;
    this.z = this.now.z + this.now.rz * this.lateral;
    this.yaw = this.now.yaw;
    if (this.dropClock >= kDropTime - 1e-6) {
      this.dropClock = kDropTime;
      this.move = SimMove.sprint;
      this.state.landFromSkyDrop();
    }
  }

  private stepParkour(dt: number): void {
    this.prevS = this.s;
    this.timeSinceLand += dt;
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.stumbleTimer > 0) this.stumbleTimer = Math.max(0, this.stumbleTimer - dt);
    if (this.railCd > 0) this.railCd = Math.max(0, this.railCd - dt);
    if (this.wallCd > 0) this.wallCd = Math.max(0, this.wallCd - dt);
    let jump = this._jump;
    let slide = this._slide;
    const dismount = false;
    const auto = this.state.autoPilot;
    let bot: BotOut | null = null;
    if (auto) {
      bot = this.bot();
      if (bot.jump) jump = true;
      if (bot.slide) slide = true;
    }
    this._jump = false;
    this._slide = false;
    if (jump) this.state.dismissOnboarding();

    const o = clamp(this.voltage / 15, 0, 1);
    const cm = clamp((this.state.combo - 1) / 11, 0, 1);
    let c = 28.0 + o * 7.5 + cm * 5.5;
    if (this.state.terereTurboTimer > 0) {
      c = Math.max(c + 12.0, 52.0);
    }
    if (this.activeRail >= 0) {
      const r = this.rails[this.activeRail];
      const n = r.u(this.s);
      c = r.isHero
        ? lerp(42, 54.0, smoothstep(0, 0.85, n))
        : lerp(39, 51, smoothstep(0, 1, n * n));
    } else if (this.activeWall >= 0) {
      const w = this.walls[this.activeWall];
      c = lerp(36, 48, smoothstep(0, 1, clamp((this.s - w.startS) / Math.max(1, w.endS - w.startS), 0, 1)));
    } else if (this.activeTransfer >= 0) {
      c = 41.0;
    } else if (this.finaleFlip) {
      c = 21;
    } else if (this.stumbleTimer > 0) {
      c = Math.max(18.5, c * 0.72);
    } else if (this.move === SimMove.slide) {
      c = Math.max(30, c + 1.2);
    }
    const maxCap = this.state.terereTurboTimer > 0 ? 60.0 : 58.0;
    const l = clamp(c + this.boostBonus, 18.0, maxCap);
    const k = this.stumbleTimer > 0 ? 2.6 : l > this.speed ? 4.4 : 3.4;
    this.speed += (l - this.speed) * Math.min(1, dt * k);
    this.s = Math.min(this.spline.length, this.s + this.speed * dt);
    this.spline.sample(this.s, this.now);
    const d = this.now;
    const f = Math.max(3.6, d.halfWidth - 1.05);
    this.groundY = d.y;

    if (this.activeTransfer >= 0) {
      const t = this.transfers[this.activeTransfer];
      const r = clamp((this.s - this.transferStartS) / Math.max(1, this.transferEndS - this.transferStartS), 0, 1);
      const q = 1 - r;
      const cx = this.tApex.x * 2 - (this.tStart.x + this.tEnd.x) * 0.5;
      const cy = this.tApex.y * 2 - (this.tStart.y + this.tEnd.y) * 0.5;
      const cz = this.tApex.z * 2 - (this.tStart.z + this.tEnd.z) * 0.5;
      const px = this.tStart.x * (q * q) + cx * (2 * q * r) + this.tEnd.x * (r * r);
      const py = this.tStart.y * (q * q) + cy * (2 * q * r) + this.tEnd.y * (r * r);
      const pz = this.tStart.z * (q * q) + cz * (2 * q * r) + this.tEnd.z * (r * r);
      const hy = this.y;
      this.x = px;
      this.y = Math.max(d.y + 0.4, py);
      this.z = pz;
      this.vy = (this.y - hy) / Math.max(1e-4, dt);
      this.lateral = lerp(Number(t.data.lateralFrom), Number(t.data.lateralTo), smoothstep(0, 1, r));
      this.targetLateral = this.lateral;
      this.yaw = d.yaw;
      this.bank = -Number(t.data.side) * (1 - r) * 0.35;
      this.move = SimMove.vault;
      this.flipStyle = 'corkscrew';
      this.flipPhase = r;
      if (r >= 0.995) this.snapRail(t.railIdx);
      this.checkComplete();
      return;
    }

    if (this.finaleFlip) {
      const r = clamp((this.s - this.finaleStartS) / Math.max(1, this.spline.length - this.finaleStartS), 0, 1);
      this.x = lerp(d.x, this.rooftop.x, smoothstep(0, 1, r));
      this.z = lerp(d.z, this.rooftop.z, smoothstep(0, 1, r));
      this.y = lerp(this.finaleStartY, this.rooftop.y, r) + Math.sin(r * Math.PI) * 3.8;
      this.lateral = lerp(this.lateral, 0, Math.min(1, dt * 8));
      this.yaw = d.yaw;
      this.bank = 0;
      this.move = SimMove.pinBeacon;
      this.flipStyle = 'front';
      this.flipPhase = r;
      this.checkComplete();
      return;
    }

    if (this.activeRail >= 0) {
      const r = this.rails[this.activeRail];
      if (this.s >= r.endS || dismount || (jump && !r.isHero)) {
        this.activeRail = -1;
        this.railCd = 0.35;
        if (r.isHero) {
          this.finaleFlip = true;
          this.finaleStartS = this.s;
          this.finaleStartY = this.y;
          this.grounded = false;
          this.jumpCount = 1;
          this.vy = 10.5;
          this.move = SimMove.pinBeacon;
          this.flipStyle = 'front';
          this.flipPhase = 0;
          this.trauma = Math.max(this.trauma, 0.3);
        } else {
          this.grounded = false;
          this.jumpCount = 1;
          this.canRoofVault = true;
          this.vy = jump ? 8.8 : 5.8;
          this.move = SimMove.vault;
          this.flipStyle = 'none';
          this.emit('jump');
        }
      } else {
        const p = r.line.at(r.u(this.s), this.tmpTan, this.tmpVec);
        this.x = p.x;
        this.y = p.y + r.tube;
        this.z = p.z;
        this.vy = 0;
        this.lateral = r.lateral;
        this.targetLateral = r.lateral;
        this.laneIndex = Math.max(-1, Math.min(1, Math.round(r.lateral / kLaneW)));
        this.lateralVel = 0;
        this.yaw = Math.atan2(this.tmpTan.x, this.tmpTan.z);
        this.bank = 0;
        this.grounded = true;
        this.jumpCount = 0;
        this.move = SimMove.railGrind;
        this.flipStyle = 'none';
        this.voltage = Math.min(15, this.voltage + 2.4 * dt);
        return;
      }
    }

    if (this.activeRail < 0 && this.railCd <= 0) {
      for (let ri = 0; ri < this.rails.length; ri++) {
        const r = this.rails[ri];
        const big = r.isHero || r.isSky;
        if (!(this.s >= r.startS - 2.6 && this.s <= r.endS - 4)) continue;
        if (Math.abs(this.lateral - r.lateral) > (big ? 3.4 : 2.35)) continue;
        const ry = r.line.at(r.u(this.s), undefined, this.tmpVec).y;
        const top = ry + r.tube;
        if (ry - this.groundY > 2.2 && !big) {
          if (!this.grounded && this.y >= top - 1.25 && this.y <= top + 1.65) {
            this.snapRail(ri);
            return;
          }
          if (jump && this.grounded) {
            this.vy = kRailVaultV;
            this.grounded = false;
            this.jumpCount = 1;
            this.slideTimer = 0;
            this.pendingRail = ri;
            this.move = SimMove.vault;
            jump = false;
            this.emit('jump');
            break;
          }
        } else if (Math.abs(this.y - top) <= 2.8 || big || jump) {
          this.snapRail(ri);
          return;
        }
      }
    }
    if (jump && this.grounded && this.activeRail < 0 && this.railCd <= 0) {
      for (let ri = 0; ri < this.rails.length; ri++) {
        const r = this.rails[ri];
        const a = r.startS - this.s;
        if (
          a > 2.6 &&
          a <= 6.5 &&
          Math.abs(this.lateral - r.lateral) <= 2.35 &&
          r.line.at(0, undefined, this.tmpVec).y - this.groundY > 2.2
        ) {
          this.vy = kRailVaultV;
          this.grounded = false;
          this.jumpCount = 1;
          this.slideTimer = 0;
          this.pendingRail = ri;
          this.move = SimMove.vault;
          jump = false;
          this.emit('jump');
          break;
        }
      }
    }

    let p: number;
    if (auto && bot) {
      p = clamp(bot.targetLateral, -f, f);
      const li = Math.max(-1, Math.min(1, Math.round(p / kLaneW)));
      if (li !== this.laneIndex) this.emit('laneChange', { value: Math.sign(li - this.laneIndex) });
      this.laneIndex = li;
    } else {
      p = clamp(kLaneW * this.laneIndex, -f, f);
      for (const w of this.walls) {
        if (
          ((this.laneIndex === -1 && this.inLeft && w.side < 0) ||
            (this.laneIndex === 1 && this.inRight && w.side > 0)) &&
          this.s >= w.startS - 6 &&
          this.s <= w.endS - 4
        ) {
          p = w.side * Math.min(w.lateralOffset - 0.85, f);
          break;
        }
      }
    }
    this.targetLateral = p;
    const m = 1 + 2 * dt * 0.96 * 30;
    const h = dt * 900;
    const g = dt * h;
    const inv = 1 / (m + g);
    const v = (m * this.lateral + dt * this.lateralVel + g * p) * inv;
    const yv = (this.lateralVel + h * (p - v)) / m;
    this.lateral = clamp(v, -f, f);
    this.lateralVel = clamp(yv, -34, 34);

    if (this.activeWall >= 0) {
      const w = this.walls[this.activeWall];
      const leave =
        (!auto && ((w.side > 0 && this.inLeft) || (w.side < 0 && this.inRight))) || dismount;
      const atEnd = this.s >= w.endS - 0.8;
      const ti = this.transfers.findIndex((t) => t.wallIdx === this.activeWall);
      if (ti >= 0 && this.s >= w.endS - 9 && this.s <= w.endS + 2.5 && (jump || atEnd)) {
        if (this.startTransfer(ti)) return;
      }
      if (atEnd || leave || jump) {
        this.activeWall = -1;
        this.wallCd = 0.45;
        this.grounded = false;
        this.jumpCount = 1;
        this.vy = jump ? 9.2 : 5.8;
        this.lateralVel = -w.side * 5.8;
        this.laneIndex = w.side > 0 ? 1 : -1;
        this.inLeft = false;
        this.inRight = false;
        this.move = SimMove.vault;
        this.emit('wallRun', { value: 0 });
        this.emit('jump');
      } else {
        const n = clamp((this.s - w.startS) / Math.max(1, w.endS - w.startS), 0, 1);
        const a = w.side * Math.min(w.lateralOffset - 0.85, f);
        this.lateral += (a - this.lateral) * Math.min(1, dt * 12);
        this.lateralVel = 0;
        const wy = Math.max(0.0, w.line.at(n, undefined, this.tmpVec).y);
        const targetY = Math.max(d.y + 1.85, wy + 1.15) + Math.sin(n * Math.PI) * 0.55;
        this.y += (targetY - this.y) * Math.min(1, dt * 12);
        this.vy = 0;
        this.x = d.x + d.rx * this.lateral;
        this.z = d.z + d.rz * this.lateral;
        this.yaw = d.yaw;
        this.bank = (-w.side * 42 * Math.PI) / 180;
        this.wallSide = w.side;
        this.gaitPhase += (this.speed / 1.95) * Math.PI * 2 * dt;
        this.move = SimMove.wallRun;
        this.voltage = Math.min(15, this.voltage + 1.8 * dt);
        this.checkComplete();
        return;
      }
    }

    if (this.activeWall < 0 && this.wallCd <= 0 && this.slideTimer <= 0) {
      for (let wi = 0; wi < this.walls.length; wi++) {
        const w = this.walls[wi];
        if (this.s < w.startS - 1.5 || this.s > w.endS - 6) continue;
        const o2 = Math.min(w.lateralOffset - 2.35, f - 1.35);
        const engage = !auto && this.laneIndex === w.side && (jump || !this.grounded);
        if (this.lateral * w.side >= o2 || engage) {
          this.activeWall = wi;
          this.move = SimMove.wallRun;
          this.grounded = false;
          this.jumpCount = 0;
          this.fastFall = false;
          this.speed = Math.max(this.speed, 30);
          this.voltage = Math.min(15, this.voltage + 1.2);
          if (!this.wallsDone.has(w.id)) {
            this.wallsDone.add(w.id);
            this.popup('MURO 2x');
          }
          this.emit('wallRun', { index: wi, value: 1 });
          break;
        }
      }
    }

    if (this.surfVehicle) {
      const bus = this.surfVehicle;
      const onBus =
        bus.active &&
        Math.abs(this.s - bus.s) <= bus.length * 0.5 + 0.8 &&
        Math.abs(this.lateral - bus.lateral) <= bus.width * 0.5 + 0.65;
      if (jump) {
        this.surfVehicle = null;
        this.surfExitCd = 0.45;
        this.vy = 12.2;
        this.grounded = false;
        this.jumpCount = 1;
        this.canRoofVault = true;
        this.move = SimMove.vault;
        this.flipStyle = 'front';
        this.flipPhase = 0;
        const pts = this.award('roof_vault', 'SALTO DE COLECTIVO', 1200);
        this.popup('SALTO DE COLECTIVO', pts, CalloutAccent.vault);
        this.emit('roofVault', { py: this.y + 0.25 });
      } else if (!onBus) {
        this.surfVehicle = null;
        this.surfExitCd = 0.25;
        this.grounded = false;
        this.vy = 2.0;
        this.jumpCount = 1;
      } else {
        this.groundY = bus.y + bus.height + 0.08;
        this.y = this.groundY;
        this.vy = 0;
        this.grounded = true;
        this.jumpCount = 0;
        this.slideTimer = 0;
        this.fastFall = false;
        this.voltage = Math.min(15, this.voltage + 2.2 * dt);
        this.surfScoreAccum += 350 * dt;
        if (this.surfScoreAccum >= 50) {
          const pts = Math.floor(this.surfScoreAccum);
          this.surfScoreAccum -= pts;
          this.state.score += pts;
        }
        this.x = d.x + d.rx * this.lateral;
        this.z = d.z + d.rz * this.lateral;
        this.yaw = d.yaw;
        this.move = SimMove.sprint;
        this.checkComplete();
        return;
      }
    }

    if (jump && this.activeWall < 0 && this.jumpCount < 2) {
      const dbl = this.jumpCount === 1;
      this.vy = dbl ? kDoubleJumpV : kJumpV;
      this.grounded = false;
      this.canRoofVault = true;
      this.jumpCount++;
      this.slideTimer = 0;
      this.fastFall = false;
      this.move = SimMove.vault;
      this.flipStyle = dbl ? 'front' : 'none';
      this.flipPhase = 0;
      this.emit('jump', { value: dbl ? 1 : 0 });
    }
    if (slide && this.activeWall < 0) {
      this.stumbleTimer = 0;
      const ff = auto ? -26.0 : -38.0;
      if (this.grounded) {
        this.fastFall = false;
      } else {
        this.fastFall = true;
        this.vy = Math.min(this.vy, ff);
        this.pendingRail = -1;
        this.canRoofVault = false;
      }
      if (this.slideTimer <= 0) this.emit('slide', { value: 1 });
      this.slideTimer = kSlideTime;
    }
    if (!this.grounded && this.fastFall) {
      this.vy = Math.min(this.vy, auto ? -26 : -38);
      this.slideTimer = kSlideTime;
    }
    if (this.grounded) {
      this.y = this.groundY;
      this.vy = 0;
      this.pendingRail = -1;
      this.flipPhase = 0;
      this.flipStyle = 'none';
      this.fastFall = false;
    } else {
      this.vy -= kGravity * dt;
      this.y += this.vy * dt;
      if (this.flipStyle === 'front') this.flipPhase = clamp(this.flipPhase + dt * 1.85, 0, 1);
      if (this.pendingRail >= 0 && this.activeRail < 0) {
        const r = this.rails[this.pendingRail];
        if (this.s >= r.startS - 1.5 && this.s <= r.endS - 3) {
          const ty = r.line.at(r.u(this.s), undefined, this.tmpVec).y + r.tube;
          if (Math.abs(this.lateral - r.lateral) <= 2.4 && (this.y >= ty - 0.55 || this.vy <= 1.2)) {
            this.snapRail(this.pendingRail);
            return;
          }
        } else if (this.s > r.endS) {
          this.pendingRail = -1;
        }
      }
      if (this.y <= this.groundY) {
        const impact = clamp(Math.abs(this.vy) / 15, 0.2, 1);
        this.y = this.groundY;
        this.vy = 0;
        this.grounded = true;
        this.timeSinceLand = 0;
        this.canRoofVault = false;
        this.jumpCount = 0;
        this.pendingRail = -1;
        this.flipPhase = 0;
        this.flipStyle = 'none';
        if (this.fastFall) this.slideTimer = Math.max(this.slideTimer, kSlideTime);
        this.fastFall = false;
        this.trauma = Math.max(this.trauma, 0.14 * impact);
        this.emit('land', { value: impact });
      }
    }
    if (this.slideTimer > 0 && (this.grounded || !this.fastFall)) {
      this.slideTimer = Math.max(0, this.slideTimer - dt);
    }
    if (this.activeWall < 0) {
      this.move =
        this.s >= this.spline.length - 16
          ? SimMove.pinBeacon
          : this.grounded
            ? this.slideTimer > 0
              ? SimMove.slide
              : this.stumbleTimer > 0
                ? SimMove.stumble
                : SimMove.sprint
            : SimMove.vault;
    }
    this.x = d.x + d.rx * this.lateral;
    this.z = d.z + d.rz * this.lateral;
    const lean = clamp(Math.atan2(this.lateralVel, Math.max(8, this.speed)) * 0.45, -0.32, 0.32);
    this.yaw = d.yaw - lean;
    this.pitch = d.pitch;
    const sp = Math.min(200.0, this.speed);
    this.bank = clamp(Math.atan((sp * sp * d.kappa) / 9.81), -0.44, 0.44);
    if ((this.move === SimMove.sprint || this.move === SimMove.stumble) && this.grounded) {
      const n = clamp(2.15 + this.speed * 0.055, 2.2, 4.1);
      this.gaitPhase += (this.speed / n) * Math.PI * 2 * dt;
    }
    if (this.voltage > 2) this.voltage = Math.max(2, this.voltage - 0.07 * dt);
    this.checkComplete();
  }

  private startTransfer(ti: number): boolean {
    const t = this.transfers[ti];
    if (t.railIdx < 0) return false;
    this.activeWall = -1;
    this.wallCd = 0.45;
    this.activeTransfer = ti;
    this.transferStartS = this.s;
    this.transferEndS = Math.max(this.s + 6, Number(t.data.landS));
    this.tStart.set(this.x, this.y, this.z);
    this.tApex = t.v('apexPos');
    this.tEnd = t.v('landPos');
    this.tEnd.y += this.rails[t.railIdx].tube;
    this.grounded = false;
    this.jumpCount = 1;
    this.move = SimMove.vault;
    this.flipStyle = 'corkscrew';
    this.flipPhase = 0;
    if (!this.transferDone[ti]) {
      this.transferDone[ti] = true;
      this.voltage = Math.min(15, this.voltage + 3.5);
      this.state.combo = Math.min(12, this.state.combo + 1);
      this.boostBonus = Math.min(5.2, this.boostBonus + 5.5 * 0.65);
      this.speed = Math.min(44.8, Math.max(this.speed + 5.5 * 0.3, 32.5));
      this.trauma = Math.max(this.trauma, 0.26);
      this.hitStop = Math.max(this.hitStop, 0.028);
      this.emit('transfer', { py: this.y + 0.4 });
      const pts = this.award(
        'transfer',
        String(t.data.label ?? 'SALTO A RIEL'),
        Number(t.data.bonusPts ?? 1200),
      );
      this.popup('SALTO DE MURO A RIEL', pts);
    }
    return true;
  }

  private snapRail(ri: number): void {
    const r = this.rails[ri];
    this.activeWall = -1;
    const p = r.line.at(r.u(this.s), undefined, this.tmpVec);
    this.activeRail = ri;
    this.pendingRail = -1;
    this.activeTransfer = -1;
    this.slideTimer = 0;
    this.fastFall = false;
    this.stumbleTimer = 0;
    this.flipPhase = 0;
    this.flipStyle = 'none';
    this.move = SimMove.railGrind;
    this.x = p.x;
    this.y = p.y + r.tube;
    this.z = p.z;
    this.lateral = r.lateral;
    this.targetLateral = r.lateral;
    this.laneIndex = Math.max(-1, Math.min(1, Math.round(r.lateral / kLaneW)));
    this.lateralVel = 0;
    this.vy = 0;
    this.grounded = true;
    this.jumpCount = 0;
    this.speed = Math.max(this.speed, r.isHero ? 42 : 39);
    this.trauma = Math.max(this.trauma, 0.18);
    this.voltage = Math.min(15, this.voltage + 1.4);
    this.emit('railGrind', { index: ri, value: 1 });
    if (!this.railsDone.has(r.id)) {
      this.railsDone.add(r.id);
      this.popup(r.isHero ? 'RAMPA OFICINA ARAI 2x' : 'RIEL NEÓN 2x');
    }
  }

  private stumble(keepAirborne = false): void {
    if (this.state.hasShield) {
      this.state.hasShield = false;
      this.invulnTimer = 1.5;
      this.stumbleTimer = 0;
      this.trauma = Math.max(this.trauma, 0.25);
      this.emit('shieldBreak', { py: this.y + 0.6 });
      this.state.showCallout('¡ESCUDO PROTECTOR!', {
        bonus: 'SALVADO',
        accent: CalloutAccent.neonSlide,
      });
      return;
    }
    this.stumbles++;
    this.emit('stumble', { py: this.y + 0.5 });
    const a = this.speed;
    this.speed = Math.max(18.0, a * 0.7);
    const loss = Math.max(0, Math.round((a - this.speed) * 3.6));
    this.voltage = Math.max(1.2, this.voltage - 2.5);
    this.state.combo = Math.max(1, Math.floor(this.state.combo * 0.5));
    this.boostBonus = 0;
    this.trauma = Math.max(this.trauma, 0.42);
    this.hitStop = Math.max(this.hitStop, 0.035);
    this.stumbleTimer = kStumbleTime;
    this.invulnTimer = kInvulnTime;
    if (!keepAirborne) {
      this.slideTimer = 0;
      if (this.grounded) this.move = SimMove.stumble;
    }
    this.state.showCallout('¡TROPIEZO!', {
      bonus: loss > 0 ? `-${loss} km/h` : '',
      accent: CalloutAccent.danger,
    });
    if (this.state.loseLife()) {
      this.speed = 0;
      this.stumbleTimer = 0;
    }
  }

  private resolveCollisions(prevY: number, _prevGrounded: boolean): void {
    if (this.activeTransfer >= 0 || this.finaleFlip || this.routeComplete) return;
    const onRailOrWall = this.activeRail >= 0 || this.activeWall >= 0;

    for (let i = 0; i < this.portals.length; i++) {
      const p = this.portals[i];
      const ps = Number(p.s);
      if (
        !(
          Math.abs(this.s - ps) <= 1.85 ||
          (Math.min(this.prevS, this.s) <= ps + 0.6 && Math.max(this.prevS, this.s) >= ps - 0.6)
        )
      ) {
        continue;
      }
      if (onRailOrWall || this.portalDone[i]) continue;
      const gy = Number(p.groundY ?? 0);
      const top = gy + Number(p.solidArchTopY ?? 6.45);
      if ((this.move === SimMove.slide || this.slideTimer > 0) && this.y <= gy + 0.15) {
        this.portalDone[i] = true;
        this.voltage = Math.min(15, this.voltage + 3);
        this.state.combo = Math.min(12, this.state.combo + 1);
        this.boostBonus = Math.min(5.5, this.boostBonus + 2.4);
        this.speed = clamp(this.speed + 2.2, 30, 58.0);
        this.trauma = Math.max(this.trauma, 0.18);
        this.award('neon_slide', 'ARCO NEÓN', 1500, false);
        this.emit('neonSlide', { index: i });
        this.state.showCallout('ARCO NEÓN', {
          bonus: '+1,500',
          accent: CalloutAccent.neonSlide,
        });
      } else if (this.y < top + 0.15) {
        this.portalDone[i] = true;
        this.y = gy;
        this.vy = 0;
        this.grounded = true;
        this.canRoofVault = false;
        this.flipStyle = 'none';
        this.slideTimer = Math.max(this.slideTimer, 0.48);
        this.move = SimMove.slide;
        if (this.invulnTimer <= 0) this.stumble(true);
      }
    }
    if (onRailOrWall) return;

    for (let i = 0; i < this.barriers.length; i++) {
      const b = this.barriers[i];
      const bs = Number(b.s);
      if (Math.abs(bs - this.s) > 1.6) continue;
      const gy = Number(b.groundY ?? 0);
      if (Math.abs(this.groundY - gy) > 2.5) continue;
      const half = Number(b.width ?? 2.8) * 0.5;
      const bl = Number(b.lateral);
      if (Math.abs(this.lateral - bl) > half + 0.45) continue;
      const top = gy + Number(b.height ?? 1.15);
      if (this.y >= top + 0.11) continue;
      if (prevY < top - 0.1) {
        this.y = Math.max(this.y, top + 0.11);
        this.grounded = false;
        this.move = SimMove.vault;
        this.slideTimer = 0;
        this.vy = Math.max(this.vy, 6.8);
        this.jumpCount = 1;
        this.canRoofVault = false;
        if (this.invulnTimer <= 0 && !this.barrierDone[i]) {
          this.barrierDone[i] = true;
          this.stumble(true);
        }
      } else {
        this.y = Math.max(this.y, top + 0.11);
        if (this.vy < 0) this.vy = 1.5;
      }
    }

    for (const t of this.taxis) {
      if (!t.active || this.surfVehicle === t || Math.abs(t.s - this.s) > t.length * 0.5 + 0.6) continue;
      if (Math.abs(t.lateral - this.lateral) > t.width * 0.5 + 0.42) continue;
      const roof = t.y + t.height;
      if (this.y > roof + 0.27) continue;
      if (t.isBus && this.surfExitCd <= 0 && this.y >= roof - 0.52 && this.vy <= 2.5) {
        this.surfVehicle = t;
        this.y = roof + 0.08;
        this.vy = 0;
        this.grounded = true;
        this.jumpCount = 0;
        this.slideTimer = 0;
        this.fastFall = false;
        this.canRoofVault = true;
        this.state.combo = Math.min(12, this.state.combo + 1);
        this.voltage = Math.min(15, this.voltage + 2);
        const pts = this.award('surf_colectivo', 'SURF COLECTIVO', 600);
        this.popup('SURF COLECTIVO', pts, CalloutAccent.vault);
        this.emit('roofVault', { py: this.y + 0.15 });
        continue;
      }
      if (this.y >= roof - 0.36 && this.vy <= 1.2 && this.canRoofVault && t.roofVaultCd <= 0) {
        this.y = roof + 0.11;
        this.vy = Math.max(this.vy, 10.2);
        this.grounded = false;
        this.jumpCount = 1;
        this.slideTimer = 0;
        this.move = SimMove.vault;
        t.roofVaultCd = 1.4;
        t.nearMissCd = 3.5;
        this.voltage = Math.min(15, this.voltage + 2);
        this.state.combo = Math.min(12, this.state.combo + 1);
        this.boostBonus = Math.min(5.5, this.boostBonus + 1.8);
        this.speed = clamp(this.speed + 2.5, 29, 58.0);
        this.canRoofVault = true;
        this.trauma = Math.max(this.trauma, 0.2);
        this.award('roof_vault', 'SALTO TECHO', 750, false);
        this.emit('roofVault', { py: this.y + 0.15 });
        this.state.showCallout('SALTO TECHO', {
          bonus: '+750',
          accent: CalloutAccent.vault,
        });
      } else if (t.hoodCd <= 0) {
        this.y = Math.max(this.y, roof + 0.11);
        this.vy = Math.max(this.vy, 8.4);
        this.grounded = false;
        this.canRoofVault = false;
        this.jumpCount = 1;
        this.slideTimer = 0;
        this.move = SimMove.vault;
        t.hoodCd = 1.05;
        t.nearMissCd = 3.2;
        if (!this.state.hasShield) {
          this.state.combo = Math.max(1, this.state.combo - 1);
          this.speed = Math.max(20, this.speed * 0.85);
          this.state.showCallout('REBOTE', { accent: CalloutAccent.danger });
        } else {
          this.state.hasShield = false;
          this.invulnTimer = 1.2;
          this.state.showCallout('¡ESCUDO PROTECTOR!', { bonus: 'REBOTE', accent: CalloutAccent.neonSlide });
          this.emit('shieldBreak', { py: this.y + 0.5 });
        }
        this.trauma = Math.max(this.trauma, 0.3);
        this.emit('carDeflect', { py: this.y + 0.45, value: 1 });
        this._deflectUntil = this.elapsed + Math.max(this.hitStop, 0.036);
      }
    }
  }

  private checkLomadasAndBaches(): void {
    if (this.activeRail >= 0 || this.activeWall >= 0 || this.activeTransfer >= 0 || this.surfVehicle) {
      return;
    }
    const lo = Math.min(this.prevS, this.s) - 1.4;
    const hi = Math.max(this.prevS, this.s) + 1.4;

    for (let i = 0; i < this.lomadas.length; i++) {
      if (this.lomadaCd[i] > 0) continue;
      const l = this.lomadas[i];
      const ls = Number(l.s);
      if (ls < lo || ls > hi) continue;
      const hw = Number(l.width ?? 3.4) * 0.5 + 0.45;
      if (Math.abs(this.lateral - Number(l.lateral)) > hw) continue;
      if (this.y > Number(l.y ?? 0) + 1.15) continue;

      this.lomadaCd[i] = 1.5;
      this.grounded = false;
      this.vy = 13.8;
      this.jumpCount = 1;
      this.slideTimer = 0;
      this.fastFall = false;
      this.canRoofVault = true;
      this.move = SimMove.vault;
      this.flipStyle = 'corkscrew';
      this.flipPhase = 0;
      this.speed = clamp(this.speed + 2.8, 30, 58);
      const pts = this.award('lomada', 'SALTO LOMADA', 450);
      this.popup('SALTO LOMADA', pts, CalloutAccent.gold);
      this.emit('lomada', { px: Number(l.x), py: Number(l.y) + 0.25, pz: Number(l.z) });
    }

    for (let i = 0; i < this.baches.length; i++) {
      if (this.bacheCd[i] > 0) continue;
      const b = this.baches[i];
      const bs = Number(b.s);
      if (bs < lo || bs > hi) continue;
      const rad = Number(b.radius ?? 1.4) + 0.3;
      if (Math.abs(this.lateral - Number(b.lateral)) > rad) continue;
      if (!this.grounded || this.y > Number(b.y ?? 0) + 0.45) continue;
      if (this.slideTimer > 0 || this.state.hasShield || this.state.terereTurboTimer > 0) continue;

      this.bacheCd[i] = 2.0;
      this.speed = Math.max(19.0, this.speed * 0.9);
      this.trauma = Math.max(this.trauma, 0.16);
      this.emit('waterSplash', { px: Number(b.x), py: Number(b.y) + 0.1, pz: Number(b.z) });
    }
  }

  private checkCollectibles(): void {
    const lo = Math.min(this.prevS, this.s) - 1.8;
    const hi = Math.max(this.prevS, this.s) + 1.8;
    const hy = this.y + 0.72;
    for (let i = 0; i < this.collectibles.length; i++) {
      if (this.collected[i]) continue;
      const c = this.collectibles[i];
      const cs = Number(c.s);
      if (cs < lo || cs > hi) continue;
      if (Math.abs(this.lateral - Number(c.lateral)) > 1.85) continue;
      if (Math.abs(hy - Number(c.y)) > 2.2) continue;

      this.collected[i] = true;
      const kind = String(c.kind);
      if (kind === 'chipa') {
        this.state.chipas++;
        this.award('chipa', 'CHIPA', 150);
        this.emit('chipa', { px: Number(c.x), py: Number(c.y), pz: Number(c.z) });
      } else if (kind === 'terere') {
        this.state.terereCharge = Math.min(1, this.state.terereCharge + 0.38);
        this.boostBonus = Math.min(6.5, this.boostBonus + 2.2);
        const pts = this.award('terere', 'TERERÉ FRESCO', 350);
        this.popup('TERERÉ +38%', pts, CalloutAccent.neonSlide);
        this.emit('terere', { px: Number(c.x), py: Number(c.y), pz: Number(c.z) });
      } else {
        this.state.hasShield = true;
        const pts = this.award('escudo', 'ESCUDO ÑANDUTÍ', 400);
        this.popup('ESCUDO ÑANDUTÍ', pts, CalloutAccent.neon);
        this.emit('escudo', { px: Number(c.x), py: Number(c.y), pz: Number(c.z) });
      }
    }
  }

  private checkRings(): void {
    const lo = Math.min(this.prevS, this.s) - 2.4;
    const hi = Math.max(this.prevS, this.s) + 2.4;
    const hy = this.y + 0.92;
    for (let i = 0; i < this.rings.length; i++) {
      if (this.ringHit[i]) continue;
      const r = this.rings[i];
      const rs = Number(r.s);
      if (rs < lo || rs > hi) continue;
      const pos = r.pos as number[];
      const dyy = hy - Number(pos[1]);
      const dl = Math.abs(this.lateral - Number(r.lateral));
      const dx = this.x - Number(pos[0]);
      const dz = this.z - Number(pos[2]);
      const dist = Math.hypot(dx, dyy, dz);
      const bottom = Number(r.bottomY ?? 0);
      if (r.elevatedOverTraffic === true && hy < bottom + 0.35) continue;
      if (
        (dist <= 3.2 && Math.abs(dyy) <= 1.95 && this.y + 1.72 > bottom + 0.35) ||
        (dl <= 2.15 && Math.abs(dyy) <= 1.85)
      ) {
        this.ringHit[i] = true;
        this.voltage = Math.min(15, this.voltage + Number(r.bonusKv ?? 2.5));
        this.state.combo = Math.min(12, this.state.combo + 1);
        this.boostBonus = Math.min(6.5, this.boostBonus + 6.5 * 0.65);
        this.speed = clamp(this.speed + 6.5 * 0.35, 32, 58.0);
        this.trauma = Math.max(this.trauma, 0.22);
        this.hitStop = Math.max(this.hitStop, 0.024);
        const pts = this.award(
          'boost_ring',
          String(r.label ?? 'ANILLO TURBO'),
          Number(r.bonusPts ?? 400),
        );
        this.popup(String(r.label ?? 'ANILLO TURBO'), pts, CalloutAccent.vault);
        this.emit('boostRing', {
          px: Number(pos[0]),
          py: Number(pos[1]),
          pz: Number(pos[2]),
          index: i,
          value: bottom,
        });
      }
    }
  }

  private checkNearMiss(): void {
    if (this.speed < kNearMissMinSpeed) return;
    for (const t of this.taxis) {
      if (!t.active || t.nearMissCd > 0 || t.hoodCd > 0 || t.roofVaultCd > 0) continue;
      if (Math.abs(this.y - t.y) > t.height + 1.1) continue;
      if (Math.abs(t.s - this.s) > 3.9) continue;
      const a = Math.abs(t.lateral - this.lateral);
      const clear = Math.max(0, a - t.width * 0.5 - 0.35);
      if (clear > 2.35) continue;
      if (a < t.width * 0.5 + 0.34 && this.y < t.y + t.height - 0.12) continue;
      t.nearMissCd = 3.2;
      this.nearMisses++;
      this.voltage = Math.min(15, this.voltage + 2);
      this.state.combo = Math.min(12, this.state.combo + 1);
      this.boostBonus = Math.min(6.5, this.boostBonus + 3.5 * 0.65);
      this.speed = clamp(this.speed + 3.5 * 0.3, 29, 58.0);
      this.trauma = Math.max(this.trauma, 0.18);
      const drift = t.type !== 'CrownComfortTaxi';
      const pts = this.award('near_miss', drift ? 'ROCE DRIFT' : 'ROCE TAXI', 500);
      this.popup(drift ? 'ROCE DRIFT' : '¡ROCE!', pts, CalloutAccent.gold);
      this.emit('nearMiss', { py: this.y + 0.6, value: this.speed });
    }
    const distDriftCenter = Math.hypot(
      this.x - Number(this.driftCenter[0]),
      this.z - Number(this.driftCenter[2]),
    );
    if (distDriftCenter <= 46 && this.y < 3.5) {
      for (const c of this.drift) {
        if (c.nearMissCd > 0) continue;
        const dd = Math.hypot(c.x - this.x, c.z - this.z);
        if (dd > 11.5 || dd < 1.6) continue;
        c.nearMissCd = 4.5;
        this.nearMisses++;
        this.voltage = Math.min(15, this.voltage + 2);
        this.state.combo = Math.min(12, this.state.combo + 1);
        this.boostBonus = Math.min(6.5, this.boostBonus + 1.92);
        this.speed = clamp(this.speed + 1.2, 29, 58.0);
        const pts = this.award('near_miss', 'ROCE DRIFT PLAZA', 600);
        this.popup('ROCE DRIFT PLAZA', pts, CalloutAccent.gold);
        this.emit('driftNearMiss', { py: 1.5, value: clamp(1 - dd / 11.5, 0.35, 1) });
      }
    }
  }

  private checkGates(): void {
    const lo = Math.min(this.prevS, this.s) - 2;
    const hi = Math.max(this.prevS, this.s) + 2;
    for (let i = 0; i < this.gates.length; i++) {
      if (this.gateLit[i]) continue;
      const g = this.gates[i];
      const gs = Number(g.s);
      if (gs < lo || gs > hi) continue;
      const half = Math.max(4.4, Number(g.clearWidth ?? 10.4) * 0.5);
      const ch = Math.max(4.8, Number(g.clearHeight ?? 7.2) + 0.6);
      const gp = g.pos as number[];
      const gy = Number(gp[1]);
      if (Math.abs(this.lateral - Number(g.lateral)) <= half && Math.abs(this.y - gy) <= ch) {
        this.gateLit[i] = true;
        this.voltage = Math.min(15, this.voltage + 1.8);
        this.state.combo = Math.min(12, this.state.combo + 1);
        this.trauma = Math.max(this.trauma, 0.24);
        this.hitStop = Math.max(this.hitStop, 0.035);
        this.award('sign', String(g.label ?? 'GATE'), 250);
        this.emit('pinGate', {
          px: Number(gp[0]),
          py: Number(gp[1]),
          pz: Number(gp[2]),
          index: i,
        });
      }
    }
  }

  private award(kind: string, label: string, base: number, scaled = true): number {
    const pts = scaled ? this.state.award(base) : base;
    if (!scaled) this.state.score += base;
    this.ledger.push(`${kind}|${label}|${pts}|${this.state.runTimeSec.toFixed(2)}`);
    return pts;
  }

  private checkBuildingSigns(): void {
    if (this.voltage < 2.2 || this.corridorSigns >= 3) return;
    const b = this.level.buildings;
    for (let t = 0; t < b.length; t++) {
      if (this.bldgSignLit.has(t)) continue;
      const n = b[t];
      if (n.isGoogleHero === true) continue;
      const c = n.center as number[];
      const dx = Number(c[0]) - this.x;
      const dz = Number(c[1]) - this.z;
      if (dx * dx + dz * dz <= 1444) {
        this.bldgSignLit.add(t);
        this.corridorSigns++;
        this.award('sign', String(n.sign ?? 'ASUNCIÓN'), 150);
        this.emit('signIgnite');
        break;
      }
    }
  }

  private checkGoogle(dt: number): void {
    const h = this.level.route.heroGoogleLaunch as Record<string, any>;
    const n = Number(h.igniteStartS);
    const r = Number(h.igniteEndS);
    if (!this.googleStarted && this.s >= n) {
      this.googleStarted = true;
      this.googleClock = 0;
    }
    if (!this.googleStarted) return;
    this.googleClock += dt;
    const i = clamp((this.s - n) / Math.max(10, r - n), 0, 1);
    const a = Math.min(6, Math.max(Math.floor(i * 5.99) + 1, Math.floor(this.googleClock / 0.42) + 1));
    for (let e = 0; e < a; e++) {
      if (!this.state.googleLettersLit[e]) this.igniteLetter(e);
    }
  }

  private igniteLetter(e: number): void {
    this.state.googleLettersLit[e] = true;
    this.emit('googleLetter', { index: e });
    this.voltage = Math.min(15, this.voltage + 1.1);
    this.state.combo = Math.min(12, this.state.combo + 1);
    this.trauma = Math.max(this.trauma, 0.3);
    if (e === 5) {
      this.award('google_tower', 'Oficina Arai · Google', 1500);
    }
    if (this.state.googleLettersLit.every((x) => x)) {
      this.state.showCallout('¡OFICINA ARAI ILUMINADA!', { accent: CalloutAccent.google });
    }
  }

  private checkComplete(): void {
    if (this.state.gameMode === 'infinito' && this.s >= this.spline.length - 115) {
      this.s = 120;
      this.prevS = 120;
      this.spline.sample(120, this.now);
      this.x = this.now.x + this.now.rx * this.lateral;
      this.z = this.now.z + this.now.rz * this.lateral;
      this.y = this.now.y;
      this.groundY = this.now.y;
      this.yaw = this.now.yaw;
      this.activeRail = -1;
      this.pendingRail = -1;
      this.activeWall = -1;
      this.activeTransfer = -1;
      this.finaleFlip = false;
      this.surfVehicle = null;
      this.ringHit.fill(false);
      this.gateLit.fill(false);
      this.portalDone.fill(false);
      this.barrierDone.fill(false);
      this.transferDone.fill(false);
      this.collected.fill(false);
      this.railsDone.clear();
      this.wallsDone.clear();
      this.state.lap++;
      for (const t of this.taxis) {
        t.speed = Math.min(26, t.speed * 1.06);
      }
      const pts = this.award('lap', `VUELTA ${this.state.lap}`, 2500);
      this.popup(`VUELTA ${this.state.lap}`, pts, CalloutAccent.gold);
      this.emit('lapComplete', { value: this.state.lap });
      return;
    }

    const d = Math.hypot(this.x - this.rooftop.x, this.z - this.rooftop.z);
    if (this.s >= this.spline.length - 1.5 || (this.finaleFlip && d <= 5.5)) {
      for (let e = 0; e < 6; e++) {
        if (!this.state.googleLettersLit[e]) this.igniteLetter(e);
      }
      this.routeComplete = true;
      this.s = this.spline.length;
      this.lateral = 0;
      this.x = this.rooftop.x;
      this.y = this.rooftop.y;
      this.z = this.rooftop.z;
      this.groundY = this.rooftop.y;
      this.vy = 0;
      this.speed = 0;
      this.grounded = true;
      this.activeRail = -1;
      this.pendingRail = -1;
      this.activeWall = -1;
      this.activeTransfer = -1;
      this.finaleFlip = false;
      this.surfVehicle = null;
      this.flipPhase = 0;
      this.flipStyle = 'none';
      this.move = SimMove.finaleOrbit;
      this.yaw = Number((this.level.meta.googleTower as Record<string, any>).facingYaw);
      this.voltage = 15;
      this.trauma = Math.max(this.trauma, 0.36);
      this.award('beacon', 'Meta Oficina Arai', 1000);
      this.emit('routeComplete');
      this.state.enterFinale();
    }
  }

  private popup(label: string, bonus = 0, accent: CalloutAccent = CalloutAccent.neon): void {
    this.state.showCallout(label, {
      bonus: bonus > 0 ? `+${GameState.formatInt(bonus)}` : '',
      accent,
    });
  }

  private updateTraffic(dt: number): void {
    for (const t of this.taxis) {
      if (!t.active) continue;
      if (t.nearMissCd > 0) t.nearMissCd = Math.max(0, t.nearMissCd - dt);
      if (t.roofVaultCd > 0) t.roofVaultCd = Math.max(0, t.roofVaultCd - dt);
      if (t.hoodCd > 0) t.hoodCd = Math.max(0, t.hoodCd - dt);
      const span = Math.max(20, t.endS - t.startS);
      t.s += t.dir * t.speed * dt;
      if (t.s < t.startS) t.s += span;
      if (t.s > t.endS) t.s -= span;
      this.spline.sample(t.s, this.tmp);
      if (this.tmp.y > 0.35) {
        t.active = false;
        continue;
      }
      const [lat, dLat] = this.weave(t.laneIndex, t.s);
      t.lateral = clamp(lat, -3.6, 3.6);
      t.x = this.tmp.x + this.tmp.rx * t.lateral;
      t.y = Math.max(0, this.tmp.y);
      t.z = this.tmp.z + this.tmp.rz * t.lateral;
      const la = Math.atan(dLat);
      t.yaw = t.dir >= 0 ? this.tmp.yaw - la : this.tmp.yaw + Math.PI + la;
    }

    const loop = this.driftLoop;
    const total = loop.length;
    for (let di = 0; di < this.drift.length; di++) {
      const c = this.drift[di];
      if (c.nearMissCd > 0) c.nearMissCd = Math.max(0, c.nearMissCd - dt);
      let target = 13.5;
      if (this.state.phase === AppPhase.playing && this.s >= 8 && this.s <= 92 && this.y < 2.2) {
        const p = loop.at(c.phase, this.tmpTan, this.tmpVec);
        const nx = this.x - p.x;
        const nz = this.z - p.z;
        if (Math.hypot(nx, nz) < 22) {
          const along = nx * this.tmpTan.x + nz * this.tmpTan.z;
          if (along > -4.5 && along < 18) target = 4.2;
          else if (along <= -4.5 && along > -17) target = 20;
        }
      }
      if (dt > 1e-6) {
        const k = 12 * dt;
        c.speed = clamp(c.speed + clamp(target - c.speed, -k, k), 4, 20.5);
        c.phase = (c.phase + (c.speed * dt) / total) % 1;
      }
      const p = loop.at(c.phase, this.tmpTan, this.tmpVec);
      c.x = p.x;
      c.z = p.z;
      const wob = Math.sin(this.elapsed * 3.4 + di * 1.57) * 0.04;
      c.yaw = Math.atan2(this.tmpTan.x, this.tmpTan.z) + (-0.42 - wob);
    }
  }

  private syncState(): void {
    this.state.speedKmh = this.speed * 3.6;
    if (this.routeComplete || this.state.phase !== AppPhase.playing) {
      this.state.overchargeRatio = 0;
    } else if (this.move === SimMove.finaleOrbit || this.move === SimMove.skyDrop || this.speed < 10) {
      this.state.overchargeRatio = Math.max(0, this.state.overchargeRatio - 0.12);
    } else {
      this.state.overchargeRatio = clamp((this.speed - 36) / 18, 0, 1);
    }
    this.state.routeS = this.s;
    this.state.routeLength = this.spline.length;
    this.state.heroX = this.x;
    this.state.heroZ = this.z;
    this.state.heroHeading = this.yaw;
    const lastSeg = this.segments[this.segments.length - 1];
    for (const seg of this.segments) {
      if (this.s >= seg.sStart && this.s < seg.sEnd + (seg === lastSeg ? 1 : 0)) {
        if (this.state.street !== seg) {
          const first = this.state.street == null;
          this.state.street = seg;
          if (!first) this.state.showStreetPill(seg);
        }
        break;
      }
    }
    if (
      this.elapsed <= this._deflectUntil &&
      (this.move === SimMove.stumble || this.move === SimMove.sprint || this.move === SimMove.vault)
    ) {
      this.state.move = ParkourMove.hoodBounce;
      return;
    }
    if (this.surfVehicle) {
      this.state.move = ParkourMove.surfColectivo;
      return;
    }
    switch (this.move) {
      case SimMove.skyDrop:
        this.state.move = ParkourMove.skyDrop;
        break;
      case SimMove.sprint:
        this.state.move = ParkourMove.sprint;
        break;
      case SimMove.vault:
        this.state.move = ParkourMove.jump;
        break;
      case SimMove.slide:
        this.state.move = ParkourMove.slide;
        break;
      case SimMove.railGrind:
        this.state.move = ParkourMove.railGrind;
        break;
      case SimMove.wallRun:
        this.state.move = ParkourMove.wallRun;
        break;
      case SimMove.stumble:
        this.state.move = ParkourMove.stumble;
        break;
      case SimMove.pinBeacon:
        this.state.move = ParkourMove.pinBeacon;
        break;
      case SimMove.finaleOrbit:
        this.state.move = ParkourMove.finaleOrbit;
        break;
    }
  }

  seek(frac: number): void {
    const target = clamp(frac, 0, 1) * this.spline.length;
    if (this.state.phase === AppPhase.skyDrop) {
      this.dropClock = kDropTime;
      this.state.landFromSkyDrop();
    }
    this.s = target;
    this.prevS = target;
    this.activeRail = -1;
    this.pendingRail = -1;
    this.activeWall = -1;
    this.activeTransfer = -1;
    this.finaleFlip = false;
    this.spline.sample(this.s, this.now);
    this.groundY = this.now.y;
    this.y = this.now.y;
    this.grounded = true;
    this.vy = 0;
    this.speed = Math.max(this.speed, 26);
    this.x = this.now.x + this.now.rx * this.lateral;
    this.z = this.now.z + this.now.rz * this.lateral;
  }

  private bot(): BotOut {
    const out: BotOut = { jump: false, slide: false, targetLateral: this.lateral };
    const n = this.s;
    this.spline.sample(n, this.tmp);
    const i = Math.max(3.6, this.tmp.halfWidth - 1.1);
    if (this.activeRail >= 0) {
      out.targetLateral = this.rails[this.activeRail].lateral;
      return out;
    }
    if (this.activeWall >= 0) {
      const w = this.walls[this.activeWall];
      out.targetLateral = w.side * Math.min(w.lateralOffset - 0.85, i);
      if (w.transfersTo != null && n >= w.endS - 2.4) out.jump = true;
      return out;
    }
    let portal: any = null;
    let portalD = Infinity;
    for (const p of this.portals) {
      const r = Number(p.s) - n;
      if (r >= -2.2 && r <= 20 && r < portalD) {
        portal = p;
        portalD = r;
      }
    }
    let ringIdx = -1;
    let ringD = Infinity;
    for (let k = 0; k < this.rings.length; k++) {
      if (this.ringHit[k]) continue;
      const r = Number(this.rings[k].s) - n;
      if (r >= -1 && r <= 42 && r < ringD) {
        ringIdx = k;
        ringD = r;
      }
    }
    let gateIdx = -1;
    let gateD = Infinity;
    for (let k = 0; k < this.gates.length; k++) {
      if (this.gateLit[k]) continue;
      const r = Number(this.gates[k].s) - n;
      if (r >= -1.2 && r <= 46 && r < gateD) {
        gateIdx = k;
        gateD = r;
      }
    }
    let rail: RailRt | null = null;
    let railD = Infinity;
    let railBig = false;
    for (const r of this.rails) {
      if (this.railsDone.has(r.id)) continue;
      const d = r.startS - n;
      const inside = n >= r.startS - 3 && n <= r.endS - 14;
      const big = r.isHero || r.isSky;
      if ((d >= -3 && d <= 34) || inside) {
        if (big && (!railBig || d < railD)) {
          rail = r;
          railD = d;
          railBig = true;
        } else if (!railBig && d < railD) {
          rail = r;
          railD = d;
        }
      }
    }
    let wall: WallRt | null = null;
    for (const w of this.walls) {
      if (n >= w.startS - 14 && n <= w.endS - 10) {
        wall = w;
        break;
      }
    }
    let b = 0;
    if (ringIdx >= 0 && ringD <= 18 && (gateIdx < 0 || ringD <= gateD + 3)) {
      const ring = this.rings[ringIdx];
      b = Number(ring.lateral);
      const rh = Number(ring.pos[1]) - this.tmp.y;
      const reach = this.speed * (kJumpV / kGravity);
      if (
        rh >= 1.75 &&
        ringD >= 1.2 &&
        ringD <= reach + 1.6 &&
        this.grounded &&
        (!portal || portalD > 12)
      ) {
        out.jump = true;
      }
    } else if (railBig && rail && railD <= 28) {
      b = rail.lateral;
      if (railD >= -1 && railD <= 4.5 && this.grounded && (!portal || portalD > 8)) {
        out.jump = true;
      }
    } else if (gateIdx >= 0 && gateD <= 14) {
      b = Number(this.gates[gateIdx].lateral);
    } else if (wall && (!portal || portalD > 11)) {
      b = wall.side * Math.min(wall.lateralOffset - 0.9, i);
    } else if (rail && railD <= 24 && (!portal || portalD > 12)) {
      b = rail.lateral;
      const lined =
        n >= rail.startS - 6.2 &&
        n <= rail.endS - 14 &&
        Math.abs(this.lateral - rail.lateral) <= 2.3;
      if (n >= rail.startS - 8.5 && n <= rail.endS - 14 && lined && this.grounded) {
        out.jump = true;
      }
    } else if (ringIdx >= 0 && ringD <= 36) {
      b = Number(this.rings[ringIdx].lateral);
    } else if (gateIdx >= 0) {
      b = Number(this.gates[gateIdx].lateral);
    }
    if (portal && portalD >= -2 && portalD <= 19.5) {
      out.jump = false;
      out.slide = true;
    }
    if (!out.jump) {
      const blocked = (lat: number, range: number): boolean => {
        for (const br of this.barriers) {
          const d = Number(br.s) - n;
          if (d > 0 && d < range && Math.abs(Number(br.lateral) - lat) < 2.2) return true;
        }
        for (const t of this.taxis) {
          const d = t.s - n;
          if (t.active && d > -2 && d < range && Math.abs(t.lateral - lat) < 2.2) return true;
        }
        return false;
      };
      const wide = wall != null && Math.abs(b) > 3.9;
      const r = Math.max(-1, Math.min(1, Math.round(b / kLaneW)));
      const lat = wide ? b : kLaneW * r;
      if (blocked(lat, wide ? 16 : 26)) {
        let best = -1e9;
        let pick = r;
        for (const cand of [-1, 0, 1]) {
          const o = kLaneW * cand;
          let score = -Math.abs(o - b) * 2.4;
          score += blocked(o, 26) ? 0 : 1000;
          if (score > best) {
            best = score;
            pick = cand;
          }
        }
        b = kLaneW * pick;
      }
      const look = clamp(this.speed * 0.44, 11, 18);
      if (blocked(this.lateral, look) && this.y < this.groundY + 1.3 && (!portal || portalD > 19.5)) {
        if (this.grounded) {
          out.jump = true;
        } else if (this.jumpCount === 1 && this.vy < 0) {
          out.jump = true;
        }
      }
    }
    out.targetLateral = clamp(b, -i, i);
    return out;
  }
}
