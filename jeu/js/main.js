import * as THREE from 'three';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { textureArchive } from './archives.js';
import { construireDecor } from './decors.js';
import { textureAmbiance, ajouterAmbiance } from './ambiance.js';
import { modeleHistorique, textureCartel } from './modeles.js';
import { IMAGES } from './images.js';
import { creerNavigation, arcSpirale, angleSpirale, solEn, RECOUVREMENT_COULOIR } from './navigation.js';

// ---------- Constantes ----------
const HAUTEUR_YEUX = 1.6;  // hauteur de la caméra au-dessus du sol de la salle (m)
const VITESSE = 3;         // vitesse de déplacement (m/s)
const EPAISSEUR_MUR = 0.2;
const DISTANCE_MUR_OEUVRE = 0.025; // cadre (4 cm d'épaisseur) posé contre le mur, centre à 2,5 cm de la paroi
const HAUTEUR_CABINE = 2.2; // hauteur de la cage d'ascenseur au-dessus du plancher d'un niveau (m)
const MARGE_TROU = 0.05;    // jeu entre la cabine et le trou percé dans les dalles (m)
const DUREE_TRAJET = 3;     // durée d'un trajet d'ascenseur (s)
const DUREE_CENTRAGE = 0.8; // durée du glissement du visiteur vers le centre de la cabine (s)
const DISTANCE_OUVERTURE_PORTE = 2.5; // une porte de couloir s'ouvre quand le visiteur est à moins de cette distance (m)
const DISTANCE_PRECHARGEMENT = 5;     // près d'un couloir, la salle au bout est chargée d'avance (m)

// ---------- Données ----------
const response = await fetch('data/musee.json');
if (!response.ok) throw new Error(`Données du musée : HTTP ${response.status}`);
const data = await response.json();

// ---------- DOM ----------
const $ = (id) => document.getElementById(id);
const dom = {
  scene: $('scene'),
  start: $('start'),
  btnStart: $('btn-start'),
  status: $('status'),
  hud: $('hud'),
  hudSalle: $('hud-salle'),
  hudPeriode: $('hud-periode'),
  hudProgression: $('hud-progression'),
  objectif: $('objectif'),
  narration: $('narration'),
  final: $('final'),
  rejouer: $('rejouer'),
  recommencer: $('recommencer'),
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
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
// Limite le nombre de pixels calculés sur les écrans Retina/4K ; ratio ajustable par ?qualite=...
const qualite = new URLSearchParams(location.search).get('qualite');
const ratioMax = qualite === 'haute' ? 2 : qualite === 'basse' ? 1 : 1.25;
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, ratioMax, Math.sqrt(2500000 / (window.innerWidth * window.innerHeight))));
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
// Certains navigateurs produisent un grand delta de souris lors du recentrage
// initial du pointeur. On ignore uniquement ce premier delta anormal.
let premierMouvement = true, verrouilleA = 0;
controls.addEventListener('lock',()=>{ premierMouvement=true; verrouilleA=performance.now(); });
document.addEventListener('mousemove',e=>{
  if(!controls.isLocked)return;
  const age=performance.now()-verrouilleA;
  const saut=Math.abs(e.movementX??0)>100 || Math.abs(e.movementY??0)>100;
  // Le recentrage peut produire plusieurs événements, surtout si le shader
  // initial prend du temps. Les mouvements normaux restent immédiatement actifs.
  if(saut&&(age<350||(premierMouvement&&age<1000)))e.stopImmediatePropagation();
  if(!saut||age>=1000)premierMouvement=false;
},true);
const touchesEnfoncees = {};
let panneauOuvert = false;
let oeuvreSurvolee = null;
let etageJoueur = 0; // étage où se trouve le visiteur (utilisé pour les collisions)
let trajet = null;   // trajet d'ascenseur en cours
let sJoueur = 0;     // abscisse du visiteur le long de la spirale (rad, 0 = entrée A)
const archivesVues = new Set();
const totalArchives = (data.oeuvres ?? []).filter(o=>o.archive).length;
const affiches = new Map();
const toiles = new Map();
const versionsPhotos = new Map();
let infoActuelle=null;
let renduNecessaire = true;
// Images des œuvres : les chemins se remplissent dans js/images.js (vide = visuel actuel).
for (const oeuvre of data.oeuvres ?? []) oeuvre.image = IMAGES[oeuvre.id] || null;
let sasDebloque = false;
let casseBriquesReussi = false; // la porte vers Mars s'ouvre après la victoire au casse-briques
let lienCoupe = false;          // fin de la visite : Musk a quitté le Neuralink
let transitionSas = null;
let narrationTemps = 0;
let derniereSalleHud = null;
let positionJoueur = null; // état de navigation : salle courante et abscisse sur la rampe
let guideOuvert = false;   // lunettes connectées (js/guide.js) : saisie (T) ou mini-jeux (J)

// Chargement par zones : chaque salle ou couloir construit ses objets dans son propre groupe
let zoneEnConstruction = null;
// Budget fixe de lumières : les sources des zones sont des descriptions, jamais
// des lumières permanentes dans la scène. Le moteur ne compile qu'un nombre fixe
// de lumières, même si le musée grandit.
const pointsPool = Array.from({ length: 6 }, () => new THREE.PointLight(0xffffff, 0, 9));
const spotsPool = Array.from({ length: 2 }, () => new THREE.SpotLight(0xffffff, 0, 12, Math.PI / 7, 0.4, 1.5));
scene.add(...pointsPool, ...spotsPool, ...spotsPool.map(l => l.target));
const textureLoader = new THREE.TextureLoader();

function ajouter(...objets) {
  const zone = zoneEnConstruction;
  const cibles = new Set(objets.filter(o => o.isSpotLight).map(o => o.target));
  for (const objet of objets) {
    if (zone && objet.isLight) zone.lumieres.push(objet);
    else if (!zone || !cibles.has(objet)) (zone?.group ?? scene).add(objet);
  }
}

function ajouterAnimation(fn) {
  zoneEnConstruction?.animations.push(fn);
}

const raycaster = new THREE.Raycaster();
raycaster.far = 4;
const centreEcran = new THREE.Vector2(0, 0);

// ---------- Salles ----------
const salles = data.salles;
const navigation = creerNavigation(salles);
const sallesParId = new Map(salles.map(s => [s.id, s]));
const oeuvresParId = new Map((data.oeuvres ?? []).map(o=>[o.id,o]));
const contenuParSalle = new Map(salles.map(s => [s.id, { oeuvres: [], objets: [] }]));
for (const oeuvre of data.oeuvres ?? []) contenuParSalle.get(oeuvre.salle)?.oeuvres.push(oeuvre);
for (const objet of data.objets ?? []) contenuParSalle.get(objet.salle)?.objets.push(objet);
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

// Dalle (sol ou plafond) plate de la forme de la salle, avec ses trous éventuels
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

// ---------- Spirale (salle anneau) ----------
// L'abscisse s (rad) est l'angle parcouru depuis l'entrée A : 0 = côté nord, croissant vers l'est.
// Une salle sans `spirale` est un anneau plat (un seul tour, pas de montée).


