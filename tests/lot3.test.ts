// Retouches, lot 3 : les objets des lieux 3 à 5. Clients assis à toutes les tables et dans tous les sens, pauses
// (tables et chaises, coin fumeur), tapis qui ne bloquent rien, et sauvegardes converties.
import { describe, expect, it } from 'vitest';
import { advance, buy, createGame, newEquipment, roomOf, seatSpot, spawnClient, startPause, STATE_VERSION, step, venueOf } from '../src/sim/game.ts';
import { buildLayout, canPlace, isWalkable } from '../src/sim/grid.ts';
import { deserialize, serialize } from '../src/sim/save.ts';
import type { Client, Content, GameState, PlacedEquipment, Rot, SimEvent } from '../src/sim/types.ts';
import { vraiContenu as c } from './helpers.ts';

/** Les lieux refaits par ce lot. */
const LIEUX = ['petite-ville', 'ville-mafieuse', 'las-vegas'];

const ROTATIONS: Rot[] = [0, 1, 2, 3];
const du = (lieu: string) => Object.values(c.equipment).filter((d) => d.lieux.includes(lieu));

/** Le lieu avec toutes ses salles ouvertes, vide. */
function salle(lieu: string, seed = 7): GameState {
  const s = createGame(c, seed, lieu);
  s.zones = venueOf(s, c).zones.map((z) => z.id);
  s.equipment = [];
  s.money = 1e12;
  return s;
}

/** Pose un objet au premier endroit libre, à partir du milieu de la salle d'entrée. */
function poser(s: GameState, defId: string, rot: Rot): PlacedEquipment {
  const room = roomOf(s, c);
  const v = venueOf(s, c);
  const cx = v.largeur;
  const cy = v.hauteur;
  const spots: [number, number][] = [];
  for (let y = 0; y < v.hauteur * 2; y++) for (let x = 0; x < v.largeur * 2; x++) spots.push([x, y]);
  spots.sort((a, b) => Math.hypot(a[0] - cx, a[1] - cy) - Math.hypot(b[0] - cx, b[1] - cy));
  for (const [x, y] of spots) {
    if (!canPlace(c, room, s.equipment, { defId, x, y, rot }).ok) continue;
    const e = newEquipment(s.nextUid++, defId, x, y, rot, 0);
    s.equipment.push(e);
    return e;
  }
  throw new Error(`pas de place pour ${defId} (rotation ${rot})`);
}

/** Le client est-il exactement sur ce point ? */
const sur = (cl: Client, p: { x: number; y: number } | null) => !!p && Math.hypot(cl.x - p.x, cl.y - p.y) < 0.05;

describe('s’asseoir aux nouvelles tables et machines', () => {
  for (const lieu of LIEUX)
    for (const def of du(lieu).filter((d) => d.categorie !== 'deco'))
      it(`${lieu} : ${def.id}, toutes les places${def.categorie === 'table' ? ' (une table se pose toujours de face)' : ' dans les 4 sens'}`, () => {
        for (const rot of def.categorie === 'table' ? ([0] as Rot[]) : ROTATIONS) {
          const s = salle(lieu, 11 + rot);
          const e = poser(s, def.id, rot);
          const ev: SimEvent[] = [];
          const assis = new Set<number>();
          for (let i = 0; i < 2400 && assis.size < def.places.length; i++) {
            if (i % 40 === 0 && s.clients.length < def.places.length) spawnClient(s, c, ev, '*');
            step(s, c);
            for (const cl of s.clients)
              if (cl.seat?.uid === e.uid && cl.sit >= 1 && sur(cl, seatSpot(c, e, cl.seat.index, s))) assis.add(cl.seat.index);
          }
          expect([...assis].sort(), `rotation ${rot}`).toEqual(def.places.map((_, i) => i));
        }
      });
});

