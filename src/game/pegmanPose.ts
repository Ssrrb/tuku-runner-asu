const ZF = 1e-9;

export const PegmanRigSpec = {
  totalHeightM: 1.72,
  restPelvisY: 0.64,
  torsoLocal: [0, 0.04, 0] as const,
  filamentLocal: [0, 0.32, 0] as const,
  collarLocal: [0, 0.488, 0] as const,
  chestVLocal: [0, 0.32, 0] as const,
  headLocal: [0, 0.766, 0] as const,
  hipOffsetL: [0.123, 0, 0] as const,
  hipOffsetR: [-0.123, 0, 0] as const,
  shoulderOffsetL: [0.232, 0.376, 0] as const,
  shoulderOffsetR: [-0.232, 0.376, 0] as const,
  thighRestVec: [0, -0.29, 0] as const,
  shinRestVec: [0, -0.26, 0] as const,
  upperArmRestVecL: [0.068, -0.25, 0] as const,
  upperArmRestVecR: [-0.068, -0.25, 0] as const,
  forearmRestVecL: [0.065, -0.244, 0] as const,
  forearmRestVecR: [-0.065, -0.244, 0] as const,
  legL1: 0.29,
  legL2: 0.26,
  legReach: 0.55,
  legMaxReachRatio: 0.846,
  armL1: Math.hypot(0.068, 0.25, 0),
  armL2: Math.hypot(0.065, 0.244, 0),
  get armReach() {
    return this.armL1 + this.armL2;
  },
  armMaxReachRatio: 0.844,
  bootSoleHeight: 0.09,
  slideTorsoHeightM: 0.36,
  wallRunBankRad: (42 * Math.PI) / 180,
  sprintLeanMinRad: (18 * Math.PI) / 180,
  sprintLeanMaxRad: (26 * Math.PI) / 180,
  flipPivotLocalY: 0.84,
  gravityMps2: 9.81,
};

export enum PoseMove {
  skyDrop,
  dropIn,
  sprint,
  vault,
  slide,
  railGrind,
  wallRun,
  stumble,
  pinBeacon,
  finaleOrbit,
}

function bf(e: number | null | undefined, t = 0): number {
  return e != null && Number.isFinite(e) ? e : t;
}

function jClamp(e: number, t: number, n: number): number {
  const r = Number.isFinite(t) ? t : 0;
  const i = Number.isFinite(n) ? n : r;
  if (Number.isFinite(e)) return e < r ? r : e > i ? i : e;
  if (e === Infinity) return i;
  if (e === -Infinity) return r;
  return r <= 0 && i >= 0 ? 0 : r;
}

function yLerp(e: number, t: number, n: number): number {
  const r = bf(e, 0);
  const i = bf(t, r);
  const a = bf(n, 0);
  return r + (i - r) * a;
}

function vfSmooth(e: number, t: number, n: number): number {
  const r = t - e;
  if (!Number.isFinite(r) || Math.abs(r) < ZF) return n >= t ? 1 : 0;
  const i = jClamp((bf(n, e) - e) / r, 0, 1);
  return i * i * (3 - 2 * i);
}

function hfBank(e: number, t: number, n = 0.42, r = 9.81): number {
  const i = Number.isFinite(n) ? Math.abs(n) : 0.42;
  const a = Number.isFinite(r) && r > ZF ? r : 9.81;
  if (!Number.isFinite(t)) {
    return t === Infinity ? i : t === -Infinity ? -i : 0;
  }
  if (Math.abs(t) < ZF) return 0;
  const o = Number.isFinite(e)
    ? Math.min(200, Math.abs(e))
    : e === Infinity || e === -Infinity
      ? 200
      : 0;
  return o <= 0 ? 0 : jClamp(Math.atan((o * o * t) / a), -i, i);
}

function ufSquash(e: number, t = 0.085, n = 6.5, r = 22): number {
  if (!Number.isFinite(e) || e <= 0 || e > 1.2) return 0;
  return bf(t, 0.085) * Math.exp(-bf(n, 6.5) * e) * Math.sin(bf(r, 22) * e);
}

function setV(e: number[], t: number, n: number, r: number): number[] {
  e[0] = t;
  e[1] = n;
  e[2] = r;
  return e;
}

function copyV(e: number[], t: readonly number[]): number[] {
  e[0] = t[0];
  e[1] = t[1];
  e[2] = t[2];
  return e;
}

function addV(e: number[], t: readonly number[], n: readonly number[]): number[] {
  e[0] = t[0] + n[0];
  e[1] = t[1] + n[1];
  e[2] = t[2] + n[2];
  return e;
}

function subV(e: number[], t: readonly number[], n: readonly number[]): number[] {
  e[0] = t[0] - n[0];
  e[1] = t[1] - n[1];
  e[2] = t[2] - n[2];
  return e;
}

function mulAddV(e: number[], t: readonly number[], n: readonly number[], r: number): number[] {
  e[0] = t[0] + n[0] * r;
  e[1] = t[1] + n[1] * r;
  e[2] = t[2] + n[2] * r;
  return e;
}

function crossV(e: number[], t: readonly number[], n: readonly number[]): number[] {
  const r = t[0], i = t[1], a = t[2], o = n[0], s = n[1], c = n[2];
  e[0] = i * c - a * s;
  e[1] = a * o - r * c;
  e[2] = r * s - i * o;
  return e;
}

function lenV(e: readonly number[]): number {
  return Math.hypot(e[0], e[1], e[2]);
}

function normV(e: number[], t: readonly number[]): number {
  const n = Math.hypot(t[0], t[1], t[2]);
  if (n < ZF) {
    e[0] = 0;
    e[1] = -1;
    e[2] = 0;
    return 0;
  }
  const r = 1 / n;
  e[0] = t[0] * r;
  e[1] = t[1] * r;
  e[2] = t[2] * r;
  return n;
}

function distV(e: readonly number[], t: readonly number[]): number {
  return Math.hypot(e[0] - t[0], e[1] - t[1], e[2] - t[2]);
}

function rotAxisV(e: number[], t: readonly number[], n: readonly number[], r: number): number[] {
  const i = t[0], a = t[1], o = t[2], s = n[0], c = n[1], l = n[2];
  const u = Math.cos(r), d = Math.sin(r);
  const f = s * i + c * a + l * o;
  const p = c * o - l * a, m = l * i - s * o, h = s * a - c * i;
  const g = 1 - u;
  e[0] = i * u + p * d + s * f * g;
  e[1] = a * u + m * d + c * f * g;
  e[2] = o * u + h * d + l * f * g;
  return e;
}

function qIdentity(e: number[]): number[] {
  e[0] = 0;
  e[1] = 0;
  e[2] = 0;
  e[3] = 1;
  return e;
}

function epMul(e: number[], t: readonly number[], n: readonly number[]): number[] {
  const r = t[0], i = t[1], a = t[2], o = t[3];
  const s = n[0], c = n[1], l = n[2], u = n[3];
  e[0] = o * s + r * u + i * l - a * c;
  e[1] = o * c - r * l + i * u + a * s;
  e[2] = o * l + r * c - i * s + a * u;
  e[3] = o * u - r * s - i * c - a * l;
  return e;
}

