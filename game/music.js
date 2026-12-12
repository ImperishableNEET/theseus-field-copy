const scoreProfiles={
 intake:{root:196,clock:.41,meter:8,voice:'bow',notes:[0,5,2,-2],steps:[0,3,5,7]},
 copper:{root:174.61,clock:.285,meter:8,voice:'wire'},
 frost:{root:174.61,clock:.39,meter:8,voice:'reed'},
 basalt:{root:164.81,clock:.32,meter:10,voice:'clinker'},
 orchard:{root:220,clock:.34,meter:6,voice:'tine'},
 sand:{root:196,clock:.30,meter:8,voice:'gut'},
 wood:{root:146.83,clock:.37,meter:7,voice:'reed'},
 chalk:{root:246.94,clock:.24,meter:9,voice:'glass'},
 needle:{root:164.81,clock:.27,meter:10,voice:'wire'},
 tidal:{root:146.83,clock:.39,meter:8,voice:'tine'},
 canopy:{root:196,clock:.37,meter:7,voice:'bow'},
 crypt:{root:98,clock:.46,meter:8,voice:'reed',notes:[0,-5,-2,3],steps:[1,3,4,7]},
 pyramid:{root:130.81,clock:.31,meter:9,voice:'glass',notes:[0,2,3,7],steps:[0,2,4,7]}
};
let windGain,windFilter,windPan,scoreBus,nextPulse=0,bar=0,stepInBar=0,scoreScene='',scoreHunt=0,scoreStride=0,lastMusicPoint;
const liftScoreProfile={root:196,clock:.255,meter:8};
/** @type {[number, string, number, number, number][]} */
const freightCall=[
 [0,'reed',0,.15,-.20],[.16,'reed',5,.115,-.20],[.45,'reed',4,.12,-.12],
 [.65,'wire',7,.13,.22],[1.15,'reed',0,.13,.09]
];
const liftWorkCues={
 pickup:[[0,'block',5,.12,-.09],[.075,'wire',17,.15,.12]],
 clear:[[0,'clinker',-12,.15,0],[.28,'tine',0,.125,-.16],[.52,'tine',5,.11,.17],[.86,'reed',0,.13,0]],
 departure:freightCall,
 keeper:freightCall.slice(0,3),
 carrier:freightCall.slice(3).map(([offset,...note])=>[offset-.65,...note])
};
const liftScoreVoices=new Map();
let liftVoiceScene='',yardHeard=false,liftYardCallTime=0,liftLocalBar=0;
const liftWorkSoundTime={};
const instrumentBank=new Map();
// Short, deliberately bandwidth-limited instrument samples. Synthesized voices use a 196 Hz root. Recorded pitches are measured at the playback sample rate.
const sampleRoots={pluck:523,bow:522.4};
const missingInstruments=new Set();
const scoreSampleBuffers=new WeakMap();
const scoreSampleLevels={reed:.64,bow:.90,pipe:.82,glass:.92,bronze:.64,clinker:1.10,heel:.88};
function recordedScoreSample(name,pitch){
 const zones=typeof fieldScoreSamples==='undefined'?null:fieldScoreSamples[name==='glassTone'?'glass':name];
 if(!zones?.length)return null;
 let zone=zones[0];
 for(const candidate of zones){
  if(Math.abs(Math.log(pitch/candidate[0]))<Math.abs(Math.log(pitch/zone[0])))zone=candidate;
 }
 let sample=scoreSampleBuffers.get(zone);
 if(!sample){
  const bytes=Uint8Array.from(atob(zone[1]),c=>c.charCodeAt(0));
  const pcm=window.fieldDecodePcm?.(bytes,'log8')??Float32Array.from(bytes,byte=>{
   const v=(byte<<24)>>24;
   return Math.sign(v)*Math.expm1(Math.abs(v)/127*Math.log(256))/255;
  });
  sample=audio.createBuffer(1,pcm.length,16000);
  sample.copyToChannel(pcm,0);
  scoreSampleBuffers.set(zone,sample);
 }
 return {sample,root:zone[0],level:scoreSampleLevels[name]??1};
}
function instrumentSample(name){
 if(instrumentBank.has(name))return instrumentBank.get(name);
 if(name==='glassTone')return instrumentSample('glass');
 const packed=fieldSamples[name];
 if(packed&&name!=='glass'){
  const bytes=atob(packed),sample=audio.createBuffer(1,bytes.length,16000),out=sample.getChannelData(0);
  if(window.fieldDecodePcm)out.set(window.fieldDecodePcm(Uint8Array.from(bytes,c=>c.charCodeAt(0)),'log8'));
  else for(let i=0;i<bytes.length;i++){
   const v=(bytes.charCodeAt(i)<<24)>>24;
   out[i]=Math.sign(v)*Math.expm1(Math.abs(v)/127*Math.log(256))/255;
  }
  instrumentBank.set(name,sample);return sample;
 }
 const rate=16000,length={swish:.17,gut:.67,reed:1.10,glass:1.58,bronze:1.16,heel:.15,breath:.22,clinker:.69,tine:1.53,husk:.23,wire:.47,block:.14,thunder:5.4}[name];
 if(!Number.isFinite(length)||length<=0){
  if(!missingInstruments.has(name)){
   missingInstruments.add(name);
   console.warn('Skipping unknown instrument',name);
  }
  return null;
 }
 const sample=audio.createBuffer(1,Math.ceil(length*rate),rate),out=sample.getChannelData(0);
 let random=123456,previous=0,low=0,high=0,sub=0;
 for(let i=0;i<out.length;i++){
  const t=i/rate,a=t*196*Math.PI*2;
  random=(Math.imul(random,1664525)+1013904223)>>>0;
  const hiss=random/2147483648-1;
  let v;
  switch(name){
   case 'swish':{
    const phase=t/length,envelope=Math.sin(Math.PI*phase**.65)**2;
    low+=(.24+.44*envelope)*(hiss-low);
    high+=.15*(low-high);
    v=(low-high)*envelope;break;
   }
   case 'clinker':v=(Math.sin(a)+.48*Math.sin(1.51*a)*Math.exp(-12*t)+.44*Math.sin(3.87*a)*Math.exp(-20*t))*Math.exp(-6*t)+.42*hiss*Math.exp(-80*t);break;
   case 'tine':v=(Math.sin(a)+.32*Math.sin(a*2.014+.13*Math.sin(27*t))+.23*Math.sin(a*5.41)*Math.exp(-13*t))*Math.exp(-2.8*t);break;
   case 'wire':v=(Math.sin(a)+.58*Math.sin(2.006*a)*Math.exp(-7*t)+.34*Math.sin(4.05*a)*Math.exp(-17*t))*Math.exp(-8*t);break;
   case 'block':v=(Math.sin(1.18*a)+.57*Math.sin(2.64*a)+.25*hiss*Math.exp(-85*t))*Math.exp(-31*t);break;
   case 'husk':v=(hiss-previous)*(.7*Math.exp(-54*t)+.42*Math.exp(-(((t-.076)/.019)**2)));break;
   case 'gut':v=(Math.sin(a)+.48*Math.sin(2*a)*Math.exp(-9*t)+.33*Math.sin(3.02*a)*Math.exp(-13*t)+.3*hiss*Math.exp(-130*t))*Math.exp(-7*t);break;
   case 'reed':v=(Math.sin(a+.13*Math.sin(t*30))+.31*Math.sin(3*a)+.13*Math.sin(5*a)+.045*hiss)*(1-Math.exp(-11*t))*Math.exp(-2.9*t);break;
   case 'bronze':v=(Math.sin(a)+.52*Math.sin(2.71*a)*Math.exp(-3*t)+.34*Math.sin(4.13*a)*Math.exp(-9*t))*Math.exp(-4*t);break;
   case 'glass':v=(Math.sin(a)+.35*Math.sin(2.008*a)+.16*Math.sin(3.6*a)*Math.exp(-7*t))*Math.exp(-3.2*t);break;
   case 'heel':v=(Math.sin(t*340+2.2*(1-Math.exp(-90*t)))+.45*hiss*Math.exp(-60*t))*Math.exp(-33*t);break;
   case 'breath':v=(hiss-previous)*.65*Math.exp(-17*t);break;
   case 'thunder':{
    low+=.067*(hiss-low);
    high+=.27*(hiss-high);
    sub+=.013*(hiss-sub);
    const crack=(1-Math.exp(-180*t))*Math.exp(-15*t);
    const roll=(1-Math.exp(-13*t))*(
     .67*Math.exp(-1.16*t)+.72*Math.exp(-(((t-.47)/.29)**2))+
     .45*Math.exp(-(((t-1.36)/.51)**2))+.25*Math.exp(-(((t-2.44)/.78)**2)));
    const rumble=4.2*sub+2.4*(low-sub)+.55*(high-low);
    v=(.66*high+.21*hiss)*crack+rumble*roll*Math.min(1,(length-t)*1.5);
    break;
   }
  }
  previous=hiss;
  out[i]=Math.max(-1,Math.min(1,v*.55))*Math.min(1,i/28,(out.length-1-i)/96);
 }
 instrumentBank.set(name,sample);return sample;
}
function playStem(name,time,pitch,gain,pan=0,voices=null,bus=scoreBus,spatial=null){
 if(gain<.001||(voices&&voices.size>=9))return;
 const recording=bus===scoreBus?recordedScoreSample(name,pitch):null;
 const sample=recording?.sample??instrumentSample(name);if(!sample)return;
 const source=audio.createBufferSource(),level=audio.createGain();
 source.buffer=sample;source.playbackRate.value=pitch/(recording?.root??sampleRoots[name]??196);
 gain*=recording?.level??1;
 level.gain.value=gain;source.connect(level);
 const position=spatial?fieldPointVoice(level,bus):fieldPanVoice(level,bus);
 position.set(spatial??{pan},true);
 const dispose=(ended=false)=>{
  source.disconnect();voices?.delete(source);
  if(ended)position.finish();
  else position.disconnect();
 };
 voices?.set(source,dispose);
 source.onended=()=>dispose(true);
 source.start(time);
 if(bus===scoreBus&&['bow','pluck','reed','glass','glassTone'].includes(name)){
  // Downward transposition also lengthens the recording. Release before it masks the next phrase.
  const hold=name==='bow'?.49:name==='reed'?.42:name==='pluck'?.27:.48;
  const tail=name==='bow'?.23:.16;
  level.gain.setValueAtTime(gain,time+hold);
  level.gain.exponentialRampToValueAtTime(.00001,time+hold+tail);
  source.stop(time+hold+tail+.01);
 }
}
let foleyRoomBus=null,fieldReflectionProfile=null;
let fieldAcousticProbe=null;
const acousticAxes=[[1,0],[.7071,.7071],[0,1],[-.7071,.7071]];

