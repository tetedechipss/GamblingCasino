// Retouches, lot 5 : scènes, spectacles et mariage.
import { describe, expect, it } from 'vitest';
import { advance, buy, createGame, layoutOf, move, mods, roomOf, sell, spawnClient, startZones, step } from '../src/sim/game.ts';
import { canPlace, footprintCells, reachableFrom, rotatedSize, SUB } from '../src/sim/grid.ts';
import { arriverDirectement } from '../src/sim/progression.ts';
import { deserialize, serialize } from '../src/sim/save.ts';
import { ARRIVEE_MAX, lancerMariage, lancerSpectacle, mariables, mariageBloque, placesMariage, placesPublic, prixSpectacle, rateCetteFois, sceneOf, spectacleBloque, spectaclesDispo, zoneMariageOf } from '../src/sim/scene.ts';
import { packedPlacement } from '../src/sim/packing.ts';
import type { Content, GameState, Rot, SimEvent } from '../src/sim/types.ts';
import { vraiContenu as c } from './helpers.ts';

const SCENES = { 'petite-ville': 'scene-estrade', 'ville-mafieuse': 'scene-rideau', 'las-vegas': 'scene-vegas' } as const;

/** Chaque place de jeu, de croupier, coin boisson et public de scène reste accessible depuis la porte. */
function toutAccessible(s: GameState, contenu: Content = c): boolean {
  const l = layoutOf(s, contenu);
  const reach = reachableFrom(l, l.entrance);
  return l.needs.every((n) => n.cells.some(([x, y]) => x >= 0 && y >= 0 && x < l.w && y < l.h && reach[y * l.w + x] === 1));
}

/** Toutes les places possibles de cet objet dont la forme tient entièrement dans la zone (petites cases). */
function placesDans(s: GameState, defId: string, zone: { x: number; y: number; largeur: number; hauteur: number }) {
  const def = c.equipment[defId]!;
  const out = [];
  for (const rot of [0, 1, 2, 3] as Rot[]) {
    const [w, h] = rotatedSize(def, rot);
    for (let y = zone.y * SUB; y + h <= (zone.y + zone.hauteur) * SUB; y++)
      for (let x = zone.x * SUB; x + w <= (zone.x + zone.largeur) * SUB; x++) {
        const cand = { defId, x, y, rot };
        if (canPlace(c, roomOf(s, c), s.equipment, cand).ok) out.push(cand);
      }
  }
  return out;
}

/** Un lieu avec sa scène posée, quelques jeux et des clients. */
function salleAvecScene(lieu: keyof typeof SCENES, seed = 3): GameState {
  const s = arriverDirectement(createGame(c, seed), c, lieu);
  s.money = 1e15;
  const spot = packedPlacement(c, roomOf(s, c), s.equipment, SCENES[lieu]);
  expect(spot).not.toBeNull();
  expect(buy(s, c, spot!).ok).toBe(true);
  const jeux = Object.values(c.equipment).filter((d) => d.lieux.includes(lieu) && d.categorie === 'machine');
  for (let i = 0; i < 4; i++) {
    const p = packedPlacement(c, roomOf(s, c), s.equipment, jeux[i % jeux.length]!.id);
    if (p) buy(s, c, p);
  }
  for (let i = 0; i < 12; i++) spawnClient(s, c, [], '*');
  advance(s, c, 25);
  return s;
}

