// Affichage de la salle : décor, équipements, personnages, bulles, aménagement, caméra.
// Lit l'état de la simulation et ne décide de rien : toutes les règles sont dans src/sim/.
import Phaser from 'phaser';
import type { Session } from '../app/session.ts';
import { formatMoney } from '../sim/format.ts';
import { dealerCellOf, dealtBy, pileCap, zoneAvailable } from '../sim/game.ts';
import { dealerCell, footprintCells, ownedMask, rotatedSize, seatCells } from '../sim/grid.ts';
import type { EquipmentDef, PlacedEquipment, Rot, SimEvent } from '../sim/types.ts';
import type { Controls } from './controls.ts';
import { sfx, vibrate } from './sfx.ts';

const T = 32;
const BASE = import.meta.env.BASE_URL;
const PLAYER_SPEED = 3.6; // cases par seconde
const FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';
/** Nombre de cases visibles en hauteur (plus petit = plus zoomé). */
const TILES_VISIBLE = 7;

type CharMode = 'single' | 'sheet';

interface CharView {
  sprite: Phaser.GameObjects.Sprite;
  shadow: Phaser.GameObjects.Image;
  tex: string;
  mode: CharMode;
  px: number;
  py: number;
  x: number;
  y: number;
  bubble: Phaser.GameObjects.Container | null;
  bubbleW: number;
  bubbleUntil: number;
  phase: number;
}

interface EqView {
  sprite: Phaser.GameObjects.Image;
  pile: Phaser.GameObjects.Image;
  full: Phaser.GameObjects.Text;
  noDealer: Phaser.GameObjects.Text;
  stools: Phaser.GameObjects.Image[];
  mat: Phaser.GameObjects.Image | null;
  sig: string;
}

export class RoomScene extends Phaser.Scene {
  private session: Session;
  private controls: Controls;
  private ox = T;
  private oy = T;
  private zoomLevel = 1;
  private cssToWorld = 1;
  private chars = new Map<string, CharView>();
  private eqs = new Map<number, EqView>();
  private charTex = new Map<string, { key: string; mode: CharMode }>();
  private failed = new Set<string>();
  private overlay!: Phaser.GameObjects.Graphics;
  private ghost!: Phaser.GameObjects.Image;
  private player!: CharView;
  private decor: Phaser.GameObjects.GameObject[] = [];
  private glows: Phaser.GameObjects.Image[] = [];
  private decorSig = '';
  private pendingEvents: SimEvent[] = [];
  private camX = 0;
  private camY = 0;
  private camReady = false;
  private wasBuilding = false;
  private panX = 0;
  private panY = 0;

  constructor(session: Session, controls: Controls) {
    super('room');
    this.session = session;
    this.controls = controls;
  }

  // ---------- Chargement ----------

  preload(): void {
    const c = this.session.content;
    this.load.on(Phaser.Loader.Events.FILE_LOAD_ERROR, (file: Phaser.Loader.File) => this.failed.add(file.key));
    for (const f of ['floor_0', 'floor_1', 'floor_2', 'wall_brick', 'wall_top', 'doorway', 'pipe_h', 'bulb', 'rock', 'dealer_mat', 'sale_sign'])
      this.load.image(f, `${BASE}assets/tiles/${f}.png`);
    for (const f of ['shadow', 'coin', 'pile_1', 'pile_2', 'pile_3']) this.load.image(f, `${BASE}assets/fx/${f}.png`);
    this.load.image('stool', `${BASE}assets/equipment/stool.png`);
    this.load.image('char:patron', `${BASE}assets/characters/patron.png`);
    this.load.image('char:fallback', `${BASE}assets/characters/fallback.png`);
    for (const s of Object.values(c.staff)) this.load.image(`char:${s.id}`, `${BASE}assets/characters/${s.image}`);
    for (const def of Object.values(c.equipment))
      for (const file of def.imagesParRotation ?? (def.image ? [def.image] : [])) this.load.image(`eq:${file}`, `${BASE}assets/equipment/${file}`);
    for (const npc of Object.values(c.npcs)) if (npc.sprite) this.load.image(`npc:${npc.id}`, npc.sprite);
  }

  create(): void {
    this.prepareCharacters();
    this.makeGlowTexture();
    this.overlay = this.add.graphics().setDepth(9000);
    this.ghost = this.add.image(0, 0, 'coin').setVisible(false).setDepth(9001).setAlpha(0.8);
    this.player = this.makeChar(this.charTex.get('patron')!);
    this.session.onEvents((ev) => this.pendingEvents.push(...ev));
    this.setupPointer();
    this.scale.on(Phaser.Scale.Events.RESIZE, () => this.layoutCamera());
    this.layoutCamera();
  }

