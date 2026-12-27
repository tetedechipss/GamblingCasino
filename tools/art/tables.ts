// Tables des lieux 3 à 5, vues de dessus (images provisoires). Un même dessin, trois « thèmes » : le casino devient
// plus luxueux à chaque lieu. Les cartes sont toujours dessinées face cachée : rien n'est tiré ni affiché.
import { Pix, hex, shade, type RGBA } from './pixels.ts';

export const OUT = hex('#140c18');
export const CHIPS = ['#c4373b', '#2f62c4', '#e8e0d0', '#1a1a1a', '#3aa84a'];

export interface Theme {
  /** Épaisseur du rebord en pixels. */
  rebord: number;
  bois: RGBA;
  /** Rebord rembourré par-dessus le bois (cuir). */
  cuir?: RGBA;
  tapis: RGBA;
  trait: RGBA;
  pieds: RGBA;
  /** Clous de laiton sur le rebord. */
  clous?: boolean;
  /** Petites ampoules tout autour. */
  ampoules?: boolean;
  /** Embleme au milieu du tapis. */
  embleme?: 'trefle' | 'etoile';
}

/** Salle des fêtes : bois clair verni, tapis bleu roi, pieds en métal. Propre, sans plus. */
export const FETES: Theme = { rebord: 5, bois: hex('#c89458'), tapis: hex('#2456a8'), trait: hex('#e8eef8'), pieds: hex('#9aa4b0') };
/** Le Trèfle Noir : acajou, cuir noir clouté de laiton, tapis émeraude, liserés dorés. */
export const TREFLE: Theme = {
  rebord: 7,
  bois: hex('#6a2416'),
  cuir: hex('#221a1e'),
  tapis: hex('#0f6a42'),
  trait: hex('#e0b448'),
  pieds: hex('#4a180e'),
  clous: true,
  embleme: 'trefle',
};
/** Las Vegas : gros rebord doré plein d'ampoules, tapis cramoisi, étoile. */
export const VEGAS: Theme = {
  rebord: 8,
  bois: hex('#e8b43a'),
  tapis: hex('#a8142a'),
  trait: hex('#fffaf0'),
  pieds: hex('#a8761e'),
  ampoules: true,
  embleme: 'etoile',
};

type Inside = (x: number, y: number) => boolean;

/** Forme d'une table : rectangle aux coins arrondis, demi-lune (blackjack) ou ovale. */
type Forme = 'rect' | 'demi' | 'ovale';

function shape(forme: Forme, w: number, h: number, marge: number): Inside {
  const x0 = 1 + marge;
  const x1 = w - 1 - marge;
  const y0 = 1 + marge;
  const y1 = h - 7 - marge; // le bas de l'image montre la tranche du plateau
  return (px, py) => {
    const x = px + 0.5;
    const y = py + 0.5;
    if (x < x0 || x > x1 || y < y0 || y > y1) return false;
    if (forme === 'rect') {
      const r = Math.max(2, 12 - marge);
      const dx = Math.max(x0 + r - x, 0, x - (x1 - r));
      const dy = Math.max(y0 + r - y, 0, y - (y1 - r));
      return dx * dx + dy * dy <= r * r;
    }
    const cx = (x0 + x1) / 2;
    const rx = (x1 - x0) / 2;
    if (forme === 'ovale') {
      const cy = (y0 + y1) / 2;
      const ry = (y1 - y0) / 2;
      // ovale « en stade » : côtés droits au milieu, demi-cercles aux bouts
      const r = Math.min(ry * 1.5, rx);
      const dx = Math.max(Math.abs(x - cx) - (rx - r), 0);
      return (dx / r) ** 2 + ((y - cy) / ry) ** 2 <= 1;
    }
    const mid = y0 + (y1 - y0) * 0.28;
    if (y <= mid) return true;
    return ((x - cx) / rx) ** 2 + ((y - mid) / (y1 - mid)) ** 2 <= 1;
  };
}

function paint(p: Pix, inside: Inside, c: RGBA, dy = 0): void {
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) if (inside(x, y - dy)) p.set(x, y, c);
}

/** Pixels du bord d'une forme (liseré d'un pixel). */
function edge(p: Pix, inside: Inside, c: RGBA): void {
  for (let y = 0; y < p.h; y++)
    for (let x = 0; x < p.w; x++)
      if (inside(x, y) && (!inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1))) p.set(x, y, c);
}

