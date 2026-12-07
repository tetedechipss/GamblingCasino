# Ajouter un client (sans toucher au code)

> Version courte. L'atelier PNJ (`npm run npc`, formulaire + aperçu animé) arrive en phase 2 et ce guide sera complété.

## 1. Créer le dossier

Dans `src/content/npcs/`, crée un dossier au nom du client, en minuscules avec des tirets : par exemple `vampire-insomniaque`.

## 2. Ajouter `npc.json`

Copie le `npc.json` d'un client existant (par exemple `mamie-jackpot`) puis modifie-le :

| Champ | Rôle | Exemple |
|---|---|---|
| `id` | identique au nom du dossier | `"vampire-insomniaque"` |
| `nom` | nom affiché | `"Vampire Insomniaque"` |
| `description` | phrase drôle | `"Ne dort jamais. Ne paie qu'en pièces anciennes."` |
| `rarete` | `commun`, `rare` ou `legendaire` | `"rare"` |
| `lieuMin` | premier lieu où il vient (1 = cave) | `1` |
| `qualiteMin` | étoiles minimum de la clientèle (1 à 5) | `1` |
| `poids` | fréquence d'apparition (plus grand = plus souvent) | `5` |
| `budget` | argent qu'il vient dépenser ($) | `50` |
| `generosite` | multiplicateur de dépense par seconde (1 = normal) | `1.2` |
| `patience` | secondes qu'il accepte de rester | `120` |
| `vitesse` | vitesse de marche (1 = normal) | `0.8` |
| `jeuxPreferes` | jeux qu'il cherche en priorité : `blackjack`, `machine-a-sous`, `roulette` | `["roulette"]` |
| `comportement` | `normal` (d'autres arriveront plus tard) | `"normal"` |
| `repliques` | phrases dans les bulles : `arrivee`, `attente`, `depart` | voir exemples |

Si un champ est mal rempli, le client est ignoré et un message clair s'affiche (dans la console du navigateur, et à l'écran pendant `npm run dev`). Le jeu ne plante jamais.

## 3. Ajouter `sprite.png`

Deux formats acceptés, fond transparent, personnage tourné **vers la droite** :

- **Simple** : une image de **32×32**. Le jeu l'anime tout seul (rebond, balancement, miroir).
- **Complet** : une planche de **128×96** (cases de 32×32). Ligne 1 = immobile (4 images), ligne 2 = marche (4), ligne 3 = assis (4).

Image absente ou mauvaise taille : un personnage de secours gris avec un « ? » s'affiche, avec un message.

## 4. Vérifier

Lance `npm run dev` : le client est détecté automatiquement. `npm test` vérifie aussi que tous les clients sont valides.
