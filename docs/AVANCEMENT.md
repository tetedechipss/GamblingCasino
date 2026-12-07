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
| 7 | Simulateur `npm run balance` et réglages jusqu'au premier déménagement | à faire |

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
- **Salle remplie à 80 % : impossible en pratique.** Vérifié avec un rangement automatique très serré : chaque place doit rester accessible depuis l'entrée, ce qui laisse des allées. On plafonne entre 64 % (cave seule) et 77 % (toutes les caves). Le seuil du déménagement sera donc de **65 %** (celui de l'objectif « Remplis la cave »), réglable dans `venues.json`. La décoration compte dans le remplissage : une plante bouche un trou.

## Étape 3 — Cartes bonus

- Les **24 cartes** sont dans `src/content/cards.json` (famille, rareté, texte de l'effet, phrase drôle, `effets`). Chaque effet est un **code réutilisable** (liste dans `src/sim/mods.ts`) : les traits de patron et l'arbre de Réputation utiliseront les mêmes.
- **Paliers** : `paliersCartes` dans `venues.json` (argent gagné dans le lieu : 100, 500, 1 500, 3 500, 7 000 $ dans la cave). À chaque palier, 3 cartes tirées au hasard (chances par rareté dans `regles.json` → `cartes`). Si plusieurs paliers tombent d'un coup, les choix s'enchaînent. Le jeu ne s'arrête jamais : un bouton « Carte bonus à choisir ! » clignote dans le bandeau et sur le bouton Cartes.
- Une carte prise n'est plus proposée ; les cartes sont perdues au déménagement (étape 4).
- Détails : « Chaises en plus » utilise `placesEnPlus` dans `equipment.json` (place sur le côté de la table, si on peut y accéder). « Tout le monde debout » : deux places debout par table, le long du meuble, quand tout est pris. « Car de retraités » et « Baleine apprivoisée » font venir le client nommé (même s'il ne fréquente pas ce lieu). « Faux marbre » relève aussi la limite d'étoiles du lieu. « Sieste rentable » (`actif: false`) attend les gains hors ligne.
- Sauvegarde : version 5 (une partie en cours reçoit au chargement les cartes des paliers déjà franchis).

## Étape 4 — Déménagement, Réputation, traits

- **Bouton « Déménager »** (🚚) dans la barre de menus. Il clignote quand on peut partir. Deux conditions : salle remplie à 65 % (`remplissageDemenagement` dans `venues.json`) et argent du **bail** du lieu suivant (`bail` : 8 000 $ pour l'arrière-salle). L'écran résume ce qu'on perd (argent, équipements, employés, cartes) et ce qu'on garde (collection, Réputation, arbre, traits), fait choisir **1 trait de patron parmi 3**, puis demande confirmation.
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
