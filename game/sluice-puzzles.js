'use strict';

function installSluicePuzzle(room){
 const {works,lower,archive}=room.plan;
 const frost=room.spec.site.kind===13;
 const side=Math.sign(lower.x-archive.x)||1;
 const iron=frost?0x566777:0x494f3e;
 const brass=frost?0xa6bfc7:0xb88850;
 const bright=frost?0xd2f3f8:0xd7db91;
 const name=frost?'ice comb':'reed rake';
 const station=group(works.x+1.62,works.y??0,works.z-1.06);
 box(0,.24,0,.92,.48,.72,iron,station);
 box(0,.52,0,1,.09,.8,brass,station);
 const lever=group(0,.59,0,station);
 box(0,.25,0,.085,.54,.08,iron,lever);
 box(0,.53,0,.32,.13,.12,brass,lever);
 const gauge=group(0,.72,-.31,station);
 box(0,.38,0,.30,.76,.18,iron,gauge);
 const gaugeFill=box(0,.013,.10,.17,.025,.061,bright,gauge);
 for(let i=1;i<=3;i++)box(.139,i*.18,.11,.115,.035,.035,brass,gauge);

 const bed=group(lower.x,lower.y??0,lower.z);
 const rack=group(.74*side,0,-.33,bed);
 for(const x of [-.46,.46])box(x,.5,0,.11,1,.24,iron,rack);
 const teeth=group(0,0,0,rack);
 box(0,.44,0,.98,.14,.19,brass,teeth);
 for(let i=-2;i<=2;i++)box(i*.18,.24,0,.085,.39,.12,iron,teeth);
 const pin=box(.43,.7,.15,.22,.11,.10,brass,rack);
 const caught=group(0,0,.13,rack);
 for(let i=-2;i<=2;i++){
  const scrap=box(i*.15,.13+Math.abs(i%2)*.07,0,frost?.16:.072,frost?.19:.34,.13,frost?0xb4dfe6:0x86713c,caught);
  scrap.rotation.z=i*.31;
 }
 for(const z of [-1.58,1.58]){
  box(0,.026,z,4.32,.052,.22,iron,bed);
  for(const x of [-1.48,0,1.48])box(x,.057,z,.38,.021,.085,brass,bed);
 }
 const mouths=group(0,0,-1.45,bed),lamps=[];
 for(const x of [-1.83,0,1.83]){
  box(x,.21,0,.42,.40,.36,iron,mouths);
  lamps.push(box(x,.225,.187,.23,.12,.054,bright,mouths));
 }
 const sweep=group(0,0,0,bed);
 for(let i=0;i<11;i++){
  const fleck=box((i-5)*.40,.01,(i%3)*.11,.26,.017,.095,bright,sweep);
  fleck.rotation.y=(i%3-1)*.14;
 }
 for(const z of [-.22,.31])box(0,.006,z,4.18,.012,.066,frost?0x92cad7:0x649d86,sweep);

 const saved=regionalPuzzleRecord(room);
 const route=weirRoute(room.spec.site);
 const state=room.sluicePuzzle={arm:Boolean(saved.complete),charge:0,flush:0,cleared:false,washed:false,
  route,frost,gaugeFill,lever,teeth,pin,caught,sweep,lamps,name};
 room.puzzleComplete=Boolean(saved.complete);
 target(station.position.x,station.position.z,()=>{
  if(room.puzzleComplete)return 'E · Inspect the pinned '+name;
  if(state.arm)return 'E · Check the bypass gauge';
  return 'E · Open the rinse bypass';
 },()=>{
  if(room.puzzleComplete){tell('The '+name+' is pinned clear of the outfall.',4);return}
  if(state.arm){
   const message=state.cleared?'The '+name+' is clear. Pin it between washes.':
    room.exteriorReady?'The gauge fills between washes. Wait behind a brass strip.':
     'The bypass is open. Lift the surface weir so the gallery can drain.';
   tell(message,5);return;
  }
  state.arm=true;
  regionalInteriorWorkSound('gate');
  tell('The bypass feeds the '+name+' from below the weir. Wait behind a brass strip until the wash passes.',6);
 },1.18);
 target(lower.x+rack.position.x,lower.z+rack.position.z,()=>{
  if(room.puzzleComplete)return 'E · Examine the pinned '+name;
  if(!state.cleared)return 'E · Examine the jammed '+name;
  return state.flush>0||state.charge>=.8?'E · Wait for the wash':'E · Pin the raised '+name;
 },()=>{
  if(room.puzzleComplete){tell('The '+name+' holds above the sluice throat.',4);return}
  if(!state.cleared){
   tell('The '+name+' is jammed. The bypass wheel on the dry walk feeds the clearing jets.',5);return;
  }
  if(state.charge>=.8||state.flush>0){tell('The jets are under pressure. Step behind a brass strip.',4);return}
  room.puzzleComplete=true;
  saved.complete=true;
  saveBasin();
  regionalInteriorWorkSound('complete');
  tell('The '+name+' is pinned up. The far door bar can be lifted.',5);
 },1.14);
}

