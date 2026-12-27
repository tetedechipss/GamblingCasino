// Simulation du casino : pas fixe, graine aléatoire, aucune dépendance à l'affichage.
import {
  approachCells,
  buildLayout,
  canPlace,
  cellAt,
  cellCenter,
  dealerPoint,
  drinkCells,
  entranceCell,
  fillRatio,
  footprintCells,
  collides,
  isPatronFree,
  libreProche,
  isWalkable,
  moveWithCollision,
  nearestWalkable,
  pathToAny,
  ptToTile,
  reachableFrom,
  rotatedSize,
  seatPoints,
  SUB,
  type Candidate,
  type Layout,
  type Room,
} from './grid.ts';
import { computeQuality, decoTotals, genreOf, layoutBonuses, rectOf, touching, type LayoutBonus, type Quality } from './bonus.ts';
import { checkMilestones } from './cards.ts';
import { modsOf, modsSig, type Mods } from './mods.ts';
import { pick, pickWeighted, random, randRange } from './rng.ts';
import { updateDemandes, updateEffets, updateMecanique, newMecaState, onClientContent } from './mecaniques.ts';
import { updateScene } from './scene.ts';
import { tutoBloqueExpulsion, tutoBloqueRamassage, tutoBouge, tutoMaxClients, tutoRevendu, tableOfferte, updateTuto } from './tutoriel.ts';
import type { Cell, Client, Content, EquipmentDef, GameState, Meta, NpcDef, PlacedEquipment, Pt, SimEvent, StaffDef, StaffMember, ServiceDef, TenueDef, VenueDef, ZoneDef, Verre } from './types.ts';

export const STATE_VERSION = 30;
/** Les places debout (carte « Tout le monde debout ») ont un numéro à partir de celui-ci. */
export const STANDING = 100;
/** Durée d'un pas de simulation (secondes). */
export const DT = 0.05;
/** Vitesse de marche de base, en cases par seconde. */
export const WALK = 2.2;
export const RESALE = 0.5;
/** Distance (en cases, depuis le bord de l'objet) à laquelle le patron ramasse tout seul. */
export const REACH = 1.4;
/** Distance à la place du croupier pour que le patron distribue (il s'y assoit). */
export const DEAL_REACH = 0.3;
/** Durée de la petite animation pour s'asseoir ou se lever (secondes). */
export const SIT_TIME = 0.4;

export interface Result {
  ok: boolean;
  reason?: string;
}

// ---------- Accès pratiques ----------

export function venueOf(s: GameState, c: Content): VenueDef {
  const v = c.venues[s.venueId];
  if (!v) throw new Error(`Lieu inconnu : ${s.venueId}`);
  return v;
}

export function roomOf(s: GameState, c: Content): Room {
  return { venue: venueOf(s, c), zones: s.zones };
}

const layoutCache = new WeakMap<GameState, Layout>();

export function layoutOf(s: GameState, c: Content): Layout {
  let l = layoutCache.get(s);
  if (!l) {
    l = buildLayout(roomOf(s, c), c, s.equipment);
    layoutCache.set(s, l);
  }
  return l;
}

function invalidateLayout(s: GameState): void {
  layoutCache.delete(s);
}

/** Petite case dans l'encadrement de la porte (hors de la salle). */
export function doorCell(v: VenueDef): Cell {
  return [v.entree * SUB, v.hauteur * SUB];
}

/** Centre d'une petite case, en cases du décor. */
export const center = cellCenter;

export function countOwned(s: GameState, defId: string): number {
  return s.equipment.filter((e) => e.defId === defId).length;
}

/** Multiplicateur des prix (équipements, employés) dans le lieu actuel. */
export function multPrix(s: GameState, c: Content): number {
  return venueOf(s, c).multPrix ?? 1;
}

export function priceOf(s: GameState, c: Content, defId: string): number {
  const def = c.equipment[defId];
  if (!def) return Infinity;
  // tutoriel : la première table de poker est offerte
  if (tableOfferte(s, c, defId)) return 0;
  return Math.round(def.prix * multPrix(s, c) * c.paliers.croissance ** countOwned(s, defId) * modsOf(s, c).prix);
}

/**
 * Argent que rapporte ce jeu par seconde quand toutes ses places sont prises (client moyen, avec un croupier de base) :
 * sert à fixer le « plein » de sa pile. Une table pleine compte ses bonus de table complète.
 */
export function tauxPlein(s: GameState, c: Content, e: PlacedEquipment): number {
  const def = c.equipment[e.defId];
  if (!def || def.categorie === 'deco') return 0;
  const m = modsOf(s, c);
  let mult = equipmentMult(s, c, e);
  if (def.categorie === 'table' && !(e.pleinDepuis > 0)) mult *= m.tableComplete;
  return def.revenuParPlace * usablePlaces(s, c, e) * venueOf(s, c).multiplicateur * mult * richesse(s, c) * m.generosite;
}

/** Le plein de la pile d'un jeu : son plafond de base, ou ce qu'il rapporte en quelques secondes s'il est plein de monde (le plus grand des deux). */
export function pileCap(s: GameState, c: Content, e: PlacedEquipment): number {
  const def = c.equipment[e.defId];
  if (!def) return 0;
  const base = def.plafond * levelMult(c, equipmentLevel(s, e)) * venueOf(s, c).multiplicateur;
  return Math.max(base, tauxPlein(s, c, e) * c.regles.pile.secondesPleine);
}

// ---------- Niveaux des jeux (Boutique, « Améliorer ») ----------

/** Gains d'un jeu selon son niveau (1 au niveau 1) : la somme des bonus des paliers franchis (prix.json → niveauxJeux). */
export function levelMult(c: Content, level: number): number {
  let m = 1;
  for (let i = 0; i < Math.max(1, level) - 1; i++) m += c.paliers.jeux[i]?.bonus ?? 0;
  return m;
}

/** Niveau maximum d'un jeu : un niveau de plus que de paliers dans prix.json. */
export function niveauMaxJeu(c: Content): number {
  return c.paliers.jeux.length + 1;
}

/** Niveau d'un type de jeu : tous ses exemplaires l'ont (les nouveaux aussi). */
export function typeLevel(s: GameState, defId: string): number {
  let l = 1;
  for (const e of s.equipment) if (e.defId === defId && e.level > l) l = e.level;
  return l;
}

/** Prix pour faire monter d'un niveau tous les exemplaires posés de ce jeu (Infinity : impossible). */
export function typeUpgradePrice(s: GameState, c: Content, defId: string): number {
  const def = c.equipment[defId];
  if (!def || def.categorie === 'deco' || !def.lieux.includes(s.venueId)) return Infinity;
  const n = countOwned(s, defId);
  const l = typeLevel(s, defId);
  const palier = c.paliers.jeux[l - 1];
  if (!n || !palier) return Infinity;
  // prix.json peut fixer le prix de ce palier pour ce jeu (par exemplaire) ; sinon : prix de base × multiple du palier
  const base = c.paliers.jeuxPerso[defId]?.[l - 1] ?? def.prix * palier.prix;
  return Math.round(base * multPrix(s, c) * n * modsOf(s, c).prix);
}

export function upgradeType(s: GameState, c: Content, defId: string): Result {
  const price = typeUpgradePrice(s, c, defId);
  if (!Number.isFinite(price)) return { ok: false, reason: 'Niveau maximum' };
  if (s.money < price) return { ok: false, reason: 'Pas assez d’argent' };
  s.money = Math.max(0, s.money - price);
  const l = typeLevel(s, defId) + 1;
  for (const e of s.equipment) if (e.defId === defId) e.level = l;
  return { ok: true };
}

/** Places de jeu de toute la salle (les chaises des tables de bistrot et du coin fumeur n'en sont pas). */
export function totalSeats(s: GameState, c: Content): number {
  return s.equipment.reduce((a, e) => a + (c.equipment[e.defId]?.categorie === 'deco' ? 0 : usablePlaces(s, c, e)), 0);
}

/** Places d'un équipement (petites cases, relatives à l'objet), chaises en plus comprises. */
export function placesOf(s: GameState, c: Content, e: PlacedEquipment): Pt[] {
  const def = c.equipment[e.defId];
  if (!def) return [];
  const extra = def.categorie === 'table' ? modsOf(s, c).placesEnPlus : 0;
  return extra > 0 && def.placesEnPlus?.length ? [...def.places, ...def.placesEnPlus.slice(0, extra)] : def.places;
}

/** Places d'un équipement, en petites cases de la salle. */
export function seatPointsOf(s: GameState, c: Content, e: PlacedEquipment): Pt[] {
  const def = c.equipment[e.defId];
  if (!def) return [];
  const base = seatPoints(def, e.x, e.y, e.rot);
  const extra = placesOf(s, c, e).length - def.places.length;
  if (extra <= 0) return base;
  return [...base, ...seatPoints({ ...def, places: def.placesEnPlus!.slice(0, extra) }, e.x, e.y, e.rot)];
}

export function tables(s: GameState, c: Content): PlacedEquipment[] {
  return s.equipment.filter((e) => c.equipment[e.defId]?.croupier);
}

/** Tous les effets actifs (cartes, traits, Réputation). */
export function mods(s: GameState, c: Content): Mods {
  return modsOf(s, c);
}

/** Multiplicateur des effets de la décoration (cartes, traits). */
export function decoMult(s: GameState, c: Content): number {
  return modsOf(s, c).deco;
}

/** Qualité de la clientèle (étoiles) et ce qui la limite : lieu, prestige des jeux, décoration. */
export function quality(s: GameState, c: Content): Quality {
  return cached(s, c).quality;
}

/** Plus la clientèle est huppée, plus elle dépense (générosité en plus). */
export function richesse(s: GameState, c: Content): number {
  return 1 + c.regles.qualite.richesseParEtoile * (quality(s, c).stars - 1);
}

interface Cached {
  sig: string;
  map: Map<number, LayoutBonus>;
  quality: Quality;
  attract: number;
  /** Patience de tous les clients (1 = normale ; la table à boissons de la cave l'augmente). */
  calm: number;
  /** Nombre d'objets par catégorie, et combien en touchent un autre de la même catégorie. */
  count: Record<string, number>;
  touching: Record<string, number>;
  /** Petites cases accessibles depuis l'entrée. */
  reach: Uint8Array;
  /** Places debout autour de chaque table. */
  standing: Map<number, Cell[]>;
  /** Places assises utilisables de chaque jeu (celles qu'on peut atteindre à pied depuis l'entrée ; une place collée au mur ne l'est pas). */
  seats: Map<number, boolean[]>;
}
const bonusCache = new WeakMap<Layout, Cached>();
const NO_BONUS: LayoutBonus = { revenu: 1, patience: 1, labels: [] };

/** Signature de ce qui change les bonus sans changer la salle (cartes, traits…). */
function bonusSig(s: GameState, c: Content): string {
  void c;
  return modsSig(s);
}

/** Effets d'agencement, qualité et attractivité, recalculés seulement quand la salle ou les bonus changent. */
function cached(s: GameState, c: Content): Cached {
  const l = layoutOf(s, c);
  const sig = bonusSig(s, c);
  let b = bonusCache.get(l);
  if (!b || b.sig !== sig) {
    const m = modsOf(s, c);
    const mult = m.deco;
    const count: Record<string, number> = {};
    const near: Record<string, number> = {};
    const items = s.equipment.map((e) => ({ e, def: c.equipment[e.defId] })).filter((q) => q.def);
    const rects = items.map((q) => rectOf(q.def!, q.e));
    items.forEach((q, i) => {
      const cat = q.def!.categorie;
      count[cat] = (count[cat] ?? 0) + 1;
      if (items.some((o, j) => j !== i && o.def!.categorie === cat && touching(rects[i]!, rects[j]!))) near[cat] = (near[cat] ?? 0) + 1;
    });
    const reach = reachableFrom(l, l.entrance);
    const totals = decoTotals(c, s.equipment, mult, m.bar);
    b = {
      sig,
      map: layoutBonuses(c, s.equipment, mult),
      quality: computeQuality(c, venueOf(s, c), s.equipment, { decoMult: mult, barMult: m.bar, bonus: m.qualite, maxBonus: m.qualite }),
      attract: 1 + totals.attractivite,
      calm: 1 + totals.patience,
      count,
      touching: near,
      reach,
      standing: standingSpots(s, c, l, reach),
      seats: usableSeats(s, c, l, reach),
    };
    bonusCache.set(l, b);
  }
  return b;
}

/** Effets d'agencement de chaque objet. */
export function layoutBonusMap(s: GameState, c: Content): Map<number, LayoutBonus> {
  return cached(s, c).map;
}

export function layoutBonus(s: GameState, c: Content, uid: number): LayoutBonus {
  return layoutBonusMap(s, c).get(uid) ?? NO_BONUS;
}

/** Arrivées de clients en plus grâce à la décoration (1 = aucune). */
export function attractivite(s: GameState, c: Content): number {
  return cached(s, c).attract;
}

/** Patience de tous les clients : cartes, traits, et décorations qui les calment partout (table à boissons de la cave). */
export function patienceDeTous(s: GameState, c: Content): number {
  return modsOf(s, c).patience * cached(s, c).calm;
}

/** Pour chaque jeu, quelles places assises sont atteignables à pied. */
function usableSeats(s: GameState, c: Content, l: Layout, reach: Uint8Array): Map<number, boolean[]> {
  const out = new Map<number, boolean[]>();
  for (const e of s.equipment) {
    const def = c.equipment[e.defId];
    if (!def || def.categorie === 'deco') continue;
    out.set(e.uid, seatPointsOf(s, c, e).map((p) => approachCells(def, e.x, e.y, e.rot, p).some(([x, y]) => inReach(l, reach, x, y))));
  }
  return out;
}

/** Nombre de places assises qu'on peut vraiment utiliser dans ce jeu (celles qui sont collées au mur ou bouchées ne comptent pas). */
export function usablePlaces(s: GameState, c: Content, e: PlacedEquipment): number {
  const u = cached(s, c).seats.get(e.uid);
  return u ? u.filter(Boolean).length : placesOf(s, c, e).length;
}

/** Places debout autour des tables : cases libres et accessibles le long du meuble (deux par table au plus). */
function standingSpots(s: GameState, c: Content, l: Layout, reach: Uint8Array): Map<number, Cell[]> {
  const out = new Map<number, Cell[]>();
  const used = new Set<string>();
  for (const e of s.equipment) {
    const def = c.equipment[e.defId];
    if (def?.categorie !== 'table') continue;
    // pas sur les cases d'où l'on s'assoit (ni celles du croupier)
    const keep = new Set<string>();
    for (const p of [...seatPointsOf(s, c, e), dealerPoint(def, e.x, e.y, e.rot)])
      if (p) for (const [x, y] of approachCells(def, e.x, e.y, e.rot, p)) keep.add(`${x},${y}`);
    const spots: Cell[] = [];
    for (const [x, y] of accessCells(s, c, e)) {
      const k = `${x},${y}`;
      if (spots.length >= 2) break;
      if (keep.has(k) || used.has(k) || l.aisle[y * l.w + x] || !reach[y * l.w + x]) continue;
      spots.push([x, y]);
      used.add(k);
    }
    out.set(e.uid, spots);
  }
  return out;
}

/** Zones de départ du lieu (à 0 $) : la « salle de départ ». */
export function startZones(v: VenueDef): string[] {
  return v.zones.filter((z) => z.prix === 0).map((z) => z.id);
}

/** Remplissage de la salle de départ (les espaces achetés ne comptent pas) : sert au déménagement. */
export function fill(s: GameState, c: Content): number {
  const v = venueOf(s, c);
  return fillRatio(c, { venue: v, zones: startZones(v) }, s.equipment);
}

// ---------- Employés ----------

/** Un employé (ou, par son id, le premier de ce type) : la fiche d'un membre de l'équipe. */
type Employe = StaffMember | string;

function membre(s: GameState, e: Employe): StaffMember | undefined {
  return typeof e === 'string' ? s.staff.find((m) => m.id === e) : e;
}

/** Niveau acheté d'un employé (sans le bonus du magasin à gemmes) : seuls les dealers en ont, chacun le sien. */
export function staffLevelBase(s: GameState, e: Employe): number {
  return membre(s, e)?.niveau ?? 1;
}

