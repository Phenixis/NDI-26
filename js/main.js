  import * as THREE from 'three';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';

// ---------- Constantes ----------
const HAUTEUR_YEUX = 1.6;  // hauteur de la caméra au-dessus du sol de la salle (m)
const VITESSE = 3;         // vitesse de déplacement (m/s)
const MARGE = 0.6;         // distance minimale entre la caméra et un mur (m)
const EPAISSEUR_MUR = 0.2;
const DISTANCE_MUR_OEUVRE = 0.025; // cadre (4 cm d'épaisseur) posé contre le mur, centre à 2,5 cm de la paroi
const HAUTEUR_CABINE = 2.2; // hauteur de la cage d'ascenseur au-dessus du plancher d'un niveau (m)
const MARGE_TROU = 0.05;    // jeu entre la cabine et le trou percé dans les dalles (m)
const DUREE_TRAJET = 3;     // durée d'un trajet d'ascenseur (s)
const DUREE_CENTRAGE = 0.8; // durée du glissement du visiteur vers le centre de la cabine (s)
const RECOUVREMENT_COULOIR = 1.5; // le couloir entre dans la salle ronde voisine de cette distance (m)
const RECOUVREMENT_GARAGE = 1.0;  // une fois la porte de garage levée, le passage laisse entrer jusqu'à cette distance au-delà du seuil (m)
const DISTANCE_OUVERTURE_PORTE = 2.5; // une porte de couloir s'ouvre quand le visiteur est à moins de cette distance (m)
const DISTANCE_GARDER_ORIGINE = 2.0;  // dans le couloir, la salle d'origine reste chargée tant qu'on est à moins de cette distance de sa porte (m)
const DISTANCE_PRECHARGEMENT = 8;     // près d'un couloir, la salle au bout est chargée d'avance (m)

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
let sJoueur = 0;     // abscisse du visiteur le long de la spirale (rad, 0 = entrée A)
let salleSpirale = null; // salle anneau dans laquelle se trouve le visiteur (null hors spirale)

