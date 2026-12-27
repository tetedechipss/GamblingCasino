// Assemble et vérifie le contenu du jeu à partir des fichiers de données.
// Un client mal rempli est ignoré avec un message clair, sans jamais faire planter le jeu.
import { CODES_EFFETS } from './mods.ts';
import { ETAPES_TUTO, SUITES_TUTO } from './types.ts';
import type { Paliers, ArticleMagasin, MagasinDef, QueteDef, ActeurCineDef, ArriveeDef, CineDef, CineEtape, DecorCineDef, HistoireDef, MusiqueDef, CarteDef, EtapeTutoDef, SuiteTuto, TutorielDef, ComportementDef, SerieCarteDef, RareteCarte, Content, DemandeDef, Effet, FinDef, EquipmentDef, NoeudDef, NpcDef, Rarete, Regles, SpectacleDef, SpectaclesContent, StaffDef, TenueDef, Texts, TraitDef, VenueDef } from './types.ts';

export interface RawNpc {
  /** Nom du dossier dans src/content/npcs/ */
  folder: string;
  json: unknown;
  spriteUrl?: string;
}

export interface RawContent {
  equipment: unknown;
  venues: unknown;
  staff: unknown;
  texts: unknown;
  comportements: unknown;
  /** Facultatif : les valeurs par défaut ci-dessous servent pour ce qui manque. */
  regles?: unknown;
  cartes?: unknown;
  traits?: unknown;
  arbre?: unknown;
  patron?: unknown;
  fin?: unknown;
  statistiques?: unknown;
  /** Spectacles des scènes et mariage (spectacles.json). */
  spectacles?: unknown;
  /** Tutoriel de la cave (tutoriel.json). Absent : pas de tutoriel. */
  tutoriel?: unknown;
  /** Page d'accueil et cinématiques (cinematiques.json). Absent : ni accueil ni cinématique. */
  histoire?: unknown;
  /** Magasin à gemmes (magasin.json) et quêtes (quetes.json). Absents : valeurs par défaut / aucune quête. */
  magasin?: unknown;
  quetes?: unknown;
  /** Prix et paliers d'amélioration (prix.json). Absent : les valeurs écrites dans equipment.json, venues.json et staff.json, et les paliers par défaut. */
  prix?: unknown;
  npcs: RawNpc[];
}

/** Numéro du dernier lieu (Las Vegas), comme dans salles.json. */
export const DERNIER_LIEU = 5;

export const FIN_PAR_DEFAUT: FinDef = { gain: 1_500_000_000, titre: 'Fin du voyage', sousTitre: '', lignes: [], conclusion: [], titres: [] };

export const STATISTIQUES_PAR_DEFAUT: Content['statistiques'] = {
  revenu: { emoji: '💰', nom: 'Revenus' },
  places: { emoji: '🪑', nom: 'Places' },
  clients: { emoji: '👥', nom: 'Nombre de clients' },
  machines: { emoji: '🎰', nom: 'Bonus aux machines proches' },
  qualite: { emoji: '⭐', nom: 'Qualité des clients' },
  patience: { emoji: '⏳', nom: 'Patience' },
  attrait: { emoji: '✨', nom: 'Attrait' },
  jackpot: { emoji: '💸', nom: 'Risque de jackpot' },
  grosGain: { emoji: '🤑', nom: 'Chance de gros gain' },
};

export const REGLES_PAR_DEFAUT: Regles = {
  boisson: { arrivee: 0.5, apres: [25, 60], encore: [50, 120], servir: 1, verre: 40 },
  panne: { dureeReparation: 3 },
  qualite: { richesseParEtoile: 0.2 },
  cartes: { poids: { commun: 60, rare: 22, epique: 7, legendaire: 0.6 }, bonusParSalle: { rare: 2, epique: 2, legendaire: 1.2 }, choix: 3 },
  flaneurs: { m2ParFlaneur: 12 },
  reputation: { base: 2, unite: 400 },
  tricheur: { patienceMult: 2.5, dureeExpulsion: 1, vol: 1.5 },
  jackpot: { apresGains: 150, plafondSecondes: 30, ramassage: 3, voisinsQuiParlent: 3, rayonCurieux: 3, regardeCurieux: 1, course: 7, rayonCourse: 2, criPatron: 7, koPatron: 1 },
  grosseMise: { multBudget: 6, apres: [3, 10], duree: 7, ko: 3, attenteSol: 30, vitesseSortie: 0.5, courseePatron: 7, vitessePatron: 7.2 },
  pointe: { periode: 300, duree: 120, arrivees: 5 },
  horsLigne: { part: 0.5, heuresMax: 8, arrierePlanMinutes: 5, lissage: 120 },
  pile: { secondesPleine: 5 },
  texte: { vitesse: 3 },
  demandes: { delaiReponse: 30, afficheResultat: 7 },
};

/** Fusionne regles.json avec les valeurs par défaut (une rubrique oubliée ne casse rien). */
function mergeRegles(raw: unknown): Regles {
  const out = structuredClone(REGLES_PAR_DEFAUT) as unknown as Record<string, Record<string, unknown>>;
  if (isObj(raw))
    for (const [k, v] of Object.entries(raw)) {
      if (k.startsWith('_')) continue;
      out[k] = isObj(v) ? { ...(out[k] ?? {}), ...v } : (v as Record<string, unknown>);
    }
  return out as unknown as Regles;
}

export const RARETES_CARTES: readonly RareteCarte[] = ['commun', 'rare', 'epique', 'legendaire'];

