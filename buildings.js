'use strict';

const fieldBuildingRoles={
 laundry:{name:'Wash room',layout:'side',wall:0xbeb299,floor:0x9a8970,wood:0x75634c},
 bunk:{name:'Quarriers’ room',layout:'straight',wall:0xbeb299,floor:0x8a7a66,wood:0x675644},
 loom:{name:'Cloth room',layout:'corner',wall:0xb2a48e,floor:0x8d806a,wood:0x746050},
 kitchen:{name:'Bank kitchen',layout:'side',wall:0xa49072,floor:0x746655,wood:0x654837},
 joinery:{name:'Joinery',layout:'straight',wall:0xa49072,floor:0x827159,wood:0x5f493a},
 pantry:{name:'Meal store',layout:'corner',wall:0xa49072,floor:0x7a6750,wood:0x67503a},
 weigh:{name:'Ford weigh house',layout:'side',wall:0x9a907b,floor:0x7b7161,wood:0x5d5446},
 keeper:{name:'Ford keeper’s room',layout:'straight',wall:0xa49a7d,floor:0x85765d,wood:0x685741},
 firewatch:{name:'Kiln stoke room',layout:'corner',wall:0x86756e,floor:0x685b55,wood:0x594437},
 loft:{name:'Seed loft',layout:'straight',wall:0x9d855f,floor:0x8d7656,wood:0x716653}
};

function registerFieldBuilding(frame,spec,tile){
 frame.updateWorldMatrix(true,false);
 const face=frame.localToWorld(new THREE.Vector3(spec.doorX??0,0,spec.front));
 const approach=frame.localToWorld(new THREE.Vector3(spec.doorX??0,0,spec.front+1.0));
 const yaw=Math.atan2(approach.x-face.x,approach.z-face.z);
 const front={x:face.x,z:face.z,yaw},at={x:approach.x,z:approach.z,yaw};
 const door={...spec,front,at};
 target(at.x,at.z,'E · '+(spec.verb??'Enter')+' '+fieldBuildingRoles[spec.role].name.toLowerCase(),()=>enterFieldBuilding(door),1.55);
 if(tile)(tile.controls??=[]).push(targets.at(-1));
}

function buildingFloorLayout(door){
 const h=tileNoise(Math.round(door.at.x*13),Math.round(door.at.z*13),2591);
 const hand=h<.5?-1:1,role=fieldBuildingRoles[door.role];
 const cells=[{i:0,j:0}];
 if(role.layout==='straight')cells.push({i:0,j:-1});
 else if(role.layout==='side')cells.push({i:hand,j:0});
 else cells.push({i:0,j:-1},{i:hand,j:-1});
 return cells;
}

function fieldBuildingFloor(x,z,room){
 const {size,grid}=room.building;
 return grid.has(Math.floor(x/size+.5)+','+Math.floor(z/size+.5));
}

