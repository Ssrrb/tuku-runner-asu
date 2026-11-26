import * as THREE from 'three';
import { OsmSourceMode } from './asuncionRoute';
import { AsuncionWorldProps } from './asuncionProps';
import {
  AsuncionSkyRig,
  AsuncionWeather,
  buildAsuncionSkyDome,
  GameMode,
  WEATHER_PRESETS,
} from './asuncionTheme';
import {
  AsuncionVehicleRig,
  buildAsuncionColectivo,
  buildAsuncionMotocarro,
  buildAsuncionYellowTaxi,
} from './asuncionVehicles';
import { createFxFrame, FxFrame, NeonFx } from './fx';
import { AppPhase, CalloutAccent, GameState, PhotoPreset } from './gameState';
import { GlbLibrary } from './glbLibrary';
import { GroundBounce } from './groundBounce';
import { HeroSim, SimEvent, SimMove } from './heroSim';
import { ShibuyaLevel } from './levelData';
import { buildNeonEnvironment } from './neonEnvironment';
import { PegmanPoseResult, PegmanPoseSolver, PoseMove, PoseParams } from './pegmanPose';
import { SoundFx } from './soundFx';
import { TukuBall } from './tukuBall';
import { ShibuyaWorld } from './worldBuilder';
import { WorldTextures } from './worldTextures';

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function clamp(v: number, a: number, b: number): number {
  return v < a ? a : v > b ? b : v;
}

const PHOTO_LIMITS: Record<PhotoPreset, [number, number, number, number]> = {
  [PhotoPreset.hero]: [2.8, 18.0, 0.06, 1.15],
  [PhotoPreset.scramble]: [14.0, 58.0, 0.14, 1.22],
  [PhotoPreset.skyline]: [28.0, 82.0, 0.1, 1.18],
};

export class ShibuyaSceneController {
  readonly scene = new THREE.Scene();
  initialized = false;
  level!: ShibuyaLevel;
  sim!: HeroSim;
  world!: ShibuyaWorld;
  hero!: TukuBall;
  glb!: GlbLibrary;
  fx!: NeonFx;

  private readonly poseSolver = new PegmanPoseSolver();
  private readonly poseParams = new PoseParams();
  private readonly taxiNodes: THREE.Object3D[] = [];
  private readonly taxiRigs: Array<{ wheels: THREE.Mesh[]; wheelRadius: number; isBus: boolean }> = [];
  private readonly driftNodes: THREE.Object3D[] = [];
  private readonly parked: Array<{
    node: THREE.Object3D;
    x: number;
    z: number;
    yaw: number;
    underglow: string | null;
  }> = [];
  private readonly carShadows: THREE.Mesh[] = [];
  private readonly underglows: THREE.Mesh[] = [];
  private skyRig: AsuncionSkyRig | null = null;
  private hemiLight: THREE.HemisphereLight | null = null;
  private keyLight: THREE.DirectionalLight | null = null;
  private rimLight: THREE.DirectionalLight | null = null;
  private props: AsuncionWorldProps | null = null;
  private lightningFlash = 0;
  private nextLightningAt = 6.5;
  private readonly beacon = new THREE.PointLight('#4285F4', 0.4, 68, 1.5);
  private readonly letterFlash = new Float32Array(6);
  private hazardZap = 0;
  private bounce: GroundBounce | null = null;
  private towerPower = 0;
  private readonly fxf: FxFrame = createFxFrame();
  private pose: PegmanPoseResult | null = null;
  private mapsMorph = 0;
  private envDispose: (() => void) | null = null;
  private texDispose: WorldTextures | null = null;
  private readonly extraDisposables: Array<{ dispose: () => void }> = [];

  speedLinesFactor = 0;
  private _time = 0;
  get time(): number {
    return this._time;
  }

  readonly camPos = new THREE.Vector3(68, 435, 68);
  readonly camTarget = new THREE.Vector3(68, 0, 68);
  camUp = new THREE.Vector3(0, 0, -1);
  camFov = 54;
  camRoll = 0;

  private readonly springPos = new THREE.Vector3(68, 435, 68);
  private readonly springVel = new THREE.Vector3();
  private readonly springTgt = new THREE.Vector3(68, 0, 68);
  private readonly springTgtVel = new THREE.Vector3();
  private camInit = false;
  private lastCalloutId = -1;
  private lastPillId = -1;
  private firstPill = true;

  // Photo orbit state
  private poYaw = 0;
  private poPitch = 0.3;
  private poRadius = 10;
  private poFov = 50;
  private goYaw = 0;
  private goPitch = 0.3;
  private goRadius = 10;
  private goFov = 50;
  private readonly poTarget = new THREE.Vector3();
  private readonly goTarget = new THREE.Vector3();
  private poPreset: PhotoPreset | null = null;

  // Scratch objects to avoid per-frame allocations
  private readonly _tmpVec = new THREE.Vector3();
  private readonly _tmpUp = new THREE.Vector3();
  private readonly _tmpFwd = new THREE.Vector3();
  private readonly _tmpQuat = new THREE.Quaternion();
  private readonly _tmpHeroPos = new THREE.Vector3();
  private readonly _tmpHeroCol = new THREE.Color();
  private readonly _tmpColA = new THREE.Color('#FF5A1A');
  private readonly _tmpColC = new THREE.Color('#38BDF8');
  private readonly _tmpEvPos = new THREE.Vector3();
  private readonly _tmpEvPos2 = new THREE.Vector3();
  private readonly _tmpGoalPos = new THREE.Vector3();
  private readonly _tmpGoalTgt = new THREE.Vector3();
  private readonly _archCars: Array<{ x: number; z: number }> = [];
  private readonly _driftCarList: Array<{ x: number; y: number; z: number; yaw: number }> = [];

  constructor(
    readonly state: GameState,
    readonly soundFx: SoundFx,
  ) {}

  private heroAlbedo: THREE.Texture | null = null;

  private getOverviewView(): { cx: number; cz: number; y: number } {
    const b = (this.level?.overview?.bounds ?? {}) as Record<string, number>;
    const minX = Number(b.minX ?? -1250);
    const maxX = Number(b.maxX ?? 1350);
    const minZ = Number(b.minZ ?? -1550);
    const maxZ = Number(b.maxZ ?? 1750);
    const cx = (minX + maxX) * 0.5;
    const cz = (minZ + maxZ) * 0.5;
    const y = Math.max(maxX - minX, maxZ - minZ) * 0.72;
    return { cx, cz, y };
  }

  async initialize(renderer: THREE.WebGLRenderer, isSoftwareGl: boolean): Promise<void> {
    this.state.setLoading(0.06, 'Cargando Tuku Runner...');
    this.level = await ShibuyaLevel.load('bundled');
    this.state.setLoading(0.18, 'Generando mapa de Asunción (OSM)...');
    this.sim = new HeroSim(this.level, this.state);

    this.state.setLoading(0.3, 'Iluminando cielo nocturno de Asunción...');
    this.configureLighting(renderer);

    let loaded = 0;
    this.glb = await GlbLibrary.load((label) => {
      loaded++;
      this.state.setLoading(0.32 + 0.06 * loaded, label);
    });

    this.state.setLoading(0.66, 'Preparando Centro Histórico y Av. España...');
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const tex = WorldTextures.create(this.level, maxAniso, isSoftwareGl);
    this.texDispose = tex;

    this.state.setLoading(0.74, 'Construyendo manzanas y calles de Asunción...');
    this.world = new ShibuyaWorld(this.level, this.sim.spline, tex, this.glb);
    this.world.buildCity();
    this.world.build();
    this.world.glbWorld.buildSigns();
    this.world.glbWorld.buildSignFaces();
    await this.world.glbWorld.buildAraiLogo();
    this.world.glbWorld.media?.update(0, 1.8, true);

    this.props = new AsuncionWorldProps(this.level, (x, z, pad) => this.world.insideBuilding(x, z, pad));
    this.props.build();
    this.world.root.add(this.props.root);
    this.scene.add(this.world.root);

    this.state.setLoading(0.8, 'Preparando a Tuku y cielo guaraní...');
    this.skyRig = buildAsuncionSkyDome(2600);
    this.scene.add(this.skyRig.mesh);

    const albedo = await TukuBall.loadAlbedo();
    this.heroAlbedo = albedo;
    this.hero = new TukuBall(albedo);
    this.hero.attach(this.world.root);

    this.beacon.name = 'GoogleBeaconLight';
    this.beacon.position.set(this.sim.rooftop.x, this.sim.rooftop.y + 8.0, this.sim.rooftop.z);
    this.world.root.add(this.beacon);

    this.state.setLoading(0.86, 'Desplegando tránsito de Asunción...');
    this.buildTraffic();
    this.fx = new NeonFx(this.world.root);
    this.applyWeather(this.state.weather);

    const ov = this.getOverviewView();
    this.camPos.set(ov.cx, ov.y, ov.cz);
    this.camTarget.set(ov.cx, 0, ov.cz);
    this.springPos.copy(this.camPos);
    this.springTgt.copy(this.camTarget);
    this.state.routeLength = this.sim.spline.length;
    this.state.setOsmStatus(
      this.level.osmMode,
      this.level.buildings.length,
      false,
      this.level.overpassError,
    );

    this.state.setLoading(0.95, 'Listo en el Panteón de los Héroes...');
    this.initialized = true;
    this.state.setLoading(1.0, 'Asunción lista');
    await new Promise((r) => setTimeout(r, 200));
    this.state.finishLoading();
  }

