// Atelier PNJ : lecture et écriture des dossiers de clients (src/content/npcs/<id>/) sur le disque.
// Node uniquement. Utilisé par le serveur de l'atelier (plugin.ts) et par les tests.
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { validateNpc } from '../../src/sim/content.ts';

export const NPC_DIR = join('src', 'content', 'npcs');

/** Identifiant valide : minuscules, chiffres et tirets (c'est aussi le nom du dossier). */
export const ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export interface NpcEntry {
  id: string;
  /** Contenu de npc.json, ou null s'il est illisible. */
  json: Record<string, unknown> | null;
  erreur?: string;
  /** sprite.png en data URL (absent si pas d'image). */
  sprite?: string;
}

export function listNpcs(root: string): NpcEntry[] {
  const dir = join(root, NPC_DIR);
  if (!existsSync(dir)) return [];
  const out: NpcEntry[] = [];
  for (const d of readdirSync(dir, { withFileTypes: true })) {
    if (!d.isDirectory()) continue;
    const entry: NpcEntry = { id: d.name, json: null };
    const jsonFile = join(dir, d.name, 'npc.json');
    if (!existsSync(jsonFile)) entry.erreur = 'npc.json manquant';
    else
      try {
        const j = JSON.parse(readFileSync(jsonFile, 'utf8')) as unknown;
        if (typeof j === 'object' && j !== null && !Array.isArray(j)) entry.json = j as Record<string, unknown>;
        else entry.erreur = "npc.json n'est pas un objet JSON";
      } catch (e) {
        entry.erreur = `npc.json contient une erreur de syntaxe (${(e as Error).message})`;
      }
    const png = join(dir, d.name, 'sprite.png');
    if (existsSync(png)) entry.sprite = `data:image/png;base64,${readFileSync(png).toString('base64')}`;
    out.push(entry);
  }
  return out.sort((a, b) => a.id.localeCompare(b.id));
}

/** Largeur et hauteur d'un PNG, ou null si ce n'en est pas un. */
export function pngSize(bytes: Uint8Array): { w: number; h: number } | null {
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (bytes.length < 24 || sig.some((b, i) => bytes[i] !== b)) return null;
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (String.fromCharCode(...bytes.subarray(12, 16)) !== 'IHDR') return null;
  return { w: v.getUint32(16), h: v.getUint32(20) };
}

export interface SavePayload {
  id: string;
  /** true = création (le dossier ne doit pas exister), false = modification. */
  nouveau: boolean;
  json: unknown;
  /** Image PNG en base64 (sans le préfixe data:). Absente = garder l'image actuelle. */
  png?: string;
}

export interface Known {
  jeux: string[];
  comportements: string[];
}

export type SaveResult = { ok: true; dossier: string } | { ok: false; erreurs: string[] };

/** Ordre des champs dans npc.json (plus facile à relire à la main). */
const KEY_ORDER = [
  'id',
  'nom',
  'description',
  'rarete',
  'lieux',
  'lieuMin',
  'qualiteMin',
  'poids',
  'budget',
  'generosite',
  'patience',
  'vitesse',
  'jeuxPreferes',
  'jeuxExclusifs',
  'comportement',
  'cinematique',
  'boit',
  'marie',
  'grosseMise',
  'repliques',
  'apparence',
];

/** JSON lisible : une ligne par champ, listes et petits objets sur une seule ligne quand ils tiennent. */
export function formatNpcJson(obj: Record<string, unknown>): string {
  const ordered: Record<string, unknown> = {};
  for (const k of KEY_ORDER) if (k in obj && obj[k] !== undefined) ordered[k] = obj[k];
  for (const k of Object.keys(obj)) if (!(k in ordered) && obj[k] !== undefined) ordered[k] = obj[k];
  return pretty(ordered, '', true) + '\n';
}

