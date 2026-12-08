// Le gérant : achète tout seul, selon les priorités choisies par le joueur (menu Employés).
// Toutes les quelques secondes, il passe les priorités dans l'ordre : il achète la première chose utile qu'il peut payer.
// Si la priorité du haut est presque abordable, il attend un peu au lieu de dépenser ailleurs.
// Option « réserve » : une fois la salle assez remplie pour déménager, il ne touche plus à l'argent du bail.
import { formatMoney } from './format.ts';
import {
  buy,
  buyZone,
  fill,
  hire,
  hirePrice,
  priceOf,
  quality,
  roomOf,
  staffAvailable,
  staffCount,
  staffLevel,
  staffMax,
  staffUpgradePrice,
  staffWorkSpeed,
  tables,
  typeLevel,
  typeUpgradePrice,
  upgradeStaff,
  upgradeType,
  venueOf,
  zoneAvailable,
  zoneOwned,
} from './game.ts';
import { packedPlacement } from './packing.ts';
import { nextVenue } from './progression.ts';
import type { Content, GameState, SimEvent, StaffMember } from './types.ts';

/** Secondes entre deux décisions, au niveau 1. */
export const GERANT_PERIODE = 6;
/** Il attend la priorité du haut si elle sera payable dans moins de tant de secondes de revenu. */
export const GERANT_ATTENTE = 45;

/** Noms affichés des priorités (menu Employés). */
export const NOMS_PRIORITES: Record<string, { nom: string; icone: string; aide: string }> = {
  embaucher: { nom: 'Embaucher', icone: '🧑‍💼', aide: 'Croupiers pour les tables sans croupier, puis caissier, bricoleur, serveurs, videur.' },
  ameliorer: { nom: 'Améliorer', icone: '📈', aide: "L'amélioration la moins chère : un employé déjà là, ou un type de jeu (Boutique)." },
  jeux: { nom: 'Acheter des jeux', icone: '🎰', aide: 'Le jeu le plus rentable, bien rangé contre les murs.' },
  emplacements: { nom: 'Agrandir la salle', icone: '🧱', aide: 'La salle voisine la moins chère.' },
  deco: { nom: 'Décorer', icone: '🪴', aide: 'De la décoration, tant que les étoiles peuvent monter.' },
};

interface Achat {
  prix: number;
  texte: string;
  faire(): boolean;
}

function achatEmbauche(s: GameState, c: Content): Achat | null {
  const tbl = tables(s, c).length;
  const machines = s.equipment.filter((e) => c.equipment[e.defId]?.panneApres).length;
  const seats = s.equipment.reduce((a, e) => a + (c.equipment[e.defId]?.places.length ?? 0), 0);
  // ce qu'il faudrait, dans l'ordre d'importance
  const besoins: [string, number][] = [
    ['croupier', tbl],
    ['caissier', 1],
    ['bricoleur', Math.min(2, Math.ceil(machines / 12))],
    ['serveur', Math.min(3, Math.ceil(seats / 16))],
    ['videur', 1],
  ];
  for (const [id, voulu] of besoins) {
    const def = c.staff[id];
    if (!def || !staffAvailable(s, c, def)) continue;
    if (staffCount(s, id) >= Math.min(voulu, staffMax(s, c, def))) continue;
    return { prix: hirePrice(s, c, id), texte: `embauche un ${def.nom.toLowerCase()}`, faire: () => hire(s, c, id).ok };
  }
  return null;
}

function achatAmelioration(s: GameState, c: Content): Achat | null {
  let best: Achat | null = null;
  for (const id of new Set(s.staff.map((m) => m.id))) {
    const prix = staffUpgradePrice(s, c, id);
    if (!Number.isFinite(prix) || (best && prix >= best.prix)) continue;
    const nom = c.staff[id]?.nom.toLowerCase() ?? id;
    best = { prix, texte: `forme le ${nom} (niveau ${staffLevel(s, id) + 1})`, faire: () => upgradeStaff(s, c, id).ok };
  }
  for (const id of new Set(s.equipment.map((e) => e.defId))) {
    const prix = typeUpgradePrice(s, c, id);
    if (!Number.isFinite(prix) || (best && prix >= best.prix)) continue;
    const d = c.equipment[id]!;
    best = { prix, texte: `améliore : ${d.nomCourt ?? d.nom} (niveau ${typeLevel(s, id) + 1})`, faire: () => upgradeType(s, c, id).ok };
  }
  return best;
}

/** Objets qui ne rentrent plus, tant que la salle ne change pas (évite de chercher une place pour rien). */
const sansPlace = new WeakMap<GameState, { sig: string; ids: Set<string> }>();

