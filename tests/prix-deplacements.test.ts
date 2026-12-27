// Lot « Road to Vegas » : déplacements du patron plus faciles, tables collées aux murs, prix.json et dealers qui s'améliorent seuls.
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { advance, createGame, freeSeats, hire, newEquipment, seatRate, staffRevenuBonus, staffUpgradePrice, upgradeStaff, usablePlaces } from '../src/sim/game.ts';
import { canPlace, collides, libreProche, moveWithCollision, type Layout } from '../src/sim/grid.ts';
import { ecrirePrix, idsConnus } from '../tools/atelier/prix-files.ts';
import { formaterPrix, nettoyerPrix, validerPrix, type PrixData } from '../tools/atelier/prix.ts';
import { content, newGame, vraiContenu } from './helpers.ts';

/** Une salle de 10 × 10 tiles (20 × 20 petites cases) avec une cloison pleine de 2 petites cases d'épaisseur. */
function salleAvecCloison(trous: number[]): Layout {
  const w = 20;
  const h = 20;
  const l: Layout = {
    w,
    h,
    owned: new Uint8Array(w * h).fill(1),
    blocked: new Int32Array(w * h),
    dealer: new Uint8Array(w * h),
    sol: new Int32Array(w * h),
    allee: new Int32Array(w * h),
    aisle: new Uint8Array(w * h),
    entrance: [0, 0],
    needs: [],
  };
  for (const y of [10, 11]) for (let x = 0; x < w; x++) if (!trous.includes(x)) l.blocked[y * w + x] = 1;
  return l;
}

describe('le patron se faufile dans un passage étroit', () => {
  // le passage fait une petite case (0,5 case du décor) ; le patron en fait 0,44 : il ne passait que pile au milieu
  const passage = salleAvecCloison([10]); // petite case x = 10 : de 5,0 à 5,5 en cases du décor
  const traverse = (x0: number) => {
    let pos = { x: x0, y: 8 };
    for (let i = 0; i < 200; i++) pos = moveWithCollision(passage, pos, 0, -0.05);
    return pos;
  };
  it('pile au milieu, il passe', () => {
    expect(traverse(5.25).y).toBeLessThan(4);
  });
  it('même s’il n’est qu’à moitié en face du passage, il glisse dedans et traverse', () => {
    for (const x0 of [5.0, 5.1, 5.4, 5.5, 5.6]) expect(traverse(x0).y, `départ x = ${x0}`).toBeLessThan(4);
  });
  it('trop loin du passage, il reste bloqué par la cloison', () => {
    expect(traverse(2).y).toBeGreaterThan(5.5);
    expect(traverse(8.5).y).toBeGreaterThan(5.5);
  });
  it('il ne traverse jamais la cloison ailleurs que dans le passage', () => {
    const pleine = salleAvecCloison([]);
    let pos = { x: 5.3, y: 8 };
    for (let i = 0; i < 200; i++) pos = moveWithCollision(pleine, pos, 0, -0.05);
    expect(pos.y).toBeGreaterThan(5.5);
  });
  it('le passage fonctionne aussi de côté (cloison verticale)', () => {
    // même salle tournée : on traverse de gauche à droite
    const l = salleAvecCloison([]);
    l.blocked.fill(0);
    for (const x of [10, 11]) for (let y = 0; y < 20; y++) if (y !== 10) l.blocked[y * 20 + x] = 1;
    for (const y0 of [5.0, 5.4, 5.6]) {
      let pos = { x: 3, y: y0 };
      for (let i = 0; i < 200; i++) pos = moveWithCollision(l, pos, 0.05, 0);
      expect(pos.x, `départ y = ${y0}`).toBeGreaterThan(7);
    }
  });
});

describe('le patron n’est jamais coincé par un meuble', () => {
  it('un meuble posé sur le bord de son corps le dégage au lieu de le bloquer', () => {
    const l = salleAvecCloison([]);
    l.blocked.fill(0);
    // un bloc juste à droite, qui mord sur le patron sans recouvrir le centre de sa case
    const pos = { x: 4.9, y: 6.25 };
    l.blocked[12 * 20 + 10] = 1;
    l.blocked[13 * 20 + 10] = 1;
    expect(collides(l, pos.x, pos.y)).toBe(true);
    const libre = libreProche(l, pos.x, pos.y)!;
    expect(libre).not.toBeNull();
    expect(collides(l, libre.x, libre.y)).toBe(false);
    // même en poussant dans le sens du meuble, il finit par en sortir
    let p = pos;
    for (let i = 0; i < 20; i++) p = moveWithCollision(l, p, 0.05, 0);
    expect(collides(l, p.x, p.y)).toBe(false);
  });
});