  /** Vérifie chaque image de personnage : 32×32 (simple), 128×96 (planche), sinon personnage de secours. */
  private prepareCharacters(): void {
    const c = this.session.content;
    const entries: [string, string, string][] = [
      ['patron', 'char:patron', 'Patron'],
      ...Object.values(c.staff).map((s) => [s.id, `char:${s.id}`, s.nom] as [string, string, string]),
      ...Object.values(c.npcs).map((n) => [n.id, `npc:${n.id}`, `Client « ${n.id} »`] as [string, string, string]),
    ];
    for (const [id, key, label] of entries) this.charTex.set(id, this.checkCharTexture(key, label));
  }

  private checkCharTexture(key: string, label: string): { key: string; mode: CharMode } {
    const fallback = { key: 'char:fallback', mode: 'single' as CharMode };
    if (!this.textures.exists(key) || this.failed.has(key)) {
      this.warn(`${label} : image absente ou illisible, personnage de secours affiché.`);
      return fallback;
    }
    const tex = this.textures.get(key);
    const img = tex.getSourceImage() as HTMLImageElement;
    const w = img.width;
    const h = img.height;
    if (w === 32 && h === 32) return { key, mode: 'single' };
    if (w === 128 && h === 96) {
      for (let i = 0; i < 12; i++) tex.add(`f${i}`, 0, (i % 4) * 32, Math.floor(i / 4) * 32, 32, 32);
      const frames = (from: number) => [0, 1, 2, 3].map((k) => ({ key, frame: `f${from + k}` }));
      this.anims.create({ key: `${key}:idle`, frames: frames(0), frameRate: 3, repeat: -1 });
      this.anims.create({ key: `${key}:walk`, frames: frames(4), frameRate: 8, repeat: -1 });
      this.anims.create({ key: `${key}:sit`, frames: frames(8), frameRate: 4, repeat: -1 });
      return { key, mode: 'sheet' };
    }
    this.warn(`${label} : sprite.png fait ${w}×${h}. Il faut 32×32 (image simple) ou 128×96 (planche complète). Personnage de secours affiché.`);
    return fallback;
  }

  private warn(text: string): void {
    console.warn(text);
    if (import.meta.env.DEV) this.session.toast(text, 'erreur');
  }

  private makeGlowTexture(): void {
    const size = 160;
    const tex = this.textures.createCanvas('glow', size, size);
    if (!tex) return;
    const ctx = tex.getContext();
    // halo en anneaux (effet pixel art, pas de dégradé flou)
    for (let r = size / 2, k = 0; r > 4; r -= 10, k++) {
      ctx.fillStyle = `rgba(255,255,255,${0.05 + k * 0.025})`;
      ctx.beginPath();
      ctx.arc(size / 2, size / 2, r, 0, Math.PI * 2);
      ctx.fill();
    }
    tex.refresh();
  }

  // ---------- Décor (reconstruit quand une cave voisine est achetée) ----------

