'use strict';

function installDraftPuzzle(room){
 const kiln=room.spec.site.kind===5;
 const state=room.draftPuzzle={time:0,stage:'rest',cue:'',kiln};
 room.puzzleComplete=Boolean(regionalPuzzleRecord(room).complete);
 const {x,z}=room.plan.works;
 if(kiln)installFiringTunnel(room,state,x,z);
 else installCounterweightVault(room,state,x,z);
 tickDraftPuzzle(room,0);
}

function finishDraftPuzzle(room,message){
 room.puzzleComplete=true;
 room.shortcutReady=true;
 regionalPuzzleRecord(room).complete=true;
 saveBasin();
 regionalInteriorWorkSound('complete');
 tell(message,4);
}

// RGB555-era color choices for the same grate bars and raised stone lips.
const firingGrateInks=[0x978173,0xb17b46,0xca7043,0xdd9156];
const firingLipInks=[0x676051,0x8b623d,0xa5643e,0xbd794d];

function installFiringTunnel(room,state,x,z){
 const vent=group(x,0,z+.38);
 box(0,.016,0,1.22,.034,1.72,0x4d403a,vent);
 state.grate=Array.from({length:7},(_,i)=>{
  const bar=box((i-3)*.16,.042,0,.065,.04,1.62,firingGrateInks[0],vent);
  bar.material=bar.material.clone();
  return bar.material.color;
 });
 state.lips=[-.68,.68].map(side=>{
  const lip=box(side,.035,0,.085,.07,1.65,firingLipInks[0],vent,true);
  lip.material=lip.material.clone();
  return lip.material.color;
 });
 state.heatBand=-1;
 state.draft=[];
 for(let i=0;i<7;i++){
  const trail=box((i%3-1)*.37,.12,.77-i*.24,.085,.08,.32,0xfb9a55,vent);
  state.draft.push(trail);
 }
 for(const side of [-1,1]){
  const stand=group(x+side*1.38,0,z+.38);
  box(0,.066,0,.50,.13,.63,0x7d6049,stand);
  box(0,.145,0,.36,.055,.49,0xbe986a,stand);
  box(0,.183,0,.09,.025,.33,0x584438,stand);
 }
 state.vent={x,z:z+.38};
 target(x-1.38,z+.38,()=>{
  if(room.puzzleComplete)return '';
  if(state.stage!=='rest')return 'E · Check the inlet slide';
  return 'E · Open the inlet slide';
 },()=>{
  if(state.stage!=='rest'){
   tell('Cross the iron grate after the draft dies, then close the far slide.',4);
   return;
  }
  state.stage='cross';
  state.passedCenter=false;
  regionalInteriorWorkSound('gate');
  const interval=room.exteriorReady?'The stack damper gives you a long quiet spell.':'The shut stack damper cuts the quiet spell short.';
  tell(interval+' Cross when the grate goes gray.',5);
 },.85);
 target(x+1.38,z+.38,()=>{
  if(room.puzzleComplete)return 'E · Inspect the balanced flue';
  return state.stage==='seal'?'E · Close the exhaust slide':'E · Examine the exhaust slide';
 },()=>{
  if(room.puzzleComplete){tell('The stack now draws evenly through the two slides.');return}
  if(state.stage!=='seal'){tell('Open the other slide and cross the grate while it is gray.',4);return}
  finishDraftPuzzle(room,'The flue settles into a steady draw. The iron grilles rise.');
 },.85);
}

function tickFiringTunnel(room,state,dt){
 const period=room.exteriorReady?6.4:5.4;
 state.time=(state.time+dt)%period;
 const quietUntil=room.exteriorReady?3.95:2.95;
 const stage=room.puzzleComplete?'quiet':state.time<quietUntil?'quiet':state.time<quietUntil+.9?'warning':'blast';
 const {x,z}=state.vent,p=hero.position;
 const onGrate=Math.abs(p.x-x)<.61&&Math.abs(p.z-z)<.85;
 if(state.stage==='cross'&&onGrate){
  if(stage==='blast'){
   tell('The hot draft drove you off the iron and shut the inlet slide.',4);
   p.x=x+(p.x<x?-1:1)*.69;
   state.stage='rest';
  }else if(stage==='quiet'&&p.x<x)state.passedCenter=true;
  else if(state.passedCenter&&p.x>x+.31)state.stage='seal';
 }
 if(state.stage==='seal'&&stage==='blast'&&onGrate){
  p.x=x+(p.x<x?-1:1)*.69;
  state.stage='rest';
  tell('The blast threw the inlet slide shut.',3);
 }
 if(state.cue!==stage&&Math.hypot(p.x-x,p.z-z)<7&&stage!=='quiet')
  regionalInteriorWorkSound(stage==='warning'?'gate':'kiln');
 state.cue=stage;
 // The first glint starts at the inlet. It reaches the far lip as the blast
 // begins, so the warning reads across the ground before the hot draft rises.
 const band=stage==='quiet'?0:stage==='blast'?4:Math.min(3,1+Math.floor((state.time-quietUntil)/.3));
 if(band!==state.heatBand){
  state.heatBand=band;
  for(const [i,color] of state.grate.entries())
   color.setHex(firingGrateInks[band===4?3:Math.max(0,Math.min(2,band-Math.floor(i/3)))]);
  state.lips[0].setHex(firingLipInks[Math.min(band,3)]);
  state.lips[1].setHex(firingLipInks[band===4?3:0]);
 }
 for(const [i,trail] of state.draft.entries()){
  trail.visible=stage==='blast'||stage==='warning'&&i%2===0;
  trail.position.y=.08+(state.time*1.5+i*.17)%1.2*(stage==='blast'?1:.25);
  trail.rotation.z=Math.sin(i+state.time*5)*.4;
 }
}

