// Le magasin à gemmes : les gemmes se gagnent avec les quêtes (quetes.ts) et les pubs, jamais avec de l'argent réel.
// On les dépense en bonus (accélérateur de temps, argent, paquet de cartes, niveaux en plus) ou pour changer
// les choix d'un paquet de cartes ou de traits de patron. Les bonus comptent en secondes RÉELLES de jeu :
// rien ne s'use pendant l'absence du joueur.
import { choiceCount, drawCards, drawWeighted, givePack } from './cards.ts';
import { venueOf } from './game.ts';
import { nextVenue, traitOffer } from './progression.ts';
import type { ArticleMagasin, Content, GameState, SimEvent } from './types.ts';

export type Resultat = { ok: true; message?: string } | { ok: false; reason: string };

export function gemmesDe(s: GameState): number {
  return s.meta.gemmes;
}

export function gagnerGemmes(s: GameState, n: number): void {
  s.meta.gemmes = Math.max(0, s.meta.gemmes + Math.max(0, Math.floor(n)));
}

/** Les quêtes et le magasin ne sont pas là pendant le tutoriel de la cave. */
export function magasinOuvert(s: GameState): boolean {
  return !s.tuto;
}

// ---------- Pubs ----------

/** 299 → « 4min59s » */
export function dureeCourte(s: number): string {
  return s >= 60 ? `${Math.floor(s / 60)}min${String(s % 60).padStart(2, '0')}s` : `${s}s`;
}

/** Secondes à attendre avant de pouvoir regarder une autre pub (0 : tout de suite). `maintenant` : secondes réelles (Date.now() / 1000). */
export function attentePub(s: GameState, c: Content, maintenant: number): number {
  return Math.max(0, Math.ceil(s.meta.pubs.derniere + c.magasin.pub.delai - maintenant));
}

/** Une pub a été regardée jusqu'au bout : les gemmes arrivent. */
export function recompensePub(s: GameState, c: Content, maintenant: number): Resultat {
  if (!magasinOuvert(s)) return { ok: false, reason: 'Pas pendant le tutoriel' };
  const attente = attentePub(s, c, maintenant);
  if (attente > 0) return { ok: false, reason: `Encore ${dureeCourte(attente)} avant la prochaine pub` };
  s.meta.pubs = { total: s.meta.pubs.total + 1, derniere: maintenant };
  gagnerGemmes(s, c.magasin.pub.gemmes);
  return { ok: true, message: `+${c.magasin.pub.gemmes} 💎` };
}

// ---------- Articles ----------

export function article(c: Content, id: string): ArticleMagasin | undefined {
  return c.magasin.articles.find((a) => a.id === id);
}

/** Argent donné par un article « argent » : le revenu de la durée, au moins une part du bail du lieu suivant. */
export function sommeArticle(s: GameState, c: Content, secondes: number, minimumBail: number): number {
  const v = venueOf(s, c);
  const bail = nextVenue(s, c)?.bail ?? v.bail;
  const repere = Math.max(bail, v.argentDepart);
  return Math.max(1, Math.round(Math.max(s.stats.incomeRate * secondes, repere * minimumBail)));
}

/** Dépense les gemmes d'un article et applique son effet. */
export function acheterArticle(s: GameState, c: Content, id: string, ev: SimEvent[] = []): Resultat {
  if (!magasinOuvert(s)) return { ok: false, reason: 'Pas pendant le tutoriel' };
  const a = article(c, id);
  if (!a) return { ok: false, reason: 'Article inconnu' };
  if (s.meta.gemmes < a.prix) return { ok: false, reason: 'Pas assez de gemmes' };
  const e = a.effet;
  let message = a.nom;
  if (e.type === 'accelerateur') {
    // un deuxième accélérateur ajoute du temps à celui en cours
    s.boosts.temps += e.secondes;
    s.boosts.vitesse = Math.max(s.boosts.vitesse, e.vitesse);
  } else if (e.type === 'argent') {
    const somme = sommeArticle(s, c, e.secondes, e.minimumBail);
    s.money += somme;
    s.stats.totalEarned += somme;
    ev.push({ type: 'bonus', amount: somme, texte: a.nom });
    message = `${a.nom} : +${somme} $`;
  } else if (e.type === 'paquet') {
    givePack(s, c, ev);
  } else if (e.type === 'buff-employes') {
    s.boosts.employes += e.secondes;
  } else if (e.type === 'buff-equipements') {
    s.boosts.equipements += e.secondes;
  }
  s.meta.gemmes -= a.prix;
  return { ok: true, message };
}

