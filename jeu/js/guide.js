// ---------- Lunettes connectées : Musk, le guide du musée ----------
// L'interface est projetée dans le champ de vision pendant la visite.
// Événements échangés avec main.js :
//   main  -> lunettes : "musee:lieu" { id, nom, periode, accent }   (nouveau lieu)
//                       "musee:guide-ouvrir" { ...lieu, mode }      (T : saisie, J : mini-jeux, E : borne)
//                       "musee:guide-annule"                        (souris libérée : on ferme tout)
//   lunettes -> main  : "musee:guide-ferme"                         (fin de saisie / jeux : on remarche)
//                       "musee:casse-briques-reussi"                (la porte vers Mars s'ouvre)
//                       "musee:lien-coupe"                          (fin : Musk quitte le Neuralink)
// La souris reste verrouillée : on continue de regarder autour de soi.
import { sons, initialiserSons, ambiance, basculerMuet, estMuet } from './sons.js';
import { creerJeux } from './jeux.js';
import { ACCUEIL, VICTOIRE, FIN } from './dialogues.js';

// Jeu servi par copilote.py (en local sur le port 8000, ou en ligne derrière Caddy) -> même adresse.
// Jeu ouvert autrement (fichier, autre petit serveur local) -> copilote.py en local.
const EN_LOCAL = ['localhost', '127.0.0.1', '[::1]', ''].includes(location.hostname);
const SERVEUR = location.protocol.startsWith('http') && (location.port === '8000' || !EN_LOCAL)
  ? '' : 'http://127.0.0.1:8000';
const MESSAGES_MAX = 6;          // messages gardés dans le champ de vision
const DUREE_AFFICHAGE = 25000;   // une réplique s'efface au bout de 25 s (visible à nouveau avec T)
const DELAI_PRECHAUFFAGE = 2500; // temps passé dans un lieu avant de le préparer côté serveur

const $ = (id) => document.getElementById(id);
const el = {
  lunettes: $('lunettes'),
  lieu: $('lunettes-lieu'),
  son: $('lunettes-son'),
  journal: $('lunettes-journal'),
  saisie: $('lunettes-saisie'),
  aide: $('lunettes-aide'),
  champ: $('guide-question'),
};
const mouvementReduit = matchMedia('(prefers-reduced-motion: reduce)').matches;

let lieu = null;        // lieu actuel { id, nom, periode, accent }
let saisie = false;     // ligne de saisie ouverte
let minuteurPrechauffage = null;
let deconnecte = false;  // fin de la visite : les lunettes sont éteintes
const accueillis = new Set();   // salles où Musk a déjà dit sa phrase d'accueil

const fenetreJeu = $('lunettes-jeu');
const jeux = creerJeux({
  fenetre: fenetreJeu,
  titre: $('jeu-titre'),
  aide: $('jeu-aide'),
  contenu: $('jeu-contenu'),
  canvas: $('jeu-canvas'),
  sons,
  lieu: () => lieu,
  quitter: () => fermerJeux(),
  victoire: () => {
    document.dispatchEvent(new CustomEvent('musee:casse-briques-reussi'));
    setTimeout(() => { fermerJeux(); direMusk(VICTOIRE); }, 2600);
  },
});

// ---------- Affichage ----------
function message(classe, qui, texte) {
  const bloc = document.createElement('div');
  bloc.className = 'lmsg ' + classe;
  if (qui) {
    const nom = document.createElement('span');
    nom.className = 'qui';
    nom.textContent = qui;
    bloc.append(nom);
  }
  const contenu = document.createElement('span');
  contenu.className = 'texte';
  contenu.textContent = texte;
  bloc.append(contenu);
  el.journal.append(bloc);
  while (el.journal.children.length > MESSAGES_MAX) el.journal.firstElementChild.remove();
  return contenu;
}

function effacerPlusTard(bloc, delai = DUREE_AFFICHAGE) {
  setTimeout(() => bloc.classList.add('efface'), delai);
}

function signaler() {   // le point du statut clignote : message entrant
  el.lunettes.classList.remove('entrant');
  void el.lunettes.offsetWidth;
  el.lunettes.classList.add('entrant');
}

// Affiche le texte au fil de l'eau, à vitesse régulière, quelle que soit la taille des morceaux reçus.
function afficheur(cible) {
  let recu = '', affiche = 0, termine = false, finir, minuteur = null, dernierSon = 0;
  const fini = new Promise((r) => { finir = r; });
  function avancer() {
    if (affiche < recu.length) {
      const retard = recu.length - affiche;
      affiche = mouvementReduit ? recu.length : Math.min(recu.length, affiche + (retard > 60 ? 4 : 2));
      cible.textContent = recu.slice(0, affiche);
      const maintenant = performance.now();
      if (maintenant - dernierSon > 55) { sons.donnee(); dernierSon = maintenant; }
    } else if (termine) {
      clearInterval(minuteur);
      finir();
    }
  }
  return {
    ajouter(texte) {
      recu += texte;
      minuteur ??= setInterval(avancer, 18);
    },
    terminer() {
      termine = true;
      minuteur ??= setInterval(avancer, 18);
      return fini;
    },
    get texte() { return recu; },
  };
}

