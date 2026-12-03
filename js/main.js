import * as THREE from 'three';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';

// ---------- Constantes ----------
const HAUTEUR_YEUX = 1.6;  // hauteur de la caméra au-dessus du sol de la salle (m)
const VITESSE = 3;         // vitesse de déplacement (m/s)
const MARGE = 0.6;         // distance minimale entre la caméra et un mur (m)
const EPAISSEUR_MUR = 0.2;
const DISTANCE_MUR_OEUVRE = 0.15;
const HAUTEUR_CABINE = 2.2; // hauteur de la cage d'ascenseur au-dessus du plancher d'un niveau (m)
const MARGE_TROU = 0.05;    // jeu entre la cabine et le trou percé dans les dalles (m)
const DUREE_TRAJET = 3;     // durée d'un trajet d'ascenseur (s)

// ---------- Données ----------
const data = await fetch('data/musee.json').then((r) => r.json());

// ---------- DOM ----------
const $ = (id) => document.getElementById(id);
const dom = {
  scene: $('scene'),
  start: $('start'),
  btnStart: $('btn-start'),
  musee: $('musee-nom'),
  crosshair: $('crosshair'),
  hint: $('hint'),
  debug: $('debug'),
  info: $('info'),
  infoClose: $('info-close'),
  infoImage: $('info-image'),
  infoTitre: $('info-titre'),
  infoAuteur: $('info-auteur'),
  infoAnnee: $('info-annee'),
  infoDescription: $('info-description'),
};
dom.musee.textContent = data.musee.nom;
document.title = `${data.musee.nom} – NDI 26`;

// ---------- Renderer / scène / caméra ----------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
dom.scene.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(data.musee.couleurFond);
scene.add(new THREE.AmbientLight(0xffffff, 0.4));

const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.1, 100);
camera.position.set(data.musee.depart.x, HAUTEUR_YEUX, data.musee.depart.z);
camera.rotation.y = data.musee.depart.regard ?? 0;

// ---------- Contrôles ----------
const controls = new PointerLockControls(camera, renderer.domElement);
const touchesEnfoncees = {};
let panneauOuvert = false;
let oeuvreSurvolee = null;
let etageJoueur = 0; // étage où se trouve le visiteur (utilisé pour les collisions)
let trajet = null;   // trajet d'ascenseur en cours

const raycaster = new THREE.Raycaster();
raycaster.far = 4;
const centreEcran = new THREE.Vector2(0, 0);

// ---------- Salles ----------
const salles = data.salles;
const ascenseurs = data.ascenseurs ?? [];

// Trous percés dans les dalles pour laisser passer la cabine (coordonnées locales à la salle)
for (const salle of salles) {
  salle.trousSol = [];
  salle.trousPlafond = [];
}
for (const asc of ascenseurs) {
  const n = asc.niveaux.length;
  asc.niveaux.forEach((id, i) => {
    const salle = salles.find((s) => s.id === id);
    const trou = {
      u: asc.centre.x - salle.centre.x,
      v: asc.centre.z - salle.centre.z,
      d: asc.taille / 2 + MARGE_TROU,
    };
    if (i < n - 1) salle.trousPlafond.push(trou); // il y a un étage au-dessus
    if (i > 0) salle.trousSol.push(trou);         // il y a un étage en dessous
  });
}

// Ajoute un polygone fermé (points locaux [u, v]) au chemin 2D.
// s = +1 pour un plafond, -1 pour un sol : la rotation de la dalle inverse l'axe v.
function tracerPolygone(chemin, points, s) {
  points.forEach(([u, v], i) => {
    if (i === 0) chemin.moveTo(u, s * v);
    else chemin.lineTo(u, s * v);
  });
  chemin.closePath();
}

function tracerContour(chemin, salle, s) {
  if (salle.forme === 'ronde') {
    chemin.absarc(0, 0, salle.rayon, 0, Math.PI * 2, false);
    return;
  }
  const L = salle.largeur / 2;
  const P = salle.profondeur / 2;
  tracerPolygone(chemin, [[-L, -P], [L, -P], [L, P], [-L, P]], s);
}

