// Tutoriel de la cave : Don Pépino guide le joueur pas à pas, au début d'une nouvelle partie.
// Simulation pure (sans affichage) : l'interface lit `vueTuto` et envoie les appuis (`tutoSuivant`) et signaux (`tutoSignal`).
// Règles : jamais bloquant (l'argent qui manque est avancé, un objet vendu se rachète), les événements forcés
// (gros gain, tricheur, client rare, jackpot, panne, paquet) n'arrivent que dans le tutoriel, et rien d'imprévu
// ne vient le perturber (game.ts bloque pannes, tricheurs, jackpots, gros gains et paquets tant qu'il dure).
import { givePack } from './cards.ts';
import { formatMoney } from './format.ts';
import {
  bigBet,
  breakAfter,
  countOwned,
  dealerSpot,
  equipmentCenter,
  fill,
  freeSeats,
  hirePrice,
  jackpot,
  layoutChanged,
  newEquipment,
  pileCap,
  priceOf,
  roomOf,
  spawnClient,
  spectacleEnCours,
  staffCount,
  tables,
  typeLevel,
  venueOf,
} from './game.ts';
import { canPlace, findPlacement, type Candidate } from './grid.ts';
import { nextVenue } from './progression.ts';
import { ETAPES_TUTO, type Content, type EtapeTuto, type GameState, type PlacedEquipment, type SimEvent, type SuiteTuto, type TutoState } from './types.ts';

const indice = (id: EtapeTuto) => ETAPES_TUTO.indexOf(id);

/** Ce qui termine une étape sans achat ni déplacement (tutoriel.json → « suite ») ; null : l'action demandée. */
const suiteDe = (c: Content, id: EtapeTuto): SuiteTuto | null => c.tutoriel?.etapes[id]?.suite ?? null;
/** Étapes avec un événement forcé : on attend qu'il ait eu lieu avant d'expliquer. */
const FORCE: readonly EtapeTuto[] = ['gros-gain', 'tricheur', 'client-rare', 'jackpot', 'panne', 'cartes'];
/** Ce qu'il faut avoir dans la salle pour faire l'étape (sinon le Parrain fait d'abord racheter l'objet). */
const BESOIN: Partial<Record<EtapeTuto, 'table' | 'machine'>> = {
  dealer: 'table',
  'gros-gain': 'table',
  ramasser: 'table',
  tricheur: 'table',
  embaucher: 'table',
  jackpot: 'machine',
  panne: 'machine',
};
/** Le tricheur attend une place libre, mais pas plus de tant de secondes (ensuite il entre et se balade). */
const ATTENTE_TRICHEUR = 60;
/** Le patron qui marchait déjà quand le tricheur est entré ne compte pas : il faut un geste après ces secondes. */
const APRES_ARRIVEE = 4;
/** Sans client à la bonne place pendant tant de secondes, le Parrain en fait venir un. */
const RELANCE_CLIENT = 20;

function nouvelleEtape(s: GameState, etape: number): TutoState {
  return { etape, depart: s.stats.totalEarned, fait: false, cible: null, ouvert: false, repere: 0, t: 0, avance: 0, aparte: null };
}

export function etapeTuto(t: TutoState): EtapeTuto {
  return ETAPES_TUTO[Math.min(Math.max(0, t.etape), ETAPES_TUTO.length - 1)]!;
}

/** Argent de départ du tutoriel : de quoi faire tous ses achats sans attendre (boissons, dealer, machine), plus une marge. */
export function argentTutoriel(s: GameState, c: Content): number {
  const t = c.tutoriel;
  if (!t) return venueOf(s, c).argentDepart;
  return priceOf(s, c, t.boissons) + hirePrice(s, c, t.dealer) + priceOf(s, c, t.machine) + t.marge;
}

/** Nouvelle partie dans la cave : le tutoriel commence (rien dans un autre lieu, ni sans tutoriel.json). */
export function startTutorial(s: GameState, c: Content): void {
  if (!c.tutoriel || venueOf(s, c).numero !== 1) return;
  s.tuto = nouvelleEtape(s, 0);
  s.money = argentTutoriel(s, c);
}