  private buildRoom(): void {
    for (const o of this.decor) o.destroy();
    this.decor = [];
    this.glows = [];
    const s = this.session;
    const v = this.venue();
    const W = v.largeur;
    const H = v.hauteur;
    const owned = ownedMask({ venue: v, zones: s.state.zones });
    const isOwned = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H && owned[y * W + x] === 1;
    const add = <O extends Phaser.GameObjects.GameObject>(o: O): O => {
      this.decor.push(o);
      return o;
    };
    this.cameras.main.setBackgroundColor(v.palette.fond);
    for (let y = -1; y <= H; y++)
      for (let x = -1; x <= W; x++) {
        const px = this.ox + x * T;
        const py = this.oy + y * T;
        if (isOwned(x, y)) {
          const hsh = Math.abs((x * 73856093) ^ (y * 19349663)) % 10;
          add(this.add.image(px, py, hsh < 7 ? 'floor_0' : hsh < 9 ? 'floor_1' : 'floor_2').setOrigin(0).setDepth(0));
        } else if (x === v.entree && y === H) {
          add(this.add.image(px, py, 'doorway').setOrigin(0).setDepth(0));
        } else if (isOwned(x, y + 1)) {
          // mur de briques face à la salle, avec tuyau et parfois une ampoule
          add(this.add.image(px, py, 'wall_brick').setOrigin(0).setDepth(1));
          add(this.add.image(px, py + 8, 'pipe_h').setOrigin(0).setDepth(2));
          if (Math.abs(x * 7 + y * 13) % 4 === 1) {
            add(this.add.image(px + 16, py + 4, 'bulb').setOrigin(0.5, 0).setDepth(3));
            const glow = add(
              this.add
                .image(px + 16, py + T * 1.6, 'glow')
                .setScale(1.3, 1)
                .setBlendMode(Phaser.BlendModes.ADD)
                .setTint(Phaser.Display.Color.HexStringToColor(v.palette.lumiere).color)
                .setAlpha(0.3)
                .setDepth(5),
            );
            glow.setData('flicker', Math.abs(x * 31 + y) % 3 === 0);
            this.glows.push(glow);
          }
        } else {
          add(this.add.image(px, py, y >= H || x < 0 || x >= W || y < 0 ? 'wall_top' : 'rock').setOrigin(0).setDepth(1));
        }
      }
    // Panneaux « À vendre » sur les caves voisines achetables
    for (const z of v.zones) {
      if (!zoneAvailable(s.state, s.content, z)) continue;
      // Case de la zone à deux cases de la salle (pour ne pas cacher le mur ni le patron), au plus près du centre.
      let best: [number, number] = [z.x, z.y];
      let bd = Infinity;
      const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
      for (let y = z.y; y < z.y + z.hauteur; y++)
        for (let x = z.x; x < z.x + z.largeur; x++) {
          const second = dirs.some(([dx, dy]) => isOwned(x + 2 * dx, y + 2 * dy) && !isOwned(x + dx, y + dy));
          const first = dirs.some(([dx, dy]) => isOwned(x + dx, y + dy));
          if (!second && !first) continue;
          const d = (second ? 0 : 100) + Math.abs(x + 0.5 - (z.x + z.largeur / 2)) + Math.abs(y + 0.5 - (z.y + z.hauteur / 2));
          if (d < bd) {
            bd = d;
            best = [x, y];
          }
        }
      const px = this.ox + best[0] * T + 16;
      const py = this.oy + best[1] * T + 30;
      add(this.add.image(px, py, 'sale_sign').setOrigin(0.5, 1).setDepth(py));
      add(
        this.makeText(`À vendre\n${formatMoney(z.prix)}`, 12, '#ffe066')
          .setAlign('center')
          .setOrigin(0.5, 1)
          .setPosition(px, py - 30)
          .setDepth(py + 1),
      );
    }
    this.decorSig = this.roomSig();
  }

  private roomSig(): string {
    return `${this.session.state.venueId}|${this.session.state.zones.join(',')}|${this.zoomLevel}`;
  }

  private venue() {
    return this.session.content.venues[this.session.state.venueId]!;
  }

  // ---------- Conversions ----------

  private toWorld(x: number, y: number): { x: number; y: number } {
    return { x: this.ox + x * T, y: this.oy + y * T };
  }

  private toCell(wx: number, wy: number): [number, number] {
    return [Math.floor((wx - this.ox) / T), Math.floor((wy - this.oy) / T)];
  }

  private texFor(def: EquipmentDef, rot: Rot): { key: string; angle: number } {
    if (def.imagesParRotation) return { key: `eq:${def.imagesParRotation[rot]}`, angle: 0 };
    return { key: `eq:${def.image}`, angle: rot * 90 };
  }

  private placeEquipmentSprite(img: Phaser.GameObjects.Image, def: EquipmentDef, x: number, y: number, rot: Rot): void {
    const { key, angle } = this.texFor(def, rot);
    const [w, h] = rotatedSize(def, rot);
    img.setTexture(key).setAngle(angle);
    const tl = this.toWorld(x, y);
    if (def.imagesParRotation) img.setOrigin(0.5, 1).setPosition(tl.x + (w * T) / 2, tl.y + h * T);
    else img.setOrigin(0.5, 0.5).setPosition(tl.x + (w * T) / 2, tl.y + (h * T) / 2);
    img.setDepth(tl.y + h * T);
  }

  // ---------- Entrée souris / tactile ----------

