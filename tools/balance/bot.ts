// Joueur automatique pour l'équilibrage : joue comme un joueur attentif, avec une stratégie.
// Il ne triche pas : il passe par les mêmes commandes que l'interface (acheter, embaucher, choisir une carte…).
// Seule simplification : quand il « fait sa ronde » (toutes les `ronde` secondes, tant qu'il n'a pas l'employé
// qui s'en charge), il ramasse, répare, sert et expulse d'un coup, comme s'il avait marché jusque-là.
import { chooseCard } from '../../src/sim/cards.ts';
import {
  buy,
  buyZone,
  collect,
  dealerSpot,
  expel,
  fill,
  hire,
  hirePrice,
  isCheating,
  isThirsty,
  priceOf,
  repair,
  roomOf,
  serve,
  staffCount,
  staffMax,
  staffUpgradePrice,
  step,
  tables,
  upgradeStaff,
  venueOf,
  zoneAvailable,
  zoneOwned,
  DT,
} from '../../src/sim/game.ts';
import { demenager, moveStatus, traitOffer } from '../../src/sim/progression.ts';
import { random } from '../../src/sim/rng.ts';
import type { Content, EquipmentDef, FamilleCarte, GameState, SimEvent } from '../../src/sim/types.ts';
import { packedPlacement } from './packing.ts';

export type Strategie = 'equilibre' | 'machines' | 'tables' | 'deco' | 'hasard';

export interface Profil {
  /** Poids des jeux dans les achats. */
  machine: number;
  table: number;
  /** Achète de la décoration (une de chaque) quand il est à l'aise. */
  deco: boolean;
  /** Nombre de caves voisines achetées au plus. */
  zones: number;
  /** Familles de cartes préférées (sinon : la plus rare). */
  familles: FamilleCarte[];
}

export const PROFILS: Record<Strategie, Profil> = {
  equilibre: { machine: 1, table: 1, deco: false, zones: 1, familles: [] },
  machines: { machine: 2, table: 0.5, deco: false, zones: 1, familles: ['machines', 'foule'] },
  tables: { machine: 0.6, table: 2, deco: false, zones: 2, familles: ['tables', 'patron'] },
  deco: { machine: 1, table: 1, deco: true, zones: 1, familles: ['luxe', 'foule'] },
  hasard: { machine: 1, table: 1, deco: false, zones: 1, familles: [] },
};

export interface Jalons {
  premierAchat?: number;
  premierEmploye?: number;
  premierCroupier?: number;
  premierCaissier?: number;
  automatise?: number;
  cavePleine?: number;
  pretADemenager?: number;
  demenagement?: number;
  /** Cartes choisies, dans l'ordre. */
  cartes: string[];
}

export interface Options {
  strategie: Strategie;
  /** Durée maximale (secondes). */
  duree: number;
  /** Secondes entre deux rondes du patron. */
  ronde?: number;
  /** S'arrêter après le premier déménagement. */
  stopApresDemenagement?: boolean;
  /** Ne jamais déménager (mesure des cartes). */
  sansDemenager?: boolean;
}

const AUTOMATION = ['caissier', 'bricoleur', 'serveur', 'videur'];

function isTable(def: EquipmentDef): boolean {
  return !!def.croupier;
}

