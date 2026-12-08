// Lieu 4, la ville mafieuse : les trois machines à sous et la décoration (images provisoires).
import { Pix, hex, shade, type RGBA } from './pixels.ts';
import { done, quatre } from './fetes.ts';
import { OUT } from './tables.ts';

const GOLD = hex('#e0b448');
const NOIR = hex('#1c1820');

/** Trois rouleaux décoratifs (motifs fixes : rien n'est tiré). */
function reels(p: Pix, x: number, y: number, cadre: RGBA, draw: ((x: number, y: number) => void)[]): void {
  p.rect(x, y, 18, 13, cadre);
  p.rect(x + 1, y + 1, 16, 11, hex('#241418'));
  draw.forEach((d, i) => {
    p.rect(x + 2 + i * 5, y + 2, 4, 9, hex('#fffbf0'));
    d(x + 2 + i * 5, y + 2);
  });
}

// ---------- « Borsalino » : noire à bandeau rouge, coiffée d'un énorme chapeau mou ----------

function fedora(p: Pix, cx: number, y: number): void {
  // feutre gris clair (il se détache du mur sombre) : calotte pincée, ruban rouge, large bord
  p.ellipse(cx, y + 7, 8.5, 7, hex('#b4aebc'));
  p.rect(cx - 8, y + 7, 16, 5, hex('#b4aebc'));
  p.rect(cx - 1, y, 2, 5, hex('#6a6478'));
  p.ellipse(cx - 4, y + 4, 2, 3, hex('#dcd8e4'));
  p.rect(cx - 8, y + 9, 16, 3, hex('#c4232e'));
  p.ellipse(cx, y + 13, 15, 2.8, hex('#8e8898'));
  p.rect(cx - 12, y + 12, 24, 1, hex('#dcd8e4'));
}

function borsalinoFront(): Pix {
  const p = new Pix(32, 56);
  p.rect(5, 17, 22, 34, NOIR);
  p.rect(5, 17, 3, 34, shade(NOIR, -0.35));
  for (let x = 10; x < 26; x += 3) p.rect(x, 17, 1, 34, shade(NOIR, 0.12)); // rayures de costume
  fedora(p, 16, 2);
  reels(p, 7, 20, GOLD, [
    (x, y) => (p.rect(x, y + 4, 4, 1, NOIR), p.rect(x + 1, y + 2, 2, 2, NOIR)),
    (x, y) => (p.ellipse(x + 2, y + 5, 1.8, 2, hex('#c4232e')), p.set(x + 2, y + 2, hex('#3a8a3a'))),
    (x, y) => (p.rect(x, y + 3, 4, 3, GOLD), p.set(x + 1, y + 4, NOIR)),
  ]);
  // nœud papillon en guise de poignée de façade
  for (let k = 0; k < 5; k++) {
    p.rect(11 + k, 36 + Math.floor(k / 2), 1, 5 - k, hex('#c4232e'));
    p.rect(20 - k, 36 + Math.floor(k / 2), 1, 5 - k, hex('#c4232e'));
  }
  p.rect(15, 37, 2, 3, hex('#8a141e'));
  p.rect(9, 44, 14, 4, hex('#3a343e'));
  p.rect(10, 45, 12, 2, GOLD);
  p.rect(28, 25, 2, 12, GOLD);
  p.ellipse(29, 23, 2.5, 2.5, hex('#c4232e'));
  for (const x of [6, 23]) p.rect(x, 51, 3, 3, GOLD);
  return done(p, 16, 53, 14);
}

function borsalinoSide(): Pix {
  const p = new Pix(32, 56);
  p.rect(9, 17, 15, 34, shade(NOIR, 0.06));
  for (let x = 12; x < 23; x += 3) p.rect(x, 17, 1, 34, shade(NOIR, 0.16));
  fedora(p, 16, 2);
  p.rect(8, 20, 3, 13, GOLD);
  p.rect(9, 21, 1, 11, hex('#241418'));
  p.rect(7, 44, 4, 4, GOLD);
  p.rect(13, 38, 9, 3, hex('#c4232e'));
  p.rect(20, 25, 2, 12, GOLD);
  p.ellipse(21, 23, 2.5, 2.5, hex('#c4232e'));
  for (const x of [10, 20]) p.rect(x, 51, 3, 3, GOLD);
  return done(p, 16, 53, 11);
}

