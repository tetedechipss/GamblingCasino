// Grille de la salle : zones possédées, placement, accès, chemins (A*), collisions du patron.
//
// Deux échelles :
//  - les cases du décor (32 px) : taille du lieu, caves voisines, porte, allées ; positions des personnages ;
//  - les petites cases (16 px, SUB × SUB par case du décor) : formes et placement des objets, chemins.
//
// Règles d'accès :
//  - on ne marche pas sur un objet (T), ni sur le tabouret d'une machine (P), ni sur la place d'un croupier (D) ;
//    seul le patron peut aller s'asseoir sur une place de croupier ;
//  - chaque place de client et de croupier doit avoir, juste à côté, une petite case libre accessible depuis l'entrée.
import type { Cell, Content, EquipmentDef, PlacedEquipment, Pt, Rot, VenueDef } from './types.ts';

/** Petites cases par case du décor (dans chaque direction). */
export const SUB = 2;
/** Distance max (petites cases) entre une place et la case d'où l'on s'y assoit. */
const APPROACH = 1.8;

export interface Room {
  venue: VenueDef;
  zones: readonly string[];
}

// ---------- Conversions ----------

/** Petite case qui contient un point (coordonnées en cases du décor). */
export function cellAt(x: number, y: number): Cell {
  return [Math.floor(x * SUB), Math.floor(y * SUB)];
}

/** Centre d'une petite case, en cases du décor. */
export function cellCenter(c: Cell): { x: number; y: number } {
  return { x: (c[0] + 0.5) / SUB, y: (c[1] + 0.5) / SUB };
}

/** Point en petites cases → cases du décor. */
export function ptToTile(p: Pt): { x: number; y: number } {
  return { x: p[0] / SUB, y: p[1] / SUB };
}

// ---------- Formes ----------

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

/** Même chose pour un point précis. */
export function rotatePoint(p: Pt, w: number, h: number, rot: Rot): Pt {
  let [x, y] = p;
  let bw = w;
  let bh = h;
  for (let i = 0; i < rot; i++) {
    [x, y] = [bh - y, x];
    [bw, bh] = [bh, bw];
  }
  return [x, y];
}

/** A : allée de l'objet — on y marche, mais rien d'autre ne s'y pose. */
export type CellKind = 'T' | 'D' | 'P' | 'A';

/** Forme et places d'un objet posé en (0, 0), calculées une fois par objet et par rotation (tout se décale ensuite). */
interface RelShape {
  cells: { cell: Cell; kind: CellKind }[];
  needs: { kind: Need['kind']; cells: Cell[] }[];
}
const relShapes = new WeakMap<EquipmentDef, RelShape[]>();

function relShape(def: EquipmentDef, rot: Rot): RelShape {
  let arr = relShapes.get(def);
  if (!arr) relShapes.set(def, (arr = []));
  const hit = arr[rot];
  if (hit) return hit;
  const cells: RelShape['cells'] = [];
  def.forme.forEach((row, j) =>
    [...row].forEach((ch, i) => {
      if (ch === '.') return;
      cells.push({ cell: rotateCell([i, j], def.largeur, def.hauteur, rot), kind: ch as CellKind });
    }),
  );
  const r: RelShape = { cells, needs: [] };
  arr[rot] = r;
  r.needs = seatPoints(def, 0, 0, rot).map((p) => ({ kind: 'place' as const, cells: approachCells(def, 0, 0, rot, p) }));
  const d = dealerPoint(def, 0, 0, rot);
  if (d) r.needs.push({ kind: 'croupier', cells: approachCells(def, 0, 0, rot, d) });
  if (def.boisson) r.needs.push({ kind: 'boisson', cells: drinkCells(def, 0, 0, rot) });
  if (def.scene || def.mariage) r.needs.push({ kind: 'scene', cells: publicCells(def, 0, 0, rot) });
  return r;
}

export function shapeCells(def: EquipmentDef, x: number, y: number, rot: Rot): { cell: Cell; kind: CellKind }[] {
  return relShape(def, rot).cells.map(({ cell, kind }) => ({ cell: [x + cell[0], y + cell[1]] as Cell, kind }));
}

/** Toutes les petites cases occupées par l'objet. */
export function footprintCells(def: EquipmentDef, x: number, y: number, rot: Rot): Cell[] {
  return shapeCells(def, x, y, rot).map((s) => s.cell);
}

