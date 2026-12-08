// Décor et équipements de la cave (images provisoires).
import { Pix, hex, shade } from './pixels.ts';

let seed = 1234;
function rnd(): number {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 2 ** 32;
}

const OUT = hex('#140c18');

export function floorTile(variant: number): Pix {
  seed = 99 + variant * 31;
  const p = new Pix(32, 32);
  const base = hex('#3a3238');
  p.rect(0, 0, 32, 32, base);
  // dalles de béton 16×16 avec joints
  for (let y = 0; y < 32; y++)
    for (let x = 0; x < 32; x++) {
      const n = rnd();
      if (n < 0.12) p.set(x, y, shade(base, 0.06));
      else if (n < 0.22) p.set(x, y, shade(base, -0.08));
    }
  p.rect(0, 15, 32, 1, shade(base, -0.25));
  p.rect(15, 0, 1, 32, shade(base, -0.25));
  p.rect(0, 16, 32, 1, shade(base, 0.08));
  p.rect(16, 0, 1, 32, shade(base, 0.08));
  if (variant === 1) {
    // fissure
    let x = 4, y = 20;
    for (let i = 0; i < 9; i++) {
      p.set(x, y, shade(base, -0.4));
      x += 1;
      y += rnd() < 0.5 ? 1 : 0;
    }
  }
  if (variant === 2) {
    // flaque
    p.ellipse(22, 24, 5, 2.5, hex('#2c3640'));
    p.set(20, 23, hex('#4a5866'));
  }
  return p;
}

export function brickWall(): Pix {
  seed = 7;
  const p = new Pix(32, 32);
  const mortar = hex('#2a1e22');
  p.rect(0, 0, 32, 32, mortar);
  const bricks = [hex('#7a3b2e'), hex('#6b3328'), hex('#843f30'), hex('#5e2d24')];
  for (let row = 0; row < 4; row++) {
    const off = row % 2 === 0 ? 0 : -8;
    for (let col = -1; col < 3; col++) {
      const x = off + col * 16;
      const c = bricks[Math.floor(rnd() * bricks.length)]!;
      p.rect(x + 1, row * 8 + 1, 14, 6, c);
      p.rect(x + 1, row * 8 + 1, 14, 1, shade(c, 0.15));
      p.rect(x + 1, row * 8 + 6, 14, 1, shade(c, -0.2));
    }
  }
  return p;
}

export function wallTop(): Pix {
  const p = new Pix(32, 32);
  const c = hex('#1e1620');
  p.rect(0, 0, 32, 32, c);
  for (let i = 0; i < 32; i += 8) p.rect(i, 0, 1, 32, shade(c, 0.06));
  return p;
}

export function wallTopEdge(): Pix {
  // haut du mur du fond (tranche visible)
  const p = new Pix(32, 32);
  p.rect(0, 0, 32, 32, hex('#1e1620'));
  p.rect(0, 26, 32, 6, hex('#4a3a3e'));
  p.rect(0, 26, 32, 1, hex('#6a5a5c'));
  return p;
}

export function doorway(): Pix {
  const p = new Pix(32, 32);
  p.rect(0, 0, 32, 32, hex('#241c22'));
  p.rect(2, 0, 28, 32, hex('#2e2a30'));
  // paillasson
  p.rect(5, 6, 22, 14, hex('#6b4a2a'));
  p.rect(6, 7, 20, 12, hex('#7d5a34'));
  for (let x = 7; x < 26; x += 2) p.rect(x, 8, 1, 10, hex('#6b4a2a'));
  return p;
}

export function pipeH(): Pix {
  const p = new Pix(32, 8);
  const c = hex('#6e7a80');
  p.rect(0, 1, 32, 6, c);
  p.rect(0, 2, 32, 1, shade(c, 0.35));
  p.rect(0, 5, 32, 1, shade(c, -0.3));
  p.rect(12, 0, 3, 8, shade(c, -0.15)); // collier
  p.rect(12, 0, 3, 1, shade(c, 0.2));
  p.set(20, 4, hex('#a65a2a')); // rouille
  p.set(21, 4, hex('#8a4a22'));
  return p;
}