/**
 * Cartes de cards.json : chaque série (une carte et ses versions) devient une carte par rareté, d'id « serie:rarete ».
 * Une série qui n'a qu'une version est une carte « unique » (qui change les règles).
 */
export function cartesOf(raw: unknown, warnings: string[] = []): Record<string, CarteDef> {
  if (!Array.isArray(raw)) throw new Error('Le fichier cards.json doit contenir une liste.');
  const out: Record<string, CarteDef> = {};
  for (const s of raw as SerieCarteDef[]) {
    const what = `cards.json, « ${s?.id} »`;
    if (!s || typeof s.id !== 'string' || !isObj(s.versions)) {
      warnings.push(`${what} : il faut un id et des versions.`);
      continue;
    }
    const raretes = RARETES_CARTES.filter((r) => s.versions[r]);
    if (!raretes.length) warnings.push(`${what} : aucune version (commun, rare, epique, legendaire).`);
    if (raretes.length !== 1 && raretes.length !== 4) warnings.push(`${what} : une carte a soit 4 versions, soit une seule (carte unique).`);
    for (const r of raretes) {
      const v = s.versions[r]!;
      const id = `${s.id}:${r}`;
      out[id] = {
        id,
        serie: s.id,
        nom: s.nom,
        famille: s.famille,
        rarete: r,
        unique: raretes.length === 1,
        effet: v.effet,
        description: s.description,
        effets: v.effets ?? [],
        illustration: s.illustration ?? '',
        lieuMin: s.lieuMin ?? 1,
        ...(s.actif === false ? { actif: false } : {}),
      };
    }
  }
  return out;
}

/** Tenues de patron.json, triées par salle. */
function tenuesOf(raw: unknown): TenueDef[] {
  const list = isObj(raw) && Array.isArray(raw['tenues']) ? (raw['tenues'] as unknown[]) : [];
  return list
    .filter(isObj)
    .map((t) => ({
      id: String(t['id'] ?? ''),
      salle: typeof t['salle'] === 'number' ? t['salle'] : 1,
      nom: String(t['nom'] ?? ''),
      description: String(t['description'] ?? ''),
    }))
    .filter((t) => t.id)
    .sort((a, b) => a.salle - b.salle);
}

export const RARETES: Rarete[] = ['commun', 'rare', 'legendaire'];

export const ARTISTES = ['chanteur', 'rockstar', 'apprenti', 'magicien', 'grand-magicien', 'danseuses'] as const;

/** Mariage sans fichier : rien ne casse, le bouton reste utilisable. */
export const MARIAGE_PAR_DEFAUT: SpectaclesContent['mariage'] = {
  nom: 'Mariage',
  icone: '💒',
  description: '',
  repos: 120,
  effets: [],
  duree: 60,
  invites: 4,
  questions: ['{a}, voulez-vous prendre {b} pour époux·se ?'],
  oui: ['Oui !'],
  conclusions: ['Je vous déclare mariés !'],
  invitesTextes: [],
  annule: ['Le mariage est annulé !'],
};

/** spectacles.json : liste des spectacles, textes du public, mariage. */
function spectaclesOf(raw: unknown): SpectaclesContent {
  const o = isObj(raw) ? raw : {};
  const list = Array.isArray(o['spectacles']) ? (o['spectacles'] as SpectacleDef[]) : [];
  return {
    spectacles: Object.fromEntries(list.filter((sp) => isObj(sp) && typeof sp.id === 'string').map((sp) => [sp.id, { ...sp, textes: sp.textes ?? [], spectateurs: sp.spectateurs ?? 6 }])),
    bravo: strList(o['bravo']) ?? [],
    rires: strList(o['rires']) ?? [],
    vitessePatron: typeof o['vitessePatron'] === 'number' && o['vitessePatron'] > 0 ? o['vitessePatron'] : 7.2,
    mariage: { ...MARIAGE_PAR_DEFAUT, ...(isObj(o['mariage']) ? (o['mariage'] as Partial<SpectaclesContent['mariage']>) : {}) },
  };
}

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function strList(v: unknown): string[] | null {
  return Array.isArray(v) && v.every((s) => typeof s === 'string') ? (v as string[]) : null;
}

