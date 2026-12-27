// Types partagés de la simulation. Aucun import de Phaser ni du DOM ici.

export type Rot = 0 | 1 | 2 | 3;
export type Cell = [number, number];
/** Point précis (peut avoir des virgules), en petites cases. */
export type Pt = [number, number];

// ---------- Contenu (fichiers de données) ----------

/**
 * Les objets se posent sur une grille de petites cases (16 px, 2 × 2 par case du décor).
 * `forme` dessine l'objet, une ligne par rangée de petites cases :
 *   T = le meuble (on ne passe pas), D = la place du croupier, P = le tabouret d'une machine, . = libre.
 */
export interface EquipmentDef {
  id: string;
  nom: string;
  /** Nom court pour les étiquettes d'effets (« Bar »). */
  nomCourt?: string;
  description: string;
  categorie: 'table' | 'machine' | 'deco';
  /**
   * Jeu dont cet objet est une version (« poker-cave » est un « poker ») : les goûts des clients portent sur le genre. Absent : l'objet est son propre genre.
   */
  genre?: string;
  /** Image des tabourets de ce jeu (dossier public/assets/equipment). Absent : stool.png. */
  tabouret?: string;
  /** Jeu auquel on joue debout (flipper) : pas de tabouret. */
  debout?: boolean;
  prix: number;
  revenuParPlace: number;
  plafond: number;
  forme: string[];
  /** Calculés depuis la forme (en petites cases). */
  largeur: number;
  hauteur: number;
  /** Où s'assoient les clients (points en petites cases, depuis le coin haut-gauche de la forme). */
  places: Pt[];
  /** Où s'assoit le croupier (tables uniquement). Sans croupier, la table ne rapporte rien. */
  croupier?: Pt;
  /** Places ajoutées par la carte « Chaises en plus » (dans l'ordre). */
  placesEnPlus?: Pt[];
  lieux: string[];
  image?: string;
  imagesParRotation?: string[];
  /** Machines : secondes de jeu avant une panne (absent = ne tombe jamais en panne). */
  panneApres?: number;
  /** Jeux : prestige (1 = ordinaire). La moyenne compte dans les étoiles. */
  prestige?: number;
  /** Jeux : bonus de revenu quand au moins « min » objets du même type se touchent (ex. 3 machines côte à côte). */
  groupe?: { min: number; revenu: number };
  /** Jeux : jackpot (le casino paie). chance : par minute de jeu d'un client ; montant : en $ (× multiplicateur du lieu). */
  jackpot?: { chance: number; montant: number };
  /** Décoration : points de qualité (étoiles). */
  qualite?: number;
  /** Décoration : arrivées de clients en plus (0,1 = +10 %). */
  attractivite?: number;
  /** Décoration : lumière (une salle trop éclairée fait fuir certains clients). */
  lumiere?: number;
  /** Décoration : effet sur les jeux proches (rayon en cases du décor, 0 = collé). machines : revenu des seules machines. */
  aura?: { rayon: number; patience?: number; revenu?: number; machines?: number };
  /** Décoration : patience en plus pour tous les clients de la salle (0,2 = +20 %), où qu'ils soient (table à boissons de la cave). */
  patienceGlobale?: number;
  /**
   * Objet qui ne prend pas de place : « sol » (tapis, on marche dessus et on pose des meubles dessus).
   * Il ne compte pas dans le remplissage de la salle.
   */
  couche?: 'sol';
  /** Nombre d'exemplaires au plus (objets qui ne prennent pas de place). */
  max?: number;
  /**
   * Décoration où certains clients font une pause (aux « places ») après avoir joué, ou en attendant une place.
   * chance : probabilité qu'un client en ait envie ; duree : secondes, entre les deux valeurs.
   */
  pause?: { type: 'boire' | 'fumer'; chance: number; duree: [number, number] };
  /**
   * Coin boisson : sans « serveurs », les clients viennent s'y servir ; avec, on peut embaucher des serveurs.
   * Les clients et les serveurs se placent sur les cases « A » de la forme (sinon tout autour).
   */
  boisson?: { verres: Verre[]; serveurs?: boolean };
  /** Déjà là en arrivant dans le lieu : ni en boutique, ni à vendre (on peut le déplacer). */
  deBase?: boolean;
  /** Le dos du meuble doit être contre un mur de la salle. */
  mur?: boolean;
  /** Image posée au sol sous l'objet (le coin fumeur et son tapis), tournée avec lui. */
  fond?: string;
  /** Jamais tourné dos à la salle (rotation 2) : de face ou de côté seulement (scènes, zone de mariage), pour bien voir. */
  sansDos?: boolean;
  /** Petite image pour la boutique, à la place de l'image posée dans la salle. */
  vignette?: string;
  /** Zone de mariage : image d'une chaise, une par rotation (le jeu en pose une sur chaque chaise de la forme). */
  imagesChaise?: string[];
  /** Images qui défilent (danseuse, fontaine), à la place de l'image fixe. */
  animation?: { images: string[]; parSeconde: number };
  /**
   * Scène (lieux 3 à 5) : les spectacles qu'on peut y donner (ids de spectacles.json) et son style.
   * Le public se tient sur les cases « A » de la forme, devant la scène.
   */
  scene?: { spectacles: string[]; style: 'estrade' | 'rideau' | 'vegas' };
  /** Zone de mariage (Las Vegas) : le patron y marie deux clients (spectacles.json → mariage). */
  mariage?: boolean;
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
  /** Taille totale du lieu en cases du décor (32 px), caves voisines comprises. */
  largeur: number;
  hauteur: number;
  /** Colonne de la porte (case du décor), sur la dernière ligne. */
  entree: number;
  /** Cases du décor qui doivent rester libres (passage depuis la porte). */
  allees: Cell[];
  zones: ZoneDef[];
  argentDepart: number;
  /** Position en petites cases. */
  equipementsDepart: { id: string; x: number; y: number; rot: Rot }[];
  arrivees: { base: number; parPlace: number; maxEnSalleEnPlus: number };
  /** Argent gagné dans ce lieu à chaque palier de carte bonus. */
  paliersCartes: number[];
  /** Prix du bail pour s'installer ici (déménagement depuis le lieu précédent). */
  bail: number;
  /** Part de la salle de départ (zone à 0 $) remplie à partir de laquelle le joueur automatique (npm run balance) se met à économiser pour le bail. Ne bloque pas le déménagement : seul l'argent compte. */
  remplissageDemenagement: number;
  palette: { fond: string; lumiere: string };
  /** Images du décor (dossier public/assets/tiles). Absent : celles de la cave. lampe : image des lampes du mur (bulb par défaut). */
  decor?: {
    sols: string[];
    mur: string;
    tuyaux: boolean;
    lampe?: string;
    /** Variantes de mur mélangées à « mur » (lézardes, humidité…). */
    murs?: string[];
    /** Haut des murs et tuyau propres au lieu. */
    haut?: string;
    tuyau?: string;
    /** Toile d'araignée dans les coins hauts de la salle. */
    toile?: string;
  };
  /** Prix des équipements et des employés dans ce lieu : prix de equipment.json / staff.json × multPrix (1 par défaut). */
  multPrix?: number;
  /** Mécanique propre au lieu (fête du village, parrain). Les spectacles viennent des scènes (equipment.json). */
  mecanique?: MecaniqueDef;
  /** Musique discrète du lieu (générée par le jeu, voir src/game/music.ts). */
  musique?: MusiqueDef;
  /** Caméra : nombre de cases du décor visibles en hauteur (petit = zoom fort). Le zoom reste entier, au plus proche. */
  camera?: { casesVisibles: number };
}