/** Niveau d'un employé tel qu'il travaille : le niveau acheté, plus 1 pendant « Équipe motivée » (magasin à gemmes). */
export function staffLevel(s: GameState, e: Employe): number {
  return staffLevelBase(s, e) + ((s.boosts?.employes ?? 0) > 0 ? 1 : 0);
}

/** Niveau maximum d'un dealer : un niveau de plus que de paliers dans prix.json. */
export function niveauMaxDealer(c: Content): number {
  return c.paliers.dealers.length + 1;
}

/** Bonus de vitesse ou de revenu d'un employé à ce niveau (dealers : somme des gains des paliers de prix.json, jamais de vitesse ; autres : seulement le bonus « Équipe motivée »). */
function bonusNiveau(c: Content, def: StaffDef, niveau: number, quoi: 'vitesse' | 'revenu'): number {
  if (def.tache !== 'distribuer') return quoi === 'vitesse' ? (def.bonusVitesseParNiveau ?? 0) * (niveau - 1) : 0;
  // l'amélioration d'un dealer ne change que les gains de sa table, pas sa vitesse
  if (quoi === 'vitesse') return 0;
  let b = 0;
  for (let i = 0; i < niveau - 1; i++) b += c.paliers.dealers[i]?.revenu ?? 0;
  return b;
}

/** Niveau d'un jeu tel qu'il rapporte : son niveau, plus 1 pendant « Jeux au top » (magasin à gemmes). */
export function equipmentLevel(s: GameState, e: PlacedEquipment): number {
  return e.level + ((s.boosts?.equipements ?? 0) > 0 ? 1 : 0);
}

export function staffCount(s: GameState, id: string): number {
  return s.staff.filter((m) => m.id === id).length;
}

export function hirePrice(s: GameState, c: Content, id: string): number {
  const def = c.staff[id];
  if (!def) return Infinity;
  return Math.round(def.prix * multPrix(s, c) * def.multPrixEmbauche ** staffCount(s, id));
}

/** Cet employé peut-il être embauché dans ce lieu (certains n'arrivent qu'à partir d'une certaine salle) ? */
export function staffAvailable(s: GameState, c: Content, def: StaffDef): boolean {
  return venueOf(s, c).numero >= (def.lieuMin ?? 1);
}

/** Pourquoi on ne peut pas embaucher cet employé pour l'instant (lieu trop petit, pas de bar), ou null. */
export function staffBlocked(s: GameState, c: Content, def: StaffDef): string | null {
  if (!staffAvailable(s, c, def)) {
    const v = Object.values(c.venues).find((q) => q.numero === def.lieuMin);
    return `Disponible à partir de « ${v?.nom ?? 'plus tard'} »`;
  }
  if (def.exigeBar && !barAServeurs(s, c)) return 'Achète d’abord le bar (Boutique, Décoration)';
  return null;
}

/** Le bar posé qui permet d'avoir des serveurs (lieux 4 et 5). */
export function barAServeurs(s: GameState, c: Content): PlacedEquipment | undefined {
  return s.equipment.find((e) => c.equipment[e.defId]?.boisson?.serveurs);
}

/** Nombre maximum d'employés de ce type (prix.json ; dealers : un par table). */
export function staffMax(s: GameState, c: Content, def: StaffDef): number {
  if (def.tache === 'distribuer') return Math.min(tables(s, c).length, def.max ?? 99);
  return def.max ?? 99;
}

/** Vitesse de travail (réparer, servir, expulser) : 1 au niveau 1. */
export function staffWorkSpeed(s: GameState, c: Content, e: Employe): number {
  const def = c.staff[typeof e === 'string' ? e : e.id];
  if (!def) return 1;
  const m = modsOf(s, c);
  return (1 + bonusNiveau(c, def, staffLevel(s, e), 'vitesse')) * m.vitesseEmployes * (def.tache === 'servir' ? m.vitesseServeurs : 1);
}

/** Ce que gagne vraiment un client servi, cartes comprises (c'est ce que montre la fiche d'embauche du serveur). */
export function serviceEffectif(s: GameState, c: Content, def: StaffDef): ServiceDef | undefined {
  if (!def.service) return undefined;
  const m = modsOf(s, c);
  return { ...def.service, patience: def.service.patience + m.servicePatience + m.verrePatience, plateau: def.service.plateau + m.plateau };
}

export function staffSpeed(s: GameState, c: Content, e: Employe): number {
  const def = c.staff[typeof e === 'string' ? e : e.id];
  if (!def) return WALK;
  const m = modsOf(s, c);
  return WALK * def.vitesse * (1 + bonusNiveau(c, def, staffLevel(s, e), 'vitesse')) * m.vitesseEmployes * (def.tache === 'servir' ? m.vitesseServeurs : 1);
}

/** Gain de revenu de la table d'un dealer grâce à son niveau (0,25 = +25 %). */
export function staffRevenuBonus(s: GameState, c: Content, e: Employe): number {
  const def = c.staff[typeof e === 'string' ? e : e.id];
  return def ? bonusNiveau(c, def, staffLevel(s, e), 'revenu') : 0;
}

/** Vitesse en plus d'un employé grâce à son niveau (0,2 = +20 %). */
export function staffVitesseBonus(s: GameState, c: Content, e: Employe): number {
  const def = c.staff[typeof e === 'string' ? e : e.id];
  return def ? bonusNiveau(c, def, staffLevel(s, e), 'vitesse') : 0;
}

/** Prix du niveau suivant d'un dealer (Infinity : niveau maximum, ou pas un dealer). Chaque dealer s'améliore seul. */
export function staffUpgradePrice(s: GameState, c: Content, e: Employe): number {
  const m = membre(s, e);
  const def = m && c.staff[m.id];
  if (!m || !def || def.tache !== 'distribuer') return Infinity;
  const palier = c.paliers.dealers[staffLevelBase(s, m) - 1];
  return palier ? Math.round(palier.prix * multPrix(s, c)) : Infinity;
}

// ---------- Croupiers ----------