// Dalle (sol ou plafond) de la forme de la salle, avec ses trous éventuels
function construireDalle(salle, trous, s, y, materiau) {
  const forme = new THREE.Shape();
  tracerContour(forme, salle, s);
  for (const t of trous) {
    const trou = new THREE.Path();
    const { u, v, d } = t;
    tracerPolygone(trou, [[u - d, v - d], [u + d, v - d], [u + d, v + d], [u - d, v + d]], s);
    forme.holes.push(trou);
  }
  const mesh = new THREE.Mesh(new THREE.ShapeGeometry(forme, 64), materiau);
  mesh.rotation.x = s < 0 ? -Math.PI / 2 : Math.PI / 2;
  mesh.position.set(salle.centre.x, y, salle.centre.z);
  return mesh;
}

function construireSalle(salle) {
  const y0 = salle.base ?? 0;
  const H = salle.hauteur;
  const { x: cx, z: cz } = salle.centre;
  const ronde = salle.forme === 'ronde';

  const murMat = new THREE.MeshStandardMaterial({
    color: salle.couleurMur,
    roughness: 0.9,
    side: ronde ? THREE.BackSide : THREE.FrontSide,
  });
  const solMat = new THREE.MeshStandardMaterial({ color: salle.couleurSol, roughness: 0.7 });

  scene.add(
    construireDalle(salle, salle.trousSol, -1, y0, solMat),
    construireDalle(salle, salle.trousPlafond, 1, y0 + H, murMat),
  );

  if (ronde) {
    const mur = new THREE.Mesh(new THREE.CylinderGeometry(salle.rayon, salle.rayon, H, 64, 1, true), murMat);
    mur.position.set(cx, y0 + H / 2, cz);
    scene.add(mur);
  } else {
    const L = salle.largeur;
    const P = salle.profondeur;
    // [largeur, hauteur, profondeur, x, y, z]
    const murs = [
      [L, H, EPAISSEUR_MUR, cx, y0 + H / 2, cz - P / 2], // nord
      [L, H, EPAISSEUR_MUR, cx, y0 + H / 2, cz + P / 2], // sud
      [EPAISSEUR_MUR, H, P, cx - L / 2, y0 + H / 2, cz], // ouest
      [EPAISSEUR_MUR, H, P, cx + L / 2, y0 + H / 2, cz], // est
    ];
    for (const [w, h, d, x, y, z] of murs) {
      const mur = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), murMat);
      mur.position.set(x, y, z);
      scene.add(mur);
    }
  }

  const lampe = new THREE.PointLight(0xfff1dd, 12, 0);
  lampe.position.set(cx, y0 + H - 0.3, cz);
  scene.add(lampe);
}

// Rotation Y de la normale intérieure de chaque mur (la face de l'œuvre regarde vers la pièce)
const ROTATION_MUR = { nord: 0, sud: Math.PI, ouest: Math.PI / 2, est: -Math.PI / 2 };

// Position monde d'une œuvre sur son mur (salle rectangulaire) ou sur la paroi (salle ronde)
function positionSurMur(salle, oeuvre) {
  const L = salle.largeur;
  const P = salle.profondeur;
  const { x: cx, z: cz } = salle.centre;
  const r = DISTANCE_MUR_OEUVRE;

  if (salle.forme === 'ronde') {
    // angle 0 = côté nord, angles croissants vers l'est
    const a = oeuvre.angle ?? 0;
    const rayon = salle.rayon - r;
    return { x: cx + rayon * Math.sin(a), z: cz - rayon * Math.cos(a), rot: -a };
  }

  const d = oeuvre.decalage ?? 0;
  switch (oeuvre.mur) {
    case 'nord': return { x: cx + d, z: cz - P / 2 + r, rot: ROTATION_MUR.nord };
    case 'sud':  return { x: cx + d, z: cz + P / 2 - r, rot: ROTATION_MUR.sud };
    case 'ouest': return { x: cx - L / 2 + r, z: cz + d, rot: ROTATION_MUR.ouest };
    case 'est':  return { x: cx + L / 2 - r, z: cz + d, rot: ROTATION_MUR.est };
    default:
      console.warn(`Mur inconnu pour ${oeuvre.id} : ${oeuvre.mur}`);
      return { x: cx, z: cz, rot: 0 };
  }
}

