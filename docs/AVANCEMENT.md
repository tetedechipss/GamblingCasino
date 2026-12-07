# Avancement de la phase 3

Ce fichier suit la phase 3 (« la boucle complète »), étape par étape. À relire avant de reprendre le travail.

| # | Étape | État |
|---|---|---|
| 1 | Bricoleur, serveur, videur : pannes, boissons, tricheurs | fait |
| 2 | Décoration, effets d'agencement, étoiles de qualité | à faire |
| 3 | Les 24 cartes bonus (1 parmi 3) | à faire |
| 4 | Déménagement vers l'arrière-salle, poker et craps, Réputation et son arbre, traits de patron | à faire |
| 5 | Gains hors ligne | à faire |
| 6 | Effets des clients laissés de côté en phase 2 (hors lieux 3 à 6) | à faire |
| 7 | Simulateur `npm run balance` et réglages jusqu'au premier déménagement | à faire |

## Étape 1 — Employés, pannes, boissons, tricheurs

- **Pannes** : une machine à sous tombe en panne après environ 150 s de jeu (`panneApres` dans `equipment.json`, un peu différent d'une machine à l'autre mais **sans hasard**). En panne, elle ne rapporte plus et clignote, avec une clé au-dessus. Le patron la répare en restant à côté (`regles.json` → `panne.dureeReparation`), le **bricoleur** le fait tout seul.
- **Boissons** : un client qui joue depuis 30 s a soif (icône de verre), puis toutes les 45 s. Assoiffé, il perd patience deux fois plus vite. Le patron le sert en passant à côté de lui ; le **serveur** s'en charge. Une boisson rend 15 s de patience.
- **Tricheurs** : le Tricheur à Fausse Moustache s'assoit sans rien dépenser (étiquette « Tricheur ! »). Il part tout seul au bout d'un long moment ; le **videur** l'expulse, le patron aussi en restant un instant à côté.
- Réglages dans `src/content/regles.json`. Nouveaux employés dans `staff.json` (`max` = nombre maximum, `duree` = temps d'une intervention).
- Sauvegarde : version 4 (les anciennes parties gagnent les nouveaux champs automatiquement).
- Objectifs ajoutés : bricoleur, serveur, videur.
