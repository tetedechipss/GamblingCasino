// Artistes des spectacles et leurs accessoires (images provisoires, npm run art).
// Chaque artiste : une bande de 10 images de 32×32, tournées vers la droite comme les autres personnages :
//   0-3 marche · 4-5 il joue (deux temps) · 6-7 grand geste (deux temps) · 8 salut · 9 geste spécial.
// Danseuses : vues de face, 4 rangées (une par danseuse) de 6 images : 0 mains aux hanches · 1 jambe droite levée ·
//   2 bras en l'air · 3 jambe gauche levée · 4 salut · 5 pas de marche.
// Accessoires (spectacle-fx.png) : bande d'images de 16×16, dans l'ordre de FX ci-dessous.
import { drawFigure, type CharSpec, type Pose } from './characters.ts';
import { Pix, hex, shade, type RGBA } from './pixels.ts';

const DARK = hex('#1a1020');
const OUT = hex('#140c18');

/** Un bras ajouté par-dessus le personnage (contour compris), de l'épaule vers la main. */
function bras(p: Pix, x0: number, y0: number, x1: number, y1: number, manche: RGBA, peau: RGBA): void {
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1], [-1, -1], [2, 0], [0, 2]] as const) p.line(x0 + dx, y0 + dy, x1 + dx, y1 + dy, DARK);
  p.line(x0, y0, x1, y1, manche);
  p.line(x0 + 1, y0, x1 + 1, y1, manche);
  p.rect(x1 - 1, y1 - 1, 4, 4, DARK);
  p.rect(x1, y1, 2, 2, peau);
}

function pose(dy: number, headDy: number, legs: Pose['legs'] = 0): Pose {
  return { dy, headDy, legs, sitting: false, arm: 0 };
}

/** Bande de 10 images pour un artiste ; `extra` ajoute un bras, une étoile… image par image. */
function bande(spec: CharSpec | ((i: number) => CharSpec), poses: Pose[], extra: (p: Pix, i: number) => void): Pix {
  const out = new Pix(32 * poses.length, 32);
  poses.forEach((ps, i) => {
    const f = drawFigure(typeof spec === 'function' ? spec(i) : spec, ps);
    extra(f, i);
    out.blit(f, i * 32, 0);
  });
  return out;
}

/** Efface vraiment une zone (contour compris). */
function effacer(p: Pix, x: number, y: number, w: number, h: number): void {
  for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (i >= 0 && j >= 0 && i < p.w && j < p.h) p.data.fill(0, (j * p.w + i) * 4, (j * p.w + i) * 4 + 4);
}

const MARCHE: Pose[] = ([0, 1, 2, 3] as const).map((l) => pose(l % 2 ? -1 : 0, 0, l));
const SALUT = pose(1, 3);

// ---------- Le chanteur de charme (lieu 3) et la rock star (lieu 5) ----------

export const CHANTEUR: CharSpec = {
  peau: '#f0c8a0',
  coiffure: 'banane',
  cheveux: '#1a1418',
  habit: 'costume',
  haut: '#ff6ac0',
  bas: '#ff6ac0',
  cravate: '#f0d040',
  lunettes: 'aucune',
  accessoire: 'micro',
  dentOr: true,
};

/** Paillettes sur le costume rose. */
function paillettes(p: Pix, i: number): void {
  for (const [x, y] of [[13, 21], [17, 23], [15, 25], [12, 24], [18, 20], [14, 22]] as const)
    if ((x + y + i) % 3 === 0 && p.get(x, y)[3] > 0) p.set(x, y + (i % 2), hex('#fff6c8'));
}

export function chanteur(): Pix {
  const peau = hex(CHANTEUR.peau);
  const rose = hex(CHANTEUR.haut);
  return bande(CHANTEUR, [...MARCHE, pose(0, 0), pose(0, 1), pose(0, 0), pose(1, 1), SALUT, pose(-1, 0)], (p, i) => {
    paillettes(p, i);
    // grand geste : le bras libre s'ouvre vers le public, ou se lève bien haut (la note finale)
    if (i === 6 || i === 7) bras(p, 12, 20, 6, i === 6 ? 15 : 18, rose, peau);
    if (i === 9) bras(p, 12, 19, 9, 9, rose, peau);
  });
}