  private setupPointer(): void {
    let start: { x: number; y: number } | null = null;
    let dragGhost = false;
    let panning = false;
    let last = { x: 0, y: 0 };
    const threshold = () => 10 * ((this.game.registry.get('dpr') as number) || 1);
    this.input.on(Phaser.Input.Events.POINTER_DOWN, (p: Phaser.Input.Pointer) => {
      const b = this.session.build.get();
      if (b.mode === 'off') return;
      start = { x: p.x, y: p.y };
      last = { x: p.x, y: p.y };
      panning = false;
      dragGhost = false;
      if (b.mode === 'place') {
        const [cx, cy] = this.toCell(p.worldX, p.worldY);
        const def = this.session.content.equipment[b.defId];
        dragGhost = !!def && footprintCells(def, b.x, b.y, b.rot).some(([x, y]) => x === cx && y === cy);
      }
    });
    this.input.on(Phaser.Input.Events.POINTER_MOVE, (p: Phaser.Input.Pointer) => {
      if (!start || !p.isDown) return;
      if (dragGhost) {
        const [cx, cy] = this.toCell(p.worldX, p.worldY);
        this.session.setGhostCell(cx, cy);
        return;
      }
      if (!panning && Math.hypot(p.x - start.x, p.y - start.y) > threshold()) panning = true;
      if (panning) {
        this.panX -= (p.x - last.x) / this.zoomLevel;
        this.panY -= (p.y - last.y) / this.zoomLevel;
      }
      last = { x: p.x, y: p.y };
    });
    this.input.on(Phaser.Input.Events.POINTER_UP, (p: Phaser.Input.Pointer) => {
      const s = this.session;
      const b = s.build.get();
      if (start && !panning && !dragGhost) {
        // Simple toucher : déplacer le fantôme ou sélectionner un objet.
        const [cx, cy] = this.toCell(p.worldX, p.worldY);
        if (b.mode === 'place') s.setGhostCell(cx, cy);
        else if (b.mode === 'select') s.select(s.equipmentAt(cx, cy));
      }
      start = null;
      dragGhost = false;
      panning = false;
    });
  }

  // ---------- Boucle ----------

  update(_time: number, deltaMs: number): void {
    const dt = deltaMs / 1000;
    const s = this.session;
    if (this.decorSig !== this.roomSig()) this.buildRoom();
    // Patron
    const dir = this.controls.direction();
    if (dir.dx || dir.dy) s.movePlayer(dir.dx * PLAYER_SPEED * dt, dir.dy * PLAYER_SPEED * dt);

    // Simulation
    const before = new Map<string, { x: number; y: number }>();
    for (const cl of s.state.clients) before.set(`c${cl.id}`, { x: cl.x, y: cl.y });
    for (const m of s.state.staff) before.set(`s${m.uid}`, { x: m.x, y: m.y });
    const { alpha, stepped } = s.tick(dt);

    this.syncEquipment();
    this.syncCharacters(before, stepped, alpha);
    this.updatePlayer(dir);
    const ev = this.pendingEvents;
    this.pendingEvents = [];
    for (const e of ev) this.handleEvent(e);
    this.drawBuildOverlay();
    this.updateLights();
    this.updateCamera(dt);
  }

  private syncEquipment(): void {
    const s = this.session;
    const b = s.build.get();
    const seen = new Set<number>();
    const seated = new Set(s.state.clients.filter((q) => q.phase === 'joue' && q.seat).map((q) => q.seat!.uid));
    for (const e of s.state.equipment) {
      seen.add(e.uid);
      const def = s.content.equipment[e.defId];
      if (!def) continue;
      let v = this.eqs.get(e.uid);
      if (!v) {
        v = {
          sprite: this.add.image(0, 0, '__DEFAULT'),
          pile: this.add.image(0, 0, 'pile_1').setVisible(false),
          full: this.makeText('PLEIN !', 10, '#ff5a5a').setOrigin(0.5, 1).setVisible(false),
          noDealer: this.makeText('Pas de croupier !', 11, '#ffb84a').setOrigin(0.5, 1).setVisible(false),
          // Chaque place est un tabouret (on ne peut pas marcher dessus), machines comprises.
          stools: def.places.map(() => this.add.image(0, 0, 'stool').setOrigin(0.5, 1)),
          mat: def.croupier ? this.add.image(0, 0, 'dealer_mat').setOrigin(0).setDepth(0.5) : null,
          sig: '',
        };
        this.eqs.set(e.uid, v);
      }
      const sig = `${e.x},${e.y},${e.rot}`;
      if (sig !== v.sig) {
        v.sig = sig;
        this.placeEquipmentSprite(v.sprite, def, e.x, e.y, e.rot);
        seatCells(def, e.x, e.y, e.rot).forEach(([x, y], i) => {
          const w = this.toWorld(x, y);
          v.stools[i]?.setPosition(w.x + 16, w.y + T - 2).setDepth(w.y + T - 4);
        });
        const d = dealerCell(def, e.x, e.y, e.rot);
        if (d && v.mat) {
          const w = this.toWorld(d[0], d[1]);
          v.mat.setPosition(w.x, w.y);
        }
      }
      const moving = b.mode === 'place' && b.movingUid === e.uid;
      const selected = b.mode === 'select' && b.selectedUid === e.uid;
      const a = moving ? 0.25 : 1;
      v.sprite.setAlpha(a);
      for (const st of v.stools) st.setAlpha(a);
      if (selected) v.sprite.setTint(0xfff2a0);
      else v.sprite.clearTint();
      // Place du croupier : verte quand quelqu'un distribue, clignote quand des clients attendent.
      if (v.mat) {
        const dealt = dealtBy(s.state, s.content, e);
        const waiting = !dealt && seated.has(e.uid);
        v.mat.setAlpha(a);
        if (dealt) v.mat.setTint(0xa0ffb0);
        else if (waiting) v.mat.setTint(Math.floor(this.time.now / 300) % 2 ? 0xff9090 : 0xffffff);
        else v.mat.clearTint();
        v.noDealer
          .setVisible(waiting && b.mode === 'off')
          .setPosition(v.sprite.x, v.sprite.y - v.sprite.displayHeight / 2 - 4 + Math.sin(this.time.now / 200) * 2)
          .setDepth(9500);
      }
      this.updatePile(v, e, def);
    }
    for (const [uid, v] of this.eqs)
      if (!seen.has(uid)) {
        v.sprite.destroy();
        v.pile.destroy();
        v.full.destroy();
        v.noDealer.destroy();
        v.mat?.destroy();
        for (const st of v.stools) st.destroy();
        this.eqs.delete(uid);
      }
  }

