// Grille de la salle : zones possédées, placement, accès, chemins (A*), collisions du patron.
// Règles d'accès :
//  - on ne marche ni sur un équipement ni sur un tabouret ;
//  - chaque tabouret doit toucher une case libre accessible depuis l'entrée ;
//  - chaque place de croupier doit être accessible depuis l'entrée.
import type { Cell, Content, EquipmentDef, PlacedEquipment, Rot, VenueDef } from './types.ts';

export interface Room {
  venue: VenueDef;
  zones: readonly string[];
}

export function rotatedSize(def: EquipmentDef, rot: Rot): [number, number] {
  return rot % 2 === 0 ? [def.largeur, def.hauteur] : [def.hauteur, def.largeur];
}

/** Tourne une case (relative au coin haut-gauche de l'objet) de rot × 90° dans le sens horaire. */
export function rotateCell(c: Cell, w: number, h: number, rot: Rot): Cell {
  let [x, y] = c;
  let bw = w;
  let bh = h;
  for (let i = 0; i < rot; i++) {
    [x, y] = [bh - 1 - y, x];
    [bw, bh] = [bh, bw];
  }
  return [x, y];
}

export function footprintCells(def: EquipmentDef, x: number, y: number, rot: Rot): Cell[] {
  const [w, h] = rotatedSize(def, rot);
  const out: Cell[] = [];
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) out.push([x + i, y + j]);
  return out;
}

function placeRel(def: EquipmentDef, c: Cell, x: number, y: number, rot: Rot): Cell {
  const [rx, ry] = rotateCell(c, def.largeur, def.hauteur, rot);
  return [x + rx, y + ry];
}

/** Tabourets des clients. */
export function seatCells(def: EquipmentDef, x: number, y: number, rot: Rot): Cell[] {
  return def.places.map((p) => placeRel(def, p, x, y, rot));
}

/** Place du croupier (null pour les machines). */
export function dealerCell(def: EquipmentDef, x: number, y: number, rot: Rot): Cell | null {
  return def.croupier ? placeRel(def, def.croupier, x, y, rot) : null;
}

export interface Layout {
  w: number;
  h: number;
  owned: Uint8Array;
  /** uid de l'équipement qui occupe la case (0 = libre). */
  blocked: Int32Array;
  /** uid de l'équipement dont c'est un tabouret (0 = aucun). */
  seatOwner: Int32Array;
  /** uid de la table dont c'est la place de croupier (0 = aucune). */
  dealerOwner: Int32Array;
  aisle: Uint8Array;
  entrance: Cell;
}

export function inBounds(l: { w: number; h: number }, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < l.w && y < l.h;
}

export function entranceCell(v: VenueDef): Cell {
  return [v.entree, v.hauteur - 1];
}

export function ownedMask(room: Room): Uint8Array {
  const { venue: v } = room;
  const m = new Uint8Array(v.largeur * v.hauteur);
  for (const z of v.zones) {
    if (!room.zones.includes(z.id)) continue;
    for (let y = z.y; y < z.y + z.hauteur; y++)
      for (let x = z.x; x < z.x + z.largeur; x++) if (x >= 0 && y >= 0 && x < v.largeur && y < v.hauteur) m[y * v.largeur + x] = 1;
  }
  return m;
}