export const ROCKSTAR: CharSpec = {
  peau: '#f0c8a0',
  coiffure: 'long',
  cheveux: '#1a1418',
  habit: 'cuir',
  haut: '#202024',
  bas: '#3a3a58',
  lunettes: 'soleil',
  accessoire: 'guitare',
  collier: '#d8d8e0',
};

export function rockstar(): Pix {
  const peau = hex(ROCKSTAR.peau);
  const cuir = hex(ROCKSTAR.haut);
  // 4-5 : il gratte (la main monte et descend) ; 6 : saut ; 7 : saut, poing levé ; 9 : à genoux, le solo
  return bande(ROCKSTAR, [...MARCHE, pose(0, 0), pose(0, 1), pose(-4, 0), pose(-4, -1), SALUT, pose(2, 1)], (p, i) => {
    const y0 = 19 + [0, -1, 0, -1, 0, 0, -4, -4, 1, 2][i]!;
    // main qui gratte les cordes
    p.rect(14, y0 + (i === 5 ? 3 : 5), 2, 2, peau);
    if (i === 7) bras(p, 12, y0 + 1, 9, y0 - 9, cuir, peau);
    // éclairs sur la guitare pendant le solo
    if (i === 9) for (const [x, y] of [[25, y0 - 4], [27, y0 - 6], [26, y0 - 2]] as const) p.set(x, y, hex('#ffe066'));
  });
}

// ---------- Les magiciens ----------
// Le même Ploufini, de mieux en mieux habillé : débutant (lieu 3), puis le Grand Ploufini (lieu 4), puis le Magnifique (lieu 5).

/** Le débutant de la salle des fêtes : pull marron, pantalon trop court, cape rouge délavée rapiécée, chapeau cabossé. */
export const APPRENTI: CharSpec = {
  peau: '#f0c8a0',
  coiffure: 'court',
  cheveux: '#c8642a',
  habit: 'normal',
  haut: '#8a6a44',
  bas: '#6a6a74',
  motif: 'rayures',
  cape: '#8a3a3a',
  chapeau: 'haut-de-forme',
  chapeauCouleur: '#4a4048',
  accessoire: 'baguette',
};

/** Le débutant noirci par sa propre fumée. */
export const APPRENTI_BRULE: CharSpec = {
  ...APPRENTI,
  peau: '#5a4a44',
  haut: '#3a3430',
  bas: '#2a2a2a',
  cape: '#3a2420',
  coiffure: 'herisse',
  cheveux: '#2a2420',
  chapeau: 'aucun',
  motif: 'aucun',
};

/** Le Grand Ploufini (lieu 4) : vrai costume violet, nœud papillon rouge, cape noire, haut-de-forme. */
export const MAGICIEN: CharSpec = {
  peau: '#f0c8a0',
  coiffure: 'court',
  cheveux: '#3a2418',
  habit: 'costume',
  haut: '#3a1a6a',
  bas: '#1a1a2a',
  cape: '#1a1020',
  chapeau: 'haut-de-forme',
  chapeauCouleur: '#1a1020',
  moustache: '#3a2418',
  cravate: '#c4373b',
  accessoire: 'baguette',
};

/** Le même, noirci par sa propre fumée : cheveux en pétard, plus de chapeau. */
export const MAGICIEN_BRULE: CharSpec = {
  ...MAGICIEN,
  peau: '#5a4a44',
  haut: '#2a2a2a',
  bas: '#1a1a1a',
  cape: '#2a2420',
  coiffure: 'herisse',
  cheveux: '#2a2420',
  chapeau: 'aucun',
  moustache: '#1a1a1a',
};

export const GRAND_MAGICIEN: CharSpec = {
  peau: '#f0c8a0',
  coiffure: 'gomina',
  cheveux: '#3a2418',
  habit: 'costume',
  haut: '#f4f0ea',
  bas: '#f4f0ea',
  cape: '#c8962a',
  chapeau: 'haut-de-forme',
  chapeauCouleur: '#f4f0ea',
  moustache: '#3a2418',
  cravate: '#c4373b',
  accessoire: 'baguette',
};

