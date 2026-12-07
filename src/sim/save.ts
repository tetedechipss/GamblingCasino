// Sauvegarde versionnée : une mise à jour du jeu ne doit jamais casser une partie.
// Pur (pas de localStorage ici) : la couche app/ s'occupe du stockage.
import { createGame, STATE_VERSION } from './game.ts';
import type { Content, GameState } from './types.ts';

export const SAVE_FORMAT = 1;
const CODE_PREFIX = 'CAVE1:';

interface SaveFile {
  format: number;
  savedAt: number;
  state: GameState;
}

/** Migrations : clé = version de départ, renvoie l'état dans la version suivante. */
const MIGRATIONS: Record<number, (s: Record<string, unknown>) => Record<string, unknown>> = {
  // 1: (s) => ({ ...s, version: 2, nouveauChamp: 0 }),
};

export function serialize(s: GameState, now: number): string {
  const file: SaveFile = { format: SAVE_FORMAT, savedAt: now, state: s };
  return JSON.stringify(file);
}

export type LoadResult = { ok: true; state: GameState; savedAt: number } | { ok: false; error: string };

export function deserialize(text: string, c: Content): LoadResult {
  let file: unknown;
  try {
    file = JSON.parse(text);
  } catch {
    return { ok: false, error: 'Sauvegarde illisible.' };
  }
  if (typeof file !== 'object' || file === null || !('state' in file)) return { ok: false, error: 'Ce n’est pas une sauvegarde du jeu.' };
  const f = file as Partial<SaveFile>;
  let raw = f.state as unknown as Record<string, unknown>;
  if (typeof raw !== 'object' || raw === null) return { ok: false, error: 'Sauvegarde vide.' };
  let v = typeof raw['version'] === 'number' ? (raw['version'] as number) : 0;
  if (v > STATE_VERSION) return { ok: false, error: 'Cette sauvegarde vient d’une version plus récente du jeu.' };
  while (v < STATE_VERSION) {
    const m = MIGRATIONS[v];
    if (!m) return { ok: false, error: `Sauvegarde trop ancienne (version ${v}).` };
    raw = m(raw);
    v++;
  }
  try {
    return { ok: true, state: sanitize(raw as unknown as GameState, c), savedAt: Number(f.savedAt) || 0 };
  } catch (e) {
    return { ok: false, error: `Sauvegarde abîmée : ${(e as Error).message}` };
  }
}

const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

/** Remet d'aplomb un état chargé : champs manquants, contenu supprimé entre deux versions… */
export function sanitize(s: GameState, c: Content): GameState {
  if (!c.venues[s.venueId]) throw new Error(`lieu inconnu « ${s.venueId} »`);
  const base = createGame(c, num(s.rng, 1), s.venueId);
  const out: GameState = {
    ...base,
    ...s,
    stats: { ...base.stats, ...(s.stats ?? {}) },
    seen: { ...(s.seen ?? {}) },
  };
  out.money = Math.max(0, num(out.money, base.money));
  out.equipment = (Array.isArray(s.equipment) ? s.equipment : base.equipment)
    .filter((e) => c.equipment[e.defId])
    .map((e) => ({ ...e, pile: Math.max(0, num(e.pile, 0)), level: Math.max(1, num(e.level, 1)) }));
  const uids = new Set(out.equipment.map((e) => e.uid));
  out.clients = (Array.isArray(s.clients) ? s.clients : []).filter((cl) => c.npcs[cl.npcId]);
  for (const cl of out.clients)
    if (cl.seat && !uids.has(cl.seat.uid)) {
      cl.seat = null;
      cl.phase = 'depart';
      cl.path = [];
    }
  out.staff = (Array.isArray(s.staff) ? s.staff : []).filter((m) => c.staff[m.id]);
  const maxUid = Math.max(0, ...out.equipment.map((e) => e.uid), ...out.clients.map((q) => q.id));
  out.nextUid = Math.max(num(out.nextUid, 1), maxUid + 1);
  out.objectiveIndex = Math.min(Math.max(0, num(out.objectiveIndex, 0)), c.objectives.length);
  return out;
}

// ---------- Code texte d'export / import ----------

function toBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

function fromBase64(b64: string): string {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

export function exportCode(s: GameState, now: number): string {
  // Les clients présents ne sont pas utiles dans un code de transfert : on allège.
  const light: GameState = { ...s, clients: [] };
  return CODE_PREFIX + toBase64(serialize(light, now));
}

export function importCode(code: string, c: Content): LoadResult {
  const clean = code.trim().replace(/\s+/g, '');
  if (!clean.startsWith(CODE_PREFIX)) return { ok: false, error: 'Ce code ne ressemble pas à un code de sauvegarde (il doit commencer par CAVE1:).' };
  let text: string;
  try {
    text = fromBase64(clean.slice(CODE_PREFIX.length));
  } catch {
    return { ok: false, error: 'Code incomplet ou abîmé.' };
  }
  return deserialize(text, c);
}
