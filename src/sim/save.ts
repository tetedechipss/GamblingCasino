// Sauvegarde versionnée : une mise à jour du jeu ne doit jamais casser une partie.
// Pur (pas de localStorage ici) : la couche app/ s'occupe du stockage.
import { drawCards, choiceCount } from './cards.ts';
import { formatMoney } from './format.ts';
import { center, createGame, doorCell, newEquipment, newMeta, STATE_VERSION } from './game.ts';
import { histoireVide, marquerVuesJusqua, reprendreHistoire } from './histoire.ts';
import { buildLayout, canPlace, cellAt, entranceCell, findPlacement, footprintCells, isPatronFree, rotatedSize, type Candidate, type Room } from './grid.ts';
import { ETAPES_TUTO, type Client, type Content, type GameState, type Histoire, type PlacedEquipment, type StaffMember } from './types.ts';

export const SAVE_FORMAT = 1;
const CODE_PREFIX = 'CAVE1:';

interface SaveFile {
  format: number;
  savedAt: number;
  state: GameState;
}

type Raw = Record<string, unknown>;

/**
 * Sauvegardes d'avant cette version : le jeu a trop changé (lieux, gérant, événements…), on repart d'une nouvelle partie.
 * L'ancienne sauvegarde n'est jamais effacée : la couche app/ la met de côté.
 */
export const PREMIERE_VERSION_COMPATIBLE = 10;

/** Lot 2 des retouches : la cave et l'arrière-salle ont leurs propres objets. Ancien objet → son remplaçant (même forme). */
const REMPLACANTS_V10: Record<string, Record<string, string>> = {
  cave: { 'machine-a-sous': 'machine-pourrie' },
  'arriere-salle': { 'machine-a-sous': 'machine-occasion', blackjack: 'blackjack-salon', poker: 'poker-salon', canape: 'vieux-canape' },
};

/**
 * Prix de base (equipment.json) d'avant le lot 3, pour rembourser les améliorations au prix payé
 * même quand l'objet a disparu ou changé de prix.
 */
const ANCIENS_PRIX: Record<string, number> = {
  blackjack: 60,
  'machine-a-sous': 25,
  roulette: 400,
  poker: 1500,
  craps: 6000,
  'roue-kermesse': 1500,
  'machine-terroir': 160,
  baccara: 5000,
  'machine-coffre': 500,
  'sic-bo': 15000,
  'machine-gratte-ciel': 1500,
  'roue-million': 60000,
  'machine-flamant': 3000,
};

/** Lot 3 : ce que deviennent les anciens objets d'un lieu. Un équivalent de même forme les remplace, les autres sont remboursés. */
interface Conversion {
  lieu: string;
  nom: string;
  remplacants: Record<string, string>;
  rembourses: string[];
}

function convertir(k: Conversion): (s: Raw, c: Content) => Raw {
  return (s, c) => {
    if (s['venueId'] !== k.lieu || !Array.isArray(s['equipment'])) return s;
    let rendu = 0;
    let change = false;
    const gardes: PlacedEquipment[] = [];
    for (const e of s['equipment'] as PlacedEquipment[]) {
      const neuf = k.remplacants[e.defId];
      if (neuf) gardes.push({ ...e, defId: neuf });
      else if (k.rembourses.includes(e.defId)) rendu += remboursement(e, k.lieu, c);
      else gardes.push(e);
      change ||= !!neuf || k.rembourses.includes(e.defId);
    }
    if (!change) return s;
    return {
      ...repartir(s),
      equipment: gardes,
      money: num(s['money'], 0) + rendu,
      _notice:
        rendu > 0
          ? `${k.nom} a de nouveaux objets. Ceux qui disparaissent t’ont été remboursés en entier : +${formatMoney(rendu)}.`
          : `${k.nom} a de nouveaux objets : les tiens ont été remplacés par les nouveaux modèles.`,
    };
  };
}

/** Les places ont changé : les clients repartent, les employés reprennent leur poste. */
function repartir(s: Raw): Raw {
  const staff = (Array.isArray(s['staff']) ? (s['staff'] as Raw[]) : []).map((m) => ({ ...m, targetUid: null, path: [], sit: 0, escorte: null }));
  return { ...s, staff, clients: [], patronEscorte: null };
}

/** Ce qu'un objet supprimé a coûté : achat, argent pas encore ramassé et améliorations. */
function remboursement(e: PlacedEquipment, lieu: string, c: Content): number {
  const def = c.equipment[e.defId];
  // paliers d'avant prix.json : niveau 2 = 2,5 × le prix de base, puis × 2,2 à chaque niveau
  const r = { prix: 2.5, multPrix: 2.2 };
  let total = num(e.prixPaye, 0) + num(e.pile, 0);
  const base = ANCIENS_PRIX[e.defId] ?? def?.prix ?? 0;
  for (let l = 1; l < num(e.level, 1); l++) total += base * (c.venues[lieu]?.multPrix ?? 1) * r.prix * r.multPrix ** (l - 1);
  return Math.round(total);
}

function versLot2(s: Raw, c: Content): Raw {
  const lieu = String(s['venueId']);
  const remplacants = REMPLACANTS_V10[lieu];
  // lieux 3 à 5 : rien ne change pour l'instant
  if (!remplacants || !Array.isArray(s['equipment'])) return s;
  const equipment = s['equipment'] as PlacedEquipment[];
  // La cave : une seule table de blackjack (de préférence celle offerte au départ) devient la table de poker en bois.
  const offerte =
    lieu === 'cave'
      ? [...equipment].filter((e) => e.defId === 'blackjack').sort((a, b) => num(a.prixPaye, 0) - num(b.prixPaye, 0))[0]
      : undefined;
  let rendu = 0;
  const gardes: PlacedEquipment[] = [];
  for (const e of equipment) {
    const neuf = e === offerte ? 'poker-cave' : remplacants[e.defId];
    if (neuf) gardes.push({ ...e, defId: neuf });
    else if (c.equipment[e.defId]?.lieux.includes(lieu)) gardes.push(e);
    else rendu += remboursement(e, lieu, c);
  }
  const money = num(s['money'], 0) + rendu;
  const staff = (Array.isArray(s['staff']) ? (s['staff'] as Raw[]) : []).map((m) => ({ ...m, targetUid: null, path: [], sit: 0 }));
  const lieuNom = lieu === 'cave' ? 'La cave a' : 'L’arrière-salle a';
  return {
    ...s,
    equipment: gardes,
    money,
    staff,
    // les clients en salle repartent : leurs places ont changé
    clients: [],
    _notice: rendu > 0
      ? `${lieuNom} de nouveaux objets. Ceux qui disparaissent t’ont été remboursés en entier : +${formatMoney(rendu)}.`
      : `${lieuNom} de nouveaux objets : les tiens ont été remplacés par les nouveaux modèles.`,
  };
}