/** Points régulièrement espacés au milieu du rebord. */
function dots(p: Pix, inside: Inside, every: number, draw: (x: number, y: number, i: number) => void): void {
  const pts: [number, number][] = [];
  for (let y = 0; y < p.h; y++)
    for (let x = 0; x < p.w; x++)
      if (inside(x, y) && (!inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1))) pts.push([x, y]);
  const cx = p.w / 2;
  const cy = (p.h - 6) / 2;
  pts.sort((a, b) => Math.atan2(a[1] - cy, a[0] - cx) - Math.atan2(b[1] - cy, b[0] - cx));
  let last: [number, number] | null = null;
  let i = 0;
  for (const [x, y] of pts)
    if (!last || Math.hypot(x - last[0], y - last[1]) >= every) {
      draw(x, y, i++);
      last = [x, y];
    }
}

/** Le meuble : pieds, tranche, rebord et tapis. Renvoie la toile et la forme du tapis. */
function base(t: Theme, forme: Forme, w: number, h: number): Pix {
  const p = new Pix(w, h);
  // pieds
  for (const x of [8, w - 14]) {
    p.rect(x, h - 14, 6, 12, shade(t.pieds, -0.15));
    p.rect(x, h - 14, 2, 12, shade(t.pieds, 0.25));
    p.rect(x - 1, h - 3, 8, 2, shade(t.pieds, -0.3));
  }
  // tranche du plateau
  paint(p, shape(forme, w, h, 0), shade(t.bois, -0.4), 5);
  if (t.ampoules) {
    // franges de lumière sous le plateau
    for (let x = 14; x < w - 12; x += 7) {
      let y = h - 1;
      while (y > 0 && !p.get(x, y)[3]) y--;
      p.set(x, y - 2, hex('#fff2b0'));
    }
  }
  const outer = shape(forme, w, h, 0);
  paint(p, outer, t.bois);
  edge(p, outer, shade(t.bois, 0.35));
  if (t.cuir) {
    const pad = shape(forme, w, h, 1);
    paint(p, pad, t.cuir);
    edge(p, shape(forme, w, h, 2), shade(t.cuir, 0.28));
  }
  const feltOuter = shape(forme, w, h, t.rebord);
  paint(p, feltOuter, shade(t.tapis, -0.3));
  const felt = shape(forme, w, h, t.rebord + 1);
  paint(p, felt, t.tapis);
  // lumière au centre du tapis
  p.ellipse(w / 2, h / 2 - 4, w * 0.27, h * 0.2, [255, 255, 255, 14]);
  if (t.cuir) edge(p, shape(forme, w, h, t.rebord - 1), t.trait);
  return p;
}

/** Détails posés sur le rebord après les marquages (clous, ampoules). */
function finish(p: Pix, t: Theme, forme: Forme): Pix {
  if (t.clous)
    dots(p, shape(forme, p.w, p.h, 3), 9, (x, y) => {
      p.set(x, y, hex('#f4d070'));
      p.set(x + 1, y + 1, hex('#6a4a14'));
    });
  if (t.ampoules)
    dots(p, shape(forme, p.w, p.h, 3), 8, (x, y, i) => {
      p.rect(x - 1, y - 1, 3, 3, hex('#7a4a10'));
      p.rect(x, y, 2, 2, i % 2 ? hex('#ffffff') : hex('#ffd0f0'));
    });
  p.outline(OUT);
  return p;
}

// ---------- Petits objets posés sur le tapis ----------

export function cardBack(p: Pix, x: number, y: number, dos = '#a82a3a'): void {
  p.rect(x, y, 6, 9, hex('#f4f0e6'));
  p.rect(x + 1, y + 1, 4, 7, hex(dos));
  p.set(x + 2, y + 4, hex('#f0d68a'));
  p.set(x + 3, y + 4, hex('#f0d68a'));
}

export function chips(p: Pix, x: number, y: number, n: number, k: number): void {
  for (let i = 0; i < n; i++) {
    const c = hex(CHIPS[(k + (i >> 1)) % CHIPS.length]!);
    p.rect(x, y - i * 2, 5, 2, c);
    p.set(x + 1, y - i * 2, shade(c, 0.5));
    p.set(x + 3, y - i * 2, shade(c, 0.5));
  }
}

/** Chiffres et lettres de 3×5 pixels. */
const FONT: Record<string, string> = {
  '0': '111101101101111',
  '1': '010110010010111',
  '2': '110001010100111',
  '3': '110001010001110',
  '4': '101101111001001',
  '5': '111100110001110',
  '6': '011100110101010',
  '7': '111001010010010',
  '8': '010101010101010',
  '9': '010101011001110',
  B: '110101110101110',
  D: '110101101101110',
  J: '001001001101010',
};

