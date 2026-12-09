'use strict';
let ferry=null, ferrySpeech=null;
const ferryBuffers={};
// Hand-scored formant speech. Frequencies, consonant noise and pitch contours
// are synthesized locally; there is no voice recording or external speech service.
const ferryPhones={
 m:[235,1020,2050,.72,0],a:[710,1210,2520,1,0],i:[385,2010,2770,.84,0],
 n:[280,1470,2360,.56,0],d:[430,1770,2850,.16,.55],dh:[360,1370,2580,.43,.38],
 uh:[505,1390,2490,.76,0],s:[550,2400,3950,0,.92],t:[540,1990,3240,0,.74],
 e:[545,1760,2570,.97,0],p:[470,1040,2210,0,.52],r:[390,1200,1610,.70,0],
 y:[310,2140,2900,.66,0],u:[345,825,2260,.93,0],ah:[705,1080,2450,1,0]
};
const ferryLines={
 // “Mind the step.”
 mind:[['m',.085,112],['a',.14,126],['i',.09,121],['n',.074,109],['d',.022,104],['',.043,103],
       ['dh',.042,108],['uh',.075,104],['',.032,102],['s',.13,105],['',.031,104],['t',.021,112],
       ['e',.184,119],['',.045,91],['p',.041,85]],
 // “There you are.”
 there:[['dh',.068,122],['e',.116,134],['r',.091,118],['',.034,115],['y',.055,119],
        ['u',.136,124],['',.030,112],['ah',.187,112],['r',.14,92]]
};
function ferrymanBuffer(line){
 const rate=12000,score=ferryLines[line],lead=line==='mind'?.455:.036;
 const samples=Math.ceil((lead+score.reduce((sum,p)=>sum+p[1],0)+.025)*rate);
 const b=audio.createBuffer(1,samples,rate),out=b.getChannelData(0);
 let seed=9461,fast=0,slow=0,phase=0,offset=Math.round(lead*rate);
 function noise(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2147483648-1}
 for(let i=0;i<offset;i++){
  const hiss=noise(),t=i/offset;fast+=(hiss-fast)*(.29+.32*t);slow+=(hiss-slow)*.075;
  out[i]=(fast-slow)*Math.sin(Math.PI*Math.min(1,t/.82))**1.4*(line==='mind'?.27:.07);
 }
 let lastVoice=ferryPhones[score[0][0]],lastPitch=score[0][2];
 const widths=[80,115,165],radii=widths.map(w=>Math.exp(-Math.PI*w/rate)),amplitudes=[1,.64,.34];
 const z1=[0,0,0],z2=[0,0,0];let noisePrev=0,max=.001;
 for(const [symbol,seconds,pitch] of score){
  const count=Math.round(seconds*rate),phone=ferryPhones[symbol];
  if(!phone){offset+=count;z1.fill(0);z2.fill(0);continue}
  for(let i=0;i<count;i++){
   const t=i/count,blend=Math.min(1,i/(rate*.026)),f0=lastPitch+(pitch-lastPitch)*t;
   phase=(phase+f0*(1+.006*Math.sin((offset+i)*.0023))/rate)%1;
   const raw=noise(),high=raw-noisePrev;noisePrev=raw;
   // A differentiated glottal flow provides excitation for the three vowel resonances.
   const pulse=phase<.58?Math.sin(2*Math.PI*phase/.58):0;
   const voiced=lastVoice[3]+(phone[3]-lastVoice[3])*blend;
   const drive=pulse*voiced+raw*phone[4]*.58;
   let sample=0;
   for(let k=0;k<3;k++){
    const f=lastVoice[k]+(phone[k]-lastVoice[k])*blend,r=radii[k];
    const v=(1-r)*drive+2*r*Math.cos(2*Math.PI*f/rate)*z1[k]-r*r*z2[k];
    z2[k]=z1[k];z1[k]=v;sample+=v*amplitudes[k];
   }
   const edge=Math.min(1,(i+1)/(rate*.004),(count-i)/(rate*.007));
   const amp=symbol==='m'||symbol==='n'?.55:1;
   const value=edge*amp*(sample+high*phone[4]*(symbol==='s'?.38:.18));
   out[offset+i]=value;max=Math.max(max,Math.abs(value));
  }
  lastVoice=phone;lastPitch=pitch;offset+=count;
 }
 for(let i=Math.round(lead*rate);i<out.length;i++)out[i]=out[i]*.72/max;
 return b;
}
function ferrySay(line,side=0){
 if(!audio||audio.state!=='running'||!soundOn||overlay)return false;
 ferryBuffers[line]??=ferrymanBuffer(line);
 if(ferrySpeech)ferrySpeech.stop();
 const source=audio.createBufferSource(),level=audio.createGain(),pan=audio.createStereoPanner();
 source.buffer=ferryBuffers[line];level.gain.value=.70;pan.pan.value=side;
 source.connect(level).connect(pan).connect(audioMaster);
 source.onended=()=>{source.disconnect();level.disconnect();pan.disconnect();if(ferrySpeech===source)ferrySpeech=null};
 ferrySpeech=source;source.start();return true;
}
function hailLanding(f,index){
 if(!ferrySay('mind',.22))return;
 f.hails[index]=true;
 if(evaluating)f.glance={index,t:0};
 window.evaluationHeard?.(index);
}
function updateLandingGlance(f,dt){
 if(f.entryFacing!==undefined){
  if(!keys.size){hero.rotation.y=f.entryFacing;rig.lastFacing=f.entryFacing}
  delete f.entryFacing;
 }
 const glance=f.glance;
 if(!glance)return;
 glance.t+=dt;
 if(glance.t>1.35||swing||guarding()||isPinned()){f.glance=null;return}
 const stop=f.docks[glance.index].stop,p=hero.position;
 const toward=Math.atan2(p.x-stop.x,p.z-stop.z);
 const ease=THREE.MathUtils.smoothstep(glance.t,.08,.34)*(1-THREE.MathUtils.smoothstep(glance.t,.85,1.35));
 const yaw=THREE.MathUtils.clamp(arcDelta(toward,hero.rotation.y),-.75,.75);
 rig.head.rotation.y=THREE.MathUtils.lerp(rig.head.rotation.y,yaw,ease*.90);
 rig.head.rotation.x-=ease*.095;
}
// A railway visible only by its carriage lights. Four narrow strips per pane
// let a small cyclic displacement break each reflection at the water surface.
function makeLakeSignal(frame,docks){
 const [first,last]=docks;
 const dx=last.x-first.x,dz=last.z-first.z,length=Math.hypot(dx,dz);
 const track=group((first.x+last.x)/2,.505,(first.z+last.z)/2,frame);
 track.rotation.y=Math.atan2(dx,dz);
 const signal=group(-9.8,0,0,track);
 box(0,.91,0,.19,2.6,.21,0x554e40,signal);
 box(0,1.68,0,.22,.32,.24,0xc2ae87,signal);
 const arm=group(0,2.12,0,signal);
 box(.56,0,0,1.26,.24,.10,0x974e38,arm);
 box(.89,0,0,.20,.25,.12,0xd2c6a0,arm);
 const postLocal=passagePoint(track,-9.8,0),postWorld=passagePoint(frame,postLocal.x,postLocal.z);
 solid(postWorld.x,postWorld.z,.22,.24);
 const points=[],colors=[],indices=[];
 function pane(x,z,width,depth,color){
  const i=points.length/3,c=new THREE.Color(color);
  for(const [a,b] of [[0,0],[0,1],[1,0],[1,1]]){
   points.push(x+a*width,0,z+b*depth);colors.push(c.r,c.g,c.b);
  }
  indices.push(i,i+1,i+2,i+2,i+1,i+3);
 }
 for(let coach=0;coach<3;coach++)for(let win=0;win<5;win++){
  if(coach===1&&win===2)continue; // one unlit compartment
  const x=coach*4+win*.67-5.8;
  for(let row=0;row<4;row++){
   const color=[0xc4ab70,0xf2d392,0xc1a576,0x738b7e][row];
   pane(x,row*.58,.43,row===3?.29:.51,color);
  }
 }
 const g=new THREE.BufferGeometry(),base=Float32Array.from(points);
 g.setAttribute('position',new THREE.Float32BufferAttribute(points,3).setUsage(THREE.DynamicDrawUsage));
 g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.setIndex(indices);
 const mat=new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,transparent:true,depthWrite:false});
 const windows=new THREE.Mesh(g,mat);windows.userData.temporary=true;windows.renderOrder=3;
 windows.visible=false;track.add(windows);
 return {arm,windows,base,trackLength:length};
}
function runLakeSignal(f,state,previous,near){
 const s=f.signal,t=state.t,enabled=f.memory.rides<2||f.memory.rides%4===0;
 const lift=enabled?THREE.MathUtils.smoothstep(t,.12,.22)*(1-THREE.MathUtils.smoothstep(t,.78,.88)):0;
 s.arm.rotation.z=-.98*(1-lift);
 if(enabled&&near<40&&previous.side===state.side&&previous.t<.18&&t>=.18)tone(712,.42,'sine');
 const lights=s.windows;
 lights.visible=lift>0&&t>.21&&t<.80;
 if(!lights.visible)return;
 const u=(t-.21)/.59,direction=state.side?-1:1;
 lights.position.x=(u-.5)*s.trackLength*.64*direction;
 lights.material.opacity=.83*THREE.MathUtils.smoothstep(u,0,.14)*(1-THREE.MathUtils.smoothstep(u,.84,1));
 const pos=lights.geometry.attributes.position,phase=Math.floor(elapsed*15)*.32;
 for(let i=0;i<pos.count;i++){
  const x=s.base[i*3],z=s.base[i*3+2];
  pos.setX(i,x+.12*Math.sin(z*4+phase+x*.18)+.05*Math.sin(phase*.5-z*7));
 }
 pos.needsUpdate=true;
}
function buildFerry(){
 const frame=lakeside.frame,boat=group(0,.48,0,frame);
 // Five pairs of chines leave a square working stern and a high, slender bow.
 const stations=[[-2.65,.15,.52],[-1.62,.84,.42],[.4,.99,.38],[1.76,.76,.44],[2.6,.24,.57]];
 const verts=[],tris=[],colors=[];
 for(const [z,w,h] of stations)for(const [x,y] of [[-w,h],[-w*.69,.02],[w*.69,.02],[w,h]]){
  verts.push(x,y,z);const tint=new THREE.Color(y===h?0x785541:0x493b33);colors.push(tint.r,tint.g,tint.b);
 }
 for(let i=0;i<4;i++)for(let j=0;j<3;j++){const a=i*4+j;tris.push(a,a+4,a+1,a+1,a+4,a+5)}
 tris.push(0,1,2,0,2,3,16,18,17,16,19,18);
 const hull=geo('ferry hull',()=>{const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.setIndex(tris);g.computeVertexNormals();return g});
 if(!materials.has('ferry wood'))materials.set('ferry wood',new THREE.MeshLambertMaterial({vertexColors:true,flatShading:true,side:THREE.DoubleSide}));
 boat.add(new THREE.Mesh(hull,materials.get('ferry wood')));
 for(let i=0;i<8;i++)box(0,.21,-1.82+i*.48,1.40-Math.abs(i-3.5)*.1,.09,.45,i%2?0x966f4d:0x866448,boat);
 for(const z of [-1.5,1.2])box(0,.49,z,1.45,.13,.34,0x897153,boat);
 const pilot=group(0,.47,1.43,boat),coat=0x455754;
 taper(pilot,0,.58,0,.30,.42,1.04,.81,coat,6);
 box(0,1.06,-.14,.55,.14,.35,0xa38559,pilot);
 rock(0,1.32,0,.245,.32,.22,0xb18262,pilot);rock(0,1.24,-.19,.17,.14,.065,0x867463,pilot);
 box(0,1.34,-.202,.093,.13,.07,0xc39670,pilot);
 taper(pilot,0,1.54,.01,.25,.31,.20,.92,0x514b3e,7);rock(0,1.49,-.08,.38,.065,.32,0x494739,pilot);
 const elbow=group(-.25,.97,0,pilot);
 box(-.15,-.17,-.015,.24,.48,.27,coat,elbow).rotation.z=-.56;
 box(-.28,-.28,-.19,.2,.19,.41,0xb38768,elbow);
 const pole=group(-.62,.87,1.12,boat);
 box(0,.16,0,.079,3.8,.085,0xb09463,pole);
 box(0,-1.64,0,.19,.52,.1,0x5f5040,pole);
 const docks=[[13,-8.4],[-10.6,-43.8]].map(([x,z],i)=>{
  const outward=new THREE.Vector2(x-3,z+27).normalize();
  const deck=group(x,0,z,frame);deck.rotation.y=Math.atan2(outward.x,outward.y);
  for(let k=0;k<6;k++)box(0,.53,k*.48-1.1,1.52,.14,.45,k%2?0x8a7758:0x796a53,deck);
  for(const side of [-1,1]){box(side*.82,.52,-.83,.16,1.31,.18,0x5e5745,deck);const post=passagePoint(frame,x+side*.82*Math.cos(deck.rotation.y)-.83*Math.sin(deck.rotation.y),z-side*.82*Math.sin(deck.rotation.y)-.83*Math.cos(deck.rotation.y));solid(post.x,post.z,.18,.18)}
  const reeds=[];
  for(let k=0;k<25;k++){
   const q=passagePoint(frame,x-outward.x*2.1+outward.y*(4+(k%6)*.41),z-outward.y*2.1-outward.x*(4+(k%6)*.41)+(k%4)*.37);
   reeds.push({...q,h:1.8+(k%5)*.29});
  }
  plantGrass(group(),reeds);
  const stop=passagePoint(frame,x+outward.x*.4,z+outward.y*.4);
  return {x:x-outward.x*1.8,z:z-outward.y*1.8,stop,outward,deck};
 });
 const memory=record.ferry??={met:false,side:0,rides:0};
 const side=memory.side===1?1:0;
 if(!Number.isFinite(memory.phase))memory.phase=side*ferryLeg;
 ferry={signal:makeLakeSignal(frame,docks),boat,pilot,elbow,pole,docks,memory,side,moving:false,passenger:false,reveal:memory.met?2:-1,crossTime:0,approach:0,away:0,saveIn:5,callTime:0,hails:[false,false]};
 boat.visible=memory.met;
 ferry.strokes=docks.map((from,i)=>ferryStrokeTimes(from,docks[1-i]));
 const state=ferryTimetable(memory.phase);
 ferry.side=state.side;ferry.moving=state.sailing;boat.position.set(docks[state.side].x,.48,docks[state.side].z);
 docks.forEach((d,i)=>target(d.stop.x,d.stop.z,()=>{
  if(!ferry.boat.visible||ferry.approach>=.2||ferry.passenger)return '';
  return !ferry.moving&&ferry.side===i?'E · Board ferry':'E · Call ferry';
 },()=>{
  if(ferry.approach>=.2||!ferry.boat.visible||ferry.passenger)return;
  if(ferry.side!==i||ferry.moving){
   if(!ferry.callTime){tone(405,.47,'triangle');ferry.callTime=1.5}
   return;
  }
  setSwordStowed(true);ferry.passenger=true;ferrySay('there',.12);
  if(memory.landing===undefined)memory.landing=i;
  saveBasin();
 },3));
}
// A complete lake watch is 26 active field seconds. Either landing gets the same five-second boarding stop.
const ferryDwell=5,ferryTravel=8,ferryLeg=ferryDwell+ferryTravel;
function ferryTimetable(phase){
 const lap=phase%(2*ferryLeg),side=lap>=ferryLeg?1:0,leg=lap-side*ferryLeg;
 return {side,leg,sailing:leg>=ferryDwell,t:Math.max(0,(leg-ferryDwell)/ferryTravel)};
}
const ferryPoleSide=-.62,ferryPoleAlong=1.12,ferryPoleReach=1.12;
function ferryCourse(from,to,t){
 const e=t*t*(3-2*t),dx=to.x-from.x,dz=to.z-from.z;
 return {x:from.x+dx*e+2.7*Math.sin(e*Math.PI),z:from.z+dz*e,
  yaw:Math.atan2(dx+2.7*Math.PI*Math.cos(e*Math.PI),dz)};
}
function ferryPolePoint(x,z,yaw){
 const localX=x+Math.cos(yaw)*ferryPoleSide+Math.sin(yaw)*ferryPoleAlong;
 const localZ=z-Math.sin(yaw)*ferryPoleSide+Math.cos(yaw)*ferryPoleAlong;
 return passagePoint(lakeside.frame,localX,localZ);
}
function ferryStrokeTimes(from,to){
 const times=[];
 function depthAt(t){
  const {x,z,yaw}=ferryCourse(from,to,t),point=ferryPolePoint(x,z,yaw);
  return .48-lakeBed(lakeDistance(point.x,point.z));
 }
 // Find the last reachable plant on departure and the first one on approach.
 // Schedule the strokes back from that edge so the last tap marks the drop.
 for(const end of [0,1]){
  if(depthAt(end)>ferryPoleReach)continue;
  let shallow=end,deep=.5;
  for(let i=0;i<17;i++){
   const mid=(shallow+deep)*.5;
   if(depthAt(mid)<=ferryPoleReach)shallow=mid;else deep=mid;
  }
  const edge=shallow*ferryTravel,sign=end?1:-1;
  for(let time=edge;time>=.20&&time<=ferryTravel-.17;time+=sign*.78){
   if(depthAt(time/ferryTravel)>.10)times.push(time);
  }
 }
 return times.sort((a,b)=>a-b);
}
function poseFerryPole(f,state,previous){
 const b=f.boat,time=state.t*ferryTravel,oldTime=previous.t*ferryTravel;
 let plant=0,drive=0;
 if(state.sailing){
  const point=ferryPolePoint(b.position.x,b.position.z,b.rotation.y);
  for(const strike of f.strokes[state.side]){
   const age=time-strike;
   const contact=blendAt(age,-.22,0)*(1-blendAt(age,.08,.32));
   if(contact>plant){plant=contact;drive=blendAt(age,0,.25)}
   if(oldTime<strike&&time>=strike&&previous.side===state.side)shorePoleSound(point);
  }
  const bed=lakeBed(lakeDistance(point.x,point.z));
  // Lift the shoe clear during the unpowered glide; the lakebed sets plant height.
  f.pole.position.y=THREE.MathUtils.lerp(1.16,bed-b.position.y+1.9,plant);
 }else f.pole.position.y=1.16;
 f.pole.rotation.x=THREE.MathUtils.lerp(1.05,-.06+.51*drive,plant);
 f.elbow.rotation.x=.36-.68*plant+.32*plant*drive-.55*Math.sin(f.callTime/1.5*Math.PI);
 f.pilot.rotation.x=.14*plant;
}
window.addEventListener('pagehide',()=>{if(ferry?.memory?.met)saveBasin()});
function updateFerry(dt){
 const f=ferry,p=hero.position,m=f.memory;
 updateLandingGlance(f,dt);
 const dist=f.docks.map(({stop})=>Math.hypot(p.x-stop.x,p.z-stop.z));
 if(!m.met&&f.reveal<0&&Math.min(...dist)<15){
  f.side=dist[1]<dist[0]?1:0;f.reveal=0;
  hailLanding(f,f.side);
 }
 if(f.reveal>=0&&f.reveal<2){
  f.reveal+=dt;
  if(f.reveal>=1.8){f.approach=1;m.met=true;m.side=f.side;m.phase=f.side*ferryLeg;f.boat.visible=true;saveBasin();f.reveal=2}
 }
 if(!m.met)return;
 f.approach=Math.max(0,f.approach-dt*.48);f.callTime=Math.max(0,f.callTime-dt);
 if(m.away&&m.landing!==undefined)f.docks[m.landing].deck.position.y=-.31;
 const previous=ferryTimetable(m.phase);
 m.phase=(m.phase+dt)%(2*ferryLeg);
 const state=ferryTimetable(m.phase);
 runLakeSignal(f,state,previous,Math.min(...dist));
 const arrival=previous.side!==state.side;
 f.side=m.side=state.side;f.moving=state.sailing;f.crossTime=Math.max(0,state.leg-ferryDwell);
 const from=f.docks[f.side],to=f.docks[1-f.side],t=state.t;
 // Only an incoming punt can call to a waiting passenger. Keep a full voice-length before docking.
 const landing=1-f.side;
 if(!f.passenger&&previous.side===state.side&&previous.t<.27&&t>=.27&&dist[landing]<15){
  const requested=window.evaluationNeedsHail?.(landing)??!f.hails[landing];
  const echoDue=m.away&&!m.echo&&m.landing===landing&&dist[landing]<5;
  if(requested&&!echoDue)hailLanding(f,landing);
 }
 const route=ferryCourse(from,to,t),b=f.boat;
 b.position.set(route.x+from.outward.y*5.7*f.approach,.46+.046*Math.sin(elapsed*1.8),route.z-from.outward.x*5.7*f.approach);
 const turn=state.sailing?1:Math.min(1,state.leg/2.1);
 b.rotation.y=route.yaw+Math.PI*(1-turn*turn*(3-2*turn));
 b.rotation.z=.017*Math.sin(elapsed*1.6);
 poseFerryPole(f,state,previous);
 if(audio&&arrival&&(f.passenger||dist[state.side]<10)){
  const gain=f.passenger?.27:.24*(1-blendAt(dist[state.side],2,10));
  playFoley('ferryTimber',audio.currentTime,174,gain,.16);
 }
 if(arrival&&f.passenger){
  p.set(from.stop.x,sandHeight(from.stop.x,from.stop.z),from.stop.z);m.rides++;f.away=0;f.passenger=false;
  window.evaluationCrossed?.(previous.side,state.side);
 }
 if(f.passenger){
  const local=passagePoint(b,0,-.73),q=passagePoint(lakeside.frame,local.x,local.z);
  p.set(q.x,b.position.y+.27,q.z);
 }
 if(m.rides&&!m.echo&&m.landing!==undefined&&!f.passenger){
  const d=dist[m.landing];
  if(d>20)f.away+=dt;
  if(f.away>12&&!m.away){m.away=true;saveBasin()}
  // The return call belongs to the timetable, independently of the pole strikes.
  const cue=previous.side===state.side&&previous.t<.55&&t>=.55&&1-state.side===m.landing;
  if(m.away&&cue&&d<5&&ferrySay('there',-.17)){m.echo=true;saveBasin()}
 }
 f.saveIn-=dt;
 if(arrival||f.saveIn<=0){saveBasin();f.saveIn=5}
}
