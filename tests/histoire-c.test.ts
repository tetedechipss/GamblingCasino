// Page d'accueil et cinématiques (LOT_HISTOIRE.md, partie C) : le contenu est valide, chaque lieu a sa cinématique,
// elle se déclenche une seule fois, la sauvegarde la retient, et fermer le jeu pendant qu'elle passe ne casse rien.
import { describe, expect, it } from 'vitest';
import { BULLE_MAX, REPLIQUE_MAX, VERBES_CINE } from '../src/sim/content.ts';
import { createGame, STATE_VERSION } from '../src/sim/game.ts';
import { arriveeEnCours, cineDuLieu, cinesOrdonnees, declencherCine, declencherIntro, reprendreHistoire, terminerArrivee, terminerCine } from '../src/sim/histoire.ts';
import { arriverDirectement } from '../src/sim/progression.ts';
import { deserialize, serialize } from '../src/sim/save.ts';
import type { CineEtape } from '../src/sim/types.ts';
import { vraiContenu as c } from './helpers.ts';

const cines = cinesOrdonnees(c);

function toutesLesEtapes(etapes: CineEtape[]): CineEtape[] {
  return etapes.flatMap((e) => (Array.isArray(e['ensemble']) ? [e, ...toutesLesEtapes(e['ensemble'] as CineEtape[])] : [e]));
}

describe('contenu des cinématiques', () => {
  it('le fichier se charge sans avertissement', () => {
    expect(c.histoire).not.toBeNull();
    expect(c.warnings).toEqual([]);
  });

  it('il y a une cinématique par lieu, dans l\'ordre, de la nouvelle partie jusqu\'à Las Vegas', () => {
    expect(cines.map((q) => q.lieu)).toEqual([1, 2, 3, 4, 5]);
    for (const q of cines) expect(cineDuLieu(c, q.lieu)).toBe(q);
  });

  it('chaque cinématique a des décors, des acteurs et des étapes valides', () => {
    const h = c.histoire!;
    expect(h.decors[h.accueil.decor]).toBeDefined();
    for (const q of cines) {
      expect(h.decors[q.decor], q.id).toBeDefined();
      expect(q.etapes.length, q.id).toBeGreaterThan(8);
      for (const e of toutesLesEtapes(q.etapes)) {
        const verbes = VERBES_CINE.filter((v) => e[v] !== undefined);
        expect(verbes.length, `${q.id} ${JSON.stringify(e)}`).toBe(1);
        if (typeof e['decor'] === 'string') expect(h.decors[e['decor']], q.id).toBeDefined();
        if (e['dit']) {
          expect(q.acteurs[String(e['dit'])], `${q.id} acteur`).toBeDefined();
          expect(String(e['texte']).length).toBeLessThanOrEqual(BULLE_MAX);
        }
      }
    }
  });

  it('les messages d\'arrivée sont courts et montrent un objet qui existe dans le lieu', () => {
    const avecArrivee = cines.filter((q) => q.arrivee);
    expect(avecArrivee.map((q) => q.lieu)).toEqual([2, 3, 5]);
    for (const q of avecArrivee) {
      for (const r of q.arrivee!.repliques) expect(r.length).toBeLessThanOrEqual(REPLIQUE_MAX);
      const objet = q.arrivee!.montre?.objet;
      if (objet) {
        const d = c.equipment[objet]!;
        expect(d, objet).toBeDefined();
        const lieu = Object.values(c.venues).find((v) => v.numero === q.lieu)!;
        expect(d.lieux, objet).toContain(lieu.id);
      }
    }
  });

  it('les images des décors existent', async () => {
    const { existsSync } = await import('node:fs');
    for (const d of Object.values(c.histoire!.decors)) {
      if (d.image) expect(existsSync(`public/assets/${d.image}`), d.image).toBe(true);
      for (const o of d.objets ?? []) expect(existsSync(`public/assets/${o.image}`), o.image).toBe(true);
    }
    for (const q of cines)
      for (const a of Object.values(q.acteurs))
        if (a.qui.startsWith('image:')) expect(existsSync(`public/assets/${a.qui.slice(6)}`), a.qui).toBe(true);
  });
});