  private updatePile(v: EqView, e: PlacedEquipment, def: EquipmentDef): void {
    const cap = pileCap(this.session.state, this.session.content, e);
    const ratio = cap > 0 ? e.pile / cap : 0;
    const visible = e.pile >= 0.5;
    v.pile.setVisible(visible);
    const [w, h] = rotatedSize(def, e.rot);
    const tl = this.toWorld(e.x, e.y);
    const isFull = ratio >= 0.999;
    const bob = isFull ? Math.round(Math.sin(this.time.now / 120) * 1.5) : 0;
    // Sur le plateau pour les tables, au-dessus pour les machines.
    const py = def.imagesParRotation ? tl.y + h * T - v.sprite.height + 6 : tl.y + (h * T) / 2 + 6;
    v.pile
      .setTexture(ratio < 0.34 ? 'pile_1' : ratio < 0.8 ? 'pile_2' : 'pile_3')
      .setPosition(tl.x + (w * T) / 2, py + bob)
      .setOrigin(0.5, 1)
      .setDepth(v.sprite.depth + 1);
    if (isFull) v.pile.setTint(Math.floor(this.time.now / 250) % 2 ? 0xff8080 : 0xffffff);
    else v.pile.clearTint();
    v.full.setVisible(visible && isFull).setPosition(v.pile.x, v.pile.y - 16).setDepth(9400);
  }

  private makeChar(t: { key: string; mode: CharMode }): CharView {
    const shadow = this.add.image(0, 0, 'shadow').setOrigin(0.5, 0.5);
    const sprite = this.add.sprite(0, 0, t.key, t.mode === 'sheet' ? 'f0' : undefined).setOrigin(0.5, 1);
    return { sprite, shadow, tex: t.key, mode: t.mode, px: 0, py: 0, x: 0, y: 0, bubble: null, bubbleW: 0, bubbleUntil: 0, phase: Math.random() * 10 };
  }

  private destroyChar(v: CharView): void {
    v.sprite.destroy();
    v.shadow.destroy();
    v.bubble?.destroy();
  }

  private syncCharacters(before: Map<string, { x: number; y: number }>, stepped: boolean, alpha: number): void {
    const s = this.session;
    const seen = new Set<string>();
    const now = this.time.now / 1000;
    const update = (k: string, texId: string, x: number, y: number, facing: number, moving: boolean, sitting: boolean) => {
      seen.add(k);
      let v = this.chars.get(k);
      if (!v) {
        v = this.makeChar(this.charTex.get(texId) ?? { key: 'char:fallback', mode: 'single' });
        v.px = v.x = x;
        v.py = v.y = y;
        this.chars.set(k, v);
      } else if (stepped) {
        const b = before.get(k);
        v.px = b?.x ?? v.x;
        v.py = b?.y ?? v.y;
        v.x = x;
        v.y = y;
      }
      const rx = v.px + (v.x - v.px) * Math.min(1, alpha);
      const ry = v.py + (v.y - v.py) * Math.min(1, alpha);
      this.poseChar(v, rx, ry, facing, moving, sitting, now);
    };
    for (const cl of s.state.clients) {
      const moving = cl.path.length > 0;
      update(`c${cl.id}`, cl.npcId, cl.x, cl.y, cl.facing, moving, cl.phase === 'joue');
    }
    for (const m of s.state.staff) update(`s${m.uid}`, m.id, m.x, m.y, m.facing, m.path.length > 0, false);
    for (const [k, v] of this.chars)
      if (!seen.has(k)) {
        this.destroyChar(v);
        this.chars.delete(k);
      }
  }

