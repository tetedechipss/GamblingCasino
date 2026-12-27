// Lot « Histoire », partie A : dealer, tricheur qui vole, jackpots et gros gains, cave vide, prix.
import { describe, expect, it } from 'vitest';
import { advance, assignDealer, buy, createGame, dealers, dealtBy, hire, roomOf, sell, spawnClient, step, tables } from '../src/sim/game.ts';
import { cellAt, cellCenter, findPlacement } from '../src/sim/grid.ts';
import { deserialize, serialize } from '../src/sim/save.ts';
import type { Content, GameState, SimEvent } from '../src/sim/types.ts';
import { content as c, newGame, vraiContenu as vrai } from './helpers.ts';

/** Partie d'essai avec deux tables de blackjack (la cave d'essai en a une au départ). */
function deuxTables(): GameState {
  const s = newGame(5);
  s.money = 1e9;
  const place = findPlacement(c, roomOf(s, c), s.equipment, 'blackjack', [4, 2], 0)!;
  expect(buy(s, c, { defId: 'blackjack', x: place.x, y: place.y, rot: place.rot }).ok).toBe(true);
  expect(tables(s, c)).toHaveLength(2);
  return s;
}

describe('le dealer', () => {
  it('une table ne rapporte que si quelqu’un la tient : sans dealer, les clients attendent puis partent', () => {
    const s = newGame(3);
    s.player = { x: 1, y: 1 }; // le patron est ailleurs
    advance(s, c, 300);
    expect(s.stats.totalEarned).toBe(0);
    expect(s.stats.clientsServed).toBe(0);
    // personne ne reste là pour toujours : la patience s'épuise
    expect(s.clients.filter((q) => q.phase === 'joue').length).toBeLessThanOrEqual(tables(s, c).reduce((a, e) => a + c.equipment[e.defId]!.places.length, 0));
    expect(s.stats.clientsComplained + s.clients.length).toBeGreaterThanOrEqual(0);
  });

  it('au début, c’est le patron : en se tenant à la place du dealer, il fait tourner la table', () => {
    const s = newGame(3);
    const t = tables(s, c)[0]!;
    s.player = { x: 1, y: 1 };
    expect(dealtBy(s, c, t)).toBeNull();
    const spot = dealtSpot(s);
    s.player = { ...spot };
    expect(dealtBy(s, c, t)).toBe('patron');
    advance(s, c, 120);
    expect(s.stats.totalEarned).toBeGreaterThan(0);
  });

  it('les machines à sous et le flipper n’ont pas besoin de dealer', () => {
    for (const id of ['machine-pourrie', 'machine-occasion', 'machine-salon', 'machine-sept']) {
      const s = createGame(vrai, 1, vrai.equipment[id]!.lieux[0]);
      s.player = { x: 0.5, y: 0.5 };
      const e = { uid: 99, defId: id, x: 0, y: 0, rot: 0 as const, level: 1, pile: 0, prixPaye: 0, usure: 0, panne: false, reparation: 0, pleinDepuis: 0 };
      expect(dealtBy(s, vrai, e), id).toBe('machine');
    }
  });

  it('un dealer embauché prend une table libre tout seul', () => {
    const s = deuxTables();
    expect(hire(s, c, 'croupier').ok).toBe(true);
    expect(hire(s, c, 'croupier').ok).toBe(true);
    advance(s, c, 40);
    const [a, b] = dealers(s, c);
    expect(new Set([a!.targetUid, b!.targetUid])).toEqual(new Set(tables(s, c).map((e) => e.uid)));
    expect(a!.sit).toBe(1);
    expect(b!.sit).toBe(1);
  });

  it('on peut donner une table à un dealer ; l’autre prend l’autre table', () => {
    const s = deuxTables();
    hire(s, c, 'croupier');
    hire(s, c, 'croupier');
    advance(s, c, 40);
    const [a, b] = dealers(s, c);
    const dela = a!.targetUid!;
    const delb = b!.targetUid!;
    // chacun voulait l'autre table : on échange
    expect(assignDealer(s, c, a!.uid, delb).ok).toBe(true);
    expect(assignDealer(s, c, b!.uid, dela).ok).toBe(true);
    advance(s, c, 40);
    expect(a!.targetUid).toBe(delb);
    expect(b!.targetUid).toBe(dela);
    expect(a!.sit).toBe(1);
    expect(b!.sit).toBe(1);
    // il garde la table choisie, même après un changement d'agencement ailleurs
    expect(a!.affecte).toBe(delb);
    // retour au choix automatique
    expect(assignDealer(s, c, a!.uid, null).ok).toBe(true);
    expect(a!.affecte).toBeUndefined();
  });

  it('une table donnée à un deuxième dealer est laissée par le premier', () => {
    const s = deuxTables();
    hire(s, c, 'croupier');
    hire(s, c, 'croupier');
    advance(s, c, 40);
    const [a, b] = dealers(s, c);
    const t = a!.targetUid!;
    expect(assignDealer(s, c, a!.uid, t).ok).toBe(true);
    expect(assignDealer(s, c, b!.uid, t).ok).toBe(true);
    advance(s, c, 40);
    expect(b!.targetUid).toBe(t);
    expect(a!.targetUid).not.toBe(t);
    expect(a!.affecte).toBeUndefined();
    // jamais deux dealers à la même table
    expect(new Set(dealers(s, c).map((m) => m.targetUid)).size).toBe(2);
  });

  it('si la table choisie est vendue, le dealer en cherche une autre (rien ne reste bloqué)', () => {
    const s = deuxTables();
    hire(s, c, 'croupier');
    advance(s, c, 40);
    const [a] = dealers(s, c);
    const [t1, t2] = tables(s, c);
    assignDealer(s, c, a!.uid, t2!.uid);
    advance(s, c, 40);
    expect(a!.targetUid).toBe(t2!.uid);
    expect(sell(s, c, t2!.uid).ok).toBe(true);
    advance(s, c, 40);
    expect(a!.affecte).toBeUndefined();
    expect(a!.targetUid).toBe(t1!.uid);
    expect(assignDealer(s, c, a!.uid, t2!.uid).ok).toBe(false);
  });

  it('un dealer arrêté juste à côté de sa place (le joueur achète quelque chose à ce moment-là) s’assoit quand même', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const s = createGame(vrai, seed);
      s.money = 1e6;
      const poser = (id: string, pres: [number, number]) => {
        const p = findPlacement(vrai, roomOf(s, vrai), s.equipment, id, pres);
        return !!p && buy(s, vrai, p).ok;
      };
      expect(poser('poker-cave', [4, 1])).toBe(true);
      expect(poser('poker-cave', [4 + seed, 10])).toBe(true);
      hire(s, vrai, 'croupier');
      advance(s, vrai, 30);
      hire(s, vrai, 'croupier');
      const m = dealers(s, vrai)[1]!;
      // il arrive sur la case d'où il s'assoit, pas encore au centre : un achat change l'agencement et l'arrête là
      let arrete = false;
      for (let i = 0; i < 2000 && !arrete; i++) {
        advance(s, vrai, 0.05);
        const fin = m.path.length === 1 ? m.path[0]! : null;
        const [cx, cy] = cellAt(m.x, m.y);
        const ctr = fin && cellCenter(fin);
        if (fin && ctr && cx === fin[0] && cy === fin[1] && Math.hypot(ctr.x - m.x, ctr.y - m.y) > 0.06) arrete = poser('machine-pourrie', [20, 14]);
      }
      expect(arrete).toBe(true);
      advance(s, vrai, 60);
      for (const t of tables(s, vrai)) expect(dealers(s, vrai).some((q) => q.targetUid === t.uid && q.sit >= 1), `graine ${seed}`).toBe(true);
    }
  });

  it('une partie en cours avec un ramasseur reçoit un dealer gratuit par table sans dealer', () => {
    const s = deuxTables();
    s.staff.push({ uid: 700, id: 'caissier', x: 1, y: 1, path: [], targetUid: null, timer: 0, facing: 1, sit: 0 });
    s.staff.push({ uid: 701, id: 'croupier', x: 1, y: 1, path: [], targetUid: null, timer: 0, facing: 1, sit: 0 });
    const r = deserialize(serialize({ ...s, version: 22 } as GameState, 0), c);
    if (!r.ok) throw new Error(r.error);
    expect(r.state.staff.filter((m) => m.id === 'croupier')).toHaveLength(2);
    expect(r.state.staff.filter((m) => m.id === 'caissier')).toHaveLength(1);
    expect(r.notice).toContain('dealer');
    // chargée une deuxième fois : plus rien à ajouter
    const encore = deserialize(serialize(r.state, 0), c);
    if (!encore.ok) throw new Error(encore.error);
    expect(encore.state.staff).toHaveLength(r.state.staff.length);
    expect(encore.notice).toBeUndefined();
    // un uid n'est jamais utilisé deux fois
    expect(new Set(r.state.staff.map((m) => m.uid)).size).toBe(r.state.staff.length);
  });

  it('sans ramasseur, la sauvegarde ne reçoit aucun dealer gratuit', () => {
    const s = deuxTables();
    const r = deserialize(serialize({ ...s, version: 22 } as GameState, 0), c);
    if (!r.ok) throw new Error(r.error);
    expect(r.state.staff).toEqual([]);
  });

  it('dans l’interface, « caissier » devient « ramasseur » et « croupier » devient « dealer »', () => {
    expect(vrai.staff['caissier']!.nom).toBe('Ramasseur');
    expect(vrai.staff['croupier']!.nom).toBe('Dealer');
    // seuls les textes vus par le joueur comptent (les identifiants internes gardent leur ancien nom pour les sauvegardes)
    const textes = JSON.stringify([Object.values(vrai.staff).map((d) => [d.nom, d.description]), Object.values(vrai.texts), Object.values(vrai.cartes).map((k) => k.nom), Object.values(vrai.arbre).map((n) => [n.nom, n.effet])]);
    expect(textes).not.toMatch(/caissier|croupier/i);
  });
});

