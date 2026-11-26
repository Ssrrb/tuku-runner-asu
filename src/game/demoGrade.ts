import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

export function probeSoftwareGl(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) ?? '') : '';
    const vendorStr = ext ? String(gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) ?? '') : '';
    const s = `${rendererStr} ${vendorStr}`.toLowerCase();
    return (
      s.includes('swiftshader') ||
      s.includes('llvmpipe') ||
      s.includes('softpipe') ||
      s.includes('software') ||
      s.includes('basic render driver')
    );
  } catch {
    return false;
  }
}

const DemoGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uExposure: { value: 1.15 },
    uVignette: { value: 0.14 },
    uGrain: { value: 0.006 },
    uTime: { value: 0.0 },
    uSpeedLines: { value: 0.0 },
    uAspect: { value: 1.777 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uExposure;
    uniform float uVignette;
    uniform float uGrain;
    uniform float uTime;
    uniform float uSpeedLines;
    uniform float uAspect;
    varying vec2 vUv;

    vec3 applyAgXGolden(vec3 hdr) {
      vec3 c = max(hdr * uExposure, vec3(0.0));
      mat3 inset = mat3(
        0.842479062253094,  0.0423282422610123, 0.0423756549057051,
        0.0784335999999992, 0.878468636469772,  0.0784336,
        0.0792237451477643, 0.0791661274605434, 0.879142973793104
      );
      vec3 i = inset * c;
      vec3 m = (i * (i * 1.18 + 0.018)) / (i * (i + 0.62) + 0.052);
      float luma = dot(m, vec3(0.2126, 0.7152, 0.0722));
      m = mix(vec3(luma), m, 1.06);
      float k = smoothstep(0.84, 1.02, luma) * 0.14;
      m = mix(m, vec3(luma), k);
      vec3 s = pow(clamp(m * 1.12, 0.0, 0.992), vec3(1.0 / 2.2));
      return clamp((s - 0.5) * 1.04 + 0.5, 0.0, 0.992);
    }

    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);
      vec3 col = applyAgXGolden(texel.rgb);

      // Peripheral overcharge filaments
      if (uSpeedLines > 0.02) {
        vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0);
        float rad = length(p);
        float edgeMask = smoothstep(0.74, 1.08, rad);
        float ang = atan(p.y, p.x);
        float rayA = pow(max(0.5 + 0.5 * sin(ang * 48.0 + uTime * 22.0), 1e-4), 22.0);
        float rayB = pow(max(0.5 + 0.5 * sin(ang * 78.0 - uTime * 31.0), 1e-4), 26.0);
        float streaks = (rayA * 0.58 + rayB * 0.42) * edgeMask * clamp(uSpeedLines, 0.0, 1.0);
        vec3 sCol = mix(vec3(1.0, 0.36, 0.08), vec3(0.22, 0.74, 0.98), clamp(rayB * 1.4, 0.0, 1.0));
        col += sCol * streaks * 0.14;
      }

      // Display-space vignette
      vec2 vc = vUv - 0.5;
      col *= clamp(1.0 - dot(vc, vc) * uVignette, 0.76, 1.0);

      // Film grain
      float n = fract(sin(dot(vUv + fract(uTime * 0.13), vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
      col = clamp(col + n * uGrain, 0.0, 1.0);

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

export class DemoGradePipeline {
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private gradePass: ShaderPass | null = null;

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    private readonly scene: THREE.Scene,
    private readonly camera: THREE.PerspectiveCamera,
    readonly isSoftwareGl: boolean,
  ) {
    if (!isSoftwareGl) {
      const w = renderer.domElement.clientWidth || 1280;
      const h = renderer.domElement.clientHeight || 720;
      const rt = new THREE.WebGLRenderTarget(w, h, {
        type: THREE.HalfFloatType,
        samples: 0,
      });
      this.composer = new EffectComposer(renderer, rt);
      this.composer.setPixelRatio(renderer.getPixelRatio());
      this.composer.setSize(w, h);
      this.composer.addPass(new RenderPass(scene, camera));
      this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.34, 0.42, 0.86);
      this.composer.addPass(this.bloomPass);
      this.gradePass = new ShaderPass(DemoGradeShader);
      this.composer.addPass(this.gradePass);
    } else {
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.15;
    }
  }

  setGrading(exposure: number, bloomStrength: number): void {
    if (this.gradePass) {
      this.gradePass.uniforms.uExposure.value = exposure;
    } else {
      this.renderer.toneMappingExposure = exposure;
    }
    if (this.bloomPass) {
      this.bloomPass.strength = bloomStrength;
    }
  }

  resize(width: number, height: number): void {
    const w = Math.max(1, width);
    const h = Math.max(1, height);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (this.composer) {
      this.composer.setSize(w, h);
    }
    if (this.bloomPass) {
      this.bloomPass.setSize(w, h);
    }
    if (this.gradePass) {
      this.gradePass.uniforms.uAspect.value = w / h;
    }
  }

  render(time: number, speedLinesFactor: number): void {
    if (this.composer && this.gradePass) {
      this.gradePass.uniforms.uTime.value = time;
      this.gradePass.uniforms.uSpeedLines.value = speedLinesFactor;
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  dispose(): void {
    this.bloomPass?.dispose();
    this.composer?.dispose();
  }
}
