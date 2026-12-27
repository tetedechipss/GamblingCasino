// Retouches, lot 6 : cartes en 4 raretés, look des cartes, page Clients, atelier.
import { existsSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cardPool, drawCards, rarityChance } from '../src/sim/cards.ts';
import { advance, buy, createGame, hire, layoutOf, newEquipment, serviceEffectif, servir, spawnClient, staffSpeed, staffWorkSpeed, step, WALK } from '../src/sim/game.ts';
import { decoStats, decoTotals } from '../src/sim/bonus.ts';
import { compteurParLieu, listerClients } from '../src/sim/clients.ts';
import { carteConvertie, deserialize, serialize } from '../src/sim/save.ts';
import { fusionEffets, modsOf } from '../src/sim/mods.ts';
import { arriverDirectement } from '../src/sim/progression.ts';
import { bonusSpectacle, dureeSpectacle, lancerSpectacle, prixSpectacle, reposSpectacle, sceneOf, spectaclesDispo } from '../src/sim/scene.ts';
import { packedPlacement } from '../src/sim/packing.ts';
import { roomOf } from '../src/sim/game.ts';
import type { CarteDef, Content, Effet, GameState, RareteCarte } from '../src/sim/types.ts';
import { vraiContenu as c } from './helpers.ts';

const RARETES: RareteCarte[] = ['commun', 'rare', 'epique', 'legendaire'];
const LIEUX = ['cave', 'arriere-salle', 'petite-ville', 'ville-mafieuse', 'las-vegas'];
const cartes = Object.values(c.cartes);
const series = [...new Set(cartes.map((k) => k.serie))];
const versions = (serie: string) => cartes.filter((k) => k.serie === serie);

/** Un nombre qui grandit avec la force d'un effet (pour vérifier que chaque rareté est plus forte). */
function force(e: Effet): number {
  switch (e.code) {
    case 'revenu-voisins':
      return e.parVoisin;
    case 'telepathe':
      return e.max;
    case 'visite':
      return e.nombre / e.periode;
    case 'qualite':
    case 'verre-patience':
    case 'plateau':
    case 'service-patience':
      return e.plus;
    case 'places-en-plus':
      return e.n;
    case 'bouche-a-oreille':
      return e.chance;
    case 'expulsion':
      return e.secondes;
    case 'spectacle-prix':
    case 'spectacle-repos':
      return 1 - e.mult;
    case 'revenu-seuil':
    case 'revenu-peu':
    case 'revenu':
    case 'table-complete':
    case 'arrivees':
    case 'rares':
    case 'patience':
    case 'deco':
    case 'vitesse-employes':
    case 'ramassage-main':
    case 'hors-ligne':
    case 'chance':
    case 'bar':
    case 'vitesse-serveurs':
    case 'spectacle-bonus':
    case 'spectacle-duree':
      return e.mult - 1;
    default:
      return 0;
  }
}

function partie(lieu: string, cartesPrises: string[] = [], seed = 7): GameState {
  const s = createGame(c, seed, lieu);
  s.cartes = [...cartesPrises];
  s.money = 1e12;
  // la cave commence vide : on y pose la table de poker et la table à boissons, comme un joueur qui les a achetées
  if (lieu === 'cave') {
    s.equipment.push(newEquipment(s.nextUid++, 'poker-cave', 6, 1, 0, 0), newEquipment(s.nextUid++, 'table-whisky', 10, 10, 0, 0));
  }
  return s;
}