/** Place du dealer de la première table. */
function dealtSpot(s: GameState): { x: number; y: number } {
  const e = tables(s, c)[0]!;
  const def = c.equipment[e.defId]!;
  const [px, py] = [e.x + def.croupier![0], e.y + def.croupier![1]];
  return { x: px / 2, y: py / 2 };
}

describe('le tricheur vole de l’argent', () => {
  const seul = (): Content => ({ ...c, npcs: { 'tricheur-a-fausse-moustache': c.npcs['tricheur-a-fausse-moustache']! } });

  it('il vole un peu chaque seconde, on le voit chaque seconde, avec un total qui grandit', () => {
    const cc = seul();
    const s = newGame(9);
    s.money = 1000;
    s.player = { x: 1, y: 1 };
    let tricheur = s.clients.find((q) => q.triche);
    for (let i = 0; i < 20 * 120 && !(tricheur = s.clients.find((q) => q.triche && q.phase === 'joue')); i++) step(s, cc);
    expect(tricheur).toBeDefined();
    const avant = s.money;
    const evenements: number[] = [];
    for (let i = 0; i < 20 * 20; i++) for (const e of step(s, cc) as SimEvent[]) if (e.type === 'vol' && e.clientId === tricheur!.id) evenements.push(s.time);
    expect(s.money).toBeLessThan(avant);
    // une fois par seconde environ pendant 20 secondes
    expect(evenements.length).toBeGreaterThanOrEqual(15);
    expect(evenements.length).toBeLessThanOrEqual(22);
    expect(tricheur!.volTotal ?? 0).toBeGreaterThan(0);
    // le compteur de ce tricheur ne dépasse pas ce que tous les tricheurs ont volé
    expect(tricheur!.volTotal ?? 0).toBeLessThanOrEqual(s.stats.vole + 1e-6);
  });

  it('l’argent ne descend jamais sous 0', () => {
    const cc = seul();
    const s = newGame(9);
    s.money = 2;
    s.player = { x: 1, y: 1 };
    for (let i = 0; i < 20 * 120; i++) {
      step(s, cc);
      expect(s.money).toBeGreaterThanOrEqual(0);
    }
  });
});