/** Musique d'un lieu, jouée en boucle et générée par le code (aucun fichier audio). */
export interface MusiqueDef {
  /** Battements par minute. */
  tempo: number;
  /** Note de base (MIDI, 57 = la). */
  tonique: number;
  /** Gamme : écarts en demi-tons depuis la tonique. */
  gamme: number[];
  /** Suite d'accords : degrés de la gamme (0 = premier degré), un accord par mesure. */
  accords: number[];
  /** Timbres : basse, mélodie (sine, triangle, square, sawtooth). */
  basse: OscillatorKind;
  melodie: OscillatorKind;
  /** 0 à 1 : densité de la mélodie. */
  densite: number;
  /** Petit balancement (swing), 0 à 0,3. */
  swing?: number;
  /** Batterie légère : rien, balais, disco. */
  batterie?: 'aucune' | 'balais' | 'disco';
  volume: number;
}

export type OscillatorKind = 'sine' | 'triangle' | 'square' | 'sawtooth';

/**
 * Action immédiate d'un choix (faveur du parrain) ou d'un spectacle :
 * argent : gagne le revenu de tant de secondes ; perte : perd une part de l'argent (au plus tant de secondes de revenu) ;
 * clients : en fait venir (au hasard, ou ce client) ; paquet : un paquet de cartes gratuit ; pannes : des machines tombent en panne ;
 * reputation : points de Réputation ; tricheurs : des tricheurs entrent.
 */
export type Action =
  | { code: 'argent'; secondes: number }
  | { code: 'perte'; part: number; secondes: number }
  | { code: 'clients'; nombre: number; client?: string }
  | { code: 'paquet' }
  | { code: 'pannes'; nombre: number }
  | { code: 'reputation'; plus: number }
  | { code: 'tricheurs'; nombre: number };

/** Une réponse possible à une demande (faveur du parrain). */
export interface ChoixDef {
  texte: string;
  /** Ce qui se passe ensuite (affiché après le choix). */
  resultat: string;
  /** Effets temporaires (mêmes codes que les cartes) pendant `duree` secondes. */
  effets?: Effet[];
  duree?: number;
  actions?: Action[];
  /** Compte comme une faveur rendue au parrain. */
  faveur?: boolean;
}

/** Faveur du parrain : un texte et des choix, jamais bloquant. */
export interface DemandeDef {
  id: string;
  titre: string;
  texte: string;
  /** Icône (emoji). */
  icone?: string;
  choix: ChoixDef[];
  /** Choix appliqué si le joueur ne répond pas à temps (numéro dans « choix »). */
  defaut: number;
}

/** Artiste d'un spectacle : chacun a son dessin et son numéro (src/game/spectacles.ts). */
export type Artiste = 'chanteur' | 'rockstar' | 'apprenti' | 'magicien' | 'grand-magicien' | 'danseuses';

/** Un tour de magie : ce que dit le magicien en l'annonçant, puis s'il réussit ou s'il le rate. */
export interface TourDef {
  id: 'lapin' | 'colombes' | 'disparition' | 'cartes' | 'levitation';
  annonce: string;
  reussi: string;
  rate: string;
}

/** Spectacle donné sur une scène (spectacles.json) : il se paie, dure, puis la troupe se repose. */
export interface SpectacleDef {
  id: string;
  nom: string;
  description: string;
  icone: string;
  artiste: Artiste;
  /** Durée du spectacle, puis repos avant le suivant (secondes). */
  duree: number;
  repos: number;
  /** Cachet de l'artiste : le revenu de tant de secondes. */
  prixSecondes: number;
  /** Bonus à tout le casino pendant le spectacle (mêmes codes que les cartes). */
  effets: Effet[];
  actions?: Action[];
  /** Le numéro rate une fois sur deux (le premier rate) : ces bonus-là à la place, plus faibles, jamais de malus. */
  rate?: { effets: Effet[]; actions?: Action[] };
  /** Il rate tous ses tours (magicien débutant) : ses bonus (`effets`) sont déjà ceux d'un numéro raté. */
  rateTout?: boolean;
  /** Clients qui viennent regarder, au plus. */
  spectateurs: number;
  /** Ce que dit l'artiste de temps en temps. */
  textes: string[];
  /** Magiciens : leurs tours, dans l'ordre. */
  tours?: TourDef[];
}

/** Mariage express à Las Vegas (spectacles.json → mariage). « {a} » et « {b} » : les noms des mariés. */
export interface MariageDef {
  nom: string;
  icone: string;
  description: string;
  /** Secondes avant le mariage suivant. */
  repos: number;
  /** Bonus à tout le casino après le « oui », pendant `duree` secondes. */
  effets: Effet[];
  duree: number;
  /** Invités qui viennent s'asseoir sur les chaises, au plus. */
  invites: number;
  /** Questions du patron (« {a}, voulez-vous prendre {b} pour époux·se ? »), réponses, conclusion. */
  questions: string[];
  oui: string[];
  conclusions: string[];
  /** Ce que crient les invités. */
  invitesTextes: string[];
  /** Le patron, s'il manque un marié (parti, table vendue…). */
  annule: string[];
}

/** Contenu des spectacles (spectacles.json). */
export interface SpectaclesContent {
  spectacles: Record<string, SpectacleDef>;
  mariage: MariageDef;
  /** Ce que crie le public : un tour réussi, un tour raté. */
  bravo: string[];
  rires: string[];
  /** Le patron court voir le spectacle à cette vitesse (cases par seconde ; il marche d'habitude à 3,6). */
  vitessePatron: number;
}

/** Mécanique propre à un lieu (venues.json → « mecanique »). */
export type MecaniqueDef =
  | {
      type: 'fete';
      nom: string;
      description: string;
      /** Clients contents (budget dépensé) avant la fête. */
      clientsParFete: number;
      duree: number;
      effets: Effet[];
      actions?: Action[];
      textesDebut: string[];
      textesFin: string[];
    }
  | {
      type: 'parrain';
      nom: string;
      description: string;
      /** Le client qui vient réclamer (id d'un dossier de npcs). */
      client: string;
      premierApres: number;
      /** Secondes entre deux demandes (entre min et max). */
      intervalle: [number, number];
      /** Faveurs rendues pour recevoir un cadeau de la famille. */
      faveursPourCadeau: number;
      cadeau: { texte: string; actions: Action[] };
      faveurs: DemandeDef[];
    };

/** Types de verres (images public/assets/fx/verre_<type>.png). */
export type Verre = 'whisky' | 'biere' | 'vin' | 'cocktail' | 'champagne' | 'bubble';

export interface ServiceDef {
  /** Patience en plus (0,3 = le client servi reste 30 % plus longtemps). */
  patience: number;
  /** Chances en plus de gros gain (0,02 = 2 % de plus), pour les clients qui en font parfois. */
  grosGains: number;
  /** Verres emportés à chaque passage au bar. */
  plateau: number;
}

export interface StaffDef {
  id: string;
  nom: string;
  description: string;
  tache: 'ramasser' | 'distribuer' | 'reparer' | 'servir' | 'expulser';
  /** Il faut d'abord avoir posé un bar à serveurs (« boisson.serveurs » dans equipment.json). */
  exigeBar?: boolean;
  /** Serveurs : ce que gagne un client servi (affiché sur la fiche d'embauche), et verres par plateau. */
  service?: ServiceDef;
  /** Embauchable seulement à partir de cette salle (numéro de salles.json). */
  lieuMin?: number;
  /** Prix de base (prix.json → employes). Dans un lieu : × multPrix du lieu. */
  prix: number;
  /** Chaque employé du même type coûte tant de fois plus cher que le précédent (prix.json). */
  multPrixEmbauche: number;
  /** Nombre maximum de ce type d'employé (prix.json ; dealers : un par table). */
  max?: number;
  /** Durée d'une intervention (secondes) : réparer, servir, expulser. */
  duree?: number;
  vitesse: number;
  /** Vitesse en plus par niveau pour les employés qui n'ont pas de niveaux à acheter (seul le bonus « Équipe motivée » du magasin en donne un). Les dealers prennent les paliers de prix.json. */
  bonusVitesseParNiveau?: number;
  image: string;
  /**
   * Tenues selon le lieu : il porte la dernière dont la « salle » est atteinte (numéros de salles.json).
   * « image » : fichier de public/assets/characters/ (créé par npm run art depuis « apparence »).
   */
  tenues?: { salle: number; image: string; nom?: string }[];
}

