// Une partie de l'équilibrage, jouée dans un fil de calcul à part (pour utiliser tous les cœurs).
import { parentPort } from 'node:worker_threads';
import { createGame } from '../../src/sim/game.ts';
import { jouer, type Strategie } from './bot.ts';
import { loadContentFromDisk } from './content.ts';

export type Tache =
  | { id: number; type: 'rythme'; strategie: Strategie; graine: number; duree: number }
  | { id: number; type: 'carte'; strategie: Strategie; graine: number; duree: number; carte: string | null }
  | { id: number; type: 'voyage'; strategie: Strategie; graine: number; duree: number };

const c = loadContentFromDisk();

parentPort?.on('message', (t: Tache) => {
  const s = createGame(c, t.graine);
  if (t.type === 'voyage') {
    const r = jouer(s, c, { strategie: t.strategie, duree: t.duree });
    parentPort!.postMessage({ id: t.id, jalons: r.jalons });
  } else if (t.type === 'rythme') {
    const r = jouer(s, c, { strategie: t.strategie, duree: t.duree, stopApresDemenagement: true });
    parentPort!.postMessage({ id: t.id, jalons: r.jalons });
  } else {
    if (t.carte) s.cartes = [t.carte];
    s.paliersAtteints = 99; // aucune autre carte pendant la mesure
    const r = jouer(s, c, { strategie: t.strategie, duree: t.duree, sansDemenager: true });
    parentPort!.postMessage({ id: t.id, gagne: r.state.stats.totalEarned });
  }
});
