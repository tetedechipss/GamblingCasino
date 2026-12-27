// Joueur automatique pour l'équilibrage : joue comme un joueur attentif, avec une stratégie.
// Il ne triche pas : il passe par les mêmes commandes que l'interface (acheter, embaucher, choisir une carte…).
// Seule simplification : quand il « fait sa ronde » (toutes les `ronde` secondes, tant qu'il n'a pas l'employé
// qui s'en charge), il ramasse, répare et expulse d'un coup, comme s'il avait marché jusque-là.
import { chooseCard } from '../../src/sim/cards.ts';
import {
  buy,
  buyZone,
  collect,
  countOwned,
  dealerSpot,
  expel,
  fill,
  hire,
  hirePrice,
  barAServeurs,
  isCheating,
  levelMult,
  priceOf,
  repair,
  roomOf,
  staffCount,
  staffMax,
  staffUpgradePrice,
  step,
  tables,
  typeLevel,
  typeUpgradePrice,
  upgradeStaff,
  upgradeType,
  venueOf,
  zoneAvailable,
  zoneOwned,
  DT,
} from '../../src/sim/game.ts';
import { answerDemande, demandeDef } from '../../src/sim/mecaniques.ts';
import { lancerSpectacle, prixSpectacle, sceneOf, spectacleBloque, spectaclesDispo } from '../../src/sim/scene.ts';
import { buyNode, demenager, moveStatus, nodeState, traitOffer } from '../../src/sim/progression.ts';
import { random } from '../../src/sim/rng.ts';
import type { Content, EquipmentDef, FamilleCarte, GameState, SimEvent } from '../../src/sim/types.ts';
import { packedPlacement } from './packing.ts';
import { staffAvailable } from '../../src/sim/game.ts';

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
  /** Pour chaque lieu (par numéro) : arrivée, automatisation, prêt à partir, départ (secondes de jeu depuis le début). */
  lieux: Record<number, JalonsLieu>;
  /** Fin du voyage (dernier objectif) atteinte. */
  fin?: number;
}

export interface JalonsLieu {
  arrivee: number;
  automatise?: number;
  /** Salle assez remplie pour déménager (il ne manque plus que l'argent du bail). */
  rempli?: number;
  /** Revenu ($/s) à ce moment-là. */
  revenuRempli?: number;
  pret?: number;
  depart?: number;
  /** Plus long moment sans rien de payable à acheter ni de choix à faire (secondes). */
  attenteMax: number;
  /** Revenu ($/s) au moment du départ (ou à la fin). */
  revenu?: number;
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
  /** S'arrêter en arrivant dans ce lieu (numéro), ou à la fin du voyage. */
  jusquA?: number;
  /** Appelé toutes les 10 minutes de jeu (suivi d'une longue partie). */
  suivi?: (s: GameState) => void;
}

/** Améliore le dealer de plus bas niveau si l'argent dépasse `marge` fois le prix (un seul dealer à la fois, comme le joueur). */
function ameliorerDealer(s: GameState, c: Content, marge: number): void {
  const dealers = s.staff.filter((m) => c.staff[m.id]?.tache === 'distribuer').sort((a, b) => (a.niveau ?? 1) - (b.niveau ?? 1));
  for (const m of dealers) {
    const prix = staffUpgradePrice(s, c, m);
    if (Number.isFinite(prix) && s.money >= prix * marge) {
      upgradeStaff(s, c, m.uid);
      return;
    }
  }
}

