'use strict';
async function createTheseusScene(runtime, devices, panel, options, save, headgatePlaytest) {
 const cart = {files:runtime.assets, source(path){const bytes=runtime.assets.get(path); if (!bytes) throw Error('Missing scene resource '+path); return new TextDecoder().decode(bytes);}};
 const reference=options.get('engine')==='reference',software=options.get('video')!=='assisted';
 const referenceSource=reference?cart.source('machine/vendor/sval-0.6.12.js'):'';
 const frame=document.createElement('iframe');
 frame.id='cartridge-screen';frame.title='Theseus Field Copy';frame.hidden=true;
 document.getElementById('station').prepend(frame);
 const win=frame.contentWindow,doc=frame.contentDocument;
 win.fieldCartridgeId='Theseus Field Copy';
 const page=new DOMParser().parseFromString(cart.source('index.html'),'text/html');
 if(headgatePlaytest)page.documentElement.dataset.headgatePlaytest='true';
 const scripts=[...page.querySelectorAll('script[src]')].map(s=>{const path=s.getAttribute('src');s.remove();return path});
 const urls=[];
 function asset(path,type){
  const data=cart.files.get(path);if(!data)throw Error('Missing asset '+path);
  const url=URL.createObjectURL(new Blob([data],{type}));urls.push(url);return url;
 }
 for(const sheet of page.querySelectorAll('style')){
  sheet.textContent=sheet.textContent.replace(/url\((lettering\/[\w.-]+\.woff)\)/g,(_,p)=>'url('+asset(p,'font/woff')+')');
 }
 for(const img of page.querySelectorAll('img[src]')){
  const path=img.getAttribute('src');if(cart.files.has(path))img.src=asset(path,'image/png');
 }
 doc.open();doc.write('<!doctype html>'+page.documentElement.outerHTML);doc.close();
 // Near/far tap distance in 16 kHz ticks, feedback and wet in Q0.8.
 const rooms={open:[1,1,0,0],room:[337,547,34,34],cave:[601,977,76,53],canyon:[1141,1847,47,42]};
 function setRoom(left,right,feedback,wet){
  const taps=(left&4095)|((right&4095)<<12),mix=((feedback&255)<<8)|(wet&255);
  if(devices.read(0x150)!==taps)devices.write(0x150,taps);
  if(devices.read(0x154)!==mix)devices.write(0x154,mix);
 }
 win.fieldAudioMixer=(context,master,profile)=>devices.audioMixer(context,master,profile);
 win.fieldSpatialVoice=FieldSpatialVoice;
 win.fieldAudioPanel=FieldAudioMixerPanel;
 win.fieldMixBus=(context,master,profile)=>{
  const gains=profile==='arcade'?[111,48,92]:profile==='field'?[84,57,73]:[64,64,64];
  devices.write(0x158,gains[0]|(gains[1]<<8)|(gains[2]<<16));
  return devices.mixBus(context,master);
 };
 win.fieldRoomProfile=name=>{
  if(Object.hasOwn(rooms,name))setRoom(...rooms[name]);
 };
 win.fieldRoomBus=(context,master,...settings)=>{
  if(settings.length===4)setRoom(...settings);
  return devices.roomBus(context,master);
 };
 win.FieldPcmVoices=FieldPcmVoices;
 win.fieldDecodePcm=fieldDecodePcm;
 win.fieldPcmSource=FieldPcmVoices.toString()+'\n'+fieldDecodePcm.toString();
 win.fieldLineScroll=table=>{
  if (table!=null) {
   if (table.length!==240) throw Error('Expected 240 scanline offsets');
   devices.write(0x140,0);
   for (let y=0;y<240;y++) devices.write(0x144,table[y]);
  }
  devices.write(0x13c,table==null?0:1);
 };
 win.fieldTaleMode=options.get('tales');
 win.fieldTaleDebug=win.fieldTaleMode==='1';
 let taleGuest;
 win.makeFieldTaleGuest=()=>taleGuest??=createTheseusTales(runtime);
 Object.defineProperty(win,'localStorage',{configurable:true,value:save});
 const queue=[],callbacks=new Map();let callbackId=0,now=0,running=true;
 const keyNames=['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','w','s','a','d','e',' ','f','Escape','Enter','Shift','q','r','m','c','F8','z','x'];
 const keyboard=new window.FieldKeyboard();
 let dispatched=false;
 function capture(event){
  if(dispatched)return;
  if(event.key==='F4'&&!event.altKey&&!event.metaKey&&win.fieldToggleAudioPanel){
   event.preventDefault();event.stopImmediatePropagation();
   if(event.type==='keydown'&&!event.repeat)win.fieldToggleAudioPanel();
   return;
  }
  if(win.document.querySelector('#fs32-audio-panel[open]'))return;
  if(event.target?.closest?.('#field-console,#field-date-dialog'))return;
  const key=keyboard.edge(event,event.type==='keydown'),code=keyNames.indexOf(key);
  if(key===null&&keyNames.includes(event.key)){event.preventDefault();event.stopImmediatePropagation();return}
  if(code<0)return;
  event.preventDefault();event.stopImmediatePropagation();
  const down=event.type==='keydown';
  if(event.repeat)return;
  devices.setKey(key,down);
  queue.push(((down?0x80000000:0)|(code<<16)|devices.pad)>>>0);
 }
 for(const target of [window,win]){
  const unlock=event=>{if(event.isTrusted)devices.enableAudio().catch(()=>{})};
  target.addEventListener('pointerdown',unlock,{once:true,capture:true});
  target.addEventListener('keydown',unlock,{once:true,capture:true});
  target.addEventListener('keydown',capture,true);target.addEventListener('keyup',capture,true);
 }
 function release(){queue.length=0;keyboard.clear();devices.clearKeys()}
 win.addEventListener('blur',release);
 win.requestAnimationFrame=fn=>{callbacks.set(++callbackId,fn);return callbackId};
 win.cancelAnimationFrame=id=>callbacks.delete(id);

 let pictureMs=0,pictureTriangles=0;
 const stats={sdkFrames:0,inputEdges:0,kernelCalls:0,engine:reference?'reference':'accelerated',video:software?'software':'assisted'};
 win.fieldKernels=createTheseusKernels((op,args)=>{
   stats.kernelCalls++;
   return runtime.command(op,args);
 });
 const raster=new FieldRaster(320,240,devices.surfaceTags);
 raster.depth=devices.raster.depth;
 raster.depth16=true;
 const relief=devices.relief;
 const ram=runtime.machine.ram;
 const reliefEnabled=options.get('relief')!=='off';
 const tideComb=options.get('comb')!=='off';
 if(software){
  devices.write(0x138,options.get('scanout')==='raw'?0:1);
  function uploadRelief(x,z,pitch,fill,highColor){
   const length=(highColor?3:2)*65536,base=ram.length-length;
   fill(ram.subarray(base));
   for(const [port,value] of [[0x260,base],[0x268,x],[0x26c,z],[0x270,pitch|(highColor?0x100:0)]])
    relief.write(port,value);
  }
  if(reliefEnabled){
   win.fieldSurveyMap=(x,z,pitch,fill)=>uploadRelief(x,z,pitch,fill,false);
   win.fieldSurveyMap555=(x,z,pitch,fill)=>uploadRelief(x,z,pitch,fill,true);
  }
  const output=doc.createElement('canvas'),ctx=output.getContext('2d',{alpha:false});
  const crt=doc.createElement('style');
  crt.textContent='@media(min-height:480px){#screen::after{content:"";position:absolute;inset:0;pointer-events:none;z-index:20;background:linear-gradient(to top,rgba(12,9,8,.12),transparent 45%) 0 0/100% calc(100% / 240) repeat-y}}';
  doc.head.appendChild(crt);
  raster.write(0x20c,options.get('perspective')==='off'?0:1);
  const video=new FieldVideo(raster),overlays=new FieldOverlays(raster);
  try{
   const binary=cart.files.get('machine/geometry-unit.wasm');
   const compiled=await WebAssembly.instantiate(binary,{env:{exp:Math.exp,atan2:Math.atan2}});
   overlays.geometryUnit=video.geometryUnit=new FieldGeometryUnit(compiled.instance);video.geometryUnit.inks.set(video.srgb);
  }catch(error){console.warn('Using the JavaScript geometry unit.',error);}
  const shadeEnabled=options.get('shade')!=='off';
  const reducedShutter=win.matchMedia('(prefers-reduced-motion: reduce)');
  let frozenBank=null,frozenScene=null,washLevel=-1,shutterTime=0;
  win.fieldSurface={
   domElement:output,setSize(){},
   shadeEntry:(index,rgb555)=>devices.shadeEntry(index,rgb555,true),
   picture(scene,camera,engine,ink,state){
    const pictureStart=performance.now();
    devices.write(0x100,1-devices.frontBank);
    raster.pixels=devices.banks[devices.drawBank];
    const frozen=state.overlay==='pause'||state.overlay==='chart';
    if(!frozen || frozenBank===null || scene!==frozenScene){
     const mode=reliefEnabled&&state.relief||0;
     relief.write(0x264,mode);
     relief.write(0x274,mode===2?43:112);
     // A single high-water scar on the ferry banks. Leave uplands alone.
     relief.write(0x280,mode===2&&tideComb?(30<<8)|255:0);
     if(mode===2&&tideComb){
      relief.write(0x284,0x21ae);
      relief.write(0x288,0x7f76);
     }
     const groundMist=options.get('mist')!=='off'&&state.groundMist;
     const result=video.draw(scene,camera,engine,{...state,groundMist,relief:mode?relief:null,background:()=>overlays.background(scene,camera,engine,state)});
     pictureTriangles+=result.rasterized;
     result.surfacePixels=state.surfacePass?.((y,x,count,ink,mask,op=0)=>devices.taggedSpan(op,0,
      (devices.drawBank<<24)|(y<<16)|(x&65535),count,ink,mask,true),
      (y,x,count,mask)=>!shadeEnabled?0:devices.shadeSpan(
       (devices.drawBank<<24)|(y<<16)|(x&65535),count,mask,true))||0;
     result.mistSpanPixels=groundMist&&scene.fog?.color?overlays.groundMist(camera,scene.fog.color,groundMist.volumes,devices):0;
     stats.lastPicture=result;
     result.combCrossings=mode?relief.crossings:0;
     frozenBank=frozen?devices.drawBank:null;frozenScene=scene;
     shutterTime=now;
    }
    if(frozen){
     // Keep the unfiltered chart background in one physical color bank.
     devices.write(0x100,1-frozenBank);
     raster.pixels=devices.banks[devices.drawBank];
     for(let y=0;y<240;y++)devices.span(2,(frozenBank<<24)|(y<<16),
      (devices.drawBank<<24)|(y<<16),320,0,true);
    }
    const span=Math.min(1,state.frameHeight*4/(state.frameWidth*3));
    const title=state.overlay==='title';
    // Pause mixes channels, so keep its existing joint filter. A normal
    // wash is separable and needs only the 32 DAC addresses RGB555 drives.
    const level=frozen?0:Math.max(0,Math.min(31,Math.round((state.wash||0)*31)));
    if(level!==washLevel){
     washLevel=level;
     devices.write(0x12c,level?1:0);
     if(level)for(let i=0;i<32;i++){
      const v=(i<<3)|(i>>2);
      devices.write(0x130,v);
      devices.write(0x134,overlays.washColor(i,level));
     }
    }
    if(frozen){
     overlays.hud(null,{...state,inkSpan:span,inPause:true,titleMatte:false});
     // A slanted dark slide travels across the photographic field when opening
     // the survey chart. Copy original color from the protected bank to its right.
     const travel=(now-shutterTime)/180;
     if(state.overlay==='chart' && travel<1 && !reducedShutter.matches){
      for(let y=0;y<240;y++){
       const left=Math.max(0,Math.min(320,Math.floor(352*travel)-32+(y>>3)));
       if(left<320)devices.span(2,(frozenBank<<24)|(y<<16)|left,
        (devices.drawBank<<24)|(y<<16)|left,320-left,0,true);
      }
     }
    }
    devices.write(0x148,state.surveyLoupe?1:0);
    devices.flip();
    devices.write(0x104,1);
    // Present the 240-line framebuffer and the separate lettering plane at
    // twice the native size so that fine glyphs aren't resampled into RGB555.
    const width=640,height=480;
    if(output.width!==width||output.height!==height){output.width=width;output.height=height}
    ctx.imageSmoothingEnabled=false;
    ctx.drawImage(devices.nativeFrame,0,0,width,height);
    const inkWidth=Math.round(width*span),left=(width-inkWidth)>>1;
    if(title){
     ctx.fillStyle='#090e16';
     ctx.fillRect(0,0,left,height);
     ctx.fillRect(left+inkWidth,0,width-left-inkWidth,height);
    }
    ctx.imageSmoothingEnabled=true;
    ctx.drawImage(ink,left,0,inkWidth,height);
    pictureMs+=performance.now()-pictureStart;
   }
  };
 }
 win.fieldMachineReset=()=>parent.location.reload();
 function appendScript(source,path){
  const node=doc.createElement('script');
  node.textContent=source+'\n//# sourceURL=fc32/'+path;doc.head.appendChild(node);
 }
 function fault(error){
  running=false;const node=document.getElementById('fault');
  node.hidden=false;node.textContent='Field Station halted\n'+(error?.message||error);
 }
 win.addEventListener('error',e=>fault(e.error||e.message));
 let interpreter;
 function mount(){
  frame.hidden=false;panel.hidden=true;
  if(reference){appendScript(referenceSource,'sval.js');interpreter=new win.Sval({sandBox:false});}
  for(const path of scripts){

   const source=cart.source(path);
   if(reference&&path!=='three.min.js'){
    interpreter.run(source);
    // Public SDK hooks used by sibling cartridge modules through window.
    for(const match of source.matchAll(/^function (\w+)\(/gm)){
     interpreter.run('window.'+match[1]+'='+match[1]);
    }
   }else appendScript(source,path);
   if(!running)return;
  }
  frame.focus();
 }

 function tick(stamp){
  now=stamp;
  runtime.inputEdges(queue,token=>{
   const key=keyNames[(token>>>16)&255];
   dispatched=true;
   try{win.dispatchEvent(new win.KeyboardEvent(token>>>31?'keydown':'keyup',{key,bubbles:true,cancelable:true}));}
   finally{dispatched=false}
   stats.inputEdges++;
  });
  const jobs=[...callbacks.values()];callbacks.clear();
  for(const job of jobs) job(stamp);
  stats.sdkFrames++;
  taleGuest?.drain();
  if(!running) throw Error(document.getElementById('fault').textContent);
 }
 return {mount,tick,stats,frame,input:()=>devices.pad,
  dispose(){ running=false;win.dispatchEvent(new win.Event('pagehide'));for(const url of urls)URL.revokeObjectURL(url); }};
}
