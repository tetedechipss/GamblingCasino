// Les trois scènes de spectacle (lieux 3 à 5), images provisoires générées par npm run art.
// rot 0 : dos au mur du haut (décor au fond, public en dessous) ; rot 1 : dos à droite ; rot 2 : dos en bas ; rot 3 : dos à gauche.
// Le plateau couvre les cases « T » de l'objet ; l'image est posée sur le bas du plateau (+ 4 px de bord) et dépasse vers le haut pour le décor.
import { Pix, hex, shade, type RGBA } from './pixels.ts';

export type StyleScene = 'estrade' | 'rideau' | 'vegas';

const OUT = hex('#140c18');
/** Taille du plateau en pixels (rot 0) et hauteur du décor de fond, par style. */
const TAILLES: Record<StyleScene, { w: number; h: number; fond: number }> = {
  estrade: { w: 128, h: 48, fond: 34 },
  rideau: { w: 160, h: 48, fond: 54 },
  vegas: { w: 192, h: 64, fond: 66 },
};
/** Épaisseur de la face avant du plateau (vue un peu de face). */
const FACE = 9;

// ---------- Plateau (vu de dessus, tourne avec la scène) ----------

function plateau(style: StyleScene, w: number, h: number): Pix {
  const p = new Pix(w, h);
  if (style === 'estrade') {
    // planches de bois clair, posées en long
    const bois = ['#b07a44', '#a87240', '#b8824a'];
    for (let y = 0; y < h; y += 6) {
      const c = hex(bois[(y / 6) % 3]!);
      p.rect(0, y, w, 6, c);
      p.rect(0, y + 5, w, 1, shade(c, -0.25));
      for (let x = ((y * 7) % 40) + 10; x < w; x += 44) p.rect(x, y, 1, 5, shade(c, -0.2));
    }
    return p;
  }
  if (style === 'rideau') {
    // parquet sombre ciré, avec un reflet
    for (let y = 0; y < h; y += 5) {
      const c = hex(y % 10 ? '#5a2c1a' : '#62301c');
      p.rect(0, y, w, 5, c);
      p.rect(0, y + 4, w, 1, shade(c, -0.3));
      for (let x = ((y * 13) % 30) + 6; x < w; x += 34) p.rect(x, y, 1, 4, shade(c, -0.25));
    }
    for (let y = 2; y < h - 2; y++) p.rect(Math.round(w * 0.3 + y * 0.6), y, 10, 1, hex('#ffffff', 22));
    return p;
  }
  // Las Vegas : plateau noir brillant, grand cercle doré au milieu
  p.rect(0, 0, w, h, hex('#1a1024'));
  for (let y = 0; y < h; y += 8) p.rect(0, y, w, 1, hex('#2a1a3a'));
  p.ellipse(w / 2, h / 2, Math.min(w, h) * 0.48, Math.min(w, h) * 0.36, hex('#c8962a'));
  p.ellipse(w / 2, h / 2, Math.min(w, h) * 0.42, Math.min(w, h) * 0.3, hex('#3a1a5a'));
  p.ellipse(w / 2, h / 2, Math.min(w, h) * 0.3, Math.min(w, h) * 0.2, hex('#4a2470'));
  for (let y = 3; y < h - 3; y++) p.rect(Math.round(w * 0.2 + y * 0.8), y, 14, 1, hex('#ffffff', 18));
  return p;
}

/** La face avant du plateau (toujours en bas de l'image : on regarde la salle depuis le sud). */
function face(p: Pix, x: number, y: number, w: number, style: StyleScene, t: number): void {
  if (style === 'estrade') {
    const c = hex('#8a5a30');
    p.rect(x, y, w, FACE, c);
    p.rect(x, y, w, 1, shade(c, 0.3));
    for (let i = x + 6; i < x + w; i += 12) p.rect(i, y + 1, 1, FACE - 1, shade(c, -0.25));
    // guirlande de papier crépon
    const coul = ['#e84a6a', '#f0d040', '#4ac8e8'];
    for (let i = x; i < x + w; i += 4) p.rect(i, y + 2 + ((i >> 2) % 2), 3, 2, hex(coul[(i >> 2) % 3]!));
    return;
  }
  if (style === 'rideau') {
    const c = hex('#3a1810');
    p.rect(x, y, w, FACE, c);
    p.rect(x, y, w, 2, hex('#c8962a'));
    // petites lampes de rampe
    for (let i = x + 5; i < x + w - 2; i += 10) {
      p.rect(i, y - 2, 3, 2, hex('#2a2a2a'));
      p.set(i + 1, y - 2, hex('#fff0a0'));
    }
    for (let i = x + 8; i < x + w; i += 16) p.rect(i, y + 4, 6, 3, shade(c, 0.15));
    return;
  }
  // Las Vegas : bord doré et rangée d'ampoules, deux marches au milieu
  p.rect(x, y, w, FACE, hex('#c8962a'));
  p.rect(x, y, w, 1, hex('#ffe08a'));
  p.rect(x, y + FACE - 2, w, 2, hex('#7a5418'));
  for (let i = x + 3; i < x + w - 1; i += 6) p.rect(i, y + 3, 2, 2, (i / 6 + t) % 2 < 1 ? hex('#fff6c8') : hex('#ff8a3a'));
}

