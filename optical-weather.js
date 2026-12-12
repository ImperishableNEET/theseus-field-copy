'use strict';

// Geometry stays compatible with the native RGB555 renderer. These meshes
// never enter the water, ground-cover, or traversal systems.
function fieldOpticalMesh(group,columns,rows,patches,order){
 const geometry=new THREE.BufferGeometry();
 const count=columns*rows*patches;
 const position=new THREE.Float32BufferAttribute(new Float32Array(count*3),3).setUsage(THREE.DynamicDrawUsage);
 const color=new THREE.Float32BufferAttribute(new Float32Array(count*4),4).setUsage(THREE.DynamicDrawUsage);
 const triangles=[];
 for(let patch=0;patch<patches;patch++)for(let row=0;row<rows-1;row++)for(let i=0;i<columns-1;i++){
  const a=(patch*rows+row)*columns+i;
  triangles.push(a,a+1,a+columns,a+1,a+columns+1,a+columns);
 }
 geometry.setAttribute('position',position);
 geometry.setAttribute('color',color);
 geometry.setIndex(triangles);
 const mesh=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({
  vertexColors:true,transparent:true,depthWrite:false,side:THREE.DoubleSide,fog:false
 }));
 mesh.visible=false;mesh.frustumCulled=false;mesh.renderOrder=order;mesh.userData.temporary=true;group.add(mesh);
 return mesh;
}

function fieldSundogStrength(sun,reading,clouds,visibility,air){
 const low=blendAt(sun.y,.017,.076)*(1-blendAt(sun.y,.23,.37));
 const crystals=(1-blendAt(reading.temperature,-1,14))*blendAt(clouds.high,.37,.70);
 return low*crystals*(1-blendAt(clouds.deck,.17,.53))*(1-blendAt(clouds.rain,.06,.30))*
  (1-blendAt(Math.max(visibility.mist,visibility.smog,air.dustStorm),.10,.62));
}

const sundogWidths=[-.039,-.019,-.005,.006,.027,.055];
const sundogInks=[
 [.93,.30,.18,0],[.95,.39,.22,.47],[.96,.64,.37,.83],
 [.89,.79,.64,.84],[.53,.70,.84,.39],[.61,.75,.85,0]
];
function paintFieldSundogs(mesh,sun,strength){
 mesh.visible=strength>.035;
 if(!mesh.visible)return;
 const {position,color}=mesh.geometry.attributes,eye=camera.position;
 const azimuth=Math.atan2(sun.x,sun.z),elevation=Math.asin(sun.y);
 // Keep both spots level with the sun and 22 degrees from it on the dome.
 const offset=Math.acos((.9271838546-sun.y*sun.y)/(1-sun.y*sun.y));
 for(let dog=0;dog<2;dog++){
  const side=dog?1:-1,center=azimuth+side*offset;
  for(let row=0;row<3;row++){
   const lift=(row-1)*.029,span=fieldSkyRange*Math.cos(elevation+lift);
   for(let i=0;i<sundogWidths.length;i++){
    const id=(dog*3+row)*sundogWidths.length+i,theta=center+side*sundogWidths[i];
    const [r,g,b,glow]=sundogInks[i];
    position.setXYZ(id,eye.x+span*Math.sin(theta),eye.y+fieldSkyRange*Math.sin(elevation+lift),eye.z+span*Math.cos(theta));
    color.setXYZW(id,r,g,b,row===1?glow*strength:0);
   }
  }
 }
 position.needsUpdate=color.needsUpdate=true;
}

function fieldMirageStrength(p,reading,clouds,visibility,wind,air,light){
 const biome=groundBiome(p.x,p.z);
 if(!fieldMirageGroundKind(biome))return 0;
 const surfaceHeat=reading.temperature+12*light*(1-.62*clouds.cover);
 const gradient=blendAt(surfaceHeat-reading.temperature,3,8)*blendAt(surfaceHeat,32,46);
 return gradient*(1-blendAt(districtWetness(p.x,p.z),.04,.31))*(1-blendAt(wind.openSpeed,7,14))*
  (1-blendAt(Math.max(visibility.mist,visibility.smog,air.dustStorm),.05,.47));
}

