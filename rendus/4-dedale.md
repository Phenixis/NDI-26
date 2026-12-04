# 4 · Dédale emagresal of ze night (Lycée Louise Michel, BTS SIO)

## À envoyer (dépôt sur le site NDI, par exemple un README)

1. Le lien de la page.
2. La procédure pour lancer une partie (bouton d'aide ou lien de documentation).
3. Un résumé des actions et séquences cachées.
4. Le lien Git : https://github.com/Phenixis/NDI-26

## État actuel : ❌ à construire

Le musée a un labyrinthe 3D (« Archives interdites »), mais il manque l'essentiel du défi :
portes à effets, tir sur les murs, chronomètre, points, pseudo et classement serveur.

## Proposition : « Dédale des archives »

Un mini-jeu 2D vu de dessus, aux couleurs du musée, lancé depuis une borne dans les Archives
interdites (et dans le menu `J` des lunettes). Il reprend le thème : on traverse les archives
corrompues de la mémoire de l'humanité.

- **Carte** : labyrinthe généré (grille), sortie au nord comme dans la salle 3D.
- **Portes = archives du futur** (IA 2026, Clonage 2029, Fusion 2032…). Effets possibles :
  ±points, commandes inversées, points inversés, téléportation, vitesse, son étrange, brouillard,
  tir différent. L'effet d'une porte **change au fil du temps** et l'apparence ne le révèle pas
  toujours.
- **Séquences cachées** : franchir les portes dans l'ordre chronologique (2026 → 2029 → 2032)
  donne un gros bonus ; passer deux fois de suite la même porte déclenche « boucle temporelle »
  (retour au départ).
- **Tir** (Espace) : murs fissurés destructibles = raccourci ; murs « blindés » = pénalité de temps.
- **Contre la montre** + pseudo → classements serveur : score, temps, portes franchies, clics/tirs.
- **Bonus si le temps le permet** : vue visiteur (spectateur en direct), 2 joueurs en local, bots.
- **Son** : sons synthétisés existants (`js/sons.js`), donc sans problème de droits.

Côté serveur : `POST /scores` et `GET /scores` dans `copilote.py` (fichier JSON, pseudo filtré,
bornes sur les valeurs).

## Texte prêt à envoyer (à compléter une fois le jeu fait)

```
Dédale des archives — Doomed World (NDI 2026)
Lien : https://ndi-26.maximeduhamel.com/?salle=backrooms
Code : https://github.com/Phenixis/NDI-26

Lancer une partie
1. « Entrer dans le musée », puis E devant la borne « Dédale » (ou J → Dédale, n'importe où).
2. Saisir un pseudo, Entrée.
3. ZQSD / flèches pour bouger, Espace pour tirer, Échap pour quitter.
4. Trouver la sortie au nord le plus vite possible en marquant le maximum de points.

Effets des portes : …
Séquences cachées : …
Classements : …
```
