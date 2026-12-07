import { describe, expect, it } from 'vitest';
import {
  approachCells,
  bodyRect,
  buildLayout,
  canPlace,
  dealerPoint,
  findPath,
  findPlacement,
  fillRatio,
  footprintCells,
  isPatronFree,
  isWalkable,
  moveWithCollision,
  rotateCell,
  rotatePoint,
  seatPoints,
  type Room,
} from '../src/sim/grid.ts';
import type { PlacedEquipment } from '../src/sim/types.ts';
import { content, FILL_GOAL } from './helpers.ts';
import { packedPlacement } from '../tools/balance/packing.ts';

const venue = content.venues['cave']!;
/** Au départ, seule la cave du milieu est à nous : cases du décor x 5→14, y 6→12, soit petites cases x 10→29, y 12→25. */
const cave: Room = { venue, zones: ['cave'] };
const bj = content.equipment['blackjack']!;
const slot = content.equipment['machine-a-sous']!;

function placed(defId: string, x: number, y: number, rot: 0 | 1 | 2 | 3 = 0, uid = 1): PlacedEquipment {
  return { uid, defId, x, y, rot, level: 1, pile: 0, prixPaye: 0, usure: 0, panne: false, reparation: 0, pleinDepuis: 0 };
}

describe('formes et rotation', () => {
  it('fait tourner les cases et les points dans le sens horaire', () => {
    expect(rotateCell([1, 2], 3, 2, 0)).toEqual([1, 2]);
    expect(rotateCell([1, 2], 3, 2, 1)).toEqual([-1, 1]);
    const [px, py] = rotatePoint([1, 1.4], 2, 2, 1);
    expect(px).toBeCloseTo(0.6);
    expect(py).toBeCloseTo(1);
    expect(rotatePoint([1, 1.4], 2, 2, 2)[1]).toBeCloseTo(0.6);
  });
  it('le blackjack occupe 6×4 petites cases + 2 pour le croupier, sans rangée de tabourets', () => {
    expect(footprintCells(bj, 0, 0, 0)).toHaveLength(26);
    expect(bodyRect(bj, 0, 0, 0)).toEqual({ x: 0, y: 1, w: 6, h: 4 });
    // les clients s'assoient au bord de la table (dans la forme), pas sur une rangée en plus
    for (const [, y] of seatPoints(bj, 0, 0, 0)) expect(y).toBeLessThan(5);
    expect(dealerPoint(bj, 16, 13, 0)).toEqual([19, 13.5]);
  });
  it('la machine à sous tient dans une case du décor (machine + tabouret)', () => {
    expect(footprintCells(slot, 0, 0, 0)).toHaveLength(4);
  });
  it('on s’installe depuis une petite case juste à côté de la place', () => {
    const cells = approachCells(bj, 16, 13, 0, seatPoints(bj, 16, 13, 0)[1]!);
    expect(cells[0]![1]).toBe(18); // juste sous la table
  });
});

