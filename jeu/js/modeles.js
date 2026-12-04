// Maquettes originales créées à partir de primitives ; aucun logo, asset commercial
// ni interface propriétaire copiée. Dimensions volontairement adaptées au musée.
export function modeleHistorique(THREE, type){
  const g=new THREE.Group();
  const mat=(color,metalness=.1,roughness=.45)=>new THREE.MeshStandardMaterial({color,metalness,roughness});
  const noir=mat('#20252a',.35), argent=mat('#aebac7',.65,.3), blanc=mat('#e9e9dc',.2), or=mat('#e1b34d',.5), roues=mat('#222831',.2), bleu=mat('#456578',.3);
  const led=c=>new THREE.MeshBasicMaterial({color:c});
  const mesh=(geo,m,x=0,y=0,z=0,parent=g)=>{const a=new THREE.Mesh(geo,m);a.position.set(x,y,z);parent.add(a);return a;};
  const b=(w,h,d,x,y,z,m,p=g)=>mesh(new THREE.BoxGeometry(w,h,d),m,x,y,z,p);
  const sphere=(r,x,y,z,m,p=g)=>mesh(new THREE.SphereGeometry(r,20,12),m,x,y,z,p);
  const cyl=(r,h,x,y,z,m,p=g,n=16)=>mesh(new THREE.CylinderGeometry(r,r,h,n),m,x,y,z,p);
  const bar=(start,end,r,m,p=g)=>{const a=new THREE.Vector3(...start),z=new THREE.Vector3(...end),v=z.clone().sub(a);const m1=cyl(r,v.length(),...a.clone().add(z).multiplyScalar(.5).toArray(),m,p,8);m1.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),v.normalize());return m1;};
  const ring=(r,t,x,y,z,m,p=g)=>mesh(new THREE.TorusGeometry(r,t,8,36),m,x,y,z,p);
  if(type==='smartphone'){
    b(.59,1.04,.115,0,0,0,argent);
    b(.56,1.015,.035,0,0,.06,noir);
    b(.50,.75,.014,0,.035,.086,led('#182243'));
    // Interface inventée : disques colorés et points lumineux, pas de capture d'écran.
    for(let i=0;i<4;i++)for(let j=0;j<3;j++){
      const c=['#5fdbbe','#b99cf4','#f2bd6d','#7eaaff'][(i+j)%4];
      b(.098,.085,.008,-.15+j*.15,.27-i*.145,.10,led(c));
    }
    b(.15,.024,.012,0,.448,.09,argent);
    b(.095,.045,.009,0,-.445,.091,argent);
    b(.035,.18,.04,.301,.17,0,argent);
    b(.11,.12,.02,-.20,.38,-.066,noir);
  } else if(type==='pluton'){
    const terre=mat('#a88d75',0,.95);
    const planete=sphere(.40,0,.0,0,terre);
    // Reliefs stylisés, légers et indépendants de tout cliché NASA.
    const creme=mat('#d3bda1',0,.98),ocre=mat('#775d56',0,.95);
    for(let i=0;i<18;i++){
      const a=i*2.39996, h=1-2*(i+.5)/18,r=Math.sqrt(1-h*h),p=sphere(.075,.385*r*Math.cos(a),.385*h,.385*r*Math.sin(a),i%3?creme:ocre);
      p.scale.set(1,.4,.8);p.lookAt(0,0,0);
    }
    const r=ring(.56,.012,0,0,0,argent);r.rotation.x=Math.PI/2+.24;
    sphere(.095,.52,.06,.05,mat('#a8a2a3',0,.8));
  } else if(type==='tram'){
    b(1.37,.40,.48,0,0,0,mat('#87c0b9',.22));
    b(1.35,.10,.46,0,.23,0,argent);
    for(const z of [-.25,.25])for(let i=0;i<6;i++)b(.16,.18,.017,-.53+i*.21,.055,z,led('#273e50'));
    for(const x of [-.48,.48])for(const z of [-.235,.235]){const r=cyl(.1,.085,x,-.22,z,roues);r.rotation.x=Math.PI/2;}
    for(const x of [-.60,.60])b(.04,.18,.33,x,.05,0,bleu);
    for(const z of [-.15,.15])b(.035,.045,.07,.698,-.12,z,led('#fff1aa'));
    bar([-.13,.27,0],[.12,.52,0],.025,argent);bar([.12,.52,0],[-.13,.77,0],.025,argent);
    b(.38,.025,.13,-.13,.77,0,argent);
  } else if(type==='rover'){
    b(.83,.27,.54,0,0,0,blanc);
    b(.36,.14,.42,-.19,.17,0,or);
    for(const x of [-.42,0,.42])for(const z of [-.39,.39]){
      const w=cyl(.17,.14,x,-.13,z,roues);w.rotation.x=Math.PI/2;
      for(let j=0;j<8;j++){const a=j*Math.PI/4;const grip=b(.055,.032,.16,x+.167*Math.cos(a),-.13+.167*Math.sin(a),z,argent);grip.rotation.z=a;}
      bar([x*.78,0,z*.55],[x,-.13,z],.035,argent);
    }
    bar([.20,.16,0],[.20,.62,0],.05,argent);
    b(.28,.18,.20,.20,.65,0,blanc);b(.21,.105,.02,.20,.65,.108,noir);
    const dish=ring(.15,.025,-.23,.29,.12,blanc);dish.rotation.x=Math.PI/4;
  } else if(type==='philae'){
    b(.52,.38,.48,0,.07,0,or);
    b(.47,.035,.46,0,.28,0,bleu);
    for(let i=0;i<3;i++){const a=i*2*Math.PI/3,px=.55*Math.cos(a),pz=.55*Math.sin(a);
      bar([.19*Math.cos(a),-.09,.19*Math.sin(a)],[px,-.32,pz],.045,argent);
      cyl(.10,.04,px,-.33,pz,noir);
    }
    bar([.1,.29,0],[.15,.59,.1],.023,argent);sphere(.09,.15,.59,.1,blanc);
  } else if(type==='console'){
    b(.98,.54,.11,0,0,0,noir);b(.71,.46,.02,0,0,.071,led('#253e50'));
    b(.16,.54,.13,-.58,0,0,mat('#71a9b5'));b(.16,.54,.13,.58,0,0,mat('#df975f'));
    for(const x of [-.58,.58]){const j=cyl(.055,.025,x,.11,.08,noir);j.rotation.x=Math.PI/2;for(let i=0;i<3;i++){const p=cyl(.024,.014,x-.045+i*.045,-.10,.086,argent);p.rotation.x=Math.PI/2;}}
    // Graphismes abstraits d'origine.
    b(.18,.06,.008,-.10,.09,.09,led('#87daba'));b(.32,.08,.008,.0,-.07,.09,led('#f7b76b'));
  } else if(type==='trounoir'){
    const centre=sphere(.29,0,0,0,new THREE.MeshBasicMaterial({color:'#05070a'}));
    for(let i=0;i<5;i++){const r=ring(.35+i*.047,.018,0,0,0,led(['#fff1c1','#ffbd5b','#f17b43','#ac4c3b','#76304b'][i]));r.rotation.x=.37;}
    const r=ring(.65,.009,0,0,0,argent);r.rotation.set(.37,0,0);
  } else if(type==='virus'){
    sphere(.31,0,0,0,mat('#749287',0,.85));
    const sp=mat('#d48b63',.1,.5);
    for(let i=0;i<22;i++){const a=i*2.39996, h=1-2*(i+.5)/22,r=Math.sqrt(1-h*h),v=new THREE.Vector3(r*Math.cos(a),h,r*Math.sin(a));const p=v.clone().multiplyScalar(.43);bar(v.clone().multiplyScalar(.28).toArray(),p.toArray(),.028,sp);sphere(.058,...p.toArray(),sp);}
  } else if(type==='webb'){
    const mirror=new THREE.Group();mirror.rotation.x=.1;g.add(mirror);
    const centers=[];
    for(let q=-2;q<=2;q++)for(let r=-2;r<=2;r++)if(Math.abs(q+r)<=2&&!(q===0&&r===0))centers.push([q,r]);
    centers.forEach(([q,r])=>{const h=cyl(.137,.055,.228*q+.114*r,.20*r,.09,or,mirror,6);h.rotation.x=Math.PI/2;});
    for(let i=0;i<4;i++){const plane=b(1.25-i*.07,.027,.69-i*.04,0,-.55+i*.04,-.11,argent);plane.rotation.z=.10;}
    bar([0,-.52,0],[0,.0,.08],.04,argent);
    bar([-.46,-.48,-.10],[0,.03,.45],.018,argent);bar([.46,-.48,-.10],[0,.03,.45],.018,argent);
  } else if(type==='terminal'){
    b(.86,.64,.15,0,.15,0,noir);b(.76,.52,.018,0,.15,.089,led('#10262e'));
    for(let i=0;i<5;i++)b(.50-i*.05,.032,.008,-.06,.31-i*.073,.102,led(i%2?'#8facc5':'#63e1c4'));
    b(.13,.25,.13,0,-.29,0,argent);b(.56,.06,.32,0,-.43,0,argent);
    b(.66,.042,.27,0,-.42,.39,noir);for(let i=0;i<4;i++)b(.53,.012,.025,0,-.39,.30+i*.045,argent);
  } else {
    b(.6,.5,.5,0,0,0,argent);
  }
  return g;
}

export function textureCartel(THREE, oeuvre){
  const c=document.createElement('canvas');c.width=640;c.height=400;
  const x=c.getContext('2d');x.fillStyle='#101c2a';x.fillRect(0,0,640,400);x.strokeStyle='#8cd3c0';x.lineWidth=4;x.strokeRect(12,12,616,376);
  x.font='600 25px monospace';x.fillStyle='#8cd3c0';x.fillText('MAQUETTE 3D / ARCHIVE',30,52);x.font='bold 80px system-ui';x.fillText(oeuvre.annee,28,150);
  x.font='bold 38px system-ui';x.fillStyle='#f4f4ef';
  let l='',rows=[];for(const w of oeuvre.titre.split(' ')){const t=l?l+' '+w:w;if(x.measureText(t).width>570&&l){rows.push(l);l=w;}else l=t;}if(l)rows.push(l);rows.slice(0,3).forEach((t,i)=>x.fillText(t,30,215+i*43));
  x.font='22px system-ui';x.fillStyle='#abc0c8';x.fillText('Objet exposé sur le socle voisin',30,365);
  const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;return tex;
}
