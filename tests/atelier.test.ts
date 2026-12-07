import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { formatNpcJson, listNpcs, NPC_DIR, pngSize, saveNpc } from '../tools/atelier/files.ts';
import { blank, downscale, fitCell, mirror, prepareImport, removeBackground, type Rgba } from '../tools/atelier/image.ts';
import { slugify } from '../tools/atelier/text.ts';
import { validateNpc } from '../src/sim/content.ts';
import { Pix } from '../tools/art/pixels.ts';
import { toPNG } from '../tools/art/png.ts';

const known = { jeux: ['blackjack', 'machine-a-sous', 'roulette'], comportements: ['normal', 'amene-ami'] };

function sample(id: string): Record<string, unknown> {
  return {
    id,
    nom: 'Tonton Flambeur',
    description: 'Flambe tout.',
    rarete: 'commun',
    lieuMin: 1,
    qualiteMin: 1,
    poids: 5,
    budget: 40,
    generosite: 1.2,
    patience: 90,
    vitesse: 1,
    jeuxPreferes: ['roulette'],
    comportement: 'normal',
    repliques: { arrivee: ['Salut !'], attente: [], depart: ['Ciao.'] },
  };
}

const png = (w: number, h: number) => toPNG(new Pix(w, h)).toString('base64');

describe('atelier PNJ : enregistrement des fichiers', () => {
  let root = '';
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'atelier-'));
    mkdirSync(join(root, NPC_DIR), { recursive: true });
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));

  it('crée le dossier, npc.json et sprite.png', () => {
    const r = saveNpc(root, { id: 'tonton-flambeur', nouveau: true, json: sample('tonton-flambeur'), png: png(32, 32) }, known);
    expect(r.ok).toBe(true);
    const dir = join(root, NPC_DIR, 'tonton-flambeur');
    const json = JSON.parse(readFileSync(join(dir, 'npc.json'), 'utf8'));
    expect(validateNpc({ folder: 'tonton-flambeur', json }).errors).toEqual([]);
    expect(pngSize(readFileSync(join(dir, 'sprite.png')))).toEqual({ w: 32, h: 32 });
    const list = listNpcs(root);
    expect(list.map((e) => e.id)).toEqual(['tonton-flambeur']);
    expect(list[0]!.sprite?.startsWith('data:image/png;base64,')).toBe(true);
  });

  it('modifier sans nouvelle image garde l’image actuelle', () => {
    saveNpc(root, { id: 'tonton', nouveau: true, json: sample('tonton'), png: png(128, 96) }, known);
    const r = saveNpc(root, { id: 'tonton', nouveau: false, json: { ...sample('tonton'), budget: 99 } }, known);
    expect(r.ok).toBe(true);
    const dir = join(root, NPC_DIR, 'tonton');
    expect(JSON.parse(readFileSync(join(dir, 'npc.json'), 'utf8')).budget).toBe(99);
    expect(pngSize(readFileSync(join(dir, 'sprite.png')))).toEqual({ w: 128, h: 96 });
  });

  it('refuse les erreurs avec des messages clairs', () => {
    const bad = (p: Parameters<typeof saveNpc>[1]) => {
      const r = saveNpc(root, p, known);
      expect(r.ok).toBe(false);
      return r.ok ? '' : r.erreurs.join('\n');
    };
    expect(bad({ id: '../pirate', nouveau: true, json: sample('x') })).toMatch(/identifiant/);
    expect(bad({ id: 'Majuscule', nouveau: true, json: sample('Majuscule') })).toMatch(/identifiant/);
    expect(bad({ id: 'fantome', nouveau: false, json: sample('fantome') })).toMatch(/n'existe pas/);
    expect(bad({ id: 'img', nouveau: true, json: sample('img'), png: png(64, 64) })).toMatch(/64×64/);
    expect(bad({ id: 'img', nouveau: true, json: sample('img'), png: 'pasdupng' })).toMatch(/PNG/);
    expect(bad({ id: 'jeu', nouveau: true, json: { ...sample('jeu'), jeuxPreferes: ['bowling'] } })).toMatch(/bowling/);
    expect(bad({ id: 'vide', nouveau: true, json: { ...sample('vide'), nom: '' } })).toMatch(/nom/);
    saveNpc(root, { id: 'double', nouveau: true, json: sample('double') }, known);
    expect(bad({ id: 'double', nouveau: true, json: sample('double') })).toMatch(/existe déjà/);
  });

  it('écrit un npc.json lisible, champs dans l’ordre habituel', () => {
    const text = formatNpcJson({ repliques: { arrivee: ['a'] }, id: 'x', nom: 'X', autre: 1 });
    expect(JSON.parse(text)).toEqual({ id: 'x', nom: 'X', repliques: { arrivee: ['a'] }, autre: 1 });
    expect(text.indexOf('"id"')).toBeLessThan(text.indexOf('"repliques"'));
    expect(text).toContain('"repliques": { "arrivee": ["a"] }');
  });
});