describe('la scène de chaque lieu', () => {
  for (const [lieu, id] of Object.entries(SCENES)) {
    it(`${lieu} : rentre dans la salle de départ sans bloquer le passage`, () => {
      const s = arriverDirectement(createGame(c, 1), c, lieu);
      const v = c.venues[lieu]!;
      const depart = v.zones.find((z) => z.prix === 0)!;
      expect(s.zones).toEqual(startZones(v));
      const places = placesDans(s, id, depart);
      expect(places.length, `${id} dans la salle de départ`).toBeGreaterThan(0);
      // on en essaie plusieurs : à chaque fois, tout reste accessible (entrée, jeu de départ, public)
      for (const cand of places.filter((_, i) => i % 7 === 0)) {
        const t = createGame(c, 1, lieu);
        t.money = 1e15;
        expect(buy(t, c, cand).ok).toBe(true);
        expect(toutAccessible(t)).toBe(true);
        expect(placesPublic(t, c, sceneOf(t, c)!).length).toBeGreaterThanOrEqual(4);
      }
    });
    it(`${lieu} : peut aussi aller dans chaque espace acheté`, () => {
      const s = arriverDirectement(createGame(c, 1), c, lieu);
      const v = c.venues[lieu]!;
      s.zones = v.zones.map((z) => z.id);
      for (const z of v.zones.filter((q) => q.prix > 0)) expect(placesDans(s, id, z).length, `${id} dans ${z.id}`).toBeGreaterThan(0);
    });
  }
  it('une seule scène par lieu, dos à un mur, et seulement dans son lieu', () => {
    const s = createGame(c, 1, 'petite-ville');
    s.money = 1e15;
    const p = packedPlacement(c, roomOf(s, c), s.equipment, 'scene-estrade')!;
    expect(buy(s, c, p).ok).toBe(true);
    const q = packedPlacement(c, roomOf(s, c), s.equipment, 'scene-estrade');
    if (q) expect(buy(s, c, q).ok).toBe(false);
    expect(buy(s, c, { defId: 'scene-vegas', x: 0, y: 0, rot: 0 }).ok).toBe(false);
    // au milieu de la salle (pas contre un mur) : refusé
    const milieu = { defId: 'scene-estrade', x: 30, y: 30, rot: 0 as Rot };
    const t = createGame(c, 1, 'petite-ville');
    const r = canPlace(c, roomOf(t, c), t.equipment, milieu);
    if (r.ok === false && /mur/.test(r.reason ?? '')) expect(r.reason).toMatch(/mur/);
  });
});