// Surface plate (sol, plafond) : décalée légèrement vers l'avant pour ne pas scintiller
// quand elle se superpose à une autre surface à la même hauteur (couloir / salle ronde / anneau)
function surfacePlate(options) {
  return new THREE.MeshStandardMaterial({ ...options, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
}



function echantillons(salle) {
  return Math.max(16, Math.ceil(arcSpirale(salle) * 24));
}

// Bande qui suit la spirale : pointsDe(s) renvoie deux points (bord gauche, bord droit) à l'abscisse s
function construireBande(salle, pointsDe, materiau, arc = arcSpirale(salle)) {
  const N = echantillons(salle);
  const positions = [];
  const uvs = [];
  for (let i = 0; i <= N; i++) {
    for (const [x, y, z] of pointsDe((arc * i) / N)) {
      positions.push(x, y, z);
      uvs.push(x, z);
    }
  }
  const index = [];
  for (let i = 0; i < N; i++) {
    const a = 2 * i;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    index.push(a, c, b, b, c, d);
  }
  const geometrie = new THREE.BufferGeometry();
  geometrie.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometrie.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometrie.setIndex(index);
  geometrie.computeVertexNormals();
  return new THREE.Mesh(geometrie, materiau);
}

// Tube suivant la spirale (néons)
function construireTuyau(salle, pointDe, materiau, rayon, arc = arcSpirale(salle)) {
  const N = echantillons(salle);
  const points = [];
  for (let i = 0; i <= N; i++) points.push(new THREE.Vector3(...pointDe((arc * i) / N)));
  const courbe = new THREE.CatmullRomCurve3(points);
  return new THREE.Mesh(new THREE.TubeGeometry(courbe, N, rayon, 8, false), materiau);
}

// Texture de sol quadrillée en néon (1 tuile = 1 m, les UV sont en mètres)
function grilleTexture(fond, ligne) {
  const taille = 256;
  const canvas = document.createElement('canvas');
  canvas.width = taille;
  canvas.height = taille;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = fond;
  ctx.fillRect(0, 0, taille, taille);
  ctx.strokeStyle = ligne;
  ctx.globalAlpha = 0.6;
  ctx.lineWidth = 4;
  ctx.strokeRect(0, 0, taille, taille);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

// Enseigne lumineuse posée sur la paroi extérieure (face intérieure), à l'abscisse s
function construireEnseigne(salle, s, y) {
  const canvas = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.font = 'bold 80px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = salle.neon;
  ctx.shadowBlur = 30;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(salle.enseigne, 640, 128);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  // Légèrement enfoncée dans la paroi : une bande plane de 3 m suit mal la courbure aux extrémités
  const r = salle.rayonExterieur - 0.12;
  const enseigne = new THREE.Mesh(
    new THREE.PlaneGeometry(3, 0.6),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true }),
  );
  enseigne.position.set(salle.centre.x + r * Math.sin(s), y, salle.centre.z - r * Math.cos(s));
  enseigne.rotation.y = -s; // face vers le centre de la salle
  return enseigne;
}

// Texture d'enseigne suspendue : texte en tubes néon (halo coloré + cœur blanc) et cadre néon
function texteNeonSuspendu(lignes, couleur) {
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 450;
  const ctx = canvas.getContext('2d');
  ctx.scale(0.75, 0.75);
  const taille = 118;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.font = `600 ${taille}px system-ui, sans-serif`;
  const yLigne = (i) => 300 + (i - (lignes.length - 1) / 2) * taille * 1.3;

  // Cadre : un tube néon arrondi le long du bord
  const cadre = () => {
    ctx.beginPath();
    ctx.roundRect(30, 30, 1540, 540, 60);
    ctx.stroke();
  };
  ctx.strokeStyle = couleur;
  ctx.shadowColor = couleur;
  for (const [flou, epaisseur] of [[60, 14], [25, 10]]) {
    ctx.shadowBlur = flou;
    ctx.lineWidth = epaisseur;
    cadre();
    lignes.forEach((l, i) => ctx.strokeText(l, 800, yLigne(i)));
  }
  // Cœur du tube : plus clair, presque blanc
  ctx.shadowBlur = 12;
  ctx.strokeStyle = '#ffe6fb';
  ctx.lineWidth = 4;
  cadre();
  ctx.fillStyle = '#ffffff';
  lignes.forEach((l, i) => ctx.fillText(l, 800, yLigne(i)));

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

// Enseigne néon pendue au plafond par deux câbles, en travers du passage de la spirale à l'abscisse s.
// Renvoie { mettreAJour(dt, allume) } : éteinte au départ, elle grésille puis reste allumée.
function construireNeonSuspendu(salle, s, lignes) {
  const { x: cx, z: cz } = salle.centre;
  const { rayonInterieur: ri, rayonExterieur: re, hauteur: H } = salle;
  const a = angleSpirale(salle, s);
  const r = (ri + re) / 2;
  const sol = solEn(salle, s);
  const largeur = 3.2;
  const hauteur = 1.2;
  const yCentre = sol + H - 0.45 - hauteur / 2; // 45 cm de câble sous le plafond

  const groupe = new THREE.Group();
  groupe.position.set(cx + r * Math.sin(a), yCentre, cz - r * Math.cos(a));
  groupe.rotation.y = Math.PI / 2 - a + Math.PI; // face vers l'entrée A, donc vers le visiteur qui arrive

  // Support : plaque sombre semi-transparente, comme un plexiglas fumé
  const support = new THREE.Mesh(
    new THREE.BoxGeometry(largeur, hauteur, 0.03),
    new THREE.MeshStandardMaterial({ color: '#0a0510', roughness: 0.3, metalness: 0.4, transparent: true, opacity: 0.85 }),
  );
  groupe.add(support);

  const texteMat = new THREE.MeshBasicMaterial({
    map: texteNeonSuspendu(lignes, salle.neon),
    transparent: true,
    depthWrite: false,
    color: '#151015',
  });
  const texte = new THREE.Mesh(new THREE.PlaneGeometry(largeur, hauteur), texteMat);
  texte.position.z = 0.02;
  groupe.add(texte);

  // Câbles de suspension
  const cableMat = new THREE.MeshStandardMaterial({ color: '#3a3a44', metalness: 0.8, roughness: 0.3 });
  const longueurCable = sol + H - (yCentre + hauteur / 2); // du haut de la plaque au plafond
  for (const dx of [-largeur / 2 + 0.25, largeur / 2 - 0.25]) {
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, longueurCable, 6), cableMat);
    cable.position.set(dx, hauteur / 2 + longueurCable / 2, 0);
    groupe.add(cable);
  }
  ajouter(groupe);

  // Allumage : quelques ratés irréguliers, puis allumé avec de rares micro-coupures
  const coupures = [0.08, 0.1, 0.06, 0.25, 0.05, 0.12, 0.04, 0.4]; // durées alternées allumé / éteint
  let temps = 0;
  let oscillation = 0;
  const eteint = new THREE.Color('#151015');
  const allume = new THREE.Color('#ffffff');
  return {
    mettreAJour(dt, actif) {
      if (!actif) return;
      temps += dt;
      oscillation += dt;
      let niveau = 1;
      let t = temps - 0.3; // petit délai après l'ouverture de la porte
      if (t < 0) niveau = 0;
      else {
        for (let i = 0; i < coupures.length; i++) {
          if (t < coupures[i]) {
            niveau = i % 2 === 0 ? 0.9 : 0.1;
            break;
          }
          t -= coupures[i];
        }
      }
      // Régime établi : léger bourdonnement et une coupure brève de temps en temps
      if (t >= 0 && niveau === 1) {
        niveau = 0.96 + 0.04 * Math.sin(oscillation * 50);
        if (Math.random() < dt * 0.15) niveau = 0.3;
      }
      texteMat.color.lerpColors(eteint, allume, niveau);
    },
  };
}

// Texture d'une porte de garage : lames horizontales, texte sombre et poignée
function texturePorteGarage(lignes) {
  const canvas = document.createElement('canvas');
  canvas.width = 1408;
  canvas.height = 960;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#9aa3ad';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  for (let y = 0; y < canvas.height; y += 48) {
    ctx.fillStyle = '#858e99';
    ctx.fillRect(0, y + 40, canvas.width, 6);
    ctx.fillStyle = '#b4bcc5';
    ctx.fillRect(0, y + 46, canvas.width, 2);
  }
  ctx.font = 'bold 96px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#1d1d24';
  lignes.forEach((ligne, i) => {
    ctx.fillText(ligne, 704, 480 + (i - (lignes.length - 1) / 2) * 130);
  });
  ctx.fillStyle = '#4a515b';
  ctx.fillRect(604, 860, 200, 18); // poignée
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

// Porte de garage à l'entrée A (paroi d'entrée). Elle affiche le message de sortie de l'ère
// précédente, puis remonte vers le plafond après `delai` secondes et révèle le message de
// bienvenue néon, posé sur la paroi derrière elle.
function construireGarage(salle) {
  const { x: cx, z: cz } = salle.centre;
  const { rayonInterieur: ri, rayonExterieur: re, hauteur: H } = salle;
  const garage = salle.garage;
  const a = angleSpirale(salle, 0);
  const rMilieu = (ri + re) / 2;
  const x0 = cx + rMilieu * Math.sin(a);
  const z0 = cz - rMilieu * Math.cos(a);
  const orientation = Math.PI / 2 - a; // face vers le visiteur (même orientation que la paroi d'entrée)
  const y0 = solEn(salle, 0);

  // Message de bienvenue : enseigne néon suspendue au plafond, au début de la salle, en travers
  // du passage et face au visiteur qui entre. Elle s'allume en grésillant quand la porte se lève.
  const bienvenue = construireNeonSuspendu(salle, 0.75, garage.lignesBienvenue);

  // Porte de garage dans le passage (au niveau de l'entrée A). Face vers la pièce précédente,
  // où le visiteur commence : c'est là que le message de sortie se lit.
  const hauteurPorte = H - 0.05;
  const porte = new THREE.Mesh(
    new THREE.PlaneGeometry(re - ri, hauteurPorte),
    new THREE.MeshStandardMaterial({
      map: texturePorteGarage(garage.lignesPorte),
      roughness: 0.6,
      metalness: 0.3,
      side: THREE.DoubleSide,
    }),
  );
  porte.position.set(x0, y0 + hauteurPorte / 2, z0);
  porte.rotation.y = orientation + Math.PI;
  ajouter(porte);

  // Ouverture : la porte se lève dès qu'on s'approche (elle reste ouverte ensuite), puis disparaît
  // dans le plafond. La pièce précédente devient alors praticable et éclairée.
  const pieceAvant = salles.find((s) => s.id === garage.pieceAvant);
  let ouvert = Boolean(pieceAvant?.garageOuvert);
  let ouverture = ouvert ? 1 : 0;
  ajouterAnimation((dt) => {
    if (!ouvert && Math.hypot(camera.position.x - x0, camera.position.z - z0) < DISTANCE_OUVERTURE_PORTE) {
      ouvert = true;

    }
    if (ouvert) ouverture = Math.min(1, ouverture + dt / 1.5);
    // La collision ne disparaît que lorsque l'ouverture laisse passer le visiteur.
    if (pieceAvant && ouverture >= 0.55) pieceAvant.garageOuvert = true;
    bienvenue.mettreAJour(dt, ouvert);
    porte.position.y = y0 + hauteurPorte / 2 + ouverture * H;
    porte.visible = ouverture < 0.999;
  });
}

