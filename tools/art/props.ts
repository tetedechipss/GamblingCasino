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

// ---------- Équipements ----------

export function blackjack(): Pix {
  // 3×2 cases, places au sud : bois arrondi côté joueurs, croupier au nord.
  const p = new Pix(96, 64);
  const wood = hex('#6b3f22');
  const felt = hex('#1f7a4a');
  // ombre au sol
  p.ellipse(48, 40, 46, 22, [0, 0, 0, 70]);
  // tranche avant (même forme décalée vers le bas, plus sombre)
  p.rect(4, 9, 88, 22, shade(wood, -0.35));
  p.ellipse(48, 31, 44, 26, shade(wood, -0.35));
  // plateau : demi-disque + rectangle
  p.rect(4, 6, 88, 22, wood);
  p.ellipse(48, 28, 44, 26, wood);
  p.rect(4, 4, 88, 4, shade(wood, 0.15));
  // feutre
  p.rect(9, 9, 78, 18, felt);
  p.ellipse(48, 27, 38, 20, felt);
  p.ellipse(48, 27, 30, 14, shade(felt, 0.05));
  // arc blanc
  for (let a = 0.25; a < Math.PI - 0.25; a += 0.03) p.set(48 + Math.cos(a) * 26, 24 + Math.sin(a) * 12, hex('#d8e8d0'));
  // emplacements de cartes (décoratifs)
  for (const [cx, cy] of [[26, 34], [48, 39], [70, 34]] as const) {
    p.rect(cx - 3, cy - 4, 7, 9, hex('#f4f0e6'));
    p.rect(cx - 3, cy - 4, 7, 1, hex('#ffffff'));
    p.set(cx, cy, hex('#c4373b'));
  }
  // rack à jetons
  p.rect(36, 9, 24, 6, hex('#2a1a12'));
  const chips = ['#c4373b', '#2f62c4', '#e8e0d0', '#1a1a1a', '#3aa84a'];
  chips.forEach((c, i) => p.rect(38 + i * 4, 10, 3, 4, hex(c)));
  // petite cale sous un pied (bancale !)
  p.rect(84, 50, 6, 3, hex('#c9b27a'));
  p.outline(OUT);
  return p;
}

export function roulette(): Pix {
  // 4×2 cases, places au sud.
  const p = new Pix(128, 64);
  const wood = hex('#5a3420');
  const felt = hex('#1d6e44');
  p.ellipse(64, 50, 62, 10, [0, 0, 0, 70]);
  p.rect(2, 6, 124, 46, wood);
  p.rect(2, 4, 124, 3, shade(wood, 0.15));
  p.rect(2, 49, 124, 4, shade(wood, -0.3));
  p.rect(6, 9, 116, 38, felt);
  // roue
  p.ellipse(30, 28, 20, 17, hex('#3a2416'));
  p.ellipse(30, 28, 17, 14, hex('#8a5a2a'));
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const c = i === 0 ? hex('#2aa04a') : i % 2 ? hex('#b02a2a') : hex('#1a1a1a');
    for (let r = 10; r < 15; r++) p.set(30 + Math.cos(a) * r * 1.1, 28 + Math.sin(a) * r * 0.9, c);
  }
  p.ellipse(30, 28, 8, 6.5, hex('#c9a04a'));
  p.ellipse(30, 27, 3, 2.5, hex('#f0d68a'));
  // rafistolage : scotch en croix
  p.line(40, 16, 46, 22, hex('#d8d0b0'));
  p.line(46, 16, 40, 22, hex('#d8d0b0'));
  // tapis de jeu (grille décorative)
  for (let gy = 0; gy < 3; gy++)
    for (let gx = 0; gx < 10; gx++) {
      const c = (gx + gy) % 2 ? hex('#a02828') : hex('#202020');
      p.rect(56 + gx * 6, 14 + gy * 9, 5, 8, c);
    }
  p.rect(56, 42, 59, 3, hex('#e0d8b0'));
  p.outline(OUT);
  return p;
}

function slotCabinet(): { body: ReturnType<typeof hex>; gold: ReturnType<typeof hex> } {
  return { body: hex('#b0283a'), gold: hex('#e8b84a') };
}

