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

// ---------- Lieu 4 : premier casino d'une ville mafieuse ----------

/** Moquette de velours bordeaux à losanges dorés ; variantes : trace de cigare, pièce perdue. */
export function velvetFloor(variant: number): Pix {
  seed = 1201 + variant * 13;
  const p = new Pix(32, 32);
  const base = hex('#6a1a26');
  p.rect(0, 0, 32, 32, base);
  for (let i = 0; i < 40; i++) p.set(Math.floor(rnd() * 32), Math.floor(rnd() * 32), shade(base, rnd() < 0.5 ? -0.12 : 0.08));
  const gold = hex('#b08a3a');
  // losange doré centré, coins en quarts de losange : le motif se raccorde d'une case à l'autre
  for (let k = 0; k < 8; k++) {
    p.set(16 - k, 8 + k, gold);
    p.set(16 + k, 8 + k, gold);
    p.set(16 - k, 24 - k, gold);
    p.set(16 + k, 24 - k, gold);
  }
  p.rect(15, 15, 3, 3, shade(gold, 0.3));
  for (const [x, y] of [[0, 0], [31, 0], [0, 31], [31, 31]] as const) p.set(x, y, gold);
  if (variant === 1) {
    p.rect(5, 26, 5, 2, hex('#2a2422'));
    p.rect(10, 26, 1, 2, hex('#e85a2a'));
  }
  if (variant === 2) {
    p.ellipse(26, 6, 2, 1.5, hex('#e8c84a'));
    p.set(26, 5, hex('#fff2b0'));
  }
  return p;
}

/** Boiseries sombres, papier peint vert à motifs, applique dorée. */
export function velvetWall(): Pix {
  const p = new Pix(32, 32);
  const paper = hex('#1e3a2e');
  p.rect(0, 0, 32, 32, paper);
  for (let y = 3; y < 17; y += 6)
    for (let x = (y / 6) % 2 ? 0 : 4; x < 32; x += 8) {
      p.set(x + 2, y, shade(paper, 0.25));
      p.set(x + 1, y + 1, shade(paper, 0.25));
      p.set(x + 3, y + 1, shade(paper, 0.25));
      p.set(x + 2, y + 2, shade(paper, 0.25));
    }
  const wood = hex('#4a2a1a');
  p.rect(0, 17, 32, 15, wood);
  p.rect(0, 17, 32, 2, shade(wood, 0.25));
  p.rect(3, 21, 11, 9, shade(wood, -0.15));
  p.rect(18, 21, 11, 9, shade(wood, -0.15));
  p.rect(3, 21, 11, 1, shade(wood, 0.15));
  p.rect(18, 21, 11, 1, shade(wood, 0.15));
  return p;
}

/** Petit lustre en cristal. */
export function lustre(): Pix {
  const p = new Pix(18, 12);
  p.rect(8, 0, 2, 3, hex('#8a6a2a'));
  p.ellipse(9, 5, 7, 2, hex('#c9a04a'));
  for (const x of [3, 6, 9, 12, 15]) {
    p.rect(x, 6, 1, 3, hex('#d8f0ff'));
    p.set(x, 9, hex('#ffffff'));
  }
  p.rect(6, 3, 6, 1, hex('#fff2b0'));
  return p;
}

