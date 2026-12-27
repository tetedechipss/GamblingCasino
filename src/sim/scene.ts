// Spectacles sur scène (lieux 3 à 5) et mariage express (Las Vegas).
// Le joueur lance un spectacle depuis la scène ou le menu : il paie le cachet, l'artiste joue, des clients regardent,
// et tout le casino a un bonus jusqu'à la fin. Puis la troupe se repose. Un seul spectacle ou mariage à la fois.
// Ce fichier décide de tout (durées, bonus, public, répliques) ; src/game/ ne fait que le dessiner.
import { addEffet, applyActions, revenuRef } from './mecaniques.ts';
import { equipmentCenter, goToScene, layoutOf, leaveScene, pathTo, reachMap, STANDING } from './game.ts';
import { cellCenter, publicCells, rotateCell } from './grid.ts';
import { modsOf, type Mods } from './mods.ts';
import { pick, random } from './rng.ts';
import type { Cell, Client, Content, Effet, GameState, PlacedEquipment, SceneEnCours, SimEvent, SpectacleDef, TourDef } from './types.ts';

type Result = { ok: boolean; reason?: string };

/** L'artiste entre en scène pendant tant de secondes au début, et salue pendant tant de secondes à la fin. */
export const ENTREE = 2.5;
export const SORTIE = 2.5;
/** Durée d'un tour de magie : annonce, préparation, le moment magique (à MOMENT secondes), puis la réaction. */
export const TOUR = 11;
export const MOMENT = 5.5;

// ---------- Ce qu'on possède ----------

/** La scène posée dans la salle (une seule par lieu). */
export function sceneOf(s: GameState, c: Content): PlacedEquipment | undefined {
  return s.equipment.find((e) => c.equipment[e.defId]?.scene);
}

/** La zone de mariage posée dans la salle. */
export function zoneMariageOf(s: GameState, c: Content): PlacedEquipment | undefined {
  return s.equipment.find((e) => c.equipment[e.defId]?.mariage);
}

/** Spectacles qu'on peut donner sur la scène posée (aucun sans scène). */
export function spectaclesDispo(s: GameState, c: Content): SpectacleDef[] {
  const e = sceneOf(s, c);
  const ids = (e && c.equipment[e.defId]?.scene?.spectacles) ?? [];
  return ids.map((id) => c.scene.spectacles[id]).filter((sp): sp is SpectacleDef => !!sp);
}

/** Le lieu propose-t-il une scène ou une zone de mariage (dans la boutique) ? */
export function lieuAScene(s: GameState, c: Content): boolean {
  return Object.values(c.equipment).some((d) => (d.scene || d.mariage) && d.lieux.includes(s.venueId));
}

/** Bonus en émojis, les mêmes que partout dans le jeu : « 👥 +60 % ⭐ +0,5 ». */
export function texteEffets(c: Content, effets: readonly Effet[]): string {
  const st = c.statistiques;
  const pct = (mult: number) => `${mult >= 1 ? '+' : '−'}${Math.round(Math.abs(mult - 1) * 100)} %`;
  const out: string[] = [];
  for (const e of effets)
    if (e.code === 'arrivees') out.push(`${st.clients.emoji} ${pct(e.mult)}`);
    else if (e.code === 'qualite') out.push(`${st.qualite.emoji} +${String(e.plus).replace('.', ',')}`);
    else if (e.code === 'patience') out.push(`${st.patience.emoji} ${pct(e.mult)}`);
    else if (e.code === 'generosite') out.push(`${st.revenu.emoji} ${pct(e.mult)}`);
  return out.join(' ');
}

// ---------- Spectacles ----------

/** Cachet de l'artiste : le revenu de tant de secondes (jamais ridicule en début de lieu). */
export function prixSpectacle(s: GameState, c: Content, sp: SpectacleDef): number {
  return Math.round(revenuRef(s, c) * sp.prixSecondes * modsOf(s, c).spectaclePrix);
}

/** Durée d'un spectacle, cartes comprises (secondes). */
export function dureeSpectacle(s: GameState, c: Content, sp: SpectacleDef): number {
  return sp.duree * modsOf(s, c).spectacleDuree;
}

/** Repos de la troupe après un spectacle, cartes comprises (secondes). */
export function reposSpectacle(s: GameState, c: Content, sp: SpectacleDef): number {
  return sp.repos * modsOf(s, c).spectacleRepos;
}