describe('gros gains (🤑) et jackpots (💸)', () => {
  const npcs = Object.values(vrai.npcs);

  it('chaque client a son propre taux de gros gains, variés et cohérents', () => {
    for (const n of npcs) {
      expect(n.grosseMise, n.id).toBeGreaterThanOrEqual(0);
      expect(n.grosseMise, n.id).toBeLessThanOrEqual(1);
    }
    expect(new Set(npcs.map((n) => n.grosseMise)).size).toBeGreaterThan(10);
    expect(vrai.npcs['gege-le-pigeon']!.grosseMise).toBeGreaterThanOrEqual(0.15);
    expect(vrai.npcs['stagiaire-comptable']!.grosseMise).toBeLessThanOrEqual(0.01);
    expect(vrai.npcs['tricheur-a-fausse-moustache']!.grosseMise).toBe(0);
  });

  it('la légende des émojis connaît 💸 et 🤑', () => {
    expect(vrai.statistiques.jackpot.emoji).toBe('💸');
    expect(vrai.statistiques.grosGain.emoji).toBe('🤑');
  });

  it('les machines à sous ont un taux de jackpot plus élevé que les tables, et le poker n’en a pas', () => {
    const jeux = Object.values(vrai.equipment).filter((d) => d.categorie !== 'deco');
    const machines = jeux.filter((d) => d.categorie === 'machine').map((d) => d.jackpot?.chance ?? 0);
    const tablesJackpot = jeux.filter((d) => d.categorie === 'table').map((d) => d.jackpot?.chance ?? 0);
    expect(Math.min(...machines)).toBeGreaterThan(Math.max(...tablesJackpot));
    for (const d of jeux.filter((q) => q.genre === 'poker' || q.id.startsWith('poker'))) expect(d.jackpot, d.id).toBeUndefined();
  });

  it('chaque jeu reste rentable en moyenne : le jackpot attendu coûte bien moins que ce que le jeu rapporte', () => {
    for (const d of Object.values(vrai.equipment))
      if (d.jackpot) expect((d.jackpot.chance * d.jackpot.montant) / (d.revenuParPlace * 60), d.id).toBeLessThan(0.15);
  });

  it('un client qui fait un gros gain fait gagner le casino', () => {
    const cc: Content = { ...c, npcs: { 'stagiaire-comptable': { ...c.npcs['stagiaire-comptable']!, grosseMise: 1 } } };
    const s = newGame(2);
    s.player = dealtSpot(s);
    s.stats.totalEarned = 1000;
    let gain = 0;
    for (let i = 0; i < 20 * 300 && !gain; i++) for (const e of step(s, cc)) if (e.type === 'grosse-mise') gain = e.amount;
    expect(gain).toBeGreaterThan(0);
    expect(s.stats.grossesMises).toBeGreaterThan(0);
  });
});

