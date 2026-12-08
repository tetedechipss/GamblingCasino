// Progression d'un lieu à l'autre : déménagement, Réputation et son arbre, traits de patron.
// Tout ce qui survit au déménagement est dans `s.meta` (et la collection `s.seen`).
import { checkObjectives, createGame, fill, hireFree, venueOf } from './game.ts';
import { modsOf } from './mods.ts';
import { random } from './rng.ts';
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
  const pool = Object.keys(c.traits).filter((id) => !s.meta.traits.includes(id));
  const out: string[] = [];
  while (out.length < 3 && pool.length) out.push(pool.splice(Math.floor(random(s) * pool.length), 1)[0]!);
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
  };
  const m = modsOf(n, c);
  n.money = st.next.argentDepart + Math.round(m.argentDepart * st.next.multiplicateur);
  for (const id of m.employesOfferts) hireFree(n, c, id);
  checkObjectives(n, c, ev);
  return { ok: true, state: n };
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
      s.meta.arbre[id] = nodeLevel(s, id) + 1;
      // un employé offert arrive tout de suite dans le lieu actuel aussi
      for (const e of n.effets) if (e.code === 'employe-offert') hireFree(s, c, e.employe);
      return { ok: true };
  }
}