/** Tutoriel : la première table de poker est offerte (tant qu'on n'a aucune table). */
export function tableOfferte(s: GameState, c: Content, defId: string): boolean {
  return !!s.tuto && c.tutoriel?.table === defId && !s.equipment.some((e) => c.equipment[e.defId]?.croupier);
}

/** Avant l'étape « ramasser », le patron ne ramasse pas tout seul : l'argent s'entasse sur la table pour qu'on le voie. */
export function tutoBloqueRamassage(s: GameState): boolean {
  return !!s.tuto && s.tuto.etape < indice('ramasser');
}

/**
 * Étape « tricheur » : le patron ne le chasse qu'une fois que le joueur l'a fait bouger après son arrivée
 * (sinon, déjà à côté de la table, il le chasserait avant que le Parrain ait fini de parler).
 */
export function tutoBloqueExpulsion(s: GameState): boolean {
  return !!s.tuto && etapeTuto(s.tuto) === 'tricheur' && s.tuto.repere < 1;
}

/** Un objet est revendu (appelé par game.ts → sell). Table revendue pendant le tricheur : il s'en va avec elle, un autre viendra. */
export function tutoRevendu(s: GameState, c: Content, defId: string): void {
  if (s.tuto && etapeTuto(s.tuto) === 'tricheur' && c.equipment[defId]?.categorie === 'table') Object.assign(s.tuto, { fait: false, cible: null, t: 0, repere: 0 });
}

/** Le joueur fait bouger le patron (appelé par game.ts → movePlayer). */
export function tutoBouge(s: GameState): void {
  if (s.tuto && etapeTuto(s.tuto) === 'tricheur' && s.tuto.fait && s.tuto.t > APRES_ARRIVEE) s.tuto.repere = 1;
}

const machines = (s: GameState, c: Content): PlacedEquipment[] => s.equipment.filter((e) => c.equipment[e.defId]?.categorie === 'machine');

/** L'objet qui manque pour faire l'étape (vendu ou déplacé ailleurs) : le Parrain le fait d'abord racheter. */
function manque(s: GameState, c: Content, id: EtapeTuto): 'table' | 'machine' | null {
  const b = BESOIN[id];
  if (b === 'table' && !tables(s, c).length) return 'table';
  if (b === 'machine' && !machines(s, c).length) return 'machine';
  return null;
}

/** Étape montrée au joueur : la vraie, ou celle qui fait racheter l'objet qui manque. */
export function etapeAffichee(s: GameState, c: Content): EtapeTuto | null {
  if (!s.tuto) return null;
  const id = etapeTuto(s.tuto);
  return manque(s, c, id) ?? id;
}

/** Achat demandé par l'étape (prix actuel, et s'il est déjà fait). La table de poker est offerte : pas d'achat. */
function achat(s: GameState, c: Content, id: EtapeTuto): { prix: number; fait: boolean } | null {
  const t = c.tutoriel!;
  if (id === 'boissons') return { prix: priceOf(s, c, t.boissons), fait: countOwned(s, t.boissons) > 0 };
  if (id === 'embaucher') return { prix: hirePrice(s, c, t.dealer), fait: staffCount(s, t.dealer) > 0 };
  if (id === 'machine') return { prix: priceOf(s, c, t.machine), fait: machines(s, c).length > 0 };
  return null;
}

/** Argent ramassé jusqu'ici (par le patron ou un ramasseur). */
const ramasse = (s: GameState) => s.stats.manualCollected + s.stats.staffCollected;

/** Une table (ou machine) a-t-elle assez d'argent pour que le patron le ramasse en passant ? (même seuil que game.ts) */
function pileARamasser(s: GameState, c: Content): PlacedEquipment | null {
  let best: PlacedEquipment | null = null;
  for (const e of s.equipment) {
    const cap = pileCap(s, c, e);
    if (cap <= 0 || e.pile < Math.min(cap, Math.max(2, cap * 0.1))) continue;
    if (!best || e.pile > best.pile) best = e;
  }
  return best;
}

