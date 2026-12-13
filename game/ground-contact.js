'use strict';
const grassPatches=new Map();
const grassMaterial=new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide,flatShading:true});
let nextRustle=0;
const traversalMix={
 bootSand:[3,.115],bootGrass:[3,.105],bootStone:[3,.145],
 bootWater:[3,.185],bootTimber:[3,.136],coatTurn:[2,.145],
 reedBrush:[3,.077],reedCut:[2,.124],strapTight:[1,.082],strapLoose:[1,.067],
 gritSlide:[3,.089],stoneSlide:[3,.082]
};
function playTraversalCue(kind,effort,side=0){
 const [takes,gain]=traversalMix[kind];
 // Match the ambient and combat Foley's mixer and mute behavior.
 if(!fieldSamples[kind+'0'])return false;
 if(audio?.state!=='running'||!soundOn||overlay)return true;
 const variants=rig.traversalVariants??={};
 const count=variants[kind]??0;
 variants[kind]=count+1;
 const pitch=[192,201,196,189,204][count%5];
 playFoley(kind+(count%takes),audio.currentTime,pitch-Math.round(effort*3),gain*effort,side*.055);
 return true;
}
// Loose surface, separate from standing water. A future cover (snow or ice)
// can replace the exposed profile at contact without changing actor code.
const fieldSurfaces={
 snow:{cue:'bootSand',stamp:.77,life:37,dust:0},
 ice:{cue:'bootStone',stamp:0,dust:0},
 mud:{cue:'bootGrass',stamp:.68,life:36,dust:0},
 sand:{cue:'bootSand',stamp:.50,life:26,dust:1,tint:0xf1ca8b},
 chalk:{cue:'bootSand',stamp:.29,life:21,dust:.76,tint:0xefe5c9},
 copper:{cue:'bootSand',stamp:.34,life:22,dust:.72,tint:0xd58d5e},
 tidal:{cue:'bootSand',stamp:.62,life:21,dust:.24,tint:0xc8b594},
 frost:{cue:'bootSand',stamp:.31,life:24,dust:.19,tint:0xcac6b6},
 wood:{cue:'bootGrass',stamp:.61,life:38,dust:0},
 canopy:{cue:'bootGrass',stamp:.28,life:21,dust:0},
 orchard:{cue:'bootGrass',stamp:.42,life:21,dust:0},
 grass:{cue:'bootGrass',stamp:.29,life:23,dust:0},
 peat:{cue:'bootGrass',stamp:.63,life:35,dust:0},
 grit:{cue:'bootStone',stamp:.22,life:19,dust:.62,tint:0xab947e},
 stone:{cue:'bootStone',stamp:0,dust:0},
 deck:{cue:'bootTimber',stamp:0,dust:0}
};
const mudSoils={wood:.82,canopy:1,frostwood:.56,orchard:.88,tidal:1,chalk:.47,copper:.56,sand:.27};
function fieldMudAt(x,z,winter,biome=groundBiome(x,z)){
 const holding=mudSoils[biome]??newFrontierBiomes[biome]?.mud??0;
 if(!holding||winter.snow>.74||winter.temperature<.46)return 0;
 if(biome==='chalk'&&Math.abs(Math.sin(sandHeight(x,z)*1.17))<.42)return 0;
 const rain=districtRain(x,z),recent=districtWetness(x,z);
 const damp=Math.max(winter.wet,recent*.84+rain*.16);
 const moisture=blendAt(damp,.24,.79);
 return holding*moisture*(1-.85*winter.snow)*(1-.7*blendAt(winter.ice,.10,.48));
}
function winterFooting(x,z){
 if(frontierSiteDry(x,z)||onBankPlanks(x,z)||fieldWalkableDeck(x,z)!==null){
  const winter=groundWinterAt(x,z),ice=deckGlaze(winter);
  return ice>.18?slipperyGround({snow:0,ice,wet:0,mud:0,temperature:winter.temperature},x,z,false):
   {snow:0,ice:0,wet:0,mud:0};
 }
 const winter=groundWinterAt(x,z),sheet=fieldIceAt(x,z).covered;
 const rock=fieldRockSurface(x,z);
 if(rock&&!sheet){
  const wet=Math.max(winter.wet,.73*districtRain(x,z));
  const slope=blendAt(Math.hypot(rock.riseX,rock.riseZ),.01,.68);
  const glaze=deckGlaze(winter);
  const rockSlip=Math.max(.78*blendAt(wet,.24,.78)*(.74+.26*slope),glaze);
  return {...winter,mud:0,rock,rockSlip};
 }
 if(sheet||winter.ice>.18)return slipperyGround(winter,x,z,sheet);
 const mud=fieldMudAt(x,z,winter);
 return mud?{...winter,mud}:winter;
}
function deckGlaze(winter){return Math.min(1,1.28*winter.glaze*(1-.64*winter.snow))}
function groundContactProfile(x,z){
 if(frontierSiteDry(x,z)||onBankPlanks(x,z)||fieldWalkableDeck(x,z)!==null)
  return deckGlaze(groundWinterAt(x,z))>.18?fieldSurfaces.ice:fieldSurfaces.deck;
 if(fieldIceAt(x,z).covered)return fieldSurfaces.ice;
 const cover=groundWinterAt(x,z);
 if(fieldRockSurface(x,z))return deckGlaze(cover)>.18?fieldSurfaces.ice:fieldSurfaces.stone;
 if(cover.snow>.22)return fieldSurfaces.snow;
 if(cover.ice>.18)return fieldSurfaces.ice;
 const biome=groundBiome(x,z);
 if(fieldMudAt(x,z,cover,biome)>.32)return fieldSurfaces.mud;
 if(biome==='chalk'&&Math.abs(Math.sin(sandHeight(x,z)*1.17))<.42)return fieldSurfaces.stone;
 return fieldSurfaces[biome]??fieldSurfaces[newFrontierBiomes[biome]?.surface]??fieldSurfaces.stone;
}
function fieldBootMaterial(x,z){return groundContactProfile(x,z).cue}
// One batch of stepped, wind-carried cels. Contacts never allocate a mesh.
/** @type {{until: number, x?: number, y?: number, z?: number, start?: number, life?: number, size?: number, vx?: number, vz?: number, alpha?: number, r?: number, g?: number, b?: number}[]} */
const gritPool=Array.from({length:16},()=>({until:-1}));
let gritMesh,gritNext=0,gritUntil=0;
function resetGrit(){
 gritNext=gritUntil=0;
 for(const puff of gritPool)puff.until=-1;
 if(!gritMesh){
  const stamp=document.createElement('canvas');stamp.width=stamp.height=8;
  const ink=stamp.getContext('2d');
  const rows=['00011000','00132100','01233210','13333321','12333332','01333210','00121000','00000000'];
  for(let y=0;y<8;y++)for(let x=0;x<8;x++){
   ink.globalAlpha=Number(rows[y][x])/3;ink.fillStyle='#fff';ink.fillRect(x,y,1,1);
  }
  const map=new THREE.CanvasTexture(stamp);map.magFilter=map.minFilter=THREE.NearestFilter;map.generateMipmaps=false;
  const g=new THREE.BufferGeometry(),uv=[],indices=[];
  for(let i=0;i<gritPool.length;i++){
   const k=i*4;uv.push(0,0,1,0,0,1,1,1);indices.push(k,k+1,k+2,k+1,k+3,k+2);
  }
  g.setIndex(indices);g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  for(const [name,n] of /** @type {[string, number][]} */ ([['position',3],['color',4]]))
   g.setAttribute(name,new THREE.BufferAttribute(new Float32Array(gritPool.length*4*n),n).setUsage(THREE.DynamicDrawUsage));
  gritMesh=new THREE.Mesh(g,new THREE.MeshBasicMaterial({map,vertexColors:true,transparent:true,depthWrite:false}));
  gritMesh.frustumCulled=false;gritMesh.renderOrder=2;
 }
 gritMesh.visible=false;world.add(gritMesh);
}
const gritInk=new THREE.Color();
function scatterGrit(x,y,z,surface,moisture,force,rain=districtRain(x,z)){
 if(!surface.dust||moisture>=.52||force<=0)return;
 if(rain>.18)return;
 const air=fieldWeatherAt(x,z,Math.floor(record.fieldMinutes));
 const dry=surface.dust*(1-blendAt(moisture,.03,.52))*(1-blendAt(rain,0,.18))*(1-.72*blendAt(air.humidity,48,89));
 if(dry*force<.095)return;
 const wind=fieldWindAt(x,z),light=.16+.84*(world.userData.atmosphere?.light??1);
 gritInk.setHex(surface.tint).multiplyScalar(light);
 const count=force>1.25?3:force>.72?2:1;
 for(let j=0;j<count;j++){
  const i=gritNext++%gritPool.length,p=gritPool[i],a=i*2.4;
  p.x=x+Math.cos(a)*j*.065;p.y=y+.055;p.z=z+Math.sin(a)*j*.065;p.start=elapsed;
  p.life=(.28+.19*force+.05*j)*(.64+.36*dry);p.until=elapsed+p.life;
  p.size=(.28+.43*force)*(.68+.32*dry)*(1-j*.14);
  const drift=.12*(wind.speed+wind.gust);
  p.vx=wind.x*drift+Math.cos(a)*p.size;p.vz=wind.z*drift+Math.sin(a)*p.size;
  p.alpha=Math.min(.31,.19*force+.09)*dry/(1+j*.26);
  p.r=gritInk.r;p.g=gritInk.g;p.b=gritInk.b;
  gritUntil=Math.max(gritUntil,p.until);
 }
}
function tickGrit(){
 if(elapsed>=gritUntil){gritMesh.visible=false;return}
 const g=gritMesh.geometry,{position,color}=g.attributes,m=camera.matrixWorld.elements;
 let n=0;
 for(const p of gritPool){
  if(elapsed>=p.until)continue;
  const age=elapsed-p.start,t=age/p.life,r=p.size*(.26+.53*t);
  const x=p.x+p.vx*age,y=p.y+p.size*(t-.31*t*t),z=p.z+p.vz*age;
  const opacity=p.alpha*(1-t)*(1+.6*t);
  for(let i=0;i<4;i++){
   const u=(i&1?r:-r),v=(i<2?-.66:.66)*r;
   position.setXYZ(n,x+m[0]*u+m[4]*v,y+m[1]*u+m[5]*v,z+m[2]*u+m[6]*v);
   color.setXYZW(n++,p.r,p.g,p.b,opacity);
  }
 }
 g.setDrawRange(0,n/4*6);position.needsUpdate=color.needsUpdate=true;gritMesh.visible=n>0;
}
function travelerStep(x,z,step){
 const surface=groundContactProfile(x,z);
 if(surface===fieldSurfaces.deck)return surface.cue;
 if(wetGround(x,z)){
  emitWaterRipple(x,z,.42);
  return 'bootWater';
 }
 if(surface.dust&&step%2===0)scatterGrit(x,sandHeight(x,z),z,surface,districtWetness(x,z),.44);
 return surface.cue;
}
function interiorBootMaterial(x,z){
 if(phase==='regionalInterior')return regionalInteriorWet(x,z)?'bootWater':'bootStone';
 if(phase==='lift')return onLiftDeck(x,z)||onGalleryStair(x,z)?'bootTimber':'bootStone';
 if(phase!=='intake')return 'bootStone';
 if(onIntakePontoon(x,z))return 'bootTimber';
 const waterY=intakeVisit.water.position.y;
 return z>=-6.725&&z<=2.225&&intakeHeight(z)<waterY?'bootWater':'bootStone';
}
function tickTraversalFoley(distance){
 const wasEvading=rig.wasEvading,evading=guardStep.phase===1;
 const landing=wasEvading&&(guardStep.phase===2||guardStep.phase===3);
 rig.wasEvading=evading;
 if(isPinned()||ferry?.passenger)return;
 if(guardBlend>.60&&!rig.shieldStrapTaut){
  rig.shieldStrapTaut=true;
  playTraversalCue('strapTight',1,-1);
 }else if(guardBlend<.22&&rig.shieldStrapTaut){
  rig.shieldStrapTaut=false;
  playTraversalCue('strapLoose',.74,-1);
 }
 if(evading&&(!wasEvading||!rig.evadeCloth)){
  rig.evadeCloth=guardStep.time>=guardStep.duration*(guardStep.kind==='roll'?.24:.12);
  if(rig.evadeCloth)playTraversalCue('coatTurn',guardStep.kind==='roll'?1:.68,guardStep.side);
 }
 if(!evading)rig.evadeCloth=false;
 const deepStone=phase==='crypt'||phase==='pyramid';
 const interior=phase==='intake'||phase==='lift'||phase==='regionalInterior'||deepStone;
 if(landing&&(interior||phase==='desert')){
  const {x,z}=hero.position;
  const kind=interior?interiorBootMaterial(x,z):wetGround(x,z)?'bootWater':fieldBootMaterial(x,z);
  playTraversalCue(kind,guardStep.kind==='roll'?.89:1.24);
  rig.bootFoleyAfter=elapsed+.09;
 }
 if((interior||phase==='desert')&&moonwalking&&!evading&&distance>.0001&&distance<1){
  // The flat sole changes at each half-cycle of the visible glide.
  const transfer=Math.floor(gait/Math.PI+.5);
  if(transfer!==rig.glideTransfer&&elapsed>=(rig.bootFoleyAfter??0)){
   const {x,z}=hero.position;
   const ground=interior?interiorBootMaterial(x,z):wetGround(x,z)?'bootWater':fieldBootMaterial(x,z);
   const cue=ground==='bootStone'?'stoneSlide':ground==='bootSand'||ground==='bootGrass'?'gritSlide':ground;
   playTraversalCue(cue,.43+.29*blendAt(rig.speed,2,6),transfer%2===0?-1:1);
  }
  rig.glideTransfer=transfer;
 }else rig.glideTransfer=undefined;
 if(!interior)return;
 const planted=rig.indoorPlant??=[false,false];
 for(const [i,contact] of rig.contacts.entries()){
  const down=!moonwalking&&distance>.0001&&distance<1&&(deepStone?contact.stance:contact.held);
  if(!evading&&down&&!planted[i]&&elapsed>=(rig.bootFoleyAfter??0)){
   playTraversalCue(interiorBootMaterial(contact.x,contact.z),.70+.42*blendAt(rig.speed,2,8),2*i-1);
  }
  planted[i]=down;
 }
}
// Remember cut stems when streamed terrain is unloaded and later rebuilt.
const cutStems=new Map(), bladeRoot=new THREE.Vector3(),bladeEnd=new THREE.Vector3();
const oldBladeRoot=new THREE.Vector3(),oldBladeEnd=new THREE.Vector3();
let sweptWorld=null,cutSoundAt=-1;
const clippings=[];
function stemKey(x,z){return record.seed+'/'+Math.round(x*1000)+'/'+Math.round(z*1000)}
// Edits can accumulate across simulation ticks before a patch is rendered.
function uploadGrassRange(attribute,start,end){
 const pending=attribute.updateRanges[0];
 if(pending){
  const last=Math.max(end,pending.start+pending.count);
  pending.start=Math.min(start,pending.start);
  pending.count=last-pending.start;
 }else attribute.addUpdateRange(start,end-start);
 attribute.needsUpdate=true;
}
function trimStem(patch,b,height){
 const attr=patch.g.attributes.position,rootY=patch.original[b.base*3+1];
 for(let i=2;i<5;i++){
  const j=(b.base+i)*3,f=i===4?1:.68;
  attr.setXYZ(b.base+i,THREE.MathUtils.lerp(b.x,patch.original[j],.28),rootY+height*f,THREE.MathUtils.lerp(b.z,patch.original[j+2],.28));
 }
 b.cut=true;uploadGrassRange(attr,(b.base+2)*3,(b.base+5)*3);
}
function bladePose(){
 sword.updateWorldMatrix(true,false);
 bladeRoot.set(0,0,-.26).applyMatrix4(sword.matrixWorld);
 bladeEnd.set(0,0,-1.17).applyMatrix4(sword.matrixWorld);
}
function startGrassSwipe(){
 sweptWorld=world;bladePose();oldBladeRoot.copy(bladeRoot);oldBladeEnd.copy(bladeEnd);
}
function tossClipping(b,y){
 let chip=clippings.find(c=>!c.mesh.visible);
 if(!chip&&clippings.length<32){
  const shape=geo('grass clipping',()=>new THREE.ConeGeometry(.06,.34,3));
  chip={mesh:mesh(shape,0x778246,b.x,y,b.z,world)};clippings.push(chip);
 }
 if(!chip)return;
 const m=chip.mesh;world.add(m);m.visible=true;m.position.set(b.x,y,b.z);
 m.rotation.set(.5,b.angle,.25);chip.age=0;
 chip.dx=(bladeEnd.x-oldBladeEnd.x)*5+Math.cos(b.angle)*.7;
 chip.dz=(bladeEnd.z-oldBladeEnd.z)*5+Math.sin(b.angle)*.7;chip.dy=1.7+b.height*.45;
}
function cutGrass(dt){
 for(const chip of clippings){
  const m=chip.mesh;if(!m.visible)continue;
  chip.age+=dt;if(chip.age>.48||m.parent!==world){m.visible=false;continue}
  chip.dy-=8*dt;m.position.x+=chip.dx*dt;m.position.z+=chip.dz*dt;m.position.y+=chip.dy*dt;
  m.rotation.x+=7*dt;m.rotation.z+=4*dt;
 }
 if(sweptWorld!==world)return;
 bladePose();
 const samples=Math.max(1,Math.ceil(oldBladeEnd.distanceTo(bladeEnd)/.14));
 let severed=false;
 for(const patch of grassPatches.values()){
  const sphere=patch.g.boundingSphere;
  if(Math.hypot(hero.position.x-sphere.center.x,hero.position.z-sphere.center.z)>sphere.radius+2)continue;
  for(const b of patch.blades){
   if(b.cut||Math.hypot(b.x-hero.position.x,b.z-hero.position.z)>2)continue;
   const y=patch.original[b.base*3+1];
   for(let i=0;i<=samples;i++){
    const t=i/samples,ax=THREE.MathUtils.lerp(oldBladeRoot.x,bladeRoot.x,t),az=THREE.MathUtils.lerp(oldBladeRoot.z,bladeRoot.z,t);
    const dx=THREE.MathUtils.lerp(oldBladeEnd.x,bladeEnd.x,t)-ax,dz=THREE.MathUtils.lerp(oldBladeEnd.z,bladeEnd.z,t)-az;
    const u=THREE.MathUtils.clamp(((b.x-ax)*dx+(b.z-az)*dz)/(dx*dx+dz*dz||1),0,1);
    // Compare against the visible leaning crown as well as its root. A
    // low reed can bend into the lower edge of the blade's swept volume.
    const attr=patch.g.attributes.position,tip=b.base+4;
    const tipX=attr.getX(tip),tipZ=attr.getZ(tip);
    const crownU=THREE.MathUtils.clamp(((tipX-ax)*dx+(tipZ-az)*dz)/(dx*dx+dz*dz||1),0,1);
    const stemGap=Math.hypot(b.x-ax-u*dx,b.z-az-u*dz);
    const leafGap=Math.hypot(tipX-ax-crownU*dx,tipZ-az-crownU*dz);
    if(Math.min(stemGap,leafGap)>.36)continue;
    const hitY=THREE.MathUtils.lerp(THREE.MathUtils.lerp(oldBladeRoot.y,bladeRoot.y,t),THREE.MathUtils.lerp(oldBladeEnd.y,bladeEnd.y,t),u);
    if(hitY<y-.1||hitY>attr.getY(tip)+.22)continue;
    trimStem(patch,b,b.height*.26);
    if(cutStems.size>=1800)cutStems.delete(cutStems.keys().next().value);
    cutStems.set(stemKey(b.x,b.z),record.fieldMinutes);
    tossClipping(b,Math.max(y+.18,Math.min(hitY,y+b.height)));severed=true;break;
   }
  }
 }
 oldBladeRoot.copy(bladeRoot);oldBladeEnd.copy(bladeEnd);
 if(swing<=0)sweptWorld=null;
 if(severed&&elapsed>=cutSoundAt){
  if(!playTraversalCue('reedCut',1))noise(.085,.057);
  cutSoundAt=elapsed+.12;
 }
}
// Keep the crown positions of real reeds in the distant silhouette. At arm's
// length the same vertices expand into all nine articulated blades.
function grassDetail(patch,x,z){
 if(Math.abs(x-patch.focusX)<2&&Math.abs(z-patch.focusZ)<2)return;
 patch.focusX=x;patch.focusZ=z;
 const sphere=patch.g.boundingSphere;
 if(patch.allDistant&&Math.hypot(x-sphere.center.x,z-sphere.center.z)>sphere.radius+64)return;
 let changed=false;
 patch.allDistant=true;
 for(const stand of patch.stands){
  const dx=x-stand.x,dz=z-stand.z,d2=dx*dx+dz*dz;
  const tier=d2<100?0:d2<625?1:d2<4096?2:3;
  if(tier<3)patch.allDistant=false;
  if(tier!==stand.tier){stand.tier=tier;changed=true}
 }
 if(!changed)return;
 const index=patch.g.index.array;
 let count=0;
 for(const stand of patch.stands){
  const tier=stand.tier,n=tier===0?9:tier===1?7:tier===2?4:3;
  for(let j=0;j<n;j++){
   const i=(stand.first+j*2)%9,b=stand.base+i*5;
   index[count++]=b;index[count++]=b+1;
   if(tier===0){
    index[count++]=b+2;index[count++]=b+1;index[count++]=b+3;index[count++]=b+2;
    index[count++]=b+2;index[count++]=b+3;index[count++]=b+4;
   }else index[count++]=b+4;
  }
 }
 patch.g.setDrawRange(0,count);uploadGrassRange(patch.g.index,0,count);
}
function plantGrass(parent,clumps){
 if(!clumps.length)return;
 const pos=[],colors=[],indices=[],blades=[];
 /** @type {{x: number, z: number, base: number, first: number, tier: number, season?: number}[]} */
 const stands=[];
 for(const {x,z,h} of clumps){
 stands.push({x,z,base:pos.length/3,first:stands.length%9,tier:-1});
 for(let i=0;i<9;i++){
 const seed=tileNoise(Math.round(x*87),Math.round(z*71),i+81);
 const a=i*2.399+seed,r=.1+seed*.56;
 const bx=x+Math.cos(a)*r,bz=z+Math.sin(a)*r,by=sandHeight(bx,bz)-.075;
 const height=h*(.65+.47*seed),w=.05+.043*seed,lean=.09+seed*.23;
 const ux=Math.cos(a),uz=Math.sin(a),base=pos.length/3;
 for(const [t,half] of [[0,-1],[0,1],[.54,-.73],[.54,.73],[1,0]]){
 pos.push(bx+ux*lean*t*t-uz*w*half,by+height*t,bz+uz*lean*t*t+ux*w*half);
 colors.push(.105+t*.19+seed*.04,.15+t*.19,.062+t*.095);
 }
 indices.push(base,base+1,base+2,base+1,base+3,base+2,base+2,base+3,base+4);
 blades.push({x:bx,z:bz,height,base,bx:0,bz:0,vx:0,vz:0,angle:a});
 }}
 const g=new THREE.BufferGeometry();g.setIndex(indices);g.index.setUsage(THREE.DynamicDrawUsage);
 g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3).setUsage(THREE.DynamicDrawUsage));
 g.setAttribute('color',new THREE.Uint8BufferAttribute(colors.map(c=>Math.round(c*255)),3,true));
 g.computeVertexNormals();
 const normals=g.attributes.normal.array;
 g.setAttribute('normal',new THREE.Int8BufferAttribute(Int8Array.from(normals,n=>Math.round(n*127)),3,true));
 g.computeBoundingSphere();g.boundingSphere.radius+=1;
 const mesh=new THREE.Mesh(g,grassMaterial);mesh.userData.grass=true;parent.add(mesh);
 const patch={g,blades,stands,ink:new Float32Array(colors),original:new Float32Array(pos),settling:false,nextWindAt:0,focusX:Infinity,focusZ:Infinity};
 grassPatches.set(parent,patch);
 if(record&&phase==='desert'){
  patch.lastSeason=grassSeasonPeriod();
  for(const stand of stands){
   stand.season=patch.lastSeason;
   const goal=fieldPlantSeason(stand.x,stand.z);
   advanceSeasonAppearance(stand,goal,elapsed);
   const growth=grassGrowth(goal),dry=(1-goal.leaf)*.78;
   for(let n=0;n<9;n++)poseGrassBlade(patch,blades[stand.base/5+n],growth,0,0,goal.snow,dry);
  }
 }
 grassDetail(patch,hero?.position.x??0,hero?.position.z??0);
 if(cutStems.size)for(const b of blades)if(cutStems.has(stemKey(b.x,b.z))&&!grassRegrew(b))trimStem(patch,b,b.height*.26);
}
function grassRegrew(blade){
 const key=stemKey(blade.x,blade.z),cut=cutStems.get(key);
 if(cut===undefined||record.fieldMinutes-cut<14*1440)return false;
 const {climate}=fieldWaterClimate(blade.x,blade.z,record.fieldMinutes);
 if(climate.growth<.61||climate.temperature<5)return false;
 cutStems.delete(key);blade.cut=false;return true;
}
function treeLeafStage(x,z,date,larch=false){
 // Each tree keeps its own timing as tiles stream. Northern and upland trees
 // open later, and larches color earlier than the sheltered broadleaves.
 const seed=tileNoise(Math.round(x*7),Math.round(z*7),9103);
 const site=blendAt(latitude(x,z),320,880);
 const spring=date.yearProgress-(seed-.5)*.048-site*.028;
 const fall=date.yearProgress-(seed-.5)*.052+site*.026+(larch?.029:0);
 if(spring<.19||fall>.91)return {stage:'bare',leaf:0,buds:0,color:0,drop:0};
 if(spring<.26)return {stage:'bud',leaf:.11*blendAt(spring,.19,.26),buds:blendAt(spring,.19,.24),color:0,drop:0};
 if(spring<.37)return {stage:'leaf-out',leaf:.11+.89*blendAt(spring,.26,.37),buds:1-blendAt(spring,.26,.32),color:0,drop:0};
 if(fall<.70)return {stage:'full',leaf:1,buds:0,color:0,drop:0};
 if(fall<.79)return {stage:'color',leaf:1,buds:0,color:blendAt(fall,.70,.79),drop:0};
 return {stage:'drop',leaf:1-blendAt(fall,.79,.91),buds:0,color:1,drop:1-blendAt(fall,.86,.91)};
}
function fieldPlantSeason(x,z,larch=false){
 const {climate,wet}=fieldWaterClimate(x,z,record.fieldMinutes),winter=groundWinterAt(x,z);
 const date=fieldDateAt(record.fieldMinutes);
 const drought=blendAt(climate.temperature,23,36)*(1-blendAt(wet,.13,.54));
 const leaf=climate.growth*(1-.67*drought);
 const tree=treeLeafStage(x,z,date,larch);
 return {leaf,snow:winter.snow,ice:winter.ice,autumn:tree.color,buds:tree.buds,deciduous:tree.leaf,drop:tree.drop,stage:tree.stage};
}
// Conditions remain authoritative for footing and shelter. Rendered cover
// catches up independently, and new geometry starts at the current conditions.
function advanceSeasonAppearance(owner,target,now,duration=.75){
 let state=owner.seasonAppearance;
 if(!state){
  if(!target)return false;
  const keys=Object.keys(target).filter(key=>typeof target[key]==='number');
  owner.seasonAppearance={keys,value:{...target},target,from:null,started:now};
  return true;
 }
 if(target&&state.keys.some(key=>target[key]!==state.target[key])){
  state.from={...state.value};state.target=target;state.started=now;
 }
 if(!state.from)return false;
 const t=blendAt(now-state.started,0,duration);
 for(const key of state.keys)state.value[key]=THREE.MathUtils.lerp(state.from[key],state.target[key],t);
 if(t>=1)state.from=null;
 return true;
}
function grassSeasonPeriod(){
 return Math.floor(record.fieldMinutes/180)+'/'+iceRevision;
}
function grassGrowth(season){
 return (.22+.78*season.leaf)*(1-.88*season.snow)*(1-.22*season.ice);
}
function poseGrassBlade(patch,blade,growth,bendX,bendZ,snow,dry){
 const {g,original,ink}=patch,{base,height}=blade;
 const droop=Math.min(height*.52,Math.hypot(bendX,bendZ)*.42),root=original[base*3+1];
 for(let i=2;i<5;i++){
  const j=(base+i)*3,f=i===4?1:.27;
  g.attributes.position.setXYZ(base+i,original[j]+bendX*f*growth,
   root+(original[j+1]-root-droop*f)*growth,original[j+2]+bendZ*f*growth);
  if(snow!==undefined)g.attributes.color.setXYZ(base+i,ink[j]*(1-dry)+.33*dry+.22*snow*f,
   ink[j+1]*(1-dry)+.24*dry+.22*snow*f,ink[j+2]*(1-dry)+.11*dry+.24*snow*f);
 }
}
function brushGrass(dt,oldX,oldZ){
 if(!dt)return;
 const p=hero.position,dx=p.x-oldX,dz=p.z-oldZ,length=Math.hypot(dx,dz);
 const push=length>0&&length<1?.21/length:0;
 const period=grassSeasonPeriod();
 let brush=0;
 for(const patch of grassPatches.values()){
  grassDetail(patch,p.x,p.z);
  const {g,blades}=patch,center=g.boundingSphere.center;
  const range=Math.hypot(p.x-center.x,p.z-center.z)-g.boundingSphere.radius;
  const distant=!patch.settling&&range>67;
  if(distant){
   if(elapsed<(patch.nextSeasonAt??0)||(!patch.seasonSettling&&!patch.windActive&&patch.lastSeason===period))continue;
   patch.nextSeasonAt=elapsed+.16;
  }
  const updateWind=elapsed>=patch.nextWindAt;
  const seasonSettling=patch.seasonSettling;
  // Stationary reeds only need a pass on a wind, season or contact change.
  if(!updateWind&&!patch.settling&&!seasonSettling&&patch.lastBrushX===p.x&&patch.lastBrushZ===p.z&&patch.lastSeason===period)continue;
  patch.lastBrushX=p.x;patch.lastBrushZ=p.z;patch.lastSeason=period;
  let wind,force;
  if(updateWind){
   patch.nextWindAt=elapsed+.064;
   patch.windActive=!distant;
   wind=distant?{x:0,z:0,speed:0,gust:0}:fieldWindAt(p.x+(center.x-p.x)*.42,p.z+(center.z-p.z)*.42);
   force=blendAt(wind.speed+wind.gust,1,14);
  }
  let posStart=Infinity,posEnd=0,inkStart=Infinity,inkEnd=0;
  patch.settling=false;patch.seasonSettling=false;
  for(const stand of patch.stands){
   const sx=stand.x-p.x,sz=stand.z-p.z,distanceSquared=sx*sx+sz*sz;
   const nearby=distanceSquared<1.75*1.75||stand.settling;
   let windChanged=false;
   if(updateWind){
    const phase=elapsed*3.3-(stand.x*wind.x+stand.z*wind.z)*.8;
    const press=.43*force*(1-blendAt(Math.sqrt(distanceSquared),28,63))*(.70+.30*Math.sin(phase));
    const x=wind.x*press,z=wind.z*press;
    windChanged=Math.abs(x-(stand.windX??0))+Math.abs(z-(stand.windZ??0))>.001;
    if(windChanged){stand.windX=x;stand.windZ=z}
   }
   let goal=null;
   if(stand.season!==period){
    stand.season=period;
    goal=fieldPlantSeason(stand.x,stand.z);
   }
   const changedSeason=advanceSeasonAppearance(stand,goal,elapsed);
   if(stand.seasonAppearance?.from)patch.seasonSettling=true;
   if(!nearby&&!windChanged&&!changedSeason)continue;
   stand.settling=false;
   const season=stand.seasonAppearance?.value;
   const growth=season?grassGrowth(season):1;
   const dry=changedSeason?(1-season.leaf)*.78:0;
   for(let n=0;n<9;n++){
    const b=blades[stand.base/5+n];
    if(b.cut&&(!changedSeason||!grassRegrew(b)))continue;
    let moved=false;
    if(nearby){
     const x=b.x-p.x,z=b.z-p.z,dist=Math.hypot(x,z),pressure=Math.max(0,1-dist/.91);
     moved=Boolean(pressure||b.vx||b.vz||b.bx||b.bz);
     if(moved){
      const reach=pressure*b.height*.9,div=Math.max(.12,dist);
      const tx=reach*(x/div+push*dx),tz=reach*(z/div+push*dz);
      // Keep boot contact on its own spring so the wind cannot erase it.
      const stiffness=pressure?125:71,damping=pressure?14:7.8;
      b.vx+=(stiffness*(tx-b.bx)-damping*b.vx)*dt;b.vz+=(stiffness*(tz-b.bz)-damping*b.vz)*dt;
      b.bx+=b.vx*dt;b.bz+=b.vz*dt;
      if(!pressure&&Math.abs(b.bx)+Math.abs(b.bz)+Math.abs(b.vx)+Math.abs(b.vz)<.012)b.bx=b.bz=b.vx=b.vz=0;
      else patch.settling=stand.settling=true;
      brush=Math.max(brush,pressure);
     }
    }
    if(!moved&&!windChanged&&!changedSeason)continue;
    const bendX=b.bx+(stand.windX??0)*b.height,bendZ=b.bz+(stand.windZ??0)*b.height;
    poseGrassBlade(patch,b,growth,bendX,bendZ,changedSeason?season.snow:undefined,dry);
    const start=(b.base+2)*3,end=(b.base+5)*3;
    posStart=Math.min(posStart,start);posEnd=end;
    if(changedSeason){inkStart=Math.min(inkStart,start);inkEnd=end}
   }
  }
  if(posEnd)uploadGrassRange(g.attributes.position,posStart,posEnd);
  if(inkEnd)uploadGrassRange(g.attributes.color,inkStart,inkEnd);
 }
 if(length>.004&&length<1&&brush>.23&&elapsed>=nextRustle){
  if(!playTraversalCue('reedBrush',.35+brush*.55))noise(.065,.012+brush*.018);
  nextRustle=elapsed+(.42-.16*blendAt(rig.speed,2,8));
 }
}
const surfaceRipples=Array.from({length:12},()=>Object.assign(new THREE.Vector4(0,0,-1000,0),{vx:0,vz:0}));
function emitWaterRipple(x,z,strength){
 if(fieldIceAt(x,z).covered)return false;
 const water=fieldWaterAt(x,z);
 const ripple=surfaceRipples[wakeSlot++%surfaceRipples.length];
 ripple.set(x,z,elapsed,strength);
 ripple.vx=water.flowX*.68;ripple.vz=water.flowZ*.68;
 return true;
}
const rippleClock={value:0},waterProbe=new THREE.Raycaster(),waterDown=new THREE.Vector3(0,-1,0);
let oasisSurface,wakeSlot=0;
// Repaint a small signed displacement tile around the active feet. Empty water
// takes no texture samples. Strips of reflected ink read the very same tile.
const wakeResolution=64,wakePixels=new Uint8Array(wakeResolution*wakeResolution*4);
const wakeTexture=new THREE.DataTexture(wakePixels,wakeResolution,wakeResolution);
wakeTexture.minFilter=wakeTexture.magFilter=THREE.LinearFilter;wakeTexture.needsUpdate=true;
const wakeBounds=new THREE.Vector4();
const wakeUniforms={bootClock:rippleClock,displacement:{value:wakeTexture},wakeBounds:{value:wakeBounds}};
const wakeSlopes=new Float32Array(96);
for(let i=0;i<wakeSlopes.length;i++){
 const t=i/(wakeSlopes.length-1),envelope=Math.sin(Math.PI*t)**2*Math.exp(-2.2*t);
 wakeSlopes[i]=Math.cos(2*Math.PI*(1.95*t-.22*t*t)-.8)*envelope*2.55;
}
let nextWakePicture=-1;
function paintWakeField(){
 if(elapsed<nextWakePicture&&nextWakePicture-elapsed<.04)return;
 nextWakePicture=elapsed+1/30-.001;
 let left=Infinity,right=-Infinity,near=Infinity,far=-Infinity;
 for(const m of surfaceRipples){
  const age=elapsed-m.z;if(age<0||age>=1.85)continue;
  const extent=.32+age*1.20,x=m.x+m.vx*age,z=m.y+m.vz*age;
  if(fieldIceAt(x,z).covered){m.z=-1000;continue}
  left=Math.min(left,x-extent);right=Math.max(right,x+extent);
  near=Math.min(near,z-extent);far=Math.max(far,z+extent);
 }
 if(left===Infinity){wakeBounds.z=0;return}
 // Snap the sampling grid to the sand. Each axis can stretch independently
 // to cover a runner's longer trail without blurring across it.
 const dx=Math.max(1,Math.ceil((right-left)*12/(wakeResolution-2)))/12;
 const dz=Math.max(1,Math.ceil((far-near)*12/(wakeResolution-2)))/12;
 left=Math.floor(left/dx)*dx;near=Math.floor(near/dz)*dz;
 wakeBounds.set(left,near,1/(dx*wakeResolution),1/(dz*wakeResolution));
 wakePixels.fill(128);
 for(const m of surfaceRipples){
  const age=elapsed-m.z;if(age<0||age>=1.85)continue;
  const centerX=m.x+m.vx*age,centerZ=m.y+m.vz*age;
  const front=.06+age*1.14,width=.43+.16*age,outer=front+.24*width,inner=Math.max(0,outer-width);
  const strength=100*m.w*THREE.MathUtils.smoothstep(age,0,.075)*(1-THREE.MathUtils.smoothstep(age,.17,1.85));
  const x0=Math.max(0,Math.floor((centerX-outer-left)/dx)),x1=Math.min(wakeResolution-1,Math.ceil((centerX+outer-left)/dx));
  const z0=Math.max(0,Math.floor((centerZ-outer-near)/dz)),z1=Math.min(wakeResolution-1,Math.ceil((centerZ+outer-near)/dz));
  for(let j=z0;j<=z1;j++)for(let i=x0;i<=x1;i++){
   const x=left+(i+.5)*dx-centerX,z=near+(j+.5)*dz-centerZ,d2=x*x+z*z;
   if(d2>=outer*outer||d2<=inner*inner)continue;
   const d=Math.sqrt(d2),phase=Math.round((outer-d)/width*(wakeSlopes.length-1));
   const slope=strength*wakeSlopes[phase]/Math.max(.065,d),index=(j*wakeResolution+i)*4;
   wakePixels[index]=THREE.MathUtils.clamp(Math.round(wakePixels[index]+slope*x),0,255);
   wakePixels[index+1]=THREE.MathUtils.clamp(Math.round(wakePixels[index+1]+slope*z),0,255);
  }
 }
 wakeTexture.needsUpdate=true;
}
const wakeShader=`
 uniform sampler2D displacement;uniform vec4 wakeBounds;
 vec2 waterSlope(vec2 ground){
  vec2 uv=(ground-wakeBounds.xy)*wakeBounds.zw;
  if(wakeBounds.z==0.||any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(1.))))return vec2(0.);
  return (texture2D(displacement,uv).rg*255.-128.)*.01;
 }`;
