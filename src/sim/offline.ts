// Gains hors ligne : pendant l'absence du joueur, les caissiers continuent de ramasser (en partie).
// Jamais de perte : une absence négative ou incohérente rapporte simplement 0.
import { modsOf } from './mods.ts';
import type { Content, GameState } from './types.ts';

export interface Absence {
  /** Durée réelle de l'absence (secondes). */
  secondes: number;
  /** Durée comptée (limitée). */
  comptees: number;
  gain: number;
  /** Revenu moyen ramassé par les caissiers avant de partir ($/s). */
  revenu: number;
}

/**
 * Calcule le gain d'une absence.
 * - Jeu fermé : `part` (50 %) du ramassage moyen des caissiers, pendant `heuresMax` (8 h) au plus.
 * - Onglet en arrière-plan (`arrierePlan`) : les `arrierePlanMinutes` premières minutes comptent à 100 %, la suite comme jeu fermé.
 */
export function absenceGain(s: GameState, c: Content, secondes: number, arrierePlan = false): Absence {
  const r = c.regles.horsLigne;
  const revenu = Math.max(0, Number.isFinite(s.stats.ramassageCaissiers) ? s.stats.ramassageCaissiers : 0);
  if (!Number.isFinite(secondes) || secondes <= 0) return { secondes: 0, comptees: 0, gain: 0, revenu };
  const m = modsOf(s, c);
  const max = (r.heuresMax + m.horsLigneHeures) * 3600;
  const comptees = Math.min(secondes, max);
  const plein = arrierePlan ? Math.min(comptees, r.arrierePlanMinutes * 60) : 0;
  const gain = revenu * (plein + (comptees - plein) * r.part * m.horsLigne);
  return { secondes, comptees, gain: Math.floor(gain), revenu };
}

/** Ajoute le gain à la partie (compte comme de l'argent gagné : paliers de cartes, Réputation). */
export function applyAbsence(s: GameState, a: Absence): void {
  if (a.gain <= 0) return;
  s.money += a.gain;
  s.stats.totalEarned += a.gain;
  s.stats.staffCollected += a.gain;
}
