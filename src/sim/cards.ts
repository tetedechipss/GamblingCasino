// Cartes bonus : à chaque palier de gains dans un lieu, on choisit 1 carte parmi 3 (gratuites, tirées au hasard).
import { modsOf } from './mods.ts';
import { random } from './rng.ts';
import type { CarteDef, Content, GameState, SimEvent } from './types.ts';

/** Cartes encore possibles (pas déjà prises, pas réservées pour plus tard). */
export function cardPool(s: GameState, c: Content): CarteDef[] {
  return Object.values(c.cartes).filter((k) => k.actif !== false && !s.cartes.includes(k.id));
}

/** Tire `n` cartes différentes, selon les chances de chaque rareté. */
export function drawCards(s: GameState, c: Content, n: number): string[] {
  const pool = cardPool(s, c);
  const out: string[] = [];
  while (out.length < n && pool.length) {
    const w = (k: CarteDef) => c.regles.cartes.poids[k.rarete] ?? 1;
    const total = pool.reduce((a, k) => a + w(k), 0);
    let r = random(s) * total;
    let i = 0;
    for (; i < pool.length - 1; i++) {
      r -= w(pool[i]!);
      if (r < 0) break;
    }
    out.push(pool[i]!.id);
    pool.splice(i, 1);
  }
  return out;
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

export function chooseCard(s: GameState, c: Content, id: string, ev: SimEvent[] = []): { ok: boolean; reason?: string } {
  if (!s.offreCartes?.includes(id)) return { ok: false, reason: 'Cette carte n’est pas proposée' };
  s.cartes.push(id);
  s.offreCartes = null;
  ev.push({ type: 'carte', carteId: id });
  if (s.cartesEnAttente > 0) {
    s.cartesEnAttente--;
    offer(s, c, ev);
  }
  return { ok: true };
}
