'use strict';

// The incline and both cuts are surveyed in field coordinates. Each vertex
// carries its finished elevation so scenery, boots and axles use one grade.
const quarryIncline=[[13,21,.35],[59,35,7.55]];
const quarryFootCut=[[59,35,7.55],[52,32,7],[49,25,5.2],[52,19,3.6],[57,15,2.1],[58,8,-.42]];
const quarrySawCut=[[59,35,7.55],[65,34,7.5],[69,28,6.1],[66,20,4.25],[63,15,2.5],[58,8,-.42]];
const quarrySpoilWalk=[[49,25,5.2],[42,21.5,4.1],[32,19.3,2.8],[24,18.1,1.65],[17.5,18.6,.74],[13,21,.35]];
const quarryLines=[quarryIncline,quarryFootCut,quarrySawCut,quarrySpoilWalk];
let quarryWorks=null;
let quarryTrolleyVoice=null;

function quarryBed(x,z){
 if(x<6||x>77||z<7||z>43)return null;
 let nearest=Infinity,level=0;
 for(const path of quarryLines){
  for(let i=1;i<path.length;i++){
   const [ax,az,ay]=path[i-1],[bx,bz,by]=path[i];
   const dx=bx-ax,dz=bz-az;
   const t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz)));
   const sq=(x-ax-dx*t)**2+(z-az-dz*t)**2;
   if(sq<nearest){nearest=sq;level=ay+(by-ay)*t}
  }
 }
 const weight=(1-blendAt(Math.sqrt(nearest),3,8))*blendAt(z,7,10);
 return weight>0?{weight,level}:null;
}
function quarryGrade(x,z,ground){
 const bed=quarryBed(x,z);
 return bed?ground+(bed.level-ground)*bed.weight:ground;
}
const quarryRun=Math.hypot(46,14),quarryYaw=Math.atan2(46,14);
function quarryRailPoint(distance,lane){
 const along=distance/quarryRun;
 return {x:13+46*along+lane*14/quarryRun,z:21+14*along-lane*46/quarryRun};
}
function quarryStrip(root,path,offset,width,color,gradeLimit=Infinity){
 const verts=[],idx=[];
 for(let i=1;i<path.length;i++){
  const [ax,az]=path[i-1],[bx,bz]=path[i],dx=bx-ax,dz=bz-az,len=Math.hypot(dx,dz);
  if(len<.001)continue;
  const count=Math.ceil(len/.9),start=verts.length/3;
  for(let j=0;j<=count;j++){
   for(const side of [-1,1]){
    const lateral=offset+side*width/2;
    const x=ax+dx*j/count+dz/len*lateral,z=az+dz*j/count-dx/len*lateral;
    verts.push(x,sandHeight(x,z)+.044,z);
   }
   if(j){
    const n=start+j*2;
    if(gradeLimit<Infinity){
     const y=k=>verts[k*3+1];
     const climb=Math.max(Math.abs(y(n)-y(n-2)),Math.abs(y(n+1)-y(n-1)))/(len/count);
     const bank=Math.max(Math.abs(y(n)-y(n+1)),Math.abs(y(n-2)-y(n-1)))/width;
     if(climb>gradeLimit||bank>1.15)continue;
    }
    idx.push(n-2,n-1,n,n-1,n+1,n);
   }
  }
 }
 const geo=new THREE.BufferGeometry();
 geo.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));geo.setIndex(idx);
 const mat=new THREE.MeshBasicMaterial({color,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2});
 const strip=new THREE.Mesh(geo,mat);strip.userData.temporary=true;root.add(strip);return strip;
}
// Distances and lanes use the same survey as the track and its moving collision bodies.
function inclinePath(stations){
 return stations.map(([d,lane])=>{
  const {x,z}=quarryRailPoint(d,lane);
  return [x,z,.35+7.2*d/quarryRun];
 });
}
const quarryRace=inclinePath([[7,-6],[16,-6],[29,-6],[42,-6],[46,-6]]);
const quarryBypass=inclinePath([[7,-9],[26,-9],[37,-8],[42,-6]]);
quarryLines.push(quarryRace,quarryBypass);
function inQuarryWater(x,z){
 const q=quarryWorks;
 if(!q||q.root.parent!==world||x<12||x>57||z<20||z>46)return false;
 const dx=x-13,dz=z-21,d=(46*dx+14*dz)/quarryRun,lane=(14*dx-46*dz)/quarryRun;
 if(d<7||d>46||Math.abs(d-16)<.98||bankBridgePassable(d))return false;
 const sheet=q.sheets[Math.floor((d-7)/3.5)];
 const width=sheet?.visible ? .98 : (d<=17.3||d>=21 ? .265 : 0);
 return width>0&&Math.abs(lane+6)<width;
}
// A two-course tile of wet dressed stone. The moving water is a separate span pass.
function quarryStoneTile(){
 const size=32,texels=new Uint8Array(size*size*4);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const row=y>>3,column=(x+8*(row&1))&31,block=column>>4;
  const joint=(y&7)===0||(column&15)===0;
  const grain=((7*x+13*y+(x*y)%11)%9)-4;
  const tone=joint?55:111+((row*7+block*11)%19)+grain;
  texels.set([tone,tone+10,tone+3,255],4*(y*size+x));
 }
 const map=new THREE.DataTexture(texels,size,size);
 map.wrapS=map.wrapT=THREE.RepeatWrapping;map.needsUpdate=true;
 return map;
}

// Painted staff plate on the fixed post. Shapes are in the plate's painted
// coordinates so the water bands stay registered across all four drawings.
function quarryFloodGauge(){
 const bands=[[45,115,123],[221,207,161],[208,155,72],[146,62,48]];
 const stamps=['111101101101111','010110010010111','111001111100111','111001111001111'];
 const chips=[[.09,.14,.10,.025],[.93,.29,.09,.041],[.12,.60,.12,.027],[.92,.76,.09,.027],[.17,.91,.08,.035],[.71,.83,.075,.012]];
 const levels=[64,32,16,8].map((width,level)=>{
  const height=width*2,data=new Uint8Array(width*height*4);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
   const u=(x+.5)/width,v=(y+.5)/height;
   const band=v<.23?3:v<.44?2:v<.68?1:0;
   let ink=bands[band],grain=level===0?(x*37+y*23+x*y*3)%13-6:0;
   if(u<.065||u>.935||v<.026||v>.974)ink=[52,52,46];
   if(level<3&&u>.11&&u<.56&&v>.08&&v<.94){
    const tick=Math.round((v-.08)/.07);
    if(Math.abs(v-.08-tick*.07)<(tick%3===0?.009:.005)&&u<(tick%3===0?.56:.32)){
     ink=v>.68||v<.23?[232,216,167]:[74,61,44];
    }
   }
   if(level<2){
    const digitRow=Math.round((v-.08)/.21);
    const stamp=stamps[3-digitRow];
    const sy=Math.floor((v-(.055+digitRow*.21))/.011),sx=Math.floor((u-.64)/.063);
    if(stamp&&sx>=0&&sx<3&&sy>=0&&sy<5&&stamp[sy*3+sx]==='1'){
     ink=v<.23?[236,215,170]:[70,58,49];
    }
    const scratch=.355+.043*(u-.49)+.006*Math.sin(31*u);
    if(u>.09&&u<.9&&Math.abs(v-scratch)<.012){
     ink=v<scratch?[72,54,38]:[235,215,177];
    }
    for(const [cx,cy,rx,ry] of chips){
     const chip=Math.abs((u-cx)/rx)+Math.abs((v-cy)/ry);
     if(chip<.91+grain*.024){ink=chip>.69?[184,134,82]:[76,62,51];break;}
    }
   }
   if(level<3&&Math.hypot((u-.5)*.6,Math.min(v,1-v)-.037)<.018)ink=[87,77,66];
   data.set([ink[0]+grain,ink[1]+grain,ink[2]+grain,255],(y*width+x)*4);
  }
  return {data,width,height};
 });
 const {data,width,height}=levels[0],map=new THREE.DataTexture(data,width,height);
 map.mipmaps=[map.image,...levels.slice(1)];
 map.flipY=true;map.colorSpace=THREE.SRGBColorSpace;map.needsUpdate=true;
 return map;
}

