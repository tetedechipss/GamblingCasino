// Lieux 1 (la cave) et 2 (l'arrière-salle) : décor, jeux et décoration propres à chacun (images provisoires).
// La cave : tout est vieux, sale et abîmé. L'arrière-salle : simple, mais propre et entretenu.
import { Pix, hex, shade, type RGBA } from './pixels.ts';

let seed = 1;
function rnd(): number {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 2 ** 32;
}
const int = (n: number) => Math.floor(rnd() * n);

const OUT = hex('#140c18');
const CHIPS = ['#c4373b', '#2f62c4', '#e8e0d0', '#1a1a1a', '#3aa84a'];

/** Ombre au sol, dessinée sous l'objet (après le contour, pour ne pas être entourée). */
function under(p: Pix, cx: number, cy: number, rx: number, ry: number): void {
  const s = new Pix(p.w, p.h);
  s.ellipse(cx, cy, rx, ry, [0, 0, 0, 80]);
  for (let y = 0; y < p.h; y++)
    for (let x = 0; x < p.w; x++) if (s.get(x, y)[3] && !p.get(x, y)[3]) p.set(x, y, s.get(x, y));
}

/** Miroir horizontal. */
export function mirror(src: Pix): Pix {
  const out = new Pix(src.w, src.h);
  out.blit(src, 0, 0, true);
  return out;
}

function speckle(p: Pix, n: number, c: RGBA, x0 = 0, y0 = 0, w = p.w, h = p.h): void {
  for (let i = 0; i < n; i++) p.set(x0 + int(w), y0 + int(h), c);
}

// =====================================================================
// Décor de la cave
// =====================================================================

export function caveFloor(variant: number): Pix {
  seed = 811 + variant * 97;
  const p = new Pix(32, 32);
  const base = hex('#3b3330');
  p.rect(0, 0, 32, 32, base);
  // béton usé : grain, poussière claire, crasse
  speckle(p, 110, shade(base, 0.07));
  speckle(p, 110, shade(base, -0.1));
  speckle(p, 14, hex('#6a5e50'));
  for (let i = 0; i < 2; i++) p.ellipse(4 + int(24), 4 + int(24), 3 + int(4), 2 + int(2), [96, 82, 64, 38]);
  // joints irréguliers
  for (let x = 0; x < 32; x++) if (rnd() < 0.8) p.set(x, 15 + (rnd() < 0.15 ? 1 : 0), shade(base, -0.28));
  for (let y = 0; y < 32; y++) if (rnd() < 0.8) p.set(15 + (rnd() < 0.15 ? 1 : 0), y, shade(base, -0.28));
  const dark = shade(base, -0.55);
  if (variant === 1) {
    // grande fissure ramifiée
    let x = 2;
    let y = 6;
    for (let i = 0; i < 28; i++) {
      p.set(x, y, dark);
      p.set(x, y + 1, shade(base, 0.12));
      x += 1;
      y += rnd() < 0.55 ? 1 : rnd() < 0.2 ? -1 : 0;
      if (i === 11) for (let k = 1; k < 9; k++) p.set(x + k * 0.5, y - k, dark);
    }
  }
  if (variant === 2) {
    // flaque d'eau qui suinte
    p.ellipse(17, 20, 11, 6, [30, 40, 34, 170]);
    p.ellipse(15, 19, 7, 4, hex('#27333a'));
    p.ellipse(23, 24, 4, 2, hex('#27333a'));
    p.rect(11, 17, 4, 1, hex('#62747c'));
    p.set(19, 21, hex('#8a9ca4'));
    p.set(24, 23, hex('#62747c'));
  }
  if (variant === 3) {
    // gravats, bout de brique et vieux journal
    p.rect(19, 5, 9, 7, hex('#a89e84'));
    p.rect(20, 6, 6, 1, hex('#5a5246'));
    for (const y of [8, 10]) p.rect(20, y, 7, 1, hex('#7a705e'));
    p.rect(26, 11, 2, 1, base);
    p.rect(5, 21, 7, 4, hex('#6b3328'));
    p.rect(5, 21, 7, 1, hex('#8a463a'));
    for (const [x, y] of [[14, 25], [3, 18], [16, 22], [10, 28], [27, 20]] as const) {
      p.rect(x, y, 2, 2, hex('#5e5650'));
      p.set(x, y, hex('#8a8078'));
    }
  }
  if (variant === 4) {
    // tache de moisi et grille d'évacuation rouillée
    p.ellipse(9, 10, 7, 5, [52, 66, 38, 120]);
    speckle(p, 22, hex('#5a6a36'), 3, 5, 12, 10);
    p.ellipse(22, 23, 5, 4, hex('#5a3a26'));
    p.ellipse(22, 23, 4, 3, hex('#1a1414'));
    for (const x of [20, 22, 24]) p.rect(x, 21, 1, 5, hex('#7a4a2a'));
  }
  return p;
}

export function caveWall(variant: number): Pix {
  seed = 3301 + variant * 53;
  const p = new Pix(32, 32);
  const mortar = hex('#463a36');
  p.rect(0, 0, 32, 32, mortar);
  const bricks = ['#6a4034', '#5a362e', '#725046', '#4e3029', '#665048'];
  for (let row = 0; row < 4; row++) {
    const off = row % 2 === 0 ? 0 : -8;
    for (let col = -1; col < 3; col++) {
      const x = off + col * 16;
      const c = hex(bricks[int(bricks.length)]!);
      p.rect(x + 1, row * 8 + 1, 14, 6, c);
      p.rect(x + 1, row * 8 + 1, 14, 1, shade(c, 0.12));
      p.rect(x + 1, row * 8 + 6, 14, 1, shade(c, -0.22));
      if (rnd() < 0.5) p.set(x + 1, row * 8 + 1, mortar); // coin ébréché
    }
  }
  // poussière
  speckle(p, 55, [190, 172, 148, 90]);
  speckle(p, 40, [20, 12, 10, 110]);
  // humidité qui monte du sol (bord irrégulier, un peu verdâtre)
  let h = 7;
  for (let x = 0; x < 32; x++) {
    h = Math.max(4, Math.min(11, h + int(3) - 1));
    if (x > 27) h = Math.max(h - 1, 7);
    p.rect(x, 32 - h, 1, h, [22, 30, 20, 105]);
    p.rect(x, 29, 1, 3, [14, 20, 14, 90]);
    if (rnd() < 0.18) p.set(x, 32 - h + int(3), hex('#5a6a3a'));
  }
  if (variant === 1) {
    // grande lézarde
    let x = 19;
    for (let y = 0; y < 30; y++) {
      p.set(x, y, hex('#120a08'));
      p.set(x + 1, y, y % 3 ? hex('#120a08') : hex('#8a786a'));
      if (y === 9) for (let k = 1; k < 8; k++) p.set(x - k, y + k * 0.6, hex('#160e0c'));
      if (y === 17) for (let k = 1; k < 6; k++) p.set(x + 1 + k, y - k * 0.4, hex('#160e0c'));
      x += rnd() < 0.4 ? -1 : rnd() < 0.55 ? 1 : 0;
    }
  }
  if (variant === 2) {
    // grosse tache d'humidité qui coule du plafond
    p.ellipse(15, 5, 12, 8, [26, 34, 24, 140]);
    p.ellipse(11, 8, 6, 6, [20, 28, 20, 110]);
    for (const [x, len] of [[8, 14], [13, 19], [19, 11], [22, 16]] as const) {
      p.rect(x, 8, 2, len - 6, [24, 32, 22, 130]);
      p.rect(x, len + 2, 1, 4, [24, 32, 22, 90]);
    }
    speckle(p, 26, hex('#62703a'), 5, 1, 20, 11);
    p.set(13, 29, hex('#8aa0a8'));
  }
  if (variant === 3) {
    // enduit tombé et brique manquante
    p.ellipse(9, 9, 9, 7, hex('#8a7e6c'));
    p.ellipse(14, 12, 6, 4, hex('#8a7e6c'));
    p.ellipse(7, 7, 5, 3, hex('#9a8e7a'));
    speckle(p, 18, hex('#6a5e50'), 2, 3, 16, 12);
    p.line(3, 5, 9, 12, hex('#4a3e34'));
    p.rect(17, 17, 12, 6, hex('#0e0808'));
    p.rect(17, 17, 12, 1, hex('#050303'));
    p.rect(18, 21, 4, 2, hex('#3a2a22'));
    p.rect(23, 22, 3, 1, hex('#3a2a22'));
  }
  return p;
}

