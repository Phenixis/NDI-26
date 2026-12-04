import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import * as THREE from '../vendor/three/build/three.module.js';
import { modeleHistorique } from '../js/modeles.js';
import { creerNavigation } from '../js/navigation.js';
const d=JSON.parse(readFileSync(new URL('../data/musee.json',import.meta.url)));
test('js/images.js : une ligne par œuvre, et chaque chemin rempli mène à un fichier',async()=>{
  const {IMAGES}=await import('../js/images.js');
  assert.deepEqual(Object.keys(IMAGES).sort(),d.oeuvres.map(o=>o.id).sort());
  for(const [id,chemin] of Object.entries(IMAGES)){
    assert.equal(typeof chemin,'string',id);
    if(!chemin)continue;
    assert.match(chemin,/\.(jpe?g|png|webp)$/i,'Format non pris en charge pour '+id+' : '+chemin);
    assert.ok(existsSync(new URL('../'+chemin,import.meta.url)),'Image introuvable pour '+id+' : '+chemin);
  }
});
test('les dix maquettes originales sont construites et liées à une fiche',()=>{
  assert.equal(d.objets.length,10);
  for(const obj of d.objets){
    assert.ok(d.oeuvres.find(o=>o.id===obj.reference));
    const g=modeleHistorique(THREE,obj.modele);
    let count=0;g.traverse(o=>{if(o.isMesh){assert.ok(o.geometry.attributes.position.count>0);count++;}});assert.ok(count>2,obj.modele);
  }
});
test('les socles historiques sont solides, l’axe central de la galerie reste libre',()=>{
  const nav=creerNavigation(d.salles),r=d.salles.find(s=>s.id==='salle-ronde');
  for(const o of r.obstacles)assert.equal(nav.position(r,r.centre.x+o.x,r.centre.z+o.z),null);
  for(let z=-23.8;z<=-16.2;z+=.15)assert.ok(nav.position(r,r.centre.x,z), 'Axe bloqué à '+z);
});