/** Rectangle du meuble lui-même (cases T), en petites cases. Sert à dessiner l'image. */
export function bodyRect(def: EquipmentDef, x: number, y: number, rot: Rot): { x: number; y: number; w: number; h: number } {
  const cells = shapeCells(def, x, y, rot).filter((s) => s.kind === 'T');
  const xs = cells.map((s) => s.cell[0]);
  const ys = cells.map((s) => s.cell[1]);
  const x0 = Math.min(...xs);
  const y0 = Math.min(...ys);
  return { x: x0, y: y0, w: Math.max(...xs) - x0 + 1, h: Math.max(...ys) - y0 + 1 };
}

function placePoint(def: EquipmentDef, p: Pt, x: number, y: number, rot: Rot): Pt {
  const [rx, ry] = rotatePoint(p, def.largeur, def.hauteur, rot);
  return [x + rx, y + ry];
}

/** Où s'assoient les clients (petites cases). */
export function seatPoints(def: EquipmentDef, x: number, y: number, rot: Rot): Pt[] {
  return def.places.map((p) => placePoint(def, p, x, y, rot));
}

/** Où s'assoit le croupier (null pour les machines). */
export function dealerPoint(def: EquipmentDef, x: number, y: number, rot: Rot): Pt | null {
  return def.croupier ? placePoint(def, def.croupier, x, y, rot) : null;
}

/** Petites cases juste à côté de l'objet d'où l'on peut rejoindre ce point (les plus proches d'abord). */
export function approachCells(def: EquipmentDef, x: number, y: number, rot: Rot, p: Pt): Cell[] {
  const mine = new Set(footprintCells(def, x, y, rot).map(([a, b]) => `${a},${b}`));
  const out: { c: Cell; d: number }[] = [];
  const seen = new Set<string>();
  for (const k of mine) {
    const [a, b] = k.split(',').map(Number) as [number, number];
    for (const [dx, dy] of DIR4) {
      const n: Cell = [a + dx, b + dy];
      const key = `${n[0]},${n[1]}`;
      if (mine.has(key) || seen.has(key)) continue;
      seen.add(key);
      const d = Math.hypot(n[0] + 0.5 - p[0], n[1] + 0.5 - p[1]);
      if (d <= APPROACH) out.push({ c: n, d });
    }
  }
  return out.sort((u, v) => u.d - v.d).map((o) => o.c);
}

/**
 * Petites cases d'où l'on se sert à un coin boisson : les cases « A » de sa forme (devant le comptoir),
 * sinon celles qui touchent le meuble.
 */
export function drinkCells(def: EquipmentDef, x: number, y: number, rot: Rot): Cell[] {
  const shape = shapeCells(def, x, y, rot);
  const front = shape.filter((q) => q.kind === 'A').map((q) => q.cell);
  if (front.length) return front;
  const mine = new Set(shape.map((q) => `${q.cell[0]},${q.cell[1]}`));
  const out = new Map<string, Cell>();
  for (const { cell } of shape)
    for (const [dx, dy] of DIR4) {
      const n: Cell = [cell[0] + dx, cell[1] + dy];
      const key = `${n[0]},${n[1]}`;
      if (!mine.has(key)) out.set(key, n);
    }
  return [...out.values()];
}

/** Cases « A » d'une scène ou d'une zone de mariage : le public s'y tient, les mariés y passent. */
export function publicCells(def: EquipmentDef, x: number, y: number, rot: Rot): Cell[] {
  return shapeCells(def, x, y, rot)
    .filter((q) => q.kind === 'A')
    .map((q) => q.cell);
}

/** Le dos du meuble (le côté opposé à celui des clients) touche-t-il partout un mur ? */
export function againstWall(l: Layout, def: EquipmentDef, x: number, y: number, rot: Rot): boolean {
  // rot 0 : le dos est en haut ; puis à droite, en bas, à gauche
  const [dx, dy] = ([[0, -1], [1, 0], [0, 1], [-1, 0]] as const)[rot];
  const body = bodyRect(def, x, y, rot);
  for (let j = 0; j < body.h; j++)
    for (let i = 0; i < body.w; i++) {
      const edge = dx ? i === (dx > 0 ? body.w - 1 : 0) : j === (dy > 0 ? body.h - 1 : 0);
      if (edge && isOwned(l, body.x + i + dx, body.y + j + dy)) return false;
    }
  return true;
}