/** Haut des murs de la cave : vieilles pierres et terre. */
export function caveWallTop(): Pix {
  seed = 977;
  const p = new Pix(32, 32);
  const c = hex('#1d1614');
  p.rect(0, 0, 32, 32, c);
  for (let i = 0; i < 9; i++) {
    const x = int(28) + 2;
    const y = int(28) + 2;
    p.ellipse(x, y, 2 + int(4), 2 + int(2), shade(c, 0.09));
    p.set(x - 1, y - 1, shade(c, 0.2));
  }
  speckle(p, 40, [0, 0, 0, 120]);
  let x = 6;
  for (let y = 4; y < 22; y++) {
    p.set(x, y, hex('#0a0706'));
    x += rnd() < 0.4 ? 1 : 0;
  }
  return p;
}

/** Toile d'araignée dans le coin haut gauche (miroir pour le coin droit), avec son araignée. */
export function cobweb(): Pix {
  const p = new Pix(40, 40);
  const web: RGBA = [222, 222, 230, 150];
  const fine: RGBA = [210, 210, 220, 95];
  const rays: [number, number][] = [[38, 2], [34, 14], [25, 25], [13, 33], [2, 37]];
  for (const [x, y] of rays) p.line(0, 0, x, y, web);
  for (const r of [0.3, 0.52, 0.74, 0.96])
    for (let i = 0; i < rays.length - 1; i++) {
      const [ax, ay] = rays[i]!;
      const [bx, by] = rays[i + 1]!;
      // fil qui pend un peu entre deux rayons
      const mx = ((ax + bx) / 2) * r * 0.9;
      const my = ((ay + by) / 2) * r * 0.9;
      p.line(ax * r, ay * r, mx, my, fine);
      p.line(mx, my, bx * r, by * r, fine);
    }
  // araignée au bout de son fil
  p.line(21, 12, 21, 27, fine);
  const bug = hex('#0c0808');
  p.ellipse(21.5, 30, 3, 3, bug);
  for (const dy of [-2, 0, 2]) {
    p.line(21, 30, 16, 29 + dy * 1.6, bug);
    p.line(22, 30, 27, 29 + dy * 1.6, bug);
  }
  p.set(20, 29, hex('#c04040'));
  p.set(22, 29, hex('#c04040'));
  return p;
}

export function cavePipe(): Pix {
  const p = new Pix(32, 8);
  const c = hex('#5a5c58');
  p.rect(0, 1, 32, 6, c);
  p.rect(0, 2, 32, 1, shade(c, 0.22));
  p.rect(0, 5, 32, 1, shade(c, -0.35));
  p.rect(12, 0, 3, 8, shade(c, -0.2));
  p.rect(12, 0, 3, 1, shade(c, 0.12));
  // rouille
  const rust = [hex('#8a4a22'), hex('#a65a2a'), hex('#6a3418')];
  for (const [x, y, w, h, k] of [[2, 3, 4, 3, 0], [18, 4, 6, 2, 1], [21, 2, 2, 3, 2], [28, 1, 3, 3, 0], [12, 5, 3, 3, 2]] as const)
    p.rect(x, y, w, h, rust[k]!);
  p.set(20, 7, hex('#7aa0b0')); // goutte qui fuit
  return p;
}

export function caveBulb(): Pix {
  const p = new Pix(8, 20);
  p.rect(3, 0, 1, 10, hex('#151010'));
  p.set(2, 3, [220, 220, 230, 130]);
  p.set(1, 4, [220, 220, 230, 110]);
  p.set(4, 6, [220, 220, 230, 130]);
  p.rect(2, 10, 3, 2, hex('#4a4038'));
  p.ellipse(3.5, 15, 3, 3.5, hex('#e8cc78'));
  p.set(2, 14, hex('#fff6d0'));
  p.set(4, 17, hex('#8a6a34'));
  p.set(5, 15, hex('#a08040'));
  return p;
}

// =====================================================================
// Objets de la cave
// =====================================================================

/** Table de la cuisine descendue à la cave : planches de bois marron, rien dessus ou presque. */
export function pokerCave(): Pix {
  seed = 55;
  const p = new Pix(96, 64);
  const wood = hex('#7a4a26');
  // pieds aux quatre coins
  for (const [x, y] of [[5, 50], [83, 50], [5, 2], [83, 2]] as const) p.rect(x, y, 8, 11, shade(wood, -0.45));
  // épaisseur du plateau
  p.rect(3, 47, 90, 8, shade(wood, -0.35));
  p.rect(3, 47, 90, 1, shade(wood, -0.55));
  // plateau en cinq planches
  const planks = [wood, shade(wood, 0.08), shade(wood, -0.07), shade(wood, 0.04), shade(wood, -0.03)];
  for (let i = 0; i < 5; i++) {
    const y = 5 + i * 8.4;
    const h = i === 4 ? 9 : 8;
    const c = planks[i]!;
    p.rect(3, Math.round(y), 90, h, c);
    p.rect(3, Math.round(y), 90, 1, shade(c, 0.14));
    p.rect(3, Math.round(y) + h - 1, 90, 1, shade(c, -0.4));
    for (let k = 0; k < 7; k++) p.rect(6 + int(76), Math.round(y) + 2 + int(h - 4), 4 + int(9), 1, shade(c, k % 2 ? -0.18 : 0.08));
  }
  // clous
  for (const x of [7, 88]) for (let i = 0; i < 5; i++) p.rect(x, 9 + i * 8, 2, 2, hex('#2a1c14'));
  // trace ronde laissée par un verre, brûlure, entaille
  for (let a = 0; a < 6.3; a += 0.12) p.set(72 + Math.cos(a) * 6, 20 + Math.sin(a) * 5, [40, 20, 8, 150]);
  p.ellipse(24, 38, 2.5, 2, hex('#2a160a'));
  p.line(40, 9, 52, 14, shade(wood, -0.5));
  // cartes écornées posées face cachée
  for (const [x, y] of [[9, 34], [30, 37], [58, 37], [80, 34]] as const) {
    p.rect(x, y, 7, 10, hex('#d8cfb4'));
    p.rect(x + 1, y + 1, 5, 8, hex('#7a3438'));
    p.set(x + 3, y + 4, hex('#c9a46a'));
    p.set(x + 6, y, wood); // coin corné
  }
  // des capsules de bouteille en guise de jetons
  for (const [x, y, k] of [[34, 24, 0], [39, 22, 2], [37, 27, 4], [60, 25, 1], [62, 30, 0], [29, 44, 2], [66, 42, 4]] as const) {
    p.ellipse(x, y, 2.5, 2, hex(CHIPS[k]!));
    p.set(x - 1, y - 1, hex('#ffffff', 120));
  }
  // vieux cendrier
  p.ellipse(55, 17, 6, 4, hex('#6a6c70'));
  p.ellipse(55, 17, 4, 2.5, hex('#3a3434'));
  p.rect(57, 14, 6, 2, hex('#e8e0d0'));
  p.set(63, 14, hex('#e86a2a'));
  p.outline(OUT);
  return p;
}

