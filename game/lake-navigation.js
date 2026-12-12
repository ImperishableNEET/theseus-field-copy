'use strict';

// The roof, both landings and the maintenance shaft have permanent survey positions.
function buildLakeNavigation(){
 const frame=lakeside.frame,at=(x,z)=>passagePoint(frame,x,z);
 const shaft=at(27,-30),shelf=at(23,-30);
 const nodes={house:lakeside.position,landing:ferry.docks[0].stop,jetty:ferry.docks[1].stop,
  shaft,quay:evaluationLand.pathAt(6.2),shelf};
 const memory=record.lakeNavigation??={log:[],tries:0};
 /** @type {{nodes: typeof nodes, memory: typeof memory, origin: string, fork: unknown, sample: number, heardUntil: number, entered: unknown, chimney: THREE.Vector3, projection: THREE.Vector3, cover?: ReturnType<typeof box>}} */
 const nav=lakeside.navigation={nodes,memory,origin:'country',fork:null,sample:0,heardUntil:-1,entered:null,
  chimney:lakeside.house.localToWorld(new THREE.Vector3(-2.8,5.33,.85)),projection:new THREE.Vector3()};
 // A dogleg of old sleeper ends follows the high lip round the north end of the inlet.
 for(const [x,z,angle] of [[23,-35,.2],[21,-42,.62],[15,-48,.94],[7,-51,1.28],[0,-52,1.45]]){
  const p=at(x,z);
  box(p.x,sandHeight(p.x,p.z)+.015,p.z,1.1,.12,.27,0x796d55).rotation.y=angle+frame.rotation.y;
 }
 const casing=group(shaft.x,sandHeight(shaft.x,shaft.z),shaft.z);
 casing.rotation.y=frame.rotation.y;
 for(const dx of [-.75,.75])box(dx,.10,0,.21,.32,1.63,0x928a73,casing);
 for(const dz of [-.72,.72])box(0,.10,dz,1.46,.32,.20,0x867f68,casing);
 box(0,.03,0,1.29,.08,1.25,0x312f29,casing);
 nav.cover=box(.57,.23,0,1.28,.12,1.32,0x645b49,casing);
 setLakeShaftCover();
 target(shaft.x,shaft.z,()=>memory.open?'E · Descend the rungs':'',()=>{if(memory.open)enterIntake('shaft')},1.45);
}
function setLakeShaftCover(){
 const n=lakeside.navigation;
 n.cover.rotation.z=n.memory.open?1.21:0;
 n.cover.position.x=n.memory.open?.59:0;
 n.cover.position.y=n.memory.open?.84:.23;
}
function prepareLakeShaft(){
 const n=lakeside.navigation,m=n.memory;
 if(!m.open&&record.intakeDrained&&record.survey.boathouse&&m.excursion&&
    m.log.some(o=>o.arrival==='landing'||o.arrival==='jetty'||o.arrival==='house')){
  // One draw per inland excursion, saved before opening the gallery.
  m.excursion=false;m.tries++;
  if(tileNoise(m.tries,record.seed%997,1291)<.46)m.open=true;
  if(m.open)fieldTales.observe('shaft','shaft');
  setLakeShaftCover();saveBasin();
 }
}
function intakeShaftRungs(){
 if(!lakeside.navigation.memory.open)return;
 const g=group(3.22,2.12,4.86);
 for(const x of [-.37,.37])box(x,1.20,0,.07,2.53,.09,0x595947,g);
 for(let i=0;i<7;i++)box(0,.23+i*.33,0,.78,.08,.12,0x998b6f,g);
 box(0,2.7,0,1.12,.12,1.00,0xa6a086,g);
 target(3.22,4.5,'E · Climb the rungs',()=>leaveIntake('shaft'),1.34);
}
function lakeShaftExit(){
 const n=lakeside.navigation,from=n.nodes.shaft,to=n.nodes.shelf;
 n.origin='shaft';n.entered='shaft';n.fork=null;
 return {x:from.x,z:from.z,yaw:Math.atan2(from.x-to.x,from.z-to.z)};
}
function lakeRoofVisible(n){
 const tip=n.chimney,ndc=n.projection.copy(tip).project(camera);
 if(Math.abs(ndc.x)>.91||Math.abs(ndc.y)>.82||Math.abs(ndc.z)>1)return false;
 const eye=camera.position;
 // Bank and rock relief can hide the roof even inside the camera frustum.
 for(let i=1;i<12;i++){
  const t=i/12,x=eye.x+(tip.x-eye.x)*t,z=eye.z+(tip.z-eye.z)*t;
  if(sandHeight(x,z)+.15>eye.y+(tip.y-eye.y)*t)return false;
 }
 return true;
}
function sampleLakeNavigation(dt){
 const n=lakeside?.navigation;
 if(!n||overlay||phase!=='desert')return;
 if(ferry.passenger){n.origin='ferry';n.fork=null;n.entered=null;return}
 n.sample-=dt;if(n.sample>0)return;n.sample=.13;
 const p=hero.position,dist=q=>Math.hypot(p.x-q.x,p.z-q.z);
 if(dist(lakeside.center)>78){
  n.memory.excursion=true;n.origin='country';n.entered=null;n.fork=null;return;
 }
 let near=null;
 for(const [id,q] of Object.entries(n.nodes))if(dist(q)<(id==='house'?5:2.5)){near=id;break}
 const fork=n.fork;
 if(fork){
  if(!fork.exit){
   const q=n.nodes[fork.fork],dx=p.x-q.x,dz=p.z-q.z;
   if(Math.hypot(dx,dz)<4.2){
    const visible=lakeRoofVisible(n);
    fork.roofVisible ||=visible;
    fork.looked ||=visible&&Boolean(surveyLook||keys.has('q')||keys.has('r'));
    fork.ferryAudible ||=elapsed<n.heardUntil;
   }else{
    const l=localPoint(lakeside.frame,p.x,p.z),base=localPoint(lakeside.frame,q.x,q.z);
    fork.exit=Math.abs(l.x-base.x)>Math.abs(l.z-base.z)?(l.x>base.x?'east':'west'):(l.z>base.z?'south':'north');
   }
  }
  if(fork.exit&&near&&near!==fork.fork){
   fork.arrival=near;
   const log=n.memory.log;
   fork.familiar=log.some(o=>o.fork===fork.fork&&o.origin===fork.origin&&o.exit===fork.exit&&o.arrival===near);
   fieldTales.observe('fork',fork.fork,fork);
   log.push(fork);if(log.length>16)log.shift();n.fork=null;saveBasin();
  }
 }
 if(!near){n.entered=null;return}
 if(near===n.entered)return;
 if(!n.fork&&(near==='shelf'||near==='quay')){
  n.fork={fork:near,origin:n.origin,roofVisible:false,looked:false,ferryAudible:false,exit:null,arrival:null};
 }
 n.origin=near;n.entered=near;
}
function shorePoleSound(source){
 const n=lakeside.navigation;if(!n||!audio||!soundOn||overlay||audio.state!=='running')return;
 const dx=source.x-hero.position.x,dz=source.z-hero.position.z,r=Math.hypot(dx,dz);
 if(r>41)return;
 const gain=.31*(1-blendAt(r,5,42));if(gain<.018)return;
 const pan=THREE.MathUtils.clamp((dx*camera.matrixWorld.elements[0]+dz*camera.matrixWorld.elements[2])/(r||1),-.92,.92);
 playFoley('ferryPole',audio.currentTime,193,gain,pan);n.heardUntil=elapsed+1.55;
}
