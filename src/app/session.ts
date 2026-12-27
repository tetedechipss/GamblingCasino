// La partie en cours : relie la simulation, la sauvegarde, l'affichage Phaser et les menus.
import * as G from '../sim/game.ts';
import { canPlace, cellAt, findPlacement, footprintCells, peutPivoter, rotatedSize, rotationPermise, rotationSuivante, type Candidate, type PlacementCheck } from '../sim/grid.ts';
import { formatMoney } from '../sim/format.ts';
import { deserialize, exportCode, importCode, serialize } from '../sim/save.ts';
import { chooseCard } from '../sim/cards.ts';
import { buyNode, demenager, moveStatus, nextVenue, traitOffer } from '../sim/progression.ts';
import { absenceGain, applyAbsence, type Absence } from '../sim/offline.ts';
import { answerDemande } from '../sim/mecaniques.ts';
import { lancerMariage, lancerSpectacle } from '../sim/scene.ts';
import { arriveeEnCours, declencherIntro, marquerVuesJusqua, terminerArrivee as terminerArriveeSim, terminerCine } from '../sim/histoire.ts';
import { passerTutoriel, startTutorial, tutoGeste, tutoSignal } from '../sim/tutoriel.ts';
import type { Content, GameState, Rot, SimEvent, SuiteTuto } from '../sim/types.ts';
import { Store } from './store.ts';
import { acheterArticle, attentePub, dureeCourte, pubsRestantes, recompensePub, rerollCartes, rerollTraits, tickBoosts, vitesseBoost, type MoyenReroll } from '../sim/magasin.ts';
import { majQuetes, prendreQuete } from '../sim/quetes.ts';
import { PubSimulee, type EmplacementPub, type FournisseurPub } from './pubs.ts';
import { sfx } from '../game/sfx.ts';

const SAVE_KEY = 'cave-a-vegas/sauvegarde';
/** Menu de test (sur l'ordinateur du créateur seulement) : sauvegarde à part, la vraie partie n'est jamais touchée. */
export const TEST_SAVE_KEY = 'cave-a-vegas/sauvegarde-test';
const BAD_SAVE_KEY = 'cave-a-vegas/sauvegarde-illisible';
/** Partie d'avant les grandes retouches (lieux, gérant, événements) : gardée en copie, jamais effacée. */
export const OLD_SAVE_KEY = 'cave-a-vegas/sauvegarde-avant-retouches';
const SETTINGS_KEY = 'cave-a-vegas/options';

export interface Settings {
  son: boolean;
  /** Musique de fond (une par lieu, générée par le code). */
  musique: boolean;
  vibrations: boolean;
}

export type BuildState =
  | { mode: 'off' }
  | { mode: 'select'; selectedUid: number | null }
  | {
      mode: 'place';
      defId: string;
      x: number;
      y: number;
      rot: Rot;
      movingUid: number | null;
      check: PlacementCheck;
      fromShop: boolean;
      /** Nombre d'objets déjà posés d'affilée (achat en série). */
      poses?: number;
      /** Achat en série : où le précédent a été posé (le suivant est proposé avec le même décalage). */
      prev?: { x: number; y: number; rot: Rot };
    };

export interface Toast {
  id: number;
  text: string;
  kind: 'info' | 'erreur' | 'succes';
}

/** Fenêtre au milieu de l'écran : « Tu peux déménager ! » ou « Veuillez ouvrir votre paquet ». */
export type Popup = 'demenager' | 'paquet' | null;

/** Ce qui occupe l'écran : le jeu, la page d'accueil, ou une cinématique (le jeu est alors gelé : le temps ne passe pas). */
export type Ecran = 'jeu' | 'accueil' | 'cine';

/** Combien d'anciennes parties (copies avant « Nouvelle partie ») on garde sur l'appareil. */
const COPIES_GARDEES = 3;

export type Panel = 'none' | 'boutique' | 'magasin' | 'employes' | 'clients' | 'cartes' | 'demenager' | 'options' | 'scene' | 'test';

export class Session {
  readonly content: Content;
  state: GameState;
  /** Incrémenté quand l'état change (les menus se redessinent). */
  readonly version = new Store(0);
  readonly build = new Store<BuildState>({ mode: 'off' });
  readonly panel = new Store<Panel>('none');
  readonly toasts = new Store<Toast[]>([]);
  /** Clients découverts depuis la dernière visite du menu Clients (pastille sur le bouton). */
  readonly discovered = new Store<string[]>([]);
  readonly settings: Store<Settings>;
  /** Fenêtre « Pendant ton absence… » (null = fermée). */
  readonly absence = new Store<Absence | null>(null);
  readonly popup = new Store<Popup>(null);
  /** Écran de fin du voyage (Las Vegas) ouvert. */
  readonly fin = new Store(false);
  /** Ce qui est à l'écran : le jeu, la page d'accueil, ou une cinématique. */
  readonly ecran = new Store<Ecran>('jeu');
  /** La cinématique à l'écran (quand ecran = « cine ») ; `rejeu` : jouée depuis le menu de test, la partie n'en garde rien. */
  cineEnCours: { id: string; rejeu: boolean } | null = null;
  /** La cinématique est en pause (« Passer ? » demandé). */
  readonly cinePause = new Store(false);
  /** Vitesse de la cinématique (bouton « Accélérer » en haut à gauche) : 1 normal, 2 deux fois plus vite. */
  readonly cineVitesse = new Store(1);
  /** Demande de passer la cinématique (confirmée) : le moteur fait un fondu au noir puis la termine. */
  readonly cinePasser = new Store(0);
  /** Une vraie partie sauvegardée existe (bouton « Continuer » de l'accueil). */
  aSauvegarde = false;
  /** Fenêtre « Nouvelle partie » : l'ancienne partie venait d'avant les grandes retouches (gardée en copie). */
  readonly redemarrage = new Store(false);
  /** Fenêtre « Du nouveau ! » après la conversion d'une sauvegarde (null = fermée). */
  readonly nouveautes = new Store<string | null>(null);
  /** L'onglet Cartes ouvre le paquet tout de suite (bouton « Ouvrir » de la fenêtre du paquet). */
  ouvrirPaquet = false;
  /** Paquets déjà annoncés par la fenêtre (on n'annonce que les nouveaux). */
  private paquetsVus = 0;
  /**
   * Position à l'écran (pixels CSS) d'un point de la salle (cases du décor), et taille d'une case : fourni par l'affichage
   * (RoomScene), utilisé par les flèches du tutoriel. null tant que le jeu n'est pas prêt.
   */
  projeter: ((x: number, y: number) => { x: number; y: number; k: number } | null) | null = null;
  /** Direction du joystick tactile (-1..1). */
  readonly stick = { dx: 0, dy: 0 };
  /** Vitesse du temps (bouton ×1 / ×2 / ×4 ; en dev, ?vitesse=10 pour les tests). */
  readonly vitesse = new Store(1);
  get speed(): number {
    return this.vitesse.get();
  }
  set speed(v: number) {
    this.vitesse.set(v);
  }
  /** Bouton de vitesse : ×1 → ×2 → ×4 → ×1. */
  cycleSpeed(): void {
    const v = this.speed;
    this.speed = v < 2 ? 2 : v < 4 ? 4 : 1;
  }