/** Vieux tabouret de ferme à trois pieds. */
export function woodStool(): Pix {
  const p = new Pix(32, 32);
  const wood = hex('#8a5a30');
  p.line(11, 21, 8, 28, shade(wood, -0.3));
  p.line(12, 21, 9, 28, shade(wood, -0.3));
  p.line(21, 21, 24, 28, shade(wood, -0.3));
  p.line(20, 21, 23, 28, shade(wood, -0.3));
  p.rect(15, 22, 3, 6, shade(wood, -0.45));
  p.ellipse(16, 21, 9, 3.5, shade(wood, -0.35));
  p.ellipse(16, 19, 9, 3.5, wood);
  p.ellipse(15, 18.5, 5, 1.8, shade(wood, 0.15));
  p.line(12, 19, 21, 20, shade(wood, -0.35));
  p.outline(OUT);
  under(p, 16, 28, 9, 2.5);
  return p;
}

const ROTTEN = { body: hex('#6e4a44'), dull: hex('#8a7a52'), rust: hex('#9a5426'), rust2: hex('#6a3416') };

function rustPatches(p: Pix, spots: [number, number, number][]): void {
  for (const [x, y, r] of spots) {
    p.ellipse(x, y, r, r * 0.8, ROTTEN.rust);
    p.ellipse(x + 0.5, y + 0.5, r * 0.5, r * 0.4, ROTTEN.rust2);
  }
}

/** Machine à sous récupérée sur un trottoir : peinture passée, rouille, écran fêlé, scotch, fil qui pend. */
export function rottenFront(): Pix {
  const p = new Pix(32, 48);
  const { body, dull } = ROTTEN;
  p.rect(5, 9, 22, 34, body);
  p.rect(5, 9, 3, 34, shade(body, -0.25));
  p.rect(24, 9, 3, 34, shade(body, 0.08));
  // fronton cassé : un coin manque, une seule ampoule marche
  p.rect(6, 3, 20, 7, shade(dull, -0.1));
  p.rect(8, 4, 16, 5, hex('#8a8468'));
  for (let i = 0; i < 4; i++) p.rect(22 + i, 3, 1, 4 - i, [0, 0, 0, 0]);
  for (const [x, y] of [[23, 3], [24, 3], [25, 3], [24, 4], [25, 4], [25, 5]] as const) p.data.fill(0, (y * p.w + x) * 4, (y * p.w + x) * 4 + 4);
  p.rect(10, 5, 2, 2, hex('#ffd860'));
  p.rect(15, 5, 2, 2, hex('#3a3430'));
  p.rect(20, 5, 2, 2, hex('#3a3430'));
  // écran sale et fêlé
  p.rect(8, 12, 16, 11, hex('#12100e'));
  p.rect(9, 13, 4, 9, hex('#9a9278'));
  p.rect(14, 13, 4, 9, hex('#8a8470'));
  p.rect(19, 13, 4, 9, hex('#6a6454'));
  p.rect(10, 17, 2, 2, hex('#6a4a60'));
  p.rect(15, 15, 2, 2, hex('#8a6a30'));
  const crack = hex('#f0f4f8');
  p.line(11, 12, 16, 18, crack);
  p.line(16, 18, 15, 22, crack);
  p.line(16, 18, 23, 16, crack);
  p.line(13, 14, 10, 18, crack);
  // boutons : un manque
  p.rect(8, 26, 16, 4, shade(body, -0.3));
  p.rect(10, 27, 3, 2, hex('#9a8438'));
  p.rect(15, 27, 3, 2, hex('#140e0c'));
  // scotch en croix et panneau arraché avec son fil
  p.line(18, 31, 24, 37, hex('#c8bc90'));
  p.line(19, 31, 25, 37, hex('#c8bc90'));
  p.line(24, 31, 18, 37, hex('#b8ac80'));
  p.rect(8, 33, 8, 7, hex('#140e0c'));
  p.line(10, 34, 13, 39, hex('#c4373b'));
  p.line(12, 34, 15, 37, hex('#3a8a4a'));
  p.line(13, 39, 11, 44, hex('#c4373b'));
  rustPatches(p, [[7, 22, 2.5], [24, 11, 2.5], [23, 40, 3], [9, 30, 2]]);
  // levier tordu, sans boule
  p.line(27, 28, 28, 21, hex('#7a7e80'));
  p.line(28, 21, 31, 18, hex('#7a7e80'));
  p.line(27, 21, 30, 18, hex('#5a5e60'));
  // pieds : l'un est remplacé par une brique
  p.rect(6, 43, 4, 3, hex('#2a201c'));
  p.rect(21, 43, 7, 4, hex('#8a3e2e'));
  p.rect(21, 43, 7, 1, hex('#a85442'));
  p.outline(OUT);
  under(p, 16, 45, 14, 3);
  return p;
}

export function rottenSide(): Pix {
  const p = new Pix(32, 48);
  const { body, dull } = ROTTEN;
  p.rect(9, 9, 14, 34, shade(body, -0.12));
  p.rect(9, 9, 14, 2, shade(body, 0.1));
  p.rect(10, 3, 12, 7, shade(dull, -0.15));
  p.rect(9, 12, 3, 12, hex('#12100e'));
  p.set(9, 14, hex('#f0f4f8'));
  p.set(10, 15, hex('#f0f4f8'));
  p.set(11, 18, hex('#f0f4f8'));
  p.rect(9, 33, 3, 6, hex('#140e0c'));
  p.line(9, 38, 6, 45, hex('#c4373b'));
  p.line(21, 28, 22, 21, hex('#7a7e80'));
  p.line(22, 21, 25, 18, hex('#7a7e80'));
  p.line(13, 14, 19, 22, shade(body, -0.45)); // coup
  p.line(14, 14, 20, 22, shade(body, 0.15));
  rustPatches(p, [[16, 30, 3], [20, 40, 2.5], [14, 11, 2]]);
  p.rect(10, 43, 3, 3, hex('#2a201c'));
  p.rect(18, 43, 5, 4, hex('#8a3e2e'));
  p.outline(OUT);
  under(p, 16, 45, 11, 3);
  return p;
}

export function rottenBack(): Pix {
  const p = new Pix(32, 48);
  const { body, dull } = ROTTEN;
  p.rect(5, 9, 22, 34, shade(body, -0.2));
  p.rect(6, 3, 20, 7, shade(dull, -0.35));
  // trappe de derrière dévissée, fils à l'air
  p.rect(9, 15, 14, 18, hex('#140e0c'));
  p.line(11, 17, 20, 27, hex('#c4373b'));
  p.line(13, 17, 12, 30, hex('#3a8a4a'));
  p.line(19, 16, 15, 31, hex('#d8b840'));
  p.line(21, 20, 25, 44, hex('#222222'));
  p.rect(23, 30, 3, 11, shade(body, 0.05));
  rustPatches(p, [[8, 37, 3], [23, 12, 2.5], [18, 39, 2]]);
  p.rect(3, 19, 2, 9, hex('#7a7e80'));
  p.rect(6, 43, 4, 3, hex('#2a201c'));
  p.rect(21, 43, 7, 4, hex('#8a3e2e'));
  p.outline(OUT);
  under(p, 16, 45, 14, 3);
  return p;
}

/** Vieille caisse en bois qui sert de meuble dans la cave. */
function crate(p: Pix, x: number, y: number, w: number, h: number): void {
  const wood = hex('#7a5a34');
  p.rect(x, y, w, h, wood);
  p.rect(x, y, w, 2, shade(wood, 0.2));
  p.rect(x, y + h - 2, w, 2, shade(wood, -0.35));
  p.rect(x, y, 2, h, shade(wood, -0.2));
  p.rect(x + w - 2, y, 2, h, shade(wood, -0.2));
  p.line(x + 2, y + h - 3, x + w - 3, y + 2, shade(wood, -0.3));
  p.line(x + 2, y + h - 4, x + w - 3, y + 1, shade(wood, 0.1));
}

const TV_BODY = hex('#6a4a32');

/** Antennes « oreilles de lapin », l'une tordue avec du papier alu. */
function antennas(p: Pix): void {
  const metal = hex('#b8bcc4');
  p.line(15, 14, 5, 2, metal);
  p.line(17, 14, 23, 6, metal);
  p.line(23, 6, 29, 8, metal);
  p.ellipse(4.5, 2.5, 2, 2, hex('#d8dce4'));
  p.rect(13, 13, 7, 2, hex('#3a3234'));
}

