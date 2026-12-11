'use strict';

// Habitats belong to terrain tiles. Suitability and the shape of the
// animal's approach are properties of that place.
const watcherHabitats={
 sand:{chance:.26,profile:'pounce',ink:0x9c6d4e},
 wood:{chance:.22,profile:'flank',ink:0x756d54},
 chalk:{chance:.33,profile:'sentinel',ink:0xa58a71},
 basalt:{chance:.31,profile:'sentinel',ink:0x655648},
 orchard:{chance:.20,profile:'flank',ink:0x857653},
 copper:{chance:.35,profile:'pounce',ink:0x985c48},
 frost:{chance:.16,profile:'sentinel',ink:0x807673}
};
function buildFieldHabitats(t){
 const {i,j,site,root}=t;
 const x0=i*tileSize,z0=j*tileSize;
 if(Math.hypot(x0,z0)<150)return;
 const roll=tileNoise(i,j,9412);
 const isScavengingGround=[1,3,15].includes(site?.kind);
 const biome=groundBiome(site?.x??x0,site?.z??z0);
 const type=watcherHabitats[biome];
 if(!type||roll>=type.chance&&!isScavengingGround)return;

 const start=tileNoise(i,j,9413)*turn;
 const radius=isScavengingGround?13:28;
 for(let attempt=0;attempt<6;attempt++){
  const angle=start+attempt*2.399963;
  const x=(isScavengingGround?site.x:x0)+radius*Math.sin(angle);
  const z=(isScavengingGround?site.z:z0)+radius*Math.cos(angle);
  if(Math.abs(x-x0)>tileSize*.45||Math.abs(z-z0)>tileSize*.45||protectedGround(x,z)||
   settlementReserve(x,z)||districtReserve(t.weirRoutes,x,z)||!canWalk(x,z))continue;
  if(t.fieldShelter&&Math.hypot(x-t.fieldShelter.frame.position.x,z-t.fieldShelter.frame.position.z)<15)continue;
  if(site&&!isScavengingGround&&Math.hypot(x-site.x,z-site.z)<17)continue;
  const ground=sandHeight(x,z);
  if(Math.abs(sandHeight(x+1,z)-ground)>.7||Math.abs(sandHeight(x,z+1)-ground)>.7)continue;

  // The hardshell leaves darker fragments at places it repeatedly scrapes.
  const nest=group(x,ground,z,root);
  nest.rotation.y=angle;
  rock(0,.17,0,.59,.43,.47,type.ink,nest).rotation.z=.26;
  rock(.58,.06,-.32,.31,.15,.24,type.ink,nest);
  rock(-.38,.09,.17,.27,.21,.30,type.ink,nest);
  t.fieldHabitat={id:isScavengingGround?site.id:'habitat/'+i+'/'+j,x,z,
   profile:type.profile,biome,wake:tileNoise(i,j,9414)};
  return;
 }
}

function watcherIsActive(nest){
 if(!nest.biome)return true;
 const hour=(record.fieldMinutes||0)%1440/60;
 const wet=districtWetness(nest.x,nest.z);
 if(nest.biome==='frost')return wet<.56&&hour>6&&hour<18;
 if(nest.biome==='wood'||nest.biome==='orchard')return hour<10+nest.wake*3||hour>15+nest.wake*3||wet>.43;
 if(nest.biome==='sand'||nest.biome==='copper')return hour<11+nest.wake||hour>14+nest.wake;
 return true;
}
function removeFieldGuest(d){
 const guest=d.guest;
 if(!guest)return;
 world.remove(guest.root,guest.shadow,...(guest.furrows??[]));
 if(hopper===guest)hopper=d.home;
 d.guest=null;
}
function rememberFieldGuest(d){
 const guest=d.guest;
 if(!guest)return;
 const id=guest.nestId;
 if(guest.state==='fallen'){
  if(d.memory.encounters.includes(id))return;
  d.memory.encounters.push(id);
  if(d.memory.watcherWounds)delete d.memory.watcherWounds[id];
 }else{
  if(!guest.wounds||guest.wounds===guest.savedWounds)return;
  const wounds=d.memory.watcherWounds??={};
  delete wounds[id];
  wounds[id]=guest.savedWounds=guest.wounds;
  const ids=Object.keys(wounds);
  if(ids.length>48)delete wounds[ids[0]];
 }
 saveBasin();
}
