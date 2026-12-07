// Atelier PNJ : préparation d'une image importée pour en faire un sprite.png du jeu.
// Code pur (tableaux de pixels RGBA) : fonctionne dans le navigateur et dans les tests.

export interface Rgba {
  w: number;
  h: number;
  data: Uint8ClampedArray;
}

export interface ImportOptions {
  /** Rendre transparent le fond uni qui touche les bords. */
  fond: boolean;
  /** Ajouter un contour sombre (comme les autres personnages). */
  contour: boolean;
  /** Retourner l'image (le personnage doit regarder vers la droite). */
  miroir: boolean;
  /** Traiter l'image comme une planche de 12 images (4 × 3). */
  planche: boolean;
}

export interface ImportResult {
  image: Rgba;
  format: 'simple' | 'planche';
  notes: string[];
}

const OUTLINE: [number, number, number] = [0x1a, 0x10, 0x20];

export function blank(w: number, h: number): Rgba {
  return { w, h, data: new Uint8ClampedArray(w * h * 4) };
}

function idx(img: Rgba, x: number, y: number): number {
  return (y * img.w + x) * 4;
}

export function hasTransparency(img: Rgba): boolean {
  for (let i = 3; i < img.data.length; i += 4) if (img.data[i]! < 250) return true;
  return false;
}

/** Peut-on la lire comme une planche 128×96 agrandie d'un nombre entier de fois ? */
export function looksLikeSheet(img: Rgba): boolean {
  return img.w % 128 === 0 && img.h % 96 === 0 && img.w / 128 === img.h / 96;
}

/** Rend transparent le fond : couleur des coins, propagée depuis les bords (tolérance en niveaux de couleur). */
export function removeBackground(img: Rgba, tolerance = 48): Rgba {
  const out: Rgba = { w: img.w, h: img.h, data: new Uint8ClampedArray(img.data) };
  const { w, h, data } = out;
  const corners = [
    [0, 0],
    [w - 1, 0],
    [0, h - 1],
    [w - 1, h - 1],
  ].map(([x, y]) => {
    const i = idx(out, x!, y!);
    return [data[i]!, data[i + 1]!, data[i + 2]!, data[i + 3]!] as const;
  });
  const refs = corners.filter((c) => c[3] > 0);
  if (!refs.length) return out;
  const close = (i: number) =>
    data[i + 3]! > 0 && refs.some((r) => Math.hypot(data[i]! - r[0], data[i + 1]! - r[1], data[i + 2]! - r[2]) <= tolerance);
  const seen = new Uint8Array(w * h);
  const stack: number[] = [];
  const push = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const k = y * w + x;
    if (seen[k]) return;
    seen[k] = 1;
    if (close(k * 4)) stack.push(k);
  };
  for (let x = 0; x < w; x++) {
    push(x, 0);
    push(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    push(0, y);
    push(w - 1, y);
  }
  while (stack.length) {
    const k = stack.pop()!;
    data[k * 4 + 3] = 0;
    const x = k % w;
    const y = (k - x) / w;
    push(x + 1, y);
    push(x - 1, y);
    push(x, y + 1);
    push(x, y - 1);
  }
  return out;
}

/** Recadre sur la partie visible (pixels non transparents). */
export function trim(img: Rgba): Rgba {
  let x0 = img.w;
  let y0 = img.h;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < img.h; y++)
    for (let x = 0; x < img.w; x++)
      if (img.data[idx(img, x, y) + 3]! > 0) {
        x0 = Math.min(x0, x);
        y0 = Math.min(y0, y);
        x1 = Math.max(x1, x);
        y1 = Math.max(y1, y);
      }
  if (x1 < 0) return blank(1, 1);
  return crop(img, x0, y0, x1 - x0 + 1, y1 - y0 + 1);
}

export function crop(img: Rgba, x0: number, y0: number, w: number, h: number): Rgba {
  const out = blank(w, h);
  for (let y = 0; y < h; y++) out.data.set(img.data.subarray(idx(img, x0, y0 + y), idx(img, x0 + w, y0 + y)), y * w * 4);
  return out;
}

/**
 * Réduit l'image à w×h en faisant la moyenne des pixels (net pour du pixel art agrandi, propre pour un dessin).
 * La transparence est ensuite tranchée (opaque ou invisible) pour garder un rendu pixel art.
 */