function enterFieldBuilding(door){
 if(phase!=='desert'||benchRest||isPinned()||ferry?.passenger)return;
 const base=door.at;
 const around=[[0,0],[-.7,.25],[.7,.25],[0,.9],[-1.3,1.05],[1.3,1.05]];
 const exit=around.map(([x,z])=>passagePoint({position:base,rotation:{y:base.yaw}},x,z))
  .find(p=>canWalk(p.x,p.z));
 if(!exit)return;
 const role=fieldBuildingRoles[door.role],cells=buildingFloorLayout(door),size=3.25;
 const grid=new Map(cells.map(cell=>[cell.i+','+cell.j,cell]));
 const outside=parkOutdoorWorld('regionalInterior',role.name,0x39372f);
 const room=regionalRoom={outside,building:{door,role,cells,grid,size},focus:new THREE.Vector3(),
  spec:{entry:{...exit,yaw:base.yaw+Math.PI}}};
 lights(0xbebba6,1.27);
 const state=record.fieldBuildings?.[door.id];
 const wood=role.wood,half=size*.5;
 for(const [index,cell] of cells.entries()){
  const x=cell.i*size,z=cell.j*size;
  const frame=group(x,0,z);
  for(let i=0;i<5;i++)box((i-2)*size/5,-.105,0,size/5-.007,.2,size,
   i%3===1?role.floor-0x060505:role.floor,frame);
  for(const [di,dj] of [[1,0],[-1,0],[0,1],[0,-1]]){
   const mate=grid.get((cell.i+di)+','+(cell.j+dj));
   if(mate&&(di<0||dj<0))continue;
   const fromOutside=index===0&&dj===1,wall=group(x+di*half,0,z+dj*half);
   wall.rotation.y=di?Math.PI*.5:0;
   const wallHeight=dj>0||door.role==='loft'?.88:2.5;
   const wallBit=(u,w)=>{
    box(u,wallHeight*.5,0,w,wallHeight,.16,role.wall,wall);
    box(u,.23,.084,w,.11,.065,wood,wall);
    const p=passagePoint(wall,u,0);solid(p.x,p.z,w,.16,wall.rotation.y);
   };
   if(mate||fromOutside){
    wallBit(-1.1875,.875);wallBit(1.1875,.875);
    if(wallHeight>1)box(0,2.31,0,1.57,.25,.20,wood,wall);
   }else wallBit(0,size);
  }
 }
 if(!['pantry','firewatch','loft'].includes(door.role)){
  const window=group(.73,1.48,-half+.08);
  const shutter=box(0,0,0,.73,.72,.095,wood,window);
  box(0,-.35,.08,.84,.10,.22,0x675e48,window);
  const light=new THREE.PointLight(0xffc58a,state?.shutter?6:1.4,8,2);
  light.position.set(.55,1.58,-1.19);world.add(light);
  shutter.visible=!state?.shutter;
  target(.72,-.97,()=>shutter.visible?'E · Open the shutter':'E · Close the shutter',()=>{
   shutter.visible=!shutter.visible;light.intensity=shutter.visible?1.4:6;
   const saved=(record.fieldBuildings??={})[door.id]??={};saved.shutter=!shutter.visible;
   saveBasin();
  },.82);
 }
 const last=cells.at(-1);
 dressFieldBuilding(door,group(last.i*size,0,last.j*size));
 target(0,1.30,door.role==='loft'?'E · Climb down':'E · Step outside',()=>leaveRegionalInterior('entry'),.85);
 hero.position.set(0,0,.86);viewAngle=hero.rotation.y=0;
 room.focus.copy(hero.position);
 regionalInteriorCamera(0);
}