// Salle en anneau : sol, plafond et parois suivent la spirale. Le visiteur parcourt le tour
// depuis A (plus bas) jusqu'à B (plus haut). Le noyau central est plein.
function construireAnneau(salle) {
  const { x: cx, z: cz } = salle.centre;
  const { rayonInterieur: ri, rayonExterieur: re, hauteur: H } = salle;
  const arc = arcSpirale(salle);
  // La paroi extérieure s'arrête à la sortie B : elle est percée sur la largeur du couloir
  const arcMur = arc - (salle.ouvertureSortie ?? 0) / re;
  // Point de la spirale à l'abscisse s, au rayon r, à dy mètres au-dessus du sol
  const point = (s, r, dy) => {
    const a = angleSpirale(salle, s);
    return [cx + r * Math.sin(a), solEn(salle, s) + dy, cz - r * Math.cos(a)];
  };

  // Murs de début (A) et de fin (B) : ils ferment les deux extrémités de la spirale
  const murMatCoupe = new THREE.MeshStandardMaterial({ color: salle.couleurMur, roughness: 0.9, side: THREE.DoubleSide });
  // Avec une porte de garage, l'entrée A est ouverte : la porte ferme le passage
  for (const s of salle.garage ? [arc] : [0, arc]) {
    const cap = new THREE.Mesh(new THREE.PlaneGeometry(re - ri, H), murMatCoupe);
    // Le plan contient la direction radiale et la verticale, et il est perpendiculaire à la tangente
    const a = angleSpirale(salle, s);
    cap.rotation.y = Math.PI / 2 - a;
    cap.position.set(cx + ((ri + re) / 2) * Math.sin(a), solEn(salle, s) + H / 2, cz - ((ri + re) / 2) * Math.cos(a));
    ajouter(cap);
  }

  if (salle.garage) construireGarage(salle);

  const solMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: grilleTexture(salle.couleurSol, salle.neon),
    roughness: 0.4,
    metalness: 0.1,
    side: THREE.DoubleSide,
  });
  const plafondMat = new THREE.MeshStandardMaterial({
    color: salle.couleurPlafond ?? salle.couleurMur,
    roughness: 0.9,
    side: THREE.DoubleSide,
  });
  const murMat = new THREE.MeshStandardMaterial({ color: salle.couleurMur, roughness: 0.9, side: THREE.DoubleSide });
  const noyauMat = new THREE.MeshStandardMaterial({
    color: salle.couleurNoyau ?? salle.couleurMur,
    roughness: 0.6,
    side: THREE.DoubleSide,
  });

  ajouter(
    construireBande(salle, (s) => [point(s, ri, 0), point(s, re, 0)], solMat),      // sol
    construireBande(salle, (s) => [point(s, ri, H), point(s, re, H)], plafondMat),  // plafond
    construireBande(salle, (s) => [point(s, re, 0), point(s, re, H)], murMat, arcMur), // paroi extérieure
    construireBande(salle, (s) => [point(s, ri, 0), point(s, ri, H)], noyauMat),    // noyau central
  );

  // Néons : une bande au ras du sol le long de la paroi, un anneau au plafond
  const neon = new THREE.MeshBasicMaterial({ color: salle.neon });
  ajouter(
    construireTuyau(salle, (s) => point(s, re - 0.05, 0.15), neon, 0.03, arcMur),
    construireTuyau(salle, (s) => point(s, (ri + re) / 2, H - 0.05), neon, 0.05),
  );

  if (salle.enseigne) {
    // Enseigne sur la paroi extérieure, droit devant le point d'apparition (dans l'axe du regard de départ)
    const sEnseigne = (salle.spirale?.platEntree ?? 0) / 2 + 0.9;
    ajouter(construireEnseigne(salle, angleSpirale(salle, sEnseigne), solEn(salle, sEnseigne) + 2));
  }

  ajouterAmbiance(THREE,salle,ajouter,ajouterAnimation,{arcSpirale,angleSpirale,solEn});
  // Éclairage réparti le long de la spirale, portée limitée pour ne pas éclairer les étages voisins
  const lumiere = salle.lumiere ?? {};
  for (let i = 0; i < 6; i++) {
    const [x, y, z] = point(((i + 0.5) / 6) * arc, (ri + re) / 2, H - 0.4);
    const lampe = new THREE.PointLight(lumiere.couleur ?? 0xfff1dd, lumiere.intensite ?? 8, 9);
    lampe.position.set(x, y, z);
    ajouter(lampe);
  }
}

