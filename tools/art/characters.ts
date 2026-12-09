// Personnages « grosse tête » de 32×32, tournés vers la droite.
// Une planche complète fait 128×96 : ligne 1 immobile, ligne 2 marche, ligne 3 assis (4 images chacune).
// Utilisé par le générateur d'images (npm run art) et par l'atelier PNJ (dans le navigateur).
import { Pix, hex, shade, type RGBA } from './pixels.ts';

/** Description d'un personnage composé. Toutes les couleurs sont au format "#rrggbb". */
export interface CharSpec {
  /** Planche complète animée (par défaut) ou image simple 32×32 que le jeu anime lui-même. */
  format?: 'planche' | 'simple';
  tete?: 'humain' | 'pigeon' | 'raton' | 'alien' | 'baleine' | 'casque';
  peau: string;
  cheveux?: string;
  coiffure: 'court' | 'chignon' | 'chauve' | 'tonsure' | 'long' | 'gomina' | 'afro' | 'locks' | 'herisse' | 'degarni' | 'banane';
  habit?: 'normal' | 'costume' | 'cuir' | 'survetement' | 'capuche' | 'haillons' | 'fourrure' | 'thobe' | 'robe' | 'imper' | 'armure';
  /** Ancienne écriture de habit: 'robe'. */
  robe?: boolean;
  haut: string;
  bas: string;
  motif?: 'aucun' | 'fleurs' | 'rayures' | 'fines-rayures' | 'carreaux';
  cape?: string;
  chapeau?: 'aucun' | 'visiere' | 'casquette-envers' | 'feutre' | 'haut-de-forme' | 'bonnet' | 'bonnet-rasta' | 'bandana' | 'keffieh' | 'casque-moto' | 'voile' | 'couronne';
  /** Écharpe en travers du torse (maire, miss…). */
  echarpe?: 'aucune' | 'tricolore' | 'miss' | 'doree';
  chapeauCouleur?: string;
  lunettes?: 'aucune' | 'rondes' | 'soleil';
  cravate?: string;
  collier?: string;
  barbe?: string;
  moustache?: string;
  crocs?: boolean;
  cigare?: boolean;
  /** Cernes sous les yeux (nuits blanches). */
  cernes?: boolean;
  dentOr?: boolean;
  /** Deux copains dessinés derrière lui (groupes). */
  bande?: boolean;
  accessoire?:
    | 'aucun'
    | 'canne'
    | 'deambulateur'
    | 'mallette'
    | 'bouteille'
    | 'micro'
    | 'guitare'
    | 'calculatrice'
    | 'sac'
    | 'chapelet'
    | 'cle'
    | 'telephone'
    | 'epee'
    | 'appareil-photo'
    | 'yeux-caches'
    | 'bouquet'
    | 'cafe'
    | 'baguette'
    | 'cuillere'
    | 'cigare';
  pointInterrogation?: boolean;
}

/** Choix proposés par l'atelier (libellés en français). */
export const CHOIX = {
  tete: { humain: 'Humain', pigeon: 'Pigeon', raton: 'Raton laveur', alien: 'Alien', baleine: 'Baleine', casque: 'Casque de chevalier' },
  coiffure: {
    court: 'Courts',
    long: 'Longs',
    chignon: 'Chignon',
    gomina: 'Gominés',
    afro: 'Afro',
    locks: 'Dreadlocks',
    herisse: 'En pétard',
    degarni: 'Dégarni',
    tonsure: 'Tonsure',
    chauve: 'Chauve',
    banane: 'Banane (rock)',
  },
  habit: {
    normal: 'Haut + pantalon',
    costume: 'Costume (chemise blanche)',
    cuir: 'Blouson de cuir',
    survetement: 'Survêtement',
    capuche: 'Sweat à capuche',
    haillons: 'Haillons rapiécés',
    fourrure: 'Manteau de fourrure',
    thobe: 'Tunique longue (thobe)',
    robe: 'Robe de bure',
    imper: 'Imperméable',
    armure: 'Armure',
  },
  motif: { aucun: 'Uni', fleurs: 'Fleurs', rayures: 'Rayures', 'fines-rayures': 'Fines rayures (mafieux)', carreaux: 'Carreaux' },
  chapeau: {
    aucun: 'Aucun',
    visiere: 'Casquette',
    'casquette-envers': "Casquette à l'envers",
    feutre: 'Chapeau feutre',
    'haut-de-forme': 'Haut-de-forme',
    bonnet: 'Bonnet',
    'bonnet-rasta': 'Bonnet rasta',
    bandana: 'Bandana',
    keffieh: 'Keffieh',
    'casque-moto': 'Casque de moto',
    voile: 'Voile de mariée',
    couronne: 'Couronne',
  },
  echarpe: { aucune: 'Aucune', tricolore: 'Tricolore (maire)', miss: 'Miss (rose)', doree: 'Dorée' },
  lunettes: { aucune: 'Aucunes', rondes: 'Rondes', soleil: 'De soleil' },
  accessoire: {
    aucun: 'Aucun',
    canne: 'Canne',
    deambulateur: 'Déambulateur',
    mallette: 'Mallette',
    bouteille: 'Bouteille (sac en papier)',
    micro: 'Micro',
    guitare: 'Guitare',
    sac: 'Sac à main',
    calculatrice: 'Calculatrice',
    chapelet: 'Chapelet',
    cle: 'Clé à molette',
    telephone: 'Téléphone (selfie)',
    epee: 'Épée',
    'appareil-photo': 'Appareil photo',
    'yeux-caches': "Yeux cachés dans l'habit",
    bouquet: 'Bouquet de fleurs',
    cafe: 'Gobelet de café',
    baguette: 'Baguette magique',
    cuillere: 'Cuillère en bois',
    cigare: 'Gros cigare',
  },
} as const;

