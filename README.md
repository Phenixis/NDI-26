# NDI 26 – Musée virtuel 3D

Visite virtuelle d'un musée en 3D dans le navigateur.

- **Moteur 3D** : [Three.js](https://threejs.org/) (chargé depuis un CDN, pas de build)
- **Front** : HTML / CSS / JavaScript vanilla (ES modules)
- **Données** : `data/musee.json` (salles et œuvres)
- **Hébergement** : Vercel

## Structure

```
index.html          Page unique, import map vers Three.js
css/style.css       Styles (menus, panneau d'information, viseur)
js/main.js          Scène, murs, œuvres, déplacements, interactions
data/musee.json     Description du musée : salles et œuvres
```

## Lancer en local

Les modules ES ne fonctionnent pas en ouvrant directement le fichier `index.html`, il faut un petit serveur local :

```bash
npx serve .
# ou
python3 -m http.server 8000
```

Puis ouvrir l'adresse affichée (ex. http://localhost:8000).

## Commandes

| Action | Touche |
|---|---|
| Avancer / reculer / côtés | `Z Q S D` (AZERTY) ou `W A S D` ou flèches |
| Regarder | souris (clic dans la page pour verrouiller le pointeur) |
| Voir une œuvre | viser l'œuvre au centre, puis clic |
| Fermer le panneau | `×` ou `Échap` |
| Utiliser l'ascenseur | se placer dans la cabine, puis `E` |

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
  "image": "images/oeuvre-5.jpg"
}
```

- `mur` : `nord`, `sud`, `est` ou `ouest` (salle `rectangle`)
- `decalage` : position le long du mur, en mètres, par rapport au centre du mur
- `angle` + `cote` : pour une salle `anneau` (`cote` : `exterieur` = paroi extérieure, `interieur` = noyau central). `angle` en radians, 0 = nord
- `cadre` : `{ "style": "translucide" | "plastique", "couleur": "#6fc3ff" }` (optionnel, sinon cadre bois sombre)
- `image` : chemin vers l'image. Si `null` ou absente, une étiquette colorée avec le titre est affichée.

## Salle en anneau et objets

- Une salle `anneau` a `rayonInterieur` (noyau central plein) et `rayonExterieur`. C'est un donut coupé : le visiteur entre au point A (`angle` 0, le plus bas) et suit la spirale jusqu'au point B (sortie, le plus haut). Le sol reste plat sur les `spirale.platEntree` premiers radians (là où on apparaît), monte de `spirale.montee` m, puis reste plat sur les `spirale.plat` derniers radians (la sortie B, où part le couloir). `spirale.tours` = 0.75 (270°). `spirale.debut` décale la spirale : ici A est à l'est (π/2) et B au nord, dans l'axe du couloir. Le plafond suit le sol à hauteur constante. Des murs ferment les extrémités A et B.
- `garage` (anneau, optionnel) : porte de garage à l'entrée A, qui sépare l'anneau de la pièce `pieceAvant`. `lignesPorte` (texte sur la porte, côté pièce précédente), `lignesBienvenue` (néon sur le noyau, visible une fois la porte levée). La porte se lève quand on s'approche (2,5 m) et reste ouverte.
- Pièce `rectangle` avec `ouvertSud: true` : pas de mur au sud, le passage est fermé tant que la porte de garage n'est pas levée. `voisines` : ids des pièces chargées avec celle-ci (et éclairées si la porte est levée).
- Un anneau sans `spirale` est plat. Les `angle` des œuvres et objets sont des abscisses sur la spirale (rad, 0 = entrée A).
- Les salles anneau ne supportent pas les ascenseurs pour l'instant.
- Options de salle : `couleurPlafond`, `couleurNoyau`, `neon` (couleur des néons et du quadrillage du sol), `enseigne` (texte lumineux sur le noyau), `lumiere` (`couleur`, `intensite`).
- `ouvertureSortie` (anneau) : largeur en m de la sortie B percée dans la paroi extérieure. La spirale fait ici exactement un tour : A et B sont sur la même ligne, côté nord, et la sortie est reliée au couloir.
- Couloir : `"forme": "couloir"`, rectangle `x0..x1` × `zLoin..zProche` (`zLoin` = bout du couloir, `zProche` = côté anneau), à la hauteur `base`. Pas de mur au bout : il entre dans la salle suivante. Il est listé avant la salle suivante dans `salles`.
- Salle `ronde` avec `ouverture` (m) : mur percé sur cette largeur, face au sud (vers le couloir).
- `entree` et `sortie` (couloir) : ids des salles reliées, côté anneau et côté salle ronde. Chaque couloir a une porte à chaque bout, qui coulisse à l'approche du visiteur.
- **Chargement par zones** : une salle ou un couloir n'est construit que lorsqu'on en a besoin. Dans une salle, on charge la salle et les couloirs qui y mènent. Dans un couloir, on charge la salle d'arrivée, et la salle d'origine est déchargée, sauf si on est près de sa porte. La collision reste calculée à partir de `data/musee.json`, indépendamment du chargement.
- Les objets physiques vont dans `objets` : même format que les œuvres, avec `angle` et `rayon` (distance au centre). Ils sont posés sur un socle et tournent lentement.

## Déploiement sur Vercel

Pas de configuration nécessaire : c'est un site statique.

```bash
npm i -g vercel
vercel
```

ou importer le dépôt GitHub depuis le tableau de bord Vercel (Framework preset : *Other*, pas de build command).
