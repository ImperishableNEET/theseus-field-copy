'use strict';
let hopper=null;
const hopperProfiles={
 pounce:{range:5.35,wind:.65,set:.24,air:.54,lift:2.35,recovery:1.05,eye:0xbc7438},
 flank:{range:4.65,wind:.54,set:.34,air:.48,lift:1.72,recovery:1.1,eye:0x829452},
 sentinel:{range:4.65,wind:.83,set:.38,air:.48,lift:1.45,recovery:1.35,eye:0x638d83}
};
function isPinned(){return phase==='desert'&&hopper?.state==='pin'}
function createHopper(x,z,profile){
 const behavior=Object.hasOwn(hopperProfiles,profile)?hopperProfiles[profile]:null;
 const root=group(x,sandHeight(x,z),z),shell=group(0,1,0,root);
 rock(0,0,0,.79,.69,.68,0x723d33,shell);rock(0,.25,.16,.8,.49,.58,0x95573a,shell);
 rock(0,.015,-.48,.54,.48,.25,0x3f3024,shell);rock(0,.022,-.6,.44,.39,.21,0xe6c376,shell);
 const gaze=group(0,.02,-.55,shell);root.rotation.y=Math.PI;
 const iris=rock(0,0,-.221,.2,.27,.088,behavior?.eye??0x954524,gaze);rock(0,-.007,-.284,.076,.23,.047,0x201c17,gaze);
 rock(-.053,.108,-.313,.041,.046,.026,0xffedc6,gaze);
 const limbs=[];
 for(const side of [-1,1])for(const end of [-1,1]){
 const joint=group(side*.46,-.06,end*.3,shell);joint.rotation.y=end*side*.5;
 const knee=group(side*.68,.44,0,joint),foot=group(side*.46,-1.26,0,knee);
 const thigh=rock(side*.34,.22,0,.49,.095,.11,0xad7653,joint);thigh.rotation.z=side*.57;
 rock(0,0,0,.13,.12,.13,0x593b32,knee);
 const shin=rock(side*.23,-.62,0,.095,.76,.095,0x56392c,knee);shin.rotation.z=side*.35;
 rock(0,-.04,-.06,.13,.085,.18,0xb79963,foot);limbs.push({joint,knee,side,end});
 }
 const shadow=rock(x,sandHeight(x,z),z,1.18,.02,.78,0x71684f);
 const furrows=[-.46,.46].map(()=>rock(x,0,z,.062,.018,.05,0x836b4c));
 furrows.forEach(mark=>mark.visible=false);
 return {root,shell,iris,gaze,limbs,shadow,furrows,state:'wait',clock:0,fromX:x,fromZ:z,toX:x,toZ:z,escape:0,wounds:0,
  behavior,profile,homeX:x,homeZ:z,flankSide:Math.sin(x*11.7+z*17.3)>=0?1:-1};
}
function hopperState(state){hopper.state=state;hopper.clock=0}
function hopperGroundSafe(h,x,z){
 return Math.hypot(x-h.homeX,z-h.homeZ)<=11&&!hopperShelterCover(x,z)&&canWalk(x,z)&&
  Math.abs(sandHeight(x,z)-sandHeight(h.root.position.x,h.root.position.z))<=1.15;
}
function hopperShelterCover(x,z){
 return typeof fieldShelterCover==='function'&&fieldShelterCover(x,z);
}
function windHopper(h,dist){
 h.windRange=dist;h.lockedAim=null;hopperState('wind');
 if(audio)playFoley('filmFlutter',audio.currentTime,182,.24);
}
function springBack(distance,stun){
 const h=hopper,p=hero.position,d=Math.hypot(h.fromX-p.x,h.fromZ-p.z);
 const ux=d>.02?(h.fromX-p.x)/d:-Math.sin(hero.rotation.y),uz=d>.02?(h.fromZ-p.z)/d:-Math.cos(hero.rotation.y);
 h.fromX=h.root.position.x;h.fromZ=h.root.position.z;h.toX=p.x+ux*distance;h.toZ=p.z+uz*distance;
 if(h.behavior&&!hopperGroundSafe(h,h.toX,h.toZ)){h.toX=h.fromX;h.toZ=h.fromZ}
 h.stun=stun;hopperState('recoil');
}
function encounterGuardTarget(){
 if(phase!=='desert'||!hopper||hopper.state==='fallen')return null;
 // A jumping eye can cross the hero centre. Keep the shield on its approach.
 if(hopper.state==='air')return {x:hopper.fromX,z:hopper.fromZ};
 return hopper.root.position;
}
function encounterSwordTarget(){
 const h=hopper;
 if(h?.vanes)return runnerSwordTarget();
 if(!h||phase!=='desert'||!['skid','stun','wind','wait','flank'].includes(h.state))return null;
 const {x,y,z}=h.root.position;
 return {x,y:y+h.shell.position.y,z,radius:.73,bash(){
  if(!['wind','wait','flank'].includes(h.state))return false;
  h.stun=1.0;hopperState('stun');return true;
 },hit(){
  if(++h.wounds>=2||(h.state==='stun'||h.state==='skid')){hopperState('fallen');tone(87,.34)}
  else{h.stun=1.35;hopperState('stun');tone(120,.16)}
 }};
}
function updateHopper(dt){
 const h=hopper;if(!h)return;if(h.vanes){updateRunner(dt);return}
 const p=hero.position,r=h.root.position,behavior=h.behavior;h.clock+=dt;
 const dx=p.x-r.x,dz=p.z-r.z,dist=Math.hypot(dx,dz);
 let lift=0,compression=0,spread=0,lean=0;
 if(h.state==='wait'||h.state==='wind'){
 const aim=h.state==='wind'&&h.lockedAim?h.lockedAim.angle:Math.atan2(-dx,-dz);
 if(h.state==='wind')h.root.rotation.y=aim;
 h.gaze.rotation.y=THREE.MathUtils.clamp(arcDelta(aim,h.root.rotation.y),-.88,.88);
 if(h.state==='wait'&&h.clock>=(behavior?.recovery??0)&&dist<(behavior?.range??4.35)&&
  !conductor.feint&&!fieldConditionProtected()&&!ferry?.passenger&&(!behavior||!hopperShelterCover(p.x,p.z))){
  conductor.crouchRange=dist;
  if(h.profile==='flank'&&dist>1.5){
   h.flankX=dz/dist*h.flankSide;h.flankZ=-dx/dist*h.flankSide;
   h.flankSide*=-1;hopperState('flank');
  }else windHopper(h,dist);
 }
 if(h.state==='wind'){
 compression=Math.min(1,h.clock/(behavior?.wind??.6));spread=compression*.13;
 if(h.profile==='sentinel'&&!h.lockedAim&&h.clock>=.4)h.lockedAim={x:p.x,z:p.z,angle:aim};
 if(behavior&&hopperShelterCover(p.x,p.z))hopperState('wait');
 else if(dist>(behavior?behavior.range+.8:5.15)&&dist-h.windRange>1){
 if(h===conductor.home){conductor.returned=false;conductor.memory.retreats=Math.min(2,conductor.memory.retreats+1);saveBasin()}
 hopperState('wait');
 }
 else if(h.clock>=(behavior?.wind??.53)){
 h.fromX=r.x;h.fromZ=r.z;h.toX=h.lockedAim?.x??p.x;h.toZ=h.lockedAim?.z??p.z;
 if(behavior&&!hopperGroundSafe(h,h.toX,h.toZ)){hopperState('wait');return}
 h.ux=-Math.sin(aim);h.uz=-Math.cos(aim);
 h.loadedSide=Math.sin(aim-hero.rotation.y)>=0?1:-1;
 h.furrows.forEach(mark=>mark.visible=false);hopperState('set');
 }}
 }else if(h.state==='flank'){
 const x=r.x+h.flankX*dt*2.8,z=r.z+h.flankZ*dt*2.8;
 h.root.rotation.y=Math.atan2(-dx,-dz);h.gaze.rotation.y=0;
 compression=.44;spread=.22;lean=-h.flankSide*.27;
 if(dist>behavior.range+.8||fieldConditionProtected()||ferry?.passenger||hopperShelterCover(p.x,p.z))hopperState('wait');
 else if(!hopperGroundSafe(h,x,z)||h.clock>=.55)windHopper(h,dist);
 else{r.x=x;r.z=z}
 }else if(h.state==='set'){
 // The pale eye and lifted pair of knees settle on one side before takeoff.
 const load=Math.min(1,h.clock/.09);
 compression=1;spread=.13;lean=h.loadedSide*.38*load;
 if(h.clock>=(behavior?.set??.34)){
  if(behavior&&(hopperShelterCover(p.x,p.z)||!hopperGroundSafe(h,h.toX,h.toZ)))hopperState('wait');
  else{hopperState('air');tone(253,.12,'triangle')}
 }
 }else if(h.state==='air'){
 const t=Math.min(1,h.clock/(behavior?.air??.48));
 r.x=THREE.MathUtils.lerp(h.fromX,h.toX,t);r.z=THREE.MathUtils.lerp(h.fromZ,h.toZ,t);
 lift=(behavior?.lift??1.72)*4*t*(1-t);spread=-Math.sin(t*Math.PI)*.6;
 if(t===1){
 const range=Math.hypot(p.x-r.x,p.z-r.z);
 const sx=h.fromX-p.x,sz=h.fromZ-p.z;
 if(behavior&&hopperShelterCover(p.x,p.z)){h.stun=.95;hopperState('stun')}
 else if(range>1.05){h.skidX=r.x;h.skidZ=r.z;hopperState('skid')}
 else if(guardIsSet(sx,sz)){
 shieldKick=1;flashShieldEdge();if(audio)playFoley('rimKnock',audio.currentTime,209,.61);springBack(1.85,1.75)
 }else if(ferry?.passenger||fieldConditionProtected()){
 h.stun=.95;hopperState('stun');
 }else if(bruiseFieldCondition()){
 retreatFieldCondition({x:h.fromX,z:h.fromZ});
 h.stun=2.2;hopperState('stun');noise(.17,.055);
 }else{h.escape=0;h.pushPulse=0;hopperState('pin');noise(.17,.055)}
 }
 }else if(h.state==='skid'){
 const duration=.36,t=Math.min(1,h.clock/duration),distance=1.14*t*(2-t);
 const x=h.skidX+h.ux*distance,z=h.skidZ+h.uz*distance;
 const clear=behavior?hopperGroundSafe(h,x,z):canWalk(x,z);
 if(clear){r.x=x;r.z=z}
 const length=Math.hypot(r.x-h.skidX,r.z-h.skidZ);
 h.furrows.forEach((mark,i)=>{
  const side=(i?1:-1)*.48,mx=(r.x+h.skidX)*.5+h.uz*side,mz=(r.z+h.skidZ)*.5-h.ux*side;
  mark.position.set(mx,sandHeight(mx,mz)+.025,mz);mark.rotation.y=h.root.rotation.y;
  mark.scale.z=length*.5;mark.visible=length>.12;
 });
 compression=.88;spread=.31;lean=-h.loadedSide*.25*(1-t);
 if(t===1||!clear){h.stun=.65;hopperState('stun')}
 }else if(h.state==='pin'){
 r.x=p.x;r.z=p.z;compression=.67;spread=-.15;
 h.pushPulse=Math.max(0,(h.pushPulse||0)-dt*6);
 compression-=.27*h.pushPulse;
 spread+=.22*h.pushPulse;
 h.escape+=dt*.19;
 if(h.escape>=1){springBack(3.4,1.6)}
 }else if(h.state==='recoil'){
 const t=Math.min(1,h.clock/.29);r.x=THREE.MathUtils.lerp(h.fromX,h.toX,t);r.z=THREE.MathUtils.lerp(h.fromZ,h.toZ,t);lift=.82*4*t*(1-t);
 if(t===1)hopperState('stun');
 }else if(h.state==='stun'){
 compression=.55;lean=.13*Math.sin(h.clock*13);
 if(h.clock>=h.stun){h.shell.rotation.z=0;hopperState('wait')}
 }else if(h.state==='fallen'){
 h.root.scale.y=Math.max(.08,1-h.clock*2.6);h.root.visible=h.clock<.55;h.shadow.visible=h.root.visible;
 }
 const ground=sandHeight(r.x,r.z);r.y=ground+lift;
 h.shell.position.y=1.08-.42*compression+(h.state==='wait'?0:.035*Math.sin(elapsed*3));
 h.shell.rotation.z=lean;
 h.shell.position.x=-lean*.84;
 h.iris.scale.x=h.state==='set'||(h.state==='wind'&&h.lockedAim)?.14:h.state==='wind'?.24:.2;
 for(const {joint,knee,side,end} of h.limbs){
 joint.rotation.z=side*(spread-.19*compression+(h.state==='wait'?0:.032*Math.sin(elapsed*4+end)));
 knee.rotation.z=side*(.18*compression-spread*.47)+(h.state==='set'&&side===h.loadedSide?side*.88:0);
 if(h===conductor.home&&conductor.feint&&side===1&&end===-1)joint.rotation.z+=.32*Math.sin(Math.PI*conductor.feint.amount);
 }
 h.shadow.position.set(r.x,ground+.008,r.z);h.shadow.scale.x=1.18-lift*.13;
}
function combatHint(){
 if(!hopper||phase!=='desert')return '';
 if(hopper.vanes)return ['wind','glide'].includes(hopper.state)?'Z · Face a runner   Hold F · Shield':'';
 if(isPinned())return 'Tap Space · Push free';
 if(hopper.state==='wind'||hopper.state==='air'||(hopper.behavior&&hopper.state==='set'))return 'Z · Face the eye   Hold F · Shield';
 if(hopper.state==='stun'&&Math.hypot(hero.position.x-hopper.root.position.x,hero.position.z-hopper.root.position.z)<2.5)return 'Click · Strike now';
 return '';
}

