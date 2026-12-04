// ============================================================================
//  IMAGES DES ŒUVRES : c'est le SEUL fichier à remplir pour les images.
//
//  1. Mets ton image dans le dossier  jeu/images/  (.jpg, .jpeg, .png ou .webp).
//  2. Écris son chemin entre les guillemets, sur la ligne de l'œuvre :
//         'oeuvre-8':  'images/zidane.jpg',   // Coup de boule de Zidane (2006)
//  3. Laisse '' (vide) pour garder le visuel actuel de l'œuvre.
//
//  L'image s'affiche sur le mur du musée ET dans la fiche qui s'ouvre au clic.
//  Vérification : « npm test » signale un chemin qui ne mène à aucun fichier.
// ============================================================================

export const IMAGES = {
  // ── 01 · La révolution de poche (2006–2012) ──
  'oeuvre-7':         'images/iphone.jpg',   // Premier iPhone (2007) · maquette 3D, l'image remplace le cartel
  'oeuvre-8':         'images/zidane.jpg',   // Coup de boule de Zidane (2006)
  'oeuvre-9':         'images/sarkozy_2007.jpg',   // Élection de Nicolas Sarkozy (2007)
  'oeuvre-10':        'images/ratatouille.jpg',   // Sortie de Ratatouille (2007)
  'oeuvre-11':        'images/twitter.jpg',   // Twitter (2006)
  'oeuvre-12':        'images/pluton.jpg',   // Pluton, planète naine (2006) · maquette 3D, l'image remplace le cartel
  'oeuvre-13':        'images/tramway.png',   // Inauguration de la ligne 2 du tramway (2006) · maquette 3D, l'image remplace le cartel
  'oeuvre-14':        'images/cpe.webp',   // Crise du CPE (2006)
  'oeuvre-15':        'images/saddam.jpg',   // Mort de Saddam Hussein (2006)
  'oeuvre-16':        'images/calendrier_maya.jpg',   // Fin du monde selon les Mayas (2012)
  'oeuvre-17':        'images/mhsc_champion_2012.jpg',   // MTP champion de Ligue 1 (2012)
  'oeuvre-18':        'images/curiosity.jpg',   // Curiosity · rover martien (2012) · maquette 3D, l'image remplace le cartel
  'oeuvre-19':        'images/gangnam_style.jpg',   // Le phénomène Gangnam Style (2012)

  // ── 02 · Le monde connecté (2013–2026) ──
  'oeuvre-20':        'images/mariage_pour_tous.jpg',   // Premier mariage homosexuel en France (2013)
  'oeuvre-21':        'images/random_access_memories.jpg',   // Random Access Memories (2013)
  'oeuvre-22':        'images/gta5.png',   // Grand Theft Auto V (2013)
  'histoire-2014-1':  'images/rosetta_philae.jpg',   // Rosetta et Philae (2014) · maquette 3D, l'image remplace le cartel
  'histoire-2015-2':  'images/cop21.jpg',   // Accord de Paris (2015)
  'histoire-2016-3':  'images/pokemon_go.jpg',   // Pokémon GO (2016)
  'histoire-2017-4':  'images/console_hybride.jpg',   // Console hybride (2017) · maquette 3D, l'image remplace le cartel
  'histoire-2019-5':  'images/trou_noir_m87.jpg',   // Première image d’un trou noir (2019) · maquette 3D, l'image remplace le cartel
  'histoire-2020-6':  'images/covid19.jpg',   // Pandémie de COVID-19 (2020) · maquette 3D, l'image remplace le cartel
  'histoire-2022-7':  'images/james_webb.jpg',   // Les premières images de James Webb (2022) · maquette 3D, l'image remplace le cartel
  'histoire-2022-8':  'images/ia_conversationnelle.jpg',   // L’IA conversationnelle (2022) · maquette 3D, l'image remplace le cartel
  'histoire-2024-9':  'images/jo_paris_2024.jpg',   // Jeux olympiques de Paris (2024)
  'histoire-2025-10': 'images/sommet_ia_2025.jpg',   // Sommet pour l’action sur l’IA (2025)

  // ── I · L'âge d'or de l'IA (2026–2028) ──
  'ia-or-1':          '',   // Anthropic : entrée en bourse (2026) · archive, l'image remplace l'illustration
  'ia-or-2':          '',   // Agent ChatGPT détourné (2026) · archive, l'image remplace l'illustration
  'ia-or-3':          '',   // Les agents deviennent la norme (2027) · archive, l'image remplace l'illustration
  'ia-or-4':          '',   // La médecine augmentée (2028) · archive, l'image remplace l'illustration

  // ── Archives interdites · Labyrinthe (2026 // 2052 ?) ──
  'anomalie-1':       '',   // Archive irrécupérable (2026 / 2052) · archive, l'image remplace l'illustration
  'anomalie-2':       '',   // Fragment : ordre contradictoire (2037 / 2027) · archive, l'image remplace l'illustration
  'anomalie-3':       '',   // Rappel de l’IA (????) · archive, l'image remplace l'illustration

  // ── II · Début de la fin de l'humanité (2029–2033) ──
  'debut-fin-1':      '',   // Clonage de personnalité (2029) · archive, l'image remplace l'illustration
  'debut-fin-2':      '',   // Louer son double (2030) · archive, l'image remplace l'illustration
  'debut-fin-3':      '',   // Des lois incompatibles (2031) · archive, l'image remplace l'illustration
  'debut-fin-4':      '',   // La fusion devient maîtrisable (2032) · archive, l'image remplace l'illustration
  'debut-fin-5':      '',   // Revenu universel, chômage de masse (2033) · archive, l'image remplace l'illustration

  // ── III · La fin du monde (2036–2040) ──
  'fin-monde-1':      '',   // Deux humanités : pro-clones (2036) · archive, l'image remplace l'illustration
  'fin-monde-2':      '',   // Deux humanités : anti-clones (2036) · archive, l'image remplace l'illustration
  'fin-monde-3':      '',   // Rupture des communications (2037) · archive, l'image remplace l'illustration
  'fin-monde-4':      '',   // Transmissions contradictoires (2038) · archive, l'image remplace l'illustration
  'fin-monde-5':      '',   // Dernier signal terrestre (2040) · archive, l'image remplace l'illustration
  'fin-monde-6':      '',   // Un champ magnétique artificiel (2040) · archive, l'image remplace l'illustration

  // ── IV · La vie sur Mars (2034–2044) ──
  'mars-1':           '',   // Première base martienne (2034) · archive, l'image remplace l'illustration
  'mars-2':           '',   // Premier enfant martien (2035) · archive, l'image remplace l'illustration
  'mars-3':           '',   // Mars autonome (2041) · archive, l'image remplace l'illustration
  'mars-4':           '',   // Premières plantes martiennes (2042) · archive, l'image remplace l'illustration
  'mars-5':           '',   // Mission de retour (2043) · archive, l'image remplace l'illustration
  'mars-6':           '',   // Les Jeux olympiques martiens (2044) · archive, l'image remplace l'illustration
};