const SALLE_DES_FETES: Conversion = {
  lieu: 'petite-ville',
  nom: 'La salle des fêtes',
  // mêmes noms, nouvelles images et nouveaux chiffres : blackjack, roulette, poker, tombola, tableau
  remplacants: { blackjack: 'blackjack', roulette: 'roulette', poker: 'poker', 'machine-a-sous': 'machine-a-sous', tableau: 'tableau', plante: 'pots-fleurs' },
  rembourses: ['craps', 'roue-kermesse', 'neon', 'toilettes', 'canape'],
};

const TREFLE_NOIR: Conversion = {
  lieu: 'ville-mafieuse',
  nom: 'Le Trèfle Noir',
  remplacants: {
    blackjack: 'blackjack-trefle',
    roulette: 'roulette-trefle',
    poker: 'poker-trefle',
    craps: 'craps',
    'machine-coffre': 'machine-coffre',
    'machine-a-sous': 'machine-borsalino',
    tableau: 'peinture-classe',
  },
  rembourses: ['machine-terroir', 'plante', 'neon', 'toilettes', 'canape', 'roue-kermesse', 'barbe-a-papa', 'baccara', 'piano'],
};

const MIRAGE_DORE: Conversion = {
  lieu: 'las-vegas',
  nom: 'Le Mirage Doré',
  remplacants: {
    blackjack: 'blackjack-vegas',
    roulette: 'roulette-vegas',
    poker: 'poker-vegas',
    craps: 'craps-vegas',
    baccara: 'baccara',
    'machine-a-sous': 'machine-sept',
    'machine-flamant': 'machine-flamant',
    'machine-gratte-ciel': 'machine-gratte-ciel',
    fontaine: 'fontaine',
  },
  rembourses: ['machine-terroir', 'machine-coffre', 'plante', 'neon', 'tableau', 'toilettes', 'canape', 'roue-kermesse', 'barbe-a-papa', 'piano', 'sic-bo', 'roue-million'],
};

/** Retours du créateur sur le lot 3 : rien au plafond, des objets retirés, la chapelle devient une zone de mariage (autre forme). */
const OBJETS_RETIRES: Conversion[] = [
  { lieu: 'petite-ville', nom: SALLE_DES_FETES.nom, remplacants: {}, rembourses: ['boule-disco'] },
  { lieu: 'ville-mafieuse', nom: TREFLE_NOIR.nom, remplacants: {}, rembourses: ['lustre', 'tapis-ours'] },
  { lieu: 'las-vegas', nom: MIRAGE_DORE.nom, remplacants: {}, rembourses: ['pole-dance', 'tapis-zebre', 'chapelle'] },
];

// ---------- Lot 4 : les boissons ----------

/** Ce que les serveurs ont coûté (embauches et niveaux), au prix du lieu. */
function remboursementServeurs(s: Raw, lieu: string, c: Content): number {
  const def = c.staff['serveur'];
  const n = (Array.isArray(s['staff']) ? (s['staff'] as Raw[]) : []).filter((m) => m['id'] === 'serveur').length;
  if (!def || !n) return 0;
  const mult = c.venues[lieu]?.multPrix ?? 1;
  let total = 0;
  for (let i = 0; i < n; i++) total += Math.round(def.prix * mult * def.multPrixEmbauche ** i);
  const niveau = num((s['staffLevels'] as Raw | undefined)?.['serveur'], 1);
  for (let l = 1; l < niveau; l++) total += Math.round(PRIX_AMELIORATION_V28['serveur']! * mult * 2.2 ** (l - 1));
  return total;
}

/** Retire les serveurs et rend ce qu'ils ont coûté. */
function sansServeurs(s: Raw, lieu: string, c: Content): { etat: Raw; rendu: number } {
  const rendu = remboursementServeurs(s, lieu, c);
  if (!rendu) return { etat: s, rendu };
  const staffLevels = { ...(s['staffLevels'] as Raw | undefined) };
  delete staffLevels['serveur'];
  const staff = (s['staff'] as Raw[]).filter((m) => m['id'] !== 'serveur');
  return { etat: { ...s, staff, staffLevels, money: num(s['money'], 0) + rendu }, rendu };
}

/** Lot 4 : la table à boissons offerte de la cave (devenue un achat depuis : une ancienne partie la reçoit quand même). */
const TABLES_OFFERTES_V17: Record<string, { id: string; x: number; y: number; rot: 0 }> = { cave: { id: 'table-whisky', x: 10, y: 10, rot: 0 } };

/**
 * Pose la table à boissons offerte, à côté de l'entrée. Si des meubles du joueur gênent, ils sont déplacés
 * le plus près possible de leur ancienne place, ou remboursés s'il n'y a plus de place nulle part.
 */
