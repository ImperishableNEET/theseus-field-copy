'use strict';
let evaluationLand=null;
const landingBoardMaterials=[];
let westPlaqueMaterial;
function markWestBoard(board){
 if(!westPlaqueMaterial){
  const plate=document.createElement('canvas');plate.width=192;plate.height=44;
  const c=plate.getContext('2d');
  c.fillStyle='#54443b';c.fillRect(0,0,192,44);
  c.fillStyle='#9a503d';c.fillRect(3,3,186,38);
  c.strokeStyle='#dbc599';c.strokeRect(6,6,180,32);
  c.fillStyle='#f6e4bb';c.textAlign='center';c.textBaseline='middle';c.font='bold 22px monospace';
  c.fillText('WEST LANDING',96,22);
  const map=new THREE.CanvasTexture(plate);map.colorSpace=THREE.SRGBColorSpace;
  westPlaqueMaterial=new THREE.MeshLambertMaterial({map,side:THREE.DoubleSide});
 }
 box(0,2.72,0,2.76,.59,.14,0x6d5744,board);
 for(const side of [-1,1]){
  const plate=new THREE.Mesh(geo('west landing enamel',()=>new THREE.PlaneGeometry(2.71,.55)),westPlaqueMaterial);
  plate.position.set(0,2.72,side*.073);plate.rotation.y=side<0?Math.PI:0;board.add(plate);
 }
}

