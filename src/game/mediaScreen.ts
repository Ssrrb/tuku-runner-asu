import * as THREE from 'three';

const BAR_COLORS = [
  '#FF4F00',
  '#4285F4',
  '#EA4335',
  '#FBBC05',
  '#34A853',
  '#38BDF8',
];

const GOOGLE_DOTS = ['#4285F4', '#EA4335', '#FBBC05', '#34A853'];

/**
 * Scramble media facade animated 512x512 screen redrawn ~8x/s.
 */
export class MediaScreen {
  readonly material: THREE.MeshStandardMaterial;
  readonly texture: THREE.CanvasTexture;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly eq = new Float32Array(16);
  private last = -1;

  constructor(material: THREE.MeshStandardMaterial) {
    this.material = material;
    this.canvas = document.createElement('canvas');
    this.canvas.width = 512;
    this.canvas.height = 512;
    this.ctx = this.canvas.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.flipY = false;
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.material.map = this.texture;
    this.material.emissiveMap = this.texture;
    this.material.needsUpdate = true;
  }

  update(t: number, voltage: number, force = false): void {
    if (!force && this.last >= 0 && Math.abs(t - this.last) < 0.12) return;
    this.last = t;
    this.draw(t, voltage);
    this.texture.needsUpdate = true;
  }

  private draw(t: number, v: number): void {
    const l = 512;
    const u = 512;
    const s = this.ctx;
    const grad = s.createLinearGradient(0, 0, l, u);
    grad.addColorStop(0, '#0A1836');
    grad.addColorStop(0.5, '#172A54');
    grad.addColorStop(1, '#221338');
    s.fillStyle = grad;
    s.fillRect(0, 0, l, u);

    s.strokeStyle = 'rgba(56,189,248,0.16)';
    s.lineWidth = 2;
    for (let e = 24; e < u; e += 32) {
      s.beginPath();
      s.moveTo(0, e);
      s.lineTo(l, e);
      s.stroke();
    }

    const f = 0.5 + 0.5 * Math.sin(t * 3.8);
    const p = (l - 72) / 16;
    for (let e = 0; e < 16; e++) {
      const target = 0.14 + 0.64 * Math.pow(Math.abs(Math.sin(t * 3.8 + e * 0.62)), 1.35);
      this.eq[e] = this.eq[e] + (target - this.eq[e]) * 0.35;
      const o = Math.max(10, Math.min(126, this.eq[e] * 124));
      const c = 36 + e * p + 4;
      const top = u - 38 - o;
      s.fillStyle = BAR_COLORS[e % BAR_COLORS.length];
      s.fillRect(c, top, p - 8, o);
    }

    s.strokeStyle = f > 0.5 ? '#38BDF8' : '#FF4F00';
    s.lineWidth = 8;
    s.strokeRect(20, 22, l - 40, u - 44);

    s.fillStyle = '#FF4F00';
    s.fillRect(40, 44, l - 80, 6);
    s.fillStyle = '#38BDF8';
    s.fillRect(40, 56, (l - 80) * (0.4 + 0.6 * Math.max(0, Math.min(1, v / 15))), 4);

    const text = (str: string, size: number, col: string, y: number, family: string) => {
      s.save();
      s.font = `900 ${size}px ${family}, NotoSansJP, Inter, sans-serif`;
      s.fillStyle = col;
      s.textAlign = 'center';
      s.textBaseline = 'middle';
      const w = s.measureText(str).width;
      const k = w > l - 76 ? (l - 76) / w : 1;
      s.translate(l / 2, y);
      s.scale(k, 1);
      s.fillText(str, 0, 0);
      s.restore();
    };

    text('ASUNCIÓN', 70, '#FFFFFF', 168, 'Inter');
    text('CENTRO VIVO', 41, '#38BDF8', 226, 'Inter');
    text('PANTEÓN · COSTANERA · MERCADO 4', 24, f > 0.5 ? '#FBBC05' : '#FF7A33', 272, 'Inter');

    for (let e = 0; e < 4; e++) {
      const n = 11.5 + 3 * Math.sin(t * 5 + e * 1.4);
      s.fillStyle = GOOGLE_DOTS[e];
      s.beginPath();
      s.arc(l / 2 - 78 + e * 52, 320, n, 0, Math.PI * 2);
      s.fill();
    }
  }

  dispose(): void {
    this.texture.dispose();
  }
}