/** Cette fois-ci, le numéro rate-t-il ? Toujours pour le débutant ; sinon une fois sur deux, en commençant par un raté (sans hasard). */
export function rateCetteFois(s: GameState, sp: SpectacleDef): boolean {
  if (sp.rateTout) return true;
  return !!sp.rate && (s.sceneCompte[sp.id] ?? 0) % 2 === 0;
}

/** Le patron est-il pris par autre chose (il traîne un tricheur, court de joie, hurle, est évanoui) ? */
function patronOccupe(s: GameState): boolean {
  return s.patronEscorte != null || !!s.patronCourse || !!s.patronJackpot || !!s.patronKO;
}

/** Force des bonus d'un spectacle : l'écart à 1 (ou à 0 pour les étoiles) est multiplié par `force` (cartes). */
export function renforcer(effets: readonly Effet[], force: number): Effet[] {
  if (force === 1) return [...effets];
  return effets.map((e) => {
    if (e.code === 'qualite') return { ...e, plus: e.plus * force };
    if (e.code === 'arrivees' || e.code === 'patience' || e.code === 'generosite') return { ...e, mult: 1 + (e.mult - 1) * force };
    return e;
  });
}

/**
 * Bonus de ce spectacle (réussi ou raté), avec les cartes : « Projecteurs d'or » le renforce,
 * « Public bon enfant » donne le bonus complet même quand le tour rate.
 */
export function bonusSpectacle(sp: SpectacleDef, rate: boolean, m?: Mods): { effets: Effet[]; actions?: SpectacleDef['actions'] } {
  const raye = rate && sp.rate && !m?.spectacleReussi;
  const b = raye ? sp.rate! : sp;
  return { effets: renforcer(b.effets, m?.spectacleBonus ?? 1), actions: b.actions };
}

/** Peut-on lancer un spectacle maintenant ? null = oui, sinon la raison. */
export function spectacleBloque(s: GameState, c: Content): string | null {
  if (!sceneOf(s, c)) return 'Achète d’abord une scène (Boutique, Décoration)';
  if (s.scene?.type === 'spectacle') return 'Un spectacle est déjà en cours';
  if (s.scene?.type === 'mariage') return 'Attends la fin du mariage';
  if (s.repos.spectacle > 0) return `La troupe se repose encore ${Math.ceil(s.repos.spectacle)} s`;
  if (patronOccupe(s)) return 'Le patron est occupé, réessaie dans quelques secondes';
  return null;
}

/** Le patron attend au plus tant de secondes d'être devant la scène ; après, le spectacle commence quand même. */
export const ARRIVEE_SPECTACLE = 15;

export function lancerSpectacle(s: GameState, c: Content, id: string, ev: SimEvent[] = []): Result {
  const sp = spectaclesDispo(s, c).find((q) => q.id === id);
  if (!sp) return { ok: false, reason: 'Ce spectacle ne se joue pas sur cette scène' };
  const bloque = spectacleBloque(s, c);
  if (bloque) return { ok: false, reason: bloque };
  const prix = prixSpectacle(s, c, sp);
  if (s.money < prix) return { ok: false, reason: 'Pas assez d’argent pour le cachet' };
  const e = sceneOf(s, c)!;
  s.money -= prix;
  const rate = rateCetteFois(s, sp);
  const numero = s.sceneCompte[sp.id] ?? 0;
  s.sceneCompte = { ...s.sceneCompte, [sp.id]: numero + 1 };
  s.scene = { type: 'spectacle', id: sp.id, uid: e.uid, t: 0, duree: dureeSpectacle(s, c, sp), rate, numero, etape: 'arrivee', depuis: 0 };
  s.stats.spectacles++;
  // le patron court se mettre au premier rang (le joueur ne le dirige plus jusqu'au début du spectacle)
  const devant = placesPublic(s, c, e)[0];
  const chemin = devant ? pathTo(s, c, s.player, [devant]) : null;
  if (devant && !chemin) s.player = cellCenter(devant);
  if (devant) {
    s.patronSpectacle = { path: chemin ?? [], facing: 1 };
    delete s.patronCourse;
  }
  inviterPublic(s, c, e, sp.spectateurs, devant ? [devant] : []);
  ev.push({ type: 'scene', quoi: 'debut', texte: `${sp.icone} ${sp.nom} : le patron court voir ça !`, uid: e.uid });
  return { ok: true };
}