describe('les cartes en 4 raretés : le contenu', () => {
  it('une carte a soit 4 versions (une par rareté), soit une seule (carte unique)', () => {
    expect(series.length).toBe(35);
    const uniques = series.filter((id) => versions(id).length === 1);
    expect(uniques.sort()).toEqual(['chaises-en-plus', 'happy-hour', 'public-bon-enfant', 'scotch-miracle', 'temple-du-bouton', 'tout-le-monde-debout']);
    for (const id of series) {
      const v = versions(id);
      expect([1, 4], id).toContain(v.length);
      if (v.length === 4) expect(v.map((k) => k.rarete).sort(), id).toEqual([...RARETES].sort());
      for (const k of v) expect(k.unique, k.id).toBe(v.length === 1);
    }
  });
  it('chaque version est plus forte que la précédente', () => {
    for (const id of series.filter((q) => versions(q).length === 4)) {
      const v = RARETES.map((r) => versions(id).find((k) => k.rarete === r)!);
      for (let i = 1; i < 4; i++) {
        const avant = v[i - 1]!.effets.reduce((a, e) => a + force(e), 0);
        const apres = v[i]!.effets.reduce((a, e) => a + force(e), 0);
        expect(apres, `${id} : ${v[i]!.rarete} doit être plus forte que ${v[i - 1]!.rarete}`).toBeGreaterThan(avant);
        expect(v[i]!.effet, id).not.toBe(v[i - 1]!.effet);
      }
    }
  });
  it('chaque carte a un texte, un effet, un dessin et une catégorie', () => {
    for (const k of cartes) {
      expect(k.nom, k.id).toBeTruthy();
      expect(k.effet, k.id).toBeTruthy();
      expect(k.description, k.id).toBeTruthy();
      expect(k.effets.length, k.id).toBeGreaterThan(0);
      expect(k.illustration, k.id).toMatch(/^(jeu|perso|client|patron|fx):/);
    }
    expect(c.warnings.filter((w) => w.startsWith('Carte') || w.startsWith('cards.json'))).toEqual([]);
  });
  it('les cartes liées aux serveurs, aux spectacles et aux bars ne sortent pas là où ils n’existent pas', () => {
    const SERVEURS = ['plateau', 'vitesse-serveurs', 'service-patience'];
    const SPECTACLES = ['spectacle-prix', 'spectacle-repos', 'spectacle-bonus', 'spectacle-duree', 'spectacle-reussi'];
    for (const k of cartes) {
      const codes = k.effets.map((e) => e.code as string);
      if (codes.some((q) => SERVEURS.includes(q))) expect(k.lieuMin, k.id).toBeGreaterThanOrEqual(4);
      if (codes.some((q) => SPECTACLES.includes(q) || q === 'bar')) expect(k.lieuMin, k.id).toBeGreaterThanOrEqual(3);
    }
  });
  it('chaque dessin de carte (jeu, perso, client, patron, fx) existe vraiment', () => {
    const assets = (p: string) => existsSync(`public/assets/${p}`);
    for (const k of cartes) {
      const codes = k.illustration.split(' ').filter(Boolean);
      expect(codes.length, k.id).toBeGreaterThan(0);
      expect(codes.length, k.id).toBeLessThanOrEqual(3);
      for (const code of codes) {
        const [type, id = ''] = code.split(':');
        if (type === 'jeu') {
          const d = c.equipment[id];
          expect(d, `${k.id} : ${code}`).toBeDefined();
          expect(assets(`equipment/${d!.vignette ?? d!.imagesParRotation?.[0] ?? d!.image}`), `${k.id} : image de ${code}`).toBe(true);
        } else if (type === 'perso') expect(c.staff[id] && assets(`characters/${c.staff[id]!.image}`), `${k.id} : ${code}`).toBeTruthy();
        else if (type === 'client') expect(c.npcs[id], `${k.id} : ${code}`).toBeDefined();
        else if (type === 'patron') expect(assets(`characters/patron/${id}.png`), `${k.id} : ${code}`).toBe(true);
        else if (type === 'fx') expect(assets(`fx/${id}.png`), `${k.id} : ${code}`).toBe(true);
        else expect.fail(`${k.id} : dessin « ${code} » inconnu`);
      }
    }
  });
  it('les traits ont une catégorie', () => {
    for (const t of Object.values(c.traits)) expect(t.famille, t.id).toBeTruthy();
  });
});

