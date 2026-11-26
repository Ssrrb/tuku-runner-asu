import * as THREE from 'three';
import { RouteWaypoint } from './levelData';

export class RouteSample {
  s = 0;
  x = 0;
  y = 0;
  z = 0;
  tx = 1;
  tz = 0;
  rx = 0;
  rz = 1;
  halfWidth = 6.8;
  yaw = 0;
  pitch = 0;
  ty = 0;
  kappa = 0;
  surface = 'street';
}

/**
 * Arc-length parameterised route polyline built from 8 m-spaced waypoints
 * in native Three.js right-handed coordinates (+X east, +Y up, +Z south).
 */
export class RouteSpline {
  readonly waypoints: RouteWaypoint[];
  readonly length: number;

  constructor(wps: RouteWaypoint[]) {
    this.waypoints = wps;
    this.length = wps.length > 0 ? wps[wps.length - 1].s : 0;
  }

  sample(s: number, out?: RouteSample): RouteSample {
    const o = out ?? new RouteSample();
    const w = this.waypoints;
    const sc = Math.max(0, Math.min(this.length, s));
    let lo = 0;
    let hi = w.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (w[mid].s <= sc) {
        lo = mid;
      } else {
        hi = mid;
      }
    }
    const a = w[lo];
    const b = w[hi];
    const span = Math.max(1e-6, b.s - a.s);
    const t = Math.max(0, Math.min(1, (sc - a.s) / span));
    o.s = sc;
    o.x = a.x + (b.x - a.x) * t;
    o.y = a.y + (b.y - a.y) * t;
    o.z = a.z + (b.z - a.z) * t;
    let tx = a.tx + (b.tx - a.tx) * t;
    let tz = a.tz + (b.tz - a.tz) * t;
    const l = Math.hypot(tx, tz);
    if (l > 1e-6) {
      tx /= l;
      tz /= l;
    }
    o.tx = tx;
    o.tz = tz;
    o.rx = -tz;
    o.rz = tx;
    o.halfWidth = (a.width + (b.width - a.width) * t) * 0.5;
    o.yaw = Math.atan2(tx, tz);
    o.ty = (b.y - a.y) / span;
    o.pitch = Math.atan(o.ty);
    o.surface = t < 0.5 ? a.surface : b.surface;
    const j = hi < w.length - 1 ? hi + 1 : hi;
    const ya = Math.atan2(w[lo].tx, w[lo].tz);
    const yb = Math.atan2(w[j].tx, w[j].tz);
    let dy = yb - ya;
    while (dy > Math.PI) dy -= 2 * Math.PI;
    while (dy < -Math.PI) dy += 2 * Math.PI;
    o.kappa = dy / Math.max(1e-3, w[j].s - w[lo].s);
    return o;
  }
}

/** A polyline in 3D parameterised by 0..1. */
export class Polyline3 {
  readonly points: THREE.Vector3[];
  private readonly cum: number[];

  constructor(points: THREE.Vector3[]) {
    this.points = points;
    this.cum = [0];
    for (let i = 1; i < points.length; i++) {
      this.cum.push(this.cum[this.cum.length - 1] + points[i].distanceTo(points[i - 1]));
    }
  }

  get length(): number {
    return this.cum[this.cum.length - 1];
  }

  at(u: number, tangentOut?: THREE.Vector3, out?: THREE.Vector3): THREE.Vector3 {
    const res = out ?? new THREE.Vector3();
    const uc = Math.max(0, Math.min(1, u));
    const d = uc * this.length;
    let i = 1;
    while (i < this.cum.length - 1 && this.cum[i] < d) {
      i++;
    }
    const seg = Math.max(1e-6, this.cum[i] - this.cum[i - 1]);
    const t = Math.max(0, Math.min(1, (d - this.cum[i - 1]) / seg));
    const a = this.points[i - 1];
    const b = this.points[i];
    if (tangentOut) {
      tangentOut.subVectors(b, a).normalize();
    }
    res.lerpVectors(a, b, t);
    return res;
  }
}
