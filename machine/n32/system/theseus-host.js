'use strict';

// Only an image pinned by the station can request this development SDK.
// Keep the SDK's legacy browser globals in its own document.
async function openTheseusStation(cart, monitor, canvas, approvedDevCart, reportFault) {
  const options = new URLSearchParams(location.search);
  const headgate = !!document.querySelector('meta[name="fs32-headgate-playtest"]') || options.get('start') === 'headgate';
  const video = new N32Video(canvas);
  const runtime = new TheseusN32Runtime({ monitor, cart, approvedDevCart, devices: video, onFault: reportFault });
  const machine = runtime.machine;
  const shell = document.createElement('iframe');
  shell.title = 'Theseus scene SDK';
  shell.hidden = true;
  shell.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;border:0';
  document.getElementById('station').prepend(shell);
  const win = shell.contentWindow, doc = win.document;
  doc.open();
  doc.write('<!doctype html><style>html,body{margin:0;background:#080b10}#cartridge-screen{position:absolute;inset:0;width:100%;height:100%;border:0}#fault{position:absolute;inset:0;background:#241;color:white;white-space:pre-wrap}</style><main id="station"><pre id="fault" hidden></pre></main>');
  doc.close();
  win.FieldSpatialVoice = window.FieldSpatialVoice;
  const decoder = new TextDecoder();
  const scripts = ['field-keyboard.js','machine/pcm.js','machine/audio-panel.js','machine/save.js',
    'machine/raster.js','machine/geometry-unit.js','machine/field-video.js','machine/field-overlays.js',
    'machine/n32/kernels.js','machine/n32/tales.js','machine/n32/scene.js'];
  for (const path of scripts) {
    const bytes = runtime.assets.get(path);
    if (!bytes) throw Error('Missing approved scene SDK resource ' + path);
    const script = doc.createElement('script');
    script.textContent = decoder.decode(bytes) + '\n//# sourceURL=n32-sdk/'+path;
    doc.head.appendChild(script);
  }
  let storage;
  try { storage = window.localStorage; } catch { storage = null; }
  const save = new win.FieldSave(storage, headgate ? 'field-station-headgate-playtest-v1' : undefined);
  // FieldSave atomically replaces its backing bytes after dictionary or scratch commits.
  Object.defineProperty(machine,'battery',{get:()=>save.ram});
  // A menu click can enter gameplay between animation callbacks. Open the
  // upcoming guest frame on first use and finish that same frame at presentation.
  const sceneRuntime = {
    machine, assets: runtime.assets,
    inputEdges:(queue,deliver)=>runtime.inputEdges(queue,deliver),
    get remainingCycles(){return runtime.remainingCycles;},
    command(op, args){
      if (!runtime.frameOpen) runtime.beginFrame(video.pad);
      return runtime.command(op,args);
    }
  };
  const scene = await win.createTheseusScene(sceneRuntime, video, canvas, options, save, headgate);
  const profile = {limit:564480, peak:0};
  Object.assign(machine,{runtime,stats:scene.stats,frameElement:scene.frame,profile,devices:video});
  let last = -Infinity, animation, mounted = false, stopped = false;
  const status = document.createElement('output');
  if (options.get('profile')==='1') {
    status.style.cssText='position:fixed;top:0;right:0;color:white;background:#111c;font:12px monospace;padding:5px;pointer-events:none';
    document.body.appendChild(status);
  }
  function frame(stamp) {
    if (stopped) return;
    try {
      if (stamp-last >= 1000/60-.5) {
        last = stamp;
        if (!mounted) {
          if (runtime.boot()) {
            shell.hidden=false;
            scene.mount();
            mounted=true;
            runtime.endFrame();
          }
        } else {
          if (!runtime.frameOpen) runtime.beginFrame(scene.input());
          scene.tick(stamp);
          runtime.endFrame();
        }
        if (machine.batteryDirty) {
          save.store(save.ram);
          machine.batteryDirty=false;
        }
        if (mounted) {
          profile.peak=Math.max(profile.peak,machine.lastFrame.activeCycles);
          if (machine.frame%15===0) status.textContent='MIPS '+machine.lastFrame.activeCycles+' / 564480 cycles · peak '+profile.peak;
        }
      }
      animation=requestAnimationFrame(frame);
    } catch (error) {
      reportFault({message:error.message, cause:error.cause, pc:machine.cpu.pc});
      console.error(error);
    }
  }
  animation=requestAnimationFrame(frame);
  return {machine, dispose(){
    stopped=true;cancelAnimationFrame(animation);scene.dispose();video.dispose();shell.remove();status.remove();
  }};
}