// Texture de remplacement quand il n'y a pas d'image
function textureProvisoire(oeuvre) {
  const largeur = 512;
  const hauteur = Math.round((512 * oeuvre.hauteur) / oeuvre.largeur);
  const canvas = document.createElement('canvas');
  canvas.width = largeur;
  canvas.height = hauteur;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = oeuvre.couleur ?? '#777777';
  ctx.fillRect(0, 0, largeur, hauteur);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 36px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const lignes = decouper(ctx, oeuvre.titre, largeur * 0.85);
  const interligne = 44;
  const y0 = hauteur / 2 - ((lignes.length - 1) * interligne) / 2;
  lignes.forEach((ligne, i) => ctx.fillText(ligne, largeur / 2, y0 + i * interligne));

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function decouper(ctx, texte, largeurMax) {
  const mots = texte.split(' ');
  const lignes = [];
  let ligne = '';
  for (const mot of mots) {
    const essai = ligne ? `${ligne} ${mot}` : mot;
    if (ctx.measureText(essai).width > largeurMax && ligne) {
      lignes.push(ligne);
      ligne = mot;
    } else {
      ligne = essai;
    }
  }
  if (ligne) lignes.push(ligne);
  return lignes;
}

const interactibles = [];

function construireOeuvre(oeuvre, salle) {
  const p = positionSurMur(salle, oeuvre);
  const base = salle.base ?? 0;

  const groupe = new THREE.Group();
  groupe.position.set(p.x, base + oeuvre.y, p.z);
  groupe.rotation.y = p.rot;

  const cadre = new THREE.Mesh(
    new THREE.BoxGeometry(oeuvre.largeur + 0.08, oeuvre.hauteur + 0.08, 0.04),
    new THREE.MeshStandardMaterial({ color: '#2b2118', roughness: 0.5 }),
  );

  const toile = new THREE.Mesh(
    new THREE.PlaneGeometry(oeuvre.largeur, oeuvre.hauteur),
    new THREE.MeshStandardMaterial({ map: textureProvisoire(oeuvre), roughness: 0.6 }),
  );
  toile.position.z = 0.03;
  toile.userData.oeuvre = oeuvre;

  // Vraie image si elle existe, sinon on garde la texture provisoire
  if (oeuvre.image) {
    new THREE.TextureLoader().load(
      oeuvre.image,
      (texture) => {
        texture.colorSpace = THREE.SRGBColorSpace;
        toile.material.map = texture;
        toile.material.needsUpdate = true;
      },
      undefined,
      () => console.warn(`Image introuvable : ${oeuvre.image}`),
    );
  }

  groupe.add(cadre, toile);
  scene.add(groupe);
  interactibles.push(toile);

  // Spot dirigé sur l'œuvre
  const spot = new THREE.SpotLight(0xfff4e0, 25, 12, Math.PI / 7, 0.4, 1.5);
  spot.position.set(
    p.x + Math.sin(p.rot) * 1.8,
    base + salle.hauteur - 0.3,
    p.z + Math.cos(p.rot) * 1.8,
  );
  spot.target.position.set(p.x, base + oeuvre.y, p.z);
  scene.add(spot, spot.target);
}

for (const salle of salles) construireSalle(salle);
for (const oeuvre of data.oeuvres) {
  const salle = salles.find((s) => s.id === oeuvre.salle);
  if (!salle) {
    console.warn(`Salle introuvable pour ${oeuvre.id} : ${oeuvre.salle}`);
    continue;
  }
  construireOeuvre(oeuvre, salle);
}

// ---------- Ascenseurs ----------
// Chaque ascenseur : une cabine (plancher mobile) qui monte/descend dans une cage fixe.
const etatsAscenseurs = [];

function construireAscenseur(def) {
  const niveaux = def.niveaux.map((id) => salles.find((s) => s.id === id));
  const demi = def.taille / 2;
  const sommet = Math.max(...niveaux.map((s) => s.base ?? 0)) + HAUTEUR_CABINE;

  // Cage : quatre montants fixes du sol jusqu'au niveau le plus haut
  const metal = new THREE.MeshStandardMaterial({ color: '#8d959e', metalness: 0.6, roughness: 0.35 });
  const cage = new THREE.Group();
  cage.position.set(def.centre.x, 0, def.centre.z);
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const montant = new THREE.Mesh(new THREE.BoxGeometry(0.05, sommet, 0.05), metal);
    montant.position.set(sx * demi, sommet / 2, sz * demi);
    cage.add(montant);
  }
  scene.add(cage);

  // Cabine : plancher + lumière, déplacée verticalement
  const cabine = new THREE.Group();
  const plancher = new THREE.Mesh(
    new THREE.BoxGeometry(def.taille, 0.08, def.taille),
    new THREE.MeshStandardMaterial({ color: '#5b4636', roughness: 0.8 }),
  );
  plancher.position.y = 0.04;
  const lampe = new THREE.PointLight(0xfff1dd, 3, 4);
  lampe.position.set(0, HAUTEUR_CABINE - 0.4, 0);
  cabine.add(plancher, lampe);
  cabine.position.set(def.centre.x, niveaux[0].base ?? 0, def.centre.z);
  scene.add(cabine);

  etatsAscenseurs.push({ def, niveaux, cabine, etage: 0 });
}