const OUTLINE = hex('#1a1020');
const WHITE = hex('#ffffff');
const DARK = hex('#1a1020');

export interface Pose {
  dy: number; // décalage vertical du corps entier
  headDy: number; // décalage de la tête (respiration)
  legs: 0 | 1 | 2 | 3; // phase de marche
  sitting: boolean;
  arm: number; // bras levé (0 ou 1)
}

function habitOf(s: CharSpec): NonNullable<CharSpec['habit']> {
  return s.habit ?? (s.robe ? 'robe' : 'normal');
}

function drawCape(p: Pix, s: CharSpec, pose: Pose): void {
  if (!s.cape) return;
  const c = hex(s.cape);
  const y0 = 19 + pose.dy + (pose.sitting ? 1 : 0);
  const h = pose.sitting ? 8 : 11;
  p.rect(8, y0 - 1, 5, h, c);
  p.rect(7, y0 + 3, 2, h - 4, shade(c, -0.2));
  p.rect(12, y0, 1, h - 1, hex('#a82a3a')); // doublure rouge
  // col relevé
  p.rect(10, y0 - 3, 2, 3, c);
}

/** Queue rayée de raton laveur, qui dépasse derrière. */
function drawTail(p: Pix, s: CharSpec, pose: Pose): void {
  if (s.tete !== 'raton') return;
  const fur = hex(s.peau);
  const y = (pose.sitting ? 25 : 26) + pose.dy;
  for (let i = 0; i < 5; i++) p.rect(10 - i, y + Math.floor(i / 2), 1, 2, i % 2 ? hex('#2a2430') : fur);
}

function drawLegs(p: Pix, s: CharSpec, pose: Pose): void {
  const habit = habitOf(s);
  const coat = isLong(habit);
  const pant = coat ? hex(s.haut) : hex(s.bas);
  const shoe = habit === 'armure' ? shade(hex(s.bas), -0.3) : habit === 'thobe' ? shade(hex(s.peau), -0.15) : hex('#2a2030');
  const y0 = 26 + pose.dy;
  if (pose.sitting) {
    // assis sur un tabouret de bar : cuisses à plat vers l'avant, bas des jambes qui pend
    if (habit === 'robe') {
      const r = shade(hex(s.haut), -0.1);
      p.rect(12, y0, 9, 2, r);
      p.rect(18, y0 + 2, 3, 2, r);
    } else {
      p.rect(13, y0, 8, 2, pant);
      p.rect(18, y0 + 2, 3, 2, shade(coat ? hex(s.bas) : pant, -0.1));
    }
    p.rect(18, y0 + 4, 4, 1, shoe);
    return;
  }
  if (habit === 'robe') {
    const r = hex(s.haut);
    p.rect(11, y0, 10, 4, shade(r, -0.1));
    const off = pose.legs === 1 ? 1 : pose.legs === 3 ? -1 : 0;
    p.rect(12 + off, y0 + 4, 3, 1, shoe);
    p.rect(17 - off, y0 + 4, 3, 1, shoe);
    return;
  }
  const leg = coat ? hex(s.bas) : pant;
  const back = pose.legs === 1 ? -2 : pose.legs === 3 ? 2 : 0;
  const front = -back;
  p.rect(13 + back, y0, 3, 4, shade(leg, -0.2));
  p.rect(13 + back, y0 + 4, 3, 1, shoe);
  p.rect(16 + front, y0, 3, 4, leg);
  p.rect(16 + front, y0 + 4, 4, 1, shoe);
  if (habit === 'armure') {
    p.set(17 + front, y0 + 1, shade(leg, 0.4)); // genouillère
    p.set(14 + back, y0 + 1, shade(leg, 0.2));
  } else if (habit === 'survetement') {
    p.rect(18 + front, y0, 1, 4, WHITE); // bande blanche
  } else if (habit === 'haillons') {
    p.rect(17 + front, y0 + 1, 2, 2, hex('#a08050')); // genou rapiécé
  }
}

/** Habits qui descendent jusqu'aux chevilles. */
function isLong(habit: NonNullable<CharSpec['habit']>): boolean {
  return habit === 'imper' || habit === 'thobe' || habit === 'fourrure';
}

function drawPattern(p: Pix, s: CharSpec, x: number, y: number, w: number, h: number): void {
  const top = hex(s.haut);
  if (s.motif === 'rayures') {
    for (let j = 1; j < h; j += 2) p.rect(x + 2, y + j, w - 2, 1, shade(top, -0.22));
  } else if (s.motif === 'fines-rayures') {
    for (let i = 3; i < w; i += 2) p.rect(x + i, y, 1, h, shade(top, 0.28));
  } else if (s.motif === 'carreaux') {
    for (let j = 1; j < h; j += 3) p.rect(x + 2, y + j, w - 2, 1, shade(top, -0.28));
    for (let i = 3; i < w; i += 3) p.rect(x + i, y, 1, h, shade(top, -0.28));
    for (let j = 1; j < h; j += 3) for (let i = 3; i < w; i += 3) p.set(x + i, y + j, shade(top, 0.3));
  } else if (s.motif === 'fleurs') {
    const a = hex('#ffe066');
    const b = hex('#ff7ab0');
    for (const [dx, dy, c] of [[3, 1, a], [7, 3, b], [4, 5, b], [8, 6, a], [6, 0, b]] as [number, number, RGBA][])
      if (dy < h) p.set(x + dx, y + dy, c);
  }
}