export function oldTvFront(): Pix {
  seed = 12;
  const p = new Pix(32, 48);
  antennas(p);
  crate(p, 4, 33, 24, 12);
  p.rect(2, 15, 28, 19, TV_BODY);
  p.rect(2, 15, 28, 2, shade(TV_BODY, 0.2));
  p.rect(2, 32, 28, 2, shade(TV_BODY, -0.35));
  // écran bombé plein de neige
  p.rect(4, 18, 19, 13, hex('#20201c'));
  p.rect(5, 19, 17, 11, hex('#8a948c'));
  for (let y = 19; y < 30; y++)
    for (let x = 5; x < 22; x++) {
      const n = rnd();
      if (n < 0.28) p.set(x, y, hex('#d8e0d8'));
      else if (n < 0.52) p.set(x, y, hex('#4a524c'));
    }
  p.rect(5, 23, 17, 2, [230, 238, 230, 120]);
  for (const [x, y] of [[5, 19], [21, 19], [5, 29], [21, 29]] as const) p.set(x, y, hex('#20201c'));
  // boutons
  p.rect(24, 18, 5, 14, shade(TV_BODY, -0.2));
  p.ellipse(26.5, 21, 1.8, 1.8, hex('#c8b890'));
  p.ellipse(26.5, 26, 1.8, 1.8, hex('#c8b890'));
  for (const y of [29, 31]) p.rect(25, y, 3, 1, hex('#2a1c14'));
  p.outline(OUT);
  under(p, 16, 45, 14, 3);
  return p;
}

export function oldTvSide(): Pix {
  const p = new Pix(32, 48);
  antennas(p);
  crate(p, 6, 33, 20, 12);
  p.rect(6, 15, 12, 19, TV_BODY);
  p.rect(6, 15, 12, 2, shade(TV_BODY, 0.2));
  p.rect(18, 18, 8, 14, shade(TV_BODY, -0.3)); // cul du tube
  p.rect(26, 21, 2, 8, shade(TV_BODY, -0.45));
  p.rect(5, 18, 2, 13, hex('#8a948c'));
  p.set(4, 20, [200, 220, 210, 140]);
  p.set(4, 26, [200, 220, 210, 140]);
  for (let x = 9; x < 17; x += 2) p.rect(x, 20, 1, 9, shade(TV_BODY, -0.25));
  p.outline(OUT);
  under(p, 16, 45, 12, 3);
  return p;
}

export function oldTvBack(): Pix {
  const p = new Pix(32, 48);
  antennas(p);
  crate(p, 4, 33, 24, 12);
  p.rect(2, 15, 28, 19, shade(TV_BODY, -0.2));
  p.rect(7, 18, 18, 13, shade(TV_BODY, -0.42));
  for (let y = 20; y < 29; y += 2) p.rect(10, y, 12, 1, hex('#140c08'));
  p.line(16, 31, 20, 40, hex('#1a1a1a'));
  p.line(20, 40, 28, 44, hex('#1a1a1a'));
  p.outline(OUT);
  under(p, 16, 45, 14, 3);
  return p;
}

/** Vieille radio « cathédrale » posée sur un tonnelet, avec ses notes de musique. */
export function radio(): Pix {
  const p = new Pix(32, 48);
  // tonnelet
  const barrel = hex('#6a4426');
  p.rect(8, 33, 16, 12, barrel);
  p.rect(9, 33, 3, 12, shade(barrel, 0.15));
  p.rect(7, 35, 18, 2, hex('#4a4c50'));
  p.rect(7, 42, 18, 2, hex('#4a4c50'));
  // coffre arrondi
  const wood = hex('#9a5a2c');
  p.ellipse(16, 19, 11, 10, wood);
  p.rect(5, 19, 22, 14, wood);
  p.rect(5, 31, 22, 2, shade(wood, -0.35));
  p.ellipse(16, 18, 7, 6.5, hex('#e8d8a8'));
  for (let x = 11; x <= 21; x += 2) p.line(x, 13, x, 23, hex('#7a4a22'));
  // cadran et deux gros boutons
  p.rect(10, 25, 12, 3, hex('#f8e8a0'));
  p.set(14, 25, hex('#c4373b'));
  p.set(14, 26, hex('#c4373b'));
  p.set(14, 27, hex('#c4373b'));
  p.ellipse(9.5, 29.5, 2, 2, hex('#2a1810'));
  p.ellipse(22.5, 29.5, 2, 2, hex('#2a1810'));
  p.outline(OUT);
  // notes de musique
  const note = hex('#f4e8c0');
  for (const [x, y] of [[27, 10], [2, 6]] as const) {
    p.rect(x, y + 4, 2, 2, note);
    p.rect(x + 2, y, 1, 5, note);
    p.rect(x + 2, y, 3, 1, note);
    p.set(x + 4, y + 1, note);
  }
  under(p, 16, 45, 11, 3);
  return p;
}

// =====================================================================
// Objets de l'arrière-salle
// =====================================================================

const CLOTH = hex('#1f8a4c');
const FRINGE = hex('#e8c050');

/** Ombrage des plis d'une nappe qui pend sur le bord (colonnes alternées). */
function folds(p: Pix, y0: number, test: (x: number, y: number) => boolean): void {
  for (let y = y0; y < p.h; y++)
    for (let x = 0; x < p.w; x++) {
      if (!test(x, y)) continue;
      const k = x % 11;
      if (k < 2) p.set(x, y, shade(CLOTH, -0.34));
      else if (k === 5) p.set(x, y, shade(CLOTH, 0.14));
    }
}