const mirageColumns=11,mirageRows=3;
function fieldMirageGroundKind(biome){return biome==='sand'||biome==='needle'||biome==='copper'||biome==='dune'||biome==='badland'}
function fieldMirageGround(cache,p,dx,dz){
 const points=cache.points;
 for(let row=0;row<mirageRows;row++)for(let i=0;i<mirageColumns;i++){
  const side=(i-5)/5,index=row*mirageColumns+i;
  const distance=85+row*9+3.8*Math.sin(i*1.09+row*.29),across=side*36;
  const x=p.x+dx*distance-dz*across,z=p.z+dz*distance+dx*across;
  points[index]={x,y:sandHeight(x,z),z};
 }
 for(let i=0;i<mirageColumns;i++){
  const lo=points[i],mid=points[i+mirageColumns],hi=points[i+mirageColumns*2];
  const neighboring=points[mirageColumns+Math.min(mirageColumns-1,i+1)];
  const slope=Math.max(Math.abs(lo.y-mid.y),Math.abs(hi.y-mid.y),2*Math.abs(mid.y-neighboring.y));
  const biome=groundBiome(mid.x,mid.z);
  const dry=fieldMirageGroundKind(biome)&&lakeDistance(mid.x,mid.z)>1.55&&
   fieldWaterDepthAt(mid.x,mid.z,mid.y)<.02;
  mid.fade=dry?(1-blendAt(slope,1.2,4.3))*blendAt(i,0,2)*(1-blendAt(i,mirageColumns-3,mirageColumns-1)):0;
 }
 cache.x=p.x;cache.z=p.z;cache.dx=dx;cache.dz=dz;cache.next=elapsed+.28;cache.expires=elapsed+2;
}

function paintFieldMirage(mesh,cache,p,strength,horizon){
 mesh.visible=false;
 if(strength<.045)return;
 const view=camera.matrixWorld.elements,length=Math.hypot(view[8],view[10]);
 if(length<.15)return;
 const dx=-view[8]/length,dz=-view[10]/length;
 if(elapsed>=cache.expires||
    (elapsed>=cache.next&&(Math.hypot(p.x-cache.x,p.z-cache.z)>3||cache.dx*dx+cache.dz*dz<.994)))
  fieldMirageGround(cache,p,dx,dz);
 const {position,color}=mesh.geometry.attributes;
 for(let row=0;row<mirageRows;row++)for(let i=0;i<mirageColumns;i++){
  const id=row*mirageColumns+i,point=cache.points[id];
  if(!point)return;
  const middle=cache.points[i+mirageColumns];
  // A narrow, shimmering reflected sky band. Sloped land breaks the illusion.
  const ripple=Math.sin(elapsed*7+i*2.27),fade=row===1?strength*middle.fade*(.54+.12*ripple):0;
  if(fade>.02)mesh.visible=true;
  position.setXYZ(id,point.x+dx*ripple*.45,point.y+.095+ripple*.025,point.z+dz*ripple*.45);
  color.setXYZW(id,.17+horizon.r*.22,.34+horizon.g*.22,.46+horizon.b*.22,fade);
 }
 position.needsUpdate=color.needsUpdate=true;
}

function updateFieldOptics(atmosphere,p,reading,clouds,visibility,wind,air,light){
 const sun=atmosphere.uniforms.solar.value;
 const dogs=fieldSundogStrength(sun,reading,clouds,visibility,air);
 const mirage=fieldMirageStrength(p,reading,clouds,visibility,wind,air,light);
 atmosphere.sundog=dogs;
 atmosphere.mirage=mirage;
 let optics=atmosphere.optics;
 if(!optics&&(dogs>.035||mirage>.045)){
  optics=atmosphere.optics={dogs:fieldOpticalMesh(world,6,3,2,-89),mirage:fieldOpticalMesh(world,mirageColumns,mirageRows,1,2),
   cache:{points:[],x:Infinity,z:Infinity,dx:0,dz:0,next:0,expires:0}};
 }
 if(!optics)return;
 paintFieldSundogs(optics.dogs,sun,dogs);
 paintFieldMirage(optics.mirage,optics.cache,p,mirage,atmosphere.uniforms.horizon.value);
}
