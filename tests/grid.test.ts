import { describe, expect, it } from 'vitest';
import { buildLayout, canPlace, findPath, findPlacement, fillRatio, footprintCells, moveWithCollision, rotateCell, seatCells } from '../src/sim/grid.ts';
import type { PlacedEquipment } from '../src/sim/types.ts';
import { content } from './helpers.ts';

const cave = content.venues['cave']!;
const bj = content.equipment['blackjack']!;
const slot = content.equipment['machine-a-sous']!;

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
});

describe('placement', () => {
  it('accepte une table au milieu de la salle', () => {
    expect(canPlace(content, cave, [], { defId: 'blackjack', x: 4, y: 1, rot: 0 }).ok).toBe(true);
  });
  it('refuse de bloquer l’entrée', () => {
    const r = canPlace(content, cave, [], { defId: 'machine-a-sous', x: cave.entree, y: cave.hauteur - 1, rot: 0 });
    expect(r.ok).toBe(false);
  });
  it('refuse le chevauchement', () => {
    const r = canPlace(content, cave, [placed('blackjack', 4, 1)], { defId: 'machine-a-sous', x: 5, y: 2, rot: 0 });
    expect(r.ok).toBe(false);
  });
  it('refuse de poser sur la place d’un autre jeu', () => {
    const r = canPlace(content, cave, [placed('blackjack', 4, 1)], { defId: 'machine-a-sous', x: 5, y: 3, rot: 0 });
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/place/);
  });
  it('refuse de couper l’accès à une place', () => {
    // Machine A en (0,0), sa place en (0,1). Machine B en (1,1), place au nord en (1,0).
    // Poser C en (0,2) murerait la place (0,1) : refusé.
    const eq = [placed('machine-a-sous', 0, 0, 0, 1), placed('machine-a-sous', 1, 1, 2, 2)];
    const r = canPlace(content, cave, eq, { defId: 'machine-a-sous', x: 0, y: 2, rot: 3 });
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/accès/);
  });
  it('refuse de dépasser de la salle', () => {
    expect(canPlace(content, cave, [], { defId: 'roulette', x: 10, y: 0, rot: 0 }).ok).toBe(false);
  });
});

describe('chemins', () => {
  it('contourne une table', () => {
    const l = buildLayout(cave, content, [placed('blackjack', 4, 1)]);
    const p = findPath(l, [5, 0], [5, 3]);
    expect(p).not.toBeNull();
    for (const [x, y] of p!) expect(l.blocked[y * l.w + x]).toBe(0);
  });
  it('renvoie null si la cible est inaccessible', () => {
    const l = buildLayout(cave, content, [placed('blackjack', 4, 1)]);
    expect(findPath(l, [0, 0], [5, 1])).toBeNull();
  });
});

describe('collisions du patron', () => {
  it('ne traverse pas une table', () => {
    const l = buildLayout(cave, content, [placed('blackjack', 4, 1)]);
    let pos = { x: 5.5, y: 4.5 };
    for (let i = 0; i < 100; i++) pos = moveWithCollision(l, pos, 0, -0.05);
    expect(pos.y).toBeGreaterThan(3.2);
  });
  it('ne sort pas de la salle', () => {
    const l = buildLayout(cave, content, []);
    let pos = { x: 1.5, y: 1.5 };
    for (let i = 0; i < 100; i++) pos = moveWithCollision(l, pos, -0.05, -0.05);
    expect(pos.x).toBeGreaterThanOrEqual(0.3);
    expect(pos.y).toBeGreaterThanOrEqual(0.3);
  });
});

describe('remplissage', () => {
  it('un remplissage de 80 % est atteignable en respectant les accès', () => {
    // Remplissage glouton avec les équipements de la cave, du plus grand au plus petit.
    const eq: PlacedEquipment[] = [];
    let uid = 1;
    for (const id of ['roulette', 'roulette', 'blackjack', 'blackjack', ...Array(30).fill('machine-a-sous')]) {
      const spot = findPlacement(content, cave, eq, id, [0, 0]);
      if (spot) eq.push(placed(spot.defId, spot.x, spot.y, spot.rot, uid++));
    }
    const ratio = fillRatio(content, cave, eq);
    expect(ratio).toBeGreaterThanOrEqual(0.8);
    void slot;
  });
});
