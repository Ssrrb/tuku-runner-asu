import * as THREE from 'three';
import { ShibuyaLevel } from './levelData';
import { mulberry32 } from './osmCity';

export type CollectibleKind = 'chipa' | 'terere' | 'escudo';

export interface CollectibleSpec {
  id: string;
  kind: CollectibleKind;
  s: number;
  lateral: number;
  x: number;
  y: number;
  z: number;
}

export interface LomadaSpec {
  id: string;
  s: number;
  lateral: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  width: number;
}

export interface BacheSpec {
  id: string;
  s: number;
  lateral: number;
  x: number;
  y: number;
  z: number;
  radius: number;
}

interface SailboatAnim {
  group: THREE.Group;
  baseX: number;
  baseZ: number;
  phase: number;
  amp: number;
}

export class AsuncionWorldProps {
  readonly root = new THREE.Group();
  private readonly disposables: Array<{ dispose: () => void }> = [];

  private chipaMesh: THREE.InstancedMesh | null = null;
  private terereBodyMesh: THREE.InstancedMesh | null = null;
  private terereStrawMesh: THREE.InstancedMesh | null = null;
  private escudoMesh: THREE.InstancedMesh | null = null;

  private chipaIndices: number[] = [];
  private terereIndices: number[] = [];
  private escudoIndices: number[] = [];
  private collectibleSpecs: CollectibleSpec[] = [];

  private readonly boats: SailboatAnim[] = [];
  private readonly _dummy = new THREE.Object3D();
  private readonly _mat = new THREE.Matrix4();

  constructor(
    private readonly level: ShibuyaLevel,
    private readonly insideBuilding: (x: number, z: number, pad: number) => boolean,
  ) {
    this.root.name = 'AsuncionPropsAndCollectibles';
  }

  build(): void {
    this.buildTajyAndPalms();
    this.buildRouteStreetDetails();
    this.buildAndePolesAndCables();
    this.buildLomadas();
    this.buildBaches();
    this.buildCollectibles();
    this.buildBahiaSailboats();
  }

  private buildTajyAndPalms(): void {
    const wps = this.level.waypoints;
    const rnd = mulberry32(20260514);

    const tajyPinkSlots: THREE.Matrix4[] = [];
    const tajyGoldSlots: THREE.Matrix4[] = [];
    const palmSlots: THREE.Matrix4[] = [];

    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const pos = new THREE.Vector3();
    const scl = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);

    for (let i = 3; i < wps.length - 6; i += 3) {
      const wp = wps[i];
      if (wp.y > 0.45) continue;
      const nxt = wps[Math.min(wps.length - 1, i + 1)];
      const dx = nxt.x - wp.x;
      const dz = nxt.z - wp.z;
      const len = Math.hypot(dx, dz) || 1;
      const rx = -dz / len;
      const rz = dx / len;

      const isPlazaUruguaya = wp.s >= 420 && wp.s <= 780;
      const isAvEspana = wp.s >= 1480 && wp.s <= 3450;
      for (const side of [-1, 1]) {
        if (rnd() < 0.22) continue;
        const lat = side * (11.2 + rnd() * 1.4);
        const px = wp.x + rx * lat;
        const pz = wp.z + rz * lat;
        if (this.insideBuilding(px, pz, 2.2)) continue;

        pos.set(px, 0.18, pz);
        q.setFromAxisAngle(up, rnd() * Math.PI * 2);
        const s = 0.85 + rnd() * 0.42;
        scl.set(s, s * (0.9 + rnd() * 0.28), s);
        m.compose(pos, q, scl);

        if ((isPlazaUruguaya && side === -1) || (isAvEspana && rnd() < 0.28)) {
          palmSlots.push(m.clone());
        } else if (rnd() < 0.68) {
          tajyPinkSlots.push(m.clone());
        } else {
          tajyGoldSlots.push(m.clone());
        }
      }
    }

