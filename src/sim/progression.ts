// Progression d'un lieu à l'autre : déménagement, Réputation et son arbre, traits de patron.
// Tout ce qui survit au déménagement est dans `s.meta` (et la collection `s.seen`).
import { checkObjectives, createGame, fill, hireFree, venueOf } from './game.ts';
import { modsOf } from './mods.ts';
import { drawWeighted } from './cards.ts';
import type { Content, GameState, NoeudDef, SimEvent, VenueDef } from './types.ts';

type Result = { ok: true } | { ok: false; reason: string };

/** Le lieu suivant (numéro + 1), ou null si on est au dernier lieu prévu. */
export function nextVenue(s: GameState, c: Content): VenueDef | null {
  const n = venueOf(s, c).numero;
  return Object.values(c.venues).find((v) => v.numero === n + 1) ?? null;
}

/** Réputation gagnée en quittant le lieu actuel : grandit avec l'argent gagné ici (racine carrée). */
export function reputationGain(s: GameState, c: Content): number {
  const r = c.regles.reputation;
  const mult = venueOf(s, c).multiplicateur;
  return Math.round(r.base + Math.sqrt(Math.max(0, s.stats.totalEarned) / (r.unite * mult)));
}

export interface MoveStatus {
  next: VenueDef | null;
  fill: number;
  fillNeeded: number;
  bail: number;
  fillOk: boolean;
  moneyOk: boolean;
  ok: boolean;
  reputation: number;
}

export function moveStatus(s: GameState, c: Content): MoveStatus {
  const v = venueOf(s, c);
  const next = nextVenue(s, c);
  const f = fill(s, c);
  const bail = next?.bail ?? 0;
  const fillOk = f >= v.remplissageDemenagement - 1e-9;
  const moneyOk = s.money >= bail;
  return { next, fill: f, fillNeeded: v.remplissageDemenagement, bail, fillOk, moneyOk, ok: !!next && fillOk && moneyOk, reputation: reputationGain(s, c) };
}

/** Prépare (une seule fois) les 3 traits de patron proposés pour le prochain déménagement. */
export function traitOffer(s: GameState, c: Content): string[] {
  if (s.meta.offreTraits) return s.meta.offreTraits;
  const pool = Object.values(c.traits).filter((t) => !s.meta.traits.includes(t.id));
  const out = drawWeighted(s, c, pool, 3).map((t) => t.id);
  s.meta.offreTraits = out;
  return out;
}

/**
 * Déménage : renvoie la nouvelle partie (nouveau lieu). On perd argent, équipements et employés ;
 * on garde la collection, les cartes bonus (et les paquets pas encore ouverts), la Réputation (+ celle gagnée ici),
 * l'arbre, les traits (+ celui choisi).
 */
export function demenager(s: GameState, c: Content, traitId: string | null, ev: SimEvent[] = []): { ok: true; state: GameState } | { ok: false; reason: string } {
  const st = moveStatus(s, c);
  if (!st.next) return { ok: false, reason: 'Pas encore de lieu suivant' };
  if (!st.fillOk) return { ok: false, reason: `Salle remplie à ${Math.floor(st.fill * 100)} % (il faut ${Math.round(st.fillNeeded * 100)} %)` };
  if (!st.moneyOk) return { ok: false, reason: `Il faut ${st.bail} $ pour le bail` };
  const offer = traitOffer(s, c);
  if (offer.length && (!traitId || !offer.includes(traitId))) return { ok: false, reason: 'Choisis un trait de patron' };
  const n = createGame(c, s.rng, st.next.id);
  n.time = s.time;
  n.nextUid = Math.max(n.nextUid, s.nextUid);
  n.seen = { ...s.seen };
  n.objectiveIndex = s.objectiveIndex;
  n.cartes = [...s.cartes];
  n.offreCartes = s.offreCartes ? [...s.offreCartes] : null;
  n.cartesEnAttente = s.cartesEnAttente;
  n.meta = {
    ...s.meta,
    reputation: s.meta.reputation + st.reputation,
    reputationTotale: s.meta.reputationTotale + st.reputation,
    arbre: { ...s.meta.arbre },
    traits: traitId ? [...s.meta.traits, traitId] : [...s.meta.traits],
    offreTraits: null,
    demenagements: s.meta.demenagements + 1,
    arriveeLieu: s.time,
    historique: [...s.meta.historique, { lieu: s.venueId, duree: s.time - s.meta.arriveeLieu, gagne: s.stats.totalEarned }],
    totaux: addTotaux(s.meta.totaux, s.stats),
    gerant: { ...s.meta.gerant, priorites: [...s.meta.gerant.priorites], actives: { ...s.meta.gerant.actives } },
  };
  const m = modsOf(n, c);
  n.money = st.next.argentDepart + Math.round(m.argentDepart * st.next.multiplicateur);
  for (const id of m.employesOfferts) hireFree(n, c, id);
  checkObjectives(n, c, ev);
  return { ok: true, state: n };
}

