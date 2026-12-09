'use strict';

const limeRow={id:'lime-row',name:'Lime Row',d:12,lane:7,x:26.53,z:17.80};
const kettleBank={id:'kettle-bank',name:'Kettle Bank',d:11,lane:-15,x:19.16,z:38.55};
const bankCrossing=10;
let quarrySettlements=null;
function settlementPlace(p){
 return [limeRow,kettleBank].find(s=>Math.hypot(p.x-s.x,p.z-s.z)<8);
}
function settlementReserve(x,z){
 if(Math.hypot(x-21,z-45)<5)return true;
 if(Math.hypot(x-limeRow.x,z-limeRow.z)<9||Math.hypot(x-kettleBank.x,z-kettleBank.z)<9)return true;
 const lane=(14*(x-13)-46*(z-21))/quarryRun;
 const along=(46*(x-13)+14*(z-21))/quarryRun;
 return Math.abs(along-bankCrossing)<1.75&&lane>-16&&lane<8;
}

function settlementHouse(root,d,lane,width,depth,kettle,lot){
 const p=quarryRailPoint(d,lane),y=sandHeight(p.x,p.z);
 const h=kettle?1.95:2.65,crest=kettle?.71:1.11;
 const tint=tileNoise(lot,kettle?1:0,record.seed+159),mortar=kettle?0xb1a37f:0xa29782;
 const tile=kettle?(tint<.5?0x704737:0x824e3d):(tint<.5?0x596361:0x5e6556);
 const facade=group(p.x,y,p.z,root);
 facade.rotation.y=quarryYaw+(kettle?Math.PI:0);
 const footing=Math.min(sandHeight(p.x-1.4,p.z),sandHeight(p.x+1.4,p.z),
  sandHeight(p.x,p.z-1.4),sandHeight(p.x,p.z+1.4))-y;
 box(0,(h+footing-.23)/2,0,width,h-footing+.23,depth,mortar,facade,true);
 const roof=geo('settlement gable',()=>{
  const section=new THREE.Shape();
  section.moveTo(-.5,0);section.lineTo(0,1);section.lineTo(.5,0);section.closePath();
  const g=new THREE.ExtrudeGeometry(section,{depth:1,bevelEnabled:false});g.translate(0,0,-.5);
  return g;
 });
 mesh(roof,tile,0,h,0,facade).scale.set(width+.43,crest,depth+.45);
 box(0,h-.035,depth*.50+.19,width+.46,.09,.16,0x574b3b,facade);
 box(-.27*width,h+crest*.55,-.24*depth,.40,1.45,.48,0x736555,facade,true);
 box(-.27*width,h+crest*.55+.73,-.24*depth,.54,.11,.58,0x584f45,facade);
 box(.06,.77,depth*.5+.015,.78,1.55,.045,kettle?0x47605a:0x61503d,facade);
 const window=box(.31*width,1.37,depth*.5+.026,.55,.54,.069,0x453d33,facade);
 box(.31*width,1.09,depth*.5+.079,.68,.086,.19,0x6e5742,facade);
 box(-.27*width,1.21,depth*.5+.035,.35,.72,.12,kettle?0x926249:0xa38e64,facade);
 solid(p.x,p.z,width,depth,facade.rotation.y);
 return window;
}