// Texture de porte : fond sombre et grille de la couleur du cadre (elle sert aussi de carte d'émission)
function texturePorte(couleur) {
  const taille = 256;
  const canvas = document.createElement('canvas');
  canvas.width = taille;
  canvas.height = taille;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#0d0617';
  ctx.fillRect(0, 0, taille, taille);
  ctx.strokeStyle = couleur;
  ctx.globalAlpha = 0.9;
  ctx.lineWidth = 3;
  for (let i = 0; i <= taille; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, taille);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(taille, i);
    ctx.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

// Texture de néon : impulsions lumineuses sur fond noir, répétées le long du tube
function neonDefile(couleur) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 8;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, 256, 8);
  for (let x = 0; x < 256; x += 64) {
    const gradient = ctx.createLinearGradient(x, 0, x + 64, 0);
    gradient.addColorStop(0, 'rgba(0,0,0,0)');
    gradient.addColorStop(0.5, couleur);
    gradient.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(x, 0, 64, 8);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

// Couloir droit (rectangle [x0, x1] × [zLoin, zProche]), à la hauteur de la sortie B.
// Il n'a pas de mur côté salle ronde : il entre dans la salle ronde, qui est percée face au couloir.
function construireCouloir(c) {
  const y0 = c.base ?? 0;
  const H = c.hauteur;
  const L = c.x1 - c.x0;
  const P = c.zProche - c.zLoin;
  const xc = (c.x0 + c.x1) / 2;
  const zc = (c.zProche + c.zLoin) / 2;
  // Sol et plafond prolongés dans les salles voisines (anneau au nord, salle ronde au bout) :
  // ils comblent les coins entre le couloir et l'ouverture de la salle ronde
  const zFinal = c.zLoin - RECOUVREMENT_COULOIR;
  const zDebutDalle = c.zProche + RECOUVREMENT_COULOIR;
  const Pdalle = zDebutDalle - zFinal;
  const zdalle = (zDebutDalle + zFinal) / 2;

  const murMat = new THREE.MeshStandardMaterial({ color: c.couleurMur, roughness: 0.9 });
  const sol = new THREE.Mesh(
    new THREE.PlaneGeometry(L, Pdalle),
    surfacePlate({ color: c.couleurSol, roughness: 0.5 }),
  );
  sol.rotation.x = -Math.PI / 2;
  sol.position.set(xc, y0, zdalle);
  const plafond = new THREE.Mesh(
    new THREE.PlaneGeometry(L, Pdalle),
    surfacePlate({ color: c.couleurPlafond ?? c.couleurMur, roughness: 0.9 }),
  );
  plafond.rotation.x = Math.PI / 2;
  plafond.position.set(xc, y0 + H, zdalle);

  const murOuest = new THREE.Mesh(new THREE.BoxGeometry(EPAISSEUR_MUR, H, P), murMat);
  murOuest.position.set(c.x0, y0 + H / 2, zc);
  const murEst = new THREE.Mesh(new THREE.BoxGeometry(EPAISSEUR_MUR, H, P), murMat);
  murEst.position.set(c.x1, y0 + H / 2, zc);

  ajouter(sol, plafond, murOuest, murEst);

  // Portes aux deux bouts (côté anneau et côté salle ronde) : panneau à grille lumineuse qui se
  // rétracte vers le sol quand le visiteur approche, encadré de néons. Elles cachent les salles voisines.
  // Largeur entre les faces intérieures des murs : sinon ses bords traversent les murs (z-fighting)
  const largeurPanneau = L - EPAISSEUR_MUR;
  const couleurCadre = c.neon;
  c.ouvertures = new Map();
  for (const z of [c.zProche, c.zLoin]) {
    const texture = texturePorte(couleurCadre);
    texture.repeat.set(largeurPanneau / 2, H / 2); // une cellule de grille = 50 cm
    const porte = new THREE.Mesh(
      new THREE.PlaneGeometry(largeurPanneau, H),
      // Mate (pas de reflet sur la lampe du couloir), avec la grille qui s'éclaire
      new THREE.MeshStandardMaterial({
        color: '#2a1545',
        map: texture,
        emissive: '#ffffff',
        emissiveMap: texture,
        emissiveIntensity: 0.6,
        metalness: 0.3,
        roughness: 0.8,
        side: THREE.DoubleSide,
      }),
    );
    porte.position.set(xc, y0 + H / 2, z);
    // Liseré lumineux au bord haut du panneau : il suit le panneau quand il se rétracte
    const liseré = new THREE.Mesh(
      new THREE.BoxGeometry(largeurPanneau, 0.05, 0.03),
      new THREE.MeshBasicMaterial({ color: '#ff5fd2' }),
    );
    liseré.position.set(0, H / 2, 0.02);
    porte.add(liseré);
    ajouter(porte);

    // Cadre néon fixe (montants et linteau) : il reste visible même porte ouverte
    const cadreMat = new THREE.MeshBasicMaterial({ color: couleurCadre });
    const montantX = largeurPanneau / 2 + 0.02;
    for (const dx of [-montantX, montantX]) {
      const montant = new THREE.Mesh(new THREE.BoxGeometry(0.05, H, 0.05), cadreMat);
      montant.position.set(xc + dx, y0 + H / 2, z);
      ajouter(montant);
    }
    const linteau = new THREE.Mesh(new THREE.BoxGeometry(largeurPanneau + 0.1, 0.05, 0.05), cadreMat);
    linteau.position.set(xc, y0 + H - 0.03, z);
    ajouter(linteau);

    let ouverture = 0; // 0 = fermée, 1 = ouverte
    c.ouvertures.set(z, 0);
    ajouterAnimation((dt) => {
      const distance = Math.hypot(camera.position.x - xc, camera.position.z - z);
      const verrouille = (c.verrouSas && !sasDebloque && z === c.zProche) ||
        (c.verrouCasseBriques && !casseBriquesReussi) ||
        (c.fermerPendantSas && transitionSas && z === c.zLoin);
      const cible = !verrouille && distance < DISTANCE_OUVERTURE_PORTE ? 1 : 0;
      ouverture += (cible - ouverture) * Math.min(1, dt * 6);
      c.ouvertures.set(z, ouverture);
      // La porte se rétracte vers le sol (sans traverser le plafond)
      const hauteur = Math.max(0.001, 1 - ouverture);
      porte.scale.y = hauteur;
      porte.position.y = y0 + (H * hauteur) / 2;
      porte.visible = ouverture < 0.99;
      texture.offset.y -= dt * 0.15; // la grille défile doucement
    });
  }

  // Bords néon (sol et plafond, le long des murs) : des impulsions de lumière qui défilent
  // vers le visiteur. Les tubes sont à l'intérieur du couloir (les murs ont 0,2 m d'épaisseur).
  const bords = [
    [c.x0 + 0.13, y0 + 0.05, '#3ab4ff'],
    [c.x1 - 0.13, y0 + 0.05, '#ff5fd2'],
    [c.x0 + 0.13, y0 + H - 0.05, '#a46bff'],
    [c.x1 - 0.13, y0 + H - 0.05, '#3ab4ff'],
    // Bandes néon au centre du sol et du plafond
    [xc, y0 + 0.03, '#b59bff'],
    [xc, y0 + H - 0.03, '#7fe7ff'],
  ];
  for (const [x, y, couleur] of bords) {
    const tex = neonDefile(couleur);
    tex.repeat.set(P / 2, 1);
    const tube = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, P), new THREE.MeshBasicMaterial({ map: tex }));
    tube.position.set(x, y, zc);
    ajouter(tube);
    ajouterAnimation((dt) => {
      tex.offset.x -= dt * 0.6;
    });
  }

  // Étoiles sur les murs, le sol et le plafond : des points qui filent vers le visiteur (effet hyperespace)
  const N = 400;
  const positions = new Float32Array(N * 3);
  const couleurs = new Float32Array(N * 3);
  const palette = ['#ffffff', '#7fe7ff', '#ff7ae0', '#b59bff'].map((h) => new THREE.Color(h));
  for (let i = 0; i < N; i++) {
    const surface = i % 4; // 0 : mur gauche, 1 : mur droit, 2 : sol, 3 : plafond
    const xAleatoire = c.x0 + 0.15 + Math.random() * (L - 0.3);
    positions[i * 3] = surface === 0 ? c.x0 + 0.13 : surface === 1 ? c.x1 - 0.13 : xAleatoire;
    positions[i * 3 + 1] =
      surface === 2 ? y0 + 0.05 : surface === 3 ? y0 + H - 0.05 : y0 + 0.3 + Math.random() * (H - 0.6);
    positions[i * 3 + 2] = c.zLoin + Math.random() * P;
    const col = palette[Math.floor(Math.random() * palette.length)];
    couleurs.set([col.r, col.g, col.b], i * 3);
  }
  const geoEtoiles = new THREE.BufferGeometry();
  geoEtoiles.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
  geoEtoiles.setAttribute('color', new THREE.BufferAttribute(couleurs, 3));
  // Limites fixes : les étoiles restent toujours dans le volume du couloir.
  geoEtoiles.boundingSphere = new THREE.Sphere(new THREE.Vector3(xc, y0 + H / 2, zc), Math.hypot(L, H, P) / 2);
  ajouter(
    new THREE.Points(
      geoEtoiles,
      new THREE.PointsMaterial({ size: 0.06, vertexColors: true, transparent: true, depthWrite: false }),
    ),
  );
  ajouterAnimation((dt) => {
    for (let i = 0; i < N; i++) {
      let z = positions[i * 3 + 2] + dt * VITESSE_ETOILES;
      if (z > c.zProche) z -= P; // l'étoile sort par le bas et revient au fond
      positions[i * 3 + 2] = z;
    }
    geoEtoiles.attributes.position.needsUpdate = true;
  });

  const lumiere = c.lumiere ?? {};
  for (const z of [c.zLoin + 2, zc, c.zProche - 2]) {
    const lampe = new THREE.PointLight(lumiere.couleur ?? 0xfff1dd, lumiere.intensite ?? 6, 8);
    lampe.position.set(xc, y0 + H - 0.4, z);
    ajouter(lampe);
  }
}

function construireSalle(salle) {
  if (salle.forme === 'anneau') {
    construireAnneau(salle);
    return;
  }
  if (salle.forme === 'couloir') {
    construireCouloir(salle);
    return;
  }

  if (salle.exterieur) {
    const lumiere = salle.lumiere ?? {};
    for (const [dx, dz] of [[0, 0], [-12, -8], [12, -8], [-12, 8], [12, 8], [0, -15]]) {
      const lampe = new THREE.PointLight(lumiere.couleur ?? '#ffffff', lumiere.intensite ?? 60, 34);
      lampe.position.set(salle.centre.x + dx, (salle.base ?? 0) + 7, salle.centre.z + dz);
      ajouter(lampe);
    }
    construireDecor(THREE, salle, ajouter, ajouterAnimation, enregistrerDecor);
    return;
  }

  const y0 = salle.base ?? 0;
  const H = salle.hauteur;
  const { x: cx, z: cz } = salle.centre;
  const ronde = salle.forme === 'ronde';

  const matTheme=(surface,couleur)=>{
    const map=salle.ambiance?textureAmbiance(THREE,salle,surface):null;
    return map?{map,color:'#ffffff'}:{color:couleur};
  };
  const murMat = new THREE.MeshStandardMaterial({
    ...matTheme('mur',salle.couleurMur), roughness: 0.88,
    side: ronde ? THREE.BackSide : THREE.FrontSide,
  });
  const plafondMat = surfacePlate({...matTheme('plafond',salle.couleurPlafond??salle.couleurMur),roughness:.9});
  const solMat = surfacePlate({...matTheme('sol',salle.couleurSol),roughness:salle.ambiance==='digital'?.42:.76});

  ajouter(
    construireDalle(salle, salle.trousSol, -1, y0, solMat),
    construireDalle(salle, salle.trousPlafond, 1, y0 + H, plafondMat),
  );

  if (ronde) {
    // Three.js mesure l'angle depuis le sud. Deux sections évitent de boucher
    // la nouvelle sortie nord tout en conservant l'entrée historique.
    const sud=(salle.ouverture??0)/salle.rayon/2;
    const nord=(salle.ouvertureNord??0)/salle.rayon/2;
    const arcs=nord ? [[sud,Math.PI-nord-sud],[Math.PI+nord,Math.PI-nord-sud]] : [[sud,Math.PI*2-2*sud]];
    for (const [debut,arc] of arcs) {
      const mur = new THREE.Mesh(new THREE.CylinderGeometry(salle.rayon,salle.rayon,H,Math.max(16,Math.ceil(64*arc/(Math.PI*2))),1,true,debut,arc),murMat);
      mur.position.set(cx,y0+H/2,cz); ajouter(mur);
    }
  } else {
    const L=salle.largeur, P=salle.profondeur;
    const mur=(w,h,d,x,z)=>{
      if(w<=0||d<=0)return;
      const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),murMat);
      mesh.position.set(x,y0+H/2,z);ajouter(mesh);
    };
    mur(EPAISSEUR_MUR,H,P,cx-L/2,cz);
    mur(EPAISSEUR_MUR,H,P,cx+L/2,cz);
    for(const [z,ouverture] of [[cz-P/2,salle.ouvertureNord??0],[cz+P/2,salle.ouvertSud?L:(salle.ouvertureSud??0)]]){
      const pan=(L-ouverture)/2;
      if(pan>0){mur(pan,H,EPAISSEUR_MUR,cx-(L+ouverture)/4,z);mur(pan,H,EPAISSEUR_MUR,cx+(L+ouverture)/4,z);}
    }
    for(const obstacle of salle.obstacles??[]){
      if(!obstacle.socle&&!obstacle.rayon)mur(obstacle.largeur,H,obstacle.profondeur,cx+obstacle.x,cz+obstacle.z);
    }
  }

  if(salle.ambiance==='digital'){
    for(const a of [0,Math.PI/2,Math.PI,Math.PI*1.5]){
      const x=2.2*Math.sin(a),z=-2.2*Math.cos(a);
      const lampe=new THREE.PointLight(salle.lumiere.couleur,salle.lumiere.intensite*.76,9);
      lampe.position.set(cx+x,y0+H-.7,cz+z);ajouter(lampe);
    }
  } else if(salle.decor && salle.decor!=='ascenseur'){
    const p=salle.profondeur/3, x=salle.largeur/4;
    for(const [dx,dz] of [[-x,-p],[x,-p],[-x,p],[x,p],[0,0]]){
      const lampe=new THREE.PointLight(salle.lumiere?.couleur??'#ffffff',(salle.lumiere?.intensite??18)*.78,11);
      lampe.position.set(cx+dx,y0+H-.8,cz+dz); ajouter(lampe);
    }
  } else {
    const lampe=new THREE.PointLight(salle.lumiere?.couleur??0xfff1dd,salle.lumiere?.intensite??12,Math.max(salle.rayon??0,salle.largeur??0,salle.profondeur??0)*2);
    lampe.position.set(cx,y0+H-.3,cz);ajouter(lampe);
  }
  ajouterAmbiance(THREE,salle,ajouter,ajouterAnimation,{arcSpirale,angleSpirale,solEn});
  construireDecor(THREE,salle,ajouter,ajouterAnimation,enregistrerDecor);
}