let quarryGaugeMaterial=null;
function mountQuarryFloodGauge(gate){
 const bracket=group(-1.20,.86,.30,gate);
 bracket.rotation.y=Math.PI*.31;
 box(0,0,0,.41,1.55,.14,0x544a3e,bracket);
 quarryGaugeMaterial??=new THREE.MeshLambertMaterial({map:quarryFloodGauge(),emissive:0x25201a,flatShading:true});
 const plate=new THREE.Mesh(geo('headgate flood gauge',()=>new THREE.PlaneGeometry(.39,1.52)),quarryGaugeMaterial);
 plate.position.z=.072;
 plate.name='Headgate flood gauge';
 bracket.add(plate);
}
// Four palette entries per material: recess, face, and the two opposed bevels.
const quarryMaterialPalettes={
 wet:[[0x414e4c,0x71827d,0x85948c,0x566664],[0x364847,0x687e79,0x8a9a90,0x536663],[0x364847,0x687e79,0x536663,0x8a9a90]],
 iron:[[0x383737,0x655b50,0x817b6d,0x504b45],[0x332e2c,0x665d52,0xc6bba3,0x4b4946],[0x332e2c,0x665d52,0x4b4946,0xc6bba3]]
};
// The eight faces of the headgate's stamped maker's mark share one normal each.
// The SDK bakes their daylight response into the existing three texture banks.
function quarryIronBossBanks(){
 const lights=[[-.15,-.38],[.78,-.48],[-.78,-.48]];
 return lights.map(([lx,ly])=>Array.from({length:8},(_,sector)=>{
  const angle=sector*Math.PI/4;
  const incidence=Math.cos(angle)*lx+Math.sin(angle)*ly;
  const tone=Math.round(117+52*incidence+36*Math.max(0,incidence)**8);
  return (tone+13)<<16|(tone+5)<<8|tone-8;
 }));
}
const quarryMaterialTiles={};
function quarryPaletteTiles(kind){
 if(quarryMaterialTiles[kind])return quarryMaterialTiles[kind];
 const size=32,material=new Uint8Array(size*size);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  let c=1,reflectivity=0;
  if(kind==='wet'){
   const row=y>>3,column=(x+8*(row&1))&31,u=column&15,v=y&7;
   if(!u||!v)c=0;
   else if((u===1||v===1)&&(x+3*y)%5)c=2;
   else if((u===15||v===7)&&(3*x+y)%5)c=3;
   if(c){
    // A broken water-polished ridge runs through each block's face.
    const seam=v-(3+((row+(column>>4))&1)+Math.floor((u-3)/6));
    const breakInRidge=u===(row*3+5)%8+3;
    const ridge=u>=3&&u<=13&&!breakInRidge&&seam===0;
    const shoulder=u>=3&&u<=13&&!breakInRidge&&seam===1;
    reflectivity=ridge?12+(x+y)%4:shoulder?5:c===1?(x+3*y)%3:6+(3*x+y)%7;
   }
  }else{
   const u=x&15,v=y&15;
   if(u===0||v===0)c=0;
   else if(v===1||u===1||(u===4&&v===4))c=2;
   else if(v===15||u===15||(u===5&&v===5))c=3;
   // One octagonal boss spans the four plates. A dark annulus separates
   // its faceted rim from the iron. The centre bears a split chisel stroke.
   const dx=x-15.5,dy=y-15.5,ax=Math.abs(dx),ay=Math.abs(dy);
   const radius=Math.max(ax,ay,(ax+ay)*Math.SQRT1_2);
   if(radius<=9.5){
    c=0;
    if(radius<=8.5)c=4+((Math.round(Math.atan2(dy,dx)/(Math.PI/4))+8)%8);
    if(radius<=4.5)c=(dx<-.5?Math.abs(dy+dx+1)<1:Math.abs(dy+dx-1)<1)?0:1;
   }
  }
  material[y*size+x]=(reflectivity<<4)|c;
 }
 const bossBanks=kind==='iron'?quarryIronBossBanks():null;
 return quarryMaterialTiles[kind]=quarryMaterialPalettes[kind].map((palette,bank)=>{
  const pixels=new Uint8Array(size*size*4);
  material.forEach((packed,i)=>{
   const c=packed&15,rgb=c>=4?bossBanks[bank][c-4]:palette[c];
   const facing=bank===0?.38:c===1||c===bank+1?1:.22;
   // Compose cool reflected light into each bank once, before the raster's one texture fetch.
   const light=(packed>>4)/15*facing;
   pixels.set([Math.min(255,(rgb>>16)+Math.round(37*light)),
    Math.min(255,((rgb>>8)&255)+Math.round(49*light)),
    Math.min(255,(rgb&255)+Math.round(55*light)),255],i*4);
  });
  const map=new THREE.DataTexture(pixels,size,size);
  map.wrapS=map.wrapT=THREE.RepeatWrapping;map.needsUpdate=true;return map;
 });
}
function quarryGateLighting(q){
 if(!q.wetMaterials)return;
 const sun=world.userData.atmosphere?.uniforms.solar.value;
 const across=sun?sun.x*Math.cos(quarryYaw)-sun.z*Math.sin(quarryYaw):0;
 const bank=!sun||sun.y<.08||Math.abs(across)<.18?0:across>0?1:2;
 if(q.paletteBank===bank)return;
 q.paletteBank=bank;
 for(const material of q.wetMaterials)material.map=quarryPaletteTiles('wet')[bank];
 q.board.material.map=quarryPaletteTiles('iron')[bank];
}
function quarryLineSheet(mesh,map,wet=true){
 const pos=mesh.geometry.attributes.position,uv=[];
 for(let i=0;i<pos.count;i++){
  const x=pos.getX(i)-13,z=pos.getZ(i)-21;
  uv.push(((14*x-46*z)/quarryRun+7)/1.96,(46*x+14*z)/quarryRun/1.7);
 }
 mesh.geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
 mesh.material.color.setHex(wet?0xc8e1df:0xffefcc);mesh.material.map=map;mesh.userData.surfaceTag=wet?1:2;
}
// Project the crests from the survey so they travel downhill as the camera turns.
function quarryWaterSpans(span,shade){
 const q=quarryWorks;
 if(!q||q.root.parent!==world||!q.stoneTile)return 0;
 const p=quarryRailPoint(24,-6);
 if(Math.hypot(camera.position.x-p.x,camera.position.z-p.z)>65)return 0;
 const corners=Array.from({length:4},()=>new THREE.Vector3());
 let writes=0;
 function band(start,end,laneA,laneB,ink,op=0){
  for(let i=0;i<4;i++){
   const lane=i===0||i===3?laneA:laneB;
   const d=(i<2?start:end)+.19*Math.sin(start*1.6+lane*2);
   const {x,z}=quarryRailPoint(d,lane),v=corners[i];
   // Static surveyed banks are sampled once at construction.
   const station=Math.max(0,Math.min(87.999,(d-5)*2)),index=Math.floor(station)*2;
   const along=station%1,across=(lane+7)*.5,levels=q.raceLevels;
   const low=levels[index]+across*(levels[index+1]-levels[index]);
   const high=levels[index+2]+across*(levels[index+3]-levels[index+2]);
   v.set(x,low+(high-low)*along+.08,z).project(camera);
   if(v.z < -1||v.z>1)return;
   v.x=(v.x+1)*160;v.y=(1-v.y)*120;
  }
  quarryPolygonSpans(corners,(y,left,right)=>{
   const length=right-left;
   writes+=op===4?shade(y,left,length,2):span(y,left,length,ink,2,op);
  });
 }
 const period=1.42,phase=(elapsed*.78)%period;
 for(let d=7-period-phase;d<46;d+=period){
  const middle=-6+.17*Math.sin(d*2);
  for(const [left,right] of [[-7.04,middle],[middle,-4.96]]){
   band(d,d+.70,left,right,0x0108,1);
   band(d+.35,d+.57,left,right,0x2a30);
  }
  band(d+.56,d+.63,-6.90,-6+.43*Math.sin(d),0x4ad3);
 }
 // Broad reflected light drifts across the current. Dark mortar stays visible
 // inside the patch because the lookup uses each stone's incoming shade.
 const lightPhase=(elapsed*.57)%5.8;
 for(let d=5.9-lightPhase;d<46;d+=5.8){
  band(d,d+1.6,-6.93,-6.14,0,4);
  band(d+.24,d+1.37,-6.14,-5.53,0,4);
  band(d+.53,d+1.08,-5.53,-5.15,0,4);
 }
 return writes+quarryWheelShadow(q,shade);
}

