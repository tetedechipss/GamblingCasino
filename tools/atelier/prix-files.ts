// Atelier, onglet « Prix » : lecture et écriture de src/content/prix.json sur le disque. Node uniquement.
import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { formaterPrix, nettoyerPrix, validerPrix, type PrixConnu, type PrixData } from './prix.ts';

const FICHIER = join('src', 'content', 'prix.json');

const lire = (root: string, f: string): unknown => JSON.parse(readFileSync(join(root, 'src', 'content', f), 'utf8'));

/** Les identifiants des jeux, des lieux et des employés, dans l'ordre des fichiers du jeu. */
export function idsConnus(root: string): PrixConnu {
  const ids = (f: string) => (lire(root, f) as { id: string }[]).map((x) => x.id);
  return { equipements: ids('equipment.json'), lieux: ids('venues.json'), employes: ids('staff.json') };
}

export function lirePrix(root: string): PrixData {
  return JSON.parse(readFileSync(join(root, FICHIER), 'utf8')) as PrixData;
}

export type ResultatPrix = { ok: true } | { ok: false; erreurs: string[] };

/** Vérifie puis écrit prix.json (l'ancien est remplacé d'un coup : jamais un fichier à moitié écrit). */
export function ecrirePrix(root: string, payload: unknown): ResultatPrix {
  const connu = idsConnus(root);
  const erreurs = validerPrix(payload, connu);
  if (erreurs.length) return { ok: false, erreurs };
  let actuel: PrixData | null = null;
  try {
    actuel = lirePrix(root);
  } catch {
    // premier enregistrement : pas de texte d'aide à garder
  }
  const donnees = nettoyerPrix({ ...(payload as PrixData), ...(actuel?._aide ? { _aide: actuel._aide } : {}) });
  const chemin = join(root, FICHIER);
  const tmp = `${chemin}.tmp`;
  writeFileSync(tmp, formaterPrix(donnees, connu), 'utf8');
  renameSync(tmp, chemin);
  return { ok: true };
}
