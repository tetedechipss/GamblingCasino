// L'histoire du Parrain : quelles cinématiques jouer, lesquelles ont été vues, et le message d'arrivée qui suit.
// Simulation pure (sans affichage) : le dessin des cinématiques est dans src/game/cinematique.ts, leur contenu dans cinematiques.json.
import { venueOf } from './game.ts';
import type { CineDef, Content, GameState, Histoire } from './types.ts';

export function histoireVide(): Histoire {
  return { vues: [], cine: null, arrivee: null };
}

export function copieHistoire(h: Histoire): Histoire {
  return { vues: [...h.vues], cine: h.cine, arrivee: h.arrivee };
}

/** Les cinématiques, dans l'ordre des lieux. */
export function cinesOrdonnees(c: Content): CineDef[] {
  return Object.values(c.histoire?.cines ?? {}).sort((a, b) => a.lieu - b.lieu);
}

/** La cinématique qui se joue en arrivant dans ce lieu (numéro 1 = nouvelle partie), si elle existe. */
export function cineDuLieu(c: Content, numero: number): CineDef | null {
  return cinesOrdonnees(c).find((q) => q.lieu === numero) ?? null;
}

/** Marque comme vues les cinématiques des lieux jusqu'à celui-ci (ancienne sauvegarde, arrivée directe en test) : elles ne se rejouent pas. */
export function marquerVuesJusqua(h: Histoire, c: Content, numero: number): void {
  for (const q of cinesOrdonnees(c)) if (q.lieu <= numero && !h.vues.includes(q.id)) h.vues.push(q.id);
}

/** On vient d'arriver dans un nouveau lieu (déménagement) : sa cinématique est à jouer, si on ne l'a pas déjà vue. */
export function declencherCine(s: GameState, c: Content): void {
  const q = cineDuLieu(c, venueOf(s, c).numero);
  if (q && !s.meta.histoire.vues.includes(q.id)) s.meta.histoire.cine = q.id;
}

/** Nouvelle partie : la cinématique d'introduction est à jouer. */
export function declencherIntro(s: GameState, c: Content): void {
  s.meta.histoire = histoireVide();
  const q = cineDuLieu(c, 1);
  if (q) s.meta.histoire.cine = q.id;
}

/**
 * La cinématique est finie (jouée jusqu'au bout, passée, ou le jeu a été fermé pendant qu'elle passait) :
 * elle compte comme vue, et le message d'arrivée du Parrain (s'il y en a un) commence.
 */
export function terminerCine(s: GameState, c: Content, id: string): void {
  const h = s.meta.histoire;
  if (h.cine === id) h.cine = null;
  if (!h.vues.includes(id)) h.vues.push(id);
  h.arrivee = c.histoire?.cines[id]?.arrivee ? id : null;
}

/** Au chargement d'une partie : une cinématique restée en cours (jeu fermé pendant qu'elle passait) est considérée finie. */
export function reprendreHistoire(s: GameState, c: Content): void {
  const h = s.meta.histoire;
  if (h.cine) terminerCine(s, c, h.cine);
}

/** Le message d'arrivée est fini (lu, ou le joueur a fait ce qui était montré). */
export function terminerArrivee(s: GameState): void {
  s.meta.histoire.arrivee = null;
}

/** Ce qui est dit et montré maintenant à l'arrivée, ou null. */
export function arriveeEnCours(s: GameState, c: Content): CineDef | null {
  const id = s.meta.histoire.arrivee;
  const q = id ? c.histoire?.cines[id] : undefined;
  return q?.arrivee ? q : null;
}
