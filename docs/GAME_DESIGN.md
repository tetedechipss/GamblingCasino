# Projet : « De la cave à Vegas » (titre provisoire)

Tu vas développer avec moi un jeu web 2D en pixel art, jouable sur PC et téléphone et hébergé sur Vercel. Parle-moi en français et explique simplement : je ne suis pas développeur professionnel. Tous les textes du jeu sont en français.

**Façon de travailler :** lis tout ce document, puis réalise **uniquement la phase 1** (section 11). À la fin de chaque phase, vérifie que tout marche, dis-moi comment tester, puis attends mon accord. Si un détail manque, choisis le plus simple et signale-le.

Au démarrage, copie ce document dans `docs/GAME_DESIGN.md` et crée un `CLAUDE.md` court (commandes, architecture, règles de la section 2).

## 1. Le jeu en bref

Un jeu de gestion de casino (tycoon) avec des éléments de roguelite. On commence dans une cave miteuse avec une table de blackjack. Les clients viennent jouer, on gagne de l'argent, on achète du matériel, on embauche, puis on déménage dans un lieu plus prestigieux avec des avantages permanents, jusqu'à Las Vegas.

- **Vue :** de dessus, légèrement inclinée, pixel art, petits personnages à grosse tête, salles sombres et colorées. Inspiration : le salon de Soul Knight. Ne reprends aucun de ses personnages, images ou noms.
- **Ton :** humoristique, clients loufoques, descriptions drôles.
- **Boucle :** les clients jouent → l'argent s'accumule → j'achète et j'améliore → de meilleurs clients arrivent → je choisis des cartes bonus → je déménage → je repars plus fort.

## 2. Règles à ne jamais enfreindre

1. **Le joueur gère, il ne parie jamais.** Ni mise, ni mini-jeu de casino, ni tirage de cartes ou de rouleaux affiché. Les équipements rapportent un revenu calculé. *Exception ajoutée après la phase 3 :* les **jackpots** (le casino perd une somme) et les **gros gains** (un client mise gros, le casino gagne) tombent au hasard ; leurs chances sont affichées (boutique, collection) et ils n'arrivent jamais pendant l'absence du joueur.
2. **Aucun argent réel**, ni achat intégré, ni loot box (les paquets de cartes sont gratuits, gagnés en jouant). Seule exception voulue : les **gemmes** (onglet Magasin de la Boutique), gagnées avec des quêtes (quetes.json) ou en regardant une pub **au choix du joueur** (jamais imposée), jamais achetées avec de l'argent réel. Le hasard ne sert qu'aux arrivées de clients, aux événements, aux cartes bonus gratuites, aux jackpots et aux gros gains.
3. **Pas de faillite.** L'argent ne descend jamais sous 0 et l'absence du joueur n'est jamais punie.
4. **Tout le contenu est dans des fichiers de données**, pas dans le code : clients, équipements, employés, cartes, lieux, événements.
5. **Chaque action fonctionne au tactile comme à la souris.**

## 3. Technique

- **Phaser 4** (dernière version stable ; n'utilise pas d'exemples Phaser 3 sans vérifier), **TypeScript** strict, **Vite**, **Vitest**.
- Menus en **HTML/CSS par-dessus le jeu**, avec Preact : plus nets et plus pratiques au doigt.
- Site statique, sans serveur ni compte. Sauvegarde locale.

```
src/
  sim/       simulation pure, SANS Phaser ni DOM (économie, clients, cartes)
  game/      affichage Phaser (salle, personnages, caméra, joystick)
  ui/        menus Preact
  content/   données : equipment, staff, cards, venues, events
  content/npcs/<id>/   un dossier par client (npc.json + sprite.png)
tools/       atelier PNJ, simulateur d'équilibrage
```

**Essentiel :** `sim/` tourne sans affichage, à pas fixe et avec une graine aléatoire. Cela permet de tester, de calculer les gains hors ligne et d'équilibrer automatiquement.

## 4. Clients et revenus

1. Un client entre, cherche une place libre qu'il aime, s'y rend en évitant les obstacles (A* sur grille) et s'assoit.
2. Tant qu'il joue, il dépense : `revenu/s = revenu de la place × niveau × générosité du client × bonus`.
3. Il part quand son budget est vide ou sa patience épuisée. S'il ne trouve aucune place, il entre quand même et **flâne** près des jeux qu'il aime, en attendant qu'une place se libère ; si sa patience s'épuise, il râle et s'en va. Au plus 1 flâneur pour 12 m² de salle (`flaneurs` dans `regles.json`) ; au-delà, plus personne n'entre (pas de client qui entre pour ressortir aussitôt).
4. L'argent s'empile sur l'équipement, jusqu'à un plafond. Il faut le ramasser, à la main puis grâce à un employé. Au plafond, la table continue d'occuper le client mais ne rapporte plus.