// The reflected silhouette is a stack of narrow ink strips. Only their ends
// move; the real tower and the stretch of water behind it stay registered.
function reflectedStrips(parent,origin,angle,length,rows,widthAt,color,opacity,displacement){
 const positions=[],midpoints=[],tints=[],indices=[];
 for(let i=0;i<rows;i++){
  const t=(i+.5)/rows,width=widthAt(t);
  if(width<=0)continue;
  const a=length*(.5-(i+1)/rows),b=length*(.5-i/rows),mid=(a+b)*.5;
  const k=midpoints.length;
  positions.push(-width,0,a,width,0,a,-width,0,b,width,0,b);
  midpoints.push(mid,mid,mid,mid);
  const tint=.81+.19*Math.sin(i*.47);
  tints.push(tint,tint,tint,tint);indices.push(k,k+2,k+1,k+1,k+2,k+3);
 }
 const shape=new THREE.BufferGeometry();shape.setIndex(indices);
 shape.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
 shape.setAttribute('rowMid',new THREE.Float32BufferAttribute(midpoints,1));
 shape.setAttribute('stripeTone',new THREE.Float32BufferAttribute(tints,1));
 shape.computeBoundingSphere();shape.boundingSphere.radius+=1.5;
 const mat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{
  ...wakeUniforms,ink:{value:new THREE.Color(color)},strength:{value:displacement},density:{value:opacity}},
  vertexShader:`attribute float rowMid,stripeTone;varying float tone;uniform float bootClock,strength;
   ${wakeShader}
   void main(){
    vec3 edge=(modelMatrix*vec4(position.x,0.,rowMid,1.)).xyz;
    vec2 side=normalize(modelMatrix[0].xz);
    float fold=dot(side,waterSlope(edge.xz))*strength;
    float sway=.036*sin(rowMid*5.8+bootClock*1.12);
    vec3 p=position;p.x+=sway-fold;tone=stripeTone;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
   }`,
  fragmentShader:`uniform vec3 ink;uniform float density;varying float tone;void main(){
   gl_FragColor=vec4(ink,density*tone);
   #include <colorspace_fragment>
  }`});
 const m=new THREE.Mesh(shape,mat);m.position.copy(origin);m.rotation.y=angle;
 m.renderOrder=3;m.userData.temporary=true;parent.add(m);return m;
}
function rippleMaterial(material){
 material.userData.waterSurface=true;
 material.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,wakeUniforms);
  shader.vertexShader='varying vec2 wakeXZ;\n'+shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nwakeXZ=(modelMatrix*vec4(transformed,1.)).xz;');
  shader.fragmentShader='varying vec2 wakeXZ;\n'+wakeShader+'\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
   vec2 slope=waterSlope(wakeXZ);
   float tilt=dot(slope,vec2(-.80,.60));
   outgoingLight*=1.-.36*clamp(-tilt,0.,1.);
   outgoingLight+=vec3(.24,.30,.27)*smoothstep(.08,1.,tilt);
   #include <opaque_fragment>`);
 };
 return material;
}
function wetGround(x,z){
 const sample={};
 const depth=fieldWaterBody(x,z,sample);
 if(depth<=(sample.kind==='pool'?.002:.025)&&(sample.margin??-1)<=-.07)return false;
 return !fieldIceAt(x,z).covered;
}