export function word(p: Pix, x: number, y: number, text: string, c: RGBA): void {
  [...text].forEach((ch, i) => {
    const g = FONT[ch];
    if (g) for (let k = 0; k < 15; k++) if (g[k] === '1') p.set(x + i * 4 + (k % 3), y + Math.floor(k / 3), c);
  });
}

function frame(p: Pix, x: number, y: number, w: number, h: number, c: RGBA): void {
  p.rect(x, y, w, 1, c);
  p.rect(x, y + h - 1, w, 1, c);
  p.rect(x, y, 1, h, c);
  p.rect(x + w - 1, y, 1, h, c);
}

function emblem(p: Pix, t: Theme, cx: number, cy: number): void {
  const c = t.trait;
  if (t.embleme === 'trefle') {
    for (const [dx, dy] of [[0, -3], [-3, 1], [3, 1]] as const) p.ellipse(cx + dx, cy + dy, 2.6, 2.6, c);
    p.rect(cx - 1, cy, 2, 6, c);
    p.rect(cx - 3, cy + 5, 6, 1, c);
  }
  if (t.embleme === 'etoile') {
    const rows = [1, 1, 3, 9, 7, 5, 5, 7];
    rows.forEach((n, i) => {
      if (i === 7) {
        p.rect(cx - 4, cy - 4 + i, 3, 1, c);
        p.rect(cx + 2, cy - 4 + i, 3, 1, c);
      } else p.rect(cx - Math.floor(n / 2), cy - 4 + i, n, 1, c);
    });
  }
}

/** Plateau à jetons devant le croupier. */
function tray(p: Pix, t: Theme, cx: number, y: number): void {
  p.rect(cx - 14, y, 28, 8, shade(t.bois, -0.45));
  frame(p, cx - 14, y, 28, 8, t.trait);
  CHIPS.forEach((c, i) => {
    p.rect(cx - 12 + i * 5, y + 1, 4, 6, hex(c));
    p.rect(cx - 12 + i * 5, y + 3, 4, 1, hex('#ffffff', 90));
  });
}

// ---------- Les jeux ----------

/** Blackjack : demi-lune, grand « 21 », trois emplacements de mise, sabot. 96×64. */
export function blackjack(t: Theme): Pix {
  const p = base(t, 'demi', 96, 64);
  tray(p, t, 48, t.rebord + 2);
  // sabot à cartes
  p.rect(70, t.rebord + 2, 12, 9, shade(t.bois, -0.35));
  p.rect(72, t.rebord + 3, 8, 3, hex('#f4f0e6'));
  p.rect(72, t.rebord + 7, 8, 2, hex('#a82a3a'));
  // grand arc et « 21 » au milieu
  for (let a = 0.22; a < Math.PI - 0.22; a += 0.012) p.set(48 + Math.cos(a) * 32, 22 + Math.sin(a) * 15, t.trait);
  word(p, 44, 24, '21', t.trait);
  for (const [x, y] of [[24, 33], [48, 42], [72, 33]] as const) {
    cardBack(p, x - 6, y - 5);
    cardBack(p, x - 2, y - 4);
    for (let a = 0; a < 6.3; a += 0.2) p.set(x + 8 + Math.cos(a) * 3.5, y + 2 + Math.sin(a) * 3, t.trait);
    chips(p, x + 6, y + 3, 2 + (x % 3), x % 5);
  }
  return finish(p, t, 'demi');
}