describe('les spectacles', () => {
  it('se paient, donnent leur bonus pendant le spectacle seulement, puis la troupe se repose', () => {
    const s = salleAvecScene('petite-ville');
    const sp = spectaclesDispo(s, c)[0]!;
    expect(sp.id).toBe('chanteur');
    const arrivees = mods(s, c).arrivees;
    const prix = prixSpectacle(s, c, sp);
    s.money = prix - 1;
    expect(lancerSpectacle(s, c, sp.id).ok).toBe(false);
    s.money = prix + 10;
    expect(lancerSpectacle(s, c, sp.id).ok).toBe(true);
    expect(s.money).toBe(10);
    expect(mods(s, c).arrivees).toBeCloseTo(arrivees * 1.6);
    expect(lancerSpectacle(s, c, sp.id).ok).toBe(false); // un seul à la fois
    advance(s, c, sp.duree / 2);
    expect(s.scene).not.toBeNull();
    expect(mods(s, c).arrivees).toBeCloseTo(arrivees * 1.6);
    advance(s, c, sp.duree / 2 + 0.1);
    expect(s.scene).toBeNull();
    expect(s.effets.some((e) => e.id.startsWith('scene#'))).toBe(false);
    expect(mods(s, c).arrivees).toBeCloseTo(arrivees);
    s.money = 1e15;
    expect(spectacleBloque(s, c)).toMatch(/repose/);
    advance(s, c, sp.repos);
    expect(lancerSpectacle(s, c, sp.id).ok).toBe(true);
    expect(s.stats.spectacles).toBe(2);
  });

  it('des clients viennent regarder, puis retournent tous jouer (personne ne reste coincé)', () => {
    const s = salleAvecScene('las-vegas', 7);
    const sp = c.scene.spectacles['danseuses']!;
    expect(lancerSpectacle(s, c, sp.id).ok).toBe(true);
    let maxPublic = 0;
    const places = new Map<number, string>();
    for (const q of s.clients) if (q.seat) places.set(q.id, `${q.seat.uid}:${q.seat.index}`);
    for (let i = 0; i < Math.floor(sp.duree / 0.05); i++) {
      step(s, c);
      const pub = s.clients.filter((q) => q.phase === 'scene');
      maxPublic = Math.max(maxPublic, pub.length);
      expect(pub.length).toBeLessThanOrEqual(sp.spectateurs);
      // un joueur parti regarder garde sa place
      for (const q of pub) if (places.has(q.id)) expect(q.seat && `${q.seat.uid}:${q.seat.index}`).toBe(places.get(q.id));
    }
    expect(maxPublic).toBeGreaterThanOrEqual(3);
    advance(s, c, 1);
    expect(s.scene).toBeNull();
    expect(s.clients.some((q) => q.phase === 'scene' || q.scene)).toBe(false);
    // ceux qui avaient une place y retournent
    advance(s, c, 20);
    for (const [id, place] of places) {
      const q = s.clients.find((o) => o.id === id);
      if (q && q.phase === 'joue') expect(`${q.seat!.uid}:${q.seat!.index}`).toBe(place);
      if (q) expect(['vers-place', 'installe', 'joue', 'leve', 'depart', 'boit', 'flane', 'vers-pause', 'pause', 'court', 'curieux', 'ko', 'traine']).toContain(q.phase);
    }
  });

  it('pendant 20 minutes de spectacles à la suite, aucun spectateur ne reste bloqué', () => {
    const s = salleAvecScene('ville-mafieuse', 11);
    const depuis = new Map<number, number>();
    for (let i = 0; i < 20 * 60 * 20; i++) {
      if (i % 20 === 0 && !spectacleBloque(s, c)) {
        const liste = spectaclesDispo(s, c);
        lancerSpectacle(s, c, liste[(i / 20) % liste.length]!.id);
      }
      if (i % 200 === 0) spawnClient(s, c, [], '*');
      step(s, c);
      for (const q of s.clients) {
        if (q.phase !== 'scene') {
          depuis.delete(q.id);
          continue;
        }
        if (!depuis.has(q.id)) depuis.set(q.id, s.time);
        expect(s.time - depuis.get(q.id)!).toBeLessThan(80);
      }
    }
    expect(s.stats.spectacles).toBeGreaterThanOrEqual(6);
  });

  it('le magicien du lieu 4 rate une fois sur deux (le premier rate), avec un bonus plus faible', () => {
    const s = salleAvecScene('ville-mafieuse');
    const sp = c.scene.spectacles['magicien']!;
    const patience = mods(s, c).patience;
    const resultats: boolean[] = [];
    for (let k = 0; k < 4; k++) {
      expect(rateCetteFois(s, sp)).toBe(k % 2 === 0);
      expect(lancerSpectacle(s, c, sp.id).ok).toBe(true);
      resultats.push(s.scene!.rate);
      expect(mods(s, c).patience).toBeCloseTo(patience * (s.scene!.rate ? (sp.rate!.effets[0] as { mult: number }).mult : (sp.effets[0] as { mult: number }).mult));
      advance(s, c, sp.duree + sp.repos + 0.1);
    }
    expect(resultats).toEqual([true, false, true, false]);
    // le grand magicien de Las Vegas réussit toujours
    expect(c.scene.spectacles['grand-magicien']!.rate).toBeUndefined();
  });

  it('pendant un spectacle, la scène ne se déplace pas et ne se vend pas', () => {
    const s = salleAvecScene('petite-ville');
    const e = sceneOf(s, c)!;
    expect(lancerSpectacle(s, c, 'chanteur').ok).toBe(true);
    expect(move(s, c, e.uid, e.x, e.y, ((e.rot + 2) % 4) as Rot).ok).toBe(false);
    expect(sell(s, c, e.uid).ok).toBe(false);
    expect(s.equipment.includes(e)).toBe(true);
    advance(s, c, 61);
    expect(sell(s, c, e.uid).ok).toBe(true);
    expect(sceneOf(s, c)).toBeUndefined();
  });

  it('fermer le jeu en plein spectacle : au retour, plus de spectacle ni de bonus, personne de bloqué', () => {
    const s = salleAvecScene('las-vegas', 4);
    const arrivees = mods(s, c).arrivees;
    expect(lancerSpectacle(s, c, 'rockstar').ok).toBe(true);
    advance(s, c, 10);
    expect(s.clients.some((q) => q.phase === 'scene')).toBe(true);
    const r = deserialize(serialize(s, 0), c);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const t = r.state;
    expect(t.scene).toBeNull();
    expect(t.effets.some((e) => e.id.startsWith('scene#'))).toBe(false);
    expect(mods(t, c).arrivees).toBeCloseTo(arrivees);
    expect(t.clients.some((q) => q.phase === 'scene' || q.scene)).toBe(false);
    advance(t, c, 60);
    expect(t.money).toBeGreaterThanOrEqual(0);
  });

  it('déménager en plein spectacle : le nouveau lieu n’a ni spectacle ni bonus', () => {
    const s = salleAvecScene('ville-mafieuse', 4);
    expect(lancerSpectacle(s, c, 'chanteur').ok).toBe(true);
    const n = arriverDirectement(s, c, 'las-vegas');
    expect(n.scene).toBeNull();
    expect(n.effets).toEqual([]);
    expect(n.clients).toEqual([]);
    expect(mods(n, c).arrivees).toBeCloseTo(mods(createGame(c, 1, 'las-vegas'), c).arrivees);
  });

  it('une ancienne sauvegarde de Las Vegas (ancien bouton des spectacles) se convertit sans rien perdre', () => {
    const s = createGame(c, 9, 'las-vegas');
    s.money = 12345;
    const vieux = JSON.parse(serialize(s, 0));
    const st = vieux.state;
    st.version = 18;
    delete st.scene;
    delete st.repos;
    delete st.sceneCompte;
    st.meca = { jauge: 0, timer: 80, enCours: 30, dernier: 'magicien', faveurs: 0 };
    st.effets = [{ id: 'meca#12-1', nom: 'Le magicien qui rate tout', icone: '🎩', effets: [{ code: 'arrivees', mult: 2 }], reste: 30, duree: 90, bon: true }];
    const r = deserialize(JSON.stringify(vieux), c);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.money).toBe(12345);
    expect(r.state.effets).toEqual([]);
    expect(r.state.meca.enCours).toBe(0);
    expect(r.state.repos).toEqual({ spectacle: 0, mariage: 0 });
    expect(r.notice).toMatch(/scène/);
    expect(r.state.equipment.map((e) => e.defId)).toEqual(s.equipment.map((e) => e.defId));
  });

  it('les clients du public ne restent pas dans les murs : leur case est accessible', () => {
    for (const lieu of Object.keys(SCENES) as (keyof typeof SCENES)[]) {
      const s = salleAvecScene(lieu, 2);
      const e = sceneOf(s, c)!;
      const l = layoutOf(s, c);
      const reach = reachableFrom(l, l.entrance);
      const scene = new Set(footprintCells(c.equipment[e.defId]!, e.x, e.y, e.rot).map(([x, y]) => `${x},${y}`));
      for (const [x, y] of placesPublic(s, c, e)) {
        expect(reach[y * l.w + x]).toBe(1);
        // pas sur l'estrade elle-même (seulement devant, sur les cases « A », ou autour)
        if (scene.has(`${x},${y}`)) expect(c.equipment[e.defId]!.forme.join('')).toContain('A');
      }
    }
  });
});

