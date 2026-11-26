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
  panteon: { lat: -25.2823511, lon: -57.6351263, name: 'Panteón Nacional de los Héroes' },
  plazaHeroes: { lat: -25.28255, lon: -57.63445, name: 'Plaza de la Democracia' },
  catedral: { lat: -25.281605, lon: -57.632453, name: 'Catedral Metropolitana' },
  palacio: { lat: -25.27729, lon: -57.63743, name: 'Palacio de López' },
  cabildo: { lat: -25.27895, lon: -57.63435, name: 'Centro Cultural El Cabildo' },
  plazaUruguaya: { lat: -25.28487, lon: -57.62993, name: 'Plaza Uruguaya' },
  avPeruEspana: { lat: -25.284539, lon: -57.624326, name: 'Av. Perú y Av. España' },
  iglesiaSanJose: { lat: -25.285962, lon: -57.619377, name: 'Iglesia San José' },
  edificioItaipu: { lat: -25.286809, lon: -57.61637, name: 'Av. España y Gral. Santos' },
  superseisEspana: { lat: -25.287135, lon: -57.605934, name: 'Superseis Av. España' },
  itauEspana: { lat: -25.28862, lon: -57.60242, name: 'ITAÚ España · Brasilia' },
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