// ---------- Plan de la salle ----------

/** Une place (client ou croupier) qui doit rester accessible. */
export interface Need {
  uid: number;
  kind: 'place' | 'croupier' | 'boisson' | 'scene';
  cells: Cell[];
}

export interface Layout {
  /** Taille en petites cases. */
  w: number;
  h: number;
  owned: Uint8Array;
  /** uid de l'objet qui occupe la petite case (0 = libre, -1 = objet en cours de placement). */
  blocked: Int32Array;
  /** 1 si c'est une place de croupier (le patron peut s'y mettre). */
  dealer: Uint8Array;
  /** uid du tapis sur la petite case : il ne bloque rien. */
  sol: Int32Array;
  /** uid de l'objet dont l'allée passe ici : on y marche, mais rien ne s'y pose. */
  allee: Int32Array;
  aisle: Uint8Array;
  entrance: Cell;
  needs: Need[];
}

const DIR4: Cell[] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const DIR8: Cell[] = [...DIR4, [1, 1], [1, -1], [-1, 1], [-1, -1]];

export function inBounds(l: { w: number; h: number }, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < l.w && y < l.h;
}

/** Petite case d'entrée (juste à l'intérieur de la porte). */
export function entranceCell(v: VenueDef): Cell {
  return [v.entree * SUB, v.hauteur * SUB - 1];
}

/** Petites cases possédées (1) ou non (0). */
export function ownedMask(room: Room): Uint8Array {
  const { venue: v } = room;
  const W = v.largeur * SUB;
  const m = new Uint8Array(W * v.hauteur * SUB);
  for (const z of v.zones) {
    if (!room.zones.includes(z.id)) continue;
    for (let y = z.y * SUB; y < (z.y + z.hauteur) * SUB; y++)
      for (let x = z.x * SUB; x < (z.x + z.largeur) * SUB; x++) if (x >= 0 && y >= 0 && x < W && y < v.hauteur * SUB) m[y * W + x] = 1;
  }
  return m;
}

function needsOf(def: EquipmentDef, uid: number, x: number, y: number, rot: Rot): Need[] {
  return relShape(def, rot).needs.map((n) => ({ uid, kind: n.kind, cells: n.cells.map(([a, b]) => [x + a, y + b] as Cell) }));
}

function stamp(l: Layout, def: EquipmentDef, uid: number, x: number, y: number, rot: Rot): void {
  if (def.couche) {
    for (const [cx, cy] of footprintCells(def, x, y, rot)) if (inBounds(l, cx, cy)) l.sol[cy * l.w + cx] = uid;
    return;
  }
  for (const { cell, kind } of shapeCells(def, x, y, rot)) {
    if (!inBounds(l, cell[0], cell[1])) continue;
    const i = cell[1] * l.w + cell[0];
    if (kind === 'A') {
      l.allee[i] = uid;
      continue;
    }
    l.blocked[i] = uid;
    if (kind === 'D') l.dealer[i] = 1;
  }
  l.needs.push(...needsOf(def, uid, x, y, rot));
}

export function buildLayout(room: Room, content: Content, equipment: readonly PlacedEquipment[]): Layout {
  const v = room.venue;
  const w = v.largeur * SUB;
  const h = v.hauteur * SUB;
  const l: Layout = {
    w,
    h,
    owned: ownedMask(room),
    blocked: new Int32Array(w * h),
    dealer: new Uint8Array(w * h),
    sol: new Int32Array(w * h),
    allee: new Int32Array(w * h),
    aisle: new Uint8Array(w * h),
    entrance: entranceCell(v),
    needs: [],
  };
  for (const [tx, ty] of [[v.entree, v.hauteur - 1] as Cell, ...v.allees])
    for (let j = 0; j < SUB; j++) for (let i = 0; i < SUB; i++) if (inBounds(l, tx * SUB + i, ty * SUB + j)) l.aisle[(ty * SUB + j) * w + tx * SUB + i] = 1;
  for (const e of equipment) {
    const def = content.equipment[e.defId];
    if (def) stamp(l, def, e.uid, e.x, e.y, e.rot);
  }
  return l;
}

export function isOwned(l: Layout, x: number, y: number): boolean {
  return inBounds(l, x, y) && l.owned[y * l.w + x] === 1;
}

/** Petite case où clients et employés peuvent marcher. */
export function isWalkable(l: Layout, x: number, y: number): boolean {
  return isOwned(l, x, y) && l.blocked[y * l.w + x] === 0;
}

