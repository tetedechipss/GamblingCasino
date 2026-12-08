import { describe, expect, it } from 'vitest';
import { Session } from '../src/app/session.ts';
import { content } from './helpers.ts';

function placing(s: Session) {
  const b = s.build.get();
  if (b.mode !== 'place') throw new Error(`pas en train de poser (${b.mode})`);
  return b;
}

describe('aménagement (partie en cours)', () => {
  it('achat en série : le 3e objet est proposé avec le même décalage que le 2e', () => {
    const s = new Session(content, null);
    s.state.money = 1e6;
    s.startPlacing('plante');
    const a = placing(s);
    s.confirmPlace();
    // le joueur pose le 2e juste à gauche du 1er (et non à droite, comme proposé)
    s.setGhostOrigin(a.x - 2, a.y);
    expect(placing(s).check.ok).toBe(true);
    s.confirmPlace();
    const c = placing(s);
    expect([c.x, c.y]).toEqual([a.x - 4, a.y]);
  });

  it('toucher un objet le prend pour le déplacer ; le lâcher ailleurs le pose', () => {
    const s = new Session(content, null);
    s.state.money = 1e6;
    s.startPlacing('plante');
    const a = placing(s);
    s.confirmPlace();
    s.cancelPlace();
    s.openBuild();
    const uid = s.state.equipment.find((e) => e.defId === 'plante')!.uid;
    expect(s.grab(a.x, a.y)).toBe(true);
    expect(placing(s).movingUid).toBe(uid);
    s.setGhostOrigin(a.x - 2, a.y);
    s.confirmPlace();
    const e = s.state.equipment.find((q) => q.uid === uid)!;
    expect([e.x, e.y]).toEqual([a.x - 2, a.y]);
    expect(s.build.get().mode).toBe('select');
  });
});