// Un objet du décor devient cliquable comme l'œuvre qu'il représente.
function enregistrerDecor(mesh,id){
  const oeuvre=oeuvresParId.get(id);
  if(oeuvre){mesh.userData.oeuvre=oeuvre;zoneEnConstruction.interactibles.push(mesh);}
}

// Rotation Y de la normale intérieure de chaque mur (la face de l'œuvre regarde vers la pièce)
const ROTATION_MUR = { nord: 0, sud: Math.PI, ouest: Math.PI / 2, est: -Math.PI / 2 };

// Position monde d'une œuvre sur son mur (salle rectangulaire), sur la paroi (salle ronde)
// ou sur la spirale (salle anneau). `sol` donne la hauteur du sol à cet endroit.
function positionSurMur(salle, oeuvre) {
  const L = salle.largeur;
  const P = salle.profondeur;
  const { x: cx, z: cz } = salle.centre;
  const r = DISTANCE_MUR_OEUVRE + (salle.forme === 'rectangle' ? EPAISSEUR_MUR / 2 : 0);

  if (salle.forme === 'anneau') {
    const s = oeuvre.angle ?? 0; // abscisse sur la spirale
    const a = angleSpirale(salle, s); // angle de plan
    // Paroi extérieure : face vers le centre. Noyau central : face vers l'extérieur de l'anneau.
    if (oeuvre.cote === 'interieur') {
      const rr = salle.rayonInterieur + r;
      return { x: cx + rr * Math.sin(a), z: cz - rr * Math.cos(a), rot: Math.PI - a, sol: solEn(salle, s) };
    }
    const rr = salle.rayonExterieur - r;
    return { x: cx + rr * Math.sin(a), z: cz - rr * Math.cos(a), rot: -a, sol: solEn(salle, s) };
  }

  if (salle.forme === 'ronde') {
    // angle 0 = côté nord, angles croissants vers l'est
    const a = oeuvre.angle ?? 0;
    const rayon = salle.rayon - r - 0.08;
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

const VITESSE_ETOILES = 10; // vitesse des étoiles dans le couloir (m/s)

// Cadre : plastique translucide (style iMac), plastique coloré, ou bois sombre par défaut
function materielCadre(cadre) {
  if (cadre?.style === 'translucide') {
    // Transparence simple (pas de transmission) : la transmission oblige à refaire une passe de rendu
    // complète à chaque image, ce qui coûte cher
    return new THREE.MeshPhysicalMaterial({
      color: cadre.couleur,
      roughness: 0.15,
      clearcoat: 1,
      clearcoatRoughness: 0.1,
      transparent: true,
      opacity: 0.85,
    });
  }
  if (cadre?.style === 'plastique') {
    return new THREE.MeshStandardMaterial({ color: cadre.couleur, roughness: 0.25, metalness: 0.2 });
  }
  return new THREE.MeshStandardMaterial({ color: '#2b2118', roughness: 0.5 });
}

function chargerTexturePhoto(oeuvre){
  const entry=toiles.get(oeuvre.id);
  if(!entry)return;
  const {toile}=entry, version=(versionsPhotos.get(oeuvre.id)??0)+1;
  versionsPhotos.set(oeuvre.id,version);
  textureLoader.load(oeuvre.image,texture=>{
    if(versionsPhotos.get(oeuvre.id)!==version){texture.dispose();return;}
    texture.colorSpace=THREE.SRGBColorSpace;
    const image=texture.image;
    if(image?.width&&image?.height){
      const ratioCanvas=oeuvre.largeur/oeuvre.hauteur,ratioImage=image.width/image.height;
      if(ratioImage>ratioCanvas){texture.repeat.x=ratioCanvas/ratioImage;texture.offset.x=(1-texture.repeat.x)/2;}
      else {texture.repeat.y=ratioImage/ratioCanvas;texture.offset.y=(1-texture.repeat.y)/2;}
    }
    const avant=toile.material.map;
    toile.material.map=texture;toile.material.emissiveMap=texture;
    avant?.dispose();toile.material.needsUpdate=true;renduNecessaire=true;
  },undefined,()=>console.warn('Image introuvable ou illisible (voir js/images.js) : '+oeuvre.image));
}
function construireOeuvre(oeuvre, salle) {
  const p = positionSurMur(salle, oeuvre);
  const base = p.sol ?? salle.base ?? 0;

  const groupe = new THREE.Group();
  groupe.position.set(p.x, base + oeuvre.y, p.z);
  groupe.rotation.y = p.rot;

  const cadre = new THREE.Mesh(
    new THREE.BoxGeometry(oeuvre.largeur + 0.08, oeuvre.hauteur + 0.08, 0.04),
    materielCadre(oeuvre.cadre),
  );

  const toile = new THREE.Mesh(
    new THREE.PlaneGeometry(oeuvre.largeur, oeuvre.hauteur),
    new THREE.MeshStandardMaterial({ map: oeuvre.archive ? textureArchive(THREE,oeuvre) : oeuvre.modele ? textureCartel(THREE,oeuvre) : textureProvisoire(oeuvre), roughness: 0.6, emissive: '#ffffff', emissiveIntensity: oeuvre.archive ? 0.5 : oeuvre.photo ? 0.45 : 0.28 }),
  );
  toile.material.emissiveMap = toile.material.map;
  if(oeuvre.archive||oeuvre.modele) affiches.set(oeuvre.id,toile.material.map.image);
  toile.position.z = 0.03;
  toile.userData.oeuvre = oeuvre;

  // Image définie dans js/images.js : elle remplace le visuel provisoire.
  if (oeuvre.image) {
    toiles.set(oeuvre.id,{toile,oeuvre});
    chargerTexturePhoto(oeuvre);
  }

  groupe.add(cadre, toile);
  ajouter(groupe);
  zoneEnConstruction.interactibles.push(toile);

  // Spot dirigé sur l'œuvre
  const spot = new THREE.SpotLight(0xfff4e0, 25, 12, Math.PI / 7, 0.4, 1.5);
  spot.position.set(
    p.x + Math.sin(p.rot) * 1.8,
    base + salle.hauteur - 0.3,
    p.z + Math.cos(p.rot) * 1.8,
  );
  spot.target.position.set(p.x, base + oeuvre.y, p.z);
  ajouter(spot, spot.target);
}


// Objets historiques, avec un cartel et une maquette sélectionnable.
function construireObjet(objet,salle){
  const s=objet.angle??0;
  const a=salle.forme==='anneau'?angleSpirale(salle,s):s;
  const r=objet.rayon??3;
  const base=salle.forme==='anneau'?solEn(salle,s):(salle.base??0);
  const x=salle.centre.x+r*Math.sin(a),z=salle.centre.z-r*Math.cos(a);
  const oeuvre=oeuvresParId.get(objet.reference)??objet;
  const groupe=new THREE.Group();groupe.position.set(x,base,z);
  const socle=new THREE.Mesh(new THREE.CylinderGeometry(.42,.46,.88,24),new THREE.MeshStandardMaterial({color:salle.ambiance==='retro'?'#6c6398':'#d6dfd9',metalness:.35,roughness:.35}));
  socle.position.y=.44;groupe.add(socle);
  const liser=new THREE.Mesh(new THREE.CylinderGeometry(.425,.425,.045,24),new THREE.MeshBasicMaterial({color:salle.neon??'#a1d1cb'}));
  liser.position.y=.865;groupe.add(liser);
  const modele=modeleHistorique(THREE,objet.modele);modele.position.y=1.48;
  modele.scale.setScalar(.85);
  modele.rotation.y=-a;
  modele.traverse(mesh=>{if(mesh.isMesh){mesh.userData.oeuvre=oeuvre;zoneEnConstruction.interactibles.push(mesh);}});
  groupe.add(modele);ajouter(groupe);
  ajouterAnimation(dt=>{modele.rotation.y+=dt*.16;});
  const spot=new THREE.SpotLight('#fff0dd',18,7,Math.PI/7,.4,1.5);
  spot.position.set(x,base+salle.hauteur-.45,z);spot.target.position.set(x,base+1.4,z);
  ajouter(spot,spot.target);
}

// ---------- Chargement par zones ----------
// La zone courante et ses voisines immédiates restent chargées. Le reste est retiré
// de la scène, mais conservé en cache pour éviter les reconstructions.
// group, animations, lumieres et interactibles sont remplis à la première construction ;
// ensuite la zone est seulement retirée de la scène ou remise (chargee = true/false)
const zones = new Map(
  salles.map((s) => [s.id, { salle: s, group: null, animations: [], lumieres: [], interactibles: [], chargee: false }]),
);

// Tout le contenu d'une salle ou d'un couloir : géométrie, œuvres, objets
function construireZone(salle) {
  construireSalle(salle);
  const contenu = contenuParSalle.get(salle.id);
  for (const oeuvre of contenu.oeuvres) construireOeuvre(oeuvre, salle);
  for (const objet of contenu.objets) construireObjet(objet, salle);
}

function chargerZone(zone) {
  if (!zone.group) {
    zone.group = new THREE.Group();
    zoneEnConstruction = zone;
    try { construireZone(zone.salle); }
    finally { zoneEnConstruction = null; }
  }
  scene.add(zone.group);
  zone.chargee = true;
}

function dechargerZone(zone) {
  // On retire la zone de la scène, sans la détruire
  // (la reconstruire à chaque passage causait un lag)
  scene.remove(zone.group);
  zone.chargee = false;
}

// Zones à charger (voulues) et zones dont les lumières sont allumées (actives), depuis la position
// du visiteur. Les lumières d'une zone ne passent pas à travers une porte fermée : une zone
// voisine n'est éclairée que si sa porte est assez ouverte pour la voir.
function zonesVoulues() {
  const salle = positionJoueur?.salle;
  if (!salle) return null;
  const voulues = new Set([salle.id]);
  const actives = new Set([salle.id]);
  for (const id of navigation.voisins.get(salle.id) ?? []) {
    const voisine = sallesParId.get(id);
    if (!voisine) continue;
    if (salle.forme === 'couloir') {
      // Garder les deux extrémités chargées : demi-tour sans reconstruction.
      voulues.add(id);
      const seuil = id === salle.entree ? salle.zProche : salle.zLoin;
      if (Math.abs(camera.position.z - seuil) < DISTANCE_OUVERTURE_PORTE + 0.5) actives.add(id);
    } else {
      voulues.add(id);
      if (voisine.forme === 'couloir') {
        actives.add(id);
        const seuil = voisine.entree === salle.id ? voisine.zProche : voisine.zLoin;
        const distance = Math.hypot(camera.position.x - (voisine.x0 + voisine.x1) / 2, camera.position.z - seuil);
        const autre = voisine.entree === salle.id ? voisine.sortie : voisine.entree;
        if (distance < DISTANCE_PRECHARGEMENT && zones.has(autre)) voulues.add(autre);
      } else if (salle.garageOuvert || voisine.garageOuvert) actives.add(id);
    }
  }
  if (trajet) voulues.add(trajet.etat.niveaux[trajet.cible].id);
  return { voulues, actives };
}

// Recycle les six sources ponctuelles et les deux spots les plus proches.
// Les sources non sélectionnées ne sont pas envoyées au GPU.
function mettreAJourLumieres(actives) {
  const points = [], spots = [];
  for (const id of actives) {
    const zone = zones.get(id);
    if (!zone?.chargee) continue;
    for (const source of zone.lumieres) {
      (source.isSpotLight ? spots : points).push(source);
    }
  }
  const score = l => l.position.distanceToSquared(camera.position);
  for (const [pool, sources] of [[pointsPool, points], [spotsPool, spots]]) {
    sources.sort((a, b) => score(a) - score(b));
    pool.forEach((lampe, i) => {
      const source = sources[i];
      if (!source) { lampe.intensity = 0; return; }
      lampe.position.copy(source.position);
      lampe.color.copy(source.color);
      lampe.distance = source.distance;
      lampe.decay = source.decay;
      lampe.intensity = source.intensity;
      if (lampe.isSpotLight) {
        lampe.angle = source.angle;
        lampe.penumbra = source.penumbra;
        lampe.target.position.copy(source.target.position);
      }
    });
  }
}

function mettreAJourZones() {
  const etat = zonesVoulues();
  if (!etat) return;
  const { voulues, actives } = etat;
  for (const zone of zones.values()) {
    if (zone.chargee && !voulues.has(zone.salle.id)) dechargerZone(zone);
  }
  for (const id of voulues) {
    const zone = zones.get(id);
    if (zone && !zone.chargee) chargerZone(zone);
  }
  mettreAJourLumieres(actives);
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
  ajouter(cage);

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
  ajouter(cabine);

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
  return etatsAscenseurs.find((e) => (e.niveaux[e.etage].etage ?? 0) === etageJoueur && dansCabine(e)) ?? null;
}

function demarrerTrajet(etat) {
  const cible = (etat.etage + 1) % etat.niveaux.length;
  trajet = {
    etat,
    cible,
    depart: etat.cabine.position.y,
    arrivee: etat.niveaux[cible].base ?? 0,
    departX: camera.position.x,
    departZ: camera.position.z,
    debut: performance.now(),
  };
  for (const k in touchesEnfoncees) touchesEnfoncees[k] = false;
}

function mettreAJourTrajet() {
  if (!trajet) return;
  const maintenant = performance.now();
  const t = Math.min((maintenant - trajet.debut) / (DUREE_TRAJET * 1000), 1);
  const progression = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2; // accélération puis freinage
  const y = trajet.depart + (trajet.arrivee - trajet.depart) * progression;
  trajet.etat.cabine.position.y = y;
  camera.position.y = y + HAUTEUR_YEUX;

  // Le visiteur glisse en douceur vers le centre de la cabine au début du trajet
  const c = Math.min((maintenant - trajet.debut) / (DUREE_CENTRAGE * 1000), 1);
  const lissage = c * c * (3 - 2 * c); // smoothstep
  const cible = trajet.etat.def.centre;
  camera.position.x = trajet.departX + (cible.x - trajet.departX) * lissage;
  camera.position.z = trajet.departZ + (cible.z - trajet.departZ) * lissage;

  if (t >= 1) {
    trajet.etat.etage = trajet.cible;
    const salle = trajet.etat.niveaux[trajet.cible];
    etageJoueur = salle.etage ?? 0;
    positionJoueur = { salle, s: 0 };
    trajet = null;
  }
}

// ---------- Déplacements ----------
function suivreSol() {
  if (trajet || !positionJoueur) return;
  sJoueur = positionJoueur.s;
  camera.position.y = solEn(positionJoueur.salle, sJoueur) + HAUTEUR_YEUX;
}

function mettreAJourDeplacement(dt) {
  const avant =
    (touchesEnfoncees.KeyW || touchesEnfoncees.ArrowUp ? 1 : 0) -
    (touchesEnfoncees.KeyS || touchesEnfoncees.ArrowDown ? 1 : 0);
  const droite =
    (touchesEnfoncees.KeyD || touchesEnfoncees.ArrowRight ? 1 : 0) -
    (touchesEnfoncees.KeyA || touchesEnfoncees.ArrowLeft ? 1 : 0);
  if (!avant && !droite) return false;
  const pas = VITESSE * dt / Math.hypot(avant, droite);
  const { x, z } = camera.position;
  // PointerLockControls se sert de la matrice caméra (y compris les rotations souris).
  camera.updateMatrix();
  controls.moveForward(avant * pas);
  controls.moveRight(droite * pas);
  const nx = camera.position.x, nz = camera.position.z;
  // Essayer la diagonale, puis chaque axe séparément pour glisser le long du mur.
  for (const [px, pz] of [[nx, nz], [nx, z], [x, nz]]) {
    const suivant = navigation.avancer(positionJoueur, x, z, px, pz);
    if (suivant) {
      camera.position.x = px;
      camera.position.z = pz;
      positionJoueur = suivant;
      return px !== x || pz !== z;
    }
  }
  camera.position.x = x;
  camera.position.z = z;
  return false;
}

function infoLieu() { return positionJoueur?.salle.nom ?? 'aucune'; }

// Le visiteur est-il devant la borne du casse-briques ?
function devantBorne() {
  const salle = positionJoueur?.salle;
  if (!salle?.borne || lienCoupe) return false;
  const bx = salle.centre.x + salle.borne.x, bz = salle.centre.z + salle.borne.z;
  return Math.hypot(camera.position.x - bx, camera.position.z - bz) < 2.4;
}

// ---------- Interaction avec les œuvres ----------
const impacts = [];
let dernierTexte = null;
function mettreAJourSurvol() {
  camera.updateMatrixWorld();
  raycaster.setFromCamera(centreEcran, camera);
  impacts.length = 0;
  raycaster.intersectObjects(zones.get(positionJoueur?.salle.id)?.interactibles ?? [], false, impacts);
  const impact = impacts[0];
  oeuvreSurvolee = impact ? impact.object : null;

  const etat = ascenseurAccessible();
  let texte = null;
  if (oeuvreSurvolee) {
    texte = `Cliquer pour voir : ${oeuvreSurvolee.userData.oeuvre.titre}`;
  } else if(devantBorne()) {
    texte=casseBriquesReussi?'Porte ouverte : Mars vous attend au nord':'Appuyez sur E : jouer au casse-briques';
  } else if(positionJoueur?.salle.sas && !sasDebloque && !transitionSas) {
    texte='Appuyez sur E pour activer l’ascenseur';
  } else if (etat) {
    const cible = etat.niveaux[(etat.etage + 1) % etat.niveaux.length];
    texte = `Appuyer sur E : aller à ${cible.nom}`;
  }

  if (texte !== dernierTexte) {
    dom.hint.textContent = texte ?? '';
    dernierTexte = texte;
  }
  if (guideOuvert) texte = null;
  if (dom.hint.hidden !== !texte) dom.hint.hidden = !texte;
}

function ouvrirInfo(oeuvre) {
  infoActuelle=oeuvre;
  dom.infoTitre.textContent = oeuvre.titre;
  dom.infoAuteur.textContent = oeuvre.auteur ?? '';
  const annee=Number(oeuvre.annee);
  dom.infoAnnee.textContent = oeuvre.archive&&sasDebloque&&annee>=2029
    ? `${oeuvre.annee} (Terre) · M+${(annee-2026)*2} ans` : (oeuvre.annee??'');
  dom.infoDescription.textContent = oeuvre.description ?? '';
  if(oeuvre.archive) archivesVues.add(oeuvre.id);
  mettreAJourHud(true);
  const affiche = affiches.get(oeuvre.id);
  if (oeuvre.image || affiche?.toDataURL) {
    dom.infoImage.src = oeuvre.image ? oeuvre.image : affiche.toDataURL('image/png');
    dom.infoImage.alt = oeuvre.titre;
    dom.infoImage.hidden = false;
  } else {
    dom.infoImage.hidden = true;
    dom.infoImage.removeAttribute('src');
  }

  dom.final.hidden = !oeuvre.final;
  panneauOuvert = true;
  dom.info.hidden = false;
  controls.unlock();
}

function fermerInfo() {
  infoActuelle=null;
  dom.info.hidden = true;
  panneauOuvert = false;
  dom.start.hidden = false;
  dom.btnStart.textContent = 'Reprendre la visite';
  controls.lock();
}

// ---------- Lunettes connectées (Musk) : l'interface est gérée par js/guide.js ----------
// La souris reste verrouillée pendant la saisie : on regarde autour de soi, on ne marche pas.
function descriptionLieu(salle) {
  return {
    id: salle.id,
    nom: salle.forme === 'couloir' ? 'Couloir' : salle.nom,
    periode: salle.periode ?? '',
    accent: salle.neon ?? '#81ddc9',
  };
}

function ouvrirGuide(mode = 'saisie') {   // 'saisie' (T), 'jeux' (J) ou 'casse-briques' (E devant la borne)
  const salle = positionJoueur?.salle;
  if (!salle) return;
  guideOuvert = true;
  reinitialiserTouches();
  dom.hint.hidden = true;
  document.dispatchEvent(new CustomEvent('musee:guide-ouvrir', { detail: { ...descriptionLieu(salle), mode } }));
}

function fermerGuide() {
  guideOuvert = false;
  reinitialiserTouches();
}
document.addEventListener('musee:guide-ferme', fermerGuide);
document.addEventListener('musee:casse-briques-reussi', () => {
  casseBriquesReussi = true;
  dom.narration.textContent = 'SORTIE DÉVERROUILLÉE — Mars vous attend au nord.';
  dom.narration.hidden = false; dom.narration.classList.remove('glitch');
  narrationTemps = 5;
  mettreAJourHud(true);
  renduNecessaire = true;
});
document.addEventListener('musee:lien-coupe', () => {
  lienCoupe = true;
  dom.narration.textContent = 'Lien Neuralink terminé. Fin de la visite — merci d’être venu.';
  dom.narration.hidden = false; dom.narration.classList.add('glitch');
  narrationTemps = 7;
  dom.recommencer.hidden = false;
  mettreAJourHud(true);
});

// ---------- Événements ----------
function verrouiller() {
  dom.status.textContent = '';
  try { controls.lock(); }
  catch (error) { dom.status.textContent = 'Le verrouillage de la souris a échoué. Réessayez.'; }
}
dom.btnStart.addEventListener('click', verrouiller);
document.addEventListener('pointerlockerror', () => {
  if (!panneauOuvert) {
    dom.start.hidden = false;
    dom.status.textContent = 'Impossible de verrouiller la souris. Cliquez pour réessayer.';
  }
});
function reinitialiserTouches() {
  for (const k in touchesEnfoncees) touchesEnfoncees[k] = false;
}
window.addEventListener('blur', reinitialiserTouches);
document.addEventListener('visibilitychange', reinitialiserTouches);
dom.infoClose.addEventListener('click', fermerInfo);
dom.rejouer.addEventListener('click', () => { window.location.href = window.location.pathname; });
dom.recommencer.addEventListener('click', () => { window.location.href = window.location.pathname; });

controls.addEventListener('lock', () => {
  reinitialiserTouches();
  dom.start.hidden = true;
  dom.status.textContent = '';
  dom.crosshair.hidden = false;
  dom.hud.hidden = false;
  mettreAJourHud(true);
});

controls.addEventListener('unlock', () => {
  if (guideOuvert) {
    guideOuvert = false;
    document.dispatchEvent(new CustomEvent('musee:guide-annule'));
  }
  dom.crosshair.hidden = true;
  dom.hint.hidden = true;
  dom.hud.hidden = true;
  // Les touches peuvent être "coincées" si on relâche pendant le verrouillage
  for (const k in touchesEnfoncees) touchesEnfoncees[k] = false;
  if (!panneauOuvert) {
    dom.btnStart.textContent = 'Reprendre la visite';
    dom.start.hidden = false;
  }
});

// On utilise event.code (position physique) : ZQSD en AZERTY fonctionne grâce à KeyW/KeyA/KeyS/KeyD
document.addEventListener('keydown', (e) => {
  // Lunettes ouvertes, ou touche déjà utilisée par les lunettes (ex. J qui ferme les mini-jeux)
  if (guideOuvert || e.defaultPrevented) return;
  if ((e.code === 'KeyT' || e.code === 'KeyJ') && !e.repeat && controls.isLocked && !panneauOuvert && !transitionSas && !trajet && !lienCoupe) {
    e.preventDefault(); // évite d'écrire « t » dans la ligne de saisie
    ouvrirGuide(e.code === 'KeyJ' ? 'jeux' : 'saisie');
    return;
  }
  if (e.code === 'Escape' && panneauOuvert) { fermerInfo(); return; }
  if (controls.isLocked && !panneauOuvert) {
    touchesEnfoncees[e.code] = true;
    if (e.code.startsWith('Arrow')) e.preventDefault();
  }
  if (e.code === 'KeyE' && !e.repeat && controls.isLocked) {
    if (devantBorne() && !casseBriquesReussi && !panneauOuvert) {
      ouvrirGuide('casse-briques');
    } else if(positionJoueur?.salle.sas && !sasDebloque && !transitionSas) {
      transitionSas={temps:0};reinitialiserTouches();
      dom.narration.textContent='ASCENSEUR — recalage des horloges…';
      dom.narration.hidden=false;dom.narration.classList.add('glitch');
      narrationTemps=5;
    } else {
      const etat = ascenseurAccessible();
      if (etat) demarrerTrajet(etat);
    }
  }
  if (e.code === 'F3' && !e.repeat) { e.preventDefault(); dom.debug.hidden = !dom.debug.hidden; renduNecessaire = true; } // DEBUG
});
document.addEventListener('keyup', (e) => {
  touchesEnfoncees[e.code] = false;
});



document.addEventListener('mousedown', (e) => {
  if (e.button !== 0 || !controls.isLocked || panneauOuvert || guideOuvert || transitionSas) return;
  mettreAJourSurvol();
  if (oeuvreSurvolee) ouvrirInfo(oeuvreSurvolee.userData.oeuvre);
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, ratioMax, Math.sqrt(2500000 / (window.innerWidth * window.innerHeight))));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renduNecessaire = true;
});