function poserTable(s: Raw, c: Content): { etat: Raw; pose: boolean; deplaces: number; rendu: number } {
  const venue = c.venues[String(s['venueId'])];
  const d = venue?.equipementsDepart.find((q) => c.equipment[q.id]?.deBase) ?? TABLES_OFFERTES_V17[String(s['venueId'])];
  const def = d && c.equipment[d.id];
  const rien = { etat: s, pose: false, deplaces: 0, rendu: 0 };
  if (!venue || !d || !def || !Array.isArray(s['equipment'])) return rien;
  let equipment = [...(s['equipment'] as PlacedEquipment[])];
  if (equipment.some((e) => e.defId === d.id)) return rien;
  const zones = [...new Set([...venue.zones.filter((z) => z.prix === 0).map((z) => z.id), ...(Array.isArray(s['zones']) ? (s['zones'] as string[]) : [])])];
  const room: Room = { venue, zones };
  const voulu: Candidate = { defId: d.id, x: d.x, y: d.y, rot: d.rot };
  const uid = Math.max(num(s['nextUid'], 1), ...equipment.map((e) => e.uid + 1));
  const connus = () => equipment.filter((e) => c.equipment[e.defId]);
  let place: Candidate | null = canPlace(c, room, connus(), voulu).ok ? voulu : null;
  // sinon, juste à côté, sans rien toucher
  if (!place) {
    const proche = findPlacement(c, room, connus(), d.id, [d.x, d.y], d.rot);
    if (proche && Math.hypot(proche.x - d.x, proche.y - d.y) <= 4) place = proche;
  }
  const genants: PlacedEquipment[] = [];
  if (!place) {
    // il faut pousser des meubles : ceux qui sont sur la place de la table d'abord, puis les plus proches
    const cases = new Set(footprintCells(def, d.x, d.y, d.rot).map(([x, y]) => `${x},${y}`));
    const surLaPlace = (e: PlacedEquipment) => {
      const q = c.equipment[e.defId];
      return !!q && !q.couche && footprintCells(q, e.x, e.y, e.rot).some(([x, y]) => cases.has(`${x},${y}`));
    };
    const ordre = connus()
      .filter((e) => !c.equipment[e.defId]!.couche)
      .sort((a, b) => Number(surLaPlace(b)) - Number(surLaPlace(a)) || Math.hypot(a.x - d.x, a.y - d.y) - Math.hypot(b.x - d.x, b.y - d.y));
    for (const e of ordre) {
      if (!surLaPlace(e) && canPlace(c, room, connus(), voulu).ok) break;
      genants.push(e);
      equipment = equipment.filter((q) => q !== e);
    }
    place = voulu;
  }
  equipment.push(newEquipment(uid, place.defId, place.x, place.y, place.rot, 0));
  let rendu = 0;
  let deplaces = 0;
  for (const e of genants) {
    const ailleurs = findPlacement(c, room, connus(), e.defId, [e.x, e.y], e.rot);
    if (ailleurs) {
      equipment.push({ ...e, x: ailleurs.x, y: ailleurs.y, rot: ailleurs.rot });
      deplaces++;
    } else rendu += remboursement(e, venue.id, c);
  }
  return { etat: { ...s, equipment, nextUid: uid + 1, money: num(s['money'], 0) + rendu }, pose: true, deplaces, rendu };
}

/** Lieux 1 à 3 : table à boissons offerte (1 et 2), ancien comptoir et serveurs remboursés. */
function versBoissons(s: Raw, c: Content): Raw {
  const lieu = String(s['venueId']);
  const numero = c.venues[lieu]?.numero ?? 99;
  if (numero > 3) return s;
  const messages: string[] = [];
  let rendu = 0;
  let etat = s;
  let change = false;
  const serveurs = sansServeurs(etat, lieu, c);
  if (serveurs.rendu) {
    etat = serveurs.etat;
    rendu += serveurs.rendu;
    change = true;
    messages.push('Ici, les clients se servent eux-mêmes : plus de serveurs.');
  }
  const equipment = Array.isArray(etat['equipment']) ? (etat['equipment'] as PlacedEquipment[]) : [];
  const comptoirs = equipment.filter((e) => e.defId === 'bar');
  if (comptoirs.length) {
    const montant = comptoirs.reduce((a, e) => a + remboursement(e, lieu, c), 0);
    rendu += montant;
    change = true;
    etat = { ...etat, equipment: equipment.filter((e) => e.defId !== 'bar'), money: num(etat['money'], 0) + montant };
    messages.push('L’ancien comptoir est remplacé par un vieux bar, à acheter dans la Boutique.');
  }
  const table = poserTable(etat, c);
  if (table.pose) {
    etat = table.etat;
    rendu += table.rendu;
    change = true;
    messages.unshift('Une table avec des bouteilles t’attend près de l’entrée.');
    if (table.deplaces) messages.push(table.deplaces > 1 ? `${table.deplaces} meubles ont été déplacés pour lui faire de la place.` : 'Un meuble a été déplacé pour lui faire de la place.');
  }
  if (!change) return s;
  if (rendu > 0) messages.push(`Remboursé en entier : +${formatMoney(rendu)}.`);
  return { ...repartir(etat), _notice: messages.join(' ') };
}

/** Lieux 4 et 5 : l'ancien comptoir disparaît et les serveurs attendent le nouveau bar ; tout est remboursé. */
function versServeurs(s: Raw, c: Content): Raw {
  const lieu = String(s['venueId']);
  if ((c.venues[lieu]?.numero ?? 0) < 4) return s;
  const serveurs = sansServeurs(s, lieu, c);
  let etat = serveurs.etat;
  let rendu = serveurs.rendu;
  const equipment = Array.isArray(etat['equipment']) ? (etat['equipment'] as PlacedEquipment[]) : [];
  const comptoirs = equipment.filter((e) => e.defId === 'bar');
  if (comptoirs.length) {
    const montant = comptoirs.reduce((a, e) => a + remboursement(e, lieu, c), 0);
    rendu += montant;
    etat = { ...etat, equipment: equipment.filter((e) => e.defId !== 'bar'), money: num(etat['money'], 0) + montant };
  }
  if (!rendu && !comptoirs.length) return s;
  const messages = ['Il y a un nouveau bar à acheter (Boutique, Décoration) : il permet d’embaucher des serveurs, qui apportent les verres à table.'];
  if (rendu > 0) messages.push(`Ton ancien comptoir et tes anciens serveurs t’ont été remboursés en entier : +${formatMoney(rendu)}.`);
  return { ...repartir(etat), _notice: messages.join(' ') };
}

// ---------- Lot 5 : spectacles et mariage ----------

/**
 * Les spectacles se donnent maintenant sur une scène à acheter (lieux 3 à 5) ; l'ancien bouton des spectacles de Las Vegas
 * disparaît, avec son bonus en cours. Aucun objet n'est retiré : rien à rembourser.
 */