function dist(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Où s'assoit le croupier de cette table, en cases du décor (null pour une machine). */
export function dealerSpot(c: Content, e: PlacedEquipment): { x: number; y: number } | null {
  const def = c.equipment[e.defId];
  const p = def && dealerPoint(def, e.x, e.y, e.rot);
  return p ? ptToTile(p) : null;
}

/** Où s'assoit le client n° index, en cases du décor (avec la partie : chaises en plus et places debout). */
export function seatSpot(c: Content, e: PlacedEquipment, index: number, s?: GameState): { x: number; y: number } | null {
  if (s && index >= STANDING) {
    const cell = cached(s, c).standing.get(e.uid)?.[index - STANDING];
    return cell ? center(cell) : null;
  }
  const def = c.equipment[e.defId];
  const p = def && (s ? seatPointsOf(s, c, e) : seatPoints(def, e.x, e.y, e.rot))[index];
  return p ? ptToTile(p) : null;
}

function approachesOf(c: Content, e: PlacedEquipment, p: Pt | null): Cell[] {
  const def = c.equipment[e.defId];
  return def && p ? approachCells(def, e.x, e.y, e.rot, p) : [];
}

/** Le patron est-il assis à la place du croupier de cette table ? */
export function patronDeals(s: GameState, c: Content, e: PlacedEquipment): boolean {
  if (s.patronKO || s.patronCourse || s.patronJackpot) return false;
  const spot = dealerSpot(c, e);
  return !!spot && dist(s.player, spot) <= DEAL_REACH;
}

/** Qui fait tourner cet équipement ? Les machines n'ont besoin de personne. */
export function dealtBy(s: GameState, c: Content, e: PlacedEquipment): 'machine' | 'patron' | StaffMember | null {
  const spot = dealerSpot(c, e);
  if (!spot) return 'machine';
  if (dist(s.player, spot) <= DEAL_REACH) return 'patron';
  for (const m of s.staff) if (m.targetUid === e.uid && c.staff[m.id]?.tache === 'distribuer' && m.sit >= 1) return m;
  return null;
}

/** Multiplicateur de revenu d'un jeu : cartes, agencement, table pleine… (sans le client). */
export function equipmentMult(s: GameState, c: Content, e: PlacedEquipment): number {
  const def = c.equipment[e.defId];
  if (!def || def.categorie === 'deco') return 1;
  const cat = def.categorie;
  const m = modsOf(s, c);
  const k = cached(s, c);
  let mult = m.revenu[cat] * layoutBonus(s, c, e.uid).revenu * levelMult(c, equipmentLevel(s, e));
  for (const v of m.voisins) if (v.cible === cat) mult *= 1 + v.parVoisin * (k.touching[cat] ?? 0);
  for (const q of m.seuils) if (q.cible === cat && (k.count[cat] ?? 0) >= q.min) mult *= q.mult;
  for (const q of m.peu) if (q.cible === cat && (k.count[cat] ?? 0) < q.max) mult *= q.mult;
  if (cat === 'table' && e.pleinDepuis > 0) {
    mult *= m.tableComplete;
    if (m.telepathe) mult *= 1 + Math.min(m.telepathe.max, (m.telepathe.parMinute * e.pleinDepuis) / 60);
  }
  return mult;
}

/** Revenu par seconde d'un client à cet équipement (0 sans croupier). Debout : une partie seulement. */
export function seatRate(s: GameState, c: Content, e: PlacedEquipment, npcId: string, standing = false): number {
  const def = c.equipment[e.defId];
  const npc = c.npcs[npcId];
  if (!def || !npc || e.panne) return 0;
  const by = dealtBy(s, c, e);
  if (!by) return 0;
  let bonus = 1;
  if (typeof by === 'object') {
    bonus += staffRevenuBonus(s, c, by);
  }
  const m = modsOf(s, c);
  const part = standing ? m.debout : 1;
  return def.revenuParPlace * npc.generosite * venueOf(s, c).multiplicateur * bonus * equipmentMult(s, c, e) * richesse(s, c) * m.generosite * part;
}

/**
 * Part des bonus qui rend le jeu plus rentable sans vider le budget du client plus vite :
 * cartes, agencement, étoiles. Le client dépense son budget au rythme de base ; la salle en garde ×takeMult.
 */
export function takeMult(s: GameState, c: Content, e: PlacedEquipment): number {
  return equipmentMult(s, c, e) * richesse(s, c) * modsOf(s, c).generosite;
}


// ---------- Zones (caves voisines) ----------

export function zoneOwned(s: GameState, z: ZoneDef): boolean {
  return s.zones.includes(z.id);
}

/** Une cave voisine s'achète si elle touche une zone déjà possédée. */
export function zoneAvailable(s: GameState, c: Content, z: ZoneDef): boolean {
  if (zoneOwned(s, z)) return false;
  return venueOf(s, c).zones.some((o) => {
    if (!zoneOwned(s, o)) return false;
    const touchX = z.x === o.x + o.largeur || o.x === z.x + z.largeur;
    const touchY = z.y === o.y + o.hauteur || o.y === z.y + z.hauteur;
    const overlapX = z.x < o.x + o.largeur && o.x < z.x + z.largeur;
    const overlapY = z.y < o.y + o.hauteur && o.y < z.y + z.hauteur;
    return (touchX && overlapY) || (touchY && overlapX);
  });
}

export function buyZone(s: GameState, c: Content, zoneId: string, ev: SimEvent[] = []): Result {
  const z = venueOf(s, c).zones.find((q) => q.id === zoneId);
  if (!z) return { ok: false, reason: 'Zone inconnue' };
  if (zoneOwned(s, z)) return { ok: false, reason: 'Déjà à toi' };
  if (!zoneAvailable(s, c, z)) return { ok: false, reason: "Il faut d'abord ouvrir un espace qui le touche" };
  if (s.money < z.prix) return { ok: false, reason: 'Pas assez d’argent' };
  s.money -= z.prix;
  s.zones.push(z.id);
  ev.push({ type: 'zone', zoneId: z.id });
  layoutChanged(s, c, ev, 0);
  return { ok: true };
}

// ---------- Nouvelle partie ----------

/** Le patron commence au milieu de la dernière allée (case du décor). */
/** Tenue du patron : la dernière dont la salle est atteinte (il ne déménage que vers l'avant). */
export function tenueOf(s: GameState, c: Content): TenueDef | undefined {
  const n = venueOf(s, c).numero;
  let t: TenueDef | undefined;
  for (const q of c.tenues) if (q.salle <= n) t = q;
  return t ?? c.tenues[0];
}

/** Image d'un employé dans le lieu actuel (fichier de public/assets/characters/) : sa tenue du lieu, sinon son image de base. */
export function staffImage(c: Content, id: string, numeroLieu: number): string {
  const d = c.staff[id];
  if (!d) return 'fallback.png';
  let image = d.image;
  for (const t of d.tenues ?? []) if (t.salle <= numeroLieu) image = t.image;
  return image;
}

export function startPosition(v: VenueDef): { x: number; y: number } {
  const a = v.allees[v.allees.length - 1] ?? [v.entree, v.hauteur - 1];
  return { x: a[0] + 0.5, y: a[1] + 0.5 };
}

export function createGame(c: Content, seed: number, venueId?: string): GameState {
  const venue = venueId ? c.venues[venueId] : Object.values(c.venues).sort((a, b) => a.numero - b.numero)[0];
  if (!venue) throw new Error('Aucun lieu dans venues.json');
  const s: GameState = {
    version: STATE_VERSION,
    rng: seed | 0,
    time: 0,
    venueId: venue.id,
    zones: startZones(venue),
    money: venue.argentDepart,
    equipment: [],
    clients: [],
    staff: [],
    player: startPosition(venue),
    playerCollectTimer: 0,
    patronAction: null,
    nextUid: 1,
    spawnTimer: 2,
    seen: {},
    cartes: [],
    offreCartes: null,
    cartesEnAttente: 0,
    demenagementPropose: false,
    paliersAtteints: 0,
    visites: {},
    fileArrivees: [],
    effets: [],
    demande: null,
    reponse: null,
    meca: newMecaState(venue),
    scene: null,
    pointe: { prochaine: c.regles.pointe.periode, reste: 0 },
    repos: { spectacle: 0, mariage: 0 },
    sceneCompte: {},
    meta: newMeta(),
    boosts: newBoosts(),
    // le tutoriel est lancé à part (nouvelle partie du joueur), jamais par le simulateur d'équilibrage
    tuto: null,
    stats: {
      totalEarned: 0,
      manualCollected: 0,
      staffCollected: 0,
      incomeRate: 0,
      ramassageCaissiers: 0,
      clientsServed: 0,
      clientsComplained: 0,
      patronDealTime: 0,
      reparations: 0,
      boissons: 0,
      expulsions: 0,
      vole: 0,
      jackpots: 0,
      nbJackpots: 0,
      grossesMises: 0,
      nbGrossesMises: 0,
      fetes: 0,
      faveurs: 0,
      refus: 0,
      spectacles: 0,
      mariages: 0,
      pourboires: 0,
    },
  };
  for (const d of venue.equipementsDepart) s.equipment.push(newEquipment(s.nextUid++, d.id, d.x, d.y, d.rot, 0));
  return s;
}

export function newBoosts(): GameState['boosts'] {
  return { temps: 0, vitesse: 1, employes: 0, equipements: 0 };
}

export function newMeta(): Meta {
  return {
    gemmes: 0,
    quetes: {},
    pubs: { total: 0, derniere: 0 },
    rerolls: { pubsCartes: 0, pubsTraits: 0 },
    reputation: 0,
    reputationTotale: 0,
    arbre: {},
    traits: [],
    offreTraits: null,
    demenagements: 0,
    arriveeLieu: 0,
    historique: [],
    totaux: {},
    fin: null,
    histoire: { vues: [], cine: null, arrivee: null },
  };
}

export function newEquipment(uid: number, defId: string, x: number, y: number, rot: Candidate['rot'], prixPaye: number): PlacedEquipment {
  return { uid, defId, x, y, rot, level: 1, pile: 0, prixPaye, usure: 0, panne: false, reparation: 0, pleinDepuis: 0 };
}

// ---------- Commandes du joueur ----------

export function buy(s: GameState, c: Content, cand: Candidate, ev: SimEvent[] = []): Result {
  const def = c.equipment[cand.defId];
  if (def && !def.lieux.includes(s.venueId)) return { ok: false, reason: 'Pas disponible dans ce lieu' };
  if (def?.deBase) return { ok: false, reason: 'Elle est déjà là' };
  if (def?.max && countOwned(s, def.id) >= def.max) return { ok: false, reason: `Pas plus de ${def.max} dans la salle` };
  const price = priceOf(s, c, cand.defId);
  if (s.money < price) return { ok: false, reason: 'Pas assez d’argent' };
  const check = canPlace(c, roomOf(s, c), s.equipment, cand);
  if (!check.ok) return check;
  s.money = Math.max(0, s.money - price);
  const level = typeLevel(s, cand.defId);
  s.equipment.push({ ...newEquipment(s.nextUid++, cand.defId, cand.x, cand.y, cand.rot, price), level });
  layoutChanged(s, c, ev, 0);
  return { ok: true };
}

export function move(s: GameState, c: Content, uid: number, x: number, y: number, rot: Candidate['rot'], ev: SimEvent[] = []): Result {
  const e = s.equipment.find((q) => q.uid === uid);
  if (!e) return { ok: false, reason: 'Introuvable' };
  if (e.x === x && e.y === y && e.rot === rot) return { ok: true };
  const lock = sceneLock(s, c, uid);
  if (lock) return { ok: false, reason: lock };
  const check = canPlace(c, roomOf(s, c), s.equipment, { defId: e.defId, x, y, rot }, uid);
  if (!check.ok) return check;
  e.x = x;
  e.y = y;
  e.rot = rot;
  layoutChanged(s, c, ev, uid);
  return { ok: true };
}

/** Pendant un spectacle ou un mariage, ni la scène ni la zone de mariage ne se déplacent ou ne se vendent (null = libre). */
export function sceneLock(s: GameState, c: Content, uid: number): string | null {
  if (!s.scene) return null;
  const e = s.equipment.find((q) => q.uid === uid);
  const def = e && c.equipment[e.defId];
  if (s.scene.uid !== uid && !def?.scene && !def?.mariage) return null;
  return s.scene.type === 'mariage' ? 'Pas pendant le mariage : attends la fin de la fête' : 'Pas pendant le spectacle : attends la fin';
}

export function resaleValue(e: PlacedEquipment): number {
  return Math.floor(e.prixPaye * RESALE);
}

export function sell(s: GameState, c: Content, uid: number, ev: SimEvent[] = []): Result {
  const i = s.equipment.findIndex((q) => q.uid === uid);
  if (i < 0) return { ok: false, reason: 'Introuvable' };
  const e = s.equipment[i]!;
  if (c.equipment[e.defId]?.deBase) return { ok: false, reason: 'Ça reste dans la salle : tu peux seulement la déplacer' };
  const lock = sceneLock(s, c, uid);
  if (lock) return { ok: false, reason: lock };
  if (e.pile > 0) collect(s, c, uid, 'patron', ev);
  s.money += resaleValue(e);
  s.equipment.splice(i, 1);
  layoutChanged(s, c, ev, uid);
  if (s.tuto) tutoRevendu(s, c, e.defId);
  return { ok: true };
}

export function collect(s: GameState, c: Content, uid: number, by: 'patron' | number, ev: SimEvent[] = []): number {
  const e = s.equipment.find((q) => q.uid === uid);
  if (!e || e.pile <= 0) return 0;
  // Carte « Patron tactile » : ramasser à la main rapporte plus.
  const amount = e.pile * (by === 'patron' ? modsOf(s, c).ramassageMain : 1);
  e.pile = 0;
  s.money += amount;
  if (by === 'patron') s.stats.manualCollected += amount;
  else {
    s.stats.staffCollected += amount;
    staffCollectedThisTick += amount;
  }
  ev.push({ type: 'collect', uid, amount, by });
  return amount;
}

/** Distance d'un point (cases du décor) au bord d'un équipement, en cases du décor. */
export function distanceTo(c: Content, e: PlacedEquipment, x: number, y: number): number {
  const def = c.equipment[e.defId];
  if (!def) return Infinity;
  const [w, h] = rotatedSize(def, e.rot);
  const x0 = e.x / SUB;
  const y0 = e.y / SUB;
  const dx = Math.max(x0 - x, 0, x - (x0 + w / SUB));
  const dy = Math.max(y0 - y, 0, y - (y0 + h / SUB));
  return Math.hypot(dx, dy);
}

export function hire(s: GameState, c: Content, staffId: string): Result {
  const def = c.staff[staffId];
  if (!def) return { ok: false, reason: 'Employé inconnu' };
  const blocked = staffBlocked(s, c, def);
  if (blocked) return { ok: false, reason: blocked };
  if (staffCount(s, staffId) >= staffMax(s, c, def))
    return { ok: false, reason: def.tache === 'distribuer' ? 'Un croupier par table : achète une table de plus' : 'Déjà embauché' };
  const price = hirePrice(s, c, staffId);
  if (s.money < price) return { ok: false, reason: 'Pas assez d’argent' };
  s.money -= price;
  const v = venueOf(s, c);
  const door = center(doorCell(v));
  s.staff.push({ uid: s.nextUid++, id: staffId, x: door.x, y: door.y, path: [entranceCell(v)], targetUid: null, timer: 0, facing: 1, sit: 0 });
  return { ok: true };
}

/** Employé offert (arbre de Réputation) : arrive par la porte, sans payer. */
export function hireFree(s: GameState, c: Content, staffId: string): boolean {
  const def = c.staff[staffId];
  if (!def || staffBlocked(s, c, def) || staffCount(s, staffId) >= staffMax(s, c, def)) return false;
  const v = venueOf(s, c);
  const door = center(doorCell(v));
  s.staff.push({ uid: s.nextUid++, id: staffId, x: door.x, y: door.y, path: [entranceCell(v)], targetUid: null, timer: 0, facing: 1, sit: 0 });
  return true;
}

/** Améliore UN dealer (le niveau suivant de prix.json → niveauxDealers) : le joueur choisit sur quelle table il veut son meilleur dealer. */
export function upgradeStaff(s: GameState, c: Content, uid: number): Result {
  const m = s.staff.find((q) => q.uid === uid);
  if (!m) return { ok: false, reason: 'Employé introuvable' };
  const price = staffUpgradePrice(s, c, m);
  if (!Number.isFinite(price)) return { ok: false, reason: c.staff[m.id]?.tache === 'distribuer' ? 'Niveau maximum' : 'Cet employé ne s’améliore pas' };
  if (s.money < price) return { ok: false, reason: 'Pas assez d’argent' };
  s.money -= price;
  m.niveau = staffLevelBase(s, m) + 1;
  return { ok: true };
}

/** Le patron se déplace (appelé par l'affichage, avec collisions). */
export function movePlayer(s: GameState, c: Content, dx: number, dy: number): void {
  // il traîne quelqu'un dehors, court de joie, hurle (jackpot) ou célèbre un mariage
  if (s.patronEscorte != null || s.patronCourse || s.patronJackpot || s.patronMariage || s.patronSpectacle) return;
  if (dx || dy) s.patronKO = false; // le joueur le fait bouger : il se relève
  if ((dx || dy) && s.tuto) tutoBouge(s);
  s.player = moveWithCollision(layoutOf(s, c), s.player, dx, dy);
}

// ---------- Changement d'agencement ----------

export function layoutChanged(s: GameState, c: Content, ev: SimEvent[], changedUid: number): void {
  invalidateLayout(s);
  const l = layoutOf(s, c);
  const exists = new Set(s.equipment.map((e) => e.uid));
  const untouched = (uid: number | null) => uid !== null && uid !== changedUid && exists.has(uid);
  for (const cl of s.clients) {
    if (cl.seat && !untouched(cl.seat.uid)) {
      const line = pick(s, c.texts.tableDeplacee);
      if (line) ev.push({ type: 'say', clientId: cl.id, text: line, mood: 'colere' });
      cl.sit = 0;
      unstick(l, cl);
      leave(s, c, cl);
      continue;
    }
    if (cl.pause && !untouched(cl.pause.uid)) {
      // sa chaise de pause a bougé : il se lève et reprend sa route
      cl.sit = 0;
      unstick(l, cl);
      endPause(s, c, cl);
      continue;
    }
    if (cl.phase === 'installe' || cl.phase === 'joue' || cl.phase === 'leve' || cl.phase === 'pause') continue; // à sa place : on ne le bouge pas
    // invité assis sur sa chaise de mariage (la zone ne bouge pas pendant le mariage) : il y reste
    if (cl.phase === 'scene' && cl.scene?.siege && (cl.scene.etape === 'glisse' || cl.scene.etape === 'attend')) continue;
    unstick(l, cl);
    repathClient(s, c, cl);
  }
  for (const m of s.staff) {
    // Un croupier assis à une table qui n'a pas bougé reste à sa place.
    if (m.sit > 0 && c.staff[m.id]?.tache === 'distribuer' && untouched(m.targetUid)) continue;
    m.sit = 0;
    unstick(l, m);
    m.targetUid = null;
    m.path = [];
    m.timer = 0;
  }
  // Le patron ne doit jamais rester coincé dans un meuble ou dans un coin fermé.
  const reach = reachableFrom(l, l.entrance);
  const [px, py] = cellAt(s.player.x, s.player.y);
  const i = py * l.w + px;
  if (!isPatronFree(l, px, py) || (!reach[i] && !l.dealer[i])) s.player = center(nearestWalkable(l, s.player.x, s.player.y));
  // un meuble posé tout contre lui (sans le recouvrir) ne doit pas le coincer non plus
  else if (collides(l, s.player.x, s.player.y)) s.player = libreProche(l, s.player.x, s.player.y) ?? center(nearestWalkable(l, s.player.x, s.player.y));
  ev.push({ type: 'layout' });
}

function unstick(l: Layout, p: { x: number; y: number }): void {
  const [cx, cy] = cellAt(p.x, p.y);
  if (cy >= l.h) return; // encore dans l'encadrement de la porte
  if (!isWalkable(l, cx, cy)) Object.assign(p, center(nearestWalkable(l, p.x, p.y)));
}

function currentCell(l: Layout, p: { x: number; y: number }): Cell {
  const cell = cellAt(p.x, p.y);
  if (cell[1] >= l.h) return l.entrance;
  return cell;
}

/** Chemin vers l'une des petites cases visées, en partant éventuellement de l'encadrement de la porte. */
function pathFor(s: GameState, c: Content, from: { x: number; y: number }, targets: readonly Cell[]): Cell[] | null {
  const l = layoutOf(s, c);
  const inDoor = cellAt(from.x, from.y)[1] >= l.h;
  const p = pathToAny(l, currentCell(l, from), targets);
  if (!p) return null;
  return inDoor ? [l.entrance, ...p] : p;
}

function seatApproaches(s: GameState, c: Content, seat: { uid: number; index: number }): Cell[] {
  const e = s.equipment.find((q) => q.uid === seat.uid);
  const def = e && c.equipment[e.defId];
  if (!e || !def) return [];
  if (seat.index >= STANDING) {
    const cell = cached(s, c).standing.get(e.uid)?.[seat.index - STANDING];
    return cell ? [cell] : [];
  }
  return approachesOf(c, e, seatPointsOf(s, c, e)[seat.index] ?? null);
}

function repathClient(s: GameState, c: Content, cl: Client): void {
  const v = venueOf(s, c);
  if (cl.phase === 'vers-place' && cl.seat) {
    const p = pathFor(s, c, cl, seatApproaches(s, c, cl.seat));
    if (p) cl.path = p;
    else leave(s, c, cl);
  } else if (cl.phase === 'depart' || cl.phase === 'rale') {
    const p = pathFor(s, c, cl, [entranceCell(v)]);
    cl.path = [...(p ?? []), doorCell(v)];
  } else if (cl.phase === 'vers-pause') {
    const p = pathFor(s, c, cl, pauseApproaches(s, c, cl));
    if (p) cl.path = p;
    else endPause(s, c, cl);
  } else if (cl.phase === 'boit') backToSeat(s, c, cl);
  else if (cl.phase === 'scene') {
    // le décor a changé : il retrouve son chemin vers sa case, sinon il retourne jouer
    const k = cl.scene;
    if (k && k.etape === 'sort') return;
    const p = k && pathFor(s, c, cl, [k.vers]);
    if (k && p) {
      cl.path = p;
      k.etape = 'va';
    } else leaveScene(s, c, cl);
  }
  else if (cl.phase === 'flane' || cl.phase === 'court') cl.path = [];
  else if (cl.phase === 'curieux') {
    // le décor a changé pendant qu'il regardait : il retourne à sa place
    delete cl.curieux;
    cl.phase = 'vers-place';
    repathClient(s, c, cl);
  }
}

/** Le client s'en va : s'il est assis, il se lève d'abord (petite animation). */
function leave(s: GameState, c: Content, cl: Client): void {
  if (cl.sit > 0 && cl.seat) {
    const l = layoutOf(s, c);
    const reach = reachableFrom(l, l.entrance);
    const out = seatApproaches(s, c, cl.seat).find(([x, y]) => inReach(l, reach, x, y));
    if (out) {
      cl.phase = 'leve';
      cl.path = [out];
      cl.earning = false;
      return;
    }
  }
  cl.sit = 0;
  cl.seat = null;
  cl.phase = 'depart';
  cl.earning = false;
  delete cl.pause;
  delete cl.boit;
  delete cl.revient;
  delete cl.scene;
  repathClient(s, c, cl);
}

function inReach(l: Layout, reach: Uint8Array, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < l.w && y < l.h && reach[y * l.w + x] === 1;
}

/** Glisse vers un point pendant l'animation : arrive pile quand sit atteint 0 ou 1. */
function slideTo(p: { x: number; y: number }, target: { x: number; y: number }, remaining: number, dt: number): void {
  const k = Math.min(1, dt / Math.max(dt, remaining));
  p.x += (target.x - p.x) * k;
  p.y += (target.y - p.y) * k;
}

// ---------- Clients ----------

/** Places libres (assises), ou places debout autour des tables si `standing`. */
export function freeSeats(s: GameState, c: Content, standing = false): { uid: number; index: number; genre: string }[] {
  // les chaises des décorations (pauses) ne sont pas des places de jeu
  const taken = new Set(s.clients.filter((q) => q.seat).map((q) => `${q.seat!.uid}:${q.seat!.index}`));
  const out: { uid: number; index: number; genre: string }[] = [];
  const k = cached(s, c);
  for (const e of s.equipment) {
    const def = c.equipment[e.defId];
    if (!def || def.categorie === 'deco') continue;
    if (standing) {
      (k.standing.get(e.uid) ?? []).forEach((_, j) => {
        if (!taken.has(`${e.uid}:${STANDING + j}`)) out.push({ uid: e.uid, index: STANDING + j, genre: genreOf(c, e.defId) });
      });
      continue;
    }
    seatPointsOf(s, c, e).forEach((_p, index) => {
      if (taken.has(`${e.uid}:${index}`)) return;
      // une place n'est utilisable que si l'on peut s'y rendre (pas celle qui est collée au mur)
      if (k.seats.get(e.uid)?.[index] === false) return;
      out.push({ uid: e.uid, index, genre: genreOf(c, e.defId) });
    });
  }
  return out;
}

/** Choisit une place selon les goûts du client (null : rien ne lui convient). */
function chooseSeat(s: GameState, npc: NpcDef, free: { uid: number; index: number; genre: string }[]): { uid: number; index: number } | null {
  // Sans jeu préféré, il joue partout. Avec « jeuxExclusifs », il ne s'assoit qu'à ses jeux préférés.
  const liked = npc.jeuxPreferes.length ? free.filter((f) => npc.jeuxPreferes.includes(f.genre)) : free;
  const seat = pick(s, liked.length || npc.jeuxExclusifs ? liked : free);
  return seat ? { uid: seat.uid, index: seat.index } : null;
}

/**
 * Un client arrive : au hasard parmi ceux du lieu, ou `forced` pour une visite (« * » = au hasard, mais il entre même si c'est plein).
 * Renvoie le client, ou null si personne n'est entré.
 */
export function spawnClient(s: GameState, c: Content, ev: SimEvent[], forced?: string): Client | null {
  const v = venueOf(s, c);
  const m = modsOf(s, c);
  const stars = quality(s, c).stars;
  // Un client qui ne joue qu'à certains jeux ne vient pas si le casino n'en a aucun.
  const games = new Set(s.equipment.map((e) => genreOf(c, e.defId)));
  const dark = darkEnough(s, c);
  const eligible = Object.values(c.npcs).filter(
    (n) =>
      !n.cinematique &&
      n.lieux.includes(v.numero) &&
      n.qualiteMin <= stars &&
      (!n.jeuxExclusifs || n.jeuxPreferes.some((g) => games.has(g))) &&
      (n.comportement !== 'nocturne' || dark) &&
      // pendant le tutoriel, le tricheur n'entre que quand le Parrain l'annonce
      (n.comportement !== 'tricheur' || (!m.sansTricheur && !s.tuto)),
  );
  const npc =
    (forced && forced !== '*' ? c.npcs[forced] : undefined) ?? pickWeighted(s, eligible, (n) => n.poids * (n.rarete === 'commun' ? 1 : m.rares));
  if (!npc) return null;
  // Une place assise, sinon (carte « Tout le monde debout ») une place debout près d'une table.
  const seat = chooseSeat(s, npc, freeSeats(s, c)) ?? (m.debout > 0 ? chooseSeat(s, npc, freeSeats(s, c, true)) : null);
  // Tout est pris et assez de monde se balade déjà : personne n'entre.
  if (!seat && !forced && flaneurs(s) >= maxFlaneurs(s, c)) return null; // (une visite en car entre quand même)
  const door = center(doorCell(v));
  const cl: Client = {
    id: s.nextUid++,
    npcId: npc.id,
    x: door.x,
    y: door.y,
    path: [],
    phase: 'vers-place',
    seat: null,
    budget: npc.budget * v.multiplicateur,
    patience: npc.patience,
    timer: 0,
    facing: 1,
    earning: false,
    sit: 0,
    triche: false,
    expulsion: 0,
  };
  if (npc.comportement === 'tricheur' && comportementActif(c, 'tricheur')) {
    cl.triche = true;
    cl.patience *= c.regles.tricheur.patienceMult;
  } else if (!s.tuto && npc.grosseMise > 0 && random(s) < npc.grosseMise) {
    // (pendant le tutoriel, le seul gros gain est celui que montre le Parrain)
    // cette fois, il va miser énormément (et perdre)
    const [a, b] = c.regles.grosseMise.apres;
    cl.miseDans = randRange(s, a, b);
  }
  s.clients.push(cl);
  if (!s.seen[npc.id]) ev.push({ type: 'nouveau-client', npcId: npc.id });
  s.seen[npc.id] = (s.seen[npc.id] ?? 0) + 1;
  ev.push({ type: 'client-arrive', clientId: cl.id });

  if (seat) {
    cl.seat = seat;
    repathClient(s, c, cl);
    if (cl.phase === 'vers-place') {
      if (npc.comportement === 'amene-ami' && bringFriend(s, c, c.comportements['amene-ami']?.chance ?? 0)) {
        const line = pick(s, c.comportements['amene-ami']?.textes ?? []);
        if (line) ev.push({ type: 'say', clientId: cl.id, text: line, mood: 'normal' });
      } else if (random(s) < 0.35) {
        const line = pick(s, npc.repliques.arrivee);
        if (line) ev.push({ type: 'say', clientId: cl.id, text: line, mood: 'normal' });
      }
      drinkOnTheWay(s, c, cl);
      return cl;
    }
  }
  // Aucune place pour l'instant : il se balade près des jeux en attendant qu'une place se libère.
  cl.seat = null;
  cl.phase = 'flane';
  cl.path = [entranceCell(v)];
  cl.timer = 0;
  return cl;
}

/** Clients qui mettent l'ambiance (comportement « ambiance »), assis à jouer : recalculés à chaque pas. */
let ambiance: { x: number; y: number; rayon: number; patience: number }[] = [];

function updateAmbiance(s: GameState, c: Content): void {
  ambiance = [];
  const def = c.comportements['ambiance'];
  if (!def?.actif) return;
  for (const q of s.clients)
    if (q.phase === 'joue' && c.npcs[q.npcId]?.comportement === 'ambiance') ambiance.push({ x: q.x, y: q.y, rayon: def.rayon ?? 3, patience: def.patience ?? 0.3 });
}

/** Patience perdue moins vite près d'un client qui met l'ambiance (1 = sans effet). */
function ambianceAt(cl: Client): number {
  let k = 1;
  for (const a of ambiance) if (dist(a, cl) <= a.rayon && (a.x !== cl.x || a.y !== cl.y)) k = Math.max(k, 1 + a.patience);
  return k;
}

/** Arrivées en plus grâce aux clients qui attirent la foule (comportement « attire-foule »), au plus le double. */
export function foule(s: GameState, c: Content): number {
  const def = c.comportements['attire-foule'];
  if (!def?.actif) return 1;
  let k = 0;
  for (const q of s.clients) if (q.phase !== 'depart' && c.npcs[q.npcId]?.comportement === 'attire-foule') k += def.arrivees ?? 0.2;
  return 1 + Math.min(1, k);
}

/** Clients qui se baladent en attendant une place. */
export function flaneurs(s: GameState): number {
  let n = 0;
  for (const q of s.clients) if (q.phase === 'flane' || q.pause?.retour === 'flane' || (q.phase === 'scene' && !q.seat)) n++;
  return n;
}

/** Nombre de clients qui peuvent se balader (salle pleine) : selon la surface possédée. */
export function maxFlaneurs(s: GameState, c: Content): number {
  const area = venueOf(s, c)
    .zones.filter((z) => zoneOwned(s, z))
    .reduce((a, z) => a + z.largeur * z.hauteur, 0);
  return Math.floor(area / Math.max(1, c.regles.flaneurs.m2ParFlaneur));
}

/** Un petit tour près d'un jeu qu'il aime (à 2 cases au plus). */
function strollPath(s: GameState, c: Content, cl: Client, npc: NpcDef): Cell[] {
  const games = s.equipment.filter((e) => c.equipment[e.defId]?.categorie !== 'deco');
  const liked = games.filter((e) => npc.jeuxPreferes.includes(genreOf(c, e.defId)));
  const e = pick(s, liked.length ? liked : games);
  const l = layoutOf(s, c);
  const reach = cached(s, c).reach;
  const o = e ? equipmentCenter(c, e) : { x: cl.x, y: cl.y };
  const R = 2 * SUB;
  const [ox, oy] = cellAt(o.x, o.y);
  const cells: Cell[] = [];
  for (let y = oy - R; y <= oy + R; y++) for (let x = ox - R; x <= ox + R; x++) if (inReach(l, reach, x, y)) cells.push([x, y]);
  const target = pick(s, cells);
  return (target && pathFor(s, c, cl, [target])) ?? [];
}

/** Client qui se balade : il prend la première place qui lui plaît, ou repart quand il n'a plus de patience. */
function updateStroller(s: GameState, c: Content, cl: Client, npc: NpcDef, dt: number, ev: SimEvent[]): void {
  const m = modsOf(s, c);
  cl.patience -= dt / patienceDeTous(s, c);
  // deux fois par seconde : une place s'est-elle libérée ?
  if (Math.floor(s.time * 2) !== Math.floor((s.time - dt) * 2)) {
    const seat = chooseSeat(s, npc, freeSeats(s, c)) ?? (m.debout > 0 ? chooseSeat(s, npc, freeSeats(s, c, true)) : null);
    if (seat) {
      cl.seat = seat;
      cl.phase = 'vers-place';
      cl.path = [];
      repathClient(s, c, cl);
      if (cl.phase === 'vers-place') return;
      cl.seat = null;
      cl.phase = 'flane';
      cl.path = [];
    }
  }
  if (cl.patience <= 0) {
    s.stats.clientsComplained++;
    const line = pick(s, c.texts.aucunePlace);
    if (line && random(s) < 0.6) ev.push({ type: 'say', clientId: cl.id, text: line, mood: 'colere', prio: 2 });
    leave(s, c, cl);
    return;
  }
  if (cl.path.length) {
    walk(cl, WALK * npc.vitesse * m.vitesseClients * 0.6, dt);
    return;
  }
  cl.timer -= dt;
  if (cl.timer > 0) return;
  cl.timer = randRange(s, 1.5, 4);
  if (startPause(s, c, cl, 'flane')) return;
  cl.path = strollPath(s, c, cl, npc);
}

// ---------- Pauses (tables et chaises, coin fumeur) ----------

/** Où s'installe ce client pendant sa pause (en cases du décor), avec l'objet. */
export function pauseSpot(s: GameState, c: Content, cl: Client): { e: PlacedEquipment; def: EquipmentDef; point: Pt; x: number; y: number } | null {
  const k = cl.pause;
  const e = k && s.equipment.find((q) => q.uid === k.uid);
  const def = e && c.equipment[e.defId];
  const point = k && def && e ? seatPoints(def, e.x, e.y, e.rot)[k.index] : undefined;
  return e && def && point ? { e, def, point, ...ptToTile(point) } : null;
}

function pauseApproaches(s: GameState, c: Content, cl: Client): Cell[] {
  const p = pauseSpot(s, c, cl);
  return p ? approachesOf(c, p.e, p.point) : [];
}

/**
 * Le client a peut-être envie d'une pause : il choisit une chaise libre (ou une place au coin fumeur),
 * puis la chance de l'objet décide. Renvoie false s'il n'y va pas.
 */
export function startPause(s: GameState, c: Content, cl: Client, retour: 'depart' | 'flane'): boolean {
  if (cl.triche || cl.ruine) return false;
  const spots: { uid: number; index: number; def: EquipmentDef }[] = [];
  const taken = new Set(s.clients.filter((q) => q.pause).map((q) => `${q.pause!.uid}:${q.pause!.index}`));
  for (const e of s.equipment) {
    const def = c.equipment[e.defId];
    if (!def?.pause) continue;
    def.places.forEach((_, index) => {
      if (!taken.has(`${e.uid}:${index}`)) spots.push({ uid: e.uid, index, def });
    });
  }
  const spot = spots.length ? pick(s, spots) : undefined;
  const pause = spot?.def.pause;
  if (!spot || !pause || random(s) >= pause.chance) return false;
  const before = cl.pause;
  cl.pause = { uid: spot.uid, index: spot.index, reste: randRange(s, pause.duree[0], pause.duree[1]), retour };
  const path = pathFor(s, c, cl, pauseApproaches(s, c, cl));
  if (!path) {
    if (before) cl.pause = before;
    else delete cl.pause;
    return false;
  }
  cl.phase = 'vers-pause';
  cl.path = path;
  cl.seat = null;
  cl.sit = 0;
  cl.earning = false;
  return true;
}

/** Fin de la pause : il rentre chez lui, ou recommence à guetter une place. */
function endPause(s: GameState, c: Content, cl: Client): void {
  const retour = cl.pause?.retour ?? 'depart';
  delete cl.pause;
  cl.sit = 0;
  cl.path = [];
  cl.phase = retour;
  cl.timer = 1;
  if (retour === 'depart') repathClient(s, c, cl);
}

function updatePause(s: GameState, c: Content, cl: Client, npc: NpcDef | undefined, dt: number): void {
  const k = cl.pause;
  const spot = pauseSpot(s, c, cl);
  if (!k || !spot) {
    endPause(s, c, cl);
    return;
  }
  // en attendant une place, la patience s'use quand même (deux fois moins vite)
  if (k.retour === 'flane') {
    cl.patience -= dt / 2 / patienceDeTous(s, c);
    if (cl.patience <= 0) {
      k.retour = 'depart';
      k.reste = 0;
    }
  }
  if (cl.phase === 'vers-pause') {
    if (walk(cl, WALK * (npc?.vitesse ?? 1) * modsOf(s, c).vitesseClients, dt)) {
      cl.phase = 'pause';
      cl.sit = 0;
      k.sortie = cellAt(cl.x, cl.y);
    }
    return;
  }
  if (k.reste > 0) {
    if (cl.sit < 1) {
      const remaining = (1 - cl.sit) * SIT_TIME;
      cl.sit = Math.min(1, cl.sit + dt / SIT_TIME);
      slideTo(cl, spot, remaining, dt);
    } else k.reste -= dt;
    faceTable(c, cl, spot.e);
    return;
  }
  // il se relève et revient sur la case d'où il s'était installé
  const remaining = cl.sit * SIT_TIME;
  cl.sit = Math.max(0, cl.sit - dt / SIT_TIME);
  if (k.sortie) slideTo(cl, center(k.sortie), remaining, dt);
  if (cl.sit <= 0) endPause(s, c, cl);
}

export function comportementActif(c: Content, id: string): boolean {
  return c.comportements[id]?.actif === true;
}

/** Salle assez sombre pour les clients nocturnes (peu de lumière dans la décoration) ? */
export function darkEnough(s: GameState, c: Content): boolean {
  const def = c.comportements['nocturne'];
  if (!def?.actif) return true;
  return decoTotals(c, s.equipment).lumiere <= (def.lumiereMax ?? 1);
}

/** Plombier : répare en passant une machine en panne toute proche, une fois par visite. */
function plumberPass(s: GameState, c: Content, cl: Client, ev: SimEvent[]): void {
  if (cl.aRepare) return;
  const def = c.comportements['plombier'];
  if (!def?.actif) return;
  const broken = s.equipment.find((e) => e.panne && distanceTo(c, e, cl.x, cl.y) <= (def.rayon ?? 2));
  if (!broken) return;
  cl.aRepare = true;
  repair(s, broken, 'client', ev);
  const line = pick(s, def.textes ?? []);
  if (line) ev.push({ type: 'say', clientId: cl.id, text: line, mood: 'normal' });
}

/** Intimide : un tricheur assis à moins de « rayon » cases prend peur et s'enfuit tout seul (sans rien voler de plus). */
function intimidate(s: GameState, c: Content, cl: Client, ev: SimEvent[]): void {
  const def = c.comportements['intimide'];
  if (!def?.actif) return;
  const r = def.rayon ?? 3;
  for (const q of s.clients) {
    if (!q.triche || q.phase === 'depart' || q.phase === 'leve' || q.phase === 'traine') continue;
    if (Math.hypot(q.x - cl.x, q.y - cl.y) > r) continue;
    q.triche = false;
    q.expulsion = 0;
    s.stats.expulsions++;
    const line = pick(s, def.textes ?? []);
    if (line) ev.push({ type: 'say', clientId: q.id, text: line, mood: 'colere', prio: 1 });
    leave(s, c, q);
  }
}

/** Livreur : offre un verre aux joueurs à moins de « rayon » cases de lui, qui restent un peu plus longtemps. */
function deliver(s: GameState, c: Content, cl: Client, ev: SimEvent[]): void {
  const def = c.comportements['livreur'];
  if (!def?.actif) return;
  const r = def.rayon ?? 2.5;
  for (const q of s.clients) {
    if (q === cl || q.phase !== 'joue' || q.triche || q.offert || q.verre || !boitUnVerre(c, q) || Math.hypot(q.x - cl.x, q.y - cl.y) > r) continue;
    q.offert = true;
    q.patience += (c.npcs[q.npcId]?.patience ?? 0) * (def.patience ?? 0.15);
    q.verre = { type: 'bubble', reste: c.regles.boisson.verre };
    s.stats.boissons++;
    ev.push({ type: 'servi', clientId: q.id, by: 'client' });
    const line = pick(s, def.textes ?? []);
    if (line && random(s) < 0.5) ev.push({ type: 'say', clientId: cl.id, text: line, mood: 'normal' });
  }
}

/** Délai (secondes) avant l'arrivée d'un client amené par un autre. */
export const FRIEND_DELAY = 1.2;

/**
 * Effet réutilisable « amène quelqu'un » : avec cette probabilité, le prochain client arrive presque tout de suite.
 * (Sert à l'Influenceuse ; servira aussi à la carte « Bouche-à-oreille ».)
 */
export function bringFriend(s: GameState, c: Content, chance: number): boolean {
  if (chance <= 0 || random(s) >= chance) return false;
  void c;
  s.spawnTimer = Math.min(s.spawnTimer, FRIEND_DELAY);
  return true;
}

/** Avance vers le prochain point du chemin. Renvoie true si le chemin est terminé. */
function walk(p: { x: number; y: number; path: Cell[]; facing: 1 | -1 }, speed: number, dt: number): boolean {
  let budget = speed * dt;
  while (budget > 0 && p.path.length) {
    const t = center(p.path[0]!);
    const dx = t.x - p.x;
    const dy = t.y - p.y;
    const d = Math.hypot(dx, dy);
    if (Math.abs(dx) > 0.03) p.facing = dx > 0 ? 1 : -1;
    if (d <= budget) {
      p.x = t.x;
      p.y = t.y;
      p.path.shift();
      budget -= d;
    } else {
      p.x += (dx / d) * budget;
      p.y += (dy / d) * budget;
      budget = 0;
    }
  }
  return p.path.length === 0;
}

let incomeThisTick = 0;
let staffCollectedThisTick = 0;

function faceTable(c: Content, p: { x: number; facing: 1 | -1 }, e: PlacedEquipment): void {
  const def = c.equipment[e.defId];
  if (!def) return;
  const cx = (e.x + rotatedSize(def, e.rot)[0] / 2) / SUB;
  if (Math.abs(cx - p.x) > 0.15) p.facing = cx > p.x ? 1 : -1;
}

function updateClient(s: GameState, c: Content, cl: Client, dt: number, ev: SimEvent[], removed: Set<number>): void {
  const npc = c.npcs[cl.npcId];
  const speed = WALK * (npc?.vitesse ?? 1) * modsOf(s, c).vitesseClients;
  const standing = !!cl.seat && cl.seat.index >= STANDING;
  if (npc?.comportement === 'plombier') plumberPass(s, c, cl, ev);
  if (npc?.comportement === 'intimide' && cl.phase === 'joue') intimidate(s, c, cl, ev);
  if (npc?.comportement === 'livreur' && cl.phase !== 'depart') deliver(s, c, cl, ev);
  // Le verre se vide (un client servi à table le garde).
  if (cl.verre && !cl.servi && cl.phase !== 'boit') {
    cl.verre.reste -= dt;
    if (cl.verre.reste <= 0) delete cl.verre;
  }
  if (cl.phase === 'boit') {
    updateDrinker(s, c, cl, dt, ev);
    return;
  }
  if (cl.phase === 'flane') {
    if (npc) updateStroller(s, c, cl, npc, dt, ev);
    else leave(s, c, cl);
    return;
  }
  if (cl.phase === 'vers-pause' || cl.phase === 'pause') {
    updatePause(s, c, cl, npc, dt);
    return;
  }
  if (cl.phase === 'court') {
    if (npc) updateRunner(s, c, cl, npc, dt, ev);
    return;
  }
  if (cl.phase === 'curieux') {
    updateOnlooker(s, c, cl, dt, ev);
    return;
  }
  if (cl.phase === 'scene') {
    updateSceneClient(s, c, cl, dt);
    return;
  }
  if (cl.phase === 'ko') {
    // évanoui ; puis il attend par terre qu'on vienne le ramasser (videur ou patron) ; à la longue, il se relève seul
    cl.timer -= dt;
    if (cl.timer <= -c.regles.grosseMise.attenteSol) {
      cl.phase = 'depart';
      cl.timer = 0;
      repathClient(s, c, cl);
    }
    return;
  }
  if (cl.ruine && (cl.phase === 'traine' || cl.phase === 'depart')) {
    // ruiné, il traîne les pieds (raccompagné ou seul) en répétant sa phrase de sortie
    cl.timer -= dt;
    if (cl.timer <= 0 && npc) {
      cl.timer = 3.5;
      const line = pick(s, npc.repliques.sortie.length ? npc.repliques.sortie : npc.repliques.grossePerte);
      if (line) ev.push({ type: 'say', clientId: cl.id, text: line, mood: 'normal' });
    }
    if (walk(cl, WALK * (npc?.vitesse ?? 1) * modsOf(s, c).vitesseClients * c.regles.grosseMise.vitesseSortie, dt)) {
      removed.add(cl.id);
      ev.push({ type: 'client-part', clientId: cl.id });
    }
    return;
  }
  if (cl.phase === 'traine') {
    if (walk(cl, WALK * 0.9, dt)) {
      removed.add(cl.id);
      ev.push({ type: 'client-part', clientId: cl.id });
    }
    return;
  }
  if (cl.phase === 'depart' || cl.phase === 'rale') {
    if (walk(cl, speed * 1.1, dt)) {
      removed.add(cl.id);
      ev.push({ type: 'client-part', clientId: cl.id });
    }
    return;
  }
  if (cl.phase === 'leve') {
    // se lève et revient sur la case libre à côté de la table
    const out = cl.path[0];
    const remaining = cl.sit * SIT_TIME;
    cl.sit = Math.max(0, cl.sit - dt / SIT_TIME);
    if (out) slideTo(cl, center(out), remaining, dt);
    if (cl.sit <= 0) {
      cl.path = [];
      cl.seat = null;
      // content : un petit verre ou une cigarette avant de rentrer ?
      const envie = cl.envie;
      delete cl.envie;
      if (envie && startPause(s, c, cl, 'depart')) return;
      cl.phase = 'depart';
      repathClient(s, c, cl);
    }
    return;
  }
  const e = cl.seat && s.equipment.find((q) => q.uid === cl.seat!.uid);
  // Assis, la patience dépend aussi de ce qu'il y a autour (bar, toilettes…).
  const calm = (e && cl.phase !== 'vers-place' ? layoutBonus(s, c, e.uid).patience : 1) * patienceDeTous(s, c) * (ambiance.length ? ambianceAt(cl) : 1);
  cl.patience -= dt / calm;
  if (cl.phase === 'vers-place') {
    if (walk(cl, speed, dt)) {
      // debout : il joue tout de suite, sans s'asseoir
      cl.phase = standing ? 'joue' : 'installe';
      if (standing) delete cl.revient;
      cl.sit = 0;
    } else if (cl.patience <= 0) leave(s, c, cl);
    return;
  }
  if (!e || !npc || !cl.seat) {
    leave(s, c, cl);
    return;
  }
  if (cl.phase === 'installe') {
    // petite animation : il se glisse sur le tabouret, au bord de la table
    const spot = seatSpot(c, e, cl.seat.index, s);
    const remaining = (1 - cl.sit) * SIT_TIME;
    cl.sit = Math.min(1, cl.sit + dt / SIT_TIME);
    if (spot) slideTo(cl, spot, remaining, dt);
    faceTable(c, cl, e);
    if (cl.sit >= 1) {
      cl.phase = 'joue';
      delete cl.revient;
    }
    return;
  }
  // phase « joue » : assis à la table
  faceTable(c, cl, e);
  if (cl.regarde) {
    // il se retourne vers le gagnant du jackpot
    cl.facing = cl.regarde.x < cl.x ? -1 : 1;
    cl.regarde.reste -= dt;
    if (cl.regarde.reste <= 0) delete cl.regarde;
  }
  if (cl.fete) {
    // jackpot : il ramasse ses pièces puis court partout ; grosse mise : il hurle puis s'évanouit.
    cl.earning = false;
    cl.fete.reste -= dt;
    if (cl.fete.reste <= 0) {
      const type = cl.fete.type;
      delete cl.fete;
      s.stats.clientsServed++;
      if (type === 'jackpot') startRun(s, c, cl);
      else faint(s, c, cl);
    }
    return;
  }
  // Envie d'un verre : il va se servir en gardant sa place (là où il n'y a pas de serveurs).
  if (!cl.triche && !cl.verre && boitUnVerre(c, cl) && thirst(s, c, cl, dt, ev)) return;
  // Un tricheur occupe la place sans rien dépenser… et vole le casino.
  if (cl.triche) steal(s, c, cl, e, dt, ev);
  const rate = cl.triche ? 0 : seatRate(s, c, e, cl.npcId, standing);
  const cap = pileCap(s, c, e);
  const room = cap - e.pile;
  if (rate > 0 && room > 1e-9) {
    const take = Math.max(1e-6, takeMult(s, c, e));
    const amount = Math.min(rate * dt, cl.budget * take, room);
    e.pile += amount;
    cl.budget -= amount / take;
    s.stats.totalEarned += amount;
    incomeThisTick += amount;
    cl.earning = true;
    wearOut(s, c, e, dt, ev);
    if (cl.miseDans !== undefined) {
      cl.miseDans -= dt;
      if (cl.miseDans <= 0) {
        // un jackpot ou une autre grosse mise est en cours : il attend un peu
        if (spectacleEnCours(s)) cl.miseDans = 2;
        else {
          bigBet(s, c, cl, e, npc, ev);
          return;
        }
      }
    }
    const jp = c.equipment[e.defId]?.jackpot;
    if (jp && random(s) < (dt * jp.chance) / 60 && jackpotPossible(s, c)) {
      jackpot(s, c, cl, e, npc, ev);
      return;
    }
    if (e.pile >= cap - 1e-9) {
      e.pile = cap;
      ev.push({ type: 'pile-full', uid: e.uid });
      if (random(s) < 0.5) {
        const line = pick(s, c.texts.pilePleine);
        if (line) ev.push({ type: 'say', clientId: cl.id, text: line, mood: 'colere' });
      }
    }
  } else {
    cl.earning = false;
    // Personne pour distribuer ou machine en panne : il attend et le fait savoir.
    if (rate === 0 && !cl.triche && random(s) < dt / 20) {
      const line = pick(s, e.panne ? c.texts.panne : c.texts.pasDeCroupier);
      if (line) ev.push({ type: 'say', clientId: cl.id, text: line, mood: 'colere', prio: 2 });
    }
  }

  if (cl.budget <= 1e-6) {
    s.stats.clientsServed++;
    // Client content : il fait parfois venir quelqu'un (carte « Bouche-à-oreille »), laisse un pourboire, fait monter la fête…
    bringFriend(s, c, modsOf(s, c).boucheAOreille);
    onClientContent(s, c, cl, npc, ev);
    if (random(s) < 0.45) {
      const line = pick(s, npc.repliques.depart);
      if (line) ev.push({ type: 'say', clientId: cl.id, text: line, mood: 'normal' });
    }
    cl.envie = true;
    leave(s, c, cl);
    return;
  }
  if (cl.patience <= 0) {
    const line = pick(s, npc.repliques.attente);
    if (line && random(s) < 0.5) ev.push({ type: 'say', clientId: cl.id, text: line, mood: 'normal' });
    leave(s, c, cl);
    return;
  }
  if (cl.earning && random(s) < dt / 50) {
    const line = pick(s, npc.repliques.attente);
    if (line) ev.push({ type: 'say', clientId: cl.id, text: line, mood: 'normal' });
  }
}

// ---------- Pannes, tricheurs ----------

/** Secondes de jeu avant la panne de cette machine (un peu différent d'une machine à l'autre, sans hasard). */
export function breakAfter(c: Content, e: PlacedEquipment): number {
  const base = c.equipment[e.defId]?.panneApres;
  if (!base) return Infinity;
  const k = (e.uid * 0.6180339887) % 1;
  return base * (0.8 + 0.4 * k);
}

/** La machine s'use quand elle tourne ; au bout d'un moment, elle tombe en panne. */
function wearOut(s: GameState, c: Content, e: PlacedEquipment, dt: number, ev: SimEvent[]): void {
  const limit = breakAfter(c, e);
  // pendant le tutoriel, la seule panne est celle que montre le Parrain
  if (!Number.isFinite(limit) || modsOf(s, c).sansPanne || s.tuto) return;
  e.usure += dt;
  if (e.usure >= limit && !e.panne) {
    e.panne = true;
    e.reparation = 0;
    ev.push({ type: 'panne', uid: e.uid });
  }
}

export function repair(s: GameState, e: PlacedEquipment, by: 'patron' | 'client' | number, ev: SimEvent[]): void {
  if (!e.panne) return;
  e.panne = false;
  e.usure = 0;
  e.reparation = 0;
  s.stats.reparations++;
  ev.push({ type: 'repare', uid: e.uid, by });
}

/** Certains clients ne boivent jamais (« boit: false » dans leur npc.json). */
function boitUnVerre(c: Content, cl: Client): boolean {
  return c.npcs[cl.npcId]?.boit !== false;
}

// ---------- Boissons : le client se sert lui-même (lieux 1 à 3) ----------

/** Coins boisson en libre-service (sans serveurs). */
function selfService(s: GameState, c: Content): PlacedEquipment[] {
  return s.equipment.filter((e) => {
    const b = c.equipment[e.defId]?.boisson;
    return !!b && !b.serveurs;
  });
}

/** Le temps passe à sa place : au bout d'un moment il se lève pour aller se servir. Renvoie true s'il y va. */
function thirst(s: GameState, c: Content, cl: Client, dt: number, ev: SimEvent[]): boolean {
  const spots = selfService(s, c);
  if (!spots.length) return false;
  const r = c.regles.boisson;
  // la première fois, puis de plus en plus tard une fois qu'il a déjà bu
  cl.envieBoire ??= randRange(s, r.apres[0], r.apres[1]);
  cl.envieBoire -= dt;
  if (cl.envieBoire > 0) return false;
  cl.envieBoire = randRange(s, r.encore[0], r.encore[1]);
  return goDrink(s, c, cl, pick(s, spots)!, ev);
}

/** La case d'où il va se servir : chacun la sienne devant les bouteilles ; s'il y a foule, on se serre. */
function drinkTarget(s: GameState, c: Content, e: PlacedEquipment): Cell | undefined {
  const def = c.equipment[e.defId];
  if (!def?.boisson) return undefined;
  const l = layoutOf(s, c);
  const reach = cached(s, c).reach;
  const cells = drinkCells(def, e.x, e.y, e.rot).filter(([x, y]) => inReach(l, reach, x, y));
  const taken = new Set(s.clients.filter((q) => q.boit).map((q) => `${q.boit!.vers[0]},${q.boit!.vers[1]}`));
  const free = cells.filter(([x, y]) => !taken.has(`${x},${y}`));
  return pick(s, free.length ? free : cells);
}

/** Il quitte sa place (qui reste la sienne) pour aller au coin boisson. */
export function goDrink(s: GameState, c: Content, cl: Client, e: PlacedEquipment, ev: SimEvent[]): boolean {
  const out = seatExit(s, c, cl);
  const target = out && drinkTarget(s, c, e);
  if (!out || !target) return false;
  const o = center(out);
  cl.phase = 'boit';
  cl.earning = false;
  cl.boit = { uid: e.uid, etape: 'sort', x: o.x, y: o.y, reste: 0.25, vers: target };
  cl.path = [];
  if (random(s) < 0.35) {
    const line = pick(s, c.texts.vaBoire);
    if (line) ev.push({ type: 'say', clientId: cl.id, text: line, mood: 'normal' });
  }
  return true;
}

/** En arrivant, sa place retenue, il passe souvent se servir avant de s'asseoir. */
function drinkOnTheWay(s: GameState, c: Content, cl: Client): void {
  if (cl.triche || !boitUnVerre(c, cl) || random(s) >= c.regles.boisson.arrivee) return;
  const e = pick(s, selfService(s, c));
  const target = e && drinkTarget(s, c, e);
  const path = target && pathFor(s, c, cl, [target]);
  if (!e || !target || !path) return;
  cl.phase = 'boit';
  cl.boit = { uid: e.uid, etape: 'va', x: cl.x, y: cl.y, reste: 0, vers: target };
  cl.path = path;
}

/** Retour à sa place, verre en main (ou pas, si le coin boisson a bougé). */
function backToSeat(s: GameState, c: Content, cl: Client): void {
  delete cl.boit;
  cl.revient = true;
  cl.sit = 0;
  cl.phase = 'vers-place';
  cl.path = [];
  repathClient(s, c, cl);
}

/** Il descend de son tabouret, marche jusqu'aux bouteilles, se sert, revient. Sa patience ne s'use pas pendant ce temps. */
function updateDrinker(s: GameState, c: Content, cl: Client, dt: number, ev: SimEvent[]): void {
  const k = cl.boit;
  const e = k && s.equipment.find((q) => q.uid === k.uid);
  const def = e && c.equipment[e.defId];
  if (!cl.seat) {
    delete cl.boit;
    leave(s, c, cl);
    return;
  }
  if (!k || !e || !def?.boisson) {
    backToSeat(s, c, cl);
    return;
  }
  if (k.etape === 'sort') {
    slideTo(cl, k, k.reste, dt);
    cl.sit = Math.max(0, cl.sit - dt / 0.25);
    k.reste -= dt;
    if (k.reste > 0) return;
    cl.sit = 0;
    const path = pathFor(s, c, cl, [k.vers]);
    if (!path) {
      backToSeat(s, c, cl);
      return;
    }
    cl.path = path;
    k.etape = 'va';
    return;
  }
  if (k.etape === 'va') {
    if (walk(cl, WALK * (c.npcs[cl.npcId]?.vitesse ?? 1) * modsOf(s, c).vitesseClients, dt)) {
      k.etape = 'sert';
      k.reste = c.regles.boisson.servir;
      faceTable(c, cl, e);
    }
    return;
  }
  k.reste -= dt;
  if (k.reste > 0) return;
  cl.verre = { type: pick(s, def.boisson.verres) ?? 'whisky', reste: c.regles.boisson.verre };
  cl.patience += (c.npcs[cl.npcId]?.patience ?? 0) * modsOf(s, c).verrePatience; // carte « Verre de bienvenue »
  s.stats.boissons++;
  ev.push({ type: 'servi', clientId: cl.id, by: 'client' });
  backToSeat(s, c, cl);
}

/** Le tricheur est raccompagné dehors : sa place se libère. */
export function expel(s: GameState, c: Content, cl: Client, by: 'patron' | number, ev: SimEvent[]): void {
  if (!cl.triche || cl.phase === 'depart' || cl.phase === 'leve') return;
  cl.triche = false;
  cl.expulsion = 0;
  s.stats.expulsions++;
  ev.push({ type: 'expulse', clientId: cl.id, by });
  // Carte « Tricheur repenti » : il paie une amende.
  const fine = modsOf(s, c).expulsion * s.stats.incomeRate;
  if (fine > 0) {
    s.money += fine;
    ev.push({ type: 'bonus', amount: fine, texte: 'Amende du tricheur' });
  }
  const line = pick(s, c.comportements['tricheur']?.textes?.length ? c.comportements['tricheur'].textes : c.texts.expulse);
  if (line) ev.push({ type: 'say', clientId: cl.id, text: line, mood: 'colere', prio: 1 });
  dragOut(s, c, cl, by);
}

/** Le tricheur est attrapé et traîné jusqu'à la porte par celui qui l'a expulsé. */
function dragOut(s: GameState, c: Content, cl: Client, by: 'patron' | number): void {
  const v = venueOf(s, c);
  if (cl.seat) {
    // il est tiré de sa place vers la case libre à côté
    const l = layoutOf(s, c);
    const reach = reachableFrom(l, l.entrance);
    const out = seatApproaches(s, c, cl.seat).find(([x, y]) => inReach(l, reach, x, y));
    if (out) {
      const p = center(out);
      cl.x = p.x;
      cl.y = p.y;
    }
  }
  cl.sit = 0;
  cl.seat = null;
  cl.earning = false;
  cl.phase = 'traine';
  const p = pathFor(s, c, cl, [entranceCell(v)]);
  cl.path = [...(p ?? []), doorCell(v)];
  if (by === 'patron') s.patronEscorte = cl.id;
  else {
    const m = s.staff.find((q) => q.uid === by);
    if (m) {
      m.escorte = cl.id;
      m.targetUid = null;
      m.path = [];
      m.sit = 0;
    }
  }
}

/** Celui qui traîne le tricheur le tient par le col, juste derrière lui. */
function followEscort(s: GameState, c: Content): void {
  const behind = (cl: Client) => {
    const next = cl.path[0];
    const t = next ? center(next) : { x: cl.x, y: cl.y + 1 };
    const dx = t.x - cl.x;
    const dy = t.y - cl.y;
    const d = Math.hypot(dx, dy) || 1;
    // un peu en arrière et sur le côté : on voit qu'il le tient par le col
    const side = Math.abs(dy) > Math.abs(dx) ? 0.5 : 0.25;
    return { x: cl.x - (dx / d) * 0.3 - (dy / d) * side, y: cl.y - (dy / d) * 0.3 + (dx / d) * side * 0.5, facing: (dx < 0 ? -1 : 1) as 1 | -1 };
  };
  for (const m of s.staff) {
    if (m.escorte == null) continue;
    const cl = s.clients.find((q) => q.id === m.escorte && q.phase === 'traine');
    if (!cl) {
      m.escorte = null;
      unstick(layoutOf(s, c), m);
      continue;
    }
    const p = behind(cl);
    m.x = p.x;
    m.y = p.y;
    m.facing = p.facing;
  }
  if (s.patronEscorte != null) {
    const cl = s.clients.find((q) => q.id === s.patronEscorte && q.phase === 'traine');
    if (!cl) {
      s.patronEscorte = null;
      s.player = center(entranceCell(venueOf(s, c)));
    } else {
      const p = behind(cl);
      s.player = { x: p.x, y: p.y };
    }
  }
}

/** Le tricheur assis vole un peu d'argent chaque seconde (jamais sous 0). */
function steal(s: GameState, c: Content, cl: Client, e: PlacedEquipment, dt: number, ev: SimEvent[]): void {
  const def = c.equipment[e.defId];
  const perSecond = (def?.revenuParPlace ?? 0) * venueOf(s, c).multiplicateur * c.regles.tricheur.vol;
  const taken = Math.min(perSecond * dt, s.money);
  if (taken <= 0) return;
  s.money -= taken;
  s.stats.vole += taken;
  cl.vol = (cl.vol ?? 0) + taken;
  cl.volTotal = (cl.volTotal ?? 0) + taken;
  // affiché chaque seconde : « −2 $ » rouge qui s'envole de lui (le total reste au-dessus de sa tête)
  if (cl.vol >= perSecond * 0.99) {
    ev.push({ type: 'vol', clientId: cl.id, amount: cl.vol });
    cl.vol = 0;
  }
}

// ---------- Jackpots et grosses mises (jamais pendant l'absence : la simulation ne tourne pas) ----------

function jackpotPossible(s: GameState, c: Content): boolean {
  // pendant le tutoriel, le seul jackpot est celui que montre le Parrain
  if (s.tuto) return false;
  if (s.stats.totalEarned < c.regles.jackpot.apresGains * venueOf(s, c).multiplicateur) return false;
  return !spectacleEnCours(s);
}

/** Un jackpot ou une grosse mise est en train de se jouer : pas d'autre avant la fin (10 s environ). */
export function spectacleEnCours(s: GameState): boolean {
  // ni pendant un mariage (le patron célèbre)
  if (s.patronJackpot || s.patronCourse || s.patronSpectacle || s.scene?.type === 'mariage') return true;
  return s.clients.some((q) => q.fete || q.phase === 'court' || (q.phase === 'ko' && q.timer > 0));
}

/** Évanoui après sa grosse mise, il attend par terre qu'on vienne le ramasser. */
export function aRamasser(cl: Client): boolean {
  return cl.phase === 'ko' && cl.timer <= 0;
}

/** Cases d'où l'on peut ramasser un client allongé par terre (à côté de lui). */
function cellsAround(s: GameState, c: Content, cl: Client): Cell[] {
  const l = layoutOf(s, c);
  const reach = cached(s, c).reach;
  const [x0, y0] = cellAt(cl.x, cl.y);
  const out: Cell[] = [];
  for (let r = 0; r <= 2 && !out.length; r++)
    for (let y = y0 - r; y <= y0 + r; y++) for (let x = x0 - r; x <= x0 + r; x++) if (inReach(l, reach, x, y)) out.push([x, y]);
  return out;
}

/** Un client gagne le jackpot : le casino paie (l'argent ne descend jamais sous 0). */
export function jackpot(s: GameState, c: Content, cl: Client, e: PlacedEquipment, npc: NpcDef, ev: SimEvent[]): void {
  const def = c.equipment[e.defId];
  if (!def?.jackpot) return;
  // Perte plafonnée : environ 30 secondes de revenus du casino (au moins 10 % du montant annoncé, pour que ça reste un jackpot).
  const annonce = def.jackpot.montant * venueOf(s, c).multiplicateur;
  const montant = Math.min(annonce, Math.max(c.regles.jackpot.plafondSecondes * s.stats.incomeRate, annonce * 0.1));
  const paid = Math.min(montant, s.money);
  s.money -= paid;
  s.stats.jackpots += paid;
  s.stats.nbJackpots++;
  const duree = c.regles.jackpot.ramassage;
  cl.fete = { type: 'jackpot', reste: duree };
  cl.earning = false;
  delete cl.miseDans;
  ev.push({
    type: 'jackpot',
    clientId: cl.id,
    uid: e.uid,
    amount: paid,
    montant,
    machine: def.categorie === 'machine',
    cri: patronScream(s, c, e),
  });
  // le patron hurle, puis s'évanouit (ensuite il se relève quand le joueur le fait bouger)
  if (s.patronEscorte == null && !s.patronCourse) {
    s.patronKO = false;
    s.patronJackpot = { reste: c.regles.jackpot.criPatron + c.regles.jackpot.koPatron };
  }
  const line = pick(s, npc.repliques.jackpot);
  if (line) ev.push({ type: 'say', clientId: cl.id, text: line, mood: 'normal', prio: 0 });
  // Les voisins proches viennent voir ; les autres se retournent.
  const R = c.regles.jackpot.rayonCurieux;
  for (const q of s.clients) {
    if (q.id === cl.id || q.phase !== 'joue' || q.fete) continue;
    if (!q.triche && dist(q, cl) <= R && goLook(s, c, q, cl)) continue;
    q.regarde = { x: cl.x, reste: duree };
  }
}

/** Ce que hurle le patron : une phrase pour tous les jackpots, ou propre au jeu (machine à sous, table avec croupier). */
function patronScream(s: GameState, c: Content, e: PlacedEquipment): string {
  const def = c.equipment[e.defId];
  const who = dealtBy(s, c, e);
  const special = def?.categorie === 'machine' ? c.texts.criPatronMachine : typeof who === 'object' && who ? c.texts.criPatronCroupier : [];
  const list = special.length && random(s) < 0.6 ? special : c.texts.criPatron;
  return pick(s, list) ?? 'BWAAAH !';
}

/** Case libre d'où sortir de sa place (à côté du meuble). */
function seatExit(s: GameState, c: Content, cl: Client): Cell | undefined {
  if (!cl.seat) return undefined;
  const l = layoutOf(s, c);
  const reach = cached(s, c).reach;
  return seatApproaches(s, c, cl.seat).find(([x, y]) => inReach(l, reach, x, y));
}

/** Un voisin quitte sa place un instant pour aller voir le jackpot (il garde sa place). */
function goLook(s: GameState, c: Content, q: Client, winner: Client): boolean {
  const out = seatExit(s, c, q);
  if (!out) return false;
  const l = layoutOf(s, c);
  const reach = cached(s, c).reach;
  const [wx, wy] = cellAt(winner.x, winner.y);
  const cells: Cell[] = [];
  for (let y = wy - 3; y <= wy + 3; y++) for (let x = wx - 3; x <= wx + 3; x++) if (inReach(l, reach, x, y)) cells.push([x, y]);
  const target = pick(s, cells);
  if (!target) return false;
  const o = center(out);
  q.phase = 'curieux';
  q.earning = false;
  q.curieux = { etape: 'sort', x: o.x, y: o.y, reste: 0.25, vers: { x: winner.x, y: winner.y } };
  q.path = [target];
  return true;
}

function updateOnlooker(s: GameState, c: Content, cl: Client, dt: number, ev: SimEvent[]): void {
  const k = cl.curieux;
  const npc = c.npcs[cl.npcId];
  if (!k || !npc || !cl.seat) {
    delete cl.curieux;
    leave(s, c, cl);
    return;
  }
  if (k.etape === 'sort') {
    // il descend de son tabouret
    slideTo(cl, k, k.reste, dt);
    cl.sit = Math.max(0, cl.sit - dt / 0.25);
    k.reste -= dt;
    if (k.reste > 0) return;
    cl.sit = 0;
    const target = cl.path[0];
    cl.path = (target && pathFor(s, c, cl, [target])) ?? [];
    k.etape = 'va';
    return;
  }
  if (k.etape === 'va') {
    if (walk(cl, WALK * npc.vitesse * modsOf(s, c).vitesseClients * 1.3, dt)) {
      k.etape = 'regarde';
      k.reste = c.regles.jackpot.regardeCurieux;
      cl.facing = k.vers.x < cl.x ? -1 : 1;
      const text = pick(s, npc.repliques.jackpotVoisin.length ? npc.repliques.jackpotVoisin : c.texts.jackpotVoisin);
      if (text) ev.push({ type: 'say', clientId: cl.id, text, mood: 'normal', prio: 0 });
    }
    return;
  }
  k.reste -= dt;
  if (k.reste > 0) return;
  // retour à sa place
  delete cl.curieux;
  cl.phase = 'vers-place';
  cl.path = [];
  repathClient(s, c, cl);
}

// ---------- Spectacles et mariage : le public et les mariés ----------

/**
 * Il va regarder le spectacle (ou se marier) sur cette case : un joueur quitte sa place (qui reste la sienne),
 * un client qui se baladait y va directement. Invité d'un mariage (`siege`) : de cette case, il va s'asseoir sur sa chaise.
 * Renvoie false s'il ne peut pas y aller.
 */
export function goToScene(s: GameState, c: Content, cl: Client, role: 'public' | 'marie', vers: Cell, regarde: { x: number; y: number }, siege?: Cell): boolean {
  const chaise = siege ? { siege } : {};
  if (cl.phase === 'joue' && cl.seat) {
    const out = seatExit(s, c, cl);
    if (!out) return false;
    const o = center(out);
    cl.scene = { role, etape: 'sort', x: o.x, y: o.y, reste: 0.25, vers, regarde, ...chaise };
    cl.path = [];
  } else if (cl.phase === 'flane') {
    const p = pathFor(s, c, cl, [vers]);
    if (!p) return false;
    cl.scene = { role, etape: 'va', x: cl.x, y: cl.y, reste: 0, vers, regarde, ...chaise };
    cl.path = p;
  } else return false;
  cl.phase = 'scene';
  cl.earning = false;
  delete cl.regarde;
  return true;
}

/** Fin du spectacle (ou du mariage) pour lui : il retourne à sa place, ou reprend sa balade. */
export function leaveScene(s: GameState, c: Content, cl: Client): void {
  delete cl.scene;
  cl.sit = 0;
  cl.path = [];
  if (cl.seat) {
    cl.revient = true;
    cl.phase = 'vers-place';
    repathClient(s, c, cl);
  } else {
    cl.phase = 'flane';
    cl.timer = 0.5;
  }
}

/** Il descend de son tabouret, marche jusqu'à sa case, puis regarde la scène. Sa patience ne s'use pas pendant ce temps. */
function updateSceneClient(s: GameState, c: Content, cl: Client, dt: number): void {
  const k = cl.scene;
  // invité assis : à la fin (ou si tout s'arrête), il se relève et ressort de son rang avant de repartir
  if (k?.siege && !s.scene && (k.etape === 'glisse' || k.etape === 'attend')) k.etape = 'releve';
  if (k?.etape === 'releve') {
    if (cl.sit > 0) {
      cl.sit = Math.max(0, cl.sit - dt / SIT_TIME);
      return;
    }
    if (longer(cl, center(k.vers), dt)) leaveScene(s, c, cl);
    return;
  }
  if (!k || !s.scene) {
    leaveScene(s, c, cl);
    return;
  }
  if (k.etape === 'sort') {
    slideTo(cl, k, k.reste, dt);
    cl.sit = Math.max(0, cl.sit - dt / 0.25);
    k.reste -= dt;
    if (k.reste > 0) return;
    cl.sit = 0;
    cl.path = pathFor(s, c, cl, [k.vers]) ?? [];
    k.etape = 'va';
    return;
  }
  if (k.etape === 'va') {
    if (walk(cl, WALK * (c.npcs[cl.npcId]?.vitesse ?? 1) * modsOf(s, c).vitesseClients, dt)) k.etape = k.siege ? 'glisse' : 'attend';
    return;
  }
  if (k.etape === 'glisse' && k.siege) {
    // il longe le rang jusqu'à sa chaise, puis s'assoit
    if (!longer(cl, center(k.siege), dt)) return;
    cl.sit = Math.min(1, cl.sit + dt / SIT_TIME);
    if (cl.sit >= 1) k.etape = 'attend';
  }
  if (Math.abs(k.regarde.x - cl.x) > 0.1) cl.facing = k.regarde.x < cl.x ? -1 : 1;
}

/** Un invité longe son rang de chaises (en pas chassés, un peu lentement). Renvoie true quand il est arrivé. */
function longer(cl: Client, cible: { x: number; y: number }, dt: number): boolean {
  const dx = cible.x - cl.x;
  const dy = cible.y - cl.y;
  const d = Math.hypot(dx, dy);
  const pas = WALK * 0.5 * dt;
  if (d <= pas) {
    cl.x = cible.x;
    cl.y = cible.y;
    return true;
  }
  cl.x += (dx / d) * pas;
  cl.y += (dy / d) * pas;
  if (Math.abs(dx) > 0.01) cl.facing = dx < 0 ? -1 : 1;
  return false;
}

/** Le patron marche (mariage : jusqu'au pupitre). Renvoie true quand il est arrivé. */
export function walkPatron(s: GameState, path: Cell[], speed: number, dt: number): boolean {
  const p = { x: s.player.x, y: s.player.y, path, facing: 1 as 1 | -1 };
  const done = walk(p, speed, dt);
  s.player = { x: p.x, y: p.y };
  return done;
}

/** Chemin d'un point à l'une des cases visées (pour les spectacles et le mariage). */
export function pathTo(s: GameState, c: Content, from: { x: number; y: number }, targets: readonly Cell[]): Cell[] | null {
  return pathFor(s, c, from, targets);
}

/** Petites cases où l'on peut marcher depuis l'entrée. */
export function reachMap(s: GameState, c: Content): Uint8Array {
  return cached(s, c).reach;
}

/** Le gagnant du jackpot saute de sa place et reste là à sauter de joie, en criant sa joie. */
function startRun(s: GameState, c: Content, cl: Client): void {
  const out = seatExit(s, c, cl);
  if (!out) {
    leave(s, c, cl);
    return;
  }
  const o = center(out);
  cl.x = o.x;
  cl.y = o.y;
  cl.sit = 0;
  cl.seat = null;
  cl.phase = 'court';
  cl.path = [];
  cl.course = { x: o.x, y: o.y, reste: c.regles.jackpot.course, parle: 0 };
}

function updateRunner(s: GameState, c: Content, cl: Client, npc: NpcDef, dt: number, ev: SimEvent[]): void {
  const k = cl.course;
  if (!k) {
    leave(s, c, cl);
    return;
  }
  k.reste -= dt;
  k.parle -= dt;
  if (k.parle <= 0) {
    k.parle = 1.6;
    const line = pick(s, npc.repliques.jackpot);
    if (line) ev.push({ type: 'say', clientId: cl.id, text: line, mood: 'normal', prio: 0 });
  }
  if (k.reste <= 0) {
    delete cl.course;
    leave(s, c, cl);
    return;
  }
  // il ne court plus : il saute de joie sur place (le dessin le fait sauter tant qu'il est dans cette phase)
  cl.path = [];
}

/** Grosse mise perdue : après son cri, il s'évanouit par terre à côté de sa place. */
function faint(s: GameState, c: Content, cl: Client): void {
  const out = seatExit(s, c, cl);
  if (out) {
    const o = center(out);
    cl.x = o.x;
    cl.y = o.y;
  }
  cl.sit = 0;
  cl.seat = null;
  cl.earning = false;
  cl.phase = 'ko';
  cl.path = [];
  cl.ruine = true;
  cl.timer = c.regles.grosseMise.ko;
}

/** Le videur ou le patron, arrivé à côté du client évanoui, le relève et le raccompagne dehors, lentement. */
function pickUp(s: GameState, c: Content, cl: Client, by: 'patron' | number): void {
  if (!aRamasser(cl)) return;
  cl.timer = 0;
  dragOut(s, c, cl, by);
}

/** Un client mise énormément… et perd : le casino gagne gros. */
export function bigBet(s: GameState, c: Content, cl: Client, e: PlacedEquipment, npc: NpcDef, ev: SimEvent[]): void {
  const amount = npc.budget * venueOf(s, c).multiplicateur * c.regles.grosseMise.multBudget;
  s.money += amount;
  s.stats.totalEarned += amount;
  s.stats.grossesMises += amount;
  s.stats.nbGrossesMises++;
  delete cl.miseDans;
  cl.budget = 0;
  cl.earning = false;
  cl.fete = { type: 'grosse-mise', reste: c.regles.grosseMise.duree };
  ev.push({ type: 'grosse-mise', clientId: cl.id, uid: e.uid, amount });
  const line = pick(s, npc.repliques.grossePerte);
  if (line) ev.push({ type: 'say', clientId: cl.id, text: line.toLocaleUpperCase('fr-FR'), mood: 'colere', prio: 0 });
  // le patron saute de joie sur place
  if (s.patronEscorte == null) {
    s.patronKO = false;
    s.patronCourse = { reste: c.regles.grosseMise.courseePatron, path: [], parle: 0, machine: c.equipment[e.defId]?.categorie === 'machine', facing: 1 };
  }
}

/** Le patron saute de joie sur place, en criant. */
function updatePatronRun(s: GameState, c: Content, dt: number, ev: SimEvent[]): void {
  const k = s.patronCourse!;
  k.reste -= dt;
  k.parle -= dt;
  if (k.parle <= 0) {
    k.parle = 1.4;
    const list = k.machine && c.texts.rirePatronMachine.length && random(s) < 0.5 ? c.texts.rirePatronMachine : c.texts.rirePatron;
    const text = pick(s, list);
    if (text) ev.push({ type: 'patron-dit', text, mood: 'normal' });
  }
  if (k.reste <= 0) {
    delete s.patronCourse;
    return;
  }
  // il ne court plus : il saute de joie sur place
  k.path = [];
}

/** Tricheur repéré, assis à une place. */
export function isCheating(cl: Client): boolean {
  return cl.triche && cl.phase === 'joue';
}

// ---------- Employés ----------

function accessCells(s: GameState, c: Content, e: PlacedEquipment): Cell[] {
  const def = c.equipment[e.defId];
  if (!def) return [];
  const l = layoutOf(s, c);
  const out: Cell[] = [];
  const seen = new Set<string>();
  for (const [x, y] of footprintCells(def, e.x, e.y, e.rot))
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
      const nx = x + dx;
      const ny = y + dy;
      const k = `${nx},${ny}`;
      if (seen.has(k) || !isWalkable(l, nx, ny)) continue;
      seen.add(k);
      out.push([nx, ny]);
    }
  return out;
}

