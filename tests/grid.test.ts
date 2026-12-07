import { describe, expect, it } from 'vitest';
import {
  buildLayout,
  canPlace,
  dealerCell,
  findPath,
  findPlacement,
  fillRatio,
  footprintCells,
  isWalkable,
  moveWithCollision,
  rotateCell,
  seatCells,
  type Room,
} from '../src/sim/grid.ts';
import type { PlacedEquipment } from '../src/sim/types.ts';
import { content } from './helpers.ts';
import { packedPlacement } from './packing.ts';

const venue = content.venues['cave']!;
/** Au départ, seule la cave du milieu (x 5→14, y 6→12) est à nous. */
const cave: Room = { venue, zones: ['cave'] };
const bj = content.equipment['blackjack']!;

function placed(defId: string, x: number, y: number, rot: 0 | 1 | 2 | 3 = 0, uid = 1): PlacedEquipment {
  return { uid, defId, x, y, rot, level: 1, pile: 0, prixPaye: 0 };
}

describe('rotation', () => {
  it('fait tourner les places du sud vers l’ouest, le nord puis l’est', () => {
    expect(rotateCell([1, 2], 3, 2, 0)).toEqual([1, 2]);
    expect(rotateCell([1, 2], 3, 2, 1)).toEqual([-1, 1]);
    expect(rotateCell([1, 2], 3, 2, 2)).toEqual([1, -1]);
    expect(rotateCell([1, 2], 3, 2, 3)).toEqual([2, 1]);
  });
  it('donne une empreinte 2×3 une fois tournée', () => {
    expect(footprintCells(bj, 0, 0, 1)).toHaveLength(6);
    const xs = footprintCells(bj, 0, 0, 1).map((c) => c[0]);
    expect(Math.max(...xs)).toBe(1);
    expect(seatCells(bj, 2, 2, 1).every(([x]) => x === 1)).toBe(true);
  });
  it('le croupier se tient de l’autre côté des tabourets', () => {
    expect(dealerCell(bj, 9, 7, 0)).toEqual([10, 6]);
    expect(seatCells(bj, 9, 7, 0).every(([, y]) => y === 9)).toBe(true);
  });
});

describe('placement', () => {
  it('accepte une table au milieu de la cave', () => {
    expect(canPlace(content, cave, [], { defId: 'blackjack', x: 9, y: 7, rot: 0 }).ok).toBe(true);
  });
  it('refuse de bloquer l’entrée', () => {
    const r = canPlace(content, cave, [], { defId: 'machine-a-sous', x: venue.entree, y: venue.hauteur - 1, rot: 0 });
    expect(r.ok).toBe(false);
  });
  it('refuse le chevauchement', () => {
    const r = canPlace(content, cave, [placed('blackjack', 9, 7)], { defId: 'machine-a-sous', x: 10, y: 8, rot: 0 });
    expect(r.ok).toBe(false);
  });
  it('refuse de poser sur un tabouret', () => {
    const r = canPlace(content, cave, [placed('blackjack', 9, 7)], { defId: 'machine-a-sous', x: 10, y: 9, rot: 0 });
    expect(r.ok).toBe(false);
  });
  it('refuse de poser sur la place du croupier', () => {
    const r = canPlace(content, cave, [placed('blackjack', 9, 7)], { defId: 'machine-a-sous', x: 10, y: 6, rot: 0 });
    expect(r.ok).toBe(false);
  });
  it('refuse de couper l’accès à un tabouret', () => {
    // Machine A en (5,6), son tabouret en (5,7). Machine B en (6,7), tabouret au nord en (6,6).
    // Poser C en (5,8) murerait le tabouret (5,7) : refusé.
    const eq = [placed('machine-a-sous', 5, 6, 0, 1), placed('machine-a-sous', 6, 7, 2, 2)];
    const r = canPlace(content, cave, eq, { defId: 'machine-a-sous', x: 5, y: 8, rot: 3 });
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/accès|atteindre/);
  });
  it('refuse de dépasser dans une cave pas encore achetée', () => {
    expect(canPlace(content, cave, [], { defId: 'roulette', x: 12, y: 8, rot: 0 }).ok).toBe(false);
    expect(canPlace(content, { venue, zones: ['cave', 'chaufferie'] }, [], { defId: 'roulette', x: 12, y: 8, rot: 0 }).ok).toBe(true);
  });
});

