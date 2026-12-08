// Lieu 5, Las Vegas : les quatre machines à sous et la décoration (images provisoires).
import { Pix, hex, shade, type RGBA } from './pixels.ts';
import { done, quatre } from './fetes.ts';
import { OUT } from './tables.ts';

const GOLD = hex('#f0bc3a');
const NOIR = hex('#1c1424');

/** Trois rouleaux décoratifs (motifs fixes : rien n'est tiré). */
function reels(p: Pix, x: number, y: number, cadre: RGBA, motif: (x: number, y: number, i: number) => void): void {
  p.rect(x, y, 18, 13, cadre);
  p.rect(x + 1, y + 1, 16, 11, hex('#241418'));
  for (let i = 0; i < 3; i++) {
    p.rect(x + 2 + i * 5, y + 2, 4, 9, hex('#fffbf0'));
    motif(x + 2 + i * 5, y + 2, i);
  }
}

function bulbs(p: Pix, pts: readonly (readonly [number, number])[]): void {
  pts.forEach(([x, y], i) => p.rect(x, y, 2, 2, i % 2 ? hex('#ffffff') : hex('#fff08a')));
}

// ---------- « Triple Sept » : toute dorée, un énorme 7 rouge sur le dessus ----------

/** Le grand « 7 » rouge bordé de blanc. */
function seven(p: Pix, x: number, y: number): void {
  const s = new Pix(18, 18);
  s.rect(2, 2, 14, 5, hex('#e0242e'));
  for (let k = 0; k < 10; k++) s.rect(11 - Math.round(k * 0.6), 6 + k, 5, 1, hex('#e0242e'));
  s.rect(3, 3, 12, 1, hex('#ff7a7a'));
  s.outline(hex('#ffffff'));
  s.outline(OUT);
  p.blit(s, x, y);
}

function goldBody(p: Pix, x: number, w: number): void {
  p.rect(x, 18, w, 33, GOLD);
  p.rect(x, 18, 3, 33, shade(GOLD, -0.3));
  p.rect(x + w - 4, 18, 2, 33, shade(GOLD, 0.5));
  p.rect(x, 18, w, 2, shade(GOLD, 0.55));
  p.rect(x, 47, w, 4, shade(GOLD, -0.4));
}

function septFront(): Pix {
  const p = new Pix(32, 56);
  goldBody(p, 5, 22);
  seven(p, 7, 0);
  reels(p, 7, 22, hex('#8a141e'), (x, y) => {
    p.rect(x, y + 2, 4, 1, hex('#e0242e'));
    p.line(x + 3, y + 3, x + 1, y + 6, hex('#e0242e'));
  });
  p.rect(7, 37, 18, 4, hex('#8a141e'));
  for (const [x, c] of [[9, '#ffffff'], [14, '#4ae888'], [19, '#4ac8ff']] as const) p.rect(x, 38, 4, 2, hex(c));
  p.rect(9, 43, 14, 4, hex('#8a141e'));
  p.rect(10, 44, 12, 2, hex('#ffe38a'));
  bulbs(p, [[6, 21], [6, 28], [6, 35], [24, 21], [24, 28], [24, 35]]);
  p.rect(28, 25, 2, 12, hex('#e8eef8'));
  p.ellipse(29, 23, 2.5, 2.5, hex('#e0242e'));
  for (const x of [6, 22]) p.rect(x, 51, 4, 3, hex('#8a141e'));
  return done(p, 16, 53, 14);
}

function septSide(): Pix {
  const p = new Pix(32, 56);
  goldBody(p, 9, 15);
  seven(p, 7, 0);
  p.rect(8, 22, 3, 13, hex('#8a141e'));
  p.rect(7, 37, 4, 3, hex('#8a141e'));
  p.ellipse(17, 32, 4, 6, hex('#8a141e'));
  p.rect(15, 29, 5, 1, hex('#ffffff'));
  p.line(19, 30, 16, 36, hex('#ffffff'));
  bulbs(p, [[12, 21], [17, 21], [12, 44], [17, 44]]);
  p.rect(21, 25, 2, 12, hex('#e8eef8'));
  p.ellipse(22, 23, 2.5, 2.5, hex('#e0242e'));
  for (const x of [10, 20]) p.rect(x, 51, 4, 3, hex('#8a141e'));
  return done(p, 16, 53, 11);
}