describe('les choix de 3 cartes', () => {
  it('jamais deux versions de la même carte dans un choix, dans aucun lieu (5000 tirages par lieu)', () => {
    for (const lieu of LIEUX) {
      const s = partie(lieu, [], 11);
      for (let i = 0; i < 5000; i++) {
        const tirage = drawCards(s, c, 3);
        expect(tirage).toHaveLength(3);
        const sers = tirage.map((id) => c.cartes[id]!.serie);
        expect(new Set(sers).size, `${lieu} : ${tirage.join(', ')}`).toBe(3);
      }
    }
  });
  it('jamais de carte de serveurs avant le lieu 4, ni de scène ou de bar avant le lieu 3 (5000 tirages par lieu)', () => {
    const SERVEURS = ['plateau', 'vitesse-serveurs', 'service-patience'];
    const SPECTACLES = ['spectacle-prix', 'spectacle-repos', 'spectacle-bonus', 'spectacle-duree', 'spectacle-reussi'];
    for (const [i, lieu] of LIEUX.entries()) {
      const s = partie(lieu, [], 5);
      const vus = new Set<string>();
      for (let n = 0; n < 5000; n++) for (const id of drawCards(s, c, 3)) vus.add(id);
      for (const id of vus) {
        const codes = c.cartes[id]!.effets.map((e) => e.code as string);
        if (i + 1 < 4) expect(codes.some((q) => SERVEURS.includes(q)), `${lieu} : ${id}`).toBe(false);
        if (i + 1 < 3) expect(codes.some((q) => SPECTACLES.includes(q) || q === 'bar'), `${lieu} : ${id}`).toBe(false);
      }
      // et elles sortent bien là où elles servent
      if (i + 1 >= 4) expect([...vus].some((id) => c.cartes[id]!.famille === 'bar' && c.cartes[id]!.lieuMin === 4)).toBe(true);
      if (i + 1 >= 3) expect([...vus].some((id) => c.cartes[id]!.famille === 'scene')).toBe(true);
    }
  });
  it('le tirage utilise toutes les raretés, les cartes fortes sont plus rares', () => {
    const s = partie('arriere-salle');
    const part = Object.fromEntries(RARETES.map((r) => [r, rarityChance(s, c, r)])) as Record<RareteCarte, number>;
    expect(part.commun).toBeGreaterThan(part.rare);
    expect(part.rare).toBeGreaterThan(part.epique);
    expect(part.epique).toBeGreaterThan(part.legendaire);
    expect(part.legendaire).toBeGreaterThan(0);
  });
  it('une version déjà prise ne revient pas, mais les autres versions de la même carte restent possibles', () => {
    const s = partie('cave', ['nappe-propre:commun']);
    const pool = cardPool(s, c).map((k) => k.id);
    expect(pool).not.toContain('nappe-propre:commun');
    expect(pool).toContain('nappe-propre:rare');
    expect(pool).toContain('nappe-propre:legendaire');
  });
  it('on ne propose jamais plus de cartes que de séries différentes', () => {
    // presque tout est pris : il reste des cartes, mais jamais deux versions d'une même série dans un choix
    const s = partie('las-vegas', cartes.filter((k) => k.serie !== 'tracts' && k.serie !== 'petits-fours').map((k) => k.id));
    const tirage = drawCards(s, c, 3);
    expect(tirage.length).toBe(2);
    expect(new Set(tirage.map((id) => c.cartes[id]!.serie)).size).toBe(2);
  });
});

describe('les versions possédées s’additionnent', () => {
  it('Nappe propre : +10 +20 +30 +50 % = +110 % (et pas ×1,1 ×1,2 ×1,3 ×1,5)', () => {
    const s = partie('cave', ['nappe-propre:commun', 'nappe-propre:rare', 'nappe-propre:epique', 'nappe-propre:legendaire']);
    expect(modsOf(s, c).revenu.table).toBeCloseTo(1 + 0.1 + 0.2 + 0.3 + 0.5);
    s.cartes = ['nappe-propre:commun', 'nappe-propre:rare'];
    expect(modsOf(s, c).revenu.table).toBeCloseTo(1.3);
  });
  it('des cartes différentes se multiplient', () => {
    const s = partie('cave', ['nappe-propre:rare', 'cousin-electricien:rare']);
    const m = modsOf(s, c);
    expect(m.revenu.table).toBeCloseTo(1.2);
    expect(m.revenu.machine).toBeCloseTo(1.2);
    s.meta.traits = ['ancien-croupier']; // +20 % aux tables, d'un trait : se multiplie avec la carte
    expect(modsOf(s, c).revenu.table).toBeCloseTo(1.2 * 1.2);
  });
  it('les malus s’additionnent aussi, les nombres (secondes, places, étoiles, chances) également', () => {
    const s = partie('las-vegas', ['cachet-negocie:commun', 'cachet-negocie:rare', 'tricheur-repenti:commun', 'tricheur-repenti:epique', 'faux-marbre:commun', 'faux-marbre:rare', 'bouche-a-oreille:commun', 'bouche-a-oreille:rare']);
    const m = modsOf(s, c);
    expect(m.spectaclePrix).toBeCloseTo(1 - 0.1 - 0.2);
    expect(m.expulsion).toBe(15 + 60);
    expect(m.qualite).toBeCloseTo(1.5);
    expect(m.boucheAOreille).toBeCloseTo(0.3);
  });
  it('plusieurs versions d’un car ou de la baleine : deux visites séparées', () => {
    const s = partie('las-vegas', ['car-de-retraites:commun', 'car-de-retraites:rare']);
    const v = modsOf(s, c).visites;
    expect(v).toHaveLength(2);
    expect(new Set(v.map((q) => q.id)).size).toBe(2);
  });
  it('fusionEffets ne touche pas aux effets qui n’ont rien à additionner', () => {
    const e: Effet[] = [{ code: 'revenu', cible: 'machine', mult: 1.1 }, { code: 'revenu', cible: 'table', mult: 1.2 }, { code: 'revenu', cible: 'machine', mult: 1.5 }, { code: 'sans-panne' }];
    const f = fusionEffets(e);
    expect(f).toHaveLength(3);
    expect(f[0]).toEqual({ code: 'revenu', cible: 'machine', mult: 1.6 });
    expect(e[0]).toEqual({ code: 'revenu', cible: 'machine', mult: 1.1 }); // l'original n'est pas modifié
  });
});