// Chargement par zones : chaque salle ou couloir construit ses objets dans son propre groupe
let zoneEnConstruction = null;
function ajouter(...objets) {
  const zone = zoneEnConstruction;
  for (const objet of objets) {
    if (objet.isLight) {
      // Les lumières restent dans la scène : en changer le nombre recompilerait tous les shaders
      scene.add(objet);
      if (zone) {
        objet.userData.intensiteOrigine = objet.intensity;
        zone.lumieres.push(objet);
      }
    } else {
      (zone?.group ?? scene).add(objet);
    }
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
function arcSpirale(salle) {
  return 2 * Math.PI * (salle.spirale?.tours ?? 1);
}

// Hauteur du sol (m) à l'abscisse s : il monte de `montee` m sur la rampe, puis reste plat
// sur les `plat` derniers radians (la sortie B, où part le couloir)
function solEn(salle, s) {
  const debutRampe = salle.spirale?.platEntree ?? 0; // section plate à l'entrée A
  const finRampe = arcSpirale(salle) - (salle.spirale?.plat ?? 0); // section plate à la sortie B
  const t = Math.min(1, Math.max(0, (s - debutRampe) / (finRampe - debutRampe)));
  return (salle.base ?? 0) + (salle.spirale?.montee ?? 0) * t;
}

// Angle de plan (0 = nord, vers l'est) d'un point de la spirale d'abscisse s.
// `debut` décale la spirale : l'entrée A peut être à l'est, la sortie B au nord.
function angleSpirale(salle, s) {
  return s + (salle.spirale?.debut ?? 0);
}

// Surface plate (sol, plafond) : décalée légèrement vers l'avant pour ne pas scintiller
// quand elle se superpose à une autre surface à la même hauteur (couloir / salle ronde / anneau)
function surfacePlate(options) {
  return new THREE.MeshStandardMaterial({ ...options, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
}

// Abscisse s de la position (x, z) sur la spirale, la plus proche de sPrec (pour rester sur le bon niveau)
function paramSpirale(salle, x, z, sPrec) {
  const phi = Math.atan2(x - salle.centre.x, -(z - salle.centre.z)) - (salle.spirale?.debut ?? 0);
  return phi + 2 * Math.PI * Math.round((sPrec - phi) / (2 * Math.PI));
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
  return new THREE.Mesh(new THREE.TubeGeometry(courbe, N * 2, rayon, 8, false), materiau);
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
  canvas.width = 1600;
  canvas.height = 600;
  const ctx = canvas.getContext('2d');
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
  let ouvert = false;
  let ouverture = 0;
  ajouterAnimation((dt) => {
    if (!ouvert && Math.hypot(camera.position.x - x0, camera.position.z - z0) < DISTANCE_OUVERTURE_PORTE) {
      ouvert = true;
      if (pieceAvant) pieceAvant.garageOuvert = true;
    }
    if (ouvert) ouverture = Math.min(1, ouverture + dt / 1.5);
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
  const zFinal = c.zLoin + 0.3;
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
    ajouterAnimation((dt) => {
      const distance = Math.hypot(camera.position.x - xc, camera.position.z - z);
      const cible = distance < DISTANCE_OUVERTURE_PORTE ? 1 : 0;
      ouverture += (cible - ouverture) * Math.min(1, dt * 6);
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
  geoEtoiles.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geoEtoiles.setAttribute('color', new THREE.BufferAttribute(couleurs, 3));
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

  const y0 = salle.base ?? 0;
  const H = salle.hauteur;
  const { x: cx, z: cz } = salle.centre;
  const ronde = salle.forme === 'ronde';

  const murMat = new THREE.MeshStandardMaterial({
    color: salle.couleurMur,
    roughness: 0.9,
    side: ronde ? THREE.BackSide : THREE.FrontSide,
  });
  const plafondMat = surfacePlate({
    color: salle.couleurPlafond ?? salle.couleurMur,
    roughness: 0.9,
  });
  const solMat = surfacePlate({ color: salle.couleurSol, roughness: 0.7 });

  ajouter(
    construireDalle(salle, salle.trousSol, -1, y0, solMat),
    construireDalle(salle, salle.trousPlafond, 1, y0 + H, plafondMat),
  );

  if (ronde) {
    // Ouverture au sud (face au couloir) : le mur ne fait pas tout le tour
    const ouverture = salle.ouverture ? salle.ouverture / salle.rayon : 0;
    const mur = new THREE.Mesh(
      new THREE.CylinderGeometry(salle.rayon, salle.rayon, H, 64, 1, true, ouverture / 2, Math.PI * 2 - ouverture),
      murMat,
    );
    mur.position.set(cx, y0 + H / 2, cz);
    ajouter(mur);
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
    if (salle.ouvertSud) murs.splice(1, 1); // pas de mur au sud : passage vers la salle voisine
    for (const [w, h, d, x, y, z] of murs) {
      const mur = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), murMat);
      mur.position.set(x, y, z);
      ajouter(mur);
    }
  }

  const lampe = new THREE.PointLight(0xfff1dd, 12, 0);
  lampe.position.set(cx, y0 + H - 0.3, cz);
  ajouter(lampe);
}

// Rotation Y de la normale intérieure de chaque mur (la face de l'œuvre regarde vers la pièce)
const ROTATION_MUR = { nord: 0, sud: Math.PI, ouest: Math.PI / 2, est: -Math.PI / 2 };

// Position monde d'une œuvre sur son mur (salle rectangulaire), sur la paroi (salle ronde)
// ou sur la spirale (salle anneau). `sol` donne la hauteur du sol à cet endroit.
function positionSurMur(salle, oeuvre) {
  const L = salle.largeur;
  const P = salle.profondeur;
  const { x: cx, z: cz } = salle.centre;
  const r = DISTANCE_MUR_OEUVRE;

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
  ajouter(groupe);
  interactibles.push(toile);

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


// Objets physiques : socle + modèle simplifié qui tourne lentement (à remplacer par un vrai modèle 3D)
function construireObjet(objet, salle) {
  const s = objet.angle ?? 0;
  const base = solEn(salle, s);
  const a = angleSpirale(salle, s);
  const r = objet.rayon ?? (salle.rayonInterieur + salle.rayonExterieur) / 2;
  const x = salle.centre.x + r * Math.sin(a);
  const z = salle.centre.z - r * Math.cos(a);

  const socle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.3, 0.34, 0.9, 32),
    new THREE.MeshStandardMaterial({ color: '#d8dee8', metalness: 0.6, roughness: 0.3 }),
  );
  socle.position.set(x, base + 0.45, z);

  const modele = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.5, 0.18),
    materielCadre({ style: 'translucide', couleur: objet.couleur ?? '#6fc3ff' }),
  );
  modele.position.set(x, base + 1.15, z);
  modele.userData.oeuvre = objet;
  interactibles.push(modele);
  ajouterAnimation((dt) => {
    modele.rotation.y += dt * 0.5;
  });

  const spot = new THREE.SpotLight(0xfff4e0, 15, 6, Math.PI / 8, 0.4, 1.5);
  spot.position.set(x, base + salle.hauteur - 0.3, z);
  spot.target.position.set(x, base + 1.15, z);
  ajouter(socle, modele, spot, spot.target);
}

// ---------- Chargement par zones ----------
// Une salle ou un couloir n'est dans la scène que lorsqu'on en a besoin : on charge la zone courante
// et ce qui y est relié, et on décharge le reste (couloir : la salle d'arrivée est chargée, celle
// d'origine est déchargée une fois la porte passée).
// group, animations, lumieres et interactibles sont remplis à la première construction ;
// ensuite la zone est seulement retirée de la scène ou remise (chargee = true/false)
const zones = new Map(
  salles.map((s) => [s.id, { salle: s, group: null, animations: [], lumieres: [], interactibles: [], chargee: false }]),
);
let derniereSalle = null; // dernière salle visitée (hors couloir)

// Tout le contenu d'une salle ou d'un couloir : géométrie, œuvres, objets
function construireZone(salle) {
  construireSalle(salle);
  for (const oeuvre of data.oeuvres) {
    if (oeuvre.salle === salle.id) construireOeuvre(oeuvre, salle);
  }
  for (const objet of data.objets ?? []) {
    if (objet.salle === salle.id) construireObjet(objet, salle);
  }
}

function chargerZone(zone) {
  if (!zone.group) {
    // Première fois : construction complète
    zone.group = new THREE.Group();
    const avant = interactibles.length;
    zoneEnConstruction = zone;
    construireZone(zone.salle);
    zoneEnConstruction = null;
    zone.interactibles = interactibles.slice(avant);
    scene.add(zone.group);
    renderer.compile(scene, camera); // compile les shaders maintenant, pas pendant la visite
  } else {
    // Déjà construite : on la remet simplement dans la scène
    interactibles.push(...zone.interactibles);
    scene.add(zone.group);
  }
  zone.chargee = true;
}

function dechargerZone(zone) {
  // On retire la zone de la scène et de la détection de clic, sans la détruire
  // (la reconstruire à chaque passage causait un lag)
  scene.remove(zone.group);
  for (const objet of zone.interactibles) {
    const i = interactibles.indexOf(objet);
    if (i >= 0) interactibles.splice(i, 1);
  }
  zone.chargee = false;
}

// Zones à charger (voulues) et zones dont les lumières sont allumées (actives), depuis la position
// du visiteur. Les lumières d'une zone ne passent pas à travers une porte fermée : une zone
// voisine n'est éclairée que si sa porte est assez ouverte pour la voir.
function zonesVoulues() {
  const salle = trouverSalle(camera.position.x, camera.position.z, etageJoueur);
  if (!salle) return null;

  const voulues = new Set([salle.id]);
  const actives = new Set([salle.id]);
  if (salle.forme !== 'couloir') {
    derniereSalle = salle.id;
    // Pièces voisines (ex. pièce précédente, séparée par une porte de garage) : chargées en permanence,
    // éclairées seulement si la porte est levée
    for (const id of salle.voisines ?? []) {
      voulues.add(id);
      if (salle.garageOuvert || zones.get(id)?.salle.garageOuvert) actives.add(id);
    }
    for (const s of salles) {
      if (s.forme !== 'couloir' || (s.entree !== salle.id && s.sortie !== salle.id)) continue;
      voulues.add(s.id);
      // Préchargement : la salle au bout du couloir est prête avant d'y arriver
      const suivante = s.entree === salle.id ? s.sortie : s.entree;
      const porteProche = s.entree === salle.id ? s.zProche : s.zLoin;
      if (Math.abs(camera.position.z - porteProche) < DISTANCE_PRECHARGEMENT) voulues.add(suivante);
    }
    return { voulues, actives };
  }

  // Dans le couloir : la salle d'arrivée est chargée ; la salle d'origine reste chargée
  // seulement tant qu'on est près de sa porte
  const origine = derniereSalle === salle.sortie ? salle.sortie : salle.entree;
  const destination = origine === salle.entree ? salle.sortie : salle.entree;
  const porteOrigine = origine === salle.entree ? salle.zProche : salle.zLoin;
  const porteDestination = origine === salle.entree ? salle.zLoin : salle.zProche;
  const distOrigine = Math.abs(camera.position.z - porteOrigine);
  const distDestination = Math.abs(camera.position.z - porteDestination);

  voulues.add(destination);
  if (distOrigine < DISTANCE_GARDER_ORIGINE) voulues.add(origine);
  if (distOrigine < DISTANCE_OUVERTURE_PORTE) actives.add(origine);
  if (distDestination < DISTANCE_OUVERTURE_PORTE) actives.add(destination);
  return { voulues, actives };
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
    if (zone.chargee) continue;
    const dejaConstruite = zone.group !== null;
    chargerZone(zone);
    // Une construction complète par image, pour étaler le travail
    if (!dejaConstruite) break;
  }

  // Lumières : on règle l'intensité (et non la visibilité) pour ne pas recompiler les shaders
  for (const zone of zones.values()) {
    // Le couloir reste éclairé dès qu'il est chargé (on le voit depuis la salle 1) ;
    // les salles ne sont éclairées que lorsqu'elles sont visibles, pour ne pas traverser les portes
    const allumees = zone.chargee && (zone.salle.forme === 'couloir' || actives.has(zone.salle.id));
    for (const lumiere of zone.lumieres) {
      lumiere.intensity = allumees ? lumiere.userData.intensiteOrigine : 0;
    }
  }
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
  return etatsAscenseurs.find((e) => e.etage === etageJoueur && dansCabine(e)) ?? null;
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
    etageJoueur = trajet.cible;
    trajet = null;
  }
}

// La caméra suit le sol de la spirale (la hauteur dépend de l'endroit où l'on se trouve)
function suivreSol() {
  if (trajet) return;
  const salle = trouverSalle(camera.position.x, camera.position.z, etageJoueur);
  if (!salle) return;
  const sol = salle.spirale ? solEn(salle, sJoueur) : (salle.base ?? 0);
  camera.position.y = sol + HAUTEUR_YEUX;
}

// ---------- Collisions ----------
// Vrai si (x, z) est dans la salle de l'étage donné, à MARGE des murs
function dansUneSalle(x, z, etage) {
  return salles.some((s) => {
    if ((s.etage ?? 0) !== etage) return false;
    if (s.forme === 'couloir') {
      // Le couloir se prolonge au-delà de zLoin dans la salle ronde (son ouverture) : sans ça, il y a une zone bloquée
      return (
        x >= s.x0 + MARGE &&
        x <= s.x1 - MARGE &&
        z >= s.zLoin - RECOUVREMENT_COULOIR &&
        z <= s.zProche + RECOUVREMENT_COULOIR
      );
    }
    const dx = x - s.centre.x;
    const dz = z - s.centre.z;
    if (s.forme === 'ronde') return Math.hypot(dx, dz) <= s.rayon - MARGE;
    if (s.forme === 'anneau') {
      const r = Math.hypot(dx, dz);
      return r <= s.rayonExterieur - MARGE && r >= s.rayonInterieur + MARGE;
    }
    // Pièce avec passage au sud (porte de garage) : la limite sud ne s'ouvre que quand la porte est levée
    const demiP = s.profondeur / 2;
    const sud = s.ouvertSud && s.garageOuvert ? demiP + RECOUVREMENT_GARAGE : demiP - MARGE;
    return Math.abs(dx) <= s.largeur / 2 - MARGE && dz >= -(demiP - MARGE) && dz <= sud;
  });
}

// Nom du lieu où se trouve le visiteur (pour le debug)
function infoLieu() {
  const salle = trouverSalle(camera.position.x, camera.position.z, etageJoueur);
  if (salle) return salle.nom;
  if (etatsAscenseurs.some((e) => dansCabine(e))) return 'ascenseur';
  return 'aucune (couloir)';
}

// Salle dans laquelle se trouve (x, z) à l'étage donné, ou null (couloir, cabine…)
function trouverSalle(x, z, etage) {
  return salles.find((s) => {
    if ((s.etage ?? 0) !== etage) return false;
    if (s.forme === 'couloir') return x >= s.x0 && x <= s.x1 && z >= s.zLoin && z <= s.zProche;
    const dx = x - s.centre.x;
    const dz = z - s.centre.z;
    if (s.forme === 'ronde') return Math.hypot(dx, dz) <= s.rayon;
    if (s.forme === 'anneau') {
      const r = Math.hypot(dx, dz);
      return r <= s.rayonExterieur && r >= s.rayonInterieur;
    }
    return Math.abs(dx) <= s.largeur / 2 && Math.abs(dz) <= s.profondeur / 2;
  }) ?? null;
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

  // Spirale : on ne peut ni revenir avant l'entrée A, ni dépasser la sortie B
  const salle = trouverSalle(camera.position.x, camera.position.z, etageJoueur);
  if (salle?.spirale) {
    if (salle !== salleSpirale) {
      // Entrée dans la spirale (depuis un couloir) : on se place au bout le plus proche, A ou B
      salleSpirale = salle;
      const distA = distanceAuPointSpirale(salle, 0, camera.position.x, camera.position.z);
      const distB = distanceAuPointSpirale(salle, arcSpirale(salle), camera.position.x, camera.position.z);
      sJoueur = paramSpirale(salle, camera.position.x, camera.position.z, distA <= distB ? 0 : arcSpirale(salle));
    }
    const s = paramSpirale(salle, camera.position.x, camera.position.z, sJoueur);
    if (s < 0 || s > arcSpirale(salle)) {
      camera.position.x = ancienX;
      camera.position.z = ancienZ;
    } else {
      sJoueur = s;
    }
  } else {
    salleSpirale = null;
  }
}

// Distance (m) entre (x, z) et le point de la spirale d'abscisse s, à mi-rayon
function distanceAuPointSpirale(salle, s, x, z) {
  const r = (salle.rayonInterieur + salle.rayonExterieur) / 2;
  const a = angleSpirale(salle, s);
  return Math.hypot(x - (salle.centre.x + r * Math.sin(a)), z - (salle.centre.z - r * Math.cos(a)));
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

// Construit toutes les zones une par une pendant que le visiteur est sur l'écran d'accueil.
// Ensuite, les passages de porte ne font plus que remettre une zone déjà prête dans la scène.
function prechargerZones() {
  const attente = [...zones.values()];
  const suivante = () => {
    const zone = attente.shift();
    if (!zone) return;
    if (!zone.group) {
      const etaitChargee = zone.chargee;
      chargerZone(zone);
      if (!etaitChargee) dechargerZone(zone);
    }
    setTimeout(suivante, 0);
  };
  setTimeout(suivante, 0);
}
prechargerZones();

// ---------- Point de départ (paramètre ?salle=) ----------
// ?salle=salle-2, ?salle=Salle%202 ou ?salle=salle-ronde : la visite commence dans cette salle.
// Comparaison sur l'id ou le nom, en minuscules et espaces remplacés par des tirets.
// Sans paramètre valide, on part de `depart` défini dans data/musee.json.
const normaliserSalle = (texte) => texte.trim().toLowerCase().replace(/\s+/g, '-');
function placerDepart() {
  const brut = new URLSearchParams(window.location.search).get('salle');
  if (!brut) return;
  const demande = normaliserSalle(brut);
  const salle = salles.find((s) => normaliserSalle(s.id) === demande || normaliserSalle(s.nom) === demande);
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
    salleSpirale = salle;
  } else if (salle.forme === 'couloir') {
    x = (salle.x0 + salle.x1) / 2;
    z = (salle.zLoin + salle.zProche) / 2;
  }

  camera.position.set(x, HAUTEUR_YEUX, z);
  camera.rotation.y = regard;
  etageJoueur = salle.etage ?? 0;
  suivreSol();
}
placerDepart();

// ---------- Boucle ----------
const horloge = new THREE.Clock();

renderer.setAnimationLoop(() => {
  const dt = Math.min(horloge.getDelta(), 0.05); // évite les sauts après un onglet en veille
  mettreAJourTrajet();
  for (const zone of zones.values()) {
    if (zone.chargee) for (const anim of zone.animations) anim(dt);
  }
  if (controls.isLocked) {
    if (!trajet) mettreAJourDeplacement(dt);
    mettreAJourSurvol();
  }
  suivreSol();
  mettreAJourZones();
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
      `spirale s : ${sJoueur.toFixed(2)} rad\n` +
      `salle : ${infoLieu()}\n` +
      `rotation Y : ${camera.rotation.y.toFixed(2)}`;
  }
});
