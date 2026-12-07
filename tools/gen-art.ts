// Génère les images provisoires du jeu.
// Usage : npm run art            → crée seulement les images manquantes
//         npm run art -- --force → recrée tout (écrase vos images !)
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pix } from './art/pixels.ts';
import { drawSheet, drawSingle, type CharSpec } from './art/characters.ts';
import * as P from './art/props.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const force = process.argv.includes('--force');
let written = 0;
let skipped = 0;

function out(rel: string, make: () => Pix): void {
  const file = join(root, rel);
  if (existsSync(file) && !force) {
    skipped++;
    return;
  }
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, make().toPNG());
  written++;
}

const A = 'public/assets';

// Décor
out(`${A}/tiles/floor_0.png`, () => P.floorTile(0));
out(`${A}/tiles/floor_1.png`, () => P.floorTile(1));
out(`${A}/tiles/floor_2.png`, () => P.floorTile(2));
out(`${A}/tiles/wall_brick.png`, P.brickWall);
out(`${A}/tiles/wall_top.png`, P.wallTop);
out(`${A}/tiles/wall_top_edge.png`, P.wallTopEdge);
out(`${A}/tiles/doorway.png`, P.doorway);
out(`${A}/tiles/pipe_h.png`, P.pipeH);
out(`${A}/tiles/pipe_v.png`, P.pipeV);
out(`${A}/tiles/bulb.png`, P.bulb);
out(`${A}/fx/shadow.png`, P.shadow);
out(`${A}/tiles/rock.png`, P.rockTile);
out(`${A}/tiles/dealer_mat.png`, P.dealerMat);
out(`${A}/tiles/sale_sign.png`, P.saleSign);
out(`${A}/equipment/stool.png`, P.stool);

// Équipements
out(`${A}/equipment/blackjack.png`, P.blackjack);
out(`${A}/equipment/roulette.png`, P.roulette);
out(`${A}/equipment/machine-a-sous_0.png`, P.slotFront);
out(`${A}/equipment/machine-a-sous_1.png`, P.slotSide);
out(`${A}/equipment/machine-a-sous_2.png`, P.slotBack);
out(`${A}/equipment/machine-a-sous_3.png`, () => {
  const side = P.slotSide();
  const flipped = new Pix(side.w, side.h);
  flipped.blit(side, 0, 0, true);
  return flipped;
});

// Argent
out(`${A}/fx/coin.png`, P.coin);
out(`${A}/fx/pile_1.png`, () => P.pile(1));
out(`${A}/fx/pile_2.png`, () => P.pile(2));
out(`${A}/fx/pile_3.png`, () => P.pile(3));

// Personnages fixes
const patron: CharSpec = {
  peau: '#f0c8a0', cheveux: '#1a1418', coiffure: 'gomina', haut: '#6a3aa0', bas: '#3a2058',
  lunettes: 'soleil', collier: '#f8d870',
};
const caissier: CharSpec = {
  peau: '#c89070', cheveux: '#3a2418', coiffure: 'court', haut: '#e8e4dc', bas: '#2a2a34',
  chapeau: 'visiere', chapeauCouleur: '#2a9a5a', cravate: '#1a1a1a',
};
const croupier: CharSpec = {
  peau: '#e8b890', cheveux: '#2a1a14', coiffure: 'gomina', haut: '#a82a3a', bas: '#1a1a22',
  cravate: '#111111',
};
const fallback: CharSpec = {
  peau: '#9a96a8', coiffure: 'chauve', haut: '#6a6678', bas: '#4a4658', pointInterrogation: true,
};
out(`${A}/characters/patron.png`, () => drawSheet(patron));
out(`${A}/characters/caissier.png`, () => drawSheet(caissier));
out(`${A}/characters/croupier.png`, () => drawSheet(croupier));
out(`${A}/characters/fallback.png`, () => drawSingle(fallback));

// Clients (un dossier par client). Deux en planche complète, deux en image simple.
const N = 'src/content/npcs';
out(`${N}/mamie-jackpot/sprite.png`, () =>
  drawSheet({
    peau: '#f2cfb0', cheveux: '#d8d8e0', coiffure: 'chignon', haut: '#8a4aa8', bas: '#5a3a6a',
    lunettes: 'rondes', collier: '#ffffff', accessoire: 'sac',
  }),
);
out(`${N}/gege-le-pigeon/sprite.png`, () =>
  drawSheet({ peau: '#8a90a8', coiffure: 'chauve', haut: '#c8a060', bas: '#4a4a5a', tete: 'pigeon' }),
);
out(`${N}/stagiaire-comptable/sprite.png`, () =>
  drawSingle({
    peau: '#f0c8a0', cheveux: '#6a4428', coiffure: 'court', haut: '#f4f4f8', bas: '#3a4458',
    lunettes: 'rondes', cravate: '#2f62c4', accessoire: 'calculatrice',
  }),
);
out(`${N}/moine-decomplexe/sprite.png`, () =>
  drawSingle({
    peau: '#e0b088', cheveux: '#5a3a22', coiffure: 'tonsure', haut: '#7a5232', bas: '#5a3a22',
    robe: true, accessoire: 'chapelet',
  }),
);

// Icônes de l'application
out('public/icons/icon-192.png', () => P.appIcon(192));
out('public/icons/icon-512.png', () => P.appIcon(512));

console.log(`Images : ${written} créée(s), ${skipped} déjà présente(s)${force ? '' : ' (utilisez --force pour tout recréer)'}.`);
