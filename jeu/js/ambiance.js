// Direction artistique par période. Textures et architecture générées une seule fois
// par salle. Répétitions regroupées en InstancedMesh ; aucune image externe.
export function textureAmbiance(THREE,salle,surface){
  const c=document.createElement('canvas');c.width=c.height=256;
  const x=c.getContext('2d'), style=salle.ambiance;
  const col=surface==='mur'?salle.couleurMur:surface==='sol'?salle.couleurSol:(salle.couleurPlafond??salle.couleurMur);
  x.fillStyle=col;x.fillRect(0,0,256,256);
  const ligne=(x1,y1,x2,y2,color,width=1)=>{x.strokeStyle=color;x.lineWidth=width;x.beginPath();x.moveTo(x1,y1);x.lineTo(x2,y2);x.stroke();};
  let rnd=18271;const next=()=>((rnd=(rnd*1664525+1013904223)>>>0)/4294967296);
  // Grain discret : fixe et déterministe.
  for(let i=0;i<680;i++){x.fillStyle=i%2?'rgba(255,255,255,.035)':'rgba(0,0,0,.045)';x.fillRect(next()*256,next()*256,1+next()*3,1+next()*3);}
  if(style==='garage'){
    if(surface==='mur'){for(let i=8;i<256;i+=16)for(let j=8;j<256;j+=16){x.fillStyle='#25242a';x.beginPath();x.arc(i,j,1.7,0,Math.PI*2);x.fill();}}
    else{ligne(0,0,256,0,'#1b1b20',5);ligne(0,0,0,256,'#1b1b20',5);}
  } else if(style==='digital'||style==='ia'){
    if(surface==='mur'){for(let i=0;i<256;i+=64){ligne(i,0,i,256,'rgba(100,125,120,.16)',1);ligne(i+2,0,i+2,256,'rgba(255,255,255,.24)',1);}}
    if(surface==='sol'){ligne(0,0,256,0,'rgba(90,115,106,.18)',2);ligne(0,0,0,256,'rgba(90,115,106,.18)',2);}
    if(surface==='plafond'){ligne(0,0,256,0,'rgba(100,125,120,.15)',5);ligne(0,0,0,256,'rgba(100,125,120,.15)',5);}
  } else if(style==='backrooms'){
    if(surface==='mur'){
      for(let i=0;i<256;i+=16){x.fillStyle='rgba(56,58,25,.10)';x.fillRect(i,0,3,256);for(let j=0;j<256;j+=24){x.strokeStyle='rgba(67,69,34,.16)';x.beginPath();x.ellipse(i+8,j+12,3,6,.25,0,Math.PI*2);x.stroke();}}
    }else if(surface==='sol'){for(let i=0;i<1600;i++){x.fillStyle=i%2?'rgba(0,0,0,.07)':'rgba(255,255,255,.07)';x.fillRect(next()*256,next()*256,5,1.3);}}
    else{ligne(0,0,256,0,'#8e896c',3);ligne(0,0,0,256,'#8e896c',3);}
  } else if(style==='clones'||style==='ascenseur'||style==='retour'){
    if(surface==='mur'){for(let i=0;i<256;i+=64){ligne(i,0,i,256,'rgba(0,0,0,.34)',3);ligne(i+3,0,i+3,256,'rgba(255,255,255,.08)',2);for(let j=18;j<256;j+=110){x.fillStyle='rgba(10,12,16,.50)';x.fillRect(i+9,j,4,4);}}}
    if(surface==='sol'){for(let i=0;i<256;i+=32){ligne(0,i,256,i,'rgba(220,230,240,.12)',1);for(let j=0;j<256;j+=32)ligne(j,i+6,j+12,i+6,'rgba(255,255,255,.11)',2);}}
    if(surface==='plafond'){ligne(0,0,256,0,'#10151d',4);ligne(0,0,0,256,'#10151d',4);}
  } else if(style==='conflit'){
    for(let i=0;i<80;i++){x.fillStyle='rgba(8,3,8,.07)';x.fillRect(next()*256,next()*256,8+next()*80,2);}
    if(surface==='mur'){for(let i=0;i<256;i+=64)ligne(i,0,i,256,'rgba(0,0,0,.16)',2);}
    if(surface==='sol'){ligne(0,0,256,0,'rgba(0,0,0,.3)',4);ligne(0,0,0,256,'rgba(0,0,0,.3)',4);}
  } else if(style==='mars'){
    if(surface==='sol'){for(let i=0;i<1500;i++){x.fillStyle=i%2?'#8f5a3f':'#67422e';x.globalAlpha=.35;x.fillRect(next()*256,next()*256,1+next()*3,1+next()*2);}x.globalAlpha=1;}
    if(surface==='mur'){for(let i=0;i<256;i+=64)ligne(i,0,i,256,'rgba(30,18,14,.18)',2);}
  }
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;
  if(surface==='sol'||surface==='plafond')t.repeat.set(.5,.5);
  return t;
}

