// Retouches, lot 4 : les boissons, les bars et les serveurs.
import { describe, expect, it } from 'vitest';
import { advance, attractivite, buy, createGame, hire, hirePrice, layoutOf, move, newEquipment, patienceDeTous, quality, roomOf, sell, servir, spawnClient, STANDING, step } from '../src/sim/game.ts';
import { canPlace, drinkCells, findPlacement, reachableFrom, SUB } from '../src/sim/grid.ts';
import { deserialize, serialize } from '../src/sim/save.ts';
import type { Content, GameState, PlacedEquipment, SimEvent } from '../src/sim/types.ts';
import { random } from '../src/sim/rng.ts';
import { vraiContenu as c } from './helpers.ts';

/** Partie dans un lieu, avec de quoi acheter. */
function salle(lieu: string, seed = 5): GameState {
  const s = createGame(c, seed, lieu);
  s.money = 1e12;
  return s;
}

/** Chaque place de jeu, de croupier et chaque coin boisson reste accessible depuis la porte. */
function toutAccessible(s: GameState, contenu: Content = c): boolean {
  const l = layoutOf(s, contenu);
  const reach = reachableFrom(l, l.entrance);
  return l.needs.every((n) => n.cells.some(([x, y]) => x >= 0 && y >= 0 && x < l.w && y < l.h && reach[y * l.w + x] === 1));
}

const TABLES = { 'arriere-salle': 'table-bouteilles' } as const;

describe('la table à boissons de la cave : un achat qui rend tout le monde plus patient', () => {
  it('la cave est vide au départ, la table s’achète une fois, sans bloquer la salle', () => {
    const s = salle('cave');
    expect(s.equipment).toEqual([]);
    expect(c.equipment['table-whisky']!.deBase).toBeUndefined();
    const avant = patienceDeTous(s, c);
    expect(buy(s, c, { defId: 'table-whisky', x: 10, y: 10, rot: 0 }).ok).toBe(true);
    expect(patienceDeTous(s, c)).toBeCloseTo(avant * (1 + c.equipment['table-whisky']!.patienceGlobale!));
    expect(buy(s, c, { defId: 'table-whisky', x: 0, y: 0, rot: 0 }).reason).toContain('Pas plus de 1');
    expect(toutAccessible(s)).toBe(true);
  });
  it('elle se vend (la moitié du prix) et le bonus de patience disparaît', () => {
    const s = salle('cave');
    const avant = patienceDeTous(s, c);
    expect(buy(s, c, { defId: 'table-whisky', x: 10, y: 10, rot: 0 }).ok).toBe(true);
    const argent = s.money;
    expect(sell(s, c, s.equipment[0]!.uid).ok).toBe(true);
    expect(s.money).toBe(argent + Math.floor(c.equipment['table-whisky']!.prix / 2));
    expect(patienceDeTous(s, c)).toBe(avant);
  });
  it('les clients patientent vraiment plus longtemps avec elle', () => {
    const attente = (avecTable: boolean): number => {
      const s = salle('cave', 12);
      if (avecTable) buy(s, c, { defId: 'table-whisky', x: 10, y: 10, rot: 0 });
      const q = spawnClient(s, c, [], 'mamie-jackpot')!;
      q.phase = 'flane';
      q.path = [];
      const depart = q.patience;
      advance(s, c, 5);
      return depart - q.patience;
    };
    expect(attente(true)).toBeLessThan(attente(false));
  });
});

