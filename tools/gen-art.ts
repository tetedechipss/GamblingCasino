// Génère les images provisoires du jeu.
// Usage : npm run art            → crée seulement les images manquantes
//         npm run art -- --force → recrée tout (écrase vos images !)
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pix } from './art/pixels.ts';
import { drawCharacter, drawSheet, drawSingle, type CharSpec } from './art/characters.ts';
import { toPNG } from './art/png.ts';
import * as P from './art/props.ts';
import * as L from './art/lieux.ts';
import * as C from './art/caves.ts';
import * as T from './art/tables.ts';
import * as F from './art/fetes.ts';
import * as M from './art/mafia.ts';
import * as V from './art/vegas.ts';
import * as B from './art/boissons.ts';
import * as SC from './art/scenes.ts';
import * as SP from './art/spectacles.ts';
import * as CI from './art/cine.ts';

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
  writeFileSync(file, toPNG(make()));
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
for (const v of [0, 1, 2]) out(`${A}/tiles/bar_floor_${v}.png`, () => P.barFloorTile(v));
out(`${A}/tiles/bar_wall.png`, P.barWall);
out(`${A}/equipment/stool.png`, P.stool);

// Lieux 3 à 5 : décor
/** Une machine (ou un objet) en 4 images, une par orientation : nom_0.png … nom_3.png. */
function outSet(id: string, make: () => Pix[]): void {
  let set: Pix[] | null = null;
  for (let r = 0; r < 4; r++) out(`${A}/equipment/${id}_${r}.png`, () => (set ??= make())[r]!);
}
for (const v of [0, 1, 2]) out(`${A}/tiles/gym_floor_${v}.png`, () => L.gymFloor(v));
out(`${A}/tiles/gym_wall.png`, L.gymWall);
out(`${A}/tiles/neon_tube.png`, L.neonTube);
for (const v of [0, 1, 2]) out(`${A}/tiles/velvet_floor_${v}.png`, () => L.velvetFloor(v));
out(`${A}/tiles/velvet_wall.png`, L.velvetWall);
out(`${A}/tiles/lustre.png`, L.lustre);
for (const v of [0, 1, 2]) out(`${A}/tiles/vegas_floor_${v}.png`, () => L.vegasFloor(v));
out(`${A}/tiles/vegas_wall.png`, L.vegasWall);
out(`${A}/tiles/disco.png`, L.disco);

// Lieux 1 et 2 : décor de la cave, puis les objets propres à chaque lieu
for (const v of [0, 1, 2, 3, 4]) out(`${A}/tiles/cave_floor_${v}.png`, () => C.caveFloor(v));
for (const v of [0, 1, 2, 3]) out(`${A}/tiles/cave_wall_${v}.png`, () => C.caveWall(v));
out(`${A}/tiles/cave_wall_top.png`, C.caveWallTop);
out(`${A}/tiles/cobweb.png`, C.cobweb);
out(`${A}/tiles/cave_pipe.png`, C.cavePipe);
out(`${A}/tiles/cave_bulb.png`, C.caveBulb);
out(`${A}/equipment/tabouret-bois.png`, C.woodStool);
out(`${A}/equipment/tabouret-vert.png`, C.greenStool);
out(`${A}/equipment/poker-cave.png`, C.pokerCave);
out(`${A}/equipment/poker-salon.png`, C.pokerSalon);
out(`${A}/equipment/blackjack-salon.png`, C.blackjackSalon);
outSet('machine-pourrie', () => [C.rottenFront(), C.rottenSide(), C.rottenBack(), C.mirror(C.rottenSide())]);
outSet('machine-occasion', () => [C.usedSlotFront(), C.usedSlotSide(), C.usedSlotBack(), C.mirror(C.usedSlotSide())]);
outSet('machine-salon', () => [C.salonSlotFront(), C.salonSlotSide(), C.salonSlotBack(), C.mirror(C.salonSlotSide())]);
outSet('vieille-tele', () => [C.oldTvFront(), C.oldTvSide(), C.oldTvBack(), C.mirror(C.oldTvSide())]);
outSet('tele-moderne', () => [C.bigTvFront(), C.bigTvSide(), C.bigTvBack(), C.mirror(C.bigTvSide())]);
out(`${A}/equipment/radio_0.png`, C.radio);
for (const r of [0, 1, 2, 3]) out(`${A}/equipment/mariage_${r}.png`, () => L.mariage(r));
out(`${A}/equipment/mariage_allee.png`, L.mariageAllee);
out(`${A}/equipment/mariage_vignette.png`, L.mariageVignette);
for (const r of [0, 1, 2, 3]) out(`${A}/equipment/mariage_chaise_${r}.png`, () => L.chaiseSeule(r));
// Spectacles (lot 5) : artistes et accessoires
out(`${A}/spectacles/chanteur.png`, SP.chanteur);
out(`${A}/spectacles/rockstar.png`, SP.rockstar);
out(`${A}/spectacles/apprenti.png`, SP.apprentiBande);
out(`${A}/spectacles/apprenti-brule.png`, SP.apprentiBrule);
out(`${A}/spectacles/magicien.png`, SP.magicienBande);
out(`${A}/spectacles/magicien-brule.png`, SP.magicienBrule);
out(`${A}/spectacles/grand-magicien.png`, SP.grandMagicien);
out(`${A}/spectacles/danseuses.png`, SP.danseuses);
out(`${A}/spectacles/fx.png`, SP.fx);
for (const st of ['estrade', 'rideau', 'vegas'] as const) for (const r of [0, 1, 2, 3]) out(`${A}/equipment/scene-${st}_${r}.png`, () => SC.scene(st, r));
out(`${A}/equipment/billard_0.png`, C.billiardH);
out(`${A}/equipment/billard_1.png`, C.billiardV);
out(`${A}/equipment/vieux-canape_0.png`, C.oldSofaFront);
out(`${A}/equipment/vieux-canape_1.png`, C.oldSofaSide);
out(`${A}/equipment/flechettes_0.png`, C.darts);

