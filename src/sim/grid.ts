// Grille de la salle : placement, accès, chemins (A*), collisions du patron.
import type { Cell, Content, EquipmentDef, PlacedEquipment, Rot, VenueDef } from './types.ts';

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

export function seatCells(def: EquipmentDef, x: number, y: number, rot: Rot): Cell[] {
  return def.places.map((p) => {
    const [rx, ry] = rotateCell(p, def.largeur, def.hauteur, rot);
    return [x + rx, y + ry] as Cell;
  });
}

export interface Layout {
  w: number;
  h: number;
  /** uid de l'équipement qui occupe la case (0 = libre). */
  blocked: Int32Array;
  /** uid de l'équipement dont c'est une place (0 = aucune). */
  seatOwner: Int32Array;
  aisle: Uint8Array;
  entrance: Cell;
}

export function inBounds(l: { w: number; h: number }, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < l.w && y < l.h;
}

export function entranceCell(v: VenueDef): Cell {
  return [v.entree, v.hauteur - 1];
}

export function buildLayout(venue: VenueDef, content: Content, equipment: readonly PlacedEquipment[]): Layout {
  const w = venue.largeur;
  const h = venue.hauteur;
  const l: Layout = {
    w,
    h,
    blocked: new Int32Array(w * h),
    seatOwner: new Int32Array(w * h),
    aisle: new Uint8Array(w * h),
    entrance: entranceCell(venue),
  };
  for (const [x, y] of [entranceCell(venue), ...venue.allees]) if (inBounds(l, x, y)) l.aisle[y * w + x] = 1;
  for (const e of equipment) {
    const def = content.equipment[e.defId];
    if (!def) continue;
    for (const [x, y] of footprintCells(def, e.x, e.y, e.rot)) if (inBounds(l, x, y)) l.blocked[y * w + x] = e.uid;
    for (const [x, y] of seatCells(def, e.x, e.y, e.rot)) if (inBounds(l, x, y)) l.seatOwner[y * w + x] = e.uid;
  }
  return l;
}

export function isWalkable(l: Layout, x: number, y: number): boolean {
  return inBounds(l, x, y) && l.blocked[y * l.w + x] === 0;
}

/** Cases accessibles à pied depuis une case de départ (parcours en largeur, 4 directions). */
export function reachableFrom(l: Layout, start: Cell): Uint8Array {
  const seen = new Uint8Array(l.w * l.h);
  if (!isWalkable(l, start[0], start[1])) return seen;
  const queue: number[] = [start[1] * l.w + start[0]];
  seen[queue[0]!] = 1;
  while (queue.length) {
    const i = queue.shift()!;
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

const DIR4: Cell[] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const DIR8: Cell[] = [...DIR4, [1, 1], [1, -1], [-1, 1], [-1, -1]];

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
export function canPlace(
  content: Content,
  venue: VenueDef,
  equipment: readonly PlacedEquipment[],
  cand: Candidate,
  ignoreUid = 0,
): PlacementCheck {
  const def = content.equipment[cand.defId];
  if (!def) return { ok: false, reason: 'Équipement inconnu' };
  const others = equipment.filter((e) => e.uid !== ignoreUid);
  const l = buildLayout(venue, content, others);
  const foot = footprintCells(def, cand.x, cand.y, cand.rot);
  const seats = seatCells(def, cand.x, cand.y, cand.rot);
  for (const [x, y] of [...foot, ...seats]) if (!inBounds(l, x, y)) return { ok: false, reason: 'Ça dépasse de la salle' };
  for (const [x, y] of foot) {
    const i = y * l.w + x;
    if (l.aisle[i]) return { ok: false, reason: "Il faut laisser l'entrée libre" };
    if (l.blocked[i]) return { ok: false, reason: 'Ça chevauche un autre équipement' };
    if (l.seatOwner[i]) return { ok: false, reason: "Ça bloquerait la place d'un autre jeu" };
  }
  for (const [x, y] of seats) {
    const i = y * l.w + x;
    if (l.aisle[i]) return { ok: false, reason: "Une place tomberait dans l'allée" };
    if (l.blocked[i]) return { ok: false, reason: 'Une place est bloquée par un équipement' };
    if (l.seatOwner[i]) return { ok: false, reason: "Une place est déjà celle d'un autre jeu" };
  }
  // Toutes les places (anciennes et nouvelle) doivent rester accessibles depuis l'entrée.
  const tmpUid = -1;
  for (const [x, y] of foot) l.blocked[y * l.w + x] = tmpUid;
  const reach = reachableFrom(l, l.entrance);
  for (const [x, y] of seats) if (!reach[y * l.w + x]) return { ok: false, reason: 'Les clients ne pourraient pas atteindre ses places' };
  for (let i = 0; i < l.seatOwner.length; i++)
    if (l.seatOwner[i] && !reach[i]) return { ok: false, reason: "Ça couperait l'accès à un autre jeu" };
  return { ok: true };
}

/** Cherche un emplacement valide, le plus proche possible de la case visée. */
export function findPlacement(
  content: Content,
  venue: VenueDef,
  equipment: readonly PlacedEquipment[],
  defId: string,
  near: Cell = [Math.floor(venue.largeur / 2), Math.floor(venue.hauteur / 2)],
  preferRot: Rot = 0,
  ignoreUid = 0,
  onlyPreferredRot = false,
): Candidate | null {
  const def = content.equipment[defId];
  if (!def) return null;
  const options: { c: Candidate; d: number }[] = [];
  const rots: Rot[] = onlyPreferredRot ? [preferRot] : [preferRot, ...([0, 1, 2, 3] as Rot[]).filter((r) => r !== preferRot)];
  for (const rot of rots) {
    const [w, h] = rotatedSize(def, rot);
    for (let y = 0; y <= venue.hauteur - h; y++)
      for (let x = 0; x <= venue.largeur - w; x++) {
        const cx = x + w / 2 - 0.5;
        const cy = y + h / 2 - 0.5;
        const d = Math.hypot(cx - near[0], cy - near[1]) + (rot === preferRot ? 0 : 0.75);
        options.push({ c: { defId, x, y, rot }, d });
      }
  }
  options.sort((a, b) => a.d - b.d);
  for (const o of options) if (canPlace(content, venue, equipment, o.c, ignoreUid).ok) return o.c;
  return null;
}

/** Part de la surface aménageable couverte par les équipements et leurs places (allées exclues). */
export function fillRatio(content: Content, venue: VenueDef, equipment: readonly PlacedEquipment[]): number {
  const l = buildLayout(venue, content, equipment);
  let usable = 0;
  let used = 0;
  for (let i = 0; i < l.w * l.h; i++) {
    if (l.aisle[i]) continue;
    usable++;
    if (l.blocked[i] || l.seatOwner[i]) used++;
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

/** Case libre la plus proche (pour remettre quelqu'un coincé dans un meuble). */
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
    const cx = Math.floor(x + ox);
    const cy = Math.floor(y + oy);
    if (!isWalkable(l, cx, cy)) return true;
  }
  return false;
}

export function moveWithCollision(l: Layout, pos: { x: number; y: number }, dx: number, dy: number, r = 0.3): { x: number; y: number } {
  let { x, y } = pos;
  if (dx && !collides(l, x + dx, y, r)) x += dx;
  if (dy && !collides(l, x, y + dy, r)) y += dy;
  return { x, y };
}