function tpConj(e: number[], t: readonly number[]): number[] {
  e[0] = -t[0];
  e[1] = -t[1];
  e[2] = -t[2];
  e[3] = t[3];
  return e;
}

function npNorm(e: number[], t: readonly number[]): number[] {
  const n = Math.hypot(t[0], t[1], t[2], t[3]);
  if (!Number.isFinite(n) || n < ZF) return qIdentity(e);
  const r = 1 / n;
  e[0] = t[0] * r;
  e[1] = t[1] * r;
  e[2] = t[2] * r;
  e[3] = t[3] * r;
  return e;
}

function rpRotV(e: number[], t: readonly number[], n: readonly number[]): number[] {
  const r = t[0], i = t[1], a = t[2], o = t[3];
  const s = n[0], c = n[1], l = n[2];
  const u = 2 * (i * l - a * c), d = 2 * (a * s - r * l), f = 2 * (r * c - i * s);
  e[0] = s + o * u + (i * f - a * d);
  e[1] = c + o * d + (a * u - r * f);
  e[2] = l + o * f + (r * d - i * u);
  return e;
}

function ipEuler(e: number[], t: number, n: number, r: number): number[] {
  const i = Math.cos(t * 0.5), a = Math.sin(t * 0.5);
  const o = Math.cos(n * 0.5), s = Math.sin(n * 0.5);
  const c = Math.cos(r * 0.5), l = Math.sin(r * 0.5);
  e[0] = a * o * c + i * s * l;
  e[1] = i * s * c - a * o * l;
  e[2] = i * o * l - a * s * c;
  e[3] = i * o * c + a * s * l;
  return e;
}

function apBasis(e: number[], t: readonly number[], n: readonly number[], r: readonly number[]): number[] {
  const i = t[0], a = n[0], o = r[0];
  const s = t[1], c = n[1], l = r[1];
  const u = t[2], d = n[2], f = r[2];
  const p = i + c + f;
  if (p > 0) {
    const tt = 0.5 / Math.sqrt(p + 1);
    e[3] = 0.25 / tt;
    e[0] = (d - l) * tt;
    e[1] = (o - u) * tt;
    e[2] = (s - a) * tt;
  } else if (i > c && i > f) {
    const tt = 2 * Math.sqrt(Math.max(ZF, 1 + i - c - f));
    e[3] = (d - l) / tt;
    e[0] = 0.25 * tt;
    e[1] = (a + s) / tt;
    e[2] = (o + u) / tt;
  } else if (c > f) {
    const tt = 2 * Math.sqrt(Math.max(ZF, 1 + c - i - f));
    e[3] = (o - u) / tt;
    e[0] = (a + s) / tt;
    e[1] = 0.25 * tt;
    e[2] = (l + d) / tt;
  } else {
    const tt = 2 * Math.sqrt(Math.max(ZF, 1 + f - i - c));
    e[3] = (s - a) / tt;
    e[0] = (o + u) / tt;
    e[1] = (l + d) / tt;
    e[2] = 0.25 * tt;
  }
  return npNorm(e, e);
}

function opRest(e: readonly number[]): number[] {
  const t = [0, 0, 0];
  normV(t, e);
  const n = [-t[0], -t[1], -t[2]];
  const r = [0, 0, 1];
  const i = [0, 0, 0];
  crossV(i, n, r);
  normV(i, i);
  const a = [0, 0, 0];
  crossV(a, i, n);
  normV(a, a);
  const o = [0, 0, 0, 1];
  apBasis(o, i, n, a);
  return tpConj([0, 0, 0, 1], o);
}

const sp = opRest(PegmanRigSpec.upperArmRestVecL);
const cp = opRest(PegmanRigSpec.upperArmRestVecR);
const lp = opRest(PegmanRigSpec.forearmRestVecL);
const up = opRest(PegmanRigSpec.forearmRestVecR);

const dp = [0, 0, 0], fp = [0, 0, 0], pp = [0, 0, 0], mp = [0, 0, 0], hp = [0, 0, 0];
const gp = [0, 0, 0], vp = [0, 0, 0], yp = [0, 0, 0], bp = [0, 0, 0];
const xp = [0, 0, 1];
const sP = [0, 0, 0], cP = [0, 0, 0], wp = [0, 0, 0];
const tP = [0, 0, 0, 1], eP = [0, 0, 0, 1];
const dP = [0, 0, 0];
const oP = [0, -PegmanRigSpec.bootSoleHeight, 0];
const lowerTmp = [0, 0, 0];

export class IkChain {
  readonly root = [0, 0, 0];
  readonly mid = [0, 0, 0];
  readonly end = [0, 0, 0];
  readonly effectiveTarget = [0, 0, 0];
  readonly upperDir = [0, -1, 0];
  readonly lowerDir = [0, -1, 0];
  readonly bendAxis = [-1, 0, 0];
  alphaRad = 0;
  bendAngleRad = 0;
  rawDist = 0;
  clampedDist = 0;
  reachRatio = 0;
  errorM = 0;
  clamped = false;
}

function ikC(e: number, t = 0): number {
  return Number.isFinite(e) ? jClamp(e, -1e6, 1e6) : t;
}

function kpSolve(
  e: readonly number[],
  t: readonly number[],
  n: number,
  r: number,
  i: readonly number[],
  s: IkChain,
  o = 0.846,
): IkChain {
  const f = ikC(e[0], 0), p = ikC(e[1], 0), m = ikC(e[2], 0);
  setV(yp, f, p, m);
  setV(bp, ikC(t[0], f), ikC(t[1], p - 0.5), ikC(t[2], m));
  setV(xp, ikC(i[0], 0), ikC(i[1], 0), ikC(i[2], 1));
  const h = jClamp(Number.isFinite(n) ? n : 0.35, 1e-4, 1e4);
  const g = jClamp(Number.isFinite(r) ? r : 0.35, 1e-4, 1e4);
  const ratio = jClamp(Number.isFinite(o) ? o : 0.846, 0.5, 0.848);
  copyV(s.root, yp);
  subV(dp, bp, yp);
  const v = lenV(dp);
  const y = Number.isFinite(v);
  const b = y ? v : 0;
  const x = h + g;
  const sMax = Math.max(1e-4, x * ratio);
  const c = Math.min(sMax, Math.abs(h - g) + Math.min(0.03, x * 0.25));
  const w = jClamp(b, c, sMax);
  if (!y || b < 1e-8) {
    setV(fp, 0, -1, 0);
  } else {
    const inv = 1 / b;
    setV(fp, dp[0] * inv, dp[1] * inv, dp[2] * inv);
  }
  mulAddV(vp, yp, fp, w);
  copyV(s.effectiveTarget, vp);
  const tt = Math.max(1e-12, 2 * h * w);
  const eCos = jClamp((h * h + w * w - g * g) / tt, -1, 1);
  const d = Math.acos(eCos);
  const oo = Math.max(1e-12, 2 * h * g);
  const k = jClamp((h * h + g * g - w * w) / oo, -1, 1);
  const a = Math.PI - Math.acos(k);
  normV(pp, xp);
  crossV(mp, fp, pp);
  if (lenV(mp) < 1e-6) {
    setV(dP, 0, 0, 1);
    crossV(mp, fp, dP);
    if (lenV(mp) < 1e-6) setV(mp, -1, 0, 0);
  }
  normV(mp, mp);
  rotAxisV(hp, fp, mp, d);
  normV(hp, hp);
  mulAddV(s.mid, yp, hp, h);
  subV(gp, vp, s.mid);
  normV(lowerTmp, gp);
  mulAddV(s.end, s.mid, lowerTmp, g);
  copyV(s.upperDir, hp);
  copyV(s.lowerDir, lowerTmp);
  copyV(s.bendAxis, mp);
  s.alphaRad = Number.isFinite(d) ? d : 0;
  s.bendAngleRad = Number.isFinite(a) ? a : 0;
  s.rawDist = b;
  s.clampedDist = w;
  s.reachRatio = w / x;
  s.clamped = !y || b > sMax + 1e-9 || b < c - 1e-9;
  const jErr = distV(s.end, bp);
  s.errorM = Number.isFinite(jErr) ? jErr : 0;
  return s;
}

