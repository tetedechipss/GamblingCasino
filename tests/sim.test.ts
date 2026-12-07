import { describe, expect, it } from 'vitest';
import {
  advance,
  buy,
  buyZone,
  center,
  collect,
  dealerCellOf,
  dealtBy,
  hire,
  move,
  pileCap,
  priceOf,
  sell,
  seatRate,
  staffLevel,
  step,
  upgradeStaff,
  zoneAvailable,
} from '../src/sim/game.ts';
import type { GameState } from '../src/sim/types.ts';
import { formatMoney, formatNumber } from '../src/sim/format.ts';
import { autoPlay, content, newGame } from './helpers.ts';

const c = content;

/** Le patron va se placer derrière la table de départ. */
function patronDeals(s: GameState): void {
  s.player = center(dealerCellOf(c, s.equipment[0]!)!);
}

describe('nouvelle partie', () => {
  it('commence dans la cave avec un blackjack offert', () => {
    const s = newGame();
    expect(s.venueId).toBe('cave');
    expect(s.equipment).toHaveLength(1);
    expect(s.equipment[0]!.defId).toBe('blackjack');
    expect(s.equipment[0]!.prixPaye).toBe(0);
  });
  it('le blackjack suivant coûte 60 × 1,15', () => {
    expect(priceOf(newGame(), c, 'blackjack')).toBe(69);
    expect(priceOf(newGame(), c, 'machine-a-sous')).toBe(25);
  });
});

describe('économie', () => {
  it('revenu/s = revenu de la place × niveau × générosité × lieu', () => {
    const s = newGame();
    const e = s.equipment[0]!;
    patronDeals(s);
    expect(seatRate(s, c, e, 'moine-decomplexe')).toBeCloseTo(0.4 * 1 * 2.0 * 1);
  });
  it('les clients arrivent, jouent et l’argent tombe quand le patron distribue', () => {
    const s = newGame();
    patronDeals(s);
    advance(s, c, 60);
    expect(s.stats.totalEarned).toBeGreaterThan(5);
    // le patron ramasse tout seul la pile de la table où il distribue
    expect(s.stats.manualCollected).toBeGreaterThan(0);
  });
  it('la pile ne dépasse jamais le plafond', () => {
    const s = newGame();
    s.money = 1000;
    expect(hire(s, c, 'croupier').ok).toBe(true);
    advance(s, c, 600);
    for (const e of s.equipment) expect(e.pile).toBeLessThanOrEqual(pileCap(s, c, e) + 1e-9);
  });
  it('ramasser ajoute la pile à l’argent', () => {
    const s = newGame();
    s.equipment[0]!.pile = 12;
    const before = s.money;
    const pile = s.equipment[0]!.pile;
    expect(collect(s, c, s.equipment[0]!.uid, 'patron')).toBeCloseTo(pile);
    expect(s.money).toBeCloseTo(before + pile);
    expect(s.equipment[0]!.pile).toBe(0);
  });
  it('acheter sans argent est refusé et l’argent ne descend jamais sous 0', () => {
    const s = newGame();
    s.money = 10;
    const r = buy(s, c, { defId: 'roulette', x: 0, y: 4, rot: 0 });
    expect(r.ok).toBe(false);
    expect(s.money).toBe(10);
  });
  it('acheter, déplacer gratuitement puis revendre à 50 %', () => {
    const s = newGame();
    s.money = 100;
    expect(buy(s, c, { defId: 'machine-a-sous', x: 5, y: 6, rot: 0 }).ok).toBe(true);
    expect(s.money).toBe(75);
    const uid = s.equipment[1]!.uid;
    expect(move(s, c, uid, 6, 6, 0).ok).toBe(true);
    expect(s.money).toBe(75);
    expect(sell(s, c, uid).ok).toBe(true);
    expect(s.money).toBe(75 + 12);
  });
  it('un client dont la table est déplacée s’en va sans rien casser', () => {
    const s = newGame();
    advance(s, c, 30);
    const seated = s.clients.find((q) => q.seat);
    expect(seated).toBeDefined();
    expect(move(s, c, s.equipment[0]!.uid, 5, 9, 0).ok).toBe(true);
    expect(seated!.phase).toBe('depart');
    advance(s, c, 30);
  });
});

