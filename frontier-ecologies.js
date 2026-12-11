'use strict';

// Thin bedding, salt wrack and pale bark are laid into one mesh per tile.
function buildFrontierEcology(tile){
 const {i,j,root,site}=tile,ox=i*tileSize,oz=j*tileSize;
 const kinds=new Set();
 for(const dx of [-36,-12,12,36])for(const dz of [-36,-12,12,36]){
  const x=ox+dx,z=oz+dz,kind=groundBiome(x,z);
  if(frontierCatalog[kind])kinds.add(kind);
  const plot=frontierLand(x,z);
  if(frontierWeight(plot,'tidal')>.24&&frontierTerrainFacts(x,z,plot))kinds.add('tidal');
 }
 if(!kinds.size)return;

 const positions=[],colors=[],palette=new Map(),windSpans=[];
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
  if(site&&Math.hypot(x-site.x,z-site.z)<16+edge)return false;
  if(typeof frontierSiteClearing==='function'&&frontierSiteClearing(x,z))return false;
  return !settlementReserve(x,z)&&!districtReserve(tile.weirRoutes,x,z)&&
   !evaluationPathClearance(x,z)&&freightGroundWeight(x,z)<.24&&!quarryBed(x,z);
 }
 function stand(x,z,width,depth,yaw){
  if(tile.bodies.some(body=>Math.hypot(x-body.x,z-body.z)<.4+.45*Math.max(body.w,body.d)))return false;
  tile.bodies.push(solid(x,z,width,depth,yaw));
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
 function ring(x,y,z,width,depth,yaw,angles){
  const c=Math.cos(yaw),s=Math.sin(yaw);
  return angles.map(a=>{
   const u=Math.cos(a)*width,v=Math.sin(a)*depth;
   return [x+u*c+v*s,y,z+v*c-u*s];
  });
 }
 function skin(lower,upper,tints){
  for(let k=0;k<lower.length;k++){
   const next=(k+1)%lower.length;
   quad(lower[next],lower[k],upper[k],upper[next],tints[k%tints.length]);
  }
 }
 function top(edge,point,tints){
  for(let k=0;k<edge.length;k++)triangle(point,edge[(k+1)%edge.length],edge[k],tints[k%tints.length]);
 }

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

 function blade(x,y,z,yaw,length,width,rake,tint){
  const ux=Math.cos(yaw),uz=Math.sin(yaw),vx=-uz,vz=ux;
  const base=[x,y,z],midX=x+ux*length*rake*.43,midZ=z+uz*length*rake*.43;
  const h=y+length*.52,tip=[x+ux*length*rake,y+length,z+uz*length*rake];
  const a=[midX+vx*width,h,midZ+vz*width],b=[midX-vx*width,h,midZ-vz*width];
  const spine=[midX+ux*width*.39,h+width*.24,midZ+uz*width*.39];
  triangle(base,a,spine,tint);triangle(a,tip,spine,tint);
  triangle(base,spine,b,tint);triangle(b,spine,tip,tint);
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
   if(!stand(x,z,w*1.8,w*1.62,yaw))continue;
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
   const y=sandHeight(x,z),base=ring(x,y-.32,z,breadth,depth,yaw,ridgeAngles);
   const edge=ring(x-.29,y+.33+random(n+5)*1.06,z+.15,breadth*.76,depth*.73,yaw,ridgeAngles);
   if(!stand(x,z,breadth*1.3,depth*1.34,yaw))continue;
   skin(base,edge,[0x546273,0x687786,0x85939a]);
   top(edge,[x-.31,y+1.58,z+.16],[0x8798a4,0x748491,0xa1aeb5]);
  }
 }
 if(kinds.has('frostwood')){
  for(const {x,z,n} of scatters(5710,4,'frostwood')){
   const h=2.3+random(n+3)*4.1,w=.55+h*.12,y=sandHeight(x,z),yaw=random(n+4)*6.28;
   if(!stand(x,z,.48,.48,yaw))continue;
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
 if(!positions.length)return;
 const geometry=new THREE.BufferGeometry();
 geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
 geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
 geometry.computeVertexNormals();geometry.computeBoundingSphere();
 const material=new THREE.MeshLambertMaterial({vertexColors:true,flatShading:true,side:THREE.DoubleSide});
 const ecology=new THREE.Mesh(geometry,material);
 ecology.name='Frontier ecology';
 ecology.position.set(ox,0,oz);
 ecology.userData.temporary=true;
 root.add(ecology);
 if(windSpans.length){
  const attribute=geometry.attributes.position;
  attribute.setUsage(THREE.DynamicDrawUsage);
  // Skin only the flexible vertices. Static rocks and wrack keep their original data.
  for(const span of windSpans){
   span.rest=attribute.array.slice(span.start*3,span.end*3);
   span.previous=0;
  }
  geometry.boundingSphere.radius+=1.2;
  tile.windEcology={attribute,spans:windSpans,next:0,ink:geometry.attributes.color,baseInk:colors};
 }
}
function tickWindEcology(tile,viewer){
 const plants=tile.windEcology;
 if(!plants||elapsed<plants.next)return;
 plants.next=elapsed+.075;
 const x=tile.i*tileSize,z=tile.j*tileSize;
 if(Math.abs(x-viewer.x)>102||Math.abs(z-viewer.z)>102)return;
 // Sample once for the tile. A moving phase gives nearby clumps a slight lag.
 const wind=fieldWindAt(Math.max(x-43,Math.min(x+43,viewer.x)),Math.max(z-43,Math.min(z+43,viewer.z)));
 const force=blendAt(wind.speed+wind.gust,1,15);
 const crownForce=blendAt((wind.openSpeed??wind.speed)+(wind.openGust??wind.gust),1,19);
 const {attribute,spans,ink,baseInk}=plants,array=attribute.array;
 let changed=false,inkDirty=false;
 for(const span of spans){
  const distance=Math.hypot(span.x-viewer.x,span.z-viewer.z);
  const falloff=1-blendAt(distance,44,72);
  const phase=elapsed*2.4-(span.x*wind.x+span.z*wind.z)*.17;
  const pressure=span.height>3?crownForce:force;
  const reach=span.bend*pressure*falloff*(.76+.24*Math.sin(phase));
  const period=Math.floor(record.fieldMinutes/180)+'/'+iceRevision;
  const changedSeason=span.plant&&distance<74&&span.season!==period;
  if(changedSeason){
   span.season=period;span.cover=fieldPlantSeason(span.x,span.z,span.plant==='larch');
   for(const roof of span.rainCovers??[])roof.leaf=span.plant==='evergreen'?1:span.cover.deciduous;
   span.frozen=span.plant==='reed'&&fieldIceAt(span.x,span.z).covered;
  }
  if(reach<.001&&span.previous===0&&!changedSeason)continue;
  span.previous=reach<.001?0:reach;
  const {rest,start,base,height,plant,cover,canopyStart,foliage}=span;
  let crownIndex=0;
  for(let i=0;i<rest.length;i+=3){
   const lift=Math.max(0,Math.min(1.1,(rest[i+1]-base)/height));
   const offset=span.previous*lift*lift,k=start*3+i;
   const vertex=start+i/3,needles=plant==='larch'&&vertex>=canopyStart;
   while(foliage?.[crownIndex]&&vertex>=foliage[crownIndex].end)crownIndex++;
   const crown=foliage?.[crownIndex],leaves=crown&&vertex>=crown.start;
   const seasonal=cover&&(needles||leaves||plant==='reed'||plant==='understory');
   const short=seasonal&&!needles?(.45+.55*cover.leaf)*(1-.77*cover.snow)*(span.frozen?.63:1):1;
   const width=cover&&leaves&&plant!=='evergreen'?.072+.928*cover.deciduous:cover&&needles?.12+.88*cover.deciduous:1;
   const localX=(leaves?crown.x:span.x)-x,localZ=(leaves?crown.z:span.z)-z;
   array[k]=localX+(rest[i]-localX)*width+wind.x*offset*short;
   array[k+1]=leaves?crown.y+(rest[i+1]-crown.y)*width-.24*lift*offset:
    base+(rest[i+1]-base-.24*lift*offset)*short;
   array[k+2]=localZ+(rest[i+2]-localZ)*width+wind.z*offset*short;
   if(changedSeason&&seasonal){
    const fall=((leaves&&plant!=='evergreen')||needles)?cover.autumn*(.66+.30*Math.sin(vertex*.34)):0;
    const buds=leaves&&plant!=='evergreen'?cover.buds*(1-cover.deciduous)*lift:0;
    const dry=plant==='evergreen'?0:Math.max(fall,(1-cover.leaf)*(leaves?.4:.75));
    const frost=cover.snow*(needles?.31:.45)*lift;
    ink.setXYZ(vertex,baseInk[k]*(1-dry)+.45*dry+.22*buds+.38*frost,
     baseInk[k+1]*(1-dry)+.23*dry+.17*buds+.41*frost,baseInk[k+2]*(1-dry)+.08*dry+.06*buds+.48*frost);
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
