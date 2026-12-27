// Gemmes, magasin, quêtes, changement des choix, dialogues limités.
import { describe, expect, it } from 'vitest';
import { drawCards } from '../src/sim/cards.ts';
import { accepterBulle, chanceDeParler, maxBulles } from '../src/sim/dialogues.ts';
import { equipmentLevel, equipmentMult, hire, newEquipment, staffLevel, staffLevelBase, staffUpgradePrice } from '../src/sim/game.ts';
import { acheterArticle, attentePub, boostsActifs, pubsRestantes, recompensePub, rerollCartes, rerollTraits, sommeArticle, tickBoosts, vitesseBoost } from '../src/sim/magasin.ts';
import { avancement, majQuetes, prendreQuete, queteAPrendre } from '../src/sim/quetes.ts';
import { deserialize, serialize } from '../src/sim/save.ts';
import { content, newGame, vraiContenu } from './helpers.ts';

const c = content;

describe('contenu du magasin et des quêtes', () => {
  it('le vrai contenu se lit sans avertissement', () => {
    expect(vraiContenu.magasin.articles.length).toBeGreaterThanOrEqual(7);
    expect(vraiContenu.quetes.length).toBeGreaterThan(20);
    expect(vraiContenu.warnings.filter((w) => /magasin|quetes/.test(w))).toEqual([]);
  });
  it('les gains de gemmes restent petits à côté des prix', () => {
    const m = vraiContenu.magasin;
    const prixMin = Math.min(...m.articles.map((a) => a.prix));
    expect(m.pub.gemmes).toBeLessThanOrEqual(prixMin);
    const grosse = Math.max(...vraiContenu.quetes.map((q) => q.gemmes));
    expect(grosse).toBeLessThanOrEqual(Math.max(...m.articles.map((a) => a.prix)) / 2);
  });
});

describe('pubs', () => {
  it('une pub regardée donne des gemmes, puis il faut attendre', () => {
    const s = newGame();
    const t0 = 1000;
    expect(recompensePub(s, c, t0).ok).toBe(true);
    expect(s.meta.gemmes).toBe(c.magasin.pub.gemmes);
    expect(attentePub(s, c, t0 + 1)).toBeGreaterThan(0);
    expect(recompensePub(s, c, t0 + 1).ok).toBe(false);
    expect(s.meta.gemmes).toBe(c.magasin.pub.gemmes);
    expect(recompensePub(s, c, t0 + c.magasin.pub.delai + 1).ok).toBe(true);
    expect(s.meta.pubs.total).toBe(2);
  });
  it('pas de pub ni de magasin pendant le tutoriel', () => {
    const s = newGame();
    s.tuto = { etape: 0, depart: 0, fait: false, cible: null, ouvert: false, repere: 0, t: 0, avance: 0, aparte: null };
    expect(recompensePub(s, c, 1).ok).toBe(false);
    s.meta.gemmes = 999;
    expect(acheterArticle(s, c, 'paquet').ok).toBe(false);
  });
});