  private poseChar(v: CharView, x: number, y: number, facing: number, moving: boolean, sitting: boolean, now: number): void {
    const w = this.toWorld(x, y);
    // Assis sur un tabouret : un peu plus haut, juste devant le tabouret.
    const feetY = sitting ? w.y + 6 : w.y + 10;
    const depth = sitting ? w.y + 13 : feetY;
    let dy = 0;
    let angle = 0;
    if (v.mode === 'sheet') {
      const anim = `${v.tex}:${moving ? 'walk' : sitting ? 'sit' : 'idle'}`;
      if (v.sprite.anims.currentAnim?.key !== anim) v.sprite.play(anim);
    } else {
      // Image simple : le jeu l'anime lui-même (rebond, balancement).
      const t = now * (moving ? 11 : 3) + v.phase;
      if (moving) {
        dy = -Math.round(Math.abs(Math.sin(t)) * 2);
        angle = Math.sin(t) * 5;
      } else if (sitting) {
        dy = Math.round(Math.sin(t) * 0.6);
        angle = Math.sin(t * 0.7) * 2;
      } else dy = Math.sin(t) > 0.6 ? -1 : 0;
    }
    v.sprite.setPosition(Math.round(w.x), Math.round(feetY + dy)).setAngle(angle).setFlipX(facing < 0).setDepth(depth);
    v.shadow.setVisible(!sitting).setPosition(Math.round(w.x), Math.round(feetY - 1)).setDepth(depth - 0.5);
    if (v.bubble) {
      if (this.time.now > v.bubbleUntil) {
        v.bubble.destroy();
        v.bubble = null;
      } else v.bubble.setPosition(Math.round(w.x), Math.round(feetY - 34));
    }
  }

  private updatePlayer(dir: { dx: number; dy: number }): void {
    const s = this.session;
    const p = s.state.player;
    const moving = !!(dir.dx || dir.dy);
    const v = this.player;
    let facing = dir.dx < -0.1 ? -1 : dir.dx > 0.1 ? 1 : v.sprite.flipX ? -1 : 1;
    if (!moving) {
      // Derrière une table : il se tourne vers elle.
      for (const e of s.state.equipment) {
        const d = dealerCellOf(s.content, e);
        if (d && Math.hypot(p.x - d[0] - 0.5, p.y - d[1] - 0.5) < 0.7) {
          const def = s.content.equipment[e.defId]!;
          const cx = e.x + rotatedSize(def, e.rot)[0] / 2;
          if (Math.abs(cx - p.x) > 0.2) facing = cx > p.x ? 1 : -1;
        }
      }
    }
    this.poseChar(v, p.x, p.y, facing, moving, false, this.time.now / 1000);
  }

  // ---------- Événements visuels ----------

  private handleEvent(e: SimEvent): void {
    switch (e.type) {
      case 'say': {
        const v = this.chars.get(`c${e.clientId}`);
        if (v) this.showBubble(v, e.text, e.mood === 'colere');
        break;
      }
      case 'collect': {
        const v = this.eqs.get(e.uid);
        const target = e.by === 'patron' ? this.player : this.chars.get(`s${e.by}`);
        if (v && target) this.coinsTo(v.pile.x, v.pile.y - 4, target, e.amount, e.by === 'patron');
        break;
      }
      case 'layout':
        sfx.place();
        break;
      case 'zone':
        sfx.buy();
        this.cameras.main.shake(250, 0.004);
        break;
      default:
        break;
    }
  }

  private makeText(text: string, cssSize: number, color: string): Phaser.GameObjects.Text {
    return this.add
      .text(0, 0, text, {
        fontFamily: FONT,
        fontSize: `${Math.max(4, cssSize * this.cssToWorld)}px`,
        fontStyle: 'bold',
        color,
        stroke: '#1a1020',
        strokeThickness: Math.max(1, 3 * this.cssToWorld),
      })
      .setResolution(this.zoomLevel * 1.5);
  }

