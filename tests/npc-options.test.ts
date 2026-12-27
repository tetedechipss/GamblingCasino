// Options par client : « boit » et « marie » (npc.json), suppression d'un client dans l'atelier.
import { mkdtempSync, mkdirSync, existsSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { attendUnVerre } from '../src/sim/game.ts';
import { mariables } from '../src/sim/scene.ts';
import { validateNpc } from '../src/sim/content.ts';
import { supprimerNpc } from '../tools/atelier/files.ts';
import { createGame, spawnClient } from '../src/sim/game.ts';
import { vraiContenu } from './helpers.ts';

describe('options de client', () => {
  it('le Qatari ne boit pas et ne se marie pas, les autres oui', () => {
    expect(vraiContenu.npcs['cheikh-al-fortuna']!.boit).toBe(false);
    expect(vraiContenu.npcs['cheikh-al-fortuna']!.marie).toBe(false);
    expect(vraiContenu.npcs['mamie-jackpot']!.boit).toBe(true);
    expect(vraiContenu.npcs['mamie-jackpot']!.marie).toBe(true);
  });

  it('personne ne lui apporte de verre et il n’est pas « mariable »', () => {
    const s = createGame(vraiContenu, 3, 'las-vegas');
    const q = spawnClient(s, vraiContenu, [], 'cheikh-al-fortuna')!;
    const a = spawnClient(s, vraiContenu, [], 'mamie-jackpot')!;
    for (const k of [q, a]) k.phase = 'flane';
    expect(attendUnVerre(vraiContenu, { ...q, phase: 'joue', seat: { uid: 1, i: 0 } } as never)).toBe(false);
    const ids = mariables(s, vraiContenu).map((x) => x.npcId);
    expect(ids).not.toContain('cheikh-al-fortuna');
    expect(ids).toContain('mamie-jackpot');
  });

  it('refuse un « boit » qui n’est pas vrai/faux', () => {
    const j = { id: 'x', nom: 'X', lieux: [1], poids: 1, budget: 10, generosite: 1, patience: 50, vitesse: 1, boit: 'non', repliques: {} };
    expect(validateNpc({ folder: 'x', json: j }).errors.join(' ')).toMatch(/boit/);
  });
});

describe('suppression dans l’atelier', () => {
  it('déplace le dossier dans la corbeille et refuse un id invalide', () => {
    const root = mkdtempSync(join(tmpdir(), 'atelier-'));
    try {
      const dir = join(root, 'src', 'content', 'npcs', 'zozo');
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, 'npc.json'), '{}');
      expect(supprimerNpc(root, '../etc').ok).toBe(false);
      expect(supprimerNpc(root, 'inconnu').ok).toBe(false);
      expect(supprimerNpc(root, 'zozo').ok).toBe(true);
      expect(existsSync(dir)).toBe(false);
      expect(existsSync(join(root, '.corbeille-atelier'))).toBe(true);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
