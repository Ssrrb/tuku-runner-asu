import * as THREE from 'three';
import { PegmanPoseResult, PoseMove, PoseParams } from './pegmanPose';
import { WorldTextures } from './worldTextures';

export class TukuBall {
  static readonly radius = 0.5;

  readonly root = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly roll = new THREE.Group();
  private readonly mesh: THREE.Mesh;
  private readonly mat: THREE.MeshStandardMaterial;
  private readonly geo: THREE.SphereGeometry;

  readonly light: THREE.PointLight;
  private rollAngle = 0;
  private shieldActive = false;
  private turboActive = false;

  constructor(private readonly albedo: THREE.Texture) {
    this.root.name = 'TukuWorldRoot';
    this.body.name = 'TukuBody';
    this.roll.name = 'TukuRoll';

    this.geo = new THREE.SphereGeometry(TukuBall.radius, 32, 24);
    this.mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: albedo,
      emissive: new THREE.Color('#2F7CC1'),
      emissiveIntensity: 0.22,
      roughness: 0.46,
      metalness: 0.1,
    });
    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.name = 'TukuMesh';
    this.roll.add(this.mesh);
    this.body.add(this.roll);
    this.root.add(this.body);

    this.light = new THREE.PointLight('#FFE680', 0.35, 10.5, 2);
    this.light.name = 'TukuPointLight';
    this.light.position.set(0, 0.22, -0.32);
    this.root.add(this.light);
  }

  static loadAlbedo(): Promise<THREE.Texture> {
    return WorldTextures.loadAsset('/assets/textures/tuku_albedo.png', true);
  }

  attach(parent: THREE.Object3D): void {
    parent.add(this.root);
  }

  setShieldActive(active: boolean): void {
    this.shieldActive = active;
  }

  setTurboActive(active: boolean): void {
    this.turboActive = active;
  }

  placeRoot(x: number, y: number, z: number, yaw: number): void {
    this.root.position.set(x, y, z);
    this.root.rotation.y = yaw;
  }

  update(dt: number, p: PoseParams, r: PegmanPoseResult): void {
    const airborne = Math.abs(p.verticalVel) > 0.5;
    const spin = p.move === PoseMove.skyDrop ? 4.0 : p.speedMps / TukuBall.radius;
    this.rollAngle = (this.rollAngle + spin * dt) % (2 * Math.PI);

    let sy = 1;
    let lift = 0;
    switch (p.move) {
      case PoseMove.slide:
        sy = 0.62;
        break;
      case PoseMove.stumble:
        sy = 1 + 0.18 * Math.sin(p.stumbleProgress * Math.PI * 4) * (1 - p.stumbleProgress);
        break;
      case PoseMove.finaleOrbit: {
        const b = Math.abs(Math.sin(p.time * 7));
        lift = 0.45 * b;
        sy = b < 0.2 ? 0.78 + b : 1.0;
        break;
      }
      default:
        if (airborne) {
          sy = 1 + Math.max(0, Math.min(0.18, Math.abs(p.verticalVel) * 0.015));
        } else if (p.timeSinceLand < 0.22) {
          sy = 1 - 0.28 * (1 - p.timeSinceLand / 0.22);
        }
        break;
    }

    const sx = 1 / Math.sqrt(sy);
    const q = r.rootFlipQuat;
    this.body.position.set(0, TukuBall.radius * sy + lift, 0);
    this.body.quaternion.set(q[0], q[1], q[2], q[3]);
    this.body.scale.set(sx, sy, sx);
    this.roll.rotation.x = this.rollAngle;

    const oc = p.overchargeRatio ?? 0;
    if (this.turboActive) {
      this.mat.emissive.set('#10B981');
      this.mat.emissiveIntensity = 0.58;
      this.light.color.set('#34D399');
    } else if (this.shieldActive) {
      this.mat.emissive.set('#38BDF8');
      this.mat.emissiveIntensity = 0.42 + 0.12 * Math.sin(p.time * 5.0);
      this.light.color.set('#38BDF8');
    } else {
      this.mat.emissive.set('#2F7CC1');
      this.mat.emissiveIntensity = 0.2 + oc * 0.25;
      this.light.color.set('#FFE680');
    }
  }

  dispose(): void {
    this.geo.dispose();
    this.mat.dispose();
    this.albedo.dispose();
  }
}
