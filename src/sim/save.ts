// Sauvegarde versionnée : une mise à jour du jeu ne doit jamais casser une partie.
// Pur (pas de localStorage ici) : la couche app/ s'occupe du stockage.
import { center, createGame, doorCell, newMeta, PRIORITES_GERANT, STATE_VERSION } from './game.ts';
import { buildLayout, cellAt, entranceCell, findPlacement, isPatronFree, SUB } from './grid.ts';
import type { Content, GameState, PlacedEquipment } from './types.ts';

export const SAVE_FORMAT = 1;
const CODE_PREFIX = 'CAVE1:';

interface SaveFile {
  format: number;
  savedAt: number;
  state: GameState;
}

type Raw = Record<string, unknown>;

/** Migrations : clé = version de départ, renvoie l'état dans la version suivante. */
const MIGRATIONS: Record<number, (s: Raw) => Raw> = {
  // v1 -> v2 : la cave change de forme (caves voisines, tabourets, croupiers).
  // On rembourse tous les équipements achetés et on garde argent, caissier, collection et statistiques.
  1: (s) => {
    const eq = Array.isArray(s['equipment']) ? (s['equipment'] as { prixPaye?: number; pile?: number }[]) : [];
    const refund = eq.reduce((a, e) => a + (Number(e.prixPaye) || 0) + (Number(e.pile) || 0), 0);
    const staff = Array.isArray(s['staff']) ? (s['staff'] as { id: string; level?: number }[]) : [];
    const levels: Record<string, number> = {};
    for (const m of staff) levels[m.id] = Math.max(levels[m.id] ?? 1, Number(m.level) || 1);
    return {
      ...s,
      version: 2,
      money: (Number(s['money']) || 0) + refund,
      equipment: undefined,
      clients: [],
      staff: staff.map((m, i) => ({ uid: 100000 + i, id: m.id, x: NaN, y: NaN, path: [], targetUid: null, timer: 0, facing: 1 })),
      staffLevels: levels,
      zones: undefined,
      player: undefined,
      objectiveIndex: 0,
      _notice:
        refund > 0
          ? `Mise à jour : la cave a été réaménagée (tabourets, croupiers, caves voisines). Tes équipements t'ont été remboursés : +${Math.floor(refund)} $.`
          : 'Mise à jour : la cave a été réaménagée (tabourets, croupiers, caves voisines).',
    };
  },
  // v2 -> v3 : grille en petites cases (2 × 2 par case), tables sans rangée de tabourets.
  // Les objets sont reposés au plus près de leur ancienne place (voir replaceAfterMigration).
  2: (s) => ({
    ...s,
    version: 3,
    clients: [],
    staff: (Array.isArray(s['staff']) ? (s['staff'] as Raw[]) : []).map((m) => ({ ...m, x: NaN, y: NaN, path: [], targetUid: null, timer: 0, sit: 0 })),
    // (une sauvegarde v1 n'a plus d'équipements à ce stade : la cave repart de celle de départ)
    _replace: Array.isArray(s['equipment']),
  }),
  // v3 -> v4 : pannes, soif, tricheurs, nouveaux employés. Les nouveaux champs sont remplis par sanitize().
  3: (s) => ({ ...s, version: 4 }),
  // v4 -> v5 : cartes bonus (les paliers déjà franchis seront proposés au chargement), tables pleines.
  4: (s) => ({ ...s, version: 5 }),
  // v5 -> v6 : Réputation, arbre, traits de patron, déménagements (« meta », rempli par sanitize()).
  5: (s) => ({ ...s, version: 6 }),
  // v6 -> v7 : fenêtre « Tu peux déménager ! » (montrée une fois par lieu), patron évanoui ou qui court.
  6: (s) => ({ ...s, version: 7, demenagementPropose: false }),
  // v7 -> v8 : jackpot en 10 s (patron qui hurle puis s'évanouit), client ruiné à ramasser par terre.
  7: (s) => ({ ...s, version: 8 }),
  // v8 -> v9 : lieux 3 à 6, effets temporaires, événements, mécaniques des lieux, gérant, fin du voyage (remplis par sanitize()).
  8: (s) => ({ ...s, version: 9 }),
};

