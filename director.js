'use strict';
// State chooses an opportunity. Each opportunity must supply its own evidence.
const beats=['roam','listen','answer','stir','recover'];
const beatWeights=[
 [4,4,1,2,0],
 [3,5,4,1,0],
 [1,0,0,0,1],
 [2,1,1,3,0],
 [3,2,1,0,4]
];
let conductor=null;
function startDirector(){
 const memory=record.director??={mapSpots:[],retreats:0,feinted:false,encounters:[]};
 conductor=/** @type {{beat: string, clock: number, next: number, still: number, travel: number, pressure: number, rest: number, quiet: number, rng: number, home: typeof hopper, guest: ReturnType<typeof createHopper>, memory: typeof memory, knock: unknown, listenUntil: number, away: boolean, returned: boolean, crouchRange: number, feint: unknown, trace: unknown[], aqueducts?: Set<string>, bearingCheck?: number}} */ ({beat:'roam',clock:0,next:12,still:0,travel:0,pressure:0,rest:0,quiet:0,
  rng:(record.seed^0x371f218d)>>>0,home:hopper,guest:null,memory,
  knock:null,listenUntil:0,away:false,returned:false,crouchRange:0,feint:null,trace:[]});
 conductor.aqueducts=new Set(Object.keys(record.survey).filter(id=>record.survey[id].bearingVisit));
 conductor.bearingCheck=0;
 // Spawning at a latch does not count as arriving from another visit.
 for(const {wet,latch} of passages){
  const pattern=memory.knocks?.[wet?'wood':'sand'];
  if(pattern?.departed&&Math.hypot(hero.position.x-latch.x,hero.position.z-latch.z)<=8){
   pattern.departed=false;saveBasin();
  }
 }
 for(const spot of memory.mapSpots)if(spot.built)buildSeat(spot);
}
function recordAqueductVisit(site){
 const entry=record.survey[site.id]??={name:site.name,x:site.x,z:site.z};
 entry.aqueductYaw=site.angle;
 if(!entry.bearingShift&&!entry.bearingVisit){
  entry.bearingVisit=true;conductor?.aqueducts.add(site.id);saveBasin();
 }
 return entry;
}
function settleAqueductVisits(d,p,dt){
 d.bearingCheck-=dt;if(d.bearingCheck>0)return;d.bearingCheck=1;
 for(const id of d.aqueducts){
  const entry=record.survey[id];
  const paired=record.aqueductLink===id&&(entry.bearingTaken||entry.bearingWorked);
  if(Math.hypot(p.x-entry.x,p.z-entry.z)<(paired?65:145))continue;
  // Spend at most one opportunity per excursion, even if the tile reloads.
  // A recovery beat or another recent answer leaves this bearing alone.
  const calm=d.rest<=0&&d.beat!=='recover'&&d.clock>=d.quiet;
  const chance=(entry.bearingTaken?.78:.36)*(d.beat==='stir'?.65:1);
  if(paired||(calm&&directorRoll(d)<chance)){entry.bearingShift=1;d.quiet=d.clock+40}
  delete entry.bearingVisit;d.aqueducts.delete(id);saveBasin();
 }
}
function knockAtDoor(){
 const d=conductor;if(!d||phase!=='desert'||doorOpen)return;
 const entry=passages.find(({latch})=>Math.hypot(hero.position.x-latch.x,hero.position.z-latch.z)<2.5);
 if(!entry)return;
 const id=entry.wet?'wood':'sand',now=d.clock,previous=d.knock;
 tone(113,.08,'triangle');noise(.055,.019);
 if(d.pendingListen){d.pendingListen=null;d.listenUntil=0}
 if(previous?.id===id){
  const gap=now-previous.time;
  if(gap>=.32&&gap<=1.6){
   const patterns=d.memory.knocks??={},known=patterns[id];
   const repeated=known?.departed && Math.abs(known.gap-gap)<.22;
   fieldTales.observe(repeated?'repeat':'pair',id,{gap});
   if(!known){patterns[id]={gap,departed:false};saveBasin()}
   else if(known.departed){
    known.departed=false;saveBasin();
    if(repeated){
     d.pendingListen={entry,gap:known.gap,due:now+.45,taps:0};
     d.listenUntil=d.pendingListen.due+known.gap+.32;
    }
   }
   d.knock=null;return;
  }
 }
 d.knock={id,time:now};
}
function updateDoorAnswer(d,p,step,combat){
 for(const entry of passages){
  const id=entry.wet?'wood':'sand',pattern=d.memory.knocks?.[id];
  if((pattern&&!pattern.departed||d.knock?.id===id)&&Math.hypot(p.x-entry.latch.x,p.z-entry.latch.z)>8){
   if(d.knock?.id===id)d.knock=null;
   if(pattern&&!pattern.departed){
    pattern.departed=true;
    entry.taleReturned=false;
    fieldTales.observe('leave',id);
    saveBasin();
   }
  }else if(pattern?.departed&&!entry.taleReturned&&Math.hypot(p.x-entry.latch.x,p.z-entry.latch.z)<2.5){
   entry.taleReturned=true;
   fieldTales.observe('return',id);
  }
 }
 const answer=d.pendingListen;
 if(doorOpen)d.knock=null;
 if(combat||doorOpen||(answer&&(step>.001||Math.hypot(p.x-answer.entry.latch.x,p.z-answer.entry.latch.z)>=2.5))){
  d.pendingListen=null;d.listenUntil=0;return;
 }
 if(!answer||d.clock<answer.due)return;
 playDoorTap(answer.entry.latch,p);
 if(answer.taps===0){
  answer.taps=1;answer.due=d.clock+answer.gap;d.listenUntil=answer.due+.32;
 }else{
  fieldTales.observe('wait',answer.entry.wet?'wood':'sand',{gap:answer.gap});
  d.pendingListen=null;
 }
}
function playDoorTap(latch,p){
 if(!audio||!soundOn)return;
 const dx=latch.x-p.x,dz=latch.z-p.z,dist=Math.hypot(dx,dz)||1;
 camera.getWorldDirection(directorSight);
 const balance=(dz*directorSight.x-dx*directorSight.z)/dist;
 const tap=audio.createOscillator(),level=audio.createGain(),pan=audio.createStereoPanner(),now=audio.currentTime;
 pan.pan.value=THREE.MathUtils.clamp(balance*.6,-.55,.55);
 tap.type='triangle';
 tap.frequency.setValueAtTime(212,now);tap.frequency.exponentialRampToValueAtTime(106,now+.085);
 level.gain.setValueAtTime(.027,now);level.gain.exponentialRampToValueAtTime(.0001,now+.1);
 tap.connect(level).connect(pan).connect(audioMaster);
 tap.onended=()=>{tap.disconnect();level.disconnect();pan.disconnect()};
 tap.start(now);tap.stop(now+.1);
}
function directorRoll(d){
 d.rng=window.fieldKernels?.random(d.rng)??((Math.imul(d.rng,1664525)+1013904223)>>>0);
 return d.rng/4294967296;
}
function rememberFerryPassenger(side){
 const d=conductor;
 if(!d||winterTrainer.directorPaused||d.rest>0||d.beat==='recover')return false;
 const place=side?'jetty':'landing',ride=fieldTales.ferryRideFrom(place);
 if(!ride||directorRoll(d)>=.125)return false;
 d.trace.push({time:Math.round(d.clock),beat:d.beat,pressure:+d.pressure.toFixed(2),
  act:'Ferry held at '+place+' · remembered boarding from there (ride #'+ride.time+')'});
 if(d.trace.length>32)d.trace.shift();
 return true;
}
function rememberMapStop(){
 const d=conductor;if(!d||phase!=='desert'||d.still<.35)return;
 const p=hero.position,spots=d.memory.mapSpots;
 let s=spots.find(s=>Math.hypot(s.x-p.x,s.z-p.z)<2.2);
 if(!s){if(spots.length>=24)return;s={x:p.x,z:p.z,count:0,sin:0,cos:0};spots.push(s)}
 if(s.built||s.count>=3||s.count&&!s.departed)return;
 s.count++;s.sin+=Math.sin(hero.rotation.y);s.cos+=Math.cos(hero.rotation.y);s.departed=false;
 saveBasin();
}
function seatPoint(s){
 const a=Math.atan2(s.sin,s.cos);
 // Leave the habitual standing spot open. The shallow backrest records facing.
 return {x:s.x+.95*Math.sin(a),z:s.z+.95*Math.cos(a),a};
}
function buildSeat(s){
 const {x,z,a}=seatPoint(s),g=group(x,sandHeight(x,z),z);g.rotation.y=a;
 box(0,.56,0,1.65,.22,.76,0x9d9983,g,true);
 for(const side of [-1,1])box(side*.54,.23,0,.29,.46,.55,0x777c69,g,true);
 box(0,.82,.29,1.5,.36,.17,0x878b78,g,true);solid(x,z,1.6,.71,a);
}
function seatClear(s){
 const {x,z,a}=seatPoint(s),c=Math.cos(a),sn=Math.sin(a);
 if(passages.some(({latch})=>Math.hypot(x-latch.x,z-latch.z)<4))return false;
 return [-.83,0,.83].every(u=>[-.4,0,.4].every(v=>canWalk(x+c*u+sn*v,z-sn*u+c*v)))&&lakeDistance(x,z)>.96;
}
function protectedGround(x,z){
 return sites.some(s=>Math.hypot(x-s.x,z-s.z)<25)||Math.hypot(x-lakeside.center.x,z-lakeside.center.z)<58||
 passages.some(({g})=>Math.hypot(x-g.position.x,z-g.position.z)<19);
}
const directorSight=new THREE.Vector3();
function behindCamera(x,z){
 const dx=x-camera.position.x,dz=z-camera.position.z;
 camera.getWorldDirection(directorSight);
 return dx*directorSight.x+dz*directorSight.z < -3;
}
// Nests sit beside the spoil cut, and on the exposed chalk beyond the tomb.
const fieldNests=[
 {id:'quarry-spoil',x:42,z:24.5},
 {id:'tomb-scree',x:-43,z:-68}
];
function stageGuest(d){
 const p=hero.position,old=d.guest?.root.position;
 if(old&&(Math.hypot(old.x-p.x,old.z-p.z)<40||(!behindCamera(old.x,old.z)&&Math.hypot(old.x-p.x,old.z-p.z)<85)))return false;
 /** @type {{id: string, x: number, z: number, profile?: string}} */
 let nearest=null;
 let best=old?Math.min(130,Math.hypot(old.x-p.x,old.z-p.z)-18):130;
 function consider(nest){
  const {id,x,z}=nest,dist=Math.hypot(x-p.x,z-p.z);
  if(dist>=best||d.memory.encounters.includes(id)||!watcherIsActive(nest)||!canWalk(x,z)||
     (typeof settlementReserve==='function'&&settlementReserve(x,z)))return;
  // Stream the animal beyond sight, or behind the camera on a fast arrival.
  if(d.clock>1&&(dist<18||dist<45&&!behindCamera(x,z)))return;
  nearest=nest;best=dist;
 }
 for(const nest of fieldNests)consider(nest);
 for(const tile of loadedTiles.values())if(tile.fieldHabitat)consider(tile.fieldHabitat);
 if(!nearest)return false;
 removeFieldGuest(d);
 const guest=d.guest=createHopper(nearest.x,nearest.z,nearest.profile);
 guest.nestId=nearest.id;
 guest.wounds=guest.savedWounds=d.memory.watcherWounds?.[nearest.id]??0;
 d.lastHabitat={id:nearest.id,profile:nearest.profile??'fixed',x:nearest.x,z:nearest.z};
 return true;
}
const lookoutTarget=new THREE.Vector3(),lookoutScreen=new THREE.Vector3(),lookoutRay=new THREE.Raycaster();
function canSeeTower(){
 if(!towerBody?.visible||!landmarkLandLoaded(camera.position.x,camera.position.z,peak.x,peak.z))return false;
 const origin=camera.position;
 lookoutTarget.copy(towerBody.position);lookoutTarget.y+=35*towerBody.scale.y;
 const length=lookoutTarget.distanceTo(origin);
 if(length>camera.far+4)return false;
 lookoutScreen.copy(lookoutTarget).project(camera);
 if(Math.abs(lookoutScreen.x)>.95||Math.abs(lookoutScreen.y)>.95||Math.abs(lookoutScreen.z)>1)return false;
 lookoutTarget.sub(origin).normalize();
 const facing=camera.getWorldDirection(directorSight);
 const alignment=(lookoutTarget.x*facing.x+lookoutTarget.z*facing.z)/(Math.hypot(lookoutTarget.x,lookoutTarget.z)*Math.hypot(facing.x,facing.z));
 if(alignment<.95)return false;
 for(let t=4;t<length;t+=4)if(origin.y+t*lookoutTarget.y<sandHeight(origin.x+t*lookoutTarget.x,origin.z+t*lookoutTarget.z)+.1)return false;
 lookoutRay.set(origin,lookoutTarget);lookoutRay.far=length;
 const blocked=lookoutRay.intersectObjects(fieldCamera.nearby,false).find(cameraHitBlocks);
 return !blocked||blocked.object.parent===towerBody;
}
function observeLookout(d,dt,step){
 const p=hero.position;
 if(step>=1||d.rest>0||groundBiome(p.x,p.z)!=='wood'){
  d.climb=null;return;
 }
 const h=p.y;
 const c=d.climb??={low:h,high:h,walk:0,idle:0,gaze:0,spent:false};
 if(h<c.low||c.high-h>1.2||c.idle>18){
  d.climb={low:h,high:h,walk:0,idle:0,gaze:0,spent:false};return;
 }
 if(h>c.high+.12){c.high=h;c.idle=0}else c.idle+=dt;
 c.walk+=step;
 if(step>.001||c.spent||c.walk<2||h-c.low<1.3){c.gaze=0;return}
 const toward=Math.atan2(p.x-peak.x,p.z-peak.z);
 if(Math.abs(arcDelta(viewAngle,toward))>.32){c.gaze=0;return}
 c.gaze+=dt;
 if(c.gaze>=1.3){
  if(canSeeTower()){
   record.terrain.towerLooks=Math.min(8,(record.terrain.towerLooks||0)+1);
   c.spent=true;saveBasin();
  }
  c.gaze=0;
 }
}
function tickDirector(dt,oldX,oldZ){
 if(winterTrainer.directorPaused)return;
 const d=conductor,p=hero.position;
 const step=Math.hypot(p.x-oldX,p.z-oldZ);
 settleAqueductVisits(d,p,dt);
 observeGroundChoice(d,step);observeFrontierExploration(d,step);observeLookout(d,dt,step);
 d.clock+=dt;d.still=step>.001?0:d.still+dt;if(step<1)d.travel+=step;
 const homeDist=Math.hypot(p.x-d.home.root.position.x,p.z-d.home.root.position.z);
 if(homeDist>22){d.away=true;d.returned=false}
 if(homeDist<10&&d.away){d.returned=true;d.away=false}
 if(d.guest){
 const g=d.guest.root.position,dist=Math.hypot(p.x-g.x,p.z-g.z);
 rememberFieldGuest(d);
 if(dist>145||(dist>95&&behindCamera(g.x,g.z)))removeFieldGuest(d);
 else hopper=dist<homeDist?d.guest:d.home;
 }
 if(d.clock>=(d.nextNestCheck??0)){
  d.nextNestCheck=d.clock+1;
  if(d.rest<=0&&!d.pendingListen&&!benchRest&&!ferry?.passenger&&stageGuest(d)&&Math.hypot(p.x-d.guest.root.position.x,p.z-d.guest.root.position.z)<homeDist)hopper=d.guest;
 }
 const combat=['air','wind','set','skid','pin','recoil','stun'].includes(hopper.state);
 if(combat){
 d.pressure=Math.min(1,d.pressure+dt*(hopper.state==='pin'?.85:.24));
 d.rest=Math.max(d.rest,hopper.state==='pin'?35:15);d.beat='recover';
 }else{d.pressure=Math.max(0,d.pressure-dt*.035);d.rest=Math.max(0,d.rest-dt)}
 updateDoorAnswer(d,p,step,combat||(d.beat==='recover'&&d.rest>0));
 tickFieldReturns(d,p,dt,step,combat);
 tickShelterTravelers(d,p,dt,combat);
 tickThroughRoads(d,p,dt,step,combat);
 tickFrontierCamps(d,p,dt,step,combat);
 for(const s of d.memory.mapSpots)if(!s.departed&&Math.hypot(p.x-s.x,p.z-s.z)>8)s.departed=true;
 if(d.feint){
 const f=d.feint;f.t+=dt;
 if(guarding()||f.t>=1.8||homeDist<4.35)f.back=true;
 f.amount=THREE.MathUtils.clamp(f.amount+dt*(f.back?-2.2:1.6),0,1);
 const h=d.home;h.root.position.x=f.x+f.dx*.55*f.amount;h.root.position.z=f.z+f.dz*.55*f.amount;
 if(f.back&&f.amount===0)d.feint=null;
 }
 if(d.clock<d.next||d.pendingListen||d.clock<d.listenUntil)return;
 const calm=!combat&&d.rest===0&&d.pressure<.46,seat=d.memory.mapSpots.find(s=>s.count>=3&&s.departed&&!s.built&&Math.hypot(p.x-s.x,p.z-s.z)>24&&behindCamera(s.x,s.z)&&seatClear(s));
 const canFeint=d.returned&&!d.memory.feinted&&d.memory.retreats>=2&&homeDist>5.2&&homeDist<9&&d.still>=2&&!guarding()&&d.home.state==='wait';
 const weights=beatWeights[beats.indexOf(d.beat)].slice();
 weights[1]*=(d.still>2?3:1)*(1+d.pressure);
 weights[2]*=calm&&(seat||canFeint)&&d.clock>=d.quiet?2:0;
 weights[3]*=calm&&d.travel>=12&&!d.guest&&!protectedGround(p.x,p.z)&&homeDist>28?(1-d.pressure):0;
 if(!calm){weights.fill(0);weights[4]=1}
 const total=weights.reduce((a,b)=>a+b,0);
 const previous=d.beat;
 let roll=directorRoll(d)*total;
 const next=beats[weights.findIndex(w=>(roll-=w)<0)]||'roam';
 d.beat=next;let act='hold';
 if(next==='answer'){
 if(canFeint){
 const h=d.home.root.position,l=Math.hypot(p.x-h.x,p.z-h.z)||1;
 d.feint={x:h.x,z:h.z,dx:(p.x-h.x)/l,dz:(p.z-h.z)/l,t:0,amount:0,back:false};
 d.memory.feinted=true;act='oasis-feint';
 }else if(seat){buildSeat(seat);seat.built=true;act='map-seat'}
 saveBasin();d.quiet=d.clock+55;
 }else if(next==='stir'&&stageGuest(d)){act='pool-watcher';d.rest=18}
 d.lastDecision={previous,next,weights,total,act};
 d.trace.push({time:Math.round(d.clock),beat:next,pressure:+d.pressure.toFixed(2),act});if(d.trace.length>32)d.trace.shift();
 d.next=d.clock+8+directorRoll(d)*6;d.travel=0;
}
