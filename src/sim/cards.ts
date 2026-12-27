// Cartes bonus : à chaque palier de gains dans un lieu, on choisit 1 carte parmi 3 (gratuites, tirées au hasard).
import { modsOf } from './mods.ts';
import { random } from './rng.ts';
import type { CarteDef, Content, GameState, RareteCarte, SimEvent } from './types.ts';

/** Poids d'une rareté au tirage : selon la salle (de moins en moins rare) et la chance (cartes, traits). */
export function rarityWeight(s: GameState, c: Content, r: RareteCarte): number {
  const k = c.regles.cartes;
  const salle = c.venues[s.venueId]?.numero ?? 1;
  const w = (k.poids[r] ?? 1) + (k.bonusParSalle[r] ?? 0) * (salle - 1);
  // la chance profite d'autant plus que la carte est rare
  const puissance = { commun: 0, rare: 0.5, epique: 1, legendaire: 1.5 }[r];
  return w * Math.pow(modsOf(s, c).chance, puissance);
}

/**
 * Tire `n` éléments différents selon le poids de leur rareté.
 * `groupe` : deux éléments du même groupe ne sortent jamais ensemble (les versions d'une même carte).
 */
export function drawWeighted<T extends { rarete?: RareteCarte }>(s: GameState, c: Content, pool: T[], n: number, groupe?: (t: T) => string): T[] {
  let left = [...pool];
  const out: T[] = [];
  while (out.length < n && left.length) {
    const w = (k: T) => rarityWeight(s, c, k.rarete ?? 'commun');
    const total = left.reduce((a, k) => a + w(k), 0);
    let r = random(s) * total;
    let i = 0;
    for (; i < left.length - 1; i++) {
      r -= w(left[i]!);
      if (r < 0) break;
    }
    const tire = left[i]!;
    out.push(tire);
    const g = groupe?.(tire);
    left = g === undefined ? left.filter((_, j) => j !== i) : left.filter((k) => groupe!(k) !== g);
  }
  return out;
}

/** Chance (0 à 1) qu'une carte tirée soit de cette rareté, avec les cartes encore possibles. */
export function rarityChance(s: GameState, c: Content, r: RareteCarte): number {
  const pool = cardPool(s, c);
  const total = pool.reduce((a, k) => a + rarityWeight(s, c, k.rarete), 0);
  const mine = pool.filter((k) => k.rarete === r).reduce((a, k) => a + rarityWeight(s, c, k.rarete), 0);
  return total > 0 ? mine / total : 0;
}

/** Numéro (1 à 5) du lieu où l'on joue. */
function numeroLieu(s: GameState, c: Content): number {
  return c.venues[s.venueId]?.numero ?? 1;
}

/**
 * Cartes qu'on peut encore proposer : pas déjà prises, pas réservées pour plus tard, et qui servent dans ce lieu
 * (les cartes de serveurs ou de spectacles ne sortent pas là où il n'y a ni serveurs ni scène : `lieuMin`).
 * Une version déjà prise ne revient pas, mais les autres versions de la même carte restent possibles.
 */
export function cardPool(s: GameState, c: Content): CarteDef[] {
  const salle = numeroLieu(s, c);
  return Object.values(c.cartes).filter((k) => k.actif !== false && k.lieuMin <= salle && !s.cartes.includes(k.id));
}

/** Tire `n` cartes différentes (jamais deux versions de la même carte), selon les chances de chaque rareté. */
export function drawCards(s: GameState, c: Content, n: number): string[] {
  return drawWeighted(s, c, cardPool(s, c), n, (k) => k.serie).map((k) => k.id);
}

/** Nombre de cartes proposées à chaque choix. */
export function choiceCount(s: GameState, c: Content): number {
  return Math.max(1, c.regles.cartes.choix + modsOf(s, c).choixCartes);
}

function offer(s: GameState, c: Content, ev: SimEvent[]): void {
  const cards = drawCards(s, c, choiceCount(s, c));
  if (!cards.length) {
    s.cartesEnAttente = 0;
    return;
  }
  s.offreCartes = cards;
  s.meta.rerolls.pubsCartes = 0;
  ev.push({ type: 'carte-offre' });
}

/** Argent à gagner dans ce lieu pour la prochaine carte (null : plus de paliers). */
export function nextMilestone(s: GameState, c: Content): number | null {
  const v = c.venues[s.venueId];
  return v?.paliersCartes[s.paliersAtteints] ?? null;
}

/** Vérifie les paliers de gains : une carte à choisir par palier franchi. */
export function checkMilestones(s: GameState, c: Content, ev: SimEvent[]): void {
  for (let next = nextMilestone(s, c); next !== null && s.stats.totalEarned >= next; next = nextMilestone(s, c)) {
    s.paliersAtteints++;
    if (s.offreCartes) s.cartesEnAttente++;
    else offer(s, c, ev);
  }
}

/** Un paquet de cartes gratuit (cadeau, événement) : à ouvrir tout de suite, ou après celui en cours. */
export function givePack(s: GameState, c: Content, ev: SimEvent[]): void {
  if (s.offreCartes) s.cartesEnAttente++;
  else offer(s, c, ev);
}

export function chooseCard(s: GameState, c: Content, id: string, ev: SimEvent[] = []): { ok: boolean; reason?: string } {
  if (!s.offreCartes?.includes(id)) return { ok: false, reason: 'Cette carte n’est pas proposée' };
  s.cartes.push(id);
  s.offreCartes = null;
  s.meta.rerolls.pubsCartes = 0;
  ev.push({ type: 'carte', carteId: id });
  if (s.cartesEnAttente > 0) {
    s.cartesEnAttente--;
    offer(s, c, ev);
  }
  return { ok: true };
}
