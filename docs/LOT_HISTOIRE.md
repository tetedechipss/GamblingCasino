# Lot « Histoire » : accueil, nouvelles mécaniques, tutoriel, cinématiques

À faire **avant le lot 7** (équilibrage final) de `RETOUCHES.md`. Ce document remplace `GAME_DESIGN.md` et `RETOUCHES.md` partout où ils se contredisent. Les règles de travail de `RETOUCHES.md` s'appliquent, ainsi que le skill `verif-mobile` s'il existe.

Il se fait en **3 parties**, une conversation par partie : **A**, puis **B**, puis **C**. Fais uniquement la partie demandée, puis arrête-toi.

**Pas d'équilibrage dans ce lot.** Ne lance pas `npm run balance` et ne règle pas les prix, revenus ou taux, sauf ceux que ce document fixe explicitement. Mets des valeurs simples et raisonnables, sans les optimiser : l'équilibrage complet se fera au lot 7. Seule exigence : le jeu doit rester jouable.

## Le personnage : le Parrain

- Un mafieux humoristique et bavard, gros cigare, costume rayé, un peu ridicule mais attachant. Nom : **Don Pépino**.
- Personnage original : aucun nom, réplique ou visuel repris d'un film ou d'un jeu existant.
- Il parle dans une boîte de dialogue en bas de l'écran, avec son portrait. Texte qui s'écrit progressivement ; un appui l'affiche en entier, un second passe à la suite.
- Ton drôle, phrases courtes : 2 lignes maximum sur un petit téléphone horizontal.

---

## Partie A — Nouvelles mécaniques

Ces mécaniques s'appliquent dans **tous les lieux**, pas seulement dans le tutoriel.

### 1. Le dealer
- Une table de jeu (poker, blackjack, roulette, craps, baccara) **ne rapporte que si un dealer la tient**.
- Au début, c'est le patron : quand il se tient à côté d'une table, il en devient le dealer, avec un petit effet visible. Une seule table à la fois.
- Une table sans dealer affiche une icône claire. Les clients assis attendent, puis partent si leur patience s'épuise.
- **Nouvel employé : le dealer.** On l'affecte à une table, ou il se place automatiquement sur une table libre. Il s'améliore comme les autres employés.
- Les **machines à sous et le flipper** n'ont pas besoin de dealer.
- Dans l'interface, « caissier » devient **« ramasseur »**.

### 2. Le tricheur vole de l'argent
- Tant qu'il est dans la salle, il **vole un peu d'argent chaque seconde**. On le voit : `-2 $` en rouge qui s'envolent de lui, et un compteur de pertes au-dessus de sa tête.
- Pour le chasser : s'approcher de lui (bouton d'action), ou embaucher un videur.
- Il repart seul au bout d'un moment. L'argent ne descend jamais sous 0.

### 3. Jackpots et gros gains : deux choses différentes

**Jackpot = le casino perd.**
- De temps en temps, un client décroche un **jackpot** : le casino lui paie une somme.
- Chaque machine et chaque table affiche son **taux de jackpot** dans la boutique, avec l'émoji 💸. Les machines à sous en ont un plus élevé que les tables.
- Animation drôle (lumières, client qui saute de joie), sans rouleaux ni tirage affiché : le joueur ne parie jamais.
- Perte **plafonnée** à environ 30 secondes de revenus du casino. L'argent ne descend jamais sous 0. Jamais de jackpot pendant les gains hors ligne : la moyenne est déjà prise en compte.
- Chaque équipement reste rentable en moyenne.

**Gros gain = le casino gagne.**
- La mécanique de gros gains existe déjà : un client perd beaucoup d'un coup, et le casino encaisse une grosse somme. Garde-la et rends-la bien visible (pièces qui jaillissent, gros chiffre doré).
- **Chaque client a son propre taux de gros gains**, défini dans son fichier JSON, modifiable dans l'atelier PNJ et affiché dans l'onglet Clients avec l'émoji 🤑. Donne des taux variés et cohérents avec chaque personnage. Exemple : Gégé le Pigeon en provoque beaucoup, le Stagiaire Comptable presque jamais.
- Le bonus des serveurs du lot 4 (gros gains un peu plus fréquents) reste valable.