/** Vérifie un client. Renvoie le client prêt à l'emploi, ou la liste des problèmes. */
export function validateNpc(raw: RawNpc): { npc: NpcDef | null; errors: string[] } {
  const where = `Client « ${raw.folder} » (src/content/npcs/${raw.folder}/npc.json)`;
  const errors: string[] = [];
  const j = raw.json;
  if (!isObj(j)) return { npc: null, errors: [`${where} : le fichier n'est pas un objet JSON valide.`] };

  const str = (k: string): string => {
    const v = j[k];
    if (typeof v !== 'string' || v.trim() === '') {
      errors.push(`${where} : « ${k} » doit être un texte non vide.`);
      return '';
    }
    return v;
  };
  const num = (k: string, min: number, max: number, def?: number): number => {
    const v = j[k];
    if (v === undefined && def !== undefined) return def;
    if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max) {
      errors.push(`${where} : « ${k} » doit être un nombre entre ${min} et ${max} (reçu : ${JSON.stringify(v)}).`);
      return min;
    }
    return v;
  };

  const id = str('id');
  if (id && id !== raw.folder) errors.push(`${where} : « id » (${id}) doit être identique au nom du dossier (${raw.folder}).`);
  // « rarete » est facultative : sans elle, elle est calculée depuis le taux d'apparition.
  const rarete = j['rarete'] as Rarete | undefined;
  if (rarete !== undefined && !RARETES.includes(rarete)) errors.push(`${where} : « rarete » doit être ${RARETES.join(', ')} (ou absente).`);
  // « lieux » : liste des lieux où il vient. Ancienne écriture : « lieuMin » (de ce lieu jusqu'à Las Vegas).
  let lieux: number[] = [];
  if (j['lieux'] !== undefined) {
    const l = j['lieux'];
    if (!Array.isArray(l) || !l.length || l.some((n) => !Number.isInteger(n) || n < 1 || n > DERNIER_LIEU))
      errors.push(`${where} : « lieux » doit être une liste de numéros de lieux entre 1 et ${DERNIER_LIEU}, par exemple [1, 2].`);
    else lieux = [...new Set(l as number[])].sort((a, b) => a - b);
  } else {
    const min = num('lieuMin', 1, DERNIER_LIEU, 1);
    for (let n = Math.round(min); n <= DERNIER_LIEU; n++) lieux.push(n);
  }
  for (const k of ['boit', 'marie', 'cinematique'])
    if (j[k] !== undefined && typeof j[k] !== 'boolean') errors.push(`${where} : « ${k} » doit être true ou false.`);
  if (j['jeuxExclusifs'] !== undefined && typeof j['jeuxExclusifs'] !== 'boolean')
    errors.push(`${where} : « jeuxExclusifs » doit être true ou false.`);
  const jeux = strList(j['jeuxPreferes'] ?? []);
  if (!jeux) errors.push(`${where} : « jeuxPreferes » doit être une liste de textes, par exemple ["machine-a-sous"].`);

  const rep = isObj(j['repliques']) ? j['repliques'] : {};
  const lines = (k: string): string[] => {
    const l = strList(rep[k] ?? []);
    if (!l) errors.push(`${where} : « repliques.${k} » doit être une liste de textes.`);
    return l ?? [];
  };

  const npc: NpcDef = {
    id,
    nom: str('nom'),
    description: typeof j['description'] === 'string' ? j['description'] : '',
    rarete: rarete ?? 'commun',
    lieux,
    qualiteMin: num('qualiteMin', 1, 5, 1),
    poids: j['cinematique'] === true ? 0 : num('poids', 0, 100000),
    part: 0,
    budget: num('budget', 1, 1e12),
    generosite: num('generosite', 0.01, 1000),
    patience: num('patience', 5, 100000),
    vitesse: num('vitesse', 0.1, 10),
    jeuxPreferes: jeux ?? [],
    jeuxExclusifs: j['jeuxExclusifs'] === true,
    comportement: typeof j['comportement'] === 'string' ? j['comportement'] : 'normal',
    cinematique: j['cinematique'] === true,
    boit: j['boit'] !== false,
    marie: j['marie'] !== false,
    grosseMise: num('grosseMise', 0, 1, 0),
    repliques: {
      arrivee: lines('arrivee'),
      attente: lines('attente'),
      depart: lines('depart'),
      jackpot: lines('jackpot'),
      grossePerte: lines('grossePerte'),
      jackpotVoisin: lines('jackpotVoisin'),
      sortie: lines('sortie'),
    },
  };
  if (raw.spriteUrl) npc.sprite = raw.spriteUrl;
  const mariage = j['mariage'];
  if (mariage !== undefined) {
    const cou = isObj(mariage) ? mariage['cou'] : undefined;
    if (typeof cou !== 'number' || !Number.isFinite(cou) || Math.abs(cou) > 10) errors.push(`${where} : « mariage » doit être par exemple {"cou": 2} (décalage du cou, de -10 à 10).`);
    else npc.mariage = { cou };
  }
  return errors.length ? { npc: null, errors } : { npc, errors };
}

/** Seuils de rareté (part des arrivées dans son premier lieu). */
export const SEUIL_COMMUN = 0.04;
export const SEUIL_RARE = 0.015;

export function rareteFromPart(part: number): Rarete {
  return part >= SEUIL_COMMUN ? 'commun' : part >= SEUIL_RARE ? 'rare' : 'legendaire';
}

/** Part des arrivées de ce client dans un lieu (son score ÷ somme des scores des clients de ce lieu). */
export function partDans(npcs: readonly Pick<NpcDef, 'id' | 'poids' | 'lieux'>[], id: string, lieu: number): number {
  const here = npcs.filter((n) => n.lieux.includes(lieu));
  const total = here.reduce((a, n) => a + Math.max(0, n.poids), 0);
  const me = here.find((n) => n.id === id);
  return me && total > 0 ? Math.max(0, me.poids) / total : 0;
}

/** Calcule part et rareté de chaque client (dans son premier lieu). `forced` : ids dont npc.json impose la rareté. */
export function computeRarity(npcs: NpcDef[], forced: ReadonlySet<string> = new Set()): void {
  for (const n of npcs) {
    n.part = partDans(npcs, n.id, n.lieux[0] ?? 1);
    if (!forced.has(n.id)) n.rarete = rareteFromPart(n.part);
  }
}

function byId<T extends { id: string }>(list: unknown, what: string): Record<string, T> {
  if (!Array.isArray(list)) throw new Error(`Le fichier ${what} doit contenir une liste.`);
  const out: Record<string, T> = {};
  for (const item of list as T[]) out[item.id] = item;
  return out;
}