// Walk the covered pixel centers of a convex projected polygon. Shadow spans
// retain a one-pixel margin so a ripple can move a clipped edge onto the screen.
function quarryPolygonSpans(points,draw,margin=0){
 const ys=points.map(v=>v.y);
 for(let y=Math.max(0,Math.ceil(Math.min(...ys)-.5));y<Math.min(240,Math.max(...ys)-.5);y++){
  const cy=y+.5;let lo=Infinity,hi=-Infinity;
  for(let i=0;i<points.length;i++){
   const a=points[i],b=points[(i+1)%points.length];
   if((a.y<=cy)===(b.y<=cy))continue;
   const x=a.x+(b.x-a.x)*(cy-a.y)/(b.y-a.y);
   lo=Math.min(lo,x);hi=Math.max(hi,x);
  }
  const left=Math.max(-margin,Math.ceil(lo-.5)),right=Math.min(320+margin,Math.ceil(hi-.5));
  if(right>left)draw(y,left,right);
 }
}

const quarryWheelStation=19.4;
const quarryWheelRadius=.85;
const quarryPaddles=8;

function quarryWheelShadow(q,shade){
 const atmosphere=world.userData.atmosphere;
 const sun=atmosphere?.uniforms.solar.value;
 if(!sun||sun.y<=.18||camera.position.distanceTo(q.waterwheel.position)>24)return 0;

 // Fit the local receiver plane to the surveyed stone. Project along the
 // sunlight onto it before doing the camera transform.
 const wheel=q.waterwheel;
 const sample=(quarryWheelStation-5)*2, index=Math.floor(sample)*2;
 const sampleMean=i=>(q.raceLevels[i]+q.raceLevels[i+1])*.5;
 const grade=(sampleMean(index+4)-sampleMean(index-4))/2;
 const nx=-46*grade/quarryRun,nz=-14*grade/quarryRun;
 const base=THREE.MathUtils.lerp(sampleMean(index),sampleMean(index+2),sample%1);
 const incidence=nx*sun.x+sun.y+nz*sun.z;
 const strength=.34*blendAt(sun.y,.18,.40)*blendAt(incidence,.26,.48);
 if(strength<.035)return 0;
 const plane=base+nx*wheel.position.x+nz*wheel.position.z;
 const project=new THREE.Matrix4().set(
  1-sun.x*nx/incidence,-sun.x/incidence,-sun.x*nz/incidence,sun.x*plane/incidence,
  -sun.y*nx/incidence,1-sun.y/incidence,-sun.y*nz/incidence,sun.y*plane/incidence,
  -sun.z*nx/incidence,-sun.z/incidence,1-sun.z*nz/incidence,sun.z*plane/incidence,
  0,0,0,1);
 const transform=new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
  .multiply(project).multiply(wheel.matrixWorld);
 /** @type {[number,number][][]} */
 const rows=Array.from({length:240},()=>[]);
 function blade(points){
  const clip=points.map(([x,y,z])=>new THREE.Vector4(x,y,z,1).applyMatrix4(transform));
  const pointsOnScreen=[];
  for(let i=0;i<clip.length;i++){
   const a=clip[i],b=clip[(i+1)%clip.length],da=a.z+a.w,db=b.z+b.w;
   if(da>=0)pointsOnScreen.push(a);
   if((da<0)!==(db<0))pointsOnScreen.push(a.clone().lerp(b,da/(da-db)));
  }
  if(pointsOnScreen.length<3)return;
  for(const p of pointsOnScreen)p.set((1+p.x/p.w)*160,(1-p.y/p.w)*120,0,1);
  quarryPolygonSpans(pointsOnScreen,(y,left,right)=>rows[y].push([left,right]),1);
 }
 for(let i=0;i<quarryPaddles;i++){
  const a=i*2*Math.PI/quarryPaddles,dx=Math.cos(a),dy=Math.sin(a);
  for(const z of [-.34,.34]){
   blade([[dy*.055,-dx*.055,z],[dx*.90+dy*.055,dy*.90-dx*.055,z],
    [dx*.90-dy*.055,dy*.90+dx*.055,z],[-dy*.055,dx*.055,z]]);
  }
  // The outer tip presents a broad face even when the spokes go edge-on.
  blade([[dx*.78,dy*.78,-.38],[dx*.94,dy*.94,-.38],[dx*.94,dy*.94,.38],[dx*.78,dy*.78,.38]]);
 }
 if(!rows.some(row=>row.length))return 0;
 for(let i=0;i<32;i++){
  const level=Math.round(i*(1-strength));
  window.fieldSurface.shadeEntry(i,(level<<10)|(level<<5)|level);
 }
 let writes=0;
 for(let y=0;y<240;y++){
  const row=rows[y];
  if(!row.length)continue;
  row.sort((a,b)=>a[0]-b[0]);
  const ripple=q.draw<.7?Math.round(.86*Math.sin(y*.38-elapsed*4.2)):0;
  let [left,right]=row[0];
  function paint(){
   writes+=shade(y,left,right-left,4);
   writes+=shade(y,left+ripple,right-left,2);
  }
  for(let i=1;i<row.length;i++){
   const [start,end]=row[i];
   if(start>right){paint();left=start;right=end}
   else right=Math.max(right,end);
  }
  paint();
 }
 quarryCrestShade();
 return writes;
}

