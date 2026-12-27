// Décor des lieux 3 à 5 (images provisoires, générées par npm run art).
import { Pix, hex, shade } from './pixels.ts';

let seed = 4321;
function rnd(): number {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 2 ** 32;
}
const OUT = hex('#140c18');

// ---------- Outils communs ----------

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

// ---------- Lieu 5 : Las Vegas ----------

/** Sol de casino de luxe : marbre ivoire en damier, bande de moquette rouge au centre, filets d'or ; variantes : jeton perdu, paillettes. */
export function vegasFloor(variant: number): Pix {
  seed = 1901 + variant * 31;
  const p = new Pix(32, 32);
  const marbre = hex('#f4ecd8');
  const marbre2 = hex('#e6dcc2');
  p.rect(0, 0, 32, 32, marbre);
  p.rect(0, 0, 16, 16, marbre2);
  p.rect(16, 16, 16, 16, marbre2);
  // veines du marbre
  for (let i = 0; i < 14; i++) p.set(Math.floor(rnd() * 32), Math.floor(rnd() * 32), hex('#d4c8a8'));
  // moquette rouge au centre, cernée d'or
  p.rect(10, 10, 12, 12, hex('#f0bc3a'));
  p.rect(11, 11, 10, 10, hex('#b01a2e'));
  p.rect(15, 13, 2, 6, hex('#f0bc3a'));
  p.rect(13, 15, 6, 2, hex('#f0bc3a'));
  // filets d'or sur les bords de la case
  p.rect(0, 0, 32, 1, hex('#e8c860'));
  p.rect(0, 0, 1, 32, hex('#e8c860'));
  if (variant === 1) {
    p.ellipse(22, 29, 3, 1.5, hex('#e83a3a'));
    p.ellipse(22, 28, 3, 1.5, hex('#ff6a6a'));
    p.rect(21, 28, 3, 1, hex('#ffffff'));
  }
  if (variant === 2) for (let i = 0; i < 8; i++) p.set(Math.floor(rnd() * 32), Math.floor(rnd() * 32), hex('#ffffff'));
  return p;
}

