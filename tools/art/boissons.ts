// Les boissons : bouteilles, verres, tables et bars (images provisoires).
// Chaque coin boisson est plus beau que le précédent : table bancale, table garnie, vieux comptoir,
// bar du Trèfle (acajou, miroir, laiton), bar en or de Las Vegas (marbre, néons, champagne).
import { Pix, hex, shade, type RGBA } from './pixels.ts';
import { OUT } from './tables.ts';
import { done, under } from './fetes.ts';

const WHITE = hex('#f8f4ec');
const GLASS = hex('#d8f0ff');
const GOLD = hex('#f0c860');

// ---------- Bouteilles : une silhouette et une couleur par alcool ----------

export type Bouteille = 'whisky' | 'biere' | 'vin' | 'gin' | 'curacao' | 'champagne' | 'liqueur' | 'rhum';

/** Une bouteille posée sur la ligne y (son bas), x = bord gauche. Largeur 3 à 6 px, hauteur 11 à 15 px. */
export function bouteille(p: Pix, x: number, y: number, type: Bouteille): void {
  const dessiner = (corps: RGBA, w: number, h: number, col: number, bouchon: RGBA, etiquette: RGBA | null) => {
    const top = y - h;
    const neck = w >= 5 ? 2 : 1;
    const nx = x + Math.floor((w - neck) / 2);
    p.rect(x, top + col + 1, w, h - col - 1, corps);
    p.rect(x + 1, top + col, Math.max(1, w - 2), 1, corps); // épaules
    p.rect(nx, top + 1, neck, col, corps);
    p.rect(nx, top, neck, 2, bouchon);
    p.rect(x, top + col + 1, 1, h - col - 2, shade(corps, 0.45)); // reflet
    if (etiquette) p.rect(x, y - 6, w, 3, etiquette);
  };
  if (type === 'whisky') dessiner(hex('#b8691c'), 6, 12, 3, hex('#1a1214'), hex('#f0e4c0'));
  else if (type === 'biere') dessiner(hex('#6a3a14'), 4, 12, 4, GOLD, hex('#e83a3a'));
  else if (type === 'vin') dessiner(hex('#4a1030'), 4, 14, 4, hex('#a8203a'), hex('#f4f0e6'));
  else if (type === 'gin') dessiner(hex('#8ac8c0'), 5, 12, 3, hex('#c8ccd4'), hex('#2a6a5a'));
  else if (type === 'curacao') dessiner(hex('#2a8ae8'), 5, 11, 3, WHITE, null);
  else if (type === 'champagne') {
    dessiner(hex('#1e4a2a'), 5, 14, 5, GOLD, GOLD);
    p.rect(x + 1, y - 13, 3, 3, GOLD); // collerette dorée
  } else if (type === 'liqueur') dessiner(hex('#e0447a'), 4, 12, 4, GOLD, null);
  else dessiner(hex('#d8a030'), 4, 13, 4, hex('#a8203a'), hex('#1a1214'));
}

/** Rangée de bouteilles entre x0 et x1. */
function rangee(p: Pix, x0: number, x1: number, y: number, types: Bouteille[], ecart = 1, decalage = 0): void {
  let x = x0;
  for (let i = decalage; x + 6 <= x1; i++) {
    const t = types[i % types.length]!;
    bouteille(p, x, y, t);
    x += (t === 'whisky' ? 6 : t === 'gin' || t === 'curacao' || t === 'champagne' ? 5 : 4) + ecart;
  }
}

// ---------- Verres (tenus à la main ou posés) ----------