function goToPost(s: GameState, c: Content, m: StaffMember): void {
  const v = venueOf(s, c);
  const a = v.allees[v.allees.length - 1] ?? [v.entree, v.hauteur - 1];
  // chacun son coin de l'allée, pour ne pas s'empiler
  const k = Math.max(0, s.staff.filter((o) => c.staff[o.id]?.tache !== 'distribuer').indexOf(m)) % (SUB * SUB);
  const post: Cell = [a[0] * SUB + (k % SUB), a[1] * SUB + Math.floor(k / SUB)];
  const [cx, cy] = cellAt(m.x, m.y);
  if (cx !== post[0] || cy !== post[1]) m.path = pathFor(s, c, m, [post]) ?? [];
}

function updateCashier(s: GameState, c: Content, m: StaffMember, dt: number, ev: SimEvent[]): void {
  if (m.path.length) {
    walk(m, staffSpeed(s, c, m), dt);
    return;
  }
  if (m.targetUid !== null) {
    collect(s, c, m.targetUid, m.uid, ev);
    m.targetUid = null;
    m.timer = 0.4;
    return;
  }
  m.timer -= dt;
  if (m.timer > 0) return;
  m.timer = 0.5;
  // Cible : la pile la plus remplie (en proportion), à partir d'un petit seuil.
  let best: PlacedEquipment | null = null;
  let bestScore = 0;
  // une pile à la fois par ramasseur : un collègue qui y va déjà la prend
  const prises = new Set(s.staff.filter((o) => o !== m && c.staff[o.id]?.tache === 'ramasser' && o.targetUid !== null).map((o) => o.targetUid));
  for (const e of s.equipment) {
    if (prises.has(e.uid)) continue;
    const cap = pileCap(s, c, e);
    if (e.pile < Math.max(1, cap * 0.15)) continue;
    const score = e.pile / cap - distanceTo(c, e, m.x, m.y) * 0.01;
    if (score > bestScore) {
      bestScore = score;
      best = e;
    }
  }
  if (best) {
    const p = pathFor(s, c, m, accessCells(s, c, best));
    if (p) {
      m.path = p;
      m.targetUid = best.uid;
      return;
    }
  }
  goToPost(s, c, m);
}