export type Rarete = 'commun' | 'rare' | 'legendaire';

export interface NpcDef {
  id: string;
  nom: string;
  description: string;
  /** Rareté affichée au joueur : calculée depuis le taux d'apparition (sauf si npc.json la force). */
  rarete: Rarete;
  /** Numéros des lieux (1 = cave … 5 = Las Vegas) où il vient. */
  lieux: number[];
  qualiteMin: number;
  /** Taux d'apparition (score) : sa chance de venir = son score ÷ somme des scores des clients du lieu. */
  poids: number;
  /** Part des arrivées dans son premier lieu (0 à 1), calculée au chargement. */
  part: number;
  budget: number;
  generosite: number;
  patience: number;
  vitesse: number;
  jeuxPreferes: string[];
  /** true : ne joue QU'À ses jeux préférés (sinon il râle et repart). false : de préférence, sinon n'importe où. */
  jeuxExclusifs: boolean;
  comportement: string;
  /** true : n'existe que dans les cinématiques et les cartes : jamais tiré au hasard comme client du casino. */
  cinematique: boolean;
  /** false : ne boit jamais (ni verre à la table, ni coin boisson, ni verre offert). */
  boit: boolean;
  /** false : ne se marie jamais (jamais choisi pour un mariage). */
  marie: boolean;
  /** Chance (0 à 1) de miser énormément pendant une visite : il perd tout, le casino gagne gros. */
  grosseMise: number;
  /** jackpot : il gagne le jackpot. grossePerte : sa grosse mise est perdue. jackpotVoisin : un autre client gagne le jackpot. sortie : raccompagné dehors, ruiné. */
  repliques: { arrivee: string[]; attente: string[]; depart: string[]; jackpot: string[]; grossePerte: string[]; jackpotVoisin: string[]; sortie: string[] };
  /** URL de sprite.png, si présent (rempli par le chargeur, pas par le JSON). */
  sprite?: string;
  /** Habits de mariage (dessinés par-dessus son image) : décalage du cou en pixels, réglable dans l'atelier. */
  mariage?: { cou: number };
}

export type Cible = 'machine' | 'table' | 'tout';

/** Effet réutilisable (cartes bonus, traits de patron, arbre de Réputation). Voir src/sim/mods.ts. */
export type Effet =
  | { code: 'revenu'; cible: Cible; mult: number }
  | { code: 'revenu-voisins'; cible: Cible; parVoisin: number }
  | { code: 'revenu-seuil'; cible: Cible; min: number; mult: number }
  | { code: 'revenu-peu'; cible: Cible; max: number; mult: number }
  | { code: 'table-complete'; mult: number }
  | { code: 'places-en-plus'; n: number }
  | { code: 'telepathe'; parMinute: number; max: number }
  | { code: 'sans-panne' }
  | { code: 'arrivees'; mult: number }
  | { code: 'generosite'; mult: number }
  | { code: 'bouche-a-oreille'; chance: number }
  | { code: 'debout'; part: number }
  | { code: 'visite'; periode: number; nombre: number; client: string }
  | { code: 'qualite'; plus: number }
  | { code: 'rares'; mult: number }
  | { code: 'patience'; mult: number }
  | { code: 'deco'; mult: number }
  | { code: 'vitesse-employes'; mult: number }
  | { code: 'ramassage-main'; mult: number }
  | { code: 'expulsion'; secondes: number }
  | { code: 'hors-ligne'; mult: number }
  | { code: 'hors-ligne-heures'; plus: number }
  | { code: 'argent-depart'; montant: number }
  | { code: 'employe-offert'; employe: string }
  | { code: 'choix-cartes'; plus: number }
  | { code: 'prix'; mult: number }
  | { code: 'vitesse-clients'; mult: number }
  /** Chances des cartes et traits rares, épiques et légendaires (×mult). */
  | { code: 'chance'; mult: number }
  /** Plus aucun tricheur n'entre. */
  | { code: 'sans-tricheur' }
  /** Pourboires et gros gains des clients (×mult). */
  | { code: 'pourboires'; mult: number }
  /** Un client qui reçoit un verre (libre-service ou serveur) gagne cette part de sa patience de départ en plus. */
  | { code: 'verre-patience'; plus: number }
  /** Les effets de chaque bar (👥, ⭐) sont multipliés. */
  | { code: 'bar'; mult: number }
  /** Verres en plus sur le plateau d'un serveur. */
  | { code: 'plateau'; plus: number }
  /** Vitesse des serveurs (marche et service). */
  | { code: 'vitesse-serveurs'; mult: number }
  /** Part de patience en plus (de la patience de départ du client) quand un serveur le sert. */
  | { code: 'service-patience'; plus: number }
  /** Cachet des spectacles. */
  | { code: 'spectacle-prix'; mult: number }
  /** Repos de la troupe entre deux spectacles. */
  | { code: 'spectacle-repos'; mult: number }
  /** Force du bonus des spectacles (👥, ⭐, ⏳, 💰). */
  | { code: 'spectacle-bonus'; mult: number }
  /** Durée des spectacles. */
  | { code: 'spectacle-duree'; mult: number }
  /** Un tour raté donne le bonus complet. */
  | { code: 'spectacle-reussi' };

/** Rareté des cartes bonus et des traits : gris, bleu, violet, or. */
export type RareteCarte = 'commun' | 'rare' | 'epique' | 'legendaire';

export type FamilleCarte = 'machines' | 'tables' | 'foule' | 'luxe' | 'patron' | 'bar' | 'scene';

/** Trait de patron : un parmi trois à chaque déménagement, gardé pour toujours. */
export interface TraitDef {
  id: string;
  nom: string;
  effet: string;
  description: string;
  effets: Effet[];
  rarete: RareteCarte;
  /** Catégorie (comme les cartes), pour trier. */
  famille?: FamilleCarte;
  /** Dessin de la carte (format tarot) : « jeu:<équipement> », « perso:<employé> », « client:<id> », « patron:<tenue> » ou « fx:<image> ». */
  illustration?: string;
}

/** Tenue du patron : portée dès qu'il a atteint cette salle (numéro de salles.json). */
export interface TenueDef {
  id: string;
  salle: number;
  nom: string;
  description: string;
}

/** Case de l'arbre de Réputation (achetée avec les points de Réputation, gardée pour toujours). */
export interface NoeudDef {
  id: string;
  nom: string;
  branche: string;
  /** Effet d'un niveau, en clair. */
  effet: string;
  description: string;
  /** Points de Réputation par niveau. */
  cout: number;
  niveaux: number;
  /** Case à débloquer d'abord (au moins un niveau). */
  requis?: string;
  /** Effets d'UN niveau (appliqués autant de fois que de niveaux). */
  effets: Effet[];
}

/**
 * Une carte bonus, dans une rareté précise. cards.json décrit des « séries » (une carte, ses versions) ;
 * le chargement les transforme en une CarteDef par version (id « serie:rarete »).
 */
export interface CarteDef {
  id: string;
  /** La série (la carte elle-même, quelle que soit sa rareté). */
  serie: string;
  nom: string;
  famille: FamilleCarte;
  rarete: RareteCarte;
  /** Carte qui change les règles : une seule rareté, pas de versions plus fortes. */
  unique: boolean;
  /** L'effet en clair (« Machines à sous +40 % »). */
  effet: string;
  /** Petite phrase drôle. */
  description: string;
  effets: Effet[];
  /** Dessin de fond de la carte (« jeu:machine-a-sous fx:coin » : voir src/ui/Carte.tsx). */
  illustration: string;
  /** Première salle (numéro de salles.json) où la carte peut être proposée : les serveurs n'existent qu'à partir de la 4, les scènes de la 3. */
  lieuMin: number;
  /** false = pas encore proposée (effet prévu pour plus tard). */
  actif?: boolean;
}

