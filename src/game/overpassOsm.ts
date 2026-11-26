import { ASUNCION_BBOX, latLonToXZ } from './asuncionGeo';

export interface OverpassBuilding {
  id: number;
  name?: string;
  footprint: [number, number][];
  center: [number, number];
  area: number;
  height: number;
  levels: number;
  archStyle: 'modern_glass_tower' | 'commercial_midrise' | 'low_rise';
  facingYaw: number;
  isHeroSkyscraper?: boolean;
  sign?: string;
}

export interface OverpassPayload {
  fetchedAt: number;
  buildings: OverpassBuilding[];
  roads: {
    arterial: [number, number][][];
    secondary: [number, number][][];
    local: [number, number][][];
    pedestrian: [number, number][][];
  };
  parks: { name: string; points: [number, number][] }[];
  waterPolygons: { name: string; points: [number, number][] }[];
}

const CACHE_KEY = 'tuku_asuncion_overpass_v2';
const CACHE_TTL_MS = 1000 * 60 * 60 * 24;

let bundledOsmPromise: Promise<OverpassPayload> | null = null;

export async function loadBundledOsmAsuncion(): Promise<OverpassPayload> {
  if (!bundledOsmPromise) {
    bundledOsmPromise = fetch('/assets/data/asuncion_osm.json')
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<OverpassPayload>;
      })
      .catch((err) => {
        bundledOsmPromise = null;
        throw err;
      });
  }
  return bundledOsmPromise;
}

export function getCachedOverpassAsuncion(): OverpassPayload | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as OverpassPayload;
    if (!parsed || !Array.isArray(parsed.buildings) || parsed.buildings.length < 40) return null;
    if (Date.now() - Number(parsed.fetchedAt ?? 0) > CACHE_TTL_MS) return null;
    return parsed;
  } catch {
    return null;
  }
}

function saveCachedOverpassAsuncion(payload: OverpassPayload): void {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota issues
  }
}

function polygonArea(pts: [number, number][]): number {
  let area = 0;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    area += pts[j][0] * pts[i][1] - pts[i][0] * pts[j][1];
  }
  return Math.abs(area) * 0.5;
}

function polygonCenter(pts: [number, number][]): [number, number] {
  let sx = 0;
  let sz = 0;
  for (const p of pts) {
    sx += p[0];
    sz += p[1];
  }
  const n = Math.max(1, pts.length);
  return [Number((sx / n).toFixed(1)), Number((sz / n).toFixed(1))];
}

function estimateHeight(tags: Record<string, string>, area: number, id: number): {
  height: number;
  levels: number;
  archStyle: 'modern_glass_tower' | 'commercial_midrise' | 'low_rise';
} {
  const rawH = Number.parseFloat(String(tags.height ?? '').replace(/[^\d.]/g, ''));
  const rawLevels = Number.parseInt(String(tags['building:levels'] ?? ''), 10);
  let levels = Number.isFinite(rawLevels) && rawLevels > 0 ? Math.min(45, rawLevels) : 0;
  let height = Number.isFinite(rawH) && rawH >= 4 ? Math.min(180, rawH) : 0;

  if (height <= 0 && levels > 0) {
    height = levels * 3.6;
  } else if (height <= 0) {
    const hash = Math.abs((Math.sin(id * 12.9898) * 43758.5453) % 1);
    const bType = tags.building ?? '';
    if (bType === 'commercial' || bType === 'office' || bType === 'hotel' || area > 1800) {
      levels = 4 + Math.floor(hash * 9);
      height = levels * 3.6;
    } else if (bType === 'apartments' || area > 750) {
      levels = 3 + Math.floor(hash * 6);
      height = levels * 3.4;
    } else {
      levels = 2 + Math.floor(hash * 3);
      height = levels * 3.5;
    }
  } else if (levels <= 0) {
    levels = Math.max(2, Math.round(height / 3.5));
  }

  height = Math.max(9.5, Number(height.toFixed(1)));
  const archStyle =
    height >= 42 ? 'modern_glass_tower' : height >= 20 ? 'commercial_midrise' : 'low_rise';
  return { height, levels, archStyle };
}

