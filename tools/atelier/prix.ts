// Atelier, onglet « Prix » : le format de src/content/prix.json (validation et écriture soignée).
// Pas de Node ici : l'atelier (navigateur) et le serveur de l'atelier s'en servent tous les deux.

export interface PrixLieu {
  /** Argent minimum pour déménager VERS ce lieu. */
  bail: number;
  /** Les prix des jeux et des employés sont multipliés par ce nombre dans ce lieu. */
  multPrix: number;
}

export interface PrixEmploye {
  prix: number;
  multPrixEmbauche: number;
  /** Absent : pas de limite (dealers : un par table). */
  max?: number;
}

export interface PalierJeuPrix {
  /** Multiple du prix de base du jeu, pour chaque exemplaire posé. */
  prix: number;
  /** Gains en plus (0,5 = +50 %). */
  bonus: number;
}

export interface PalierDealerPrix {
  prix: number;
  revenu: number;
}

export interface PrixData {
  _aide?: string;
  croissance: number;
  lieux: Record<string, PrixLieu>;
  equipements: Record<string, number>;
  employes: Record<string, PrixEmploye>;
  niveauxJeux: PalierJeuPrix[];
  niveauxDealers: PalierDealerPrix[];
  niveauxJeuxPerso: Record<string, (number | null)[]>;
}

/** Ce que l'atelier connaît du jeu : les identifiants qui doivent avoir un prix. */
export interface PrixConnu {
  equipements: string[];
  lieux: string[];
  employes: string[];
}

const nombre = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const objet = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Vérifie les prix reçus ; renvoie les erreurs, en français (vide = tout est bon). */
export function validerPrix(data: unknown, connu: PrixConnu): string[] {
  const err: string[] = [];
  if (!objet(data)) return ['Les prix sont illisibles.'];
  if (!(nombre(data['croissance']) && data['croissance'] >= 1)) err.push('« Croissance » : un nombre d’au moins 1 (1,15 = +15 % par exemplaire posé).');
  const lieux = objet(data['lieux']) ? data['lieux'] : {};
  for (const id of connu.lieux) {
    const l = lieux[id];
    if (!objet(l) || !nombre(l['bail']) || !nombre(l['multPrix'])) err.push(`Lieu « ${id} » : il faut un bail et un multiplicateur de prix (des nombres, 0 ou plus).`);
  }
  const eq = objet(data['equipements']) ? data['equipements'] : {};
  for (const id of connu.equipements) if (!nombre(eq[id])) err.push(`Jeu « ${id} » : il faut un prix (un nombre, 0 ou plus).`);
  const emp = objet(data['employes']) ? data['employes'] : {};
  for (const id of connu.employes) {
    const e = emp[id];
    if (!objet(e) || !nombre(e['prix']) || !nombre(e['multPrixEmbauche'])) err.push(`Employé « ${id} » : il faut un prix et un multiplicateur d’embauche.`);
    else if (e['max'] !== undefined && !(nombre(e['max']) && e['max'] >= 1)) err.push(`Employé « ${id} » : le nombre maximum doit être 1 ou plus (ou vide).`);
  }
  if (!Array.isArray(data['niveauxJeux'])) err.push('Les niveaux des jeux sont illisibles.');
  else
    data['niveauxJeux'].forEach((n, i) => {
      if (!objet(n) || !nombre(n['prix']) || !nombre(n['bonus'])) err.push(`Niveau ${i + 2} des jeux : il faut un prix et un bonus (des nombres, 0 ou plus).`);
    });
  if (!Array.isArray(data['niveauxDealers'])) err.push('Les niveaux des dealers sont illisibles.');
  else
    data['niveauxDealers'].forEach((n, i) => {
      if (!objet(n) || !nombre(n['prix']) || !nombre(n['revenu'])) err.push(`Niveau ${i + 2} des dealers : il faut un prix et un revenu (des nombres, 0 ou plus).`);
    });
  const perso = objet(data['niveauxJeuxPerso']) ? data['niveauxJeuxPerso'] : {};
  for (const [id, liste] of Object.entries(perso)) {
    if (!connu.equipements.includes(id)) err.push(`Prix particuliers : « ${id} » n’est pas un jeu du jeu.`);
    else if (!Array.isArray(liste) || liste.some((v) => v !== null && !nombre(v))) err.push(`Prix particuliers de « ${id} » : des nombres, ou rien pour le calcul normal.`);
  }
  return err;
}

