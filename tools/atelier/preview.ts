// Atelier PNJ : aperçu animé, comme dans le jeu (mêmes règles que RoomScene.poseChar).
// Planche complète : on joue ses images. Image simple : le jeu l'anime lui-même (rebond, balancement, miroir).
import type { Rgba } from './image.ts';

const SIT_RAISE = 8;
const FEET = 5;
const STOOL_BASE = 11;

function load(src: string): HTMLImageElement {
  const img = new Image();
  img.src = src;
  return img;
}

const floor = load('/assets/tiles/floor_0.png');
const floor2 = load('/assets/tiles/floor_1.png');
const stool = load('/assets/equipment/stool.png');
const shadow = load('/assets/fx/shadow.png');

export function toCanvas(img: Rgba): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = img.w;
  c.height = img.h;
  c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(img.data), img.w, img.h), 0, 0);
  return c;
}

type Anim = 'idle' | 'walk' | 'sit';

/** Dessine le personnage, pieds en (x, feetY). */
function drawChar(
  ctx: CanvasRenderingContext2D,
  sheet: HTMLCanvasElement,
  x: number,
  feetY: number,
  anim: Anim,
  facing: 1 | -1,
  sit: number,
  t: number,
): void {
  const isSheet = sheet.width === 128 && sheet.height === 96;
  const installing = sit > 0 && sit < 1;
  const lift = Math.round(SIT_RAISE * Math.min(1, sit) + (installing ? Math.sin(Math.PI * sit) * 5 : 0));
  let dy = -lift;
  let angle = 0;
  let sx = 0;
  let sy = 0;
  let cropBottom = 0;
  if (isSheet) {
    const row = anim === 'walk' ? 1 : anim === 'sit' ? 2 : 0;
    const fps = anim === 'walk' ? 8 : anim === 'sit' ? 4 : 3;
    sx = (Math.floor(t * fps) % 4) * 32;
    sy = row * 32;
  } else {
    const k = t * (anim === 'walk' ? 11 : 3);
    if (anim === 'walk') {
      dy -= Math.round(Math.abs(Math.sin(k)) * 2);
      angle = Math.sin(k) * 5;
    } else if (anim === 'sit' && !installing) angle = Math.sin(k * 0.7) * 2;
    else if (!installing) dy = Math.sin(k) > 0.6 ? -1 : 0;
    if (sit >= 0.5) cropBottom = 6;
  }
  ctx.save();
  ctx.translate(Math.round(x), Math.round(feetY + dy));
  ctx.rotate((angle * Math.PI) / 180);
  ctx.scale(facing, 1);
  ctx.drawImage(sheet, sx, sy, 32, 32 - cropBottom, -16, -32, 32, 32 - cropBottom);
  ctx.restore();
}

/** Une petite scène : il marche jusqu'au tabouret, s'assoit, se relève et repart. Renvoie une fonction d'arrêt. */
export function startScene(canvas: HTMLCanvasElement, get: () => HTMLCanvasElement | null): () => void {
  const ctx = canvas.getContext('2d')!;
  const W = 160;
  const H = 64;
  const scale = canvas.width / W;
  let raf = 0;
  const t0 = performance.now();
  const frame = () => {
    raf = requestAnimationFrame(frame);
    const sheet = get();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#120c14';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    for (let x = 0; x < W; x += 32) for (let y = 0; y < H; y += 32) if (floor.complete) ctx.drawImage((x / 32 + y / 32) % 3 ? floor : floor2, x, y);
    if (!sheet) return;
    const t = (performance.now() - t0) / 1000;
    const cyc = t % 11;
    const seatX = 118;
    const seatY = 46;
    const groundY = seatY + FEET;
    let x = 30;
    let anim: Anim = 'idle';
    let facing: 1 | -1 = 1;
    let sit = 0;
    if (cyc < 2.6) {
      anim = 'walk';
      x = 24 + (seatX - 24) * (cyc / 2.6);
    } else if (cyc < 3) {
      x = seatX;
      sit = (cyc - 2.6) / 0.4;
      anim = 'sit';
    } else if (cyc < 6) {
      x = seatX;
      sit = 1;
      anim = 'sit';
    } else if (cyc < 6.4) {
      x = seatX;
      sit = 1 - (cyc - 6) / 0.4;
      anim = 'sit';
    } else if (cyc < 7.2) {
      x = seatX;
    } else if (cyc < 9.8) {
      anim = 'walk';
      facing = -1;
      x = seatX - (seatX - 24) * ((cyc - 7.2) / 2.6);
    } else x = 24;
    if (stool.complete) ctx.drawImage(stool, Math.round(seatX - stool.width / 2), seatY + STOOL_BASE - stool.height);
    if (sit === 0 && shadow.complete) ctx.drawImage(shadow, Math.round(x - shadow.width / 2), Math.round(groundY - 1 - shadow.height / 2));
    drawChar(ctx, sheet, x, sit > 0 ? seatY + FEET : groundY, anim, facing, sit, t);
  };
  frame();
  return () => cancelAnimationFrame(raf);
}

/** Les trois animations côte à côte (immobile, marche, assis). */
export function startRows(canvas: HTMLCanvasElement, get: () => HTMLCanvasElement | null): () => void {
  const ctx = canvas.getContext('2d')!;
  const scale = canvas.height / 48;
  let raf = 0;
  const t0 = performance.now();
  const frame = () => {
    raf = requestAnimationFrame(frame);
    const sheet = get();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#2a2032';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (!sheet) return;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    const t = (performance.now() - t0) / 1000;
    if (stool.complete) ctx.drawImage(stool, Math.round(100 - stool.width / 2), 40 - FEET + STOOL_BASE - stool.height);
    (['idle', 'walk', 'sit'] as Anim[]).forEach((a, i) => drawChar(ctx, sheet, 20 + i * 40, 40, a, 1, a === 'sit' ? 1 : 0, t));
  };
  frame();
  return () => cancelAnimationFrame(raf);
}