function magicien(spec: CharSpec): Pix {
  const peau = hex(spec.peau);
  const manche = hex(spec.haut);
  // 6 : baguette levée (étoile au bout) ; 7 : les deux bras en l'air ; 9 : bras tendu vers le chapeau
  // (pour ces trois-là, le bras est dessiné « devant », comme pour un micro, puis le micro est effacé)
  const leve = (i: number) => i === 6 || i === 7 || i === 9;
  const poses = [...MARCHE, pose(0, 0), pose(0, 1), pose(0, 0), pose(-1, -1), SALUT, pose(0, 0)];
  return bande((i) => (leve(i) ? { ...spec, accessoire: 'micro' } : spec), poses, (p, i) => {
    if (!leve(i)) return;
    const y0 = 19 + poses[i]!.dy;
    if (i === 9) {
      effacer(p, 21, y0 - 10, 8, 11);
      bras(p, 20, y0 + 1, 27, y0 + 1, manche, peau);
      return;
    }
    effacer(p, 23, y0 - 10, 5, 6);
    p.rect(24, y0 - 5, 2, 2, peau);
    p.line(25, y0 - 6, 28, y0 - 12, DARK);
    for (const [x, y] of [[28, -14], [27, -13], [29, -13], [28, -12], [28, -15], [26, -13], [30, -13]] as const) p.set(x, y0 + y, hex('#ffe066'));
    p.set(28, y0 - 13, hex('#ffffff'));
    if (i === 7) bras(p, 12, y0 + 1, 8, y0 - 7, manche, peau);
  });
}

/** Chapeau cabossé (le haut penche, un coin manque) et pièces sur la cape : on voit tout de suite que c'est un débutant. */
function rapiecer(p: Pix, brule: boolean): void {
  for (let i = 0; i < p.w / 32; i++) {
    const ox = i * 32;
    // cherche le haut du chapeau (première ligne non vide au milieu de la tête)
    if (!brule) {
      let top = -1;
      for (let y = 0; y < 12 && top < 0; y++) if (p.get(ox + 16, y)[3] > 0) top = y;
      if (top >= 0) {
        effacer(p, ox + 18, top, 3, 2);
        p.set(ox + 17, top + 1, hex('#6a6070'));
      }
    }
    // deux pièces de tissu sur la cape (seulement là où il y a déjà de la cape)
    const cape = hex(brule ? APPRENTI_BRULE.cape! : APPRENTI.cape!);
    for (const [x, y, col] of [[9, 22, '#d8b44a'], [10, 26, '#5a7a9a']] as const)
      for (let dy = 0; dy < 2; dy++)
        for (let dx = 0; dx < 2; dx++) {
          const q = p.get(ox + x + dx, y + dy);
          if (q[3] > 0 && Math.abs(q[0] - cape[0]) + Math.abs(q[1] - cape[1]) + Math.abs(q[2] - cape[2]) < 40) p.set(ox + x + dx, y + dy, hex(brule ? '#4a4038' : col));
        }
  }
}

export const apprentiBande = () => {
  const p = magicien(APPRENTI);
  rapiecer(p, false);
  return p;
};
export const apprentiBrule = () => {
  const p = magicien(APPRENTI_BRULE);
  rapiecer(p, true);
  for (let i = 0; i < 10; i++)
    for (const [x, y] of [[13, 3], [18, 2], [16, 1]] as const) p.set(i * 32 + x, y, hex('#9a9aa0', 200));
  return p;
};
export const magicienBande = () => magicien(MAGICIEN);
export const magicienBrule = () => {
  const p = magicien(MAGICIEN_BRULE);
  // de petites fumées qui sortent des cheveux
  for (let i = 0; i < 10; i++)
    for (const [x, y] of [[13, 3], [18, 2], [16, 1]] as const) p.set(i * 32 + x, y, hex('#9a9aa0', 200));
  return p;
};
export const grandMagicien = () => magicien(GRAND_MAGICIEN);

// ---------- Les danseuses (lieu 5), vues de face ----------

const DANSEUSES = [
  { peau: '#f0c8a0', cheveux: '#f0d060' },
  { peau: '#c89070', cheveux: '#1a1418' },
  { peau: '#f6d2b0', cheveux: '#c4373b' },
  { peau: '#8a5a3a', cheveux: '#2a1a14' },
];