function apBone(
  e: number[],
  t: readonly number[],
  n: readonly number[],
  r: number,
  i?: readonly number[] | null,
): number[] {
  setV(cP, -t[0], -t[1], -t[2]);
  setV(sP, n[0] * r, n[1] * r, n[2] * r);
  normV(sP, sP);
  crossV(wp, sP, cP);
  normV(wp, wp);
  if (i) {
    apBasis(tP, sP, cP, wp);
    epMul(e, tP, i);
    return npNorm(e, e);
  }
  return apBasis(e, sP, cP, wp);
}

function pmClamp(e: number[], t: readonly number[], n: number, r: number, i: number): void {
  const a = e[0] - t[0], o = e[1] - t[1], s = e[2] - t[2];
  const c = Math.hypot(a, o, s);
  const l = (n + r) * i;
  const u = Math.abs(n - r) + 0.04;
  if (c > l && c > ZF) {
    const k = l / c;
    e[0] = t[0] + a * k;
    e[1] = t[1] + o * k;
    e[2] = t[2] + s * k;
  } else if (c < u) {
    if (c < ZF) {
      e[0] = t[0];
      e[1] = t[1] - u;
      e[2] = t[2];
    } else {
      const k = u / c;
      e[0] = t[0] + a * k;
      e[1] = t[1] + o * k;
      e[2] = t[2] + s * k;
    }
  }
}

function npGait(e: number, t: number, n: number, r: number, i: number[], a: number[]): boolean {
  const o = ((e % 1) + 1) % 1;
  const s = 0.48;
  const c = t * 0.124;
  if (o <= s) {
    const ee = o / s;
    const tt = yLerp(n, -n, ee);
    let rr = 0, l = 0;
    if (ee < 0.22) {
      const k = 1 - ee / 0.22;
      rr = -0.32 * k;
      l = 0.022 * k;
    } else if (ee > 0.72) {
      const k = (ee - 0.72) / 0.28;
      rr = 0.46 * k;
      l = 0.028 * k;
    }
    setV(i, c, l, tt);
    setV(a, rr, 0, 0);
    return true;
  }
  const ee = (o - s) / 0.52;
  const tt = ee - Math.sin(ee * Math.PI * 2) / (Math.PI * 2);
  const l = yLerp(-n, n, tt);
  const u = Math.sin(Math.PI * ee);
  const d = r * u * u;
  const f = yLerp(0.42, -0.28, vfSmooth(0.15, 0.9, ee));
  setV(i, c, d, l);
  setV(a, f, 0, 0);
  return false;
}

export class PoseParams {
  move: PoseMove = PoseMove.sprint;
  time = 0;
  gaitPhase = 0;
  speedMps = 24;
  curvature = 0;
  steerRate = 0;
  futureYawDelta = 0;
  verticalVel = 0;
  dropInProgress = 1;
  timeSinceLand = 99;
  slideProgress = 0.5;
  stumbleProgress = 0.35;
  wallSide = 1;
  railSide = 1;
  railSlope = 0;
  voltageKv = 5;
  flipPhase = 0;
  overchargeRatio: number | null = null;
  flipStyle = 'none';
}

export class NodePose {
  readonly pos: number[];
  readonly quat = [0, 0, 0, 1];
  constructor(pos: number[]) {
    this.pos = pos.slice();
  }
}

export class PegmanPoseResult {
  readonly pelvisRoot = new NodePose([0, 0.54, 0]);
  readonly torsoGlassShell = new NodePose([0, 0.04, 0]);
  readonly collarElectrode = new NodePose([0, 0.488, 0]);
  readonly chestV = new NodePose([0, 0.32, 0]);
  readonly headHelmet = new NodePose([0, 0.766, 0]);
  readonly thighL = new NodePose([0.123, 0, 0]);
  readonly shinL = new NodePose([0, -0.29, 0]);
  readonly bootL = new NodePose([0, -0.26, 0]);
  readonly thighR = new NodePose([-0.123, 0, 0]);
  readonly shinR = new NodePose([0, -0.29, 0]);
  readonly bootR = new NodePose([0, -0.26, 0]);
  readonly upperArmL = new NodePose([0.232, 0.376, 0]);
  readonly forearmL = new NodePose([0.068, -0.25, 0]);
  readonly handL = new NodePose([0.065, -0.244, 0]);
  readonly upperArmR = new NodePose([-0.232, 0.376, 0]);
  readonly forearmR = new NodePose([-0.068, -0.25, 0]);
  readonly handR = new NodePose([-0.065, -0.244, 0]);

  readonly v2Nodes: Record<string, NodePose>;

  move: PoseMove = PoseMove.sprint;
  readonly pelvisPos = [0, 0.54, 0];
  readonly pelvisEuler = [0, 0, 0];
  readonly torsoEuler = [0, 0, 0];
  readonly headEuler = [0, 0, 0];
  readonly collarLocalPos = [0, PegmanRigSpec.collarLocal[1], 0];
  readonly headLocalPos = [0, PegmanRigSpec.headLocal[1], 0];
  collarGapM = 0;
  helmetGapM = 0;
  torsoHeightM = 0.54;
  bankRad = 0;
  squashM = 0;
  filamentPulse = 1;
  readonly bootEulerL = [0, 0, 0];
  readonly bootEulerR = [0, 0, 0];
  readonly soleTargetL = [0.123, 0, 0];
  readonly soleTargetR = [-0.123, 0, 0];
  readonly soleActualL = [0.123, 0, 0];
  readonly soleActualR = [-0.123, 0, 0];
  readonly handTargetL = [0.34, 0.66, 0.14];
  readonly handTargetR = [-0.34, 0.66, -0.14];
  readonly sparksAnchorLocal = [0, 0.02, 0];
  sparksActive = false;
  readonly legL = new IkChain();
  readonly legR = new IkChain();
  readonly armL = new IkChain();
  readonly armR = new IkChain();
  flipPhase = 0;
  flipStyle = 'none';
  readonly flipEuler = [0, 0, 0];
  readonly rootFlipQuat = [0, 0, 0, 1];
  readonly rootFlipPivotLocal = [0, PegmanRigSpec.flipPivotLocalY, 0];
  forwardLeanRad = 0;
  railSlope = 0;
  auraIntensity = 0.2;
  mapsDangleWeight = 0;
  stumbleWeight = 0;
  dancePumpL = 0;
  dancePumpR = 0;
  ikSoleErrorL = 0;
  ikSoleErrorR = 0;
  ikSoleErrorM = 0;
  maxReachRatio = 0;
  stanceFootL = false;
  stanceFootR = false;

