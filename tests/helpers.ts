import { loadContent } from '../src/content/index.ts';
import { advance, buy, collect, createGame, fill, hire, priceOf, upgradeStaff, venueOf, staffUpgradePrice, DT, step } from '../src/sim/game.ts';
import { findPlacement } from '../src/sim/grid.ts';
import type { Content, GameState } from '../src/sim/types.ts';

export const content: Content = loadContent();

export function newGame(seed = 42): GameState {
  return createGame(content, seed);
}

export interface Milestones {
  firstPurchase?: number;
  firstStaff?: number;
  fullyAutomated?: number;
  fill80?: number;
}

/**
 * Joueur automatique simple : ramasse à la main toutes les `collectEvery` secondes (tant qu'il n'a pas de caissier),
 * achète ce qui rapporte le plus dès qu'il peut, embauche le caissier quand il peut.
 */
export function autoPlay(s: GameState, seconds: number, collectEvery = 12): Milestones {
  const c = content;
  const m: Milestones = {};
  let nextCollect = collectEvery;
  const steps = Math.round(seconds / DT);
  for (let i = 0; i < steps; i++) {
    step(s, c);
    const t = s.time;
    if (!s.staff.length && t >= nextCollect) {
      nextCollect += collectEvery;
      for (const e of s.equipment) collect(s, c, e.uid, 'patron');
    }
    if (i % 20 !== 0) continue;
    if (m.fill80 === undefined && fill(s, c) >= 0.8) m.fill80 = t;
    // Embaucher / améliorer le caissier en priorité quand c'est possible
    const cashier = c.staff['caissier']!;
    if (!s.staff.length && s.money >= cashier.prix && s.equipment.length >= 3) {
      hire(s, c, 'caissier');
      m.firstStaff ??= t;
      m.fullyAutomated ??= t;
    }
    const member = s.staff[0];
    if (member && s.money >= staffUpgradePrice(c, member) * 3) upgradeStaff(s, c, 'caissier');
    // Acheter l'équipement au meilleur rapport revenu / prix
    const v = venueOf(s, c);
    if (!s.staff.length && s.equipment.length >= 3) continue; // économise pour le caissier
    const options = Object.values(c.equipment)
      .filter((d) => d.lieux.includes(v.id))
      .map((d) => ({ d, price: priceOf(s, c, d.id), value: (d.revenuParPlace * d.places.length) / priceOf(s, c, d.id) }))
      .sort((a, b) => b.value - a.value);
    for (const o of options) {
      if (s.money < o.price) continue;
      const spot = findPlacement(c, v, s.equipment, o.d.id, [0, 0]);
      if (!spot) continue;
      if (buy(s, c, spot).ok) {
        m.firstPurchase ??= t;
        break;
      }
    }
  }
  return m;
}

export { advance };
