// ---------- Mars · La colonie : extérieur de fin de visite ----------
// Paysage procédural low-poly (aucun fichier externe) : ciel, montagnes, dômes
// habités, serre, cultures, arbres, rover, antenne, colons et panneau de fin.
// Coordonnées locales au centre du lieu : x vers l'est, z vers le sud (entrée au sud).

const TEXTE_PANNEAU = ['Merci de votre visite !', 'En espérant que la Terre vous a plu.'];

function aleatoire(graine) {   // suite pseudo-aléatoire stable (même décor à chaque partie)
  let s = graine;
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
}

function texture(THREE, largeur, hauteur, dessiner, repetition) {
  const c = document.createElement('canvas');
  c.width = largeur; c.height = hauteur;
  dessiner(c.getContext('2d'), largeur, hauteur);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repetition) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repetition, repetition); }
  return t;
}

export function construireMarsExterieur(THREE, salle, ajouter, ajouterAnimation) {
  const { x: cx, z: cz } = salle.centre;
  const base = salle.base ?? 0;
  const accent = salle.neon ?? '#ffb36b';
  const hasard = aleatoire(2046);
  const groupe = new THREE.Group();
  groupe.position.set(cx, base, cz);

  // ---------- Matériaux partagés ----------
  const mat = (color, options = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, flatShading: true, ...options });
  const lumineux = (color) => new THREE.MeshBasicMaterial({ color });
  const roche = [mat('#8f4a2f', { emissive: '#3a1a0f', emissiveIntensity: 0.6 }), mat('#a5583a', { emissive: '#40200f', emissiveIntensity: 0.6 }), mat('#6f3a28', { emissive: '#2c140b', emissiveIntensity: 0.6 })];
  const metal = mat('#c9d1d6', { roughness: 0.45, metalness: 0.4, emissive: '#3a4046', emissiveIntensity: 0.35 });
  const blanc = mat('#eef1f2', { roughness: 0.6, emissive: '#545a5e', emissiveIntensity: 0.3 });
  const verre = new THREE.MeshStandardMaterial({ color: '#cfefff', roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.26, depthWrite: false, side: THREE.DoubleSide });
  const feuillages = ['#4f9e4a', '#6fbf5a', '#3f8a52', '#8ccf62'].map((c) => mat(c, { emissive: '#1d3d18', emissiveIntensity: 0.55 }));
  const tronc = mat('#6b4a33', { emissive: '#24170d', emissiveIntensity: 0.4 });
  const fenetre = lumineux('#ffd9a0');
  const neon = lumineux(accent);

  const boite = (w, h, d, x, y, z, m, parent = groupe) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    mesh.position.set(x, y, z); parent.add(mesh); return mesh;
  };
  const cylindre = (r, h, x, y, z, m, parent = groupe, segments = 12) => {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, segments), m);
    mesh.position.set(x, y, z); parent.add(mesh); return mesh;
  };

  // ---------- Ciel ----------
  const ciel = new THREE.Mesh(
    new THREE.SphereGeometry(70, 32, 16),
    new THREE.MeshBasicMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      map: texture(THREE, 8, 256, (x, w, h) => {
        const g = x.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, '#2b1b3d');     // zénith
        g.addColorStop(0.32, '#7d4a5c');
        g.addColorStop(0.47, '#d98a5f');
        g.addColorStop(0.5, '#f2b98c');   // horizon
        g.addColorStop(1, '#5b2c1c');
        x.fillStyle = g; x.fillRect(0, 0, w, h);
      }),
    }),
  );
  ciel.renderOrder = -10;
  groupe.add(ciel);
  const astre = (rayon, couleur, azimut, hauteur, distance = 62) => {
    const disque = new THREE.Mesh(new THREE.CircleGeometry(rayon, 24), new THREE.MeshBasicMaterial({ color: couleur, depthWrite: false, fog: false }));
    disque.position.set(Math.sin(azimut) * distance * Math.cos(hauteur), distance * Math.sin(hauteur), -Math.cos(azimut) * distance * Math.cos(hauteur));
    disque.lookAt(0, 0, 0);
    disque.renderOrder = -9;
    groupe.add(disque);
    return disque;
  };
  astre(3.2, '#fff1d6', -0.6, 0.32);          // soleil, petit et pâle vu de Mars
  const halo = astre(5.2, '#ffcf9e', -0.6, 0.32, 62.5);
  halo.material.transparent = true;
  halo.material.opacity = 0.25;
  const phobos = astre(0.9, '#c9b8a8', 0.9, 0.55);
  astre(0.5, '#e0d4c8', 1.6, 0.7);            // Déimos
  ajouterAnimation((dt) => { phobos.position.applyAxisAngle(new THREE.Vector3(0, 1, 0), dt * 0.01); phobos.lookAt(0, 0, 0); });

  // ---------- Sol ----------
  const sol = new THREE.Mesh(
    new THREE.PlaneGeometry(140, 140),
    (() => {
      const map = texture(THREE, 256, 256, (x, w, h) => {
        x.fillStyle = '#b8603a'; x.fillRect(0, 0, w, h);
        const r = aleatoire(7);
        for (let i = 0; i < 2600; i++) {
          const t = r();
          x.fillStyle = t < 0.5 ? 'rgba(120,52,28,.35)' : t < 0.8 ? 'rgba(230,150,100,.25)' : 'rgba(80,36,22,.4)';
          const s = 1 + r() * 3;
          x.fillRect(r() * w, r() * h, s, s);
        }
      }, 22);
      return new THREE.MeshStandardMaterial({ map, roughness: 1, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.38 });
    })(),
  );
  sol.rotation.x = -Math.PI / 2;
  sol.position.y = -0.03;   // juste sous les sols du musée voisin
  groupe.add(sol);

  // Chemins de poussière claire entre les bâtiments
  const chemin = new THREE.MeshStandardMaterial({ color: '#e3a273', roughness: 1, emissive: '#6b3a22', emissiveIntensity: 0.6 });
  for (const [x1, z1, x2, z2] of [[0, 18, 0, 8.5], [0, 5.5, -7.5, -3], [0, 5.5, 8, -6], [0, 5.5, -6, 7.5], [0, 5.5, 0, -14]]) {
    const longueur = Math.hypot(x2 - x1, z2 - z1);
    const bande = new THREE.Mesh(new THREE.PlaneGeometry(1.7, longueur), chemin);
    bande.rotation.x = -Math.PI / 2;
    bande.rotation.z = -Math.atan2(x2 - x1, -(z2 - z1));
    bande.position.set((x1 + x2) / 2, -0.01, (z1 + z2) / 2);
    groupe.add(bande);
  }

  // ---------- Montagnes et dunes (jamais au sud, où se trouve le musée) ----------
  for (let i = 0; i < 16; i++) {
    const angle = -Math.PI * 0.62 + (i / 15) * Math.PI * 1.24 + (hasard() - 0.5) * 0.12;   // de l'ouest à l'est par le nord
    const distance = 46 + hasard() * 16;
    const rayon = 6 + hasard() * 8, hauteur = 5 + hasard() * 11;
    const mont = new THREE.Mesh(new THREE.ConeGeometry(rayon, hauteur, 6 + Math.floor(hasard() * 3)), roche[i % 3]);
    mont.position.set(Math.sin(angle) * distance, hauteur / 2 - 0.5, -Math.cos(angle) * distance);
    mont.rotation.y = hasard() * Math.PI;
    groupe.add(mont);
  }
  for (const [x, z, sx, sz] of [[-30, -10, 9, 6], [28, -18, 10, 7], [-26, 14, 7, 5], [32, 10, 8, 6], [-8, -34, 12, 6], [14, -32, 9, 5]]) {
    const dune = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), roche[1]);
    dune.scale.set(sx, 1.4, sz);
    dune.position.set(x, -0.3, z);
    groupe.add(dune);
  }
  // Rochers qui marquent les limites de la zone
  const geoRocher = new THREE.DodecahedronGeometry(0.6, 0);
  const rochers = new THREE.InstancedMesh(geoRocher, roche[2], 70);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3();
  for (let i = 0; i < 70; i++) {
    const cote = i % 3;
    const x = cote === 0 ? -20.5 - hasard() * 2 : cote === 1 ? 20.5 + hasard() * 2 : -20 + hasard() * 40;
    const z = cote === 2 ? -18.5 - hasard() * 2 : -18 + hasard() * 34;
    const taille = 0.6 + hasard() * 1.4;
    m4.compose(v.set(x, taille * 0.25, z), q.setFromEuler(e.set(hasard() * 3, hasard() * 3, 0)), s.set(taille, taille * 0.7, taille));
    rochers.setMatrixAt(i, m4);
  }
  groupe.add(rochers);

  // ---------- Façade du musée, au sud (sortie du couloir) ----------
  const panneauFacade = mat('#7a8288', { roughness: 0.6, metalness: 0.3, emissive: '#2a2e31', emissiveIntensity: 0.5 });
  boite(18.4, 4.6, 1.2, -10.8, 2.3, 18.7, panneauFacade);
  boite(18.4, 4.6, 1.2, 10.8, 2.3, 18.7, panneauFacade);
  boite(3.2, 0.8, 1.2, 0, 4.2, 18.7, panneauFacade);
  for (const x of [-16, -12, -8, -4.5, 4.5, 8, 12, 16]) boite(2.2, 0.35, 0.05, x, 3.3, 18.07, fenetre);
  for (const x of [-1.6, 1.6]) boite(0.08, 3.8, 0.08, x, 1.9, 18.05, neon);
  boite(3.28, 0.08, 0.08, 0, 3.8, 18.05, neon);

  // ---------- Dômes habités ----------
  function dome(x, z, r, habitants) {
    const g = new THREE.Group(); g.position.set(x, 0, z); groupe.add(g);
    const bulle = new THREE.Mesh(new THREE.SphereGeometry(r, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), verre);
    bulle.renderOrder = 2;
    g.add(bulle);
    const anneau = new THREE.Mesh(new THREE.TorusGeometry(r, 0.12, 6, 40), metal);
    anneau.rotation.x = Math.PI / 2; anneau.position.y = 0.1; g.add(anneau);
    for (let k = 0; k < 3; k++) {
      const arc = new THREE.Mesh(new THREE.TorusGeometry(r, 0.05, 5, 32, Math.PI), metal);
      arc.rotation.y = (k * Math.PI) / 3; g.add(arc);
    }
    const pelouse = new THREE.Mesh(new THREE.CircleGeometry(r - 0.15, 32), mat('#4e8f45', { emissive: '#203d1c', emissiveIntensity: 0.6 }));
    pelouse.rotation.x = -Math.PI / 2; pelouse.position.y = 0.02; g.add(pelouse);
    // Maison-module avec fenêtres allumées
    const maison = new THREE.Group(); maison.position.set(-r * 0.25, 0, -r * 0.2); g.add(maison);
    boite(2.2, 1.6, 1.6, 0, 0.8, 0, blanc, maison);
    const toit = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 2.2, 12, 1, false, 0, Math.PI), blanc);
    toit.rotation.z = Math.PI / 2; toit.position.y = 1.6; maison.add(toit);
    for (const wx of [-0.55, 0.55]) boite(0.5, 0.42, 0.03, wx, 0.95, 0.81, fenetre, maison);
    boite(0.5, 1.0, 0.03, 0, 0.5, 0.81, mat('#5b6670'), maison);
    // Arbres intérieurs
    for (let k = 0; k < habitants; k++) {
      const a = (k / habitants) * Math.PI * 2 + 0.6;
      arbre(Math.cos(a) * r * 0.6 + x, Math.sin(a) * r * 0.6 + z, 0.6 + hasard() * 0.3);
    }
    const lampe = new THREE.PointLight('#ffd9a8', 9, r * 2.2);
    lampe.position.set(cx + x, base + r * 0.7, cz + z);
    ajouter(lampe);
  }

  // ---------- Végétation ----------
  function arbre(x, z, taille = 1) {
    const g = new THREE.Group(); g.position.set(x, 0, z); groupe.add(g);
    cylindre(0.12 * taille, 1.3 * taille, 0, 0.65 * taille, 0, tronc, g, 6);
    for (let k = 0; k < 3; k++) {
      const f = new THREE.Mesh(new THREE.IcosahedronGeometry((0.75 - k * 0.15) * taille, 0), feuillages[(k + Math.floor(x * 7)) & 3]);
      f.position.set((hasard() - 0.5) * 0.4 * taille, (1.35 + k * 0.45) * taille, (hasard() - 0.5) * 0.4 * taille);
      f.rotation.set(hasard() * 3, hasard() * 3, 0);
      g.add(f);
    }
    return g;
  }
  dome(-11, -6, 4.2, 4);
  dome(10.5, -9, 3.4, 3);
  for (const [x, z, t] of [[7.5, 9, 1.15], [13, 4, 1.3], [-3, -13, 1.2], [2.5, -15, 1.05], [-16, -14, 1.4], [16.5, 12, 1.25],
    [-18, 4, 1.1], [18, -4, 1.2], [-14, 15, 1.0]]) arbre(x, z, t);

  // Champ cultivé (rangées de plants) : une seule géométrie instanciée
  const plants = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.28, 0), feuillages[1], 48);
  let n = 0;
  for (let rangee = 0; rangee < 4; rangee++) {
    for (let k = 0; k < 12; k++) {
      const taille = 0.8 + hasard() * 0.5;
      m4.compose(v.set(5.8 + k * 0.6, 0.2, 1 + rangee * 1.05), q.setFromEuler(e.set(0, hasard() * 3, 0)), s.set(taille, taille * 0.8, taille));
      plants.setMatrixAt(n++, m4);
    }
  }
  groupe.add(plants);
  // Touffes d'herbe éparses
  const herbe = new THREE.InstancedMesh(new THREE.ConeGeometry(0.12, 0.45, 4), feuillages[3], 140);
  for (let i = 0; i < 140; i++) {
    const x = -19 + hasard() * 38, z = -17 + hasard() * 34;
    m4.compose(v.set(x, 0.2, z), q.setFromEuler(e.set((hasard() - 0.5) * 0.4, 0, (hasard() - 0.5) * 0.4)), s.set(1, 0.6 + hasard(), 1));
    herbe.setMatrixAt(i, m4);
  }
  groupe.add(herbe);

  // ---------- Serre ----------
  const serre = new THREE.Group(); serre.position.set(-10, 0, 7.5); groupe.add(serre);
  boite(8, 1.6, 4, 0, 0.8, 0, verre, serre).renderOrder = 2;
  const voute = new THREE.Mesh(new THREE.CylinderGeometry(2, 2, 8, 18, 1, true, -Math.PI / 2, Math.PI), verre);
  voute.rotation.z = Math.PI / 2; voute.position.y = 1.6; voute.renderOrder = 2; serre.add(voute);
  for (const x of [-4, -2, 0, 2, 4]) {
    const arceau = new THREE.Mesh(new THREE.TorusGeometry(2, 0.05, 5, 24, Math.PI), metal);
    arceau.rotation.y = Math.PI / 2; arceau.position.set(x, 1.6, 0); serre.add(arceau);
    for (const z of [-2, 2]) boite(0.08, 1.6, 0.08, x, 0.8, z, metal, serre);
  }
  for (const z of [-1.1, 0, 1.1]) {
    boite(7, 0.3, 0.6, 0, 0.15, z, tronc, serre);
    for (let k = 0; k < 10; k++) {
      const p = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.7, 5), feuillages[k % 4]);
      p.position.set(-3.2 + k * 0.7, 0.65, z); serre.add(p);
    }
  }
  boite(7.2, 0.05, 0.12, 0, 3.05, -0.6, lumineux('#ff6ad5'), serre);
  boite(7.2, 0.05, 0.12, 0, 3.05, 0.6, lumineux('#ff6ad5'), serre);
  const lampeSerre = new THREE.PointLight('#ff9be6', 6, 7);
  lampeSerre.position.set(cx - 10, base + 2.6, cz + 7.5);
  ajouter(lampeSerre);

  // ---------- Rover ----------
  const rover = new THREE.Group(); rover.position.set(5, 0, -2.5); rover.rotation.y = 0.5; groupe.add(rover);
  boite(2, 0.5, 1.2, 0, 0.75, 0, blanc, rover);
  boite(1.6, 0.05, 1.3, 0, 1.03, 0, mat('#233a66', { emissive: '#101d38', emissiveIntensity: 0.6, roughness: 0.3 }), rover);
  for (const x of [-0.75, 0, 0.75]) for (const z of [-0.7, 0.7]) {
    const roue = cylindre(0.28, 0.2, x, 0.28, z, mat('#2b2b2f'), rover, 10);
    roue.rotation.x = Math.PI / 2;
  }
  cylindre(0.04, 0.9, 0.7, 1.45, 0, metal, rover, 6);
  const tete = boite(0.3, 0.18, 0.22, 0.7, 1.95, 0, blanc, rover);
  ajouterAnimation((dt) => { tete.rotation.y += dt * 0.4; });

  // ---------- Antenne ----------
  const antenne = new THREE.Group(); antenne.position.set(15, 0, -14.5); groupe.add(antenne);
  cylindre(0.18, 7, 0, 3.5, 0, metal, antenne, 8);
  const parabole = new THREE.Mesh(new THREE.SphereGeometry(1.3, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2.6), mat('#e4e7ea', { side: THREE.DoubleSide, emissive: '#4a4f53', emissiveIntensity: 0.4 }));
  parabole.position.y = 6.2; parabole.rotation.x = Math.PI * 0.8; antenne.add(parabole);
  const balise = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), lumineux('#ff3b3b'));
  balise.position.y = 7.1; antenne.add(balise);
  let horloge = 0;
  ajouterAnimation((dt) => { horloge += dt; balise.visible = horloge % 1.4 < 0.7; parabole.rotation.z = Math.sin(horloge * 0.2) * 0.4; });

  // ---------- Colons ----------
  const combinaison = mat('#f1f1ee', { roughness: 0.55, emissive: '#5c5c58', emissiveIntensity: 0.35 });
  const visiere = new THREE.MeshStandardMaterial({ color: '#ffb36b', roughness: 0.15, metalness: 0.7, emissive: '#7a3d10', emissiveIntensity: 0.5 });
  function colon(depart, arrivee, vitesse, decalage) {
    const g = new THREE.Group(); groupe.add(g);
    const corps = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.75, 4, 8), combinaison);
    corps.position.y = 0.75; g.add(corps);
    const casque = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 8), combinaison);
    casque.position.y = 1.5; g.add(casque);
    const vitre = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 8, -Math.PI / 2, Math.PI), visiere);
    vitre.position.set(0, 1.52, 0.08); g.add(vitre);
    boite(0.36, 0.45, 0.18, 0, 0.95, -0.25, mat('#b7bcc0'), g);
    let t = decalage;
    const dx = arrivee[0] - depart[0], dz = arrivee[1] - depart[1];
    const longueur = Math.hypot(dx, dz);
    ajouterAnimation((dt) => {
      t += dt * vitesse / longueur;
      const aller = Math.floor(t) % 2 === 0, f = t % 1, p = aller ? f : 1 - f;
      g.position.set(depart[0] + dx * p, Math.abs(Math.sin(t * longueur * 3)) * 0.05, depart[1] + dz * p);
      g.rotation.y = Math.atan2(aller ? dx : -dx, aller ? dz : -dz);
    });
  }
  colon([-5.5, 3], [-5.5, -11], 0.9, 0.2);
  colon([2.5, -9], [8.5, -13], 0.7, 0.6);
  colon([-15, 3.2], [-4.5, 3.2], 0.8, 0.1);

  // ---------- Drone ----------
  const drone = new THREE.Group(); groupe.add(drone);
  boite(0.5, 0.12, 0.5, 0, 0, 0, blanc, drone);
  for (const [x, z] of [[-0.35, -0.35], [0.35, -0.35], [-0.35, 0.35], [0.35, 0.35]]) cylindre(0.16, 0.02, x, 0.08, z, neon, drone, 10);
  let angleDrone = 0;
  ajouterAnimation((dt) => { angleDrone += dt * 0.25; drone.position.set(Math.sin(angleDrone) * 9, 6 + Math.sin(angleDrone * 3) * 0.4, -4 + Math.cos(angleDrone) * 7); drone.rotation.y = -angleDrone; });

  // ---------- Panneau de fin ----------
  const affiche = texture(THREE, 1024, 340, (x, w, h) => {
    x.fillStyle = '#1b1220'; x.fillRect(0, 0, w, h);
    x.strokeStyle = accent; x.lineWidth = 10; x.strokeRect(12, 12, w - 24, h - 24);
    x.fillStyle = '#ffe7cc'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = 'bold 84px system-ui, sans-serif';
    x.fillText(TEXTE_PANNEAU[0], w / 2, h * 0.4);
    x.fillStyle = accent; x.font = '44px system-ui, sans-serif';
    x.fillText(TEXTE_PANNEAU[1], w / 2, h * 0.72);
  });
  const panneau = new THREE.Group(); panneau.position.set(0, 0, 7); groupe.add(panneau);
  for (const sens of [0, Math.PI]) {   // lisible des deux côtés
    const face = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 1.5), new THREE.MeshBasicMaterial({ map: affiche }));
    face.position.set(0, 2.15, sens ? -0.06 : 0.06); face.rotation.y = sens; panneau.add(face);
  }
  boite(4.62, 1.62, 0.1, 0, 2.15, 0, mat('#3a2a2a'), panneau);
  for (const x of [-2, 2]) boite(0.14, 1.5, 0.14, x, 0.75, 0, metal, panneau);
  boite(4.62, 0.06, 0.06, 0, 2.99, 0.07, neon, panneau);

  ajouter(groupe);
}
