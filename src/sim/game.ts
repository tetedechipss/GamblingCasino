// Simulation du casino : pas fixe, graine aléatoire, aucune dépendance à l'affichage.
import {
  buildLayout,
  canPlace,
  dealerCell,
  entranceCell,
  fillRatio,
  findPath,
  footprintCells,
  isWalkable,
  moveWithCollision,
  nearestWalkable,
  pathToSeat,
  reachableFrom,
  rotatedSize,
  seatCells,
  type Candidate,
  type Layout,
  type Room,
} from './grid.ts';
import { pick, pickWeighted, random, randRange } from './rng.ts';
import type { Cell, Client, Content, GameState, PlacedEquipment, SimEvent, StaffDef, StaffMember, VenueDef, ZoneDef } from './types.ts';

export const STATE_VERSION = 2;
/** Durée d'un pas de simulation (secondes). */
export const DT = 0.05;
/** Vitesse de marche de base, en cases par seconde. */
export const WALK = 2.2;
export const PRICE_GROWTH = 1.15;
export const RESALE = 0.5;
/** Distance (en cases, depuis le bord de l'objet) à laquelle le patron ramasse tout seul. */
export const REACH = 1.6;
/** Distance à la place du croupier pour que le patron distribue. */
export const DEAL_REACH = 0.65;

export interface Result {
  ok: boolean;
  reason?: string;
}

// ---------- Accès pratiques ----------

export function venueOf(s: GameState, c: Content): VenueDef {
  const v = c.venues[s.venueId];
  if (!v) throw new Error(`Lieu inconnu : ${s.venueId}`);
  return v;
}

export function roomOf(s: GameState, c: Content): Room {
  return { venue: venueOf(s, c), zones: s.zones };
}

const layoutCache = new WeakMap<GameState, Layout>();

export function layoutOf(s: GameState, c: Content): Layout {
  let l = layoutCache.get(s);
  if (!l) {
    l = buildLayout(roomOf(s, c), c, s.equipment);
    layoutCache.set(s, l);
  }
  return l;
}

function invalidateLayout(s: GameState): void {
  layoutCache.delete(s);
}

export function doorCell(v: VenueDef): Cell {
  return [v.entree, v.hauteur];
}

export function center(cell: Cell): { x: number; y: number } {
  return { x: cell[0] + 0.5, y: cell[1] + 0.5 };
}

export function countOwned(s: GameState, defId: string): number {
  return s.equipment.filter((e) => e.defId === defId).length;
}

export function priceOf(s: GameState, c: Content, defId: string): number {
  const def = c.equipment[defId];
  if (!def) return Infinity;
  return Math.round(def.prix * PRICE_GROWTH ** countOwned(s, defId));
}

export function pileCap(s: GameState, c: Content, e: PlacedEquipment): number {
  const def = c.equipment[e.defId];
  return def ? def.plafond * e.level * venueOf(s, c).multiplicateur : 0;
}

export function totalSeats(s: GameState, c: Content): number {
  return s.equipment.reduce((a, e) => a + (c.equipment[e.defId]?.places.length ?? 0), 0);
}

export function tables(s: GameState, c: Content): PlacedEquipment[] {
  return s.equipment.filter((e) => c.equipment[e.defId]?.croupier);
}

/** Qualité de la clientèle (étoiles) et ce qui la limite. Pour l'instant seul le lieu compte. */
export function quality(s: GameState, c: Content): { stars: number; max: number; limite: string } {
  const v = venueOf(s, c);
  return { stars: Math.min(1, v.qualiteMax), max: v.qualiteMax, limite: `Ce lieu est limité à ${v.qualiteMax} étoile${v.qualiteMax > 1 ? 's' : ''}.` };
}

export function fill(s: GameState, c: Content): number {
  return fillRatio(c, roomOf(s, c), s.equipment);
}

// ---------- Employés ----------

export function staffLevel(s: GameState, id: string): number {
  return s.staffLevels[id] ?? 1;
}

export function staffCount(s: GameState, id: string): number {
  return s.staff.filter((m) => m.id === id).length;
}