function oneLine(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(oneLine).join(', ')}]`;
  if (typeof v === 'object' && v !== null)
    return `{ ${Object.entries(v)
      .filter(([, x]) => x !== undefined)
      .map(([k, x]) => `${JSON.stringify(k)}: ${oneLine(x)}`)
      .join(', ')} }`;
  return JSON.stringify(v);
}

function pretty(v: unknown, indent: string, root = false): string {
  if (typeof v !== 'object' || v === null) return JSON.stringify(v);
  const flat = oneLine(v);
  if (!root && indent.length + flat.length <= 110) return flat;
  const inner = indent + '  ';
  if (Array.isArray(v)) return `[\n${v.map((x) => inner + pretty(x, inner)).join(',\n')}\n${indent}]`;
  const lines = Object.entries(v)
    .filter(([, x]) => x !== undefined)
    .map(([k, x]) => `${inner}${JSON.stringify(k)}: ${pretty(x, inner)}`);
  return `{\n${lines.join(',\n')}\n${indent}}`;
}

/** Supprime un client : son dossier est déplacé dans « .corbeille-atelier » (à la racine du projet), pas détruit. */
export function supprimerNpc(root: string, id: unknown): SaveResult {
  if (typeof id !== 'string' || !ID_PATTERN.test(id) || id.length > 60) return { ok: false, erreurs: ['Identifiant de client invalide.'] };
  const dir = join(root, NPC_DIR, id);
  if (!existsSync(dir)) return { ok: false, erreurs: [`Le client « ${id} » n'existe pas.`] };
  const corbeille = join(root, '.corbeille-atelier');
  mkdirSync(corbeille, { recursive: true });
  renameSync(dir, join(corbeille, `${id}-${Date.now()}`));
  return { ok: true, dossier: '.corbeille-atelier/' };
}

export function saveNpc(root: string, p: SavePayload, known: Known): SaveResult {
  const erreurs: string[] = [];
  const id = typeof p.id === 'string' ? p.id : '';
  if (!ID_PATTERN.test(id) || id.length > 60)
    return { ok: false, erreurs: ["L'identifiant doit contenir seulement des minuscules sans accents, des chiffres et des tirets (ex. : mamie-jackpot)."] };
  const dir = join(root, NPC_DIR, id);
  const exists = existsSync(dir);
  if (p.nouveau && exists) return { ok: false, erreurs: [`Un client « ${id} » existe déjà. Choisis un autre identifiant.`] };
  if (!p.nouveau && !exists) return { ok: false, erreurs: [`Le client « ${id} » n'existe pas (dossier introuvable).`] };

  const json = p.json;
  if (typeof json !== 'object' || json === null || Array.isArray(json)) return { ok: false, erreurs: ['Données du client illisibles.'] };
  const check = validateNpc({ folder: id, json });
  erreurs.push(...check.errors);
  const j = json as Record<string, unknown>;
  const jeux = Array.isArray(j['jeuxPreferes']) ? (j['jeuxPreferes'] as unknown[]) : [];
  for (const g of jeux) if (typeof g === 'string' && !known.jeux.includes(g)) erreurs.push(`Jeu inconnu : « ${g} ».`);
  if (typeof j['comportement'] === 'string' && !known.comportements.includes(j['comportement']))
    erreurs.push(`Comportement inconnu : « ${j['comportement']} ».`);

  let png: Buffer | null = null;
  if (p.png !== undefined) {
    png = Buffer.from(String(p.png), 'base64');
    const size = pngSize(png);
    if (!size) erreurs.push("L'image n'est pas un PNG valide.");
    else if (!((size.w === 32 && size.h === 32) || (size.w === 128 && size.h === 96)))
      erreurs.push(`L'image fait ${size.w}×${size.h} : il faut 32×32 (simple) ou 128×96 (planche).`);
  }
  if (erreurs.length) return { ok: false, erreurs };

  mkdirSync(dir, { recursive: true });
  // Écrit d'abord dans un fichier temporaire puis renomme : jamais de fichier à moitié écrit.
  const write = (name: string, data: string | Buffer) => {
    const tmp = join(dir, `.${name}.tmp`);
    writeFileSync(tmp, data);
    renameSync(tmp, join(dir, name));
  };
  if (png) write('sprite.png', png);
  write('npc.json', formatNpcJson(j));
  return { ok: true, dossier: `${NPC_DIR.replaceAll('\\', '/')}/${id}/` };
}
