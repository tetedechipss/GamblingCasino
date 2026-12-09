// Décors des cinématiques (images provisoires, générées par npm run art) : la rue d'une ville perdue, le bar-restaurant mafieux,
// le village de la salle des fêtes, la ville mafieuse, le Strip de Las Vegas, la limousine et le panorama de la page d'accueil.
// Tous les décors font 256 px de haut (8 cases de 32 px) ; le trottoir où marchent les personnages est vers y = 200 à 224.
import { Pix, hex, shade, type RGBA } from './pixels.ts';

let seed = 1;
function rnd(): number {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 2 ** 32;
}
const pick = <T>(l: T[]): T => l[Math.floor(rnd() * l.length)]!;
const OUT = hex('#0c0814');
const H = 256;

// ---------- Petites lettres (3 × 5) pour les enseignes ----------

const LETTRES: Record<string, string> = {
  A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110', E: '111100110100111', F: '111100110100100',
  G: '011100101101011', H: '101101111101101', I: '111010010010111', J: '001001001101010', K: '101101110101101', L: '100100100100111',
  M: '101111111101101', N: '110101101101101', O: '010101101101010', P: '110101110100100', Q: '010101101111011', R: '110101110101101',
  S: '011100010001110', T: '111010010010010', U: '101101101101111', V: '101101101101010', W: '101101111111101', X: '101101010101101',
  Y: '101101010010010', Z: '111001010100111', '0': '111101101101111', '1': '010110010010111', '2': '110001010100111', '3': '110001010001110',
  '4': '101101111001001', '5': '111100110001110', '6': '011100111101111', '7': '111001010010010', '8': '111101111101111', '9': '111101111001110',
  '-': '000000111000000', '!': '010010010000010', '*': '101010111010101', '.': '000000000000010', "'": '010010000000000', ' ': '000000000000000',
};
const ACCENTS: Record<string, string> = { À: 'A', É: 'E', È: 'E', Ê: 'E', Ç: 'C' };
const ALIAS: Record<string, string> = { '★': '*' };

/** Largeur en pixels d'un texte. */
function largeurTexte(s: string, k: number): number {
  return s.length * 4 * k - k;
}

function texte(p: Pix, x: number, y: number, s: string, c: RGBA, k = 1): void {
  let cx = x;
  for (const ch0 of s.toUpperCase()) {
    const ch = ACCENTS[ch0] ?? ALIAS[ch0] ?? ch0;
    const g = LETTRES[ch] ?? LETTRES[' ']!;
    for (let i = 0; i < 15; i++) if (g[i] === '1') p.rect(cx + (i % 3) * k, y + Math.floor(i / 3) * k, k, k, c);
    if (ACCENTS[ch0]) p.rect(cx + k, y - 2 * k, k, k, c);
    cx += 4 * k;
  }
}

/** Enseigne lumineuse : panneau sombre, lettres colorées et petit halo. */
function enseigne(p: Pix, cx: number, y: number, s: string, c: string, k = 2, fond = '#12081a'): void {
  const w = largeurTexte(s, k) + 8;
  const h = 5 * k + 8;
  const x = Math.round(cx - w / 2);
  const col = hex(c);
  p.rect(x - 2, y - 2, w + 4, h + 4, hex(c, 38));
  p.rect(x - 1, y - 1, w + 2, h + 2, hex(c, 60));
  p.rect(x, y, w, h, hex(fond));
  p.rect(x, y, w, 1, shade(col, -0.2));
  p.rect(x, y + h - 1, w, 1, shade(col, -0.2));
  p.rect(x, y, 1, h, shade(col, -0.2));
  p.rect(x + w - 1, y, 1, h, shade(col, -0.2));
  texte(p, x + 4, y + 4, s, shade(col, 0.35), k);
}

// ---------- Ciel et lointain ----------

function ciel(p: Pix, x0: number, x1: number, yMax: number, couleurs: string[], etoiles = 0): void {
  const n = couleurs.length;
  const bande = Math.ceil(yMax / n);
  for (let y = 0; y < yMax; y++) {
    const i = Math.min(n - 1, Math.floor(y / bande));
    const a = hex(couleurs[i]!);
    const b = hex(couleurs[Math.min(n - 1, i + 1)]!);
    const f = (y % bande) / bande;
    for (let x = x0; x < x1; x++) {
      // petit tramage entre deux bandes
      const dither = (x + y) % 2 === 0 ? f > 0.6 : f > 0.85;
      p.set(x, y, dither ? b : a);
    }
  }
  for (let i = 0; i < etoiles; i++) {
    const x = x0 + Math.floor(rnd() * (x1 - x0));
    const y = Math.floor(rnd() * yMax * 0.6);
    p.set(x, y, hex(pick(['#ffffff', '#fff4c0', '#c8d8ff']), 120 + Math.floor(rnd() * 130)));
    if (rnd() < 0.08) {
      p.set(x - 1, y, hex('#ffffff', 70));
      p.set(x + 1, y, hex('#ffffff', 70));
      p.set(x, y - 1, hex('#ffffff', 70));
      p.set(x, y + 1, hex('#ffffff', 70));
    }
  }
}

function lune(p: Pix, cx: number, cy: number, r: number, c = '#f4eed0'): void {
  p.ellipse(cx, cy, r + 5, r + 5, hex(c, 22));
  p.ellipse(cx, cy, r + 2, r + 2, hex(c, 40));
  p.ellipse(cx, cy, r, r, hex(c));
  p.ellipse(cx - r * 0.3, cy - r * 0.2, r * 0.25, r * 0.25, shade(hex(c), -0.12));
  p.ellipse(cx + r * 0.35, cy + r * 0.3, r * 0.18, r * 0.18, shade(hex(c), -0.1));
}

/** Silhouette de bâtiments lointains (un seul ton sombre). */
function lointain(p: Pix, x0: number, x1: number, base: number, hMin: number, hMax: number, c: string, largeurMin = 14, largeurMax = 34, fenetres = 0.25, tint = '#f2c85a'): void {
  const col = hex(c);
  let x = x0;
  while (x < x1) {
    const w = largeurMin + Math.floor(rnd() * (largeurMax - largeurMin));
    const h = hMin + Math.floor(rnd() * (hMax - hMin));
    p.rect(x, base - h, Math.min(w, x1 - x), h, col);
    if (rnd() < 0.3) p.rect(x + 3, base - h - 6, Math.min(w, x1 - x) - 6, 6, col);
    for (let wy = base - h + 5; wy < base - 4; wy += 7)
      for (let wx = x + 3; wx < x + w - 4; wx += 6) if (rnd() < fenetres) p.rect(wx, wy, 2, 3, hex(tint, 150));
    x += w + Math.floor(rnd() * 3);
  }
}

// ---------- Bâtiments ----------

interface Facade {
  x: number;
  w: number;
  h: number;
  mur: string;
  /** Corniche (bande du haut). */
  toit?: string;
  style?: 'brique' | 'enduit' | 'pierre';
  /** Probabilité qu'une fenêtre soit allumée, et sa couleur. */
  lit?: number;
  tint?: string;
  /** Probabilité qu'une fenêtre soit condamnée (planches). */
  planches?: number;
  /** Hauteur du rez-de-chaussée (pas de fenêtres dedans). */
  rdc?: number;
  /** Largeur des fenêtres / écart. */
  fw?: number;
  fh?: number;
  pas?: number;
  etage?: number;
}

