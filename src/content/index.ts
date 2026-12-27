// Charge tout le contenu. Chaque dossier src/content/npcs/<id>/ est détecté automatiquement :
// il suffit d'y mettre un npc.json (et un sprite.png) pour ajouter un client.
import { buildContent, type RawNpc } from '../sim/content.ts';
import type { Content } from '../sim/types.ts';
import equipment from './equipment.json';
import venues from './venues.json';
import staff from './staff.json';
import texts from './texts.json';
import comportements from './comportements.json';
import regles from './regles.json';
import cartes from './cards.json';
import traits from './traits.json';
import arbre from './reputation.json';
import patron from './patron.json';
import fin from './fin.json';
import statistiques from './statistiques.json';
import spectacles from './spectacles.json';
import tutoriel from './tutoriel.json';
import histoire from './cinematiques.json';
import magasin from './magasin.json';
import quetes from './quetes.json';
import prix from './prix.json';

// Chargés en texte brut : une faute de frappe dans un npc.json donne un message clair au lieu de tout casser.
const npcJson = import.meta.glob('./npcs/*/npc.json', { eager: true, query: '?raw', import: 'default' }) as Record<string, string>;
const npcSprites = import.meta.glob('./npcs/*/sprite.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

function folderOf(path: string): string {
  return path.split('/')[2] ?? path;
}

export function loadContent(): Content {
  const sprites = new Map(Object.entries(npcSprites).map(([p, url]) => [folderOf(p), url]));
  const parseErrors: string[] = [];
  const npcs: RawNpc[] = [];
  for (const [p, text] of Object.entries(npcJson)) {
    const folder = folderOf(p);
    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch (e) {
      parseErrors.push(`Client « ${folder} » : npc.json contient une erreur de syntaxe (${(e as Error).message}). Client ignoré.`);
      continue;
    }
    const spriteUrl = sprites.get(folder);
    npcs.push(spriteUrl ? { folder, json, spriteUrl } : { folder, json });
  }
  const content = buildContent({ equipment, venues, staff, texts, comportements, regles, cartes, traits, arbre, patron, fin, statistiques, spectacles, tutoriel, histoire, magasin, quetes, prix, npcs });
  content.warnings.unshift(...parseErrors);
  return content;
}
