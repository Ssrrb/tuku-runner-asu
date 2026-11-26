import { buildAsuncionLevelJson, OsmSourceMode } from './asuncionRoute';
import {
  fetchOverpassAsuncion,
  getCachedOverpassAsuncion,
  loadBundledOsmAsuncion,
  OverpassPayload,
} from './overpassOsm';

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
  readonly osmMode: OsmSourceMode;
  readonly overpassError: string | null;

  private constructor(
    raw: Record<string, any>,
    osmMode: OsmSourceMode,
    overpassError: string | null,
  ) {
    this.raw = raw;
    this.osmMode = osmMode;
    this.overpassError = overpassError;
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

  static async load(
    requestedMode: OsmSourceMode = 'bundled',
    forceRefresh = false,
  ): Promise<ShibuyaLevel> {
    let payload: OverpassPayload | null = null;
    let activeMode: OsmSourceMode = 'bundled';
    let overpassError: string | null = null;

    if (requestedMode === 'overpass') {
      try {
        payload = !forceRefresh
          ? getCachedOverpassAsuncion() ?? (await fetchOverpassAsuncion(false))
          : await fetchOverpassAsuncion(true);
        activeMode = 'overpass';
      } catch (err) {
        overpassError =
          err instanceof Error
            ? err.message
            : 'No se pudo sincronizar OpenStreetMap en vivo';
        activeMode = 'bundled';
      }
    }

    if (!payload) {
      payload = await loadBundledOsmAsuncion();
    }

    const json = buildAsuncionLevelJson(payload, activeMode);
    return new ShibuyaLevel(json, activeMode, overpassError);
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