/** Poker de l'arrière-salle : table ronde recouverte d'une belle nappe verte à franges. */
export function pokerSalon(): Pix {
  const p = new Pix(128, 80);
  const inTop = (x: number, y: number, rx: number, ry: number, cy: number) => ((x + 0.5 - 64) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1;
  // la nappe qui pend (plis), puis le plateau
  p.ellipse(64, 45, 60, 33, shade(CLOTH, -0.18));
  folds(p, 38, (x, y) => inTop(x, y, 60, 33, 45));
  // frange dorée au bas de la nappe
  for (let x = 6; x < 123; x++) {
    const t = (x + 0.5 - 64) / 60;
    if (Math.abs(t) >= 1) continue;
    const y = 45 + 33 * Math.sqrt(1 - t * t);
    if (x % 2) p.rect(x, Math.round(y) - 2, 1, 3, FRINGE);
    else p.set(x, Math.round(y) - 2, shade(FRINGE, -0.25));
  }
  p.ellipse(64, 35, 59, 31, shade(CLOTH, 0.22));
  p.ellipse(64, 36, 57, 29, CLOTH);
  p.ellipse(64, 36, 42, 19, shade(CLOTH, 0.07));
  for (let a = 0; a < Math.PI * 2; a += 0.015) p.set(64 + Math.cos(a) * 44, 36 + Math.sin(a) * 21, FRINGE);
  // cartes communes, face cachée
  for (let i = 0; i < 5; i++) {
    const x = 46 + i * 8;
    p.rect(x, 31, 7, 10, hex('#f4f0e6'));
    p.rect(x + 1, 32, 5, 8, hex('#a82a3a'));
    p.set(x + 3, 35, hex('#f0d68a'));
    p.set(x + 3, 36, hex('#f0d68a'));
  }
  // de vraies piles de jetons
  for (const [cx, cy, n, k] of [[26, 40, 4, 0], [33, 43, 3, 1], [99, 40, 5, 4], [92, 45, 2, 0], [60, 52, 3, 3], [68, 53, 4, 1]] as const)
    for (let i = 0; i < n; i++) {
      p.rect(cx - 3, cy - i * 2, 7, 2, hex(CHIPS[k]!));
      p.set(cx - 1, cy - i * 2, hex('#ffffff', 170));
    }
  // plateau à jetons du donneur et verre
  p.rect(52, 12, 24, 7, hex('#6b3f22'));
  CHIPS.forEach((c, i) => p.rect(54 + i * 4, 13, 3, 5, hex(c)));
  p.ellipse(94, 24, 4, 3, hex('#e8f4f8'));
  p.ellipse(94, 24.5, 2.5, 1.8, hex('#e8a830'));
  p.outline(OUT);
  under(p, 64, 66, 60, 13);
  return p;
}

/** Blackjack de l'arrière-salle : demi-lune, même nappe verte à franges. */
export function blackjackSalon(): Pix {
  const p = new Pix(96, 64);
  // forme en demi-lune : rectangle puis demi-ovale vers les joueurs
  const inside = (x: number, y: number, grow: number) =>
    x >= 4 - grow && x < 92 + grow && y >= 4 && (y < 26 || ((x + 0.5 - 48) / (44 + grow)) ** 2 + ((y + 0.5 - 26) / (28 + grow)) ** 2 <= 1);
  const fill = (dy: number, grow: number, c: RGBA) => {
    for (let y = 0; y < 64; y++) for (let x = 0; x < 96; x++) if (inside(x, y - dy, grow)) p.set(x, y, c);
  };
  fill(7, 0, shade(CLOTH, -0.18));
  folds(p, 22, (x, y) => inside(x, y - 7, 0));
  for (let x = 4; x < 92; x++) {
    let y = 63;
    while (y > 0 && !inside(x, y - 7, 0)) y--;
    if (x % 2) p.rect(x, y - 2, 1, 3, FRINGE);
    else p.set(x, y - 2, shade(FRINGE, -0.25));
  }
  fill(0, 0, shade(CLOTH, 0.22));
  for (let y = 0; y < 64; y++) for (let x = 0; x < 96; x++) if (inside(x, y + 2, -2) && inside(x, y - 1, -2) && y > 5) p.set(x, y, CLOTH);
  // arc doré
  for (let a = 0.2; a < Math.PI - 0.2; a += 0.02) p.set(48 + Math.cos(a) * 30, 22 + Math.sin(a) * 17, FRINGE);
  // emplacements des cartes
  for (const [cx, cy] of [[24, 33], [48, 43], [72, 33]] as const) {
    p.rect(cx - 4, cy - 5, 8, 11, hex('#f4f0e6'));
    p.rect(cx - 3, cy - 4, 6, 9, hex('#a82a3a'));
    p.set(cx - 1, cy, hex('#f0d68a'));
    p.set(cx, cy, hex('#f0d68a'));
    // petite pile de jetons à côté
    for (let i = 0; i < 3; i++) p.rect(cx + 6, cy + 4 - i * 2, 5, 2, hex(CHIPS[(cx + i) % 5]!));
  }
  // plateau à jetons et sabot à cartes
  p.rect(34, 8, 28, 8, hex('#6b3f22'));
  CHIPS.forEach((c, i) => p.rect(36 + i * 5, 9, 4, 6, hex(c)));
  p.rect(72, 8, 12, 9, hex('#4a2c1c'));
  p.rect(74, 9, 8, 4, hex('#f4f0e6'));
  p.outline(OUT);
  under(p, 48, 50, 46, 13);
  return p;
}

/** Tabouret en bois ciré au coussin vert, assorti aux nappes. */
export function greenStool(): Pix {
  const p = new Pix(32, 32);
  const wood = hex('#8a4a24');
  for (const x of [10, 21]) {
    p.rect(x, 21, 2, 8, wood);
    p.rect(x, 21, 1, 8, shade(wood, 0.25));
  }
  p.rect(12, 26, 9, 1, shade(wood, -0.2));
  p.ellipse(16, 21, 9, 3.5, wood);
  p.ellipse(16, 19, 8, 3, CLOTH);
  p.ellipse(14, 18, 4, 1.3, shade(CLOTH, 0.3));
  p.outline(OUT);
  under(p, 16, 28, 8, 2.5);
  return p;
}

const SLOT = { body: hex('#2a62b8'), chrome: hex('#cfd6e0') };

/** Machine d'occasion remise à neuf : peinture brillante, chromes, ampoules qui marchent. */
export function usedSlotFront(): Pix {
  const p = new Pix(32, 48);
  const { body, chrome } = SLOT;
  p.rect(5, 10, 22, 33, body);
  p.rect(5, 10, 3, 33, shade(body, -0.2));
  p.rect(24, 10, 3, 33, shade(body, 0.2));
  p.rect(9, 10, 1, 33, shade(body, 0.35));
  // fronton arrondi avec toutes ses ampoules
  p.ellipse(16, 8, 11, 7, hex('#e8a830'));
  p.rect(5, 8, 22, 3, hex('#e8a830'));
  p.ellipse(16, 8, 8, 4.5, hex('#c4373b'));
  for (const [x, y] of [[7, 9], [9, 5], [12, 2], [16, 1], [20, 2], [23, 5], [25, 9]] as const) p.rect(x - 1, y, 2, 2, hex('#fff6c0'));
  p.rect(12, 7, 8, 2, hex('#fff6c0'));
  // écran propre encadré de chrome (motifs décoratifs)
  p.rect(7, 12, 18, 13, chrome);
  p.rect(8, 13, 16, 11, hex('#241a34'));
  for (const x of [9, 14, 19]) p.rect(x, 14, 4, 9, hex('#fffdf4'));
  p.ellipse(11, 18.5, 1.6, 2, hex('#d83a4a'));
  p.rect(15, 17, 2, 3, hex('#e8a23a'));
  p.set(16, 16, hex('#e8a23a'));
  p.ellipse(21, 18.5, 1.6, 2, hex('#3aa86a'));
  p.line(9, 14, 12, 14, hex('#ffffff'));
  // boutons tous là, bac chromé
  p.rect(7, 27, 18, 4, chrome);
  for (const [x, c] of [[9, '#ffd84a'], [14, '#4ae888'], [19, '#ff5a5a']] as const) p.rect(x, 28, 4, 2, hex(c));
  p.rect(9, 34, 14, 6, shade(chrome, -0.35));
  p.rect(10, 35, 12, 2, hex('#e8b84a'));
  p.rect(9, 40, 14, 1, chrome);
  // levier droit à boule rouge
  p.rect(27, 16, 2, 13, chrome);
  p.ellipse(28, 14, 2.8, 2.8, hex('#e83a3a'));
  p.set(27, 13, hex('#ffb0b0'));
  p.rect(6, 43, 4, 3, hex('#222228'));
  p.rect(22, 43, 4, 3, hex('#222228'));
  p.outline(OUT);
  under(p, 16, 45, 14, 3);
  return p;
}

export function usedSlotSide(): Pix {
  const p = new Pix(32, 48);
  const { body, chrome } = SLOT;
  p.rect(9, 9, 14, 34, shade(body, -0.08));
  p.rect(9, 9, 14, 2, shade(body, 0.3));
  p.rect(21, 11, 1, 32, shade(body, 0.3));
  p.rect(10, 2, 12, 8, hex('#e8a830'));
  for (const x of [11, 15, 19]) p.rect(x, 3, 2, 2, hex('#fff6c0'));
  p.rect(8, 12, 4, 13, chrome);
  p.rect(9, 13, 2, 11, hex('#241a34'));
  p.rect(7, 28, 4, 3, chrome);
  p.rect(8, 34, 4, 6, shade(chrome, -0.35));
  p.ellipse(16, 27, 4, 5, hex('#e8a830'));
  p.ellipse(16, 27, 2, 3, hex('#c4373b'));
  p.rect(20, 16, 2, 13, chrome);
  p.ellipse(21, 14, 2.8, 2.8, hex('#e83a3a'));
  p.rect(10, 43, 3, 3, hex('#222228'));
  p.rect(19, 43, 3, 3, hex('#222228'));
  p.outline(OUT);
  under(p, 16, 45, 11, 3);
  return p;
}

export function usedSlotBack(): Pix {
  const p = new Pix(32, 48);
  const { body, chrome } = SLOT;
  p.rect(5, 10, 22, 33, shade(body, -0.18));
  p.ellipse(16, 8, 11, 7, shade(hex('#e8a830'), -0.25));
  p.rect(5, 8, 22, 3, shade(hex('#e8a830'), -0.25));
  p.rect(9, 15, 14, 20, shade(body, -0.35));
  for (let y = 18; y < 33; y += 3) p.rect(11, y, 10, 1, shade(body, -0.5));
  for (const [x, y] of [[10, 16], [21, 16], [10, 33], [21, 33]] as const) p.set(x, y, chrome);
  p.rect(3, 16, 2, 13, chrome);
  p.rect(6, 43, 4, 3, hex('#222228'));
  p.rect(22, 43, 4, 3, hex('#222228'));
  p.outline(OUT);
  under(p, 16, 45, 14, 3);
  return p;
}

/** Palette du salon (lieu 2) : bois ciré, laiton et feutre vert, comme les tables du salon. */
const SALON = { body: hex('#7a4220'), chrome: hex('#d8b050') };

/** Machine à sous du salon : bois ciré, laiton, fronton vert feutre et ampoules dorées. */
export function salonSlotFront(): Pix {
  const p = new Pix(32, 48);
  const { body, chrome } = SALON;
  p.rect(5, 10, 22, 33, body);
  p.rect(5, 10, 3, 33, shade(body, -0.2));
  p.rect(24, 10, 3, 33, shade(body, 0.2));
  p.rect(9, 10, 1, 33, shade(body, 0.35));
  // fronton arrondi avec toutes ses ampoules
  p.ellipse(16, 8, 11, 7, hex('#2e7a4a'));
  p.rect(5, 8, 22, 3, hex('#2e7a4a'));
  p.ellipse(16, 8, 8, 4.5, hex('#1e5a36'));
  for (const [x, y] of [[7, 9], [9, 5], [12, 2], [16, 1], [20, 2], [23, 5], [25, 9]] as const) p.rect(x - 1, y, 2, 2, hex('#ffe9a0'));
  p.rect(12, 7, 8, 2, hex('#ffe9a0'));
  // écran propre encadré de chrome (motifs décoratifs)
  p.rect(7, 12, 18, 13, chrome);
  p.rect(8, 13, 16, 11, hex('#241a34'));
  for (const x of [9, 14, 19]) p.rect(x, 14, 4, 9, hex('#fffdf4'));
  p.ellipse(11, 18.5, 1.6, 2, hex('#d83a4a'));
  p.rect(15, 17, 2, 3, hex('#e8a23a'));
  p.set(16, 16, hex('#e8a23a'));
  p.ellipse(21, 18.5, 1.6, 2, hex('#3aa86a'));
  p.line(9, 14, 12, 14, hex('#ffffff'));
  // boutons tous là, bac chromé
  p.rect(7, 27, 18, 4, chrome);
  for (const [x, c] of [[9, '#f4d060'], [14, '#4ae888'], [19, '#ff5a5a']] as const) p.rect(x, 28, 4, 2, hex(c));
  p.rect(9, 34, 14, 6, shade(chrome, -0.35));
  p.rect(10, 35, 12, 2, hex('#e8b84a'));
  p.rect(9, 40, 14, 1, chrome);
  // levier droit à boule rouge
  p.rect(27, 16, 2, 13, chrome);
  p.ellipse(28, 14, 2.8, 2.8, hex('#e83a3a'));
  p.set(27, 13, hex('#ffb0b0'));
  p.rect(6, 43, 4, 3, hex('#222228'));
  p.rect(22, 43, 4, 3, hex('#222228'));
  p.outline(OUT);
  under(p, 16, 45, 14, 3);
  return p;
}

export function salonSlotSide(): Pix {
  const p = new Pix(32, 48);
  const { body, chrome } = SALON;
  p.rect(9, 9, 14, 34, shade(body, -0.08));
  p.rect(9, 9, 14, 2, shade(body, 0.3));
  p.rect(21, 11, 1, 32, shade(body, 0.3));
  p.rect(10, 2, 12, 8, hex('#2e7a4a'));
  for (const x of [11, 15, 19]) p.rect(x, 3, 2, 2, hex('#ffe9a0'));
  p.rect(8, 12, 4, 13, chrome);
  p.rect(9, 13, 2, 11, hex('#241a34'));
  p.rect(7, 28, 4, 3, chrome);
  p.rect(8, 34, 4, 6, shade(chrome, -0.35));
  p.ellipse(16, 27, 4, 5, hex('#2e7a4a'));
  p.ellipse(16, 27, 2, 3, hex('#1e5a36'));
  p.rect(20, 16, 2, 13, chrome);
  p.ellipse(21, 14, 2.8, 2.8, hex('#e83a3a'));
  p.rect(10, 43, 3, 3, hex('#222228'));
  p.rect(19, 43, 3, 3, hex('#222228'));
  p.outline(OUT);
  under(p, 16, 45, 11, 3);
  return p;
}

export function salonSlotBack(): Pix {
  const p = new Pix(32, 48);
  const { body, chrome } = SALON;
  p.rect(5, 10, 22, 33, shade(body, -0.18));
  p.ellipse(16, 8, 11, 7, shade(hex('#2e7a4a'), -0.25));
  p.rect(5, 8, 22, 3, shade(hex('#2e7a4a'), -0.25));
  p.rect(9, 15, 14, 20, shade(body, -0.35));
  for (let y = 18; y < 33; y += 3) p.rect(11, y, 10, 1, shade(body, -0.5));
  for (const [x, y] of [[10, 16], [21, 16], [10, 33], [21, 33]] as const) p.set(x, y, chrome);
  p.rect(3, 16, 2, 13, chrome);
  p.rect(6, 43, 4, 3, hex('#222228'));
  p.rect(22, 43, 4, 3, hex('#222228'));
  p.outline(OUT);
  under(p, 16, 45, 14, 3);
  return p;
}

const PIN = { cab: hex('#b8283a'), glass: hex('#1c2a5a'), chrome: hex('#d0d6e0') };

/** Flipper vu depuis la place du joueur : grand fronton, plateau incliné avec bumpers, bille et battes. */
export function pinballFront(): Pix {
  const p = new Pix(32, 48);
  const { cab, glass, chrome } = PIN;
  // pieds
  p.rect(4, 40, 2, 7, chrome);
  p.rect(26, 40, 2, 7, chrome);
  // fronton
  p.rect(5, 0, 22, 16, cab);
  p.rect(7, 2, 18, 12, hex('#f8d038'));
  // soleil et étoile
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    p.line(16, 7, 16 + Math.cos(a) * 11, 7 + Math.sin(a) * 7, hex('#e8681e'));
  }
  p.rect(5, 0, 22, 2, cab);
  p.rect(5, 14, 22, 2, cab);
  p.rect(5, 0, 2, 16, cab);
  p.rect(25, 0, 2, 16, cab);
  p.ellipse(16, 7, 5, 4, hex('#2a62b8'));
  p.rect(14, 6, 4, 2, hex('#ffffff'));
  p.rect(15, 5, 2, 4, hex('#ffffff'));
  p.rect(10, 11, 12, 3, hex('#12100e')); // compteur de points
  for (let x = 11; x < 21; x += 3) p.rect(x, 12, 2, 1, hex('#ff8a3a'));
  // plateau incliné : plus étroit au fond, large devant
  for (let y = 16; y < 41; y++) {
    const half = 10 + ((y - 16) / 25) * 5;
    p.rect(Math.round(16 - half), y, Math.round(half * 2), 1, chrome);
    p.rect(Math.round(16 - half) + 2, y, Math.round(half * 2) - 4, 1, glass);
  }
  // bumpers
  for (const [x, y, c] of [[11, 21, '#ff4a5a'], [21, 21, '#4ae888'], [16, 26, '#ffd84a']] as const) {
    p.ellipse(x, y, 3.2, 2.8, hex('#ffffff'));
    p.ellipse(x, y, 2, 1.7, hex(c));
  }
  // bille et battes
  p.ellipse(20, 31, 1.8, 1.8, hex('#f4f8ff'));
  for (let k = 0; k < 2; k++) {
    p.line(7, 33 + k, 13, 37 + k, hex('#ffd84a'));
    p.line(25, 33 + k, 19, 37 + k, hex('#ffd84a'));
  }
  // barre de devant avec le bouton et le lance-bille
  p.rect(1, 40, 30, 4, cab);
  p.rect(1, 40, 30, 1, shade(cab, 0.3));
  p.rect(3, 41, 3, 2, hex('#ffd84a'));
  p.rect(25, 41, 3, 2, chrome);
  p.outline(OUT);
  under(p, 16, 45, 15, 3);
  return p;
}