// Réplique prédéfinie de Musk (sans IA), affichée comme une réponse.
function direMusk(texte, quandFini) {
  if (deconnecte) return;
  const reponse = message('musk', 'Musk', '');
  signaler();
  sons.reception();
  const affichage = afficheur(reponse);
  affichage.ajouter(texte);
  affichage.terminer().then(() => {
    effacerPlusTard(reponse.parentElement);
    quandFini?.();
  });
}

// Sur Mars : les deux dernières phrases, puis Musk quitte le Neuralink.
function sequenceFin() {
  fermerSaisie(); fermerJeux();
  setTimeout(() => direMusk(FIN[0], () => setTimeout(() => direMusk(FIN[1], () => setTimeout(deconnexion, 2600)), 2200)), 1600);
}

function deconnexion() {
  fermerSaisie(); fermerJeux();
  sons.deconnexion();
  el.lieu.textContent = 'lien terminé';
  el.lunettes.classList.add('deconnexion');
  setTimeout(() => {
    deconnecte = true;
    el.lunettes.hidden = true;
    ambiance(false);
    document.dispatchEvent(new CustomEvent('musee:lien-coupe'));
  }, 1700);
}

function changerLieu(nouveau) {
  if (!nouveau || nouveau.id === lieu?.id) return;
  const premier = lieu === null;
  lieu = nouveau;
  el.lunettes.style.setProperty('--accent', lieu.accent || '#81ddc9');
  el.lieu.textContent = lieu.nom;
  // Nouveau lieu : nouvelle conversation (copilote.py oublie aussi l'ancienne).
  el.journal.textContent = '';
  if (!premier) {
    effacerPlusTard(message('systeme', null, `Lien recalibré · ${lieu.nom}`).parentElement, 5000);
    sons.lieu();
  }
  // Accueil de Musk, une seule fois par salle (phrases dans js/dialogues.js)
  if (lieu.id === 'mars-exterieur' && !accueillis.has(lieu.id)) {
    accueillis.add(lieu.id);
    sequenceFin();
  } else if (ACCUEIL[lieu.id] && !accueillis.has(lieu.id)) {
    accueillis.add(lieu.id);
    const id = lieu.id;
    setTimeout(() => { if (lieu?.id === id) direMusk(ACCUEIL[id]); }, premier ? 1200 : 900);
  }
  // Si le visiteur reste un peu, Musk lit la salle à l'avance : la 1re question sera rapide.
  clearTimeout(minuteurPrechauffage);
  const id = lieu.id;
  minuteurPrechauffage = setTimeout(() => {
    if (lieu?.id !== id) return;
    fetch(SERVEUR + '/prechauffer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ salle: id }),
    }).catch(() => {});
  }, DELAI_PRECHAUFFAGE);
}

function activer(actif) {
  el.lunettes.classList.toggle('actif', actif);
  if (actif) {
    el.lunettes.classList.remove('demarrage');
    void el.lunettes.offsetWidth;            // relance l'animation de balayage
    el.lunettes.classList.add('demarrage');
    sons.activation();
  }
}

// ---------- Saisie (T) ----------
function ouvrirSaisie() {
  saisie = true;
  activer(true);
  document.body.classList.add('lunettes-saisie-active');
  el.saisie.hidden = false;
  el.aide.hidden = false;
  el.champ.value = '';
  el.champ.focus({ preventScroll: true });
}

function fermerSaisie(prevenirMain = true) {
  if (!saisie) return;
  saisie = false;
  activer(false);
  document.body.classList.remove('lunettes-saisie-active');
  el.saisie.hidden = true;
  el.aide.hidden = true;
  el.champ.blur();
  if (prevenirMain) document.dispatchEvent(new CustomEvent('musee:guide-ferme'));
}

// ---------- Mini-jeux (J) ----------
function ouvrirJeux(mode) {
  activer(true);
  jeux.ouvrir(mode);
}

function fermerJeux(prevenirMain = true) {
  if (!jeux.actif) return;
  jeux.fermer();
  activer(false);
  if (prevenirMain) document.dispatchEvent(new CustomEvent('musee:guide-ferme'));
}