export function buildLayout(room: Room, content: Content, equipment: readonly PlacedEquipment[]): Layout {
  const v = room.venue;
  const w = v.largeur;
  const h = v.hauteur;
  const l: Layout = {
    w,
    h,
    owned: ownedMask(room),
    blocked: new Int32Array(w * h),
    seatOwner: new Int32Array(w * h),
    dealerOwner: new Int32Array(w * h),
    aisle: new Uint8Array(w * h),
    entrance: entranceCell(v),
  };
  for (const [x, y] of [entranceCell(v), ...v.allees]) if (inBounds(l, x, y)) l.aisle[y * w + x] = 1;
  for (const e of equipment) {
    const def = content.equipment[e.defId];
    if (!def) continue;
    for (const [x, y] of footprintCells(def, e.x, e.y, e.rot)) if (inBounds(l, x, y)) l.blocked[y * w + x] = e.uid;
    for (const [x, y] of seatCells(def, e.x, e.y, e.rot)) if (inBounds(l, x, y)) l.seatOwner[y * w + x] = e.uid;
    const d = dealerCell(def, e.x, e.y, e.rot);
    if (d && inBounds(l, d[0], d[1])) l.dealerOwner[d[1] * w + d[0]] = e.uid;
  }
  return l;
}

export function isOwned(l: Layout, x: number, y: number): boolean {
  return inBounds(l, x, y) && l.owned[y * l.w + x] === 1;
}

/** Case où l'on peut marcher : possédée, sans équipement ni tabouret. */
export function isWalkable(l: Layout, x: number, y: number): boolean {
  if (!isOwned(l, x, y)) return false;
  const i = y * l.w + x;
  return l.blocked[i] === 0 && l.seatOwner[i] === 0;
}

const DIR4: Cell[] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const DIR8: Cell[] = [...DIR4, [1, 1], [1, -1], [-1, 1], [-1, -1]];

/** Cases accessibles à pied depuis une case de départ (parcours en largeur, 4 directions). */
export function reachableFrom(l: Layout, start: Cell): Uint8Array {
  const seen = new Uint8Array(l.w * l.h);
  if (!isWalkable(l, start[0], start[1])) return seen;
  const queue: number[] = [start[1] * l.w + start[0]];
  seen[queue[0]!] = 1;
  for (let q = 0; q < queue.length; q++) {
    const i = queue[q]!;
    const x = i % l.w;
    const y = (i - x) / l.w;
    for (const [dx, dy] of DIR4) {
      const nx = x + dx;
      const ny = y + dy;
      if (!isWalkable(l, nx, ny)) continue;
      const ni = ny * l.w + nx;
      if (seen[ni]) continue;
      seen[ni] = 1;
      queue.push(ni);
    }
  }
  return seen;
}

/** Cases libres voisines d'un tabouret (d'où l'on peut s'y asseoir). */
export function seatApproaches(l: Layout, seat: Cell): Cell[] {
  return DIR4.map(([dx, dy]) => [seat[0] + dx, seat[1] + dy] as Cell).filter(([x, y]) => isWalkable(l, x, y));
}

export interface PlacementCheck {
  ok: boolean;
  reason?: string;
}

export interface Candidate {
  defId: string;
  x: number;
  y: number;
  rot: Rot;
}