function mur(p: Pix, x: number, y: number, w: number, h: number, c: string, style: Facade['style'] = 'enduit'): void {
  const base = hex(c);
  p.rect(x, y, w, h, base);
  if (style === 'brique') {
    const sombre = shade(base, -0.22);
    const clair = shade(base, 0.1);
    for (let j = 0; j < h; j += 4) {
      p.rect(x, y + j + 3, w, 1, sombre);
      for (let i = (j / 4) % 2 ? 4 : 0; i < w; i += 8) p.rect(x + i, y + j, 1, 3, sombre);
    }
    for (let k = 0; k < (w * h) / 40; k++) p.rect(x + Math.floor(rnd() * w), y + Math.floor(rnd() * h), 3, 1, rnd() < 0.5 ? clair : sombre);
  } else if (style === 'pierre') {
    for (let j = 0; j < h; j += 9) {
      p.rect(x, y + j, w, 1, shade(base, -0.18));
      for (let i = (j / 9) % 2 ? 7 : 0; i < w; i += 14) p.rect(x + i, y + j, 1, 9, shade(base, -0.18));
    }
  } else {
    for (let k = 0; k < (w * h) / 60; k++) p.set(x + Math.floor(rnd() * w), y + Math.floor(rnd() * h), shade(base, rnd() < 0.5 ? -0.1 : 0.08));
    p.rect(x, y, w, 1, shade(base, 0.12));
  }
}

function fenetre(p: Pix, x: number, y: number, w: number, h: number, lit: boolean, tint: string, planches = false, rideau: string | null = null): void {
  p.rect(x - 1, y - 1, w + 2, h + 2, hex('#1a1220'));
  if (planches) {
    p.rect(x, y, w, h, hex('#0e0a14'));
    for (let j = 1; j < h - 1; j += 4) {
      p.rect(x - 1, y + j, w + 2, 3, hex('#5a4030'));
      p.rect(x - 1, y + j, w + 2, 1, hex('#7a5a40'));
    }
    return;
  }
  const verre = lit ? hex(tint) : hex('#17122a');
  p.rect(x, y, w, h, verre);
  if (lit) {
    p.rect(x, y, w, 2, shade(verre, 0.25));
    if (rideau) p.rect(x, y, Math.floor(w / 3), h, hex(rideau));
    if (rideau) p.rect(x + w - Math.floor(w / 3), y, Math.floor(w / 3), h, hex(rideau));
  } else {
    p.rect(x + 1, y + 1, 2, 2, hex('#2a2448'));
  }
  p.rect(x + Math.floor(w / 2), y, 1, h, hex('#1a1220'));
  p.rect(x, y + Math.floor(h / 2), w, 1, hex('#1a1220'));
  p.rect(x - 1, y + h, w + 2, 2, hex('#3a2e44'));
}

function batiment(p: Pix, f: Facade, base: number): void {
  const top = base - f.h;
  mur(p, f.x, top, f.w, f.h, f.mur, f.style);
  // ombre sous la corniche et sur les côtés
  p.rect(f.x, top, f.w, 6, f.toit ? hex(f.toit) : shade(hex(f.mur), -0.35));
  p.rect(f.x, top + 6, f.w, 2, hex('#0c0814', 90));
  p.rect(f.x - 1, top - 1, f.w + 2, 1, hex('#0c0814'));
  p.rect(f.x - 1, top, 1, f.h, hex('#0c0814'));
  p.rect(f.x + f.w, top, 1, f.h, hex('#0c0814'));
  const fw = f.fw ?? 8;
  const fh = f.fh ?? 12;
  const pas = f.pas ?? 16;
  const rdc = f.rdc ?? 44;
  const etage = f.etage ?? 26;
  const cols = Math.max(1, Math.floor((f.w - 6) / pas));
  const marge = Math.floor((f.w - cols * pas + (pas - fw)) / 2);
  for (let y = top + 14; y + fh < base - rdc + 4; y += etage)
    for (let i = 0; i < cols; i++) {
      const lit = rnd() < (f.lit ?? 0.3);
      const planches = !lit && rnd() < (f.planches ?? 0);
      fenetre(p, f.x + marge + i * pas, y, fw, fh, lit, f.tint ?? '#f2c85a', planches, lit && rnd() < 0.4 ? pick(['#a83a3a', '#3a6aa8']) : null);
    }
}

function porte(p: Pix, x: number, base: number, w: number, h: number, c: string, lit: string | null = null): void {
  p.rect(x - 2, base - h - 2, w + 4, h + 2, hex('#1a1220'));
  p.rect(x, base - h, w, h, hex(c));
  p.rect(x + 2, base - h + 3, w - 4, h - 8, shade(hex(c), -0.18));
  p.rect(x + 2, base - h + 3, w - 4, 1, shade(hex(c), 0.15));
  p.rect(x + w - 5, base - Math.floor(h / 2), 2, 2, hex('#e8c84a'));
  if (lit) p.rect(x, base - h - 5, w, 3, hex(lit));
}

function auvent(p: Pix, x: number, y: number, w: number, c1: string, c2: string): void {
  for (let i = 0; i < w; i += 6) {
    p.rect(x + i, y, 6, 8, hex(i % 12 === 0 ? c1 : c2));
    p.rect(x + i, y + 8, 6, 3, hex(i % 12 === 0 ? c1 : c2));
    p.rect(x + i + 1, y + 11, 4, 1, hex(i % 12 === 0 ? c1 : c2));
  }
  p.rect(x, y, w, 1, hex('#ffffff', 60));
  p.rect(x, y + 12, w, 2, hex('#0c0814', 80));
}

// ---------- Objets de rue ----------

interface Lueur {
  x: number;
  y: number;
  couleur: string;
  rayon: number;
  clignote?: number;
}
export type LueursDecor = Lueur[];

function lampadaire(p: Pix, x: number, base: number, h: number, c = '#f6e08a'): Lueur {
  p.rect(x - 1, base - h, 3, h, hex('#1c1828'));
  p.rect(x - 1, base - h, 1, h, hex('#2e2840'));
  p.rect(x - 4, base - 4, 9, 4, hex('#1c1828'));
  p.rect(x, base - h - 2, 8, 3, hex('#1c1828'));
  p.rect(x + 5, base - h + 1, 5, 3, hex(c));
  p.rect(x + 5, base - h + 4, 5, 1, hex(c, 90));
  // cône de lumière sur le sol
  for (let k = 0; k < 14; k++) p.rect(x + 7 - k, base - h + 5 + k * 2, 2 + k * 2, 2, hex(c, Math.max(8, 38 - k * 2)));
  return { x: x + 8, y: base - h + 3, couleur: c, rayon: 3.2 };
}

function poubelle(p: Pix, x: number, base: number, c = '#2e5a3e'): void {
  p.rect(x, base - 22, 26, 22, hex(c));
  p.rect(x, base - 22, 26, 3, shade(hex(c), 0.2));
  p.rect(x + 1, base - 20, 1, 18, shade(hex(c), 0.12));
  for (let i = 4; i < 24; i += 6) p.rect(x + i, base - 17, 1, 13, shade(hex(c), -0.3));
  p.rect(x - 1, base - 24, 28, 3, shade(hex(c), -0.15));
  // sac qui dépasse
  p.ellipse(x + 8, base - 27, 5, 4, hex('#1c1c24'));
  p.set(x + 17, base - 26, hex('#e8e0d0'));
  p.rect(x + 16, base - 28, 4, 2, hex('#d8d0c0'));
}

function chat(p: Pix, x: number, base: number): void {
  const c = hex('#14101c');
  p.ellipse(x + 6, base - 5, 6, 4, c);
  p.ellipse(x + 11, base - 9, 3.5, 3.5, c);
  p.rect(x + 9, base - 13, 2, 3, c);
  p.rect(x + 12, base - 13, 2, 3, c);
  p.rect(x - 2, base - 8, 2, 7, c);
  p.set(x + 10, base - 9, hex('#ffe45a'));
  p.set(x + 12, base - 9, hex('#ffe45a'));
}

function flaque(p: Pix, x: number, y: number, w: number, c = '#6a8ac8'): void {
  p.ellipse(x + w / 2, y, w / 2, 2.2, hex('#1a1630'));
  p.ellipse(x + w / 2, y, w / 2 - 1.5, 1.2, hex(c, 110));
  p.rect(x + 4, y - 1, 4, 1, hex('#ffffff', 90));
}

