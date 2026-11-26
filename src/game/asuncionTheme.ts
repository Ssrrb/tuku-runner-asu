import * as THREE from 'three';

export type AsuncionWeather = 'atardecer' | 'noche' | 'tormenta';
export type GameMode = 'ruta' | 'infinito';

export interface WeatherPreset {
  id: AsuncionWeather;
  label: string;
  skyZenith: string;
  skyMid: string;
  skyHorizon: string;
  warmGlow: string;
  coolGlow: string;
  sunDir: [number, number, number];
  sunColor: string;
  sunStrength: number;
  stars: number;
  cloudDensity: number;
  fogColor: string;
  fogDensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  keyColor: string;
  keyIntensity: number;
  keyPos: [number, number, number];
  rimColor: string;
  rimIntensity: number;
  waterColor: string;
  waterEmissive: string;
  waterEmissiveIntensity: number;
  asphaltColor: string;
  asphaltEnvIntensity: number;
  rainIntensity: number;
  exposure: number;
  bloomStrength: number;
  petalMode: 'petals' | 'fireflies' | 'rain';
}

export const WEATHER_PRESETS: Record<AsuncionWeather, WeatherPreset> = {
  atardecer: {
    id: 'atardecer',
    label: 'Atardecer',
    skyZenith: '#0B1638',
    skyMid: '#3B2554',
    skyHorizon: '#E06B38',
    warmGlow: '#FF9E44',
    coolGlow: '#38BDF8',
    sunDir: [-0.62, 0.14, -0.77],
    sunColor: '#FFD27D',
    sunStrength: 1.0,
    stars: 0.25,
    cloudDensity: 0.55,
    fogColor: '#2B2240',
    fogDensity: 1.45e-4,
    hemiSky: '#FDBA74',
    hemiGround: '#2A223B',
    hemiIntensity: 0.68,
    keyColor: '#FFBE78',
    keyIntensity: 1.65,
    keyPos: [-124, 52, -154],
    rimColor: '#38BDF8',
    rimIntensity: 0.55,
    waterColor: '#133154',
    waterEmissive: '#3D274D',
    waterEmissiveIntensity: 0.42,
    asphaltColor: '#171E2E',
    asphaltEnvIntensity: 0.34,
    rainIntensity: 0.15,
    exposure: 1.15,
    bloomStrength: 0.34,
    petalMode: 'petals',
  },
  noche: {
    id: 'noche',
    label: 'Noche',
    skyZenith: '#020714',
    skyMid: '#071430',
    skyHorizon: '#102854',
    warmGlow: '#FF5A1A',
    coolGlow: '#38BDF8',
    sunDir: [0.65, 0.44, -0.62],
    sunColor: '#DBEAFE',
    sunStrength: 0.52,
    stars: 0.92,
    cloudDensity: 0.35,
    fogColor: '#122240',
    fogDensity: 1.85e-4,
    hemiSky: '#7AA4E6',
    hemiGround: '#2A3A56',
    hemiIntensity: 0.48,
    keyColor: '#DBEAFF',
    keyIntensity: 1.28,
    keyPos: [148, 96, -95],
    rimColor: '#FFB778',
    rimIntensity: 0.32,
    waterColor: '#071B36',
    waterEmissive: '#0D2E59',
    waterEmissiveIntensity: 0.44,
    asphaltColor: '#111C2D',
    asphaltEnvIntensity: 0.28,
    rainIntensity: 0.25,
    exposure: 1.18,
    bloomStrength: 0.38,
    petalMode: 'fireflies',
  },
  tormenta: {
    id: 'tormenta',
    label: 'Tormenta',
    skyZenith: '#050912',
    skyMid: '#0F1B2E',
    skyHorizon: '#1D324A',
    warmGlow: '#2DD4BF',
    coolGlow: '#60A5FA',
    sunDir: [0.25, 0.55, -0.79],
    sunColor: '#93C5FD',
    sunStrength: 0.16,
    stars: 0.0,
    cloudDensity: 0.95,
    fogColor: '#142336',
    fogDensity: 2.55e-4,
    hemiSky: '#64748B',
    hemiGround: '#1E293B',
    hemiIntensity: 0.52,
    keyColor: '#93C5FD',
    keyIntensity: 0.95,
    keyPos: [60, 120, -140],
    rimColor: '#38BDF8',
    rimIntensity: 0.65,
    waterColor: '#091A2E',
    waterEmissive: '#102F4A',
    waterEmissiveIntensity: 0.5,
    asphaltColor: '#0C1422',
    asphaltEnvIntensity: 0.56,
    rainIntensity: 1.0,
    exposure: 1.12,
    bloomStrength: 0.42,
    petalMode: 'rain',
  },
};

export interface AsuncionSkyRig {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  update: (time: number, weather: AsuncionWeather, lightningFlash: number) => void;
}

