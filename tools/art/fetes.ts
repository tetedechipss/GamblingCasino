// Lieu 3, la salle des fêtes : les deux machines à sous et la décoration (images provisoires).
// Les machines font 32×56 (posées sur leur bas) : leurs silhouettes sont volontairement très différentes.
import { Pix, hex, shade } from './pixels.ts';
import { OUT } from './tables.ts';

/** Ombre au sol, dessinée sous l'objet (après le contour, pour ne pas être entourée). */
export function under(p: Pix, cx: number, cy: number, rx: number, ry = 3): void {
  const s = new Pix(p.w, p.h);
  s.ellipse(cx, cy, rx, ry, [0, 0, 0, 80]);
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) if (s.get(x, y)[3] && !p.get(x, y)[3]) p.set(x, y, s.get(x, y));
}

export function done(p: Pix, cx = p.w / 2, cy = p.h - 3, rx = p.w / 2 - 2): Pix {
  p.outline(OUT);
  under(p, cx, cy, rx);
  return p;
}

/** Les quatre images d'une machine : face, côté (joueur à gauche), dos, autre côté. */
export function quatre(front: Pix, side: Pix, back: Pix): Pix[] {
  const other = new Pix(side.w, side.h);
  other.blit(side, 0, 0, true);
  return [front, side, back, other];
}

// ---------- Machine de la tombola : petite, en bois peint, auvent rayé de fête foraine ----------

const T = { body: hex('#e8b83a'), red: hex('#d8343a'), white: hex('#f8f4ec') };

function awning(p: Pix, x: number, y: number, w: number): void {
  for (let i = 0; i < w; i++) {
    const c = Math.floor(i / 4) % 2 ? T.white : T.red;
    p.rect(x + i, y, 1, 6, c);
    p.rect(x + i, y + 6, 1, i % 4 === 1 || i % 4 === 2 ? 2 : 1, c);
  }
  p.rect(x, y, w, 1, shade(T.red, -0.3));
}

function tombolaFront(): Pix {
  const p = new Pix(32, 56);
  p.rect(7, 24, 18, 27, T.body);
  p.rect(7, 24, 3, 27, shade(T.body, -0.2));
  for (const x of [9, 21]) p.rect(x, 22, 2, 4, T.white); // montants de l'auvent
  awning(p, 3, 15, 26);
  // boule de loterie pleine de billets de couleur
  p.ellipse(16, 10, 6.5, 6, hex('#cfeaf4', 220));
  for (const [x, y, c] of [[13, 11, '#e84a6a'], [17, 12, '#4ac85a'], [15, 8, '#4a8ae8'], [19, 9, '#f09a3a'], [14, 13, '#a84ae8']] as const)
    p.rect(x, y, 2, 2, hex(c));
  p.set(13, 6, hex('#ffffff'));
  p.set(14, 5, hex('#ffffff'));
  p.rect(13, 15, 6, 2, shade(T.red, -0.35));
  // petit écran (motifs décoratifs)
  p.rect(10, 27, 12, 9, hex('#2a1a24'));
  for (const [x, c] of [[11, '#d8343a'], [15, '#3a9a4a'], [19, '#3a6ac8']] as const) {
    p.rect(x, 28, 3, 7, T.white);
    p.rect(x, 30, 3, 3, hex(c));
  }
  // fente à ticket avec le ticket qui dépasse
  p.rect(11, 39, 10, 2, hex('#2a1a24'));
  p.rect(13, 40, 6, 7, hex('#f8a8c8'));
  p.rect(14, 42, 4, 1, hex('#b83a6a'));
  p.rect(14, 44, 4, 1, hex('#b83a6a'));
  // manivelle
  p.rect(25, 31, 4, 2, hex('#9aa0a8'));
  p.ellipse(29, 30, 2, 2, T.red);
  for (const x of [8, 21]) p.rect(x, 51, 3, 3, hex('#5a3a1a'));
  return done(p, 16, 53, 13);
}