const c = (v: unknown): string => JSON.stringify(v, null, 1).replace(/\n\s*/g, ' ').replace(/\{ /g, '{').replace(/ \}/g, '}').replace(/\[ /g, '[').replace(/ \]/g, ']');

/**
 * Le texte de prix.json : une ligne par jeu, par lieu, par employé, par niveau (facile à lire et à comparer).
 * Les clés sont écrites dans l'ordre de `ordre` (l'ordre des fichiers du jeu), les autres à la suite.
 */
export function formaterPrix(data: PrixData, ordre: PrixConnu): string {
  const trier = <T,>(o: Record<string, T>, ids: string[]): [string, T][] => {
    const vus = new Set(ids);
    return [...ids.filter((id) => id in o).map((id) => [id, o[id]!] as [string, T]), ...Object.entries(o).filter(([id]) => !vus.has(id))];
  };
  const out: string[] = ['{'];
  if (data._aide) out.push(`  "_aide": ${JSON.stringify(data._aide)},`);
  out.push(`  "croissance": ${JSON.stringify(data.croissance)},`);
  const bloc = <T,>(nom: string, o: Record<string, T>, ids: string[], fin = false) => {
    const lignes = trier(o, ids);
    if (!lignes.length) {
      out.push(`  "${nom}": {}${fin ? '' : ','}`);
      return;
    }
    out.push(`  "${nom}": {`);
    lignes.forEach(([k, v], i) => out.push(`    ${JSON.stringify(k)}: ${c(v)}${i < lignes.length - 1 ? ',' : ''}`));
    out.push(`  }${fin ? '' : ','}`);
  };
  const liste = <T,>(nom: string, l: T[]) => {
    out.push(`  "${nom}": [`);
    l.forEach((v, i) => out.push(`    ${c(v)}${i < l.length - 1 ? ',' : ''}`));
    out.push('  ],');
  };
  bloc('lieux', data.lieux, ordre.lieux);
  bloc('equipements', data.equipements, ordre.equipements);
  bloc(
    'employes',
    Object.fromEntries(Object.entries(data.employes).map(([id, e]) => [id, e.max === undefined ? { prix: e.prix, multPrixEmbauche: e.multPrixEmbauche } : e])),
    ordre.employes,
  );
  liste('niveauxJeux', data.niveauxJeux);
  liste('niveauxDealers', data.niveauxDealers);
  bloc('niveauxJeuxPerso', data.niveauxJeuxPerso, ordre.equipements, true);
  out.push('}');
  return out.join('\n') + '\n';
}

/** Les prix tels que le jeu les lit, avec des valeurs propres (arrondis, sans les prix particuliers vides). */
export function nettoyerPrix(data: PrixData): PrixData {
  const arrondi = (v: number, d = 6) => Math.round(v * 10 ** d) / 10 ** d;
  const perso: Record<string, (number | null)[]> = {};
  for (const [id, l] of Object.entries(data.niveauxJeuxPerso)) {
    const liste = l.slice(0, data.niveauxJeux.length).map((v) => (v === null ? null : Math.round(v)));
    while (liste.length && liste[liste.length - 1] === null) liste.pop();
    if (liste.length) perso[id] = liste;
  }
  return {
    ...(data._aide ? { _aide: data._aide } : {}),
    croissance: arrondi(data.croissance),
    lieux: Object.fromEntries(Object.entries(data.lieux).map(([id, l]) => [id, { bail: Math.round(l.bail), multPrix: arrondi(l.multPrix) }])),
    equipements: Object.fromEntries(Object.entries(data.equipements).map(([id, p]) => [id, Math.round(p)])),
    employes: Object.fromEntries(
      Object.entries(data.employes).map(([id, e]) => [id, { prix: Math.round(e.prix), multPrixEmbauche: arrondi(e.multPrixEmbauche), ...(e.max !== undefined ? { max: Math.floor(e.max) } : {}) }]),
    ),
    niveauxJeux: data.niveauxJeux.map((n) => ({ prix: arrondi(n.prix), bonus: arrondi(n.bonus) })),
    niveauxDealers: data.niveauxDealers.map((n) => ({ prix: Math.round(n.prix), revenu: arrondi(n.revenu) })),
    niveauxJeuxPerso: perso,
  };
}
