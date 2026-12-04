// Décors originaux low-poly. Les modèles emploient des géométries simples et des
// matériaux partagés ; aucun fichier 3D externe n'est nécessaire.
import { construireMarsExterieur } from './mars.js';

export function construireDecor(THREE, salle, ajouter, ajouterAnimation, enregistrer) {
  if (!salle.decor) return;
  if (salle.decor === 'mars-exterieur') { construireMarsExterieur(THREE, salle, ajouter, ajouterAnimation); return; }
  const {x:cx,z:cz}=salle.centre, base=salle.base??0, H=salle.hauteur;
  const accent=salle.neon??'#a3c6ff';
  const neon=new THREE.MeshBasicMaterial({color:accent});
  const sombre=new THREE.MeshStandardMaterial({color:'#16212c',roughness:.7,metalness:.25});
  const metal=new THREE.MeshStandardMaterial({color:'#8d9ba4',roughness:.4,metalness:.45});
  const verre=new THREE.MeshStandardMaterial({color:accent,roughness:.28,metalness:.2,transparent:true,opacity:.30,depthWrite:false});
  const groupe=new THREE.Group();
  groupe.position.set(cx,base,cz);
  const boite=(w,h,d,x,y,z,mat=sombre,parent=groupe)=>{
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);
    mesh.position.set(x,y,z);parent.add(mesh);return mesh;
  };
  const boule=(r,x,y,z,mat=neon,parent=groupe)=>{
    const mesh=new THREE.Mesh(new THREE.SphereGeometry(r,16,10),mat);
    mesh.position.set(x,y,z);parent.add(mesh);return mesh;
  };
  const anneau=(r,ep,x,y,z,mat=neon,parent=groupe)=>{
    const mesh=new THREE.Mesh(new THREE.TorusGeometry(r,ep,8,32),mat);
    mesh.position.set(x,y,z);parent.add(mesh);return mesh;
  };
  const cylindre=(r,h,x,y,z,mat=metal,parent=groupe)=>{
    const m=new THREE.Mesh(new THREE.CylinderGeometry(r,r,h,18),mat);
    m.position.set(x,y,z);parent.add(m);return m;
  };
  const socle=(x,z,id)=>{
    const stand=new THREE.Group();stand.position.set(x,0,z);groupe.add(stand);
    boite(1.35,.72,1.35,0,.36,0,sombre,stand);
    boite(1.39,.045,1.39,0,.73,0,neon,stand);
    const modele=new THREE.Group();modele.position.y=1.5;stand.add(modele);
    return {modele,cliquer(){modele.traverse(o=>{if(o.isMesh)enregistrer(o,id);});}};
  };
  // Signalétique au-dessus de la sortie nord. Aucun spoiler sur le lieu final.
  const label={ia:'SAS  /  ASCENSEUR',ascenseur:'ACCÈS  //  ARCHIVES',backrooms:'SORTIE  //  ?',clones:'SUITE  /  ARCHIVES',conflit:'LIAISON  /  MARS',mars:'MISSION  /  RETOUR',cassebriques:'SORTIE  //  MARS'}[salle.decor];
  if(label && salle.ouvertureNord){
    const c=document.createElement('canvas');c.width=512;c.height=100;
    const ctx=c.getContext('2d');ctx.fillStyle='#0a111a';ctx.fillRect(0,0,512,100);
    ctx.strokeStyle=accent;ctx.lineWidth=5;ctx.strokeRect(4,4,504,92);
    ctx.fillStyle=accent;ctx.font='bold 30px monospace';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillText(label,256,50);
    const texture=new THREE.CanvasTexture(c);texture.colorSpace=THREE.SRGBColorSpace;
    const panneau=new THREE.Mesh(new THREE.PlaneGeometry(2.6,.5),new THREE.MeshBasicMaterial({map:texture}));
    panneau.position.set(0,H-.38,-salle.profondeur/2+.24);groupe.add(panneau);
  }
  if(salle.decor==='ascenseur'){
    boite(salle.largeur-.2,.08,salle.profondeur-.2,0,H-.1,0,metal);
    boite(.6,.9,.07,-.9,1.5,1.93,sombre);
    boite(.4,.1,.08,-.9,1.7,1.88,neon);
    for(const x of [-1.25,1.25])boite(.045,2.7,.05,x,1.7,-1.92,neon);
    for(const z of [-1.6,1.6])boite(2.6,.035,.07,0,H-.2,z,neon);
  } else if(salle.decor==='backrooms'){
    // Plafonniers de bureau et plinthes ; un seul groupe de géométries légères.
    const cadre=new THREE.MeshStandardMaterial({color:'#625d4d',roughness:.9});
    for(const x of [-6,-2,2,6])for(const z of [-8,-3,2,7]){
      boite(1.8,.07,.45,x,H-.055,z,cadre);
      boite(1.65,.025,.31,x,H-.1,z,neon);
    }
    // Une signalétique incohérente, très peu d'objets pour que le labyrinthe reste fluide.
    for(const z of [-8,0,8]){
      boite(.04,.06,2.6,-salle.largeur/2+.12,.2,z,neon);
      boite(.04,.06,2.6,salle.largeur/2-.12,.2,z,neon);
    }
  } else {
    const L=salle.largeur,P=salle.profondeur;
    for(const x of [-L/2+.22,L/2-.22]){
      boite(.055,.055,P-.3,x,.11,0,neon);
      boite(.055,.055,P-.3,x,H-.12,0,neon);
    }
    // Bandes suspendues, centre libre et accès aux œuvres dégagé.
    for(const z of [-P/3,0,P/3]){
      boite(L*.44,.055,.14,0,H-.13,z,neon);
    }
    if(salle.decor==='ia'){
      const {modele,cliquer}=socle(2,-1,'ia-or-2');
      boule(.26,0,0,0,neon,modele);
      for(let i=0;i<6;i++){
        const a=i*Math.PI/3, x=.62*Math.cos(a),z=.62*Math.sin(a);
        boule(.095,x,.13,z,neon,modele);
        const t=new THREE.Vector3(x,.13,z), l=t.length();
        const tube=new THREE.Mesh(new THREE.CylinderGeometry(.018,.018,l,6),verre);
        tube.position.copy(t).multiplyScalar(.5);
        tube.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),t.normalize());
        modele.add(tube);
      }
      const ring=anneau(.67,.018,0,0,0,neon,modele);ring.rotation.x=Math.PI/2;
      cliquer();ajouterAnimation(dt=>modele.rotation.y+=dt*.32);
    } else if(salle.decor==='clones'){
      const copie=socle(-2,1.6,'debut-fin-1');
      for(const x of [-.32,.32]){
        boule(.15,x,.52,0,verre,copie.modele);
        cylindre(.16,.56,x,.11,0,verre,copie.modele);
        boite(.22,.38,.16,x,-.32,0,neon,copie.modele);
      }
      copie.cliquer();
      const f=socle(2,-2,'debut-fin-4');
      const core=boule(.24,0,0,0,neon,f.modele);
      for(let i=0;i<3;i++){const r=anneau(.57,.04,0,0,0,metal,f.modele);r.rotation.set(i*Math.PI/3, i*Math.PI/3,0);}
      f.cliquer();ajouterAnimation(dt=>{f.modele.rotation.y+=dt*.5;core.scale.setScalar(1+.04*Math.sin(f.modele.rotation.y*4));});
    } else if(salle.decor==='conflit'){
      const a=socle(2,1,'fin-monde-3');
      cylindre(.12,.7,0,-.1,0,metal,a.modele);
      const antenne=anneau(.49,.05,0,.35,0,neon,a.modele);antenne.rotation.x=.6;
      boule(.20,0,.35,0,metal,a.modele);a.cliquer();
      ajouterAnimation(dt=>a.modele.rotation.y+=dt*.14);
      // Deux lignes colorées opposées dans la moitié haute du lieu.
      const bleu=new THREE.MeshBasicMaterial({color:'#76bfff'});
      boite(.09,.08,P*.72,-L/2+.34,H-.25,0,bleu);
      boite(.09,.08,P*.72,L/2-.34,H-.25,0,neon);
    } else if(salle.decor==='mars'){
      const a=socle(-2,2,'mars-1');
      const dome=new THREE.Mesh(new THREE.SphereGeometry(.55,20,12,0,Math.PI*2,0,Math.PI/2),verre);
      dome.position.y=-.25;a.modele.add(dome);
      cylindre(.57,.12,0,-.32,0,metal,a.modele);
      for(const x of [-.28,.28])boite(.36,.26,.38,x,-.05,0,sombre,a.modele);
      a.cliquer();
      const p=socle(2,-2,'mars-4');
      const vert=new THREE.MeshStandardMaterial({color:'#6edf78',roughness:.65});
      cylindre(.045,.65,0,0,0,vert,p.modele);
      for(let i=0;i<5;i++){
        const a=i*2.4, feuille=boule(.19,.18*Math.cos(a),-.2+i*.13,.18*Math.sin(a),vert,p.modele);
        feuille.scale.set(1.35,.25,.73);feuille.rotation.z=.45;
      }
      p.cliquer();
    } else if(salle.decor==='cassebriques'){
      construireSalleArcade(THREE,salle,groupe,ajouter,ajouterAnimation,{boite,boule,cylindre,neon,sombre,metal});
    } else if(salle.decor==='retour'){
      const a=socle(2,1,'retour-terre-1');
      const coque=cylindre(.18,.8,0,0,0,metal,a.modele);
      const nez=new THREE.Mesh(new THREE.ConeGeometry(.18,.42,16),metal);nez.position.y=.6;a.modele.add(nez);
      for(const x of [-.28,.28])boite(.23,.48,.06,x,-.18,0,metal,a.modele);
      cylindre(.12,.15,0,-.45,0,neon,a.modele);
      a.cliquer();ajouterAnimation(dt=>{a.modele.rotation.y+=dt*.21;});
    }
  }
  ajouter(groupe);
}

