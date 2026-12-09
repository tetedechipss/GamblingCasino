// Effets d'agencement (décoration, objets côte à côte) et qualité de la clientèle (étoiles).
// Pur : ne dépend que du contenu et de la liste des objets posés.
import { footprintCells, SUB } from './grid.ts';
import type { Content, EquipmentDef, PlacedEquipment, StatId, VenueDef } from './types.ts';

/** Rectangle occupé par un objet, en petites cases (bornes incluses). */
export interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export function rectOf(def: EquipmentDef, e: Pick<PlacedEquipment, 'x' | 'y' | 'rot'>): Rect {
  const cells = footprintCells(def, e.x, e.y, e.rot);
  const xs = cells.map((q) => q[0]);
  const ys = cells.map((q) => q[1]);
  return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
}

/** Nombre de petites cases libres entre deux objets (0 = collés, même en diagonale). */
export function gapBetween(a: Rect, b: Rect): number {
  const dx = Math.max(0, b.x0 - a.x1 - 1, a.x0 - b.x1 - 1);
  const dy = Math.max(0, b.y0 - a.y1 - 1, a.y0 - b.y1 - 1);
  return Math.max(dx, dy);
}

/** Les deux objets se touchent par un côté. */
export function touching(a: Rect, b: Rect): boolean {
  const overlapX = a.x0 <= b.x1 && b.x0 <= a.x1;
  const overlapY = a.y0 <= b.y1 && b.y0 <= a.y1;
  return (overlapY && (a.x1 + 1 === b.x0 || b.x1 + 1 === a.x0)) || (overlapX && (a.y1 + 1 === b.y0 || b.y1 + 1 === a.y0));
}

export function isGame(def: EquipmentDef | undefined): def is EquipmentDef {
  return !!def && def.categorie !== 'deco';
}

/** Genre d'un objet : « poker-cave » est un « poker » (goûts des clients). */
export function genreOf(c: Content, defId: string): string {
  return c.equipment[defId]?.genre ?? defId;
}

export function pct(x: number): string {
  const v = Math.round(x * 100);
  return `${v >= 0 ? '+' : '−'}${Math.abs(v)} %`;
}

// ---------- Effets d'agencement ----------

export interface LayoutLabel {
  texte: string;
  bon: boolean;
}

export interface LayoutBonus {
  /** Multiplicateurs pour ce jeu. */
  revenu: number;
  patience: number;
  labels: LayoutLabel[];
}

/**
 * Effets d'agencement de chaque objet posé :
 * - objets du même type qui se touchent (« groupe » dans equipment.json) ;
 * - décoration qui agit sur les jeux autour d'elle (« aura »).
 * decoMult multiplie les effets positifs de la décoration (cartes, traits).
 */
export function layoutBonuses(c: Content, equipment: readonly PlacedEquipment[], decoMult = 1): Map<number, LayoutBonus> {
  const out = new Map<number, LayoutBonus>();
  const items = equipment
    .map((e) => ({ e, def: c.equipment[e.defId] }))
    .filter((q): q is { e: PlacedEquipment; def: EquipmentDef } => !!q.def)
    .map((q) => ({ ...q, rect: rectOf(q.def, q.e) }));
  for (const q of items) out.set(q.e.uid, { revenu: 1, patience: 1, labels: [] });

  // Groupes : objets identiques qui se touchent.
  const done = new Set<number>();
  for (const q of items) {
    const g = q.def.groupe;
    if (!g || done.has(q.e.uid)) continue;
    const group = [q];
    done.add(q.e.uid);
    for (let i = 0; i < group.length; i++)
      for (const o of items)
        if (!done.has(o.e.uid) && o.def.id === q.def.id && touching(group[i]!.rect, o.rect)) {
          done.add(o.e.uid);
          group.push(o);
        }
    if (group.length < g.min) continue;
    // l'étiquette n'est écrite qu'une fois par groupe (sur le premier objet), sinon elles se chevauchent toutes
    group.forEach((m, i) => {
      const b = out.get(m.e.uid)!;
      b.revenu *= 1 + g.revenu;
      if (i === 0) b.labels.push({ texte: `${group.length} côte à côte : ${c.statistiques.revenu.emoji} ${pct(g.revenu)}`, bon: true });
    });
  }

  // Décoration : agit sur les jeux proches (une seule fois par type de décoration).
  for (const q of items) {
    if (!isGame(q.def)) continue;
    const b = out.get(q.e.uid)!;
    const seen = new Set<string>();
    for (const d of items) {
      const aura = d.def.aura;
      if (!aura || d.def.categorie !== 'deco' || seen.has(d.def.id)) continue;
      if (gapBetween(q.rect, d.rect) > aura.rayon * SUB) continue;
      seen.add(d.def.id);
      const k = (v: number) => (v > 0 ? v * decoMult : v);
      const name = shortName(d.def);
      if (aura.patience) {
        b.patience *= Math.max(0.1, 1 + k(aura.patience));
        b.labels.push({ texte: `${name} : ${c.statistiques.patience.emoji} ${pct(k(aura.patience))}`, bon: aura.patience > 0 });
      }
      if (aura.revenu) {
        b.revenu *= Math.max(0.1, 1 + k(aura.revenu));
        b.labels.push({ texte: `${name} : ${c.statistiques.revenu.emoji} ${pct(k(aura.revenu))}`, bon: aura.revenu > 0 });
      }
      if (aura.machines && q.def.categorie === 'machine') {
        b.revenu *= Math.max(0.1, 1 + k(aura.machines));
        b.labels.push({ texte: `${name} : ${c.statistiques.machines.emoji} ${pct(k(aura.machines))}`, bon: aura.machines > 0 });
      }
    }
  }
  return out;
}