  /**
   * Qui montre les pubs. Aujourd'hui une fausse pub de 3 secondes ; pour une vraie régie, donner ici un autre
   * `FournisseurPub` (voir src/app/pubs.ts) : le reste du jeu ne change pas.
   */
  fournisseurPub: FournisseurPub = new PubSimulee();
  /** Une pub est à l'écran (on n'en lance pas deux). */
  private pubEnCours = false;
  private derniereQuete = 0;

  private acc = 0;
  private listeners = new Set<(ev: SimEvent[]) => void>();
  private toastId = 0;
  private lastNotify = 0;

  /** Clé de la sauvegarde (la partie de test a la sienne). */
  readonly saveKey: string;

  constructor(content: Content, storage: Storage | null = globalThis.localStorage ?? null, saveKey = SAVE_KEY) {
    this.content = content;
    this.storage = storage;
    this.saveKey = saveKey;
    this.settings = new Store<Settings>(this.loadSettings());
    this.state = this.loadOrCreate();
    this.paquetsVus = this.paquets();
  }

  // ---------- Gains hors ligne ----------

  private hiddenAt: { real: number; sim: number } | null = null;

  /** Le joueur revient : ajoute les gains de son absence et affiche la fenêtre si elle a été longue. */
  private welcomeBack(secondes: number, arrierePlan: boolean): void {
    const a = absenceGain(this.state, this.content, secondes, arrierePlan);
    if (a.secondes <= 0) return;
    applyAbsence(this.state, a);
    // (pas de fenêtre pendant le tutoriel)
    if (this.state.tuto) {
      this.saveNow();
      this.notify();
      return;
    }
    if (a.secondes >= 60 && (a.gain > 0 || a.secondes >= 300)) this.absence.set(a);
    else if (a.gain > 0) this.toast(`+${formatMoney(a.gain)} pendant que tu étais ailleurs.`, 'succes');
    this.saveNow();
    this.notify();
  }

  private storage: Storage | null;

  // ---------- Boucle ----------

  /** Avance le temps réel écoulé (secondes). Renvoie la fraction de pas restante pour lisser l'affichage. */
  tick(realDt: number): { alpha: number; stepped: boolean } {
    // accueil et cinématiques : le jeu est gelé, le temps ne passe pas
    if (this.ecran.get() !== 'jeu') return { alpha: 0, stepped: false };
    // bonus du magasin à gemmes : ils comptent en secondes réelles ; l'accélérateur impose sa vitesse
    tickBoosts(this.state, Math.min(realDt, 0.25));
    this.acc += Math.min(realDt, 0.25) * Math.max(this.speed, vitesseBoost(this.state));
    let stepped = false;
    let n = 0;
    const events: SimEvent[] = [];
    while (this.acc >= G.DT && n < 200) {
      events.push(...G.step(this.state, this.content));
      this.acc -= G.DT;
      stepped = true;
      n++;
    }
    if (events.length) this.emit(events);
    const now = performance.now();
    if (now - this.lastNotify > 200) {
      this.lastNotify = now;
      this.checkQuetes(now);
      this.checkPopups();
      this.notify();
    }
    return { alpha: this.acc / G.DT, stepped };
  }

  /** Une fois par seconde : note les quêtes finies et prévient le joueur. */
  private checkQuetes(maintenantMs: number): void {
    if (maintenantMs - this.derniereQuete < 1000) return;
    this.derniereQuete = maintenantMs;
    if (this.state.tuto) return;
    for (const q of majQuetes(this.state, this.content)) this.toast(`Quête finie : ${q.nom} ! Prends ta récompense dans le Magasin 💎.`, 'succes');
  }

