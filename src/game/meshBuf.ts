import * as THREE from 'three';
import earcut from 'earcut';

const _ab = new THREE.Vector3();
const _ac = new THREE.Vector3();
const _cross = new THREE.Vector3();
const _axis = new THREE.Vector3();
const _up = new THREE.Vector3();
const _ref = new THREE.Vector3();
const _ex = new THREE.Vector3();
const _ez = new THREE.Vector3();
const _d0 = new THREE.Vector3();
const _d1 = new THREE.Vector3();
const _n0 = new THREE.Vector3();
const _n1 = new THREE.Vector3();
const _p0 = new THREE.Vector3();
const _p1 = new THREE.Vector3();
const _p2 = new THREE.Vector3();
const _p3 = new THREE.Vector3();
const _down = new THREE.Vector3();

/**
 * Small CPU-side triangle accumulator used to merge procedural pieces
 * into crisp, static Three.js BufferGeometries.
 */
export class MeshBuf {
  private readonly p: number[] = [];
  private readonly n: number[] = [];
  private readonly uv: number[] = [];
  private readonly c: number[] = [];
  private readonly idx: number[] = [];
  useColors = false;

  get vertexCount(): number {
    return (this.p.length / 3) | 0;
  }

  get isEmpty(): boolean {
    return this.idx.length === 0;
  }

  vertex(
    p: THREE.Vector3,
    n: THREE.Vector3,
    u: number,
    v: number,
    color?: readonly [number, number, number, number?],
  ): number {
    this.p.push(p.x, p.y, p.z);
    this.n.push(n.x, n.y, n.z);
    this.uv.push(u, v);
    if (color) {
      this.c.push(color[0], color[1], color[2], color[3] ?? 1);
    } else {
      this.c.push(1, 1, 1, 1);
    }
    return this.vertexCount - 1;
  }

  tri(a: number, b: number, c: number): void {
    this.idx.push(a, b, c);
  }

  /**
   * Adds a quad a-b-c-d; chooses CCW triangle winding so the face normal aligns with `n`.
   */
  quad(
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    d: THREE.Vector3,
    n: THREE.Vector3,
    opts?: {
      u0?: number;
      v0?: number;
      u1?: number;
      v1?: number;
      color?: readonly [number, number, number, number?];
    },
  ): void {
    const u0 = opts?.u0 ?? 0;
    const v0 = opts?.v0 ?? 0;
    const u1 = opts?.u1 ?? 1;
    const v1 = opts?.v1 ?? 1;
    const ia = this.vertex(a, n, u0, v0, opts?.color);
    const ib = this.vertex(b, n, u1, v0, opts?.color);
    const ic = this.vertex(c, n, u1, v1, opts?.color);
    const id = this.vertex(d, n, u0, v1, opts?.color);
    _ab.subVectors(b, a);
    _ac.subVectors(c, a);
    _cross.crossVectors(_ab, _ac);
    if (_cross.dot(n) >= 0) {
      this.tri(ia, ib, ic);
      this.tri(ia, ic, id);
    } else {
      this.tri(ia, ic, ib);
      this.tri(ia, id, ic);
    }
  }

