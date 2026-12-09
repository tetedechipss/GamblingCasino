import { buildLayout, canPlaceOn, footprintCells, rotatedSize, rotationPermise, type Candidate, type Room } from './grid.ts';
import type { Content, PlacedEquipment, Rot } from './types.ts';

/**
 * Placement « bien rangé » pour le joueur automatique : parmi les places valides,
 * celle qui colle le plus aux murs et aux autres objets (comme un joueur qui range sa cave).
 */
export function packedPlacement(c: Content, room: Room, equipment: readonly PlacedEquipment[], defId: string): Candidate | null {
  const def = c.equipment[defId];
  if (!def) return null;
  const l = buildLayout(room, c, equipment);
  // tapis : la première place libre au sol (ils ne gênent personne)
  if (def.couche) {
    const [w, h] = rotatedSize(def, 0);
    for (let y = 0; y <= l.h - h; y++)
      for (let x = 0; x <= l.w - w; x++) {
        const cand: Candidate = { defId, x, y, rot: 0 };
        if (canPlaceOn(l, c, cand).ok) return cand;
      }
    return null;
  }
  const used = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= l.w || y >= l.h) return true;
    const i = y * l.w + x;
    return !l.owned[i] || l.blocked[i]! !== 0 || l.allee[i]! !== 0;
  };
  // toutes les places libres avec leur score, puis la vérification complète (chemins) dans l'ordre :
  // même résultat qu'en vérifiant chaque place, mais bien plus rapide dans les grandes salles
  const list: { cand: Candidate; score: number; order: number }[] = [];
  for (const rot of ([0, 1, 2, 3] as Rot[]).filter((r) => rotationPermise(def, r))) {
    const [w, h] = rotatedSize(def, rot);
    for (let y = 0; y <= l.h - h; y++)
      for (let x = 0; x <= l.w - w; x++) {
        const cells = footprintCells(def, x, y, rot);
        if (cells.some(([a, b]) => used(a, b))) continue;
        const mine = new Set(cells.map(([a, b]) => a * 1000 + b));
        let score = 0;
        for (const [a, b] of cells)
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const)
            if (!mine.has((a + dx) * 1000 + b + dy) && used(a + dx, b + dy)) score++;
        score -= (x + y) * 0.01;
        list.push({ cand: { defId, x, y, rot }, score, order: list.length });
      }
  }
  list.sort((p, q) => q.score - p.score || p.order - q.order);
  for (const { cand } of list) if (canPlaceOn(l, c, cand).ok) return cand;
  return null;
}