/** Table de baccara : grande table ovale en acajou, tapis vert sombre, cases dorées « Banque » et « Joueur ». 10×5 cases. */
export function baccara(): Pix {
  const p = tableBase(160, 80, hex('#5a2218'), hex('#1a4a32'), true);
  const gold = hex('#d8b04a');
  // demi-cercles des places
  for (let i = 0; i < 6; i++) {
    const x = 24 + i * 22;
    p.ellipse(x, 56, 8, 5, shade(hex('#1a4a32'), 0.12));
    p.rect(x - 6, 56, 12, 1, gold);
  }
  // grandes cases au centre
  p.rect(40, 30, 34, 12, shade(hex('#1a4a32'), -0.15));
  p.rect(86, 30, 34, 12, shade(hex('#1a4a32'), -0.15));
  for (const x of [40, 86]) {
    p.rect(x, 30, 34, 1, gold);
    p.rect(x, 41, 34, 1, gold);
    p.rect(x, 30, 1, 12, gold);
    p.rect(x + 33, 30, 1, 12, gold);
  }
  // deux cartes retournées par case (décoratives : aucune carte n'est tirée)
  for (const x of [48, 58, 94, 104]) {
    p.rect(x, 32, 7, 9, hex('#f4f0e6'));
    p.rect(x + 1, 33, 5, 7, hex('#8a1a2a'));
  }
  // sabot et piles de jetons près du croupier
  p.rect(72, 14, 16, 8, hex('#3a2418'));
  p.rect(73, 15, 14, 3, hex('#f4f0e6'));
  for (let i = 0; i < 4; i++) {
    const c = hex(['#e84a4a', '#4a8ae8', '#2a2a2a', '#f0d040'][i]!);
    p.rect(50 + i * 7, 16, 5, 4, c);
    p.rect(50 + i * 7, 16, 5, 1, shade(c, 0.4));
  }
  p.outline(OUT);
  return p;
}

const coffreFort: SlotTheme = {
  body: '#5a6068',
  gold: '#c9a04a',
  symboles: ['#2a8a4a', '#8a5a2a', '#c4373b'],
  fronton: (p, x, y) => {
    // cadran de coffre-fort
    p.ellipse(x, y, 3, 2.5, hex('#2a2a30'));
    p.ellipse(x, y, 1.5, 1.2, hex('#c8ccd4'));
    p.set(x, y - 2, hex('#ffffff'));
  },
};
export const machineCoffre = (): [Pix, Pix, Pix, Pix] => slotSet(coffreFort);

/** Piano à queue noir, vu de face (4×2 cases). */
export function pianoFront(): Pix {
  const p = new Pix(64, 48);
  groundShadow(p, 32, 44, 29);
  const lac = hex('#16141a');
  // caisse et couvercle ouvert
  p.ellipse(34, 20, 26, 12, lac);
  p.rect(8, 18, 52, 14, lac);
  p.line(14, 18, 40, 2, hex('#2a2830'));
  p.line(15, 18, 41, 2, hex('#2a2830'));
  p.rect(10, 22, 48, 1, shade(lac, 0.3));
  // clavier
  p.rect(10, 30, 44, 6, hex('#f4f0e6'));
  for (let x = 12; x < 52; x += 4) p.rect(x, 30, 2, 3, hex('#1a1a1a'));
  // pieds et partition
  for (const x of [12, 50]) p.rect(x, 36, 3, 8, lac);
  p.rect(26, 24, 12, 6, hex('#e8e0c8'));
  for (let y = 25; y < 30; y += 2) p.rect(27, y, 10, 1, hex('#5a5a5a'));
  // une rose sur le piano
  p.rect(50, 14, 1, 6, hex('#3a7a3a'));
  p.ellipse(50, 13, 2, 2, hex('#c4373b'));
  p.outline(OUT);
  return p;
}

/** Piano à queue vu de côté (2×4 cases). */
export function pianoSide(): Pix {
  const p = new Pix(32, 76);
  groundShadow(p, 16, 72, 14);
  const lac = hex('#16141a');
  p.ellipse(16, 22, 13, 20, lac);
  p.rect(3, 22, 26, 40, lac);
  p.rect(5, 24, 22, 1, shade(lac, 0.3));
  p.rect(3, 58, 26, 6, hex('#f4f0e6'));
  for (let x = 5; x < 28; x += 4) p.rect(x, 58, 2, 3, hex('#1a1a1a'));
  for (const x of [5, 25]) p.rect(x, 64, 3, 8, lac);
  p.outline(OUT);
  return p;
}

// ---------- Lieu 5 : casino de grande ville ----------