/** Après la migration v2 -> v3 : repose chaque objet près de son ancienne place, ou le rembourse. */
function replaceAfterMigration(s: GameState, c: Content): number {
  const room = { venue: c.venues[s.venueId]!, zones: s.zones };
  const old = s.equipment;
  const placed: PlacedEquipment[] = [];
  let refund = 0;
  for (const e of old) {
    // ancienne position en cases du décor -> petites cases (centre approximatif de l'ancien objet)
    const spot = findPlacement(c, room, placed, e.defId, [e.x * SUB + 2, e.y * SUB + 2], e.rot);
    if (spot) placed.push({ ...e, x: spot.x, y: spot.y, rot: spot.rot });
    else refund += e.prixPaye + e.pile;
  }
  s.equipment = placed;
  s.money += refund;
  return refund;
}

export function serialize(s: GameState, now: number): string {
  const file: SaveFile = { format: SAVE_FORMAT, savedAt: now, state: s };
  return JSON.stringify(file);
}

export type LoadResult = { ok: true; state: GameState; savedAt: number; notice?: string } | { ok: false; error: string };

export function deserialize(text: string, c: Content): LoadResult {
  let file: unknown;
  try {
    file = JSON.parse(text);
  } catch {
    return { ok: false, error: 'Sauvegarde illisible.' };
  }
  if (typeof file !== 'object' || file === null || !('state' in file)) return { ok: false, error: 'Ce n’est pas une sauvegarde du jeu.' };
  const f = file as Partial<SaveFile>;
  let raw = f.state as unknown as Raw;
  if (typeof raw !== 'object' || raw === null) return { ok: false, error: 'Sauvegarde vide.' };
  let v = typeof raw['version'] === 'number' ? (raw['version'] as number) : 0;
  if (v > STATE_VERSION) return { ok: false, error: 'Cette sauvegarde vient d’une version plus récente du jeu.' };
  while (v < STATE_VERSION) {
    const m = MIGRATIONS[v];
    if (!m) return { ok: false, error: `Sauvegarde trop ancienne (version ${v}).` };
    raw = m(raw);
    v++;
  }
  let notice = typeof raw['_notice'] === 'string' ? (raw['_notice'] as string) : undefined;
  const replace = raw['_replace'] === true;
  delete raw['_notice'];
  delete raw['_replace'];
  try {
    const state = sanitize(raw as unknown as GameState, c);
    if (replace) {
      const refund = replaceAfterMigration(state, c);
      notice ??= `Mise à jour : les joueurs s'assoient maintenant au bord des tables, ta cave a été réarrangée${refund > 0 ? ` (+${Math.floor(refund)} $ remboursés pour ce qui ne rentrait plus)` : ''}.`;
    }
    return notice ? { ok: true, state, savedAt: Number(f.savedAt) || 0, notice } : { ok: true, state, savedAt: Number(f.savedAt) || 0 };
  } catch (e) {
    return { ok: false, error: `Sauvegarde abîmée : ${(e as Error).message}` };
  }
}

const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

