import { describe, expect, it } from 'vitest';
import { advance, buy, buyZone, fill, multPrix, priceOf, roomOf, spawnClient, startZones, venueOf } from '../src/sim/game.ts';
import { answerDemande, launchSpectacle, onClientContent, spectaclePrice, triggerMecanique } from '../src/sim/mecaniques.ts';
import { arriverDirectement } from '../src/sim/progression.ts';
import { deserialize, serialize } from '../src/sim/save.ts';
import type { SimEvent } from '../src/sim/types.ts';
import { packedPlacement } from '../src/sim/packing.ts';
import { createGame } from '../src/sim/game.ts';
import { findPlacement } from '../src/sim/grid.ts';
import { vraiContenu } from './helpers.ts';

const c = vraiContenu;
const newGame = (seed = 42) => createGame(c, seed);
const LIEUX = Object.values(c.venues).sort((a, b) => a.numero - b.numero);

describe('lieux 3 à 5', () => {
  it('chaque lieu se joue : on y arrive, on y achète, la simulation tourne', () => {
    for (const v of LIEUX) {
      const s = arriverDirectement(newGame(), c, v.id);
      expect(s.venueId).toBe(v.id);
      expect(s.money).toBeGreaterThanOrEqual(v.argentDepart);
      // l'objectif suivant n'est pas l'arrivée dans ce lieu
      const o = c.objectives[s.objectiveIndex];
      if (o?.type === 'lieu') expect(o.cible).toBeGreaterThan(v.numero);
      // au moins 2 équipements propres à ce lieu (à partir du lieu 3)
      const propres = Object.values(c.equipment).filter((d) => d.lieux[0] === v.id);
      if (v.numero >= 3) expect(propres.length, v.id).toBeGreaterThanOrEqual(2);
      // et 3 clients qui n'existaient pas avant
      const nouveaux = Object.values(c.npcs).filter((n) => n.lieux && Math.min(...n.lieux) === v.numero);
      if (v.numero >= 3) expect(nouveaux.length, v.id).toBeGreaterThanOrEqual(3);
      s.money = 1e12;
      // avec tous les espaces achetés : de quoi tout poser
      s.zones = v.zones.map((z) => z.id);
      for (const d of propres) {
        const spot = packedPlacement(c, roomOf(s, c), s.equipment, d.id);
        expect(spot, d.id).not.toBeNull();
        expect(buy(s, c, spot!).ok, d.id).toBe(true);
      }
      advance(s, c, 120);
      expect(s.money).toBeGreaterThanOrEqual(0);
    }
  });

  it('les prix grandissent avec le lieu', () => {
    let last = 0;
    for (const v of LIEUX) {
      const s = arriverDirectement(newGame(), c, v.id);
      expect(multPrix(s, c)).toBeGreaterThanOrEqual(last);
      last = multPrix(s, c);
      expect(priceOf(s, c, 'machine-a-sous')).toBe(Math.round(c.equipment['machine-a-sous']!.prix * last));
    }
  });

  it('salle des fêtes : la fête démarre après assez de clients contents, puis s’arrête', () => {
    const s = arriverDirectement(newGame(), c, 'petite-ville');
    const m = venueOf(s, c).mecanique;
    expect(m?.type).toBe('fete');
    if (m?.type !== 'fete') return;
    const ev: SimEvent[] = [];
    const npc = Object.values(c.npcs)[0]!;
    const cl = spawnClient(s, c, ev, npc.id)!;
    for (let i = 0; i < m.clientsParFete; i++) onClientContent(s, c, cl, npc, ev);
    expect(s.meca.enCours).toBeGreaterThan(0);
    expect(s.stats.fetes).toBe(1);
    expect(ev.some((e) => e.type === 'meca' && e.quoi === 'debut')).toBe(true);
    advance(s, c, m.duree + 1);
    expect(s.meca.enCours).toBe(0);
    expect(s.effets.some((e) => e.id.startsWith('meca'))).toBe(false);
  });

  it('le maire laisse un pourboire quand il part content', () => {
    const s = arriverDirectement(newGame(), c, 'petite-ville');
    const npc = c.npcs['monsieur-le-maire']!;
    expect(npc.comportement).toBe('pourboire');
    const ev: SimEvent[] = [];
    const cl = spawnClient(s, c, ev, npc.id)!;
    const avant = s.money;
    onClientContent(s, c, cl, npc, ev);
    expect(s.money).toBeGreaterThan(avant);
    expect(s.stats.pourboires).toBe(s.money - avant);
  });

  it('la mécanique de chaque lieu se déclenche sans erreur', () => {
    for (const v of LIEUX) {
      if (!v.mecanique) continue;
      const s = arriverDirectement(newGame(), c, v.id);
      expect(triggerMecanique(s, c, [])).toBe(true);
      advance(s, c, 90);
      expect(s.money).toBeGreaterThanOrEqual(0);
    }
  });

  it('une sauvegarde d’avant les retouches (v9) n’est pas chargée : nouvelle partie', () => {
    const s = newGame();
    const r = deserialize(JSON.stringify({ format: 1, savedAt: 0, state: { ...s, version: 9 } }), c);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.tropAncienne).toBe(true);
    const again = deserialize(serialize(s, 0), c);
    expect(again.ok).toBe(true);
  });

  it('ville mafieuse : le parrain vient demander une faveur ; 3 faveurs = un cadeau', () => {
    const s = arriverDirectement(newGame(), c, 'ville-mafieuse');
    const m = venueOf(s, c).mecanique;
    expect(m?.type).toBe('parrain');
    if (m?.type !== 'parrain') return;
    advance(s, c, m.premierApres + 1);
    expect(s.demande?.source).toBe('parrain');
    expect(s.clients.some((q) => q.npcId === m.client) || s.fileArrivees.includes(m.client)).toBe(true);
    s.money = 1e6;
    let ev: SimEvent[] = [];
    for (let k = 0; k < m.faveursPourCadeau; k++) {
      if (!s.demande) {
        s.meca.timer = 0.01;
        s.demande = null;
        advance(s, c, 0.1);
      }
      const def = m.faveurs.find((f) => f.id === s.demande!.id)!;
      ev = [];
      answerDemande(s, c, def.choix.findIndex((ch) => ch.faveur), ev);
    }
    expect(s.stats.faveurs).toBe(m.faveursPourCadeau);
    expect(ev.some((e) => e.type === 'meca' && e.quoi === 'cadeau')).toBe(true);
    expect(s.meca.faveurs).toBe(0);
  });

  it('refuser une faveur ne ruine jamais : effets courts, pertes limitées', () => {
    const m = c.venues['ville-mafieuse']!.mecanique;
    if (m?.type !== 'parrain') throw new Error('pas de parrain');
    for (const f of m.faveurs) {
      // le choix par défaut (sans réponse) est un refus
      expect(f.choix[f.defaut]?.faveur, f.id).toBeFalsy();
      for (const ch of f.choix) {
        expect(ch.duree ?? 0, f.id).toBeLessThanOrEqual(180);
        for (const a of ch.actions ?? []) if (a.code === 'perte') expect(a.part, f.id).toBeLessThanOrEqual(0.25);
      }
    }
  });

  it('Bruno la Muraille fait fuir les tricheurs autour de lui', () => {
    const s = arriverDirectement(newGame(), c, 'ville-mafieuse');
    const ev: SimEvent[] = [];
    const tricheur = Object.values(c.npcs).find((n) => n.comportement === 'tricheur')!;
    const t = spawnClient(s, c, ev, tricheur.id)!;
    const b = spawnClient(s, c, ev, 'bruno-la-muraille')!;
    t.triche = true;
    t.phase = 'joue';
    b.phase = 'joue';
    b.x = t.x + 1;
    b.y = t.y;
    advance(s, c, 0.1);
    expect(t.triche).toBe(false);
    expect(['leve', 'depart']).toContain(t.phase);
  });

  it('le livreur sert à boire aux clients assoiffés autour de lui', () => {
    const s = arriverDirectement(newGame(), c, 'las-vegas');
    const ev: SimEvent[] = [];
    const q = spawnClient(s, c, ev, 'mamie-startup')!;
    const l = spawnClient(s, c, ev, 'livreur-bubble-tea')!;
    q.assoiffe = true;
    l.x = q.x + 1;
    l.y = q.y;
    const avant = s.stats.boissons;
    advance(s, c, 0.1);
    expect(q.assoiffe).toBe(false);
    expect(s.stats.boissons).toBe(avant + 1);
  });

  it('Las Vegas : un spectacle se paie, dure, puis la troupe se repose', () => {
    const s = arriverDirectement(newGame(), c, 'las-vegas');
    const m = venueOf(s, c).mecanique;
    expect(m?.type).toBe('spectacle');
    if (m?.type !== 'spectacle') return;
    const sp = m.spectacles[0]!;
    s.money = 0;
    expect(launchSpectacle(s, c, sp.id).ok).toBe(false); // pas assez d'argent
    s.money = spectaclePrice(s, c, sp) + 10;
    expect(launchSpectacle(s, c, sp.id).ok).toBe(true);
    expect(s.money).toBe(10);
    expect(launchSpectacle(s, c, sp.id).ok).toBe(false); // un seul à la fois
    advance(s, c, sp.duree + 1);
    expect(s.meca.enCours).toBe(0);
    s.money = 1e12;
    expect(launchSpectacle(s, c, sp.id).ok).toBe(false); // la troupe se repose
    advance(s, c, m.recharge);
    expect(launchSpectacle(s, c, sp.id).ok).toBe(true);
    expect(s.stats.spectacles).toBe(2);
  });

  it('la fin à Las Vegas : dernier objectif, écran de fin une fois, puis on continue', () => {
    const s = arriverDirectement(newGame(), c, 'las-vegas');
    const i = c.objectives.findIndex((o) => o.type === 'fin');
    expect(i).toBeGreaterThan(0);
    expect(c.objectives[i + 1]?.type).toBe('jamais'); // après la fin, le jeu continue
    s.objectiveIndex = i;
    const cible = (c.objectives[i] as { cible: number }).cible;
    s.stats.totalEarned = cible;
    const ev = advance(s, c, 1);
    expect(ev.some((e) => e.type === 'fin')).toBe(true);
    expect(s.meta.fin).toEqual({ temps: expect.any(Number), vue: false });
    expect(s.objectiveIndex).toBe(i + 1);
    // une seule fois
    expect(advance(s, c, 5).some((e) => e.type === 'fin')).toBe(false);
    const r = deserialize(serialize(s, 0), c);
    expect(r.ok && r.state.meta.fin?.vue).toBe(false);
    advance(s, c, 60);
    expect(s.money).toBeGreaterThan(0);
  });

  it('les textes de fin parlent de vraies statistiques', () => {
    const s = newGame();
    const connues = new Set([...Object.keys(s.stats), 'temps', 'collection', 'cartes', 'traits', 'reputation']);
    for (const l of c.fin.lignes) {
      expect(connues.has(l.stat), l.stat).toBe(true);
      for (const [, k] of l.texte.matchAll(/\{(\w+)\}/g)) if (k !== 'n') expect(connues.has(k!), k).toBe(true);
    }
    for (const t of c.fin.titres) expect(connues.has(t.si), t.si).toBe(true);
    expect(c.fin.titres.at(-1)?.min).toBe(0); // toujours un titre
  });
});