function voiture(p: Pix, x: number, base: number, c: string, versDroite = true): void {
  const col = hex(c);
  // ombre
  p.ellipse(x + 36, base + 1, 38, 3, hex('#0c0814', 120));
  p.rect(x, base - 14, 72, 10, col);
  p.rect(x + 10, base - 22, 44, 9, col);
  p.rect(x + 12, base - 21, 18, 7, hex('#2a3858'));
  p.rect(x + 33, base - 21, 18, 7, hex('#2a3858'));
  p.rect(x + 12, base - 21, 18, 1, hex('#8aa0d0', 120));
  p.rect(x, base - 14, 72, 2, shade(col, 0.22));
  p.rect(x, base - 6, 72, 2, shade(col, -0.35));
  p.rect(versDroite ? x + 69 : x, base - 11, 3, 3, hex('#f8e8a0'));
  p.rect(versDroite ? x : x + 69, base - 11, 3, 3, hex('#e03a3a'));
  for (const wx of [10, 52]) {
    p.ellipse(x + wx + 5, base - 3, 6, 6, hex('#14101a'));
    p.ellipse(x + wx + 5, base - 3, 3, 3, hex('#8a8a98'));
  }
  p.rect(x + 36, base - 10, 3, 1, hex('#0c0814', 120));
}

function palmier(p: Pix, x: number, base: number, h: number): void {
  const tronc = hex('#4a3020');
  for (let i = 0; i < h; i++) {
    const dx = Math.round(Math.sin(i / 22) * 3);
    p.rect(x + dx - 2, base - i, 5, 1, i % 4 === 0 ? shade(tronc, -0.2) : tronc);
  }
  const top = x + Math.round(Math.sin(h / 22) * 3);
  const ty = base - h;
  const vert = hex('#1e5a3a');
  for (const [dx, dy] of [[-22, 6], [-16, -2], [-6, -8], [6, -8], [16, -2], [22, 6], [-12, 10], [12, 10]] as const) {
    p.line(top, ty, top + dx, ty + dy, vert);
    p.line(top, ty + 1, top + dx, ty + dy + 1, shade(vert, -0.25));
    p.line(top + dx, ty + dy, top + dx + Math.sign(dx) * 3, ty + dy + 5, vert);
  }
  p.ellipse(top, ty + 1, 3, 3, hex('#6a4a2a'));
}

function arbre(p: Pix, x: number, base: number, h: number, c = '#1c3a2a'): void {
  p.rect(x - 2, base - h * 0.45, 5, h * 0.45, hex('#3a2418'));
  p.ellipse(x, base - h * 0.62, h * 0.32, h * 0.3, hex(c));
  p.ellipse(x - h * 0.16, base - h * 0.5, h * 0.2, h * 0.18, shade(hex(c), -0.15));
  p.ellipse(x + h * 0.15, base - h * 0.78, h * 0.2, h * 0.18, shade(hex(c), 0.1));
}

/** Trottoir (y0 → y1), bordure, puis chaussée jusqu'en bas. */
function sol(p: Pix, x0: number, x1: number, y0: number, c: string, route = '#1e1a2a'): void {
  const t = hex(c);
  p.rect(x0, y0, x1 - x0, 40, t);
  for (let x = x0; x < x1; x += 24) p.rect(x, y0, 1, 40, shade(t, -0.18));
  for (let y = y0 + 13; y < y0 + 40; y += 14) p.rect(x0, y, x1 - x0, 1, shade(t, -0.18));
  p.rect(x0, y0, x1 - x0, 2, shade(t, -0.35));
  for (let k = 0; k < (x1 - x0) / 6; k++) p.set(x0 + Math.floor(rnd() * (x1 - x0)), y0 + 3 + Math.floor(rnd() * 36), shade(t, rnd() < 0.5 ? -0.12 : 0.1));
  // bordure + caniveau + chaussée
  p.rect(x0, y0 + 40, x1 - x0, 4, shade(t, 0.15));
  p.rect(x0, y0 + 44, x1 - x0, 3, shade(t, -0.4));
  p.rect(x0, y0 + 47, x1 - x0, H - y0 - 47, hex(route));
  for (let x = x0 + 10; x < x1; x += 50) p.rect(x, y0 + 52, 26, 2, hex('#6a6478'));
}

// ---------- 1. La rue d'une ville perdue (1280 × 256) ----------

export const RUE: { lueurs: LueursDecor } = { lueurs: [] };