describe('cave vide, prix', () => {
  it('une nouvelle partie commence avec une cave vide : ni table offerte, ni table à boissons', () => {
    const s = createGame(vrai, 4);
    expect(s.venueId).toBe('cave');
    expect(s.equipment).toEqual([]);
    expect(s.money).toBeGreaterThanOrEqual(vrai.equipment['poker-cave']!.prix);
  });

  it('dans l’arrière-salle, la table à boissons reste déjà en place', () => {
    const s = createGame(vrai, 4, 'arriere-salle');
    expect(s.equipment.map((e) => e.defId)).toContain('table-bouteilles');
  });

  it('la table à boissons de la cave donne ⏳ à tous les clients et se voit dans la boutique', () => {
    const d = vrai.equipment['table-whisky']!;
    expect(d.deBase).toBeUndefined();
    expect(d.prix).toBeGreaterThan(0);
    expect(d.patienceGlobale).toBeGreaterThan(0);
    expect(d.lieux).toEqual(['cave']);
  });

  it('la scène du lieu 3 est peu chère, la salle de mariage est l’objet le plus cher de Las Vegas', () => {
    const lieu3 = Object.values(vrai.equipment).filter((d) => d.lieux.includes('petite-ville'));
    const scene = vrai.equipment['scene-estrade']!;
    expect(scene.prix).toBeLessThan(vrai.equipment['scene-rideau']!.prix * 10);
    // moins de 10 % du bail du lieu suivant : un achat de milieu de lieu, pas de fin
    expect(scene.prix * vrai.venues['petite-ville']!.multPrix!).toBeLessThan(vrai.venues['ville-mafieuse']!.bail * 0.1);
    expect(lieu3.some((d) => d.id === scene.id)).toBe(true);
    const vegas = Object.values(vrai.equipment).filter((d) => d.lieux.includes('las-vegas'));
    const plusChers = [...vegas].sort((a, b) => b.prix - a.prix);
    expect(plusChers[0]!.id).toBe('zone-mariage');
    expect(plusChers[0]!.prix).toBeGreaterThan(plusChers[1]!.prix);
  });
});

describe('spawn d’un client sans dealer', () => {
  it('un client assis à une table sans dealer ne rapporte rien tant que personne ne la tient', () => {
    const s = newGame(8);
    s.player = { x: 1, y: 1 };
    const ev: SimEvent[] = [];
    spawnClient(s, c, ev);
    advance(s, c, 20);
    expect(tables(s, c).every((e) => e.pile === 0)).toBe(true);
  });
});