export function buildAsuncionSkyDome(radius = 2600): AsuncionSkyRig {
  const preset = WEATHER_PRESETS.atardecer;
  const geo = new THREE.SphereGeometry(radius, 48, 28);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uZenith: { value: new THREE.Color(preset.skyZenith) },
      uMid: { value: new THREE.Color(preset.skyMid) },
      uHorizon: { value: new THREE.Color(preset.skyHorizon) },
      uWarmGlow: { value: new THREE.Color(preset.warmGlow) },
      uCoolGlow: { value: new THREE.Color(preset.coolGlow) },
      uSunDir: { value: new THREE.Vector3(...preset.sunDir).normalize() },
      uSunCol: { value: new THREE.Color(preset.sunColor) },
      uSunStrength: { value: preset.sunStrength },
      uStars: { value: preset.stars },
      uClouds: { value: preset.cloudDensity },
      uLightning: { value: 0 },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uZenith;
      uniform vec3 uMid;
      uniform vec3 uHorizon;
      uniform vec3 uWarmGlow;
      uniform vec3 uCoolGlow;
      uniform vec3 uSunDir;
      uniform vec3 uSunCol;
      uniform float uSunStrength;
      uniform float uStars;
      uniform float uClouds;
      uniform float uLightning;
      varying vec3 vDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y, 0.0, 1.0);

        vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.24, h));
        col = mix(col, uZenith, smoothstep(0.18, 0.78, h));

        // Subtropical clouds drifting across the sky
        vec2 cu = d.xz / (max(d.y, 0.04) + 0.24) * 1.35 + vec2(uTime * 0.008, uTime * 0.004);
        float cloud = d.y > -0.15
          ? vnoise(cu * 2.1) * 0.62 + vnoise(cu * 4.8) * 0.38
          : 0.0;
        float band = smoothstep(0.02, 0.32, h) * (1.0 - smoothstep(0.45, 0.92, h));
        float cl = smoothstep(0.38, 0.78, cloud) * band * uClouds;

        // Sun / Moon disc + atmospheric Mie scatter over Bahia de Asuncion
        float sunDot = max(dot(d, normalize(uSunDir)), 0.0);
        float sunDisc = smoothstep(0.9978, 0.9993, sunDot) * uSunStrength;
        float sunHalo = pow(sunDot, 10.0) * 0.42 * uSunStrength + pow(sunDot, 48.0) * 0.55 * uSunStrength;

        float az = atan(d.z, d.x);
        float glow = exp(-h * 6.4);
        float warmWave = 0.5 + 0.5 * sin(az * 2.0 + 0.6);
        float coolWave = 0.5 + 0.5 * cos(az * 3.0 - 1.1);

        col += uWarmGlow * glow * (0.14 + 0.16 * warmWave);
        col += uCoolGlow * glow * (0.10 + 0.12 * coolWave);
        col = mix(col, mix(uMid * 1.15, uWarmGlow * 0.45 + uHorizon * 0.45, pow(sunDot, 3.0)), cl * 0.68);
        col += uSunCol * (sunHalo + sunDisc * 1.8);

        // Crisp southern-hemisphere starfield when night/dusk is active
        if (uStars > 0.02 && h > 0.08) {
          vec2 starUv = floor(vec2(az * 95.0, h * 180.0));
          float st = hash21(starUv);
          if (st > 0.992) {
            float tw = 0.65 + 0.35 * sin(uTime * 2.8 + st * 90.0);
            col += vec3(0.85, 0.92, 1.0) * uStars * smoothstep(0.08, 0.42, h) * tw * 0.65;
          }
        }

        // Summer storm sheet-lightning flash
        if (uLightning > 0.005) {
          col += vec3(0.55, 0.72, 1.0) * uLightning * (0.45 + cl * 1.2);
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'AsuncionDynamicSkyDome';
  mesh.frustumCulled = false;

  return {
    mesh,
    material: mat,
    update(time: number, weather: AsuncionWeather, lightningFlash: number) {
      const p = WEATHER_PRESETS[weather];
      mat.uniforms.uTime.value = time;
      mat.uniforms.uZenith.value.set(p.skyZenith);
      mat.uniforms.uMid.value.set(p.skyMid);
      mat.uniforms.uHorizon.value.set(p.skyHorizon);
      mat.uniforms.uWarmGlow.value.set(p.warmGlow);
      mat.uniforms.uCoolGlow.value.set(p.coolGlow);
      mat.uniforms.uSunDir.value.set(p.sunDir[0], p.sunDir[1], p.sunDir[2]).normalize();
      mat.uniforms.uSunCol.value.set(p.sunColor);
      mat.uniforms.uSunStrength.value = p.sunStrength;
      mat.uniforms.uStars.value = p.stars;
      mat.uniforms.uClouds.value = p.cloudDensity;
      mat.uniforms.uLightning.value = lightningFlash;
    },
  };
}
