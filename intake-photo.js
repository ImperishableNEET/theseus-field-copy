// A contact print from before the water covered the intake apron.
let intakePrint, intakePrintMaterial;
function intakePhotoCanvas(){
 if(intakePrint)return intakePrint;
 const canvas=document.createElement('canvas');
 canvas.width=480;canvas.height=336;
 const ctx=canvas.getContext('2d');
 let state=192318;
 const random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296};
 function polygon(color,points){
  ctx.fillStyle=color;
  ctx.beginPath();
  points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
  ctx.closePath();
  ctx.fill();
 }
 function stroke(color,width,points){
  ctx.strokeStyle=color;ctx.lineWidth=width;
  ctx.beginPath();
  points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
  ctx.stroke();
 }
 function ramp(top,bottom,y,height){
  const gradient=ctx.createLinearGradient(0,y,0,y+height);
  gradient.addColorStop(0,top);gradient.addColorStop(1,bottom);
  return gradient;
 }
 function stone(x,y,w,h,n){
  const grays=['#858481','#767571','#94928d','#686764','#807e79'];
  polygon(grays[n%5],[[x+2,y],[x+w-2,y-1],[x+w,y+h-3],[x+w-3,y+h],[x,y+h-1]]);
  stroke('#aaa8a0',.8,[[x+3,y+1],[x+w-4,y+1]]);
  for(let i=0;i<6;i++){
   ctx.fillStyle=i%2?'#a09e94':'#66655f';ctx.globalAlpha=.42;
   ctx.fillRect(x+3+random()*(w-8),y+2+random()*(h-5),1+random()*4,1);
  }
  ctx.globalAlpha=1;
 }

 polygon('#ccc6b8',[[2,1],[459,2],[477,8],[479,331],[474,334],[5,335],[1,329]]);
 ctx.fillStyle='#ded9c9';ctx.fillRect(4,4,471,327);
 ctx.save();
 ctx.beginPath();ctx.rect(13,12,454,306);ctx.clip();

 ctx.fillStyle=ramp('#b4b4b2','#d8d7d3',12,130);ctx.fillRect(13,12,454,139);
 for(let i=0;i<67;i++){
  const y=109+random()*42;
  stroke('#c0bfbb',.45,[[13,y],[467,y+random()*4]]);
 }
 polygon('#9e9e9a',[[13,127],[60,112],[115,108],[166,115],[216,106],[260,115],[312,114],[346,104],[378,113],[412,109],[467,121],[467,174],[13,179]]);
 // Bare trees on the opposite bank, kept soft by the long exposure.
 for(let i=0;i<120;i++){
  const x=14+i*3.83,y=148+Math.sin(i*.17)*5+random()*8;
  const h=6+random()*31;
  stroke(i%6?'#888884':'#72736f',.42+random(),[[x,y],[x+(random()-.5)*9,y-h]]);
  stroke('#92928d',.5,[[x,y-h*.32],[x-3-random()*5,y-h*.75]]);
 }

 ctx.fillStyle=ramp('#a09f9b','#696a68',147,174);ctx.fillRect(13,149,454,170);
 for(let i=0;i<360;i++){
  const x=14+random()*453,y=150+random()*169;
  const length=2+random()*31*(y-135)/185;
  ctx.globalAlpha=.12+random()*.23;
  stroke(i%3?'#c1c0ba':'#343734',.45+random()*.6,[[x,y],[x+length,y]]);
 }
 ctx.globalAlpha=1;

 // Long gabled boathouse, square vent stack and the open slip underneath.
 polygon('#5b5a55',[[253,118],[408,125],[423,169],[259,164]]);
 polygon('#4b4b46',[[408,128],[445,117],[461,152],[421,170]]);
 polygon('#494944',[[244,125],[256,99],[422,103],[415,134]]);
 polygon('#333430',[[415,134],[422,103],[446,114],[471,141],[424,147]]);
 stroke('#82807a',2,[[248,123],[257,99],[422,103],[446,114],[466,136]]);
 for(let i=0;i<33;i++){
  const x=258+i*4.8;
  stroke(i%2?'#65635e':'#373834',.7,[[x,102],[x-9,125+i*.23]]);
 }
 polygon('#66635e',[[280,107],[281,82],[296,83],[296,109]]);
 polygon('#4c4b46',[[296,83],[301,87],[300,108],[296,109]]);
 polygon('#484743',[[279,81],[297,82],[302,86],[280,85]]);
 polygon('#242624',[[318,128],[359,131],[365,165],[317,164]]);
 polygon('#77756d',[[263,127],[312,129],[312,159],[263,158]]);
 polygon('#6d6c65',[[365,132],[410,135],[419,167],[368,165]]);
 for(let i=0;i<13;i++){
  const a=263+i*3.8,b=367+i*3.4;
  stroke('#4d4d47',.62,[[a,128],[a,158]]);
  stroke('#494944',.62,[[b,134],[b+3,166]]);
 }
 stroke('#373934',2.2,[[260,160],[310,161],[317,164],[367,167],[421,170]]);
 for(const [x,y] of [[264,164],[305,166],[365,170],[417,173]]){
  stroke('#555650',1.7,[[x,y-7],[x+2,y+8]]);
 }

 // Near bank gravel widens into the uncovered intake apron.
 const bank=[[13,181],[31,168],[71,152],[121,157],[160,168],[219,176],[251,196],[284,227],[317,247],[335,269],[390,292],[420,318],[13,318]];
 polygon('#555650',bank.map(([x,y])=>[x,y+5]));
 polygon(ramp('#81817a','#a4a298',151,167),bank);
 ctx.save();
 ctx.beginPath();
 bank.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
 ctx.closePath();ctx.clip();
 polygon('#6c6e66',[[13,175],[64,161],[136,171],[195,180],[160,201],[106,213],[71,249],[13,272]]);
 polygon('#aaa79b',[[154,209],[185,226],[224,248],[290,278],[398,318],[286,318],[197,288],[151,254],[127,234]]);
 for(let i=0;i<2500;i++){
  const x=13+random()*402,y=153+random()*165;
  const r=.35+random()*1.55*(y-120)/160;
  ctx.globalAlpha=.22+random()*.28;
  stroke(i%2?'#d1cdc0':'#444740',.38+random()*.65,[[x,y],[x+r,y-r*.17]]);
 }
 ctx.globalAlpha=1;
 ctx.restore();

 // Dark iron opening, two wet courses and a pale projecting limestone lintel.
 polygon('#66665f',[[79,179],[222,168],[250,183],[244,227],[77,235]]);
 polygon('#8a8880',[[76,180],[222,170],[223,219],[75,230]]);
 polygon('#565750',[[222,170],[250,181],[248,214],[223,220]]);
 stone(77,191,24,17,2);stone(103,189,26,18,0);stone(132,188,24,17,3);
 stone(196,184,26,18,2);stone(234,186,13,13,1);
 stone(76,211,36,17,0);stone(113,208,43,17,1);
 stone(193,204,30,16,4);stone(225,202,21,13,3);
 polygon('#2c2e2b',[[154,185],[196,182],[198,221],[153,224]]);
 polygon('#575952',[[154,186],[161,186],[160,221],[153,223]]);
 polygon('#3d3f39',[[162,188],[192,186],[193,220],[160,222]]);
 stroke('#77776b',1,[[164,189],[191,187],[192,217]]);
 stroke('#232622',2,[[165,196],[190,195]]);
 stroke('#272a26',1.9,[[164,213],[191,211]]);
 ctx.strokeStyle='#b0a898';ctx.lineWidth=1.25;
 ctx.beginPath();ctx.ellipse(177,202,4.6,4.2,-.08,0,Math.PI*2);ctx.stroke();
 stroke('#b0a898',.85,[[173,202],[181,201.5]]);
 stroke('#b0a898',.85,[[177,198],[178,205]]);
 polygon('#bcb9ad',[[72,181],[223,167],[254,177],[103,193]]);
 polygon('#dedacf',[[73,180],[224,166],[253,175],[103,190]]);
 polygon('#a09f94',[[72,181],[103,190],[254,175],[253,181],[103,196],[72,187]]);
 stroke('#65635b',1.2,[[72,187],[102,196],[151,191],[153,187],[198,183],[198,186],[253,181]]);
 polygon('#d3cfc0',[[148,223],[198,219],[211,225],[156,230]]);
 polygon('#77776d',[[156,230],[211,225],[211,228],[156,233]]);

 // A level staff at the gravel turn and the exposed side of the dock.
 polygon('#383b36',[[278,247],[283,247],[282,199],[277,199]]);
 polygon('#c6c3b5',[[279,201],[281,200],[282,239],[280,239]]);
 for(let i=0;i<8;i++)stroke('#54554e',.7,[[279,205+i*4],[281.5,205+i*4]]);
 polygon('#55564d',[[305,251],[326,242],[436,270],[417,283]]);
 polygon('#838075',[[305,248],[326,240],[436,269],[413,278]]);
 for(let i=1;i<16;i++){
  const t=i/16,dx=108*t;
  stroke('#4e5149',.75,[[305+dx,248+30*t],[326+110*t,240+29*t]]);
 }
 stroke('#454943',2.5,[[420,276],[422,296]]);
 stroke('#4f514a',2.1,[[361,264],[362,275]]);

 for(let i=0;i<105;i++){
  const x=14+random()*64,y=217+random()*102;
  const h=3+random()*15;
  stroke(i%3?'#55594f':'#a4a596',.4+random()*.75,[[x,y],[x+(random()-.5)*h,y-h]]);
 }
 const vignette=ctx.createRadialGradient(237,158,95,237,158,261);
 vignette.addColorStop(0,'rgba(37,36,34,0)');
 vignette.addColorStop(1,'rgba(37,36,34,.45)');
 ctx.fillStyle=vignette;ctx.fillRect(13,12,454,306);

 // Silver grain in the emulsion stays fixed on the print.
 const raster=ctx.getImageData(13,12,454,306);
 for(let i=0;i<raster.data.length;i+=4){
  const value=(random()+random()-1)*17;
  for(let c=0;c<3;c++)raster.data[i+c]+=value;
 }
 ctx.putImageData(raster,13,12);
 ctx.restore();

 for(let i=0;i<1250;i++){
  const x=random()*480,y=random()*336;
  if(x>13&&x<467&&y>12&&y<318)continue;
  ctx.fillStyle=i%2?'#c4beac':'#ebe6d7';
  ctx.fillRect(x,y,.7+random()*1.35,.5);
 }
 stroke('#b7b1a1',1.15,[[411,331],[451,327],[474,326]]);
 stroke('#b0aa99',.8,[[458,3],[467,7],[475,9]]);
 intakePrint=canvas;
 return canvas;
}
function makeIntakePhotoProp(){
 if(!intakePrintMaterial){
  const texture=new THREE.CanvasTexture(intakePhotoCanvas());
  texture.colorSpace=THREE.SRGBColorSpace;
  intakePrintMaterial=new THREE.MeshBasicMaterial({map:texture,side:THREE.DoubleSide});
 }
 return new THREE.Mesh(geo('intake contact print',()=>new THREE.PlaneGeometry(.27,.189)),intakePrintMaterial);
}