describe('les tables se posent contre les murs du côté', () => {
  const arriere = vraiContenu.venues['arriere-salle']!;
  const room = { venue: arriere, zones: [arriere.zones[0]!.id] };
  const z = arriere.zones[0]!;
  const x0 = z.x * 2;
  const y0 = z.y * 2;
  const largeur = z.largeur * 2;

  it('une table de poker collée au mur de gauche : seule la place du mur est perdue', () => {
    const def = vraiContenu.equipment['poker-salon']!;
    for (const x of [x0, x0 + largeur - def.largeur]) {
      expect(canPlace(vraiContenu, room, [], { defId: def.id, x, y: y0 + 4, rot: 0 }), `x = ${x}`).toEqual({ ok: true });
    }
  });
  it('la place collée au mur ne compte pas : pas de client, pas de gains', () => {
    const s = createGame(vraiContenu, 3, 'arriere-salle');
    const def = vraiContenu.equipment['poker-salon']!;
    const sur = newEquipment(s.nextUid++, def.id, x0, y0 + 4, 0, 0);
    const libre = newEquipment(s.nextUid++, def.id, x0 + 10, y0 + 4, 0, 0);
    s.equipment = [sur, libre];
    expect(usablePlaces(s, vraiContenu, libre)).toBe(def.places.length);
    expect(usablePlaces(s, vraiContenu, sur)).toBe(def.places.length - 1);
    const sieges = freeSeats(s, vraiContenu).filter((q) => q.uid === sur.uid);
    expect(sieges.length).toBe(def.places.length - 1);
  });
});

describe('les dealers s’améliorent un par un', () => {
  function deuxDealers() {
    const s = newGame();
    s.money = 1e9;
    const def = content.equipment['blackjack']!;
    s.equipment.push(newEquipment(s.nextUid++, def.id, 4, 12, 0, 0));
    expect(hire(s, content, 'croupier').ok).toBe(true);
    expect(hire(s, content, 'croupier').ok).toBe(true);
    return s;
  }
  it('seul le dealer choisi monte de niveau', () => {
    const s = deuxDealers();
    const [a, b] = s.staff.filter((m) => m.id === 'croupier') as [typeof s.staff[0], typeof s.staff[0]];
    expect(upgradeStaff(s, content, a.uid).ok).toBe(true);
    expect(a.niveau).toBe(2);
    expect(b.niveau ?? 1).toBe(1);
    expect(staffRevenuBonus(s, content, a)).toBeCloseTo(content.paliers.dealers[0]!.revenu);
    expect(staffRevenuBonus(s, content, b)).toBe(0);
  });
  it('le prix vient du palier suivant de prix.json', () => {
    const s = deuxDealers();
    const a = s.staff.find((m) => m.id === 'croupier')!;
    const mult = content.venues[s.venueId]!.multPrix ?? 1;
    expect(staffUpgradePrice(s, content, a)).toBe(Math.round(content.paliers.dealers[0]!.prix * mult));
    for (let i = 0; i < content.paliers.dealers.length; i++) expect(upgradeStaff(s, content, a.uid).ok).toBe(true);
    expect(staffUpgradePrice(s, content, a)).toBe(Infinity);
    expect(upgradeStaff(s, content, a.uid).ok).toBe(false);
  });
  it('un dealer amélioré fait gagner plus à sa table', () => {
    const s = deuxDealers();
    advance(s, content, 30);
    const table = s.equipment.find((e) => content.equipment[e.defId]?.croupier)!;
    const d = s.staff.filter((m) => m.id === 'croupier')[0]!;
    d.targetUid = table.uid;
    d.sit = 1;
    const npc = Object.keys(content.npcs)[0]!;
    const avant = seatRate(s, content, table, npc);
    upgradeStaff(s, content, d.uid);
    expect(seatRate(s, content, table, npc)).toBeGreaterThan(avant);
  });
  it('les autres employés ne s’améliorent plus mais s’embauchent en plusieurs', () => {
    const s = newGame();
    s.money = 1e9;
    for (const id of ['caissier', 'bricoleur', 'videur']) {
      expect(hire(s, content, id).ok, id).toBe(true);
      expect(hire(s, content, id).ok, `${id} (deuxième)`).toBe(true);
      const m = s.staff.find((q) => q.id === id)!;
      expect(upgradeStaff(s, content, m.uid).ok, id).toBe(false);
    }
  });
});