/** Le patron est devant la scène : le spectacle commence, avec son bonus (qui dure exactement le spectacle). */
function commencerSpectacle(s: GameState, c: Content, sc: SceneEnCours, sp: SpectacleDef, e: PlacedEquipment, ev: SimEvent[]): void {
  delete sc.etape;
  delete sc.depuis;
  const k = s.patronSpectacle;
  delete s.patronSpectacle;
  // arrivé (ou rattrapé par le temps) : il regarde la scène
  if (k?.path.length) {
    const fin = k.path[k.path.length - 1]!;
    s.player = cellCenter(fin);
  }
  const b = bonusSpectacle(sp, sc.rate, modsOf(s, c));
  addEffet(s, { base: 'scene', nom: sp.nom, icone: sp.icone, effets: b.effets, duree: sc.duree, bon: true });
  applyActions(s, c, b.actions, ev, sp.nom);
  ev.push({ type: 'scene', quoi: 'debut', texte: `${sp.icone} ${sp.nom} : que le spectacle commence !`, uid: e.uid });
}

/** Tour de magie en cours (magiciens), avec le temps écoulé depuis son début. */
export function tourEnCours(sc: SceneEnCours, sp: SpectacleDef): { index: number; tour: TourDef; local: number; debut: number } | null {
  const tours = sp.tours ?? [];
  const t = sc.t - ENTREE;
  if (!tours.length || t < 0) return null;
  const index = Math.floor(t / TOUR);
  const debut = ENTREE + index * TOUR;
  // pas de tour commencé s'il n'a pas le temps de finir avant le salut
  if (debut + TOUR > sc.duree - SORTIE + 1e-9) return null;
  return { index, tour: tours[(index + sc.numero) % tours.length]!, local: t - index * TOUR, debut };
}

function updateSpectacle(s: GameState, c: Content, sc: SceneEnCours, dt: number, ev: SimEvent[]): void {
  const sp = c.scene.spectacles[sc.id];
  const e = s.equipment.find((q) => q.uid === sc.uid);
  if (!sp || !e) {
    finSpectacle(s, c, ev);
    return;
  }
  if (sc.etape === 'arrivee') {
    // le temps du spectacle ne compte pas tant que le patron n'est pas devant la scène
    sc.depuis = (sc.depuis ?? 0) + dt;
    if (!s.patronSpectacle?.path.length || sc.depuis >= ARRIVEE_SPECTACLE) commencerSpectacle(s, c, sc, sp, e, ev);
    return;
  }
  const avant = sc.t;
  sc.t += dt;
  const passe = (a: number) => avant < a && sc.t >= a;
  const tour = tourEnCours(sc, sp);
  if (tour) {
    // le magicien annonce son tour, puis réussit (ou rate) ; le public réagit
    if (passe(tour.debut)) dire(ev, tour.tour.annonce, 'artiste');
    if (passe(tour.debut + MOMENT)) dire(ev, sc.rate ? tour.tour.rate || tour.tour.reussi : tour.tour.reussi, 'artiste');
    if (passe(tour.debut + MOMENT + 1)) reaction(s, c, sc.rate ? c.scene.rires : c.scene.bravo, 2, ev);
  } else if (!sp.tours?.length && sc.t > ENTREE && sc.t < sc.duree - SORTIE) {
    // chanteurs et danseuses : une phrase de temps en temps, et le public applaudit
    if (Math.floor(avant / 7) !== Math.floor(sc.t / 7)) {
      const line = pick(s, sp.textes);
      if (line) dire(ev, line, 'artiste');
    }
    if (Math.floor((avant + 3.5) / 7) !== Math.floor((sc.t + 3.5) / 7)) reaction(s, c, c.scene.bravo, 1, ev);
  }
  if (passe(sc.duree - SORTIE)) reaction(s, c, c.scene.bravo, 3, ev);
  // d'autres clients viennent voir, tant qu'il reste de la place devant la scène
  if (Math.floor(avant / 2) !== Math.floor(sc.t / 2) && sc.t < sc.duree - SORTIE - 4) inviterPublic(s, c, e, sp.spectateurs);
  if (sc.t >= sc.duree) finSpectacle(s, c, ev);
}

