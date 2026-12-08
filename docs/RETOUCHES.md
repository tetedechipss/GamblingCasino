# Retouches après la phase 4

Ce document **remplace** `GAME_DESIGN.md` partout où les deux se contredisent. Les règles de la section 2 de `GAME_DESIGN.md` restent valables.

## Règles de travail

- Fais **uniquement le lot demandé**, puis arrête-toi.
- Lis tout ce document avant de coder, pour ne pas bloquer un lot suivant.
- « Case » = un grand carré de la grille de placement.
- Les valeurs chiffrées sont un point de départ. L'équilibrage précis se fait au lot 7 ; avant, le jeu doit seulement rester jouable.
- Tout contenu va dans les fichiers de données.
- Les nouveaux graphismes doivent être reconnaissables sans lire leur nom. Regarde des captures avant de dire que c'est fini.
- Fin de lot : tests, build, essai dans un navigateur (PC et téléphone horizontal), commit, mise à jour de `docs/AVANCEMENT.md`. Puis donne-moi une liste courte de choses à tester et ce que tu n'as pas pu vérifier.

## Vue d'ensemble des 5 lieux

| | 1. Cave | 2. Arrière-salle | 3. Salle des fêtes | 4. Ville mafieuse | 5. Las Vegas |
|---|---|---|---|---|---|
| Nouveaux espaces achetables | 0 | 1 | 2 | 3 | 4 |
| Boissons | Petite table | Table plus grande | Vieux comptoir | Bar professionnel | Bar luxueux |
| Serveurs | Non | Non | Non | Oui | Oui |
| Spectacles | 0 | 0 | 1 | 2 | 3 |

---

## Lot 1 — Nettoyage, lieux et caméra

1. **Supprimer le gérant** (employé, menus, réglages, bonus liés). Il rend le jeu trop automatique.
2. **Supprimer tous les événements aléatoires** (pigeon, orage, etc.) et les cartes, traits ou bonus qui en dépendent. À garder : pannes, tricheurs et mécaniques propres aux lieux, comme le parrain. Si une mécanique de lieu ressemble à un événement aléatoire, signale-la-moi.
3. **Supprimer l'actuel lieu 5 (grande ville).** Las Vegas devient le lieu 5 et le dernier. Transférer ses clients à Las Vegas. Revoir multiplicateurs, qualité maximale et prix des baux. Le lieu 3 s'appelle « Salle des fêtes ».
4. **Taille de départ des salles :** 11 cases de large × 7 de haut maximum, dans tous les lieux. La cave et l'arrière-salle sont plus petites.
5. **Nouveaux espaces :** nombre maximum par lieu selon le tableau. Dans la cave, l'option n'apparaît pas.
6. **Caméra :** petite salle = zoom fort sur le joueur. Salle plus grande = dézoom, pour voir presque tout le casino. Exception : casino agrandi en plusieurs pièces, où la caméra suit le joueur à un zoom confortable au lieu de tout montrer. À vérifier sur téléphone.
7. **Condition de déménagement :** vérifier que « salle remplie à 80 % » reste atteignable avec ces tailles et la liste d'objets des lots 2 et 3. Elle porte sur la salle de départ, pas sur les espaces achetés. Les tapis ne comptent pas.
8. **Sauvegardes :** ces changements étant profonds, on repart d'une nouvelle partie. Garder l'ancienne sauvegarde en copie, non effacée, et afficher un message expliquant le redémarrage. Pour les lots 2 à 7, convertir les sauvegardes : tout objet supprimé est remboursé.

## Lot 2 — Boutique en icônes, lieux 1 et 2

**Icônes.** Dans la boutique, les statistiques des tables, machines et décorations s'affichent en émojis au lieu de mots, par exemple `👥 +2 %`.

| Émoji | Statistique | Émoji | Statistique |
|---|---|---|---|
| 💰 | Revenus | ⭐ | Qualité des clients |
| 🪑 | Places | ⏳ | Patience |
| 👥 | Nombre de clients | ✨ | Attrait |
| 🎰 | Bonus aux machines proches | | |

