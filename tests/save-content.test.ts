import { describe, expect, it } from 'vitest';
import { advance, hire } from '../src/sim/game.ts';
import { deserialize, exportCode, importCode, serialize } from '../src/sim/save.ts';
import { validateNpc } from '../src/sim/content.ts';
import { content, newGame } from './helpers.ts';

const c = content;

describe('sauvegarde', () => {
  it('sauvegarde puis recharge à l’identique', () => {
    const s = newGame();
    s.money = 500;
    hire(s, c, 'caissier');
    advance(s, c, 60);
    const r = deserialize(serialize(s, 123), c);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.state).toEqual(s);
      expect(r.savedAt).toBe(123);
    }
  });
  it('le code d’export fonctionne (avec accents)', () => {
    const s = newGame();
    s.seen['test-é'] = 1;
    const code = exportCode(s, 1);
    expect(code.startsWith('CAVE1:')).toBe(true);
    const r = importCode(code, c);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.state.seen['test-é']).toBe(1);
  });
  it('refuse un code invalide avec un message clair', () => {
    expect(importCode('bonjour', c).ok).toBe(false);
    expect(importCode('CAVE1:%%%', c).ok).toBe(false);
    expect(deserialize('{pas du json', c).ok).toBe(false);
  });
  it('une sauvegarde de la 1re version est mise à jour et les équipements remboursés', () => {
    const s = newGame();
    const v1 = {
      ...s,
      version: 1,
      money: 50,
      zones: undefined,
      staffLevels: undefined,
      equipment: [{ uid: 1, defId: 'machine-a-sous', x: 0, y: 0, rot: 0, level: 1, pile: 3, prixPaye: 25 }],
      staff: [{ uid: 2, id: 'caissier', x: 1, y: 1, path: [], targetUid: null, timer: 0, facing: 1, level: 3 }],
    };
    const r = deserialize(JSON.stringify({ format: 1, savedAt: 5, state: v1 }), c);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.money).toBe(50 + 25 + 3);
    expect(r.notice).toMatch(/remboursés : \+28 \$/);
    expect(r.state.zones).toEqual(['cave']);
    expect(r.state.staffLevels['caissier']).toBe(3);
    expect(r.state.staff).toHaveLength(1);
    expect(Number.isFinite(r.state.staff[0]!.x)).toBe(true);
    // la cave repart avec sa table de départ
    expect(r.state.equipment.map((e) => e.defId)).toEqual(['blackjack']);
    advance(r.state, c, 30);
  });
  it('refuse une sauvegarde venue du futur', () => {
    const s = newGame();
    const r = deserialize(JSON.stringify({ format: 1, savedAt: 0, state: { ...s, version: 999 } }), c);
    expect(r.ok).toBe(false);
  });
  it('ignore un équipement disparu et garde l’argent positif', () => {
    const s = newGame();
    s.equipment.push({ uid: 99, defId: 'objet-supprime', x: 0, y: 0, rot: 0, level: 1, pile: 0, prixPaye: 0 });
    s.money = -50;
    const r = deserialize(serialize(s, 0), c);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.state.equipment.some((e) => e.defId === 'objet-supprime')).toBe(false);
      expect(r.state.money).toBe(0);
    }
  });
});

describe('contenu', () => {
  it('les 4 premiers clients sont chargés sans avertissement', () => {
    expect(Object.keys(c.npcs).sort()).toEqual(['gege-le-pigeon', 'mamie-jackpot', 'moine-decomplexe', 'stagiaire-comptable']);
    expect(c.warnings).toEqual([]);
    for (const n of Object.values(c.npcs)) expect(n.sprite).toBeTruthy();
  });
  it('un client mal rempli donne des messages clairs', () => {
    const r = validateNpc({ folder: 'bidule', json: { id: 'truc', nom: '', rarete: 'mythique', budget: 'beaucoup' } });
    expect(r.npc).toBeNull();
    expect(r.errors.join('\n')).toMatch(/nom/);
    expect(r.errors.join('\n')).toMatch(/rarete/);
    expect(r.errors.join('\n')).toMatch(/budget/);
    expect(r.errors.join('\n')).toMatch(/dossier/);
  });
});
