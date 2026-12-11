// One family or feeding flock per occupied tile. The homes belong to the terrain,
// so leaving a district and returning does not reroll its animals.
const fieldWildlifeKinds={
 sand:{kind:'hare',chance:.39,color:0x9c8065,shade:0xcab69d},
 wood:{kind:'hare',chance:.48,color:0x78604e,shade:0xb49a7f},
 orchard:{kind:'hare',chance:.58,color:0x87614f,shade:0xc7a68f},
 frostwood:{kind:'hare',chance:.51,color:0xafaaa3,shade:0xe9e5d8},
 cirque:{kind:'corvid',chance:.29,color:0x363e4b,shade:0x687481},
 frost:{kind:'hare',chance:.36,color:0xa9a29c,shade:0xe2d9cb},
 basalt:{kind:'corvid',chance:.43,color:0x383341,shade:0x675769},
 chalk:{kind:'corvid',chance:.43,color:0x3c3e46,shade:0x626974},
 copper:{kind:'corvid',chance:.4,color:0x453742,shade:0x80656b},
 tidal:{kind:'wader',chance:.51,color:0x9b8d70,shade:0xddd1a5,tidal:true},
 shore:{kind:'wader',chance:.87,color:0x736c59,shade:0xd0c09a}
};
const fieldWildlifeFaces=[
 [0,2,4],[0,4,3],[0,3,5],[0,5,2],
 [1,4,2],[1,3,4],[1,5,3],[1,2,5]
];

function wildlifeFooting(t,x,z,kind){
 if(Math.abs(x-t.i*tileSize)>tileSize/2-3||Math.abs(z-t.j*tileSize)>tileSize/2-3)return;
 if(t.site&&Math.hypot(x-t.site.x,z-t.site.z)<14)return;
 if(sites.some(s=>Math.hypot(s.x-x,s.z-z)<17)||Math.hypot(peak.x-x,peak.z-z)<19||settlementReserve(x,z))return;
 const shore=lakeDistance(x,z),channel=groundWeir(x,z,t.weirRoutes),y=sandHeight(x,z);
 const streamBank=channel&&channel.influence>.4&&channel.r>channel.halfWidth+.9&&channel.r<channel.halfWidth+6;
 const tidal=kind==='wader'&&groundBiome(x,z)==='tidal'&&y>-.58&&y<.66;
 if(kind==='wader'&&!(shore>1.01&&shore<1.46)&&!streamBank&&!tidal)return;
 if(shore<.98||channel&&channel.influence>.4&&channel.r<channel.halfWidth+.9)return;
 if(Math.abs(sandHeight(x+1,z)-y)>.65||Math.abs(sandHeight(x,z+1)-y)>.65)return;
 if(t.bodies.some(o=>{
  const dx=x-o.x,dz=z-o.z;
  return Math.abs(dx*o.cos-dz*o.sin)<o.w/2+.56&&Math.abs(dx*o.sin+dz*o.cos)<o.d/2+.56;
 }))return;
 return {x,y,z};
}

function buildFieldWildlife(t){
 const seeded=n=>tileNoise(t.i,t.j,2310+n);
 const roll=seeded(0),candidates=[];
 if(roll>=fieldWildlifeKinds.shore.chance)return;
 // A stratified search catches narrow banks without lining wildlife up on the grid.
 for(let n=0;n<25;n++){
  const x=t.i*tileSize+((n%5+seeded(n*2+1)*.68+.16)/5-.5)*tileSize;
  const z=t.j*tileSize+((Math.floor(n/5)+seeded(n*2+2)*.68+.16)/5-.5)*tileSize;
  const biome=groundBiome(x,z),wet=roll<fieldWildlifeKinds.shore.chance&&wildlifeFooting(t,x,z,'wader');
  const profile=fieldWildlifeKinds[wet&&biome!=='tidal'?'shore':biome];
  if(!profile||roll>=profile.chance)continue;
  const home=wet||wildlifeFooting(t,x,z,profile.kind);
  if(home)candidates.push({home,profile});
 }
 const banks=candidates.filter(c=>c.profile.kind==='wader'),available=banks.length?banks:candidates;
 if(!available.length)return;
 const {home,profile}=available[Math.floor(seeded(52)*available.length)];
 const count=profile.kind==='hare'?2:3,animals=[];
 const places=[home];
 for(let n=0;n<28;n++){
  const angle=seeded(53+n*2)*Math.PI*2,r=3+seeded(54+n*2)*14;
  const point=wildlifeFooting(t,home.x+Math.sin(angle)*r,home.z+Math.cos(angle)*r,profile.kind);
  if(point&&places.every(q=>Math.hypot(q.x-point.x,q.z-point.z)>1.25))places.push(point);
 }
 if(places.length<3)return;
 places.sort((a,b)=>Math.hypot(a.x-home.x,a.z-home.z)-Math.hypot(b.x-home.x,b.z-home.z));
 for(let n=0;n<Math.min(count,places.length-1);n++){
  const at=places[n],offset=seeded(111+n)*30;
  animals.push({at,from:at,to:at,time:0,duration:1,moving:false,spooked:false,offset,
   next:offset%5,yaw:offset,scale:.83+seeded(114+n)*.28});
 }
 const parts=profile.kind==='hare'?9:8,vertexCount=animals.length*parts*24;
 const geometry=new THREE.BufferGeometry();
 geometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array(vertexCount*3),3).setUsage(THREE.DynamicDrawUsage));
 const palette=profile.kind==='hare'?[0,0,1,1,1,0,0,0,0]:[0,1,0,2,0,0,2,2];
 const colors=new Float32Array(vertexCount*3),inks=[profile.color,profile.shade,0x987453].map(c=>new THREE.Color(c));
 for(let i=0;i<vertexCount;i++)inks[palette[Math.floor(i/24)%parts]].toArray(colors,i*3);
 geometry.setAttribute('color',new THREE.BufferAttribute(colors,3));
 const mesh=new THREE.Mesh(geometry,new THREE.MeshLambertMaterial({vertexColors:true}));
 mesh.name=profile.kind==='wader'?'Bank waders':profile.kind==='corvid'?'Ridge crows':'Field hares';
 mesh.frustumCulled=false;mesh.visible=false;mesh.userData.temporary=true;
 t.root.add(mesh);t.wildlife={home,profile,animals,places,mesh,clock:0,conditionAt:0,active:true};
}

function wildlifeDestination(t,flock,animal,p,scared){
 const {at}=animal;
 let bestScore=-Infinity,destination;
 for(const q of flock.places){
  const travel=Math.hypot(q.x-at.x,q.z-at.z);
  if(travel<1.8||!scared&&travel>6.5||flock.animals.some(a=>a!==animal&&a.to===q))continue;
  if(flock.profile.kind==='hare'){
   // Hares stay on passable ground for each leg of a run.
   let clear=true,last=at.y;
   for(let sample=1;sample<=Math.ceil(travel);sample++){
    const u=sample/Math.ceil(travel),step=wildlifeFooting(t,at.x+(q.x-at.x)*u,at.z+(q.z-at.z)*u,'hare');
    if(!step||Math.abs(step.y-last)>.55){clear=false;break}
    last=step.y;
   }
   if(!clear)continue;
  }
  const distance=Math.hypot(q.x-p.x,q.z-p.z);
  const depth=flock.profile.tidal?frontierTidalDepth(q.x,q.z):0;
  if(flock.profile.tidal&&depth>.36)continue;
  const feeding=flock.profile.tidal?1.4*blendAt(depth,.005,.095)*(1-blendAt(depth,.15,.33)):0;
  const score=scared?distance-travel*.19:
   Math.sin(q.x*15.4+q.z*20.6+animal.offset+flock.clock)*.8-travel*.12+feeding;
  if(score>bestScore){bestScore=score;destination=q}
 }
 return destination;
}

function tickFieldWildlife(t,p,dt){
 const flock=t.wildlife;
 if(!flock)return;
 const {home,profile,animals,mesh}=flock,range=Math.hypot(home.x-p.x,home.z-p.z);
 flock.clock+=dt;
 if(range>80){mesh.visible=false;return}
 if(flock.clock>=flock.conditionAt){
  const minute=(record.fieldMinutes??510)%1440;
  const daylight=minute>=365&&minute<1120,wetness=districtWetness(home.x,home.z),rain=districtRain(home.x,home.z);
  // Wet banks stay productive after rain. Hares shelter through heavy rain and
  // the hottest hours, while cold-country hares also feed at midday.
  flock.active=profile.kind==='wader'?daylight&&(wetness>.24||rain<.65):
   profile.kind==='corvid'?daylight&&rain<.76:
   rain<.82&&(minute<605||minute>925||profile===fieldWildlifeKinds.frost);
  flock.conditionAt=flock.clock+1.4;
 }
 // Let an observer finish watching an animal already in view as weather turns.
 if(!flock.active&&(!mesh.visible||range>34)){mesh.visible=false;return}
 mesh.visible=true;
 const hare=profile.kind==='hare',running=locomotion.speed>5.5,clock=flock.clock;
 const position=mesh.geometry.getAttribute('position');
 let vertex=0;
 for(const animal of animals){
  const distance=Math.hypot(animal.at.x-p.x,animal.at.z-p.z);
  const alarm=distance<(running?(hare?15:19):hare?3.8:5.1);
  if((!animal.moving&&clock>=animal.next)||(alarm&&!animal.spooked)){
   const target=wildlifeDestination(t,flock,animal,p,alarm);
   if(target){
    animal.from=animal.at;animal.to=target;animal.moving=true;animal.spooked=alarm;animal.time=0;
    const length=Math.hypot(target.x-animal.at.x,target.z-animal.at.z);
    animal.duration=Math.max(.58,length/(alarm?(hare?7.1:5.5):hare?1.65:1.1));
   }else{
    animal.next=clock+.8;
    animal.spooked=alarm;
   }
  }
  if(!alarm&&!animal.moving)animal.spooked=false;
  // An interrupted walk becomes a bolt from the current position.
  let flight=0,hop=0,wing=0;
  const rhythm=clock+animal.offset;
  if(animal.moving){
   animal.time+=dt;
   const u=Math.min(1,animal.time/animal.duration),a=animal.from,b=animal.to;
   const x=a.x+(b.x-a.x)*u,z=a.z+(b.z-a.z)*u;
   animal.at={x,y:sandHeight(x,z),z};
   const angle=Math.atan2(b.x-a.x,b.z-a.z),diff=angle-animal.yaw;
   animal.yaw+=Math.atan2(Math.sin(diff),Math.cos(diff))*Math.min(1,dt*8);
   if(!hare&&(animal.spooked||profile.kind==='corvid')){
    flight=Math.sin(Math.PI*u)*(animal.spooked?3.6:1.2);
    wing=Math.sin(rhythm*22)*.65;
   }else if(hare)hop=Math.abs(Math.sin(animal.time*(animal.spooked?12:7)))*(animal.spooked?.28:.13)*Math.sin(Math.PI*u);
   else hop=Math.abs(Math.sin(animal.time*10))*.032;
   if(u===1){
    animal.at=b;animal.moving=false;
    animal.next=clock+(animal.spooked?5.7:2.8)+1.6*(1+Math.sin(rhythm));
   }
  }else if(distance<(hare?8:10.5)){
   const diff=Math.atan2(p.x-animal.at.x,p.z-animal.at.z)-animal.yaw;
   animal.yaw+=Math.atan2(Math.sin(diff),Math.cos(diff))*Math.min(1,dt*3);
  }
  const feed=animal.moving||distance<(hare?8:10.5)?0:Math.max(0,Math.sin(rhythm*2.2))**4;
  vertex=poseFieldWildlife(position,vertex,animal,profile.kind,flight+hop,wing,feed);
 }
 position.needsUpdate=true;mesh.geometry.computeVertexNormals();
}

