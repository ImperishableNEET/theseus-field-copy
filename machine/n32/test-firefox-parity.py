"""Compare archived FC32 and native N32 portables in isolated Firefox profiles.

Before comparison: allow <=0.1% changed pixels and <=0.1 mean channel error
on the 640x480 presented canvas. All 524288 physical battery bytes must match.
"""
import argparse
import base64
import hashlib
from io import BytesIO
import json
import os
from pathlib import Path

import numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright

MAX_CHANGED, MAX_MAE = 0.001, 0.1
ROOT = Path(__file__).resolve().parents[3]

# Advance the real station loop one blank at a time, controlling game time and
# the seed used by the old guest and the new nested SDK document.
CLOCK = """
(() => {
 if (window!==top) return;
 window.testStamp=1000;
 const callbacks=new Map(); let next=0;
 window.requestAnimationFrame=fn=>{callbacks.set(++next,fn);return next;};
 window.cancelAnimationFrame=id=>callbacks.delete(id);
 window.testTick=()=>{
   testStamp+=1000/60;
   const jobs=[...callbacks.values()];callbacks.clear();
   for(const fn of jobs) fn(testStamp);
 };
 function prepare(w) {
   let rnd=341;
   w.Math.random=()=>{rnd=(Math.imul(rnd,1664525)+1013904223)>>>0;return rnd/4294967296;};
   Object.defineProperty(w.performance,'now',{configurable:true,value:()=>top.testStamp});
   const prepend=w.Element.prototype.prepend;
   w.Element.prototype.prepend=function(...children){
     const result=prepend.apply(this,children);
     for(const child of children) if(child.tagName==='IFRAME') prepare(child.contentWindow);
     return result;
   };
 }
 prepare(window);
})()
"""


def unpack(text):
    version, pages = json.loads(text)
    assert version == 1
    ram = bytearray(0x80000)
    for page, encoded in pages:
        chunk = base64.b64decode(encoded)
        ram[1024*page:1024*page+len(chunk)] = chunk
    return bytes(ram)


def pixels(data):
    return np.array(Image.open(BytesIO(data)).convert('RGB'), dtype=np.int16)


def boot(context, build, name, fixture):
    page = context.new_page()
    page.route('http://localhost:29843/**', lambda route: route.fulfill(
        path=build,content_type='text/html') if route.request.url.endswith('/run') else route.abort())
    errors = []
    page.on('pageerror',lambda error: errors.append(str(error)))
    if fixture:
        page.add_init_script('if(window===top)localStorage.setItem('+json.dumps(name)+','+json.dumps(fixture)+');')
    page.goto('http://localhost:29843/run')
    for _ in range(240):
        page.evaluate('testTick()')
        if page.evaluate("""() => {
          const s=window.fieldStation, f=s?.frameElement??s?.frame;
          return !!(f?.contentWindow?.fieldSurface && f.contentDocument.querySelector('#wander') &&
            f.contentWindow.eval('typeof frame==="function"'));
        }"""):
            break
        page.wait_for_timeout(8)
    else:
        raise AssertionError((build.name, errors, page.locator('body').inner_text()[:400]))
    frame = next(f for f in page.frames if f.evaluate("typeof fieldSurface!=='undefined' && typeof frame==='function'"))
    frame.evaluate('() => document.fonts.ready.then(()=>true)')
    return page,frame,errors


