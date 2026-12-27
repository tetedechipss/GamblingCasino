// Affichage de la salle : décor, équipements, personnages, bulles, aménagement, caméra.
// Lit l'état de la simulation et ne décide de rien : toutes les règles sont dans src/sim/.
import Phaser from 'phaser';
import type { Session } from '../app/session.ts';
import { formatMoney } from '../sim/format.ts';
import { layoutBonuses, rectOf, type LayoutBonus } from '../sim/bonus.ts';
import { decoMult, dealtBy, isCheating, layoutBonusMap, patronDeals, pauseSpot, pileCap, seatPointsOf, tables, tenueOf, venueOf } from '../sim/game.ts';
import { bodyRect, dealerPoint, ownedMask, rotatedSize, seatPoints, shapeCells, SUB } from '../sim/grid.ts';
import type { Cell, EquipmentDef, PlacedEquipment, Pt, Rot, SimEvent, Client, PrioBulle } from '../sim/types.ts';
import { placesMariage } from '../sim/scene.ts';
import type { Controls } from './controls.ts';
import { sfx, vibrate } from './sfx.ts';
import { SPECTACLE_IMAGES, SpectacleView } from './spectacle.ts';
import { habiller, type Tenue } from './habits.ts';
import { echelleInterface, estTelephone } from '../ui/echelle.ts';
import { accepterBulle, type BulleActive } from '../sim/dialogues.ts';

/** Case du décor, en pixels. */
const T = 32;
/** Petite case (placement des objets), en pixels. */
const S = T / SUB;
/** Les pieds d'un personnage sont un peu sous son point de position. */
const FEET = 5;
/** Bas du tabouret sous le point où l'on s'assoit (pixels). */
const STOOL_BASE = 11;
/** Une personne assise est remontée d'autant pour avoir les cuisses sur le coussin du tabouret. */
const SIT_RAISE = 3;
/** Le pied d'une chaise de mariage est tant de pixels sous le milieu de sa case. */
const CHAISE_PIED = 4;
const BASE = import.meta.env.BASE_URL;
/** Profondeur des tapis : juste au-dessus du sol. */
const DEPTH_RUG = 0.4;
const PLAYER_SPEED = 3.6; // cases par seconde
const FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';
/** Cases visibles en hauteur si le lieu ne dit rien (venues.json → camera.casesVisibles ; plus petit = plus zoomé). */
const TILES_VISIBLE = 7;
/** Clients dessinés au plus (performance, téléphone compris) : les autres restent simulés sans être affichés. */
const MAX_CLIENTS_VISIBLES = 60;
/** Images des verres (public/assets/fx). */
const VERRES = ['whisky', 'biere', 'vin', 'cocktail', 'champagne', 'bubble'].map((v) => `verre_${v}`);

/** Ce qu'un client tient à la main : sa cigarette au coin fumeur, sinon son verre. */
function inHand(cl: Client, pause: 'boire' | 'fumer' | null): string | null {
  if (pause === 'fumer') return 'cigarette';
  if (cl.fete || cl.ruine || cl.phase === 'ko' || cl.phase === 'court' || cl.phase === 'traine') return null;
  if (cl.verre) return `verre_${cl.verre.type}`;
  return pause === 'boire' ? 'verre_biere' : null;
}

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
  /** Hauteur de la bulle (pointe comprise), pour qu'elle ne passe pas sous la barre du haut. */
  bubbleH?: number;
  bubbleUntil: number;
  /** Importance du message de la bulle (dialogues.ts) : sert à choisir laquelle retirer quand il y en a trop. */
  bubblePrio?: PrioBulle;
  phase: number;
  cropped: boolean;
  /** Prochain petit effet propre au client (monnaie bizarre…), en ms. */
  fxAt: number;
  /** Étiquette au-dessus de la tête (tricheur). */
  tag: Phaser.GameObjects.Text | null;
  /** Mains posées sur la table (croupier vu de face). */
  hands?: Phaser.GameObjects.Image;
  /** Verre ou cigarette tenu pendant une pause. */
  prop?: Phaser.GameObjects.Image;
  smokeAt?: number;
}

/** Comment dessiner un personnage à cette image. */
interface Pose {
  moving: boolean;
  /** 0 debout, 1 assis, entre les deux : petit saut pour s'installer. */
  sit: number;
  /** Profondeur imposée (assis à une table), sinon calculée depuis les pieds. */
  depth?: number;
  /** Tricheur traîné dehors : penché en arrière, les pieds qui raclent le sol. */
  traine?: boolean;
  /** Croupier derrière sa table, vu de face : collé à la table (jambes cachées), mains posées dessus. */
  derriereTable?: { feetY: number; handsY: number; handsDepth: number };
  /** Jackpot : il saute de joie en ramassant. Grosse mise : il se lamente, tout gris. */
  fete?: 'jackpot' | 'grosse-mise';
  /** Ruiné : tout gris, voûté. */
  ruine?: boolean;
  /** Joue debout (flipper). */
  debout?: boolean;
  /** Évanoui par terre : plus aucun mouvement (ni animation, ni rebond). */
  ko?: boolean;
  /** Regarde un spectacle : il sautille et applaudit. */
  applaudit?: boolean;
}

/** Image affichée d'abord pour un objet (la première d'une animation, ou celle de la rotation 0). */
function firstImage(def: EquipmentDef): string | undefined {
  return def.animation?.images[0] ?? def.imagesParRotation?.[0] ?? def.image;
}

type FxKind = 'cri' | 'rire' | 'ko';
interface CharFx {
  kind: FxKind;
  start: number;
  dur: number;
  head: Phaser.GameObjects.Sprite | null;
  g: Phaser.GameObjects.Graphics;
  hairAt: number;
  /** Couleur de la peau (lue dans l'image, entre les deux yeux), pour effacer les yeux sous les croix. */
  skin?: number | null;
}

interface EqView {
  /** L'objet dessiné (après un déménagement, un autre objet peut reprendre le même numéro). */
  defId: string;
  sprite: Phaser.GameObjects.Image;
  pile: Phaser.GameObjects.Image;
  full: Phaser.GameObjects.Text;
  noDealer: Phaser.GameObjects.Text;
  broken: Phaser.GameObjects.Image;
  stools: Phaser.GameObjects.Image[];
  dealerStool: Phaser.GameObjects.Image | null;
  mat: Phaser.GameObjects.Image | null;
  /** Image au sol sous l'objet (coin fumeur). */
  floor: Phaser.GameObjects.Image | null;
  /** Zone de mariage : une image par chaise (chacune à sa profondeur, pour que les invités s'assoient dessus). */
  chaises: Phaser.GameObjects.Image[];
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
  /** Le spectacle sur scène (artistes, tours, projecteurs). */
  private spectacle!: SpectacleView;
  /** Barres de progression (réparation, expulsion), redessinées à chaque image. */
  private bars!: Phaser.GameObjects.Graphics;
  /** Étiquettes d'effets d'agencement (mode aménagement). */
  private fxLabels = new Map<number, Phaser.GameObjects.Text>();
  private ghostBonus: { key: string; map: Map<number, LayoutBonus> } | null = null;
  private labelZoom = 0;
  private ghost!: Phaser.GameObjects.Image;
  /** Aperçu de la zone de mariage : ses chaises et son allée. */
  private ghostChaises: { chaises: Phaser.GameObjects.Image[] } = { chaises: [] };
  private ghostSol: Phaser.GameObjects.Image | null = null;
  private player!: CharView;
  private decor: Phaser.GameObjects.GameObject[] = [];
  private glows: Phaser.GameObjects.Image[] = [];
  private decorSig = '';
  /** Lieu pour lequel le zoom a été calculé. */
  private cameraVenue = '';
  private pendingEvents: SimEvent[] = [];
  private camX = 0;
  private camY = 0;
  private camReady = false;
  private wasBuilding = false;
  private panX = 0;
  private panY = 0;
  /** Zone où la caméra peut aller (pixels du monde). */
  private bounds = { minX: 0, maxX: 0, minY: 0, maxY: 0 };
  /** Le patron hurle (jackpot) jusqu'à cette heure (ms). */
  private criUntil = 0;
  private criDur = 1000;
  /** Effets en cours par personnage (cri, rire, évanoui). */
  private charFx = new Map<CharView, CharFx>();
  /** Repères du patron, pour le retrouver dans la foule : anneau doré sous ses pieds, flèche au-dessus de sa tête. */
  private ring!: Phaser.GameObjects.Image;
  private arrow!: Phaser.GameObjects.Image;
  /** Jeux qui clignotent après un jackpot (uid → fin, ms). */
  private flash = new Map<number, number>();
  /** Prochain petit effet du patron qui distribue (ms). */
  private dealFxAt = 0;

  constructor(session: Session, controls: Controls) {
    super('room');
    this.session = session;
    this.controls = controls;
  }

  // ---------- Chargement ----------

  preload(): void {
    const c = this.session.content;
    this.load.on(Phaser.Loader.Events.FILE_LOAD_ERROR, (file: Phaser.Loader.File) => this.failed.add(file.key));
    const tiles = new Set(['floor_0', 'floor_1', 'floor_2', 'wall_brick', 'wall_top', 'doorway', 'pipe_h', 'bulb', 'dealer_mat']);
    for (const v of Object.values(c.venues))
      for (const f of [...(v.decor?.sols ?? []), ...(v.decor?.murs ?? []), v.decor?.mur, v.decor?.lampe, v.decor?.haut, v.decor?.tuyau, v.decor?.toile]) if (f) tiles.add(f);
    for (const f of tiles) this.load.image(f, `${BASE}assets/tiles/${f}.png`);
    for (const f of ['shadow', 'coin', 'pile_1', 'pile_2', 'pile_3', 'panne', 'plateau', ...VERRES]) this.load.image(f, `${BASE}assets/fx/${f}.png`);
    this.load.image('stool', `${BASE}assets/equipment/stool.png`);
    for (const [key, im] of Object.entries(SPECTACLE_IMAGES)) this.load.spritesheet(key, `${BASE}assets/spectacles/${im.file}`, { frameWidth: im.size, frameHeight: im.size });
    this.load.image('char:patron', `${BASE}assets/characters/patron.png`);
    for (const t of c.tenues) this.load.image(`char:patron-${t.id}`, `${BASE}assets/characters/patron/${t.id}.png`);
    this.load.image('char:fallback', `${BASE}assets/characters/fallback.png`);
    for (const s of Object.values(c.staff)) {
      this.load.image(`char:${s.id}`, `${BASE}assets/characters/${s.image}`);
      for (const t of s.tenues ?? []) this.load.image(`char:${s.id}@${t.salle}`, `${BASE}assets/characters/${t.image}`);
    }
    const files = new Set<string>();
    for (const def of Object.values(c.equipment))
      for (const f of [...(def.imagesParRotation ?? []), ...(def.animation?.images ?? []), def.image, def.tabouret, def.fond, ...(def.imagesChaise ?? [])]) if (f) files.add(f);
    for (const file of files) this.load.image(`eq:${file}`, `${BASE}assets/equipment/${file}`);
    for (const npc of Object.values(c.npcs)) if (npc.sprite) this.load.image(`npc:${npc.id}`, npc.sprite);
  }

