'use strict';

function registerFieldAnnex(tile,frame,checkpoint){
 if(tileNoise(tile.i,tile.j,7354)>.38)return;
 const door=passagePoint(frame,1.29,1.04);
 const approach=passagePoint(frame,1.32,-.32);
 const leaf=group(door.x,frame.position.y,door.z,tile.root);
 leaf.rotation.y=frame.rotation.y;
 box(0,1.12,0,.79,2.17,.09,0x544938,leaf);
 box(0,2.23,-.09,.93,.09,.16,0x9e8465,leaf);
 box(-.26,1.03,-.075,.085,.08,.072,0xb49a64,leaf);
 target(approach.x,approach.z,()=>record.fieldRest?.id===checkpoint.id?'E · Open the side door':'',
  ()=>enterFieldAnnex(checkpoint),1.12);
 tile.controls.push(targets.at(-1));
}

function enterFieldAnnex(checkpoint){
 if(phase!=='desert'||benchRest||isPinned()||ferry?.passenger||record.fieldRest?.id!==checkpoint.id)return;
 const occupied=fieldReturnBank().entries[checkpoint.id]?.state==='set';
 noteFieldReturn(checkpoint.id,'shelter',checkpoint);
 const outside=parkOutdoorWorld('regionalInterior','The waiting room',0x262826);
 const cells=[
  {gx:0,gz:1,x:0,z:5},{gx:0,gz:0,x:0,z:0},
  {gx:1,gz:0,x:5,z:0},{gx:1,gz:-1,x:5,z:-5}
 ];
 const links=[[0,1],[1,2],[2,3]];
 const grid=new Map(cells.map(cell=>[cell.gx+','+cell.gz,cell]));
 /** @type {{annex: boolean, style: string, outside: typeof outside, plan: {grid: typeof grid}, level: number, runoff: number, moving: boolean, focus: THREE.Vector3, changed: boolean, spec: {entry: FieldMotion & {yaw: number}}, arrived?: THREE.Group, warm?: THREE.PointLight}} */
 const room=regionalRoom={annex:true,style:'annex',outside,plan:{grid},level:0,runoff:0,moving:false,
  focus:new THREE.Vector3(),changed:false,spec:{entry:{x:checkpoint.x,z:checkpoint.z,yaw:checkpoint.yaw}}};
 viewAngle=0;
 lights(0xc0c6b6,1.35);
 for(const [i,cell] of cells.entries()){
  const floor=group(cell.x,0,cell.z);
  for(let n=-2;n<=2;n++){
   const shade=[0x7b7567,0x81796a,0x857e70][(n+2+i)%3];
   box(n, -.094,0,.98,.18,5,shade,floor);
  }
  for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
   const next=grid.get((cell.gx+dx)+','+(cell.gz+dz));
   if(next&&(dx<0||dz<0))continue;
   const k=cells.indexOf(next);
   const door=links.some(([a,b])=>a===i&&b===k||b===i&&a===k);
   const x=cell.x+dx*2.5,z=cell.z+dz*2.5;
   const wall=group(x,0,z);
   wall.rotation.y=dx?Math.PI/2:0;
   const front=dz>0;
   if(door){
    for(const side of [-1,1]){
     box(side*1.88,front?.30:1.13,0,1.22,front?.6:2.26,.28,0x625e52,wall);
     solid(x+dz*side*1.88,z+dx*side*1.88,1.22,.28,wall.rotation.y);
    }
    if(!front)box(0,2.38,0,2.54,.28,.34,0x8d826f,wall);
   }else{
    box(0,front?.21:1.18,0,5,front?.42:2.36,.31,0x716e61,wall);
    if(!front)box(0,.82,.16,5,.12,.08,0x99917b,wall);
    solid(x,z,5,.31,wall.rotation.y);
   }
  }
 }
 // The nick in the floor and the unpaired cup stay where they are.
 box(-.76,.011,4.56,.24,.019,.045,0x423e36).rotation.y=.37;
 box(-1.57,.61,5.13,.70,.12,1.20,0x695443);
 for(const z of [4.67,5.57]){
  box(-1.57,.29,z,.59,.58,.13,0x524437);
 }
 box(-1.51,.75,4.89,.16,.17,.16,0x9d8d71);
 solid(-1.57,5.13,.70,1.20);
 const arrived=room.arrived=group();
 arrived.visible=false;
 for(const [x,z,rot,color] of [[-1.63,5.31,.2,0x8e6c52],[.63,5.63,-.3,0x6c7964],[1.36,4.71,-.55,0x8a725a]]){
  const chair=group(x,0,z,arrived);chair.rotation.y=rot;
  box(0,.29,0,.37,.13,.37,color,chair);
  box(0,.50,.15,.35,.35,.09,color,chair);
  for(const dx of [-.13,.13])box(dx,.13,0,.059,.26,.37,0x534338,chair);
 }
 box(-1.64,.75,5.37,.14,.16,.15,0x848879,arrived);
 box(-1.48,.73,5.54,.34,.12,.24,0xa28a67,arrived);
 const warm=new THREE.PointLight(0xffb776,.0,8,2);
 warm.position.set(-1,1.6,5.5);world.add(warm);room.warm=warm;
 if(occupied){
  const guest=group(-1.20,0,6.20);
  guest.rotation.y=2.3;
  const resident=watershedResidentRig(guest,2);
  resident.bucket.visible=false;resident.head.rotation.y=-.3;
  resident.arms[0].rotation.x=-.36;
  const bench=group(1.53,0,5.68);
  bench.rotation.y=Math.PI/2;
  box(0,.46,0,.89,.13,.50,0x696048,bench);
  for(const dx of [-.31,.31])box(dx,.20,0,.11,.42,.32,0x554937,bench);
  solid(1.53,5.68,.89,.50,bench.rotation.y);
  registerFieldBench(bench,'E · Sit by the light');
  room.changed=true;arrived.visible=true;warm.intensity=16;
 }

 // The far room has two parallel members where the sill should be.
 for(const x of [4.37,5.61])box(x,.036,-5.87,.13,.072,2.36,0x5f5145);
 for(let n=0;n<5;n++)box(5,.020,-6.75+n*.44,1.43,.04,.20,0x8d7b63);
 box(5,1.40,-7.31,2.9,.87,.22,0x34372f);
 target(0,6.45,'E · Back to the shelter',()=>leaveRegionalInterior('entry'),1.3);
 hero.position.set(0,0,5.88);hero.rotation.y=0;
 room.focus.copy(hero.position);
 regionalInteriorCamera(0);
}

function tickFieldAnnex(room,dt){
 advanceAwayFerry(dt);
 const p=hero.position;
 if(room.changed||p.x<3.4||p.z> -3.1)return;
 room.changed=true;
 room.arrived.visible=true;
 room.warm.intensity=16;
 if(audio){
  const now=audio.currentTime;
  playFoley('ferryTimber',now,158,.14,-.30);
  playFoley('cartCargo',now+.40,124,.09,-.20);
 }
}