// ---------- Point de départ (paramètre ?salle=) ----------
// ?salle=salle-2, ?salle=Salle%202 ou ?salle=salle-ronde : la visite commence dans cette salle.
// Comparaison sur l'id ou le nom, en minuscules et espaces remplacés par des tirets.
// Sans paramètre valide, on part de `depart` défini dans data/musee.json.
const normaliserSalle = (texte) => texte.trim().toLowerCase().replace(/\s+/g, '-');
function placerDepart() {
  const brut = new URLSearchParams(window.location.search).get('salle');
  if (!brut) return;
  const demande = normaliserSalle(brut);
  const alias={ 'salle-2':'salle-ronde','salle-1':'salle-1' };
  const salle = salles.find((s) => normaliserSalle(s.id) === (alias[demande]??demande) || normaliserSalle(s.nom) === demande);
  if (!salle) {
    console.warn(`Salle inconnue dans ?salle= : ${demande}`);
    return;
  }

  let x = salle.centre?.x ?? 0;
  let z = salle.centre?.z ?? 0;
  let regard = 0;
  if (salle.forme === 'anneau') {
    // Apparition sur la partie plate de l'entrée A, regard dans le sens de la spirale
    const s = (salle.spirale?.platEntree ?? 0) / 2;
    const r = (salle.rayonInterieur + salle.rayonExterieur) / 2;
    const a = angleSpirale(salle, s);
    x = salle.centre.x + r * Math.sin(a);
    z = salle.centre.z - r * Math.cos(a);
    regard = Math.atan2(-Math.cos(a), -Math.sin(a));
    sJoueur = s;

  } else if (salle.forme === 'couloir') {
    x = (salle.x0 + salle.x1) / 2;
    z = (salle.zLoin + salle.zProche) / 2;
  }

  camera.position.set(x, HAUTEUR_YEUX, z);
  camera.rotation.y = regard;
  etageJoueur = salle.etage ?? 0;
  positionJoueur = { salle, s: salle.forme === 'anneau' ? sJoueur : 0 };
  // L'accès direct de débogage ne force pas à refaire le sas.
  if(salle.centre?.z < -52 || salle.zProche < -52) sasDebloque=true;
  if(salle.centre?.z < -158 || salle.zProche <= -158) casseBriquesReussi=true;
  suivreSol();
}
placerDepart();
positionJoueur ??= navigation.trouver(camera.position.x, camera.position.z, etageJoueur);
suivreSol();
mettreAJourZones();
// Au démarrage, seule la région autour du joueur est construite. Pas de compile
// synchrone répétée et pas de préchargement aveugle du musée complet.
dom.status.textContent = '';
dom.btnStart.disabled = false;

