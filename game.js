// Local cartridge demo. Coordinates use +X east and -Z north.
'use strict';
const $ = id => document.getElementById(id);
const screenEl = $('screen');
const renderer = window.fieldSurface || new THREE.WebGLRenderer({antialias:false,powerPreference:'low-power'});
screenEl.prepend(renderer.domElement);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(49,1,.1,180);
let world, hero, sword, phase='title', overlay='title', elapsed=0, swing=0;
let inventory=[], obstacles=[], targets=[], flames=[], messageTime=0, action=null;
let soundOn=true, audio, hum, volume, last=performance.now();
const shoreKey='return-copy-043-shore';
let choir=[], savedDesert=false;
try{savedDesert=localStorage.getItem(shoreKey)==='1'}catch{}
function rememberShore(value){
 savedDesert=value;try{if(value)localStorage.setItem(shoreKey,'1');else localStorage.removeItem(shoreKey)}catch{}
}
const keys=new Set(), materials=new Map(), geometries=new Map(), stoneMaps=[];
let seed=32;
function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
function texture(id){
 const c=document.createElement('canvas'); c.width=c.height=64;
 const ctx=c.getContext('2d');
 for(let y=0;y<64;y+=16){for(let k=-1;k<3;k++){
  const x=k*32+(y%32?16:0),v=62+Math.floor(random()*26);
  ctx.fillStyle='rgb('+[v,v+2,v-5].join(',')+')';ctx.fillRect(x,y,31,15);
  ctx.fillStyle='#b1ae913e';ctx.fillRect(x+1,y,29,1);
 }}
 for(let i=0;i<840;i++){ctx.fillStyle=random()<.5?'#c1ba8e32':'#0a160e50';ctx.fillRect(random()*64,random()*64,1+random()*4,1+random()*3)}
 // Pixel-cut mortar, chips and lichen collect along alternate beds of stone.
 for(let row=0;row<4;row++){
 for(let n=0;n<8;n++){
 const x=Math.floor(random()*64),y=row*16+13,w=2+Math.floor(random()*6);
 ctx.fillStyle='#404637';ctx.fillRect(x,y,w,2);ctx.fillStyle='#686e53';ctx.fillRect(x+1,y-1,w-1,1);
 }
 let x=Math.floor(random()*60);ctx.fillStyle='#34392f';
 for(let j=0;j<7;j++){ctx.fillRect(x,row*16+j,1,1);if(j%2)x++}
 }
 const t=new THREE.CanvasTexture(c);t.magFilter=THREE.NearestFilter;t.colorSpace=THREE.SRGBColorSpace;stoneMaps[id]=t;return t;
}
texture(0);
function mesh(geometry,color,x,y,z,parent=world,stone=false){
 const key=color+':'+stone; if(!materials.has(key)) materials.set(key,new THREE.MeshLambertMaterial({color,map:stone?stoneMaps[0]:null,flatShading:true}));
 const m=new THREE.Mesh(geometry,materials.get(key));m.position.set(x,y,z);parent.add(m);return m;
}
function geo(key,build){if(!geometries.has(key))geometries.set(key,build());return geometries.get(key)}
function box(x,y,z,w,h,d,c,parent=world,stone=false){const m=mesh(geo('box',()=>new THREE.BoxGeometry()),c,x,y,z,parent,stone);m.scale.set(w,h,d);return m}
function rock(x,y,z,w,h,d,c,parent=world){const m=mesh(geo('rock',()=>new THREE.IcosahedronGeometry(1,0)),c,x,y,z,parent);m.scale.set(w,h,d);return m}
function cone(x,y,z,r,h,c,n=5,parent=world){return mesh(geo([r,h,n].join(','),()=>new THREE.ConeGeometry(r,h,n)),c,x,y,z,parent)}
function group(x=0,y=0,z=0,parent=world){const g=new THREE.Group();g.position.set(x,y,z);parent.add(g);return g}
function solid(x,z,w,d,angle=0){const body={x,z,w,d,cos:Math.cos(angle),sin:Math.sin(angle)};obstacles.push(body);return body}
function masonry(x,y,z,w,h,d,collide=false){
 cutStone(x,y,z,w,h,d,0xc5b99c,world,Math.min(w,d)>.8&&h<1?"monolith":"ashlar");if(collide)solid(x,z,w,d);
}
function torch(x,z){
 box(x,1.35,z,.17,2.1,.17,0x453526);
 const flame=flameSprite();flame.position.set(x,2.6,z);world.add(flame);flames.push(flame);
 const l=new THREE.PointLight(0xffa75c,13,10);l.position.set(x,2.8,z);world.add(l);
}
function lights(sky,power){
 if(phase==='desert'){
  const night=nightSky;
  world.add(new THREE.HemisphereLight(night?0xabc4e2:0xe0dfce,night?0x323646:0xb19175,night?.85:1.11));
  const sun=new THREE.DirectionalLight(night?0xc1cbe2:0xffe2ae,night?1.1:2.12);
  sun.position.set(-.9,1,-.55);world.add(sun);return;
 }
 world.add(new THREE.HemisphereLight(sky,0x514838,power));
 const l=new THREE.DirectionalLight(0xffe1ae,2);l.position.set(-8,14,-5);world.add(l);
}
let surveyLook=null;
function reset(stage){
 surveyLook=null;
 if(phase==='desert')saveFreightTravel();
 inlandRoad=null;resetHeroTool();
 benchRest=null;closeYardTalk();resetCombat();
 resetOrbit();
 hopper=null;grassPatches.clear();nextRustle=0;surfaceRipples.forEach(r=>r.z=-1000);
 if(world){world.traverse(o=>{if(o.userData.titleSky)o.userData.titleSky.dispose();if(o.userData.titleMaterial)o.userData.titleMaterial.dispose();if(o.userData.ruinPlate){o.material.map.dispose();o.material.dispose();o.geometry.dispose()}if(o.userData.grass)o.geometry.dispose();if(o.isInstancedMesh)o.dispose();if(o.userData.waterSurface)o.geometry.dispose();if(o.userData.passageWater)o.material.dispose();if(o.userData.temporary){o.geometry.dispose();o.material.dispose()}});scene.remove(world)}world=new THREE.Group();scene.add(world);phase=stage;obstacles=[];targets=[];flames=[];action=null;seed=71;
 scene.background=new THREE.Color(0x000000);scene.fog=null;$('hint').hidden=true;$('notice').textContent='';messageTime=0;
 $('area').textContent=stage==='desert'?'The far shore':''; slots();
}
function slots(){
 const list=$('slots');
 $('compass').hidden=phase==='title';
 list.replaceChildren();
 const carried=record?.liftCrank?[...inventory,'Winding handle']:inventory;
 for(const name of carried){
  if(name==='Compass')continue;
  const item=document.createElement('span');item.className='gear';
  item.dataset.item=name;item.textContent=name;list.append(item);
 }
}
function target(x,z,label,fn,r=1.95){targets.push({x,z,label,fn,r})}
function tell(msg,t=3){$('notice').textContent=msg;messageTime=t}
function noise(duration,level){
 if(!audio||!soundOn)return;const n=Math.ceil(audio.sampleRate*duration),buf=audio.createBuffer(1,n,audio.sampleRate),v=buf.getChannelData(0);
 for(let i=0;i<n;i++)v[i]=(Math.random()*2-1)*level*(1-i/n);
 const src=audio.createBufferSource();src.buffer=buf;src.connect(audio.destination);src.start();
}
function soundInit(){
 if(audio){audio.resume();return}
 audio=new AudioContext();hum=audio.createOscillator();volume=audio.createGain();const filter=audio.createBiquadFilter();
 hum.type='sawtooth';hum.frequency.value=68;filter.type='bandpass';filter.frequency.value=420;filter.Q.value=4;
 volume.gain.value=0;hum.connect(filter).connect(volume).connect(audio.destination);hum.start();
 for(let i=0;i<3;i++){
 const voice=audio.createOscillator(),band=audio.createBiquadFilter(),level=audio.createGain();
 voice.type=i===2?'triangle':'sawtooth';band.type='bandpass';band.Q.value=5;
 level.gain.value=0;voice.connect(band).connect(level).connect(audio.destination);voice.start();
 choir.push({voice,band,level});
 }
}
function tone(freq,duration,type='sine'){
 if(!audio||!soundOn)return;
 const osc=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime;
 osc.type=type;osc.frequency.setValueAtTime(freq,t);osc.frequency.exponentialRampToValueAtTime(freq*.59,t+duration);
 g.gain.setValueAtTime(.048,t);g.gain.exponentialRampToValueAtTime(.0001,t+duration);
 osc.connect(g).connect(audio.destination);osc.start();osc.stop(t+duration);
}
function showMenu(mode,title,label,caption){
 surveyLook=null;
 clearMouseGuardAndHold();
 mouseMenuButton.hidden=itemSlotButton.hidden=mode!=='pause';
 if(mode==='pause')itemSlotButton.textContent='I item · '+equippedItem();
 for(const button of mouseOptionButtons)button.hidden=mode!=='mouse';
 moonwalking=false;shieldBackwalk=false;guardStep.cutOnLanding=false;gameKeyboard.resetStick();cameraButton.hidden=formatButton.hidden=mode!=='pause';pendingCut=false;pendingEvade=false;resetOrbit();overlay=mode;$('menu').dataset.screen=mode;document.getElementById("heading").removeAttribute('aria-label');keys.clear();$('menu').hidden=false;$('heading').textContent=title;$('start').textContent=label;$('keys').textContent=caption;$('start').focus();
 $('hint').hidden=true;$('wander').hidden=true;$('scatter').hidden=true;syncRateSwitch();
}
function play(){
 if(overlay==='mouse'){overlay='';pause();mouseMenuButton.focus();return}
 if(overlay==='evaluated'){if(window.fieldMachineReset)window.fieldMachineReset();else location.reload();return}
 if(overlay==='title'){beginEvaluation();return}
 if(overlay==='pause'){soundInit();overlay='';$('menu').hidden=true}
}
$('start').onclick=play;
$('level-select').addEventListener('pointerover',e=>{
 if(overlay==='title'&&e.pointerType==='mouse'&&e.target.tagName==='BUTTON')e.target.focus();
});
if(savedDesert){
 // Reading a title label must not initialize a cartridge or migrate its save.
 let progress;
 try{progress=JSON.parse(localStorage.getItem(basinKey))?.lakeTest}catch{}
 if(progress&&!progress.closed)$('start').textContent='Continue lake test';
 else if(progress?.closed)$('start').textContent='Repeat lake test';
 $('wander').textContent='Continue in desert';
}
$('scatter').onclick=()=>{
 soundInit();loadBasin();inventory=(record.items||[]).slice();keys.clear();
 overlay='';$('menu').hidden=true;$('hud').hidden=false;evaluating=false;
 desert(false,{randomField:true});
};
$('wander').onclick=()=>{
 soundInit();loadBasin();inventory=(record.items||[]).slice();keys.clear();
 overlay='';$('menu').hidden=true;$('hud').hidden=false;evaluating=false;continueInland(savedDesert);
};
$('sound').onclick=()=>{soundOn=!soundOn;soundInit();$('sound').setAttribute('aria-pressed',String(!soundOn));$('sound').setAttribute('aria-label',soundOn?'Mute sound':'Unmute sound')};
const gameKeyboard=new window.FieldKeyboard();
let pendingCut=false,pendingEvade=false;
function fieldMouseActive(event){
 return !overlay&&!yardTalk&&!benchRest&&!event.target.closest('button,dialog');
}
// Saved independently so either physical button can be held or clicked.
const mouseOptions={swap:false,shieldToggle:false,lockHold:false};
try{
 const saved=JSON.parse(localStorage.getItem('theseus-mouse-controls'));
 for(const key of Object.keys(mouseOptions))if(typeof saved?.[key]==='boolean')mouseOptions[key]=saved[key];
}catch{}
let mouseOwnsLock=false;
function shieldButton(){return mouseOptions.swap?1:2}
function clearMouseGuardAndHold(){
 keys.delete('mouseGuard');
 if(mouseOwnsLock&&targetLocked)releaseCombatLock();
 mouseOwnsLock=false;
}
const mouseMenuButton=document.createElement('button');
mouseMenuButton.textContent='Mouse controls';mouseMenuButton.hidden=true;cameraButton.after(mouseMenuButton);
let selectedItem='Field map',lanternLit=true;
try{selectedItem=localStorage.getItem('field-item-slot')||selectedItem}catch{}
function carriedActions(){
 return inventory.includes('Lantern')?['Field map','Lantern','Empty']:['Field map','Empty'];
}
function equippedItem(){
 return carriedActions().includes(selectedItem)?selectedItem:'Field map';
}
const itemSlotButton=document.createElement('button');
itemSlotButton.id='item-slot';itemSlotButton.hidden=true;mouseMenuButton.before(itemSlotButton);
itemSlotButton.onclick=()=>{
 const items=carriedActions();
 selectedItem=items[(items.indexOf(equippedItem())+1)%items.length];
 itemSlotButton.textContent='I item · '+selectedItem;
 try{localStorage.setItem('field-item-slot',selectedItem)}catch{}
};
function useEquippedItem(){
 if(isPinned()||guardStep.phase||swing||heroToolBusy()||yardTalk||benchRest)return;
 const item=equippedItem();
 if(item==='Field map'){
  if(phase==='desert')openChart();
  else tell('Only the open country is charted.',2);
 }else if(item==='Lantern'){
  const lamp=hero.getObjectByName('Carried lantern');
  if(lamp){lanternLit=!lamp.visible;lamp.visible=lanternLit;tone(lanternLit?440:270,.045)}
 }
}
mouseMenuButton.onclick=()=>showMenu('mouse','Mouse controls','Back','');
const mouseOptionButtons=['swap','shieldToggle','lockHold'].map(key=>{
 const button=document.createElement('button');button.hidden=true;mouseMenuButton.before(button);
 function label(){
  if(key==='swap')return mouseOptions.swap?'Middle · Shield / Right · Lock':'Right · Shield / Middle · Lock';
  if(key==='shieldToggle')return 'Shield · '+(mouseOptions.shieldToggle?'Toggle':'Hold');
  return 'Target lock · '+(mouseOptions.lockHold?'Hold':'Toggle');
 }
 button.textContent=label();
 button.onclick=()=>{
  clearMouseGuardAndHold();mouseOptions[key]=!mouseOptions[key];
  button.textContent=label();lastInkKey=null;
  try{localStorage.setItem('theseus-mouse-controls',JSON.stringify(mouseOptions))}catch{}
 };
 return button;
});
screenEl.addEventListener('mousedown',event=>{
 if(!fieldMouseActive(event))return;
 if(surveyLook){surveyLook=null;keys.clear();event.preventDefault();return}
 if(event.button===0){
  if(guardStep.phase===1&&(guardStep.kind==='hop'||guardStep.kind==='flip')){
   if(guardStep.duration-guardStep.time<=.10)guardStep.cutOnLanding=true;
  }else pendingCut=true;
  return;
 }
 if(event.button!==1&&event.button!==2)return;
 event.preventDefault();
 if(event.button===shieldButton()){
  if(mouseOptions.shieldToggle&&keys.has('mouseGuard'))keys.delete('mouseGuard');
  else {keys.add('mouseGuard');tryGlideLanding()}
 }else if(!mouseOptions.lockHold)requestTargetLock();
 else if(!targetLocked){requestTargetLock();mouseOwnsLock=targetLocked}
});
screenEl.addEventListener('auxclick',event=>{if(event.button===1&&fieldMouseActive(event))event.preventDefault()});
function requestTargetLock(){
 mouseOwnsLock=false;
 if(!ferry?.passenger&&!isPinned())toggleCombatLock();
}
function releaseMouseButton(button){
 if(button===shieldButton()){
  if(!mouseOptions.shieldToggle)keys.delete('mouseGuard');
 }else if(mouseOwnsLock&&(button===1||button===2)){
  if(targetLocked)releaseCombatLock();mouseOwnsLock=false;
 }
}
window.addEventListener('mouseup',event=>releaseMouseButton(event.button));
window.addEventListener('mousemove',event=>{
 if(!(event.buttons&2))releaseMouseButton(2);
 if(!(event.buttons&4))releaseMouseButton(1);
});
screenEl.addEventListener('pointercancel',clearMouseGuardAndHold);
screenEl.addEventListener('contextmenu',event=>{if(fieldMouseActive(event))event.preventDefault()});
function strike(){
 if(heroToolBusy())return;
 // A retreating cut spends the existing glide and commits to normal sword recovery.
 beginSwordCut(moonwalking&&!targetLocked&&!shieldHeld()?locomotion.speed:0);
}
function pause(){
 if(overlay)return;
 showMenu('pause','Paused','Resume','');
 const bindings=[['WASD / arrows','Move'],['Space','Act / roll'],['E','Examine / talk'],['L click','Sword'],[mouseOptions.swap?'M click / F':'R click / F','Shield'],[mouseOptions.swap?'R click / Z':'M click / Z','Target lock'],['X','Evade'],['Shift','Walk + shield'],['V','Look around']];
 if(phase==='desert'||phase==='relay'){
  bindings[0]=['WASD / arrows','Move'];
  bindings.push(['Q / R','Turn / shield pivot'],['C','Recenter']);
  if(phase==='desert')bindings.push(['M','Field map']);
 }
 for(const [key,action] of bindings){
  const row=document.createElement('span'),binding=document.createElement('b');
  row.className='binding';binding.textContent=key;row.append(binding,action);$('keys').append(row);
 }
}
window.addEventListener('blur',()=>{gameKeyboard.clear();pendingCut=false;pendingEvade=false;keys.clear();resetOrbit();pause()});
window.addEventListener('keydown',e=>{
 const key=gameKeyboard.edge(e,true);if(key===null)return;
 const k=key.toLowerCase();
 if([' ','arrowup','arrowdown','arrowleft','arrowright','enter'].includes(k))e.preventDefault();
 if(e.repeat)return;
 if(!overlay&&benchRest&&['e','escape',' ','w','a','s','d','arrowup','arrowdown','arrowleft','arrowright'].includes(k)){
  leaveBrakeBench();if(['e','escape',' '].includes(k)){e.preventDefault();return}
 }
 if(!overlay&&yardTalk&&['e','enter','escape',' '].includes(k)){
  e.preventDefault();if(k==='e'||k==='enter'||k===' ')turnTalkPage();else closeYardTalk();return;
 }
 if(overlay==='intake-photo'){if(['e','escape','enter',' '].includes(k)){e.preventDefault();putAwayPhoto()}return}
 if(overlay==='chart'){
  if(k==='arrowleft'||k==='arrowright')cycleChart(k==='arrowleft'?-1:1);
  if(k==='m'||k==='escape'||(k==='i'&&equippedItem()==='Field map')){e.preventDefault();closeChart()}
  if(k==='enter'){e.preventDefault();const control=document.activeElement;if(control?.tagName==='BUTTON')control.click();else closeChart()}
  return;
 }
 if(overlay&&['arrowup','arrowdown'].includes(k)){
  const titleSelect=overlay==='title'&&$('heading').querySelector('img');
  const controls=titleSelect?[...$('level-select').querySelectorAll('button')]:[...$('menu').querySelectorAll('button'),$('sound')];
  const choices=controls.filter(el=>!el.hidden);
  const i=Math.max(0,choices.indexOf(document.activeElement));
  choices[(i+(k==='arrowup'?-1:1)+choices.length)%choices.length].focus();return;
 }
 if(!overlay&&surveyLook){
  if(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright','q','r'].includes(k)){keys.add(k);return}
  surveyLook=null;keys.clear();
  if(k!=='escape')return;
 }
 if(!overlay&&k==='v'){
  if(!guardStep.phase&&!swing&&!targetLocked&&!benchRest&&!heroToolBusy()&&!isPinned()&&hero.visible){
   surveyLook={yaw:hero.rotation.y,pitch:0};locomotion.speed=0;
   pendingEvade=false;pendingCut=false;gameKeyboard.resetStick();resetOrbit();
  }
  return;
 }
 if(!overlay&&phase==='desert'&&!isPinned()&&k==='m'){openChart();return}
 if(overlay){if(k==='enter'&&document.activeElement===$('sound')){$('sound').click();return}if(k==='enter'&&$('menu').contains(document.activeElement)&&document.activeElement.tagName==='BUTTON'){document.activeElement.click();return}if(k==='enter'||((overlay==='pause'||overlay==='mouse')&&k==='escape'))play();return}
 if(k==='escape')return pause();
 if(['q','r','c'].includes(k))beginOrbit(k);
 if(k==='i'){useEquippedItem();return}
 if((k===' '||k==='e')&&action&&!isPinned()&&!heroToolBusy()&&!guardStep.phase){action.fn();return}
 if(k==='z')requestTargetLock();
 if(k==='shift'||k==='f')tryGlideLanding();
 if(k==='x'||(k===' '&&!isPinned())){
  const step=guardStep;
  if(step.phase!==1||(step.kind!=='roll'&&step.duration-step.time<=.10)){
   pendingEvade={key:k,pressed:e.timeStamp,short:false};
  }
 }
 keys.add(k);
});window.addEventListener('keyup',e=>{const key=gameKeyboard.edge(e,false);if(key===null)return;const k=key.toLowerCase();keys.delete(k);pivotKeys.delete(k);
 const press=pendingEvade||guardStep.press;
 if(press&&press.key===k&&e.timeStamp-press.pressed<=80)press.short=true;
 const axis=gameKeyboard.movement(keys);if(!axis.x&&!axis.z)strideBearing=null});
function canWalk(x,z,vaultBody=null){
 if(phase==='lift'&&!liftFloorAllows(x,z))return false;
 if(phase==='intake'&&!intakeFloorAllows(x,z))return false;
 const bounds={relay:[8,-8,8],crypt:[4.8,-8.7,8.2]}[phase];
 if(bounds&&(Math.abs(x)>bounds[0]||z<bounds[1]||z>bounds[2]))return false;
 if(phase==='desert'&&(lakeDistance(x,z)<.74||raceBlocks(x,z)))return false;
 if(phase==='relay'&&!onRelayFloor(x,z))return false;
 return !obstacles.some(o=>{
 if(o===vaultBody)return false;
 const dx=x-o.x,dz=z-o.z;
 return Math.abs(dx*o.cos-dz*o.sin)<o.w/2+.29&&Math.abs(dx*o.sin+dz*o.cos)<o.d/2+.29
 })
}
// Keep a little push-off and plant time, while letting a new direction take effect immediately.
const locomotion={actor:null,speed:0,dx:0,dz:0};
function stepHero(dt,x,z,running,cornerSpeed=1,holdFacing=false){
 const m=locomotion,p=hero.position,input=Math.hypot(x,z);
 if(m.actor!==hero){m.actor=hero;m.speed=0;m.dx=m.dz=0}
 if(isPinned()||(phase==='desert'&&ferry?.passenger)){m.speed=0;return}
 if(heroToolBusy()||benchRest){m.speed=0;return}
 const guard=guarding();
 if(stepCombatMovement(dt,m))return;
 const top=moonwalking?2.8:guard?2.2:(targetLocked||holdFacing)?4.1:running?(phase==='desert'?10:7):5;
 if(input){
  x/=input;z/=input;
  if(m.dx*x+m.dz*z<-.35)m.speed=Math.min(m.speed,3.6);
  const angle=Math.atan2(-x,-z),turn=arcDelta(angle,hero.rotation.y);
  if(!guard&&!targetLocked&&!holdFacing&&!moonwalking){
   hero.rotation.y+=Math.sign(turn)*Math.min(Math.abs(turn),(running?19:24)*dt);
   m.dx=-Math.sin(hero.rotation.y);m.dz=-Math.cos(hero.rotation.y);
   if(Math.abs(arcDelta(angle,hero.rotation.y))>Math.PI/2){m.speed=0;return}
  }else{m.dx=x;m.dz=z}
 }
 if(guard||holdFacing)m.speed=Math.min(m.speed,holdFacing&&!input?0:top);
 const goal=Math.min(1,input)*top*cornerSpeed,old=m.speed,delta=goal-old;
 const rollingOut=guardStep.kind==='roll'&&guardStep.phase===2&&input&&!guard&&m.speed>goal;
 m.speed=rollingOut?Math.max(goal,old-22*dt):window.fieldKernels?.accelerate(old,goal,dt)??
  (old+Math.sign(delta)*Math.min(Math.abs(delta),dt*(delta>0?(old<5?40:27):80)));
 const stride=(old+m.speed)*.5*dt;
 if(targetLocked&&guardTarget){
  // Stop forward travel at contact without suppressing the sideways part of a diagonal.
  const dx=guardTarget.x-p.x,dz=guardTarget.z-p.z,range=Math.hypot(dx,dz);
  if(range>.001&&stride>0){
   const nx=dx/range,nz=dz/range;
   const excess=Math.max(0,m.dx*nx+m.dz*nz-Math.max(0,range-.68)/stride);
   if(excess){m.dx-=nx*excess;m.dz-=nz*excess}
  }
 }
 if(!stride)return;
 const count=Math.max(1,Math.ceil(stride/.24));
 for(let i=0;i<count;i++){
  const cx=p.x+m.dx*stride/count,cz=p.z+m.dz*stride/count;
  if(canWalk(cx,p.z))p.x=cx;
  if(canWalk(p.x,cz))p.z=cz;
 }
}
function move(dt){
 if(pendingCut){
  if(!swing){pendingCut=false;strike()}
  else if(swordAction.time<swordTiming.end-.12)pendingCut=false;
 }
 let {x,z}=gameKeyboard.movement(keys);
 if(surveyLook){
  if(isPinned()||targetLocked)surveyLook=null;
  else{
   surveyLook.yaw+=dt*1.8*(Number(keys.has('q'))-Number(keys.has('r'))-x);
   surveyLook.pitch=THREE.MathUtils.clamp(surveyLook.pitch-z*dt*1.25,-1.10,1.10);
   x=0;z=0;
  }
 }
 const holdFacing=(keys.has('w')||keys.has('arrowup'))&&(keys.has('s')||keys.has('arrowdown'));
 const keepGlide=moonwalking&&(!guardStep.phase||guardStep.kind==='flip');
 const backwalk=z>0&&(!x||moonwalking)&&!targetLocked&&!swing&&(keepGlide||(!pendingEvade&&!guardStep.phase))&&!isPinned()&&!heroToolBusy()&&!benchRest&&!ferry?.passenger;
 if(!backwalk||shieldHeld())moonwalking=false;
 else if(shieldBackwalk)moonwalking=true;
 shieldBackwalk=backwalk&&guarding();
 updateCombatFacing(dt);
 if(!surveyLook)advanceOrbit(dt,x,z);
 const p=hero.position;
 const running=!keys.has('shift')&&!guarding()&&!isPinned();
 const oldX=p.x,oldZ=p.z;
 let cornerSpeed=1;
 {
  let heading=targetLocked?lockedMovementBearing():(guarding()||holdFacing||moonwalking)?hero.rotation.y:movementBearing(x,z);
  if(guarding()||holdFacing)strideBearing=null;
  const steerRun=z<0&&fieldSteering()&&!targetLocked&&!shieldHeld()&&!swing&&!guardStep.phase;
  if(pendingEvade&&guardStep.phase!==1){
   const chained=(guardStep.phase===2&&guardStep.kind!=='roll')||guardStep.phase===3;
   if(chained)guardStep.phase=0;
   if(!guardStep.phase){
    const press=pendingEvade;pendingEvade=false;
    beginEvade(steerRun?0:x,z,heading,holdFacing,press);
   }
  }
  const lateralKey=x;
  if(holdFacing)gameKeyboard.stickZ=0;
  if(!x&&!z)gameKeyboard.resetStick();
  ({x,z}=gameKeyboard.travel(x,z,dt,moonwalking?4:8));
  if(!moonwalking)moonwalkYawLag=0;
  if(moonwalking&&guardStep.phase!==1){
   // Steer the retreat with the rear of the hero leading the turn.
   const stick=gameKeyboard.stickX;
   const steer=stick*(.55+.45*Math.abs(stick));
   z=gameKeyboard.stickZ;
   const yawStep=steer*z*.85*dt;
   heading+=yawStep;
   followMoonwalkTurn(yawStep,dt);
   hero.rotation.y=heading;
   x=.12*steer;
  }
  if(steerRun&&!guardStep.phase){
   // Preserve fine onset, but a released key cannot add another degree of steering.
   const lateral=Math.sign(gameKeyboard.stickX)===Math.sign(lateralKey)?gameKeyboard.stickX:0;
   const yawStep=-lateral*1.4*dt;
   heading+=yawStep;
   cornerSpeed=1-.24*Math.abs(lateral);
   if(followHeading&&!keys.has('q')&&!keys.has('r')&&recenterYaw===null){
    // Carry the view through the same arc. Ease away any initial framing offset.
    viewAngle+=yawStep;
    const error=arcDelta(heading,viewAngle);
    viewAngle+=THREE.MathUtils.clamp(error*(1-Math.exp(-dt*4)),-.85*dt,.85*dt);
   }
   strideBearing=heading;
   z=-Math.hypot(x,z);x=0;
  }
  const c=Math.cos(heading),s=Math.sin(heading);[x,z]=[c*x+s*z,-s*x+c*z];
 }
 tickContactCels(dt);tickFieldCondition(dt);
 stepHero(dt,x,z,running,cornerSpeed,holdFacing);
 if(phase==='intake')tickIntake(dt);
 if(phase==='lift')tickLiftHouse(dt);
 hero.position.y=phase==='intake'?intakeWalkingHeight(p.x,p.z):phase==='lift'?liftFloorHeight(p.x,p.z):0;advanceCombat(dt);
 animateHero(dt,Math.hypot(p.x-oldX,p.z-oldZ),running);
 if(phase==='desert'){
  updatePassage(dt,oldX,oldZ);updateBasin(dt);
 }
 applyHeroTool(dt);poseBenchRest(dt);resolveSwordContact();
 if(phase==='desert'){
  updateInlandRoad(dt);tickQuarry(dt);updateFreightKitchen(dt);tickFreightSurvey(dt);chartCartRuts(p,dt);tickYardTalk();
  tickDirector(dt,oldX,oldZ);tickFreightMemory(dt,oldX,oldZ);updateHopper(dt);
  stepAtSill(dt,!ferry?.passenger&&(p.x!==oldX||p.z!==oldZ));
  brushGrass(dt,oldX,oldZ);cutGrass(dt);
 }
 if(phase==='relay')updateRelay();
 // A hidden or inaccessible prompt must not eat the interaction beside it.
 let nearest=Infinity,hint='';action=null;
 for(const t of targets){
  const dx=t.x-p.x,dz=t.z-p.z,dist=dx*dx+dz*dz;
  if(dist>=t.r*t.r||dist>=nearest)continue;
  const label=typeof t.label==='function'?t.label():t.label;
  if(label){action=t;hint=label;nearest=dist}
 }

 hint=(phase==='lift'?(hint||liftCreatureHint()):combatHint())||hint;
 if(benchRest)hint='E · Stand up';
 $('hint').textContent=hint.replaceAll('E ·','Space ·');$('hint').hidden=!hint;
}
function resize(){
 frameBounds=screenEl.getBoundingClientRect();
 const {width,height}=frameBounds;
 const scale=Math.min(devicePixelRatio,2,1440/height);
 renderer.setSize(Math.round(width*scale),Math.round(height*scale),false);
 displayMaterial.uniforms.outputRows.value=renderer.domElement.height;
 camera.aspect=width/height;camera.updateProjectionMatrix();
 updatePictureMode();
 lastInkKey=null;
}
function updatePictureMode(){
 const {width,height}=frameBounds;
 // An interlaced title plate and the controlled ferry shot have their own video timings.
 const title=phase==='title',ferryShot=phase==='desert'&&ferry?.passenger;
 const h=Math.max(1,Math.min(title?480:240,Math.round(height)));
 const w=Math.max(1,Math.round(h*width/Math.max(1,height)*(ferryShot?1.2:1)));
 if(cartridgeBuffer.width===w&&cartridgeBuffer.height===h)return;
 cartridgeBuffer.setSize(w,h);sparePicture.setSize(w,h);
 previousActor=null;freezeActor=null;lastInkKey=null;
 const u=displayMaterial.uniforms;u.width.value=w;u.rows.value=h;
}

// A separate attract tableau keeps the title independent of the live survey and save.
let titleSkiff,titleWater;
function titleLanding(){
 reset('title');scene.background=new THREE.Color(0xb8af98);scene.fog=new THREE.FogExp2(0xb8b7a3,.020);
 lights(0xc6cfbf,1.4);
 const shore=group(),distant=group();
 const sky=document.createElement('canvas');sky.width=320;sky.height=160;
 const skyInk=sky.getContext('2d'),dawn=skyInk.createLinearGradient(0,0,0,128);
 dawn.addColorStop(0,'#465b75');dawn.addColorStop(.36,'#929fa9');dawn.addColorStop(.64,'#cbb893');dawn.addColorStop(1,'#acb9b3');
 skyInk.fillStyle=dawn;skyInk.fillRect(0,0,320,160);
 // A narrow strip of hand-shaped cloud banks behind the real-time lake.
 const clouds=[[8,48,46],[48,51,29],[98,43,66],[176,49,45],[231,37,53],[279,51,34]];
 for(const [x,y,length] of clouds){
  for(let j=0;j<4;j++){
   const inset=[9,3,0,5][j];skyInk.fillStyle=['#b0b1ab','#c6bfad','#cfc5ad','#b7b4a7'][j];
   skyInk.fillRect(x+inset+j,y+j,length-2*inset,1);
  }
 }
 const skyMap=new THREE.CanvasTexture(sky);skyMap.colorSpace=THREE.SRGBColorSpace;scene.background=skyMap;world.userData.titleSky=skyMap;
 paintedBank(distant,88,13.8,0,-.05,-45,0);
 const house=group(6,0,-2.5,shore);house.rotation.y=-.41;
 for(const side of [-1,1]){
  box(0,2.74,side*1.08,6.35,.20,2.30,side>0?0x755248:0x57423b,house).rotation.x=side*.50;
  for(let i=0;i<3;i++)box(-2.52+i*2.53,.83,side*1.67,.19,2.98,.19,0x605444,house);
  box(side*2.62,1.38,0,.17,2.1,3.11,0x93886c,house);
  box(side*1.68,1.3,1.66,1.49,1.82,.13,0xa39473,house);
  for(const z of [-1.80,1.80])box(side*1.70,.94,z,1.56,.08,.08,0x5c5f4f,house);
 }
 for(let i=0;i<10;i++){
  const x=-2.53+i*.56;
  if(Math.abs(x)<.99||Math.abs(x)>2.42)continue;
  box(x,1.35,1.775,.038,1.76,.04,i%3===0?0x655f4d:0x81775e,house);
 }
 for(const side of [-1,1])for(let i=0;i<4;i++){
  const z=side*(.25+i*.55),y=3.46-Math.abs(z)*.55;
  box(0,y,z,6.24,.075,.09,i%2?0x70554a:0x906451,house);
 }
 box(2.1,1.63,1.8,.79,.65,.085,0x5e5747,house);box(2.1,1.63,1.855,.64,.49,.022,0x756a54,house);
 box(2.1,1.63,1.874,.047,.52,.017,0x4e493e,house);
 box(-1.55,3.35,.4,.64,1.75,.67,0x817968,house);box(-1.55,4.21,.4,.85,.17,.83,0x665f50,house);
 box(0,3.36,0,6.55,.16,.17,0x584a3c,house);
 box(0,.34,0,5.65,.19,4.0,0x6e604a,house);
 for(let i=0;i<8;i++)box(.19,.34,2.24+i*.46,1.26,.13,.432,i%2?0x978263:0x806f56,house);
 // A lantern and its slatted shutter pick out the open bay at first light.
 box(.82,1.86,1.84,.34,.42,.19,0x563f2e,house);
 const wick=box(.82,1.83,1.952,.24,.28,.04,0xf6cb81,house);
 wick.material.emissive.setHex(0xba7a33);box(.82,1.83,1.98,.245,.028,.024,0x795332,house);
 for(const x of [-.59,.98])box(x,.25,4.95,.16,1.48,.16,0x5c5343,house);
 const b=titleSkiff=group(-4.8,0,3.25,shore);b.rotation.y=1.04;
 const hull=geo('title punt',()=>{
  const stations=[[-2.35,.055,.56],[-1.48,.57,.41],[.78,.65,.35],[1.98,.4,.43]],v=[],ix=[];
  for(const [z,w,h] of stations)v.push(-w,h,z,-w*.66,.02,z,w*.66,.02,z,w,h,z);
  for(let i=0;i<3;i++)for(let k=0;k<3;k++){const a=i*4+k;ix.push(a,a+4,a+1,a+1,a+4,a+5)}
  ix.push(12,14,13,12,15,14);
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(v,3));g.setIndex(ix);g.computeVertexNormals();return g;
 });
 const boat=mesh(hull,0x664938,0,0,0,b);boat.material.side=THREE.DoubleSide;
 for(const z of [-1,.73])box(0,.38,z,1.12,.08,.23,0x9e8565,b);
 const oar=box(.11,.51,-.18,.075,.073,3.35,0xab9066,b);oar.rotation.y=.25;
 for(let i=0;i<16;i++){
  const x=-10.3+(i%4)*.4,z=4.8+(i%5)*.58,h=1.4+.8*Math.cos(i*1.62);
  box(x,h*.45,z,.038,h,.047,0x6b7150,shore).rotation.z=.13*Math.sin(i);
 }
 makeWaterImage(shore,0,.74,b);makeWaterImage(b,0,.74);
 const plane=geo('title lake plane',()=>new THREE.PlaneGeometry(160,128));
 titleWater=new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{time:{value:0}},
  vertexShader:'varying vec2 p;void main(){vec4 w=modelMatrix*vec4(position,1.);p=w.xz;gl_Position=projectionMatrix*viewMatrix*w;}',
  fragmentShader:`varying vec2 p;uniform float time;void main(){
   float a=sin(p.y*4.8+sin(p.x*.43+time*.32)*.68+time*.42);
   float glint=smoothstep(.91,.985,a)*smoothstep(.0,.92,sin(p.x*.81+p.y*.6));
   float haze=1.-smoothstep(-48.,5.,p.y);
   vec3 water=mix(vec3(.16,.22,.215),vec3(.335,.37,.326),haze);
   gl_FragColor=vec4(water+glint*.036,.79);
   #include <colorspace_fragment>
  }`});
 const water=new THREE.Mesh(plane,titleWater);water.rotation.x=-Math.PI/2;water.renderOrder=2;water.userData.titleMaterial=titleWater;world.add(water);
}
window.addEventListener('resize',resize);resize();titleLanding();
function frame(now){
 requestAnimationFrame(frame);const dt=THREE.MathUtils.clamp((now-last)/1000,0,.05);last=now;
 if(!overlay||overlay==='title')elapsed+=dt;
 if(overlay==='intake-photo')updateFerry(dt);
 if(!overlay){move(dt);messageTime-=dt;if(messageTime<=0)$('notice').textContent=''}
 if(phase==='title'){
 titleSkiff.position.y=.035*Math.sin(elapsed*.71);titleSkiff.rotation.z=.015*Math.sin(elapsed*.84);
 titleWater.uniforms.time.value=elapsed;
 camera.position.set(-.85+.55*Math.sin(elapsed*.08),2.60,13.5);camera.lookAt(0,1.15,-3.1);
 }else if(surveyLook){
 const {yaw,pitch}=surveyLook,p=hero.position,eye=p.y+1.55;
 camera.position.set(p.x,eye,p.z);
 camera.lookAt(p.x-Math.sin(yaw)*Math.cos(pitch),eye+Math.sin(pitch),p.z-Math.cos(yaw)*Math.cos(pitch));
 if(phase==='desert'){camera.updateMatrixWorld();evaluationFrame(dt)}
 }else if(phase==='lift'){liftCamera(dt);
 }else if(phase==='intake'){intakeCamera();
 }else if(phase==='desert'){fieldView(dt);camera.updateMatrixWorld();evaluationFrame(dt);
 }else if(phase==='relay'){
 const p=hero.position, d=7;
 camera.position.set(p.x+Math.sin(viewAngle)*d,p.y+4.5,p.z+Math.cos(viewAngle)*d);
 camera.lookAt(p.x-Math.sin(viewAngle)*3,p.y+1.35,p.z-Math.cos(viewAngle)*3);

 }else{
 const p=hero.position;
 camera.position.set(p.x*.89,8.4,p.z+6.8);camera.lookAt(p.x*.91,.95,p.z-3.2);
 }
 if(phase==='desert')facePoolFlames();
 flames.forEach((f,i)=>{f.material=flameFrames[(Math.floor(elapsed*8)+i)%4]});
 if(audio){
 updateMusic();
 let gain=0;if(!overlay&&soundOn){
 if(phase==='relay')gain=.043;
 if(phase==='desert')gain=returningMoan();
 }
 volume.gain.setTargetAtTime(gain*(.75+.2*Math.sin(elapsed*1.15)),audio.currentTime,.08);
 choir.forEach(({voice,band,level},i)=>{
 const breath=.5+.5*Math.sin(elapsed*(.61+i*.27)+2*Math.sin(elapsed*.19+i));
 voice.frequency.value=([109,151,367][i]+Math.sin(elapsed*.8+i)*9);
 band.frequency.value=350+breath*(i===2?1500:430);
 level.gain.setTargetAtTime(i===2?0:gain*breath*breath*.62,audio.currentTime,.06);
 });
 hum.frequency.value=(phase==='desert'?57:73)+Math.sin(elapsed*.67)*8+Math.sin(elapsed*1.71)*3;
 }
 if(!$('compass').hidden){
 camera.updateMatrix();const bearing=Math.atan2(camera.matrix.elements[8],camera.matrix.elements[10]);
 $('dial').style.transform='rotate('+bearing+'rad)';
 $('dial').firstElementChild.style.transform='rotate('+(-bearing)+'rad)';
 }
 if(surveyLook){
  const visible=hero.visible;hero.visible=false;
  try{presentCartridge(now)}finally{hero.visible=visible}
 }else presentCartridge(now);
}
requestAnimationFrame(frame);


