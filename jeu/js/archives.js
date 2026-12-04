// Affiches originales, générées localement. Pas d'images externes ni de ressources réseau.
export function textureArchive(THREE, oeuvre) {
  const canvas = document.createElement('canvas');
  canvas.width = 768; canvas.height = 512;
  const c = canvas.getContext('2d');
  const W=768,H=512, accent=oeuvre.couleur ?? '#67f6ce';
  c.fillStyle='#0a1422'; c.fillRect(0,0,W,H);
  const grad=c.createLinearGradient(0,0,W,H);
  grad.addColorStop(0,'#1e2c40'); grad.addColorStop(1,'#080e19');
  c.fillStyle=grad;c.fillRect(0,0,W,H);
  c.strokeStyle=accent;c.globalAlpha=.13;c.lineWidth=1;
  for(let x=0;x<=W;x+=40){c.beginPath();c.moveTo(x,0);c.lineTo(x,H);c.stroke();}
  for(let y=0;y<=H;y+=40){c.beginPath();c.moveTo(0,y);c.lineTo(W,y);c.stroke();}
  c.globalAlpha=1;
  c.fillStyle=accent;c.fillRect(0,0,9,H);
  c.font='600 17px monospace';c.textAlign='left'; c.fillText('ARCHIVE // CHRONOLOGIE FICTIVE',32,35);
  c.globalAlpha=.75;c.textAlign='right';c.fillText(String(oeuvre.annee),W-30,35);c.globalAlpha=1;
  c.save();
  c.translate(W/2,195);c.strokeStyle=accent;c.fillStyle=accent;c.lineWidth=5;c.lineCap='round';c.lineJoin='round';
  function line(points){c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.stroke();}
  function circle(x,y,r,fill=false){c.beginPath();c.arc(x,y,r,0,Math.PI*2);fill?c.fill():c.stroke();}
  function ellipse(x,y,rx,ry,angle=0){c.beginPath();c.ellipse(x,y,rx,ry,angle,0,Math.PI*2);c.stroke();}
  function human(x){circle(x,-45,22);line([[x,-21],[x,44],[x-24,85]]);line([[x,44],[x+24,85]]);line([[x-40,13],[x,0],[x+40,13]]);}
  switch(oeuvre.visuel){
    case 'finance':
      line([[-115,74],[-115,-78]]);line([[-115,74],[125,74]]);
      line([[-95,46],[-50,4],[-14,21],[38,-37],[74,-17],[120,-82]]);circle(120,-82,8,true);break;
    case 'agent':
    case 'reseau': {
      const nodes=Array.from({length:7},(_,i)=>[100*Math.cos(i*2*Math.PI/7),78*Math.sin(i*2*Math.PI/7)]);
      for(const p of nodes){line([[0,0],p]);circle(...p,13);}
      circle(0,0,40);c.fillRect(-18,-18,36,36);break;}
    case 'medecine':
      for(let i=0;i<7;i++){const y=-87+i*29, x=55*Math.sin(i*.8);line([[x,y],[-x,y]]);}
      c.beginPath(); c.moveTo(0,-95);c.bezierCurveTo(120,-30,-120,25,0,95);c.stroke();
      c.beginPath(); c.moveTo(0,-95);c.bezierCurveTo(-120,-30,120,25,0,95);c.stroke();break;
    case 'clone':human(-63);human(63);line([[-22,-90],[22,-90]]);line([[-22,95],[22,95]]);break;
    case 'balance':
      line([[0,-87],[0,78],[-62,78],[62,78]]);line([[-100,-40],[100,-40]]);
      for(const x of [-95,95])line([[x,-40],[x-38,28],[x+38,28],[x,-40]]);break;
    case 'fusion':
      circle(0,0,28,true);ellipse(0,0,116,48,0);ellipse(0,0,116,48,Math.PI/3);ellipse(0,0,116,48,-Math.PI/3);break;
    case 'pro':case 'anti':
      human(-68);human(68);line([[0,-90],[0,90]]);c.font='bold 46px monospace';c.textAlign='center';c.fillText(oeuvre.visuel==='pro'?'+':'−',0,10);break;
    case 'signal':
      line([[-140,0],[-100,0],[-84,-40],[-63,58],[-40,-65],[-20,18],[0,0],[25,0],[40,-18],[60,36],[72,-19],[90,0],[140,0]]);
      c.globalAlpha=.45;for(let i=0;i<8;i++)c.fillRect(-140, -90+i*23, 280, 5);c.globalAlpha=1;break;
    case 'mars':
      circle(0,-2,92);ellipse(0,-2,92,32);ellipse(0,-2,33,92);circle(149,-68,12,true);break;
    case 'enfant':human(0);circle(0,0,114);break;
    case 'plante':
      line([[0,80],[0,-72]]);ellipse(-37,-28,43,20,-.6);ellipse(37,-60,43,20,.55);ellipse(35,21,43,20,-.4);break;
    case 'vaisseau':
      line([[0,-102],[42,-20],[28,50],[0,32],[-28,50],[-42,-20],[0,-102]]);
      circle(0,-35,16);line([[-20,62],[-38,95]]);line([[0,63],[0,110]]);line([[20,62],[38,95]]);break;
    case 'surf':
      c.beginPath();c.moveTo(-145,50);c.bezierCurveTo(-80,-100,33,-100,64,15);c.bezierCurveTo(87,58,125,35,145,5);c.stroke();ellipse(40,-29,66,9,.35);break;
    case 'terre':
      // Un emplacement vide : l'absence est montrée sans trancher la cause.
      c.setLineDash([12,10]);circle(0,0,92);c.setLineDash([]);
      line([[-126,0],[-104,0]]);line([[104,0],[126,0]]);line([[0,-126],[0,-104]]);line([[0,104],[0,126]]);
      c.font='bold 20px monospace';c.textAlign='center';c.fillText('NO SIGNAL',0,7);break;
    default:circle(0,0,80);
  }
  c.restore();
  c.fillStyle='#0a1320';c.fillRect(12,323,W-12,189);
  c.fillStyle=accent;c.font='bold 21px monospace';c.textAlign='left';c.fillText(String(oeuvre.annee),32,354);
  c.fillStyle='#f6fafc';c.font='bold 35px system-ui, sans-serif';
  const mots=oeuvre.titre.split(' '), lignes=[];let ligne='';
  for(const mot of mots){const essai=ligne?ligne+' '+mot:mot;if(c.measureText(essai).width>W-64 && ligne){lignes.push(ligne);ligne=mot;}else ligne=essai;}
  if(ligne)lignes.push(ligne);
  lignes.slice(0,3).forEach((l,i)=>c.fillText(l,32,396+i*38));
  c.strokeStyle=accent;c.lineWidth=2;c.strokeRect(12,12,W-24,H-24);
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;return texture;
}
