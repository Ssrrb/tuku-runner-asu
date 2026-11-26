import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export interface MeshNodeEntry {
  node: THREE.Mesh;
  rel: THREE.Matrix4;
}

export class GlbLibrary {
  googleTower!: THREE.Object3D;
  arch!: THREE.Object3D;
  props!: THREE.Object3D;
  fleet!: THREE.Object3D;

  static async load(onProgress?: (label: string) => void): Promise<GlbLibrary> {
    const lib = new GlbLibrary();
    const loader = new GLTFLoader();
    const one = (name: string, label: string): Promise<THREE.Object3D> =>
      new Promise((resolve, reject) => {
        loader.load(
          `/assets/models/${name}.glb`,
          (gltf) => {
            onProgress?.(label);
            resolve(gltf.scene);
          },
          undefined,
          reject,
        );
      });

    const optionalOne = async (name: string, label: string): Promise<THREE.Object3D> => {
      try {
        return await one(name, label);
      } catch {
        onProgress?.(label);
        return new THREE.Group();
      }
    };

    const [tower, props, arch, fleet] = await Promise.all([
      optionalOne('google_shibuya_tower', 'Preparando hitos de Asunción...'),
      one('shibuya_props', 'Cargando señalización y portales...'),
      one('shibuya_arch', 'Cargando carteles y fachadas de Asunción...'),
      one('tokyo_fleet', 'Cargando tránsito de Asunción...'),
    ]);
    lib.googleTower = tower;
    lib.props = props;
    lib.arch = arch;
    lib.fleet = fleet;
    return lib;
  }

  static template(scene: THREE.Object3D, name: string): THREE.Object3D | null {
    const n = scene.getObjectByName(name);
    if (!n) return null;
    const c = n.clone(true);
    c.position.set(0, 0, 0);
    c.quaternion.identity();
    c.scale.set(1, 1, 1);
    c.updateMatrix();
    c.updateMatrixWorld(true);
    return c;
  }

  static meshNodes(root: THREE.Object3D): MeshNodeEntry[] {
    const out: MeshNodeEntry[] = [];
    root.updateMatrixWorld(true);
    const invRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        const rel = new THREE.Matrix4().multiplyMatrices(invRoot, mesh.matrixWorld);
        out.push({ node: mesh, rel });
      }
    });
    return out;
  }

  static slot(
    x: number,
    y: number,
    z: number,
    yaw: number,
    scale?: THREE.Vector3,
  ): THREE.Matrix4 {
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    return new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      q,
      scale ?? new THREE.Vector3(1, 1, 1),
    );
  }

  static instance(
    template: THREE.Object3D,
    slots: THREE.Matrix4[],
    opts?: {
      name?: string;
      filter?: (meshNodeName: string) => boolean;
      materialFor?: (meshNodeName: string, original: THREE.Material) => THREE.Material;
    },
  ): THREE.Group {
    const group = new THREE.Group();
    const name = opts?.name ?? '';
    group.name = `Inst_${name}`;
    if (slots.length === 0) return group;

    const m = new THREE.Matrix4();
    for (const { node, rel } of GlbLibrary.meshNodes(template)) {
      if (opts?.filter && !opts.filter(node.name)) continue;
      const origMats = Array.isArray(node.material) ? node.material : [node.material];
      const mat = opts?.materialFor ? opts.materialFor(node.name, origMats[0]) : origMats[0];
      const im = new THREE.InstancedMesh(node.geometry, mat, slots.length);
      im.name = `${name}_${node.name}`;
      im.frustumCulled = slots.length > 8;
      for (let i = 0; i < slots.length; i++) {
        m.multiplyMatrices(slots[i], rel);
        im.setMatrixAt(i, m);
      }
      im.instanceMatrix.needsUpdate = true;
      im.computeBoundingSphere();
      group.add(im);
    }
    return group;
  }

  static forEachMaterial(
    root: THREE.Object3D,
    fn: (meshNodeName: string, mesh: THREE.Mesh, mat: THREE.Material, setMat: (m: THREE.Material) => void) => void,
  ): void {
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        if (Array.isArray(mesh.material)) {
          const arr = [...mesh.material];
          arr.forEach((m, idx) =>
            fn(mesh.name, mesh, m, (next) => {
              arr[idx] = next;
              mesh.material = arr;
            }),
          );
        } else if (mesh.material) {
          fn(mesh.name, mesh, mesh.material, (next) => {
            mesh.material = next;
          });
        }
      }
    });
  }

  static clonePbr(m: THREE.Material): THREE.MeshStandardMaterial {
    if (m instanceof THREE.MeshStandardMaterial) {
      return m.clone();
    }
    return new THREE.MeshStandardMaterial({ color: 0xffffff });
  }
}
