# Jeu de l'imposteur

Un jeu de mots et de bluff pour 3 à 8 joueurs, en ligne ou en local, développé avec **Godot 4** et **GDScript**.

Tout le monde reçoit le même mot secret, sauf l'imposteur. Donnez des indices, repérez celui qui improvise, puis votez.

> **Statut : en développement.** Ce README décrit le jeu prévu. L'avancement réel est indiqué dans la [feuille de route](#feuille-de-route).

## Sommaire

- [Règles du jeu](#règles-du-jeu)
- [Fonctionnalités](#fonctionnalités)
- [Options de partie](#options-de-partie)
- [Lancer le projet](#lancer-le-projet)
- [Ajouter des mots](#ajouter-des-mots)
- [Architecture](#architecture)
- [Feuille de route](#feuille-de-route)
- [Contribuer](#contribuer)
- [Licence](#licence)

## Règles du jeu

1. **Distribution** : chaque joueur découvre son mot sur une carte. L'imposteur reçoit un mot proche (« piscine » au lieu de « plage ») ou aucun mot, selon la variante.
2. **Indices** : les joueurs donnent des indices d'un seul mot, assez clairs pour prouver qu'ils connaissent le mot, assez vagues pour ne pas aider l'imposteur.
3. **Vote** : la partie continue jusqu'à ce que plus de la moitié des joueurs demandent un vote. Le joueur le plus désigné est éliminé, sauf en cas d'égalité ou s'il n'a pas plus de voix que d'abstentions.
4. **Fin de partie** :
   - **Le groupe gagne** s'il élimine l'imposteur et que celui-ci ne devine pas le mot.
   - **L'imposteur gagne** s'il devine le mot après son élimination, ou s'il ne reste plus que 2 joueurs, dont lui.

## Fonctionnalités

### En ligne

- Rooms de 3 à 8 joueurs, avec mot de passe facultatif
- Profil avec pseudo et personnage dont on choisit la couleur
- Indices par écrit dans le chat, ou à l'oral dans un vocal externe comme Discord
- Reconnexion possible pendant 30 secondes après une coupure

Le jeu n'intègre pas de chat vocal.

### En local

- Un seul appareil, que les joueurs se passent pour découvrir leur mot
- Indices et votes à l'oral

## Options de partie

| Option | Choix | Par défaut |
| --- | --- | --- |
| Variante | Mot proche / Sans mot | Mot proche |
| Mode d'indices (en ligne) | Écrit / Vocal externe | Écrit |
| Rythme | Chronométré / Libre | Chronométré |
| Durée d'un indice | 15, 30, 45 ou 60 s | 30 s |
| Durée du vote (en ligne) | 30, 45, 60 ou 90 s | 45 s |
| Scores | Activés / Désactivés | Activés |
| Catégories de mots | Une ou plusieurs | Toutes |

En rythme **chronométré**, chacun parle à son tour et le vote est possible après un premier tour complet. En rythme **libre**, il n'y a ni ordre ni chrono, et un vote peut être demandé à tout moment.

<details>
<summary>Points par défaut</summary>

Chaque valeur est réglable de 0 à 10.

| Situation | Points |
| --- | --- |
| Le groupe gagne | 2 par innocent |
| Un innocent a voté contre l'imposteur au dernier vote et le groupe gagne (en ligne) | +1 |
| L'imposteur gagne sans être éliminé | 4 |
| L'imposteur est éliminé, mais devine le mot | 2 |

</details>

## Lancer le projet

### Prérequis

- [Godot 4](https://godotengine.org/download), version standard
- Git

### Client

```bash
git clone <url-du-depot>
cd <nom-du-depot>
```

Ouvrez ensuite Godot, importez le fichier `project.godot`, puis lancez le jeu avec **F5**.

### Serveur

Le mode en ligne a besoin d'un serveur dédié. Il fait partie du même projet et se lance sans interface graphique :

```bash
godot --headless --path . -- --server
```

L'adresse et le port se règlent dans le fichier de configuration du dossier `data/`. Pour jouer par Internet, le port choisi doit être accessible depuis l'extérieur.

Le mode local fonctionne sans serveur.

## Ajouter des mots

Les mots sont dans `data/mots.json`, classés par catégorie :

```json
{
  "categories": [
    {
      "nom": "Lieux",
      "paires": [
        ["plage", "piscine"],
        ["école", "bibliothèque"]
      ]
    }
  ]
}
```

Une bonne paire réunit deux mots connus de tous, assez proches pour partager des indices, mais pas synonymes.

## Architecture

```text
autoload/     Réseau, profil, sons, changement de scène
core/         Règles du jeu, sans interface ni réseau
server/       Rooms, sessions et chronos
scenes/       Un dossier par écran
components/   Avatar, carte, chat, panneau d'options, chrono
data/         Mots et configuration
tests/        Tests des règles
```

- **Règles partagées** : le mode local et le serveur utilisent le même code dans `core/`.
- **Serveur autoritaire** : il tire les mots, gère les chronos, compte les votes et vérifie les actions des joueurs.
- **Mots protégés** : chaque client ne reçoit que son propre mot avant la révélation.
- **Réseau** : API multijoueur haut niveau de Godot, avec `WebSocketMultiplayerPeer`.

## Feuille de route

- [ ] Architecture du projet
- [ ] Règles du jeu et tests
- [ ] Menu principal, profil et composants d'interface
- [ ] Mode local
- [ ] Serveur, rooms et lobby
- [ ] Partie en ligne, à l'écrit et en vocal externe
- [ ] Déconnexions et reconnexions
- [ ] Animations, sons et exports Windows et Linux

## Contribuer

Les idées, les signalements de bugs et les nouvelles paires de mots sont les bienvenus.

1. Ouvrez une *issue* pour décrire le bug ou l'idée.
2. Créez une branche : `git checkout -b ma-fonctionnalite`
3. Ouvrez une *pull request* en expliquant ce qui change et comment le tester.

## Licence

Aucune licence n'est définie pour le moment.