describe('lot 1 : lieux, salles, nettoyage', () => {
  it('5 lieux, Las Vegas est le dernier ; le lieu 3 est la salle des fêtes', () => {
    expect(LIEUX.map((v) => v.numero)).toEqual([1, 2, 3, 4, 5]);
    expect(LIEUX.at(-1)!.id).toBe('las-vegas');
    expect(LIEUX[2]!.nom).toBe('Salle des fêtes');
    // chaque client vient dans des lieux qui existent, et Las Vegas a ses clients
    for (const n of Object.values(c.npcs)) for (const l of n.lieux) expect(l, n.id).toBeLessThanOrEqual(5);
    expect(Object.values(c.npcs).filter((n) => n.lieux.includes(5)).length).toBeGreaterThanOrEqual(10);
    // multiplicateurs, étoiles et baux grandissent d'un lieu à l'autre
    for (let i = 1; i < LIEUX.length; i++) {
      expect(LIEUX[i]!.multiplicateur).toBeGreaterThan(LIEUX[i - 1]!.multiplicateur);
      expect(LIEUX[i]!.qualiteMax).toBe(i + 1);
      expect(LIEUX[i]!.bail).toBeGreaterThan(LIEUX[i - 1]!.bail);
    }
  });

  it('salle de départ : 11 × 7 au plus, la cave et l’arrière-salle plus petites', () => {
    for (const v of LIEUX) {
      const depart = v.zones.filter((z) => z.prix === 0);
      expect(depart.length, v.id).toBe(1);
      const z = depart[0]!;
      expect(z.largeur, v.id).toBeLessThanOrEqual(11);
      expect(z.hauteur, v.id).toBeLessThanOrEqual(7);
      if (v.numero <= 2) expect(z.largeur * z.hauteur, v.id).toBeLessThan(11 * 7);
      // la porte donne sur la salle de départ
      expect(v.entree, v.id).toBeGreaterThanOrEqual(z.x);
      expect(v.entree, v.id).toBeLessThan(z.x + z.largeur);
      expect(z.y + z.hauteur, v.id).toBe(v.hauteur);
    }
  });

  it('espaces à acheter : 0, 1, 2, 3 puis 4 ; chacun s’ouvre en partant de la salle de départ', () => {
    expect(LIEUX.map((v) => v.zones.filter((z) => z.prix > 0).length)).toEqual([0, 1, 2, 3, 4]);
    for (const v of LIEUX) {
      const s = arriverDirectement(newGame(), c, v.id);
      s.money = 1e15;
      for (let k = 0; k < v.zones.length; k++) for (const z of v.zones) if (!s.zones.includes(z.id)) buyZone(s, c, z.id);
      expect(s.zones.length, v.id).toBe(v.zones.length);
    }
  });

  it('le remplissage ne compte que la salle de départ', () => {
    const s = arriverDirectement(newGame(), c, 'arriere-salle');
    const avant = fill(s, c);
    s.zones = venueOf(s, c).zones.map((z) => z.id);
    s.money = 1e15;
    // une machine posée dans l'espace acheté ne change pas le remplissage
    const autre = venueOf(s, c).zones.find((z) => z.prix > 0)!;
    const spot = findPlacement(c, roomOf(s, c), s.equipment, 'machine-occasion', [(autre.x + autre.largeur / 2) * 2, (autre.y + autre.hauteur / 2) * 2])!;
    expect(spot.x).toBeGreaterThanOrEqual(autre.x * 2);
    expect(buy(s, c, spot).ok).toBe(true);
    expect(fill(s, c)).toBeCloseTo(avant, 9);
    expect(startZones(venueOf(s, c))).toEqual(['salle']);
  });

  it('plus aucun événement au hasard : en 30 minutes dans la cave, aucune demande n’arrive', () => {
    const s = newGame();
    let demandes = 0;
    for (let i = 0; i < 30 * 60; i++) {
      if (advance(s, c, 1).some((e) => e.type === 'demande')) demandes++;
    }
    expect(demandes).toBe(0);
    expect(s.demande).toBeNull();
  });

  it('plus de gérant', () => {
    expect(c.staff['gerant']).toBeUndefined();
    expect(c.objectives.some((o) => o.type === 'employe' && o.employe === 'gerant')).toBe(false);
  });
});