/** Vérifie la forme d'un équipement et calcule sa taille (erreur claire si la forme est mal écrite). */
export function prepareEquipment(d: EquipmentDef): EquipmentDef {
  const where = `equipment.json, « ${d.id} »`;
  const forme = d.forme;
  if (!Array.isArray(forme) || !forme.length || forme.some((r) => typeof r !== 'string'))
    throw new Error(`${where} : « forme » doit être une liste de lignes, par exemple ["TT", "PP"].`);
  const w = forme[0]!.length;
  if (forme.some((r) => r.length !== w)) throw new Error(`${where} : toutes les lignes de « forme » doivent avoir la même longueur.`);
  const bad = forme.join('').replace(/[TDPA.]/g, '');
  const deco = d.categorie === 'deco';
  if (bad) throw new Error(`${where} : lettre inconnue « ${bad[0]} » dans la forme (T = meuble, D = croupier, P = tabouret, A = allée de l\'objet, . = libre).`);
  if (!forme.join('').includes('T')) throw new Error(`${where} : la forme doit contenir au moins un T (le meuble).`);
  const hasD = forme.join('').includes('D');
  if (hasD !== !!d.croupier) throw new Error(`${where} : une table avec une case D doit avoir « croupier », et inversement.`);
  if (!Array.isArray(d.places ?? [])) throw new Error(`${where} : « places » doit être une liste de points.`);
  if (!deco && !d.places?.length) throw new Error(`${where} : il faut au moins une place dans « places ».`);
  return { ...d, places: d.places ?? [], largeur: w, hauteur: forme.length };
}

const nombre = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

export const MAGASIN_PAR_DEFAUT: MagasinDef = { pub: { gemmes: 3, delai: 45 }, reroll: { gemmes: 6, pubsParChoix: 2 }, articles: [] };

const EFFETS_ARTICLE = ['accelerateur', 'argent', 'paquet', 'buff-employes', 'buff-equipements'];

/** Lit magasin.json : un article abîmé est ignoré avec un avertissement. */
export function magasinOf(raw: unknown, warnings: string[]): MagasinDef {
  const r = isObj(raw) ? raw : {};
  const pub = isObj(r['pub']) ? r['pub'] : {};
  const rr = isObj(r['reroll']) ? r['reroll'] : {};
  const articles: ArticleMagasin[] = [];
  for (const a of Array.isArray(r['articles']) ? r['articles'] : []) {
    if (!isObj(a) || typeof a['id'] !== 'string') {
      warnings.push('magasin.json : un article sans « id » est ignoré.');
      continue;
    }
    const e = isObj(a['effet']) ? a['effet'] : {};
    const type = String(e['type']);
    if (!EFFETS_ARTICLE.includes(type)) {
      warnings.push(`magasin.json, article « ${a['id']} » : effet « ${type} » inconnu (possibles : ${EFFETS_ARTICLE.join(', ')}). Ignoré.`);
      continue;
    }
    if (articles.some((q) => q.id === a['id'])) {
      warnings.push(`magasin.json : l'article « ${a['id']} » existe deux fois.`);
      continue;
    }
    const prix = Math.max(1, Math.round(nombre(a['prix'], 1)));
    articles.push({
      id: a['id'],
      nom: String(a['nom'] ?? a['id']),
      emoji: String(a['emoji'] ?? '💎'),
      description: String(a['description'] ?? ''),
      prix,
      effet: { ...e, type } as unknown as ArticleMagasin['effet'],
    });
  }
  return {
    pub: { gemmes: Math.max(1, Math.round(nombre(pub['gemmes'], MAGASIN_PAR_DEFAUT.pub.gemmes))), delai: Math.max(0, nombre(pub['delai'], MAGASIN_PAR_DEFAUT.pub.delai)) },
    reroll: {
      gemmes: Math.max(1, Math.round(nombre(rr['gemmes'], MAGASIN_PAR_DEFAUT.reroll.gemmes))),
      pubsParChoix: Math.max(0, Math.round(nombre(rr['pubsParChoix'], MAGASIN_PAR_DEFAUT.reroll.pubsParChoix))),
    },
    articles,
  };
}

const CONDITIONS_QUETE = ['stat', 'collection', 'collection-totale', 'equipements', 'lieu', 'etoiles', 'revenu', 'cartes', 'reputation'];

/** Lit quetes.json. */
export function quetesOf(raw: unknown, warnings: string[]): QueteDef[] {
  const liste = isObj(raw) && Array.isArray(raw['quetes']) ? raw['quetes'] : Array.isArray(raw) ? raw : [];
  const out: QueteDef[] = [];
  for (const q of liste) {
    if (!isObj(q) || typeof q['id'] !== 'string') {
      warnings.push('quetes.json : une quête sans « id » est ignorée.');
      continue;
    }
    const cond = isObj(q['condition']) ? q['condition'] : {};
    const type = String(cond['type']);
    if (!CONDITIONS_QUETE.includes(type)) {
      warnings.push(`quetes.json, quête « ${q['id']} » : condition « ${type} » inconnue (possibles : ${CONDITIONS_QUETE.join(', ')}). Ignorée.`);
      continue;
    }
    if (out.some((x) => x.id === q['id'])) {
      warnings.push(`quetes.json : la quête « ${q['id']} » existe deux fois.`);
      continue;
    }
    out.push({
      id: q['id'],
      nom: String(q['nom'] ?? q['id']),
      description: String(q['description'] ?? ''),
      gemmes: Math.max(1, Math.round(nombre(q['gemmes'], 1))),
      condition: { ...cond, type } as unknown as QueteDef['condition'],
    });
  }
  return out;
}

export const PALIERS_PAR_DEFAUT: Paliers = {
  croissance: 1.15,
  jeux: [2.5, 5.5, 12.1, 26.62, 58.564].map((prix) => ({ prix, bonus: 0.5 })),
  dealers: [150, 330, 726, 1597].map((prix) => ({ prix, revenu: 0.25 })),
  jeuxPerso: {},
};