function canyonEnclosure(x,z){
 const ground=sandHeight(x,z);
 const walls=acousticAxes.map(([dx,dz])=>[-1,1].map(side=>{
  let rise=0;
  for(const radius of [9,18,30])
   rise=Math.max(rise,sandHeight(x+side*dx*radius,z+side*dz*radius)-ground);
  return rise;
 }));
 let enclosure=0;
 for(let i=0;i<walls.length;i++){
  const across=Math.min(...walls[i]);
  const along=Math.min(...walls[(i+2)%walls.length]);
  enclosure=Math.max(enclosure,across-along*.8);
 }
 return enclosure;
}

function fieldReflectionPlace(){
 const {x,z}=hero.position;
 if(phase==='pyramid'||phase==='intake')return 'cave';
 if(phase==='lift')return 'room';
 if(phase==='regionalInterior'){
  const room=regionalRoom;
  if(room?.throughRoad)return Math.abs(z)>9.5?'room':'cave';
  if(room?.building||room?.annex)return 'room';
  const cell=regionalInteriorCell(x,z);
  return room?.style==='kiln'||room?.style==='water'&&cell?.kind==='lower'?'cave':'room';
 }
 if(phase!=='desert'||ferry?.passenger)return 'open';
 const prior=fieldAcousticProbe;
 if(prior?.world===world&&(elapsed<prior.next||Math.hypot(x-prior.x,z-prior.z)<1.6))return prior.profile;
 // Opposing walls and an escape along the valley distinguish a cut from a hillside.
 const enclosure=canyonEnclosure(x,z),threshold=prior?.world===world&&prior.profile==='canyon'?2.35:3.15;
 const profile=enclosure>=threshold?'canyon':'open';
 fieldAcousticProbe={world,x,z,profile,next:elapsed+.22};
 return profile;
}

function syncFieldReflections(){
 if(!window.fieldRoomProfile||!hero)return;
 const profile=fieldReflectionPlace();
 if(profile!==fieldReflectionProfile){
  fieldReflectionProfile=profile;
  window.fieldRoomProfile(profile);
 }
}

function fieldFoleyBus(){
 if(!foleyRoomBus)foleyRoomBus=window.fieldRoomBus?.(audio,audioMaster)??audioMaster;
 syncFieldReflections();
 return foleyRoomBus;
}

function fieldPanVoice(source,bus){
 const panner=audio.createStereoPanner();
 source.connect(panner).connect(bus);
 const disconnect=()=>{
  source.disconnect(panner);panner.disconnect();
 };
 return {
  set({pan},immediate=false){
   if(immediate)panner.pan.value=pan;
   else panner.pan.setTargetAtTime(pan,audio.currentTime,.12);
  },
  disconnect,finish:disconnect
 };
}

function fieldPointVoice(source,bus=audioMaster){
 return window.fieldSpatialVoice?.(audio,source,bus)??fieldPanVoice(source,bus);
}

function fieldPointPan(x,z,limit=.85){
 const p=hero.position,dx=x-p.x,dz=z-p.z,view=camera.matrixWorld.elements;
 return THREE.MathUtils.clamp((dx*view[0]+dz*view[2])/(Math.hypot(dx,dz)+1),-limit,limit);
}

// Trace between ear height and the emitter. Terrain is the rendered ground,
// including washed-out cuts. Large solid footprints also shadow cart sounds.
function fieldSoundPath(point,solids){
 const p=hero.position,dx=point.x-p.x,dz=point.z-p.z,range=Math.hypot(dx,dz);
 const ear=p.y+1.34,steps=Math.min(12,Math.max(3,Math.ceil(range/.8)));
 const nearby=solids?obstacles.filter(body=>{
  if(body.w<1.25&&body.d<1.25)return false;
  const radius=Math.hypot(body.w,body.d)*.5;
  return body.x+radius>Math.min(p.x,point.x)&&body.x-radius<Math.max(p.x,point.x)&&
   body.z+radius>Math.min(p.z,point.z)&&body.z-radius<Math.max(p.z,point.z);
 }):[];
 let cover=0,edge=null;
 for(let i=1;i<steps;i++){
  const t=i/steps,x=p.x+t*dx,z=p.z+t*dz;
  const ray=ear+t*(point.y-ear);
  const ground=sandHeight(x,z);
  let top=ground;
  for(const body of nearby){
   if(bodyContains(body,x,z,0))top=Math.max(top,body.horseJumpTop??ground+1.8);
  }
  const rise=top-ray;
  if(rise>cover){cover=rise;edge={x,z};}
 }
 return {range,cover:blendAt(cover,.06,1.65),edge};
}

function fieldSoundReflection(point,path){
 const p=hero.position,dx=point.x-p.x,dz=point.z-p.z,range=path.range;
 if(range<1)return null;
 // Listen for a bank alongside the direct ray and pan from that bank.
 // At a blocked corner the nearest face supplies a quieter, shorter return.
 const origin=path.edge??{x:p.x+dx*.48,z:p.z+dz*.48};
 const local=sandHeight(origin.x,origin.z);
 let best=null;
 for(const side of [-2.1,2.1,-4.2,4.2]){
  const x=origin.x-side*dz/range,z=origin.z+side*dx/range;
  const wall=sandHeight(x,z);
  const length=Math.hypot(x-point.x,z-point.z)+Math.hypot(x-p.x,z-p.z);
  const send=.22*blendAt(wall-local,.55,2.7)*(1-blendAt(length,10,35));
  if(send>(best?.send??.007))best={x,z,send,delay:.012+Math.max(0,length-range)/48};
 }
 if(!best&&path.edge)best={...path.edge,send:.08*path.cover,delay:.028};
 return best;
}

const cartAcousticProbes=new WeakMap();
function fieldCartAcoustics(cart,position){
 const point={x:position.x,y:position.y+.52,z:position.z};
 let probe=cartAcousticProbes.get(cart);
 if(!probe||probe.world!==world||elapsed>=probe.next){
  const path=fieldSoundPath(point,true);
  probe={world,next:elapsed+.115,cover:path.cover,reflection:fieldSoundReflection(point,path)};
  cartAcousticProbes.set(cart,probe);
 }
 const {cover,reflection}=probe,pan=fieldPointPan(point.x,point.z);
 return {
  gain:1-.74*cover,pan,brightness:1-.89*cover,
  send:reflection?.send??0,reflectionPan:reflection?fieldPointPan(reflection.x,reflection.z):pan,
  reflectionDelay:reflection?.delay??.02,reflectionBrightness:.43
 };
}

