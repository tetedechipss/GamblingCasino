// Types partagés de la simulation. Aucun import de Phaser ni du DOM ici.

export type Rot = 0 | 1 | 2 | 3;
export type Cell = [number, number];

// ---------- Contenu (fichiers de données) ----------

export interface EquipmentDef {
  id: string;
  nom: string;
  description: string;
  categorie: 'table' | 'machine' | 'deco';
  prix: number;
  revenuParPlace: number;
  plafond: number;
  largeur: number;
  hauteur: number;
  places: Cell[];
  lieux: string[];
  image?: string;
  imagesParRotation?: string[];
}

export interface VenueDef {
  id: string;
  numero: number;
  nom: string;
  description: string;
  qualiteMax: number;
  multiplicateur: number;
  largeur: number;
  hauteur: number;
  entree: number;
  allees: Cell[];
  argentDepart: number;
  equipementsDepart: { id: string; x: number; y: number; rot: Rot }[];
  arrivees: { base: number; parPlace: number; maxEnSalleEnPlus: number };
  palette: { fond: string; lumiere: string };
}

export interface StaffDef {
  id: string;
  nom: string;
  description: string;
  tache: 'ramasser';
  prix: number;
  vitesse: number;
  niveauMax: number;
  prixAmelioration: number;
  multPrixAmelioration: number;
  bonusVitesseParNiveau: number;
  image: string;
}

export type Rarete = 'commun' | 'rare' | 'legendaire';

export interface NpcDef {
  id: string;
  nom: string;
  description: string;
  rarete: Rarete;
  lieuMin: number;
  qualiteMin: number;
  poids: number;
  budget: number;
  generosite: number;
  patience: number;
  vitesse: number;
  jeuxPreferes: string[];
  comportement: string;
  repliques: { arrivee: string[]; attente: string[]; depart: string[] };
  /** URL de sprite.png, si présent (rempli par le chargeur, pas par le JSON). */
  sprite?: string;
}

export type ObjectiveDef =
  | { id: string; texte: string; type: 'ramasser'; cible: number }
  | { id: string; texte: string; type: 'posseder'; equipement: string; cible: number }
  | { id: string; texte: string; type: 'employe'; employe: string }
  | { id: string; texte: string; type: 'revenu'; cible: number }
  | { id: string; texte: string; type: 'remplissage'; cible: number }
  | { id: string; texte: string; type: 'jamais' };

export interface Texts {
  aucunePlace: string[];
  tableDeplacee: string[];
  pilePleine: string[];
}

export interface Content {
  equipment: Record<string, EquipmentDef>;
  venues: Record<string, VenueDef>;
  staff: Record<string, StaffDef>;
  npcs: Record<string, NpcDef>;
  objectives: ObjectiveDef[];
  texts: Texts;
  /** Problèmes détectés au chargement (affichés au créateur, jamais bloquants). */
  warnings: string[];
}

// ---------- État de partie (sauvegardé tel quel en JSON) ----------

export interface PlacedEquipment {
  uid: number;
  defId: string;
  x: number;
  y: number;
  rot: Rot;
  level: number;
  pile: number;
  prixPaye: number;
}

export type ClientPhase = 'vers-place' | 'joue' | 'depart' | 'rale';

export interface Client {
  id: number;
  npcId: string;
  x: number;
  y: number;
  path: Cell[];
  phase: ClientPhase;
  seat: { uid: number; index: number } | null;
  budget: number;
  patience: number;
  timer: number;
  facing: 1 | -1;
  /** Gagne de l'argent en ce moment (pour l'affichage). */
  earning: boolean;
}

export interface StaffMember {
  id: string;
  level: number;
  x: number;
  y: number;
  path: Cell[];
  targetUid: number | null;
  timer: number;
  facing: 1 | -1;
}

export interface GameState {
  version: number;
  rng: number;
  time: number;
  venueId: string;
  money: number;
  equipment: PlacedEquipment[];
  clients: Client[];
  staff: StaffMember[];
  player: { x: number; y: number };
  nextUid: number;
  spawnTimer: number;
  objectiveIndex: number;
  /** Clients déjà vus (début de la collection). */
  seen: Record<string, number>;
  stats: {
    totalEarned: number;
    manualCollected: number;
    staffCollected: number;
    incomeRate: number;
    clientsServed: number;
    clientsComplained: number;
  };
}

// ---------- Événements émis par la simulation (pour l'affichage) ----------

export type SimEvent =
  | { type: 'say'; clientId: number; text: string; mood: 'normal' | 'colere' }
  | { type: 'client-arrive'; clientId: number }
  | { type: 'client-part'; clientId: number }
  | { type: 'collect'; uid: number; amount: number; by: 'patron' | string }
  | { type: 'pile-full'; uid: number }
  | { type: 'objective'; index: number }
  | { type: 'layout' };
