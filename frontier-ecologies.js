'use strict';

const frontierStandDensity={steppe:.70,meadow:.85,birch:.93,rainwood:.90,bog:.74,dune:.20,
 badland:.61,caldera:.66,tundra:.49,karst:.76,bamboo:.96};
const bambooAngles=[.16,1.74,3.25,4.86];
const forestStandTypes={
 birch:{bark:[0xd5ccb2,0xa39d88,0xeee3ce,0xb4b1a0],leaf:[0x718742,0x9aa857,0x5e7840,0x879650],
  shade:.22,reach:5.4},
 rainwood:{bark:[0x665740,0x716951,0x554938,0x77735b],leaf:[0x344e36,0x4f6f43,0x3b5739,0x59734b],
  shade:.38,reach:5.9},
 bamboo:{bark:[0x718443,0x89994c,0x526b35,0xa3a359],leaf:[0x7f9b44,0x517835,0x375d30,0x91a84e],
  shade:.31,reach:5.4}
};
const forestFaces=[.12,1.63,3.34,4.86];

// Thin bedding, salt wrack and pale bark are laid into one mesh per tile.
function buildFrontierEcology(tile){
 const {i,j,root,site}=tile,ox=i*tileSize,oz=j*tileSize;
 const legacyPlacement=legacyGeographicTile(tile);
 const kinds=new Set();
 for(const dx of [-36,-12,12,36])for(const dz of [-36,-12,12,36]){
  const x=ox+dx,z=oz+dz,kind=groundBiome(x,z);
  if(frontierCatalog[kind])kinds.add(kind);
  const plot=frontierLand(x,z);
  if(frontierWeight(plot,'tidal')>.24&&frontierTerrainFacts(x,z,plot))kinds.add('tidal');
 }
 if(!kinds.size)return;

 const palette=new Map();
 let positions=[],colors=[],windSpans=[];
 const views=tile.frontierViews=[];
 const random=salt=>tileNoise(i,j,salt);
 function ground(x,z,lift=0){return [x,sandHeight(x,z)+lift,z]}
 function triangle(a,b,c,tint){
  let color=palette.get(tint);
  if(!color){color=new THREE.Color(tint);palette.set(tint,color)}
  for(const [x,y,z] of [a,b,c]){
   positions.push(x-ox,y,z-oz);
   colors.push(color.r,color.g,color.b);
  }
 }
 function quad(a,b,c,d,tint){triangle(a,b,c,tint);triangle(a,c,d,tint)}
 function windSpan(start,x,z,base,height,bend,plant){
  const end=positions.length/3;
  if(start<end)windSpans.push({start,end,x,z,base,height,bend,plant});
 }
 function clear(x,z,kind,edge=2){
  if(Math.max(Math.abs(x-ox),Math.abs(z-oz))>tileSize*.5-edge)return false;
  const biome=groundBiome(x,z);
  if(biome!==kind){
   if(kind!=='tidal')return false;
   const facts=frontierTerrainFacts(x,z,frontierLand(x,z));
   if(!facts||facts.amount*facts.inlet<.32)return false;
  }
  if(site&&Math.hypot(x-site.x,z-site.z)<16+edge||aqueductReserve(tile,x,z,.48))return false;
  if(tile.logBridge?.snag&&bodyContains(tile.logBridge.snag.body,x,z,.68))return false;
  if(typeof frontierSiteClearing==='function'&&frontierSiteClearing(x,z))return false;
  return !settlementReserve(x,z)&&!districtReserve(tile.weirRoutes,x,z)&&
   !evaluationPathClearance(x,z)&&freightGroundWeight(x,z)<.24&&!quarryBed(x,z);
 }
 function stand(x,z,width,depth,yaw,horseJumpTop,round=false){
  const log=tile.logBridge;
  if(log){
   const dx=x-log.x,dz=z-log.z;
   if(Math.abs(dx*log.cos-dz*log.sin)<log.half+1.2&&Math.abs(dx*log.sin+dz*log.cos)<log.width+1.0)return false;
  }
  if(tile.bodies.some(body=>Math.hypot(x-body.x,z-body.z)<.4+.45*Math.max(body.w,body.d)))return false;
  const body=solid(x,z,width,depth,yaw,horseJumpTop);
  tile.bodies.push(round?registerPassageBody(tile,body,true):body);
  return true;
 }
 function scatters(salt,cells,kind){
  const sites=[],span=tileSize/cells;
  for(let a=0;a<cells;a++)for(let b=0;b<cells;b++){
   const n=salt+(a*cells+b)*13;
   const x=ox+(a+.5-cells/2+(random(n)-.5)*.83)*span;
   const z=oz+(b+.5-cells/2+(random(n+1)-.5)*.83)*span;
   if(clear(x,z,kind))sites.push({x,z,n});
  }
  return sites;
 }
 const {ring}=FieldPrims;
 const skin=(lower,upper,tints)=>FieldPrims.band(triangle,lower,upper,tints);
 const top=(edge,point,tints)=>FieldPrims.fan(triangle,edge,point,tints);
 const blade=(...shape)=>FieldPrims.blade(triangle,...shape);

 // The needles are thin in section. Along the strike they form walls; the
 // transverse gaps read as cuts through the same tilted beds.
 if(kinds.has('needle')){
  const angles=[.09,.88,2.27,3.18,4.31,5.39];
  const shale=[0x807873,0x9c8a73,0xb39d80,0x84736d,0xaa967b,0xc3ad89];
  const fracture=[0x655357,0x756263,0x8b7568,0x6c5658,0x8c786e,0x9f886f];
  const exposed=[0xc3a27e,0xd4b792,0xe0c7a0,0xa38976,0xc5a68c,0xc0a080];
  function needle(x,z,width,depth,height,yaw,r,big){
   const base=sandHeight(x,z),c=Math.cos(yaw),s=Math.sin(yaw);
   const shelf=Math.max(sandHeight(x+.85*c,z-.85*s),sandHeight(x-.85*c,z+.85*s))-base;
   let lean=height*(.13+.07*r),drift=height*(r-.5)*.095;
   let beds=[[-.2,1.05],[.29,1],[.34,.96],[.63,.75],[.87,.53],[1,.22]];
   if(r<.23&&shelf>.09){
    height*=.46;width*=1.45;depth*=1.28;lean*=.70;
    beds=[[-.29,1.01],[.38,.96],[.44,.87],[.85,.61],[1,.31]];
   }else if(r>.45&&big){
    width*=.83;depth*=1.12;height*=1.14;lean*=.53;
    beds=[[-.19,1.02],[.31,.93],[.36,.89],[.72,.68],[.76,.54],[1,.33]];
   }
   if(!clear(x,z,'needle',width+2))return;
   if(big&&!stand(x,z,width*1.61,depth*1.63,yaw))return;
   if(big&&views.length<12)views.push({x,z,height:height*.65,kind:'needle'});
   let lower;
   for(const [k,[at,cut]] of beds.entries()){
    const bx=x+(c*lean+s*drift)*at,bz=z+(-s*lean+c*drift)*at;
    const edge=ring(bx,base+height*at,bz,width*cut,depth*cut,yaw,angles);
    // A sloping bedding plane crosses the same faces at every height.
    for(const point of edge)point[1]+=(point[0]-bx)*s*.27+(point[2]-bz)*c*.27;
    if(lower)skin(lower,edge,k===2?fracture:k===5?exposed:shale);
    lower=edge;
   }
   top(lower,[x+c*lean+s*drift,base+height*1.025,z-s*lean+c*drift],exposed);
  }
  const strikeAt=(x,z)=>{
   const cell=frontierLand(x,z)?.primary;
   return cell?Math.atan2(cell.sine,cell.cosine):.67;
  };
  for(const {x,z,n} of scatters(4100,3,'needle')){
   const strike=strikeAt(x,z);
   const r=random(n+2),c=Math.cos(strike),s=Math.sin(strike);
   const facts=frontierTerrainFacts(x,z,frontierLand(x,z));
   const chance=facts?facts.amount*(.24*facts.exposed-.31*facts.swale-.35*facts.inlet):0;
   if(r>.57+chance)continue;
   for(const side of [-1,1]){
    const along=side*(3.5+random(n+3)*1.9),across=side*(1.6+random(n+4)*2.4);
    const tall=side===-1||r<.19;
    needle(x+along*c+across*s,z-along*s+across*c,1.45+random(n+5)*1.5,
     .55+random(n+6)*.7,(tall?8.5:4.2)+random(n+7)*(tall?9.5:6.7),strike,r,true);
   }
  }
  for(const {x,z,n} of scatters(4250,6,'needle')){
   const strike=strikeAt(x,z);
   const r=random(n+2);
   if(r<.24){
    needle(x,z,1.6+r*3,.56+r,1.05+r*5,strike,r,false);
   }else if(r<.76){
    // Coarse scree lies in short fans on the lee side of each exposed bed.
    const c=Math.cos(strike),s=Math.sin(strike);
    for(let k=0;k<4;k++){
     const along=k*.68,across=(k%2-.5)*(.47+k*.23),w=.26+r*.25+k*.07;
     const sx=x+along*c+across*s,sz=z-along*s+across*c;
     if(!clear(sx,sz,'needle'))continue;
     const ridge=ring(sx,0,sz,w,.26+w*.3,strike,angles).map(([x,,z])=>ground(x,z,-.04));
     top(ridge,ground(sx+w*.32,sz,.12+r*.12),k===2?fracture:exposed);
    }
   }
  }
 }

 if(kinds.has('tidal')){
  const straw=[0xb5a579,0x797a55,0x969467,0x8c8a69,0xc2b78c];
  function reeds(x,z,n,heading){
   if(!clear(x,z,'tidal'))return;
   const r=random(n+3),y=sandHeight(x,z)-.07;
   const start=positions.length/3;
   for(let k=0;k<5;k++){
    const a=heading+1.25+(k-2)*.55;
    blade(x+Math.cos(a)*.27,y,z+Math.sin(a)*.27,a,.64+r*.91+k*.105,.07+r*.05,.41,straw[k]);
   }
   if(r>.40){
    // The dark seedheads survive where the foliage has gone to straw.
    const a=heading+1.06,h=.96+r*.9;
    blade(x,y,z,a,h,.048,.21,0xa29871);
    const tx=x+Math.cos(a)*h*.15,tz=z+Math.sin(a)*h*.15;
    const collar=ring(tx,y+h*.86,tz,.10,.085,0,[0,1.57,3.14,4.71]);
    const tuft=ring(tx,y+h*1.04,tz,.073,.06,0,[0,1.57,3.14,4.71]);
    skin(collar,tuft,[0x534940,0x6c5b47,0x74634d]);top(tuft,[tx,y+h*1.10,tz],straw);
   }
   windSpan(start,x,z,y,2.2,.75,'reed');
  }
  for(const {x,z,n} of scatters(4550,10,'tidal')){
   const creek=frontierTidalCreek(x,z),r=random(n+2);
   const bank=creek.distance-creek.width;
   const bed=.5+.5*Math.cos(x*.12+z*.045+1.3*Math.sin(z*.18));
   const facts=frontierTerrainFacts(x,z,frontierLand(x,z));
   const margin=facts?facts.amount*(2.6*facts.wetness-1.2*facts.sill):0;
   if((bank>-.35&&bank<3.45+margin&&r<.46+.43*bed)||(bank>0&&bank<8&&bed>.74&&r>.54)){
    if(views.length<12&&bank>0&&bank<2)views.push({x,z,height:.75,kind:'tidal'});
    reeds(x,z,n,creek.heading);
    if(r>.53){
     reeds(x+Math.sin(creek.heading)*.92,z+Math.cos(creek.heading)*.92,n+2,creek.heading);
     if(bed>.81)reeds(x-Math.sin(creek.heading)*1.1,z-Math.cos(creek.heading)*1.1,n+4,creek.heading);
    }
   }else if(bank>1.5&&r>.73){
    // Layers of wrack dry into shallow overlapping fans along the flats.
    const a=creek.heading,u=Math.sin(a),v=Math.cos(a);
    for(let k=0;k<3;k++){
     const px=x+k*v*.53,pz=z-k*u*.53,reach=.84+k*.33;
     if(!clear(px,pz,'tidal'))continue;
     const left=ground(px-u*reach,pz-v*reach,.065),right=ground(px+u*reach,pz+v*reach,.065);
     const outer=ground(px+v*.58,pz-u*.58,.065),inner=ground(px+v*.22,pz-u*.22,.07);
     quad(left,inner,right,outer,k===1?0xa8a18d:0x8d8e7c);
    }
   }
  }
 }

 if(kinds.has('canopy')){
  const angles=[0,.93,2.15,3.16,4.25,5.31];
  const bark=[0xd3caba,0xb5afa0,0xede2c6,0xc8c5ad,0x9da79d,0xe1d6b8];
  const shell=[0xc3c6ac,0xd7d9b7,0xb0bc9e,0xe3deba,0xb1bd9d,0xc1ccad];
  const shade=[0x707e66,0x849175,0x697d68,0x8e9d7c,0x798e77,0x9da486];
  function branch(start,end,base,tip){
   const a=new THREE.Vector3(...start),b=new THREE.Vector3(...end);
   const along=b.clone().sub(a).normalize();
   const across=new THREE.Vector3().crossVectors(along,new THREE.Vector3(0,0,1)).normalize();
   const cross=new THREE.Vector3().crossVectors(across,along).normalize();
   const section=[0,1.57,3.14,4.71];
   const edge=(p,w)=>section.map(t=>p.clone().addScaledVector(across,w*Math.cos(t)).addScaledVector(cross,w*Math.sin(t)).toArray());
   skin(edge(a,base),edge(b,tip),bark);
  }
  function crown(x,y,z,width,depth,yaw,r,foliage){
   const start=positions.length/3;
   const leaf=edge=>edge.map(([x,y,z],k)=>[x,y+.28*Math.sin(k*2.73+r*3),z]);
   const rim=leaf(ring(x,y,z,width,depth,yaw,angles));
   const shoulders=leaf(ring(x+.15,y+.48+r*.37,z,width*.61,depth*.64,yaw,angles));
   skin(rim,shoulders,shell);
   top(shoulders,[x+.33,y+.9+r*.36,z-.28],shell);
   for(let k=0;k<rim.length;k++)triangle([x-.2,y-.46,z+.14],rim[k],rim[(k+1)%rim.length],shade[k]);
   if(foliage)foliage.push({start,end:positions.length/3,x,y,z});
  }
  for(const {x,z,n} of scatters(4800,3,'canopy')){
   const r=random(n+2),yaw=random(n+3)*Math.PI*2;
   if(r<.12||!clear(x,z,'canopy',5))continue;
   const base=sandHeight(x,z),field=frontierLand(x,z);
   const facts=frontierTerrainFacts(x,z,field);
   if(facts&&facts.amount*facts.inlet>.57&&base<.13)continue;
   const damp=facts?facts.amount*(.6*facts.wetness+.4*facts.swale):0;
   const exposed=facts?facts.amount*facts.exposed:0;
   const floodRoot=frontierWeight(field,'tidal')>.20||base<.68+1.25*damp&&r<.56+.26*damp;
   const windPruned=!floodRoot&&(frontierWeight(field,'needle')>.22||base>3.1-1.5*exposed&&r>.57-.33*exposed);
   const h=floodRoot?7.2+r*3.6:windPruned?9.8+r*3.4:10.0+r*5.6;
   const w=floodRoot?1.03+r*.45:.83+r*.39;
   if(!stand(x,z,w*1.8,w*1.62,yaw,undefined,true))continue;
   const start=positions.length/3;
   if(views.length<12)views.push({x,z,height:h*.48,kind:'canopy'});
   const foot=ring(x,0,z,w*1.32,w*1.11,yaw,angles).map(([x,,z])=>ground(x,z,-.22));
   const waist=ring(x+.15,base+1.82,z-.09,w*.69,w*.73,yaw,angles);
   const knot=ring(x+.38,base+h*.64,z+.09,w*.49,w*.49,yaw,angles);
   const neck=ring(x+.54,base+h*.94,z-.11,w*.27,w*.31,yaw,angles);
   skin(foot,waist,bark);skin(waist,knot,bark);skin(knot,neck,bark);
   top(neck,[x+.52,base+h*.98,z-.07],bark);
   const rootCount=floodRoot?6:windPruned?3:5;
   for(let k=0;k<rootCount;k++){
    const a=yaw+k*2.39996,u=Math.cos(a),v=Math.sin(a);
    const spread=(floodRoot?3.0:2.2)+random(n+4+k)*2.3;
    const toe=ground(x+u*spread,z+v*spread,-.07);
    const joint=ground(x+u*spread*.55,z+v*spread*.55,.22);
    branch([x+u*.51,base+1.04+k*.15,z+v*.51],joint,.42,.28);
    branch(joint,toe,.28,.06);
   }
   const crownCount=floodRoot?3:windPruned?2:4;
   const foliage=[],rainCovers=[];
   const wind=windPruned?fieldWind():null;
   for(let k=0;k<crownCount;k++){
    const a=wind?Math.atan2(wind.z,wind.x)+(k-.5)*.83:yaw+k*2.39996;
    const u=Math.cos(a),v=Math.sin(a),rake=random(n+4+k),reach=(floodRoot?4.6:3.3)+rake*2.7;
    const tier=floodRoot?.69+k*.062:.85+k*.061;
    const joint=[x+u*reach*.48,base+h*(tier-.07),z+v*reach*.48];
    const elbow=[x+u*reach,base+h*tier,z+v*reach];
    branch([x+.34,base+h*(.62+k*.07),z+.03],joint,.43-k*.038,.19);
    branch(joint,elbow,.19,.075);
    const spread=(floodRoot?2.76:2.1)+rake*2.1,sweep=(floodRoot?2.05:1.58)+rake*1.34;
    crown(elbow[0],elbow[1],elbow[2],spread,sweep,-a,rake,foliage);
    if(k%2===0&&!windPruned){
     const fork=[elbow[0]-v*1.24,elbow[1]+.41,elbow[2]+u*1.24];
     branch(joint,fork,.13,.045);
     crown(fork[0],fork[1],fork[2],1.74+rake*.84,1.17+r*.53,-a+.5,rake,foliage);
    }
    const covers=tile.frontierCovers??=[];
    const roof={x:elbow[0],z:elbow[2],y:elbow[1]-.4,a:spread,b:sweep,cos:Math.cos(a),sin:-Math.sin(a),leaf:1};
    covers.push(roof);rainCovers.push(roof);
   }
   windSpan(start,x,z,base,h,.63,windPruned?'evergreen':'deciduous');
   const span=windSpans.at(-1);
   span.foliage=foliage;span.rainCovers=rainCovers;
   if(!windPruned)(tile.leafTrees??=[]).push({x,z,h});
  }
  for(const {x,z,n} of scatters(5000,6,'canopy')){
   const r=random(n+2),y=sandHeight(x,z);
   const facts=frontierTerrainFacts(x,z,frontierLand(x,z));
   const damp=facts?facts.amount*facts.wetness*(1-blendAt(y,.5,2.5)):0;
   if(r<.42-.28*damp)continue;
   const start=positions.length/3;
   for(let k=0;k<6;k++){
    const a=random(n+3)*6.283+k*2.39996;
    blade(x,y-.04,z,a,.30+r*.54+damp*.39,.13+r*.095,1.1+(k%2)*.35,shade[k]);
   }
   windSpan(start,x,z,y,1.15,.39,'understory');
  }
 }

 const ridgeAngles=[.16,1.35,2.7,3.94,5.14];
 if(kinds.has('cirque')){
  for(const {x,z,n} of scatters(5510,4,'cirque')){
   const yaw=random(n+2)*6.28,breadth=.8+random(n+3)*2.6,depth=.27+.55*random(n+4);
   const y=sandHeight(x,z),rise=random(n+5),height=horseReadableObstacleHeight(.48+rise*1.10);
   const base=ring(x,y-.32,z,breadth,depth,yaw,ridgeAngles);
   const edge=ring(x-.29,y+.26+rise*.89,z+.15,breadth*.76,depth*.73,yaw,ridgeAngles);
   if(height<.83){
    const shelf=rockShelfBuilder(tile,triangle,x,z,yaw,breadth,depth);
    FieldPrims.band(shelf,base,edge,[0x546273,0x687786,0x85939a]);
    FieldPrims.fan(shelf,edge,[x-.31,y+height,z+.16],[0x8798a4,0x748491,0xa1aeb5]);
   }else{
    if(!stand(x,z,breadth*1.3,depth*1.34,yaw,height<=horseHurdleLimit?y+height:undefined))continue;
    skin(base,edge,[0x546273,0x687786,0x85939a]);
    top(edge,[x-.31,y+height,z+.16],[0x8798a4,0x748491,0xa1aeb5]);
   }
  }
 }
 if(kinds.has('frostwood')){
  for(const {x,z,n} of scatters(5710,4,'frostwood')){
   const h=2.3+random(n+3)*4.1,w=.55+h*.12,y=sandHeight(x,z),yaw=random(n+4)*6.28;
   if(!stand(x,z,.48,.48,yaw,undefined,true))continue;
   const start=positions.length/3;
   skin(ring(x,y-.26,z,.17,.17,yaw,ridgeAngles),ring(x+.19,y+h*.87,z,.065,.065,yaw,ridgeAngles),[0x5a4d40,0x796658]);
   for(let limb=0;limb<3;limb++){
    const base=y+h*(.34+limb*.18),r=w*(.84-limb*.17);
    top(ring(x+.08*limb,base,z,.087,.087,yaw+limb*.7,ridgeAngles),
     [x+Math.cos(yaw+limb*2.4)*r,base+.16,z+Math.sin(yaw+limb*2.4)*r],[0x61564b,0x786c58]);
   }
   const canopyStart=positions.length/3;
   for(let layer=0;layer<3;layer++){
    const b=y+h*(.34+layer*.18),width=w*(1-layer*.22);
    top(ring(x+.08*layer,b,z,width,width*.75,yaw+layer*.7,ridgeAngles),
     [x+.14+layer*.08,b+h*.37,z],[0x596e50,0x375745,0x6a775b]);
   }
   windSpan(start,x,z,y,h,.56,'larch');
   windSpans.at(-1).canopyStart=canopyStart;
  }
 }
 const habitatFaces=[0,.91,2.12,3.16,4.41,5.32];
 const habitatPlants={
  rush:[0x96835b,0xac9f65,0x677d54,0x809057],
  heather:[0x6d7950,0xa87389,0x785577,0x989565],
  bunchgrass:[0x8a824d,0x9c8d55,0xb6a368,0x6e7749],
  flowers:[0x69864b,0x9aab64,0xb6a470,0x7c9650],
  ferns:[0x566d3b,0x3b6338,0x70804b,0x8c985a]
 };
 const habitatStone={
  slate:{body:[0x4c4e5b,0x62616a,0x74737e],cap:[0x8a8895,0x6a697a]},
  saltstone:{body:[0x85827a,0xb5ad92,0xd0c9aa],cap:[0xd9d7c4,0xc2b49b]},
  chalk:{body:[0x8b8d81,0xbbbaaa,0x9fa398],cap:[0xc4c6b5,0xadb0a0]},
  redstone:{body:[0x775143,0xa87856,0xb77958],cap:[0xb38361,0xd0a078]},
  scoria:{body:[0x434149,0x646069,0x514953],cap:[0x655b62,0x7d6e73]}
 };
 const broadleaf={
  alder:{bark:[0x575049,0x635b49],leaf:[0x556e49,0x80925a,0x728b54],height:5.6,reach:1.33},
  krummholz:{bark:[0x595043,0x756958],leaf:[0x495846,0x61734c,0x74835d],height:3.4,reach:1.65},
  birch:{bark:[0xc9c1a7,0xeeead0,0x776953],leaf:[0x839850,0x9aa964,0x647b45],height:6.7,reach:1.15},
  fir:{bark:[0x665647,0x4a4136],leaf:[0x3b5641,0x4f6950,0x5e7651],height:8.8,reach:1.95}
 };
 const accentPlants={
  steppe:{form:'awn',ink:[0x8a854b,0xb4a266,0xc3ae71]},
  meadow:{form:'flower',ink:[0x59784c,0x7d995a,0x9ba860]},
  bog:{form:'sedge',ink:[0x607253,0x93905b,0xa69762]},
  dune:{form:'runner',ink:[0x888351,0x9c9861,0xb4a572]},
  tundra:{form:'mat',ink:[0x565d48,0x777756,0x9c7269]},
  birch:{form:'mat',ink:[0x4d6844,0x759358,0xa36661]},
  rainwood:{form:'fern',ink:[0x426441,0x698643,0x88a15c]},
  bamboo:{form:'shoot',ink:[0x536942,0x748650,0x8e9c5d]}
 };
 const accentStones={
  badland:{width:1.52,depth:.79,height:.48,steps:[[0,1],[.36,.95],[.47,.72],[.73,.68],[.84,.50],[1,.45]],
   ink:[0x815744,0xb47d58,0x916658],cap:[0xbf966f,0xa67156],seam:0xd0a175},
  caldera:{width:.92,depth:.62,height:.53,steps:[[0,.88],[.35,1],[.86,.67],[1,.28]],
   ink:[0x3d3c43,0x535052,0x635557],cap:[0x716063,0x574c52]},
  karst:{width:1.37,depth:.65,height:.25,steps:[[0,1],[.65,.98],[1,.92]],
   ink:[0x909083,0xa7ab96,0x797d73],cap:[0xc3c8b4,0xa9b09c]}
 };
 function accentPlant(x,y,z,n,yaw,biome){
  const {form,ink}=accentPlants[biome],start=positions.length/3;
  const count=4+Math.floor(random(n+14)*(form==='fern'?2:3));
  const scale=.78+.44*random(n+17);
  const wide=form==='runner'||form==='mat';
  for(let k=0;k<count;k++){
   const a=yaw+k*2.39996+(random(n+18+k)-.5)*.48;
   const u=Math.cos(a),v=Math.sin(a),size=scale*(.73+.49*random(n+25+k));
   const spread=wide?.88:form==='fern'?.76:.38;
   const reach=size*spread,height=size*(wide?.24:form==='sedge'?1.09:form==='shoot'?.83:.68);
   const width=size*(form==='fern'?.11:form==='mat'?.082:.052);
   const px=x+u*(wide?.15:0),pz=z+v*(wide?.15:0);
   FieldPrims.taperStrip(triangle,px,y,pz,a,
    [[0,0,0],[reach*.35,height*.53,width],[reach*.72,height,width*.73],[reach,height*(wide?.70:.92),0]],ink);
   const tx=px+u*reach,tz=pz+v*reach,ty=y+height*(wide?.70:.92);
   if(form==='fern'){
    for(const [fraction,rise] of [[.35,.53],[.72,1]])for(const side of [-1,1]){
     const at=reach*fraction,branch=a+.97*side;
     FieldPrims.taperStrip(triangle,px+u*at,y+height*rise,pz+v*at,branch,
      [[0,0,0],[.15*size,.06,.075*size],[.32*size,.02,0]],ink);
    }
   }else if(form==='sedge'||form==='awn'){
    const length=size*(form==='sedge'?.22:.14);
    FieldPrims.taperStrip(triangle,tx,ty,tz,a,
     [[0,0,0],[length*.55,length*.21,.055*size],[length,-length*.43,0]],ink[2]);
   }else if(form==='flower'&&k%2===0){
    const petal=[0xe1c47a,0xe0d4a6,0xb295bd][Math.floor(random(n+32)*3)];
    top(ring(tx,ty,tz,.16*size,.12*size,a,bambooAngles),[tx,ty+.085,tz],petal);
   }else if(form==='shoot'||(form==='mat'&&k%2===0)){
    const h=form==='shoot'?.24:.093;
    top(ring(tx,ty,tz,.086*size,.067*size,a,bambooAngles),[tx+u*h*.38,ty+h,tz+v*h*.38],ink[2]);
   }
  }
  windSpan(start,x,z,y,form==='sedge'?1.45:1.05,wide?.17:.33,form==='sedge'?'reed':'understory');
 }
 function accentStone(x,z,n,yaw,biome){
  const rock=accentStones[biome],paving=biome==='karst',count=paving?3:2;
  const previousBodies=tile.bodies.length;
  for(let k=0;k<count;k++){
   const gap=k*(.76+random(n+6)*.30);
   const px=x+Math.sin(yaw)*gap,pz=z+Math.cos(yaw)*gap;
   if(!clear(px,pz,biome,3.5))continue;
   const y=sandHeight(px,pz);
   if(!foundationDryAt(px,pz,y,tile.weirRoutes))continue;
   const grade=Math.max(Math.abs(sandHeight(px+1,pz)-sandHeight(px-1,pz)),
    Math.abs(sandHeight(px,pz+1)-sandHeight(px,pz-1)));
   if(grade>.69)continue;
   const scale=(1-k*.17)*(.81+random(n+11+k)*.35);
   const width=rock.width*scale,depth=rock.depth*scale;
   const turn=yaw+(random(n+15+k)-.5)*(paving?.24:.52);
   const lean=paving?0:scale*(.12+random(n+22+k)*.17);
   const ux=Math.cos(turn)*(width+lean),uz=-Math.sin(turn)*(width+lean);
   if(!clear(px-ux,pz-uz,biome)||!clear(px+ux,pz+uz,biome))continue;
   if(tile.bodies.some((body,index)=>index<previousBodies&&
     Math.hypot(px-body.x,pz-body.z)<width+lean+.5*Math.hypot(body.w,body.d)))continue;
   const emit=rockShelfBuilder(tile,triangle,px,pz,turn,width+lean,depth);
   FieldPrims.profile(emit,{x:px,y:y-.13,z:pz,width,depth,height:rock.height*scale,yaw:turn,
    angles:habitatFaces,tiers:rock.steps,palette:rock.ink,top:rock.cap,lean,tilt:(random(n+31)-.5)*.19,
    bands:rock.seam?[rock.ink,rock.seam,rock.ink,rock.seam,rock.ink]:null});
  }
 }
 function habitatPlant(kind,x,y,z,n,yaw){
  const tint=habitatPlants[kind],heather=kind==='heather',start=positions.length/3;
  const scale=.79+.43*random(n+5);
  for(let k=0;k<7;k++){
   const a=yaw+k*2.39996,reach=.20+.22*random(n+11+k),h=scale*(.47+.58*random(n+21+k));
   const bx=x+Math.cos(a)*reach,bz=z+Math.sin(a)*reach;
   const bend=kind==='ferns'?1.26:heather?.61:kind==='flowers'?.26:kind==='bunchgrass'?.48:.32;
   if(kind==='ferns'){
    if(k>=5)break;
    blade(bx,y,bz,a,h*.66,.084,bend,tint[k%tint.length]);
    for (const side of [-1,1])for(const along of [.38,.62]){
     const distance=h*along*.70;
     blade(bx+distance*Math.cos(a),y+h*along*.51,bz+distance*Math.sin(a),a+side*.92,
      h*(.40-.21*along),.095,1.28,tint[(k+Number(side>0))%tint.length]);
    }
    continue;
   }
   blade(bx,y,bz,a,h,.065+scale*.048,bend,tint[k%tint.length]);
   if(kind==='flowers'&&k%2===0){
    const tx=bx+h*bend*Math.cos(a),tz=bz+h*bend*Math.sin(a),fy=y+h;
    const petal=random(n+29+k)<.36?0xd9ba67:random(n+31+k)<.38?0xab91b8:0xe3dbb9;
    for(let leaf=0;leaf<3;leaf++){
     const spin=a+leaf*2.094,dx=Math.cos(spin)*.14,dz=Math.sin(spin)*.14;
     triangle([tx,fy,tz],[tx+dx-dz*.44,fy+.032,tz+dz+dx*.44],[tx+dx+dz*.44,fy+.055,tz+dz-dx*.44],petal);
    }
   }else if(kind==='bunchgrass'&&k%3===0){
    const tx=bx+h*bend*Math.cos(a),tz=bz+h*bend*Math.sin(a),fy=y+h;
    triangle([tx-.075,fy-.05,tz],[tx+.075,fy,tz],[tx+.03,fy+.21,tz+.06],0xc5aa70);
   }else if(heather&&k%2===0){
    const tx=bx+Math.cos(a)*h*.58,tz=bz+Math.sin(a)*h*.58;
    FieldPrims.profile(triangle,{x:tx,y:y+h*.74,z:tz,width:.13,depth:.13,height:.22,yaw:a,
     angles:habitatFaces,tiers:[[0,.38],[.55,1],[1,.42]],palette:[0x805477,0xb8788f,0x986282]});
   }
  }
  windSpan(start,x,z,y,1.3,heather?.21:.49,kind==='rush'?'reed':'understory');
 }
 function habitatRock(kind,x,z,n,yaw,biome){
  const salt=kind==='saltstone',{body,cap}=habitatStone[kind];
  const limestone=kind==='chalk',red=kind==='redstone',lava=kind==='scoria';
  const count=salt?3:2;
  for(let k=0;k<count;k++){
   const a=yaw+k*2.39996,reach=k*(.4+random(n+5+k)*.42);
   const px=x+Math.cos(a)*reach,pz=z+Math.sin(a)*reach;
   if(biome&&!clear(px,pz,biome,3))continue;
   const scale=(1-k*.23)*(.79+.45*random(n+9+k));
   const width=scale*(salt?.35:limestone?2.25:red?1.87:lava?.99:1.52);
   const depth=scale*(salt?.30:limestone?.91:lava?.84:.66);
   const rawHeight=scale*(salt?1.16:limestone?.32:red?1.4:lava?1.05:.57);
   const height=salt||limestone?rawHeight:horseReadableObstacleHeight(rawHeight);
   const tiers=salt?[[0,1],[.45,.96],[.56,1.03],[.91,.67],[1,.42]]:
    red?[[0,1.12],[.29,1],[.33,.79],[.73,.76],[.82,.57],[1,.52]]:
    lava?[[0,.86],[.16,1],[.61,.78],[1,.26]]:[[0,1],[.44,.95],[.96,.72],[1,.68]];
   const beddingYaw=yaw+k*(limestone?.13:.42),base=sandHeight(px,pz)-.10;
   if(height>.67&&!salt&&!stand(px,pz,width*1.23,depth*1.33,beddingYaw,base+height+depth*.16))continue;
   const emit=limestone&&k===0?rockShelfBuilder(tile,triangle,px,pz,beddingYaw,width,depth):triangle;
   FieldPrims.profile(emit,{x:px,y:base,z:pz,width,depth,
    height,yaw:beddingYaw,angles:habitatFaces,tiers,palette:body,top:cap,
    bands:red?[body,cap,body,cap,body]:null,lean:scale*(salt?.18:lava?.48:.24),tilt:limestone?.04:salt?.08:.14});
  }
 }
 function habitatTree(kind,x,y,z,n,yaw){
  const {bark,leaf,height,reach}=broadleaf[kind],alder=kind==='alder',birch=kind==='birch',fir=kind==='fir';
  const scale=.82+.38*random(n+6),h=height*scale,start=positions.length/3;
  const w=(alder?.28:.34)*scale;
  if(!stand(x,z,w*2.25,w*2.25,yaw,undefined,true))return;
  if(fir&&h>5)addTreeHitchPoint(tile,tile.bodies.at(-1));
  const count=alder?2+Math.floor(random(n+7)*3):fir?1:2;
  const foliage=[],rainCovers=[];
  for(let k=0;k<count;k++){
   const a=yaw+(alder?k*2.39996:k*.68-.34);
   const u=Math.cos(a),v=-Math.sin(a),r=(.49+random(n+11+k)*.37)*reach*scale*(fir?.36:birch?.72:1);
   const bx=x+(k-.5*count)*.18,bz=z+(k%2-.5)*.37;
   const tall=h*(.73+random(n+16+k)*.34);
   const trunk=birch?[[0,1.18],[.27,.76],[.31,.75],[.59,.45],[.63,.42],[1,.14]]:
    [[0,1.19],[.18,.84],[.65,.43],[1,.14]];
   FieldPrims.profile(triangle,{x:bx,y:y-.42,z:bz,width:w,depth:w*.88,height:tall,yaw:a,
    angles:habitatFaces,tiers:trunk,palette:bark,lean:r,
    bands:birch?[bark,0x766f57,bark,[0x7f765d,0xb1ab91],bark]:null});
   if(birch)for(let fork=0;fork<2;fork++){
    const limb=a+(fork===0?1.5:-2.1),at=.52+.18*fork;
    const lx=bx+u*r*at,lz=bz+v*r*at,ly=y-.42+tall*at;
    top(ring(lx,ly,lz,w*.28,w*.28,limb,bambooAngles),
     [lx+Math.cos(limb)*1.13,ly+tall*(.20+.04*fork),lz+Math.sin(limb)*1.13],bark);
   }
   const cx=bx+u*r,cz=bz+v*r,cy=y+tall-.60,spread=reach*(.76+.44*random(n+21+k));
   const crownStart=positions.length/3;
   if(fir){
    for(let layer=0;layer<3;layer++){
     const crown=spread*(1-layer*.23),base=y+tall*(.46+layer*.17);
     const turn=a+layer*1.31,offset=crown*.26;
     top(ring(cx+Math.cos(turn)*offset,base,cz+Math.sin(turn)*offset,crown,crown*.78,turn,habitatFaces),
      [cx,base+tall*.28,cz],leaf);
    }
   }else FieldPrims.profile(triangle,{x:cx,y:cy,z:cz,width:spread,depth:spread*.68,height:spread*(birch?1.33:.95),yaw:a,
    angles:habitatFaces,tiers:[[0,.54],[.28,1],[.63,.75],[1,.24]],palette:leaf,lean:spread*.46});
   foliage.push({start:crownStart,end:positions.length/3,x:cx,y:cy,z:cz});
   if(birch||fir){
    const roof={x:cx,z:cz,y:fir?y+tall*.60:cy+.30,a:spread,b:spread*.78,cos:Math.cos(a),sin:-Math.sin(a),leaf:1};
    (tile.frontierCovers??=[]).push(roof);rainCovers.push(roof);
   }
  }
  windSpan(start,x,z,y,h,fir?.31:.46,alder||birch?'deciduous':'evergreen');
  const span=windSpans.at(-1);
  span.foliage=foliage;span.rainCovers=rainCovers;
  if(birch)(tile.leafTrees??=[]).push({x,z,h});
 }
 // Light falls between stands. One deterministic opening survives all
 // weather and LOD changes, with another gap wherever the ground reserves a route.
 const gapX=ox+(random(18601)-.5)*26,gapZ=oz+(random(18602)-.5)*26;
 const gapYaw=random(18603)*Math.PI,cGap=Math.cos(gapYaw),sGap=Math.sin(gapYaw);
 const gapSize=9+random(18604)*4;
 function forestClear(x,z,kind,margin){
  const dx=x-gapX,dz=z-gapZ;
  const opening=(dx*cGap-dz*sGap)**2/((gapSize+5)**2)+(dx*sGap+dz*cGap)**2/(gapSize**2);
  if(opening<1||!clear(x,z,kind,margin))return false;
  const water=groundWeir(x,z,tile.weirRoutes);
  return !water||water.r>water.halfWidth+margin;
 }
 function forestCrown(x,y,z,w,d,yaw,leaf,h){
  const edge=ring(x,y,z,w,d,yaw,forestFaces);
  const shoulder=ring(x+w*.12,y+h*.65,z,d*.52,w*.47,yaw,forestFaces);
  skin(edge,shoulder,leaf);
  top(shoulder,[x+w*.18,y+h,z],leaf);
  top(edge,[x,y-h*.28,z],leaf.slice().reverse());
 }
 function forestStem(x,z,n,yaw,kind,shape){
  const y=sandHeight(x,z),birch=kind==='birch';
  const h=birch?5.7+random(n+2)*3.8:6.2+random(n+2)*4.7;
  const w=birch?.19+random(n+3)*.11:.33+random(n+3)*.17;
  if(Math.abs(sandHeight(x+.7,z)-sandHeight(x-.7,z))>.95||!stand(x,z,w*2.4,w*2.4,yaw,undefined,true))return;
  if(!birch&&w>=.39)addTreeHitchPoint(tile,tile.bodies.at(-1));
  const start=positions.length/3,lean=(random(n+4)-.5)*(birch?1.4:.85);
  const u=Math.cos(yaw),v=-Math.sin(yaw);
  FieldPrims.profile(triangle,{x,y:y-.29,z,width:w,depth:w*.86,height:h,yaw,angles:forestFaces,
   tiers:birch?[[0,1.28],[.41,.72],[1,.19]]:[[0,1.35],[.28,.85],[1,.18]],
   bands:birch?[shape.bark,[0xe4ddc5,0x928b77,0xc6beaa,0xc9c1ad]]:[shape.bark,shape.bark],
   palette:shape.bark,top:null,lean});
  const canopy=positions.length/3,cx=x+u*lean,cz=z+v*lean,cy=y+h*(birch?.82:.72);
  const spread=(birch?1.7:2.4)+random(n+5)*(birch?1.08:1.28);
  if(birch)forestCrown(cx,cy,cz,spread,spread*.76,yaw,shape.leaf,1.2);
  else{
   const wide=ring(cx,cy-h*.16,cz,spread,spread*.8,yaw,forestFaces);
   top(wide,[cx+u*.43,cy+h*.29,cz+v*.43],shape.leaf);
   top(wide,[cx,cy-h*.25,cz],shape.leaf);
   const crown=ring(cx+u*.37,cy+h*.06,cz+v*.37,spread*.68,spread*.63,yaw+.34,forestFaces);
   top(crown,[cx+u*.73,y+h*1.09,cz+v*.73],shape.leaf);
  }
  windSpan(start,x,z,y,h,birch?.19:.27,birch?'deciduous':'evergreen');
  const roof={x:cx,z:cz,y:cy,a:spread,b:spread*.77,cos:u,sin:v,leaf:birch?treeLeafStage(x,z,fieldDateAt(record.fieldMinutes)).leaf:1};
  (tile.frontierCovers??=[]).push(roof);
  const span=windSpans.at(-1);
  span.rainCovers=[roof];span.foliage=[{start:canopy,end:span.end,x:cx,y:cy,z:cz}];
  if(birch)(tile.leafTrees??=[]).push({x,z,h});
  return {x:cx,z:cz,r:spread+.8,y:cy};
 }
 function bambooStand(x,z,n,yaw,shape){
  const start=positions.length/3,base=sandHeight(x,z),length=4.1+random(n+2)*1.1;
  const u=Math.cos(yaw),v=Math.sin(yaw),foliage=[],shelters=[];
  for(let k=0;k<10;k++){
   const dx=(k%5-2)*.86,dz=(k<5?-.68:.71)+(random(n+5+k)-.5)*.71;
   const px=x+dx*u+dz*v,pz=z-dx*v+dz*u;
   if(!forestClear(px,pz,'bamboo',2.2))continue;
   const py=sandHeight(px,pz)-.14,stem=length*(.70+.49*random(n+17+k));
   const lean=.29+.38*random(n+32+k),sx=lean*v,sz=lean*u;
   const a=ring(px,py,pz,.091,.082,yaw,forestFaces);
   const b=ring(px+sx,py+stem,pz+sz,.041,.038,yaw,forestFaces);
   skin(a,b,shape.bark);
   const joint=py+stem*(.30+.07*(k%3));
   quad([px-.09,joint,pz+.06],[px+.09,joint,pz+.06],[px+.09,joint+.065,pz+.06],[px-.09,joint+.065,pz+.06],0x697a3b);
  }
  if(positions.length/3===start)return [];
  for(const side of [-1,1]){
   const px=x+u*side*1.41,pz=z-v*side*1.41,py=base+length*.83+side*.27;
   if(!forestClear(px,pz,'bamboo',2.3))continue;
   const crown=positions.length/3;
   forestCrown(px,py,pz,2.17,1.28,yaw,shape.leaf,.92);
   foliage.push({start:crown,end:positions.length/3,x:px,y:py,z:pz});
   const roof={x:px,z:pz,y:py,a:2.17,b:1.24,cos:u,sin:-v,leaf:1};
   (tile.frontierCovers??=[]).push(roof);shelters.push(roof);
  }
  windSpan(start,x,z,base,length,.64,'evergreen');
  Object.assign(windSpans.at(-1),{foliage,rainCovers:shelters});
  return shelters.map(roof=>({x:roof.x,z:roof.z,r:2.85,y:roof.y}));
 }
 function forestUnderstory(x,z,n,yaw,kind){
  if(!forestClear(x,z,kind,1.8))return;
  const y=sandHeight(x,z);
  if(!legacyPlacement&&random(n+16)<.64&&(frontierTerrainFacts(x,z,frontierLand(x,z))?.amount??0)>.75){
   accentPlant(x,y-.045,z,n,yaw,kind);
   return;
  }
  const start=positions.length/3;
  if(kind==='rainwood'){
   // Flat sprays under the firs. Alternate fronds face across the walking line.
   for(let k=0;k<5;k++){
    const a=yaw+k*1.256;
    blade(x,y-.045,z,a,.46+.52*random(n+k),.19+.07*(k%2),.78,k%2?0x486936:0x648545);
   }
  }else if(kind==='birch'){
   for(let k=0;k<4;k++)blade(x+.12*k,y-.045,z,yaw+k*1.53,.21+.32*random(n+k),.044,.55,k%2?0x8e9562:0x6b8051);
  }else{
   for(let k=0;k<3;k++)blade(x,y-.04,z,yaw+k*2.09,.44+.34*random(n+k),.066,.79,k%2?0x8d9d4d:0x647944);
  }
  windSpan(start,x,z,y,1.04,.23,'understory');
 }
 function forestWindthrow(x,z,n,yaw,kind){
  const birch=kind==='birch',y=sandHeight(x,z);
  const address=legacyPlacement?null:fieldGeographicAddress(x,z,y);
  if(address&&(address.slope>.29||!foundationDryAt(x,z,y,tile.weirRoutes)))return;
  const size=address?.position==='rim'?.87:address?.position==='floor'?1.08:1;
  const length=((birch?2.35:2.8)+random(n)*1.55)*size,radius=((birch?.17:.24)+.09*random(n+1))*size;
  let seat;
  // Try to bed the trunk into the contour. The bridge generator separately
  // checks for two suitable banks when the middle is deliberately unsupported.
  for(const turn of (address?[0,.54,-.54,Math.PI/2]:[0])){
   const angle=yaw+turn,ux=Math.cos(angle),uz=-Math.sin(angle);
   const first={x:x-ux*length/2,z:z-uz*length/2},last={x:x+ux*length/2,z:z+uz*length/2};
   if(![first,last].every(p=>forestClear(p.x,p.z,kind,2.1)))continue;
   const a=sandHeight(first.x,first.z),b=sandHeight(last.x,last.z);
   if(Math.abs(a-b)>.54)continue;
   if(address&&(Math.abs((a+b)*.5-y)>.70*radius||
      !foundationDryAt(first.x,first.z,a,tile.weirRoutes)||!foundationDryAt(last.x,last.z,b,tile.weirRoutes)))continue;
   seat={first,last,a,b,angle,ux,uz};
   break;
  }
  if(!seat)return;
  const {first,last,a,b,angle,ux,uz}=seat;
  if(!stand(x,z,length,radius*1.8,angle,Math.max(a,b)+radius*1.82))return;
  const section=(point,y,r)=>forestFaces.map(angle=>[
   point.x-uz*r*Math.cos(angle),y+r*.84*Math.sin(angle),point.z+ux*r*Math.cos(angle)]);
  const left=section(first,a+radius,radius),right=section(last,b+radius*.58,radius*.62);
  skin(left,right,birch?[0xc0b9a5,0x807c71,0xb2ac96,0x55534b]:[0x4f4737,0x746149,0x58654a,0x594c3a]);
  top(left,[first.x,a+radius,first.z],[0x857255,0x544a37]);
  top(right,[last.x,b+radius*.58,last.z],0x8c795c);
 }
 function buildStreamWindfall(){
  if(!tile.streamWater?.length||random(19111)>.63)return;
  const wooded=new Set(['birch','rainwood','canopy','wood','needle','frostwood']);
  for(const water of tile.streamWater){
   const {route}=water.userData;
   for(let k=0;k<4;k++){
    const d=route.start+7+random(19120+k)*(route.end-route.start-15);
    if(!route.parent&&Math.abs(d-route.crossing)<10||route.parent&&d>-9)continue;
    const p=weirPoint(route,d),kind=groundBiome(p.x,p.z);
    if(p.halfWidth>5.2||!wooded.has(kind)||!clear(p.x,p.z,kind,9))continue;
    const half=p.halfWidth+1.25,yaw=p.yaw+(random(19130+k)-.5)*.15;
    const cos=Math.cos(yaw),sin=Math.sin(yaw);
    const at=u=>({x:p.x+u*cos,z:p.z-u*sin});
    const first=at(-half),last=at(half);
    if(![first,last].every(bank=>clear(bank.x,bank.z,groundBiome(bank.x,bank.z),2)&&
       !tile.bodies.some(body=>Math.hypot(bank.x-body.x,bank.z-body.z)<.65+.5*Math.hypot(body.w,body.d))))continue;
    const a=sandHeight(first.x,first.z),b=sandHeight(last.x,last.z);
    if(Math.abs(a-b)>.67||Math.min(a,b)<p.y+.12||Math.min(a,b)>p.y+1.2||
       sandHeight(p.x,p.z)>p.y-.18)continue;
    buildFieldLogCrossing(tile,route,d,{
     x:p.x,z:p.z,yaw,cos,sin,half,a,b,width:.34+.08*random(19140+k),thick:.60+.17*random(19145+k),
     birch:kind==='birch',loose:random(19160+k)<.82
    });
    return;
   }
  }
 }
 function forestQuadrant(row,col){
  const starts=[],shades=tile.forestShade??=[];
  for(let k=0;k<5&&starts.length<2;k++){
   const n=18700+(row*2+col)*370+k*70;
   const x=ox+(col?1:-1)*(10+random(n)*29),z=oz+(row?1:-1)*(10+random(n+1)*29);
   const kind=groundBiome(x,z),shape=forestStandTypes[kind];
   if(!shape||!forestClear(x,z,kind,shape.reach)||starts.some(p=>Math.hypot(x-p.x,z-p.z)<13))continue;
   const y=sandHeight(x,z);
   if(lakeDistance(x,z)<1.36||Math.abs(sandHeight(x+2,z)-sandHeight(x-2,z))>2.45||
    Math.abs(sandHeight(x,z+2)-sandHeight(x,z-2))>2.45)continue;
   starts.push({x,z,n,kind});
   const yaw=random(n+8)*Math.PI*2;
   const roofs=kind==='bamboo'?bambooStand(x,z,n,yaw,shape):[];
   if(kind!=='bamboo'){
    const count=kind==='birch'?3+Number(random(n+9)>.49):3;
    for(let nStem=0;nStem<count;nStem++){
     const a=yaw+nStem*2.39996,r=nStem?1.9+random(n+43+nStem)*1.2:0;
     const px=x+Math.cos(a)*r,pz=z+Math.sin(a)*r;
     if(!forestClear(px,pz,kind,2.6))continue;
     const roof=forestStem(px,pz,n+52+nStem*7,a,kind,shape);
     if(roof)roofs.push(roof);
    }
   }
   if(kind!=='bamboo'&&starts.length===1&&random(n+41)<(kind==='rainwood'?.43:.24))
    forestWindthrow(x+Math.cos(yaw)*5.2,z+Math.sin(yaw)*5.2,n+48,yaw+.9,kind);
   for(const roof of roofs)shades.push({...roof,strength:shape.shade});
   if(roofs.length&&views.length<6)views.push({x,z,height:2.5,kind,forestStand:true});
   if(!roofs.length)starts.pop();
  }
  const canopyTriangles=positions.length/9;
  flushEcology('Forest crowns');
  for(const {x,z,n,kind} of starts){
   const count=kind==='rainwood'?3:2;
   for(let k=0;k<count;k++){
    const turn=random(n+9)*Math.PI*2+k*2.39996;
    const range=2+random(n+25+k)*2.1;
    forestUnderstory(x+Math.cos(turn)*range,z+Math.sin(turn)*range,n+29+k*7,turn,kind);
   }
  }
  const floorTriangles=positions.length/9;
  flushEcology('Forest understory',true);
  return canopyTriangles+floorTriangles;
 }
 buildStreamWindfall();
 // Fixed-size, independently seeded placement grid. The original canopy,
 // ridge, and tide silhouettes still surround these locally adapted stands.
 const spacing=tileSize/4;
 const forest=[...kinds].some(kind=>forestStandTypes[kind]);
 let detailTriangles=0;
 if(forest){
  flushEcology('Frontier ecology');
  for(let row=0;row<2;row++)for(let col=0;col<2;col++)detailTriangles+=forestQuadrant(row,col);
  shadeForestFloor(tile);
 }
 for(let row=0;row<4;row++)for(let col=0;col<4;col++){
  const n=6100+(row*4+col)*40;
  const x=ox+(col-1.5+(random(n)-.5)*.69)*spacing;
  const z=oz+(row-1.5+(random(n+1)-.5)*.69)*spacing;
  const plot=frontierLand(x,z);
  if(!plot||plot.first<=.49||!clear(x,z,plot.primary.kind,7))continue;
  const facts=frontierTerrainFacts(x,z,plot);
  const habitat=frontierHabitat(plot,facts,frontierHabitatBias(x,z));
  const base=newFrontierBiomes[plot.primary.kind];
  if(forestStandTypes[plot.primary.kind])continue;
  if(!base&&(!habitat||habitat.cover<.22))continue;
  const accent=record.terrain?.habitatAccents?.[provinceAt(x)+','+provinceAt(z)]??0;
  const recipe=frontierRecipes[frontierRecipeAt(x,z)?.id];
  const plants=recipe?recipe.plants*frontierRecipeFade(x,z):0;
  const biome=plot.primary.kind,y=sandHeight(x,z);
  const pattern=base?frontierGroundPattern(plot.primary,x,z,y):.5;
  const density=base?frontierStandDensity[biome]*(.42+.86*pattern):.32+habitat.cover*.56;
  if(base&&views.length<3&&(biome==='dune'||biome==='caldera'||biome==='badland')&&
     y>(biome==='dune'?4.2:biome==='badland'?5.8:8))views.push({kind:biome,x,z,height:.8});
  // Leave enough room for the largest two-stem tree at the end of the batch.
  if(base&&detailTriangles>1320)continue;
  if(random(n+2)>density+accent+plants)continue;
  const yaw=Math.atan2(plot.primary.sine,plot.primary.cosine)+(random(n+3)-.5)*1.06;
  const local=habitat&&habitat.cover>=.22&&(!base||random(n+37)<habitat.cover*.53);
  const assets=local?frontierHabitats[habitat.habitat].assets:base.flora;
  let kind=assets[local?(random(n+4)<.42+accent?0:1):Math.floor(random(n+4)*assets.length)];
  if(!local&&biome==='rainwood'&&facts?.swale>.43)kind='ferns';
  if(!local&&biome==='bog'&&facts?.wetness>.63)kind='rush';
  if(!local&&biome==='tundra'&&facts?.exposed>.62)kind='slate';
  const start=positions.length/9;
  const fresh=!legacyPlacement&&!local&&facts?.amount>.75&&y>.19;
  const plantAccent=fresh&&habitatPlants[kind]&&accentPlants[biome]&&random(n+38)
   <(biome==='bog'?.20+.54*facts.wetness:biome==='tundra'?.51-.30*facts.exposed:.50);
  const stoneAccent=fresh&&habitatStone[kind]&&accentStones[biome]&&random(n+38)<.34;
  if(stoneAccent){
   accentStone(x,z,n,yaw,biome);
   if(positions.length/9===start)habitatRock(kind,x,z,n,yaw,biome);
  }
  else if(plantAccent)accentPlant(x,y-.09,z,n,yaw,biome);
  else if(habitatStone[kind])habitatRock(kind,x,z,n,yaw,base?biome:null);
  else if(habitatPlants[kind]){
   habitatPlant(kind,x,y-.09,z,n,yaw);
   if(base&&(kind==='flowers'||kind==='bunchgrass'||kind==='rush')&&pattern>.61){
    const distance=kind==='bunchgrass'?2.3:1.4;
    const px=x+Math.cos(yaw)*distance,pz=z-Math.sin(yaw)*distance;
    if(clear(px,pz,biome,4))habitatPlant(kind,px,sandHeight(px,pz)-.09,pz,n+1730,yaw+.63);
   }
  }
  else if(y>.19&&Math.abs(sandHeight(x+1,z)-sandHeight(x-1,z))<1.2&&
   Math.abs(sandHeight(x,z+1)-sandHeight(x,z-1))<1.2){
   habitatTree(kind,x,y,z,n,yaw);
  }
  if(base){
   const built=positions.length/9-start;
   detailTriangles+=built;
   if(built&&views.length<3&&(kind==='birch'||kind==='fir'||kind==='redstone'||kind==='scoria'))
    views.push({kind:biome,x,z,height:broadleaf[kind]?.height*.78||.9});
  }
 }
 for(let a=provinceAt(ox-tileSize/2);a<=provinceAt(ox+tileSize/2);a++){
  for(let b=provinceAt(oz-tileSize/2);b<=provinceAt(oz+tileSize/2);b++){
   const pool=frontierPoolForProvince(a,b);
   if(!pool||Math.abs(pool.x-ox)>=tileSize/2||Math.abs(pool.z-oz)>=tileSize/2)continue;
   for(let n=0;n<12;n++){
    const angle=n*2.39996+random(6880+n)*.33,r=7+random(6900+n)*5;
    const x=pool.x+Math.cos(angle)*r,z=pool.z+Math.sin(angle)*r,groundY=sandHeight(x,z);
    if(groundY>=pool.level-.12&&groundY<pool.level+.50&&clear(x,z,groundBiome(x,z)))
     habitatPlant('rush',x,groundY-.07,z,6920+n*40,angle);
   }
  }
 }
 flushEcology('Frontier ecology');
 function flushEcology(name,nearOnly=false){
  if(!positions.length)return;
  const geometry=new THREE.BufferGeometry(),baseInk=Float32Array.from(colors);
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new THREE.BufferAttribute(baseInk.slice(),3));
  geometry.computeVertexNormals();geometry.computeBoundingSphere();
  const material=new THREE.MeshLambertMaterial({vertexColors:true,flatShading:true,side:THREE.DoubleSide});
  const ecology=new THREE.Mesh(geometry,material);
  ecology.name=name;
  if(nearOnly){material.transparent=true;material.depthWrite=false}
  ecology.position.set(ox,0,oz);
  ecology.userData.temporary=true;
  root.add(ecology);
  if(windSpans.length){
   const attribute=/** @type {THREE.BufferAttribute} */ (geometry.attributes.position);
   attribute.setUsage(THREE.DynamicDrawUsage);
   for(const span of windSpans){
    span.rest=attribute.array.slice(span.start*3,span.end*3);
    span.previous=0;
   }
   geometry.boundingSphere.radius+=1.2;
   const field={mesh:ecology,nearOnly,attribute,spans:windSpans,ink:geometry.attributes.color,baseInk};
   (tile.windEcology??=[]).push(field);
   deformWindEcology(field,{x:ox,z:oz},ox,oz,{x:0,z:0},0,0);
  }
  positions=[];colors=[];windSpans=[];
 }
}
function shadeForestFloor(tile){
 const roofs=tile.forestShade;
 if(!roofs?.length)return;
 const pitch=tileSize/groundGrid,side=groundGrid+1;
 const x0=(tile.i-.5)*tileSize,z0=(tile.j-.5)*tileSize;
 const cover=new Float32Array(side*side);
 for(const {x,z,r,strength} of roofs){
  const reach=r+2.1;
  for(let row=Math.max(1,Math.ceil((z-reach-z0)/pitch));row<=Math.min(groundGrid-1,Math.floor((z+reach-z0)/pitch));row++){
   for(let col=Math.max(1,Math.ceil((x-reach-x0)/pitch));col<=Math.min(groundGrid-1,Math.floor((x+reach-x0)/pitch));col++){
    const at=row*side+col;
    if(tile.protectedGround[at])continue;
    const distance=Math.hypot(x-(x0+col*pitch),z-(z0+row*pitch));
    cover[at]=Math.max(cover[at],strength*(1-blendAt(distance,r*.39,reach)));
   }
  }
 }
 for(let at=0;at<cover.length;at++){
  const strength=cover[at];
  if(!strength)continue;
  tile.tint[at*3]*=1-strength;
  tile.tint[at*3+1]*=1-strength*.82;
  tile.tint[at*3+2]*=1-strength*.60;
 }
}
function tickWindEcology(tile,viewer){
 const fields=tile.windEcology;
 if(!fields||elapsed<(tile.nextWindEcology??0))return;
 tile.nextWindEcology=elapsed+.075;
 const x=tile.i*tileSize,z=tile.j*tileSize;
 for(const field of fields)if(field.nearOnly){
  const {center,radius}=field.mesh.geometry.boundingSphere;
  const range=Math.hypot(center.x+x-viewer.x,center.z+z-viewer.z)-radius;
  const opacity=Math.round(16*(1-blendAt(range,35,54)))/16;
  field.mesh.material.opacity=opacity;
  field.mesh.visible=opacity>0;
 }
 const near=Math.abs(x-viewer.x)<=102&&Math.abs(z-viewer.z)<=102;
 // Sample once for the tile. A moving phase gives nearby clumps a slight lag.
 const wind=near?fieldWindAt(Math.max(x-43,Math.min(x+43,viewer.x)),Math.max(z-43,Math.min(z+43,viewer.z))):{x:0,z:0,speed:0,gust:0};
 const force=blendAt(wind.speed+wind.gust,1,15);
 const crownForce=blendAt((wind.openSpeed??wind.speed)+(wind.openGust??wind.gust),1,19);
 const seasonKey=Math.floor(record.fieldMinutes/30)+'/'+iceRevision;
 for(const plants of fields)if(plants.mesh.visible&&(near||plants.seasonKey!==seasonKey||plants.settling)){
  plants.seasonKey=seasonKey;
  deformWindEcology(plants,viewer,x,z,wind,force,crownForce);
 }
}
function deformWindEcology(plants,viewer,x,z,wind,force,crownForce){
 const {attribute,spans,ink,baseInk}=plants,array=attribute.array;
 const seasonPeriod=Math.floor(record.fieldMinutes/180)+'/'+iceRevision;
 const rimePeriod=Math.floor(record.fieldMinutes/30)+'/'+iceRevision;
 let changed=false,inkDirty=false;
 plants.settling=false;
 for(const span of spans){
  const distance=Math.hypot(span.x-viewer.x,span.z-viewer.z);
  const falloff=1-blendAt(distance,44,72);
  const phase=elapsed*2.4-(span.x*wind.x+span.z*wind.z)*.17;
  const pressure=span.height>3?crownForce:force;
  const reach=span.bend*pressure*falloff*(.76+.24*Math.sin(phase));
  let goal=null;
  if(span.plant&&span.season!==seasonPeriod){
   span.season=seasonPeriod;span.cover=fieldPlantSeason(span.x,span.z,span.plant==='larch');
   for(const roof of span.rainCovers??[])roof.leaf=span.plant==='evergreen'?1:span.cover.deciduous;
   span.frozen=span.plant==='reed'&&fieldIceAt(span.x,span.z).covered;
   goal={...span.cover,frost:span.rime??0,frozen:Number(span.frozen)};
  }
  const tree=span.plant==='larch'||span.plant==='deciduous'||span.plant==='evergreen';
  if(tree&&span.rimePeriod!==rimePeriod){
   span.rimePeriod=rimePeriod;
   const coat=groundWinterAt(span.x,span.z);
   const step=Math.round(Math.max(coat.rime,.59*coat.glaze)*8)/8;
   if((span.rime??0)!==step){
    span.rime=step;
    goal={...span.cover,frost:step,frozen:Number(span.frozen)};
   }
  }
  const changedSeason=advanceSeasonAppearance(span,goal,elapsed);
  if(span.seasonAppearance?.from||reach>=.001)plants.settling=true;
  if(reach<.001&&span.previous===0&&!changedSeason)continue;
  span.previous=reach<.001?0:reach;
  const {rest,start,base,height,plant,canopyStart,foliage}=span,cover=span.seasonAppearance?.value;
  let crownIndex=0;
  for(let i=0;i<rest.length;i+=3){
   const lift=Math.max(0,Math.min(1.1,(rest[i+1]-base)/height));
   const offset=span.previous*lift*lift,k=start*3+i;
   const vertex=start+i/3,needles=plant==='larch'&&vertex>=canopyStart;
   while(foliage?.[crownIndex]&&vertex>=foliage[crownIndex].end)crownIndex++;
   const crown=foliage?.[crownIndex],leaves=crown&&vertex>=crown.start;
   const seasonal=cover&&(needles||leaves||plant==='reed'||plant==='understory');
   const short=seasonal&&!needles?(.45+.55*cover.leaf)*(1-.77*cover.snow)*(1-.37*cover.frozen):1;
   const width=cover&&leaves&&plant!=='evergreen'?.072+.928*cover.deciduous:cover&&needles?.12+.88*cover.deciduous:1;
   const localX=(leaves?crown.x:span.x)-x,localZ=(leaves?crown.z:span.z)-z;
   array[k]=localX+(rest[i]-localX)*width+wind.x*offset*short;
   array[k+1]=leaves?crown.y+(rest[i+1]-crown.y)*width-.24*lift*offset:
    base+(rest[i+1]-base-.24*lift*offset)*short;
   array[k+2]=localZ+(rest[i+2]-localZ)*width+wind.z*offset*short;
   if(changedSeason&&(seasonal||tree)){
    const fall=seasonal&&((leaves&&plant!=='evergreen')||needles)?cover.autumn*(.66+.30*Math.sin(vertex*.34)):0;
    const buds=seasonal&&leaves&&plant!=='evergreen'?cover.buds*(1-cover.deciduous)*lift:0;
    const dry=seasonal&&plant!=='evergreen'?Math.max(fall,(1-cover.leaf)*(leaves?.4:.75)):0;
    const snow=seasonal?cover.snow*(needles?.31:.45)*lift:0;
    const exposed=-(rest[i]+x-span.x)*wind.x-(rest[i+2]+z-span.z)*wind.z;
    const frozen=(cover?.frost??0)*blendAt(lift,.36,1)*(.32+.68*blendAt(exposed,-.22,.58));
    ink.setXYZ(vertex,baseInk[k]*(1-dry)+.45*dry+.22*buds+.38*snow+.42*frozen,
     baseInk[k+1]*(1-dry)+.23*dry+.17*buds+.41*snow+.52*frozen,
     baseInk[k+2]*(1-dry)+.08*dry+.06*buds+.48*snow+.59*frozen);
    inkDirty=true;
   }
  }
  changed=true;
 }
 if(changed)attribute.needsUpdate=true;
 if(inkDirty)ink.needsUpdate=true;
}
function frontierCanopyCover(x,z){
 const i=Math.floor(x/tileSize+.5),j=Math.floor(z/tileSize+.5);
 const dx=x-i*tileSize,dz=z-j*tileSize;
 let roof=null;
 for(let a=i-Number(dx< -39);a<=i+Number(dx>39);a++)for(let b=j-Number(dz< -39);b<=j+Number(dz>39);b++){
  const covers=loadedTiles.get(a+','+b)?.frontierCovers;
  if(!covers)continue;
  for(const shape of covers){
   const u=x-shape.x,v=z-shape.z;
   if(Math.abs(u)>5||Math.abs(v)>5)continue;
   if(shape.leaf>.16&&((u*shape.cos-v*shape.sin)/shape.a)**2+((u*shape.sin+v*shape.cos)/shape.b)**2<.86*shape.leaf)
    roof=Math.max(roof??shape.y,shape.y);
  }
 }
 return roof;
}