function borsalinoBack(): Pix {
  const p = new Pix(32, 56);
  p.rect(5, 17, 22, 34, shade(NOIR, -0.2));
  fedora(p, 16, 2);
  p.rect(9, 23, 14, 20, shade(NOIR, 0.08));
  for (let y = 26; y < 42; y += 3) p.rect(11, y, 10, 1, shade(NOIR, -0.4));
  p.rect(5, 46, 22, 2, hex('#c4232e'));
  for (const x of [6, 23]) p.rect(x, 51, 3, 3, GOLD);
  return done(p, 16, 53, 14);
}

export const machineBorsalino = (): Pix[] => quatre(borsalinoFront(), borsalinoSide(), borsalinoBack());

// ---------- « Coffre-fort » : un cube d'acier riveté, volant sur la porte, lingots sur le dessus ----------

const STEEL = hex('#7a8494');

function ingot(p: Pix, x: number, y: number): void {
  p.rect(x + 1, y, 7, 2, hex('#ffe38a'));
  p.rect(x, y + 2, 9, 3, GOLD);
  p.rect(x, y + 4, 9, 1, hex('#a87c1c'));
}

function rivets(p: Pix, x0: number, x1: number, y0: number, y1: number): void {
  for (const x of [x0, x1])
    for (let y = y0; y <= y1; y += 7) {
      p.set(x, y, hex('#e8eef8'));
      p.set(x + 1, y + 1, hex('#3a4250'));
    }
}

function wheel(p: Pix, cx: number, cy: number, r: number): void {
  for (let a = 0; a < 6.3; a += 0.05) {
    p.set(cx + Math.cos(a) * r, cy + Math.sin(a) * r, hex('#e8eef8'));
    p.set(cx + Math.cos(a) * (r - 1), cy + Math.sin(a) * (r - 1), hex('#aab4c4'));
  }
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI) / 3;
    p.line(cx - Math.cos(a) * r, cy - Math.sin(a) * r, cx + Math.cos(a) * r, cy + Math.sin(a) * r, hex('#d0d8e4'));
  }
  p.ellipse(cx, cy, 2, 2, GOLD);
}

function safeBody(p: Pix, x: number, w: number): void {
  p.rect(x, 14, w, 37, STEEL);
  p.rect(x, 14, w, 3, shade(STEEL, 0.4));
  p.rect(x, 14, 3, 37, shade(STEEL, -0.25));
  p.rect(x, 47, w, 4, shade(STEEL, -0.35));
}

function coffreFront(): Pix {
  const p = new Pix(32, 56);
  safeBody(p, 2, 28);
  ingot(p, 5, 9);
  ingot(p, 17, 9);
  ingot(p, 11, 4);
  p.rect(5, 18, 22, 28, shade(STEEL, -0.18)); // la porte
  p.rect(6, 19, 20, 26, shade(STEEL, 0.1));
  reels(p, 7, 20, hex('#3a4250'), [
    (x, y) => p.rect(x, y + 3, 4, 3, GOLD),
    (x, y) => p.rect(x, y + 3, 4, 3, hex('#3a9a4a')),
    (x, y) => p.rect(x, y + 3, 4, 3, GOLD),
  ]);
  wheel(p, 16, 39, 6);
  rivets(p, 3, 27, 19, 45);
  for (const x of [3, 25]) p.rect(x, 51, 4, 3, hex('#2a303a'));
  return done(p, 16, 53, 15);
}

function coffreSide(): Pix {
  const p = new Pix(32, 56);
  safeBody(p, 6, 21);
  ingot(p, 8, 9);
  ingot(p, 17, 9);
  ingot(p, 12, 4);
  p.rect(6, 20, 3, 13, hex('#3a4250'));
  p.rect(4, 36, 2, 8, hex('#d0d8e4')); // le volant vu de profil
  p.rect(5, 39, 3, 2, GOLD);
  // gonds de la porte
  for (const y of [22, 40]) p.rect(21, y, 4, 5, shade(STEEL, 0.35));
  rivets(p, 11, 17, 19, 45);
  for (const x of [7, 22]) p.rect(x, 51, 4, 3, hex('#2a303a'));
  return done(p, 16, 53, 12);
}

function coffreBack(): Pix {
  const p = new Pix(32, 56);
  safeBody(p, 2, 28);
  ingot(p, 5, 9);
  ingot(p, 17, 9);
  ingot(p, 11, 4);
  p.rect(7, 20, 18, 24, shade(STEEL, -0.15));
  rivets(p, 3, 27, 19, 45);
  rivets(p, 8, 22, 22, 42);
  for (const x of [3, 25]) p.rect(x, 51, 4, 3, hex('#2a303a'));
  return done(p, 16, 53, 15);
}