Un appui ou un survol affiche le mot. Les mêmes émojis partout dans le jeu.

**Principe pour tous les lieux :** chaque lieu a ses propres objets, au look adapté. La boutique ne propose que ceux du lieu actuel. Les anciens objets absents des listes disparaissent, ainsi que les effets d'agencement et les cartes qui en dépendaient.

### Lieu 1 — La cave
- **Décor :** murs plus poussiéreux, toiles d'araignée, fissures, taches d'humidité. Une vieille cave pas entretenue.
- **Table de poker**, 4 joueurs : simple table de maison en bois marron. La première est offerte et remplace le blackjack de départ.
- **Machine à sous pourrie** : d'occasion, abîmée.
- **Décorations (2 seulement) :** vieille télévision (🎰 autour) ; radio (⏳, 👥 très léger).

### Lieu 2 — L'arrière-salle
- **Table de poker** : table de maison plus jolie, belle nappe verte. **Table de blackjack** dans le même style.
- **Machine à sous d'occasion** : plus l'air cassée. **Flipper** : plus beau, rapporte plus que la machine.
- **Décorations :** grande télé moderne (🎰 autour, ⏳, 👥) ; billard (👥, ⭐, ⏳, gros bonus, le plus cher) ; vieux canapé (⏳) ; fléchettes, 1 case (👥, ⭐).

## Lot 3 — Lieux 3, 4 et 5

Les bars sont au lot 4, les scènes au lot 5.

### Lieu 3 — La salle des fêtes
- Poker et blackjack un peu plus professionnels, pas encore les plus beaux. **Nouveau : roulette.**
- **2 machines à sous :** une très bon marché (la moins chère de toutes les tables et machines du lieu), une plus chère.
- **Décorations :** boule disco (⏳) ; tables et chaises où les clients s'assoient et boivent (👥, ⭐) ; pots de fleurs (👥 très léger) ; stand de barbe à papa (⏳, 👥) ; tableau douteux (⭐).

### Lieu 4 — La ville mafieuse
- Poker, blackjack et roulette professionnels. **Nouveau : craps**, 6 joueurs. **3 machines à sous.**
- **Décorations :** peinture classe (⭐) ; lustre basique (👥) ; zone fumeur, où certains clients vont fumer (⏳ pour les clients autour) ; tapis sur lesquels on marche (👥, ⭐ très léger).

### Lieu 5 — Las Vegas
- Toutes les tables très classes. **Nouveau : baccara.** **4 machines à sous.**
- **Décorations :** statue de marbre (⭐) ; bonsaï japonais (👥) ; barre de pole dance avec une danseuse animée (👥, ⏳) ; fontaine (⏳, 👥, ⭐, très chère) ; plusieurs tapis chics (👥).
- La danseuse est habillée, style cabaret humoristique, rien de sexualisé.

Les tapis et lustres ne bloquent ni le passage ni le placement d'un meuble.

## Lot 4 — Boissons et serveurs

| Lieu | Où l'on boit |
|---|---|
| 1 | Table d'1 case, déjà là, à côté de l'entrée, bouteilles de whisky |
| 2 | Table un peu plus grande, déjà là, alcools variés |
| 3 | Vieux comptoir de bar un peu vieillot, à acheter, contre un mur |
| 4 | Bar plus grand, professionnel, à acheter ; débloque les serveurs |
| 5 | Bar très luxueux, un peu plus grand encore, à acheter ; débloque les serveurs |

- **Lieux 1 à 3 :** pas de serveur. Les clients se servent eux-mêmes et on les voit avec un verre. **Aucun bonus de patience.** Le comptoir du lieu 3 donne un léger 👥 et ⭐, pour valoir son prix.
- **Lieux 4 et 5 :** les serveurs apportent les boissons à table. Un client servi reste plus longtemps ; un client non servi joue normalement.
- **Fiche d'embauche du serveur :** afficher les chiffres exacts, par exemple « client servi : ⏳ +30 %, gros gains +2 % ».
- **Gros gains :** être servi augmente très légèrement leur taux, avec la mécanique existante. Si elle n'existe pas, ne l'invente pas : demande-moi.
- Cartes, traits et bonus liés aux serveurs : jamais proposés dans les lieux 1 à 3.