/** Image d'un verre (9×12) : c'est elle qu'on voit dans la main des clients. */
export function verre(type: 'whisky' | 'biere' | 'vin' | 'cocktail' | 'champagne' | 'bubble'): Pix {
  const p = new Pix(11, 14);
  if (type === 'whisky') {
    p.rect(2, 6, 7, 7, GLASS);
    p.rect(3, 9, 5, 3, hex('#d8801c'));
    p.rect(3, 8, 2, 2, WHITE); // glaçon
  } else if (type === 'biere') {
    p.rect(2, 4, 5, 9, hex('#f0a820'));
    p.rect(2, 2, 6, 3, WHITE); // mousse
    p.rect(8, 6, 1, 5, GLASS); // anse
    p.rect(7, 6, 1, 1, GLASS);
    p.rect(7, 10, 1, 1, GLASS);
    p.rect(3, 6, 1, 6, hex('#ffd860'));
  } else if (type === 'vin') {
    p.rect(3, 3, 5, 5, GLASS);
    p.rect(3, 5, 5, 3, hex('#b0143c'));
    p.rect(5, 8, 1, 4, GLASS);
    p.rect(3, 12, 5, 1, GLASS);
  } else if (type === 'cocktail') {
    for (let i = 0; i < 4; i++) p.rect(1 + i, 4 + i, 9 - 2 * i, 1, i === 0 ? GLASS : hex('#f0508a'));
    p.rect(5, 8, 1, 4, GLASS);
    p.rect(3, 12, 5, 1, GLASS);
    p.set(8, 3, hex('#6ac83a')); // olive sur sa pique
    p.set(9, 2, hex('#6ac83a'));
  } else if (type === 'champagne') {
    p.rect(4, 1, 3, 8, GLASS);
    p.rect(4, 3, 3, 6, hex('#ffe070'));
    p.set(5, 4, WHITE);
    p.set(4, 6, WHITE);
    p.rect(5, 9, 1, 3, GOLD);
    p.rect(3, 12, 5, 1, GOLD);
  } else {
    p.rect(3, 4, 5, 9, hex('#e8c8a0'));
    p.rect(3, 3, 5, 1, GLASS);
    for (const [x, y] of [[3, 11], [5, 12], [7, 11], [4, 10], [6, 10]] as const) p.set(x, y, hex('#2a1408')); // perles
    p.rect(6, 0, 2, 4, hex('#e83a6a')); // grosse paille
  }
  p.outline(OUT);
  return p;
}

/** Petit verre posé sur un meuble. */
function petitVerre(p: Pix, x: number, y: number, liquide: RGBA): void {
  p.rect(x, y - 5, 4, 5, GLASS);
  p.rect(x, y - 3, 4, 2, liquide);
}

/** Le plateau du serveur, chargé de verres. */
export function plateau(): Pix {
  const p = new Pix(18, 14);
  const argent = hex('#c8ccd4');
  for (const [x, c] of [[3, '#f0508a'], [8, '#ffe070'], [13, '#d8801c']] as const) {
    p.rect(x, 3, 3, 4, GLASS);
    p.rect(x, 4, 3, 2, hex(c));
    p.rect(x + 1, 7, 1, 2, GLASS);
  }
  p.ellipse(9, 10, 8.5, 2.5, argent);
  p.rect(3, 9, 12, 1, WHITE);
  p.outline(OUT);
  return p;
}

// ---------- Lieux 1 et 2 : des tables ----------

/** Cave : une table d'une case, bancale, avec du whisky. */
export function tableWhisky(): Pix {
  const p = new Pix(32, 46);
  const bois = hex('#8a5a2e');
  p.rect(5, 30, 3, 12, shade(bois, -0.4));
  p.rect(24, 30, 3, 11, shade(bois, -0.4));
  p.rect(2, 22, 28, 9, bois);
  p.rect(2, 22, 28, 2, shade(bois, 0.25));
  p.rect(2, 31, 28, 3, shade(bois, -0.25));
  p.line(11, 24, 11, 30, shade(bois, -0.2)); // planches
  p.line(21, 24, 21, 30, shade(bois, -0.2));
  bouteille(p, 5, 26, 'whisky');
  bouteille(p, 13, 25, 'whisky');
  petitVerre(p, 21, 28, hex('#d8801c'));
  petitVerre(p, 26, 26, hex('#d8801c'));
  petitVerre(p, 8, 31, GLASS);
  return done(p, 16, 42, 14);
}