  constructor() {
    this.v2Nodes = {
      Pelvis: this.pelvisRoot,
      Torso: this.torsoGlassShell,
      CollarRim: this.collarElectrode,
      ChestV: this.chestV,
      Head: this.headHelmet,
      ThighL: this.thighL,
      ShinL: this.shinL,
      FootL: this.bootL,
      ThighR: this.thighR,
      ShinR: this.shinR,
      FootR: this.bootR,
      ArmL: this.upperArmL,
      ForearmL: this.forearmL,
      HandL: this.handL,
      ArmR: this.upperArmR,
      ForearmR: this.forearmR,
      HandR: this.handR,
    };
  }
}

export class PegmanPoseSolver {
  readonly result = new PegmanPoseResult();

  private readonly pP = [0, 0, 0, 1];
  private readonly fP = [0, 0, 0, 1];
  private readonly iP = [0, 0, 0, 1];
  private readonly lP = [0, 0, 0, 1];
  private readonly rP = [0, 0, 0, 1];
  private readonly zP = [0, 0, 0, 1];
  private readonly bP = [0, 0, 0, 1];
  private readonly vP = [0, 0, 0, 1];
  private readonly hP = [0, 0, 0, 1];
  private readonly uP = [0, 0, 0, 1];
  private readonly wP = [0, 0, 0, 1];
  private readonly gP = [0, 0, 0, 1];
  private readonly kP = [0, 0, 0, 1];
  private readonly qP = [0, 0, 0, 1];
  private readonly jp = [0, 0, 0];
  private readonly yP = [0, 0, 0];
  private readonly xP = [0, 0, 0];
  private readonly zp = [0, 0, 0];
  private readonly qp = [0, 0, 0];
  private readonly $p = [0, 0, 0];
  private readonly em = [0, 0, 0];
  private readonly tm = [0, 0, 0];
  private readonly nm = [0, 0, 0];
  private readonly rm = [0, 0, 0];
  private readonly im = [0, 0, 0];
  private readonly am = [0, 0, 0];
  private readonly om = [0, 0, 0];
  private readonly sm = [0, 0, 0];
  private readonly cm = [0, 0, 0];
  private readonly lm = [0, 0, 0, 1];
  private readonly um = [0, 0, 0, 1];
  private readonly dm = [0, 0, 0];
  private readonly fm = [0, 0, 0];