/** Marbre blanc veiné en grands carreaux ; variantes : veines différentes, ticket de métro. */
export function marbleFloor(variant: number): Pix {
  seed = 1501 + variant * 29;
  const p = new Pix(32, 32);
  const a = hex(variant === 1 ? '#d8d4cc' : '#e4e0d8');
  p.rect(0, 0, 32, 32, a);
  for (let i = 0; i < 30; i++) p.set(Math.floor(rnd() * 32), Math.floor(rnd() * 32), shade(a, -0.05));
  // veines grises
  let x = Math.floor(rnd() * 32);
  for (let y = 0; y < 32; y++) {
    x = (x + (rnd() < 0.5 ? -1 : 1) + 32) % 32;
    p.set(x, y, shade(a, -0.22));
    if (rnd() < 0.3) p.set((x + 1) % 32, y, shade(a, -0.12));
  }
  // joints des carreaux
  p.rect(0, 31, 32, 1, shade(a, -0.3));
  p.rect(31, 0, 1, 32, shade(a, -0.3));
  p.rect(0, 0, 32, 1, shade(a, 0.1));
  if (variant === 2) {
    p.rect(8, 10, 7, 4, hex('#f0e8a0'));
    p.rect(8, 12, 7, 1, hex('#6a6a6a'));
  }
  return p;
}

/** Grande baie vitrée sur la ville la nuit : immeubles et fenêtres allumées. */
export function cityWall(): Pix {
  seed = 1555;
  const p = new Pix(32, 32);
  p.rect(0, 0, 32, 32, hex('#141a34'));
  p.rect(0, 0, 32, 6, hex('#1e2650'));
  // immeubles
  let x = 0;
  while (x < 32) {
    const w = 4 + Math.floor(rnd() * 5);
    const h = 8 + Math.floor(rnd() * 14);
    const c = hex(rnd() < 0.5 ? '#232a44' : '#2a3150');
    p.rect(x, 28 - h, w, h, c);
    for (let yy = 30 - h; yy < 26; yy += 3) for (let xx = x + 1; xx < x + w - 1; xx += 2) if (rnd() < 0.45) p.set(xx, yy, hex(rnd() < 0.8 ? '#ffd870' : '#8ad8ff'));
    x += w;
  }
  // montants de la vitre et allège
  p.rect(0, 0, 1, 28, hex('#5a6478'));
  p.rect(16, 0, 1, 28, hex('#5a6478'));
  p.rect(0, 28, 32, 4, hex('#3a4254'));
  p.rect(0, 28, 32, 1, hex('#8a94a8'));
  // reflet
  p.line(4, 20, 12, 4, hex('#ffffff', 40));
  return p;
}

/** Spot design au plafond. */
export function spot(): Pix {
  const p = new Pix(18, 12);
  p.rect(8, 0, 2, 4, hex('#3a3a44'));
  p.rect(4, 4, 10, 4, hex('#2a2a34'));
  p.rect(5, 8, 8, 2, hex('#fff6d8'));
  p.rect(6, 10, 6, 1, hex('#fff6d8', 140));
  return p;
}

/** Table de sic bo : tapis bleu nuit et doré, trois gros dés sous cloche. 10×5 cases. */
export function sicBo(): Pix {
  const p = tableBase(160, 80, hex('#2a2a34'), hex('#1a2a5a'));
  const gold = hex('#d8b04a');
  // grille de cases de mise (décorative)
  for (let i = 0; i < 8; i++)
    for (let j = 0; j < 2; j++) {
      const x = 14 + i * 17;
      const y = 32 + j * 13;
      p.rect(x, y, 15, 11, shade(hex('#1a2a5a'), j ? 0.1 : -0.08));
      p.rect(x, y, 15, 1, gold);
      p.rect(x, y + 10, 15, 1, gold);
    }
  // cloche avec trois dés
  p.ellipse(80, 19, 14, 8, hex('#c8e0f0', 200));
  for (const [dx, n] of [[-8, 3], [0, 5], [8, 6]] as const) {
    p.rect(80 + dx - 3, 16, 7, 7, hex('#f4f0e6'));
    p.rect(80 + dx - 3, 22, 7, 1, hex('#b8b0a0'));
    p.set(80 + dx, 19, hex('#c4373b'));
    if (n >= 3) {
      p.set(80 + dx - 2, 17, hex('#1a1a1a'));
      p.set(80 + dx + 2, 21, hex('#1a1a1a'));
    }
    if (n >= 5) {
      p.set(80 + dx + 2, 17, hex('#1a1a1a'));
      p.set(80 + dx - 2, 21, hex('#1a1a1a'));
    }
  }
  p.ellipse(80, 12, 2, 1.5, hex('#ffffff'));
  p.outline(OUT);
  return p;
}

