// Combien de bulles de dialogue à la fois ? Plus il y a de clients, plus il y a de bulles en tout, mais moins par client :
// le joueur n'a pas trop de texte à lire. Quand il y en a trop, les messages importants passent d'abord :
// 0 jackpots et gros gains, 1 expulsions, 2 attente de croupier ou machine en panne, 3 tout le reste.
import type { PrioBulle } from './types.ts';

/** Au plus 2 bulles s'il y a moins de 5 clients ; ensuite une de plus tous les 3 clients environ, jusqu'à 7. */
export function maxBulles(nbClients: number): number {
  if (nbClients < 5) return 2;
  return Math.min(7, 2 + Math.floor((nbClients - 5) / 3) + 1);
}

/**
 * Chance qu'un message courant (priorité 3) soit dit : 1 avec peu de monde, de moins en moins ensuite
 * (donc de moins en moins de dialogues PAR client quand le casino se remplit). Les messages importants sont toujours dits.
 */
export function chanceDeParler(nbClients: number, prio: PrioBulle): number {
  if (prio < 3) return 1;
  if (nbClients <= 4) return 1;
  return Math.max(0.2, 4 / nbClients);
}

export interface BulleActive {
  prio: PrioBulle;
  /** Temps restant avant qu'elle disparaisse (plus petit = plus ancienne). */
  reste: number;
}

/**
 * Faut-il montrer ce message ? `actives` : les bulles à l'écran. Renvoie false (on ne le dit pas), true (il y a de la place),
 * ou l'indice de la bulle à retirer pour lui faire de la place (une bulle moins importante, la plus ancienne d'abord).
 */
export function accepterBulle(nbClients: number, actives: readonly BulleActive[], prio: PrioBulle, tirage: number): boolean | number {
  if (tirage >= chanceDeParler(nbClients, prio)) return false;
  if (actives.length < maxBulles(nbClients)) return true;
  let pire = -1;
  for (let i = 0; i < actives.length; i++) {
    const a = actives[i]!;
    if (a.prio <= prio) continue; // aussi important ou plus : on la garde
    const p = actives[pire];
    if (pire < 0 || a.prio > p!.prio || (a.prio === p!.prio && a.reste < p!.reste)) pire = i;
  }
  return pire >= 0 ? pire : false;
}