/** Passe à l'étape suivante (avec ce qu'elle déclenche en arrivant), ou termine le tutoriel. */
function suivante(s: GameState, c: Content, ev: SimEvent[]): void {
  const n = (s.tuto?.etape ?? 0) + 1;
  if (n >= ETAPES_TUTO.length) {
    s.tuto = null;
    ev.push({ type: 'tuto', quoi: 'fin' });
    return;
  }
  const t = nouvelleEtape(s, n);
  s.tuto = t;
  const k = c.tutoriel!;
  switch (etapeTuto(t)) {
    case 'dealer':
      // les premiers clients arrivent vite (le Parrain a passé le mot)
      s.fileArrivees.push('*', '*');
      break;
    case 'ramasser':
      t.repere = ramasse(s);
      break;
    case 'jackpot':
      // un amateur de machines à sous vient jouer
      s.fileArrivees.push(k.clientMachine);
      break;
    case 'cartes':
      // le premier paquet : il compte comme le premier palier de cartes du lieu
      t.repere = s.cartes.length;
      s.paliersAtteints = Math.max(s.paliersAtteints, 1);
      givePack(s, c, ev);
      t.fait = true;
      break;
  }
  ev.push({ type: 'tuto', quoi: 'etape' });
}

/** Client visé par l'étape (tricheur, client rare, gagnant du gros gain), s'il est encore là. */
const cible = (s: GameState) => (s.tuto?.cible != null ? s.clients.find((q) => q.id === s.tuto!.cible) : undefined);

/** Un client assis qui joue (pas un tricheur, pas déjà en fête), à une table ou une machine selon `categorie`. */
function joueur(s: GameState, c: Content, categorie: 'table' | 'machine') {
  for (const cl of s.clients) {
    if (cl.phase !== 'joue' || !cl.seat || cl.triche || cl.fete) continue;
    const e = s.equipment.find((q) => q.uid === cl.seat!.uid);
    const def = e && c.equipment[e.defId];
    const npc = c.npcs[cl.npcId];
    if (e && def?.categorie === categorie && !e.panne && npc) return { cl, e, npc };
  }
  return null;
}

/** Client rare à faire entrer : celui de tutoriel.json s'il n'est pas déjà dans la collection, sinon un autre rare jamais vu. */
function clientRare(s: GameState, c: Content): string {
  const k = c.tutoriel!;
  if (c.npcs[k.clientRare] && !s.seen[k.clientRare]) return k.clientRare;
  const n = venueOf(s, c).numero;
  const autre = Object.values(c.npcs).find((q) => q.lieux.includes(n) && q.rarete !== 'commun' && q.comportement !== 'tricheur' && !s.seen[q.id]);
  return autre?.id ?? k.clientRare;
}