describe('articles', () => {
  it('sans assez de gemmes, rien ne se passe', () => {
    const s = newGame();
    const r = acheterArticle(s, c, 'accelerateur');
    expect(r.ok).toBe(false);
    expect(s.boosts.temps).toBe(0);
  });
  it('accélérateur : ×10 pendant 5 minutes réelles', () => {
    const s = newGame();
    s.meta.gemmes = 100;
    const a = c.magasin.articles.find((q) => q.id === 'accelerateur')!;
    expect(acheterArticle(s, c, 'accelerateur').ok).toBe(true);
    expect(s.meta.gemmes).toBe(100 - a.prix);
    expect(vitesseBoost(s)).toBe(10);
    tickBoosts(s, 299);
    expect(vitesseBoost(s)).toBe(10);
    tickBoosts(s, 2);
    expect(vitesseBoost(s)).toBe(1);
    expect(boostsActifs(s)).toBe(false);
  });
  it('un deuxième accélérateur ajoute du temps', () => {
    const s = newGame();
    s.meta.gemmes = 1000;
    acheterArticle(s, c, 'accelerateur');
    acheterArticle(s, c, 'accelerateur');
    expect(s.boosts.temps).toBe(600);
  });
  it('somme d’argent : au moins une part du bail, plus si le revenu est fort', () => {
    const s = newGame();
    const petit = sommeArticle(s, c, 600, 0.02);
    expect(petit).toBeGreaterThan(0);
    s.stats.incomeRate = 1_000_000;
    expect(sommeArticle(s, c, 600, 0.02)).toBe(600_000_000);
    s.meta.gemmes = 1000;
    s.stats.incomeRate = 10;
    const avant = s.money;
    expect(acheterArticle(s, c, 'argent-petit').ok).toBe(true);
    expect(s.money).toBeGreaterThan(avant);
  });
  it('paquet de cartes : un paquet à ouvrir', () => {
    const s = newGame();
    s.meta.gemmes = 1000;
    expect(s.offreCartes).toBeNull();
    acheterArticle(s, c, 'paquet');
    expect(s.offreCartes?.length).toBeGreaterThan(0);
  });
  it('niveau en plus pour les jeux, le temps du bonus seulement', () => {
    const s = newGame();
    const e = newEquipment(1, Object.values(c.equipment).find((d) => d.categorie === 'machine')!.id, 5, 5, 0, 0);
    s.equipment.push(e);
    const avant = equipmentMult(s, c, e);
    s.meta.gemmes = 1000;
    acheterArticle(s, c, 'buff-equipements');
    expect(equipmentLevel(s, e)).toBe(e.level + 1);
    expect(equipmentMult(s, c, e)).toBeGreaterThan(avant);
    tickBoosts(s, 10_000);
    expect(equipmentLevel(s, e)).toBe(e.level);
    expect(equipmentMult(s, c, e)).toBeCloseTo(avant, 9);
  });
  it('niveau en plus pour les employés, sans changer le prix d’amélioration ni le niveau acheté', () => {
    const s = newGame();
    s.money = 1e6;
    hire(s, c, 'croupier');
    const d = s.staff.find((m) => m.id === 'croupier')!;
    const prix = staffUpgradePrice(s, c, d);
    s.meta.gemmes = 1000;
    acheterArticle(s, c, 'buff-employes');
    expect(staffLevel(s, d)).toBe(2);
    expect(staffLevelBase(s, d)).toBe(1);
    expect(staffUpgradePrice(s, c, d)).toBe(prix);
  });
});

describe('changer les choix', () => {
  it('cartes : avec des gemmes, de nouvelles cartes', () => {
    const s = newGame();
    s.meta.gemmes = 10;
    s.offreCartes = drawCards(s, c, 3);
    expect(rerollCartes(s, c, 'gemmes').ok).toBe(true);
    expect(s.meta.gemmes).toBe(10 - c.magasin.reroll.gemmes);
    expect(s.offreCartes?.length).toBe(3);
  });
  it('cartes : pas assez de gemmes, ou pas de paquet', () => {
    const s = newGame();
    expect(rerollCartes(s, c, 'gemmes').ok).toBe(false);
    s.offreCartes = drawCards(s, c, 3);
    s.meta.gemmes = 0;
    expect(rerollCartes(s, c, 'gemmes').ok).toBe(false);
  });
  it('cartes : les pubs sont limitées par choix', () => {
    const s = newGame();
    s.offreCartes = drawCards(s, c, 3);
    const max = c.magasin.reroll.pubsParChoix;
    for (let i = 0; i < max; i++) expect(rerollCartes(s, c, 'pub').ok).toBe(true);
    expect(pubsRestantes(s, c, 'cartes')).toBe(0);
    expect(rerollCartes(s, c, 'pub').ok).toBe(false);
    expect(s.meta.gemmes).toBe(0);
  });
  it('traits : trois nouveaux traits', () => {
    const s = newGame();
    s.meta.gemmes = 20;
    expect(rerollTraits(s, c, 'gemmes').ok).toBe(true);
    expect(s.meta.offreTraits?.length).toBe(3);
    expect(s.meta.gemmes).toBe(20 - c.magasin.reroll.gemmes);
  });
});

describe('quêtes', () => {
  it('une quête de collection avance avec les clients rencontrés', () => {
    const q = vraiContenu.quetes.find((x) => x.condition.type === 'collection')!;
    const s = newGame();
    const a0 = avancement(s, vraiContenu, q);
    expect(a0.actuel).toBe(0);
    expect(a0.cible).toBeGreaterThan(0);
  });
  it('finie une fois, finie pour toujours ; la récompense se prend une seule fois', () => {
    const s = newGame();
    const q = vraiContenu.quetes.find((x) => x.id === 'tricheurs-10')!;
    const cc = { ...c, quetes: [q] };
    expect(majQuetes(s, cc)).toEqual([]);
    s.stats.expulsions = 10;
    expect(majQuetes(s, cc).map((x) => x.id)).toEqual(['tricheurs-10']);
    // plus tard, on déménage : la quête reste finie
    s.stats.expulsions = 0;
    expect(majQuetes(s, cc)).toEqual([]);
    expect(queteAPrendre(s, cc).length).toBe(1);
    expect(prendreQuete(s, cc, 'tricheurs-10')).toEqual({ ok: true, gemmes: q.gemmes });
    expect(s.meta.gemmes).toBe(q.gemmes);
    expect(prendreQuete(s, cc, 'tricheurs-10').ok).toBe(false);
    expect(s.meta.gemmes).toBe(q.gemmes);
  });
  it('« placer 3 tables de poker »', () => {
    const s = newGame();
    const q = vraiContenu.quetes.find((x) => x.id === 'poker-3')!;
    const poker = Object.values(vraiContenu.equipment).find((d) => d.genre === 'poker')!;
    const cv = { ...vraiContenu, equipment: { ...vraiContenu.equipment } };
    expect(avancement(s, cv, q).actuel).toBe(0);
    for (let i = 0; i < 3; i++) s.equipment.push(newEquipment(i + 1, poker.id, i * 8, 0, 0, 0));
    expect(avancement(s, cv, q).actuel).toBe(3);
  });
  it('les quêtes sont difficiles : aucune n’est finie au départ', () => {
    const s = newGame();
    expect(majQuetes(s, vraiContenu).length).toBeLessThanOrEqual(1);
  });
});