// ---------- Salle du casse-briques : borne d'arcade et murs de briques ----------
function construireSalleArcade(THREE, salle, groupe, ajouter, ajouterAnimation, { boite, boule, cylindre, neon, sombre, metal }) {
  const L = salle.largeur, P = salle.profondeur, H = salle.hauteur;
  const couleurs = ['#ff4d6d', '#ffb03f', '#ffd23f', '#5dff9b', '#3fd5ff'];

  // Murs de briques lumineuses (quelques briques manquantes, déjà « cassées »)
  const geo = new THREE.BoxGeometry(0.06, 0.26, 0.62);
  const briques = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: '#ffffff' }), 80);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), un = new THREE.Vector3(1, 1, 1), c = new THREE.Color();
  let n = 0;
  for (const cote of [-1, 1]) {
    for (let rangee = 0; rangee < 5; rangee++) {
      for (let k = 0; k < 8; k++) {
        if ((rangee * 7 + k * 3 + (cote > 0 ? 2 : 0)) % 9 === 0) continue;
        if (n >= 80) break;
        m4.compose(v.set(cote * (L / 2 - 0.13), 1.55 + rangee * 0.32, -3.1 + k * 0.7 + (rangee % 2) * 0.2), q, un);
        briques.setMatrixAt(n, m4);
        briques.setColorAt(n, c.set(couleurs[rangee]));
        n++;
      }
    }
  }
  briques.count = n;
  groupe.add(briques);

  // Borne d'arcade
  const b = salle.borne;
  const borne = new THREE.Group();
  borne.position.set(b.x, 0, b.z);
  borne.rotation.y = -Math.PI / 2;   // face au centre de la salle
  groupe.add(borne);
  const caisse = new THREE.MeshStandardMaterial({ color: '#2a1747', roughness: 0.5, metalness: 0.2, emissive: '#160a28', emissiveIntensity: 0.6 });
  boite(1.0, 1.15, 0.8, 0, 0.575, 0, caisse, borne);
  boite(1.0, 1.0, 0.55, 0, 1.65, -0.12, caisse, borne);
  const pupitre = boite(1.0, 0.08, 0.45, 0, 1.2, 0.2, sombre, borne);
  pupitre.rotation.x = -0.35;
  cylindre(0.022, 0.16, -0.25, 1.3, 0.22, metal, borne);
  boule(0.05, -0.25, 1.39, 0.22, new THREE.MeshBasicMaterial({ color: '#ff4d6d' }), borne);
  for (const [x, couleur] of [[0.05, '#ff4d6d'], [0.2, '#ffd23f'], [0.35, '#3fd5ff']]) {
    cylindre(0.045, 0.05, x, 1.27, 0.2, new THREE.MeshBasicMaterial({ color: couleur }), borne);
  }
  for (const x of [-0.52, 0.52]) boite(0.03, 2.15, 0.03, x, 1.08, 0.38, neon, borne);

  // Écran : démo animée du casse-briques
  const ecran = document.createElement('canvas');
  ecran.width = 256; ecran.height = 200;
  const ctx = ecran.getContext('2d');
  const textureEcran = new THREE.CanvasTexture(ecran);
  textureEcran.colorSpace = THREE.SRGBColorSpace;
  const vitre = new THREE.Mesh(new THREE.PlaneGeometry(0.82, 0.64), new THREE.MeshBasicMaterial({ map: textureEcran }));
  vitre.position.set(0, 1.68, 0.16); vitre.rotation.x = -0.1;
  borne.add(vitre);
  const balle = { x: 128, y: 150, vx: 90, vy: -110 };
  let attente = 0;
  function dessiner() {
    ctx.fillStyle = '#05030c'; ctx.fillRect(0, 0, 256, 200);
    for (let r = 0; r < 4; r++) for (let k = 0; k < 8; k++) {
      if ((r + k * 2) % 7 === 3) continue;
      ctx.fillStyle = couleurs[r];
      ctx.fillRect(8 + k * 30.5, 22 + r * 12, 27, 9);
    }
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(Math.max(4, Math.min(208, balle.x - 22)), 182, 44, 6);
    ctx.beginPath(); ctx.arc(balle.x, balle.y, 4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffd23f'; ctx.font = 'bold 13px monospace'; ctx.textAlign = 'center';
    ctx.fillText('INSERT COIN  ·  E', 128, 14);
    textureEcran.needsUpdate = true;
  }
  dessiner();
  ajouterAnimation((dt) => {
    balle.x += balle.vx * dt; balle.y += balle.vy * dt;
    if (balle.x < 6 || balle.x > 250) balle.vx *= -1;
    if (balle.y < 72 || balle.y > 178) balle.vy *= -1;
    attente += dt;
    if (attente > 0.08) { attente = 0; dessiner(); }
  });

  // Fronton lumineux
  const fronton = document.createElement('canvas');
  fronton.width = 512; fronton.height = 128;
  const f = fronton.getContext('2d');
  f.fillStyle = '#12071f'; f.fillRect(0, 0, 512, 128);
  f.font = 'bold 64px monospace'; f.textAlign = 'center'; f.textBaseline = 'middle';
  const degrade = f.createLinearGradient(0, 0, 512, 0);
  couleurs.forEach((couleur, i) => degrade.addColorStop(i / (couleurs.length - 1), couleur));
  f.fillStyle = degrade; f.fillText('CASSE-BRIQUES', 256, 66);
  const textureFronton = new THREE.CanvasTexture(fronton);
  textureFronton.colorSpace = THREE.SRGBColorSpace;
  const marquee = new THREE.Mesh(new THREE.PlaneGeometry(0.98, 0.25), new THREE.MeshBasicMaterial({ map: textureFronton }));
  marquee.position.set(0, 2.28, 0.16);
  borne.add(marquee);

  const lueur = new THREE.PointLight('#ff8ad8', 5, 4);
  lueur.position.set(salle.centre.x + b.x - 0.9, (salle.base ?? 0) + 1.7, salle.centre.z + b.z);
  ajouter(lueur);
}
