const BGM_VOLUME = 1.0;

const GUARD_MS: Record<string, number> = {
  jump: 65,
  land_light: 60,
  land_heavy: 60,
  slide: 140,
  lane_left: 55,
  lane_right: 55,
  boost_ring: 110,
  near_miss: 130,
  drift_whoosh: 125,
  transfer: 140,
  pin_ignition: 55,
  electric_arc: 42,
  street_chime: 1500,
  stumble: 180,
  gas_zap: 110,
  car_horn: 160,
  roof_vault: 110,
  neon_arch: 220,
  photo_shutter: 150,
  maps_swell: 600,
  touchdown: 400,
  google_tower: 350,
  finale: 450,
};

const ONE_SHOTS = [
  'jump', 'land_light', 'land_heavy', 'slide', 'lane_left', 'lane_right',
  'boost_ring', 'near_miss', 'drift_whoosh', 'transfer', 'pin_ignition',
  'electric_arc', 'street_chime', 'stumble', 'gas_zap', 'car_horn',
  'roof_vault', 'neon_arch', 'photo_shutter', 'maps_swell', 'touchdown',
  'google_tower', 'finale', 'letter_0', 'letter_1', 'letter_2', 'letter_3',
  'letter_4', 'letter_5',
] as const;

export class SoundFx {
  private _muted = false;
  private started = false;
  private ready = false;
  private ctx: AudioContext | null = null;
  private bgmAudio: HTMLAudioElement | null = null;
  private readonly buffers = new Map<string, AudioBuffer>();
  private readonly lastMs = new Map<string, number>();

  private railBuf: AudioBuffer | null = null;
  private windBuf: AudioBuffer | null = null;
  private skyDropBuf: AudioBuffer | null = null;
  private railSrc: AudioBufferSourceNode | null = null;
  private railGain: GainNode | null = null;
  private windSrc: AudioBufferSourceNode | null = null;
  private windGain: GainNode | null = null;
  private skyDropSrc: AudioBufferSourceNode | null = null;

  private railVol = 0;
  private windVol = 0;
  private skyDropOn = false;

  get muted(): boolean {
    return this._muted;
  }

  set muted(v: boolean) {
    this._muted = v;
    if (this.bgmAudio) {
      this.bgmAudio.volume = v ? 0 : BGM_VOLUME;
    }
    if (v) {
      this.setRailGrind(false);
      this.updateOverchargeWind(0);
      this.skyDropWind(-1);
    }
  }

