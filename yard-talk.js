'use strict';
let yardTalk=null,freightKitchen=null;
function talkAt(name,anchor,...pages){
 if(!pages.length)return;
 yardTalk={name,anchor,pages,index:0,world};
 $('notice').textContent=name+' — '+pages[0];
 messageTime=Infinity;
}
function closeYardTalk(){
 if(!yardTalk)return;
 yardTalk=null;$('notice').textContent='';messageTime=0;
}
function turnTalkPage(){
 if(!yardTalk)return;
 const t=yardTalk;
 if(++t.index>=t.pages.length){closeYardTalk();return}
 $('notice').textContent=t.name+' — '+t.pages[t.index];
}
function tickYardTalk(){
 const t=yardTalk;if(!t)return;
 if(t.world!==world||phase!=='desert'||Math.hypot(hero.position.x-t.anchor.x,hero.position.z-t.anchor.z)>3.35)
  closeYardTalk();
}
function paintYardTalk(ctx,w,h){
 const t=yardTalk;if(!t)return;
 const active=Math.min(w,h*4/3),unit=active/320;
 const width=active*.86,x=(w-width)*.5,textX=x+8*unit;
 const font=10*unit,textWidth=width-22*unit;
 ctx.save();ctx.font=font+'px Register,serif';ctx.textAlign='left';ctx.textBaseline='top';
 const lines=[''];
 for(const word of t.pages[t.index].split(/\s+/)){
  let i=lines.length-1;
  if(lines[i]&&ctx.measureText(lines[i]+' '+word).width>textWidth){lines.push('');i++}
  lines[i]+=(lines[i]?' ':'')+word;
 }
 const lineHeight=font*1.22,height=lineHeight*lines.length+24*unit,bottom=h-11*unit,top=bottom-height;
 // A cropped band like the dialogue matte on the video monitor. Two
 // fixed tones and a single hard light edge stay legible at 240 lines.
 ctx.fillStyle='rgba(26,31,25,.94)';ctx.fillRect(x,top,width,height);
 ctx.fillStyle='#a09268';ctx.fillRect(x+3*unit,top,width-6*unit,unit);
 ctx.fillStyle='#d8bd80';ctx.font='italic '+(font*1.06)+'px Survey,serif';
 ctx.fillText(t.name,textX,top+4*unit);
 ctx.fillStyle='#f1e7cc';ctx.font=font+'px Register,serif';
 lines.forEach((line,i)=>ctx.fillText(line,textX,top+17*unit+i*lineHeight));
 if(t.index+1<t.pages.length){
  const ax=x+width-8*unit,ay=bottom-6*unit;
  ctx.fillStyle='#e9ce87';ctx.beginPath();ctx.moveTo(ax-2.5*unit,ay-unit);
  ctx.lineTo(ax+2.5*unit,ay-unit);ctx.lineTo(ax,ay+1.5*unit);ctx.fill();
 }
 ctx.restore();
}
function buildFreightKitchen(){
 const x=60.3,z=4.84,y=sandHeight(x,z),yard=group(x,y,z);
 const brick=0x967355,apron=0x787867,shirt=0xb68a64,skin=0xb78765,iron=0x4c5146;
 // The receiving crew eat with their own bowls. One has been riveted at the lip.
 const stove=group(-.23,0,-.15,yard);
 box(0,.22,0,1.55,.51,1.08,brick,stove);
 box(.06,.25,.54,.74,.27,.04,0x34382d,stove);
 mesh(geo('yard kitchen pot',()=>new THREE.CylinderGeometry(.44,.32,.41,8)),iron,0,.59,0,stove);
 const soup=mesh(geo('yard broth',()=>new THREE.CircleGeometry(.39,8)),0xa89059,0,.80,0,stove);soup.rotation.x=-Math.PI/2;
 for(const side of [-1,1])box(.48*side,.69,0,.16,.10,.14,iron,stove);
 const stovePoint={x:x-.23,z:z-.15};solid(stovePoint.x,stovePoint.z,1.55,1.08);
 const rack=group(.43,0,1.53,yard);
 box(0,.71,0,2.9,.15,.68,0x80674c,rack);
 for(const side of [-1,1])box(side*1.20,.35,0,.13,.71,.45,0x67513e,rack);
 const bowls=[],meals=[];
 for(let i=0;i<6;i++){
  const lip=group(-1.12+i*.45,.86,0,rack);
  mesh(geo('small meal bowl',()=>new THREE.CylinderGeometry(.192,.105,.146,7)),i===5?0x9b7054:0x82847a,0,0,0,lip);
  const inside=mesh(geo('bowl inner',()=>new THREE.CircleGeometry(.165,7)),0x45493e,0,.074,0,lip);inside.rotation.x=-Math.PI/2;
  if(i===5)box(.165,0,.019,.027,.098,.046,0xd5b77f,lip);
  const meal=mesh(geo('small meal bowl filling',()=>new THREE.CircleGeometry(.158,7)),0xb29d6e,0,.080,0,lip);
  meal.rotation.x=-Math.PI/2;meal.visible=false;
  bowls.push(lip);meals.push(meal);
 }
 solid(x+.43,z+1.53,2.9,.68);
 const cook=group(-.61,0,-1.37,yard);
 // Rolled sleeves, thinning silver hair and a folded paper collar distinguish
 // Neri in silhouette from the two hatted workers at the lift.
 for(const side of [-1,1]){
  box(side*.15,.40,0,.23,.7,.25,0x56584c,cook);
  box(side*.15,.11,.07,.26,.21,.36,0x504536,cook);
 }
 const torso=group(0,.81,0,cook);
 const coat=rock(0,.21,0,.42,.52,.29,shirt,torso);coat.rotation.y=.26;
 box(.005,.15,.21,.49,.77,.10,apron,torso);
 box(-.01,.44,.226,.31,.21,.075,0xcab992,torso);
 box(.04,.43,.24,.075,.16,.07,0x827057,torso).rotation.z=-.22;
 const head=group(.025,.68,.06,torso);
 rock(0,.04,.01,.239,.276,.20,skin,head);rock(0,.05,-.085,.243,.236,.16,0xaba698,head);
 rock(.002,.026,.194,.072,.07,.085,0xbb8966,head);
 for(const side of [-1,1])box(.079*side,.09,.18,.064,.027,.043,0x49443a,head);
 const left=group(-.33,.40,0,torso),right=group(.33,.41,.02,torso);
 for(const [arm,side] of [[left,-1],[right,1]]){
  rock(0,-.10,.025,.145,.20,.14,shirt,arm);
  box(0,-.24,.08,.16,.12,.17,0xc5bba0,arm);
  box(0,-.28,.20,.134,.14,.32,skin,arm);
 }
 const spoon=group(0,-.29,.30,right);
 box(0,0,.28,.055,.067,.64,0x9c7c51,spoon);
 rock(0,-.05,.62,.11,.04,.12,0xa68d65,spoon);
 solid(x-.61,z-1.37,.61,.43);
 const stop={x:x-1.38,z:z-1.61};
 target(stop.x,stop.z,'E · Speak to Neri, cook',()=>{
  if(record.liftFreightDelivered)
   talkAt('Neri',stop,'Take the mended bowl. The rivet gets hot. Hold it underneath.');
  else if(record.liftFreightReachedShutter)
   talkAt('Neri',stop,'I can hear her back wheel. She always stops there when the shutter’s down.');
  else talkAt('Neri',stop,'I’ve boiled this water three times.','When Edda comes, tell her I saved the mended bowl.');
 },1.7);
 const mealPlace={x:x+.65,z:z+2.26};
 target(mealPlace.x,mealPlace.z,()=>record.liftFreightDelivered?'E · Share the meal':'E · Look at the bowls',()=>{
  if(!record.liftFreightDelivered){tell('Five bowls turned over. The riveted one is already upright.',3.2);return}
  const healed=restFieldCondition();rememberFieldRest('shed');
  if(!record.sharedFreightMeal){
   record.sharedFreightMeal=true;saveBasin();
   talkAt('Neri',mealPlace,'Taste that. All it wanted was the meal.');
  }else talkAt('Neri',mealPlace,healed?'Sit a minute. There’s some left in the pot.':'You know which bowl is yours.');
 },1.25);
 freightKitchen={world,yard,bowls,meals,head,torso,right,spoon,soup,servings:record.liftFreightDelivered?6:0,stop};
}
function updateFreightKitchen(dt){
 const k=freightKitchen;if(!k||k.world!==world)return;
 const p=hero.position;
 k.yard.visible=Math.hypot(p.x-k.yard.position.x,p.z-k.yard.position.z)<68;
 if(!k.yard.visible)return;
 const serving=!!record.liftFreightDelivered;
 k.servings=serving?Math.min(6,k.servings+dt*1.25):0;
 for(let i=0;i<6;i++){
  // Turn bowls in order as the meal is served. The riveted one waits upright.
  const fold=i===5?1:THREE.MathUtils.clamp(k.servings-i,0,1);
  k.bowls[i].rotation.z=(1-fold)*Math.PI;
  k.meals[i].visible=k.servings>=i+.75;
 }
 const present=Math.hypot(p.x-k.stop.x,p.z-k.stop.z)<2.2;
 k.head.rotation.y=present?-.55:.09*Math.sin(elapsed*.67);
 k.torso.rotation.x=.08+(serving?.13:.03)*Math.sin(elapsed*1.2);
 k.right.rotation.x=serving?-.43+.21*Math.sin(elapsed*1.95):-.35+.12*Math.sin(elapsed*.55);
 k.right.rotation.y=.12+(serving?.22:.10)*Math.cos(elapsed*1.65);
 k.spoon.rotation.x=.24+.17*Math.sin(elapsed*(serving?1.91:.79));
 k.soup.scale.setScalar(serving?.95:.83);
}
let brakeBench=null,benchRest=null;
function buildBrakeBench(){
 const x=.50,z=14.66,y=sandHeight(x,z),yaw=-.54;
 const frame=group(x,y,z);frame.rotation.y=yaw;
 box(0,.47,0,1.94,.14,.63,0x887351,frame);
 box(0,.83,.29,1.92,.29,.1,0x74644e,frame);
 for(const dx of [-.72,.72]){
  const pt=passagePoint(frame,dx,.1),low=sandHeight(pt.x,pt.z)-y-.10;
  box(dx,(.98+low)/2,.25,.13,.98-low,.14,0x544e3c,frame);
  box(dx,(.46+low)/2,-.23,.14,.46-low,.14,0x544e3c,frame);
 }
 solid(x,z,1.86,.55,yaw);
 const front=passagePoint(frame,0,-1.05);
 brakeBench={world,frame,front};
 target(front.x,front.z,'E · Sit at the tally bench',()=>{
  if(benchRest||swing||guarding()||heroToolBusy()||fieldConditionThreat())return;
  const p=hero.position;
  benchRest={world,frame,depart:{x:p.x,z:p.z},clock:0,healed:false};
  hero.rotation.y=yaw;
  p.set(frame.position.x,y,frame.position.z);
  locomotion.actor=null;for(const f of rig.contacts)f.held=false;
  closeYardTalk();keys.clear();
 },1.28);
}
function leaveBrakeBench(){
 const rest=benchRest;benchRest=null;
 if(!rest||rest.world!==world||!hero)return;
 const p=hero.position;
 // The standing point was valid on entry. Recheck it in case a moving object
 // passed the bench while the surveyor sat and listened.
 const options=[rest.depart,brakeBench.front,passagePoint(rest.frame,-1.34,0),passagePoint(rest.frame,1.34,0)];
 const at=options.find(v=>canWalk(v.x,v.z))||rest.depart;
 p.set(at.x,sandHeight(at.x,at.z),at.z);
 for(const f of rig.contacts)f.held=false;
 locomotion.actor=null;
}
function poseBenchRest(dt){
 if(!benchRest)return;
 benchRest.clock+=dt;
 if(!benchRest.healed&&benchRest.clock>=1.0){restFieldCondition();rememberFieldRest('yard');benchRest.healed=true}
 const seat=THREE.MathUtils.smoothstep(benchRest.clock,0,.26),r=rig;
 r.body.position.y-=seat*.26;r.chest.rotation.x+=.11*seat;
 for(let i=0;i<2;i++){
  r.hips[i].rotation.x+=seat*(1.34-r.hips[i].rotation.x);
  r.knees[i].rotation.x+=seat*(-1.42-r.knees[i].rotation.x);
  r.boots[i].rotation.x*=1-seat;
  r.arms[i].rotation.x+=seat*.52;
 }
}
function rememberFieldRest(id){
 const old=record.fieldRest;
 if(old?.id===id&&old.night===nightSky)return;
 record.fieldRest={id,night:nightSky};saveBasin();
}
function continueInland(defaultNight){
 // The lake evaluation controls its own arrival dock. Only the inland menu
 // recalls a rest the player deliberately took, outside the work in progress.
 const stop=record.fieldRest;
 const pose=stop?.id==='yard'?{x:1.16,z:13.32,yaw:-.56}:
  stop?.id==='shed'?{x:61.1,z:7.25,yaw:.22}:null;
 desert(pose?!!stop.night:defaultNight,pose);
 if(pose){
  // Re-evaluate with live terrain and colliders. Yard dressing can differ
  // between builds, while the named rest and the road remain fixed.
  const at=[pose,{x:pose.x+1.18,z:pose.z},{x:pose.x-1.25,z:pose.z+.94},inlandDoorSpawn()]
   .find(v=>canWalk(v.x,v.z));
  if(at)hero.position.set(at.x,sandHeight(at.x,at.z),at.z);
  viewAngle=hero.rotation.y=pose.yaw;resetOrbit();fieldCamera.actor=null;
 }
}
