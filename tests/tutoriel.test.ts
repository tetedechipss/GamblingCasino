// Tutoriel de la cave (LOT_HISTOIRE.md, partie B) : joué jusqu'au bout, dans l'ordre et dans le désordre,
// sans jamais rester bloqué ; sauvegardé ; « Passer » ; aucun imprévu pendant le tutoriel.
import { describe, expect, it } from 'vitest';
import { chooseCard } from '../src/sim/cards.ts';
import {
  advance,
  buy,
  collect,
  countOwned,
  createGame,
  dealerSpot,
  equipmentCenter,
  hire,
  hirePrice,
  movePlayer,
  PATRON_CLIENT_REACH,
  priceOf,
  roomOf,
  sell,
  staffCount,
  tables,
} from '../src/sim/game.ts';
import { buildLayout, cellCenter, findPlacement, isPatronFree } from '../src/sim/grid.ts';
import { deserialize, serialize } from '../src/sim/save.ts';
import {
  argentTutoriel,
  etapeAffichee,
  etapeTuto,
  passerTutoriel,
  startTutorial,
  tutoGeste,
  tutoPeutContinuer,
  tutoSignal,
  tutoSuivant,
  vueTuto,
} from '../src/sim/tutoriel.ts';
import { ETAPES_TUTO, SUITES_TUTO, type Content, type GameState } from '../src/sim/types.ts';
import { REPLIQUE_MAX } from '../src/sim/content.ts';
import { vraiContenu as c } from './helpers.ts';

const k = c.tutoriel!;
// un plombier qui passerait par hasard réparerait la machine du tutoriel en un clin d'œil : l'étape « panne » serait sautée
if (c.npcs['plombier-egare']) c.npcs['plombier-egare'].poids = 0;

function nouvellePartie(seed = 7): GameState {
  const s = createGame(c, seed);
  startTutorial(s, c);
  return s;
}

function poser(s: GameState, defId: string, pres: [number, number]): boolean {
  const spot = findPlacement(c, roomOf(s, c), s.equipment, defId, pres);
  return !!spot && buy(s, c, spot).ok;
}

/** Un endroit libre pour le patron, tout près de ce client. */
function aCote(s: GameState, cl: { x: number; y: number }): { x: number; y: number } {
  const l = buildLayout(roomOf(s, c), c, s.equipment);
  let best = { x: s.player.x, y: s.player.y };
  let d = Infinity;
  for (let y = 0; y < l.h; y++)
    for (let x = 0; x < l.w; x++) {
      if (!isPatronFree(l, x, y)) continue;
      const p = cellCenter([x, y]);
      const dd = Math.hypot(p.x - cl.x, p.y - cl.y);
      if (dd < d) [best, d] = [p, dd];
    }
  return best;
}

/** Le patron se réveille (après un jackpot, il reste par terre jusqu'à ce que le joueur le fasse bouger). */
function reveiller(s: GameState): void {
  if (s.patronKO) movePlayer(s, c, 0.01, 0);
}

/**
 * Fait ce que demande l'étape montrée, comme un joueur (le patron est déplacé directement : les vrais déplacements,
 * au clavier et au joystick, sont vérifiés dans le navigateur par tools/tuto.ts).
 */
function jouerEtape(s: GameState, journal: string[]): void {
  const id = etapeAffichee(s, c)!;
  if (journal[journal.length - 1] !== id) journal.push(id);
  reveiller(s);
  switch (id) {
    case 'marcher':
      s.player = { x: k.pointMarche[0], y: k.pointMarche[1] };
      break;
    case 'table':
      poser(s, k.table, k.passer.table);
      break;
    case 'dealer':
    case 'ramasser': {
      const p = dealerSpot(c, tables(s, c)[0]!)!;
      s.player = { ...p };
      break;
    }
    case 'tricheur': {
      const cl = s.clients.find((q) => q.id === s.tuto?.cible);
      if (cl && cl.phase === 'joue') {
        s.player = aCote(s, cl);
        movePlayer(s, c, 0.01, 0); // le joueur l'a fait bouger : il peut chasser le tricheur
      }
      break;
    }
    case 'boissons':
      poser(s, k.boissons, k.passer.boissons);
      break;
    case 'client-rare':
      if (s.tuto?.fait) {
        tutoSignal(s, c, 'clients-ouvert');
        tutoSignal(s, c, 'clients-ferme');
      }
      break;
    case 'embaucher':
      hire(s, c, k.dealer);
      break;
    case 'machine':
      poser(s, k.machine, [2, 8]);
      break;
    case 'panne': {
      const e = s.equipment.find((q) => q.uid === s.tuto?.cible);
      if (e) {
        const p = equipmentCenter(c, e);
        s.player = { x: p.x, y: p.y + 1 };
      }
      break;
    }
    case 'cartes':
      if (s.offreCartes) chooseCard(s, c, s.offreCartes[0]!);
      break;
    default:
      if (tutoPeutContinuer(s, c)) tutoSuivant(s, c);
  }
}