/** Flipper de profil, joueur à gauche. */
export function pinballSide(): Pix {
  const p = new Pix(32, 48);
  const { cab, chrome } = PIN;
  p.rect(3, 33, 2, 14, chrome);
  p.rect(25, 31, 2, 16, chrome);
  // caisse inclinée (haute au fond, à droite)
  for (let x = 1; x < 29; x++) {
    const y = Math.round(28 - (x / 28) * 7);
    p.rect(x, y, 1, 11, cab);
    p.rect(x, y, 1, 3, chrome);
    p.set(x, y + 10, shade(cab, -0.35));
  }
  p.line(4, 34, 22, 30, hex('#ffd84a'));
  p.line(4, 35, 22, 31, hex('#e8681e'));
  // fronton debout au fond
  p.rect(20, 1, 10, 22, cab);
  p.rect(20, 3, 3, 18, hex('#f8d038'));
  p.rect(20, 7, 3, 3, hex('#2a62b8'));
  p.rect(23, 1, 7, 2, shade(cab, 0.3));
  p.ellipse(2, 31, 1.5, 1.5, hex('#ffd84a'));
  p.outline(OUT);
  under(p, 15, 45, 14, 3);
  return p;
}

export function pinballBack(): Pix {
  const p = new Pix(32, 48);
  const { cab, chrome } = PIN;
  p.rect(2, 22, 28, 16, shade(cab, -0.2));
  p.rect(2, 22, 28, 2, chrome);
  p.rect(4, 36, 2, 11, chrome);
  p.rect(26, 36, 2, 11, chrome);
  p.rect(5, 2, 22, 28, cab);
  p.rect(5, 2, 22, 2, shade(cab, 0.3));
  p.rect(8, 6, 16, 20, shade(cab, -0.3));
  for (let y = 10; y < 22; y += 3) p.rect(11, y, 10, 1, shade(cab, -0.5));
  p.line(16, 26, 20, 44, hex('#1a1a1a'));
  p.outline(OUT);
  under(p, 16, 45, 15, 3);
  return p;
}

