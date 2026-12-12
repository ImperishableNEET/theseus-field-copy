'use strict';
const fieldPad=(()=>{
 const labels=[
  ['x','Tilt the stick right'],['z','Tilt the stick down'],
  ['a','Press A'],['b','Press B'],['lock','Press Z'],['shield','Press R'],['start','Press START'],
  ['map','Press L'],['leftC','Press C-Left'],['rightC','Press C-Right'],
  ['upC','Press C-Up'],['downC','Press C-Down'],
  ['up','Press D-pad Up'],['down','Press D-pad Down'],['left','Press D-pad Left'],['right','Press D-pad Right']
 ];
 const directions={up:'ArrowUp',down:'ArrowDown',left:'ArrowLeft',right:'ArrowRight'};
 const commands={shield:'f',map:'i',leftC:'q',rightC:'r',upC:'v',downC:'c',...directions};
 // Full HID report 0x30. Button bits exclude battery, charging and stick bytes.
 const fullReportButtons={a:3,b:2,lock:23,shield:6,start:9,map:22,leftC:1,rightC:8,upC:0,downC:7,up:17,down:16,left:19,right:18};
 /** @type {Record<string, {button: number} | {axis: number, center: number, sign: number, range: number}>} */
 const directDefaults=Object.fromEntries(Object.keys(fullReportButtons).map((role,button)=>[role,{button}]));
 directDefaults.x={axis:0,center:0,sign:1,range:.8};
 directDefaults.z={axis:1,center:0,sign:1,range:.8};
 const hidVendor=0x057e,hidProduct=0x2019;
 const windows=/^Win/.test(navigator.platform);
 const rawRetroPad=pad=>windows&&/057e.*2019/i.test(pad.id);
 const launchPage=(()=>{
  try{if(window.parent.location.origin===window.location.origin||window.location.href==='about:blank')return window.parent.location}
  catch{}
  return window.location;
 })();
 const localPadFeed=launchPage.origin==='http://127.0.0.1:27332'&&new URLSearchParams(launchPage.search).get('pad')==='local';
 let directDevice=null,directPad=null,lastReport=0;
 const storage='theseus-pad-profiles-v2';
 let savedProfiles={};
 try{
  localStorage.removeItem('theseus-pad-profiles-v1');
  savedProfiles=JSON.parse(localStorage.getItem(storage))||{};
 }catch{}
 const profiles={...savedProfiles};
 const standard={};
 for(const [role,index] of Object.entries({a:0,b:2,lock:6,shield:5,start:9,map:8,leftC:4,rightC:7,upC:3,downC:1,up:12,down:13,left:14,right:15}))
  standard[role]={button:index};
 standard.x={axis:0,center:0,sign:1};standard.z={axis:1,center:0,sign:1};
 const dialog=document.createElement('dialog');
 dialog.id='field-pad-setup';
 dialog.innerHTML='<h2>Controller setup</h2><p role="status"></p><output></output><p><button type="button">Listen for input</button> <button type="button">Confirm input</button> <button type="button">Skip</button> <button type="button">Use this center</button> <button type="button">D-pad only</button> <button type="button">Reset to default</button> <button type="button">Cancel</button></p>';
 document.getElementById('screen').append(dialog);
 const status=dialog.querySelector('p'),readout=dialog.querySelector('output'),[listen,confirm,skip,center,digital,resetSetup,cancel]=dialog.querySelectorAll('button');
 let selected=null,profile=null,wizard=null,waitingForPad=false,axisMenu=0,stickForward=false,ownsLock=false;
 const pressed=new Map(),sent=new Map();
 let sampledPad=null;
 let padPrompts=false,lastStickX=0,lastStickZ=0;
 function readPads(){
  try{
   const connected=pad=>pad&&pad.connected!==false;
   const local=Array.from(navigator.getGamepads?.()??[]).filter(connected);
   const reported=local.length||window===window.parent?local:Array.from(window.parent.navigator.getGamepads?.()??[]).filter(connected);
   const directReady=(localPadFeed||directDevice?.opened)&&directPad&&performance.now()-lastReport<500;
   return directReady?[directPad,...reported.filter(pad=>!rawRetroPad(pad))]:reported;
  }catch{return []}
 }
 const samePad=(a,b)=>Boolean(a&&b&&a.index===b.index&&a.id===b.id);
 const padSlot=pad=>({id:pad.id,index:pad.index});
 function activePad(pads=readPads()){
  return pads.find(pad=>samePad(pad,selected))??(pads.length===1?pads[0]:null);
 }
 function key(role,key,down){
  const event={key,code:'FieldPad-'+role,timeStamp:performance.now(),repeat:false,preventDefault(){}};
  if(down){sent.set(role,key);fieldKeyDown(event)}
  else {sent.delete(role);fieldKeyUp(event)}
 }
 function unlock(){
  if(ownsLock&&targetLocked){targetLocked=false;guardTarget=null;resetOrbit()}
  ownsLock=false;
 }
 function clear(){
  padPrompts=false;lastStickX=lastStickZ=0;
  if(swordCharge.input==='pad')clearSwordCharge();
  for(const [role,value] of sent)key(role,value,false);
  unlock();gameKeyboard.padX=0;gameKeyboard.padZ=0;gameKeyboard.padConnected=false;
  resetPadMoonwalk();pressed.clear();axisMenu=0;stickForward=false;
 }
 function finish(use){
  if(use&&wizard){
   profiles[wizard.device.id]=wizard.mapping;
   profile=wizard.mapping;
  }
  wizard=null;waitingForPad=false;awaitRelease=true;if(dialog.open)dialog.close();
 }
 cancel.onclick=()=>finish(false);
 function confirmInput(){
  if(wizard?.candidate)nextStage(wizard.candidate);
 }
 confirm.onclick=confirmInput;
 resetSetup.onclick=()=>{if(resetBindings(activePad()))finish(false)};
 const deviceRow=document.createElement('label'),deviceSelect=document.createElement('select');
 const directConnect=document.createElement('button');directConnect.type='button';directConnect.textContent='Connect USB N64 pad';
 directConnect.hidden=!navigator.hid||localPadFeed;
 const directButtonRow=document.createElement('div');directButtonRow.append(directConnect);
 deviceRow.append('Controller ',deviceSelect);
 dialog.querySelector('h2').after(deviceRow,directButtonRow);
 readout.setAttribute('aria-live','off');
 function decodeFullReport({reportId,data}){
  if(reportId!==0x30||data.byteLength<8)return;
  const bits=data.getUint8(2)|(data.getUint8(3)<<8)|(data.getUint8(4)<<16);
  const x=data.getUint8(5)|(data.getUint8(6)&15)<<8;
  const y=(data.getUint8(6)>>4)|(data.getUint8(7)<<4);
  directPad={
   id:'USB N64 pad · direct',index:-1,direct:true,
   axes:[(x-2048)/1536,(2048-y)/1536],
   buttons:Object.values(fullReportButtons).map(bit=>{
    const pressed=Boolean(bits&(1<<bit));return {pressed,value:Number(pressed)};
   })
  };
  lastReport=performance.now();
 }
 async function pollLocalPad(){
  try{
   const response=await fetch(launchPage.origin+'/usb-pad',{cache:'no-store',signal:AbortSignal.timeout(1000)});
   if(response.status===200){
    const bytes=await response.arrayBuffer();
    if(bytes.byteLength===9)decodeFullReport({reportId:new Uint8Array(bytes)[0],data:new DataView(bytes,1)});
   }else directPad=null;
  }catch{directPad=null}
  setTimeout(pollLocalPad,directPad?16:250);
 }
 if(localPadFeed)pollLocalPad();
 directConnect.onclick=async()=>{
  directConnect.disabled=true;
  try{
   const [device]=await navigator.hid.requestDevice({filters:[{vendorId:hidVendor,productId:hidProduct}]});
   if(!device)return;
   if(directDevice&&directDevice!==device)directDevice.removeEventListener('inputreport',decodeFullReport);
   directDevice=device;directPad=null;
   device.addEventListener('inputreport',decodeFullReport);
   if(!device.opened)await device.open();
   status.textContent='Waiting for the USB controller report…';
   // This wired pad begins streaming full input reports without an output command.
   const deadline=performance.now()+2000;
   while(!directPad&&performance.now()<deadline)await new Promise(resolve=>setTimeout(resolve,40));
   if(!directPad){
    status.textContent='No full USB input report received. Reconnect the controller by USB and try again.';
    return;
   }
   if(dialog.open){selectPad(directPad);finish(false);showControls();}
  }catch{
   status.textContent='Could not open the USB controller. Check browser device permissions.';
  }finally{directConnect.disabled=false}
 };
 let listedDevices='';
 function showDevices(pads){
  const signature=JSON.stringify(pads.map(padSlot));
  if(signature===listedDevices)return false;
  listedDevices=signature;
  deviceSelect.replaceChildren(new Option('Choose a controller',''));
  for(const pad of pads)deviceSelect.add(new Option((pad.id||'Gamepad')+' · '+(pad.index+1),String(pad.index)));
  return true;
 }
 deviceSelect.onchange=()=>{
  if(deviceSelect.value==='')return;
  const pad=readPads().find(pad=>String(pad.index)===deviceSelect.value);
  if(pad)open(pad);
 };
 function showSetup(){
  const pads=readPads();
  showDevices(pads);
  const pad=activePad(pads);
  if(pad?.direct){selectPad(pad);finish(false);showControls();return}
  if(pad){open(pad);return}
  waitingForPad=true;
  if(!dialog.open)dialog.showModal();
  status.textContent=pads.length?'Choose the controller to configure.':localPadFeed?
   'Waiting for the USB controller. Connect it by cable.':'Press a button on your controller to connect';
  deviceRow.hidden=!pads.length;
  deviceSelect.value='';
  readout.textContent='';
  for(const button of [listen,confirm,skip,center,digital,resetSetup])button.hidden=true;
  cancel.focus();
 }
 dialog.addEventListener('cancel',e=>{e.preventDefault();finish(false)});
 center.onclick=()=>{
  const pad=readPads().find(candidate=>samePad(candidate,wizard?.device));
  if(!pad)return;
  const resting=Array.from(pad.axes);
  for(const role of ['x','z']){
   const axis=wizard.mapping[role];
   if(!axis||!Number.isFinite(resting[axis.axis]))continue;
   const end=axis.center+axis.sign*axis.range;
   axis.center=resting[axis.axis];axis.range=Math.abs(end-axis.center);
  }
  wizard.neutral=resting;wizard.centering=false;wizard.release=null;wizard.candidate=null;wizard.listening=false;wizard.buttonProbe=null;
  rememberHeldButtons(pad);
  updatePrompt();
 };
 skip.onclick=()=>{if(wizard&&wizard.index>=7)nextStage(null)};
 digital.onclick=()=>{
  if(!wizard||wizard.index>=2)return;
  delete wizard.mapping.x;wizard.index=2;wizard.release=null;wizard.candidate=null;wizard.listening=false;wizard.buttonProbe=null;updatePrompt();
 };
 function open(pad){
  selectPad(pad);
  if(rawRetroPad(pad)){
   wizard=null;waitingForPad=false;if(!dialog.open)dialog.showModal();
   deviceRow.hidden=false;deviceSelect.value=String(pad.index);
   for(const button of [listen,confirm,skip,center,digital,resetSetup])button.hidden=true;
   if(localPadFeed){
    waitingForPad=true;
    status.textContent='Waiting for the USB controller. Connect it by cable.';
   }else{
    status.textContent=navigator.hid?'The browser’s gamepad input for this controller can report phantom buttons. Use Connect USB N64 pad.':
     'For this USB controller, start Theseus with the Firefox launcher.';
   }
   readout.textContent='';cancel.focus();return;
  }
  wizard={device:padSlot(pad),neutral:Array.from(pad.axes),mapping:{},index:0,release:null,centering:true,centerAt:performance.now(),initialButtons:new Set(),candidate:null,listening:false,buttonProbe:null};
  deviceRow.hidden=false;deviceSelect.value=String(pad.index);
  waitingForPad=false;if(!dialog.open)dialog.showModal();updatePrompt();
 }
 function updatePrompt(){
  const [role,label]=labels[wizard.index];
  status.textContent=label+'  ·  '+(wizard.index+1)+' / '+labels.length;
  listen.hidden=false;listen.disabled=wizard.centering||Boolean(wizard.release);
  skip.hidden=false;skip.disabled=wizard.index<7;digital.hidden=wizard.index>=2;
  resetSetup.hidden=false;resetSetup.disabled=!profile;
  confirm.hidden=false;confirm.disabled=!wizard.candidate;
  center.hidden=!(wizard.centering||wizard.release?.center!==undefined);
 }
 function nextStage(source){
  const step=wizard.index;
  if(source)wizard.mapping[labels[step][0]]=source;
  if(++wizard.index===labels.length){finish(true);return}
  wizard.release=source;wizard.candidate=null;wizard.listening=false;wizard.buttonProbe=null;
  if(wizard.pad)rememberHeldButtons(wizard.pad);
  updatePrompt();
 }
 function buttonActive(pad,source){
  if(source.button!==undefined)return Boolean(pad.buttons[source.button]?.pressed||pad.buttons[source.button]?.value>.58);
  const v=pad.axes[source.axis];
  return Number.isFinite(v)&&Math.abs(v-source.value)<.12;
 }
 function rememberHeldButtons(pad){
  wizard.initialButtons=new Set(pad.buttons.flatMap((b,i)=>b.pressed||b.value>.58?[i]:[]));
 }
 listen.onclick=()=>{
  if(!wizard||wizard.centering||wizard.release)return;
  const pad=readPads().find(candidate=>samePad(candidate,wizard.device));if(!pad)return;
  wizard.neutral=Array.from(pad.axes);
  rememberHeldButtons(pad);
  wizard.candidate=null;wizard.buttonProbe=null;wizard.listening=true;confirm.disabled=true;
  wizard.listenUntil=performance.now()+7000;
  status.textContent=labels[wizard.index][1]+'  ·  then release';
 };
 function offerInput(source,label){
  wizard.candidate=source;
  confirm.disabled=false;
  status.textContent=labels[wizard.index][1]+'  ·  '+label+' detected. Confirm input to continue.';
 }
 function learn(pad){
  wizard.pad=pad;
  const axes=pad.axes.map(v=>Number.isFinite(v)?v.toFixed(2):'—').join('  ');
  const buttons=pad.buttons.flatMap((b,i)=>b.pressed||b.value>.65?[i+1]:[]).join(', ');
  const sample='Axes  '+(axes||'none')+' · Buttons  '+(buttons||'none');
  if(readout.textContent!==sample)readout.textContent=sample;
  if(wizard.centering){
   status.textContent='Leave the stick centered';
   const axes=Array.from(pad.axes);
   if(axes.some((v,i)=>Math.abs(v-wizard.neutral[i])>.04)||axes.length!==wizard.neutral.length){
    wizard.neutral=axes;wizard.centerAt=performance.now();
   }
   if(performance.now()-wizard.centerAt<140)return;
   wizard.neutral=axes;wizard.centering=false;
   rememberHeldButtons(pad);updatePrompt();return;
  }
  for(const index of wizard.initialButtons)if(!buttonActive(pad,{button:index}))wizard.initialButtons.delete(index);
  const previous=wizard.release;
  if(previous){
   let released=!buttonActive(pad,previous);
   if(previous.center!==undefined){
    const delta=(pad.axes[previous.axis]??previous.center)-previous.center;
    previous.range=Math.max(previous.range,delta*previous.sign);
    const tolerance=Math.max(.105,Math.min(.15,previous.range*.24));
    released=Math.abs(delta)<tolerance||delta*previous.sign<=0;
    if(released)wizard.neutral=Array.from(pad.axes);
   }
   if(!released){
    if(previous.center!==undefined)status.textContent='Return the stick to center';
    return;
   }
   wizard.release=null;rememberHeldButtons(pad);updatePrompt();return;
  }
  if(!wizard.listening)return;
  if(!wizard.candidate&&performance.now()>=wizard.listenUntil){
   wizard.listening=false;wizard.buttonProbe=null;updatePrompt();
   status.textContent+='  ·  Click Listen to try again.';
   return;
  }
  if(wizard.index<2){
   let axis=-1,largest=.18;
   for(const [i,v] of pad.axes.entries()){
    const change=Math.abs(v-wizard.neutral[i]);
    if(i!==wizard.mapping.x?.axis&&change>largest){axis=i;largest=change}
   }
   if(axis>=0){
    const previous=wizard.candidate;
    if(previous?.axis===axis)previous.range=Math.max(previous.range,largest);
    else offerInput({axis,center:wizard.neutral[axis],sign:Math.sign(pad.axes[axis]-wizard.neutral[axis]),range:largest},'Axis '+(axis+1));
   }
   return;
  }
  const used=Object.values(wizard.mapping);
  if(wizard.buttonProbe){
   const {button,started}=wizard.buttonProbe;
   if(buttonActive(pad,{button}))return;
   wizard.buttonProbe=null;
   if(performance.now()-started>=40){
    offerInput({button},'Button '+(button+1));wizard.listening=false;
   }
   return;
  }
  const button=pad.buttons.findIndex((b,i)=>!wizard.initialButtons.has(i)&&!used.some(source=>source.button===i)&&(b.pressed||b.value>.65));
  if(button>=0){wizard.buttonProbe={button,started:performance.now()};return}
  if(wizard.index>=12){
   const axis=pad.axes.findIndex((v,i)=>i!==wizard.mapping.x?.axis&&i!==wizard.mapping.z?.axis&&
    Number.isFinite(v)&&Math.abs(v-wizard.neutral[i])>.12&&
    !used.some(source=>source.axis===i&&source.value!==undefined&&Math.abs(v-source.value)<.12));
   if(axis>=0){offerInput({axis,value:pad.axes[axis]},'Axis '+(axis+1));wizard.listening=false;}
  }
 }
 function stick(pad){
  function raw(role){
   if(!profile[role])return 0;
   const {axis,center,sign,range}=profile[role];
   return ((pad.axes[axis]??center)-center)*sign/(range?Math.max(.24,range):1);
  }
  const x=raw('x'),z=raw('z'),length=Math.hypot(x,z),dead=.17;
  const radius=length<=dead?0:Math.min(1,(length-dead)/(.88-dead));
  return {x:length?radius*x/length:0,z:length?radius*z/length:0};
 }
 function action(role){
  padPrompts=true;
  if(role==='lock'){
   if(!overlay&&!yardTalk&&riding){horseJump();return}
   if(!overlay&&!yardTalk&&!targetLocked){requestTargetLock();ownsLock=targetLocked}
   return;
  }
  if(role==='a'){
   if(!overlay&&!yardTalk&&riding&&!isPinned()){spurHorse();return}
   if(overlay==='title'&&!document.getElementById('level-select').contains(document.activeElement))
    document.getElementById('start').focus();
   key(role,overlay&&overlay!=='intake-photo'?'Enter':' ',true);
  }else if(role==='b'){
   if(overlay||yardTalk){if(overlay!=='title')key(role,'Escape',true)}
   else if(!surveyLook)pressFieldSword('pad');
   else surveyLook=null;
  }else if(role==='start'){
   if(overlay==='title'){
    if(!document.getElementById('level-select').contains(document.activeElement))document.getElementById('start').focus();
    key(role,'Enter',true);
   }else if(!resumePauseFromPad())key(role,'Escape',true);
  }else if(commands[role])key(role,commands[role],true);
 }
 const bindNames={a:'Act / evade',b:'Sword',lock:'Target lock',shield:'Shield',start:'Pause',
  map:'Equipped item',leftC:'Turn left',rightC:'Turn right',upC:'Look around',downC:'Recenter',
  up:'Move forward',down:'Move backward',left:'Move left',right:'Move right'};
 const padNames={a:'A',b:'B',lock:'Z',shield:'R',start:'START',map:'L',
  leftC:'C-Left',rightC:'C-Right',upC:'C-Up',downC:'C-Down',
  up:'D-pad Up',down:'D-pad Down',left:'D-pad Left',right:'D-pad Right'};
 const layout=document.createElement('dialog');
 layout.id='field-pad-controls';layout.setAttribute('aria-labelledby','fs32-controls-title');
 layout.innerHTML=`
 <header><h2 id="fs32-controls-title">Controller reference</h2></header>
 <svg class="pad-diagram" viewBox="0 0 400 218" aria-label="Two-grip N32 pad with a front view and underside Z trigger" role="img">
  <path class="pad-shell" d="M96 32H304Q343 32 352 64L373 150Q382 184 361 194Q344 202 323 178L293 143H107L77 178Q56 202 39 194Q18 184 27 150L48 64Q57 32 96 32Z"/>
  <path class="pad-shoulder" data-control="map" d="M62 35Q71 20 94 20H134V35Z"/><text x="101" y="31">L</text>
  <path class="pad-shoulder" data-control="shield" d="M266 35V20H306Q329 20 338 35Z"/><text x="299" y="31">R</text>
  <g data-control="stick"><path d="M100 48H119L132 61V79L119 92H100L87 79V61Z"/><circle cx="109.5" cy="70" r="13"/></g>
  <g class="pad-dpad">
   <path data-control="up" d="M145 87H160V102H145Z"/>
   <path data-control="left" d="M130 102H145V117H130Z"/>
   <path d="M145 102H160V117H145Z"/>
   <path data-control="right" d="M160 102H175V117H160Z"/>
   <path data-control="down" d="M145 117H160V132H145Z"/>
  </g>
  <g class="pad-start" data-control="start"><rect x="184" y="91" width="38" height="14" rx="6"/><text x="203" y="101">START</text></g>
  <g class="pad-view">
   <g data-control="leftC"><circle cx="260" cy="66" r="9"/><path d="M262 62L256 66L262 70Z"/></g>
   <g data-control="upC"><circle cx="281" cy="50" r="9"/><path d="M277 52L281 46L285 52Z"/></g>
   <g data-control="rightC"><circle cx="302" cy="66" r="9"/><path d="M300 62L306 66L300 70Z"/></g>
   <g data-control="downC"><circle cx="281" cy="83" r="9"/><path d="M277 81L281 87L285 81Z"/></g>
  </g>
  <g class="pad-b" data-control="b"><circle cx="265" cy="115" r="15"/><text x="265" y="120">B</text></g>
  <g class="pad-a" data-control="a"><circle cx="305" cy="110" r="17"/><text x="305" y="115">A</text></g>
  <g class="pad-trigger" data-control="lock"><path d="M140 174H247L259 184H211L203 194H172L161 184H129Z"/><text x="186" y="187">Z</text></g>
  <text class="pad-underside" x="196" y="211">UNDERSIDE</text>
 </svg>
 <p class="pad-stick-note">Stick · move &nbsp; / &nbsp; D-pad · digital movement</p>
 <label class="pad-binding">Action <select aria-label="Action to rebind"></select><output aria-live="polite"></output></label>
 <p class="pad-status" role="status"></p>
 <footer><button type="button" data-pad="bind">Change binding</button><button type="button" data-pad="calibrate">Calibrate</button><button type="button" data-pad="reset">Reset to default</button><button type="button" data-pad="save">Save controller settings</button><button type="button" data-pad="mouse">Mouse</button><button type="button" data-pad="back">Back</button></footer>`;
 document.getElementById('screen').append(layout);
 const actionSelect=layout.querySelector('select'),bindingOutput=layout.querySelector('.pad-binding output');
 const controlStatus=layout.querySelector('.pad-status');
 let rebind=null,controlPressed=new Set(),awaitRelease=false,dialogAxis=0,setupHeld=null;
 const suppressed=new Set();
 for(const [role,name] of Object.entries(bindNames))actionSelect.add(new Option(name,role));
 function physicalMap(current){
  return Object.fromEntries(Object.keys(bindNames).filter(role=>current?.[role]).map(role=>{
   const source=current[role];return [source.physical??role,{role,source}];
  }));
 }
 function refreshControls(pad){
  const mapping=profile??standard,role=actionSelect.value;
  const assigned=mapping[role];
  bindingOutput.textContent=assigned?padNames[assigned.physical??role]:'Unbound';
  ;(/** @type {HTMLButtonElement} */ (layout.querySelector('[data-pad=bind]'))).disabled=!profile||!pad;
  ;(/** @type {HTMLButtonElement} */ (layout.querySelector('[data-pad=reset]'))).disabled=!pad||!profile;
  ;(/** @type {HTMLButtonElement} */ (layout.querySelector('[data-pad=save]'))).disabled=!pad||!profile;
  const physical=physicalMap(mapping);
  for(const node of layout.querySelectorAll('[data-control]')){
   const name=(/** @type {SVGElement} */ (node)).dataset.control,entry=physical[name];
   node.classList.toggle('selected',entry?.role===role);
   node.classList.toggle('lit',Boolean(pad&&(name==='stick'?profile&&Math.hypot(stick(pad).x,stick(pad).z)>.1:entry&&buttonActive(pad,entry.source))));
  }
 }
 function resetBindings(pad){
  if(!pad||!profile)return false;
  const defaults={};
  for(const axis of ['x','z'])if(profile[axis])defaults[axis]=profile[axis];
  for(const [name,{source}] of Object.entries(physicalMap(profile)))defaults[name]={...source,physical:name};
  profile=defaults;profiles[pad.id]=defaults;
  return true;
 }
 ;(/** @type {HTMLButtonElement} */ (layout.querySelector('[data-pad=reset]'))).onclick=()=>{
  const pad=activePad();if(!resetBindings(pad))return;
  rebind=null;controlStatus.textContent='Default bindings restored for this session.';refreshControls(pad);
 };
 ;(/** @type {HTMLButtonElement} */ (layout.querySelector('[data-pad=save]'))).onclick=()=>{
  const pad=activePad();if(!pad||!profile)return;
  const next={...savedProfiles,[pad.id]:profile};
  try{
   localStorage.setItem(storage,JSON.stringify(next));
   savedProfiles=next;
   controlStatus.textContent='Controller settings saved.';
  }catch{controlStatus.textContent='Could not save. These settings still work for this session.'}
 };
 function showControls(){
  clear();rebind=null;controlPressed.clear();
  dialogAxis=0;
  awaitRelease=true;layout.showModal();refreshControls(activePad());actionSelect.focus();
  controlStatus.textContent='Changes apply for this session until saved.';
 }
 function closeControls(){
  rebind=null;awaitRelease=true;layout.close();
 }
 layout.addEventListener('cancel',e=>{e.preventDefault();closeControls()});
 actionSelect.onchange=()=>{rebind=null;controlStatus.textContent='';refreshControls(activePad())};
 function armBinding(){
  const pad=activePad();
  if(!profile||!pad)return;
  controlPressed=heldPhysicalButtons(pad);
  rebind=actionSelect.value;controlStatus.textContent='Press the physical button for '+bindNames[rebind]+'.';
 }
 ;(/** @type {HTMLButtonElement} */ (layout.querySelector('[data-pad=bind]'))).onclick=armBinding;
 ;(/** @type {HTMLButtonElement} */ (layout.querySelector('[data-pad=calibrate]'))).onclick=()=>{
  const pad=activePad();closeControls();
  if(pad?.direct){showDevices(readPads());open(pad)}else showSetup();
 };
 ;(/** @type {HTMLButtonElement} */ (layout.querySelector('[data-pad=back]'))).onclick=closeControls;
 ;(/** @type {HTMLButtonElement} */ (layout.querySelector('[data-pad=mouse]'))).onclick=()=>{closeControls();showMenu('mouse','Mouse controls','Back','')};
 function heldPhysicalButtons(pad,physical=physicalMap(profile)){
  return new Set(Object.keys(physical).filter(name=>buttonActive(pad,physical[name].source)));
 }
 function dialogNavigation(container,role){
  const focused=document.activeElement;
  if(role==='up'||role==='down'){
   const controls=[...container.querySelectorAll('button,select')].filter(item=>!item.disabled&&item.getClientRects().length);
   const index=controls.indexOf(focused);
   if(controls.length)controls[(index+(role==='up'?(index<0?0:-1):1)+controls.length)%controls.length].focus();
  }else if(focused?.tagName==='SELECT'&&container.contains(focused)&&(role==='left'||role==='right')){
   const select=/** @type {HTMLSelectElement} */ (focused);
   const options=select.options;
   if(!options.length)return;
   const step=role==='left'?-1:1;
   select.selectedIndex=(select.selectedIndex+step+options.length)%options.length;
   focused.dispatchEvent(new Event('change'));
  }else if(role==='a'&&container.contains(focused)){
   if(focused.tagName==='BUTTON')(/** @type {HTMLButtonElement} */ (focused)).click();
   else if(focused===actionSelect)(/** @type {HTMLButtonElement} */ (layout.querySelector('[data-pad=bind]'))).focus();
  }
 }
 function dialogDirection(pad){
  const motion=stick(pad),direction=Math.abs(motion.z)>.64?Math.sign(motion.z):0;
  if(direction===dialogAxis)return null;
  dialogAxis=direction;
  return direction<0?'up':direction>0?'down':null;
 }
 function pollSetupNavigation(pad){
  if(!profile||!pad)return;
  const down=new Set(Object.keys(bindNames).filter(role=>profile[role]&&buttonActive(pad,profile[role])));
  const last=setupHeld;setupHeld=down;
  const stickDirection=dialogDirection(pad);
  if(!last)return;
  const edge=['start','b','a','up','down','left','right'].find(role=>down.has(role)&&!last.has(role));
  // During a capture, face buttons belong to the binding detector.
  if(wizard?.listening&&!wizard.candidate)return;
  if(edge==='start'){finish(false);resumePauseFromPad()}
  else if(edge==='b')finish(false);
  else dialogNavigation(dialog,edge??stickDirection);
 }
 function pollControls(pad){
  refreshControls(pad);
  if(!pad||!profile)return;
  const physical=physicalMap(profile);
  const down=heldPhysicalButtons(pad,physical);
  const edge=[...down].find(name=>!controlPressed.has(name));controlPressed=down;
  const stickDirection=dialogDirection(pad);
  if(rebind){
   if(!edge)return;
   const previous=physical[edge].role,next=rebind;
   if(previous!==next){
    const result={...profile};
    for(const [name,{role,source}] of Object.entries(physical))result[role]={...source,physical:name};
    if(result[next])result[previous]=result[next];else delete result[previous];
    result[next]={...physical[edge].source,physical:edge};
    profiles[pad.id]=result;profile=result;
    }
   controlStatus.textContent=bindNames[next]+' bound to '+padNames[edge]+'.';
   rebind=null;refreshControls(pad);return;
  }
  const role=physical[edge]?.role;
  if(role==='start'){closeControls();resumePauseFromPad()}
  else if(role==='b')closeControls();
  else dialogNavigation(layout,role??stickDirection);
 }
 function selectPad(pad){
  if(samePad(pad,selected))return;
  clear();selected=padSlot(pad);controlPressed.clear();
  profile=pad.direct?(profiles[pad.id]??directDefaults):
   rawRetroPad(pad)?null:(profiles[pad.id]??(pad.mapping==='standard'?standard:null));
  awaitRelease=true;
 }
 function poll(){
  if(!document.hasFocus())return;
  const pads=readPads();
  if(dialog.open){
   const devicesChanged=showDevices(pads);
   if(wizard){
    const device=pads.find(pad=>samePad(pad,wizard.device));
    if(device){
     if(devicesChanged)deviceSelect.value=String(device.index);
     learn(device);pollSetupNavigation(device);return;
    }
    wizard=null;showSetup();return;
   }
   if(waitingForPad&&devicesChanged)showSetup();
   if(dialog.open)pollSetupNavigation(activePad(pads));
   return;
  }
  setupHeld=null;
  const pad=activePad(pads);
  sampledPad=pad;
  if(!pad){
   if(selected){clear();selected=null;profile=null}
   if(layout.open)pollControls(null);
   return;
  }
  selectPad(pad);
  if(awaitRelease){
   suppressed.clear();
   for(const [role,source] of Object.entries(profile??{})){
    if(source.center===undefined&&buttonActive(pad,source))suppressed.add(role);
   }
   controlPressed=heldPhysicalButtons(pad);
   if(profile){
    const motion=stick(pad);
    axisMenu=overlay&&Math.abs(motion.z)>.64?Math.sign(motion.z):0;
    stickForward=motion.z<-.58;
   }
   awaitRelease=false;
  }
  if(layout.open){pollControls(pad);return}
  if(!profile)return;
  gameKeyboard.padConnected=!overlay;
  const motion=stick(pad);
  if(Math.hypot(motion.x-lastStickX,motion.z-lastStickZ)>.08){
   if(Math.hypot(motion.x,motion.z)>.24)padPrompts=true;
   lastStickX=motion.x;lastStickZ=motion.z;
  }
  gameKeyboard.padX=overlay?0:motion.x;gameKeyboard.padZ=overlay?0:motion.z;
  if(!overlay&&Math.hypot(motion.x,motion.z)<.22)padNeutralTime=performance.now();
  if(!overlay&&motion.z<-.58&&!stickForward)queueForwardFlipTap();
  stickForward=motion.z<-.58;
  const direction=overlay&&Math.abs(motion.z)>.64?Math.sign(motion.z):0;
  if(direction!==axisMenu){
   axisMenu=direction;
   if(direction){const arrow=direction<0?'ArrowUp':'ArrowDown';key('menu',arrow,true);key('menu',arrow,false)}
  }
  // Establish guard/lock and directions before processing an action on the same tick.
  for(const role of ['shield','lock','up','down','left','right','leftC','rightC','upC','downC','map','start','a','b']){
   const source=profile[role];
   const down=source&&buttonActive(pad,source),was=pressed.get(role);
   if(suppressed.has(role)){
    if(!down)suppressed.delete(role);
    continue;
   }
   if(down){if(!was)action(role);pressed.set(role,true)}
   else if(was){
    pressed.delete(role);
    if(role==='b')releaseSwordCharge('pad');
    if(role==='lock')unlock();
    if(sent.has(role))key(role,sent.get(role),false);
   }
  }
 }
 window.addEventListener('keydown',e=>{
  if(e.key!=='F7'||e.repeat)return;
  if(!wizard){e.preventDefault();e.stopImmediatePropagation();showSetup()}
 },true);
 window.addEventListener('blur',clear);
 window.addEventListener('focus',clear);
 function traceSample(){
  const pad=sampledPad;
  if(!pad)return {source:'No pad',raw:[],held:[]};
  const held=[];
  for(const role of pressed.keys())held.push(padNames[profile?.[role]?.physical??role]);
  return {source:pad.direct?(localPadFeed?'USB bridge':'USB HID'):(profile?'Browser pad':'Unmapped pad'),
   raw:Array.from(pad.buttons,(b,i)=>b.pressed?i:null).filter(i=>i!==null),held,
   axes:['x','z'].map(role=>pad.axes[profile?.[role]?.axis]??0)};
 }
 function cap(role){return padNames[profile?.[role]?.physical??role]}
 return {poll,traceSample,cap,usingPad:()=>padPrompts,keyboardInput:()=>{padPrompts=false},showControls,showSetup,settingUp:()=>dialog.open||layout.open,cancelSetup:()=>layout.open?closeControls():finish(false)};
})();