function septBack(): Pix {
  const p = new Pix(32, 56);
  goldBody(p, 5, 22);
  seven(p, 7, 0);
  p.rect(9, 24, 14, 20, shade(GOLD, -0.25));
  for (let y = 27; y < 43; y += 3) p.rect(11, y, 10, 1, shade(GOLD, -0.5));
  for (const x of [6, 22]) p.rect(x, 51, 4, 3, hex('#8a141e'));
  return done(p, 16, 53, 14);
}

export const machineSept = (): Pix[] => quatre(septFront(), septSide(), septBack());

// ---------- « Flamant rose » : un grand flamant au néon perché sur une caisse rose et turquoise ----------

const ROSE = hex('#ff6ab8');
const TURQ = hex('#3ae0d8');

/** Le flamant : corps rond, long cou en S, bec noir, une patte levée. */
function flamingo(p: Pix, x: number, y: number): void {
  const s = new Pix(22, 24);
  const pink = hex('#ff8ad0');
  s.ellipse(9, 14, 7, 4.5, pink);
  s.rect(1, 12, 4, 2, pink); // queue
  for (const [nx, ny] of [[14, 12], [15, 11], [16, 10], [16, 9], [16, 8], [15, 7], [14, 6], [13, 5], [13, 4], [14, 3], [15, 2]] as const) s.rect(nx, ny, 2, 2, pink);
  s.ellipse(16.5, 3, 3, 2.5, pink);
  s.rect(18, 3, 3, 2, hex('#fff0e0'));
  s.rect(20, 4, 2, 3, NOIR);
  s.set(16, 2, NOIR);
  s.ellipse(8, 13, 4, 2, hex('#ffb8e4'));
  s.rect(9, 18, 1, 6, hex('#e8508a'));
  s.line(11, 18, 14, 20, hex('#e8508a'));
  s.line(14, 20, 11, 21, hex('#e8508a'));
  s.outline(OUT);
  p.blit(s, x, y);
}

function flamantCase(p: Pix, x: number, w: number): void {
  p.rect(x, 24, w, 27, TURQ);
  p.rect(x, 24, 3, 27, shade(TURQ, -0.3));
  p.rect(x, 24, w, 3, ROSE);
  p.rect(x, 47, w, 4, ROSE);
}

function flamantFront(): Pix {
  const p = new Pix(32, 56);
  flamantCase(p, 4, 24);
  flamingo(p, 5, 0);
  reels(p, 7, 28, ROSE, (x, y, i) => {
    const c = i === 1 ? hex('#3a9a4a') : ROSE;
    p.ellipse(x + 2, y + 3, 2, 2, c);
    p.rect(x + 1, y + 5, 2, 2, shade(c, -0.3));
  });
  p.rect(8, 43, 16, 3, shade(TURQ, -0.4));
  p.rect(10, 44, 12, 1, hex('#fff0e0'));
  p.rect(28, 29, 2, 11, hex('#e8eef8'));
  p.ellipse(29, 27, 2.5, 2.5, ROSE);
  for (const x of [5, 23]) p.rect(x, 51, 4, 3, hex('#8a2a6a'));
  return done(p, 16, 53, 15);
}

function flamantSide(): Pix {
  const p = new Pix(32, 56);
  flamantCase(p, 8, 17);
  flamingo(p, 4, 0);
  p.rect(7, 28, 3, 13, ROSE);
  // palmier peint sur le flanc
  p.rect(17, 33, 2, 11, hex('#8a5a2a'));
  for (const [dx, dy] of [[-5, 0], [-3, -3], [1, -4], [4, -2], [5, 1]] as const) p.line(18, 33, 18 + dx, 33 + dy, hex('#2a9a4a'));
  p.rect(21, 29, 2, 11, hex('#e8eef8'));
  p.ellipse(22, 27, 2.5, 2.5, ROSE);
  for (const x of [9, 20]) p.rect(x, 51, 4, 3, hex('#8a2a6a'));
  return done(p, 16, 53, 11);
}

