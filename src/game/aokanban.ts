import * as THREE from 'three';

/**
 * Blue / Green MLIT road-sign face drawn on a 512x256 canvas texture.
 */
export class AoKanbanFace {
  static create(sign: Record<string, any>): THREE.CanvasTexture {
    const t = 1024;
    const h = 512;
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    const r = canvas.getContext('2d')!;
    r.scale(0.5, 0.5);

    const green = sign.style === 'viaduct_green' || sign.onViaduct === true;
    const grad = r.createLinearGradient(0, 0, 0, h);
    if (green) {
      grad.addColorStop(0, '#0A7C45');
      grad.addColorStop(0.45, '#006837');
      grad.addColorStop(1, '#004D28');
    } else {
      grad.addColorStop(0, '#0B62BE');
      grad.addColorStop(0.45, '#0052A5');
      grad.addColorStop(1, '#003A7A');
    }
    r.fillStyle = grad;
    r.fillRect(0, 0, t, h);

    for (const e of [0.29, 0.71]) {
      const cx = t * e;
      const cy = 26 + 85;
      const rg = r.createRadialGradient(cx, cy, 0, cx, cy, 290);
      rg.addColorStop(0, 'rgba(255,250,232,0.24)');
      rg.addColorStop(0.45, 'rgba(220,240,255,0.08)');
      rg.addColorStop(1, 'rgba(220,240,255,0)');
      r.fillStyle = rg;
      r.fillRect(0, 0, t, h);
    }

    r.strokeStyle = '#FFFFFF';
    r.lineWidth = 12;
    roundRect(r, 22, 22, 980, 468, 28);
    r.stroke();

    r.strokeStyle = green ? 'rgba(187,247,208,0.4)' : 'rgba(186,224,255,0.42)';
    r.lineWidth = 3;
    roundRect(r, 36, 36, 952, 440, 20);
    r.stroke();

    const d = String(sign.mainJa ?? 'ASUNCIÓN').trim();
    const f = String(sign.mainEn ?? 'CENTRO HISTÓRICO').trim().toUpperCase();
    const p = sign.routeShield ? String(sign.routeShield).trim() : '';
    if (p) AoKanbanFace.shield(r, p, 132, 132, 92);

    const m = p ? 216 : 64;
    const hw = t - m - 64;
    const g = p ? m + hw * 0.46 : t * 0.5;
    drawText(r, d, g, 114, d.length >= 12 ? 56 : d.length >= 8 ? 68 : 84, 900, '#FFFFFF', hw, 0.5);
    drawText(
      r,
      f,
      g,
      194,
      f.length >= 16 ? 34 : 40,
      800,
      green ? '#DCFCE7' : '#DCEFFF',
      hw,
      0.5,
    );

    r.strokeStyle = 'rgba(255,255,255,0.62)';
    r.lineWidth = 4;
    r.beginPath();
    r.moveTo(56, 244);
    r.lineTo(t - 56, 244);
    r.stroke();

    const subs = ((sign.subDirections as any[]) ?? []).slice(0, 2);
    for (let e = 0; e < subs.length; e++) {
      let n = String(subs[e] ?? '').trim();
      const y = subs.length === 1 ? 356 : 306 + e * 98;
      let dir = 'up';
      if (n.startsWith('←')) {
        dir = 'left';
        n = n.slice(1).trim();
      } else if (n.startsWith('→')) {
        dir = 'right';
        n = n.slice(1).trim();
      } else if (n.startsWith('↑')) {
        n = n.slice(1).trim();
      }
      let u: string | null = null;
      for (const code of ['PY01', 'PY02', 'COST', 'M4', 'CENTRO', '305', '246']) {
        if (n.includes(`[${code}]`)) {
          u = code;
          n = n.replaceAll(`[${code}]`, '').trim();
          break;
        }
      }
      const ja = n;
      const en = '';
      r.fillStyle = 'rgba(255,255,255,0.08)';
      roundRect(r, 58, y - 38, 908, 76, 12);
      r.fill();
      drawArrow(r, dir, 108, y, 44);
      const mx = 156;
      const hx = t - (u ? 156 : 74);
      const gw = Math.max(200, hx - mx);
      const jw = drawText(r, ja, mx, y, 38, 800, '#FFFFFF', gw * 0.54, 0);
      if (en) {
        drawText(
          r,
          en,
          mx + Math.min(gw * 0.52, jw) + 22,
          y + 2,
          28,
          700,
          green ? '#BBF7D0' : '#CFE7FF',
          Math.max(120, gw - jw - 22),
          0,
        );
      }
      if (u) AoKanbanFace.shield(r, u, t - 108, y, 50);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.flipY = false;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  static shield(c: CanvasRenderingContext2D, t0: string, x: number, y: number, i: number): void {
    const a = t0.trim().toUpperCase();
    c.save();
    c.translate(x, y);
    c.beginPath();
    let fill = '#047857';
    let textCol = '#FFFFFF';
    let strokeWidth = Math.max(2.5, i * 0.08);
    let fs0 = i * 0.5;
    if (a === '305' || a === 'M4') {
      const t = i * 0.62;
      const n = i * 0.5;
      c.moveTo(-t * 0.56, -n);
      c.lineTo(t * 0.56, -n);
      c.lineTo(t, 0);
      c.lineTo(t * 0.56, n);
      c.lineTo(-t * 0.56, n);
      c.lineTo(-t, 0);
      c.closePath();
      fill = a === 'M4' ? '#FF4F00' : '#F59E0B';
      textCol = a === 'M4' ? '#FFFFFF' : '#0B1220';
      fs0 = i * 0.44;
    } else if (a === '246' || a === 'PY01' || a === 'PY02') {
      const t = i * 0.58;
      c.moveTo(-t * 0.88, -t * 0.58);
      c.quadraticCurveTo(0, -t * 0.96, t * 0.88, -t * 0.58);
      c.quadraticCurveTo(t * 1.02, t * 0.25, 0, t * 0.96);
      c.quadraticCurveTo(-t * 1.02, t * 0.25, -t * 0.88, -t * 0.58);
      c.closePath();
      fill = a === 'PY02' ? '#047857' : '#003C82';
      strokeWidth = Math.max(2.5, i * 0.085);
      fs0 = i * 0.34;
    } else if (a === 'LOOP' || a === 'COST' || a === 'CENTRO') {
      const t = i * 0.74;
      const n = i * 0.44;
      roundRect(c, -t, -n, t * 2, n * 2, n);
      fill = a === 'COST' ? '#0284C7' : a === 'CENTRO' ? '#D52B1E' : '#16A34A';
      strokeWidth = Math.max(2.5, i * 0.075);
      fs0 = a === 'CENTRO' ? i * 0.26 : i * 0.34;
    } else {
      const t = i * 0.46;
      roundRect(c, -t, -t, t * 2, t * 2, i * 0.14);
      fill = '#047857';
    }
    c.fillStyle = fill;
    c.fill();
    c.strokeStyle = '#FFFFFF';
    c.lineWidth = strokeWidth;
    c.stroke();

    c.font = `900 ${fs0}px Inter, sans-serif`;
    c.fillStyle = textCol;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(a, 0, a === '246' || a === 'PY01' || a === 'PY02' ? -i * 0.04 : 0);
    c.restore();
  }
}

function roundRect(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  c.beginPath();
  c.moveTo(x + r, y);
  c.lineTo(x + w - r, y);
  c.quadraticCurveTo(x + w, y, x + w, y + r);
  c.lineTo(x + w, y + h - r);
  c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  c.lineTo(x + r, y + h);
  c.quadraticCurveTo(x, y + h, x, y + h - r);
  c.lineTo(x, y + r);
  c.quadraticCurveTo(x, y, x + r, y);
  c.closePath();
}

function drawText(
  c: CanvasRenderingContext2D,
  s: string,
  x: number,
  y: number,
  size: number,
  weight: number,
  col: string,
  maxW: number,
  align: number,
): number {
  c.save();
  c.font = `${weight} ${size}px NotoSansJP, Inter, sans-serif`;
  c.fillStyle = col;
  c.textBaseline = 'middle';
  c.textAlign = 'left';
  const w = c.measureText(s).width;
  const k = w > maxW ? maxW / w : 1;
  c.translate(x, y);
  c.scale(k, 1);
  c.fillText(s, -w * align, 0);
  c.restore();
  return w * k;
}

function drawArrow(
  c: CanvasRenderingContext2D,
  dir: string,
  x: number,
  y: number,
  i: number,
): void {
  c.save();
  c.translate(x, y);
  if (dir === 'left') c.rotate(-Math.PI / 2);
  if (dir === 'right') c.rotate(Math.PI / 2);
  const a = i * 0.5;
  c.beginPath();
  c.moveTo(0, -a);
  c.lineTo(a * 0.78, -a * 0.14);
  c.lineTo(a * 0.3, -a * 0.14);
  c.lineTo(a * 0.3, a);
  c.lineTo(-a * 0.3, a);
  c.lineTo(-a * 0.3, -a * 0.14);
  c.lineTo(-a * 0.78, -a * 0.14);
  c.closePath();
  c.fillStyle = '#FFFFFF';
  c.fill();
  c.restore();
}