function drawBody(p: Pix, s: CharSpec, pose: Pose): void {
  const habit = habitOf(s);
  const top = hex(s.haut);
  const y0 = 19 + pose.dy + (pose.sitting ? 1 : 0);
  if (habit === 'thobe' || habit === 'fourrure') {
    // longue tunique (ou manteau) jusqu'aux chevilles
    const len = pose.sitting ? 8 : 11;
    p.rect(11, y0, 10, len, top);
    p.rect(11, y0, 2, len, shade(top, -0.15));
    if (habit === 'thobe') {
      p.rect(16, y0, 1, 3, shade(top, -0.2)); // col boutonné
      if (!pose.sitting) p.rect(18, y0 + 6, 1, len - 6, shade(top, -0.08));
    } else {
      // fourrure : gros col et bords duveteux
      const fluff = shade(top, 0.3);
      p.ellipse(16, y0, 5.5, 2, fluff);
      p.rect(17, y0, 2, len, fluff);
      for (let x = 11; x <= 20; x += 2) p.set(x, y0 + len, fluff);
    }
  } else if (habit === 'imper') {
    // long imperméable jusqu'aux chevilles, ceinture et col relevé
    const len = pose.sitting ? 8 : 11;
    p.rect(11, y0, 10, len, top);
    p.rect(11, y0, 2, len, shade(top, -0.18));
    p.rect(11, y0 + 4, 10, 1, shade(top, -0.3)); // ceinture
    p.line(17, y0, 18, y0 + 3, shade(top, 0.25)); // revers
    p.rect(12, y0 - 2, 2, 3, shade(top, -0.1)); // col
    p.rect(19, y0 - 2, 2, 3, shade(top, 0.1));
    if (!pose.sitting) p.rect(16, y0 + 5, 1, len - 5, shade(top, -0.25)); // fente
  } else {
    p.rect(11, y0, 10, 8, top);
    p.rect(11, y0, 2, 8, shade(top, -0.18)); // ombre côté dos
    p.rect(12, y0 + 6, 8, 1, shade(top, -0.1));
    if (habit === 'armure') {
      p.rect(11, y0 + 3, 10, 1, shade(top, -0.3)); // plaques
      p.rect(13, y0 + 1, 6, 1, shade(top, 0.35)); // reflet
      p.ellipse(19.5, y0 + 1, 2.5, 2, shade(top, 0.2)); // épaulière
    } else drawPattern(p, s, 11, y0, 10, 6);
    if (habit === 'costume') {
      // chemise blanche dans l'ouverture de la veste, revers, bouton
      const shirt = hex('#f4f4f8');
      p.rect(16, y0, 4, 1, shirt);
      p.rect(16, y0 + 1, 3, 1, shirt);
      p.rect(17, y0 + 2, 2, 1, shirt);
      p.set(17, y0 + 3, shirt);
      p.set(15, y0 + 1, shade(top, 0.25));
      p.set(20, y0 + 1, shade(top, 0.25));
      p.set(18, y0 + 5, shade(top, -0.4));
    } else if (habit === 'cuir') {
      p.line(18, y0, 17, y0 + 7, hex('#c8c8d0')); // fermeture éclair
      p.rect(13, y0 - 1, 2, 2, shade(top, 0.2)); // col
      p.rect(19, y0 - 1, 2, 2, shade(top, 0.2));
      p.set(14, y0 + 2, hex('#e0e0e8')); // clous
      p.set(13, y0 + 4, hex('#e0e0e8'));
    } else if (habit === 'survetement') {
      p.rect(17, y0, 1, 7, shade(top, 0.35)); // fermeture
      p.rect(11, y0 + 6, 10, 1, shade(top, -0.25));
    } else if (habit === 'capuche') {
      p.ellipse(11, y0 - 2, 3.5, 3, shade(top, -0.12)); // capuche dans le dos
      p.rect(14, y0 + 4, 6, 2, shade(top, -0.2)); // poche ventrale
      p.set(17, y0 + 1, WHITE); // cordons
      p.set(19, y0 + 2, WHITE);
    } else if (habit === 'haillons') {
      p.rect(13, y0 + 2, 2, 2, hex('#a08050')); // pièces
      p.rect(18, y0 + 4, 2, 2, hex('#6a8a5a'));
      p.set(16, y0 + 1, shade(top, -0.4)); // trou
      for (const x of [12, 15, 19]) p.set(x, y0 + 8, top); // bas effiloché
    }
  }
  if (s.cravate) {
    p.rect(17, y0, 2, 5, hex(s.cravate));
    p.set(17, y0 + 5, hex(s.cravate));
  }
  if (s.collier) {
    const c = hex(s.collier);
    for (let x = 14; x <= 19; x++) p.set(x, y0 + (x === 14 || x === 19 ? 0 : 1), c);
  }
  if (s.echarpe && s.echarpe !== 'aucune') {
    // en travers, de l'épaule à la hanche
    const bands = s.echarpe === 'tricolore' ? ['#2a4ab8', '#f4f4f8', '#d83a3a'] : s.echarpe === 'miss' ? ['#f080c0', '#f8b0dc', '#f080c0'] : ['#e8c040', '#f8e080', '#c89a28'];
    for (let i = 0; i < 7; i++) {
      const c = hex(bands[Math.min(2, Math.floor((i * 3) / 7))]!);
      p.set(13 + i, y0 + i, c);
      p.set(14 + i, y0 + i, c);
    }
  }
  // bras
  const skin = hex(s.peau);
  const sleeve = habit === 'armure' ? shade(top, 0.1) : top;
  const raised = pose.sitting && pose.arm;
  if (s.accessoire === 'telephone' || s.accessoire === 'micro') {
    // bras dessiné devant la tête (drawFront)
  } else if (raised) {
    p.rect(20, y0 - 2, 2, 4, sleeve);
    p.rect(20, y0 - 3, 2, 1, skin);
  } else {
    p.rect(20, y0 + 1, 2, 5, sleeve);
    p.rect(20, y0 + 6, 2, 1, skin);
  }
  if (habit === 'robe') {
    p.rect(11, y0 + 5, 10, 1, hex('#e8d28a')); // cordelette
  }
  switch (s.accessoire) {
    case 'canne': {
      if (pose.sitting) break;
      const wood = hex('#6a4428');
      p.rect(21, y0 + 5, 3, 1, wood); // poignée
      p.rect(23, y0 + 6, 1, 31 - (y0 + 6), wood);
      break;
    }
    case 'mallette':
      p.rect(21, y0 + 7, 6, 4, hex('#4a2e1a'));
      p.rect(22, y0 + 6, 3, 1, hex('#2a1a10'));
      p.set(24, y0 + 8, hex('#e8c860'));
      break;
    case 'bouteille':
      p.rect(21, y0 + 4, 3, 5, hex('#b88a5a')); // sac en papier
      p.rect(22, y0 + 2, 1, 2, hex('#3a7a3a')); // goulot
      break;
    case 'guitare': {
      const wood = hex('#c8803a');
      p.line(16, y0 + 5, 24, y0 - 2, hex('#6a4428')); // manche
      p.ellipse(14.5, y0 + 5.5, 3.5, 2.8, wood);
      p.set(15, y0 + 5, DARK); // rosace
      break;
    }
    case 'calculatrice':
      p.rect(21, y0 + 3, 3, 4, hex('#3b3f4a'));
      p.set(22, y0 + 4, hex('#9be37a'));
      break;
    case 'sac':
      p.rect(8, y0 + 3, 4, 4, hex('#7a3b8f'));
      p.set(9, y0 + 2, hex('#7a3b8f'));
      p.set(10, y0 + 2, hex('#7a3b8f'));
      break;
    case 'chapelet':
      p.rect(15, y0 + 5, 1, 1, hex('#e8d28a'));
      p.rect(16, y0 + 6, 1, 1, hex('#e8d28a'));
      break;
    case 'cle': {
      const m = hex('#b8bcc8');
      p.rect(22, y0 + 2, 1, 6, m);
      p.rect(21, y0 + 1, 3, 1, m);
      p.set(21, y0, m);
      p.set(23, y0, m);
      break;
    }
    case 'epee': {
      if (pose.sitting) break;
      p.rect(22, y0 + 3, 1, 9, hex('#dfe3ea'));
      p.rect(21, y0 + 2, 3, 1, hex('#c8a040'));
      p.set(22, y0 + 1, hex('#8a6a30'));
      break;
    }
    case 'appareil-photo':
      p.line(14, y0, 16, y0 + 3, hex('#2a2a3a'));
      p.rect(16, y0 + 3, 4, 3, hex('#2a2a3a'));
      p.set(19, y0 + 4, hex('#8fd3ff'));
      p.set(17, y0 + 3, hex('#d8d8e0'));
      break;
    case 'bouquet':
      p.rect(21, y0 + 4, 1, 4, hex('#3a8a3a'));
      for (const [x, y, c] of [[20, y0 + 2, '#e84a6a'], [22, y0 + 2, '#f4f0e6'], [21, y0 + 1, '#f0d040'], [23, y0 + 3, '#e87ab8']] as const) p.ellipse(x + 0.5, y + 0.5, 1.2, 1.2, hex(c));
      break;
    case 'cafe':
      p.rect(21, y0 + 3, 3, 4, hex('#f4f0e6'));
      p.rect(21, y0 + 4, 3, 1, hex('#6a4428'));
      p.rect(21, y0 + 2, 3, 1, hex('#2a2a2a'));
      break;
    case 'baguette':
      p.line(21, y0 + 6, 24, y0 + 1, hex('#1a1a1a'));
      p.set(24, y0, hex('#f8f0a0'));
      p.set(25, y0 + 1, hex('#f8f0a0'));
      p.set(23, y0 - 1, hex('#ffffff'));
      break;
    case 'cuillere':
      p.line(21, y0 + 7, 23, y0 + 1, hex('#b07a3a'));
      p.ellipse(23.5, y0, 1.5, 2, hex('#c88a4a'));
      p.set(22, y0 - 1, hex('#e84a3a'));
      break;
    case 'cigare':
      p.rect(20, y0 + 2, 5, 2, hex('#6a3a1a'));
      p.rect(24, y0 + 2, 1, 2, hex('#e85a2a'));
      p.set(25, y0, hex('#c8c8c8', 160));
      p.set(26, y0 - 2, hex('#c8c8c8', 120));
      break;
    case 'yeux-caches': {
      // un deuxième raton jette un œil entre deux boutons
      const fur = hex('#8a8a94');
      p.rect(15, y0 + 5, 5, 3, fur);
      p.rect(15, y0 + 6, 5, 1, hex('#2a2430'));
      p.set(16, y0 + 6, WHITE);
      p.set(18, y0 + 6, WHITE);
      p.set(19, y0 + 7, DARK);
      break;
    }
    default:
      break;
  }
}