## Lot 5 — Spectacles et mariage

- Les spectacles se débloquent au **lieu 3**, en achetant une **scène**. Retirer l'ancien système.
- Le spectacle **se joue vraiment sur la scène**, avec un artiste animé. Des clients regardent.
- Il se lance depuis la scène ou un menu. Durée et délai avant le suivant bien visibles.
- Pendant le spectacle, **bonus à tout le casino**, affiché à l'écran.

| | Scène | Spectacles disponibles |
|---|---|---|
| Lieu 3 | Simple estrade, très sobre | Chanteur ringard |
| Lieu 4 | Avec un rideau | Chanteur, magicien qui rate son tour une fois sur deux (drôle) |
| Lieu 5 | Grande scène | Chanteur devenu rock star, magicien qui réussit toujours, danseuses (style cabaret, habillées) |

Bonus : chanteur = casino rempli et ⭐ ; magicien = ⏳ ; danseuses = 👥. Un tour raté donne un bonus plus faible, jamais de malus.

**Mariage (lieu 5).** La scène de mariage débloque un événement que le joueur déclenche : le patron marie **deux clients présents, choisis au hasard**, sans règle homme/femme.
- L'un porte une robe de mariée et un voile, l'autre un costume. Cela doit marcher avec **n'importe quelle image de PNJ**, y compris les miennes : habits dessinés par-dessus, ajustables dans l'atelier si besoin.
- Ils rejoignent la scène, le patron parle comme un prêtre dans des bulles : « Mamie Jackpot, voulez-vous prendre Gégé le Pigeon pour époux·se ? » — « Oui ! » Plusieurs versions drôles, avec les vrais noms.
- Confettis, bonus à tout le casino, puis ils reprennent leur apparence.
- Si un client devait partir, il reste jusqu'à la fin. S'il y a moins de 2 clients, le bouton est grisé.

## Lot 6 — Cartes, collection et atelier

**Cartes en 4 raretés :** commun, rare, épique, légendaire.
- Chaque carte à effet chiffré existe dans les 4 versions, de plus en plus fortes. Exemple : gains des tables +10 / +20 / +30 / +50 %.
- Les cartes uniques (celles qui changent les règles) gardent une seule rareté.
- Jamais deux versions de la même carte dans un même choix. Les versions possédées s'additionnent.
- Les cartes fortes sont plus rares.

**Look des cartes :** comme une carte à jouer avec un valet, une dame ou un roi, une illustration en fond qui évoque l'effet (une par type de carte). Le texte et la couleur de rareté restent **parfaitement lisibles**, aussi sur téléphone.

**Onglet Clients :** en plein écran. Tous les clients, y compris ceux qui manquent (silhouette), classés par lieu puis par rareté, avec un compteur par lieu.

**Atelier (`npm run npc`) :** deux onglets.
- **Personnages :** l'atelier actuel.
- **Cartes :** trois sous-onglets, **Cartes**, **Traits de patron**, **Réputation**. On y voit tout, en lecture seule. Cartes et traits triés par catégorie puis par rareté.

## Lot 7 — Équilibrage final

- Mettre à jour `npm run balance` pour les 5 lieux, puis régler prix, revenus, bonus, spectacles et cartes.
- Objectifs de la section 10 de `GAME_DESIGN.md`, sauf que Las Vegas est le lieu 5 : y arriver en 6 à 9 h.
- Chaque objet doit être utile. Vérifier les 4 raretés, surtout plusieurs légendaires cumulées.
- Contrôler la performance avec 60 clients, une scène active et un casino agrandi au maximum.
- Chercher les restes inutiles : gérant, événements, ancien lieu, anciens objets.
- Mettre à jour `GAME_DESIGN.md` pour qu'il décrive le jeu actuel.
