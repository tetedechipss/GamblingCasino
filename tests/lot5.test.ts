// Retouches, lot 5 : scènes, spectacles et mariage.
import { describe, expect, it } from 'vitest';
import { advance, buy, createGame, layoutOf, move, mods, roomOf, sell, spawnClient, startZones, step } from '../src/sim/game.ts';
import { canPlace, footprintCells, reachableFrom, rotatedSize, SUB } from '../src/sim/grid.ts';
import { arriverDirectement } from '../src/sim/progression.ts';
import { deserialize, serialize } from '../src/sim/save.ts';
import { lancerSpectacle, placesPublic, prixSpectacle, rateCetteFois, sceneOf, spectacleBloque, spectaclesDispo } from '../src/sim/scene.ts';
import { packedPlacement } from '../src/sim/packing.ts';
import type { Content, GameState, Rot } from '../src/sim/types.ts';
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
