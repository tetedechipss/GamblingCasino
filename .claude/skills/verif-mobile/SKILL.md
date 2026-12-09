---
name: verif-mobile
description: À utiliser après TOUTE modification visible du jeu (menus, boutons, cartes, textes, couleurs, tailles, disposition, page Clients, boutique…). Lance npm run shots, regarde vraiment les captures de téléphone, corrige, recommence jusqu'à ce que ce soit propre.
---

# Vérifier l'affichage sur téléphone

Le jeu se joue surtout sur téléphone, à l'horizontale. On ne juge jamais un affichage « de tête » ni seulement sur PC : on le regarde.

## Marche à suivre (à chaque modification d'affichage)

1. **Lancer** `npm run shots` (le jeu est lancé tout seul s'il ne tourne pas ; `npm run dev` n'est pas obligatoire).
   - Pour aller plus vite en cours de travail : `npm run shots -- --profil=se-h,iphone-h-encoche` et `-- --ecran=boutique` (n'importe quel mot du nom d'un écran).
   - Tailles : `se-h` 667×375 (iPhone SE), `iphone-h` 852×393, `iphone-h-encoche` (idem avec 47 px d'encoche), `android-h` 915×412, `android-h-encoche`, `tel-v` 393×852 (doit montrer « Tourne ton téléphone »), `tablette` 1024×768, `pc` 1920×1080, `safari-barres` 874×290 (informatif : un iPhone dans Safari avec ses barres).
2. **Lire la liste** `test-results/shots/rapport.md` : erreurs de console, boutons de moins de 44 px, textes de moins de 12 px ou coupés, éléments hors de l'écran ou dans la marge de l'encoche, éléments sur la zone du joystick, boutons qui se superposent, défilement de la page ou de gauche à droite.
3. **Regarder vraiment les captures** (outil Read sur les `.png` de `test-results/shots/<taille>/`), **en commençant par la plus petite** (`se-h`), puis `iphone-h-encoche`, `android-h`, `tel-v`, `tablette`, `pc`. Les contrôles automatiques ne voient pas tout : texte moche, trop serré, illisible sur le fond, bouton caché derrière un autre, écran vide, mauvais alignement. Chercher activement ce qui ne va pas, écran par écran.
4. **Corriger**, puis **recommencer** à l'étape 1 jusqu'à ce que la liste soit vide ET que les captures soient belles. Ne pas s'arrêter à « la liste est vide » si une capture est laide.
5. Dire au créateur ce qui a été vérifié (quelles tailles, quels écrans) et ce qui reste (par exemple : pas testé sur un vrai téléphone).

Les fichiers qui font foi : `tools/shots.ts` (écrans, tailles, contrôles), `src/ui/style.css`, `src/ui/cartes.css`, `src/ui/echelle.ts`.

## Règles de design mobile

- **Concevoir d'abord pour le plus petit téléphone horizontal (667 × 375)**, puis agrandir. Si ça tient là, ça tient partout.
- **Tailles relatives plutôt que fixes** : `rem`/`em`, `%`, `vw`/`vh`, `clamp()`, `min()`, `flex`, `grid` avec `minmax()`. Éviter les largeurs/hauteurs en pixels qui ne s'adaptent pas ; une grille de tuiles (`repeat(auto-fill, minmax(…, 1fr))`) vaut mieux qu'une colonne étroite.
- **Menus en plein écran sur téléphone** (boutique, employés, cartes, clients, déménagement…) : pas de volet étroit où le texte s'écrase. Défilement vertical dans le menu si besoin, **jamais de défilement de gauche à droite**, jamais de défilement de la page.
- **Textes courts** : une idée par phrase, pas de paragraphes dans les menus. Le détail va dans une phrase d'aide, pas dans le titre.
- **Taille minimale** : texte ≥ 12 px à l'écran, boutons et zones à toucher ≥ 44 × 44 px (règle 5 de CLAUDE.md), espace d'au moins 8 px entre deux boutons.
- **Encoche** : tout le HTML reste à l'intérieur de `var(--safe-l)` / `var(--safe-r)` / `var(--safe-t)` / `var(--safe-b)` (ne jamais mettre un bouton ou un texte contre le bord de l'écran sans cette marge). Le décor du jeu (canevas) peut passer derrière l'encoche.
- **Joystick** : la moitié gauche de l'écran, en bas, sert à déplacer le patron. Aucun bouton ne doit s'y trouver pendant le jeu ; le menu est à droite.
- **Jamais d'information seulement par la couleur** (rareté : couleur + lettre + pastilles + mot). Contrastes ≥ 4,5 pour 1.
- **Écran peu haut (Safari avec ses barres, ~290 px)** : `src/ui/echelle.ts` réduit un peu les menus. Ne pas s'appuyer dessus pour excuser un menu trop grand à 375 px de haut.
- Ne jamais changer le gameplay en retouchant l'affichage.