/** Le patron peut en plus aller sur les places de croupier. */
export function isPatronFree(l: Layout, x: number, y: number): boolean {
  return isOwned(l, x, y) && (l.blocked[y * l.w + x] === 0 || l.dealer[y * l.w + x] === 1);
}

/** Petites cases accessibles à pied depuis une case de départ (parcours en largeur, 4 directions). */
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
  const others = ignoreUid ? equipment.filter((e) => e.uid !== ignoreUid) : equipment;
  return canPlaceOn(buildLayout(room, content, others), content, cand);
}

/**
 * Même vérification que canPlace, sur un plan déjà construit (qui n'est pas modifié) :
 * bien plus rapide quand on essaie beaucoup de places de suite.
 */
export function canPlaceOn(base: Layout, content: Content, cand: Candidate): PlacementCheck {
  const def = content.equipment[cand.defId];
  if (!def) return { ok: false, reason: 'Équipement inconnu' };
  if (!rotationPermise(def, cand.rot)) return { ok: false, reason: 'Tourne-le face à la salle ou sur le côté (pas de dos)' };
  const cells = footprintCells(def, cand.x, cand.y, cand.rot);
  for (const [x, y] of cells) if (!isOwned(base, x, y)) return { ok: false, reason: 'Ça dépasse de la salle' };
  // Tapis : ni meubles, ni allée, ni accès ne les gênent ; seuls deux tapis ne se superposent pas.
  if (def.couche) {
    if (cells.some(([x, y]) => base.sol[y * base.w + x] !== 0)) return { ok: false, reason: 'Il y a déjà un tapis ici' };
    return { ok: true };
  }
  for (const [x, y] of cells) {
    const i = y * base.w + x;
    if (base.aisle[i]) return { ok: false, reason: "Ça tomberait dans l'allée de l'entrée" };
    if (base.blocked[i] || base.allee[i]) return { ok: false, reason: 'Ça serait sur un autre équipement' };
  }
  if (def.mur && !againstWall(base, def, cand.x, cand.y, cand.rot)) return { ok: false, reason: 'Mets-le dos à un mur (essaie de le pivoter)' };
  // On pose l'objet (sur une copie), puis on vérifie que chaque place reste atteignable depuis l'entrée.
  const l: Layout = { ...base, blocked: base.blocked.slice(), allee: base.allee.slice(), dealer: base.dealer.slice(), needs: base.needs.slice() };
  const before = l.needs.length;
  stamp(l, def, -1, cand.x, cand.y, cand.rot);
  const reach = reachableFrom(l, l.entrance);
  const ok = (n: Need) => n.cells.some(([x, y]) => inBounds(l, x, y) && reach[y * l.w + x] === 1);
  const NEUF = {
    place: 'Les clients ne pourraient pas atteindre une place',
    croupier: 'Le croupier ne pourrait pas atteindre sa place',
    boisson: 'Personne ne pourrait venir s’y servir',
    scene: 'Le public ne pourrait pas venir devant',
  };
  const ANCIEN = {
    place: "Ça couperait l'accès aux places d'un autre jeu",
    croupier: "Ça couperait l'accès à la place d'un croupier",
    boisson: "Ça couperait l'accès aux boissons",
    scene: "Ça couperait l'accès au public de la scène",
  };
  // Chaque place de croupier, de boisson ou de scène doit être atteignable. Les places de clients, non : un côté collé au mur
  // n'est pas un problème tant qu'au moins une place reste accessible (les autres restent simplement vides).
  const neufs = l.needs.slice(before);
  for (const n of neufs) if (n.kind !== 'place' && !ok(n)) return { ok: false, reason: NEUF[n.kind] };
  const places = neufs.filter((n) => n.kind === 'place');
  if (places.length && !places.some(ok)) return { ok: false, reason: NEUF.place };
  // un accès déjà bouché avant (ancienne sauvegarde) n'empêche pas de poser autre chose
  let avant: Uint8Array | null = null;
  const bouche = (n: Need) => !n.cells.some(([x, y]) => inBounds(l, x, y) && (avant ??= reachableFrom(base, base.entrance))[y * l.w + x] === 1);
  for (const n of l.needs.slice(0, before)) if (!ok(n) && !bouche(n)) return { ok: false, reason: ANCIEN[n.kind] };
  return { ok: true };
}