function quarryCrestShade(){
 for(let i=0;i<32;i++){
  const light=Math.max(0,Math.min(1,(i-4)/13));
  const r=Math.min(31,i+Math.round(9*light));
  const g=Math.min(31,i+Math.round(8*light));
  const b=Math.min(31,i+Math.round(5*light));
  window.fieldSurface.shadeEntry(i,(r<<10)|(g<<5)|b);
 }
}
const headgateWalkingClearance=.875;
function headgateBodyBlocks(body,draw,x,z,padding,footprintOnly){
 const dx=x-body.x,dz=z-body.z,w=body.w/2+padding,d=body.d/2+padding;
 if(Math.abs(dx)>w+d||Math.abs(dz)>w+d)return false;
 const u=Math.abs(dx*body.cos-dz*body.sin),v=Math.abs(dx*body.sin+dz*body.cos);
 return window.fieldKernels?.headgate?.('blocks',u,v,w,d,footprintOnly)??
  ((footprintOnly||draw<headgateWalkingClearance)&&u<w&&v<d);
}
function turnQuarryHeadgate(q){
 const hasCrank=!!record.liftCrank,ready=hasCrank&&heroToolReady();
 const command=window.fieldKernels?.headgate?.('command',hasCrank,ready)??
  (!hasCrank?-1:!ready?0:record.headraceDrawn?1:2);
 if(command<0){noise(.09,.075);tell('A square hole in the iron cheek.',2);return}
 if(!command)return;
 const hub=q.handle.getWorldPosition(new THREE.Vector3());
 beginHeroTool('wind',hub.x,hub.z,q.handle);
 q.handle.visible=true;record.headraceDrawn=command===2;saveBasin();liftWorkSound('gate');
}
function headgateLift(draw,goal,dt,occupied){
 const floor=occupied&&draw>=headgateWalkingClearance?headgateWalkingClearance:0;
 return goal?Math.min(1,draw+dt*.85):Math.max(floor,draw-dt*.85);
}
function buildHeadgate(q){
 const root=q.root;
 const race=(path,width,color,height)=>{
  const m=quarryStrip(root,path,0,width,color);m.position.y=height;return m;
 };
 q.stoneTile=window.fieldSurface?quarryStoneTile():null;
 const bed=race(quarryRace,2.22,0x736b57,0);
 if(q.stoneTile){
  quarryLineSheet(bed,q.stoneTile,false);
  quarryCrestShade();
  q.raceLevels=new Float32Array(89*2);
  for(let i=0;i<89;i++)for(let edge=0;edge<2;edge++){
   const {x,z}=quarryRailPoint(5+i*.5,-7+edge*2);
   q.raceLevels[i*2+edge]=sandHeight(x,z);
  }
 }
 race(quarryBypass,.83,0x686657,0);
 // Short sheets expose the wet bed progressively from the gate down to the crossing.
 q.sheets=[];q.wetMaterials=q.stoneTile?[]:null;
 for(let d=7;d<42;d+=3.5){
  const sheet=race(inclinePath([[d,-6],[d+3.5,-6]]),1.96,0x537f79,.027);
  if(q.stoneTile){quarryLineSheet(sheet,q.stoneTile);q.wetMaterials.push(sheet.material)}
  q.sheets.push(sheet);
 }
 q.diverted=race(quarryBypass,.70,0x628b82,.032);
 for(const [a,b] of [[7,17.3],[21,46]]){
  const ribbon=race(inclinePath([[a,-6],[b,-6]]),.53,0x637e77,.043);
  if(q.stoneTile){quarryLineSheet(ribbon,q.stoneTile);q.wetMaterials.push(ribbon.material)}
 }
 race(inclinePath([[7,-3.1],[14,-3.7],[18,-2.2],[24,-1.35],[30,-3.5],[42,-4.15]]),.91,0xb6a183,.006);
 const at=(d,l)=>{
  const p=quarryRailPoint(d,l),g=group(p.x,sandHeight(p.x,p.z),p.z,root);
  g.rotation.y=quarryYaw;return g;
 };
 // Old sleepers run cross-channel; two pale wheel ruts continue onto the opposite bank.
 for(const d of [15.25,15.75,16.25,16.75]){
  const g=at(d,-6);box(0,.115,0,3.2,.20,.45,0x866847,g);
 }
 for(const d of [15.5,16.5])race(inclinePath([[d,-10.5],[d,-7.6]]),.13,0x77614b,.034);
 const mill=at(quarryWheelStation,-6);
 for(const x of [-1.13,1.13]){
  cutStone(x,.49,0,.42,1.14,.84,0xa99a7e,mill,'monolith');
 }
 const wheel=group(mill.position.x,mill.position.y+quarryWheelRadius-.05,mill.position.z,root);
 wheel.rotation.y=quarryYaw+Math.PI/2;
 // The rim and paddles span this race. The path on the bank stays clear.
 solid(wheel.position.x,wheel.position.z,1.85,.84,wheel.rotation.y);
 for(const z of [-.34,.34]){
  mesh(geo('mill wheel rim',()=>new THREE.TorusGeometry(.84,.055,4,16)),0x67462d,0,0,z,wheel);
  for(let i=0;i<4;i++)box(0,0,z,1.8,.11,.10,0x785333,wheel).rotation.z=i*Math.PI/4;
 }
 for(let i=0;i<quarryPaddles;i++){
  const a=i*2*Math.PI/quarryPaddles;
  box(Math.cos(a)*.86,Math.sin(a)*.86,0,.16,.105,.76,0x90613c,wheel).rotation.z=a;
 }
 // Roll about the wheel's own axle, independently of its world heading.
 wheel.rotation.order='YXZ';
 q.waterwheel=wheel;
 const gate=at(42,-6);
 for(const side of [-1.22,1.22]){
  box(side,1.83,0,.30,3.66,.42,0x877a66,gate);
  const p=quarryRailPoint(42,-6+side);solid(p.x,p.z,.3,.42,quarryYaw);
 }
 mountQuarryFloodGauge(gate);
 box(0,3.72,0,2.8,.24,.48,0x756146,gate);
 q.board=box(0,.60,0,2.12,1.15,.22,0x805e42,gate);
 if(q.stoneTile){q.board.material=q.board.material.clone();q.board.material.color.setHex(0xffffff)}
 const gp=quarryRailPoint(42,-6),body=q.headgateBody=solid(gp.x,gp.z,2.4,.32,quarryYaw);
 body.headgateBlocks=(x,z,padding,footprintOnly)=>headgateBodyBlocks(body,q.draw,x,z,padding,footprintOnly);
 liftSocket(gate,1.19,1.17,.29);
 q.handle=liftHandle(gate,1.19,1.17,.35);q.handle.visible=false;
 // A hammered lip follows the crank's front corner and turns with its shank.
 const lip=geo('headgate crank lip',()=>new THREE.PlaneGeometry(.43,.055));
 q.handleLip=mesh(lip,quarryMaterialPalettes.iron[0][2],.28,.066,.366,q.handle);
 q.handleLip.rotation.x=-Math.PI/3;
 q.handleLip.material=q.handleLip.material.clone();
 const use=quarryRailPoint(43,-4.55);
 target(use.x,use.z,()=>record.headraceDrawn?'E Â· Fill the millrace':'E Â· Turn the headgate',()=>{
  turnQuarryHeadgate(q);
 },1.55);
 // A retaining wall breaks the sightline on the foot approach. Its gap is a refuge clear of both rails.
 for(const d of [21,28]){
  const wall=at(d,-4.35);cutStone(0,1.12,0,.68,2.25,3.9,0xa99a7e,wall,'monolith');
  solid(wall.position.x,wall.position.z,.68,3.9,quarryYaw);
 }
 const signal=at(24.5,-4.15);
 box(0,.88,0,.17,1.76,.17,0x71573f,signal);solid(signal.position.x,signal.position.z,.18,.18);
 box(.33,1.73,0,.86,.13,.14,0x745e47,signal);
 q.telltale=group(.60,1.69,0,signal);
 box(0,-.19,0,.044,.38,.044,0x534a3a,q.telltale);
 box(0,-.47,0,.32,.29,.22,0xe1b76c,q.telltale);
 q.draw=window.fieldKernels?.headgate?.('seed',!!record.headraceDrawn)??(record.headraceDrawn?1:0);q.axle=undefined;
 updateHeadgate(q,0);
}
function updateHeadgate(q,dt){
 quarryGateLighting(q);
 if(dt){
  const p=hero?.position,occupied=!!p&&q.headgateBody.headgateBlocks(p.x,p.z,.29,true);
  q.draw=window.fieldKernels?.headgate?.('step',dt,occupied)??headgateLift(q.draw,record.headraceDrawn,dt,occupied);
 }
 q.waterwheel.rotation.z=(q.waterwheel.rotation.z+dt*(.16+1.18*(1-q.draw)))%(2*Math.PI);
 q.board.position.y=.6+q.draw*2.4;
 // The shallow ribbons remain visible in the drawn-down bed.
 for(const [i,sheet] of q.sheets.entries())sheet.visible=q.draw<1-i*.09;
 q.diverted.visible=q.draw>.12;
 if(!heroToolBusy())q.handle.visible=false;
 if(q.handle.visible){
  const sun=world.userData.atmosphere?.uniforms.solar.value;
  const turn=q.handle.rotation.z;
  const across=sun?sun.x*Math.cos(quarryYaw)-sun.z*Math.sin(quarryYaw):0;
  const forward=sun?sun.x*Math.sin(quarryYaw)+sun.z*Math.cos(quarryYaw):0;
  const up=sun?.y??0;
  const incidence=(up*Math.cos(turn)-across*Math.sin(turn))*Math.sqrt(3)/2+forward*.5;
  // Five equal steps feed the renderer's clamped light add for this face only.
  const ink=Math.round(4*blendAt(incidence,.61,.88)*blendAt(up,.08,.25))*2/31;
  q.handleLip.material.emissive.setRGB(ink,ink,ink);
 }
 let nearest=Infinity;
 if(!q.rest)for(const c of q.carts){
  const p=quarryRailPoint(24.5,c.lane);nearest=Math.min(nearest,Math.hypot(c.cart.position.x-p.x,c.cart.position.z-p.z));
 }
 const shake=Math.max(0,1-nearest/14);
 q.telltale.rotation.z=Math.sin(elapsed*12)*shake*.57;
 if(!dt)return;
 // Each bad bearing chirps once per wheel turn, including when the incline reverses.
 const axle=Math.floor(q.travel/(2*Math.PI*.31));
 if(!q.rest&&q.axle!==undefined&&q.axle!==axle&&audio&&soundOn&&!overlay){
  for(const [i,c] of q.carts.entries()){
   const dx=c.cart.position.x-hero.position.x,dz=c.cart.position.z-hero.position.z,dist=Math.hypot(dx,dz);
   const gain=(1-blendAt(dist,2,21))*(c.load.visible?.34:.24);
   if(gain<.006)continue;
   const acoustics=fieldCartAcoustics(c,c.cart.position);
   playFieldCartFoley(i?'wheel':'drum',audio.currentTime+.01,i?207:139,gain,acoustics);
   if(c.load.visible)playFieldCartFoley('block',audio.currentTime+.09,152,gain*.49,acoustics);
  }
 }
 q.axle=axle;
}
function stopQuarryTrolleySound(){
 const voice=quarryTrolleyVoice;
 if(!voice)return;
 quarryTrolleyVoice=null;
 const now=audio.currentTime;
 voice.cart.nextRollSound=now+.14;
 voice.level.gain.setTargetAtTime(0,now,.025);
 voice.source.stop(now+.12);
}
document.addEventListener('visibilitychange',()=>{
 if(document.hidden)stopQuarryTrolleySound();
});
function updateQuarryTrolleySounds(){
 const q=quarryWorks;
 const moving=phase==='desert'&&q?.rolling&&q.root.parent===world&&!q.rest
  &&audio?.state==='running'&&soundOn&&!overlay&&!document.hidden;
 const cart=moving?q.carts.find(c=>c.load.visible):null;
 if(!cart){stopQuarryTrolleySound();return}
 const dx=cart.cart.position.x-hero.position.x,dz=cart.cart.position.z-hero.position.z,dist=Math.hypot(dx,dz);
 const gain=.255*(1-blendAt(dist,2,13));
 if(quarryTrolleyVoice?.cart!==cart||gain<.001)stopQuarryTrolleySound();
 if(gain<.001)return;
 const acoustics=fieldCartAcoustics(cart,cart.cart.position);
 const now=audio.currentTime;
 if(!quarryTrolleyVoice){
  if(now<(cart.nextRollSound??0))return;
  const source=audio.createBufferSource(),level=audio.createGain();
  source.buffer=instrumentSample('trolley');source.playbackRate.value=205/196;
  level.gain.value=0;source.connect(level);
  const position=window.fieldSpatialVoice?fieldPointVoice(level):fieldPanVoice(level,fieldFoleyBus());
  position.set(acoustics,true);
  const voice=quarryTrolleyVoice={source,level,position,cart};
  source.onended=()=>{
   source.disconnect();position.finish();
   if(quarryTrolleyVoice===voice)quarryTrolleyVoice=null;
  };
  source.start(now);
  cart.nextRollSound=now+6;
 }
 quarryTrolleyVoice.level.gain.setTargetAtTime(gain*acoustics.gain,now,.075);
 quarryTrolleyVoice.position.set(acoustics);
}
function clearCartTrack(c,at){
 const p=hero.position;
 // Push to the outer verge in short walkable steps; the tub waits if scenery blocks the shove.
 const side=Math.sign(c.lane),nx=c.body.cos*side,nz=-c.body.sin*side;
 for(const sign of [1,-1]){
  const dx=nx*sign,dz=nz*sign;
  for(let n=1;n<=22;n++){
   const x=p.x+dx*n*.16,z=p.z+dz*n*.16;
   if(!canWalk(x,z,c.body))break;
   if(Math.abs((x-at.x)*c.body.cos-(z-at.z)*c.body.sin)<1.38)continue;
   if(!fieldConditionProtected()&&elapsed>=quarryWorks.hitUntil){
    bruiseFieldCondition();quarryWorks.hitUntil=elapsed+1.1;noise(.12,.13);
   }
   p.x=x;p.z=z;p.y=sandHeight(x,z);locomotion.speed=0;
   for(const foot of rig.contacts)foot.held=false;
   return true;
  }
 }
 return false;
}
function buildQuarry(){
 const root=group(),iron=0x514c40,wood=0x805b3e,face=0xb5a587;
 const grounded=(x,z)=>group(x,sandHeight(x,z),z,root);
 function slab(x,z,w,d,h,color,angle=0,bedrock=false){
  const g=grounded(x,z);g.rotation.y=angle;
  if(bedrock){
   const shape=geo('quarry bench '+x+'/'+z,()=>{
    const rim=[[-.5,-.36],[-.32,-.5],[.38,-.48],[.5,-.23],[.5,.44],[.31,.5],[-.5,.5]];
    const crest=[.91,.92,.79,.78,.98,1,.96],pts=[],idx=[];
    for(const [i,[u,v]] of rim.entries())pts.push(u*w,-10,v*d,u*w,h*crest[i],v*d,u*w*.88,h*(crest[i]+.085),v*d*.86);
    for(let i=0;i<rim.length;i++){
     const a=i*3,b=(i+1)%rim.length*3;
     idx.push(a,a+1,b,b,a+1,b+1,a+1,a+2,b+1,b+1,a+2,b+2);
     if(i>0&&i<rim.length-1)idx.push(2,b+2,a+2);
    }
    const indexed=new THREE.BufferGeometry();indexed.setAttribute('position',new THREE.Float32BufferAttribute(pts,3));
    indexed.setIndex(idx);const flat=indexed.toNonIndexed();indexed.dispose();flat.computeVertexNormals();return flat;
   });
   mesh(shape,color,0,0,0,g);
  }else cutStone(0,h*.48,0,w,h,d,color,g,'monolith');
  solid(x,z,w,d,angle);
  return g;
 }
 for(const lane of [-1.3,1.3]){
  quarryStrip(root,quarryIncline,lane,.068,0x625848);
  for(const offset of [-.62,.62])quarryStrip(root,quarryIncline,lane+offset,.13,iron);
 }
 for(let d=0;d<=quarryRun;d+=2.3){
  const p=quarryRailPoint(d,0);
  box(p.x,sandHeight(p.x,p.z)+.013,p.z,4.32,.055,.23,wood,root).rotation.y=quarryYaw;
 }
 // A broad dust trail goes around the benches. Straight saw cuts lead through them.
 quarryStrip(root,quarryFootCut,0,1.33,0xbda887);
 quarryStrip(root,quarrySawCut,0,.87,0xcbbb9a);
 quarryStrip(root,quarrySpoilWalk,0,.84,0xb39a74);
 for(const [x,z,w,d,h,a] of [
  // Leave a walking approach between the headgate and the first cut bench.
  [59.8,39.6,8.6,2.5,4.4,-.08],[66,38.2,5.1,3,3.2,.26],
  [60,28.8,6.7,3.8,4.2,-.16],[57,23.2,6.1,3.0,3.2,-.3],
  [46.1,26.0,2.6,7.4,2.9,.04],[72.3,26.7,2.5,9,4.4,-.06],
  [69.3,18.6,2.0,5.6,3.1,-.41],[61,19,2.1,2.8,2.35,.18]
 ]){
  const g=slab(x,z,w,d,h,face,a,true);
  box(0,h*.40,d*.50,w*.91,.105,.05,0x857a64,g);
  for(let k=-1;k<=1;k++)box(k*w*.23,h*.72,d*.504,.075,h*.35,.065,0x827965,g);
 }
 // The head sheave turns with the tubs; the forked timber is visible from the yard.
 const head=grounded(62,38.1);head.rotation.y=quarryYaw;
 for(const x of [-1.7,1.7]){
  box(x,3.25,0,.44,6.5,.5,wood,head).rotation.z=x*.036;
  solid(62+x*Math.cos(quarryYaw),38.1-x*Math.sin(quarryYaw),.54,.64,quarryYaw);
 }
 box(0,6.28,0,4.62,.48,.57,iron,head);
 const sheave=liftWheel(head,0,5.55,.35,.97,0x9b6542);
 // An iron dog hooks the block across the lip at the top station.
 const hook=group(0,3.9,0,head);
 box(0,.88,0,.075,2.35,.075,iron,hook);
 box(.11,-.29,0,.29,.14,.16,iron,hook);
 box(.24,-.17,0,.12,.27,.16,iron,hook);
 const carts=[];
 for(const lane of [-1.3,1.3]){
  const cart=group(0,0,0,root);
  cart.rotation.order='YXZ';cart.rotation.y=quarryYaw;
  box(0,.64,0,1.55,.18,2.30,wood,cart);
  for(const x of [-.77,.77])box(x,.96,0,.12,.62,2.30,0x94724d,cart);
  for(const x of [-.79,.79])box(x,1.26,0,.12,.095,2.38,0xc7af80,cart);
  for(const z of [-1.07,1.07])box(0,.91,z,1.48,.54,.12,wood,cart);
  const wheels=[];
  for(const x of [-.65,.65])for(const z of [-.78,.78]){
   const axle=group(x,.31,z,cart);axle.rotation.y=Math.PI/2;
   wheels.push(liftWheel(axle,0,0,0,.31,iron));
  }
  const load=group(0,.75,0,cart);
  for(const z of [-.51,.51])cutStone(0,.36,z,1.28,.72,.87,face,load,'monolith');
  carts.push({cart,wheels,load,lane,body:solid(0,0,1.66,2.35,quarryYaw)});
 }
 // The dog holds a tall slab across the saw lane. Draw it from either side.
 const cradle=grounded(65.8,20);cradle.rotation.y=.42;
 const leaf=group(0,.19,0,cradle);
 cutStone(0,1.35,0,3.22,2.70,.49,face,leaf,'monolith');
 for(const x of [-1.85,1.85])box(x,.51,0,.34,1.03,.53,iron,cradle);
 const dog=box(1.7,.77,.23,.67,.12,.19,0xc28c56,cradle);
 const gateBody=solid(65.8,20,3.27,.55,.42);
 /** @type {{root: typeof root, carts: typeof carts, sheave: typeof sheave, hook: typeof hook, leaf: typeof leaf, dog: typeof dog, gateBody: typeof gateBody, travel: number, up: number, rest: number, open: number, hitUntil?: number, catchBeam?: ReturnType<typeof solid>}} */
 const q=quarryWorks={root,carts,sheave,hook,leaf,dog,gateBody,travel:0,up:1,rest:4,open:record.quarrySlabDown?1:0};
 q.hitUntil=-1;buildHeadgate(q);buildHeadraceEncounter(q);
 if(record.quarrySlabDown)obstacles=obstacles.filter(o=>o!==gateBody);
 for(const z of [18.65,21.35])target(67.15,z,()=>record.quarrySlabDown?'':'E Â· Pull the iron dog',()=>{
  record.quarrySlabDown=true;saveBasin();tone(167,.14,'triangle');noise(.24,.06);
 },1.55);
 // A cut face on the unloading apron has the same dark seam as the quarry wall.
 // A low catch timber keeps loose spoil off the old foot road. Its ends
 // are walkable; a practised surveyor can hop the middle on the descent.
 const sill=grounded(42,21.5);sill.rotation.y=quarryYaw;
 box(0,.18,0,3.05,.36,.24,0x735539,sill);
 q.catchBeam=solid(42,21.5,3.05,.24,quarryYaw,sill.position.y+.36);
 const stock=slab(12,24.1,2.2,1.25,1.10,face);
 box(0,.54,.64,2,.08,.05,0x857a64,stock);
 syncQuarryReturn(q);
 poseQuarry(q);
}
function poseQuarry(q){
 q.sheave.rotation.z=q.travel/.97;
 q.hook.position.y=3.9-(q.rest>0?1.6*Math.sin(Math.PI*q.rest/4):0);
 q.leaf.rotation.x=-q.open*Math.PI*.50;q.leaf.position.y=.19-q.open*.40;q.dog.visible=q.open===0;
 for(const [i,c] of q.carts.entries()){
  const distance=i?quarryRun-q.travel:q.travel,at=quarryRailPoint(distance,c.lane);
  c.cart.position.set(at.x,sandHeight(at.x,at.z),at.z);
  c.cart.rotation.x=-Math.atan2(7.2,quarryRun);
  for(const wheel of c.wheels)wheel.rotation.z=-distance/.31;
  const ascending=i?q.up<0:q.up>0;
  // During the dwell, cargo changes at the terminal halfway through the stop.
  c.load.visible=q.rest>2?ascending:!ascending;
  Object.assign(c.body,{x:at.x,z:at.z});
 }
}
function tickQuarry(dt){
 const q=quarryWorks;if(!q)return;
 q.rolling=false;
 if(Math.abs(hero.position.x-40)>115||Math.abs(hero.position.z-25)>105)return;
 updateHeadgate(q,dt);tickHeadraceEncounter(q,dt);
 if(q.open<1&&record.quarrySlabDown){
  q.open=Math.min(1,q.open+dt*1.28);
  if(q.open===1){obstacles=obstacles.filter(o=>o!==q.gateBody);noise(.20,.085)}
 }
 if(q.rest>0){
  const before=q.rest;
  q.rest=Math.max(0,q.rest-dt);
  if(audio&&before>2&&q.rest<=2){
   for(const [i,c] of q.carts.entries()){
    const dx=c.cart.position.x-hero.position.x,dz=c.cart.position.z-hero.position.z,dist=Math.hypot(dx,dz);
    if(dist>=18)continue;
    const acoustics=fieldCartAcoustics(c,c.cart.position);
    playFieldCartFoley('cartCargo',audio.currentTime,i?182:200,.31*(1-blendAt(dist,2,18)),acoustics);
   }
  }
 }
 else{
  const next=Math.max(0,Math.min(quarryRun,q.travel+q.up*dt*2.85));
  for(const [i,c] of q.carts.entries()){
   const at=quarryRailPoint(i?quarryRun-next:next,c.lane);
   const dx=hero.position.x-at.x,dz=hero.position.z-at.z;
   if(Math.abs(dx*c.body.cos-dz*c.body.sin)<1.14&&Math.abs(dx*c.body.sin+dz*c.body.cos)<1.51&&!clearCartTrack(c,at)){poseQuarry(q);return}
  }
  q.rolling=next!==q.travel;q.travel=next;
  if(next===0||next===quarryRun){
   q.up=-q.up;q.rest=4;
   const p=quarryRailPoint(next,0);
   if(Math.hypot(hero.position.x-p.x,hero.position.z-p.z)<24){tone(432,.12,'triangle');noise(.16,.045)}
  }
 }
 poseQuarry(q);
}