export const machineCoffre = (): Pix[] => quatre(coffreFront(), coffreSide(), coffreBack());

// ---------- « La Dolce Vita » : en arche comme un juke-box, ivoire, tubes lumineux ----------

const IVOIRE = hex('#f4e8cc');
const TUBES = ['#ff5a8a', '#ffb03a', '#4ae0a0'];

function arch(p: Pix, cx: number, rx: number, top: number, bottom: number, c: RGBA): void {
  p.ellipse(cx, top + rx, rx, rx, c);
  p.rect(cx - rx, top + rx, rx * 2, bottom - top - rx, c);
}

function dolceBody(p: Pix, cx: number, rx: number): void {
  arch(p, cx, rx, 3, 51, hex('#8a4a22'));
  TUBES.forEach((t, i) => arch(p, cx, rx - 1 - i, 4 + i, 50, hex(t)));
  arch(p, cx, rx - 4, 7, 50, IVOIRE);
}

function dolceFront(): Pix {
  const p = new Pix(32, 56);
  dolceBody(p, 16, 15);
  // soleil couchant
  p.ellipse(16, 16, 6, 6, hex('#ff8a3a'));
  p.rect(9, 17, 14, 6, IVOIRE);
  for (let x = 10; x < 23; x += 3) p.set(x, 9 + Math.abs(x - 16) / 2, hex('#ff8a3a'));
  reels(p, 7, 19, GOLD, [
    (x, y) => (p.rect(x + 1, y + 2, 2, 5, hex('#c4232e')), p.rect(x, y + 3, 4, 3, hex('#c4232e'))),
    (x, y) => (p.rect(x + 2, y + 1, 1, 6, NOIR), p.rect(x, y + 6, 3, 2, NOIR)),
    (x, y) => p.ellipse(x + 2, y + 4, 2, 2.5, hex('#f0d040')),
  ]);
  // grille de haut-parleur
  for (let x = 9; x < 24; x += 2) p.rect(x, 36, 1, 11, hex('#8a4a22'));
  p.rect(8, 34, 16, 2, GOLD);
  p.rect(8, 47, 16, 2, GOLD);
  for (const x of [4, 24]) p.rect(x, 51, 4, 3, GOLD);
  return done(p, 16, 53, 15);
}

function dolceSide(): Pix {
  const p = new Pix(32, 56);
  dolceBody(p, 17, 10);
  p.rect(7, 19, 4, 13, GOLD);
  p.rect(8, 20, 1, 11, hex('#241418'));
  p.rect(7, 34, 4, 2, GOLD);
  for (let y = 20; y < 46; y += 4) p.rect(16, y, 5, 2, hex('#ff8a3a'));
  for (const x of [9, 22]) p.rect(x, 51, 4, 3, GOLD);
  return done(p, 16, 53, 11);
}

function dolceBack(): Pix {
  const p = new Pix(32, 56);
  dolceBody(p, 16, 15);
  arch(p, 16, 9, 10, 46, shade(IVOIRE, -0.2));
  for (let y = 24; y < 44; y += 3) p.rect(10, y, 12, 1, shade(IVOIRE, -0.45));
  for (const x of [4, 24]) p.rect(x, 51, 4, 3, GOLD);
  return done(p, 16, 53, 15);
}

export const machineDolce = (): Pix[] => quatre(dolceFront(), dolceSide(), dolceBack());

// ---------- Décoration ----------

/** Peinture classe : un portrait de « parrain » au chapeau, grand cadre doré, chevalet en acajou. */
export function peintureClasse(): Pix {
  const p = new Pix(32, 56);
  const wood = hex('#6a2416');
  p.line(7, 53, 13, 4, wood);
  p.line(8, 53, 14, 4, wood);
  p.line(25, 53, 19, 4, wood);
  p.line(24, 53, 18, 4, wood);
  p.rect(5, 37, 22, 3, shade(wood, 0.2));
  // cadre sculpté
  p.rect(3, 6, 26, 31, hex('#a87c1c'));
  p.rect(4, 7, 24, 29, GOLD);
  p.rect(6, 9, 20, 25, hex('#a87c1c'));
  p.rect(7, 10, 18, 23, hex('#243a30'));
  for (const [x, y] of [[3, 6], [27, 6], [3, 35], [27, 35], [15, 5], [15, 36]] as const) p.rect(x, y, 2, 2, hex('#ffe38a'));
  // le portrait
  p.rect(9, 26, 14, 7, hex('#18141c'));
  p.rect(15, 26, 2, 6, hex('#f4f0e6'));
  p.rect(15, 27, 2, 3, hex('#c4232e'));
  p.ellipse(16, 21, 4, 5, hex('#e8b890'));
  p.rect(13, 22, 6, 2, hex('#2a1a14'));
  p.set(14, 20, NOIR);
  p.set(17, 20, NOIR);
  p.rect(12, 12, 8, 6, NOIR);
  p.rect(10, 17, 12, 2, NOIR);
  p.rect(12, 16, 8, 1, hex('#c4232e'));
  return done(p, 16, 53, 12);
}

