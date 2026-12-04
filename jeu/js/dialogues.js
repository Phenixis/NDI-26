// ============================================================================
//  RÉPLIQUES PRÉDÉFINIES DE MUSK (sans IA)
//  Une phrase d'accueil par salle, dite une seule fois à la première entrée.
//  Modifie librement les textes ; la clé est l'identifiant de la salle
//  (voir data/musee.json). Les couloirs n'ont pas d'accueil.
// ============================================================================

export const ACCUEIL = {
  'salle-0':         'Bienvenue dans le garage où tout a commencé… mais ça n’a plus aucune importance maintenant.',
  'salle-1':         'Et ici, nous sommes à l’ère des premiers smartphones… mais ça n’a plus aucune importance maintenant.',
  'salle-ronde':     'Le monde connecté. Tout le monde parlait à tout le monde, et personne n’écoutait. Enfin, c’est loin tout ça.',
  'ia-or':           'L’âge d’or de l’IA. Ils pensaient avoir tout compris… on sait comment ça s’est terminé.',
  'salle-ascenseur': 'Un ascenseur. Appuie sur E, je ne vais pas le faire à ta place.',
  'backrooms':       'Les archives corrompues. Même moi, je m’y perds. La sortie est au nord, paraît-il.',
  'debut-fin':       'Le début de la fin. Ils se sont mis à se copier eux-mêmes, comme si un seul ne suffisait pas.',
  'fin-monde':       'La fin du monde. Deux camps, aucun vainqueur. Rien de très original.',
  'mars':            'Mars. Ils sont partis tout recommencer ailleurs… avec les mêmes erreurs, j’imagine.',
  'casse-briques':   'Une borne d’arcade. Casse toutes les briques et la porte s’ouvrira. Non, il n’y a pas d’autre moyen.',
};

// Après la victoire au casse-briques
export const VICTOIRE = 'Bon. La porte est ouverte. Mars t’attend… si ça t’intéresse encore.';

// Sur Mars, à la fin de la visite : dites l'une après l'autre, puis Musk se déconnecte.
export const FIN = [
  'Je n’aime pas cette réalité, mais c’est comme ça.',
  'Je vais quitter votre Neuralink maintenant.',
];