describe('placement', () => {
  it('accepte une table au milieu de la cave', () => {
    expect(canPlace(content, cave, [], { defId: 'blackjack', x: 16, y: 13, rot: 0 }).ok).toBe(true);
  });
  it('refuse de bloquer l’entrée', () => {
    expect(canPlace(content, cave, [], { defId: 'machine-a-sous', x: 18, y: 24, rot: 0 }).ok).toBe(false);
  });
  it('refuse le chevauchement, y compris sur la place du croupier', () => {
    const eq = [placed('blackjack', 16, 13)];
    expect(canPlace(content, cave, eq, { defId: 'machine-a-sous', x: 18, y: 15, rot: 0 }).ok).toBe(false);
    expect(canPlace(content, cave, eq, { defId: 'machine-a-sous', x: 18, y: 12, rot: 0 }).ok).toBe(false);
  });
  it('accepte une machine collée sur le côté de la table', () => {
    expect(canPlace(content, cave, [placed('blackjack', 16, 13)], { defId: 'machine-a-sous', x: 22, y: 14, rot: 0 }).ok).toBe(true);
  });
  it('refuse de couper l’accès à la place d’un autre jeu', () => {
    // A en (10,12) : son tabouret est atteignable par-dessous (10-11,14) ou par le côté (12,13).
    const eq = [placed('machine-a-sous', 10, 12, 0, 1), placed('machine-a-sous', 12, 12, 0, 2)];
    const r = canPlace(content, cave, eq, { defId: 'machine-a-sous', x: 10, y: 14, rot: 0 });
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/accès/);
  });
  it('refuse de dépasser dans une cave pas encore achetée', () => {
    expect(canPlace(content, cave, [], { defId: 'roulette', x: 24, y: 16, rot: 0 }).ok).toBe(false);
    expect(canPlace(content, { venue, zones: ['cave', 'chaufferie'] }, [], { defId: 'roulette', x: 24, y: 16, rot: 0 }).ok).toBe(true);
  });
  it('la place proposée par la boutique est toujours valide', () => {
    const eq: PlacedEquipment[] = [];
    for (const id of ['roulette', 'blackjack', ...Array(10).fill('machine-a-sous')]) {
      const spot = findPlacement(content, cave, eq, id, [19, 19]);
      if (!spot) break;
      expect(canPlace(content, cave, eq, spot).ok).toBe(true);
      eq.push(placed(spot.defId, spot.x, spot.y, spot.rot, eq.length + 1));
    }
    expect(eq.length).toBeGreaterThan(8);
  });
});

describe('chemins et collisions', () => {
  it('on ne marche ni sur la table ni sur la place du croupier ; seul le patron peut s’y asseoir', () => {
    const l = buildLayout(cave, content, [placed('blackjack', 16, 13)]);
    expect(isWalkable(l, 18, 15)).toBe(false); // table
    expect(isWalkable(l, 18, 13)).toBe(false); // croupier
    expect(isPatronFree(l, 18, 13)).toBe(true);
    expect(isWalkable(l, 16, 13)).toBe(true); // coin libre de la forme
    expect(isWalkable(l, 8, 16)).toBe(false); // cave voisine pas achetée
  });
  it('contourne une table', () => {
    const l = buildLayout(cave, content, [placed('blackjack', 16, 13)]);
    const p = findPath(l, [18, 12], [18, 19]);
    expect(p).not.toBeNull();
    for (const [x, y] of p!) expect(isWalkable(l, x, y)).toBe(true);
    expect(findPath(l, [18, 12], [18, 15])).toBeNull();
  });
  it('le patron ne traverse pas la table mais va s’asseoir à la place du croupier', () => {
    const l = buildLayout(cave, content, [placed('blackjack', 16, 13)]);
    let pos = { x: 9.5, y: 10.5 };
    for (let i = 0; i < 100; i++) pos = moveWithCollision(l, pos, 0, -0.05);
    expect(pos.y).toBeGreaterThan(9.2);
    pos = { x: 9.5, y: 6.25 };
    for (let i = 0; i < 40; i++) pos = moveWithCollision(l, pos, 0, 0.05);
    expect(Math.abs(pos.y - 6.75)).toBeLessThan(0.3);
  });
  it('ne sort pas de la cave', () => {
    const l = buildLayout(cave, content, []);
    let pos = { x: 6, y: 7 };
    for (let i = 0; i < 100; i++) pos = moveWithCollision(l, pos, -0.05, -0.05);
    expect(pos.x).toBeGreaterThanOrEqual(5.2);
    expect(pos.y).toBeGreaterThanOrEqual(6.2);
  });
});

describe('remplissage', () => {
  it('le rangement automatique dépasse l’objectif « Remplis la cave »', () => {
    const eq: PlacedEquipment[] = [];
    for (const id of ['blackjack', 'blackjack', ...Array(40).fill('machine-a-sous')]) {
      const spot = packedPlacement(content, cave, eq, id);
      if (spot) eq.push(placed(spot.defId, spot.x, spot.y, spot.rot, eq.length + 1));
    }
    expect(fillRatio(content, cave, eq)).toBeGreaterThanOrEqual(FILL_GOAL);
  });
});
