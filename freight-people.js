'use strict';
const freightWorkerRegistry=new WeakMap(),freightParts=new Map();
const freightPaint=new THREE.MeshLambertMaterial({vertexColors:true,flatShading:true});
const octagonal=[[0,1],[.73,.79],[1,0],[.73,-.79],[0,-1],[-.73,-.79],[-1,0],[-.73,.79]];
const rectangular=[[-1,1],[1,1],[1,-1],[-1,-1]];
function freightPart(parent,key,draw){
 let geometry=freightParts.get(key);
 if(!geometry){
  const points=[],colors=[],indices=[],vertices=new Map(),paint=new THREE.Color();
  function vertex(p,color){
   const k=p.join('/')+'/'+color;
   if(vertices.has(k))return vertices.get(k);
   const n=points.length/3;vertices.set(k,n);points.push(...p);
   paint.setHex(color);colors.push(paint.r,paint.g,paint.b);
   return n;
  }
  function face(points,color){
   const vertices=points.map(p=>vertex(p,color));
   for(let i=1;i<vertices.length-1;i++)indices.push(vertices[0],vertices[i],vertices[i+1]);
  }
  function rings(rows,shape=octagonal){
   const loops=rows.map(([y,w,d,_,cx=0,cz=0])=>shape.map(([x,z])=>[cx+x*w,y,cz+z*d]));
   for(let j=0;j<loops.length-1;j++)for(let i=0;i<shape.length;i++){
    const n=(i+1)%shape.length,tint=rows[j][3];
    face([loops[j][i],loops[j][n],loops[j+1][n],loops[j+1][i]],Array.isArray(tint)?tint[i%tint.length]:tint);
   }
   const cap=row=>Array.isArray(row[3])?row[3][0]:row[3];
   face([...loops[0]].reverse(),cap(rows[0]));
   face(loops.at(-1),cap(rows.at(-1)));
  }
  function block(x,y,z,w,h,d,color){
   rings([[y-h/2,w/2,d/2,color,x,z],[y+h/2,w/2,d/2,color,x,z]],rectangular);
  }
  draw({face,rings,block});
  geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.setIndex(indices);geometry.computeVertexNormals();geometry.computeBoundingSphere();
  freightParts.set(key,geometry);
 }
 parent.add(new THREE.Mesh(geometry,freightPaint));
}
function buildFreightWorker(figure,coat,skin,hat,job,{register=true}={}){
 const asa=job==='foreman',key=job+'/';
 const leather=asa?0x4a382c:0x583928,cloth=asa?0x87835d:0xa16a48;
 const shade=asa?0x986950:0x754e3d,light=asa?0xc59471:0xad7b5c;
 const body=group(0,.73,0,figure),head=group(0,asa?.74:.77,0,body);
 const legs=[],knees=[],arms=[],elbows=[];
 freightPart(body,key+'torso',({rings,face,block})=>{
  rings([[-.12,.24,.15,0x4b493c],[.028,.29,.19,coat],[.37,.32,.18,coat],[.57,.35,.16,cloth],[.64,.19,.13,cloth]]);
  rings([[.61,.092,.086,shade],[.78,.090,.084,skin]]);
  if(asa){
   // Heavier hide crosses the belt and falls into two cut apron corners.
   face([[-.26,-.16,.174],[.27,-.16,.174],[.25,.47,.163],[-.22,.47,.163]],0x76624a);
   face([[-.28,.02,.198],[.29,.02,.198],[.29,.10,.205],[-.28,.10,.205]],leather);
   block(0,.065,.219,.108,.082,.040,0xb58b5b);
   face([[-.19,.27,.179],[.075,.27,.183],[.101,.39,.180],[-.17,.39,.179]],0x8f7253);
   for(const side of [-1,1])block(side*.16,.47,.175,.049,.052,.044,0xb1996c);
  }else{
   // Twin freight straps continue over the shoulders and down the back.
   for(const side of [-1,1]){
    const x=side*.205;
    face([[x-.044,.06,.184],[x+.044,.06,.184],[x+.075,.59,.163],[x-.015,.59,.163]],leather);
    face([[x+.044,.06,-.191],[x-.044,.06,-.191],[x-.015,.59,-.172],[x+.075,.59,-.172]],leather);
    face([[x-.015,.603,.161],[x+.075,.603,.161],[x+.075,.603,-.164],[x-.015,.603,-.164]],0x79533b);
    block(x,.31,.202,.094,.068,.036,0xbf9c63);
   }
   face([[-.23,.54,.171],[.22,.54,.171],[.145,.65,.108],[-.14,.65,.108]],0xd0ae79);
   block(.23,.105,-.13,.145,.22,.19,0x67664b);
  }
 });
 freightPart(head,key+'head',({rings,face,block})=>{
  const jaw=asa?.132:.095;
  const front=[light,skin,shade,shade,shade,shade,skin,light];
  rings([[-.105,jaw,.113,shade,0,.035],[-.058,.164,.137,front],[.040,.185,.156,front],
   [.145,.175,.144,skin],[.208,.127,.118,skin]]);
  const nose=asa?.041:.030;
  face([[-nose,.023,.145],[nose,.023,.145],[.014,.043,.209],[0,.090,.159]],light);
  face([[nose,.023,.145],[-nose,.023,.145],[.014,.043,.209]],shade);
  block(0,-.039,.151,asa?.091:.072,.018,.015,0x624137);
  for(const side of [-1,1]){
   const x=side*.073;
   face([[x-.036,.081,.151],[x+.034,.078,.151],[x+.027,.121,.147],[x-.03,.118,.147]],asa?0x655245:0x514135);
   block(x,.067,.155,.045,.022,.018,0x4a372f);
   block(x+side*.007,.069,.165,.012,.013,.008,0xcfb594);
   block(side*.163,.040,-.015,.058,.083,.066,skin);
   if(!asa)block(side*.182,-.005,.010,.023,.039,.035,0xc6ae73);
  }
  if(asa){
   // A pressed visor and a pale sweep at the temples give Asa the lower silhouette.
   rings([[.127,.219,.185,0x665a48,0,.025],[.163,.233,.203,hat,0,.036],
    [.179,.195,.177,hat,-.021,.012],[.255,.165,.137,0x746753,-.023,-.020]]);
   block(-.12,.157,.158,.061,.037,.045,0xb3a277);
   for(const side of [-1,1])block(side*.168,.107,-.012,.04,.065,.138,0xa89a7f);
  }else{
   // Edda's tied kerchief narrows at the cheek and folds into a knot behind.
   rings([[.098,.191,.153,0x77442f,0,-.023],[.163,.191,.172,hat,0,-.020],
    [.230,.145,.146,0xb79252,-.017,-.034],[.275,.098,.11,0xb79252,-.032,-.045]]);
   block(.092,.075,-.164,.128,.111,.123,0x8f5936);
   face([[.063,.058,-.201],[.119,-.038,-.212],[.175,.004,-.181],[.133,.086,-.181]],0xb18755);
   face([[.133,.086,-.177],[.175,.004,-.177],[.12,-.038,-.208],[.063,.058,-.197]],0x885431);
  }
 });
 for(const side of [-1,1]){
  const leg=group(side*(asa?.157:.139),.72,0,figure),knee=group(0,-.31,0,leg);
  const arm=group(side*(asa?.33:.325),.54,0,body),elbow=group(0,-.23,0,arm);
  legs.push(leg);knees.push(knee);arms.push(arm);elbows.push(elbow);
  const trousers=asa?0x4d5548:0x425358;
  freightPart(leg,key+'thigh',({rings})=>{
   rings([[-.315,.093,.099,trousers],[-.13,.106,.103,trousers],[.03,.125,.120,trousers]]);
  });
  freightPart(knee,key+'boot',({rings,block})=>{
   rings([[-.36,.110,.120,leather],[-.25,.095,.101,0x604b39],[-.075,.106,.108,trousers],[.025,.099,.103,trousers]]);
   block(0,-.373,.086,.207,.090,.305,0x403b34);
   block(0,-.327,.117,.185,.065,.235,leather);
  });
  freightPart(arm,key+'sleeve',({rings})=>{
   rings([[-.24,.078,.08,cloth],[-.185,.084,.087,coat],[-.077,.105,.107,coat],[.048,.108,.111,coat]]);
  });
  freightPart(elbow,key+'wrist',({rings})=>{
   rings([[-.252,.062,.061,shade,0,.024],[-.216,.081,.073,skin,0,.016],[-.141,.072,.072,skin],[-.09,.073,.074,coat],[.013,.084,.084,coat]]);
  });
 }
 const prop=group(0,-.23,.073,elbows[0]);
 if(asa){
  freightPart(prop,key+'tally',({block})=>{
   block(0,-.072,.071,.29,.34,.041,0x66503d);
   block(0,-.064,.095,.25,.291,.016,0xd8bc81);
   block(0,.082,.105,.114,.035,.027,0x8b7655);
   for(const y of [-.017,-.065,-.112,-.160]){
    block(.015,y,.106,.132,.010,.006,0x7f7256);
    block(-.074,y,.107,.015,.022,.009,0x665340);
   }
  });
  freightPart(elbows[1],key+'stylus',({block})=>block(-.018,-.241,.106,.025,.029,.175,0x674838));
 }
 const rig={figure,legs,knees,body,head,arms,elbows,prop};
 if(register){
  const workers=freightWorkerRegistry.get(world)??{};
  workers[job]=rig;freightWorkerRegistry.set(world,workers);
 }
 return rig;
}