export function hirePrice(s: GameState, c: Content, id: string): number {
  const def = c.staff[id];
  if (!def) return Infinity;
  return Math.round(def.prix * def.multPrixEmbauche ** staffCount(s, id));
}

/** Nombre maximum d'employés de ce type (un croupier par table). */
export function staffMax(s: GameState, c: Content, def: StaffDef): number {
  if (!def.plusieurs) return 1;
  if (def.tache === 'distribuer') return tables(s, c).length;
  return 99;
}

export function staffSpeed(s: GameState, c: Content, id: string): number {
  const def = c.staff[id];
  if (!def) return WALK;
  return WALK * def.vitesse * (1 + def.bonusVitesseParNiveau * (staffLevel(s, id) - 1));
}

export function staffUpgradePrice(s: GameState, c: Content, id: string): number {
  const def = c.staff[id];
  const lvl = staffLevel(s, id);
  if (!def || lvl >= def.niveauMax) return Infinity;
  return Math.round(def.prixAmelioration * def.multPrixAmelioration ** (lvl - 1));
}

// ---------- Croupiers ----------

function dist(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function dealerCellOf(c: Content, e: PlacedEquipment): Cell | null {
  const def = c.equipment[e.defId];
  return def ? dealerCell(def, e.x, e.y, e.rot) : null;
}

/** Qui fait tourner cet équipement ? Les machines n'ont besoin de personne. */
export function dealtBy(s: GameState, c: Content, e: PlacedEquipment): 'machine' | 'patron' | StaffMember | null {
  const d = dealerCellOf(c, e);
  if (!d) return 'machine';
  const spot = center(d);
  if (dist(s.player, spot) <= DEAL_REACH) return 'patron';
  for (const m of s.staff) if (m.targetUid === e.uid && c.staff[m.id]?.tache === 'distribuer' && m.path.length === 0 && dist(m, spot) < 0.1) return m;
  return null;
}

/** Revenu par seconde d'un client assis à cet équipement (0 sans croupier). */
export function seatRate(s: GameState, c: Content, e: PlacedEquipment, npcId: string): number {
  const def = c.equipment[e.defId];
  const npc = c.npcs[npcId];
  if (!def || !npc) return 0;
  const by = dealtBy(s, c, e);
  if (!by) return 0;
  let bonus = 1;
  if (typeof by === 'object') {
    const sd = c.staff[by.id];
    if (sd) bonus += sd.bonusRevenuParNiveau * (staffLevel(s, by.id) - 1);
  }
  return def.revenuParPlace * e.level * npc.generosite * venueOf(s, c).multiplicateur * bonus;
}

// ---------- Zones (caves voisines) ----------

export function zoneOwned(s: GameState, z: ZoneDef): boolean {
  return s.zones.includes(z.id);
}

/** Une cave voisine s'achète si elle touche une zone déjà possédée. */
export function zoneAvailable(s: GameState, c: Content, z: ZoneDef): boolean {
  if (zoneOwned(s, z)) return false;
  return venueOf(s, c).zones.some((o) => {
    if (!zoneOwned(s, o)) return false;
    const touchX = z.x === o.x + o.largeur || o.x === z.x + z.largeur;
    const touchY = z.y === o.y + o.hauteur || o.y === z.y + z.hauteur;
    const overlapX = z.x < o.x + o.largeur && o.x < z.x + z.largeur;
    const overlapY = z.y < o.y + o.hauteur && o.y < z.y + z.hauteur;
    return (touchX && overlapY) || (touchY && overlapX);
  });
}

export function buyZone(s: GameState, c: Content, zoneId: string, ev: SimEvent[] = []): Result {
  const z = venueOf(s, c).zones.find((q) => q.id === zoneId);
  if (!z) return { ok: false, reason: 'Zone inconnue' };
  if (zoneOwned(s, z)) return { ok: false, reason: 'Déjà à toi' };
  if (!zoneAvailable(s, c, z)) return { ok: false, reason: "Il faut d'abord ouvrir une cave qui la touche" };
  if (s.money < z.prix) return { ok: false, reason: 'Pas assez d’argent' };
  s.money -= z.prix;
  s.zones.push(z.id);
  ev.push({ type: 'zone', zoneId: z.id });
  layoutChanged(s, c, ev, 0);
  return { ok: true };
}

// ---------- Nouvelle partie ----------

export function createGame(c: Content, seed: number, venueId?: string): GameState {
  const venue = venueId ? c.venues[venueId] : Object.values(c.venues).sort((a, b) => a.numero - b.numero)[0];
  if (!venue) throw new Error('Aucun lieu dans venues.json');
  const s: GameState = {
    version: STATE_VERSION,
    rng: seed | 0,
    time: 0,
    venueId: venue.id,
    zones: venue.zones.filter((z) => z.prix === 0).map((z) => z.id),
    money: venue.argentDepart,
    equipment: [],
    clients: [],
    staff: [],
    staffLevels: {},
    player: center(venue.allees[venue.allees.length - 1] ?? entranceCell(venue)),
    playerCollectTimer: 0,
    nextUid: 1,
    spawnTimer: 2,
    objectiveIndex: 0,
    seen: {},
    stats: { totalEarned: 0, manualCollected: 0, staffCollected: 0, incomeRate: 0, clientsServed: 0, clientsComplained: 0, patronDealTime: 0 },
  };
  for (const d of venue.equipementsDepart) {
    s.equipment.push({ uid: s.nextUid++, defId: d.id, x: d.x, y: d.y, rot: d.rot, level: 1, pile: 0, prixPaye: 0 });
  }
  return s;
}

// ---------- Commandes du joueur ----------

export function buy(s: GameState, c: Content, cand: Candidate, ev: SimEvent[] = []): Result {
  const price = priceOf(s, c, cand.defId);
  if (s.money < price) return { ok: false, reason: 'Pas assez d’argent' };
  const check = canPlace(c, roomOf(s, c), s.equipment, cand);
  if (!check.ok) return check;
  s.money = Math.max(0, s.money - price);
  s.equipment.push({ uid: s.nextUid++, defId: cand.defId, x: cand.x, y: cand.y, rot: cand.rot, level: 1, pile: 0, prixPaye: price });
  layoutChanged(s, c, ev, 0);
  return { ok: true };
}

export function move(s: GameState, c: Content, uid: number, x: number, y: number, rot: Candidate['rot'], ev: SimEvent[] = []): Result {
  const e = s.equipment.find((q) => q.uid === uid);
  if (!e) return { ok: false, reason: 'Introuvable' };
  if (e.x === x && e.y === y && e.rot === rot) return { ok: true };
  const check = canPlace(c, roomOf(s, c), s.equipment, { defId: e.defId, x, y, rot }, uid);
  if (!check.ok) return check;
  e.x = x;
  e.y = y;
  e.rot = rot;
  layoutChanged(s, c, ev, uid);
  return { ok: true };
}

export function resaleValue(e: PlacedEquipment): number {
  return Math.floor(e.prixPaye * RESALE);
}

export function sell(s: GameState, c: Content, uid: number, ev: SimEvent[] = []): Result {
  const i = s.equipment.findIndex((q) => q.uid === uid);
  if (i < 0) return { ok: false, reason: 'Introuvable' };
  const e = s.equipment[i]!;
  if (e.pile > 0) collect(s, c, uid, 'patron', ev);
  s.money += resaleValue(e);
  s.equipment.splice(i, 1);
  layoutChanged(s, c, ev, uid);
  return { ok: true };
}

export function collect(s: GameState, c: Content, uid: number, by: 'patron' | number, ev: SimEvent[] = []): number {
  const e = s.equipment.find((q) => q.uid === uid);
  if (!e || e.pile <= 0) return 0;
  const amount = e.pile;
  e.pile = 0;
  s.money += amount;
  if (by === 'patron') s.stats.manualCollected += amount;
  else s.stats.staffCollected += amount;
  ev.push({ type: 'collect', uid, amount, by });
  void c;
  return amount;
}

/** Distance d'un point au bord d'un équipement, en cases. */
export function distanceTo(c: Content, e: PlacedEquipment, x: number, y: number): number {
  const def = c.equipment[e.defId];
  if (!def) return Infinity;
  const [w, h] = rotatedSize(def, e.rot);
  const dx = Math.max(e.x - x, 0, x - (e.x + w));
  const dy = Math.max(e.y - y, 0, y - (e.y + h));
  return Math.hypot(dx, dy);
}

export function hire(s: GameState, c: Content, staffId: string, ev: SimEvent[] = []): Result {
  const def = c.staff[staffId];
  if (!def) return { ok: false, reason: 'Employé inconnu' };
  if (staffCount(s, staffId) >= staffMax(s, c, def))
    return { ok: false, reason: def.tache === 'distribuer' ? 'Un croupier par table : achète une table de plus' : 'Déjà embauché' };
  const price = hirePrice(s, c, staffId);
  if (s.money < price) return { ok: false, reason: 'Pas assez d’argent' };
  s.money -= price;
  const v = venueOf(s, c);
  const door = center(doorCell(v));
  s.staff.push({ uid: s.nextUid++, id: staffId, x: door.x, y: door.y, path: [entranceCell(v)], targetUid: null, timer: 0, facing: 1 });
  checkObjectives(s, c, ev);
  return { ok: true };
}

export function upgradeStaff(s: GameState, c: Content, staffId: string): Result {
  if (!staffCount(s, staffId)) return { ok: false, reason: 'Pas encore embauché' };
  const price = staffUpgradePrice(s, c, staffId);
  if (!Number.isFinite(price)) return { ok: false, reason: 'Niveau maximum' };
  if (s.money < price) return { ok: false, reason: 'Pas assez d’argent' };
  s.money -= price;
  s.staffLevels[staffId] = staffLevel(s, staffId) + 1;
  return { ok: true };
}

/** Le patron se déplace (appelé par l'affichage, avec collisions). */
export function movePlayer(s: GameState, c: Content, dx: number, dy: number): void {
  s.player = moveWithCollision(layoutOf(s, c), s.player, dx, dy);
}

// ---------- Changement d'agencement ----------

function layoutChanged(s: GameState, c: Content, ev: SimEvent[], changedUid: number): void {
  invalidateLayout(s);
  const l = layoutOf(s, c);
  const exists = new Set(s.equipment.map((e) => e.uid));
  for (const cl of s.clients) {
    if (cl.seat && (cl.seat.uid === changedUid || !exists.has(cl.seat.uid))) {
      const line = pick(s, c.texts.tableDeplacee);
      if (line) ev.push({ type: 'say', clientId: cl.id, text: line, mood: 'colere' });
      leave(s, c, cl);
      continue;
    }
    if (cl.phase === 'joue') continue; // assis sur son tabouret : on ne le bouge pas
    unstick(l, cl);
    repathClient(s, c, cl);
  }
  for (const m of s.staff) {
    unstick(l, m);
    m.targetUid = null;
    m.path = [];
    m.timer = 0;
  }
  // Le patron ne doit jamais rester coincé dans un meuble ou dans un coin fermé.
  const reach = reachableFrom(l, l.entrance);
  const pc: Cell = [Math.floor(s.player.x), Math.floor(s.player.y)];
  if (!isWalkable(l, pc[0], pc[1]) || !reach[pc[1] * l.w + pc[0]]) s.player = center(nearestWalkable(l, s.player.x, s.player.y));
  ev.push({ type: 'layout' });
  checkObjectives(s, c, ev);
}

function unstick(l: Layout, p: { x: number; y: number }): void {
  const cx = Math.floor(p.x);
  const cy = Math.floor(p.y);
  if (cy >= l.h) return; // encore dans l'encadrement de la porte
  if (!isWalkable(l, cx, cy)) Object.assign(p, center(nearestWalkable(l, p.x, p.y)));
}

function currentCell(l: Layout, p: { x: number; y: number }): Cell {
  const cell: Cell = [Math.floor(p.x), Math.floor(p.y)];
  if (cell[1] >= l.h) return l.entrance;
  return cell;
}

function seatCellOf(s: GameState, c: Content, seat: { uid: number; index: number }): Cell | null {
  const e = s.equipment.find((q) => q.uid === seat.uid);
  const def = e && c.equipment[e.defId];
  if (!e || !def) return null;
  return seatCells(def, e.x, e.y, e.rot)[seat.index] ?? null;
}

/** Chemin vers une case (ou un tabouret), en partant éventuellement de l'encadrement de la porte. */
function pathFor(s: GameState, c: Content, from: { x: number; y: number }, to: Cell, toSeat = false): Cell[] | null {
  const l = layoutOf(s, c);
  const inDoor = Math.floor(from.y) >= l.h;
  const start = currentCell(l, from);
  const p = toSeat ? pathToSeat(l, start, to) : findPath(l, start, to);
  if (!p) return null;
  return inDoor ? [l.entrance, ...p] : p;
}

function repathClient(s: GameState, c: Content, cl: Client): void {
  const v = venueOf(s, c);
  if (cl.phase === 'vers-place' && cl.seat) {
    const target = seatCellOf(s, c, cl.seat);
    const p = target && pathFor(s, c, cl, target, true);
    if (p) cl.path = p;
    else leave(s, c, cl);
  } else if (cl.phase === 'depart' || cl.phase === 'rale') {
    const p = pathFor(s, c, cl, entranceCell(v));
    cl.path = [...(p ?? []), doorCell(v)];
  }
}

function leave(s: GameState, c: Content, cl: Client): void {
  cl.seat = null;
  cl.phase = 'depart';
  cl.earning = false;
  repathClient(s, c, cl);
}

// ---------- Clients ----------

function freeSeats(s: GameState, c: Content): { uid: number; index: number; defId: string }[] {
  const taken = new Set(s.clients.filter((q) => q.seat).map((q) => `${q.seat!.uid}:${q.seat!.index}`));
  const out: { uid: number; index: number; defId: string }[] = [];
  for (const e of s.equipment) {
    const def = c.equipment[e.defId];
    if (!def) continue;
    def.places.forEach((_, index) => {
      if (!taken.has(`${e.uid}:${index}`)) out.push({ uid: e.uid, index, defId: e.defId });
    });
  }
  return out;
}

function spawnClient(s: GameState, c: Content, ev: SimEvent[]): void {
  const v = venueOf(s, c);
  const stars = quality(s, c).stars;
  const eligible = Object.values(c.npcs).filter((n) => n.lieuMin <= v.numero && n.qualiteMin <= stars);
  const npc = pickWeighted(s, eligible, (n) => n.poids);
  if (!npc) return;
  const door = center(doorCell(v));
  const cl: Client = {
    id: s.nextUid++,
    npcId: npc.id,
    x: door.x,
    y: door.y,
    path: [],
    phase: 'vers-place',
    seat: null,
    budget: npc.budget * v.multiplicateur,
    patience: npc.patience,
    timer: 0,
    facing: 1,
    earning: false,
  };
  s.clients.push(cl);
  s.seen[npc.id] = (s.seen[npc.id] ?? 0) + 1;
  ev.push({ type: 'client-arrive', clientId: cl.id });

  const free = freeSeats(s, c);
  const liked = free.filter((f) => npc.jeuxPreferes.includes(f.defId));
  const seat = pick(s, liked.length ? liked : free);
  if (seat) {
    cl.seat = { uid: seat.uid, index: seat.index };
    repathClient(s, c, cl);
    if (cl.phase === 'vers-place') {
      if (random(s) < 0.35) {
        const line = pick(s, npc.repliques.arrivee);
        if (line) ev.push({ type: 'say', clientId: cl.id, text: line, mood: 'normal' });
      }
      return;
    }
  }
  // Aucune place : il râle et repart.
  cl.seat = null;
  cl.phase = 'rale';
  cl.path = [entranceCell(v), doorCell(v)];
  s.stats.clientsComplained++;
  const line = pick(s, c.texts.aucunePlace);
  if (line) ev.push({ type: 'say', clientId: cl.id, text: line, mood: 'colere' });
}

/** Avance vers le prochain point du chemin. Renvoie true si le chemin est terminé. */
function walk(p: { x: number; y: number; path: Cell[]; facing: 1 | -1 }, speed: number, dt: number): boolean {
  let budget = speed * dt;
  while (budget > 0 && p.path.length) {
    const t = center(p.path[0]!);
    const dx = t.x - p.x;
    const dy = t.y - p.y;
    const d = Math.hypot(dx, dy);
    if (Math.abs(dx) > 0.05) p.facing = dx > 0 ? 1 : -1;
    if (d <= budget) {
      p.x = t.x;
      p.y = t.y;
      p.path.shift();
      budget -= d;
    } else {
      p.x += (dx / d) * budget;
      p.y += (dy / d) * budget;
      budget = 0;
    }
  }
  return p.path.length === 0;
}

let incomeThisTick = 0;

function updateClient(s: GameState, c: Content, cl: Client, dt: number, ev: SimEvent[], removed: Set<number>): void {
  const npc = c.npcs[cl.npcId];
  const speed = WALK * (npc?.vitesse ?? 1);
  if (cl.phase === 'depart' || cl.phase === 'rale') {
    if (walk(cl, speed * 1.1, dt)) {
      removed.add(cl.id);
      ev.push({ type: 'client-part', clientId: cl.id });
    }
    return;
  }
  cl.patience -= dt;
  if (cl.phase === 'vers-place') {
    if (walk(cl, speed, dt)) {
      cl.phase = 'joue';
      cl.timer = 0;
    } else if (cl.patience <= 0) leave(s, c, cl);
    return;
  }
  // phase « joue » : assis sur son tabouret
  const e = cl.seat && s.equipment.find((q) => q.uid === cl.seat!.uid);
  if (!e || !npc) {
    leave(s, c, cl);
    return;
  }
  const def = c.equipment[e.defId]!;
  const [w, h] = rotatedSize(def, e.rot);
  const cx = e.x + w / 2;
  if (Math.abs(cx - cl.x) > 0.2) cl.facing = cx > cl.x ? 1 : -1;
  void h;

  const rate = seatRate(s, c, e, cl.npcId);
  const cap = pileCap(s, c, e);
  const room = cap - e.pile;
  if (rate > 0 && room > 1e-9) {
    const amount = Math.min(rate * dt, cl.budget, room);
    e.pile += amount;
    cl.budget -= amount;
    s.stats.totalEarned += amount;
    incomeThisTick += amount;
    cl.earning = true;
    if (e.pile >= cap - 1e-9) {
      e.pile = cap;
      ev.push({ type: 'pile-full', uid: e.uid });
      if (random(s) < 0.5) {
        const line = pick(s, c.texts.pilePleine);
        if (line) ev.push({ type: 'say', clientId: cl.id, text: line, mood: 'colere' });
      }
    }
  } else {
    cl.earning = false;
    // Personne pour distribuer : il attend et le fait savoir.
    if (rate === 0 && random(s) < dt / 20) {
      const line = pick(s, c.texts.pasDeCroupier);
      if (line) ev.push({ type: 'say', clientId: cl.id, text: line, mood: 'colere' });
    }
  }

  if (cl.budget <= 1e-6) {
    s.stats.clientsServed++;
    if (random(s) < 0.45) {
      const line = pick(s, npc.repliques.depart);
      if (line) ev.push({ type: 'say', clientId: cl.id, text: line, mood: 'normal' });
    }
    leave(s, c, cl);
    return;
  }
  if (cl.patience <= 0) {
    const line = pick(s, npc.repliques.attente);
    if (line && random(s) < 0.5) ev.push({ type: 'say', clientId: cl.id, text: line, mood: 'normal' });
    leave(s, c, cl);
    return;
  }
  if (cl.earning && random(s) < dt / 50) {
    const line = pick(s, npc.repliques.attente);
    if (line) ev.push({ type: 'say', clientId: cl.id, text: line, mood: 'normal' });
  }
}

// ---------- Employés ----------

function accessCells(s: GameState, c: Content, e: PlacedEquipment): Cell[] {
  const def = c.equipment[e.defId];
  if (!def) return [];
  const l = layoutOf(s, c);
  const out: Cell[] = [];
  const seen = new Set<string>();
  for (const [x, y] of footprintCells(def, e.x, e.y, e.rot))
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
      const nx = x + dx;
      const ny = y + dy;
      const k = `${nx},${ny}`;
      if (seen.has(k) || !isWalkable(l, nx, ny)) continue;
      seen.add(k);
      out.push([nx, ny]);
    }
  return out;
}