// Boot and hoof stamps and one batch for the entire visible trail.
const trailLimit=40,trailMarks=[];
let trailMesh,trailNext=0,trailFadeAt=0;
function resetFootprints(){
 resetGrit();
 if(!trailMesh){
  const stamp=document.createElement('canvas');stamp.width=32;stamp.height=24;
  const ink=stamp.getContext('2d');
  function sole(color,dx,dy){
   ink.save();ink.translate(dx,dy);ink.fillStyle=color;
   for(const points of [[[4,2],[10,2],[13,5],[12,10],[9,14],[4,14],[2,9],[2,5]],
                        [[4,16],[10,16],[11,19],[9,21],[4,21],[3,19]]]){
    ink.beginPath();points.forEach(([x,y],i)=>i?ink.lineTo(x,y):ink.moveTo(x,y));ink.closePath();ink.fill();
   }
   ink.restore();
  }
  sole('#b5a584',0,1);sole('#493c30',0,0);
  // Open heel and a worn toe, in the second half of the same atlas.
  for(const offset of [1,0]){
   ink.strokeStyle=offset?'#baa988':'#403327';
   ink.lineWidth=3;
   ink.beginPath();
   ink.ellipse(24,11+offset,5,7,0,2.26,7.16);
   ink.stroke();
  }
  const map=new THREE.CanvasTexture(stamp);map.colorSpace=THREE.SRGBColorSpace;
  const geometry=new THREE.BufferGeometry(),uv=[],indices=[];
  for(let i=0;i<trailLimit;i++){
   uv.push(0,1,1,1,0,0,1,0);const k=i*4;indices.push(k,k+2,k+1,k+1,k+2,k+3);
  }
  geometry.setIndex(indices);geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array(trailLimit*12),3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('color',new THREE.BufferAttribute(new Float32Array(trailLimit*16).fill(1),4).setUsage(THREE.DynamicDrawUsage));
  trailMesh=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({map,vertexColors:true,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}));
  trailMesh.frustumCulled=false;trailMesh.renderOrder=1;
 }
 trailMarks.length=0;trailNext=0;trailFadeAt=0;trailMesh.geometry.setDrawRange(0,0);world.add(trailMesh);
}
function leaveFootprint(boot,side,hoof=false,surface=groundContactProfile(boot.x,boot.z),force=1){
 if(!surface.stamp)return;
 const {x,z,yaw}=boot,y=sandHeight(x,z),snow=surface===fieldSurfaces.snow;
 const rain=districtRain(x,z);
 const soil=surface===fieldSurfaces.canopy?frontierForestMud(x,z,y):districtWetness(x,z);
 const moisture=Math.max(soil,.6*rain,groundWinterAt(x,z,y).wet);
 const strength=Math.min(.95,surface.stamp+moisture*.27);
 scatterGrit(x,y,z,surface,moisture,force,rain);
 const slot=trailNext++%trailLimit,g=trailMesh.geometry,pos=g.attributes.position;
 const sine=Math.sin(yaw),cosine=Math.cos(yaw),shade=g.attributes.color;
 for(let j=0;j<4;j++){
  const u=(j%2-.5)*(hoof?.394:.32),v=((j>>1)-.5)*(hoof?.42:.46);
  const px=x+u*cosine+v*sine,pz=z-u*sine+v*cosine,k=slot*4+j;
  pos.setXYZ(k,px,sandHeight(px,pz)+.009,pz);
  g.attributes.uv.setX(k,((hoof?1:0)+(side?j%2:1-j%2))*.5);
  if(snow)shade.setXYZW(k,.65,.81,.98,strength);
  else if(surface===fieldSurfaces.mud)shade.setXYZW(k,.71,.60,.46,strength);
  else shade.setXYZW(k,1-moisture*.28,1-moisture*.33,1-moisture*.41,strength);
 }
 const dryLife=surface.life;
 trailMarks[slot]={x,z,hoof,snow,time:elapsed,checked:elapsed,erosion:0,life:dryLife*(1+moisture*1.25),strength};
 pos.needsUpdate=shade.needsUpdate=g.attributes.uv.needsUpdate=true;g.setDrawRange(0,trailMarks.length*6);
}
function weatherFootprints(){
 if(elapsed<trailFadeAt||!trailMarks.length)return;
 trailFadeAt=elapsed+.16;
 const shade=trailMesh.geometry.attributes.color;
 trailMarks.forEach((mark,i)=>{
  if(mark.faded)return;
  const {x,z,time,life,strength}=mark;
  const winter=mark.snow?groundWinterAt(x,z):null;
  mark.erosion+=(elapsed-mark.checked)*(winter?1.1:3.8)*districtRain(x,z);
  if(winter&&winter.snow<.12){mark.erosion=life;}
  mark.checked=elapsed;
  const alpha=strength*(1-THREE.MathUtils.smoothstep(elapsed-time+mark.erosion,life*.45,life));
  mark.faded=alpha===0;
  for(let k=i*4;k<i*4+4;k++)shade.setW(k,alpha);
 });
 shade.needsUpdate=true;
}