  create(): void {
    this.prepareCharacters();
    this.makeGlowTexture();
    this.makeHandsTexture();
    this.makePauseTextures();
    this.makePatronMarks();
    this.ring = this.add.image(0, 0, 'patron-ring');
    this.arrow = this.add.image(0, 0, 'patron-arrow').setOrigin(0.5, 1).setDepth(9440);
    this.overlay = this.add.graphics().setDepth(9000);
    this.bars = this.add.graphics().setDepth(9700);
    this.ghost = this.add.image(0, 0, 'coin').setVisible(false).setDepth(9001).setAlpha(0.8);
    this.player = this.makeChar(this.patronTex());
    this.spectacle = new SpectacleView(this, {
      session: this.session,
      place: (uid) => {
        const e = this.session.state.equipment.find((q) => q.uid === uid);
        const def = e && this.session.content.equipment[e.defId];
        const v = this.eqs.get(uid);
        if (!e || !def || !v) return null;
        const b = bodyRect(def, e.x, e.y, e.rot);
        return { L: this.ox + b.x * S, T: this.oy + b.y * S, W: b.w * S, H: b.h * S, rot: e.rot, depth: v.sprite.depth };
      },
      bulle: (text) => this.buildBubble(text, false),
      bulleY: (y, h) => this.bulleY(y, h),
      fireworks: (x, y) => this.fireworks(x, y),
      perso: (id) => {
        const v = this.chars.get(`c${id}`);
        return v ? { x: v.sprite.x, y: v.sprite.y } : null;
      },
    });
    this.session.onEvents((ev) => this.pendingEvents.push(...ev));
    // flèches du tutoriel : un point de la salle (cases du décor) → pixels CSS à l'écran, et taille d'une case
    this.session.projeter = (x, y) => {
      const cam = this.cameras.main;
      const canvas = this.game.canvas;
      if (!canvas) return null;
      const r = canvas.getBoundingClientRect();
      const z = (cam.zoom * r.width) / Math.max(1, canvas.width);
      const w = this.toWorld(x, y);
      return { x: r.left + (w.x - cam.worldView.x) * z, y: r.top + (w.y - cam.worldView.y) * z, k: T * z };
    };
    this.setupPointer();
    this.scale.on(Phaser.Scale.Events.RESIZE, () => this.layoutCamera());
    this.layoutCamera();
  }