// Lieu 3 : la salle des fêtes
out(`${A}/equipment/chaise-fetes.png`, T.chaiseFetes);
out(`${A}/equipment/blackjack-fetes.png`, () => T.blackjack(T.FETES));
out(`${A}/equipment/roulette-fetes.png`, () => T.roulette(T.FETES));
out(`${A}/equipment/poker-fetes.png`, () => T.poker(T.FETES));
outSet('machine-tombola', F.machineTombola);
outSet('machine-terroir', F.machineTerroir);
out(`${A}/equipment/tables-chaises.png`, F.tableChaises);
out(`${A}/equipment/pots-fleurs_0.png`, F.potsFleurs);
out(`${A}/equipment/barbe-a-papa_0.png`, F.barbeAPapa);
out(`${A}/equipment/tableau-douteux_0.png`, F.tableauDouteux);

// Lieu 4 : le Trèfle Noir
out(`${A}/equipment/fauteuil-trefle.png`, T.fauteuilTrefle);
out(`${A}/equipment/blackjack-trefle.png`, () => T.blackjack(T.TREFLE));
out(`${A}/equipment/roulette-trefle.png`, () => T.roulette(T.TREFLE));
out(`${A}/equipment/poker-trefle.png`, () => T.poker(T.TREFLE));
out(`${A}/equipment/craps-trefle.png`, () => T.craps(T.TREFLE));
outSet('machine-borsalino', M.machineBorsalino);
outSet('machine-coffre', M.machineCoffre);
outSet('machine-dolce', M.machineDolce);
out(`${A}/equipment/peinture-classe_0.png`, M.peintureClasse);
out(`${A}/equipment/coin-fumeur-h.png`, M.coinFumeurH);
out(`${A}/equipment/coin-fumeur-v.png`, M.coinFumeurV);
out(`${A}/equipment/coin-fumeur-sol.png`, M.coinFumeurSol);
out(`${A}/equipment/tapis-bordeaux.png`, M.tapisBordeaux);

// Lieu 5 : le Mirage Doré
out(`${A}/equipment/fauteuil-vegas.png`, T.fauteuilVegas);
out(`${A}/equipment/blackjack-vegas.png`, () => T.blackjack(T.VEGAS));
out(`${A}/equipment/roulette-vegas.png`, () => T.roulette(T.VEGAS));
out(`${A}/equipment/poker-vegas.png`, () => T.poker(T.VEGAS));
out(`${A}/equipment/craps-vegas.png`, () => T.craps(T.VEGAS));
out(`${A}/equipment/baccara-vegas.png`, () => T.baccara(T.VEGAS));
outSet('machine-sept', V.machineSept);
outSet('machine-flamant', V.machineFlamant);
outSet('machine-gratte-ciel', V.machineGratteCiel);
outSet('machine-pharaon', V.machinePharaon);
out(`${A}/equipment/statue_0.png`, V.statue);
out(`${A}/equipment/bonsai_0.png`, V.bonsai);
for (const f of [0, 1, 2, 3]) out(`${A}/equipment/fontaine-marbre_${f}.png`, () => V.fontaine(f));
out(`${A}/equipment/tapis-rouge.png`, V.tapisRouge);
out(`${A}/equipment/tapis-etoile.png`, V.tapisEtoile);

// Décors des cinématiques (lot Histoire, partie C) : la rue, le bar, le village, la ville, Las Vegas, la limousine, l'accueil
out(`${A}/cine/rue.png`, CI.rue);
out(`${A}/cine/bar-facade.png`, CI.barFacade);
out(`${A}/cine/village.png`, CI.village);
out(`${A}/cine/ville.png`, CI.ville);
out(`${A}/cine/vegas.png`, CI.vegas);
out(`${A}/cine/limousine.png`, CI.limousine);
out(`${A}/cine/accueil.png`, () => CI.accueil().image);