export function rue(): Pix {
  seed = 7001;
  const p = new Pix(1280, H);
  ciel(p, 0, 1280, 190, ['#07061a', '#0c0a24', '#141034', '#1f163e', '#2e1c48'], 90);
  lune(p, 600, 22, 13);
  lointain(p, 0, 1280, 150, 40, 100, '#120e26', 16, 40, 0.18);
  lointain(p, 0, 1280, 170, 30, 70, '#0e0a1e', 20, 46, 0.1, '#e8c060');
  const base = 184;
  // immeubles
  batiment(p, { x: 0, w: 210, h: 160, mur: '#4a3a3a', toit: '#2e2428', style: 'brique', lit: 0.12, planches: 0.5, rdc: 40 }, base);
  batiment(p, { x: 214, w: 270, h: 130, mur: '#3e3c52', toit: '#262238', style: 'enduit', lit: 0.2, planches: 0.2, rdc: 44 }, base);
  batiment(p, { x: 488, w: 190, h: 150, mur: '#4e3a30', toit: '#2c2020', style: 'brique', lit: 0.22, planches: 0.1, rdc: 44 }, base);
  batiment(p, { x: 682, w: 330, h: 138, mur: '#34405a', toit: '#222a40', style: 'enduit', lit: 0.18, planches: 0.15, rdc: 44 }, base);
  batiment(p, { x: 1016, w: 264, h: 156, mur: '#443236', toit: '#2a1e22', style: 'brique', lit: 0.1, planches: 0.4, rdc: 46 }, base);
  // vitrines et portes du rez-de-chaussée
  // 1) ancienne boutique à vendre
  p.rect(30, base - 40, 140, 36, hex('#12101c'));
  p.rect(30, base - 40, 140, 2, hex('#6a5a40'));
  for (let x = 30; x < 170; x += 8) p.rect(x, base - 38, 6, 34, hex('#3a2e3a'));
  texte(p, 44, base - 66, 'A VENDRE', hex('#c8b890'), 2);
  p.rect(40, base - 71, 100, 1, hex('#5a4a40'));
  // 2) tabac fermé : volet roulant
  p.rect(236, base - 44, 120, 40, hex('#6a6a7a'));
  for (let y = base - 44; y < base - 4; y += 3) p.rect(236, y, 120, 1, hex('#4a4a5a'));
  enseigne(p, 296, base - 66, 'TABAC', '#c83a3a', 2, '#1c0c10');
  p.rect(262, base - 46, 6, 2, hex('#3a3a46'));
  // graffiti sur le volet
  p.rect(300, base - 30, 18, 3, hex('#e84aa0', 200));
  p.rect(304, base - 36, 3, 14, hex('#e84aa0', 200));
  p.rect(322, base - 24, 24, 3, hex('#4ae8d0', 200));
  porte(p, 392, base, 30, 46, '#3a2c3a');
  p.rect(430, base - 40, 40, 36, hex('#1a1426'));
  p.rect(432, base - 38, 36, 32, hex('#262040'));
  // 3) le bar : porte close et néon qui clignote
  porte(p, 560, base, 34, 50, '#5a2a30');
  enseigne(p, 576, base - 82, 'BAR', '#ff4a9a', 3, '#1a0818');
  p.rect(510, base - 40, 36, 34, hex('#1c1226'));
  fenetre(p, 514, base - 36, 28, 26, true, '#7a3a60');
  p.rect(610, base - 38, 56, 32, hex('#1a1224'));
  fenetre(p, 614, base - 34, 48, 24, false, '#000');
  // 4) un mur avec des affiches
  p.rect(704, base - 80, 56, 76, hex('#2a2038'));
  for (const [x, y, c] of [[708, 70, '#c8a850'], [736, 94, '#6a8ac8'], [712, 112, '#d86a8a']] as const) {
    p.rect(x, base - y, 20, 26, hex(c));
    p.rect(x + 2, base - y + 3, 16, 3, shade(hex(c), -0.3));
    p.rect(x + 2, base - y + 9, 12, 1, shade(hex(c), -0.3));
  }
  // la grande affiche VEGAS : le rêve
  p.rect(790, base - 112, 74, 100, hex('#1a1030'));
  p.rect(792, base - 110, 70, 96, hex('#3a1a5a'));
  for (let i = 0; i < 6; i++) p.rect(792, base - 110 + i * 3, 70, 1, hex('#e8508a', 40 + i * 12));
  texte(p, 801, base - 100, 'VEGAS', hex('#ffd75e'), 3);
  p.rect(800, base - 82, 54, 1, hex('#ffd75e'));
  for (let i = 0; i < 5; i++) p.rect(805 + i * 10, base - 76 - (i % 2) * 4, 6, 28 + (i % 3) * 8, hex(['#e8508a', '#ffd75e', '#4ac8e8'][i % 3]!, 220));
  p.rect(792, base - 30, 70, 16, hex('#0c0818', 160));
  texte(p, 806, base - 28, 'REVE PAS', hex('#a898c8'), 1);
  // le déchirement
  p.rect(846, base - 112, 18, 14, hex('#2e2438'));
  p.rect(792, base - 22, 14, 8, hex('#2e2438'));
  porte(p, 900, base, 32, 46, '#2a3a4a');
  p.rect(960, base - 40, 44, 36, hex('#1a1426'));
  fenetre(p, 964, base - 36, 36, 28, false, '#000');
  // 5) la cave : porte rouillée, ampoule nue, panneau À LOUER
  p.rect(1090, base - 60, 130, 56, hex('#2a1e22'));
  p.rect(1130, base - 54, 54, 54, hex('#14101a'));
  p.rect(1126, base - 58, 62, 6, hex('#5a4a50'));
  p.rect(1126, base - 58, 62, 1, hex('#8a7a80'));
  // les marches qui descendent
  for (let i = 0; i < 4; i++) p.rect(1134 + i * 2, base - 8 + i * 2, 46 - i * 4, 2, hex(['#4a4250', '#3a3440', '#2c2832', '#1e1a24'][i]!));
  p.rect(1140, base - 50, 38, 46, hex('#3a2418'));
  p.rect(1142, base - 48, 34, 42, hex('#4a2e1e'));
  for (let y = base - 46; y < base - 8; y += 5) p.rect(1142, y, 34, 1, hex('#2e1c12'));
  for (let k = 0; k < 14; k++) p.rect(1142 + Math.floor(rnd() * 32), base - 48 + Math.floor(rnd() * 38), 3, 2, hex('#8a4a22', 200));
  p.rect(1170, base - 28, 3, 3, hex('#c8a84a'));
  p.rect(1160, base - 66, 1, 6, hex('#14101a'));
  p.rect(1158, base - 61, 5, 4, hex('#ffe9a0'));
  p.rect(1156, base - 63, 9, 8, hex('#ffe9a0', 60));
  // panneau « À LOUER » de travers
  p.rect(1196, base - 62, 1, 12, hex('#14101a'));
  p.rect(1084, base - 62, 1, 12, hex('#14101a'));
  p.rect(1092, base - 52, 28, 14, hex('#d8d0b0'));
  p.rect(1092, base - 52, 28, 1, hex('#a89870'));
  texte(p, 1096, base - 49, 'A LOUER', hex('#a83a3a'), 1);
  texte(p, 1096, base - 42, 'CAVE', hex('#3a3a4a'), 1);
  // trottoir, route, objets
  sol(p, 0, 1280, base, '#3a364a');
  const lamp1 = lampadaire(p, 236, base + 36, 120);
  const lamp2 = lampadaire(p, 640, base + 36, 120);
  const lamp3 = lampadaire(p, 1060, base + 36, 120);
  void lamp1;
  void lamp2;
  void lamp3;
  poubelle(p, 372, base + 14);
  chat(p, 380, base - 8);
  poubelle(p, 466, base + 16, '#3a4a5a');
  flaque(p, 150, base + 28, 48);
  flaque(p, 760, base + 26, 60);
  flaque(p, 1000, base + 30, 40);
  // papiers au sol
  for (const x of [90, 330, 540, 820, 940, 1230]) p.rect(x, base + 24 + (x % 9), 4, 2, hex('#d8d0c0', 200));
  RUE.lueurs = [
    { x: 576, y: 196 - 82 + 12, couleur: '#ff4a9a', rayon: 3.4, clignote: 0.6 },
    { x: 244, y: 100, couleur: '#f6e08a', rayon: 3.2, clignote: 0.15 },
    { x: 648, y: 100, couleur: '#f6e08a', rayon: 3.2 },
    { x: 1068, y: 100, couleur: '#f6e08a', rayon: 3.2, clignote: 0.3 },
    { x: 1160, y: base - 60, couleur: '#ffe9a0', rayon: 1.8, clignote: 0.25 },
  ].map((l) => ({ ...l, x: l.x, y: l.y }));
  p.outline(OUT);
  return p;
}

// ---------- 2. La façade du bar-restaurant mafieux (960 × 256) ----------

export const BAR_FACADE: { lueurs: LueursDecor } = { lueurs: [] };