/** Y a-t-il quelque chose de payable à acheter, ou un choix à faire ? (pour mesurer les moments creux) */
function quelqueChoseAFaire(s: GameState, c: Content): boolean {
  if (s.demande || s.offreCartes) return true;
  const v = venueOf(s, c);
  for (const d of Object.values(c.equipment))
    if (!d.deBase && d.lieux.includes(v.id) && priceOf(s, c, d.id) <= s.money && !(d.max && countOwned(s, d.id) >= d.max)) return true;
  for (const d of Object.values(c.staff)) {
    if (!staffAvailable(s, c, d)) continue;
    if (staffCount(s, d.id) < staffMax(s, c, d) && hirePrice(s, c, d.id) <= s.money) return true;
    if (s.staff.some((m) => m.id === d.id && staffUpgradePrice(s, c, m) <= s.money)) return true;
  }
  for (const z of v.zones) if (!zoneOwned(s, z) && zoneAvailable(s, c, z) && z.prix <= s.money) return true;
  for (const id of new Set(s.equipment.map((e) => e.defId))) if (typeUpgradePrice(s, c, id) <= s.money) return true;
  if (!spectacleBloque(s, c) && spectaclesDispo(s, c).some((sp) => prixSpectacle(s, c, sp) <= s.money)) return true;
  return false;
}

const AUTOMATION = ['caissier', 'bricoleur', 'serveur', 'videur'];

function isTable(def: EquipmentDef): boolean {
  return !!def.croupier;
}

