# Jeu de l'imposteur

**[🎮 Jouer à L’Imposteur en ligne](https://impostor-game-izt9.onrender.com/)**

Un jeu de mots et de bluff pour 3 à 8 joueurs, en ligne ou en local, développé avec **React, TypeScript et Node.js**.

Un mot secret, un ou deux intrus. Donnez un indice sans révéler votre carte, écoutez les autres et votez.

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

### Distribution des cartes

| Variante | Exemple pour le groupe | Imposteur | Mister White | Minimum |
| --- | --- | --- | --- | --- |
| Mot proche | Plage | Piscine | Absent | 3 |
| Sans mot | Plage | Absent | Aucun mot | 3 |
| Mot proche + Mister White | Plage | Piscine | Aucun mot | 4 |

Pour jouer avec les deux intrus, choisissez **Mot proche** et cochez **Ajouter Mister White** dans les options. En local, ajoutez d'abord un quatrième joueur. En ligne, prévoyez au moins quatre places à la création du salon.

### Déroulement

1. **Indices** - Donnez chacun un indice d'un seul mot, assez précis pour convaincre les autres et assez vague pour ne pas aider les intrus.
2. **Vote** - Il s'ouvre quand plus de la moitié des joueurs encore en jeu le demandent. La personne en tête est éliminée uniquement si elle devance tous les autres et reçoit plus de voix que le nombre d'abstentions. Le décompte et son explication restent visibles au moins cinq secondes avant la reprise. Un vote contre une personne partie définitivement devient une abstention. Son auteur garde sa coche.
3. **Dernière chance** - Mister White a droit à une proposition. Pour l’imposteur avec mot, l’hôte peut désactiver la dernière chance. S'il devine le mot du groupe, il gagne seul. S'il échoue et qu'un autre intrus est encore en jeu, la manche continue tant qu'il reste plus de deux joueurs.
4. **Victoire** - Les innocents gagnent lorsque tous les intrus sont éliminés sans avoir deviné le mot. À deux survivants, les intrus encore en jeu gagnent, ensemble s'ils sont tous les deux présents.

## Fonctionnalités

### Cartes et personnages

- Choisissez l’un des huit costumes dans **Mon profil**. En local, le crayon à côté de chaque pseudo permet de changer de personnage ou d’échanger deux costumes.
- Touchez la carte ou **Voir ma carte** pour la retourner. Le mot se masque si vous changez d’onglet. En ligne, vous pouvez le revoir pendant les indices.
- Le chrono devient rouge à cinq secondes. Si vous devez encore jouer, un signal accompagne les trois dernières secondes. Le bouton de son mémorise votre préférence et les animations respectent le réglage de réduction des mouvements de votre appareil.
- Lors d’un vote en mode écrit, le dernier indice de chaque suspect apparaît sous son nom. En fin de manche, le classement indique les points gagnés et les ex æquo.

### En ligne

- **Créer un salon** - Indiquez votre pseudo, choisissez votre personnage, fixez la capacité de 3 à 8 joueurs et ajoutez éventuellement un mot de passe. Le bouton **Inviter** propose un lien et un QR code.
- **Rejoindre** - Sélectionnez un salon ouvert dans la liste ou saisissez son code à cinq caractères. La liste s'actualise toutes les quatre secondes et affiche le pseudo de l'hôte, le code, l'occupation et l'état de la partie. Les salons protégés sont visibles mais demandent leur mot de passe.
- **Jouer** - Les indices passent par le chat écrit ou un appel vocal externe, par exemple Discord. Le jeu ne capte pas le micro. Les votes manquants à la fin du chrono comptent comme des abstentions.
- **Modérer** - L'hôte peut bannir un joueur dans le salon ou depuis le bouclier pendant une manche. L'exclusion est immédiate après confirmation. Elle vaut pour ce salon et repose sur le pseudo et un identifiant conservé dans le navigateur. Sans comptes, le jeu ne peut pas garantir l'identité d'une personne sur différents appareils.

### Maître du jeu

Dans les options en ligne, l’hôte peut désigner un MJ, y compris lui-même. Prévoyez au moins quatre personnes, ou cinq avec deux intrus. Le MJ choisit les mots à chaque partie, de 2 à 30 caractères chacun. En variante Sans mot, seul le mot du groupe est requis. Le serveur attribue les rôles.

Le MJ peut suivre les indices, les mots et les identités des intrus. Il ne joue pas, ne vote pas et ne marque aucun point. Son départ avant la validation des mots ramène le groupe au salon. Après validation, la partie continue.

### Départs et retours

- **Retour au salon** permet de quitter la manche tout en gardant sa place dans le salon. L’hôte peut aussi arrêter la partie pour tous sans modifier les scores. La flèche de retour quitte le salon. Si l’hôte sort du salon, le membre le plus ancien prend la main.
- **Coupure**. Pendant les dix secondes qui suivent la détection, le tour actif est en pause et un vote déjà en cours continue. Les trois premières petites coupures sont tolérées par manche. La quatrième compte immédiatement comme un départ.
- **Rejoindre la partie**. Un ancien participant peut demander son retour à tout moment. Les autres joueurs actifs connectés ont dix secondes pour répondre anonymement. Seule une majorité de refus parmi les réponses entraîne un refus définitif pour cette manche. En cas d’égalité ou de silence, le retour est accepté. Les demandes sont traitées dans l’ordre après les scrutins et les révélations. Le MJ et les joueurs éliminés reviennent sans vote.
- **Départ**. La partie continue à partir de trois joueurs actifs si un intrus reste en jeu. Si le dernier intrus abandonne volontairement, les innocents gagnent sans bonus de vote. Une perte de connexion définitive du dernier intrus ou un effectif insuffisant après le départ d’un innocent termine la manche sans points.
- **Attente**. Un nouvel arrivant ou un joueur dont le retour a été refusé rejoint automatiquement la partie suivante. Les cartes, indices et votes en cours restent privés.

### En local

- Un seul appareil, que les joueurs se passent pour découvrir leur mot
- Indices et votes à l'oral. Confirmez la majorité à main levée puis saisissez le nombre de voix par suspect. Les voix non attribuées comptent comme des abstentions.
- Après le chargement de la page, une partie locale se déroule entièrement dans le navigateur. Un rechargement efface la partie locale.

## Options de partie

| Option | Choix | Par défaut |
| --- | --- | --- |
| Variante | Mot proche / Sans mot | Mot proche |
| Mister White supplémentaire | Oui / Non, avec mot proche dès 4 joueurs | Non |
| Capacité en ligne | 3 à 8 places | 8 |
| Mode d'indices (en ligne) | Écrit / Vocal externe | Écrit |
| Rythme | Chronométré / Libre | Chronométré |
| Durée d'un indice | 15, 30, 45 ou 60 s | 30 s |
| Durée du vote (en ligne) | 30, 45, 60 ou 90 s | 45 s |
| Dernière chance de l’imposteur | Oui / Non | Oui |
| Maître du jeu en ligne | Un membre du salon | Désactivé |
| Scores | Activés / Désactivés | Activés |
| Catégories de mots | Une ou plusieurs, ou paires personnalisées seules | Toutes |

L’ordre est mélangé au début de chaque partie et reste fixe. La frise indique le tour, les passages, les demandes et les votes. En vocal, utilisez **J’ai donné mon mot**. En rythme **chronométré**, attendez un tour complet pour demander le vote. En **Libre**, les tours restent obligatoires sans chrono et le vote peut être demandé à tout moment. Après 60 secondes d’inactivité, plus de la moitié des autres joueurs connectés doivent demander le passage du tour. En local, confirmez cette majorité à main levée.

<details>
<summary>Points par défaut</summary>

Chaque valeur est réglable de 0 à 10.

| Situation | Points |
| --- | --- |
| Le groupe gagne | 2 par innocent |
| Un innocent a voté contre le dernier intrus éliminé et le groupe gagne (en ligne) | +1 |
| Un intrus gagne sans être éliminé | 4 |
| Un intrus éliminé devine le mot | 2 |

</details>

## Lancer le projet

Utilisez Git et **Node.js 22.13+** avec npm. Le projet a été testé avec Node.js 24.

```bash
git clone https://github.com/Ayu-Team/Impostor-Game.git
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

- **Même Wi-Fi** - ouvrez sur chaque appareil l’adresse réseau de l’ordinateur qui exécute `npm start`, par exemple `http://192.168.1.20:3000`. Le bouton **Inviter** génère un lien et un QR code à partir de cette adresse. Le code du salon seul ne permet pas de trouver un autre serveur.
- **Internet** - utilisez un hébergement Node avec HTTPS et prise en charge des WebSockets. Déployez une seule instance. Les salons et scores sont en mémoire et disparaissent au redémarrage du serveur.

### Déploiement sur Render

Chaque push sur `main` lance [GitHub Actions](https://github.com/Ayu-Team/Impostor-Game/actions/workflows/render.yml). Après les tests et la compilation, le workflow demande à Render de déployer le commit vérifié. Un nouveau push remplace une vérification encore en cours. Un succès dans Actions indique que Render a accepté la demande. La mise en ligne se termine ensuite sur Render.

Le secret de dépôt `RENDER_DEPLOY_HOOK_URL` contient le lien privé du service. En cas de renouvellement, remplacez sa valeur dans les secrets GitHub Actions. Ne publiez jamais ce lien dans le dépôt.

**Attention aux parties en cours.** Un déploiement remplace le processus du jeu. Les salons et scores en mémoire sont alors perdus.

## Ajouter des mots

Le jeu propose **679 paires dans 25 thèmes**, avec au moins 25 paires dans chaque thème, dont 40 en Jeux vidéo et 60 en Animé. Les compteurs des options indiquent le nombre de paires disponibles pour chaque thème.

### Dans le jeu

1. Dans **Options de partie → Mots et catégories**, saisissez un mot et un mot proche. Les noms composés sont acceptés.
2. Choisissez **Ajouter la paire** pour chaque duo, puis **Appliquer**. La liste contient jusqu'à 50 paires de 40 caractères par mot. Les doublons sont refusés, même dans l'ordre inverse.
3. Laissez les catégories souhaitées actives pour mélanger les deux sources. Pour jouer seulement avec vos mots, cochez **Inclure mes paires dans le tirage** et choisissez **Tout décocher** dans les catégories.

La liste est conservée sur cet appareil. Dans un nouveau salon, l'hôte peut la réactiver. Les invités voient seulement le nombre de paires personnalisées. Si l'hôte quitte définitivement le salon, sa liste est retirée du salon.

Chaque paire sélectionnée a le même poids au tirage. Le jeu évite de répéter le mot précédent si possible. Les deux mots peuvent échanger leurs rôles. Mister White ne reçoit aucun des deux. Les réponses acceptent les différences de casse, d'accents et d'espacement, ainsi que certaines variantes comme Kirua et Killua.

### Dans le dictionnaire du projet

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
| `shared/game.ts` et `shared/words.ts` | Règles, tirage et validation des paires communs au navigateur et au serveur |
| `server/` | Express, salons, contrôle des actions, sessions et chronos |
| `public/` | Illustrations, icône et dictionnaire de 679 paires réparties en 25 catégories, dont Jeux vidéo et Animé |
| `tests/` | Tests des règles et intégration multijoueur avec de vrais clients Socket.IO |

Le serveur choisit les cartes, contrôle les tours et dépouille les bulletins. Le dictionnaire est public pour permettre le jeu local. En ligne, chaque participant reçoit uniquement sa propre carte avant la révélation. Seul le MJ désigné voit les deux mots et les identités des intrus. Les autres cartes, les bulletins individuels et les jetons des autres joueurs restent côté serveur.

## Feuille de route

- [x] Architecture web, règles partagées et tests
- [x] Menu principal, profil et interface mobile
- [x] Mode local sur un seul appareil
- [x] Salons, invitations, mode écrit et vocal externe
- [x] Paires personnalisées, jeux vidéo et animés
- [x] Mister White seul ou avec un imposteur
- [x] Liste des salons, capacité, bannissement et file d'attente
- [x] Retour au salon, reconnexion et vote anonyme de retour
- [x] Maître du jeu, ordre de passage et bilan du vote
- [x] Animations, sons et compilation pour navigateur

## Contribuer

Les idées, les signalements de bugs et les nouvelles paires de mots sont les bienvenus.

1. Ouvrez une *issue* pour décrire le bug ou l'idée.
2. Créez une branche : `git checkout -b ma-fonctionnalite`
3. Ouvrez une *pull request* en expliquant ce qui change et comment le tester.

## Licence

Aucune licence n'est définie pour le moment.