/** Machine double « Gratte-ciel » : deux écrans, un néon en forme de tours. 4 images ; de côté, elle est deux fois plus longue. */
export function machineGratteCiel(): [Pix, Pix, Pix, Pix] {
  const t: SlotTheme = {
    body: '#2a3a6a',
    gold: '#8ad8ff',
    symboles: ['#f0d040', '#e84ab8', '#4ae88a'],
    largeur: 2,
    fronton: (p, x, y) => {
      for (const [dx, h] of [[-8, 3], [-4, 5], [0, 4], [4, 6], [8, 3]] as const) p.rect(x + dx - 1, y + 2 - h, 3, h, hex('#ffe070'));
    },
  };
  const [front, , back] = slotSet(t);
  const body = hex(t.body);
  const side = new Pix(32, 80);
  groundShadow(side, 16, 76, 11, 3.5);
  side.rect(9, 8, 14, 68, shade(body, -0.1));
  side.rect(9, 8, 14, 2, shade(body, 0.2));
  side.rect(10, 2, 12, 7, hex(t.gold));
  for (const y0 of [12, 44]) {
    side.rect(9, y0, 3, 12, hex('#1a1424'));
    side.rect(20, y0 + 4, 2, 12, hex('#9aa0a8'));
    side.ellipse(21, y0 + 2, 2.5, 2.5, hex('#e83a3a'));
  }
  for (let y = 14; y < 72; y += 4) side.rect(14, y, 6, 1, shade(body, -0.3));
  side.outline(OUT);
  const other = new Pix(32, 80);
  other.blit(side, 0, 0, true);
  return [front, side, back, other];
}

/** Fontaine lumineuse (décoration, 4×4 cases). */
export function fontaine(): Pix {
  const p = new Pix(64, 72);
  groundShadow(p, 32, 66, 30, 5);
  p.ellipse(32, 56, 30, 12, hex('#c8c4bc'));
  p.ellipse(32, 54, 27, 10, hex('#3a8ad8'));
  p.ellipse(32, 53, 24, 8, hex('#5ab0f0'));
  for (let i = 0; i < 8; i++) p.set(14 + i * 5, 52 + (i % 3), hex('#d8f4ff'));
  // colonne et vasque
  p.rect(29, 28, 6, 24, hex('#d8d4cc'));
  p.ellipse(32, 28, 13, 5, hex('#c8c4bc'));
  p.ellipse(32, 27, 11, 3.5, hex('#5ab0f0'));
  // jets d'eau
  for (const [dx, h] of [[-8, 14], [0, 24], [8, 14]] as const) {
    p.rect(32 + dx, 27 - h, 1, h, hex('#a8e0ff'));
    p.ellipse(32 + dx, 27 - h, 2, 1.5, hex('#ffffff'));
  }
  for (let i = 0; i < 6; i++) p.set(20 + i * 5, 34 + (i % 2) * 4, hex('#a8e0ff'));
  // lumières dorées dans le bassin
  for (const x of [12, 52]) p.ellipse(x, 56, 2, 1.5, hex('#ffe070'));
  p.outline(OUT);
  return p;
}

// ---------- Lieu 6 : Las Vegas ----------