export function slotFront(): Pix {
  const p = new Pix(32, 48);
  const { body, gold } = slotCabinet();
  p.ellipse(16, 44, 13, 3.5, [0, 0, 0, 80]);
  p.rect(5, 8, 22, 36, body);
  p.rect(5, 8, 3, 36, shade(body, -0.2));
  p.rect(24, 8, 3, 36, shade(body, 0.15));
  // fronton lumineux
  p.rect(6, 2, 20, 7, gold);
  p.rect(8, 3, 16, 5, hex('#fff2b0'));
  p.set(11, 5, hex('#ff5a5a'));
  p.set(16, 5, hex('#5ab0ff'));
  p.set(21, 5, hex('#7aff7a'));
  // écran (motifs abstraits, purement décoratifs)
  p.rect(8, 12, 16, 11, hex('#1a1424'));
  p.rect(9, 13, 4, 9, hex('#f4f0e6'));
  p.rect(14, 13, 4, 9, hex('#f4f0e6'));
  p.rect(19, 13, 4, 9, hex('#f4f0e6'));
  p.rect(10, 16, 2, 3, hex('#7a5ab0'));
  p.rect(15, 16, 2, 3, hex('#e8a23a'));
  p.rect(20, 16, 2, 3, hex('#3aa8a0'));
  // boutons et bac
  p.rect(8, 26, 16, 4, shade(body, -0.25));
  p.rect(10, 27, 3, 2, hex('#ffd84a'));
  p.rect(15, 27, 3, 2, hex('#4ad8ff'));
  p.rect(9, 35, 14, 5, hex('#3a3a44'));
  p.rect(10, 36, 12, 2, gold);
  // levier
  p.rect(27, 16, 2, 12, hex('#9aa0a8'));
  p.ellipse(28, 14, 2.5, 2.5, hex('#e83a3a'));
  // pansement (d'occasion !)
  p.rect(6, 31, 4, 2, hex('#e8c8a0'));
  p.outline(OUT);
  return p;
}

export function slotSide(): Pix {
  const p = new Pix(32, 48);
  const { body, gold } = slotCabinet();
  p.ellipse(16, 44, 11, 3.5, [0, 0, 0, 80]);
  p.rect(9, 8, 14, 36, shade(body, -0.1));
  p.rect(9, 8, 14, 2, shade(body, 0.2));
  p.rect(10, 2, 12, 7, gold);
  p.rect(9, 12, 3, 12, hex('#1a1424')); // bord d'écran
  p.rect(9, 34, 3, 6, hex('#3a3a44'));
  // levier vers l'arrière
  p.rect(20, 16, 2, 12, hex('#9aa0a8'));
  p.ellipse(21, 14, 2.5, 2.5, hex('#e83a3a'));
  for (let y = 14; y < 40; y += 4) p.rect(14, y, 6, 1, shade(body, -0.3));
  p.outline(OUT);
  return p;
}