describe('les parties déjà commencées (sauvegarde d’avant les raretés)', () => {
  /** Une sauvegarde telle qu'elle était à la version 21. */
  function ancienne(cartesPrises: unknown[], offre: unknown[] | null): string {
    const s = createGame(c, 4, 'arriere-salle');
    const brut = JSON.parse(serialize(s, 1000));
    brut.state.version = 21;
    brut.state.cartes = cartesPrises;
    brut.state.offreCartes = offre;
    brut.state.cartesEnAttente = offre ? 1 : 0;
    return JSON.stringify(brut);
  }
  it('les cartes prises sont converties vers la version de leur ancienne rareté', () => {
    const r = deserialize(ancienne(['cousin-electricien', 'effet-domino', 'ruche-a-neons', 'temple-du-bouton', 'scotch-miracle', 'trefle-a-quatre-feuilles'], null), c);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.cartes).toEqual([
      'cousin-electricien:commun',
      'effet-domino:rare',
      'ruche-a-neons:epique',
      'temple-du-bouton:legendaire',
      'scotch-miracle:commun',
      'trefle-a-quatre-feuilles:rare',
    ]);
    // elles servent vraiment : Temple du bouton ×3 sur les machines
    expect(modsOf(r.state, c).revenu.machine).toBeCloseTo(1.1 * 3);
  });
  it('chacune des 25 anciennes cartes est convertie en une carte qui existe', () => {
    const anciennes = ['cousin-electricien', 'effet-domino', 'ruche-a-neons', 'scotch-miracle', 'temple-du-bouton', 'nappe-propre', 'table-complete', 'chaises-en-plus', 'croupier-telepathe', 'club-prive', 'tracts', 'bouche-a-oreille', 'tout-le-monde-debout', 'happy-hour', 'car-de-retraites', 'faux-marbre', 'tapis-presque-rouge', 'petits-fours', 'baleine-apprivoisee', 'sosie-de-star', 'employe-du-mois', 'patron-tactile', 'tricheur-repenti', 'sieste-rentable', 'trefle-a-quatre-feuilles'];
    expect(anciennes).toHaveLength(25);
    for (const id of anciennes) {
      const n = carteConvertie(id, c);
      expect(n, id).not.toBeNull();
      expect(c.cartes[n!], id).toBeDefined();
      expect(c.cartes[n!]!.serie).toBe(id);
    }
  });
  it('le paquet pas encore ouvert est converti, sans doublon ni carte déjà prise', () => {
    const r = deserialize(ancienne(['tracts'], ['tracts', 'petits-fours', 'car-de-retraites']), c);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.cartes).toEqual(['tracts:commun']);
    expect(r.state.offreCartes).toEqual(['petits-fours:commun', 'car-de-retraites:legendaire']);
    expect(r.state.cartesEnAttente).toBe(1);
  });
  it('une carte qui n’existe plus est oubliée sans planter ; un paquet vide en redonne un autre', () => {
    const r = deserialize(ancienne(['carte-disparue', 42, null, 'nappe-propre'], ['carte-disparue', 'autre-disparue']), c);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.cartes).toEqual(['nappe-propre:commun']);
    expect(r.state.offreCartes).toHaveLength(3);
    for (const id of r.state.offreCartes!) expect(c.cartes[id]).toBeDefined();
    // la partie continue
    advance(r.state, c, 60);
  });
  it('une sauvegarde déjà à jour reste telle quelle (aller-retour)', () => {
    const s = partie('las-vegas', ['nappe-propre:rare', 'plateau-xxl:epique']);
    const r = deserialize(serialize(s, 5), c);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.state.cartes).toEqual(['nappe-propre:rare', 'plateau-xxl:epique']);
  });
  it('des cartes avec toutes les raretés : la partie se charge et tourne', () => {
    const s = createGame(c, 4, 'las-vegas');
    const r = deserialize(serialize({ ...s, cartes: cartes.filter((k) => k.rarete === 'legendaire' || k.unique).map((k) => k.id) }, 1), c);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    advance(r.state, c, 30);
  });
});