function goToPost(s: GameState, c: Content, m: StaffMember): void {
  const v = venueOf(s, c);
  const post = v.allees[v.allees.length - 1] ?? entranceCell(v);
  if (Math.floor(m.x) !== post[0] || Math.floor(m.y) !== post[1]) m.path = pathFor(s, c, m, post) ?? [];
}

function updateCashier(s: GameState, c: Content, m: StaffMember, dt: number, ev: SimEvent[]): void {
  if (m.path.length) {
    walk(m, staffSpeed(s, c, m.id), dt);
    return;
  }
  if (m.targetUid !== null) {
    collect(s, c, m.targetUid, m.uid, ev);
    m.targetUid = null;
    m.timer = 0.4;
    return;
  }
  m.timer -= dt;
  if (m.timer > 0) return;
  m.timer = 0.5;
  // Cible : la pile la plus remplie (en proportion), à partir d'un petit seuil.
  let best: PlacedEquipment | null = null;
  let bestScore = 0;
  for (const e of s.equipment) {
    const cap = pileCap(s, c, e);
    if (e.pile < Math.max(1, cap * 0.15)) continue;
    const score = e.pile / cap - distanceTo(c, e, m.x, m.y) * 0.01;
    if (score > bestScore) {
      bestScore = score;
      best = e;
    }
  }
  if (best) {
    const cells = accessCells(s, c, best).sort((a, b) => dist(center(a), m) - dist(center(b), m));
    for (const cell of cells) {
      const p = pathFor(s, c, m, cell);
      if (p) {
        m.path = p;
        m.targetUid = best.uid;
        return;
      }
    }
  }
  goToPost(s, c, m);
}