export function pipeV(): Pix {
  const p = new Pix(8, 32);
  const c = hex('#6e7a80');
  p.rect(1, 0, 6, 32, c);
  p.rect(2, 0, 1, 32, shade(c, 0.35));
  p.rect(5, 0, 1, 32, shade(c, -0.3));
  p.rect(0, 20, 8, 3, shade(c, -0.15));
  return p;
}

export function bulb(): Pix {
  const p = new Pix(8, 20);
  p.rect(3, 0, 1, 10, hex('#222222'));
  p.rect(2, 10, 3, 2, hex('#444444'));
  p.ellipse(3.5, 15, 3, 3.5, hex('#ffe9a0'));
  p.set(2, 14, hex('#ffffff'));
  return p;
}

export function shadow(): Pix {
  const p = new Pix(20, 8);
  p.ellipse(10, 4, 9, 3.5, [0, 0, 0, 90]);
  return p;
}

// ---------- Argent ----------

export function coin(): Pix {
  const p = new Pix(8, 8);
  p.ellipse(4, 4, 3.5, 3.5, hex('#e8b84a'));
  p.ellipse(4, 4, 2.2, 2.2, hex('#f8d870'));
  p.set(3, 3, hex('#fff6c8'));
  p.outline(OUT);
  return p;
}

export function pile(size: 1 | 2 | 3): Pix {
  const p = new Pix(16, 16);
  const gold = hex('#e8b84a');
  const stacks = size === 1 ? [[8, 1]] : size === 2 ? [[5, 2], [10, 1]] : [[4, 3], [8, 4], [12, 2]];
  for (const [x, n] of stacks) {
    for (let i = 0; i < n!; i++) {
      const y = 13 - i * 2;
      p.rect(x! - 3, y - 1, 6, 2, gold);
      p.rect(x! - 3, y - 1, 6, 1, hex('#f8d870'));
      p.set(x! - 3, y, shade(gold, -0.3));
    }
  }
  if (size === 3) p.rect(2, 2, 4, 3, hex('#5aa04a')); // billet
  p.outline(OUT);
  return p;
}

/** Petite bulle avec un verre : le client a soif. */
export function drinkIcon(): Pix {
  const p = new Pix(16, 16);
  p.ellipse(8, 7, 7, 6.5, hex('#fffbea'));
  p.rect(6, 13, 3, 2, hex('#fffbea'));
  // verre à cocktail
  p.rect(5, 3, 7, 1, hex('#9ad8f0'));
  p.line(5, 4, 8, 7, hex('#9ad8f0'));
  p.line(11, 4, 8, 7, hex('#9ad8f0'));
  p.rect(6, 4, 5, 1, hex('#f0607a'));
  p.rect(7, 5, 3, 1, hex('#f0607a'));
  p.rect(8, 7, 1, 3, hex('#9ad8f0'));
  p.rect(6, 10, 5, 1, hex('#9ad8f0'));
  p.set(11, 2, hex('#7ad870'));
  p.set(12, 1, hex('#7ad870'));
  p.outline(OUT);
  return p;
}

/** Clé et étincelle : machine en panne. */
export function brokenIcon(): Pix {
  const p = new Pix(16, 16);
  p.ellipse(8, 8, 7.5, 7.5, hex('#ffd84a'));
  p.ellipse(8, 8, 6, 6, hex('#2a1e22'));
  // clé plate en diagonale
  const steel = hex('#c8ccd4');
  p.line(4, 12, 11, 5, steel);
  p.line(5, 12, 12, 5, steel);
  p.ellipse(11.5, 4.5, 2, 2, steel);
  p.set(12, 4, hex('#2a1e22'));
  p.rect(3, 11, 2, 2, steel);
  p.outline(OUT);
  return p;
}