export function slotBack(): Pix {
  const p = new Pix(32, 48);
  const { body, gold } = slotCabinet();
  p.ellipse(16, 44, 13, 3.5, [0, 0, 0, 80]);
  p.rect(5, 8, 22, 36, shade(body, -0.15));
  p.rect(6, 2, 20, 7, shade(gold, -0.2));
  for (let y = 14; y < 38; y += 3) p.rect(9, y, 14, 1, shade(body, -0.4));
  p.rect(14, 40, 4, 3, hex('#222222')); // prise
  p.rect(3, 16, 2, 12, hex('#9aa0a8'));
  p.outline(OUT);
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
  // Tabouret de bar vu de 3/4 : coussin rond, pied chromé, socle.
  const p = new Pix(32, 32);
  p.ellipse(16, 28, 8, 2.5, [0, 0, 0, 90]);
  p.ellipse(16, 27, 6, 2, hex('#5a5e66'));
  p.rect(15, 17, 3, 10, hex('#9aa0a8'));
  p.rect(15, 17, 1, 10, hex('#d0d4da'));
  p.ellipse(16, 22, 5, 1.5, hex('#6e7a80'));
  p.ellipse(16, 16, 9, 4, hex('#7a1e2a'));
  p.ellipse(16, 14, 9, 4, hex('#b0283a'));
  p.ellipse(14, 13, 4, 1.5, hex('#d84a5a'));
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

export function plant(): Pix {
  const p = new Pix(32, 48);
  groundShadow(p, 16, 44, 10);
  // pot
  p.rect(9, 33, 14, 10, hex('#b0603a'));
  p.rect(8, 31, 16, 3, hex('#c8784a'));
  p.rect(9, 33, 3, 10, hex('#8a4a2a'));
  // feuilles (en plastique : un peu trop vertes)
  const leaf = [hex('#3ac85a'), hex('#2aa04a'), hex('#5ae07a')];
  for (const [x, y, rx, ry, k] of [
    [16, 20, 5, 9, 0],
    [10, 24, 4, 7, 1],
    [22, 24, 4, 7, 1],
    [12, 14, 3, 6, 2],
    [20, 13, 3, 6, 0],
    [16, 10, 3, 6, 2],
  ] as const)
    p.ellipse(x, y, rx, ry, leaf[k]!);
  p.line(16, 30, 16, 14, hex('#1e7a3a'));
  // étiquette de prix oubliée
  p.rect(23, 34, 4, 3, hex('#f4f0e6'));
  p.outline(OUT);
  return p;
}

export function neon(): Pix {
  const p = new Pix(32, 48);
  groundShadow(p, 16, 44, 9);
  // pied
  p.rect(15, 24, 2, 19, hex('#6a6e76'));
  p.rect(10, 41, 12, 3, hex('#4a4e56'));
  // panneau
  p.rect(2, 6, 28, 18, hex('#1a1424'));
  p.rect(3, 7, 26, 16, hex('#2a1e34'));
  // lettres « OUVER » en néon rose (en pixels)
  const pink = hex('#ff5ad8');
  const glyphs: Record<string, string[]> = {
    O: ['###', '#.#', '#.#', '#.#', '###'],
    U: ['#.#', '#.#', '#.#', '#.#', '###'],
    V: ['#.#', '#.#', '#.#', '#.#', '.#.'],
    E: ['###', '#..', '##.', '#..', '###'],
    R: ['##.', '#.#', '##.', '#.#', '#.#'],
  };
  [...'OUVER'].forEach((ch, i) =>
    glyphs[ch]!.forEach((row, y) => [...row].forEach((v, x) => v === '#' && p.set(5 + i * 5 + x, 12 + y, pink))),
  );
  p.rect(3, 7, 26, 1, hex('#ff9af0', 120));
  p.outline(OUT);
  return p;
}

export function painting(): Pix {
  const p = new Pix(32, 48);
  groundShadow(p, 16, 44, 9);
  // chevalet
  const wood = hex('#8a5a2a');
  p.line(9, 43, 14, 8, wood);
  p.line(23, 43, 18, 8, wood);
  p.line(16, 30, 20, 43, shade(wood, -0.3));
  // cadre doré
  p.rect(4, 8, 24, 22, hex('#c9a04a'));
  p.rect(6, 10, 20, 18, hex('#2a3a5a'));
  // « chef-d'œuvre » : un chien qui joue aux cartes, vaguement
  p.ellipse(16, 22, 6, 4, hex('#a8784a'));
  p.ellipse(19, 17, 3.5, 3, hex('#a8784a'));
  p.set(20, 16, hex('#1a1020'));
  p.rect(9, 24, 4, 3, hex('#f4f0e6'));
  p.rect(10, 25, 1, 1, hex('#c4373b'));
  p.rect(6, 10, 20, 1, hex('#4a5a7a'));
  p.outline(OUT);
  return p;
}

export function toilets(): Pix {
  const p = new Pix(32, 56);
  groundShadow(p, 16, 52, 13);
  const body = hex('#4a7ab0');
  p.rect(3, 6, 26, 46, body);
  p.rect(3, 6, 26, 3, shade(body, 0.25));
  p.rect(3, 6, 3, 46, shade(body, -0.2));
  // porte
  p.rect(8, 14, 16, 38, shade(body, -0.12));
  p.rect(20, 32, 2, 3, hex('#e8e4dc'));
  // panneau « WC »
  p.rect(10, 18, 12, 7, hex('#f4f0e6'));
  const ink = hex('#1a1020');
  // W
  p.rect(11, 19, 1, 5, ink);
  p.rect(13, 21, 1, 3, ink);
  p.rect(15, 19, 1, 5, ink);
  p.rect(12, 23, 1, 1, ink);
  p.rect(14, 23, 1, 1, ink);
  // C
  p.rect(17, 19, 4, 1, ink);
  p.rect(17, 19, 1, 5, ink);
  p.rect(17, 23, 4, 1, ink);
  // occupé !
  p.rect(10, 28, 4, 2, hex('#e83a3a'));
  p.outline(OUT);
  return p;
}

function sofaColors(): { fabric: ReturnType<typeof hex>; dark: ReturnType<typeof hex> } {
  return { fabric: hex('#8a3a5a'), dark: hex('#5a2238') };
}

export function sofaFront(): Pix {
  const p = new Pix(64, 44);
  groundShadow(p, 32, 40, 30);
  const { fabric, dark } = sofaColors();
  // dossier
  p.rect(4, 6, 56, 16, dark);
  p.rect(4, 6, 56, 3, shade(dark, 0.2));
  // assise
  p.rect(4, 20, 56, 16, fabric);
  p.rect(6, 22, 25, 8, shade(fabric, 0.12));
  p.rect(33, 22, 25, 8, shade(fabric, 0.12));
  // accoudoirs
  p.rect(0, 14, 8, 24, shade(fabric, -0.1));
  p.rect(56, 14, 8, 24, shade(fabric, -0.1));
  // pieds et une tache suspecte
  p.rect(4, 36, 3, 4, hex('#2a1a12'));
  p.rect(57, 36, 3, 4, hex('#2a1a12'));
  p.ellipse(42, 26, 3, 1.5, shade(fabric, -0.3));
  p.outline(OUT);
  return p;
}

export function sofaSide(): Pix {
  const p = new Pix(32, 76);
  groundShadow(p, 16, 72, 14);
  const { fabric, dark } = sofaColors();
  p.rect(14, 4, 12, 66, dark);
  p.rect(4, 8, 14, 62, fabric);
  p.rect(6, 10, 10, 27, shade(fabric, 0.12));
  p.rect(6, 39, 10, 27, shade(fabric, 0.12));
  p.rect(2, 2, 24, 8, shade(fabric, -0.1));
  p.rect(2, 66, 24, 8, shade(fabric, -0.1));
  p.outline(OUT);
  return p;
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

export function poker(): Pix {
  // 4×2,5 cases : table ovale, croupier au nord, joueurs autour.
  const p = new Pix(128, 80);
  const rail = hex('#3a2218');
  const felt = hex('#24607a');
  p.ellipse(64, 46, 62, 32, [0, 0, 0, 70]);
  p.ellipse(64, 42, 61, 34, shade(rail, -0.3));
  p.ellipse(64, 39, 61, 34, rail);
  p.ellipse(64, 37, 60, 32, shade(rail, 0.15));
  p.ellipse(64, 39, 54, 27, felt);
  p.ellipse(64, 40, 44, 20, shade(felt, 0.06));
  // ligne de mise
  for (let a = 0; a < Math.PI * 2; a += 0.02) p.set(64 + Math.cos(a) * 40, 40 + Math.sin(a) * 17, shade(felt, 0.3));
  // cartes communes posées (dos visibles, rien n'est tiré)
  for (let i = 0; i < 5; i++) {
    const x = 47 + i * 7;
    p.rect(x, 34, 6, 8, hex('#8a2a2a'));
    p.rect(x + 1, 35, 4, 6, hex('#b03a3a'));
  }
  // piles de jetons
  const chips = ['#c4373b', '#2f62c4', '#e8e0d0', '#1a1a1a', '#3aa84a'];
  for (const [cx, cy, n] of [[28, 44, 3], [100, 44, 4], [64, 56, 2]] as const)
    for (let k = 0; k < n; k++) p.rect(cx - 3, cy - k * 2, 7, 2, hex(chips[(cx + k) % chips.length]!));
  // rack du croupier
  p.rect(52, 13, 24, 6, hex('#1e120c'));
  chips.forEach((c, i) => p.rect(54 + i * 4, 14, 3, 4, hex(c)));
  p.outline(OUT);
  return p;
}

export function craps(): Pix {
  // 5×2,5 cases : grande table en baignoire, rebord haut.
  const p = new Pix(160, 80);
  const rail = hex('#4a2c1c');
  const felt = hex('#1f6a3c');
  p.ellipse(80, 66, 76, 10, [0, 0, 0, 70]);
  p.rect(2, 8, 156, 62, shade(rail, -0.3));
  p.rect(2, 4, 156, 62, rail);
  p.rect(2, 4, 156, 3, shade(rail, 0.2));
  p.rect(8, 10, 144, 50, shade(felt, -0.25)); // creux de la baignoire
  p.rect(10, 12, 140, 46, felt);
  // lignes du tapis (décoratives)
  const line = hex('#e8e0c0');
  p.rect(16, 46, 128, 1, line);
  p.rect(16, 52, 128, 1, line);
  p.line(16, 46, 16, 20, line);
  p.line(144, 46, 144, 20, line);
  for (const x of [40, 60, 80, 100, 120]) {
    p.rect(x - 7, 18, 14, 10, shade(felt, 0.1));
    p.rect(x - 7, 18, 14, 1, line);
    p.rect(x - 7, 27, 14, 1, line);
  }
  p.rect(66, 32, 28, 8, hex('#a02828'));
  p.rect(66, 32, 28, 1, line);
  // bâton du croupier (crochet en bois)
  p.line(30, 36, 52, 30, hex('#c9a46a'));
  p.rect(28, 35, 4, 3, hex('#c9a46a'));
  // jetons sur le rebord
  const chips = ['#c4373b', '#2f62c4', '#e8e0d0', '#1a1a1a', '#3aa84a'];
  chips.forEach((c, i) => p.rect(64 + i * 6, 5, 5, 3, hex(c)));
  p.outline(OUT);
  return p;
}