function versScenes(s: Raw, c: Content): Raw {
  const out: Raw = { ...s, scene: null, repos: { spectacle: 0, mariage: 0 }, sceneCompte: {} };
  const lieu = String(s['venueId']);
  const n = c.venues[lieu]?.numero ?? 0;
  if (lieu === 'las-vegas') {
    out['meca'] = { jauge: 0, timer: 0, enCours: 0, dernier: '', faveurs: 0 };
    out['effets'] = (Array.isArray(s['effets']) ? (s['effets'] as Raw[]) : []).filter((e) => !String(e?.['id'] ?? '').startsWith('meca#'));
  }
  if (n >= 3)
    out['_notice'] =
      n === 5
        ? 'Les spectacles ont changé : achète la grande scène (Boutique, Décoration), puis touche-la pour lancer la rock star, le magicien ou les danseuses. Et la zone de mariage permet maintenant de marier deux clients !'
        : 'Nouveau : une scène à acheter (Boutique, Décoration). Touche-la pour lancer un spectacle : tout le casino en profite.';
  return out;
}

/**
 * La zone de mariage s'agrandit (dix-huit chaises, le patron derrière le pupitre) : elle est reposée au même endroit
 * (même milieu) si la place suffit, sinon le plus près possible ; s'il n'y a de place nulle part, elle est remboursée.
 */
function versChaises(s: Raw, c: Content): Raw {
  const venue = c.venues[String(s['venueId'])];
  const def = c.equipment['zone-mariage'];
  if (!venue || !def || !Array.isArray(s['equipment'])) return s;
  const equipment = s['equipment'] as PlacedEquipment[];
  const e = equipment.find((q) => q.defId === 'zone-mariage');
  if (!e) return s;
  const autres = equipment.filter((q) => q !== e && c.equipment[q.defId]);
  const zones = [...new Set([...venue.zones.filter((z) => z.prix === 0).map((z) => z.id), ...(Array.isArray(s['zones']) ? (s['zones'] as string[]) : [])])];
  const room: Room = { venue, zones };
  // ancienne taille : 6 × 5 petites cases (rotation 0)
  const [ow, oh] = e.rot % 2 ? [5, 6] : [6, 5];
  const [nw, nh] = e.rot % 2 ? [def.hauteur, def.largeur] : [def.largeur, def.hauteur];
  const voulu: Candidate = { defId: e.defId, x: e.x - Math.floor((nw - ow) / 2), y: e.y - Math.floor((nh - oh) / 2), rot: e.rot };
  const place = canPlace(c, room, autres, voulu).ok ? voulu : findPlacement(c, room, autres, e.defId, [voulu.x, voulu.y], e.rot);
  if (place) return { ...s, equipment: [...autres, { ...e, x: place.x, y: place.y, rot: place.rot }] };
  const rendu = remboursement(e, venue.id, c);
  return {
    ...s,
    equipment: autres,
    money: num(s['money'], 0) + rendu,
    _notice: `La zone de mariage s’est agrandie et n’avait plus la place : elle t’a été remboursée en entier (+${formatMoney(rendu)}).`,
  };
}

/**
 * Les scènes et la zone de mariage ne se tournent plus dos à la salle : celles posées ainsi sont retournées
 * face à la salle (ou de côté), le plus près possible ; s'il n'y a de place nulle part, elles sont remboursées.
 */
function versSansDos(s: Raw, c: Content): Raw {
  const venue = c.venues[String(s['venueId'])];
  if (!venue || !Array.isArray(s['equipment'])) return s;
  let equipment = s['equipment'] as PlacedEquipment[];
  const zones = [...new Set([...venue.zones.filter((z) => z.prix === 0).map((z) => z.id), ...(Array.isArray(s['zones']) ? (s['zones'] as string[]) : [])])];
  const room: Room = { venue, zones };
  let rendu = 0;
  for (const e of equipment.filter((q) => c.equipment[q.defId]?.sansDos && q.rot === 2)) {
    const def = c.equipment[e.defId]!;
    const autres = equipment.filter((q) => q !== e && c.equipment[q.defId]);
    const [w, h] = rotatedSize(def, 2);
    const place = findPlacement(c, room, autres, e.defId, [e.x + (w - 1) / 2, e.y + (h - 1) / 2], 0);
    if (place) equipment = [...autres, { ...e, x: place.x, y: place.y, rot: place.rot }];
    else {
      rendu += remboursement(e, venue.id, c);
      equipment = autres;
    }
  }
  if (equipment === s['equipment']) return s;
  return {
    ...s,
    equipment,
    money: num(s['money'], 0) + rendu,
    ...(rendu > 0 ? { _notice: `Une scène tournée dos à la salle n’avait plus la place d’être retournée : elle t’a été remboursée en entier (+${formatMoney(rendu)}).` } : {}),
  };
}

/**
 * Les cartes bonus existent maintenant en 4 raretés (id « carte:rarete »). Une ancienne carte est remplacée par la
 * version de sa rareté d'avant ; une carte unique (qui change les règles) garde son unique version.
 * Les cartes déjà proposées dans un paquet pas encore ouvert sont converties de la même façon.
 */
const ANCIENNES_CARTES: Record<string, string> = {
  'cousin-electricien': 'commun', 'effet-domino': 'rare', 'ruche-a-neons': 'epique', 'scotch-miracle': 'commun', 'temple-du-bouton': 'legendaire',
  'nappe-propre': 'commun', 'table-complete': 'commun', 'chaises-en-plus': 'epique', 'croupier-telepathe': 'rare', 'club-prive': 'legendaire',
  'tracts': 'commun', 'bouche-a-oreille': 'rare', 'tout-le-monde-debout': 'rare', 'happy-hour': 'epique', 'car-de-retraites': 'legendaire',
  'faux-marbre': 'commun', 'tapis-presque-rouge': 'rare', 'petits-fours': 'commun', 'baleine-apprivoisee': 'legendaire', 'sosie-de-star': 'legendaire',
  'employe-du-mois': 'commun', 'patron-tactile': 'rare', 'tricheur-repenti': 'commun', 'sieste-rentable': 'commun', 'trefle-a-quatre-feuilles': 'rare',
};

