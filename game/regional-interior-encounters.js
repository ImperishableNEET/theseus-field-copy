'use strict';

const regionalEncounterSpecies={
 water:{shell:0x64776c,seam:0xabc5a8,eye:0xce8c57,wind:.77,speed:7.8,reach:3.3},
 kiln:{shell:0x885643,seam:0xc18f68,eye:0xeeb46c,wind:.91,speed:6.1,reach:2.8},
 observatory:{shell:0x555d73,seam:0x96a7bf,eye:0xebbf77,wind:.83,speed:8.1,reach:3.4}
};

function installRegionalEncounter(room){
 const {plan,style}=room;
 const species=regionalEncounterSpecies[style];
 // The survey animal shelters in a side chamber. The other two stay uphill
 // of their works so the player can read the water or draft separately.
 const landing=plan.landing??plan.cells?.find(cell=>cell.x===plan.exit.x&&cell.z===plan.exit.z+5);
 const cell=style==='observatory'?landing??plan.archive:plan.junction;
 if(!cell||!species||record.interiorPuzzles?.[room.spec.id]?.creatureSpent)return;
 const side=Math.sign(cell.x-(plan.lower?.x??plan.entry.x))||1;
 const home={x:cell.x+side*1.38,y:cell.y??0,z:cell.z-.78};
 if(!canWalk(home.x,home.z)){home.x=cell.x;home.z=cell.z}
 const root=group(home.x,home.y,home.z);
 root.rotation.y=side*Math.PI/2;
 rock(0,.02,.09,.60,.018,.66,0x393b34,root);
 const body=group(0,.39,0,root);
 rock(0,0,.13,.40,.28,.58,0x353638,body);
 rock(0,.04,-.45,.28,.19,.25,0x414140,body);
 const eyes=[],plates=[],legs=[];
 for(const sign of [-1,1]){
  eyes.push(rock(sign*.13,.09,-.63,.061,.046,.048,species.eye,body));
  const plate=group(sign*.08,.16,.16,body);
  rock(sign*.22,.05,0,.35,.27,.60,species.shell,plate);
  rock(sign*.23,.23,-.04,.12,.07,.36,species.seam,plate);
  plates.push(plate);
  for(const z of [-.29,.02,.35]){
   const leg=group(sign*.27,-.11,z,body);
   box(sign*.16,.01,.02,.36,.076,.09,species.shell,leg).rotation.z=sign*.31;
   box(sign*.35,-.095,.065,.081,.19,.085,0x3f3d3a,leg).rotation.z=-sign*.45;
   legs.push({leg,sign,z});
  }
 }
 const throat=rock(0,.16,-.04,.23,.22,.27,species.eye,body);
 throat.visible=false;
 room.encounter={root,body,eyes,plates,legs,throat,home,cell,species,side,state:'watch',clock:0,
  dx:0,dz:0,reach:0,speed:0,wind:0,covered:0,opening:0};
}

function regionalEncounterState(c,state){
 c.state=state;
 c.clock=0;
}

function regionalEncounterReady(room){
 return Boolean(room.exteriorReady??room.shortcutReady);
}

function regionalEncounterSight(a,b){
 const dx=b.x-a.x,dz=b.z-a.z;
 const steps=Math.ceil(Math.hypot(dx,dz)/.24);
 for(let i=1;i<steps;i++){
  if(!canWalk(a.x+dx*i/steps,a.z+dz*i/steps))return false;
 }
 return true;
}

function activeRegionalEncounter(){
 if(phase!=='regionalInterior')return null;
 const c=regionalRoom?.encounter;
 if(!c||c.state==='spent'||c.state==='sheltered')return null;
 const p=hero.position,r=c.root.position;
 return Math.abs(p.y-r.y)<.85&&Math.hypot(p.x-r.x,p.z-r.z)<6&&regionalEncounterSight(r,p)?c:null;
}

function regionalEncounterGuardTarget(){
 return activeRegionalEncounter()?.root.position??null;
}

function regionalEncounterSwordTarget(){
 const c=activeRegionalEncounter();
 if(!c)return null;
 const {x,y,z}=c.root.position;
 return {x,y:y+.66,z,radius:.66,hard:c.state!=='open',bash(){
  if(c.state!=='wind')return false;
  openRegionalEncounter(c,1.42);
  return true;
 },hit(){
  if(c.state!=='open')return;
  regionalEncounterState(c,'spent');
  regionalPuzzleRecord(regionalRoom).creatureSpent=true;
  saveBasin();
  tone(115,.26,'triangle');
 }};
}

function regionalEncounterThreat(){
 const c=activeRegionalEncounter();
 return Boolean(c&&['wind','rush','open'].includes(c.state));
}

function regionalEncounterHint(){
 const state=activeRegionalEncounter()?.state;
 if(state==='wind')return 'Hold F · Brace   Z · Lock on';
 if(state==='open')return 'Click · Strike the exposed shell';
 return '';
}

function startRegionalEncounterRush(room,c,p,distance){
 const ready=regionalEncounterReady(room),species=c.species,r=c.root.position;
 // Set the line as the shell rises and keep it through the rush.
 c.dx=distance>.001?(p.x-r.x)/distance:0;
 c.dz=distance>.001?(p.z-r.z)/distance:-1;
 c.root.rotation.y=Math.atan2(-c.dx,-c.dz);
 c.wind=species.wind+(ready?.17:0);
 c.speed=species.speed*(ready?.67:1);
 c.reach=Math.min(species.reach*(ready?.67:1),distance+.45);
 c.covered=0;
 regionalEncounterState(c,'wind');
 tone(room.style==='kiln'?183:257,.21,'triangle');
}

