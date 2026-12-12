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
 const tint=tileNoise(lot,kettle?1:0,record.seed+159);
 const h=kettle?1.91+tint*.22:2.69+tint*.22,crest=kettle?1.09:.79;
 const mortar=kettle?0xb9a784:0xc9bea3,trim=kettle?0x67513d:0x998a70;
 const tile=kettle?(tint<.5?0x704737:0x824e3d):(tint<.5?0x596361:0x5e6556);
 const facade=group(p.x,y,p.z,root);
 facade.rotation.y=quarryYaw+(kettle?Math.PI:0);
 const footing=Math.min(sandHeight(p.x-1.4,p.z),sandHeight(p.x+1.4,p.z),
  sandHeight(p.x,p.z-1.4),sandHeight(p.x,p.z+1.4))-y;
 const front=depth*.5;
 box(0,(h+footing-.23)/2,0,width,h-footing+.23,depth,mortar,facade);
 const roof=fieldGableGeometry(kettle?-.22:0);
 const cap=mesh(roof,tile,0,h,0,facade);
 if(kettle){
  cap.scale.set(width+.52,crest,depth+.50);
  // Timber frames and a sheltered bench face the bank path.
  for(const x of [-.46,0,.46])box(x*width,h*.5,front,.13,h+.04,.16,trim,facade);
  box(-.22*width,h*.53,front+.06,Math.hypot(width*.41,h*.84),.12,.11,trim,facade).rotation.z=.93;
  box(-.24*width,1.85,front+.26,width*.51,.12,.76,tile,facade).rotation.x=.22;
  for(const x of [-.40,-.10])box(x*width,.23,front+.39,.11,.46,.14,trim,facade);
  box(-.25*width,.47,front+.39,width*.40,.14,.38,0x94704e,facade);
 }else{
  cap.rotation.y=Math.PI*.5;
  cap.scale.set(depth+.42,crest,width+.36);
  // Lime-washed quarriers' cottages have deep sills and raised stone entry steps.
  box(0,footing+.17,0,width+.07,.31,depth+.07,0x837765,facade,true);
  box(0,h-.09,front+.10,width+.24,.13,.23,trim,facade);
  box(-.28*width,h+.54,-.19*depth,.54,1.34,.53,trim,facade,true);
  box(-.28*width,h+1.21,-.19*depth,.68,.13,.66,0x726553,facade);
  box(.02,.10,front+.22,1.08,.24,.44,trim,facade);
  box(.02,1.67,front+.055,1.01,.19,.17,trim,facade);
  box(-.27*width,1.47,front+.05,.53,.66,.08,0x746454,facade);
  box(-.27*width,1.12,front+.12,.68,.11,.26,trim,facade);
 }
 box(.05,.82,front+.036,.76,1.62,.10,kettle?0x47605a:0x61503d,facade);
 const window=box(.30*width,1.37,front+.055,.57,.54,.074,0x453d33,facade);
 box(.30*width,1.08,front+.10,.74,.10,.24,trim,facade);
 box(.30*width,1.37,front+.102,.052,.54,.036,trim,facade);
 solid(p.x,p.z,width,depth,facade.rotation.y);
 const role=kettle?(lot===5?'kitchen':lot===11?'joinery':'pantry'):(lot===5?'laundry':lot===11?'bunk':'loom');
 registerFieldBuilding(facade,{id:(kettle?'kettle/':'lime/')+lot,role,front,doorX:.05});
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
 quarrySettlements=/** @type {{root: typeof root, bridge: typeof bridge, paddle: typeof paddle, draw: number, residents: typeof residents, windows: typeof windows, lamplight: typeof lamplight, repair: typeof repair, wheelMark: typeof wheelMark, laundry?: typeof laundry, clothes?: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshLambertMaterial>[], drying?: typeof drying}} */ ({root,bridge,paddle,draw:Number(draw),residents,windows,lamplight,repair,wheelMark});
 // The lit window material belongs to this landscape and is shared across all its houses.
 root.userData.settlementLight=lamplight;
 target(lock.position.x,lock.position.z,()=>record.bankFootbridge?'':'E · Release the bridge catch',()=>{
  record.bankFootbridge=true;saveBasin();liftWorkSound('gate');
 },1.46);
 // The tall drying frames and the kettle make each bank legible from the other.
 const drying=anchored(13.8,7.3);drying.rotation.y=quarryYaw;
 for(const x of [-1.18,1.18])box(x,1.09,0,.16,2.21,.16,0x634f40,drying);
 box(0,1.98,0,2.48,.11,.13,0x76604a,drying);
 const clothes=[];
 for(const [x,h,c] of [[-.69,1.18,0xbb9d6d],[.04,1.52,0xc9b794],[.76,.92,0xa27a60]]){
  const sheet=new THREE.PlaneGeometry(.53,h,1,3);
  ;(/** @type {THREE.BufferAttribute} */ (sheet.attributes.position)).setUsage(THREE.DynamicDrawUsage);
  sheet.boundingSphere=new THREE.Sphere(new THREE.Vector3(),h);
  const ink=new THREE.MeshLambertMaterial({color:c,side:THREE.DoubleSide});
  const fabric=new THREE.Mesh(sheet,ink);
  fabric.position.set(x,1.92-h*.5,0);
  fabric.userData.temporary=true;
  drying.add(fabric);
  clothes.push(fabric);
 }
 const hearth=anchored(14,-14.6);
 const pot=geo('bank soup pot',()=>new THREE.CylinderGeometry(.55,.43,.62,8));
 mesh(pot,0x534b41,0,.52,0,hearth);
 mesh(geo('bank pot lid',()=>new THREE.CylinderGeometry(.57,.60,.085,8)),0x807463,0,.865,0,hearth);
 box(0,.15,0,1.53,.29,1.23,0x997a5d,hearth,true);solid(hearth.position.x,hearth.position.z,1.53,1.23);

 function resident(name,job,home,coat,skin,hat,stops,line){
  const figure=anchored(...home),rig=buildFreightWorker(figure,coat,skin,hat,job);
  const anchor={x:figure.position.x,z:figure.position.z};
  const place={at:{point:home,task:'home'},home,stops,rig,anchor,path:[],stride:0,journeyDays:[]};
  target(anchor.x,anchor.z,()=> 'E · Talk to '+name,()=>talkAt(name,anchor,...line(place)),1.75);
  place.target=targets.at(-1);place.target.attention=true;
  place.carry=group(0,-.23,.07,rig.elbows[0]);
  residents.push(place);
  return place.carry;
 }
 const basket=resident('Mara','lime-mara',[7.1,7.25],0x80624f,0xae8167,0x665446,{
  dry:[13.3,5.6],shelter:[13.1,8.35],visit:[12.1,-13.5],wait:[10,4.6]
 },({at,trip})=>[
  trip?.task==='visit'||at.task==='visit'?'Mind the basket. The onions are on top so Ivo will leave the bread alone.':
   at.task==='wait'?'I can smell Ivo’s supper from here. With the catch up I have to go all the way round with mine.':
   at.task==='shelter'?'Get that basket under the sill. A wet cloth takes the flour through with it.':
   at.task==='home'?'My father painted that sill every autumn. Ivo did the last coat, and put his thumb in it.':
   'Bess gets the cloth with the red edge. It’s the only one she’ll send back folded.',
  record.headraceDrawn?'Someone’s let the race down. I can see where Dad dropped his wedge.':
   'When the mill runs, you can hear it through the cups.'
 ]);
 box(0,-.12,.03,.31,.20,.24,0x9a744c,basket);
 box(0,-.016,.03,.33,.043,.255,0xb29362,basket);
 box(-.08,.013,.03,.11,.026,.25,0xa76250,basket);
 for(const side of [-1,1])box(side*.105,.025,.03,.023,.087,.025,0x6b5640,basket);
 box(0,.067,.03,.23,.025,.025,0x6b5640,basket);
 const plane=resident('Ivo','kettle-ivo',[8.52,-18.75],0x526c69,0x9e7357,0x5a5146,{
  work:[8.1,-13.5],shelter:[8.52,-16.58],wait:[10.4,-9.4],repair:[10.35,-3.72],visit:[11.7,6]
 },({at,trip})=>[
  trip?.task==='repair'?'I cut this board from the old washstand. See the two nail holes? Hold it the other way round and you can still find the soap mark.':
   at.task==='visit'?'Mara’s got the small plane back. We’ve been lending it to each other for so long neither of us knows who bought it.':
   at.task==='wait'?'Look at the catch. They painted right over the hinge. It’ll pull if you put your weight on it.':
   at.task==='shelter'?'Too damp to fit it now. Wood swells first where you’ve just got it right.':
   record.bankBoardDelivered?'I left the board on her side. She can still tell me how to lay it from all the way over there.':
   'Bess says don’t leave shavings on the step. I keep the long ones for lighting her stove.'
 ]);
 const planeBody=group(0,0,0,plane);
 box(0,-.055,.03,.13,.1,.31,0x79523a,planeBody);
 box(0,-.112,.03,.13,.018,.31,0x625d50,planeBody);
 box(0,.026,.085,.07,.08,.073,0x865b39,planeBody);
 const repairBoard=box(.1,-.19,.065,.91,.07,.24,0xa77c4c,plane);repairBoard.rotation.z=.16;
 residents[1].repairBoard=repairBoard;
 residents[1].plane=planeBody;
 const cloth=resident('Bess','kettle-bess',[2.9,-15.05],0x9b7858,0xbb8f6a,0x80633c,{
  work:[12.7,-13.5],shelter:[15.16,-15.02],supper:[14.4,-13.45]
 },({at})=>[
  at.task==='supper'?'The dark spoon is Ivo’s. He keeps using mine and saying the split in it catches his lip.':
   at.task==='shelter'?'I hung Mara’s cloth on the latch. If the wind gets it again she can come ask the river for it.':
   at.task==='work'?'Leave the red-edged cloth folded. Mara can tell which corner you dried your hands on.':
   'I make two bowls whether I see Ivo at the window or not.',
  record.headraceDrawn?'Would you look at that. Those are wheel marks under the water.':
   'The tubs go up empty. If you want to get beside them there’s a place to stand behind the wall.'
 ]);
 box(0,-.125,.056,.25,.17,.12,0xbfac8b,cloth);
 box(.105,-.125,.121,.033,.17,.014,0x9d5145,cloth);
 const laundry=anchored(13.76,7);laundry.rotation.y=quarryYaw;
 box(0,.06,0,.51,.17,.44,0x7d6246,laundry);
 box(0,.15,0,.44,.08,.34,0xb6a382,laundry);
 box(.15,.15,.17,.045,.09,.036,0x9d5145,laundry);
 const shavings=anchored(8.1,-14.3);shavings.rotation.y=quarryYaw;
 for(let i=0;i<5;i++)box(.08*i,.035,.07*(i%2),.20,.045,.032,0xb99464,shavings).rotation.y=i*1.72;
 const spoons=anchored(14.4,-14.4);spoons.rotation.y=quarryYaw;
 for(const [x,color] of [[-.13,0x92704c],[.13,0x5c4937]]){
  box(x,.326,.25,.047,.038,.25,color,spoons);
  rock(x,.33,.39,.055,.023,.081,color,spoons);
 }
 const district=quarrySettlements;
 district.laundry=laundry;
 district.clothes=clothes;
 district.drying=drying;
 tickSettlements(0,true);
}

