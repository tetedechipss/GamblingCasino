import { describe, expect, it } from 'vitest';
import { absenceGain, applyAbsence } from '../src/sim/offline.ts';
import { step } from '../src/sim/game.ts';
import { deserialize, serialize } from '../src/sim/save.ts';
import { autoPlay, content, newGame } from './helpers.ts';

const c = content;
const H = 3600;

describe('gains hors ligne', () => {
  it('50 % du ramassage moyen des caissiers, 8 h au plus', () => {
    const s = newGame();
    s.stats.ramassageCaissiers = 10;
    expect(absenceGain(s, c, H).gain).toBe(10 * 0.5 * H);
    expect(absenceGain(s, c, 20 * H).gain).toBe(10 * 0.5 * 8 * H);
    expect(absenceGain(s, c, 20 * H).comptees).toBe(8 * H);
  });
  it('absence négative, nulle ou incohérente : 0, jamais de perte', () => {
    const s = newGame();
    s.stats.ramassageCaissiers = 10;
    for (const t of [-500, 0, NaN, Infinity, -Infinity]) expect(absenceGain(s, c, t).gain).toBe(0);
    s.stats.ramassageCaissiers = -3;
    expect(absenceGain(s, c, H).gain).toBe(0);
    const m = s.money;
    applyAbsence(s, absenceGain(s, c, -H));
    expect(s.money).toBe(m);
  });
  it('sans caissier : rien', () => {
    const s = newGame();
    for (let i = 0; i < 2000; i++) step(s, c);
    expect(s.stats.ramassageCaissiers).toBe(0);
    expect(absenceGain(s, c, H).gain).toBe(0);
  });
  it('onglet en arrière-plan : 100 % les 5 premières minutes, puis 50 %', () => {
    const s = newGame();
    s.stats.ramassageCaissiers = 10;
    expect(absenceGain(s, c, 120, true).gain).toBe(1200);
    expect(absenceGain(s, c, 600, true).gain).toBe(10 * 300 + 10 * 0.5 * 300);
  });
  it('carte « Sieste rentable » et arbre « Rentier »', () => {
    const s = newGame();
    s.stats.ramassageCaissiers = 10;
    s.cartes = ['sieste-rentable:epique'];
    expect(absenceGain(s, c, H).gain).toBe(Math.floor(10 * 0.5 * 1.5 * H));
    s.cartes = [];
    s.meta.arbre = { rentier: 1 };
    expect(absenceGain(s, c, 20 * H).comptees).toBe(10 * H);
  });
  it('en jouant avec un caissier, le ramassage moyen suit le revenu', () => {
    const s = newGame();
    autoPlay(s, 1200);
    expect(s.staff.some((m) => m.id === 'caissier')).toBe(true);
    expect(s.stats.ramassageCaissiers).toBeGreaterThan(s.stats.incomeRate * 0.4);
    expect(s.stats.ramassageCaissiers).toBeLessThan(s.stats.incomeRate * 1.6);
    const before = s.stats.totalEarned;
    const a = absenceGain(s, c, H);
    applyAbsence(s, a);
    expect(s.stats.totalEarned).toBe(before + a.gain);
  });
  it('le ramassage moyen est sauvegardé ; une vieille sauvegarde avec caissier en reçoit un', () => {
    const s = newGame();
    s.stats.ramassageCaissiers = 7;
    const back = deserialize(serialize(s, 0), c);
    expect(back.ok && back.state.stats.ramassageCaissiers).toBe(7);
    const old = JSON.parse(serialize(s, 0));
    delete old.state.stats.ramassageCaissiers;
    old.state.stats.incomeRate = 4;
    old.state.staff = [{ uid: 9, id: 'caissier', x: 1, y: 1, path: [], targetUid: null, timer: 0, facing: 1, sit: 0 }];
    const b2 = deserialize(JSON.stringify(old), c);
    expect(b2.ok && b2.state.stats.ramassageCaissiers).toBe(4);
  });
});