/** Roulette : la grande roue à gauche, la grille rouge et noire à droite, le zéro vert. 128×64. */
export function roulette(t: Theme): Pix {
  const p = base(t, 'rect', 128, 64);
  const cx = 30;
  const cy = 28;
  p.ellipse(cx, cy + 2, 21, 20, [0, 0, 0, 90]);
  p.ellipse(cx, cy, 21, 20, shade(t.bois, -0.15));
  p.ellipse(cx, cy, 19.5, 18.5, t.ampoules || t.clous ? hex('#e0b448') : hex('#b8bcc4'));
  for (let y = cy - 18; y <= cy + 18; y++)
    for (let x = cx - 18; x <= cx + 18; x++) {
      const dx = x + 0.5 - cx;
      const dy = (y + 0.5 - cy) * 1.05;
      const r = Math.hypot(dx, dy);
      if (r > 17 || r < 10) continue;
      const k = Math.floor(((Math.atan2(dy, dx) + Math.PI) / (Math.PI * 2)) * 24) % 24;
      p.set(x, y, hex(k === 6 ? '#1e9a46' : k % 2 ? '#c02a30' : '#18141a'));
    }
  p.ellipse(cx, cy, 10, 9.5, shade(t.bois, 0.05));
  p.line(cx - 8, cy, cx + 8, cy, shade(t.bois, 0.45));
  p.line(cx, cy - 8, cx, cy + 8, shade(t.bois, 0.45));
  p.ellipse(cx, cy, 3.5, 3.5, hex('#e0b448'));
  p.ellipse(cx, cy - 1, 1.5, 1.5, hex('#fff6c8'));
  p.ellipse(cx + 12, cy - 6, 1.6, 1.6, hex('#ffffff')); // la bille
  // grille des numéros
  const gx = 58;
  const gy = 15;
  p.rect(gx - 7, gy, 7, 27, hex('#1e9a46'));
  word(p, gx - 5, gy + 11, '0', hex('#ffffff'));
  for (let col = 0; col < 9; col++)
    for (let row = 0; row < 3; row++) {
      p.rect(gx + col * 6, gy + row * 9, 6, 9, hex((col + row) % 2 ? '#c02a30' : '#18141a'));
      frame(p, gx + col * 6, gy + row * 9, 6, 9, t.trait);
    }
  frame(p, gx - 7, gy, 8, 27, t.trait);
  for (let i = 0; i < 3; i++) frame(p, gx + i * 18, gy + 26, 19, 8, t.trait);
  chips(p, gx + 7, gy + 7, 3, 1);
  chips(p, gx + 38, gy + 18, 2, 4);
  chips(p, gx + 26, gy + 31, 2, 2);
  return finish(p, t, 'rect');
}

/** Poker : ovale, ligne de mise, cinq cartes face cachée, enseignes, tas de jetons, bouton « D ». 128×80. */
export function poker(t: Theme): Pix {
  const p = base(t, 'ovale', 128, 80);
  for (let a = 0; a < Math.PI * 2; a += 0.01) p.set(64 + Math.cos(a) * 43, 37 + Math.sin(a) * 19, t.trait);
  tray(p, t, 64, t.rebord + 2);
  for (let i = 0; i < 5; i++) cardBack(p, 46 + i * 8, 30);
  // pot au milieu
  chips(p, 54, 50, 3, 0);
  chips(p, 61, 51, 4, 1);
  chips(p, 68, 50, 2, 4);
  for (const [x, y] of [[22, 34], [34, 54], [60, 60], [86, 54], [98, 34]] as const) {
    cardBack(p, x, y - 7);
    cardBack(p, x + 4, y - 6);
    chips(p, x + 11, y, 2 + (x % 3), x % 5);
  }
  p.ellipse(90, 22, 5, 5, hex('#f8f4ec'));
  word(p, 89, 20, 'D', hex('#1a1420'));
  if (t.embleme) {
    emblem(p, t, 34, 24);
  }
  return finish(p, t, 'ovale');
}

/** Craps : table en baignoire à rebord haut, cases numérotées, ligne « pass » et gros dés rouges. 160×80. */
export function craps(t: Theme): Pix {
  const p = base(t, 'rect', 160, 80);
  const m = t.rebord;
  // paroi intérieure à picots de la baignoire
  p.rect(m + 2, m + 2, 160 - 2 * m - 4, 5, shade(t.tapis, -0.45));
  for (let x = m + 4; x < 160 - m - 4; x += 4) p.set(x, m + 4, shade(t.tapis, 0.35));
  // cases 4 5 6 8 9 10
  ['4', '5', '6', '8', '9', '10'].forEach((n, i) => {
    const x = 28 + i * 18;
    frame(p, x, 20, 17, 13, t.trait);
    word(p, x + (n.length > 1 ? 5 : 7), 24, n, hex('#ffffff'));
  });
  // ligne « pass » en U
  for (const d of [0, 5]) {
    p.rect(18 + d, 20, 1, 40 - d, t.trait);
    p.rect(141 - d, 20, 1, 40 - d, t.trait);
    p.rect(18 + d, 59 - d, 124 - 2 * d, 1, t.trait);
  }
  p.rect(30, 37, 100, 11, shade(t.tapis, 0.12));
  frame(p, 30, 37, 100, 11, t.trait);
  // deux gros dés
  for (const [x, y, five] of [[66, 36, true], [82, 39, false]] as const) {
    p.rect(x + 1, y + 2, 11, 11, [0, 0, 0, 90]);
    p.rect(x, y, 11, 11, hex('#d8242e'));
    p.rect(x, y, 11, 2, hex('#ff6a6a'));
    const pips: [number, number][] = five ? [[2, 3], [7, 3], [5, 5], [2, 8], [7, 8]] : [[2, 3], [5, 5], [7, 8]];
    for (const [dx, dy] of pips) p.rect(x + dx, y + dy, 2, 2, hex('#ffffff'));
  }
  // bâton du croupier
  p.line(34, 55, 66, 50, hex('#e8c880'));
  p.rect(32, 54, 4, 3, hex('#e8c880'));
  chips(p, 40, 44, 3, 1);
  chips(p, 112, 45, 4, 4);
  chips(p, 124, 56, 2, 0);
  if (t.embleme) {
    emblem(p, t, 14, 40);
    emblem(p, t, 146, 40);
  }
  return finish(p, t, 'rect');
}

