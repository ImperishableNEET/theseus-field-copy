'use strict';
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
   m.closed=true;evaluating=false;
  }
 }
 saveBasin();
}
function westRange(){
 const stop=ferry.docks[evaluationWest].stop,p=hero.position;
 return Math.hypot(p.x-stop.x,p.z-stop.z);
}
function evaluationFrame(dt){
 sampleLakeNavigation(dt);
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
