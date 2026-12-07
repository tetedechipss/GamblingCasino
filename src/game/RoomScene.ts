// Affichage de la salle : décor, équipements, personnages, bulles, aménagement, caméra.
// Lit l'état de la simulation et ne décide de rien : toutes les règles sont dans src/sim/.
import Phaser from 'phaser';
import type { Session } from '../app/session.ts';
import { formatMoney } from '../sim/format.ts';
import { pileCap, REACH, distanceTo } from '../sim/game.ts';
import { footprintCells, rotatedSize, seatCells } from '../sim/grid.ts';
import type { EquipmentDef, PlacedEquipment, Rot, SimEvent } from '../sim/types.ts';
import type { Controls } from './controls.ts';
import { sfx, vibrate } from './sfx.ts';

const T = 32;
const BASE = import.meta.env.BASE_URL;
const PLAYER_SPEED = 3.6; // cases par seconde
const FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';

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
  sig: string;
}

export class RoomScene extends Phaser.Scene {
  private session: Session;
  private controls: Controls;
  private ox = T;
  private oy = 2 * T;
  private zoomLevel = 1;
  private cssToWorld = 1;
  private chars = new Map<string, CharView>();
  private eqs = new Map<number, EqView>();
  private charTex = new Map<string, { key: string; mode: CharMode }>();
  private failed = new Set<string>();
  private overlay!: Phaser.GameObjects.Graphics;
  private ghost!: Phaser.GameObjects.Image;
  private player!: CharView;
  private glows: Phaser.GameObjects.Image[] = [];
  private pendingEvents: SimEvent[] = [];
  private camX = 0;
  private camY = 0;
  private camReady = false;

  constructor(session: Session, controls: Controls) {
    super('room');
    this.session = session;
    this.controls = controls;
  }

  // ---------- Chargement ----------

  preload(): void {
    const c = this.session.content;
    this.load.on(Phaser.Loader.Events.FILE_LOAD_ERROR, (file: Phaser.Loader.File) => this.failed.add(file.key));
    for (const f of ['floor_0', 'floor_1', 'floor_2', 'wall_brick', 'wall_top', 'wall_top_edge', 'doorway', 'pipe_h', 'pipe_v', 'bulb'])
      this.load.image(f, `${BASE}assets/tiles/${f}.png`);
    for (const f of ['shadow', 'coin', 'pile_1', 'pile_2', 'pile_3']) this.load.image(f, `${BASE}assets/fx/${f}.png`);
    for (const f of ['patron', 'caissier', 'fallback']) this.load.image(`char:${f}`, `${BASE}assets/characters/${f}.png`);
    for (const def of Object.values(c.equipment))
      for (const file of def.imagesParRotation ?? (def.image ? [def.image] : [])) this.load.image(`eq:${file}`, `${BASE}assets/equipment/${file}`);
    for (const npc of Object.values(c.npcs)) if (npc.sprite) this.load.image(`npc:${npc.id}`, npc.sprite);
  }