function playFieldCartFoley(name,time,pitch,gain,acoustics){
 if(audio?.state==='running'&&soundOn&&!overlay)
  playStem(name,time,pitch,gain*acoustics.gain,acoustics.pan,null,
   window.fieldSpatialVoice?audioMaster:fieldFoleyBus(),acoustics);
}

function playFoley(name,time,pitch,gain,pan=0,bus=null){
 if(audio?.state==='running'&&soundOn&&!overlay)
  playStem(name,time,pitch,gain,pan,null,bus??fieldFoleyBus());
}
function playFieldThunder(strength,pan=0){
 if(audio?.state!=='running')return;
 const near=Math.max(0,Math.min(1,strength));
 const direction=Math.max(-1,Math.min(1,pan));
 playFoley('thunder',audio.currentTime,196*(.75+.27*near),.70*near,direction,audioMaster);
}
let waterVoice=null;
function waterBed(gain,rate,acoustics){
 if(!waterVoice&&gain>.0005){
  const source=audio.createBufferSource(),level=audio.createGain();
  source.buffer=instrumentSample('water');source.loop=true;level.gain.value=0;
  source.connect(level);
  const position=fieldPointVoice(level);
  position.set(acoustics,true);source.start();
  waterVoice={source,level,position};
 }
 if(!waterVoice)return;
 const now=audio.currentTime;
 waterVoice.level.gain.setTargetAtTime(gain,now,.10);
 waterVoice.source.playbackRate.setTargetAtTime(rate,now,.18);
 waterVoice.position.set(acoustics);
}
// Sparse room responses leave space for the boot contacts and for still machinery.
const regionalInteriorPhrases={
 water:{work:'gate',period:13.4,notes:[[0,'glass',146.83,.058,-.28],[.72,'glass',196,.04,.20],[4.5,'bronze',98,.038,.31]]},
 kiln:{work:'kiln',period:17.2,notes:[[0,'clinker',97.99,.082,-.19],[.32,'clinker',146.83,.04,.17],[6.1,'gut',82.41,.048,-.08]]},
 observatory:{work:'align',period:19.1,notes:[[0,'tine',261.63,.063,.28],[1.45,'tine',369.99,.045,-.21],[2.1,'reed',146.83,.048,.06]]}
};
const regionalWorkCues={
 gate:[[0,'chain',179,.23,-.22],[.19,'block',127,.14,-.12],[.30,'water',184,.084,.20]],
 kiln:[[0,'clinker',110,.20,-.16],[.16,'block',156,.15,.21],[.34,'bronze',82.41,.071,.05]],
 align:[[0,'wire',196,.15,-.15],[.18,'tine',293.66,.13,.23],[.49,'glass',392,.065,.16]],
 complete:[[0,'block',141,.18,-.10],[.12,'chain',205,.13,.06],[.27,'clinker',130.81,.095,-.07]]
};
const regionalSoundVoices=new Map();
let regionalVoiceRoom=null,regionalPhraseTime=0,regionalGearTime=0,regionalCueTime=0;
function resetRegionalSound(room){
 for(const [source,dispose] of regionalSoundVoices){
  source.onended=null;
  source.stop();
  dispose();
 }
 regionalVoiceRoom=room;
 regionalPhraseTime=audio.currentTime+1.3;
 regionalGearTime=0;
 regionalCueTime=0;
}
function regionalStem(name,time,pitch,gain,pan,bus=scoreBus){
 playStem(name,time,pitch,gain,pan,regionalSoundVoices,bus);
}
function regionalInteriorWorkSound(kind){
 if(phase!=='regionalInterior'||audio?.state!=='running'||!soundOn||overlay||!Object.hasOwn(regionalWorkCues,kind))return;
 if(regionalVoiceRoom!==regionalRoom)resetRegionalSound(regionalRoom);
 const now=audio.currentTime;
 if(now<regionalCueTime)return;
 regionalCueTime=now+.65;
 for(const [offset,name,pitch,gain,pan] of regionalWorkCues[kind])
  regionalStem(name,now+offset,pitch,gain,pan,fieldFoleyBus());
}
function regionalWaterLoad(room){
 return Math.max(0,Math.min(1,(room.level??0)/.60));
}
function updateRegionalSound(room){
 if(regionalVoiceRoom!==room)resetRegionalSound(room);
 if(!room)return;
 const now=audio.currentTime,phrase=regionalInteriorPhrases[room.style];
 if(!phrase)return;
 if(room.moving){
  if(now>=regionalGearTime&&now>=regionalCueTime){
   const [,name,pitch,gain,pan]=regionalWorkCues[phrase.work][0];
   regionalStem(name,now,pitch*.78,gain*.29,pan,fieldFoleyBus());
   regionalGearTime=now+.86;
  }
  regionalPhraseTime=Math.max(regionalPhraseTime,now+1.2);
  return;
 }
 if(now<regionalPhraseTime||now<regionalCueTime)return;
 const load=room.style==='water'?regionalWaterLoad(room):0;
 for(const [offset,name,pitch,gain,pan] of phrase.notes)
  regionalStem(name,now+offset,pitch*(1-.19*load),gain*(1-.24*load),pan);
 regionalPhraseTime=now+phrase.period;
}

let outdoorWaterProbe=null;
function nearbyOutdoorWater(p){
 if(outdoorWaterProbe?.world===world&&elapsed<outdoorWaterProbe.next)return outdoorWaterProbe.voice;
 let voice=runningWaterNear(p.x,p.z);
 for(const candidate of [throughRoadWaterVoice(p.x,p.z),springFallWaterVoice(p.x,p.z)]){
  if(!candidate)continue;
  const point={x:p.x+candidate.dx,z:p.z+candidate.dz};
  point.y=sandHeight(point.x,point.z)+.25;
  const path=fieldSoundPath(point,false);
  const gain=candidate.gain*(1-.68*path.cover);
  if(gain>(voice?.gain??0))
   voice={...candidate,...point,gain,brightness:1-.76*path.cover,reflection:fieldSoundReflection(point,path)};
 }
 outdoorWaterProbe={world,next:elapsed+.14,voice};
 return voice;
}