// ---------- Interface narrative ----------
function mettreAJourHud(force=false){
  const salle=positionJoueur?.salle;
  if(!salle)return;
  if(salle.id===derniereSalleHud&&!force)return;
  const nouvelle=salle.id!==derniereSalleHud;
  derniereSalleHud=salle.id;
  dom.hudSalle.textContent=salle.nom;
  if(nouvelle)document.dispatchEvent(new CustomEvent('musee:lieu',{detail:descriptionLieu(salle)}));
  dom.hud.style?.setProperty?.('--accent-salle',salle.neon??'#81ddc9');
  const debut=Number(salle.periode?.match(/^\d{4}/)?.[0]);
  const doubleHorloge=sasDebloque&&Number.isFinite(debut)&&salle.decor!=='backrooms'&&debut>=2029;
  dom.hudPeriode.textContent=doubleHorloge?`${salle.periode} T · M+${(debut-2026)*2} ans`:salle.periode??'Musée des mémoires';
  dom.hudProgression.textContent=`Archives du futur : ${archivesVues.size}/${totalArchives}`;
  if(salle.sas) dom.objectif.textContent=sasDebloque?'Porte ouverte — avancez vers les archives':'Entrez dans la cabine et appuyez sur E';
  else if(salle.decor==='backrooms')dom.objectif.textContent='Trouvez la sortie au nord · les archives sont corrompues';
  else if(salle.decor==='cassebriques')dom.objectif.textContent=casseBriquesReussi?'Porte ouverte — sortez sur Mars':'Gagnez au casse-briques (E devant la borne) pour ouvrir la porte';
  else if(salle.decor==='mars-exterieur')dom.objectif.textContent=lienCoupe?'Fin de la visite · Échap puis « Recommencer la visite » pour rejouer':'Fin de la visite · profitez de la colonie';
  else dom.objectif.textContent=salle.forme==='couloir'?'Suivez le passage':'Explorez les œuvres, puis suivez le passage';
  if(nouvelle && salle.intro){
    dom.narration.textContent=salle.intro;
    dom.narration.hidden=false;
    dom.narration.classList.toggle('glitch',salle.decor==='backrooms');
    narrationTemps=5;
  }
}
function mettreAJourRecit(dt){
  if(transitionSas){
    transitionSas.temps+=dt;
    const t=transitionSas.temps;
    if(t>1.0&&t<2.1)dom.narration.textContent='ERREUR // 2026… 2052… synchronisation impossible';
    if(t>=3.0){
      transitionSas=null;sasDebloque=true;reinitialiserTouches();
      dom.narration.textContent='Porte déverrouillée. Destination inconnue.';
      dom.narration.hidden=false;narrationTemps=4;
      mettreAJourHud(true);
    }
  }
  if(narrationTemps>0){
    narrationTemps-=dt;
    if(narrationTemps<=0&&!transitionSas){dom.narration.hidden=true;dom.narration.classList.remove('glitch');}
  }
}