/** Terrain de foot affiché sur la grande télé. */
function football(p: Pix, x: number, y: number, w: number, h: number): void {
  const grass = hex('#2e9a44');
  p.rect(x, y, w, h, grass);
  for (let i = 0; i < w; i += 8) p.rect(x + i, y, 4, h, shade(grass, 0.1));
  const line = hex('#eef8ee');
  const cx = x + Math.floor(w / 2);
  const cy = y + Math.floor(h / 2);
  p.rect(cx, y, 1, h, line);
  for (let a = 0; a < 6.3; a += 0.1) p.set(cx + Math.cos(a) * Math.min(6, w / 4), cy + Math.sin(a) * Math.min(5, h / 4), line);
  p.rect(x, cy - 4, 4, 1, line);
  p.rect(x, cy + 4, 4, 1, line);
  p.rect(x + 3, cy - 4, 1, 9, line);
  p.rect(x + w - 4, cy - 4, 4, 1, line);
  p.rect(x + w - 4, cy + 4, 4, 1, line);
  p.rect(x + w - 4, cy - 4, 1, 9, line);
}

function player(p: Pix, x: number, y: number, c: string): void {
  p.set(x, y - 3, hex('#f0c8a0'));
  p.rect(x - 1, y - 2, 3, 2, hex(c));
  p.set(x - 1, y, hex('#12100e'));
  p.set(x + 1, y, hex('#12100e'));
}

export function bigTvFront(): Pix {
  const p = new Pix(64, 48);
  // meuble bas avec deux enceintes
  const stand = hex('#34303a');
  p.rect(4, 36, 56, 9, stand);
  p.rect(4, 36, 56, 2, shade(stand, 0.22));
  p.ellipse(12, 41.5, 3, 3, hex('#101014'));
  p.ellipse(52, 41.5, 3, 3, hex('#101014'));
  p.rect(22, 40, 20, 3, shade(stand, -0.4));
  p.set(39, 41, hex('#4ae888'));
  p.rect(28, 32, 8, 4, hex('#15151a'));
  // écran plat
  p.rect(1, 1, 62, 31, hex('#0c0c12'));
  football(p, 3, 3, 58, 27);
  player(p, 17, 16, '#d83a4a');
  player(p, 24, 24, '#d83a4a');
  player(p, 39, 13, '#f4f4f4');
  player(p, 46, 22, '#f4f4f4');
  p.ellipse(30, 21, 1.6, 1.6, hex('#ffffff'));
  p.rect(4, 4, 15, 5, hex('#101828'));
  p.rect(6, 6, 3, 1, hex('#d83a4a'));
  p.rect(10, 5, 1, 3, hex('#ffffff'));
  p.rect(12, 6, 1, 1, hex('#ffffff'));
  p.rect(14, 5, 1, 3, hex('#ffffff'));
  p.line(50, 3, 40, 29, [255, 255, 255, 55]); // reflet
  p.line(53, 3, 43, 29, [255, 255, 255, 35]);
  p.outline(OUT);
  under(p, 32, 45, 30, 3);
  return p;
}

export function bigTvSide(): Pix {
  const p = new Pix(32, 76);
  const stand = hex('#34303a');
  p.rect(10, 44, 16, 28, stand);
  p.rect(10, 44, 16, 3, shade(stand, 0.22));
  p.rect(10, 69, 16, 3, shade(stand, -0.4));
  p.rect(15, 38, 6, 12, hex('#15151a'));
  // écran vu de biais, tourné vers la gauche
  for (let x = 0; x < 11; x++) {
    const top = 4 + Math.round((x / 10) * 3);
    const h = 50 - Math.round((x / 10) * 6);
    p.rect(8 + x, top, 1, h, hex('#0c0c12'));
    if (x > 1 && x < 9) p.rect(8 + x, top + 3, 1, h - 6, x % 3 ? hex('#2e9a44') : hex('#40ae56'));
  }
  p.rect(12, 28, 5, 1, hex('#eef8ee'));
  p.rect(19, 7, 3, 44, hex('#1c1c24'));
  p.outline(OUT);
  under(p, 17, 72, 11, 3);
  return p;
}

export function bigTvBack(): Pix {
  const p = new Pix(64, 48);
  const stand = hex('#34303a');
  p.rect(4, 36, 56, 9, shade(stand, -0.15));
  p.rect(28, 32, 8, 4, hex('#15151a'));
  p.rect(1, 1, 62, 31, hex('#1c1c24'));
  p.rect(3, 3, 58, 27, hex('#26262e'));
  p.rect(22, 10, 20, 12, hex('#1c1c24'));
  p.ellipse(32, 8, 2.5, 2, hex('#5a5a66'));
  p.line(26, 22, 20, 40, hex('#0c0c12'));
  p.line(38, 22, 44, 44, hex('#0c0c12'));
  p.outline(OUT);
  under(p, 32, 45, 30, 3);
  return p;
}

