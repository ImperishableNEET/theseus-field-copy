// Crossing the tomb changes location within the same walkable world.
const cryptMouth={x:-17,z:-64.3};
const sandColor=new THREE.Color(0xcda36e), peatColor=new THREE.Color(0x557653), chalkColor=new THREE.Color(0xb9b3a6);
const daylight=[0xceb699,0x94afad,0xb5aabc].map(n=>new THREE.Color(n));
const moonlight=[0x434c66,0x344e59,0x524b63].map(n=>new THREE.Color(n));
let waterMaterial;
function reedGate(){
 // A fixed place for this cartridge, between the reed beds and the chalk hills.
 return {x:45+(record.seed%151),z:-520-Math.floor(record.seed/151)%45};
}
// Keep the hand-built valley and the reed door in their established biomes.
 // Beyond them, broad seeded temperature/moisture patches meet across both axes.
 function climateNoise(x,z,salt){
 const i=Math.floor(x),j=Math.floor(z),u=blendAt(x-i,0,1),v=blendAt(z-j,0,1);
 const a=THREE.MathUtils.lerp(tileNoise(i,j,salt),tileNoise(i+1,j,salt),u);
 const b=THREE.MathUtils.lerp(tileNoise(i,j+1,salt),tileNoise(i+1,j+1,salt),u);
 return THREE.MathUtils.lerp(a,b,v);
 }
 function latitude(x,z){
 const valley=-z+18*Math.sin(x*.015)+12*Math.sin(z*.021);
 const outside=blendAt(Math.max(Math.abs(x)-220, z-95, -z-760),0,220);
 if(!outside)return valley;
 const warp=climateNoise(x/185,z/185,303)*.68;
 const field=climateNoise(x/330+warp,z/330-warp,87)*1050;
 return THREE.MathUtils.lerp(valley,field,outside);
 }
