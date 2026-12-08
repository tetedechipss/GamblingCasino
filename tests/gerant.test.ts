import { describe, expect, it } from 'vitest';
import { advance, buy, fill, hire, hireFree, roomOf, staffCount, tables, venueOf } from '../src/sim/game.ts';
import { budgetGerant, decisionGerant } from '../src/sim/gerant.ts';
import { packedPlacement } from '../src/sim/packing.ts';
import { arriverDirectement, nextVenue } from '../src/sim/progression.ts';
import { content, newGame } from './helpers.ts';

const c = content;
const ville = () => arriverDirectement(newGame(), c, 'petite-ville');

describe('gérant', () => {
  it('n’existe pas avant la salle des fêtes', () => {
    const s = newGame();
    s.money = 1e9;
    expect(hire(s, c, 'gerant').ok).toBe(false);
    const v = ville();
    v.money = 1e9;
    expect(hire(v, c, 'gerant').ok).toBe(true);
  });

  it('suit l’ordre des priorités : embaucher d’abord un croupier pour la table de départ', () => {
    const s = ville();
    s.money = 1e7;
    s.meta.gerant.priorites = ['embaucher', 'jeux', 'ameliorer', 'emplacements', 'deco'];
    expect(tables(s, c).length).toBe(1);
    expect(decisionGerant(s, c)).toMatch(/croupier/);
    expect(staffCount(s, 'croupier')).toBe(1);
    expect(decisionGerant(s, c)).toMatch(/caissier/);
  });

  it('une priorité désactivée est ignorée', () => {
    const s = ville();
    s.money = 1e7;
    s.meta.gerant.priorites = ['embaucher', 'emplacements', 'jeux', 'ameliorer', 'deco'];
    s.meta.gerant.actives = { embaucher: false, emplacements: true, jeux: false, ameliorer: false, deco: false };
    const zones = s.zones.length;
    expect(decisionGerant(s, c)).toMatch(/ouvre/);
    expect(s.zones.length).toBe(zones + 1);
    expect(staffCount(s, 'croupier')).toBe(0);
  });

  it('garde l’argent du bail une fois la salle assez remplie', () => {
    const s = ville();
    for (let n = 0; n < 300 && fill(s, c) < venueOf(s, c).remplissageDemenagement; n++) {
      s.money = 1e30;
      const spot = packedPlacement(c, roomOf(s, c), s.equipment, 'machine-terroir');
      if (!spot) {
        for (const z of venueOf(s, c).zones) if (!s.zones.includes(z.id)) s.zones.push(z.id);
        continue;
      }
      buy(s, c, spot);
    }
    const bail = nextVenue(s, c)!.bail;
    s.money = bail + 100;
    expect(budgetGerant(s, c)).toBe(100);
    s.meta.gerant.reserve = false;
    expect(budgetGerant(s, c)).toBe(bail + 100);
  });

  it('embauché, il achète tout seul au fil du temps, sans jamais passer sous 0', () => {
    const s = ville();
    s.money = 5e5;
    expect(hireFree(s, c, 'gerant')).toBe(true);
    advance(s, c, 120);
    expect(s.stats.achatsGerant).toBeGreaterThan(3);
    expect(s.gerant.journal.length).toBeGreaterThan(0);
    expect(s.money).toBeGreaterThanOrEqual(0);
  });
});
