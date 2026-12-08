import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { advance, hire } from '../src/sim/game.ts';
import { deserialize, exportCode, importCode, PREMIERE_VERSION_COMPATIBLE, serialize } from '../src/sim/save.ts';
import { buildContent, partDans, rareteFromPart, validateNpc } from '../src/sim/content.ts';
import { pngSize } from '../tools/atelier/files.ts';
import { drawCharacter, type CharSpec } from '../tools/art/characters.ts';
import { inflateSync } from 'node:zlib';
import equipment from '../src/content/equipment.json';
import venues from '../src/content/venues.json';
import staff from '../src/content/staff.json';
import objectives from '../src/content/objectives.json';
import texts from '../src/content/texts.json';
import comportements from '../src/content/comportements.json';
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
  it('une sauvegarde d’avant les retouches (versions 1 à 9) est refusée comme trop ancienne', () => {
    const s = newGame();
    for (let v = 1; v < PREMIERE_VERSION_COMPATIBLE; v++) {
      const r = deserialize(JSON.stringify({ format: 1, savedAt: 5, state: { ...s, version: v } }), c);
      expect(r.ok, `v${v}`).toBe(false);
      expect(!r.ok && r.tropAncienne, `v${v}`).toBe(true);
    }
    // sans numéro de version non plus
    const { version: _v, ...sans } = s;
    expect(deserialize(JSON.stringify({ format: 1, savedAt: 5, state: sans }), c).ok).toBe(false);
  });
  it('refuse une sauvegarde venue du futur', () => {
    const s = newGame();
    const r = deserialize(JSON.stringify({ format: 1, savedAt: 0, state: { ...s, version: 999 } }), c);
    expect(r.ok).toBe(false);
  });
  it('ignore un équipement disparu et garde l’argent positif', () => {
    const s = newGame();
    s.equipment.push({ uid: 99, defId: 'objet-supprime', x: 0, y: 0, rot: 0, level: 1, pile: 0, prixPaye: 0, usure: 0, panne: false, reparation: 0, pleinDepuis: 0 });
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
  it('tous les clients sont chargés sans avertissement', () => {
    expect(Object.keys(c.npcs).length).toBeGreaterThanOrEqual(36);
    for (const id of ['mamie-jackpot', 'la-baleine', 'don-cannelloni', 'cheikh-al-fortuna', 'papy-turbo', 'la-bande-du-samedi-soir'])
      expect(c.npcs[id], id).toBeDefined();
    expect(c.warnings).toEqual([]);
    for (const n of Object.values(c.npcs)) {
      expect(n.sprite).toBeTruthy();
      expect(c.comportements[n.comportement]).toBeDefined();
      expect(n.repliques.arrivee.length).toBeGreaterThan(0);
      expect(n.repliques.jackpot.length, n.id).toBeGreaterThan(0);
      expect(n.repliques.grossePerte.length, n.id).toBeGreaterThan(0);
      expect(n.lieux.length, n.id).toBeGreaterThan(0);
    }
  });
  it('chaque salle a une tenue de patron, avec son image (128×96)', () => {
    expect(c.tenues.map((t) => t.salle)).toEqual([1, 2, 3, 4, 5]);
    for (const t of c.tenues) {
      const png = readFileSync(`public/assets/characters/patron/${t.id}.png`);
      expect(pngSize(png), t.id).toEqual({ w: 128, h: 96 });
    }
  });
  it('chaque jeu a son jackpot ; chaque client a sa chance de grosse mise', () => {
    for (const d of Object.values(c.equipment)) if (d.categorie !== 'deco') expect(!!d.jackpot, d.id).toBe((d.genre ?? d.id) !== 'poker'); // pas de jackpot au poker
    for (const n of Object.values(c.npcs)) expect(n.grosseMise, n.id).toBeGreaterThanOrEqual(0);
  });
  it('chaque sprite.png fait 32×32 ou 128×96, et correspond à son apparence', () => {
    for (const id of Object.keys(c.npcs)) {
      const dir = new URL(`../src/content/npcs/${id}/`, import.meta.url);
      const bytes = readFileSync(new URL('sprite.png', dir));
      const size = pngSize(bytes);
      expect([size?.w, size?.h], id).toSatisfy(([w, h]: number[]) => (w === 32 && h === 32) || (w === 128 && h === 96));
      const look = JSON.parse(readFileSync(new URL('npc.json', dir), 'utf8')).apparence as CharSpec | undefined;
      if (!look) continue;
      // L'image enregistrée est bien celle de l'apparence (l'atelier pourra la retoucher).
      const drawn = drawCharacter(look);
      expect([drawn.w, drawn.h], id).toEqual([size!.w, size!.h]);
      expect(decodeRgba(bytes, size!.w), id).toEqual(Array.from(drawn.data));
    }
  });
  it('un comportement inconnu donne un message et le client joue normalement', () => {
    const raw = { equipment, venues, staff, objectives, texts, comportements, npcs: [{ folder: 'x', json: { ...c.npcs['mamie-jackpot']!, id: 'x', comportement: 'danseur' } }] };
    const built = buildContent(raw);
    expect(built.npcs['x']!.comportement).toBe('normal');
    expect(built.warnings.join('\n')).toMatch(/danseur/);
  });
  it('chaque client vient seulement dans ses salles', () => {
    // La Baleine ne vient qu'à partir de l'arrière-salle ; Gérard ne vient plus dans les grands casinos.
    expect(c.npcs['la-baleine']!.lieux).not.toContain(1);
    expect(c.npcs['gerard-des-cartons']!.lieux).toEqual([1, 2]);
    // la cave a une clientèle à 1 étoile : ses clients ne doivent pas en exiger plus
    for (const n of Object.values(c.npcs)) if (n.lieux.includes(1)) expect(n.qualiteMin, n.id).toBe(1);
    // assez de clients dans la cave pour que le début reste vivant
    expect(Object.values(c.npcs).filter((n) => n.lieux.includes(1)).length).toBeGreaterThanOrEqual(10);
  });
  it('la rareté est calculée à partir du taux d’apparition', () => {
    expect(rareteFromPart(0.1)).toBe('commun');
    expect(rareteFromPart(0.02)).toBe('rare');
    expect(rareteFromPart(0.005)).toBe('legendaire');
    const n = (id: string, poids: number, lieux: number[]) => ({ id, poids, lieux });
    const list = [n('a', 9, [1]), n('b', 1, [1, 2]), n('c', 3, [2])];
    expect(partDans(list, 'b', 1)).toBeCloseTo(0.1);
    expect(partDans(list, 'b', 2)).toBeCloseTo(0.25);
    expect(partDans(list, 'c', 1)).toBe(0);
    expect(c.npcs['mamie-jackpot']!.rarete).toBe('commun');
    expect(c.npcs['la-baleine']!.rarete).toBe('legendaire');
    // ancien format (lieuMin) toujours accepté
    const old = validateNpc({ folder: 'x', json: { ...c.npcs['mamie-jackpot']!, id: 'x', lieux: undefined, lieuMin: 3 } });
    expect(old.npc?.lieux).toEqual([3, 4, 5]);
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

/** Pixels d'un PNG RGBA 8 bits (filtres PNG décodés), pour comparer à un dessin. */
function decodeRgba(buf: Buffer, w: number): number[] {
  let off = 8;
  const idat: Buffer[] = [];
  while (off < buf.length) {
    const len = buf.readUInt32BE(off);
    if (buf.toString('ascii', off + 4, off + 8) === 'IDAT') idat.push(buf.subarray(off + 8, off + 8 + len));
    off += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const stride = w * 4;
  const h = raw.length / (stride + 1);
  const out: number[] = [];
  let prev = new Uint8Array(stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)]!;
    const line = new Uint8Array(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)));
    for (let i = 0; i < stride; i++) {
      const a = i >= 4 ? line[i - 4]! : 0;
      const b = prev[i]!;
      const cc = i >= 4 ? prev[i - 4]! : 0;
      let pr = 0;
      if (f === 1) pr = a;
      else if (f === 2) pr = b;
      else if (f === 3) pr = (a + b) >> 1;
      else if (f === 4) {
        const p = a + b - cc;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - cc);
        pr = pa <= pb && pa <= pc ? a : pb <= pc ? b : cc;
      }
      line[i] = (line[i]! + pr) & 255;
    }
    out.push(...line);
    prev = line;
  }
  return out;
}