/** Fin du spectacle : le public retourne jouer, le bonus s'arrête, la troupe se repose. */
function finSpectacle(s: GameState, c: Content, ev: SimEvent[]): void {
  const sc = s.scene;
  if (!sc) return;
  const sp = c.scene.spectacles[sc.id];
  libererPublic(s, c);
  delete s.patronSpectacle;
  s.effets = s.effets.filter((q) => !q.id.startsWith('scene#'));
  const repos = sp ? reposSpectacle(s, c, sp) : 0;
  s.repos.spectacle = repos;
  s.scene = null;
  ev.push({
    type: 'scene',
    quoi: 'fin',
    texte: sp ? `${sp.icone} Fin du spectacle ! La troupe se repose ${Math.ceil(repos)} s.` : 'Fin du spectacle !',
    uid: sc.uid,
  });
}

// ---------- Le public ----------

function dire(ev: SimEvent[], text: string, qui: 'artiste' | 'patron'): void {
  if (text) ev.push({ type: 'scene-dit', text, qui });
}

/** Quelques spectateurs crient leur réaction. */
function reaction(s: GameState, c: Content, lignes: string[], n: number, ev: SimEvent[]): void {
  const publicActuel = s.clients.filter((q) => q.phase === 'scene' && q.scene?.role === 'public' && q.scene.etape === 'attend');
  for (let i = 0; i < n && publicActuel.length; i++) {
    const q = publicActuel.splice(Math.floor(random(s) * publicActuel.length), 1)[0]!;
    const line = pick(s, lignes);
    if (line) ev.push({ type: 'say', clientId: q.id, text: line, mood: 'normal' });
  }
  void c;
}

/**
 * Cases où se tient le public, devant la scène : une case sur deux (on ne se marche pas dessus),
 * d'abord au milieu ; s'il en manque, juste autour.
 */
export function placesPublic(s: GameState, c: Content, e: PlacedEquipment): Cell[] {
  const def = c.equipment[e.defId];
  if (!def) return [];
  const l = layoutOf(s, c);
  const reach = reachMap(s, c);
  const ok = (x: number, y: number) => x >= 0 && y >= 0 && x < l.w && y < l.h && reach[y * l.w + x] === 1;
  const front = publicCells(def, e.x, e.y, e.rot);
  const mid = equipmentCenter(c, e);
  const fx = front.reduce((a, q) => a + q[0], 0) / Math.max(1, front.length);
  const fy = front.reduce((a, q) => a + q[1], 0) / Math.max(1, front.length);
  const dist = (q: Cell) => Math.hypot(q[0] + 0.5 - fx, q[1] + 0.5 - fy) + Math.hypot(q[0] + 0.5 - mid.x * 2, q[1] + 0.5 - mid.y * 2) * 0.01;
  const mine = new Set(front.map((q) => `${q[0]},${q[1]}`));
  const out = front.filter(([x, y]) => ok(x, y) && (x + y) % 2 === 0).sort((a, b) => dist(a) - dist(b));
  // autour du public : jusqu'à 2 petites cases plus loin
  const autour: Cell[] = [];
  const vus = new Set<string>();
  for (const [ax, ay] of front)
    for (let dy = -2; dy <= 2; dy++)
      for (let dx = -2; dx <= 2; dx++) {
        const x = ax + dx;
        const y = ay + dy;
        const k = `${x},${y}`;
        if (mine.has(k) || vus.has(k) || !ok(x, y) || (x + y) % 2 !== 0) continue;
        vus.add(k);
        autour.push([x, y]);
      }
  return [...out, ...autour.sort((a, b) => dist(a) - dist(b))];
}

/** Clients qui regardent (ou vont regarder) la scène. */
function spectateurs(s: GameState): Client[] {
  return s.clients.filter((q) => q.phase === 'scene' && q.scene?.role === 'public');
}

/**
 * Clients qui peuvent venir regarder, dans l'ordre : d'abord ceux qui se baladent (ils n'ont rien de mieux à faire),
 * puis quelques joueurs, les plus proches (au plus la moitié du public, pour que les tables continuent de tourner).
 */