function blendAt(v,a,b){const t=Math.max(0,Math.min(1,(v-a)/(b-a)));return t*t*(3-2*t)}
const basaltTint=new THREE.Color(0x65636b),orchardTint=new THREE.Color(0x868c70);
const copperTint=new THREE.Color(0xb2765a),frostTint=new THREE.Color(0x91aeb0);
const frontierSky=[0xb19b92,0xa7afb0,0x544658,0x425162].map(v=>new THREE.Color(v));
const uplandSky=[0xc9a697,0xadc0c5,0x5a4557,0x445b6f].map(v=>new THREE.Color(v));
const districtNames={copper:'The Copper Ribs',frost:'The Rime Downs',basalt:'The Cinder Steps',orchard:'The Glass Orchard',chalk:'The chalk choir',wood:'The drowned wood'};
function district(x,z){
 const kind=groundBiome(x,z);
 if(frontierCatalog[kind]){
  const habitat=frontierHabitatAt(x,z);
  return habitat?.cover>.49?frontierHabitats[habitat.habitat].name:frontierCatalog[kind].name;
 }
 return districtNames[kind]??null;
}
function updateHorizon(p){
 // Keep the landmark at world depth so intervening ground can cover it.
 towerBody.position.x=peak.x;
 towerBody.position.z=peak.z;
 const tile=loadedTiles.get(tileX+','+tileZ),s=tile?.site;
 if(s?.kind===0&&record.survey[s.id]?.bearingShift){
  const mark=tile.parts.mark,fade=1-blendAt(Math.hypot(p.x-s.x,p.z-s.z),19,27);
  const depth=Math.hypot(towerBody.position.x-mark.x,towerBody.position.z-mark.z);
  const offset=fade*3.2*s.scale*depth/mark.range;
  towerBody.position.x+=Math.cos(s.angle)*offset;
  towerBody.position.z-=Math.sin(s.angle)*offset;
 }
 updateFieldSky(p,latitude(p.x,p.z),frontierMix(p.x,p.z),uplandMix(p.x,p.z),frontierLand(p.x,p.z));
 const region=district(p.x,p.z);
 if(!currentLandmark&&!visit)$('area').textContent=region||(Math.hypot(p.x,p.z)>105?'The outer sands':'The salt basin');
}
// Two silhouettes on one 64-square cutout sheet. Pixel spans keep the tips
// opaque under nearest sampling; the open slots between limbs stay transparent.
function wetwoodMaterial(){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=64;
 const ink=canvas.getContext('2d'),image=ink.createImageData(64,64);
 const palette=[0x4e4940,0x776c56,0x9b9276,0x304740,0x405948,0x526953,0x687b60,0x829071];
 for(let plate=0;plate<2;plate++){
  function stroke(x,y,ex,ey,width,tipWidth,color){
   const dx=ex-x,dy=ey-y,n=Math.max(1,Math.ceil(Math.max(Math.abs(dx),Math.abs(dy))*1.6));
   for(let i=0;i<=n;i++){
    const t=i/n,px=Math.round(x+dx*t),py=Math.round(y+dy*t),r=Math.max(0,(width+(tipWidth-width)*t-1)*.5);
    for(let yy=Math.round(py-r);yy<=Math.round(py+r);yy++)for(let xx=Math.round(px-r);xx<=Math.round(px+r);xx++){
     if(xx<0||xx>=32||yy<0||yy>=64)continue;
     const k=4*(yy*64+plate*32+xx),c=palette[color];
     image.data[k]=c>>16;image.data[k+1]=c>>8&255;image.data[k+2]=c&255;image.data[k+3]=255;
    }
   }
  }
  const bend=plate?3:-3;
  stroke(15,63,16,40,5,3,0);stroke(16,40,16+bend,22,3,2,0);
  stroke(16+bend,22,16+bend*2,5,2,1,1);
  stroke(11,63,16,52,2,2,1);stroke(19,63,15,47,2,1,1);
  stroke(15,56,16,43,1,1,2);
  // Branches are staggered round the leader, with one broken low limb.
  stroke(15,46,plate?22:8,42,2,1,1);
  const limbs=plate?[[42,1,12],[34,-1,13],[30,1,11],[22,-1,10],[17,1,8],[12,-1,6],[8,1,4]]:
                    [[40,-1,13],[34,1,14],[27,-1,12],[22,1,11],[16,-1,9],[12,1,7],[8,-1,5]];
  for(const [y,side,reach] of limbs){
   const x=16+bend*(43-y)/24;
   stroke(x,y+3,x+side*reach,y-3,2,1,1);
   for(let j=1;j<=5;j++){
    const t=j/5,bx=x+side*reach*t,by=y+1-4*t;
    const rise=(2+3*Math.sin(t*2.8))*(reach/13);
    stroke(bx-side*2,by+1,bx+side*2,by-rise,4,1,4);
    stroke(bx,by+1,bx+side*2,by+3+(j%2),3,1,3);
    stroke(bx-side,by,bx+side*2,by-rise,2,1,j%3?5:6);
    if(j%2)stroke(bx,by-rise+1,bx+side,by-rise,1,1,6);
   }
  }
  stroke(16+bend*1.75,10,16+bend*2+1,3,3,1,5);
 }
 ink.putImageData(image,0,0);
 const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;
 map.magFilter=THREE.NearestFilter;map.minFilter=THREE.NearestMipmapLinearFilter;
 const material=new THREE.MeshBasicMaterial({map,side:THREE.DoubleSide,alphaTest:.42});
 material.userData.cameraMask=image;return material;
}
function wetwoodGeometry(){
 return geo('reed-bank cedar',()=>{
  const p=[],uv=[],idx=[];
  // Fold each painted profile lengthwise so a branch end has some parallax.
  for(let plane=0;plane<2;plane++){
   const start=p.length/3;
   for(let k=0;k<3;k++){
    const lateral=(k-1)*1.34,offset=k===1?0:.20;
    const x=plane?offset:lateral,z=plane?lateral:offset;
    p.push(x,-.035,z,x,1.15,z);
    const u=(plane*32+.5+15.5*k)/64;uv.push(u,.5/64,u,63.5/64);
   }
   for(let k=0;k<2;k++){const a=start+2*k;idx.push(a,a+1,a+2,a+2,a+1,a+3)}
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();return g;
 });
}
function rimeLeafGeometry(){
 return geo('rime leaf',()=>{
  const leaf=new THREE.BufferGeometry();
  leaf.setAttribute('position',new THREE.Float32BufferAttribute([
   0,0,0, -.56,.39,0, .52,.44,0, .20,1,0, 0,.44,.24
  ],3));
  leaf.setIndex([0,4,1,0,2,4,1,4,3,4,2,3]);
  leaf.computeVertexNormals();
  return leaf;
 });
}
function dressRegion(tile){
 const {i,j,root,bodies}=tile;
 const grass=[],origin=reedGate(), batches=new Map(), transform=new THREE.Object3D();
 function add(key,geometry,tint,x,y,z,w,h,d,yaw=0,tilt=0,tree=null){
 let batch=batches.get(key);
 if(!batch){batch={geometry,tint,instances:[]};batches.set(key,batch)}
 transform.position.set(x,y,z);transform.rotation.set(0,yaw,tilt);transform.scale.set(w,h,d);transform.updateMatrix();batch.instances.push(transform.matrix.clone());
 if(tree)(batch.trees??=[]).push(tree);
 }
 const cube=geo('box',()=>new THREE.BoxGeometry()),boulder=geo('rock',()=>new THREE.IcosahedronGeometry(1,0));
 const landmark=remoteSite(i,j);
 const watercourses=tileWeirRoutes(i,j);
 function streamClear(x,z){
  const section=groundWeir(x,z,watercourses);
  return (!section||section.r>section.halfWidth+4.5)&&!districtReserve(watercourses,x,z);
 }
 function openGround(x,z){
  return lakeDistance(x,z)>=1.24&&Math.hypot(x-origin.x,z-origin.z)>=14&&
   (!landmark||Math.hypot(x-landmark.x,z-landmark.z)>=14)&&!evaluationPathClearance(x,z)&&
   freightGroundWeight(x,z)<.60&&!quarryBed(x,z)&&streamClear(x,z)&&!frontierSiteClearing(x,z);
 }
 const length=Math.hypot(peak.x-origin.x,peak.z-origin.z);
 const sightX=(peak.x-origin.x)/length,sightZ=(peak.z-origin.z)/length;
 for(let n=0;n<46;n++){
 const salt=20+n*5,x=(i+tileNoise(i,j,salt)-.5)*tileSize,z=(j+tileNoise(i,j,salt+1)-.5)*tileSize;
 const v=latitude(x,z),y=sandHeight(x,z),r=tileNoise(i,j,salt+2),a=tileNoise(i,j,salt+3)*Math.PI*2;
 const bank=lakeDistance(x,z);
 if(bank>.94&&bank<1.28)grass.push({x,z,h:1.0+r*.45});
 if(bank<1.24||Math.hypot(x-origin.x,z-origin.z)<14||landmark&&Math.hypot(x-landmark.x,z-landmark.z)<11)continue;
 if(evaluationPathClearance(x,z)||freightGroundWeight(x,z)>.60||quarryBed(x,z)||!streamClear(x,z))continue;
 if(frontierLand(x,z)?.first>.49||frontierSiteClearing(x,z))continue;
 const upland=uplandMix(x,z),shape=tileNoise(i,j,salt+4);
 if(Math.abs(upland)>.22+r*.48){
  if(!openGround(x,z))continue;
  if(upland>0&&n%4===0){
   // Sandstone fins run along the beds with a dark seam between the plates.
   const yaw=-.69+(a-Math.PI)*.14;
   for(let k=0;k<2+Math.floor(3*shape);k++){
    const fx=x+k*2.1*Math.cos(yaw),fz=z-k*2.1*Math.sin(yaw);
    if(!openGround(fx,fz))continue;
    const base=sandHeight(fx,fz),reach=.95+shape*.65,depth=.36+r*.52,tilt=(shape-.45)*.42;
    const raw=(2.0+r*4.1)*(.58+.42*Math.sin(1+k*.78+shape));
    const rise=h=>h*.37+.851*Math.hypot(h*.60*Math.cos(tilt),reach*Math.sin(tilt));
    const approach=Math.abs(sandHeight(fx+Math.sin(yaw)*1.25,fz+Math.cos(yaw)*1.25)-
     sandHeight(fx-Math.sin(yaw)*1.25,fz-Math.cos(yaw)*1.25));
    const challenge=k===0&&depth<.65&&approach<.20?tileNoise(i,j,salt+430):1;
    const desired=horseReadableObstacleHeight(rise(raw),challenge);
    const h=raw*desired/rise(raw),top=base+rise(h);
    add('copper-fin',boulder,0xb87a59,fx,base+h*.37,fz,reach,h*.60,depth,yaw,tilt);
    add('copper-seam',boulder,0x63464c,fx,base+h*.32,fz,reach*.97,.20,depth*1.04,yaw);
    bodies.push(solid(fx,fz,reach*1.5,depth*1.5,yaw,top-base<horseHurdleLimit?top:undefined));
   }
  }else if(upland<0){
   if(n%5===0){
    const h=.72+shape*1.7,w=1+r*2.3;
    add('rime-boulder',boulder,0x71888e,x,y+.24,z,w,h,w*.63,a,.21*r);
    add('rime-cap',boulder,0xd3ded2,x+.19,y+h*.73,z,w*.87,h*.48,w*.56,a,-.14*shape);
    bodies.push(solid(x,z,w*1.2,w*.7,a));
   }else{
    // Sheltered clumps grow upright. Exposed blades fan out downwind.
    const exposure=blendAt(.66*climateNoise(x/82,z/82,472)+.34*shape,.36,.65);
    const height=(.58+r*.62)*(1-.38*exposure),spread=1.15-.66*exposure;
    const leaf=rimeLeafGeometry();
    for(let k=0;k<3;k++){
     const blade=k-1,heading=a*(1-exposure)+.63*exposure+blade*spread;
     const h=height*(1-Math.abs(blade)*(.20-.11*shape)),rake=.17+.77*exposure+Math.abs(blade)*.23;
     add('rime-sedge',leaf,0x9cae99,x+blade*.07,y-.02,z,.12+shape*.08,h,.24,heading,-rake);
    }
   }
  }
  continue;
 }
 const mix=frontierMix(x,z);
 if(Math.abs(mix)>.22+r*.55){
  if(mix>0){
   if(n%4===0){
    const hex=geo('basalt column',()=>new THREE.CylinderGeometry(1,1,1,6));
    for(let k=0;k<5;k++){
     const cx=x+Math.cos(k*2.4)*k*.65,cz=z+Math.sin(k*2.4)*k*.65;
     if(!streamClear(cx,cz))continue;
     const h=1.3+(5-k)*(.5+r),base=sandHeight(cx,cz);
     add('basalt',hex,0x484852,cx,base+h*.47,cz,.95,h,.94,a);
     add('fracture',hex,0x766d73,cx,base+h*.93,cz,.92,.16,.92,a);
     bodies.push(solid(cx,cz,1.45,1.45));
    }
   }
  }else if(n%3===0){
   // Small staggered planting rows survive as the orchard overtakes the grafting grounds.
   for(let k=0;k<3;k++){
    const tx=x+(k-1)*(4.7+r)+.44*Math.sin(a+k),tz=z+1.3*(k-1)+.71*Math.cos(a+k);
    if(!streamClear(tx,tz)||landmark&&Math.hypot(tx-landmark.x,tz-landmark.z)<9)continue;
    const base=sandHeight(tx,tz),h=2.1+r*1.8+.43*Math.sin(k+a);
    add('pearwood',cube,0x94887a,tx,base+h*.46,tz,.42,h,.45,a,.09);
    bodies.push(registerPassageBody(tile,solid(tx,tz,.60,.60),true));
    (root.userData.leafTrees??=[]).push({x:tx,z:tz,h:h*1.2});
    for(const side of [-1,1]){
     const reach=.71+.36*Math.cos(k+side);
     add('pearwood',cube,0x94887a,tx+side*.68,base+h*.89,tz,.25,h*.64,.28,0,-side*.72);
     add('pear-crown',boulder,0xb7ba9f,tx+side*1.32,base+h*1.12,tz,1.44,.61,1.32,a,0,{x:tx,z:tz});
     add('pear-shade',boulder,0x859a83,tx+side*reach,base+h*1.03,tz+.84,1.12,.49,.93,a,0,{x:tx,z:tz});
     add('pear-bud',boulder,0xe0bcb4,tx+side*1.42,base+h*.99,tz+.64,.20,.29,.22,a,0,{x:tx,z:tz,bud:true});
    }
   }
  }
  continue;
 }
 if(v>355+r*55&&v<630+r*60){
 if(n%4===0){
 const ridge=rootRidgeAt(x,z);
 if(reedAlley(x,z)||ridge&&(ridgeClearing(ridge,x,z)||rootCrossSection(ridge,x,z).height>.55))continue;
 // Leave an open channel aligned with the tower when the player emerges.
 const dx=x-origin.x,dz=z-origin.z,along=dx*sightX+dz*sightZ;
 if(along>0&&along<138&&Math.abs(dx*sightZ-dz*sightX)<6+along*.047)continue;
 bodies.push(registerPassageBody(tile,solid(x,z,.57,.54),true));
 const h=4+5*r;add('wetwood',wetwoodGeometry(),0xffffff,x,y,z,(2.1+r)*(.90+.17*Math.cos(a)),h*1.14,(1.9+r)*(.93+.15*Math.sin(a)),a);
 }else grass.push({x,z,h:1+r*.55});
 }else if(v>653+r*35&&n%3===0){
 // Low bedding shelves alternate with standing chalk stacks across a whole slope.
 if(climateNoise(x/97,z/97,1161)>.55){
  const extent=2.4+2*r,yaw=.34+shape*.28;
  const cap=.32*.851,raw=.75+shape*1.1;
  const height=(horseReadableObstacleHeight(raw*.76+cap)-cap)/.76;
  add('chalk-bed',boulder,0xb7b3aa,x,y+height*.3,z,extent,height,.92+r,yaw);
  add('chalk-cap',boulder,0xe0d9bc,x+.20,y+height*.76,z,extent*.91,.32,.96+r,yaw);
  const top=y+height*.76+.32*.851;
  bodies.push(solid(x,z,extent*1.55,1.37+r,yaw,top-y<horseHurdleLimit?top:undefined));continue;
 }
 bodies.push(solid(x,z,1.65+r,1.4+r));
 const h=2+r*9;
 add('chalk',boulder,0xd4cfc2,x,y+h*.42,z,1.3+r,h*.67,1+r,a,r*.13);
 add('stripe',boulder,0x7e7780,x,y+h*.3,z,1.45+r,.32,1.1+r,a);
 }else if(v<300&&n%4===0&&Math.hypot(x,z)>190&&climateNoise(x/115,z/115,1165)>.62){
  // Salt breaks into tilted plates along the margin of an old pan.
  const strike=shape*.55+.4;
  for(let k=0;k<2;k++){
   const px=x+k*(1+r)*Math.cos(strike),pz=z-k*(1+r)*Math.sin(strike);
   if(openGround(px,pz))add('pan-crust',boulder,0xd3ba99,px,sandHeight(px,pz)+.07,pz,1.25+r,.16,.59+r*.36,strike,.09);
  }
 }
 }
  // Buried bark only breaks the surface along the three raised toes. Fit each
 // sliver to both terrain samples so it stays attached on the sloping approach.
 const ridge=rootRidgeAt(i*tileSize,j*tileSize);
 const nearbyRidges=new Set();
 for(const dx of [-47,47])for(const dz of [-47,47]){
  const r=rootRidgeAt(i*tileSize+dx,j*tileSize+dz);if(r)nearbyRidges.add(r);
 }
 if(ridge)nearbyRidges.add(ridge);
 for(const r of nearbyRidges){
  const target=r.reed?origin:peak,dist=Math.hypot(target.x-r.x,target.z-r.z),ux=(target.x-r.x)/dist,uz=(target.z-r.z)/dist;
  for(let n=-42;n<=14;n+=2.35)for(const branch of [-1,0,1]){
   const flare=blendAt(-n,7,46),across=branch*(2.5+12*flare)+2.5*Math.sin(n*.074)*flare;
   const x=r.x+n*ux+across*uz,z=r.z+n*uz-across*ux;
   if(Math.floor(x/tileSize+.5)!==i||Math.floor(z/tileSize+.5)!==j||rootCrossSection(r,x,z).height<.5)continue;
   const h=sandHeight(x,z),ahead=sandHeight(x+ux,z+uz),back=sandHeight(x-ux,z-uz);
   transform.position.set(x,h+.035,z);transform.rotation.set(-Math.atan2(ahead-back,2),Math.atan2(ux,uz),0,'YXZ');
   transform.scale.set(.22+.10*flare,.15,1.45);transform.updateMatrix();
   if(!batches.has('root-bark'))batches.set('root-bark',{geometry:boulder,tint:0x655648,instances:[]});
   batches.get('root-bark').instances.push(transform.matrix.clone());
  }
 }
 plantGrass(root,grass);
 for(const [key,b] of batches){
 const matKey='region-'+key;if(!materials.has(matKey))materials.set(matKey,key==='wetwood'?wetwoodMaterial():new THREE.MeshLambertMaterial({color:b.tint,flatShading:true,vertexColors:!!b.geometry.attributes.color,side:key==='rime-sedge'?THREE.DoubleSide:THREE.FrontSide}));
 const mesh=new THREE.InstancedMesh(b.geometry,materials.get(matKey),b.instances.length);b.instances.forEach((m,n)=>mesh.setMatrixAt(n,m));
 // Keep bark tracing the terrain. Discrete plants and stones can dissolve with distance.
 if(key!=='root-bark')mesh.userData.sceneryFade=true;
 root.add(mesh);
 if(b.trees)(root.userData.seasonTrees??=[]).push({mesh,trees:b.trees,matrices:b.instances});
 }
 // Sample a continuous flood level at shared tile edges; dry margins sink below ground.
 const tileCenterX=i*tileSize,tileCenterZ=j*tileSize,halfTile=tileSize*.5;
 const west=tileCenterX-halfTile,east=tileCenterX+halfTile;
 const north=tileCenterZ-halfTile,south=tileCenterZ+halfTile;
 const lakeCenter=lakeside?.center;
 const clearOfLake=!lakeCenter||Math.abs(tileCenterX-lakeCenter.x)>halfTile+60||
  Math.abs(tileCenterZ-lakeCenter.z)>halfTile+60;
 // Inside the valley latitude differs from -z by at most 30. Outside it
 // the climate blends with seeded noise, so the tile still needs sampling.
 const insideValley=west>=-220&&east<=220&&north>=-760&&south<=95;
 if(clearOfLake&&insideValley&&(-north+30<=365||-south-30>=690))return;
 const segments=watercourses.length?32:12;
 const surface=new THREE.PlaneGeometry(tileSize,tileSize,segments,segments);surface.rotateX(-Math.PI/2);
 const vertices=surface.attributes.position;let flooded=false;
 for(let k=0;k<vertices.count;k++){
 const x=tileCenterX+vertices.getX(k),z=tileCenterZ+vertices.getZ(k),v=latitude(x,z);
 const outer=frontierLand(x,z);
 const wet=v>365&&v<690?blendAt(v,365,447)*(1-blendAt(v,610,690))*
  (1-Math.abs(frontierMix(x,z)))*(1-Math.abs(uplandMix(x,z)))*(1-blendAt(outer?.first??0,.31,.66)):0;
 const fill=clearOfLake?wet:Math.max(wet,1-blendAt(lakeDistance(x,z),1.18,1.52));
 const stream=groundWeir(x,z,watercourses);
 const level=-.5+fill*.98-.98*blendAt(outer?.first??0,.37,.66);
 if(stream&&stream.r<stream.halfWidth+5.8)vertices.setY(k,Math.min(level,stream.y-1.25));
 else vertices.setY(k,level);
 if(fill>.35)flooded=true;
 }
 if(flooded){
 waterMaterial??=rippleMaterial(new THREE.MeshLambertMaterial({color:0x548087,transparent:true,opacity:.74}));
 const water=new THREE.Mesh(surface,waterMaterial);water.userData.waterSurface=true;root.userData.water=water;
 water.position.set(tileCenterX,0,tileCenterZ);water.userData.surfaceGrid={segments,west,north,spacing:tileSize/segments};root.add(water);
 }else surface.dispose();
}

const pearSeasonMatrix=new THREE.Matrix4(),pearSeasonScale=new THREE.Matrix4(),pearSeasonInk=new THREE.Color();
function tickPearSeason(tile){
 const batches=tile.root.userData.seasonTrees;
 if(!batches||elapsed<(tile.nextPearAppearance??0))return;
 const date=fieldDateAt(record.fieldMinutes);
 if(tile.pearDay===date.day&&!tile.pearAnimating)return;
 const refresh=tile.pearDay!==date.day;
 tile.pearDay=date.day;
 tile.nextPearAppearance=elapsed+.07;
 tile.pearAnimating=false;
 for(const {mesh,trees,matrices} of batches){
  let changed=false;
  for(let i=0;i<trees.length;i++){
   const tree=trees[i],target=refresh?treeLeafStage(tree.x,tree.z,date):null;
   if(!advanceSeasonAppearance(tree,target,elapsed))continue;
   tile.pearAnimating||=Boolean(tree.seasonAppearance.from);changed=true;
   const stage=tree.seasonAppearance.value;
   const width=Math.max(.001,tree.bud?stage.buds:.08+.92*stage.leaf);
   pearSeasonMatrix.copy(matrices[i]).multiply(pearSeasonScale.makeScale(width,width,width));
   mesh.setMatrixAt(i,pearSeasonMatrix);
   const autumn=tree.bud?0:stage.color;
   pearSeasonInk.setRGB(1+.49*autumn,1-.38*autumn,1-.72*autumn);
   mesh.setColorAt(i,pearSeasonInk);
  }
  if(changed)mesh.instanceMatrix.needsUpdate=mesh.instanceColor.needsUpdate=true;
 }
}