/** Une carte et ses versions, telle qu'écrite dans cards.json. */
export interface SerieCarteDef {
  id: string;
  nom: string;
  famille: FamilleCarte;
  description: string;
  illustration: string;
  lieuMin?: number;
  actif?: boolean;
  versions: Partial<Record<RareteCarte, { effet: string; effets: Effet[] }>>;
}

/** Comportement spécial d'un client (comportements.json). */
export interface ComportementDef {
  id: string;
  nom: string;
  /** Explication pour le créateur (atelier PNJ, documentation). */
  description: string;
  /** Phrase affichée au joueur dans la collection (facultative). */
  joueur?: string;
  /** false = effet prévu pour plus tard : le client joue normalement en attendant. */
  actif: boolean;
  /** Probabilité de l'effet (0 à 1), si le comportement en a une. */
  chance?: number;
  /** Textes propres au comportement (répliques, monnaie affichée…). */
  textes?: string[];
  /** Nocturne : vient seulement si la lumière de la décoration ne dépasse pas cette valeur. */
  lumiereMax?: number;
  /** Plombier : répare une machine en panne à moins de cette distance (cases du décor). Ambiance : rayon d'effet. */
  rayon?: number;
  /** Pourboire : part de son budget de départ laissée en partant content. */
  part?: number;
  /** Ambiance : les clients autour perdent leur patience moins vite (0,3 = 30 % moins vite). */
  patience?: number;
  /** Attire la foule : arrivées en plus tant qu'il est là (0,2 = +20 %). */
  arrivees?: number;
}

export interface Texts {
  aucunePlace: string[];
  tableDeplacee: string[];
  pilePleine: string[];
  pasDeCroupier: string[];
  panne: string[];
  vaBoire: string[];
  merciBoisson: string[];
  expulse: string[];
  /** Ce que disent les autres clients quand quelqu'un gagne le jackpot (s'ils n'ont pas leurs propres phrases). */
  jackpotVoisin: string[];
  /** Ce que hurle le patron quand le casino paie un jackpot (toujours possible / machine à sous / table avec croupier). */
  criPatron: string[];
  criPatronMachine: string[];
  criPatronCroupier: string[];
  /** Ce que crie le patron en courant de joie après une grosse mise (toujours possible / machine à sous). */
  rirePatron: string[];
  rirePatronMachine: string[];
}

/** Réglages des règles du jeu (regles.json), pour équilibrer sans toucher au code. */
export interface Regles {
  boisson: {
    /** Part des clients qui passent se servir en arrivant (0 à 1). */
    arrivee: number;
    /** Clients qui se servent eux-mêmes : secondes de jeu avant d'aller chercher un verre, la première fois puis ensuite. */
    apres: [number, number];
    encore: [number, number];
    /** Secondes passées à se servir, puis secondes pendant lesquelles le verre reste dans la main. */
    servir: number;
    verre: number;
  };
  panne: {
    /** Temps de réparation par le patron (secondes). */
    dureeReparation: number;
  };
  qualite: {
    /** Générosité des clients en plus par étoile au-delà de la première (0,2 = +20 %). */
    richesseParEtoile: number;
  };
  cartes: {
    /** Chances relatives de tirer une carte (ou un trait) de chaque rareté, dans la première salle. */
    poids: Record<RareteCarte, number>;
    /** Ajouté au poids à chaque salle après la première (les raretés deviennent moins rares). */
    bonusParSalle: Partial<Record<RareteCarte, number>>;
    /** Nombre de cartes proposées à chaque choix. */
    choix: number;
  };
  reputation: {
    /** Réputation gagnée en déménageant : base + racine(argent gagné dans le lieu ÷ (unite × multiplicateur du lieu)). */
    base: number;
    unite: number;
  };
  flaneurs: {
    /** Un client qui se balade (salle pleine) par tant de cases de surface possédée. */
    m2ParFlaneur: number;
  };
  tricheur: {
    /** Le tricheur reste autant de fois plus longtemps qu'un client normal. */
    patienceMult: number;
    /** Temps pour que le patron l'expulse (secondes). */
    dureeExpulsion: number;
    /** Argent volé au casino par seconde, en multiple du revenu d'une place du jeu où il triche. */
    vol: number;
  };
  jackpot: {
    /** Pas de jackpot tant que la salle n'a pas gagné cette somme (× multiplicateur du lieu). */
    apresGains: number;
    /** Un jackpot ne coûte jamais plus que ce nombre de secondes de revenus du casino. */
    plafondSecondes: number;
    /** Les clients à moins de tant de cases viennent voir. */
    rayonCurieux: number;
    /** Secondes passées devant le jeu par les curieux. */
    regardeCurieux: number;
    /** Secondes pendant lesquelles le gagnant saute de joie sur place (il ne court plus). */
    course: number;
    rayonCourse: number;
    /** Secondes passées par le gagnant à ramasser ses pièces. */
    ramassage: number;
    /** Le patron hurle (secondes), puis reste évanoui par terre (secondes) ; ensuite il se relève quand le joueur le fait bouger. */
    criPatron: number;
    koPatron: number;
    /** Nombre de clients au plus qui réagissent à voix haute. */
    voisinsQuiParlent: number;
  };
  grosseMise: {
    /** Somme gagnée par le casino : budget du client × ce nombre (× multiplicateur du lieu). */
    multBudget: number;
    /** Secondes de jeu avant la grosse mise (entre min et max). */
    apres: [number, number];
    /** Secondes de cri (tête qui gonfle), puis d'évanouissement par terre. */
    duree: number;
    ko: number;
    /** Ensuite il reste par terre jusqu'à ce que le videur ou le patron vienne le ramasser ; au bout de tant de secondes, il se relève seul. */
    attenteSol: number;
    /** Vitesse du client ruiné raccompagné dehors (× sa vitesse). */
    vitesseSortie: number;
    /** Le patron court de joie (secondes, vitesse en cases/s). */
    courseePatron: number;
    vitessePatron: number;
  };
  /** Pile d'argent d'un jeu : elle se remplit au moins pour tant de secondes de ce que le jeu rapporte quand toutes ses places sont prises. */
  pile: {
    secondesPleine: number;
  };
  /** Textes des personnages (tutoriel et cinématiques). */
  texte: {
    /** Vitesse : 1 = le rythme d'origine, 3 = trois fois plus vite (lettres écrites, temps de lecture). */
    vitesse: number;
  };
  /** Demandes à choix (faveurs du parrain). */
  demandes: {
    /** Secondes pour répondre (ensuite le choix par défaut s'applique). */
    delaiReponse: number;
    /** Secondes d'affichage du résultat. */
    afficheResultat: number;
  };
  /** Heure de pointe : toutes les `periode` secondes, le casino se remplit pendant `duree` secondes (arrivées × `arrivees`). */
  pointe: { periode: number; duree: number; arrivees: number };
  horsLigne: {
    /** Part du revenu ramassé par les caissiers gagnée pendant l'absence (0,5 = 50 %). */
    part: number;
    /** Absence comptée au maximum (heures). */
    heuresMax: number;
    /** Onglet en arrière-plan : les premières minutes comptent à 100 %. */
    arrierePlanMinutes: number;
    /** Moyenne du ramassage des caissiers sur environ autant de secondes. */
    lissage: number;
  };
}

/** Statistiques affichées en émojis (statistiques.json) : les mêmes partout dans le jeu. */
export type StatId = 'revenu' | 'places' | 'clients' | 'machines' | 'qualite' | 'patience' | 'attrait' | 'jackpot' | 'grosGain';

/** Étapes du tutoriel de la cave, dans l'ordre (la logique est dans src/sim/tutoriel.ts, les textes dans tutoriel.json). */
export const ETAPES_TUTO = [
  'marcher',
  'table',
  'dealer',
  'gros-gain',
  'ramasser',
  'tricheur',
  'boissons',
  'patience',
  'etoiles',
  'client-rare',
  'embaucher',
  'machine',
  'jackpot',
  'panne',
  'bricoleur',
  'cartes',
  'demenager',
  'fin',
] as const;
export type EtapeTuto = (typeof ETAPES_TUTO)[number];