  async startMusic(): Promise<void> {
    if (this.started) return;
    this.started = true;
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!this.ctx && AC) {
        this.ctx = new AC();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        await this.ctx.resume();
      }
      if (!this.bgmAudio) {
        const a = new Audio('/assets/audio/shibuya_bgm.mp3');
        a.loop = true;
        a.volume = this._muted ? 0 : BGM_VOLUME;
        this.bgmAudio = a;
      }
      await this.bgmAudio.play();
    } catch {
      this.started = false;
      return;
    }
    void this.warm();
  }

  private async loadBuf(url: string): Promise<AudioBuffer | null> {
    if (!this.ctx) return null;
    try {
      const res = await fetch(url);
      if (!res.ok) return null;
      const arr = await res.arrayBuffer();
      return await this.ctx.decodeAudioData(arr);
    } catch {
      return null;
    }
  }

  private async warm(): Promise<void> {
    if (this.ready || !this.ctx) return;
    await Promise.all([
      ...ONE_SHOTS.map(async (n) => {
        const buf = await this.loadBuf(`/assets/sfx/${n}.mp3`);
        if (buf) this.buffers.set(n, buf);
      }),
      this.loadBuf('/assets/sfx/rail_loop.wav').then((b) => {
        this.railBuf = b;
      }),
      this.loadBuf('/assets/sfx/wind_loop.wav').then((b) => {
        this.windBuf = b;
      }),
      this.loadBuf('/assets/sfx/skydrop_wind.mp3').then((b) => {
        this.skyDropBuf = b;
      }),
    ]);
    this.ready = true;
  }

  play(name: string, volume = 1): void {
    if (this._muted || !this.ready || !this.ctx) return;
    const now = performance.now();
    const g = GUARD_MS[name] ?? 35;
    if (now - (this.lastMs.get(name) ?? -100000) < g) return;
    this.lastMs.set(name, now);
    const buf = this.buffers.get(name);
    if (!buf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const gain = this.ctx.createGain();
    gain.gain.value = Math.max(0, Math.min(1, volume));
    src.connect(gain);
    gain.connect(this.ctx.destination);
    src.start();
  }

  playSynth(
    kind:
      | 'chipa'
      | 'terere'
      | 'shield_up'
      | 'shield_break'
      | 'lomada'
      | 'splash'
      | 'turbo'
      | 'thunder',
  ): void {
    if (this._muted) return;
    const nowMs = performance.now();
    const key = `synth_${kind}`;
    const minGap = kind === 'chipa' ? 45 : kind === 'thunder' ? 1400 : 95;
    if (nowMs - (this.lastMs.get(key) ?? -100000) < minGap) return;
    this.lastMs.set(key, nowMs);

    try {
      if (!this.ctx) {
        const AC =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AC) this.ctx = new AC();
      }
      if (!this.ctx) return;
      if (this.ctx.state === 'suspended') void this.ctx.resume();
    } catch {
      return;
    }

    const ctx = this.ctx;
    const t0 = ctx.currentTime;

    const tone = (
      freqA: number,
      freqB: number,
      dur: number,
      type: OscillatorType,
      peak: number,
      delay = 0,
    ) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freqA, t0 + delay);
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqB), t0 + delay + dur);
      g.gain.setValueAtTime(0.001, t0 + delay);
      g.gain.linearRampToValueAtTime(peak, t0 + delay + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0008, t0 + delay + dur);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t0 + delay);
      osc.stop(t0 + delay + dur + 0.02);
    };

    switch (kind) {
      case 'chipa':
        tone(680, 1020, 0.11, 'triangle', 0.14);
        tone(1020, 1360, 0.1, 'sine', 0.1, 0.05);
        break;
      case 'terere':
        tone(420, 630, 0.14, 'sine', 0.16);
        tone(630, 940, 0.18, 'triangle', 0.14, 0.07);
        break;
      case 'shield_up':
        tone(330, 660, 0.18, 'sine', 0.15);
        tone(520, 1040, 0.24, 'triangle', 0.14, 0.06);
        break;
      case 'shield_break':
        tone(760, 140, 0.26, 'sawtooth', 0.16);
        tone(540, 95, 0.28, 'triangle', 0.15, 0.03);
        break;
      case 'lomada':
        tone(190, 520, 0.19, 'triangle', 0.18);
        break;
      case 'splash':
        tone(280, 95, 0.16, 'sawtooth', 0.11);
        tone(180, 65, 0.19, 'sine', 0.13, 0.02);
        break;
      case 'turbo':
        tone(260, 980, 0.34, 'sawtooth', 0.16);
        tone(520, 1320, 0.38, 'triangle', 0.14, 0.05);
        break;
      case 'thunder':
        tone(95, 36, 0.72, 'sawtooth', 0.14);
        tone(68, 28, 0.85, 'triangle', 0.16, 0.06);
        break;
    }
  }

  setRailGrind(active: boolean, speedNorm = 0.85): void {
    const sn = Math.max(0, Math.min(1, speedNorm));
    const v = active && !this._muted ? 0.55 + 0.45 * sn : 0.0;
    if (Math.abs(v - this.railVol) < 0.02) return;
    const was = this.railVol;
    this.railVol = v;
    if (!this.ctx || !this.railBuf) return;
    if (v > 0 && was <= 0) {
      try {
        this.railSrc?.stop();
      } catch {}
      const src = this.ctx.createBufferSource();
      src.buffer = this.railBuf;
      src.loop = true;
      const g = this.ctx.createGain();
      g.gain.value = v;
      src.connect(g);
      g.connect(this.ctx.destination);
      src.start();
      this.railSrc = src;
      this.railGain = g;
    } else if (v > 0 && this.railGain) {
      this.railGain.gain.value = v;
    } else if (v <= 0) {
      try {
        this.railSrc?.stop();
      } catch {}
      this.railSrc = null;
      this.railGain = null;
    }
  }

  updateOverchargeWind(speedMps: number): void {
    const n = this._muted ? 0.0 : Math.max(0, Math.min(1, (speedMps - 30) / 14));
    const r = n * n * (3 - 2 * n);
    const v = r <= 0.001 ? 0.0 : r;
    if (Math.abs(v - this.windVol) < 0.03 && !(v === 0 && this.windVol > 0)) return;
    const was = this.windVol;
    this.windVol = v;
    if (!this.ctx || !this.windBuf) return;
    if (v > 0 && was <= 0) {
      try {
        this.windSrc?.stop();
      } catch {}
      const src = this.ctx.createBufferSource();
      src.buffer = this.windBuf;
      src.loop = true;
      const g = this.ctx.createGain();
      g.gain.value = v;
      src.connect(g);
      g.connect(this.ctx.destination);
      src.start();
      this.windSrc = src;
      this.windGain = g;
    } else if (v > 0 && this.windGain) {
      this.windGain.gain.value = v;
    } else if (v <= 0) {
      try {
        this.windSrc?.stop();
      } catch {}
      this.windSrc = null;
      this.windGain = null;
    }
  }

  skyDropWind(progress: number): void {
    if (progress < 0) {
      if (this.skyDropOn) {
        this.skyDropOn = false;
        try {
          this.skyDropSrc?.stop();
        } catch {}
        this.skyDropSrc = null;
      }
      return;
    }
    if (!this.skyDropOn && !this._muted && this.ctx && this.skyDropBuf) {
      this.skyDropOn = true;
      const src = this.ctx.createBufferSource();
      src.buffer = this.skyDropBuf;
      src.connect(this.ctx.destination);
      src.start(0, Math.max(0, progress * 3.5));
      this.skyDropSrc = src;
    }
  }

  playLaneSwitch(): void {
    if (this._muted) return;
    navigator.vibrate?.(8);
  }
  playJump(): void {
    if (this._muted) return;
    navigator.vibrate?.(12);
  }
  playBoostRing(): void {
    if (this._muted) return;
    navigator.vibrate?.(18);
  }
  playCrash(): void {
    if (this._muted) return;
    navigator.vibrate?.(35);
  }
  playVictory(): void {
    if (this._muted) return;
    navigator.vibrate?.([25, 30, 35]);
  }

  dispose(): void {
    try {
      this.bgmAudio?.pause();
      this.bgmAudio = null;
    } catch {}
    try {
      this.railSrc?.stop();
    } catch {}
    try {
      this.windSrc?.stop();
    } catch {}
    try {
      this.skyDropSrc?.stop();
    } catch {}
    try {
      void this.ctx?.close();
    } catch {}
    this.ctx = null;
  }
}