/** Id d'une carte d'avant les raretés → id actuel (null : n'existe plus). Un id déjà à jour est gardé tel quel. */
export function carteConvertie(id: unknown, c: Content): string | null {
  if (typeof id !== 'string') return null;
  if (c.cartes[id]) return id;
  const versions = Object.values(c.cartes).filter((k) => k.serie === id);
  if (!versions.length) return null;
  const voulue = ANCIENNES_CARTES[id];
  return (versions.find((k) => k.rarete === voulue) ?? versions[0]!).id;
}

function versRaretes(s: Raw, c: Content): Raw {
  const convertir = (liste: unknown): string[] => {
    const out: string[] = [];
    for (const id of Array.isArray(liste) ? liste : []) {
      const nouveau = carteConvertie(id, c);
      if (nouveau && !out.includes(nouveau)) out.push(nouveau);
    }
    return out;
  };
  const offre = convertir(s['offreCartes']);
  const avaitUnPaquet = Array.isArray(s['offreCartes']) && s['offreCartes'].length > 0;
  // un paquet dont aucune carte n'existe plus est gardé « vide mais présent » : sanitize en tire d'autres
  return { ...s, cartes: convertir(s['cartes']), offreCartes: offre.length ? offre : avaitUnPaquet ? ['?'] : null };
}

/**
 * Une partie qui avait déjà un ramasseur (id « caissier ») ne doit pas perdre ses gains : chaque table qui n'avait pas
 * de dealer (id « croupier ») en reçoit un, gratuit. Les dealers arrivent par la porte et se placent tout seuls.
 */
function versDealers(s: Raw, c: Content): Raw {
  const venue = c.venues[String(s['venueId'])];
  if (!venue || !Array.isArray(s['equipment']) || !Array.isArray(s['staff'])) return s;
  const staff = s['staff'] as StaffMember[];
  if (!staff.some((m) => m.id === 'caissier')) return s;
  const equipment = s['equipment'] as PlacedEquipment[];
  const nbTables = equipment.filter((e) => c.equipment[e.defId]?.croupier).length;
  const manque = nbTables - staff.filter((m) => m.id === 'croupier').length;
  if (manque <= 0 || !c.staff['croupier']) return s;
  let uid = Math.max(1, num(s['nextUid'], 1), ...staff.map((m) => num(m.uid, 0) + 1), ...equipment.map((e) => num(e.uid, 0) + 1));
  const porte = center(doorCell(venue));
  const nouveaux: StaffMember[] = [];
  for (let i = 0; i < manque; i++)
    nouveaux.push({ uid: uid++, id: 'croupier', x: porte.x, y: porte.y, path: [entranceCell(venue)], targetUid: null, timer: 0, facing: 1, sit: 0 });
  return {
    ...s,
    staff: [...staff, ...nouveaux],
    nextUid: uid,
    _notice: `Chaque table a maintenant besoin d’un dealer : tes tables en reçoivent un gratuit (${manque} offert${manque > 1 ? 's' : ''}).`,
  };
}

/** Ce que coûtait le premier niveau d'amélioration de chaque employé avant prix.json (puis × 2,2 à chaque niveau). */
const PRIX_AMELIORATION_V28: Record<string, number> = { caissier: 120, bricoleur: 200, serveur: 220, videur: 250 };

/**
 * v28 : on n'améliore plus que les dealers, et chacun a son niveau. Le niveau des croupiers (partagé jusque-là) est donné à chacun ;
 * ce que les autres employés avaient coûté en niveaux est rendu.
 */
function versNiveauxDealers(s: Raw, c: Content): Raw {
  const niveaux = (s['staffLevels'] as Raw | undefined) ?? {};
  const { staffLevels: _, ...reste } = s;
  const staff = (Array.isArray(s['staff']) ? (s['staff'] as StaffMember[]) : []).map((m) => (m.id === 'croupier' ? { ...m, niveau: Math.max(1, Math.floor(num(niveaux['croupier'], 1))) } : m));
  const mult = c.venues[String(s['venueId'])]?.multPrix ?? 1;
  let rendu = 0;
  for (const [id, base] of Object.entries(PRIX_AMELIORATION_V28)) {
    const niveau = Math.floor(num(niveaux[id], 1));
    for (let l = 1; l < niveau; l++) rendu += Math.round(base * mult * 2.2 ** (l - 1));
  }
  return {
    ...reste,
    staff,
    money: num(s['money'], 0) + rendu,
    ...(rendu > 0 ? { _notice: `Seuls les dealers s’améliorent maintenant (un à la fois) : les niveaux de tes autres employés te sont remboursés (${rendu} $).` } : {}),
  };
}

/** Migrations : clé = version de départ (≥ PREMIERE_VERSION_COMPATIBLE), renvoie l'état dans la version suivante. */
const MIGRATIONS: Record<number, (s: Raw, c: Content) => Raw> = {
  10: versLot2,
  // les objectifs ont été retirés du jeu
  11: ({ objectiveIndex: _, ...s }) => s,
  12: convertir(SALLE_DES_FETES),
  13: convertir(TREFLE_NOIR),
  14: convertir(MIRAGE_DORE),
  15: (s, c) => OBJETS_RETIRES.reduce((etat, k) => convertir(k)(etat, c), s),
  16: versBoissons,
  17: versServeurs,
  18: versScenes,
  19: versChaises,
  20: versSansDos,
  21: versRaretes,
  22: versDealers,
  // le tutoriel de la cave n'existait pas : une partie déjà commencée n'en a pas
  23: (s) => ({ ...s, tuto: null }),
  // nouvelle étape « patience » (après la table à boissons) : les étapes suivantes sont décalées d'un cran
  24: (s) => {
    const t = s['tuto'] as { etape?: unknown } | null | undefined;
    if (t && typeof t === 'object' && typeof t.etape === 'number' && t.etape >= 7) return { ...s, tuto: { ...t, etape: t.etape + 1 } };
    return s;
  },
  // v26 : l'histoire (cinématiques vues) ; une ancienne partie n'en rejoue aucune (voir sanitizeHistoire)
  25: (s) => s,
  // v27 : gemmes, quêtes, bonus du magasin (champs absents = valeurs de départ, voir sanitize)
  26: (s) => s,
  // v28 : employés (un niveau par dealer), prix.json
  27: versNiveauxDealers,
  // v29 : le flipper du salon est remplacé par une machine à sous du salon (même forme, mêmes gains)
  29: (s) => s, // v30 : heure de pointe (champ absent = compte à rebours de départ, voir sanitize)
  28: convertir({ lieu: 'arriere-salle', nom: 'Le salon', remplacants: { flipper: 'machine-salon' }, rembourses: [] }),
};