/** Textes d'une étape : ce que dit le Parrain (une réplique = 2 lignes au plus sur un petit téléphone). */
export interface EtapeTutoDef {
  /** Répliques, dites l'une après l'autre. {gain}, {prix}, {bail}… sont remplacés par les vrais chiffres. */
  repliques: string[];
  /** Variante sur écran tactile (joystick au lieu du clavier), si différente. */
  repliquesTactile?: string[];
  /** Affichée tant que l'événement attendu n'a pas eu lieu (le tricheur n'est pas encore entré, la table est vide…). */
  attente?: string;
  /**
   * Étape sans achat ni déplacement : ce qui la termine. « lecture » : les répliques lues (elles défilent toutes seules) ;
   * « etoiles » : toucher les étoiles ; « employes », « demenager » : ouvrir ce menu puis le refermer.
   * Sans « suite », l'étape se termine quand l'action demandée est faite.
   */
  suite?: SuiteTuto;
}

export const SUITES_TUTO = ['lecture', 'etoiles', 'employes', 'demenager'] as const;
export type SuiteTuto = (typeof SUITES_TUTO)[number];

/** Tutoriel de la cave (tutoriel.json). */
export interface TutorielDef {
  parrain: { nom: string };
  /** Argent de départ en plus des achats du tutoriel (table à boissons, dealer, machine à sous). */
  marge: number;
  /** Objets et employé du tutoriel (ids de equipment.json et staff.json). */
  table: string;
  boissons: string;
  machine: string;
  dealer: string;
  bricoleur: string;
  /** Point où marcher à la première étape (cases du décor). */
  pointMarche: [number, number];
  /** Argent à faire gagner à la table en étant son dealer. */
  gainDealer: number;
  /** Clients forcés : le tricheur, le client rare, et un amateur de machines à sous (pour le jackpot). */
  tricheur: string;
  clientRare: string;
  clientMachine: string;
  /** Ce que dit le Parrain quand il avance l'argent qui manque. */
  avance: string;
  /** Clients dans la salle au plus, jusqu'au tricheur compris (pour qu'il trouve une place à la table). */
  maxClients: number;
  /** « Passer le tutoriel » : où poser la table et la table à boissons (petites cases, coin haut-gauche). */
  passer: { table: [number, number]; boissons: [number, number] };
  etapes: Record<EtapeTuto, EtapeTutoDef>;
}

// ---------- Histoire : page d'accueil, cinématiques, messages d'arrivée (cinematiques.json) ----------

/** Un décor de cinématique : une image de fond (cases de 32 px) ou une vraie salle d'un lieu, avec ses objets et ses lueurs. */
export interface DecorCineDef {
  /** Image de fond (public/assets/cine/…). */
  image?: string;
  /** Ou la salle d'un lieu (sol, murs, lampes du lieu), vide : numéro du lieu. */
  salle?: number;
  /** Taille en cases du décor (32 px). */
  colonnes: number;
  lignes: number;
  /** Cases visibles en hauteur (le zoom reste entier). */
  vue?: number;
  /** Couleur autour du décor. */
  fond: string;
  /** Porte de la salle (case), si le décor est une salle. */
  porte?: number;
  /** Avec « salle » : pose les objets du début de partie de ce lieu, exactement où le joueur les trouve (equipementsDepart). */
  depart?: boolean;
  /** Objets posés (images de public/assets/) : x, y = le milieu du bas de l'objet, en cases. */
  objets?: { image: string; x: number; y: number; echelle?: number; miroir?: boolean; profondeur?: number }[];
  /**
   * Halos de couleur (x, y en cases) : « clignote » = part du temps où la lumière vacille (0 à 1) ; « id » + « allume: false » :
   * éteinte au début, allumée plus tard par l'étape « lueur ».
   */
  lueurs?: { id?: string; x: number; y: number; couleur: string; rayon: number; clignote?: number; allume?: boolean }[];
  /** Petits points qui montent ou tombent : étoiles, pluie, fumée, confettis (réglage libre). */
  etoiles?: number;
}

/** Un acteur au début d'une cinématique. */
export interface ActeurCineDef {
  /** « parrain », « patron » (sa tenue du moment), « npc:<id> » (un client), « image:<fichier> » (la limousine…). */
  qui: string;
  x: number;
  y: number;
  /** 1 = regarde à droite, -1 = à gauche. */
  face?: 1 | -1;
  /** Caché au début (la limousine pas encore arrivée…). */
  cache?: boolean;
  /** Pour « image: » : taille en cases (largeur) ; pour un personnage : échelle. */
  echelle?: number;
  /** Assis (client attablé) : image « assis » de sa planche, le bas des jambes caché. x, y = la place sur la chaise. */
  assis?: boolean;
  /** Pixels ajoutés à sa profondeur d'affichage (devant ou derrière un meuble). */
  profondeur?: number;
}

/** Une étape de cinématique : un seul verbe par étape (voir cinematiques.json → _aide). */
export type CineEtape = Record<string, unknown>;

/** Message du Parrain à l'arrivée dans un lieu (mêmes boîte et flèches que le tutoriel). */
export interface ArriveeDef {
  repliques: string[];
  /** Ce que la flèche montre dans la boutique : l'onglet (table, machine, deco, zones) et l'objet (id d'equipment.json). */
  montre?: { onglet: 'table' | 'machine' | 'deco' | 'zones'; objet?: string };
}

export interface CineDef {
  id: string;
  nom: string;
  /** Numéro du lieu où elle se joue (1 = nouvelle partie, 2 à 5 = après le déménagement vers ce lieu). */
  lieu: number;
  decor: string;
  acteurs: Record<string, ActeurCineDef>;
  etapes: CineEtape[];
  arrivee?: ArriveeDef;
}

export interface HistoireDef {
  accueil: {
    titre: string;
    sousTitre: string;
    /** Décor de l'accueil (un panorama), avec ses personnages et leur boucle (mêmes étapes qu'une cinématique, rejouées sans fin). */
    decor: string;
    acteurs: Record<string, ActeurCineDef>;
    etapes: CineEtape[];
    /** Musique discrète de l'accueil (même format que celle des lieux). */
    musique?: MusiqueDef;
  };
  decors: Record<string, DecorCineDef>;
  cines: Record<string, CineDef>;
}

/** Un palier d'amélioration d'un jeu (prix.json → niveauxJeux) : le premier palier fait passer du niveau 1 au niveau 2, etc. */
export interface PalierJeu {
  /** Prix : multiple du prix de base du jeu, pour chaque exemplaire posé. */
  prix: number;
  /** Gains en plus à ce niveau (0,5 = +50 %). */
  bonus: number;
}

/** Un palier d'amélioration d'un dealer (prix.json → niveauxDealers). */
export interface PalierDealer {
  /** Prix en dollars (× multPrix du lieu). */
  prix: number;
  /** Gains en plus de la table qu'il tient (0,25 = +25 %). */
  revenu: number;
}

export interface Paliers {
  /** Un exemplaire de plus d'un même jeu coûte tant de fois plus cher. */
  croissance: number;
  jeux: PalierJeu[];
  dealers: PalierDealer[];
  /** Prix en dollars (par exemplaire, avant multPrix du lieu) de chaque palier d'un jeu, à la place du calcul (null : calcul normal). */
  jeuxPerso: Record<string, (number | null)[]>;
}

