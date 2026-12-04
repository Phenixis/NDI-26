# DOOMED WORLD — NDI 2026

Musée des mémoires, 2006–2046 : visite immersive en 3D dans le navigateur. Les deux salles historiques du projet de base sont conservées ; les nouvelles salles suivent le PDF `Doomed World NDI.pdf`. Les événements futurs sont des éléments de fiction, pas des prédictions ou des faits historiques.

## Parcours final

| Espace | Identifiant pour le débogage | Contenu |
|---|---|---|
| Garage de départ | `salle-0` | Début de la visite |
| 01 · La révolution de poche | `salle-1` | 2006–2012, spirale rétro |
| 02 · Le monde connecté | `salle-ronde` | 2013–2026, galerie contemporaine |
| I · L'âge d'or de l'IA | `ia-or` | 2026–2028, quatre archives |
| Ascenseur | `salle-ascenseur` | Appuyer sur E dans la cabine |
| Archives interdites | `backrooms` | Labyrinthe, trois transmissions contradictoires |
| II · Début de la fin de l'humanité | `debut-fin` | 2029–2033, cinq archives |
| III · La fin du monde | `fin-monde` | 2036–2040, six archives |
| IV · La vie sur Mars | `mars` | 2034–2044, six archives |
| V · Le casse-briques | `casse-briques` | Borne d'arcade : gagner ouvre la porte vers Mars |
| Mars · La colonie | `mars-exterieur` | Extérieur habité (dômes, serre, cultures, colons), panneau de fin, Musk se déconnecte |

Les onze espaces sont reliés par neuf couloirs. Le parcours ne nécessite aucune téléportation manuelle. Toutes les archives du futur (21 événements + 3 anomalies) et les 26 œuvres historiques sont cliquables ; les socles contiennent également des objets 3D interactifs. La porte du couloir vers Mars reste verrouillée tant que le casse-briques n'est pas gagné.

Pour tester une salle directement, ajouter `?salle=ia-or`, `?salle=backrooms`, `?salle=mars` ou l'un des identifiants du tableau à l'adresse. Les accès directs après le sas déverrouillent celui-ci pour faciliter le débogage.

