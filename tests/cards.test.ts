import { describe, expect, it } from 'vitest';
import { checkMilestones, chooseCard, drawCards, rarityChance } from '../src/sim/cards.ts';
import {
  advance,
  breakAfter,
  buy,
  collect,
  dealerSpot,
  expel,
  layoutBonus,
  placesOf,
  priceOf,
  quality,
  seatRate,
  staffSpeed,
  STANDING,
  step,
  totalSeats,
  WALK,
} from '../src/sim/game.ts';
import { modsOf } from '../src/sim/mods.ts';
import type { Content, GameState, SimEvent } from '../src/sim/types.ts';
import { content, newGame } from './helpers.ts';

const c = content;
const solo = (id: string): Content => ({ ...c, npcs: { [id]: c.npcs[id]! } });

function game(cards: string[] = [], seed = 42): GameState {
  const s = newGame(seed);
  s.cartes = [...cards];
  s.player = { ...dealerSpot(c, s.equipment[0]!)! }; // le patron distribue au blackjack
  return s;
}
function addSlots(s: GameState, xs: number[], y = 20): void {
  s.money += 1e6;
  for (const x of xs) expect(buy(s, c, { defId: 'machine-a-sous', x, y, rot: 0 }).ok).toBe(true);
}

describe('les cartes en 4 raretés', () => {
  it('sont toutes dans cards.json, avec des effets connus', () => {
    // 29 cartes à 4 versions + 6 cartes uniques
    expect(Object.keys(c.cartes)).toHaveLength(29 * 4 + 6);
    expect(c.warnings.filter((w) => w.startsWith('Carte') || w.startsWith('cards.json'))).toEqual([]);
    const fam = new Set(Object.values(c.cartes).map((k) => k.famille));
    expect([...fam].sort()).toEqual(['bar', 'foule', 'luxe', 'machines', 'patron', 'scene', 'tables']);
    for (const r of ['commun', 'rare', 'epique', 'legendaire']) expect(Object.values(c.cartes).some((k) => k.rarete === r)).toBe(true);
  });
  it('3 cartes différentes proposées, jamais une carte déjà prise', () => {
    const s = game(['cousin-electricien:commun']);
    for (let i = 0; i < 30; i++) {
      const d = drawCards(s, c, 3);
      expect(new Set(d).size).toBe(3);
      expect(d).not.toContain('cousin-electricien:commun');
    }
  });
  it('un palier de gains franchi → un choix de cartes ; plusieurs paliers → les choix s’enchaînent', () => {
    const s = game();
    const ev: SimEvent[] = [];
    const [p1, p2] = c.venues['cave']!.paliersCartes;
    s.stats.totalEarned = p1! - 1;
    checkMilestones(s, c, ev);
    expect(s.offreCartes).toBeNull();
    s.stats.totalEarned = p2! + 1;
    checkMilestones(s, c, ev);
    expect(s.offreCartes).toHaveLength(3);
    expect(s.cartesEnAttente).toBe(1);
    expect(ev.filter((e) => e.type === 'carte-offre')).toHaveLength(1);
    const first = s.offreCartes![0]!;
    expect(chooseCard(s, c, 'pas-proposee').ok).toBe(false);
    expect(chooseCard(s, c, first, ev).ok).toBe(true);
    expect(s.cartes).toEqual([first]);
    expect(s.offreCartes).toHaveLength(3);
    expect(s.cartesEnAttente).toBe(0);
  });
  it('les paliers arrivent en jouant', () => {
    const s = game();
    for (let i = 0; i < 20000 && !s.offreCartes; i++) step(s, c);
    expect(s.offreCartes).not.toBeNull();
  });
});

