// Petite toile de pixels RGBA, sans dépendance (fonctionne sous Node et dans le navigateur).
// Sert au générateur d'images provisoires et à l'atelier PNJ. L'encodage PNG est dans png.ts (Node).

export type RGBA = [number, number, number, number];

export function hex(h: string, a = 255): RGBA {
  const v = h.replace('#', '');
  return [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16), a];
}

export function shade(c: RGBA, f: number): RGBA {
  const k = (x: number) => Math.max(0, Math.min(255, Math.round(f >= 0 ? x + (255 - x) * f : x * (1 + f))));
  return [k(c[0]), k(c[1]), k(c[2]), c[3]];
}

export class Pix {
  readonly w: number;
  readonly h: number;
  readonly data: Uint8Array;
  constructor(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.data = new Uint8Array(w * h * 4);
  }
  get(x: number, y: number): RGBA {
    const i = (y * this.w + x) * 4;
    return [this.data[i]!, this.data[i + 1]!, this.data[i + 2]!, this.data[i + 3]!];
  }
  set(x: number, y: number, c: RGBA): void {
    x = Math.round(x);
    y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 4;
    const a = c[3] / 255;
    if (a >= 1 || this.data[i + 3] === 0) {
      this.data.set(c, i);
      return;
    }
    for (let k = 0; k < 3; k++) this.data[i + k] = Math.round(c[k]! * a + this.data[i + k]! * (1 - a));
    this.data[i + 3] = Math.max(this.data[i + 3]!, c[3]);
  }
  rect(x: number, y: number, w: number, h: number, c: RGBA): void {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c);
  }
  ellipse(cx: number, cy: number, rx: number, ry: number, c: RGBA): void {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const dx = (x + 0.5 - cx) / rx;
        const dy = (y + 0.5 - cy) / ry;
        if (dx * dx + dy * dy <= 1) this.set(x, y, c);
      }
  }
  line(x0: number, y0: number, x1: number, y1: number, c: RGBA): void {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= n; i++) this.set(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, c);
  }
  /** Contour sombre autour des pixels opaques (style pixel art). */
  outline(c: RGBA): void {
    const copy = new Uint8Array(this.data);
    const opaque = (x: number, y: number) =>
      x >= 0 && y >= 0 && x < this.w && y < this.h && copy[(y * this.w + x) * 4 + 3]! > 0;
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        if (opaque(x, y)) continue;
        if (opaque(x - 1, y) || opaque(x + 1, y) || opaque(x, y - 1) || opaque(x, y + 1)) this.set(x, y, c);
      }
  }
  /** Copie une autre toile à la position donnée (option miroir horizontal). */
  blit(src: Pix, dx: number, dy: number, flip = false): void {
    for (let y = 0; y < src.h; y++)
      for (let x = 0; x < src.w; x++) {
        const c = src.get(flip ? src.w - 1 - x : x, y);
        if (c[3] > 0) this.set(dx + x, dy + y, c);
      }
  }
  /** Renvoie une copie tournée de 90° dans le sens horaire. */
  rotated90(): Pix {
    const out = new Pix(this.h, this.w);
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) out.set(this.h - 1 - y, x, this.get(x, y));
    return out;
  }
}
