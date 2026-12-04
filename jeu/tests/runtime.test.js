import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const three = new URL('../vendor/three/build/three.module.js', import.meta.url).href;
const nav = new URL('../js/navigation.js', import.meta.url).href;
const archives = new URL('../js/archives.js', import.meta.url).href;
const decors = new URL('../js/decors.js', import.meta.url).href;
const ambiance = new URL('../js/ambiance.js', import.meta.url).href;
const modeles = new URL('../js/modeles.js', import.meta.url).href;
const images = new URL('../js/images.js', import.meta.url).href;
const sourceControls = readFileSync(new URL('../vendor/three/examples/jsm/controls/PointerLockControls.js', import.meta.url), 'utf8').replace("'three'", JSON.stringify(three));
const controls = 'data:text/javascript;base64,' + Buffer.from(sourceControls).toString('base64');
const data = JSON.parse(readFileSync(new URL('../data/musee.json', import.meta.url), 'utf8'));
globalThis.RealTexture=(await import(three)).Texture;
const src = readFileSync(new URL('../js/main.js', import.meta.url), 'utf8');
// Les objets, caméras, géométries, lumières et raycasts sont ceux de Three.js r170.
// Seuls le contexte WebGL, le canvas 2D et les événements navigateur sont simulés.
function setupDOM(query) {
  class Element extends EventTarget {
    constructor() { super(); this.hidden = true; this.textContent=''; this.disabled=false; this.ownerDocument = document; this.classList={add(){},remove(){},toggle(){}}; }
    appendChild() {}
    removeAttribute(k) { delete this[k]; }
    getContext() {
      const grad = {addColorStop(){}};
      return new Proxy({}, {get(t,k){ return t[k] ?? (k==='measureText' ? (text)=>({width:text.length*18}) : k==='createLinearGradient' ? ()=>grad : ()=>{}); }});
    }
    requestPointerLock() { document.pointerLockElement=this; document.dispatchEvent(new Event('pointerlockchange')); }
  }
  globalThis.document = new EventTarget();
  document.hidden=false;
  document.pointerLockElement=null;
  document.exitPointerLock=()=>{document.pointerLockElement=null;document.dispatchEvent(new Event('pointerlockchange'));};
  const elements = new Map();
  document.getElementById=id=>{if(!elements.has(id))elements.set(id,new Element());return elements.get(id);};
  document.createElement=()=>new Element();
  globalThis.window = new EventTarget();
  window.devicePixelRatio=2; window.innerWidth=960; window.innerHeight=600;
  globalThis.location = window.location = {search:query};
  globalThis.fetch=async()=>({ok:true,json:async()=>structuredClone(data)});
  globalThis.TestRenderer=class {
    constructor(){this.domElement=new Element();this.draws=0;this.info={render:{calls:0,triangles:0},memory:{textures:0},programs:[]};}
    setPixelRatio(r){this.ratio=r;}
    setSize(){}
    setAnimationLoop(fn){this.frame=fn;}
    render(scene,camera){ this.draws++; scene.updateMatrixWorld(); camera.updateMatrixWorld(); }
  };
  globalThis.TestClock=class { getDelta(){return .05;} };
  globalThis.TestTextureLoader=class {
    load(path,ok){queueMicrotask(()=>ok(new globalThis.RealTexture({width:960,height:640}))); }
  };
  return elements;
}
let execution=0;
async function demarrer(salle='') {
  const elements=setupDOM('?salle='+salle);
  const code=src.replace("import * as THREE from 'three';",`import * as engine from '${three}'; const THREE={...engine, WebGLRenderer:globalThis.TestRenderer, Clock:globalThis.TestClock, TextureLoader:globalThis.TestTextureLoader};`)
    .replace("'three/addons/controls/PointerLockControls.js'",JSON.stringify(controls))
    .replace("'./navigation.js'",JSON.stringify(nav))
    .replace("'./archives.js'",JSON.stringify(archives))
    .replace("'./decors.js'",JSON.stringify(decors))
    .replace("'./ambiance.js'",JSON.stringify(ambiance))
    .replace("'./modeles.js'",JSON.stringify(modeles))
    .replace("'./images.js'",JSON.stringify(images))
    + '\nexport {renderer,scene,camera,controls,positionJoueur,zones,ouvrirInfo,fermerInfo,mettreAJourSurvol,sasDebloque,transitionSas,archivesVues,casseBriquesReussi};\n// '+salle+' '+(++execution);
  const app = await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
  return {app,elements};
}
function key(type,code) {
  const e=new Event(type); Object.defineProperty(e,'code',{value:code}); document.dispatchEvent(e);
}
test('construction réelle des géométries de toutes les zones ; budget fixe et pause',async()=>{
  for(const id of ['',...data.salles.slice(1).map(s=>s.id)]) {
    const {app,elements}=await demarrer(id);
    assert.equal(elements.get('btn-start').disabled,false);
    assert.equal(app.positionJoueur.salle.id,id||'salle-0');
    let points=0,spots=0,meshes=0;
    app.scene.traverse(o=>{if(o.isPointLight)points++;if(o.isSpotLight)spots++;if(o.isMesh){meshes++;assert.ok(o.geometry.attributes.position.count>0);}});
    assert.equal(points,6); assert.equal(spots,2); assert.ok(meshes>0);
    app.renderer.frame();
    const dessins=app.renderer.draws;
    for(let i=0;i<5;i++)app.renderer.frame();
    assert.equal(app.renderer.draws,dessins,'aucune frame GPU durant le menu');
    app.controls.lock();
    app.renderer.frame();
    assert.equal(elements.get('start').hidden,true);
    const avant=app.camera.position.clone();
    key('keydown','KeyW');
    for(let i=0;i<5;i++)app.renderer.frame();
    key('keyup','KeyW');
    assert.ok(app.camera.position.distanceTo(avant)>0);
    const e=app.camera.position.clone();
    window.dispatchEvent(new Event('blur'));
    app.renderer.frame();
    assert.ok(app.camera.position.distanceTo(e)<1e-8);
    app.ouvrirInfo(data.oeuvres[0]);
    assert.equal(elements.get('info').hidden,false);
    assert.equal(elements.get('info-titre').textContent,data.oeuvres[0].titre);
    app.renderer.frame();
    const pause=app.renderer.draws; app.renderer.frame();
    assert.equal(app.renderer.draws,pause);
    app.fermerInfo(); assert.equal(elements.get('info').hidden,true);
  }
});

