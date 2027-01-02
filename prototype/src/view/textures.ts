import * as THREE from 'three';
import type { MarbleDef } from '../sim/data.ts';

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  if (!g) throw new Error('This browser cannot draw 2D graphics.');
  return [c, g];
}

function finish(c: HTMLCanvasElement): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Plain painted patterns, so you can see a marble spin. */
export function marbleTexture(look: MarbleDef['look']): THREE.Texture {
  const [c, g] = canvas(512, 256);
  g.fillStyle = look.base;
  g.fillRect(0, 0, 512, 256);
  g.fillStyle = look.swirl;
  g.strokeStyle = look.swirl;
  if (look.pattern === 'band') g.fillRect(0, 100, 512, 56);
  if (look.pattern === 'stripes') for (let x = 0; x < 512; x += 128) g.fillRect(x, 0, 46, 256);
  if (look.pattern === 'dots') {
    for (let x = 0; x < 4; x++) {
      for (const y of [70, 186]) {
        g.beginPath();
        g.ellipse(64 + x * 128 + (y > 128 ? 64 : 0) - 32, y, 30, 27, 0, 0, Math.PI * 2);
        g.fill();
      }
    }
  }
  if (look.pattern === 'swirl') {
    g.lineWidth = 34;
    for (let k = -1; k < 3; k++) {
      g.beginPath();
      for (let y = -10; y <= 266; y += 8) g.lineTo(k * 256 + y * 0.9 + Math.sin(y / 40) * 18, y);
      g.stroke();
    }
  }
  return finish(c);
}

/** A ring with a small arrow above it, for a player's marble. Dark edges keep it clear on any background. */
export function ringTexture(color: string): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  const draw = (color: string, width: number, grow: number): void => {
    g.strokeStyle = g.fillStyle = color;
    g.lineWidth = width;
    g.beginPath();
    g.arc(128, 128, 88, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    g.moveTo(104 - grow, 4 - grow);
    g.lineTo(152 + grow, 4 - grow);
    g.lineTo(128, 32 + grow * 1.4);
    g.fill();
  };
  draw('#16202b', 20, 4);
  draw(color, 11, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

let wood: THREE.Texture | null = null;
let checks: THREE.Texture | null = null;

/** Simple wood grain: long soft streaks running along the piece. Made once, and shared. */
export const woodTexture = (): THREE.Texture => (wood ??= paintWood());
export const checkerTexture = (): THREE.Texture => (checks ??= paintChecks());

function paintWood(): THREE.Texture {
  const [c, g] = canvas(1024, 256);
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 1024, 256);
  let seed = 7;
  const r = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 170; i++) {
    const y = r() * 256;
    g.strokeStyle = `rgba(92, 52, 20, ${0.03 + r() * 0.12})`;
    g.lineWidth = 0.6 + r() * 2.4;
    const wave = r() * 5;
    g.beginPath();
    for (let x = 0; x <= 1024; x += 32) g.lineTo(x, y + Math.sin((x / 1024) * Math.PI * 2) * wave);
    g.stroke();
  }
  const t = finish(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function paintChecks(): THREE.Texture {
  const [c, g] = canvas(256, 32);
  for (let x = 0; x < 16; x++) {
    for (let y = 0; y < 2; y++) {
      g.fillStyle = (x + y) % 2 ? '#16202b' : '#f6f3ec';
      g.fillRect(x * 16, y * 16, 16, 16);
    }
  }
  const t = finish(c);
  t.magFilter = THREE.NearestFilter;
  return t;
}

export function labelTexture(name: string, color: string): THREE.Texture {
  const [c, g] = canvas(256, 64);
  g.font = '600 40px "Barlow Condensed", sans-serif';
  // Wide names shrink to fit.
  const most = 212;
  const wide = g.measureText(name.toUpperCase()).width;
  if (wide > most) g.font = `600 ${Math.floor((40 * most) / wide)}px "Barlow Condensed", sans-serif`;
  const w = Math.min(wide, most) + 44;
  g.fillStyle = 'rgba(22, 32, 43, 0.86)';
  g.fillRect(128 - w / 2, 6, w, 52);
  g.fillStyle = color;
  g.fillRect(128 - w / 2, 6, 10, 52);
  g.fillStyle = '#f6f3ec';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(name.toUpperCase(), 133, 34);
  return finish(c);
}