/** Travail d'un employé : aller jusqu'à une cible, intervenir un moment, recommencer. */
interface Task {
  /** La cible a-t-elle encore besoin de lui ? */
  valid(id: number): boolean;
  /** Candidats (id + petites cases d'où intervenir), du plus urgent au moins urgent. */
  candidates(): { id: number; cells: Cell[] }[];
  done(id: number): void;
}

function updateWorker(s: GameState, c: Content, m: StaffMember, dt: number, task: Task): void {
  if (m.targetUid !== null && !task.valid(m.targetUid)) {
    m.targetUid = null;
    m.path = [];
    m.timer = 0;
  }
  if (m.path.length) {
    walk(m, staffSpeed(s, c, m), dt);
    return;
  }
  if (m.targetUid !== null) {
    m.timer -= dt * staffWorkSpeed(s, c, m);
    if (m.timer <= 0) {
      task.done(m.targetUid);
      m.targetUid = null;
      m.timer = 0.3;
    }
    return;
  }
  m.timer -= dt;
  if (m.timer > 0) return;
  m.timer = 0.5;
  // Pas la même cible qu'un collègue.
  const taken = new Set(s.staff.filter((o) => o !== m && o.id === m.id && o.targetUid !== null).map((o) => o.targetUid));
  for (const job of task.candidates()) {
    if (taken.has(job.id)) continue;
    const p = pathFor(s, c, m, job.cells);
    if (!p) continue;
    m.path = p;
    m.targetUid = job.id;
    m.timer = c.staff[m.id]?.duree ?? 1;
    return;
  }
  goToPost(s, c, m);
}