function drawHair(p: Pix, s: CharSpec, cy: number, hair: RGBA, skin: RGBA): void {
  switch (s.coiffure) {
    case 'court':
    case 'long':
      p.ellipse(15, cy - 4, 8, 4.5, hair);
      p.rect(8, cy - 4, 5, 6, hair);
      p.rect(20, cy - 6, 3, 2, shade(hair, 0.2));
      break;
    case 'locks':
      p.ellipse(15, cy - 4, 8.5, 4.5, hair);
      p.rect(8, cy - 3, 4, 5, hair);
      p.rect(21, cy - 6, 2, 3, hair);
      for (let x = 10; x <= 20; x += 3) p.set(x, cy - 6, shade(hair, 0.25));
      break;
    case 'herisse':
      p.ellipse(15, cy - 4, 8, 4, hair);
      p.rect(8, cy - 3, 4, 5, hair);
      p.line(10, cy - 6, 8, cy - 10, hair);
      p.line(14, cy - 7, 13, cy - 11, hair);
      p.line(18, cy - 7, 19, cy - 11, hair);
      p.line(21, cy - 5, 24, cy - 8, hair);
      break;
    case 'degarni':
      p.rect(8, cy - 2, 4, 5, hair);
      p.rect(9, cy - 3, 3, 1, hair);
      p.set(17, cy - 6, shade(skin, 0.4));
      p.set(18, cy - 6, shade(skin, 0.4));
      break;
    case 'afro':
      p.ellipse(15, cy - 5, 9, 5, hair);
      p.rect(7, cy - 4, 6, 7, hair);
      p.set(18, cy - 8, shade(hair, 0.25));
      p.set(12, cy - 7, shade(hair, 0.25));
      break;
    case 'gomina':
      p.ellipse(15, cy - 4, 8.5, 4, hair);
      p.rect(8, cy - 3, 4, 5, hair);
      p.line(13, cy - 6, 21, cy - 5, shade(hair, 0.35));
      break;
    case 'chignon':
      p.ellipse(15, cy - 4, 8, 4.5, hair);
      p.rect(8, cy - 4, 5, 7, hair);
      p.ellipse(11, cy - 8, 3.5, 3, shade(hair, -0.1));
      p.set(11, cy - 9, shade(hair, 0.3));
      break;
    case 'tonsure':
      p.rect(8, cy - 2, 4, 5, hair);
      p.ellipse(16, cy - 2, 8, 2, hair);
      p.ellipse(16, cy - 5, 5, 2.5, skin);
      p.set(15, cy - 6, shade(skin, 0.4));
      break;
    case 'chauve':
      p.set(17, cy - 5, shade(skin, 0.4));
      p.set(18, cy - 5, shade(skin, 0.4));
      break;
    case 'banane':
      // grosse banane gominée qui avance au-dessus du front
      p.ellipse(15, cy - 4, 8.5, 4, hair);
      p.rect(8, cy - 3, 4, 6, hair);
      p.ellipse(20, cy - 7, 5, 3, hair);
      p.line(16, cy - 8, 23, cy - 7, shade(hair, 0.35));
      p.rect(11, cy + 1, 1, 4, hair); // rouflaquette
      break;
  }
}