  solve(n: PoseParams): PegmanPoseResult {
    const t = this.result;
    const r = n.move;
    const i = bf(n.time, 0);
    const a = bf(n.gaitPhase, 0);
    const o = n.speedMps;
    const s = Number.isFinite(o)
      ? jClamp(o, 0, 120)
      : o === Infinity
        ? 120
        : o === -Infinity
          ? 0
          : 24;
    const c = jClamp(
      bf(n.curvature, n.curvature === Infinity ? 0.5 : n.curvature === -Infinity ? -0.5 : 0),
      -0.5,
      0.5,
    );
    const l = jClamp(bf(n.steerRate, 0), -1, 1);
    const u = jClamp(bf(n.futureYawDelta, 0), -0.85, 0.85);
    const d = jClamp(bf(n.verticalVel, 0), -120, 120);
    const f = jClamp(bf(n.dropInProgress, 1), 0, 1);
    const p = bf(n.timeSinceLand, 99);
    const m = jClamp(bf(n.slideProgress, 0.5), 0, 1);
    const h = bf(n.wallSide, 1) >= 0 ? 1 : -1;
    const g = bf(n.railSide, 1) >= 0 ? 1 : -1;
    const vKv = jClamp(bf(n.voltageKv, 5), 0, 15);
    const v = jClamp(bf(n.flipPhase, 0), 0, 1);
    const y = n.flipStyle;
    const b = jClamp(bf(n.railSlope, 0), -0.6, 0.6);
    const x = jClamp(bf(n.stumbleProgress, 0.35), 0, 1);
    const sRatio = jClamp((s - 30) / 14, 0, 1);
    const cOver = jClamp(bf(n.overchargeRatio, sRatio), 0, 1);

    t.move = r;
    t.railSlope = r === PoseMove.railGrind ? b : 0;
    t.sparksActive = false;
    t.mapsDangleWeight = 0;
    t.stumbleWeight = 0;
    t.dancePumpL = 0;
    t.dancePumpR = 0;
    t.flipPhase = v;
    t.flipStyle = v > 0.001 && v < 0.999 ? y : 'none';

    let w = jClamp(hfBank(s, c, 0.42) + l * 0.22, -0.44, 0.44);
    const tSq = ufSquash(p, 0.064, 6.5, 22);
    t.squashM = tSq;
    let eX = 0, dY = 0.54, oZ = 0, k = 0.24, aY = 0, jZ = w;
    let mT = 0.08, nT = 0, eeT = 0;
    let te = -0.18, ne = jClamp(u * 0.72 - l * 0.24, -0.58, 0.58), re = -w * 0.35;
    let ie = false, ae = false;
    let oe = 0, se = 0;
    setV(this.tm, 0.14, 0.22, 1);
    setV(this.nm, -0.14, 0.22, 1);
    setV(this.sm, 0.78, -0.32, -0.54);
    setV(this.cm, -0.78, -0.32, -0.54);
    setV(this.am, 0.48, 0.04, 0.1);
    setV(this.om, -0.48, 0.04, 0.1);

    const ce = v > 0.001 && v < 0.999 && y !== 'none';
    if (ce) {
      const e = v * v * (3 - 2 * v);
      const fx = e * Math.PI * 2;
      const rr = Math.sin(v * Math.PI);
      const fy = y === 'corkscrew' ? e * Math.PI * 2 * h : 0;
      const fz = y === 'corkscrew' ? rr * h * 0.42 : 0;
      setV(t.flipEuler, fx, fy, fz);
      ipEuler(t.rootFlipQuat, fx, fy, fz);
    } else {
      setV(t.flipEuler, 0, 0, 0);
      qIdentity(t.rootFlipQuat);
    }

    const le = a / (Math.PI * 2);
    const ue = le + 0.5;
    const pS = Math.sin(a);
    const de = Math.cos(2 * a);

    switch (r) {
      case PoseMove.skyDrop:
      case PoseMove.dropIn:
        if (f < 0.26) {
          const e = f / 0.26, nn = Math.sin(i * 9.6), rr = Math.sin(i * 4.8);
          t.mapsDangleWeight = 1 - vfSmooth(0.65, 1, e);
          dY = 0.575 + 0.014 * Math.cos(i * 6);
          k = 0.06 + 0.14 * e;
          aY = 0.14 * rr;
          jZ = 0.12 * rr;
          mT = 0.04 + 0.06 * e;
          nT = -0.1 * rr;
          eeT = -0.06 * rr;
          te = -0.22 - 0.12 * e;
          ne = 0.18 * Math.cos(i * 3.4);
          re = -0.1 * rr;
          setV(t.soleTargetL, 0.132, 0.07 + 0.045 * Math.max(0, nn), 0.11 * nn);
          setV(t.soleTargetR, -0.132, 0.07 + 0.045 * Math.max(0, -nn), -0.11 * nn);
          setV(t.bootEulerL, 0.3 + 0.12 * nn, 0.05, 0);
          setV(t.bootEulerR, 0.3 - 0.12 * nn, -0.05, 0);
          setV(this.am, 0.61, 0.44 + 0.04 * rr, 0.08 - 0.04 * nn);
          setV(this.om, -0.61, 0.44 - 0.04 * rr, 0.08 + 0.04 * nn);
          setV(this.sm, 0.72, -0.58, -0.38);
          setV(this.cm, -0.72, -0.58, -0.38);
        } else if (f < 0.87) {
          const e = (f - 0.26) / 0.61;
          const nn = vfSmooth(0, 0.25, e), rr = vfSmooth(0.78, 1, e);
          const aa = Math.sin(i * 24), oo = Math.sin(i * 5.2);
          t.mapsDangleWeight = 0;
          dY = 0.575 + 0.02 * Math.sin(e * Math.PI);
          k = yLerp(yLerp(0.22, 0.76, nn), 0.34, rr);
          aY = 0.08 * oo;
          jZ = l * 0.28 + 0.07 * Math.cos(i * 4.4);
          mT = yLerp(0.14 * nn, 0.16, rr);
          nT = -0.06 * oo;
          te = yLerp(-0.56 * nn, -0.26, rr);
          ne = jClamp(u * 0.55 - l * 0.22, -0.45, 0.45);
          re = -jZ * 0.4;
          setV(t.soleTargetL, 0.155, yLerp(0.16 + 0.025 * aa, 0.13, rr), yLerp(-0.19, 0.12, rr));
          setV(t.soleTargetR, -0.155, yLerp(0.14 - 0.025 * aa, 0.1, rr), yLerp(-0.15, -0.11, rr));
          setV(t.bootEulerL, yLerp(0.46, 0.14, rr), 0.08, 0);
          setV(t.bootEulerR, yLerp(0.4, 0.22, rr), -0.08, 0);
          setV(this.am, 0.635, yLerp(0.4, 0.22, rr) + 0.022 * aa, yLerp(-0.08, 0.14, rr));
          setV(this.om, -0.635, yLerp(0.4, 0.22, rr) - 0.022 * aa, yLerp(-0.08, -0.1, rr));
          setV(this.sm, 0.76, -0.42, -0.5);
          setV(this.cm, -0.76, -0.42, -0.5);
        } else if (f < 0.945) {
          const e = (f - 0.87) / 0.075;
          const nn = ufSquash(e * 0.24, 0.075, 6.5, 22);
          t.squashM = nn;
          dY = 0.455 - Math.max(0, nn) * 0.36 + e * 0.042;
          k = 0.34 * (1 - e * 0.25);
          aY = 0.1 * (1 - e);
          jZ = 0;
          mT = 0.18 * (1 - e * 0.25);
          nT = -0.08 * (1 - e);
          te = -0.32 + e * 0.14;
          ne = u * 0.5;
          re = 0;
          setV(t.soleTargetL, 0.145, 0, 0.125);
          setV(t.soleTargetR, -0.145, 0, -0.115);
          setV(t.bootEulerL, 0, 0.08, 0);
          setV(t.bootEulerR, 0.2, -0.08, 0);
          ie = true;
          ae = true;
          setV(this.am, 0.5, 0.08, 0.22);
          setV(this.om, -0.52, 0.1, -0.18);
          setV(this.sm, 0.78, -0.25, -0.58);
          setV(this.cm, -0.78, -0.2, -0.58);
          t.sparksActive = true;
          setV(t.sparksAnchorLocal, 0, 0.02, 0.05);
        } else {
          const e = (f - 0.945) / 0.055;
          const nn = vfSmooth(0, 1, e);
          dY = yLerp(0.49, 0.525, nn);
          k = yLerp(0.3, 0.24, nn);
          aY = yLerp(0.08, 0.14 * pS, nn);
          jZ = w * nn;
          mT = yLerp(0.14, 0.08, nn);
          nT = -0.75 * aY;
          te = yLerp(-0.22, -0.18, nn);
          ie = npGait(le, 1, 0.165 * (0.65 + 0.35 * nn), 0.16, t.soleTargetL, t.bootEulerL);
          ae = npGait(ue, -1, 0.165 * (0.65 + 0.35 * nn), 0.16, t.soleTargetR, t.bootEulerR);
          setV(this.am, 0.49, 0.06 - 0.04 * pS, -0.18 * pS + 0.09);
          setV(this.om, -0.49, 0.06 + 0.04 * pS, 0.18 * pS + 0.09);
          t.sparksActive = e < 0.65;
          setV(t.sparksAnchorLocal, 0, 0.02, -0.06);
        }
        break;
      case PoseMove.sprint: {
        const e = jClamp((s - 24) / 20, 0, 1);
        const nn = yLerp(PegmanRigSpec.sprintLeanMinRad, PegmanRigSpec.sprintLeanMaxRad, e);
        const rr = jClamp(0.164 + 0.022 * e, 0.145, 0.186);
        const ii = jClamp(0.155 + 0.038 * e, 0.14, 0.195);
        dY = 0.525 - 0.018 * e + 0.02 * de - tSq * 0.46;
        k = nn * 0.72 + tSq * 0.75;
        mT = nn * 0.28 + 0.026 * Math.sin(a * 2) + tSq * 0.42;
        aY = (0.15 + 0.028 * e) * pS;
        nT = -0.75 * aY;
        eeT = -0.055 * pS;
        jZ = w;
        te = -(k + mT) * 0.68 - tSq * 0.35;
        ne = jClamp(u * 0.85 - l * 0.24 - (aY + nT) * 0.4, -0.62, 0.62);
        re = -w * 0.45;
        ie = npGait(le, 1, rr, ii, t.soleTargetL, t.bootEulerL);
        ae = npGait(ue, -1, rr, ii, t.soleTargetR, t.bootEulerR);
        const oo = 0.19 + 0.035 * e;
        setV(this.am, 0.49, 0.06 - 0.045 * pS, -oo * pS + 0.08);
        setV(this.om, -0.49, 0.06 + 0.045 * pS, oo * pS + 0.08);
        setV(this.sm, 0.78, -0.3, -0.55);
        setV(this.cm, -0.78, -0.3, -0.55);
        t.sparksActive = s >= 30 && (ie || ae);
        setV(t.sparksAnchorLocal, ie ? 0.123 : -0.123, 0.02, -0.13);
        break;
      }
      case PoseMove.vault: {
        const e = jClamp(d / 12, -1, 1);
        const nn = ce ? 0.85 + 0.15 * Math.sin(v * Math.PI) : 1 - Math.abs(e) * 0.45;
        dY = 0.56 + 0.024 * nn;
        k = ce ? 0.34 : jClamp(-e * 0.24 + 0.2, -0.2, 0.42);
        aY = 0.14 * l;
        jZ = ce ? 0 : w * 0.75;
        mT = 0.18 * nn;
        nT = -0.1 * l;
        te = -0.18 - k * 0.4;
        ne = jClamp(u * 0.8, -0.6, 0.6);
        if (ce) {
          setV(t.soleTargetL, 0.132, 0.16 + 0.05 * nn, 0.13);
          setV(t.soleTargetR, -0.132, 0.13 + 0.05 * nn, -0.06);
          setV(t.bootEulerL, 0.4, 0, 0);
          setV(t.bootEulerR, 0.46, 0, 0);
          setV(this.am, 0.61, 0.22, 0.14);
          setV(this.om, -0.61, 0.22, 0.14);
          setV(this.sm, 0.9, -0.32, -0.3);
          setV(this.cm, -0.9, -0.32, -0.3);
          t.sparksActive = true;
          setV(t.sparksAnchorLocal, 0, dY, -0.12);
        } else {
          setV(t.soleTargetL, 0.132, 0.12 + 0.09 * nn, 0.16);
          setV(t.soleTargetR, -0.132, 0.08 + 0.07 * nn, -0.15);
          setV(t.bootEulerL, 0.24, 0, 0);
          setV(t.bootEulerR, 0.44, 0, 0);
          setV(this.am, 0.64, 0.3 + 0.05 * e, 0.14);
          setV(this.om, -0.64, 0.28 + 0.04 * e, -0.1);
          setV(this.sm, 0.9, -0.36, -0.26);
          setV(this.cm, -0.9, -0.36, -0.26);
        }
        break;
      }
      case PoseMove.slide: {
        const e = vfSmooth(0, 0.08, m) * (1 - vfSmooth(0.92, 1, m));
        dY = yLerp(0.465, PegmanRigSpec.slideTorsoHeightM, e);
        oZ = 0.04 * e;
        k = yLerp(-0.36, -0.96, e);
        aY = 0.28 * e;
        jZ = -0.18 * e + w * 0.25;
        mT = -0.06 * e;
        nT = -0.14 * e;
        te = 0.72 * e;
        ne = jClamp(u * 0.65 - 0.1 * e, -0.55, 0.55);
        re = 0.1 * e;
        setV(t.soleTargetL, 0.128, 0.032, 0.24);
        setV(t.soleTargetR, -0.148, 0.025, -0.08);
        setV(t.bootEulerL, -0.44 * e, 0.14 * e, 0);
        setV(t.bootEulerR, 0.36 * e, -0.24 * e, -0.2 * e);
        ie = true;
        ae = true;
        setV(this.am, 0.56, 0.24, 0.2);
        setV(this.om, -0.55, 0.08, -0.12);
        setV(this.sm, 0.78, -0.35, -0.52);
        setV(this.cm, -0.78, -0.24, -0.58);
        t.sparksActive = e > 0.25;
        setV(t.sparksAnchorLocal, -0.12, 0.02, -0.06);
        break;
      }
      case PoseMove.railGrind: {
        const e = jClamp((s - 28) / 16, 0, 1);
        const nn = Math.sin(i * 7.8) * 0.04 + jClamp(c * 16, -0.18, 0.18);
        const rr = Math.sin(i * 42) * 0.004;
        dY = 0.488 - 0.02 * e + rr - Math.abs(nn) * 0.035;
        eX = nn * 0.11;
        k = 0.14 + 0.05 * e + jClamp(b * 0.28, -0.08, 0.12);
        aY = g * 0.58;
        jZ = jClamp(w * 0.65 - nn * 0.42, -0.34, 0.34);
        mT = 0.11 + 0.04 * e;
        nT = -g * 0.14;
        eeT = nn * 0.3;
        te = -0.16;
        ne = jClamp(-g * 0.44 + u * 0.68, -0.72, 0.72);
        re = -jZ * 0.55;
        const aa = g > 0 ? 0.168 : -0.168;
        const oo = g > 0 ? -0.168 : 0.168;
        const ll = Math.tan(b);
        setV(t.soleTargetL, 0, aa * ll, aa);
        setV(t.soleTargetR, 0, oo * ll, oo);
        oe = g * 1.18;
        se = g * 1.05;
        setV(t.bootEulerL, -b * Math.cos(oe), oe, -b * Math.sin(oe));
        setV(t.bootEulerR, -b * Math.cos(se), se, -b * Math.sin(se));
        ie = true;
        ae = true;
        setV(this.tm, g * 0.55, 0.25, 0.8);
        setV(this.nm, g * 0.55, 0.25, 0.72);
        const dd = Math.sin(i * 6.2) * 0.042;
        setV(this.am, 0.64, 0.32 + dd, 0.11);
        setV(this.om, -0.645, 0.29 - dd, 0.08);
        setV(this.sm, 0.78, -0.45, -0.32);
        setV(this.cm, -0.78, -0.45, -0.32);
        t.sparksActive = true;
        setV(t.sparksAnchorLocal, 0, -0.14 * ll + 0.01, -0.14);
        break;
      }
      case PoseMove.wallRun: {
        const e = -h * PegmanRigSpec.wallRunBankRad;
        w = e;
        const nn = 0.162, rr = 0.155;
        const ii = a * 1.32;
        const oo = Math.sin(ii);
        const ss = ii / (Math.PI * 2);
        const cc = ss + 0.5;
        dY = 0.518 + 0.018 * Math.cos(2 * ii);
        k = 0.25;
        aY = 0.15 * oo - h * 0.08;
        jZ = e;
        mT = 0.1;
        nT = -0.72 * aY;
        eeT = h * 0.1;
        te = -0.19;
        ne = jClamp(u * 0.78 - h * 0.12, -0.58, 0.58);
        re = -e * 0.58;
        ie = npGait(ss, 1, nn, rr, t.soleTargetL, t.bootEulerL);
        ae = npGait(cc, -1, nn, rr, t.soleTargetR, t.bootEulerR);
        t.bootEulerL[2] = e * 0.85;
        t.bootEulerR[2] = e * 0.85;
        t.soleTargetL[0] -= h * 0.062;
        t.soleTargetR[0] -= h * 0.062;
        setV(this.tm, h * 0.38 + 0.12, 0.25, 1);
        setV(this.nm, h * 0.38 - 0.12, 0.25, 1);
        setV(this.am, 0.51, 0.09 - 0.04 * oo, -0.17 * oo + 0.11);
        setV(this.om, -0.51, 0.09 + 0.04 * oo, 0.17 * oo + 0.11);
        setV(this.sm, 0.78, -0.28, -0.56);
        setV(this.cm, -0.78, -0.28, -0.56);
        t.sparksActive = true;
        setV(t.sparksAnchorLocal, -h * 0.22, 0.08, 0);
        break;
      }
      case PoseMove.stumble: {
        const e = Math.sin(Math.min(1, x * 1.45) * Math.PI);
        const nn = vfSmooth(0.45, 1, x);
        const rr = Math.sin(x * Math.PI * 3) * (1 - nn);
        t.stumbleWeight = e;
        dY = yLerp(0.478 - 0.022 * e, 0.522, nn);
        k = yLerp(-0.24 * e + 0.04, 0.22, nn);
        aY = 0.28 * rr;
        jZ = -0.18 * rr + w * nn;
        mT = yLerp(-0.14 * e, 0.08, nn);
        nT = -0.14 * rr;
        eeT = 0.12 * rr;
        te = 0.16 * e - 0.14 * nn;
        ne = jClamp(-0.22 * rr + u * 0.5 * nn, -0.5, 0.5);
        re = 0.16 * rr;
        ie = npGait(le, 1, 0.135, 0.13, t.soleTargetL, t.bootEulerL);
        ae = npGait(ue, -1, 0.135, 0.13, t.soleTargetR, t.bootEulerR);
        setV(this.am, yLerp(0.63, 0.52, nn), yLerp(0.36, 0.08, nn) + 0.05 * rr, yLerp(0.14, 0.08, nn));
        setV(this.om, -yLerp(0.63, 0.52, nn), yLerp(0.3, 0.08, nn) - 0.05 * rr, yLerp(-0.12, 0.08, nn));
        setV(this.sm, 0.8, -0.36, -0.46);
        setV(this.cm, -0.8, -0.36, -0.46);
        t.sparksActive = x < 0.45;
        setV(t.sparksAnchorLocal, 0, 0.45, 0.14);
        break;
      }
      case PoseMove.pinBeacon: {
        const e = Math.sin(i * 9);
        if (ce) {
          dY = 0.56;
          k = 0.3;
          aY = 0.08 * e;
          jZ = 0;
          mT = 0.16;
          nT = -0.06 * e;
          te = -0.16;
          ne = 0;
          re = 0;
          setV(t.soleTargetL, 0.132, 0.16, 0.13);
          setV(t.soleTargetR, -0.132, 0.13, -0.07);
          setV(t.bootEulerL, 0.36, 0.06, 0);
          setV(t.bootEulerR, 0.42, -0.06, 0);
          setV(this.am, 0.54, 0.2, 0.2);
          setV(this.om, -0.54, 0.2, 0.2);
          setV(this.sm, 0.78, -0.32, -0.54);
          setV(this.cm, -0.78, -0.32, -0.54);
        } else {
          dY = 0.57 + 0.02 * e;
          k = -0.12;
          aY = 0.14 * Math.sin(i * 3);
          jZ = w * 0.35;
          mT = -0.12;
          nT = -0.1 * Math.sin(i * 3);
          te = -0.1;
          ne = jClamp(u * 0.5, -0.45, 0.45);
          re = 0;
          setV(t.soleTargetL, 0.14, 0.12, 0.15);
          setV(t.soleTargetR, -0.14, 0.08, -0.14);
          setV(t.bootEulerL, 0.2, 0.1, 0);
          setV(t.bootEulerR, 0.34, -0.1, 0);
          setV(this.am, 0.6, 0.5 + 0.04 * e, 0.14);
          setV(this.om, -0.6, 0.5 - 0.04 * e, 0.14);
          setV(this.sm, 0.74, -0.55, -0.38);
          setV(this.cm, -0.74, -0.55, -0.38);
        }
        t.sparksActive = true;
        setV(t.sparksAnchorLocal, 0, 0.92, 0.08);
        break;
      }
      case PoseMove.finaleOrbit: {
        const e = i * 5.4, nn = i * 2.7;
        const rr = Math.abs(Math.sin(e));
        const aa = Math.sin(nn);
        const oo = 0.5 + 0.5 * Math.sin(e);
        const ss = 0.5 + 0.5 * Math.sin(e - 0.52);
        t.dancePumpL = oo;
        t.dancePumpR = ss;
        eX = 0.036 * aa;
        dY = 0.478 + 0.056 * rr;
        k = 0.04 - 0.05 * rr;
        aY = 0.16 * aa;
        jZ = -0.075 * aa;
        mT = -0.05 - 0.05 * rr;
        nT = -0.09 * aa;
        eeT = 0.05 * aa;
        te = -0.05 - 0.11 * Math.sin(e);
        ne = 0.18 * aa;
        re = 0.1 * aa;
        setV(t.soleTargetL, 0.136, 0, 0.042);
        setV(t.soleTargetR, -0.136, 0, -0.042);
        setV(t.bootEulerL, 0, 0.12, 0);
        setV(t.bootEulerR, 0, -0.12, 0);
        ie = true;
        ae = true;
        const cc = Math.sin(oo * Math.PI), ll = Math.sin(ss * Math.PI);
        setV(this.am, yLerp(0.58, 0.44, oo) + 0.065 * cc, yLerp(0.24, 0.72, oo), yLerp(0.18, 0.12, oo) + 0.04 * cc);
        setV(this.om, -(yLerp(0.58, 0.44, ss) + 0.065 * ll), yLerp(0.24, 0.72, ss), yLerp(0.18, 0.12, ss) + 0.04 * ll);
        setV(this.sm, 0.74, -0.52, -0.42);
        setV(this.cm, -0.74, -0.52, -0.42);
        t.sparksActive = rr > 0.82;
        setV(t.sparksAnchorLocal, 0, 0.04, 0);
        break;
      }
    }

    t.bankRad = w;
    t.forwardLeanRad = k + mT;
    t.torsoHeightM = r === PoseMove.slide ? PegmanRigSpec.slideTorsoHeightM : dY;
    t.filamentPulse =
      r === PoseMove.finaleOrbit
        ? 0.92 + 0.12 * Math.sin(i * 4.4)
        : jClamp(0.35 + (vKv / 15) * 0.85 + cOver * 0.35 + 0.08 * Math.sin(i * 14), 0.25, 1.65);
    t.auraIntensity =
      r === PoseMove.finaleOrbit
        ? 1.25 + 0.18 * Math.sin(i * 4.4)
        : jClamp(0.08 + (vKv / 15) * 1.15 + cOver * 0.55 + (ce ? 0.25 : 0), 0.08, 1.8);
    t.stanceFootL = ie;
    t.stanceFootR = ae;
    setV(t.pelvisPos, eX, dY, oZ);
    setV(t.pelvisEuler, k, aY, jZ);
    setV(t.torsoEuler, mT, nT, eeT);
    setV(t.headEuler, te, ne, re);
    ipEuler(this.pP, k, aY, jZ);
    ipEuler(this.fP, mT, nT, eeT);
    epMul(this.iP, this.pP, this.fP);
    npNorm(this.iP, this.iP);
    ipEuler(this.lP, te, ne, re);
    t.collarGapM = 0;
    t.helmetGapM = 0;
    rpRotV(dP, this.pP, PegmanRigSpec.hipOffsetL);
    addV(this.jp, t.pelvisPos, dP);
    rpRotV(dP, this.pP, PegmanRigSpec.hipOffsetR);
    addV(this.yP, t.pelvisPos, dP);
    rpRotV(dP, this.pP, PegmanRigSpec.torsoLocal);
    addV(this.xP, t.pelvisPos, dP);
    rpRotV(dP, this.iP, PegmanRigSpec.shoulderOffsetL);
    addV(this.zp, this.xP, dP);
    rpRotV(dP, this.iP, PegmanRigSpec.shoulderOffsetR);
    addV(this.qp, this.xP, dP);
    if (r === PoseMove.railGrind && Math.abs(b) > 1e-6) {
      ipEuler(this.lm, -b, 0, 0);
      ipEuler(this.um, 0, oe, 0);
      epMul(this.rP, this.lm, this.um);
      npNorm(this.rP, this.rP);
      ipEuler(this.um, 0, se, 0);
      epMul(this.zP, this.lm, this.um);
      npNorm(this.zP, this.zP);
    } else {
      ipEuler(this.rP, t.bootEulerL[0], t.bootEulerL[1], t.bootEulerL[2]);
      ipEuler(this.zP, t.bootEulerR[0], t.bootEulerR[1], t.bootEulerR[2]);
    }
    rpRotV(this.dm, this.rP, oP);
    rpRotV(this.fm, this.zP, oP);
    subV(this.$p, t.soleTargetL, this.dm);
    subV(this.em, t.soleTargetR, this.fm);
    const fe = PegmanRigSpec.legReach * PegmanRigSpec.legMaxReachRatio;
    let pe = distV(this.jp, this.$p);
    let me = distV(this.yP, this.em);
    if (pe > fe || me > fe) {
      const e = Math.max(pe - fe, me - fe);
      if (ie || ae) {
        const drop = Math.min(0.18, e * 1.18 + 0.006);
        t.pelvisPos[1] -= drop;
        this.jp[1] -= drop;
        this.yP[1] -= drop;
        this.xP[1] -= drop;
        this.zp[1] -= drop;
        this.qp[1] -= drop;
        if (r !== PoseMove.slide) t.torsoHeightM = t.pelvisPos[1];
      }
      pe = distV(this.jp, this.$p);
      me = distV(this.yP, this.em);
      if (pe > fe) {
        pmClamp(this.$p, this.jp, PegmanRigSpec.legL1, PegmanRigSpec.legL2, PegmanRigSpec.legMaxReachRatio - 0.002);
        addV(t.soleTargetL, this.$p, this.dm);
      }
      if (me > fe) {
        pmClamp(this.em, this.yP, PegmanRigSpec.legL1, PegmanRigSpec.legL2, PegmanRigSpec.legMaxReachRatio - 0.002);
        addV(t.soleTargetR, this.em, this.fm);
      }
    }
    rpRotV(dP, this.iP, this.am);
    addV(t.handTargetL, this.xP, dP);
    rpRotV(dP, this.iP, this.om);
    addV(t.handTargetR, this.xP, dP);
    rpRotV(this.rm, this.iP, this.sm);
    rpRotV(this.im, this.iP, this.cm);
    pmClamp(t.handTargetL, this.zp, PegmanRigSpec.armL1, PegmanRigSpec.armL2, PegmanRigSpec.armMaxReachRatio);
    pmClamp(t.handTargetR, this.qp, PegmanRigSpec.armL1, PegmanRigSpec.armL2, PegmanRigSpec.armMaxReachRatio);
    kpSolve(this.jp, this.$p, PegmanRigSpec.legL1, PegmanRigSpec.legL2, this.tm, t.legL, PegmanRigSpec.legMaxReachRatio);
    kpSolve(this.yP, this.em, PegmanRigSpec.legL1, PegmanRigSpec.legL2, this.nm, t.legR, PegmanRigSpec.legMaxReachRatio);
    kpSolve(this.zp, t.handTargetL, PegmanRigSpec.armL1, PegmanRigSpec.armL2, this.rm, t.armL, PegmanRigSpec.armMaxReachRatio);
    kpSolve(this.qp, t.handTargetR, PegmanRigSpec.armL1, PegmanRigSpec.armL2, this.im, t.armR, PegmanRigSpec.armMaxReachRatio);
    addV(t.soleActualL, t.legL.end, this.dm);
    addV(t.soleActualR, t.legR.end, this.fm);
    t.ikSoleErrorL = distV(t.soleActualL, t.soleTargetL);
    t.ikSoleErrorR = distV(t.soleActualR, t.soleTargetR);
    t.ikSoleErrorM = Math.max(t.ikSoleErrorL, t.ikSoleErrorR);
    t.maxReachRatio = Math.max(t.legL.reachRatio, t.legR.reachRatio, t.armL.reachRatio, t.armR.reachRatio);

    copyV(t.pelvisRoot.pos, t.pelvisPos);
    copyQ(t.pelvisRoot.quat, this.pP);
    copyQ(t.torsoGlassShell.quat, this.fP);
    qIdentity(t.collarElectrode.quat);
    copyQ(t.headHelmet.quat, this.lP);
    apBone(this.bP, t.legL.upperDir, t.legL.bendAxis, -1);
    apBone(this.vP, t.legL.lowerDir, t.legL.bendAxis, -1);
    apBone(this.hP, t.legR.upperDir, t.legR.bendAxis, -1);
    apBone(this.uP, t.legR.lowerDir, t.legR.bendAxis, -1);
    tpConj(eP, this.pP);
    epMul(t.thighL.quat, eP, this.bP);
    npNorm(t.thighL.quat, t.thighL.quat);
    epMul(t.thighR.quat, eP, this.hP);
    npNorm(t.thighR.quat, t.thighR.quat);
    tpConj(eP, this.bP);
    epMul(t.shinL.quat, eP, this.vP);
    npNorm(t.shinL.quat, t.shinL.quat);
    tpConj(eP, this.vP);
    epMul(t.bootL.quat, eP, this.rP);
    npNorm(t.bootL.quat, t.bootL.quat);
    tpConj(eP, this.hP);
    epMul(t.shinR.quat, eP, this.uP);
    npNorm(t.shinR.quat, t.shinR.quat);
    tpConj(eP, this.uP);
    epMul(t.bootR.quat, eP, this.zP);
    npNorm(t.bootR.quat, t.bootR.quat);
    apBone(this.wP, t.armL.upperDir, t.armL.bendAxis, 1, sp);
    apBone(this.gP, t.armL.lowerDir, t.armL.bendAxis, 1, lp);
    apBone(this.kP, t.armR.upperDir, t.armR.bendAxis, 1, cp);
    apBone(this.qP, t.armR.lowerDir, t.armR.bendAxis, 1, up);
    tpConj(eP, this.iP);
    epMul(t.upperArmL.quat, eP, this.wP);
    npNorm(t.upperArmL.quat, t.upperArmL.quat);
    epMul(t.upperArmR.quat, eP, this.kP);
    npNorm(t.upperArmR.quat, t.upperArmR.quat);
    tpConj(eP, this.wP);
    epMul(t.forearmL.quat, eP, this.gP);
    npNorm(t.forearmL.quat, t.forearmL.quat);
    qIdentity(t.handL.quat);
    tpConj(eP, this.kP);
    epMul(t.forearmR.quat, eP, this.qP);
    npNorm(t.forearmR.quat, t.forearmR.quat);
    qIdentity(t.handR.quat);
    return t;
  }
}

function copyQ(e: number[], t: readonly number[]): void {
  e[0] = t[0];
  e[1] = t[1];
  e[2] = t[2];
  e[3] = t[3];
}
