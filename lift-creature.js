'use strict';
let liftCreature=null;
function buildLiftCreature(){
 liftCreature=null;
 if(liftRoom.cleared)return;
 const root=group(0,2.8,-7.6),body=group(0,.43,0,root);
 const shell=group(0,.35,.12,body);
 rock(0,0,0,.81,.35,.72,0x695e4e,body);
 rock(0,.04,-.63,.33,.23,.23,0x362f28,body);
 const eye=box(0,.12,-.813,.18,.058,.018,0xae5c37,body);
 const lobes=[],feet=[],marks=[];
 for(const side of [-1,1]){
  const plate=group(side*.17,.06,0,shell);
  rock(side*.23,.08,0,.52,.37,.77,0xbbad8a,plate);
  const seam=box(side*.42,.12,.06,.10,.26,1.18,0x786c57,plate);
  seam.rotation.z=side*.42;lobes.push(plate);
  const jaw=group(side*.54,0,-.34,body);
  box(side*.11,0,-.17,.35,.21,.48,0xa09578,jaw).rotation.y=side*.44;
  box(side*.23,.03,-.48,.15,.15,.31,0xcab996,jaw).rotation.y=-side*.28;
  for(const z of [-.27,.20,.55]){
   const foot=group(side*.54,0,z,body);
   box(side*.26,-.12,.09,.54,.12,.14,0x827450,foot).rotation.z=-side*.34;
   box(side*.52,-.27,.17,.13,.34,.14,0x5d5242,foot).rotation.z=side*.22;
   feet.push({foot,side,z});
  }
 }
 const core=rock(0,-.07,.03,.45,.29,.54,0x9d5036,shell);
 for(const z of [-.30,.04,.38])marks.push(box(0,.315,z,.183,.065,.155,0xecc67a,shell));
 const shadow=rock(0,2.805,-7.6,1.02,.014,.71,0x514938);
 liftCreature={root,body,lobes,eye,core,feet,marks,shadow,hp:3,state:'watch',clock:0,cracked:false,
  chargeX:0,chargeZ:1,aim:0,hitHero:false,exposure:0};
 root.rotation.y=Math.PI;
}
function setLiftCreatureState(c,state){c.state=state;c.clock=0}
function resetLiftCreature(){
 const c=liftCreature;
 if(!c||c.state==='spent')return;
 c.root.position.set(0,2.8,-7.6);c.root.rotation.y=Math.PI;
 c.hitHero=false;
 setLiftCreatureState(c,'watch');
}
function liftCreatureOnCrank(){
 const c=liftCreature;
 if(!c||c.state!=='caged'||liftRoom.goal>=liftRoom.height)return;
 // The guide yoke stays at gallery height while the cage drops beneath it.
 c.cracked=true;c.exposure=5.5;setLiftCreatureState(c,'trapped');
 tone(103,.29,'triangle');noise(.22,.08);

}
function liftCreatureGuardTarget(){
 const c=liftCreature;
 if(!c||phase!=='lift'||c.state==='spent'||Math.abs(c.root.position.y-hero.position.y)>.85)return null;
 return c.root.position;
}
function liftCreatureSwordTarget(){
 const c=liftCreature;
 if(!liftCreatureGuardTarget())return null;
 const r=c.root.position,p=hero.position;
 const rear=Math.sin(c.root.rotation.y)*(p.x-r.x)+Math.cos(c.root.rotation.y)*(p.z-r.z)>.27;
 const exposed=c.state==='trapped'||c.state==='shaken'||(c.state==='rest'&&rear)||c.cracked&&rear;
 return {x:r.x,y:r.y+.62,z:r.z,radius:.72,hard:!exposed,bash(){
  if(c.state!=='wind')return false;
  c.exposure=.75;setLiftCreatureState(c,'shaken');return true;
 },hit(){
  if(!exposed){
   shieldKick=Math.max(shieldKick,.33);

   return;
  }
  c.hp--;
  if(!c.hp){
   setLiftCreatureState(c,'spent');tone(73,.48,'triangle');completeLiftWorks();
   return;
  }
  if(c.state==='trapped'){c.exposure=Math.max(c.exposure,c.clock+1.3)}
  else if(c.state==='shaken'){c.exposure=Math.max(c.exposure,c.clock+.7)}
  else{setLiftCreatureState(c,'shaken');c.exposure=.95}
 }};
}
function liftCreatureHint(){
 const c=liftCreature;
 if(!c||c.state==='spent'||phase!=='lift')return '';
 if(c.state==='caged'&&liftRoom.height>2.55)return 'E at the cage crank · Drop the cage';
 if(c.state==='trapped'&&liftCreatureGuardTarget())return 'Click · Strike the open shell';
 if(c.state==='shaken')return 'Click · Strike now';
 if(c.state==='wind'||c.state==='charge')return 'Hold F · Brace   Z · Lock on';
 return '';
}
function chargeLiftCreature(c,p){
 const r=c.root.position,dx=p.x-r.x,dz=p.z-r.z,len=Math.hypot(dx,dz)||1;
 c.chargeX=dx/len;c.chargeZ=dz/len;c.hitHero=false;
 c.aim=Math.atan2(-dx,-dz);c.root.rotation.y=c.aim;
 setLiftCreatureState(c,'wind');tone(232,.36,'triangle');
}
function bumpLiftHero(c){
 if(c.hitHero||fieldConditionProtected())return;
 c.hitHero=true;
 if(guardIsSet(-c.chargeX,-c.chargeZ)){
  shieldKick=1;flashShieldEdge();c.exposure=1.65;
  setLiftCreatureState(c,'shaken');if(audio)playFoley('rimKnock',audio.currentTime,164,.72);
  return;
 }
 shieldKick=.66;
 tone(98,.24,'triangle');noise(.14,.06);
 if(bruiseFieldCondition()){resetLiftCreature();liftCheckpoint()}
}
function tickLiftCreature(dt){
 const c=liftCreature;if(!c||phase!=='lift')return;
 const p=hero.position,r=c.root.position;
 const onGallery=p.y>2.3,dist=Math.hypot(p.x-r.x,p.z-r.z);
 c.clock+=dt;
 if(c.state==='watch'){
  if(onGallery&&dist<7.2&&c.clock>.65)chargeLiftCreature(c,p);
 }else if(c.state==='wind'){
  if(!onGallery)setLiftCreatureState(c,'return');
  else if(c.clock>=.76){setLiftCreatureState(c,'charge');noise(.15,.045)}
 }else if(c.state==='charge'){
  const x=r.x+c.chargeX*dt*10,z=r.z+c.chargeZ*dt*10;
  const gallery=Math.abs(x)<5.25&&z>-8.8&&z<=-1.32;
  const cage=liftRoom.height>2.63&&Math.abs(x)<1.29&&z>=-1.45&&z<=1.68;
  if(gallery||cage){r.x=x;r.z=z}
  if(onGallery&&Math.hypot(p.x-r.x,p.z-r.z)<1.02)bumpLiftHero(c);
  if(c.state==='charge'){
   if(cage&&r.z>=-.45)setLiftCreatureState(c,'caged');
   else if((!gallery&&!cage)||c.clock>1.15)setLiftCreatureState(c,'rest');
  }
 }else if(c.state==='caged'){
  r.y=liftRoom.height;
  if(liftRoom.goal<liftRoom.height-.04)liftCreatureOnCrank();
  else if(c.clock>2.6)setLiftCreatureState(c,'return');
 }else if(c.state==='trapped'){
  r.y=liftRoom.height;
  if(c.clock>c.exposure&&liftRoom.height>2.6)setLiftCreatureState(c,'return');
 }else if(c.state==='rest'||c.state==='shaken'){
  if(c.clock>(c.state==='rest'?1.08:c.exposure))setLiftCreatureState(c,'return');
 }else if(c.state==='return'){
  if(r.z>-1.32)r.y=liftRoom.height;
  if(r.y>2.6){
   const dx=-r.x,dz=-7.6-r.z,len=Math.hypot(dx,dz);
   if(len<.12)resetLiftCreaturePosition(c);
   else{
    const step=Math.min(len,dt*2.9);
    r.x+=dx*step/len;r.z+=dz*step/len;r.y=2.8;
    const turn=arcDelta(Math.atan2(-dx,-dz),c.root.rotation.y);
    c.root.rotation.y+=THREE.MathUtils.clamp(turn,-7*dt,7*dt);
   }
  }
 }
 const open=c.state==='trapped'||c.state==='shaken'||c.state==='spent';
 const loading=c.state==='wind'?blendAt(c.clock,0,.73):0;
 const stride=c.state==='charge'||(c.state==='return'&&r.y>2.6);
 const fatigue=c.state==='spent'?blendAt(c.clock,0,.55):0;
 c.body.position.y=.43-.19*loading-.24*fatigue+(stride?.045*Math.sin(elapsed*43):0);
 c.body.rotation.x=.21*loading-.10*fatigue;
 c.lobes.forEach((plate,i)=>{
  const target=(i?1:-1)*(open?1.06:c.cracked?.29:.02);
  plate.rotation.z+=(target-plate.rotation.z)*(1-Math.exp(-dt*15));
 });
 c.core.visible=open||c.cracked;
 c.eye.visible=c.state!=='spent';
 c.eye.scale.x=1+.58*loading;
 c.marks.forEach((m,i)=>{m.visible=i<c.hp});
 for(const {foot,side,z} of c.feet){
  const wave=stride?Math.sin(elapsed*26+side+z*8):0;
  foot.rotation.x=.44*wave;foot.rotation.z=side*(.25*loading-.21*Math.max(wave,0));
 }
 c.shadow.position.set(r.x,r.y+.01,r.z);
}
function resetLiftCreaturePosition(c){
 c.root.position.set(0,2.8,-7.6);c.root.rotation.y=Math.PI;
 setLiftCreatureState(c,'watch');
}