function drawHumanHead(p: Pix, s: CharSpec, cy: number): void {
  const skin = hex(s.peau);
  const hair = s.cheveux ? hex(s.cheveux) : skin;
  // cou
  p.rect(14, cy + 6, 4, 2, shade(skin, -0.2));
  if (s.coiffure === 'long') p.ellipse(13, cy + 2, 7, 8, shade(hair, -0.15));
  if (s.coiffure === 'afro') p.ellipse(13, cy, 8, 8, shade(hair, -0.15));
  if (s.coiffure === 'locks')
    // mèches qui tombent dans le dos
    for (let i = 0; i < 5; i++) p.rect(6 + i * 2, cy - 2, 2, 10 + (i % 2) * 2, i % 2 ? hair : shade(hair, -0.25));
  p.ellipse(16, cy, 8, 7.5, skin);
  p.ellipse(13, cy + 1, 4, 5, shade(skin, -0.08)); // ombre arrière
  // oreille
  p.rect(10, cy, 2, 3, shade(skin, -0.15));
  drawHair(p, s, cy, hair, skin);
  // yeux
  p.rect(16, cy, 1, 2, DARK);
  p.rect(20, cy, 1, 2, DARK);
  p.set(16, cy, WHITE);
  p.set(20, cy, WHITE);
  // joue + bouche
  p.set(21, cy + 3, shade(hex('#ff7a8a'), 0.2));
  p.rect(18, cy + 4, 2, 1, shade(skin, -0.45));
  if (s.crocs) {
    p.set(18, cy + 5, WHITE);
    p.set(20, cy + 5, WHITE);
  }
  if (s.dentOr) p.set(19, cy + 4, hex('#ffd75e'));
  if (s.cernes) {
    const c = hex('#7a5a8a');
    p.rect(15, cy + 2, 2, 1, c);
    p.rect(19, cy + 2, 2, 1, c);
  }
  if (s.barbe) {
    const b = hex(s.barbe);
    p.rect(14, cy + 3, 9, 3, b);
    p.rect(18, cy + 4, 2, 1, shade(b, -0.4));
  }
  if (s.moustache) {
    // une belle moustache… un peu de travers
    const m = hex(s.moustache);
    p.rect(17, cy + 3, 6, 2, m);
    p.set(16, cy + 5, m);
    p.set(23, cy + 5, m);
    p.set(19, cy + 3, shade(m, 0.3));
  }
  if (s.cigare) {
    p.rect(20, cy + 4, 5, 1, hex('#6a4428'));
    p.set(25, cy + 4, hex('#ff7a2a'));
    p.set(26, cy + 2, [200, 200, 210, 160]);
    p.set(25, cy + 1, [200, 200, 210, 110]);
  }
  drawGlasses(p, s, cy);
}

