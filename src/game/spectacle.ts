// Les spectacles joués sur la scène : artistes animés, tours de magie, notes de musique, projecteurs.
// Tout se cale sur le temps du spectacle dans la simulation (s.scene.t) : en accéléré ou après une pause,
// l'image reste juste. Ce fichier ne décide de rien (bonus, durées, répliques : src/sim/scene.ts), il dessine.
import Phaser from 'phaser';
import type { Session } from '../app/session.ts';
import { ENTREE, MOMENT, SORTIE, tourEnCours } from '../sim/scene.ts';
import type { Artiste, Rot, SceneEnCours, SpectacleDef, TourDef } from '../sim/types.ts';
import { sfx } from './sfx.ts';

/** Images des artistes (bandes de 32×32) et des accessoires (16×16), générées par npm run art. */
export const SPECTACLE_IMAGES: Record<string, { file: string; size: number }> = {
  'sp:chanteur': { file: 'chanteur.png', size: 32 },
  'sp:rockstar': { file: 'rockstar.png', size: 32 },
  'sp:apprenti': { file: 'apprenti.png', size: 32 },
  'sp:apprenti-brule': { file: 'apprenti-brule.png', size: 32 },
  'sp:magicien': { file: 'magicien.png', size: 32 },
  'sp:magicien-brule': { file: 'magicien-brule.png', size: 32 },
  'sp:grand-magicien': { file: 'grand-magicien.png', size: 32 },
  'sp:danseuses': { file: 'danseuses.png', size: 32 },
  'sp:fx': { file: 'fx.png', size: 16 },
};

/** Numéro de chaque accessoire dans sp:fx (même ordre que FX dans tools/art/spectacles.ts). */
const FX = {
  note: 0,
  note2: 1,
  lapin: 2,
  lapinSaut: 3,
  lapinSaut2: 4,
  colombe: 5,
  colombe2: 6,
  colombeTombee: 7,
  fumee: 8,
  fumee2: 9,
  carte: 10,
  carteCoeur: 11,
  etincelle: 12,
  flamme: 13,
  flamme2: 14,
  plume: 15,
  tableChapeau: 16,
  dameDeCoeur: 17,
  etoiles: 18,
} as const;

/** Images des artistes : 0-3 marche, 4-5 il joue, 6-7 grand geste, 8 salut, 9 geste spécial. */
const F = { marche: 0, joue: 4, joue2: 5, geste: 6, geste2: 7, salut: 8, special: 9 } as const;
/** Danseuses (6 images par rangée) : hanches, jambe droite, bras en l'air, jambe gauche, salut, pas. */
const D = { hanches: 0, droite: 1, bras: 2, gauche: 3, salut: 4, pas: 5 } as const;

const COULEURS_NOTES = [0xff7ad0, 0xffe066, 0x7ae0ff, 0xffffff, 0xa0ff8a];

/** Où est la scène à l'écran : son plateau (cases T, en pixels du monde), sa rotation et la profondeur de son image. */
export interface ScenePlace {
  L: number;
  T: number;
  W: number;
  H: number;
  rot: Rot;
  depth: number;
}

/** Ce que la salle prête au spectacle. */
export interface Hote {
  session: Session;
  place(uid: number): ScenePlace | null;
  /** Une bulle de dialogue (même style que celles des clients), pointe en (0, 0). */
  bulle(text: string): { c: Phaser.GameObjects.Container; w: number; h: number };
  /** Hauteur où poser la pointe d'une bulle (h : sa hauteur) pour qu'elle reste visible sous la barre du haut. */
  bulleY(y: number, h: number): number;
  fireworks(x: number, y: number): void;
  /** Où est affiché ce client (pieds), s'il est à l'écran. */
  perso(clientId: number): { x: number; y: number } | null;
}

const COULEURS_CONFETTIS = [0xff5a7a, 0xffd75e, 0x7ad8ff, 0x9af07a, 0xd07aff, 0xffffff, 0xff9ac0];

/** Petit nombre pseudo-aléatoire stable (pour que les cartes retombent toujours au même endroit). */
function hash(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a: number, b: number, k: number) => a + (b - a) * clamp(k);

export class SpectacleView {
  private readonly scene: Phaser.Scene;
  private readonly h: Hote;
  private artistes: Phaser.GameObjects.Sprite[] = [];
  private ombres: Phaser.GameObjects.Image[] = [];
  /** Objets d'un tour de magie (lapin, colombes, cartes au sol…), effacés au tour suivant. */
  private objets = new Map<string, Phaser.GameObjects.Sprite>();
  private particules = new Set<Phaser.GameObjects.GameObject>();
  private faisceaux: Phaser.GameObjects.Graphics;
  private flaque: Phaser.GameObjects.Image;
  private bulle: { c: Phaser.GameObjects.Container; until: number; qui: number; h: number } | null = null;
  private cle = '';
  private dernierT = 0;
  private tourIdx = -1;
  private sortie = false;
  /** Image du magicien en scène (débutant, Grand Ploufini, Magnifique) : sa version noircie finit par « -brule ». */
  private texMagicien = 'sp:magicien';
  /** Dernière position connue de chaque artiste (pour la bulle et la sortie). */
  private pos: { x: number; y: number }[] = [];
  private placeActuelle: ScenePlace | null = null;