describe('croupier', () => {
  it('sans personne derrière la table, les clients attendent et rien ne tombe', () => {
    const s = newGame();
    advance(s, c, 60);
    expect(s.clients.some((q) => q.phase === 'joue')).toBe(true);
    expect(s.stats.totalEarned).toBe(0);
    expect(dealtBy(s, c, s.equipment[0]!)).toBeNull();
  });
  it('une machine à sous tourne toute seule', () => {
    const s = newGame();
    s.money = 25;
    expect(buy(s, c, { defId: 'machine-a-sous', x: 13, y: 10, rot: 0 }).ok).toBe(true);
    expect(dealtBy(s, c, s.equipment[1]!)).toBe('machine');
  });
  it('loin de la table, le patron ne ramasse rien ; à côté, il ramasse sans cliquer', () => {
    const s = newGame();
    s.money = 1000;
    expect(hire(s, c, 'croupier').ok).toBe(true);
    advance(s, c, 90);
    expect(s.stats.manualCollected).toBe(0);
    expect(s.equipment[0]!.pile).toBeGreaterThan(2);
    s.player = { x: 10, y: 10.5 }; // juste devant les tabourets
    advance(s, c, 2);
    expect(s.stats.manualCollected).toBeGreaterThan(0);
  });
  it('un croupier embauché distribue à la place du patron', () => {
    const s = newGame();
    s.money = 1000;
    expect(hire(s, c, 'croupier').ok).toBe(true);
    // un croupier par table seulement
    expect(hire(s, c, 'croupier').ok).toBe(false);
    advance(s, c, 90);
    expect(typeof dealtBy(s, c, s.equipment[0]!)).toBe('object');
    expect(s.stats.totalEarned).toBeGreaterThan(5);
  });
});

describe('caissier', () => {
  it('ramasse l’argent tout seul', () => {
    const s = newGame();
    s.money = 1000;
    expect(hire(s, c, 'caissier').ok).toBe(true);
    expect(hire(s, c, 'caissier').ok).toBe(false);
    hire(s, c, 'croupier');
    advance(s, c, 180);
    expect(s.stats.staffCollected).toBeGreaterThan(0);
  });
  it('s’améliore jusqu’au niveau maximum', () => {
    const s = newGame();
    s.money = 1e9;
    hire(s, c, 'caissier');
    for (let i = 0; i < 10; i++) upgradeStaff(s, c, 'caissier');
    expect(staffLevel(s, 'caissier')).toBe(c.staff['caissier']!.niveauMax);
  });
});

describe('caves voisines', () => {
  it('on n’achète qu’une cave qui touche la sienne, et seulement avec assez d’argent', () => {
    const s = newGame();
    const zone = (id: string) => c.venues['cave']!.zones.find((z) => z.id === id)!;
    expect(zoneAvailable(s, c, zone('cellier'))).toBe(true);
    expect(zoneAvailable(s, c, zone('reserve'))).toBe(false);
    expect(buyZone(s, c, 'cellier').ok).toBe(false);
    s.money = 10_000;
    expect(buyZone(s, c, 'reserve').ok).toBe(false);
    expect(buyZone(s, c, 'cellier').ok).toBe(true);
    expect(s.money).toBe(10_000 - zone('cellier').prix);
    expect(buyZone(s, c, 'cellier').ok).toBe(false);
    expect(zoneAvailable(s, c, zone('reserve'))).toBe(true);
    // on peut maintenant poser une machine dans le cellier
    expect(buy(s, c, { defId: 'machine-a-sous', x: 1, y: 8, rot: 0 }).ok).toBe(true);
  });
});

describe('déterminisme', () => {
  it('même graine = même partie', () => {
    const a = newGame(7);
    const b = newGame(7);
    autoPlay(a, 300);
    autoPlay(b, 300);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });
});

describe('rythme (joueur automatique)', () => {
  it('premier achat en moins de 30 s, premier employé vers 3 min, cave remplie à 60 % en ~10 min', () => {
    const results = [1, 2, 3, 4, 5].map((seed) => {
      const s = newGame(seed);
      const m = autoPlay(s, 900);
      return { m, s };
    });
    console.log(
      'Rythme :',
      results.map(({ m, s }) => ({
        achat: m.firstPurchase?.toFixed(0),
        employe: m.firstStaff?.toFixed(0),
        auto: m.fullyAutomated?.toFixed(0),
        remplie60: m.fill60?.toFixed(0),
        objectif: s.objectiveIndex,
        equipements: s.equipment.length,
        argent: Math.round(s.money),
        revenu: s.stats.incomeRate.toFixed(1),
      })),
    );
    for (const { m } of results) {
      expect(m.firstPurchase).toBeDefined();
      expect(m.firstPurchase!).toBeLessThan(30);
      expect(m.firstStaff).toBeDefined();
      expect(m.firstStaff!).toBeGreaterThan(90);
      expect(m.firstStaff!).toBeLessThan(300);
    }
    // Le joueur automatique place sans optimiser : on exige la cave pleine dans la majorité des parties.
    expect(results.filter(({ m }) => m.fill60 !== undefined && m.fill60 < 15 * 60).length).toBeGreaterThanOrEqual(3);
  });
});

describe('format des nombres', () => {
  it('écrit les grands nombres à la française', () => {
    expect(formatNumber(2.56)).toBe('2,5');
    expect(formatNumber(340.7)).toBe('340');
    expect(formatNumber(1234)).toBe('1,2 k');
    expect(formatNumber(3_400_000)).toBe('3,4 M');
    expect(formatNumber(5_600_000_000)).toBe('5,6 Md');
    expect(formatMoney(1000)).toBe('1 k $');
  });
});

describe('pas de faillite', () => {
  it('l’argent reste ≥ 0 sur une longue partie', () => {
    const s = newGame(3);
    for (let i = 0; i < 2000; i++) {
      step(s, c);
      expect(s.money).toBeGreaterThanOrEqual(0);
    }
  });
});
