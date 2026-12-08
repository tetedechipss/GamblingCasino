import { describe, expect, it } from 'vitest';
import { buy, buyZone, fill, priceOf, roomOf, staffCount, step, tenueOf, venueOf } from '../src/sim/game.ts';
import { modsOf } from '../src/sim/mods.ts';
import { buyNode, demenager, moveStatus, nextVenue, reputationGain, traitOffer } from '../src/sim/progression.ts';
import { deserialize, serialize } from '../src/sim/save.ts';
import type { GameState } from '../src/sim/types.ts';
import { content, newGame } from './helpers.ts';
import { packedPlacement } from '../tools/balance/packing.ts';

const c = content;

/** Achète toutes les salles voisines du lieu actuel. */
function ownAll(s: GameState): void {
  s.money += 1e7;
  for (let k = 0; k < 10; k++) for (const z of venueOf(s, c).zones) buyZone(s, c, z.id);
}

/** Une cave prête à déménager : remplie, avec l'argent du bail. */
function readyToMove(seed = 42): GameState {
  const s = newGame(seed);
  s.money = 1e7;
  // la cave de départ seule, remplie surtout de roulettes (le rangement automatique y dépasse le seuil)
  for (const id of [...Array(12).fill('roulette'), ...Array(30).fill('machine-a-sous')]) {
    if (fill(s, c) >= c.venues['cave']!.remplissageDemenagement) break;
    const spot = packedPlacement(c, roomOf(s, c), s.equipment, id);
    if (spot) buy(s, c, spot);
  }
  s.money = 20_000;
  s.stats.totalEarned = 40_000;
  return s;
}

describe('déménagement', () => {
  it('au début : salle vide et pas d’argent pour le bail', () => {
    const s = newGame();
    const st = moveStatus(s, c);
    expect(st.next?.id).toBe('arriere-salle');
    expect(st.fillOk).toBe(false);
    expect(st.moneyOk).toBe(false);
    expect(demenager(s, c, null).ok).toBe(false);
  });
  it('on peut remplir la cave assez pour partir', () => {
    const s = readyToMove();
    expect(fill(s, c)).toBeGreaterThanOrEqual(c.venues['cave']!.remplissageDemenagement);
    expect(moveStatus(s, c).ok).toBe(true);
  });
  it('3 traits proposés, toujours les mêmes, jamais un trait déjà pris', () => {
    const s = readyToMove();
    s.meta.traits = ['bavard'];
    const a = traitOffer(s, c);
    expect(a).toHaveLength(3);
    expect(new Set(a).size).toBe(3);
    expect(a).not.toContain('bavard');
    expect(traitOffer(s, c)).toEqual(a);
  });
  it('déménager : on perd argent, jeux, employés ; on garde collection, cartes, Réputation, traits', () => {
    const s = readyToMove();
    s.cartes = ['tracts'];
    s.seen = { 'mamie-jackpot': 3 };
    s.time = 1500;
    const idx = c.objectives.findIndex((o) => o.id === 'demenager');
    s.objectiveIndex = idx; // objectif en cours : « déménager »
    const gain = reputationGain(s, c);
    expect(gain).toBeGreaterThan(c.regles.reputation.base);
    const offer = traitOffer(s, c);
    expect(demenager(s, c, null).ok).toBe(false); // il faut choisir un trait
    const r = demenager(s, c, offer[0]!);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const n = r.state;
    expect(n.venueId).toBe('arriere-salle');
    expect(n.money).toBe(c.venues['arriere-salle']!.argentDepart);
    expect(n.equipment.map((e) => e.defId)).toEqual(['blackjack-salon']);
    expect(n.staff).toEqual([]);
    expect(n.cartes).toEqual(['tracts']);
    // le patron change de tenue avec la salle
    expect(tenueOf(s, c)?.id).toBe('debutant');
    expect(tenueOf(n, c)?.id).toBe('chemise');
    expect(n.seen).toEqual({ 'mamie-jackpot': 3 });
    expect(n.meta.reputation).toBe(gain);
    expect(n.meta.traits).toEqual([offer[0]]);
    expect(n.meta.offreTraits).toBeNull();
    expect(n.meta.demenagements).toBe(1);
    expect(n.meta.historique).toEqual([{ lieu: 'cave', duree: 1500, gagne: 40_000 }]);
    expect(n.time).toBe(1500);
    // l'objectif « déménager » est validé
    expect(n.objectiveIndex).toBeGreaterThan(idx);
    // le lieu suivant est la petite ville
    expect(nextVenue(n, c)?.numero).toBe(3);
    // le jeu continue normalement dans le nouveau lieu
    for (let i = 0; i < 2000; i++) step(n, c);
    expect(n.clients.length + n.stats.clientsServed).toBeGreaterThan(0);
  });
  it('la Réputation gagnée grandit avec l’argent gagné (racine carrée)', () => {
    const s = newGame();
    s.stats.totalEarned = 0;
    const a = reputationGain(s, c);
    s.stats.totalEarned = 40_000;
    const b = reputationGain(s, c);
    s.stats.totalEarned = 160_000;
    const d = reputationGain(s, c);
    expect(a).toBe(c.regles.reputation.base);
    expect(b).toBeGreaterThan(a);
    expect(d - a).toBeCloseTo(2 * (b - a), 0);
  });
  it('les objets de l’arrière-salle ne s’achètent pas à la cave', () => {
    const s = newGame();
    ownAll(s);
    expect(packedPlacement(c, roomOf(s, c), s.equipment, 'poker-salon')).toBeTruthy();
    const spot = packedPlacement(c, roomOf(s, c), s.equipment, 'poker-salon')!;
    expect(buy(s, c, spot).ok).toBe(false);
    const r = demenager(readyToMove(), c, traitOffer(readyToMove(), c)[0]!);
    if (!r.ok) throw new Error(r.reason);
    const n = r.state;
    ownAll(n);
    for (const id of ['poker-salon', 'billard']) {
      const sp = packedPlacement(c, roomOf(n, c), n.equipment, id);
      expect(sp).toBeTruthy();
      expect(buy(n, c, sp!).ok).toBe(true);
    }
  });
});

