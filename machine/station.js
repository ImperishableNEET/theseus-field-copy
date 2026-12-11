'use strict';

// FC32 v1 images contain ISA code, the boot framebuffer strip and a stock SDK volume.
function unpackFieldCart(bytes) {
 const data=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),text=new TextDecoder();
 let at=0;
 function take(size) {
  if(size>bytes.length-at)throw Error('Truncated cartridge');
  const result=bytes.subarray(at,at+size);at+=size;return result;
 }
 function word(){const p=at;take(4);return data.getUint32(p,true)}
 function half(){const p=at;take(2);return data.getUint16(p,true)}
 if(text.decode(take(4))!=='FC32'||word()!==1)throw Error('Unsupported cartridge format');
 const fw=word(),kernels=word(),image=word(),count=word();
 if(count>256||image>2*1024*1024)throw Error('Invalid cartridge directory');
 const firmware=take(fw),kernel=take(kernels),boot=take(image),files=new Map();
 for(let i=0;i<count;i++){
  const nameSize=half(),length=word(),name=text.decode(take(nameSize));
  if(files.has(name))throw Error('Duplicate cartridge file '+name);
  files.set(name,take(length));
 }
 const end=at,expected=word();
 if(at!==bytes.length)throw Error('Trailing cartridge data');
 let crc=-1;
 for(const value of bytes.subarray(0,end)){
  crc^=value;
  for(let b=0;b<8;b++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);
 }
 if((~crc>>>0)!==expected)throw Error('Cartridge checksum mismatch');
 function source(path){
  if(!files.has(path))throw Error('Missing cartridge file '+path);
  return text.decode(files.get(path));
 }
 return {firmware,kernel,boot,files,source,checksum:expected};
}

async function stationImage(id,path){
 const inline=document.getElementById(id);
 if(inline)return Uint8Array.from(atob(inline.textContent.trim()),c=>c.charCodeAt(0));
 const response=await fetch(path);
 if(!response.ok)throw Error('Could not read '+path+' ('+response.status+')');
 return new Uint8Array(await response.arrayBuffer());
}

async function powerOn(devices){
 const rom=await stationImage('station-monitor','machine/monitor.rom');
 const size=new DataView(rom.buffer,rom.byteOffset).getUint32(4,true);
 if(new TextDecoder().decode(rom.subarray(0,4))!=='FSBI'||rom.length!==8+size+320*240*2)throw Error('Invalid monitor ROM');
 let aperture=0;
 const cpu=new FieldCPU(rom.subarray(8,8+size),{write(address,value){
  const port=address&0xffff;
  if(port===0x20)aperture=value;
  else if(port===0x24){devices.writeVRAM(aperture,value);aperture+=4}
  else devices.write(port,value);
 }});
 cpu.ram.set(rom.subarray(8+size));
 let next=performance.now();
 while(cpu.run(250000)!=='halt'){
  next+=1000/60;
  let stamp;
  do{stamp=await new Promise(requestAnimationFrame)}while(stamp+.5<next);
  if(stamp-next>100)next=stamp;
 }
 return cpu;
}

