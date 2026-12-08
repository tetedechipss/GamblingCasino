// Décor et équipements des lieux 3 à 6 (images provisoires, générées par npm run art).
import { Pix, hex, shade, type RGBA } from './pixels.ts';

let seed = 4321;
function rnd(): number {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 2 ** 32;
}
const OUT = hex('#140c18');

function groundShadow(p: Pix, cx: number, cy: number, rx: number, ry = 3): void {
  p.ellipse(cx, cy, rx, ry, [0, 0, 0, 80]);
}

// ---------- Outils communs ----------

/** Machine à sous aux couleurs d'un thème : 4 images (face, côté, dos, autre côté). */
export interface SlotTheme {
  body: string;
  gold: string;
  /** Couleurs des trois symboles (purement décoratifs : rien n'est tiré). */
  symboles: [string, string, string];
  /** Petit dessin sur le fronton. */
  fronton?: (p: Pix, x: number, y: number) => void;
  /** Largeur en cases de 16 px (2 = machine double). */
  largeur?: 1 | 2;
}

export function slotSet(t: SlotTheme): [Pix, Pix, Pix, Pix] {
  const W = (t.largeur ?? 1) * 32;
  const body = hex(t.body);
  const gold = hex(t.gold);
  const front = new Pix(W, 48);
  groundShadow(front, W / 2, 44, W / 2 - 3, 3.5);
  front.rect(5, 8, W - 10, 36, body);
  front.rect(5, 8, 3, 36, shade(body, -0.2));
  front.rect(W - 8, 8, 3, 36, shade(body, 0.15));
  front.rect(6, 2, W - 12, 7, gold);
  front.rect(8, 3, W - 16, 5, shade(gold, 0.55));
  if (t.fronton) t.fronton(front, W / 2, 5);
  const screens = t.largeur === 2 ? [8, 34] : [8];
  for (const sx of screens) {
    front.rect(sx, 12, 16, 11, hex('#1a1424'));
    t.symboles.forEach((c, i) => {
      front.rect(sx + 1 + i * 5, 13, 4, 9, hex('#f4f0e6'));
      front.rect(sx + 2 + i * 5, 16, 2, 3, hex(c));
    });
    front.rect(sx, 26, 16, 4, shade(body, -0.25));
    front.rect(sx + 2, 27, 3, 2, hex('#ffd84a'));
    front.rect(sx + 7, 27, 3, 2, hex('#4ad8ff'));
    front.rect(sx + 1, 35, 14, 5, hex('#3a3a44'));
    front.rect(sx + 2, 36, 12, 2, gold);
  }
  front.rect(W - 5, 16, 2, 12, hex('#9aa0a8'));
  front.ellipse(W - 4, 14, 2.5, 2.5, hex('#e83a3a'));
  front.outline(OUT);

  const side = new Pix(32, 48);
  groundShadow(side, 16, 44, 11, 3.5);
  side.rect(9, 8, 14, 36, shade(body, -0.1));
  side.rect(9, 8, 14, 2, shade(body, 0.2));
  side.rect(10, 2, 12, 7, gold);
  side.rect(9, 12, 3, 12, hex('#1a1424'));
  side.rect(9, 34, 3, 6, hex('#3a3a44'));
  side.rect(20, 16, 2, 12, hex('#9aa0a8'));
  side.ellipse(21, 14, 2.5, 2.5, hex('#e83a3a'));
  for (let y = 14; y < 40; y += 4) side.rect(14, y, 6, 1, shade(body, -0.3));
  side.outline(OUT);

  const back = new Pix(W, 48);
  groundShadow(back, W / 2, 44, W / 2 - 3, 3.5);
  back.rect(5, 8, W - 10, 36, shade(body, -0.15));
  back.rect(6, 2, W - 12, 7, shade(gold, -0.2));
  for (let y = 14; y < 38; y += 3) back.rect(9, y, W - 18, 1, shade(body, -0.4));
  back.rect(W / 2 - 2, 40, 4, 3, hex('#222222'));
  back.outline(OUT);

  const other = new Pix(32, 48);
  other.blit(side, 0, 0, true);
  return [front, side, back, other];
}