describe('déclenchement', () => {
  it('une nouvelle partie commence par l\'introduction, sans message d\'arrivée', () => {
    const s = createGame(c, 1);
    declencherIntro(s, c);
    expect(s.meta.histoire.cine).toBe(cineDuLieu(c, 1)!.id);
    terminerCine(s, c, s.meta.histoire.cine!);
    expect(s.meta.histoire.cine).toBeNull();
    expect(s.meta.histoire.arrivee).toBeNull();
    expect(s.meta.histoire.vues).toContain('intro');
  });

  it('arriver dans un lieu joue sa cinématique une seule fois, puis le message d\'arrivée', () => {
    let s = createGame(c, 2);
    declencherIntro(s, c);
    terminerCine(s, c, 'intro');
    const venue = Object.values(c.venues).find((v) => v.numero === 2)!;
    s = arriverDirectement(s, c, venue.id);
    declencherCine(s, c);
    const id = cineDuLieu(c, 2)!.id;
    expect(s.meta.histoire.cine).toBe(id);
    terminerCine(s, c, id);
    expect(arriveeEnCours(s, c)?.id).toBe(id);
    terminerArrivee(s);
    expect(arriveeEnCours(s, c)).toBeNull();
    declencherCine(s, c); // déjà vue : rien
    expect(s.meta.histoire.cine).toBeNull();
  });
});

describe('sauvegarde', () => {
  it('la version est à jour et l\'histoire est conservée', () => {
    expect(STATE_VERSION).toBeGreaterThanOrEqual(26);
    const s = createGame(c, 3);
    declencherIntro(s, c);
    terminerCine(s, c, 'intro');
    s.meta.histoire.arrivee = 'cave-bar';
    const r = deserialize(serialize(s, 1000), c);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.state.meta.histoire.vues).toEqual(['intro']);
      expect(r.state.meta.histoire.arrivee).toBe('cave-bar');
    }
  });

  it('fermer le jeu pendant une cinématique : au retour, elle compte comme vue et le message du Parrain suit', () => {
    const s = createGame(c, 4);
    s.meta.histoire.cine = 'cave-bar';
    const r = deserialize(serialize(s, 1000), c);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.meta.histoire.cine).toBeNull();
    expect(r.state.meta.histoire.vues).toContain('cave-bar');
    expect(r.state.meta.histoire.arrivee).toBe('cave-bar');
    // idem si on le demande directement
    const t = createGame(c, 5);
    t.meta.histoire.cine = 'cave-bar';
    reprendreHistoire(t, c);
    expect(t.meta.histoire.cine).toBeNull();
  });

  it('une cinématique inconnue dans une sauvegarde est ignorée', () => {
    const s = createGame(c, 6);
    s.meta.histoire.cine = 'nexiste-pas';
    s.meta.histoire.arrivee = 'nexiste-pas';
    const r = deserialize(serialize(s, 1000), c);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.state.meta.histoire.arrivee).toBeNull();
      expect(r.state.meta.histoire.cine).toBeNull();
    }
  });

  it('une ancienne partie (avant l\'histoire) ne rejoue aucune cinématique', () => {
    const s = createGame(c, 7);
    const texte = JSON.parse(serialize(s, 1000));
    delete texte.state.meta.histoire;
    texte.state.version = 25;
    texte.state.venueId = Object.values(c.venues).find((v) => v.numero === 3)!.id;
    const r = deserialize(JSON.stringify(texte), c);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.state.meta.histoire.cine).toBeNull();
      expect(r.state.meta.histoire.arrivee).toBeNull();
      expect(r.state.meta.histoire.vues).toEqual(expect.arrayContaining(['intro', 'cave-bar', 'bar-fetes']));
    }
  });
});