function poseFieldWildlife(position,vertex,animal,kind,lift,wing,feed){
 const {at,scale,yaw}=animal,cs=Math.cos(yaw),sn=Math.sin(yaw);
 const y=at.y+lift;
 // Each solid is an eight-face spindle. A tile's animals share one mesh.
 function part(x,h,z,w,r,d,tilt=0){
  const tips=[[x+w,h+tilt,z],[x-w,h-tilt,z],[x,h+r,z],[x,h-r,z],[x,h,z+d],[x,h,z-d]];
  for(const face of fieldWildlifeFaces)for(const i of face){
   const [px,py,pz]=tips[i];
   position.setXYZ(vertex++,at.x+(px*cs+pz*sn)*scale,y+py*scale,at.z+(pz*cs-px*sn)*scale);
  }
 }
 if(kind==='hare'){
  part(0,.29,-.045,.24,.255,.43);
  part(0,.38-feed*.13,.30,.16,.157,.21);
  part(0,.30-feed*.13,.46,.102,.084,.13);
  part(0,.29,-.44,.11,.11,.13);
  part(-.086,.61-feed*.19,.28,.064,.205,.066,-.057);
  part(.086,.64-feed*.19,.26,.064,.225,.066,.053);
  part(-.145,.11,-.19,.112,.104,.23);
  part(.145,.11,-.19,.112,.104,.23);
  part(0,.082,.29,.15,.076,.18);
 }else{
  const wader=kind==='wader',body=wader?.43:.31,long=wader?.28:.19,head=body+long-feed*long*1.35;
  const flying=lift>.08,spread=flying?(wader?.53:.65):.18;
  part(0,body,0,.18,.15,.35);
  part(0,head-.03,.22,.104,.104,.13);
  part(0,(body+head)*.5,.2,.074,long*.58,.096);
  part(0,head-.07,.35,.053,.052,wader?.19:.11);
  part(spread*.87,body+.03+wing*spread*.7,-.08,spread,.062,flying?.21:.25,wing*spread);
  part(-spread*.87,body+.03+wing*spread*.7,-.08,spread,.062,flying?.21:.25,-wing*spread);
  part(-.074,flying?body-.12:body*.32,flying?-.29:.015,.025,flying?.024:body*.33,flying?.21:.034);
  part(.074,flying?body-.12:body*.32,flying?-.29:.015,.025,flying?.024:body*.33,flying?.21:.034);
 }
 return vertex;
}