describe('arbre de Réputation', () => {
  it('coût, niveaux, cases à débloquer', () => {
    const s = newGame();
    s.meta.reputation = 3;
    expect(buyNode(s, c, 'investisseur').ok).toBe(false); // il faut d'abord « Bas de laine »
    expect(buyNode(s, c, 'bas-de-laine').ok).toBe(true);
    expect(s.meta.reputation).toBe(2);
    expect(buyNode(s, c, 'investisseur').ok).toBe(true);
    expect(s.meta.reputation).toBe(0);
    expect(buyNode(s, c, 'bas-de-laine').ok).toBe(false); // plus de points
    expect(priceOf(s, c, 'machine-a-sous')).toBe(Math.round(25 * 0.95));
    s.meta.reputation = 100;
    for (let i = 0; i < 4; i++) expect(buyNode(s, c, 'bas-de-laine').ok).toBe(true);
    expect(buyNode(s, c, 'bas-de-laine').ok).toBe(false); // niveau maximum (5)
    expect(modsOf(s, c).argentDepart).toBe(750);
  });
  it('argent de départ et employés offerts au déménagement', () => {
    const s = readyToMove();
    s.meta.reputation = 10;
    expect(buyNode(s, c, 'bas-de-laine').ok).toBe(true);
    expect(buyNode(s, c, 'caissier-offert').ok).toBe(true);
    expect(staffCount(s, 'caissier')).toBe(1); // arrive tout de suite dans la cave aussi
    const r = demenager(s, c, traitOffer(s, c)[0]!);
    if (!r.ok) throw new Error(r.reason);
    const v = c.venues['arriere-salle']!;
    expect(r.state.money).toBe(v.argentDepart + 150 * v.multiplicateur);
    expect(staffCount(r.state, 'caissier')).toBe(1);
  });
});

describe('sauvegarde de la progression', () => {
  it('la Réputation, l’arbre et les traits survivent à une sauvegarde', () => {
    const s = readyToMove();
    const r = demenager(s, c, traitOffer(s, c)[1]!);
    if (!r.ok) throw new Error(r.reason);
    r.state.meta.arbre = { 'bas-de-laine': 2, inconnu: 3 };
    const back = deserialize(serialize(r.state, 0), c);
    expect(back.ok).toBe(true);
    if (!back.ok) return;
    expect(back.state.venueId).toBe('arriere-salle');
    expect(back.state.meta.traits).toEqual(r.state.meta.traits);
    expect(back.state.meta.arbre).toEqual({ 'bas-de-laine': 2 });
    expect(back.state.meta.historique).toHaveLength(1);
  });
  it('une sauvegarde sans « meta » se charge (meta neuve)', () => {
    const s = newGame() as unknown as Record<string, unknown>;
    delete s['meta'];
    const back = deserialize(JSON.stringify({ format: 1, savedAt: 0, state: s }), c);
    expect(back.ok).toBe(true);
    if (back.ok) expect(back.state.meta.reputation).toBe(0);
  });

});
