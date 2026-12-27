// La page Clients : tous les clients du jeu (ceux de src/content/npcs, y compris ceux créés dans l'atelier),
// rencontrés ou non, classés par lieu puis par rareté.
import type { Content, GameState, NpcDef, Rarete } from './types.ts';

const ORDRE_RARETE: Record<Rarete, number> = { commun: 0, rare: 1, legendaire: 2 };

export interface LigneClient {
  npc: NpcDef;
  /** Le premier lieu où il vient (numéro 1 à 5) : c'est là qu'il est rangé. */
  lieu: number;
  /** Déjà rencontré dans cette partie ? Sinon : une silhouette. */
  vu: boolean;
  /** Nombre de visites. */
  visites: number;
}

/** Tous les clients, classés par lieu, puis rareté, puis qualité demandée, puis nom. */
export function listerClients(s: GameState, c: Content): LigneClient[] {
  return Object.values(c.npcs)
    .filter((npc) => !npc.cinematique)
    .map((npc) => ({ npc, lieu: npc.lieux[0] ?? 1, vu: (s.seen[npc.id] ?? 0) > 0, visites: s.seen[npc.id] ?? 0 }))
    .sort(
      (a, b) =>
        a.lieu - b.lieu ||
        ORDRE_RARETE[a.npc.rarete] - ORDRE_RARETE[b.npc.rarete] ||
        a.npc.qualiteMin - b.npc.qualiteMin ||
        a.npc.nom.localeCompare(b.npc.nom, 'fr'),
    );
}

export interface CompteurLieu {
  lieu: number;
  /** Clients rencontrés / clients de ce lieu. */
  vus: number;
  total: number;
}

/** Un compteur par lieu (dans l'ordre des lieux), pour les lieux qui ont au moins un client. */
export function compteurParLieu(liste: readonly LigneClient[]): CompteurLieu[] {
  const out = new Map<number, CompteurLieu>();
  for (const l of liste) {
    const k = out.get(l.lieu) ?? { lieu: l.lieu, vus: 0, total: 0 };
    k.total++;
    if (l.vu) k.vus++;
    out.set(l.lieu, k);
  }
  return [...out.values()].sort((a, b) => a.lieu - b.lieu);
}