/** Vérifie si un équipement peut être posé là (ignoreUid : l'objet qu'on déplace). */
export function canPlace(content: Content, room: Room, equipment: readonly PlacedEquipment[], cand: Candidate, ignoreUid = 0): PlacementCheck {
  const def = content.equipment[cand.defId];
  if (!def) return { ok: false, reason: 'Équipement inconnu' };
  const others = equipment.filter((e) => e.uid !== ignoreUid);
  const l = buildLayout(room, content, others);
  const foot = footprintCells(def, cand.x, cand.y, cand.rot);
  const seats = seatCells(def, cand.x, cand.y, cand.rot);
  const dealer = dealerCell(def, cand.x, cand.y, cand.rot);
  const all = dealer ? [...foot, ...seats, dealer] : [...foot, ...seats];
  for (const [x, y] of all) if (!isOwned(l, x, y)) return { ok: false, reason: 'Ça dépasse de la salle' };
  const taken = (i: number, what: string): PlacementCheck | null => {
    if (l.aisle[i]) return { ok: false, reason: `${what} tomberait dans l'allée de l'entrée` };
    if (l.blocked[i]) return { ok: false, reason: `${what} serait sur un autre équipement` };
    if (l.seatOwner[i]) return { ok: false, reason: `${what} serait sur un tabouret d'un autre jeu` };
    if (l.dealerOwner[i]) return { ok: false, reason: `${what} serait sur la place d'un croupier` };
    return null;
  };
  for (const [x, y] of foot) {
    const r = taken(y * l.w + x, 'Ça');
    if (r) return r;
  }
  for (const [x, y] of seats) {
    const r = taken(y * l.w + x, 'Un tabouret');
    if (r) return r;
  }
  if (dealer) {
    const r = taken(dealer[1] * l.w + dealer[0], 'La place du croupier');
    if (r) return r;
  }
  // Accès : on pose l'objet et ses tabourets, puis on vérifie que tout reste atteignable.
  for (const [x, y] of foot) l.blocked[y * l.w + x] = -1;
  for (const [x, y] of seats) l.seatOwner[y * l.w + x] = -1;
  if (dealer) l.dealerOwner[dealer[1] * l.w + dealer[0]] = -1;
  const reach = reachableFrom(l, l.entrance);
  const reached = (x: number, y: number) => reach[y * l.w + x] === 1;
  if (dealer && !reached(dealer[0], dealer[1])) return { ok: false, reason: 'Le croupier ne pourrait pas atteindre sa place' };
  for (const s of seats) if (!seatApproaches(l, s).some(([x, y]) => reached(x, y))) return { ok: false, reason: 'Les clients ne pourraient pas atteindre un tabouret' };
  for (let i = 0; i < l.w * l.h; i++) {
    const x = i % l.w;
    const y = (i - x) / l.w;
    if ((l.seatOwner[i] ?? 0) > 0 && !seatApproaches(l, [x, y]).some(([ax, ay]) => reached(ax, ay)))
      return { ok: false, reason: "Ça couperait l'accès aux tabourets d'un autre jeu" };
    if ((l.dealerOwner[i] ?? 0) > 0 && !reach[i]) return { ok: false, reason: "Ça couperait l'accès à la place d'un croupier" };
  }
  return { ok: true };
}

/** Cherche un emplacement valide, le plus proche possible de la case visée. */
export function findPlacement(
  content: Content,
  room: Room,
  equipment: readonly PlacedEquipment[],
  defId: string,
  near: Cell,
  preferRot: Rot = 0,
  ignoreUid = 0,
  onlyPreferredRot = false,
): Candidate | null {
  const def = content.equipment[defId];
  if (!def) return null;
  const v = room.venue;
  const owned = ownedMask(room);
  const options: { c: Candidate; d: number }[] = [];
  const rots: Rot[] = onlyPreferredRot ? [preferRot] : [preferRot, ...([0, 1, 2, 3] as Rot[]).filter((r) => r !== preferRot)];
  for (const rot of rots) {
    const [w, h] = rotatedSize(def, rot);
    for (let y = 0; y <= v.hauteur - h; y++)
      for (let x = 0; x <= v.largeur - w; x++) {
        if (!owned[y * v.largeur + x]) continue;
        const cx = x + w / 2 - 0.5;
        const cy = y + h / 2 - 0.5;
        const d = Math.hypot(cx - near[0], cy - near[1]) + (rot === preferRot ? 0 : 0.75);
        options.push({ c: { defId, x, y, rot }, d });
      }
  }
  options.sort((a, b) => a.d - b.d);
  for (const o of options) if (canPlace(content, room, equipment, o.c, ignoreUid).ok) return o.c;
  return null;
}

/** Part de la surface aménageable occupée (équipements, tabourets, places de croupier ; allées exclues). */
export function fillRatio(content: Content, room: Room, equipment: readonly PlacedEquipment[]): number {
  const l = buildLayout(room, content, equipment);
  let usable = 0;
  let used = 0;
  for (let i = 0; i < l.w * l.h; i++) {
    if (!l.owned[i] || l.aisle[i]) continue;
    usable++;
    if (l.blocked[i] || l.seatOwner[i] || l.dealerOwner[i]) used++;
  }
  return usable ? used / usable : 0;
}