  constructor(scene: Phaser.Scene, h: Hote) {
    this.scene = scene;
    this.h = h;
    this.faisceaux = scene.add.graphics().setBlendMode(Phaser.BlendModes.ADD);
    this.flaque = scene.add.image(0, 0, 'glow').setBlendMode(Phaser.BlendModes.ADD).setVisible(false);
    if (!scene.textures.exists('coeur')) {
      const g = scene.add.graphics();
      g.fillStyle(0x1a1020).fillRect(0, 1, 9, 4).fillRect(1, 0, 3, 7).fillRect(5, 0, 3, 7).fillRect(2, 5, 5, 2).fillRect(3, 7, 3, 1);
      g.fillStyle(0xff4a7a).fillRect(1, 1, 3, 3).fillRect(5, 1, 3, 3).fillRect(2, 3, 5, 2).fillRect(3, 5, 3, 1).fillRect(4, 6, 1, 1);
      g.fillStyle(0xffb0c8).fillRect(2, 1, 1, 1);
      g.generateTexture('coeur', 9, 8);
      g.destroy();
    }
  }

  /** Le « oui ! » des mariés : pluie de confettis sur la zone de mariage, et feux d'artifice. */
  confettis(uid: number): void {
    const p = this.h.place(uid);
    if (!p) return;
    for (let i = 0; i < 70; i++) {
      const x = p.L + Math.random() * p.W;
      const y0 = p.T - 30 - Math.random() * 30;
      const y1 = p.T + Math.random() * p.H;
      const r = this.scene.add.rectangle(x, y0, 2, 3, COULEURS_CONFETTIS[i % COULEURS_CONFETTIS.length]!).setDepth(10003);
      this.particules.add(r);
      const prog = { t: 0 };
      const phase = Math.random() * 6;
      this.scene.tweens.add({
        targets: prog,
        t: 1,
        delay: Math.random() * 500,
        duration: 2200 + Math.random() * 1200,
        onUpdate: () => {
          const k = prog.t;
          r.setPosition(x + Math.sin(k * 10 + phase) * 5, y0 + (y1 - y0) * k).setAngle(k * 720 + phase * 50).setAlpha(k > 0.85 ? (1 - k) / 0.15 : 1);
        },
        onComplete: () => {
          r.destroy();
          this.particules.delete(r);
        },
      });
    }
    this.h.fireworks(p.L + p.W / 2, p.T);
  }

  /** Pendant la fête du mariage : des cœurs s'envolent au-dessus des mariés. */
  private mariage(sc: SceneEnCours): void {
    const [a, b] = (sc.maries ?? []).map((id) => this.h.perso(id));
    const place = this.h.place(sc.uid);
    // les mariés dans la lumière, dès la cérémonie
    if (a && b && place && sc.etape !== 'arrivee') {
      this.flaque
        .setVisible(true)
        .setPosition((a.x + b.x) / 2, (a.y + b.y) / 2 - 2)
        .setScale(0.35, 0.14)
        .setTint(0xffb8d8)
        .setAlpha(0.8)
        .setDepth(place.depth + 0.3);
    }
    if (!a || !b || sc.etape === 'arrivee') return;
    const tous = sc.etape === 'fete' ? 0.35 : 1.4;
    if (Math.floor(sc.t / tous) === Math.floor(this.dernierT / tous)) return;
    const x = (a.x + b.x) / 2;
    const y = Math.min(a.y, b.y) - 30;
    const img = this.scene.add.image(x + (Math.random() - 0.5) * 14, y, 'coeur').setDepth(9995);
    this.particules.add(img);
    this.scene.tweens.add({
      targets: img,
      y: y - 26,
      x: img.x + (Math.random() - 0.5) * 16,
      alpha: 0,
      duration: 1600,
      onComplete: () => {
        img.destroy();
        this.particules.delete(img);
      },
    });
  }

  // ---------- Boucle ----------

  update(): void {
    const s = this.h.session.state;
    const sc = s.scene;
    if (sc?.type === 'mariage') {
      this.mariage(sc);
      this.dernierT = sc.t;
    }
    // tant que le patron court jusqu'à la scène, le spectacle n'a pas commencé : rien sur scène
    const sp = sc?.type === 'spectacle' && sc.etape !== 'arrivee' ? this.h.session.content.scene.spectacles[sc.id] : undefined;
    const place = sc && sp ? this.h.place(sc.uid) : null;
    if (!sc || !sp || !place) {
      if (this.artistes.length && !this.sortie) this.partir();
      this.faisceaux.clear();
      if (sc?.type !== 'mariage' || sc.etape === 'arrivee') this.flaque.setVisible(false);
      this.suivreBulle();
      return;
    }
    const cle = `${sc.uid}:${sc.id}:${sc.numero}`;
    if (cle !== this.cle) this.preparer(cle, sp.artiste);
    this.placeActuelle = place;
    const t = sc.t;
    const avant = Math.min(this.dernierT, t);
    const passe = (a: number) => avant < a && t >= a;
    switch (sp.artiste) {
      case 'chanteur':
      case 'rockstar':
        this.chanteur(sc, sp, place, t, passe, sp.artiste === 'rockstar');
        break;
      case 'apprenti':
      case 'magicien':
      case 'grand-magicien':
        this.magicien(sc, sp, place, t, avant, passe);
        break;
      case 'danseuses':
        this.danseuses(sc, place, t, passe);
        break;
    }
    // feu d'artifice au salut, sauf après un numéro raté
    if (passe(sc.duree - SORTIE) && !sc.rate) {
      const p = this.pos[Math.min(1, this.pos.length - 1)];
      if (p) this.h.fireworks(p.x, p.y - 30);
    }
    this.lumieres(place, t, sp.artiste);
    this.suivreBulle();
    this.dernierT = t;
  }

