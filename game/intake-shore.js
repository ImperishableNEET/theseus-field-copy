'use strict';

function buildIntakeShore(enter) {
 const frame=lakeside.frame;
 const sand=(x,z)=>{
  const p=passagePoint(frame,x,z);
  return sandHeight(p.x,p.z);
 };
 const stone=0xafa38b, wetStone=0x817f6d, iron=0x353e39, rust=0x794a37;
 // Stones are bedded individually against the rendered bank, including at the lower turn.
 const path=[[-11.8,-44.3],[-12.8,-44.0],[-13.8,-43.95],[-14.8,-44.2],[-15.4,-44.7]];
 path.forEach(([x,z],i)=>{
  const y=sand(x,z);
  const tread=cutStone(x,y-.07,z,i===4?1.79:1.08,.23,i===4?.96:.69,
   i%2?0xbaab8f:0xa79d85,frame,'monolith');
  tread.rotation.y=.11*Math.sin(i*2);
  for(const side of [-1,1]){
   const edge=z+side*.49;
   rock(x+.24*side,sand(x+.24*side,edge)-.025,edge,.25,.13,.21,i%2?0x8c8a73:0xa09379,frame);
  }
 });
 const staffX=-12.62,staffZ=-43.20;
 const staff=group(staffX,sand(staffX,staffZ),staffZ,frame);
 cutStone(0,.04,0,.42,.28,.40,wetStone,staff,'monolith');
 box(0,.76,0,.19,1.48,.13,0xd5c8a2,staff);
 for(let i=0;i<8;i++){
  const width=i%2?.095:.16;
  box(-(.17-width)*.5,.27+i*.145,.071,width,.035,.012,0x434c45,staff);
  box(-(.17-width)*.5,.27+i*.145,-.071,width,.035,.012,0x434c45,staff);
 }
 box(0,1.51,0,.23,.075,.16,rust,staff);
 const staffFoot=passagePoint(frame,staffX,staffZ);
 solid(staffFoot.x,staffFoot.z,.17,.14,frame.rotation.y);

 function plate(parent,words,x,y,z,width,height) {
  const key='shore plate '+words;
  if(!materials.has(key)){
   const canvas=document.createElement('canvas');canvas.width=192;canvas.height=48;
   const ink=canvas.getContext('2d');
   ink.fillStyle='#443e34';ink.fillRect(0,0,192,48);
   ink.fillStyle='#b4b19a';ink.fillRect(3,3,186,42);
   ink.fillStyle='#42473d';ink.font='bold 22px monospace';ink.textAlign='center';
   ink.fillText(words,96,31);
   for(const rivet of [8,182])ink.fillRect(rivet,22,3,4);
   const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;
   map.magFilter=THREE.NearestFilter;
   materials.set(key,new THREE.MeshLambertMaterial({map}));
  }
  const sign=new THREE.Mesh(geo('shore plate plane',()=>new THREE.PlaneGeometry()),materials.get(key));
  sign.position.set(x,y,z);sign.scale.set(width,height,1);parent.add(sign);
 }

 function doorway(id,x,z,yaw) {
  const inlet=id==='intake';
  const center=passagePoint(frame,x,z),bearing=frame.rotation.y+yaw;
  const door=group(x,0,z,frame);door.rotation.y=yaw;
  const threshold=passagePoint(door,0,.65);
  door.position.y=sand(threshold.x,threshold.z)+.05;
  const body=(x,y,z,w,h,d,color,style='ashlar')=>cutStone(x,y,z,w,h,d,color,door,style);
  const width=inlet?4.65:3.28,wing=(width-1.37)*.5;
  // A recessed door and deep returns give the opening a readable silhouette in daylight.
  for(const side of [-1,1]){
   const offset=side*(.685+wing*.5);
   body(offset,.40,0,wing,1.19,1.04,wetStone);
   body(offset,1.41,-.01,wing,.84,1.03,stone);
   body(side*.76,.95,.52,.25,2.27,.29,stone,'monolith');
  }
  body(0,2.04,-.01,width,.49,1.09,stone);
  body(0,2.34,-.055,width+.28,.19,1.38,0xc6bba2,'monolith');
  body(0,-.13,.45,1.61,.33,.79,wetStone,'monolith');
  box(0,1.00,.21,1.38,2.02,.14,0x232c2a,door);
  box(0,1.00,.303,1.14,1.88,.10,iron,door);
  for(const y of [.34,1.57])box(0,y,.372,1.11,.098,.065,rust,door);
  for(const side of [-1,1]){
   for(const y of [.34,1.57])box(side*.46,y,.416,.073,.075,.058,0x9d7f5a,door);
  }
  mesh(geo('intake valve ring',()=>new THREE.TorusGeometry(.147,.029,6,12)),0x9f855a,.17,1.03,.465,door);
  box(.17,1.03,.452,.28,.035,.048,0x94784e,door);
  box(.17,1.03,.452,.035,.28,.048,0x94784e,door);
  plate(door,inlet?'INTAKE 02':'RELIEF OUTLET',0,2.035,.55,1.28,.32);
  solid(center.x,center.z,width,1.07,bearing);

  if(!inlet){
   // A short apron and capped vent distinguish this opening from the intake headwall.
   body(0,-.105,1.26,1.56,.31,.60,0xa69b81,'monolith');
   const vent=mesh(geo('relief vent',()=>new THREE.CylinderGeometry(.16,.17,1.03,8)),0x65736a,1.09,2.87,-.18,door);
   mesh(geo('relief vent cap',()=>new THREE.ConeGeometry(.27,.24,8)),0x52493e,vent.position.x,3.43,vent.position.z,door);
  }

  const localToWorld=(u,v)=>{
   const point=passagePoint(door,u,v);
   return passagePoint(frame,point.x,point.z);
  };
  const handle=localToWorld(0,.66);
  const spawn=localToWorld(0,1.83);
  function accessible(){
   if(ferry?.passenger)return false;
   const dx=hero.position.x-center.x,dz=hero.position.z-center.z;
   const across=dx*Math.cos(bearing)-dz*Math.sin(bearing);
   const depth=dx*Math.sin(bearing)+dz*Math.cos(bearing);
   return Math.abs(across)<1.24&&depth>.73&&Math.hypot(across,depth-.66)<1.56;
  }
  target(handle.x,handle.z,()=>{
   if(!accessible())return '';
   if(inlet)return 'E · Open intake door';
   return record.intakeDrained?'E · Open outlet door':'E · Try iron shutter';
  },()=>{
   if(!accessible())return;
   if(!inlet&&!record.intakeDrained){
    tone(98,.14,'triangle');
    tell('The shutter holds against the weight of water.',3);
    return;
   }
   enter(id);
  },1.56);
  return {...spawn,yaw:bearing+Math.PI};
 }

 buildIntakePhotoShelter();
 return {
  intake:doorway('intake',-15.4,-45.9,0),
  outlet:doorway('outlet',2,-51.55,.17)
 };
}