const freightTin=new THREE.Vector3();
function animateFreightPeople(road,dt){
 const workers=freightWorkerRegistry.get(world);
 if(!workers)return;
 road.workerTime=(road.workerTime||0)+dt;
 const time=road.workerTime;
 if(workers.foreman)animateAsa(workers.foreman,time);
 if(workers.receiver)animateEdda(workers.receiver,road,time);
}
function animateAsa(r,time){
 const t=time%6.7;
 const write=blendAt(t,.35,1.12)*(1-blendAt(t,3.45,4.12));
 const check=blendAt(t,4.6,5.4)*(1-blendAt(t,6.1,6.7));
 const mark=write*Math.sin(t*16);
 r.body.rotation.z=-.045*write+.074*check;
 r.head.rotation.set(.34*write-.11*check,.18*write-.35*check,0);
 r.arms[0].rotation.set(-.53-.24*write,.11,-.11+.34*write);
 r.arms[1].rotation.set(-.39-.56*write,.10,.10-.55*write);
 r.elbows[0].rotation.set(-.59-.12*write,0,0);
 r.elbows[1].rotation.set(-.18-.53*write,.055*mark,-.24*write+.078*mark);
 r.prop.rotation.set(.68+.19*write,-.18,.13);
 r.legs[0].rotation.z=.09;r.legs[1].rotation.z=-.05;
}
function animateEdda(r,road,time){
 const travel=road.travel||0,moving=road.rolling;
 const phase=travel*6.0;
 const cycle=time%5.4;
 const check=moving?.68*blendAt(Math.sin(travel*.46),.35,.96)
  :blendAt(cycle,.5,1.27)*(1-blendAt(cycle,2.55,3.34));
 freightTin.set(.16,1.44,-.63);
 road.cart.localToWorld(freightTin);
 r.figure.worldToLocal(freightTin);
 const near=check*(1-blendAt(Math.hypot(freightTin.x,freightTin.z),2.45,3.75));
 const look=Math.atan2(freightTin.x,freightTin.z);
 const hand=freightTin.x>=0?1:0;
 r.head.rotation.set(.27*near,THREE.MathUtils.clamp(look,-.98,.98)*near,.12*near);
 r.body.position.y=.73+(moving?.035*Math.sin(phase*2):0)-.052*near;
 r.body.rotation.set(-.09*Number(moving)+.18*near,-.27*Math.sin(look)*near,(moving?.057*Math.sin(phase):0)+.10*Math.sin(look)*near);
 for(let i=0;i<2;i++){
  const swing=moving?Math.sin(phase+i*Math.PI):0;
  const reach=i===hand?near:0;
  r.legs[i].rotation.set(.36*swing,0,(i?-.065:.065));
  r.knees[i].rotation.x=.35*Math.max(0,swing)+.12*near;
  r.arms[i].rotation.set(-.18*swing+.28*reach,.53*Math.sin(look)*reach,(i?1:-1)*(.16+.58*reach));
  r.elbows[i].rotation.set(-.29-.43*reach+.06*near*Math.sin(time*11),0,0);
 }
}