function flamantBack(): Pix {
  const p = new Pix(32, 56);
  flamantCase(p, 4, 24);
  flamingo(p, 5, 0);
  p.rect(9, 29, 14, 16, shade(TURQ, -0.3));
  for (let y = 32; y < 44; y += 3) p.rect(11, y, 10, 1, shade(TURQ, -0.55));
  for (const x of [5, 23]) p.rect(x, 51, 4, 3, hex('#8a2a6a'));
  return done(p, 16, 53, 15);
}

export const machineFlamant = (): Pix[] => quatre(flamantFront(), flamantSide(), flamantBack());

// ---------- « Gratte-ciel » : machine double, des tours illuminées montent au-dessus des écrans ----------

const NUIT = hex('#243468');
const WIN = hex('#ffe070');

/** Une tour avec ses fenêtres allumées et son antenne. */
function tower(p: Pix, x: number, w: number, top: number, bottom: number, c: RGBA): void {
  p.rect(x, top, w, bottom - top, c);
  p.rect(x, top, 1, bottom - top, shade(c, 0.35));
  p.rect(x + Math.floor(w / 2), top - 3, 1, 3, hex('#c8d4e8'));
  p.set(x + Math.floor(w / 2), top - 4, hex('#ff4a4a'));
  for (let y = top + 2; y < bottom - 1; y += 3)
    for (let wx = x + 2; wx < x + w - 1; wx += 3) p.rect(wx, y, 1, 2, (wx + y) % 5 ? WIN : shade(c, -0.3));
}

function gratteFront(back = false): Pix {
  const p = new Pix(64, 64);
  tower(p, 5, 10, 14, 30, hex('#3a4a8a'));
  tower(p, 16, 9, 7, 30, hex('#4a3a8a'));
  tower(p, 26, 12, 4, 30, hex('#2a5a9a'));
  tower(p, 39, 9, 10, 30, hex('#4a3a8a'));
  tower(p, 49, 10, 16, 30, hex('#3a4a8a'));
  p.rect(3, 28, 58, 31, back ? shade(NUIT, -0.2) : NUIT);
  p.rect(3, 28, 58, 3, hex('#8ad8ff'));
  p.rect(3, 55, 58, 4, hex('#8ad8ff'));
  if (back) {
    for (let y = 36; y < 52; y += 3) p.rect(10, y, 44, 1, shade(NUIT, -0.45));
  } else {
    for (const x of [8, 38]) {
      reels(p, x, 33, hex('#8ad8ff'), (rx, ry, i) => tower(p, rx, 4, ry + 3 + (i % 2) * 2, ry + 8, NUIT));
      p.rect(x, 48, 18, 4, shade(NUIT, -0.35));
      p.rect(x + 3, 49, 4, 2, hex('#ffd84a'));
      p.rect(x + 11, 49, 4, 2, hex('#ff5a8a'));
    }
    p.rect(31, 33, 2, 20, hex('#8ad8ff'));
  }
  for (const x of [5, 55]) p.rect(x, 59, 4, 3, hex('#101830'));
  return done(p, 32, 61, 30);
}

function gratteSide(): Pix {
  const p = new Pix(32, 92);
  tower(p, 9, 8, 12, 30, hex('#3a4a8a'));
  tower(p, 17, 8, 5, 30, hex('#2a5a9a'));
  p.rect(8, 28, 17, 59, shade(NUIT, 0.05));
  p.rect(8, 28, 17, 3, hex('#8ad8ff'));
  p.rect(8, 83, 17, 4, hex('#8ad8ff'));
  for (const y of [36, 62]) {
    p.rect(7, y, 3, 13, hex('#8ad8ff'));
    p.rect(8, y + 1, 1, 11, NOIR);
    p.rect(21, y + 3, 2, 11, hex('#e8eef8'));
    p.ellipse(22, y + 1, 2.5, 2.5, hex('#ff5a8a'));
  }
  for (let y = 34; y < 80; y += 4) p.rect(14, y, 4, 2, WIN);
  for (const x of [10, 20]) p.rect(x, 87, 4, 3, hex('#101830'));
  return done(p, 16, 89, 11);
}