function buildIntakePhotoShelter(){
 if(typeof makeIntakePhotoProp!=='function'||typeof openIntakePhoto!=='function')return;
 const {west,westUx:ux,westUz:uz}=evaluationLand;
 const x=west.x+3.5*ux+5.65*uz,z=west.z+3.5*uz-5.65*ux;
 const shelter=group(x,sandHeight(x,z),z);
 // Face the corner where the land path meets the pier. Someone arriving
 // from inland and someone getting off the ferry both see into the open bay.
 const pierX=west.x-x,pierZ=west.z-z,pierLen=Math.hypot(pierX,pierZ);
 const pathX=west.x+15*ux-x,pathZ=west.z+15*uz-z,pathLen=Math.hypot(pathX,pathZ);
 shelter.rotation.y=Math.atan2(pierX/pierLen+pathX/pathLen,pierZ/pierLen+pathZ/pathLen);
 const timber=0x635548;
 function post(x,z,height){
  const p=passagePoint(shelter,x,z),bottom=sandHeight(p.x,p.z)-shelter.position.y-.08;
  box(x,(height+bottom)/2,z,.12,height-bottom,.14,timber,shelter);
  solid(p.x,p.z,.12,.14,shelter.rotation.y);
 }
 for(const side of [-1,1]){
  post(1.20*side,-.80,2.31);
  post(1.20*side,.71,2.58);
  box(1.20*side,1.74,-.64,.13,.10,.76,timber,shelter).rotation.x=side*.55;
 }
 const rear=passagePoint(shelter,0,-.83);
 solid(rear.x,rear.z,2.42,.13,shelter.rotation.y);
 for(let i=0;i<10;i++){
  const x=(i-4.5)*.24;
  const height=i<2||i>7?2.35:.80;
  box(x,height*.5,-.83,.233,height,.115,i%3?0x7a6d55:0x6a604d,shelter);
  box((i-4.5)*.283,2.49,-.045,.279,.125,2.18,i%3?0x695f54:0x5e554b,shelter).rotation.x=-.17;
 }
 box(0,2.56,.71,2.62,.14,.15,timber,shelter);
 box(0,2.28,-.81,2.43,.14,.17,timber,shelter);
 box(0,1.50,-.77,2.15,.14,.15,0x594d3d,shelter);
 box(0,1.42,-.69,1.15,.74,.10,0x514536,shelter);
 // A loose corner stands off the dark backing. The print can be seen at
 // the game's ordinary camera distance without a floating pickup marker.
 const photo=makeIntakePhotoProp();
 photo.position.set(0,1.44,-.627);photo.scale.setScalar(3.30);photo.rotation.z=-.055;
 shelter.add(photo);
 for(const x of [-.25,.26])box(x,1.73-x*.055,-.60,.060,.093,.035,0xb49b67,shelter);
 const spot=passagePoint(shelter,0,.03);
 function reachable(){
  const p=localPoint(shelter,hero.position.x,hero.position.z);
  return !ferry?.passenger&&p.z>-.48&&Math.abs(p.x)<1.18;
 }
 target(spot.x,spot.z,()=>reachable()?'E · Look at the photograph':'',()=>{
  if(reachable())openIntakePhoto();
 },1.45);
}
