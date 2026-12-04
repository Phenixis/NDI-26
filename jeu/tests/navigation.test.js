import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { creerNavigation, arcSpirale, angleSpirale, solEn } from '../js/navigation.js';
function setup() {
  const { salles } = JSON.parse(readFileSync(new URL('../data/musee.json', import.meta.url)));
  const [garage, anneau, couloir, ronde] = salles;
  return { nav: creerNavigation(salles), garage, anneau, couloir, ronde };
}
function marche(nav, etat, x, z, nx, nz) {
  const steps = Math.max(1, Math.ceil(Math.hypot(nx - x, nz - z) / 0.06));
  const sx = x, sz = z;
  for (let i = 1; i <= steps; i++) {
    const px = sx + (nx - sx) * i / steps, pz = sz + (nz - sz) * i / steps;
    const suivant = nav.avancer(etat, x, z, px, pz);
    if (!suivant) return { etat, x, z, bloque: true };
    etat = suivant; x = px; z = pz;
  }
  return { etat, x, z, bloque: false };
}
test('le départ est bien dans le garage ; la traversée de ses murs est impossible', () => {
  const { nav, garage } = setup();
  const etat = nav.trouver(4.75, -4.5);
  assert.equal(etat.salle, garage);
  assert.equal(marche(nav, etat, 4.75, -4.5, 1, -4.5).bloque, true);
  assert.equal(marche(nav, etat, 4.75, -4.5, 4.75, 0.5).bloque, true);
});
test('le vide entre les deux extrémités de la spirale reste inaccessible', () => {
  const { nav, anneau } = setup();
  assert.equal(nav.position(anneau, 1.5, -4, 0), null);
  assert.equal(nav.position(anneau, 0, 0, 2), null);
});
test('garage ouvert, parcours A → rampe → B → couloir → salle 2 et retour', () => {
  const { nav, garage, anneau, couloir, ronde } = setup();
  garage.garageOuvert = true;
  couloir.ouvertures = new Map([[couloir.zProche, 1], [couloir.zLoin, 1]]);
  let p = marche(nav, nav.trouver(4.75, -4.5), 4.75, -4.5, 4.75, 0.1);
  assert.equal(p.etat.salle, anneau); assert.equal(p.bloque, false);
  for (let s = 0.04; s < 4.35; s += 0.04) {
    const a = angleSpirale(anneau, s);
    p = marche(nav, p.etat, p.x, p.z, 4.75*Math.sin(a), -4.75*Math.cos(a));
    assert.equal(p.bloque, false, 'rampe ' + s);
  }
  assert.equal(solEn(anneau, p.etat.s), 2.5);
  p = marche(nav, p.etat, p.x, p.z, -1.5, -6.5); assert.equal(p.bloque,false);
  p = marche(nav, p.etat, p.x, p.z, -1.5, -11); assert.equal(p.etat.salle, couloir);
  p = marche(nav, p.etat, p.x, p.z, -1.5, -20); assert.equal(p.etat.salle, ronde);
  p = marche(nav, p.etat, p.x, p.z, -1.5, -11); assert.equal(p.etat.salle, couloir);
  p = marche(nav, p.etat, p.x, p.z, -1.5, -5.8); assert.equal(p.etat.salle, anneau);
  assert.equal(p.bloque,false);
});
test('les portes du couloir bloquent le joueur tant que fermées', () => {
  const { nav, couloir } = setup();
  const etat = nav.trouver(-1.5, -11);
  const p = marche(nav, etat, -1.5, -11, -1.5, -15.9);
  assert.equal(p.bloque, true);
  assert.ok(p.z > couloir.zLoin);
});
test('la hauteur de la rampe est continue et bornée', () => {
  const { anneau } = setup();
  assert.equal(solEn(anneau, 0), 0);
  assert.equal(solEn(anneau, arcSpirale(anneau)), 2.5);
  assert.equal(solEn(anneau, 100), 2.5);
  assert.ok(Number.isFinite(solEn({...anneau, spirale:{tours:1,platEntree:Math.PI*2}}, Math.PI)));
});

test('nouveau musée : onze espaces et tous les passages nord/sud sont accessibles, jusqu’à Mars', () => {
  const {salles}=JSON.parse(readFileSync(new URL('../data/musee.json', import.meta.url)));
  const nav=creerNavigation(salles);
  for(const s of salles) {
    if(s.forme==='couloir')s.ouvertures=new Map([[s.zProche,1],[s.zLoin,1]]);
    if(s.id==='salle-0')s.garageOuvert=true;
  }
  assert.equal(salles.filter(s=>s.forme!=='couloir').length,11);
  const x=-1.5;
  let p=marche(nav,nav.trouver(x,-20),x,-20,x,-50);
  assert.equal(p.bloque,false);assert.equal(p.etat.salle.id,'salle-ascenseur');
  p=marche(nav,p.etat,p.x,p.z,x,-57);assert.equal(p.bloque,false);assert.equal(p.etat.salle.id,'backrooms');
  // Carte du labyrinthe : le visiteur doit alterner les passages gauche/droite.
  // Les points intermédiaires sont volontairement éloignés des parois.
  for(const [nx,nz] of [
    [-8.7,-57],[-8.7,-61.1],[-1.5,-61.1],[-1.5,-63.05],[5.7,-63.05],[5.7,-64.9],
    [-1.5,-64.9],[-8.7,-64.9],[-8.7,-76],[-1.5,-76],[-1.5,-89],
  ]){
    p=marche(nav,p.etat,p.x,p.z,nx,nz);
    assert.equal(p.bloque,false,'Passage '+nx+','+nz+' bloqué à '+p.x+','+p.z);
  }
  assert.equal(p.etat.salle.id,'debut-fin');
  // Les socles ne bloquent pas l'axe principal qui relie les autres salles.
  p=marche(nav,p.etat,p.x,p.z,x,-151);assert.equal(p.bloque,false);assert.equal(p.etat.salle.id,'casse-briques');
  // La borne d'arcade est à l'écart de l'axe ; la sortie nord mène à l'extérieur martien.
  p=marche(nav,p.etat,p.x,p.z,x,-170);assert.equal(p.bloque,false);assert.equal(p.etat.salle.id,'mars-exterieur');
  // Le panneau de fin est planté sur l'axe : on le contourne.
  p=marche(nav,p.etat,p.x,p.z,x+4,-171);assert.equal(p.bloque,false);
  p=marche(nav,p.etat,p.x,p.z,x+4,-178);assert.equal(p.bloque,false);
});
test('les murs du labyrinthe et les socles bloquent réellement le joueur',()=>{
  const {salles}=JSON.parse(readFileSync(new URL('../data/musee.json', import.meta.url)));
  const nav=creerNavigation(salles), maze=salles.find(s=>s.id==='backrooms'),ia=salles.find(s=>s.id==='ia-or');
  assert.equal(nav.position(maze,-1.5,-59),null);
  assert.equal(nav.position(ia,ia.centre.x+2,ia.centre.z-1),null);
});
test('Mars : on ne traverse ni le panneau de fin ni les dômes',()=>{
  const {salles}=JSON.parse(readFileSync(new URL('../data/musee.json', import.meta.url)));
  const nav=creerNavigation(salles), m=salles.find(s=>s.id==='mars-exterieur');
  assert.equal(nav.position(m,m.centre.x,m.centre.z+7),null);
  assert.equal(nav.position(m,m.centre.x-11,m.centre.z-6),null);
  assert.ok(nav.position(m,m.centre.x,m.centre.z+12));
});