/** Joue une partie. Renvoie les moments clés (secondes de jeu). */
export function jouer(s: GameState, c: Content, o: Options): { jalons: Jalons; state: GameState } {
  const p = PROFILS[o.strategie];
  const ronde = o.ronde ?? 15;
  const j: Jalons = { cartes: [] };
  let nextRonde = ronde;
  const noSpot = new Set<string>();
  const startVenue = s.venueId;
  const steps = Math.round(o.duree / DT);
  const hasard = { rng: (s.rng ^ 0x5bd1e995) | 0 }; // tirages du joueur (séparés de ceux du jeu)
  const ev: SimEvent[] = [];
  for (let i = 0; i < steps; i++) {
    step(s, c);
    const t = s.time;
    const has = (id: string) => staffCount(s, id) > 0;

    // La ronde du patron : ce que ses employés ne font pas encore.
    if (t >= nextRonde) {
      nextRonde += ronde;
      if (!has('caissier')) for (const e of s.equipment) collect(s, c, e.uid, 'patron');
      if (!has('bricoleur')) for (const e of s.equipment) if (e.panne) repair(s, e, 'patron', ev);
      if (!has('serveur')) for (const cl of s.clients) if (isThirsty(cl)) serve(s, c, cl, 'patron', ev);
      if (!has('videur')) for (const cl of [...s.clients]) if (isCheating(cl)) expel(s, c, cl, 'patron', ev);
    }
    if (i % 20 !== 0) continue; // décisions une fois par seconde
    s.patronKO = false; // évanoui après un jackpot : le joueur le fait bouger aussitôt

    // Cartes bonus : selon la stratégie (ou au hasard).
    while (s.offreCartes) {
      const offre = s.offreCartes;
      let id = offre[Math.floor(random(hasard) * offre.length)]!;
      if (o.strategie !== 'hasard') {
        const rang = { legendaire: 4, epique: 3, rare: 2, commun: 1 } as const;
        const score = (k: string) => {
          const d = c.cartes[k]!;
          return (p.familles.includes(d.famille) ? 10 : 0) + rang[d.rarete];
        };
        id = [...offre].sort((a, b) => score(b) - score(a))[0]!;
      }
      if (!chooseCard(s, c, id).ok) break;
      j.cartes.push(id);
    }

    // Déménagement.
    const v = venueOf(s, c);
    if (s.venueId === startVenue) {
      if (j.cavePleine === undefined && fill(s, c) >= v.remplissageDemenagement) j.cavePleine = t;
      const st = moveStatus(s, c);
      if (st.ok && j.pretADemenager === undefined) j.pretADemenager = t;
      if (st.ok && !o.sansDemenager) {
        const offre = traitOffer(s, c);
        const r = demenager(s, c, offre[0] ?? null);
        if (r.ok) {
          j.demenagement = t;
          s = r.state;
          if (o.stopApresDemenagement) break;
          continue;
        }
      }
    }

    // Le patron distribue à la première table sans croupier.
    const tbl = tables(s, c);
    const croupiers = staffCount(s, 'croupier');
    const libre = tbl.find((e) => !s.staff.some((q) => q.id === 'croupier' && q.targetUid === e.uid));
    const d = libre && dealerSpot(c, libre);
    if (d) s.player = { ...d };

    // Embauches.
    const tryHire = (id: string) => {
      const def = c.staff[id];
      if (!def || staffCount(s, id) >= staffMax(s, c, def) || s.money < hirePrice(s, c, id) || !hire(s, c, id).ok) return false;
      j.premierEmploye ??= t;
      if (id === 'croupier') j.premierCroupier ??= t;
      if (id === 'caissier') j.premierCaissier ??= t;
      return true;
    };
    const machines = s.equipment.filter((e) => e.defId === 'machine-a-sous').length;
    if (croupiers < tbl.length && s.equipment.length >= 3) tryHire('croupier');
    if (!has('caissier') && s.equipment.length >= 4) tryHire('caissier');
    if (has('caissier') && !has('bricoleur') && machines >= 3) tryHire('bricoleur');
    if (has('caissier') && !has('serveur') && s.equipment.length >= 6) tryHire('serveur');
    if (has('caissier') && !has('videur') && (s.seen['tricheur-a-fausse-moustache'] ?? 0) > 0) tryHire('videur');
    if (
      j.automatise === undefined &&
      s.venueId === startVenue &&
      AUTOMATION.every(has) &&
      staffCount(s, 'croupier') >= tables(s, c).length
    )
      j.automatise = t;
    for (const id of ['caissier', 'croupier', 'bricoleur', 'serveur'])
      if (has(id) && s.money >= staffUpgradePrice(s, c, id) * 4) upgradeStaff(s, c, id);

    // Une fois la salle assez remplie : on économise pour le bail.
    const st = moveStatus(s, c);
    if (st.next && st.fillOk) continue;
    // Économise pour le premier employé une fois quelques machines posées.
    if (!s.staff.length && s.equipment.length >= 3) continue;

    // Achats : le jeu qui rapporte le plus pour son prix, selon la stratégie.
    const room = roomOf(s, c);
    const tryBuy = (defId: string): boolean => {
      const key = `${defId}|${s.equipment.length}|${s.zones.length}`;
      if (noSpot.has(key)) return false;
      const spot = packedPlacement(c, room, s.equipment, defId);
      if (!spot) {
        noSpot.add(key);
        return false;
      }
      if (!buy(s, c, spot).ok) return false;
      j.premierAchat ??= t;
      return true;
    };
    const jeux = Object.values(c.equipment)
      .filter((def) => def.lieux.includes(s.venueId) && def.categorie !== 'deco')
      // une table de plus ne rapporte que si quelqu'un peut la tenir
      .filter((def) => !isTable(def) || croupiers + 1 >= tbl.length)
      .map((def) => {
        const cout = priceOf(s, c, def.id) + (isTable(def) && tbl.length > 0 ? hirePrice(s, c, 'croupier') : 0);
        const poids = isTable(def) ? p.table : p.machine;
        return { def, prix: priceOf(s, c, def.id), valeur: (def.revenuParPlace * def.places.length * poids) / cout };
      })
      .sort((a, b) => b.valeur - a.valeur);
    let bought = false;
    let blocked = true;
    const meilleure = jeux[0]?.valeur ?? 0;
    for (const g of jeux) {
      if (s.money < g.prix) {
        blocked = false; // trop cher pour l'instant
        // on économise pour lui, sauf si un jeu moins cher rapporte presque autant
        if (g.valeur < meilleure * 0.5) break;
        continue;
      }
      if (g.valeur < meilleure * 0.5 && !blocked) break;
      if (tryBuy(g.def.id)) {
        bought = true;
        blocked = false;
        break;
      }
    }
    if (bought) continue;

    // Plus de place : une cave voisine, ou boucher les trous avec des plantes pour atteindre le remplissage.
    if (blocked) {
      const owned = v.zones.filter((z) => z.prix > 0 && zoneOwned(s, z)).length;
      const z = v.zones.filter((q) => !zoneOwned(s, q) && zoneAvailable(s, c, q)).sort((a, b) => a.prix - b.prix)[0];
      if (z && owned < p.zones) {
        if (s.money >= z.prix) buyZone(s, c, z.id);
        continue;
      }
      const deco = Object.values(c.equipment)
        .filter((def) => def.categorie === 'deco' && def.lieux.includes(s.venueId) && (def.aura?.patience ?? 0) >= 0)
        .sort((a, b) => priceOf(s, c, a.id) - priceOf(s, c, b.id));
      for (const def of deco) if (s.money >= priceOf(s, c, def.id) && tryBuy(def.id)) break;
      continue;
    }
    // Stratégie « déco » : une décoration de chaque quand on est à l'aise.
    if (p.deco)
      for (const def of Object.values(c.equipment))
        if (
          def.categorie === 'deco' &&
          def.lieux.includes(s.venueId) &&
          (def.aura?.patience ?? 0) >= 0 &&
          !s.equipment.some((e) => e.defId === def.id) &&
          s.money >= priceOf(s, c, def.id) * 3
        ) {
          tryBuy(def.id);
          break;
        }
  }
  return { jalons: j, state: s };
}