function nappe(p: Pix, x: number, y: number, w: number, h: number): void {
  const rouge = hex('#a8303a');
  p.rect(x, y, w, h, rouge);
  p.rect(x, y, w, 2, shade(rouge, 0.25));
  for (let i = x + 3; i < x + w - 2; i += 8) p.rect(i, y + 2, 3, h - 2, shade(rouge, -0.14)); // plis et carreaux
}

/** Arrière-salle : une table plus grande, nappe et alcools variés. */
export function tableBouteillesFace(): Pix {
  const p = new Pix(64, 50);
  for (const x of [5, 56]) p.rect(x, 38, 3, 8, hex('#4a2a14'));
  nappe(p, 2, 24, 60, 16);
  rangee(p, 5, 44, 29, ['whisky', 'vin', 'biere', 'gin', 'curacao', 'biere']);
  bouteille(p, 47, 31, 'rhum');
  petitVerre(p, 54, 31, hex('#d8801c'));
  for (const [x, c] of [[10, '#b0143c'], [18, '#f0a820'], [27, '#d8801c'], [36, '#f0a820']] as const) petitVerre(p, x, 36, hex(c));
  return done(p, 32, 46, 30);
}

export function tableBouteillesCote(): Pix {
  const p = new Pix(32, 82);
  for (const y of [70]) for (const x of [4, 25]) p.rect(x, y, 3, 8, hex('#4a2a14'));
  nappe(p, 3, 22, 26, 50);
  bouteille(p, 6, 36, 'whisky');
  bouteille(p, 18, 38, 'vin');
  bouteille(p, 8, 51, 'biere');
  bouteille(p, 20, 54, 'gin');
  bouteille(p, 12, 66, 'curacao');
  petitVerre(p, 22, 66, hex('#f0a820'));
  petitVerre(p, 6, 66, hex('#b0143c'));
  petitVerre(p, 20, 28, hex('#d8801c'));
  return done(p, 16, 78, 14);
}

// ---------- Les trois bars (lieux 3 à 5) ----------

interface Style {
  /** Façade du comptoir, plateau, fond des étagères, planches. */
  facade: RGBA;
  plateau: RGBA;
  fond: RGBA;
  tablette: RGBA;
  cadre: RGBA;
  /** Rangées de bouteilles sur les étagères, du haut vers le bas. */
  rangees: Bouteille[][];
  decor: 'vieux' | 'trefle' | 'vegas';
}

const VIEUX: Style = {
  facade: hex('#8a6a44'),
  plateau: hex('#a8855a'),
  fond: hex('#4a3626'),
  tablette: hex('#7a5a38'),
  cadre: hex('#6a4e32'),
  rangees: [['biere', 'vin', 'biere', 'rhum', 'vin', 'biere', 'liqueur']],
  decor: 'vieux',
};
const TREFLE_BAR: Style = {
  facade: hex('#5a1e14'),
  plateau: hex('#8a3420'),
  fond: hex('#5a7a8a'), // miroir
  tablette: hex('#e0b448'),
  cadre: hex('#3a120c'),
  rangees: [
    ['whisky', 'gin', 'rhum', 'whisky', 'vin', 'liqueur'],
    ['vin', 'whisky', 'curacao', 'whisky', 'rhum', 'gin'],
  ],
  decor: 'trefle',
};
const VEGAS_BAR: Style = {
  facade: hex('#e8b43a'),
  plateau: hex('#f4f0f4'), // marbre
  fond: hex('#3a1868'),
  tablette: hex('#7ae8ff'),
  cadre: hex('#c8942a'),
  rangees: [
    ['champagne', 'champagne', 'liqueur', 'champagne', 'curacao', 'champagne'],
    ['whisky', 'gin', 'curacao', 'liqueur', 'rhum', 'vin'],
    ['rhum', 'liqueur', 'whisky', 'champagne', 'gin', 'curacao'],
  ],
  decor: 'vegas',
};

/** Hauteur (px) des étagères au-dessus du comptoir. */
const hautEtageres = (st: Style) => 6 + st.rangees.length * 16;