/** Remet d'aplomb un état chargé : champs manquants, contenu supprimé entre deux versions… */
export function sanitize(s: GameState, c: Content): GameState {
  const venue = c.venues[s.venueId];
  if (!venue) throw new Error(`lieu inconnu « ${s.venueId} »`);
  const base = createGame(c, num(s.rng, 1), s.venueId);
  const out: GameState = {
    ...base,
    ...s,
    stats: { ...base.stats, ...(s.stats ?? {}) },
    seen: { ...(s.seen ?? {}) },
    staffLevels: { ...(s.staffLevels ?? {}) },
  };
  const zoneIds = new Set(venue.zones.map((z) => z.id));
  out.zones = Array.isArray(s.zones) ? [...new Set([...base.zones, ...s.zones.filter((z) => zoneIds.has(z))])] : base.zones;
  out.money = Math.max(0, num(out.money, base.money));
  out.playerCollectTimer = num(s.playerCollectTimer, 0);
  out.patronAction = null;
  out.demenagementPropose = s.demenagementPropose === true;
  // Cartes : on oublie celles qui n'existent plus.
  out.cartes = (Array.isArray(s.cartes) ? s.cartes : []).filter((id) => c.cartes[id]);
  const offre = Array.isArray(s.offreCartes) ? s.offreCartes.filter((id) => c.cartes[id] && !out.cartes.includes(id)) : [];
  out.offreCartes = offre.length ? offre : null;
  out.cartesEnAttente = Math.max(0, Math.floor(num(s.cartesEnAttente, 0)));
  out.paliersAtteints = Math.max(0, Math.floor(num(s.paliersAtteints, 0)));
  out.meta = sanitizeMeta(s.meta, c);
  // sauvegarde d'avant les gains hors ligne : on estime le ramassage des caissiers par le revenu actuel
  if (typeof s.stats?.ramassageCaissiers !== 'number' && Array.isArray(s.staff) && s.staff.some((m) => m.id === 'caissier'))
    out.stats.ramassageCaissiers = Math.max(0, num(s.stats?.incomeRate, 0));
  out.stats.ramassageCaissiers = Math.max(0, num(out.stats.ramassageCaissiers, 0));
  out.visites = typeof s.visites === 'object' && s.visites ? { ...s.visites } : {};
  out.fileArrivees = (Array.isArray(s.fileArrivees) ? s.fileArrivees : []).filter((id) => typeof id === 'string');
  // Phase 4 : effets temporaires, demande en attente, mécanique du lieu, gérant.
  out.effets = (Array.isArray(s.effets) ? s.effets : [])
    .filter((e) => e && typeof e.id === 'string' && Array.isArray(e.effets) && num(e.reste, 0) > 0)
    .map((e) => ({ ...e, reste: num(e.reste, 0), duree: Math.max(num(e.duree, 1), 0.1), nom: String(e.nom ?? ''), icone: String(e.icone ?? '❗'), bon: e.bon !== false }));
  const d = s.demande;
  out.demande =
    d && (d.source === 'evenement' ? c.evenements[d.id] : venue.mecanique?.type === 'parrain' && venue.mecanique.faveurs.some((f) => f.id === d.id))
      ? { source: d.source, id: d.id, reste: Math.max(1, num(d.reste, 10)), duree: Math.max(1, num(d.duree, 30)) }
      : null;
  out.reponse = null;
  out.prochainEvenement = num(s.prochainEvenement, base.prochainEvenement);
  out.derniersEvenements = (Array.isArray(s.derniersEvenements) ? s.derniersEvenements : []).filter((id) => typeof id === 'string');
  const mk = (s.meca ?? {}) as Partial<GameState['meca']>;
  out.meca = {
    jauge: Math.max(0, num(mk.jauge, base.meca.jauge)),
    timer: num(mk.timer, base.meca.timer),
    enCours: Math.max(0, num(mk.enCours, 0)),
    dernier: typeof mk.dernier === 'string' ? mk.dernier : '',
    faveurs: Math.max(0, num(mk.faveurs, 0)),
  };
  out.gerant = { timer: num(s.gerant?.timer, base.gerant.timer), journal: (Array.isArray(s.gerant?.journal) ? s.gerant.journal : []).filter((t) => typeof t === 'string').slice(-8) };
  out.equipment = (Array.isArray(s.equipment) ? s.equipment : base.equipment)
    .filter((e) => c.equipment[e.defId])
    .map((e) => ({
      ...e,
      pile: Math.max(0, num(e.pile, 0)),
      level: Math.max(1, num(e.level, 1)),
      usure: Math.max(0, num(e.usure, 0)),
      panne: e.panne === true,
      reparation: Math.min(1, Math.max(0, num(e.reparation, 0))),
      pleinDepuis: Math.max(0, num(e.pleinDepuis, 0)),
    }));
  const uids = new Set(out.equipment.map((e) => e.uid));
  out.clients = (Array.isArray(s.clients) ? s.clients : [])
    .filter((cl) => c.npcs[cl.npcId])
    .map((cl) => ({
      ...cl,
      sit: num(cl.sit, 0),
      soif: num(cl.soif, c.regles.soif.premiere),
      assoiffe: cl.assoiffe === true,
      triche: cl.triche === true,
      expulsion: num(cl.expulsion, 0),
    }));
  for (const cl of out.clients)
    if (cl.seat && !uids.has(cl.seat.uid)) {
      cl.seat = null;
      cl.phase = 'depart';
      cl.path = [];
    }
  const door = center(doorCell(venue));
  let nextUid = Math.max(1, num(s.nextUid, 1), ...out.equipment.map((e) => e.uid + 1), ...out.clients.map((q) => q.id + 1));
  out.staff = (Array.isArray(s.staff) ? s.staff : [])
    .filter((m) => c.staff[m.id])
    .map((m) => {
      const fresh = !Number.isFinite(m.x) || !Number.isFinite(m.y);
      return {
        ...m,
        uid: Number.isFinite(m.uid) && m.uid < 100000 ? m.uid : nextUid++,
        x: fresh ? door.x : m.x,
        y: fresh ? door.y : m.y,
        path: fresh ? [entranceCell(venue)] : Array.isArray(m.path) ? m.path : [],
        targetUid: fresh ? null : m.targetUid ?? null,
        sit: fresh ? 0 : num(m.sit, 0),
      };
    });
  out.nextUid = Math.max(nextUid, ...out.staff.map((m) => m.uid + 1));
  const l = buildLayout({ venue, zones: out.zones }, c, out.equipment);
  const [px, py] = cellAt(num(out.player?.x, -1), num(out.player?.y, -1));
  if (!out.player || !isPatronFree(l, px, py)) out.player = base.player;
  out.objectiveIndex = Math.min(Math.max(0, num(out.objectiveIndex, 0)), c.objectives.length);
  out.version = STATE_VERSION;
  return out;
}