/** Lustre en cristal à bougies (suspendu). */
export function lustre(): Pix {
  const p = new Pix(48, 48);
  const brass = hex('#c99a30');
  p.rect(23, 0, 2, 14, brass);
  for (let y = 2; y < 12; y += 4) p.rect(22, y, 4, 2, shade(brass, 0.3));
  p.ellipse(24, 17, 4, 5, brass);
  // bras et bougies
  for (const [x, y] of [[6, 22], [14, 27], [34, 27], [42, 22]] as const) {
    p.line(24, 20, x + (x < 24 ? 4 : -4), y + 6, brass);
    p.line(x + (x < 24 ? 4 : -4), y + 6, x, y + 1, brass);
    p.ellipse(x, y + 1, 3.5, 1.5, brass);
    p.rect(x - 1, y - 6, 3, 7, hex('#f8f2e0'));
    p.ellipse(x + 0.5, y - 8, 1.8, 2.8, hex('#ffc84a'));
    p.set(x, y - 8, hex('#fff6c8'));
  }
  p.rect(23, 20, 2, 12, brass);
  p.ellipse(24, 33, 6, 2.5, brass);
  p.outline(OUT);
  // pampilles de cristal
  const crystal = hex('#cfeaff');
  for (const [x, y, n] of [[6, 25, 5], [10, 28, 3], [14, 30, 6], [19, 35, 5], [24, 36, 9], [29, 35, 5], [34, 30, 6], [38, 28, 3], [42, 25, 5]] as const) {
    p.rect(x, y, 1, n, crystal);
    p.rect(x - 1, y + n, 3, 2, crystal);
    p.set(x, y + n, hex('#ffffff'));
  }
  return p;
}

/** Le coin fumeur : cendrier sur pied, paravent et panneau. `w` × `h` en pixels (sol compris). */
function smokingCorner(w: number, h: number): Pix {
  const p = new Pix(w, h + 8);
  const cx = w / 2;
  const cy = h / 2 + 4;
  const brass = hex('#c99a30');
  // paravent dans le coin du fond à gauche
  for (let i = 0; i < 3; i++) {
    const x = 2 + i * 8;
    const y = i === 1 ? 5 : 2;
    p.rect(x, y, 8, 26, hex('#5a1a22'));
    p.rect(x + 1, y + 1, 6, 24, hex('#8a2834'));
    p.rect(x + 3, y + 4, 2, 18, hex('#b8444e'));
    p.rect(x, y, 8, 1, brass);
    p.rect(x + 1, y + 26, 2, 3, brass);
  }
  // panneau « cigarette » dans le coin du fond à droite
  p.rect(w - 12, 14, 2, 16, brass);
  p.rect(w - 22, 1, 22 - 2, 14, hex('#18141c'));
  p.rect(w - 21, 2, 18, 12, hex('#f4f0e6'));
  p.rect(w - 19, 8, 11, 3, hex('#d8d0c0'));
  p.rect(w - 8, 8, 4, 3, hex('#e8923a'));
  for (const [x, y] of [[18, 6], [17, 5], [18, 4], [19, 3]] as const) p.set(w - x, y, hex('#8a8a94'));
  // cendrier sur pied au milieu
  p.ellipse(cx, cy + 8, 8, 3, shade(brass, -0.3));
  p.rect(cx - 1, cy - 8, 3, 16, brass);
  p.rect(cx - 1, cy - 8, 1, 16, shade(brass, 0.5));
  p.ellipse(cx, cy - 9, 10, 4, shade(brass, -0.2));
  p.ellipse(cx, cy - 10, 8.5, 3, hex('#4a4450'));
  p.rect(cx - 5, cy - 12, 8, 2, hex('#f4f0e6'));
  p.rect(cx + 3, cy - 12, 2, 2, hex('#ff7a2a'));
  p.rect(cx - 1, cy - 11, 7, 2, hex('#9a6a3a')); // un cigare
  p.outline(OUT);
  // volutes de fumée
  for (const [x, y, r] of [[cx + 4, cy - 17, 2], [cx + 1, cy - 22, 2.5], [cx + 5, cy - 28, 3]] as const) p.ellipse(x, y, r, r, [220, 220, 230, 150]);
  return p;
}
export const coinFumeurH = (): Pix => smokingCorner(96, 64);
export const coinFumeurV = (): Pix => smokingCorner(64, 96);

