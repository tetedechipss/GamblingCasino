// Effets réutilisables : cartes bonus, traits de patron et arbre de Réputation utilisent les mêmes codes.
// Ce fichier additionne tous les effets actifs en un seul objet « Mods » que la simulation consulte.
import type { Content, Effet, GameState } from './types.ts';

export interface Mods {
  /** Multiplicateur de revenu par catégorie de jeu. */
  revenu: { machine: number; table: number };
  /** +x % par objet de cette catégorie qui en touche un autre de la même catégorie. */
  voisins: { cible: 'machine' | 'table'; parVoisin: number }[];
  /** ×mult si on possède au moins « min » objets de cette catégorie. */
  seuils: { cible: 'machine' | 'table'; min: number; mult: number }[];
  /** ×mult si on possède moins de « max » objets de cette catégorie. */
  peu: { cible: 'machine' | 'table'; max: number; mult: number }[];
  /** ×mult pour une table dont toutes les places sont prises (1 = sans effet). */
  tableComplete: number;
  /** Places en plus à chaque table. */
  placesEnPlus: number;
  /** Bonus qui grandit tant qu'une table reste pleine. */
  telepathe: { parMinute: number; max: number } | null;
  sansPanne: boolean;
  arrivees: number;
  generosite: number;
  /** Chance qu'un client content amène quelqu'un. */
  boucheAOreille: number;
  /** Jouer debout près des tables, à cette part du revenu (0 = impossible). */
  debout: number;
  /** Visites régulières (car de retraités, baleine…). */
  visites: { id: string; periode: number; nombre: number; client: string }[];
  /** Demi-étoiles en plus (et limite du lieu relevée d'autant). */
  qualite: number;
  /** Chances des clients rares et légendaires. */
  rares: number;
  patience: number;
  /** Effets positifs de la décoration. */
  deco: number;
  vitesseEmployes: number;
  ramassageMain: number;
  /** Expulser un tricheur rapporte autant de secondes de revenu. */
  expulsion: number;
  horsLigne: number;
  /** Heures d'absence comptées en plus pour les gains hors ligne. */
  horsLigneHeures: number;
  /** Argent en plus au départ d'un nouveau lieu (multiplié par le multiplicateur du lieu). */
  argentDepart: number;
  /** Employés offerts à l'arrivée dans un nouveau lieu. */
  employesOfferts: string[];
  /** Cartes proposées en plus à chaque choix. */
  choixCartes: number;
  /** Prix des équipements (0,9 = −10 %). */
  prix: number;
  /** Vitesse de marche des clients. */
  vitesseClients: number;
  /** Chances des raretés (rare et au-delà) aux tirages de cartes et de traits. */
  chance: number;
  /** Plus aucun tricheur n'entre. */
  sansTricheur: boolean;
  /** Pourboires des clients. */
  pourboires: number;
  /** Part de patience de départ gagnée par un client qui reçoit un verre. */
  verrePatience: number;
  /** Multiplicateur des effets (👥, ⭐) des bars. */
  bar: number;
  /** Verres en plus sur le plateau d'un serveur. */
  plateau: number;
  vitesseServeurs: number;
  /** Part de patience de départ en plus quand un serveur sert un client. */
  servicePatience: number;
  spectaclePrix: number;
  spectacleRepos: number;
  spectacleBonus: number;
  spectacleDuree: number;
  /** Un tour raté donne le bonus complet. */
  spectacleReussi: boolean;
}

export function emptyMods(): Mods {
  return {
    revenu: { machine: 1, table: 1 },
    voisins: [],
    seuils: [],
    peu: [],
    tableComplete: 1,
    placesEnPlus: 0,
    telepathe: null,
    sansPanne: false,
    arrivees: 1,
    generosite: 1,
    boucheAOreille: 0,
    debout: 0,
    visites: [],
    qualite: 0,
    rares: 1,
    patience: 1,
    deco: 1,
    vitesseEmployes: 1,
    ramassageMain: 1,
    expulsion: 0,
    horsLigne: 1,
    horsLigneHeures: 0,
    argentDepart: 0,
    employesOfferts: [],
    choixCartes: 0,
    prix: 1,
    vitesseClients: 1,
    chance: 1,
    sansTricheur: false,
    pourboires: 1,
    verrePatience: 0,
    bar: 1,
    plateau: 0,
    vitesseServeurs: 1,
    servicePatience: 0,
    spectaclePrix: 1,
    spectacleRepos: 1,
    spectacleBonus: 1,
    spectacleDuree: 1,
    spectacleReussi: false,
  };
}