export const machineGratteCiel = (): Pix[] => quatre(gratteFront(), gratteSide(), gratteFront(true));

// ---------- « Trésor du Pharaon » : une pyramide dorée au sommet, un masque rayé bleu et or ----------

const BLEU = hex('#1c3a9a');

/** Le masque du pharaon : coiffe rayée or et bleu, visage doré. */
function mask(p: Pix, cx: number, y: number): void {
  const s = new Pix(26, 22);
  for (let row = 0; row < 20; row++) {
    const half = row < 8 ? 5 + row * 0.8 : 11.5;
    for (let x = Math.round(13 - half); x < 13 + half; x++) s.set(x, row, row % 3 ? GOLD : BLEU);
  }
  s.ellipse(13, 11, 6, 8, hex('#ffd878'));
  s.rect(8, 8, 4, 2, NOIR);
  s.rect(14, 8, 4, 2, NOIR);
  s.set(7, 9, NOIR);
  s.set(18, 9, NOIR);
  s.rect(12, 14, 3, 1, hex('#a8503a'));
  s.rect(11, 18, 4, 4, BLEU); // barbiche
  s.rect(12, 2, 2, 3, hex('#e0242e'));
  s.outline(OUT);
  p.blit(s, cx - 13, y);
}

function pharaonCase(p: Pix, x: number, w: number): void {
  p.rect(x, 24, w, 27, hex('#d8b068'));
  p.rect(x, 24, 3, 27, hex('#a8823e'));
  p.rect(x, 24, w, 3, BLEU);
  p.rect(x, 47, w, 4, BLEU);
  for (let px = x + 2; px < x + w - 2; px += 4) p.rect(px, 48, 2, 2, GOLD);
}

function pharaonFront(): Pix {
  const p = new Pix(32, 56);
  pharaonCase(p, 3, 26);
  mask(p, 16, 4);
  // pointe de pyramide derrière la coiffe
  for (let k = 0; k < 6; k++) p.rect(15 - k, k, 2 + 2 * k, 1, k < 2 ? hex('#fff2b0') : GOLD);
  reels(p, 7, 28, BLEU, (x, y, i) => {
    if (i === 1) {
      p.ellipse(x + 2, y + 3, 2, 2.5, hex('#2aa8a0'));
      p.rect(x, y + 5, 4, 1, hex('#2aa8a0'));
    } else for (let k = 0; k < 4; k++) p.rect(x + 1 - Math.floor(k / 2), y + 2 + k, 2 + 2 * Math.floor(k / 2), 1, hex('#c8902a'));
  });
  p.rect(8, 43, 16, 3, BLEU);
  p.rect(14, 43, 4, 3, hex('#e0242e'));
  p.rect(29, 29, 2, 11, GOLD);
  p.ellipse(30, 27, 2, 2.5, BLEU);
  for (const x of [4, 24]) p.rect(x, 51, 4, 3, hex('#6a5024'));
  return done(p, 16, 53, 15);
}

function pharaonSide(): Pix {
  const p = new Pix(32, 56);
  pharaonCase(p, 8, 17);
  for (let k = 0; k < 20; k++) p.rect(16 - Math.floor(k / 2), 4 + k, 1 + k, 1, k % 4 ? GOLD : BLEU);
  p.rect(7, 28, 3, 13, BLEU);
  // hiéroglyphes peints
  for (const [x, y] of [[13, 30], [18, 31], [14, 36], [19, 38], [13, 42]] as const) {
    p.rect(x, y, 3, 2, BLEU);
    p.set(x + 1, y + 2, BLEU);
  }
  p.rect(21, 29, 2, 11, GOLD);
  p.ellipse(22, 27, 2, 2.5, BLEU);
  for (const x of [9, 20]) p.rect(x, 51, 4, 3, hex('#6a5024'));
  return done(p, 16, 53, 11);
}