/** Table vue de dessus : rebord, tapis, et un dessin propre au jeu. Taille en pixels (cases T × 16). */
function tableBase(w: number, h: number, rail: RGBA, felt: RGBA, rond = false): Pix {
  const p = new Pix(w, h);
  if (rond) {
    p.ellipse(w / 2, h / 2 + 4, w / 2 - 1, h / 2 - 3, [0, 0, 0, 70]);
    p.ellipse(w / 2, h / 2 + 2, w / 2 - 1, h / 2 - 3, shade(rail, -0.3));
    p.ellipse(w / 2, h / 2, w / 2 - 1, h / 2 - 3, rail);
    p.ellipse(w / 2, h / 2 - 1, w / 2 - 2, h / 2 - 4, shade(rail, 0.15));
    p.ellipse(w / 2, h / 2, w / 2 - 7, h / 2 - 9, felt);
  } else {
    p.ellipse(w / 2, h - 8, w / 2 - 2, 7, [0, 0, 0, 70]);
    p.rect(2, 8, w - 4, h - 14, shade(rail, -0.3));
    p.rect(2, 4, w - 4, h - 14, rail);
    p.rect(2, 4, w - 4, 2, shade(rail, 0.2));
    p.rect(7, 9, w - 14, h - 24, felt);
  }
  return p;
}

/** Petit sol en lames de bois (parquet), couleurs au choix. */
function planks(variant: number, woods: string[], seedBase: number): Pix {
  seed = seedBase + variant * 17;
  const p = new Pix(32, 32);
  for (let row = 0; row < 4; row++) {
    const c = hex(woods[(row + variant) % woods.length]!);
    p.rect(0, row * 8, 32, 8, c);
    p.rect(0, row * 8, 32, 1, shade(c, 0.12));
    p.rect(0, row * 8 + 7, 32, 1, shade(c, -0.25));
    p.rect((row * 11 + 7) % 32, row * 8 + 1, 1, 6, shade(c, -0.18));
    for (let i = 0; i < 3; i++) p.rect(Math.floor(rnd() * 26), row * 8 + 2 + Math.floor(rnd() * 4), 4 + Math.floor(rnd() * 4), 1, shade(c, -0.07));
  }
  return p;
}

// ---------- Lieu 3 : salle des fêtes d'une petite ville ----------

/** Parquet clair de salle polyvalente ; variantes : confettis, trace de chaussure. */
export function gymFloor(variant: number): Pix {
  const p = planks(variant, ['#b8864a', '#c08e52', '#b0804a'], 801);
  if (variant === 1) for (const [x, y, c] of [[5, 6, '#e84a6a'], [20, 11, '#4ac8e8'], [12, 25, '#f0d040'], [26, 22, '#7ae84a']] as const) p.rect(x, y, 2, 1, hex(c));
  if (variant === 2) {
    p.rect(14, 17, 6, 2, hex('#6a4a2e', 140));
    p.rect(15, 15, 4, 2, hex('#6a4a2e', 120));
  }
  return p;
}

/** Mur vert pâle de salle des fêtes, carrelage en bas, guirlande de fanions en haut. */
export function gymWall(): Pix {
  const p = new Pix(32, 32);
  const paint = hex('#c8d8b0');
  p.rect(0, 0, 32, 32, paint);
  p.rect(0, 0, 32, 2, shade(paint, -0.15));
  const tile = hex('#5a9a7a');
  p.rect(0, 18, 32, 14, tile);
  for (let x = 0; x < 32; x += 8) p.rect(x, 18, 1, 14, shade(tile, -0.2));
  for (let y = 18; y < 32; y += 7) p.rect(0, y, 32, 1, shade(tile, -0.2));
  p.rect(0, 17, 32, 1, shade(paint, -0.3));
  // guirlande de fanions
  p.line(0, 4, 31, 4, hex('#4a3a30'));
  const flags = ['#e84a4a', '#f0d040', '#4a8ae8', '#e84ab8'];
  for (let i = 0; i < 4; i++) {
    const c = hex(flags[i]!);
    const x = 1 + i * 8;
    for (let k = 0; k < 4; k++) p.rect(x + k, 5 + k, 6 - 2 * k, 1, c);
  }
  return p;
}

/** Néon de salle des fêtes (tube blanc qui pend). */
export function neonTube(): Pix {
  const p = new Pix(18, 10);
  p.rect(4, 0, 1, 4, hex('#444444'));
  p.rect(13, 0, 1, 4, hex('#444444'));
  p.rect(1, 4, 16, 4, hex('#8a9098'));
  p.rect(2, 5, 14, 2, hex('#f4fff8'));
  p.rect(2, 5, 14, 1, hex('#ffffff'));
  return p;
}