/** Moquette de casino de Las Vegas : violet profond, arabesques turquoise et or ; variantes : jeton perdu, paillettes. */
export function vegasFloor(variant: number): Pix {
  seed = 1901 + variant * 31;
  const p = new Pix(32, 32);
  const base = hex('#2a1040');
  p.rect(0, 0, 32, 32, base);
  for (let i = 0; i < 30; i++) p.set(Math.floor(rnd() * 32), Math.floor(rnd() * 32), shade(base, 0.12));
  // arabesques : deux arcs qui se raccordent d'une case à l'autre
  for (let a = 0; a < Math.PI; a += 0.05) {
    p.set(8 + Math.cos(a) * 8, 16 - Math.sin(a) * 8, hex('#1e5a68'));
    p.set(24 + Math.cos(a) * 8, 16 + Math.sin(a) * 8, hex('#1e5a68'));
  }
  for (const [x, y] of [[8, 16], [24, 16], [0, 16], [16, 16]] as const) p.rect(x, y, 2, 2, hex('#a8802e'));
  p.rect(15, 3, 2, 2, hex('#7a2a6a'));
  if (variant === 1) {
    p.ellipse(22, 26, 3, 2, hex('#e83a3a'));
    p.ellipse(22, 25, 3, 2, hex('#ff6a6a'));
    p.rect(21, 25, 3, 1, hex('#ffffff'));
  }
  if (variant === 2) for (let i = 0; i < 8; i++) p.set(Math.floor(rnd() * 32), Math.floor(rnd() * 32), hex('#fff2b0'));
  return p;
}

/** Mur d'enseignes lumineuses : ampoules dorées, étoile et néons roses. */
export function vegasWall(): Pix {
  const p = new Pix(32, 32);
  p.rect(0, 0, 32, 32, hex('#180a28'));
  // cadre d'ampoules
  for (let x = 1; x < 32; x += 4) {
    p.set(x, 2, hex('#ffe070'));
    p.set(x + 2, 16, hex('#ffe070'));
  }
  // étoile au néon
  const pink = hex('#ff4ad8');
  const cx = 9;
  const cy = 9;
  for (let k = 0; k < 5; k++) {
    const a = -Math.PI / 2 + (k * Math.PI * 2) / 5;
    p.line(cx, cy, cx + Math.cos(a) * 5, cy + Math.sin(a) * 5, pink);
  }
  // néon turquoise en vague
  for (let x = 17; x < 31; x++) p.set(x, 9 + Math.round(Math.sin(x / 1.6) * 2), hex('#4af0e8'));
  // soubassement doré
  p.rect(0, 18, 32, 14, hex('#4a2a10'));
  p.rect(0, 18, 32, 2, hex('#e8b84a'));
  for (let x = 2; x < 32; x += 8) p.rect(x, 22, 4, 8, hex('#5a3418'));
  return p;
}

/** Boule à facettes. */
export function disco(): Pix {
  const p = new Pix(18, 14);
  p.rect(8, 0, 2, 4, hex('#5a5a64'));
  p.ellipse(9, 8, 5, 5, hex('#b8c0cc'));
  for (let y = 4; y < 13; y += 2)
    for (let x = 4; x < 15; x += 2) if ((x + y) % 4 === 0 && Math.hypot(x - 9, y - 8) < 5) p.set(x, y, hex('#ffffff'));
  p.set(6, 6, hex('#ff8ae8'));
  p.set(12, 10, hex('#8af0ff'));
  return p;
}