function settlementDestination(resident,index,minute,damp,bridge,initial=false){
 const {stops}=resident;
 let task='home';
 if(index===1&&bridge&&!record.bankBoardDelivered&&!initial)task='repair';
 else if(minute>=370&&minute<1200){
  if(damp)task='shelter';
  else if(index===0)task=minute>=620&&minute<734?(bridge?'visit':'wait'):'dry';
  else if(index===1){
   if(minute>=960&&minute<1100)task=bridge?(record.bankBoardDelivered?'visit':'work'):'wait';
   else task=!bridge&&minute<610?'wait':'work';
  }
  else task=minute>=690&&minute<830||minute>=970?'supper':'work';
 }
 const point=stops[task]??resident.home;
 const outcome=task==='repair'?1:task==='visit'?(index===0?2:3):0;
 return {point,task,outcome};
}

function settlementPath([fromD,fromLane],[toD,toLane]){
 const kettle=fromLane<-6,otherBank=kettle!==(toLane<-6);
 const fromPath=kettle?-13.5:6,toPath=toLane<-6?-13.5:6;
 const path=[];
 if(otherBank){
  if(Math.abs(fromD-bankCrossing)>.52)path.push([fromD,fromPath],[bankCrossing,fromPath]);
  // Step around the weighted catch and square up to the deck.
  const bridge=[[10.45,-9.3],[10.45,-7.9],[bankCrossing,-7.66],[bankCrossing,-4.04]];
  path.push(...(kettle?bridge:bridge.reverse()));
  if(Math.abs(toD-bankCrossing)>.52)path.push([bankCrossing,toPath],[toD,toPath]);
 }else if(Math.abs(toD-fromD)>.01&&Math.abs(toLane-fromLane)>.01){
  path.push([fromD,fromPath],[toD,toPath]);
 }
 path.push([toD,toLane]);
 return path.filter(([d,lane],i)=>{
  const previous=i===0?[fromD,fromLane]:path[i-1];
  return d!==previous[0]||lane!==previous[1];
 }).map(([d,lane])=>quarryRailPoint(d,lane));
}