/**
 * Applique prix.json par-dessus les définitions : prix des jeux, bail et multiplicateur de prix des lieux, prix et nombre maximum des employés.
 * Une valeur absente du fichier garde celle de equipment.json / venues.json / staff.json (ou une valeur par défaut, avec un message).
 */
function appliquerPrix(raw: unknown, content: Pick<Content, 'equipment' | 'venues' | 'staff'>, warnings: string[]): Paliers {
  const paliers: Paliers = structuredClone(PALIERS_PAR_DEFAUT);
  const p = isObj(raw) ? raw : {};
  const positif = (v: unknown, defaut: number, min = 0): number => (typeof v === 'number' && Number.isFinite(v) && v >= min ? v : defaut);
  if (p['croissance'] !== undefined) paliers.croissance = positif(p['croissance'], paliers.croissance, 1);
  const objet = (v: unknown): Record<string, unknown> => (isObj(v) ? v : {});
  const eq = objet(p['equipements']);
  for (const d of Object.values(content.equipment)) {
    d.prix = Math.round(positif(eq[d.id], typeof d.prix === 'number' ? d.prix : NaN, 0));
    if (!Number.isFinite(d.prix)) {
      warnings.push(`prix.json : il manque le prix de « ${d.id} » (mis à 100).`);
      d.prix = 100;
    }
  }
  const lieux = objet(p['lieux']);
  for (const v of Object.values(content.venues)) {
    const l = objet(lieux[v.id]);
    v.bail = Math.round(positif(l['bail'], v.bail ?? 0));
    v.multPrix = positif(l['multPrix'], v.multPrix ?? 1, 0);
  }
  const emp = objet(p['employes']);
  for (const d of Object.values(content.staff)) {
    const e = objet(emp[d.id]);
    d.prix = Math.round(positif(e['prix'], typeof d.prix === 'number' ? d.prix : 100));
    d.multPrixEmbauche = positif(e['multPrixEmbauche'], typeof d.multPrixEmbauche === 'number' ? d.multPrixEmbauche : 1, 0);
    const max = e['max'] !== undefined ? e['max'] : d.max;
    if (typeof max === 'number' && Number.isFinite(max) && max >= 1) d.max = Math.floor(max);
    else delete d.max;
  }
  if (Array.isArray(p['niveauxJeux']))
    paliers.jeux = (p['niveauxJeux'] as unknown[]).filter(isObj).map((n) => ({ prix: positif(n['prix'], 1), bonus: positif(n['bonus'], 0) }));
  if (Array.isArray(p['niveauxDealers']))
    paliers.dealers = (p['niveauxDealers'] as unknown[]).filter(isObj).map((n) => ({ prix: Math.round(positif(n['prix'], 1)), revenu: positif(n['revenu'], 0) }));
  if (isObj(p['niveauxJeuxPerso']))
    for (const [id, liste] of Object.entries(p['niveauxJeuxPerso'])) {
      if (!content.equipment[id]) {
        warnings.push(`prix.json, niveauxJeuxPerso : « ${id} » n'existe pas.`);
        continue;
      }
      if (Array.isArray(liste)) paliers.jeuxPerso[id] = liste.map((v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.round(v) : null));
    }
  return paliers;
}