    // Shared trunk + canopies for Tajy (Lapacho)
    const addTajyBatch = (slots: THREE.Matrix4[], blossomHex: string, emissiveHex: string, label: string) => {
      if (slots.length === 0) return;
      const trunkGeo = new THREE.CylinderGeometry(0.18, 0.34, 3.6, 7);
      trunkGeo.translate(0, 1.8, 0);
      const trunkMat = new THREE.MeshStandardMaterial({ color: '#3E2C23', roughness: 0.9 });

      const crownGeo = new THREE.IcosahedronGeometry(2.35, 1);
      crownGeo.scale(1.18, 0.78, 1.18);
      crownGeo.translate(0, 4.4, 0);
      const crownMat = new THREE.MeshStandardMaterial({
        color: blossomHex,
        emissive: emissiveHex,
        emissiveIntensity: 0.24,
        roughness: 0.68,
      });

      const imTrunk = new THREE.InstancedMesh(trunkGeo, trunkMat, slots.length);
      const imCrown = new THREE.InstancedMesh(crownGeo, crownMat, slots.length);
      imTrunk.name = `${label}_Trunks`;
      imCrown.name = `${label}_Blossoms`;

      for (let i = 0; i < slots.length; i++) {
        imTrunk.setMatrixAt(i, slots[i]);
        imCrown.setMatrixAt(i, slots[i]);
      }
      imTrunk.instanceMatrix.needsUpdate = true;
      imCrown.instanceMatrix.needsUpdate = true;
      imTrunk.computeBoundingSphere();
      imCrown.computeBoundingSphere();
      this.root.add(imTrunk, imCrown);
      this.disposables.push(trunkGeo, trunkMat, crownGeo, crownMat);
    };

    addTajyBatch(tajyPinkSlots, '#F472B6', '#831843', 'TajyRosado');
    addTajyBatch(tajyGoldSlots, '#FACC15', '#713F12', 'TajyAmarillo');

