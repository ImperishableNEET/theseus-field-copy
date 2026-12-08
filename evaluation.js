'use strict';
const testObservations=['Sight the tower from the west landing','Step into its reflection','Hear the ferryman before arrival'];
let evaluating=false, evaluationWest=0, sightSeconds=0;
function beginEvaluation(){
 soundInit();loadBasin();
 if(!record.lakeTest||record.lakeTest.closed)record.lakeTest={marks:0,bank:'west',closed:false};
 inventory=(record.items||[]).slice();evaluating=true;sightSeconds=0;keys.clear();
 overlay='';$('menu').hidden=true;$('hud').hidden=false;
 desert(false,{evaluation:true});
}
function evaluationSpawn(){
 const m=record.lakeTest,west=m.bank!=='far',index=west?evaluationWest:1-evaluationWest;
 const dock=ferry.docks[index],stop=dock.stop;
 const local=passagePoint(lakeside.frame,dock.x,dock.z);
 const dx=stop.x-local.x,dz=stop.z-local.z,n=Math.hypot(dx,dz)||1;
 // Start on the approach, outside the first voice trigger. Search around
 // a blocked point so a particular seed's tree can never trap the evaluator.
 const distance=west&&!m.marks?17:2;
 for(const r of [distance,distance+1,distance+3,2,0]){
  for(const t of (r>=15?[4.5,-4.5,2.5,-2.5,0]:[0,1.6,-1.6,3.2,-3.2])){
   const x=stop.x+(dx*r-dz*t)/n,z=stop.z+(dz*r+dx*t)/n;
   if(canWalk(x,z)){
    // Stand behind the surveyor, with the working dock just to one side of the lake sightline.
    const far=ferry.docks[1-index].stop;
    viewAngle=Math.atan2(x-(stop.x*.30+far.x*.70),z-(stop.z*.30+far.z*.70));
    ferry.entryFacing=viewAngle;
    return {x,z};
   }
  }
 }
 return stop;
}
function markEvaluation(bit){
 if(!evaluating||record.lakeTest.closed||record.lakeTest.marks&bit)return;
 record.lakeTest.marks|=bit;
 evaluationLand.tallies.forEach((tick,i)=>{tick.visible=!!(record.lakeTest.marks&(1<<i))});
 saveBasin();
}
function evaluationNeedsHail(index){
 return evaluating?index===evaluationWest&&!(record.lakeTest.marks&4):undefined;
}
function evaluationHeard(index){
 if(evaluating&&index===evaluationWest&&!ferry.passenger)markEvaluation(4);
}
function evaluationWaded(x,z){
 if(evaluating&&!ferry.passenger&&evaluationReflectionHit(x,z))markEvaluation(2);
}
function evaluationCrossed(from,to){
 if(!evaluating)return;
 const m=record.lakeTest;
 if(from===evaluationWest)m.bank='far';
 else if(to===evaluationWest){
  const returned=m.bank==='far';m.bank='west';
  if(returned&&m.marks===7){
   m.closed=true;evaluating=false;saveBasin();
   showMenu('evaluated','Transfer verified','Return to title','');
   const slip=$('keys');
   for(const line of ['SOFTWARE ROOM   /   RETURN COPY','Red cart 043     ·     Lake transfer  3/3','Survey copy   043-B     94.11.18','B-02 cue sheet     Track 02 — boatman','Carton proof     lettering pending']){
    const row=document.createElement('span');row.textContent=line;slip.appendChild(row);
   }
   return;
  }
 }
 saveBasin();
}
function westRange(){
 const stop=ferry.docks[evaluationWest].stop,p=hero.position;
 return Math.hypot(p.x-stop.x,p.z-stop.z);
}
function evaluationFrame(dt){
 if(!evaluating||overlay||phase!=='desert'||ferry.passenger)return;
 if(!(record.lakeTest.marks&2)&&evaluationRippleTouches())markEvaluation(2);
 const atTowerSight=evaluationLand?.activeSight===evaluationLand?.westSight&&!!evaluationLand?.westSight;
 if((!atTowerSight&&westRange()>6.5)||record.lakeTest.marks&1){sightSeconds=0;return}
 const target=lookoutTarget.copy(towerBody.position);target.y+=35*towerBody.scale.y;
 target.project(camera);
 if(Math.abs(target.x)<.62&&Math.abs(target.y)<.90&&target.z>=-1&&target.z<=1&&canSeeTower())sightSeconds+=dt;
 else sightSeconds=0;
 if(sightSeconds>=.5)markEvaluation(1);
}
function evaluationInkKey(){
 return evaluating&&phase==='desert'&&!overlay&&!ferry.passenger&&westRange()<25?String(record.lakeTest.marks):'';
}
function paintEvaluation(ctx,w,h){
 if(!evaluationInkKey())return;
 const marks=record.lakeTest.marks,count=testObservations.filter((s,i)=>marks&(1<<i)).length;
 const active=Math.min(w,h*4/3),size=Math.min(h/240*9.5,active/26);
 const x=Math.round((w-active)/2+active*.055);
 // Clear the real prompt bounds, including a wrapped action at 240 rows.
 let bottom=h*.90;
 for(const id of ['hint','notice']){
  const line=$(id);
  if(!line.hidden&&line.textContent)bottom=Math.min(bottom,screenRect(line).top-size*.72);
 }
 const y=Math.max(h*.23,bottom-size*4.65);
 ctx.save();ctx.textAlign='left';ctx.textBaseline='top';ctx.font=size+'px Register,sans-serif';
 const width=Math.max(...testObservations.map(s=>ctx.measureText(s).width))+size*2;
 ctx.fillStyle='rgba(16,24,16,.625)';ctx.fillRect(x-size*.5,y-size*.35,width+size,5.1*size);
 ctx.font=size+'px Survey,serif';ctx.fillStyle='#eddaad';ctx.fillText(count===3?'Lake transfer complete     3/3':'Lake transfer     '+count+'/3',x,y);
 ctx.font=size+'px Register,sans-serif';
 testObservations.forEach((line,i)=>{
  const checked=!!(marks&(1<<i)),top=y+size*(1.24+i*1.12);
  ctx.strokeStyle='#c8b991';ctx.lineWidth=Math.max(1,h/240);ctx.strokeRect(x+1,top+size*.22,size*.54,size*.54);
  if(checked){ctx.strokeStyle='#e8cc87';ctx.lineWidth=Math.max(1,h/200);ctx.beginPath();ctx.moveTo(x+2,top+size*.48);ctx.lineTo(x+size*.28,top+size*.69);ctx.lineTo(x+size*.72,top+size*.13);ctx.stroke()}
  ctx.fillStyle=checked?'#ccceac':'#f2ead4';ctx.fillText(line,x+size,top);
 });ctx.restore();
}