/** Plateau de billard vu de dessus (couché), sans les pieds. */
function billiardTop(): Pix {
  const p = new Pix(64, 48);
  const wood = hex('#7a3a1a');
  const felt = hex('#17905a');
  p.rect(2, 4, 60, 40, wood);
  p.rect(2, 4, 60, 2, shade(wood, 0.25));
  p.rect(6, 8, 52, 32, shade(felt, -0.28)); // bandes
  p.rect(8, 10, 48, 28, felt);
  // repères en nacre sur le bois
  for (const x of [14, 22, 42, 50]) {
    p.set(x, 6, hex('#f4f0e6'));
    p.set(x, 41, hex('#f4f0e6'));
  }
  // six poches
  for (const [x, y] of [[7, 9], [32, 8], [57, 9], [7, 39], [32, 40], [57, 39]] as const) {
    p.ellipse(x, y, 3.5, 3.5, hex('#c9a04a'));
    p.ellipse(x, y, 2.6, 2.6, hex('#08060a'));
  }
  // triangle de billes et la blanche
  const colors = ['#f8d038', '#2a52c8', '#d8303a', '#7a2a90', '#e8681e', '#141418'];
  let k = 0;
  for (let col = 0; col < 3; col++)
    for (let i = 0; i <= col; i++) {
      const x = 42 + col * 4;
      const y = 24 - col * 2.2 + i * 4.4;
      p.ellipse(x, y, 2.2, 2.2, hex(colors[k++]!));
      p.set(x - 1, y - 1, hex('#ffffff'));
    }
  p.ellipse(19, 24, 2.2, 2.2, hex('#fffdf4'));
  // queue posée en travers
  p.line(10, 34, 34, 17, hex('#e8c880'));
  p.line(10, 35, 34, 18, hex('#a8743a'));
  p.line(33, 17, 35, 16, hex('#f4f0e6'));
  p.line(10, 34, 15, 30, hex('#3a1a0c'));
  p.line(10, 35, 15, 31, hex('#3a1a0c'));
  return p;
}

export function billiardH(): Pix {
  const p = new Pix(64, 60);
  const leg = hex('#4a200c');
  for (const x of [4, 53]) p.rect(x, 44, 7, 12, leg);
  p.rect(2, 44, 60, 4, shade(hex('#7a3a1a'), -0.35));
  p.blit(billiardTop(), 0, 0);
  p.outline(OUT);
  under(p, 32, 55, 31, 3);
  return p;
}

export function billiardV(): Pix {
  const p = new Pix(48, 76);
  const leg = hex('#4a200c');
  for (const x of [6, 35]) p.rect(x, 60, 7, 13, leg);
  p.rect(4, 61, 40, 4, shade(hex('#7a3a1a'), -0.35));
  p.blit(billiardTop().rotated90(), 0, 0);
  p.outline(OUT);
  under(p, 24, 72, 22, 3);
  return p;
}

const SOFA = { fabric: hex('#9a7a3a'), dark: hex('#6a5026') };

/** Pièce de tissu recousue, d'une autre couleur. */
function patch(p: Pix, x: number, y: number, w: number, h: number, c: string): void {
  p.rect(x, y, w, h, hex(c));
  for (let i = 0; i < w; i += 2) {
    p.set(x + i, y - 1, hex('#2a1c10'));
    p.set(x + i, y + h, hex('#2a1c10'));
  }
}

/** Vieux canapé moutarde, rapiécé, avec un ressort qui dépasse. */
export function oldSofaFront(): Pix {
  const p = new Pix(64, 44);
  const { fabric, dark } = SOFA;
  p.rect(5, 6, 54, 16, dark);
  p.ellipse(18, 9, 13, 6, dark);
  p.ellipse(46, 9, 13, 6, dark);
  p.rect(7, 6, 22, 3, shade(dark, 0.18));
  p.rect(35, 6, 22, 3, shade(dark, 0.18));
  p.rect(31, 5, 2, 15, shade(dark, -0.3));
  p.rect(4, 20, 56, 16, fabric);
  p.ellipse(19, 25, 12, 4.5, shade(fabric, 0.14));
  p.ellipse(45, 27, 12, 3.5, shade(fabric, 0.08)); // coussin affaissé
  p.rect(32, 21, 1, 12, shade(fabric, -0.35));
  p.rect(0, 15, 9, 23, shade(fabric, -0.12));
  p.rect(55, 15, 9, 23, shade(fabric, -0.12));
  p.ellipse(4.5, 16, 4.5, 3, shade(fabric, 0.1));
  p.ellipse(59.5, 16, 4.5, 3, shade(fabric, 0.1));
  patch(p, 12, 11, 8, 6, '#7a3a4a');
  patch(p, 46, 29, 7, 5, '#3a6a6a');
  const spring = hex('#c8ccd4');
  for (let i = 0; i < 4; i++) p.line(23 + (i % 2) * 4, 25 - i * 2, 27 - (i % 2) * 4, 23 - i * 2, spring);
  p.rect(5, 38, 4, 4, hex('#2a1a12'));
  p.rect(55, 38, 4, 4, hex('#2a1a12'));
  p.rect(9, 36, 46, 2, shade(fabric, -0.4));
  p.outline(OUT);
  under(p, 32, 40, 31, 3);
  return p;
}

export function oldSofaSide(): Pix {
  const p = new Pix(32, 76);
  const { fabric, dark } = SOFA;
  p.rect(16, 5, 11, 65, dark);
  p.rect(23, 7, 3, 61, shade(dark, 0.18));
  p.rect(4, 9, 14, 61, fabric);
  p.ellipse(11, 24, 5.5, 13, shade(fabric, 0.14));
  p.ellipse(11, 52, 5.5, 12, shade(fabric, 0.08));
  p.rect(5, 38, 12, 1, shade(fabric, -0.35));
  p.rect(2, 2, 25, 9, shade(fabric, -0.12));
  p.rect(2, 66, 25, 9, shade(fabric, -0.12));
  patch(p, 18, 18, 6, 8, '#7a3a4a');
  patch(p, 6, 50, 6, 6, '#3a6a6a');
  p.outline(OUT);
  under(p, 16, 72, 14, 3);
  return p;
}

/** Cible de fléchettes sur son chevalet, avec trois fléchettes plantées. */
export function darts(): Pix {
  const p = new Pix(32, 48);
  const wood = hex('#8a5a2a');
  p.line(8, 46, 14, 24, wood);
  p.line(9, 46, 15, 24, wood);
  p.line(24, 46, 18, 24, wood);
  p.line(23, 46, 17, 24, wood);
  p.rect(10, 38, 13, 2, shade(wood, -0.25));
  const cx = 16;
  const cy = 17;
  p.ellipse(cx, cy, 14.5, 14.5, hex('#17141a'));
  for (let y = cy - 14; y <= cy + 14; y++)
    for (let x = cx - 14; x <= cx + 14; x++) {
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      const r = Math.hypot(dx, dy);
      if (r > 11.5) continue;
      const sector = Math.floor(((Math.atan2(dy, dx) + Math.PI) / (Math.PI * 2)) * 14) % 2;
      if (r > 9.5 || (r > 4.6 && r <= 6.4)) p.set(x, y, hex(sector ? '#d8303a' : '#1e8a46'));
      else p.set(x, y, hex(sector ? '#f0e4c4' : '#221c22'));
    }
  p.ellipse(cx, cy, 2.8, 2.8, hex('#1e8a46'));
  p.ellipse(cx, cy, 1.4, 1.4, hex('#e8303a'));
  // chiffres suggérés sur le tour
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    p.set(cx + Math.cos(a) * 13, cy + Math.sin(a) * 13, hex('#f4f0e6'));
  }
  // fléchettes
  for (const [x, y, dx, dy, c] of [[17, 15, 8, -6, '#f8d038'], [12, 20, -8, -2, '#4ac8ff'], [18, 21, 8, 4, '#ff7ad0']] as const) {
    p.line(x, y, x + dx * 0.55, y + dy * 0.55, hex('#e8ecf4'));
    p.line(x + dx * 0.55, y + dy * 0.55, x + dx, y + dy, hex('#17141a'));
    p.rect(Math.round(x + dx) - 1, Math.round(y + dy) - 1, 3, 3, hex(c));
  }
  p.outline(OUT);
  under(p, 16, 45, 11, 3);
  return p;
}