    // Plaza Uruguaya & Av. España Royal Palms (Mbokaja)
    if (palmSlots.length > 0) {
      const trunkGeo = new THREE.CylinderGeometry(0.14, 0.26, 7.6, 7);
      trunkGeo.translate(0, 3.8, 0);
      const trunkMat = new THREE.MeshStandardMaterial({ color: '#5C4B3E', roughness: 0.86 });

      const frondGeo = new THREE.ConeGeometry(2.9, 1.65, 7, 1, true);
      frondGeo.rotateX(Math.PI);
      frondGeo.translate(0, 7.45, 0);
      const frondMat = new THREE.MeshStandardMaterial({
        color: '#15803D',
        emissive: '#052E16',
        emissiveIntensity: 0.28,
        roughness: 0.72,
        side: THREE.DoubleSide,
      });

      const imTrunk = new THREE.InstancedMesh(trunkGeo, trunkMat, palmSlots.length);
      const imFrond = new THREE.InstancedMesh(frondGeo, frondMat, palmSlots.length);
      imTrunk.name = 'AsuncionPalms_Trunks';
      imFrond.name = 'AsuncionPalms_Fronds';

      for (let i = 0; i < palmSlots.length; i++) {
        imTrunk.setMatrixAt(i, palmSlots[i]);
        imFrond.setMatrixAt(i, palmSlots[i]);
      }
      imTrunk.instanceMatrix.needsUpdate = true;
      imFrond.instanceMatrix.needsUpdate = true;
      imTrunk.computeBoundingSphere();
      imFrond.computeBoundingSphere();
      this.root.add(imTrunk, imFrond);
      this.disposables.push(trunkGeo, trunkMat, frondGeo, frondMat);
    }
  }

  private buildRouteStreetDetails(): void {
    const wps = this.level.waypoints;
    if (wps.length < 10) return;

    const shelterSlots: THREE.Matrix4[] = [];
    const kioskSlots: THREE.Matrix4[] = [];
    const planterSlots: THREE.Matrix4[] = [];
    const up = new THREE.Vector3(0, 1, 0);
    const q = new THREE.Quaternion();
    const pos = new THREE.Vector3();
    const scl = new THREE.Vector3(1, 1, 1);

    for (let i = 6; i < wps.length - 12; i += 10) {
      const wp = wps[i];
      if (wp.y > 0.35 || wp.s < 140) continue;
      const rx = -wp.tz;
      const rz = wp.tx;
      const roadYaw = Math.atan2(wp.tx, wp.tz);

      // Bus shelter (Parada de Colectivo) every ~280m along 25 de Mayo, Av. Perú, and Av. España
      if (i % 20 === 6) {
        const side = i % 40 === 6 ? 1 : -1;
        const sx = wp.x + rx * side * 10.1;
        const sz = wp.z + rz * side * 10.1;
        if (!this.insideBuilding(sx, sz, 1.8)) {
          pos.set(sx, 0.18, sz);
          q.setFromAxisAngle(up, roadYaw + (side > 0 ? Math.PI : 0));
          shelterSlots.push(new THREE.Matrix4().compose(pos, q, scl));
        }
      }

      // Sidewalk Chipa/Tereré kiosks along Centro, Plaza Uruguaya, and Av. España
      if (i % 30 === 16) {
        const side = i % 60 === 16 ? -1 : 1;
        const kx = wp.x + rx * side * 10.5;
        const kz = wp.z + rz * side * 10.5;
        if (!this.insideBuilding(kx, kz, 1.6)) {
          pos.set(kx, 0.18, kz);
          q.setFromAxisAngle(up, roadYaw + (side > 0 ? Math.PI : 0));
          kioskSlots.push(new THREE.Matrix4().compose(pos, q, scl));
        }
      }

      // Av. España green sidewalk flowerbeds/planters
      if (wp.s >= 1450 && wp.s <= 3450 && i % 10 === 6) {
        for (const side of [-1, 1]) {
          const px = wp.x + rx * side * 9.5;
          const pz = wp.z + rz * side * 9.5;
          if (!this.insideBuilding(px, pz, 1.2)) {
            pos.set(px, 0.18, pz);
            q.setFromAxisAngle(up, roadYaw);
            planterSlots.push(new THREE.Matrix4().compose(pos, q, scl));
          }
        }
      }
    }

    if (shelterSlots.length > 0) {
      const roofGeo = new THREE.BoxGeometry(1.7, 0.16, 4.4);
      roofGeo.translate(0, 2.75, 0);
      const postGeo = new THREE.BoxGeometry(0.14, 2.7, 3.8);
      postGeo.translate(-0.65, 1.35, 0);
      const panelGeo = new THREE.BoxGeometry(0.18, 1.8, 0.9);
      panelGeo.translate(-0.52, 1.35, 1.65);

      const frameMat = new THREE.MeshStandardMaterial({ color: '#1E293B', metalness: 0.65, roughness: 0.38 });
      const panelMat = new THREE.MeshStandardMaterial({
        color: '#E0F2FE',
        emissive: '#38BDF8',
        emissiveIntensity: 1.15,
        roughness: 0.2,
      });

      const imRoof = new THREE.InstancedMesh(roofGeo, frameMat, shelterSlots.length);
      const imBack = new THREE.InstancedMesh(postGeo, frameMat, shelterSlots.length);
      const imPanel = new THREE.InstancedMesh(panelGeo, panelMat, shelterSlots.length);
      imRoof.name = 'ParadasColectivo_Roofs';
      imBack.name = 'ParadasColectivo_Frames';
      imPanel.name = 'ParadasColectivo_Maps';
      for (let i = 0; i < shelterSlots.length; i++) {
        imRoof.setMatrixAt(i, shelterSlots[i]);
        imBack.setMatrixAt(i, shelterSlots[i]);
        imPanel.setMatrixAt(i, shelterSlots[i]);
      }
      imRoof.instanceMatrix.needsUpdate = true;
      imBack.instanceMatrix.needsUpdate = true;
      imPanel.instanceMatrix.needsUpdate = true;
      imRoof.computeBoundingSphere();
      imBack.computeBoundingSphere();
      imPanel.computeBoundingSphere();
      this.root.add(imRoof, imBack, imPanel);
      this.disposables.push(roofGeo, postGeo, panelGeo, frameMat, panelMat);
    }

    if (kioskSlots.length > 0) {
      const baseGeo = new THREE.BoxGeometry(1.5, 1.15, 2.2);
      baseGeo.translate(0, 0.58, 0);
      const awningGeo = new THREE.BoxGeometry(1.9, 0.24, 2.6);
      awningGeo.translate(0, 2.35, 0);

      const baseMat = new THREE.MeshStandardMaterial({ color: '#FFF7ED', roughness: 0.72 });
      const awningMat = new THREE.MeshStandardMaterial({
        color: '#EA580C',
        emissive: '#C2410C',
        emissiveIntensity: 0.55,
        roughness: 0.45,
      });

      const imBase = new THREE.InstancedMesh(baseGeo, baseMat, kioskSlots.length);
      const imAwning = new THREE.InstancedMesh(awningGeo, awningMat, kioskSlots.length);
      imBase.name = 'ChipaKioskos_Bodies';
      imAwning.name = 'ChipaKioskos_Awnings';
      for (let i = 0; i < kioskSlots.length; i++) {
        imBase.setMatrixAt(i, kioskSlots[i]);
        imAwning.setMatrixAt(i, kioskSlots[i]);
      }
      imBase.instanceMatrix.needsUpdate = true;
      imAwning.instanceMatrix.needsUpdate = true;
      imBase.computeBoundingSphere();
      imAwning.computeBoundingSphere();
      this.root.add(imBase, imAwning);
      this.disposables.push(baseGeo, awningGeo, baseMat, awningMat);
    }

    if (planterSlots.length > 0) {
      const curbGeo = new THREE.BoxGeometry(0.9, 0.36, 3.4);
      curbGeo.translate(0, 0.18, 0);
      const shrubGeo = new THREE.BoxGeometry(0.68, 0.45, 3.0);
      shrubGeo.translate(0, 0.48, 0);
      const curbMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.8 });
      const shrubMat = new THREE.MeshStandardMaterial({
        color: '#15803D',
        emissive: '#052E16',
        emissiveIntensity: 0.22,
        roughness: 0.78,
      });

      const imCurb = new THREE.InstancedMesh(curbGeo, curbMat, planterSlots.length);
      const imShrub = new THREE.InstancedMesh(shrubGeo, shrubMat, planterSlots.length);
      imCurb.name = 'AvEspanaPlanters_Curbs';
      imShrub.name = 'AvEspanaPlanters_Shrubs';
      for (let i = 0; i < planterSlots.length; i++) {
        imCurb.setMatrixAt(i, planterSlots[i]);
        imShrub.setMatrixAt(i, planterSlots[i]);
      }
      imCurb.instanceMatrix.needsUpdate = true;
      imShrub.instanceMatrix.needsUpdate = true;
      imCurb.computeBoundingSphere();
      imShrub.computeBoundingSphere();
      this.root.add(imCurb, imShrub);
      this.disposables.push(curbGeo, shrubGeo, curbMat, shrubMat);
    }
  }

  private buildAndePolesAndCables(): void {
    const wps = this.level.waypoints;
    const poleSlots: THREE.Matrix4[] = [];
    const cablePts: Array<[THREE.Vector3, THREE.Vector3]> = [];
    const up = new THREE.Vector3(0, 1, 0);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const pos = new THREE.Vector3();
    const scl = new THREE.Vector3(1, 1, 1);

    let prevPole: THREE.Vector3 | null = null;
    for (let i = 4; i < wps.length - 8; i += 8) {
      const wp = wps[i];
      if (wp.y > 0.35) {
        prevPole = null;
        continue;
      }
      const side = 1;
      const rx = -wp.tz;
      const rz = wp.tx;
      const px = wp.x + rx * side * 10.6;
      const pz = wp.z + rz * side * 10.6;
      if (this.insideBuilding(px, pz, 1.2)) {
        prevPole = null;
        continue;
      }
      const yaw = Math.atan2(wp.tx, wp.tz);
      pos.set(px, 0.18, pz);
      q.setFromAxisAngle(up, yaw);
      m.compose(pos, q, scl);
      poleSlots.push(m.clone());

      const top = new THREE.Vector3(px, 7.6, pz);
      if (prevPole && prevPole.distanceTo(top) < 85) {
        cablePts.push([prevPole, top]);
      }
      prevPole = top;
    }

    if (poleSlots.length > 0) {
      const poleGeo = new THREE.CylinderGeometry(0.11, 0.16, 7.9, 6);
      poleGeo.translate(0, 3.95, 0);
      const armGeo = new THREE.BoxGeometry(1.75, 0.11, 0.11);
      armGeo.translate(0, 7.55, 0);
      const poleMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.78, metalness: 0.25 });

      const imPole = new THREE.InstancedMesh(poleGeo, poleMat, poleSlots.length);
      const imArm = new THREE.InstancedMesh(armGeo, poleMat, poleSlots.length);
      imPole.name = 'AndeUtilityPoles';
      imArm.name = 'AndeCrossArms';
      for (let i = 0; i < poleSlots.length; i++) {
        imPole.setMatrixAt(i, poleSlots[i]);
        imArm.setMatrixAt(i, poleSlots[i]);
      }
      imPole.instanceMatrix.needsUpdate = true;
      imArm.instanceMatrix.needsUpdate = true;
      imPole.computeBoundingSphere();
      imArm.computeBoundingSphere();
      this.root.add(imPole, imArm);
      this.disposables.push(poleGeo, armGeo, poleMat);
    }

    // Sagging ANDE catenary cable lines
    if (cablePts.length > 0) {
      const positions: number[] = [];
      const segs = 6;
      for (const [a, b] of cablePts) {
        for (const offsetY of [0, -0.38]) {
          for (let k = 0; k < segs; k++) {
            const u0 = k / segs;
            const u1 = (k + 1) / segs;
            const sag0 = Math.sin(u0 * Math.PI) * 0.85;
            const sag1 = Math.sin(u1 * Math.PI) * 0.85;
            positions.push(
              a.x + (b.x - a.x) * u0,
              a.y + offsetY - sag0,
              a.z + (b.z - a.z) * u0,
              a.x + (b.x - a.x) * u1,
              a.y + offsetY - sag1,
              a.z + (b.z - a.z) * u1,
            );
          }
        }
      }
      const lineGeo = new THREE.BufferGeometry();
      lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      const lineMat = new THREE.LineBasicMaterial({ color: '#1E293B', transparent: true, opacity: 0.72 });
      const lines = new THREE.LineSegments(lineGeo, lineMat);
      lines.name = 'AndeCatenaryCables';
      this.root.add(lines);
      this.disposables.push(lineGeo, lineMat);
    }
  }

  private buildLomadas(): void {
    const lomadas = (this.level.route.lomadas ?? []) as LomadaSpec[];
    if (lomadas.length === 0) return;

    const geo = new THREE.CylinderGeometry(0.95, 1.35, 3.2, 8, 1, false, 0, Math.PI);
    geo.rotateZ(Math.PI / 2);
    geo.scale(1, 0.34, 1.15);

    const stripeCanvas = document.createElement('canvas');
    stripeCanvas.width = 256;
    stripeCanvas.height = 64;
    const sctx = stripeCanvas.getContext('2d')!;
    for (let i = 0; i < 8; i++) {
      sctx.fillStyle = i % 2 === 0 ? '#FACC15' : '#111827';
      sctx.fillRect(i * 32, 0, 32, 64);
    }
    const tex = new THREE.CanvasTexture(stripeCanvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;

    const mat = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      map: tex,
      emissive: '#F59E0B',
      emissiveMap: tex,
      emissiveIntensity: 0.42,
      roughness: 0.48,
    });

    const im = new THREE.InstancedMesh(geo, mat, lomadas.length);
    im.name = 'AsuncionLomadas';
    const dummy = new THREE.Object3D();
    for (let i = 0; i < lomadas.length; i++) {
      const l = lomadas[i];
      dummy.position.set(l.x, l.y + 0.02, l.z);
      dummy.rotation.set(0, l.yaw, 0);
      dummy.scale.set(l.width / 3.2, 1, 1);
      dummy.updateMatrix();
      im.setMatrixAt(i, dummy.matrix);
    }
    im.instanceMatrix.needsUpdate = true;
    im.computeBoundingSphere();
    this.root.add(im);
    this.disposables.push(geo, tex, mat);
  }

  private buildBaches(): void {
    const baches = (this.level.route.baches ?? []) as BacheSpec[];
    if (baches.length === 0) return;

    const rimGeo = new THREE.RingGeometry(0.62, 0.98, 20);
    rimGeo.rotateX(-Math.PI / 2);
    const waterGeo = new THREE.CircleGeometry(0.84, 20);
    waterGeo.rotateX(-Math.PI / 2);

    const rimMat = new THREE.MeshBasicMaterial({
      color: '#0F172A',
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    const waterMat = new THREE.MeshStandardMaterial({
      color: '#1E3A5F',
      emissive: '#38BDF8',
      emissiveIntensity: 0.45,
      roughness: 0.06,
      metalness: 0.82,
      transparent: true,
      opacity: 0.86,
    });

    const imRim = new THREE.InstancedMesh(rimGeo, rimMat, baches.length);
    const imWater = new THREE.InstancedMesh(waterGeo, waterMat, baches.length);
    imRim.name = 'AsuncionBacheRims';
    imWater.name = 'AsuncionBachePuddles';

    const dummy = new THREE.Object3D();
    for (let i = 0; i < baches.length; i++) {
      const b = baches[i];
      dummy.position.set(b.x, b.y + 0.032, b.z);
      dummy.rotation.set(0, i * 0.7, 0);
      dummy.scale.set(b.radius, 1, b.radius * 0.86);
      dummy.updateMatrix();
      imRim.setMatrixAt(i, dummy.matrix);
      dummy.position.y = b.y + 0.036;
      dummy.updateMatrix();
      imWater.setMatrixAt(i, dummy.matrix);
    }
    imRim.instanceMatrix.needsUpdate = true;
    imWater.instanceMatrix.needsUpdate = true;
    imRim.computeBoundingSphere();
    imWater.computeBoundingSphere();
    this.root.add(imRim, imWater);
    this.disposables.push(rimGeo, waterGeo, rimMat, waterMat);
  }

  private buildCollectibles(): void {
    this.collectibleSpecs = (this.level.route.collectibles ?? []) as CollectibleSpec[];
    this.chipaIndices = [];
    this.terereIndices = [];
    this.escudoIndices = [];

    for (let i = 0; i < this.collectibleSpecs.length; i++) {
      const k = this.collectibleSpecs[i].kind;
      if (k === 'chipa') this.chipaIndices.push(i);
      else if (k === 'terere') this.terereIndices.push(i);
      else this.escudoIndices.push(i);
    }

    if (this.chipaIndices.length > 0) {
      const geo = new THREE.TorusGeometry(0.38, 0.14, 10, 20);
      const mat = new THREE.MeshStandardMaterial({
        color: '#F59E0B',
        emissive: '#D97706',
        emissiveIntensity: 0.75,
        roughness: 0.34,
        metalness: 0.18,
      });
      this.chipaMesh = new THREE.InstancedMesh(geo, mat, this.chipaIndices.length);
      this.chipaMesh.name = 'CollectibleChipas';
      this.root.add(this.chipaMesh);
      this.disposables.push(geo, mat);
    }

    if (this.terereIndices.length > 0) {
      const cupGeo = new THREE.CylinderGeometry(0.28, 0.20, 0.68, 12);
      const cupMat = new THREE.MeshStandardMaterial({
        color: '#22C55E',
        emissive: '#10B981',
        emissiveIntensity: 1.1,
        roughness: 0.25,
        metalness: 0.35,
      });
      const strawGeo = new THREE.CylinderGeometry(0.035, 0.035, 0.62, 8);
      strawGeo.rotateZ(-0.34);
      strawGeo.translate(0.12, 0.44, 0);
      const strawMat = new THREE.MeshStandardMaterial({
        color: '#F8FAFC',
        emissive: '#E2E8F0',
        emissiveIntensity: 0.65,
        metalness: 0.9,
        roughness: 0.15,
      });
      this.terereBodyMesh = new THREE.InstancedMesh(cupGeo, cupMat, this.terereIndices.length);
      this.terereStrawMesh = new THREE.InstancedMesh(strawGeo, strawMat, this.terereIndices.length);
      this.terereBodyMesh.name = 'CollectibleGuampas';
      this.terereStrawMesh.name = 'CollectibleBombillas';
      this.root.add(this.terereBodyMesh, this.terereStrawMesh);
      this.disposables.push(cupGeo, cupMat, strawGeo, strawMat);
    }

    if (this.escudoIndices.length > 0) {
      const geo = new THREE.OctahedronGeometry(0.48, 0);
      const mat = new THREE.MeshStandardMaterial({
        color: '#38BDF8',
        emissive: '#0EA5E9',
        emissiveIntensity: 1.4,
        roughness: 0.18,
        metalness: 0.5,
      });
      this.escudoMesh = new THREE.InstancedMesh(geo, mat, this.escudoIndices.length);
      this.escudoMesh.name = 'CollectibleEscudosNanduti';
      this.root.add(this.escudoMesh);
      this.disposables.push(geo, mat);
    }
  }

  private buildBahiaSailboats(): void {
    const positions: Array<[number, number, number]> = [
      [-640, -1120, 0.4],
      [-320, -1080, 1.9],
      [90, -1040, 3.1],
      [480, -1010, 4.5],
      [820, -1160, 0.9],
    ];
    const hullGeo = new THREE.BoxGeometry(2.6, 1.1, 7.4);
    const mastGeo = new THREE.CylinderGeometry(0.08, 0.11, 7.5, 6);
    const sailGeo = new THREE.BufferGeometry();
    sailGeo.setAttribute(
      'position',
      new THREE.Float32BufferAttribute([0, 1.0, 2.2, 0, 1.0, -1.6, 0, 7.6, -0.2], 3),
    );
    sailGeo.computeVertexNormals();

    const hullMat = new THREE.MeshStandardMaterial({ color: '#E2E8F0', roughness: 0.55 });
    const sailMat = new THREE.MeshStandardMaterial({
      color: '#FFF7ED',
      emissive: '#FDBA74',
      emissiveIntensity: 0.35,
      side: THREE.DoubleSide,
      roughness: 0.6,
    });
    this.disposables.push(hullGeo, mastGeo, sailGeo, hullMat, sailMat);

    for (let i = 0; i < positions.length; i++) {
      const [bx, bz, phase] = positions[i];
      const g = new THREE.Group();
      g.name = `BahiaSailboat_${i}`;
      const hull = new THREE.Mesh(hullGeo, hullMat);
      hull.position.y = 0.4;
      const mast = new THREE.Mesh(mastGeo, hullMat);
      mast.position.set(0, 4.2, 0);
      const sail = new THREE.Mesh(sailGeo, sailMat);
      g.add(hull, mast, sail);
      g.position.set(bx, 0.05, bz);
      g.rotation.y = 1.2 + i * 0.45;
      this.root.add(g);
      this.boats.push({ group: g, baseX: bx, baseZ: bz, phase, amp: 0.14 });
    }
  }

  update(time: number, collected: boolean[]): void {
    const d = this._dummy;

    if (this.chipaMesh) {
      for (let j = 0; j < this.chipaIndices.length; j++) {
        const idx = this.chipaIndices[j];
        const spec = this.collectibleSpecs[idx];
        if (collected[idx]) {
          d.position.set(spec.x, -50, spec.z);
          d.scale.set(0.001, 0.001, 0.001);
        } else {
          d.position.set(spec.x, spec.y + Math.sin(time * 3.6 + j) * 0.14, spec.z);
          d.rotation.set(0.25, time * 2.5 + j * 0.6, 0);
          d.scale.set(1, 1, 1);
        }
        d.updateMatrix();
        this.chipaMesh.setMatrixAt(j, d.matrix);
      }
      this.chipaMesh.instanceMatrix.needsUpdate = true;
      this.chipaMesh.computeBoundingSphere();
    }

    if (this.terereBodyMesh && this.terereStrawMesh) {
      for (let j = 0; j < this.terereIndices.length; j++) {
        const idx = this.terereIndices[j];
        const spec = this.collectibleSpecs[idx];
        if (collected[idx]) {
          d.position.set(spec.x, -50, spec.z);
          d.scale.set(0.001, 0.001, 0.001);
        } else {
          d.position.set(spec.x, spec.y + Math.sin(time * 3.2 + j) * 0.16, spec.z);
          d.rotation.set(0.12, time * 2.2 + j, 0);
          d.scale.set(1, 1, 1);
        }
        d.updateMatrix();
        this.terereBodyMesh.setMatrixAt(j, d.matrix);
        this.terereStrawMesh.setMatrixAt(j, d.matrix);
      }
      this.terereBodyMesh.instanceMatrix.needsUpdate = true;
      this.terereStrawMesh.instanceMatrix.needsUpdate = true;
      this.terereBodyMesh.computeBoundingSphere();
      this.terereStrawMesh.computeBoundingSphere();
    }

    if (this.escudoMesh) {
      for (let j = 0; j < this.escudoIndices.length; j++) {
        const idx = this.escudoIndices[j];
        const spec = this.collectibleSpecs[idx];
        if (collected[idx]) {
          d.position.set(spec.x, -50, spec.z);
          d.scale.set(0.001, 0.001, 0.001);
        } else {
          d.position.set(spec.x, spec.y + Math.sin(time * 3.8 + j) * 0.18, spec.z);
          d.rotation.set(time * 1.4, time * 2.8 + j, 0.35);
          d.scale.set(1, 1, 1);
        }
        d.updateMatrix();
        this.escudoMesh.setMatrixAt(j, d.matrix);
      }
      this.escudoMesh.instanceMatrix.needsUpdate = true;
      this.escudoMesh.computeBoundingSphere();
    }

    for (let i = 0; i < this.boats.length; i++) {
      const b = this.boats[i];
      b.group.position.x = b.baseX + Math.sin(time * 0.12 + b.phase) * 6.0;
      b.group.position.y = 0.05 + Math.sin(time * 1.3 + b.phase) * b.amp;
      b.group.rotation.z = Math.sin(time * 1.1 + b.phase) * 0.04;
    }
    void this._mat;
  }

  dispose(): void {
    for (const d of this.disposables) d.dispose();
  }
}
