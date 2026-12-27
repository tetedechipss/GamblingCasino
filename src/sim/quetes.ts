// Les quêtes : des défis longs qui rapportent quelques gemmes (quetes.json). Une quête finie reste « finie » pour toujours
// (même si on déménage ou si l'on repose les jeux ailleurs) ; la récompense se prend dans le magasin.
import { compteurParLieu, listerClients } from './clients.ts';
import { quality } from './game.ts';
import { gagnerGemmes } from './magasin.ts';
import { totauxVoyage } from './progression.ts';
import type { Content, GameState, QueteDef } from './types.ts';

export interface AvancementQuete {
  actuel: number;
  cible: number;
}

/** Où en est le joueur pour cette quête (actuel peut dépasser cible). */
export function avancement(s: GameState, c: Content, q: QueteDef): AvancementQuete {
  const k = q.condition;
  switch (k.type) {
    case 'stat':
      return { actuel: totauxVoyage(s)[k.stat] ?? 0, cible: k.valeur };
    case 'collection': {
      const l = compteurParLieu(listerClients(s, c)).find((x) => x.lieu === k.lieu);
      return l ? { actuel: l.vus, cible: l.total } : { actuel: 0, cible: 1 };
    }
    case 'collection-totale': {
      const liste = listerClients(s, c);
      return { actuel: liste.filter((x) => x.vu).length, cible: Math.max(1, liste.length) };
    }
    case 'equipements': {
      const n = s.equipment.filter((e) => {
        const d = c.equipment[e.defId];
        if (!d) return false;
        if (k.id && e.defId !== k.id) return false;
        if (k.genre && d.genre !== k.genre) return false;
        if (k.categorie && d.categorie !== k.categorie) return false;
        return true;
      }).length;
      return { actuel: n, cible: k.nombre };
    }
    case 'lieu':
      return { actuel: c.venues[s.venueId]?.numero ?? 1, cible: k.numero };
    case 'etoiles':
      return { actuel: quality(s, c).stars, cible: k.valeur };
    case 'revenu':
      return { actuel: s.stats.incomeRate, cible: k.valeur };
    case 'cartes':
      return { actuel: s.cartes.length, cible: k.nombre };
    case 'reputation':
      return { actuel: s.meta.reputationTotale, cible: k.valeur };
  }
}

export function queteFaite(s: GameState, c: Content, q: QueteDef): boolean {
  const a = avancement(s, c, q);
  return a.actuel >= a.cible;
}

/** Note les quêtes qui viennent d'être finies (appelé une fois par seconde). Renvoie celles-ci. */
export function majQuetes(s: GameState, c: Content): QueteDef[] {
  const finies: QueteDef[] = [];
  for (const q of c.quetes) {
    if (s.meta.quetes[q.id]) continue;
    if (queteFaite(s, c, q)) {
      s.meta.quetes[q.id] = 'finie';
      finies.push(q);
    }
  }
  return finies;
}

/** Quêtes finies dont la récompense attend. */
export function queteAPrendre(s: GameState, c: Content): QueteDef[] {
  return c.quetes.filter((q) => s.meta.quetes[q.id] === 'finie');
}

export function prendreQuete(s: GameState, c: Content, id: string): { ok: true; gemmes: number } | { ok: false; reason: string } {
  const q = c.quetes.find((x) => x.id === id);
  if (!q) return { ok: false, reason: 'Quête inconnue' };
  if (s.meta.quetes[id] !== 'finie') return { ok: false, reason: s.meta.quetes[id] === 'prise' ? 'Déjà prise' : 'Pas encore finie' };
  s.meta.quetes[id] = 'prise';
  gagnerGemmes(s, q.gemmes);
  return { ok: true, gemmes: q.gemmes };
}
