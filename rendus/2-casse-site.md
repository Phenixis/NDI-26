# 2 · Casse-site (UPPA)

## À envoyer

- **Où** : système de dépôt de fichier du site de la Nuit de l'Info
  (en cas de problème : nathan.bechtel@capgemini.com).
- **Contenu** : lien vers le jeu (le sujet national) + quelques explications pour trouver le casse-briques.
- **Oral** : 5 minutes devant au moins 2 examinateurs. Critères : originalité, qualité, mécaniques, plaisir.

## État actuel

- ✅ Hébergé et intégré au sujet national : salle **V · Le casse-briques**, borne d'arcade.
  Gagner ouvre la porte vers Mars (fin de la visite).
- ✅ Accès direct : `https://ndi-26.maximeduhamel.com/?salle=casse-briques`
- ⚠️ Le jeu (`js/jeux.js`, `casseBriques()`) est un casse-briques classique : 8 × 4 briques de couleur,
  3 vies. Il ne « casse » rien du site, alors que l'originalité compte.

## Pour gagner des points d'originalité (au choix)

1. **Les briques sont les archives du futur.** Chaque brique porte le titre et l'année d'un des
   21 événements (IA, clones, guerre…). La casser « efface » ce futur et affiche une ligne de Musk.
   Casser tout le mur = refuser ce futur → la porte vers Mars s'ouvre. Le message de fin du musée
   (« le futur commence par nos choix d'aujourd'hui ») prend tout son sens.
2. **Casser le site lui-même.** Une fois la borne gagnée, un bonus fait sortir la balle de la borne :
   elle rebondit dans la page et casse l'interface (HUD, lunettes, viseur, titre de la salle), qui se
   fissure et tombe, puis se « répare » avec un effet de glitch.
3. Mécaniques en plus : briques solides à 2 coups (les événements graves), bonus qui tombent
   (raquette large, multi-balle), une brique piégée qui inverse les commandes.

## Texte prêt à envoyer

```
Projet : Doomed World — Musée des mémoires (sujet national NDI 2026)
Lien : https://ndi-26.maximeduhamel.com/?salle=casse-briques   (démarre directement devant la borne)
Code : https://github.com/Phenixis/NDI-26 (jeu/js/jeux.js, fonction casseBriques)

Le casse-briques est la dernière salle du musée, avant la sortie sur Mars : il fait partie
du parcours. La porte vers Mars reste fermée tant que la partie n'est pas gagnée.

Comment jouer
1. Cliquer sur « Entrer dans le musée » (la souris se verrouille).
2. S'approcher de la borne d'arcade et appuyer sur E.
3. ← → pour bouger la raquette, Espace pour lancer la balle, J pour quitter.
4. Casser toutes les briques : la porte s'ouvre, Musk commente et on sort sur Mars.

Pour faire la visite complète : https://ndi-26.maximeduhamel.com (environ 15 min, ZQSD + souris).
```
