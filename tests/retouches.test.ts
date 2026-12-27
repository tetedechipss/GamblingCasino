// Retouches demandées après le lot Histoire : déménager avec de l'argent seulement, tables de face, pile proportionnelle,
// tenues des employés, le Parrain « montre seulement ».
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { advance, newEquipment, pileCap, roomOf, staffImage, tauxPlein, venueOf } from '../src/sim/game.ts';
import { findPlacement, peutPivoter, rotationPermise, rotationSuivante } from '../src/sim/grid.ts';
import { moveStatus } from '../src/sim/progression.ts';
import { content, newGame } from './helpers.ts';

const c = content;

describe('déménagement : seul l’argent compte', () => {
  it('une salle vide suffit si on a le bail', () => {
    const s = newGame();
    s.equipment = [];
    const bail = moveStatus(s, c).bail;
    s.money = bail;
    expect(moveStatus(s, c).ok).toBe(true);
    s.money = bail - 1;
    expect(moveStatus(s, c).ok).toBe(false);
  });
});

describe('les tables se posent toujours de face', () => {
  const tables = Object.values(c.equipment).filter((d) => d.categorie === 'table');
  it('aucune table ne pivote', () => {
    expect(tables.length).toBeGreaterThan(5);
    for (const d of tables) {
      expect(peutPivoter(d), d.id).toBe(false);
      expect([1, 2, 3].some((r) => rotationPermise(d, r as 1 | 2 | 3)), d.id).toBe(false);
      expect(rotationPermise(d, 0)).toBe(true);
      // si une vieille partie en avait une de travers, « suivante » la remet de face
      expect(rotationSuivante(d, 1)).toBe(0);
    }
  });
  it('les machines et la décoration pivotent encore', () => {
    for (const id of ['machine-pourrie', 'radio']) expect(peutPivoter(c.equipment[id]!), id).toBe(true);
  });
  it('la recherche d’emplacement ne propose que la rotation 0 pour une table', () => {
    const s = newGame();
    s.equipment = [];
    s.money = 1e6;
    const spot = findPlacement(c, roomOf(s, c), s.equipment, 'poker-cave', [6, 6], 1);
    expect(spot?.rot).toBe(0);
  });
});

describe('le plein de la pile suit ce que rapporte le jeu', () => {
  it('au début, le plafond de base est conservé', () => {
    const s = newGame();
    const e = s.equipment[0]!;
    const def = c.equipment[e.defId]!;
    expect(pileCap(s, c, e)).toBeGreaterThanOrEqual(def.plafond * venueOf(s, c).multiplicateur);
  });
  it('avec beaucoup de bonus, le plein grandit : au moins 5 s de ce que rapporte le jeu plein', () => {
    const s = newGame();
    const e = s.equipment[0]!;
    const avant = pileCap(s, c, e);
    // niveau très haut : les revenus explosent, le plafond de base ne suit pas
    e.level = 200;
    const taux = tauxPlein(s, c, e);
    expect(taux).toBeGreaterThan(0);
    const apres = pileCap(s, c, e);
    expect(apres).toBeGreaterThan(avant);
    expect(apres).toBeGreaterThanOrEqual(taux * c.regles.pile.secondesPleine - 1e-9);
    // la pile ne se remplit donc pas en moins de ~5 s, même table pleine
    expect(apres / taux).toBeGreaterThanOrEqual(c.regles.pile.secondesPleine - 1e-9);
  });
  it('une décoration n’a pas de pile', () => {
    const s = newGame();
    const deco = Object.values(c.equipment).find((d) => d.categorie === 'deco')!;
    const e = newEquipment(999, deco.id, 0, 0, 0, 0);
    expect(tauxPlein(s, c, e)).toBe(0);
  });
});

describe('tenues des employés selon le lieu', () => {
  it('chaque employé a une tenue par lieu où on peut l’embaucher, et le videur fait toujours racaille', () => {
    for (const d of Object.values(c.staff)) {
      expect(d.tenues?.length, d.id).toBeGreaterThan(0);
      for (const t of d.tenues!) expect(t.image).toMatch(/^staff\/.+\.png$/);
    }
    // le lieu 1 : tenue du lieu 1 ; plus loin : la dernière tenue atteinte
    expect(staffImage(c, 'croupier', 1)).toBe('staff/croupier-1.png');
    expect(staffImage(c, 'croupier', 3)).toBe('staff/croupier-3.png');
    expect(staffImage(c, 'croupier', 5)).toBe('staff/croupier-5.png');
    expect(staffImage(c, 'videur', 1)).toBe('staff/videur-1.png');
    // le serveur n'existe qu'à partir du lieu 4 : avant, son image de base
    expect(staffImage(c, 'serveur', 4)).toBe('staff/serveur-4.png');
  });
});

describe('jackpot et gros gain : on saute sur place, on ne court plus', () => {
  it('le patron qui célèbre un gros gain ne bouge pas', () => {
    const s = newGame();
    const p0 = { ...s.player };
    s.patronCourse = { reste: 3, path: [], parle: 0, machine: false, facing: 1 };
    advance(s, c, 2);
    expect(s.player.x).toBeCloseTo(p0.x, 9);
    expect(s.player.y).toBeCloseTo(p0.y, 9);
  });
});

describe('cinématiques : le lieu est montré comme au début de la partie', () => {
  // le vrai contenu du jeu (les tests utilisent sinon un petit contenu à eux)
  const lire = (f: string) => JSON.parse(readFileSync(new URL('../src/content/' + f, import.meta.url), 'utf8')) as any;
  it('chaque décor de salle d’un lieu d’arrivée reprend les objets de départ du lieu', () => {
    const histoire = lire('cinematiques.json');
    const venues = lire('venues.json') as { numero: number; equipementsDepart: { id: string }[] }[];
    const equipement = lire('equipment.json') as { id: string }[];
    for (const cine of Object.values(histoire.cinematiques) as { lieu: number; decor: string; etapes: { decor?: string }[] }[]) {
      for (const id of [cine.decor, ...cine.etapes.map((e) => e.decor)]) {
        const decor = id ? histoire.decors[id] : undefined;
        // « bar-resto » est le resto du bar, pas la salle de jeu
        if (!decor || decor.salle !== cine.lieu || id === 'bar-resto') continue;
        const v = venues.find((q) => q.numero === decor.salle)!;
        if (!v.equipementsDepart.length) continue; // la cave commence vide
        expect(decor.depart, `${id} (lieu ${cine.lieu})`).toBe(true);
        expect(decor.objets ?? [], `${id} : rien posé à la main`).toEqual([]);
        for (const eq of v.equipementsDepart) expect(equipement.some((q) => q.id === eq.id), eq.id).toBe(true);
      }
    }
  });
});