function updateDealer(s: GameState, c: Content, m: StaffMember, dt: number): void {
  // Garde sa table si elle existe toujours ; sinon prend la table libre la plus proche.
  const taken = new Set(s.staff.filter((o) => o !== m && c.staff[o.id]?.tache === 'distribuer' && o.targetUid !== null).map((o) => o.targetUid));
  let table = m.targetUid !== null ? s.equipment.find((e) => e.uid === m.targetUid) : undefined;
  if (!table || taken.has(table.uid)) {
    table = tables(s, c)
      .filter((e) => !taken.has(e.uid))
      .sort((a, b) => dist(center(dealerCellOf(c, a)!), m) - dist(center(dealerCellOf(c, b)!), m))[0];
    m.targetUid = table?.uid ?? null;
    m.path = [];
    if (table) m.path = pathFor(s, c, m, dealerCellOf(c, table)!) ?? [];
  }
  if (m.path.length) {
    walk(m, staffSpeed(s, c, m.id), dt);
    return;
  }
  if (!table) {
    m.timer -= dt;
    if (m.timer <= 0) {
      m.timer = 1;
      goToPost(s, c, m);
    }
    return;
  }
  const spot = center(dealerCellOf(c, table)!);
  if (dist(m, spot) > 0.1) {
    // Pas encore arrivé (chemin introuvable un moment) : on réessaie de temps en temps.
    m.timer -= dt;
    if (m.timer <= 0) {
      m.timer = 1;
      m.path = pathFor(s, c, m, dealerCellOf(c, table)!) ?? [];
    }
    return;
  }
  // À son poste : regarde la table.
  const def = c.equipment[table.defId]!;
  const [w] = rotatedSize(def, table.rot);
  const cx = table.x + w / 2;
  if (Math.abs(cx - m.x) > 0.2) m.facing = cx > m.x ? 1 : -1;
}