export function serialize(s: GameState, now: number): string {
  const file: SaveFile = { format: SAVE_FORMAT, savedAt: now, state: s };
  return JSON.stringify(file);
}

export type LoadResult =
  /** ancienneVersion : la sauvegarde a été convertie depuis cette version (la couche app/ en garde une copie). */
  | { ok: true; state: GameState; savedAt: number; notice?: string; ancienneVersion?: number }
  /** trop ancienne : partie d'avant les grandes retouches, à mettre de côté (nouvelle partie). */
  | { ok: false; error: string; tropAncienne?: true };

export function deserialize(text: string, c: Content): LoadResult {
  let file: unknown;
  try {
    file = JSON.parse(text);
  } catch {
    return { ok: false, error: 'Sauvegarde illisible.' };
  }
  if (typeof file !== 'object' || file === null || !('state' in file)) return { ok: false, error: 'Ce n’est pas une sauvegarde du jeu.' };
  const f = file as Partial<SaveFile>;
  let raw = f.state as unknown as Raw;
  if (typeof raw !== 'object' || raw === null) return { ok: false, error: 'Sauvegarde vide.' };
  let v = typeof raw['version'] === 'number' ? (raw['version'] as number) : 0;
  if (v > STATE_VERSION) return { ok: false, error: 'Cette sauvegarde vient d’une version plus récente du jeu.' };
  if (v < PREMIERE_VERSION_COMPATIBLE)
    return { ok: false, error: 'Cette partie vient d’une ancienne version du jeu, d’avant les grandes retouches.', tropAncienne: true };
  const depuis = v;
  const notices: string[] = [];
  while (v < STATE_VERSION) {
    const m = MIGRATIONS[v];
    if (!m) return { ok: false, error: `Sauvegarde trop ancienne (version ${v}).` };
    raw = m(raw, c);
    // plusieurs conversions à la suite : on garde tous les messages
    if (typeof raw['_notice'] === 'string') notices.push(raw['_notice'] as string);
    delete raw['_notice'];
    v++;
  }
  const notice = notices.join(' ') || undefined;
  try {
    const state = sanitize(raw as unknown as GameState, c);
    return {
      ok: true,
      state,
      savedAt: Number(f.savedAt) || 0,
      ...(notice ? { notice } : {}),
      ...(depuis < STATE_VERSION ? { ancienneVersion: depuis } : {}),
    };
  } catch (e) {
    return { ok: false, error: `Sauvegarde abîmée : ${(e as Error).message}` };
  }
}

const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

