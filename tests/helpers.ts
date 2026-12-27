import { loadContent } from '../src/content/index.ts';
import { prepareEquipment } from '../src/sim/content.ts';
import {
  advance,
  buy,
  collect,
  createGame,
  dealerSpot,
  fill,
  hire,
  hirePrice,
  priceOf,
  roomOf,
  staffCount,
  staffUpgradePrice,
  step,
  tables,
  upgradeStaff,
  venueOf,
  DT,
} from '../src/sim/game.ts';
import type { Content, EquipmentDef, GameState } from '../src/sim/types.ts';
import { packedPlacement } from '../tools/balance/packing.ts';
import objetsEssai from './objets-essai.json' with { type: 'json' };

/** Le vrai contenu du jeu (lieux tels que le joueur les voit). */
export const vraiContenu: Content = loadContent();

/**
 * Cave d'essai pour les tests de mécanique (placement, chemins, clients, cartes…) : l'ancienne cave de 20 × 13 cases,
 * avec 5 caves voisines. Les tests ne dépendent ainsi pas du dessin des lieux, qui change d'un lot à l'autre.
 * Les tests qui vérifient les vrais lieux utilisent `vraiContenu`.
 */
const CAVE_ESSAI = {
  largeur: 20,
  hauteur: 13,
  entree: 9,
  allees: [[9, 12], [9, 11]] as [number, number][],
  zones: [
    { id: 'cave', nom: 'La cave', description: '', x: 5, y: 6, largeur: 10, hauteur: 7, prix: 0 },
    { id: 'cellier', nom: 'Le cellier', description: '', x: 0, y: 6, largeur: 5, hauteur: 7, prix: 250 },
    { id: 'chaufferie', nom: 'La chaufferie', description: '', x: 15, y: 6, largeur: 5, hauteur: 7, prix: 500 },
    { id: 'cave-a-vin', nom: 'La cave à vin', description: '', x: 5, y: 0, largeur: 10, hauteur: 6, prix: 900 },
    { id: 'reserve', nom: 'La réserve', description: '', x: 0, y: 0, largeur: 5, hauteur: 6, prix: 1500 },
    { id: 'galerie', nom: 'La galerie', description: '', x: 15, y: 0, largeur: 5, hauteur: 6, prix: 2500 },
  ],
  equipementsDepart: [{ id: 'blackjack', x: 16, y: 13, rot: 0 as const }],
};

/**
 * Jeux et décorations des tests de mécanique, aux valeurs figées (objets-essai.json), à la place des objets propres
 * à la vraie cave : les tests ne changent pas quand le catalogue change.
 */
const equipementsEssai: Content['equipment'] = Object.fromEntries(
  Object.entries(vraiContenu.equipment).map(([id, d]) => [id, { ...d, lieux: d.lieux.filter((l) => l !== 'cave') }]),
);
for (const d of objetsEssai as unknown as EquipmentDef[])
  equipementsEssai[d.id] = prepareEquipment({ ...d, lieux: ['cave', 'petite-ville', 'ville-mafieuse', 'las-vegas'] });

/** Contenu des tests de mécanique : le vrai contenu, avec la cave d'essai à la place de la cave. */
export const content: Content = {
  ...vraiContenu,
  equipment: equipementsEssai,
  venues: { ...vraiContenu.venues, cave: { ...vraiContenu.venues['cave']!, ...CAVE_ESSAI } },
};
/** Part de la cave à remplir avant de pouvoir déménager (venues.json). */
export const FILL_GOAL = content.venues['cave']!.remplissageDemenagement;

export function newGame(seed = 42): GameState {
  return createGame(content, seed);
}

/** Employés nécessaires pour que la cave tourne toute seule (en plus d'un croupier par table). */
export const AUTOMATION = ['caissier', 'bricoleur', 'videur'];

export interface Milestones {
  firstPurchase?: number;
  firstStaff?: number;
  firstCroupier?: number;
  fullyAutomated?: number;
  fillGoal?: number;
}