export function buildContent(raw: RawContent): Content {
  const warnings: string[] = [];
  const npcs: Record<string, NpcDef> = {};
  const forced = new Set<string>();
  for (const r of raw.npcs) {
    const { npc, errors } = validateNpc(r);
    warnings.push(...errors);
    if (!npc) continue;
    if (isObj(r.json) && r.json['rarete'] !== undefined) forced.add(npc.id);
    if (!npc.sprite) warnings.push(`Client « ${npc.id} » : sprite.png manquant, un personnage de secours sera affiché.`);
    npcs[npc.id] = npc;
  }
  computeRarity(Object.values(npcs), forced);
  const comportements = byId<ComportementDef>(raw.comportements, 'comportements.json');
  for (const npc of Object.values(npcs))
    if (!comportements[npc.comportement]) {
      warnings.push(
        `Client « ${npc.id} » : comportement « ${npc.comportement} » inconnu (possibles : ${Object.keys(comportements).join(', ')}). Il jouera normalement.`,
      );
      npc.comportement = 'normal';
    }
  const content: Content = {
    statistiques: { ...STATISTIQUES_PAR_DEFAUT, ...(isObj(raw.statistiques) ? (raw.statistiques as Partial<Content['statistiques']>) : {}) },
    comportements,
    equipment: Object.fromEntries(Object.entries(byId<EquipmentDef>(raw.equipment, 'equipment.json')).map(([id, d]) => [id, prepareEquipment(d)])),
    venues: Object.fromEntries(
      Object.entries(byId<VenueDef>(raw.venues, 'venues.json')).map(([id, v]) => [
        id,
        { ...v, paliersCartes: v.paliersCartes ?? [], bail: v.bail ?? 0, remplissageDemenagement: v.remplissageDemenagement ?? 0.6 },
      ]),
    ),
    staff: byId<StaffDef>(raw.staff, 'staff.json'),
    paliers: PALIERS_PAR_DEFAUT,
    npcs,
    texts: {
      panne: [],
      vaBoire: [],
      merciBoisson: [],
      expulse: [],
      jackpotVoisin: [],
      criPatron: [],
      criPatronMachine: [],
      criPatronCroupier: [],
      rirePatron: [],
      rirePatronMachine: [],
      ...(raw.texts as Partial<Texts>),
    } as Texts,
    regles: mergeRegles(raw.regles),
    cartes: cartesOf(raw.cartes ?? [], warnings),
    traits: byId<TraitDef>(raw.traits ?? [], 'traits.json'),
    arbre: byId<NoeudDef>(raw.arbre ?? [], 'reputation.json'),
    tenues: tenuesOf(raw.patron),
    fin: { ...FIN_PAR_DEFAUT, ...(isObj(raw.fin) ? (raw.fin as Partial<FinDef>) : {}) },
    scene: spectaclesOf(raw.spectacles),
    magasin: magasinOf(raw.magasin, warnings),
    quetes: quetesOf(raw.quetes, warnings),
    tutoriel: null,
    histoire: null,
    warnings,
  };
  content.paliers = appliquerPrix(raw.prix, content, warnings);
  content.tutoriel = tutorielOf(raw.tutoriel, content, warnings);
  content.histoire = histoireOf(raw.histoire, content, warnings);
  const checkEffets = (what: string, effets: Effet[] | undefined) => {
    for (const e of effets ?? [])
      if (!(CODES_EFFETS as readonly string[]).includes(e.code)) warnings.push(`${what} : effet « ${e.code} » inconnu (voir src/sim/mods.ts).`);
  };
  for (const k of Object.values(content.cartes)) checkEffets(`Carte « ${k.id} »`, k.effets);
  for (const t of Object.values(content.traits)) checkEffets(`Trait « ${t.id} »`, t.effets);
  const checkDemande = (what: string, d: DemandeDef) => {
    if (!Array.isArray(d.choix) || !d.choix.length) warnings.push(`${what} : il faut au moins un choix.`);
    else if (!d.choix[d.defaut]) warnings.push(`${what} : « defaut » (${d.defaut}) ne correspond à aucun choix.`);
    for (const ch of d.choix ?? []) checkEffets(what, ch.effets);
  };
  for (const v of Object.values(content.venues)) {
    const m = v.mecanique;
    if (m?.type === 'parrain') for (const f of m.faveurs) checkDemande(`Faveur « ${f.id} » (${v.id})`, f);
    if (m?.type === 'fete') checkEffets(`Mécanique de « ${v.id} »`, m.effets);
    const mu = v.musique;
    if (mu) {
      const timbres = ['sine', 'triangle', 'square', 'sawtooth'];
      if (!(mu.tempo > 0) || !mu.gamme?.length || !mu.accords?.length || !timbres.includes(mu.basse) || !timbres.includes(mu.melodie))
        warnings.push(`Musique de « ${v.id} » : il faut un tempo, une gamme, des accords et des timbres parmi ${timbres.join(', ')}.`);
    }
  }
  for (const n of Object.values(content.arbre)) {
    checkEffets(`Réputation « ${n.id} »`, n.effets);
    if (n.requis && !content.arbre[n.requis]) warnings.push(`Réputation « ${n.id} » : la case requise « ${n.requis} » n'existe pas.`);
  }
  for (const d of Object.values(content.equipment)) {
    if (d.genre && !content.equipment[d.genre]) warnings.push(`equipment.json, « ${d.id} » : le genre « ${d.genre} » n'existe pas.`);
    for (const id of d.scene?.spectacles ?? [])
      if (!content.scene.spectacles[id]) warnings.push(`equipment.json, « ${d.id} » : le spectacle « ${id} » n'existe pas dans spectacles.json.`);
    if ((d.scene || d.mariage) && !d.forme.join('').includes('A'))
      warnings.push(`equipment.json, « ${d.id} » : une scène a besoin de cases « A » devant elle (pour le public).`);
  }
  for (const sp of Object.values(content.scene.spectacles)) {
    const what = `Spectacle « ${sp.id} » (spectacles.json)`;
    if (!(ARTISTES as readonly string[]).includes(sp.artiste)) warnings.push(`${what} : artiste « ${sp.artiste} » inconnu (possibles : ${ARTISTES.join(', ')}).`);
    if (!(sp.duree > 0) || !(sp.repos >= 0) || !(sp.prixSecondes >= 0)) warnings.push(`${what} : il faut une durée, un repos et un prix (prixSecondes).`);
    checkEffets(what, sp.effets);
    checkEffets(what, sp.rate?.effets);
  }
  checkEffets('Mariage (spectacles.json)', content.scene.mariage.effets);
  for (const npc of Object.values(npcs))
    for (const jeu of npc.jeuxPreferes)
      if (!content.equipment[jeu])
        warnings.push(`Client « ${npc.id} » : le jeu préféré « ${jeu} » n'existe pas (équipements : ${Object.keys(content.equipment).join(', ')}).`);
  return content;
}

/** Verbes d'une étape de cinématique (voir cinematiques.json → _aide). Le moteur est dans src/game/cinematique.ts. */
export const VERBES_CINE = ['attend', 'dit', 'marche', 'ensemble', 'camera', 'fondu', 'decor', 'pose', 'saute', 'montre', 'cache', 'lueur', 'tourne', 'effet', 'son'] as const;
/** Une bulle de cinématique tient en 3 lignes sur un petit téléphone horizontal. */
export const BULLE_MAX = 80;

/** Une réplique tient en 2 lignes sur un petit téléphone horizontal (au-delà, un message prévient le créateur). */
export const REPLIQUE_MAX = 90;

/**
 * Tutoriel de la cave (tutoriel.json) : vérifie que chaque étape a ses répliques et que les objets, employés et clients
 * cités existent. Un oubli donne un message clair, jamais un plantage (la réplique manquante est simplement vide).
 */