// ---------- Décor de fond ----------

/** Rideau de velours rouge, plis verticaux. */
function velours(p: Pix, x: number, y: number, w: number, h: number): void {
  const rouge = hex('#a01828');
  for (let i = 0; i < w; i++) p.rect(x + i, y, 1, h, shade(rouge, [0.15, 0.05, -0.1, -0.25][i % 4]!));
}

/** Le décor tout au fond (rot 0), sur une bande de hauteur h au-dessus du plateau. */
function fondFace(p: Pix, w: number, h: number, style: StyleScene): void {
  if (style === 'estrade') {
    // tenture bleue tendue entre deux poteaux, guirlande d'étoiles en papier, deux enceintes
    const bleu = hex('#2a3a7a');
    p.rect(6, 4, w - 12, h - 2, bleu);
    for (let x = 6; x < w - 6; x += 6) p.rect(x, 4, 2, h - 2, shade(bleu, -0.15));
    for (const x of [3, w - 6]) p.rect(x, 0, 3, h + 4, hex('#6a6a72'));
    p.rect(3, 0, w - 6, 3, hex('#8a8a92'));
    const etoiles = ['#f0d040', '#ffffff', '#ff8ac8'];
    for (let i = 0; i < 9; i++) {
      const sx = 14 + ((w - 28) * i) / 8;
      const sy = 9 + (i % 2) * 4;
      p.line(sx - 7, sy - 2, sx, sy, hex('#c8c8d0'));
      const c = hex(etoiles[i % 3]!);
      p.rect(sx - 1, sy, 3, 3, c);
      p.set(sx, sy - 1, c);
      p.set(sx, sy + 3, c);
      p.set(sx - 2, sy + 1, c);
      p.set(sx + 2, sy + 1, c);
    }
    for (const x of [10, w - 24]) {
      p.rect(x, h - 14, 14, 20, hex('#1a1a20'));
      p.ellipse(x + 7, h - 6, 4, 4, hex('#3a3a44'));
      p.ellipse(x + 7, h - 6, 2, 2, hex('#1a1a20'));
      p.ellipse(x + 7, h - 11, 2, 1.5, hex('#3a3a44'));
    }
    return;
  }
  if (style === 'rideau') {
    // fond sombre, rideaux rouges ouverts de chaque côté, lambrequin doré en haut
    p.rect(0, 6, w, h, hex('#1a0c14'));
    for (let x = 0; x < w; x += 2) p.rect(x, 6, 1, h, hex('#24101a'));
    velours(p, 0, 0, 26, h + 8);
    velours(p, w - 26, 0, 26, h + 8);
    // embrasses dorées
    for (const x of [16, w - 26]) {
      p.rect(x, h - 12, 10, 3, hex('#e8c25a'));
      p.rect(x + 4, h - 9, 3, 5, hex('#c8962a'));
    }
    velours(p, 0, 0, w, 10);
    for (let x = 0; x < w; x += 10) p.ellipse(x + 5, 10, 5, 3, hex('#a01828'));
    p.rect(0, 0, w, 2, hex('#e8c25a'));
    for (let x = 2; x < w; x += 10) p.rect(x + 2, 12, 2, 3, hex('#e8c25a'));
    return;
  }
  // Las Vegas : grand mur violet, arche d'ampoules et étoile dorée
  p.rect(0, 0, w, h + 6, hex('#2a0a4a'));
  for (let i = 0; i < 12; i++) p.line(w / 2, h * 0.55, (w * i) / 11, 0, hex('#3a1462'));
  const cx = w / 2;
  const cy = h * 0.45;
  for (let a = 0; a < 10; a++) {
    const ang = -Math.PI / 2 + (a * Math.PI) / 5;
    const r = a % 2 ? 8 : 18;
    p.line(cx, cy, cx + Math.cos(ang) * r, cy + Math.sin(ang) * r, hex('#ffd04a'));
  }
  p.ellipse(cx, cy, 7, 7, hex('#ffd04a'));
  p.ellipse(cx, cy, 4, 4, hex('#fff6c8'));
  // cadre d'ampoules
  p.rect(0, 0, w, 4, hex('#c8962a'));
  p.rect(0, 0, 4, h + 6, hex('#c8962a'));
  p.rect(w - 4, 0, 4, h + 6, hex('#c8962a'));
  for (let x = 6; x < w - 4; x += 7) p.rect(x, 1, 2, 2, hex('#fff6c8'));
  for (let y = 6; y < h + 4; y += 7) {
    p.rect(1, y, 2, 2, hex('#fff6c8'));
    p.rect(w - 3, y, 2, 2, hex('#fff6c8'));
  }
  // deux palmiers de néon
  for (const x of [22, w - 22]) {
    p.rect(x, h * 0.35, 2, h * 0.65, hex('#4af0a0'));
    for (const [dx, dy] of [[-9, -3], [9, -3], [-7, 2], [7, 2]] as const) p.line(x + 1, h * 0.35, x + 1 + dx, h * 0.35 + dy, hex('#4af0a0'));
  }
}