  /**
   * Capped frustum from `a` (bottom) to `b` (top) with outward Three.js CCW winding.
   */
  cylinder(a: THREE.Vector3, b: THREE.Vector3, rTop: number, rBottom: number, seg = 8): void {
    _axis.subVectors(b, a);
    const len = _axis.length();
    if (len < 1e-5) return;
    _up.copy(_axis).divideScalar(len);
    if (Math.abs(_up.y) < 0.9) _ref.set(0, 1, 0);
    else _ref.set(1, 0, 0);
    _ex.crossVectors(_ref, _up).normalize();
    _ez.crossVectors(_up, _ex).normalize();
    const slope = (rBottom - rTop) / len;
    _down.copy(_up).negate();

    for (let i = 0; i < seg; i++) {
      const t0 = (i / seg) * Math.PI * 2;
      const t1 = ((i + 1) / seg) * Math.PI * 2;
      _d0.copy(_ex).multiplyScalar(Math.cos(t0)).addScaledVector(_ez, Math.sin(t0));
      _d1.copy(_ex).multiplyScalar(Math.cos(t1)).addScaledVector(_ez, Math.sin(t1));
      _n0.copy(_d0).addScaledVector(_up, slope).normalize();
      _n1.copy(_d1).addScaledVector(_up, slope).normalize();

      _p0.copy(a).addScaledVector(_d0, rBottom);
      _p1.copy(a).addScaledVector(_d1, rBottom);
      _p2.copy(b).addScaledVector(_d1, rTop);
      _p3.copy(b).addScaledVector(_d0, rTop);

      const i0 = this.vertex(_p0, _n0, i / seg, 1);
      const i1 = this.vertex(_p1, _n1, (i + 1) / seg, 1);
      const i2 = this.vertex(_p2, _n1, (i + 1) / seg, 0);
      const i3 = this.vertex(_p3, _n0, i / seg, 0);
      this.tri(i0, i1, i2);
      this.tri(i0, i2, i3);

      // Top cap
      const c0 = this.vertex(b, _up, 0.5, 0.5);
      const c1 = this.vertex(_p3, _up, 0.5, 0.5);
      const c2 = this.vertex(_p2, _up, 0.5, 0.5);
      this.tri(c0, c1, c2);

      // Bottom cap
      const c3 = this.vertex(a, _down, 0.5, 0.5);
      const c4 = this.vertex(_p0, _down, 0.5, 0.5);
      const c5 = this.vertex(_p1, _down, 0.5, 0.5);
      this.tri(c3, c5, c4);
    }
  }

  /** Axis-aligned-in-local-space box rotated by `yaw` around +Y. */
  box(
    center: THREE.Vector3,
    size: THREE.Vector3,
    yaw: number,
    opts?: { color?: readonly [number, number, number, number?]; uScale?: number; vScale?: number },
  ): void {
    const hx = size.x * 0.5;
    const hy = size.y * 0.5;
    const hz = size.z * 0.5;
    const cy = Math.cos(yaw);
    const sy = Math.sin(yaw);
    const u1 = opts?.uScale ?? 1;
    const v1 = opts?.vScale ?? 1;

    const tr = (x: number, y: number, z: number) =>
      new THREE.Vector3(
        center.x + x * cy + z * sy,
        center.y + y,
        center.z - x * sy + z * cy,
      );
    const rn = (x: number, y: number, z: number) =>
      new THREE.Vector3(x * cy + z * sy, y, -x * sy + z * cy);

    const p: THREE.Vector3[] = [];
    for (const z of [-hz, hz]) {
      for (const y of [-hy, hy]) {
        for (const x of [-hx, hx]) {
          p.push(tr(x, y, z));
        }
      }
    }
    const face = (a: number, b: number, c: number, d: number, n: THREE.Vector3) =>
      this.quad(p[a], p[b], p[c], p[d], n, { color: opts?.color, u1, v1 });
    face(0, 1, 3, 2, rn(0, 0, -1));
    face(4, 5, 7, 6, rn(0, 0, 1));
    face(0, 4, 6, 2, rn(-1, 0, 0));
    face(1, 5, 7, 3, rn(1, 0, 0));
    face(2, 3, 7, 6, rn(0, 1, 0));
    face(0, 1, 5, 4, rn(0, -1, 0));
  }

  build(): THREE.BufferGeometry {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    if (this.useColors) {
      geo.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 4));
    }
    geo.setIndex(this.idx);
    geo.computeBoundingSphere();
    return geo;
  }
}

export function triangulatePolygon(xz: number[]): number[] {
  if (xz.length < 6) return [];
  return earcut(xz, undefined, 2);
}