  /** Une réplique de l'artiste (bulle au-dessus de lui). */
  dit(text: string): void {
    this.bulle?.c.destroy();
    const b = this.h.bulle(text);
    b.c.setDepth(10000);
    this.bulle = { c: b.c, until: this.scene.time.now + 2600 + text.length * 30, qui: this.artistes.length > 1 ? 1 : 0, h: b.h };
    this.suivreBulle();
  }

  private suivreBulle(): void {
    if (!this.bulle) return;
    const p = this.pos[this.bulle.qui] ?? this.pos[0];
    if (this.scene.time.now > this.bulle.until || !p) {
      this.bulle.c.destroy();
      this.bulle = null;
      return;
    }
    // un peu plus haut que pour un client : on voit le tour de magie sous la bulle
    this.bulle.c.setPosition(Math.round(p.x), Math.round(this.h.bulleY(p.y - 46, this.bulle.h)));
  }

  // ---------- Mise en place ----------

  private preparer(cle: string, artiste: Artiste): void {
    this.vider();
    this.cle = cle;
    this.dernierT = 0;
    this.tourIdx = -1;
    this.sortie = false;
    const n = artiste === 'danseuses' ? 4 : 1;
    const tex = artiste === 'danseuses' ? 'sp:danseuses' : `sp:${artiste}`;
    for (let i = 0; i < n; i++) {
      this.artistes.push(this.scene.add.sprite(-999, -999, tex, artiste === 'danseuses' ? i * 6 : 0).setOrigin(0.5, 1));
      this.ombres.push(this.scene.add.image(-999, -999, 'shadow'));
      this.pos.push({ x: -999, y: -999 });
    }
  }

  private vider(): void {
    for (const a of this.artistes) a.destroy();
    for (const o of this.ombres) o.destroy();
    for (const o of this.objets.values()) o.destroy();
    for (const p of this.particules) p.destroy();
    this.artistes = [];
    this.ombres = [];
    this.pos = [];
    this.objets.clear();
    this.particules.clear();
    this.cle = '';
  }

  /** Fin du spectacle : la troupe sort côté cour, puis disparaît. */
  private partir(): void {
    this.sortie = true;
    const place = this.placeActuelle;
    for (const o of this.objets.values()) o.destroy();
    this.objets.clear();
    if (!place) return this.vider();
    const cle = this.cle;
    this.artistes.forEach((a, i) => {
      const fin = this.point(place, -1.25, 0.5);
      const ombre = this.ombres[i]!;
      const danseuse = a.texture.key === 'sp:danseuses';
      this.scene.tweens.add({
        targets: a,
        x: fin.x,
        y: fin.y,
        delay: i * 120,
        duration: 1100,
        onUpdate: () => {
          const k = Math.floor(this.scene.time.now / 120) % 4;
          a.setFrame(danseuse ? i * 6 + (k % 2 ? D.pas : D.hanches) : F.marche + k).setFlipX(this.vers(place, -1) < 0 && !danseuse);
          ombre.setPosition(a.x, a.y - 1);
          this.pos[i] = { x: a.x, y: a.y };
        },
        onComplete: () => {
          a.setVisible(false);
          ombre.setVisible(false);
          if (i === this.artistes.length - 1 && this.cle === cle) this.vider();
        },
      });
    });
  }

  // ---------- Géométrie ----------

  /** Point du plateau : u le long de la scène (-1 coulisse gauche, 1 droite), v de la toile du fond (0) au bord du public (1). */
  private point(p: ScenePlace, u: number, v: number): { x: number; y: number } {
    const k = 0.86;
    switch (p.rot) {
      case 1:
        return { x: p.L + p.W * (0.72 - 0.45 * v), y: p.T + p.H / 2 + (u * p.H * k) / 2 + 6 };
      case 2:
        return { x: p.L + p.W / 2 + (u * p.W * k) / 2, y: p.T + p.H * (0.62 - 0.3 * v) };
      case 3:
        return { x: p.L + p.W * (0.28 + 0.45 * v), y: p.T + p.H / 2 + (u * p.H * k) / 2 + 6 };
      default:
        return { x: p.L + p.W / 2 + (u * p.W * k) / 2, y: p.T + p.H * (0.26 + 0.5 * v) };
    }
  }

  /** De quel côté regarder : face au public si la scène est de profil, sinon dans le sens de la marche. */
  private vers(p: ScenePlace, dir: number): number {
    if (p.rot === 1) return -1;
    if (p.rot === 3) return 1;
    return dir < 0 ? -1 : 1;
  }

  private profondeur(p: ScenePlace, y: number): number {
    return p.depth + 0.5 + (y - p.T) / 10000;
  }