- **Moteur 3D** : [Three.js](https://threejs.org/) (r170 inclus localement sous licence MIT, pas de build)
- **Front** : HTML / CSS / JavaScript vanilla (ES modules)
- **Données** : `data/musee.json` (salles et œuvres)
- **Hébergement** : Docker (musée + Caddy) sur le serveur qui héberge Ollama

## Guide IA : Musk et les lunettes connectées

Le visiteur porte des lunettes connectées : une interface projetée dans son champ de vision (coins de visée, statut « MUSK·LINK » aux couleurs de la salle).

| Touche | Action |
|---|---|
| `T` | Parler à Musk : on écrit en continuant de regarder autour de soi. `Entrée` envoie la question et rend la main, et la réponse s'affiche mot à mot pendant qu'on se déplace. |
| `J` | Mini-jeux : Champ d'astéroïdes, Quiz des archives (années des œuvres de la salle), Signal perdu. `J` pour fermer, `⌫` pour revenir au menu. |
| `M` | Couper ou remettre le son (sons spatiaux synthétisés, sans fichier audio). |

- Lancer le jeu **avec le guide** : sur la machine qui héberge Ollama, depuis le dossier parent, `python3 copilote.py`. Le script parle à Ollama en direct (http://127.0.0.1:11434, réglable avec `OLLAMA_URL`), sert ce dossier `jeu/` sur http://127.0.0.1:8000 et ouvre le navigateur s'il y a un écran.
- Mise en ligne : `docker compose up -d --build` dans le dossier parent (voir `compose.yaml` et `.env.example`). Caddy reçoit les visiteurs sur les ports 80/443 avec HTTPS automatique.
- Chaque visiteur a sa propre conversation (cookie `visiteur`). Le serveur ne génère qu'une réponse à la fois : les suivants voient « répond à un autre visiteur avant toi ».
- Musk ne parle que du lieu où se trouve le visiteur. Sa mémoire est vidée quand on change de lieu. Ce qu'il sait : les fiches de `data/musee.json`, complétées par `../info.json` (table `COMPLEMENTS` dans `../musee.py`).
- Vitesse : en mode `rapide` (réglage `MODE` dans `../copilote.py`), le serveur appelle Ollama directement, diffuse la réponse mot à mot et prépare la salle à l'avance. Le début de la demande étant identique pour une même salle, Ollama le garde en cache. Le mode `crewai` reste disponible.
- Lancé avec `python3 -m http.server`, le jeu reste jouable. Les lunettes indiquent alors « Aucun signal ».
- Code : `js/guide.js` (lunettes), `js/jeux.js` (mini-jeux), `js/sons.js` (sons), quelques lignes dans `js/main.js` (touches T et J, événements `musee:*`).

## Structure

```
index.html          Page unique, import map vers Three.js local
css/style.css       Styles (menus, panneau d'information, viseur)
js/main.js          Scène, murs, œuvres, rendu, interactions
js/navigation.js    Géométrie des collisions et transitions entre salles
js/archives.js      Illustrations originales procédurales des archives
js/decors.js        Socles et décors historiques du futur
js/ambiance.js      Matériaux, architecture et identité visuelle par époque
js/modeles.js       Maquettes historiques originales
js/images.js       CHEMINS DES IMAGES DES ŒUVRES (seul fichier à remplir pour les images)
js/dialogues.js    Répliques prédéfinies de Musk : accueil de chaque salle, victoire, fin
js/mars.js         Extérieur martien de fin de visite
js/guide.js        Lunettes connectées (Musk), js/jeux.js mini-jeux et casse-briques, js/sons.js sons
images/            Tes images (référencées dans js/images.js)
data/musee.json     Description complète du musée : salles, œuvres, portes, obstacles
vendor/three/       Three.js r170 + PointerLockControls + licence MIT
tests/              Tests automatisés de navigation et démarrage
```

## Lancer en local

Les modules ES ne fonctionnent pas en ouvrant directement le fichier `index.html`, il faut un petit serveur local :

```bash
python3 -m http.server 8000
# ou npx serve .
```

Puis ouvrir l'adresse affichée (ex. http://localhost:8000). Aucun téléchargement de dépendance n'est nécessaire pour lancer le musée.

## Version DA & historique

- Les dix espaces ont une ambiance architecturale spécifique (voir `DA.md`).
- 26 événements historiques, dont 10 maquettes 3D originales ; images à renseigner dans `js/images.js`.
- Les 24 entrées du futur (21 événements + 3 anomalies) et le parcours de l'histoire sont conservés ; la salle « Retour sur Terre » est remplacée par le casse-briques et la sortie sur Mars.
- Les nouveaux repères historiques complètent la période 2014–2025. Les liens de référence pour Rosetta, le trou noir, James Webb et le sommet IA figurent dans `data/musee.json` (sources ESA, EHT, NASA, Élysée).

### Ajouter les images des œuvres

Tout se passe dans **un seul fichier : `js/images.js`**. Chaque œuvre y a sa ligne, avec son titre en commentaire :

```js
'oeuvre-8':  'images/zidane.jpg',   // Coup de boule de Zidane (2006)
```

1. Dépose l'image dans `images/` (`.jpg`, `.jpeg`, `.png` ou `.webp`).
2. Écris son chemin sur la ligne de l'œuvre. Une ligne laissée vide (`''`) garde le visuel actuel.
3. `npm test` vérifie que chaque chemin indiqué mène bien à un fichier.

L'image s'affiche sur le mur du musée et dans la fiche de l'œuvre. N'utilise que des images que tu as le droit de diffuser.

## Version optimisée

- Budget fixe de **6 lumières ponctuelles et 2 spots** (réutilisés entre salles). Les sources les plus proches sont sélectionnées ; les œuvres ont une légère émission pour rester lisibles.
- Plus de recompilation synchrone forcée à chaque chargement de zone. Construction des zones utiles seulement, puis mise en cache des groupes 3D.
- Rendu arrêté sur l'accueil et pendant les fiches d'œuvres ; suspension quand l'onglet est caché.
- Résolution plafonnée à 2,5 millions de pixels ; ratio maximum 1,25 par défaut. Ajouter `?qualite=basse` (ratio max 1) ou `?qualite=haute` (ratio max 2, dans la limite de pixels). Combinable avec `?salle=salle-1&qualite=basse`.
- Collisions limitées à la géométrie réelle de la spirale et aux passages autorisés. Les portes restent solides tant que leur ouverture n'est pas suffisante.
- Détection des œuvres limitée à la salle courante (environ 13 fois/s, vérification immédiate au clic), touches réinitialisées lors de la perte de focus.
- `F3` affiche les informations de diagnostic (position, salle, draw calls, triangles, textures et programmes).
- Les géométries, textures et groupes des zones déjà visitées restent en mémoire pour éviter les à-coups lors des retours. En cas d'agrandissement majeur du musée, prévoir un cache limité avec libération explicite des ressources.

### Tests

```bash
npm test
```

Aucune installation npm nécessaire ; Node.js 20+ recommandé. Les tests utilisent les vraies géométries et classes Three.js, mais simulent le navigateur et le renderer dans le test de démarrage. Ils ne mesurent pas les FPS GPU.

Les événements historiques d'origine sont conservés et complétés. Le placeholder cube est remplacé par de vraies maquettes originales ; la salle ronde conserve sa sortie nord. Les nouveaux décors et affiches sont procéduraux (sans image externe). La règle temporelle Terre/Mars est explicitement une convention narrative du PDF, non une description scientifique.

## Commandes

| Action | Touche |
|---|---|
| Avancer / reculer / côtés | `Z Q S D` (AZERTY) ou `W A S D` ou flèches |
| Regarder | souris (clic dans la page pour verrouiller le pointeur) |
| Voir une œuvre | viser l'œuvre au centre, puis clic |
| Fermer le panneau | `×` ou `Échap` |
| Utiliser l'ascenseur (si configuré) | se placer dans la cabine, puis `E` |
| Diagnostic | `F3` |

## Commencer dans une salle

Le paramètre `salle` de l'adresse fait démarrer la visite dans une salle donnée, au rechargement de la page :

- `http://localhost:8000/?salle=salle-2` ou `?salle=salle-ronde` (id de la salle dans `data/musee.json`)
- `http://localhost:8000/?salle=Salle%202` (nom affiché ; casse et espaces ignorés)

Le visiteur apparaît au centre de la salle (sur la partie plate de l'entrée pour une salle anneau). Une salle inconnue est ignorée et la visite part du point `depart` par défaut.

## Étages et ascenseur

- Une salle a un `etage` (0 = rez-de-chaussée) et un `base` (hauteur de son sol en m). La forme est `rectangle` (`largeur`, `profondeur`) ou `ronde` (`rayon`).
- Un ascenseur est décrit dans `ascenseurs` : `centre`, `taille` (côté de la cabine en m) et `niveaux` (ids des salles, dans l'ordre des étages).
- Les dalles autour de la cage sont percées automatiquement.
- Pour aller à l'étage, se placer dans la cabine (au niveau où elle se trouve) et appuyer sur `E`.

## Ajouter une salle / un obstacle

Une nouvelle salle rectangulaire peut avoir `ouvertureSud` et `ouvertureNord` en mètres. Relier les salles par un couloir dont `entree` et `sortie` correspondent aux ids des salles. Les obstacles rectangulaires internes sont définis relativement au centre de leur salle :
```json
{"x": 1.6, "z": 7, "largeur": 14.8, "profondeur": 0.23}
```
Le champ `socle: true` crée une collision pour un socle existant plutôt qu'un mur. Les thèmes `decor` disponibles sont `ia`, `ascenseur`, `backrooms`, `clones`, `conflit`, `mars`, `retour`.

## Ajouter une œuvre

Dans `data/musee.json`, ajouter un objet dans `oeuvres` :

```json
{
  "id": "oeuvre-5",
  "titre": "Titre",
  "auteur": "Nom de l'artiste",
  "annee": "1889",
  "description": "Texte affiché dans le panneau.",
  "salle": "salle-1",
  "mur": "nord",
  "decalage": 0,
  "y": 1.6,
  "largeur": 1.2,
  "hauteur": 0.9,
  "couleur": "#c9a66b",
  "image": null
}
```

- `mur` : `nord`, `sud`, `est` ou `ouest` (salle `rectangle`)
- `decalage` : position le long du mur, en mètres, par rapport au centre du mur
- `angle` + `cote` : pour une salle `anneau` (`cote` : `exterieur` = paroi extérieure, `interieur` = noyau central). `angle` en radians, 0 = nord
- `cadre` : `{ "style": "translucide" | "plastique", "couleur": "#6fc3ff" }` (optionnel, sinon cadre bois sombre)
- `image` : laisser `null` ; l'image se règle dans `js/images.js`. Ajoute une ligne pour la nouvelle œuvre, sinon `npm test` le signale.

## Salle en anneau et objets

- Une salle `anneau` a `rayonInterieur` (noyau central plein) et `rayonExterieur`. C'est un donut coupé : le visiteur entre au point A (`angle` 0, le plus bas) et suit la spirale jusqu'au point B (sortie, le plus haut). Le sol reste plat sur les `spirale.platEntree` premiers radians (là où on apparaît), monte de `spirale.montee` m, puis reste plat sur les `spirale.plat` derniers radians (la sortie B, où part le couloir). `spirale.tours` = 0.75 (270°). `spirale.debut` décale la spirale : ici A est à l'est (π/2) et B au nord, dans l'axe du couloir. Le plafond suit le sol à hauteur constante. Des murs ferment les extrémités A et B.
- `garage` (anneau, optionnel) : porte de garage à l'entrée A, qui sépare l'anneau de la pièce `pieceAvant`. `lignesPorte` (texte sur la porte, côté pièce précédente), `lignesBienvenue` (néon sur le noyau, visible une fois la porte levée). La porte se lève quand on s'approche (2,5 m) et reste ouverte. Le passage devient praticable après une ouverture suffisante.
- Pièce `rectangle` avec `ouvertSud: true` : pas de mur au sud, le passage est fermé tant que la porte de garage n'est pas levée. `voisines` : ids des pièces chargées avec celle-ci (et éclairées si la porte est levée).
- Un anneau sans `spirale` est plat. Les `angle` des œuvres et objets sont des abscisses sur la spirale (rad, 0 = entrée A).
- Les salles anneau ne supportent pas les ascenseurs verticaux pour l'instant. Le sas de Doomed World est une transition narrative animée au même niveau, dont les portes sont verrouillées jusqu'à l'action E.
- Options de salle : `couleurPlafond`, `couleurNoyau`, `neon` (couleur des néons et du quadrillage du sol), `enseigne` (texte lumineux sur le noyau), `lumiere` (`couleur`, `intensite`).
- `ouvertureSortie` (anneau) : largeur en m de la sortie B percée dans la paroi extérieure. Dans les données fournies, elle fait trois quarts de tour (270°), d’est en ouest en passant par le sud jusqu’à la sortie côté nord, reliée au couloir.
- Couloir : `"forme": "couloir"`, rectangle `x0..x1` × `zLoin..zProche` (`zLoin` = bout du couloir, `zProche` = côté anneau), à la hauteur `base`. Pas de mur au bout : il entre dans la salle suivante. Il est listé avant la salle suivante dans `salles`.
- Salle `ronde` avec `ouverture` (m) : mur percé sur cette largeur, face au sud (vers le couloir).
- `entree` et `sortie` (couloir) : ids des salles reliées, côté anneau et côté salle ronde. Chaque couloir a une porte à chaque bout, qui coulisse à l'approche du visiteur.
- **Chargement par zones** : une salle ou un couloir n'est construit que lorsqu'on en a besoin. Dans une salle, on charge la salle et les couloirs qui y mènent. Dans un couloir, les deux extrémités restent chargées pour permettre les demi-tours sans reconstruction. Les pièces non utiles sont retirées de la scène, mais conservées en cache. Les collisions sont calculées indépendamment du rendu à partir de `data/musee.json` et de l'état des portes.
- Les objets physiques historiques vont dans `objets` : même format que les œuvres, avec `angle` et `rayon` (distance au centre). Ils sont posés sur un socle et tournent lentement.

## Mise en ligne

Le jeu et Musk sont servis ensemble par `copilote.py`, sur le serveur qui héberge Ollama, dans Docker derrière Caddy (HTTPS automatique). Depuis le dossier parent :

```bash
cp .env.example .env      # puis indiquer DOMAINE
docker compose up -d --build
```

Un hébergement statique seul (Vercel, GitHub Pages…) affiche le musée, mais les lunettes restent sans signal : Musk a besoin de `copilote.py`.