/** Un pas de simulation du tutoriel (appelé par game.ts → step). */
export function updateTuto(s: GameState, c: Content, dt: number, ev: SimEvent[]): void {
  const t = s.tuto;
  const k = c.tutoriel;
  if (!t) return;
  if (!k || venueOf(s, c).numero !== 1) {
    s.tuto = null;
    return;
  }
  t.t += dt;
  const id = etapeTuto(t);
  const m = manque(s, c, id);
  const vue = m ?? id;

  // Jamais bloquant : s'il manque de l'argent pour l'achat demandé, le Parrain avance la somme exacte (une fois par étape).
  const a = achat(s, c, vue);
  if (a && !a.fait && s.money < a.prix && t.avance < a.prix) {
    const don = Math.min(a.prix - s.money, a.prix - t.avance);
    s.money += don;
    t.avance += don;
    t.aparte = `${k.avance} (+${formatMoney(don)})`;
    ev.push({ type: 'tuto', quoi: 'avance', amount: don });
  }
  // L'objet de l'étape a disparu : on attend qu'il soit racheté (l'étape montrée est celle de l'achat).
  if (m) return;

  switch (id) {
    case 'marcher': {
      const [x, y] = k.pointMarche;
      if (Math.hypot(s.player.x - x, s.player.y - y) <= 0.75) suivante(s, c, ev);
      break;
    }
    case 'table':
      if (tables(s, c).length) suivante(s, c, ev);
      break;
    case 'dealer':
      if (s.stats.totalEarned - t.depart >= k.gainDealer) suivante(s, c, ev);
      break;
    case 'gros-gain': {
      if (t.fait) break;
      const j = joueur(s, c, 'table') ?? joueur(s, c, 'machine');
      if (j && !spectacleEnCours(s)) {
        bigBet(s, c, j.cl, j.e, j.npc, ev);
        t.fait = true;
        t.cible = j.cl.id;
      } else if (t.t > RELANCE_CLIENT) {
        t.t = 0;
        if (!s.fileArrivees.length) s.fileArrivees.push('*');
      }
      break;
    }
    case 'ramasser':
      if (ramasse(s) > t.repere + 1e-9) suivante(s, c, ev);
      break;
    case 'tricheur': {
      if (!t.fait) {
        // il attend qu'une place se libère pour s'asseoir et voler (pas trop longtemps)
        if (freeSeats(s, c).length || t.t > ATTENTE_TRICHEUR) {
          const cl = spawnClient(s, c, ev, k.tricheur);
          t.cible = cl?.id ?? null;
          t.fait = true;
          t.t = 0;
        }
        break;
      }
      const cl = cible(s);
      // chassé (traîné dehors), ou reparti tout seul : c'est fini
      if (!cl || !cl.triche || cl.phase === 'traine' || cl.phase === 'depart' || cl.phase === 'rale') suivante(s, c, ev);
      break;
    }
    case 'boissons':
      if (countOwned(s, k.boissons) > 0) suivante(s, c, ev);
      break;
    case 'client-rare':
      if (!t.fait) {
        const cl = spawnClient(s, c, ev, clientRare(s, c));
        t.cible = cl?.id ?? null;
        t.fait = true;
      }
      // la suite vient de l'interface : menu Clients ouvert, puis refermé (tutoSignal)
      break;
    case 'embaucher':
      if (staffCount(s, k.dealer) > 0) suivante(s, c, ev);
      break;
    case 'machine':
      if (machines(s, c).length) suivante(s, c, ev);
      break;
    case 'jackpot': {
      if (t.fait) break;
      const j = joueur(s, c, 'machine');
      if (j && !spectacleEnCours(s)) {
        jackpot(s, c, j.cl, j.e, j.npc, ev);
        t.fait = true;
        t.cible = j.e.uid;
      } else if (t.t > RELANCE_CLIENT) {
        t.t = 0;
        if (!s.fileArrivees.length) s.fileArrivees.push(k.clientMachine);
      }
      break;
    }
    case 'panne': {
      const e = t.cible != null ? s.equipment.find((q) => q.uid === t.cible) : undefined;
      if (!t.fait || !e) {
        // la machine tombe en panne (si elle a été vendue, une autre)
        const cible = machines(s, c).find((q) => !q.panne) ?? machines(s, c)[0];
        if (!cible) break;
        if (!cible.panne) {
          cible.panne = true;
          cible.reparation = 0;
          cible.usure = Math.max(cible.usure, Number.isFinite(breakAfter(c, cible)) ? breakAfter(c, cible) : 0);
          ev.push({ type: 'panne', uid: cible.uid });
        }
        t.cible = cible.uid;
        t.fait = true;
      } else if (!e.panne) suivante(s, c, ev); // réparée (par le patron, un bricoleur, ou un client plombier)
      break;
    }
    case 'cartes':
      if (s.cartes.length > t.repere) suivante(s, c, ev);
      // le paquet a disparu sans carte choisie (ne devrait pas arriver) : un autre
      else if (!s.offreCartes) givePack(s, c, ev);
      break;
    case 'etoiles':
    case 'bricoleur':
    case 'demenager':
    case 'fin':
      break;
  }
}

/** Le joueur peut-il appuyer sur « Continuer » maintenant ? */
export function tutoPeutContinuer(s: GameState, c: Content): boolean {
  const t = s.tuto;
  if (!t) return false;
  const id = etapeTuto(t);
  if (!suiteDe(c, id) || manque(s, c, id)) return false;
  return !FORCE.includes(id) || t.fait;
}

/**
 * Geste du joueur qui termine l'étape en cours (« lecture » : l'interface a fini de faire défiler les répliques ;
 * « etoiles » : il a touché les étoiles ; « employes », « demenager » : il a ouvert puis refermé ce menu).
 */