function installCounterweightVault(room,state,x,z){
 const bed=group(x-1.38,0,z+.38);
 box(0,.035,0,1.13,.072,1.13,0x504841,bed);
 const shoe=group(0,.07,0,bed);
 box(0,.02,0,.84,.055,.84,0xb48a51,shoe);
 for(const side of [-1,1])box(side*.25,.054,0,.075,.025,.69,0xd8ae71,shoe);
 const frame=group(x+.33,0,z+.36);
 for(const side of [-1,1]){
  box(side*.41,1.04,0,.13,2.08,.27,0x504139,frame);
  box(side*.41,.08,0,.33,.17,.38,0x806650,frame);
 }
 box(0,2.03,0,1.11,.17,.43,0x655548,frame);
 for(let i=0;i<5;i++)box(0,.38+i*.31,.04,.69,.055,.17,0x725d4d,frame);
 const weight=group(0,1.55,0,frame);
 box(0,0,0,.62,.56,.55,0x393533,weight);
 box(0,-.16,.285,.49,.08,.032,0xba8b52,weight);
 const pawl=box(.41,.7,.28,.58,.087,.13,0xcd9f56,frame);
 state.hoist={x:bed.position.x,z:bed.position.z,shoe,weight,pawl};
 target(bed.position.x,bed.position.z,()=>{
  if(room.puzzleComplete)return '';
  if(state.stage==='rest')return 'E · Slack the brake cable';
  return 'E · Examine the brake shoe';
 },()=>{
  if(state.stage!=='rest'){tell('Stand on the brass shoe and hold Guard as the weight comes down.',4);return}
  state.time=0;
  state.stage='lowering';
  regionalInteriorWorkSound('gate');
  const load=room.exteriorReady?'The raised basket takes some of the load.':'The basket is down. The entire load is on this brake.';
  tell(load+' Stay on the brass shoe and hold Guard.',5);
 },.84);
 target(x+1.29,z+.38,()=>{
  if(room.puzzleComplete)return 'E · Inspect the seated pawl';
  return state.stage==='caught'?'E · Seat the ratchet pawl':'E · Examine the ratchet';
 },()=>{
  if(room.puzzleComplete){tell('The pawl has locked the weight to the frame.');return}
  if(state.stage!=='caught'){tell('Use the brass brake shoe to lower the weight to the catch.',4);return}
  finishDraftPuzzle(room,'The pawl seats in the ratchet. The grilles lift.');
 },1);
}

function tickCounterweightVault(room,state,dt){
 const {x,z,shoe,weight,pawl}=state.hoist,p=hero.position;
 const onShoe=Math.abs(p.x-x)<.49&&Math.abs(p.z-z)<.49;
 const braced=onShoe&&guarding();
 if(!room.puzzleComplete&&state.stage!=='rest')state.time+=dt;
 const catchAt=room.exteriorReady?1.4:2.05;
 if(state.stage==='lowering'){
  if(state.time>=.65&&!braced){
   state.stage='rest';
   state.time=0;
   regionalInteriorWorkSound('kiln');
   tell('The brake kicked free and the weight rebounded. Hold Guard on the shoe through the drop.',4);
  }else if(state.time>=catchAt){
   state.stage='caught';
   state.time=0;
   regionalInteriorWorkSound('align');
   tell('The weight is on the catch. Release Guard and seat the pawl at the end of the rack.',4);
  }
 }else if(!room.puzzleComplete&&state.stage==='caught'&&state.time>(room.exteriorReady?6.5:4.75)){
  state.stage='rest';
  state.time=0;
  regionalInteriorWorkSound('gate');
  tell('The temporary catch slipped. The brake is ready for another try.',4);
 }
 const height=state.stage==='caught'||room.puzzleComplete?.56:1.55-Math.min(1,state.time/catchAt)*.99;
 weight.position.y+=(height-weight.position.y)*(dt?Math.min(1,dt*12):1);
 shoe.position.y=braced?.048:.07;
 pawl.rotation.z=room.puzzleComplete?0:state.stage==='caught'?-.20:-.65;
}

function tickDraftPuzzle(room,dt){
 const state=room.draftPuzzle;
 if(state.kiln)tickFiringTunnel(room,state,dt);
 else tickCounterweightVault(room,state,dt);
 room.shortcutReady=room.puzzleComplete;
}