export interface Content {
  statistiques: Record<StatId, { emoji: string; nom: string }>;
  /** Tutoriel de la cave (null : pas de tutoriel). */
  tutoriel: TutorielDef | null;
  /** Page d'accueil et cinématiques (cinematiques.json ; null : aucune). */
  histoire: HistoireDef | null;
  equipment: Record<string, EquipmentDef>;
  venues: Record<string, VenueDef>;
  staff: Record<string, StaffDef>;
  npcs: Record<string, NpcDef>;
  comportements: Record<string, ComportementDef>;
  texts: Texts;
  regles: Regles;
  cartes: Record<string, CarteDef>;
  traits: Record<string, TraitDef>;
  arbre: Record<string, NoeudDef>;
  /** Tenues du patron, de la première salle à la dernière (patron.json). */
  tenues: TenueDef[];
  /** Textes de fin du voyage (fin.json). */
  fin: FinDef;
  /** Les prix et les paliers d'amélioration (prix.json). */
  paliers: Paliers;
  /** Le magasin à gemmes (magasin.json). */
  magasin: MagasinDef;
  /** Les quêtes qui rapportent des gemmes (quetes.json). */
  quetes: QueteDef[];
  /** Spectacles des scènes et mariage (spectacles.json). */
  scene: SpectaclesContent;
  /** Problèmes détectés au chargement (affichés au créateur, jamais bloquants). */
  warnings: string[];
}

// ---------- Gemmes : magasin, pubs, quêtes ----------

/** Ce qu'un article du magasin fait (magasin.json). */
export type EffetArticle =
  /** Le temps passe « vitesse » fois plus vite pendant « secondes » secondes réelles. */
  | { type: 'accelerateur'; secondes: number; vitesse: number }
  /** Une somme d'argent : le revenu des « secondes » dernières secondes, mais au moins « minimumBail » fois le bail du lieu suivant. */
  | { type: 'argent'; secondes: number; minimumBail: number }
  /** Un paquet de cartes à ouvrir. */
  | { type: 'paquet' }
  /** Tous les employés gagnent un niveau pendant « secondes » secondes réelles. */
  | { type: 'buff-employes'; secondes: number }
  /** Toutes les tables et machines gagnent un niveau pendant « secondes » secondes réelles. */
  | { type: 'buff-equipements'; secondes: number };

export interface ArticleMagasin {
  id: string;
  nom: string;
  emoji: string;
  description: string;
  /** Prix en gemmes. */
  prix: number;
  effet: EffetArticle;
}

export interface MagasinDef {
  /** La pub rapporte « gemmes » gemmes ; « delai » secondes à attendre avant la pub suivante. */
  pub: { gemmes: number; delai: number };
  /** Changer les choix d'un paquet de cartes ou de traits : « gemmes » gemmes, ou une pub (au plus « pubsParChoix » fois par choix). */
  reroll: { gemmes: number; pubsParChoix: number };
  articles: ArticleMagasin[];
}

/** Ce qu'il faut faire pour finir une quête. */
export type ConditionQuete =
  /** Une statistique du voyage entier (tous les lieux additionnés) : expulsions, nbJackpots, reparations… */
  | { type: 'stat'; stat: string; valeur: number }
  /** Tous les clients d'un lieu rencontrés. */
  | { type: 'collection'; lieu: number }
  /** Tous les clients du jeu rencontrés. */
  | { type: 'collection-totale' }
  /** Poser en même temps « nombre » jeux : d'un genre (poker…), d'une catégorie (table, machine, deco) ou d'un objet précis. */
  | { type: 'equipements'; nombre: number; genre?: string; categorie?: string; id?: string }
  /** Un lieu atteint (numéro de 1 à 5). */
  | { type: 'lieu'; numero: number }
  | { type: 'etoiles'; valeur: number }
  /** Revenu à la seconde. */
  | { type: 'revenu'; valeur: number }
  | { type: 'cartes'; nombre: number }
  | { type: 'reputation'; valeur: number };

export interface QueteDef {
  id: string;
  nom: string;
  description: string;
  gemmes: number;
  condition: ConditionQuete;
}

/** Écran de fin (fin.json) : textes drôles selon les statistiques. */
export interface FinDef {
  /** Argent à gagner dans le dernier lieu pour terminer le voyage. */
  gain: number;
  titre: string;
  sousTitre: string;
  /**
   * Une phrase par statistique : « {n} » est remplacé par le nombre, « {autre} » par une autre statistique.
   * Statistiques en plus de celles de la partie : temps (secondes), collection, cartes, traits, reputation.
   * Une ligne dont la statistique vaut 0 n'est pas affichée.
   */
  lignes: { stat: string; texte: string; format?: 'argent' | 'duree' | 'nombre' }[];
  conclusion: string[];
  /** Titres honorifiques selon le style de jeu (le premier dont la condition est remplie). */
  titres: { si: string; min: number; texte: string }[];
}

// ---------- État de partie (sauvegardé tel quel en JSON) ----------

export interface PlacedEquipment {
  uid: number;
  defId: string;
  /** Coin haut-gauche de la forme, en petites cases. */
  x: number;
  y: number;
  rot: Rot;
  level: number;
  pile: number;
  prixPaye: number;
  /** Secondes de jeu depuis la dernière réparation (machines). */
  usure: number;
  panne: boolean;
  /** Avancement de la réparation en cours par le patron (0 à 1). */
  reparation: number;
  /** Secondes depuis lesquelles toutes les places sont prises (tables). */
  pleinDepuis: number;
}

/** vers-place : marche vers la table ; installe / leve : petite animation pour s'asseoir / se lever. */
/** « traine » : tricheur expulsé, traîné jusqu'à la porte par le videur ou le patron. */
/** flane : entré alors que tout est pris, il se balade près des jeux en attendant une place. */
/** court : il a gagné le jackpot et court partout. curieux : il va voir le jackpot de près. ko : évanoui par terre (grosse mise perdue). */
/** scene : il regarde un spectacle (ou un mariage), ou c'est lui qui se marie ; il garde sa place de jeu. */
export type ClientPhase = 'vers-place' | 'installe' | 'joue' | 'leve' | 'depart' | 'rale' | 'traine' | 'flane' | 'court' | 'curieux' | 'ko' | 'vers-pause' | 'pause' | 'boit' | 'scene';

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
  /** 0 = debout, 1 = assis, entre les deux = en train de s'asseoir ou de se lever. */
  sit: number;
  /** Verre à la main (reste : secondes avant qu'il soit vide ; un client servi le garde). */
  verre?: { type: Verre; reste: number };
  /** Secondes de jeu avant d'aller se chercher un verre. */
  envieBoire?: number;
  /** Parti se servir (phase « boit ») : le coin boisson, la case visée, où il en est. Sa place de jeu reste la sienne. */
  boit?: { uid: number; etape: 'sort' | 'va' | 'sert'; x: number; y: number; reste: number; vers: Cell };
  /** Retourne à sa place avec son verre (la table reste « complète »). */
  revient?: boolean;
  /** Un serveur lui a apporté un verre (bonus donné une seule fois). */
  servi?: boolean;
  /** A reçu un verre offert par le livreur. */
  offert?: boolean;
  /** Tricheur : occupe sa place sans payer. */
  triche: boolean;
  /** Avancement de l'expulsion par le patron (0 à 1). */
  expulsion: number;
  /** Plombier : a déjà réparé une machine pendant cette visite. */
  aRepare?: boolean;
  /** Tricheur : argent volé pas encore affiché. */
  vol?: number;
  /** Tricheur : total volé pendant sa visite (compteur au-dessus de sa tête). */
  volTotal?: number;
  /** Secondes de jeu avant sa grosse mise (absent : pas cette fois). */
  miseDans?: number;
  /** Jackpot gagné (il ramasse ses pièces) ou grosse mise perdue (il se lamente), puis il part. */
  fete?: { type: 'jackpot' | 'grosse-mise'; reste: number };
  /** Regarde ailleurs (vers le gagnant du jackpot) pendant quelques secondes. */
  regarde?: { x: number; reste: number };
  /** Gagnant du jackpot qui court autour de sa place (phase « court »). */
  course?: { x: number; y: number; reste: number; parle: number };
  /** Voisin qui va voir le jackpot de près puis revient à sa place (phase « curieux »). */
  curieux?: { etape: 'sort' | 'va' | 'regarde'; x: number; y: number; reste: number; vers: { x: number; y: number } };
  /** Ruiné par sa grosse mise : il sort lentement, raccompagné. */
  ruine?: boolean;
  /** Content : en se levant, il ira peut-être faire une pause avant de partir. */
  envie?: boolean;
  /**
   * Pause (tables et chaises, coin fumeur) : la place, le temps qui reste, et ce qu'il fait ensuite.
   * sortie : la petite case libre d'où il s'est installé.
   */
  pause?: { uid: number; index: number; reste: number; retour: 'depart' | 'flane'; sortie?: Cell };
  /**
   * Spectateur (public) ou marié, pendant un spectacle ou un mariage (phase « scene ») :
   * il sort de sa place (sort), marche jusqu'à sa case (va), puis attend en regardant le point « regarde ».
   * Invité d'un mariage : depuis sa case, il longe le rang jusqu'à sa chaise (siege) et s'assoit (glisse),
   * puis à la fin il se relève et revient sur sa case (releve) avant de repartir.
   */
  scene?: {
    role: 'public' | 'marie';
    etape: 'sort' | 'va' | 'glisse' | 'attend' | 'releve';
    x: number;
    y: number;
    reste: number;
    vers: Cell;
    regarde: { x: number; y: number };
    siege?: Cell;
  };
}

