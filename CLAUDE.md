# Road to Vegas

Jeu web de gestion de casino en pixel art (Phaser 4 + Preact + TypeScript strict). Cahier des charges complet : [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md). Le créateur n'est pas développeur : lui parler en français, simplement. Tous les textes du jeu sont en français.

## Commandes

- `npm run dev` : lance le jeu sur http://localhost:5173 (en dev seulement : `?vitesse=10` accélère la simulation, `?client=<id>` partie d'essai non sauvegardée avec ce seul client)
- `npm run npc` : atelier PNJ (http://localhost:5173/atelier), aussi disponible pendant `npm run dev`. Guide : [docs/AJOUTER_UN_PNJ.md](docs/AJOUTER_UN_PNJ.md)
- `npm test` : tests Vitest (simulation, grille, sauvegarde, contenu, rythme)
- `npm run build` : vérification des types puis version en ligne dans `dist/`
- `npm run check` : avec `npm run dev` lancé, joue dans Chromium (PC + téléphone horizontal) puis crée/teste/supprime un client dans l'atelier, captures dans `test-results/`
- `npm run shots` : captures de chaque écran dans toutes les tailles (téléphones horizontaux avec et sans encoche, vertical, tablette, PC) + liste des problèmes (`test-results/shots/rapport.md`). `-- --profil=se-h,pc`, `-- --ecran=boutique`. Voir le skill `verif-mobile`
- `npm run tuto` : avec `npm run dev` lancé, joue tout le tutoriel de la cave dans Chromium comme un joueur (PC, téléphone, téléphone « dans le désordre » + « Passer »), captures dans `test-results/tuto/` (`-- --seul=pc|se-h|desordre`)
- `npm run cine` : avec `npm run dev` lancé (`URL=http://localhost:<port>/` si le port n'est pas 5173), joue la page d'accueil et les 5 cinématiques dans Chromium (PC + téléphone horizontal), « Passer », fermeture en pleine cinématique, messages d'arrivée ; captures dans `test-results/cine/` (`-- --seul=pc|se-h`, `-- --pas=4`)
- `npm run balance` : joueur automatique, 8 parties × 5 stratégies jusqu'au premier déménagement, puis force de chaque carte (≈ 7 min ; `-- --rapide` ≈ 3 min, `-- --cartes=0` sans les cartes)
- `node tools/remplissage.ts` : remplissage maximum de la salle de départ de chaque lieu (rangement automatique serré)
- `npm run art` : génère les images provisoires manquantes, dont les `sprite.png` des clients qui ont une `apparence` (`-- --force` pour tout recréer)

## Architecture

- `src/sim/` : simulation pure, **sans Phaser ni DOM**. Pas fixe (`DT`), graine aléatoire stockée dans l'état. Toutes les règles du jeu sont ici.
- `src/app/` : la partie en cours (`Session`) : relie simulation, sauvegarde (localStorage), Phaser et menus.
- `src/game/` : affichage Phaser (salle, personnages, caméra) ; contrôles clavier/joystick ; sons.
- `src/ui/` : menus Preact en HTML par-dessus le canevas.
- `src/content/` : données (JSON). `prix.json` : TOUS les prix (jeux, employés, bail et multiplicateur de prix de chaque lieu, paliers d'amélioration des jeux et des dealers) ; il se règle dans l'atelier (`npm run npc`, onglet « Prix »), qui écrit ce fichier. Seuls les dealers s'améliorent (chacun son niveau) ; les autres employés s'embauchent en plusieurs (`max`). `regles.json` → `texte.vitesse` : vitesse des textes du tutoriel et des cinématiques. `npcs/<id>/npc.json` + `sprite.png`, détectés automatiquement ; `comportements.json` (effets spéciaux des clients, `actif: false` = pas encore actif) ; `patron.json` (tenues du patron par salle, images par `npm run art`) ; `tutoriel.json` (tutoriel de la cave : Don Pépino, objets, répliques de chaque étape, `suite` = comment se termine une simple explication, `maxClients` jusqu'au tricheur ; les répliques ne se passent jamais ; règles dans `src/sim/tutoriel.ts`, boîte et flèches dans `src/ui/Tutoriel.tsx`). `cinematiques.json` (page d'accueil, décors et scripts des 5 cinématiques, messages d'arrivée du Parrain ; verbes expliqués dans son `_aide` ; moteur dans `src/game/cinematique.ts`, règles dans `src/sim/histoire.ts` ; `?accueil=non` en dev saute l'accueil et coupe les cinématiques pour les essais automatiques). Un client vient dans ses `lieux` (numéros de `salles.json`) ; sa rareté est calculée depuis `poids`.
- Chaque lieu a ses objets (`lieux` dans `equipment.json`) ; une version d'un jeu porte son `genre` (« poker-cave » → « poker ») : les goûts des clients portent sur le genre. Images des lieux 1 et 2 : `tools/art/caves.ts`.
- `couche` (« sol » = tapis) : ne bloque rien ; dans `forme`, `A` = allée d'un objet (on y marche, rien ne s'y pose) ; rien n'est suspendu au plafond (décision du créateur) ; `pause` : des clients viennent s'y asseoir ou y fumer (hors places de jeu) ; `max` : nombre limité ; `animation` : images en boucle. Dessins des lieux 3 à 5 : `tools/art/tables.ts` (un thème par lieu), `fetes.ts`, `mafia.ts`, `vegas.ts`.
- Deux échelles : cases du décor (32 px : lieu, caves, porte, positions des personnages) et petites cases (16 px, `SUB = 2` dans `src/sim/grid.ts` : `forme` des objets dans `equipment.json`, placement, chemins). Les clients s'assoient au bord des meubles (`places`, points en petites cases).
- `tools/balance/` : simulateur d'équilibrage (contenu lu sur le disque, parties en parallèle).
- `public/assets/` : images (remplacer une image = remplacer le fichier). `tools/` : générateur d'images (`art/`, dessin des personnages partagé avec l'atelier), vérification navigateur.
- `tools/atelier/` : atelier PNJ (page Preact + plugin Vite `apply: 'serve'`, donc absent du build ; API locale seulement, écrit dans `src/content/npcs/`).

Phaser 4 (pas 3) : vérifier l'API dans `node_modules/phaser/types` ou `node_modules/phaser/skills/` avant d'utiliser un exemple. Imports relatifs avec extension `.ts` (les scripts de `tools/` tournent sous Node directement).

## Règles à ne jamais enfreindre

1. Le joueur gère, il ne parie jamais : ni mise, ni mini-jeu de casino, ni tirage de cartes ou de rouleaux affiché. Les équipements rapportent un revenu calculé ; seules exceptions (décision du créateur après la phase 3) : les **jackpots** (le casino perd une somme) et les **gros gains** (un client mise gros, le casino gagne), au hasard, avec leurs chances affichées au joueur (boutique, collection), jamais pendant l'absence.
2. Aucun argent réel, ni achat intégré, ni loot box (les paquets de cartes sont gratuits, gagnés en jouant). Le hasard ne sert qu'aux arrivées de clients, aux faveurs du parrain, aux cartes bonus gratuites, aux jackpots et aux gros gains (et à changer les choix d'un paquet de cartes ou de traits, payé en gemmes ou en pub). **Exception décidée par le créateur : les gemmes** (magasin, quêtes) et les **pubs avec récompense**, toujours au choix du joueur (jamais imposées), jamais payées en argent réel. Les gemmes ne s'achètent pas. Les pubs passent par l'interface `FournisseurPub` (`src/app/pubs.ts`) : aujourd'hui un faux décompte de 3 secondes, une vraie régie s'y branche sans toucher au reste.
3. Pas de faillite : l'argent ne descend jamais sous 0 et l'absence du joueur n'est jamais punie.
4. Tout le contenu est dans des fichiers de données, pas dans le code.
5. Chaque action fonctionne au tactile comme à la souris (boutons ≥ 44 px, textes ≥ 12 px). Exception voulue par le créateur : sur téléphone (écran de 500 px de haut au plus), tout le HTML est réduit à 80 % (`src/ui/echelle.ts`), donc seuils ×0,8 (boutons ≥ 35 px, textes ≥ 9,6 px à l'écran) ; `npm run shots` en tient compte.
6. Toute modification d'affichage doit passer par le skill verif-mobile.

## Habitudes

- Équilibrer avec la simulation (`npm run balance`, et le test « rythme » de `tests/sim.test.ts` qui utilise le même joueur automatique `tools/balance/bot.ts`) plutôt qu'au jugé.
- Changement du format de sauvegarde : incrémenter `STATE_VERSION` et ajouter une migration dans `src/sim/save.ts`.
- Fin de phase : build + tests + `npm run check`, regarder les captures, commit, puis résumé au créateur.