// ---------- Patron ----------

function updatePatron(s: GameState, c: Content, dt: number, ev: SimEvent[]): void {
  for (const e of tables(s, c)) {
    const d = dealerCellOf(c, e);
    if (d && dist(s.player, center(d)) <= DEAL_REACH) {
      s.stats.patronDealTime += dt;
      break;
    }
  }
  // Ramassage automatique : il suffit de se tenir à côté de la pile.
  s.playerCollectTimer -= dt;
  if (s.playerCollectTimer > 0) return;
  let best: PlacedEquipment | null = null;
  for (const e of s.equipment) {
    const cap = pileCap(s, c, e);
    if (e.pile < Math.min(cap, Math.max(2, cap * 0.1))) continue;
    if (distanceTo(c, e, s.player.x, s.player.y) > REACH) continue;
    if (!best || e.pile > best.pile) best = e;
  }
  if (best) {
    collect(s, c, best.uid, 'patron', ev);
    s.playerCollectTimer = 0.8;
  }
}

// ---------- Objectifs ----------

export function objectiveDone(s: GameState, c: Content, index: number): boolean {
  const o = c.objectives[index];
  if (!o) return false;
  switch (o.type) {
    case 'ramasser':
      return s.stats.manualCollected + s.stats.staffCollected >= o.cible;
    case 'croupier-patron':
      return s.stats.patronDealTime >= o.cible;
    case 'posseder':
      return countOwned(s, o.equipement) >= o.cible;
    case 'employe':
      return staffCount(s, o.employe) > 0;
    case 'zones':
      return venueOf(s, c).zones.filter((z) => z.prix > 0 && zoneOwned(s, z)).length >= o.cible;
    case 'revenu':
      return s.stats.incomeRate >= o.cible;
    case 'remplissage':
      return fill(s, c) >= o.cible;
    case 'jamais':
      return false;
  }
}