  async switchOsmSource(
    mode: OsmSourceMode,
    renderer: THREE.WebGLRenderer,
    isSoftwareGl: boolean,
    forceRefresh = false,
  ): Promise<void> {
    if (!this.initialized || this.state.osmSyncing) return;
    this.state.setOsmStatus(this.level.osmMode, this.level.buildings.length, true, null);
    try {
      const nextLevel = await ShibuyaLevel.load(mode, forceRefresh);

      // Tear down previous world meshes/textures cleanly before swapping
      this.scene.remove(this.world.root);
      this.props?.dispose();
      this.props = null;
      this.world.dispose();
      this.texDispose?.dispose();
      this.fx?.dispose();
      this.hero?.dispose();
      for (const d of this.extraDisposables) d.dispose();
      this.extraDisposables.length = 0;
      this.taxiNodes.length = 0;
      this.taxiRigs.length = 0;
      this.driftNodes.length = 0;
      this.parked.length = 0;
      this.carShadows.length = 0;
      this.underglows.length = 0;
      this.bounce = null;

      this.level = nextLevel;
      this.sim = new HeroSim(this.level, this.state);

      const maxAniso = renderer.capabilities.getMaxAnisotropy();
      const tex = WorldTextures.create(this.level, maxAniso, isSoftwareGl);
      this.texDispose = tex;

      this.world = new ShibuyaWorld(this.level, this.sim.spline, tex, this.glb);
      this.world.buildCity();
      this.world.build();
      this.world.glbWorld.buildSigns();
      this.world.glbWorld.buildSignFaces();
      await this.world.glbWorld.buildAraiLogo();
      this.world.glbWorld.media?.update(0, 1.8, true);

      this.props = new AsuncionWorldProps(this.level, (x, z, pad) => this.world.insideBuilding(x, z, pad));
      this.props.build();
      this.world.root.add(this.props.root);
      this.scene.add(this.world.root);

      const albedo = this.heroAlbedo ?? (await TukuBall.loadAlbedo());
      this.heroAlbedo = albedo;
      this.hero = new TukuBall(albedo);
      this.hero.attach(this.world.root);

      this.beacon.position.set(this.sim.rooftop.x, this.sim.rooftop.y + 8.0, this.sim.rooftop.z);
      this.world.root.add(this.beacon);

      this.buildTraffic();
      this.fx = new NeonFx(this.world.root);
      this.applyWeather(this.state.weather);

      this.state.routeLength = this.sim.spline.length;
      this.state.setOsmStatus(
        this.level.osmMode,
        this.level.buildings.length,
        false,
        this.level.overpassError,
      );
    } catch (err) {
      this.state.setOsmStatus(
        this.level.osmMode,
        this.level.buildings.length,
        false,
        err instanceof Error ? err.message : 'Error al sincronizar OpenStreetMap',
      );
    }
  }

  private configureLighting(renderer: THREE.WebGLRenderer): void {
    const preset = WEATHER_PRESETS[this.state.weather];
    this.scene.background = new THREE.Color(preset.skyZenith);
    this.scene.fog = new THREE.FogExp2(preset.fogColor, preset.fogDensity);

    this.hemiLight = new THREE.HemisphereLight(preset.hemiSky, preset.hemiGround, preset.hemiIntensity);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(preset.keyColor, preset.keyIntensity);
    this.keyLight.position.set(...preset.keyPos);
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(preset.rimColor, preset.rimIntensity);
    this.rimLight.name = 'CityRimLight';
    this.rimLight.position.set(-55, 28, 78);
    this.scene.add(this.rimLight);

    try {
      const env = buildNeonEnvironment(renderer);
      this.scene.environment = env.envMap;
      this.envDispose = env.dispose;
    } catch {
      // Fallback gracefully if PMREM fails
    }
  }

