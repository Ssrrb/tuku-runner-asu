import { AsuncionWeather, GameMode } from './asuncionTheme';
import { OsmSourceMode } from './asuncionRoute';

export enum AppPhase {
  loading = 'loading',
  mapsTitle = 'mapsTitle',
  skyDrop = 'skyDrop',
  playing = 'playing',
  finale = 'finale',
  gameOver = 'gameOver',
}

export enum ParkourMove {
  skyDrop = 'CAÍDA LIBRE',
  sprint = 'CARRERA',
  overcharge = 'SOBRECARGA',
  terereTurbo = 'TERERÉ TURBO',
  jump = 'SALTO',
  airFlip = 'GIRO AÉREO',
  slide = 'DESLIZE',
  railGrind = 'RIEL NEÓN',
  wallRun = 'MURO',
  roofVault = 'SALTO TECHO',
  surfColectivo = 'SURF COLECTIVO',
  lomada = 'SALTO LOMADA',
  neonSlide = 'ARCO NEÓN',
  pinBeacon = 'IMPULSO',
  stumble = 'TROPIEZO',
  carDeflect = 'DESVÍO',
  hoodBounce = 'REBOTE',
  sideDeflect = 'ROCE',
  finaleOrbit = 'META',
}

export enum CalloutAccent {
  neon = 'neon',
  gold = 'gold',
  danger = 'danger',
  google = 'google',
  vault = 'vault',
  neonSlide = 'neonSlide',
}

export enum PhotoPreset {
  hero = 'hero',
  scramble = 'scramble',
  skyline = 'skyline',
}

export interface ActionCallout {
  id: number;
  label: string;
  bonus: string;
  accent: CalloutAccent;
  createdAt: number;
  duration: number;
}

export interface StreetPill {
  id: number;
  ja: string;
  en: string;
  shield: string | null;
  isRail: boolean;
  createdAt: number;
}

export interface StreetSegment {
  sStart: number;
  sEnd: number;
  ja: string;
  miniEn: string;
  shield: string | null;
  shortEn: string;
  isRail: boolean;
}

export function streetHeaderLabel(seg: StreetSegment): string {
  return `${seg.ja} · ${seg.miniEn}`;
}

type Listener = () => void;

export class GameState {
  static readonly overchargeKmh = 148.0;
  static readonly maxLives = 3;
  static readonly lifeBonus = 5000;

  readonly demo: boolean;
  private listeners = new Set<Listener>();

  lives = GameState.maxLives;
  finaleLifeBonus = 0;

  phase: AppPhase = AppPhase.loading;
  move: ParkourMove = ParkourMove.skyDrop;

  weather: AsuncionWeather = 'atardecer';
  gameMode: GameMode = 'ruta';
  chipas = 0;
  terereCharge = 0;
  terereTurboTimer = 0;
  hasShield = false;
  lap = 1;

  loadingProgress = 0.0;
  loadingLabel = 'Cargando Asunción...';

  osmMode: OsmSourceMode = 'bundled';
  osmSyncing = false;
  osmBuildingCount = 0;
  osmError: string | null = null;

  score = 0;
  speedKmh = 0.0;
  maxSpeedKmh = 0.0;
  combo = 1;
  runTimeSec = 0.0;
  elapsed = 0.0;

  overchargeRatio = 0.0;
  routeS = 0.0;
  routeLength = 3695.0;

  heroX = -1586.4;
  heroZ = 37.6;
  heroHeading = 1.03;

  street: StreetSegment | null = null;

  autoPilot = false;
  muted = false;
  photoMode = false;
  photoPreset: PhotoPreset = PhotoPreset.hero;

  onboardingVisible = false;
  readonly googleLettersLit: boolean[] = [false, false, false, false, false, false];

  callout: ActionCallout | null = null;
  private nextCalloutId = 1;
  streetPill: StreetPill | null = null;
  private playTime = 0;