function checkObjectives(s: GameState, c: Content, ev: SimEvent[]): void {
  while (s.objectiveIndex < c.objectives.length && objectiveDone(s, c, s.objectiveIndex)) {
    s.objectiveIndex++;
    ev.push({ type: 'objective', index: s.objectiveIndex });
  }
}

// ---------- Pas de simulation ----------

const INCOME_SMOOTHING = 5; // secondes

export function step(s: GameState, c: Content, dt = DT): SimEvent[] {
  const ev: SimEvent[] = [];
  const v = venueOf(s, c);
  s.time += dt;
  incomeThisTick = 0;

  s.spawnTimer -= dt;
  if (s.spawnTimer <= 0) {
    const seats = totalSeats(s, c);
    const rate = v.arrivees.base + v.arrivees.parPlace * seats;
    s.spawnTimer = (1 / rate) * randRange(s, 0.6, 1.4);
    if (s.clients.length < seats + v.arrivees.maxEnSalleEnPlus) spawnClient(s, c, ev);
  }

  for (const m of s.staff) {
    const tache = c.staff[m.id]?.tache;
    if (tache === 'ramasser') updateCashier(s, c, m, dt, ev);
    else if (tache === 'distribuer') updateDealer(s, c, m, dt);
  }

  const removed = new Set<number>();
  for (const cl of s.clients) updateClient(s, c, cl, dt, ev, removed);
  if (removed.size) s.clients = s.clients.filter((q) => !removed.has(q.id));

  updatePatron(s, c, dt, ev);

  const k = Math.min(1, dt / INCOME_SMOOTHING);
  s.stats.incomeRate += (incomeThisTick / dt - s.stats.incomeRate) * k;
  if (s.money < 0) s.money = 0;
  checkObjectives(s, c, ev);
  return ev;
}

/** Fait avancer la simulation d'une durée quelconque, par pas fixes. */
export function advance(s: GameState, c: Content, seconds: number): SimEvent[] {
  const ev: SimEvent[] = [];
  const n = Math.round(seconds / DT);
  for (let i = 0; i < n; i++) ev.push(...step(s, c));
  return ev;
}