/** Remet d'aplomb un état chargé : champs manquants, contenu supprimé entre deux versions… */
export function sanitize(s: GameState, c: Content): GameState {
  const venue = c.venues[s.venueId];
  if (!venue) throw new Error(`lieu inconnu « ${s.venueId} »`);
  const base = createGame(c, num(s.rng, 1), s.venueId);
  const out: GameState = {
    ...base,
    ...s,
    stats: { ...base.stats, ...(s.stats ?? {}) },
    seen: { ...(s.seen ?? {}) },
  };
  const zoneIds = new Set(venue.zones.map((z) => z.id));
  out.zones = Array.isArray(s.zones) ? [...new Set([...base.zones, ...s.zones.filter((z) => zoneIds.has(z))])] : base.zones;
  out.money = Math.max(0, num(out.money, base.money));
  out.playerCollectTimer = num(s.playerCollectTimer, 0);
  out.patronAction = null;
  out.demenagementPropose = s.demenagementPropose === true;
  // Cartes : on oublie celles qui n'existent plus.
  out.cartes = [...new Set((Array.isArray(s.cartes) ? s.cartes : []).map((id) => carteConvertie(id, c)).filter((id): id is string => !!id))];
  const offre = [...new Set((Array.isArray(s.offreCartes) ? s.offreCartes : []).map((id) => carteConvertie(id, c)).filter((id): id is string => !!id && !out.cartes.includes(id)))];
  out.offreCartes = offre.length ? offre : null;
  out.cartesEnAttente = Math.max(0, Math.floor(num(s.cartesEnAttente, 0)));
  out.paliersAtteints = Math.max(0, Math.floor(num(s.paliersAtteints, 0)));
  out.meta = sanitizeMeta(s.meta, c, venue.numero);
  // bonus du magasin à gemmes en cours
  const b = s.boosts;
  out.boosts = {
    temps: Math.max(0, num(b?.temps, 0)),
    vitesse: Math.max(1, num(b?.vitesse, 1)),
    employes: Math.max(0, num(b?.employes, 0)),
    equipements: Math.max(0, num(b?.equipements, 0)),
  };
  // fermé pendant une cinématique : elle compte comme vue, on reprend juste après
  reprendreHistoire(out, c);
  // un paquet dont toutes les cartes ont disparu ne se perd pas : on en tire d'autres
  if (!out.offreCartes && Array.isArray(s.offreCartes) && s.offreCartes.length) {
    const nouvelles = drawCards(out, c, choiceCount(out, c));
    if (nouvelles.length) out.offreCartes = nouvelles;
  }
  // sauvegarde d'avant les gains hors ligne : on estime le ramassage des caissiers par le revenu actuel
  if (typeof s.stats?.ramassageCaissiers !== 'number' && Array.isArray(s.staff) && s.staff.some((m) => m.id === 'caissier'))
    out.stats.ramassageCaissiers = Math.max(0, num(s.stats?.incomeRate, 0));
  out.stats.ramassageCaissiers = Math.max(0, num(out.stats.ramassageCaissiers, 0));
  out.visites = typeof s.visites === 'object' && s.visites ? { ...s.visites } : {};
  out.fileArrivees = (Array.isArray(s.fileArrivees) ? s.fileArrivees : []).filter((id) => typeof id === 'string');
  // Effets temporaires, demande en attente (faveur du parrain), mécanique du lieu.
  out.effets = (Array.isArray(s.effets) ? s.effets : [])
    .filter((e) => e && typeof e.id === 'string' && Array.isArray(e.effets) && num(e.reste, 0) > 0)
    .map((e) => ({ ...e, reste: num(e.reste, 0), duree: Math.max(num(e.duree, 1), 0.1), nom: String(e.nom ?? ''), icone: String(e.icone ?? '❗'), bon: e.bon !== false }));
  const d = s.demande;
  out.demande =
    d && venue.mecanique?.type === 'parrain' && venue.mecanique.faveurs.some((f) => f.id === d.id)
      ? { source: 'parrain', id: d.id, reste: Math.max(1, num(d.reste, 10)), duree: Math.max(1, num(d.duree, 30)) }
      : null;
  out.reponse = null;
  const mk = (s.meca ?? {}) as Partial<GameState['meca']>;
  out.meca = {
    jauge: Math.max(0, num(mk.jauge, base.meca.jauge)),
    timer: num(mk.timer, base.meca.timer),
    enCours: Math.max(0, num(mk.enCours, 0)),
    dernier: typeof mk.dernier === 'string' ? mk.dernier : '',
    faveurs: Math.max(0, num(mk.faveurs, 0)),
  };
  // Spectacles : un spectacle ou un mariage en cours quand le jeu a été fermé s'arrête proprement (ni bonus, ni blocage).
  const pt = (s.pointe ?? {}) as Partial<GameState['pointe']>;
  out.pointe = { prochaine: Math.max(0, num(pt.prochaine, base.pointe.prochaine)), reste: Math.max(0, num(pt.reste, 0)) };
  const repos = (s.repos ?? {}) as Partial<GameState['repos']>;
  out.repos = { spectacle: Math.max(0, num(repos.spectacle, 0)), mariage: Math.max(0, num(repos.mariage, 0)) };
  out.sceneCompte = Object.fromEntries(
    Object.entries(typeof s.sceneCompte === 'object' && s.sceneCompte ? s.sceneCompte : {}).filter(([, v]) => typeof v === 'number' && v >= 0),
  );
  out.scene = null;
  delete out.patronMariage;
  delete out.patronSpectacle;
  // ni spectacle ni mariage en cours au retour, ni leur bonus (jamais de bonus qui resterait pour toujours)
  out.effets = out.effets.filter((e) => !e.id.startsWith('scene#') && !e.id.startsWith('mariage#'));
  out.equipment = (Array.isArray(s.equipment) ? s.equipment : base.equipment)
    .filter((e) => c.equipment[e.defId])
    .map((e) => ({
      ...e,
      pile: Math.max(0, num(e.pile, 0)),
      level: Math.max(1, num(e.level, 1)),
      usure: Math.max(0, num(e.usure, 0)),
      panne: e.panne === true,
      reparation: Math.min(1, Math.max(0, num(e.reparation, 0))),
      pleinDepuis: Math.max(0, num(e.pleinDepuis, 0)),
    }));
  const uids = new Set(out.equipment.map((e) => e.uid));
  out.clients = (Array.isArray(s.clients) ? s.clients : [])
    .filter((cl) => c.npcs[cl.npcId])
    .map(({ soif: _s, assoiffe: _a, ...cl }: Client & { soif?: unknown; assoiffe?: unknown }) => ({
      ...cl,
      sit: num(cl.sit, 0),
      triche: cl.triche === true,
      expulsion: num(cl.expulsion, 0),
    }));
  for (const cl of out.clients)
    if (cl.phase === 'scene' || cl.scene) {
      // il regardait le spectacle (ou se mariait) : il retourne à sa place, ou se balade
      // (assis sur une chaise du mariage : il se relève d'abord dans l'allée, d'où il était entré dans le rang)
      const k = cl.scene;
      if (k?.siege && Array.isArray(k.vers)) Object.assign(cl, center(k.vers));
      delete cl.scene;
      cl.sit = 0;
      cl.path = [];
      cl.phase = cl.seat ? 'vers-place' : 'flane';
      if (cl.seat) cl.revient = true;
    }
  for (const cl of out.clients)
    if (cl.boit && !uids.has(cl.boit.uid)) {
      delete cl.boit;
      cl.phase = 'vers-place';
      cl.path = [];
    }
  for (const cl of out.clients)
    if (cl.pause && !uids.has(cl.pause.uid)) {
      delete cl.pause;
      cl.sit = 0;
      cl.phase = 'depart';
      cl.path = [];
    }
  for (const cl of out.clients)
    if (cl.seat && !uids.has(cl.seat.uid)) {
      cl.seat = null;
      cl.phase = 'depart';
      cl.path = [];
    }
  const door = center(doorCell(venue));
  let nextUid = Math.max(1, num(s.nextUid, 1), ...out.equipment.map((e) => e.uid + 1), ...out.clients.map((q) => q.id + 1));
  out.staff = (Array.isArray(s.staff) ? s.staff : [])
    .filter((m) => c.staff[m.id])
    .map(({ affecte, niveau, ...m }) => {
      const fresh = !Number.isFinite(m.x) || !Number.isFinite(m.y);
      return {
        ...m,
        ...(typeof affecte === 'number' && uids.has(affecte) ? { affecte } : {}),
        uid: Number.isFinite(m.uid) && m.uid < 100000 ? m.uid : nextUid++,
        x: fresh ? door.x : m.x,
        y: fresh ? door.y : m.y,
        path: fresh ? [entranceCell(venue)] : Array.isArray(m.path) ? m.path : [],
        targetUid: fresh ? null : m.targetUid ?? null,
        sit: fresh ? 0 : num(m.sit, 0),
        // seuls les dealers ont un niveau (chacun le sien)
        ...(c.staff[m.id]?.tache === 'distribuer' ? { niveau: Math.min(c.paliers.dealers.length + 1, Math.max(1, Math.floor(num(niveau, 1)))) } : {}),
      };
    });
  out.nextUid = Math.max(nextUid, ...out.staff.map((m) => m.uid + 1));
  const l = buildLayout({ venue, zones: out.zones }, c, out.equipment);
  const [px, py] = cellAt(num(out.player?.x, -1), num(out.player?.y, -1));
  if (!out.player || !isPatronFree(l, px, py)) out.player = base.player;
  out.tuto = sanitizeTuto(s.tuto, venue.numero);
  out.version = STATE_VERSION;
  return out;
}