function randomFieldApproach(){
 const picks=Object.values(record.frontierStarts??{}).reduce((sum,n)=>sum+n,0);
 if(picks%4!==3||Math.random()<.35){
  const frontier=frontierStart();
  if(frontier)return {...frontier,landmark:frontier};
 }else{
  // Keep one traditional start in each group without repeating a province.
  (record.frontierStarts??={}).traditional=(record.frontierStarts.traditional??0)+1;
  saveBasin();
 }
 const known=Object.values(record.survey).filter(s=>Number.isFinite(s?.x)&&Number.isFinite(s?.z)&&s.name);
 const anchors=[...sites,peak,inlandLift,{x:59,z:35},{x:57,z:5},...ferry.docks.map(d=>d.stop)];
 if(known.length)anchors.push(known[Math.floor(Math.random()*known.length)]);
 const landmark=anchors[Math.floor(Math.random()*anchors.length)];
 return {x:landmark.x,z:landmark.z,landmark};
}
function settleFieldApproach(landmark){
 // Stream the district first: all ruin walls, trees and moving carts now
 // participate in the same collision query as an ordinary walking step.
 if(landmark.biome&&settleFrontierApproach(landmark))return;
 const angle=Math.random()*Math.PI*2;
 for(const radius of [14,19,23,10,28]){
  for(let i=0;i<24;i++){
   const a=angle+i*Math.PI/12,x=landmark.x+Math.sin(a)*radius,z=landmark.z+Math.cos(a)*radius;
   if(lakeDistance(x,z)<.93||!canWalk(x,z))continue;
   if(landmark.biome&&(groundBiome(x,z)!==landmark.biome||fieldWaterDepthAt(x,z)>.14))continue;
   if(![[1.2,0],[-1.2,0],[0,1.2],[0,-1.2]].every(([dx,dz])=>canWalk(x+dx,z+dz)))continue;
   hero.position.set(x,sandHeight(x,z),z);
   hero.rotation.y=viewAngle=a;
   rig.lastX=x;rig.lastZ=z;rig.lastFacing=a;
   return;
  }
 }
 // The inland yard's regular entrance is a safe landing on unusual old saves.
 hero.position.set(0,sandHeight(0,23),23);hero.rotation.y=viewAngle=0;streamTiles(hero.position);
}