function tombolaSide(): Pix {
  const p = new Pix(32, 56);
  p.rect(10, 24, 13, 27, shade(T.body, -0.12));
  p.rect(10, 22, 2, 4, T.white);
  awning(p, 5, 15, 20);
  p.ellipse(16, 10, 6, 6, hex('#cfeaf4', 220));
  for (const [x, y, c] of [[13, 11, '#e84a6a'], [17, 10, '#4ac85a'], [15, 8, '#4a8ae8']] as const) p.rect(x, y, 2, 2, hex(c));
  p.rect(14, 15, 5, 2, shade(T.red, -0.35));
  p.rect(10, 27, 3, 9, hex('#2a1a24'));
  p.rect(7, 40, 4, 4, hex('#f8a8c8'));
  p.ellipse(18, 33, 3.5, 3.5, hex('#9aa0a8'));
  p.ellipse(18, 33, 1.5, 1.5, T.red);
  p.line(18, 33, 22, 29, hex('#6a6e76'));
  for (const x of [11, 19]) p.rect(x, 51, 3, 3, hex('#5a3a1a'));
  return done(p, 16, 53, 10);
}

function tombolaBack(): Pix {
  const p = new Pix(32, 56);
  p.rect(7, 24, 18, 27, shade(T.body, -0.22));
  for (let y = 27; y < 50; y += 5) p.rect(8, y, 16, 1, shade(T.body, -0.4));
  awning(p, 3, 15, 26);
  p.ellipse(16, 10, 6.5, 6, hex('#cfeaf4', 200));
  for (const [x, y, c] of [[13, 10, '#4ac85a'], [17, 8, '#e84a6a'], [17, 12, '#4a8ae8']] as const) p.rect(x, y, 2, 2, hex(c));
  p.rect(13, 15, 6, 2, shade(T.red, -0.35));
  for (const x of [8, 21]) p.rect(x, 51, 3, 3, hex('#5a3a1a'));
  return done(p, 16, 53, 13);
}

export const machineTombola = (): Pix[] => quatre(tombolaFront(), tombolaSide(), tombolaBack());

// ---------- « Fruits du terroir » : une petite grange verte au toit rouge, avec sa vache ----------

const F = { body: hex('#3f9a46'), roof: hex('#b8402c'), wood: hex('#f4ead0') };

/** Toit à deux pentes (pignon). */
function roof(p: Pix, cx: number, top: number, half: number): void {
  for (let k = 0; k < half; k++) {
    p.rect(cx - k - 1, top + k, 2 * k + 2, 1, F.roof);
    p.rect(cx - k - 1, top + k, 2, 1, F.wood);
    p.rect(cx + k - 1, top + k, 2, 1, F.wood);
  }
}

/** Tête de vache : blanche à taches noires, cornes, museau rose. */
function cow(p: Pix, x: number, y: number): void {
  p.set(x - 5, y - 3, hex('#e8d8a0'));
  p.set(x + 4, y - 3, hex('#e8d8a0'));
  p.rect(x - 5, y - 2, 2, 1, hex('#e8d8a0'));
  p.rect(x + 3, y - 2, 2, 1, hex('#e8d8a0'));
  p.rect(x - 4, y - 2, 8, 7, hex('#f8f6f0'));
  p.rect(x - 6, y, 2, 2, hex('#1a1418'));
  p.rect(x + 4, y, 2, 2, hex('#1a1418'));
  p.rect(x - 4, y - 2, 3, 3, hex('#1a1418'));
  p.set(x - 2, y, hex('#ffffff'));
  p.set(x + 2, y, hex('#1a1418'));
  p.rect(x - 3, y + 3, 6, 3, hex('#f0a0b0'));
  p.set(x - 2, y + 4, hex('#8a3a4a'));
  p.set(x + 1, y + 4, hex('#8a3a4a'));
}