/** Baccara : très grand ovale, six places numérotées, cases « J » (joueur) et « B » (banque). 160×64. */
export function baccara(t: Theme): Pix {
  const p = base(t, 'ovale', 160, 64);
  tray(p, t, 80, t.rebord + 2);
  for (const [x, label] of [[44, 'J'], [92, 'B']] as const) {
    frame(p, x, 21, 24, 15, t.trait);
    frame(p, x + 2, 23, 20, 11, t.trait);
    word(p, x + 11, 26, label, hex('#ffffff'));
    cardBack(p, x + 3, 24);
    cardBack(p, x + 16, 24);
  }
  emblem(p, t, 80, 29);
  [[18, 30], [34, 43], [64, 46], [94, 46], [124, 43], [140, 30]].forEach(([x, y], i) => {
    for (let a = 0; a < 6.3; a += 0.15) p.set(x! + Math.cos(a) * 6, y! + Math.sin(a) * 4.5, t.trait);
    word(p, x! - 1, y! - 2, String(i + 1), hex('#ffffff'));
    chips(p, x! + (i < 3 ? 5 : -9), y! - 1, 2 + (i % 3), i % 5);
  });
  return finish(p, t, 'ovale');
}

// ---------- Chaises ----------

/** Chaise pliante en métal, assise bleue : salle des fêtes. */
export function chaiseFetes(): Pix {
  const p = new Pix(32, 32);
  const metal = hex('#aab2be');
  p.line(11, 20, 8, 29, metal);
  p.line(21, 20, 24, 29, metal);
  p.line(9, 22, 22, 29, shade(metal, -0.35));
  p.line(23, 22, 10, 29, shade(metal, -0.35));
  p.ellipse(16, 20, 9, 3.5, shade(hex('#2456a8'), -0.35));
  p.ellipse(16, 19, 9, 3.2, hex('#2f6ac4'));
  p.ellipse(14, 18, 4, 1.2, hex('#6a9ae8'));
  p.outline(OUT);
  return p;
}

/** Fauteuil rond en acajou et cuir bordeaux clouté. */
export function fauteuilTrefle(): Pix {
  const p = new Pix(32, 32);
  const wood = hex('#5a1e12');
  for (const x of [8, 22]) {
    p.rect(x, 21, 3, 8, wood);
    p.rect(x, 21, 1, 8, shade(wood, 0.3));
  }
  p.ellipse(16, 22, 11, 4.5, wood);
  p.ellipse(16, 20, 11, 4.5, hex('#5a0e1c'));
  p.ellipse(16, 19, 10, 4, hex('#8a1c2e'));
  p.ellipse(14, 18, 4, 1.5, hex('#b83a4e'));
  for (const x of [7, 11, 16, 21, 25]) p.set(x, x === 7 || x === 25 ? 21 : 23, hex('#f4d070'));
  p.outline(OUT);
  return p;
}

/** Fauteuil doré à pied unique, velours violet : Las Vegas. */
export function fauteuilVegas(): Pix {
  const p = new Pix(32, 32);
  const gold = hex('#e8b43a');
  p.ellipse(16, 28, 8, 2.5, shade(gold, -0.3));
  p.ellipse(16, 27, 7, 2, gold);
  p.rect(14, 21, 5, 6, gold);
  p.rect(14, 21, 1, 6, shade(gold, 0.55));
  p.ellipse(16, 22, 12, 4.5, shade(gold, -0.2));
  p.ellipse(16, 20, 12, 4.5, gold);
  p.ellipse(16, 19, 9.5, 3.4, hex('#b01a2e'));
  p.ellipse(14, 18, 4, 1.4, hex('#e8505a'));
  for (const x of [5, 10, 22, 27]) p.set(x, 21, hex('#ffffff'));
  p.outline(OUT);
  return p;
}