function settleFrontierApproach(landmark){
 const views=[];
 for(const tile of loadedTiles.values())for(const view of tile.frontierViews??[]){
  const distance=Math.hypot(view.x-landmark.x,view.z-landmark.z);
  if(view.kind===landmark.biome&&distance<110)views.push({view,score:distance-(view.discovery?36:0)});
 }
 views.sort((a,b)=>a.score-b.score);
 const turnStart=Math.random()*Math.PI*2;
 for(const {view} of views.slice(0,12))for(const radius of [24,30,18]){
  for(let i=0;i<10;i++){
   const yaw=turnStart+i*Math.PI*.20,x=view.x+Math.sin(yaw)*radius,z=view.z+Math.cos(yaw)*radius;
   const tileKey=Math.floor(x/tileSize+.5)+','+Math.floor(z/tileSize+.5);
   if(!loadedTiles.has(tileKey)||groundBiome(x,z)!==landmark.biome||
      !canWalk(x,z)||fieldWaterDepthAt(x,z)>.10)continue;
   const h=sandHeight(x,z),end=sandHeight(view.x,view.z)+view.height;
   if(![.14,.30,.47,.64,.80].every(t=>{
    const a=x+(view.x-x)*t,b=z+(view.z-z)*t;
    return sandHeight(a,b)<h+2.7+(end-h-2.7)*t;
   }))continue;
   if(![[1,0],[-1,0],[0,1],[0,-1]].every(([dx,dz])=>canWalk(x+dx,z+dz)))continue;
   hero.position.set(x,h,z);
   hero.rotation.y=viewAngle=yaw;
   rig.lastX=x;rig.lastZ=z;rig.lastFacing=yaw;
   return true;
  }
 }
 return false;
}

