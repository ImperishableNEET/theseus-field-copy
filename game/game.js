// Local cartridge demo. Coordinates use +X east and -Z north.
'use strict';
/** @template {string} Id
 * @param {Id} id
 * @returns {Id extends 'chart' ? HTMLDialogElement : Id extends 'mapcanvas' ? HTMLCanvasElement : HTMLElement}
 */
const $ = id => /** @type {Id extends 'chart' ? HTMLDialogElement : Id extends 'mapcanvas' ? HTMLCanvasElement : HTMLElement} */ (document.getElementById(id));
const screenEl = $('screen');
const renderer = window.fieldSurface || new THREE.WebGLRenderer({antialias:false,powerPreference:'low-power'});
screenEl.prepend(renderer.domElement);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(49,1,.1,180);
let world, hero, sword, phase='title', overlay='title', elapsed=0, swing=0;
let inventory=[], obstacles=[], targets=[], flames=[], messageTime=0, action=null;
let soundOn=true, audio, audioMaster, audioMute, fieldAudioMix, fieldMixerPanel, hum, volume, last=performance.now();
const fixture=typeof serviceCartridge==='undefined'?null:serviceCartridge;
const shoreKey=fixture?'mio-service-shore':'eye-cartridge-shore';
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
function solid(x,z,w,d,angle=0,horseJumpTop){
 const body={x,z,w,d,cos:Math.cos(angle),sin:Math.sin(angle)};
 if(Number.isFinite(horseJumpTop))body.horseJumpTop=horseJumpTop;
 obstacles.push(body);
 return body;
}
// Add selected solid shapes to measured passage clearance. Existing route
// and combat fixtures only opt in when their visible shape has a real gap.
function registerPassageBody(tile,body,round=false){
 body.roundFootprint=round;
 body.passageReach=Math.hypot(body.w,body.d)*.5+1.65;
 (tile.passageBodies??=[]).push(body);
 return body;
}
function bodyContains(body,x,z,padding){
 if(body.headgateBlocks)return body.headgateBlocks(x,z,padding,false);
 const dx=x-body.x,dz=z-body.z;
 const u=dx*body.cos-dz*body.sin,v=dx*body.sin+dz*body.cos;
 const w=body.w/2+padding,d=body.d/2+padding;
 if(Math.abs(u)>=w||Math.abs(v)>=d)return false;
 return !body.roundFootprint||(u/w)**2+(v/d)**2<1;
}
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
  const hemi=new THREE.HemisphereLight(0xe0dfce,0x856f60,1.1);
  const sun=new THREE.DirectionalLight(0xffe2ae,2);
  sun.position.set(-.9,1,-.55);world.add(hemi,sun);makeFieldSky(world,hemi,sun);return;
 }
 world.add(new THREE.HemisphereLight(sky,0x514838,power));
 const l=new THREE.DirectionalLight(0xffe1ae,2);l.position.set(-8,14,-5);world.add(l);
}
/** @type {{yaw:number,pitch:number,loupe?:boolean,ford?:FordSight}|null} */
let surveyLook=null;
function reset(stage){
 clearFieldHorses();
 surveyLook=null;
 resetPadMoonwalk();
 if(phase==='desert')saveFreightTravel();
 inlandRoad=null;quarrySettlements=null;resetHeroTool();
 benchRest=null;closeYardTalk();resetCombat();
 resetOrbit();
 hopper=null;grassPatches.clear();nextRustle=0;surfaceRipples.forEach(r=>r.z=-1000);
 if(world){world.traverse(o=>{if(o.userData.titleSky)o.userData.titleSky.dispose();if(o.userData.titleMaterial)o.userData.titleMaterial.dispose();if(o.userData.landmarkMaterial)o.material.dispose();if(o.userData.settlementLight)o.userData.settlementLight.dispose();if(o.userData.ruinPlate){o.material.map.dispose();o.material.dispose();o.geometry.dispose()}if(o.userData.grass)o.geometry.dispose();if(o.isInstancedMesh)o.dispose();if(o.userData.waterSurface||o.userData.terrainGeometry)o.geometry.dispose();if(o.userData.cutAperture){o.material.map.dispose();o.material.dispose()}if(o.userData.passageWater)o.material.dispose();if(o.userData.temporary){o.geometry.dispose();o.material.dispose()}});scene.remove(world)}world=new THREE.Group();scene.add(world);phase=stage;obstacles=[];targets=[];flames=[];action=null;seed=71;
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
function target(x,z,label,fn,r=1.95){targets.push({x,z,label,fn,r,attention:typeof label==='string'&&/ · (Read |Speak to |Talk to )/.test(label)})}
function tell(msg,t=3){$('notice').textContent=msg;messageTime=t}
function noise(duration,level){
 if(!audio||!soundOn)return;const n=Math.ceil(audio.sampleRate*duration),buf=audio.createBuffer(1,n,audio.sampleRate),v=buf.getChannelData(0);
 for(let i=0;i<n;i++)v[i]=(Math.random()*2-1)*level*(1-i/n);
 const src=audio.createBufferSource();src.buffer=buf;src.connect(audioMaster);src.start();
}
function pauseMenuOpen(){
 return ['pause','weather','winter','camera','mouse'].includes(overlay);
}
function soundInit(){
 if(audio){if(!pauseMenuOpen())audio.resume().catch(()=>{});return}
 audio=new AudioContext();
 audioMute=audio.createGain();audioMute.gain.value=soundOn?1:0;
 audioMute.connect(audio.destination);
 audioMaster=audio.createGain();
 fieldAudioMix=window.fieldAudioMixer?.(audio,audioMute,'field');
 const output=fieldAudioMix?.effects??window.fieldMixBus?.(audio,audioMute,'field')??audioMute;
 audioMaster.connect(output);
 if(fieldAudioMix&&window.fieldAudioPanel)fieldMixerPanel=new window.fieldAudioPanel(document,fieldAudioMix,{
  key:'theseus-field-mixer',profile:'field',profileLabel:'Field'
 });
 hum=audio.createOscillator();volume=audio.createGain();const filter=audio.createBiquadFilter();
 hum.type='sawtooth';hum.frequency.value=68;filter.type='bandpass';filter.frequency.value=420;filter.Q.value=4;
 volume.gain.value=0;hum.connect(filter).connect(volume).connect(audioMaster);hum.start();
 for(let i=0;i<3;i++){
 const voice=audio.createOscillator(),band=audio.createBiquadFilter(),level=audio.createGain();
 voice.type=i===2?'triangle':'sawtooth';band.type='bandpass';band.Q.value=5;
 level.gain.value=0;voice.connect(band).connect(level).connect(audioMaster);voice.start();
 choir.push({voice,band,level});
 }
 if(pauseMenuOpen())audio.suspend().catch(()=>{});
}
function tone(freq,duration,type='sine'){
 if(!audio||!soundOn)return;
 const osc=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime;
 osc.type=type;osc.frequency.setValueAtTime(freq,t);osc.frequency.exponentialRampToValueAtTime(freq*.59,t+duration);
 g.gain.setValueAtTime(.048,t);g.gain.exponentialRampToValueAtTime(.0001,t+duration);
 osc.connect(g).connect(audioMaster);osc.start();osc.stop(t+duration);
}
const winterTrainer={temperature:null,precipitation:null,cover:null,weatherHistory:[],wind:null,storm:null,sky:null,directorPaused:false};
function setTrainerWeather(key,value){
 winterTrainer[key]=value;
 if(key==='cover')return;
 const history=winterTrainer.weatherHistory,at=record.fieldMinutes;
 const entry={at,temperature:winterTrainer.temperature,precipitation:winterTrainer.precipitation,
  storm:winterTrainer.storm,sky:winterTrainer.sky};
 if(history.at(-1)?.at===at)history[history.length-1]=entry;
 else history.push(entry);
 while(history.length>1&&history[1].at<at-4500)history.shift();
}
function resetTrainerWeather(){
 winterTrainer.temperature=winterTrainer.precipitation=winterTrainer.cover=null;
 winterTrainer.weatherHistory.length=0;
 winterTrainer.wind=null;
 winterTrainer.storm=winterTrainer.sky=null;
}
const winterMenuButton=document.createElement('button');
const audioPanelButton=document.createElement('button');
audioPanelButton.type='button';
audioPanelButton.hidden=true;
audioPanelButton.textContent='Audio mixer';
cameraSettings.after(audioPanelButton);
window.fieldToggleAudioPanel=()=>{
 if(overlay==='title'||fieldDateDialog.open||fieldConsole.open||fieldPad.settingUp())return;
 soundInit();
 keys.clear();gameKeyboard.clear();clearMouseGuardAndHold();
 fieldMixerPanel?.toggle();
};
audioPanelButton.onclick=window.fieldToggleAudioPanel;
const weatherDetailsButton=document.createElement('button');
weatherDetailsButton.type='button';
weatherDetailsButton.hidden=true;
weatherDetailsButton.textContent='Weather readings';
temperatureButton.after(weatherDetailsButton);
let showFieldBiome=true;
try{showFieldBiome=localStorage.getItem('theseus-field-biome-hud')!=='off'}catch{}
const biomeHudButton=document.createElement('button');
biomeHudButton.type='button';
biomeHudButton.id='biome-hud-toggle';
biomeHudButton.hidden=true;
function syncBiomeHudButton(){
 biomeHudButton.textContent='Biome on HUD · '+(showFieldBiome?'On':'Off');
 biomeHudButton.setAttribute('aria-pressed',String(showFieldBiome));
}
syncBiomeHudButton();
biomeHudButton.onclick=()=>{
 showFieldBiome=!showFieldBiome;
 try{localStorage.setItem('theseus-field-biome-hud',showFieldBiome?'on':'off')}catch{}
 syncBiomeHudButton();
};
weatherDetailsButton.after(biomeHudButton);
weatherDetailsButton.onclick=()=>{
 if(phase==='desert')showMenu('weather','Weather readings','Back',weatherDetails());
};
temperatureButton.addEventListener('click',()=>{
 if(overlay==='weather')$('keys').textContent=weatherDetails();
});
function weatherDetails(){
 const p=hero.position,reading=fieldWeatherAt(p.x,p.z,fieldClockMinute());
 const wind=fieldWindAt(p.x,p.z),air=fieldAirQuality(p.x,p.z);
 const climate=fieldClimateAt(p.x,p.z);
 const frozenFraction=(climate.snowfall+.35*climate.sleet)/Math.max(.001,climate.precipitation);
 const fog=fieldVisibility(p,climate.precipitation,frozenFraction,wind,air);
 const clouds=fieldCloudState(p.x,p.z,record.fieldMinutes,reading.humidity,climate.aloft,climate.electrical,air);
 const from=fieldWindHeading(wind),direction=['N','NE','E','SE','S','SW','W','NW'][Math.round(from/45)%8];
 const windText=wind.speed<.55?'Calm':Math.round(wind.speed)+' m/s from '+direction+' ('+from+'°)';
 return [
  'Air temperature   '+formatFieldTemperature(reading.temperature),
  'Feels like   '+formatFieldTemperature(fieldFeelsLike(p,reading,wind)),
  'Wind   '+windText,
  'Relative humidity   '+reading.humidity+'%',
  'Pressure   '+reading.pressure+' hPa',
  'Air quality index   '+air.index+' · '+air.source,
  'Clouds   '+clouds.type,
  'Visibility   '+fog.paces+' paces',
  'Conditions   '+fieldStormLabel(climate,air,fog,clouds)
 ].join('\n');
}
function fieldStormLabel(climate,air,fog,clouds){
 if(air.dustStorm>.30)return 'Dust storm';
 if(fog?.blizzard>.35)return climate.precipitation<.035?'Ground blizzard':'Blizzard';
 if(climate.precipitation<.035){
  if(climate.virga>.06)return 'Virga';
  if(fog?.smog>.3)return 'Smog';
  if(fog?.steam>.32)return 'Steam fog';
  if(fog?.mist>.33)return climate.temperature<0?'Freezing fog':'Fog';
  return clouds?.cover>.78&&clouds.deck>.7?'Overcast':'Dry';
 }
 if(climate.hail>.12)return 'Hail storm';
 if(climate.freezingRainfall>.075)return 'Freezing rain';
 if(climate.sleet>.09)return climate.precipitation>.58?'Sleetstorm':'Sleet';
 if(climate.rainfall>.046&&climate.snowfall>.046)return 'Snain';
 if(climate.snowfall>.045)return climate.electrical>.26?'Thundersnow':'Snow';
 if(climate.virga>.16&&climate.rainfall<.17)return 'Virga and scattered rain';
 return climate.electrical>.26?'Thunderstorm':'Rain';
}
winterMenuButton.type='button';
winterMenuButton.hidden=true;
winterMenuButton.textContent='Weather trainer';
cameraSettings.after(winterMenuButton);
winterMenuButton.onclick=showWinterTrainer;
/** @typedef {HTMLButtonElement & {adjust?(direction: number): void, refresh?(): void}} WinterControl */
/** @type {WinterControl[]} */
const winterControls=[];
function winterRow(label,values,key){
 const row=/** @type {WinterControl} */ (document.createElement('button'));
 row.type='button';row.hidden=true;
 row.adjust=direction=>{
  const index=Math.max(0,values.findIndex(value=>value[0]===winterTrainer[key]));
  setTrainerWeather(key,values[(index+direction+values.length)%values.length][0]);
  refreshWinterTrainer();
 };
 row.onclick=()=>row.adjust(1);
 row.refresh=()=>row.textContent=label+' · '+(values.find(value=>value[0]===winterTrainer[key])?.[1]??winterTrainer[key]);
 winterMenuButton.before(row);winterControls.push(row);
}
winterRow('Temperature',[[null,'Natural'],[-18,'−18°C'],[-5,'−5°C'],[2,'2°C'],[12,'12°C']], 'temperature');
winterRow('Precipitation',[[null,'Natural'],[0,'Off'],[.55,'Steady'],[1,'Heavy']], 'precipitation');
winterRow('Storm',[[null,'Natural'],['rain','Thunderstorm'],['snow','Thundersnow'],['hail','Hail'],
 ['sleet','Sleet'],['snain','Snain'],['freezing-rain','Freezing rain'],['dust','Dust storm']], 'storm');
winterRow('Sky',[[null,'Natural'],['clear','High wisps'],['overcast','Overcast'],['fog','Fog'],
 ['smog','Smog'],['shower','Sunshower'],['virga','Virga']], 'sky');
winterRow('Ground',[[null,'Natural'],['snow','Snow'],['ice','Ice'],['clear','Clear']], 'cover');
function winterButton(label,action){
 const button=document.createElement('button');
 button.type='button';button.hidden=true;button.textContent=label;
 button.onclick=()=>{action();refreshWinterTrainer()};
 winterMenuButton.before(button);winterControls.push(button);
}
const windPresets=[null,{speed:0,bearing:0},{speed:8,bearing:90},{speed:16,bearing:90}];
winterButton('Wind',()=>{
 const current=Math.max(0,windPresets.indexOf(winterTrainer.wind));
 winterTrainer.wind=windPresets[(current+1)%windPresets.length];
});
const windTrainerRow=winterControls.at(-1);
windTrainerRow.refresh=()=>{
 const wind=winterTrainer.wind;
 windTrainerRow.textContent='Wind · '+(wind?wind.speed+' m/s'+(wind.speed?' from '+((wind.bearing+180)%360)+'°':''):'Natural');
};
windTrainerRow.adjust=direction=>{
 const index=Math.max(0,windPresets.indexOf(winterTrainer.wind));
 winterTrainer.wind=windPresets[(index+direction+windPresets.length)%windPresets.length];
 refreshWinterTrainer();
};
winterButton('Set date and time',openFieldDate);
const fieldDateDialog=document.createElement('dialog');
fieldDateDialog.id='field-date-dialog';
fieldDateDialog.setAttribute('aria-labelledby','field-date-title');
fieldDateDialog.innerHTML=`<form>
 <h2 id="field-date-title">Set field date and time</h2>
 <label>Date <input type="date" name="date" min="1994-11-21" max="9999-12-31" required></label>
 <label>Time <input type="time" name="time" required></label>
 <div class="date-actions"><button type="button">Cancel</button><button type="submit">Apply</button></div>
 </form>`;
$('screen').append(fieldDateDialog);
const fieldDateForm=fieldDateDialog.querySelector('form');
const {date:fieldDateInput,time:fieldTimeInput}=/** @type {HTMLFormControlsCollection & {date: HTMLInputElement, time: HTMLInputElement}} */ (fieldDateForm.elements);
;(/** @type {HTMLButtonElement} */ (fieldDateForm.querySelector('[type=button]'))).onclick=()=>fieldDateDialog.close();
function openFieldDate(){
 const minutes=Math.floor(record.fieldMinutes);
 fieldDateInput.value=new Date(fieldEpoch+Math.floor(minutes/1440)*fieldDayMs).toISOString().split('T')[0];
 fieldTimeInput.value=fieldClockTime(minutes);
 fieldDateDialog.showModal();
}
fieldDateForm.onsubmit=event=>{
 event.preventDefault();
 const minutes=(fieldDateInput.valueAsNumber-fieldEpoch+fieldTimeInput.valueAsNumber)/60000;
 if(!Number.isFinite(minutes)||minutes<0)return;
 if(minutes<record.fieldMinutes){
  const history=winterTrainer.weatherHistory;
  while(history.length&&history.at(-1).at>=minutes)history.pop();
 }
 record.fieldMinutes=minutes;
 setTrainerWeather('temperature',winterTrainer.temperature);
 saveBasin();
 fieldDateDialog.close();
 refreshWinterTrainer();
};
winterButton('Advance 6 hours',()=>{record.fieldMinutes+=360});
winterButton('Advance 1 day',()=>{record.fieldMinutes+=1440});
winterButton('Advance 1 week',()=>{record.fieldMinutes+=7*1440});
winterButton('Advance 1 month',()=>{
 const days=Math.floor(record.fieldMinutes/1440),date=new Date(fieldEpoch+days*fieldDayMs);
 const year=date.getUTCFullYear(),month=date.getUTCMonth()+1;
 const last=new Date(Date.UTC(year,month+1,0)).getUTCDate();
 const next=Date.UTC(year,month,Math.min(date.getUTCDate(),last));
 record.fieldMinutes+=(next-date.getTime())/fieldDayMs*1440;
});
winterButton('Advance 1 season',()=>{record.fieldMinutes+=91*1440});
winterButton('Director',()=>{winterTrainer.directorPaused=!winterTrainer.directorPaused});
const directorTrainerRow=winterControls.at(-1);
directorTrainerRow.refresh=()=>directorTrainerRow.textContent='Director · '+(winterTrainer.directorPaused?'Paused':'Running');
winterButton('Restore natural weather',resetTrainerWeather);
winterButton('Sample nearby water',()=>{});
winterControls.at(-1).onclick=()=>{
 $('keys').textContent=waterSurveyText().replaceAll('\n',' · ');
 lastInkKey=null;
};
const fieldConsole=document.createElement('dialog');
fieldConsole.id='field-console';
fieldConsole.innerHTML=`<form method="dialog"><button aria-label="Close console">Close</button></form>
 <h2>Field console</h2><p>help · status · water · temp · precip · wind · storm · cover · advance · director · weather</p>
 <form class="console-command"><input aria-label="Command" placeholder="Type help for examples" autocomplete="off" spellcheck="false"><button type="submit">Run</button></form>
 <output aria-live="polite"></output>`;
$('screen').append(fieldConsole);
const consoleInput=fieldConsole.querySelector('input'),consoleOutput=fieldConsole.querySelector('output');
const fieldHelp='water (sample nearest surface)\nstorm rain | snow | hail | sleet | snain | freezing-rain | dust | natural\nsky clear | overcast | fog | smog | shower | virga | natural\ntemp −5 or natural\nprecip 0.8 or natural\nwind 12 270 (m/s, from bearing) | wind natural\ncover snow | ice | clear | natural\nadvance 6h | 1d\ndirector pause | resume\nweather reset';
function trainerStatus(){
 const {x,z}=hero.position,climate=fieldClimateAt(x,z),cover=groundWinterAt(x,z),wind=fieldWindAt(x,z),air=fieldAirQuality(x,z);
 const {visibility,clouds}=world.userData.atmosphere??{};
 return climate.season+' · '+climate.temperature.toFixed(1)+'°C\n'+
  'Snow '+Math.round(cover.snow*100)+'% · Ice '+Math.round(cover.ice*100)+'% · Wet '+Math.round(cover.wet*100)+'%\n'+
  (cover.glaze>.005||cover.rime>.005?'Glaze '+Math.round(cover.glaze*100)+'% · Frost '+Math.round(cover.rime*100)+'%\n':'')+
  'Wind '+wind.speed.toFixed(1)+' m/s from '+fieldWindHeading(wind)+'° · gusts '+(wind.speed+wind.gust).toFixed(1)+' m/s\n'+
  fieldStormLabel(climate,air,visibility,clouds)+'\n'+
  'Wetness '+Math.round((record.heroWetness??0)*100)+'%'+(riding?' · Horse '+Math.round(riding.wetness*100)+'%':'')+'\n'+
  'Air '+air.index+' · '+air.source+(air.dustStorm>.30?' · Dust storm':'')+'\n'+
  'Visibility ≈ '+(visibility?.paces??'—')+' paces\n'+
  'Director '+(winterTrainer.directorPaused?'paused':'running');
}
function waterSurveyText(){
 const p=hero.position,hit=nearestFieldWater(p.x,p.z);
 if(!hit)return 'No surface water within six paces.';
 const w=hit.water,species=w.waterClass+' · '+w.kind;
 const heading=(Math.round(Math.atan2(w.flowX,-w.flowZ)*180/Math.PI)+360)%360;
 const temperature=temperatureUnit==='F'?w.temperature*1.8+32:w.temperature;
 return species+' · '+temperature.toFixed(1)+'°'+temperatureUnit+'\n'+
  'Salinity '+w.salinity.toFixed(2)+' g/kg · pH '+w.ph.toFixed(2)+'\n'+
  'Depth '+w.depth.toFixed(2)+' paces · Bed pressure '+w.pressure.toFixed(2)+' kPa\n'+
  'Ice '+Math.round(fieldIceAt(hit.x,hit.z).thickness*100)+' cm\n'+
  (w.speed<.035?'Still water':'Current '+w.speed.toFixed(2)+' paces/s toward '+heading+'°');
}
function runFieldCommand(command){
 const [name,arg,bearingArg]=command.trim().toLowerCase().replaceAll('−','-').split(/\s+/);
 if(name==='help')return fieldHelp;
 if(name==='status')return trainerStatus();
 if(name==='water')return waterSurveyText();
 if(name==='temp'||name==='precip'){
  const n=Number(arg),temperature=name==='temp';
  if(arg!=='natural'&&(!Number.isFinite(n)||n<(temperature?-40:0)||n>(temperature?45:1)))return fieldHelp;
  setTrainerWeather(temperature?'temperature':'precipitation',arg==='natural'?null:n);
 }else if(name==='wind'){
  if(arg==='natural')winterTrainer.wind=null;
  else{
   const speed=Number(arg),from=Number(bearingArg);
   if(!Number.isFinite(speed)||speed<0||speed>30||!Number.isFinite(from)||from<0||from>360)return fieldHelp;
   winterTrainer.wind={speed,bearing:(from+180)%360};
  }
 }else if(name==='storm'&&['natural','rain','snow','hail','sleet','snain','freezing-rain','dust'].includes(arg)){
  setTrainerWeather('storm',arg==='natural'?null:arg);
 }else if(name==='sky'&&['natural','clear','overcast','fog','smog','shower','virga'].includes(arg)){
  setTrainerWeather('sky',arg==='natural'?null:arg);
 }else if(name==='cover'&&['natural','snow','ice','clear'].includes(arg)){
  setTrainerWeather('cover',arg==='natural'?null:arg);
 }else if(name==='advance'&&/^\d{1,3}[hd]$/.test(arg)){
  record.fieldMinutes+=parseInt(arg,10)*(arg.endsWith('h')?60:1440);
 }else if(name==='director'&&['pause','resume'].includes(arg)){
  winterTrainer.directorPaused=arg==='pause';
 }else if(name==='weather'&&arg==='reset'){
  resetTrainerWeather();
 }else return fieldHelp;
 refreshWinterTrainer();
 return trainerStatus();
}
consoleInput.addEventListener('keydown',event=>{
 if(event.key!=='Enter')return;
 event.preventDefault();event.stopPropagation();
 consoleOutput.textContent=runFieldCommand(consoleInput.value);
 consoleInput.select();
});
;/** @type {HTMLFormElement} */ (fieldConsole.querySelector('.console-command')).onsubmit=event=>{
 event.preventDefault();
 consoleOutput.textContent=runFieldCommand(consoleInput.value);
 consoleInput.select();
};
function openFieldConsole(){
 if(!overlay)pause();
 fieldConsole.showModal();
 consoleOutput.textContent=trainerStatus();
 consoleInput.focus();
}
function refreshWinterTrainer(){
 if(typeof invalidateWinterClimate==='function')invalidateWinterClimate();
 if(typeof waterClimateCells!=='undefined'){waterClimateCells.clear();refreshIceClimate()}
 for(const row of winterControls)row.refresh?.();
 const date=fieldDateAt(record.fieldMinutes);
 if(overlay==='winter'){
  const surface=trainerStatus().split('\n')[1];
  $('keys').textContent=date.label+' · '+date.season+' · '+fieldClockTime(Math.floor(record.fieldMinutes))+'   '+surface;
 }
 lastInkKey=null;
}
function showWinterTrainer(){
 if(phase!=='desert')return;
 showMenu('winter','Weather trainer','Back','');
 refreshWinterTrainer();
}
function showMenu(mode,title,label,caption){
 surveyLook=null;
 clearSwordCharge();resetSpinGesture();
 resetPadMoonwalk();
 clearMouseGuardAndHold();
 mouseMenuButton.hidden=itemSlotButton.hidden=pausePadButton.hidden=inputTrace.button.hidden=directorOverlay.button.hidden=mode!=='pause';
 $('title-pad-setup').hidden=mode!=='title';
 if(mode==='pause')itemSlotButton.textContent=(fieldPad.usingPad()?fieldPad.cap('map'):'I')+' item · '+equippedItem();
 for(const button of mouseOptionButtons)button.hidden=mode!=='mouse';
 cameraSettings.hidden=formatButton.hidden=mode!=='pause';
 audioPanelButton.hidden=mode!=='pause'||!window.fieldAudioMixer;
 temperatureButton.hidden=mode!=='weather'&&(mode!=='pause'||phase==='desert');
 weatherDetailsButton.hidden=mode!=='pause'||phase!=='desert';
 biomeHudButton.hidden=mode!=='weather';
 winterMenuButton.hidden=mode!=='pause'||phase!=='desert';
 for(const row of winterControls)row.hidden=mode!=='winter';
 moonwalking=false;shieldBackwalk=false;moonwalkTurnaround=false;moonwalkSide=0;guardStep.cutOnLanding=false;gameKeyboard.resetStick();cameraButton.hidden=mode!=='camera';pendingCut=false;pendingEvade=false;resetOrbit();overlay=mode;if(audio&&pauseMenuOpen())audio.suspend().catch(()=>{});$('menu').dataset.screen=mode;document.getElementById("heading").removeAttribute('aria-label');keys.clear();$('menu').hidden=false;$('heading').textContent=title;$('start').textContent=label;$('keys').textContent=caption;$('start').focus();
 followSensitivity.hidden=resetFollowSensitivity.hidden=idleRecenterButton.hidden=mode!=='camera';
 syncCameraFollow();
 $('hint').hidden=true;$('wander').hidden=true;$('scatter').hidden=true;syncRateSwitch();
}
function play(){
 if(overlay==='weather'){overlay='';pause();weatherDetailsButton.focus();return}
 if(overlay==='winter'){overlay='';pause();winterMenuButton.focus();return}
 if(overlay==='camera'){overlay='';pause();cameraSettings.focus();return}
 if(overlay==='mouse'){overlay='';pause();mouseMenuButton.focus();return}
 if(fixture?.play())return;
 if(overlay==='evaluated'){if(window.fieldMachineReset)window.fieldMachineReset();else location.reload();return}
 if(overlay==='title'){beginEvaluation();return}
 if(overlay==='pause'){overlay='';soundInit();$('menu').hidden=true}
}
function resumePauseFromPad(){
 if(fieldMixerPanel?.open){fieldMixerPanel.toggle();return true}
 if(fieldDateDialog.open){fieldDateDialog.close();return true}
 if(fieldConsole.open){fieldConsole.close();return true}
 if(overlay!=='pause'&&overlay!=='mouse'&&overlay!=='camera'&&overlay!=='winter'&&overlay!=='weather')return false;
 overlay='pause';play();return true;
}
$('start').onclick=play;
$('level-select').addEventListener('pointerover',e=>{
 const target=/** @type {HTMLElement} */ (e.target);
 if(overlay==='title'&&e.pointerType==='mouse'&&target.tagName==='BUTTON')target.focus();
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
$('sound').onclick=()=>{soundOn=!soundOn;soundInit();audioMute.gain.setTargetAtTime(soundOn?1:0,audio.currentTime,.012);$('sound').setAttribute('aria-pressed',String(!soundOn));$('sound').setAttribute('aria-label',soundOn?'Mute sound':'Unmute sound')};
const gameKeyboard=new window.FieldKeyboard();
/** @type {number | false} */
let pendingCut=false;
/** @typedef {{key: string, pressed: number, short: boolean, moonwalk: boolean, cutUntil: number, danceDirection?: number, danceBearing?: number, danceView?: number, forwardTap?: boolean}} EvadePress */
/** @type {EvadePress | false} */
let pendingEvade=false;
let pendingThrustReach=0;
let padNeutralTime=-Infinity,lateThrustUntil=-Infinity;
let forwardKeyAt=-Infinity,thrustInput=null;
function keyboardForward(){
 return keys.has('w')||keys.has('arrowup');
}
function lockedThrustStance(){
 return targetLocked&&guardTarget&&!guardTarget.attention;
}
function keyboardSwordReach(){
 if(!keyboardForward()||keys.has('s')||keys.has('arrowdown'))return 0;
 if(lockedThrustStance())return .88;
 if(['a','d','arrowleft','arrowright'].some(k=>keys.has(k)))return 0;
 if(performance.now()-forwardKeyAt<=115)return 1.05;
 return shieldHeld()||targetLocked ? .78 : 0;
}
function padSwordReach(){
 if(keys.has('arrowup'))return keyboardSwordReach();
 const x=gameKeyboard.padX,forward=-gameKeyboard.padZ;
 // A target supplies the attack line. A forward diagonal can still ask for the point.
 if(lockedThrustStance())return forward>=.24&&Math.abs(x)<=forward*1.25?.88:0;
 if(forward<.43||Math.abs(x)>forward*.68)return null;
 if(forward>=.78&&performance.now()-padNeutralTime<=115)return 1.05;
 return shieldHeld()||targetLocked||moonwalkTurnaround ? .52+.26*forward : null;
}
function swordInputReach(input){
 return input==='pad'?padSwordReach():(moonwalking||moonwalkTurnaround?0:keyboardSwordReach());
}
function fieldMouseActive(event){
 return !overlay&&!yardTalk&&!benchRest&&!(/** @type {Element} */ (event.target)).closest('button,dialog');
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
mouseMenuButton.textContent='Controls';mouseMenuButton.hidden=true;cameraButton.after(mouseMenuButton);
const pausePadButton=document.createElement('button');
pausePadButton.textContent='Controller setup';pausePadButton.hidden=true;
mouseMenuButton.after(pausePadButton);pausePadButton.onclick=fieldPad.showSetup;
const inputTrace=(()=>{
 const button=document.createElement('button'),panel=document.createElement('pre');
 button.id='toggle-input-trace';button.hidden=true;pausePadButton.after(button);
 panel.hidden=true;panel.id='input-trace';screenEl.append(panel);
 panel.style.cssText='position:absolute;z-index:22;right:2%;top:3%;margin:0;padding:.45em .65em;color:#fff2cc;background:#101510ed;font:600 clamp(11px,1.9cqh,21px)/1.25 monospace;text-align:left;pointer-events:none;white-space:pre-wrap;max-width:58%';
 const diagram=document.createElement('canvas'),readout=document.createElement('span');
 diagram.width=248;diagram.height=69;
 diagram.style.cssText='position:static;display:block;width:19em;max-width:100%;height:auto;margin:0 auto .25em';
 panel.append(diagram,readout);
 const pen=diagram.getContext('2d');
 /** @type {[string, string, number, number][]} */
 const caps=[
  ['L','L',20,10],['Z','Z',58,10],['R','R',219,10],
  ['D-pad Up','↑',22,27],['D-pad Left','←',8,42],['D-pad Right','→',36,42],['D-pad Down','↓',22,57],
  ['START','START',115,43],['B','B',152,37],['A','A',171,51],
  ['C-Up','↑',214,26],['C-Left','←',200,41],['C-Right','→',228,41],['C-Down','↓',214,56]
 ];
 function drawPad(pad){
  pen.clearRect(0,0,248,69);pen.font='bold 12px monospace';pen.textAlign='center';pen.textBaseline='middle';
  for(const [name,face,x,y] of caps){
   const down=pad.held.includes(name),width=face==='START'?38:16;
   pen.fillStyle=down?'#ffe397':'#3b463e';pen.fillRect(x-width/2,y-7,width,14);
   pen.fillStyle=down?'#171c19':name.startsWith('C-')?'#edce7e':'#f1ede1';pen.fillText(face,x,y);
  }
  pen.strokeStyle='#9ba99e';pen.beginPath();pen.arc(72,44,15,0,Math.PI*2);pen.stroke();
  pen.fillStyle='#95e1cf';pen.beginPath();pen.arc(72+gameKeyboard.padX*13,44+gameKeyboard.padZ*13,3,0,Math.PI*2);pen.fill();
 }
 let enabled=false,previousPad=[],previousMove='',nextPaint=0;
 const held=new Map(),history=[];
 function label(){button.textContent='Input overlay · '+(enabled?'On':'Off');button.setAttribute('aria-pressed',String(enabled))}
 button.onclick=()=>{enabled=!enabled;held.clear();history.length=0;previousPad=[];previousMove='';label();lastInkKey=null};
 label();
 function edge(name,down){
  const now=performance.now();
  if(down===held.has(name))return;
  const duration=down?'':' '+Math.round(now-held.get(name))+'ms';
  if(down)held.set(name,now);else held.delete(name);
  history.unshift((down?'+':'−')+name+duration);
  history.length=Math.min(4,history.length);
 }
 for(const type of ['keydown','keyup','mousedown','mouseup']){
  window.addEventListener(type,/** @param {Event & Partial<Pick<KeyboardEvent, 'repeat' | 'code' | 'key'> & Pick<MouseEvent, 'button'>>} e */ e=>{
   if(!enabled||overlay||fieldPad.settingUp()||e.repeat)return;
   const name=type.startsWith('mouse')?['LMB','MMB','RMB'][e.button]:e.code||e.key;
   if(name)edge(name=== ' '?'Space':name.replace(/^Key/,''),type.endsWith('down'));
  },true);
 }
 function update(now){
  panel.hidden=!enabled||Boolean(overlay)||fieldPad.settingUp();
  if(panel.hidden){if(held.size)held.clear();previousPad=[];previousMove='';return}
  const pad=fieldPad.traceSample();
  for(const name of previousPad)if(!pad.held.includes(name))edge('Pad '+name,false);
  for(const name of pad.held)if(!previousPad.includes(name))edge('Pad '+name,true);
  previousPad=pad.held;
  let move='Free';
  if(swing){
   move=swordAction.jump?'Jump strike':swordAction.thrustLine!=null?(swordAction.padReach===1.05?'Lunging thrust':'Thrust'):'Slash';
   if(swordAction.spin)move=['','Instant spin','Charged spin','Full spin'][swordAction.spin];
  }else if(guardStep.phase)move=guardStep.kind;
  else if(swordCharge.input)move='Charging';
  else if(moonwalking)move='Moonwalk';
  else if(shieldHeld())move='Guard';
  if(move!==previousMove&&move!=='Free'){history.unshift(move);history.length=Math.min(4,history.length)}
  previousMove=move;
  if(now<nextPaint)return;
  nextPaint=now+32;
  const pair=(x,z)=>x.toFixed(2)+' '+z.toFixed(2);
  const ready=spinGesture.readyUntil>=elapsed?'READY':Math.round(Math.abs(spinGesture.arc)*180/Math.PI)+'°';
  drawPad(pad);
  readout.textContent=[
   pad.source+'   buttons '+(pad.raw.join(',')||'—')+'   '+(window.fieldCartridgeId||'DEV'),
   'Held  '+([...held.keys()].join(' + ')||'—'),
   'Axes  '+(pad.axes?pair(...pad.axes):'—')+'   Stick '+pair(gameKeyboard.padX,gameKeyboard.padZ),
   'Circle '+ready+'   Charge '+Math.round(swordCharge.time*1000)+'ms'+
    (swordCharge.time>=chargeTiming.full?' FULL':swordCharge.time>=chargeTiming.ready?' READY':''),
   move+(targetLocked?' · locked':'')+(swordCharge.queued?' · spin queued':''),
   history.slice().reverse().join('  ')
  ].join('\n');
 }
 return {button,update};
})();
const directorOverlay=(()=>{
 const button=document.createElement('button');
 button.id='toggle-director-overlay';
 button.hidden=true;
 inputTrace.button.after(button);
 const panel=document.createElement('pre');
 panel.id='director-overlay';
 panel.setAttribute('aria-label','Director debug readout');
 panel.hidden=true;
 panel.style.cssText='position:absolute;z-index:22;left:2%;bottom:5%;margin:0;padding:.55em .7em;color:#fff2cc;background:#101510ed;font:600 clamp(11px,1.65cqh,18px)/1.3 monospace;text-align:left;pointer-events:none;white-space:pre-wrap;max-width:62%';
 screenEl.append(panel);
 let enabled=false,lastPaint=-Infinity;
 function sync(){
  button.textContent='Director overlay · '+(enabled?'On':'Off');
  button.setAttribute('aria-pressed',String(enabled));
 }
 button.onclick=()=>{
  enabled=!enabled;
  sync();
  lastInkKey=null;
  lastPaint=-Infinity;
 };
 sync();
 function update(now){
  const d=conductor;
  const inField=phase==='desert'||phase==='regionalInterior'&&(regionalRoom?.annex||regionalRoom?.throughRoad);
  panel.hidden=!enabled||!inField||!d||Boolean(overlay)||Boolean(yardTalk)||fieldPad.settingUp();
  if(panel.hidden||now-lastPaint<160)return;
  lastPaint=now;
  const seconds=n=>Math.ceil(Math.max(0,n))+'s';
  const waiting=d.pendingListen?'Answering the latch':
   d.clock<d.listenUntil?'Listening · '+seconds(d.listenUntil-d.clock):
   'Next decision in '+seconds(d.next-d.clock);
  const active=[d.guest?'watcher nearby':'',d.feint?'feint in progress':''].filter(Boolean);
  const last=d.lastDecision;
  const odds=last&&beats.filter((_,i)=>last.weights[i]>0).map(beat=>
   beat+' '+Math.round(100*last.weights[beats.indexOf(beat)]/last.total)+'%').join('  ');
  const {x,z}=hero.position,habitat=phase==='desert'?frontierHabitatAt(x,z):null;
  const habitatRule=record.terrain?.habitatRules?.[provinceAt(x)+','+provinceAt(z)];
  const recipe=phase==='desert'?frontierRecipeAt(x,z):null;
  panel.textContent=[
   'DIRECTOR · '+d.beat.toUpperCase(),
   waiting+' · recovery '+seconds(d.rest),
   'Pressure '+Math.round(d.pressure*100)+'% · still '+seconds(d.still)+' · travel '+Math.round(d.travel)+' paces',
   active.join(' · '),
   d.lastHabitat?'Last habitat: '+d.lastHabitat.profile+' · '+Math.round(d.lastHabitat.x)+', '+Math.round(d.lastHabitat.z):'',
   habitat?'Surveyed ecology: '+frontierHabitats[habitat.habitat].name+
    (habitatRule>0?' · exposed stands favored':habitatRule<0?' · sheltered margins favored':''):'',
   recipe?'Province rule: '+frontierRecipes[recipe.id].name+' · trail score '+recipe.evidence+
    (recipe.pool?' · freshwater hollow':''):'',
   recipe?'Weather tendency: '+frontierRecipes[recipe.id].weather.name:'',
   last?'Last roll: '+last.previous+' → '+last.next+' · '+last.act:'',
   odds?'Odds at last roll: '+odds:'',
   ...fieldReturnDebug(d),
   watershedDispatchDebug(hero.position),
   throughRoadDebug(d,hero.position)
  ].filter(Boolean).join('\n');
 }
 return {button,update};
})();
$('title-pad-setup').onclick=fieldPad.showSetup;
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
 itemSlotButton.textContent=(fieldPad.usingPad()?fieldPad.cap('map'):'I')+' item · '+selectedItem;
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
mouseMenuButton.onclick=()=>{clearMouseGuardAndHold();fieldPad.showControls()};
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
 fieldPad.keyboardInput();
 if(!overlay&&yardTalk&&event.button===0&&!(/** @type {Element} */ (event.target)).closest('button,dialog')){
  event.preventDefault();turnTalkPage();return;
 }
 if(!fieldMouseActive(event))return;
 if(surveyLook){
  if(event.button===0||event.button===shieldButton()){
   surveyLook=null;keys.clear();event.preventDefault();return;
  }
 }
 if(event.button===0){pressFieldSword('mouse');return}
 if(event.button!==1&&event.button!==2)return;
 event.preventDefault();
 if(event.button===shieldButton()){
  if(mouseOptions.shieldToggle&&keys.has('mouseGuard'))keys.delete('mouseGuard');
  else {keys.add('mouseGuard');tryGlideLanding()}
 }else if(!mouseOptions.lockHold)requestTargetLock();
 else if(!targetLocked){requestTargetLock();mouseOwnsLock=targetLocked}
});
function pressFieldSword(input){
  if(iceFallActive())return;
  if(riding){mountedCut();return}
  if(shieldBash.time<shieldBashTiming.release)return;
  if(swordStowed&&canChargeSword()){
   setSwordStowed(false);
   if(!lockedThrustStance()||!swordInputReach(input))return;
  }
  lateThrustUntil=-Infinity;
  if(canChargeSword()){
   const {x,z}=gameKeyboard.movement(keys);
   trackSpinGesture(x,z);
   if(elapsed<=spinGesture.readyUntil){
    requestSpin(1,spinGesture.direction);resetSpinGesture();return;
   }
   if(!swordCharge.input){
    swordCharge.input=input;swordCharge.time=0;swordCharge.started=performance.now();
    swordCharge.finishCircle=Math.abs(spinGesture.arc)>=Math.PI*.70;
   }
  }
  thrustInput=input;
  pendingThrustReach=swordInputReach(input);
  if(moonwalkTurnaround||moonwalking||(swing&&swordAction.glideCut)){
   pendingCut=false;
   if(!swing&&!guardStep.phase&&!heroToolBusy()&&!benchRest&&!yardTalk)beginSwordCut(0,false,false,true,pendingThrustReach);
   return;
  }
  if(guardStep.phase===1&&(guardStep.kind==='hop'||guardStep.kind==='flip')){
   if(guardStep.duration-guardStep.time<=.10)guardStep.cutOnLanding=true;
  }else{
   const runningFollowup=swing&&swordAction.running&&!swordAction.returnCut&&!swordAction.spin;
   pendingCut=elapsed+Math.max(.31,runningFollowup?swordTiming.recover+.08-swordAction.time:0);
   const neutral=(input!=='pad'||Math.hypot(gameKeyboard.padX,gameKeyboard.padZ)<.43)&&
    !['w','a','s','d','arrowup','arrowleft','arrowdown','arrowright'].some(k=>keys.has(k));
   if((neutral||lockedThrustStance())&&canChargeSword()&&!guardStep.phase&&!pendingThrustReach)
    lateThrustUntil=performance.now()+100;
  }
  return;
}
screenEl.addEventListener('auxclick',event=>{if(event.button===1&&fieldMouseActive(event))event.preventDefault()});
function requestTargetLock(){
 if(riding)return;
 mouseOwnsLock=false;
 if(ferry?.passenger||isPinned())return;
 toggleCombatLock();
 if(targetLocked)surveyLook=null;
}
function releaseMouseButton(button){
 if(button===shieldButton()){
  if(!mouseOptions.shieldToggle)keys.delete('mouseGuard');
 }else if(mouseOwnsLock&&(button===1||button===2)){
  if(targetLocked)releaseCombatLock();mouseOwnsLock=false;
 }
}
window.addEventListener('mouseup',event=>{
 if(event.button===0)releaseSwordCharge('mouse');
 else releaseMouseButton(event.button);
});
window.addEventListener('mousemove',event=>{
 if(!(event.buttons&2))releaseMouseButton(2);
 if(!(event.buttons&4))releaseMouseButton(1);
});
screenEl.addEventListener('pointercancel',()=>{clearMouseGuardAndHold();clearSwordCharge()});
screenEl.addEventListener('contextmenu',event=>{if(fieldMouseActive(event))event.preventDefault()});
function strike(link=false){
 if(heroToolBusy()||benchRest||yardTalk)return;
 // A retreating cut spends the existing glide and commits to normal sword recovery.
 beginSwordCut(moonwalking&&!targetLocked&&!shieldHeld()?locomotion.speed:0,link,false,false,pendingThrustReach);
}
function pause(){
 if(overlay)return;
 showMenu('pause','Paused','Resume','');
 const bindings=[['WASD / arrows','Move'],['Space','Act / roll'],['E','Examine / talk'],['L click','Sword / hold for spin'],[mouseOptions.swap?'M click / F':'R click / F','Shield'],[mouseOptions.swap?'R click / Z':'M click / Z','Target lock'],['X / G','Evade / instant spin'],['Shift','Walk + shield'],['V',window.fieldSurface?'Look / E for loupe':'Look around'],['Guard + E','Shield bash']];
 if(phase==='desert'||phase==='pyramid'){
  bindings[0]=['WASD / arrows','Move'];
  bindings.push(['Q / R','Turn / shield pivot'],['C','Recenter']);
  if(phase==='desert')bindings.push(['M','Field map']);
 }
 const padBindings=fieldPad.usingPad()?[
  ['Stick / D-pad','Move'],[fieldPad.cap('a'),'Act / evade'],
  [fieldPad.cap('b'),'Sword / hold for spin'],[fieldPad.cap('shield'),'Guard'],
  [fieldPad.cap('lock'),'Target lock'],[fieldPad.cap('downC'),'Recenter'],
  [fieldPad.cap('leftC')+' / '+fieldPad.cap('rightC'),'Turn view'],[fieldPad.cap('upC'),window.fieldSurface?'Look / '+fieldPad.cap('a')+' for loupe':'Look around'],
  [fieldPad.cap('map'),equippedItem()],[fieldPad.cap('shield')+' + '+fieldPad.cap('upC'),'Shield bash'],[fieldPad.cap('start'),'Resume']
 ]:bindings;
 for(const [key,action] of riding?horsePauseBindings():padBindings){
  const row=document.createElement('span'),binding=document.createElement('b');
  row.className='binding';binding.textContent=key;row.append(binding,action);$('keys').append(row);
 }
}
window.addEventListener('blur',()=>{gameKeyboard.clear();pendingCut=false;pendingEvade=false;keys.clear();resetOrbit();pause()});
function fieldKeyDown(e){
 if(fieldMixerPanel?.open)return;
 if(!e.code?.startsWith('FieldPad-'))fieldPad.keyboardInput();
 if(fieldPad.settingUp()){
  if(e.key==='Escape'){e.preventDefault();fieldPad.cancelSetup()}
  return;
 }
 if(fieldDateDialog.open)return;
 if(fieldConsole.open){
  if(e.key==='F9'){e.preventDefault();fieldConsole.close()}
  if(e.key==='Enter'&&e.target===consoleInput){
   e.preventDefault();
   consoleOutput.textContent=runFieldCommand(consoleInput.value);
   consoleInput.select();
  }
  return;
 }
 if(e.key==='F9'&&phase==='desert'&&(!overlay||overlay==='pause'||overlay==='winter')){
  e.preventDefault();if(!e.repeat)openFieldConsole();return;
 }
 if(e.key==='F10'&&phase==='desert'&&(!overlay||overlay==='pause'||overlay==='winter')){
  e.preventDefault();
  if(!e.repeat){if(overlay==='winter')play();else showWinterTrainer()}
  return;
 }
 const key=gameKeyboard.edge(e,true);if(key===null)return;
 const k=key.toLowerCase();
 if([' ','arrowup','arrowdown','arrowleft','arrowright','enter'].includes(k))e.preventDefault();
 if(e.repeat)return;
 if(!overlay&&k===' '&&isPinned()){
  hopper.escape+=.25;hopper.pushPulse=1;
  pendingEvade=false;
  if(hopper.escape>=1)springBack(3.4,1.6);
  return;
 }
 if(!overlay&&benchRest&&['e','escape',' ','w','a','s','d','arrowup','arrowdown','arrowleft','arrowright'].includes(k)){
  leaveBrakeBench();if(['e','escape',' '].includes(k)){e.preventDefault();return}
 }
 if(!overlay&&yardTalk){
  if(k==='escape'){e.preventDefault();closeYardTalk()}
  if(['e','enter',' '].includes(k)){e.preventDefault();turnTalkPage()}
  return;
 }
 if(overlay==='intake-photo'){if(['e','escape','enter',' '].includes(k)){e.preventDefault();putAwayPhoto()}return}
 if(overlay==='chart'){
  if(k==='arrowleft'||k==='arrowright'){e.preventDefault();cycleChart(k==='arrowleft'?-1:1)}
  if(k==='arrowup'||k==='arrowdown'){
   e.preventDefault();selectFieldNotebook(k==='arrowdown');
   $(fieldNotebookOpen?'chart-notebook-tab':'chart-map-tab').focus();drawChart();
  }
  if(k==='m'||k==='escape'||(k==='i'&&equippedItem()==='Field map')){e.preventDefault();closeChart()}
  if(k==='enter'){e.preventDefault();const control=/** @type {HTMLElement} */ (document.activeElement);if(control?.tagName==='BUTTON')control.click();else closeChart()}
  return;
 }
 if(overlay==='winter'&&['arrowleft','arrowright'].includes(k)){
  (/** @type {Partial<WinterControl>} */ (document.activeElement)).adjust?.(k==='arrowleft'?-1:1);return;
 }
 if(overlay==='camera'&&document.activeElement===followSensitivity&&(k==='arrowleft'||k==='arrowright')){
  setFollowPercent(followPercent+(k==='arrowleft'?-10:10));
  return;
 }
 if(overlay&&['arrowup','arrowdown'].includes(k)){
  const titleSelect=overlay==='title'&&$('heading').querySelector('img');
  const controls=titleSelect?[...$('level-select').querySelectorAll('button')]:[...$('menu').querySelectorAll('button'),$('sound')];
  const choices=controls.filter(el=>!el.hidden);
  const i=Math.max(0,choices.indexOf(/** @type {HTMLElement} */ (document.activeElement)));
  choices[(i+(k==='arrowup'?-1:1)+choices.length)%choices.length].focus();return;
 }
 if(!overlay&&iceFallActive()&&[' ','e','f','x','g','p'].includes(k))return;
 if(!overlay&&riding){
  if(k==='e'||e.code==='FieldPad-upC'){if(!riding.jump&&!swing)leaveHorse();return}
  if(k===' '){horseJump();return}
  if(k==='f'){
   if(e.code==='FieldPad-shield')keys.add(k);
   else spurHorse();
   return;
  }
  if(['v','z','g','x'].includes(k))return;
  if(k==='i'&&equippedItem()!=='Field map')return;
  if(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright','shift'].includes(k)){keys.add(k);return}
 }
 if(!overlay&&surveyLook){
  if(surveyLook.ford){
   if(['e',' ','v','escape','w','a','s','d','arrowup','arrowdown','arrowleft','arrowright'].includes(k)){
    surveyLook=null;keys.clear();
   }
   return;
  }
  if(window.fieldSurface&&(k==='e'||k===' ')){surveyLook.loupe=!surveyLook.loupe;return}
  if(k==='z'){requestTargetLock();return}
  if(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright','q','r'].includes(k)){keys.add(k);return}
  surveyLook=null;keys.clear();
  if(k!=='escape')return;
 }
 if(!overlay&&k==='v'&&e.code==='FieldPad-upC'&&shieldHeld()){
  beginShieldBash();return;
 }
 if(!overlay&&k==='v'){
  if(!guardStep.phase&&!swing&&!targetLocked&&!benchRest&&!heroToolBusy()&&!isPinned()&&hero.visible){
   surveyLook={yaw:hero.rotation.y,pitch:0};locomotion.speed=0;
   pendingEvade=false;pendingCut=false;gameKeyboard.resetStick();resetOrbit();
  }
  return;
 }
 if(!overlay&&phase==='desert'&&!isPinned()&&k==='m'){openChart();return}
 if(overlay){if(k==='enter'&&document.activeElement===$('sound')){$('sound').click();return}if(k==='enter'&&$('menu').contains(document.activeElement)&&document.activeElement.tagName==='BUTTON'){(/** @type {HTMLElement} */ (document.activeElement)).click();return}if(k==='enter'||((overlay==='pause'||overlay==='mouse'||overlay==='camera'||overlay==='winter'||overlay==='weather')&&k==='escape'))play();return}
 if(k==='escape')return pause();
 if(phase==='desert'&&ferry?.passenger&&(k==='e'||k===' ')){
  leaveDockedFerry();return;
 }
 if(['q','r','c'].includes(k))beginOrbit(k);
 if(k==='g'){
  if(canChargeSword()&&!swordStowed)requestSpin(1,1);
  else if(swordStowed&&canChargeSword())setSwordStowed(false);
  return;
 }
 if(k==='i'){useEquippedItem();return}
 if((k===' '||k==='e')&&targetLocked&&guardTarget?.attention){
  const selected=lockedInteraction();
  if(selected&&!isPinned()&&!heroToolBusy()&&!guardStep.phase)selected.fn();
  return;
 }
 if(action?.horse&&!riding&&(k==='p'||e.code==='FieldPad-a'&&shieldHeld())){
  petHorse(action.horse);return;
 }
 if(k==='e'&&shieldHeld()){beginShieldBash();return}
 if(k===' '&&jumpSwordChord()){e.preventDefault();beginJumpCut();return}
 if((k==='e'||k===' '&&(!action?.horse||e.code==='FieldPad-a'))&&action&&!isPinned()&&!heroToolBusy()&&!guardStep.phase){action.fn();return}
 if(k===' '&&canPutAway()){setSwordStowed(true);pendingEvade=false;return}
 if(k==='w'||k==='arrowup'){
  if(!keyboardForward())
   forwardKeyAt=['a','s','d','arrowleft','arrowdown','arrowright'].some(key=>keys.has(key))?-Infinity:performance.now();
  queueForwardFlipTap();
 }
 if(k==='z'){requestTargetLock();return}
 if(k==='shift'||k==='f')tryGlideLanding();
 if(k==='x'||(k===' '&&!isPinned())){
  if((moonwalkTurnaround&&moonwalkDirectionsOpposed())||(moonwalkSide&&lateralKeysOpposed())||padMoonwalk.state==='center'||padMoonwalk.state==='planted')return;
  const step=guardStep;
  if(step.phase!==1||(step.kind!=='roll'&&step.duration-step.time<=.10)){
   pendingEvade={key:k,pressed:e.timeStamp,short:false,moonwalk:moonwalking,cutUntil:swing?elapsed+.18:0};
   if(moonwalkTurnaround){
    pendingEvade.danceDirection=moonwalkTravel||Math.sign(gameKeyboard.movement(keys).z);
    pendingEvade.danceBearing=moonwalkLine;
    pendingEvade.danceView=moonwalkView;
   }
  }
 }
 keys.add(k);
 if(['a','d','arrowleft','arrowright'].includes(k)&&lateralKeysOpposed())plantLateralMoonwalk();
 if(moonwalkDirectionsOpposed()&&(k==='w'||k==='arrowup'||(moonwalkTurnaround&&(k==='s'||k==='arrowdown'))))
  stopMoonwalkForReverse();
}
function queueForwardFlipTap(){
 if(targetLocked||shieldHeld())return;
  const flip=guardStep.phase===1&&guardStep.kind==='flip'&&guardStep.time<=.125?guardStep:null;
  if(flip?.press&&(flip.moonwalk||(!keys.has('s')&&!keys.has('arrowdown'))))flip.press.forwardTap=true;
  else if(pendingEvade&&pendingEvade.moonwalk)pendingEvade.forwardTap=true;
}
function fieldKeyUp(e){const key=gameKeyboard.edge(e,false);if(key===null)return;const k=key.toLowerCase();keys.delete(k);pivotKeys.delete(k);
 const press=pendingEvade||guardStep.press;
 if(press&&press.key===k&&e.timeStamp-press.pressed<=80)press.short=true;
 const axis=gameKeyboard.movement(keys);
 const lateralEvade=guardStep.phase&&guardStep.moonwalk&&(guardStep.kind==='cartwheel'||guardStep.kind==='hop');
 const sidePlant=lateralKeysOpposed();
 if((k==='s'||k==='arrowdown')&&moonwalking&&!moonwalkSide&&(axis.x||sidePlant)&&!axis.z&&!moonwalkDirectionsOpposed()&&(!guardStep.phase||lateralEvade)&&(!swing||swordAction.glideCut)){
  beginLateralMoonwalk(Math.sign(axis.x)||guardStep.side||1,sidePlant,lateralEvade);
 }
 if(!axis.x&&!axis.z)strideBearing=null}
window.addEventListener('keydown',fieldKeyDown);window.addEventListener('keyup',fieldKeyUp);
function walkTerrainAllows(x,z,waterExit=false){
 if(phase==='lift'&&!liftFloorAllows(x,z))return false;
 if(phase==='intake'&&!intakeFloorAllows(x,z))return false;
 if(phase==='regionalInterior'&&!regionalInteriorFloorAllows(x,z))return false;
 const bounds={pyramid:[8,-8,8],crypt:[4.8,-8.7,8.2]}[phase]||fixture?.bounds[phase];
 if(bounds&&(Math.abs(x)>bounds[0]||z<bounds[1]||z>bounds[2]))return false;
 if(phase==='desert'&&!waterExit&&lakeDistance(x,z)<.74&&!fieldIceAt(x,z).covered)return false;
 if(phase==='pyramid'&&!onStair(x,z))return false;
 return true;
}
function canWalk(x,z,vaultBody=null,waterExit=false,hoofHeight=-Infinity){
 if(!walkTerrainAllows(x,z,waterExit))return false;
 return !obstacles.some(o=>{
 if(o===vaultBody||o.rockSurface||hoofHeight>o.horseJumpTop+.055)return false;
 return bodyContains(o,x,z,.29)
 })
}
function guestWalkSolidsClear(walk,x,z){
 for(const body of obstacles){
  if(body.rockSurface)continue;
  if(body.headgateBlocks){
   if(body.headgateBlocks(x,z,.29,false))return false;
   continue;
  }
  const dx=x-body.x,dz=z-body.z,width=body.w/2+.29,length=body.d/2+.29;
  // The sum of the two padded extents bounds every yaw of the footprint.
  if(Math.abs(dx)>width+length||Math.abs(dz)>width+length)continue;
  const u=Math.abs(dx*body.cos-dz*body.sin),v=Math.abs(dx*body.sin+dz*body.cos);
  const clear=body.roundFootprint?walk('solidEllipse',u/width,v/length):
    walk('solidBox',u,v,width,length);
  if(!clear)return false;
 }
 return true;
}
// Keep a little push-off and plant time, while letting a new direction take effect immediately.
const locomotion={actor:null,speed:0,dx:0,dz:0};
// Mirrors of guest state. Scene changes, mounts, combat and scripted motion
// can hand back a different pose or pace when on-foot walking resumes.
const guestWalkPose={actor:null,x:0,z:0,yaw:0,speed:0,originX:0,originZ:0,originYaw:0};
function syncGuestWalk(walk,p,speed){
 const pose=guestWalkPose,yaw=hero.rotation.y;
 // Keep the fixed-point guest in range throughout the procedural desert.
 const rebase=Math.abs(p.x-pose.originX)>2048||Math.abs(p.z-pose.originZ)>2048||
   Math.abs(yaw-pose.originYaw)>16384;
 if(!rebase&&pose.actor===hero&&pose.x===p.x&&pose.z===p.z&&pose.yaw===yaw&&pose.speed===speed)return;
 if(rebase){
  pose.originX=Math.trunc(p.x);pose.originZ=Math.trunc(p.z);pose.originYaw=Math.trunc(yaw);
 }
 walk('seed',p.x-pose.originX,p.z-pose.originZ,yaw-pose.originYaw,speed);
 pose.actor=hero;pose.x=p.x;pose.z=p.z;pose.yaw=yaw;pose.speed=speed;
}
function walkAxisClear(walk,p,x,z,axis){
 if(!walk)return canWalk(x,z)&&fieldActorStepClear(p,x,z,.28);
 return walkTerrainAllows(x,z)&&guestWalkSolidsClear(walk,x,z)&&
   guestWalkActorStepClear(walk,p,x,z,axis);
}
function stepHero(dt,x,z,running,cornerSpeed=1,holdFacing=false){
 const m=locomotion,p=hero.position,input=Math.hypot(x,z);
 if(m.actor!==hero){m.actor=hero;m.speed=0;m.dx=m.dz=0}
 if(isPinned()||(phase==='desert'&&ferry?.passenger)){m.speed=0;return}
 if(iceFallActive()){moveIceFall(dt);return}
 if(riding)return steerHorse(dt,x,z);
 if(heroToolBusy()||benchRest){m.speed=0;return}
 if(!swing&&swordCharge.time>=.18&&!guardStep.phase){m.speed=0;return}
 const guard=guarding();
 if(stepCombatMovement(dt,m,x,z))return;
 const walk=window.fieldKernels?.walk;
 const gearStowed=swordStowed&&rig.shieldCarry===1;
 const runSpeed=(phase==='desert'?10:7)*(gearStowed?1.06:1);
 const footing=phase==='desert'?winterFooting(p.x,p.z):null;
 const ice=Math.max(footing?.ice??0,footing?.rockSlip??0),mud=footing?.mud??0,loss=Math.max(ice,mud*.66),priorX=m.dx,priorZ=m.dz;
 const top=moonwalking?(manualGlide.active?manualGlide.speed:2.8):guard?2.2:(targetLocked||holdFacing)?4.1:running?runSpeed:5;
 if(input){
  x/=input;z/=input;
  if(manualGlide.launch){
   m.speed=manualGlide.launch;m.dx=x;m.dz=z;manualGlide.launch=0;
  }
  if(loss<.22&&m.dx*x+m.dz*z<-.35)m.speed=Math.min(m.speed,3.6);
  const angle=Math.atan2(-x,-z),turn=arcDelta(angle,hero.rotation.y);
  if(!guard&&!targetLocked&&!holdFacing&&!moonwalking){
   const limit=(running?19:24)*dt;
   if(walk){
    syncGuestWalk(walk,p,m.speed);
    hero.rotation.y=guestWalkPose.yaw=guestWalkPose.originYaw+walk('turn',turn,limit);
   }else hero.rotation.y+=Math.sign(turn)*Math.min(Math.abs(turn),limit);
   m.dx=-Math.sin(hero.rotation.y);m.dz=-Math.cos(hero.rotation.y);
   if(loss<.22&&Math.abs(arcDelta(angle,hero.rotation.y))>Math.PI/2){m.speed=0;return}
  }else{m.dx=x;m.dz=z}
 }
 if(loss>.06&&m.speed>0&&input){
  const grip=1-Math.exp(-dt*(footing?.sheet?10-7.8*ice:mud>.1?12-7*mud:15-12*ice));
  m.dx=THREE.MathUtils.lerp(priorX,m.dx,grip);
  m.dz=THREE.MathUtils.lerp(priorZ,m.dz,grip);
 }
 if(guard||holdFacing)m.speed=Math.min(m.speed,holdFacing&&!input?0:top);
 const water=phase==='desert'?fieldLiquidAt(p.x,p.z):null;
 const wading=water?blendAt(water.depth,.09,.54):0;
 const drag=(footing?1-.30*footing.snow-.11*footing.wet-.26*mud:1)*(1-.42*wading);
 const goal=Math.min(1,input)*top*cornerSpeed*drag,old=m.speed,delta=goal-old;
 if(phase==='desert'){
  const alignment=input?(priorX*x+priorZ*z):1;
  const turning=input?blendAt(1-alignment,.09,.75):0;
  const braking=blendAt(old-goal,1.2,7);
  if(testIceBalance(dt,footing,turning,braking,priorX*z-priorZ*x,guard||!running&&old<5.2))return;
 }
  // Mud shears sideways, but suction adds resistance when the stride ends.
 const longitudinal=mud>.08?(goal<old?1+.28*mud:1-.42*mud):
  footing?.sheet&&goal<old?1-.86*ice:1-.78*ice;
 const tractionTime=dt*longitudinal;
 const rollingOut=guardStep.kind==='roll'&&guardStep.phase===2&&input&&!guard&&m.speed>goal;
 let stride;
 if(walk){
  syncGuestWalk(walk,p,old);
  [m.speed,stride]=walk('pace',goal,tractionTime,dt,!!rollingOut);
  guestWalkPose.speed=m.speed;
 }else{
  m.speed=rollingOut?Math.max(goal,old-22*dt):window.fieldKernels?.accelerate(old,goal,tractionTime)??
   (old+Math.sign(delta)*Math.min(Math.abs(delta),tractionTime*(delta>0?(old<5?40:27):80)));
  stride=(old+m.speed)*.5*dt;
 }
 if(phase==='desert'&&stride>0){
  const windPace=fieldWindPace(fieldWindAt(p.x,p.z),m.dx,m.dz,guard);
  stride*=frontierSitePace(p)*frontierTravelPace(p)*windPace;
 }
 if(targetLocked&&guardTarget){
  // Stop forward travel at contact without suppressing the sideways part of a diagonal.
  const dx=guardTarget.x-p.x,dz=guardTarget.z-p.z,range=Math.hypot(dx,dz);
  if(moonwalkSide&&input&&stride>0&&range>.18){
   // Walk the arc in collision-sized pieces so repeated laps keep their radius.
   const start=Math.atan2(-dx,-dz),turn=moonwalkSide*stride/range;
   const steps=Math.ceil(stride/.12);
   for(let i=1;i<=steps;i++){
    const angle=start+turn*i/steps;
    const cx=guardTarget.x+range*Math.sin(angle),cz=guardTarget.z+range*Math.cos(angle);
    if(!canWalk(cx,cz)||!fieldActorStepClear(p,cx,cz,.28)){m.speed=0;break}
    p.x=cx;p.z=cz;
    moonwalkLine=angle;m.dx=moonwalkSide*Math.cos(angle);m.dz=-moonwalkSide*Math.sin(angle);
   }
   return;
  }
  if(range>.001&&stride>0){
   const nx=dx/range,nz=dz/range;
   const excess=Math.max(0,m.dx*nx+m.dz*nz-Math.max(0,range-.68)/stride);
   if(excess){
    if(moonwalkTurnaround||moonwalkSide)stride=Math.max(0,range-.68)/(m.dx*nx+m.dz*nz);
    else {m.dx-=nx*excess;m.dz-=nz*excess}
   }
  }
 }
 const currentGain=guard?.12:.24;
 const currentTime=water?.speed>0?wading*Math.min(currentGain,.85/water.speed)*dt:0;
 const moveX=m.dx*stride+(water?.flowX??0)*currentTime;
 const moveZ=m.dz*stride+(water?.flowZ??0)*currentTime;
 const distance=currentTime?Math.hypot(moveX,moveZ):stride;
 if(!distance)return;
 const count=Math.ceil(distance/.24);
 const stepX=moveX/count,stepZ=moveZ/count;
 for(let i=0;i<count;i++){
  const oldX=p.x,oldZ=p.z;
  if(stepX){
   const cx=walk?guestWalkPose.originX+walk('probe',0,stepX):p.x+stepX;
   if(walkAxisClear(walk,p,cx,p.z,0)){
    p.x=walk?(guestWalkPose.x=guestWalkPose.originX+walk('accept',0)):cx;
   }
  }
  if(stepZ){
   const cz=walk?guestWalkPose.originZ+walk('probe',1,stepZ):p.z+stepZ;
   if(walkAxisClear(walk,p,p.x,cz,1)){
    p.z=walk?(guestWalkPose.z=guestWalkPose.originZ+walk('accept',1)):cz;
   }
  }
  if(footing?.rock&&testRockEdgeFall(footing,oldX,oldZ,p,m.speed,guard||!running&&old<5.2))return;
 }
}
function lateralKeysOpposed(){
 return (keys.has('a')||keys.has('arrowleft'))&&(keys.has('d')||keys.has('arrowright'));
}
function plantLateralMoonwalk(){
 const step=guardStep;
 if(!moonwalkSide){
  if(!step.phase||!step.moonwalk||(step.kind!=='cartwheel'&&step.kind!=='hop'))return;
  moonwalkSide=step.side;moonwalkLine=step.lateralBearing;moonwalkView=visibleCameraBearing();
  moonwalkTurnaround=false;recenterYaw=null;moonwalkYawLag=0;
 }
 moonwalkSideReversal=true;gameKeyboard.resetStick();locomotion.speed=0;
}
function beginLateralMoonwalk(side,planted,lateralEvade=false){
 moonwalkSide=side;moonwalkSideReversal=planted;
 if(lateralEvade)moonwalkLine=guardStep.lateralBearing;
 else if(!targetLocked||!moonwalkTurnaround)moonwalkLine=hero.rotation.y;
 moonwalkView=visibleCameraBearing();
 moonwalkTurnaround=false;recenterYaw=null;moonwalkYawLag=0;gameKeyboard.stickZ=0;
}
function moonwalkDirectionsOpposed(){
 return (keys.has('w')||keys.has('arrowup'))&&(keys.has('s')||keys.has('arrowdown'));
}
function stopMoonwalkForReverse(){
 const recoveringDance=guardStep.phase===2&&guardStep.danceDirection;
 if(!(moonwalking||shieldBackwalk||shieldHeld()||targetLocked)||isPinned()||heroToolBusy()||benchRest||ferry?.passenger||(guardStep.phase&&!recoveringDance)||swing)return;
 if(!moonwalkTurnaround){
  const bearing=targetLocked&&guardTarget?lockedMovementBearing():hero.rotation.y;
  const reverseSpeed=locomotion.speed*(locomotion.dx*Math.sin(bearing)+locomotion.dz*Math.cos(bearing));
  if(reverseSpeed<1.0)return;
  moonwalkLine=Math.atan2(locomotion.dx,locomotion.dz);
  moonwalkView=visibleCameraBearing();
  moonwalkTurnaround=true;
  recenterYaw=null;moonwalkYawLag=0;
 }
 if(targetLocked&&guardTarget)moonwalkLine=lockedMovementBearing();
 moonwalkTravel=0;locomotion.speed=0;gameKeyboard.stickZ=0;
}
const padMoonwalk={axis:null,state:null,until:0,dwell:0,guard:false,z:0};
const manualGlide={active:false,armedFor:0,lean:0,time:0,speed:2.8,carry:0,carryDirection:0,carryUntil:0,launch:0,scuff:0};
function resetPadMoonwalk(){
 Object.assign(padMoonwalk,{axis:null,state:null,guard:false,z:0});
 Object.assign(manualGlide,{active:false,armedFor:0,lean:0,carry:0,launch:0,scuff:0});
}
function updatePadMoonwalk(dt,direction){
 const pad=gameKeyboard.controllerMotion(direction),g=padMoonwalk;
 if(!pad||surveyLook||swing||guardStep.phase||isPinned()||heroToolBusy()||benchRest||ferry?.passenger){
  resetPadMoonwalk();return;
 }
 const guard=shieldHeld(),neutral=Math.hypot(pad.x,pad.z)<=.17;
 if(!guard&&!g.guard&&moonwalking&&!moonwalkSide&&!moonwalkTurnaround&&
    g.z>.37&&Math.abs(pad.z)<=.17&&Math.abs(pad.x)>.56)beginLateralMoonwalk(Math.sign(pad.x),false);
 if(!guard){
  g.axis=null;g.state=null;
 }else if(!g.guard&&moonwalking&&(moonwalkSide||moonwalkTurnaround||g.z>.37)){
  g.axis=moonwalkSide?'x':'z';g.state='approach';g.until=elapsed+.24;
 }
 g.z=pad.z;g.guard=guard;
 if(!g.axis)return;
 if(g.state==='travel'){
  if(!(g.axis==='x'?moonwalkSide:moonwalkTurnaround)){g.axis=null;g.state=null;return}
  if(!neutral)return;
  g.state='approach';g.until=elapsed+.24;
 }
 if(g.state==='approach'){
  if(elapsed>g.until){g.axis=null;g.state=null;return}
  if(!neutral)return;
  manualGlide.carry=0;
  if(g.axis==='z'&&manualGlide.active&&Math.abs(manualGlide.lean)<.44){
   manualGlide.carry=locomotion.speed;
   manualGlide.carryDirection=moonwalkTurnaround?moonwalkTravel:1;
   manualGlide.carryUntil=elapsed+.40;
  }
  // Enter the existing planted stance before the ordinary zero-input exit.
  if(g.axis==='x')plantLateralMoonwalk();
  else stopMoonwalkForReverse();
  if(!(g.axis==='x'?moonwalkSide:moonwalkTurnaround)){g.axis=null;g.state=null;return}
  g.state='center';g.dwell=0;
 }
 if(g.state==='center'){
  if(neutral){
   g.dwell+=dt;
   if(g.dwell>=.075)g.state='planted';
  }else{
   if(g.axis==='x'){moonwalkSide=0;moonwalkSideReversal=false}
   else moonwalkTurnaround=false;
   g.axis=null;g.state=null;
  }
  return;
 }
 if(g.state==='planted'&&Math.abs(pad[g.axis])>=.42){
  g.state='travel';
  if(g.axis==='z'&&gameKeyboard.padActive&&pad.z*manualGlide.carryDirection<=-.65&&
     elapsed<=manualGlide.carryUntil&&manualGlide.carry>3.1){
   manualGlide.active=true;manualGlide.lean*=.42;manualGlide.time=0;
   manualGlide.launch=manualGlide.carry*.90;
  }
  manualGlide.carry=0;
 }
}
function balanceMoonwalk(dt,x,z){
 const glide=manualGlide;
 glide.scuff*=Math.exp(-dt*11);
 if(!moonwalking||moonwalkSide||guardStep.phase||swing||surveyLook||
    !gameKeyboard.padActive||Math.abs(z)<.43){
  glide.active=false;glide.armedFor=0;glide.launch=0;return;
 }
 if(!glide.active){
  // Ease into the regular glide first, then push through the rest of the stick.
  if(z>=.48&&z<=.79&&Math.abs(x)<.35)glide.armedFor+=dt;
  else if(z>=.88&&glide.armedFor>=.10){
   glide.active=true;glide.lean=.16;glide.time=0;glide.armedFor=0;
  }else if(z<.48||Math.abs(x)>=.35)glide.armedFor=0;
 }
 if(!glide.active)return;
 glide.time+=dt;
 const drift=.40*Math.cos(glide.time*2.15)+.19*Math.sin(glide.time*4.27);
 glide.lean+=dt*(glide.lean*.87+drift+x*2.25);
 glide.speed=5.3-1.35*Math.abs(glide.lean)-1.2*Math.max(0,Math.abs(x)-.3);
 if(Math.abs(glide.lean)<1)return;
 glide.active=false;glide.scuff=Math.sign(glide.lean);
 locomotion.speed=Math.min(locomotion.speed,2.8);
 if(audio)playFoley('heel',audio.currentTime,133,.29);
}
function move(dt){
 tickSwordCharge(dt);
 if(performance.now()<=lateThrustUntil){
  const reach=swordInputReach(thrustInput);
  if(reach===1.05||(reach&&lockedThrustStance())){
   if(pendingCut)pendingThrustReach=reach;
   else if(swing&&swordAction.time<swordTiming.ready&&!swordAction.hit&&!swordAction.blocked&&
           !swordAction.spin&&!swordAction.jump&&!swordAction.sliding&&!swordAction.glideCut)
    setSwordReach(reach);
   lateThrustUntil=-Infinity;
  }
 }
 if(pendingCut){
  if(elapsed>pendingCut)pendingCut=false;
  else if(!swing){pendingCut=false;strike()}
  else if(!swordAction.spin&&!swordAction.returnCut&&!swordAction.jump&&!swordAction.sliding&&!swordAction.blocked&&!swordAction.hold&&
          swordAction.time>=swordTiming.recover+.012){
   pendingCut=false;strike(true);
  }
 }
 let {x,z}=gameKeyboard.movement(keys);
 followIdleHeading(dt,x,z);
 if(!riding)updatePadMoonwalk(dt,{x,z});
 const padPlant=padMoonwalk.state==='center'||padMoonwalk.state==='planted';
 if(padPlant){x=0;z=0}
 if(canChargeSword()&&!guardStep.phase){
  // A thumb can finish the last quadrant just after the sword button goes down.
  if(!swordCharge.input||swordCharge.finishCircle&&swordCharge.time<.16){
   trackSpinGesture(x,z);
   if(swordCharge.input&&elapsed<=spinGesture.readyUntil){
    clearSwordCharge();requestSpin(1,spinGesture.direction);resetSpinGesture();
   }
  }
 }
 if(surveyLook){
  if(isPinned()||targetLocked)surveyLook=null;
  else{
   if(!surveyLook.ford){
    surveyLook.yaw+=dt*1.8*(Number(keys.has('q'))-Number(keys.has('r'))-x);
    surveyLook.pitch=THREE.MathUtils.clamp(surveyLook.pitch-z*dt*1.25,-1.10,1.10);
   }else if(x||z){surveyLook=null;keys.clear()}
   x=0;z=0;
  }
 }
 const holdFacing=moonwalkDirectionsOpposed()||padPlant&&padMoonwalk.axis==='z';
 if(holdFacing&&moonwalkTurnaround&&moonwalkTravel&&guardStep.phase===2&&guardStep.danceDirection)
  stopMoonwalkForReverse();
 const couldMoonwalk=!shieldHeld()&&!targetLocked&&!isPinned()&&!heroToolBusy()&&!benchRest&&!ferry?.passenger;
 // Once the glide has its line, the movement keys alone sustain it.
 const ordinarySwing=swing&&!swordAction.glideCut;
 const keepsReverse=!isPinned()&&!heroToolBusy()&&!benchRest&&!ferry?.passenger;
 if(moonwalkSide){
  const planted=moonwalkSideReversal&&(lateralKeysOpposed()||padPlant&&padMoonwalk.axis==='x');
  if((!x&&!planted)||(!moonwalkSideReversal&&(Math.sign(x)!==moonwalkSide||z))||holdFacing||!keepsReverse||(!targetLocked&&shieldHeld()&&padMoonwalk.axis!=='x')||ordinarySwing||surveyLook){
   moonwalkSide=0;moonwalkSideReversal=false;
  }else{
   z=0;gameKeyboard.stickZ=0;
   if(planted){gameKeyboard.stickX=0;locomotion.speed=0}
   else moonwalkSide=Math.sign(x);
  }
 }
 if(moonwalkTurnaround){
  const direction=Math.sign(z);
  if(!keepsReverse||(!holdFacing&&(!direction||(moonwalkTravel&&direction!==moonwalkTravel)))){
   moonwalkTurnaround=false;
   if(!z)locomotion.speed=0;
  }else if(!holdFacing)moonwalkTravel=direction;
 }
 const moonEvade=guardStep.phase!==0&&guardStep.moonwalk;
 const keepGlide=moonwalking&&(!guardStep.phase||moonEvade);
 const backwalk=!riding&&z>0&&(!x||moonwalking||gameKeyboard.padActive&&Math.abs(x)<z*.28)&&!targetLocked&&!ordinarySwing&&(keepGlide||(!pendingEvade&&!guardStep.phase))&&!isPinned()&&!heroToolBusy()&&!benchRest&&!ferry?.passenger;
 if(moonwalkTurnaround||moonwalkSide)moonwalking=true;
 else if((!backwalk&&!moonEvade)||(!couldMoonwalk&&!padMoonwalk.axis))moonwalking=false;
 else if(shieldBackwalk||moonEvade)moonwalking=true;
 shieldBackwalk=backwalk&&guarding();
 updateCombatFacing(dt);
 balanceMoonwalk(dt,x,z);
 if(!surveyLook)advanceOrbit(dt,x,z);
 const p=hero.position;
 const running=!keys.has('shift')&&!guarding()&&!isPinned();
 const oldX=p.x,oldZ=p.z;
 let cornerSpeed=1;
 if(riding){
  if(!gameKeyboard.padActive){
   // Ramp the reins independently so diagonals keep full forward speed.
   gameKeyboard.travel(x,z,dt,5);
   x=x?gameKeyboard.stickX:0;
   z=z?gameKeyboard.stickZ:0;
  }
 }else{
  let heading=targetLocked?lockedMovementBearing():(guarding()||holdFacing||moonwalking)?hero.rotation.y:movementBearing(x,z);
  if(guarding()||holdFacing)strideBearing=null;
  const steerRun=z<0&&!gameKeyboard.padActive&&!moonwalkTurnaround&&fieldSteering()&&!targetLocked&&!shieldHeld()&&(!swing||(swordAction.running&&!swordAction.blocked&&!swordAction.spin))&&(!guardStep.phase||guardStep.kind==='roll');
  if(pendingEvade&&pendingEvade.cutUntil&&elapsed>pendingEvade.cutUntil)pendingEvade=false;
  if(pendingEvade&&swing&&!swordAction.jump&&!swordAction.blocked&&!swordAction.hold&&swordAction.time>=swordTiming.recover+.054){
   swing=0;sweptWorld=null;pendingCut=false;
  }
  if(pendingEvade&&!swing&&guardStep.phase!==1){
   const chained=(guardStep.phase===2&&guardStep.kind!=='roll')||guardStep.phase===3;
   if(chained)guardStep.phase=0;
   if(!guardStep.phase){
    const press=pendingEvade;pendingEvade=false;
    const side=gameKeyboard.padActive&&Math.abs(x)<Math.abs(z)*.38?0:x;
    beginEvade(steerRun&&!press.moonwalk?0:side,z,heading,holdFacing,press);
   }
  }
  const lateralKey=x;
  if(moonwalkTurnaround){x=0;gameKeyboard.stickX=0}
  if(holdFacing)gameKeyboard.stickZ=0;
  if(!x&&!z)gameKeyboard.resetStick();
  ({x,z}=gameKeyboard.travel(x,z,dt,moonwalking?4:8));
  // A small thumb offset on a forward run would otherwise accumulate on every camera update.
  if(gameKeyboard.padActive&&z<0&&fieldSteering()&&running&&!shieldHeld()&&!targetLocked&&
     !moonwalking&&!holdFacing&&!surveyLook&&!guardStep.phase&&!swing){
   const angle=Math.atan2(x,-z),release=blendAt(Math.abs(angle),Math.PI/28,Math.PI/10);
   if(release<1){
    const magnitude=Math.hypot(x,z),steering=angle*release;
    x=Math.sin(steering)*magnitude;z=-Math.cos(steering)*magnitude;
   }
  }
  if(!moonwalking)moonwalkYawLag=0;
  if(moonwalkSide){
   if(targetLocked&&guardTarget)moonwalkLine=lockedMovementBearing();
   heading=moonwalkLine;z=0;
  }else if(moonwalkTurnaround){
   heading=moonwalkLine;
  }else if(moonwalking&&guardStep.phase!==1){
   // Steer the retreat with the rear of the hero leading the turn.
   const stick=gameKeyboard.stickX;
   const steering=manualGlide.active?Math.sign(stick)*Math.max(0,Math.abs(stick)-.27):stick;
   const steer=steering*(.55+.45*Math.abs(steering));
   z=gameKeyboard.stickZ;
   const yawStep=steer*z*.85*dt;
   heading+=yawStep;
   followMoonwalkTurn(yawStep,dt);
   hero.rotation.y=heading;
   x=.12*steer;
  }
  if(steerRun){
   // Preserve fine onset, but a released key cannot add another degree of steering.
   const lateral=Math.sign(gameKeyboard.stickX)===Math.sign(lateralKey)?gameKeyboard.stickX:0;
   const turnWeight=guardStep.phase===1?blendAt(guardStep.time/guardStep.duration,.42,.92):1;
   const yawStep=-lateral*1.4*dt*turnWeight;
   heading+=yawStep;
   cornerSpeed=1-.24*Math.abs(lateral);
   if(followHeading&&guardStep.phase!==1&&!keys.has('q')&&!keys.has('r')&&recenterYaw===null){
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
 if(phase==='desert')tickHorseKickRecovery();
 tickHeroWetness(dt);
 stepHero(dt,x,z,running,cornerSpeed,holdFacing);
 if(!riding)followPadHeading(dt,x,z,holdFacing);
 if(phase==='intake')tickIntake(dt);
 if(phase==='lift')tickLiftHouse(dt);
 if(phase==='regionalInterior'){
  tickRegionalInterior(dt);
  if(phase!=='regionalInterior')return;
 }
 hero.position.y=phase==='intake'?intakeWalkingHeight(p.x,p.z):phase==='lift'?liftFloorHeight(p.x,p.z):0;advanceCombat(dt);
 const distance=Math.hypot(p.x-oldX,p.z-oldZ);
 animateHero(dt,riding?0:distance,running);
 if(phase==='desert'){
  if(tryStepThroughRoad(p,oldX,oldZ))return;
  tickFieldIceLoad(p,dt);
  updatePassage(dt,oldX,oldZ);tickAqueductRoute(oldX,oldZ);updateBasin(dt);
 }
 applyHeroTool(dt);poseBenchRest(dt);
 if(phase==='desert'){
  tickFieldHorses(dt,distance);
  tickFieldHitchRopes();
  if(riding?.transfer)poseSaddleTransfer(riding,dt);
  poseHeroWind(dt);
  poseIceFall();
  poseHorsePetting();
 }
 resolveSwordContact();
 if(phase==='desert'){
  updateInlandRoad(dt);tickQuarry(dt);tickSettlements(dt);updateFreightKitchen(dt);tickFreightSurvey(dt);chartCartRuts(p,dt);tickYardTalk(dt);
  tickDirector(dt,oldX,oldZ);tickFreightMemory(dt,oldX,oldZ);updateHopper(dt);tickFieldEnemies(dt);
  paintFieldIce(p);
  stepAtSill(dt,!riding&&!ferry?.passenger&&(p.x!==oldX||p.z!==oldZ));
  brushGrass(dt,oldX,oldZ);cutGrass(dt);
 }
 if(phase==='pyramid')updateStair();
 fixture?.tick(dt);
 updateInteractionHint(p);
}
function updateInteractionHint(p){
 const previous=action,pad=fieldPad.usingPad();
 let hint='';action=null;
 if(surveyLook?.ford){
  hint='Space · Lower the sight';
 }else if(phase==='desert'&&ferry?.passenger){
  hint=ferry.moving?'Ashore at the next landing':'Space · Step ashore';
 }else if(phase==='desert'&&riding){
  hint=riding.jump||riding.transfer?'':riding.pacing?'Matching cart':
   locomotion.speed<.2?(pad?fieldPad.cap('upC')+' · Dismount':'E · Dismount'):'';
 }else if(benchRest){
  hint='Space · Stand up';
 }else if(targetLocked&&guardTarget?.attention){
  action=lockedInteraction();hint=action?friendlyLabel(action):'';
 }else{
  const forwardX=-Math.sin(hero.rotation.y),forwardZ=-Math.cos(hero.rotation.y);
  // A slight preference for the previous target keeps near-ties stable while walking.
  const score=(dx,dz,d,selected)=>{
   const alignment=(dx*forwardX+dz*forwardZ)/Math.max(d,.2);
   return d+1.25*(1-alignment)-(selected ? .35 : 0);
  };
  let best=Infinity;
  for(const t of targets){
   const dx=t.x-p.x,dz=t.z-p.z,d=Math.hypot(dx,dz);
   if(d>=t.r)continue;
   const rank=score(dx,dz,d,t===previous);
   if(rank>=best)continue;
   const label=typeof t.label==='function'?t.label():t.label;
   if(label&&(!t.attention||friendlySight(t))){action=t;hint=label;best=rank}
  }
  const hitch=phase==='desert'&&fieldHitchInteraction(p,best);
  if(hitch){action=hitch;hint=hitch.label}
  const horse=!hitch&&phase==='desert'&&nearbyHorse(p,(h,dx,dz,d)=>score(dx,dz,d,h===previous?.horse),best);
  if(horse){
   action={horse,fn:()=>mountHorse(horse)};
   const permission=horsePermission(horse),pat=pad?fieldPad.cap('shield')+'+'+fieldPad.cap('a'):'P';
   hint=permission==='settle'?'Stand quietly':permission==='young'?pat+' · Pet the foal':horse.abandonedSaddle?(pad?'Space':'E')+' · Mount the riderless horse   '+pat+' · Pet':
    (pad?'Space':'E')+' · '+(permission==='owned'?horse.traits.owner+'’s horse':'Mount')+'   '+pat+' · Pet';
  }
  const danger=phase==='desert'&&(combatHint()||fieldEnemyHint());
  if(danger){hint=danger;action=null}
  else if(!hint)hint=(phase==='regionalInterior'?regionalEncounterHint():phase==='lift'?liftCreatureHint():'')||fixture?.hint()||'';
 }
 if(!riding&&!action?.horse)hint=hint.replaceAll('E ·','Space ·');
 if(fieldPad.usingPad()){
  const caps={Space:'a',Click:'b',Z:'lock',F:'shield'};
  hint=hint.replace(/\b(Space|Click|Z|F)(?= ·)/g,key=>fieldPad.cap(caps[key]))
   .replaceAll('Q / R ·',fieldPad.cap('leftC')+' / '+fieldPad.cap('rightC')+' ·');
 }
 $('hint').textContent=hint;$('hint').hidden=!hint;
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
 const b=titleSkiff=group(-4.8,0,2.8,shore);b.rotation.y=1.04;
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
window.addEventListener('resize',resize);resize();titleLanding();fixture?.title();
function frame(now){
 fieldPad.poll();
 requestAnimationFrame(frame);const dt=THREE.MathUtils.clamp((now-last)/1000,0,.05);last=now;
 if(!overlay||overlay==='title')elapsed+=dt;
 if(overlay==='intake-photo')updateFerry(dt);
 if(!overlay&&!fieldPad.settingUp()){advanceFieldTime(dt);move(dt);messageTime-=dt;if(messageTime<=0)$('notice').textContent=''}
 updateBorderCaption();
 inputTrace.update(now);
 directorOverlay.update(now);
 if(phase==='title'){
 titleSkiff.position.y=.035*Math.sin(elapsed*.71);titleSkiff.rotation.z=.015*Math.sin(elapsed*.84);
 titleWater.uniforms.time.value=elapsed;
 camera.position.set(-.85+.55*Math.sin(elapsed*.08),2.60,13.5);camera.lookAt(0,1.15,-3.1);
 }else if(surveyLook){
 const {yaw,pitch,ford}=surveyLook,p=hero.position;
 const eye=ford?.plate.eye??{x:p.x,y:p.y+1.55,z:p.z};
 camera.position.set(eye.x,eye.y,eye.z);
 camera.lookAt(eye.x-Math.sin(yaw)*Math.cos(pitch),eye.y+Math.sin(pitch),eye.z-Math.cos(yaw)*Math.cos(pitch));
 if(phase==='desert'){camera.updateMatrixWorld();evaluationFrame(dt)}
 }else if(phase==='lift'){liftCamera(dt);
 }else if(phase==='intake'){intakeCamera();
 }else if(phase==='regionalInterior'){regionalInteriorCamera(dt);
 }else if(phase==='desert'){fieldView(dt);camera.updateMatrixWorld();evaluationFrame(dt);
 }else if(phase==='pyramid'){
 const p=hero.position, d=7;
 camera.position.set(p.x+Math.sin(viewAngle)*d,p.y+4.5,p.z+Math.cos(viewAngle)*d);
 camera.lookAt(p.x-Math.sin(viewAngle)*3,p.y+1.35,p.z-Math.cos(viewAngle)*3);

 }else if(!fixture?.cameraView()){
 const p=hero.position;
 camera.position.set(p.x*.89,8.4,p.z+6.8);camera.lookAt(p.x*.91,.95,p.z-3.2);
 }
 if(moonwalkSide&&!targetLocked&&phase!=='desert'){
  camera.rotateOnWorldAxis(camera.up,arcDelta(moonwalkView,visibleCameraBearing()));
 }
 if(phase==='desert')facePoolFlames();
 flames.forEach((f,i)=>{f.material=flameFrames[(Math.floor(elapsed*8)+i)%4]});
 if(audio&&!pauseMenuOpen()){
 updateQuarryTrolleySounds();
 updateMusic();
 let gain=0;if(!overlay&&soundOn){
 gain=fixture?.moan()||0;
 if(phase==='pyramid')gain=.043;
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
 ;(/** @type {HTMLElement} */ ($('dial').firstElementChild)).style.transform='rotate('+(-bearing)+'rad)';
 }
 if(surveyLook){
  const visible=hero.visible;hero.visible=false;
  try{presentCartridge(now)}finally{hero.visible=visible}
 }else presentCartridge(now);
}
function startHeadgatePlaytest(){
 loadBasin();
 record.liftCrank=true;
 inventory=record.items.slice();
 overlay='';$('menu').hidden=true;$('hud').hidden=false;
 const spawn=quarryRailPoint(43.4,-4.55),gate=quarryRailPoint(42,-6);
 desert(false,spawn);
 viewAngle=Math.atan2(spawn.x-gate.x,spawn.z-gate.z);
 if(hero)hero.rotation.y=viewAngle;
}
if(document.documentElement.dataset.headgatePlaytest==='true')startHeadgatePlaytest();
requestAnimationFrame(frame);