describe('les nouvelles cartes : bars et serveurs', () => {
  it('Verre de bienvenue : un client qui se sert lui-même (lieux 1 à 3) gagne de la patience', () => {
    // deux parties identiques (même graine), l'une avec la carte : au moment où le premier client a son verre, l'écart est exact
    const avec = partie('cave', ['verre-de-bienvenue:epique'], 21);
    const sans = partie('cave', [], 21);
    for (const s of [avec, sans]) {
      s.money = 1e6;
      hire(s, c, 'croupier');
    }
    let id = -1;
    for (let i = 0; i < 20 * 600 && id < 0; i++) {
      step(avec, c);
      step(sans, c);
      id = avec.clients.find((q) => q.verre)?.id ?? -1;
    }
    expect(id).toBeGreaterThan(-1);
    const a = avec.clients.find((q) => q.id === id)!;
    const b = sans.clients.find((q) => q.id === id)!;
    expect(b.verre).toBeDefined();
    expect(a.patience - b.patience).toBeCloseTo(c.npcs[a.npcId]!.patience * 0.3);
  });
  it('Verre de bienvenue ajoute sa part à un client servi, et la fiche du serveur montre le total', () => {
    const s = partie('las-vegas');
    const def = c.staff['serveur']!;
    const base = def.service!;
    expect(serviceEffectif(s, c, def)).toEqual(base);
    s.cartes = ['verre-de-bienvenue:rare', 'service-en-or:epique', 'plateau-xxl:legendaire'];
    const sv = serviceEffectif(s, c, def)!;
    expect(sv.patience).toBeCloseTo(base.patience + 0.2 + 0.15);
    expect(sv.plateau).toBe(base.plateau + 5);
    expect(sv.grosGains).toBe(base.grosGains);
    // ce que montre la fiche est ce qu'applique la simulation
    const npc = c.npcs['jules']!;
    const e = s.equipment[0]!;
    const cl = spawnClient(s, c, [], npc.id)!;
    cl.seat = { uid: e.uid, index: 0 };
    cl.phase = 'joue';
    cl.patience = 50;
    delete cl.miseDans;
    servir(s, c, cl, sv, 'cocktail', 1, []);
    expect(cl.patience).toBeCloseTo(50 + npc.patience * sv.patience);
  });
  it('Serveurs à rollers : seuls les serveurs vont plus vite', () => {
    const s = partie('las-vegas');
    const avant = { serveur: staffSpeed(s, c, 'serveur'), travail: staffWorkSpeed(s, c, 'serveur'), caissier: staffSpeed(s, c, 'caissier') };
    s.cartes = ['serveurs-a-rollers:rare'];
    expect(staffSpeed(s, c, 'serveur')).toBeCloseTo(avant.serveur * 1.4);
    expect(staffWorkSpeed(s, c, 'serveur')).toBeCloseTo(avant.travail * 1.4);
    expect(staffSpeed(s, c, 'caissier')).toBeCloseTo(avant.caissier);
    expect(WALK).toBeGreaterThan(0);
  });
  it('Comptoir bien garni : les effets du bar (👥 ⭐) grandissent, ceux des autres décorations non', () => {
    const s = partie('las-vegas');
    const bar = c.equipment['bar-vegas']!;
    const autre = c.equipment['bonsai']!;
    s.cartes = ['comptoir-bien-garni:legendaire'];
    const m = modsOf(s, c);
    expect(m.bar).toBeCloseTo(3);
    const a = decoStats(bar, 1, 1);
    const b = decoStats(bar, 1, m.bar);
    expect(b.find((q) => q.stat === 'clients')!.valeur).not.toBe(a.find((q) => q.stat === 'clients')!.valeur);
    expect(decoStats(autre, 1, m.bar)).toEqual(decoStats(autre, 1, 1));
    // dans la salle : seuls les bars comptent triple
    const poser = (id: string) => {
      const spot = packedPlacement(c, roomOf(s, c), s.equipment, id)!;
      expect(buy(s, c, spot).ok).toBe(true);
    };
    poser('bar-vegas');
    const avec = decoTotals(c, s.equipment, 1, m.bar);
    const sans = decoTotals(c, s.equipment, 1, 1);
    expect(avec.attractivite).toBeCloseTo(sans.attractivite * 3);
    expect(avec.qualite).toBeCloseTo(sans.qualite * 3);
    expect(layoutOf(s, c)).toBeDefined();
  });
});