// ---------- Bonus en cours ----------

/** Fait passer le temps RÉEL (secondes) sur les bonus du magasin. */
export function tickBoosts(s: GameState, dtReel: number): void {
  const b = s.boosts;
  if (b.temps > 0) {
    b.temps = Math.max(0, b.temps - dtReel);
    if (b.temps === 0) b.vitesse = 1;
  }
  if (b.employes > 0) b.employes = Math.max(0, b.employes - dtReel);
  if (b.equipements > 0) b.equipements = Math.max(0, b.equipements - dtReel);
}

/** Vitesse imposée par l'accélérateur de temps (1 : pas d'accélérateur). */
export function vitesseBoost(s: GameState): number {
  return s.boosts.temps > 0 ? Math.max(1, s.boosts.vitesse) : 1;
}

export function boostsActifs(s: GameState): boolean {
  const b = s.boosts;
  return b.temps > 0 || b.employes > 0 || b.equipements > 0;
}

// ---------- Changer les choix (cartes, traits) ----------

export type MoyenReroll = 'gemmes' | 'pub';

/** Reste-t-il des pubs pour changer ce choix ? */
export function pubsRestantes(s: GameState, c: Content, quoi: 'cartes' | 'traits'): number {
  const faites = quoi === 'cartes' ? s.meta.rerolls.pubsCartes : s.meta.rerolls.pubsTraits;
  return Math.max(0, c.magasin.reroll.pubsParChoix - faites);
}

function payer(s: GameState, c: Content, moyen: MoyenReroll, quoi: 'cartes' | 'traits'): Resultat {
  if (moyen === 'gemmes') {
    if (s.meta.gemmes < c.magasin.reroll.gemmes) return { ok: false, reason: 'Pas assez de gemmes' };
    return { ok: true };
  }
  if (pubsRestantes(s, c, quoi) <= 0) return { ok: false, reason: 'Plus de pub pour ce choix : utilise des gemmes' };
  return { ok: true };
}

function encaisser(s: GameState, c: Content, moyen: MoyenReroll, quoi: 'cartes' | 'traits'): void {
  if (moyen === 'gemmes') s.meta.gemmes -= c.magasin.reroll.gemmes;
  else if (quoi === 'cartes') s.meta.rerolls.pubsCartes++;
  else s.meta.rerolls.pubsTraits++;
}

/** Change les cartes proposées dans le paquet ouvert (même nombre de cartes, tirées de nouveau). */
export function rerollCartes(s: GameState, c: Content, moyen: MoyenReroll): Resultat {
  if (!s.offreCartes) return { ok: false, reason: 'Pas de paquet ouvert' };
  const p = payer(s, c, moyen, 'cartes');
  if (!p.ok) return p;
  const nouvelles = drawCards(s, c, choiceCount(s, c));
  if (!nouvelles.length) return { ok: false, reason: 'Plus d’autres cartes possibles' };
  s.offreCartes = nouvelles;
  encaisser(s, c, moyen, 'cartes');
  return { ok: true };
}

/** Change les 3 traits de patron proposés pour le prochain déménagement. */
export function rerollTraits(s: GameState, c: Content, moyen: MoyenReroll): Resultat {
  const actuels = traitOffer(s, c);
  if (!actuels.length) return { ok: false, reason: 'Pas de trait à choisir' };
  const p = payer(s, c, moyen, 'traits');
  if (!p.ok) return p;
  const pool = Object.values(c.traits).filter((t) => !s.meta.traits.includes(t.id));
  const nouveaux = drawWeighted(s, c, pool, 3).map((t) => t.id);
  if (!nouveaux.length) return { ok: false, reason: 'Plus d’autres traits possibles' };
  s.meta.offreTraits = nouveaux;
  encaisser(s, c, moyen, 'traits');
  return { ok: true };
}
