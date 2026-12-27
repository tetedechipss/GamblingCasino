// Heure de pointe : toutes les 5 min, le casino se remplit pendant 2 min ; rien pendant le tutoriel.
import { describe, expect, it } from 'vitest';
import { advance, createGame } from '../src/sim/game.ts';
import { startTutorial } from '../src/sim/tutoriel.ts';
import { deserialize, serialize } from '../src/sim/save.ts';
import { vraiContenu as c } from './helpers.ts';

describe('heure de pointe', () => {
  const r = c.regles.pointe;
  it('5 min d’attente, puis 2 min de foule, puis le compte à rebours repart', () => {
    expect([r.periode, r.duree]).toEqual([300, 120]);
    const s = createGame(c, 3);
    expect(s.pointe).toEqual({ prochaine: 300, reste: 0 });
    advance(s, c, 299);
    expect(s.pointe.reste).toBe(0);
    advance(s, c, 2);
    expect(s.pointe.reste).toBeGreaterThan(110);
    advance(s, c, 121);
    expect(s.pointe.reste).toBe(0);
    expect(s.pointe.prochaine).toBeGreaterThan(290);
  });
  it('pas d’heure de pointe pendant le tutoriel', () => {
    const s = createGame(c, 3);
    startTutorial(s, c);
    advance(s, c, 400);
    expect(s.pointe).toEqual({ prochaine: 300, reste: 0 });
  });
  it('se sauvegarde', () => {
    const s = createGame(c, 3);
    advance(s, c, 100);
    const r2 = deserialize(serialize(s, 0), c);
    expect(r2.ok && r2.state.pointe.prochaine).toBeCloseTo(s.pointe.prochaine);
  });
});