function candidatsPublic(s: GameState, mid: { x: number; y: number }, max: number): Client[] {
  const deja = spectateurs(s);
  const loin = (q: Client) => Math.hypot(q.x - mid.x, q.y - mid.y);
  const flaneurs = s.clients.filter((q) => q.phase === 'flane' && !q.triche).sort((a, b) => loin(a) - loin(b));
  const joueursMax = Math.ceil(max / 2) - deja.filter((q) => q.seat).length;
  const joueurs = s.clients
    .filter((q) => q.phase === 'joue' && q.seat && q.seat.index < STANDING && !q.triche && !q.fete && !q.ruine && q.miseDans === undefined)
    .sort((a, b) => loin(a) - loin(b))
    .slice(0, Math.max(0, joueursMax));
  return [...flaneurs, ...joueurs];
}

/** Invite des clients à regarder le spectacle, debout devant la scène, jusqu'à `max`. */
export function inviterPublic(s: GameState, c: Content, e: PlacedEquipment, max: number, exclure: readonly Cell[] = []): void {
  let place = max - spectateurs(s).length;
  if (place <= 0) return;
  const pris = new Set([...s.clients.filter((q) => q.scene).map((q) => q.scene!.vers), ...exclure].map((q) => `${q[0]},${q[1]}`));
  const libres = placesPublic(s, c, e).filter(([x, y]) => !pris.has(`${x},${y}`));
  const mid = equipmentCenter(c, e);
  for (const q of candidatsPublic(s, mid, max)) {
    if (place <= 0 || !libres.length) return;
    const vers = libres[0]!;
    if (!goToScene(s, c, q, 'public', vers, mid)) continue;
    libres.shift();
    place--;
  }
}

/** Invite des clients au mariage, jusqu'à `max` : chacun prend une chaise libre (les premiers rangs d'abord) et s'y assoit. */
export function inviterInvites(s: GameState, c: Content, e: PlacedEquipment, max: number): void {
  let place = max - spectateurs(s).length;
  if (place <= 0) return;
  const pl = placesMariage(c, e);
  const l = layoutOf(s, c);
  const reach = reachMap(s, c);
  const ok = (q: Cell) => q[0] >= 0 && q[1] >= 0 && q[0] < l.w && q[1] < l.h && reach[q[1] * l.w + q[0]] === 1;
  const prises = new Set(s.clients.filter((q) => q.scene?.siege).map((q) => `${q.scene!.siege![0]},${q.scene!.siege![1]}`));
  const libres = pl.chaises.filter((ch) => !prises.has(`${ch.siege[0]},${ch.siege[1]}`) && ch.acces.some(ok));
  const pupitre = pl.pupitre;
  for (const q of candidatsPublic(s, equipmentCenter(c, e), max)) {
    if (place <= 0 || !libres.length) return;
    const ch = libres[0]!;
    if (!goToScene(s, c, q, 'public', ch.acces.find(ok)!, pupitre, ch.siege)) continue;
    libres.shift();
    place--;
  }
}

/** Le public retourne jouer (ou se balader) ; un invité assis se relève d'abord et ressort de son rang. */
function libererPublic(s: GameState, c: Content): void {
  for (const q of s.clients) if (q.phase === 'scene' && q.scene?.role === 'public') quitterScene(s, c, q);
}

function quitterScene(s: GameState, c: Content, q: Client): void {
  const k = q.scene;
  if (k?.siege && (k.etape === 'glisse' || k.etape === 'attend' || k.etape === 'releve')) k.etape = 'releve';
  else leaveScene(s, c, q);
}

// ---------- Boucle ----------

export function updateScene(s: GameState, c: Content, dt: number, ev: SimEvent[]): void {
  if (s.scene?.type !== 'spectacle' && s.repos.spectacle > 0) s.repos.spectacle = Math.max(0, s.repos.spectacle - dt);
  if (s.scene?.type !== 'mariage' && s.repos.mariage > 0) s.repos.mariage = Math.max(0, s.repos.mariage - dt);
  // filet de sécurité : jamais de bonus de spectacle sans spectacle
  if (s.scene?.type !== 'spectacle' && s.effets.some((q) => q.id.startsWith('scene#'))) s.effets = s.effets.filter((q) => !q.id.startsWith('scene#'));
  const sc = s.scene;
  if (!sc) return;
  if (sc.type === 'spectacle') updateSpectacle(s, c, sc, dt, ev);
  else updateMariage(s, c, sc, dt, ev);
}