describe('les nouvelles cartes : scènes et spectacles', () => {
  function avecScene(lieu: 'ville-mafieuse' | 'las-vegas', prises: string[]): GameState {
    const s = arriverDirectement(createGame(c, 3), c, lieu);
    s.money = 1e15;
    const id = lieu === 'las-vegas' ? 'scene-vegas' : 'scene-rideau';
    expect(buy(s, c, packedPlacement(c, roomOf(s, c), s.equipment, id)!).ok).toBe(true);
    s.cartes = prises;
    return s;
  }
  it('cachet, repos, durée et bonus changent comme annoncé (et la fiche des spectacles les montre)', () => {
    const s = avecScene('las-vegas', []);
    const sp = spectaclesDispo(s, c).find((q) => q.id === 'rockstar')!;
    const prix0 = prixSpectacle(s, c, sp);
    expect(dureeSpectacle(s, c, sp)).toBe(sp.duree);
    expect(reposSpectacle(s, c, sp)).toBe(sp.repos);
    s.cartes = ['cachet-negocie:epique', 'rappel:rare', 'prolongations:legendaire', 'projecteurs-dores:epique'];
    expect(prixSpectacle(s, c, sp)).toBe(Math.round((prix0 / 1) * 0.7));
    expect(reposSpectacle(s, c, sp)).toBeCloseTo(sp.repos * 0.75);
    expect(dureeSpectacle(s, c, sp)).toBeCloseTo(sp.duree * 2);
    const m = modsOf(s, c);
    const b = bonusSpectacle(sp, false, m).effets;
    // rock star : 👥 ×2 (+100 %) devient +150 %, ⭐ +0,5 devient +0,75
    expect(b.find((e) => e.code === 'arrivees')).toEqual({ code: 'arrivees', mult: 2.5 });
    expect(b.find((e) => e.code === 'qualite')).toEqual({ code: 'qualite', plus: 0.75 });
  });
  it('en jeu : le spectacle dure plus longtemps, son bonus est renforcé, le repos est plus court', () => {
    const s = avecScene('las-vegas', ['prolongations:rare', 'rappel:rare', 'projecteurs-dores:rare']);
    for (let i = 0; i < 10; i++) spawnClient(s, c, [], '*');
    advance(s, c, 20);
    const sp = spectaclesDispo(s, c).find((q) => q.id === 'rockstar')!;
    const arrivees = modsOf(s, c).arrivees;
    expect(lancerSpectacle(s, c, sp.id).ok).toBe(true);
    for (let i = 0; i < 20 * 20 && s.scene?.etape === 'arrivee'; i++) step(s, c);
    expect(s.scene?.duree).toBeCloseTo(sp.duree * 1.3);
    expect(modsOf(s, c).arrivees).toBeCloseTo(arrivees * 2.3);
    advance(s, c, sp.duree * 1.3 + 1);
    expect(s.scene).toBeNull();
    expect(s.effets.some((e) => e.id.startsWith('scene#'))).toBe(false);
    expect(s.repos.spectacle).toBeGreaterThan(0);
    expect(s.repos.spectacle).toBeLessThanOrEqual(sp.repos * 0.75 + 1e-6);
  });
  it('Public bon enfant : un tour raté donne le bonus complet', () => {
    const s = avecScene('ville-mafieuse', []);
    const sp = spectaclesDispo(s, c).find((q) => q.id === 'magicien')!;
    const raye = bonusSpectacle(sp, true, modsOf(s, c)).effets;
    s.cartes = ['public-bon-enfant:epique'];
    const reussi = bonusSpectacle(sp, true, modsOf(s, c)).effets;
    expect(raye).toEqual(sp.rate!.effets);
    expect(reussi).toEqual(sp.effets);
    expect(sceneOf(s, c)).toBeDefined();
  });
});