  constructor(demo = false) {
    this.demo = demo;
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  notifyListeners(): void {
    for (const fn of this.listeners) fn();
  }

  get isGameplay(): boolean {
    return (
      this.phase === AppPhase.skyDrop ||
      this.phase === AppPhase.playing ||
      this.phase === AppPhase.finale ||
      this.phase === AppPhase.gameOver
    );
  }

  get runEnded(): boolean {
    return this.phase === AppPhase.finale || this.phase === AppPhase.gameOver;
  }

  get speedOvercharge(): boolean {
    return (
      this.phase === AppPhase.playing &&
      (this.speedKmh >= GameState.overchargeKmh || this.overchargeRatio >= 0.58)
    );
  }

  get highChain(): boolean {
    return this.combo >= 4;
  }

  get displayMove(): ParkourMove {
    if (this.phase === AppPhase.skyDrop) return ParkourMove.skyDrop;
    if (
      this.terereTurboTimer > 0 &&
      (this.move === ParkourMove.sprint || this.move === ParkourMove.overcharge)
    ) {
      return ParkourMove.terereTurbo;
    }
    if (this.speedOvercharge && this.move === ParkourMove.sprint) {
      return ParkourMove.overcharge;
    }
    return this.move;
  }

  setWeather(w: AsuncionWeather): void {
    if (this.weather === w) return;
    this.weather = w;
    this.notifyListeners();
  }

  setGameMode(m: GameMode): void {
    if (this.gameMode === m) return;
    this.gameMode = m;
    this.notifyListeners();
  }

  setLoading(value: number, label: string): void {
    this.loadingProgress = Math.max(0, Math.min(1, value));
    this.loadingLabel = label;
    this.notifyListeners();
  }

  setOsmStatus(
    mode: OsmSourceMode,
    buildingCount: number,
    syncing: boolean,
    error: string | null = null,
  ): void {
    this.osmMode = mode;
    this.osmBuildingCount = buildingCount;
    this.osmSyncing = syncing;
    this.osmError = error;
    this.notifyListeners();
  }

  finishLoading(): void {
    this.loadingProgress = 1.0;
    this.phase = AppPhase.mapsTitle;
    this.notifyListeners();
  }

  beginRun(): void {
    this.phase = AppPhase.skyDrop;
    this.move = ParkourMove.skyDrop;
    this.score = 0;
    this.lives = GameState.maxLives;
    this.finaleLifeBonus = 0;
    this.speedKmh = 0;
    this.maxSpeedKmh = 0;
    this.combo = 1;
    this.runTimeSec = 0;
    this.overchargeRatio = 0;
    this.routeS = 0;
    this.chipas = 0;
    this.terereCharge = 0;
    this.terereTurboTimer = 0;
    this.hasShield = false;
    this.lap = 1;
    this.photoMode = false;
    this.photoPreset = PhotoPreset.hero;
    this.onboardingVisible = false;
    this.callout = null;
    this.streetPill = null;
    for (let i = 0; i < 6; i++) {
      this.googleLettersLit[i] = false;
    }
    this.notifyListeners();
  }

  landFromSkyDrop(): void {
    this.phase = AppPhase.playing;
    this.move = ParkourMove.sprint;
    this.playTime = 0;
    this.onboardingVisible = !this.autoPilot;
    this.notifyListeners();
  }

  loseLife(): boolean {
    if (this.phase !== AppPhase.playing || this.lives <= 0) return false;
    this.lives--;
    if (this.lives > 0) return false;
    this.phase = AppPhase.gameOver;
    this.autoPilot = false;
    this.onboardingVisible = false;
    this.streetPill = null;
    this.callout = null;
    this.notifyListeners();
    return true;
  }

  enterFinale(): void {
    this.finaleLifeBonus = this.lives * GameState.lifeBonus;
    this.score += this.finaleLifeBonus;
    this.phase = AppPhase.finale;
    this.autoPilot = false;
    this.move = ParkourMove.finaleOrbit;
    this.onboardingVisible = false;
    this.streetPill = null;
    this.notifyListeners();
  }

  toggleAutoPilot(): void {
    if (!this.demo) return;
    this.autoPilot = !this.autoPilot;
    if (this.autoPilot) this.onboardingVisible = false;
    this.notifyListeners();
  }

  toggleMute(): void {
    this.muted = !this.muted;
    this.notifyListeners();
  }

  togglePhotoMode(): void {
    if (!this.demo || !this.isGameplay) return;
    this.photoMode = !this.photoMode;
    this.notifyListeners();
  }

  setPhotoPreset(p: PhotoPreset): void {
    this.photoPreset = p;
    this.notifyListeners();
  }

  dismissOnboarding(): void {
    if (!this.onboardingVisible) return;
    this.onboardingVisible = false;
    this.notifyListeners();
  }

  showCallout(
    label: string,
    opts?: {
      bonus?: string;
      accent?: CalloutAccent;
      duration?: number;
    },
  ): void {
    this.callout = {
      id: this.nextCalloutId++,
      label,
      bonus: opts?.bonus ?? '',
      accent: opts?.accent ?? CalloutAccent.neon,
      createdAt: this.elapsed,
      duration: opts?.duration ?? 1.85,
    };
    this.notifyListeners();
  }

  award(basePoints: number, bumpCombo = false): number {
    if (bumpCombo) {
      this.combo = Math.max(1, Math.min(12, this.combo + 1));
    }
    const gained = basePoints * this.combo;
    this.score += gained;
    return gained;
  }

  resetCombo(): void {
    this.combo = 1;
  }

  static formatInt(v: number): string {
    const absStr = Math.abs(Math.trunc(v)).toString();
    let out = v < 0 ? '-' : '';
    for (let i = 0; i < absStr.length; i++) {
      if (i > 0 && (absStr.length - i) % 3 === 0) out += ',';
      out += absStr[i];
    }
    return out;
  }

  static formatRunTime(sec: number): string {
    const m = Math.floor(sec / 60);
    const s = sec - m * 60;
    return `${String(m).padStart(2, '0')}:${s.toFixed(1).padStart(4, '0')}`;
  }

  showStreetPill(seg: StreetSegment): void {
    if (this.phase !== AppPhase.playing || this.photoMode) return;
    const en = seg.shortEn.toUpperCase();
    this.streetPill = {
      id: this.nextCalloutId++,
      ja: seg.ja,
      en,
      shield: seg.shield,
      isRail: seg.isRail || seg.shield === 'LOOP' || seg.shield === 'COST',
      createdAt: this.elapsed,
    };
  }

  tick(dt: number): void {
    this.elapsed += dt;
    if (this.phase === AppPhase.playing) {
      this.runTimeSec += dt;
      this.playTime += dt;
      if (this.onboardingVisible && this.playTime >= 4) {
        this.onboardingVisible = false;
      }
    }
    const sp = this.streetPill;
    if (sp && (this.elapsed - sp.createdAt >= 1.8 || this.photoMode)) {
      this.streetPill = null;
    }
    if (this.speedKmh > this.maxSpeedKmh) this.maxSpeedKmh = this.speedKmh;
    const c = this.callout;
    if (c && this.elapsed - c.createdAt > c.duration) {
      this.callout = null;
    }
    this.notifyListeners();
  }
}