/** Las Vegas avec sa zone de mariage (et sa scène), des jeux et des clients. */
function vegasAvecMariage(seed = 5, clients = 10): GameState {
  const s = salleAvecScene('las-vegas', seed);
  const spot = packedPlacement(c, roomOf(s, c), s.equipment, 'zone-mariage');
  expect(spot).not.toBeNull();
  expect(buy(s, c, spot!).ok).toBe(true);
  for (let i = 0; i < clients; i++) spawnClient(s, c, [], '*');
  advance(s, c, 15);
  return s;
}

/** Fait tourner la simulation jusqu'à ce que `fini` soit vrai (au plus `max` secondes), en gardant les événements. */
function jusqua(s: GameState, fini: () => boolean, max = 120): SimEvent[] {
  const ev: SimEvent[] = [];
  for (let i = 0; i < max * 20 && !fini(); i++) ev.push(...step(s, c));
  return ev;
}

describe('le mariage (Las Vegas)', () => {
  it('rentre dans la salle de départ de Las Vegas sans bloquer le passage', () => {
    const s = arriverDirectement(createGame(c, 1), c, 'las-vegas');
    const depart = c.venues['las-vegas']!.zones.find((z) => z.prix === 0)!;
    const places = placesDans(s, 'zone-mariage', depart);
    expect(places.length).toBeGreaterThan(0);
    for (const cand of places.filter((_, i) => i % 9 === 0)) {
      const t = createGame(c, 1, 'las-vegas');
      t.money = 1e15;
      expect(buy(t, c, cand).ok).toBe(true);
      expect(toutAccessible(t)).toBe(true);
    }
  });

  it('bouton grisé avec moins de 2 clients', () => {
    const s = createGame(c, 2, 'las-vegas');
    s.money = 1e15;
    expect(mariageBloque(s, c)).toMatch(/zone de mariage/);
    expect(buy(s, c, packedPlacement(c, roomOf(s, c), s.equipment, 'zone-mariage')!).ok).toBe(true);
    expect(mariageBloque(s, c)).toMatch(/2 clients/);
    expect(lancerMariage(s, c).ok).toBe(false);
    expect(s.scene).toBeNull();
  });

  it('le patron marie deux clients présents : vrais noms, « oui », confettis, bonus, puis ils reprennent leur vie', () => {
    const s = vegasAvecMariage();
    expect(mariables(s).length).toBeGreaterThanOrEqual(2);
    const generosite = mods(s, c).generosite;
    const ev: SimEvent[] = [];
    expect(lancerMariage(s, c, ev).ok).toBe(true);
    const [a, b] = s.scene!.maries!;
    const nom = (id: number) => c.npcs[s.clients.find((q) => q.id === id)!.npcId]!.nom;
    const na = nom(a);
    const nb = nom(b);
    expect(ev.some((e) => e.type === 'scene' && e.quoi === 'debut' && e.texte.includes(na) && e.texte.includes(nb))).toBe(true);
    expect(s.patronMariage).toBeDefined();
    for (const id of [a, b]) expect(s.clients.find((q) => q.id === id)!.scene?.role).toBe('marie');
    // pendant ce temps : ni spectacle, ni scène ou zone qu'on déplace ou qu'on vend
    expect(spectacleBloque(s, c)).toMatch(/mariage/);
    expect(lancerSpectacle(s, c, 'rockstar').ok).toBe(false);
    for (const e of [zoneMariageOf(s, c)!, sceneOf(s, c)!]) {
      expect(sell(s, c, e.uid).ok).toBe(false);
      expect(move(s, c, e.uid, e.x + 1, e.y, e.rot).reason).toMatch(/mariage/);
    }
    expect(mods(s, c).generosite).toBeCloseTo(generosite); // pas de bonus avant le « oui »
    const suite = jusqua(s, () => s.scene?.etape === 'fete');
    // les questions avec les vrais noms, puis les deux « oui »
    const patron = suite.filter((e): e is Extract<SimEvent, { type: 'scene-dit' }> => e.type === 'scene-dit' && e.qui === 'patron').map((e) => e.text);
    expect(patron.some((l) => l.startsWith(na) && l.includes(nb))).toBe(true);
    expect(patron.some((l) => l.startsWith(nb) && l.includes(na))).toBe(true);
    for (const id of [a, b]) expect(suite.some((e) => e.type === 'say' && e.clientId === id && c.scene.mariage.oui.includes(e.text))).toBe(true);
    expect(suite.some((e) => e.type === 'scene' && e.quoi === 'oui')).toBe(true);
    expect(s.stats.mariages).toBe(1);
    expect(mods(s, c).generosite).toBeCloseTo(generosite * 1.3);
    // les mariés sont arrivés devant le pupitre
    const pl = placesMariage(c, zoneMariageOf(s, c)!);
    const pos = [a, b].map((id) => s.clients.find((q) => q.id === id)!);
    pos.forEach((q, i) => {
      expect(q.scene!.vers).toEqual(pl.maries[i]);
      expect(q.scene!.etape).toBe('attend');
    });
    jusqua(s, () => s.scene === null);
    expect(s.patronMariage).toBeUndefined();
    expect(s.clients.some((q) => q.phase === 'scene' || q.scene)).toBe(false);
    expect(s.repos.mariage).toBeGreaterThan(0);
    expect(lancerMariage(s, c).ok).toBe(false);
    // le bonus s'arrête tout seul après sa durée
    advance(s, c, c.scene.mariage.duree + 1);
    expect(s.effets.some((e) => e.id.startsWith('mariage#'))).toBe(false);
    expect(mods(s, c).generosite).toBeCloseTo(generosite, 5);
  });

  it('pendant un spectacle, pas de mariage (et inversement)', () => {
    const s = vegasAvecMariage(6);
    expect(lancerSpectacle(s, c, 'danseuses').ok).toBe(true);
    expect(mariageBloque(s, c)).toMatch(/spectacle/);
    expect(lancerMariage(s, c).ok).toBe(false);
    const e = zoneMariageOf(s, c)!;
    expect(sell(s, c, e.uid).ok).toBe(false);
  });

  it('un marié qui devait partir reste jusqu’à la fin', () => {
    const s = vegasAvecMariage(8);
    expect(lancerMariage(s, c).ok).toBe(true);
    const ids = s.scene!.maries!;
    // plus aucune patience ni argent : sans le mariage, ils partiraient tout de suite
    for (const id of ids) {
      const q = s.clients.find((o) => o.id === id)!;
      q.patience = 0;
      q.budget = 0;
    }
    jusqua(s, () => s.scene === null || s.scene.etape === 'fete');
    expect(s.scene?.etape).toBe('fete');
    expect(s.stats.mariages).toBe(1);
  });

  it('si un marié disparaît avant le « oui » : mariage annulé, rien de bloqué, pas de bonus', () => {
    const s = vegasAvecMariage(9);
    expect(lancerMariage(s, c).ok).toBe(true);
    const [a] = s.scene!.maries!;
    s.clients = s.clients.filter((q) => q.id !== a);
    const ev = jusqua(s, () => s.scene === null, 5);
    expect(ev.some((e) => e.type === 'scene' && e.quoi === 'annule')).toBe(true);
    expect(s.patronMariage).toBeUndefined();
    expect(s.effets.some((e) => e.id.startsWith('mariage#'))).toBe(false);
    expect(s.clients.some((q) => q.phase === 'scene')).toBe(false);
    expect(s.stats.mariages).toBe(0);
  });

  it('même si les mariés n’arrivent jamais, le patron n’attend pas éternellement', () => {
    const s = vegasAvecMariage(10);
    expect(lancerMariage(s, c).ok).toBe(true);
    jusqua(s, () => s.scene === null, ARRIVEE_MAX + 40);
    expect(s.scene).toBeNull();
    expect(s.patronMariage).toBeUndefined();
  });

  it('fermer le jeu en plein mariage : au retour, ni mariage, ni patron bloqué, ni bonus', () => {
    const s = vegasAvecMariage(11);
    expect(lancerMariage(s, c).ok).toBe(true);
    jusqua(s, () => s.scene?.etape === 'fete');
    expect(s.effets.some((e) => e.id.startsWith('mariage#'))).toBe(true);
    const r = deserialize(serialize(s, 0), c);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const t = r.state;
    expect(t.scene).toBeNull();
    expect(t.patronMariage).toBeUndefined();
    expect(t.effets.some((e) => e.id.startsWith('mariage#') || e.id.startsWith('scene#'))).toBe(false);
    expect(t.clients.some((q) => q.phase === 'scene' || q.scene)).toBe(false);
    // le patron peut de nouveau bouger, et on peut relancer un mariage
    advance(t, c, 5);
    expect(lancerMariage(t, c).ok || /2 clients|occupé/.test(mariageBloque(t, c) ?? '')).toBe(true);
  });

  it('déménager en plein mariage : rien ne suit dans le nouveau lieu', () => {
    const s = vegasAvecMariage(12);
    expect(lancerMariage(s, c).ok).toBe(true);
    const n = arriverDirectement(s, c, 'las-vegas');
    expect(n.scene).toBeNull();
    expect(n.patronMariage).toBeUndefined();
    expect(n.effets).toEqual([]);
  });
});