function drawGlasses(p: Pix, s: CharSpec, cy: number): void {
  if (s.lunettes === 'rondes') {
    const g = hex('#2a2a3a');
    for (const ex of [16, 20]) {
      p.rect(ex - 1, cy - 2, 3, 1, g);
      p.rect(ex - 1, cy + 2, 3, 1, g);
      p.rect(ex - 2, cy - 1, 1, 3, g);
      p.rect(ex + 2, cy - 1, 1, 3, g);
      p.rect(ex - 1, cy - 1, 3, 3, [200, 230, 255, 70]);
    }
    p.line(11, cy, 13, cy, g);
  } else if (s.lunettes === 'soleil') {
    const g = hex('#111118');
    p.rect(15, cy - 1, 3, 3, g);
    p.rect(19, cy - 1, 3, 3, g);
    p.rect(17, cy - 1, 2, 1, g);
    p.line(12, cy - 1, 15, cy - 1, g);
    p.set(15, cy - 1, hex('#8fd3ff'));
    p.set(19, cy - 1, hex('#8fd3ff'));
  }
}

function drawPigeonHead(p: Pix, cy: number): void {
  const grey = hex('#8a90a8');
  p.rect(14, cy + 6, 4, 2, hex('#5e8f7a'));
  p.ellipse(16, cy, 7.5, 7, grey);
  p.ellipse(13, cy + 1, 4, 5, shade(grey, -0.12));
  // reflets du cou
  p.rect(10, cy + 4, 12, 2, hex('#5e8f7a'));
  p.rect(12, cy + 5, 8, 1, hex('#8a5ea0'));
  // bec
  p.rect(23, cy + 1, 3, 2, hex('#e8a23a'));
  p.set(26, cy + 2, hex('#c07a20'));
  p.rect(22, cy, 2, 1, hex('#f2eee6'));
  // oeil orange
  p.rect(18, cy - 1, 3, 3, hex('#f08a24'));
  p.set(19, cy, DARK);
  p.set(20, cy - 1, WHITE);
}

function drawRaccoonHead(p: Pix, s: CharSpec, cy: number): void {
  const fur = hex(s.peau);
  const pale = hex('#e8e8ee');
  p.rect(14, cy + 6, 4, 2, shade(fur, -0.2));
  // oreilles
  p.ellipse(11.5, cy - 6, 2.5, 2.5, fur);
  p.ellipse(18.5, cy - 7, 2.5, 2.5, fur);
  p.set(11, cy - 6, shade(fur, -0.45));
  p.set(18, cy - 7, shade(fur, -0.45));
  p.ellipse(16, cy, 8, 7, fur);
  p.ellipse(13, cy + 1, 4, 5, shade(fur, -0.1));
  // masque noir et sourcils blancs
  p.rect(15, cy - 3, 8, 1, pale);
  p.rect(14, cy - 2, 10, 3, hex('#2a2430'));
  p.set(17, cy - 1, WHITE);
  p.set(21, cy - 1, WHITE);
  // museau
  p.ellipse(21, cy + 3, 3.5, 2.5, pale);
  p.rect(24, cy + 1, 1, 2, DARK);
  p.set(21, cy + 5, shade(fur, -0.4));
}

function drawAlienHead(p: Pix, s: CharSpec, cy: number): void {
  const skin = hex(s.peau);
  const ball = hex('#ffe066');
  // antennes
  p.line(14, cy - 7, 12, cy - 10, shade(skin, -0.2));
  p.line(18, cy - 7, 20, cy - 10, shade(skin, -0.2));
  p.ellipse(12, cy - 11, 1.5, 1.5, ball);
  p.ellipse(20, cy - 11, 1.5, 1.5, ball);
  p.rect(14, cy + 6, 4, 2, shade(skin, -0.2));
  p.ellipse(16, cy - 1, 8.5, 8, skin);
  p.ellipse(13, cy, 4, 6, shade(skin, -0.1));
  // grands yeux noirs
  p.ellipse(17.5, cy + 0.5, 2, 2.5, DARK);
  p.ellipse(21.8, cy + 0.5, 1.6, 2.3, DARK);
  p.set(17, cy - 1, WHITE);
  p.set(21, cy - 1, WHITE);
  p.rect(19, cy + 5, 2, 1, shade(skin, -0.45));
  drawGlasses(p, s, cy);
}

function drawWhaleHead(p: Pix, s: CharSpec, cy: number): void {
  const skin = hex(s.peau);
  const belly = hex('#e8eef4');
  const spray = hex('#8fd3ff');
  // jet d'eau
  p.rect(14, cy - 10, 1, 3, spray);
  p.set(13, cy - 11, spray);
  p.set(15, cy - 11, spray);
  p.set(12, cy - 12, spray);
  p.set(16, cy - 12, spray);
  p.rect(14, cy + 7, 4, 1, shade(skin, -0.2));
  p.ellipse(16, cy + 1, 9.5, 7.5, skin);
  p.ellipse(12, cy + 1, 4.5, 6, shade(skin, -0.12));
  // ventre clair et bouche en grand sourire
  p.ellipse(19, cy + 5.5, 6, 2.2, belly);
  p.line(15, cy + 6, 23, cy + 6, shade(belly, -0.15));
  p.line(15, cy + 3, 25, cy + 3, shade(skin, -0.45));
  p.set(14, cy + 2, shade(skin, -0.45));
  p.rect(20, cy, 2, 2, DARK);
  p.set(20, cy, WHITE);
  drawGlasses(p, s, cy);
}

function drawHelmet(p: Pix, s: CharSpec, cy: number): void {
  const metal = hex('#b0b4c0');
  const plume = hex(s.cheveux ?? '#c4373b');
  p.ellipse(11, cy - 8, 4.5, 2, plume);
  p.ellipse(8, cy - 6, 2.5, 2, shade(plume, -0.15));
  p.rect(14, cy + 6, 4, 2, shade(metal, -0.3));
  p.ellipse(16, cy, 8, 7.5, metal);
  p.ellipse(13, cy + 1, 4, 5, shade(metal, -0.15));
  p.rect(14, cy - 6, 6, 1, shade(metal, 0.4)); // reflet
  p.rect(15, cy - 1, 9, 2, DARK); // fente de la visière
  p.set(19, cy - 1, metal);
  for (const x of [19, 21, 23]) p.set(x, cy + 3, shade(metal, -0.45));
}

