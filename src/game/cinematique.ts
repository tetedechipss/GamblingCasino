// Moteur des cinématiques et décor animé de la page d'accueil.
// Une cinématique est une liste d'étapes lues dans cinematiques.json (marcher, parler, fondu, changer de décor…), jouée
// avec les personnages pixel art du jeu : pas de vidéo. La scène a son propre décor, sa caméra et ses images ;
// le jeu (RoomScene) est caché et gelé pendant ce temps.
import Phaser from 'phaser';
import type { Session } from '../app/session.ts';
import { tenueOf } from '../sim/game.ts';
import { bodyRect, SUB } from '../sim/grid.ts';
import { estTelephone } from '../ui/echelle.ts';
import type { ActeurCineDef, CineDef, CineEtape, DecorCineDef, EquipmentDef, VenueDef } from '../sim/types.ts';
import { sfx } from './sfx.ts';

const BASE = import.meta.env.BASE_URL;
const T = 32;
const S = T / SUB;
const FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';
/** Cases visibles en hauteur si le décor ne le dit pas. */
const VUE = 7.5;
/** Vitesse de marche par défaut (cases par seconde). */
const MARCHE = 2.4;
/** Zone du haut de l'écran gardée libre pour le bouton « Passer » (pixels CSS). */
const HAUT_LIBRE = 58;

export interface CineInit {
  mode: 'accueil' | 'cine';
  /** Cinématique à jouer (mode « cine »). */
  id?: string;
}

/** Une étape en cours : `fait` quand elle est terminée. */
interface Tache {
  fait: boolean;
  avance(dt: number): void;
}

interface Acteur {
  nom: string;
  def: ActeurCineDef;
  key: string;
  feuille: boolean;
  image: boolean;
  sprite: Phaser.GameObjects.Sprite;
  ombre: Phaser.GameObjects.Image | null;
  /** Position des pieds, en cases. */
  x: number;
  y: number;
  face: 1 | -1;
  marche: boolean;
  /** Petit saut de surprise (secondes restantes). */
  saut: number;
  visible: boolean;
  phase: number;
  bulle: { c: Phaser.GameObjects.Container; g: Phaser.GameObjects.Graphics; w: number; h: number; fin: number } | null;
}

interface Lueur {
  img: Phaser.GameObjects.Image;
  id?: string;
  base: number;
  clignote: number;
  on: boolean;
  niveau: number;
  /** Prochain changement de la lueur qui vacille (secondes de la scène). */
  prochain: number;
  vacille: boolean;
}

const cle = (chemin: string) => `cine:${chemin}`;

/** Les objets du début de partie d'un lieu, placés comme dans le jeu (la salle commence à 1 case du bord, sous 2 rangées de murs). */
function objetsDeDepart(d: DecorCineDef, venues: VenueDef[], equipement: Record<string, EquipmentDef>): { image: string; x: number; y: number; oy: number }[] {
  if (!d.depart || d.salle === undefined) return [];
  const v = venues.find((q) => q.numero === d.salle);
  const out: { image: string; x: number; y: number; oy: number }[] = [];
  for (const e of v?.equipementsDepart ?? []) {
    const def = equipement[e.id];
    if (!def) continue;
    const fichier = def.animation?.images[0] ?? def.imagesParRotation?.[e.rot ?? 0] ?? def.image;
    if (!fichier) continue;
    const b = bodyRect(def, e.x, e.y, e.rot ?? 0);
    // même règle que RoomScene.placeEquipmentSprite : une table est centrée sur son corps, un objet à images par rotation est posé au sol
    const bas = def.imagesParRotation || def.animation;
    out.push({
      image: `equipment/${fichier}`,
      x: 1 + ((b.x + b.w / 2) * S) / T,
      y: bas ? 2 + ((b.y + b.h) * S + 4) / T : 2 + ((b.y + b.h / 2) * S) / T,
      oy: bas ? 1 : 0.5,
    });
  }
  return out;
}

/** Images (chemins sous assets/) dont un décor a besoin. */
function imagesDuDecor(d: DecorCineDef, venues: VenueDef[], equipement: Record<string, EquipmentDef>): string[] {
  const out: string[] = [];
  if (d.image) out.push(d.image);
  if (d.salle !== undefined) {
    const v = venues.find((q) => q.numero === d.salle);
    const dec = v?.decor;
    for (const f of [...(dec?.sols ?? []), ...(dec?.murs ?? []), dec?.mur, dec?.haut, dec?.tuyau, dec?.lampe, dec?.toile, 'wall_top', 'wall_brick', 'floor_0', 'pipe_h', 'bulb', 'doorway'])
      if (f) out.push(`tiles/${f}.png`);
  }
  for (const o of d.objets ?? []) out.push(o.image);
  for (const e of objetsDeDepart(d, venues, equipement)) out.push(e.image);
  return out;
}