function panneau(THREE,texte,sousTitre,accent,style){
  const c=document.createElement('canvas');c.width=768;c.height=512;const x=c.getContext('2d');
  // Art abstrait original, distinct pour chaque lieu.
  x.fillStyle=style==='digital'||style==='ia'?'#f2faf6':'#0e1725';x.fillRect(0,0,768,512);
  x.strokeStyle=accent;x.fillStyle=accent;x.globalAlpha=.13;
  for(let i=0;i<12;i++){
    x.beginPath();x.arc(384,245,30+i*19,0,Math.PI*2);x.stroke();
    if(style==='clones'||style==='retour')x.strokeRect(12+i*25,12+i*16,744-i*50,488-i*32);
  }
  x.globalAlpha=1;x.fillStyle=accent;x.fillRect(0,0,12,512);x.fillRect(32,42,704,3);
  x.font='600 25px monospace';x.fillText('DOOMED WORLD / '+sousTitre,32,89);
  x.font='bold 54px system-ui';x.fillStyle=style==='digital'||style==='ia'?'#253f42':'#edf5ff';
  let row='',rows=[];for(const w of texte.split(' ')){const t=row?row+' '+w:w;if(x.measureText(t).width>680&&row){rows.push(row);row=w;}else row=t;}if(row)rows.push(row);
  rows.forEach((v,i)=>x.fillText(v,34,205+i*68));
  x.fillStyle=accent;x.font='24px monospace';x.fillText('COLLECTION PERMANENTE',34,458);
  const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;return tex;
}
function atlasVue(THREE,genre){
  const c=document.createElement('canvas');c.width=640;c.height=420;const x=c.getContext('2d');let seed=23;
  const rn=()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296);
  const grad=x.createLinearGradient(0,0,0,420);grad.addColorStop(0,genre==='mars'?'#271f30':'#060c1f');grad.addColorStop(1,genre==='mars'?'#d18b56':'#152b4f');x.fillStyle=grad;x.fillRect(0,0,640,420);
  for(let i=0;i<140;i++){x.fillStyle='rgba(230,235,255,'+(.35+rn()*.65)+')';x.fillRect(rn()*640,rn()*250,1+rn()*1.8,1+rn()*1.8);}
  if(genre==='mars'){for(let n=0;n<3;n++){x.fillStyle=['#a45b40','#79412f','#4c322b'][n];x.beginPath();x.moveTo(0,420);for(let i=0;i<=640;i+=40)x.lineTo(i,270+n*35-rn()*47);x.lineTo(640,420);x.closePath();x.fill();}}
  else {x.strokeStyle='#5080b0';x.lineWidth=2;for(let i=0;i<3;i++){x.beginPath();x.ellipse(530,-60,220+i*70,170+i*55,-.25,0,Math.PI*2);x.stroke();}}
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;
}