describe('la page Clients', () => {
  it('liste tous les clients du jeu : un par dossier de src/content/npcs (ceux de l’atelier compris)', () => {
    const s = createGame(c, 1, 'cave');
    const liste = listerClients(s, c);
    const dossiers = readdirSync('src/content/npcs').filter((d) => existsSync(`src/content/npcs/${d}/npc.json`));
    expect(c.warnings.filter((w) => w.startsWith('Client'))).toEqual([]);
    // (les personnages « cinématique » ne sont pas des clients : ils n'ont pas de fiche dans la collection)
    const clients = dossiers.filter((d) => !c.npcs[d]?.cinematique);
    expect(liste.map((l) => l.npc.id).sort()).toEqual(clients.sort());
    expect(liste.length).toBeGreaterThan(35);
  });
  it('classés par lieu puis par rareté', () => {
    const liste = listerClients(createGame(c, 1, 'cave'), c);
    const ordreRarete = { commun: 0, rare: 1, legendaire: 2 } as const;
    for (let i = 1; i < liste.length; i++) {
      const a = liste[i - 1]!;
      const b = liste[i]!;
      expect(a.lieu < b.lieu || (a.lieu === b.lieu && ordreRarete[a.npc.rarete] <= ordreRarete[b.npc.rarete]), `${a.npc.id} avant ${b.npc.id}`).toBe(true);
    }
  });
  it('un client jamais vu est une silhouette, un client vu est montré, avec un compteur par lieu', () => {
    const s = createGame(c, 1, 'cave');
    const vus = Object.values(c.npcs).slice(0, 5).map((n) => n.id);
    for (const id of vus) s.seen[id] = 2;
    const liste = listerClients(s, c);
    expect(liste.filter((q) => q.vu).map((q) => q.npc.id).sort()).toEqual([...vus].sort());
    expect(liste.filter((q) => !q.vu)).toHaveLength(liste.length - 5);
    const compteurs = compteurParLieu(liste);
    expect(compteurs.reduce((a, q) => a + q.total, 0)).toBe(liste.length);
    expect(compteurs.reduce((a, q) => a + q.vus, 0)).toBe(5);
    for (const q of compteurs) expect(q.vus).toBeLessThanOrEqual(q.total);
    expect(compteurs.map((q) => q.lieu)).toEqual([...compteurs.map((q) => q.lieu)].sort((a, b) => a - b));
  });
  it('un client créé dans l’atelier apparaît tout de suite avec les autres, en silhouette', () => {
    const s = createGame(c, 1, 'cave');
    const neuf = { ...c.npcs['mamie-jackpot']!, id: 'client-de-l-atelier', nom: 'Client de l’atelier', lieux: [3], rarete: 'rare' as const };
    const avec: Content = { ...c, npcs: { ...c.npcs, [neuf.id]: neuf } };
    const liste = listerClients(s, avec);
    const q = liste.find((x) => x.npc.id === neuf.id)!;
    expect(q).toBeDefined();
    expect(q.vu).toBe(false);
    expect(q.lieu).toBe(3);
    expect(liste.length).toBe(Object.values(c.npcs).filter((n) => !n.cinematique).length + 1);
    s.seen[neuf.id] = 1;
    expect(listerClients(s, avec).find((x) => x.npc.id === neuf.id)!.vu).toBe(true);
  });
});

describe('cartes : types utilisés', () => {
  it('CarteDef a bien un lieuMin ≥ 1', () => {
    for (const k of cartes as CarteDef[]) expect(k.lieuMin).toBeGreaterThanOrEqual(1);
    expect(hire).toBeDefined();
  });
});