describe('effets des cartes', () => {
  const slot = (s: GameState) => s.equipment.find((e) => e.defId === 'machine-a-sous')!;
  it('Cousin électricien, Temple du bouton, Nappe propre', () => {
    const s = game();
    addSlots(s, [26]);
    const m0 = seatRate(s, c, slot(s), 'mamie-jackpot');
    const t0 = seatRate(s, c, s.equipment[0]!, 'mamie-jackpot');
    s.cartes = ['cousin-electricien:rare'];
    expect(seatRate(s, c, slot(s), 'mamie-jackpot')).toBeCloseTo(m0 * 1.2);
    s.cartes = ['temple-du-bouton:legendaire'];
    expect(seatRate(s, c, slot(s), 'mamie-jackpot')).toBeCloseTo(m0 * 3);
    expect(seatRate(s, c, s.equipment[0]!, 'mamie-jackpot')).toBeCloseTo(t0 * 0.5);
    s.cartes = ['nappe-propre:commun'];
    expect(seatRate(s, c, s.equipment[0]!, 'mamie-jackpot')).toBeCloseTo(t0 * 1.1);
  });
  it('Effet domino et Ruche à néons', () => {
    const s = game();
    addSlots(s, [10, 12]); // deux machines qui se touchent
    const base = seatRate(s, c, slot(s), 'mamie-jackpot');
    s.cartes = ['effet-domino:commun'];
    expect(seatRate(s, c, slot(s), 'mamie-jackpot')).toBeCloseTo(base * 1.04);
    s.cartes = ['ruche-a-neons:commun'];
    expect(seatRate(s, c, slot(s), 'mamie-jackpot')).toBeCloseTo(base); // moins de 6 machines : rien
    addSlots(s, [14, 16, 18, 20, 22, 24, 26]); // une rangée de 9 machines qui se touchent
    addSlots(s, [10], 12); // et une 10e, seule dans son coin
    const groupe = layoutBonus(s, c, slot(s).uid).revenu;
    expect(seatRate(s, c, slot(s), 'mamie-jackpot')).toBeCloseTo(base * 1.15 * groupe);
    s.cartes = ['effet-domino:commun'];
    expect(seatRate(s, c, slot(s), 'mamie-jackpot')).toBeCloseTo(base * groupe * (1 + 0.02 * 9));
  });
  it('Scotch miracle : plus de panne', () => {
    const s = game(['scotch-miracle:commun']);
    addSlots(s, [26]);
    slot(s).usure = breakAfter(c, slot(s)) + 100;
    advance(s, solo('josette-petite-monnaie'), 120);
    expect(slot(s).panne).toBe(false);
  });
  it('Table complète et Croupier télépathe : bonus quand toutes les places sont prises', () => {
    const s = game(['table-complete:commun', 'croupier-telepathe:commun']);
    const t = s.equipment[0]!;
    const base = seatRate(s, c, t, 'mamie-jackpot');
    t.pleinDepuis = 60 * 10; // pleine depuis 10 minutes
    expect(seatRate(s, c, t, 'mamie-jackpot')).toBeCloseTo(base * 1.2 * 1.1);
    t.pleinDepuis = 60 * 60;
    expect(seatRate(s, c, t, 'mamie-jackpot')).toBeCloseTo(base * 1.2 * 1.2);
    // en jeu : la table finit par être pleine
    const s2 = game(['table-complete:commun']);
    let full = false;
    for (let i = 0; i < 6000 && !full; i++) {
      step(s2, c);
      full = s2.equipment[0]!.pleinDepuis > 0;
    }
    expect(full).toBe(true);
  });
  it('Chaises en plus : une place de plus par table, et quelqu’un s’y assoit', () => {
    const s = game(['chaises-en-plus:epique']);
    expect(placesOf(s, c, s.equipment[0]!)).toHaveLength(4);
    expect(totalSeats(s, c)).toBe(4);
    let used = false;
    for (let i = 0; i < 12000 && !used; i++) {
      step(s, c);
      used = s.clients.some((q) => q.seat?.index === 3 && q.phase === 'joue');
    }
    expect(used).toBe(true);
  });
  it('Club privé : moins de 6 tables, chacune +20 % (commun) à +150 % (légendaire)', () => {
    const s = game();
    const base = seatRate(s, c, s.equipment[0]!, 'mamie-jackpot');
    s.cartes = ['club-prive:commun'];
    expect(seatRate(s, c, s.equipment[0]!, 'mamie-jackpot')).toBeCloseTo(base * 1.2);
    s.cartes = ['club-prive:legendaire'];
    expect(seatRate(s, c, s.equipment[0]!, 'mamie-jackpot')).toBeCloseTo(base * 2.5);
  });
  it('Tracts, Happy hour, Petits fours, Tapis presque rouge, Employé du mois, Faux marbre', () => {
    const s = game(['tracts:commun', 'happy-hour:epique', 'petits-fours:commun', 'tapis-presque-rouge:commun', 'employe-du-mois:commun', 'faux-marbre:commun']);
    const m = modsOf(s, c);
    expect(m.arrivees).toBeCloseTo(1.1 * 2);
    expect(m.generosite).toBeCloseTo(0.7);
    expect(m.patience).toBeCloseTo(1.1);
    expect(m.rares).toBeCloseTo(1.2);
    expect(staffSpeed(s, c, 'caissier')).toBeCloseTo(WALK * 1.15);
    // la cave est limitée à 1 étoile, le faux marbre la fait passer à 1,5
    expect(quality(s, c).stars).toBe(1.5);
  });
  it('Tout le monde debout : quand tout est pris, on joue debout à 50 %', () => {
    const s = game(['tout-le-monde-debout:rare']);
    let standing = false;
    for (let i = 0; i < 12000 && !standing; i++) {
      step(s, c);
      standing = s.clients.some((q) => q.seat && q.seat.index >= STANDING && q.phase === 'joue');
    }
    expect(standing).toBe(true);
    expect(seatRate(s, c, s.equipment[0]!, 'mamie-jackpot', true)).toBeCloseTo(seatRate(s, c, s.equipment[0]!, 'mamie-jackpot') * 0.5);
  });
  it('Car de retraités : 12 mamies toutes les 3 minutes', () => {
    const s = game(['car-de-retraites:legendaire']);
    const before = s.seen['mamie-jackpot'] ?? 0;
    // seul le Stagiaire vient de lui-même : les mamies n'arrivent qu'en car
    const only: Content = { ...c, npcs: { ...solo('stagiaire-comptable').npcs, 'mamie-jackpot': { ...c.npcs['mamie-jackpot']!, poids: 0 } } };
    advance(s, only, 181 + 12 * 0.6);
    expect((s.seen['mamie-jackpot'] ?? 0) - before).toBe(12);
  });
  it('Baleine apprivoisée : la Baleine vient même dans la cave', () => {
    const s = game(['baleine-apprivoisee:legendaire']);
    advance(s, c, 302);
    expect(s.seen['la-baleine']).toBe(1);
  });
  it('Sosie de star : décoration ×3', () => {
    const s = game(['sosie-de-star:legendaire']);
    addSlots(s, [26]);
    s.money = 1e6;
    expect(buy(s, c, { defId: 'bar', x: 22, y: 16, rot: 0 }).ok).toBe(true);
    expect(layoutBonus(s, c, slot(s).uid).patience).toBeCloseTo(1.6);
  });
  it('Patron tactile : ramasser à la main ×3', () => {
    const s = game(['patron-tactile:epique']);
    s.equipment[0]!.pile = 10;
    const m = s.money;
    expect(collect(s, c, s.equipment[0]!.uid, 'patron')).toBeCloseTo(30);
    expect(s.money).toBeCloseTo(m + 30);
  });
  it('Tricheur repenti : expulser rapporte 60 s de revenu', () => {
    const s = game(['tricheur-repenti:epique']);
    s.stats.incomeRate = 2;
    const only = solo('tricheur-a-fausse-moustache');
    for (let i = 0; i < 4000 && !s.clients.some((q) => q.triche && q.phase === 'joue'); i++) step(s, only);
    const cheat = s.clients.find((q) => q.triche && q.phase === 'joue')!;
    const m = s.money;
    const rate = s.stats.incomeRate;
    expel(s, c, cheat, 'patron', []);
    expect(s.money).toBeCloseTo(m + rate * 60);
  });
  it('Bouche-à-oreille : un client content fait parfois venir quelqu’un', () => {
    const s = game(['bouche-a-oreille:epique']);
    expect(modsOf(s, c).boucheAOreille).toBeCloseTo(0.3);
  });
  it('le prix des équipements ne change pas sans effet « prix »', () => {
    expect(priceOf(game(['cousin-electricien:commun']), c, 'machine-a-sous')).toBe(25);
  });
});

describe('raretés des tirages', () => {
  it('légendaires très rares dans la cave, moins rares plus loin ; le trèfle double les chances', () => {
    const s = newGame();
    const cave = rarityChance(s, c, 'legendaire');
    expect(cave).toBeLessThan(0.01);
    expect(rarityChance(s, c, 'commun')).toBeGreaterThan(0.6);
    const loin = { ...s, venueId: 'arriere-salle' };
    expect(rarityChance(loin, c, 'legendaire')).toBeGreaterThan(cave * 2);
    s.cartes = ['trefle-a-quatre-feuilles:epique'];
    expect(rarityChance(s, c, 'legendaire')).toBeGreaterThan(cave * 1.3);
  });
  it('chaque trait a une rareté et un dessin', () => {
    for (const t of Object.values(c.traits)) {
      expect(['commun', 'rare', 'epique', 'legendaire']).toContain(t.rarete);
      expect(t.illustration, t.id).toMatch(/^(jeu|perso|client|patron|fx):/);
    }
  });
});