function salleSig(s: GameState): string {
  let h = 0;
  for (const e of s.equipment) h = (h * 31 + e.uid * 7 + e.x * 131 + e.y * 17 + e.rot) | 0;
  return `${s.venueId}|${s.zones.length}|${s.equipment.length}|${h}`;
}

function placePour(s: GameState, c: Content, defId: string) {
  const sig = salleSig(s);
  let m = sansPlace.get(s);
  if (!m || m.sig !== sig) sansPlace.set(s, (m = { sig, ids: new Set() }));
  if (m.ids.has(defId)) return null;
  const spot = packedPlacement(c, roomOf(s, c), s.equipment, defId);
  if (!spot) m.ids.add(defId);
  return spot;
}

/** Équipement à poser (jeu ou décoration) : le plus intéressant qui a une place libre. */
function achatEquipement(s: GameState, c: Content, deco: boolean): Achat | null {
  const v = venueOf(s, c);
  if (deco) {
    const q = quality(s, c);
    if (q.stars >= q.max) return null;
  }
  const croupiers = staffCount(s, 'croupier');
  const tbl = tables(s, c).length;
  const options = Object.values(c.equipment)
    .filter((d) => d.lieux.includes(v.id) && (d.categorie === 'deco') === deco)
    // pas de nouvelle table tant qu'une table attend son croupier
    .filter((d) => !d.croupier || croupiers >= tbl)
    .map((d) => {
      const prix = priceOf(s, c, d.id);
      const valeur = deco ? (d.qualite ?? 0) + (d.attractivite ?? 0) : d.revenuParPlace * d.places.length * (1 + (d.prestige ?? 1) * 0.05);
      return { d, prix, valeur: valeur / prix };
    })
    .filter((o) => o.valeur > 0)
    .sort((a, b) => b.valeur - a.valeur);
  for (const o of options.slice(0, 3)) {
    const spot = placePour(s, c, o.d.id);
    if (!spot) continue;
    return { prix: o.prix, texte: `achète : ${o.d.nomCourt ?? o.d.nom}`, faire: () => buy(s, c, spot).ok };
  }
  return null;
}

function achatEmplacement(s: GameState, c: Content): Achat | null {
  const z = venueOf(s, c)
    .zones.filter((z) => !zoneOwned(s, z) && zoneAvailable(s, c, z))
    .sort((a, b) => a.prix - b.prix)[0];
  if (!z) return null;
  return { prix: Math.round(z.prix), texte: `ouvre « ${z.nom} »`, faire: () => buyZone(s, c, z.id).ok };
}

function achatPour(s: GameState, c: Content, priorite: string): Achat | null {
  switch (priorite) {
    case 'embaucher':
      return achatEmbauche(s, c);
    case 'ameliorer':
      return achatAmelioration(s, c);
    case 'jeux':
      return achatEquipement(s, c, false);
    case 'emplacements':
      return achatEmplacement(s, c);
    case 'deco':
      return achatEquipement(s, c, true);
  }
  return null;
}

/** Argent que le gérant a le droit de dépenser (réserve du déménagement mise de côté). */
export function budgetGerant(s: GameState, c: Content): number {
  const next = nextVenue(s, c);
  if (s.meta.gerant.reserve && next && fill(s, c) >= venueOf(s, c).remplissageDemenagement) return Math.max(0, s.money - next.bail);
  return s.money;
}

/** Une décision du gérant : achète au plus une chose. Renvoie ce qu'il a fait (ou null). */
export function decisionGerant(s: GameState, c: Content, ev: SimEvent[] = []): string | null {
  const budget = budgetGerant(s, c);
  const g = s.meta.gerant;
  for (const p of g.priorites) {
    if (!g.actives[p]) continue;
    const a = achatPour(s, c, p);
    if (!a) continue;
    if (a.prix <= budget) {
      if (!a.faire()) continue;
      s.stats.achatsGerant++;
      const texte = `Le gérant ${a.texte} (${formatMoney(a.prix)})`;
      s.gerant.journal = [...s.gerant.journal, texte].slice(-8);
      ev.push({ type: 'gerant', texte });
      return texte;
    }
    // presque de quoi payer la priorité du haut : il patiente au lieu de dépenser ailleurs
    if (a.prix <= budget + s.stats.incomeRate * GERANT_ATTENTE) return null;
  }
  return null;
}

export function updateGerant(s: GameState, c: Content, m: StaffMember, dt: number, ev: SimEvent[]): void {
  // un seul gérant décide (le premier de la liste)
  if (s.staff.find((q) => q.id === m.id) !== m) return;
  s.gerant.timer -= dt;
  if (s.gerant.timer > 0) return;
  s.gerant.timer = GERANT_PERIODE / staffWorkSpeed(s, c, m.id);
  decisionGerant(s, c, ev);
}