describe('prix.json', () => {
  const connu = { equipements: Object.keys(vraiContenu.equipment), lieux: Object.keys(vraiContenu.venues), employes: Object.keys(vraiContenu.staff) };
  const lire = () => JSON.parse(readFileSync(join('src', 'content', 'prix.json'), 'utf8')) as PrixData;
  it('le jeu lit tous ses prix sans avertissement', () => {
    expect(vraiContenu.warnings.filter((w) => /prix/i.test(w))).toEqual([]);
    for (const d of Object.values(vraiContenu.equipment)) expect(d.prix, d.id).toBeGreaterThanOrEqual(0);
    expect(vraiContenu.equipment['poker-cave']!.prix).toBe(lire().equipements['poker-cave']);
    expect(vraiContenu.venues['arriere-salle']!.bail).toBe(lire().lieux['arriere-salle']!.bail);
    expect(vraiContenu.paliers.jeux.length).toBe(lire().niveauxJeux.length);
  });
  it('le fichier est valide et son écriture est stable (relire/écrire ne change rien)', () => {
    expect(validerPrix(lire(), connu)).toEqual([]);
    const texte = readFileSync(join('src', 'content', 'prix.json'), 'utf8').replace(/\r\n/g, '\n');
    expect(formaterPrix(nettoyerPrix(lire()), connu)).toBe(texte);
  });
  it('refuse les prix absurdes', () => {
    const d = lire();
    d.equipements['poker-cave'] = -5;
    d.niveauxDealers.push({ prix: Number.NaN, revenu: 0 });
    d.lieux['arriere-salle']!.bail = Number.NaN;
    const erreurs = validerPrix(d, connu);
    expect(erreurs.length).toBe(3);
  });

  describe('enregistrement par l’atelier', () => {
    const dossiers: string[] = [];
    afterEach(() => dossiers.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })));
    function faux(): string {
      const racine = mkdtempSync(join(tmpdir(), 'prix-'));
      dossiers.push(racine);
      const dir = join(racine, 'src', 'content');
      mkdirSync(dir, { recursive: true });
      for (const f of ['equipment.json', 'venues.json', 'staff.json', 'prix.json']) writeFileSync(join(dir, f), readFileSync(join('src', 'content', f)));
      return racine;
    }
    it('écrit les changements, avec un niveau ajouté et un prix particulier', () => {
      const racine = faux();
      const d = lire();
      d.equipements['poker-cave'] = 99;
      d.niveauxJeux.push({ prix: 100, bonus: 0.25 });
      d.niveauxJeuxPerso['poker-cave'] = [500, null];
      const r = ecrirePrix(racine, d);
      expect(r).toEqual({ ok: true });
      const relu = JSON.parse(readFileSync(join(racine, 'src', 'content', 'prix.json'), 'utf8')) as PrixData;
      expect(relu.equipements['poker-cave']).toBe(99);
      expect(relu.niveauxJeux.length).toBe(d.niveauxJeux.length);
      expect(relu.niveauxJeuxPerso['poker-cave']).toEqual([500]);
      expect(relu._aide).toBeTruthy();
      expect(idsConnus(racine).equipements).toContain('poker-cave');
    });
    it('n’écrit rien si un prix est faux', () => {
      const racine = faux();
      const avant = readFileSync(join(racine, 'src', 'content', 'prix.json'), 'utf8');
      const d = lire();
      d.equipements['poker-cave'] = -1;
      const r = ecrirePrix(racine, d);
      expect(r.ok).toBe(false);
      expect(readFileSync(join(racine, 'src', 'content', 'prix.json'), 'utf8')).toBe(avant);
    });
  });
});