/** Cherche un emplacement valide, le plus proche possible de la petite case visée. */
/**
 * Cette orientation est-elle permise ? Les tables de jeu se posent toujours de face (jamais tournées) ;
 * les scènes et la zone de mariage ne se tournent jamais dos à la salle.
 */
export function rotationPermise(def: EquipmentDef, rot: Rot): boolean {
  if (def.categorie === 'table') return rot === 0;
  return !(def.sansDos && rot === 2);
}

/** Cet objet peut-il être pivoté ? (Pas les tables de jeu : elles restent de face.) */
export function peutPivoter(def: EquipmentDef): boolean {
  return ([1, 2, 3] as Rot[]).some((r) => rotationPermise(def, r));
}

/** Orientation suivante (un quart de tour), en sautant celles qui ne sont pas permises. */
export function rotationSuivante(def: EquipmentDef, rot: Rot): Rot {
  let r = rot;
  do r = ((r + 1) % 4) as Rot;
  while (!rotationPermise(def, r) && r !== rot);
  return r;
}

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
  const W = v.largeur * SUB;
  const H = v.hauteur * SUB;
  const owned = ownedMask(room);
  const options: { c: Candidate; d: number }[] = [];
  const rots: Rot[] = (onlyPreferredRot ? [preferRot] : [preferRot, ...([0, 1, 2, 3] as Rot[]).filter((r) => r !== preferRot)]).filter((r) => rotationPermise(def, r));
  for (const rot of rots) {
    const [w, h] = rotatedSize(def, rot);
    for (let y = 0; y <= H - h; y++)
      for (let x = 0; x <= W - w; x++) {
        if (!owned[y * W + x] && !owned[(y + h - 1) * W + x + w - 1]) continue;
        const cx = x + w / 2;
        const cy = y + h / 2;
        const d = Math.hypot(cx - near[0] - 0.5, cy - near[1] - 0.5) + (rot === preferRot ? 0 : 1.5);
        options.push({ c: { defId, x, y, rot }, d });
      }
  }
  options.sort((a, b) => a.d - b.d);
  for (const o of options) if (canPlace(content, room, equipment, o.c, ignoreUid).ok) return o.c;
  return null;
}

/** Part de la surface aménageable occupée par les objets (allées exclues). */
export function fillRatio(content: Content, room: Room, equipment: readonly PlacedEquipment[]): number {
  const l = buildLayout(room, content, equipment);
  let usable = 0;
  let used = 0;
  for (let i = 0; i < l.w * l.h; i++) {
    if (!l.owned[i] || l.aisle[i]) continue;
    usable++;
    if (l.blocked[i]) used++;
  }
  return usable ? used / usable : 0;
}

// ---------- Chemins (A*, 8 directions sans couper les coins, en petites cases) ----------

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
  // file de priorité (tas binaire)
  const heap: { i: number; f: number }[] = [];
  const push = (n: { i: number; f: number }) => {
    heap.push(n);
    let k = heap.length - 1;
    while (k > 0) {
      const p = (k - 1) >> 1;
      if (heap[p]!.f <= heap[k]!.f) break;
      [heap[p], heap[k]] = [heap[k]!, heap[p]!];
      k = p;
    }
  };
  const pop = () => {
    const top = heap[0]!;
    const last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      let k = 0;
      for (;;) {
        const a = 2 * k + 1;
        const b = a + 1;
        let m = k;
        if (a < heap.length && heap[a]!.f < heap[m]!.f) m = a;
        if (b < heap.length && heap[b]!.f < heap[m]!.f) m = b;
        if (m === k) break;
        [heap[m], heap[k]] = [heap[k]!, heap[m]!];
        k = m;
      }
    }
    return top;
  };
  push({ i: start, f: h(start) });
  while (heap.length) {
    const { i } = pop();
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
        push({ i: ni, f: ng + h(ni) });
      }
    }
  }
  if (came[goal] === -1) return null;
  const path: Cell[] = [];
  for (let i = goal; i !== start; i = came[i]!) path.push([i % W, Math.floor(i / W)]);
  return path.reverse();
}

/** Le plus court chemin vers l'une des cases visées. */
export function pathToAny(l: Layout, from: Cell, targets: readonly Cell[]): Cell[] | null {
  let best: Cell[] | null = null;
  for (const t of targets) {
    const p = findPath(l, from, t);
    if (p && (!best || p.length < best.length)) best = p;
  }
  return best;
}