function drawHat(p: Pix, s: CharSpec, cy: number): void {
  const hc = hex(s.chapeauCouleur ?? '#333333');
  switch (s.chapeau) {
    case 'visiere':
      p.rect(9, cy - 6, 14, 2, hc);
      p.rect(19, cy - 5, 7, 2, shade(hc, 0.2));
      p.set(25, cy - 4, shade(hc, -0.3));
      break;
    case 'feutre':
      p.rect(6, cy - 6, 20, 2, shade(hc, -0.1));
      p.rect(9, cy - 11, 14, 5, hc);
      p.rect(9, cy - 7, 14, 1, hex('#c4373b'));
      p.set(12, cy - 10, shade(hc, 0.3));
      break;
    case 'haut-de-forme':
      p.rect(7, cy - 6, 18, 2, shade(hc, -0.1));
      p.rect(10, cy - 12, 12, 6, hc);
      p.rect(10, cy - 8, 12, 1, hex('#c4373b'));
      p.rect(11, cy - 12, 1, 4, shade(hc, 0.3));
      break;
    case 'bonnet':
      p.ellipse(15.5, cy - 4, 8.5, 4.5, hc);
      p.rect(7, cy - 3, 17, 2, shade(hc, -0.2));
      p.ellipse(15, cy - 9, 2, 2, WHITE);
      break;
    case 'casquette-envers':
      p.ellipse(15.5, cy - 5, 8, 3.5, hc);
      p.rect(8, cy - 5, 15, 2, hc);
      p.rect(3, cy - 4, 6, 2, shade(hc, 0.2)); // visière dans le dos
      p.set(16, cy - 8, shade(hc, 0.3));
      break;
    case 'bonnet-rasta': {
      // gros bonnet qui tombe dans le dos, rayé rouge / jaune / vert
      const bands = [hex('#c4373b'), hex('#f0d040'), hex('#3a9a4a')];
      for (let y = cy - 10; y <= cy - 2; y++)
        for (let x = 4; x <= 24; x++) {
          const dx = (x + 0.5 - 13.5) / 10.5;
          const dy = (y + 0.5 - (cy - 4.5)) / 5.5;
          if (dx * dx + dy * dy <= 1) p.set(x, y, bands[Math.min(2, Math.floor((y - (cy - 10)) / 3))]!);
        }
      p.rect(8, cy - 3, 16, 1, hex('#1a1020'));
      break;
    }
    case 'bandana':
      p.ellipse(15.5, cy - 4, 8, 3.5, hc);
      p.rect(8, cy - 4, 15, 2, hc);
      for (const [x, y] of [[11, cy - 5], [15, cy - 6], [19, cy - 5], [13, cy - 3]] as [number, number][]) p.set(x, y, WHITE);
      p.set(6, cy - 3, hc); // nœud
      p.set(5, cy - 2, hc);
      p.set(6, cy - 1, hc);
      break;
    case 'keffieh': {
      // étoffe sur la tête qui tombe sur les épaules, tenue par un cordon noir
      const cloth = s.chapeauCouleur ? hc : hex('#f4f4f8');
      p.ellipse(15, cy - 4, 9, 4.5, cloth);
      p.rect(6, cy - 4, 7, 13, cloth);
      p.rect(7, cy - 1, 1, 10, shade(cloth, -0.12));
      p.rect(12, cy - 2, 1, 9, shade(cloth, -0.2)); // pli le long de la joue
      p.rect(8, cy - 6, 16, 2, hex('#1a1418'));
      break;
    }
    case 'voile': {
      const v: RGBA = [248, 248, 255, 200];
      p.ellipse(14, cy - 5, 8, 3.5, v);
      p.rect(5, cy - 4, 7, 15, v);
      p.rect(6, cy + 2, 1, 8, [220, 220, 235, 200]);
      for (const x of [10, 14, 18]) p.set(x, cy - 7, hex('#f8f0a0')); // petites perles
      break;
    }
    case 'couronne': {
      const g = s.chapeauCouleur ? hc : hex('#e8c040');
      p.rect(10, cy - 9, 12, 3, g);
      for (const x of [10, 14, 18, 21]) p.rect(x, cy - 11, 1, 2, g);
      p.set(15, cy - 8, hex('#d83a3a'));
      p.set(19, cy - 8, hex('#3a8ad8'));
      break;
    }
    case 'casque-moto':
      p.ellipse(16, cy - 1, 9, 8.5, hc);
      p.ellipse(12.5, cy, 4.5, 6, shade(hc, -0.15));
      p.rect(16, cy - 2, 9, 4, hex('#2a3a4a')); // visière teintée
      p.rect(17, cy - 2, 3, 1, hex('#8fb8d8'));
      p.rect(12, cy - 8, 6, 1, shade(hc, 0.35));
      break;
    default:
      break;
  }
}