/** Roue de la kermesse : un comptoir de forain, une grande roue de couleurs et des peluches à gagner. 10×4 cases. */
export function roueKermesse(): Pix {
  const p = tableBase(160, 64, hex('#c8a060'), hex('#e8e0c8'));
  // auvent rayé rouge et blanc au fond
  for (let x = 4; x < 156; x += 8) p.rect(x, 4, 4, 5, hex('#d83a3a'));
  // grande roue (vue un peu de face)
  const cx = 44;
  const cy = 30;
  p.ellipse(cx, cy + 1, 23, 20, hex('#5a3a22'));
  const seg = ['#e84a4a', '#f0d040', '#4ab0e8', '#7ae84a', '#e87ad8', '#f09a3a'];
  for (let r = 4; r < 20; r++)
    for (let a = 0; a < Math.PI * 2; a += 0.04) {
      const k = Math.floor(((a / (Math.PI * 2)) * 12) % 12);
      p.set(cx + Math.cos(a) * r * 1.1, cy + Math.sin(a) * r * 0.92, hex(seg[k % seg.length]!));
    }
  p.ellipse(cx, cy, 4, 3.5, hex('#c9a04a'));
  p.ellipse(cx, cy - 1, 1.5, 1.5, hex('#fff2b0'));
  for (let a = 0; a < Math.PI * 2; a += Math.PI / 6) p.set(cx + Math.cos(a) * 21.5, cy + Math.sin(a) * 18, hex('#fff2b0')); // ampoules
  // la flèche en haut
  p.rect(cx - 1, 8, 3, 4, hex('#1a1a1a'));
  // tableau des lots : peluches alignées
  const peluches = ['#e89aa8', '#8ac8f0', '#f0d080', '#a8e08a', '#c89af0'];
  for (let i = 0; i < 5; i++) {
    const x = 80 + i * 14;
    const c = hex(peluches[i]!);
    p.ellipse(x + 5, 22, 5, 4, c);
    p.ellipse(x + 5, 16, 4, 3.5, c);
    p.set(x + 3, 15, hex('#1a1a1a'));
    p.set(x + 6, 15, hex('#1a1a1a'));
    p.ellipse(x + 2, 13, 1.5, 1.5, c);
    p.ellipse(x + 8, 13, 1.5, 1.5, c);
  }
  // cases de mise numérotées (décoratives)
  for (let i = 0; i < 6; i++) {
    p.rect(80 + i * 11, 34, 9, 8, hex(seg[i]!));
    p.rect(80 + i * 11, 34, 9, 1, shade(hex(seg[i]!), 0.3));
  }
  p.outline(OUT);
  return p;
}

const fruitsTerroir: SlotTheme = {
  body: '#4a8a3a',
  gold: '#e8c84a',
  symboles: ['#d83a3a', '#7a3ab0', '#f0d060'],
  fronton: (p, x, y) => {
    // une vache (tête) sur le fronton
    p.rect(x - 3, y - 1, 6, 3, hex('#f4f0e6'));
    p.set(x - 2, y, hex('#1a1a1a'));
    p.set(x + 1, y, hex('#1a1a1a'));
    p.rect(x - 2, y + 2, 4, 1, hex('#e8a0a8'));
    p.set(x - 4, y - 1, hex('#f4f0e6'));
    p.set(x + 3, y - 1, hex('#f4f0e6'));
  },
};
export const machineTerroir = (): [Pix, Pix, Pix, Pix] => slotSet(fruitsTerroir);

/** Stand de barbe à papa (décoration). */
export function barbeAPapa(): Pix {
  const p = new Pix(32, 48);
  groundShadow(p, 16, 44, 12);
  // chariot
  p.rect(5, 28, 22, 14, hex('#e8e0d0'));
  p.rect(5, 28, 22, 2, hex('#ffffff'));
  for (let x = 6; x < 27; x += 4) p.rect(x, 32, 2, 9, hex('#e86a8a'));
  p.ellipse(9, 43, 2.5, 2.5, hex('#3a3a44'));
  p.ellipse(23, 43, 2.5, 2.5, hex('#3a3a44'));
  // cuve et nuage rose
  p.ellipse(16, 25, 9, 4, hex('#c8ccd4'));
  p.ellipse(16, 17, 9, 7, hex('#f8a8d0'));
  p.ellipse(12, 14, 5, 4, hex('#ffc8e4'));
  p.ellipse(20, 12, 4, 3, hex('#ffd8ec'));
  // une barbe à papa sur un bâton
  p.rect(26, 8, 1, 14, hex('#f4f0e6'));
  p.ellipse(26.5, 7, 3.5, 3.5, hex('#a8d8f8'));
  p.outline(OUT);
  return p;
}