/** Joue une partie. Renvoie les moments clés (secondes de jeu). */
export function jouer(s: GameState, c: Content, o: Options): { jalons: Jalons; state: GameState } {
  const p = PROFILS[o.strategie];
  const ronde = o.ronde ?? 15;
  const j: Jalons = { cartes: [], lieux: { [venueOf(s, c).numero]: { arrivee: s.time, attenteMax: 0 } } };
  let creux = 0;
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
      if (!has('videur')) for (const cl of [...s.clients]) if (isCheating(cl)) expel(s, c, cl, 'patron', ev);
    }
    if (i % 20 !== 0) continue; // décisions une fois par seconde
    if (o.suivi && i % 12000 === 0) o.suivi(s);
    s.patronKO = false; // évanoui après un jackpot : le joueur le fait bouger aussitôt
    const lieu = j.lieux[venueOf(s, c).numero]!;
    if (s.meta.fin && j.fin === undefined) {
      j.fin = s.meta.fin.temps;
      lieu.revenu = s.stats.incomeRate;
      if (!o.sansDemenager) break;
    }
    // moments creux : rien de payable, rien à choisir
    if (quelqueChoseAFaire(s, c)) creux = 0;
    else lieu.attenteMax = Math.max(lieu.attenteMax, ++creux);

    // Faveurs du parrain : il répond comme un joueur, un peu au hasard.
    const dem = demandeDef(s, c);
    if (dem && s.demande) {
      const f = dem.choix.findIndex((ch) => ch.faveur);
      answerDemande(s, c, random(hasard) < 0.7 && f >= 0 ? f : dem.defaut, ev);
    }
    // Spectacles (lieux 3 à 5, avec une scène) : un des spectacles au hasard, quand il est à l'aise.
    if (!spectacleBloque(s, c)) {
      const liste = spectaclesDispo(s, c);
      const sp = liste[Math.floor(random(hasard) * liste.length)];
      if (sp && s.money >= prixSpectacle(s, c, sp) * 3) lancerSpectacle(s, c, sp.id, ev);
    }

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
    {
      const premier = s.venueId === startVenue;
      if (premier && j.cavePleine === undefined && fill(s, c) >= v.remplissageDemenagement) j.cavePleine = t;
      const st = moveStatus(s, c);
      if (st.ok && premier && j.pretADemenager === undefined) j.pretADemenager = t;
      if (st.ok) lieu.pret ??= t;
      if (lieu.rempli === undefined && fill(s, c) >= v.remplissageDemenagement) {
        lieu.rempli = t;
        lieu.revenuRempli = s.stats.incomeRate;
      }
      if (st.ok && !o.sansDemenager) {
        const offre = traitOffer(s, c);
        const revenu = s.stats.incomeRate;
        const r = demenager(s, c, offre[0] ?? null);
        if (r.ok) {
          if (premier) j.demenagement = t;
          lieu.depart = t;
          lieu.revenu = revenu;
          s = r.state;
          const n = venueOf(s, c).numero;
          j.lieux[n] = { arrivee: s.time, attenteMax: 0 };
          creux = 0;
          // Réputation : les cases les moins chères d'abord
          for (let k = 0; k < 20; k++) {
            const n2 = Object.values(c.arbre)
              .filter((q) => nodeState(s, q) === 'achetable')
              .sort((a, b) => a.cout - b.cout)[0];
            if (!n2 || !buyNode(s, c, n2.id).ok) break;
          }
          if (o.stopApresDemenagement || (o.jusquA !== undefined && n >= o.jusquA)) break;
          continue;
        }
      }
    }

    // Le patron distribue à la première table sans croupier.
    const tbl = tables(s, c);
    const croupiers = staffCount(s, 'croupier');
    const libre = tbl.find((e) => !s.staff.some((q) => q.id === 'croupier' && q.targetUid === e.uid));
    const d = libre && dealerSpot(c, libre);
    // (pas pendant qu'il court voir un spectacle ou célèbre un mariage : le jeu le guide)
    if (d && !s.patronSpectacle && !s.patronMariage) s.player = { ...d };

    // Embauches.
    const tryHire = (id: string) => {
      const def = c.staff[id];
      if (!def || staffCount(s, id) >= staffMax(s, c, def) || s.money < hirePrice(s, c, id) || !hire(s, c, id).ok) return false;
      j.premierEmploye ??= t;
      if (id === 'croupier') j.premierCroupier ??= t;
      if (id === 'caissier') j.premierCaissier ??= t;
      return true;
    };
    const machines = s.equipment.filter((e) => c.equipment[e.defId]?.panneApres).length;
    if (croupiers < tbl.length && s.equipment.length >= 3) tryHire('croupier');
    if (!has('caissier') && s.equipment.length >= 4) tryHire('caissier');
    if (has('caissier') && !has('bricoleur') && machines >= 3) tryHire('bricoleur');
    if (has('caissier') && !has('serveur') && barAServeurs(s, c)) tryHire('serveur');
    if (has('caissier') && !has('videur') && (s.seen['tricheur-a-fausse-moustache'] ?? 0) > 0) tryHire('videur');
    // les serveurs n'existent que dans les derniers lieux
    const auto = AUTOMATION.every((id) => has(id) || !staffAvailable(s, c, c.staff[id]!)) && staffCount(s, 'croupier') >= tables(s, c).length;
    if (j.automatise === undefined && s.venueId === startVenue && auto) j.automatise = t;
    if (auto) lieu.automatise ??= t;
    ameliorerDealer(s, c, 4);

    // Une fois la salle assez remplie : on économise pour le bail, sauf achats vite remboursés.
    const st = moveStatus(s, c);
    const epargne = !!(st.next && fill(s, c) >= venueOf(s, c).remplissageDemenagement);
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
    // Le bar à serveurs (lieux 4 et 5) : dès que le caissier est là.
    const bar = Object.values(c.equipment).find((q) => q.boisson?.serveurs && q.lieux.includes(s.venueId));
    if (bar && !epargne && has('caissier') && !barAServeurs(s, c) && s.money >= priceOf(s, c, bar.id)) tryBuy(bar.id);
    // La scène (lieux 3 à 5) : quand il peut se la payer quatre fois.
    const scene = Object.values(c.equipment).find((q) => q.scene && q.lieux.includes(s.venueId));
    if (scene && !epargne && has('caissier') && !sceneOf(s, c) && s.money >= priceOf(s, c, scene.id) * 4) tryBuy(scene.id);
    const jeux: { def: EquipmentDef; prix: number; valeur: number; gain: number; niveau: boolean }[] = Object.values(c.equipment)
      .filter((def) => def.lieux.includes(s.venueId) && def.categorie !== 'deco')
      // une table de plus ne rapporte que si quelqu'un peut la tenir
      .filter((def) => !isTable(def) || croupiers + 1 >= tbl.length)
      .map((def) => {
        const cout = priceOf(s, c, def.id) + (isTable(def) && tbl.length > 0 ? hirePrice(s, c, 'croupier') : 0);
        const poids = isTable(def) ? p.table : p.machine;
        const gain = def.revenuParPlace * def.places.length * levelMult(c, typeLevel(s, def.id));
        return { def, prix: priceOf(s, c, def.id), valeur: (gain * poids) / cout, gain, niveau: false };
      });
    // Améliorer un type de jeu déjà posé (tous ses exemplaires gagnent un niveau).
    for (const id of new Set(s.equipment.map((e) => e.defId))) {
      const def = c.equipment[id]!;
      const prix = typeUpgradePrice(s, c, id);
      if (!Number.isFinite(prix) || (isTable(def) && croupiers < tbl.length)) continue;
      const poids = isTable(def) ? p.table : p.machine;
      const gain = def.revenuParPlace * def.places.length * countOwned(s, id) * (c.paliers.jeux[typeLevel(s, id) - 1]?.bonus ?? 0);
      jeux.push({ def, prix, valeur: (gain * poids) / prix, gain, niveau: true });
    }
    jeux.sort((a, b) => b.valeur - a.valeur);
    // Pendant l'épargne : seulement ce qui se rembourse avant le moment où le bail serait payé.
    const total = s.equipment.reduce((a, e) => {
      const d = c.equipment[e.defId];
      return a + (d && d.categorie !== 'deco' ? d.revenuParPlace * d.places.length * levelMult(c, e.level) : 0);
    }, 0);
    const rembourse = (g: { prix: number; gain: number }) => {
      if (!epargne) return true;
      const revenu = Math.max(1e-9, s.stats.incomeRate);
      const gainParSeconde = (revenu * g.gain) / Math.max(1e-9, total);
      const resteAvantBail = Math.max(0, st.bail - (s.money - g.prix)) / revenu;
      return g.prix / gainParSeconde < resteAvantBail;
    };
    let bought = false;
    let blocked = true;
    const meilleure = jeux[0]?.valeur ?? 0;
    for (const g of jeux) {
      if (!rembourse(g)) continue;
      if (s.money < g.prix) {
        blocked = false; // trop cher pour l'instant
        // on économise pour lui, sauf si un jeu moins cher rapporte presque autant
        if (g.valeur < meilleure * 0.5) break;
        continue;
      }
      if (g.valeur < meilleure * 0.5 && !blocked) break;
      if (g.niveau ? upgradeType(s, c, g.def.id).ok : tryBuy(g.def.id)) {
        bought = true;
        blocked = false;
        break;
      }
    }
    if (bought || epargne) continue;

    // Plus de place : une cave voisine, ou boucher les trous avec des plantes pour atteindre le remplissage.
    if (blocked) {
      const owned = v.zones.filter((z) => z.prix > 0 && zoneOwned(s, z)).length;
      const z = v.zones.filter((q) => !zoneOwned(s, q) && zoneAvailable(s, c, q)).sort((a, b) => a.prix - b.prix)[0];
      if (z && owned < p.zones + (v.numero >= 3 ? 1 : 0)) {
        if (s.money >= z.prix) buyZone(s, c, z.id);
        continue;
      }
      const deco = Object.values(c.equipment)
        // les tapis ne remplissent rien
        .filter((def) => def.categorie === 'deco' && !def.couche && !def.deBase && def.lieux.includes(s.venueId) && (def.aura?.patience ?? 0) >= 0)
        .sort((a, b) => priceOf(s, c, a.id) - priceOf(s, c, b.id));
      for (const def of deco) if (s.money >= priceOf(s, c, def.id) && tryBuy(def.id)) break;
      continue;
    }
    // Stratégie « déco » : une décoration de chaque quand on est à l'aise.
    if (p.deco)
      for (const def of Object.values(c.equipment))
        if (
          def.categorie === 'deco' &&
          !def.deBase &&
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