  private showBubble(v: CharView, text: string, angry: boolean): void {
    const k = this.cssToWorld;
    const label = this.add
      .text(0, 0, text, {
        fontFamily: FONT,
        fontSize: `${13 * k}px`,
        color: '#1a1020',
        align: 'center',
        wordWrap: { width: 150 * k },
      })
      .setOrigin(0.5, 1)
      .setResolution(this.zoomLevel * 1.5);
    const pad = 6 * k;
    const bw = label.width + pad * 2;
    const bh = label.height + pad * 2;
    // Pas de bulles qui se chevauchent : une réplique en colère remplace la voisine, une bavarde attend son tour.
    for (const o of this.chars.values()) {
      if (o === v || !o.bubble) continue;
      const near = Math.abs(o.sprite.x - v.sprite.x) < (bw + o.bubbleW) / 2 + 4 * k && Math.abs(o.sprite.y - v.sprite.y) < 60 * k;
      if (!near) continue;
      if (!angry) {
        label.destroy();
        return;
      }
      o.bubble.destroy();
      o.bubble = null;
    }
    v.bubble?.destroy();
    v.bubbleW = bw;
    const g = this.add.graphics();
    g.fillStyle(angry ? 0xffe0e0 : 0xfffbea, 1);
    g.lineStyle(Math.max(1, 2 * k), angry ? 0xc0303a : 0x1a1020, 1);
    g.fillRoundedRect(-bw / 2, -bh - 5 * k, bw, bh, 6 * k);
    g.strokeRoundedRect(-bw / 2, -bh - 5 * k, bw, bh, 6 * k);
    g.fillTriangle(-4 * k, -5.5 * k, 4 * k, -5.5 * k, 0, 0);
    label.setPosition(0, -5 * k - pad);
    v.bubble = this.add.container(0, 0, [g, label]).setDepth(10000);
    v.bubbleUntil = this.time.now + 2600 + text.length * 30;
  }

  private floatText(text: string, x: number, y: number, color: string): void {
    const t = this.makeText(text, 15, color).setOrigin(0.5, 1).setPosition(x, y).setDepth(10001);
    this.tweens.add({ targets: t, y: y - 18, alpha: 0, duration: 1100, ease: 'Cubic.easeOut', onComplete: () => t.destroy() });
  }

  /** Les pièces sautent une à une de la pile vers le personnage, puis « +X $ ». */
  private coinsTo(x: number, y: number, target: CharView, amount: number, byBoss: boolean): void {
    const n = Math.max(3, Math.min(12, Math.round(amount / 2)));
    let arrived = 0;
    for (let i = 0; i < n; i++) {
      const coin = this.add.image(x, y, 'coin').setDepth(9600).setVisible(false);
      const side = (Math.random() - 0.5) * 14;
      const hop = 16 + Math.random() * 10;
      const prog = { t: 0 };
      this.tweens.add({
        targets: prog,
        t: 1,
        delay: i * 70,
        duration: 420,
        ease: 'Sine.easeIn',
        onStart: () => coin.setVisible(true),
        onUpdate: () => {
          // la cible bouge peut-être : on la suit en direct
          const tx = target.sprite.x;
          const ty = target.sprite.y - 14;
          const t = prog.t;
          coin.setPosition(x + side * Math.sin(Math.PI * t) + (tx - x) * t, y + (ty - y) * t - Math.sin(Math.PI * t) * hop);
        },
        onComplete: () => {
          coin.destroy();
          arrived++;
          if (byBoss && arrived % 3 === 1) sfx.coin();
          if (arrived === n) {
            this.floatText(`+${formatMoney(amount)}`, target.sprite.x, target.sprite.y - 30, byBoss ? '#ffe066' : '#a8f0a0');
            if (byBoss) vibrate(12);
          }
        },
      });
    }
  }

  // ---------- Mode aménagement ----------