/**
 * Joueur automatique simple :
 * - tant qu'une table n'a pas de croupier, le patron distribue derrière elle (et ramasse sa pile) ;
 * - toutes les `collectEvery` secondes il fait le tour des machines (tant qu'il n'a pas de caissier) ;
 * - il achète ce qui rapporte le plus, embauche un croupier par table et un caissier.
 */
export function autoPlay(s: GameState, seconds: number, collectEvery = 15): Milestones {
  const c = content;
  const m: Milestones = {};
  let nextCollect = collectEvery;
  const noSpot = new Set<string>();
  const steps = Math.round(seconds / DT);
  for (let i = 0; i < steps; i++) {
    step(s, c);
    const t = s.time;
    const cashier = staffCount(s, 'caissier') > 0;
    if (!cashier && t >= nextCollect) {
      nextCollect += collectEvery;
      for (const e of s.equipment) collect(s, c, e.uid, 'patron');
    }
    if (i % 20 !== 0) continue;
    if (m.fillGoal === undefined && fill(s, c) >= FILL_GOAL) m.fillGoal = t;

    // Évanoui après un jackpot : le joueur le fait bouger aussitôt que possible.
    if (!s.patronJackpot) s.patronKO = false;
    // Le patron se place derrière la première table sans croupier.
    const croupiers = staffCount(s, 'croupier');
    const tbl = tables(s, c);
    const uncovered = tbl.find((e) => !s.staff.some((q) => q.id === 'croupier' && q.targetUid === e.uid));
    const d = uncovered && dealerSpot(c, uncovered);
    if (d) s.player = { ...d };

    // Embauches : un croupier pour chaque table au-delà de celle que tient le patron, puis le caissier.
    const tryHire = (id: string) => {
      if (s.money < hirePrice(s, c, id) || !hire(s, c, id).ok) return false;
      m.firstStaff ??= t;
      if (id === 'croupier') m.firstCroupier ??= t;
      return true;
    };
    if (croupiers < tbl.length && s.equipment.length >= 3) tryHire('croupier');
    if (!cashier && croupiers >= 1 && s.equipment.length >= 4) tryHire('caissier');
    if (cashier && !staffCount(s, 'bricoleur')) tryHire('bricoleur');
    if (staffCount(s, 'bricoleur') && !staffCount(s, 'videur')) tryHire('videur');
    if (m.fullyAutomated === undefined && AUTOMATION.every((id) => staffCount(s, id) > 0) && staffCount(s, 'croupier') >= tbl.length) m.fullyAutomated = t;
    // un seul dealer à la fois : le moins amélioré d'abord
    for (const d of s.staff.filter((q) => q.id === 'croupier').sort((a, b) => (a.niveau ?? 1) - (b.niveau ?? 1))) {
      const prix = staffUpgradePrice(s, c, d);
      if (Number.isFinite(prix) && s.money >= prix * 3) {
        upgradeStaff(s, c, d.uid);
        break;
      }
    }

    // Économise pour le premier employé une fois quelques machines posées.
    if (!s.staff.length && s.equipment.length >= 3) continue;
    const v = venueOf(s, c);
    const options = Object.values(c.equipment)
      .filter((def) => def.lieux.includes(v.id))
      // une table de plus ne rapporte que si quelqu'un peut la tenir
      .filter((def) => !def.croupier || croupiers + 1 >= tbl.length)
      .map((def) => ({ def, price: priceOf(s, c, def.id), value: (def.revenuParPlace * def.places.length) / priceOf(s, c, def.id) }))
      .sort((a, b) => b.value - a.value);
    for (const o of options) {
      if (s.money < o.price) continue;
      // inutile de chercher encore une place si rien n'a changé depuis le dernier échec
      const key = `${o.def.id}|${s.equipment.length}|${s.zones.length}`;
      if (noSpot.has(key)) continue;
      const spot = packedPlacement(c, roomOf(s, c), s.equipment, o.def.id);
      if (!spot) {
        noSpot.add(key);
        continue;
      }
      if (buy(s, c, spot).ok) {
        m.firstPurchase ??= t;
        break;
      }
    }
  }
  return m;
}

export { advance };
