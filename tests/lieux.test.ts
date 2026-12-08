import { describe, expect, it } from 'vitest';
import { advance, buy, multPrix, priceOf, roomOf, spawnClient, STATE_VERSION, venueOf } from '../src/sim/game.ts';
import { answerDemande, evenementsPossibles, launchSpectacle, onClientContent, spectaclePrice, triggerEvenement, triggerMecanique } from '../src/sim/mecaniques.ts';
import { arriverDirectement } from '../src/sim/progression.ts';
import { deserialize, serialize } from '../src/sim/save.ts';
import type { SimEvent } from '../src/sim/types.ts';
import { packedPlacement } from '../src/sim/packing.ts';
import { content, newGame } from './helpers.ts';

const c = content;
const LIEUX = Object.values(c.venues).sort((a, b) => a.numero - b.numero);

describe('lieux 3 à 6', () => {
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

  it('un événement attend une réponse sans bloquer, puis le choix par défaut s’applique', () => {
    if (!Object.keys(c.evenements).length) return;
    const s = arriverDirectement(newGame(), c, 'petite-ville');
    const ev: SimEvent[] = [];
    expect(triggerEvenement(s, c, ev)).toBe(true);
    expect(s.demande).not.toBeNull();
    expect(triggerEvenement(s, c, ev)).toBe(false); // une seule à la fois
    const t = s.time;
    advance(s, c, c.regles.evenements.delaiReponse + 1);
    expect(s.time).toBeGreaterThan(t);
    expect(s.demande).toBeNull();
    expect(s.stats.evenements).toBe(1);
    expect(s.money).toBeGreaterThanOrEqual(0);
  });

  it('aucun choix d’événement ne fait passer l’argent sous 0', () => {
    for (const e of Object.values(c.evenements)) {
      for (let i = 0; i < e.choix.length; i++) {
        const s = arriverDirectement(newGame(), c, 'petite-ville');
        s.money = 3;
        triggerEvenement(s, c, [], e.id);
        expect(answerDemande(s, c, i).ok).toBe(true);
        advance(s, c, 5);
        expect(s.money, `${e.id} #${i}`).toBeGreaterThanOrEqual(0);
      }
    }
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

  it('une sauvegarde v8 (avant la phase 4) se charge', () => {
    const s = newGame();
    s.money = 1234;
    const { effets: _a, demande: _b, reponse: _c, prochainEvenement: _d, derniersEvenements: _e, meca: _f, gerant: _g, ...rest } = s;
    const { totaux: _t, fin: _fi, gerant: _ge, ...meta } = s.meta;
    const r = deserialize(JSON.stringify({ format: 1, savedAt: 0, state: { ...rest, meta, version: 8 } }), c);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.version).toBe(STATE_VERSION);
    expect(r.state.money).toBe(1234);
    expect(r.state.effets).toEqual([]);
    expect(r.state.meta.fin).toBeNull();
    advance(r.state, c, 30);
    const again = deserialize(serialize(r.state, 0), c);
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

  it('grande ville : l’heure de pointe revient régulièrement et attire du monde', () => {
    const s = arriverDirectement(newGame(), c, 'grande-ville');
    const m = venueOf(s, c).mecanique;
    expect(m?.type).toBe('pointe');
    if (m?.type !== 'pointe') return;
    advance(s, c, m.periode + 1);
    expect(s.meca.enCours).toBeGreaterThan(0);
    expect(s.stats.pointes).toBe(1);
    advance(s, c, m.duree + m.periode);
    expect(s.stats.pointes).toBe(2);
  });

  it('le livreur sert à boire aux clients assoiffés autour de lui', () => {
    const s = arriverDirectement(newGame(), c, 'grande-ville');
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

  it('au moins 12 événements, dont certains propres à un lieu, chacun avec un choix par défaut', () => {
    const evs = Object.values(c.evenements);
    expect(evs.length).toBeGreaterThanOrEqual(12);
    expect(evs.filter((e) => e.lieux?.length).length).toBeGreaterThanOrEqual(4);
    for (const e of evs) {
      expect(e.choix.length, e.id).toBeGreaterThanOrEqual(1);
      expect(e.choix[e.defaut], e.id).toBeDefined();
      for (const ch of e.choix) for (const a of ch.actions ?? []) if (a.code === 'perte') expect(a.part, e.id).toBeLessThanOrEqual(0.2);
    }
    // chaque lieu a des événements possibles
    for (const v of LIEUX) {
      const s = arriverDirectement(newGame(), c, v.id);
      expect(evenementsPossibles(s, c).length, v.id).toBeGreaterThanOrEqual(10);
    }
  });

  it('les événements arrivent tout seuls, et sans réponse la partie continue', () => {
    const s = newGame();
    advance(s, c, c.regles.evenements.premierApres + 1);
    expect(s.demande?.source).toBe('evenement');
    advance(s, c, c.regles.evenements.delaiReponse + 1);
    expect(s.demande).toBeNull();
    expect(s.stats.evenements).toBe(1);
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