Ajoute 💸 et 🤑 à la légende des émojis, et mets à jour les cartes et textes concernés.

### 4. Cave vide au départ
- Une nouvelle partie commence avec une **cave vide** : ni table offerte, ni table à boissons déjà placée.
- La **table à boissons** de la cave devient un achat. Elle donne ⏳ à tous les clients.
- Dans l'arrière-salle, la table à boissons reste déjà en place.

### 5. Prix de quelques objets
- **Scène du lieu 3 :** peu chère, prix atteignable à peu près au milieu du temps passé dans ce lieu.
- **Salle de mariage (Las Vegas) :** l'objet le plus cher de la boutique de Las Vegas.

**Vérifie :** les tests automatiques passent, sans lancer de simulation d'équilibrage. Ne casse pas ma sauvegarde : une partie en cours garde ses objets, et ses tables reçoivent un dealer gratuit si j'avais déjà un caissier.

---

## Partie B — Le tutoriel de la cave

Le tutoriel complet a lieu **uniquement dans la cave**, au début d'une nouvelle partie. Dans les autres lieux, le Parrain présente seulement les nouveautés à l'arrivée (partie C).

**Argent de départ :** le joueur commence avec assez d'argent pour faire **tous les achats du tutoriel sans attendre** (table à boissons, dealer, machine à sous…), plus une petite marge. Calcule ce montant à partir des prix réels.

Le Parrain guide le joueur pas à pas avec des **flèches animées** qui pointent l'élément utile, aussi bien en mise en page PC que téléphone. Le reste de l'écran est légèrement assombri quand une action précise est attendue. Chaque étape avance quand l'action est faite.

| # | Ce que dit ou montre le Parrain | Ce que fait le joueur |
|---|---|---|
| 1 | Bienvenue dans ta cave. Se déplacer : clavier ou joystick | Marcher jusqu'à un point indiqué |
| 2 | Ouvrir la boutique, placer la **table de poker** (offerte) | Placer la table |
| 3 | Les clients arrivent, mais il faut un dealer : « c'est toi pour l'instant » | Se tenir à la table jusqu'à gagner une petite somme |
| 3 bis | Un client fait un **gros gain** (forcé) : quand un client perd gros, le casino gagne gros, et certains clients en provoquent plus que d'autres (🤑) | Appuyer pour continuer |
| 4 | Ramasser l'argent posé sur la table | Ramasser |
| 5 | Un **tricheur** entre (forcé) : il vole, regarde le compteur rouge | S'approcher et le chasser |
| 6 | Acheter la **table à boissons** : les clients se servent, ⏳ ils restent plus longtemps. Les autres décorations donnent d'autres bonus | Acheter et placer la table à boissons |
| 7 | Les **étoiles** en haut de l'écran : plus il y en a, meilleurs sont les clients | Appuyer pour continuer |
| 8 | Un **client rare** entre (forcé) : aller voir l'onglet **Clients**, il vient de se débloquer, avec ses bonus et son taux de gros gains 🤑 | Ouvrir l'onglet Clients |
| 9 | Onglet **Employés** : embaucher un **dealer** dès que possible pour être libre. Il existe aussi le ramasseur et le videur | Embaucher un dealer |
| 10 | Acheter une **machine à sous** : pas besoin de dealer, mais parfois un client décroche un **jackpot**, payé par le casino. La flèche montre le taux 💸 sur la fiche de la boutique | Acheter et placer la machine |
| 10 bis | Un client décroche un petit **jackpot** (forcé) : « Aïe ! Ça arrive, mais en moyenne la machine rapporte. » | Appuyer pour continuer |
| 11 | La machine tombe **en panne** (forcé) | S'approcher et réparer |
| 12 | Le **bricoleur** répare à ta place | Appuyer pour continuer |
| 13 | Premier **paquet de cartes** (forcé) : 1 carte parmi 3, choisis bien | Choisir une carte |
| 14 | Le montant nécessaire pour **déménager**, avec la jauge | Appuyer pour continuer |
| 15 | « À toi de jouer. » Fin : le Parrain n'intervient plus dans la cave | — |