/** Étagères du fond, avec leurs bouteilles. */
function etageres(p: Pix, st: Style, x: number, y: number, w: number): void {
  const h = hautEtageres(st);
  p.rect(x, y, w, h, st.cadre);
  p.rect(x + 3, y + 3, w - 6, h - 3, st.fond);
  if (st.decor === 'trefle') for (let i = x + 12; i < x + w - 12; i += 22) p.line(i, y + h - 5, i + 10, y + 5, shade(st.fond, 0.3)); // reflets du miroir
  if (st.decor === 'vegas') for (let j = 0; j < h - 3; j++) p.rect(x + 3, y + 3 + j, w - 6, 1, shade(st.fond, (j % 16) / 40));
  st.rangees.forEach((types, k) => {
    const base = y + 18 + k * 16;
    // le vieux bar : une étagère de travers
    const penche = st.decor === 'vieux' ? 1 : 0;
    rangee(p, x + 6, x + w / 2, base, types, 2, k);
    rangee(p, x + w / 2 + 1, x + w - 6, base + penche, types, 2, k + 3);
    p.rect(x + 3, base, w / 2 - 3, 2, st.tablette);
    p.rect(x + w / 2, base + penche, w / 2 - 3, 2, st.tablette);
  });
  if (st.decor === 'vegas') {
    // ampoules tout autour du meuble
    for (let i = x + 2; i < x + w - 2; i += 8) p.rect(i, y, 2, 2, (i - x) % 16 < 8 ? WHITE : hex('#ff9ad0'));
    for (let j = y + 8; j < y + h - 2; j += 8) for (const i of [x, x + w - 2]) p.rect(i, j, 2, 2, WHITE);
  }
  if (st.decor === 'trefle') {
    // un trèfle doré au fronton
    const cx = x + w / 2;
    p.rect(cx - 6, y - 2, 12, 5, st.cadre);
    for (const [dx, dy] of [[-3, 0], [3, 0], [0, -3]] as const) p.ellipse(cx + dx, y + 1 + dy, 2.5, 2.5, st.tablette);
    p.rect(cx - 1, y + 1, 2, 4, st.tablette);
  }
  if (st.decor === 'vieux') {
    p.line(x + w - 14, y + 4, x + w - 9, y + 12, shade(st.cadre, -0.5)); // fêlure
    p.rect(x + 8, y - 1, 6, 4, shade(st.cadre, -0.35)); // coin abîmé
  }
}

/** Façade du comptoir (vue de face). */
function facade(p: Pix, st: Style, x: number, y: number, w: number, h: number): void {
  p.rect(x, y + 6, w, h - 6, st.facade);
  p.rect(x - 1, y, w + 2, 7, st.plateau);
  p.rect(x - 1, y, w + 2, 2, shade(st.plateau, 0.3));
  p.rect(x - 1, y + 7, w + 2, 1, shade(st.facade, -0.35));
  if (st.decor === 'vieux') {
    for (let i = x + 9; i < x + w - 4; i += 13) p.rect(i, y + 8, 1, h - 10, shade(st.facade, -0.25));
    p.rect(x + 16, y + 12, 15, 8, shade(st.facade, 0.18)); // planche rapportée, avec ses clous
    for (const [i, j] of [[17, 13], [29, 13], [17, 18], [29, 18]] as const) p.set(x + i, y + j, OUT);
    p.rect(x + w - 22, y + 16, 9, 6, shade(st.facade, -0.2)); // peinture écaillée
  } else if (st.decor === 'trefle') {
    for (let i = x + 4; i + 18 < x + w; i += 22) {
      p.rect(i, y + 10, 18, h - 17, shade(st.facade, 0.14)); // panneaux moulurés
      p.rect(i + 2, y + 12, 14, h - 21, shade(st.facade, -0.1));
      p.set(i + 9, y + 11 + Math.floor((h - 17) / 2), st.tablette);
    }
    p.rect(x, y + h - 6, w, 2, st.tablette); // repose-pieds en laiton
    for (let i = x + 6; i < x + w; i += 24) p.rect(i, y + h - 6, 2, 5, shade(st.tablette, -0.3));
    for (let i = x + 3; i < x + w - 1; i += 6) p.set(i, y + 8, st.tablette);
  } else {
    for (let i = x + 3; i + 8 < x + w - 1; i += 12) p.rect(i, y + 11, 8, h - 18, shade(st.facade, i % 24 < 12 ? 0.3 : -0.12));
    for (let i = x + 2; i < x + w - 2; i += 6) p.rect(i, y + 8, 2, 2, (i - x) % 12 < 6 ? WHITE : hex('#ff9ad0'));
    p.rect(x, y + h - 5, w, 3, hex('#7ae8ff')); // néon au pied
    p.rect(x, y + h - 5, w, 1, WHITE);
    for (let i = x + 8; i < x + w; i += 21) p.line(i, y + 5, i + 7, y + 2, hex('#b8b0c8')); // veines du marbre
  }
}

