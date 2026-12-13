'use strict';
(() => {
 const capacity = 64, header = 16, stride = 16;
 const magic = 0x454c4154, version = 2, MOTIF_ID = null;
 const places = ['unknown','wood','sand','quay','shelf','landing','jetty','house','shaft','intake','country','ferry','lime','kettle','ford'];
 const linksOffset = header + capacity * stride;
 const latchesOffset = linksOffset + capacity * 4;
 const latchSize = 9;
 const bankSize = latchesOffset + 2 * latchSize;
 const unknownHead = 0xffffffff;
 const decayTicks = [16,32,64,128];
 const tags = {knock:1, wait:2, return:4, listen:8, look:16, cross:32, drain:64};
 // Category, entity, mechanical tags, significance, decay class.
 const events = {
  pair:[1,1,tags.knock,40,1], leave:[2,1,0,18,0], return:[3,1,tags.return,38,1],
  repeat:[4,1,tags.knock|tags.return,70,2], wait:[5,1,tags.wait,56,1],
  fork:[6,2,0,18,0], ride:[7,3,tags.cross,38,1],
  drain:[8,4,tags.drain,100,3], shaft:[9,5,0,100,3],
  journey:[10,6,0,34,1], ford:[11,7,tags.cross,26,1]
 };
 function pack(r) {
  const v = new DataView(new ArrayBuffer(stride));
  v.setUint8(0,r.category);
  v.setUint8(1,r.place);
  v.setUint8(2,r.entity);
  v.setUint8(3,r.decay);
  v.setUint32(4,r.time,true);
  v.setUint16(8,r.concepts,true);
  v.setUint8(10,r.base);
  v.setUint8(11,r.uses);
  v.setUint16(12,r.outcome,true);
  return new Uint8Array(v.buffer);
 }
 function unpack(bytes) {
  const v = new DataView(bytes.buffer,bytes.byteOffset,stride);
  return {category:v.getUint8(0),place:v.getUint8(1),entity:v.getUint8(2),decay:v.getUint8(3),
   time:v.getUint32(4,true),concepts:v.getUint16(8,true),base:v.getUint8(10),uses:v.getUint8(11),
   outcome:v.getUint16(12,true)};
 }
 function forkSignal(f) {
  return [Number(!!f.roofVisible) | (Number(!!f.looked)<<1) | (Number(!!f.ferryAudible)<<2) |
   (Number(!!f.familiar)<<3), Math.max(0,['','north','east','south','west'].indexOf(f.exit)),
   Math.max(0,places.indexOf(f.arrival)), Math.max(0,places.indexOf(f.origin))];
 }
 function forkDescription(f) {
  return [f.origin||'?',f.exit||'?',f.arrival||'?'].join(' / ')+
   ' · roof '+(+!!f.roofVisible)+' · looked '+(+!!f.looked)+' · audible '+(+!!f.ferryAudible)+' · familiar '+(+!!f.familiar);
 }
 function observeFork(r,f) {
  if(f.looked)r.concepts |= tags.look;
  if(f.familiar)r.concepts |= tags.return;
  const [flags,exit,arrival,origin]=forkSignal(f);
  r.outcome=flags|(exit<<4)|(arrival<<7)|(origin<<11);
 }
 // Relative evidence for observable behavior recurring. No claim about why it happened.
 function evidence(records) {
  const votes = {repeat:1,look:1,return:1};
  const retained = new Map(records.map(r=>[r.time,r]));
  let linked = 0;
  for(const r of records) {
   if(r.category===events.repeat[0])votes.repeat++;
   if(r.concepts & tags.look)votes.look++;
   if(r.category===events.fork[0] && (r.concepts & tags.return))votes.return++;
   if(r.category===events.wait[0]) {
    const previous=retained.get(r.previous);
    if(previous?.category===events.repeat[0] && previous.place===r.place)linked++;
   }
  }
  // Give each prediction one initial vote. Several can have evidence at once.
  const total=votes.repeat+votes.look+votes.return;
  return {votes,total,linked};
 }
 function compareInterest(a,b,clock) {
  // Cancel the common power of two before cross-multiplying. With a 32-bit
  // clock, byte-sized base and uses, and the four decay classes, each product
  // fits in 51 bits and is represented exactly as a JavaScript number.
  const left=(a.base << Math.max(0,a.decay-b.decay)) *
   (1+b.uses) * (clock-b.time+decayTicks[b.decay]);
  const right=(b.base << Math.max(0,b.decay-a.decay)) *
   (1+a.uses) * (clock-a.time+decayTicks[a.decay]);
  return left-right;
 }
 function displayWeight(votes,total) {
  return (votes/total).toFixed(2);
 }
 class TaleRecorder {
  constructor(seed,save,debug=false,guest=null) {
   this.seed=seed>>>0;
   this.debug=debug;
   this.records=[];
   this.latches=[{first:0,last:0,category:0},{first:0,last:0,category:0}];
   this.trace=[];
   this.clock=0;
   this.persistent=false;
   this.save=save;
   this.bytes=new Uint8Array(bankSize);
   try {
    this.bytes=save.readTales(this.bytes.length);
    const v=new DataView(this.bytes.buffer);
    if(this.bytes.some(byte=>byte!==0)) {
     const storedVersion=v.getUint8(4);
     if(v.getUint32(0,true)!==magic || ![1,version].includes(storedVersion) || v.getUint8(5)>capacity)throw Error('Unknown tale bank');
     if(storedVersion===1&&this.bytes.subarray(linksOffset).some(b=>b))throw Error('Occupied extension');
     if(v.getUint32(8,true)===this.seed) {
      this.clock=v.getUint32(12,true);
      for(let i=0;i<v.getUint8(5);i++){
       const r=unpack(this.bytes.subarray(header+i*stride));
       r.previous=storedVersion===version?v.getUint32(linksOffset+i*4,true):0;
       this.records.push(r);
      }
      this.latches.forEach((latch,i)=>{
       const offset=latchesOffset+i*latchSize;
       if(storedVersion===version){
        latch.first=v.getUint32(offset,true);
        latch.last=v.getUint32(offset+4,true);
        latch.category=v.getUint8(offset+8);
       }else{
        // A compacted legacy bank cannot identify the original pair.
        const history=this.records.filter(r=>r.entity===1&&r.place===i+1);
        if(this.clock===this.records.length && history[0]?.category===events.pair[0])latch.first=history[0].time;
        latch.last=this.clock===this.records.length?(history.at(-1)?.time??0):unknownHead;
        if(latch.last!==unknownHead)latch.category=history.at(-1)?.category??0;
       }
      });
     }
    }
    this.persistent=save.persisted;
   } catch { this.save=null; }
   this.guest=guest;
   if(this.guest)this.guest.mount(this.bankImage());
   this.model=this.guest?.model??evidence(this.records);
  }
  inventory() {
   return this.records.map(r=>({
    time:r.time,place:places[r.place],kind:Object.keys(events).find(k=>events[k][0]===r.category),
    tags:Object.keys(tags).filter(k=>r.concepts & tags[k]).join(', ')||'\u2014',
    uses:r.uses,interest:this.interest(r).toFixed(2),outcome:r.outcome
   }));
  }
  bankImage() {
   const next=new Uint8Array(this.bytes.length), v=new DataView(next.buffer);
   v.setUint32(0,magic,true);
   v.setUint8(4,version);
   v.setUint8(5,this.records.length);
   v.setUint32(8,this.seed,true);
   v.setUint32(12,this.clock,true);
   this.records.forEach((r,i)=>{
    next.set(pack(r),header+i*stride);
    v.setUint32(linksOffset+i*4,r.previous,true);
   });
   this.latches.forEach((latch,i)=>{
    const offset=latchesOffset+i*latchSize;
    v.setUint32(offset,latch.first,true);
    v.setUint32(offset+4,latch.last,true);
    v.setUint8(offset+8,latch.category);
   });
   return next;
  }
  readGuest(bytes) {
   const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
   this.clock=v.getUint32(12,true);
   this.records=Array.from({length:v.getUint8(5)},(_,i)=>({
    ...unpack(bytes.subarray(header+i*stride)),previous:v.getUint32(linksOffset+i*4,true)
   }));
   this.latches.forEach((latch,i)=>{
    const offset=latchesOffset+i*latchSize;
    latch.first=v.getUint32(offset,true);
    latch.last=v.getUint32(offset+4,true);
    latch.category=v.getUint8(offset+8);
   });
  }
  persist() {
   if(!this.save)return;
   const next=this.guest?.snapshot()??this.bankImage();
   try {
    this.persistent=this.save.writeTales(this.bytes,next);
    this.bytes=next;
   } catch { this.persistent=false;this.save=null; }
  }
  interest(r) {
   const age=this.clock-r.time;
   return r.base/((1+r.uses)*(1+age/decayTicks[r.decay]));
  }
  ferryRideFrom(place) {
   const destination=places.indexOf(place==='landing'?'jetty':'landing');
   return this.records.findLast(r=>r.category===events.ride[0]&&r.place===destination);
  }
  eligible(place,kind) {
   const blocked=reason=>({choices:[],reason});
   if(place!=='wood'||kind!=='wait')return blocked('Requires a wait at the wood latch');
   const latch=this.records.filter(r=>r.place===places.indexOf(place)&&r.entity===1);
   const original=latch.find(r=>r.time===this.latches[0].first);
   if(!original)return blocked('No earlier pair retained');
   const wait=latch.at(-1);
   if(wait?.outcome && wait.outcome!==original.outcome)return blocked('Different interval');
   let member=wait;
   for(const name of ['wait','repeat','return','leave']){
    if(member?.category!==events[name][0] || member.time<=original.time)return blocked('Incomplete return sequence');
    if(name==='repeat' && Math.abs(original.outcome-member.outcome)>220)return blocked('Different interval');
    member=latch.find(r=>r.time===member.previous);
   }
   const prior=latch.filter(r=>r.uses);
   const interval=6+Math.min(18,prior.length*3);
   if(prior.length && this.clock-prior.at(-1).time<interval)return blocked('Cooldown · '+interval+' events');
   if(MOTIF_ID===null&&!this.debug)return blocked('No motif assigned');
   return {choices:[{id:MOTIF_ID??'debug stub',source:wait}],reason:'Matched return and wait · '+interval+' event spacing'};
  }
  observe(kind,place,data={}) {
   if(this.guest){
    this.observeGuest(kind,place,data);
    return;
   }
   const [category,entity,concepts,base,decay]=events[kind];
   const placeId=places.indexOf(place);
   const latch=entity===1?this.latches[placeId-1]:undefined;
   const previous=latch?.last;
   if(kind==='return' && latch?.category===category)return;
   const r={category,entity,concepts,base,decay,place:placeId,time:++this.clock,uses:0,outcome:0,
    previous:previous===unknownHead?0:previous??0};
   if(latch){
    if(!previous && kind==='pair')latch.first=r.time;
    latch.last=r.time;
    latch.category=category;
   }
   let observation=kind;
   if(kind==='journey'||kind==='ford'){
    r.outcome=data.outcome;
    observation=kind==='journey'?['','Ivo arrived with board','Mara arrived with basket','Ivo returned'][r.outcome]:
     'crossed '+(r.outcome>>3)+' / '+['ordinary','low','high'][r.outcome&3]+' water';
   }
   if(kind==='fork'){
    observeFork(r,data);
    observation=forkDescription(data);
   }
   if(data.gap!==undefined) {
    r.outcome=Math.round(data.gap*1000);
    observation=kind+' · '+r.outcome+' ms';
   }
   if(this.records.length===capacity) {
    const lowest=this.records.reduce((a,b)=>compareInterest(a,b,this.clock)<=0?a:b);
    this.records.splice(this.records.indexOf(lowest),1);
    observation+=' · culled #'+lowest.time+' ('+lowest.uses+' uses)';
   }
   this.records.push(r);
   this.finishObservation(kind,place,r.time,observation);
  }
  observeGuest(kind,place,data) {
   const gap=data.gap===undefined?undefined:Math.round(data.gap*1000);
   const outcome=gap??data.outcome??0;
   const signal=kind==='fork'?[...forkSignal(data),Number(gap!==undefined)]:[];
   let description=kind;
   if(kind==='fork')description=forkDescription(data);
   if(kind==='journey')description=['','Ivo arrived with board','Mara arrived with basket','Ivo returned'][outcome];
   if(kind==='ford')description='crossed '+(outcome>>3)+' / '+['ordinary','low','high'][outcome&3]+' water';
   if(gap!==undefined)description=kind+' · '+gap+' ms';
   this.guest.observe([events[kind][0],places.indexOf(place),outcome,...signal],result=>{
    if(!result.changed)return;
    this.readGuest(this.guest.snapshot());
    let observation=description;
    if(result.culled)observation+=' · culled #'+result.culled+' ('+result.uses+' uses)';
    this.finishObservation(kind,place,this.clock,observation);
   });
  }
  finishObservation(kind,place,time,observation) {
   const before=this.model;
   this.model=this.guest?.model??evidence(this.records);
   const changes=[];
   for(const [key,votes] of Object.entries(this.model.votes)) {
    if(votes*before.total!==before.votes[key]*this.model.total) {
     changes.push(key+' '+displayWeight(before.votes[key],before.total)+' → '+displayWeight(votes,this.model.total));
    }
   }
   const result=this.eligible(place,kind), choice=result.choices[0];
   if(choice){
    this.guest?.express(this.records.indexOf(choice.source));
    choice.source.uses++;
   }
   this.trace.push({event:'#'+time+' '+place+' / '+kind,observation,hypothesis:changes.join(', ')||'—',
    association:this.model.linked===before.linked?'—':'retained repeat → wait '+before.linked+' → '+this.model.linked,
    eligibility:result.reason,expression:choice?.id??'—'});
   if(this.trace.length>32)this.trace.shift();
   this.persist();
  }
 }
 if(typeof module!=='undefined'&&module.exports)module.exports={TaleRecorder,pack,unpack,capacity};
 else window.TaleRecorder=TaleRecorder;
})();