function parseOsmElements(elements: any[]): OverpassPayload {
  const nodeMap = new Map<number, { lat: number; lon: number }>();
  for (const el of elements) {
    if (el?.type === 'node' && Number.isFinite(el.lat) && Number.isFinite(el.lon)) {
      nodeMap.set(Number(el.id), { lat: Number(el.lat), lon: Number(el.lon) });
    }
  }

  const seenWayIds = new Set<number>();
  const buildings: OverpassBuilding[] = [];
  const arterial: [number, number][][] = [];
  const secondary: [number, number][][] = [];
  const local: [number, number][][] = [];
  const pedestrian: [number, number][][] = [];
  const parks: { name: string; points: [number, number][] }[] = [];
  const waterPolygons: { name: string; points: [number, number][] }[] = [];

  for (const el of elements) {
    if (el?.type !== 'way') continue;
    const wid = Number(el.id ?? 0);
    if (wid > 0 && seenWayIds.has(wid)) continue;

    let coords: Array<{ lat: number; lon: number }> | null = null;
    if (Array.isArray(el.geometry) && el.geometry.length >= 2) {
      coords = el.geometry;
    } else if (Array.isArray(el.nodes) && el.nodes.length >= 2) {
      coords = [];
      for (const nid of el.nodes as number[]) {
        const nd = nodeMap.get(Number(nid));
        if (nd) coords.push(nd);
      }
    }
    if (!coords || coords.length < 2) continue;
    if (wid > 0) seenWayIds.add(wid);

    const tags = (el.tags ?? {}) as Record<string, string>;
    const pts: [number, number][] = [];
    for (const g of coords) {
      const p = latLonToXZ(g.lat, g.lon);
      if (
        pts.length === 0 ||
        Math.hypot(p[0] - pts[pts.length - 1][0], p[1] - pts[pts.length - 1][1]) >= 1.2
      ) {
        pts.push(p);
      }
    }
    if (pts.length < 2) continue;

    if (tags.building) {
      if (pts.length < 3) continue;
      if (
        pts.length > 3 &&
        Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < 0.8
      ) {
        pts.pop();
      }
      if (pts.length < 3 || pts.length > 36) continue;
      const area = polygonArea(pts);
      if (area < 45 || area > 18000) continue;
      const center = polygonCenter(pts);
      const { height, levels, archStyle } = estimateHeight(tags, area, wid || 1);
      const dx = pts[1][0] - pts[0][0];
      const dz = pts[1][1] - pts[0][1];
      const facingYaw = Number(Math.atan2(dx, dz).toFixed(3));
      buildings.push({
        id: wid || buildings.length + 1,
        name: tags.name,
        footprint: pts,
        center,
        area: Number(area.toFixed(1)),
        height,
        levels,
        archStyle,
        facingYaw,
        isHeroSkyscraper: height >= 54,
        sign: tags.name ? tags.name.toUpperCase().slice(0, 18) : undefined,
      });
    } else if (tags.highway) {
      const hw = tags.highway;
      if (hw === 'trunk' || hw === 'primary' || hw === 'trunk_link' || hw === 'primary_link') {
        arterial.push(pts);
      } else if (hw === 'secondary' || hw === 'tertiary' || hw === 'secondary_link') {
        secondary.push(pts);
      } else if (hw === 'pedestrian' || hw === 'living_street') {
        pedestrian.push(pts);
      } else if (hw === 'residential' || hw === 'unclassified') {
        local.push(pts);
      }
    } else if (tags.leisure && ['park', 'garden', 'playground'].includes(tags.leisure)) {
      if (pts.length >= 3) {
        parks.push({
          name: tags.name ?? 'Plaza de Asunción',
          points: pts,
        });
      }
    } else if (tags.natural === 'water' || tags.waterway === 'riverbank') {
      if (pts.length >= 3) {
        waterPolygons.push({
          name: tags.name ?? 'Bahía de Asunción',
          points: pts,
        });
      }
    }
  }

  // Prioritize iconic / route-corridor buildings so cache fits comfortably in localStorage
  if (buildings.length > 1500) {
    const anchors = [
      latLonToXZ(-25.2823, -57.6353),
      latLonToXZ(-25.2773, -57.6374),
      latLonToXZ(-25.2763, -57.6258),
      latLonToXZ(-25.2759, -57.6183),
      latLonToXZ(-25.2862, -57.6167),
      latLonToXZ(-25.2875, -57.6096),
      latLonToXZ(-25.2883, -57.6021),
    ];
    const score = (b: OverpassBuilding) => {
      let minD = Infinity;
      for (const [ax, az] of anchors) {
        const d = Math.hypot(b.center[0] - ax, b.center[1] - az);
        if (d < minD) minD = d;
      }
      const prox = Math.max(0, 1 - minD / 1100);
      const named = b.name ? 1.5 : 1.0;
      return (b.area * 0.15 + b.height * 25) * (0.35 + prox * 2.5) * named;
    };
    buildings.sort((a, b) => score(b) - score(a));
    buildings.length = 1500;
  }

  return {
    fetchedAt: Date.now(),
    buildings,
    roads: { arterial, secondary, local, pedestrian },
    parks,
    waterPolygons,
  };
}