function sanitizeMeta(m: GameState['meta'] | undefined, c: Content): GameState['meta'] {
  const base = newMeta();
  if (typeof m !== 'object' || m === null) return base;
  const arbre: Record<string, number> = {};
  for (const [id, n] of Object.entries(m.arbre ?? {})) {
    const def = c.arbre[id];
    const lvl = Math.floor(num(n, 0));
    if (def && lvl > 0) arbre[id] = Math.min(def.niveaux, lvl);
  }
  const traits = (Array.isArray(m.traits) ? m.traits : []).filter((id) => c.traits[id]);
  const offre = Array.isArray(m.offreTraits) ? m.offreTraits.filter((id) => c.traits[id] && !traits.includes(id)) : [];
  const totaux: Record<string, number> = {};
  for (const [k, v] of Object.entries(m.totaux ?? {})) if (typeof v === 'number' && Number.isFinite(v)) totaux[k] = v;
  const g = m.gerant;
  const priorites = Array.isArray(g?.priorites) ? g.priorites.filter((p) => (PRIORITES_GERANT as readonly string[]).includes(p)) : [];
  for (const p of PRIORITES_GERANT) if (!priorites.includes(p)) priorites.push(p);
  const actives: Record<string, boolean> = {};
  for (const p of PRIORITES_GERANT) actives[p] = g?.actives?.[p] !== false;
  return {
    totaux,
    fin: m.fin && typeof m.fin === 'object' ? { temps: num(m.fin.temps, 0), vue: m.fin.vue === true } : null,
    gerant: { priorites, actives, reserve: g?.reserve !== false },
    reputation: Math.max(0, Math.floor(num(m.reputation, 0))),
    reputationTotale: Math.max(0, Math.floor(num(m.reputationTotale, 0))),
    arbre,
    traits: [...new Set(traits)],
    offreTraits: offre.length ? offre : null,
    demenagements: Math.max(0, Math.floor(num(m.demenagements, 0))),
    arriveeLieu: num(m.arriveeLieu, 0),
    historique: (Array.isArray(m.historique) ? m.historique : [])
      .filter((h) => h && typeof h.lieu === 'string')
      .map((h) => ({ lieu: h.lieu, duree: Math.max(0, num(h.duree, 0)), gagne: Math.max(0, num(h.gagne, 0)) })),
  };
}

// ---------- Code texte d'export / import ----------

function toBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

function fromBase64(b64: string): string {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

export function exportCode(s: GameState, now: number): string {
  // Les clients présents ne sont pas utiles dans un code de transfert : on allège.
  const light: GameState = { ...s, clients: [] };
  return CODE_PREFIX + toBase64(serialize(light, now));
}

export function importCode(code: string, c: Content): LoadResult {
  const clean = code.trim().replace(/\s+/g, '');
  if (!clean.startsWith(CODE_PREFIX)) return { ok: false, error: 'Ce code ne ressemble pas à un code de sauvegarde (il doit commencer par CAVE1:).' };
  let text: string;
  try {
    text = fromBase64(clean.slice(CODE_PREFIX.length));
  } catch {
    return { ok: false, error: 'Code incomplet ou abîmé.' };
  }
  return deserialize(text, c);
}