  private drawBuildOverlay(): void {
    const g = this.overlay;
    g.clear();
    const s = this.session;
    const b = s.build.get();
    if (b.mode === 'off') {
      this.ghost.setVisible(false);
      return;
    }
    const v = this.venue();
    const owned = ownedMask({ venue: v, zones: s.state.zones });
    // grille sur les zones possédées
    g.lineStyle(1, 0xffffff, 0.12);
    for (let y = 0; y < v.hauteur; y++)
      for (let x = 0; x < v.largeur; x++) if (owned[y * v.largeur + x]) g.strokeRect(this.ox + x * T, this.oy + y * T, T, T);
    // allées obligatoires
    for (const [x, y] of [[v.entree, v.hauteur - 1], ...v.allees] as [number, number][]) {
      g.fillStyle(0xffd84a, 0.18);
      g.fillRect(this.ox + x * T, this.oy + y * T, T, T);
    }
    for (const e of s.state.equipment) {
      const def = s.content.equipment[e.defId];
      if (!def || (b.mode === 'place' && b.movingUid === e.uid)) continue;
      if (b.mode === 'select' && b.selectedUid === e.uid) {
        g.lineStyle(2, 0xffe066, 1);
        const [w, h] = rotatedSize(def, e.rot);
        g.strokeRect(this.ox + e.x * T, this.oy + e.y * T, w * T, h * T);
      }
    }
    if (b.mode !== 'place') {
      this.ghost.setVisible(false);
      return;
    }
    const def = s.content.equipment[b.defId];
    if (!def) return;
    const color = b.check.ok ? 0x3ad870 : 0xff4a4a;
    g.fillStyle(color, 0.35);
    for (const [x, y] of footprintCells(def, b.x, b.y, b.rot)) g.fillRect(this.ox + x * T, this.oy + y * T, T, T);
    g.lineStyle(2, color, 0.9);
    for (const [x, y] of seatCells(def, b.x, b.y, b.rot)) {
      g.fillStyle(color, 0.2);
      g.fillRect(this.ox + x * T + 2, this.oy + y * T + 2, T - 4, T - 4);
      g.strokeCircle(this.ox + x * T + 16, this.oy + y * T + 16, 6);
    }
    const d = dealerCell(def, b.x, b.y, b.rot);
    if (d) {
      g.lineStyle(2, color, 0.9);
      g.strokeRect(this.ox + d[0] * T + 4, this.oy + d[1] * T + 4, T - 8, T - 8);
    }
    this.placeEquipmentSprite(this.ghost, def, b.x, b.y, b.rot);
    this.ghost.setVisible(true).setDepth(9001).setAlpha(0.8);
    if (b.check.ok) this.ghost.clearTint();
    else this.ghost.setTint(0xff8080);
  }

  private updateLights(): void {
    const t = this.time.now;
    for (const g of this.glows) {
      if (g.getData('flicker')) {
        const off = Math.sin(t / 700 + g.x) > 0.93 || (Math.sin(t / 97) > 0.97 && Math.sin(t / 1300 + g.x) > 0.3);
        g.setAlpha(off ? 0.04 : 0.28);
      } else g.setAlpha(0.27 + Math.sin(t / 900 + g.x) * 0.03);
    }
  }

  // ---------- Caméra ----------

  layoutCamera(): void {
    const building = this.session.build.get().mode !== 'off';
    const H = this.scale.height;
    const near = Math.max(1, Math.round(H / (T * TILES_VISIBLE)));
    // En aménagement, on recule d'un cran pour voir plus large.
    this.zoomLevel = building ? Math.max(1, near - 1) : near;
    const dpr = (this.game.registry.get('dpr') as number) || 1;
    this.cssToWorld = dpr / this.zoomLevel;
    this.cameras.main.setZoom(this.zoomLevel);
    this.camReady = false;
  }

  private updateCamera(dt: number): void {
    const cam = this.cameras.main;
    const v = this.venue();
    const building = this.session.build.get().mode !== 'off';
    if (building !== this.wasBuilding) {
      this.wasBuilding = building;
      this.panX = this.camX;
      this.panY = this.camY;
      this.layoutCamera();
      this.camReady = true;
    }
    if (building) {
      const pd = this.controls.panDirection();
      this.panX += pd.dx * 10 * T * dt;
      this.panY += pd.dy * 10 * T * dt;
    }
    const minX = this.ox - T;
    const maxX = this.ox + (v.largeur + 1) * T;
    const minY = this.oy - T;
    const maxY = this.oy + (v.hauteur + 1) * T;
    const vw = cam.width / cam.zoom;
    const vh = cam.height / cam.zoom;
    const hud = 56 * this.cssToWorld; // hauteur du bandeau, en unités du monde
    const p = this.toWorld(this.session.state.player.x, this.session.state.player.y);
    const wantX = building ? this.panX : p.x;
    const wantY = building ? this.panY : p.y - hud / 2;
    const clamp = (val: number, lo: number, hi: number, view: number) =>
      hi - lo <= view ? (lo + hi) / 2 : Phaser.Math.Clamp(val, lo + view / 2, hi - view / 2);
    const tx = clamp(wantX, minX, maxX, vw);
    const ty = clamp(wantY, minY - hud, maxY, vh);
    if (building) {
      this.panX = tx;
      this.panY = ty;
    }
    if (!this.camReady) {
      this.camX = tx;
      this.camY = ty;
      this.camReady = true;
    } else {
      const k = building ? 1 : 1 - Math.exp(-dt * 8);
      this.camX += (tx - this.camX) * k;
      this.camY += (ty - this.camY) * k;
    }
    cam.centerOn(Math.round(this.camX), Math.round(this.camY));
  }
}