describe('la table à boissons de l’arrière-salle', () => {
  for (const [lieu, id] of Object.entries(TABLES)) {
    it(`${lieu} : déjà là, à côté de l’entrée, sans la bloquer`, () => {
      const s = salle(lieu);
      const t = s.equipment.find((e) => e.defId === id)!;
      expect(t).toBeDefined();
      const v = c.venues[lieu]!;
      // à moins de deux cases de la porte
      expect(Math.hypot(t.x / SUB - v.entree, t.y / SUB - (v.hauteur - 1))).toBeLessThanOrEqual(2);
      // la salle de départ reste valide, allée de l'entrée comprise
      for (const e of s.equipment) expect(canPlace(c, roomOf(s, c), s.equipment, e, e.uid), e.defId).toEqual({ ok: true });
      expect(toutAccessible(s)).toBe(true);
    });
    it(`${lieu} : on peut la déplacer, mais ni la vendre ni en acheter une autre`, () => {
      const s = salle(lieu);
      const t = s.equipment.find((e) => e.defId === id)!;
      expect(sell(s, c, t.uid).ok).toBe(false);
      expect(buy(s, c, { defId: id, x: 0, y: 0, rot: 0 }).ok).toBe(false);
      expect(move(s, c, t.uid, 0, 0, 0).ok).toBe(true);
    });
  }
});

describe('les clients se servent eux-mêmes (lieux 1 à 3)', () => {
  /** La cave avec plusieurs machines, et seulement des clients patients. */
  function cavePleine(seed = 8): GameState {
    const s = salle('cave', seed);
    // la cave commence vide : table de poker et table à boissons achetées d'abord
    expect(buy(s, c, { defId: 'poker-cave', x: 6, y: 1, rot: 0 }).ok).toBe(true);
    expect(buy(s, c, { defId: 'table-whisky', x: 10, y: 10, rot: 0 }).ok).toBe(true);
    for (const [x, y] of [[0, 0], [2, 0], [4, 0], [0, 6], [2, 6]] as const) expect(buy(s, c, { defId: 'machine-pourrie', x, y, rot: 0 }).ok).toBe(true);
    hire(s, c, 'croupier');
    hire(s, c, 'caissier');
    return s;
  }

  it('plusieurs vont boire en même temps, gardent leur place, reviennent avec un verre', () => {
    const s = cavePleine();
    let aPlusieurs = false;
    let revenus = 0;
    const partis = new Map<number, { uid: number; index: number; depuis: number }>();
    for (let i = 0; i < 20 * 600; i++) {
      step(s, c);
      const boivent = s.clients.filter((q) => q.phase === 'boit');
      if (boivent.length >= 2) aPlusieurs = true;
      // jamais deux clients sur la même place (ceux qui boivent gardent la leur)
      const places = s.clients.filter((q) => q.seat && q.seat.index < STANDING).map((q) => `${q.seat!.uid}:${q.seat!.index}`);
      expect(new Set(places).size).toBe(places.length);
      for (const q of boivent) {
        expect(q.seat).not.toBeNull();
        if (!partis.has(q.id)) partis.set(q.id, { ...q.seat!, depuis: s.time });
        // personne ne reste coincé
        expect(s.time - partis.get(q.id)!.depuis).toBeLessThan(30);
      }
      for (const [id, avant] of partis) {
        const q = s.clients.find((o) => o.id === id);
        if (q?.phase === 'joue') {
          expect(q.seat).toEqual({ uid: avant.uid, index: avant.index });
          if (q.verre) revenus++;
          partis.delete(id);
        } else if (!q) partis.delete(id);
      }
    }
    expect(aPlusieurs).toBe(true);
    expect(revenus).toBeGreaterThan(10);
    expect(s.stats.boissons).toBeGreaterThan(10);
  });

  it('aucun bonus de patience, et la patience ne s’use pas pendant le trajet', () => {
    const s = cavePleine();
    for (let i = 0; i < 20 * 300; i++) {
      const avant = new Map(s.clients.map((q) => [q.id, { patience: q.patience, phase: q.phase }]));
      step(s, c);
      for (const q of s.clients) {
        const a = avant.get(q.id);
        if (!a) continue;
        expect(q.patience).toBeLessThanOrEqual(a.patience + 1e-9);
        if (q.phase === 'boit' && a.phase === 'boit') expect(q.patience).toBe(a.patience);
      }
    }
  });

  it('si la table est déplacée pendant qu’il boit, il retourne à sa place', () => {
    const s = cavePleine();
    for (let i = 0; i < 20 * 300 && !s.clients.some((q) => q.phase === 'boit' && q.boit!.etape === 'va'); i++) step(s, c);
    const q = s.clients.find((o) => o.phase === 'boit')!;
    const place = { ...q.seat! };
    const t = s.equipment.find((e) => e.defId === 'table-whisky')!;
    expect(move(s, c, t.uid, 0, 10, 0).ok).toBe(true);
    expect(q.phase).toBe('vers-place');
    expect(q.seat).toEqual(place);
  });
});

