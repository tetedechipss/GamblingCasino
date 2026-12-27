import { describe, expect, it } from 'vitest';
import {
  advance,
  breakAfter,
  bringFriend,
  buy,
  buyZone,
  createGame,
  darkEnough,
  collect,
  dealerSpot,
  dealtBy,
  flaneurs,
  spectacleEnCours,
  startPosition,
  venueOf,
  maxFlaneurs,
  hire,
  hirePrice,
  seatSpot,
  move,
  movePlayer,
  pileCap,
  priceOf,
  sell,
  seatRate,
  staffLevel,
  step,
  upgradeStaff,
  zoneAvailable,
} from '../src/sim/game.ts';
import type { Content, GameState, SimEvent } from '../src/sim/types.ts';
import { formatMoney, formatNumber } from '../src/sim/format.ts';
import { autoPlay, content, newGame, vraiContenu } from './helpers.ts';
import { jouer } from '../tools/balance/bot.ts';

const c = content;

/** Le patron va s'asseoir à la place du croupier de la table de départ. */
function patronDeals(s: GameState): void {
  s.player = { ...dealerSpot(c, s.equipment[0]!)! };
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
    const r = buy(s, c, { defId: 'roulette', x: 10, y: 19, rot: 0 });
    expect(r.ok).toBe(false);
    expect(s.money).toBe(10);
  });
  it('acheter, déplacer gratuitement puis revendre à 50 %', () => {
    const s = newGame();
    s.money = 100;
    expect(buy(s, c, { defId: 'machine-a-sous', x: 10, y: 12, rot: 0 }).ok).toBe(true);
    expect(s.money).toBe(75);
    const uid = s.equipment[1]!.uid;
    expect(move(s, c, uid, 12, 12, 0).ok).toBe(true);
    expect(s.money).toBe(75);
    expect(sell(s, c, uid).ok).toBe(true);
    expect(s.money).toBe(75 + 12);
  });
  it('un client dont la table est déplacée s’en va sans rien casser', () => {
    const s = newGame();
    advance(s, c, 30);
    const seated = s.clients.find((q) => q.seat);
    expect(seated).toBeDefined();
    expect(move(s, c, s.equipment[0]!.uid, 10, 18, 0).ok).toBe(true);
    expect(seated!.phase).toBe('depart');
    advance(s, c, 30);
  });
});

describe('s’asseoir', () => {
  it('un client marche jusqu’à côté de la table, puis s’installe au bord (petite animation)', () => {
    const s = newGame();
    const phases = new Set<string>();
    for (let i = 0; i < 1200 && !s.clients.some((q) => q.phase === 'joue'); i++) {
      step(s, c);
      for (const q of s.clients) phases.add(q.phase);
    }
    expect(phases.has('installe')).toBe(true);
    const cl = s.clients.find((q) => q.phase === 'joue')!;
    expect(cl.sit).toBe(1);
    const spot = seatSpot(c, s.equipment[0]!, cl.seat!.index)!;
    expect(Math.hypot(cl.x - spot.x, cl.y - spot.y)).toBeLessThan(0.01);
  });
  it('le croupier embauché s’assoit à sa place', () => {
    const s = newGame();
    s.money = 1000;
    hire(s, c, 'croupier');
    advance(s, c, 40);
    const m = s.staff[0]!;
    expect(m.sit).toBe(1);
    const spot = dealerSpot(c, s.equipment[0]!)!;
    expect(Math.hypot(m.x - spot.x, m.y - spot.y)).toBeLessThan(0.01);
  });
  it('un client qui a fini se lève puis repart', () => {
    const s = newGame();
    patronDeals(s);
    const seen = new Set<string>();
    for (let i = 0; i < 6000; i++) {
      step(s, c);
      for (const q of s.clients) seen.add(q.phase);
      if (seen.has('leve') && seen.has('depart')) break;
    }
    expect(seen.has('leve')).toBe(true);
  });
  it('acheter un objet ne fait pas lever le croupier d’une autre table', () => {
    const s = newGame();
    s.money = 1000;
    hire(s, c, 'croupier');
    advance(s, c, 40);
    expect(buy(s, c, { defId: 'machine-a-sous', x: 26, y: 20, rot: 0 }).ok).toBe(true);
    expect(s.staff[0]!.sit).toBe(1);
  });
});