**Règles du tutoriel :**
- **Jamais bloquant.** Si l'argent manque malgré tout (achats en trop, revente), le Parrain donne la somme exacte (« Je t'avance ça. »). Si le joueur vend ou déplace un objet utile, le tutoriel s'adapte.
- Les cartes durent **jusqu'au déménagement** : le Parrain le dit clairement (« Ces bonus restent jusqu'à ce qu'on déménage, choisis les meilleurs ! »).
- Les événements forcés (gros gain, tricheur, client rare, jackpot, panne, cartes) n'ont lieu que dans le tutoriel.
- Pendant le tutoriel, pas de panne, de tricheur ou de jackpot non prévus.
- Le tutoriel est **sauvegardé** : en rouvrant le jeu, on reprend à la même étape.
- Un bouton discret **« Passer le tutoriel »**, avec confirmation, place directement la table de poker et la table à boissons.
- Le simulateur `npm run balance` doit ignorer le tutoriel. Adapte-le si besoin, mais sans le lancer.

**Vérifie :** tout le tutoriel se termine sur PC et sur téléphone (petit écran horizontal), sans rester bloqué, même en faisant les choses dans le désordre. Ajoute un test automatique qui le joue jusqu'au bout.

---

## Partie C — Accueil et cinématiques

### Page d'accueil
- Titre du jeu, décor animé (néons, pixel art), musique discrète.
- Boutons : **Continuer** (si une partie existe), **Nouvelle partie**, **Options**.
- Nouvelle partie alors qu'une sauvegarde existe : demander confirmation, et garder une copie de l'ancienne partie.

### Cinématiques
Faites avec le moteur du jeu (personnages pixel art animés, déplacements, bulles de dialogue), pas en vidéo. Chacune est **passable** (bouton « Passer », puis confirmation) et dure environ 30 à 60 secondes.

1. **Introduction (nouvelle partie)** : le Parrain explique qu'il va faire monter le joueur dans son business de casinos, de la cave jusqu'à son nouveau casino de Las Vegas. Il le fait marcher dans la rue d'une ville perdue, puis entrer dans une cave vide. Le tutoriel commence.
2. **Cave → lieu 2** : le Parrain se dit content, emmène le joueur jusqu'à un bar-restaurant mafieux, le fait traverser la salle jusqu'à l'arrière-salle. Arrivé, il explique seulement qu'on peut maintenant **agrandir la salle** depuis la boutique.
3. **Lieu 2 → lieu 3** : il l'emmène dans une salle des fêtes à la campagne. Arrivé, il montre la **scène** disponible dans la boutique : elle permet des spectacles qui attirent beaucoup de monde et de meilleurs clients pendant qu'ils durent.
4. **Lieu 3 → lieu 4** : courte scène, le Parrain présente sa ville et son casino.
5. **Lieu 4 → Las Vegas** : arrivée en limousine avec le Parrain devant le casino illuminé. Arrivé, il montre la **salle de mariage**, la plus chère de la boutique, qui permet de marier des clients.

Ces messages d'arrivée sont les seules interventions du Parrain après le tutoriel. Il n'apparaît pas pendant le jeu normal. Les arrivées utilisent les mêmes boîtes de dialogue et flèches que le tutoriel.

**Vérifie :** chaque cinématique sur PC et sur téléphone, avec captures. Fermer le jeu pendant une cinématique ne casse rien : on reprend juste après. Ajoute au menu de test un moyen de rejouer chaque cinématique et de recommencer le tutoriel.