describe('pas de serveur dans les lieux 1 à 3', () => {
  for (const lieu of ['cave', 'arriere-salle', 'petite-ville'])
    it(lieu, () => {
      const s = salle(lieu);
      const r = hire(s, c, 'serveur');
      expect(r.ok).toBe(false);
      expect(r.reason).toContain(Object.values(c.venues).find((v) => v.numero === 4)!.nom);
      expect(s.staff).toEqual([]);
    });
});

describe('le vieux comptoir de la salle des fêtes', () => {
  const pose = { defId: 'vieux-bar', x: 24, y: 0, rot: 0 } as const;

  it('s’achète contre un mur seulement, un seul exemplaire', () => {
    const s = salle('petite-ville');
    expect(canPlace(c, roomOf(s, c), s.equipment, { ...pose, y: 4 }).reason).toContain('mur');
    expect(buy(s, c, pose).ok).toBe(true);
    expect(buy(s, c, { ...pose, x: 30 }).reason).toContain('Pas plus de 1');
  });

  it('donne un léger plus (clients et étoiles), pas de patience, et les clients s’y servent', () => {
    const s = salle('petite-ville');
    const avant = { attrait: attractivite(s, c), etoiles: quality(s, c).raw };
    expect(buy(s, c, pose).ok).toBe(true);
    expect(attractivite(s, c)).toBeGreaterThan(avant.attrait);
    expect(quality(s, c).raw).toBeGreaterThan(avant.etoiles);
    expect(c.equipment['vieux-bar']!.aura).toBeUndefined();
    hire(s, c, 'croupier');
    advance(s, c, 400);
    expect(s.stats.boissons).toBeGreaterThan(0);
  });

  it('on ne peut pas boucher le devant du comptoir', () => {
    const s = salle('petite-ville');
    expect(buy(s, c, pose).ok).toBe(true);
    const bar = s.equipment.at(-1)!;
    const devant = drinkCells(c.equipment['vieux-bar']!, bar.x, bar.y, bar.rot);
    expect(devant).toHaveLength(6);
    for (const [x, y] of devant) expect(canPlace(c, roomOf(s, c), s.equipment, { defId: 'pots-fleurs', x, y, rot: 0 }).ok).toBe(false);
  });
});

describe('les verres', () => {
  it('chaque lieu a ses verres, et le verre finit par se vider', () => {
    const s = salle('cave');
    const ev: SimEvent[] = [];
    const q = spawnClient(s, c, ev, 'mamie-jackpot')!;
    delete q.boit;
    q.phase = 'flane';
    q.verre = { type: 'whisky', reste: 1 };
    advance(s, c, 1.1);
    expect(q.verre).toBeUndefined();
    expect(c.equipment['table-whisky']!.boisson!.verres).toEqual(['whisky']);
    expect(c.equipment['table-bouteilles']!.boisson!.verres.length).toBeGreaterThan(1);
  });
});