export function tutoGeste(s: GameState, c: Content, quoi: SuiteTuto, ev: SimEvent[] = []): boolean {
  if (!s.tuto || suiteDe(c, etapeTuto(s.tuto)) !== quoi) return false;
  return tutoSuivant(s, c, ev);
}

/** Clients dans la salle au plus (Infinity : pas de limite). Jusqu'au tricheur compris, il doit rester une place pour lui. */
export function tutoMaxClients(s: GameState, c: Content): number {
  return s.tuto && c.tutoriel && s.tuto.etape <= indice('tricheur') ? c.tutoriel.maxClients : Infinity;
}

/** Passe à l'étape suivante si elle est terminée par un geste (voir tutoGeste) ; à la dernière étape, le tutoriel se termine. */
export function tutoSuivant(s: GameState, c: Content, ev: SimEvent[] = []): boolean {
  if (!tutoPeutContinuer(s, c)) return false;
  suivante(s, c, ev);
  return true;
}

/** Signal de l'interface : le menu Clients a été ouvert, puis refermé (étape « client rare »). */
export function tutoSignal(s: GameState, c: Content, quoi: 'clients-ouvert' | 'clients-ferme', ev: SimEvent[] = []): void {
  const t = s.tuto;
  if (!t || etapeTuto(t) !== 'client-rare' || !t.fait) return;
  if (quoi === 'clients-ouvert') t.ouvert = true;
  else if (t.ouvert) suivante(s, c, ev);
}

/** Pose un objet gratuitement, à cet endroit ou le plus près possible (« Passer le tutoriel »). */
function poserGratuit(s: GameState, c: Content, defId: string, [x, y]: [number, number], ev: SimEvent[]): void {
  if (!c.equipment[defId]) return;
  const room = roomOf(s, c);
  const voulu: Candidate = { defId, x, y, rot: 0 };
  const spot = canPlace(c, room, s.equipment, voulu).ok ? voulu : findPlacement(c, room, s.equipment, defId, [x, y]);
  if (!spot) return;
  s.equipment.push({ ...newEquipment(s.nextUid++, defId, spot.x, spot.y, spot.rot, 0), level: typeLevel(s, defId) });
  layoutChanged(s, c, ev, 0);
}

/** « Passer le tutoriel » : la table de poker et la table à boissons sont posées (si elles manquent), et le Parrain s'en va. */
export function passerTutoriel(s: GameState, c: Content, ev: SimEvent[] = []): void {
  const k = c.tutoriel;
  if (!s.tuto) return;
  if (k) {
    if (!tables(s, c).length) poserGratuit(s, c, k.table, k.passer.table, ev);
    if (!countOwned(s, k.boissons)) poserGratuit(s, c, k.boissons, k.passer.boissons, ev);
  }
  // s'il restait un paquet donné par le Parrain, il reste à ouvrir ; les paquets suivants viennent comme d'habitude
  s.tuto = null;
  ev.push({ type: 'tuto', quoi: 'fin' });
}

// ---------- Ce que montre l'interface ----------

/** Un endroit de la salle à montrer (cases du décor) : flèche au-dessus, et trou dans l'ombre de ce rayon. */
export interface CibleMonde {
  x: number;
  y: number;
  r: number;
}

export interface VueTuto {
  /** Étape montrée (celle qui fait racheter un objet manquant, le cas échéant). */
  id: EtapeTuto;
  numero: number;
  total: number;
  nom: string;
  /** Ce que dit le Parrain, chiffres remplacés. */
  repliques: string[];
  aparte: string | null;
  /** Ce qui termine l'étape (null : l'action demandée). */
  suite: SuiteTuto | null;
  /** L'étape peut se terminer maintenant (par son geste). */
  appui: boolean;
  /** Une action précise est attendue (le reste de l'écran est un peu assombri). */
  action: boolean;
  /** Barres affichées sous le texte (argent gagné comme dealer, conditions du déménagement). */
  jauges: { texte: string; k: number }[];
  /** Endroits de la salle à montrer. */
  monde: CibleMonde[];
}