function buildSettlements(){
 const root=group(),windows=[],residents=[];
 const lamplight=new THREE.MeshLambertMaterial({color:0xcb9854});
 const anchored=(d,lane)=>{const p=quarryRailPoint(d,lane);return group(p.x,sandHeight(p.x,p.z),p.z,root)};
 for(const [d,lane,w,depth] of [[5,8.3,3.3,3.1],[11,10,4.3,3.6],[16,8.9,3.8,3.3]])
  windows.push(settlementHouse(root,d,lane,w,depth,false,d));
 for(const [d,lane,w,depth] of [[5,-16,3.7,3.0],[11,-18,4.1,3.2],[17,-16,3.6,3.0]])
  windows.push(settlementHouse(root,d,lane,w,depth,true,d));
 for(const [lane,color] of [[6,0xb19a79],[-13.5,0xa28a69]]){
  const path=[4,10,18].map(d=>{const p=quarryRailPoint(d,lane);return [p.x,p.z]});
  quarryStrip(root,path,0,1.25,color);
 }
 const approach=[6,3,-4.4,-7.6,-11,-13.5].map(lane=>{
  const {x,z}=quarryRailPoint(bankCrossing,lane);return [x,z];
 });
 quarryStrip(root,approach.slice(0,3),0,1.15,0xab9475);
 quarryStrip(root,approach.slice(3),0,1.15,0xab9475);

 // There is just one latch. Once released it stays down across saves.
 const hinge=anchored(bankCrossing,-7.66);hinge.rotation.y=quarryYaw;
 const bridge=group(0,.08,0,hinge),deck=3.32;
 for(let i=0;i<8;i++){
  const x=(i+.5)*deck/8;
  const p=quarryRailPoint(bankCrossing,x-7.66);
  box(x,sandHeight(p.x,p.z)-hinge.position.y,0,deck/8+.012,.105,1.8,i%3===0?0x977352:0x715742,bridge);
 }
 for(const z of [-.84,.84])box(deck/2,.23,z,deck,.13,.11,0x55483a,bridge);
 const lock=anchored(bankCrossing,-8.52);lock.rotation.y=quarryYaw;
 box(0,.54,0,.29,1.22,.26,0x615340,lock);
 const paddle=box(.20,.89,0,.69,.13,.12,0xa77949,lock);
 const draw=Boolean(record.bankFootbridge);
 const opposite=anchored(bankCrossing,-4.04);opposite.rotation.y=quarryYaw;
 const repair=group(-.08,.085,.93,opposite);
 box(0,0,0,1.28,.17,.27,0xa77c4c,repair);
 box(.17,.11,0,.91,.065,.24,0xc29b61,repair).rotation.y=.12;
 const wheelMark=quarryStrip(root,[9.0,9.5,10.45,11.6].map(d=>{
  const p=quarryRailPoint(d,-6.42);return [p.x,p.z];
 }),0,.13,0x6c5946);
 wheelMark.position.y=.025;
 quarrySettlements={root,bridge,paddle,draw:Number(draw),residents,windows,lamplight,repair,wheelMark};
 // The lit window material belongs to this landscape and is shared across all its houses.
 root.userData.settlementLight=lamplight;
 target(lock.position.x,lock.position.z,()=>record.bankFootbridge?'':'E · Release the bridge catch',()=>{
  record.bankFootbridge=true;saveBasin();liftWorkSound('gate');
 },1.46);
 // The tall drying frames and the kettle make each bank legible from the other.
 const drying=anchored(13.8,7.3);drying.rotation.y=quarryYaw;
 for(const x of [-1.18,1.18])box(x,1.09,0,.16,2.21,.16,0x634f40,drying);
 box(0,1.98,0,2.48,.11,.13,0x76604a,drying);
 for(const [x,h,c] of [[-.69,1.18,0xbb9d6d],[.04,1.52,0xc9b794],[.76,.92,0xa27a60]])
  box(x,1.92-h*.5,0,.53,h,.053,c,drying).rotation.x=.10;
 const hearth=anchored(14,-14.6);
 const pot=geo('bank soup pot',()=>new THREE.CylinderGeometry(.55,.43,.62,8));
 mesh(pot,0x534b41,0,.52,0,hearth);
 mesh(geo('bank pot lid',()=>new THREE.CylinderGeometry(.57,.60,.085,8)),0x807463,0,.865,0,hearth);
 box(0,.15,0,1.53,.29,1.23,0x997a5d,hearth,true);solid(hearth.position.x,hearth.position.z,1.53,1.23);

 function resident(name,job,stops,coat,skin,hat,line){
  const figure=anchored(...stops[0]),rig=buildFreightWorker(figure,coat,skin,hat,job);
  const anchor={x:figure.position.x,z:figure.position.z};
  target(anchor.x,anchor.z,()=> 'E · Talk to '+name,()=>talkAt(name,anchor,...line()),1.75);
  targets.at(-1).attention=true;
  residents.push({rig,target:targets.at(-1),anchor,stops:stops.map(([d,l])=>quarryRailPoint(d,l))});
 }
 resident('Mara','lime-mara',[[7,6],[12.8,6]],0x80624f,0xae8167,0x665446,()=>[
  record.bankFootbridge?'Tell Ivo he can carry his own kettle over now. Mine’s on.':
   'Ivo can smell our supper from his door. Getting here takes him half an hour.',
  record.headraceDrawn?'Someone’s let the race down. I can see where Dad dropped his wedge.':
   'When the mill runs, you can hear it through the cups.'
 ]);
 resident('Ivo','kettle-ivo',[[12.5,-13.1],[bankCrossing,-8.9]],0x526c69,0x9e7357,0x5a5146,()=>[
  record.bankBoardDelivered?'I left the board on her side. She can still tell me how to lay it from all the way over there.':
   record.bankFootbridge?'Fetch my saw? No, no. I was talking to myself.':
   'Look at the catch. They painted right over the hinge. It’ll pull if you put your weight on it.'
 ]);
 resident('Bess','kettle-bess',[[7,-13.5],[11,-13.5]],0x9b7858,0xbb8f6a,0x80633c,()=>[
  record.headraceDrawn?'Would you look at that. Those are wheel marks under the water.':
   'The tubs go up empty. If you want to get beside them there’s a place to stand behind the wall.'
 ]);
 tickSettlements(0);
}