function tickSluicePuzzle(room,dt){
 const state=room.sluicePuzzle;
 const {route,lamps,gaugeFill,lever,teeth,pin,caught,sweep}=state;
 room.shortcutReady=room.exteriorReady;
 const flowing=state.arm&&!room.puzzleComplete&&room.exteriorReady&&route;
 if(flowing){
  // Sample the same downstream wave that travels through the outdoor stream.
  // The steady release fills the bypass, and a fresh crest charges it faster.
  const downstream=stageAt(route,16);
  const [rain,head]=watershedProfile(route);
  const release=Math.max(0,downstream-(.02+rain*room.runoff));
  const pressure=Math.min(1,release/(head*.55));
  if(state.flush>0){
   state.flush=Math.max(0,state.flush-dt);
   if(state.flush===0)state.cleared=true;
  }else{
   const fillRate=pressure*(state.frost ? .57 : .70);
   state.charge=Math.min(1,state.charge+dt*fillRate);
   if(state.charge===1){
    state.charge=0;
    state.flush=state.frost?1.28:.95;
    state.washed=false;
    const p=hero.position,{lower}=room.plan;
    if(Math.abs(p.x-lower.x)<5&&Math.abs(p.z-lower.z)<5)regionalInteriorWorkSound('gate');
   }
  }
 }else{
  state.charge=0;
  state.flush=0;
 }
 const warning=state.charge>=.8;
 const washing=state.flush>0;
 lever.rotation.x=state.arm?-.83:.48;
 gaugeFill.position.y=.014+state.charge*.34;
 gaugeFill.scale.y=.026+state.charge*.68;
 for(const lamp of lamps)lamp.visible=warning||washing;
 teeth.position.y=room.puzzleComplete||state.cleared?.47:washing?.12:0;
 pin.position.x=room.puzzleComplete?.30:.53;
 caught.visible=!state.cleared&&!room.puzzleComplete;
 sweep.visible=washing;
 if(!washing)return;

 const duration=state.frost?1.28:.95;
 const washZ=1.38-2.76*state.flush/duration;
 sweep.position.set(0,Math.max(.08,room.level+.028),washZ);
 const p=hero.position,{lower}=room.plan;
 const localZ=p.z-lower.z;
 if(state.washed||Math.abs(p.x-lower.x)>=2.24||Math.abs(localZ)>=1.47||Math.abs(localZ-washZ)>.43)return;
 state.washed=true;
 // The shallow jet displaces the player toward an edge of the pool. Respect
 // the masonry and gate collision at every step, including the side walls.
 const retreat=lower.z+(localZ<-.52?-1.71:1.71);
 for(let i=0;i<20;i++){
  const remaining=retreat-p.z;
  if(Math.abs(remaining)<.008)break;
  const next=p.z+Math.sign(remaining)*Math.min(Math.abs(remaining),.15);
  if(!canWalk(p.x,next))break;
  p.z=next;
 }
 tell('The wash sweeps your footing. Wait behind a brass strip.',3);
}
