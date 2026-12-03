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

- `mur` : `nord`, `sud`, `est` ou `ouest`
- `decalage` : position le long du mur, en mètres, par rapport au centre du mur
- `image` : chemin vers l'image. Si `null` ou absente, une étiquette colorée avec le titre est affichée.

## Déploiement sur Vercel

Pas de configuration nécessaire : c'est un site statique.

```bash
npm i -g vercel
vercel
```

ou importer le dépôt GitHub depuis le tableau de bord Vercel (Framework preset : *Other*, pas de build command).