  /** Place un artiste (i) : position, image, sens, petit saut éventuel. */
  private poser(i: number, p: ScenePlace, u: number, v: number, frame: number, dir: number, lift = 0, visible = true): void {
    const a = this.artistes[i];
    if (!a) return;
    const pt = this.point(p, u, v);
    const dehors = Math.abs(u) > 1.12;
    a.setVisible(visible && !dehors)
      .setFrame(frame)
      .setFlipX(this.vers(p, dir) < 0)
      .setPosition(Math.round(pt.x), Math.round(pt.y - lift))
      .setDepth(this.profondeur(p, pt.y));
    this.ombres[i]!.setVisible(visible && !dehors)
      .setPosition(Math.round(pt.x), Math.round(pt.y - 1))
      .setScale(lift > 4 ? 0.7 : 1)
      .setDepth(this.profondeur(p, pt.y) - 0.01);
    this.pos[i] = { x: pt.x, y: pt.y - lift };
  }

  /** Entrée en scène : de la coulisse jusqu'à u, en marchant. Renvoie true tant qu'il marche. */
  private entree(i: number, p: ScenePlace, t: number, u: number, v: number, retard = 0): boolean {
    const dureeMarche = ENTREE - retard - 0.3;
    if (t >= ENTREE - 0.3 + 1e-6 || t - retard >= dureeMarche) return false;
    const k = clamp((t - retard) / dureeMarche);
    const pas = Math.floor(this.scene.time.now / 125) % 4;
    this.poser(i, p, lerp(-1.25, u, k), v, F.marche + pas, 1);
    return true;
  }

  // ---------- Particules (temps réel, elles s'effacent toutes seules) ----------

  private particule(
    frame: number,
    x: number,
    y: number,
    o: { dx?: number; dy?: number; ms?: number; tint?: number; scale?: [number, number]; gravite?: number; vague?: number; rot?: number; depth?: number; fondu?: boolean } = {},
  ): void {
    // sous les bulles (9995 < 10000) : on lit toujours ce que dit l'artiste
    const img = this.scene.add.sprite(x, y, 'sp:fx', frame).setDepth(o.depth ?? 9995);
    if (o.tint !== undefined) img.setTint(o.tint);
    const [s0, s1] = o.scale ?? [1, 1];
    img.setScale(s0);
    this.particules.add(img);
    const prog = { t: 0 };
    const phase = Math.random() * 6;
    this.scene.tweens.add({
      targets: prog,
      t: 1,
      duration: o.ms ?? 1400,
      onUpdate: () => {
        const k = prog.t;
        img
          .setPosition(x + (o.dx ?? 0) * k + Math.sin(k * 9 + phase) * (o.vague ?? 0), y + (o.dy ?? 0) * k + (o.gravite ?? 0) * k * k)
          .setScale(s0 + (s1 - s0) * k)
          .setAngle((o.rot ?? 0) * k)
          .setAlpha(o.fondu === false ? 1 : 1 - k * k);
      },
      onComplete: () => {
        img.destroy();
        this.particules.delete(img);
      },
    });
  }

  private note(x: number, y: number, n = 1): void {
    for (let i = 0; i < n; i++)
      this.particule(Math.random() < 0.5 ? FX.note : FX.note2, x + (Math.random() - 0.5) * 6 * n, y, {
        dx: (Math.random() - 0.3) * 14,
        dy: -22 - Math.random() * 12,
        ms: 1500 + Math.random() * 500,
        tint: COULEURS_NOTES[Math.floor(Math.random() * COULEURS_NOTES.length)]!,
        vague: 3,
        scale: [0.6, 0.9],
      });
  }