function createRunner(x,z){
 const root=group(x,sandHeight(x,z),z),frame=group(0,.30,0,root);
 // Two bone runners carry a pair of folding seed vanes across wet salt.
 for(const side of [-1,1]){
  const runner=rock(side*.38,-.12,0,.15,.13,.95,0x8d805f,frame);
  runner.rotation.z=side*.20;
  box(side*.30,.08,0,.095,.44,.15,0xa69c75,frame).rotation.z=-side*.37;
 }
 box(0,.12,0,.88,.15,.23,0x686c50,frame);
 const vanes=[];
 for(const side of [-1,1]){
  const vane=group(side*.09,.15,0,frame);
  const leaf=rock(0,.47,0,.12,.66,.45,side<0?0xa4ad80:0x8f9c75,vane);leaf.rotation.x=side*.37;
  box(0,.46,0,.055,.88,.055,0xcac39a,vane);
  vanes.push(vane);
 }
 const shadow=rock(x,sandHeight(x,z),z,.85,.015,.64,0x756e58);
 return {root,frame,vanes,shadow,state:'wait',clock:0,homeX:x,homeZ:z,ux:0,uz:1,touched:false};
}
function skimState(h,state){h.clock=0;h.state=state}
function runnerSwordTarget(){
 const h=hopper;
 if(!h||phase!=='desert'||!['wind','wait','glide','stun'].includes(h.state))return null;
 const {x,y,z}=h.root.position;
 return {x,y:y+.62,z,radius:.60,hard:true,bash(){
  if(!['wind','glide','wait'].includes(h.state))return false;
  skimState(h,'stun');return true;
 },hit(){
  skimState(h,'stun');
 }};
}
function updateRunner(dt){
 const h=hopper;if(!h)return;
 const r=h.root.position,p=hero.position,dx=p.x-r.x,dz=p.z-r.z,dist=Math.hypot(dx,dz);
 h.clock+=dt;
 if(h.state==='wait'&&dist<4.35&&!conductor.feint&&!fieldConditionProtected()&&!ferry?.passenger){skimState(h,'wind');h.trainedRange=dist;if(audio)playFoley('filmFlutter',audio.currentTime,196,.24)}
 if(h.state==='wind'){
  r.y=sandHeight(r.x,r.z);h.root.rotation.y=Math.atan2(-dx,-dz);
  if(dist>5.1&&dist-h.trainedRange>1){
   if(h===conductor.home){conductor.returned=false;conductor.memory.retreats=Math.min(2,conductor.memory.retreats+1);saveBasin()}
   skimState(h,'wait');
  }else if(h.clock>.88){
   const v=dist||1;h.ux=dx/v;h.uz=dz/v;h.touched=false;skimState(h,'glide');noise(.15,.035);
  }
 }
 if(h.state==='glide'){
  const step=6.7*dt,x=r.x+h.ux*step,z=r.z+h.uz*step;
  if(canWalk(x,z)){r.x=x;r.z=z}else skimState(h,'recoil');
  const contact=Math.hypot(p.x-r.x,p.z-r.z);
  if(h.state==='glide'&&!h.touched&&contact<1.03&&!ferry?.passenger){
   h.touched=true;
   if(guardIsSet(-h.ux,-h.uz)){
    shieldKick=1;flashShieldEdge();skimState(h,'recoil');if(audio)playFoley('rimKnock',audio.currentTime,222,.57);
   }else{
    // A runner skims past the boots. Its crossbar knocks the surveyor sideways.
    const side=(p.x-r.x)*h.uz-(p.z-r.z)*h.ux<0?-1:1;
    for(let i=0;i<4;i++){
     const nx=p.x+.17*h.uz*side,nz=p.z-.17*h.ux*side;
     if(!canWalk(nx,nz))break;p.x=nx;p.z=nz;
    }
    p.y=sandHeight(p.x,p.z);noise(.1,.032);
    if(bruiseFieldCondition()){
     retreatFieldCondition(r);skimState(h,'recoil');
    }
   }
  }
  if(h.clock>1.02)skimState(h,'recoil');
 }
 if(h.state==='recoil'){
  const hx=h.homeX-r.x,hz=h.homeZ-r.z,len=Math.hypot(hx,hz),step=Math.min(len,dt*2.7);
  if(len<.11)skimState(h,'wait');
  else{
   const x=r.x+step*hx/len,z=r.z+step*hz/len;
   if(canWalk(x,z)){r.x=x;r.z=z}
   else{h.homeX=r.x;h.homeZ=r.z;skimState(h,'wait')}
  }
 }
 if(h.state==='stun'&&h.clock>1.7)skimState(h,'recoil');
 const spread=h.state==='wind'?.19+.81*Math.min(1,h.clock/.8):h.state==='glide'?.91:h.state==='stun'?.03:.22;
 h.vanes.forEach((v,i)=>{v.rotation.z=(i?1:-1)*(spread+(h===conductor.home&&conductor.feint&&i===1?.29*conductor.feint.amount:0))});
 h.frame.rotation.x=h.state==='glide'?.07*Math.sin(h.clock*15):.035*Math.sin(elapsed*1.7);
 r.y=sandHeight(r.x,r.z);h.shadow.position.set(r.x,r.y+.012,r.z);
}