/** Tutoriel sauvegardé : on reprend à la même étape (seulement dans la cave ; une étape inconnue = plus de tutoriel). */
function sanitizeTuto(t: GameState['tuto'], numeroLieu: number): GameState['tuto'] {
  if (!t || typeof t !== 'object' || numeroLieu !== 1) return null;
  const etape = Math.floor(num(t.etape, -1));
  if (etape < 0 || etape >= ETAPES_TUTO.length) return null;
  return {
    etape,
    depart: num(t.depart, 0),
    fait: t.fait === true,
    cible: typeof t.cible === 'number' ? t.cible : null,
    ouvert: t.ouvert === true,
    repere: num(t.repere, 0),
    t: Math.max(0, num(t.t, 0)),
    avance: Math.max(0, num(t.avance, 0)),
    aparte: typeof t.aparte === 'string' ? t.aparte : null,
  };
}

function sanitizeMeta(m: GameState['meta'] | undefined, c: Content, numeroLieu: number): GameState['meta'] {
  const base = newMeta();
  if (typeof m !== 'object' || m === null) {
    marquerVuesJusqua(base.histoire, c, numeroLieu);
    return base;
  }
  const arbre: Record<string, number> = {};
  for (const [id, n] of Object.entries(m.arbre ?? {})) {
    const def = c.arbre[id];
    const lvl = Math.floor(num(n, 0));
    if (def && lvl > 0) arbre[id] = Math.min(def.niveaux, lvl);
  }
  const traits = (Array.isArray(m.traits) ? m.traits : []).filter((id) => c.traits[id]);
  const offre = Array.isArray(m.offreTraits) ? m.offreTraits.filter((id) => c.traits[id] && !traits.includes(id)) : [];
  const totaux: Record<string, number> = {};
  for (const [k, v] of Object.entries(m.totaux ?? {})) if (typeof v === 'number' && Number.isFinite(v)) totaux[k] = v;
  const quetes: GameState['meta']['quetes'] = {};
  for (const [id, v] of Object.entries(m.quetes ?? {})) if (c.quetes.some((q) => q.id === id) && (v === 'finie' || v === 'prise')) quetes[id] = v;
  return {
    gemmes: Math.max(0, Math.floor(num(m.gemmes, 0))),
    quetes,
    pubs: { total: Math.max(0, Math.floor(num(m.pubs?.total, 0))), derniere: Math.max(0, num(m.pubs?.derniere, 0)) },
    rerolls: { pubsCartes: Math.max(0, Math.floor(num(m.rerolls?.pubsCartes, 0))), pubsTraits: Math.max(0, Math.floor(num(m.rerolls?.pubsTraits, 0))) },
    totaux,
    fin: m.fin && typeof m.fin === 'object' ? { temps: num(m.fin.temps, 0), vue: m.fin.vue === true } : null,
    reputation: Math.max(0, Math.floor(num(m.reputation, 0))),
    reputationTotale: Math.max(0, Math.floor(num(m.reputationTotale, 0))),
    arbre,
    traits: [...new Set(traits)],
    offreTraits: offre.length ? offre : null,
    demenagements: Math.max(0, Math.floor(num(m.demenagements, 0))),
    arriveeLieu: num(m.arriveeLieu, 0),
    histoire: sanitizeHistoire(m.histoire, c, numeroLieu),
    historique: (Array.isArray(m.historique) ? m.historique : [])
      .filter((h) => h && typeof h.lieu === 'string')
      .map((h) => ({ lieu: h.lieu, duree: Math.max(0, num(h.duree, 0)), gagne: Math.max(0, num(h.gagne, 0)) })),
  };
}

/**
 * Histoire sauvegardée. Une partie d'avant les cinématiques n'en rejoue aucune : celles des lieux déjà atteints sont vues.
 * Une cinématique ou un message d'arrivée inconnus (contenu retiré) sont oubliés.
 */
function sanitizeHistoire(h: unknown, c: Content, numeroLieu: number): Histoire {
  const out = histoireVide();
  if (typeof h !== 'object' || h === null) {
    marquerVuesJusqua(out, c, numeroLieu);
    return out;
  }
  const raw = h as Partial<Histoire>;
  const connue = (id: unknown): id is string => typeof id === 'string' && !!c.histoire?.cines[id];
  out.vues = [...new Set((Array.isArray(raw.vues) ? raw.vues : []).filter(connue))];
  out.cine = connue(raw.cine) ? raw.cine : null;
  out.arrivee = connue(raw.arrivee) && !!c.histoire?.cines[raw.arrivee]?.arrivee ? raw.arrivee : null;
  return out;
}

// ---------- Code texte d'export / import ----------

function toBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

function fromBase64(b64: string): string {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

export function exportCode(s: GameState, now: number): string {
  // Les clients présents ne sont pas utiles dans un code de transfert : on allège.
  const light: GameState = { ...s, clients: [] };
  return CODE_PREFIX + toBase64(serialize(light, now));
}

export function importCode(code: string, c: Content): LoadResult {
  const clean = code.trim().replace(/\s+/g, '');
  if (!clean.startsWith(CODE_PREFIX)) return { ok: false, error: 'Ce code ne ressemble pas à un code de sauvegarde (il doit commencer par CAVE1:).' };
  let text: string;
  try {
    text = fromBase64(clean.slice(CODE_PREFIX.length));
  } catch {
    return { ok: false, error: 'Code incomplet ou abîmé.' };
  }
  return deserialize(text, c);
}