/** Joue jusqu'à la fin du tutoriel (ou jusqu'à `max` secondes de jeu). Renvoie les étapes vues, dans l'ordre. */
function jouerJusquauBout(s: GameState, max = 900, avant?: (s: GameState) => void): string[] {
  const journal: string[] = [];
  for (let t = 0; s.tuto && t < max; t += 0.5) {
    avant?.(s);
    if (!s.tuto) break;
    jouerEtape(s, journal);
    advance(s, c, 0.5);
  }
  return journal;
}

describe('Tutoriel de la cave', () => {
  it('contenu : chaque étape a ses répliques, assez courtes pour un petit téléphone', () => {
    expect(k).toBeTruthy();
    for (const id of ETAPES_TUTO) {
      const e = k.etapes[id];
      expect(e.repliques.length, id).toBeGreaterThan(0);
      for (const r of [...e.repliques, ...(e.repliquesTactile ?? []), ...(e.attente ? [e.attente] : [])]) expect(r.length, r).toBeLessThanOrEqual(REPLIQUE_MAX);
    }
    expect(c.warnings.filter((w) => w.includes('tutoriel'))).toEqual([]);
  });

  it('argent de départ : de quoi faire tous les achats sans attendre (calculé sur les vrais prix), plus une marge', () => {
    const s = nouvellePartie();
    const achats = priceOf(s, c, k.boissons) + hirePrice(s, c, k.dealer) + priceOf(s, c, k.machine);
    expect(s.money).toBe(achats + k.marge);
    expect(argentTutoriel(s, c)).toBe(s.money);
    expect(k.marge).toBeGreaterThan(0);
    // la table de poker est offerte, tant qu'on n'en a aucune
    expect(priceOf(s, c, k.table)).toBe(0);
    expect(s.equipment.length).toBe(0);
  });

  it('se joue jusqu’au bout, dans l’ordre, en passant par toutes les étapes', () => {
    const s = nouvellePartie();
    const journal = jouerJusquauBout(s);
    expect(s.tuto).toBeNull();
    expect(journal).toEqual([...ETAPES_TUTO]);
    // les événements forcés ont bien eu lieu
    expect(s.stats.nbGrossesMises).toBe(1);
    expect(s.stats.nbJackpots).toBe(1);
    expect(s.stats.expulsions).toBe(1);
    expect(s.stats.reparations).toBe(1);
    expect(s.cartes.length).toBe(1);
    expect(s.seen[k.clientRare]).toBeGreaterThan(0);
    expect(s.seen[k.tricheur]).toBe(1);
    expect(countOwned(s, k.boissons)).toBe(1);
    expect(staffCount(s, k.dealer)).toBe(1);
    // le premier paquet compte comme le premier palier : le suivant vient plus tard, normalement
    expect(s.paliersAtteints).toBe(1);
    expect(s.offreCartes).toBeNull();
  });

  it('dans le désordre : tout acheté d’avance, puis la table et la machine revendues en cours de route', () => {
    const s = nouvellePartie(11);
    // tout de suite, avant même de marcher : table, boissons, machine, dealer
    expect(poser(s, k.table, k.passer.table)).toBe(true);
    expect(poser(s, k.boissons, k.passer.boissons)).toBe(true);
    expect(poser(s, k.machine, [2, 8])).toBe(true);
    expect(hire(s, c, k.dealer).ok).toBe(true);
    let tableVendue = false;
    let machineVendue = false;
    const journal = jouerJusquauBout(s, 1200, (st) => {
      const id = st.tuto && etapeTuto(st.tuto);
      // pendant le tricheur, on revend la table : le Parrain fait racheter une table avant de continuer
      if (id === 'tricheur' && !tableVendue) {
        tableVendue = true;
        for (const e of [...tables(st, c)]) expect(sell(st, c, e.uid).ok).toBe(true);
        expect(etapeAffichee(st, c)).toBe('table');
      }
      // au jackpot, on revend la machine : il faut en racheter une (avec l'argent avancé si besoin)
      if (id === 'jackpot' && !machineVendue) {
        machineVendue = true;
        for (const e of st.equipment.filter((q) => c.equipment[q.defId]?.categorie === 'machine')) expect(sell(st, c, e.uid).ok).toBe(true);
        st.money = 0;
        expect(etapeAffichee(st, c)).toBe('machine');
      }
    });
    expect(tableVendue && machineVendue).toBe(true);
    expect(s.tuto).toBeNull();
    // les achats déjà faits valident leur étape tout de suite ; les objets revendus ont été rachetés
    expect(journal).toContain('fin');
    expect(tables(s, c).length).toBeGreaterThan(0);
    // le tricheur parti avec sa table, un autre est venu après la nouvelle table
    expect(journal.join(',')).toContain('ramasser,table,tricheur');
  });

  it('jamais bloquant : sans argent, le Parrain avance la somme exacte (une seule fois par étape)', () => {
    const s = nouvellePartie(3);
    jouerJusquauBout(s, 900, (st) => {
      if (st.tuto && etapeTuto(st.tuto) === 'boissons' && st.tuto.avance === 0) st.money = 3;
    });
    // pour vérifier précisément : on rejoue jusqu'à l'étape des boissons, ruiné
    const t = nouvellePartie(3);
    const journal: string[] = [];
    while (t.tuto && etapeTuto(t.tuto) !== 'boissons') {
      jouerEtape(t, journal);
      advance(t, c, 0.5);
    }
    t.money = 3;
    advance(t, c, 0.1);
    expect(t.money).toBe(priceOf(t, c, k.boissons));
    expect(t.tuto!.aparte).toContain(k.avance);
    // il dépense ailleurs : le Parrain complète encore, mais jamais plus que le prix de l'achat demandé en tout
    t.money = 0;
    advance(t, c, 0.1);
    expect(t.tuto!.avance).toBe(priceOf(t, c, k.boissons));
    expect(t.money).toBe(3);
    t.money = 0;
    advance(t, c, 0.1);
    expect(t.money).toBe(0);
  });

  it('est sauvegardé : en rouvrant le jeu, on reprend à la même étape', () => {
    const s = nouvellePartie(5);
    const journal: string[] = [];
    while (s.tuto && etapeTuto(s.tuto) !== 'client-rare') {
      jouerEtape(s, journal);
      advance(s, c, 0.5);
    }
    advance(s, c, 0.5);
    tutoSignal(s, c, 'clients-ouvert');
    const r = deserialize(serialize(s, Date.now()), c);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.tuto?.etape).toBe(s.tuto!.etape);
    expect(r.state.tuto?.ouvert).toBe(true);
    // et on finit le tutoriel depuis la partie rechargée
    jouerJusquauBout(r.state);
    expect(r.state.tuto).toBeNull();
  });

  it('une partie d’avant le tutoriel (sauvegarde v23) n’a pas de tutoriel', () => {
    const s = createGame(c, 9);
    const brut = JSON.parse(serialize(s, Date.now()));
    brut.state.version = 23;
    delete brut.state.tuto;
    const r = deserialize(JSON.stringify(brut), c);
    expect(r.ok && r.state.tuto).toBe(null);
  });

  it('une sauvegarde v24 en plein tutoriel reprend à la même étape (l’étape « patience » a été ajoutée)', () => {
    const s = nouvellePartie(9);
    const brut = JSON.parse(serialize(s, Date.now()));
    brut.state.version = 24;
    brut.state.tuto.etape = 7; // « etoiles » dans l'ancienne liste
    const r = deserialize(JSON.stringify(brut), c);
    expect(r.ok && r.state.tuto && etapeTuto(r.state.tuto)).toBe('etoiles');
    brut.state.tuto.etape = 6; // « boissons » ne bouge pas
    const r2 = deserialize(JSON.stringify(brut), c);
    expect(r2.ok && r2.state.tuto && etapeTuto(r2.state.tuto)).toBe('boissons');
  });

  it('on ne passe pas les répliques : une étape se termine par l’action demandée, ou toute seule si ce n’est qu’une explication', () => {
    const s = nouvellePartie(6);
    // une étape d'action (marcher) : aucun geste ne la termine
    for (const g of SUITES_TUTO) expect(tutoGeste(s, c, g)).toBe(false);
    expect(etapeTuto(s.tuto!)).toBe('marcher');
    // les étapes sans action ont chacune ce qui les termine
    for (const id of ETAPES_TUTO) {
      const sans = ['gros-gain', 'patience', 'etoiles', 'jackpot', 'bricoleur', 'demenager', 'fin'].includes(id);
      expect(!!k.etapes[id].suite, id).toBe(sans);
    }
    expect(k.etapes.etoiles.suite).toBe('etoiles');
    expect(k.etapes.bricoleur.suite).toBe('employes');
    expect(k.etapes.demenager.suite).toBe('demenager');
    // étoiles : seul le toucher des étoiles la termine
    s.tuto!.etape = ETAPES_TUTO.indexOf('etoiles');
    expect(tutoGeste(s, c, 'lecture')).toBe(false);
    expect(tutoGeste(s, c, 'employes')).toBe(false);
    expect(tutoGeste(s, c, 'etoiles')).toBe(true);
    expect(etapeTuto(s.tuto!)).toBe('client-rare');
  });

  it('la table à boissons achetée, le Parrain explique la patience (les clients restent plus longtemps à table)', () => {
    const texte = k.etapes.patience.repliques.join(' ');
    expect(texte).toMatch(/patience/i);
    expect(texte).toMatch(/table/);
    expect(ETAPES_TUTO.indexOf('patience')).toBe(ETAPES_TUTO.indexOf('boissons') + 1);
    // pas de phrase pour rassurer sur le coût d'un jackpot
    expect(k.etapes.jackpot.repliques.join(' ')).not.toMatch(/Respire|secondes de revenus/);
  });

  it('jusqu’au tricheur, 3 clients au plus : il reste toujours une place à la table pour qu’il s’assoie et triche', () => {
    for (const graine of [1, 2, 3, 4]) {
      const s = nouvellePartie(graine);
      const journal: string[] = [];
      let max = 0;
      let assis = false;
      for (let t = 0; t < 1200 && s.tuto && s.tuto.etape <= ETAPES_TUTO.indexOf('tricheur'); t++) {
        const triche = s.clients.find((q) => q.id === s.tuto?.cible && q.triche);
        if (triche?.phase === 'joue') assis = true;
        max = Math.max(max, s.clients.filter((q) => q.id !== s.tuto?.cible || etapeTuto(s.tuto!) !== 'tricheur').length);
        // on attend que le tricheur se soit assis avant de le chasser
        if (etapeTuto(s.tuto) !== 'tricheur' || assis) jouerEtape(s, journal);
        advance(s, c, 0.5);
      }
      expect(max, `graine ${graine}`).toBeLessThanOrEqual(k.maxClients);
      expect(assis, `graine ${graine}`).toBe(true);
    }
  });

  it('« Passer le tutoriel » pose la table de poker et la table à boissons, puis plus rien', () => {
    const s = nouvellePartie(13);
    passerTutoriel(s, c);
    expect(s.tuto).toBeNull();
    expect(countOwned(s, k.table)).toBe(1);
    expect(countOwned(s, k.boissons)).toBe(1);
    // déjà posées : pas de doublon
    const t = nouvellePartie(14);
    poser(t, k.table, k.passer.table);
    poser(t, k.boissons, k.passer.boissons);
    passerTutoriel(t, c);
    expect(countOwned(t, k.table)).toBe(1);
    expect(countOwned(t, k.boissons)).toBe(1);
  });

  it('pendant le tutoriel : ni panne, ni tricheur, ni jackpot, ni gros gain, ni paquet imprévus', () => {
    // (étape « dealer » impossible à finir : on y reste)
    const c2: Content = { ...c, tutoriel: { ...k, gainDealer: 1e12 } };
    const s = nouvellePartie(21);
    // le joueur s'arrête à l'étape « dealer » : table, machines, clients… et 20 minutes sans rien faire
    s.player = { x: k.pointMarche[0], y: k.pointMarche[1] };
    advance(s, c2, 1);
    poser(s, k.table, k.passer.table);
    s.money = 1000;
    for (let i = 0; i < 3; i++) poser(s, k.machine, [2, 8]);
    hire(s, c, k.dealer);
    s.stats.totalEarned = 0;
    // l'argent est ramassé de temps en temps (sinon les tables pleines ne rapportent plus)
    for (let i = 0; i < 80; i++) {
      advance(s, c2, 15);
      for (const e of s.equipment) collect(s, c2, e.uid, 'patron');
    }
    expect(etapeTuto(s.tuto!)).toBe('dealer');
    expect(s.stats.totalEarned).toBeGreaterThan(500);
    expect(s.equipment.some((e) => e.panne)).toBe(false);
    expect(s.stats.nbJackpots).toBe(0);
    expect(s.stats.nbGrossesMises).toBe(0);
    expect(s.seen[k.tricheur] ?? 0).toBe(0);
    expect(s.offreCartes).toBeNull();
  });

  it('le patron ne ramasse pas tout seul avant l’étape « ramasser » : l’argent s’entasse sur la table', () => {
    const s = nouvellePartie(4);
    const journal: string[] = [];
    while (s.tuto && etapeTuto(s.tuto) !== 'gros-gain') {
      jouerEtape(s, journal);
      advance(s, c, 0.5);
    }
    expect(s.stats.manualCollected).toBe(0);
    expect(tables(s, c)[0]!.pile).toBeGreaterThanOrEqual(k.gainDealer - 1e-6);
  });

  it('le tricheur n’est chassé qu’après que le joueur a fait bouger le patron (pas avant que le Parrain ait parlé)', () => {
    const s = nouvellePartie(6);
    const journal: string[] = [];
    for (let t = 0; t < 600 && !(s.tuto && etapeTuto(s.tuto) === 'tricheur'); t++) {
      jouerEtape(s, journal);
      advance(s, c, 0.5);
    }
    expect(etapeTuto(s.tuto!)).toBe('tricheur');
    // le tricheur s'assoit ; le patron est posé juste à côté de lui, sans que le joueur l'ait bougé
    for (let t = 0; t < 120; t++) {
      const cl = s.clients.find((q) => q.id === s.tuto?.cible);
      // (après le gros gain, le patron court de joie : on attend qu'il ait fini)
      if (cl?.phase === 'joue' && !s.patronCourse) {
        s.player = aCote(s, cl);
        break;
      }
      advance(s, c, 0.5);
    }
    // 5 secondes juste à côté de lui (on l'y remet s'il est parti porter dehors un client évanoui) : rien ne se passe
    for (let i = 0; i < 10; i++) {
      const cl = s.clients.find((q) => q.id === s.tuto?.cible)!;
      if (s.patronEscorte == null) {
        s.player = aCote(s, cl);
        expect(Math.hypot(cl.x - s.player.x, cl.y - s.player.y)).toBeLessThan(PATRON_CLIENT_REACH);
      }
      advance(s, c, 0.5);
    }
    expect(etapeTuto(s.tuto!)).toBe('tricheur');
    expect(s.clients.find((q) => q.id === s.tuto?.cible)?.phase).toBe('joue');
    // le joueur bouge : chassé
    s.player = aCote(s, s.clients.find((q) => q.id === s.tuto?.cible)!);
    movePlayer(s, c, 0.01, 0);
    advance(s, c, 3);
    expect(etapeTuto(s.tuto!)).not.toBe('tricheur');
  });

  it('montre au joueur où aller (endroits de la salle) et quoi lire, à chaque étape', () => {
    const s = nouvellePartie(8);
    const vue = vueTuto(s, c, false)!;
    expect(vue.id).toBe('marcher');
    expect(vue.monde).toHaveLength(1);
    expect(vue.action).toBe(true);
    expect(vue.repliques.join(' ')).toContain('ZQSD');
    expect(vueTuto(s, c, true)!.repliques.join(' ')).toContain('pouce');
    const journal: string[] = [];
    while (s.tuto && etapeTuto(s.tuto) !== 'demenager') {
      jouerEtape(s, journal);
      advance(s, c, 0.5);
    }
    const dem = vueTuto(s, c, false)!;
    expect(dem.appui).toBe(true);
    expect(dem.jauges).toHaveLength(1); // seulement l'argent du bail
    expect(dem.repliques.join(' ')).toMatch(/9 k \$/);
  });

  it('le simulateur d’équilibrage (createGame) ne lance pas le tutoriel', () => {
    const s = createGame(c, 1);
    expect(s.tuto ?? null).toBeNull();
  });
});

// (utilisé par d'autres fichiers de test si besoin)
export type { Content };
