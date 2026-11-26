import * as THREE from 'three';

const PANEL_COLORS = [
  16731904, 3718648, 4359668, 16497669, 15352629, 3450963, 16734751, 3900150,
  16731904, 3718648, 4359668, 16497669, 4359668, 15352629, 3450963, 16731904,
];

/**
 * Port of the original `Vg()` PMREM environment: a 60 m moonlit sky dome
 * ringed by 16 vertical neon panels (2.4 x 12.5 m at r = 42 m, color x 0.58),
 * prefiltered into a crisp PMREM envMap so glossy wall-runs, wet asphalt, rails,
 * and drift fleet reflect Tokyo's neon lights.
 */
export function buildNeonEnvironment(renderer: THREE.WebGLRenderer): {
  envMap: THREE.Texture;
  dispose: () => void;
} {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const vgScene = new THREE.Scene();

  const skyGeo = new THREE.SphereGeometry(60, 32, 20);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vDir;
      void main() {
        float hh = clamp(vDir.y, -1.0, 1.0);
        vec3 zen = vec3(0.0065, 0.0175, 0.0580);
        vec3 mid = vec3(0.0175, 0.0480, 0.1580);
        vec3 hor = vec3(0.0380, 0.0980, 0.2680);
        vec3 gnd = vec3(0.0055, 0.0095, 0.0220);
        vec3 col;
        if (hh >= 0.0) {
          col = mix(hor, mix(mid, zen, smoothstep(0.14, 0.72, hh)), smoothstep(0.0, 0.45, hh));
        } else {
          float below = 1.0 - smoothstep(-0.35, 0.0, hh);
          col = mix(hor * 0.5, gnd, below);
        }
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  vgScene.add(new THREE.Mesh(skyGeo, skyMat));

  const panelGeo = new THREE.PlaneGeometry(2.4, 12.5);
  const panelMats: THREE.MeshBasicMaterial[] = [];
  for (let e = 0; e < 16; e++) {
    const t = (e / 16) * Math.PI * 2;
    const col = new THREE.Color(PANEL_COLORS[e]);
    col.multiplyScalar(0.58);
    const mat = new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide });
    panelMats.push(mat);
    const mesh = new THREE.Mesh(panelGeo, mat);
    const yc = 6.4 + (e % 3) * 2.6;
    mesh.position.set(Math.cos(t) * 42, yc, Math.sin(t) * 42);
    mesh.lookAt(0, yc, 0);
    vgScene.add(mesh);
  }

  const rt = pmrem.fromScene(vgScene, 0.04);

  skyGeo.dispose();
  skyMat.dispose();
  panelGeo.dispose();
  for (const m of panelMats) m.dispose();
  pmrem.dispose();

  return {
    envMap: rt.texture,
    dispose: () => rt.dispose(),
  };
}

/**
 * Unfogged camera-centered ShibuyaNightSkyDome sphere with the procedural
 * cloud band + city horizon glow GLSL fragment shader.
 */
export function buildSkyDome(radius = 2600): THREE.Mesh {
  const geo = new THREE.SphereGeometry(radius, 48, 28);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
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
        vec3 zen = vec3(0.0085, 0.0220, 0.0680);
        vec3 mid = vec3(0.0240, 0.0620, 0.1760);
        vec3 hor = vec3(0.0520, 0.1220, 0.2960);
        vec2 cu = d.xz / (d.y + 0.26) * 1.4;
        float cloud = d.y > -0.25
          ? vnoise(cu * 2.1) * 0.65 + vnoise(cu * 4.6) * 0.35
          : 0.0;
        float band = smoothstep(0.03, 0.34, h) * (1.0 - smoothstep(0.45, 0.88, h));
        float cl = smoothstep(0.40, 0.76, cloud) * band;
        float az = atan(d.z, d.x);
        float glow = exp(-h * 7.2);
        float warm = 0.5 + 0.5 * sin(az * 2.0 + 0.6);
        float cool = 0.5 + 0.5 * cos(az * 3.0 - 1.1);
        vec3 cc = vec3(0.014, 0.028, 0.062);
        vec3 wc = vec3(0.048, 0.016, 0.008);
        vec3 kc = vec3(0.018, 0.045, 0.105);
        vec3 col = mix(hor, mid, smoothstep(0.0, 0.26, h));
        col = mix(col, zen, smoothstep(0.20, 0.78, h));
        col += cc * cl;
        col += wc * glow * (0.24 + 0.24 * warm);
        col += kc * glow * (0.32 + 0.24 * cool);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'AsuncionNightSkyDome';
  mesh.frustumCulled = false;
  return mesh;
}