describe('croupier', () => {
  it('le premier croupier coûte 80 $', () => {
    expect(hirePrice(newGame(), c, 'croupier')).toBe(80);
  });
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
    expect(buy(s, c, { defId: 'machine-a-sous', x: 26, y: 20, rot: 0 }).ok).toBe(true);
    expect(dealtBy(s, c, s.equipment[1]!)).toBe('machine');
  });
  it('loin de la table, le patron ne ramasse rien ; à côté, il ramasse sans cliquer', () => {
    const s = newGame();
    s.money = 1000;
    expect(hire(s, c, 'croupier').ok).toBe(true);
    advance(s, c, 90);
    expect(s.stats.manualCollected).toBe(0);
    expect(s.equipment[0]!.pile).toBeGreaterThan(2);
    s.player = { x: 9.5, y: 9.6 }; // juste devant la table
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
    // on peut en embaucher plusieurs, jusqu'au maximum de prix.json
    s.money = 1e9;
    const max = c.staff['caissier']!.max!;
    for (let i = 1; i < max; i++) expect(hire(s, c, 'caissier').ok).toBe(true);
    expect(hire(s, c, 'caissier').ok).toBe(false);
    s.staff = s.staff.slice(0, 1);
    s.money = 1000;
    hire(s, c, 'croupier');
    advance(s, c, 180);
    expect(s.stats.staffCollected).toBeGreaterThan(0);
  });
  it('un dealer s’améliore jusqu’au niveau maximum, les autres employés non', () => {
    const s = newGame();
    s.money = 1e9;
    hire(s, c, 'caissier');
    const dealer = s.staff.find((m) => m.id === 'croupier') ?? (hire(s, c, 'croupier'), s.staff.find((m) => m.id === 'croupier')!);
    const caissier = s.staff.find((m) => m.id === 'caissier')!;
    expect(upgradeStaff(s, c, caissier.uid).ok).toBe(false);
    expect(staffLevel(s, caissier)).toBe(1);
    for (let i = 0; i < 20; i++) upgradeStaff(s, c, dealer.uid);
    expect(staffLevel(s, dealer)).toBe(c.paliers.dealers.length + 1);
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
    expect(buy(s, c, { defId: 'machine-a-sous', x: 2, y: 16, rot: 0 }).ok).toBe(true);
  });
});

describe('clients spéciaux et collection', () => {
  it('un client vu pour la première fois rejoint la collection (une seule fois)', () => {
    const s = newGame();
    const found: string[] = [];
    for (let i = 0; i < 6000; i++) for (const e of step(s, c)) if (e.type === 'nouveau-client') found.push(e.npcId);
    expect(found.length).toBeGreaterThan(3);
    expect(new Set(found).size).toBe(found.length);
    for (const id of found) expect(s.seen[id]).toBeGreaterThan(0);
    // la Baleine ne vient pas dans la cave
    expect(s.seen['la-baleine']).toBeUndefined();
  });
  it('« amène un ami » fait arriver le client suivant presque tout de suite', () => {
    const s = newGame();
    s.spawnTimer = 30;
    expect(bringFriend(s, c, 0)).toBe(false);
    expect(s.spawnTimer).toBe(30);
    expect(bringFriend(s, c, 1)).toBe(true);
    expect(s.spawnTimer).toBeLessThan(2);
  });
  it('l’Influenceuse amène parfois quelqu’un', () => {
    const only = { ...c, npcs: { 'influenceuse-sans-abonnes': { ...c.npcs['influenceuse-sans-abonnes']!, lieux: [1], jeuxPreferes: [], jeuxExclusifs: false } } };
    const s = newGame(5);
    s.equipment.push({ uid: 50, defId: 'machine-a-sous', x: 12, y: 13, rot: 0, level: 1, pile: 0, prixPaye: 0, usure: 0, panne: false, reparation: 0, pleinDepuis: 0 });
    let said = 0;
    const lines = c.comportements['amene-ami']!.textes!;
    for (let i = 0; i < 4000; i++) for (const e of step(s, only)) if (e.type === 'say' && lines.includes(e.text)) said++;
    expect(said).toBeGreaterThan(0);
  });
  it('les Trois Ratons dépensent pour trois sur une seule place', () => {
    const s = newGame();
    s.player = { ...dealerSpot(c, s.equipment[0]!)! };
    const e = s.equipment[0]!;
    expect(seatRate(s, c, e, 'trois-ratons-sous-un-imper')).toBeCloseTo(3 * seatRate(s, c, e, 'mamie-jackpot'));
  });
});