/** Additionne des effets. `n` = nombre de fois (niveaux de l'arbre de Réputation). */
export function applyEffet(m: Mods, e: Effet, source: string, n = 1): void {
  const cibles = (c: 'machine' | 'table' | 'tout'): ('machine' | 'table')[] => (c === 'tout' ? ['machine', 'table'] : [c]);
  for (let k = 0; k < n; k++)
    switch (e.code) {
      case 'revenu':
        for (const c of cibles(e.cible)) m.revenu[c] *= e.mult;
        break;
      case 'revenu-voisins':
        for (const c of cibles(e.cible)) m.voisins.push({ cible: c, parVoisin: e.parVoisin });
        break;
      case 'revenu-seuil':
        for (const c of cibles(e.cible)) m.seuils.push({ cible: c, min: e.min, mult: e.mult });
        break;
      case 'revenu-peu':
        for (const c of cibles(e.cible)) m.peu.push({ cible: c, max: e.max, mult: e.mult });
        break;
      case 'table-complete':
        m.tableComplete *= e.mult;
        break;
      case 'places-en-plus':
        m.placesEnPlus += e.n;
        break;
      case 'telepathe':
        m.telepathe = { parMinute: (m.telepathe?.parMinute ?? 0) + e.parMinute, max: (m.telepathe?.max ?? 0) + e.max };
        break;
      case 'sans-panne':
        m.sansPanne = true;
        break;
      case 'arrivees':
        m.arrivees *= e.mult;
        break;
      case 'generosite':
        m.generosite *= e.mult;
        break;
      case 'bouche-a-oreille':
        m.boucheAOreille = Math.min(1, m.boucheAOreille + e.chance);
        break;
      case 'debout':
        m.debout = Math.max(m.debout, e.part);
        break;
      case 'visite':
        m.visites.push({ id: `${source}#${k}`, periode: e.periode, nombre: e.nombre, client: e.client });
        break;
      case 'qualite':
        m.qualite += e.plus;
        break;
      case 'rares':
        m.rares *= e.mult;
        break;
      case 'patience':
        m.patience *= e.mult;
        break;
      case 'deco':
        m.deco *= e.mult;
        break;
      case 'vitesse-employes':
        m.vitesseEmployes *= e.mult;
        break;
      case 'ramassage-main':
        m.ramassageMain *= e.mult;
        break;
      case 'expulsion':
        m.expulsion += e.secondes;
        break;
      case 'hors-ligne':
        m.horsLigne *= e.mult;
        break;
      case 'hors-ligne-heures':
        m.horsLigneHeures += e.plus;
        break;
      case 'argent-depart':
        m.argentDepart += e.montant;
        break;
      case 'employe-offert':
        m.employesOfferts.push(e.employe);
        break;
      case 'choix-cartes':
        m.choixCartes += e.plus;
        break;
      case 'prix':
        m.prix *= e.mult;
        break;
      case 'vitesse-clients':
        m.vitesseClients *= e.mult;
        break;
      case 'chance':
        m.chance *= e.mult;
        break;
      case 'sans-tricheur':
        m.sansTricheur = true;
        break;
      case 'pourboires':
        m.pourboires *= e.mult;
        break;
      case 'verre-patience':
        m.verrePatience += e.plus;
        break;
      case 'bar':
        m.bar *= e.mult;
        break;
      case 'plateau':
        m.plateau += e.plus;
        break;
      case 'vitesse-serveurs':
        m.vitesseServeurs *= e.mult;
        break;
      case 'service-patience':
        m.servicePatience += e.plus;
        break;
      case 'spectacle-prix':
        m.spectaclePrix *= e.mult;
        break;
      case 'spectacle-repos':
        m.spectacleRepos *= e.mult;
        break;
      case 'spectacle-bonus':
        m.spectacleBonus *= e.mult;
        break;
      case 'spectacle-duree':
        m.spectacleDuree *= e.mult;
        break;
      case 'spectacle-reussi':
        m.spectacleReussi = true;
        break;
    }
}

/** Tous les codes d'effets connus (pour vérifier les fichiers de données). */
export const CODES_EFFETS = [
  'revenu',
  'revenu-voisins',
  'revenu-seuil',
  'revenu-peu',
  'table-complete',
  'places-en-plus',
  'telepathe',
  'sans-panne',
  'arrivees',
  'generosite',
  'bouche-a-oreille',
  'debout',
  'visite',
  'qualite',
  'rares',
  'patience',
  'deco',
  'vitesse-employes',
  'ramassage-main',
  'expulsion',
  'hors-ligne',
  'hors-ligne-heures',
  'argent-depart',
  'employe-offert',
  'choix-cartes',
  'prix',
  'vitesse-clients',
  'chance',
  'sans-tricheur',
  'pourboires',
  'verre-patience',
  'bar',
  'plateau',
  'vitesse-serveurs',
  'service-patience',
  'spectacle-prix',
  'spectacle-repos',
  'spectacle-bonus',
  'spectacle-duree',
  'spectacle-reussi',
] as const;