async function fetchLiveFromOsmTiles(): Promise<any[]> {
  // Compact corridor tiles (minLon, minLat, maxLon, maxLat), well within OSM 0.25 sq deg limit
  const tiles = [
    '-57.6400,-25.2845,-57.6240,-25.2740',
    '-57.6240,-25.2885,-57.6105,-25.2738',
    '-57.6105,-25.2915,-57.5990,-25.2835',
  ];
  const results = await Promise.all(
    tiles.map(async (bbox) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 16000);
      try {
        const res = await fetch(
          `https://api.openstreetmap.org/api/0.6/map.json?bbox=${bbox}`,
          { signal: controller.signal },
        );
        if (!res.ok) throw new Error(`OSM API HTTP ${res.status}`);
        const data = await res.json();
        return Array.isArray(data?.elements) ? (data.elements as any[]) : [];
      } finally {
        clearTimeout(timer);
      }
    }),
  );
  return results.flat();
}

export async function fetchOverpassAsuncion(forceRefresh = false): Promise<OverpassPayload> {
  if (!forceRefresh) {
    const cached = getCachedOverpassAsuncion();
    if (cached) return cached;
  }

  const { south, west, north, east } = ASUNCION_BBOX;
  const bbox = `${south},${west},${north},${east}`;
  const query = `[out:json][timeout:25];
(
  way["building"](${bbox});
  way["highway"~"^(trunk|primary|secondary|tertiary|residential|pedestrian|living_street)$"](${bbox});
  way["leisure"~"^(park|garden|playground)$"](${bbox});
  way["natural"="water"](${bbox});
  way["waterway"="riverbank"](${bbox});
);
out geom;`;

  const endpoints = [
    'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
    'https://overpass-api.de/api/interpreter',
  ];

  let elements: any[] | null = null;
  let lastError: unknown = null;

  for (const url of endpoints) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 24000);
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
        body: `data=${encodeURIComponent(query)}`,
        signal: controller.signal,
      });
      if (!res.ok) throw new Error(`Overpass HTTP ${res.status}`);
      const json = await res.json();
      if (json && Array.isArray(json.elements) && json.elements.length > 0) {
        elements = json.elements;
        break;
      }
    } catch (err) {
      lastError = err;
    } finally {
      clearTimeout(timer);
    }
  }

  if (!elements) {
    try {
      const tileElements = await fetchLiveFromOsmTiles();
      if (tileElements.length > 0) elements = tileElements;
    } catch (err) {
      lastError = err;
    }
  }

  if (!elements || elements.length === 0) {
    throw lastError instanceof Error
      ? lastError
      : new Error('No se pudo sincronizar OpenStreetMap en vivo');
  }

  const payload = parseOsmElements(elements);
  if (payload.buildings.length < 20) {
    throw new Error('Respuesta OSM incompleta');
  }
  saveCachedOverpassAsuncion(payload);
  return payload;
}
