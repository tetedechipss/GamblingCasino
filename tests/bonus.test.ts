import { describe, expect, it } from 'vitest';
import { computeQuality, decoReach, decoStats, gapBetween, layoutBonuses, rectOf, touching } from '../src/sim/bonus.ts';
import { attractivite, buy, layoutBonus, newEquipment, quality, seatRate, dealerSpot } from '../src/sim/game.ts';
import type { PlacedEquipment, Rot } from '../src/sim/types.ts';
import { content, newGame } from './helpers.ts';

const c = content;
const at = (uid: number, defId: string, x: number, y: number, rot: Rot = 0): PlacedEquipment => newEquipment(uid, defId, x, y, rot, 0);

describe('effets d’agencement', () => {
  it('rectangles, écarts et contact', () => {
    const a = rectOf(c.equipment['machine-a-sous']!, at(1, 'machine-a-sous', 10, 10));
    expect(a).toEqual({ x0: 10, y0: 10, x1: 11, y1: 11 });
    const b = rectOf(c.equipment['machine-a-sous']!, at(2, 'machine-a-sous', 12, 10));
    expect(touching(a, b)).toBe(true);
    expect(gapBetween(a, b)).toBe(0);
    const far = rectOf(c.equipment['machine-a-sous']!, at(3, 'machine-a-sous', 16, 10));
    expect(touching(a, far)).toBe(false);
    expect(gapBetween(a, far)).toBe(4);
  });
  it('3 machines à sous côte à côte : +15 % chacune ; 2 seulement : rien', () => {
    const two = layoutBonuses(c, [at(1, 'machine-a-sous', 10, 10), at(2, 'machine-a-sous', 12, 10)]);
    expect(two.get(1)!.revenu).toBe(1);
    const three = layoutBonuses(c, [at(1, 'machine-a-sous', 10, 10), at(2, 'machine-a-sous', 12, 10), at(3, 'machine-a-sous', 14, 10)]);
    for (const uid of [1, 2, 3]) expect(three.get(uid)!.revenu).toBeCloseTo(1.15);
    expect(three.get(1)!.labels[0]!.texte).toMatch(/3 côte à côte/);
  });
  it('bar proche : patience +20 % ; toilettes collées : patience −20 %', () => {
    const bar = layoutBonuses(c, [at(1, 'machine-a-sous', 10, 10), at(2, 'bar', 10, 15)]);
    expect(bar.get(1)!.patience).toBeCloseTo(1.2);
    const loin = layoutBonuses(c, [at(1, 'machine-a-sous', 10, 10), at(2, 'bar', 10, 30)]);
    expect(loin.get(1)!.patience).toBe(1);
    const wc = layoutBonuses(c, [at(1, 'machine-a-sous', 10, 10), at(2, 'toilettes', 12, 10)]);
    expect(wc.get(1)!.patience).toBeCloseTo(0.8);
    expect(wc.get(1)!.labels[0]!.bon).toBe(false);
    // décoration ×3 (carte « Sosie de star ») : seuls les effets positifs sont triplés
    expect(layoutBonuses(c, [at(1, 'machine-a-sous', 10, 10), at(2, 'bar', 10, 15)], 3).get(1)!.patience).toBeCloseTo(1.6);
    expect(layoutBonuses(c, [at(1, 'machine-a-sous', 10, 10), at(2, 'toilettes', 12, 10)], 3).get(1)!.patience).toBeCloseTo(0.8);
  });
  it('les statistiques d’une décoration, symbole par symbole', () => {
    expect(decoStats(c.equipment['bar']!)).toEqual([
      { stat: 'qualite', valeur: '+0,2', bon: true },
      { stat: 'patience', valeur: '+20 %', bon: true },
    ]);
    expect(decoReach(c.equipment['bar']!)).toBe('patience : jeux à 3 cases ou moins');
    expect(decoStats(c.equipment['toilettes']!)).toContainEqual({ stat: 'patience', valeur: '−20 %', bon: false });
    expect(decoReach(c.equipment['toilettes']!)).toMatch(/jeux collés/);
  });
  it('la télé n’aide que les machines', () => {
    const tele = layoutBonuses(c, [at(1, 'machine-pourrie', 10, 10), at(2, 'vieille-tele', 12, 10), at(3, 'poker-cave', 14, 10)]);
    expect(tele.get(1)!.revenu).toBeCloseTo(1.15);
    expect(tele.get(1)!.labels[0]!.texte).toBe('Vieille télé : 🎰 +15 %');
    expect(tele.get(3)!.revenu).toBe(1);
  });
  it('dans la partie : le revenu et la patience tiennent compte de l’agencement', () => {
    const s = newGame();
    s.money = 10_000;
    for (const x of [16, 18, 20]) expect(buy(s, c, { defId: 'machine-a-sous', x, y: 20, rot: 0 }).ok).toBe(true);
    const uid = s.equipment[1]!.uid;
    expect(layoutBonus(s, c, uid).revenu).toBeCloseTo(1.15);
    s.player = { ...dealerSpot(c, s.equipment[0]!)! };
    expect(seatRate(s, c, s.equipment[1]!, 'mamie-jackpot')).toBeCloseTo(0.4 * 1.15);
  });
});

describe('étoiles de qualité', () => {
  const cave = c.venues['cave']!;
  it('la cave est limitée à 1 étoile, quoi qu’on y mette', () => {
    const q = computeQuality(c, cave, [at(1, 'roulette', 10, 10), at(2, 'tableau', 2, 2), at(3, 'bar', 5, 5)]);
    expect(q.raw).toBeGreaterThan(1.5);
    expect(q.stars).toBe(1);
    expect(q.limite).toMatch(/limité à 1 étoile/);
  });
  it('dans un lieu à 2 étoiles : prestige moyen + décoration, à la demi-étoile près', () => {
    const v = { ...cave, qualiteMax: 2 };
    expect(computeQuality(c, v, [at(1, 'blackjack', 10, 10)]).stars).toBe(1);
    expect(computeQuality(c, v, [at(1, 'roulette', 10, 10)]).stars).toBe(1.5);
    const q = computeQuality(c, v, [at(1, 'roulette', 10, 10), at(2, 'tableau', 2, 2), at(3, 'tableau', 4, 2)]);
    expect(q.stars).toBe(2);
    // un bonus peut dépasser la limite du lieu (carte « Faux marbre »)
    expect(computeQuality(c, v, [at(1, 'roulette', 10, 10), at(2, 'bar', 2, 2), at(3, 'tableau', 4, 2), at(4, 'tableau', 6, 2)], { bonus: 0.5, maxBonus: 0.5 }).stars).toBe(2.5);
  });
  it('la décoration attire plus de clients', () => {
    const s = newGame();
    expect(attractivite(s, c)).toBe(1);
    s.money = 10_000;
    expect(buy(s, c, { defId: 'neon', x: 10, y: 12, rot: 0 }).ok).toBe(true);
    expect(attractivite(s, c)).toBeCloseTo(1.08);
    expect(quality(s, c).stars).toBe(1);
  });
});