/** Roue du Million : immense roue lumineuse au fond, comptoir doré devant. 12×5 cases. */
export function roueMillion(): Pix {
  const p = tableBase(192, 80, hex('#e8b84a'), hex('#3a0a3a'));
  const cx = 96;
  const cy = 30;
  p.ellipse(cx, cy + 1, 30, 24, hex('#8a6a2a'));
  const seg = ['#e84a4a', '#f0d040', '#4ab0e8', '#e84ab8', '#7ae84a', '#ffffff', '#f09a3a', '#8a4ae8'];
  for (let r = 4; r < 24; r++)
    for (let a = 0; a < Math.PI * 2; a += 0.03) {
      const k = Math.floor(((a / (Math.PI * 2)) * 16) % 16);
      p.set(cx + Math.cos(a) * r * 1.2, cy + Math.sin(a) * r * 0.95, hex(seg[k % seg.length]!));
    }
  for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) p.ellipse(cx + Math.cos(a) * 28, cy + Math.sin(a) * 22.5, 1.5, 1.5, hex('#fff6c0'));
  p.ellipse(cx, cy, 6, 5, hex('#e8b84a'));
  p.rect(cx - 4, cy - 1, 9, 3, hex('#3a0a3a'));
  p.rect(cx - 3, cy, 7, 1, hex('#ffe070')); // « 1 000 000 » en tout petit
  p.rect(cx - 1, 4, 3, 5, hex('#ffffff'));
  // cases de mise dorées sur les côtés
  for (const x0 of [14, 136])
    for (let i = 0; i < 3; i++) {
      p.rect(x0 + i * 14, 40, 12, 10, hex(seg[i * 2 + (x0 > 100 ? 1 : 0)]!));
      p.rect(x0 + i * 14, 40, 12, 1, hex('#fff2b0'));
    }
  p.outline(OUT);
  return p;
}

const flamant: SlotTheme = {
  body: '#e86ab8',
  gold: '#4af0e8',
  symboles: ['#ff4ad8', '#ffe070', '#4af0e8'],
  fronton: (p, x, y) => {
    // flamant rose au néon : cou en S et tête
    p.rect(x - 1, y - 2, 1, 4, hex('#ff8ad8'));
    p.set(x, y - 3, hex('#ff8ad8'));
    p.set(x + 1, y - 3, hex('#1a1a1a'));
    p.rect(x - 4, y + 1, 4, 2, hex('#ff8ad8'));
  },
};
export const machineFlamant = (): [Pix, Pix, Pix, Pix] => slotSet(flamant);

/** Chapelle de mariage express (décoration 4×4) : petite chapelle blanche, cœur au néon. */
export function chapelle(): Pix {
  const p = new Pix(64, 80);
  groundShadow(p, 32, 74, 30, 5);
  const white = hex('#f4f0ec');
  // corps et toit
  p.rect(8, 34, 48, 40, white);
  p.rect(8, 34, 3, 40, shade(white, -0.15));
  for (let k = 0; k < 18; k++) p.rect(8 + k, 34 - k, 48 - 2 * k, 1, hex('#c8a0d0'));
  // clocher
  p.rect(28, 4, 8, 14, white);
  p.rect(31, 0, 2, 5, hex('#e8b84a'));
  p.rect(29, 2, 6, 1, hex('#e8b84a'));
  p.ellipse(32, 11, 2, 2, hex('#e8b84a'));
  // porte et vitraux
  p.rect(26, 52, 12, 22, hex('#8a4a2a'));
  p.ellipse(32, 52, 6, 4, hex('#8a4a2a'));
  p.rect(32, 54, 1, 20, hex('#5a2a1a'));
  for (const x of [14, 44]) {
    p.rect(x, 44, 6, 10, hex('#4ab0e8'));
    p.rect(x, 48, 6, 1, hex('#e84ab8'));
  }
  // cœur au néon
  p.ellipse(29, 40, 3, 3, hex('#ff4a8a'));
  p.ellipse(35, 40, 3, 3, hex('#ff4a8a'));
  for (let k = 0; k < 5; k++) p.rect(26 + k, 42 + k, 12 - 2 * k, 1, hex('#ff4a8a'));
  // panneau « 24 h/24 »
  p.rect(46, 62, 14, 7, hex('#1a1a2a'));
  p.rect(47, 64, 12, 3, hex('#ffe070'));
  p.outline(OUT);
  return p;
}