// A short shelf between the running iron and the headrace. The apron at its
// upper end leaves room for a wide dodge; the pale curb shows the narrow line.
function buildHeadraceEncounter(q){
 quarryStrip(q.root,inclinePath([[29,-4.05],[35,-4.05],[39,-4.05],[42,-4.25]]),0,1.72,0xa89678);
 quarryStrip(q.root,inclinePath([[29,-4.98],[39,-4.98]]),0,.16,0xd0bc98);
 quarryStrip(q.root,inclinePath([[39,-4.01],[42,-4.26]]),0,2.6,0xa89678);
 if(record.headraceCrawlerCleared)return;
 const home=quarryRailPoint(37.5,-4.18),root=group(home.x,sandHeight(home.x,home.z),home.z,q.root);
 const shell=group(0,.55,0,root),plates=[],feet=[];
 rock(0,-.09,-.14,.48,.25,.79,0x493e35,shell);
 for(let i=0;i<3;i++){
  const plate=rock(0,.09,.40-i*.38,.58-i*.05,.28,.35,0x8b7c61,shell);plates.push(plate);
 }
 for(const side of [-1,1]){
  const jaw=box(side*.21,-.06,-.76,.24,.14,.51,0x524438,shell);jaw.rotation.y=side*.21;
  for(const z of [-.47,-.04,.39]){
   const foot=box(side*.51,-.30,z,.48,.13,.15,0x685642,shell);feet.push({foot,side,z});
  }
 }
 const eye=box(0,.014,-.87,.21,.08,.065,0xc08750,shell);
 const shadow=rock(0,.009,0,.78,.018,.96,0x685941,root);
 q.crawler={root,shell,plates,feet,eye,shadow,home,health:3,state:'watch',time:0,aimX:0,aimZ:0,recover:0};
}
function headraceCrawler(){
 const q=quarryWorks,c=q?.crawler;
 return phase==='desert'&&q?.root.parent===world&&c&&c.state!=='spent'?c:null;
}
function headraceGuardTarget(){
 const c=headraceCrawler();
 if(!c)return null;
 const r=c.root.position,p=hero.position;
 return Math.hypot(p.x-r.x,p.z-r.z)<8&&friendlySight(r)?r:null;
}
function headraceState(c,state){
 c.state=state;c.time=0;
}
function exposeHeadraceCrawler(c,duration){
 c.recover=duration;headraceState(c,'open');
}
function headraceSwordTarget(){
 const c=headraceCrawler();
 if(!c)return null;
 const p=hero.position,r=c.root.position;
 const beside=Math.sin(c.root.rotation.y)*(p.x-r.x)+Math.cos(c.root.rotation.y)*(p.z-r.z)>-.22;
 return {x:r.x,y:r.y+.58,z:r.z,radius:.68,hard:c.state!=='open'&&!beside,
 bash(){
  if(c.state==='spent'||c.state==='open')return false;
  exposeHeadraceCrawler(c,1.05);return true;
 },
 hit(){
  if(c.state!=='open'&&!beside)return;
  if(--c.health>0){exposeHeadraceCrawler(c,.82);return}
  headraceState(c,'spent');record.headraceCrawlerCleared=true;saveBasin();
  tone(94,.23,'triangle');
 }};
}
function tickHeadraceEncounter(q,dt){
 const c=q.crawler;if(!c||!c.root.visible)return;
 const p=hero.position,r=c.root.position;
 const dx=p.x-r.x,dz=p.z-r.z,dist=Math.hypot(dx,dz);
 c.time+=dt;
 if(c.state==='watch'){
  const across=((p.x-13)*14-(p.z-21)*46)/quarryRun;
  if(dist<5.5&&dist>.001&&across<-2.6&&across>-7.2&&friendlySight(r)&&!benchRest&&!yardTalk){
   c.aimX=dx/dist;c.aimZ=dz/dist;c.root.rotation.y=Math.atan2(-dx,-dz);
   headraceState(c,'wind');
   if(audio)playFoley('block',audio.currentTime,142,.25);
  }
 }else if(c.state==='wind'&&c.time>=.62){
  headraceState(c,'lunge');
  if(audio)playFoley('swish',audio.currentTime,166,.34);
 }else if(c.state==='lunge'){
  const x=r.x+c.aimX*dt*8,z=r.z+c.aimZ*dt*8;
  const lane=((x-13)*14-(z-21)*46)/quarryRun;
  if(lane>-2.48||lane<-5.9||!canWalk(x,z)||c.time>=.53){
   exposeHeadraceCrawler(c,1.4);
  }else{
   r.x=x;r.z=z;
   if(Math.hypot(p.x-x,p.z-z)<1.04&&friendlySight(r)){
    if(guardIsSet(-c.aimX,-c.aimZ)){
     shieldKick=1;flashShieldEdge();
     if(audio)playFoley('rimKnock',audio.currentTime,188,.7);
     exposeHeadraceCrawler(c,1.55);
    }else if(!fieldConditionProtected()){
     if(bruiseFieldCondition())retreatFieldCondition(c.home);
     noise(.13,.04);exposeHeadraceCrawler(c,1.15);
    }
   }
  }
 }else if(c.state==='open'&&c.time>=c.recover){
  headraceState(c,'return');
 }else if(c.state==='return'){
  const hx=c.home.x-r.x,hz=c.home.z-r.z,left=Math.hypot(hx,hz);
  const step=Math.min(1,dt*3.4/Math.max(.001,left));
  r.x+=hx*step;r.z+=hz*step;
  if(step===1)headraceState(c,'watch');
 }else if(c.state==='spent'){
  c.root.scale.y=1-.75*blendAt(c.time,0,.5);
  if(c.time>.55)c.root.visible=false;
 }
 const winding=c.state==='wind'?blendAt(c.time,0,.58):0,open=c.state==='open'?1:0;
 c.shell.position.y=.55-.20*winding;
 c.shell.rotation.x=.24*winding-.32*open;
 c.plates.forEach((plate,i)=>{plate.rotation.x=(.10+i*.12)*open});
 c.eye.scale.set(1+winding*.65,1+winding*.65,1);
 for(const {foot,side,z} of c.feet)
  foot.rotation.y=side*(.2*winding+((c.state==='return'||c.state==='lunge')?.44*Math.sin(c.time*36+z*4):0));
 r.y=sandHeight(r.x,r.z);
}
