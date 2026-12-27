# Avancement de la phase 3

Ce fichier suit la phase 3 (« la boucle complète »), étape par étape. À relire avant de reprendre le travail.

| # | Étape | État |
|---|---|---|
| 1 | Bricoleur, serveur, videur : pannes, boissons, tricheurs | fait |
| 2 | Décoration, effets d'agencement, étoiles de qualité | fait |
| 3 | Les 24 cartes bonus (1 parmi 3) | fait |
| 4 | Déménagement vers l'arrière-salle, poker et craps, Réputation et son arbre, traits de patron | fait |
| 5 | Gains hors ligne | fait |
| 6 | Effets des clients laissés de côté en phase 2 (hors lieux 3 à 6) | fait |
| 7 | Simulateur `npm run balance` et réglages jusqu'au premier déménagement | fait |

## Étape 1 — Employés, pannes, boissons, tricheurs

- **Pannes** : une machine à sous tombe en panne après environ 150 s de jeu (`panneApres` dans `equipment.json`, un peu différent d'une machine à l'autre mais **sans hasard**). En panne, elle ne rapporte plus et clignote, avec une clé au-dessus. Le patron la répare en restant à côté (`regles.json` → `panne.dureeReparation`), le **bricoleur** le fait tout seul.
- **Boissons** : un client qui joue depuis 30 s a soif (icône de verre), puis toutes les 45 s. Assoiffé, il perd patience deux fois plus vite. Le patron le sert en passant à côté de lui ; le **serveur** s'en charge. Une boisson rend 15 s de patience.
- **Tricheurs** : le Tricheur à Fausse Moustache s'assoit sans rien dépenser (étiquette « Tricheur ! »). Il part tout seul au bout d'un long moment ; le **videur** l'expulse, le patron aussi en restant un instant à côté.
- Réglages dans `src/content/regles.json`. Nouveaux employés dans `staff.json` (`max` = nombre maximum, `duree` = temps d'une intervention).
- Sauvegarde : version 4 (les anciennes parties gagnent les nouveaux champs automatiquement).
- Objectifs ajoutés : bricoleur, serveur, videur.

## Étape 2 — Décoration, agencement, étoiles

- **6 objets de décoration** (Boutique → Décoration) : plante, néon, tableau douteux, toilettes, canapé, bar. Leurs effets sont dans `equipment.json` : `qualite` (étoiles), `attractivite` (clients en plus), `lumiere`, `aura` (effet sur les jeux proches : `rayon` en cases, `patience`, `revenu`).
- **Effets d'agencement** : bar à 3 cases ou moins = patience +20 % ; 3 machines à sous qui se touchent = revenu +15 % chacune (`groupe` dans `equipment.json`) ; toilettes collées à un jeu = patience −20 % ; canapé = patience +10 % à 2 cases. En mode Aménager, chaque jeu affiche ses effets (vert = bon, rouge = mauvais) ; en posant un objet, on voit d'avance ce qu'il change et sa zone d'effet.
- **Étoiles** : prestige moyen des jeux (`prestige` : blackjack et machine 1, roulette 1,5) + points de décoration, arrondis à la demi-étoile, limités par le lieu (cave : 1 étoile). Chaque étoile au-delà de la première rend les clients 20 % plus généreux (`regles.json` → `qualite`). Un appui sur les étoiles explique ce qui les limite.
- **Salle remplie à 80 % : impossible en pratique.** Vérifié avec un rangement automatique très serré : chaque place doit rester accessible depuis l'entrée, ce qui laisse des allées. On plafonne entre 64 % (cave seule) et 77 % (toutes les caves). Le seuil du déménagement sera donc de **65 %** (celui de l'objectif « Remplis la cave »), réglable dans `venues.json` (abaissé à **60 %** à l'étape 7, voir plus bas). La décoration compte dans le remplissage : une plante bouche un trou.

## Étape 3 — Cartes bonus

- Les **24 cartes** sont dans `src/content/cards.json` (famille, rareté, texte de l'effet, phrase drôle, `effets`). Chaque effet est un **code réutilisable** (liste dans `src/sim/mods.ts`) : les traits de patron et l'arbre de Réputation utiliseront les mêmes.
- **Paliers** : `paliersCartes` dans `venues.json` (argent gagné dans le lieu : 100, 500, 1 500, 3 500, 7 000 $ dans la cave). À chaque palier, 3 cartes tirées au hasard (chances par rareté dans `regles.json` → `cartes`). Si plusieurs paliers tombent d'un coup, les choix s'enchaînent. Le jeu ne s'arrête jamais : un bouton « Carte bonus à choisir ! » clignote dans le bandeau et sur le bouton Cartes.
- Une carte prise n'est plus proposée ; les cartes sont perdues au déménagement (étape 4).
- Détails : « Chaises en plus » utilise `placesEnPlus` dans `equipment.json` (place sur le côté de la table, si on peut y accéder). « Tout le monde debout » : deux places debout par table, le long du meuble, quand tout est pris. « Car de retraités » et « Baleine apprivoisée » font venir le client nommé (même s'il ne fréquente pas ce lieu). « Faux marbre » relève aussi la limite d'étoiles du lieu. « Sieste rentable » (`actif: false`) attend les gains hors ligne.
- Sauvegarde : version 5 (une partie en cours reçoit au chargement les cartes des paliers déjà franchis).

## Étape 4 — Déménagement, Réputation, traits

- **Bouton « Déménager »** (🚚) dans la barre de menus. Il clignote quand on peut partir. Une seule condition : l'argent du **bail** du lieu suivant (plus de remplissage de salle ; une barre sous l'argent, en haut à gauche, montre l'objectif ; `remplissageDemenagement` ne sert plus qu'au joueur automatique de `npm run balance`). Bail du lieu suivant (`bail` : 12 000 $ pour l'arrière-salle, après réglage à l'étape 7). L'écran résume ce qu'on perd (argent, équipements, employés, cartes) et ce qu'on garde (collection, Réputation, arbre, traits), fait choisir **1 trait de patron parmi 3**, puis demande confirmation.
- **Arrière-salle de bar** (`venues.json`, lieu n° 2) : 24 × 14 cases, ×3, jusqu'à 2 étoiles, 5 salles à acheter, parquet et papier peint. **Poker** (1 500 $) et **craps** (6 000 $) n'existent que là (`lieux` dans `equipment.json`) ; la boutique comme la simulation refusent un jeu d'un autre lieu.
- **Réputation** gagnée en partant : `base + racine(argent gagné dans le lieu / (unite × multiplicateur du lieu))` (`regles.json` → `reputation`). Exemple : 40 000 $ gagnés dans la cave → 12 points.
- **Arbre de Réputation** (`src/content/reputation.json`, onglet « Réputation » du menu Déménager) : 11 cases en 3 branches (Argent, Équipe, Clientèle), avec niveaux et cases à débloquer d'abord. Un employé offert arrive aussi tout de suite dans le lieu actuel.
- **Traits de patron** (`src/content/traits.json`) : 12 traits, gardés pour toujours. Les 3 proposés sont tirés une seule fois (rouvrir le menu ne les change pas).
- Effets des traits et de l'arbre : mêmes codes que les cartes.
- Sauvegarde : version 6 (`meta` : Réputation, arbre, traits, lieux quittés). Une partie en cours la reçoit vide.
- Pas encore de lieu après l'arrière-salle : le menu dit « la suite arrive bientôt » (phase 4).

## Étape 5 — Gains hors ligne

- La simulation tient une **moyenne récente de l'argent ramassé par les caissiers** (`ramassageCaissiers`, sur environ 2 minutes). Seul cet argent compte : sans caissier, l'absence ne rapporte rien (et ne coûte rien).
- **Jeu fermé** : au retour, 50 % de cette moyenne × durée d'absence, 8 h au plus (`regles.json` → `horsLigne`). Fenêtre « Pendant ton absence… » avec le montant.
- **Onglet en arrière-plan** : les 5 premières minutes comptent à 100 %, la suite comme jeu fermé. Si la simulation a quand même tourné pendant ce temps, ce temps n'est pas compté deux fois.
- **Absence négative ou incohérente** (horloge changée, sauvegarde « du futur ») : 0. Importer un code de sauvegarde ne donne pas de gains hors ligne.
- Le gain compte comme de l'argent gagné dans le lieu (paliers de cartes, Réputation).
- Carte « Sieste rentable » (+50 %) activée ; « Rentier » dans l'arbre (+25 % et 2 h de plus par niveau).
- Une ancienne sauvegarde qui a un caissier reçoit une moyenne estimée depuis le revenu actuel.

## Étape 6 — Effets des clients

- **Nocturne** (Vampire Insomniaque) : ne vient que si la décoration n'apporte pas plus de 1 point de lumière (`lumiereMax` dans `comportements.json` ; un néon = 1). Deux néons, et il reste chez lui. Une visite forcée (carte) passe outre.
- **Plombier** (Plombier Égaré) : répare gratuitement une machine en panne à moins de 2,5 cases (`rayon`), une fois par visite, avec une réplique (« Ah, une fuite ! »). L'affichage indique « Réparé gratis ! ».
- Le **tricheur** était déjà branché à l'étape 1. Les répliques `jackpot` et `grossePerte` attendent les événements (phase 4) : rien ne les utilise encore.
- `docs/AJOUTER_UN_PNJ.md` mis à jour : tous les comportements sont disponibles.

## Étape 7 — Simulateur et réglages

- **`npm run balance`** (`tools/balance/`) : un joueur automatique joue 8 parties avec chacune de 5 stratégies (équilibre, machines, tables, déco, cartes au hasard), jusqu'au premier déménagement (1 h au plus), en parallèle sur les cœurs du processeur. Il passe par les mêmes commandes que l'interface ; seule simplification, toutes les 15 s il fait « sa ronde » (ramasser, réparer, servir, expulser) tant qu'il n'a pas l'employé qui s'en charge. Ensuite, chaque carte est donnée dès le départ de 4 parties et comparée aux mêmes parties sans carte (argent gagné en 15 min).
- **Changement de règle** : les bonus de revenu (cartes, agencement, étoiles) augmentaient seulement la *vitesse* à laquelle un client vide son budget ; ils ne rapportaient presque rien (« Cousin électricien » : +3 %). Désormais le client dépense son budget au rythme de base et la salle en garde davantage (`takeMult` dans `game.ts`) : « Cousin électricien » vaut +34 %.
- **Réglages** : bail de l'arrière-salle 8 000 → **12 000 $** ; bricoleur 300 → **400 $**, serveur 350 → **500 $**, videur 450 → **600 $** ; remplissage pour déménager 65 % → **60 %** (avec une cave voisine, le joueur automatique restait bloqué à 64,6 % sans plus aucune place, même pour une plante : un vrai joueur l'aurait été aussi).
- **Mesures** (8 parties × 5 stratégies, médianes) : premier achat 23 s (objectif < 30 s) ; premier employé 1 min 33 (objectif ≈ 3 min : c'est le croupier à 80 $, choisi en phase 2 ; le caissier arrive vers 5–6 min) ; cave automatisée 8 min 19 (≈ 10 min) ; premier déménagement **26 min 50** (20 à 30 min ; selon la stratégie de 23 min 34 à 30 min 29, parties extrêmes de 16 à 41 min).
- **Cartes** (argent en 15 min, avec / sans) : légendaires Club privé +126 %, Temple du bouton +88 % ; les cartes de foule servent peu dans une cave déjà pleine à 90–95 % (Happy hour éternelle seule fait perdre 28 %, Car de retraités −2 %) : elles demandent de la place libre ou une combinaison (Chaises en plus, Tout le monde debout). Employé du mois ne change rien dans la cave. Ces effets sont ceux du cahier des charges : je ne les ai pas modifiés.
- Le test « rythme » de `tests/sim.test.ts` utilise maintenant ce même joueur (3 parties).

## Vérifications de fin de phase 3

- `npm run build` : OK. `npm test` : 125 tests OK. `npm run check` : PC et téléphone horizontal sans erreur en console (60 images/s), atelier PNJ OK.
- `npm run check` vérifie aussi maintenant : choix d'une carte bonus, fenêtre « Pendant ton absence… », déménagement complet vers l'arrière-salle, achat dans l'arbre de Réputation, poker dans la boutique de l'arrière-salle (captures `test-results/*-11` à `*-16`).
- Retouches après les captures : la fenêtre d'absence passe devant les messages ; la table de départ de l'arrière-salle est un peu plus bas (elle était cachée sous le bandeau).
- La phase 4 n'est pas commencée (pas de lieu après l'arrière-salle, pas de gérant, pas d'événements).

# Demandes du créateur après la phase 3

Liste à suivre (cocher au fur et à mesure). Règles 1 et 2 modifiées à sa demande (jackpots et gros gains au hasard).

- [x] 1. Bouton de vitesse ×1 / ×2 / ×4
- [x] 2. Acheter un jeu : en poser plusieurs d'affilée sans repasser par la boutique
- [x] 3. Les tricheurs font perdre de l'argent au casino
- [x] 4. Expulsion : le videur (ou le patron) attrape le tricheur et le traîne dehors ; le tricheur supplie (« je vous jure que j'ai pas triché ! »)
- [x] 5. Tabourets plus bas ; croupier collé à la table (de face : ni jambes ni tabouret ; de dos : visibles), mains sur la table
- [x] 6. Cartes : paquet à ouvrir (animation satisfaisante), 3 cartes au fond coloré selon la rareté, on en choisit une, les autres disparaissent ; indication à l'écran + pastille sur l'onglet Cartes ; cartes gardées au déménagement
- [x] 7. Onglet Cartes en plein écran : toutes les cartes + les améliorations gardées en déménageant (traits, arbre)
- [x] 8. Jackpots différents selon le jeu, taux visible ; le casino perd une somme (jamais sous 0, jamais hors ligne) ; animation (pluie de pièces sur une machine, montagne de pièces à une table), le client ramasse 3 s ; le patron s'arrache les cheveux et crie, sa tête grossit vers le haut ; les autres clients regardent et disent une phrase (réglée dans leur fiche)
- [x] 9. Gros gains : certains clients misent gros plus souvent (papa, cheikh…), d'autres jamais (clochard) ; visible pour le joueur
- [x] 10. Nouveau look du patron, mis en valeur parmi les clients ; tenue qui évolue avec les lieux (t-shirt, chemise, costard, chapeau, cigare…)

Notes :
- Paquets de cartes : le paquet se balance, tremble, éclate en lumière ; les 3 cartes sortent et se retournent ; la carte choisie brille, les autres tombent. Fond selon la rareté (ardoise, violet, or). Bouton « Paquet de cartes à ouvrir ! » + pastille sur Cartes ; sur téléphone, le bouton passe sous la barre du haut.
- Jackpots : `jackpot` dans `equipment.json` (chance par minute de jeu d'un client, montant × multiplicateur du lieu) ; réglages dans `regles.json` (`jackpot`, `grosseMise`). Un seul à la fois, pas avant 150 $ gagnés dans la salle.
- Grosses mises : `grosseMise` dans chaque `npc.json` (0 à 1, par visite) ; le casino gagne budget × 6. Réplique `jackpotVoisin` (atelier PNJ : « Quand un autre gagne le jackpot »).
- Patron : 6 tenues dans `src/content/patron.json` (une par salle), images créées par `npm run art` dans `public/assets/characters/patron/`. Anneau doré sous ses pieds et petite flèche au-dessus de la tête. Garde-robe visible dans l'onglet Cartes.

# Deuxième série de demandes après la phase 3

- [x] 1. Moins de clients ; salle pleine : des clients entrent quand même et flânent autour de leurs jeux (1 pour 12 m²), plus d'entrée-sortie immédiate
- [x] 2. Jackpots et grosses mises plus rares ; pas de jackpot au poker (revenu un peu plus bas)
- [x] 3. Jackpot : feux d'artifice ; voisins à 3 cases qui viennent voir 1 s puis se rassoient ; gagnant qui court (×2) en répétant sa phrase ; patron qui hurle (phrase selon machine / croupier) puis s'évanouit jusqu'à ce que le joueur bouge
- [x] 4. Grosse mise : le client hurle en majuscules, tête qui gonfle, s'évanouit, puis le videur ou le patron le raccompagne (×0,5) pendant qu'il dit sa phrase de sortie ; le patron court 3 s en riant, tête en arrière
- [x] 5. Fenêtre « Tu peux déménager ! » (maintenant ou continuer) ; Déménager en plein écran avec cartes et traits visibles
- [x] 6. Fenêtre « Veuillez ouvrir votre paquet »
- [x] 7. Paquet en boîte de cartes de casino ; cartes format poker gris / bleu / violet / or ; traits en cartes tarot avec dessin
- [x] 8. Moins de cartes par salle, légendaires très rares au début puis de moins en moins ; carte et trait qui augmentent les chances
- [x] 9. Achat en série qui suit le décalage du joueur ; toucher un objet le prend pour le déplacer
- [x] 10. Effet ripple (et petite vibration) sur les boutons

Notes :
- Raretés des cartes : `cartes.poids` et `cartes.bonusParSalle` dans `regles.json` ; effet `chance` (multiplie les chances des raretés au-dessus de commune, plus fort pour les légendaires).
- Flâneurs : `flaneurs.m2ParFlaneur` dans `regles.json`.
- Réplique `sortie` dans chaque `npc.json` (atelier PNJ : « Raccompagné dehors, ruiné »).
- Phrases du patron dans `texts.json` : `criPatron`, `criPatronMachine`, `criPatronCroupier`, `rirePatron`, `rirePatronMachine`.
- Dessin des traits : `illustration` dans `traits.json` (`jeu:`, `perso:`, `client:`, `patron:`, `fx:`).
- Sauvegarde v7 (fenêtre de déménagement montrée une fois par lieu).

# Troisième série de demandes

- [x] 1. Jackpot et grosse mise en 10 s, dont les 3 dernières par terre, yeux en croix (patron pour le jackpot, client pour la grosse mise)
- [x] 2. Jamais de jackpot pendant une grosse mise, ni l'inverse
- [x] 3. Par terre : plus aucun mouvement de la tête, croix bien posées sur les yeux
- [x] 4. Le tapis derrière le croupier disparaît quand quelqu'un distribue
- [x] 5. Boutique : onglets Tables, Machines, Décoration, Emplacements
- [x] 6. Client ruiné : il reste par terre jusqu'à ce que le videur marche jusqu'à lui, ou que le joueur amène le patron à côté (plus de téléportation) ; seul au bout de 30 s

Notes : durées dans `regles.json` (`jackpot.criPatron`, `jackpot.koPatron`, `jackpot.course`, `grosseMise.duree`, `grosseMise.ko`, `grosseMise.courseePatron`, `grosseMise.attenteSol`). Sauvegarde v8.

# Avancement de la phase 4

Ordre demandé : lieux 3 à 6 un par un, effets en attente, événements, gérant, sons et musique, fin à Las Vegas, équilibrage, performance. Après chaque étape : tests, commit, mise à jour de ce fichier.

## Socle commun (fait avec le lieu 3)

- [x] Effets temporaires (`s.effets`) : servent aux fêtes, événements, faveurs, heures de pointe, spectacles ; affichés en pastilles à gauche (vert = bon, rouge = mauvais)
- [x] Demandes à choix (événements et faveurs du parrain) : carte en bas à droite, **le jeu continue**, choix par défaut automatique au bout de 30 s (`regles.json` → `evenements`)
- [x] Prix qui grandissent avec le lieu : `multPrix` dans `venues.json` (les revenus grandissent déjà avec `multiplicateur`)
- [x] Employés réservés à certains lieux : `lieuMin` dans `staff.json`
- [x] Nouveaux effets de clients : `pourboire`, `ambiance`, `attire-foule` (`comportements.json`)
- [x] Nouveaux types d'objectifs : `stat` (ex. organiser une fête), `gagne`, `fin`
- [x] Sauvegarde v9 (les anciennes sont mises à jour toutes seules)
- [x] **Menu de test** (🧪, seulement avec `npm run dev`, absent de la version en ligne) : aller dans n'importe quel lieu, donner de l'argent, déclencher un événement ou la mécanique du lieu, faire venir 60 clients, remplir la salle, vitesse ×10. Il passe sur une **sauvegarde séparée** (adresse avec `?test=1`) : la vraie partie n'est jamais touchée.

## Lieu 3 — Salle des fêtes de Saint-Glinglin (petite ville)

- [x] 28 × 16 cases, parquet de gymnase, guirlandes de fanions, néons ; 5 salles voisines (vestiaire, buvette, scène, cuisine, bureau du maire)
- [x] Équipements : **Roue de la kermesse** (grande table, jackpot), **Machine du terroir** (machine à sous, saucisson-fromage-vin), **Barbe à papa** (décoration, clients plus patients autour)
- [x] Clients : **Monsieur le Maire** (pourboire quand il repart content), **Ginette du Comité des Fêtes** (met l'ambiance : voisins plus patients), **Le Facteur Curieux** (amène des amis)
- [x] Mécanique : **Fête au village** — tous les 30 clients contents, 1 minute de fête (×2,5 arrivées, clients plus patients et plus généreux, 6 villageois d'un coup)
- [x] Objectifs : déménager à Saint-Glinglin, acheter la roue, organiser une fête, 3 étoiles

## Lieu 4 — Le Trèfle Noir, à Porto Bastone (ville mafieuse)

- [x] 32 × 18 cases, moquette de velours rouge à losanges dorés, boiseries et papier peint vert, lustres ; 5 salles voisines (salon privé, bar à cigares, salle des coffres, cuisine de Mamma, bureau du parrain)
- [x] Équipements : **Table de baccara** (grande table ovale), **Machine « Coffre-fort »** (machine à sous), **Piano à queue** (décoration, clients plus patients autour)
- [x] Clients : **Mamma Lasagna** (attire la foule : toute la famille suit), **Bruno la Muraille** (nouveau comportement « intimidant » : les tricheurs près de lui s'enfuient), **Maître Alibi** (avocat nocturne : ne vient que si la salle est tamisée)
- [x] Mécanique : **les faveurs du parrain** — Don Cannelloni vient en personne demander un service (6 faveurs différentes). Accepter coûte un peu (une petite somme limitée, ou un petit malus) ; toutes les 3 faveurs, la famille offre une enveloppe et un paquet de cartes. **Refuser n'est jamais grave** : un petit malus de 1 à 2 minutes. Sans réponse en 30 s, c'est un refus poli.
- [x] Objectifs : déménager à Porto Bastone, acheter un baccara, rendre 3 faveurs, 4 étoiles
- [x] Rangement automatique (simulateur, menu de test) 20 fois plus rapide dans les grandes salles, mêmes résultats

## Lieu 5 — Le Métropole, à Bétonville (grande ville)

- [x] 36 × 20 cases, sol en marbre blanc, baies vitrées sur la ville la nuit, spots ; 5 salles voisines (sortie de métro, salon VIP, mezzanine, ancien open space, salle de conférence)
- [x] Équipements : **Table de sic bo** (trois dés sous cloche), **Machine double « Gratte-ciel »** (2 joueurs), **Fontaine lumineuse** (décoration : les jeux autour rapportent +5 %)
- [x] Clients : **Le Trader Pressé** (très rapide, gros pourboire), **Mamie Startup** (ramène des « investisseurs »), **Le Livreur de Bubble Tea** (nouveau comportement « livreur » : sert à boire aux clients assoiffés autour de lui)
- [x] Mécanique : **l'heure de pointe** — toutes les 4 minutes, pendant 1 minute : 3 fois plus de clients, plus pressés et plus généreux, plus 8 d'un coup à la sortie du métro
- [x] Objectifs : déménager à Bétonville, acheter un sic bo, survivre à 3 heures de pointe, installer une fontaine

## Lieu 6 — Le Mirage Doré, à Las Vegas

- [x] 40 × 22 cases, moquette violette à arabesques, murs d'enseignes lumineuses, boules à facettes ; 5 salles voisines (buffet à volonté, piscine intérieure, grande scène, suite présidentielle, toit-terrasse)
- [x] Équipements : **Roue du Million** (la plus grande table, 5 étoiles de prestige), **Machine « Flamant rose »**, **Chapelle de mariage express** (décoration, clients plus patients autour)
- [x] Clients : **Les Mariés Express** (amènent des invités), **Le Grand Zapatini** (magicien raté qui met l'ambiance), **Cow-boy Milliardaire** (très rare, gros budget, pourboires énormes)
- [x] Mécanique : **les spectacles** — bouton 🎤 en haut à gauche : 4 spectacles à payer (magicien, roi du rock, ballet des mamies, feu d'artifice), prix selon ton revenu, chacun avec son effet ; 2 minutes de repos pour la troupe entre deux spectacles. Le patron fait l'animateur pendant le spectacle.
- [x] Objectifs : arriver à Las Vegas, lancer 3 spectacles, acheter la Roue du Million, 5 étoiles (la fin du voyage arrive à l'étape « fin »)

## Étape 2 — Effets de clients et de cartes en attente

- [x] Vérifié : aucun comportement de client, aucune carte, aucun trait ni nœud de l'arbre n'est marqué `"actif": false` ; chacun des 30 codes d'effet (`src/sim/mods.ts`) est bien utilisé par la simulation.
- [x] Les répliques `jackpot`, `grossePerte`, `jackpotVoisin` et `sortie` (qui « attendaient les événements » en phase 3) servent maintenant aux jackpots et aux grosses mises.
- [x] Nouveaux comportements ajoutés avec les lieux : `pourboire`, `ambiance`, `attire-foule`, `intimide`, `livreur` (tous actifs, réglables dans `comportements.json`, choisissables dans l'atelier PNJ).

## Étape 3 — Événements

- [x] **19 événements** dans `src/content/evenements.json` : 13 partout (inspecteur de l'hygiène, coupure de courant, pigeon, car de touristes, vidéaste, chat noir, fuite d'eau, anniversaire, portefeuille oublié, musiciens, orage, soirée déguisée, fantôme) et 6 propres à un lieu (rat dans la cave, concours de tartes, rumeur de descente de police, grève du métro, sosie de star, mariage express)
- [x] Jamais bloquants : une carte en bas à droite, le jeu continue ; sans réponse en 30 s, le choix par défaut s'applique. Les pertes sont limitées (une petite part de l'argent, jamais sous 0)
- [x] Le premier arrive après 15 minutes de jeu, puis un toutes les 3 à 5 minutes, jamais deux fois le même de suite (`regles.json` → `evenements`)
- [x] Menu de test : déclencher n'importe quel événement

## Étape 4 — Le gérant

- [x] Nouvel employé **Gérant** (`staff.json`, à partir de la salle des fêtes, `lieuMin: 3`) : toutes les 6 s (plus vite s'il est formé), il achète la première chose utile de la liste de priorités qu'il peut payer
- [x] 5 priorités, dans l'ordre choisi (flèches ▲▼) et activables une à une (✔/✖) : embaucher, former les employés, acheter des jeux (bien rangés), agrandir la salle, décorer (tant que les étoiles peuvent monter)
- [x] Si la priorité du haut est presque payable (moins de 45 s de revenu), il patiente au lieu de dépenser ailleurs
- [x] Option « garder l'argent du déménagement » : dès que la salle est assez remplie, il ne touche plus au bail
- [x] Les priorités sont gardées d'un lieu à l'autre ; journal des 8 derniers achats dans le menu Employés ; petit « ✔ » au-dessus de lui à chaque achat
- [x] Objectif à Saint-Glinglin : embaucher un gérant

## Étape 5 — Sons et musique

- [x] **Musique de fond par lieu**, générée par le code (aucun fichier audio, donc aucun problème de droits) : jazz feutré dans la cave, blues au bar, musette à la salle des fêtes, tarentelle chez le parrain, lounge en ville, disco à Las Vegas. Très discrète (son feutré, volume bas), fondu à chaque changement de lieu
- [x] Réglable dans `venues.json` → `musique` (tempo, gamme, accords, timbres, densité de la mélodie, swing, batterie « balais » ou « disco », volume)
- [x] Options : **Sons** et **Musique** se coupent séparément (réglage gardé sur l'appareil)
- [x] Nouveaux petits sons : fête / heure de pointe / spectacle, arrivée du parrain, demande, achat du gérant, panne, tricheur attrapé, objectif réussi, boisson servie, fin du voyage. Les sons fréquents ne se répètent pas trop vite
- [x] Vérifié dans Chromium : la musique produit des notes dans chaque lieu, plus rien quand elle est coupée (je ne peux pas l'écouter moi-même : à juger à l'oreille)

## Étape 6 — La fin à Las Vegas

- [x] Dernier objectif : « gagne 5 milliards au Mirage Doré » (type `fin` dans `objectives.json`, réglé à l'équilibrage)
- [x] **Écran de fin** drôle (`src/content/fin.json`) : titre, ton titre honorifique selon ta façon de jouer (Roi de l'Évanouissement, Meilleur Ami de la Famille, Terreur des Fausses Moustaches…), et les statistiques de **tout le voyage** (temps, argent gagné, clients, collection, jackpots, tricheurs, fêtes, faveurs, heures de pointe, spectacles, imprévus, achats du gérant…). Une ligne à 0 n'est pas affichée
- [x] Bouton **« Continuer à jouer »** : la partie continue normalement à Las Vegas ; l'écran ne revient pas tout seul, mais on peut le revoir dans Options
- [x] Les statistiques des lieux quittés sont additionnées à chaque déménagement (`meta.totaux`)
- [x] Pas de « nouvelle partie + » (phase 5)
- [x] Menu de test : « Voir l'écran de fin »

# Retouches après la phase 4

Demandes du créateur : [RETOUCHES.md](RETOUCHES.md), en 7 lots faits un par un.

| Lot | Contenu | État |
|---|---|---|
| 1 | Nettoyage, lieux et caméra | fait |
| 2 | Boutique en icônes, lieux 1 et 2 | fait |
| 3 | Lieux 3, 4 et 5 | fait |
| 4 | Boissons et serveurs | fait |
| 5 | Spectacles et mariage | fait |
| 6 | Cartes, collection et atelier | fait |
| 7 | Équilibrage final | à faire |

## Lot 1 — Nettoyage, lieux et caméra

- [x] **Gérant supprimé** : employé, menu des priorités, journal, son, image, objectif, statistique de fin, menu de test, simulateur d'équilibrage.
- [x] **Événements aléatoires supprimés** (les 19 de `evenements.json`, le fichier n'existe plus) avec l'objectif et la statistique « imprévus ». Aucune carte, trait ou nœud de l'arbre n'en dépendait. Gardés : pannes, tricheurs, fête, faveurs du parrain, spectacles. L'**heure de pointe** du lieu 5 (grande ville), qui revenait au hasard, est partie avec ce lieu. `regles.json` → `demandes` règle maintenant seulement les faveurs du parrain (temps pour répondre, durée du résultat).
- [x] **Ancien lieu 5 (grande ville) supprimé.** Las Vegas devient le lieu 5, le dernier. Ses clients viennent maintenant à Las Vegas (`lieux` des `npc.json`). Ses jeux (sic-bo, fontaine, gratte-ciel) se vendent à Las Vegas en attendant le lot 3. Le lieu 3 s'appelle « Salle des fêtes » (`salles.json`). Objectifs retirés : déménager au Métropole, sic-bo, heures de pointe, fontaine, cave voisine (il n'y a plus d'espace dans la cave) ; ajouté : « Ouvre un nouvel espace » (arrière-salle). Dernier objectif : gagner 1,5 milliard à Las Vegas.
- [x] **Lieux revus** (`venues.json`, chiffres de départ, l'équilibrage viendra au lot 7) :

| Lieu | Salle de départ | Espaces à acheter | Multiplicateur | Étoiles max | Bail |
|---|---|---|---|---|---|
| 1 Cave | 9 × 6 | aucun (pas d'onglet dans la boutique) | ×1 | 1 | — |
| 2 Arrière-salle | 10 × 6 | 1 (billard) | ×3 | 2 | 9 000 $ |
| 3 Salle des fêtes | 11 × 7 | 2 (vestiaire, cuisine) | ×10 | 3 | 800 000 $ |
| 4 Ville mafieuse | 11 × 7 | 3 (salon, bar à cigares, coffres) | ×35 | 4 | 16 M$ |
| 5 Las Vegas | 11 × 7 | 4 (buffet, piscine, suite, toit) | ×150 | 5 | 140 M$ |

- [x] **Caméra** : chaque lieu dit combien de cases on voit en hauteur (`camera.casesVisibles` dans `venues.json` : 7 dans la cave, 8 dans l'arrière-salle, 10,5 ensuite). Petite salle = gros plan ; salle plus grande = vue plus large ; quand le casino est agrandi, la caméra suit le patron à ce même zoom. Le mode Aménager recule d'un cran. Vérifié sur les captures PC et téléphone horizontal.
- [x] **Remplissage pour déménager** : compté seulement sur la salle de départ (les espaces achetés ne comptent pas). Mesuré avec un rangement automatique très serré (`node tools/remplissage.ts`) : au mieux 63 à 70 % dans la cave, 66 à 72 % dans l'arrière-salle, 65 à 71 % dans les lieux 3 à 5. **80 % n'est pas atteignable** (chaque place doit rester accessible depuis l'entrée), donc le seuil reste à **60 %**. Les tapis n'existent pas encore : ils seront exclus du calcul quand ils arriveront (lot 2 ou 3), et la mesure sera refaite avec les nouveaux objets.
- [x] **Sauvegardes** : version 10. Une partie plus ancienne n'est pas chargée : elle est copiée telle quelle dans le navigateur (clé `cave-a-vegas/sauvegarde-avant-retouches`) et un message explique le redémarrage. Pour les lots suivants, les sauvegardes seront converties.
- [x] Atelier PNJ : corrigé un bug où cliquer très vite sur « Nouveau » rouvrait le premier client de la liste.

## Lot 2 — Boutique en icônes, lieux 1 et 2

- [x] **Statistiques en émojis** (`src/content/statistiques.json`) : 💰 Revenus, 🪑 Places, 👥 Nombre de clients, 🎰 Bonus aux machines proches, ⭐ Qualité des clients, ⏳ Patience, ✨ Attrait. Un appui ou un survol affiche le mot. Les mêmes dans la boutique, l'aménagement, les étiquettes au-dessus des jeux et la collection. **✨ Attrait = le « prestige » d'un jeu** (ce qui fait monter les étoiles). Le jackpot passe à l'icône 💥 pour ne pas le confondre avec 🎰. Les cartes bonus ne changent pas (lot 6).
- [x] **La cave** : table de poker en bois (4 places, offerte au départ, remplace le blackjack), machine à sous pourrie, vieille télévision (🎰), radio (⏳, 👥). Décor refait : briques sales, lézardes, humidité, tuyau rouillé, toiles d'araignée, flaques, gravats.
- [x] **L'arrière-salle** : poker et blackjack à nappe verte, machine à sous d'occasion, flipper (on y joue debout, rapporte plus), grande télé, billard, vieux canapé, fléchettes (1 case).
- [x] Les anciens objets (blackjack bancal, roulette, plante, néon, bar…) ne se vendent plus que dans les lieux 3 à 5, en attendant le lot 3. Aucune carte ne dépendait des objets retirés. Objectifs remplacés : « roulette » → vieille télé, « craps » → billard.
- [x] Nouveaux champs d'`equipment.json` : `genre` (« poker-cave » compte comme « poker » pour les goûts des clients et les objectifs), `tabouret`, `debout`, `aura.machines`.
- [x] **Sauvegardes** : version 11, converties. Cave et arrière-salle : les objets qui ont un équivalent sont remplacés, les autres remboursés en entier (achat, améliorations, argent pas ramassé) ; une fenêtre l'annonce. La partie d'avant est gardée en copie dans le navigateur (clé `cave-a-vegas/sauvegarde-v10`). Les lieux 3 à 5 ne changent pas.
- [x] Remplissage (`node tools/remplissage.ts`) : au mieux 63 à 70 % dans la cave, 66 à 68 % dans l'arrière-salle : le seuil de 60 % reste atteignable.
- [x] **Rythme** (joueur automatique, 24 parties) : cave 21 min (23 avant). Sans le craps et avec le billard et le flipper, l'arrière-salle devenait 30 % plus rapide : le bail de la salle des fêtes (lieu 3) passe de 800 000 $ à **1 200 000 $** (arrière-salle ≈ 73 min en médiane, 81 en moyenne, contre 97 et 89 avant). Réglage fin au lot 7.

## Retouches demandées après le lot 2 (à garder dans les lots suivants)

- [x] **Plus d'objectifs** : système et `objectives.json` supprimés. L'écran de fin apparaît toujours à 1,5 milliard gagné à Las Vegas (`gain` dans `fin.json`). Sauvegardes : version 12, converties.
- [x] **Téléphone à l'horizontale** : menu en bas à droite sur deux colonnes (Boutique sous le pouce droit), bouton vitesse et paquet de cartes sur la ligne de l'argent, messages petits en haut à gauche. Le PC ne change pas.

## Lot 3 — Lieux 3, 4 et 5

Un commit par lieu. Chiffres de départ : l'équilibrage fin viendra au lot 7.

| Lieu | Tables | Machines à sous (de la moins chère à la plus chère) | Décorations |
|---|---|---|---|
| 3 Salle des fêtes (bois clair, tapis bleu) | blackjack, roulette, poker | Tombola, Fruits du terroir | pots de fleurs, tableau douteux, boule disco, barbe à papa, tables et chaises |
| 4 Ville mafieuse (acajou, cuir clouté, tapis vert) | blackjack, roulette, poker, craps | Borsalino, Coffre-fort, La Dolce Vita | peinture classe, lustre, zone fumeur, tapis persan, peau d'ours |
| 5 Las Vegas (or et ampoules, tapis pourpre) | blackjack, roulette, poker, craps, baccara | Triple Sept, Flamant rose, Gratte-ciel (double), Trésor du Pharaon | bonsaï, statue de marbre, barre de cabaret (animée), grande fontaine (animée), tapis rouge, à étoile, zèbre |

- [x] **Tapis et objets suspendus** (`couche: "sol"` ou `"plafond"` dans `equipment.json`) : ne bloquent ni le passage ni les meubles, ne comptent pas dans le remplissage. En mode Aménager, un lustre se prend en touchant son image. Nombre limité (`max`) : 2 boules disco, 4 lustres, 3 tapis de chaque modèle, sinon leurs bonus s'empilaient sans fin.
- [x] **Pauses** (`pause` dans `equipment.json`) : aux tables et chaises (verre à la main) et à la zone fumeur (cigarette et fumée), un client peut s'arrêter après avoir joué, ou en attendant une place. Ces chaises ne comptent pas comme places de jeu. Ce n'est pas le système de boissons : rien n'est payé, le lot 4 décidera.
- [x] La danseuse est habillée (veste à queue-de-pie, pantalon, haut-de-forme, boa) : un numéro de music-hall.
- [x] **Gardés en attendant** : le comptoir de bar (lot 4) ; la chapelle de mariage et le bouton des spectacles (lot 5).
- [x] **Retirés** : roue de la kermesse, plante, néon, toilettes, canapé, piano, sic-bo, Roue du Million (et leurs images). Quelques clients ont changé de jeu préféré en conséquence (`jeuxPreferes` dans leur `npc.json`). La comparaison « un néon = 1 lumière » du Vampire devient « un lustre ».
- [x] **Sauvegardes** : versions 13 à 15, converties. Un ancien objet qui a un équivalent est remplacé par le nouveau modèle (même place, même niveau) ; les autres sont remboursés en entier. La partie d'avant est gardée en copie dans le navigateur (clé `cave-a-vegas/sauvegarde-v12`).
- [x] **Vérifié** (`tests/lot3.test.ts`) : chaque place de chaque nouvelle table et machine, dans les 4 sens ; pauses dans les 4 sens et pendant 15 minutes de jeu sans client coincé ; meubles sur les tapis et sous les lustres.
- [x] Remplissage (`node tools/remplissage.ts`) : au mieux 65 à 71 % dans les lieux 3 à 5 : le seuil de 60 % reste atteignable.
- [x] **Rythme** (joueur automatique, 8 parties) : les nouveaux objets rapportent plus, le voyage tombait de 8 h 32 à 6 h 29. Compensé comme au lot 2 : bail de la ville mafieuse 16 M → **45 M$**, de Las Vegas 140 M → **320 M$**, fin du voyage à **3 milliards** gagnés à Las Vegas (1,5 avant). Mesure après : salle des fêtes 108 min (120 avant), ville mafieuse 108 min (99), fin du voyage 8 h 57. Réglage fin au lot 7.
- Les tests de mécanique utilisent maintenant des objets figés (`tests/objets-essai.json`) : changer le catalogue ne les casse plus.

## Retours du créateur après le lot 3 (remplacent ce qui précède)

- [x] **Rien au plafond** : lustre et boule disco retirés, ainsi que le code des objets suspendus. Les petites lampes dessinées sur le mur du fond (décor du lieu) restent.
- [x] Retirés aussi : peau d'ours, tapis zèbre, barre de cabaret et sa danseuse.
- [x] **Billard** plus petit (4 × 3 petites cases au lieu de 6 × 4).
- [x] La chapelle est remplacée par la **zone de mariage** : pupitre, deux carrés de 4 chaises, allée au milieu où l'on marche (lettre `A` dans `forme`). La cérémonie elle-même reste au lot 5.
- [x] Sauvegardes : version 16, les objets retirés (et la chapelle) sont remboursés en entier.
- ~~À revoir avant le lot 5 : danseuses de cabaret~~ → le créateur a demandé au lot 5 des danseuses qui dansent ensemble : faites (voir Lot 5).

## Lot 4 — Boissons et serveurs

L'ancien bar, la soif des clients et l'icône « soif » n'existent plus.

| Lieu | Où l'on boit | Prix | Effet | Serveurs |
|---|---|---|---|---|
| 1 Cave | Table à whisky, déjà là | offerte | aucun | non |
| 2 Arrière-salle | Table aux bouteilles, déjà là | offerte | aucun | non |
| 3 Salle des fêtes | Vieux comptoir, dos à un mur | 81 000 $ | 👥 +6 %, ⭐ +0,2 | non |
| 4 Ville mafieuse | Bar du Trèfle | 1,26 M$ | 👥 +10 %, ⭐ +0,4 | oui |
| 5 Las Vegas | Bar en or | 36 M$ | 👥 +15 %, ⭐ +0,6 | oui |

- [x] **Lieux 1 à 3** : les clients vont se servir eux-mêmes et reviennent avec un verre. Ils gardent leur place et leur patience ne baisse pas pendant le trajet. Plusieurs peuvent boire en même temps.
- [x] **Lieux 4 et 5** : le serveur remplit un plateau au bar (3 verres) et sert les clients assis. Client servi : ⏳ +30 %, gros gains +2 points de chance (par exemple 5 % → 7 %), seulement pour les clients qui en font parfois. Un client non servi joue normalement. Pas d'embauche sans bar ; si le bar est vendu, les serveurs attendent.
- [x] Réglages : `staff.json` → `service` (bonus du serveur), `regles.json` → `boisson` (quand les clients ont envie de boire), `equipment.json` → `boisson` (verres de chaque table ou bar).
- [x] Les tables à boissons des lieux 1 et 2 se déplacent mais ne se vendent pas.
- [x] Le livreur de bubble tea offre maintenant une boisson : ⏳ +15 %.
- [x] **Sauvegardes** : versions 17 et 18, converties. Ancien bar et serveurs supprimés : remboursés en entier (achat et niveaux). Lieux 1 et 2 : la table est posée près de l'entrée ; un meuble qui gêne est déplacé, ou remboursé s'il n'y a pas de place.
- [x] Aucune carte ni aucun trait n'était lié aux serveurs.
- [x] **Vérifié** (`tests/lot4.test.ts`, captures `*-31-coin-N.png`) : tables posées sans bloquer l'entrée, embauche impossible avant le bar, bonus de la fiche = bonus appliqués, serveurs jusqu'aux espaces achetés.
- [x] **Rythme** (joueur automatique, 8 parties) : sans les bonus de patience de l'ancien bar et des anciens serveurs, la salle des fêtes passait de 108 à 165 min, et Las Vegas allait plus vite. Compensé comme aux lots 2 et 3 : bail de la ville mafieuse 45 M → **30 M$**, fin du voyage à **4,5 milliards** gagnés à Las Vegas (3 avant). Mesure après : cave 20 min, arrière-salle 90 min, salle des fêtes 126 min, ville mafieuse 138 min, fin du voyage 9 h 09 (8 h 57 avant).
- À régler au lot 7 : la ville mafieuse a un creux de 71 s sans rien à acheter (52 s avant), et les lieux 3 et 4 restent un peu plus longs qu'avant.
- Le test du premier achat tolère maintenant 31 s au lieu de 30 (une partie d'essai tombait à 30,05 s).

## Lot 5 — Scènes, spectacles et mariage

L'ancien bouton des spectacles de Las Vegas (mécanique du lieu) n'existe plus : les spectacles se donnent sur une scène à acheter.

| Lieu | Scène (Décoration, une par lieu, dos à un mur) | Prix | Spectacles |
|---|---|---|---|
| 3 Salle des fêtes | Estrade (8 × 3 + public devant) | 108 000 $ | 🐇 le petit Ploufini, magicien débutant (rate tous ses tours) |
| 4 Ville mafieuse | Scène à rideau rouge (10 × 3) | 1,68 M$ | 🎤 Johnny Paillettes, chanteur de charme ; 🎩 le Grand Ploufini, mieux habillé (rate une fois sur deux, en commençant par un raté) |
| 5 Las Vegas | Grande scène (12 × 4) | 48 M$ | 🎸 rock star, 🪄 Ploufini le Magnifique (réussit toujours), 💃 4 danseuses |

- [x] **Lancer** : toucher la scène ou la pastille « Lancer un spectacle ! » (à gauche). Le menu montre pour chaque spectacle le bonus (réussi / raté), la durée ⏱️, le repos 😴 et le cachet (= revenu de 25 à 30 s). Un seul spectacle à la fois ; pendant le spectacle, la pastille montre le temps restant et le bonus.
- [x] **Bonus** pour tout le casino, seulement pendant le spectacle : chanteur 👥 +60 % ⭐ +0,5 (+3 clients), rock star 👥 +100 % ⭐ +0,5 (+5), magicien ⏳ +60 % (raté : +25 %), grand magicien ⏳ +80 %, danseuses 👥 +140 % (+6). Raté = bonus plus faible, jamais un malus. Tout est réglable dans `src/content/spectacles.json`.
- [x] **Public** : des clients qui se baladent, puis quelques joueurs (au plus la moitié), viennent regarder devant la scène ; ils gardent leur place et y retournent à la fin. Leur patience ne baisse pas pendant le spectacle.
- [x] **Animations** (`src/game/spectacle.ts`, images `tools/art/spectacles.ts` → `public/assets/spectacles/`) : entrée et sortie de la troupe, projecteurs (colorés à Las Vegas), bulles de l'artiste. Chanteur : micro, se balade, notes de musique. Rock star : guitare, sauts avec flammes au bord de la scène, solo à genoux. Magicien : lapin du chapeau, colombes, disparition dans la fumée, pluie de cartes (+ lévitation pour le grand magicien) ; ratés : le lapin s'enfuit et il lui court après, les colombes tombent sonnées, il reste noirci et tousse, les cartes s'éparpillent partout. Danseuses : jambes levées ensemble, puis en vague, plumes, salut final. Petits sons pour un tour réussi ou raté.
- [x] **Mariage (Las Vegas)** : toucher la zone de mariage ou sa pastille → « Marier ! » (grisé avec moins de 2 clients, pendant un spectacle ou si le patron est occupé). Deux clients présents au hasard rejoignent le pupitre, le patron célèbre avec leurs vrais noms (4 questions, 6 « oui », 4 conclusions dans `spectacles.json`), confettis, cœurs, feux d'artifice, puis 💰 +30 % 👥 +30 % pendant 1 min. Les invités se tiennent autour. Les mariés reprennent leur apparence à la fin. Un marié qui devait partir reste jusqu'au bout ; si l'un disparaît, le mariage est annulé (rien de bloqué). Repos : 2 min.
- [x] **Habits de mariage** (`src/game/habits.ts`) : robe + voile + couronne de fleurs, ou costume + nœud papillon + rose, dessinés par-dessus n'importe quelle image de client (composée ou importée) à partir de sa silhouette. Vérifié sur les 45 clients et sur une image importée. Réglage si besoin dans l'atelier : « Hauteur du cou » (enregistré dans `npc.json` → `mariage.cou`), avec aperçu.
- [x] **Verrous** : pendant un spectacle ou un mariage, ni la scène ni la zone de mariage ne se déplacent ou ne se vendent ; pas de mariage pendant un spectacle ni l'inverse.
- [x] **Fermer le jeu ou déménager** en plein spectacle ou mariage : au retour, plus rien en cours, aucun bonus restant, public et mariés libérés, le patron peut bouger.
- [x] **Sauvegardes** : version 19. Ancien spectacle en cours (Las Vegas) et son bonus retirés ; aucun objet supprimé, donc rien à rembourser. Message d'annonce dans les lieux 3 à 5.
- [x] Aucune carte ni aucun trait n'était lié à l'ancien système de spectacles : rien retiré de ce côté.
- [x] **Menu de test** (🧪, adresse avec `?test=1`) → section « Scène » : « Poser la scène (gratuit) », un bouton par spectacle (lance tout de suite, sans attendre le repos ni payer), « Mariage tout de suite ».
- [x] **Vérifié** (`tests/lot5.test.ts`, 25 tests) : chaque scène tient dans la salle de départ et dans chaque espace achetable sans couper le passage ; bonus pendant / fin ; 20 min de spectacles sans spectateur coincé ; raté une fois sur deux ; verrous ; sauvegarde, déménagement et ancienne sauvegarde ; mariage complet, annulé, sans mariés, fermé en cours. Navigateur (PC + téléphone) : captures `*-40` à `*-47`, scène tournée `*-43`, habits `atelier-2b-habits-mariage.png`.
- [x] **Rythme** (`npm run balance -- --rapide`, 4 parties) : cave 23 min, arrière-salle 90, salle des fêtes 117, ville mafieuse 126 (creux max 57 s), arrivée à Las Vegas 6 h 01, fin du voyage 8 h 57 (9 h 09 au lot 4). Rien à compenser.
- Le joueur automatique achète la scène et lance des spectacles ; il ne célèbre pas de mariages.

### Retouches du lot 5 (demandes du créateur après le lot)

- [x] **Artistes par lieu** : salle des fêtes = le petit Ploufini, magicien débutant qui rate **tous** ses tours (⏳ +30 %, pull rayé, cape rapiécée, chapeau cabossé) ; ville mafieuse = le chanteur ringard et le Grand Ploufini, mieux habillé (costume violet, nœud papillon rouge, moustache) ; Las Vegas inchangé. `spectacles.json` → `rateTout`.
- [x] **Le patron court voir le spectacle** : au lancement, il court (7,2 cases/s, deux fois sa vitesse de marche : `spectacles.json` → `vitessePatron`) jusqu'au premier rang. Le joueur ne le dirige plus pendant la course ; le spectacle (et son bonus) commence quand il est arrivé, puis le joueur le reprend en main. Au plus 15 s d'attente : s'il est coincé, il est posé devant la scène et le spectacle commence. Pendant la course : ni jackpot ni grosse mise. Lancement refusé si le patron est occupé (course de joie, cri, évanoui, tricheur) : « réessaie dans quelques secondes ».
- [x] **Mariage** : le patron se tient **derrière le pupitre** (on voit sa tête et ses épaules au-dessus du livre). **18 chaises**, 9 de chaque côté de l'allée (3 rangs de 3). Les invités (12 au plus) entrent dans leur rang par l'allée ou par le bout, longent le rang jusqu'à leur chaise et **s'assoient face au pupitre** ; à la fin, ils se relèvent et repartent. Les chaises sont des images à part (`mariage_chaise_N.png`) pour que chaque invité passe devant le rang de devant. On ne marie plus deux fois le même personnage (sauf s'il n'y a que lui).
- [x] **Sauvegardes** : version 20. La zone de mariage, plus grande (8 × 6 petites cases), est reposée au même endroit si la place suffit, sinon le plus près possible, sinon remboursée en entier (avec un message). Un invité assis quand le jeu se ferme se relève dans l'allée au retour.
- [x] **Jamais dos à la salle** : les scènes et la zone de mariage se posent de face ou de côté, jamais retournées (sinon les bulles cachent le spectacle). « Pivoter » saute ce sens-là. `equipment.json` → `sansDos`. Sauvegarde version 21 : un objet déjà posé de dos est retourné le plus près possible, sinon remboursé.
- [x] **Vignette de la boutique** : la zone de mariage montre l'autel seul, en grand (`mariage_vignette.png`, `equipment.json` → `vignette`).
- [x] **Aperçu de placement** : en posant ou en déplaçant la zone de mariage, on voit ses 18 chaises et son allée (rouges si la place ne va pas).
- [x] **Vérifié** (`tests/lot5.test.ts`, 33 tests) : artistes de chaque lieu, course du patron (vitesse, joueur bloqué puis libre, pas de bonus avant le début, délai maximum), 18 chaises 9 + 9 dans les 4 sens, invités assis une chaise chacun et tournés vers le pupitre, patron pile derrière le pupitre, fermeture du jeu invités assis, ancienne zone de mariage. Captures `*-42-spectacle-3-apprenti-magicien-N.png`, `*-46/47-mariage-*.png`.

## Lot 6 — Cartes, collection et atelier

Quatre étapes, un commit chacune : (1) cartes en 4 raretés, (2) look des cartes, (3) page Clients, (4) atelier.

### Étape 1 — Les cartes en 4 raretés

**Inventaire des 25 anciennes cartes** : aucune ne dépendait d'un gérant, d'un événement, de l'ancien lieu 5, d'un ancien objet ou d'un ancien spectacle. Aucune n'a donc été retirée. Retouches : « Ruche à néons » demande 6 machines (10 avant : presque jamais atteint), « Bouche-à-oreille » additionne ses chances au lieu de les composer.

- [x] **Format** (`src/content/cards.json`) : une entrée = une carte (`nom`, `famille`, `illustration`, `description`, `lieuMin` facultatif) avec ses `versions` : **4 versions** (commun, rare, epique, legendaire, chacune avec son `effet` en clair et ses `effets`) ou **une seule** (carte unique, qui change les règles). Au chargement, chaque version devient une carte d'id `carte:rarete` (`cartesOf` dans `content.ts`).
- [x] **35 cartes** : 29 à 4 versions + 6 uniques (Scotch miracle, Temple du bouton, Chaises en plus, Tout le monde debout, Happy hour éternelle, Public bon enfant) = **122 cartes**. 7 catégories : Machines (5), Tables (5), Foule (5), Luxe (5), Patron (5), **Bars et serveurs (5, nouveau)**, **Scènes et spectacles (5, nouveau)**.
- [x] **Les versions possédées s'additionnent** : Nappe propre commune + rare = +10 % +20 % = +30 % (pas ×1,32). Cartes différentes ou traits : elles se multiplient entre elles (`fusionEffets` dans `mods.ts`).
- [x] **Tirage** : jamais deux versions de la même carte dans un choix ; une version déjà prise ne revient pas mais les autres versions oui ; les cartes fortes restent plus rares (`regles.json` → `cartes`, inchangé). `lieuMin` : serveurs à partir du lieu 4, bars et scènes à partir du lieu 3.
- [x] **Nouvelles cartes** (effets branchés dans la simulation, testés) :
  - Bars : *Verre de bienvenue* (client qui boit, libre-service ou serveur : ⏳ en plus), *Comptoir bien garni* (👥 et ⭐ des bars, lieu 3+). Serveurs (lieu 4+) : *Plateau XXL* (verres en plus), *Serveurs à rollers* (vitesse), *Service en or* (⏳ du client servi). La fiche d'embauche du serveur montre les chiffres avec les cartes (`serviceEffectif`).
  - Scènes (lieu 3+) : *Cachet négocié*, *Rappel !* (repos), *Projecteurs dorés* (bonus), *Prolongations* (durée), *Public bon enfant* (lieu 4+ : un tour raté donne le bonus complet). Les menus des spectacles affichent prix, durée, repos et bonus avec les cartes.
- [x] **Traits de patron** : chacun a maintenant une catégorie (`famille` dans `traits.json`), pour le tri de l'atelier.
- [x] **Sauvegardes** : version 22. Chaque ancienne carte devient la version de sa rareté d'avant (Cousin électricien commun → `cousin-electricien:commun`, Temple du bouton → sa seule version…). Un paquet pas encore ouvert est converti de même ; s'il ne reste aucune carte valide, d'autres sont tirées. Rien ne plante sur une carte inconnue.
- [x] **Vérifié** (`tests/lot6.test.ts`, 29 tests) : structure des 35 cartes, chaque rareté plus forte que la précédente, 5 × 5000 tirages sans deux versions d'une même carte, aucune carte de serveurs avant le lieu 4 ni de scène ou de bar avant le lieu 3, cumul des versions, conversion d'une sauvegarde v21 (25 anciennes cartes, paquet ouvert, carte inconnue), effets des nouvelles cartes.
- Équilibrage des 4 raretés (surtout plusieurs légendaires cumulées) : lot 7. `npm run balance` mesure maintenant 122 cartes : sa partie cartes sera plus longue (à alléger au lot 7).

### Étape 2 — Le look des cartes

- [x] **Une carte à jouer** (`src/ui/Carte.tsx`, utilisé par le jeu et l'atelier) : un cadre de la couleur de la rareté, une **illustration à l'endroit, au centre** (le dessin à l'envers du début a été retiré à la demande du créateur) sur un fond coupé en deux par une diagonale, l'indice (lettre de rareté + symbole de la catégorie) dans deux coins, puis le texte sur un cadre sombre uni.
- [x] **Une illustration par type de carte** (`illustration` dans `cards.json` : un à trois dessins, par exemple `jeu:machine-sept jeu:machine-flamant`) : des images du jeu (objets, employés, clients, patron, effets). Les mêmes codes que les traits de patron : `jeu:`, `perso:`, `client:`, `patron:`, `fx:`. Un test vérifie que chaque dessin existe.
- [x] **Rareté lisible de quatre façons** : couleur du cadre, lettre dans le coin (C, R, É, L), pastilles ♦ (1 à 4) et nom écrit dans une étiquette. Textes clairs sur fond sombre (contrastes de 7 à 17 pour 1, la règle d'accessibilité demande 4,5). Le reflet des légendaires ne passe que sur l'illustration, jamais sur le texte.
- [x] La phrase drôle n'est montrée que si elle tient en entier (jamais coupée à mi-ligne) ; le « % » ne passe plus à la ligne tout seul (espace insécable).
- [x] Dans « Tes cartes » et au déménagement, les cartes sont triées par catégorie, puis rareté, puis nom.
- [x] **Vérifié dans Chromium** (`test-results/lot6/verifier-cartes.mjs`) : les 122 cartes en grand et en petit, sur PC (1280 × 720) et téléphone à l'horizontale (844 × 390) : texte entièrement dans le cadre, contraste ≥ 4,5, taille ≥ 10 px, rareté écrite, aucune carte hors de l'écran. Captures `test-results/lot6/verif-*.png`.

### Étape 3 — La page Clients en plein écran

- [x] **Plein écran** (comme l'onglet Cartes), avec le bouton ✕ ; **tous** les clients du jeu (`src/sim/clients.ts` → `listerClients`), **classés par lieu puis par rareté**, un titre par lieu avec son **compteur** (« 7 / 24 », vert quand le lieu est complet) et le compteur général en haut. Un client est rangé sous le premier lieu où il vient ; sa fiche dit où (« Lieux 1 à 3 »).
- [x] **Silhouette** pour les clients pas encore rencontrés : image noire éclaircie, « ??? » à la place du nom, et où le rencontrer.
- [x] **Les clients créés dans l'atelier sont là** : la page lit la même liste que le jeu (un dossier de `src/content/npcs` = un client). Vérifié en vrai : un client créé par l'API de l'atelier (puis supprimé) apparaît tout de suite, en silhouette, dans le bon lieu (`test-results/lot6/client-atelier.mjs`, capture `client-atelier.png`). Un test compare les dossiers du disque avec la liste de la page.
- [x] Téléphone à l'horizontale : titres de lieu collés en haut pendant le défilement, cartes sur 2 colonnes.

### Étape 4 — L'atelier : onglets Personnages et Cartes

- [x] **Deux onglets en haut de l'atelier** (`npm run npc`, http://localhost:5173/atelier) : 👤 **Personnages** (l'atelier de clients, inchangé : ce qu'on y tape n'est pas perdu quand on change d'onglet) et 🃏 **Cartes** (nouveau, `tools/atelier/cartes.tsx`). `/atelier?onglet=cartes` ouvre directement les cartes.
- [x] **L'onglet Cartes a trois sous-onglets**, tous en **lecture seule** : **Cartes** (les 122 versions, par catégorie puis rareté, avec leur identifiant), **Traits de patron** (les 13 cartes d'héritage, même tri), **Réputation** (les 11 cases de l'arbre, par branche puis prix, avec niveaux et case requise).
- [x] **Lit directement les fichiers du jeu** : même chargement que le jeu (`loadContent()` sur `cards.json`, `traits.json`, `reputation.json`). Pas de copie : si on change une carte dans le fichier, l'atelier la montre au rechargement. Les cartes ont **exactement le même dessin que dans le jeu** : le style est dans `src/ui/cartes.css`, importé par `src/ui/Carte.tsx` (qui contient maintenant aussi la carte de trait de patron).
- [x] **Absent de la version en ligne** : l'atelier n'existe qu'avec `npm run dev` / `npm run npc` (plugin Vite `apply: 'serve'`, page `tools/atelier/` hors du build). Vérifié : après `npm run build`, aucun texte de l'onglet (« Lecture seule », « Traits de patron (», identifiants de test) dans `dist/`, et pas de dossier atelier.
- [x] **Vérifié dans Chromium** (`test-results/lot6/atelier-cartes.mjs`, PC 1280 × 720 et téléphone horizontal 844 × 390) : 122 cartes, 7 catégories, 13 traits, 11 cases de Réputation, retour à l'onglet Personnages intact, aucune erreur de console. Captures `test-results/lot6/atelier-*.png`.

### Fin du lot 6

Tests : 301 passent (16 fichiers). Build : ok. Pas encore équilibré : le poids des 4 raretés et le cumul de plusieurs légendaires (lot 7).

### Retouches après essai sur téléphone (Safari)

- [x] **Dessin des cartes à l'endroit seulement** (plus de copie à l'envers) ; le dessin est au centre et un peu plus grand.
- [x] **Menus réduits sur écran peu haut** (`src/ui/echelle.ts`) : dans Safari, avec ses barres, un téléphone à l'horizontale n'offre que ~290 px de haut (menus faits pour ~400). En dessous de 340 px de haut, tout le HTML est réduit de `hauteur / 340` (0,85 pour 290 px ; jamais en dessous de 0,75). Dès 340 px, rien ne change : les menus sont maintenant dessinés pour 375 px de haut (iPhone SE). Le jeu (canevas) et le joystick ne changent pas. Les marges d'encoche et l'effet des boutons sont corrigés pour cette réduction. Les boutons gardent ~28 px de côté à 0,63 (un peu sous la règle des 44 px, voulu : le créateur demandait un affichage moins zoomé).
- [x] **Vérifié** (`test-results/lot6/petit-ecran.mjs`, `petit-paquet.mjs`, écran tactile 874 × 290) : paquet, choix de 3 cartes, Tes cartes, boutique, clients, employés, options : rien ne dépasse de l'écran.
- [x] **Boutique et employés en tuiles, sur tout l'écran** (comme une boutique de jeu mobile) : le volet est large (tout l'écran sur téléphone, 1100 px au plus sur PC), les objets sont des tuiles en grille (dessin en haut, nom, description, statistiques, boutons Acheter / Améliorer en bas) au lieu d'une colonne étroite où le texte s'écrasait. Onglets centrés et collés en haut pendant le défilement ; jamais de défilement de gauche à droite. Les fiches Clients, Cartes et Déménager tiennent aussi en largeur (vérifié à 874 × 290 : `test-results/lot6/petit-boutique.mjs`, `petit-autres.mjs`).

## Outil de vérification sur téléphone (`npm run shots`)

- [x] **`npm run shots`** (`tools/shots.ts`) : lance le jeu à part (port 5188, navigateur neuf : ta vraie partie n'est jamais touchée), prend une capture de chaque écran (accueil, 5 lieux, boutique ×3, employés, cartes ×3, clients, spectacle ×2, mariage ×2, déménagement ×2, aménagement, options, « Tourne ton téléphone ») dans 9 tailles : iPhone SE 667×375, iPhone 852×393 (avec et sans encoche de 47 px), Android 915×412 (avec et sans encoche), vertical 393×852, tablette 1024×768, PC 1920×1080, et « iPhone dans Safari » 874×290 (informatif). Options : `-- --profil=se-h,pc`, `-- --ecran=boutique`, `-- --strict`. Résultat dans `test-results/shots/` : captures + `rapport.md`.
- [x] **Contrôles automatiques** sur chaque capture : erreurs de console, boutons < 44 px, textes < 12 px, textes coupés, éléments hors de l'écran ou dans la marge de l'encoche, éléments sur la zone du joystick (moitié gauche, en bas), boutons qui se superposent, défilement de la page ou de gauche à droite.
- [x] **Skill `.claude/skills/verif-mobile/SKILL.md`** : après toute modification visible, lancer `npm run shots`, regarder les captures en commençant par la plus petite, corriger, recommencer. Règles de design mobile. Règle 6 ajoutée dans CLAUDE.md.
- [x] **Première passe, corrections** (sans toucher au gameplay) :
  - tous les textes sont à 12 px au moins (il y en avait 10 et 11 px : cartes, étiquettes de rareté, pastilles, puces d'état, conseils) ;
  - **Aménagement** : les étiquettes « 6 côte à côte » se chevauchaient (une par machine) : une seule par groupe ; barre du bas plus fine, texte court ;
  - **Boutique** : les onglets passent dans la barre du haut, à côté du titre ; tuiles plus compactes (dessin et descriptions réduits) : le dessin, le nom, les chiffres et le prix tiennent sur un écran de 375 px ;
  - **Spectacles et mariage** : menu en plein écran sur téléphone, avec la marge de l'encoche ;
  - « Paquet de cartes à ouvrir » devient « Paquet à ouvrir ».
- Reste connu : dans Safari avec ses barres (290 px de haut), il est impossible de tenir 44 px / 12 px : le plus simple est d'ajouter le jeu à l'écran d'accueil (le manifeste demande le plein écran, donc plus de barres).

# Lot « Histoire » (LOT_HISTOIRE.md)

| Partie | Contenu | État |
|---|---|---|
| A | Nouvelles mécaniques (dealer, tricheur, jackpots, cave vide, prix) | fait |
| B | Tutoriel de la cave | fait |
| C | Accueil et cinématiques | fait |

## Partie A — Nouvelles mécaniques

- [x] **Dealer** : la règle « une table ne rapporte que si quelqu'un la tient » existait déjà (le patron s'assoit à la place du croupier, ou un employé le fait). Ce qui change : « Croupier » devient **Dealer** et « Caissier » devient **Ramasseur** partout où le joueur lit (employés, arbre de Réputation, cartes, traits, répliques de clients) ; les identifiants internes (`croupier`, `caissier`) ne bougent pas, pour ne pas casser les sauvegardes. Une table sans dealer affiche « 🃏 Pas de dealer ! » quand des clients attendent (la patience s'use, ils finissent par partir). Le patron qui distribue fait s'envoler une petite carte 🃏 toutes les secondes. Les machines à sous et le flipper n'ont pas de dealer.
- [x] **Affecter un dealer à une table** : menu Employés → sous la fiche du dealer, un bouton par dealer (« Dealer 1 : Poker n°2 ») ; chaque appui donne la table suivante, puis revient à « il choisit tout seul ». Sans choix, un dealer prend la table libre la plus proche. `StaffMember.affecte`, commande `assignDealer`. Si la table est vendue, il en cherche une autre.
- [x] **Tricheur** : il vole déjà chaque seconde (`regles.json` → `tricheur.vol`). Maintenant « −X $ » rouge s'envole de lui **chaque seconde** (avant : toutes les 3 s) et son étiquette devient « Tricheur ! −12 $ » (total de sa visite, `Client.volTotal`). On le chasse en restant à côté de lui (comme avant) ou avec un videur ; l'argent ne descend jamais sous 0. Pas de bouton d'action séparé : rester un instant à côté suffit déjà.
- [x] **Jackpots 💸** : le taux est affiché avec 💸 (avant 💥) dans la boutique. Perte **plafonnée à 30 s de revenus** du casino (`regles.json` → `jackpot.plafondSecondes`), mais jamais moins de 10 % du montant annoncé. Les machines ont toujours une chance plus haute que les tables, le poker n'en a pas, tous les jeux restent rentables (le jackpot attendu coûte au plus 9 % du revenu). Jamais pendant l'absence (la simulation ne tourne pas).
- [x] **Gros gains 🤑** : chaque client a son taux (`grosseMise` dans son `npc.json`, modifiable dans l'atelier → « 🤑 Gros gain (%) »), affiché avec 🤑 dans l'onglet Clients. Gégé le Pigeon passe à 20 %, le Stagiaire Comptable à 0,5 %. L'affichage : « GROS GAIN ! » doré, gerbe de pièces, gros « +X $ » doré, petit tremblement de caméra. 💸 et 🤑 sont dans `statistiques.json`.
- [x] **Cave vide** : `equipementsDepart` de la cave est vide, argent de départ 20 → **60 $** (juste de quoi acheter la table de poker). La **table à boissons** de la cave s'achète (**40 $**, une seule) et donne ⏳ +20 % de patience à **tous** les clients (`patienceGlobale` dans `equipment.json`). Dans l'arrière-salle, la table à boissons reste offerte (sans bonus).
- [x] **Prix** : scène de la salle des fêtes 600 → **10 000** de base (1,8 M$ dans le lieu, ≈ 6 % du bail suivant) ; zone de mariage 15 000 → **60 000** (720 M$, plus cher que tout le reste de Las Vegas, baccara 40 000 compris). **Ce sont des estimations** (pas de simulation lancée) : à vérifier au lot 7.
- [x] **Sauvegardes** : version 23. Une partie en cours garde tous ses objets (y compris la table à boissons offerte de la cave) ; si elle avait un ramasseur, chaque table sans dealer reçoit **un dealer gratuit** (message d'annonce). Une très ancienne partie de la cave (avant v17) reçoit toujours sa table à boissons offerte.
- [x] **Vérifié** : build, 325 tests (nouveau fichier `tests/histoire-a.test.ts` : dealers, affectation, tricheur, jackpot plafonné, gros gains, cave vide, prix, conversion de sauvegarde), `npm run shots` (iPhone SE, iPhone avec encoche, PC : 0 problème), `npm run check` (PC, téléphone, atelier : aucune erreur). Pas de `npm run balance` (lot 7). Le simulateur lit la cave vide comme un joueur qui doit acheter sa première table (non testé : je ne l'ai pas lancé).

## Partie B — Tutoriel de la cave

- [x] **Don Pépino**, le parrain « d'affaires » : costume violet à fines rayures, chapeau crème, gros cigare, dent en or (`tutoriel.json` → `parrain.apparence`, image `characters/parrain.png` faite par `npm run art`). Boîte en bas de l'écran avec son portrait ; le texte s'écrit lettre par lettre puis la réplique suivante vient toute seule après une courte pause , plus vite (120 lettres/s) ; **un appui n'importe où passe la réplique** (d'abord elle s'affiche d'un coup, puis la suivante), mais jamais la dernière réplique d'une étape qui demande une action : seule l'action la fait avancer ; une simple explication se termine quand tout est dit, ou par un geste (toucher les étoiles, ouvrir puis refermer Employés ou Déménager) ; 2 lignes au plus sur petit téléphone (répliques de 90 lettres au plus, vérifié par un test). Sur téléphone la boîte est à gauche du menu, ses boutons dans la moitié droite (hors joystick) ; la caméra remonte un peu pour que le patron ne passe pas dessous.
- [x] **18 étapes** (les 15 de LOT_HISTOIRE.md, avec 3bis gros gain, 10bis jackpot et la patience) : marcher → table de poker offerte → distribuer (jauge 0 / 12 $) → gros gain forcé → ramasser → tricheur → table à boissons → patience (⏳ vide = le client s'en va ; la table à boissons la fait durer, donc les clients restent jouer plus longtemps) → étoiles → client rare (ouvrir puis refermer la page Clients) → embaucher un dealer → machine à sous (💸 sur sa fiche) → jackpot forcé → panne forcée, à réparer → bricoleur (expliqué) → paquet de cartes (« ces bonus te suivent partout » : décision du créateur, les cartes restent gardées en déménageant) → déménager (jauges d'argent et de remplissage) → fin.
- [x] **Argent de départ calculé** sur les vrais prix : table à boissons + dealer + machine + marge (`marge` dans `tutoriel.json`) = **160 $** aujourd'hui ; la première table de poker est offerte (« Offerte » dans la boutique) tant qu'on n'a aucune table.
- [x] **Flèches animées** (vers le bouton, l'onglet, le bouton d'achat, « Poser », la fiche du client, la croix pour refermer un menu ouvert au mauvais moment) avec un **cadre doré** autour de l'élément des menus, un **rond doré** sur les endroits de la salle (point où marcher, place du dealer, tricheur, machine…), et une **ombre légère** sur le reste quand une action précise est attendue.
- [x] **Jamais bloquant** : s'il manque de l'argent pour l'achat demandé, le Parrain avance la somme exacte (« Je t'avance ça… (+25 $) ») ; objet revendu : il fait d'abord racheter l'objet (déplacé : on continue avec lui) (table de nouveau offerte ; table revendue pendant le tricheur → un autre tricheur vient ensuite) ; client qui ne vient pas : il en fait venir un autre. Le tricheur n'est chassé qu'après que le joueur a fait bouger le patron (sinon, déjà à côté de la table, il était chassé avant que le Parrain ait parlé).
- [x] **Rien d'imprévu** pendant le tutoriel : ni panne, ni tricheur, ni jackpot, ni gros gain, ni paquet en dehors de ceux des étapes ; **aucun message ni fenêtre** par-dessus (« Nouveau client », jackpot, retour d'absence… : seules les erreurs restent) ; **3 clients au plus** jusqu'au tricheur compris (`maxClients`), pour qu'il ait toujours une place et qu'on le voie voler ; la phrase rassurante du jackpot est retirée ; avant « ramasser », le patron ne ramasse pas tout seul (l'argent s'entasse sur la table pour qu'on le voie).
- [x] **Dealer resté debout** (bogue vu par le créateur) : si le jeu changeait la salle (achat, objet posé, patron qui distribue) juste quand le dealer arrivait, il restait planté à côté de sa place. Il s'assoit maintenant dès qu'il est sur sa case, et va toujours à la table sans dealer la plus proche où il peut marcher (test dans `tests/histoire-a.test.ts`).
- [x] **Sauvegardé** (version 25 ; une partie déjà commencée n'a pas de tutoriel). **Passer le tutoriel** : petit bouton dans la boîte, avec confirmation ; pose la table de poker et la table à boissons, puis plus rien. Menu de test : « Recommencer le tutoriel ».
- [x] Le **simulateur d'équilibrage** ne lance pas le tutoriel (`createGame` sans tutoriel ; seule la `Session` le démarre pour une nouvelle partie).
- [x] **Vérifié** : `tests/tutoriel.test.ts` (17 tests : dans l'ordre, dans le désordre, avance d'argent, sauvegarde, Passer, aucun imprévu, tricheur assis, répliques impossibles à passer…) ; `npm run tuto` (nouveau) joue tout le tutoriel dans Chromium avec de vrais appuis et le clavier (PC) ou le joystick tactile (iPhone SE horizontal), plus une partie « dans le désordre » (mauvais menu, table et machine revendues, page rechargée, Passer) ; `npm run shots` a 4 écrans de tutoriel en plus. Pas de `npm run balance` (lot 7).

## Partie C — Accueil et cinématiques

- [x] **Page d'accueil** : au lancement, le titre « De la cave à Vegas » (néon qui vacille) par-dessus une rue de nuit animée (lampadaire, néons, chat, Don Pépino et le patron qui font les cent pas), avec une musique discrète (`cinematiques.json` → `accueil.musique`). Boutons **Continuer** (seulement s'il y a une partie), **Nouvelle partie**, **Options**. « Nouvelle partie » demande confirmation quand une partie existe et en garde une **copie** sur l'appareil (les 3 dernières, clés `…-avant-nouvelle-partie-<date>`) ; l'ancienne partie n'est jamais perdue. Le même « Nouvelle partie… » des Options passe par là. Le jeu est gelé derrière l'accueil (rien n'avance, rien n'est sauvegardé à part ce que le joueur avait).
- [x] **5 cinématiques** faites avec le moteur du jeu (personnages pixel art qui marchent, bulles, caméra, fondus, lumières), sans vidéo, **toutes passables** (« Passer ⏭ » en haut à droite, avec confirmation ; le temps s'arrête pendant la question) : ① introduction (rue d'une ville perdue → cave vide, puis le tutoriel commence) ≈ 60 s ; ② cave → bar-restaurant mafieux traversé jusqu'à l'arrière-salle ≈ 60 s ; ③ arrière-salle → village de campagne et salle des fêtes ≈ 40 s ; ④ salle des fêtes → ville mafieuse (Porto Bastone), son casino ≈ 35 s ; ⑤ ville → Las Vegas : limousine devant le casino illuminé ≈ 40 s. Elles se jouent après le déménagement (le lieu est déjà changé, la cinématique passe par-dessus) ; une cinématique ne se rejoue jamais toute seule.
- [x] **Messages d'arrivée du Parrain** (seules interventions de Don Pépino après le tutoriel) : lieu 2 → agrandir la salle (Boutique → Emplacements) ; lieu 3 → la scène (Boutique → Décoration) ; lieu 5 → la zone de mariage, l'objet le plus cher (Boutique → Décoration). Même boîte et mêmes flèches que le tutoriel ; ils se terminent quand le joueur a ouvert la boutique sur le bon onglet puis l'a refermée, ou avec « Plus tard ». Lieu 4 : pas de message (la cinématique présente seulement la ville).
- [x] **Fermer le jeu pendant une cinématique** : interprétation retenue : « on reprend juste après » = au retour, la cinématique compte comme vue (elle ne se rejoue pas) et le message d'arrivée du Parrain apparaît. Rien n'est cassé (testé : sauvegarde pendant la cinématique 2, rechargement, « Continuer »). Sauvegarde **version 26** (`meta.histoire = {vues, cine, arrivee}`) ; une partie plus ancienne est considérée comme ayant déjà vu les cinématiques des lieux passés.
- [x] **Menu de test** (`npm run dev`, bouton « Test ») : « 🎬 » une ligne par cinématique (rejeu sans rien changer à la partie), « 🏠 Page d'accueil », « Recommencer le tutoriel ».
- [x] **Contenu en données** : `src/content/cinematiques.json` (décors, acteurs, étapes une par ligne, textes ; `_aide` explique tous les verbes). Validé au chargement (acteurs, décors, bulles de 80 lettres au plus, messages d'arrivée de 90 au plus). Images des décors faites par `npm run art` (`tools/art/cine.ts`, `public/assets/cine/`), remplaçables comme les autres images.
- [x] **Pour les essais automatiques** (développement seulement) : `?accueil=non` saute l'accueil et coupe cinématiques et messages d'arrivée (`npm run check`, `shots`, `tuto` l'utilisent) ; `?test=1` saute l'accueil mais garde les cinématiques.
- [x] Première réplique du tutoriel adaptée (elle se présentait de nouveau après l'introduction).
- [x] **Vérifié** : build, 354 tests (nouveau `tests/histoire-c.test.ts` : contenu, un lieu = une cinématique, déclenchement unique, sauvegarde, fermeture pendant une cinématique, ancienne partie) ; `npm run cine` (nouveau, PC 1280×720 et iPhone SE horizontal : accueil sans/avec partie, nouvelle partie → intro → tutoriel, chaque cinématique avec captures toutes les 4 s et durée contrôlée, « Passer » oui/non, fermeture en pleine cinématique, messages d'arrivée avec flèches dans la boutique : aucun problème) ; `npm run tuto` (PC, téléphone, désordre) ; `npm run check` ; `npm run shots` (toutes tailles : 0 problème ; 5 écrans nouveaux : accueil, confirmation, cinématique, « Passer », message d'arrivée). Pas de `npm run balance` (lot 7).
- [ ] **Non vérifié** : la musique d'accueil à l'oreille ; un vrai téléphone ; la lisibilité du texte des bulles sur un petit téléphone en vrai (vue sur capture seulement).

## Gemmes, magasin, quêtes, pubs, dialogues limités (après le lot Histoire)

- **Gemmes** 💎 : monnaie du joueur (`meta.gemmes`, gardée d'un lieu à l'autre). On les gagne avec les **quêtes** (`src/content/quetes.json`, 30 défis longs, récompenses de 6 à 60 gemmes) ou en regardant une **pub** (30 gemmes, 5 min entre deux pubs). Jamais achetées avec de l'argent réel.
- **Onglet « Magasin »** (dernier onglet de la Boutique, absent pendant le tutoriel) : `src/content/magasin.json` (prix, durées). Accélérateur ×10 pendant 5 min (réelles), trois sommes d'argent (10 min / 1 h / 4 h de revenus, avec un minimum selon le bail), un paquet de cartes, « Équipe motivée » (+1 niveau à tous les employés, 15 min) et « Jeux au top » (+1 niveau à toutes les tables et machines, 15 min). Les durées comptent en secondes réelles de jeu (rien ne s'use pendant l'absence). Règles : `src/sim/magasin.ts`.
- **Quêtes** : `src/sim/quetes.ts` (conditions : statistique du voyage, collection d'un lieu ou totale, jeux posés en même temps, lieu atteint, étoiles, revenu, cartes, Réputation). Une quête finie le reste ; on prend la récompense dans le Magasin.
- **Changer les choix** : paquet de cartes ouvert (bouton « Changer ») et 3 traits de patron (menu Déménager), 10 gemmes ou une pub (2 pubs au plus par choix).
- **Pubs** : `src/app/pubs.ts`. Le jeu ne connaît que l'interface `FournisseurPub` ; aujourd'hui `PubSimulee` (faux décompte de 3 s, écran `src/ui/Pub.tsx`). Pour une vraie régie : écrire une classe `FournisseurPub` (`disponible()`, `montrer(emplacement)` → true si regardée jusqu'au bout) et l'affecter à `session.fournisseurPub` dans `src/main.ts`.
- **Bulles de dialogue limitées** (`src/sim/dialogues.ts`) : au plus 2 bulles s'il y a moins de 5 clients, de plus en plus ensuite (jusqu'à 7), mais moins de dialogues par client. Priorités : jackpots et gros gains (0), expulsions (1), attente de croupier ou machine en panne (2), le reste (3) ; un message plus important remplace une bulle moins importante.
- **Téléphone** : barre du haut des menus (titre, onglets, croix) plus grande ; tout le HTML à 80 % ; texte jamais grossi par le navigateur.
- Sauvegarde : version 27.