export function downscale(img: Rgba, w: number, h: number): Rgba {
  const out = blank(w, h);
  const sx = img.w / w;
  const sy = img.h / h;
  for (let ty = 0; ty < h; ty++)
    for (let tx = 0; tx < w; tx++) {
      const xa = Math.floor(tx * sx);
      const xb = Math.max(xa + 1, Math.floor((tx + 1) * sx));
      const ya = Math.floor(ty * sy);
      const yb = Math.max(ya + 1, Math.floor((ty + 1) * sy));
      let a = 0;
      let r = 0;
      let g = 0;
      let b = 0;
      let n = 0;
      for (let y = ya; y < yb; y++)
        for (let x = xa; x < xb; x++) {
          const i = idx(img, x, y);
          const al = img.data[i + 3]!;
          a += al;
          r += img.data[i]! * al;
          g += img.data[i + 1]! * al;
          b += img.data[i + 2]! * al;
          n++;
        }
      const o = idx(out, tx, ty);
      if (a / n >= 128) {
        out.data[o] = Math.round(r / a);
        out.data[o + 1] = Math.round(g / a);
        out.data[o + 2] = Math.round(b / a);
        out.data[o + 3] = 255;
      }
    }
  return out;
}

/** Copie src dans dst à la position donnée (pixels opaques seulement). */
export function paste(dst: Rgba, src: Rgba, ox: number, oy: number): void {
  for (let y = 0; y < src.h; y++)
    for (let x = 0; x < src.w; x++) {
      const tx = ox + x;
      const ty = oy + y;
      if (tx < 0 || ty < 0 || tx >= dst.w || ty >= dst.h) continue;
      const i = idx(src, x, y);
      if (src.data[i + 3]! === 0) continue;
      dst.data.set(src.data.subarray(i, i + 4), idx(dst, tx, ty));
    }
}

/** Contour sombre d'un pixel autour de tout ce qui est visible. */
export function outline(img: Rgba): Rgba {
  const out: Rgba = { w: img.w, h: img.h, data: new Uint8ClampedArray(img.data) };
  const opaque = (x: number, y: number) => x >= 0 && y >= 0 && x < img.w && y < img.h && img.data[idx(img, x, y) + 3]! > 0;
  for (let y = 0; y < img.h; y++)
    for (let x = 0; x < img.w; x++) {
      if (opaque(x, y)) continue;
      if (opaque(x - 1, y) || opaque(x + 1, y) || opaque(x, y - 1) || opaque(x, y + 1)) {
        const o = idx(out, x, y);
        out.data[o] = OUTLINE[0];
        out.data[o + 1] = OUTLINE[1];
        out.data[o + 2] = OUTLINE[2];
        out.data[o + 3] = 255;
      }
    }
  return out;
}

/** Miroir gauche/droite, case par case de `cell` pixels de large. */
export function mirror(img: Rgba, cell = img.w): Rgba {
  const out = blank(img.w, img.h);
  for (let y = 0; y < img.h; y++)
    for (let x = 0; x < img.w; x++) {
      const c0 = x - (x % cell);
      const sx = c0 + (cell - 1 - (x - c0));
      out.data.set(img.data.subarray(idx(img, sx, y), idx(img, sx, y) + 4), idx(out, x, y));
    }
  return out;
}

/** Fait tenir une image dans une case de 32×32 : réduite si besoin, centrée, posée en bas (les pieds au sol). */
export function fitCell(img: Rgba, withOutline: boolean): Rgba {
  const box = withOutline ? 30 : 32;
  const t = trim(img);
  const k = Math.min(1, box / t.w, box / t.h);
  const w = Math.max(1, Math.round(t.w * k));
  const h = Math.max(1, Math.round(t.h * k));
  const small = k < 1 ? downscale(t, w, h) : t;
  const cell = blank(32, 32);
  paste(cell, small, Math.floor((32 - w) / 2), (withOutline ? 31 : 32) - h);
  return withOutline ? outline(cell) : cell;
}

/** Transforme l'image choisie par le créateur en sprite prêt pour le jeu. */
export function prepareImport(src: Rgba, o: ImportOptions): ImportResult {
  const notes: string[] = [];
  let img = src;
  if (o.fond) {
    img = removeBackground(img);
    notes.push('Fond enlevé (couleur des coins).');
  }
  if (o.planche) {
    if (img.w !== 128 || img.h !== 96) {
      img = downscale(img, 128, 96);
      notes.push(`Planche de ${src.w}×${src.h} réduite en 128×96.`);
    } else notes.push('Planche complète 128×96 : utilisée telle quelle.');
    if (o.miroir) img = mirror(img, 32);
    return { image: img, format: 'planche', notes };
  }
  if (src.w === 32 && src.h === 32 && !o.contour) {
    notes.push('Image 32×32 : utilisée telle quelle.');
  } else {
    img = fitCell(img, o.contour);
    notes.push(src.w === 32 && src.h === 32 ? 'Image 32×32.' : `Image de ${src.w}×${src.h} ajustée en 32×32.`);
    if (o.contour) notes.push('Contour sombre ajouté.');
  }
  if (o.miroir) img = mirror(img);
  return { image: img, format: 'simple', notes };
}