**Qualité de la clientèle : de 1 à 5 étoiles.** Elle dépend du lieu, du prestige moyen des équipements et de la décoration. Plus elle est haute, plus les clients riches apparaissent. Chaque lieu a une qualité maximale. Le menu doit expliquer clairement ce qui la limite.

Équipements de départ (valeurs à ajuster avec le simulateur, prix ×1,15 par exemplaire possédé) :

| Équipement | Prix | Places | Revenu/s par place | Disponible |
|---|---|---|---|---|
| Table de blackjack bancale | 60 $ (la 1re offerte) | 3 | 0,4 $ | Cave |
| Machine à sous d'occasion | 25 $ | 1 | 0,5 $ | Cave |
| Roulette rafistolée | 400 $ | 4 | 1 $ | Cave |
| Table de poker | 1 500 $ | 5 | 2 $ | Arrière-salle |
| Table de craps | 6 000 $ | 6 | 5 $ | Arrière-salle |

Autres objets : bar, toilettes, canapé, plante, néon, tableau douteux. Ils augmentent patience, attractivité ou qualité.

**Jackpots et grosses mises** (ajoutés après la phase 3, réglages dans `regles.json`) :
- **Jackpot :** chaque jeu a sa chance par minute de jeu d'un client et son montant (`jackpot` dans `equipment.json`, × multiplicateur du lieu), affichés dans la boutique. Pas de jackpot au poker (son revenu est un peu plus bas pour compenser). Le casino paie : l'argent descend, jamais sous 0. Feux d'artifice au-dessus du jeu, pièces qui pleuvent sur le gagnant (machine) ou montagne de pièces autour de lui (table) ; il ramasse pendant 3 s, puis court partout 7 s (vitesse ×2, à 2 cases du jeu) en répétant sa phrase de jackpot, puis s'en va. Les clients qui jouent à 3 cases ou moins viennent voir 1 s en disant leur phrase (`repliques.jackpotVoisin`), puis retournent à leur place. Le patron hurle, la tête qui gonfle, en s'arrachant les cheveux (« PUTAIN DE MACHINE À SOUS DE MEEEEEEERDE !!!!!! » à une machine, « LE CROUPIER T'ES MOOOOOORT !!! » à une table tenue par un croupier, sinon « NOOOOOON LE CRÉDIT DE LA MAISON !!! ») pendant 7 s ; puis il s'évanouit, allongé par terre, immobile, les yeux en croix : 3 s où le joueur ne peut pas le relever, ensuite il se relève dès que le joueur le fait bouger. Le joueur ne dirige pas le patron pendant ces 10 s. Pas avant que la salle ait gagné 150 $.
- **Grosse mise :** chaque client a sa chance par visite (`grosseMise` dans `npc.json`, 0 pour Gérard des Cartons, beaucoup pour le cheikh ou la baleine), affichée dans la collection. Il mise tout et perd : le casino gagne son budget ×6. Il hurle sa réplique `grossePerte` en majuscules pendant 7 s, la tête qui gonfle en s'arrachant les cheveux, puis s'évanouit 3 s (immobile, yeux en croix). Il reste ensuite par terre jusqu'à ce qu'on vienne le chercher : le videur marche jusqu'à lui, ou le joueur amène le patron juste à côté ; celui qui le ramasse le raccompagne dehors, deux fois plus lentement, pendant qu'il répète sa réplique `sortie` (« Je vais devoir aller vendre mon dentier. »). Si personne ne vient, il se relève seul au bout de 30 s (`attenteSol`). Le patron, lui, court partout 7 s en riant, la tête en arrière (« MOUAHAHA ! À MOI LA RICHESSE ! »).
- Jamais deux à la fois : pas de jackpot pendant une grosse mise, ni l'inverse (environ 10 s chacun).
- Les deux n'arrivent que quand le jeu tourne : jamais pendant l'absence.

## 5. Placement libre sur grille