  /** Vérifie chaque image de personnage : 32×32 (simple), 128×96 (planche), sinon personnage de secours. */
  private prepareCharacters(): void {
    const c = this.session.content;
    const entries: [string, string, string][] = [
      ['patron', 'char:patron', 'Patron'],
      ...c.tenues.map((t) => [`patron:${t.id}`, `char:patron-${t.id}`, `Patron (tenue « ${t.nom} »)`] as [string, string, string]),
      ...Object.values(c.staff).flatMap((s) => [
        [s.id, `char:${s.id}`, s.nom] as [string, string, string],
        ...(s.tenues ?? []).map((t) => [`${s.id}@${t.salle}`, `char:${s.id}@${t.salle}`, `${s.nom} (tenue du lieu ${t.salle})`] as [string, string, string]),
      ]),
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

  /** Image du client en robe ou en costume de mariage (calculée une fois, depuis sa propre image). */
  private tenueTex(npcId: string, tenue: Tenue): { key: string; mode: CharMode } {
    const id = `${npcId}#${tenue}`;
    const deja = this.charTex.get(id);
    if (deja) return deja;
    const base = this.charTex.get(npcId) ?? { key: 'char:fallback', mode: 'single' as CharMode };
    const src = this.textures.get(base.key).getSourceImage() as HTMLImageElement | HTMLCanvasElement;
    const key = `mariage:${npcId}:${tenue}`;
    const tex = this.textures.exists(key) ? null : this.textures.createCanvas(key, src.width, src.height);
    if (tex) {
      const ctx = tex.getContext();
      ctx.drawImage(src, 0, 0);
      const img = ctx.getImageData(0, 0, src.width, src.height);
      habiller(img.data, src.width, src.height, tenue, this.session.content.npcs[npcId]?.mariage);
      ctx.putImageData(img, 0, 0);
      tex.refresh();
    }
    const r = this.textures.exists(key) ? this.checkCharTexture(key, `Client « ${npcId} » en ${tenue}`) : base;
    this.charTex.set(id, r);
    return r;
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
    const tex = (k: string, fallback: string) => (this.textures.exists(k) ? k : fallback);
    const sols = (v.decor?.sols.length ? v.decor.sols : ['floor_0', 'floor_1', 'floor_2']).map((k, i) => tex(k, `floor_${Math.min(i, 2)}`));
    const mur = tex(v.decor?.mur ?? 'wall_brick', 'wall_brick');
    const murs = (v.decor?.murs ?? []).map((k) => tex(k, mur));
    const haut = tex(v.decor?.haut ?? 'wall_top', 'wall_top');
    const tuyau = tex(v.decor?.tuyau ?? 'pipe_h', 'pipe_h');
    const toile = v.decor?.toile && this.textures.exists(v.decor.toile) ? v.decor.toile : null;
    const tuyaux = v.decor?.tuyaux ?? true;
    const lampe = tex(v.decor?.lampe ?? 'bulb', 'bulb');
    // case du décor possédée = ses petites cases le sont
    const isOwned = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H && owned[y * SUB * W * SUB + x * SUB] === 1;
    const add = <O extends Phaser.GameObjects.GameObject>(o: O): O => {
      this.decor.push(o);
      return o;
    };
    this.cameras.main.setBackgroundColor(v.palette.fond);
    // Limites de la caméra : la partie achetée, plus ses murs.
    let x0 = W;
    let y0 = H;
    let x1 = 0;
    let y1 = 0;
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++)
        if (isOwned(x, y)) {
          x0 = Math.min(x0, x);
          y0 = Math.min(y0, y);
          x1 = Math.max(x1, x);
          y1 = Math.max(y1, y);
        }
    this.bounds = { minX: this.ox + (x0 - 1) * T, maxX: this.ox + (x1 + 2) * T, minY: this.oy + (y0 - 2) * T, maxY: this.oy + (y1 + 2) * T };
    this.layoutCamera();
    const nearOwned = (x: number, y: number) => {
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (isOwned(x + dx, y + dy)) return true;
      return isOwned(x, y + 2);
    };
    for (let y = -2; y <= H; y++)
      for (let x = -1; x <= W; x++) {
        const px = this.ox + x * T;
        const py = this.oy + y * T;
        if (isOwned(x, y)) {
          // surtout le premier sol ; les autres (fissures, taches…) de temps en temps
          const hsh = Math.abs((x * 73856093) ^ (y * 19349663)) % 997;
          const k = hsh % 20 < 15 || sols.length < 2 ? 0 : 1 + (Math.floor(hsh / 20) % (sols.length - 1));
          add(this.add.image(px, py, sols[k]!).setOrigin(0).setDepth(0));
        } else if (x === v.entree && y === H) {
          add(this.add.image(px, py, 'doorway').setOrigin(0).setDepth(0));
        } else if (isOwned(x, y + 1)) {
          // mur face à la salle (avec tuyau dans la cave) et parfois une ampoule
          const m = Math.abs(x * 5 + y * 3) % 7;
          add(this.add.image(px, py, murs.length && m < murs.length ? murs[m]! : mur).setOrigin(0).setDepth(1));
          if (tuyaux) add(this.add.image(px, py + 8, tuyau).setOrigin(0).setDepth(2));
          // toiles d'araignée dans les coins, et une de temps en temps au milieu d'un mur
          if (toile) {
            if (!isOwned(x - 1, y + 1)) add(this.add.image(px, py, toile).setOrigin(0).setDepth(4));
            if (!isOwned(x + 1, y + 1)) add(this.add.image(px + T, py, toile).setOrigin(1, 0).setFlipX(true).setDepth(4));
            else if (Math.abs(x * 11 + y) % 9 === 6) add(this.add.image(px, py, toile).setOrigin(0).setScale(0.6).setDepth(4));
          }
          if (Math.abs(x * 7 + y * 13) % 4 === 1) {
            add(this.add.image(px + 16, py + 4, lampe).setOrigin(0.5, 0).setDepth(3));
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
        } else if (nearOwned(x, y)) {
          // Haut des murs autour de la partie achetée ; au-delà, tout est noir (les caves voisines s'achètent dans la Boutique).
          add(this.add.image(px, py, haut).setOrigin(0).setDepth(1));
        }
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

  /** Position en cases du décor → pixels. */
  private toWorld(x: number, y: number): { x: number; y: number } {
    return { x: this.ox + x * T, y: this.oy + y * T };
  }

  /** Point en petites cases → pixels. */
  private subToWorld(p: Pt): { x: number; y: number } {
    return { x: this.ox + p[0] * S, y: this.oy + p[1] * S };
  }

  /** Pixels → petite case. */
  private toCell(wx: number, wy: number): [number, number] {
    return [Math.floor((wx - this.ox) / S), Math.floor((wy - this.oy) / S)];
  }

  private texFor(def: EquipmentDef, rot: Rot): { key: string; angle: number } {
    if (def.animation) return { key: `eq:${firstImage(def)}`, angle: 0 };
    if (def.imagesParRotation) return { key: `eq:${def.imagesParRotation[rot]}`, angle: 0 };
    return { key: `eq:${def.image}`, angle: rot * 90 };
  }

  /** L'image recouvre le meuble (cases T) : posée au sol pour une machine, centrée pour une table. */
  private placeEquipmentSprite(img: Phaser.GameObjects.Image, def: EquipmentDef, x: number, y: number, rot: Rot): void {
    const { key, angle } = this.texFor(def, rot);
    img.setTexture(key).setAngle(angle);
    const b = bodyRect(def, x, y, rot);
    const left = this.ox + b.x * S;
    const top = this.oy + b.y * S;
    if (def.couche === 'sol') {
      img.setOrigin(0.5, 0.5).setPosition(left + (b.w * S) / 2, top + (b.h * S) / 2).setDepth(DEPTH_RUG);
    } else if (def.imagesParRotation || def.animation) {
      img.setOrigin(0.5, 1).setPosition(left + (b.w * S) / 2, top + b.h * S + 4);
      img.setDepth(top + b.h * S);
    } else {
      img.setOrigin(0.5, 0.5).setPosition(left + (b.w * S) / 2, top + (b.h * S) / 2);
      img.setDepth(top + (b.h * S) / 2);
    }
  }

  /** Profondeur d'une personne assise à ce point : devant le meuble, sauf de l'autre côté (au nord). */
  /** Image du patron : sa tenue selon la salle atteinte (patron.json), sinon l'image de base. */
  private patronTex(): { key: string; mode: CharMode } {
    const t = tenueOf(this.session.state, this.session.content);
    const tex = t && this.charTex.get(`patron:${t.id}`);
    return tex && tex.key !== 'char:fallback' ? tex : this.charTex.get('patron')!;
  }

  private makePatronMarks(): void {
    const g = this.add.graphics();
    // anneau doré (ellipse au sol)
    g.lineStyle(3, 0x1a1020, 0.6).strokeEllipse(14, 6, 26, 10);
    g.lineStyle(1.5, 0xffd75e, 1).strokeEllipse(14, 6, 26, 10);
    g.generateTexture('patron-ring', 28, 12);
    g.clear();
    // petite flèche dorée pointée vers le bas
    g.fillStyle(0x1a1020, 1).fillTriangle(0, 0, 10, 0, 5, 7);
    g.fillStyle(0xffd75e, 1).fillTriangle(2, 1, 8, 1, 5, 5);
    g.generateTexture('patron-arrow', 10, 8);
    g.destroy();
  }

  /** Deux mains posées à plat (croupier vu de face). */
  private makeHandsTexture(): void {
    const g = this.add.graphics();
    for (const x of [0, 9]) {
      g.fillStyle(0x140c18).fillRect(x, 0, 6, 5);
      g.fillStyle(0xe8b890).fillRect(x + 1, 1, 4, 3);
      g.fillStyle(0xf6d2b0).fillRect(x + 1, 1, 4, 1);
    }
    g.generateTexture('mains', 15, 5);
    g.destroy();
  }

  /** Cigarette tenue pendant une pause au coin fumeur. */
  private makePauseTextures(): void {
    const g = this.add.graphics();
    g.fillStyle(0x140c18).fillRect(0, 0, 10, 4);
    g.fillStyle(0xf4f0e6).fillRect(1, 1, 6, 2);
    g.fillStyle(0xff8a3a).fillRect(7, 1, 2, 2);
    g.generateTexture('cigarette', 10, 4);
    g.destroy();
  }

  /** Croupier (ou patron) à la place du croupier : derrière la table vu de face, il y est collé. */
  private dealerPose(def: EquipmentDef, e: PlacedEquipment, d: Pt, eqDepth: number): Pick<Pose, 'depth' | 'derriereTable'> {
    const b = bodyRect(def, e.x, e.y, e.rot);
    const depth = this.seatDepth(def, e, d, eqDepth);
    if (d[1] >= b.y + b.h * 0.25) return { depth }; // devant la table (de dos) ou sur le côté : sur son tabouret
    const top = this.oy + b.y * S;
    return { depth, derriereTable: { feetY: top + 11, handsY: top + 7, handsDepth: eqDepth + 0.2 } };
  }

  private seatDepth(def: EquipmentDef, e: PlacedEquipment, p: Pt, eqDepth: number, k = 0): number {
    const b = bodyRect(def, e.x, e.y, e.rot);
    return p[1] >= b.y + b.h * 0.25 ? eqDepth + 1 + k * 0.01 : eqDepth - 1 - k * 0.01;
  }

  // ---------- Entrée souris / tactile ----------

  private setupPointer(): void {
    let start: { x: number; y: number } | null = null;
    let dragGhost = false;
    /** Objet pris au toucher (mode aménagement) : sa place de départ. */
    let grabbed: { x: number; y: number; cx: number; cy: number } | null = null;
    let panning = false;
    let last = { x: 0, y: 0 };
    const threshold = () => 10 * ((this.game.registry.get('dpr') as number) || 1);
    /** Toucher simple hors aménagement : une scène (ou la zone de mariage) ouvre son menu. */
    let tap: { x: number; y: number } | null = null;
    this.input.on(Phaser.Input.Events.POINTER_DOWN, (p: Phaser.Input.Pointer) => {
      if (this.session.ecran.get() !== 'jeu') return;
      const b = this.session.build.get();
      if (b.mode === 'off') {
        tap = { x: p.x, y: p.y };
        return;
      }
      start = { x: p.x, y: p.y };
      last = { x: p.x, y: p.y };
      panning = false;
      dragGhost = false;
      grabbed = null;
      if (b.mode === 'select') {
        // toucher un objet le prend tout de suite : on peut le faire glisser sans lâcher
        const [cx, cy] = this.toCell(p.worldX, p.worldY);
        if (this.session.grab(cx, cy)) {
          dragGhost = true;
          const nb = this.session.build.get();
          if (nb.mode === 'place') grabbed = { x: nb.x, y: nb.y, cx, cy };
        }
        return;
      }
      if (b.mode === 'place') {
        const [cx, cy] = this.toCell(p.worldX, p.worldY);
        const def = this.session.content.equipment[b.defId];
        dragGhost = !!def && shapeCells(def, b.x, b.y, b.rot).some(({ cell: [x, y] }) => Math.abs(x - cx) <= 1 && Math.abs(y - cy) <= 1);
      }
    });
    this.input.on(Phaser.Input.Events.POINTER_MOVE, (p: Phaser.Input.Pointer) => {
      if (this.session.ecran.get() !== 'jeu') return;
      if (!start || !p.isDown) return;
      if (dragGhost) {
        const [cx, cy] = this.toCell(p.worldX, p.worldY);
        if (grabbed) this.session.setGhostOrigin(grabbed.x + cx - grabbed.cx, grabbed.y + cy - grabbed.cy);
        else this.session.setGhostCell(cx, cy);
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
      if (this.session.ecran.get() !== 'jeu') return;
      const s = this.session;
      const b = s.build.get();
      if (b.mode === 'off') {
        if (tap && Math.hypot(p.x - tap.x, p.y - tap.y) <= threshold() && s.panel.get() === 'none') {
          const [cx, cy] = this.toCell(p.worldX, p.worldY);
          const e = s.state.equipment.find((q) => {
            const def = s.content.equipment[q.defId];
            if (!def || !(def.scene || def.mariage)) return false;
            const [w, h] = rotatedSize(def, q.rot);
            return cx >= q.x && cy >= q.y && cx < q.x + w && cy < q.y + h;
          });
          if (e) s.panel.set('scene');
        }
        tap = null;
        return;
      }
      if (start && !panning && !dragGhost) {
        // Simple toucher : déplacer le fantôme.
        const [cx, cy] = this.toCell(p.worldX, p.worldY);
        if (b.mode === 'place') s.setGhostCell(cx, cy);
      }
      // objet pris puis lâché ailleurs, à une place libre : il est posé (sinon il reste en main, à placer ou annuler)
      if (grabbed && b.mode === 'place' && (b.x !== grabbed.x || b.y !== grabbed.y) && b.check.ok) s.confirmPlace();
      grabbed = null;
      start = null;
      dragGhost = false;
      panning = false;
    });
  }

  // ---------- Boucle ----------

  update(_time: number, deltaMs: number): void {
    const dt = deltaMs / 1000;
    const s = this.session;
    // page d'accueil ou cinématique : la salle est cachée et gelée (la cinématique a sa propre scène)
    const jeu = s.ecran.get() === 'jeu';
    this.cameras.main.setVisible(jeu);
    if (!jeu) return;
    // nouveau lieu : le zoom dépend de la taille de sa salle de départ
    if (this.cameraVenue !== s.state.venueId) this.layoutCamera();
    if (this.decorSig !== this.roomSig()) this.buildRoom();
    // Patron
    const dir = this.controls.direction();
    if (dir.dx || dir.dy) s.movePlayer(dir.dx * PLAYER_SPEED * dt, dir.dy * PLAYER_SPEED * dt);

    this.bars.clear();
    // Simulation
    const before = new Map<string, { x: number; y: number }>();
    for (const cl of s.state.clients) before.set(`c${cl.id}`, { x: cl.x, y: cl.y });
    for (const m of s.state.staff) before.set(`s${m.uid}`, { x: m.x, y: m.y });
    const { alpha, stepped } = s.tick(dt);

    this.syncEquipment();
    this.syncCharacters(before, stepped, alpha);
    this.spectacle.update();
    const tex = this.patronTex();
    if (tex.key !== this.player.tex) {
      // nouvelle tenue (déménagement)
      this.clearFx(this.player);
      this.destroyChar(this.player);
      this.player = this.makeChar(tex);
    }
    this.updatePlayer(dir);
    const ev = this.pendingEvents;
    this.pendingEvents = [];
    for (const e of ev) this.handleEvent(e);
    this.patronFx();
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
      // après un déménagement, un nouvel objet peut avoir le numéro d'un ancien : on ne garde rien de l'ancien (son tapis vert restait au sol)
      if (v && v.defId !== e.defId) {
        this.detruireEq(v);
        this.eqs.delete(e.uid);
        v = undefined;
      }
      const stool = def.tabouret && this.textures.exists(`eq:${def.tabouret}`) ? `eq:${def.tabouret}` : 'stool';
      if (!v) {
        v = {
          defId: e.defId,
          sprite: this.add.image(0, 0, '__DEFAULT'),
          pile: this.add.image(0, 0, 'pile_1').setVisible(false),
          floor: def.fond ? this.add.image(0, 0, `eq:${def.fond}`).setDepth(DEPTH_RUG + 0.05) : null,
          full: this.makeText('PLEIN !', 10, '#ff5a5a').setOrigin(0.5, 1).setVisible(false),
          noDealer: this.makeText('🃏 Pas de dealer !', 11, '#ffb84a').setOrigin(0.5, 1).setVisible(false),
          broken: this.add.image(0, 0, 'panne').setOrigin(0.5, 1).setVisible(false).setDepth(9450),
          stools: [],
          dealerStool: def.croupier ? this.add.image(0, 0, stool).setOrigin(0.5, 1) : null,
          mat: def.croupier ? this.add.image(0, 0, 'dealer_mat').setDepth(0.5) : null,
          chaises: [],
          sig: '',
        };
        this.eqs.set(e.uid, v);
      }
      const seats = seatPointsOf(s.state, s.content, e);
      const sig = `${e.x},${e.y},${e.rot},${seats.length}`;
      if (sig !== v.sig) {
        v.sig = sig;
        this.placeEquipmentSprite(v.sprite, def, e.x, e.y, e.rot);
        const body = bodyRect(def, e.x, e.y, e.rot);
        const mx = this.ox + (body.x + body.w / 2) * S;
        const my = this.oy + (body.y + body.h / 2) * S;
        v.floor?.setPosition(mx, my).setAngle(e.rot * 90);
        this.placerChaises(v, def, e);
        // un tabouret sous chaque place, au bord du meuble (chaises en plus comprises)
        const n = def.debout ? 0 : seats.length;
        while (v.stools.length < n) v.stools.push(this.add.image(0, 0, stool).setOrigin(0.5, 1));
        while (v.stools.length > n) v.stools.pop()!.destroy();
        seats.forEach((p, i) => {
          const w = this.subToWorld(p);
          v.stools[i]?.setPosition(w.x, w.y + STOOL_BASE).setDepth(this.seatDepth(def, e, p, v.sprite.depth, i) - 0.005);
        });
        const d = dealerPoint(def, e.x, e.y, e.rot);
        if (d && v.dealerStool && v.mat) {
          const w = this.subToWorld(d);
          v.dealerStool.setPosition(w.x, w.y + STOOL_BASE).setDepth(this.seatDepth(def, e, d, v.sprite.depth) - 0.005);
          // vu de face, derrière la table : le tabouret est caché par la table
          v.dealerStool.setVisible(!this.dealerPose(def, e, d, v.sprite.depth).derriereTable);
          // petit tapis sur les cases D (une demi-case de profondeur)
          const cells = shapeCells(def, e.x, e.y, e.rot).filter((q) => q.kind === 'D').map((q) => q.cell);
          const xs = cells.map((q) => q[0]);
          const ys = cells.map((q) => q[1]);
          const cx = this.ox + ((Math.min(...xs) + Math.max(...xs) + 1) / 2) * S;
          const cy = this.oy + ((Math.min(...ys) + Math.max(...ys) + 1) / 2) * S;
          v.mat.setPosition(cx, cy).setAngle(e.rot * 90);
        }
      }
      const moving = b.mode === 'place' && b.movingUid === e.uid;
      const selected = b.mode === 'select' && b.selectedUid === e.uid;
      const a = moving ? 0.25 : 1;
      v.sprite.setAlpha(a);
      v.floor?.setAlpha(a);
      for (const ch of v.chaises) ch.setAlpha(a);
      if (def.animation) {
        const frames = def.animation.images;
        v.sprite.setTexture(`eq:${frames[Math.floor((this.time.now / 1000) * def.animation.parSeconde + e.uid) % frames.length]}`);
      }
      for (const st of v.stools) st.setAlpha(a);
      v.dealerStool?.setAlpha(a);
      const flash = this.flash.get(e.uid) ?? 0;
      if (selected) v.sprite.setTint(0xfff2a0);
      else if (flash > this.time.now) v.sprite.setTint(Math.floor(this.time.now / 120) % 2 ? 0xffe066 : 0xffffff);
      else if (e.panne) v.sprite.setTint(Math.floor(this.time.now / 400) % 2 ? 0x8a7a8a : 0xb0a0b0);
      else v.sprite.clearTint();
      // En panne : clé qui sautille au-dessus, et barre de réparation si le patron s'en occupe.
      v.broken.setVisible(e.panne && !moving);
      if (e.panne) {
        const top = v.sprite.y - v.sprite.displayHeight * v.sprite.originY;
        v.broken.setPosition(v.sprite.x, top - 2 + Math.round(Math.sin(this.time.now / 180) * 2));
        if (e.reparation > 0) this.progressBar(v.sprite.x, top - 22, e.reparation, 0xffd84a);
      }
      // Place du croupier : verte quand quelqu'un distribue, clignote quand des clients attendent.
      if (v.mat) {
        const dealt = dealtBy(s.state, s.content, e);
        const waiting = !dealt && seated.has(e.uid);
        // quelqu'un distribue (croupier ou patron) : le tapis disparaît sous lui (visible en aménagement)
        v.mat.setAlpha(a).setVisible(!dealt || b.mode !== 'off');
        if (dealt) v.mat.setTint(0xa0ffb0);
        else if (waiting) v.mat.setTint(Math.floor(this.time.now / 300) % 2 ? 0xff9090 : 0xffffff);
        else v.mat.clearTint();
        v.noDealer
          .setVisible(waiting && b.mode === 'off')
          .setPosition(v.mat.x, v.mat.y - 26 + Math.sin(this.time.now / 200) * 2)
          .setDepth(9500);
      }
      this.updatePile(v, e, def);
    }
    for (const [uid, v] of this.eqs)
      if (!seen.has(uid)) {
        this.detruireEq(v);
        this.eqs.delete(uid);
      }
  }

  private detruireEq(v: EqView): void {
    v.sprite.destroy();
    v.pile.destroy();
    v.full.destroy();
    v.noDealer.destroy();
    v.broken.destroy();
    v.floor?.destroy();
    for (const ch of v.chaises) ch.destroy();
    v.mat?.destroy();
    v.dealerStool?.destroy();
    for (const st of v.stools) st.destroy();
  }

  private updatePile(v: EqView, e: PlacedEquipment, def: EquipmentDef): void {
    const cap = pileCap(this.session.state, this.session.content, e);
    const ratio = cap > 0 ? e.pile / cap : 0;
    const visible = e.pile >= 0.5;
    v.pile.setVisible(visible);
    const b = bodyRect(def, e.x, e.y, e.rot);
    const left = this.ox + b.x * S;
    const top = this.oy + b.y * S;
    const isFull = ratio >= 0.999;
    const bob = isFull ? Math.round(Math.sin(this.time.now / 120) * 1.5) : 0;
    // Sur le plateau pour les tables, au-dessus pour les machines.
    const py = def.imagesParRotation ? top + b.h * S + 4 - v.sprite.height + 8 : top + (b.h * S) / 2 + 2;
    v.pile
      .setTexture(ratio < 0.34 ? 'pile_1' : ratio < 0.8 ? 'pile_2' : 'pile_3')
      .setPosition(left + (b.w * S) / 2, py + bob)
      .setOrigin(0.5, 1)
      .setDepth(v.sprite.depth + (def.imagesParRotation ? 2 : 0.5));
    if (isFull) v.pile.setTint(Math.floor(this.time.now / 250) % 2 ? 0xff8080 : 0xffffff);
    else v.pile.clearTint();
    v.full.setVisible(visible && isFull).setPosition(v.pile.x, v.pile.y - 16).setDepth(9400);
  }

  private makeChar(t: { key: string; mode: CharMode }): CharView {
    const shadow = this.add.image(0, 0, 'shadow').setOrigin(0.5, 0.5);
    const sprite = this.add.sprite(0, 0, t.key, t.mode === 'sheet' ? 'f0' : undefined).setOrigin(0.5, 1);
    return {
      sprite,
      shadow,
      tex: t.key,
      mode: t.mode,
      px: 0,
      py: 0,
      x: 0,
      y: 0,
      bubble: null,
      bubbleW: 0,
      bubbleUntil: 0,
      phase: Math.random() * 10,
      cropped: false,
      fxAt: 0,
      tag: null,
    };
  }

  private destroyChar(v: CharView): void {
    v.sprite.destroy();
    v.shadow.destroy();
    v.bubble?.destroy();
    v.tag?.destroy();
    v.hands?.destroy();
    v.prop?.destroy();
  }

  /** Étiquette « Tricheur ! » au-dessus d'un client. */
  private clientMarks(v: CharView, cheating: boolean, expulsion: number, vole = 0): void {
    const head = v.sprite.y - 30;
    if (cheating && !v.tag) v.tag = this.makeText('Tricheur !', 10, '#ff6a6a').setOrigin(0.5, 1).setDepth(9450);
    // compteur des pertes qu'il cause : « Tricheur ! −12 $ »
    if (v.tag) {
      const texte = vole >= 0.05 ? `Tricheur ! −${formatMoney(vole)}` : 'Tricheur !';
      if (v.tag.text !== texte) v.tag.setText(texte);
    }
    if (!cheating && v.tag) {
      v.tag.destroy();
      v.tag = null;
    }
    if (v.tag) {
      v.tag.setPosition(v.sprite.x, head - 2).setVisible(!v.bubble);
      if (expulsion > 0) this.progressBar(v.sprite.x, head - 16, expulsion, 0xff6a6a);
    }
  }

  private progressBar(x: number, y: number, k: number, color: number): void {
    const g = this.bars;
    const w = 22;
    g.fillStyle(0x1a1020, 0.9);
    g.fillRect(Math.round(x - w / 2 - 1), Math.round(y - 1), w + 2, 5);
    g.fillStyle(color, 1);
    g.fillRect(Math.round(x - w / 2), Math.round(y), Math.round(w * Math.min(1, k)), 3);
  }

  /** Zone de mariage : une chaise sur chacune de ses cases, le pied 4 px sous le milieu de la case. */
  private placerChaises(v: { chaises: Phaser.GameObjects.Image[] }, def: EquipmentDef, e: Pick<PlacedEquipment, 'defId' | 'x' | 'y' | 'rot'>, fantome = false): void {
    const img = def.imagesChaise?.[e.rot] ?? def.imagesChaise?.[0];
    const cases = def.mariage && img && this.textures.exists(`eq:${img}`) ? placesMariage(this.session.content, e as PlacedEquipment).chaises.map((q) => q.siege) : [];
    while (v.chaises.length < cases.length) v.chaises.push(this.add.image(0, 0, `eq:${img}`).setOrigin(0.5, 24 / 28));
    while (v.chaises.length > cases.length) v.chaises.pop()!.destroy();
    cases.forEach((q, i) => {
      const w = this.subToWorld([q[0] + 0.5, q[1] + 0.5]);
      // aperçu de placement : par-dessus tout, comme l'image fantôme
      const depth = fantome ? 9001 + (w.y + CHAISE_PIED) / 100000 : w.y + CHAISE_PIED;
      v.chaises[i]!.setTexture(`eq:${img}`).setPosition(Math.round(w.x), Math.round(w.y + CHAISE_PIED)).setDepth(depth).setVisible(true);
    });
  }

  /** Aperçu de placement : cache aussi les chaises et l'allée de la zone de mariage. */
  private cacherFantome(): void {
    this.ghost.setVisible(false);
    for (const ch of this.ghostChaises.chaises) ch.setVisible(false);
    this.ghostSol?.setVisible(false);
  }

  /** Profondeur d'un invité sur sa chaise de mariage : derrière le dossier si la zone est vue de dos (rotation 0), sinon devant. */
  private profondeurInvite(siege: Cell, rot: number, assis: boolean): number {
    const w = this.subToWorld([siege[0] + 0.5, siege[1] + 0.5]);
    return w.y + CHAISE_PIED + (rot === 0 && assis ? -0.01 : 0.02);
  }

  /** Profondeur d'une personne assise (client ou croupier) à cet équipement. */
  private sitterDepth(uid: number, point: (def: EquipmentDef, e: PlacedEquipment) => Pt | null, k: number): number | undefined {
    const s = this.session;
    const e = s.state.equipment.find((q) => q.uid === uid);
    const def = e && s.content.equipment[e.defId];
    const v = e && this.eqs.get(e.uid);
    const p = def && e ? point(def, e) : null;
    return def && e && v && p ? this.seatDepth(def, e, p, v.sprite.depth, k) : undefined;
  }

  private syncCharacters(before: Map<string, { x: number; y: number }>, stepped: boolean, alpha: number): void {
    const s = this.session;
    const seen = new Set<string>();
    const now = this.time.now / 1000;
    const update = (k: string, texId: string, x: number, y: number, facing: number, pose: Pose, tenue?: Tenue) => {
      seen.add(k);
      let v = this.chars.get(k);
      const tex = tenue ? this.tenueTex(texId, tenue) : (this.charTex.get(texId) ?? { key: 'char:fallback', mode: 'single' as CharMode });
      const nouveau = !v;
      if (!v) {
        v = this.makeChar(tex);
        v.px = v.x = x;
        v.py = v.y = y;
        this.chars.set(k, v);
      } else if (v.tex !== tex.key) {
        // il enfile (ou retire) ses habits de mariage
        v.sprite.anims.stop();
        v.sprite.setTexture(tex.key, tex.mode === 'sheet' ? 'f0' : undefined);
        v.tex = tex.key;
        v.mode = tex.mode;
        if (v.cropped) {
          v.cropped = false;
          v.sprite.setCrop();
        }
      }
      if (stepped && !nouveau) {
        const b = before.get(k);
        v.px = b?.x ?? v.x;
        v.py = b?.y ?? v.y;
        v.x = x;
        v.y = y;
      }
      const rx = v.px + (v.x - v.px) * Math.min(1, alpha);
      const ry = v.py + (v.y - v.py) * Math.min(1, alpha);
      this.poseChar(v, rx, ry, facing, pose, now);
    };
    // ceux déjà affichés le restent (pas de clignotement), les nouveaux tant qu'il reste de la place
    let visibles = 0;
    for (const cl of s.state.clients) if (this.chars.has(`c${cl.id}`)) visibles++;
    for (const cl of s.state.clients) {
      if (!this.chars.has(`c${cl.id}`)) {
        if (visibles >= MAX_CLIENTS_VISIBLES) continue;
        visibles++;
      }
      const seat = cl.seat;
      const rest = cl.pause && cl.sit > 0 ? pauseSpot(s.state, s.content, cl) : null;
      const depth = rest
        ? this.sitterDepth(rest.e.uid, () => rest.point, cl.pause!.index)
        : seat && cl.sit > 0
          ? this.sitterDepth(seat.uid, (_def, e) => seatPointsOf(s.state, s.content, e)[seat.index] ?? null, seat.index)
          : undefined;
      const standingAt = rest?.def ?? (seat && s.content.equipment[s.state.equipment.find((q) => q.uid === seat.uid)?.defId ?? '']);
      // au mariage, les mariés se tiennent devant le pupitre (derrière, si la zone est retournée vers la salle)
      const zoneId = cl.scene?.role === 'marie' && s.state.scene?.type === 'mariage' ? s.state.scene.uid : undefined;
      const zone = zoneId !== undefined ? this.eqs.get(zoneId) : undefined;
      const zoneRot = zoneId !== undefined ? s.state.equipment.find((q) => q.uid === zoneId)?.rot : undefined;
      // les invités sur leur rang de chaises
      const siege = cl.phase === 'scene' && cl.scene?.siege && cl.scene.etape !== 'va' && cl.scene.etape !== 'sort' ? cl.scene.siege : undefined;
      const rotInvites = siege ? (s.state.equipment.find((q) => s.content.equipment[q.defId]?.mariage)?.rot ?? 0) : 0;
      const profondeur = zone
        ? zone.sprite.depth + (zoneRot === 2 ? -0.5 : 0.5) + cl.y / 1000
        : siege
          ? this.profondeurInvite(siege, rotInvites, cl.sit > 0)
          : depth;
      update(`c${cl.id}`, cl.npcId, cl.x, cl.y, cl.facing, {
        moving: cl.path.length > 0 && cl.sit === 0,
        sit: cl.sit,
        traine: cl.phase === 'traine' && !cl.ruine,
        ruine: !!cl.ruine,
        ko: cl.phase === 'ko',
        ...(cl.fete ? { fete: cl.fete.type } : cl.phase === 'court' ? { fete: 'jackpot' as const } : {}),
        ...(profondeur !== undefined ? { depth: profondeur } : {}),
        ...(standingAt?.debout ? { debout: true } : {}),
        ...(cl.phase === 'scene' && cl.scene?.role === 'public' && cl.scene.etape === 'attend' && s.state.scene ? { applaudit: true } : {}),
      }, cl.scene?.role === 'marie' ? (s.state.scene?.maries?.[0] === cl.id ? 'robe' : 'costume') : undefined);
      const view = this.chars.get(`c${cl.id}`)!;
      if (cl.earning) this.clientFx(cl.npcId, view);
      this.clientMarks(view, isCheating(cl), cl.expulsion, cl.volTotal ?? 0);
      this.propFx(view, inHand(cl, rest && cl.sit >= 1 ? rest.def.pause!.type : null), cl.facing);
    }
    for (const m of s.state.staff) {
      let extra: Pick<Pose, 'depth' | 'derriereTable'> = {};
      const e = m.sit > 0 && m.targetUid !== null ? s.state.equipment.find((q) => q.uid === m.targetUid) : undefined;
      const def = e && s.content.equipment[e.defId];
      const ev = e && this.eqs.get(e.uid);
      const d = def && e && def.croupier ? dealerPoint(def, e.x, e.y, e.rot) : null;
      if (def && e && ev && d) extra = this.dealerPose(def, e, d, ev.sprite.depth);
      // sa tenue change avec le lieu (tenues dans staff.json)
      const lieu = venueOf(s.state, s.content).numero;
      const tenueStaff = [...(s.content.staff[m.id]?.tenues ?? [])].reverse().find((t) => t.salle <= lieu);
      update(`s${m.uid}`, tenueStaff ? `${m.id}@${tenueStaff.salle}` : m.id, m.x, m.y, m.facing, { moving: m.path.length > 0, sit: m.sit, ...extra });
      this.propFx(this.chars.get(`s${m.uid}`)!, m.plateau ? 'plateau' : null, m.facing);
    }
    for (const [k, v] of this.chars)
      if (!seen.has(k)) {
        this.destroyChar(v);
        this.chars.delete(k);
      }
  }

  /** Dans la main : son verre, le plateau du serveur, ou une cigarette et ses ronds de fumée. */
  private propFx(v: CharView, key: string | null, facing: number): void {
    if (!key) {
      v.prop?.destroy();
      delete v.prop;
      return;
    }
    const fume = key === 'cigarette';
    const plateau = key === 'plateau';
    v.prop ??= this.add.image(0, 0, key);
    const side = facing < 0 ? -1 : 1;
    const now = this.time.now;
    // de temps en temps il lève son verre
    const sip = !fume && !plateau && Math.sin(now / 700 + v.phase) > 0.8 ? 5 : 0;
    v.prop
      .setTexture(key)
      .setFlipX(side < 0)
      .setPosition(v.sprite.x + side * (fume ? 8 : plateau ? 11 : 9), v.sprite.y - (fume ? 14 : plateau ? 17 : 10) - sip)
      .setDepth(v.sprite.depth + 0.002);
    if (!fume || now < (v.smokeAt ?? 0)) return;
    v.smokeAt = now + 600 + Math.random() * 500;
    const puff = this.add.circle(v.prop.x + side * 4, v.prop.y - 2, 2, 0xd8d8e0, 0.6).setDepth(8500);
    this.tweens.add({ targets: puff, x: puff.x + side * 6, y: puff.y - 22, scale: 2.6, alpha: 0, duration: 1500, onComplete: () => puff.destroy() });
  }

  /** Petits effets visuels propres à certains comportements (aucun effet sur l'argent). */
  private clientFx(npcId: string, v: CharView): void {
    const c = this.session.content;
    const npc = c.npcs[npcId];
    if (npc?.comportement !== 'monnaie-bizarre') return;
    const now = this.time.now;
    if (!v.fxAt) v.fxAt = now + 800 + Math.random() * 1500;
    if (now < v.fxAt) return;
    v.fxAt = now + 2500 + Math.random() * 2500;
    const list = c.comportements['monnaie-bizarre']?.textes ?? [];
    const text = list[Math.floor(Math.random() * list.length)];
    if (text) this.floatText(text, v.sprite.x, v.sprite.y - 30, '#9bf07a');
  }

  private poseChar(v: CharView, x: number, y: number, facing: number, pose: Pose, now: number): void {
    const w = this.toWorld(x, y);
    const feetY = w.y + FEET;
    // jeu joué debout (flipper) : ni tabouret, ni posture assise
    const sitting = pose.sit >= 0.5 && !pose.debout;
    const installing = pose.sit > 0 && pose.sit < 1 && !pose.debout;
    // monte sur le tabouret, avec un petit saut pendant qu'il s'installe
    const lift = pose.debout ? 0 : Math.round(SIT_RAISE * Math.min(1, pose.sit) + (installing ? Math.sin(Math.PI * pose.sit) * 5 : 0));
    let dy = -lift;
    let angle = 0;
    if (pose.ko) {
      // inconscient : image fixe (la tête ne bouge plus)
      if (v.mode === 'sheet') {
        if (v.sprite.anims.isPlaying || v.sprite.frame.name !== 'f0') v.sprite.stop().setFrame('f0');
        v.sprite.anims.currentAnim = null;
      }
      if (v.cropped) {
        v.cropped = false;
        v.sprite.setCrop();
      }
    } else if (v.mode === 'sheet') {
      const anim = `${v.tex}:${pose.moving ? 'walk' : sitting ? 'sit' : 'idle'}`;
      if (v.sprite.anims.currentAnim?.key !== anim) v.sprite.play(anim);
    } else {
      // Image simple : le jeu l'anime lui-même (rebond, balancement).
      const t = now * (pose.moving ? 11 : 3) + v.phase;
      if (pose.moving) {
        dy -= Math.round(Math.abs(Math.sin(t)) * 2);
        angle = Math.sin(t) * 5;
      } else if (sitting && !installing) {
        angle = Math.sin(t * 0.7) * 2;
      } else if (pose.debout && pose.sit >= 1) {
        angle = Math.sin(t * 2.5) * 4; // il secoue le flipper
      } else if (!installing) dy = Math.sin(t) > 0.6 ? -1 : 0;
      // Assis : on cache le bas des jambes, le corps repose sur le coussin du tabouret.
      if (sitting !== v.cropped) {
        v.cropped = sitting;
        if (sitting) v.sprite.setCrop(0, 0, v.sprite.width, v.sprite.height - 6);
        else v.sprite.setCrop();
      }
    }
    let feet = feetY;
    const dt = pose.derriereTable;
    if (dt && pose.sit > 0) {
      // collé à la table : le bas du corps passe derrière le plateau
      feet = dt.feetY + Math.round((1 - Math.min(1, pose.sit)) * (feetY - dt.feetY));
      dy = Math.min(0, dy + lift);
      if (!v.hands) v.hands = this.add.image(0, 0, 'mains').setOrigin(0.5, 0.5);
      v.hands
        .setVisible(pose.sit >= 1)
        .setPosition(Math.round(w.x), dt.handsY + Math.round(Math.sin(now * 6 + v.phase) * 0.6))
        .setDepth(dt.handsDepth);
    } else v.hands?.setVisible(false);
    if (pose.applaudit && Math.sin(now * 5 + v.phase * 3) > 0.55) dy -= 2;
    if (pose.fete === 'jackpot') {
      dy -= Math.round(Math.abs(Math.sin(now * 12 + v.phase)) * 3);
      angle = Math.sin(now * 9) * 6;
    } else if (pose.fete === 'grosse-mise') angle = Math.sin(now * 4) * 8; // il secoue la tête
    if (pose.ruine && !pose.fete && !pose.ko) angle = (facing < 0 ? -8 : 8) + Math.sin(now * 3) * 2; // voûté
    if (pose.fete === 'grosse-mise' || pose.ruine) v.sprite.setTint(0x9aa0c8);
    else if (v.sprite.isTinted) v.sprite.clearTint();
    if (pose.traine) {
      // tiré par le col : penché vers l'arrière, il se débat
      angle = (facing < 0 ? 18 : -18) + Math.sin(now * 25 + v.phase) * 6;
      dy = -2 - Math.round(Math.abs(Math.sin(now * 12)) * 2);
    }
    const depth = pose.depth ?? feetY;
    v.sprite.setPosition(Math.round(w.x), Math.round(feet + dy)).setAngle(angle).setFlipX(facing < 0).setDepth(depth);
    v.shadow.setVisible(pose.sit === 0 || !!pose.debout).setPosition(Math.round(w.x), Math.round(feetY - 1)).setDepth(depth - 0.5);
    if (v.bubble) {
      if (this.time.now > v.bubbleUntil) {
        v.bubble.destroy();
        v.bubble = null;
      } else v.bubble.setPosition(Math.round(w.x), Math.round(this.bulleY(feetY - lift - 34, v.bubbleH ?? 0)));
    }
  }

  private updatePlayer(dir: { dx: number; dy: number }): void {
    const s = this.session;
    const p = s.state.player;
    const pm = s.state.patronMariage ?? s.state.patronSpectacle;
    const moving = !!(dir.dx || dir.dy) || s.state.patronEscorte != null || !!pm?.path.length || !!s.state.patronMariage?.fin;
    const v = this.player;
    let facing = pm ? pm.facing : dir.dx < -0.1 ? -1 : dir.dx > 0.1 ? 1 : v.sprite.flipX ? -1 : 1;
    // jackpot ou gros gain : il saute de joie sur place (il ne court plus)
    const saute = !!s.state.patronCourse || (!!s.state.patronJackpot && !s.state.patronKO);
    if (!moving && !pm && !saute) {
      // Sur la place du croupier : il s'assoit à la table, comme un croupier.
      for (const e of tables(s.state, s.content)) {
        if (!patronDeals(s.state, s.content, e)) continue;
        const def = s.content.equipment[e.defId]!;
        const d = dealerPoint(def, e.x, e.y, e.rot)!;
        const cx = (e.x + rotatedSize(def, e.rot)[0] / 2) / SUB;
        if (Math.abs(cx - p.x) > 0.15) facing = cx > p.x ? 1 : -1;
        const ev = this.eqs.get(e.uid);
        const extra = ev ? this.dealerPose(def, e, d, ev.sprite.depth) : {};
        this.poseChar(v, d[0] / SUB, d[1] / SUB, facing, { moving: false, sit: 1, ...extra }, this.time.now / 1000);
        // petit effet : une carte s'envole de ses mains de temps en temps
        if (this.time.now > this.dealFxAt) {
          this.dealFxAt = this.time.now + 1100;
          this.floatText('🃏', v.sprite.x + (Math.random() - 0.5) * 14, v.sprite.y - 34, '#ffe066');
        }
        return;
      }
    }
    this.poseChar(v, p.x, p.y, facing, { moving: moving && !s.state.patronKO, sit: 0, ko: !!s.state.patronKO, ...(saute ? { fete: 'jackpot' as const } : {}) }, this.time.now / 1000);
    const act = s.state.patronAction;
    if (act?.type === 'expulser') this.progressBar(v.sprite.x, v.sprite.y - 36, act.progress, 0xff6a6a);
  }

  // ---------- Événements visuels ----------

  private handleEvent(e: SimEvent): void {
    switch (e.type) {
      case 'say': {
        const v = this.chars.get(`c${e.clientId}`);
        if (!v) break;
        // pas trop de bulles à la fois : les messages importants (jackpot, expulsion…) passent avant les autres
        const prio = e.prio ?? 3;
        const maintenant = this.time.now;
        const vues: { v: CharView; a: BulleActive }[] = [];
        for (const [cle, o] of this.chars) {
          if (!cle.startsWith('c') || o === v || !o.bubble || maintenant > o.bubbleUntil) continue;
          vues.push({ v: o, a: { prio: o.bubblePrio ?? 3, reste: o.bubbleUntil - maintenant } });
        }
        const choix = accepterBulle(this.session.state.clients.length, vues.map((q) => q.a), prio, Math.random());
        if (choix === false) break;
        if (typeof choix === 'number') {
          const out = vues[choix]!.v;
          out.bubble?.destroy();
          out.bubble = null;
        }
        this.showBubble(v, e.text, e.mood === 'colere', prio < 3);
        v.bubblePrio = v.bubble ? prio : undefined;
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
      case 'bonus':
        if (e.amount >= 0) this.floatText(`${e.texte} : +${formatMoney(e.amount)}`, this.player.sprite.x, this.player.sprite.y - 34, '#ffe066');
        else this.floatText(`${e.texte} : −${formatMoney(-e.amount)}`, this.player.sprite.x, this.player.sprite.y - 34, '#ff8a8a');
        sfx.coin();
        break;
      case 'pourboire': {
        const v = this.chars.get(`c${e.clientId}`);
        if (v) this.coinsTo(v.sprite.x, v.sprite.y - 14, this.player, e.amount, true);
        if (v) this.floatText(`Pourboire +${formatMoney(e.amount)}`, v.sprite.x, v.sprite.y - 34, '#ffe066');
        break;
      }
      case 'meca':
        if (e.quoi === 'debut' || e.quoi === 'cadeau') {
          // confettis au-dessus de la salle visible
          const cam = this.cameras.main;
          for (let i = 0; i < 2; i++)
            this.time.delayedCall(i * 400, () => this.fireworks(cam.worldView.x + cam.worldView.width * (0.2 + Math.random() * 0.6), cam.worldView.y + cam.worldView.height * (0.2 + Math.random() * 0.3)));
          this.cameras.main.shake(200, 0.003);
        }
        break;
      case 'carte':
        sfx.buy();
        break;
      case 'panne': {
        const v = this.eqs.get(e.uid);
        if (v) this.floatText('Panne !', v.sprite.x, v.sprite.y - v.sprite.displayHeight * v.sprite.originY - 18, '#ffb84a');
        sfx.panne();
        break;
      }
      case 'repare': {
        const v = this.eqs.get(e.uid);
        if (v) this.floatText(e.by === 'client' ? 'Réparé gratis !' : 'Réparé !', v.sprite.x, v.sprite.y - v.sprite.displayHeight * v.sprite.originY - 4, '#a8f0a0');
        if (e.by === 'patron') sfx.place();
        break;
      }
      case 'servi': {
        const v = this.chars.get(`c${e.clientId}`);
        if (v) this.floatText('Santé !', v.sprite.x, v.sprite.y - 32, '#9ad8f0');
        sfx.boisson();
        break;
      }
      case 'vol': {
        const v = this.chars.get(`c${e.clientId}`);
        if (v) this.floatText(`−${formatMoney(e.amount)}`, v.sprite.x, v.sprite.y - 46, '#ff6a6a');
        break;
      }
      case 'jackpot': {
        const v = this.chars.get(`c${e.clientId}`);
        const dur = (this.session.content.regles.jackpot.ramassage * 1000) / Math.max(1, this.session.speed);
        if (v) this.jackpotCoins(v, e.machine, dur);
        this.flash.set(e.uid, this.time.now + Math.max(1500, dur));
        const eq = this.eqs.get(e.uid);
        if (eq) this.fireworks(eq.sprite.x, eq.sprite.y - eq.sprite.displayHeight * eq.sprite.originY);
        const x = v?.sprite.x ?? this.player.sprite.x;
        const y = (v?.sprite.y ?? this.player.sprite.y) - 62;
        this.bigText('JACKPOT !', x, y, '#ffd75e');
        if (e.amount > 0) this.time.delayedCall(350, () => this.floatText(`−${formatMoney(e.amount)}`, x, y + 16, '#ff6a6a'));
        this.startCri(e.cri, (this.session.content.regles.jackpot.criPatron * 1000) / Math.max(1, this.session.speed));
        sfx.jackpot();
        sfx.cri();
        this.cameras.main.shake(350, 0.006);
        vibrate(120);
        break;
      }
      case 'grosse-mise': {
        const v = this.chars.get(`c${e.clientId}`);
        if (v) {
          this.bigText('GROS GAIN !', v.sprite.x, v.sprite.y - 62, '#ffd75e');
          this.coinsGeyser(v.sprite.x, v.sprite.y - 14);
          this.time.delayedCall(450, () => this.bigText(`+${formatMoney(e.amount)}`, v.sprite.x, v.sprite.y - 40, '#ffe680'));
          this.coinsTo(v.sprite.x, v.sprite.y - 14, this.player, e.amount, true);
        }
        this.cameras.main.shake(200, 0.004);
        sfx.grosseMise();
        break;
      }
      case 'patron-dit':
        this.showBubble(this.player, e.text, e.mood === 'colere');
        break;
      case 'scene':
        if (e.quoi === 'oui') this.spectacle.confettis(e.uid);
        break;
      case 'scene-dit':
        if (e.qui === 'patron') this.showBubble(this.player, e.text, false);
        else this.spectacle.dit(e.text);
        break;
      case 'expulse': {
        const v = this.chars.get(`c${e.clientId}`);
        if (v) this.floatText('Attrapé !', v.sprite.x, v.sprite.y - 32, '#ff8a8a');
        sfx.sifflet();
        if (e.by === 'patron') vibrate(20);
        break;
      }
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

  /** Une bulle de dialogue, pointe en (0, 0). */
  private buildBubble(text: string, angry: boolean): { c: Phaser.GameObjects.Container; w: number; h: number } {
    const k = this.cssToWorld;
    const petit = window.innerHeight <= 500; // téléphone : bulles plus petites
    const label = this.add
      .text(0, 0, text, {
        fontFamily: FONT,
        fontSize: `${(petit ? 9.5 : 13) * k}px`,
        color: '#1a1020',
        align: 'center',
        wordWrap: { width: (petit ? 100 : 150) * k },
      })
      .setOrigin(0.5, 1)
      .setResolution(this.zoomLevel * 1.5);
    const pad = (petit ? 4 : 6) * k;
    const bw = label.width + pad * 2;
    const bh = label.height + pad * 2;
    const g = this.add.graphics();
    g.fillStyle(angry ? 0xffe0e0 : 0xfffbea, 1);
    g.lineStyle(Math.max(1, 2 * k), angry ? 0xc0303a : 0x1a1020, 1);
    g.fillRoundedRect(-bw / 2, -bh - 5 * k, bw, bh, 6 * k);
    g.strokeRoundedRect(-bw / 2, -bh - 5 * k, bw, bh, 6 * k);
    g.fillTriangle(-4 * k, -5.5 * k, 4 * k, -5.5 * k, 0, 0);
    label.setPosition(0, -5 * k - pad);
    return { c: this.add.container(0, 0, [g, label]).setDepth(10000), w: bw, h: bh + 5 * k };
  }

  private showBubble(v: CharView, text: string, angry: boolean, important = false): void {
    const k = this.cssToWorld;
    const petit = window.innerHeight <= 500; // téléphone : bulles plus petites
    const label = this.add
      .text(0, 0, text, {
        fontFamily: FONT,
        fontSize: `${(petit ? 9.5 : 13) * k}px`,
        color: '#1a1020',
        align: 'center',
        wordWrap: { width: (petit ? 100 : 150) * k },
      })
      .setOrigin(0.5, 1)
      .setResolution(this.zoomLevel * 1.5);
    const pad = (petit ? 4 : 6) * k;
    const bw = label.width + pad * 2;
    const bh = label.height + pad * 2;
    // Pas de bulles qui se chevauchent : une réplique en colère remplace la voisine, une bavarde attend son tour.
    for (const o of this.chars.values()) {
      if (o === v || !o.bubble) continue;
      const near = Math.abs(o.sprite.x - v.sprite.x) < (bw + o.bubbleW) / 2 + 4 * k && Math.abs(o.sprite.y - v.sprite.y) < 60 * k;
      if (!near) continue;
      if (!angry && !important) {
        label.destroy();
        return;
      }
      o.bubble.destroy();
      o.bubble = null;
    }
    v.bubble?.destroy();
    v.bubbleW = bw;
    v.bubbleH = bh + 5 * k;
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

  /** Pointe d'une bulle : au-dessus de la tête, mais jamais cachée sous la barre du haut de l'écran (téléphone). */
  private bulleY(y: number, h: number): number {
    const haut = this.cameras.main.worldView.y + 72 * this.cssToWorld;
    return Math.max(y, haut + h);
  }

  private floatText(text: string, x: number, y: number, color: string): void {
    const t = this.makeText(text, 15, color).setOrigin(0.5, 1).setPosition(x, y).setDepth(10001);
    this.tweens.add({ targets: t, y: y - 18, alpha: 0, duration: 1100, ease: 'Cubic.easeOut', onComplete: () => t.destroy() });
  }

  /** Gros titre qui surgit (JACKPOT !, GROS GAIN !), puis s'envole. */
  private bigText(text: string, x: number, y: number, color: string): void {
    const t = this.makeText(text, 24, color).setOrigin(0.5, 1).setPosition(x, y).setDepth(10002).setScale(0.2);
    this.tweens.add({
      targets: t,
      scale: 1,
      duration: 380,
      ease: 'Back.easeOut',
      onComplete: () => this.tweens.add({ targets: t, y: y - 22, alpha: 0, delay: 900, duration: 700, ease: 'Cubic.easeIn', onComplete: () => t.destroy() }),
    });
  }

  /**
   * Jackpot : les pièces pleuvent sur le gagnant (machine à sous) ou jaillissent de la table en montagne autour de lui,
   * puis il les ramasse une à une pendant `dur` ms.
   */
  private jackpotCoins(v: CharView, machine: boolean, dur: number): void {
    const n = machine ? 34 : 48;
    const fall = Math.min(1100, dur * 0.4);
    const cx = v.sprite.x;
    const base = v.sprite.y;
    const spread = machine ? 12 : 17;
    for (let i = 0; i < n; i++) {
      const r = Math.sqrt(Math.random());
      const a = Math.random() * Math.PI * 2;
      const lx = cx + Math.cos(a) * r * spread;
      // plus haut au milieu : un tas, ou une vraie montagne à une table
      const ly = base + Math.sin(a) * r * spread * 0.45 - (1 - r) * (machine ? 7 : 16) - Math.random() * 2;
      const sx = machine ? lx + (Math.random() - 0.5) * 8 : cx + (Math.random() - 0.5) * 10;
      const sy = machine ? base - 60 - Math.random() * 40 : base - 12;
      const coin = this.add
        .image(sx, sy, 'coin')
        .setDepth(v.sprite.depth + (Math.sin(a) > 0 ? 0.3 : -0.3))
        .setVisible(false);
      const prog = { t: 0 };
      const hop = 14 + Math.random() * 18;
      this.tweens.add({
        targets: prog,
        t: 1,
        delay: (i / n) * fall * 0.7,
        duration: fall * 0.3,
        ease: machine ? 'Bounce.easeOut' : 'Sine.easeOut',
        onStart: () => coin.setVisible(true),
        onUpdate: () => {
          const t = prog.t;
          coin.setPosition(sx + (lx - sx) * t, sy + (ly - sy) * t - (machine ? 0 : Math.sin(Math.PI * t) * hop));
        },
      });
      // il ramasse : les pièces filent vers lui une à une
      this.tweens.add({
        targets: coin,
        x: cx,
        y: base - 14,
        scale: 0.4,
        alpha: 0.5,
        delay: fall + (1 - i / n) * Math.max(200, dur - fall - 250),
        duration: 200,
        ease: 'Cubic.easeIn',
        onComplete: () => coin.destroy(),
      });
    }
  }

  /** Le patron hurle (jackpot) : bulle, puis l'effet « cri » pendant `dur` ms. */
  private startCri(text: string, dur: number): void {
    const now = this.time.now;
    this.criUntil = now + dur;
    this.criDur = dur;
    this.showBubble(this.player, text, true);
    this.player.bubbleUntil = now + dur;
  }

  /** Repères du patron (anneau, flèche) et effets de tous les personnages (cri, rire, évanouissement). */
  private patronFx(): void {
    const now = this.time.now;
    const st = this.session.state;
    const s = this.player.sprite;
    const sh = this.player.shadow;
    const pulse = Math.sin(now / 260);
    this.ring
      .setVisible(sh.visible && s.visible && !st.patronKO)
      .setPosition(sh.x, sh.y)
      .setScale(1 + pulse * 0.08)
      .setAlpha(0.75 + pulse * 0.25)
      .setDepth(sh.depth + 0.1);
    this.arrow
      .setVisible(s.visible && !this.player.bubble && now > this.criUntil)
      .setPosition(s.x, s.y - (st.patronKO && now > this.criUntil ? 24 : 34) + Math.round(Math.sin(now / 200) * 1.5));
    // le patron : cri, puis évanoui ; ou fou rire en courant
    const criant = !!st.patronJackpot && !st.patronKO;
    const patronKind: FxKind | null = criant ? 'cri' : st.patronCourse ? 'rire' : st.patronKO ? 'ko' : null;
    this.applyFx(this.player, patronKind, this.criDur, now);
    // les clients : cri de la grosse mise, puis évanoui
    const dur = (this.session.content.regles.grosseMise.duree * 1000) / Math.max(1, this.session.speed);
    const vivants = new Set<CharView>([this.player]);
    for (const cl of st.clients) {
      const v = this.chars.get(`c${cl.id}`);
      if (!v) continue;
      vivants.add(v);
      this.applyFx(v, cl.fete?.type === 'grosse-mise' ? 'cri' : cl.phase === 'ko' ? 'ko' : null, dur, now);
    }
    for (const v of [...this.charFx.keys()]) if (!vivants.has(v)) this.clearFx(v);
  }

  private clearFx(v: CharView): void {
    const f = this.charFx.get(v);
    if (!f) return;
    f.head?.destroy();
    f.g.destroy();
    this.charFx.delete(v);
  }

  private applyFx(v: CharView, kind: FxKind | null, dur: number, now: number): void {
    let f = this.charFx.get(v);
    if (f && f.kind !== kind) {
      this.clearFx(v);
      f = undefined;
    }
    if (!kind) return;
    if (!f) {
      f = { kind, start: now, dur: Math.max(300, dur), head: null, g: this.add.graphics(), hairAt: 0 };
      this.charFx.set(v, f);
    }
    if (kind === 'ko') this.drawKO(v, f, now);
    else this.drawHead(v, f, now);
  }

  /**
   * Tête agrandie depuis le cou (elle grossit vers le haut) : cri (bouche grande ouverte, mains qui arrachent les cheveux)
   * ou fou rire (tête renversée en arrière, bouche ouverte).
   */
  private drawHead(v: CharView, f: CharFx, now: number): void {
    const s = v.sprite;
    const cri = f.kind === 'cri';
    const k = Math.min(1, (now - f.start) / f.dur);
    const grow = cri ? (k < 0.12 ? k / 0.12 : k > 0.88 ? (1 - k) / 0.12 : 1) : Math.min(1, (now - f.start) / 200);
    const sc = cri ? 1 + 0.9 * grow + Math.sin(now / 45) * 0.07 * grow : 1 + 0.15 * grow;
    const dir = s.flipX ? -1 : 1;
    if (cri) s.setAngle(Math.sin(now / 30) * 4 * grow); // le corps tremble de rage
    const FRAME = 32;
    const NECK = 19;
    const neckY = s.y - (FRAME - NECK);
    // rire : tête renversée en arrière
    const tilt = cri ? Math.sin(now / 55) * 5 * grow : -dir * (22 + Math.sin(now / 60) * 6) * grow;
    f.head ??= this.add.sprite(0, 0, s.texture.key, s.frame.name);
    f.head
      .setTexture(s.texture.key, s.frame.name)
      .setCrop(0, 0, FRAME, NECK)
      .setOrigin(0.5, NECK / FRAME)
      .setFlipX(s.flipX)
      .setPosition(s.x, neckY)
      .setScale(sc)
      .setAngle(tilt)
      .setTint(s.isTinted ? 0x9aa0c8 : 0xffffff)
      .setDepth(s.depth + 0.05)
      .setVisible(s.visible);
    // bouche grande ouverte, tournée avec la tête
    const g = f.g.clear().setDepth(s.depth + 0.06);
    const rad = (tilt * Math.PI) / 180;
    const ox = dir * 2.5 * sc;
    const oy = -3.2 * sc;
    const mx = s.x + ox * Math.cos(rad) - oy * Math.sin(rad);
    const my = neckY + ox * Math.sin(rad) + oy * Math.cos(rad);
    const open = (cri ? 2.4 + 1.6 * Math.abs(Math.sin(now / 70)) : 2 + 1.4 * Math.abs(Math.sin(now / 50))) * sc;
    g.fillStyle(0x1a1020, 1).fillEllipse(mx, my, 4.4 * sc, open + 1);
    g.fillStyle(0x3a0a18, 1).fillEllipse(mx, my, 3.4 * sc, open - 0.4);
    if (!cri) g.fillStyle(0xffffff, 1).fillRect(mx - 1.5 * sc, my - open / 2 + 0.3, 3 * sc, 0.9); // dents du haut
    g.fillStyle(0xd84a5a, 1).fillEllipse(mx, my + open * 0.25, 2.4 * sc, open * 0.35);
    if (v.bubble) v.bubble.y -= Math.round(14 * (sc - 1));
    if (!cri) return;
    // mains qui tirent les cheveux
    const pull = Math.sin(now / 60) * 2;
    for (const side of [-1, 1]) {
      const hx = s.x + side * (8.5 * sc + 1);
      const hy = neckY - 11 * sc + pull * side;
      g.fillStyle(0x1a1020, 1).fillRect(hx - 2.5, hy - 2.5, 5, 5);
      g.fillStyle(0xf0c8a0, 1).fillRect(hx - 1.5, hy - 1.5, 3, 3);
    }
    // des mèches s'envolent
    if (grow > 0.5 && now > f.hairAt) {
      f.hairAt = now + 90;
      for (let i = 0; i < 2; i++) {
        const x0 = s.x + (Math.random() - 0.5) * 12 * sc;
        const y0 = neckY - 14 * sc;
        const hair = this.add.rectangle(x0, y0, 1, 3, 0x1a1418).setDepth(10001).setAngle(Math.random() * 180);
        const vx = (x0 - s.x) * 1.5 + (Math.random() - 0.5) * 14;
        const prog = { t: 0 };
        this.tweens.add({
          targets: prog,
          t: 1,
          duration: 650,
          onUpdate: () => {
            const t = prog.t;
            hair.setPosition(x0 + vx * t, y0 - 16 * t + 30 * t * t).setAngle(hair.angle + 12).setAlpha(1 - t * t);
          },
          onComplete: () => hair.destroy(),
        });
      }
    }
  }

  /** Évanoui : allongé par terre, les yeux en croix, des étoiles qui tournent autour de la tête. */
  private drawKO(v: CharView, f: CharFx, now: number): void {
    const s = v.sprite;
    const flip = s.flipX ? -1 : 1;
    const LIFT = 9;
    s.setAngle(-90 * flip).setY(s.y - LIFT);
    // un point de l'image (par rapport aux pieds), tourné comme le corps allongé
    const at = (x: number, y: number) => {
      const lx = x * flip;
      return flip > 0 ? { x: s.x + y, y: s.y - lx } : { x: s.x - y, y: s.y + lx };
    };
    const g = f.g.clear().setDepth(s.depth + 0.06);
    // yeux de l'image : colonnes 16 et 20, lignes 12-13 (sur 32). On les efface (couleur de la peau), puis petite croix 3 × 3 dessus.
    if (f.skin === undefined) {
      const px = this.textures.getPixel(18, 12, s.texture.key, s.frame.name);
      f.skin = px && px.alpha > 0 ? px.color : null;
    }
    const pixel = (col: number, row: number) => {
      const p = at(col - 16 + 0.5, row - 32 + 0.5);
      return [Math.floor(p.x), Math.floor(p.y)] as const;
    };
    for (const col of [16, 20]) {
      if (f.skin != null) {
        g.fillStyle(f.skin, 1);
        for (const row of [12, 13]) {
          const [x, y] = pixel(col, row);
          g.fillRect(x, y, 1, 1);
        }
      }
      const p = at(col - 16 + 0.5, -19);
      const cx = Math.floor(p.x);
      const cy = Math.floor(p.y);
      g.fillStyle(0x1a1020, 1);
      for (const [dx, dy] of [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]] as const) g.fillRect(cx + dx, cy + dy, 1, 1);
    }
    const head = at(2, -22);
    for (let i = 0; i < 3; i++) {
      const a = now / 300 + (i * Math.PI * 2) / 3;
      const x = head.x + Math.cos(a) * 7;
      const y = head.y - 9 + Math.sin(a) * 2.5;
      g.fillStyle(0xffe066, 1).fillRect(x - 1, y - 1, 2, 2);
      g.fillStyle(0xffe066, 0.6).fillRect(x - 2, y - 0.5, 4, 1);
    }
    v.shadow.setVisible(false);
    if (v.bubble) v.bubble.y += LIFT + 6;
  }

  /** Feux d'artifice au-dessus du jeu qui a fait jackpot. */
  private fireworks(x: number, y: number): void {
    const colors = [0xffd75e, 0xff5a7a, 0x7ad8ff, 0x9af07a, 0xd07aff, 0xffffff];
    for (let r = 0; r < 8; r++) {
      this.time.delayedCall(r * 280 + Math.random() * 120, () => {
        const sx = x + (Math.random() - 0.5) * 24;
        const ex = sx + (Math.random() - 0.5) * 40;
        const ey = y - 40 - Math.random() * 45;
        const col = colors[Math.floor(Math.random() * colors.length)]!;
        const rocket = this.add.rectangle(sx, y, 2, 4, 0xfff2c0).setDepth(10003);
        sfx.fusee();
        this.tweens.add({
          targets: rocket,
          x: ex,
          y: ey,
          duration: 420,
          ease: 'Quad.easeOut',
          onComplete: () => {
            rocket.destroy();
            sfx.pop();
            const n = 18;
            for (let i = 0; i < n; i++) {
              const a = (i / n) * Math.PI * 2;
              const sp = 16 + Math.random() * 12;
              const p = this.add.rectangle(ex, ey, 2, 2, i % 3 ? col : 0xffffff).setDepth(10003);
              const prog = { t: 0 };
              this.tweens.add({
                targets: prog,
                t: 1,
                duration: 900,
                ease: 'Quad.easeOut',
                onUpdate: () => {
                  const t = prog.t;
                  p.setPosition(ex + Math.cos(a) * sp * t, ey + Math.sin(a) * sp * t + 16 * t * t).setAlpha(1 - t * t);
                },
                onComplete: () => p.destroy(),
              });
            }
          },
        });
      });
    }
  }

  /** Gros gain : des pièces jaillissent en gerbe et retombent autour du client. */
  private coinsGeyser(x: number, y: number): void {
    for (let i = 0; i < 26; i++) {
      const coin = this.add.image(x, y, 'coin').setDepth(9700).setVisible(false);
      const dx = (Math.random() - 0.5) * 70;
      const haut = 34 + Math.random() * 46;
      const prog = { t: 0 };
      this.tweens.add({
        targets: prog,
        t: 1,
        delay: i * 22,
        duration: 700 + Math.random() * 300,
        ease: 'Linear',
        onStart: () => coin.setVisible(true),
        onUpdate: () => {
          const t = prog.t;
          coin.setPosition(x + dx * t, y - 4 * haut * t * (1 - t) + 16 * t * t);
          coin.setAngle(t * 540);
        },
        onComplete: () => this.tweens.add({ targets: coin, alpha: 0, duration: 250, onComplete: () => coin.destroy() }),
      });
    }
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
      this.cacherFantome();
      for (const t of this.fxLabels.values()) t.setVisible(false);
      return;
    }
    const v = this.venue();
    const W = v.largeur * SUB;
    const owned = ownedMask({ venue: v, zones: s.state.zones });
    // quadrillage en petites cases (plus marqué tous les 2 : cases du décor)
    for (let y = 0; y < v.hauteur * SUB; y++)
      for (let x = 0; x < W; x++) {
        if (!owned[y * W + x]) continue;
        g.lineStyle(1, 0xffffff, 0.07);
        g.strokeRect(this.ox + x * S, this.oy + y * S, S, S);
      }
    g.lineStyle(1, 0xffffff, 0.14);
    for (let y = 0; y < v.hauteur; y++)
      for (let x = 0; x < v.largeur; x++) if (owned[y * SUB * W + x * SUB]) g.strokeRect(this.ox + x * T, this.oy + y * T, T, T);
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
        for (const { cell } of shapeCells(def, e.x, e.y, e.rot)) g.strokeRect(this.ox + cell[0] * S, this.oy + cell[1] * S, S, S);
      }
    }
    this.drawEffectLabels(b);
    if (b.mode !== 'place') {
      this.cacherFantome();
      return;
    }
    const def = s.content.equipment[b.defId];
    if (!def) return;
    // Zone d'effet d'une décoration (bar, toilettes…).
    if (def.aura) {
      const r = rectOf(def, b);
      const k = def.aura.rayon * SUB;
      const good = (def.aura.patience ?? 0) + (def.aura.revenu ?? 0) + (def.aura.machines ?? 0) >= 0;
      g.fillStyle(good ? 0x6ad8ff : 0xff8a5a, 0.1);
      g.fillRect(this.ox + (r.x0 - k) * S, this.oy + (r.y0 - k) * S, (r.x1 - r.x0 + 1 + 2 * k) * S, (r.y1 - r.y0 + 1 + 2 * k) * S);
      g.lineStyle(1, good ? 0x6ad8ff : 0xff8a5a, 0.6);
      g.strokeRect(this.ox + (r.x0 - k) * S, this.oy + (r.y0 - k) * S, (r.x1 - r.x0 + 1 + 2 * k) * S, (r.y1 - r.y0 + 1 + 2 * k) * S);
    }
    const color = b.check.ok ? 0x3ad870 : 0xff4a4a;
    for (const { cell, kind } of shapeCells(def, b.x, b.y, b.rot)) {
      g.fillStyle(color, kind === 'T' ? 0.35 : kind === 'A' ? 0.12 : 0.2);
      g.fillRect(this.ox + cell[0] * S, this.oy + cell[1] * S, S, S);
      if (kind === 'D') {
        g.lineStyle(2, color, 0.9);
        g.strokeRect(this.ox + cell[0] * S + 1, this.oy + cell[1] * S + 1, S - 2, S - 2);
      }
    }
    g.lineStyle(2, color, 0.9);
    for (const p of seatPoints(def, b.x, b.y, b.rot)) {
      const w = this.subToWorld(p);
      g.strokeCircle(w.x, w.y, 4);
    }
    this.placeEquipmentSprite(this.ghost, def, b.x, b.y, b.rot);
    this.ghost.setVisible(true).setDepth(9001.5).setAlpha(0.8);
    if (b.check.ok) this.ghost.clearTint();
    else this.ghost.setTint(0xff8080);
    // zone de mariage : ses chaises et son allée apparaissent aussi dans l'aperçu
    this.placerChaises(this.ghostChaises, def, { defId: b.defId, x: b.x, y: b.y, rot: b.rot }, true);
    for (const ch of this.ghostChaises.chaises) {
      ch.setAlpha(0.8);
      if (b.check.ok) ch.clearTint();
      else ch.setTint(0xff8080);
    }
    if (def.fond && this.textures.exists(`eq:${def.fond}`)) {
      this.ghostSol ??= this.add.image(0, 0, `eq:${def.fond}`);
      const body = bodyRect(def, b.x, b.y, b.rot);
      this.ghostSol
        .setTexture(`eq:${def.fond}`)
        .setPosition(this.ox + (body.x + body.w / 2) * S, this.oy + (body.y + body.h / 2) * S)
        .setAngle(b.rot * 90)
        .setDepth(9000.5)
        .setAlpha(0.8)
        .setVisible(true);
      if (b.check.ok) this.ghostSol.clearTint();
      else this.ghostSol.setTint(0xff8080);
    } else this.ghostSol?.setVisible(false);
  }

  /** Effets d'agencement au-dessus de chaque jeu ; en plaçant un objet, on voit ce qu'il changerait. */
  private drawEffectLabels(b: ReturnType<Session['build']['get']>): void {
    const s = this.session;
    let map = layoutBonusMap(s.state, s.content);
    if (b.mode === 'place') {
      const key = `${b.defId},${b.x},${b.y},${b.rot},${b.movingUid},${s.state.equipment.length}`;
      if (this.ghostBonus?.key !== key) {
        const others = s.state.equipment.filter((e) => e.uid !== b.movingUid);
        const ghost = { ...others[0]!, uid: -1, defId: b.defId, x: b.x, y: b.y, rot: b.rot };
        this.ghostBonus = { key, map: layoutBonuses(s.content, [...others, ghost], decoMult(s.state, s.content)) };
      }
      map = this.ghostBonus.map;
    }
    // Le texte est dessiné à la taille du zoom : on le refait quand le zoom change.
    if (this.labelZoom !== this.zoomLevel) {
      for (const t of this.fxLabels.values()) t.destroy();
      this.fxLabels.clear();
      this.labelZoom = this.zoomLevel;
    }
    const shown = new Set<number>();
    const place = (uid: number, x: number, y: number) => {
      const bonus = map.get(uid);
      if (!bonus?.labels.length) return;
      shown.add(uid);
      let t = this.fxLabels.get(uid);
      if (!t) {
        t = this.makeText('', 11, '#a8f0a0').setOrigin(0.5, 1).setDepth(9550);
        this.fxLabels.set(uid, t);
      }
      const bad = bonus.labels.some((l) => !l.bon);
      const good = bonus.labels.some((l) => l.bon);
      t.setText(bonus.labels.map((l) => l.texte))
        .setColor(bad && !good ? '#ff9a8a' : bad ? '#ffd84a' : '#a8f0a0')
        .setPosition(Math.round(x), Math.round(y))
        .setVisible(true);
    };
    for (const e of s.state.equipment) {
      if (b.mode === 'place' && b.movingUid === e.uid) continue;
      const v = this.eqs.get(e.uid);
      if (v) place(e.uid, v.sprite.x, v.sprite.y - v.sprite.displayHeight * v.sprite.originY - 2);
    }
    if (b.mode === 'place' && this.ghost.visible) place(-1, this.ghost.x, this.ghost.y - this.ghost.displayHeight * this.ghost.originY - 2);
    for (const [uid, t] of this.fxLabels)
      if (!shown.has(uid)) {
        if (s.state.equipment.some((e) => e.uid === uid) || uid === -1) t.setVisible(false);
        else {
          t.destroy();
          this.fxLabels.delete(uid);
        }
      }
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

  /**
   * Zoom entier (pixel art net), réglé par lieu dans venues.json (camera.casesVisibles) selon la taille de la salle de départ :
   * petite salle (cave) = zoom fort qui suit le patron ; salle de 11 × 7 = on la voit presque entière.
   * Casino agrandi : même zoom, et la caméra suit le patron d'une pièce à l'autre au lieu de tout montrer.
   */
  layoutCamera(): void {
    const building = this.session.build.get().mode !== 'off';
    const H = this.scale.height;
    const v = this.venue();
    this.cameraVenue = v.id;
    const rows = v.camera?.casesVisibles ?? TILES_VISIBLE;
    const near = Math.max(1, Math.round(H / (T * rows)));
    const dpr = (this.game.registry.get('dpr') as number) || 1;
    const avant = this.zoomLevel;
    if (estTelephone(H / dpr)) {
      // Téléphone : on recule beaucoup. Le zoom entier le plus fort qui montre toute la salle de départ (murs et bandeau compris),
      // sans jamais descendre sous 1 pixel d'écran par pixel du décor ; pareil en aménagement.
      const b = this.bounds;
      const salle = (b.maxY - b.minY) / T + 1.5;
      const tout = b.maxY > b.minY ? Math.floor(H / (T * salle)) : near;
      this.zoomLevel = Math.max(1, Math.round(dpr), Math.min(near, tout));
    } else {
      // En aménagement, on recule d'un cran pour voir plus large.
      this.zoomLevel = building ? Math.max(1, near - 1) : near;
    }
    this.cssToWorld = dpr / this.zoomLevel;
    this.cameras.main.setZoom(this.zoomLevel);
    if (avant !== this.zoomLevel || !this.camReady) this.camReady = false;
  }

  private updateCamera(dt: number): void {
    const cam = this.cameras.main;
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
    const { minX, maxX, minY, maxY } = this.bounds;
    const vw = cam.width / cam.zoom;
    const vh = cam.height / cam.zoom;
    // les menus HTML sont réduits sur téléphone (echelle.ts) : le bandeau et la boîte du tutoriel aussi
    const ui = echelleInterface(window.visualViewport?.height ?? window.innerHeight);
    const hud = 56 * ui * this.cssToWorld; // hauteur du bandeau, en unités du monde
    // tutoriel : la boîte du Parrain occupe le bas de l'écran, la salle peut remonter au-dessus
    const bas = this.session.state.tuto && !building ? 84 * ui * this.cssToWorld : 0;
    const p = this.toWorld(this.session.state.player.x, this.session.state.player.y);
    const wantX = building ? this.panX : p.x;
    const wantY = building ? this.panY : p.y - hud / 2 + bas / 2;
    const clamp = (val: number, lo: number, hi: number, view: number) =>
      hi - lo <= view ? (lo + hi) / 2 : Phaser.Math.Clamp(val, lo + view / 2, hi - view / 2);
    const tx = clamp(wantX, minX, maxX, vw);
    const ty = clamp(wantY, minY - hud, maxY + bas, vh);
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