export class CineScene extends Phaser.Scene {
  private session: Session;
  private mode: CineInit['mode'] = 'cine';
  private cine: CineDef | null = null;
  private decor: Phaser.GameObjects.GameObject[] = [];
  private decorDef: DecorCineDef | null = null;
  private lueurs: Lueur[] = [];
  private acteurs = new Map<string, Acteur>();
  private index = 0;
  private taches: Tache[] = [];
  private temps = 0;
  private fini = false;
  private zoom = 1;
  private cssToWorld = 1;
  /** Que suit la caméra : des acteurs (leur milieu), ou un point fixe. */
  private suivi: string[] = [];
  private point: { x: number; y: number } | null = null;
  private pan: { de: { x: number; y: number }; vers: { x: number; y: number }; t: number; duree: number } | null = null;
  private camX = 0;
  private camY = 0;
  private camPrete = false;
  private passeVu = 0;
  private quitte = false;
  /** Étape chargée pendant preload : prête à servir. */
  private pret = false;

  constructor(session: Session) {
    super('cine');
    this.session = session;
  }

  private readonly surRedim = (): void => this.layout();

  // ---------- Chargement ----------

  init(data: CineInit): void {
    this.mode = data.mode;
    this.cine = data.mode === 'cine' && data.id ? this.session.content.histoire?.cines[data.id] ?? null : null;
    this.pret = false;
    this.fini = false;
    this.quitte = false;
    this.acteurs.clear();
    this.decor = [];
    this.lueurs = [];
    this.taches = [];
    this.index = 0;
    this.temps = 0;
    this.suivi = [];
    this.point = null;
    this.pan = null;
    this.camPrete = false;
    this.passeVu = this.session.cinePasser.get();
  }

  /** Définition de ce qui se joue : la cinématique, ou la boucle de la page d'accueil. */
  private script(): { decor: string; acteurs: Record<string, ActeurCineDef>; etapes: CineEtape[] } | null {
    const h = this.session.content.histoire;
    if (!h) return null;
    if (this.mode === 'accueil') return { decor: h.accueil.decor, acteurs: h.accueil.acteurs, etapes: h.accueil.etapes };
    return this.cine ? { decor: this.cine.decor, acteurs: this.cine.acteurs, etapes: this.cine.etapes } : null;
  }

  private decorsUtilises(): string[] {
    const s = this.script();
    if (!s) return [];
    const ids = new Set([s.decor]);
    const parcourir = (l: CineEtape[]) => {
      for (const e of l) {
        if (typeof e['decor'] === 'string') ids.add(e['decor']);
        if (Array.isArray(e['ensemble'])) parcourir(e['ensemble'] as CineEtape[]);
      }
    };
    parcourir(s.etapes);
    return [...ids];
  }

  preload(): void {
    const c = this.session.content;
    const h = c.histoire;
    const s = this.script();
    if (!h || !s) return;
    const venues = Object.values(c.venues);
    const images = new Set<string>(['fx/shadow.png']);
    for (const id of this.decorsUtilises()) {
      const d = h.decors[id];
      if (d) for (const f of imagesDuDecor(d, venues, c.equipment)) images.add(f);
    }
    for (const a of Object.values(s.acteurs)) {
      const f = this.fichierActeur(a);
      if (f) images.add(f);
      // la tenue du patron n'a peut-être pas d'image : son image de base sert alors de secours
      if (a.qui === 'patron') images.add('characters/patron.png');
    }
    for (const f of images) this.charger(cle(f), `${BASE}assets/${f}`);
    // les clients : leur image est une adresse du jeu (import), pas un fichier de public/assets
    for (const a of Object.values(s.acteurs))
      if (a.qui.startsWith('npc:')) {
        const npc = c.npcs[a.qui.slice(4)];
        if (npc?.sprite) this.charger(cle(a.qui), npc.sprite);
      }
  }

  private charger(key: string, url: string): void {
    if (!this.textures.exists(key)) this.load.image(key, url);
  }

  /** Fichier (sous assets/) de l'image d'un acteur ; les clients passent par leur propre adresse. */
  private fichierActeur(a: ActeurCineDef): string | null {
    if (a.qui === 'parrain') return 'characters/parrain.png';
    if (a.qui === 'patron') {
      const t = tenueOf(this.session.state, this.session.content);
      return t ? `characters/patron/${t.id}.png` : 'characters/patron.png';
    }
    if (a.qui.startsWith('image:')) return a.qui.slice(6);
    return null;
  }