/** Ce qui est posé sur le comptoir : pompe à bière, verres, shaker, seau à champagne… */
function accessoires(p: Pix, st: Style, x: number, y: number, w: number): void {
  const chrome = hex('#c8ccd4');
  const pompe = (px: number, manche: RGBA) => {
    p.rect(px, y - 8, 3, 9, st.decor === 'vieux' ? hex('#a8844a') : chrome);
    p.rect(px, y - 12, 3, 4, manche);
    p.rect(px + 3, y - 7, 2, 2, chrome);
  };
  if (st.decor === 'vieux') {
    pompe(x + 14, hex('#3a2416'));
    petitVerre(p, x + 30, y + 3, hex('#f0a820'));
    petitVerre(p, x + 52, y + 4, hex('#b0143c'));
    p.rect(x + w - 24, y + 1, 11, 4, hex('#d8d0b8')); // torchon
    p.rect(x + w - 22, y + 4, 3, 4, hex('#d8d0b8'));
  } else if (st.decor === 'trefle') {
    for (const [dx, c] of [[12, '#0f6a42'], [19, '#c4373b'], [26, '#e8e0d0']] as const) pompe(x + dx, hex(c));
    p.rect(x + w / 2 - 3, y - 7, 7, 10, chrome); // shaker
    p.rect(x + w / 2 - 2, y - 9, 5, 2, shade(chrome, -0.2));
    p.rect(x + w / 2 - 2, y - 6, 1, 8, WHITE);
    for (const dx of [w - 34, w - 26]) petitVerre(p, x + dx, y + 4, hex('#d8801c'));
    p.ellipse(x + w - 13, y - 3, 5, 4, hex('#2a8a52')); // lampe de banquier
    p.rect(x + w - 14, y - 1, 2, 5, st.tablette);
  } else {
    // seau à champagne
    p.rect(x + 12, y - 7, 12, 10, chrome);
    p.rect(x + 12, y - 7, 12, 2, WHITE);
    bouteille(p, x + 16, y - 3, 'champagne');
    // pyramide de coupes
    const cx = x + Math.floor(w / 2);
    for (const [dx, dy] of [[-9, 3], [-3, 3], [3, 3], [-6, -3], [0, -3], [-3, -9]] as const) {
      p.rect(cx + dx, y + dy - 3, 6, 3, hex('#ffe070'));
      p.rect(cx + dx + 2, y + dy, 2, 3, GLASS);
    }
    for (const dx of [w - 38, w - 28]) petitVerre(p, x + dx, y + 4, hex('#f0508a'));
    p.rect(x + w - 16, y - 6, 8, 9, hex('#a8203a')); // seau de glace pailleté
    p.rect(x + w - 16, y - 6, 8, 2, GOLD);
  }
}

const STYLES = { vieux: [VIEUX, 3], trefle: [TREFLE_BAR, 4], vegas: [VEGAS_BAR, 5] } as const;
export type Bar = keyof typeof STYLES;

/** Vue de face (dos au mur du haut) : les étagères montent derrière le comptoir. */
function barFace(st: Style, cases: number): Pix {
  const w = cases * 32;
  const haut = hautEtageres(st);
  const comptoir = 30;
  const p = new Pix(w, haut + comptoir + 6);
  etageres(p, st, 4, 3, w - 8);
  facade(p, st, 3, haut + 1, w - 6, comptoir);
  accessoires(p, st, 3, haut + 1, w - 6);
  p.outline(OUT);
  under(p, w / 2, p.h - 3, w / 2 - 2);
  return p;
}