export function barFacade(): Pix {
  seed = 7002;
  const p = new Pix(960, H);
  ciel(p, 0, 960, 190, ['#08061c', '#100c2c', '#1c1240', '#2c1a4c', '#3a2250'], 70);
  lune(p, 840, 40, 12, '#f0e8c8');
  lointain(p, 0, 960, 150, 50, 110, '#150f2c', 18, 42, 0.2);
  const base = 184;
  // grand immeuble de brique rouge
  batiment(p, { x: 0, w: 230, h: 150, mur: '#5a2a2e', toit: '#34181c', style: 'brique', lit: 0.4, planches: 0, rdc: 44 }, base);
  batiment(p, { x: 730, w: 230, h: 142, mur: '#52302a', toit: '#301c18', style: 'brique', lit: 0.35, rdc: 44 }, base);
  // le restaurant : façade crème et verte
  mur(p, 234, base - 118, 492, 118, '#6a5a44', 'enduit');
  p.rect(234, base - 118, 492, 8, hex('#2e5a3e'));
  p.rect(234, base - 110, 492, 2, hex('#e8d8a0'));
  p.rect(234, base - 118, 492, 1, hex('#0c0814'));
  for (const x of [250, 330, 410, 500, 580, 660]) fenetre(p, x, base - 100, 30, 24, rnd() < 0.7, '#f2c85a', false, '#a83a3a');
  enseigne(p, 480, base - 150, 'TRATTORIA', '#4ae86a', 3, '#0a1a10');
  enseigne(p, 480, base - 128, 'CHEZ NONNO', '#ffd75e', 1, '#1c1408');
  // vitrines à rideaux à carreaux
  for (const x of [262, 540]) {
    p.rect(x - 3, base - 70, 130, 56, hex('#1a1220'));
    p.rect(x, base - 67, 124, 50, hex('#f0b848'));
    p.rect(x, base - 67, 124, 4, hex('#fff0b0'));
    // rideau à carreaux rouge et blanc
    for (let i = 0; i < 124; i += 6) for (let j = 0; j < 20; j += 6) p.rect(x + i, base - 67 + j, 6, 6, hex((i / 6 + j / 6) % 2 ? '#d83a3a' : '#f4ecdc'));
    // tables et silhouettes dedans
    p.rect(x + 8, base - 36, 28, 3, hex('#e8e0d0'));
    p.rect(x + 20, base - 33, 3, 14, hex('#4a3020'));
    p.ellipse(x + 64, base - 40, 6, 6, hex('#2a1a1a'));
    p.rect(x + 57, base - 34, 14, 17, hex('#2a1a1a'));
    p.ellipse(x + 100, base - 40, 6, 6, hex('#1a1a2a'));
    p.rect(x + 93, base - 34, 14, 17, hex('#1a1a2a'));
    p.rect(x + 78, base - 36, 28, 3, hex('#e8e0d0'));
    p.rect(x, base - 17, 124, 3, hex('#5a3a22'));
    // bordure de fenêtre
    p.rect(x, base - 67, 124, 1, hex('#2a1a10'));
  }
  // porte à double battant avec auvent rayé
  p.rect(386, base - 78, 108, 78, hex('#1a1220'));
  p.rect(392, base - 72, 96, 72, hex('#3a2418'));
  p.rect(394, base - 70, 44, 70, hex('#5a3a22'));
  p.rect(442, base - 70, 44, 70, hex('#5a3a22'));
  p.rect(398, base - 66, 36, 62, hex('#f0b848', 200));
  p.rect(446, base - 66, 36, 62, hex('#f0b848', 200));
  p.rect(438, base - 70, 4, 70, hex('#2a1810'));
  p.rect(432, base - 34, 3, 6, hex('#e8c84a'));
  p.rect(445, base - 34, 3, 6, hex('#e8c84a'));
  auvent(p, 372, base - 98, 136, '#d83a3a', '#f4ecdc');
  // plantes en pot
  for (const x of [368, 500]) {
    p.rect(x, base - 20, 14, 20, hex('#8a4a2a'));
    p.rect(x - 1, base - 22, 16, 4, hex('#a85a32'));
    p.ellipse(x + 7, base - 34, 10, 14, hex('#1e5a32'));
    p.ellipse(x + 3, base - 30, 6, 8, hex('#2e7a42'));
  }
  // tuyau et gouttière sur les immeubles voisins
  p.rect(226, base - 150, 4, 150, hex('#2a2430'));
  p.rect(730, base - 142, 4, 142, hex('#2a2430'));
  // rez-de-chaussée des immeubles voisins
  porte(p, 90, base, 34, 50, '#2e2a40', '#ffd75e');
  p.rect(150, base - 40, 60, 34, hex('#1a1426'));
  fenetre(p, 154, base - 36, 52, 26, true, '#f0b848', false, '#a83a3a');
  porte(p, 830, base, 34, 50, '#3a2a2a');
  p.rect(880, base - 40, 70, 34, hex('#1a1426'));
  fenetre(p, 884, base - 36, 62, 26, true, '#f2c85a');
  sol(p, 0, 960, base, '#403a4a');
  const l1 = lampadaire(p, 20, base + 36, 124, '#ffd88a');
  const l2 = lampadaire(p, 726, base + 36, 124, '#ffd88a');
  void l1;
  void l2;
  // la grosse voiture noire garée
  voiture(p, 40, base + 62, '#16161e', true);
  // la voiture a des vitres teintées, deux antennes
  p.rect(60, base + 40, 1, 12, hex('#6a6a7a'));
  flaque(p, 560, base + 30, 56);
  flaque(p, 200, base + 28, 40);
  BAR_FACADE.lueurs = [
    { x: 480, y: 52, couleur: '#4ae86a', rayon: 4.5, clignote: 0.2 },
    { x: 440, y: base - 40, couleur: '#ffd070', rayon: 3.4 },
    { x: 330, y: base - 40, couleur: '#ffb050', rayon: 3 },
    { x: 600, y: base - 40, couleur: '#ffb050', rayon: 3 },
    { x: 28, y: 100, couleur: '#ffd88a', rayon: 3.2 },
    { x: 734, y: 100, couleur: '#ffd88a', rayon: 3.2 },
  ];
  p.outline(OUT);
  return p;
}

// ---------- 3. Le village et la salle des fêtes (1088 × 256) ----------

export const VILLAGE: { lueurs: LueursDecor } = { lueurs: [] };

export function village(): Pix {
  seed = 7003;
  const p = new Pix(1088, H);
  ciel(p, 0, 1088, 200, ['#1a1440', '#3a2058', '#7a3a62', '#c8605a', '#f0985a', '#f8c070'], 30);
  // soleil couchant
  p.ellipse(160, 150, 30, 30, hex('#ffe08a', 60));
  p.ellipse(160, 150, 20, 20, hex('#fff0b0'));
  // collines
  for (let x = 0; x < 1088; x++) {
    const h1 = 160 + Math.sin(x / 90) * 14 + Math.sin(x / 31) * 4;
    const h2 = 172 + Math.sin(x / 60 + 2) * 10;
    p.rect(x, Math.round(h1), 1, 80, hex('#5a3a58'));
    p.rect(x, Math.round(h2), 1, 80, hex('#3a2a48'));
  }
  // le clocher de l'église
  p.rect(300, 90, 26, 90, hex('#3a2a40'));
  p.rect(296, 86, 34, 6, hex('#2a1e30'));
  for (let i = 0; i < 18; i++) p.rect(302 + Math.floor(i / 2), 70 + i, 22 - i, 1, hex('#2a1e30'));
  p.rect(310, 104, 8, 16, hex('#f2c85a'));
  p.rect(312, 56, 2, 16, hex('#2a1e30'));
  p.rect(308, 60, 10, 2, hex('#2a1e30'));
  p.rect(200, 138, 140, 44, hex('#4a3040'));
  for (const x of [214, 244, 274]) fenetre(p, x, 150, 8, 14, rnd() < 0.5, '#f2c85a');
  // champs
  for (let y = 176; y < 190; y += 3) p.rect(0, y, 760, 1, hex(y % 2 ? '#4a4a2a' : '#5a5a30'));
  // la salle des fêtes (à droite) : bâtiment bas, crépi clair, toit de tuiles
  const bx = 640;
  const bw = 420;
  const base = 186;
  mur(p, bx, base - 92, bw, 92, '#c8b890', 'enduit');
  for (let i = 0; i < bw; i += 6) {
    p.rect(bx + i, base - 112, 6, 22, hex(i % 12 === 0 ? '#a84a38' : '#8a3a2e'));
    p.rect(bx + i, base - 112, 6, 2, hex('#c86a50'));
  }
  p.rect(bx - 6, base - 94, bw + 12, 4, hex('#6a2a22'));
  // fronton central
  for (let i = 0; i < 24; i++) p.rect(bx + 210 - i * 3, base - 136 + i, i * 6 + 1, 1, hex(i % 6 === 0 ? '#c86a50' : '#8a3a2e'));
  p.rect(bx + 150, base - 112, 120, 20, hex('#d8c8a0'));
  p.rect(bx + 150, base - 112, 120, 2, hex('#6a2a22'));
  enseigne(p, bx + 210, base - 108, 'SALLE DES FETES', '#ffd75e', 1, '#2a1a08');
  // double porte
  p.rect(bx + 170, base - 66, 80, 66, hex('#4a2a1e'));
  p.rect(bx + 174, base - 62, 36, 62, hex('#8a5a32'));
  p.rect(bx + 212, base - 62, 34, 62, hex('#8a5a32'));
  p.rect(bx + 178, base - 58, 28, 26, hex('#f2c85a'));
  p.rect(bx + 216, base - 58, 26, 26, hex('#f2c85a'));
  p.rect(bx + 208, base - 62, 4, 62, hex('#4a2a1e'));
  p.rect(bx + 204, base - 30, 3, 6, hex('#e8c84a'));
  p.rect(bx + 214, base - 30, 3, 6, hex('#e8c84a'));
  // fenêtres
  for (const x of [30, 80, 290, 340]) {
    p.rect(bx + x - 2, base - 74, 34, 40, hex('#4a3a2a'));
    p.rect(bx + x, base - 72, 30, 36, hex('#f2c85a'));
    p.rect(bx + x + 14, base - 72, 2, 36, hex('#4a3a2a'));
    p.rect(bx + x, base - 55, 30, 2, hex('#4a3a2a'));
    p.rect(bx + x - 3, base - 34, 36, 3, hex('#8a7a5a'));
  }
  // guirlande de fanions
  const fan = ['#e84a4a', '#f0d040', '#4a8ae8', '#e84ab8', '#4ae88a'];
  for (let i = 0; i < 52; i++) {
    const x = bx - 10 + i * 8.4;
    const y = base - 100 + Math.sin(i / 52 * Math.PI * 4) * 6 + 14;
    p.rect(x, y, 6, 1, hex('#3a2a20'));
    for (let k = 0; k < 4; k++) p.rect(x + k, y + 1 + k, 6 - 2 * k, 1, hex(fan[i % 5]!));
  }
  // grosse affiche : LOTO
  p.rect(bx + 276, base - 58, 70, 40, hex('#2a1e30'));
  p.rect(bx + 279, base - 55, 64, 34, hex('#f4ecd0'));
  texte(p, bx + 285, base - 50, 'LOTO', hex('#d83a3a'), 3);
  texte(p, bx + 284, base - 31, 'SAMEDI 20H', hex('#3a3a4a'), 1);
  texte(p, bx + 284, base - 24, 'GRAND PRIX', hex('#3a3a4a'), 1);
  // arbres
  arbre(p, 610, base + 8, 96, '#24402a');
  arbre(p, 1068, base + 6, 88, '#28462e');
  // route de terre
  p.rect(0, base, 1088, 70, hex('#6a5038'));
  for (let k = 0; k < 520; k++) p.set(Math.floor(rnd() * 1088), base + 2 + Math.floor(rnd() * 66), shade(hex('#6a5038'), rnd() < 0.5 ? -0.15 : 0.12));
  p.rect(0, base, 1088, 3, hex('#4a3a28'));
  // herbe du bord
  for (let x = 0; x < 1088; x += 2) {
    const h = 2 + Math.floor(rnd() * 5);
    p.rect(x, base - h, 1, h, hex(rnd() < 0.5 ? '#3a5a2a' : '#4a6a30'));
  }
  // ornières
  for (const y of [base + 26, base + 44]) {
    p.rect(0, y, 1088, 2, hex('#4a3a28'));
    p.rect(0, y + 2, 1088, 1, hex('#7a6044'));
  }
  // panneau du village
  p.rect(60, base - 54, 3, 54, hex('#4a3a2a'));
  p.rect(10, base - 70, 112, 30, hex('#2a5a8a'));
  p.rect(12, base - 68, 108, 26, hex('#f4f0e0'));
  p.rect(12, base - 68, 108, 3, hex('#2a5a8a'));
  texte(p, 18, base - 62, 'ST-GLINGLIN', hex('#2a3a5a'), 2);
  texte(p, 18, base - 50, '112 HABITANTS', hex('#6a6a7a'), 1);
  // barrière
  for (let x = 130; x < 560; x += 14) {
    p.rect(x, base - 22, 3, 22, hex('#8a6a42'));
    p.rect(x, base - 22, 3, 2, hex('#b08a58'));
  }
  p.rect(130, base - 18, 430, 3, hex('#9a7a4c'));
  p.rect(130, base - 9, 430, 3, hex('#9a7a4c'));
  // botte de foin
  p.ellipse(430, base + 8, 22, 14, hex('#c8a040'));
  p.ellipse(430, base + 8, 14, 9, hex('#e0b850'));
  p.ellipse(430, base + 8, 5, 3, hex('#c8a040'));
  VILLAGE.lueurs = [
    { x: bx + 210, y: base - 30, couleur: '#ffd070', rayon: 3.4 },
    { x: bx + 60, y: base - 56, couleur: '#ffd070', rayon: 2.4 },
    { x: bx + 310, y: base - 56, couleur: '#ffd070', rayon: 2.4 },
    { x: bx + 210, y: base - 108, couleur: '#ffd75e', rayon: 3, clignote: 0.12 },
  ];
  p.outline(OUT);
  return p;
}