function tickSettlements(dt){
 const district=quarrySettlements;
 if(district?.root.parent!==world)return;
 if(record.bankFootbridge)district.draw=Math.min(1,district.draw+dt*.80);
 district.bridge.rotation.z=1.36*(1-THREE.MathUtils.smoothstep(district.draw,0,1));
 district.paddle.rotation.z=record.bankFootbridge?-.74:.2;
 district.repair.visible=Boolean(record.bankBoardDelivered);
 district.wheelMark.visible=(quarryWorks?.draw??0)>.88;
 if(hero&&Math.hypot(hero.position.x-22,hero.position.z-26)>105)return;
 for(const [i,resident] of district.residents.entries()){
  const {rig,stops,anchor,target}=resident,figure=rig.figure;
  // Long stops at actual places of work, with a short walk between.
  const beat=((elapsed+i*13+(record.seed%19))%54)/54;
  const t=THREE.MathUtils.smoothstep(beat,.28,.45)-THREE.MathUtils.smoothstep(beat,.74,.93);
  const walkingTo=(beat>.28&&beat<.45),walkingBack=(beat>.74&&beat<.93);
  if(yardTalk?.anchor===anchor)continue;
  // Change Ivo's route back at his starting point to avoid moving him
  // underneath the player when the latch drops midway through a round.
  if(i===1&&t===0)resident.crosses=district.draw>=1;
  if(resident.crosses&&t>=.999&&!record.bankBoardDelivered){
   record.bankBoardDelivered=true;saveBasin();
  }
  const end=resident.crosses?quarryRailPoint(bankCrossing,-4.04):stops[1];
  figure.position.x=anchor.x=target.x=THREE.MathUtils.lerp(stops[0].x,end.x,t);
  figure.position.z=anchor.z=target.z=THREE.MathUtils.lerp(stops[0].z,end.z,t);
  figure.position.y=sandHeight(anchor.x,anchor.z);
  const stride=walkingTo||walkingBack?Math.sin(elapsed*7.8)*.31:0;
  figure.rotation.y=Math.atan2(end.x-stops[0].x,end.z-stops[0].z)+(beat>.74?Math.PI:0);
  for(let j=0;j<2;j++){
   const swing=j===0?stride:-stride;
   rig.legs[j].rotation.x=swing;rig.arms[j].rotation.x=-swing*.68;
   rig.knees[j].rotation.x=Math.max(0,-swing)*.75;
  }
  rig.head.rotation.y=.19*Math.sin(elapsed*.67+i);
 }
 const lit=nightSky||Math.floor(elapsed/54)%3===2;
 for(const pane of district.windows)pane.material=lit?district.lamplight:materials.get(0x453d33+':false');
}

function bankBridgePassable(along){
 return Math.abs(along-bankCrossing)<.64&&quarrySettlements?.root.parent===world&&quarrySettlements.draw>=1;
}