describe('lot 4 : une partie en cours est convertie sans rien perdre', () => {
  /** Sauvegarde d'avant le lot 4 (version 16) : sans table à boissons. */
  function avant(lieu: string, objets: [string, number, number, number][], staff: string[] = [], niveau = 1) {
    const s = createGame(c, 7, lieu);
    s.money = 1000;
    s.equipment = objets.map(([id, x, y, prix], i): PlacedEquipment => newEquipment(i + 1, id, x, y, 0, prix));
    s.nextUid = 100;
    s.staff = staff.map((id, i) => ({ uid: 200 + i, id, x: 3, y: 3, path: [], targetUid: null, timer: 0, facing: 1 as const, sit: 0 }));
    // (le niveau des employés était alors partagé par type : « staffLevels »)
    const r = deserialize(serialize({ ...s, version: 16, ...(niveau > 1 ? { staffLevels: { serveur: niveau } } : {}) } as unknown as GameState, 0), c);
    if (!r.ok) throw new Error(r.error);
    return r;
  }

  it('la table apparaît près de l’entrée sans toucher aux meubles qui ne gênent pas', () => {
    const r = avant('cave', [['poker-cave', 6, 1, 0], ['machine-pourrie', 0, 0, 25]]);
    expect(r.state.equipment.map((e) => [e.defId, e.x, e.y])).toEqual([
      ['poker-cave', 6, 1],
      ['machine-pourrie', 0, 0],
      ['table-whisky', 10, 10],
    ]);
    expect(r.state.money).toBe(1000);
    expect(r.notice).toContain('bouteilles');
    expect(toutAccessible(r.state)).toBe(true);
  });

  it('un meuble à la place de la table : tout reste dans la salle, rien n’est bloqué', () => {
    const r = avant('cave', [['poker-cave', 6, 1, 0], ['radio', 10, 10, 90]]);
    expect(r.state.equipment.map((e) => e.defId).sort()).toEqual(['poker-cave', 'radio', 'table-whisky']);
    expect(r.state.money).toBe(1000);
    expect(toutAccessible(r.state)).toBe(true);
  });

  it('salle pleine à craquer : le meuble qui gêne est déplacé ou remboursé', () => {
    // la cave couverte de télés : plus un coin de libre près de la porte
    const s = createGame(c, 7, 'cave');
    s.equipment = [];
    s.money = 1e9;
    for (let y = 0; y < 12; y += 2) for (let x = 0; x < 18; x += 2) buy(s, c, { defId: 'radio', x, y, rot: 0 });
    const radios = s.equipment.length;
    const paye = s.equipment.reduce((a, e) => a + e.prixPaye, 0);
    const r = deserialize(serialize({ ...s, money: 0, version: 16 } as GameState, 0), c);
    if (!r.ok) throw new Error(r.error);
    expect(r.state.equipment.some((e) => e.defId === 'table-whisky')).toBe(true);
    const restent = r.state.equipment.filter((e) => e.defId === 'radio');
    const rendu = paye - restent.reduce((a, e) => a + e.prixPaye, 0);
    expect(restent.length).toBeGreaterThanOrEqual(radios - 4);
    expect(r.state.money).toBe(rendu);
    expect(toutAccessible(r.state)).toBe(true);
  });

  it('les serveurs des lieux 1 à 3 sont remboursés : embauches et niveaux', () => {
    const r = avant('arriere-salle', [['blackjack-salon', 7, 2, 0]], ['serveur', 'serveur', 'caissier'], 3);
    const d = c.staff['serveur']!;
    const m = c.venues['arriere-salle']!.multPrix!;
    // niveaux d'avant : 220 $ le premier (× 2,2 ensuite)
    const rendu = Math.round(d.prix * m) + Math.round(d.prix * m * d.multPrixEmbauche) + Math.round(220 * m) + Math.round(220 * m * 2.2);
    // le ramasseur est resté, et sa table a reçu un dealer gratuit (lot Histoire)
    expect(r.state.staff.map((q) => q.id)).toEqual(['caissier', 'croupier']);
    expect((r.state as unknown as Record<string, unknown>)['staffLevels']).toBeUndefined();
    expect(r.state.money).toBe(1000 + rendu);
  });

  it('l’ancien comptoir de la salle des fêtes est remboursé en entier', () => {
    const r = avant('petite-ville', [['blackjack', 16, 1, 0], ['bar', 20, 8, 63000]]);
    expect(r.state.equipment.map((e) => e.defId)).toEqual(['blackjack']);
    expect(r.state.money).toBe(64000);
    expect(r.notice).toContain('comptoir');
  });

  it('une partie déjà convertie ne bouge plus', () => {
    const r = avant('cave', [['poker-cave', 6, 1, 0]]);
    const encore = deserialize(serialize(r.state, 0), c);
    if (!encore.ok) throw new Error(encore.error);
    expect(encore.notice).toBeUndefined();
    expect(encore.state.equipment).toEqual(r.state.equipment);
  });
});