function waterPerspective(active,outside,wind){
 let gain=0,rate=.85,pan=0,brightness=1,reflection=null;
 if(active&&phase==='intake'){
  gain=record.intakeDrained?.025:.13;rate=record.intakeDrained?.73:1.05;pan=-.18;
 }else if(active&&phase==='regionalInterior'&&regionalRoom?.style==='water'){
  const load=regionalWaterLoad(regionalRoom);
  const runoff=Math.max(0,Math.min(1,regionalRoom.runoff??load));
  gain=.012+.051*load+.039*runoff;
  rate=.72+.18*load+.25*runoff;
  pan=-.23;
 }else if(active&&phase==='regionalInterior'&&regionalRoom?.throughRoad){
  gain=.011+.054*(regionalRoom.seep??0);rate=.88+.28*(regionalRoom.seep??0);pan=-.24;
 }else if(active&&outside){
  const p=hero.position;
  const shore=1-blendAt(Math.abs(lakeDistance(p.x,p.z)-.90),.12,.54);
  gain=shore*.062;
  if(wind&&shore>.01){
   const chop=blendAt(wind.speed+wind.gust*.40,2,10);
   gain*=.90+.43*chop;
   rate+=.19*chop;
  }
  if(quarryWorks?.root.parent===world){
   const d=((p.x-13)*46+(p.z-21)*14)/quarryRun;
   const at=quarryRailPoint(Math.max(7,Math.min(42,d)),-6-quarryWorks.draw*2.7);
   const dx=at.x-p.x,dz=at.z-p.z,range=Math.hypot(dx,dz);
   const race=(1-blendAt(range,1,10))*(.105-.025*quarryWorks.draw);
   if(race>gain){
    gain=race;rate=1.04+.23*quarryWorks.draw;
    pan=THREE.MathUtils.clamp((dx*camera.matrixWorld.elements[0]+dz*camera.matrixWorld.elements[2])/(range+1),-.75,.75);
   }
  }
  const river=nearbyOutdoorWater(p);
  if(river&&river.gain>gain){
   gain=river.gain;rate=river.rate;
   pan=fieldPointPan(river.x,river.z,.75);
   brightness=river.brightness;
   reflection=river.reflection;
  }
  const flats=frontierWeight(frontierLand(p.x,p.z),'tidal');
  if(flats>.37){
   const creek=frontierTidalCreek(p.x,p.z),stage=frontierTideLevel(p.x,p.z,record.fieldMinutes);
   const wash=(1-blendAt(creek.distance,creek.width,creek.width+8))*flats*(.017+.021*blendAt(stage,-.47,.12));
   if(wash>gain){gain=wash;rate=.65+.28*blendAt(stage,-.5,.2);pan=0;brightness=1;reflection=null}
  }
  if(ferrySpeech||(conductor&&conductor.clock<conductor.listenUntil))gain*=.4;
 }
 waterBed(gain,rate,{
  pan,brightness,send:reflection?.send??0,reflectionPan:reflection?fieldPointPan(reflection.x,reflection.z):pan,
  reflectionDelay:reflection?.delay??.02,reflectionBrightness:.50
 });
}
function liftStem(name,time,pitch,gain,pan){
 playStem(name,time,pitch,gain,pan,liftScoreVoices);
}
function clearLiftVoices(){
 for(const [source,dispose] of liftScoreVoices){
  source.onended=null;
  source.stop();
  dispose();
 }
}
function liftSequence(notes,time,strength=1,transposition=0){
 for(const [offset,voice,degree,level,pan] of notes)
  liftStem(voice,time+offset,196*2**((degree+transposition)/12),level*strength,pan);
}
function liftWorkSound(kind){
 if(!audio||audio.state!=='running'||!scoreBus||!soundOn||overlay
    ||(phase!=='desert'&&phase!=='lift')||!(Object.hasOwn(liftWorkCues,kind)||['gate','crank','arrival'].includes(kind)))return;
 if(liftVoiceScene!==phase){
  clearLiftVoices();
  liftVoiceScene=phase;
 }
 const now=audio.currentTime;
 if(now<(liftWorkSoundTime[kind]??0))return;
 liftWorkSoundTime[kind]=now+(kind==='departure'?4:.75);
 if(kind==='departure'||kind==='clear')clearLiftVoices();
 // The ratchet catches before the timber takes the load.
 if(kind==='gate'||kind==='crank'){
  if(kind==='gate'){playFoley('gateShut',now,188,.43,-.09);return}
  playFoley('chain',now,kind==='gate'?166:215,.28,-.12);
  playFoley('block',now+(kind==='gate'?.24:.11),kind==='gate'?128:202,.23,.05);
  return;
 }
 if(kind==='arrival'){
  playFoley('drum',now,145,.26,.16);
  playFoley('chain',now+.065,181,.13,.13);
  return;
 }
 if(phase==='desert')liftYardCallTime=now+(kind==='departure'?20:8);
 liftSequence(liftWorkCues[kind],now+.018);
}
function liftYardScore(x,z,time,quiet){
 if(typeof inlandRoad==='undefined'||inlandRoad?.parent!==world){yardHeard=false;return}
 const distance=Math.hypot(x-inlandLift.x,z-inlandLift.z-4);
 if(distance>26)yardHeard=false;
 if(distance>19||yardHeard||quiet||time<liftYardCallTime)return;
 yardHeard=true;
 const gain=(1-distance/27)*.70;
 const answer=record.liftFreightDelivered||record.headraceDrawn;
 if(answer){
  liftStem('pluck',time,196,gain*.19,-.24);
  liftStem('pluck',time+.38,261.63,gain*.14,-.19);
  liftStem('drum',time+.78,147,gain*.10,.23);
 }else liftSequence(freightCall,time,gain);
 liftYardCallTime=time+(record.liftFreightDelivered?24:19);
}
function liftInteriorScore(step,time){
 const moving=typeof liftRoom!=='undefined'&&liftRoom&&Math.abs(liftRoom.goal-liftRoom.height)>.03;
 const creature=typeof liftCreature==='undefined'?null:liftCreature;
 const watching=creature&&creature.state!=='spent'&&!record.liftCleared;
 const close=watching&&hero.position.y>2.2;
 const active=close&&['wind','charge','caged'].includes(creature.state);
 const barType=liftLocalBar%4;
 if(moving){
  if(step===0||step===1||step===3||step===5)
   liftStem(step===3?'clinker':'block',time,step===3?104:186-step*6,.11,.21);
  return;
 }
 if(active){
  if(step===0||step===4)liftStem('clinker',time,step===4?104:98,.11,.14);
  if(step===2)liftStem('wire',time,138.59,.088,-.14);
  return;
 }
 if(barType===3)return;
 if(step===0&&barType===0)liftStem('gut',time,98,.09,-.14);
 if(step===3&&barType===0)liftStem('wire',time,close?138.59:130.81,.083,.25);
 if(step===5&&barType===0)liftStem('block',time,161,.07,.28);
 if(step===1&&barType===1)liftStem('block',time,183,.065,.22);
 if(step===6&&barType===2)liftStem('clinker',time,watching?123.47:146.83,.079,.02);
}
function plainOpenness(x,z){
 // Each approach has an acoustic apron. At walking speed the tune fills in over several bars.
 let distance=Math.min(Math.hypot(x-peak.x,z-peak.z),Math.hypot(x-cryptMouth.x,z-cryptMouth.z),Math.hypot(x+5,z-7));
 for(const s of sites)distance=Math.min(distance,Math.hypot(x-s.x,z-s.z));
 for(const {site} of loadedTiles.values())if(site)distance=Math.min(distance,Math.hypot(x-site.x,z-site.z));
 return blendAt(distance,14,42)*blendAt(lakeDistance(x,z),1.15,1.8);
}
// One field air with a held fifth, a short pickup, and a low answering cadence.
// Both performances read the same onset, scale degree, length and ornament.
const saltAir=[
 [0,0,2.6],[3,2,.8],[4,7,3.1],[8,9,1.5],[10,7,.8],[11,4,2.6],
 [15,2,.7],[16,0,2.6],[19,2,.8],[20,7,1.6],[22,12,2.5],
 [25,9,1.6],[27,4,.8],[28,2,1.1],[30,0,3.3]
];
let airTake=null,airStep=0,echoClock=0,lastAirTime=null,organVoice=null;
// At 196 Hz both splice points fall on full pipe cycles. A small pressure dip just
// before the splice is left in the take, so a held note catches in the same place.
const pipeLoop={start:.25,end:.5};
function pipeSample(){
 if(instrumentBank.has('pipe'))return instrumentBank.get('pipe');
 const rate=16000,sample=audio.createBuffer(1,rate*.55,rate),wave=sample.getChannelData(0);
 for(let i=0;i<wave.length;i++){
  const t=i/rate,c=t<pipeLoop.start?t:pipeLoop.start+(t-pipeLoop.start)%(pipeLoop.end-pipeLoop.start);
  const pinch=Math.exp(-(((c-.479)/.010)**2));
  const phase=2*Math.PI*196*c+.33*pinch;
  const fundamental=Math.sin(phase),octave=Math.sin(2*phase+.08),twelfth=Math.sin(3*phase+.13);
  const attack=1-Math.exp(-t*75);
  wave[i]=attack*(1-.31*pinch)*(.54*fundamental+.21*octave+.095*twelfth+.038*Math.sin(4*phase));
 }
 instrumentBank.set('pipe',sample);return sample;
}
function playPipe(time,frequency,hold,volume,panValue,submerged=false,mechanical=false){
 const source=audio.createBufferSource(),level=audio.createGain(),pan=audio.createStereoPanner();
 const recording=mechanical?null:recordedScoreSample('pipe',frequency);
 source.buffer=recording?.sample??pipeSample();
 if(!recording){source.loop=true;source.loopStart=pipeLoop.start;source.loopEnd=pipeLoop.end}
 source.playbackRate.value=frequency/(recording?.root??196);pan.pan.value=panValue;
 volume*=recording?.level??1;
 const filter=audio.createBiquadFilter();filter.type='lowpass';filter.frequency.value=submerged?560:4800;filter.Q.value=submerged?.82:.65;
 const release=submerged?.27:.15;
 level.gain.setValueAtTime(.00001,time);level.gain.linearRampToValueAtTime(volume,time+.034);
 level.gain.setValueAtTime(volume,time+hold);level.gain.exponentialRampToValueAtTime(.00001,time+hold+release);
 source.connect(filter).connect(level).connect(pan).connect(scoreBus);
 source.start(time);source.stop(time+hold+release+.015);
 source.onended=()=>{for(const node of [source,filter,level,pan])node.disconnect();if(organVoice===level)organVoice=null};
 return level;
}
function airNote(time,degree,beats,submerged){
 const root=submerged?146.83:293.66;
 playPipe(time,root*2**(degree/12),beats*(submerged?.315:.30),submerged?.19:.22,submerged?.28:-.08,submerged);
}
function fieldAir(active,open,shore,quiet){
 const now=audio.currentTime;
 const dt=lastAirTime===null?0:Math.max(0,Math.min(.6,now-lastAirTime));lastAirTime=now;
 if(!active){airTake=null;return false}
 const memory=record.air??={heard:false,echo:false,ready:false};
 if(memory.heard&&!memory.ready&&((echoClock+=dt)>=90)){memory.ready=true;saveBasin()}
 if(airTake==='water'&&shore<.03||airTake==='field'&&latitude(hero.position.x,hero.position.z)>365||quiet){airTake=null;return false}
 if(!airTake){
  if(!memory.heard&&open>.38)airTake='field';
  else if(memory.heard&&memory.ready&&!memory.echo&&shore>.35)airTake='water';
  else return false;
  airStep=airTake==='water'?19:0;
 }
 const water=airTake==='water',note=saltAir.find(([step])=>step===airStep);
 if(note)airNote(nextPulse,note[1],note[2],water);
 if(++airStep>=35){
  if(water)memory.echo=true;else{memory.heard=true;echoClock=0}
  saveBasin();airTake=null;
 }
 return water?'water':'field';
}
function soundOrganPipe(site){
 if(!audio||!soundOn||!scoreBus)return;
 // Facing the rack, read the actual casting under the surveyor's hand.
 const dx=hero.position.x-site.x,dz=hero.position.z-site.z;
 const local=(dx*Math.cos(site.angle)-dz*Math.sin(site.angle))/site.scale;
 const index=Math.max(0,Math.min(site.count,Math.round(local/1.35+site.count*.5)));
 const height=2+(index*3%7),frequency=740/(.9+height*.36);
 const now=audio.currentTime,hold=height===2?2.95:1.65;
 if(organVoice){
  const gain=organVoice.gain;
  if(gain.cancelAndHoldAtTime)gain.cancelAndHoldAtTime(now);
  else{const current=gain.value;gain.cancelScheduledValues(now);gain.setValueAtTime(current,now)}
  gain.setTargetAtTime(.00001,now,.028);
 }
 const panValue=.45*(index/site.count-.5);
 organVoice=playPipe(now,frequency,hold,.21,panValue,false,true);
 const breath=audio.createBufferSource(),lip=audio.createBiquadFilter(),chiff=audio.createGain(),pan=audio.createStereoPanner();
 breath.buffer=instrumentSample('breath');lip.type='bandpass';lip.frequency.value=1450+frequency;lip.Q.value=.8;
 chiff.gain.setValueAtTime(.27,now);chiff.gain.exponentialRampToValueAtTime(.0001,now+.105);
 pan.pan.value=panValue;breath.connect(lip).connect(chiff).connect(pan).connect(scoreBus);breath.start(now);
 breath.onended=()=>{for(const node of [breath,lip,chiff,pan])node.disconnect()};

}