function tutorielOf(raw: unknown, c: Content, warnings: string[]): TutorielDef | null {
  if (!isObj(raw)) return null;
  const where = 'tutoriel.json';
  const t = raw as unknown as TutorielDef;
  const etapesBrutes = isObj(raw['etapes']) ? (raw['etapes'] as Record<string, unknown>) : {};
  const etapes = {} as Record<(typeof ETAPES_TUTO)[number], EtapeTutoDef>;
  const liste = (v: unknown): string[] => (Array.isArray(v) ? v.filter((q): q is string => typeof q === 'string') : []);
  for (const id of ETAPES_TUTO) {
    const e = etapesBrutes[id];
    if (!isObj(e) || !liste(e['repliques']).length) warnings.push(`${where} : l'étape « ${id} » n'a pas de répliques.`);
    const d: EtapeTutoDef = { repliques: isObj(e) ? liste(e['repliques']) : [] };
    if (isObj(e) && Array.isArray(e['repliquesTactile'])) d.repliquesTactile = liste(e['repliquesTactile']);
    if (isObj(e) && typeof e['attente'] === 'string') d.attente = e['attente'];
    if (isObj(e) && e['suite'] !== undefined) {
      if ((SUITES_TUTO as readonly unknown[]).includes(e['suite'])) d.suite = e['suite'] as SuiteTuto;
      else warnings.push(`${where}, étape « ${id} » : « suite » inconnue (${String(e['suite'])}) ; choix : ${SUITES_TUTO.join(', ')}.`);
    }
    for (const r of [...d.repliques, ...(d.repliquesTactile ?? []), ...(d.attente ? [d.attente] : [])])
      if (r.length > REPLIQUE_MAX) warnings.push(`${where}, étape « ${id} » : réplique trop longue pour un téléphone (${r.length} > ${REPLIQUE_MAX}) : « ${r} »`);
    etapes[id] = d;
  }
  for (const id of Object.keys(etapesBrutes)) if (!(ETAPES_TUTO as readonly string[]).includes(id)) warnings.push(`${where} : étape « ${id} » inconnue (ignorée).`);
  for (const k of ['table', 'boissons', 'machine'] as const) if (!c.equipment[t[k]]) warnings.push(`${where} : « ${k} » : l'objet « ${t[k]} » n'existe pas dans equipment.json.`);
  for (const k of ['dealer', 'bricoleur'] as const) if (!c.staff[t[k]]) warnings.push(`${where} : « ${k} » : l'employé « ${t[k]} » n'existe pas dans staff.json.`);
  for (const k of ['tricheur', 'clientRare', 'clientMachine'] as const) if (!c.npcs[t[k]]) warnings.push(`${where} : « ${k} » : le client « ${t[k]} » n'existe pas.`);
  const point = (v: unknown, d: [number, number]): [number, number] =>
    Array.isArray(v) && v.length === 2 && v.every((n) => typeof n === 'number' && Number.isFinite(n)) ? [v[0] as number, v[1] as number] : d;
  const passer = isObj(raw['passer']) ? raw['passer'] : {};
  return {
    parrain: { nom: isObj(raw['parrain']) && typeof raw['parrain']['nom'] === 'string' ? raw['parrain']['nom'] : 'Le Parrain' },
    marge: typeof t.marge === 'number' && t.marge >= 0 ? t.marge : 0,
    table: String(t.table),
    boissons: String(t.boissons),
    machine: String(t.machine),
    dealer: String(t.dealer),
    bricoleur: String(t.bricoleur),
    pointMarche: point(t.pointMarche, [2.5, 2.5]),
    gainDealer: typeof t.gainDealer === 'number' && t.gainDealer > 0 ? t.gainDealer : 10,
    tricheur: String(t.tricheur),
    clientRare: String(t.clientRare),
    clientMachine: String(t.clientMachine),
    avance: typeof t.avance === 'string' ? t.avance : '',
    maxClients: typeof t.maxClients === 'number' && t.maxClients >= 1 ? Math.floor(t.maxClients) : 3,
    passer: { table: point(passer['table'], [6, 1]), boissons: point(passer['boissons'], [10, 10]) },
    etapes,
  };
}

/**
 * Accueil et cinématiques (cinematiques.json) : vérifie que les décors, acteurs et lieux cités existent.
 * Un oubli donne un message clair, jamais un plantage (l'étape fautive est simplement ignorée par le moteur).
 */