function danseuse(p: Pix, ox: number, num: number, img: number): void {
  const d = DANSEUSES[num]!;
  const peau = hex(d.peau);
  const ch = hex(d.cheveux);
  const f = new Pix(32, 32);
  const hop = img === 2 ? -1 : img === 4 ? 2 : 0;
  const or = hex('#e8c25a');
  const justau = hex('#c4373b');
  const queue = hex('#1a1020');
  const jambe = shade(peau, -0.08);
  const talon = hex('#1a1020');
  // jambes (collants résille : un point plus sombre sur deux)
  const jambeDroite = (x0: number, y0: number, x1: number, y1: number) => {
    f.line(x0, y0, x1, y1, jambe);
    f.line(x0 + 1, y0, x1 + 1, y1, jambe);
  };
  if (img === 1) {
    jambeDroite(14, 24 + hop, 14, 30);
    f.rect(13, 30, 3, 1, talon);
  } else if (img === 3) {
    jambeDroite(16, 24 + hop, 16, 30);
    f.rect(16, 30, 3, 1, talon);
  } else if (img === 5) {
    jambeDroite(13, 24, 13, 30);
    f.rect(12, 30, 3, 1, talon);
    jambeDroite(17, 24, 19, 27);
    jambeDroite(19, 27, 18, 29);
    f.rect(18, 29, 3, 1, talon);
  } else {
    jambeDroite(13, 24 + hop, 13, 30 + Math.min(0, hop));
    jambeDroite(17, 24 + hop, 17, 30 + Math.min(0, hop));
    f.rect(12, 30 + Math.min(0, hop), 3, 1, talon);
    f.rect(17, 30 + Math.min(0, hop), 3, 1, talon);
  }
  for (let y = 25; y < 31; y += 2) {
    f.set(13, y + hop, shade(jambe, -0.18));
    f.set(18, y + hop, shade(jambe, -0.18));
  }
  const by = 16 + hop;
  // queue-de-pie (derrière), justaucorps rouge pailleté et ceinture dorée
  f.rect(10, by + 2, 3, 9, queue);
  f.rect(19, by + 2, 3, 9, queue);
  f.rect(11, by, 10, 9, justau);
  f.rect(11, by, 2, 6, queue);
  f.rect(19, by, 2, 6, queue);
  f.rect(13, by, 6, 1, peau);
  f.rect(11, by + 6, 10, 1, or);
  for (const [x, y] of [[14, by + 2], [17, by + 3], [15, by + 4], [16, by + 1]] as const) f.set(x, y, hex('#ff9aa8'));
  // bras
  const bras2 = (x0: number, y0: number, x1: number, y1: number) => {
    f.line(x0, y0, x1, y1, peau);
    f.line(x0, y0 + 1, x1, y1 + 1, peau);
  };
  if (img === 0 || img === 5) {
    bras2(11, by + 1, 8, by + 4);
    bras2(8, by + 4, 11, by + 6);
    bras2(20, by + 1, 23, by + 4);
    bras2(23, by + 4, 20, by + 6);
  } else if (img === 4) {
    bras2(11, by + 1, 6, by + 6);
    bras2(20, by + 1, 25, by + 6);
  } else {
    bras2(11, by + 1, 6, by - 7);
    bras2(20, by + 1, 25, by - 7);
    f.rect(5, by - 9, 2, 2, peau);
    f.rect(25, by - 9, 2, 2, peau);
  }
  // la jambe levée, bien haut sur le côté, par-dessus la queue-de-pie
  if (img === 1 || img === 3) {
    const s = img === 1 ? 1 : -1;
    const x0 = img === 1 ? 18 : 13;
    for (let k = 0; k < 3; k++) f.line(x0, 23 + k, x0 + s * 10, 15 + k * 0.5, jambe);
    f.set(x0 + s * 5, 20, shade(jambe, -0.18));
    f.set(x0 + s * 8, 18, shade(jambe, -0.18));
    f.rect(img === 1 ? 28 : 1, 13, 3, 3, talon);
  }
  // tête : carré court, rouge à lèvres
  const cy = 10 + hop + (img === 4 ? 1 : 0);
  f.ellipse(16, cy + 1, 4.5, 5, ch);
  f.ellipse(16, cy + 1, 3.5, 4, peau);
  f.rect(12, cy - 3, 9, 3, ch);
  f.rect(11, cy, 2, 5, ch);
  f.rect(20, cy, 2, 5, ch);
  f.set(14, cy + 1, DARK);
  f.set(18, cy + 1, DARK);
  f.rect(15, cy + 3, 3, 1, hex('#c4203a'));
  // petit haut-de-forme penché et plume
  f.rect(13, cy - 5, 8, 1, queue);
  f.rect(14, cy - 9, 6, 4, queue);
  f.rect(14, cy - 6, 6, 1, or);
  f.line(20, cy - 6, 23, cy - 13, hex('#ff7ab8'));
  f.line(21, cy - 6, 24, cy - 12, hex('#ffd0e8'));
  f.set(24, cy - 14, hex('#ffffff'));
  f.outline(OUT);
  p.blit(f, ox, num * 32);
}