function pharaonBack(): Pix {
  const p = new Pix(32, 56);
  pharaonCase(p, 3, 26);
  for (let k = 0; k < 21; k++) p.rect(15 - Math.floor(k / 1.7), 3 + k, 2 + 2 * Math.floor(k / 1.7), 1, k % 4 ? GOLD : BLEU);
  p.rect(9, 30, 14, 14, hex('#b8924a'));
  for (let y = 33; y < 43; y += 3) p.rect(11, y, 10, 1, hex('#8a6a30'));
  for (const x of [4, 24]) p.rect(x, 51, 4, 3, hex('#6a5024'));
  return done(p, 16, 53, 15);
}

export const machinePharaon = (): Pix[] => quatre(pharaonFront(), pharaonSide(), pharaonBack());

// ---------- Décoration ----------

const MARBRE = hex('#e8e6ee');
const VEINE = hex('#b4b0c4');

/** Statue de marbre : un personnage en habit qui brandit un jeton géant, sur son socle à plaque dorée. */
export function statue(): Pix {
  const p = new Pix(32, 64);
  // socle
  p.rect(5, 48, 22, 12, MARBRE);
  p.rect(3, 45, 26, 4, MARBRE);
  p.rect(3, 58, 26, 4, MARBRE);
  p.rect(5, 49, 4, 9, VEINE);
  p.rect(10, 51, 12, 5, hex('#f0bc3a'));
  p.rect(12, 53, 8, 1, hex('#8a6414'));
  // jambes, habit, tête et haut-de-forme
  p.rect(11, 36, 4, 10, MARBRE);
  p.rect(17, 36, 4, 10, VEINE);
  p.rect(9, 24, 14, 14, MARBRE);
  p.rect(9, 24, 3, 14, VEINE);
  p.line(16, 25, 13, 36, VEINE);
  p.line(16, 25, 19, 36, VEINE);
  p.ellipse(16, 19, 4.5, 5, MARBRE);
  p.set(14, 19, hex('#7a7690'));
  p.set(18, 19, hex('#7a7690'));
  p.rect(13, 22, 6, 1, VEINE);
  p.rect(11, 14, 10, 2, MARBRE);
  p.rect(12, 16, 8, 1, VEINE);
  p.rect(12, 7, 8, 7, MARBRE);
  p.rect(12, 11, 8, 2, VEINE);
  // bras levé et jeton géant, bras sur la hanche
  p.line(22, 26, 26, 14, MARBRE);
  p.line(23, 26, 27, 14, MARBRE);
  p.ellipse(26, 9, 5.5, 5.5, MARBRE);
  p.ellipse(26, 9, 3, 3, VEINE);
  p.line(9, 26, 5, 32, VEINE);
  p.line(5, 32, 9, 36, VEINE);
  p.line(10, 26, 6, 32, MARBRE);
  // veines du marbre
  p.line(7, 52, 9, 56, VEINE);
  p.line(23, 50, 25, 57, VEINE);
  return done(p, 16, 61, 15);
}

/** Bonsaï japonais : tronc tordu, nuages de feuillage, pot bleu sur sa petite table laquée. */
export function bonsai(): Pix {
  const p = new Pix(32, 56);
  const lac = hex('#8a1a1a');
  p.rect(3, 44, 26, 3, lac);
  p.rect(3, 44, 26, 1, shade(lac, 0.35));
  for (const x of [4, 26]) p.rect(x, 47, 2, 7, lac);
  // pot
  p.rect(8, 35, 16, 3, hex('#4a7ad0'));
  for (let k = 0; k < 6; k++) p.rect(9 + Math.floor(k / 2), 38 + k, 14 - 2 * Math.floor(k / 2), 1, hex('#2a52a0'));
  p.rect(10, 39, 3, 2, hex('#7aa4f0'));
  p.rect(10, 34, 12, 1, hex('#4a3424'));
  // tronc tordu
  const wood = hex('#7a4a2a');
  for (const [x, y] of [[16, 33], [16, 31], [15, 29], [13, 27], [13, 25], [14, 23], [16, 21], [18, 19], [18, 17], [17, 15]] as const) p.rect(x - 1, y, 4, 3, wood);
  p.line(13, 26, 8, 24, wood);
  p.line(17, 22, 24, 22, wood);
  // feuillage en coussins
  const green = hex('#2e8a4a');
  for (const [x, y, rx, ry] of [[7, 21, 7, 4], [25, 19, 7, 4], [16, 10, 9, 6]] as const) {
    p.ellipse(x, y, rx, ry, shade(green, -0.25));
    p.ellipse(x, y - 1, rx - 1, ry - 1, green);
    p.ellipse(x - 2, y - 2, rx / 2, ry / 2, hex('#5ab86a'));
  }
  return done(p, 16, 53, 13);
}