- Mode aménagement : choisir, placer, pivoter, déplacer, revendre (50 %). Vert si possible, rouge sinon. Déplacer est gratuit. Toucher un objet le prend tout de suite : on le fait glisser et il est posé au lâcher (Pivoter et Revendre dans la barre).
- Achat en série : après chaque pose, le même objet est proposé à nouveau ; si le 2e a été posé à côté du 1er (en dessous, à gauche…), le 3e est proposé avec le même décalage.
- Interdit de bloquer l'entrée ou l'accès à une place.
- L'agencement compte, avec un affichage visible des effets : bar proche = patience +20 % ; 3 machines à sous côte à côte = revenu +15 % ; toilettes collées à une table = patience −20 %.

## 6. Le patron et les employés

Le joueur se déplace (ZQSD, WASD, flèches ou joystick tactile). Près d'un objet, un bouton d'action apparaît.

**Le travail manuel ne sert qu'au début.** Au bout de 10 minutes environ, tout doit pouvoir être automatisé. Ensuite, le jeu se joue surtout dans les menus.

| Tâche | Employé qui l'automatise |
|---|---|
| Ramasser l'argent | Caissier |
| Réparer une machine en panne | Bricoleur |
| Servir à boire (client plus patient) | Serveur |
| Expulser un tricheur (il bloque une place) | Videur |

On voit les employés travailler. Ils s'achètent une fois (pas de salaire) et s'améliorent. Un **gérant**, plus tard, achète les améliorations selon mes priorités.