/** Petite case libre accessible la plus proche d'un point (en cases du décor), pour remettre quelqu'un coincé. */
export function nearestWalkable(l: Layout, x: number, y: number): Cell {
  const [cx, cy] = cellAt(x, y);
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

// ---------- Déplacement du patron avec collisions (positions en cases du décor) ----------

/** Rayon du patron : assez fin pour passer entre deux objets séparés d'une petite case. */
export const PATRON_RADIUS = 0.22;

export function collides(l: Layout, x: number, y: number, r = PATRON_RADIUS): boolean {
  for (const [ox, oy] of [[-r, -r], [r, -r], [-r, r], [r, r]] as const) {
    const [cx, cy] = cellAt(x + ox, y + oy);
    if (!isPatronFree(l, cx, cy)) return true;
  }
  return false;
}

/** Jusqu'où (en cases du décor) le patron est poussé de côté pour entrer dans un passage étroit s'il n'est qu'à moitié en face. */
const GLISSE = 0.4;
/** Finesse de la recherche du passage (en cases du décor). */
const GLISSE_PAS = 0.01;

/**
 * Le plus proche endroit où le patron ne touche rien (autour de x, y), ou null si rien n'est libre à moins d'une case.
 * Sert à dégager le patron quand un meuble vient d'être posé sur lui ou contre lui.
 */
export function libreProche(l: Layout, x: number, y: number, r = PATRON_RADIUS): { x: number; y: number } | null {
  if (!collides(l, x, y, r)) return { x, y };
  let best: { x: number; y: number } | null = null;
  let bd = Infinity;
  for (let k = 1; k <= 24; k++) {
    const d = k * 0.05;
    if (best && d > bd) break;
    for (let a = -k; a <= k; a++) {
      for (const [px, py] of [[a * 0.05, -d], [a * 0.05, d], [-d, a * 0.05], [d, a * 0.05]] as const) {
        const q = Math.hypot(px, py);
        if (q < bd && !collides(l, x + px, y + py, r)) {
          bd = q;
          best = { x: x + px, y: y + py };
        }
      }
    }
  }
  return best;
}

/**
 * Un pas dans une seule direction (dx ou dy). Si le passage est étroit et que le patron n'est qu'en partie en face,
 * il glisse de côté jusqu'à être bien aligné, puis avance : pas besoin d'être pile au milieu.
 */
function pas(l: Layout, pos: { x: number; y: number }, dx: number, dy: number, r: number): { x: number; y: number } {
  const { x, y } = pos;
  if (!collides(l, x + dx, y + dy, r)) return { x: x + dx, y: y + dy };
  const p = Math.abs(dx || dy);
  if (!p) return pos;
  for (let k = 1; k * GLISSE_PAS <= GLISSE; k++) {
    for (const sg of [1, -1]) {
      const o = sg * k * GLISSE_PAS;
      const ox = dx ? 0 : o;
      const oy = dx ? o : 0;
      // bien aligné à cette distance : on peut y être, et avancer de là
      if (collides(l, x + ox, y + oy, r) || collides(l, x + ox + dx, y + oy + dy, r)) continue;
      if (p >= Math.abs(o)) return { x: x + ox + dx, y: y + oy + dy };
      const gx = x + (dx ? 0 : sg * p);
      const gy = y + (dx ? sg * p : 0);
      if (!collides(l, gx, gy, r)) return { x: gx, y: gy };
    }
  }
  return pos;
}

export function moveWithCollision(l: Layout, pos: { x: number; y: number }, dx: number, dy: number, r = PATRON_RADIUS): { x: number; y: number } {
  // pris dans un meuble (posé sur lui ou contre lui) : il se dégage vers l'endroit libre le plus proche, quoi qu'il arrive
  if (collides(l, pos.x, pos.y, r)) {
    const out = libreProche(l, pos.x, pos.y, r);
    if (!out) return pos;
    const d = Math.hypot(out.x - pos.x, out.y - pos.y);
    const p = Math.max(Math.hypot(dx, dy), 0.05);
    return d <= p ? out : { x: pos.x + ((out.x - pos.x) / d) * p, y: pos.y + ((out.y - pos.y) / d) * p };
  }
  let q = pos;
  if (dx) q = pas(l, q, dx, 0, r);
  if (dy) q = pas(l, q, 0, dy, r);
  return q;
}