for (const asc of ascenseurs) construireAscenseur(asc);

// Le visiteur est-il au-dessus de la cabine (dans son emprise au sol) ?
function dansCabine(etat) {
  const demi = etat.def.taille / 2;
  return (
    Math.abs(camera.position.x - etat.def.centre.x) <= demi &&
    Math.abs(camera.position.z - etat.def.centre.z) <= demi
  );
}

// Ascenseur utilisable tout de suite : le visiteur est dedans, au même étage que la cabine
function ascenseurAccessible() {
  if (trajet) return null;
  return etatsAscenseurs.find((e) => e.etage === etageJoueur && dansCabine(e)) ?? null;
}

function demarrerTrajet(etat) {
  const cible = (etat.etage + 1) % etat.niveaux.length;
  trajet = {
    etat,
    cible,
    depart: etat.cabine.position.y,
    arrivee: etat.niveaux[cible].base ?? 0,
    debut: performance.now(),
  };
  // Le visiteur se place au centre de la cabine pendant le trajet
  camera.position.x = etat.def.centre.x;
  camera.position.z = etat.def.centre.z;
  for (const k in touchesEnfoncees) touchesEnfoncees[k] = false;
}

function mettreAJourTrajet() {
  if (!trajet) return;
  const t = Math.min((performance.now() - trajet.debut) / (DUREE_TRAJET * 1000), 1);
  const progression = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2; // accélération puis freinage
  const y = trajet.depart + (trajet.arrivee - trajet.depart) * progression;
  trajet.etat.cabine.position.y = y;
  camera.position.y = y + HAUTEUR_YEUX;

  if (t >= 1) {
    trajet.etat.etage = trajet.cible;
    etageJoueur = trajet.cible;
    trajet = null;
  }
}

// ---------- Collisions ----------
// Vrai si (x, z) est dans la salle de l'étage donné, à MARGE des murs
function dansUneSalle(x, z, etage) {
  return salles.some((s) => {
    if ((s.etage ?? 0) !== etage) return false;
    const dx = x - s.centre.x;
    const dz = z - s.centre.z;
    if (s.forme === 'ronde') return Math.hypot(dx, dz) <= s.rayon - MARGE;
    return Math.abs(dx) <= s.largeur / 2 - MARGE && Math.abs(dz) <= s.profondeur / 2 - MARGE;
  });
}

// ---------- Déplacement ----------
function mettreAJourDeplacement(dt) {
  const avant =
    (touchesEnfoncees.KeyW || touchesEnfoncees.ArrowUp ? 1 : 0) -
    (touchesEnfoncees.KeyS || touchesEnfoncees.ArrowDown ? 1 : 0);
  const droite =
    (touchesEnfoncees.KeyD || touchesEnfoncees.ArrowRight ? 1 : 0) -
    (touchesEnfoncees.KeyA || touchesEnfoncees.ArrowLeft ? 1 : 0);
  if (avant === 0 && droite === 0) return;

  // Normalise la diagonale pour ne pas aller plus vite en diagonale
  const pas = (VITESSE * dt) / Math.hypot(avant, droite);

  const ancienX = camera.position.x;
  const ancienZ = camera.position.z;
  controls.moveForward(avant * pas);
  controls.moveRight(droite * pas);

  // Collisions : on glisse le long des murs si un seul axe est bloqué
  const nx = camera.position.x;
  const nz = camera.position.z;
  if (!dansUneSalle(nx, nz, etageJoueur)) {
    if (dansUneSalle(nx, ancienZ, etageJoueur)) camera.position.z = ancienZ;
    else if (dansUneSalle(ancienX, nz, etageJoueur)) camera.position.x = ancienX;
    else {
      camera.position.x = ancienX;
      camera.position.z = ancienZ;
    }
  }
}