export function ajouterAmbiance(THREE,salle,ajouter,ajouterAnimation,spirale){
  if(!salle.ambiance)return;
  const {x:cx,z:cz}=salle.centre;const H=salle.hauteur,base=salle.base??0,style=salle.ambiance;
  const accent=salle.neon??'#a9ded5',group=new THREE.Group();group.position.set(cx,base,cz);
  const mat=(color,metalness=0,roughness=.7)=>new THREE.MeshStandardMaterial({color,metalness,roughness});
  const dark=mat('#202c38',.4,.4),metal=mat('#aeb6bd',.65,.3),white=mat('#e3ebe4',.1,.6);
  const glow=new THREE.MeshBasicMaterial({color:accent});
  const b=(w,h,d,x,y,z,m,p=group)=>{const a=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);a.position.set(x,y,z);p.add(a);return a;};
  const ring=(r,th,x,y,z,m,p=group)=>{const a=new THREE.Mesh(new THREE.TorusGeometry(r,th,6,40),m);a.position.set(x,y,z);p.add(a);return a;};
  // Une seule draw call pour les montants/lames répétitifs.
  function inst(w,h,d,matr,items){
    if(!items.length)return;
    const mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(w,h,d),matr,items.length);
    const tmp=new THREE.Object3D();
    items.forEach((i,j)=>{tmp.position.set(i[0],i[1],i[2]);tmp.rotation.set(0,i[3]??0,0);tmp.updateMatrix();mesh.setMatrixAt(j,tmp.matrix);});
    mesh.instanceMatrix.needsUpdate=true;group.add(mesh);
  }
  function sign(texte,annee,px,py,pz,rot,w,h,acc=accent){
    const t=panneau(THREE,texte,annee,acc,style);
    const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:t}));m.position.set(px,py,pz);m.rotation.y=rot;group.add(m);return m;
  }
  function plante(x,y,z,scale=1){
    const p=new THREE.Group();p.position.set(x,y,z);p.scale.setScalar(scale);group.add(p);
    const cyl=(r,hh,a,b0,c,m)=>{const o=new THREE.Mesh(new THREE.CylinderGeometry(r,r*.8,hh,9),m);o.position.set(a,b0,c);p.add(o);return o;};
    cyl(.24,.35,0,.175,0,white);cyl(.035,.72,0,.69,0,mat('#39754e'));
    const geo=new THREE.SphereGeometry(.16,9,6);const mats=[mat('#6aab68'),mat('#37845f')];
    for(let i=0;i<7;i++){const a=i*2.399,o=new THREE.Mesh(geo,mats[i%2]);o.position.set(.19*Math.cos(a),.45+i*.085,.19*Math.sin(a));o.scale.set(1.7,.32,.72);o.rotation.set(0,a,.45);p.add(o);}
    return p;
  }
  if(style==='garage'){
    // Établi, vieux terminal, caisses et outils sur panneau perforé.
    const L=salle.largeur,P=salle.profondeur;
    const bois=mat('#765333',.05,.88),electronique=mat('#bcb7a5',.1,.8);
    b(L-1,.12,.58,0,.86,-P/2+.39,bois);
    for(const x of [-1.6,1.6])b(.11,.86,.48,x,.43,-P/2+.38,dark);
    b(.72,.60,.48,-1.05,1.20,-P/2+.39,electronique);
    b(.63,.43,.015,-1.05,1.23,-P/2+.65,dark);
    b(.52,.34,.009,-1.05,1.23,-P/2+.67,new THREE.MeshBasicMaterial({color:'#3e775e'}));
    for(let i=0;i<3;i++)b(.40-i*.045,.026,.008,-1.05,1.32-i*.08,-P/2+.679,glow);
    b(.66,.035,.28,-1.05,.95,-P/2+.76,electronique);
    for(let i=0;i<3;i++)b(.46,.13,.35,1.4,.97+i*.14,-P/2+.41,metal);
    for(let i=0;i<7;i++){
      const a=b(.045,.65,.045,-1.4+i*.45,2.1,-P/2+.13,metal);a.rotation.z=(i%2?.17:-.23);
      b(.20,.08,.07,-1.4+i*.45,2.40,-P/2+.14,metal);
    }
    sign('GARAGE DES PIONNIERS','2006',0,2.9,-P/2+.12,0,2.5,.75,'#e6b778');
    // Cold industrial suspended lamp.
    b(2.4,.10,.35,0,H-.23,-1.0,dark);b(2.25,.04,.22,0,H-.29,-1.0,glow);
  } else if(style==='retro'){
    const {rayonInterieur:ri,rayonExterieur:re}=salle;
    // Arches radiales rétro-futuristes, montants de néon et anneau lumineux du noyau.
    const items=[];
    for(let s=.38;s<spirale.arcSpirale(salle)-.50;s+=.56){
      const a=spirale.angleSpirale(salle,s), y=spirale.solEn(salle,s)-base;
      for(const r of [ri+.06,re-.08])items.push([r*Math.sin(a),y+H/2,-r*Math.cos(a),-a]);
      const r=(ri+re)/2;
      const beam=b(re-ri-.2,.09,.08,r*Math.sin(a),y+H-.14,-r*Math.cos(a),metal);beam.rotation.y=Math.PI/2-a;
    }
    inst(.04,H-.23,.06,glow,items);
    // Candy-plastic panels across the inner wall, low enough to preserve artworks.
    for(let s=.6;s<spirale.arcSpirale(salle)-.20;s+=.75){
      const a=spirale.angleSpirale(salle,s),r=ri+.08,y=spirale.solEn(salle,s)-base;
      const m=b(1.05,.16,.07,r*Math.sin(a),y+H-.45,-r*Math.cos(a),new THREE.MeshBasicMaterial({color:'#63b6fb'}));m.rotation.y=-a;
    }
  } else if(style==='digital'){
    // Bright open-office rotunda: concentric soft ring lights and botanical hanging pods.
    for(const r of [1.2,2.75,4.0]){const a=ring(r,.038,0,H-.15,0,glow);a.rotation.x=Math.PI/2;}
    for(const a of [.80,2.25,3.98,5.45]){
      const r=3.72,x=r*Math.sin(a),z=-r*Math.cos(a);b(.82,.11,.52,x,2.70,z,white);
      plante(x,2.56,z,.55);
    }
    sign('LE MONDE CONNECTÉ','2013—2026',-3.1,2.85,0,Math.PI/2,1.7,.7,'#3b9b76');
  } else if(style!=='backrooms'&&style!=='ascenseur'){
    const L=salle.largeur,P=salle.profondeur;
    if(style==='ia'){
      // White monolithic data racks, orderly columns and suspended teal circuit ribbons.
      const loc=[];for(const x of [-L/2+.18,L/2-.18])for(let z=-P/2+1;z<P/2;z+=2.8)loc.push([x,1.0,z]);
      inst(.17,1.85,.16,white,loc);
      for(const x of [-3.6,3.6]){
        b(1.15,2.36,.40,x,1.18,-P/2+.35,white);
        for(let i=0;i<6;i++)b(.86,.06,.02,x,.42+i*.31,-P/2+.57,glow);
      }
      sign('L’INTELLIGENCE AUGMENTÉE','2026—2028',-3.7,2.8,-P/2+.12,0,3,.75,'#139b92');
      sign('AUTONOMIE / RISQUE','SYSTÈMES',3.7,2.8,-P/2+.12,0,3,.75,'#139b92');
    } else if(style==='clones'){
      // Industrial gantry frames; pipework, warning chevrons and bright fusion core trim.
      const ribs=[];for(let z=-P/2+.6;z<P/2;z+=2.4){ribs.push([-L/2+.17,H/2,z],[L/2-.17,H/2,z]);b(L-.36,.16,.13,0,H-.29,z,metal);}
      inst(.13,H-.40,.15,metal,ribs);
      for(const x of [-L/2+.28,L/2-.28]){b(.18,.18,P-.6,x,H-.54,0,mat('#c07a42',.50));b(.13,.13,P-.6,x,H-.82,0,dark);}
      sign('CLONAGE / FUSION','2029—2033',-3.7,1.85,-P/2+.12,0,3.1,1.95,'#edaa65');
      sign('ZONE INDUSTRIELLE','ACCÈS CONTRÔLÉ',3.7,1.85,-P/2+.12,0,3.1,1.95,'#edaa65');
    } else if(style==='conflit'){
      // Split war archive; intentionally mismatched factions and broken strips.
      sign('PRO-CLONES','2036 / SIGNAL A',-3.7,1.85,-P/2+.12,0,3.1,2.0,'#72bfff');
      sign('ANTI-CLONES','2036 / SIGNAL B',3.7,1.85,-P/2+.12,0,3.1,2.0,'#ff6767');
      const blue=new THREE.MeshBasicMaterial({color:'#6dafff'}),red=new THREE.MeshBasicMaterial({color:'#ef6767'});
      for(let i=0;i<9;i++){const z=-P/2+.7+i*(P-1.4)/9;b(.05,.07,.55,-L/2+.27,H-.46,z,blue);if(i%3!==1)b(.05,.07,.55,L/2-.27,H-.46,z,red);}
    } else if(style==='mars'){
      // Greenhouse dome ribs across the ceiling, vertical hydroponic beds and Mars views.
      for(let z=-P/2+.6;z<P/2;z+=3.0){
        const points=[];for(let i=0;i<=18;i++){const t=i*Math.PI/18;points.push(new THREE.Vector3(Math.cos(t)*(L/2-.23),H-.65+Math.sin(t)*.49,z));}
        const arc=new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),18,.035,6,false),metal);group.add(arc);
      }
      const vue=atlasVue(THREE,'mars');
      for(const x of [-3.8,3.8]){
        b(3.35,1.75,.10,x,1.9,-P/2+.13,metal);
        const m=new THREE.Mesh(new THREE.PlaneGeometry(3.17,1.58),new THREE.MeshBasicMaterial({map:vue}));m.position.set(x,1.9,-P/2+.20);group.add(m);
      }
      for(const x of [-L/2+.47,L/2-.47])for(const z of [-P/2+1,P/2-1])plante(x,.12,z,.95);
    } else if(style==='retour'){
      // Spacecraft hull: armored ribs, cold control panels, a view on distant stars.
      const ribs=[];for(let z=-P/2+.8;z<P/2;z+=2.55){ribs.push([-L/2+.22,1.95,z],[L/2-.22,1.95,z]);b(L-.65,.18,.16,0,H-.28,z,metal);}
      inst(.22,3.42,.18,metal,ribs);
      const vue=atlasVue(THREE,'espace');
      for(const [x,rot] of [[-L/2+.19,Math.PI/2],[L/2-.19,-Math.PI/2]]){
        const p=new THREE.Group();p.position.set(x,2.0,-2.5);p.rotation.y=rot;group.add(p);
        const frame=ring(.82,.075,0,0,0,metal,p);
        const glass=new THREE.Mesh(new THREE.CircleGeometry(.77,32),new THREE.MeshBasicMaterial({map:vue}));glass.position.z=.01;p.add(glass);
      }
      sign('MISSION DE RETOUR','2045—2046',3.5,2.7,P/2-.12,Math.PI,2.5,.8,'#85caff');
    }
  }
  ajouter(group);
}