// ---------- Lieux 4 et 5 : le bar et les serveurs ----------

const BARS = { 'ville-mafieuse': 'bar-trefle', 'las-vegas': 'bar-vegas' } as const;
const service = c.staff['serveur']!.service!;

/** Pose un objet au plus près d'un point (petites cases). */
function poser(s: GameState, id: string, x: number, y: number, contenu: Content = c): PlacedEquipment {
  const spot = findPlacement(contenu, roomOf(s, contenu), s.equipment, id, [x, y]);
  expect(spot, id).not.toBeNull();
  expect(buy(s, contenu, spot!).ok, id).toBe(true);
  return s.equipment.at(-1)!;
}

/** Installe un client à une machine, pour longtemps. */
function asseoir(s: GameState, contenu: Content, e: PlacedEquipment, npcId: string) {
  const cl = spawnClient(s, contenu, [], npcId)!;
  delete cl.boit;
  delete cl.miseDans;
  cl.seat = { uid: e.uid, index: 0 };
  cl.phase = 'installe';
  cl.path = [];
  cl.patience = 1e6;
  cl.budget = 1e12;
  return cl;
}

/** Sans jackpot ni grosse mise, pour que les clients restent assis pendant la mesure. */
const calme: Content = {
  ...c,
  equipment: Object.fromEntries(Object.entries(c.equipment).map(([id, d]) => [id, { ...d, jackpot: undefined }])) as Content['equipment'],
  npcs: Object.fromEntries(Object.entries(c.npcs).map(([id, n]) => [id, { ...n, grosseMise: 0 }])),
};

describe('embaucher un serveur (lieux 4 et 5)', () => {
  for (const [lieu, bar] of Object.entries(BARS))
    it(`${lieu} : seulement après avoir acheté le bar`, () => {
      const s = salle(lieu);
      const refus = hire(s, c, 'serveur');
      expect(refus.ok).toBe(false);
      expect(refus.reason).toContain('bar');
      poser(s, bar, s.equipment[0]!.x, 0);
      const avant = s.money;
      const prix = hirePrice(s, c, 'serveur');
      expect(hire(s, c, 'serveur').ok).toBe(true);
      expect(avant - s.money).toBe(prix);
    });
});