/** Termine tout de suite ce qui se joue (menu de test, chargement d'une partie) : rien ne reste bloqué. */
export function arreterScene(s: GameState, c: Content): void {
  if (s.scene?.type === 'spectacle') finSpectacle(s, c, []);
  else if (s.scene) finMariage(s, c, []);
  s.effets = s.effets.filter((q) => !q.id.startsWith('scene#'));
  delete s.patronMariage;
  delete s.patronSpectacle;
}

// ---------- Mariage (Las Vegas) ----------

/** Clients qui peuvent se marier : dans la salle, ni tricheurs, ni sur le départ, ni en pleine émotion (jackpot…). */
export function mariables(s: GameState, c: Content): Client[] {
  return s.clients.filter((q) => ((q.phase === 'joue' && q.seat && q.miseDans === undefined) || q.phase === 'flane') && !q.triche && !q.fete && !q.ruine && c.npcs[q.npcId]?.marie !== false);
}

/** Peut-on célébrer un mariage maintenant ? null = oui, sinon la raison. */
export function mariageBloque(s: GameState, c: Content): string | null {
  if (!zoneMariageOf(s, c)) return 'Achète d’abord la zone de mariage (Boutique, Décoration)';
  if (s.scene?.type === 'mariage') return 'Un mariage est déjà en cours';
  if (s.scene?.type === 'spectacle') return 'Attends la fin du spectacle';
  if (s.repos.mariage > 0) return `Prochain mariage dans ${Math.ceil(s.repos.mariage)} s`;
  if (mariables(s, c).length < 2) return 'Il faut au moins 2 clients dans la salle';
  if (patronOccupe(s)) return 'Le patron est occupé, réessaie dans quelques secondes';
  return null;
}

/** Le patron attend les mariés au plus tant de secondes, puis commence quand même (ou annule s'il en manque un). */
export const ARRIVEE_MAX = 25;
/** Déroulé de la cérémonie (secondes depuis son début) : question, oui, question, oui, « mariés ! ». */
export const CEREMONIE = { question1: 0.5, oui1: 3.5, question2: 5, oui2: 8, maries: 9.5 } as const;
/** La fête autour des mariés, après le « oui ». */
export const FETE = 9;

/** Une chaise du mariage : la case où l'on s'assoit, et les cases du même rang d'où l'on y entre (les plus proches d'abord). */
export interface ChaiseMariage {
  siege: Cell;
  acces: Cell[];
}

/**
 * Places du mariage, lues dans la forme de la zone (equipment.json, rotation 0) : le pupitre est la première rangée
 * de cases T ; le patron se tient juste derrière (rangée du dessus), les deux mariés juste devant (rangée du dessous) ;
 * les autres cases T sont les chaises, de part et d'autre de l'allée. Tout en petites cases, rotation comprise.
 */