function evaluationRoute(x,z){
 const e=evaluationLand,dx=x-e.far.x,dz=z-e.far.z,along=dx*e.ux+dz*e.uz;
 return {along,side:dx*e.uz-dz*e.ux-e.bend(along)};
}
function evaluationPathClearance(x,z){
 const e=evaluationLand;if(!e||e.world!==world)return false;
 if(e.sights&&sightCorridor(e,x,z))return true;
 if(Math.abs(x-e.far.x)>74||Math.abs(z-e.far.z)>74)return false;
 const {along,side}=evaluationRoute(x,z);
 return along>0&&along<57&&Math.abs(side)<3.1;
}
function evaluationRise(x,z,h){
 const e=evaluationLand;if(!e||e.world!==world)return h;
 const dx=x-e.west.x,dz=z-e.west.z;
 if(Math.abs(dx)<8&&Math.abs(dz)<8){
  const along=dx*e.westUx+dz*e.westUz,side=dx*e.westUz-dz*e.westUx;
  const support=blendAt(along,-1.75,.3)*(1-blendAt(along,3.7,7))*(1-blendAt(Math.abs(side),1.05,2.6));
  h+=(Math.max(h,.54)-h)*support;
 }
 if(Math.abs(x-e.far.x)>77||Math.abs(z-e.far.z)>77)return h;
 const {along,side}=evaluationRoute(x,z);
 // The long, shallow spine rejoins the surrounding relief beyond the summit.
 const crest=blendAt(along,3,40)*(1-blendAt(along,46,74));
 return h+5.6*crest*(1-blendAt(Math.abs(side),3,14));
}
function evaluationReflectionHit(x,z,radius=0,edge=.23){
 const e=evaluationLand;if(!e||e.world!==world)return false;
 const r=e.reflection,dx=x-r.x,dz=z-r.z;
 const along=dx*r.ux+dz*r.uz,across=Math.abs(dx*r.uz-dz*r.ux);
 if(across>1.56+radius+edge||Math.abs(along)>4.3+radius+edge||lakeDistance(x,z)<.74)return false;
 function touches(width,center,length){
  const offset=Math.abs(along-center);
  return Math.hypot(Math.max(0,across-width),Math.max(0,offset-length))<=radius+edge
      &&Math.hypot(across+width,offset+length)>=radius-edge;
 }
 return touches(.16,0,4.3)||[.30,.60,.90].some(t=>touches(1.56,(.5-t)*8.6,.02*8.6));
}
function evaluationRippleTouches(){
 for(const mark of surfaceRipples){
  const age=rippleClock.value-mark.z;
  if(age>=0&&age<1.85&&evaluationReflectionHit(mark.x,mark.y,.06+age*1.14,.08))return true;
 }
 return false;
}
function makeEvaluationReflection(e){
 const r=e.reflection;
 reflectedStrips(world,new THREE.Vector3(r.x,.495,r.z),Math.atan2(r.ux,r.uz),8.6,96,t=>{
  return [.30,.60,.90].some(center=>Math.abs(t-center)<.02)?1.56:.16;
 },nightSky?0x233136:0x394c50,.67,.72);
}
function makeEvaluationSign(e){
 const q=e.sign,g=group(q.x,sandHeight(q.x,q.z),q.z);
 g.rotation.y=Math.atan2(-e.ux,-e.uz);
 for(const side of [-1,1])box(side*.84,.87,0,.115,1.91,.14,0x5d5446,g);
 box(0,1.72,0,2.33,.93,.13,0x584d3f,g);
 solid(q.x,q.z,2.33,.19,g.rotation.y);
 // A small landing bell hangs out beyond the end of the board.
 box(1.29,1.54,.045,.52,.07,.09,0x514a3b,g);
 const pivot=group(1.50,1.50,.045,g);
 taper(pivot,0,-.10,0,.06,.105,.20,1,0x8c7956);
 taper(pivot,0,-.28,0,.10,.24,.21,1,0x9f885e);
 const tongue=group(0,-.08,0,pivot);
 box(0,-.18,0,.034,.32,.034,0x4c4639,tongue);
 rock(0,-.35,0,.052,.066,.052,0x625545,tongue);
 e.landingBell={pivot,tongue,center:pivot.getWorldPosition(new THREE.Vector3()),angle:0,speed:0,contact:false};
 const lines=[['WEST LANDING','RETURN SERVICE'],['FERRY WORKS','LAKE SECTION 02']];
 for(let side=0;side<2;side++){
  if(!landingBoardMaterials[side]){
   const panel=document.createElement('canvas');panel.width=192;panel.height=76;
   const c=panel.getContext('2d');c.fillStyle='#828878';c.fillRect(0,0,192,76);
   for(let y=0;y<76;y++){c.fillStyle=y%9<2?'#797f70':'#858a7b';c.fillRect(0,y,192,1)}
   c.fillStyle='#4d584b';c.fillRect(3,3,186,70);c.fillStyle='#c4bd99';c.fillRect(5,5,182,66);
   c.fillStyle='#41493f';c.fillRect(12,38,168,1);c.textAlign='center';c.font='bold 19px monospace';c.fillText(lines[side][0],96,31);
   c.font='14px monospace';c.fillText(lines[side][1],96,59);
   for(const x of [8,181])for(const y of [8,65])c.fillRect(x,y,3,3);
   const tex=new THREE.CanvasTexture(panel);tex.colorSpace=THREE.SRGBColorSpace;tex.magFilter=THREE.LinearFilter;
   landingBoardMaterials[side]=new THREE.MeshLambertMaterial({map:tex});
  }
  const panel=new THREE.Mesh(geo('landing enamel board',()=>new THREE.PlaneGeometry(2.27,.895)),landingBoardMaterials[side]);
  panel.position.set(0,1.72,side?-.069:.069);panel.rotation.y=side?Math.PI:0;g.add(panel);
 }
 target(q.x,q.z,'E · Read notice',()=>{
  const facing=(hero.position.x-q.x)*e.ux+(hero.position.z-q.z)*e.uz;
  tell(lines[facing<0?0:1].join('  /  '),3);
 },2.6);
}
function updateLandingBell(dt){
 const b=evaluationLand?.landingBell;
 if(!b||evaluationLand.world!==world)return;
 const dx=hero.position.x-b.center.x,dz=hero.position.z-b.center.z;
 const contact=dx*dx+dz*dz<.53*.53&&Math.abs(hero.position.y+1.22-(b.center.y-.23))<.65;
 if(contact&&!b.contact){
  b.speed+=(dx*evaluationLand.uz-dz*evaluationLand.ux<0?-1:1)*2.7;
  if(soundOn){tone(706,.095,'triangle');noise(.026,.017)}
 }
 b.contact=contact;
 b.speed+=(-39*b.angle-4.8*b.speed)*dt;b.angle+=b.speed*dt;
 b.pivot.rotation.z=.06+b.angle;b.tongue.rotation.z=-b.angle*.74;
}
function makeEvaluationPath(e){
 const pts=[],colors=[],indices=[],rows=90,cols=7;
 for(let row=0;row<=rows;row++){
  const t=row*.62,fade=blendAt(t,.3,4)*(1-blendAt(t,40,56));
  const w=1.35+.18*Math.cos(t*.48)+.16*Math.sin(t*.23);
  for(let col=0;col<cols;col++){
   const v=col/3-1,p=e.pathAt(t,v*w);
   const h=sandHeight(p.x,p.z);
   pts.push(p.x,h+.045,p.z);
   const c=new THREE.Color(col===3?0x978b6d:col===2||col===4?0x857d62:0x77785f);
   const opacity=(1-Math.abs(v)**2)*fade*.84;
   colors.push(c.r,c.g,c.b,opacity);
   if(!row||!col)continue;
   const k=row*cols+col;indices.push(k-cols-1,k,k-1,k-cols-1,k-cols,k);
  }
 }
 const g=new THREE.BufferGeometry();g.setIndex(indices);g.setAttribute('position',new THREE.Float32BufferAttribute(pts,3));g.setAttribute('color',new THREE.Float32BufferAttribute(colors,4));g.computeVertexNormals();
 const mat=new THREE.MeshLambertMaterial({side:THREE.DoubleSide,vertexColors:true,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
 const path=new THREE.Mesh(g,mat);path.userData.temporary=true;world.add(path);
}
function buildEvaluationLandscape(westIndex){
 const westDock=ferry.docks[westIndex],farDock=ferry.docks[1-westIndex],west=westDock.stop,far=farDock.stop;
 const unit=(x,z)=>{const n=Math.hypot(x,z)||1;return {x:x/n,z:z/n}};
 const center=lakeside.center,out=unit(far.x-center.x,far.z-center.z),w=unit(west.x-center.x,west.z-center.z);
 /** @type {{west: FieldMotion, far: FieldMotion, world: typeof world, ux: number, uz: number, westUx: number, westUz: number, bend?(at: number): number, pathAt?(at: number, offset?: number): FieldMotion, sign?: FieldMotion, reflection?: FieldMotion & {ux: number, uz: number}}} */
 const e=evaluationLand={west,far,world,ux:out.x,uz:out.z,westUx:w.x,westUz:w.z};
 e.bend=t=>2.8*Math.sin(t*.076)-1.2*Math.sin(t*.14);
 e.pathAt=(t,offset=0)=>({x:far.x+t*e.ux+(e.bend(t)+offset)*e.uz,z:far.z+t*e.uz-(e.bend(t)+offset)*e.ux});
 // Bend around pre-existing generated landmarks before the path is surfaced.
 // Candidate headings stay on the landward half of the compass.
 let bestHeading=out,bestClearance=-Infinity;
 for(const angle of [0,.29,-.29,.54,-.54,.81,-.81]){
  const c=Math.cos(angle),s=Math.sin(angle);
  e.ux=c*out.x-s*out.z;e.uz=s*out.x+c*out.z;
  let clearance=Infinity;
  for(let t=5;t<58;t+=2.5){
   const p=e.pathAt(t),site=remoteSite(Math.floor(p.x/tileSize+.5),Math.floor(p.z/tileSize+.5));
   if(site)clearance=Math.min(clearance,Math.hypot(p.x-site.x,p.z-site.z)-16);
   clearance=Math.min(clearance,Math.hypot(p.x-lakeside.position.x,p.z-lakeside.position.z)-8);
  }
  if(clearance>bestClearance){bestHeading={x:e.ux,z:e.uz};bestClearance=clearance}
  if(clearance>=2)break;
 }
 e.ux=bestHeading.x;e.uz=bestHeading.z;
 e.sign=e.pathAt(5.1,2.15);
 // Pick a shallow bay off the side of the working jetty. Its radius depends on
 // the real irregular bank; both boots can reach the ink from ordinary dry land.
 let best=null,cost=Infinity;
 for(const lateral of [-5,-6,5,6])for(let inward=.8;inward<5.9;inward+=.25){
  const x=west.x-inward*w.x+lateral*w.z,z=west.z-inward*w.z-lateral*w.x;
  const radius=lakeDistance(x,z),score=Math.abs(radius-.865)+.002*Math.abs(lateral);
  if(radius<.80||radius>.92||!canWalk(x,z)||score>=cost)continue;
  best={x,z};cost=score;
 }
 if(!best)best={x:west.x-2.5*w.x-4*w.z,z:west.z-2.5*w.z+4*w.x};
 const tower=unit(peak.x-best.x,peak.z-best.z);e.reflection={...best,ux:tower.x,uz:tower.z};
 const deck=group(west.x,0,west.z);deck.rotation.y=Math.atan2(w.x,w.z);
 for(let n=0;n<5;n++){
  const t=1.35+n*.47,h=sandHeight(west.x+w.x*t,west.z+w.z*t);
  box(0,h+.035,t,1.47,.09,.44,n%2?0x897b5f:0x766c56,deck);
 }
 const q={x:west.x+3*w.x+1.40*w.z,z:west.z+3*w.z-1.40*w.x};
 const post=group(q.x,sandHeight(q.x,q.z),q.z);solid(q.x,q.z,.36,.38);
 taper(post,0,.39,0,.16,.22,.78,.95,0x665f4c,6);
 const rope=mesh(geo('landing mooring coil',()=>new THREE.TorusGeometry(.24,.044,4,10)),0xb0a178,0,.61,0,post);rope.rotation.x=Math.PI/2;
 makeEvaluationReflection(e);makeEvaluationSign(e);makeEvaluationPath(e);makeLandingSights(e);
 return e;
}
function sightCorridor(e,x,z){
 if(Math.abs(x-e.west.x)>136||Math.abs(z-e.west.z)>136)return false;
 for(const sight of e.sights){
  for(const end of sight.ends){
   const dx=end.x-sight.x,dz=end.z-sight.z;
   const t=Math.max(0,Math.min(1,((x-sight.x)*dx+(z-sight.z)*dz)/(dx*dx+dz*dz)));
   if(Math.hypot(x-sight.x-t*dx,z-sight.z-t*dz)<3.1)return true;
  }
 }
 return false;
}
function sightAim(s,end){
 const dx=end.x-s.x,dz=end.z-s.z;
 return {yaw:Math.atan2(dx,dz),pitch:Math.atan2(end.y-s.y,Math.hypot(dx,dz))};
}
function alignBrassSight(s){
 const a=s.angles[0],b=s.angles.at(-1);
 const yaw=a.yaw+s.travel*s.position,pitch=THREE.MathUtils.lerp(a.pitch,b.pitch,s.position);
 s.swivel.rotation.set(-pitch,yaw,0,'YXZ');
 s.heel.x=s.x-1.35*Math.sin(yaw);s.heel.z=s.z-1.35*Math.cos(yaw);
 if(s.prompt){const active=evaluationLand.activeSight===s;s.prompt.x=active?s.entryX:s.heel.x;s.prompt.z=active?s.entryZ:s.heel.z}
}
function placeBrassSight(x,z,ends,manual){
 const base=group(x,sandHeight(x,z),z),eye=1.49;
 const s={x,z,y:base.position.y+eye,ends,manual,position:0,heel:{},base};
 s.angles=ends.map(end=>sightAim(s,end));s.travel=arcDelta(s.angles.at(-1).yaw,s.angles[0].yaw);
 taper(base,0,.10,0,.41,.56,.22,1,0x817761,8);
 taper(base,0,.71,0,.13,.21,1.22,1,0x70624d,8);
 taper(base,0,1.32,0,.27,.19,.18,1,0xa58a56,8);
 if(!manual){
  // The red enamel collar repeats the landing board above the boardwalk.
  taper(base,0,.96,0,.226,.23,.29,1,0x9c5041,8);
  taper(base,0,1.125,0,.228,.228,.048,1,0xd8c399,8);
  taper(base,0,.805,0,.228,.228,.048,1,0xd8c399,8);
 }
 const swivel=s.swivel=group(0,eye,0,base);
 box(0,-.32,0,.11,.06,1.36,0xb49a5d,swivel);
 for(const t of [-.29,.63]){
  const width=t<0?.12:.105;
  for(const side of [-1,1]){
   box(side*width,-.12,t,.040,.35,.056,0xcab578,swivel);
   taper(swivel,side*width,.061,t,.015,.028,.045,.8,0x646653,4);
  }
 }
 if(manual){
  const start=s.angles[0].yaw,steps=10;
  for(let n=0;n<=steps;n++){
   const a=start+s.travel*n/steps;
   const mark=box(.26*Math.sin(a),1.42,.26*Math.cos(a),n===0||n===steps?.040:.018,.018,.10,0xa79a70,base);mark.rotation.y=a;
  }
  box(.29,-.27,-.04,.49,.07,.08,0x9b8355,swivel);
  rock(.53,-.27,-.04,.074,.082,.085,0x554c40,swivel);
 }
 solid(x,z,.51,.51);
 for(const a of s.angles){
  const cs=Math.cos(a.yaw),sn=Math.sin(a.yaw);
  const hx=x-sn*1.35,hz=z-cs*1.35;
  const foot=group(hx,sandHeight(hx,hz)+.024,hz);foot.rotation.y=a.yaw;
  if(!manual)box(0,.008,.06,.76,.035,.86,0x90836a,foot);
  // A brass heel cup with the front rubbed away and two incised register lines.
  box(0,.033,-.13,.34,.055,.052,0xb5a47b,foot);
  for(const k of [-1,1])box(k*.145,.027,-.025,.052,.047,.22,0x9a8c6b,foot);
  for(const k of [-1,1])box(k*.05,.022,.24,.018,.035,.34,0x6f6451,foot);
  if(manual){
   const pin=group(sn*.245,1.28,cs*.245,base);
   box(0,.10,0,.08,.18,.08,0x8c7452,pin);
  }
 }
 alignBrassSight(s);
 target(s.heel.x,s.heel.z,()=>evaluationLand.activeSight===s?(s.manual?'Q / R · Pivot    E · Step back':'E · Step back'):(s.manual?'E · Look through sight':'E · Sight the tower'),()=>{
  if(evaluationLand.activeSight===s){leaveBrassSight();return}
  if(ferry.passenger||isPinned())return;
  evaluationLand.activeSight=s;s.viewer=hero;s.entryX=hero.position.x;s.entryZ=hero.position.z;resetOrbit();
 },manual?1.10:1.32);
 s.prompt=targets.at(-1);return s;
}
function leaveBrassSight(){
 const e=evaluationLand,s=e?.activeSight;if(!s)return;
 s.viewer.visible=true;e.activeSight=null;alignBrassSight(s);fieldCamera.actor=null;resetOrbit();
}
function sightCamera(dt){
 const e=evaluationLand,s=e?.activeSight;if(!s)return false;
 if(e.world!==world||overlay||ferry.passenger||s.viewer!==hero||Math.hypot(hero.position.x-s.entryX,hero.position.z-s.entryZ)>.17){
  leaveBrassSight();return false;
 }
 if(s.manual){
  const dir=Number(keys.has('q'))-Number(keys.has('r'));
  const next=THREE.MathUtils.clamp(s.position+Math.sign(s.travel)*dir*dt*.8/Math.max(.2,Math.abs(s.travel)),0,1);
  if(next!==s.position){
   s.position=next;alignBrassSight(s);
   if((next===0||next===1)&&soundOn){tone(315,.06,'triangle');noise(.035,.014)}
  }
 }
 const yaw=s.swivel.rotation.y,pitch=-s.swivel.rotation.x,cs=Math.cos(pitch);
 const dx=Math.sin(yaw)*cs,dy=Math.sin(pitch),dz=Math.cos(yaw)*cs;
 s.viewer.visible=false;viewAngle=Math.atan2(-dx,-dz);
 camera.position.set(s.x-.91*dx,s.y-.91*dy,s.z-.91*dz);
 camera.lookAt(s.x+dx,s.y+dy,s.z+dz);camera.updateMatrixWorld();
 return true;
}
function placeWestTowerSight(e){
 const target=towerBody.position.clone();target.y+=35*towerBody.scale.y;
 const ray=new THREE.Raycaster(),from=new THREE.Vector3(),path=new THREE.Vector3();
 lakeside.house.updateWorldMatrix(true,true);
 let best=null,score=-Infinity;
 // Keep the standing plate outside the boarding radius and off the main walkway.
 for(const side of [1,-1])for(const across of [3.8,4.45,5.15])for(const along of [1.8,2.6,3.35]){
  const x=e.west.x+along*e.westUx+side*across*e.westUz;
  const z=e.west.z+along*e.westUz-side*across*e.westUx;
  if(!canWalk(x,z))continue;
  from.set(x,sandHeight(x,z)+1.49,z);
  path.subVectors(target,from).normalize();
  const plane=Math.hypot(path.x,path.z)||1;
  const hx=x-path.x/plane*1.35,hz=z-path.z/plane*1.35;
  if(Math.hypot(hx-e.west.x,hz-e.west.z)<3.55||!canWalk(hx,hz))continue;
  // Check from the actual eyepiece position used by sightCamera.
  from.addScaledVector(path,-.91);
  const length=from.distanceTo(target);
  ray.set(from,path);ray.far=length;
  let clearance=3;
  for(let t=1;t<length-2;t+=2){
   const px=from.x+t*path.x,pz=from.z+t*path.z;
   clearance=Math.min(clearance,from.y+t*path.y-sandHeight(px,pz));
  }
  if(ray.intersectObject(lakeside.house,true).length)clearance=-12;
  const value=clearance-.13*along-.22*Math.abs(across-3.8)+(side>0?.18:0);
  if(value>score){score=value;best={x,z}}
 }
 const x=best?.x??e.west.x+1.2*e.westUx+2.8*e.westUz;
 const z=best?.z??e.west.z+1.2*e.westUz-2.8*e.westUx;
 const sight=placeBrassSight(x,z,[target],false);
 e.westSight=sight;
 return sight;
}
function makeLandingSights(e){
 // The same broken plank carries the check tallies on land and the stripe on the water.
 const bx=e.west.x+3.25*e.westUx-2.75*e.westUz,bz=e.west.z+3.25*e.westUz+2.75*e.westUx;
 const board=group(bx,sandHeight(bx,bz),bz),az=Math.atan2(bx-e.far.x,bz-e.far.z);board.rotation.y=az;
 for(const side of [-1,1])addFieldRimePost(box(side*.72,1.1,0,.105,2.24,.135,0x665747,board));
 markWestBoard(board);
 const plank=geo('split west tally board',()=>{
  const edge=new THREE.Shape();
  edge.moveTo(-1.34,-.65);edge.lineTo(1.34,-.65);edge.lineTo(1.34,.17);
  edge.lineTo(.98,.22);edge.lineTo(1.04,.34);edge.lineTo(.65,.65);edge.lineTo(-1.34,.65);edge.closePath();
  return new THREE.ExtrudeGeometry(edge,{depth:.15,bevelEnabled:false});
 });
 mesh(plank,0xc4b28b,0,1.86,-.075,board);
 box(0,1.86,-.089,2.68,.25,.030,0x924d3d,board);
 box(-1.345,1.86,0,.023,.25,.18,0x924d3d,board);
 box(-1.16,1.86,.084,.36,.25,.020,0x924d3d,board);
 box(0,1.86,-.112,.23,.56,.015,0x5f5549,board);
 e.tallies=[];
 for(let i=0;i<3;i++){
  const x=-.63+i*.55;box(x,1.87,.085,.43,.48,.032,0x554d3a,board);
  box(x,1.87,.11,.36,.41,.026,0xd4c6a3,board);
  const mark=group(x,1.88,.138,board);
  box(-.075,-.043,0,.044,.16,.012,0x365346,mark).rotation.z=.68;
  box(.035,.012,0,.044,.27,.012,0x365346,mark).rotation.z=-.56;
  mark.visible=!!((record.lakeTest?.marks||0)&(1<<i));e.tallies.push(mark);
 }
 solid(bx,bz,2.68,.18,az);
 const boardSide={x:bx+.72*Math.sin(az),z:bz+.72*Math.cos(az)};
 target(boardSide.x,boardSide.z,'E · Read the landing board',()=>talkAt('Landing board',boardSide,
  record.lakeTest?.closed?'Ferry and sight checked. Board signed off.':'Set the brass sight on the tower before the boat comes in.',
  'The reflection washed out at the steps. Try it from down in the water.',
  'If you hear the call through the fog, stay put. He knows where the landing is.'),1.9);

 const back=e.boardBack=new THREE.Vector3(bx-.13*Math.sin(az),board.position.y+1.86,bz-.13*Math.cos(az));
 const roof=e.roofTarget=lakeside.house.localToWorld(new THREE.Vector3(1.65,4.22,.04));
 const west=placeWestTowerSight(e);
 // Test the bore against the lake building and relief. Favor some separation
 // between the bearings and a clear heel position on either end of the groove.
 lakeside.frame.updateWorldMatrix(true,true);const ray=new THREE.Raycaster();
 let chosen=null,best=-Infinity;
 for(const t of [32,26,38,21,42,17,12])for(const offset of [-3.0,3.0,-5.5,5.5,-8,8]){
  const p=e.pathAt(t,offset),y=sandHeight(p.x,p.z)+1.49,s={...p,y};
  let clearance=10;
  for(const end of [back,roof]){
   const line=new THREE.Vector3(end.x-p.x,end.y-y,end.z-p.z),length=line.length(),angle=Math.atan2(line.x,line.z);
   for(const r of [.65,1.35,1.65])if(!canWalk(p.x-r*Math.sin(angle),p.z-r*Math.cos(angle)))clearance=-25;
   for(let n=1.5;n<length-1;n+=1.5){
    const k=n/length,x=p.x+line.x*k,z=p.z+line.z*k;
    clearance=Math.min(clearance,y+line.y*k-sandHeight(x,z));
    const site=remoteSite(Math.floor(x/tileSize+.5),Math.floor(z/tileSize+.5));
    if(site&&Math.hypot(x-site.x,z-site.z)<13)clearance-=.4;
   }
   ray.set(new THREE.Vector3(p.x,y,p.z),line.normalize());ray.far=length-(end===roof?1.2:.1);
   if(ray.intersectObject(lakeside.house,true).length)clearance=-15;
  }
  const gap=Math.abs(arcDelta(sightAim(s,back).yaw,sightAim(s,roof).yaw));
  const score=Math.min(1.2,clearance)*3+Math.min(.88,gap)*4-Math.abs(offset)*.035;
  if(score>best){best=score;chosen=p}
 }
 const far=placeBrassSight(chosen.x,chosen.z,[back,roof],true);
 e.sights=[west,far];
}
