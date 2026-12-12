'use strict';

// Coordinates exist before discovery. The cartridge writes a name only when
// the surveyor arrives. Short lengths of cart road appear as they are walked.
const freightChartYard={id:'brake-yard',name:'Brake yard',x:8,z:10};
const freightChartGate={id:'meal-shutter',name:'Road shutter',x:46,z:1};
const freightChartShed={id:'receiving-shed',name:'Receiving shed',x:57,z:4};
let nextFreightSurveyReading=0;
function closeFreightPlace(p){
 if(Math.hypot(p.x-59,p.z-34)<12)return {id:'upper-quarry',name:'The split quarry',x:59,z:34};
 if(Math.abs(p.z-6)>17||p.x< -2||p.x>69)return null;
 if(Math.hypot(p.x-8,p.z-10)<8.1)return freightChartYard;
 if(Math.hypot(p.x-46,p.z-1)<4.4)return freightChartGate;
 if(Math.hypot(p.x-57,p.z-4)<6.1)return freightChartShed;
 return null;
}
function chartCartRuts(p,dt){
 nextFreightSurveyReading-=dt;if(nextFreightSurveyReading>0)return;nextFreightSurveyReading=.42;
 if(p.x<7||p.x>61||p.z< -4||p.z>16)return;
 const old=record.cartRoadReadings||0;
 let seen=old;
 // Two readings per leg keep a view of the far shed from filling in a road
 // the player has never walked. Bits describe locations, not quest stages.
 for(let i=0;i<inlandDispatchRoute.length-1;i++){
  const [ax,az]=inlandDispatchRoute[i],[bx,bz]=inlandDispatchRoute[i+1];
  for(let j=0;j<2;j++){
   const t=.25+.5*j,bit=1<<(2*i+j);
   if(!(seen&bit)&&Math.hypot(p.x-ax-(bx-ax)*t,p.z-az-(bz-az)*t)<3.15)seen|=bit;
  }
 }
 if(seen!==old){record.cartRoadReadings=seen;saveBasin()}
}
function drawLearnedRoad(ctx,X,Z){
 if(!record.cartRoadReadings)return;
 ctx.save();ctx.lineWidth=2;ctx.strokeStyle='#a98c61';ctx.beginPath();
 for(let i=0;i<inlandDispatchRoute.length-1;i++){
  const [ax,az]=inlandDispatchRoute[i],[bx,bz]=inlandDispatchRoute[i+1];
  for(let j=0;j<2;j++){
   if(!(record.cartRoadReadings&(1<<(i*2+j))))continue;
   const start=.5*j,end=start+.5;
   ctx.moveTo(X(ax+(bx-ax)*start),Z(az+(bz-az)*start));
   ctx.lineTo(X(ax+(bx-ax)*end),Z(az+(bz-az)*end));
  }
 }
 ctx.stroke();ctx.restore();
}
function rememberIntakeDoor(side){
 const id='drain/'+side;
 if(record.survey[id])return;
 const d=intakeShore[side];
 record.survey[id]={name:side==='intake'?'Intake headwall':'Relief outlet',x:Math.round(d.x),z:Math.round(d.z)};
 saveBasin();
}
const freightPads=[
 // Centre and half extents of the compacted work yards. These are measured
 // in the same signed field coordinates as the cart ruts and the hero.
 [8,8,3.9,2.95],[2.0,12.5,2.4,2.5],[15.4,14.1,2.15,2.1],
 [46.3,1,1.7,2.35],[57.65,4.25,4.25,3.52]
];
function freightGroundWeight(x,z){
 if(x< -7||x>69||z< -9||z>24)return 0;
 let edge=Infinity;
 for(const [cx,cz,hw,hd] of freightPads)
  edge=Math.min(edge,Math.hypot(Math.max(0,Math.abs(x-cx)-hw),Math.max(0,Math.abs(z-cz)-hd)));
 for(let i=1;i<inlandDispatchRoute.length;i++){
  const [ax,az]=inlandDispatchRoute[i-1],[bx,bz]=inlandDispatchRoute[i];
  const dx=bx-ax,dz=bz-az,t=THREE.MathUtils.clamp(((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz),0,1);
  edge=Math.min(edge,Math.hypot(x-ax-t*dx,z-az-t*dz)-1.40);
 }
 return 1-THREE.MathUtils.smoothstep(edge,0,4.6);
}
function freightEarthwork(x,z,natural){
 const amount=freightGroundWeight(x,z);
 // A team could hold a loaded handcart on this grade. The uncut dunes
 // still vary with the save on both sides of the earthwork.
 return amount?THREE.MathUtils.lerp(natural,.40-(x-8)*.017,amount):natural;
}
function drawSurveyRule(ctx,w,scale){
 if(!record.freightSurveyRule)return;
 const budget=96,decade=10**Math.floor(Math.log10(budget/scale));
 const choices=[1,2,5,10].map(n=>decade*n);
 const paces=choices.filter(n=>n*scale<=budget).pop()||decade;
 const width=paces*scale,right=w-16,left=right-width,top=18;
 ctx.save();ctx.font='600 24px Register, sans-serif';ctx.textAlign='right';ctx.textBaseline='top';
 if(!record.freightSurveyMatched){
  // Fen's rule unfolds across the sheet. Once matched to the foundry pins,
  // the surveyor can copy its graduations onto the map and leave it in the bed.
  ctx.fillStyle='#9d5742';ctx.fillRect(left,top,width,8);
  ctx.fillStyle='#d6b882';ctx.fillRect(left+width*.5-2,top+2,4,4);
 }else{
  ctx.fillStyle='#c5b594';ctx.fillRect(left,top+6,width,2);
 }
 ctx.fillStyle='#e2cfaa';
 for(let i=0;i<=4;i++)ctx.fillRect(left+width*i/4-1,top+(i%2?4:0),2,i%2?4:8);
 ctx.fillText(paces+' paces',right,top+11);
 ctx.restore();
}