function terroirFront(): Pix {
  const p = new Pix(32, 56);
  p.rect(4, 17, 24, 34, F.body);
  p.rect(4, 17, 3, 34, shade(F.body, -0.2));
  for (let x = 9; x < 27; x += 4) p.rect(x, 17, 1, 34, shade(F.body, -0.12));
  roof(p, 16, 3, 15);
  cow(p, 16, 13);
  // écran : fromage, raisin, cornichon
  p.rect(7, 22, 18, 13, F.wood);
  p.rect(8, 23, 16, 11, hex('#3a2418'));
  for (const x of [9, 14, 19]) p.rect(x, 24, 4, 9, hex('#fffdf4'));
  p.rect(9, 28, 4, 3, hex('#f0c030'));
  p.rect(9, 27, 2, 1, hex('#f0c030'));
  for (const [x, y] of [[14, 26], [16, 26], [15, 28], [14, 30], [16, 30]] as const) p.rect(x, y, 2, 2, hex('#7a3ab0'));
  p.rect(20, 26, 2, 6, hex('#5aa040'));
  // cageot de légumes en façade
  p.rect(7, 38, 18, 9, hex('#a8743a'));
  p.rect(7, 42, 18, 1, hex('#6a4420'));
  for (const [x, c] of [[8, '#d8343a'], [12, '#f09a3a'], [16, '#d8343a'], [20, '#8ac040']] as const) p.ellipse(x + 2, 38, 2.2, 2, hex(c));
  // levier en manche de bois
  p.rect(28, 24, 2, 11, hex('#a8743a'));
  p.ellipse(29, 22, 2.5, 2.5, hex('#d8343a'));
  for (const x of [5, 23]) p.rect(x, 51, 4, 3, hex('#4a2a14'));
  return done(p, 16, 53, 15);
}

function terroirSide(): Pix {
  const p = new Pix(32, 56);
  p.rect(8, 17, 17, 34, shade(F.body, -0.1));
  for (let x = 11; x < 24; x += 4) p.rect(x, 17, 1, 34, shade(F.body, -0.22));
  // toit vu de côté
  p.rect(6, 6, 21, 11, F.roof);
  for (let y = 8; y < 17; y += 3) p.rect(6, y, 21, 1, shade(F.roof, -0.25));
  p.rect(6, 5, 21, 2, F.wood);
  p.rect(6, 23, 4, 12, F.wood);
  p.rect(7, 24, 2, 10, hex('#3a2418'));
  p.rect(5, 38, 5, 8, hex('#a8743a'));
  p.ellipse(7, 38, 2.2, 2, hex('#d8343a'));
  // une vache peinte sur le flanc
  cow(p, 18, 30);
  p.rect(21, 12, 2, 11, hex('#a8743a'));
  p.ellipse(22, 11, 2.5, 2.5, hex('#d8343a'));
  for (const x of [9, 20]) p.rect(x, 51, 4, 3, hex('#4a2a14'));
  return done(p, 16, 53, 11);
}

function terroirBack(): Pix {
  const p = new Pix(32, 56);
  p.rect(4, 17, 24, 34, shade(F.body, -0.22));
  for (let x = 8; x < 27; x += 4) p.rect(x, 17, 1, 34, shade(F.body, -0.38));
  roof(p, 16, 3, 15);
  p.ellipse(16, 13, 3.5, 3.5, hex('#3a2418'));
  p.line(6, 48, 26, 20, F.wood);
  p.line(6, 20, 26, 48, F.wood);
  for (const x of [5, 23]) p.rect(x, 51, 4, 3, hex('#4a2a14'));
  return done(p, 16, 53, 15);
}

export const machineTerroir = (): Pix[] => quatre(terroirFront(), terroirSide(), terroirBack());

// ---------- Décoration ----------