// ---------- 4. Porto Bastone et le Trèfle Noir (1152 × 256) ----------

export const VILLE: { lueurs: LueursDecor } = { lueurs: [] };

export function ville(): Pix {
  seed = 7004;
  const p = new Pix(1152, H);
  ciel(p, 0, 1152, 190, ['#060a1c', '#0a1430', '#122040', '#1e3050', '#2e4058'], 90);
  lune(p, 980, 44, 14, '#e8f0e0');
  lointain(p, 0, 1152, 150, 50, 120, '#0e1628', 20, 44, 0.2);
  // grues et mâts du port
  for (const x of [60, 380]) {
    p.rect(x, 60, 3, 100, hex('#14202e'));
    p.rect(x - 30, 60, 90, 3, hex('#14202e'));
    p.line(x + 1, 60, x + 50, 64, hex('#14202e'));
    p.rect(x + 50, 62, 1, 30, hex('#14202e'));
    p.rect(x + 46, 90, 9, 6, hex('#14202e'));
    p.set(x - 28, 58, hex('#e84a4a'));
  }
  // le port : l'eau, un bateau
  p.rect(0, 160, 320, 30, hex('#0e1c34'));
  for (let y = 164; y < 188; y += 5) for (let x = (y % 10) * 2; x < 320; x += 14) p.rect(x, y, 6, 1, hex('#2a4468', 160));
  p.rect(100, 140, 100, 18, hex('#2a2430'));
  p.rect(110, 128, 40, 14, hex('#3a3040'));
  p.rect(114, 132, 6, 5, hex('#f2c85a'));
  p.rect(126, 132, 6, 5, hex('#f2c85a'));
  p.rect(160, 100, 2, 42, hex('#1a1424'));
  const base = 184;
  // immeubles
  batiment(p, { x: 320, w: 190, h: 140, mur: '#5a4640', toit: '#342824', style: 'brique', lit: 0.3, rdc: 44 }, base);
  batiment(p, { x: 514, w: 160, h: 126, mur: '#4a4a52', toit: '#2c2c34', style: 'pierre', lit: 0.25, rdc: 44 }, base);
  // le Trèfle Noir : grande façade verte et or
  const cx = 690;
  const cw = 440;
  mur(p, cx, base - 130, cw, 130, '#143a2c', 'pierre');
  p.rect(cx, base - 130, cw, 10, hex('#0a2018'));
  p.rect(cx, base - 122, cw, 2, hex('#c8a040'));
  p.rect(cx - 4, base - 134, cw + 8, 4, hex('#c8a040'));
  for (const x of [cx + 10, cx + cw - 30]) {
    p.rect(x, base - 120, 20, 120, hex('#0e2c20'));
    p.rect(x, base - 120, 3, 120, hex('#2a5a44'));
    p.rect(x - 3, base - 124, 26, 5, hex('#c8a040'));
    p.rect(x - 3, base - 6, 26, 6, hex('#c8a040'));
  }
  // le trèfle géant (trois ronds et une tige)
  const tx = cx + cw / 2;
  p.ellipse(tx - 11, 52, 11, 11, hex('#2ae86a', 50));
  p.ellipse(tx + 11, 52, 11, 11, hex('#2ae86a', 50));
  p.ellipse(tx, 38, 11, 11, hex('#2ae86a', 50));
  for (const [dx, dy] of [[-9, 56], [9, 56], [0, 43]] as const) {
    p.ellipse(tx + dx, dy, 9, 9, hex('#1a5a38'));
    p.ellipse(tx + dx, dy, 7, 7, hex('#34f07a'));
  }
  p.rect(tx - 1, 62, 3, 14, hex('#34f07a'));
  p.ellipse(tx, 52, 4, 4, hex('#bfffd8'));
  enseigne(p, tx, base - 118, 'LE TREFLE NOIR', '#ffd75e', 2, '#0a1c14');
  // fenêtres dorées
  for (const x of [cx + 50, cx + 110, cx + 300, cx + 360]) {
    fenetre(p, x, base - 90, 28, 34, rnd() < 0.8, '#f2b858', false, '#7a1a2a');
  }
  // entrée : porte de verre dorée, tapis rouge, colonnes
  p.rect(cx + 170, base - 80, 100, 80, hex('#0a2018'));
  p.rect(cx + 176, base - 74, 88, 74, hex('#f2b858'));
  p.rect(cx + 176, base - 74, 88, 4, hex('#fff0b0'));
  p.rect(cx + 218, base - 74, 4, 74, hex('#7a5a22'));
  for (let i = 0; i < 6; i++) p.rect(cx + 180 + i * 6, base - 70, 1, 66, hex('#fff0b0', 90));
  p.rect(cx + 160, base - 90, 120, 12, hex('#7a1a2a'));
  p.rect(cx + 160, base - 90, 120, 2, hex('#c8a040'));
  p.rect(cx + 160, base - 78, 120, 2, hex('#c8a040'));
  for (let i = 0; i < 12; i++) p.set(cx + 168 + i * 9, base - 85, hex('#ffe9a0'));
  // tapis rouge
  p.rect(cx + 180, base, 80, 44, hex('#a82a3a'));
  p.rect(cx + 180, base, 80, 2, hex('#e85a6a'));
  p.rect(cx + 180, base + 42, 80, 2, hex('#6a1a26'));
  p.rect(cx + 180, base, 3, 44, hex('#c8a040'));
  p.rect(cx + 257, base, 3, 44, hex('#c8a040'));
  // sol, lampadaires
  sol(p, 0, 1152, base, '#34384a');
  p.rect(cx + 180, base, 80, 44, hex('#a82a3a'));
  p.rect(cx + 180, base, 80, 2, hex('#e85a6a'));
  p.rect(cx + 180, base + 42, 80, 2, hex('#6a1a26'));
  p.rect(cx + 180, base, 3, 44, hex('#c8a040'));
  p.rect(cx + 257, base, 3, 44, hex('#c8a040'));
  lampadaire(p, 300, base + 36, 120, '#9ad0ff');
  lampadaire(p, 680, base + 36, 120, '#ffd88a');
  // le port : quai
  p.rect(0, base, 320, 4, hex('#4a4050'));
  for (let x = 6; x < 320; x += 52) {
    p.rect(x, base - 12, 6, 12, hex('#6a5a3a'));
    p.rect(x - 1, base - 14, 8, 3, hex('#8a7a52'));
  }
  // tonneaux et caisses sur le quai
  for (const x of [20, 250]) {
    p.rect(x, base + 4, 22, 24, hex('#6a4a2a'));
    p.rect(x, base + 8, 22, 2, hex('#2a1e18'));
    p.rect(x, base + 20, 22, 2, hex('#2a1e18'));
    p.rect(x, base + 4, 22, 2, hex('#8a6a42'));
  }
  p.rect(70, base + 14, 28, 26, hex('#7a5a30'));
  p.rect(70, base + 14, 28, 3, hex('#9a7a44'));
  p.rect(84, base + 14, 1, 26, hex('#3a2a18'));
  flaque(p, 200, base + 32, 56, '#6a9ae0');
  flaque(p, 560, base + 30, 50, '#6a9ae0');
  // une voiture d'époque garée devant le casino
  voiture(p, 440, base + 70, '#1a2a3a', false);
  VILLE.lueurs = [
    { x: tx, y: 52, couleur: '#34f07a', rayon: 5, clignote: 0.15 },
    { x: cx + 220, y: base - 40, couleur: '#ffd070', rayon: 4.2 },
    { x: cx + 64, y: base - 70, couleur: '#ffc060', rayon: 2.4 },
    { x: cx + 124, y: base - 70, couleur: '#ffc060', rayon: 2.4 },
    { x: cx + 314, y: base - 70, couleur: '#ffc060', rayon: 2.4 },
    { x: cx + 374, y: base - 70, couleur: '#ffc060', rayon: 2.4 },
    { x: 308, y: 100, couleur: '#9ad0ff', rayon: 3 },
    { x: 688, y: 100, couleur: '#ffd88a', rayon: 3 },
  ];
  p.outline(OUT);
  return p;
}