test('le sas se déverrouille après E et trois secondes de transition',async()=>{
  const {app,elements}=await demarrer('salle-ascenseur');
  app.controls.lock();app.renderer.frame();
  const c=app.zones.get('couloir-backrooms').salle;
  assert.equal(app.sasDebloque,false);
  assert.equal(c.ouvertures.get(c.zProche),0);
  key('keydown','KeyE');key('keyup','KeyE');
  assert.ok(app.transitionSas);
  for(let i=0;i<80;i++)app.renderer.frame();
  assert.equal(app.sasDebloque,true);
  assert.ok(c.ouvertures.get(c.zProche)>.82);
  assert.match(elements.get('objectif').textContent,/Porte ouverte/);
});
test('casse-briques : E devant la borne lance le jeu, la victoire ouvre la porte vers Mars',async()=>{
  const {app,elements}=await demarrer('casse-briques');
  app.controls.lock();app.renderer.frame();
  let mode=null;document.addEventListener('musee:guide-ouvrir',e=>{mode=e.detail.mode;});
  const salle=app.zones.get('casse-briques').salle, c=app.zones.get('couloir-6').salle;
  // Devant la porte nord : elle reste fermée tant que le jeu n'est pas gagné
  app.camera.position.set(-1.5,app.camera.position.y,-156.6);
  for(let i=0;i<30;i++)app.renderer.frame();
  assert.ok(c.ouvertures.get(c.zProche)<.05,'porte verrouillée');
  // Devant la borne : indice, puis E ouvre le casse-briques dans les lunettes
  app.camera.position.set(salle.centre.x+salle.borne.x-1.3,app.camera.position.y,salle.centre.z+salle.borne.z);
  app.renderer.frame();app.mettreAJourSurvol();
  assert.match(elements.get('hint').textContent,/casse-briques/);
  key('keydown','KeyE');key('keyup','KeyE');
  assert.equal(mode,'casse-briques');
  document.dispatchEvent(new CustomEvent('musee:casse-briques-reussi'));
  document.dispatchEvent(new CustomEvent('musee:guide-ferme'));
  app.camera.position.set(-1.5,app.camera.position.y,-156.6);
  for(let i=0;i<40;i++)app.renderer.frame();
  assert.ok(c.ouvertures.get(c.zProche)>.82,'porte ouverte après la victoire');
  assert.match(elements.get('objectif').textContent,/Mars/);
});
test('Mars : l’extérieur se construit, et la fin propose de recommencer',async()=>{
  const {app,elements}=await demarrer('mars-exterieur');
  app.controls.lock();app.renderer.frame();
  assert.equal(app.positionJoueur.salle.id,'mars-exterieur');
  let meshes=0;app.zones.get('mars-exterieur').group.traverse(o=>{if(o.isMesh)meshes++;});
  assert.ok(meshes>100,'paysage construit');
  document.dispatchEvent(new CustomEvent('musee:lien-coupe'));
  assert.equal(elements.get('recommencer').hidden,false);
  key('keydown','KeyT');
  assert.equal(app.controls.isLocked,true,'Musk est parti : T ne fait plus rien');
});
test('lunettes : T ouvre la saisie sans libérer la souris, puis on remarche',async()=>{
  const {app,elements}=await demarrer('salle-1');
  let lieu=null,ouvert=null,annule=0;
  document.addEventListener('musee:lieu',e=>{lieu=e.detail;});
  document.addEventListener('musee:guide-ouvrir',e=>{ouvert=e.detail;});
  document.addEventListener('musee:guide-annule',()=>{annule++;});
  app.controls.lock();app.renderer.frame();
  assert.equal(lieu?.id,'salle-1','les lunettes connaissent le lieu courant');
  key('keydown','KeyT');key('keyup','KeyT');
  assert.equal(ouvert?.id,'salle-1');
  assert.equal(ouvert?.mode,'saisie');
  assert.equal(app.controls.isLocked,true,'on continue de regarder autour de soi');
  assert.equal(elements.get('start').hidden,true);
  const avant=app.camera.position.clone();
  key('keydown','KeyW');app.renderer.frame();key('keyup','KeyW');
  assert.ok(app.camera.position.distanceTo(avant)<1e-8,'les touches servent à écrire, pas à marcher');
  document.dispatchEvent(new CustomEvent('musee:guide-ferme'));
  key('keydown','KeyW');for(let i=0;i<5;i++)app.renderer.frame();key('keyup','KeyW');
  assert.ok(app.camera.position.distanceTo(avant)>0,'après Entrée, on peut remarcher');
  key('keydown','KeyJ');key('keyup','KeyJ');
  assert.equal(ouvert?.mode,'jeux','J ouvre les mini-jeux');
  const avantJeu=app.camera.position.clone();
  key('keydown','ArrowLeft');app.renderer.frame();key('keyup','ArrowLeft');
  assert.ok(app.camera.position.distanceTo(avantJeu)<1e-8,'les flèches pilotent le mini-jeu, pas le visiteur');
  document.dispatchEvent(new CustomEvent('musee:guide-ferme'));
  key('keydown','KeyT');key('keyup','KeyT');
  app.controls.unlock();
  assert.equal(annule,1,'Échap pendant la saisie annule la saisie');
  assert.equal(elements.get('start').hidden,false,'puis écran de pause habituel');
});