/** Boule à facettes (suspendue). 40×48 : le fil, puis la boule. */
export function bouleDisco(): Pix {
  const p = new Pix(40, 48);
  p.rect(19, 0, 2, 20, hex('#6a6e78'));
  p.rect(16, 18, 8, 3, hex('#3a3e48'));
  const cx = 20;
  const cy = 33;
  p.ellipse(cx, cy, 13, 13, hex('#7a869a'));
  for (let y = cy - 13; y <= cy + 13; y++)
    for (let x = cx - 13; x <= cx + 13; x++) {
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      if (Math.hypot(dx, dy) > 12.6) continue;
      const col = Math.floor((x + Math.round((dy * dy) / 40) * Math.sign(dx)) / 4);
      const row = Math.floor(y / 4);
      if (x % 4 === 0 || y % 4 === 0) continue; // joints
      const light = ((col * 7 + row * 13) % 5) / 5;
      const side = (-dx - dy) / 26;
      p.set(x, y, shade(hex('#b8c4d8'), Math.max(-0.45, Math.min(0.9, side + light * 0.5 - 0.15))));
    }
  for (const [x, y, c] of [[14, 29, '#ff8ae8'], [25, 37, '#8af0ff'], [27, 28, '#ffe070'], [15, 40, '#8aff9a']] as const)
    p.rect(x, y, 3, 3, hex(c));
  p.outline(OUT);
  // éclats
  for (const [x, y] of [[5, 24], [35, 30], [8, 43]] as const) {
    p.rect(x - 2, y, 5, 1, hex('#ffffff', 200));
    p.rect(x, y - 2, 1, 5, hex('#ffffff', 200));
  }
  return p;
}

/** Table ronde de kermesse à nappe à carreaux, avec verres et carafe (les chaises sont dessinées à part). 64×64, vue de dessus. */
export function tableChaises(): Pix {
  const p = new Pix(64, 64);
  p.ellipse(32, 36, 22, 19, [0, 0, 0, 70]);
  p.ellipse(32, 34, 21, 19, hex('#b8343a'));
  p.ellipse(32, 31, 21, 19, hex('#f8f4ec'));
  for (let y = 12; y < 51; y++)
    for (let x = 11; x < 54; x++) {
      if (((x + 0.5 - 32) / 20) ** 2 + ((y + 0.5 - 31) / 18) ** 2 > 1) continue;
      const a = Math.floor(x / 5) % 2;
      const b = Math.floor(y / 5) % 2;
      if (a || b) p.set(x, y, hex('#d8343a', a && b ? 255 : 120));
    }
  p.outline(OUT);
  // carafe de sirop au milieu et quatre verres
  p.ellipse(32, 28, 5, 6, hex('#d8f0f8'));
  p.ellipse(32, 30, 4, 4, hex('#f0a030'));
  p.rect(30, 19, 5, 4, hex('#d8f0f8'));
  p.line(37, 25, 40, 29, hex('#d8f0f8'));
  for (const [x, y, c] of [[18, 30, '#e84a6a'], [46, 30, '#7ac84a'], [32, 44, '#f0d040'], [32, 15, '#4ab0e8']] as const) {
    p.ellipse(x, y, 4, 4, hex('#eef8ff'));
    p.ellipse(x, y, 2.6, 2.6, hex(c));
    p.set(x - 1, y - 1, hex('#ffffff'));
  }
  return p;
}

/** Trois petits pots de géraniums. */
export function potsFleurs(): Pix {
  const p = new Pix(32, 48);
  const pot = (x: number, y: number, w: number, fleur: string) => {
    for (let k = 0; k < 9; k++) p.rect(x + Math.floor(k / 4), y + k, w - 2 * Math.floor(k / 4), 1, hex('#c0643a'));
    p.rect(x - 1, y - 1, w + 2, 3, hex('#d87a48'));
    const cx = x + w / 2;
    p.ellipse(cx, y - 5, w / 2 + 1, 4.5, hex('#2e8a3e'));
    p.ellipse(cx - 2, y - 6, w / 3, 3, hex('#4ab05a'));
    for (const [dx, dy] of [[-4, -7], [1, -10], [4, -5]] as const) {
      p.ellipse(cx + dx, y + dy, 2.4, 2.4, hex(fleur));
      p.set(cx + dx - 0.5, y + dy - 0.5, hex('#fff6a0'));
    }
  };
  pot(11, 25, 11, '#e8343a');
  pot(2, 36, 10, '#f0d040');
  pot(19, 35, 11, '#e86ac8');
  return done(p, 16, 45, 14);
}