/**
 * Barre de cabaret : petite scène à ampoules, barre dorée et danseuse qui tourne autour.
 * Elle est habillée (veste rouge à queue-de-pie, pantalon noir, haut-de-forme, boa) : un numéro de music-hall comique.
 * 4 images : à gauche, de face jambe levée, à droite, de dos.
 */
export function danseuse(frame: number): Pix {
  const p = new Pix(64, 88);
  const cx = 32;
  // scène ronde
  p.ellipse(cx, 75, 30, 10, hex('#5a1a7a'));
  p.ellipse(cx, 71, 30, 10, hex('#f0bc3a'));
  p.ellipse(cx, 70, 27, 8.5, hex('#7a2aa0'));
  p.ellipse(cx, 70, 18, 5, hex('#9a42c0'));
  for (let i = 0; i < 9; i++) {
    const a = 0.25 + (i / 8) * (Math.PI - 0.5);
    p.rect(Math.round(cx + Math.cos(a) * 29) - 1, Math.round(74 + Math.sin(a) * 9), 2, 2, (i + frame) % 2 ? hex('#ffffff') : hex('#ffe070'));
  }
  p.outline(OUT);
  const bar = () => {
    p.rect(cx - 1, 4, 3, 66, hex('#f0bc3a'));
    p.rect(cx - 1, 4, 1, 66, hex('#fff2b0'));
    p.ellipse(cx + 0.5, 4, 4, 2.5, hex('#f0bc3a'));
  };

  const d = new Pix(64, 88);
  const x = [20, 32, 44, 32][frame]!;
  const y = frame % 2 ? 0 : 2;
  const face = frame !== 3;
  const red = hex('#d8242e');
  const black = hex('#241c2c');
  const skin = hex('#eab48c');
  // jambes en pantalon et chaussures
  if (frame === 1) {
    d.rect(x - 5, 52, 4, 15, black);
    for (let k = 0; k < 13; k++) d.rect(x + 1 + k, 53 - Math.round(k * 0.55), 2, 4, black); // grand coup de pied
    d.rect(x + 14, 44, 4, 4, red);
  } else {
    d.rect(x - 5, 52 + y, 4, 15 - y, black);
    d.rect(x + 1, 52 + y, 4, 15 - y, black);
    d.rect(x + 1, 66, 5, 3, red);
  }
  d.rect(x - 6, 66, 5, 3, red);
  // veste à queue-de-pie, boutons dorés, col blanc
  d.rect(x - 6, 37 + y, 12, 16, red);
  d.rect(x - 8, 50 + y, 4, 8, red);
  d.rect(x + 4, 50 + y, 4, 8, red);
  if (face) {
    d.rect(x - 2, 37 + y, 4, 6, hex('#f8f4ec'));
    d.rect(x - 1, 38 + y, 2, 2, black); // nœud papillon
    for (const by of [45, 49]) d.set(x, by + y, hex('#ffe070'));
  }
  // bras : une main tient la barre, l'autre salue
  const toward = x < cx ? 1 : x > cx ? -1 : 1;
  d.line(x + toward * 5, 40 + y, x + toward * 11, 37 + y, red);
  d.line(x + toward * 5, 41 + y, x + toward * 11, 38 + y, red);
  d.rect(x + toward * 11, 36 + y, 2, 3, skin);
  d.line(x - toward * 5, 40 + y, x - toward * 11, 31 + y, red);
  d.line(x - toward * 5, 41 + y, x - toward * 11, 32 + y, red);
  d.rect(x - toward * 12, 29 + y, 3, 3, hex('#f8f4ec')); // gant
  // tête, cheveux, haut-de-forme
  d.ellipse(x, 30 + y, 7, 7.5, hex('#8a3a1a'));
  if (face) {
    d.ellipse(x, 31 + y, 5, 6, skin);
    d.rect(x - 3, 29 + y, 2, 2, OUT);
    d.rect(x + 1, 29 + y, 2, 2, OUT);
    d.rect(x - 2, 34 + y, 4, 1, red); // grand sourire
    d.set(x - 3, 33 + y, red);
    d.set(x + 2, 33 + y, red);
  }
  d.rect(x - 7, 22 + y, 14, 2, black);
  d.rect(x - 5, 13 + y, 10, 9, black);
  d.rect(x - 5, 19 + y, 10, 2, red);
  // boa à plumes qui vole
  const boa = [hex('#ff8ad8'), hex('#ffc0ec'), hex('#f060c0')];
  const wave = frame % 2 ? 3 : -3;
  for (let i = 0; i <= 14; i++) {
    const bx = x - 12 + i * 1.7;
    const by = 39 + y + Math.sin(i / 2.2) * 3 + (i < 3 || i > 11 ? wave : 0);
    d.ellipse(bx, by, 2.4, 2.4, boa[i % 3]!);
  }
  d.outline(OUT);

  if (frame === 3) {
    p.blit(d, 0, 0);
    bar();
  } else {
    bar();
    p.blit(d, 0, 0);
  }
  return p;
}