function remplir(texte: string, s: GameState, c: Content): string {
  const k = c.tutoriel!;
  const next = nextVenue(s, c);
  return texte
    .replaceAll('{gain}', formatMoney(k.gainDealer))
    .replaceAll('{bail}', formatMoney(next?.bail ?? 0))
    .replaceAll('{remplissage}', `${Math.round(venueOf(s, c).remplissageDemenagement * 100)} %`);
}

/** Tout ce que l'interface affiche pour l'étape en cours (null : pas de tutoriel). `tactile` : textes pour écran tactile. */
export function vueTuto(s: GameState, c: Content, tactile: boolean): VueTuto | null {
  const t = s.tuto;
  const k = c.tutoriel;
  if (!t || !k) return null;
  const vraie = etapeTuto(t);
  const id = etapeAffichee(s, c) ?? vraie;
  const def = k.etapes[id];
  let repliques = (tactile && def.repliquesTactile?.length ? def.repliquesTactile : def.repliques).map((r) => remplir(r, s, c));
  // événement forcé pas encore arrivé : le Parrain fait patienter
  if (id === vraie && FORCE.includes(id) && !t.fait && def.attente) repliques = [remplir(def.attente, s, c)];
  if (id === 'ramasser' && def.attente && !pileARamasser(s, c)) repliques = [...repliques, remplir(def.attente, s, c)];
  const monde: CibleMonde[] = [];
  const jauges: VueTuto['jauges'] = [];
  const centre = (e: PlacedEquipment, r: number) => ({ ...equipmentCenter(c, e), r });
  const cl = cible(s);
  switch (id) {
    case 'marcher':
      monde.push({ x: k.pointMarche[0], y: k.pointMarche[1], r: 0.7 });
      break;
    case 'dealer': {
      const e = tables(s, c)[0];
      const p = e && dealerSpot(c, e);
      if (p) monde.push({ ...p, r: 0.7 });
      const gagne = Math.max(0, s.stats.totalEarned - t.depart);
      jauges.push({ texte: `💰 ${formatMoney(Math.min(gagne, k.gainDealer))} / ${formatMoney(k.gainDealer)}`, k: Math.min(1, gagne / k.gainDealer) });
      break;
    }
    case 'gros-gain':
    case 'client-rare':
      if (cl && t.fait) monde.push({ x: cl.x, y: cl.y - 0.3, r: 0.8 });
      break;
    case 'ramasser': {
      const e = pileARamasser(s, c) ?? tables(s, c)[0];
      if (e) monde.push(centre(e, 1.6));
      break;
    }
    case 'tricheur':
      if (cl && t.fait) monde.push({ x: cl.x, y: cl.y - 0.3, r: 0.8 });
      break;
    case 'patience': {
      const e = s.equipment.find((q) => q.defId === k.boissons);
      if (e) monde.push(centre(e, 1.1));
      break;
    }
    case 'jackpot':
    case 'panne': {
      const e = (t.cible != null ? s.equipment.find((q) => q.uid === t.cible) : undefined) ?? machines(s, c)[0];
      if (e && (t.fait || id === 'jackpot')) monde.push(centre(e, 1.1));
      break;
    }
    case 'demenager': {
      const next = nextVenue(s, c);
      const v = venueOf(s, c);
      if (next) {
        jauges.push({ texte: `💰 ${formatMoney(s.money)} / ${formatMoney(next.bail)}`, k: Math.min(1, s.money / Math.max(1, next.bail)) });
        const f = fill(s, c);
        jauges.push({
          texte: `🏗️ Salle remplie : ${Math.floor(f * 100)} % / ${Math.round(v.remplissageDemenagement * 100)} %`,
          k: Math.min(1, f / Math.max(0.01, v.remplissageDemenagement)),
        });
      }
      break;
    }
  }
  const appui = tutoPeutContinuer(s, c);
  const attend = FORCE.includes(id) && !t.fait;
  return {
    id,
    numero: t.etape + 1,
    total: ETAPES_TUTO.length,
    nom: k.parrain.nom,
    repliques,
    aparte: t.aparte,
    appui,
    suite: suiteDe(c, id),
    action: suiteDe(c, id) !== 'lecture' && !attend,
    jauges,
    monde,
  };
}
