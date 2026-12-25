import * as THREE from 'three';
import { makeRng } from '../physics/rng';

/** All textures are drawn at run time, so the site ships no image downloads for the table. */
export const BALL_COLORS: Record<number, string> = {
  0: '#f4efe2',
  1: '#f0b51a',
  2: '#1d3f9b',
  3: '#c8231f',
  4: '#4b2377',
  5: '#e8661b',
  6: '#13683f',
  7: '#7a1a22',
  8: '#141414',
};
export const ballColor = (id: number): string => BALL_COLORS[id > 8 ? id - 8 : id]!;

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function texture(c: HTMLCanvasElement, srgb = true): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Equirectangular ball skin. Horizontal squeeze near the equator is 1:1, so circles there stay round. */
export function ballTexture(id: number): THREE.CanvasTexture {
  const W = 1024;
  const H = 512;
  const [c, g] = canvas(W, H);
  const cream = BALL_COLORS[0]!;
  g.fillStyle = id === 0 || id > 8 ? cream : ballColor(id);
  g.fillRect(0, 0, W, H);
  if (id > 8) {
    g.fillStyle = ballColor(id);
    g.fillRect(0, H * 0.27, W, H * 0.46);
  }
  if (id === 0) {
    // Six red spots make the cue ball's spin readable.
    g.fillStyle = '#b3261e';
    for (const u of [0.125, 0.375, 0.625, 0.875]) {
      g.beginPath();
      g.arc(u * W, H / 2, 15, 0, Math.PI * 2);
      g.fill();
    }
    g.fillRect(0, 0, W, 15);
    g.fillRect(0, H - 15, W, 15);
  } else {
    for (const u of [0.25, 0.75]) {
      g.fillStyle = cream;
      g.beginPath();
      g.arc(u * W, H / 2, 62, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#15120f';
      g.font = `700 ${id > 9 ? 70 : 82}px "Helvetica Neue", Arial, sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(String(id), u * W, H / 2 + 5);
      if (id === 6 || id === 9) g.fillRect(u * W - 20, H / 2 + 38, 40, 6);
    }
  }
  return texture(c);
}

export function noiseTexture(
  size: number,
  seed: number,
  draw: (g: CanvasRenderingContext2D, rng: () => number) => void,
): HTMLCanvasElement {
  const [c, g] = canvas(size, size);
  draw(g, makeRng(seed));
  return c;
}

/** Worsted cloth: fine, slightly directional nap. */
export function clothTextures(): { map: THREE.Texture; bump: THREE.Texture } {
  const size = 512;
  const [c, g] = canvas(size, size);
  const [b, h] = canvas(size, size);
  const rng = makeRng(7);
  const a = g.createImageData(size, size);
  const d = h.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const weave = ((x + y) & 1) * 5 + ((x ^ y) & 3);
      const n = rng() * 20 - 10 + weave;
      a.data[i] = 232 + n;
      a.data[i + 1] = 235 + n;
      a.data[i + 2] = 235 + n;
      a.data[i + 3] = 255;
      const v = 128 + n * 5;
      d.data[i] = d.data[i + 1] = d.data[i + 2] = v;
      d.data[i + 3] = 255;
    }
  }
  g.putImageData(a, 0, 0);
  h.putImageData(d, 0, 0);
  const map = texture(c);
  const bump = texture(b, false);
  for (const t of [map, bump]) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(9, 9);
  }
  return { map, bump };
}

/** Straight-grained dark walnut. `u` runs along the grain. */
export function woodTexture(base: [number, number, number], seed: number, contrast = 1): THREE.CanvasTexture {
  const W = 1024;
  const H = 256;
  const [c, g] = canvas(W, H);
  const rng = makeRng(seed);
  g.fillStyle = `rgb(${base.join(',')})`;
  g.fillRect(0, 0, W, H);
  for (let i = 0; i < 620; i++) {
    const y = rng() * H;
    const dark = rng() < 0.6;
    g.strokeStyle = dark
      ? `rgba(0,0,0,${(0.05 + rng() * 0.16) * contrast})`
      : `rgba(255,190,130,${(0.02 + rng() * 0.05) * contrast})`;
    g.lineWidth = 0.5 + rng() * 2.2;
    const amp = 2 + rng() * 5;
    const ph = rng() * 6.28;
    const k = 1 + Math.floor(rng() * 2);
    g.beginPath();
    for (let x = 0; x <= W; x += 16) {
      const yy = y + amp * Math.sin((2 * Math.PI * k * x) / W + ph);
      if (x === 0) g.moveTo(x, yy);
      else g.lineTo(x, yy);
    }
    g.stroke();
  }
  const t = texture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Soft radial blob for contact shadows and glows. */
export function radialTexture(inner: string, outer: string, power = 0.5): THREE.CanvasTexture {
  const [c, g] = canvas(128, 128);
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, inner);
  r.addColorStop(
    power,
    inner.replace(/[\d.]+\)$/, (m) => `${parseFloat(m) * 0.45})`),
  );
  r.addColorStop(1, outer);
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  return texture(c);
}

export function leatherTexture(seed: number): THREE.CanvasTexture {
  const c = noiseTexture(256, seed, (g, rng) => {
    g.fillStyle = '#888';
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2600; i++) {
      const v = Math.floor(80 + rng() * 100);
      g.fillStyle = `rgba(${v},${v},${v},0.5)`;
      g.beginPath();
      g.ellipse(rng() * 256, rng() * 256, 1 + rng() * 4, 1 + rng() * 3, rng() * 3, 0, 6.3);
      g.fill();
    }
  });
  const t = texture(c, false);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