  private etincelles(x: number, y: number, n: number, rayon = 14, tint = 0xffe066): void {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random();
      this.particule(FX.etincelle, x, y, { dx: Math.cos(a) * rayon, dy: Math.sin(a) * rayon, ms: 700, tint, scale: [0.5, 0.15] });
    }
  }

  private fumee(x: number, y: number, n: number, taille = 2.2, depth?: number): void {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      this.particule(i % 2 ? FX.fumee : FX.fumee2, x + Math.cos(a) * 5, y + Math.sin(a) * 3, {
        dx: Math.cos(a) * 12,
        dy: Math.sin(a) * 6 - 10,
        ms: 1500,
        scale: [0.8, taille],
        ...(depth !== undefined ? { depth } : {}),
      });
    }
  }

  /** Un objet de tour de magie (créé à la demande, effacé au tour suivant). */
  private objet(id: string, frame: number): Phaser.GameObjects.Sprite {
    let o = this.objets.get(id);
    if (!o) {
      o = this.scene.add.sprite(-999, -999, 'sp:fx', frame).setOrigin(0.5, 1);
      this.objets.set(id, o);
    }
    return o.setFrame(frame).setVisible(true).setAlpha(1).setAngle(0).setScale(1);
  }

  private viderObjets(): void {
    for (const o of this.objets.values()) o.destroy();
    this.objets.clear();
  }

  // ---------- Chanteur de charme et rock star ----------

  private chanteur(sc: SceneEnCours, _sp: SpectacleDef, p: ScenePlace, t: number, passe: (a: number) => boolean, rock: boolean): void {
    const v = 0.3;
    if (this.entree(0, p, t, 0, v)) return;
    const now = this.scene.time.now / 1000;
    const jeu = t - ENTREE;
    const amp = rock ? 0.55 : 0.42;
    const w = rock ? 0.75 : 0.5;
    const u = amp * Math.sin(jeu * w);
    const dir = Math.cos(jeu * w) >= 0 ? 1 : -1;
    if (t >= sc.duree - SORTIE) {
      this.poser(0, p, u, v, F.salut, dir);
      if (passe(sc.duree - SORTIE)) this.etincelles(this.pos[0]!.x, this.pos[0]!.y - 20, 12, 22);
      return;
    }
    let frame: number = Math.floor(now / (rock ? 0.15 : 0.5)) % 2 ? F.joue2 : F.joue;
    let lift = 0;
    const cycle = rock ? jeu % 9 : jeu % 12;
    if (!rock) {
      if (cycle >= 6 && cycle < 8) frame = Math.floor(now / 0.5) % 2 ? F.geste2 : F.geste;
      else if (cycle >= 10 && cycle < 11.2) frame = F.special;
    } else {
      if (cycle >= 4 && cycle < 4.8) {
        frame = cycle < 4.4 ? F.geste : F.geste2;
        lift = Math.round(6 * Math.sin((Math.PI * (cycle - 4)) / 0.8));
      } else if (cycle >= 7) frame = F.special;
    }
    this.poser(0, p, u, v, frame, dir, lift);
    const a = this.pos[0]!;
    const bouche = { x: a.x + this.vers(p, dir) * 8, y: a.y - 24 };
    // les notes de musique sortent du micro (ou de la guitare)
    const tous = rock ? (cycle >= 7 ? 0.18 : 0.3) : 0.42;
    if (Math.floor(t / tous) !== Math.floor(this.dernierT / tous)) this.note(rock ? a.x + this.vers(p, dir) * 6 : bouche.x, rock ? a.y - 14 : bouche.y, rock && cycle >= 7 ? 2 : 1);
    if (!rock && passe(ENTREE + Math.floor(jeu / 12) * 12 + 10)) this.note(bouche.x, bouche.y - 4, 5);
    if (rock) {
      // flammes au bord de la scène à chaque saut, et pendant le salut final
      const flammes = cycle >= 4 && cycle < 5.8;
      for (const [k, cu] of [[0, -0.85], [1, 0.85]] as const) {
        const f = this.objet(`flamme${k}`, Math.floor(now * 10 + k) % 2 ? FX.flamme : FX.flamme2);
        const pt = this.point(p, cu, 0.95);
        f.setVisible(flammes)
          .setPosition(pt.x, pt.y + 4)
          .setScale(1.4 + 0.3 * Math.sin(now * 20 + k))
          .setDepth(this.profondeur(p, pt.y) + 0.1);
      }
      if (passe(ENTREE + Math.floor(jeu / 9) * 9 + 4)) {
        for (const cu of [-0.85, 0.85]) {
          const pt = this.point(p, cu, 0.95);
          this.etincelles(pt.x, pt.y - 8, 8, 18, 0xff9a2a);
        }
      }
      if (cycle >= 7 && Math.floor(t / 0.25) !== Math.floor(this.dernierT / 0.25)) this.etincelles(a.x + this.vers(p, dir) * 10, a.y - 16, 3, 10, 0xffe066);
    }
  }

  // ---------- Magiciens ----------

  private magicien(sc: SceneEnCours, sp: SpectacleDef, p: ScenePlace, t: number, avant: number, passe: (a: number) => boolean): void {
    const v = 0.3;
    const u0 = -0.15;
    const tex = `sp:${sp.artiste}`;
    this.texMagicien = tex;
    const a = this.artistes[0]!;
    if (a.texture.key !== tex && a.texture.key !== `${tex}-brule`) a.setTexture(tex);
    if (this.entree(0, p, t, u0, v)) return;
    const now = this.scene.time.now / 1000;
    const tour = tourEnCours(sc, sp);
    if (!tour || t >= sc.duree - SORTIE) {
      if (this.tourIdx !== -1) {
        this.viderObjets();
        this.tourIdx = -1;
      }
      this.poser(0, p, u0, v, t >= sc.duree - SORTIE ? F.salut : Math.floor(now / 0.6) % 2 ? F.joue2 : F.joue, 1);
      return;
    }
    if (tour.index !== this.tourIdx) {
      this.viderObjets();
      this.tourIdx = tour.index;
    }
    const l = tour.local;
    const lAvant = avant - tour.debut;
    const moment = passe(tour.debut + MOMENT);
    const rate = sc.rate;
    if (moment) {
      if (rate && tour.tour.id !== 'disparition') sfx.rate();
      else sfx.magie();
    }
    this.tour(tour.tour, p, l, lAvant, v, u0, rate, moment, now);
  }

  private tour(tour: TourDef, p: ScenePlace, l: number, lAvant: number, v: number, u0: number, rate: boolean, moment: boolean, now: number): void {
    const passe = (x: number) => lAvant < x && l >= x;
    const alterne = (a: number, b: number, periode: number) => (Math.floor(now / periode) % 2 ? b : a);
    const baguette = () => {
      const m = this.pos[0]!;
      return { x: m.x + this.vers(p, 1) * 12, y: m.y - 26 };
    };
    // annonce : baguette levée
    if (l < 1) {
      this.poser(0, p, u0, v, F.geste, 1);
      if (passe(0.2)) this.etincelles(baguette().x, baguette().y, 6, 8);
      return;
    }
    const m = this.pos[0]!;
    switch (tour.id) {
      case 'lapin': {
        const uChapeau = 0.38;
        const table = this.objet('table', FX.tableChapeau);
        const pt = this.point(p, uChapeau, v - 0.05);
        table.setPosition(pt.x, pt.y).setDepth(this.profondeur(p, pt.y)).setScale(1.2);
        const haut = { x: pt.x, y: pt.y - 18 };
        if (l < 2) {
          this.poser(0, p, lerp(u0, 0.16, l - 1), v, F.marche + (Math.floor(now / 0.12) % 4), 1);
          break;
        }
        if (l < MOMENT) {
          this.poser(0, p, 0.16, v, alterne(F.special, F.geste, 0.5), 1);
          if (Math.floor(l / 0.3) !== Math.floor(lAvant / 0.3)) this.particule(FX.etincelle, baguette().x, baguette().y, { dx: haut.x - baguette().x, dy: haut.y - baguette().y, ms: 400, scale: [0.5, 0.3] });
          break;
        }
        if (moment) this.etincelles(haut.x, haut.y, 12, 16);
        const lapin = this.objet('lapin', FX.lapin).setDepth(table.depth + 0.01);
        const sortie = clamp((l - MOMENT) / 0.3);
        if (!rate) {
          lapin.setPosition(haut.x, pt.y - 4 - sortie * 7 - (Math.floor(now * 2) % 2 && l > 7 ? 1 : 0)).setFlipX(this.vers(p, -1) < 0);
          this.poser(0, p, 0.16, v, l < 8 ? F.geste2 : l < 9.5 ? F.salut : F.joue, 1);
          break;
        }
        // raté : le lapin s'enfuit, le magicien lui court après… et revient bredouille de l'autre côté
        if (l < 6.2) lapin.setPosition(haut.x, pt.y - 4 - sortie * 7);
        else {
          const uL = lerp(uChapeau, 1.45, (l - 6.2) / 2.2);
          const q = this.point(p, uL, v + 0.1);
          const saut = Math.abs(Math.sin((l - 6.2) * 9)) * 5;
          lapin
            .setFrame(Math.floor(now / 0.1) % 2 ? FX.lapinSaut : FX.lapinSaut2)
            .setFlipX(this.vers(p, 1) < 0)
            .setPosition(q.x, q.y - saut)
            .setVisible(uL < 1.12)
            .setDepth(this.profondeur(p, q.y) + 0.02);
        }
        if (l < 6.4) this.poser(0, p, 0.16, v, F.special, 1);
        else if (l < 9.2) this.poser(0, p, lerp(0.16, 1.4, (l - 6.4) / 2.4), v + 0.1, F.marche + (Math.floor(now / 0.08) % 4), 1);
        else this.poser(0, p, lerp(-1.3, u0, (l - 9.2) / 1.6), v, F.marche + (Math.floor(now / 0.14) % 4), 1);
        break;
      }
      case 'colombes': {
        if (l < 3.5) this.poser(0, p, u0, v, alterne(F.joue, F.joue2, 0.5), 1);
        else if (l < MOMENT) {
          this.poser(0, p, u0, v, alterne(F.geste, F.geste2, 0.25), 1);
          if (Math.floor(l / 0.25) !== Math.floor(lAvant / 0.25)) this.etincelles(m.x, m.y - 24, 3, 8);
          break;
        } else this.poser(0, p, u0, v, rate ? alterne(F.joue, F.joue2, 0.8) : l < 8 ? F.geste2 : l < 9.5 ? F.salut : F.joue, 1);
        if (l < MOMENT) break;
        if (moment) this.etincelles(m.x, m.y - 26, 10, 14, 0xffffff);
        const sol = this.point(p, u0, v + 0.15);
        for (let i = 0; i < 3; i++) {
          const c = this.objet(`colombe${i}`, FX.colombe).setDepth(this.profondeur(p, sol.y) + 0.05);
          const x0 = m.x + (i - 1) * 4;
          const y0 = m.y - 26;
          const k = l - MOMENT;
          const flap = Math.floor(now / 0.08 + i) % 2 ? FX.colombe : FX.colombe2;
          if (!rate) {
            const e = 1 - Math.pow(1 - clamp(k / 2.6), 2);
            c.setFrame(flap)
              .setFlipX((i - 1) * this.vers(p, 1) < 0)
              .setPosition(x0 + (i - 1) * 34 * e + Math.sin(k * 6 + i) * 2, y0 - 46 * e)
              .setAlpha(1 - clamp((k - 2) / 0.6))
              .setDepth(9995);
            continue;
          }
          // raté : elles battent des ailes… puis tombent comme des cailloux, et restent sonnées
          const xs = sol.x + (i - 1) * 12;
          if (k < 0.6) c.setFrame(flap).setPosition(x0 + (i - 1) * 6 * k, y0 - 8 * k);
          else if (k < 1.1) {
            const f = (k - 0.6) / 0.5;
            c.setFrame(FX.colombe2).setPosition(lerp(x0 + (i - 1) * 3.6, xs, f), lerp(y0 - 4.8, sol.y + 2, f * f)).setAngle(90 * f);
          } else {
            const rebond = k < 1.35 ? Math.sin(((k - 1.1) / 0.25) * Math.PI) * 3 : 0;
            c.setFrame(FX.colombeTombee).setPosition(xs, sol.y + 2 - rebond).setVisible(l < 10.4);
            const et = this.objet(`etoiles${i}`, FX.etoiles);
            et.setPosition(xs + Math.sin(now * 5 + i) * 2, sol.y - 8).setVisible(l < 10.4).setDepth(c.depth + 0.01).setAlpha(Math.floor(now * 4 + i) % 2 ? 1 : 0.5);
          }
          if (passe(10.4)) this.fumee(xs, sol.y - 2, 3, 1.2);
        }
        break;
      }
      case 'disparition': {
        if (l < MOMENT) {
          // il tourne sur lui-même, de plus en plus vite
          const periode = 0.4 - 0.32 * clamp((l - 1) / 4.5);
          this.poser(0, p, u0, v, F.geste2, Math.floor((l - 1) / periode) % 2 ? -1 : 1);
          if (Math.floor(l / 0.3) !== Math.floor(lAvant / 0.3)) this.etincelles(m.x, m.y - 4, 2, 10, 0xd07aff);
          break;
        }
        if (moment) {
          this.fumee(m.x, m.y - 10, 8, 2.6);
          sfx.pop();
        }
        const a = this.artistes[0]!;
        if (!rate) {
          const uRetour = 0.55;
          if (l < 8.5) this.poser(0, p, u0, v, F.joue, 1, 0, l < 5.6);
          else this.poser(0, p, uRetour, v, l < 9.5 ? F.geste2 : l < 10.5 ? F.salut : F.joue, -1);
          if (passe(8.5)) {
            const r = this.point(p, uRetour, v);
            this.fumee(r.x, r.y - 10, 5, 1.6);
            this.etincelles(r.x, r.y - 20, 10, 16);
          }
          break;
        }
        // raté : la fumée se dissipe… il est toujours là, tout noir, et il tousse
        if (passe(6.2)) sfx.rate();
        const brule = l >= 5.7 && l < 10.8;
        const tex = brule && this.scene.textures.exists(`${this.texMagicien}-brule`) ? `${this.texMagicien}-brule` : this.texMagicien;
        if (a.texture.key !== tex) a.setTexture(tex);
        const toux = l > 6 && l < 7.8 ? (Math.floor(now / 0.12) % 2 ? 1 : 0) : 0;
        this.poser(0, p, u0, v, l < 7 ? F.joue : alterne(F.joue, F.joue2, 0.4), 1, toux);
        if (brule && Math.floor(l / 0.35) !== Math.floor(lAvant / 0.35)) this.particule(FX.fumee, m.x + (Math.random() - 0.5) * 6, m.y - 30, { dy: -14, ms: 1100, scale: [0.3, 0.7], vague: 2 });
        if (passe(10.8)) this.fumee(m.x, m.y - 14, 4, 1.4);
        break;
      }
      case 'cartes': {
        const main = { x: m.x + this.vers(p, 1) * 4, y: m.y - 18 };
        if (l < MOMENT) {
          // il bat les cartes : elles sautent d'une main à l'autre
          this.poser(0, p, u0, v, alterne(F.special, F.joue, 0.3), 1);
          if (Math.floor(l / 0.12) !== Math.floor(lAvant / 0.12))
            this.particule(FX.carte, main.x - 6, main.y, { dx: 14 * this.vers(p, 1), dy: 0, gravite: 0, vague: 0, ms: 320, rot: 360, scale: [0.7, 0.7], fondu: false });
          break;
        }
        if (!rate) {
          if (moment)
            for (let i = 0; i < 14; i++) {
              const a = -Math.PI / 2 + (i / 13 - 0.5) * 1.8;
              this.particule(i % 3 ? FX.carte : FX.carteCoeur, main.x, main.y, { dx: Math.cos(a) * 34, dy: Math.sin(a) * 50, gravite: 40, ms: 1200, rot: 540, scale: [0.7, 0.7] });
            }
          this.poser(0, p, u0, v, l < 10 ? F.geste2 : F.salut, 1);
          const dame = this.objet('dame', FX.dameDeCoeur);
          const k = clamp((l - 6.6) / 0.5);
          dame
            .setPosition(m.x + this.vers(p, 1) * 14, m.y - 22)
            .setScale(1.4 * k)
            .setVisible(l >= 6.6 && l < 10)
            .setDepth(9990);
          if (passe(6.6)) this.etincelles(dame.x, dame.y - 12, 12, 18);
          break;
        }
        // raté : les cartes s'envolent partout et retombent en vrac sur la scène (et sur le public)
        this.poser(0, p, u0, v, l < 6 ? F.special : l < 9 ? F.salut : alterne(F.joue, F.joue2, 0.5), 1);
        const k = l - MOMENT;
        for (let i = 0; i < 18; i++) {
          const c = this.objet(`carte${i}`, i % 4 ? FX.carte : FX.carteCoeur);
          const cible = this.point(p, u0 + (hash(i) - 0.5) * 1.6, v + hash(i + 50) * 0.9 - 0.1);
          const duree = 0.7 + hash(i + 9) * 0.5;
          const f = clamp(k / duree);
          const x = lerp(main.x, cible.x, f);
          const y = lerp(main.y, cible.y, f) - Math.sin(f * Math.PI) * (20 + hash(i + 3) * 25);
          c.setOrigin(0.5, 0.5)
            .setPosition(x, y)
            .setAngle(f < 1 ? k * 720 * (hash(i + 7) - 0.5) : hash(i + 11) * 80 - 40)
            .setScale(0.7)
            .setVisible(l < 10.5)
            .setDepth(f < 1 ? 9995 : this.profondeur(p, cible.y) + 0.02);
        }
        break;
      }
      case 'levitation': {
        if (l < MOMENT) {
          this.poser(0, p, u0, v, alterne(F.geste, F.geste2, 0.5), 1);
          if (Math.floor(l / 0.25) !== Math.floor(lAvant / 0.25)) this.etincelles(m.x, m.y, 3, 10);
          break;
        }
        const lift = l < 6.5 ? 16 * (l - MOMENT) : l < 9.5 ? 16 + Math.sin((l - 6.5) * 3) * 2 : 16 * clamp(10.5 - l);
        this.poser(0, p, u0, v, l < 10.5 ? F.geste2 : F.salut, 1, Math.round(lift));
        if (lift > 2 && Math.floor(l / 0.2) !== Math.floor(lAvant / 0.2)) {
          const sol = this.point(p, u0, v);
          this.particule(FX.etincelle, sol.x + (Math.random() - 0.5) * 16, sol.y - 2, { dy: -8, ms: 600, scale: [0.4, 0.1], tint: 0xbfe8ff });
        }
        break;
      }
    }
  }

  // ---------- Danseuses ----------

  private danseuses(sc: SceneEnCours, p: ScenePlace, t: number, passe: (a: number) => boolean): void {
    const v = 0.3;
    const now = this.scene.time.now / 1000;
    const base = [-0.6, -0.2, 0.2, 0.6];
    const fin = t >= sc.duree - SORTIE;
    const jeu = t - ENTREE;
    const temps = 0.45;
    const compte = Math.floor(Math.max(0, jeu) / temps);
    const mesure = Math.floor(compte / 8) % 4;
    const k = compte % 8;
    for (let i = 0; i < 4; i++) {
      const frame0 = i * 6;
      // entrée : l'une après l'autre, au pas
      const retard = i * 0.35;
      if (t < ENTREE) {
        const f = clamp((t - retard) / (ENTREE - 1.05 - 0.1));
        const pas = f < 1 ? (Math.floor(now / 0.2) % 2 ? D.pas : D.hanches) : D.hanches;
        this.poser(i, p, lerp(-1.25, base[i]!, f), v, frame0 + pas, 1);
        continue;
      }
      if (fin) {
        this.poser(i, p, base[i]!, v, frame0 + D.salut, 1);
        continue;
      }
      let img: number;
      let du = 0;
      if (mesure < 2) img = [D.droite, D.hanches, D.gauche, D.hanches][k % 4]!;
      else if (mesure === 2) img = k === i ? D.droite : k === i + 4 ? D.gauche : D.bras; // la vague : chacune à son tour
      else {
        img = k % 2 ? D.hanches : D.bras;
        du = 0.12 * Math.sin((Math.PI * k) / 4);
      }
      this.poser(i, p, base[i]! + du, v, frame0 + img, 1, img === D.bras && mesure === 3 ? 2 : 0);
    }
    // des plumes qui volent au début de chaque mesure
    const mesureAvant = Math.floor(Math.max(0, this.dernierT - ENTREE) / (8 * temps));
    void passe;
    if (jeu > 0 && !fin && Math.floor(jeu / (8 * temps)) !== mesureAvant) {
      const d = this.pos[Math.floor(Math.random() * 4)]!;
      for (let n = 0; n < 3; n++)
        this.particule(FX.plume, d.x + (Math.random() - 0.5) * 10, d.y - 28, { dx: (Math.random() - 0.5) * 30, dy: 18, ms: 1800, vague: 5, rot: 90, scale: [0.8, 0.8] });
    }
  }

  // ---------- Lumières ----------

  private lumieres(p: ScenePlace, t: number, artiste: Artiste): void {
    const g = this.faisceaux.clear();
    const cibles = this.pos.filter((q) => q.x > -900);
    if (!cibles.length) {
      this.flaque.setVisible(false);
      return;
    }
    const mx = cibles.reduce((a, q) => a + q.x, 0) / cibles.length;
    const my = cibles.reduce((a, q) => a + q.y, 0) / cibles.length;
    const vegas = artiste === 'rockstar' || artiste === 'grand-magicien' || artiste === 'danseuses';
    const couleurs = vegas ? [0xff5ac8, 0x5ae0ff, 0xffe066] : artiste === 'chanteur' ? [0xfff2c0, 0xfff2c0] : [0xffd890, 0xffd890];
    const large = artiste === 'danseuses' ? 34 : 12;
    couleurs.forEach((c, i) => {
      const ox = p.L + p.W * (couleurs.length === 3 ? [0.1, 0.5, 0.9][i]! : [0.12, 0.88][i]!);
      const oy = p.T - 46;
      const bal = vegas ? Math.sin(t * 1.3 + i * 2) * 22 : 0;
      g.fillStyle(c, vegas ? 0.1 : 0.08);
      g.fillTriangle(ox - 2, oy, ox + 2, oy, mx + bal - large, my);
      g.fillTriangle(ox + 2, oy, mx + bal - large, my, mx + bal + large, my);
    });
    g.setDepth(p.depth + 0.3);
    this.flaque
      .setVisible(true)
      .setPosition(mx, my - 2)
      .setScale((artiste === 'danseuses' ? 0.9 : 0.4) * (p.W / 128), 0.16)
      .setTint(vegas ? 0xffc8f0 : 0xfff2c0)
      .setAlpha(0.7)
      .setDepth(p.depth + 0.31);
  }
}
