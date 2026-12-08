import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { advance, hire, STATE_VERSION } from '../src/sim/game.ts';
import { deserialize, exportCode, importCode, serialize } from '../src/sim/save.ts';
import { buildContent, partDans, rareteFromPart, validateNpc } from '../src/sim/content.ts';
import { canPlace } from '../src/sim/grid.ts';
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
  it('une sauvegarde v2 (grandes cases) est réarrangée en petites cases', () => {
    const s = newGame();
    const v2 = {
      ...s,
      version: 2,
      equipment: [
        { uid: 1, defId: 'blackjack', x: 8, y: 7, rot: 0, level: 1, pile: 4, prixPaye: 0 },
        { uid: 5, defId: 'machine-a-sous', x: 5, y: 6, rot: 0, level: 1, pile: 0, prixPaye: 25 },
      ],
      staff: [{ uid: 7, id: 'croupier', x: 9.5, y: 6.5, path: [], targetUid: 1, timer: 0, facing: 1 }],
      clients: [],
    };
    const r = deserialize(JSON.stringify({ format: 1, savedAt: 5, state: v2 }), c);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.notice).toMatch(/réarrangée/);
    expect(r.state.version).toBe(STATE_VERSION);
    expect(r.state.equipment.map((e) => e.defId).sort()).toEqual(['blackjack', 'machine-a-sous']);
    const room = { venue: c.venues['cave']!, zones: r.state.zones };
    for (const e of r.state.equipment) expect(canPlace(c, room, r.state.equipment, e, e.uid).ok).toBe(true);
    expect(r.state.staff[0]!.sit).toBe(0);
    advance(r.state, c, 60);
    expect(r.state.staff[0]!.sit).toBe(1);
  });
  it('une partie de la phase 1 (4 clients vus) se recharge telle quelle', () => {
    const s = newGame();
    s.seen = { 'mamie-jackpot': 12, 'gege-le-pigeon': 3, 'stagiaire-comptable': 5, 'moine-decomplexe': 1 };
    s.money = 321;
    // une vraie sauvegarde v3 : sans les champs ajoutés ensuite
    const { patronAction: _p, ...rest } = s;
    const v3 = {
      ...rest,
      version: 3,
      stats: { totalEarned: 0, manualCollected: 0, staffCollected: 0, incomeRate: 0, clientsServed: 0, clientsComplained: 0, patronDealTime: 0 },
      equipment: s.equipment.map(({ usure: _u, panne: _q, reparation: _r, ...e }) => e),
    };
    const r = deserialize(JSON.stringify({ format: 1, savedAt: 9, state: v3 }), c);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.version).toBe(STATE_VERSION);
    expect(r.notice).toBeUndefined();
    expect(r.state.equipment[0]!.panne).toBe(false);
    expect(r.state.stats.reparations).toBe(0);
    expect(r.state.seen).toEqual(s.seen);
    expect(r.state.money).toBe(321);
    advance(r.state, c, 60);
  });
  it('une sauvegarde v6 garde tout et proposera le déménagement une fois', () => {
    const s = newGame();
    s.money = 77;
    const { demenagementPropose: _d, patronKO: _k, patronCourse: _c, ...rest } = s;
    const r = deserialize(JSON.stringify({ format: 1, savedAt: 0, state: { ...rest, version: 6 } }), c);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.version).toBe(STATE_VERSION);
    expect(r.state.demenagementPropose).toBe(false);
    expect(r.state.money).toBe(77);
    r.state.demenagementPropose = true;
    const again = deserialize(serialize(r.state, 0), c);
    expect(again.ok && again.state.demenagementPropose).toBe(true);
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
    expect(c.tenues.map((t) => t.salle)).toEqual([1, 2, 3, 4, 5, 6]);
    for (const t of c.tenues) {
      const png = readFileSync(`public/assets/characters/patron/${t.id}.png`);
      expect(pngSize(png), t.id).toEqual({ w: 128, h: 96 });
    }
  });
  it('chaque jeu a son jackpot ; chaque client a sa chance de grosse mise', () => {
    for (const d of Object.values(c.equipment)) if (d.categorie !== 'deco') expect(!!d.jackpot, d.id).toBe(d.id !== 'poker'); // pas de jackpot au poker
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
    expect(old.npc?.lieux).toEqual([3, 4, 5, 6]);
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