function byDistance<T>(m: StaffMember, list: T[], pos: (t: T) => { x: number; y: number }): T[] {
  return list.sort((a, b) => dist(pos(a), m) - dist(pos(b), m));
}

export function equipmentCenter(c: Content, e: PlacedEquipment): { x: number; y: number } {
  const def = c.equipment[e.defId];
  const [w, h] = def ? rotatedSize(def, e.rot) : [0, 0];
  return { x: (e.x + w / 2) / SUB, y: (e.y + h / 2) / SUB };
}

function updateRepairer(s: GameState, c: Content, m: StaffMember, dt: number, ev: SimEvent[]): void {
  const find = (id: number) => s.equipment.find((e) => e.uid === id);
  updateWorker(s, c, m, dt, {
    valid: (id) => !!find(id)?.panne,
    candidates: () =>
      byDistance(
        m,
        s.equipment.filter((e) => e.panne),
        (e) => equipmentCenter(c, e),
      ).map((e) => ({ id: e.uid, cells: accessCells(s, c, e) })),
    done: (id) => {
      const e = find(id);
      if (e) repair(s, e, m.uid, ev);
    },
  });
}

function clientTask(s: GameState, c: Content, m: StaffMember, want: (cl: Client) => boolean, act: (cl: Client) => void): Task {
  const find = (id: number) => s.clients.find((q) => q.id === id);
  return {
    valid: (id) => {
      const cl = find(id);
      return !!cl && want(cl);
    },
    candidates: () =>
      byDistance(m, s.clients.filter(want), (q) => q).map((q) => ({ id: q.id, cells: q.seat ? seatApproaches(s, c, q.seat) : cellsAround(s, c, q) })),
    done: (id) => {
      const cl = find(id);
      if (cl && want(cl)) act(cl);
    },
  };
}