  applyWeather(weather: AsuncionWeather): void {
    const p = WEATHER_PRESETS[weather];
    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.set(p.skyZenith);
    } else {
      this.scene.background = new THREE.Color(p.skyZenith);
    }
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.set(p.fogColor);
      this.scene.fog.density = p.fogDensity;
    }
    if (this.hemiLight) {
      this.hemiLight.color.set(p.hemiSky);
      this.hemiLight.groundColor.set(p.hemiGround);
      this.hemiLight.intensity = p.hemiIntensity;
    }
    if (this.keyLight) {
      this.keyLight.color.set(p.keyColor);
      this.keyLight.intensity = p.keyIntensity;
      this.keyLight.position.set(...p.keyPos);
    }
    if (this.rimLight) {
      this.rimLight.color.set(p.rimColor);
      this.rimLight.intensity = p.rimIntensity;
    }
    if (this.world) {
      if (this.world.asphaltMat) {
        this.world.asphaltMat.color.set(p.asphaltColor);
        this.world.asphaltMat.envMapIntensity = p.asphaltEnvIntensity;
      }
      if (this.world.waterMat) {
        this.world.waterMat.color.set(p.waterColor);
        this.world.waterMat.emissive.set(p.waterEmissive);
        this.world.waterMat.emissiveIntensity = p.waterEmissiveIntensity;
      }
      this.world.waterUniforms.uSunDir.value.set(...p.sunDir).normalize();
      this.world.waterUniforms.uSunCol.value.set(p.sunColor);
    }
    this.skyRig?.update(this._time, weather, this.lightningFlash);
  }

  setWeather(weather: AsuncionWeather): void {
    this.state.setWeather(weather);
    this.applyWeather(weather);
  }

  cycleWeather(): void {
    const order: AsuncionWeather[] = ['atardecer', 'noche', 'tormenta'];
    const next = order[(order.indexOf(this.state.weather) + 1) % order.length];
    this.setWeather(next);
  }

  setGameMode(mode: GameMode): void {
    this.state.setGameMode(mode);
  }

  activateTerereTurbo(): void {
    if (this.state.phase === AppPhase.playing && !this.state.photoMode) {
      this.sim.activateTerereTurbo();
    }
  }

  private createVehicleRig(type: string): {
    node: THREE.Object3D;
    wheels: THREE.Mesh[];
    wheelRadius: number;
    isBus: boolean;
  } {
    let custom: AsuncionVehicleRig | null = null;
    if (type.startsWith('Colectivo')) {
      custom = buildAsuncionColectivo(type);
    } else if (type === 'TaxiAmarilloAsu') {
      custom = buildAsuncionYellowTaxi();
    } else if (type === 'MotocarroDelivery') {
      custom = buildAsuncionMotocarro();
    }
    if (custom) {
      this.extraDisposables.push(...custom.disposables);
      this.world.root.add(custom.node);
      return {
        node: custom.node,
        wheels: custom.wheels,
        wheelRadius: custom.wheelRadius,
        isBus: custom.isBus,
      };
    }
    const t =
      GlbLibrary.template(this.glb.fleet, type) ??
      GlbLibrary.template(this.glb.fleet, 'CrownComfortTaxi')!;
    this.world.root.add(t);
    return { node: t, wheels: [], wheelRadius: 0.34, isBus: false };
  }

  private buildTraffic(): void {
    for (const t of this.sim.taxis) {
      const rig = this.createVehicleRig(t.type);
      this.taxiNodes.push(rig.node);
      this.taxiRigs.push({ wheels: rig.wheels, wheelRadius: rig.wheelRadius, isBus: rig.isBus });
    }
    for (const c of this.sim.drift) {
      this.driftNodes.push(this.createVehicleRig(c.type).node);
    }
    this.buildParkedCarMeet();

    const shadowGeo = new THREE.PlaneGeometry(2.65, 5.45);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowTex = NeonFx.contactShadowTexture();
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });

    const glowGeo = new THREE.PlaneGeometry(2.75, 5.25);
    glowGeo.rotateX(-Math.PI / 2);
    const glowTex = NeonFx.underglowTexture();
    this.extraDisposables.push(shadowGeo, shadowTex, shadowMat, glowGeo, glowTex);

    const n = this.taxiNodes.length + this.driftNodes.length + this.parked.length;
    for (let i = 0; i < n; i++) {
      const sh = new THREE.Mesh(shadowGeo, shadowMat);
      sh.name = `CarContactShadow_${i}`;
      if (i < this.taxiRigs.length && this.taxiRigs[i].isBus) {
        sh.scale.set(1.18, 1, 1.85);
      }
      this.world.root.add(sh);
      this.carShadows.push(sh);
    }

    const glowCars: string[] = [
      ...this.sim.drift.map((c) => c.underglow),
      ...this.parked.filter((p) => p.underglow != null).map((p) => p.underglow!),
    ];
    for (const hex of glowCars) {
      const m = new THREE.MeshBasicMaterial({
        map: glowTex,
        color: new THREE.Color(hex).multiplyScalar(1.6),
        transparent: true,
        opacity: 0.58,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      this.extraDisposables.push(m);
      const g = new THREE.Mesh(glowGeo, m);
      g.name = 'CarUnderglow';
      this.world.root.add(g);
      this.underglows.push(g);
    }

    this.bounce = new GroundBounce(this.world.root);
    this.extraDisposables.push(this.bounce);
  }

  private buildParkedCarMeet(): void {
    const kinds: [string, string | null][] = [
      ['DriftWidebodyOrange', '#FF4F00'],
      ['TaxiAmarilloAsu', null],
      ['GtrMidnightBlue', '#38BDF8'],
      ['MotocarroDelivery', null],
      ['PandaHatch86', '#34A853'],
      ['TunerPearlSilver', '#4285F4'],
    ];
    const e = this.level.waypoints;
    for (let n = 6; n < e.length - 8 && this.parked.length < 12; n += 7) {
      const r = e[n];
      if (r.s < 75 || r.y > 0.25 || this.world.inScramblePlaza(r.x, r.z)) continue;
      const i = e[Math.min(e.length - 1, n + 1)];
      const a = i.x - r.x;
      const o = i.z - r.z;
      const sl = Math.hypot(a, o);
      if (sl < 0.2) continue;
      const c = a / sl;
      const l = o / sl;
      const u = o / sl;
      const d = -a / sl;
      const f = this.parked.length % 2 === 0 ? 1.0 : -1.0;
      const m = r.x + u * f * 8.4;
      const h = r.z + d * f * 8.4;
      if (this.world.inScramblePlaza(m, h) || this.world.insideBuilding(m, h, 2.4)) continue;
      const k = kinds[this.parked.length % kinds.length];
      const node = this.createVehicleRig(k[0]).node;
      const yaw = Math.atan2(c, l) + f * 0.22;
      node.position.set(m, 0.18, h);
      node.rotation.y = yaw;
      this.parked.push({ node, x: m, z: h, yaw, underglow: k[1] });
    }
  }

  private syncCarDecals(): void {
    const visible = this.mapsMorph > 0.03;
    const dcx = Number(this.sim.driftCenter?.[0] ?? 0);
    const dcz = Number(this.sim.driftCenter?.[2] ?? 0);
    const glowOn = visible && Math.hypot(this.camPos.x - dcx, this.camPos.z - dcz) <= 220;
    let si = 0;
    let gi = 0;
    const place = (x: number, y: number, z: number, yaw: number, show: boolean, glow: string | null) => {
      const sh = this.carShadows[si++];
      if (sh) {
        sh.visible = visible && show;
        sh.position.set(x, y + 0.024, z);
        sh.rotation.y = yaw;
      }
      if (glow != null && gi < this.underglows.length) {
        const g = this.underglows[gi++];
        g.visible = glowOn && show;
        g.position.set(x, y + 0.036, z);
        g.rotation.y = yaw;
      }
    };

    for (const t of this.sim.taxis) place(t.x, t.y, t.z, t.yaw, t.active, null);
    for (const c of this.sim.drift) place(c.x, 0, c.z, c.yaw, true, c.underglow);
    for (const p of this.parked) place(p.x, 0.18, p.z, p.yaw, true, p.underglow);
  }

  // ----------------------------------------------------------- run flow
  startNewRun(): void {
    if (!this.initialized) return;
    this.sim.reset();
    this.state.beginRun();
    this.fx.reset();
    this.sim.events.length = 0;
    this.beacon.color.set('#4285F4');
    this.beacon.intensity = 0.4;
    this.bounce?.reset();
    this.towerPower = 0;
    this.firstPill = true;
    this.camInit = false;
    this.poPreset = null;
    for (const g of this.world.pinGates) {
      g.setLit(false);
      g.flash = 0;
    }
    for (const r of this.world.rings) r.glow.flash = 0;
    for (const a of this.world.archRigs) a.reset();
    this.letterFlash.fill(0);
  }

  moveLane(dir: number): void {
    this.sim.moveLane(dir);
  }
  releaseLane(dir: number): void {
    this.sim.releaseLane(dir);
  }
  jump(): void {
    if (this.state.phase === AppPhase.playing && !this.state.autoPilot) this.sim.pressJump();
  }
  slide(): void {
    if (this.state.phase === AppPhase.playing && !this.state.autoPilot) this.sim.pressSlide();
  }

  orbitPhotoCamera(dx: number, dy = 0): void {
    const l = PHOTO_LIMITS[this.state.photoPreset];
    this.goYaw -= dx * 0.0075;
    this.goPitch = clamp(this.goPitch + dy * 0.006, l[2], l[3]);
  }

  zoomPhotoCamera(delta: number): void {
    const l = PHOTO_LIMITS[this.state.photoPreset];
    this.goRadius = clamp(this.goRadius * Math.exp(clamp(delta, -180, 180) * 0.0014), l[0], l[1]);
  }

  resetPhotoCamera(): void {
    this.poPreset = null;
  }

  private setPhotoGoal(p: PhotoPreset, snap: boolean): void {
    const { pos, tgt, fov } = this.presetCamera(p);
    const l = PHOTO_LIMITS[p];
    const cx = pos[0] - tgt[0];
    const cy = pos[1] - tgt[1];
    const cz = pos[2] - tgt[2];
    const d = Math.hypot(cx, cy, cz);
    this.goTarget.set(tgt[0], tgt[1], tgt[2]);
    this.goRadius = clamp(d, l[0], l[1]);
    this.goYaw = Math.atan2(cx, cz);
    this.goPitch = clamp(Math.asin(clamp(cy / Math.max(d, 0.01), -0.95, 0.95)), l[2], l[3]);
    this.goFov = fov;
    if (snap) {
      this.poTarget.copy(this.goTarget);
      this.poRadius = this.goRadius;
      this.poYaw = this.goYaw;
      this.poPitch = this.goPitch;
      this.poFov = this.goFov;
    }
  }

  // --------------------------------------------------------------- tick
  tick(dt: number): void {
    if (!this.initialized) return;
    this._time += dt;
    if (!this.state.photoMode && this.state.phase !== AppPhase.gameOver) this.sim.step(dt);
    this.handleEvents();
    const c = this.state.callout;
    if (c && c.id !== this.lastCalloutId) {
      this.lastCalloutId = c.id;
      if (c.accent === CalloutAccent.danger) this.soundFx.playCrash();
      else this.soundFx.playBoostRing();
    }
    this.syncAudio();
    this.syncProps(dt);
    this.syncHero(dt);
    this.computeCamera(dt);

    // Storm lightning flashes in Tormenta weather
    if (this.state.weather === 'tormenta') {
      this.lightningFlash = Math.max(0, this.lightningFlash - dt * 3.8);
      if (this._time >= this.nextLightningAt && !this.state.photoMode) {
        this.lightningFlash = 1.0;
        this.nextLightningAt = this._time + 6.5 + ((Math.sin(this._time * 17.3) * 0.5 + 0.5) * 9.0);
        if (this.state.phase === AppPhase.playing) this.soundFx.playSynth('thunder');
      }
    } else {
      this.lightningFlash = 0;
    }

    if (this.skyRig) {
      this.skyRig.mesh.position.copy(this.camPos);
      this.skyRig.update(this._time, this.state.weather, this.lightningFlash);
    }

    this.syncBounce();
    this.syncFx(this.state.photoMode ? 0 : dt);
    this.state.tick(this.state.photoMode ? 0 : dt);
  }

  private syncMapsMorph(): void {
    let morph: number;
    if (this.state.phase === AppPhase.loading || this.state.phase === AppPhase.mapsTitle) {
      morph = 0;
    } else if (this.state.phase === AppPhase.skyDrop) {
      morph = ShibuyaSceneController.qs(this.sim.dropClock / 0.9);
    } else {
      morph = 1;
    }
    this.mapsMorph = morph;
    const a = 1 - ShibuyaSceneController.sStep(0.18, 0.92, morph);
    this.world.mapsOverlay.visible = a > 0.01;
    this.world.mapsOverlayMat.opacity = a;
    this.world.mapsOverlayMat.emissiveIntensity = a;
    const pulse = (this._time * 0.85) % 1;
    for (let i = 0; i < this.world.dropPin.length; i++) {
      const n = this.world.dropPin[i];
      n.visible = a > 0.01;
      if (i === 2) {
        const k = 1 + pulse * 0.45;
        n.scale.set(k, 1, k);
      }
    }
  }

  private syncProps(dt: number): void {
    this.syncMapsMorph();
    const dm = Math.hypot(this.camPos.x + 2.5, this.camPos.z + 41.5);
    if (dm < 260 && this.state.phase !== AppPhase.mapsTitle) {
      this.world.glbWorld.media?.update(this._time, this.sim.voltage);
    }
    for (let i = 0; i < this.world.railMats.length && i < this.sim.rails.length; i++) {
      const hero = this.sim.rails[i].isHero;
      const active = this.sim.activeRail === i;
      const m = this.world.railMats[i];
      if (active) {
        m.emissive.set('#FF4F00');
        m.emissiveIntensity = 4.8;
      } else if (hero) {
        m.emissive.set('#38BDF8');
        m.emissiveIntensity = 1.55;
      } else {
        m.emissive.set('#FF4F00');
        m.emissiveIntensity = 0.72;
      }
    }
    for (let i = 0; i < this.world.wallRunMats.length; i++) {
      this.world.wallRunMats[i].emissiveIntensity = this.sim.activeWall === i ? 2.6 : 0.95;
    }

    const stepDt = this.state.photoMode ? 0 : Math.min(dt, 1 / 30);
    this.syncPlasma(1 / 60);

    this._archCars.length = 0;
    for (const t of this.sim.taxis) if (t.active) this._archCars.push({ x: t.x, z: t.z });
    for (const c of this.sim.drift) this._archCars.push({ x: c.x, z: c.z });

    for (let i = 0; i < this.world.archRigs.length; i++) {
      this.world.archRigs[i].sync(
        stepDt,
        this._time,
        this.sim.s,
        this.state.phase === AppPhase.finale,
        i < this.sim.portalDone.length && this.sim.portalDone[i],
        this.mapsMorph,
        this._archCars,
      );
    }

    for (let i = 0; i < 6; i++) {
      if (this.letterFlash[i] > 0) this.letterFlash[i] = Math.max(0, this.letterFlash[i] - (1 / 60) * 3.2);
    }
    for (const l of this.world.googleLetters) {
      const i = l.letterIndex;
      if (i < 0) continue;
      const c = l.baseEmissive;
      const lit = this.state.googleLettersLit[i];
      const f = this.letterFlash[i];
      const k = !lit ? (l.core ? 0.14 : 0.08) : l.core ? lerp(2.15, 3.3, f) : lerp(0.46, 0.72, f);
      l.material.emissive.copy(c);
      l.material.emissiveIntensity = k;
      if (l.core) {
        if (lit) l.material.color.copy(c);
        else l.material.color.set('#1C273B');
      } else {
        l.material.color.copy(c);
        l.material.opacity = lit ? 0.34 : 0.32;
      }
    }

    const arai = this.world.araiMat;
    if (arai) {
      const k = this.state.googleLettersLit[5] ? lerp(1.4, 2.4, this.letterFlash[5]) : 0.25;
      arai.emissiveIntensity = k;
    }

    const lit = this.world.glbWorld.updateSigns(this.sim.s, 1 / 60, this._time, {
      finale: this.state.phase === AppPhase.finale,
      reset: this.state.phase === AppPhase.skyDrop || this.state.phase === AppPhase.mapsTitle,
    });
    if (this.mapsMorph > 0.35) {
      for (const sg of lit) this.bounce?.push(sg.pos.x, sg.pos.z, sg.neon);
    }

    for (let i = 0; i < this.sim.taxis.length; i++) {
      const t = this.sim.taxis[i];
      const n = this.taxiNodes[i];
      n.visible = t.active;
      n.position.set(t.x, t.y, t.z);
      n.rotation.y = t.yaw;
      const rig = this.taxiRigs[i];
      if (rig && t.active && rig.wheels.length > 0 && !this.state.photoMode) {
        const spin = (t.speed * dt) / Math.max(0.2, rig.wheelRadius);
        for (const w of rig.wheels) w.rotation.x += spin;
      }
    }
    for (let i = 0; i < this.sim.drift.length; i++) {
      const c = this.sim.drift[i];
      const n = this.driftNodes[i];
      n.position.set(c.x, 0, c.z);
      n.rotation.y = c.yaw;
    }
    this.props?.update(this._time, this.sim.collected);
    this.world.glbWorld.updateLandmarks(this._time);
    this.world.waterUniforms.uTime.value = this._time;
    this.syncCarDecals();
  }

  private syncHero(dt: number): void {
    const visible = this.state.phase !== AppPhase.mapsTitle && this.state.phase !== AppPhase.loading;
    this.hero.root.visible = visible;
    this.hero.setShieldActive(this.state.hasShield);
    this.hero.setTurboActive(this.state.terereTurboTimer > 0);
    this.hero.placeRoot(this.sim.x, this.sim.y, this.sim.z, this.sim.yaw);

    const p = this.poseParams;
    const now = this.sim.spline.sample(this.sim.s);
    const ahead = this.sim.spline.sample(this.sim.s + Math.max(4.5, this.sim.speed * 0.25));
    let fyd = ahead.yaw - now.yaw;
    while (fyd > Math.PI) fyd -= 2 * Math.PI;
    while (fyd < -Math.PI) fyd += 2 * Math.PI;

    p.move =
      this.sim.move === SimMove.skyDrop
        ? PoseMove.skyDrop
        : this.sim.move === SimMove.sprint
          ? PoseMove.sprint
          : this.sim.move === SimMove.vault
            ? PoseMove.vault
            : this.sim.move === SimMove.slide
              ? PoseMove.slide
              : this.sim.move === SimMove.railGrind
                ? PoseMove.railGrind
                : this.sim.move === SimMove.wallRun
                  ? PoseMove.wallRun
                  : this.sim.move === SimMove.stumble
                    ? PoseMove.stumble
                    : this.sim.move === SimMove.pinBeacon
                      ? PoseMove.pinBeacon
                      : PoseMove.finaleOrbit;
    p.time = p.move === PoseMove.finaleOrbit ? this._time : this.sim.elapsed;
    p.gaitPhase = this.sim.gaitPhase;
    p.speedMps = this.sim.speed;
    p.curvature = now.kappa;
    p.steerRate = clamp(this.sim.lateralVel / 12, -1, 1);
    p.futureYawDelta = fyd;
    p.verticalVel = this.sim.vy;
    p.dropInProgress = clamp(this.sim.dropClock / 3.5, 0, 1);
    p.timeSinceLand = this.sim.timeSinceLand;
    p.slideProgress = this.slideProgress();
    p.stumbleProgress = this.sim.stumbleTimer > 0 ? 1 - this.sim.stumbleTimer / 0.65 : 1;
    p.wallSide = this.sim.wallSide;
    p.railSide = this.sim.activeRail % 2 === 0 ? 1 : -1;
    p.railSlope = this.sim.activeRail >= 0 ? this.sim.pitch : 0;
    p.voltageKv = this.sim.voltage;
    p.flipPhase = this.sim.flipPhase;
    p.flipStyle = this.sim.flipStyle;
    p.overchargeRatio = this.state.overchargeRatio;

    this.hazardZap = Math.max(0, this.hazardZap - dt);
    const oc = this.state.overchargeRatio;
    this.hero.light.intensity = clamp(0.24 + (this.sim.voltage / 15) * 0.1 + oc * 0.04, 0.24, 0.38);
    if (this.hazardZap / 0.42 > 0.05) {
      this.hero.light.color.set('#A855F7');
    } else {
      const k = oc > 0.35 ? clamp((oc - 0.35) * 0.75, 0, 0.45) : 0.0;
      this.hero.light.color.set('#FFE680').lerp(this._tmpColC, k);
    }

    const res = this.poseSolver.solve(p);
    this.hero.update(dt, p, res);
    this.pose = res;
  }

  private slideProgress(): number {
    let a = this.sim.slideTimer > 0 ? 1 - this.sim.slideTimer / 0.62 : 0.5;
    if (this.sim.move === SimMove.slide) {
      let duck = this.sim.fastFall;
      for (const pt of this.sim.portals) {
        if (Math.abs(this.sim.s - Number(pt.s)) <= 2.4) duck = true;
      }
      if (duck) a = clamp(a, 0.14, 0.86);
    }
    return a;
  }

  private syncBounce(): void {
    const b = this.bounce;
    if (!b) return;
    const oc = this.state.overchargeRatio;
    if (this.hazardZap > 0) {
      this._tmpHeroCol.set('#A855F7');
    } else if (oc > 0.35) {
      this._tmpHeroCol.copy(this._tmpColA).lerp(this._tmpColC, oc * 0.45);
    } else {
      this._tmpHeroCol.set('#FF7A1A');
    }
    this._tmpHeroPos.set(this.sim.x, this.sim.y + 0.9, this.sim.z);
    b.sync({
      visible: this.mapsMorph > 0.03,
      cam: this.camPos,
      hero: this._tmpHeroPos,
      heroColor: this._tmpHeroCol,
      heroPower: 1.2 + (this.sim.speed / 15) * 2.2 + oc * 1.4,
      towerPower: this.towerPower,
      finalePower: this.state.phase === AppPhase.finale ? 1 : 0,
      time: this._time,
    });
  }

  private handleEvents(): void {
    const hero = this._tmpHeroPos.set(this.sim.x, this.sim.y, this.sim.z);
    const lc = ['#1064FF', '#EE1F19', '#FFB300', '#1064FF', '#16A34A', '#EE1F19'];
    for (const e of this.sim.events) {
      this.playEventSound(e);
      const p = this._tmpEvPos.set(e.x, e.y, e.z);
      switch (e.kind) {
        case 'mapsExtrude':
          this.fx.mapsExtrudeWave(e.x, e.z);
          break;
        case 'routeComplete':
          this.fx.finaleShock(this.sim.rooftop.x, this.sim.rooftop.z);
          this.towerPower = 1.95;
          break;
        case 'googleLetter': {
          if (e.index >= 0 && e.index < 6) this.letterFlash[e.index] = 1;
          const col = this._tmpHeroCol.set(lc[clamp(e.index, 0, 5)]);
          this.beacon.color.copy(col);
          this.beacon.intensity = 2.5 + (e.index + 1);
          this.bounce?.push(p.x, p.z, col);
          this.towerPower = Math.min(2, this.towerPower + 0.32);
          break;
        }
        case 'roofVault':
          this.fx.roofVault(p);
          this.bounce?.pushHex(p.x, p.z, '#38BDF8');
          break;
        case 'carDeflect':
          this.hazardZap = Math.max(this.hazardZap, 0.36);
          this.bounce?.pushHex(p.x, p.z, '#FF6B1A');
          this.fx.sparkBurst(p, 24, 1.35, 3.8, Math.max(0, p.y - 0.85));
          break;
        case 'stumble':
          this.hazardZap = 0.42;
          this.fx.sparkBurst(p, 20, 1.25, 3.2, Math.max(0, p.y - 0.5));
          break;
        case 'nearMiss':
        case 'driftNearMiss':
          this.fx.spawnArc(hero, p, 0.25);
          this.fx.sparkBurst(p, 18, 1.45, 2.8, Math.max(0, this.sim.groundY));
          break;
        case 'transfer':
          this.fx.sparkBurst(p, 22, 1.55, 4, Math.max(0, p.y - 0.4));
          break;
        case 'boostRing':
          if (e.index < this.world.rings.length) {
            const g = this.world.rings[e.index].glow;
            g.flash = 1;
            this.bounce?.push(p.x, p.z, g.color);
          }
          this.fx.spawnArc(hero, p, 0.22);
          this.fx.sparkBurst(p, 24, 1.6, 3.4, Math.max(0, p.y - 2.3));
          break;
        case 'pinGate':
          if (e.index < this.world.pinGates.length) {
            const g = this.world.pinGates[e.index];
            g.flash = 1;
            this.bounce?.push(p.x, p.z, g.color);
          }
          this.fx.spawnArc(hero, p, 0.26);
          this.fx.sparkBurst(p, 16, 1.3, 3.2, Math.max(0, p.y - 3.2));
          break;
        case 'neonSlide': {
          if (e.index < this.world.archRigs.length) this.world.archRigs[e.index].igniteNow();
          const pt = this.sim.portals[e.index];
          const pp = pt.pos as number[];
          const px = Number(pp[0]);
          const pz = Number(pp[2]);
          const gy = pt.groundY != null ? Number(pt.groundY) : 0;
          const yaw = this.sim.spline.sample(Number(pt.s)).yaw;
          const rx = Math.cos(yaw);
          const rz = -Math.sin(yaw);
          const crown = this._tmpEvPos.set(px, gy + 5.25, pz);
          if (e.index < this.world.archRigs.length) {
            const rig = this.world.archRigs[e.index];
            this.bounce?.push(px, pz, rig.orangeColor);
            this.bounce?.push(px, pz, rig.cyanColor);
          }
          this.fx.spawnArc(hero, crown, 0.3);
          this.fx.spawnArc(this._tmpEvPos2.set(px - rx * 5.6, gy + 4.4, pz - rz * 5.6), crown, 0.28);
          this.fx.spawnArc(this._tmpEvPos2.set(px + rx * 5.6, gy + 4.4, pz + rz * 5.6), crown, 0.28);
          this.fx.sparkBurst(crown, 24, 1.45, 2.4, gy);
          break;
        }
        case 'chipa':
          this.fx.chipaBurst(p, 0);
          break;
        case 'terere':
          this.fx.chipaBurst(p, 2);
          this.bounce?.pushHex(p.x, p.z, '#10B981');
          break;
        case 'escudo':
          this.fx.shieldBurst(p);
          this.bounce?.pushHex(p.x, p.z, '#38BDF8');
          break;
        case 'shieldBreak':
          this.fx.shieldBurst(p);
          break;
        case 'lomada':
          this.fx.roofVault(p);
          break;
        case 'waterSplash':
          this.fx.waterSplash(p);
          break;
        case 'terereTurbo':
          this.fx.chipaBurst(p, 2);
          this.fx.spawnArc(hero, p, 0.26);
          break;
        case 'lapComplete':
          this.fx.finaleFireworks(hero);
          break;
      }
    }
    this.sim.events.length = 0;
  }

  private syncPlasma(dt: number): void {
    for (let i = 0; i < this.world.rings.length; i++) {
      const g = this.world.rings[i].glow;
      if (g.flash > 0) {
        g.flash = Math.max(0, g.flash - dt * 3.5);
        g.glow = lerp(1.25, 2.2, g.flash);
      } else {
        g.glow = this.sim.ringHit[i] ? 1.25 : 0.72;
      }
      const pulse = 0.88 + 0.12 * Math.sin(this._time * 5.2);
      const w = clamp((g.glow - 1.1) * 0.65, 0, 0.85);
      const k = (1.25 + 2.4 * g.glow) * pulse;
      g.material.emissive.setRGB(
        lerp(g.color.r, 1.0, w),
        lerp(g.color.g, 0.99, w),
        lerp(g.color.b, 0.95, w),
      );
      g.material.emissiveIntensity = k;
    }

    for (let i = 0; i < this.world.pinGates.length; i++) {
      const g = this.world.pinGates[i];
      if (g.flash > 0) {
        g.flash = Math.max(0, g.flash - dt * 3.8);
        g.glow = lerp(1.15, 1.85, g.flash);
      } else {
        g.glow = this.sim.gateLit[i] ? 1.15 : 0.16;
      }
      g.lit = this.sim.gateLit[i];
      const fresnel = 0.3;
      const t = clamp((g.glow - 0.22) / 0.5, 0, 1);
      const litF = t * t * (3 - 2 * t);
      const dk = (0.28 + fresnel * 0.55) * g.glow;
      const pulse = 0.94 + 0.06 * Math.sin(this._time * 5.0);
      const w = clamp((g.glow - 1.0) * 0.55 + (1 - fresnel) * 0.3, 0, 0.85);
      const k = (1.85 + 2.25 * g.glow) * pulse;
      g.material.emissive.setRGB(
        lerp(0.08 + g.color.r * dk, lerp(g.color.r, 1.0, w) * k, litF),
        lerp(0.12 + g.color.g * dk, lerp(g.color.g, 0.98, w) * k, litF),
        lerp(0.20 + g.color.b * dk, lerp(g.color.b, 0.92, w) * k, litF),
      );
      g.material.emissiveIntensity = 1;
    }
  }

  private playEventSound(e: SimEvent): void {
    const a = this.soundFx;
    switch (e.kind) {
      case 'jump':
        a.play('jump');
        break;
      case 'land':
        a.play(e.value > 0.6 ? 'land_heavy' : 'land_light');
        break;
      case 'slide':
        a.play('slide');
        break;
      case 'laneChange':
        a.play(e.value < 0 ? 'lane_left' : 'lane_right');
        break;
      case 'stumble':
        a.play('stumble');
        break;
      case 'driftNearMiss':
        a.play('drift_whoosh');
        break;
      case 'nearMiss':
        a.play('near_miss');
        break;
      case 'mapsExtrude':
        a.play('maps_swell');
        break;
      case 'boostRing':
        a.play('boost_ring');
        break;
      case 'transfer':
        a.play('transfer');
        break;
      case 'pinGate':
        a.play('pin_ignition');
        break;
      case 'signIgnite':
        a.play('electric_arc');
        break;
      case 'googleLetter':
        a.play(`letter_${clamp(e.index, 0, 5)}`);
        break;
      case 'roofVault':
        a.play('roof_vault');
        break;
      case 'carDeflect':
        a.play('car_horn');
        break;
      case 'neonSlide':
        a.play('neon_arch');
        break;
      case 'skyDropLand':
        a.play('touchdown');
        break;
      case 'routeComplete':
        a.play('finale');
        break;
      case 'chipa':
        a.playSynth('chipa');
        break;
      case 'terere':
        a.playSynth('terere');
        break;
      case 'escudo':
        a.playSynth('shield_up');
        break;
      case 'shieldBreak':
        a.playSynth('shield_break');
        break;
      case 'lomada':
        a.playSynth('lomada');
        break;
      case 'waterSplash':
        a.playSynth('splash');
        break;
      case 'terereTurbo':
        a.playSynth('turbo');
        break;
      case 'lapComplete':
        a.play('finale');
        break;
    }
  }

  private syncAudio(): void {
    const a = this.soundFx;
    const playing = this.state.phase === AppPhase.playing && !this.state.photoMode;
    if (playing && this.sim.move === SimMove.railGrind) {
      a.setRailGrind(true, clamp(this.sim.speed / 38, 0.25, 1));
    } else {
      a.setRailGrind(false);
    }
    a.updateOverchargeWind(playing && this.sim.move !== SimMove.finaleOrbit ? this.sim.speed : 0);
    a.skyDropWind(
      this.state.phase === AppPhase.skyDrop && !this.state.photoMode ? clamp(this.sim.dropClock / 3.5, 0, 1) : -1,
    );
    const pill = this.state.streetPill;
    if (pill && pill.id !== this.lastPillId) {
      this.lastPillId = pill.id;
      if (!this.firstPill) a.play('street_chime');
      this.firstPill = false;
    }
  }

  private syncFx(dt: number): void {
    const f = this.fxf;
    const playing = this.state.phase === AppPhase.playing;
    const wp = WEATHER_PRESETS[this.state.weather];
    f.time = this._time;
    f.mapsMorph = this.mapsMorph;
    f.heroX = this.sim.x;
    f.heroY = this.sim.y;
    f.heroZ = this.sim.z;
    f.heroYaw = this.sim.yaw;
    f.groundY = this.sim.groundY;
    f.speed = this.sim.speed;
    f.overcharge = this.state.overchargeRatio;
    f.skyDrop = this.sim.move === SimMove.skyDrop;
    f.finale = this.sim.move === SimMove.finaleOrbit;
    f.railGrind = this.sim.move === SimMove.railGrind;
    f.wallRun = this.sim.move === SimMove.wallRun;
    f.heroVisible = this.hero.root.visible;
    f.rainVisible = this.state.phase !== AppPhase.mapsTitle && this.state.phase !== AppPhase.loading;
    f.petalMode = wp.petalMode;
    f.rainIntensity = wp.rainIntensity;
    f.camX = this.camPos.x;
    f.camY = this.camPos.y;
    f.camZ = this.camPos.z;
    f.pixelSize = (2 * Math.tan((this.camFov * Math.PI) / 180 / 2)) / 720;

    this._driftCarList.length = 0;
    for (const c of this.sim.drift) {
      this._driftCarList.push({ x: c.x, y: 0, z: c.z, yaw: c.yaw });
    }
    f.driftCars = this._driftCarList;

    const pose = this.pose;
    f.sparksActive = pose?.sparksActive ?? false;
    const co = Math.cos(this.sim.yaw);
    const si = Math.sin(this.sim.yaw);
    const an = pose?.sparksAnchorLocal ?? [0, 0.08, 0];
    f.sparkX = this.sim.x + an[0] * co + an[2] * si;
    f.sparkY = this.sim.y + an[1];
    f.sparkZ = this.sim.z - an[0] * si + an[2] * co;

    this.fx.update(dt, f);

    let sl = 0;
    if (
      !this.state.photoMode &&
      playing &&
      f.speed >= 42.0 &&
      this.sim.move !== SimMove.finaleOrbit &&
      this.sim.move !== SimMove.skyDrop
    ) {
      const i = clamp((f.speed - 42.0) / 14.0, 0, 1);
      const r = f.overcharge;
      const a = r > 0.15 ? clamp((r - 0.15) / 0.85, 0, 1) : 0;
      sl = clamp(Math.max(i * 0.42, a), 0, 1);
    }
    this.speedLinesFactor = sl;
  }

  // ------------------------------------------------------------- camera
  private spring(pos: THREE.Vector3, vel: THREE.Vector3, target: THREE.Vector3, dt: number): void {
    const w = 13.5;
    const zeta = 0.94;
    const n = 1 + 2 * zeta * w * dt;
    const r = w * w * dt;
    const i = dt * r;
    const inv = 1 / (n + i);

    const x = (n * pos.x + dt * vel.x + i * target.x) * inv;
    vel.x = (vel.x + r * (target.x - x)) / n;
    pos.x = x;

    const y = (n * pos.y + dt * vel.y + i * target.y) * inv;
    vel.y = (vel.y + r * (target.y - y)) / n;
    pos.y = y;

    const z = (n * pos.z + dt * vel.z + i * target.z) * inv;
    vel.z = (vel.z + r * (target.z - z)) / n;
    pos.z = z;
  }

  private static qs(x: number): number {
    const q = clamp(x, 0, 1);
    return q * q * q * (q * (6 * q - 15) + 10);
  }

  private static sStep(e0: number, e1: number, x: number): number {
    const q = clamp((x - e0) / (e1 - e0), 0, 1);
    return q * q * (3 - 2 * q);
  }

  private computeCamera(dt: number): void {
    const h = this.sim;
    const t = this._time;
    const shake = this.sim.trauma * this.sim.trauma;
    const sx = Math.sin(t * 37.1) * 0.42 * shake;
    const sy = Math.sin(t * 41.7 + 1.3) * 0.34 * shake;
    const shakeRoll = Math.sin(t * 29.3 + 0.7) * 0.048 * shake;

    if (this.state.photoMode) {
      this.photoCamera();
      return;
    }
    if (this.state.phase === AppPhase.loading || this.state.phase === AppPhase.mapsTitle) {
      const ov = this.getOverviewView();
      this.camPos.set(ov.cx, ov.y, ov.cz);
      this.camTarget.set(ov.cx, 0, ov.cz);
      this.camUp.set(0, 0, -1);
      this.camFov = 54;
      this.camRoll = 0;
      this.springPos.copy(this.camPos);
      this.springTgt.copy(this.camTarget);
      this.camInit = true;
      return;
    }
    if (this.state.phase === AppPhase.finale) {
      const r = this.sim.rooftop;
      const face = Number((this.level.meta.googleTower as Record<string, any>).facingYaw);
      const a = face + Math.sin(t * 0.28) * 0.34;
      const o = 15.5 + Math.cos(t * 0.28) * 1.4;
      const yy = r.y + 2.8 + Math.sin(t * 0.42) * 0.45;
      this.sim.yaw = face + Math.sin(t * 0.28) * 0.16;
      this.camPos.set(r.x + Math.sin(a) * o + sx, yy + sy, r.z + Math.cos(a) * o);
      this.camTarget.set(r.x - Math.sin(face) * 1.2, r.y + 2.15, r.z - Math.cos(face) * 1.2);
      this.camFov = 52;
      this.camRoll = shakeRoll;
      this.camUp.set(0, 1, 0);
      return;
    }

    const now = this.sim.spline.sample(h.s);
    const c = clamp((h.speed - 22) / 22, 0, 1);
    const l = lerp(3.7, 4.6, c);
    const u = h.move === SimMove.slide ? 1.3 : h.activeTransfer >= 0 ? 1.95 : lerp(1.7, 2.0, c);
    const d = lerp(13, 20, c);
    const f = this.sim.spline.sample(h.s + d);
    let px = h.x - now.tx * l + now.rx * (h.lateral * -0.18);
    let py = h.y + u;
    let pz = h.z - now.tz * l + now.rz * (h.lateral * -0.18);
    let gx = f.x + f.rx * (h.lateral * 0.42);
    let gy = h.y + clamp((f.y - h.y) * 0.35, -1.4, 1.1) + 1.55;
    let gz = f.z + f.rz * (h.lateral * 0.42);
    let fov = 58 + c * 18;
    if (h.activeRail >= 0 || h.activeWall >= 0 || h.activeTransfer >= 0) {
      fov = Math.max(fov, 70 + this.state.overchargeRatio * 8);
    }
    if (this.state.overchargeRatio > 0.05) {
      fov = Math.max(fov, lerp(68, 78, this.state.overchargeRatio));
    }
    fov = clamp(fov, 56, 78);

    const launch = this.level.route.heroGoogleLaunch as Record<string, any>;
    const trig = Number(launch.triggerS);
    const fly =
      ShibuyaSceneController.sStep(trig - 8, trig + 14, h.s) *
      (1 - ShibuyaSceneController.sStep(this.sim.spline.length - 12, this.sim.spline.length + 2, h.s));
    if (fly > 0.001) {
      const sc = (this.level.meta.googleTower as Record<string, any>).signCenter as number[];
      px += now.rx * (-3.4 * fly) - now.tx * (1.8 * fly);
      py += -0.35 * fly;
      pz += now.rz * (-3.4 * fly) - now.tz * (1.8 * fly);
      gx = lerp(gx, Number(sc[0]), 0.5 * fly);
      gy = lerp(gy, Number(sc[1]) + 3.2, 0.5 * fly);
      gz = lerp(gz, Number(sc[2]), 0.5 * fly);
      fov = lerp(fov, 68, fly * 0.65);
    }

    const w = this.sim.dropClock;
    if (this.state.phase === AppPhase.skyDrop || w < 3.5) {
      const ov = this.getOverviewView();
      let nx: number;
      let ny: number;
      let nz: number;
      let ox: number;
      let oy: number;
      let oz: number;
      let upY = 1;
      let upZ = 0;
      let fv = 60;
      if (w < 0.9) {
        const e = ShibuyaSceneController.qs(w / 0.9);
        nx = lerp(ov.cx, h.x - now.tx * 9.5, e);
        ny = lerp(ov.y, 285, e);
        nz = lerp(ov.cz, h.z - now.tz * 9.5, e);
        ox = lerp(ov.cx, h.x + now.tx * 12, e);
        oy = lerp(0, Math.max(0, h.y - 45), e);
        oz = lerp(ov.cz, h.z + now.tz * 12, e);
        const p = e;
        const m = e - 1;
        const hh = Math.max(1e-4, Math.hypot(p, m));
        upY = p / hh;
        upZ = m / hh;
        fv = lerp(54, 66, e);
      } else if (w < 3.05) {
        const e = clamp((w - 0.9) / 2.15, 0, 1);
        const dd = ShibuyaSceneController.qs(e);
        const back = lerp(9.5, l + 1.1, dd);
        const up = lerp(13, u + 1.6, dd);
        nx = h.x - now.tx * back;
        ny = h.y + up;
        nz = h.z - now.tz * back;
        const m = ShibuyaSceneController.qs(clamp((e - 0.65) / 0.35, 0, 1));
        const hx = h.x + now.tx * lerp(12, 10, dd);
        const hy = Math.max(0.5, h.y - lerp(45, 1.5, dd));
        const hz = h.z + now.tz * lerp(12, 10, dd);
        ox = lerp(hx, gx, m);
        oy = lerp(hy, gy, m);
        oz = lerp(hz, gz, m);
        fv = lerp(66, 74, Math.sin(e * Math.PI));
      } else {
        const e = ShibuyaSceneController.qs(clamp((w - 3.05) / 0.45, 0, 1));
        nx = lerp(h.x - now.tx * (l + 1.1), px, e);
        ny = lerp(h.y + u + 1.6, py, e);
        nz = lerp(h.z - now.tz * (l + 1.1), pz, e);
        ox = lerp(h.x + now.tx * 10, gx, e);
        oy = lerp(h.y + 1.1, gy, e);
        oz = lerp(h.z + now.tz * 10, gz, e);
        fv = lerp(66, fov, e);
      }
      const inv = 1 / Math.max(dt, 1e-4);
      if (this.camInit) {
        this.springVel.set((nx - this.springPos.x) * inv, (ny - this.springPos.y) * inv, (nz - this.springPos.z) * inv);
        this.springTgtVel.set(
          (ox - this.springTgt.x) * inv,
          (oy - this.springTgt.y) * inv,
          (oz - this.springTgt.z) * inv,
        );
      }
      this.springPos.set(nx, ny, nz);
      this.springTgt.set(ox, oy, oz);
      this.camPos.set(nx + sx, ny + sy, nz);
      this.camTarget.set(ox, oy, oz);
      this.camFov = fv;
      this.camRoll = shakeRoll;
      this.camUp.set(0, upY, upZ);
      this.camInit = true;
      return;
    }

    if (!this.camInit) {
      this.springPos.set(px, py, pz);
      this.springTgt.set(gx, gy, gz);
      this.camInit = true;
    } else {
      this._tmpGoalPos.set(px, py, pz);
      this._tmpGoalTgt.set(gx, gy, gz);
      this.spring(this.springPos, this.springVel, this._tmpGoalPos, dt);
      this.spring(this.springTgt, this.springTgtVel, this._tmpGoalTgt, dt);
    }

    const bob = 0.022 * Math.sin(t * 2.1);
    this.camPos.set(this.springPos.x + sx, this.springPos.y + bob + sy, this.springPos.z);
    this.camTarget.copy(this.springTgt);
    this.camFov = lerp(this.camFov, fov, 0.14);
    this.camRoll = lerp(this.camRoll, -this.sim.bank * 0.24 + shakeRoll, 0.18);
    this.camUp.set(0, 1, 0);
  }

  private presetCamera(p: PhotoPreset): { pos: [number, number, number]; tgt: [number, number, number]; fov: number } {
    switch (p) {
      case PhotoPreset.scramble: {
        const pan = (this.level.meta.asuncionLandmarks as Record<string, any>)?.panteon;
        const px = Number(pan?.x ?? -1603);
        const pz = Number(pan?.z ?? -16);
        return { pos: [px + 34, 22, pz + 44], tgt: [px, 10, pz], fov: 54 };
      }
      case PhotoPreset.skyline: {
        const gt = this.level.meta.googleTower as Record<string, any>;
        const e = gt.signCenter as number[];
        const yaw = Number(gt.facingYaw);
        return {
          pos: [Number(e[0]) + Math.sin(yaw - 0.18) * 44, 30, Number(e[2]) + Math.cos(yaw - 0.18) * 44],
          tgt: [Number(e[0]), Number(e[1] ?? 24), Number(e[2])],
          fov: 54,
        };
      }
      case PhotoPreset.hero: {
        const n = this.sim.yaw + 0.62;
        return {
          pos: [this.sim.x - Math.sin(n) * 4.4, this.sim.y + 1.85, this.sim.z - Math.cos(n) * 4.4],
          tgt: [this.sim.x, this.sim.y + 1.15, this.sim.z],
          fov: 50,
        };
      }
    }
  }

  private photoCamera(): void {
    const p = this.state.photoPreset;
    if (this.poPreset !== p) {
      this.setPhotoGoal(p, this.poPreset == null);
      this.poPreset = p;
    }
    const e = 0.16;
    const l = PHOTO_LIMITS[p];
    let r = this.goYaw - this.poYaw;
    while (r > Math.PI) r -= 2 * Math.PI;
    while (r < -Math.PI) r += 2 * Math.PI;
    this.poYaw += r * e;
    this.poPitch = clamp(lerp(this.poPitch, this.goPitch, e), l[2], l[3]);
    this.poRadius = clamp(lerp(this.poRadius, this.goRadius, e), l[0], l[1]);
    this.poFov = lerp(this.poFov, this.goFov, e);
    this.poTarget.lerp(this.goTarget, e);
    const cp = Math.cos(this.poPitch);
    const a = this.poTarget.x + this.poRadius * cp * Math.sin(this.poYaw);
    const o = Math.max(1.4, this.poTarget.y + this.poRadius * Math.sin(this.poPitch));
    const s = this.poTarget.z + this.poRadius * cp * Math.cos(this.poYaw);
    this.safePhotoPos(this.poTarget, a, o, s, this.camPos);
    this.camTarget.copy(this.poTarget);
    this.camFov = this.poFov;
    this.camUp.set(0, 1, 0);
    this.camRoll = 0;
  }

  private safePhotoPos(t: THREE.Vector3, wx: number, wy: number, wz: number, out: THREE.Vector3): void {
    const cols = this.world.photoColliders;
    let o = wx;
    let sy = Math.max(1.4, wy);
    let c = wz;
    const dx = o - t.x;
    const dy = sy - t.y;
    const dz = c - t.z;
    const p = Math.hypot(dx, dy, dz);
    if (p > 0.05) {
      const ix = dx / p;
      const iy = dy / p;
      const iz = dz / p;
      let h = p;
      const g = 1.45;
      const gy = 0.65;
      for (const b of cols) {
        const hit = this.rayBox(
          t.x,
          t.y,
          t.z,
          ix,
          iy,
          iz,
          h,
          b[0] - g,
          b[2] - gy,
          b[4] - g,
          b[1] + g,
          b[3] + gy,
          b[5] + g,
        );
        if (hit) {
          if (hit[0] > 0.12) {
            const e = Math.max(2.6, hit[0] - 0.55);
            if (e < h) h = e;
          } else if (hit[1] > 0.12 && h <= hit[1]) {
            const e = Math.max(2.6, Math.min(h, 3.0));
            if (e < h) h = e;
          }
        }
      }
      if (h < p) {
        o = t.x + ix * h;
        sy = Math.max(1.4, t.y + iy * h);
        c = t.z + iz * h;
      }
    }

    const m = 1.35;
    const hh = 0.55;
    for (let it = 0; it < 3; it++) {
      let moved = false;
      for (const b of cols) {
        const r0 = b[0] - m;
        const i0 = b[1] + m;
        const a0 = b[2] - hh;
        const u0 = b[3] + hh;
        const d0 = b[4] - m;
        const f0 = b[5] + m;
        if (o > r0 && o < i0 && sy > a0 && sy < u0 && c > d0 && c < f0) {
          const tl = o - r0;
          const ar = i0 - o;
          const lz = c - d0;
          const pz = f0 - c;
          const my = u0 - sy;
          if (b[3] <= 25 && my <= 4.8) {
            sy = u0 + 0.55;
          } else {
            const e = Math.min(tl, ar, lz, pz);
            if (my < e && b[3] <= 40) sy = u0 + 0.55;
            else if (e === tl) o = r0 - 0.15;
            else if (e === ar) o = i0 + 0.15;
            else if (e === lz) c = d0 - 0.15;
            else c = f0 + 0.15;
          }
          sy = Math.max(1.4, sy);
          moved = true;
        }
      }
      if (!moved) break;
    }
    out.set(o, sy, c);
  }

  private rayBox(
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    maxT: number,
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
  ): [number, number] | null {
    let tmin = -Infinity;
    let tmax = Infinity;
    const axes: [number, number, number, number][] = [
      [ox, dx, x0, x1],
      [oy, dy, y0, y1],
      [oz, dz, z0, z1],
    ];
    for (const [o, d, lo, hi] of axes) {
      if (Math.abs(d) > 1e-7) {
        let a = (lo - o) / d;
        let b = (hi - o) / d;
        if (a > b) {
          const t = a;
          a = b;
          b = t;
        }
        if (a > tmin) tmin = a;
        if (b < tmax) tmax = b;
      } else if (o < lo || o > hi) {
        return null;
      }
    }
    if (tmax < Math.max(0, tmin) || tmin > maxT) return null;
    return [tmin, tmax];
  }

  applyCamera(cam: THREE.PerspectiveCamera): void {
    cam.position.copy(this.camPos);
    this._tmpUp.copy(this.camUp);
    if (Math.abs(this.camRoll) > 1e-4) {
      this._tmpFwd.subVectors(this.camTarget, this.camPos).normalize();
      this._tmpQuat.setFromAxisAngle(this._tmpFwd, this.camRoll);
      this._tmpUp.applyQuaternion(this._tmpQuat);
    }
    cam.up.copy(this._tmpUp);
    cam.lookAt(this.camTarget);
    if (Math.abs(cam.fov - this.camFov) > 1e-3) {
      cam.fov = this.camFov;
      cam.updateProjectionMatrix();
    }
  }

  dispose(): void {
    this.envDispose?.();
    this.texDispose?.dispose();
    this.props?.dispose();
    this.world?.dispose();
    this.hero?.dispose();
    this.fx?.dispose();
    if (this.skyRig) {
      this.skyRig.mesh.geometry.dispose();
      this.skyRig.material.dispose();
    }
    for (const d of this.extraDisposables) d.dispose();
  }
}