**Menus :** Boutique, Employés, Améliorations, Clients (collection), Déménager, Options. Plus un bandeau permanent : argent, revenu/s, étoiles (pas d'objectif affiché : retiré à la demande du créateur après le lot 2). Tous les achats sont possibles sans déplacer le personnage.

## 7. Progression

### Lieux

| # | Lieu | Qualité max | Multiplicateur de revenus |
|---|---|---|---|
| 1 | Cave d'une ville perdue | ★ | ×1 |
| 2 | Arrière-salle de bar | ★★ | ×3 |
| 3 | Salle basique, petite ville | ★★★ | ×10 |
| 4 | Premier casino, petite ville mafieuse | ★★★★ | ×35 |
| 5 | Casino de grande ville | ★★★★ | ×120 |
| 6 | Casino à Las Vegas | ★★★★★ | ×500 |

Chaque lieu a sa taille, son décor, ses clients et une mécanique propre (le parrain qui réclame des faveurs en ville mafieuse, par exemple).

### Déménager

Deux conditions : **salle remplie** (équipements sur au moins 80 % de la surface aménageable, qui exclut les allées obligatoires) et **prix du nouveau bail payé**. Vérifie que ces conditions sont compatibles avec les accès exigés en section 5.

- **On perd :** argent, équipements, employés.
- **On garde :** multiplicateur du nouveau lieu, collection de clients, cartes bonus (décision du créateur après la phase 3), **Réputation** gagnée (à dépenser dans un arbre permanent : argent de départ, caissier offert, clients plus rapides, gains hors ligne…) et **1 trait de patron à choisir parmi 3**.

Dès que c'est possible, une fenêtre propose « Déménager maintenant » ou « Continuer ici » (une fois par lieu). L'écran Déménager, en plein écran, résume tout avant de confirmer et montre les cartes bonus et les traits déjà possédés à côté des 3 traits proposés. Les traits sont des cartes d'héritage au format tarot, avec un dessin (croupier, machine à sous, client…) et une rareté. L'automatisation doit revenir plus vite à chaque nouveau lieu.

### Cartes bonus : la partie roguelite

À 4 paliers de revenus par lieu (`paliersCartes` dans `venues.json`), je choisis **1 carte parmi 3**, gratuitement, en ouvrant un paquet (une boîte de cartes de casino ; une fenêtre « Veuillez ouvrir votre paquet » l'annonce). Elles sont gardées pour toujours, même en déménageant. Format carte de poker, couleur selon la rareté : commune (gris), rare (bleu), épique (violet), légendaire (or). Les légendaires sont très rares dans la cave et le sont de moins en moins à chaque salle (`cartes` dans `regles.json`) ; certaines cartes et traits augmentent ces chances (effet `chance` : Trèfle à quatre feuilles, Né sous une bonne étoile). Elles doivent se combiner pour créer des stratégies différentes. Codes d'effets réutilisables, pas une carte = un code spécial.

| Carte | Effet |
|---|---|
| **Machines** | |
| Cousin électricien | Machines à sous +40 % |
| Effet domino | +4 % par machine voisine d'une autre (rare) |
| Ruche à néons | Dès 10 machines : toutes ×2 (épique) |
| Scotch miracle | Plus aucune panne |
| Temple du bouton | Machines ×3, tables −50 % (légendaire) |
| **Tables** | |
| Nappe propre | Tables +40 % |
| Table complète | +60 % si toutes les places sont prises |
| Chaises en plus | +1 place par table (épique) |
| Croupier télépathe | +2 % par minute sans place vide, max +60 % (rare) |
| Club privé | Moins de 6 tables : chacune ×3 (légendaire) |
| **Foule** | |
| Tracts mal orthographiés | Arrivées +30 % |
| Bouche-à-oreille | Un client satisfait amène parfois un ami (rare) |
| Tout le monde debout | On peut jouer debout près des tables, à 50 % (rare) |
| Happy hour éternelle | Arrivées ×2, générosité −30 % (épique) |
| Car de retraités | Toutes les 3 min, 12 mamies arrivent (légendaire) |
| **Luxe** | |
| Faux marbre | Qualité +½ étoile |
| Tapis presque rouge | Clients rares +50 % (rare) |
| Petits fours | Patience +40 % |
| Baleine apprivoisée | Client très riche toutes les 5 min (légendaire) |
| Sosie de star | Décoration : effet ×3 (légendaire) |
| **Patron** | |
| Employé du mois | Employés +50 % de vitesse |
| Patron tactile | Ramasser à la main rapporte ×3 (rare) |
| Tricheur repenti | Expulser un tricheur rapporte 60 s de revenus |
| Sieste rentable | Gains hors ligne +50 % |
| Trèfle à quatre feuilles | Cartes et traits rares, épiques et légendaires ×2 (rare) |

### Gains hors ligne

Au retour : « Pendant ton absence… » avec le montant, 50 % du revenu moyen récent, pendant 8 h max. Seul l'argent ramassé par un caissier compte. Absence négative ou incohérente = 0 gain. Quand l'onglet est en arrière-plan, même calcul mais à 100 %, dans la limite des 5 premières minutes.

### Événements

Environ toutes les 4 minutes, jamais bloquants : panne de courant, inspecteur incompétent, anniversaire de mamie, poule échappée. La plupart offrent un choix amusant ; aucun ne ruine la partie.

## 8. Les PNJ : le moteur de personnalisation (très important)

En tant que créateur, je veux ajouter et modifier des clients **sans toucher au code**. Le joueur, lui, ne personnalise rien.

**Un client = un dossier** dans `src/content/npcs/`, détecté automatiquement :

```json
{
  "id": "mamie-jackpot",
  "nom": "Mamie Jackpot",
  "description": "A vendu son dentier pour une dernière partie.",
  "lieux": [1, 2, 3, 4],
  "qualiteMin": 1,
  "poids": 10,
  "budget": 40,
  "generosite": 1.0,
  "patience": 90,
  "vitesse": 0.7,
  "jeuxPreferes": ["machine-a-sous"],
  "jeuxExclusifs": false,
  "comportement": "normal",
  "repliques": { "arrivee": ["Poussez-vous, jeunesse !"], "attente": ["Je rajeunis pas."], "depart": ["À demain !"], "jackpot": ["J'ai gagné !"], "grossePerte": ["Ma retraite…"] }
}
```

`lieux` : les salles où il vient (1 = cave … 6 = Las Vegas, voir `src/content/salles.json`). `poids` : son taux d'apparition ; la rareté (commun, rare, légendaire) en est déduite. `jeuxExclusifs: true` : il ne joue qu'à ses `jeuxPreferes`.

**Image `sprite.png`, deux formats acceptés :**
- **Simple :** une seule image de 32×32, fond transparent. Le jeu l'anime lui-même (rebond, balancement, miroir gauche/droite).
- **Complet :** planche de 128×96, cases de 32×32. Ligne 1 = immobile (4 images), ligne 2 = marche (4), ligne 3 = assis (4). Personnage tourné vers la droite.

Image absente ou invalide : personnage de secours et message clair, jamais de plantage.

**Atelier PNJ** (`npm run npc`), uniquement sur mon ordinateur et **absent de la version en ligne** :
- créer, dupliquer, modifier un client par formulaire ;
- importer un PNG, ou composer un personnage (corps, cheveux, habits, chapeau, accessoire, couleurs) ;
- aperçu animé en direct, puis enregistrement dans le bon dossier.

Documente tout dans `docs/AJOUTER_UN_PNJ.md`.

**Premiers clients :** Mamie Jackpot (lente, adore les machines) · Le Stagiaire Comptable (recalcule tout, très patient) · Gégé le Pigeon (homme à tête de pigeon, dépense vite) · Vampire Insomniaque (ne vient que si la salle est sombre) · Le Plombier Égaré (croit venir réparer l'évier) · Trois Ratons sous un Imper (occupent une place, dépensent pour trois) · Moine Décomplexé (générosité ×2) · Alien en Vacances (paie en monnaie bizarre) · Tricheur à Fausse Moustache (bloque une place) · Chevalier Anachronique (armure, très lent) · Influenceuse Sans Abonnés (amène parfois un client) · La Baleine (vraie baleine en costume, très riche). Aucun enfant parmi les joueurs.

## 9. Graphismes, son, confort

- Tuiles et personnages en 32×32, rendu net (pixel art, zoom entier, pas de flou).
- Au départ : images provisoires soignées générées par un script, puis packs **CC0** (Kenney, par exemple) si le téléchargement est possible. Liste tout dans `CREDITS.md`. Remplacer une image = remplacer un fichier.
- Chaque lieu a sa palette. Cave : briques, ampoule qui clignote, tuyaux.
- Retours agréables : pièces qui volent, chiffres qui montent, petits sons. Son et vibrations désactivables.
- Grands nombres lisibles : 1,2 k ; 3,4 M ; 5,6 Md.

**Mobile :** écran horizontal, joystick flottant à gauche, action à droite, boutons d'au moins 44 px, encoches respectées. En vertical, message « Tourne ton téléphone » (iPhone ne permet pas de forcer l'orientation). Installable sur l'écran d'accueil. Zoom et défilement de page bloqués. Le son démarre au premier appui.

**Performance :** 60 images/s sur PC et 30 minimum sur téléphone moyen avec 60 clients visibles. Au-delà, les clients restent simulés sans être affichés.

**Sauvegarde :** automatique toutes les 10 s et quand la page passe en arrière-plan. Versionnée (une mise à jour ne casse pas les parties). Export et import par code texte dans Options.

## 10. Rythme et équilibrage

| Moment | Objectif |
|---|---|
| Premier achat | moins de 30 s |
| Premier employé | environ 3 min |
| Cave entièrement automatisable | environ 10 min |
| Premier déménagement | 20 à 30 min |
| Arrivée à Las Vegas | 8 à 12 h de jeu |

Crée `npm run balance` : un joueur automatique joue des dizaines de parties accélérées avec plusieurs stratégies, et affiche le temps pour chaque objectif ainsi que les cartes trop fortes ou inutiles. **Utilise-le pour régler les valeurs** plutôt que de deviner. Pas de long texte d'introduction.

## 11. Phases

**Phase 1 — La cave jouable.** Projet en place, déplacement PC et tactile, blackjack offert, clients qui entrent, jouent, paient et partent, ramassage, boutique et placement sur grille (3 équipements de la cave), caissier, sauvegarde, 4 clients en dossiers JSON.
*Réussie si :* je joue 10 minutes sur PC et téléphone, je remplis la cave, je ferme, je rouvre, tout est là.

**Phase 2 — Atelier PNJ.** Atelier complet, les 12 clients, collection, documentation.
*Réussie si :* j'ajoute un client avec mon image en moins de 2 minutes, sans code.

**Phase 3 — La boucle complète.** Tous les employés, pannes et tricheurs, décoration, étoiles, les 24 cartes, gains hors ligne, déménagement vers l'arrière-salle, Réputation, traits de patron, simulateur d'équilibrage.
*Réussie si :* les objectifs jusqu'au premier déménagement sont atteints.

**Phase 4 — La suite.** Lieux 3 à 6, événements, gérant, sons, fin à Las Vegas, équilibrage complet.

**Phase 5 — Plus tard, sur demande.** Nouvelle partie + après Las Vegas, photo du casino à partager, mode défi avec faillite, versions stores.

## 12. À la fin de chaque phase

1. `npm run build` et les tests passent.
2. Lance le jeu dans un vrai navigateur (Playwright si disponible), en taille PC puis téléphone horizontal : pas d'erreur en console, captures regardées. Si tu ne peux pas, dis-le.
3. Fais un commit, puis donne-moi : ce qui est nouveau, comment tester, ce qui n'a pas été vérifié.
4. Fin de phase 1 : guide-moi pas à pas pour mettre le projet sur GitHub et le relier à Vercel (modèle Vite, dossier `dist`). Ne publie rien sans mon accord.

Commence maintenant la phase 1.
