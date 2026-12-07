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
  /** Tabourets des clients (cases relatives, orientation de départ). On ne peut pas marcher dessus. */
  places: Cell[];
  /** Case où se tient le croupier (tables uniquement). Sans croupier, la table ne rapporte rien. */
  croupier?: Cell;
  lieux: string[];
  image?: string;
  imagesParRotation?: string[];
}

/** Partie de la salle : la cave de départ ou une cave voisine à acheter. */
export interface ZoneDef {
  id: string;
  nom: string;
  description: string;
  x: number;
  y: number;
  largeur: number;
  hauteur: number;
  /** 0 = possédée dès le départ. */
  prix: number;
}

export interface VenueDef {
  id: string;
  numero: number;
  nom: string;
  description: string;
  qualiteMax: number;
  multiplicateur: number;
  /** Taille totale de la grille, caves voisines comprises. */
  largeur: number;
  hauteur: number;
  /** Colonne de la porte, sur la dernière ligne de la grille. */
  entree: number;
  allees: Cell[];
  zones: ZoneDef[];
  argentDepart: number;
  equipementsDepart: { id: string; x: number; y: number; rot: Rot }[];
  arrivees: { base: number; parPlace: number; maxEnSalleEnPlus: number };
  palette: { fond: string; lumiere: string };
}

export interface StaffDef {
  id: string;
  nom: string;
  description: string;
  tache: 'ramasser' | 'distribuer';
  prix: number;
  /** Peut-on en embaucher plusieurs ? (le prix est alors multiplié à chaque embauche) */
  plusieurs: boolean;
  multPrixEmbauche: number;
  vitesse: number;
  niveauMax: number;
  prixAmelioration: number;
  multPrixAmelioration: number;
  bonusVitesseParNiveau: number;
  /** Bonus de revenu de la table servie, par niveau au-delà du premier. */
  bonusRevenuParNiveau: number;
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
  | { id: string; texte: string; type: 'croupier-patron'; cible: number }
  | { id: string; texte: string; type: 'posseder'; equipement: string; cible: number }
  | { id: string; texte: string; type: 'employe'; employe: string }
  | { id: string; texte: string; type: 'zones'; cible: number }
  | { id: string; texte: string; type: 'revenu'; cible: number }
  | { id: string; texte: string; type: 'remplissage'; cible: number }
  | { id: string; texte: string; type: 'jamais' };

export interface Texts {
  aucunePlace: string[];
  tableDeplacee: string[];
  pilePleine: string[];
  pasDeCroupier: string[];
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
  uid: number;
  id: string;
  x: number;
  y: number;
  path: Cell[];
  /** Équipement visé : pile à ramasser (caissier) ou table servie (croupier). */
  targetUid: number | null;
  timer: number;
  facing: 1 | -1;
}

export interface GameState {
  version: number;
  rng: number;
  time: number;
  venueId: string;
  /** Zones possédées (cave de départ + caves voisines achetées). */
  zones: string[];
  money: number;
  equipment: PlacedEquipment[];
  clients: Client[];
  staff: StaffMember[];
  /** Niveau de chaque type d'employé (tous les croupiers partagent le même niveau). */
  staffLevels: Record<string, number>;
  player: { x: number; y: number };
  /** Petit délai entre deux ramassages automatiques du patron. */
  playerCollectTimer: number;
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
    patronDealTime: number;
  };
}

// ---------- Événements émis par la simulation (pour l'affichage) ----------

export type SimEvent =
  | { type: 'say'; clientId: number; text: string; mood: 'normal' | 'colere' }
  | { type: 'client-arrive'; clientId: number }
  | { type: 'client-part'; clientId: number }
  /** by : 'patron' ou l'uid de l'employé. */
  | { type: 'collect'; uid: number; amount: number; by: 'patron' | number }
  | { type: 'pile-full'; uid: number }
  | { type: 'objective'; index: number }
  | { type: 'zone'; zoneId: string }
  | { type: 'layout' };