def run(browser, build, name, fixture=None):
    with browser.new_context(viewport={'width':960,'height':720},device_scale_factor=1,timezone_id='UTC') as context:
        context.add_init_script(CLOCK)
        page,frame,errors = boot(context,build,name,fixture)
        if not fixture:
            # Populate the old battery with gameplay progress, a non-ASCII key
            # value, linked tale records, and a raw word at the end of scratch.
            return frame.evaluate("""() => {
              const b=window.localStorage,seed=341;
              const basin=JSON.parse(b.getItem(basinKey)??'{}');
              basin.seed=seed;basin.fieldMinutes=720;basin.ascents=3;
              b.setItem(basinKey,JSON.stringify(basin));b.setItem('compat-unicode','field gauge · Ω');
              const recorder=new TaleRecorder(seed,b,true);
              for(const kind of ['pair','leave','return','repeat','wait']) recorder.observe(kind,'wood',{gap:.64});
              b.write(0x28,0x7fffc);b.write(0x2c,0x51d0beef);b.write(0x30,1);
              return top.localStorage.getItem(b.name);
            }""")
        # The old mount also runs one zero-dt update. Align both scene updates
        # before applying identical input, regardless of the monitor boot time.
        if page.evaluate('fieldStation.stats.sdkFrames===0'):
            frame.evaluate('last=top.testStamp+1000/60')
            page.evaluate('testTick()')
        live = frame.evaluate("""() => {
          const b=window.localStorage,machine=top.fieldStation;
          if(machine.runtime && machine.battery!==b.ram) throw Error('Disconnected physical battery');
          if(b.getItem('compat-unicode')!=='field gauge · Ω') throw Error('Dictionary mismatch');
          if(fieldTales && (fieldTales.records.length!==5 || fieldTales.model.linked!==1))
            throw Error('Restored recorder lost prior events or their association');
          let raw='';
          for(let i=0;i<b.ram.length;i+=4096) raw+=String.fromCharCode(...b.ram.subarray(i,i+4096));
          return [btoa(raw),top.localStorage.getItem(b.name)];
        }""")
        assert unpack(fixture)==base64.b64decode(live[0])==unpack(live[1]), 'physical battery mismatch'
        page.evaluate('testStamp=10000')
        frame.evaluate('last=10000;elapsed=0')
        headgate = name=='field-station-headgate-playtest-v1'
        if headgate:
            frame.evaluate("dispatchEvent(new KeyboardEvent('keydown',{key:'w',bubbles:true}))")
        for _ in range(3):
            page.evaluate('testTick()')
        if headgate:
            frame.evaluate("dispatchEvent(new KeyboardEvent('keyup',{key:'w',bubbles:true}))")
        page.evaluate('testTick()')
        fault = page.evaluate("() => [...document.querySelectorAll('#fault')].filter(x=>!x.hidden).map(x=>x.textContent)")
        assert not errors and not fault,(errors,fault)
        state = frame.evaluate("""() => ({phase,overlay,elapsed,minutes:record?.fieldMinutes,position:hero?.position.toArray(),
          png:fieldSurface.domElement.toDataURL('image/png'),battery:top.localStorage.getItem(window.localStorage.name)})""")
        png=base64.b64decode(state.pop('png').split(',')[1])
        assert pixels(png).shape==(480,640,3)
        battery=unpack(state.pop('battery'))
        return state,png,battery


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--builds',type=Path,default=ROOT/'playtest')
    parser.add_argument('--output',type=Path,required=True)
    opts=parser.parse_args()
    opts.output.mkdir(parents=True,exist_ok=True)
    with sync_playwright() as p:
        executable=Path(p.firefox.executable_path)
        if not executable.exists():
            executable=sorted((Path(os.environ['LOCALAPPDATA'])/'ms-playwright').glob('firefox-*/firefox/firefox.exe'))[-1]
        browser=p.firefox.launch(executable_path=str(executable))
        try:
            for label,old,new,key in [
                ('title','Theseus Render Matrix.html','Theseus N32.html','field-station-043'),
                ('headgate','Theseus Headgate.html','Theseus N32 Headgate.html','field-station-headgate-playtest-v1')
            ]:
                old,new=opts.builds/old,opts.builds/new
                fixture=run(browser,old,key)
                a,apng,ab=run(browser,old,key,fixture)
                b,bpng,bb=run(browser,new,key,fixture)
                for suffix,data in [('fc32',apng),('n32',bpng)]:
                    (opts.output/f'{label}-{suffix}.png').write_bytes(data)
                delta=np.abs(pixels(apng)-pixels(bpng))
                changed=float(np.any(delta,axis=2).mean())
                mae=float(delta.mean())
                print(label,'changed',changed,'MAE',mae,'state',b,'battery',hashlib.sha256(bb).hexdigest(),flush=True)
                assert a==b and ab==bb,(a,b)
                assert changed<=MAX_CHANGED and mae<=MAX_MAE
        finally:
            browser.close()

if __name__=='__main__':
    main()
