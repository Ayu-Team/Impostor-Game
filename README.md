# Jeu de l'imposteur

**[🎮 Jouer à L’Imposteur en ligne](https://impostor-game-izt9.onrender.com/)**

Un jeu de mots et de bluff pour 3 à 8 joueurs, en ligne ou en local, développé avec **React, TypeScript et Node.js**.

Tout le monde reçoit le même mot secret, sauf l'imposteur. Donnez des indices, repérez celui qui improvise, puis votez.

![Les trois suspects du jeu](public/bureau.webp)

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

- Salons de 3 à 8 joueurs, avec code à cinq caractères, lien et mot de passe facultatif
- Profil avec pseudo et personnage dont on choisit la couleur
- Indices par écrit dans le chat, ou à l'oral dans un vocal externe comme Discord
- Reconnexion possible pendant 30 secondes après une coupure

L’hôte choisit les options et lance la manche. Les votes manquants à la fin du chrono comptent comme des abstentions. Le mode vocal utilise une application externe au choix du groupe.

Une déconnexion met la manche en pause. Le joueur dispose de 30 secondes pour reprendre sa place dans le même onglet. Après ce délai ou en cas de départ volontaire, la manche en cours est annulée. Les joueurs restants conservent leurs scores. Si l’hôte part, le suivant reprend la main.

### En local

- Un seul appareil, que les joueurs se passent pour découvrir leur mot
- Indices et votes à l'oral. Confirmez la majorité à main levée puis saisissez le nombre de voix par suspect. Les voix non attribuées comptent comme des abstentions.
- Après le chargement de la page, une partie locale se déroule entièrement dans le navigateur. Un rechargement efface la partie locale.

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

Utilisez Git et **Node.js 22.13+** avec npm. Le projet a été testé avec Node.js 24.

```bash
git clone https://github.com/wathan0210-maker/Impostor-Game.git
cd Impostor-Game
npm ci
npm run dev
```

Ouvrez [le jeu](http://localhost:3000). Pour tester le mode en ligne sur une seule machine, ouvrez trois onglets indépendants, créez un salon dans le premier et rejoignez-le avec deux autres pseudos.

### Tests et production

```bash
npm test
npm run build
npm start
```

Un seul processus Node sert le client compilé dans `dist/` et les connexions Socket.IO. Par défaut, la production écoute sur `0.0.0.0` au port `3000`. Les variables `HOST` et `PORT` permettent de changer ces valeurs.

- **Même Wi-Fi** — ouvrez sur chaque appareil l’adresse réseau de l’ordinateur qui exécute `npm start`, par exemple `http://192.168.1.20:3000`. Le bouton **Inviter** génère un lien et un QR code à partir de cette adresse. Le code du salon seul ne permet pas de trouver un autre serveur.
- **Internet** — utilisez un hébergement Node avec HTTPS et prise en charge des WebSockets. Déployez une seule instance. Les salons et scores sont en mémoire et disparaissent au redémarrage du serveur.

### Déploiement sur Render

Chaque push sur `main` lance [GitHub Actions](https://github.com/wathan0210-maker/Impostor-Game/actions/workflows/render.yml). Après les tests et la compilation, le workflow demande à Render de déployer le commit vérifié. Un nouveau push remplace une vérification encore en cours. Un succès dans Actions indique que Render a accepté la demande. La mise en ligne se termine ensuite sur Render.

Le secret de dépôt `RENDER_DEPLOY_HOOK_URL` contient le lien privé du service. En cas de renouvellement, remplacez sa valeur dans les secrets GitHub Actions. Ne publiez jamais ce lien dans le dépôt.

**Attention aux parties en cours.** Un déploiement remplace le processus du jeu. Les salons et scores en mémoire sont alors perdus.

## Ajouter des mots

Les mots sont dans `public/data/mots.json`, classés par catégorie :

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

| Dossier | Responsabilité |
| --- | --- |
| `src/` | Écrans React, sons, profil, jeu local et client Socket.IO |
| `shared/game.ts` | Règles TypeScript communes au navigateur et au serveur |
| `server/` | Express, salons, contrôle des actions, sessions et chronos |
| `public/` | Illustration, icône et dictionnaire de 96 paires réparties en six catégories |
| `tests/` | Tests des règles et intégration multijoueur avec de vrais clients Socket.IO |

Le serveur choisit les cartes, contrôle les tours et dépouille les bulletins. Le dictionnaire est public pour permettre le jeu local. En ligne, chaque joueur reçoit uniquement sa propre carte avant la révélation. Les autres cartes, les bulletins individuels et les jetons des autres joueurs restent côté serveur.

## Feuille de route

- [x] Architecture web, règles partagées et tests
- [x] Menu principal, profil et interface mobile
- [x] Mode local sur un seul appareil
- [x] Salons, invitations, mode écrit et vocal externe
- [x] Déconnexions et reconnexions
- [x] Animations, sons et compilation pour navigateur

## Contribuer

Les idées, les signalements de bugs et les nouvelles paires de mots sont les bienvenus.

1. Ouvrez une *issue* pour décrire le bug ou l'idée.
2. Créez une branche : `git checkout -b ma-fonctionnalite`
3. Ouvrez une *pull request* en expliquant ce qui change et comment le tester.

## Licence

Aucune licence n'est définie pour le moment.
