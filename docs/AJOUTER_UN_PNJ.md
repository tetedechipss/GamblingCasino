# Ajouter ou modifier un client (sans toucher au code)

Chaque client du casino est un **dossier** dans `src/content/npcs/`. Le jeu les trouve tout seul.
Deux façons de faire : **l'atelier PNJ** (recommandé, avec un formulaire et un aperçu animé) ou **à la main**.

---

## 1. Avec l'atelier PNJ (recommandé)

### Ouvrir l'atelier

1. Ouvre un terminal dans le dossier du projet (dans VS Code : menu *Terminal → Nouveau terminal*).
2. Tape `npm run npc` puis Entrée.
3. Le navigateur s'ouvre sur l'atelier (adresse : `http://localhost:5173/atelier`).
   Si le jeu tourne déjà avec `npm run dev`, l'atelier est aussi à cette adresse : pas besoin de lancer autre chose.

Pour fermer : dans le terminal, `Ctrl + C`.

Si `npm run npc` affiche *« Found another Vite dev process »* : le jeu tourne déjà dans un autre terminal.
Pas de souci, ouvre simplement `http://localhost:5173/atelier` dans le navigateur.

> L'atelier n'existe que sur ton ordinateur. Il n'est **pas** dans la version en ligne du jeu.

### Créer un client en 2 minutes