function openRegionalEncounter(c,duration){
 c.opening=duration;
 regionalEncounterState(c,'open');
}

function hitRegionalEncounterHero(room,c){
 const r=c.root.position,p=hero.position;
 if(guardIsSet(-c.dx,-c.dz)){
  shieldKick=.94;
  flashShieldEdge();
  if(audio)playFoley('rimKnock',audio.currentTime,172,.65);
  openRegionalEncounter(c,1.65);
  return;
 }
 if(fieldConditionProtected())return;
 shieldKick=.63;
 noise(.12,.085);
 openRegionalEncounter(c,1.22);
 if(!bruiseFieldCondition())return;
 const fromExit=room.entrySide==='exit',start=fromExit?room.plan.exit:room.plan.entry;
 p.set(start.x,start.y??0,start.z+(fromExit?.3:-.3));
 hero.rotation.y=fromExit?Math.PI:0;
 room.focus?.copy(p);
 locomotion.actor=null;
 for(const foot of rig.contacts)foot.held=false;
 keys.clear();
 resetOrbit();
 resetCombat();
 resetHeroTool();
 r.set(c.home.x,c.home.y,c.home.z);
 c.root.rotation.y=c.side*Math.PI/2;
 regionalEncounterState(c,'watch');
}

function advanceRegionalEncounterRush(room,c,dt){
 const p=hero.position,r=c.root.position;
 const stride=Math.min(c.speed*dt,c.reach-c.covered);
 const steps=Math.ceil(stride/.12);
 for(let i=0;i<steps;i++){
  const step=stride/steps,x=r.x+c.dx*step,z=r.z+c.dz*step;
  if(Math.abs(x-c.cell.x)>2.16||Math.abs(z-c.cell.z)>2.16||!canWalk(x,z)){
   openRegionalEncounter(c,1.15);
   return;
  }
  r.x=x;r.z=z;
  if(Math.abs(p.y-r.y)<.65&&Math.hypot(p.x-x,p.z-z)<.91){
   hitRegionalEncounterHero(room,c);
   if(c.state!=='rush')return;
  }
 }
 c.covered+=stride;
 if(c.covered>=c.reach)openRegionalEncounter(c,1.15);
}

function tickRegionalEncounter(room,dt){
 const c=room.encounter;
 if(!c)return;
 const p=hero.position,r=c.root.position;
 const distance=Math.hypot(p.x-r.x,p.z-r.z);
 const shelter=room.style==='observatory'&&(regionalEncounterReady(room)||room.puzzleComplete);
 c.clock+=dt;
 if(c.state==='watch'){
  const alert=regionalEncounterReady(room)?2.65:room.style==='kiln'?3.6:4.05;
  if(shelter)regionalEncounterState(c,'sheltered');
  else if(c.clock>.48&&distance<=alert&&Math.abs(p.y-r.y)<.75&&regionalEncounterSight(r,p)){
   startRegionalEncounterRush(room,c,p,distance);
  }
 }else if(c.state==='sheltered'){
  if(!shelter)regionalEncounterState(c,'watch');
 }else if(c.state==='wind'){
  if(shelter)regionalEncounterState(c,'return');
  else if(c.clock>=c.wind){
   regionalEncounterState(c,'rush');
   noise(.11,.055);
  }
 }else if(c.state==='rush'){
  advanceRegionalEncounterRush(room,c,dt);
 }else if(c.state==='open'){
  if(c.clock>=c.opening)regionalEncounterState(c,'return');
 }else if(c.state==='return'){
  // Retrace the charge through the same clear stretch of floor.
  const dx=c.home.x-r.x,dz=c.home.z-r.z,remaining=Math.hypot(dx,dz);
  const step=Math.min(remaining,dt*2.3);
  if(remaining<=.035){
   r.set(c.home.x,c.home.y,c.home.z);
   c.root.rotation.y=c.side*Math.PI/2;
   regionalEncounterState(c,shelter?'sheltered':'watch');
  }else if(canWalk(r.x+dx*step/remaining,r.z+dz*step/remaining)){
   r.x+=dx*step/remaining;r.z+=dz*step/remaining;
   c.root.rotation.y=Math.atan2(-dx,-dz);
  }
 }
 const winding=c.state==='wind'?Math.min(1,c.clock/c.wind):0;
 const retreat=c.state==='sheltered'||c.state==='spent';
 const moving=c.state==='rush'||c.state==='return';
 const gait=c.clock*(c.state==='rush'?39:20);
 const open=c.state==='open'||c.state==='spent';
 const smooth=1-Math.exp(-dt*16);
 const height=retreat?.19:.39+winding*.12+(moving?.04*Math.sin(gait*2):0);
 c.body.position.y+=(height-c.body.position.y)*smooth;
 c.body.rotation.x=-winding*.42;
 c.throat.visible=open;
 for(const eye of c.eyes)eye.visible=!retreat;
 for(const [i,plate] of c.plates.entries()){
  const tilt=(i?1:-1)*(open?.92:.08+winding*.38);
  plate.rotation.z+=(tilt-plate.rotation.z)*smooth;
 }
 for(const {leg,sign,z} of c.legs)leg.rotation.y=moving?sign*.44*Math.sin(gait+z*14+sign):sign*winding*.32;
}