/** Le décor vu de côté (rot 1 : dos à droite), le long du bord droit de l'image. */
function fondCote(p: Pix, x: number, haut: number, bas: number, style: StyleScene): void {
  const larg = style === 'estrade' ? 4 : 9;
  if (style === 'estrade') {
    p.rect(x, haut + 10, larg, bas - haut - 10, hex('#2a3a7a'));
    p.rect(x + 1, haut + 6, 2, bas - haut - 6, hex('#6a6a72'));
    p.rect(x - 10, bas - 20, 12, 18, hex('#1a1a20'));
    p.ellipse(x - 4, bas - 10, 3, 3, hex('#3a3a44'));
    return;
  }
  if (style === 'rideau') {
    velours(p, x, haut, larg, bas - haut);
    p.rect(x - 1, haut, larg + 1, 3, hex('#e8c25a'));
    p.rect(x - 2, bas - 22, larg + 2, 3, hex('#e8c25a'));
    return;
  }
  p.rect(x, haut, larg, bas - haut, hex('#2a0a4a'));
  p.rect(x, haut, 3, bas - haut, hex('#c8962a'));
  for (let y = haut + 3; y < bas; y += 7) p.rect(x + 1, y, 2, 2, hex('#fff6c8'));
  p.rect(x + 4, haut + 18, 3, 3, hex('#ffd04a'));
}

/** Rot 2 (dos en bas) : on voit le dos du décor, bas, pour ne pas cacher l'artiste ; deux enceintes ou projecteurs aux coins. */
function fondDos(p: Pix, w: number, y: number, style: StyleScene): void {
  const c: RGBA = style === 'estrade' ? hex('#6a6a72') : style === 'rideau' ? hex('#a01828') : hex('#c8962a');
  p.rect(0, y - 3, w, 3, c);
  for (const x of [2, w - 14]) {
    p.rect(x, y - 16, 12, 14, hex('#1a1a20'));
    p.ellipse(x + 6, y - 9, 3, 3, style === 'vegas' ? hex('#ffd04a') : hex('#3a3a44'));
  }
}

/** Image de la scène pour une rotation. */
export function scene(style: StyleScene, rot: number): Pix {
  const T = TAILLES[style];
  const [bw, bh] = rot % 2 ? [T.h, T.w] : [T.w, T.h];
  const haut = rot === 0 ? T.fond : rot % 2 ? Math.round(T.fond * 0.6) : 4;
  const p = new Pix(bw, haut + bh + 4);
  let pl = plateau(style, T.w, T.h);
  for (let i = 0; i < rot; i++) pl = pl.rotated90();
  if (rot === 0) fondFace(p, bw, haut, style);
  p.blit(pl, 0, haut);
  if (rot === 1) fondCote(p, bw - (style === 'estrade' ? 4 : 9), 0, haut + bh - FACE + 4, style);
  if (rot === 3) {
    const tmp = new Pix(bw, p.h);
    fondCote(tmp, bw - (style === 'estrade' ? 4 : 9), 0, haut + bh - FACE + 4, style);
    p.blit(tmp, 0, 0, true);
  }
  face(p, 0, haut + bh - FACE + 4, bw, style, 0);
  if (rot === 2) fondDos(p, bw, haut + bh - FACE + 4, style);
  p.outline(OUT);
  return p;
}