1. Clique sur **+ Nouveau client** (en haut à gauche).
2. Écris le **Nom** (ex. : *Tonton Flambeur*). L'**Identifiant** se remplit tout seul (`tonton-flambeur`) : c'est le nom du dossier.
3. Écris une **Description** drôle (elle s'affiche dans la collection du joueur).
4. À droite, choisis l'image :
   - **Importer une image** : clique sur la zone (ou glisse ton fichier dessus). PNG ou JPG, n'importe quelle taille.
     L'atelier l'ajuste tout seul en 32×32 : il enlève le fond uni, ajoute un contour sombre et pose le personnage au sol.
     Coche **Retourner** si ton personnage regarde vers la gauche (il doit regarder vers la **droite**).
   - ou **Composer** : choisis corps, cheveux, habits, chapeau, accessoire et couleurs. Le bouton 🎲 **Au hasard** donne des idées.
     Pour les humains : costume, blouson de cuir, survêtement, sweat à capuche, haillons, fourrure, thobe ; dreadlocks, cheveux en pétard, dégarni ;
     bonnet rasta, casquette à l'envers, bandana, keffieh, casque de moto ; canne, déambulateur, mallette, bouteille, micro, guitare ;
     cigare, cernes, dent en or, lunettes de soleil (dans « Lunettes »), et **En bande** (deux copains dessinés derrière lui, pour les groupes).
5. Regarde l'**aperçu animé** : ton client marche, s'assoit sur un tabouret, se relève et repart, comme dans le jeu.
6. Clique sur **Créer ce client**. Le message vert indique le dossier créé.
7. Clique sur **Tester dans le jeu** : une partie d'essai s'ouvre où **seul ce client** vient jouer.
   Cette partie d'essai n'est jamais sauvegardée : ta vraie partie n'est pas touchée.

Les réglages (budget, patience…) ont des valeurs par défaut raisonnables : tu peux les laisser pour commencer.

### Modifier, dupliquer

- Clique sur un client dans la liste de gauche, change ce que tu veux, puis **Enregistrer les modifications**.
- **Dupliquer** crée une copie à renommer : pratique pour faire une variante (« Mamie Jackpot » → « Papy Jackpot »).
- L'identifiant ne change plus après la création : les sauvegardes des joueurs s'en servent pour la collection.
- Un ⚠ rouge dans la liste signale un client mal rempli (passe la souris dessus pour lire le problème).

Pour **supprimer** un client : supprime son dossier dans `src/content/npcs/` (clic droit → Supprimer dans VS Code).
Les parties existantes ne cassent pas : il disparaît simplement du jeu.

---

## 2. Les réglages d'un client

| Champ dans l'atelier | Dans `npc.json` | Rôle | Exemple |
|---|---|---|---|
| Nom | `nom` | nom affiché | `"Mamie Jackpot"` |
| Identifiant | `id` | identique au nom du dossier (minuscules, chiffres, tirets) | `"mamie-jackpot"` |
| Description | `description` | phrase drôle de la collection | `"A vendu son dentier pour une dernière partie."` |
| Taux d'apparition | `poids` | score : plus grand = vient plus souvent (Mamie : 10, La Baleine : 1). On peut aussi taper un **pourcentage** : l'atelier calcule le score | `5` |
| Salles où il vient | `lieux` | les salles cochées : 1 = cave, 2 = arrière-salle… 5 = Las Vegas (noms dans `src/content/salles.json`) | `[1, 2, 3]` |
| Étoiles minimum | `qualiteMin` | qualité de clientèle exigée (1 à 5 étoiles) | `1` |
| Budget | `budget` | dollars qu'il vient dépenser (multipliés par le lieu) | `40` |
| Générosité | `generosite` | vitesse à laquelle il dépense (1 = normal, 2 = double) | `1.2` |
| Patience | `patience` | secondes qu'il accepte de rester, attente comprise | `90` |
| Vitesse de marche | `vitesse` | 1 = normal, 0,4 = très lent | `0.8` |
| Jeux | `jeuxPreferes` | ses jeux : `blackjack`, `machine-a-sous`, `roulette`. Liste vide = il joue à tout | `["machine-a-sous"]` |
| Seulement ces jeux | `jeuxExclusifs` | `true` = il ne joue **qu'à** ces jeux (s'il n'y en a aucun dans le casino, il ne vient pas) ; `false` = de préférence, sinon ailleurs | `true` |
| Comportement | `comportement` | effet spécial, voir plus bas | `"normal"` |
| Gros gain 🤑 | `grosseMise` | chance (de 0 à 1) qu'il mise énormément pendant une visite et perde tout : le casino encaisse un gros gain (son budget ×6). Affichée avec 🤑 dans l'onglet Clients. 0 = jamais (un clochard), 0,3 = souvent (un cheikh) | `0.05` |
| Boit des verres / Peut se marier | `boit`, `marie` | `false` = il ne boit jamais (ni verre à sa table, ni coin boisson) / il n'est jamais choisi pour un mariage. Absents = oui | `false` |
| Répliques | `repliques` | phrases des bulles : `arrivee`, `attente`, `depart`, `jackpot` (il gagne le jackpot), `grossePerte` (sa grosse mise est perdue), `jackpotVoisin` (un autre client gagne le jackpot ; vide = phrases communes de `texts.json`), `sortie` (ruiné par sa grosse mise, raccompagné dehors : « Ma femme va me tuer ») | voir les clients existants |
| (Composer) | `apparence` | la composition faite dans l'atelier, pour pouvoir la retoucher. Le jeu l'ignore. | |

Attention : dans la cave, la clientèle a **1 étoile** au maximum. Un client à 2 étoiles minimum, ou qui n'a pas la salle 1 cochée, ne viendra qu'après le déménagement vers l'arrière-salle (salle 2).

### Rareté : calculée toute seule

Tu ne choisis plus « commun / rare / légendaire » : tu règles le **taux d'apparition**, et la rareté affichée dans la collection en découle.
Le pourcentage = la chance que le prochain client qui entre soit celui-là, dans la **première salle cochée**.

- **Commun** : 4 % ou plus
- **Rare** : de 1,5 % à 4 %
- **Légendaire** : moins de 1,5 %

Ce pourcentage dépend aussi des autres clients : ajouter beaucoup de clients dans la cave fait baisser la part de chacun.
L'atelier affiche le pourcentage dans chaque salle cochée, à jour pendant que tu tapes.

### Comportements

La liste est dans `src/content/comportements.json`.

| Comportement | Effet | Disponible |
|---|---|---|
| `normal` | Rien de spécial. | oui |
| `amene-ami` | En arrivant, fait parfois venir un autre client juste derrière lui (chance réglée dans `comportements.json`). | oui |
| `monnaie-bizarre` | Des pièces étranges (« +3 zorgs ») flottent au-dessus de lui pendant qu'il joue. Effet visuel seulement. | oui |
| `nocturne` | Ne vient que si la salle est sombre : pas plus de `lumiereMax` points de lumière dans la décoration (un néon = 1). | oui |
| `plombier` | Répare gratuitement une machine en panne en passant (à moins de `rayon` cases), une fois par visite. | oui |
| `tricheur` | Bloque une place sans payer jusqu'à ce qu'un videur (ou le patron, en restant à côté) l'expulse. | oui |

Un comportement inconnu (faute de frappe) donne un message, et le client joue normalement.

---

## 3. L'image `sprite.png`

Fond transparent, personnage tourné **vers la droite**. Deux formats acceptés :

- **Simple** : une image de **32×32**. Le jeu l'anime tout seul (rebond en marchant, balancement assis, miroir pour aller à gauche).
- **Complète** : une planche de **128×96**, cases de 32×32.
  Ligne 1 = immobile (4 images), ligne 2 = marche (4), ligne 3 = assis (4).

Conseils :
- Les pieds en bas de la case. Le haut de la tête vers la ligne 4 ou 5.
- Assis, le jeu le pose sur un tabouret : en image simple, il cache les 6 dernières lignes (le bas des jambes).
- Avec l'atelier, n'importe quelle image convient : il la réduit et la nettoie. Une planche dessinée en plus grand (256×192, 384×288…) est aussi reconnue.

Image absente, illisible ou de mauvaise taille : un personnage gris avec un « ? » s'affiche à sa place, avec un message. Le jeu ne plante jamais.

---

## 4. À la main (sans l'atelier)

1. Dans `src/content/npcs/`, crée un dossier au nom du client, en minuscules avec des tirets : `tonton-flambeur`.
2. Copie dedans le `npc.json` d'un client existant (par exemple `mamie-jackpot`) et change les valeurs (tableau ci-dessus).
   Mets `"id": "tonton-flambeur"` (le même nom que le dossier) et supprime le bloc `"apparence"` si tu fournis ta propre image.
3. Ajoute ton `sprite.png` dans le même dossier.
4. Lance `npm run dev` (ou recharge la page) : le client est détecté tout seul.

Si un champ est mal rempli, le client est ignoré et un message clair s'affiche (à l'écran pendant `npm run dev`, et dans la console du navigateur).

---

## 5. Vérifier

- `npm test` vérifie que tous les clients sont valides et que leurs images ont la bonne taille.
- Pendant `npm run dev`, l'adresse `http://localhost:5173/?client=tonton-flambeur` lance la partie d'essai avec ce seul client (c'est ce que fait le bouton « Tester dans le jeu »).
- `npm run art` redessine les images manquantes des clients composés dans l'atelier. Il ne touche jamais une image importée.