/** Grande fontaine de marbre à trois vasques, liserés dorés et jets d'eau (4 images animées). */
export function fontaine(frame: number): Pix {
  const p = new Pix(64, 96);
  const eau = hex('#4ab4f0');
  const clair = hex('#bfeaff');
  const basin = (cy: number, rx: number, ry: number) => {
    p.ellipse(32, cy + 5, rx, ry, shade(MARBRE, -0.25));
    p.ellipse(32, cy + 2, rx, ry, MARBRE);
    p.ellipse(32, cy, rx, ry, GOLD);
    p.ellipse(32, cy, rx - 2, ry - 1.5, eau);
    p.ellipse(32, cy, rx * 0.55, ry * 0.5, shade(eau, 0.25));
  };
  basin(76, 31, 13);
  p.rect(27, 56, 10, 18, MARBRE);
  p.rect(27, 56, 3, 18, VEINE);
  basin(55, 19, 7);
  p.rect(29, 36, 6, 17, MARBRE);
  p.rect(29, 36, 2, 17, VEINE);
  basin(35, 11, 4.5);
  p.rect(30, 24, 4, 10, GOLD);
  p.ellipse(32, 23, 4, 4, GOLD);
  p.set(31, 21, hex('#fff6c8'));
  p.outline(OUT);
  // jets : un panache au sommet et deux arcs qui retombent dans la grande vasque
  const t = frame / 4;
  for (let i = 0; i < 18; i++) {
    const u = ((i / 18 + t / 4.5) % 1) * 2 - 1;
    for (const [spread, top, base] of [[16, 8, 34], [28, 22, 72]] as const) {
      const jx = 32 + u * spread;
      const jy = 18 + (base - 18) * u * u - (top - 8) * 0.2;
      p.rect(Math.round(jx), Math.round(jy), 2, 2, (i + frame) % 3 ? clair : hex('#ffffff'));
    }
  }
  for (let k = 0; k < 4; k++) p.rect(31, 6 + ((k * 4 + frame) % 14), 2, 3, clair);
  // gouttes qui ruissellent des vasques
  for (const [x, y0] of [[15, 56], [48, 56], [23, 37], [40, 37]] as const)
    for (let k = 0; k < 3; k++) p.rect(x, y0 + ((k * 6 + frame * 2) % 17), 1, 3, clair);
  // projecteurs de couleur dans le bassin
  const lights = ['#ff5ad8', '#ffe070', '#5affc8', '#ffe070'];
  [[8, 76], [20, 83], [44, 83], [56, 76]].forEach(([x, y], i) => p.ellipse(x!, y!, 2, 1.5, hex(lights[(i + frame) % 4]!)));
  return p;
}