function histoireOf(raw: unknown, c: Content, warnings: string[]): HistoireDef | null {
  if (!isObj(raw)) return null;
  const where = 'cinematiques.json';
  const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
  const point = (v: unknown): v is [number, number] => Array.isArray(v) && v.length >= 2 && v.slice(0, 2).every((n) => typeof n === 'number' && Number.isFinite(n));
  const decors: Record<string, DecorCineDef> = {};
  for (const [id, d] of Object.entries(isObj(raw['decors']) ? raw['decors'] : {})) {
    if (!isObj(d)) continue;
    if (typeof d['image'] !== 'string' && typeof d['salle'] !== 'number') warnings.push(`${where}, décor « ${id} » : il faut une « image » ou une « salle ».`);
    if (typeof d['salle'] === 'number' && !Object.values(c.venues).some((v) => v.numero === d['salle'])) warnings.push(`${where}, décor « ${id} » : le lieu numéro ${String(d['salle'])} n'existe pas.`);
    decors[id] = {
      ...(d as unknown as DecorCineDef),
      colonnes: Math.max(4, num(d['colonnes'], 20)),
      lignes: Math.max(4, num(d['lignes'], 8)),
      fond: typeof d['fond'] === 'string' ? d['fond'] : '#120c14',
    };
  }
  /** Acteurs et étapes d'une cinématique (ou de la boucle de l'accueil), avec leurs vérifications. */
  const lireScript = (q: Record<string, unknown>, what: string): { acteurs: Record<string, ActeurCineDef>; etapes: CineEtape[] } => {
    const acteurs: Record<string, ActeurCineDef> = {};
    for (const [nom, a] of Object.entries(isObj(q['acteurs']) ? q['acteurs'] : {})) {
      if (!isObj(a) || typeof a['qui'] !== 'string') {
        warnings.push(`${what} : l'acteur « ${nom} » n'a pas de « qui ».`);
        continue;
      }
      const qui = a['qui'];
      if (qui.startsWith('npc:') && !c.npcs[qui.slice(4)]) warnings.push(`${what} : le client « ${qui.slice(4)} » n'existe pas.`);
      acteurs[nom] = { ...(a as unknown as ActeurCineDef), x: num(a['x'], 0), y: num(a['y'], 0) };
    }
    const etapes = (Array.isArray(q['etapes']) ? q['etapes'] : []).filter(isObj) as CineEtape[];
    const verifier = (e: CineEtape, ou: string): void => {
      const verbes = VERBES_CINE.filter((v) => e[v] !== undefined);
      if (verbes.length !== 1) {
        warnings.push(`${what}, ${ou} : il faut un seul verbe parmi ${VERBES_CINE.join(', ')} (trouvé : ${verbes.join(', ') || 'aucun'}).`);
        return;
      }
      const v = verbes[0]!;
      // les verbes qui désignent un acteur (les autres parlent d'autre chose : durée, décor, lumière…)
      const parleDActeur = v === 'dit' || v === 'marche' || v === 'pose' || v === 'saute' || v === 'montre' || v === 'cache' || v === 'tourne' || (v === 'camera' && typeof e['camera'] === 'string');
      if (parleDActeur && !acteurs[String(e[v])]) warnings.push(`${what}, ${ou} : l'acteur « ${String(e[v])} » n'existe pas.`);
      if (v === 'camera' && Array.isArray(e['camera']) && e['camera'].some((n) => typeof n === 'string' && !acteurs[n])) warnings.push(`${what}, ${ou} : la caméra suit un acteur qui n'existe pas.`);
      if (v === 'dit' && String(e['texte'] ?? '').length > BULLE_MAX) warnings.push(`${what}, ${ou} : bulle trop longue (${String(e['texte']).length} > ${BULLE_MAX}) : « ${String(e['texte'])} »`);
      if (v === 'decor' && !decors[String(e['decor'])]) warnings.push(`${what}, ${ou} : le décor « ${String(e['decor'])} » n'existe pas.`);
      if ((v === 'marche' || v === 'pose') && !point(e['vers'])) warnings.push(`${what}, ${ou} : « vers » doit être [x, y].`);
      if (v === 'ensemble') (Array.isArray(e['ensemble']) ? e['ensemble'] : []).filter(isObj).forEach((x, i) => verifier(x as CineEtape, `${ou} (en même temps n°${i + 1})`));
    };
    etapes.forEach((e, i) => verifier(e, `étape ${i + 1}`));
    return { acteurs, etapes };
  };
  const cines: Record<string, CineDef> = {};
  for (const [id, q] of Object.entries(isObj(raw['cinematiques']) ? raw['cinematiques'] : {})) {
    if (!isObj(q)) continue;
    const what = `${where}, cinématique « ${id} »`;
    if (!decors[String(q['decor'])]) warnings.push(`${what} : le décor « ${String(q['decor'])} » n'existe pas.`);
    const { acteurs, etapes } = lireScript(q, what);
    let arrivee: ArriveeDef | undefined;
    if (isObj(q['arrivee'])) {
      const r = (Array.isArray(q['arrivee']['repliques']) ? q['arrivee']['repliques'] : []).filter((x): x is string => typeof x === 'string');
      if (!r.length) warnings.push(`${what} : le message d'arrivée n'a pas de répliques.`);
      for (const x of r) if (x.length > REPLIQUE_MAX) warnings.push(`${what}, arrivée : réplique trop longue pour un téléphone (${x.length} > ${REPLIQUE_MAX}) : « ${x} »`);
      const m = q['arrivee']['montre'];
      arrivee = { repliques: r, ...(isObj(m) ? { montre: m as unknown as NonNullable<ArriveeDef['montre']> } : {}) };
      if (arrivee.montre?.objet && !c.equipment[arrivee.montre.objet]) warnings.push(`${what}, arrivée : l'objet « ${arrivee.montre.objet} » n'existe pas dans equipment.json.`);
    }
    cines[id] = { id, nom: String(q['nom'] ?? id), lieu: Math.floor(num(q['lieu'], 1)), decor: String(q['decor']), acteurs, etapes, ...(arrivee ? { arrivee } : {}) };
  }
  const a = isObj(raw['accueil']) ? raw['accueil'] : {};
  if (!decors[String(a['decor'])]) warnings.push(`${where}, accueil : le décor « ${String(a['decor'])} » n'existe pas.`);
  const { acteurs, etapes } = lireScript(a, `${where}, accueil`);
  return {
    accueil: {
      titre: typeof a['titre'] === 'string' ? a['titre'] : 'Road to Vegas',
      sousTitre: typeof a['sousTitre'] === 'string' ? a['sousTitre'] : '',
      decor: String(a['decor']),
      acteurs,
      etapes,
      ...(isObj(a['musique']) ? { musique: a['musique'] as unknown as MusiqueDef } : {}),
    },
    decors,
    cines,
  };
}