function shakeQuarryLaundry(district){
 const rack=district.drying,p=rack.position;
 if(!hero||(district.clothBeat??-1)>elapsed||
    (hero.position.x-p.x)**2+(hero.position.z-p.z)**2>52**2)return;
 district.clothBeat=elapsed+.048;
 const wind=fieldWindAt(p.x,p.z);
 const pull=blendAt(wind.speed+wind.gust,1,15),sine=Math.sin(rack.rotation.y),cosine=Math.cos(rack.rotation.y);
 const along=wind.x*cosine-wind.z*sine,across=wind.x*sine+wind.z*cosine;
 for(let i=0;i<district.clothes.length;i++){
  const cloth=district.clothes[i],geo=cloth.geometry,points=geo.attributes.position;
  const {width,height}=geo.parameters;
  for(let row=1;row<=3;row++)for(let column=0;column<2;column++){
   const fall=row/3,weight=pull*fall*fall;
   const ripple=.28*Math.sin(elapsed*8.7+row*1.7+column*.91+i*.76);
   const lift=Math.abs(across)*(.38+ripple*.36);
   points.setXYZ(row*2+column,(column-.5)*width+height*.23*along*weight,
    height*(.5-fall+lift*weight),height*across*(.83+ripple)*weight);
  }
  points.needsUpdate=true;
  geo.computeVertexNormals();
 }
}
function tickSettlements(dt,initial=false){
 const district=quarrySettlements;
 if(district?.root.parent!==world)return;
 if(record.bankFootbridge)district.draw=Math.min(1,district.draw+dt*.80);
 district.bridge.rotation.z=1.36*(1-THREE.MathUtils.smoothstep(district.draw,0,1));
 district.paddle.rotation.z=record.bankFootbridge?-.74:.2;
 district.repair.visible=Boolean(record.bankBoardDelivered);
 district.wheelMark.visible=(quarryWorks?.draw??0)>.88;
 const time=Number.isFinite(record.fieldMinutes)?record.fieldMinutes:510;
 const minute=time%1440,day=Math.floor(time/1440);
 // The atmosphere samples the same front at the camera. Sample it at the
 // two banks here so travelling farther away can't change their weather.
 const damp=districtRain(22,28,time)>.18||districtWetness(22,28,time)>.58;
 for(const fabric of district.clothes)fabric.visible=!damp;
 district.laundry.visible=damp;
 if(!damp)shakeQuarryLaundry(district);
 const bridge=bankBridgePassable(bankCrossing);
 for(const [i,resident] of district.residents.entries()){
  const {rig,anchor,target}=resident,figure=rig.figure;
  const talking=yardTalk?.anchor===anchor;
  if(initial){
   resident.at=settlementDestination(resident,i,minute,damp,bridge,true);
   const p=quarryRailPoint(...resident.at.point);
   anchor.x=p.x;anchor.z=p.z;
   figure.rotation.y=quarryYaw+(resident.at.point[1]<-6?Math.PI*.5:-Math.PI*.5);
  }else if(!talking&&!resident.path.length){
   const next=settlementDestination(resident,i,minute,damp,bridge);
   const [d,lane]=resident.at.point,[nextD,nextLane]=next.point;
   if(d!==nextD||lane!==nextLane){
    resident.path=settlementPath(resident.at.point,next.point);
    resident.trip=next;
   }else resident.at=next;
  }
  let pace=0;
  if(!talking&&resident.path.length&&dt>0){
   const stop=resident.path[0],dx=stop.x-anchor.x,dz=stop.z-anchor.z;
   const dist=Math.hypot(dx,dz),step=Math.min(dist,dt*(resident.trip.task==='repair'?1.12:damp?.81:1.02));
   const x=anchor.x+dx*step/Math.max(.0001,dist),z=anchor.z+dz*step/Math.max(.0001,dist);
   const clear=fieldPlayerStepClear(anchor,x,z,.32)&&fieldActorStepClear(anchor,x,z,.32,resident);
   if(clear&&dist>.0001){
    figure.rotation.y=Math.atan2(dx,dz);
    anchor.x=x;anchor.z=z;
    const previous=Math.floor(resident.stride/Math.PI);
    resident.stride+=step*8.2;pace=.31;
    if(Math.floor(resident.stride/Math.PI)!==previous&&Math.hypot(anchor.x-hero.position.x,anchor.z-hero.position.z)<14)
     travelerStep(anchor.x,anchor.z,previous+1);
   }
   if(clear&&dist<=step+.0001){
    anchor.x=stop.x;anchor.z=stop.z;
    resident.path.shift();
    if(!resident.path.length){
     resident.at=resident.trip;resident.trip=null;
     const {outcome}=resident.at;
     if(outcome===1&&!record.bankBoardDelivered){
      record.bankBoardDelivered=true;district.repair.visible=true;saveBasin();
     }
     if(outcome&&resident.journeyDays[outcome]!==day&&hero&&Math.hypot(hero.position.x-anchor.x,hero.position.z-anchor.z)<8
        &&typeof recordDistrictEvent==='function'){
      resident.journeyDays[outcome]=day;
      recordDistrictEvent('journey',outcome===2?'kettle':'lime',outcome);
     }
    }
   }
  }
  figure.position.x=target.x=anchor.x;figure.position.z=target.z=anchor.z;
  const lane=(14*(anchor.x-13)-46*(anchor.z-21))/quarryRun;
  const along=(46*(anchor.x-13)+14*(anchor.z-21))/quarryRun;
  const deckHeight=bankBridgePassable(along)?Math.max(0,Math.min(1,(lane+7.66)*5,(-4.34-lane)*5))*.13:0;
  figure.position.y=sandHeight(anchor.x,anchor.z)+deckHeight;
  const carrying=resident.trip?.task??resident.at.task;
  resident.carry.visible=carrying!=='home'&&carrying!=='shelter';
  if(resident.repairBoard){
   resident.repairBoard.visible=carrying==='repair'&&!record.bankBoardDelivered;
   resident.plane.visible=!resident.repairBoard.visible;
  }
  if(talking&&hero)figure.rotation.y=Math.atan2(hero.position.x-anchor.x,hero.position.z-anchor.z);
  const work=!resident.path.length&&!talking&&['dry','work','supper'].includes(resident.at.task);
  if(work)figure.rotation.y=quarryYaw+(i===0?Math.PI*.5:-Math.PI*.5);
  const stride=Math.sin(resident.stride)*pace;
  for(let j=0;j<2;j++){
   const swing=j===0?stride:-stride;
   rig.legs[j].rotation.x=swing;rig.arms[j].rotation.x=-swing*.68;
   rig.knees[j].rotation.x=Math.max(0,-swing)*.75;
  }
  rig.arms[0].rotation.x=resident.carry.visible?-.29+(work?.14*Math.sin(elapsed*2+i):0):-.68*stride;
  rig.elbows[0].rotation.x=resident.carry.visible?-.8:0;
  rig.head.rotation.y=talking?0:.19*Math.sin(elapsed*.67+i);
  rig.head.rotation.x=work?.14:0;
 }
 const lit=minute>=1130||minute<420;
 for(const pane of district.windows)pane.material=lit?district.lamplight:materials.get(0x453d33+':false');
}

function onBankPlanks(x,z){
 const along=(46*(x-13)+14*(z-21))/quarryRun;
 if(!bankBridgePassable(along))return false;
 const lane=(14*(x-13)-46*(z-21))/quarryRun;
 return lane>=-7.66&&lane<=-4.34;
}
function bankBridgePassable(along){
 return Math.abs(along-bankCrossing)<.64&&quarrySettlements?.root.parent===world&&quarrySettlements.draw>=1;
}