// ---------- Serveurs (lieux 4 et 5) ----------

/** Joueur à qui l'on peut apporter un verre (une fois par visite). */
export function attendUnVerre(c: Content, cl: Client): boolean {
  return cl.phase === 'joue' && !!cl.seat && !cl.servi && !cl.triche && !cl.fete && boitUnVerre(c, cl);
}

/**
 * Le serveur pose le verre : le client reste plus longtemps, et ses chances de gros gain montent un peu
 * (seulement s'il en fait parfois). Les chiffres sont ceux de la fiche du serveur (staff.json → « service »).
 */
export function servir(s: GameState, c: Content, cl: Client, service: ServiceDef, verre: Verre, by: number, ev: SimEvent[]): void {
  if (cl.servi || cl.triche) return;
  const npc = c.npcs[cl.npcId];
  cl.servi = true;
  cl.patience += (npc?.patience ?? 0) * service.patience; // service : déjà avec les cartes (serviceEffectif)
  // Chance d'un gros gain p, tirée à l'arrivée ; s'il n'a pas été tiré, un second tirage porte le total à p + bonus.
  const p = npc?.grosseMise ?? 0;
  if (p > 0 && p < 1 && cl.miseDans === undefined && random(s) < service.grosGains / (1 - p)) {
    const [a, b] = c.regles.grosseMise.apres;
    cl.miseDans = randRange(s, a, b);
  }
  cl.verre = { type: verre, reste: 0 };
  s.stats.boissons++;
  ev.push({ type: 'servi', clientId: cl.id, by });
  if (random(s) < 0.3) {
    const line = pick(s, c.texts.merciBoisson);
    if (line) ev.push({ type: 'say', clientId: cl.id, text: line, mood: 'normal' });
  }
}

/** Remplir son plateau au bar, le porter aux joueurs les plus proches, revenir. Sans bar, il attend. */
function updateWaiter(s: GameState, c: Content, m: StaffMember, dt: number, ev: SimEvent[]): void {
  const def = c.staff[m.id];
  const service = def && serviceEffectif(s, c, def);
  const bar = barAServeurs(s, c);
  const boisson = bar && c.equipment[bar.defId]?.boisson;
  if (!def || !service || !bar || !boisson) {
    m.plateau = 0;
    m.targetUid = null;
    if (m.path.length) walk(m, staffSpeed(s, c, m), dt);
    else if ((m.timer -= dt) <= 0) {
      m.timer = 1;
      goToPost(s, c, m);
    }
    return;
  }
  const cible = m.targetUid !== null && m.targetUid !== bar.uid ? s.clients.find((q) => q.id === m.targetUid) : undefined;
  if (m.targetUid !== null && m.targetUid !== bar.uid && (!cible || !attendUnVerre(c, cible))) {
    m.targetUid = null;
    m.path = [];
    m.timer = 0;
  }
  if (m.path.length) {
    walk(m, staffSpeed(s, c, m), dt);
    return;
  }
  if (m.targetUid !== null) {
    // arrivé : au bar il charge son plateau, à la table il pose le verre
    if (m.targetUid === bar.uid) faceTable(c, m, bar);
    m.timer -= dt * staffWorkSpeed(s, c, m);
    if (m.timer > 0) return;
    if (m.targetUid === bar.uid) m.plateau = service.plateau;
    else if (cible) {
      servir(s, c, cible, service, pick(s, boisson.verres) ?? 'cocktail', m.uid, ev);
      m.plateau = Math.max(0, (m.plateau ?? 0) - 1);
    }
    m.targetUid = null;
    m.timer = 0;
    return;
  }
  m.timer -= dt;
  if (m.timer > 0) return;
  m.timer = 0.5;
  const collegues = s.staff.filter((o) => o.id === m.id);
  const pris = new Set(collegues.filter((o) => o !== m).map((o) => o.targetUid));
  const attente = byDistance(m, s.clients.filter((q) => attendUnVerre(c, q) && !pris.has(q.id)), (q) => q);
  const comptoir = drinkCells(c.equipment[bar.defId]!, bar.x, bar.y, bar.rot);
  if (attente.length && m.plateau) {
    for (const q of attente.slice(0, 5)) {
      const path = pathFor(s, c, m, seatApproaches(s, c, q.seat!));
      if (!path) continue;
      m.path = path;
      m.targetUid = q.id;
      m.timer = 0.3;
      return;
    }
    return;
  }
  // chacun son bout de comptoir
  const poste = comptoir[(1 + collegues.indexOf(m) * 3) % comptoir.length];
  if (attente.length) {
    const path = pathFor(s, c, m, poste ? [poste] : comptoir) ?? pathFor(s, c, m, comptoir);
    if (!path) return;
    m.path = path;
    m.targetUid = bar.uid;
    m.timer = def.duree ?? 1;
    return;
  }
  // personne à servir : il attend au comptoir
  const [cx, cy] = cellAt(m.x, m.y);
  if (poste && (cx !== poste[0] || cy !== poste[1])) m.path = pathFor(s, c, m, [poste]) ?? [];
}