describe('le service à table', () => {
  it('les chiffres appliqués sont ceux de la fiche (staff.json)', () => {
    const s = salle('las-vegas');
    const npc = c.npcs['jules']!;
    const cl = asseoir(s, c, s.equipment[0]!, npc.id);
    cl.patience = 50;
    servir(s, c, cl, service, 'champagne', 1, []);
    expect(cl.patience).toBeCloseTo(50 + npc.patience * service.patience);
    expect(cl.verre?.type).toBe('champagne');
    // une seule fois par visite
    servir(s, c, cl, service, 'champagne', 1, []);
    expect(cl.patience).toBeCloseTo(50 + npc.patience * service.patience);
  });

  it('gros gains : le total passe de p à p + le bonus affiché, jamais pour ceux qui n’en font pas', () => {
    const s = salle('las-vegas');
    const npc = c.npcs['jules']!;
    const modele = asseoir(s, c, s.equipment[0]!, npc.id);
    const sans = asseoir(s, c, s.equipment[0]!, 'tricheur-a-fausse-moustache');
    sans.triche = false;
    const N = 40000;
    let total = 0;
    for (let i = 0; i < N; i++) {
      const cl = { ...modele, servi: false };
      // le tirage fait à l'arrivée
      if (random(s) < npc.grosseMise) cl.miseDans = 5;
      servir(s, c, cl, service, 'cocktail', 1, []);
      if (cl.miseDans !== undefined) total++;
    }
    expect(total / N).toBeCloseTo(npc.grosseMise + service.grosGains, 2);
    for (let i = 0; i < 500; i++) {
      const cl = { ...sans, servi: false };
      servir(s, c, cl, service, 'cocktail', 1, []);
      expect(cl.miseDans).toBeUndefined();
    }
  });

  it('un client non servi joue normalement (pas de soif, pas de libre-service)', () => {
    const s = salle('ville-mafieuse');
    poser(s, 'bar-trefle', s.equipment[0]!.x, 0);
    const cl = asseoir(s, calme, s.equipment[0]!, 'don-cannelloni');
    advance(s, calme, 120);
    expect(cl.verre).toBeUndefined();
    expect(s.stats.boissons).toBe(0);
    expect(s.clients.some((q) => q.phase === 'boit')).toBe(false);
  });

  for (const [lieu, bar] of Object.entries(BARS))
    it(`${lieu} : les serveurs atteignent toutes les tables, espaces achetés compris`, () => {
      const s = salle(lieu);
      const v = c.venues[lieu]!;
      s.zones = v.zones.map((z) => z.id);
      poser(s, bar, s.equipment[0]!.x, v.zones[0]!.y * SUB);
      const machine = Object.values(c.equipment).find((d) => d.categorie === 'machine' && d.lieux.includes(lieu))!.id;
      // une machine au coin le plus éloigné de chaque espace
      const machines = v.zones.map((z) => poser(s, machine, z.x * SUB, z.y * SUB));
      for (let i = 0; i < c.staff['serveur']!.max!; i++) expect(hire(s, calme, 'serveur').ok).toBe(true);
      const clients = machines.map((e) => asseoir(s, calme, e, 'don-cannelloni'));
      advance(s, calme, 180);
      for (const [i, cl] of clients.entries()) expect(cl.servi, v.zones[i]!.nom).toBe(true);
    });

  it('sans bar (vendu), les serveurs attendent ; avec un nouveau bar, ils reprennent', () => {
    const s = salle('ville-mafieuse');
    const bar = poser(s, 'bar-trefle', s.equipment[0]!.x, 0);
    expect(hire(s, calme, 'serveur').ok).toBe(true);
    expect(sell(s, calme, bar.uid).ok).toBe(true);
    const e = poser(s, 'machine-borsalino', 20, 16, calme);
    const cl = asseoir(s, calme, e, 'don-cannelloni');
    advance(s, calme, 60);
    expect(cl.servi).toBeUndefined();
    poser(s, 'bar-trefle', s.equipment[0]!.x, 0, calme);
    advance(s, calme, 60);
    expect(s.clients.find((q) => q.id === cl.id)?.servi).toBe(true);
  });
});

describe('lot 4 : les parties en cours dans les lieux 4 et 5', () => {
  for (const version of [16, 17])
    it(`version ${version} : ancien comptoir et serveurs remboursés en entier`, () => {
      const s = createGame(c, 7, 'ville-mafieuse');
      const machine = newEquipment(60, 'machine-borsalino', 20, 16, 0, 500);
      s.equipment.push(machine, newEquipment(61, 'bar', 24, 14, 0, 490000));
      s.nextUid = 100;
      s.money = 1000;
      s.staff = ['serveur', 'caissier'].map((id, i) => ({ uid: 200 + i, id, x: 3, y: 3, path: [], targetUid: null, timer: 0, facing: 1 as const, sit: 0 }));
      const r = deserialize(serialize({ ...s, version } as GameState, 0), c);
      if (!r.ok) throw new Error(r.error);
      expect(r.state.equipment.map((e) => e.defId)).toEqual(['blackjack-trefle', 'machine-borsalino']);
      expect(r.state.staff.map((m) => m.id)).toEqual(['caissier', 'croupier']);
      expect(r.state.money).toBe(1000 + 490000 + c.staff['serveur']!.prix * c.venues['ville-mafieuse']!.multPrix!);
      expect(r.notice).toContain('nouveau bar');
    });
});