// ---------- Interaction avec les œuvres ----------
function mettreAJourSurvol() {
  raycaster.setFromCamera(centreEcran, camera);
  const impact = raycaster.intersectObjects(interactibles, false)[0];
  oeuvreSurvolee = impact ? impact.object : null;

  const etat = ascenseurAccessible();
  let texte = null;
  if (oeuvreSurvolee) {
    texte = `Cliquer pour voir : ${oeuvreSurvolee.userData.oeuvre.titre}`;
  } else if (etat) {
    const cible = etat.niveaux[(etat.etage + 1) % etat.niveaux.length];
    texte = `Appuyer sur E : aller à ${cible.nom}`;
  }

  if (texte) {
    dom.hint.textContent = texte;
    dom.hint.hidden = false;
  } else {
    dom.hint.hidden = true;
  }
}

function ouvrirInfo(oeuvre) {
  dom.infoTitre.textContent = oeuvre.titre;
  dom.infoAuteur.textContent = oeuvre.auteur ?? '';
  dom.infoAnnee.textContent = oeuvre.annee ?? '';
  dom.infoDescription.textContent = oeuvre.description ?? '';
  if (oeuvre.image) {
    dom.infoImage.src = oeuvre.image;
    dom.infoImage.alt = oeuvre.titre;
    dom.infoImage.hidden = false;
  } else {
    dom.infoImage.hidden = true;
  }

  panneauOuvert = true;
  dom.info.hidden = false;
  controls.unlock();
}

function fermerInfo() {
  dom.info.hidden = true;
  panneauOuvert = false;
  controls.lock();
}

// ---------- Événements ----------
dom.btnStart.addEventListener('click', () => controls.lock());
dom.infoClose.addEventListener('click', fermerInfo);

controls.addEventListener('lock', () => {
  dom.start.hidden = true;
  dom.crosshair.hidden = false;
});

controls.addEventListener('unlock', () => {
  dom.crosshair.hidden = true;
  dom.hint.hidden = true;
  // Les touches peuvent être "coincées" si on relâche pendant le verrouillage
  for (const k in touchesEnfoncees) touchesEnfoncees[k] = false;
  if (!panneauOuvert) {
    dom.btnStart.textContent = 'Reprendre la visite';
    dom.start.hidden = false;
  }
});

// On utilise event.code (position physique) : ZQSD en AZERTY fonctionne grâce à KeyW/KeyA/KeyS/KeyD
document.addEventListener('keydown', (e) => {
  touchesEnfoncees[e.code] = true;
  if (e.code === 'Escape' && panneauOuvert) fermerInfo();
  if (e.code === 'KeyE' && !e.repeat && controls.isLocked) {
    const etat = ascenseurAccessible();
    if (etat) demarrerTrajet(etat);
  }
  if (e.code === 'F3') dom.debug.hidden = !dom.debug.hidden; // DEBUG
});
document.addEventListener('keyup', (e) => {
  touchesEnfoncees[e.code] = false;
});

// DEBUG : compteurs pour comprendre ce qui se passe
const debug = { souris: 0, dx: 0, dy: 0, dernierEvent: '' };
document.addEventListener('mousemove', (e) => {
  debug.souris++;
  debug.dx = e.movementX;
  debug.dy = e.movementY;
});
document.addEventListener('keydown', (e) => { debug.dernierEvent = `keydown ${e.code}`; });
document.addEventListener('keyup', (e) => { debug.dernierEvent = `keyup ${e.code}`; });

document.addEventListener('mousedown', () => {
  if (controls.isLocked && oeuvreSurvolee) {
    ouvrirInfo(oeuvreSurvolee.userData.oeuvre);
  }
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---------- Boucle ----------
const horloge = new THREE.Clock();

renderer.setAnimationLoop(() => {
  const dt = Math.min(horloge.getDelta(), 0.05); // évite les sauts après un onglet en veille
  mettreAJourTrajet();
  if (controls.isLocked) {
    if (!trajet) mettreAJourDeplacement(dt);
    mettreAJourSurvol();
  }
  renderer.render(scene, camera);

  // DEBUG
  if (!dom.debug.hidden) {
    const touches = Object.keys(touchesEnfoncees).filter((k) => touchesEnfoncees[k]).join(', ') || '—';
    dom.debug.textContent =
      `verrouillé : ${controls.isLocked}\n` +
      `touches enfoncées : ${touches}\n` +
      `mousemove : ${debug.souris} (dx ${debug.dx}, dy ${debug.dy})\n` +
      `dernier événement : ${debug.dernierEvent}\n` +
      `position : x ${camera.position.x.toFixed(2)}, y ${camera.position.y.toFixed(2)}, z ${camera.position.z.toFixed(2)}\n` +
      `étage : ${etageJoueur}\n` +
      `rotation Y : ${camera.rotation.y.toFixed(2)}`;
  }
});
