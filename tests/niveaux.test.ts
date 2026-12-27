import { describe, expect, it } from 'vitest';
import {
  buy,
  levelMult,
  pileCap,
  priceOf,
  roomOf,
  seatRate,
  takeMult,
  typeLevel,
  typeUpgradePrice,
  upgradeType,
} from '../src/sim/game.ts';
import { niveauMaxJeu } from '../src/sim/game.ts';
import { packedPlacement } from '../src/sim/packing.ts';
import { content, newGame } from './helpers.ts';

const c = content;
/** Une machine de la cave (pas besoin de croupier). */
const machineId = Object.values(c.equipment).find((d) => d.lieux.includes('cave') && d.categorie === 'machine' && !d.croupier)!.id;
const npcId = Object.keys(c.npcs)[0]!;

function avecMachines(n: number) {
  const s = newGame();
  for (let i = 0; i < n; i++) {
    s.money = 1e12;
    const spot = packedPlacement(c, roomOf(s, c), s.equipment, machineId)!;
    expect(buy(s, c, spot).ok).toBe(true);
  }
  s.money = 0;
  return s;
}

describe('niveaux des jeux (Boutique, « Améliorer »)', () => {
  it('rien à améliorer tant qu’aucun exemplaire n’est posé, ni pour la décoration', () => {
    const s = newGame();
    s.money = 1e12;
    expect(typeUpgradePrice(s, c, machineId)).toBe(Infinity);
    expect(upgradeType(s, c, machineId).ok).toBe(false);
    const deco = Object.values(c.equipment).find((d) => d.categorie === 'deco')!;
    expect(typeUpgradePrice(s, c, deco.id)).toBe(Infinity);
  });

  it('le prix dépend du nombre d’exemplaires posés et monte à chaque niveau', () => {
    const un = avecMachines(1);
    const trois = avecMachines(3);
    expect(typeUpgradePrice(trois, c, machineId)).toBeCloseTo(typeUpgradePrice(un, c, machineId) * 3, -1);
    const p2 = typeUpgradePrice(un, c, machineId);
    un.money = p2;
    expect(upgradeType(un, c, machineId).ok).toBe(true);
    expect(un.money).toBe(0);
    expect(typeUpgradePrice(un, c, machineId)).toBeGreaterThan(p2);
  });

  it('jamais sous 0 $ : sans assez d’argent, rien ne change', () => {
    const s = avecMachines(2);
    s.money = typeUpgradePrice(s, c, machineId) - 1;
    expect(upgradeType(s, c, machineId).ok).toBe(false);
    expect(typeLevel(s, machineId)).toBe(1);
    expect(s.money).toBeGreaterThanOrEqual(0);
  });

  it('tous les exemplaires montent, les nouveaux arrivent au même niveau, jusqu’au maximum', () => {
    const s = avecMachines(2);
    const max = niveauMaxJeu(c);
    for (let l = 1; l < max; l++) {
      s.money = typeUpgradePrice(s, c, machineId);
      expect(upgradeType(s, c, machineId).ok).toBe(true);
    }
    expect(s.equipment.filter((e) => e.defId === machineId).every((e) => e.level === max)).toBe(true);
    expect(typeUpgradePrice(s, c, machineId)).toBe(Infinity);
    s.money = priceOf(s, c, machineId);
    buy(s, c, packedPlacement(c, roomOf(s, c), s.equipment, machineId)!);
    expect(s.equipment.filter((e) => e.defId === machineId).every((e) => e.level === max)).toBe(true);
  });

  it('un niveau de plus rapporte plus par client, sans vider son budget plus vite', () => {
    const s = avecMachines(1);
    const e = s.equipment.find((q) => q.defId === machineId)!;
    const rate1 = seatRate(s, c, e, npcId);
    const take1 = takeMult(s, c, e);
    const cap1 = pileCap(s, c, e);
    s.money = typeUpgradePrice(s, c, machineId);
    upgradeType(s, c, machineId);
    const k = levelMult(c, 2);
    expect(k).toBeCloseTo(1 + c.paliers.jeux[0]!.bonus);
    expect(seatRate(s, c, e, npcId)).toBeCloseTo(rate1 * k);
    expect(takeMult(s, c, e)).toBeCloseTo(take1 * k);
    // budget dépensé par seconde = gains ÷ part gardée : inchangé
    expect(seatRate(s, c, e, npcId) / takeMult(s, c, e)).toBeCloseTo(rate1 / take1);
    expect(pileCap(s, c, e)).toBeCloseTo(cap1 * k);
  });
});
