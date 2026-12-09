// Retouches, lot 2 : la cave et l'arrière-salle ont leurs propres objets, et les anciennes parties sont converties.
import { describe, expect, it } from 'vitest';
import { genreOf } from '../src/sim/bonus.ts';
import { createGame, newEquipment, spawnClient, STATE_VERSION } from '../src/sim/game.ts';
import { deserialize, serialize } from '../src/sim/save.ts';
import type { GameState, PlacedEquipment, SimEvent } from '../src/sim/types.ts';
import { vraiContenu as c } from './helpers.ts';

const ids = (lieu: string) => Object.values(c.equipment).filter((d) => d.lieux.includes(lieu) && !d.deBase).map((d) => d.id).sort();

/** Sauvegarde comme en écrivait la version 10 (avant ce lot). */
function ancienne(lieu: string, objets: [string, number, number?][], argent = 1000): string {
  const s = createGame(c, 7, lieu);
  s.money = argent;
  s.equipment = objets.map(([id, prix, niveau], i): PlacedEquipment => ({ ...newEquipment(i + 1, id, 0, 0, 0, prix), level: niveau ?? 1 }));
  s.nextUid = 100;
  return serialize({ ...s, version: 10 } as GameState, 0);
}

function charger(text: string) {
  const r = deserialize(text, c);
  if (!r.ok) throw new Error(r.error);
  return r;
}

describe('objets propres à chaque lieu', () => {
  it('la boutique de la cave : poker en bois, machine pourrie, vieille télé et radio, rien d’autre', () => {
    // la table à boissons (patience pour tous) s'achète aussi, depuis que la cave commence vide
    expect(ids('cave')).toEqual(['machine-pourrie', 'poker-cave', 'radio', 'table-whisky', 'vieille-tele']);
  });
  it('la boutique de l’arrière-salle', () => {
    expect(ids('arriere-salle')).toEqual(['billard', 'blackjack-salon', 'flechettes', 'flipper', 'machine-occasion', 'poker-salon', 'tele-moderne', 'vieux-canape']);
  });
  it('le billard est la décoration la plus chère', () => {
    const decos = ids('arriere-salle').map((id) => c.equipment[id]!).filter((d) => d.categorie === 'deco');
    expect(decos.sort((a, b) => b.prix - a.prix)[0]!.id).toBe('billard');
  });
  it('on commence avec une cave vide, et de quoi acheter la table de poker en bois', () => {
    const s = createGame(c, 1);
    expect(s.equipment).toEqual([]);
    expect(s.money).toBeGreaterThanOrEqual(c.equipment['poker-cave']!.prix);
  });
  it('un client qui ne joue qu’aux machines à sous vient dès qu’il y a une machine pourrie', () => {
    expect(genreOf(c, 'machine-pourrie')).toBe('machine-a-sous');
    expect(genreOf(c, 'flipper')).toBe('machine-a-sous');
    const s = createGame(c, 3);
    s.equipment.push(newEquipment(50, 'machine-pourrie', 0, 4, 0, 25));
    const vus = new Set<string>();
    const ev: SimEvent[] = [];
    for (let i = 0; i < 600; i++) {
      const cl = spawnClient(s, c, ev);
      if (cl) vus.add(cl.npcId);
      s.clients = [];
    }
    expect(vus.has('josette-petite-monnaie')).toBe(true);
  });
});

describe('anciennes sauvegardes', () => {
  it('la cave : objets remplacés, les autres remboursés en entier', () => {
    const r = charger(ancienne('cave', [['blackjack', 0], ['machine-a-sous', 25, 2], ['roulette', 400], ['bar', 350], ['blackjack', 69]]));
    expect(r.state.version).toBe(STATE_VERSION);
    expect(r.ancienneVersion).toBe(10);
    expect(r.state.equipment.map((e) => [e.defId, e.prixPaye, e.level])).toEqual([
      ['poker-cave', 0, 1],
      ['machine-pourrie', 25, 2],
      ['table-whisky', 0, 1], // lot 4 : la table à boissons est installée
    ]);
    // roulette 400 + bar 350 + seconde table 69
    expect(r.state.money).toBe(1000 + 819);
    expect(r.notice).toContain('+819 $');
  });
  it('l’arrière-salle : nouveaux modèles, améliorations des objets supprimés rendues aussi', () => {
    const r = charger(ancienne('arriere-salle', [['blackjack', 0], ['machine-a-sous', 200], ['poker', 12000], ['canape', 2000], ['roulette', 3200, 2]]));
    expect(r.state.equipment.map((e) => e.defId)).toEqual(['blackjack-salon', 'machine-occasion', 'poker-salon', 'vieux-canape', 'table-bouteilles']);
    // roulette 3200 + son niveau 2 (400 × 8 × 2,5)
    expect(r.state.money).toBe(1000 + 3200 + 400 * 8 * c.regles.niveaux.prix);
  });
  it('le lot 2 ne touche pas aux lieux 3 à 5', () => {
    const r = charger(ancienne('las-vegas', [['bonsai', 350]]));
    expect(r.state.equipment.map((e) => e.defId)).toEqual(['bonsai']);
    expect(r.state.money).toBe(1000);
    // seul le message des nouvelles scènes (lot 5) : aucun remboursement du lot 2
    expect(r.notice ?? '').not.toContain('$');
  });
  it('une partie déjà convertie ne l’est pas une deuxième fois', () => {
    const r = charger(ancienne('cave', [['blackjack', 0], ['bar', 350]]));
    const encore = charger(serialize(r.state, 0));
    expect(encore.notice).toBeUndefined();
    expect(encore.state.money).toBe(r.state.money);
    expect(encore.state.equipment).toHaveLength(r.state.equipment.length);
  });
});