  create(): void {
    this.prepareCharacters();
    this.makeGlowTexture();
    this.buildRoom();
    this.overlay = this.add.graphics().setDepth(9000);
    this.ghost = this.add.image(0, 0, 'coin').setVisible(false).setDepth(9001).setAlpha(0.8);
    this.player = this.makeChar('patron', this.charTex.get('patron')!);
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
      ['caissier', 'char:caissier', 'Caissier'],
      ...Object.values(c.npcs).map((n) => [n.id, `npc:${n.id}`, `Client « ${n.id} »`] as [string, string, string]),
    ];
    for (const [id, key, label] of entries) this.charTex.set(id, this.checkCharTexture(key, label));
  }

  private checkCharTexture(key: string, label: string): { key: string; mode: CharMode } {
    const fallback = { key: 'char:fallback', mode: 'single' as CharMode };
    if (!this.textures.exists(key) || this.failed.has(key)) {
      if (key.startsWith('npc:')) this.warn(`${label} : sprite.png absent ou illisible, personnage de secours affiché.`);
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

  // ---------- Décor ----------

  private buildRoom(): void {
    const v = this.venue();
    const W = v.largeur;
    const H = v.hauteur;
    const { ox, oy } = this;
    this.cameras.main.setBackgroundColor(v.palette.fond);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const hsh = Math.abs((x * 73856093) ^ (y * 19349663)) % 10;
        const f = hsh < 7 ? 'floor_0' : hsh < 9 ? 'floor_1' : 'floor_2';
        this.add.image(ox + x * T, oy + y * T, f).setOrigin(0).setDepth(0);
      }
    // mur du fond (briques) et tuyaux
    for (let x = -1; x <= W; x++) {
      this.add.image(ox + x * T, oy - 2 * T, 'wall_brick').setOrigin(0).setDepth(1);
      this.add.image(ox + x * T, oy - T, 'wall_brick').setOrigin(0).setDepth(1);
      this.add.image(ox + x * T, oy - 2 * T - 6, 'wall_top').setOrigin(0).setDepth(1).setCrop(0, 26, 32, 6);
      this.add.image(ox + x * T, oy - 2 * T + 10, 'pipe_h').setOrigin(0).setDepth(2);
    }
    this.add.image(ox + 2 * T + 8, oy - 2 * T + 10, 'pipe_v').setOrigin(0).setDepth(2);
    this.add.image(ox + 2 * T + 8, oy - T + 10, 'pipe_v').setOrigin(0).setDepth(2);
    this.add.image(ox + (W - 2) * T + 12, oy - 2 * T + 10, 'pipe_v').setOrigin(0).setDepth(2);
    // murs latéraux
    for (let y = -2; y <= H; y++) {
      this.add.image(ox - T, oy + y * T, 'wall_top').setOrigin(0).setDepth(oy + (y + 1) * T);
      this.add.image(ox + W * T, oy + y * T, 'wall_top').setOrigin(0).setDepth(oy + (y + 1) * T);
    }
    // mur du bas avec la porte
    for (let x = 0; x < W; x++) {
      const key = x === v.entree ? 'doorway' : 'wall_top';
      this.add.image(ox + x * T, oy + H * T, key).setOrigin(0).setDepth(x === v.entree ? 0 : oy + H * T + 4);
    }
    // ampoules (l'une d'elles clignote)
    const bulbs = [Math.floor(W / 4), Math.floor(W / 2), Math.floor((3 * W) / 4)];
    bulbs.forEach((bx, i) => {
      const x = ox + bx * T + 16;
      this.add.image(x, oy - T - 4, 'bulb').setOrigin(0.5, 0).setDepth(3);
      const glow = this.add
        .image(x, oy + T * 1.2, 'glow')
        .setScale(2.2, 1.6)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setTint(Phaser.Display.Color.HexStringToColor(v.palette.lumiere).color)
        .setAlpha(0.35)
        .setDepth(5);
      glow.setData('flicker', i === 1);
      this.glows.push(glow);
    });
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
    let dragging = false;
    this.input.on(Phaser.Input.Events.POINTER_DOWN, (p: Phaser.Input.Pointer) => {
      const s = this.session;
      const b = s.build.get();
      const [cx, cy] = this.toCell(p.worldX, p.worldY);
      if (b.mode === 'place') {
        s.setGhostCell(cx, cy);
        dragging = true;
      } else if (b.mode === 'select') {
        s.select(s.equipmentAt(cx, cy));
      } else {
        const uid = s.equipmentAt(cx, cy);
        const e = uid !== null ? s.state.equipment.find((q) => q.uid === uid) : undefined;
        if (e && e.pile >= 0.5 && distanceTo(s.content, e, s.state.player.x, s.state.player.y) <= REACH + 0.6) s.collect(e.uid);
      }
    });
    this.input.on(Phaser.Input.Events.POINTER_MOVE, (p: Phaser.Input.Pointer) => {
      if (!dragging || !p.isDown) return;
      const [cx, cy] = this.toCell(p.worldX, p.worldY);
      this.session.setGhostCell(cx, cy);
    });
    this.input.on(Phaser.Input.Events.POINTER_UP, () => (dragging = false));
  }

  // ---------- Boucle ----------

  update(_time: number, deltaMs: number): void {
    const dt = deltaMs / 1000;
    const s = this.session;
    // Patron
    const dir = this.controls.direction();
    if (dir.dx || dir.dy) s.movePlayer(dir.dx * PLAYER_SPEED * dt, dir.dy * PLAYER_SPEED * dt);

    // Simulation
    const before = new Map<string, { x: number; y: number }>();
    for (const cl of s.state.clients) before.set(`c${cl.id}`, { x: cl.x, y: cl.y });
    for (const m of s.state.staff) before.set(`s${m.id}`, { x: m.x, y: m.y });
    const { alpha, stepped } = s.tick(dt);

    this.syncEquipment();
    this.syncCharacters(before, stepped, alpha);
    this.updatePlayer(dir, dt);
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
    for (const e of s.state.equipment) {
      seen.add(e.uid);
      const def = s.content.equipment[e.defId];
      if (!def) continue;
      let v = this.eqs.get(e.uid);
      if (!v) {
        const sprite = this.add.image(0, 0, '__DEFAULT');
        const pile = this.add.image(0, 0, 'pile_1').setVisible(false);
        const full = this.makeText('PLEIN !', 9, '#ff5a5a').setOrigin(0.5, 1).setVisible(false);
        v = { sprite, pile, full, sig: '' };
        this.eqs.set(e.uid, v);
      }
      const sig = `${e.x},${e.y},${e.rot}`;
      if (sig !== v.sig) {
        v.sig = sig;
        this.placeEquipmentSprite(v.sprite, def, e.x, e.y, e.rot);
      }
      const moving = b.mode === 'place' && b.movingUid === e.uid;
      const selected = b.mode === 'select' && b.selectedUid === e.uid;
      v.sprite.setAlpha(moving ? 0.25 : 1);
      if (selected) v.sprite.setTint(0xfff2a0);
      else v.sprite.clearTint();
      this.updatePile(v, e, def);
    }
    for (const [uid, v] of this.eqs)
      if (!seen.has(uid)) {
        v.sprite.destroy();
        v.pile.destroy();
        v.full.destroy();
        this.eqs.delete(uid);
      }
  }

  private updatePile(v: EqView, e: PlacedEquipment, def: EquipmentDef): void {
    const cap = pileCap(this.session.state, this.session.content, e);
    const ratio = cap > 0 ? e.pile / cap : 0;
    const visible = e.pile >= 0.5;
    v.pile.setVisible(visible);
    const [w] = rotatedSize(def, e.rot);
    const tl = this.toWorld(e.x, e.y);
    const isFull = ratio >= 0.999;
    const bob = isFull ? Math.round(Math.sin(this.time.now / 120) * 1.5) : 0;
    const top = def.imagesParRotation ? tl.y + T - (v.sprite.height - 4) : tl.y;
    v.pile
      .setTexture(ratio < 0.34 ? 'pile_1' : ratio < 0.8 ? 'pile_2' : 'pile_3')
      .setPosition(tl.x + (w * T) / 2, top + 2 + bob)
      .setOrigin(0.5, 1)
      .setDepth(v.sprite.depth + 1);
    if (isFull) v.pile.setTint(Math.floor(this.time.now / 250) % 2 ? 0xff8080 : 0xffffff);
    else v.pile.clearTint();
    v.full.setVisible(visible && isFull).setPosition(v.pile.x, v.pile.y - 16).setDepth(v.pile.depth + 1);
  }

  private makeChar(id: string, t: { key: string; mode: CharMode }): CharView {
    const shadow = this.add.image(0, 0, 'shadow').setOrigin(0.5, 0.5);
    const sprite = this.add.sprite(0, 0, t.key, t.mode === 'sheet' ? 'f0' : undefined).setOrigin(0.5, 1);
    void id;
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
        v = this.makeChar(texId, this.charTex.get(texId) ?? { key: 'char:fallback', mode: 'single' });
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
    for (const m of s.state.staff) update(`s${m.id}`, m.id, m.x, m.y, m.facing, m.path.length > 0, false);
    for (const [k, v] of this.chars)
      if (!seen.has(k)) {
        this.destroyChar(v);
        this.chars.delete(k);
      }
  }

  private poseChar(v: CharView, x: number, y: number, facing: number, moving: boolean, sitting: boolean, now: number): void {
    const w = this.toWorld(x, y);
    const feetY = w.y + 10;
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
    v.sprite.setPosition(Math.round(w.x), Math.round(feetY + dy)).setAngle(angle).setFlipX(facing < 0).setDepth(feetY);
    v.shadow.setPosition(Math.round(w.x), Math.round(feetY - 1)).setDepth(feetY - 0.5);
    if (v.bubble) {
      if (this.time.now > v.bubbleUntil) {
        v.bubble.destroy();
        v.bubble = null;
      } else v.bubble.setPosition(Math.round(w.x), Math.round(feetY - 34));
    }
  }

  private updatePlayer(dir: { dx: number; dy: number }, dt: number): void {
    const p = this.session.state.player;
    const moving = !!(dir.dx || dir.dy);
    const v = this.player;
    const facing = dir.dx < -0.1 ? -1 : dir.dx > 0.1 ? 1 : v.sprite.flipX ? -1 : 1;
    this.poseChar(v, p.x, p.y, facing, moving, false, this.time.now / 1000);
    void dt;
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
        if (!v) break;
        const byBoss = e.by === 'patron';
        this.floatText(`+${formatMoney(e.amount)}`, v.pile.x, v.pile.y - 10, byBoss ? '#ffe066' : '#a8f0a0');
        if (byBoss) {
          this.flyCoins(v.pile.x, v.pile.y - 6, Math.min(8, 2 + Math.floor(e.amount / 5)));
          sfx.coin();
          vibrate(15);
        }
        break;
      }
      case 'layout':
        sfx.place();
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
    this.tweens.add({ targets: t, y: y - 22, alpha: 0, duration: 1100, ease: 'Cubic.easeOut', onComplete: () => t.destroy() });
  }

  /** Pièces qui volent vers le compteur d'argent du bandeau. */
  private flyCoins(x: number, y: number, n: number): void {
    const el = document.querySelector('.hud-money');
    const cam = this.cameras.main;
    let tx = cam.worldView.x + 40;
    let ty = cam.worldView.y + 20;
    if (el) {
      const r = el.getBoundingClientRect();
      const dpr = (this.game.registry.get('dpr') as number) || 1;
      const wp = cam.getWorldPoint((r.left + r.width / 2) * dpr, (r.top + r.height / 2) * dpr);
      tx = wp.x;
      ty = wp.y;
    }
    for (let i = 0; i < n; i++) {
      const c = this.add.image(x + (Math.random() - 0.5) * 16, y + (Math.random() - 0.5) * 8, 'coin').setDepth(10002);
      this.tweens.add({
        targets: c,
        x: tx,
        y: ty,
        delay: i * 45,
        duration: 520,
        ease: 'Cubic.easeIn',
        onComplete: () => c.destroy(),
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
    // grille
    g.lineStyle(1, 0xffffff, 0.12);
    for (let x = 0; x <= v.largeur; x++) g.lineBetween(this.ox + x * T, this.oy, this.ox + x * T, this.oy + v.hauteur * T);
    for (let y = 0; y <= v.hauteur; y++) g.lineBetween(this.ox, this.oy + y * T, this.ox + v.largeur * T, this.oy + y * T);
    // allées obligatoires
    for (const [x, y] of [[v.entree, v.hauteur - 1], ...v.allees] as [number, number][]) {
      g.fillStyle(0xffd84a, 0.18);
      g.fillRect(this.ox + x * T, this.oy + y * T, T, T);
    }
    // places de chaque équipement
    for (const e of s.state.equipment) {
      const def = s.content.equipment[e.defId];
      if (!def || (b.mode === 'place' && b.movingUid === e.uid)) continue;
      g.fillStyle(0x8fd3ff, 0.35);
      for (const [x, y] of seatCells(def, e.x, e.y, e.rot)) g.fillCircle(this.ox + x * T + 16, this.oy + y * T + 16, 4);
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
    this.placeEquipmentSprite(this.ghost, def, b.x, b.y, b.rot);
    this.ghost.setVisible(true).setDepth(9001).setAlpha(0.8);
    if (b.check.ok) this.ghost.clearTint();
    else this.ghost.setTint(0xff8080);
  }

  private updateLights(): void {
    const t = this.time.now;
    for (const g of this.glows) {
      if (g.getData('flicker')) {
        const off = Math.sin(t / 700) > 0.93 || (Math.sin(t / 97) > 0.97 && Math.sin(t / 1300) > 0.3);
        g.setAlpha(off ? 0.05 : 0.33);
      } else g.setAlpha(0.3 + Math.sin(t / 900 + g.x) * 0.03);
    }
  }

  // ---------- Caméra ----------

  layoutCamera(): void {
    const H = this.scale.height;
    const dpr = (this.game.registry.get('dpr') as number) || 1;
    this.zoomLevel = Math.max(1, Math.floor(H / (T * 10.5)));
    this.cssToWorld = dpr / this.zoomLevel;
    this.cameras.main.setZoom(this.zoomLevel);
    this.camReady = false;
  }

  private updateCamera(dt: number): void {
    const cam = this.cameras.main;
    const v = this.venue();
    const roomW = (v.largeur + 2) * T;
    const roomTop = 0;
    const roomH = (v.hauteur + 3) * T;
    const vw = cam.width / cam.zoom;
    const vh = cam.height / cam.zoom;
    const hud = (56 * this.cssToWorld); // hauteur du bandeau, en unités du monde
    const p = this.toWorld(this.session.state.player.x, this.session.state.player.y);
    const follow = this.session.build.get().mode === 'off';
    let tx: number;
    let ty: number;
    if (roomW <= vw) tx = roomW / 2;
    else tx = Phaser.Math.Clamp(follow ? p.x : this.camX, vw / 2, roomW - vw / 2);
    if (roomH + hud <= vh) ty = roomTop + roomH / 2 - hud / 2;
    else ty = Phaser.Math.Clamp(follow ? p.y : this.camY, roomTop + vh / 2 - hud, roomH - vh / 2);
    if (!this.camReady) {
      this.camX = tx;
      this.camY = ty;
      this.camReady = true;
    } else {
      const k = 1 - Math.exp(-dt * 8);
      this.camX += (tx - this.camX) * k;
      this.camY += (ty - this.camY) * k;
    }
    cam.centerOn(Math.round(this.camX), Math.round(this.camY));
  }
}