/** @type {{life: number, x?: number, y?: number, z?: number, angle?: number, fallen?: boolean}[]} */
const seasonLeafPool=Array.from({length:24},()=>({life:0}));
let leavesWorld,leavesMesh,nextSeasonLeaf,seasonLeafIndex;
function tickSeasonLeaves(p,dt){
 if(leavesWorld!==world){
  leavesWorld=world;leavesMesh=null;nextSeasonLeaf=0;seasonLeafIndex=0;
  for(const leaf of seasonLeafPool)leaf.life=0;
 }
 if(elapsed>=nextSeasonLeaf){
  nextSeasonLeaf=elapsed+.32;
  const date=fieldDateAt(record.fieldMinutes);
  const fall=blendAt(date.yearProgress,.67,.79)*(1-blendAt(date.yearProgress,.85,.93));
  if(fall>.11){
   const trees=[];
   for(const tile of loadedTiles.values())for(const tree of [...(tile.leafTrees??[]),...(tile.root.userData.leafTrees??[])])
    if((p.x-tree.x)**2+(p.z-tree.z)**2<23**2&&treeLeafStage(tree.x,tree.z,date).drop>.10)trees.push(tree);
   if(trees.length){
    const i=seasonLeafIndex++,tree=trees[i%trees.length],angle=i*2.39996;
    const leaf=seasonLeafPool[i%seasonLeafPool.length];
    leaf.x=tree.x+2.2*Math.cos(angle);leaf.z=tree.z+2.2*Math.sin(angle);
    leaf.y=sandHeight(tree.x,tree.z)+tree.h*.79;
    leaf.life=7+2.3*Math.sin(angle)**2;leaf.angle=angle;leaf.fallen=false;
   }
  }
 }
 const active=seasonLeafPool.some(leaf=>leaf.life>0);
 if(!active){if(leavesMesh)leavesMesh.visible=false;return}
 if(!leavesMesh){
  const g=new THREE.BufferGeometry();
  for(const attr of ['position','color'])
   g.setAttribute(attr,new THREE.BufferAttribute(new Float32Array(seasonLeafPool.length*9),3).setUsage(THREE.DynamicDrawUsage));
  leavesMesh=new THREE.Mesh(g,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide}));
  leavesMesh.frustumCulled=false;
  world.add(leavesMesh);
 }
 const wind=fieldWindAt(p.x,p.z),g=leavesMesh.geometry,{position,color}=g.attributes;
 let n=0;
 for(const leaf of seasonLeafPool){
  if(leaf.life<=0)continue;
  leaf.life-=dt;
  if(!leaf.fallen){
   const blow=.24*(wind.speed+wind.gust*.40);
   leaf.angle+=dt*4;
   leaf.x+=dt*(wind.x*blow+.6*Math.sin(leaf.angle));
   leaf.z+=dt*(wind.z*blow+.6*Math.cos(leaf.angle));
   leaf.y-=dt*(1.55+.46*Math.sin(leaf.angle));
   const floor=fieldStandingHeight(leaf.x,leaf.z)+.031;
   if(leaf.y<=floor){leaf.y=floor;leaf.fallen=true;leaf.life=Math.min(leaf.life,3.6)}
  }
  const dx=.14*Math.cos(leaf.angle),dz=.14*Math.sin(leaf.angle),tip=leaf.fallen?0:.11*Math.sin(leaf.angle*1.7);
  position.setXYZ(n,leaf.x-dx,leaf.y-tip,leaf.z-dz);
  position.setXYZ(n+1,leaf.x+dx,leaf.y+tip,leaf.z+dz);
  position.setXYZ(n+2,leaf.x-dz*.74,leaf.y+tip*.3,leaf.z+dx*.74);
  const ink=.46+.17*Math.sin(leaf.angle);
  for(let j=0;j<3;j++)color.setXYZ(n++,ink,.14+.21*ink,.032);
 }
 g.setDrawRange(0,n);position.needsUpdate=color.needsUpdate=true;leavesMesh.visible=n>0;
}

function fieldLogTop(log,step){
 const t=step/4;
 return THREE.MathUtils.lerp(log.a,log.b,t)+(step>0&&step<4?.15:0);
}
function fieldLogDeck(x,z){
 const tile=loadedTiles.get(Math.floor(x/tileSize+.5)+','+Math.floor(z/tileSize+.5));
 const log=tile?.logBridge;
 if(!log||log.washed)return null;
 const dx=x-log.x,dz=z-log.z;
 const u=dx*log.cos-dz*log.sin,v=dx*log.sin+dz*log.cos;
 if(Math.abs(u)>=log.half)return null;
 const t=.5+u/(2*log.half),section=Math.min(3,Math.floor(t*4)),fraction=t*4-section;
 if(Math.abs(v)>=log.width*(1-.20*t))return null;
 return THREE.MathUtils.lerp(fieldLogTop(log,section),fieldLogTop(log,section+1),fraction);
}