export function placesMariage(c: Content, e: PlacedEquipment): {
  maries: [Cell, Cell];
  patron: Cell[];
  /** Pile derrière le pupitre (cases du décor). */
  patronPoint: { x: number; y: number };
  /** Milieu du pupitre (cases du décor) : les invités le regardent. */
  pupitre: { x: number; y: number };
  chaises: ChaiseMariage[];
} {
  const def = c.equipment[e.defId]!;
  const at = (x: number, y: number): Cell => {
    const [rx, ry] = rotateCell([x, y], def.largeur, def.hauteur, e.rot);
    return [e.x + rx, e.y + ry];
  };
  const forme = def.forme;
  const rp = Math.max(0, forme.findIndex((row) => row.includes('T')));
  const xs = [...(forme[rp] ?? '')].flatMap((ch, x) => (ch === 'T' ? [x] : []));
  const x0 = xs[0] ?? 0;
  const x1 = xs[xs.length - 1] ?? x0;
  const milieu = (a: Cell, b: Cell) => {
    const p = cellCenter(a);
    const q = cellCenter(b);
    return { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
  };
  const derriere = rp > 0 ? xs.map((x) => at(x, rp - 1)) : [at(x0, rp + 1), at(x1, rp + 1)];
  const chaises: (ChaiseMariage & { rang: number; d: number })[] = [];
  forme.forEach((row, y) => {
    if (y <= rp) return;
    [...row].forEach((ch, x) => {
      if (ch !== 'T') return;
      // on entre dans le rang par l'allée (cases A du même rang) ou par le bout du rang (juste hors de la zone)
      const bouts = [-1, row.length, ...[...row].flatMap((q, i) => (q === 'A' ? [i] : []))];
      bouts.sort((a, b) => Math.abs(a - x) - Math.abs(b - x));
      chaises.push({ siege: at(x, y), acces: bouts.map((i) => at(i, y)), rang: y, d: Math.abs(bouts[0]! - x) });
    });
  });
  // premiers rangs d'abord, et dans un rang les chaises au bord de l'allée d'abord
  chaises.sort((a, b) => a.rang - b.rang || a.d - b.d);
  return {
    maries: [at(x0, rp + 1), at(x1, rp + 1)],
    patron: derriere,
    patronPoint: milieu(derriere[0]!, derriere[derriere.length - 1]!),
    pupitre: milieu(at(x0, rp), at(x1, rp)),
    chaises: chaises.map(({ siege, acces }) => ({ siege, acces })),
  };
}

/** Nom d'un client, tel qu'on le lit dans sa fiche. */
function nomDe(s: GameState, c: Content, id: number): string {
  const q = s.clients.find((o) => o.id === id);
  return (q && c.npcs[q.npcId]?.nom) || 'Un client';
}

/** Célébrer un mariage : deux clients présents, choisis au hasard, rejoignent le pupitre ; le patron les marie. */
export function lancerMariage(s: GameState, c: Content, ev: SimEvent[] = []): Result {
  const bloque = mariageBloque(s, c);
  if (bloque) return { ok: false, reason: bloque };
  const e = zoneMariageOf(s, c)!;
  const pl = placesMariage(c, e);
  const reach = reachMap(s, c);
  const l = layoutOf(s, c);
  const ok = (q: Cell) => q[0] >= 0 && q[1] >= 0 && q[0] < l.w && q[1] < l.h && reach[q[1] * l.w + q[0]] === 1;
  if (!pl.maries.every(ok)) return { ok: false, reason: 'On ne peut pas aller jusqu’au pupitre' };
  // deux clients au hasard (sans règle homme / femme), qui peuvent aller au pupitre
  const candidats = mariables(s, c).slice();
  const elus: Client[] = [];
  const centres = pl.maries.map(cellCenter);
  while (candidats.length && elus.length < 2) {
    const q = candidats.splice(Math.floor(random(s) * candidats.length), 1)[0]!;
    // pas deux fois le même personnage (« Lil' Jeton épouse Lil' Jeton »), sauf s'il n'y a que lui
    if (elus[0]?.npcId === q.npcId && candidats.some((o) => o.npcId !== q.npcId)) continue;
    const i = elus.length;
    if (goToScene(s, c, q, 'marie', pl.maries[i]!, centres[1 - i]!)) elus.push(q);
  }
  if (elus.length < 2) {
    for (const q of elus) leaveScene(s, c, q);
    return { ok: false, reason: 'Les clients ne peuvent pas aller jusqu’au pupitre' };
  }
  // le patron va derrière le pupitre
  const vers = pl.patron.filter(ok);
  const chemin = (vers.length && pathTo(s, c, s.player, vers)) || [];
  if (!chemin.length && vers.length) s.player = cellCenter(vers[0]!);
  s.patronMariage = { path: chemin, facing: 1, ...(vers.length ? { fin: pl.patronPoint } : {}) };
  delete s.patronCourse;
  const numero = s.sceneCompte['mariage'] ?? 0;
  s.sceneCompte = { ...s.sceneCompte, mariage: numero + 1 };
  s.scene = { type: 'mariage', id: 'mariage', uid: e.uid, t: 0, duree: ARRIVEE_MAX + CEREMONIE.maries + FETE, rate: false, numero, maries: [elus[0]!.id, elus[1]!.id], etape: 'arrivee', depuis: 0, dit: 0 };
  inviterInvites(s, c, e, c.scene.mariage.invites);
  const md = c.scene.mariage;
  ev.push({ type: 'scene', quoi: 'debut', texte: `${md.icone} Mariage de ${nomDe(s, c, elus[0]!.id)} et ${nomDe(s, c, elus[1]!.id)} !`, uid: e.uid });
  return { ok: true };
}

function updateMariage(s: GameState, c: Content, sc: SceneEnCours, dt: number, ev: SimEvent[]): void {
  const md = c.scene.mariage;
  const e = s.equipment.find((q) => q.uid === sc.uid);
  const maries = (sc.maries ?? []).map((id) => s.clients.find((q) => q.id === id));
  const present = (q: Client | undefined) => !!q && q.phase === 'scene' && q.scene?.role === 'marie';
  sc.t += dt;
  const depuis = sc.t - (sc.depuis ?? 0);
  // un marié s'est sauvé (ou la zone a disparu) avant le « oui » : c'est annulé, sans rien casser
  if (!e || (sc.etape !== 'fete' && !maries.every(present))) {
    dire(ev, pick(s, md.annule) ?? '', 'patron');
    ev.push({ type: 'scene', quoi: 'annule', texte: `${md.icone} Mariage annulé : un des mariés est parti.`, uid: sc.uid });
    finMariage(s, c, ev, true);
    return;
  }
  const [a, b] = maries as [Client, Client];
  if (sc.etape === 'arrivee') {
    // d'autres invités viennent s'asseoir tant qu'il reste des chaises
    if (Math.floor((sc.t - dt) / 2) !== Math.floor(sc.t / 2)) inviterInvites(s, c, e, md.invites);
    const prets = a.scene!.etape === 'attend' && b.scene!.etape === 'attend' && !s.patronMariage?.path.length && !s.patronMariage?.fin;
    if (prets || sc.t >= ARRIVEE_MAX) {
      sc.etape = 'ceremonie';
      sc.depuis = sc.t;
      sc.dit = 0;
      // le patron se tourne vers les mariés
      const mx = (a.x + b.x) / 2;
      if (s.patronMariage) s.patronMariage.facing = mx < s.player.x ? -1 : 1;
    }
    return;
  }
  if (sc.etape === 'ceremonie') {
    const etapes: [number, () => void][] = [
      [CEREMONIE.question1, () => dire(ev, remplir(pick(s, md.questions) ?? '', nomDe(s, c, a.id), nomDe(s, c, b.id)), 'patron')],
      [CEREMONIE.oui1, () => ev.push({ type: 'say', clientId: a.id, text: pick(s, md.oui) ?? 'Oui !', mood: 'normal', prio: 0 })],
      [CEREMONIE.question2, () => dire(ev, remplir(pick(s, md.questions) ?? '', nomDe(s, c, b.id), nomDe(s, c, a.id)), 'patron')],
      [CEREMONIE.oui2, () => ev.push({ type: 'say', clientId: b.id, text: pick(s, md.oui) ?? 'Oui !', mood: 'normal', prio: 0 })],
    ];
    const dit = sc.dit ?? 0;
    for (let i = dit; i < etapes.length && depuis >= etapes[i]![0]; i++) {
      etapes[i]![1]();
      sc.dit = i + 1;
    }
    if (depuis >= CEREMONIE.maries) {
      dire(ev, pick(s, md.conclusions) ?? '', 'patron');
      s.stats.mariages++;
      addEffet(s, { base: 'mariage', nom: md.nom, icone: md.icone, effets: md.effets, duree: md.duree, bon: true });
      ev.push({ type: 'scene', quoi: 'oui', texte: `${md.icone} Vive les mariés ! Bonus pour tout le casino : ${texteEffets(c, md.effets)}`, uid: sc.uid });
      sc.etape = 'fete';
      sc.depuis = sc.t;
    }
    return;
  }
  // la fête : les invités crient leur joie, puis chacun retourne jouer (les mariés reprennent leur apparence)
  if (Math.floor((depuis - dt) / 1.5) !== Math.floor(depuis / 1.5)) reaction(s, c, md.invitesTextes, 1, ev);
  if (depuis >= FETE) finMariage(s, c, ev);
}

function remplir(modele: string, a: string, b: string): string {
  return modele.replaceAll('{a}', a).replaceAll('{b}', b);
}

function finMariage(s: GameState, c: Content, ev: SimEvent[], annule = false): void {
  const sc = s.scene;
  for (const q of s.clients) if (q.phase === 'scene') quitterScene(s, c, q);
  delete s.patronMariage;
  // annulé : on peut réessayer bientôt
  s.repos.mariage = annule ? Math.min(20, c.scene.mariage.repos) : c.scene.mariage.repos;
  s.scene = null;
  if (sc && !annule) ev.push({ type: 'scene', quoi: 'fin', texte: `${c.scene.mariage.icone} Fin du mariage ! Les mariés retournent jouer.`, uid: sc.uid });
}