// ---------- 5. Le Strip de Las Vegas et le Mirage Doré (1280 × 256) ----------

export const VEGAS: { lueurs: LueursDecor } = { lueurs: [] };

function tourVegas(p: Pix, x: number, w: number, h: number, base: number, c: string, neon: string): void {
  p.rect(x, base - h, w, h, hex(c));
  p.rect(x, base - h, 3, h, shade(hex(c), 0.2));
  for (let y = base - h + 6; y < base - 10; y += 8)
    for (let wx = x + 5; wx < x + w - 5; wx += 7) if (rnd() < 0.5) p.rect(wx, y, 3, 4, hex(pick(['#ffe08a', '#ffd070', '#9ad0ff', '#ff9ad0']), 190));
  p.rect(x, base - h, w, 2, hex(neon));
  p.rect(x - 1, base - h - 1, w + 2, 1, hex(neon, 120));
}

export function vegas(): Pix {
  seed = 7005;
  const p = new Pix(1280, H);
  ciel(p, 0, 1280, 190, ['#0a0620', '#1a0a3a', '#34104e', '#5a1a5e', '#8a2a6a', '#b84a72'], 60);
  lune(p, 90, 40, 10, '#f8e8d0');
  const base = 184;
  // tours du fond
  let x = 0;
  while (x < 1280) {
    const w = 26 + Math.floor(rnd() * 34);
    tourVegas(p, x, w, 70 + Math.floor(rnd() * 80), 170, pick(['#1a1032', '#22143e', '#2a1a48']), pick(['#ff4aa0', '#4ac8ff', '#ffd75e', '#a84aff']));
    x += w + 2;
  }
  // panneaux géants
  enseigne(p, 130, 54, 'VEGAS', '#ff4a9a', 3, '#1a0a20');
  enseigne(p, 330, 78, 'BUFFET A VOLONTE', '#4ac8ff', 1, '#0a1a28');
  enseigne(p, 520, 50, 'MARIAGE EXPRESS', '#ffd75e', 1, '#241a08');
  enseigne(p, 780, 70, 'SHOW 24H', '#a84aff', 2, '#1a0a2a');
  // palmiers
  for (const px of [30, 215, 470, 700]) palmier(p, px, base + 6, 108);
  // Le Mirage Doré
  const cx = 880;
  const cw = 390;
  mur(p, cx, base - 150, cw, 150, '#8a6a22', 'enduit');
  for (let i = 0; i < cw; i += 3) p.rect(cx + i, base - 150, 1, 150, hex(i % 6 === 0 ? '#a8842a' : '#8a6a22'));
  p.rect(cx - 4, base - 154, cw + 8, 6, hex('#ffd75e'));
  p.rect(cx - 4, base - 154, cw + 8, 2, hex('#fff4b0'));
  // dôme central
  p.ellipse(cx + cw / 2, base - 152, 90, 40, hex('#c8a030'));
  p.ellipse(cx + cw / 2, base - 152, 90, 40, hex('#ffd75e', 0));
  for (let i = 0; i < 14; i++) p.rect(cx + cw / 2 - 90 + i * 13, base - 192 + Math.abs(i - 7) * 3, 5, 38 - Math.abs(i - 7) * 3, hex(i % 2 ? '#e8b838' : '#c8a030'));
  p.rect(cx + cw / 2 - 1, base - 232, 3, 20, hex('#ffd75e'));
  p.ellipse(cx + cw / 2, base - 234, 4, 4, hex('#fff4b0'));
  // le nom
  p.rect(cx + 70, base - 138, cw - 140, 40, hex('#241a08'));
  p.rect(cx + 70, base - 138, cw - 140, 2, hex('#ffd75e'));
  p.rect(cx + 70, base - 100, cw - 140, 2, hex('#ffd75e'));
  texte(p, cx + 96, base - 130, 'LE MIRAGE DORE', hex('#fff0a0'), 4);
  texte(p, cx + 96, base - 108, 'CASINO ★ HOTEL ★ SPECTACLES', hex('#ffd75e'), 1);
  // ampoules du bord
  for (let i = 0; i < cw; i += 8) {
    p.rect(cx + i, base - 152, 3, 3, hex('#fff4c8'));
    p.rect(cx + i - 1, base - 153, 5, 5, hex('#fff4c8', 60));
  }
  // fenêtres des chambres
  for (const fx of [cx + 12, cx + 40, cx + cw - 52, cx + cw - 24]) for (let y = base - 100; y < base - 40; y += 20) fenetre(p, fx, y, 14, 12, rnd() < 0.7, '#ffe08a');
  // entrée : marquise dorée et portes tournantes
  p.rect(cx + 120, base - 76, 150, 76, hex('#1a1008'));
  p.rect(cx + 126, base - 70, 138, 70, hex('#ffd070'));
  for (let i = 0; i < 12; i++) p.rect(cx + 130 + i * 11, base - 66, 1, 62, hex('#fff4c8', 100));
  p.rect(cx + 192, base - 70, 4, 70, hex('#8a6a22'));
  p.rect(cx + 100, base - 90, 190, 14, hex('#c82a4a'));
  p.rect(cx + 100, base - 90, 190, 2, hex('#ffd75e'));
  p.rect(cx + 100, base - 78, 190, 2, hex('#ffd75e'));
  for (let i = 0; i < 24; i++) p.set(cx + 106 + i * 8, base - 84, hex('#fff4c8'));
  // colonnes
  for (const colx of [cx + 96, cx + 284]) {
    p.rect(colx, base - 76, 10, 76, hex('#e8d8a0'));
    p.rect(colx, base - 76, 2, 76, hex('#fff8d8'));
    p.rect(colx - 2, base - 80, 14, 5, hex('#ffd75e'));
  }
  sol(p, 0, 1280, base, '#3e3a50', '#1a1626');
  // tapis rouge et cordons
  p.rect(cx + 140, base, 110, 44, hex('#c82a4a'));
  p.rect(cx + 140, base, 110, 2, hex('#ff6a7a'));
  p.rect(cx + 140, base + 42, 110, 2, hex('#7a1a2a'));
  p.rect(cx + 140, base, 3, 44, hex('#ffd75e'));
  p.rect(cx + 247, base, 3, 44, hex('#ffd75e'));
  for (const sx of [cx + 134, cx + 254]) {
    p.rect(sx, base - 14, 3, 14, hex('#ffd75e'));
    p.ellipse(sx + 1, base - 15, 3, 3, hex('#fff4b0'));
  }
  // la route de nuit : feux
  for (let x2 = 40; x2 < 700; x2 += 130) {
    voiture(p, x2, base + 74, pick(['#8a1a2a', '#1a3a6a', '#1a1a22', '#6a6a7a']), (x2 / 130) % 2 < 1);
  }
  flaque(p, 420, base + 28, 56, '#ff9ad0');
  flaque(p, 760, base + 30, 56, '#9ad0ff');
  lampadaire(p, 360, base + 36, 120, '#ffe0b0');
  lampadaire(p, 820, base + 36, 120, '#ffe0b0');
  VEGAS.lueurs = [
    { x: cx + 200, y: base - 118, couleur: '#ffd75e', rayon: 6, clignote: 0.1 },
    { x: cx + 195, y: base - 36, couleur: '#ffd070', rayon: 5.2 },
    { x: 130, y: 66, couleur: '#ff4a9a', rayon: 4, clignote: 0.35 },
    { x: 330, y: 90, couleur: '#4ac8ff', rayon: 3.6, clignote: 0.25 },
    { x: 520, y: 59, couleur: '#ffd75e', rayon: 4, clignote: 0.4 },
    { x: 780, y: 82, couleur: '#a84aff', rayon: 3.6, clignote: 0.3 },
    { x: cx + 20, y: base - 76, couleur: '#ffd070', rayon: 2.6 },
    { x: cx + cw - 20, y: base - 76, couleur: '#ffd070', rayon: 2.6 },
  ];
  p.outline(OUT);
  return p;
}

