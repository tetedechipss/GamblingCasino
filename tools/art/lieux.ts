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

// ---------- Zone de mariage (lieu 5) : pupitre, huit chaises et une allée ----------

const CHAISE = { bois: hex('#f4f0ea'), ombre: hex('#c4bcb4'), coussin: hex('#c0304a'), ruban: hex('#ff9ac0') };

/** Une chaise blanche, pied avant en (x, y). Elle regarde vers « vers » : 0 = le haut, puis dans le sens des aiguilles. */
function chaiseMariage(p: Pix, x: number, y: number, vers: number): void {
  const { bois, ombre, coussin, ruban } = CHAISE;
  p.ellipse(x, y, 7, 2, [0, 0, 0, 70]);
  for (const dx of [-5, 4]) p.rect(x + dx, y - 6, 2, 6, ombre);
  p.rect(x - 6, y - 10, 12, 4, coussin);
  p.rect(x - 6, y - 7, 12, 1, ombre);
  if (vers === 0) {
    // de dos : le dossier cache l'assise, avec son nœud rose
    p.rect(x - 6, y - 20, 12, 13, bois);
    p.rect(x - 3, y - 18, 6, 6, ombre);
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

/** rot 0 : pupitre au fond, chaises vues de dos ; puis un quart de tour à chaque fois. */
export function mariage(rot: number): Pix {
  const [lw, lh] = rot % 2 ? [80, 96] : [96, 80];
  const p = new Pix(lw, lh + 20);
  const tourner = (x: number, y: number): [number, number] => {
    let w = 96;
    let h = 80;
    for (let i = 0; i < rot; i++) {
      [x, y] = [h - y, x];
      [w, h] = [h, w];
    }
    return [Math.round(x), Math.round(y)];
  };
  const meubles: { x: number; y: number; autel: boolean }[] = [];
  const [ax, ay] = tourner(48, 12);
  meubles.push({ x: ax, y: ay, autel: true });
  for (const cx of [8, 24, 72, 88])
    for (const cy of [44, 68]) {
      const [x, y] = tourner(cx, cy);
      meubles.push({ x, y, autel: false });
    }
  // du fond vers l'avant ; les pieds sont un peu sous le centre de leur place
  for (const m of meubles.sort((a, b) => a.y - b.y)) {
    if (m.autel) pupitre(p, m.x, m.y + 16 + 4, rot);
    else chaiseMariage(p, m.x, m.y + 16 + 8, rot);
  }
  p.outline(OUT);
  return p;
}

/** L'allée rouge semée de pétales, posée au sol (tourne avec la zone). */
export function mariageAllee(): Pix {
  const p = new Pix(96, 80);
  const rouge = hex('#a8243a');
  const or = hex('#e8c25a');
  p.rect(30, 2, 36, 16, rouge);
  p.rect(36, 16, 24, 64, rouge);
  for (const x of [36, 58]) p.rect(x, 18, 2, 62, or);
  p.rect(30, 2, 36, 2, or);
  p.rect(30, 16, 8, 2, or);
  p.rect(58, 16, 8, 2, or);
  for (const [x, y] of [[43, 27], [52, 35], [46, 46], [54, 55], [42, 62], [50, 72], [45, 21], [53, 68]] as const) {
    p.rect(x, y, 2, 2, hex('#ffd8e4'));
    p.set(x + 2, y + 1, hex('#ff9ac0'));
  }
  return p;
}