export function danseuses(): Pix {
  const p = new Pix(6 * 32, 4 * 32);
  for (let n = 0; n < 4; n++) for (let i = 0; i < 6; i++) danseuse(p, i * 32, n, i);
  return p;
}

// ---------- Accessoires et effets (16×16) ----------

export const FX = [
  'note',
  'note2',
  'lapin',
  'lapin-saut',
  'lapin-saut2',
  'colombe',
  'colombe2',
  'colombe-tombee',
  'fumee',
  'fumee2',
  'carte',
  'carte-coeur',
  'etincelle',
  'flamme',
  'flamme2',
  'plume',
  'table-chapeau',
  'dame-de-coeur',
  'etoiles',
] as const;

function fxImage(id: (typeof FX)[number]): Pix {
  const p = new Pix(16, 16);
  const blanc = hex('#ffffff');
  switch (id) {
    case 'note':
      p.rect(9, 2, 1, 9, blanc);
      p.rect(10, 2, 3, 1, blanc);
      p.rect(12, 3, 1, 2, blanc);
      p.ellipse(7.5, 11.5, 2.5, 2, blanc);
      break;
    case 'note2':
      p.rect(6, 3, 1, 8, blanc);
      p.rect(12, 2, 1, 8, blanc);
      p.rect(6, 2, 7, 2, blanc);
      p.ellipse(4.5, 11.5, 2.5, 2, blanc);
      p.ellipse(10.5, 10.5, 2.5, 2, blanc);
      break;
    case 'lapin':
    case 'lapin-saut':
    case 'lapin-saut2': {
      const b = hex('#f4f0ea');
      const r = hex('#ffaac0');
      const dy = id === 'lapin-saut' ? -2 : 0;
      p.ellipse(8, 11 + dy, 4, 3, b); // corps
      p.ellipse(11, 8 + dy, 2.5, 2.5, b); // tête
      p.rect(10, 2 + dy, 1, 5, b);
      p.rect(12, 2 + dy, 1, 5, b);
      p.set(10, 4 + dy, r);
      p.set(12, 4 + dy, r);
      p.set(12, 8 + dy, DARK);
      p.set(13, 9 + dy, r);
      p.ellipse(4, 11 + dy, 1.5, 1.5, blanc); // queue
      if (id === 'lapin-saut2') {
        p.rect(4, 13, 3, 1, b);
        p.rect(10, 13, 3, 1, b);
      } else p.rect(9, 13 + dy, 4, 1, b);
      break;
    }
    case 'colombe':
    case 'colombe2': {
      const b = hex('#f8f8ff');
      p.ellipse(8, 9, 4, 2.5, b);
      p.ellipse(12, 7, 2, 2, b);
      p.set(14, 7, hex('#f0a040'));
      p.set(12, 6, DARK);
      p.rect(3, 9, 2, 1, b);
      if (id === 'colombe') for (let k = 0; k < 4; k++) p.rect(6 + k, 3 + k, 2, 1, b);
      else for (let k = 0; k < 3; k++) p.rect(6 + k, 12 - k, 3, 1, b);
      break;
    }
    case 'colombe-tombee': {
      const b = hex('#f8f8ff');
      p.ellipse(8, 11, 4, 2.5, b);
      p.ellipse(4, 10, 2, 2, b);
      p.set(3, 10, DARK);
      p.set(4, 9, DARK);
      p.set(2, 11, hex('#f0a040'));
      p.rect(8, 7, 1, 2, hex('#f0a040'));
      p.rect(10, 7, 1, 2, hex('#f0a040'));
      break;
    }
    case 'fumee':
    case 'fumee2': {
      const g = hex('#c8c8d0');
      const pts = id === 'fumee' ? [[8, 9, 5], [4, 10, 3], [12, 10, 3], [8, 5, 3]] : [[7, 8, 5], [11, 6, 3.5], [4, 7, 3], [10, 11, 3]];
      for (const [x, y, r] of pts) p.ellipse(x!, y!, r!, r! * 0.9, g);
      for (const [x, y, r] of pts) p.ellipse(x! - 1, y! - 1, r! * 0.5, r! * 0.45, hex('#ececf2'));
      break;
    }
    case 'carte':
      p.rect(5, 3, 7, 10, hex('#f4f0ea'));
      p.rect(6, 4, 5, 8, hex('#c4373b'));
      for (let y = 5; y < 11; y += 2) p.rect(7, y, 3, 1, hex('#e86a6a'));
      break;
    case 'carte-coeur':
      p.rect(5, 3, 7, 10, hex('#f4f0ea'));
      p.rect(7, 6, 1, 1, hex('#c4203a'));
      p.rect(9, 6, 1, 1, hex('#c4203a'));
      p.rect(6, 7, 5, 2, hex('#c4203a'));
      p.rect(7, 9, 3, 1, hex('#c4203a'));
      p.set(8, 10, hex('#c4203a'));
      break;
    case 'etincelle':
      p.rect(7, 3, 2, 10, blanc);
      p.rect(3, 7, 10, 2, blanc);
      p.rect(6, 6, 4, 4, blanc);
      break;
    case 'flamme':
    case 'flamme2': {
      const k = id === 'flamme' ? 0 : 1;
      p.ellipse(8, 11, 5, 4, hex('#e83a1a'));
      p.ellipse(8 - k, 7, 3.5, 5, hex('#e83a1a'));
      p.ellipse(8 + k, 10, 3.5, 3, hex('#ff9a2a'));
      p.ellipse(8, 8 + k, 2, 3, hex('#ff9a2a'));
      p.ellipse(8, 11, 1.5, 2, hex('#fff08a'));
      p.set(9 - 2 * k, 1, hex('#ff9a2a'));
      break;
    }
    case 'plume':
      p.line(4, 13, 11, 2, hex('#ffffff'));
      for (let k = 0; k < 9; k++) {
        p.rect(4 + k * 0.8, 10 - k * 1.2, 3, 1, hex('#ff7ab8'));
        p.rect(6 + k * 0.8, 12 - k * 1.2, 2, 1, hex('#ffd0e8'));
      }
      break;
    case 'table-chapeau':
      p.rect(7, 9, 2, 6, hex('#4a2e1a'));
      p.rect(4, 15, 8, 1, hex('#4a2e1a'));
      p.ellipse(8, 9, 6, 2, hex('#c4373b'));
      p.rect(2, 9, 12, 2, hex('#a82a30'));
      p.rect(5, 3, 6, 5, hex('#1a1020'));
      p.rect(4, 7, 8, 1, hex('#1a1020'));
      p.rect(5, 6, 6, 1, hex('#c4373b'));
      break;
    case 'dame-de-coeur':
      p.rect(3, 1, 10, 14, hex('#f4f0ea'));
      p.rect(4, 2, 2, 2, hex('#c4203a'));
      p.ellipse(8, 7, 2.5, 2.5, hex('#f0c8a0'));
      p.rect(6, 3, 5, 2, hex('#f0d040'));
      p.rect(5, 9, 6, 4, hex('#c4203a'));
      p.rect(10, 12, 2, 2, hex('#c4203a'));
      break;
    case 'etoiles':
      for (const [x, y] of [[3, 8], [8, 4], [13, 8]] as const) {
        p.rect(x - 1, y, 3, 1, hex('#ffe066'));
        p.rect(x, y - 1, 1, 3, hex('#ffe066'));
      }
      break;
  }
  p.outline(OUT);
  return p;
}

export function fx(): Pix {
  const p = new Pix(16 * FX.length, 16);
  FX.forEach((id, i) => p.blit(fxImage(id), i * 16, 0));
  return p;
}