  onEvents(fn: (ev: SimEvent[]) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(ev: SimEvent[]): void {
    // les annonces de la partie (nouveau client, jackpot…) se taisent pendant le tutoriel
    const annonce = (text: string, kind: Toast['kind']) => {
      if (!this.state.tuto) this.toast(text, kind);
    };
    for (const e of ev) {
      if (e.type === 'nouveau-client') {
        this.discovered.update((l) => (l.includes(e.npcId) ? l : [...l, e.npcId]));
      } else if (e.type === 'carte-offre') {
        annonce('Paquet de cartes gagné ! Ouvre-le (menu Cartes).', 'succes');      } else if (e.type === 'jackpot') {
        const cl = this.state.clients.find((q) => q.id === e.clientId);
        const nom = (cl && this.content.npcs[cl.npcId]?.nom) ?? 'Un client';
        const jeu = this.content.equipment[this.state.equipment.find((q) => q.uid === e.uid)?.defId ?? '']?.nom ?? 'un jeu';
        annonce(`JACKPOT ! ${nom} gagne à « ${jeu} » : le casino paie ${formatMoney(e.amount)}.`, 'erreur');
      } else if (e.type === 'grosse-mise') {
        const cl = this.state.clients.find((q) => q.id === e.clientId);
        const nom = (cl && this.content.npcs[cl.npcId]?.nom) ?? 'Un client';
        annonce(`Grosse mise ! ${nom} a tout misé… et tout perdu : +${formatMoney(e.amount)} pour le casino.`, 'succes');
      } else if (e.type === 'meca') {
        this.toast(e.texte, e.quoi === 'fin' ? 'info' : 'succes');
        if (e.quoi === 'debut') sfx.fete();
        else if (e.quoi === 'parrain') sfx.parrain();
        else if (e.quoi === 'cadeau') sfx.buy();
      } else if (e.type === 'scene') {
        this.toast(e.texte, e.quoi === 'annule' ? 'erreur' : e.quoi === 'fin' ? 'info' : 'succes');
        if (e.quoi === 'debut' || e.quoi === 'oui') sfx.fete();
      } else if (e.type === 'demande') {
        sfx.demande();
      } else if (e.type === 'reponse') {
        this.toast(`${e.titre} : ${e.texte}`, e.bon ? 'succes' : 'info');
      } else if (e.type === 'tuto') {
        if (e.quoi === 'etape') sfx.card();
        else if (e.quoi === 'avance') sfx.coin();
      } else if (e.type === 'fin') {
        this.popup.set(null);
        this.panel.set('none');
        this.fin.set(true);
        sfx.fin();
      }
    }
    for (const l of this.listeners) l(ev);
  }

  private paquets(): number {
    return this.state.offreCartes ? 1 + this.state.cartesEnAttente : 0;
  }

  /**
   * Fenêtres au milieu de l'écran, quand le joueur n'est pas déjà dans un menu :
   * « Tu peux déménager ! » (une fois par lieu), puis « Veuillez ouvrir votre paquet » à chaque nouveau paquet.
   */
  private checkPopups(): void {
    const paquets = this.paquets();
    if (paquets < this.paquetsVus) this.paquetsVus = paquets;
    if (this.popup.get() || this.panel.get() !== 'none' || this.build.get().mode !== 'off' || this.absence.get() || this.redemarrage.get() || this.nouveautes.get()) return;
    const s = this.state;
    // pendant le tutoriel (ou le message d'arrivée du Parrain), c'est lui qui parle : pas de fenêtre en plus
    if (s.meta.histoire.arrivee) return;
    if (s.tuto) {
      this.paquetsVus = paquets;
      return;
    }
    if (!s.demenagementPropose && moveStatus(s, this.content).ok) {
      s.demenagementPropose = true;
      this.popup.set('demenager');
      sfx.pack();
      return;
    }
    if (paquets > this.paquetsVus) {
      this.paquetsVus = paquets;
      this.popup.set('paquet');
      sfx.pack();
    }
  }

  /** Réponse à une fenêtre du milieu de l'écran. */
  answerPopup(oui: boolean): void {
    const p = this.popup.get();
    this.popup.set(null);
    if (!oui) return;
    if (p === 'demenager') this.openMove();
    else if (p === 'paquet') {
      this.ouvrirPaquet = true;
      this.panel.set('cartes');
    }
  }

  notify(): void {
    this.version.update((v) => v + 1);
  }

  toast(text: string, kind: Toast['kind'] = 'info'): void {
    // pendant le tutoriel, pas de messages : c'est le Parrain qui parle (seules restent les erreurs, « Pas assez d'argent »…)
    if (this.state?.tuto && kind !== 'erreur') return;
    const t = { id: ++this.toastId, text, kind };
    this.toasts.update((l) => [...l.slice(-3), t]);
    setTimeout(() => this.toasts.update((l) => l.filter((q) => q.id !== t.id)), 2600 + text.length * 45);
  }

  // ---------- Patron ----------

  movePlayer(dx: number, dy: number): void {
    G.movePlayer(this.state, this.content, dx, dy);
  }

  // ---------- Achats et aménagement ----------

  priceOf(defId: string): number {
    return G.priceOf(this.state, this.content, defId);
  }

  shopItems() {
    const v = G.venueOf(this.state, this.content);
    return Object.values(this.content.equipment).filter((d) => d.lieux.includes(v.id) && !d.deBase);
  }

  openBuild(): void {
    this.panel.set('none');
    this.build.set({ mode: 'select', selectedUid: null });
  }

  closeBuild(): void {
    this.build.set({ mode: 'off' });
    this.notify();
  }

  /**
   * Pendant le message d'arrivée du Parrain, ce qu'il montre (agrandir la salle, la scène, la salle de mariage) ne s'achète pas :
   * il le montre seulement, pour que le joueur sache que c'est possible.
   */
  private parrainMontre(defId: string | null): boolean {
    const m = arriveeEnCours(this.state, this.content)?.arrivee?.montre;
    if (!m) return false;
    return defId ? m.objet === defId : m.onglet === 'zones' && !m.objet;
  }

  startPlacing(defId: string, fromShop = true): void {
    if (fromShop && this.parrainMontre(defId)) {
      this.toast('Le Parrain te le montre seulement : tu pourras l’acheter plus tard.', 'info');
      return;
    }
    const max = this.content.equipment[defId]?.max;
    if (max && G.countOwned(this.state, defId) >= max) {
      this.toast(`Pas plus de ${max} dans la salle`, 'erreur');
      return;
    }
    if (this.state.money < this.priceOf(defId)) {
      this.toast('Pas assez d’argent', 'erreur');
      return;
    }
    // un peu au-dessus du patron (en petites cases)
    const [px, py] = cellAt(this.state.player.x, this.state.player.y);
    const near: [number, number] = [px, py - 4];
    const spot = findPlacement(this.content, G.roomOf(this.state, this.content), this.state.equipment, defId, near);
    this.panel.set('none');
    if (!spot) {
      this.toast('Plus de place pour ça ! Déplace ou revends quelque chose.', 'erreur');
      return;
    }
    this.build.set({ mode: 'place', ...spot, movingUid: null, check: { ok: true }, fromShop });
  }

  startMove(uid: number): boolean {
    const e = this.state.equipment.find((q) => q.uid === uid);
    if (!e) return false;
    // la scène ne bouge pas pendant un spectacle (ni la zone pendant un mariage)
    const lock = G.sceneLock(this.state, this.content, uid);
    if (lock) {
      this.toast(lock, 'erreur');
      sfx.error();
      return false;
    }
    // une table déjà posée de travers (ancienne partie) se remet de face dès qu'on la déplace
    const def = this.content.equipment[e.defId]!;
    const rot = rotationPermise(def, e.rot) ? e.rot : 0;
    this.build.set({ mode: 'place', defId: e.defId, x: e.x, y: e.y, rot, movingUid: uid, check: { ok: true }, fromShop: false });
    return true;
  }

  private recheck(b: Extract<BuildState, { mode: 'place' }>): BuildState {
    const cand: Candidate = { defId: b.defId, x: b.x, y: b.y, rot: b.rot };
    return { ...b, check: canPlace(this.content, G.roomOf(this.state, this.content), this.state.equipment, cand, b.movingUid ?? 0) };
  }

  /** Centre le fantôme sur la petite case visée. */
  setGhostCell(cx: number, cy: number): void {
    const b = this.build.get();
    if (b.mode !== 'place') return;
    const def = this.content.equipment[b.defId]!;
    const [w, h] = rotatedSize(def, b.rot);
    const x = cx - Math.floor((w - 1) / 2);
    const y = cy - Math.floor((h - 1) / 2);
    if (x === b.x && y === b.y) return;
    this.build.set(this.recheck({ ...b, x, y }));
  }

  /** Place le coin du fantôme (objet pris et glissé : il garde sa position sous le doigt). */
  setGhostOrigin(x: number, y: number): void {
    const b = this.build.get();
    if (b.mode !== 'place' || (x === b.x && y === b.y)) return;
    this.build.set(this.recheck({ ...b, x, y }));
  }

  rotateGhost(): void {
    const b = this.build.get();
    if (b.mode !== 'place') return;
    const def = this.content.equipment[b.defId]!;
    if (!peutPivoter(def)) return;
    const [w0, h0] = rotatedSize(def, b.rot);
    const rot = rotationSuivante(def, b.rot);
    const [w1, h1] = rotatedSize(def, rot);
    // garde le même centre
    const x = Math.round(b.x + (w0 - w1) / 2);
    const y = Math.round(b.y + (h0 - h1) / 2);
    let next = this.recheck({ ...b, rot, x, y });
    if (next.mode === 'place' && !next.check.ok) {
      // Ça ne rentre pas tel quel : on glisse vers l'emplacement libre le plus proche, même orientation.
      const spot = findPlacement(this.content, G.roomOf(this.state, this.content), this.state.equipment, b.defId, [x + (w1 - 1) / 2, y + (h1 - 1) / 2], rot, b.movingUid ?? 0, true);
      if (spot) next = this.recheck({ ...b, ...spot });
    }
    this.build.set(next);
  }

  confirmPlace(): void {
    const b = this.build.get();
    if (b.mode !== 'place') return;
    const ev: SimEvent[] = [];
    const cand: Candidate = { defId: b.defId, x: b.x, y: b.y, rot: b.rot };
    const r = b.movingUid ? G.move(this.state, this.content, b.movingUid, b.x, b.y, b.rot, ev) : G.buy(this.state, this.content, cand, ev);
    if (!r.ok) {
      this.toast(r.reason ?? 'Impossible ici', 'erreur');
      return;
    }
    this.emit(ev);
    this.saveNow();
    // Achat : on enchaîne avec le même objet tant qu'on a de quoi le payer et de la place.
    const max = this.content.equipment[b.defId]?.max;
    if (!b.movingUid && this.state.money >= this.priceOf(b.defId) && !(max && G.countOwned(this.state, b.defId) >= max)) {
      const next = this.nextInSeries(b);
      if (next) {
        this.build.set(this.recheck({ ...b, ...next, poses: (b.poses ?? 0) + 1, prev: { x: b.x, y: b.y, rot: b.rot } }));
        this.notify();
        return;
      }
    }
    this.build.set(b.fromShop ? { mode: 'off' } : { mode: 'select', selectedUid: null });
    this.notify();
  }

  /**
   * Où proposer l'objet suivant d'un achat en série : le joueur a posé le 2e à côté du 1er (même sens) ?
   * Le 3e est proposé avec le même décalage (juste en dessous, à droite…). Sinon, à droite du dernier.
   */
  private nextInSeries(b: Extract<BuildState, { mode: 'place' }>): Candidate | null {
    const c = this.content;
    const room = G.roomOf(this.state, c);
    const def = c.equipment[b.defId]!;
    const [w, h] = rotatedSize(def, b.rot);
    if (b.prev && b.prev.rot === b.rot && (b.prev.x !== b.x || b.prev.y !== b.y)) {
      const guess: Candidate = { defId: b.defId, x: b.x + (b.x - b.prev.x), y: b.y + (b.y - b.prev.y), rot: b.rot };
      if (canPlace(c, room, this.state.equipment, guess).ok) return guess;
      const near = findPlacement(c, room, this.state.equipment, b.defId, [guess.x + (w - 1) / 2, guess.y + (h - 1) / 2], b.rot, 0, true);
      if (near) return near;
    }
    return findPlacement(c, room, this.state.equipment, b.defId, [b.x + w + (w - 1) / 2, b.y + (h - 1) / 2], b.rot);
  }

  cancelPlace(): void {
    const b = this.build.get();
    if (b.mode !== 'place') return;
    this.build.set(b.fromShop ? { mode: 'off' } : { mode: 'select', selectedUid: null });
  }

  /** Aménagement : toucher un objet le prend tout de suite pour le déplacer (Pivoter et Revendre restent dans la barre). */
  grab(cx: number, cy: number): boolean {
    if (this.build.get().mode !== 'select') return false;
    return this.grabUid(this.equipmentAt(cx, cy));
  }

  /** Prend cet objet en main (mode aménagement). */
  grabUid(uid: number | null): boolean {
    if (uid === null || this.build.get().mode !== 'select') return false;
    return this.startMove(uid);
  }

  /** Objet sur cette petite case : d'abord les meubles, puis les tapis. */
  equipmentAt(cx: number, cy: number): number | null {
    let best: number | null = null;
    let rank = 0;
    for (const e of this.state.equipment) {
      const def = this.content.equipment[e.defId];
      if (!def || !footprintCells(def, e.x, e.y, e.rot).some(([x, y]) => x === cx && y === cy)) continue;
      const r = def.couche ? 1 : 2;
      if (r > rank) {
        rank = r;
        best = e.uid;
      }
    }
    return best;
  }

  select(uid: number | null): void {
    if (this.build.get().mode === 'select') this.build.set({ mode: 'select', selectedUid: uid });
  }

  rotateInPlace(uid: number): void {
    const e = this.state.equipment.find((q) => q.uid === uid);
    if (!e) return;
    const def = this.content.equipment[e.defId]!;
    if (!peutPivoter(def)) return;
    const [w0, h0] = rotatedSize(def, e.rot);
    const rot = rotationSuivante(def, e.rot);
    const [w1, h1] = rotatedSize(def, rot);
    const ev: SimEvent[] = [];
    // Essaie plusieurs ancrages autour du centre actuel.
    const bx = Math.round(e.x + (w0 - w1) / 2);
    const by = Math.round(e.y + (h0 - h1) / 2);
    let last: G.Result = { ok: false };
    for (const [dx, dy] of [[0, 0], [-1, 0], [0, -1], [1, 0], [0, 1], [-1, -1], [1, 1], [-2, 0], [0, -2], [2, 0], [0, 2]] as const) {
      last = G.move(this.state, this.content, uid, bx + dx, by + dy, rot, ev);
      if (last.ok) break;
    }
    if (!last.ok) {
      this.toast(`Impossible de pivoter ici : ${last.reason ?? ''}`, 'erreur');
      return;
    }
    this.emit(ev);
    this.saveNow();
    this.notify();
  }

  sell(uid: number): void {
    const ev: SimEvent[] = [];
    const e = this.state.equipment.find((q) => q.uid === uid);
    if (!e) return;
    const value = G.resaleValue(e);
    const r = G.sell(this.state, this.content, uid, ev);
    if (!r.ok) {
      this.toast(r.reason ?? 'Impossible', 'erreur');
      return;
    }
    this.emit(ev);
    this.toast(`Revendu pour ${formatMoney(value)}`, 'info');
    const b = this.build.get();
    if (b.mode === 'place' && b.movingUid === uid) this.build.set({ mode: 'select', selectedUid: null });
    this.select(null);
    this.saveNow();
    this.notify();
  }

  // ---------- Caves voisines ----------

  buyZone(zoneId: string): void {
    if (this.parrainMontre(null)) {
      this.toast('Le Parrain te le montre seulement : tu pourras l’acheter plus tard.', 'info');
      return;
    }
    const ev: SimEvent[] = [];
    const r = G.buyZone(this.state, this.content, zoneId, ev);
    if (!r.ok) this.toast(r.reason ?? 'Impossible', 'erreur');
    else {
      this.emit(ev);
      const z = G.venueOf(this.state, this.content).zones.find((q) => q.id === zoneId);
      this.toast(`${z?.nom ?? 'Cave'} est à toi ! Les murs sont tombés.`, 'succes');
      this.saveNow();
    }
    this.notify();
  }

  // ---------- Cartes bonus ----------

  /** Son du paquet qu'on ouvre (l'animation est dans l'interface). */
  packOpened(): void {
    sfx.pack();
  }

  chooseCard(id: string): void {
    const ev: SimEvent[] = [];
    const r = chooseCard(this.state, this.content, id, ev);
    if (!r.ok) this.toast(r.reason ?? 'Impossible', 'erreur');
    else {
      this.emit(ev);
      sfx.card();
      this.saveNow();
    }
    this.notify();
  }

  // ---------- Magasin à gemmes, pubs, quêtes ----------

  /** Montre une pub (sans récompense ici) : true = regardée jusqu'au bout. */
  private async montrerPub(emplacement: EmplacementPub): Promise<boolean> {
    if (this.pubEnCours) return false;
    if (!this.fournisseurPub.disponible()) {
      this.toast('Pas de pub disponible pour le moment. Réessaie plus tard !', 'info');
      return false;
    }
    this.pubEnCours = true;
    try {
      return await this.fournisseurPub.montrer(emplacement);
    } catch {
      return false;
    } finally {
      this.pubEnCours = false;
    }
  }

  /** Secondes réelles (pour le délai entre deux pubs). */
  private maintenant(): number {
    return Date.now() / 1000;
  }

  /** Secondes à attendre avant la prochaine pub à gemmes. */
  attentePub(): number {
    return attentePub(this.state, this.content, this.maintenant());
  }

  /** Bouton « Regarder une pub » du magasin. */
  async regarderPubGemmes(): Promise<void> {
    const attente = this.attentePub();
    if (attente > 0) {
      this.toast(`Encore ${dureeCourte(attente)} avant la prochaine pub.`, 'info');
      return;
    }
    if (!(await this.montrerPub('gemmes'))) return;
    const r = recompensePub(this.state, this.content, this.maintenant());
    if (r.ok) {
      this.toast(`Merci ! ${r.message ?? ''}`, 'succes');
      sfx.buy();
      this.saveNow();
    } else this.toast(r.reason, 'erreur');
    this.notify();
  }

  acheterArticle(id: string): void {
    const ev: SimEvent[] = [];
    const r = acheterArticle(this.state, this.content, id, ev);
    if (!r.ok) this.toast(r.reason, 'erreur');
    else {
      this.toast(r.message ?? 'Acheté !', 'succes');
      sfx.buy();
      this.emit(ev);
      this.saveNow();
    }
    this.notify();
  }

  prendreQuete(id: string): void {
    const r = prendreQuete(this.state, this.content, id);
    if (!r.ok) this.toast(r.reason, 'erreur');
    else {
      this.toast(`+${r.gemmes} 💎`, 'succes');
      sfx.buy();
      this.saveNow();
    }
    this.notify();
  }

  /** Change les cartes du paquet ouvert, avec des gemmes ou une pub. */
  async changerCartes(moyen: MoyenReroll): Promise<boolean> {
    if (moyen === 'pub') {
      if (pubsRestantes(this.state, this.content, 'cartes') <= 0) {
        this.toast('Plus de pub pour ce paquet : utilise des gemmes.', 'info');
        return false;
      }
      if (!(await this.montrerPub('reroll-cartes'))) return false;
    }
    const r = rerollCartes(this.state, this.content, moyen);
    if (!r.ok) this.toast(r.reason, 'erreur');
    else this.saveNow();
    this.notify();
    return r.ok;
  }

  /** Change les 3 traits de patron proposés, avec des gemmes ou une pub. */
  async changerTraits(moyen: MoyenReroll): Promise<boolean> {
    if (moyen === 'pub') {
      if (pubsRestantes(this.state, this.content, 'traits') <= 0) {
        this.toast('Plus de pub pour ces traits : utilise des gemmes.', 'info');
        return false;
      }
      if (!(await this.montrerPub('reroll-traits'))) return false;
    }
    const r = rerollTraits(this.state, this.content, moyen);
    if (!r.ok) this.toast(r.reason, 'erreur');
    else this.saveNow();
    this.notify();
    return r.ok;
  }

  // ---------- Déménagement et Réputation ----------

  openMove(): void {
    if (this.panel.get() === 'demenager') {
      this.panel.set('none');
      return;
    }
    // les 3 traits proposés sont tirés une seule fois (rouvrir le menu ne change rien)
    if (nextVenue(this.state, this.content)) traitOffer(this.state, this.content);
    this.panel.set('demenager');
  }

  demenager(traitId: string | null): boolean {
    const from = G.venueOf(this.state, this.content).nom;
    const tenueAvant = G.tenueOf(this.state, this.content)?.id;
    const r = demenager(this.state, this.content, traitId);
    if (!r.ok) {
      this.toast(r.reason, 'erreur');
      this.notify();
      return false;
    }
    this.state = r.state;
    this.build.set({ mode: 'off' });
    this.panel.set('none');
    this.saveNow();
    this.emit([{ type: 'layout' }]);
    const annonces = [`Adieu ${from} ! Bienvenue : ${G.venueOf(this.state, this.content).nom}.`];
    const tenue = G.tenueOf(this.state, this.content);
    if (tenue && tenue.id !== tenueAvant) annonces.push(`Nouvelle tenue pour le patron : ${tenue.nom} !`);
    const cine = this.state.meta.histoire.cine;
    if (cine && this.content.histoire?.cines[cine]) {
      // le Parrain emmène le joueur dans son nouveau lieu : les messages viennent après la cinématique
      this.annoncesApresCine = annonces;
      this.lancerCine(cine);
    } else for (const a of annonces) this.toast(a, 'succes');
    this.notify();
    return true;
  }

  buyNode(id: string): void {
    const r = buyNode(this.state, this.content, id);
    if (!r.ok) this.toast(r.reason, 'erreur');
    else {
      this.toast(`« ${this.content.arbre[id]?.nom ?? id} » : c'est acquis pour toujours !`, 'succes');
      this.saveNow();
    }
    this.notify();
  }

  // ---------- Faveurs du parrain ----------

  answerDemande(index: number): void {
    const ev: SimEvent[] = [];
    const r = answerDemande(this.state, this.content, index, ev);
    if (!r.ok) this.toast(r.reason ?? 'Impossible', 'erreur');
    this.emit(ev);
    this.saveNow();
    this.notify();
  }

  // ---------- Spectacles et mariage ----------

  lancerSpectacle(id: string): void {
    const ev: SimEvent[] = [];
    const r = lancerSpectacle(this.state, this.content, id, ev);
    if (!r.ok) {
      this.toast(r.reason ?? 'Impossible', 'erreur');
      sfx.error();
    } else this.panel.set('none');
    this.emit(ev);
    this.saveNow();
    this.notify();
  }

  lancerMariage(): void {
    const ev: SimEvent[] = [];
    const r = lancerMariage(this.state, this.content, ev);
    if (!r.ok) {
      this.toast(r.reason ?? 'Impossible', 'erreur');
      sfx.error();
    } else this.panel.set('none');
    this.emit(ev);
    this.saveNow();
    this.notify();
  }

  // ---------- Employés ----------

  hire(id: string): void {
    const r = G.hire(this.state, this.content, id);
    if (!r.ok) this.toast(r.reason ?? 'Impossible', 'erreur');
    else {
      this.toast(`${this.content.staff[id]?.nom ?? 'Employé'} embauché !`, 'succes');
      this.saveNow();
    }
    this.notify();
  }

  /** Donne une table à un dealer (tableUid = null : il choisit tout seul). */
  assignDealer(memberUid: number, tableUid: number | null): void {
    const r = G.assignDealer(this.state, this.content, memberUid, tableUid);
    if (!r.ok) this.toast(r.reason ?? 'Impossible', 'erreur');
    else this.saveNow();
    this.notify();
  }

  /** Fait monter d'un niveau tous les exemplaires d'un jeu (Boutique). */
  upgradeType(defId: string): void {
    const r = G.upgradeType(this.state, this.content, defId);
    if (!r.ok) this.toast(r.reason ?? 'Impossible', 'erreur');
    else {
      const d = this.content.equipment[defId];
      this.toast(`${d?.nomCourt ?? d?.nom ?? 'Jeu'} : niveau ${G.typeLevel(this.state, defId)} !`, 'succes');
      this.saveNow();
    }
    this.notify();
  }

  /** Améliore UN dealer (chacun a son niveau). */
  upgradeStaff(uid: number): void {
    const r = G.upgradeStaff(this.state, this.content, uid);
    if (!r.ok) this.toast(r.reason ?? 'Impossible', 'erreur');
    else this.saveNow();
    this.notify();
  }

  // ---------- Tutoriel de la cave ----------

  /** Appui sur « Continuer » dans la boîte du Parrain. */
  tutoGeste(quoi: SuiteTuto): void {
    if (!this.state.tuto) return;
    const ev: SimEvent[] = [];
    if (tutoGeste(this.state, this.content, quoi, ev)) {
      this.emit(ev);
      this.saveNow();
    }
    this.notify();
  }

  /** Le menu Clients s'ouvre ou se ferme (étape « client rare »). */
  tutoSignal(quoi: 'clients-ouvert' | 'clients-ferme'): void {
    if (!this.state.tuto) return;
    const ev: SimEvent[] = [];
    tutoSignal(this.state, this.content, quoi, ev);
    this.emit(ev);
    this.saveNow();
    this.notify();
  }

  /** « Passer le tutoriel » (après confirmation) : table de poker et table à boissons posées. */
  passerTutoriel(): void {
    const ev: SimEvent[] = [];
    passerTutoriel(this.state, this.content, ev);
    this.build.set({ mode: 'off' });
    this.emit(ev);
    this.toast('Tutoriel passé : ta table de poker et ta table à boissons sont posées. Bonne chance, patron !', 'succes');
    this.saveNow();
    this.notify();
  }

  // ---------- Accueil, cinématiques et arrivées du Parrain ----------

  /** Messages du déménagement, montrés quand la cinématique est finie. */
  private annoncesApresCine: string[] = [];
  /** Essais automatiques (?accueil=non en développement) : aucune cinématique ni message d'arrivée ne vient interrompre le jeu. */
  private histoireCoupee = false;

  /** La page d'accueil s'affiche (au lancement) : le jeu est gelé derrière. */
  ouvrirAccueil(): void {
    this.panel.set('none');
    this.ecran.set('accueil');
  }

  /** « Continuer » : on reprend la partie là où elle en était. */
  continuer(): void {
    this.ecran.set('jeu');
    this.notify();
  }

  /** Il y a de quoi garder en copie : une partie vraiment jouée (pas une cave neuve). */
  private partieAGarder(): boolean {
    return this.state.time > 20 || this.state.meta.demenagements > 0;
  }

  /** Copie l'ancienne partie avant d'en commencer une autre (on garde les 3 dernières copies). */
  private garderCopie(): void {
    if (!this.partieAGarder()) return;
    const text = this.safeGet(this.saveKey);
    if (!text) return;
    const prefixe = `${this.saveKey}-avant-nouvelle-partie-`;
    this.safeSet(`${prefixe}${Date.now()}`, text);
    try {
      const cles: string[] = [];
      for (let i = 0; i < (this.storage?.length ?? 0); i++) {
        const k = this.storage?.key(i);
        if (k?.startsWith(prefixe)) cles.push(k);
      }
      cles.sort();
      while (cles.length > COPIES_GARDEES) this.storage?.removeItem(cles.shift()!);
    } catch {
      // stockage interdit : tant pis pour le ménage
    }
  }

  /** « Nouvelle partie » : l'ancienne partie est copiée, puis la cave vide, la cinématique d'introduction et le tutoriel. */
  nouvellePartieHistoire(): void {
    if (this.ecran.get() === 'jeu' && this.partieAGarder()) this.saveNow();
    this.garderCopie();
    this.panel.set('none');
    this.state = this.nouvellePartie();
    declencherIntro(this.state, this.content);
    this.appliquerHistoireCoupee();
    this.build.set({ mode: 'off' });
    this.popup.set(null);
    this.paquetsVus = 0;
    this.aSauvegarde = true;
    this.saveNow();
    this.emit([{ type: 'layout' }]);
    const intro = this.state.meta.histoire.cine;
    if (intro && this.content.histoire?.cines[intro]) this.lancerCine(intro);
    else this.ecran.set('jeu');
    this.notify();
  }

  /** Joue une cinématique (le jeu est gelé pendant ce temps). `rejeu` : depuis le menu de test, la partie n'en garde rien. */
  lancerCine(id: string, rejeu = false): void {
    if (!this.content.histoire?.cines[id]) return;
    this.cineEnCours = { id, rejeu };
    this.panel.set('none');
    this.build.set({ mode: 'off' });
    this.popup.set(null);
    this.cinePause.set(false);
    this.cineVitesse.set(1);
    this.ecran.set('cine');
    this.notify();
  }

  /** La cinématique est finie (jusqu'au bout ou passée) : elle compte comme vue, le message d'arrivée du Parrain commence. */
  finCine(): void {
    const q = this.cineEnCours;
    this.cineEnCours = null;
    this.cinePause.set(false);
    if (q && !q.rejeu) {
      terminerCine(this.state, this.content, q.id);
      this.saveNow();
    }
    this.ecran.set('jeu');
    for (const a of this.annoncesApresCine) this.toast(a, 'succes');
    this.annoncesApresCine = [];
    this.notify();
  }

  /** Le message d'arrivée du Parrain est fini (lu, ou le joueur a fait ce qu'il montrait). */
  finArrivee(): void {
    if (!this.state.meta.histoire.arrivee) return;
    terminerArriveeSim(this.state);
    this.saveNow();
    this.notify();
  }

  /** Développement seulement : plus de cinématique ni de message d'arrivée (essais automatiques dans le navigateur). */
  couperHistoire(): void {
    this.histoireCoupee = true;
    this.appliquerHistoireCoupee();
  }

  private appliquerHistoireCoupee(): void {
    if (!this.histoireCoupee) return;
    const h = this.state.meta.histoire;
    marquerVuesJusqua(h, this.content, 99);
    h.cine = null;
    h.arrivee = null;
  }

  /** Nouvelle partie : la cave vide, et le tutoriel du Parrain. */
  private nouvellePartie(): GameState {
    const s = G.createGame(this.content, (Date.now() ^ (Math.random() * 1e9)) | 0);
    startTutorial(s, this.content);
    return s;
  }

  // ---------- Sauvegarde ----------

  private loadOrCreate(): GameState {
    const text = this.safeGet(this.saveKey);
    if (text) {
      const r = deserialize(text, this.content);
      if (r.ok) {
        this.aSauvegarde = true;
        // conversion d'une ancienne version : la partie d'avant est gardée de côté (une seule fois)
        const copie = `${this.saveKey}-v${r.ancienneVersion}`;
        if (r.ancienneVersion && this.safeGet(copie) === null) this.safeSet(copie, text);
        if (r.notice) this.nouveautes.set(r.notice);
        // horloge incohérente (sauvegarde « dans le futur ») : absence ignorée, gain 0
        if (r.savedAt > 0) queueMicrotask(() => this.welcomeBack((Date.now() - r.savedAt) / 1000, false));
        return r.state;
      }
      // On ne détruit jamais une sauvegarde : on la met de côté.
      if (r.tropAncienne) {
        // partie d'avant les grandes retouches : copie gardée (sans écraser une copie déjà faite), puis message
        const key = this.saveKey === SAVE_KEY ? OLD_SAVE_KEY : `${this.saveKey}-avant-retouches`;
        if (this.safeGet(key) === null) this.safeSet(key, text);
        else this.safeSet(`${key}-${Date.now()}`, text);
        this.redemarrage.set(true);
      } else {
        this.safeSet(this.saveKey === SAVE_KEY ? BAD_SAVE_KEY : `${this.saveKey}-illisible`, text);
        queueMicrotask(() => this.toast(`Sauvegarde illisible (${r.error}). Nouvelle partie lancée, l'ancienne est mise de côté.`, 'erreur'));
      }
    }
    return this.nouvellePartie();
  }

  saveNow(): void {
    this.safeSet(this.saveKey, serialize(this.state, Date.now()));
  }

  startAutosave(): void {
    // sur la page d'accueil, la partie n'a pas bougé : on ne la ré-enregistre pas (le temps d'absence resterait compté)
    setInterval(() => this.ecran.get() !== 'accueil' && this.saveNow(), 10_000);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        this.hiddenAt = { real: Date.now(), sim: this.state.time };
        if (this.ecran.get() !== 'accueil') this.saveNow();
      } else if (this.hiddenAt) {
        // si la simulation a tourné pendant ce temps, on ne compte pas ce temps-là deux fois
        const ran = (this.state.time - this.hiddenAt.sim) / Math.max(1, this.speed);
        const away = (Date.now() - this.hiddenAt.real) / 1000 - ran;
        this.hiddenAt = null;
        if (away > 2) this.welcomeBack(away, true);
      }
    });
    window.addEventListener('pagehide', () => this.ecran.get() !== 'accueil' && this.saveNow());
  }

  exportCode(): string {
    return exportCode(this.state, Date.now());
  }

  importCode(code: string): boolean {
    const r = importCode(code, this.content);
    if (!r.ok) {
      this.toast(r.error, 'erreur');
      return false;
    }
    this.state = r.state;
    this.appliquerHistoireCoupee();
    this.build.set({ mode: 'off' });
    this.popup.set(null);
    this.paquetsVus = this.paquets();
    this.saveNow();
    this.emit([{ type: 'layout' }]);
    this.toast('Partie importée !', 'succes');
    if (r.notice) this.nouveautes.set(r.notice);
    this.notify();
    return true;
  }

  /** Remplace la partie (menu de test) : l'affichage se met à jour. */
  replaceState(state: GameState, events: SimEvent[] = []): void {
    this.state = state;
    this.build.set({ mode: 'off' });
    this.popup.set(null);
    this.paquetsVus = this.paquets();
    this.saveNow();
    this.emit([{ type: 'layout' }, ...events]);
    this.notify();
  }

  /** Fait passer des événements de la simulation à l'affichage (menu de test). */
  pushEvents(events: SimEvent[]): void {
    this.emit(events);
    this.notify();
  }

  /** Nouvelle partie (Options, menu de test) : la cave vide, avec le tutoriel du Parrain. */
  resetGame(): void {
    this.state = this.nouvellePartie();
    this.appliquerHistoireCoupee();
    this.build.set({ mode: 'off' });
    this.popup.set(null);
    this.paquetsVus = 0;
    this.saveNow();
    this.emit([{ type: 'layout' }]);
    this.notify();
  }

  private loadSettings(): Settings {
    const def: Settings = { son: true, musique: true, vibrations: true };
    try {
      return { ...def, ...JSON.parse(this.safeGet(SETTINGS_KEY) ?? '{}') };
    } catch {
      return def;
    }
  }

  setSettings(s: Partial<Settings>): void {
    this.settings.set({ ...this.settings.get(), ...s });
    this.safeSet(SETTINGS_KEY, JSON.stringify(this.settings.get()));
  }

  private safeGet(k: string): string | null {
    try {
      return this.storage?.getItem(k) ?? null;
    } catch {
      return null;
    }
  }

  private safeSet(k: string, v: string): void {
    try {
      this.storage?.setItem(k, v);
    } catch {
      // stockage plein ou interdit (navigation privée) : on continue sans planter
    }
  }
}