const fieldScore={
 // Each line is an authored call or answer. Events are [pulse, semitones, optional attack].
 sand:[
  [[[0,0],[2,2],[5,7]],[[1,4],[5,2],[7,0]]],
  [[[0,-12,.5],[3,0],[6,4]],[[2,7],[6,2]]],
  [[[1,7],[3,9],[6,7]],[[0,4],[4,2],[6,0]]],
  [[[2,-5],[5,0]],[[1,2],[4,4],[6,0]]],
  [[[0,0],[3,4],[4,2],[7,-5]],[[3,0],[7,7,.5]]],
  [[[1,4],[5,9],[7,7]],[[2,4],[5,0]]]
 ],
 wood:[
  [[[0,-12,.5],[2,3],[5,2]],[[1,7],[5,0]]],
  [[[1,-5],[3,0],[6,5]],[[0,3],[2,2],[5,-5]]],
  [[[0,0],[4,-2]],[[1,-5],[4,-9],[6,-12,.5]]],
  [[[1,7],[3,5],[5,3]],[[0,2],[3,0]]],
  [[[0,-5],[2,-2],[6,0]],[[2,3],[4,0],[6,2,.5]]],
  [[[0,0],[3,7]],[[1,5],[2,3],[5,-5]]]
 ],
 chalk:[
  [[[0,7],[3,14],[7,12]],[[2,9],[6,7]]],
  [[[1,0],[4,5],[8,12]],[[1,14,.5],[5,12],[8,7]]],
  [[[0,9],[4,7]],[[1,4],[5,2],[8,0]]],
  [[[2,12],[3,11,.5],[7,7]],[[1,5],[4,4],[8,0]]],
  [[[0,-12,.5],[3,2],[6,7]],[[1,14],[7,9]]],
  [[[1,4],[5,9],[8,7]],[[2,12],[6,7],[8,2,.5]]]
 ],
 copper:[
  [[[1,2],[2,5],[5,0]],[[0,-2],[3,-12,.5],[6,0]]],
  [[[1,2],[2,5],[5,9]],[[3,7],[6,0]]],
  [[[0,-5],[3,0],[6,2]],[[1,5],[4,2],[7,-5]]],
  [[[1,7],[4,5],[6,2]],[[0,0],[4,-12,.5]]],
  [[[0,-2],[2,2],[4,5]],[[1,9],[2,7],[6,5]]],
  [[[2,0],[4,7],[7,5]],[[1,2],[4,-2],[6,0]]]
 ],
 frost:[
  [[[4,21]],[[1,19],[5,14]]],
  [[[2,14],[6,17]],[[3,12],[7,7]]],
  [[[5,24]],[[1,21],[4,19],[7,14]]],
  [[[3,9]],[[2,14],[6,12]]],
  [[[1,19],[6,14]],[[3,17],[7,12]]],
  [[[0,12],[5,19]],[[1,21],[5,14],[7,12,.5]]]
 ],
 basalt:[
  [[[0,0],[3,7],[5,3],[8,2]],[[0,-5],[5,0],[7,7]]],
  [[[0,0],[3,3],[5,7]],[[2,2],[5,0]]],
  [[[1,-2],[4,-5],[8,0]],[[1,6],[4,3],[7,0]]],
  [[[2,-5],[5,-3],[8,0]],[[0,3],[3,2],[6,-5]]],
  [[[0,7],[4,6],[7,3]],[[2,0],[5,-2],[9,0]]],
  [[[0,-5],[3,0],[6,2],[8,3]],[[1,7],[6,0]]]
 ],
 orchard:[
  [[[1,7],[4,12]],[[2,11],[5,7]]],
  [[[0,4],[3,9]],[[2,7],[5,4]]],
  [[[1,12],[4,14]],[[1,16],[3,14],[5,11]]],
  [[[0,0],[2,4],[5,7]],[[1,9],[4,7]]],
  [[[2,11],[5,12]],[[1,7],[3,2],[5,4]]],
  [[[1,4],[3,7],[5,9]],[[0,12],[4,9]]]
 ],
 needle:[
  [[[0,0],[3,2],[8,7]],[[1,9],[5,7],[8,0]]],
  [[[0,5],[3,4],[7,0]],[[2,-5],[5,-3],[8,0]]],
  [[[0,0],[2,7],[5,9],[8,4]],[[3,2],[7,0]]],
  [[[1,-5],[4,0],[7,2]],[[3,7],[6,4],[9,0]]]
 ],
 tidal:[
  [[[1,7],[4,5]],[[2,2],[7,0]]],
  [[[0,0],[5,2]],[[1,9],[5,7]]],
  [[[1,4],[5,2]],[[0,-5],[6,0]]],
  [[[0,9],[4,5],[7,2]],[[3,0]]]
 ],
 canopy:[
  [[[0,0],[2,4],[6,9]],[[1,7],[5,4]]],
  [[[1,2],[4,7]],[[0,4],[4,9],[6,7]]],
  [[[0,12],[4,9]],[[1,7],[5,0]]],
  [[[1,0],[5,2]],[[0,4],[4,7],[6,4]]]
 ]
};
const fieldStyle={
 sand:[.134,-.16,2],wood:[.127,-.24,1],chalk:[.114,.24,1],
 copper:[.149,-.18,1],frost:[.119,.13,2],basalt:[.163,-.19,1],orchard:[.138,.30,1],
 needle:[.115,.10,1],tidal:[.094,-.10,2],canopy:[.107,.12,2]
};
const fieldPlayers=new Map();
for(const [index,[name,takes]] of Object.entries(fieldScore).entries()){
 fieldPlayers.set(scoreProfiles[name],{name,takes,id:index+1,cycle:0,order:[],index:0,line:0,gap:0,previous:-1});
}
function fieldOrder(size,seed,region,cycle,previous){
 const order=Array.from({length:size},(_,index)=>index);
 let n=(seed^Math.imul(region,0x9e3779b1)^Math.imul(cycle+1,0x85ebca6b))>>>0;
 for(let i=size-1;i>0;i--){
  n=(Math.imul(n,1664525)+1013904223)>>>0;
  const k=((n^(n>>>16))>>>0)%(i+1);
  [order[i],order[k]]=[order[k],order[i]];
 }
 if(order[0]===previous)[order[0],order[1]]=[order[1],order[0]];
 return order;
}
function nextFieldBar(player,seed){
 if(player.gap){player.gap--;return null}
 if(player.index===player.order.length){
  player.order=fieldOrder(player.takes.length,seed,player.id,player.cycle++,player.previous);
  player.index=0;
 }
 const take=player.order[player.index],line=player.line;
 const notes=player.takes[take][line];
 if(line===0)player.line=1;
 else{
  player.line=0;
  player.previous=take;
  player.index++;
  player.gap=1+(player.index+player.id)%fieldStyle[player.name][2];
 }
 return {notes,take,line};
}
// A single desert performance spans ten bars. Its opening pickup comes back over
// a different bass, and only the second statement reaches the low tonic.
const basinAir = [
 [[3,2,.64],[6,7,1]],
 [[1,9,.79],[4,7,.62],[6,4,.55]],
 [],
 [[0,2,.87],[5,-3,.59]],
 [[2,0,.63]],
 [],
 [[4,2,.54],[7,7,.85]],
 [[2,12,.94],[5,9,.58]],
 [[0,4,.79],[3,2,.54],[7,-12,.63]],
 []
];
function playBasinAir(player,weight,step,root){
 const measure=player.basinMeasure;
 if(measure===undefined)return false;
 const melody=basinAir[measure];
 const note=melody.find(([beat])=>beat===step);
 const sustained=measure===3||measure===4||measure===7;
 if(note){
  const [beat,degree,touch]=note;
  const pitch=root*2**(degree/12);
  if(sustained)playPipe(nextPulse,pitch,(beat===0?2.4:1.3)*.30,weight*touch*.094,-.10);
  else playStem('pluck',nextPulse,pitch,weight*touch*.16,-.10);
 }
 if((measure===1||measure===6||measure===8)&&step===(measure===6?2:0)){
  const bass=measure===1?-17:measure===6?-15:-12;
  playStem('bow',nextPulse,root*2**(bass/12),weight*.067,.15);
 }
 return Boolean(note);
}
// Each phrase occupies a whole measure of the region's own meter. Empty
// measures are rests. Negative degrees are intervals below the home note.
const fieldMelodies={
 wood:{voices:['pipe','bow'],bass:'pluck',turn:4,
  bars:[[[0,-5,2.7],[4,-2,.7],[5,0,1.5]],[],[[1,3,2],[4,2,2]],[[2,-2,2.7]],
   [[0,-5,2],[3,0,1],[5,5,1]],[[0,3,3]],[],[[2,-2,1],[4,-5,2]]],bassNotes:[[1,3,-12],[4,0,-17],[7,1,-12]]},
 chalk:{voices:['glassTone','pluck'],bass:'bow',turn:3,
  bars:[[[1,7],[6,14]],[[0,12],[7,9]],[],[[0,7],[2,5],[6,2]],[[4,0]],[]],bassNotes:[[1,0,-5],[4,2,-12]]},
 copper:{voices:['wire','bow'],bass:'block',turn:4,
  bars:[[[0,0],[1,7],[4,5]],[[2,2],[5,0]],[],[[3,-5],[6,2]],[[1,4],[4,9]],[[0,7]],[[5,0]],[]],bassNotes:[[0,3,-7],[3,1,-5],[5,4,-12]]},
 frost:{voices:['pipe','glassTone'],bass:'bow',turn:4,
  bars:[[[3,12,3]],[],[[0,14,2],[5,9,2]],[],[[2,7],[6,14]],[[4,12]],[],[]],bassNotes:[[2,2,-5],[5,0,0]]},
 basalt:{voices:['bronze','pipe'],bass:'drum',turn:3,
  bars:[[[0,-12],[3,-5],[7,-9]],[[1,-12],[6,-10]],[],[[0,-5,3],[5,-2,2]],[[3,-9,2],[7,-12,2]],[]],bassNotes:[[0,0,-12],[1,5,-7],[4,1,-12]]},
 orchard:{voices:['pluck','pipe'],bass:'gut',turn:3,
  bars:[[[0,4],[2,7],[3,9]],[[1,7],[4,2]],[],[[0,4,1],[2,5,2]],[[1,2,2],[4,0,2]],[]],bassNotes:[[0,0,-12],[1,0,-5],[4,0,-12]]},
 // The frontier airs share the opening rise and turn (0, 7, 9, 5).
 // The answer and walking stem put that phrase in a different landscape.
 needle:{voices:['wire','reed'],bass:'bronze',turn:4,
  bars:[[[1,0],[4,7],[5,9],[8,5]],[[2,6],[6,1]],[],[[0,-5],[3,0],[7,1]],
   [[1,0],[4,7],[8,5]],[[2,3],[5,1]],[[0,-5],[6,0]],[]],
  bassNotes:[[0,0,0],[3,1,-5],[5,0,-2],[6,2,-12]],
  stride:{voice:'block',notes:[[0,3,0],[1,0,-2],[1,8,1],[3,5,-4],[4,3,0],[5,8,-2],[6,4,-5]]}},
 tidal:{voices:['pipe','glassTone'],bass:'gut',turn:4,
  bars:[[[0,12,2.1],[3,19,1.4],[5,21,.75],[6,17,2]],[[2,16,2.3],[6,14,1.7]],[],[[2,12,3.2]],
   [[0,19],[3,21],[6,17]],[[1,14],[5,12]],[[3,19],[6,12]],[]],
  bassNotes:[[0,0,0],[1,0,-5],[3,0,0],[4,2,-5],[6,0,0]],
  stride:{voice:'tine',notes:[[0,2,12],[1,1,7],[1,5,9],[3,1,7],[4,5,12],[5,0,9],[6,2,7]]}},
 canopy:{voices:['tine','pipe'],bass:'reed',turn:4,
  bars:[[[0,0],[2,7],[3,9],[5,5]],[[1,4],[4,2],[6,0]],[],[[0,7],[3,9],[6,12]],
   [[0,12,1.7],[2,19,.8],[3,21,.8],[5,17,1.8]],[[1,16,2],[5,14,1.4]],[[2,12,2.5]],[]],
  bassNotes:[[0,0,0],[1,0,-5],[3,0,0],[4,0,5],[6,0,0]],
  stride:{voice:'wire',notes:[[0,1,0],[1,3,-5],[3,2,4],[4,1,5],[5,4,2],[6,1,7]]}}
};
function playRegionalAir(part,player,weight,step,root){
 const tune=fieldMelodies[player.name],measure=player.measure;
 if(measure===undefined)return false;
 const line=tune.bars[measure],note=line.find(([at])=>at===step);
 const bass=tune.bassNotes.find(([bar,at])=>bar===measure&&at===step);
 if(bass)playStem(tune.bass,nextPulse,root*2**(bass[2]/12),weight*.082,.18);
 const stride=tune.stride;
 const footfall=player.walking&&stride?.notes.find(([bar,at])=>bar===measure&&at===step);
 if(footfall)playStem(stride.voice,nextPulse,root*2**(footfall[2]/12),weight*.075,-.29);
 if(!note)return Boolean(stride&&(bass||footfall));
 const voice=tune.voices[Number(measure>=tune.turn)],pitch=root*2**(note[1]/12);
 const attack=weight*(line[0]===note ? .16 : .115);
 if(voice==='pipe')playPipe(nextPulse,pitch,(note[2]??1)*part.clock,attack*.76,-.14);
 else playStem(voice,nextPulse,pitch,attack,-.14);
 return true;
}
function playFieldBar(part,player,weight,step,root,answer=false){
 if(player.name==='sand'&&!answer)return playBasinAir(player,weight,step,root);
 if(!answer&&fieldMelodies[player.name])return playRegionalAir(part,player,weight,step,root);
 const phrase=player.phrase;
 if(!phrase)return;
 const {name}=player,[gain,pan]=fieldStyle[name];
 const note=phrase.notes.find(([at])=>Math.floor(at*fieldLead.meter/part.meter)===step);
 // Let a return phrase change articulation while retaining the biome's melody.
 const secondVoice={sand:'pluck',wood:'bow',chalk:'glassTone',orchard:'pluck',basalt:'drum',copper:'pluck',frost:'glassTone',
  needle:'clinker',tidal:'glassTone',canopy:'reed'};
 const voice=phrase.line===1?(secondVoice[name]??part.voice):part.voice;
 if(note){
  // On a border the second instrument answers on a shared root or fifth.
  const pitch=answer?[ -12,-5,0,7,12,19 ].reduce((a,b)=>Math.abs(b-note[1])<Math.abs(a-note[1])?b:a):note[1];
  playStem(voice,nextPulse,root*2**(pitch/12),weight*gain*(note[2]??.8),pan);
 }
 if(answer||phrase.line!==0)return Boolean(note);
 if(step===0&&name==='frost'&&(phrase.take===0||phrase.take===3))
  playPipe(nextPulse,root*.5,part.clock*2,weight*.055,-.19);
 if(step===0&&name==='basalt'&&phrase.take===3)
  playPipe(nextPulse,root*.5,part.clock*1.6,weight*.045,.24);
 if(step===0&&name==='orchard'&&(phrase.take===0||phrase.take===4))
  playStem('reed',nextPulse,root*(phrase.take===0?.75:.5),weight*.055,-.23);
 if(!player.walking)return Boolean(note);
 if(name==='copper'&&step===0)playStem('block',nextPulse,root*.81,weight*.050,.25);
 if(name==='basalt'&&step===8)playStem('heel',nextPulse,142,weight*.044,.24);
 if(name==='orchard'&&step===2)playStem('husk',nextPulse,202,weight*.037,-.31);
 return Boolean(note);
}
let fieldLead,fieldLayers=[],fieldAccent=null,fieldAccentUntil=0,fieldWaypoint=null;
// Save the next performance, so reloading on a familiar bank does not restart its opening tune.
let fieldRecord=null,scoreChanged=false;
window.addEventListener('pagehide',()=>{if(scoreChanged&&fieldRecord===record)saveBasin()});
function loadFieldCards(){
 if(fieldRecord===record)return;
 fieldPlayers.get(scoreProfiles.sand).basinMeasure=undefined;
 fieldRecord=record;scoreChanged=false;
 for(const player of fieldPlayers.values()){
  player.measure=undefined;
  const card=record.fieldCards?.[player.name];
  player.order=[];player.index=0;player.cycle=0;player.previous=-1;player.line=0;player.gap=0;player.phrase=null;
  if(!card||!Array.isArray(card.order)||card.order.length!==player.takes.length||
     new Set(card.order).size!==card.order.length||card.order.some(v=>!Number.isInteger(v)||v<0||v>=player.takes.length)||
     !Number.isInteger(card.index)||card.index<1||card.index>card.order.length||!Number.isSafeInteger(card.cycle)||card.cycle<1)continue;
  player.order=card.order.slice();player.index=card.index;player.cycle=card.cycle;
  player.previous=card.order[card.index-1];
 }
}
function prepareFieldBar(parts,lead,seed,quiet){
 loadFieldCards();
 fieldLead=lead;
 fieldLayers=[];
 for(const layer of parts){
  if(layer[1]<.12)continue;
  if(layer[1]>(fieldLayers[0]?.[1]??0))fieldLayers.unshift(layer);
  else if(layer[1]>(fieldLayers[1]?.[1]??0))fieldLayers[1]=layer;
 }
 fieldLayers.length=Math.min(2,fieldLayers.length);
 for(const [part] of fieldLayers){
  const player=fieldPlayers.get(part);
  player.walking=scoreStride>.28;
  if(player.name==='sand'&&part===lead){
   if(!quiet)player.basinMeasure=((player.basinMeasure??-1)+1)%basinAir.length;
   player.phrase=null;
   continue;
  }
  if(part===lead&&fieldMelodies[player.name]){
   if(!quiet)player.measure=((player.measure??-1)+1)%fieldMelodies[player.name].bars.length;
   player.phrase=null;
   continue;
  }
  player.phrase=quiet?null:nextFieldBar(player,seed);
  if(player.phrase?.line===0){
   record.fieldCards??={};
   record.fieldCards[player.name]={order:player.order.slice(),index:player.index+1,cycle:player.cycle};
   scoreChanged=true;
  }
 }
}
const fieldAccentPitches={spring:['glass',0,7],ford:['block',0,-5],reed:['reed',0,7],stone:['bronze',0,-5]};
function nearbyWaterway(x,z){
 const tile=loadedTiles.get(Math.floor(x/tileSize+.5)+','+Math.floor(z/tileSize+.5));
 for(const route of tile?.weirRoutes??[]){
  if(Math.abs(x-route.site.x)>38)continue;
  const distance=(z-route.site.z)*route.direction;
  const kind=Math.abs(distance-route.spring)<8?'spring':Math.abs(distance-route.crossing)<5?'ford':null;
  if(!kind)continue;
  const point=weirPoint(route,kind==='spring'?route.spring:route.crossing);
  if(Math.abs(x-point.x)<(kind==='spring'?11:19))return {key:route.site.id+'/'+kind,kind};
 }
}
function fieldAccentNote(now,previous,x,z,root,quiet){
 const waypoint=nearbyWaterway(x,z),key=waypoint?.key;
 if(quiet)fieldAccent=null;
 else if(now>=fieldAccentUntil){
  // Crossing moves between the two burial doors in a single update.
  const passage=previous&&Math.hypot(x-previous.x,z-previous.z)>150&&passages.find(({g})=>{
   const q=localPoint(g,x,z);
   return Math.abs(q.x)<2&&Math.abs(q.z+4)<5;
  });
  const kind=passage?(passage.wet?'reed':'stone'):key!==fieldWaypoint?waypoint?.kind:null;
  if(kind){
   fieldAccent={pulse:0,kind,root};
   fieldAccentUntil=now+12;
  }
 }
 fieldWaypoint=key;
 if(!fieldAccent)return false;
 const {pulse,kind,root:tonic}=fieldAccent,[voice,first,answer]=fieldAccentPitches[kind];
 if(pulse===0||pulse===3)
  playStem(voice,nextPulse,tonic*2**((pulse===0?first:answer)/12),pulse===0?.085:.062,pulse===0?-.24:.28);
 if(++fieldAccent.pulse>3)fieldAccent=null;
 return true;
}