/** Ce qui se dessine devant la tête (téléphone tenu en l'air). */
function drawFront(p: Pix, s: CharSpec, pose: Pose): void {
  const y0 = 19 + pose.dy + (pose.sitting ? 1 : 0);
  if (s.accessoire === 'micro') {
    const sleeve = hex(s.haut);
    p.line(21, y0, 23, y0 - 3, sleeve);
    p.line(22, y0, 24, y0 - 3, sleeve);
    p.set(24, y0 - 4, hex(s.peau));
    p.rect(24, y0 - 6, 1, 2, DARK); // manche du micro
    p.rect(24, y0 - 8, 2, 2, hex('#a8acb8')); // grille
    return;
  }
  if (s.accessoire === 'deambulateur' && !pose.sitting) {
    const m = hex('#b8bcc8');
    p.rect(22, y0 + 4, 7, 1, m); // poignée
    p.rect(23, y0 + 4, 1, 31 - (y0 + 4), m);
    p.rect(28, y0 + 4, 1, 31 - (y0 + 4), m);
    p.rect(23, y0 + 8, 6, 1, shade(m, -0.2));
    p.set(23, 31, DARK);
    p.set(28, 31, DARK);
    return;
  }
  if (s.accessoire !== 'telephone') return;
  // bras tendu vers le haut, téléphone face à elle
  const sleeve = hex(s.haut);
  p.line(21, y0, 25, y0 - 4, sleeve);
  p.line(22, y0, 26, y0 - 4, sleeve);
  p.set(26, y0 - 5, hex(s.peau));
  p.rect(25, y0 - 10, 3, 5, hex('#2a2a3a'));
  p.rect(25, y0 - 9, 1, 3, hex('#8fd3ff'));
}

/** Copains de la bande : même allure, autres couleurs. */
function friendOf(s: CharSpec, k: 0 | 1): CharSpec {
  const hair = ['#f0d060', '#1a1418', '#c4373b', '#6a4428'];
  const tops = ['#3ad870', '#ff5aa8', '#2f62c4', '#f0d060'];
  const skins = ['#c89070', '#f0c8a0', '#8a5a3a'];
  const differ = (l: string[], v: string | undefined, i: number) => l.filter((x) => x !== v)[i % (l.length - 1)]!;
  return {
    ...s,
    bande: false,
    accessoire: 'aucun',
    cigare: false,
    peau: differ(skins, s.peau, k),
    cheveux: differ(hair, s.cheveux, k),
    haut: differ(tops, s.haut, k),
    coiffure: k === 0 ? (s.coiffure === 'long' ? 'court' : 'long') : 'herisse',
    chapeau: k === 0 ? 'aucun' : s.chapeau,
    lunettes: k === 0 ? s.lunettes : 'aucune',
  };
}

function drawFrame(p: Pix, ox: number, oy: number, s: CharSpec, pose: Pose): void {
  if (s.bande) {
    // les copains restent debout derrière, un peu décalés
    const cell = new Pix(32, 32);
    const stand: Pose = { dy: 0, headDy: pose.headDy, legs: pose.sitting ? 0 : (((pose.legs + 2) % 4) as Pose['legs']), sitting: false, arm: 0 };
    cell.blit(drawFigure(friendOf(s, 0), stand), -7, 0);
    cell.blit(drawFigure(friendOf(s, 1), stand), 6, -1);
    cell.blit(drawFigure(s, pose), 0, 0);
    p.blit(cell, ox, oy);
    return;
  }
  p.blit(drawFigure(s, pose), ox, oy);
}

/** Un personnage seul, contour compris, dans une case de 32×32. */
export function drawFigure(s: CharSpec, pose: Pose): Pix {
  const f = new Pix(32, 32);
  drawCape(f, s, pose);
  drawTail(f, s, pose);
  drawLegs(f, s, pose);
  drawBody(f, s, pose);
  const cy = 12 + pose.dy + pose.headDy + (pose.sitting ? 1 : 0);
  switch (s.tete ?? 'humain') {
    case 'pigeon':
      drawPigeonHead(f, cy);
      break;
    case 'raton':
      drawRaccoonHead(f, s, cy);
      break;
    case 'alien':
      drawAlienHead(f, s, cy);
      break;
    case 'baleine':
      drawWhaleHead(f, s, cy);
      break;
    case 'casque':
      drawHelmet(f, s, cy);
      break;
    default:
      drawHumanHead(f, s, cy);
  }
  if (s.tete !== 'casque') drawHat(f, s, cy);
  drawFront(f, s, pose);
  if (s.pointInterrogation) {
    f.rect(15, cy - 4, 3, 1, WHITE);
    f.set(18, cy - 3, WHITE);
    f.set(18, cy - 2, WHITE);
    f.set(17, cy - 1, WHITE);
    f.set(16, cy, WHITE);
    f.set(16, cy + 2, WHITE);
  }
  f.outline(OUTLINE);
  return f;
}

export function drawSingle(s: CharSpec): Pix {
  const p = new Pix(32, 32);
  drawFrame(p, 0, 0, s, { dy: 0, headDy: 0, legs: 0, sitting: false, arm: 0 });
  return p;
}

export function drawSheet(s: CharSpec): Pix {
  const p = new Pix(128, 96);
  const idle: Pose[] = [0, 0, 1, 1].map((h) => ({ dy: 0, headDy: h, legs: 0, sitting: false, arm: 0 }));
  const walk: Pose[] = ([0, 1, 2, 3] as const).map((l) => ({
    dy: l % 2 === 1 ? -1 : 0,
    headDy: 0,
    legs: l,
    sitting: false,
    arm: 0,
  }));
  const sit: Pose[] = [0, 1, 0, 1].map((a, i) => ({ dy: 0, headDy: i === 2 ? 1 : 0, legs: 0, sitting: true, arm: a }));
  [idle, walk, sit].forEach((row, r) => row.forEach((pose, c) => drawFrame(p, c * 32, r * 32, s, pose)));
  return p;
}

/** Dessine selon le format demandé (planche complète par défaut). */
export function drawCharacter(s: CharSpec): Pix {
  return s.format === 'simple' ? drawSingle(s) : drawSheet(s);
}

export const OUTLINE_COLOR: RGBA = OUTLINE;