// Argent
out(`${A}/fx/coin.png`, P.coin);
out(`${A}/fx/pile_1.png`, () => P.pile(1));
out(`${A}/fx/pile_2.png`, () => P.pile(2));
out(`${A}/fx/pile_3.png`, () => P.pile(3));
for (const v of ['whisky', 'biere', 'vin', 'cocktail', 'champagne', 'bubble'] as const) out(`${A}/fx/verre_${v}.png`, () => B.verre(v));
out(`${A}/fx/plateau.png`, B.plateau);
out(`${A}/equipment/table-whisky_0.png`, B.tableWhisky);
out(`${A}/equipment/table-bouteilles_0.png`, B.tableBouteillesFace);
out(`${A}/equipment/table-bouteilles_1.png`, B.tableBouteillesCote);
for (const [id, k] of [['vieux-bar', 'vieux'], ['bar-trefle', 'trefle'], ['bar-vegas', 'vegas']] as const)
  B.bar(k).forEach((image, i) => out(`${A}/equipment/${id}_${i}.png`, () => image));
out(`${A}/fx/panne.png`, P.brokenIcon);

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
const bricoleur: CharSpec = {
  peau: '#d8a078', cheveux: '#8a5a2a', coiffure: 'degarni', habit: 'normal', haut: '#3a6ab0', bas: '#3a6ab0',
  chapeau: 'visiere', chapeauCouleur: '#e8a23a', moustache: '#6a3a1a', accessoire: 'cle',
};
const serveur: CharSpec = {
  peau: '#f0c8a0', cheveux: '#1a1418', coiffure: 'gomina', habit: 'costume', haut: '#1a1a22', bas: '#1a1a22',
  cravate: '#a82a3a', moustache: '#1a1418',
};
const videur: CharSpec = {
  peau: '#8a5a3a', coiffure: 'chauve', habit: 'cuir', haut: '#1a1a1a', bas: '#22222a',
  lunettes: 'soleil', collier: '#d8d8e0',
};
const fallback: CharSpec = {
  peau: '#9a96a8', coiffure: 'chauve', haut: '#6a6678', bas: '#4a4658', pointInterrogation: true,
};
out(`${A}/characters/patron.png`, () => drawSheet(patron));
out(`${A}/characters/caissier.png`, () => drawSheet(caissier));
out(`${A}/characters/croupier.png`, () => drawSheet(croupier));
out(`${A}/characters/bricoleur.png`, () => drawSheet(bricoleur));
out(`${A}/characters/serveur.png`, () => drawSheet(serveur));
out(`${A}/characters/videur.png`, () => drawSheet(videur));
out(`${A}/characters/fallback.png`, () => drawSingle(fallback));

// Tenues du patron (src/content/patron.json) : une planche par tenue.
const tenues = (JSON.parse(readFileSync(join(root, 'src/content/patron.json'), 'utf8')) as { tenues: { id: string; apparence?: CharSpec }[] }).tenues;
for (const t of tenues) if (t.apparence) out(`${A}/characters/patron/${t.id}.png`, () => drawSheet(t.apparence!));

// Tenues des employés selon le lieu (src/content/staff.json → tenues) : une planche par tenue.
const equipe = JSON.parse(readFileSync(join(root, 'src/content/staff.json'), 'utf8')) as { id: string; tenues?: { image: string; apparence?: CharSpec }[] }[];
for (const m of equipe) for (const t of m.tenues ?? []) if (t.apparence) out(`${A}/characters/${t.image}`, () => drawSheet(t.apparence!));

// Le Parrain du tutoriel (src/content/tutoriel.json → parrain.apparence) : son portrait dans la boîte de dialogue.
const parrain = (JSON.parse(readFileSync(join(root, 'src/content/tutoriel.json'), 'utf8')) as { parrain?: { apparence?: CharSpec } }).parrain;
if (parrain?.apparence) out(`${A}/characters/parrain.png`, () => drawSheet(parrain.apparence!));

// Clients : chaque npc.json qui a une « apparence » (composée dans l'atelier PNJ) donne son sprite.png.
// Un client avec une image importée n'a pas d'apparence : son image n'est jamais touchée.
const N = 'src/content/npcs';
for (const folder of readdirSync(join(root, N), { withFileTypes: true })) {
  if (!folder.isDirectory()) continue;
  let json: { apparence?: CharSpec };
  try {
    json = JSON.parse(readFileSync(join(root, N, folder.name, 'npc.json'), 'utf8'));
  } catch {
    continue;
  }
  const look = json.apparence;
  if (look) out(`${N}/${folder.name}/sprite.png`, () => drawCharacter(look));
}

// Icônes de l'application
out('public/icons/icon-192.png', () => P.appIcon(192));
out('public/icons/icon-512.png', () => P.appIcon(512));

console.log(`Images : ${written} créée(s), ${skipped} déjà présente(s)${force ? '' : ' (utilisez --force pour tout recréer)'}.`);
