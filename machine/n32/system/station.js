'use strict';

(() => {
 const canvas = document.getElementById('boot-screen');
 const mount = document.getElementById('mount');
 const fault = document.getElementById('fault');
 const trace = document.getElementById('debug');
 const input = mount.querySelector('input');
 let machine, video, monitor, audioContext, audioTime = 0, request = 0, saveKey, savedText;
 let previousStamp, timeDebt = 0, theseus;

 function problem(message) {
   fault.hidden = false;
   fault.textContent = message;
 }

 function sound(left, right) {
   if (audioContext?.state !== 'running') return;
   const now = audioContext.currentTime;
   if (audioTime < now || audioTime > now + .15) audioTime = now + .025;
   const buffer = audioContext.createBuffer(2, 735, 44100);
   buffer.copyToChannel(left, 0);
   buffer.copyToChannel(right, 1);
   const source = audioContext.createBufferSource();
   source.buffer = buffer;
   source.connect(audioContext.destination);
   source.start(audioTime);
   audioTime += buffer.duration;
 }

 function inlineImage(id) {
   const encoded = document.getElementById(id)?.textContent.trim();
   return encoded ? Uint8Array.from(atob(encoded), c => c.charCodeAt(0)) : null;
 }

 // A complete save replaces the previous image with one storage operation.
 function persist() {
   if (!machine?.batteryDirty || !saveKey) return;
   try {
     if (localStorage.getItem(saveKey) !== savedText) throw Error('Battery changed in another station window');
     const chunks = [];
     for (let i = 0; i < machine.battery.length; i += 8192) {
       chunks.push(String.fromCharCode(...machine.battery.subarray(i, i + 8192)));
     }
     const text = btoa(chunks.join(''));
     localStorage.setItem(saveKey, text);
     savedText = text;
     machine.batteryDirty = false;
   } catch (error) { problem('Battery save failed: ' + error.message); }
 }

 function frame(stamp) {
   try {
     if (previousStamp === undefined) timeDebt = 1000 / 60;
     else timeDebt += Math.max(0, Math.min(100, stamp - previousStamp));
     previousStamp = stamp;
     while (timeDebt + .00001 >= 1000 / 60) {
       machine.runFrame();
       timeDebt -= 1000 / 60;
       if (machine.lastDiagnostic) break;
     }
     if (machine.frame > 0) mount.hidden = !!machine.cart && !machine.lastDiagnostic;
     if (!machine.lastDiagnostic) request = requestAnimationFrame(frame);
     if (machine.frame % 60 === 0 || machine.lastDiagnostic) persist();
   } catch (error) { problem(error.message); mount.hidden = false; }
 }

 async function boot(cart) {
   persist();
   if (machine?.batteryDirty) throw Error('Resolve the battery save error before replacing this cartridge');
   let key, battery, snapshot;
   if (cart) {
     const header = validateN32Cartridge(cart);
     if (header.flags & 1) {
       const approval=await verifyTheseusN32Cartridge(cart, N32_APPROVED_THESEUS);
       cancelAnimationFrame(request);
       video?.dispose();
       theseus?.dispose();
       fault.hidden=trace.hidden=mount.hidden=true;
       saveKey=undefined;
       theseus=await openTheseusStation(cart,monitor,canvas,approval,d=>{
         problem('Theseus halted\n'+JSON.stringify(d,null,2));
         fault.style.zIndex='2';
       });
       machine=window.fieldStation=theseus.machine;
       return;
     }
     if (header.batteryBytes) {
       const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', cart));
       key = 'n32-battery-' + Array.from(digest, n => n.toString(16).padStart(2,'0')).join('');
       snapshot = localStorage.getItem(key);
       if (snapshot !== null) {
         battery = Uint8Array.from(atob(snapshot), c => c.charCodeAt(0));
         if (battery.length !== header.batteryBytes) throw Error('Invalid saved battery size');
       }
     }
   }
   cancelAnimationFrame(request);
   video?.dispose();
   theseus?.dispose(); theseus=null;
   video = new N32Video(canvas);
   const audio = new N32Audio(sound, video);
   const devices = {
     videoBanks: video.videoBanks,
     attach(m) { video.attach(m); audio.attach(m); },
     read(p) { return p >= 0x1000 ? audio.read(p) : video.read(p); },
     write(p, v) {
       if (p >= 0x1000) return audio.write(p,v);
       if (p >= 0x150 && p <= 0x15c) audio.sync();
       video.write(p,v);
       if (p === 0x150 || p === 0x154) audio.setRoom(p,v);
       if (p === 0x158) audio.mixer.configure(v);
     },
     vblank() { video.vblank(); audio.vblank(); }
   };
   fault.hidden = trace.hidden = true;
   trace.textContent = '';
   machine = new N32Machine({monitor, cart, devices, battery,
     onDebug(c) { trace.hidden = false; trace.textContent = (trace.textContent + c).slice(-2048); },
     onFault(d) { problem('N32 fault\n' + JSON.stringify(d, null, 2)); }
   });
   saveKey = key;
   savedText = snapshot;
   window.fieldStation = machine;
   previousStamp = undefined;
   request = requestAnimationFrame(frame);
 }

 function enableSound() {
   const Audio = window.AudioContext || window.webkitAudioContext;
   if (!Audio) return;
   try {
     audioContext ??= new Audio({sampleRate: 44100});
     if (audioContext.state !== 'running') audioContext.resume().catch(() => {});
   } catch { /* Silent output still clocks every guest sample. */ }
 }
 window.addEventListener('pointerdown', enableSound, {once:true});
 window.addEventListener('keydown', enableSound, {once:true});
 input.onchange = async () => {
   const file = input.files[0];
   if (!file) return;
   input.disabled = true;
   try {
     if (file.size > 0x10000000) throw Error('Cartridge exceeds the 256 MiB aperture');
     enableSound();
     await boot(new Uint8Array(await file.arrayBuffer()));
   } catch (error) { problem(error.message); }
   finally { input.disabled = false; input.value = ''; }
 };
 window.addEventListener('pagehide', persist);
 (async () => {
   monitor = inlineImage('station-monitor');
   if (!monitor) {
     const response = await fetch('machine/n32/system/monitor.rom');
     if (!response.ok) throw Error('Unable to load the N32 boot monitor');
     monitor = new Uint8Array(await response.arrayBuffer());
   }
   let cart=inlineImage('bundled-cartridge');
   if (!cart && document.querySelector('meta[name="theseus-native"]')) {
     const response=await fetch('theseus.n32');
     if (!response.ok) throw Error('Unable to load theseus.n32');
     cart=new Uint8Array(await response.arrayBuffer());
   }
   await boot(cart);
 })().catch(error => problem(error.message));
})();