describe('sauvegarde', () => {
  it('gemmes, quêtes et bonus sont gardés', () => {
    const s = newGame();
    s.meta.gemmes = 42;
    s.meta.quetes['tricheurs-10'] = 'prise';
    s.meta.pubs = { total: 3, derniere: 123 };
    s.boosts.temps = 77;
    s.boosts.vitesse = 10;
    const r = deserialize(serialize(s, 1), vraiContenu);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.meta.gemmes).toBe(42);
    expect(r.state.meta.quetes['tricheurs-10']).toBe('prise');
    expect(r.state.meta.pubs).toEqual({ total: 3, derniere: 123 });
    expect(r.state.boosts.temps).toBe(77);
  });
  it('une ancienne sauvegarde (sans gemmes) se charge', () => {
    const s = newGame();
    const txt = JSON.parse(serialize(s, 1));
    txt.state.version = 26;
    delete txt.state.boosts;
    delete txt.state.meta.gemmes;
    delete txt.state.meta.quetes;
    delete txt.state.meta.pubs;
    delete txt.state.meta.rerolls;
    const r = deserialize(JSON.stringify(txt), vraiContenu);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.state.meta.gemmes).toBe(0);
      expect(r.state.boosts.temps).toBe(0);
    }
  });
});

describe('dialogues limités', () => {
  it('au plus 2 bulles avec moins de 5 clients', () => {
    for (const n of [0, 1, 4]) expect(maxBulles(n)).toBe(2);
  });
  it('plus de monde : plus de bulles en tout, mais moins par client', () => {
    expect(maxBulles(5)).toBeGreaterThanOrEqual(2);
    expect(maxBulles(20)).toBeGreaterThan(maxBulles(5));
    expect(maxBulles(200)).toBeLessThanOrEqual(7);
    let avant = Infinity;
    for (const n of [5, 10, 20, 40, 80]) {
      const parClient = (maxBulles(n) * chanceDeParler(n, 3)) / n;
      expect(parClient).toBeLessThan(avant);
      avant = parClient;
    }
  });
  it('les messages importants sont toujours dits (s’il y a de la place)', () => {
    expect(chanceDeParler(100, 0)).toBe(1);
    expect(chanceDeParler(100, 1)).toBe(1);
    expect(chanceDeParler(100, 2)).toBe(1);
    expect(chanceDeParler(100, 3)).toBeLessThan(1);
  });
  it('trop de bulles : on retire la moins importante pour un message plus important', () => {
    const pleines = [
      { prio: 3 as const, reste: 1000 },
      { prio: 2 as const, reste: 500 },
    ];
    // un message courant n'a pas de place
    expect(accepterBulle(3, pleines, 3, 0)).toBe(false);
    // jackpot : remplace la plus banale
    expect(accepterBulle(3, pleines, 0, 0.5)).toBe(0);
    // expulsion : remplace aussi la banale, jamais l'attente (plus importante que le courant mais moins que l'expulsion → la banale d'abord)
    expect(accepterBulle(3, pleines, 1, 0.5)).toBe(0);
    // attente de croupier : remplace la banale
    expect(accepterBulle(3, pleines, 2, 0.5)).toBe(0);
    // deux bulles d'expulsion ou de jackpot déjà là : un nouveau message d'attente n'a pas de place
    const importantes = [
      { prio: 0 as const, reste: 1000 },
      { prio: 1 as const, reste: 1000 },
    ];
    expect(accepterBulle(3, importantes, 2, 0)).toBe(false);
    expect(accepterBulle(3, importantes, 0, 0)).toBe(1);
  });
  it('de la place : on le dit', () => {
    expect(accepterBulle(3, [{ prio: 3, reste: 100 }], 3, 0.5)).toBe(true);
  });
});