// Start on the actual change of berth or sailing state. A five-second
// stop has room for a pickup. The crossing has a bowed bass and a long answer.
let lakeCueMode='',lakeCuePulse=0;
function playLakeCue(mode,clock){
 if(mode!==lakeCueMode){lakeCueMode=mode;lakeCuePulse=0}
 const beat=lakeCuePulse++,root=220;
 if(mode==='crossing'){
  const low=[[0,-12],[8,-17],[16,-10]].find(([at])=>at===beat);
  if(low)playStem('bow',nextPulse,root*2**(low[1]/12),.17,-.22);
  const note=[[1,0,3.2],[5,5,1.6],[9,7,3.5],[15,4,2],[19,2,2.7]].find(([at])=>at===beat);
  if(note)playPipe(nextPulse,root*2**(note[1]/12),clock*note[2],.146,.10);
 }else{
  const at=beat%32;
  const note=[[0,12],[3,7],[5,9],[9,5],[22,7]].find(([pulse])=>pulse===at);
  if(note)playStem('pluck',nextPulse,root*2**(note[1]/12),at===0?.18:.12,-.16);
 }
}

function updateMusic(){
 if(!scoreBus){
  scoreBus=audio.createGain();scoreBus.gain.value=0;scoreBus.connect(fieldAudioMix?.music??audioMaster);
  const buffer=audio.createBuffer(1,audio.sampleRate*2,audio.sampleRate),samples=buffer.getChannelData(0);
  for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1;
  const wind=audio.createBufferSource();
  windFilter=audio.createBiquadFilter();windFilter.type='lowpass';windFilter.frequency.value=460;
  windGain=audio.createGain();windGain.gain.value=0;wind.buffer=buffer;wind.loop=true;
  wind.connect(windFilter).connect(windGain);
  windPan=fieldPointVoice(windGain);wind.start();
 }
 const now=audio.currentTime,outside=phase==='desert',insideLift=phase==='lift';
 if(liftVoiceScene!==phase||(liftScoreVoices.size&&(!soundOn||overlay||audio.state!=='running'))){
  clearLiftVoices();liftVoiceScene=phase;
 }
 const audible=soundOn&&!overlay&&audio.state==='running';
 if(audible)syncFieldReflections();
 const point=hero?.position,wind=audible&&outside&&point?fieldWindAt(point.x,point.z):null;
 let airGain=0;
 if(wind){
  const speed=wind.speed+.57*wind.gust,view=camera.matrixWorld.elements;
  const speech=ferrySpeech?.42:1,shelter=.44+.56*wind.shelter;
  airGain=(.007+.038*blendAt(speed,.6,12))*shelter*speech;
  windFilter.frequency.setTargetAtTime((260+65*speed)*shelter,now,.3);
  const flank=-(wind.x*view[0]+wind.z*view[2]);
  windPan.set({pan:flank*.32*shelter,brightness:1,send:0});
 }
 windGain.gain.setTargetAtTime(airGain,now,.12);
 waterPerspective(audible,outside,wind);
 const interior=audible&&phase==='regionalInterior'?regionalRoom:null;
 updateRegionalSound(interior);
 const active=soundOn&&!overlay&&(outside||insideLift||scoreProfiles[phase]);
 const listening=outside&&conductor&&conductor.clock<conductor.listenUntil;
 scoreBus.gain.setTargetAtTime(active||interior?(ferrySpeech?.20:listening?.16:1):0,now,listening?.27:.12);
 if(!active){lakeCueMode='';nextPulse=0;lastMusicPoint=null;airTake=null;lastAirTime=null;fieldAccent=null;return}
 if(phase!==scoreScene)nextPulse=0;
 if(nextPulse>now+.085)return;
 if(!nextPulse||nextPulse<now)nextPulse=now+.018;
 const entering=phase!==scoreScene;
 if(entering){lakeCueMode='';scoreScene=phase;stepInBar=0;lastMusicPoint=null;scoreHunt=0;scoreStride=0;fieldAccent=null;liftLocalBar=0}
 const {x,z}=hero.position;
 let parts=[[insideLift?liftScoreProfile:scoreProfiles[phase],1]];
 if(outside){
  const v=latitude(x,z),wood=blendAt(v,300,405),chalk=blendAt(v,595,710);
  const upland=uplandMix(x,z),lowland=1-Math.abs(upland);
  const fringe=frontierMix(x,z),inland=(1-Math.abs(fringe))*lowland;
  parts=[[scoreProfiles.sand,(1-wood)*inland],[scoreProfiles.wood,wood*(1-chalk)*inland],[scoreProfiles.chalk,chalk*inland],
   [scoreProfiles.basalt,Math.max(0,fringe)*lowland],[scoreProfiles.orchard,Math.max(0,-fringe)*lowland],
   [scoreProfiles.copper,Math.max(0,upland)],[scoreProfiles.frost,Math.max(0,-upland)]];
  const outer=frontierLand(x,z);
  if(outer){
   const weight=outer.first;
   for(const part of parts)part[1]*=1-weight;
   const types=new Map();
   for(const sample of outer.samples){
    const kind=sample.cell.kind;
    types.set(kind,Math.max(sample.weight,types.get(kind)??0));
   }
   let total=0;
   for(const amount of types.values())total+=amount**3;
   for(const [kind,amount] of types){
    const profile=scoreProfiles[kind]??scoreProfiles[newFrontierBiomes[kind]?.score]??scoreProfiles.frost;
    const volume=weight*amount**3/total,part=parts.find(([voice])=>voice===profile);
    if(part)part[1]+=volume;else parts.push([profile,volume]);
   }
  }
 }
 const dominant=parts.reduce((a,b)=>a[1]>=b[1]?a:b)[0],step=stepInBar;
 const lead=outside&&step?fieldLead:dominant;
 const previous=lastMusicPoint;
 const delta=previous?Math.hypot(x-previous.x,z-previous.z):0;
 lastMusicPoint={x,z};
 scoreStride+=.42*((delta<8?Math.min(1,delta/(lead.clock*5)):0)-scoreStride);
 const fight=outside&&hopper&&['air','wind','pin','recoil'].includes(hopper.state);
 scoreHunt+=(fight?.52:.18)*(Number(!!fight)-scoreHunt);
 const seed=record?.seed??31,section=Math.floor(bar/4);
 const take=((Math.imul(section+3,1597334677)^seed)>>>0)%7;
 const night=outside&&nightSky?2**(-2/12):1;
 const open=outside?parts[0][1]*plainOpenness(x,z)*(1-scoreHunt):0;
 const shore=outside?1-blendAt(lakeDistance(x,z),.8,1.7):0;
 const air=fieldAir(outside,open,shore,listening||fight);
 if(outside){
  const nearDock=ferry?.docks.some(d=>Math.hypot(x-d.stop.x,z-d.stop.z)<12);
  const lakesidePhrase=(shore>.48||nearDock||ferry?.passenger)&&!listening&&!air&&!fight;
  if(lakesidePhrase){
   const crossing=ferry?.moving&&(ferry.passenger||Math.min(...ferry.docks.map(d=>Math.hypot(x-d.stop.x,z-d.stop.z)))<17);
   playLakeCue(crossing?'crossing':'berth',lead.clock);
  }else lakeCueMode='';
  const quiet=Boolean(listening||air||fight||lakesidePhrase);
  if(step===0&&audio.state==='running')liftYardScore(x,z,nextPulse,quiet);
  if(step===0)prepareFieldBar(parts,lead,seed,quiet);
  const accent=fieldAccentNote(now,previous,x,z,lead.root*night,quiet);
  if(!quiet&&!accent){
   let leadSounded=false;
   for(const [part] of fieldLayers){
    const answer=part!==lead;
    if(answer&&(leadSounded||step===0||step<lead.meter/2))continue;
    const biomeWeight=parts.find(([profile])=>profile===part)?.[1]??0;
    const strength=biomeWeight*(1-.62*scoreHunt)*(part===scoreProfiles.sand?1-.43*open:1);
    if(strength>.02)leadSounded=playFieldBar(part,fieldPlayers.get(part),strength*(answer?.55:1),step,lead.root*night,answer);
   }
  }
 }
 if(insideLift&&audio.state==='running')liftInteriorScore(step,nextPulse);
 if(phase==='intake'){
  // Two staggered phrases on either side of the drain, with silent measures between.
  const verse=bar%6;
  const notes=record.intakeDrained?[[1,5],[4,2],[7,-2]]:[[0,0],[3,5],[6,2]];
  const event=notes.find(([at])=>at===step);
  if(event&&(verse===0||verse===3))
   playStem(verse===0?'bow':'glassTone',nextPulse,196*2**(event[1]/12),verse===0?.095:.052,verse===0?-.19:.24);
 }
 if(!outside&&!insideLift&&phase!=='intake')for(const [part,weight] of parts){
  const root=part.root*night;
  const ord=part.steps.indexOf(step);
  // Every fourth bar leaves space for footsteps. Some takes enter a note late or leave the cadence open.
  if(ord>=0&&!(bar%4===3&&ord>0)&&!(take===1&&ord===0)&&!(take===4&&ord===3)){
   const degree=part.notes[(ord+(take===5?1:0))%4]+(ord===3&&bar%4===2?-5:0);
   const f=root*2**(degree/12);
   playStem(part.voice,nextPulse,f,.095*weight*(1-.45*scoreHunt),-.16);
  }
  if((step===0||step===4)&&bar%4!==3)
   playStem('gut',nextPulse,root*(step===0?.5:.375),.075*weight,.13);
 }
 if(!listening){
  const frequency=lead.root*night;
  if(fight&&scoreHunt>.12&&step===0)
   playStem('bow',nextPulse,frequency*.5,scoreHunt*.10,.04);
  if(!outside&&phase==='pyramid'&&step===6){
   const turns=Math.floor(Math.max(0,stairTravel)/Math.PI);
   playStem('bronze',nextPulse,frequency*2**((turns%3)*.25),.10,.55);
  }
 }
 const duration=parts.reduce((sum,[p,w])=>sum+p.clock*w,0);
 nextPulse+=air?(air==='water'?.315:.30):duration*(1-.22*scoreHunt)*(step%2?.95:1.05);
 if(++stepInBar>=lead.meter){bar++;stepInBar=0;if(insideLift)liftLocalBar++}
}

// Bring the old chamber voices back in short phrases with whole bars of silence.
function returningMoan(){
 if(conductor&&conductor.clock<conductor.listenUntil)return 0;
 const p=hero.position,inside=passages.some(({g})=>{
 const q=localPoint(g,p.x,p.z);return Math.abs(q.x)<2&&q.z<-.8&&q.z>-8.8
 });
 const wood=district(p.x,p.z)==='The drowned wood';
 if(!inside&&!wood)return 0;
 const phrase=Math.floor(elapsed/9),pick=tileNoise(phrase,inside?11:7,426);
 if(pick>(inside?.78:.24))return 0;
 const t=(elapsed%9)-pick*3.2;
 if(t<0||t>3.4)return 0;
 return (inside?.05:.019)*Math.sin(t*Math.PI/3.4)**2;
}