/** Le sol du coin fumeur (96×64) : carrelage noir et blanc cerclé de laiton, pour le reconnaître de loin. */
export function coinFumeurSol(): Pix {
  const p = new Pix(96, 64);
  p.rect(0, 0, 96, 64, hex('#c99a30'));
  p.rect(2, 2, 92, 60, hex('#18141c'));
  for (let y = 0; y < 7; y++)
    for (let x = 0; x < 11; x++) p.rect(4 + x * 8, 4 + y * 8, 8, 8, (x + y) % 2 ? hex('#34303a') : hex('#b8b0a4'));
  return p;
}

/** Grand tapis persan bordeaux (128×64). */
export function tapisBordeaux(): Pix {
  const p = new Pix(128, 64);
  const red = hex('#7a1428');
  // franges aux deux bouts
  for (let y = 4; y < 60; y += 3) {
    p.rect(0, y, 6, 1, hex('#e8d8b0'));
    p.rect(122, y, 6, 1, hex('#e8d8b0'));
  }
  p.rect(5, 2, 118, 60, hex('#e0b448'));
  p.rect(7, 4, 114, 56, hex('#1e2a4a'));
  for (let x = 11; x < 118; x += 8) for (const y of [7, 55]) p.rect(x, y, 3, 3, hex('#e0b448'));
  for (let y = 13; y < 52; y += 8) for (const x of [10, 115]) p.rect(x, y, 3, 3, hex('#e0b448'));
  p.rect(15, 12, 98, 40, hex('#e8d8b0'));
  p.rect(17, 14, 94, 36, red);
  const diamond = (cx: number, cy: number, r: number, c: RGBA) => {
    for (let y = -r; y <= r; y++) p.rect(cx - (r - Math.abs(y)), cy + y, 2 * (r - Math.abs(y)) + 1, 1, c);
  };
  diamond(64, 32, 16, hex('#e0b448'));
  diamond(64, 32, 13, hex('#1e2a4a'));
  diamond(64, 32, 8, hex('#e8d8b0'));
  diamond(64, 32, 5, red);
  for (const x of [32, 96]) {
    diamond(x, 32, 9, hex('#e8a848'));
    diamond(x, 32, 6, hex('#1e2a4a'));
    diamond(x, 32, 2, hex('#e8d8b0'));
  }
  for (const [x, y] of [[22, 18], [106, 18], [22, 46], [106, 46], [48, 18], [80, 18], [48, 46], [80, 46]] as const) diamond(x, y, 3, hex('#e0b448'));
  return p;
}

/** Peau d'ours (96×64) : la tête à gauche, les quatre pattes écartées. */
export function tapisOurs(): Pix {
  const p = new Pix(96, 64);
  const fur = hex('#8a5a30');
  const dark = shade(fur, -0.3);
  // pattes
  for (const [x, y] of [[26, 9], [80, 9], [26, 55], [80, 55]] as const) {
    p.ellipse(x, y, 10, 7, fur);
    p.line(x, y, 52, 32, fur);
    for (let k = -3; k <= 3; k++) p.line(x + k, y, 52 + k * 2, 32, fur);
    for (const dx of [-5, 0, 5]) p.rect(x + dx - 1, y + (y < 32 ? -6 : 5), 2, 2, hex('#f4ecd8'));
  }
  p.ellipse(55, 32, 29, 19, fur);
  p.ellipse(55, 32, 20, 12, shade(fur, 0.14));
  p.ellipse(85, 32, 6, 4, fur); // petite queue
  for (let x = 40; x < 76; x += 5) for (let y = 22; y < 44; y += 6) p.set(x + (y % 5), y, dark);
  // tête avec oreilles, yeux et museau
  p.ellipse(20, 22, 5, 5, dark);
  p.ellipse(20, 42, 5, 5, dark);
  p.ellipse(19, 32, 13, 12, fur);
  p.ellipse(8, 32, 7, 6, hex('#c89a6a'));
  p.ellipse(4, 32, 2.5, 3, NOIR);
  p.rect(14, 27, 3, 3, NOIR);
  p.rect(14, 35, 3, 3, NOIR);
  p.outline(OUT);
  return p;
}