// ---------- Boucle ----------
const horloge = new THREE.Clock();
let contextePerdu = false;
let etaitActif = false;
let tempsSurvol = 0, tempsZones = 0, tempsDebug = 0;
let derniereZone = positionJoueur?.salle.id;
controls.addEventListener('lock', () => { renduNecessaire = true; });
controls.addEventListener('unlock', () => { renduNecessaire = true; });
document.addEventListener('visibilitychange', () => { renduNecessaire = true; });
renderer.domElement.addEventListener('webglcontextlost', e => {
  e.preventDefault();
  contextePerdu = true;
  controls.unlock();
  dom.status.textContent = 'Contexte 3D perdu : rechargez la page pour reprendre.';
  dom.btnStart.disabled = true;
});
renderer.domElement.addEventListener('webglcontextrestored', () => {
  contextePerdu = false;
  dom.status.textContent = '';
  dom.btnStart.disabled = false;
  renduNecessaire = true;
});

renderer.setAnimationLoop(() => {
  const dt = Math.min(horloge.getDelta(), 0.05);
  if (document.hidden || contextePerdu) return;
  const actif = controls.isLocked && !panneauOuvert;
  // Menu, pause ou fiche d'œuvre : une seule image, pas un rendu GPU permanent.
  if (!actif && !trajet && !renduNecessaire && !etaitActif) return;
  etaitActif = actif;
  mettreAJourTrajet();
  if (actif)mettreAJourRecit(dt);
  if (actif && !trajet && !transitionSas) mettreAJourDeplacement(dt);
  if (actif)mettreAJourHud();
  suivreSol();

  for (const zone of zones.values()) {
    if (zone.chargee && (actif || trajet)) {
      for (const anim of zone.animations) anim(dt);
    }
  }
  tempsZones += dt;
  const id = positionJoueur?.salle.id;
  if (id !== derniereZone || tempsZones >= 0.12 || renduNecessaire) {
    mettreAJourZones();
    derniereZone = id;
    tempsZones = 0;
  }
  renderer.render(scene, camera);
  renduNecessaire = false;

  if (actif && !transitionSas) {
    tempsSurvol += dt;
    if (tempsSurvol >= 0.075) {
      mettreAJourSurvol();
      tempsSurvol = 0;
    }
  }
  tempsDebug += dt;
  if (!dom.debug.hidden && tempsDebug >= 0.25) {
    tempsDebug = 0;
    const touches = Object.keys(touchesEnfoncees).filter(k => touchesEnfoncees[k]).join(', ') || '—';
    dom.debug.textContent =
      `verrouillé : ${controls.isLocked}\n` +
      `touches : ${touches}\n` +
      `position : x ${camera.position.x.toFixed(2)}, y ${camera.position.y.toFixed(2)}, z ${camera.position.z.toFixed(2)}\n` +
      `étage : ${etageJoueur} | spirale : ${sJoueur.toFixed(2)} rad\n` +
      `salle : ${infoLieu()}\n` +
      `draw calls : ${renderer.info.render.calls} | triangles : ${renderer.info.render.triangles}\n` +
      `textures : ${renderer.info.memory.textures} | programmes : ${renderer.info.programs?.length ?? 0}\n` +
      `zones actives : ${[...zones.values()].filter(z => z.chargee).map(z => z.salle.id).join(', ')}`;
  }
});