/** Tapis rouge des vedettes (128×32), liseré doré. */
export function tapisRouge(): Pix {
  const p = new Pix(128, 32);
  const red = hex('#c01228');
  p.rect(0, 1, 128, 30, GOLD);
  p.rect(0, 4, 128, 24, red);
  p.rect(0, 5, 128, 1, hex('#ff5a6a'));
  p.rect(0, 26, 128, 1, hex('#8a0a1a'));
  for (let x = 2; x < 128; x += 6) {
    p.set(x, 2, hex('#fff6c8'));
    p.set(x, 29, hex('#fff6c8'));
  }
  for (let i = 0; i < 90; i++) p.set((i * 41) % 128, 7 + ((i * 17) % 18), shade(red, i % 2 ? 0.12 : -0.18));
  return p;
}

/** Tapis rond à grande étoile dorée (96×96). */
export function tapisEtoile(): Pix {
  const p = new Pix(96, 96);
  p.ellipse(48, 48, 47, 47, GOLD);
  p.ellipse(48, 48, 44, 44, hex('#1a1450'));
  p.ellipse(48, 48, 39, 39, hex('#2a2078'));
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    p.rect(Math.round(48 + Math.cos(a) * 41.5) - 1, Math.round(48 + Math.sin(a) * 41.5) - 1, 2, 2, hex('#fff6c8'));
  }
  // étoile à cinq branches, remplie par balayage
  const pts = Array.from({ length: 10 }, (_, i) => {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 ? 14 : 34;
    return [48 + Math.cos(a) * r, 50 + Math.sin(a) * r] as const;
  });
  for (let y = 0; y < 96; y++)
    for (let x = 0; x < 96; x++) {
      let inside = false;
      for (let i = 0, j = 9; i < 10; j = i++) {
        const [xi, yi] = pts[i]!;
        const [xj, yj] = pts[j]!;
        if (yi > y + 0.5 !== yj > y + 0.5 && x + 0.5 < ((xj - xi) * (y + 0.5 - yi)) / (yj - yi) + xi) inside = !inside;
      }
      if (inside) p.set(x, y, x < 48 ? GOLD : shade(GOLD, -0.18));
    }
  p.ellipse(48, 50, 7, 7, hex('#e8508a'));
  p.ellipse(46, 48, 2.5, 2.5, hex('#ffa8c8'));
  return p;
}

/** Tapis zèbre (96×64) : une peau rayée, bordée de rose. */
export function tapisZebre(): Pix {
  const p = new Pix(96, 64);
  const skin = new Pix(96, 64);
  const white = hex('#f6f2ee');
  for (const [x, y] of [[14, 10], [82, 10], [14, 54], [82, 54]] as const) {
    skin.ellipse(x, y, 12, 8, white);
    for (let k = -5; k <= 5; k++) skin.line(x + k, y, 48 + k, 32, white);
  }
  skin.ellipse(48, 32, 36, 22, white);
  skin.ellipse(86, 32, 9, 6, white);
  skin.ellipse(10, 32, 8, 4, white);
  // rayures
  const noir = hex('#1a1620');
  for (let y = 0; y < 64; y++)
    for (let x = 0; x < 96; x++) {
      if (!skin.get(x, y)[3]) continue;
      const k = (x + Math.abs(y - 32) * 0.6 + Math.sin(y / 5) * 3) % 12;
      if (k < 4.5 && !(Math.abs(y - 32) < 3 && k > 3)) skin.set(x, y, noir);
    }
  skin.rect(14, 31, 74, 2, noir);
  skin.outline(hex('#ff6ab8'));
  skin.outline(hex('#ff6ab8'));
  skin.outline(OUT);
  p.blit(skin, 0, 0);
  return p;
}