// Field horses live in the outdoor scene. A ridden horse belongs to the
// rider, so unloading its home tile can never remove it from under them.
let riding=null,grazingDelay=0,horseSocialAt=0;
const fieldHorses=new Set(),borrowedHorses=new Set();
function clearFieldHorses(){
 riding=null;grazingDelay=0;horseSocialAt=0;fieldHorses.clear();borrowedHorses.clear();
}
// Save the origin, not rolled stats. Tack and permission are separate from breeding.
const horseBreeds=[
 {name:'Basin cob',stride:1,turn:1,recover:1,width:1},
 {name:'Hill pony',stride:.93,turn:1.11,recover:1.09,width:.94},
 {name:'Reed runner',stride:1.07,turn:.94,recover:.96,width:.91},
 {name:'Quarry draught',stride:1.04,turn:.89,recover:1.04,width:1.12}
];
function horseIdentity(id){
 let hash=0;
 for(const c of id)hash=(Math.imul(hash,31)+c.charCodeAt(0))|0;
 const roll=n=>tileNoise(hash,47,n);
 const player=id==='survey',owned=id==='quarry-mara',wild=!player&&!owned&&id!=='station'&&roll(1)<.43;
 const breed=horseBreeds[player?0:owned?3:1+Math.floor(roll(2)*3)];
 const age=4+Math.floor(roll(3)*14),sex=roll(4)<.5?'female':'male';
 const gelded=sex==='male'&&!wild&&roll(5)<.82;
 const nature=player?'Steady':['Steady','Keen','Wary'][Math.floor(roll(6)*3)];
 return {id,breed,age,sex,gelded,nature,wild,training:(player||owned)?.92:wild?.10:.37,owner:owned?'Mara':player?'player':null,
  coat:player?0xa45432:[0x59372d,0xb57642,0x594e47,0xc6b99f,0x904328][Math.floor(roll(7)*5)],
  response:nature==='Keen'?1.12:nature==='Wary'?.94:1,
  recovery:breed.recover*(age>14?.94:1)};
}
function makeFieldHorse(x,z,yaw,key,id=key??'survey'){
 const traits=horseIdentity(id);
 const root=group(x,fieldStandingHeight(x,z),z),body=group(0,1.14,0,root);
 root.name='Basin horse';root.rotation.y=yaw;
 body.scale.x=traits.breed.width;
 const bay=traits.coat,shade=0x703a2a,mane=0x39262a,flax=0xedd6ac,brass=0xe3b358;
 const shadow=rock(0,.02,0,.54,.023,1.13,0x675343,root);
 rock(0,0,0,.49,.49,1.09,bay,body);
 rock(0,.025,.56,.48,.49,.52,bay,body);
 rock(0,.02,-.54,.46,.52,.48,bay,body);
 const neck=group(0,.12,-.61,body);
 rock(0,.34,-.2,.31,.66,.37,bay,neck).rotation.x=-.55;
 rock(0,.48,-.022,.18,.63,.2,mane,neck).rotation.x=-.55;
 const head=group(0,.79,-.48,neck);
 rock(0,0,0,.245,.32,.36,bay,head).rotation.x=-.35;
 rock(0,-.135,-.244,.194,.23,.39,bay,head).rotation.x=-.53;
 rock(0,-.28,-.51,.2,.155,.193,shade,head);
 rock(0,-.02,-.37,.069,.06,.29,flax,head).rotation.x=-.6;
 rock(0,.215,-.18,.18,.12,.2,mane,head);
 const tail=group(0,.23,.94,body);
 rock(0,-.41,.18,.139,.55,.19,mane,tail).rotation.x=-.41;
 rock(0,-.78,.29,.16,.35,.15,mane,tail).rotation.x=-.17;
 if(!traits.wild){
 rock(0,.415,.06,.505,.127,.53,0x366269,body);
 rock(0,.5,.065,.42,.105,.36,0x50342b,body);
 }
 const legs=[],ears=[];
 for(const s of [-1,1]){
  const ear=group(s*.145,.23,.034,head);
  cone(0,.11,0,.091,.298,bay,5,ear).rotation.z=-s*.3;
  ears.push(ear);
  rock(s*.204,.055,-.155,.045,.053,.057,0x211b20,head);
  rock(s*.148,-.266,-.61,.035,.039,.048,mane,head);
  if(!traits.wild){
  box(s*.216,-.116,-.205,.028,.043,.575,mane,head).rotation.x=-.48;
  rock(s*.208,-.215,-.416,.046,.049,.049,brass,head);
  box(s*.435,.181,.065,.061,.43,.76,0x366269,body);
  box(s*.471,.018,.065,.018,.054,.755,brass,body);
  box(s*.47,.206,-.204,.042,.52,.08,shade,body);
  }
  for(const end of [-1,1]){
   const upper=group(s*.259,-.013,end*.59,body),lower=group(0,-.573,0,upper);
   rock(0,-.181,0,.194,.403,end>0?.255:.203,bay,upper);
   taper(upper,0,-.431,0,.115,.081,.315,1.21,shade,6);
   taper(lower,0,-.206,0,.091,.063,.459,1.12,mane,6);
   taper(lower,0,-.407,0,.077,.092,.122,1.1,flax,6);
   taper(lower,0,-.488,-.031,.096,.117,.127,1.29,0x332b2b,6);
   legs.push({upper,lower,s,end});
  }
 }
 packHeroJoints([body,neck,head,tail,...ears,...legs.flatMap(l=>[l.upper,l.lower])],'basin horse/'+bay+'/'+(traits.wild?'bare/':'tack/'));
 const h={traits,bond:readHorseBond(traits),stormFear:0,weatherFatigue:0,wetness:0,pasture:{x,z,goal:null,tryAt:elapsed+5,attempt:0},calm:0,graze:0,grazeAt:0,grazeFor:0,root,body,neck,tail,legs,ears,shadow,key,home:key,cycle:0,offset:x+z,
  stamina:5,burst:0,cooldown:0,rest:0,flash:0,reverse:false,brakeTime:0,lean:0,
  refusal:0,landed:0,lift:0,checkCart:0,roadAt:0,roadTurn:0,pacing:null,jump:null};
 fieldHorses.add(h);return h;
}
function horseFooting(x,z,y){
 const ground=fieldStandingHeight(x,z);
 return canWalk(x,z)&&Math.abs(ground-y)<.45&&horseDepth(x,z,ground)<.34;
}
function horseStand(x,z,yaw){
 const y=fieldStandingHeight(x,z),dx=Math.sin(yaw)*.85,dz=Math.cos(yaw)*.85;
 return horseFooting(x,z,y)&&horseFooting(x+dx,z+dz,y)&&horseFooting(x-dx,z-dz,y);
}
function saddleAtStart(){
 const p=hero.position,saved=record.saddle;
 if(!riding&&saved&&[saved.x,saved.z,saved.yaw].every(Number.isFinite)){
  if(saved.home)borrowedHorses.add(saved.id??saved.home);
  const distance=Math.hypot(saved.x-p.x,saved.z-p.z);
  if(distance<60&&horseStand(saved.x,saved.z,saved.yaw)){
   const horse=makeFieldHorse(saved.x,saved.z,saved.yaw,null,saved.id??saved.home??'survey');
   horse.home=saved.home;horse.wetness=Number.isFinite(saved.wetness)?THREE.MathUtils.clamp(saved.wetness,0,1):0;
   if(distance<14)return;
  }
 }
 for(const r of [2.15,2.5,3.4,4.5,5.5,2.25,3,6,9,13,18]){
  for(let i=0;i<24;i++){
   const a=viewAngle+(i%2?1:-1)*(1.03+Math.floor(i/2)*Math.PI/6);
   const x=p.x-r*Math.sin(a),z=p.z-r*Math.cos(a),yaw=viewAngle+(i%2?-1:1)*1.14;
   if(horseStand(x,z,yaw)&&(![2.15,2.5,3.4,4.5,5.5].includes(r)||!wetGround(x,z))&&Math.abs(sandHeight(x,z)-sandHeight(p.x,p.z))<.82&&
      [ .25,.5,.75 ].every(t=>canWalk(p.x+t*(x-p.x),p.z+t*(z-p.z)))){
    makeFieldHorse(x,z,yaw,null,saved&&(saved.id??'survey')==='survey'?'station':'survey');return;
   }
  }
 }
}
function hitchQuarryHorse(){
 for(const d of [7.5,13.6,18.9]){
  const {x,z}=quarryRailPoint(d,7.6);
  if(!horseStand(x,z,quarryYaw)||Math.hypot(x-hero.position.x,z-hero.position.z)<4)continue;
  const horse=makeFieldHorse(x,z,quarryYaw,null,'quarry-mara');
  horse.hitched=true;
  const post=group(x,sandHeight(x,z),z,quarrySettlements.root);
  post.rotation.y=quarryYaw;
  box(.4,.56,-1.49,.12,1.12,.12,0x59412b,post);
  box(.4,1.04,-1.49,.38,.09,.13,0x907054,post);
  break;
 }
}
function grazeFieldHorses(){
 const saved=record.saddle;
 if(!riding&&saved&&[saved.x,saved.z,saved.yaw].every(Number.isFinite)&&
    Math.hypot(saved.x-hero.position.x,saved.z-hero.position.z)<60&&
    ![...fieldHorses].some(h=>h.traits.id===(saved.id??saved.home??'survey')||Math.hypot(h.root.position.x-saved.x,h.root.position.z-saved.z)<.5)&&
    horseStand(saved.x,saved.z,saved.yaw)){
  const horse=makeFieldHorse(saved.x,saved.z,saved.yaw,null,saved.id??saved.home??'survey');
  horse.home=saved.home;horse.wetness=Number.isFinite(saved.wetness)?THREE.MathUtils.clamp(saved.wetness,0,1):0;
 }
 for(const [key,t] of loadedTiles){
  if(t.horseChecked)continue;
  t.horseChecked=true;
  if(borrowedHorses.has(key)||tileNoise(t.i,t.j,4120)>.16)continue;
  for(let i=0;i<9;i++){
   const x=(t.i+.75*(tileNoise(t.i,t.j,4121+i*2)-.5))*tileSize;
   const z=(t.j+.75*(tileNoise(t.i,t.j,4122+i*2)-.5))*tileSize;
   const yaw=tileNoise(t.i,t.j,4160)*Math.PI*2;
   if(!['sand','chalk','orchard','wood','frostwood'].includes(groundBiome(x,z))||!wildlifeFooting(t,x,z,'horse')||!horseStand(x,z,yaw))continue;
   if([...fieldHorses].some(h=>Math.hypot(x-h.root.position.x,z-h.root.position.z)<28))continue;
   const horse=makeFieldHorse(x,z,yaw,key);
   // Small bands share the same pasture. Keep the draw budget at two per tile.
   const dx=Math.cos(yaw)*3.25,dz=-Math.sin(yaw)*3.25;
   const mateId=key+'/mate';
   if(horse.traits.wild&&tileNoise(t.i,t.j,4171)<.63&&!borrowedHorses.has(mateId)&&
      wildlifeFooting(t,x+dx,z+dz,'horse')&&horseStand(x+dx,z+dz,yaw)){
    const mate=makeFieldHorse(x+dx,z+dz,yaw,key,mateId);
    mate.partner=horse.traits.id;
    horse.partner=mate.traits.id;
   }
   break;
  }
 }
}
let horsePetting,horseKickCollapse;
function readHorseBond(traits){
 const saved=record.horseBonds?.[traits.id];
 return Number.isFinite(saved)?THREE.MathUtils.clamp(saved,0,1):traits.owner==='player'?.91:.08;
}
function growHorseBond(h,amount){
 h.bond=Math.min(1,h.bond+amount);
 const bonds=record.horseBonds??={};
 if(!Object.hasOwn(bonds,h.traits.id)){
  const ids=Object.keys(bonds);
  if(ids.length>=48)delete bonds[ids[0]];
 }
 bonds[h.traits.id]=Math.round(h.bond*1000)/1000;
}
function horseUnease(h){
 return Math.min(1,.28*(1-h.traits.training)+.62*h.stormFear+.24*h.weatherFatigue+
  (h.traits.nature==='Wary'?.13:0)+.12*blendAt(h.refusal,0,.45)-.36*h.bond);
}
function horseRelativeToPlayer(h,p){
 const q=h.root.position,dx=p.x-q.x,dz=p.z-q.z,yaw=h.root.rotation.y;
 const sin=Math.sin(yaw),cos=Math.cos(yaw);
 return {dx,dz,r:Math.hypot(dx,dz),side:dx*cos-dz*sin,behind:dx*sin+dz*cos};
}
function horseKickSector(h,p,warning=false){
 const {r,side,behind}=horseRelativeToPlayer(h,p);
 return r<(warning?3.4:2.60)&&behind>.60&&Math.abs(side)<(warning?1.33:1.02)&&Math.abs(p.y-h.root.position.y)<.91;
}
function horsePersonalReaction(h,kind,duration){
 h.personal={kind,start:elapsed,end:elapsed+duration,checked:false};
 h.personalCheck=elapsed+duration+2.8;
 h.pasture.goal=null;
}
function kickHorseContact(h,p){
 if(isPinned()||fieldConditionProtected()||riding||horseKickCollapse||!horseKickSector(h,p))return;
 const q=h.root.position,distance=Math.hypot(p.x-q.x,p.z-q.z);
 const lethal=bruiseFieldCondition(distance<1.47?3:2);
 const bearing=horseRelativeToPlayer(h,p);
 iceBalance.actor=hero;iceBalance.loss=0;iceBalance.started=elapsed;
 iceBalance.until=elapsed+(lethal?1.35:.90);
 iceBalance.side=Math.sign(bearing.side)||1;iceBalance.speed=lethal?4.25:3.4;
 iceBalance.directionX=bearing.dx/Math.max(.2,distance);
 iceBalance.directionZ=bearing.dz/Math.max(.2,distance);
 locomotion.speed=0;pendingCut=false;pendingEvade=false;
 horsePetting=null;resetCombat();
 noise(.22,.16);
 if(lethal){
  horseKickCollapse={until:iceBalance.until,world,x:q.x,z:q.z};
  tell('The kick killed you.',2.5);
 }else{
  fieldCondition.protectionUntil=elapsed+1.2;
  tell('The horse kicked you.',2.2);
 }
}
function tickHorseKickRecovery(){
 const fall=horseKickCollapse;
 if(!fall)return;
 if(fall.world!==world){horseKickCollapse=null;return}
 if(elapsed<fall.until)return;
 horseKickCollapse=null;
 retreatFieldCondition(fall);
 tell('You come to away from the horse.',2.25);
}
function tickHorsePersonal(h,p,dt){
 if(riding||!hero.visible||ferry?.passenger||h.transfer||h.jump)return 0;
 const reaction=h.personal;
 if(reaction){
  if(reaction.kind==='kick'&&!reaction.checked&&elapsed>=reaction.start+.56){
   reaction.checked=true;kickHorseContact(h,p);
  }
  if(elapsed>=reaction.end){h.personal=null;return 0}
  if(reaction.kind!=='avoid'||h.hitched)return 0;
  const {dx,dz,r}=horseRelativeToPlayer(h,p);
  const q=h.root.position,step=1.25*dt;
  const x=q.x-dx/Math.max(.1,r)*step,z=q.z-dz/Math.max(.1,r)*step;
  if(!pastureFooting(h,x,z))return 0;
  q.set(x,fieldStandingHeight(x,z),z);
  return step;
 }
 if(horsePetting?.h===h||elapsed<(h.personalCheck??0))return 0;
 const {r,behind}=horseRelativeToPlayer(h,p);
 if(r>3.4)return 0;
 h.personalCheck=elapsed+.8;
 const unease=horseUnease(h),bond=h.bond;
 const chance=Math.max(0,unease)*(1-.92*bond)*(locomotion.speed>3?1:.62);
 const roll=tileNoise(Math.round(h.pasture.x*19),Math.round(h.pasture.z*19),9601+Math.floor(elapsed*1.25));
 if(horseKickSector(h,p,true)&&chance>.065&&roll<chance){
  horsePersonalReaction(h,'kick',1.08);
  h.personalCheck=elapsed+5;
  h.social=null;horsePetting=null;
  tell('Ears back. Step away from the hind legs.',1.4);
  playTraversalCue('bootTimber',.58);
 }else if(unease>.31&&r<2.2&&(locomotion.speed>2||roll<.26)){
  horsePersonalReaction(h,'avoid',1.35);
 }else if(bond>.48&&behind<-.53&&r<2.1&&locomotion.speed<.7&&unease<.25&&roll>.84){
  horsePersonalReaction(h,'groom',1.70);
 }
 return 0;
}
function poseHorsePersonal(h){
 const reaction=h.personal;
 if(!reaction)return;
 const t=elapsed-reaction.start,neck=h.neck;
 if(reaction.kind==='kick'){
  const warning=blendAt(t,0,.18)*(1-blendAt(t,.52,.59));
  const strike=blendAt(t,.45,.56)*(1-blendAt(t,.57,.87));
  for(const ear of h.ears)ear.rotation.x=-1.24*Math.max(warning,strike);
  h.tail.rotation.z+=Math.sin(t*23)*.46*warning;
  h.body.rotation.x-=.22*strike;
  for(const leg of h.legs)if(leg.end>0){
   leg.upper.rotation.x+=.44*warning-1.12*strike;
   leg.lower.rotation.x+=.68*warning-.43*strike;
  }
 }else if(reaction.kind==='groom'){
  const p=hero.position,q=h.root.position;
  const weight=blendAt(t,0,.37)*blendAt(reaction.end-elapsed,0,.27);
  neck.rotation.y+=THREE.MathUtils.clamp(arcDelta(Math.atan2(q.x-p.x,q.z-p.z),h.root.rotation.y),-.64,.64)*weight;
  neck.rotation.x+=(-.42+.085*Math.sin(t*9))*weight;
 }else{
  neck.rotation.x+=.20*Math.sin(Math.PI*blendAt(t,0,1.35));
 }
}
function petHorse(h){
 if(!h||riding||!fieldHorses.has(h)||isPinned()||swing||horsePetting?.until>elapsed)return;
 const p=hero.position,q=h.root.position,dx=q.x-p.x,dz=q.z-p.z;
 if(Math.hypot(dx,dz)>2.65||Math.abs(p.y-q.y)>.88)return;
 if(h.personal?.kind==='kick')return;
 const unease=horseUnease(h);
 if((h.traits.wild&&h.calm<.42)||unease>.43){
  horsePersonalReaction(h,'avoid',1.3);
  tell('Let the horse settle before you reach out.',2);
  return;
 }
 const yaw=Math.atan2(-dx,-dz);
 horsePetting={h,start:elapsed,until:elapsed+.93,yaw};
 h.stormFear*=.42;h.refusal=0;
 if(elapsed>=(h.petBondAt??0)){
  h.petBondAt=elapsed+6;
  growHorseBond(h,.042);
 }
 if(h.bond>.34&&unease<.24)horsePersonalReaction(h,'groom',1.48);
 h.pasture.goal=null;h.pasture.tryAt=elapsed+3;
 h.social=null;
 if(!swordStowed)setSwordStowed(true);
 playTraversalCue('coatTurn',.35);
}
function poseHorsePetting(){
 const pet=horsePetting;
 if(!pet||expiredHorsePet(pet)){horsePetting=null;return}
 const {h,start,until,yaw}=pet,t=elapsed-start;
 const reach=blendAt(t,0,.22)*blendAt(until-elapsed,0,.19);
 hero.rotation.y+=arcDelta(yaw,hero.rotation.y)*.24;
 rig.chest.rotation.x+=.16*reach;
 rig.arms[1].rotation.set(1.32*reach+.12*Math.sin(t*15)*reach,0,.19*reach);
 rig.elbows[1].rotation.x=.49*reach;
 const p=hero.position,q=h.root.position,approach=Math.atan2(q.x-p.x,q.z-p.z);
 h.neck.rotation.y+=THREE.MathUtils.clamp(arcDelta(approach,h.root.rotation.y),-.55,.55)*reach;
 h.neck.rotation.x-=.23*reach;
}
function expiredHorsePet(pet){
 if(elapsed>=pet.until||riding||!fieldHorses.has(pet.h))return true;
 const {x,z}=gameKeyboard.movement(keys);
 return Math.hypot(x,z)>.22||hero.position.distanceToSquared(pet.h.root.position)>3.25**2;
}
function horsePermission(h){
 if(h.hitched||h.traits.owner&&h.traits.owner!=='player')return 'owned';
 if(h.traits.wild&&h.calm<(h.traits.nature==='Wary'?1.25:.7))return 'settle';
 return 'ride';
}
function mountHorse(h){
 horsePetting=null;
 if(!fieldHorses.has(h)||h.personal?.kind==='kick'||riding||ferry?.passenger||isPinned()||swing||swordCharge.input||targetLocked||benchRest||guardStep.phase||heroToolBusy())return;
 const p=hero.position,q=h.root.position;
 if(Math.hypot(p.x-q.x,p.z-q.z)>2.65||!canWalk(q.x,q.z))return;
 const permission=horsePermission(h);
 if(permission==='owned'){tell(h.traits.owner+'’s '+h.traits.breed.name.toLowerCase()+'. The reins are tied.');return}
 if(permission==='settle'){tell('Stand still beside the horse.');return}
 if(h.key){borrowedHorses.add(h.traits.id);h.key=null}
 for(const other of fieldHorses){
  if(other===h||other.hitched||other.key||Math.hypot(other.root.position.x-p.x,other.root.position.z-p.z)<84)continue;
  other.root.removeFromParent();fieldHorses.delete(other);
 }
 h.reverse=false;h.pacing=null;h.burst=0;h.brakeTime=0;h.jumpBuffer=0;h.queuedCut=false;h.lastCut=-2;
 pendingEvade=false;pendingCut=false;resetOrbit();
 h.transfer=saddleTransfer(h,p,false);
 riding=h;resetCombat();resetPadMoonwalk();gameKeyboard.resetStick();locomotion.speed=0;
 setSwordStowed(true);rig.shieldCarry=1;
 p.copy(q);hero.rotation.y=h.root.rotation.y;action=null;
}
// Keep collision at the horse while the rider steps across the stirrup.
function saddleTransfer(h,foot,out){
 const q=h.root.position,a=h.root.rotation.y,dx=foot.x-q.x,dz=foot.z-q.z;
 const x=dx*Math.cos(a)-dz*Math.sin(a);
 return {out,time:0,duration:out?.48:.62,foot:foot.clone(),x,z:dz*Math.cos(a)+dx*Math.sin(a),
  side:x<0?-1:1,yaw:arcDelta(hero.rotation.y,a),seat:out?1:0};
}
function poseSaddleTransfer(h,dt){
 const m=h.transfer;
 m.time+=dt;
 const u=Math.min(1,m.time/m.duration),t=m.out?1-u:u;
 const approach=blendAt(t,0,.36),rise=blendAt(t,.23,.68),across=blendAt(t,.46,.91);
 const lift=Math.sin(Math.PI*blendAt(t,.25,.98)),s=m.side;
 m.seat=rise;
 const b=rig.body,ground=.855+m.foot.y-hero.position.y;
 b.position.set((m.x+(s*.67-m.x)*approach)*(1-across),
  ground+(b.position.y-ground)*rise+.145*lift-.08*Math.sin(approach*Math.PI),
  m.z*(1-approach)+.05*approach+.12*lift);
 b.rotation.set(-.18*lift,m.yaw*(1-approach)+s*.35*lift,s*.29*lift);
 rig.chest.rotation.x=-.08*rise-.32*lift;
 for(let i=0;i<2;i++){
  const d=2*i-1,near=d===s;
  const leg=near?blendAt(t,.08,.36):blendAt(t,.56,.93);
  const swingOver=near?0:Math.sin(Math.PI*blendAt(t,.38,.94));
  rig.hips[i].rotation.set(.99*leg-.98*swingOver,0,d*(.84*leg+.69*swingOver),'ZXY');
  rig.knees[i].rotation.x=-1.32*leg-.36*swingOver;
  rig.boots[i].rotation.set(.31*leg,0,-d*.49*leg);
  rig.arms[i].rotation.set(.64*approach+.55*lift,0,-d*.12*approach-s*.46*lift);
  rig.elbows[i].rotation.x=.95*approach-.46*lift;
 }
 if(u<1)return;
 h.transfer=null;
 if(m.out){hero.position.copy(m.foot);finishDismount()}
}
function leaveHorse(forced=false,fallSide=1){
 if(!riding||riding.iceExit||riding.transfer&&!forced)return;
 const p=hero.position;
 for(const angle of [1.57,-1.57,2.17,-2.17,.97,-.97,Math.PI,0].map(value=>value*fallSide)){
  const a=hero.rotation.y+angle,r=Math.abs(Math.sin(angle))<.5?1.95:1.19;
  const dx=Math.sin(a)*r,dz=Math.cos(a)*r;
  if(![.25,.5,.75,1].every(t=>horseFooting(p.x+dx*t,p.z+dz*t,p.y)))continue;
  const foot=new THREE.Vector3(p.x+dx,fieldStandingHeight(p.x+dx,p.z+dz),p.z+dz);
  if(!forced){
   riding.transfer=saddleTransfer(riding,foot,true);
   riding.pacing=null;riding.burst=0;locomotion.speed=0;setSwordStowed(true);
   return;
  }
  p.copy(foot);break;
 }
 if(!forced){tell('Ride to open ground to dismount.');return}
 finishDismount();
}
function finishDismount(){
 const p=hero.position;
 riding.transfer=null;
 const {x,z}=riding.root.position;
 riding.pasture={x,z,goal:null,tryAt:elapsed+5,attempt:0};
 rememberSaddle(riding);
 riding.queuedCut=false;riding.pacing=null;riding.jump=null;riding.lift=0;riding.lean=0;
 riding.remountAt=elapsed+.85;riding=null;locomotion.speed=0;action=null;gameKeyboard.resetStick();strideBearing=null;
 rig.lastX=p.x;rig.lastZ=p.z;rig.speed=gaitWeight=0;
}
function rememberSaddle(h){
 const {x,z}=h.root.position;
 record.saddle={x,z,yaw:h.root.rotation.y,home:h.home,id:h.traits.id,wetness:h.wetness};
 saveBasin();
}
const horseWadeLimit=.78;
function horseDepth(x,z,ground){
 const ice=fieldIceAt(x,z);
 return ice.covered?0:ice.depth;
}
function horseWaterBlocks(depth,nextDepth){
 // Rising water can overtake a horse already in a ford. Let it move across
 // a flat bed or toward shallower water, but stop it from going deeper.
 return nextDepth>horseWadeLimit&&nextDepth>depth+1e-6;
}
function horseWadeSpeed(depth){
 return 23-11*blendAt(depth,.025,.20)-9*blendAt(depth,.20,horseWadeLimit);
}
function mountedCut(){
 const h=riding;
 if(!h||h.transfer||h.jump||isPinned()||yardTalk)return;
 if(swing&&swordAction.time<.34){
  if(swordAction.time>.21)h.queuedCut=true;
  return;
 }
 const target=fieldSwordTarget(),p=hero.position,a=hero.rotation.y;
 const side=target&&Math.hypot(target.x-p.x,target.z-p.z)<6?(target.x-p.x)*Math.cos(a)-(target.z-p.z)*Math.sin(a):0;
 const stick=gameKeyboard.movement(keys);
 h.cutSide=Math.abs(stick.x)>.28?Math.sign(stick.x):Math.abs(side)>.12?Math.sign(side):1;
 h.returning=elapsed<(h.lastCut??-2)+.88&&!h.returning;
 if(beginSwordCut(0,!!swing)){
  h.lastCut=elapsed;h.queuedCut=false;
 }
}
const ridingPose=[0,0,0,0,0,0,0,0,0,0];
function poseRidingCut(h){
 const t=swordAction.time,side=h.cutSide;
 const reach=blendAt(t,0,.105)*(1-blendAt(t,.32,.55));
 const sweep=blendAt(t,.09,.335);
 const arc=h.returning?1-sweep:sweep;
 const low=Math.sin(Math.PI*sweep);
 rig.chest.rotation.y=-side*(.42+arc*.93)*reach;
 rig.chest.rotation.z=-side*.51*reach;
 rig.body.position.x=side*.22*reach;
 rig.body.position.y-=.16*reach*low;
 ridingPose[3]=.9-.68*low;
 ridingPose[4]=-.35*side;
 ridingPose[5]=.54*side;
 ridingPose[6]=.25;
 ridingPose[7]=-.23-.78*low;
 ridingPose[8]=-side*(.28+2.22*arc);
 ridingPose[9]=side*.62;
 applyCutArm(rig.arms,rig.elbows,ridingPose,reach,hero.rotation.y,0);
}
function horseSpurBeat(h){
 const beat=h.cycle/(2*Math.PI);
 return locomotion.speed>10&&Math.abs(beat-Math.round(beat))<.19;
}
function tickHorseWeather(h,p,dt,active){
 if(elapsed>=(h.weatherAt??0)){
  h.weatherAt=elapsed+.55;
  const weather=fieldWeatherAt(p.x,p.z,Math.floor(record.fieldMinutes)),wind=fieldWindAt(p.x,p.z);
  h.exposure=fieldExposure(p,weather,wind);
  h.exposure.shelter=wind.shelter;
  const yaw=active?hero.rotation.y:h.root.rotation.y;
  h.exposure.chill=fieldWindChill(weather.temperature,fieldWindExposure(wind,yaw))??weather.temperature;
  h.exposure.storm=h.exposure.rain*blendAt(wind.speed+wind.gust,8,18);
 }
 const exposure=h.exposure;
 if(exposure){
  const soaking=blendAt(exposure.liquid.depth,.045,.74);
  h.wetness=advanceBodyWetness(h.wetness,exposure,dt,soaking);
  const heat=blendAt(exposure.air+4*blendAt(exposure.humidity,62,95)-3*(1-exposure.shelter),26,39);
  const coatChill=wetClothingChill(h.wetness,exposure.air,exposure.wind);
  const cold=1-blendAt(exposure.chill-coatChill+exposure.fire,-32,-11);
  h.weatherFatigue=Math.min(.86,Math.max(heat*.77,cold*.69)+.22*exposure.storm+.14*h.wetness);
  if(record.saddle?.id===h.traits.id)record.saddle.wetness=h.wetness;
 }
 const thunder=world.userData.atmosphere?.thunder;
 if(thunder?.lastHeard!==undefined&&thunder.lastHeard!==h.lastThunder&&elapsed-thunder.lastHeard<.8){
  h.lastThunder=thunder.lastHeard;
  const shelter=fieldWindAt(p.x,p.z).shelter;
  const temperament=h.traits.nature==='Wary'?1.25:h.traits.nature==='Steady'?.81:1;
  const fear=(1-h.traits.training)*temperament*thunder.level*(.62+.38*shelter);
  h.stormFear=Math.min(1,Math.max(h.stormFear,fear));
  if(h.stormFear>.40){
   h.refusal=Math.max(h.refusal,.38);
   h.burst=0;h.rest=Math.max(h.rest,.65);
   if(active)tell('Thunder spooks the horse. Ease off the reins.',2);
  }
 }
 h.stormFear=Math.max(0,h.stormFear-dt*(active&&locomotion.speed>6?.23:.52));
}
function spurHorse(){
 const h=riding;
 if(!h||h.transfer||h.iceExit||h.stormFear>.55||shieldHeld()||gameKeyboard.movement(keys).z>.11||h.jump||h.cooldown>0||h.stamina<1||h.refusal>0||isPinned())return;
 const inTime=horseSpurBeat(h);
 h.stamina-=1;h.reverse=false;
 h.burst=(inTime?1.36:1.02)*(1-.37*h.weatherFatigue);
 h.cooldown=.52;
 h.rest=(h.stamina<1?2.45:1.35)*(1+.45*h.weatherFatigue);
 h.flash=inTime?.26:.12;
 playTraversalCue('strapTight',inTime?1:.7);
}
function horseJump(){
 const h=riding,p=hero.position;
 if(!h||h.transfer||h.iceExit||swing||h.reverse||isPinned())return;
 if(h.jump||h.landed>0){
  if(!h.jump||h.jump.duration-h.jump.time<.10)h.jumpBuffer=.31;
  return;
 }
 if(horseDepth(p.x,p.z)>.1)return;
 const dx=-Math.sin(hero.rotation.y),dz=-Math.cos(hero.rotation.y);
 const speed=locomotion.speed,run=blendAt(speed,2,17);
 // Keep horizontal velocity. Shorten airtime for a nearby safe landing.
 const velocity=Math.max(5,speed),ground=fieldStandingHeight(p.x,p.z);
 const beam=quarryWorks?.catchBeam;
 for(const scale of [1,.88,.76]){
  const duration=(.41+.065*run)*scale,reach=velocity*duration;
  const ex=p.x+dx*reach,ez=p.z+dz*reach,end=fieldStandingHeight(ex,ez);
  if(Math.abs(end-ground)>.78||!horseStand(ex,ez,hero.rotation.y))continue;
  const height=(.58+.62*run)*scale,steps=Math.ceil(reach/.18);
  let clear=true;
  for(let i=1;i<=steps;i++){
   const t=i/steps,x=p.x+dx*reach*t,z=p.z+dz*reach*t,lift=4*height*t*(1-t);
   if(!canWalk(x,z,lift>.55?beam:null)||fieldStandingHeight(x,z)>ground+(end-ground)*t+lift+.22){clear=false;break}
  }
  if(!clear)continue;
  h.jump={x:p.x,z:p.z,y:ground,end,dx,dz,reach,height,time:0,duration};
  h.pacing=null;h.jumpBuffer=0;
  playTraversalCue('coatTurn',.8);return;
 }
 h.refusal=.46;
}
function nearestHorseCart(p){
 let closest=null,range=7;
 function consider(owner,cart){
  if(!owner?.rolling||!cart?.visible)return;
  const q=cart.position,dist=Math.hypot(q.x-p.x,q.z-p.z);
  if(dist>=range||Math.abs(arcDelta(cart.rotation.y+Math.PI,hero.rotation.y))>1.05)return;
  closest={owner,cart};range=dist;
 }
 consider(inlandRoad,inlandRoad?.cart);
 for(const tile of loadedTiles.values())for(const d of tile.districts??[])consider(d.cart,d.cart?.carriage);
 return closest;
}
function horsePace(h,p,slow,forward,rein){
 if(!slow||forward<=0||Math.abs(rein)>.16||h.burst>0){
  h.pacing=null;return null;
 }
 if(!h.pacing&&elapsed>=h.checkCart){
  h.checkCart=elapsed+.25;
  h.pacing=nearestHorseCart(p);
 }
 if(!h.pacing)return null;
 const {cart,owner}=h.pacing,q=cart.position;
 if(!owner.rolling||!cart.visible||!cart.parent||Math.hypot(p.x-q.x,p.z-q.z)>9){
  h.pacing=null;return null;
 }
 return h.pacing;
}
// Nudge a loose rein along the visible wheel ruts. Leave forks to the rider.
function horseRoadTurn(h,p){
 if(elapsed<h.roadAt)return h.roadTurn;
 h.roadAt=elapsed+.10;
 const yaw=hero.rotation.y;
 const dx=-Math.sin(yaw),dz=-Math.cos(yaw);
 let best=1.45;
 h.roadTurn=0;
 for(const tile of loadedTiles.values())for(const district of tile.districts??[]){
  if(!district.bank.visible)continue;
  for(const edge of watershedRouteNetwork(district.route).edges){
   const [left,top,right,bottom]=edge.bounds;
   if(p.x<left||p.x>right||p.z<top||p.z>bottom)continue;
   for(let i=1;i<edge.bends.length;i++){
    const a=edge.bends[i-1],b=edge.bends[i],u=b.x-a.x,v=b.z-a.z;
    const length=Math.hypot(u,v);
    if(length<.1||Math.abs(dx*u+dz*v)<.92*length)continue;
    const along=((p.x-a.x)*u+(p.z-a.z)*v)/(length*length);
    if(along<0||along>1)continue;
    const x=a.x+along*u-p.x,z=a.z+along*v-p.z;
    const distance=Math.hypot(x,z);
    if(distance>=best)continue;
    best=distance;
    const scale=Math.sign(dx*u+dz*v)*5/length;
    const angle=Math.atan2(-x-u*scale,-z-v*scale);
    h.roadTurn=THREE.MathUtils.clamp(arcDelta(angle,yaw)*1.8,-.42,.42);
   }
  }
 }
 return h.roadTurn;
}
// Rotate the local forecast into the horse's travel frame.
function horseWind(p,yaw){
 const wind=fieldWindAt(p.x,p.z),speed=wind.speed+wind.gust;
 const sine=Math.sin(yaw),cosine=Math.cos(yaw);
 return {speed,head:speed*(wind.x*sine+wind.z*cosine),
  cross:speed*(wind.x*cosine-wind.z*sine)};
}
function steerHorse(dt,x,z){
 const h=riding,m=locomotion,p=hero.position;
 if(h.transfer)return;
 if(h.iceExit){tickHorseIceExit(h,p,dt);return}
 const broken=fieldIceAt(p.x,p.z);
 if(broken.broken&&broken.depth>.23&&Math.hypot(x,z)>.14){
  if(startHorseIceExit(h,p)){tickHorseIceExit(h,p,dt);return}
  if(broken.depth>.60){recoverThroughIce(p);return}
 }
 tickHorseWeather(h,p,dt,true);
 for(const timer of ['burst','cooldown','flash','rest','landed','refusal'])h[timer]=Math.max(0,h[timer]-dt);
 if(h.jumpBuffer>0){
  h.jumpBuffer=Math.max(0,h.jumpBuffer-dt);
  if(!h.jump&&!h.landed){h.jumpBuffer=0;if(z<=.11)horseJump()}
 }
 if(h.queuedCut&&(!swing||swordAction.time>=.36))mountedCut();
 if(!swing&&!swordStowed&&elapsed-h.lastCut>1.75)setSwordStowed(true);
 if(h.refusal>0&&!x&&!z){
  h.rest=Math.max(0,h.rest-dt*2);
  h.refusal=Math.max(0,h.refusal-dt*.6);
 }
 if(!h.rest)h.stamina=Math.min(5,h.stamina+dt*h.traits.recovery*(m.speed<6?1.8:1.15)*(1-h.weatherFatigue*(m.speed<3?.36:.66)));
 if(h.jump){
  const j=h.jump;
  j.time+=dt;
  const t=Math.min(1,j.time/j.duration);
  p.x=j.x+j.dx*j.reach*t;p.z=j.z+j.dz*j.reach*t;
  h.lift=j.y+(j.end-j.y)*t+4*j.height*t*(1-t)-fieldStandingHeight(p.x,p.z);
  if(t===1){
   if(!canWalk(p.x,p.z)){p.x=j.x;p.z=j.z;m.speed=0}
   h.jump=null;h.lift=0;h.landed=.15;
   h.touchdown=true;
  }
  return;
 }
 const forward=Math.abs(z)<.11?(h.burst>0?1:0):-z;
 const rein=Math.sign(x)*Math.max(0,(Math.abs(x)-.09)/.91);
 const slow=shieldHeld();
 if(forward<=0||slow)h.burst=0;
 const pace=horsePace(h,p,slow,forward,rein);
 const footing=winterFooting(p.x,p.z);
 const mud=footing.mud??0,grip=1-Math.max(.69*footing.ice,.32*mud);
 const fullTurn=grip*(2.55-1.47*blendAt(m.speed,2,22))*h.traits.breed.turn;
 const steer=.33*rein+.67*rein**3;
 let yaw=-steer*fullTurn*(h.reverse?-1:1);
 if(pace)yaw=THREE.MathUtils.clamp(arcDelta(pace.cart.rotation.y+Math.PI,hero.rotation.y)*4,-2,2);
 else if(!rein&&forward>0&&m.speed>3)yaw=horseRoadTurn(h,p);
 hero.rotation.y+=yaw*dt;
 h.lean+=(yaw*.085*blendAt(m.speed,2,12)-h.lean)*(1-Math.exp(-dt*7));
 if(followHeading&&fieldSteering()&&elapsed-manualOrbitAt>.65&&(forward>0||rein)&&recenterYaw===null){
  viewAngle+=yaw*dt;
  easeFollowBehind(dt);
 }
 const switchDirection=forward!==0&&(forward<0)!==h.reverse;
 if(switchDirection&&m.speed<.05){
  h.brakeTime+=dt;
  if(forward>0||h.brakeTime>=.15){h.reverse=forward<0;h.brakeTime=0}
 }else h.brakeTime=0;
 const sign=h.reverse?-1:1;
 const heading=hero.rotation.y+(sign<0?Math.PI:0);
 const sliding=(footing.sheet||mud>.25)&&m.speed>1.5&&Math.hypot(m.dx,m.dz)>.7;
 // The horse turns into the reins while its hooves slide along the old path.
 const travel=sliding?heading+arcDelta(Math.atan2(-m.dx,-m.dz),heading)*Math.exp(-dt*(footing.sheet?8-6*footing.ice:8-4*mud)):heading;
 m.dx=-Math.sin(travel);m.dz=-Math.cos(travel);
 const throttle=gameKeyboard.padActive?Math.min(1,Math.abs(forward)*1.25):Math.abs(forward);
 let goal=h.reverse?3.1*throttle:slow?4.6*throttle:16*throttle;
 if(h.burst>0)goal=23;
 if(pace)goal=pace.owner.pace;
 if(h.stormFear>.36)goal*=1-.30*h.stormFear;
 if(switchDirection||!forward)goal=0;
 const braking=blendAt(m.speed-goal,2,11);
 const yawSlip=blendAt(Math.abs(arcDelta(travel,heading)),.04,.58);
 const turning=Math.min(1,.84*Math.abs(rein)+.45*yawSlip);
 if(testIceBalance(dt,footing,turning,braking,-rein,slow&&m.speed<5.4))return;
 const terrain=frontierSitePace(p)*frontierTravelPace(p)*(1-.27*footing.snow-.12*footing.wet-.27*mud);
 if(!pace){
  const wind=horseWind(p,hero.rotation.y+(h.reverse?Math.PI:0));
  // Air resistance only changes the intended speed. The reins still own heading.
  const headwind=.10*blendAt(wind.head,5,20);
  const tailwind=.025*blendAt(-wind.head,5,18);
  goal*=terrain*(1-headwind+tailwind);
 }
 // Look ahead by braking distance. Keep the final collision steps short.
 let ground=fieldStandingHeight(p.x,p.z),depth=horseDepth(p.x,p.z,ground);
 const look=.85+m.speed*m.speed/(68*grip);
 let previous=ground,previousDepth=depth,limit=24,blocked=false;
 for(let i=1;i<=6;i++){
  const ahead=look*i/6,nx=p.x+m.dx*ahead,nz=p.z+m.dz*ahead;
  const y=fieldStandingHeight(nx,nz),water=horseDepth(nx,nz,y);
  const steep=Math.abs(y-previous)>.18+.55*look/6;
  if(steep||!canWalk(nx,nz)||horseWaterBlocks(previousDepth,water)){
   limit=Math.min(limit,Math.sqrt(64*Math.max(0,ahead-.84)));blocked=true;break;
  }
  if(water>.025)limit=Math.min(limit,Math.sqrt(horseWadeSpeed(water)**2+54*Math.max(0,ahead-.8)));
  previous=y;previousDepth=water;
 }
 goal=Math.min(goal,limit,horseWadeSpeed(depth));
 if(blocked&&limit<1&&forward&&m.speed>.4){h.refusal=.46;h.burst=0}
 const brake=(switchDirection||blocked||goal===0&&slow?36:22)*(blocked?1:footing.sheet?.34:mud>.1?1+.21*mud:grip);
 m.speed+=THREE.MathUtils.clamp(goal-m.speed,-brake*dt,(h.burst?36:17)*dt*h.traits.response*(.45+.55*grip)*(1-.32*mud));
 let remaining=m.speed*dt;
 while(remaining>0){
  const step=Math.min(remaining,.2),nx=p.x+m.dx*step,nz=p.z+m.dz*step;
  const y=fieldStandingHeight(nx,nz),water=horseDepth(nx,nz,y);
  if(!canWalk(nx,nz)||Math.abs(y-ground)>.42||horseWaterBlocks(depth,water)){
   m.speed=0;h.refusal=.46;h.burst=0;break;
  }
  p.x=nx;p.z=nz;ground=y;depth=water;remaining-=step;
 }
 // A planted horse gives a little to the flow. Keep this separate from
 // gait speed and apply the same footing checks used for steering.
 if(depth>.12){
  const water=fieldLiquidAt(p.x,p.z);
  if(water?.speed>0){
   const currentTime=dt*blendAt(depth,.12,horseWadeLimit)*Math.min(.10,.45/water.speed);
   const nx=p.x+water.flowX*currentTime,nz=p.z+water.flowZ*currentTime;
   const y=fieldStandingHeight(nx,nz);
   if(canWalk(nx,nz)&&Math.abs(y-ground)<=.42&&!horseWaterBlocks(depth,horseDepth(nx,nz,y))){
    p.x=nx;p.z=nz;
   }
  }
 }
}
const horseGaits=[
 {stride:3.1,beats:[.25,0,.75,.5],swing:.36},
 {stride:4.5,beats:[.5,0,0,.5],swing:.55},
 {stride:6.4,beats:[.31,0,.52,.31],swing:.67},
 {stride:7.9,beats:[.31,0,.46,.17],swing:.76}
];
function hoofStrike(h,leg,effort,audible){
 const p=h.root.position,yaw=h.root.rotation.y;
 const u=leg.s*.265,v=leg.end*.59-(h.reverse?-.18:.18);
 const x=p.x+u*Math.cos(yaw)+v*Math.sin(yaw),z=p.z-u*Math.sin(yaw)+v*Math.cos(yaw);
 const wet=wetGround(x,z),surface=wet?null:groundContactProfile(x,z),material=wet?'bootWater':surface.cue;
 if(wet){
  emitWaterRipple(x,z,effort*1.25);
  if(h===riding)evaluationWaded(x,z);
 }else if(material!=='bootTimber'&&material!=='bootStone'){
  leaveFootprint({x,z,yaw},leg.s>0,true,surface,h.touchdown?1.6:.54+.94*blendAt(h===riding?locomotion.speed:0,3,20));
 }
 if(audible){
  playTraversalCue('bootTimber',effort*.91,leg.s);
  if(material!=='bootTimber')playTraversalCue(material,effort*(wet?1.22:.66),leg.s);
 }
}
// One encounter per horse. Read the same state for both partners' poses.
const horseForage=new Set(['wood','orchard','canopy','frostwood','chalk']);
function scheduleHorseMeetings(p){
 if(elapsed<horseSocialAt)return;
 horseSocialAt=elapsed+.8;
 const local=[...fieldHorses].filter(h=>h.root.position.distanceToSquared(p)<28**2);
 for(let i=0;i<local.length;i++)for(let j=i+1;j<local.length;j++){
  const a=local[i],b=local[j],d=a.root.position.distanceToSquared(b.root.position);
  if(d>5.5**2||d<1||elapsed<(a.socialReady??0)||elapsed<(b.socialReady??0))continue;
  if(a.transfer||b.transfer||riding&&locomotion.speed>2&&[a,b].includes(riding))continue;
  const ax=Math.round(a.offset*8),bx=Math.round(b.offset*8);
  const roll=tileNoise(Math.min(ax,bx),Math.max(ax,bx),6033+Math.floor(elapsed/25));
  const familiar=a.traits.owner&&a.traits.owner===b.traits.owner||
   a.partner===b.traits.id||a.traits.wild&&b.traits.wild;
  const wary=[a,b].some(h=>h.traits.nature==='Wary');
  const free=!a.hitched&&!b.hitched&&a!==riding&&b!==riding;
  const ground=groundBiome(a.root.position.x,a.root.position.z);
  const forage=horseForage.has(ground)&&groundWinterAt(a.root.position.x,a.root.position.z).snow<.39;
  const behavior=roll<(wary?.24:.11)?'yield':free&&familiar&&roll>.61?'groom':forage&&roll>.43?'graze':'greet';
  const length=tileNoise(Math.min(ax,bx),Math.max(ax,bx),6109+Math.floor(elapsed/7));
  const duration=behavior==='groom'?5+length*9:behavior==='graze'?4+length*12:2+length*4;
  const end=elapsed+duration;
  a.social={other:b,behavior,until:end,lead:true,start:elapsed};
  b.social={other:a,behavior,until:end,lead:false,start:elapsed};
  a.socialReady=end+7+length*5;
  b.socialReady=end+9+(1-length)*6;
  if(behavior==='graze'||behavior==='groom'){a.partner=b.traits.id;b.partner=a.traits.id;}
 }
}
function poseHorseMeeting(h,dt){
 const meeting=h.social;
 if(!meeting)return;
 const {other,behavior,until,lead,start}=meeting,p=h.root.position,q=other.root.position;
 if(elapsed>=until||!fieldHorses.has(other)||p.distanceToSquared(q)>40||
    riding&&[h,other].includes(riding)&&(locomotion.speed>2||riding.jump||riding.transfer)){
  if(elapsed>=until&&fieldHorses.has(other)&&!h.hitched&&h!==riding){
   // Keep the other horse's last location so the next walk opens space.
   h.pasture.depart={x:q.x,z:q.z};
   h.pasture.tryAt=elapsed+(lead?.5:1.7);
  }
  h.social=null;return;
 }
 const dx=q.x-p.x,dz=q.z-p.z,d=Math.max(.01,Math.hypot(dx,dz));
 const bearing=Math.atan2(-dx,-dz),turn=arcDelta(bearing,h.root.rotation.y);
 const t=elapsed-start,weight=blendAt(t,0,.7)*blendAt(until-elapsed,0,.55);
 if(behavior==='groom'&&h!==riding){
  const wanted=bearing+(lead?.93:-.93);
  h.root.rotation.y+=arcDelta(wanted,h.root.rotation.y)*Math.min(1,2*dt);
  h.neck.rotation.y+=THREE.MathUtils.clamp(turn,-1.04,1.04)*weight;
  h.neck.rotation.x+=.24*Math.sin(t*8)*weight-.37*weight;
 }else if(behavior==='graze'){
  h.neck.rotation.x+=(-1.07+.09*Math.sin(t*3)-h.neck.rotation.x)*weight;
 }else{
  h.neck.rotation.y+=THREE.MathUtils.clamp(turn,-.67,.67)*weight;
  h.neck.rotation.x+=(behavior==='yield'?(lead?-.47:-.23):-.18+.17*Math.sin(t*3))*weight;
 }
 let step=0,dir=1;
 if(behavior==='groom'&&d>1.84&&t<3){step=dt*.86;}
 if(behavior==='greet'&&d>2.43&&t<1.4){step=dt*.64;}
 if(behavior==='yield'&&!lead&&t>.6&&d<4.7){step=dt*1.37;dir=-1;}
 if(step&&h!==riding&&!h.hitched){
  const x=p.x+dx/d*step*dir,z=p.z+dz/d*step*dir,y=sandHeight(x,z);
  if(pastureFooting(h,x,z)&&Math.hypot(hero.position.x-x,hero.position.z-z)>.94){
   p.set(x,y,z);
   for(let i=0;i<h.legs.length;i++)h.legs[i].upper.rotation.x+=.26*Math.sin(t*12+i*Math.PI/2);
  }
 }
 for(const ear of h.ears)ear.rotation.x=behavior==='yield'&&lead?-1.03*weight:.17*weight;
}
function pastureFooting(h,x,z){
 const home=h.pasture,radius=h.traits.wild?8:5;
 return (x-home.x)**2+(z-home.z)**2<=radius**2&&horseFooting(x,z,h.root.position.y);
}
function horseCompanyGoal(h,player){
 if(elapsed<(h.socialReady??0))return null;
 const p=h.root.position,range=h.traits.nature==='Wary'?8:11;
 let best=null,bestScore=Infinity;
 for(const other of fieldHorses){
  if(other===h||other.social||elapsed<(other.socialReady??0)||
     other===riding&&(locomotion.speed>1||other.jump||other.transfer))continue;
  const q=other.root.position,dx=q.x-p.x,dz=q.z-p.z,distance=Math.hypot(dx,dz);
  if(distance<5.35||distance>range||Math.abs(q.y-p.y)>.75)continue;
  const known=h.partner===other.traits.id||other.partner===h.traits.id;
  const score=distance-(known?3:0);
  if(score>=bestScore)continue;
  const stride=Math.min(h.traits.wild?3.6:2.7,distance-3.6);
  const x=p.x+dx/distance*stride,z=p.z+dz/distance*stride;
  if(Math.hypot(player.x-x,player.z-z)<1.6||
     ![.33,.66,1].every(t=>pastureFooting(h,p.x+t*(x-p.x),p.z+t*(z-p.z))))continue;
  best={x,z};bestScore=score;
 }
 return best;
}
function wanderHorse(h,player,dt){
 const home=h.pasture,p=h.root.position;
 const away=p.distanceToSquared(player);
 // A horse stays still within mounting reach or when another horse has its attention.
 if(h.hitched||h.social||h.personal||away<3.15**2||away>30**2){
  home.goal=null;
  home.tryAt=Math.max(home.tryAt,elapsed+2);
  return 0;
 }
 if(!home.goal&&elapsed>=home.tryAt){
  home.tryAt=elapsed+4;
  const depart=home.depart;
  home.depart=null;
  if(!depart)home.goal=horseCompanyGoal(h,player);
  for(let i=0;!home.goal&&i<4;i++){
   const attempt=home.attempt++;
   const turn=tileNoise(Math.round(home.x*4),Math.round(home.z*4),7741+attempt);
   const yaw=depart&&i<3?Math.atan2(p.z-depart.z,p.x-depart.x)+(turn-.5)*2.1:turn*Math.PI*2;
   const range=h.traits.wild?3.6:2.7;
   const x=p.x+Math.cos(yaw)*range,z=p.z+Math.sin(yaw)*range;
   if(!pastureFooting(h,x,z)||!horseStand(x,z,Math.atan2(-Math.cos(yaw),-Math.sin(yaw))))continue;
   // In a blow, look for local lee before settling on another feeding spot.
   const here=fieldWindAt(p.x,p.z),there=fieldWindAt(x,z);
   if(i<2&&here.speed+here.gust>11&&there.speed+there.gust>here.speed+here.gust+.7)continue;
   home.goal={x,z};
   break;
  }
 }
 if(!home.goal)return 0;
 const dx=home.goal.x-p.x,dz=home.goal.z-p.z,remaining=Math.hypot(dx,dz);
 const bearing=Math.atan2(-dx,-dz),turn=arcDelta(bearing,h.root.rotation.y);
 h.root.rotation.y+=THREE.MathUtils.clamp(turn,-2*dt,2*dt);
 if(Math.abs(turn)>.28)return 0;
 const cover=winterFooting(p.x,p.z);
 const step=Math.min(remaining,dt*1.24*(1-.24*cover.snow-.27*cover.ice));
 const x=p.x+dx/Math.max(.001,remaining)*step,z=p.z+dz/Math.max(.001,remaining)*step;
 let clear=pastureFooting(h,x,z)&&horseFooting(x-Math.sin(bearing)*.74,z-Math.cos(bearing)*.74,p.y);
 if(clear)for(const other of fieldHorses){
  if(other===h)continue;
  const q=other.root.position;
  if((x-q.x)**2+(z-q.z)**2<1.6**2){clear=false;break}
 }
 if(!clear||step>=remaining){
  home.goal=null;
  home.tryAt=elapsed+5+3*tileNoise(Math.round(home.x),Math.round(home.z),7811+home.attempt);
 }
 if(!clear)return 0;
 p.set(x,sandHeight(x,z),z);
 return step;
}
function tickFieldHorses(dt,distance){
 const p=hero.position;
 // New pastures are distant. Keep tile searches off the animation clock.
 grazingDelay-=dt;
 if(grazingDelay<=0){grazeFieldHorses();grazingDelay=.4}
 if(riding&&isPinned())leaveHorse(true);
 scheduleHorseMeetings(p);
 for(const h of fieldHorses){
  const {root,body,legs,neck,tail,shadow}=h,active=h===riding;
  if(h.key&&!loadedTiles.has(h.key)){root.removeFromParent();fieldHorses.delete(h);continue}
  if(active){
   if(distance>.005&&!h.transfer&&!h.burst&&h.stormFear<.36&&h.bond<1){
    h.riddenCalm=(h.riddenCalm??0)+dt;
    if(h.riddenCalm>=4){h.riddenCalm=0;growHorseBond(h,.020)}
   }
   root.position.copy(p);root.position.y+=h.lift;root.rotation.y=hero.rotation.y;
   // The existing deformable contact shadow covers both rider and horse.
   shadow.visible=false;
  }else{
   if(root.position.distanceToSquared(p)<34**2)tickHorseWeather(h,root.position,dt,false);
   h.stamina=Math.min(5,h.stamina+dt*1.8*(1-.36*h.weatherFatigue));
   shadow.visible=true;h.rest=0;h.cooldown=Math.max(0,h.cooldown-dt);h.refusal=Math.max(0,h.refusal-dt);
  }
  const q=root.position;
  const range2=(p.x-q.x)**2+(p.z-q.z)**2;
  if(!active&&h.traits.wild){
   if(range2>9||locomotion.speed>2.4||swing)h.calm=0;
   else h.calm=Math.min(2,h.calm+dt);
  }
  root.visible=range2<84*84;
  if(!root.visible)continue;
  if(!active&&range2>32*32){
   if((h.nextGrazePose??0)>elapsed)continue;
   h.nextGrazePose=elapsed+.125;
  }
  const react=active?0:tickHorsePersonal(h,p,dt);
  const moved=active?distance:react||wanderHorse(h,p,dt);
  const speed=active?locomotion.speed:moved/Math.max(.001,dt);
  const weight=Math.min(1,speed/3),time=elapsed+h.offset;
  const gait=horseGaits[speed<5.6?0:speed<11?1:speed<18?2:3];
  const old=h.cycle;
  if(!h.jump&&!h.touchdown)h.cycle+=moved*2*Math.PI/(gait.stride*h.traits.breed.stride);
  const phase=h.cycle;
  // Drive the pose from the same stride and landing clocks as the hoof sounds.
  // The forelegs fold first over a jump and reach out before the hinds unfold.
  const air=h.jump?h.jump.time/h.jump.duration:0;
  const float=Math.sin(Math.PI*air);
  const land=active?Math.sin(Math.PI*h.landed/.15):0;
  const toss=Math.sin(Math.PI*h.refusal/.46)+h.stormFear*.55;
  const urge=active&&h.burst>0?Math.sin(Math.PI*blendAt(.52-h.cooldown,0,.38)):0;
  const slowing=active&&!h.jump&&!h.reverse?blendAt(((h.poseSpeed??speed)-speed)/Math.max(.001,dt),6,34)*weight:0;
  h.poseSpeed=speed;
  h.brace=(h.brace??0)+(slowing-(h.brace??0))*(1-Math.exp(-dt*(slowing?15:8)));
  const brace=h.brace,run=blendAt(speed,7,14),drive=weight*(1-float);
  const pulse=THREE.MathUtils.lerp(-Math.cos(phase*2),Math.sin(phase-.5),run);
  const breath=Math.sin(time*2.2);
  const bob=.011*breath+drive*(.036+.028*run)*pulse-.10*land-.04*brace;
  const pitch=.045*run*Math.sin(phase+.85)*(1-float)+.23*Math.sin(2*Math.PI*air)
   +.065*urge+.085*brace+.09*toss-.055*land;
  body.position.y=1.14+bob;
  const wind=horseWind(q,root.rotation.y);
  const crosswind=Math.sign(wind.cross)*blendAt(Math.abs(wind.cross),3,20);
  const braceWind=blendAt(wind.head,7,19);
  body.rotation.z=h.lean+.037*crosswind;
  const incline=active?(h.grade??0)*(1-float):0;
  body.rotation.x=pitch+incline;
  neck.rotation.x=.055*Math.sin(time*1.5)+drive*.102*Math.sin(phase)+.42*toss+
   .21*brace-.19*urge-.27*float-.15*land-
   (active?.14*(1-weight):h.traits.wild&&range2<9?.34*blendAt(h.calm,0,1):0);
  // A relaxed horse noses at forage after a few quiet seconds.
  const reins=active?gameKeyboard.movement(keys):null;
  const resting=!reins||!swing&&!shieldHeld()&&Math.hypot(reins.x,reins.z)<.09;
  const quiet=resting&&!h.personal&&h.stormFear<.20&&speed<.16&&!h.transfer&&!h.jump&&!h.social&&!h.refusal;
  h.grazeFor=quiet?h.grazeFor+dt:0;
  if(quiet&&h.grazeFor>2.7&&elapsed>=h.grazeAt){
   h.grazeAt=elapsed+1.1;
   const ground=groundBiome(q.x,q.z),cover=groundWinterAt(q.x,q.z,q.y);
   h.forage=horseForage.has(ground)&&cover.snow<.39&&horseDepth(q.x,q.z)<.03;
  }
  const grazing=quiet&&h.forage===true&&h.grazeFor>2.7&&Math.sin(time*.48)>.04;
  h.graze+=(Number(grazing)-h.graze)*(1-Math.exp(-dt*(grazing?2:5)));
  neck.rotation.x+=(-1.18+.08*Math.sin(time*6)-neck.rotation.x)*h.graze;
  neck.rotation.x-=.07*braceWind*(1-h.graze);
  neck.rotation.y=1.12*h.lean+.045*(1-weight)*Math.sin(time*1.1)-crosswind*.08;
  tail.rotation.z=.19*Math.sin(time*2.8)+.13*Math.sin(time*4.4)-1.4*h.lean+.48*crosswind;
  tail.rotation.x=-weight*.6-.31*urge-.25*float+.12*drive*Math.sin(phase-.4)-.22*braceWind;
  for(let i=0;i<legs.length;i++){
   const leg=legs[i],beat=gait.beats[i]*2*Math.PI;
   const a=phase-beat,dir=h.reverse?-1:1;
   const front=leg.end<0;
   const fold=front?blendAt(air,0,.22)*(1-blendAt(air,.52,.92)):
    blendAt(air,.12,.52)*(1-blendAt(air,.71,1));
   const flex=leg.end*(weight*.72*Math.max(0,-Math.sin(a))+.71*land+.29*brace);
   const stride=dir*weight*gait.swing*Math.cos(a+.85)-.38*flex-incline*.65;
   leg.upper.rotation.x=THREE.MathUtils.lerp(stride,front?1.23:-.79,fold)
    +(front?.28:-.13)*brace+(front?.46:-.37)*float*(1-fold);
   leg.lower.rotation.x=THREE.MathUtils.lerp(flex,front?-1.67:1.29,fold);
   const struck=Math.floor((old-beat)/(2*Math.PI))<Math.floor(a/(2*Math.PI));
   if(!h.jump&&(struck||active&&h.touchdown&&leg.end<0)){
    const audible=h.touchdown?i===0:gait===horseGaits[1]?i<2:gait!==horseGaits[2]||i!==3;
    hoofStrike(h,leg,h.touchdown?1.35:.65+.48*weight,audible&&active);
   }
  }
  for(const ear of h.ears)ear.rotation.x=.08*Math.sin(time*2.1);
  poseHorseMeeting(h,dt);
  if(!active)poseHorsePersonal(h);
  if(!active)continue;
  h.touchdown=false;
  // Rider rises off the saddle for the leap and takes the landing in the knees.
  const rise=.115*float+.033*urge+.035*drive*run*(1+pulse);
  const sit=.24*brace+.17*toss;
  rig.body.position.set(-.13*h.lean,1.79+bob+h.lift+rise,.05+.6*pitch-.085*float+.075*brace);
  rig.body.rotation.set(pitch+incline*.42,0,h.lean+.028*crosswind);
  rig.chest.rotation.set(-.08-.15*weight-.22*urge-.39*float-.18*land+sit-.55*pitch,.72*h.lean,.38*h.lean);
  rig.head.rotation.x+=.12*weight+.13*urge+.23*float-.62*sit;
  rig.head.rotation.y+=h.lean;
  for(let i=0;i<2;i++){
   const s=2*i-1;
   rig.hips[i].rotation.set(.99-.85*rise+.18*land+.09*brace,0,s*(.84-.14*urge),'ZXY');
   rig.knees[i].rotation.x=-1.32+.2*float-.22*land-.23*urge;
   rig.boots[i].rotation.set(.31+.18*urge-.12*float,0,-s*.49);
   rig.arms[i].rotation.set(.64-.19*brace+.18*float+.08*drive*Math.sin(phase)+s*h.lean,0,-s*.12);
   rig.elbows[i].rotation.x=.95+.24*brace-.3*float-.18*urge;
   rig.contacts[i].held=false;
  }
  if(swing)poseRidingCut(h);
  else if(!swordStowed){
   rig.arms[1].rotation.set(.12,0,.5);
   rig.elbows[1].rotation.x=.15;
   sword.rotation.set(-.63,-.8,0);
  }
 }
}
function nearbyHorse(p,nearest){
 if(Number.isFinite(nearest)||!hero.visible||benchRest||ferry?.passenger||isPinned()||targetLocked||heroToolBusy()||swing||guardStep.phase||swordCharge.input)return;
 let horse=null,best=2.6**2;
 for(const h of fieldHorses){
  const q=h.root.position,d=(p.x-q.x)**2+(p.z-q.z)**2;
  if(elapsed<h.remountAt||h.personal?.kind==='kick')continue;
  if(d<best&&Math.abs(p.y-q.y)<.88&&[.25,.5,.75].every(t=>canWalk(p.x+t*(q.x-p.x),p.z+t*(q.z-p.z)))){horse=h;best=d}
 }
 return horse;
}