/** Dos au mur du bas : on voit le plateau, puis l'arrière du meuble à bouteilles. */
function barDos(st: Style, cases: number): Pix {
  const w = cases * 32;
  const p = new Pix(w, 54);
  p.rect(2, 12, w - 4, 12, st.plateau);
  p.rect(2, 12, w - 4, 2, shade(st.plateau, 0.3));
  accessoires(p, st, 3, 14, w - 6);
  // les goulots dépassent derrière le meuble
  p.rect(2, 23, w - 4, 5, shade(st.cadre, -0.4));
  rangee(p, 8, w - 8, 36, st.rangees[0]!, 5);
  p.rect(2, 27, w - 4, 23, st.cadre);
  p.rect(2, 27, w - 4, 3, shade(st.cadre, 0.3));
  for (let i = 12; i + 18 < w - 4; i += 26) p.rect(i, 33, 18, 14, shade(st.cadre, -0.18));
  if (st.decor === 'vegas') for (let i = 6; i < w - 4; i += 8) p.rect(i, 30, 2, 2, WHITE);
  p.outline(OUT);
  under(p, w / 2, p.h - 3, w / 2 - 2);
  return p;
}

/** De côté, clients à gauche : le meuble à bouteilles est à droite, contre le mur. */
function barCote(st: Style, cases: number): Pix {
  const long = cases * 32;
  const monte = 14 + st.rangees.length * 6;
  const p = new Pix(32, long + monte + 4);
  // meuble à bouteilles
  p.rect(16, 3, 15, long + monte - 6, st.cadre);
  p.rect(18, 6, 11, long + monte - 12, st.fond);
  const types = st.rangees.flat();
  let k = 0;
  for (let y = 22; y < long + monte - 8; y += 16, k++) {
    bouteille(p, 18, y, types[k % types.length]!);
    bouteille(p, 24, y + 2, types[(k + 3) % types.length]!);
    p.rect(17, y + 2, 13, 2, st.tablette);
  }
  // comptoir
  const top = monte;
  p.rect(2, top, 13, long - 4, st.plateau);
  p.rect(2, top, 3, long - 4, shade(st.plateau, 0.3));
  p.rect(2, top + long - 4, 13, 7, st.facade);
  p.rect(1, top, 1, long - 4, st.facade);
  if (st.decor === 'vegas') {
    for (let y = top + 3; y < top + long - 6; y += 8) p.rect(2, y, 2, 2, WHITE);
    p.rect(2, top + long + 1, 13, 2, hex('#7ae8ff'));
    for (let y = 6; y < long + monte - 8; y += 8) p.rect(29, y, 2, 2, WHITE);
  }
  if (st.decor === 'trefle') p.rect(2, top + long, 13, 2, st.tablette);
  // verres et pompe sur le comptoir
  p.rect(8, top + 12, 3, 9, hex('#c8ccd4'));
  p.rect(8, top + 8, 3, 4, st.decor === 'vieux' ? hex('#3a2416') : st.tablette);
  petitVerre(p, 7, top + Math.floor(long * 0.45), hex(st.decor === 'vegas' ? '#ffe070' : '#f0a820'));
  petitVerre(p, 7, top + Math.floor(long * 0.7), hex(st.decor === 'vegas' ? '#f0508a' : '#b0143c'));
  p.outline(OUT);
  under(p, 16, p.h - 3, 14);
  return p;
}

/** Les quatre images d'un bar, dans l'ordre des rotations : face, dos à droite, dos en bas, dos à gauche. */
export function bar(id: Bar): Pix[] {
  const [st, cases] = STYLES[id];
  const cote = barCote(st, cases);
  const autre = new Pix(cote.w, cote.h);
  autre.blit(cote, 0, 0, true);
  return [barFace(st, cases), cote, barDos(st, cases), autre];
}