/**
 * Arrivée directe dans un lieu, sans conditions (menu de test, équilibrage lieu par lieu) :
 * on garde la collection, les cartes, la Réputation et les traits, comme un vrai déménagement.
 */
export function arriverDirectement(s: GameState, c: Content, venueId: string): GameState {
  const v = c.venues[venueId];
  if (!v) throw new Error(`Lieu inconnu : ${venueId}`);
  const n = createGame(c, s.rng, venueId);
  n.time = s.time;
  n.nextUid = Math.max(n.nextUid, s.nextUid);
  n.seen = { ...s.seen };
  n.cartes = [...s.cartes];
  n.meta = {
    ...s.meta,
    arbre: { ...s.meta.arbre },
    traits: [...s.meta.traits],
    offreTraits: null,
    arriveeLieu: s.time,
    totaux: addTotaux(s.meta.totaux, s.stats),
  };
  // objectifs : on reprend à celui qui suit l'arrivée dans ce lieu
  const i = c.objectives.findIndex((o) => o.type === 'lieu' && o.cible === v.numero);
  n.objectiveIndex = i >= 0 ? i + 1 : s.objectiveIndex;
  const m = modsOf(n, c);
  n.money = v.argentDepart + Math.round(m.argentDepart * v.multiplicateur);
  for (const id of m.employesOfferts) hireFree(n, c, id);
  checkObjectives(n, c, []);
  return n;
}

/** Additionne les statistiques d'un lieu aux totaux des lieux précédents. */
export function addTotaux(totaux: Record<string, number>, stats: GameState['stats']): Record<string, number> {
  const out = { ...totaux };
  for (const [k, v] of Object.entries(stats)) if (typeof v === 'number' && k !== 'incomeRate' && k !== 'ramassageCaissiers') out[k] = (out[k] ?? 0) + v;
  return out;
}

/** Statistiques de tout le voyage : lieux quittés + lieu actuel. */
export function totauxVoyage(s: GameState): Record<string, number> {
  return addTotaux(s.meta.totaux, s.stats);
}

// ---------- Arbre de Réputation ----------

export function nodeLevel(s: GameState, id: string): number {
  return s.meta.arbre[id] ?? 0;
}

export type NodeState = 'max' | 'achetable' | 'trop-cher' | 'bloque';

export function nodeState(s: GameState, n: NoeudDef): NodeState {
  if (nodeLevel(s, n.id) >= n.niveaux) return 'max';
  if (n.requis && nodeLevel(s, n.requis) < 1) return 'bloque';
  return s.meta.reputation >= n.cout ? 'achetable' : 'trop-cher';
}

export function buyNode(s: GameState, c: Content, id: string): Result {
  const n = c.arbre[id];
  if (!n) return { ok: false, reason: 'Case inconnue' };
  switch (nodeState(s, n)) {
    case 'max':
      return { ok: false, reason: 'Niveau maximum' };
    case 'bloque':
      return { ok: false, reason: `Il faut d’abord « ${c.arbre[n.requis!]?.nom ?? n.requis} »` };
    case 'trop-cher':
      return { ok: false, reason: 'Pas assez de Réputation' };
    case 'achetable':
      s.meta.reputation -= n.cout;
      // nouvel objet (pas de modification sur place) : les effets en cache voient le changement (mods.ts)
      s.meta.arbre = { ...s.meta.arbre, [id]: nodeLevel(s, id) + 1 };
      // un employé offert arrive tout de suite dans le lieu actuel aussi
      for (const e of n.effets) if (e.code === 'employe-offert') hireFree(s, c, e.employe);
      return { ok: true };
  }
}