// ---------- Chemins (A*, 8 directions sans couper les coins) ----------

export function findPath(l: Layout, from: Cell, to: Cell): Cell[] | null {
  if (!isWalkable(l, to[0], to[1])) return null;
  const W = l.w;
  const start = from[1] * W + from[0];
  const goal = to[1] * W + to[0];
  if (start === goal) return [];
  const g = new Float64Array(W * l.h).fill(Infinity);
  const came = new Int32Array(W * l.h).fill(-1);
  const closed = new Uint8Array(W * l.h);
  const h = (i: number) => {
    const dx = Math.abs((i % W) - to[0]);
    const dy = Math.abs(Math.floor(i / W) - to[1]);
    return Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy);
  };
  g[start] = 0;
  const open: { i: number; f: number }[] = [{ i: start, f: h(start) }];
  while (open.length) {
    let best = 0;
    for (let k = 1; k < open.length; k++) if (open[k]!.f < open[best]!.f) best = k;
    const { i } = open.splice(best, 1)[0]!;
    if (i === goal) break;
    if (closed[i]) continue;
    closed[i] = 1;
    const x = i % W;
    const y = (i - x) / W;
    for (const [dx, dy] of DIR8) {
      const nx = x + dx;
      const ny = y + dy;
      if (!isWalkable(l, nx, ny)) continue;
      if (dx && dy && (!isWalkable(l, x + dx, y) || !isWalkable(l, x, y + dy))) continue;
      const ni = ny * W + nx;
      const ng = g[i]! + (dx && dy ? Math.SQRT2 : 1);
      if (ng < g[ni]!) {
        g[ni] = ng;
        came[ni] = i;
        open.push({ i: ni, f: ng + h(ni) });
      }
    }
  }
  if (came[goal] === -1) return null;
  const path: Cell[] = [];
  for (let i = goal; i !== start; i = came[i]!) path.push([i % W, Math.floor(i / W)]);
  return path.reverse();
}

/** Chemin jusqu'à un tabouret : on marche jusqu'à une case voisine libre, puis on s'assoit. */
export function pathToSeat(l: Layout, from: Cell, seat: Cell): Cell[] | null {
  let best: Cell[] | null = null;
  for (const a of seatApproaches(l, seat)) {
    const p = findPath(l, from, a);
    if (p && (!best || p.length < best.length)) best = p;
  }
  return best ? [...best, seat] : null;
}

/** Case libre accessible la plus proche (pour remettre quelqu'un coincé). */
export function nearestWalkable(l: Layout, x: number, y: number): Cell {
  const cx = Math.floor(x);
  const cy = Math.floor(y);
  let best: Cell = l.entrance;
  let bd = Infinity;
  const reach = reachableFrom(l, l.entrance);
  for (let j = 0; j < l.h; j++)
    for (let i = 0; i < l.w; i++) {
      if (!reach[j * l.w + i]) continue;
      const d = (i - cx) ** 2 + (j - cy) ** 2;
      if (d < bd) {
        bd = d;
        best = [i, j];
      }
    }
  return best;
}

// ---------- Déplacement du patron avec collisions ----------

export function collides(l: Layout, x: number, y: number, r: number): boolean {
  for (const [ox, oy] of [[-r, -r], [r, -r], [-r, r], [r, r]] as const) {
    if (!isWalkable(l, Math.floor(x + ox), Math.floor(y + oy))) return true;
  }
  return false;
}

export function moveWithCollision(l: Layout, pos: { x: number; y: number }, dx: number, dy: number, r = 0.3): { x: number; y: number } {
  let { x, y } = pos;
  if (dx && !collides(l, x + dx, y, r)) x += dx;
  if (dy && !collides(l, x, y + dy, r)) y += dy;
  return { x, y };
}