/** Stand de barbe à papa : chariot rayé, parasol, cuve et gros nuages roses. */
export function barbeAPapa(): Pix {
  const p = new Pix(32, 56);
  // parasol rayé
  for (let k = 0; k < 9; k++) {
    const half = 5 + k * 1.2;
    for (let x = Math.round(16 - half); x < 16 + half; x++) p.set(x, 1 + k, Math.floor((x + 32) / 4) % 2 ? hex('#f8f4ec') : hex('#e8506a'));
  }
  p.rect(15, 10, 2, 22, hex('#c8ccd4'));
  // cuve et nuage dans la cuve
  p.ellipse(13, 31, 10, 4.5, hex('#c8ccd4'));
  p.ellipse(13, 27, 8, 6, hex('#f890c4'));
  p.ellipse(10, 25, 4.5, 3.5, hex('#ffb8da'));
  p.ellipse(16, 24, 3.5, 3, hex('#ffd0e8'));
  // barbes à papa prêtes, sur leurs bâtons
  p.rect(26, 22, 1, 12, hex('#e8d8b0'));
  p.ellipse(26.5, 18, 4.5, 5.5, hex('#f890c4'));
  p.ellipse(25, 16, 2.5, 2.5, hex('#ffc0e0'));
  // chariot à roulettes
  p.rect(3, 34, 26, 14, hex('#f8f4ec'));
  for (let x = 5; x < 28; x += 6) p.rect(x, 34, 3, 14, hex('#e8506a'));
  p.rect(3, 34, 26, 2, hex('#e8c84a'));
  for (const x of [8, 24]) {
    p.ellipse(x, 49, 4, 4, hex('#3a3a44'));
    p.ellipse(x, 49, 1.5, 1.5, hex('#c8ccd4'));
  }
  return done(p, 16, 53, 14);
}

/** Tableau douteux : un chat à lunettes, de travers sur son chevalet, dans un cadre doré trop gros. */
export function tableauDouteux(): Pix {
  const p = new Pix(32, 56);
  const wood = hex('#a8743a');
  p.line(8, 53, 14, 8, wood);
  p.line(9, 53, 15, 8, wood);
  p.line(24, 53, 18, 8, wood);
  p.line(23, 53, 17, 8, wood);
  p.rect(7, 36, 19, 3, shade(wood, -0.2));
  // toile penchée : chaque colonne est un peu plus basse
  const art = new Pix(28, 26);
  art.rect(0, 0, 28, 26, hex('#e0b040'));
  art.rect(1, 1, 26, 24, hex('#f8d870'));
  art.rect(3, 3, 22, 20, hex('#5ac8d8'));
  art.rect(3, 17, 22, 6, hex('#8ac04a'));
  art.ellipse(14, 15, 7, 7, hex('#f09a3a'));
  art.rect(8, 6, 3, 5, hex('#f09a3a'));
  art.rect(18, 5, 3, 6, hex('#f09a3a'));
  art.rect(9, 12, 5, 3, hex('#1a1418'));
  art.rect(15, 12, 5, 3, hex('#1a1418'));
  art.rect(14, 13, 1, 1, hex('#1a1418'));
  art.set(14, 16, hex('#e86a8a'));
  art.line(10, 18, 18, 19, hex('#1a1418'));
  art.ellipse(22, 6, 2.5, 2.5, hex('#fff6a0'));
  for (let x = 0; x < art.w; x++)
    for (let y = 0; y < art.h; y++) {
      const c = art.get(x, y);
      if (c[3]) p.set(2 + x, 8 + y + Math.round((x - 14) / 7), c);
    }
  return done(p, 16, 53, 11);
}