describe('pauses : tables et chaises, coin fumeur', () => {
  /** Pauses certaines, pour le test. */
  const certain: Content = {
    ...c,
    equipment: Object.fromEntries(Object.entries(c.equipment).map(([id, d]) => [id, d.pause ? { ...d, pause: { ...d.pause, chance: 1 } } : d])),
  };
  for (const lieu of LIEUX)
    for (const def of du(lieu).filter((d) => d.pause))
      it(`${lieu} : ${def.id} dans les 4 sens, chaque place est prise puis libérée, personne ne reste coincé`, () => {
        for (const rot of ROTATIONS) {
          const s = salle(lieu, 23 + rot);
          const e = poser(s, def.id, rot);
          const ev: SimEvent[] = [];
          const venus: Client[] = [];
          for (let i = 0; i < def.places.length; i++) {
            const cl = spawnClient(s, c, ev, '*')!;
            cl.triche = false;
            expect(startPause(s, certain, cl, 'depart'), `rotation ${rot}, client ${i}`).toBe(true);
            venus.push(cl);
          }
          const installes = new Set<number>();
          for (let i = 0; i < 4000; i++) {
            step(s, certain);
            for (const cl of venus)
              if (cl.phase === 'pause' && cl.sit >= 1 && sur(cl, seatSpot(c, e, cl.pause!.index))) installes.add(cl.pause!.index);
          }
          expect(installes.size, `rotation ${rot}`).toBe(def.places.length);
          expect(venus.filter((v) => s.clients.includes(v))).toEqual([]);
        }
      });

  for (const lieu of LIEUX)
    it(`${lieu} : en jouant, des clients font une pause et repartent`, () => {
      const s = salle(lieu, 5);
      const pauses = du(lieu).filter((d) => d.pause);
      if (!pauses.length) return;
      for (const d of pauses) poser(s, d.id, 0);
      for (const d of du(lieu).filter((q) => q.categorie !== 'deco').slice(0, 3)) poser(s, d.id, 0);
      const depuis = new Map<number, number>();
      let vues = 0;
      for (let i = 0; i < 20 * 900; i++) {
        step(s, c);
        if (i % 20) continue;
        for (const cl of s.clients) {
          if (cl.phase !== 'vers-pause' && cl.phase !== 'pause') {
            depuis.delete(cl.id);
            continue;
          }
          if (!depuis.has(cl.id)) {
            depuis.set(cl.id, s.time);
            vues++;
          }
          expect(s.time - depuis.get(cl.id)!, `client ${cl.id} coincé`).toBeLessThan(60);
        }
      }
      expect(vues).toBeGreaterThan(5);
    });
});

describe('tapis : on marche dessus, on pose des meubles dessus', () => {
  for (const lieu of LIEUX)
    for (const def of du(lieu).filter((d) => d.couche))
      it(`${lieu} : ${def.id}`, () => {
        const s = salle(lieu);
        const e = poser(s, def.id, 0);
        // rien n'est bouché : on marche dessus
        expect(buildLayout(roomOf(s, c), c, s.equipment).blocked.every((v) => v === 0)).toBe(true);
        // un meuble peut se poser au même endroit, et un tapis sous un meuble
        const machine = du(lieu).find((d) => d.categorie === 'machine')!;
        expect(canPlace(c, roomOf(s, c), s.equipment, { defId: machine.id, x: e.x, y: e.y, rot: 0 }).ok).toBe(true);
        // pas deux fois la même couche au même endroit
        expect(canPlace(c, roomOf(s, c), s.equipment, { defId: def.id, x: e.x, y: e.y, rot: 0 }).ok).toBe(false);
        s.equipment = [];
        const m = poser(s, machine.id, 0);
        expect(canPlace(c, roomOf(s, c), s.equipment, { defId: def.id, x: m.x, y: m.y, rot: 0 }).ok).toBe(true);
      });

  it('le nombre est limité', () => {
    const s = salle('las-vegas');
    const max = c.equipment['tapis-rouge']!.max!;
    const room = () => roomOf(s, c);
    let achetees = 0;
    for (let k = 0; k < 400 && achetees <= max; k++) {
      const cand = { defId: 'tapis-rouge', x: (k % 20) * 2, y: Math.floor(k / 20) * 2, rot: 0 as const };
      if (!canPlace(c, room(), s.equipment, cand).ok) continue;
      if (buy(s, c, cand).ok) achetees++;
      else break;
    }
    expect(achetees).toBe(max);
  });
});

/** Sauvegarde comme en écrivait la version 12 (avant ce lot). */
function ancienne(lieu: string, objets: [string, number, number?][], argent = 1000): string {
  const s = createGame(c, 7, lieu);
  s.money = argent;
  s.equipment = objets.map(([id, prix, niveau], i): PlacedEquipment => ({ ...newEquipment(i + 1, id, i * 12, 0, 0, prix), level: niveau ?? 1 }));
  s.nextUid = 100;
  return serialize({ ...s, version: 12 } as GameState, 0);
}