export function appIcon(size: number): Pix {
  const p = new Pix(size, size);
  const u = size / 16;
  p.rect(0, 0, size, size, hex('#1e1620'));
  // gros $ en pixels
  const glyph = [
    '......##......',
    '....######....',
    '...##.##.##...',
    '...##.##......',
    '....#####.....',
    '......#####...',
    '......##.##...',
    '...##.##.##...',
    '....######....',
    '......##......',
  ];
  glyph.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      if (ch === '#') p.rect(Math.round((x + 1) * u), Math.round((y + 3) * u), Math.ceil(u), Math.ceil(u), hex('#f8d870'));
    }),
  );
  return p;
}

// ---------- Tabouret, place du croupier, panneau ----------

export function stool(): Pix {
  // Tabouret bas vu de 3/4 : coussin rond, pied chromé court, socle.
  const p = new Pix(32, 32);
  p.ellipse(16, 28, 8, 2.5, [0, 0, 0, 90]);
  p.ellipse(16, 27, 6, 2, hex('#5a5e66'));
  p.rect(15, 22, 3, 5, hex('#9aa0a8'));
  p.rect(15, 22, 1, 5, hex('#d0d4da'));
  p.ellipse(16, 21, 9, 3.5, hex('#7a1e2a'));
  p.ellipse(16, 19, 9, 3.5, hex('#b0283a'));
  p.ellipse(14, 18, 4, 1.5, hex('#d84a5a'));
  p.outline(OUT);
  return p;
}

export function dealerMat(): Pix {
  // Petit tapis (une demi-case de profondeur) qui indique où s'assoit le croupier.
  const p = new Pix(32, 16);
  const felt = hex('#1f6a44');
  p.rect(1, 1, 30, 14, shade(felt, -0.35));
  p.rect(2, 2, 28, 12, felt);
  p.rect(2, 2, 28, 1, shade(felt, 0.2));
  for (let x = 3; x < 30; x += 3) {
    p.set(x, 3, hex('#e8b84a'));
    p.set(x, 12, hex('#e8b84a'));
  }
  // pique stylisé
  const g = hex('#f4f0e6');
  p.rect(15, 5, 2, 6, g);
  p.rect(13, 7, 6, 2, g);
  p.rect(14, 6, 4, 1, g);
  return p;
}

export function rockTile(): Pix {
  // Roche / mur condamné d'une cave voisine pas encore achetée.
  seed = 4242;
  const p = new Pix(32, 32);
  const base = hex('#221a24');
  p.rect(0, 0, 32, 32, base);
  for (let i = 0; i < 6; i++) {
    const x = Math.floor(rnd() * 28) + 2;
    const y = Math.floor(rnd() * 28) + 2;
    p.ellipse(x, y, 3 + rnd() * 3, 2 + rnd() * 2, shade(base, 0.08));
    p.set(x - 1, y - 1, shade(base, 0.18));
  }
  return p;
}

// ---------- Décoration (objets debout : le bas de l'image = le sol) ----------

function groundShadow(p: Pix, cx: number, cy: number, rx: number): void {
  p.ellipse(cx, cy, rx, 3, [0, 0, 0, 80]);
}

function bottle(p: Pix, x: number, y: number, color: string): void {
  p.rect(x, y + 3, 3, 6, hex(color));
  p.rect(x + 1, y, 1, 3, hex(color));
  p.set(x, y + 4, hex('#ffffff', 120));
}

