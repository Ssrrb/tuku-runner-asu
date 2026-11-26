export interface XZ {
  readonly x: number;
  readonly z: number;
}

export interface RouteWaypoint {
  readonly s: number;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly tx: number;
  readonly tz: number;
  readonly width: number;
  readonly surface: string;
}

export class ShibuyaLevel {
  readonly raw: Record<string, any>;
  readonly waypoints: RouteWaypoint[];

  private constructor(raw: Record<string, any>) {
    this.raw = raw;
    const wps = (this.route.waypoints as any[]) ?? [];
    this.waypoints = wps.map((w) => ({
      s: Number(w.s ?? 0),
      x: Number(w.x ?? 0),
      y: Number(w.y ?? 0),
      z: Number(w.z ?? 0),
      tx: Number(w.tx ?? 0),
      tz: Number(w.tz ?? 0),
      width: Number(w.width ?? 0),
      surface: String(w.surface ?? 'street'),
    }));
  }

  static async load(): Promise<ShibuyaLevel> {
    const res = await fetch('/assets/data/shibuya_level.json');
    if (!res.ok) {
      throw new Error(`Failed to load shibuya_level.json (${res.status})`);
    }
    const json = (await res.json()) as Record<string, any>;
    return new ShibuyaLevel(json);
  }

  get route(): Record<string, any> {
    return this.raw.route as Record<string, any>;
  }

  get overview(): Record<string, any> {
    return this.raw.overview as Record<string, any>;
  }

  get minimap(): Record<string, any> {
    return this.raw.minimap as Record<string, any>;
  }

  get meta(): Record<string, any> {
    return this.raw.meta as Record<string, any>;
  }

  get streets(): Record<string, any> {
    return this.raw.streets as Record<string, any>;
  }

  get buildings(): any[] {
    return (this.raw.buildings as any[]) ?? [];
  }

  get routeLength(): number {
    return Number(this.route.length ?? 0);
  }

  static pts(list: any): XZ[] {
    if (!Array.isArray(list)) return [];
    return list.map((p) => ({ x: Number(p[0]), z: Number(p[1]) }));
  }

  static lines(list: any): XZ[][] {
    if (!Array.isArray(list)) return [];
    return list.map((l) => ShibuyaLevel.pts(Array.isArray(l) ? l : l?.points));
  }
}