export interface StaffMember {
  uid: number;
  id: string;
  x: number;
  y: number;
  path: Cell[];
  /** Équipement visé : pile à ramasser (ramasseur) ou table servie (dealer). */
  targetUid: number | null;
  /** Dealer : la table que le joueur lui a donnée (absent : il choisit lui-même une table libre). */
  affecte?: number | null;
  timer: number;
  facing: 1 | -1;
  /** 0 = debout, 1 = assis (croupier à sa table). */
  sit: number;
  /** Dealer : son niveau acheté (1 par défaut ; chaque dealer a le sien). */
  niveau?: number;
  /** Serveur : verres qui restent sur son plateau. */
  plateau?: number;
  /** Videur : client qu'il traîne dehors. */
  escorte?: number | null;
}

/** Effet temporaire : mêmes codes que les cartes, pendant `reste` secondes. */
export interface EffetTemp {
  id: string;
  nom: string;
  icone: string;
  effets: Effet[];
  reste: number;
  duree: number;
  /** Bon (vert) ou mauvais (rouge) pour le joueur. */
  bon: boolean;
}

export interface DemandeEnCours {
  source: 'parrain';
  id: string;
  /** Secondes avant que le choix par défaut s'applique. */
  reste: number;
  duree: number;
}

/** Spectacle (sur une scène) ou mariage en cours. */
export interface SceneEnCours {
  type: 'spectacle' | 'mariage';
  /** Id du spectacle (spectacles.json), ou « mariage ». */
  id: string;
  /** La scène (ou la zone de mariage) : ni déplacée ni vendue pendant ce temps. */
  uid: number;
  /** Secondes écoulées depuis le début, et durée totale (mariage : jusqu'au « oui », puis la fête). */
  t: number;
  duree: number;
  /** Ce spectacle-ci rate (magicien maladroit, une fois sur deux). */
  rate: boolean;
  /** Numéro de cette représentation (0 = la première) : sert à varier les numéros. */
  numero: number;
  /**
   * Mariage : les deux mariés (ids des clients), l'étape, et le moment où l'étape a commencé.
   * Spectacle : « arrivee » tant que le patron court jusqu'à la scène (le temps ne compte pas encore).
   */
  maries?: [number, number];
  etape?: 'arrivee' | 'ceremonie' | 'fete';
  depuis?: number;
  /** Mariage : répliques déjà dites pendant la cérémonie. */
  dit?: number;
}

/** État de la mécanique du lieu (tous les champs servent selon le type). */
export interface MecaState {
  /** Fête : clients contents depuis la dernière fête. */
  jauge: number;
  /** Secondes avant le prochain passage (parrain). */
  timer: number;
  /** Secondes restantes de l'effet en cours (fête), 0 = rien en cours. */
  enCours: number;
  /** Faveur demandée en dernier. */
  dernier: string;
  /** Faveurs rendues depuis le dernier cadeau. */
  faveurs: number;
}

/** Progression permanente (gardée en déménageant). */
/** Bonus du magasin à gemmes (secondes réelles restantes ; 0 = pas actif). */
export interface Boosts {
  /** Temps accéléré. */
  temps: number;
  /** Vitesse du temps pendant ce bonus. */
  vitesse: number;
  /** Un niveau de plus pour tous les employés. */
  employes: number;
  /** Un niveau de plus pour toutes les tables et machines. */
  equipements: number;
}

export interface Meta {
  /** Gemmes : monnaie du magasin, gagnée avec les quêtes et les pubs (jamais achetée). */
  gemmes: number;
  /** Quêtes finies (la récompense attend d'être prise) ou prises. */
  quetes: Record<string, 'finie' | 'prise'>;
  /** Combien de pubs regardées en tout, et quand (secondes réelles, Date.now()/1000) la dernière. */
  pubs: { total: number; derniere: number };
  /** Changements du choix en cours faits avec une pub (limités) : cartes, traits. */
  rerolls: { pubsCartes: number; pubsTraits: number };
  /** Points de Réputation à dépenser. */
  reputation: number;
  reputationTotale: number;
  /** Niveau de chaque case de l'arbre de Réputation. */
  arbre: Record<string, number>;
  traits: string[];
  /** Traits proposés pour le prochain déménagement (choisir 1), ou null. */
  offreTraits: string[] | null;
  demenagements: number;
  /** Moment (s.time) de l'arrivée dans le lieu actuel. */
  arriveeLieu: number;
  /** Lieux quittés : durée passée et argent gagné. */
  historique: { lieu: string; duree: number; gagne: number }[];
  /** Statistiques additionnées des lieux quittés (pour l'écran de fin). */
  totaux: Record<string, number>;
  /** Fin du voyage atteinte (moment s.time), et écran de fin déjà montré. */
  fin: { temps: number; vue: boolean } | null;
  /** L'histoire du Parrain : cinématiques vues, message d'arrivée en cours (gardé d'un lieu à l'autre). */
  histoire: Histoire;
}

/** Ce que le joueur a vu de l'histoire (cinematiques.json). */
export interface Histoire {
  /** Cinématiques déjà jouées (ou passées). */
  vues: string[];
  /**
   * Cinématique à jouer maintenant. Fermer le jeu pendant qu'elle passe la fait compter comme vue :
   * au retour, on reprend juste après (message d'arrivée du Parrain).
   */
  cine: string | null;
  /** Message d'arrivée du Parrain en cours (juste après une cinématique), ou null. */
  arrivee: string | null;
}

/** Tutoriel en cours (sauvegardé : en rouvrant le jeu, on reprend à la même étape). */
export interface TutoState {
  /** Numéro de l'étape (ETAPES_TUTO). */
  etape: number;
  /** Argent gagné au début de l'étape (étape « dealer »). */
  depart: number;
  /** L'événement forcé de l'étape a eu lieu (gros gain, tricheur, client rare, jackpot, panne, paquet). */
  fait: boolean;
  /** Client ou objet visé par l'événement forcé (tricheur, client rare, machine en panne). */
  cible: number | null;
  /** Étape « client rare » : le menu Clients a été ouvert. */
  ouvert: boolean;
  /** Argent ramassé au début de l'étape (étape « ramasser »), cartes possédées (étape « cartes »). */
  repere: number;
  /** Secondes passées dans l'étape (le tricheur attend une place libre, mais pas trop longtemps). */
  t: number;
  /** Argent avancé par le Parrain pendant cette étape (au plus le prix de l'achat demandé). */
  avance: number;
  /** Petite phrase du Parrain en plus (« Je t'avance ça. »), jusqu'à l'étape suivante. */
  aparte: string | null;
}