// ---------- 6. La limousine (vue de côté, tournée vers la droite, 192 × 56) ----------

export function limousine(): Pix {
  seed = 7006;
  const p = new Pix(192, 56);
  const noir = hex('#14141c');
  p.ellipse(96, 52, 94, 4, hex('#0c0814', 130));
  // carrosserie
  p.rect(4, 22, 184, 24, noir);
  p.rect(30, 8, 120, 16, noir);
  p.rect(150, 14, 28, 10, noir);
  // reflets
  p.rect(4, 22, 184, 2, hex('#4a4a60'));
  p.rect(30, 8, 120, 2, hex('#4a4a60'));
  p.rect(4, 38, 184, 1, hex('#2a2a38'));
  p.rect(4, 44, 184, 2, hex('#08080e'));
  // vitres teintées
  for (const [x, w] of [[36, 26], [66, 26], [96, 26], [126, 20]] as const) {
    p.rect(x, 11, w, 11, hex('#2a3a5a'));
    p.rect(x, 11, w, 2, hex('#6a8ac0', 160));
    p.rect(x + 2, 15, 6, 1, hex('#ffffff', 90));
  }
  p.rect(150, 15, 22, 8, hex('#2a3a5a'));
  // portières
  for (const x of [64, 124]) p.rect(x, 24, 1, 20, hex('#2a2a38'));
  p.rect(136, 28, 6, 2, hex('#c8c8d8'));
  p.rect(70, 28, 6, 2, hex('#c8c8d8'));
  // chrome et feux
  p.rect(186, 30, 4, 8, hex('#c8c8d8'));
  p.rect(4, 24, 3, 6, hex('#e83a3a'));
  p.rect(182, 26, 6, 5, hex('#fff4b8'));
  p.rect(183, 22, 5, 3, hex('#fff4b8', 100));
  p.rect(4, 36, 184, 1, hex('#c8c8d8'));
  // roues
  for (const x of [32, 140]) {
    p.ellipse(x, 46, 9, 9, hex('#0a0a10'));
    p.ellipse(x, 46, 5, 5, hex('#8a8a9c'));
    p.ellipse(x, 46, 2, 2, hex('#2a2a38'));
  }
  // petit fanion doré sur l'aile
  p.rect(170, 6, 1, 8, hex('#c8c8d8'));
  p.rect(171, 6, 6, 4, hex('#ffd75e'));
  p.outline(hex('#08060c'));
  return p;
}

// ---------- 7. Le panorama de la page d'accueil : de la cave à Vegas (2560 × 256) ----------

/** Pose une partie d'une image sur une autre, avec un fondu aux deux bords. */
function fondre(dst: Pix, src: Pix, sx: number, sw: number, dx: number, fondu: number): void {
  for (let i = 0; i < sw; i++) {
    const k = Math.min(1, (i + 1) / fondu, (sw - i) / fondu);
    for (let y = 0; y < H; y++) {
      const c = src.get(sx + i, y);
      if (c[3] === 0) continue;
      dst.set(dx + i, y, [c[0], c[1], c[2], Math.round(c[3] * k)]);
    }
  }
}

export function accueil(): { image: Pix; lueurs: LueursDecor } {
  const a = rue();
  const lueursA = RUE.lueurs.map((l) => ({ ...l }));
  const b = ville();
  const lueursB = VILLE.lueurs.map((l) => ({ ...l }));
  const c = vegas();
  const lueursC = VEGAS.lueurs.map((l) => ({ ...l }));
  const p = new Pix(2560, H);
  ciel(p, 0, 2560, H, ['#07061a', '#0c0a24', '#141034', '#1f163e', '#2e1c48'], 0);
  // 3 morceaux : la rue (gauche), la ville (milieu), Vegas (droite), fondus l'un dans l'autre
  fondre(p, a, 0, 1000, 0, 1);
  fondre(p, b, 280, 900, 860, 160);
  fondre(p, c, 400, 880, 1680, 220);
  const lueurs: LueursDecor = [
    ...lueursA.filter((l) => l.x < 1000),
    ...lueursB.filter((l) => l.x >= 280 && l.x < 1180).map((l) => ({ ...l, x: l.x - 280 + 860 })),
    ...lueursC.filter((l) => l.x >= 400).map((l) => ({ ...l, x: l.x - 400 + 1680 })),
  ];
  return { image: p, lueurs };
}

export function lueursDe(id: 'rue' | 'bar-facade' | 'village' | 'ville' | 'vegas'): LueursDecor {
  return { rue: RUE.lueurs, 'bar-facade': BAR_FACADE.lueurs, village: VILLAGE.lueurs, ville: VILLE.lueurs, vegas: VEGAS.lueurs }[id];
}