/** Premier mot significatif du nom (« Comptoir de bar » → « Bar »). */
export function shortName(def: EquipmentDef): string {
  return def.nomCourt ?? def.nom;
}

export interface StatEffect {
  stat: StatId;
  valeur: string;
  bon: boolean;
}

/** Ce que fait une décoration, statistique par statistique (boutique, aménagement). */
export function decoStats(def: EquipmentDef, decoMult = 1, barMult = 1): StatEffect[] {
  const out: StatEffect[] = [];
  // les cartes de bar renforcent aussi les effets des bars
  if (def.boisson) decoMult *= barMult;
  const add = (stat: StatId, v: number | undefined, valeur: (v: number) => string) => {
    if (!v) return;
    const k = v > 0 ? v * decoMult : v;
    out.push({ stat, valeur: valeur(k), bon: v > 0 });
  };
  add('qualite', def.qualite, (v) => `+${String(Math.round(v * 100) / 100).replace('.', ',')}`);
  add('clients', def.attractivite, pct);
  add('patience', def.patienceGlobale, pct);
  add('patience', def.aura?.patience, pct);
  add('revenu', def.aura?.revenu, pct);
  add('machines', def.aura?.machines, pct);
  return out;
}

/** À quelle distance agit une décoration (« » : pas d'effet de proximité). */
export function decoReach(def: EquipmentDef): string {
  const a = def.aura;
  if (!a) return '';
  const what = [a.patience && 'patience', a.revenu && 'revenus', a.machines && 'bonus aux machines'].filter(Boolean).join(' et ');
  return `${what} : ${a.rayon <= 0 ? 'jeux collés' : `jeux à ${a.rayon} case${a.rayon > 1 ? 's' : ''} ou moins`}`;
}

// ---------- Décoration et qualité ----------

export interface DecoTotals {
  qualite: number;
  attractivite: number;
  lumiere: number;
  /** Patience en plus pour tous les clients (table à boissons de la cave). */
  patience: number;
}

export function decoTotals(c: Content, equipment: readonly PlacedEquipment[], decoMult = 1, barMult = 1): DecoTotals {
  const t: DecoTotals = { qualite: 0, attractivite: 0, lumiere: 0, patience: 0 };
  for (const e of equipment) {
    const def = c.equipment[e.defId];
    if (!def) continue;
    const k = def.boisson ? decoMult * barMult : decoMult;
    t.qualite += (def.qualite ?? 0) * k;
    t.attractivite += (def.attractivite ?? 0) * k;
    t.patience += (def.patienceGlobale ?? 0) * k;
    t.lumiere += def.lumiere ?? 0;
  }
  return t;
}

export interface Quality {
  /** Étoiles (par demi-étoiles), entre 1 et max. */
  stars: number;
  max: number;
  /** Prestige moyen des jeux, points de décoration, bonus (cartes). */
  prestige: number;
  deco: number;
  bonus: number;
  /** Total avant la limite du lieu. */
  raw: number;
  /** Ce qui limite, en une phrase. */
  limite: string;
}

export function formatStars(n: number): string {
  return `${String(n).replace('.', ',')} étoile${n >= 2 ? 's' : ''}`;
}

/**
 * Qualité de la clientèle : prestige moyen des jeux + décoration + bonus,
 * arrondie à la demi-étoile, entre 1 et la limite du lieu (que certains bonus relèvent).
 */
export function computeQuality(
  c: Content,
  venue: VenueDef,
  equipment: readonly PlacedEquipment[],
  opts: { decoMult?: number; barMult?: number; bonus?: number; maxBonus?: number } = {},
): Quality {
  const games = equipment.map((e) => c.equipment[e.defId]).filter(isGame);
  const prestige = games.length ? games.reduce((a, d) => a + (d.prestige ?? 1), 0) / games.length : 1;
  const deco = decoTotals(c, equipment, opts.decoMult ?? 1, opts.barMult ?? 1).qualite;
  const bonus = opts.bonus ?? 0;
  const raw = prestige + deco + bonus;
  const max = venue.qualiteMax + (opts.maxBonus ?? 0);
  const stars = Math.min(max, Math.max(1, Math.floor(raw * 2 + 1e-9) / 2));
  const fmt = (x: number) => x.toFixed(1).replace('.', ',');
  let limite: string;
  if (raw >= max)
    limite = `Ton lieu est limité à ${formatStars(max)} : déménage pour viser plus haut.`;
  else
    limite = `Prestige moyen des jeux ${fmt(prestige)} + décoration ${fmt(deco)}${bonus ? ` + bonus ${fmt(bonus)}` : ''} = ${fmt(raw)}. Pour monter (jusqu'à ${formatStars(max)} ici) : de la décoration ou des jeux plus prestigieux.`;
  return { stars, max, prestige, deco, bonus, raw, limite };
}