  private cleActeur(a: ActeurCineDef): string {
    if (a.qui.startsWith('npc:')) return cle(a.qui);
    const f = this.fichierActeur(a);
    const k = f ? cle(f) : '';
    // tenue absente : l'image du patron par défaut
    return k && this.textures.exists(k) ? k : a.qui === 'patron' ? cle('characters/patron.png') : k;
  }

  // ---------- Mise en place ----------

  create(): void {
    const c = this.session.content;
    const s = this.script();
    if (!c.histoire || !s) {
      this.terminer();
      return;
    }
    this.fabriquerLueur();
    // les images manquantes (échec de chargement) ne doivent pas bloquer la cinématique : on les remplace par un carré
    this.cameras.main.fadeOut(1, 0, 0, 0);
    this.layout();
    this.scale.on(Phaser.Scale.Events.RESIZE, this.surRedim);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scale.off(Phaser.Scale.Events.RESIZE, this.surRedim));
    for (const [nom, def] of Object.entries(s.acteurs)) this.ajouterActeur(nom, def);
    this.suivi = Object.keys(s.acteurs).slice(0, 1);
    this.poserDecor(s.decor);
    this.pret = true;
  }

  private fabriquerLueur(): void {
    if (this.textures.exists('cine:glow')) return;
    const size = 160;
    const tex = this.textures.createCanvas('cine:glow', size, size);
    if (!tex) return;
    const ctx = tex.getContext();
    for (let r = size / 2, k = 0; r > 4; r -= 10, k++) {
      ctx.fillStyle = `rgba(255,255,255,${0.05 + k * 0.025})`;
      ctx.beginPath();
      ctx.arc(size / 2, size / 2, r, 0, Math.PI * 2);
      ctx.fill();
    }
    tex.refresh();
  }

  /** Zoom entier (pixel art net) : le décor remplit la hauteur de l'écran, au plus proche. */
  /** Recalcule le zoom (retour dans l'appli, rotation). */
  relayout(): void {
    if (!this.decorDef) return;
    this.layout();
    this.camPrete = false;
  }

  private layout(): void {
    const H = this.scale.height;
    const dpr = (this.game.registry.get('dpr') as number) || 1;
    const vue = this.decorDef?.vue ?? VUE;
    // Téléphone : on recule pour voir le décor en entier (au moins sa hauteur), quitte à laisser une marge de la couleur du fond.
    const tel = estTelephone(H / dpr);
    this.zoom = tel ? Math.max(1, Math.floor(H / (T * (this.decorDef?.lignes ?? vue)))) : Math.max(1, Math.round(H / (T * vue)));
    this.cssToWorld = dpr / this.zoom;
    this.cameras.main.setZoom(this.zoom);
  }

  // ---------- Décor ----------

  private poserDecor(id: string, reposer?: Record<string, ActeurCineDef>): void {
    const h = this.session.content.histoire!;
    const d = h.decors[id];
    for (const o of this.decor) o.destroy();
    this.decor = [];
    this.lueurs = [];
    if (!d) return;
    this.decorDef = d;
    this.layout();
    this.cameras.main.setBackgroundColor(d.fond);
    if (d.image && this.textures.exists(cle(d.image))) this.decor.push(this.add.image(0, 0, cle(d.image)).setOrigin(0).setDepth(0));
    if (d.salle !== undefined) this.construireSalle(d);
    for (const o of d.objets ?? []) {
      const k = cle(o.image);
      if (!this.textures.exists(k)) continue;
      this.decor.push(this.add.image(o.x * T, o.y * T, k).setOrigin(0.5, 1).setFlipX(!!o.miroir).setDepth(o.y * T + (o.profondeur ?? 0)));
    }
    for (const e of objetsDeDepart(d, Object.values(this.session.content.venues), this.session.content.equipment)) {
      const k = cle(e.image);
      if (this.textures.exists(k)) this.decor.push(this.add.image(e.x * T, e.y * T, k).setOrigin(0.5, e.oy).setDepth(e.y * T));
    }
    for (const l of d.lueurs ?? []) this.ajouterLueur(l.x * T, l.y * T, l.couleur, l.rayon, l.clignote ?? 0, l.id, l.allume !== false);
    if (reposer) for (const [nom, def] of Object.entries(reposer)) this.poser(nom, def.x, def.y, def.face);
    this.camPrete = false;
  }

  private ajouterLueur(x: number, y: number, couleur: string, rayon: number, clignote: number, id: string | undefined, allume: boolean): void {
    const img = this.add
      .image(x, y, 'cine:glow')
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(Phaser.Display.Color.HexStringToColor(couleur).color)
      .setScale((rayon * T * 2) / 160)
      .setAlpha(0)
      .setDepth(9000);
    this.decor.push(img);
    this.lueurs.push({ img, ...(id ? { id } : {}), base: 0.42, clignote, on: allume, niveau: allume ? 1 : 0, prochain: 0, vacille: false });
  }

  /** Une vraie salle d'un lieu (sol, murs, lampes), vide : comme dans le jeu, en plus simple. */
  private construireSalle(d: DecorCineDef): void {
    const v = Object.values(this.session.content.venues).find((q) => q.numero === d.salle);
    if (!v) return;
    const dec = v.decor;
    const tex = (nom: string | undefined, secours: string) => {
      const k = cle(`tiles/${nom ?? secours}.png`);
      return this.textures.exists(k) ? k : cle(`tiles/${secours}.png`);
    };
    const sols = (dec?.sols.length ? dec.sols : ['floor_0']).map((n) => tex(n, 'floor_0'));
    const mur = tex(dec?.mur, 'wall_brick');
    const murs = (dec?.murs ?? []).map((n) => tex(n, dec?.mur ?? 'wall_brick'));
    const haut = tex(dec?.haut, 'wall_top');
    const tuyau = tex(dec?.tuyau, 'pipe_h');
    const lampe = tex(dec?.lampe, 'bulb');
    const toile = dec?.toile ? cle(`tiles/${dec.toile}.png`) : null;
    const ajoute = <O extends Phaser.GameObjects.GameObject>(o: O): O => {
      this.decor.push(o);
      return o;
    };
    const W = d.colonnes;
    const Hh = d.lignes;
    const porte = d.porte;
    for (let y = 0; y < Hh; y++)
      for (let x = 0; x < W; x++) {
        const px = x * T;
        const py = y * T;
        const bord = x === 0 || x === W - 1;
        if (y === 0 || (bord && y < Hh) || (porte !== undefined && y === Hh - 1 && x !== porte)) {
          ajoute(this.add.image(px, py, haut).setOrigin(0).setDepth(1));
        } else if (porte !== undefined && y === Hh - 1) {
          ajoute(this.add.image(px, py, cle('tiles/doorway.png')).setOrigin(0).setDepth(0));
        } else if (y === 1) {
          const m = Math.abs(x * 5 + y * 3) % 7;
          ajoute(this.add.image(px, py, murs.length && m < murs.length ? murs[m]! : mur).setOrigin(0).setDepth(1));
          if (dec?.tuyaux) ajoute(this.add.image(px, py + 8, tuyau).setOrigin(0).setDepth(2));
          if (toile) {
            if (x === 1) ajoute(this.add.image(px, py, toile).setOrigin(0).setDepth(4));
            else if (x === W - 2) ajoute(this.add.image(px + T, py, toile).setOrigin(1, 0).setFlipX(true).setDepth(4));
          }
          if (Math.abs(x * 7 + y * 13) % 4 === 1) {
            ajoute(this.add.image(px + 16, py + 4, lampe).setOrigin(0.5, 0).setDepth(3));
            this.ajouterLueur(px + 16, py + T * 1.6, v.palette.lumiere, 2.6, Math.abs(x * 31 + y) % 3 === 0 ? 0.3 : 0, undefined, true);
          }
        } else {
          const hsh = Math.abs((x * 73856093) ^ (y * 19349663)) % 997;
          const k = hsh % 20 < 15 || sols.length < 2 ? 0 : 1 + (Math.floor(hsh / 20) % (sols.length - 1));
          ajoute(this.add.image(px, py, sols[k]!).setOrigin(0).setDepth(0));
        }
      }
  }

  // ---------- Acteurs ----------

  private ajouterActeur(nom: string, def: ActeurCineDef): void {
    const key = this.cleActeur(def);
    if (!key || !this.textures.exists(key)) {
      console.warn(`Cinématique : image de « ${nom} » introuvable.`);
      return;
    }
    const image = def.qui.startsWith('image:');
    const tex = this.textures.get(key);
    const src = tex.getSourceImage() as HTMLImageElement;
    const feuille = !image && src.width === 128 && src.height === 96;
    if (feuille && !tex.has('f0')) {
      for (let i = 0; i < 12; i++) tex.add(`f${i}`, 0, (i % 4) * 32, Math.floor(i / 4) * 32, 32, 32);
      const cadres = (from: number) => [0, 1, 2, 3].map((k) => ({ key, frame: `f${from + k}` }));
      this.anims.create({ key: `${key}:idle`, frames: cadres(0), frameRate: 3, repeat: -1 });
      this.anims.create({ key: `${key}:walk`, frames: cadres(4), frameRate: 8, repeat: -1 });
      this.anims.create({ key: `${key}:sit`, frames: cadres(8), frameRate: 4, repeat: -1 });
    }
    const sprite = this.add.sprite(0, 0, key, feuille ? 'f0' : undefined).setOrigin(0.5, 1);
    if (image) sprite.setScale(((def.echelle ?? 4) * T) / src.width);
    else if (def.echelle) sprite.setScale(def.echelle);
    const ombre = image ? null : this.add.image(0, 0, cle('fx/shadow.png')).setOrigin(0.5, 0.5);
    this.acteurs.set(nom, {
      nom,
      def,
      key,
      feuille,
      image,
      sprite,
      ombre,
      x: def.x,
      y: def.y,
      face: def.face ?? 1,
      marche: false,
      saut: 0,
      visible: !def.cache,
      phase: Math.random() * 10,
      bulle: null,
    });
  }

  private poser(nom: string, x: number, y: number, face?: 1 | -1): void {
    const a = this.acteurs.get(nom);
    if (!a) return;
    a.x = x;
    a.y = y;
    if (face) a.face = face;
    a.marche = false;
  }

  private afficherActeurs(dt: number): void {
    const t = this.temps;
    for (const a of this.acteurs.values()) {
      a.sprite.setVisible(a.visible);
      a.ombre?.setVisible(a.visible);
      if (!a.visible) {
        this.fermerBulle(a);
        continue;
      }
      const px = Math.round(a.x * T);
      const py = Math.round(a.y * T);
      let dy = 0;
      let angle = 0;
      if (a.saut > 0) {
        a.saut -= dt;
        dy -= Math.round(Math.abs(Math.sin((1 - a.saut / 0.6) * Math.PI * 2)) * 7);
      }
      if (a.feuille) {
        const anim = `${a.key}:${a.def.assis ? 'sit' : a.marche ? 'walk' : 'idle'}`;
        if (a.sprite.anims.currentAnim?.key !== anim) a.sprite.play(anim);
        // assis : le bas des jambes est caché (il est derrière la table)
        if (a.def.assis) a.sprite.setCrop(0, 0, 32, 26);
      } else if (!a.image) {
        // image simple : le jeu l'anime lui-même (rebond, balancement)
        const k = t * (a.marche ? 11 : 3) + a.phase;
        if (a.marche) {
          dy -= Math.round(Math.abs(Math.sin(k)) * 2);
          angle = Math.sin(k) * 5;
        } else dy += Math.sin(k) > 0.6 ? -1 : 0;
      }
      const prof = a.def.profondeur ?? 0;
      a.sprite.setPosition(px, py + dy + (a.image ? 0 : 2)).setAngle(angle).setFlipX(a.face < 0).setDepth(py + prof);
      a.ombre?.setPosition(px, py + 1).setDepth(py + prof - 0.5).setVisible(a.visible && !a.def.assis);
      if (a.bulle) {
        if (this.temps > a.bulle.fin) this.fermerBulle(a);
        else this.placerBulle(a);
      }
    }
  }

  // ---------- Bulles ----------

  private dire(a: Acteur, texte: string, duree: number): void {
    this.fermerBulle(a);
    const k = this.cssToWorld;
    const label = this.add
      .text(0, 0, texte, { fontFamily: FONT, fontSize: `${(window.innerHeight <= 500 ? 10 : 14) * k}px`, color: '#1a1020', align: 'center', wordWrap: { width: (window.innerHeight <= 500 ? 130 : 190) * k } })
      .setOrigin(0.5, 1)
      .setResolution(this.zoom * 1.5);
    const pad = 7 * k;
    const bw = label.width + pad * 2;
    const bh = label.height + pad * 2;
    const g = this.add.graphics();
    label.setPosition(0, -6 * k - pad);
    const c = this.add.container(0, 0, [g, label]).setDepth(20000);
    a.bulle = { c, g, w: bw, h: bh + 6 * k, fin: this.temps + duree };
    // petit « pop » à l'apparition
    c.setScale(0.6);
    this.tweens.add({ targets: c, scale: 1, duration: 140, ease: 'Back.easeOut' });
    this.placerBulle(a);
  }

  /** Place la bulle au-dessus de la tête, sans sortir de l'écran ni passer sous le bouton « Passer » ; la pointe reste sur l'acteur. */
  private placerBulle(a: Acteur): void {
    const b = a.bulle;
    if (!b) return;
    const k = this.cssToWorld;
    const vue = this.cameras.main.worldView;
    const tete = a.sprite.y - (a.image ? a.sprite.displayHeight : 33) - 2;
    const marge = 6 * k;
    const x = Phaser.Math.Clamp(a.sprite.x, vue.x + b.w / 2 + marge, Math.max(vue.x + b.w / 2 + marge, vue.right - b.w / 2 - marge));
    const y = Math.max(tete, vue.y + HAUT_LIBRE * k + b.h);
    b.c.setPosition(Math.round(x), Math.round(y));
    const dx = Phaser.Math.Clamp(a.sprite.x - x, -b.w / 2 + 12 * k, b.w / 2 - 12 * k);
    const bh = b.h - 6 * k;
    b.g.clear();
    b.g.fillStyle(0xfffbea, 1);
    b.g.lineStyle(Math.max(1, 2 * k), 0x1a1020, 1);
    b.g.fillRoundedRect(-b.w / 2, -b.h, b.w, bh, 7 * k);
    b.g.strokeRoundedRect(-b.w / 2, -b.h, b.w, bh, 7 * k);
    b.g.fillTriangle(dx - 5 * k, -6.5 * k, dx + 5 * k, -6.5 * k, dx, 0);
    b.g.lineStyle(Math.max(1, 2 * k), 0x1a1020, 1).lineBetween(dx - 5 * k, -6 * k, dx, 0).lineBetween(dx + 5 * k, -6 * k, dx, 0);
  }

  private fermerBulle(a: Acteur): void {
    a.bulle?.c.destroy();
    a.bulle = null;
  }

  // ---------- Étapes ----------

  private static verbe(e: CineEtape): string | null {
    for (const v of ['attend', 'dit', 'marche', 'ensemble', 'camera', 'fondu', 'decor', 'pose', 'saute', 'montre', 'cache', 'lueur', 'tourne', 'effet', 'son'])
      if (e[v] !== undefined) return v;
    return null;
  }

  private num(v: unknown, d: number): number {
    return typeof v === 'number' && Number.isFinite(v) ? v : d;
  }

  private pt(v: unknown): { x: number; y: number } | null {
    return Array.isArray(v) && v.length >= 2 && typeof v[0] === 'number' && typeof v[1] === 'number' ? { x: v[0], y: v[1] } : null;
  }

  /** Lance une étape. Elle rend une tâche (terminée plus tard) ou rien (instantanée). */
  private lancer(e: CineEtape): Tache | null {
    const v = CineScene.verbe(e);
    const nom = (k: string) => String(e[k]);
    switch (v) {
      case 'attend': {
        let reste = this.num(e['attend'], 1);
        const t: Tache = {
          fait: false,
          avance: (dt) => {
            reste -= dt;
            if (reste <= 0) t.fait = true;
          },
        };
        return t;
      }
      case 'dit': {
        const a = this.acteurs.get(nom('dit'));
        const texte = String(e['texte'] ?? '');
        if (!a || !texte) return null;
        // le temps de lire : un peu plus de deux secondes, plus 0,5 s par dizaine de lettres, divisé par regles.json → texte.vitesse
        // (une « duree » écrite dans le script reste telle quelle)
        let reste = this.num(e['duree'], Math.max(1, Math.max(2.2, 1 + 0.05 * texte.length) / Math.max(0.1, this.session.content.regles.texte.vitesse)));
        this.dire(a, texte, reste + 0.3);
        const t: Tache = {
          fait: false,
          avance: (dt) => {
            reste -= dt;
            if (reste <= 0) t.fait = true;
          },
        };
        return t;
      }
      case 'marche': {
        const a = this.acteurs.get(nom('marche'));
        const vers = this.pt(e['vers']);
        if (!a || !vers) return null;
        const vitesse = this.num(e['vitesse'], MARCHE);
        a.marche = true;
        const t: Tache = {
          fait: false,
          avance: (dt) => {
            const dx = vers.x - a.x;
            const dy = vers.y - a.y;
            const d = Math.hypot(dx, dy);
            const pas = vitesse * dt;
            if (d <= pas) {
              a.x = vers.x;
              a.y = vers.y;
              a.marche = false;
              t.fait = true;
              return;
            }
            a.x += (dx / d) * pas;
            a.y += (dy / d) * pas;
            if (Math.abs(dx) > 0.02) a.face = dx > 0 ? 1 : -1;
          },
        };
        return t;
      }
      case 'ensemble': {
        const sous = (Array.isArray(e['ensemble']) ? (e['ensemble'] as CineEtape[]) : []).map((x) => this.lancer(x)).filter((x): x is Tache => !!x);
        const t: Tache = {
          fait: sous.length === 0,
          avance: (dt) => {
            for (const s of sous) if (!s.fait) s.avance(dt);
            if (sous.every((s) => s.fait)) t.fait = true;
          },
        };
        return t;
      }
      case 'camera': {
        const cible = e['camera'];
        if (Array.isArray(cible) && cible.every((q) => typeof q === 'string')) {
          this.suivi = cible as string[];
          this.point = null;
          this.pan = null;
          return null;
        }
        if (typeof cible === 'string') {
          this.suivi = [cible];
          this.point = null;
          this.pan = null;
          return null;
        }
        const p = this.pt(cible);
        if (!p) return null;
        const duree = this.num(e['duree'], 1.5);
        this.suivi = [];
        this.pan = { de: { x: this.camX / T, y: this.camY / T }, vers: p, t: 0, duree };
        const t: Tache = {
          fait: false,
          avance: (dt) => {
            if (!this.pan) {
              t.fait = true;
              return;
            }
            this.pan.t += dt;
            if (this.pan.t >= this.pan.duree) {
              this.point = this.pan.vers;
              this.pan = null;
              t.fait = true;
            }
          },
        };
        return t;
      }
      case 'fondu': {
        const duree = Math.max(0.05, this.num(e['duree'], 0.7));
        if (e['fondu'] === 'noir') this.cameras.main.fadeOut(duree * 1000, 0, 0, 0);
        else this.cameras.main.fadeIn(duree * 1000, 0, 0, 0);
        let reste = duree;
        const t: Tache = {
          fait: false,
          avance: (dt) => {
            reste -= dt;
            if (reste <= 0) t.fait = true;
          },
        };
        return t;
      }
      case 'decor': {
        const acteurs = typeof e['acteurs'] === 'object' && e['acteurs'] ? (e['acteurs'] as Record<string, unknown>) : {};
        const nouveaux: Record<string, ActeurCineDef> = {};
        for (const [n, q] of Object.entries(acteurs)) {
          const base = this.acteurs.get(n)?.def;
          const p = this.pt(q);
          if (base && p) nouveaux[n] = { ...base, x: p.x, y: p.y, ...(Array.isArray(q) && (q[2] === 1 || q[2] === -1) ? { face: q[2] as 1 | -1 } : {}) };
        }
        this.poserDecor(nom('decor'), nouveaux);
        // le nouveau décor ne montre que les acteurs qu'il liste (les autres sont restés dans le décor d'avant)
        if (typeof e['acteurs'] === 'object' && e['acteurs'])
          for (const [n, a] of this.acteurs) {
            a.visible = n in nouveaux;
            if (!a.visible) a.marche = false;
          }
        return null;
      }
      case 'pose': {
        const p = this.pt(e['vers']);
        if (p) this.poser(nom('pose'), p.x, p.y, e['face'] === 1 || e['face'] === -1 ? e['face'] : undefined);
        return null;
      }
      case 'saute': {
        const a = this.acteurs.get(nom('saute'));
        if (a) a.saut = 0.6;
        return null;
      }
      case 'montre':
      case 'cache': {
        const a = this.acteurs.get(nom(v));
        if (a) {
          a.visible = v === 'montre';
          if (!a.visible) a.marche = false;
        }
        return null;
      }
      case 'lueur': {
        for (const l of this.lueurs) if (l.id === nom('lueur')) l.on = e['allume'] !== false;
        return null;
      }
      case 'tourne': {
        const a = this.acteurs.get(nom('tourne'));
        if (a && (e['face'] === 1 || e['face'] === -1)) a.face = e['face'];
        return null;
      }
      case 'effet': {
        if (e['effet'] === 'feux') this.feux(this.pt(e['vers']) ?? { x: this.camX / T, y: 2 });
        return null;
      }
      case 'son': {
        const s = String(e['son']);
        if (s === 'parrain') sfx.parrain();
        else if (s === 'fete') sfx.fete();
        else if (s === 'fin') sfx.fin();
        else if (s === 'coin') sfx.coin();
        return null;
      }
      default:
        console.warn('Cinématique : étape inconnue', e);
        return null;
    }
  }

  /** Feux d'artifice : trois bouquets de petits points colorés. */
  private feux(centre: { x: number; y: number }): void {
    const couleurs = [0xffd75e, 0xff4a9a, 0x4ac8ff, 0x7aff8a, 0xffffff];
    sfx.fete();
    for (let b = 0; b < 4; b++)
      this.time.delayedCall(b * 380, () => {
        if (this.quitte) return;
        const x = centre.x * T + (Math.random() - 0.5) * 6 * T;
        const y = centre.y * T + (Math.random() - 0.5) * 1.6 * T;
        const c = couleurs[Math.floor(Math.random() * couleurs.length)]!;
        for (let i = 0; i < 26; i++) {
          const ang = (i / 26) * Math.PI * 2;
          const r = 22 + Math.random() * 20;
          const p = this.add.rectangle(x, y, 3, 3, c).setDepth(9500);
          this.tweens.add({ targets: p, x: x + Math.cos(ang) * r, y: y + Math.sin(ang) * r + 14, alpha: 0, duration: 800 + Math.random() * 400, ease: 'Cubic.easeOut', onComplete: () => p.destroy() });
        }
      });
  }

  // ---------- Boucle ----------

  update(_time: number, delta: number): void {
    if (!this.pret || this.quitte) return;
    // bouton « Accélérer » : la cinématique (pas la page d'accueil) va deux fois plus vite
    const dt = Math.min(delta / 1000, 0.1) * (this.mode === 'cine' ? this.session.cineVitesse.get() : 1);
    // « Passer » confirmé : fondu au noir, puis fin
    const demande = this.session.cinePasser.get();
    if (this.mode === 'cine' && demande !== this.passeVu && !this.fini) {
      this.passeVu = demande;
      this.fini = true;
      this.taches = [];
      this.cameras.main.fadeOut(350, 0, 0, 0, (_c: Phaser.Cameras.Scene2D.Camera, p: number) => {
        if (p >= 1) this.terminer();
      });
    }
    if (this.mode === 'cine' && this.session.cinePause.get()) {
      // « Passer ? » : tout s'arrête, on ne fait que dessiner
      this.afficherActeurs(0);
      this.majCamera(0);
      return;
    }
    this.temps += dt;
    if (!this.fini) this.faireAvancer(dt);
    this.majLueurs(dt);
    this.afficherActeurs(dt);
    this.majCamera(dt);
  }

  private faireAvancer(dt: number): void {
    const s = this.script();
    if (!s) return;
    for (const t of this.taches) if (!t.fait) t.avance(dt);
    this.taches = this.taches.filter((t) => !t.fait);
    // étapes suivantes tant qu'aucune tâche n'est en cours (les étapes instantanées s'enchaînent)
    let garde = 0;
    while (!this.taches.length && garde++ < 50) {
      if (this.index >= s.etapes.length) {
        if (this.mode === 'accueil') {
          // la page d'accueil tourne en boucle
          this.index = 0;
          continue;
        }
        // fin : un dernier fondu au noir, puis on rend la main
        this.fini = true;
        this.cameras.main.fadeOut(700, 0, 0, 0);
        this.time.delayedCall(750, () => this.terminer());
        return;
      }
      const t = this.lancer(s.etapes[this.index++]!);
      if (t && !t.fait) this.taches.push(t);
    }
  }

  private terminer(): void {
    if (this.quitte) return;
    this.quitte = true;
    if (this.mode === 'cine') this.session.finCine();
  }

  private majLueurs(dt: number): void {
    for (const l of this.lueurs) {
      const cible = l.on ? 1 : 0;
      l.niveau += Math.sign(cible - l.niveau) * Math.min(Math.abs(cible - l.niveau), dt * 1.5);
      let k = 1;
      if (l.clignote > 0 && l.on) {
        if (this.temps >= l.prochain) {
          l.vacille = Math.random() < l.clignote;
          l.prochain = this.temps + (l.vacille ? 0.04 + Math.random() * 0.1 : 0.15 + Math.random() * 0.5);
        }
        k = l.vacille ? 0.25 : 1;
      }
      l.img.setAlpha(l.base * l.niveau * k);
    }
  }

  private majCamera(dt: number): void {
    const cam = this.cameras.main;
    const d = this.decorDef;
    if (!d) return;
    const W = d.colonnes * T;
    const Hd = d.lignes * T;
    const vw = cam.width / cam.zoom;
    const vh = cam.height / cam.zoom;
    // où regarder : le milieu des acteurs suivis, un point, ou un déplacement vers un point
    let cx = this.camX || W / 2;
    const vus = this.suivi.map((n) => this.acteurs.get(n)).filter((a): a is Acteur => !!a && a.visible);
    if (this.pan) {
      const u = Math.min(1, this.pan.t / this.pan.duree);
      const f = u * u * (3 - 2 * u);
      cx = (this.pan.de.x + (this.pan.vers.x - this.pan.de.x) * f) * T;
    } else if (vus.length) {
      cx = (vus.reduce((s, a) => s + a.x, 0) / vus.length) * T;
    } else if (this.point) cx = this.point.x * T;
    // décor d'image : on montre le bas (trottoir, personnages) ; salle : on centre
    const bas = d.salle === undefined;
    const clamp = (val: number, lo: number, hi: number) => (hi - lo <= 0 ? (lo + hi) / 2 : Phaser.Math.Clamp(val, lo, hi));
    const tx = clamp(cx, vw / 2, W - vw / 2);
    const ty = bas ? clamp(Hd - vh / 2, vh / 2, Hd - vh / 2) : clamp(Hd / 2, vh / 2, Hd - vh / 2);
    const x = tx;
    if (!this.camPrete) {
      this.camX = x;
      this.camY = ty;
      this.camPrete = true;
    } else {
      const k = 1 - Math.exp(-dt * 4);
      this.camX += (x - this.camX) * k;
      this.camY += (ty - this.camY) * k;
    }
    cam.centerOn(Math.round(this.camX), Math.round(this.camY));
  }
}
