// Charge le contenu du jeu depuis les fichiers (sans Vite), pour les outils en ligne de commande.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildContent, type RawNpc } from '../../src/sim/content.ts';
import type { Content } from '../../src/sim/types.ts';

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'src', 'content');
const json = (f: string): unknown => JSON.parse(readFileSync(join(dir, f), 'utf8'));

export function loadContentFromDisk(): Content {
  const npcs: RawNpc[] = [];
  for (const d of readdirSync(join(dir, 'npcs'), { withFileTypes: true })) {
    const f = join(dir, 'npcs', d.name, 'npc.json');
    if (!d.isDirectory() || !existsSync(f)) continue;
    try {
      const json = JSON.parse(readFileSync(f, 'utf8')) as unknown;
      const png = join(dir, 'npcs', d.name, 'sprite.png');
      npcs.push(existsSync(png) ? { folder: d.name, json, spriteUrl: png } : { folder: d.name, json });
    } catch {
      // un client illisible est ignoré (le jeu affiche le message)
    }
  }
  return buildContent({
    equipment: json('equipment.json'),
    venues: json('venues.json'),
    staff: json('staff.json'),
    texts: json('texts.json'),
    comportements: json('comportements.json'),
    regles: json('regles.json'),
    cartes: json('cards.json'),
    traits: json('traits.json'),
    arbre: json('reputation.json'),
    patron: json('patron.json'),
    fin: json('fin.json'),
    statistiques: json('statistiques.json'),
    spectacles: json('spectacles.json'),
    tutoriel: json('tutoriel.json'),
    prix: json('prix.json'),
    npcs,
  });
}