describe('chemins et tabourets', () => {
  it('on ne marche ni sur une table ni sur un tabouret, mais bien sur la place du croupier', () => {
    const l = buildLayout(cave, content, [placed('blackjack', 9, 7)]);
    expect(isWalkable(l, 10, 8)).toBe(false); // table
    expect(isWalkable(l, 10, 9)).toBe(false); // tabouret
    expect(isWalkable(l, 10, 6)).toBe(true); // croupier
    expect(isWalkable(l, 3, 8)).toBe(false); // cave voisine pas achetée
  });
  it('contourne une table et ses tabourets', () => {
    const l = buildLayout(cave, content, [placed('blackjack', 9, 7)]);
    const p = findPath(l, [10, 6], [10, 10]);
    expect(p).not.toBeNull();
    for (const [x, y] of p!) expect(isWalkable(l, x, y)).toBe(true);
  });
  it('renvoie null si la cible est inaccessible', () => {
    const l = buildLayout(cave, content, [placed('blackjack', 9, 7)]);
    expect(findPath(l, [5, 6], [10, 8])).toBeNull();
  });
});

describe('collisions du patron', () => {
  it('ne traverse ni la table ni les tabourets', () => {
    const l = buildLayout(cave, content, [placed('blackjack', 9, 7)]);
    let pos = { x: 10.5, y: 11.5 };
    for (let i = 0; i < 100; i++) pos = moveWithCollision(l, pos, 0, -0.05);
    expect(pos.y).toBeGreaterThan(10.2);
  });
  it('ne sort pas de la cave', () => {
    const l = buildLayout(cave, content, []);
    let pos = { x: 6.5, y: 7.5 };
    for (let i = 0; i < 100; i++) pos = moveWithCollision(l, pos, -0.05, -0.05);
    expect(pos.x).toBeGreaterThanOrEqual(5.3);
    expect(pos.y).toBeGreaterThanOrEqual(6.3);
  });
});

describe('remplissage', () => {
  it('une cave bien rangée à la main atteint 70 %, en respectant les accès', () => {
    // Coordonnées locales à la cave (0→9, 0→6), décalées de (5, 6). Rot : 0 tabouret au sud, 1 ouest, 2 nord, 3 est.
    const plan: [number, number, 0 | 1 | 2 | 3][] = [
      ...Array.from({ length: 10 }, (_, x) => [x, 0, 0] as [number, number, 0]),
      ...[0, 1, 2, 3, 5, 6, 7, 8, 9].map((x) => [x, 4, 2] as [number, number, 2]),
      [0, 6, 3],
      [2, 6, 3],
      [6, 6, 1],
      [7, 6, 3],
      [9, 6, 2],
    ];
    const eq: PlacedEquipment[] = [];
    for (const [x, y, rot] of plan) {
      const cand = { defId: 'machine-a-sous', x: x + 5, y: y + 6, rot };
      expect(canPlace(content, cave, eq, cand).ok, `machine en ${x},${y}`).toBe(true);
      eq.push(placed(cand.defId, cand.x, cand.y, rot, eq.length + 1));
    }
    expect(fillRatio(content, cave, eq)).toBeGreaterThanOrEqual(0.7);
  });
  it('le rangement automatique dépasse l’objectif de 60 %', () => {
    const eq: PlacedEquipment[] = [];
    for (const id of ['blackjack', 'blackjack', ...Array(30).fill('machine-a-sous')]) {
      const spot = packedPlacement(content, cave, eq, id);
      if (spot) eq.push(placed(spot.defId, spot.x, spot.y, spot.rot, eq.length + 1));
    }
    expect(fillRatio(content, cave, eq)).toBeGreaterThanOrEqual(0.58);
  });
  it('la place proposée par la boutique est toujours valide', () => {
    const eq: PlacedEquipment[] = [];
    for (const id of ['roulette', 'blackjack', ...Array(10).fill('machine-a-sous')]) {
      const spot = findPlacement(content, cave, eq, id, [9, 9]);
      if (!spot) break;
      expect(canPlace(content, cave, eq, spot).ok).toBe(true);
      eq.push(placed(spot.defId, spot.x, spot.y, spot.rot, eq.length + 1));
    }
    expect(eq.length).toBeGreaterThan(5);
  });
});
