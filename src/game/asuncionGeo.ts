export const ASUNCION_ORIGIN_LAT = -25.2825;
export const ASUNCION_ORIGIN_LON = -57.6192;

const METERS_PER_DEG_LAT = 110574.0;
const METERS_PER_DEG_LON = Math.cos((ASUNCION_ORIGIN_LAT * Math.PI) / 180) * 111320.0;

/**
 * Overpass bounding box covering Centro de Asuncion through Oficina de Arai:
 * Palacio de Lopez & Bahia (N), Panteon (W), Av. Espana & Brasilia (E), Av. Mcal. Lopez (S)
 */
export const ASUNCION_BBOX = {
  south: -25.2935,
  west: -57.6410,
  north: -25.2715,
  east: -57.5975,
} as const;

export const ASUNCION_LANDMARKS_GEO = {
  panteon: { lat: -25.28231, lon: -57.63531, name: 'Panteón Nacional de los Héroes' },
  plazaHeroes: { lat: -25.28255, lon: -57.63445, name: 'Plaza de la Democracia' },
  palacio: { lat: -25.27729, lon: -57.63743, name: 'Palacio de López' },
  cabildo: { lat: -25.27895, lon: -57.63435, name: 'Centro Cultural El Cabildo' },
  costaneraWest: { lat: -25.27565, lon: -57.63490, name: 'Av. Costanera Oeste' },
  parqueBicentenario: { lat: -25.27520, lon: -57.63110, name: 'Parque Bicentenario' },
  costaneraEast: { lat: -25.27594, lon: -57.61831, name: 'Av. José Asunción Flores' },
  plazaUruguaya: { lat: -25.28375, lon: -57.62855, name: 'Plaza Uruguaya' },
  avPeruEspana: { lat: -25.28623, lon: -57.61667, name: 'Av. Perú y Av. España' },
  oficinaArai: { lat: -25.2882732, lon: -57.6020603, name: 'Oficina de Arai · Google' },
} as const;

/**
 * Tangent-plane metric projection centered on Asuncion corridor:
 * +X = East, -X = West, -Z = North, +Z = South
 */
export function latLonToXZ(lat: number, lon: number): [number, number] {
  const x = (lon - ASUNCION_ORIGIN_LON) * METERS_PER_DEG_LON;
  const z = -(lat - ASUNCION_ORIGIN_LAT) * METERS_PER_DEG_LAT;
  return [Number(x.toFixed(1)), Number(z.toFixed(1))];
}

export function xzToLatLon(x: number, z: number): [number, number] {
  const lat = ASUNCION_ORIGIN_LAT - z / METERS_PER_DEG_LAT;
  const lon = ASUNCION_ORIGIN_LON + x / METERS_PER_DEG_LON;
  return [lat, lon];
}
