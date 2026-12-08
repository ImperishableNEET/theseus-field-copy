// The gauge gallery connects two distant banks in the same walkable world.
const cryptMouth={x:-17,z:-64.3};
const sandColor=new THREE.Color(0xc7a075), peatColor=new THREE.Color(0x62775e), chalkColor=new THREE.Color(0xb1aeac);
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
const frontierSky=[0xb19b92,0xa7afb0,0x544658,0x425162].map(v=>new THREE.Color(v));
function district(x,z){const mix=frontierMix(x,z);if(mix>.5)return 'The Cinder Steps';if(mix<-.5)return 'The Glass Orchard';const v=latitude(x,z);return v>655?'The chalk choir':v>360?'The drowned wood':null}
function updateHorizon(p){
 const dx=peak.x-p.x,dz=peak.z-p.z,d=Math.hypot(dx,dz),ratio=Math.min(1,103/Math.max(1,d));
 towerBody.position.set(p.x+dx*ratio,0,p.z+dz*ratio);
 towerBody.scale.setScalar(Math.max(.36,ratio));
 const v=latitude(p.x,p.z),palette=nightSky?moonlight:daylight;
 scene.background.copy(palette[0]).lerp(palette[1],blendAt(v,300,405)).lerp(palette[2],blendAt(v,595,710));const mix=frontierMix(p.x,p.z);
 scene.background.lerp(frontierSky[(nightSky?2:0)+(mix<0?1:0)],Math.abs(mix)*.88);scene.fog.color.copy(scene.background);
 const region=district(p.x,p.z);
 if(!currentLandmark&&!visit)$('area').textContent=region||(Math.hypot(p.x,p.z)>105?'The outer sands':'The salt basin');
}
function dressRegion(i,j,root,bodies){
 const grass=[],origin=reedGate(), batches=new Map(), transform=new THREE.Object3D();
 function add(key,geometry,tint,x,y,z,w,h,d,yaw=0,tilt=0){
 let batch=batches.get(key);
 if(!batch){batch={geometry,tint,instances:[]};batches.set(key,batch)}
 transform.position.set(x,y,z);transform.rotation.set(0,yaw,tilt);transform.scale.set(w,h,d);transform.updateMatrix();batch.instances.push(transform.matrix.clone());
 }
 const cube=geo('box',()=>new THREE.BoxGeometry()),boulder=geo('rock',()=>new THREE.IcosahedronGeometry(1,0)),crown=geo('cypress',()=>new THREE.ConeGeometry(1,1,6));
 const landmark=remoteSite(i,j);
 const length=Math.hypot(peak.x-origin.x,peak.z-origin.z);
 const sightX=(peak.x-origin.x)/length,sightZ=(peak.z-origin.z)/length;
 for(let n=0;n<46;n++){
 const salt=20+n*5,x=(i+tileNoise(i,j,salt)-.5)*tileSize,z=(j+tileNoise(i,j,salt+1)-.5)*tileSize;
 const v=latitude(x,z),y=sandHeight(x,z),r=tileNoise(i,j,salt+2),a=tileNoise(i,j,salt+3)*Math.PI*2;
 const bank=lakeDistance(x,z);
 if(bank>.94&&bank<1.28)grass.push({x,z,h:1.0+r*.45});
 if(bank<1.24||Math.hypot(x-origin.x,z-origin.z)<14||landmark&&Math.hypot(x-landmark.x,z-landmark.z)<11)continue;
 if(evaluationPathClearance(x,z))continue;
 const mix=frontierMix(x,z);
 if(Math.abs(mix)>.22+r*.55){
  if(mix>0){
   if(n%4===0){
    const hex=geo('basalt column',()=>new THREE.CylinderGeometry(1,1,1,6));
    for(let k=0;k<5;k++){
     const cx=x+Math.cos(k*2.4)*k*.65,cz=z+Math.sin(k*2.4)*k*.65;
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
    if(landmark&&Math.hypot(tx-landmark.x,tz-landmark.z)<9)continue;
    const base=sandHeight(tx,tz),h=2.1+r*1.8+.43*Math.sin(k+a);
    add('pearwood',cube,0x94887a,tx,base+h*.46,tz,.42,h,.45,a,.09);
    bodies.push(solid(tx,tz,.60,.60));
    for(const side of [-1,1]){
     const reach=.71+.36*Math.cos(k+side);
     add('pearwood',cube,0x94887a,tx+side*.68,base+h*.89,tz,.25,h*.64,.28,0,-side*.72);
     add('frost',boulder,0xb7ba9f,tx+side*1.32,base+h*1.12,tz,1.44,.61,1.32,a);
     add('leafshade',boulder,0x859a83,tx+side*reach,base+h*1.03,tz+.84,1.12,.49,.93,a);
     add('amber',boulder,0xc38a47,tx+side*1.42,base+h*.99,tz+.64,.20,.29,.22,a);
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
 bodies.push(solid(x,z,.57,.54));
 const h=4+5*r;add('bark',cube,0x534b3c,x,y+h*.44,z,.57,h,.54,a,.05);
 add('foliage',crown,0x394f49,x,y+h*.79,z,1.8+r,4.3+r,1.9+r,a);
 add('foliage',crown,0x394f49,x,y+h*1.07,z,1.25+r,4,1.25+r,a);
 }else grass.push({x,z,h:1+r*.55});
 }else if(v>653+r*35&&n%3===0){
 bodies.push(solid(x,z,1.65+r,1.4+r));
 const h=2+r*9;
 add('chalk',boulder,0xd4cfc2,x,y+h*.42,z,1.3+r,h*.67,1+r,a,r*.13);
 add('stripe',boulder,0x7e7780,x,y+h*.3,z,1.45+r,.32,1.1+r,a);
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
 const matKey='region-'+key;if(!materials.has(matKey))materials.set(matKey,new THREE.MeshLambertMaterial({color:b.tint,flatShading:true}));
 const mesh=new THREE.InstancedMesh(b.geometry,materials.get(matKey),b.instances.length);b.instances.forEach((m,n)=>mesh.setMatrixAt(n,m));root.add(mesh);
 }
 // Sample a continuous flood level at shared tile edges; dry margins sink below ground.
 const surface=new THREE.PlaneGeometry(tileSize,tileSize,12,12);surface.rotateX(-Math.PI/2);
 const vertices=surface.attributes.position;let flooded=false;
 for(let k=0;k<vertices.count;k++){
 const x=i*tileSize+vertices.getX(k),z=j*tileSize+vertices.getZ(k),v=latitude(x,z);
 const wet=blendAt(v,365,447)*(1-blendAt(v,610,690))*(1-Math.abs(frontierMix(x,z)));
 const fill=Math.max(wet,1-blendAt(lakeDistance(x,z),1.18,1.52));
 vertices.setY(k,-.5+fill*.98);if(fill>.35)flooded=true;
 }
 if(flooded){
 waterMaterial??=rippleMaterial(new THREE.MeshLambertMaterial({color:0x548087,transparent:true,opacity:.74}));
 const water=new THREE.Mesh(surface,waterMaterial);water.userData.waterSurface=true;root.userData.water=water;
 water.position.set(i*tileSize,0,j*tileSize);root.add(water);
 }else surface.dispose();
}
