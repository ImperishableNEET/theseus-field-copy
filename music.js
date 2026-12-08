const scoreProfiles={
 basalt:{root:164.81,clock:.32,meter:10,voice:'clinker'},
 orchard:{root:220,clock:.34,meter:6,voice:'tine'},
 sand:{root:196,clock:.30,meter:8,voice:'gut',notes:[0,3,2,7],steps:[0,2,5,7]},
 wood:{root:146.83,clock:.37,meter:7,voice:'reed',notes:[0,3,2,7],steps:[0,3,4,6]},
 chalk:{root:246.94,clock:.24,meter:9,voice:'glass',notes:[7,2,3,0],steps:[0,3,5,8]},
 crypt:{root:98,clock:.46,meter:8,voice:'reed',notes:[0,-5,-2,3],steps:[1,3,4,7]},
 relay:{root:130.81,clock:.31,meter:9,voice:'glass',notes:[0,2,3,7],steps:[0,2,4,7]}
};
let windGain,scoreBus,nextPulse=0,bar=0,stepInBar=0,scoreScene='',scoreHunt=0,scoreStride=0,lastMusicPoint;
const instrumentBank=new Map();
// Short, deliberately bandwidth-limited instrument samples. All pitched samples have a 196 Hz root.
function instrumentSample(name){
 if(instrumentBank.has(name))return instrumentBank.get(name);
 const rate=16000,length={gut:.67,reed:1.10,glass:1.58,bronze:1.16,heel:.15,breath:.22,backwash:1.20,clinker:.69,tine:1.53,husk:.23}[name];
 const sample=audio.createBuffer(1,Math.ceil(length*rate),rate),out=sample.getChannelData(0);
 let random=123456,previous=0;
 for(let i=0;i<out.length;i++){
  const t=i/rate,a=t*196*Math.PI*2;
  random=(Math.imul(random,1664525)+1013904223)>>>0;
  const hiss=random/2147483648-1;
  let v;
  switch(name){
   case 'clinker':v=(Math.sin(a)+.48*Math.sin(1.51*a)*Math.exp(-12*t)+.44*Math.sin(3.87*a)*Math.exp(-20*t))*Math.exp(-6*t)+.42*hiss*Math.exp(-80*t);break;
   case 'tine':v=(Math.sin(a)+.32*Math.sin(a*2.014+.13*Math.sin(27*t))+.23*Math.sin(a*5.41)*Math.exp(-13*t))*Math.exp(-2.8*t);break;
   case 'husk':v=(hiss-previous)*(.7*Math.exp(-54*t)+.42*Math.exp(-(((t-.076)/.019)**2)));break;
   case 'gut':v=(Math.sin(a)+.48*Math.sin(2*a)*Math.exp(-9*t)+.33*Math.sin(3.02*a)*Math.exp(-13*t)+.3*hiss*Math.exp(-130*t))*Math.exp(-7*t);break;
   case 'reed':v=(Math.sin(a+.13*Math.sin(t*30))+.31*Math.sin(3*a)+.13*Math.sin(5*a)+.045*hiss)*(1-Math.exp(-11*t))*Math.exp(-2.9*t);break;
   case 'bronze':v=(Math.sin(a)+.52*Math.sin(2.71*a)*Math.exp(-3*t)+.34*Math.sin(4.13*a)*Math.exp(-9*t))*Math.exp(-4*t);break;
   case 'glass':v=(Math.sin(a)+.35*Math.sin(2.008*a)+.16*Math.sin(3.6*a)*Math.exp(-7*t))*Math.exp(-3.2*t);break;
   case 'heel':v=(Math.sin(t*340+2.2*(1-Math.exp(-90*t)))+.45*hiss*Math.exp(-60*t))*Math.exp(-33*t);break;
   case 'breath':v=(hiss-previous)*.65*Math.exp(-17*t);break;
   case 'backwash':v=(Math.sin(a)+.32*Math.sin(a*2.01))*Math.exp(-4.8*(length-t));break;
  }
  previous=hiss;
  out[i]=Math.max(-1,Math.min(1,v*.55))*Math.min(1,i/28,(out.length-1-i)/96);
 }
 instrumentBank.set(name,sample);return sample;
}
function playStem(name,time,pitch,gain,pan=0){
 if(gain<.001)return;
 const source=audio.createBufferSource(),level=audio.createGain(),position=audio.createStereoPanner();
 source.buffer=instrumentSample(name);source.playbackRate.value=pitch/196;
 level.gain.value=gain;position.pan.value=pan;
 source.connect(level).connect(position).connect(scoreBus);source.start(time);
 source.onended=()=>{source.disconnect();level.disconnect();position.disconnect()};
}
const clinkerBars=[[[0,0],[3,7],[5,3],[8,2]],[[0,-5],[5,0],[7,7]],[[0,0],[3,3],[5,7]],[[2,2],[5,0]]];
const orchardBars=[[[1,7],[4,12]],[[2,11],[5,7]],[[0,4],[3,9]],[[2,7]]];
function playFrontierPhrase(part,weight,step,root,take){
 const slag=part===scoreProfiles.basalt,phrase=(slag?clinkerBars:orchardBars)[bar%4];
 const note=phrase.find(([pulse])=>pulse===step);
 if(note){
  const pitch=root*2**(note[1]/12);
  playStem(part.voice,nextPulse,pitch,weight*(slag?.17:.13),slag?-.18:.31);
  if(!slag&&step===4&&take%2===0)playStem('tine',nextPulse+.105,pitch*.75,weight*.040,-.36);
 }
 if(slag&&step===0&&bar%2===0)playPipe(nextPulse,root*.5,.55,weight*.075,.25);
 if(!slag&&step===0&&bar%2===1)playStem('reed',nextPulse,root*(bar%4===1?.75:1),weight*.09,-.23);
 if(scoreStride>.3&&(slag?step===3||step===8:step===2)&&bar%4!==3)
  playStem(slag?'heel':'husk',nextPulse,slag?142:202,weight*.052,slag?.24:-.31);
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
function playPipe(time,frequency,hold,volume,panValue,submerged=false){
 const source=audio.createBufferSource(),level=audio.createGain(),pan=audio.createStereoPanner();
 source.buffer=pipeSample();source.loop=true;source.loopStart=pipeLoop.start;source.loopEnd=pipeLoop.end;
 source.playbackRate.value=frequency/196;pan.pan.value=panValue;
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
 organVoice=playPipe(now,frequency,hold,.21,panValue);
 const breath=audio.createBufferSource(),lip=audio.createBiquadFilter(),chiff=audio.createGain(),pan=audio.createStereoPanner();
 breath.buffer=instrumentSample('breath');lip.type='bandpass';lip.frequency.value=1450+frequency;lip.Q.value=.8;
 chiff.gain.setValueAtTime(.27,now);chiff.gain.exponentialRampToValueAtTime(.0001,now+.105);
 pan.pan.value=panValue;breath.connect(lip).connect(chiff).connect(pan).connect(scoreBus);breath.start(now);
 breath.onended=()=>{for(const node of [breath,lip,chiff,pan])node.disconnect()};

}

// Two-bar field phrases share a home note and an open fifth. Last beats leave room for the next entrance.
// Each event is [pulse, semitones above the regional root, relative attack].
const trailPhrases={
 walking:[
  [[0,0,1],[2,3,.68],[3,2,.55],[5,7,.94]],
  [[1,9,.70],[3,7,.84],[5,2,.63],[6,0,.77]]
 ],
 waiting:[
  [[1,7,.62],[5,9,.51]],
  [[2,4,.57],[5,2,.42]]
 ],
 returning:[
  [[0,7,.83],[2,3,.70],[4,2,.56],[6,0,.72]],
  [[1,2,.64],[2,7,.79],[5,3,.69],[6,0,.60]]
 ]
};
let trailPhrase='walking',trailPan=0;
function chooseTrailPhrase(stride,familiar){
 return familiar?'returning':stride>.24?'walking':'waiting';
}
function playTrailPhrase(part,weight,step,root,take){
 const half=bar%2,line=trailPhrases[trailPhrase][half],note=line.find(n=>n[0]===step);
 if(note){
  const f=root*2**(note[1]/12);
  const voice=trailPhrase==='returning'&&half?'glass':part.voice;
  playStem(voice,nextPulse,f,.112*weight*note[2],trailPan);
  // The hollow pick catches the string just ahead of the held fifth.
  if(trailPhrase==='walking'&&note[1]===7&&!half)
   playStem('breath',nextPulse-.012,270,.022*weight,-.21);
 }
 if(trailPhrase==='waiting')return;
 // Leave the second half of the return and every fourth walking bar without a bass player.
 if(step===0&&(trailPhrase==='returning'?!half:bar%4!==3))
  playStem('gut',nextPulse,root*(half?.375:.5),.074*weight,.10);
 if(trailPhrase==='walking'&&half&&step===4&&take%3===0)
  playStem('bronze',nextPulse,root*.75,.029*weight,.30);
}

function updateMusic(){
 if(!scoreBus){
  scoreBus=audio.createGain();scoreBus.gain.value=0;scoreBus.connect(audio.destination);
  const buffer=audio.createBuffer(1,audio.sampleRate*2,audio.sampleRate),samples=buffer.getChannelData(0);
  for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1;
  const wind=audio.createBufferSource(),air=audio.createBiquadFilter();air.type='lowpass';air.frequency.value=570;
  wind.buffer=buffer;wind.loop=true;windGain=audio.createGain();windGain.gain.value=0;wind.connect(air).connect(windGain).connect(audio.destination);wind.start();
 }
 const now=audio.currentTime,outside=phase==='desert';
 windGain.gain.setTargetAtTime(outside&&soundOn&&!overlay?.019+.006*Math.sin(elapsed*.37):0,now,.065);
 const active=soundOn&&!overlay&&(outside||scoreProfiles[phase]);
 const listening=outside&&conductor&&conductor.clock<conductor.listenUntil;
 scoreBus.gain.setTargetAtTime(active?(listening?.16:1):0,now,listening?.27:.12);
 if(!active){nextPulse=0;lastMusicPoint=null;airTake=null;lastAirTime=null;return}
 if(nextPulse>now+.085)return;
 if(!nextPulse||nextPulse<now)nextPulse=now+.018;
 const entering=phase!==scoreScene;
 if(entering){scoreScene=phase;stepInBar=0;lastMusicPoint=null;scoreHunt=0;scoreStride=0}
 const {x,z}=hero.position;
 let parts=[[scoreProfiles[phase],1]];
 if(outside){
  const v=latitude(x,z),wood=blendAt(v,300,405),chalk=blendAt(v,595,710);
  const fringe=frontierMix(x,z),inland=1-Math.abs(fringe);
  parts=[[scoreProfiles.sand,(1-wood)*inland],[scoreProfiles.wood,wood*(1-chalk)*inland],[scoreProfiles.chalk,chalk*inland],
   [scoreProfiles.basalt,Math.max(0,fringe)],[scoreProfiles.orchard,Math.max(0,-fringe)]];
 }
 const lead=parts.reduce((a,b)=>a[1]>=b[1]?a:b)[0],step=stepInBar;
 const delta=lastMusicPoint?Math.hypot(x-lastMusicPoint.x,z-lastMusicPoint.z):0;
 lastMusicPoint={x,z};
 scoreStride+=.42*((delta<8?Math.min(1,delta/(lead.clock*5)):0)-scoreStride);
 const fight=outside&&hopper&&['glide','wind','recoil'].includes(hopper.state);
 scoreHunt+=(fight?.52:.18)*(Number(!!fight)-scoreHunt);
 const seed=record?.seed??31,section=Math.floor(bar/4);
 const take=((Math.imul(section+3,1597334677)^seed)>>>0)%7;
 const night=outside&&nightSky?2**(-2/12):1;
  const open=outside?parts[0][1]*plainOpenness(x,z)*(1-scoreHunt):0;
 const shore=outside?1-blendAt(lakeDistance(x,z),.8,1.7):0;
 const air=fieldAir(outside,open,shore,listening||fight);
 if(outside&&step===0&&(entering||bar%2===0)){
  const ruin=visit?.ruin?.m??record?.places?.[currentLandmark],trail=record?.survey?.[currentLandmark]?.trail;
  trailPhrase=chooseTrailPhrase(scoreStride,ruin&&visits(ruin)>0||!!trail);
  trailPan=trailPhrase==='returning'?(ruin?favored(ruin):Math.sign(Math.sin(trail.angle))||1)*.45:-.13;
 }
 if(open>.01&&!air&&!listening){
  const root=scoreProfiles.sand.root*night;
  // One distant downbeat every two bars. The answer uses the empty half of its phrase.
  if(bar%2===0&&step===0)playStem('gut',nextPulse,root*(bar%4===0?.75:.5),.12*open,-.12);
  if(bar%4===1&&(step===3||step===6)){
   const interval=step===3?[7,10,5][take%3]:2;
   playStem('glass',nextPulse,root*2**(interval/12),.061*open,step===3?.38:.18);
  }
 }
 for(const [part,biomeWeight] of parts){
  const weight=biomeWeight*(part===scoreProfiles.sand?1-open:1)*(air?.26:1);
  if(weight<.015)continue;
  const root=part.root*night;
  if(outside){
   if(!listening&&!air){
    const strength=weight*(1-.62*scoreHunt);
    if(part===scoreProfiles.basalt||part===scoreProfiles.orchard)playFrontierPhrase(part,strength,step,root,take);
    else playTrailPhrase(part,strength,step,root,take);
   }
   continue;
  }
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
  if((step===1||step===5||scoreStride>.72&&step===3)&&scoreStride>.20)
   playStem(step===5?'breath':'heel',nextPulse,step===5?220:180,.095*scoreStride*(1-open),step===5?.32:-.27);
  if(scoreHunt>.12&&(step%2===0||step===3))
   playStem('bronze',nextPulse,frequency*(step===3?.53:.51),scoreHunt*.14,.04);
  if(outside){
   
   if(!air&&shore>.02&&bar%4===3&&(step===2||step===5)){
    // Across the lake, an inhaled chord resolves on the following ordinary downbeat.
    playStem('backwash',nextPulse,frequency*(step===2?1.5:2),shore*.11,step===2?.63:-.45);
   }
  }else if(phase==='relay'&&step===6){
   const turns=bar;
   playStem('bronze',nextPulse,frequency*2**((turns%3)*.25),.10,.55);
  }
 }
 const duration=parts.reduce((sum,[p,w])=>sum+p.clock*w,0);
 nextPulse+=air?(air==='water'?.315:.30):duration*(1-.22*scoreHunt)*(step%2?.95:1.05);
 if(++stepInBar>=lead.meter){bar++;stepInBar=0}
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