function mountFieldCartridge(panel){
 const mount=document.getElementById('mount');
 mount.hidden=false;
 panel.hidden=true;
 return new Promise(resolve=>{
  const input=mount.querySelector('input'),status=mount.querySelector('output');
  input.onchange=async()=>{
   const file=input.files[0];
   if(!file)return;
   try{
    if(file.size>96*1024*1024)throw Error('Cartridge exceeds 96 MiB');
    const cart=unpackFieldCart(new Uint8Array(await file.arrayBuffer()));
    mount.hidden=true;
    resolve(cart);
   }catch(error){status.textContent=error.message;input.value=''}
  };
 });
}
async function startFieldStation(){
 const panel=document.getElementById('boot-screen'),devices=new FieldDevices(panel);
 const cpu=await powerOn(devices);
 const options=new URLSearchParams(location.search);
 const bundled=document.getElementById('bundled-cartridge');
 const manualMount=options.has('mount')||bundled?.textContent===''||(!bundled&&document.querySelector('meta[name="fs32-manual-mount"]'));
 const cart=manualMount?await mountFieldCartridge(panel):
  unpackFieldCart(await stationImage('bundled-cartridge',options.get('cart')==='iwad'?'iwad.fc32':'theseus.fc32'));
 const indexed=cart.files.has('indexed.sdk');
 const reference=!indexed&&options.get('engine')==='reference',software=options.get('video')!=='assisted';
 let referenceSource='';
 if(reference){
  const embedded=document.getElementById('reference-engine');
  referenceSource=embedded?atob(embedded.textContent):await (await fetch('machine/vendor/sval-0.6.12.js')).text();
 }
 const frame=document.createElement('iframe');
 frame.id='cartridge-screen';frame.title=indexed?'FS32 Doom':'Field Station 32 cartridge';frame.hidden=true;
 document.getElementById('station').prepend(frame);
 const win=frame.contentWindow,doc=frame.contentDocument;
 win.fieldCartridgeId=cart.checksum.toString(16).toUpperCase().padStart(8,'0');
 const page=new DOMParser().parseFromString(cart.source('index.html'),'text/html');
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
 const hostStorage=(()=>{try{return win.localStorage}catch{return null}})();
 win.fieldTaleDebug=options.get('tales')==='1';
 if(indexed){
  frame.title=document.title=page.title;
  win.fieldResource=name=>cart.files.get(name);
  win.fieldDiscBase=document.querySelector('meta[name="fs32-disc-base"]')?.content;
  win.fieldTransfer=table=>{
   if(table && table.length!==256)throw Error('Expected 256 RGB transfer entries');
   if(table){
    devices.write(0x130,0);
    for(const color of table)devices.write(0x134,color);
   }
   devices.write(0x12c,table?1:0);
  };
  win.fieldIndexedFrame=(indices,rgb)=>devices.indexedFrame(indices,rgb);
 }
 const save=new FieldSave(hostStorage,indexed?'field-station-iwad-v1':undefined);
 Object.defineProperty(win,'localStorage',{configurable:true,value:save});
 const queue=[],callbacks=new Map();let callbackId=0,portAddress=0,nextBlank=0,now=0,running=true;
 const keyNames=['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','w','s','a','d','e',' ','f','Escape','Enter','Shift','q','r','m','c','F8','z','x'];
 if(indexed)for(const k of ['F2','F3','Control','Tab','Backspace','-','=',...'0123456789abcdefghijklmnopqrstuvwxyz'])if(!keyNames.includes(k))keyNames.push(k);
 const keyboard=new window.FieldKeyboard();
 let dispatched=false;
 function capture(event){
  if(dispatched||indexed&&(event.metaKey||event.altKey))return;
  if(!indexed&&event.target?.closest?.('#field-console,#field-date-dialog'))return;
  if(indexed&&event.isTrusted&&event.type==='keydown')win.fieldUnlockAudio?.();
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
 // Kernel calls borrow the main CPU and its data RAM. The monitor context resumes after SYS.
 const serviceRegisters=new Uint32Array(16);
 function kernel(fn,...args){
  const pc=cpu.pc,code=cpu.program,halt=cpu.halted;
  serviceRegisters.set(cpu.r);cpu.program=cart.kernel;stats.kernelCalls++;
  try{return fn(cpu,...args)}
  finally{cpu.program=code;cpu.pc=pc;cpu.halted=halt;cpu.r.set(serviceRegisters)}
 }
 win.fieldKernels={
  accelerate:(old,goal,dt)=>kernel(FieldKernels.accelerate,old,goal,dt),
  random:seed=>kernel(FieldKernels.random,seed)
 };
 const raster=new FieldRaster(320,240);
 const relief=new FieldReliefPlane(cpu.ram);
 const reliefEnabled=options.get('relief')!=='off';
 const tideComb=options.get('comb')!=='off';
 if(software&&!indexed){
  const reliefBase=0x1e0000;
  win.fieldSurveyMap=reliefEnabled?(x,z,pitch,fill)=>{
   fill(cpu.ram.subarray(reliefBase,reliefBase+131072));
   for(const [port,value] of [[0x260,reliefBase],[0x268,x],[0x26c,z],[0x270,pitch]])
    cpu.bus.write(0xffff0000+port,value);
  }:null;
  const output=doc.createElement('canvas'),ctx=output.getContext('2d',{alpha:false});
  const crt=doc.createElement('style');
  crt.textContent='@media(min-height:480px){#screen::after{content:"";position:absolute;inset:0;pointer-events:none;z-index:20;background:linear-gradient(to top,rgba(12,9,8,.12),transparent 45%) 0 0/100% calc(100% / 240) repeat-y}}';
  doc.head.appendChild(crt);
  const video=new FieldVideo(raster),overlays=new FieldOverlays(raster);
  let frozenPixels=null,frozenScene=null,washLevel=-1;
  win.fieldSurface={
   domElement:output,setSize(){},
   picture(scene,camera,engine,ink,state){
    devices.write(0x100,1-devices.frontBank);
    raster.pixels=devices.banks[devices.drawBank];
    const frozen=state.overlay==='pause'||state.overlay==='chart';
    if(frozen&&frozenPixels&&scene===frozenScene)raster.pixels.set(frozenPixels);
    else{
     const mode=reliefEnabled&&state.relief||0;
     cpu.bus.write(0xffff0264,mode);
     cpu.bus.write(0xffff0274,mode===2?43:77);
     // A single high-water scar on the ferry banks. Leave uplands alone.
     cpu.bus.write(0xffff0280,mode===2&&tideComb?(30<<8)|255:0);
     if(mode===2&&tideComb){
      cpu.bus.write(0xffff0284,0x21ae);
      cpu.bus.write(0xffff0288,0x7f76);
     }
     const result=video.draw(scene,camera,engine,{...state,relief:mode?relief:null,background:()=>overlays.background(scene,camera,engine,state)});
     stats.lastPicture=result;
     result.combCrossings=mode?relief.crossings:0;
     frozenPixels=frozen?raster.pixels.slice():null;frozenScene=scene;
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
    if(frozen)overlays.hud(null,{...state,inkSpan:span,inPause:true,titleMatte:false});
    devices.flip();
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
   }
  };
 }
 win.fieldMachineReset=()=>location.reload();
 function appendScript(source,path){
  const node=doc.createElement('script');
  node.textContent=source+'\n//# sourceURL=fc32/'+path;doc.head.appendChild(node);
 }
 function fault(error){
  running=false;const node=document.getElementById('fault');
  node.hidden=false;node.textContent='Field Station halted\n'+(error?.message||error);
 }
 win.addEventListener('error',e=>fault(e.error||e.message));
 const stats={blanks:0,sdkFrames:0,inputEdges:0,kernelCalls:0,video:indexed?'indexed':software?'software':'assisted',engine:reference?'reference':'accelerated'};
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
 cpu.program=cart.firmware;cpu.pc=0;cpu.halted=false;cpu.r.fill(0);cpu.ram.fill(0);
 cpu.bus={
  read(address){
   const offset=address&0xffff;
   if(offset===0x28||offset===0x2c||offset===0x30)return save.read(offset);
   if(offset===0x10)return queue.length;
   if(offset===0x14)return queue.shift()||0;
   if(offset>=0x200&&offset<0x250)return raster.read(offset);
   if(offset>=0x260&&offset<0x290&&!(offset&3))return relief.read(offset);
   return devices.read(offset);
  },
  write(address,value){
   const offset=address&0xffff;
   if(offset===0x28||offset===0x2c||offset===0x30)save.write(offset,value);
   else if(offset===0x20)portAddress=value;
   else if(offset===0x24){devices.writeVRAM(portAddress,value);portAddress+=4}
   else if(offset>=0x200&&offset<0x250){raster.pixels=devices.banks[devices.drawBank];raster.write(offset,value)}
   else if(offset>=0x260&&offset<0x28c&&!(offset&3))relief.write(offset,value);
   else devices.write(offset,value);
  },
  service(id,unit){
   if(id===0){mount();return}
   if(id===1){
    const jobs=[...callbacks.values()];callbacks.clear();
    for(const job of jobs)job(now);
    stats.sdkFrames++;return;
   }
   if(id===2){
    const token=unit.r[1],key=keyNames[(token>>>16)&0xff];
    if(key===undefined)return;
    dispatched=true;
    try{win.dispatchEvent(new win.KeyboardEvent(token>>>31?'keydown':'keyup',{key,bubbles:true,cancelable:true}))}
    finally{dispatched=false}
    stats.inputEdges++;return;
   }
   throw Error('Unknown monitor service '+id);
  }
 };
 cpu.ram.set(cart.boot);
 window.fieldStation={stats,cpu,devices,frame};
 function clock(stamp){
  if(!running)return;
  if(stamp+.5>=nextBlank){
   now=stamp;nextBlank=stamp+1000/60-(Math.max(0,stamp-nextBlank)%(1000/60));stats.blanks++;
   try{if(cpu.run(100000)==='halt')running=false}catch(error){fault(error)}
  }
  if(running)requestAnimationFrame(clock);
 }
 // Release the cartridge resources when the whole device goes away.
 window.addEventListener('pagehide',e=>{
  if(e.persisted)return;
  running=false;win.dispatchEvent(new win.Event('pagehide'));devices.dispose();
  for(const url of urls)URL.revokeObjectURL(url);
 },{once:true});
 requestAnimationFrame(clock);
}
const notices=document.getElementById('portable-notices');
if(location.hash==='#licenses'&&notices){
 const page=notices.content.cloneNode(true);
 page.querySelector('pre').style.cssText='white-space:pre-wrap;max-width:76ch;margin:2em auto;padding:1em';
 document.body.replaceChildren(page);
}else startFieldStation().catch(error=>{
 const node=document.getElementById('fault');node.hidden=false;
 node.textContent='Field Station could not boot\n'+error.message+
 (location.protocol==='file:'?'\nOpen the standalone Field Station edition, or serve this folder over localhost.':'');
});