/** Positions des personnages (x, y) : en cases du décor (32 px), avec virgules. */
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
  player: { x: number; y: number };
  /** Petit délai entre deux ramassages automatiques du patron. */
  playerCollectTimer: number;
  /** Ce que fait le patron en ce moment (réparer, expulser), pour l'affichage. */
  /** Le patron s'est évanoui (jackpot) : par terre jusqu'à ce que le joueur le fasse bouger. */
  patronKO?: boolean;
  /** Jackpot : le patron hurle puis s'évanouit (secondes restantes) ; le joueur ne le contrôle plus pendant ce temps. */
  patronJackpot?: { reste: number };
  /** La fenêtre « Tu peux déménager ! » a déjà été montrée dans ce lieu. */
  demenagementPropose?: boolean;
  /** Le patron court de joie (grosse mise) : le joueur ne le dirige plus pendant ce temps. */
  patronCourse?: { reste: number; path: Cell[]; parle: number; machine: boolean; facing: 1 | -1 };
  patronAction: { type: 'reparer' | 'expulser'; progress: number } | null;
  /** Le patron traîne ce client (tricheur) dehors : il ne se commande plus en attendant. */
  patronEscorte?: number | null;
  nextUid: number;
  spawnTimer: number;
  /** Clients déjà vus (début de la collection). */
  seen: Record<string, number>;
  /** Cartes bonus choisies dans ce lieu. */
  cartes: string[];
  /** Cartes proposées en ce moment (choisir 1), ou null. */
  offreCartes: string[] | null;
  /** Choix de cartes gagnés mais pas encore proposés (si plusieurs paliers d'un coup). */
  cartesEnAttente: number;
  /** Nombre de paliers de cartes déjà atteints dans ce lieu. */
  paliersAtteints: number;
  /** Secondes avant chaque visite régulière (cartes « Car de retraités », « Baleine apprivoisée »). */
  visites: Record<string, number>;
  /** Clients qui vont arriver à la suite (visites). « * » = un client du lieu au hasard. */
  fileArrivees: string[];
  /** Effets temporaires en cours (fête, faveur, spectacle…). */
  effets: EffetTemp[];
  /** Demande en attente de réponse (faveur du parrain), ou null. */
  demande: DemandeEnCours | null;
  /** Dernière réponse (affichée quelques secondes). */
  reponse: { titre: string; texte: string; reste: number } | null;
  /** État de la mécanique du lieu. */
  meca: MecaState;
  /** Spectacle ou mariage en cours, ou null. */
  scene: SceneEnCours | null;
  /** Heure de pointe : secondes avant la prochaine (`prochaine`), ou secondes restantes de celle en cours (`reste` > 0). */
  pointe: { prochaine: number; reste: number };
  /** Secondes de repos avant le prochain spectacle, le prochain mariage. */
  repos: { spectacle: number; mariage: number };
  /** Spectacles déjà donnés, par spectacle (le magicien rate une fois sur deux). */
  sceneCompte: Record<string, number>;
  /**
   * Mariage : le patron marche jusqu'au pupitre (puis se place pile derrière, « fin ») et célèbre ;
   * le joueur ne le dirige plus pendant ce temps.
   */
  patronMariage?: { path: Cell[]; facing: 1 | -1; fin?: { x: number; y: number } };
  /** Spectacle : le patron court voir la scène ; le joueur le reprend en main dès que le spectacle commence. */
  patronSpectacle?: { path: Cell[]; facing: 1 | -1 };
  /** Ce qui se garde d'un lieu à l'autre. */
  meta: Meta;
  /** Bonus du magasin à gemmes en cours : secondes RÉELLES restantes (le temps ne compte pas pendant l'absence). */
  boosts: Boosts;
  /** Tutoriel de la cave en cours (absent ou null : pas de tutoriel, ou il est fini). */
  tuto?: TutoState | null;
  stats: {
    totalEarned: number;
    manualCollected: number;
    staffCollected: number;
    incomeRate: number;
    /** Argent ramassé par les caissiers, moyenne récente ($/s) : sert aux gains hors ligne. */
    ramassageCaissiers: number;
    clientsServed: number;
    clientsComplained: number;
    patronDealTime: number;
    reparations: number;
    boissons: number;
    expulsions: number;
    /** Argent volé par les tricheurs. */
    vole: number;
    /** Argent payé en jackpots / gagné en grosses mises. */
    jackpots: number;
    nbJackpots: number;
    grossesMises: number;
    nbGrossesMises: number;
    /** Mécaniques des lieux. */
    fetes: number;
    faveurs: number;
    refus: number;
    spectacles: number;
    mariages: number;
    pourboires: number;
  };
}

// ---------- Événements émis par la simulation (pour l'affichage) ----------

export type PrioBulle = 0 | 1 | 2 | 3;

export type SimEvent =
  /**
   * prio : importance du message quand il y a trop de bulles à l'écran (0 = jackpot / gros gain, 1 = expulsion,
   * 2 = attente de croupier ou machine en panne, 3 = tout le reste, par défaut). Voir dialogues.ts.
   */
  | { type: 'say'; clientId: number; text: string; mood: 'normal' | 'colere'; prio?: PrioBulle }
  | { type: 'client-arrive'; clientId: number }
  /** Premier passage de ce client : il rejoint la collection. */
  | { type: 'nouveau-client'; npcId: string }
  | { type: 'client-part'; clientId: number }
  /** by : 'patron' ou l'uid de l'employé. */
  | { type: 'collect'; uid: number; amount: number; by: 'patron' | number }
  | { type: 'pile-full'; uid: number }
  | { type: 'zone'; zoneId: string }
  | { type: 'carte-offre' }
  | { type: 'carte'; carteId: string }
  /** Argent gagné d'un coup (bonus), affiché au-dessus du patron. */
  | { type: 'bonus'; amount: number; texte: string }
  | { type: 'panne'; uid: number }
  /** by : 'patron', l'uid de l'employé, ou 'client' (un client bricoleur). */
  | { type: 'repare'; uid: number; by: 'patron' | 'client' | number }
  | { type: 'servi'; clientId: number; by: 'client' | number }
  | { type: 'expulse'; clientId: number; by: 'patron' | number }
  /** Un tricheur a volé cette somme (affichage). */
  | { type: 'vol'; clientId: number; amount: number }
  /** Un client gagne le jackpot : le casino paie amount (jamais plus que l'argent du joueur). cri : ce que hurle le patron. */
  | { type: 'jackpot'; clientId: number; uid: number; amount: number; montant: number; machine: boolean; cri: string }
  /** Un client mise énormément et perd : le casino gagne amount. */
  | { type: 'grosse-mise'; clientId: number; uid: number; amount: number }
  /** Le patron parle (bulle au-dessus de lui). */
  | { type: 'patron-dit'; text: string; mood: 'normal' | 'colere' }
  /** Mécanique du lieu : début ou fin (fête), passage du parrain, cadeau. */
  | { type: 'meca'; quoi: 'debut' | 'fin' | 'parrain' | 'cadeau'; texte: string }
  /** Spectacle ou mariage : début, fin, « oui » des mariés (confettis), mariage annulé. */
  | { type: 'scene'; quoi: 'debut' | 'fin' | 'oui' | 'annule'; texte: string; uid: number }
  /** Quelqu'un parle sur scène : l'artiste (clientId absent) ou le patron qui marie. */
  | { type: 'scene-dit'; text: string; qui: 'artiste' | 'patron' }
  /** Une demande attend une réponse (faveur du parrain). */
  | { type: 'demande' }
  /** Réponse donnée à une demande (texte du résultat). */
  | { type: 'reponse'; titre: string; texte: string; bon: boolean }
  /** Pourboire laissé par un client. */
  | { type: 'pourboire'; clientId: number; amount: number }
  /** La fin du voyage est atteinte. */
  | { type: 'fin' }
  /** Tutoriel : étape suivante, argent avancé par le Parrain, tutoriel terminé (ou passé). */
  | { type: 'tuto'; quoi: 'etape' | 'avance' | 'fin'; amount?: number }
  | { type: 'layout' };