/**
 * Les versions d'une même carte qu'on possède s'additionnent : « Tables +10 % » et « Tables +20 % » donnent +30 %
 * (et non ×1,32). Les multiplicateurs de même nature d'UNE série sont donc fusionnés en additionnant leur écart à 1 ;
 * les autres nombres (secondes, places, étoiles…) s'additionnent déjà dans applyEffet.
 */
export function fusionEffets(effets: readonly Effet[]): Effet[] {
  const out: Effet[] = [];
  const index = new Map<string, number>();
  for (const e of effets) {
    const champ = 'mult' in e ? 'mult' : 'parVoisin' in e ? 'parVoisin' : null;
    if (!champ) {
      out.push(e);
      continue;
    }
    const { [champ]: valeur, ...reste } = e as unknown as Record<string, number | string>;
    const cle = JSON.stringify(reste);
    const base = champ === 'mult' ? 1 : 0;
    const i = index.get(cle);
    if (i === undefined) {
      index.set(cle, out.length);
      out.push({ ...e });
    } else {
      const deja = out[i] as unknown as Record<string, number>;
      deja[champ] = deja[champ]! + ((valeur as number) - base);
    }
  }
  return out;
}

// ---------- Effets actifs d'une partie ----------


/**
 * Mémo par partie : de quoi voir très vite si une source d'effets a changé (carte choisie, trait, case de l'arbre,
 * effet temporaire qui commence ou finit), sans fabriquer de texte à chaque appel (modsOf est appelé très souvent).
 * Règle : `s.meta.arbre` est remplacé, jamais modifié sur place.
 */
interface Memo {
  cartes: number;
  derniereCarte: string | undefined;
  traits: number;
  arbre: Record<string, number>;
  effets: number;
  premierEffet: string | undefined;
  dernierEffet: string | undefined;
  sig: string;
  mods: Mods | null;
}
const memos = new WeakMap<GameState, Memo>();

function memoOf(s: GameState): Memo {
  const e = s.effets ?? [];
  // l'arbre n'est jamais modifié sur place (buyNode en crée un nouveau) : comparer l'objet suffit
  const arbre = s.meta.arbre;
  const m = memos.get(s);
  const derniereCarte = s.cartes[s.cartes.length - 1];
  const premierEffet = e[0]?.id;
  const dernierEffet = e[e.length - 1]?.id;
  if (
    m &&
    m.cartes === s.cartes.length &&
    m.derniereCarte === derniereCarte &&
    m.traits === s.meta.traits.length &&
    m.arbre === arbre &&
    m.effets === e.length &&
    m.premierEffet === premierEffet &&
    m.dernierEffet === dernierEffet
  )
    return m;
  const sig = `${s.cartes.join(',')}|${s.meta.traits.join(',')}|${Object.entries(s.meta.arbre)
    .map(([id, n]) => `${id}${n}`)
    .join(',')}|${e.map((q) => q.id).join(',')}`;
  // même signature qu'avant (ex. tableau recopié) : on garde les effets déjà calculés
  const next: Memo = { cartes: s.cartes.length, derniereCarte, traits: s.meta.traits.length, arbre, effets: e.length, premierEffet, dernierEffet, sig, mods: m && m.sig === sig ? m.mods : null };
  memos.set(s, next);
  return next;
}

/** Signature des sources d'effets (change quand on choisit une carte, qu'un effet temporaire commence ou finit, etc.). */
export function modsSig(s: GameState): string {
  return memoOf(s).sig;
}

/** Tous les effets actifs de la partie : cartes du lieu, traits de patron, arbre de Réputation. */
export function modsOf(s: GameState, c: Content): Mods {
  const memo = memoOf(s);
  if (memo.mods) return memo.mods;
  const m = emptyMods();
  // les cartes : les versions d'une même série s'additionnent (voir fusionEffets)
  const parSerie = new Map<string, Effet[]>();
  for (const id of s.cartes) {
    const k = c.cartes[id];
    if (k) parSerie.set(k.serie, [...(parSerie.get(k.serie) ?? []), ...k.effets]);
  }
  for (const [serie, effets] of parSerie) fusionEffets(effets).forEach((e, i) => applyEffet(m, e, `carte:${serie}:${i}`));
  for (const id of s.meta.traits) for (const e of c.traits[id]?.effets ?? []) applyEffet(m, e, `trait:${id}`);
  for (const [id, n] of Object.entries(s.meta.arbre)) for (const e of c.arbre[id]?.effets ?? []) applyEffet(m, e, `arbre:${id}`, n);
  for (const t of s.effets ?? []) for (const e of t.effets) applyEffet(m, e, `temp:${t.id}`);
  memo.mods = m;
  return m;
}