// ---------- Questions à Musk ----------
async function envoyer(question) {
  const salle = lieu?.id;
  const visiteur = message('visiteur', 'Toi', question).parentElement;
  const reponse = message('musk', 'Musk', '');
  const astuce = document.createElement('span');
  astuce.className = 'astuce';
  astuce.textContent = 'fouille ses archives… [J] mini-jeu en attendant';
  reponse.before(astuce);
  reponse.classList.add('attente');
  sons.envoi();

  const affichage = afficheur(reponse);
  let premier = true, erreur = null;
  const recevoir = (texte) => {
    if (premier) {
      premier = false;
      astuce.remove();
      reponse.classList.remove('attente');
      signaler();
      sons.reception();
    }
    affichage.ajouter(texte);
  };

  try {
    const r = await fetch(SERVEUR + '/question', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ salle, question }),
    });
    if (!r.ok || !r.body) {
      const data = await r.json().catch(() => ({}));
      throw new Error(data.erreur || `HTTP ${r.status}`);
    }
    // Réponse diffusée : une ligne JSON par morceau de texte.
    const lecteur = r.body.getReader();
    const decodeur = new TextDecoder();
    let tampon = '';
    for (;;) {
      const { value, done } = await lecteur.read();
      if (done) break;
      tampon += decodeur.decode(value, { stream: true });
      let fin;
      while ((fin = tampon.indexOf('\n')) >= 0) {
        const ligne = tampon.slice(0, fin).trim();
        tampon = tampon.slice(fin + 1);
        if (!ligne) continue;
        const m = JSON.parse(ligne);
        if (m.attente && premier) {   // d'autres visiteurs sont passés avant (une réponse à la fois)
          astuce.textContent = m.attente > 1
            ? `répond à ${m.attente} autres visiteurs avant toi… [J] mini-jeu en attendant`
            : 'répond à un autre visiteur avant toi… [J] mini-jeu en attendant';
        }
        if (m.t) recevoir(m.t);
        if (m.erreur) erreur = m.erreur;
      }
    }
    if (!erreur && !affichage.texte) erreur = 'réponse vide';
  } catch (e) {
    erreur = e instanceof TypeError ? null : e.message;   // TypeError : serveur injoignable
    if (!erreur) erreur = 'hors-ligne';
  }

  if (erreur) {
    sons.erreur();
    if (affichage.texte) {
      affichage.ajouter(' … [transmission interrompue]');   // réponse coupée en route
    } else {
      astuce.remove();
      reponse.classList.remove('attente');
      reponse.parentElement.classList.add('erreur');
      reponse.textContent = erreur === 'hors-ligne'
        ? (EN_LOCAL ? 'Aucun signal. Lance le jeu avec « py copilote.py » pour joindre Musk.'
                    : 'Aucun signal. Musk est injoignable pour le moment, réessaie plus tard.')
        : 'Transmission brouillée : ' + String(erreur).slice(0, 140);
    }
  }
  await affichage.terminer();
  effacerPlusTard(visiteur);
  effacerPlusTard(reponse.parentElement);
}

el.champ.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    const question = el.champ.value.trim().slice(0, 300);
    fermerSaisie();                        // on peut remarcher pendant que Musk répond
    if (question) envoyer(question);
  } else if (e.key === 'Escape') {
    fermerSaisie();
  }
});
el.champ.addEventListener('input', () => sons.touche());

// ---------- Clavier : mini-jeux et son ----------
function clavier(e) {
  if (e.defaultPrevented) return;          // touche déjà utilisée (ex. J qui vient d'ouvrir les jeux)
  if (jeux.actif) {
    if (jeux.touche(e)) e.preventDefault();
    return;
  }
  if (e.type === 'keydown' && e.code === 'KeyM' && !saisie && !el.lunettes.hidden) {
    const muet = basculerMuet();
    el.son.textContent = muet ? 'son coupé' : 'son';
  }
}
document.addEventListener('keydown', clavier);
document.addEventListener('keyup', clavier);

// ---------- Liens avec main.js ----------
document.addEventListener('musee:lieu', (e) => changerLieu(e.detail));
document.addEventListener('musee:guide-ouvrir', (e) => {
  if (deconnecte) { document.dispatchEvent(new CustomEvent('musee:guide-ferme')); return; }
  changerLieu(e.detail);
  const mode = e.detail?.mode;
  if (mode === 'jeux' || mode === 'casse-briques') ouvrirJeux(mode); else ouvrirSaisie();
});
document.addEventListener('musee:guide-annule', () => { fermerSaisie(false); fermerJeux(false); });

// Les lunettes sont visibles pendant la visite (souris verrouillée), pas sur les menus.
document.addEventListener('pointerlockchange', () => {
  const visite = Boolean(document.pointerLockElement);
  el.lunettes.hidden = !visite || deconnecte;
  initialiserSons();
  ambiance(visite && !deconnecte);
});
// Les navigateurs n'autorisent le son qu'après un geste du joueur.
document.addEventListener('pointerdown', initialiserSons, { once: true });
el.son.textContent = estMuet() ? 'son coupé' : 'son';