function standUp(s: GameState, c: Content, m: StaffMember): void {
  if (m.sit <= 0) return;
  m.sit = 0;
  unstick(layoutOf(s, c), m);
}

/** Les dealers (ils tiennent une table à la place du patron). */
export function dealers(s: GameState, c: Content): StaffMember[] {
  return s.staff.filter((m) => c.staff[m.id]?.tache === 'distribuer');
}

/** Donne une table à un dealer (tableUid = null : il choisit lui-même une table libre). Un autre dealer qui y était la lui laisse. */
export function assignDealer(s: GameState, c: Content, memberUid: number, tableUid: number | null): Result {
  const m = dealers(s, c).find((q) => q.uid === memberUid);
  if (!m) return { ok: false, reason: 'Dealer introuvable' };
  if (tableUid === null) {
    delete m.affecte;
    return { ok: true };
  }
  if (!tables(s, c).some((e) => e.uid === tableUid)) return { ok: false, reason: 'Cette table n’existe plus' };
  for (const o of dealers(s, c)) {
    if (o === m) continue;
    if (o.affecte === tableUid) delete o.affecte;
    if (o.targetUid === tableUid) releaseDealer(s, c, o);
  }
  if (m.targetUid !== tableUid) releaseDealer(s, c, m);
  m.affecte = tableUid;
  return { ok: true };
}

/** Le dealer quitte sa table (il en cherchera une autre au prochain pas). */
function releaseDealer(s: GameState, c: Content, m: StaffMember): void {
  standUp(s, c, m);
  m.targetUid = null;
  m.path = [];
}

function updateDealer(s: GameState, c: Content, m: StaffMember, dt: number): void {
  // La table choisie par le joueur passe avant tout (si elle existe encore).
  const voulue = m.affecte != null ? tables(s, c).find((e) => e.uid === m.affecte) : undefined;
  if (m.affecte != null && !voulue) delete m.affecte;
  if (voulue) {
    for (const o of dealers(s, c)) if (o !== m && o.targetUid === voulue.uid && o.affecte !== voulue.uid) releaseDealer(s, c, o);
    if (m.targetUid !== voulue.uid) {
      standUp(s, c, m);
      m.targetUid = voulue.uid;
      m.path = pathFor(s, c, m, approachesOf(c, voulue, dealerPointOf(c, voulue))) ?? [];
    }
  }
  // Garde sa table si elle existe toujours ; sinon prend la table libre la plus proche.
  const taken = new Set(s.staff.filter((o) => o !== m && c.staff[o.id]?.tache === 'distribuer' && o.targetUid !== null).map((o) => o.targetUid));
  let table = m.targetUid !== null ? s.equipment.find((e) => e.uid === m.targetUid) : undefined;
  if (!table || (!voulue && taken.has(table.uid))) {
    standUp(s, c, m);
    // la table sans dealer la plus proche où il peut aller à pied (sinon la plus proche quand même)
    const libres = tables(s, c)
      .filter((e) => !taken.has(e.uid))
      .sort((a, b) => dist(dealerSpot(c, a)!, m) - dist(dealerSpot(c, b)!, m));
    let chemin: Cell[] | null = null;
    table = libres.find((e) => (chemin = pathFor(s, c, m, approachesOf(c, e, dealerPointOf(c, e)))) !== null) ?? libres[0];
    m.targetUid = table?.uid ?? null;
    m.path = chemin ?? [];
  }
  if (m.path.length) {
    walk(m, staffSpeed(s, c, m), dt);
    return;
  }
  if (!table) {
    m.timer -= dt;
    if (m.timer <= 0) {
      m.timer = 1;
      goToPost(s, c, m);
    }
    return;
  }
  const spot = dealerSpot(c, table)!;
  if (m.sit < 1) {
    // Arrivé à côté de sa place ? Il s'y installe (petite animation). Sinon il réessaie de temps en temps.
    // (sur la bonne petite case suffit : arrêté en chemin par un changement d'agencement, il n'est pas toujours au centre)
    const [mx, my] = cellAt(m.x, m.y);
    const near = m.sit > 0 || approachesOf(c, table, dealerPointOf(c, table)).some((cell) => (cell[0] === mx && cell[1] === my) || dist(center(cell), m) < 0.05);
    if (near) {
      const remaining = (1 - m.sit) * SIT_TIME;
      m.sit = Math.min(1, m.sit + dt / SIT_TIME);
      slideTo(m, spot, remaining, dt);
    } else {
      m.timer -= dt;
      if (m.timer <= 0) {
        m.timer = 1;
        const p = pathFor(s, c, m, approachesOf(c, table, dealerPointOf(c, table)));
        // sa table est devenue inaccessible : il en cherchera une autre sans dealer
        if (p === null && !voulue) m.targetUid = null;
        m.path = p ?? [];
      }
      return;
    }
  }
  faceTable(c, m, table);
}

function dealerPointOf(c: Content, e: PlacedEquipment): Pt | null {
  const def = c.equipment[e.defId];
  return def ? dealerPoint(def, e.x, e.y, e.rot) : null;
}

// ---------- Patron ----------

/** Distance (cases) à laquelle le patron expulse ou ramasse un client. */
export const PATRON_CLIENT_REACH = 1.3;

function updatePatron(s: GameState, c: Content, dt: number, ev: SimEvent[]): void {
  s.patronAction = null;
  if (s.patronEscorte != null) return;
  if (s.patronCourse) {
    updatePatronRun(s, c, dt, ev);
    return;
  }
  if (s.patronJackpot) {
    // il hurle, puis tombe dans les pommes
    s.patronJackpot.reste -= dt;
    if (s.patronJackpot.reste <= c.regles.jackpot.koPatron) s.patronKO = true;
    if (s.patronJackpot.reste <= 0) delete s.patronJackpot;
    return;
  }
  if (s.patronKO) return; // évanoui : il ne fait plus rien
  if (s.patronMariage) {
    // il va célébrer le mariage, pile derrière le pupitre (le joueur reprend la main à la fin)
    const k = s.patronMariage;
    if (k.path.length) {
      const next = center(k.path[0]!);
      if (Math.abs(next.x - s.player.x) > 0.03) k.facing = next.x > s.player.x ? 1 : -1;
      walkPatron(s, k.path, WALK * 1.4, dt);
    } else if (k.fin) {
      const dx = k.fin.x - s.player.x;
      const dy = k.fin.y - s.player.y;
      const d = Math.hypot(dx, dy);
      const pas = WALK * dt;
      if (d <= pas) {
        s.player = { ...k.fin };
        delete k.fin;
      } else s.player = { x: s.player.x + (dx / d) * pas, y: s.player.y + (dy / d) * pas };
    }
    return;
  }
  if (s.patronSpectacle) {
    // il court voir le spectacle, deux fois plus vite que d'habitude (le joueur le reprend quand ça commence)
    const k = s.patronSpectacle;
    if (k.path.length) {
      const next = center(k.path[0]!);
      if (Math.abs(next.x - s.player.x) > 0.03) k.facing = next.x > s.player.x ? 1 : -1;
      walkPatron(s, k.path, c.scene.vitessePatron, dt);
    }
    return;
  }
  // Ramasser un client ruiné évanoui : il faut être juste à côté de lui.
  const fallen = s.clients.find((cl) => aRamasser(cl) && dist(cl, s.player) <= PATRON_CLIENT_REACH);
  if (fallen) {
    pickUp(s, c, fallen, 'patron');
    return;
  }
  // Réparer : il suffit de rester à côté de la machine en panne.
  const broken = s.equipment.find((e) => e.panne && distanceTo(c, e, s.player.x, s.player.y) <= REACH);
  if (broken) {
    broken.reparation += dt / Math.max(0.1, c.regles.panne.dureeReparation);
    s.patronAction = { type: 'reparer', progress: Math.min(1, broken.reparation) };
    if (broken.reparation >= 1) repair(s, broken, 'patron', ev);
  }
  // Expulser : rester un instant à côté du tricheur.
  const cheat = tutoBloqueExpulsion(s) ? undefined : s.clients.find((cl) => isCheating(cl) && dist(cl, s.player) <= PATRON_CLIENT_REACH);
  if (cheat) {
    cheat.expulsion += dt / Math.max(0.1, c.regles.tricheur.dureeExpulsion);
    if (!broken) s.patronAction = { type: 'expulser', progress: Math.min(1, cheat.expulsion) };
    if (cheat.expulsion >= 1) expel(s, c, cheat, 'patron', ev);
  }
  for (const e of tables(s, c)) {
    if (patronDeals(s, c, e)) {
      s.stats.patronDealTime += dt;
      break;
    }
  }
  // Ramassage automatique : il suffit de se tenir à côté de la pile (le tutoriel le montre à son étape : l'argent s'entasse d'abord).
  if (tutoBloqueRamassage(s)) return;
  s.playerCollectTimer -= dt;
  if (s.playerCollectTimer > 0) return;
  let best: PlacedEquipment | null = null;
  for (const e of s.equipment) {
    const cap = pileCap(s, c, e);
    if (e.pile < Math.min(cap, Math.max(2, cap * 0.1))) continue;
    if (distanceTo(c, e, s.player.x, s.player.y) > REACH) continue;
    if (!best || e.pile > best.pile) best = e;
  }
  if (best) {
    collect(s, c, best.uid, 'patron', ev);
    s.playerCollectTimer = 0.8;
  }
}

// ---------- Fin du voyage ----------

/** Assez d'argent gagné dans le dernier lieu (fin.json → gain) : l'écran de fin, une seule fois. */
function checkFin(s: GameState, c: Content, ev: SimEvent[]): void {
  if (s.meta.fin || s.stats.totalEarned < c.fin.gain) return;
  const n = venueOf(s, c).numero;
  if (Object.values(c.venues).some((v) => v.numero > n)) return;
  s.meta.fin = { temps: s.time, vue: false };
  ev.push({ type: 'fin' });
}

// ---------- Heure de pointe ----------

/** Le compte à rebours avance (rien pendant le tutoriel) : à zéro, le casino se remplit pendant `duree` secondes. */
function updatePointe(s: GameState, c: Content, dt: number): void {
  if (s.tuto) return;
  const r = c.regles.pointe;
  if (s.pointe.reste > 0) {
    s.pointe.reste -= dt;
    if (s.pointe.reste <= 0) s.pointe = { prochaine: r.periode, reste: 0 };
    return;
  }
  s.pointe.prochaine -= dt;
  if (s.pointe.prochaine <= 0) {
    s.pointe = { prochaine: 0, reste: r.duree };
    s.spawnTimer = Math.min(s.spawnTimer, 0.5); // les premiers arrivent tout de suite
  }
}

// ---------- Pas de simulation ----------

const INCOME_SMOOTHING = 5; // secondes

export function step(s: GameState, c: Content, dt = DT): SimEvent[] {
  const ev: SimEvent[] = [];
  const v = venueOf(s, c);
  s.time += dt;
  incomeThisTick = 0;
  staffCollectedThisTick = 0;

  updatePointe(s, c, dt);
  s.spawnTimer -= dt;
  if (s.spawnTimer <= 0) {
    const seats = totalSeats(s, c);
    const rate = (v.arrivees.base + v.arrivees.parPlace * seats) * attractivite(s, c) * modsOf(s, c).arrivees * foule(s, c) * (s.pointe.reste > 0 ? c.regles.pointe.arrivees : 1);
    s.spawnTimer = (1 / rate) * randRange(s, 0.6, 1.4);
    // ceux qui font une pause avant de partir ne prennent la place de personne
    const presents = s.clients.reduce((a, q) => a + (q.pause?.retour === 'depart' ? 0 : 1), 0);
    if (presents < Math.min(seats + v.arrivees.maxEnSalleEnPlus, tutoMaxClients(s, c))) spawnClient(s, c, ev);
  }

  updateVisits(s, c, dt, ev);
  updateEffets(s, c, dt, ev);
  updateScene(s, c, dt, ev);
  updateMecanique(s, c, dt, ev);
  updateDemandes(s, c, dt, ev);
  updateAmbiance(s, c);

  for (const m of s.staff) {
    if (m.escorte != null) continue; // occupé à traîner un tricheur dehors
    const tache = c.staff[m.id]?.tache;
    if (tache === 'ramasser') updateCashier(s, c, m, dt, ev);
    else if (tache === 'distribuer') updateDealer(s, c, m, dt);
    else if (tache === 'reparer') updateRepairer(s, c, m, dt, ev);
    else if (tache === 'servir') updateWaiter(s, c, m, dt, ev);
    else if (tache === 'expulser')
      updateWorker(
        s,
        c,
        m,
        dt,
        clientTask(
          s,
          c,
          m,
          (cl) => isCheating(cl) || aRamasser(cl),
          (cl) => (aRamasser(cl) ? pickUp(s, c, cl, m.uid) : expel(s, c, cl, m.uid, ev)),
        ),
      );
  }

  const removed = new Set<number>();
  for (const cl of s.clients) updateClient(s, c, cl, dt, ev, removed);
  if (removed.size) s.clients = s.clients.filter((q) => !removed.has(q.id));
  followEscort(s, c);

  updatePatron(s, c, dt, ev);
  updateFullTables(s, c, dt);
  updateTuto(s, c, dt, ev);

  const k = Math.min(1, dt / INCOME_SMOOTHING);
  s.stats.incomeRate += (incomeThisTick / dt - s.stats.incomeRate) * k;
  const kc = Math.min(1, dt / Math.max(dt, c.regles.horsLigne.lissage));
  s.stats.ramassageCaissiers += (staffCollectedThisTick / dt - s.stats.ramassageCaissiers) * kc;
  if (s.money < 0) s.money = 0;
  // pendant le tutoriel, le premier paquet de cartes est celui que donne le Parrain
  if (!s.tuto) checkMilestones(s, c, ev);
  checkFin(s, c, ev);
  return ev;
}

/** Visites régulières (cartes « Car de retraités », « Baleine apprivoisée ») : les clients arrivent un par un. */
function updateVisits(s: GameState, c: Content, dt: number, ev: SimEvent[]): void {
  for (const vis of modsOf(s, c).visites) {
    const t = (s.visites[vis.id] ?? vis.periode) - dt;
    if (t > 0) {
      s.visites[vis.id] = t;
      continue;
    }
    s.visites[vis.id] = vis.periode;
    for (let i = 0; i < vis.nombre; i++) s.fileArrivees.push(vis.client);
  }
  const q = (s.visites['_file'] ?? 0) - dt;
  // (tutoriel : pas plus de clients que permis, pour qu'il reste une place au tricheur)
  if (q <= 0 && s.fileArrivees.length && s.clients.length < tutoMaxClients(s, c)) {
    spawnClient(s, c, ev, s.fileArrivees.shift());
    s.visites['_file'] = 0.6;
  } else s.visites['_file'] = Math.max(0, q);
}

/** Depuis combien de temps chaque table a toutes ses places prises. */
function updateFullTables(s: GameState, c: Content, dt: number): void {
  const seated = new Map<number, number>();
  // parti se chercher un verre, il a toujours sa place
  for (const cl of s.clients)
    if ((cl.phase === 'joue' || cl.phase === 'boit' || cl.revient) && cl.seat && cl.seat.index < STANDING) seated.set(cl.seat.uid, (seated.get(cl.seat.uid) ?? 0) + 1);
  for (const e of s.equipment) {
    if (c.equipment[e.defId]?.categorie !== 'table') continue;
    e.pleinDepuis = (seated.get(e.uid) ?? 0) >= usablePlaces(s, c, e) ? e.pleinDepuis + dt : 0;
  }
}

/** Fait avancer la simulation d'une durée quelconque, par pas fixes. */
export function advance(s: GameState, c: Content, seconds: number): SimEvent[] {
  const ev: SimEvent[] = [];
  const n = Math.round(seconds / DT);
  for (let i = 0; i < n; i++) ev.push(...step(s, c));
  return ev;
}