describe('atelier PNJ : identifiant', () => {
  it('fabrique un nom de dossier propre', () => {
    expect(slugify('Gégé le Pigeon')).toBe('gege-le-pigeon');
    expect(slugify("  L'Œil   du Tigre !! ")).toBe('l-oeil-du-tigre');
    expect(slugify('Ça va ?')).toBe('ca-va');
  });
});

function fill(img: Rgba, x: number, y: number, w: number, h: number, c: [number, number, number]): void {
  for (let j = y; j < y + h; j++)
    for (let i = x; i < x + w; i++) img.data.set([...c, 255], (j * img.w + i) * 4);
}
const alpha = (img: Rgba, x: number, y: number) => img.data[(y * img.w + x) * 4 + 3];

describe('atelier PNJ : image importée', () => {
  it('enlève un fond blanc sans toucher au personnage', () => {
    const img = blank(20, 20);
    fill(img, 0, 0, 20, 20, [255, 255, 255]);
    fill(img, 5, 5, 10, 10, [200, 40, 40]);
    fill(img, 8, 8, 2, 2, [250, 250, 250]); // du blanc à l'intérieur : il reste
    const out = removeBackground(img);
    expect(alpha(out, 0, 0)).toBe(0);
    expect(alpha(out, 19, 19)).toBe(0);
    expect(alpha(out, 6, 6)).toBe(255);
    expect(alpha(out, 8, 8)).toBe(255);
  });

  it('réduit une grande image en 32×32, pieds en bas', () => {
    const img = blank(300, 400);
    fill(img, 50, 40, 200, 300, [40, 90, 200]);
    const out = fitCell(img, false);
    expect([out.w, out.h]).toEqual([32, 32]);
    expect(alpha(out, 16, 31)).toBe(255); // posé au sol
    expect(alpha(out, 16, 0)).toBe(255); // occupe toute la hauteur
    expect(alpha(out, 0, 16)).toBe(0); // centré
  });

  it('un pixel art agrandi ×4 redevient exactement l’original', () => {
    const small = blank(32, 32);
    fill(small, 3, 4, 5, 6, [10, 200, 30]);
    fill(small, 20, 10, 7, 20, [250, 100, 0]);
    const big = blank(128, 128);
    for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) big.data.set(small.data.subarray(((y >> 2) * 32 + (x >> 2)) * 4, ((y >> 2) * 32 + (x >> 2)) * 4 + 4), (y * 128 + x) * 4);
    expect(Array.from(downscale(big, 32, 32).data)).toEqual(Array.from(small.data));
  });

  it('miroir case par case pour une planche', () => {
    const sheet = blank(64, 32);
    fill(sheet, 0, 0, 1, 1, [255, 0, 0]);
    const m = mirror(sheet, 32);
    expect(alpha(m, 31, 0)).toBe(255);
    expect(alpha(m, 0, 0)).toBe(0);
  });

  it('reconnaît une planche agrandie et la ramène en 128×96', () => {
    const big = blank(256, 192);
    fill(big, 0, 0, 256, 192, [255, 255, 255]);
    fill(big, 20, 20, 20, 40, [0, 0, 0]);
    const r = prepareImport(big, { fond: true, contour: false, miroir: false, planche: true });
    expect(r.format).toBe('planche');
    expect([r.image.w, r.image.h]).toEqual([128, 96]);
    const s = prepareImport(big, { fond: true, contour: true, miroir: false, planche: false });
    expect([s.image.w, s.image.h]).toEqual([32, 32]);
    expect(s.notes.join(' ')).toMatch(/Contour/);
  });
});