describe('salles et jeux des clients', () => {
  const solo = (id: string) => ({ ...c, npcs: { [id]: c.npcs[id]! } });
  it('un client « seulement les machines à sous » ne s’assoit jamais au blackjack', () => {
    const only = solo('josette-petite-monnaie');
    const s = newGame(3); // seulement le blackjack de départ
    for (let i = 0; i < 4000; i++) step(s, only);
    // pas de machine à sous : il ne vient même pas
    expect(s.clients).toHaveLength(0);
    let seated = 0;
    // avec une machine à sous, il joue
    s.equipment.push({ uid: 50, defId: 'machine-a-sous', x: 12, y: 13, rot: 0, level: 1, pile: 0, prixPaye: 0, usure: 0, panne: false, reparation: 0, pleinDepuis: 0 });
    for (let i = 0; i < 4000; i++) {
      step(s, only);
      for (const k of s.clients) if (k.seat) expect(s.equipment.find((e) => e.uid === k.seat!.uid)!.defId).toBe('machine-a-sous');
      seated += s.clients.filter((k) => k.seat).length;
    }
    expect(seated).toBeGreaterThan(0);
  });
  it('un client « de préférence » va ailleurs si son jeu manque', () => {
    const only = { ...c, npcs: { 'mamie-jackpot': { ...c.npcs['mamie-jackpot']!, lieux: [1], jeuxExclusifs: false } } }; // de préférence (pas « seulement »)
    const s = newGame(3);
    let seated = 0;
    for (let i = 0; i < 4000; i++) {
      step(s, only);
      seated += s.clients.filter((k) => k.seat).length;
    }
    expect(seated).toBeGreaterThan(0);
  });
  it('un client absent des salles de la cave n’y vient jamais', () => {
    const only = solo('don-cannelloni');
    const s = newGame(3);
    for (let i = 0; i < 4000; i++) step(s, only);
    expect(s.clients).toHaveLength(0);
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

describe('rythme (joueur automatique de npm run balance)', () => {
  it('objectifs de la section 10 jusqu’au premier déménagement (médiane de 3 parties)', () => {
    const med = (xs: (number | undefined)[]) => {
      const a = xs.map((x) => x ?? Infinity).sort((p, q) => p - q);
      return a[Math.floor(a.length / 2)]!;
    };
    // sur les vrais lieux (pas la cave d'essai des autres tests)
    const parties = [1000, 8919, 16838].map((seed) => jouer(createGame(vraiContenu, seed), vraiContenu, { strategie: 'equilibre', duree: 45 * 60, stopApresDemenagement: true }).jalons);
    console.log('Rythme :', parties.map((j) => [j.premierAchat, j.premierEmploye, j.automatise, j.cavePleine, j.demenagement].map((t) => (t === undefined ? '—' : Math.round(t)))));
    // le patron automatique ramasse toutes les 15 s : le premier achat tombe vers 30 s au plus tard
    for (const j of parties) expect(j.premierAchat ?? Infinity).toBeLessThan(31);
    // le premier croupier coûte 80 $ (choix du créateur) : on l'embauche vers 1 min 30
    expect(med(parties.map((j) => j.premierEmploye))).toBeLessThan(4 * 60);
    expect(med(parties.map((j) => j.automatise))).toBeGreaterThan(6 * 60);
    expect(med(parties.map((j) => j.automatise))).toBeLessThan(14 * 60);
    expect(med(parties.map((j) => j.demenagement))).toBeGreaterThan(18 * 60);
    expect(med(parties.map((j) => j.demenagement))).toBeLessThan(34 * 60);
  }, 120_000);
});

describe('pannes et tricheurs', () => {
  const solo = (id: string): Content => ({ ...c, npcs: { [id]: c.npcs[id]! } });
  /** Partie avec une machine à sous en plus du blackjack. */
  function withSlot(seed = 4): GameState {
    const s = newGame(seed);
    s.money = 25;
    expect(buy(s, c, { defId: 'machine-a-sous', x: 26, y: 20, rot: 0 }).ok).toBe(true);
    return s;
  }
  it('une machine qui a beaucoup tourné tombe en panne et ne rapporte plus', () => {
    const only = solo('josette-petite-monnaie'); // ne joue qu'aux machines à sous
    const s = withSlot();
    const slot = s.equipment[1]!;
    slot.usure = breakAfter(c, slot) - 0.5;
    let broke = false;
    for (let i = 0; i < 2400 && !broke; i++) for (const e of step(s, only)) if (e.type === 'panne') broke = true;
    expect(broke).toBe(true);
    expect(slot.panne).toBe(true);
    const earned = s.stats.totalEarned;
    advance(s, only, 20);
    expect(s.stats.totalEarned).toBe(earned);
  });
  it('le patron répare une machine en restant à côté', () => {
    const s = withSlot();
    const slot = s.equipment[1]!;
    slot.panne = true;
    s.player = { x: 13, y: 11.3 }; // juste au-dessus de la machine
    advance(s, c, c.regles.panne.dureeReparation + 1);
    expect(slot.panne).toBe(false);
    expect(s.stats.reparations).toBe(1);
  });
  it('le bricoleur répare tout seul', () => {
    const s = withSlot();
    s.money = 1000;
    expect(hire(s, c, 'bricoleur').ok).toBe(true);
    s.equipment[1]!.panne = true;
    advance(s, c, 30);
    expect(s.equipment[1]!.panne).toBe(false);
  });
  it('un tricheur occupe sa place sans payer ; le videur l’expulse', () => {
    const only = solo('tricheur-a-fausse-moustache');
    const s = newGame();
    patronDeals(s);
    for (let i = 0; i < 4000 && !s.clients.some((q) => q.triche && q.phase === 'joue'); i++) step(s, only);
    expect(s.clients.some((q) => q.triche && q.phase === 'joue')).toBe(true);
    s.money = 100;
    advance(s, only, 10);
    expect(s.stats.totalEarned).toBe(0);
    // il vole le casino : 1,5 × le revenu d'une place, chaque seconde
    expect(s.stats.vole).toBeGreaterThan(0);
    expect(s.money).toBeLessThan(100);
    // jamais sous 0
    s.money = 0.01;
    advance(s, only, 5);
    expect(s.money).toBe(0);
    s.money = 1000;
    expect(hire(s, c, 'videur').ok).toBe(true);
    const videur = s.staff.find((m) => m.id === 'videur')!;
    let traine = false;
    let escorte = false;
    for (let i = 0; i < 800 && !s.stats.expulsions; i++) step(s, only);
    expect(s.stats.expulsions).toBeGreaterThan(0);
    // le videur traîne le tricheur jusqu'à la porte, puis reprend son poste
    for (let i = 0; i < 400; i++) {
      step(s, only);
      traine ||= s.clients.some((q) => q.phase === 'traine');
      escorte ||= videur.escorte != null;
    }
    expect(traine).toBe(true);
    expect(escorte).toBe(true);
    expect(videur.escorte ?? null).toBeNull();
    expect(s.clients.some((q) => q.phase === 'traine')).toBe(false);
  });
  it('le patron expulse un tricheur en restant à côté de lui', () => {
    const only = solo('tricheur-a-fausse-moustache');
    const s = newGame();
    patronDeals(s);
    for (let i = 0; i < 4000 && !s.clients.some((q) => q.triche && q.phase === 'joue'); i++) step(s, only);
    const cheat = s.clients.find((q) => q.triche && q.phase === 'joue')!;
    s.player = { x: cheat.x, y: cheat.y + 0.6 };
    advance(s, only, c.regles.tricheur.dureeExpulsion + 0.5);
    expect(s.stats.expulsions).toBe(1);
    expect(cheat.phase).toBe('traine');
    // le patron le tient : on ne peut plus le diriger jusqu'à la porte
    expect(s.patronEscorte).toBe(cheat.id);
    const p0 = { ...s.player };
    movePlayer(s, c, 1, 0);
    expect(Math.hypot(s.player.x - p0.x - 1, s.player.y - p0.y)).toBeGreaterThan(0.5);
    advance(s, only, 30);
    expect(s.clients.includes(cheat)).toBe(false);
    expect(s.patronEscorte ?? null).toBeNull();
  });
});

describe('salle pleine : les clients se baladent', () => {
  it('personne n’entre pour ressortir aussitôt ; au plus N flâneurs ; ils prennent une place libérée', () => {
    const s = newGame();
    patronDeals(s);
    const max = maxFlaneurs(s, c);
    expect(max).toBe(Math.floor((10 * 7) / c.regles.flaneurs.m2ParFlaneur));
    let rale = false;
    let maxVu = 0;
    let assisApresFlane = false;
    const flaneursVus = new Set<number>();
    for (let i = 0; i < 20 * 400; i++) {
      step(s, c);
      for (const q of s.clients) {
        if (q.phase === 'rale') rale = true;
        if (q.phase === 'flane') flaneursVus.add(q.id);
        else if (q.phase === 'joue' && flaneursVus.has(q.id)) assisApresFlane = true;
      }
      maxVu = Math.max(maxVu, flaneurs(s));
    }
    expect(rale).toBe(false);
    expect(flaneursVus.size).toBeGreaterThan(0);
    expect(maxVu).toBeLessThanOrEqual(max);
    expect(assisApresFlane).toBe(true);
  });
});

describe('jackpots et grosses mises', () => {
  /** Contenu avec un seul client et un blackjack au jackpot très fréquent. */
  function avec(npcId: string, chance: number, grosseMise?: number): Content {
    const bj = c.equipment['blackjack']!;
    const npc = c.npcs[npcId]!;
    return {
      ...c,
      equipment: { ...c.equipment, blackjack: { ...bj, jackpot: { chance, montant: 120 } } },
      // (le client est rendu disponible partout : ses salles et ses jeux se règlent dans l'atelier)
      npcs: { [npcId]: { ...npc, lieux: [1, 2, 3, 4, 5], qualiteMin: 1, jeuxPreferes: [], jeuxExclusifs: false, ...(grosseMise === undefined ? {} : { grosseMise }) } },
    };
  }
  function jusquA(s: GameState, cc: Content, type: SimEvent['type'], max = 6000): SimEvent | undefined {
    for (let i = 0; i < max; i++) for (const e of step(s, cc)) if (e.type === type) return e;
    return undefined;
  }
  it('jackpot : le casino paie, tout le monde se retourne, le gagnant ramasse puis s’en va', () => {
    const cc = avec('stagiaire-comptable', 0);
    const s = newGame();
    patronDeals(s);
    s.stats.totalEarned = 1000;
    for (let i = 0; i < 6000 && s.clients.filter((q) => q.phase === 'joue').length < 2; i++) step(s, cc);
    expect(s.clients.filter((q) => q.phase === 'joue').length).toBeGreaterThanOrEqual(2);
    cc.equipment['blackjack']!.jackpot!.chance = 2000; // presque à coup sûr au prochain pas
    s.money = 500;
    s.stats.incomeRate = 1000; // un casino qui gagne bien sa vie : le plafond de 30 s de revenus ne joue pas ici
    const ev = jusquA(s, cc, 'jackpot', 50);
    expect(ev?.type).toBe('jackpot');
    if (ev?.type !== 'jackpot') return;
    expect(ev.amount).toBe(120);
    expect(s.money).toBeLessThanOrEqual(500 - 120 + 5);
    expect(s.stats.nbJackpots).toBe(1);
    const gagnant = s.clients.find((q) => q.id === ev.clientId)!;
    expect(gagnant.fete?.type).toBe('jackpot');
    cc.equipment['blackjack']!.jackpot!.chance = 0; // plus d'autre jackpot pendant la suite
    // les voisins (à moins de 3 cases, ici toute la table) viennent voir, en gardant leur place
    const curieux = s.clients.filter((q) => q.phase === 'curieux');
    expect(curieux.length).toBeGreaterThan(0);
    for (const q of curieux) expect(q.seat).not.toBeNull();
    // le patron hurle (le joueur ne le dirige plus), puis s'évanouit… et se relève dès que le joueur le fait bouger
    expect(s.patronJackpot).toBeDefined();
    expect(s.patronKO).toBe(false);
    expect(spectacleEnCours(s)).toBe(true);
    const p0 = { ...s.player };
    movePlayer(s, cc, 0.3, 0);
    expect(s.player).toEqual(p0);
    const deals = s.stats.patronDealTime;
    advance(s, cc, 1);
    expect(s.stats.patronDealTime).toBe(deals);
    // un seul jackpot à la fois
    expect(s.stats.nbJackpots).toBe(1);
    advance(s, cc, c.regles.jackpot.ramassage);
    expect(gagnant.fete).toBeUndefined();
    expect(gagnant.phase).toBe('court');
    // les curieux sont retournés à leur place
    advance(s, cc, 3.5);
    for (const q of curieux) if (s.clients.includes(q)) expect(['vers-place', 'installe', 'joue', 'leve', 'depart']).toContain(q.phase);
    expect(curieux.some((q) => q.phase === 'joue')).toBe(true);
    // dernière seconde (koPatron) : le patron est par terre, et le joueur ne peut pas encore le relever
    expect(s.patronKO).toBe(true);
    movePlayer(s, cc, 0.1, 0);
    expect(s.patronKO).toBe(true);
    // le gagnant a fini de courir : il s'en va ; le spectacle (≈ 10 s) est fini
    advance(s, cc, c.regles.jackpot.course);
    expect(['leve', 'depart']).toContain(s.clients.includes(gagnant) ? gagnant.phase : 'depart');
    expect(s.patronJackpot).toBeUndefined();
    expect(spectacleEnCours(s)).toBe(false);
    expect(s.patronKO).toBe(true);
    movePlayer(s, cc, 0.1, 0);
    expect(s.patronKO).toBe(false);
  });
  it('jackpot : la perte est plafonnée à environ 30 secondes de revenus du casino', () => {
    const cc = avec('stagiaire-comptable', 0);
    const paye = (revenu: number): number => {
      const s = newGame();
      patronDeals(s);
      s.stats.totalEarned = 1000;
      for (let i = 0; i < 6000 && !s.clients.some((q) => q.phase === 'joue'); i++) step(s, cc);
      cc.equipment['blackjack']!.jackpot!.chance = 2000; // presque à coup sûr au prochain pas
      s.money = 1e6;
      s.stats.incomeRate = revenu;
      const ev = jusquA(s, cc, 'jackpot', 50);
      cc.equipment['blackjack']!.jackpot!.chance = 0;
      expect(ev?.type).toBe('jackpot');
      return ev?.type === 'jackpot' ? ev.amount : -1;
    };
    expect(c.regles.jackpot.plafondSecondes).toBe(30);
    // 30 s × 2 $/s = 60 $, au lieu des 120 $ annoncés (le revenu bouge un peu en 1 pas : ≈)
    expect(paye(2)).toBeGreaterThan(55);
    expect(paye(2)).toBeLessThan(65);
    // un casino qui gagne bien : le montant annoncé
    expect(paye(1000)).toBe(120);
    // jamais moins de 10 % du montant annoncé, même quand le casino ne gagne encore presque rien
    expect(paye(0)).toBeCloseTo(12);
  });
  it('jackpot plus gros que la caisse : l’argent tombe à 0, jamais en dessous', () => {
    const cc = avec('stagiaire-comptable', 2000);
    const s = newGame();
    patronDeals(s);
    s.stats.totalEarned = 1000;
    s.money = 30;
    s.stats.incomeRate = 1000;
    const ev = jusquA(s, cc, 'jackpot');
    expect(ev?.type === 'jackpot' && ev.amount).toBeLessThanOrEqual(31);
    expect(s.money).toBeGreaterThanOrEqual(0);
    expect(s.money).toBeLessThan(2);
  });
  it('pas de jackpot au tout début de la partie', () => {
    const cc = avec('stagiaire-comptable', 2000);
    const s = newGame();
    patronDeals(s);
    s.money = 1000;
    advance(s, cc, 20);
    expect(s.stats.totalEarned).toBeLessThan(c.regles.jackpot.apresGains);
    expect(s.stats.nbJackpots).toBe(0);
  });
  it('grosse mise : le client perd gros, le casino gagne budget × multBudget', () => {
    const cc = avec('papa-decouvert', 0, 1);
    const s = newGame();
    patronDeals(s);
    const ev = jusquA(s, cc, 'grosse-mise');
    expect(ev?.type).toBe('grosse-mise');
    if (ev?.type !== 'grosse-mise') return;
    expect(ev.amount).toBe(c.npcs['papa-decouvert']!.budget * c.regles.grosseMise.multBudget);
    expect(s.stats.grossesMises).toBe(ev.amount);
    const perdant = s.clients.find((q) => q.id === ev.clientId)!;
    expect(perdant.fete?.type).toBe('grosse-mise');
    // le patron saute de joie sur place : le joueur ne le dirige plus, mais il ne court plus
    expect(s.patronCourse).toBeDefined();
    const p0 = { ...s.player };
    advance(s, cc, 1);
    expect(Math.hypot(s.player.x - p0.x, s.player.y - p0.y)).toBeLessThan(1e-9);
    // pendant ce temps, pas de jackpot possible
    expect(spectacleEnCours(s)).toBe(true);
    // il hurle, s'évanouit ; le patron (loin de lui) ne le ramasse pas : il reste par terre
    advance(s, cc, c.regles.grosseMise.duree + 0.5);
    expect(perdant.phase).toBe('ko');
    expect(s.patronCourse).toBeUndefined();
    s.player = startPosition(venueOf(s, cc));
    advance(s, cc, c.regles.grosseMise.ko + 1);
    expect(perdant.phase).toBe('ko');
    expect(spectacleEnCours(s)).toBe(false);
    expect(s.patronEscorte ?? null).toBeNull();
    // le joueur amène le patron à côté de lui : il le relève et le raccompagne dehors, lentement
    s.player = { x: perdant.x + 0.6, y: perdant.y };
    advance(s, cc, 0.1);
    expect(perdant.phase).toBe('traine');
    expect(perdant.ruine).toBe(true);
    expect(s.patronEscorte).toBe(perdant.id);
    advance(s, cc, 60);
    expect(s.clients.includes(perdant)).toBe(false);
    expect(s.patronEscorte ?? null).toBeNull();
  });
  it('grosse mise : le videur marche jusqu’au client évanoui avant de le ramasser ; sinon il finit par se relever seul', () => {
    const cc = avec('papa-decouvert', 0, 1);
    const s = newGame();
    s.money = 10000;
    hire(s, cc, 'videur');
    patronDeals(s);
    const ev = jusquA(s, cc, 'grosse-mise');
    if (ev?.type !== 'grosse-mise') throw new Error('pas de grosse mise');
    const perdant = s.clients.find((q) => q.id === ev.clientId)!;
    const videur = s.staff.find((m) => m.id === 'videur')!;
    s.player = startPosition(venueOf(s, cc));
    let avant = { x: videur.x, y: videur.y };
    let ramasse = false;
    for (let i = 0; i < 1200 && !ramasse; i++) {
      avant = { x: videur.x, y: videur.y };
      step(s, cc);
      ramasse = perdant.phase === 'traine';
    }
    expect(ramasse).toBe(true);
    expect(videur.escorte).toBe(perdant.id);
    // juste avant, il était à côté de lui (il ne s'est pas téléporté)
    expect(Math.hypot(avant.x - perdant.x, avant.y - perdant.y)).toBeLessThan(1.6);
    // personne pour le ramasser : il se relève seul au bout d'un moment
    const s2 = newGame();
    patronDeals(s2);
    const ev2 = jusquA(s2, cc, 'grosse-mise');
    if (ev2?.type !== 'grosse-mise') throw new Error('pas de grosse mise');
    const p2 = s2.clients.find((q) => q.id === ev2.clientId)!;
    advance(s2, cc, c.regles.grosseMise.duree + 0.5);
    s2.player = startPosition(venueOf(s2, cc));
    advance(s2, cc, c.regles.grosseMise.ko + c.regles.grosseMise.attenteSol + 2);
    expect(s2.clients.includes(p2) ? p2.phase : 'depart').toBe('depart');
  });
  it('certains clients ne misent jamais gros (Gérard des cartons)', () => {
    expect(c.npcs['gerard-des-cartons']!.grosseMise).toBe(0);
    expect(c.npcs['cheikh-al-fortuna']!.grosseMise).toBeGreaterThan(c.npcs['papa-decouvert']!.grosseMise);
    const cc = avec('gerard-des-cartons', 0);
    const s = newGame();
    patronDeals(s);
    advance(s, cc, 300);
    expect(s.stats.nbGrossesMises).toBe(0);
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

describe('clients spéciaux (phase 3)', () => {
  const only = (id: string): Content => ({ ...content, npcs: { [id]: content.npcs[id]! } });
  it('le Vampire ne vient que si la salle est sombre', () => {
    const c = only('vampire-insomniaque');
    const dark = newGame();
    advance(dark, c, 120);
    expect(dark.seen['vampire-insomniaque'] ?? 0).toBeGreaterThan(0);
    expect(darkEnough(dark, c)).toBe(true);
    const lit = newGame();
    lit.money = 1e5;
    for (const x of [10, 14]) expect(buy(lit, c, { defId: 'neon', x, y: 12, rot: 0 }).ok).toBe(true);
    expect(darkEnough(lit, c)).toBe(false);
    advance(lit, c, 120);
    expect(lit.seen['vampire-insomniaque'] ?? 0).toBe(0);
  });
  it('le Plombier répare une machine en panne en passant, une fois par visite', () => {
    const c = only('plombier-egare');
    const s = newGame();
    s.money = 1e5;
    // une machine en panne juste à côté de l'entrée
    const v = content.venues['cave']!;
    let placed = false;
    for (let x = v.entree * 2 - 6; x <= v.entree * 2 + 6 && !placed; x += 2)
      for (let y = 16; y <= 22 && !placed; y += 2) placed = buy(s, c, { defId: 'machine-a-sous', x, y, rot: 0 }).ok;
    expect(placed).toBe(true);
    const m = s.equipment.find((e) => e.defId === 'machine-a-sous')!;
    m.panne = true;
    const ev: SimEvent[] = [];
    for (let i = 0; i < 4000 && m.panne; i++) ev.push(...step(s, c));
    expect(m.panne).toBe(false);
    expect(ev.some((e) => e.type === 'repare' && e.by === 'client')).toBe(true);
    expect(s.clients.some((q) => q.aRepare)).toBe(true);
  });
});
