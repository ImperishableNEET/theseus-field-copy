'use strict';
let hopper=null;
function isPinned(){return false}
function createHopper(x,z){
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
function encounterGuardTarget(){
 return phase==='desert'&&hopper?.state!=='fallen'?hopper?.root.position:null;
}
function encounterSwordTarget(){
 const h=hopper;
 if(!h||phase!=='desert'||!['wind','wait','glide','stun'].includes(h.state))return null;
 const {x,y,z}=h.root.position;
 return {x,y:y+.62,z,radius:.60,hard:true,hit(){
  skimState(h,'stun');tone(264,.14,'triangle');noise(.07,.022);
 }};
}
function updateHopper(dt){
 const h=hopper;if(!h)return;
 const r=h.root.position,p=hero.position,dx=p.x-r.x,dz=p.z-r.z,dist=Math.hypot(dx,dz);
 h.clock+=dt;
 if(h.state==='wait'&&dist<4.35&&!conductor.feint&&!fieldConditionProtected()&&!ferry?.passenger){skimState(h,'wind');h.trainedRange=dist;tone(379,.28,'sine')}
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
    shieldKick=1;flashShieldEdge();skimState(h,'recoil');tone(651,.17,'triangle');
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
function combatHint(){
 if(!hopper||phase!=='desert')return '';
 return hopper.state==='wind'||hopper.state==='glide'?'Z · Face a runner   Hold F · Shield':'';
}