export function barFront(): Pix {
  const p = new Pix(96, 56);
  groundShadow(p, 48, 52, 46);
  const wood = hex('#6b3f22');
  // étagère du fond avec bouteilles
  p.rect(6, 2, 84, 16, hex('#3a2416'));
  p.rect(6, 11, 84, 2, hex('#5a3a22'));
  const colors = ['#3aa84a', '#c4373b', '#e8b84a', '#7a5ab0', '#2f62c4', '#d8d0b0'];
  for (let i = 0; i < 12; i++) bottle(p, 10 + i * 6.5, 2, colors[i % colors.length]!);
  // comptoir
  p.rect(2, 20, 92, 30, wood);
  p.rect(2, 18, 92, 5, shade(wood, 0.25));
  p.rect(2, 18, 92, 1, shade(wood, 0.45));
  for (let x = 10; x < 92; x += 14) p.rect(x, 26, 1, 22, shade(wood, -0.25));
  p.rect(2, 46, 92, 4, shade(wood, -0.35));
  // deux verres et un torchon
  p.rect(30, 14, 3, 5, hex('#cfe8f0'));
  p.rect(36, 15, 3, 4, hex('#cfe8f0'));
  p.rect(60, 16, 8, 3, hex('#f4f0e6'));
  p.outline(OUT);
  return p;
}

export function barSide(): Pix {
  const p = new Pix(32, 108);
  groundShadow(p, 16, 104, 14);
  const wood = hex('#6b3f22');
  p.rect(18, 4, 10, 96, hex('#3a2416'));
  for (let i = 0; i < 8; i++) bottle(p, 21, 8 + i * 11, ['#3aa84a', '#c4373b', '#e8b84a', '#7a5ab0'][i % 4]!);
  p.rect(4, 8, 14, 94, wood);
  p.rect(4, 8, 4, 94, shade(wood, 0.25));
  for (let y = 18; y < 100; y += 14) p.rect(8, y, 10, 1, shade(wood, -0.25));
  p.rect(5, 40, 3, 5, hex('#cfe8f0'));
  p.outline(OUT);
  return p;
}

// ---------- Arrière-salle de bar ----------

export function barFloorTile(variant: number): Pix {
  // parquet chaud en longues lames (raccords décalés, joints discrets)
  seed = 501 + variant * 17;
  const p = new Pix(32, 32);
  const woods = [hex('#6a4630'), hex('#704a32'), hex('#64422c')];
  for (let row = 0; row < 4; row++) {
    const c = woods[(row + variant) % woods.length]!;
    p.rect(0, row * 8, 32, 8, c);
    p.rect(0, row * 8, 32, 1, shade(c, 0.1));
    p.rect(0, row * 8 + 7, 32, 1, shade(c, -0.28));
    const joint = (row * 13 + 5) % 32;
    p.rect(joint, row * 8 + 1, 1, 6, shade(c, -0.18));
    // veines du bois
    for (let i = 0; i < 3; i++) {
      const x = Math.floor(rnd() * 26);
      p.rect(x, row * 8 + 2 + Math.floor(rnd() * 4), 4 + Math.floor(rnd() * 4), 1, shade(c, -0.07));
    }
  }
  if (variant === 1) p.ellipse(10, 20, 3, 1.5, hex('#4a2e20')); // tache de bière
  if (variant === 2) {
    p.rect(20, 12, 3, 1, hex('#c9a04a')); // capsule oubliée
    p.set(21, 11, hex('#e8c86a'));
  }
  return p;
}

export function barWall(): Pix {
  // papier peint bordeaux à motifs, soubassement en bois
  const p = new Pix(32, 32);
  const paper = hex('#5a1e2a');
  p.rect(0, 0, 32, 32, paper);
  for (let y = 2; y < 20; y += 6)
    for (let x = (y / 6) % 2 ? 4 : 0; x < 32; x += 8) {
      p.set(x + 2, y, shade(paper, 0.25));
      p.set(x + 1, y + 1, shade(paper, 0.2));
      p.set(x + 3, y + 1, shade(paper, 0.2));
      p.set(x + 2, y + 2, shade(paper, 0.25));
    }
  const wood = hex('#3e2618');
  p.rect(0, 20, 32, 12, wood);
  p.rect(0, 20, 32, 2, shade(wood, 0.3));
  p.rect(0, 30, 32, 2, shade(wood, -0.3));
  for (const x of [7, 23]) p.rect(x, 23, 1, 6, shade(wood, -0.25));
  return p;
}