let fieldShadow;
function installFieldShadow(){
 resetFootprints();
 if(!fieldShadow){
  const stamp=document.createElement('canvas');stamp.width=stamp.height=32;
  const ctx=stamp.getContext('2d'),fade=ctx.createRadialGradient(16,16,1,16,16,15);
  fade.addColorStop(0,'rgba(35,26,37,.39)');fade.addColorStop(.6,'rgba(35,26,37,.22)');fade.addColorStop(1,'rgba(35,26,37,0)');
  ctx.fillStyle=fade;ctx.fillRect(0,0,32,32);
  const mat=new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(stamp),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  const shape=new THREE.PlaneGeometry(1.4,1.05,2,2);shape.rotateX(-Math.PI/2);
  fieldShadow=new THREE.Mesh(shape,mat);fieldShadow.renderOrder=1;
 }
 fieldShadow.position.x=Infinity;world.add(fieldShadow);groundFieldShadow();
}
function groundFieldShadow(){
 const {x,z}=hero.position,yaw=riding?hero.rotation.y:0;
 const mounted=!!riding;
 fieldShadow.material.opacity=mounted?1-.48*Math.min(1,riding.lift):1;
 if(fieldShadow.position.x===x&&fieldShadow.position.z===z&&
    fieldShadow.rotation.y===yaw&&fieldShadow.userData.mounted===mounted)return;
 fieldShadow.userData.mounted=mounted;
 fieldShadow.position.set(x,0,z);fieldShadow.rotation.y=yaw;
 fieldShadow.scale.set(mounted?1.27:1,1,mounted?2.6:1);
 const vertices=fieldShadow.geometry.attributes.position,cos=Math.cos(yaw),sin=Math.sin(yaw);
 for(let i=0;i<vertices.count;i++){
  const dx=vertices.getX(i)*fieldShadow.scale.x,dz=vertices.getZ(i)*fieldShadow.scale.z;
  const vx=x+dx*cos+dz*sin,vz=z+dz*cos-dx*sin;
  vertices.setY(i,fieldStandingHeight(vx,vz)+.025);
 }
 // Reuse the front and rear samples instead of probing the slope twice more.
 if(mounted)riding.grade=THREE.MathUtils.clamp((vertices.getY(1)-vertices.getY(7))/2.73,-.28,.28);
 vertices.needsUpdate=true;fieldShadow.geometry.computeBoundingSphere();
}