function charger(text: string) {
  const r = deserialize(text, c);
  if (!r.ok) throw new Error(r.error);
  return r;
}

describe('sauvegardes d’avant le lot 3', () => {
  it('salle des fêtes : nouveaux modèles, objets disparus remboursés avec leurs améliorations', () => {
    const r = charger(ancienne('petite-ville', [['blackjack', 0], ['plante', 7200], ['neon', 21600], ['roue-kermesse', 270000, 2]]));
    expect(r.state.version).toBe(STATE_VERSION);
    expect(r.state.equipment.map((e) => [e.defId, e.prixPaye])).toEqual([['blackjack', 0], ['pots-fleurs', 7200]]);
    // néon + roue + son niveau 2 (1500 × 180 × prix de l'amélioration)
    expect(r.state.money).toBe(1000 + 21600 + 270000 + 1500 * 180 * 2.5);
    expect(r.notice).toContain('remboursés');
    const encore = charger(serialize(r.state, 0));
    expect(encore.notice).toBeUndefined();
    expect(encore.state.money).toBe(r.state.money);
  });
  it('Trèfle Noir : les tables et la machine de base deviennent les nouveaux modèles', () => {
    const r = charger(ancienne('ville-mafieuse', [['blackjack', 0], ['machine-a-sous', 100, 2], ['tableau', 200], ['piano', 900], ['baccara', 5000]]));
    expect(r.state.equipment.map((e) => [e.defId, e.prixPaye, e.level])).toEqual([
      ['blackjack-trefle', 0, 1],
      ['machine-borsalino', 100, 2],
      ['peinture-classe', 200, 1],
    ]);
    expect(r.state.money).toBe(1000 + 900 + 5000);
  });
  it('Las Vegas : la Roue du Million et le sic bo sont remboursés, le baccara et la fontaine restent', () => {
    const r = charger(ancienne('las-vegas', [['craps', 0], ['baccara', 5000], ['fontaine', 4000], ['roue-million', 100, 2], ['sic-bo', 200]]));
    expect(r.state.equipment.map((e) => e.defId)).toEqual(['craps-vegas', 'baccara', 'fontaine']);
    expect(r.state.money).toBe(1000 + 100 + 200 + 60000 * 12000 * 2.5);
  });
  it('on peut continuer à jouer après la conversion', () => {
    const r = charger(ancienne('petite-ville', [['blackjack', 0], ['craps', 100]]));
    advance(r.state, c, 120);
    expect(r.state.stats.totalEarned).toBeGreaterThanOrEqual(0);
  });
});

describe('zone de mariage et objets retirés', () => {
  it('on marche dans l’allée, mais rien ne s’y pose', () => {
    // (jamais dos à la salle : pas de rotation 2)
    for (const rot of [0, 1, 3] as const) {
      const s = salle('las-vegas');
      poser(s, 'zone-mariage', rot);
      const l = buildLayout(roomOf(s, c), c, s.equipment);
      const allee = [...l.allee.keys()].filter((i) => l.allee[i]);
      expect(allee.length).toBe(20);
      for (const i of allee) expect(isWalkable(l, i % l.w, Math.floor(i / l.w))).toBe(true);
      const i = allee[0]!;
      const tabouret = { defId: 'machine-sept', x: i % l.w, y: Math.floor(i / l.w), rot: 0 as const };
      expect(canPlace(c, roomOf(s, c), s.equipment, tabouret).ok).toBe(false);
    }
  });

  it('une partie en version 15 est remboursée en entier', () => {
    const cas: [string, string[]][] = [
      ['petite-ville', ['boule-disco']],
      ['ville-mafieuse', ['lustre', 'tapis-ours']],
      ['las-vegas', ['pole-dance', 'tapis-zebre', 'chapelle']],
    ];
    for (const [lieu, retires] of cas) {
      const s = createGame(c, 7, lieu);
      const garde = s.equipment.length;
      s.money = 1000;
      retires.forEach((defId, k) => s.equipment.push({ ...s.equipment[0]!, uid: 900 + k, defId, prixPaye: 500, pile: 0, level: 1 }));
      const r = deserialize(serialize({ ...s, version: 15 }, 0), c);
      if (!r.ok) throw new Error(r.error);
      expect(r.state.version).toBe(STATE_VERSION);
      expect(r.state.money).toBe(1000 + 500 * retires.length);
      expect(r.state.equipment.length).toBe(garde);
      expect(r.notice).toContain('remboursés');
    }
  });
});