/** Mur de casino de luxe : lambris ivoire et dorures, panneaux de velours rouge, ampoules dorées. */
export function vegasWall(): Pix {
  const p = new Pix(32, 32);
  p.rect(0, 0, 32, 32, hex('#f2e8d0'));
  // corniche dorée avec ampoules
  p.rect(0, 0, 32, 4, hex('#d8a834'));
  p.rect(0, 0, 32, 1, hex('#fff2b0'));
  for (let x = 2; x < 32; x += 4) p.rect(x, 1, 2, 2, hex('#ffffff'));
  // deux panneaux de velours rouge cadrés d'or
  for (const x of [2, 18]) {
    p.rect(x, 7, 12, 12, hex('#d8a834'));
    p.rect(x + 1, 8, 10, 10, hex('#a8142a'));
    p.rect(x + 2, 9, 8, 1, hex('#d8384a'));
    p.rect(x + 5, 12, 2, 4, hex('#f0bc3a'));
  }
  // lambris bas : blanc et or
  p.rect(0, 21, 32, 2, hex('#d8a834'));
  p.rect(0, 23, 32, 9, hex('#faf4e6'));
  for (let x = 2; x < 32; x += 8) p.rect(x, 25, 4, 5, hex('#e6dcc2'));
  p.rect(0, 22, 32, 1, hex('#fff2b0'));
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

// ---------- Zone de mariage (lieu 5) : pupitre, dix-huit chaises et une allée ----------
// L'image de la zone ne porte que le pupitre ; chaque chaise est une petite image à part (le jeu la pose sur sa case),
// pour qu'un invité assis passe devant la chaise du rang de devant et derrière le dossier de la sienne.

const CHAISE = { bois: hex('#f4f0ea'), ombre: hex('#c4bcb4'), coussin: hex('#c0304a'), ruban: hex('#ff9ac0') };

/** Une chaise blanche, pied avant en (x, y). Elle regarde vers « vers » : 0 = le haut, puis dans le sens des aiguilles. */
function chaiseMariage(p: Pix, x: number, y: number, vers: number): void {
  const { bois, ombre, coussin, ruban } = CHAISE;
  p.ellipse(x, y, 7, 2, [0, 0, 0, 70]);
  for (const dx of [-5, 4]) p.rect(x + dx, y - 6, 2, 6, ombre);
  p.rect(x - 6, y - 10, 12, 4, coussin);
  p.rect(x - 6, y - 7, 12, 1, ombre);
  if (vers === 0) {
    // de dos : le dossier (bas, pour qu'on voie les épaules de l'invité assis) cache l'assise, avec son nœud rose
    p.rect(x - 6, y - 17, 12, 10, bois);
    p.rect(x - 3, y - 15, 6, 3, ombre);
    p.rect(x - 6, y - 11, 12, 2, ruban);
    p.rect(x - 1, y - 12, 2, 4, shade(ruban, -0.25));
  } else if (vers === 2) {
    p.rect(x - 6, y - 21, 12, 12, bois);
    p.rect(x - 4, y - 19, 8, 7, coussin);
  } else {
    // de profil : le dossier est du côté opposé à celui où l'on regarde
    const dos = vers === 1 ? x - 7 : x + 4;
    p.rect(dos, y - 22, 3, 16, bois);
    p.rect(dos, y - 12, 3, 2, ruban);
  }
}

/** Le pupitre du prêtre : bois clair, croisillon de fleurs et grand livre ouvert. */
function pupitre(p: Pix, x: number, y: number, vers: number): void {
  const bois = hex('#9a5a2a');
  p.ellipse(x, y, 11, 3, [0, 0, 0, 80]);
  p.rect(x - 9, y - 3, 18, 3, shade(bois, -0.3));
  p.rect(x - 6, y - 18, 12, 15, bois);
  p.rect(x - 6, y - 18, 3, 15, shade(bois, 0.2));
  p.rect(x - 10, y - 23, 20, 5, shade(bois, 0.12));
  p.rect(x - 8, y - 27, 16, 5, hex('#fffaf0'));
  p.rect(x, y - 27, 1, 5, hex('#a89a80'));
  for (let k = 0; k < 3; k++) {
    p.rect(x - 6, y - 26 + k * 1.5, 4, 1, hex('#b8ac98'));
    p.rect(x + 2, y - 26 + k * 1.5, 4, 1, hex('#b8ac98'));
  }
  // cœur sur le devant (visible quand le pupitre fait face à la salle)
  if (vers !== 0) return;
  p.rect(x - 3, y - 13, 2, 2, hex('#ffd04a'));
  p.rect(x + 1, y - 13, 2, 2, hex('#ffd04a'));
  p.rect(x - 3, y - 11, 6, 2, hex('#ffd04a'));
  p.rect(x - 1, y - 9, 2, 1, hex('#ffd04a'));
}

/** Taille du corps de la zone (cases T, rotation 0) : 8 × 5 petites cases ; le pupitre est sur la première rangée. */
const ZW = 128;
const ZH = 80;

/** rot 0 : le pupitre au fond, au milieu ; puis un quart de tour à chaque fois. 20 px de marge en haut (le livre). */
export function mariage(rot: number): Pix {
  const [lw, lh] = rot % 2 ? [ZH, ZW] : [ZW, ZH];
  const p = new Pix(lw, lh + 20);
  let [x, y] = [64, 8];
  let [w, h] = [ZW, ZH];
  for (let i = 0; i < rot; i++) {
    [x, y] = [h - y, x];
    [w, h] = [h, w];
  }
  pupitre(p, Math.round(x), Math.round(y) + 20, rot);
  p.outline(OUT);
  return p;
}

/** Vignette de la boutique : l'autel seul (le pupitre et son livre), agrandi deux fois pour bien le voir. */
export function mariageVignette(): Pix {
  const p = new Pix(26, 30);
  pupitre(p, 13, 28, 0);
  p.outline(OUT);
  const g = new Pix(p.w * 2, p.h * 2);
  for (let y = 0; y < p.h; y++)
    for (let x = 0; x < p.w; x++) {
      const c = p.get(x, y);
      if (c[3]) for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) g.set(x * 2 + dx, y * 2 + dy, c);
    }
  return g;
}

/** Une chaise seule (rot : sens de la zone). Le pied est en (9, 24) : le jeu le pose 4 px sous le milieu de sa case. */
export function chaiseSeule(rot: number): Pix {
  const p = new Pix(18, 28);
  chaiseMariage(p, 9, 24, rot);
  p.outline(OUT);
  return p;
}

/** L'allée rouge semée de pétales, posée au sol (tourne avec la zone) : devant le pupitre, puis entre les chaises. */
export function mariageAllee(): Pix {
  const p = new Pix(ZW, ZH);
  const rouge = hex('#a8243a');
  const or = hex('#e8c25a');
  p.rect(36, 18, 56, 14, rouge);
  p.rect(50, 30, 28, 50, rouge);
  for (const x of [50, 76]) p.rect(x, 32, 2, 48, or);
  p.rect(36, 18, 56, 2, or);
  p.rect(36, 30, 14, 2, or);
  p.rect(78, 30, 14, 2, or);
  for (const [x, y] of [[57, 37], [66, 45], [60, 54], [68, 62], [56, 68], [64, 75], [44, 23], [80, 25], [62, 24]] as const) {
    p.rect(x, y, 2, 2, hex('#ffd8e4'));
    p.set(x + 2, y + 1, hex('#ff9ac0'));
  }
  return p;
}