function dressFieldBuilding(door,frame){
 const role=door.role;
 const at=(x,z)=>passagePoint(frame,x,z);
 const block=(x,y,z,w,h,d,color)=>box(x,y,z,w,h,d,color,frame);
 const furniture=(x,z,w,d,h,color)=>{
  block(x,h/2,z,w,h,d,color);
  const p=at(x,z);solid(p.x,p.z,w,d);
 };
 const use=(x,z,label,text)=>{
  const p=at(x,z);target(p.x,p.z,'E · '+label,()=>tell(typeof text==='function'?text():text,4),.80);
 };
 if(role==='joinery'){
  furniture(-.86,-.83,1.30,.52,.78,0x805b42);
  block(-.97,.85,-.83,.81,.11,.32,0x9e825f);
  block(-.77,.95,-.78,.30,.13,.12,0x625146);
  for(let n=0;n<6;n++)block(-.73+n*.16,.025,-.34+(n%2)*.16,.18,.023,.052,0xaa875e).rotation.y=n*.81;
  use(-.73,-.34,'Examine the plane',()=>record.bankBoardDelivered?'The plane is back in its rack. The bridge board has gone.':'Two pegs hold a washstand board on the bench. One end has already been planed.');
 }else if(role==='kitchen'){
  furniture(.91,-.91,.87,.83,.62,0x75614d);
  for(const [x,c] of [[.73,0xc5ad83],[1.06,0x53473b]])rock(x,.67,-.92,.24,.13,.24,c,frame);
  block(1.25,.55,.73,.38,1.17,.76,0x847460);
  const ember=block(1.12,.15,.71,.19,.11,.26,0xe19752);ember.material.emissive.setHex(0x633419);
  use(.75,-.32,'Look at the bowls','Two bowls. A wooden spoon has worn a pale spot on the handle of one.');
 }else if(role==='loft'){
  furniture(-.96,-.87,1.04,.78,.65,0x8c7656);
  for(let i=0;i<7;i++)rock(-1.28+i%3*.26,.68,-1.10+Math.floor(i/3)*.21,.11,.06,.084,0xc1ac75,frame);
  use(-.74,-.32,'Check the sorting tray',()=>record.survey[door.site]?.mechanism?
   'The open chute has taken the sound kernels. Two shrivelled ones are still in the tray.':
   'The tray tilts into the chute. The wicker screen keeps the husks up here.');
 }else if(role==='loom'){
  furniture(-.26,-.95,1.65,.55,.26,0x6b5541);
  for(const x of [-1.04,.52])block(x,1,-.95,.085,1.97,.16,0x805e44);
  for(const y of [.48,1.86])block(-.26,y,-.95,1.65,.095,.16,0x987455);
  for(let i=0;i<10;i++)block(-.93+i*.148,1.15,-.93,.024,1.26,.028,i===6?0xa8664c:0xc9b598);
  block(-.26,.79,-.89,1.34,.49,.054,0xaa987c);
  use(-.26,-.44,'Examine the weaving','The weave changes at the red thread. Someone mended it with a different shuttle.');
 }else if(role==='laundry'){
  furniture(-1.13,.23,.61,1.33,.62,0x896e58);
  block(-1.10,.65,.20,.57,.069,.81,0xbeae9a);
  const red=block(-.86,.57,.20,.022,.24,.55,0x985541);
  red.rotation.z=.10;
  for(const x of [-.8,.82])block(x,1.03,-1.09,.12,2.04,.14,0x604b39);
  block(0,1.90,-1.08,1.64,.071,.073,0x745e49);
  block(-.49,1.55,-1.056,.53,.59,.058,0xc9bca1);
  use(-.61,.24,'Examine the cloth','The red edge is still damp. One corner has a thumb-sized stain.');
 }else if(role==='weigh'){
  furniture(-.90,-.87,1.10,.66,.72,0x746250);
  block(-.90,1.03,-.85,.065,.63,.065,0x5a4f40);
  const beam=block(-.90,1.28,-.84,1.05,.065,.073,0x9e8157);
  beam.rotation.z=.14;
  for(const x of [-1.28,-.54])block(x,.99,-.84,.29,.061,.34,0x9d9371);
  use(-.68,-.33,'Read the slate',()=>{
   const river=door.river&&weirRoute(remoteSite(door.river.i,door.river.j));
   return river&&stageAt(river,river.crossing)>.09?'The ford is up. Take the bank track to the headwater crossing.':'The loaded carts have been getting through the old ruts.';
  });
 }else if(role==='pantry'||role==='firewatch'){
  furniture(1.11,-.30,.63,1.69,.72,role==='pantry'?0x856b51:0x716658);
  for(const z of [-.83,-.29,.20])rock(1.06,.89,z,.31,.31,.26,role==='pantry'?0xb29d7d:0x584e4c,frame);
  use(.63,-.17,role==='pantry'?'Read the sacks':'Check the spent pots',
   role==='pantry'?'The dry sacks sit on slats. The damp ones have been put apart.':'The smallest pots have split right at the seams. Chalk marks run across the broken faces.');
 }else{
  furniture(1.10,-.29,.77,1.62,.38,0x6e5946);
  block(1.07,.43,-.32,.67,.13,1.45,0xb1a38b);
  block(1.07,.54,-.91,.60,.11,.29,0xc3b598);
  furniture(-1.02,-1.08,.73,.61,.48,0x695340);
  const p=at(.46,.49);
  target(p.x,p.z,'E · Rest on the cot',()=>{restFieldCondition();tell('You sit for a moment.',2)},.78);
 }
}
