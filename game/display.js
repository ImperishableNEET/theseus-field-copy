'use strict';
// Fictional display profile. Keep low-bit output in display space so dim rooms retain detail.
const cartridgeBuffer=new THREE.WebGLRenderTarget(1,1,{minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter});
const sparePicture=cartridgeBuffer.clone();
let currentPicture=cartridgeBuffer,previousActor=null,previousYaw=0,previousTime=0;
const previousView=new THREE.Quaternion(),previousPosition=new THREE.Vector3();
const displayScene=new THREE.Scene(),displayCamera=new THREE.Camera();
const screenInk=document.createElement('canvas'),inkContext=screenInk.getContext('2d');
const inkTexture=new THREE.CanvasTexture(screenInk);
inkTexture.generateMipmaps=false;inkTexture.minFilter=inkTexture.magFilter=THREE.LinearFilter;
inkTexture.colorSpace=THREE.SRGBColorSpace;
const screenIcons=new Image();
screenIcons.src='data:image/png;base64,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';
let lastInkKey=null,freezeActor=null,inkRevision=0;
const cappedFrameRate=60,presentationPeriod=1000/cappedFrameRate;
let uncapPicture=false,nextPicture=null,showRateSwitch=false;
try{uncapPicture=localStorage.getItem('mio-free-refresh')==='1'}catch{}
const formatKey='theseus-picture-format';
let widePicture=false,frameBounds;
try{widePicture=localStorage.getItem(formatKey)==='wide'}catch{}
const formatButton=document.createElement('button');
formatButton.type='button';formatButton.id='picture-format';formatButton.hidden=true;
document.getElementById('level-select').after(formatButton);
const temperatureUnitKey='theseus-temperature-unit';
let temperatureUnit='C';
try{if(localStorage.getItem(temperatureUnitKey)==='F')temperatureUnit='F'}catch{}
const temperatureButton=document.createElement('button');
temperatureButton.type='button';temperatureButton.id='temperature-unit';temperatureButton.hidden=true;
formatButton.after(temperatureButton);
function syncTemperatureUnit(){
 temperatureButton.textContent='Temperature · '+(temperatureUnit==='F'?'Fahrenheit':'Celsius');
}
temperatureButton.onclick=()=>{
 temperatureUnit=temperatureUnit==='C'?'F':'C';
 try{localStorage.setItem(temperatureUnitKey,temperatureUnit)}catch{}
 syncTemperatureUnit();
};
syncTemperatureUnit();
let followHeading=true;
try{followHeading=localStorage.getItem('theseus-camera-follow')!=='off'}catch{}
const cameraButton=document.createElement('button');
cameraButton.type='button';cameraButton.hidden=true;temperatureButton.after(cameraButton);
const followSensitivityKey='theseus-pad-follow-percent';
let followPercent=100;
try{
 const saved=Number(localStorage.getItem(followSensitivityKey));
 if(Number.isInteger(saved)&&saved>=40&&saved<=180&&saved%10===0)followPercent=saved;
}catch{}
const cameraSettings=document.createElement('button');
cameraSettings.type='button';cameraSettings.textContent='Camera settings';cameraSettings.hidden=true;
cameraButton.before(cameraSettings);
cameraSettings.onclick=()=>{showMenu('camera','Camera settings','Back','');followSensitivity.focus()};
function setFollowPercent(value){
 followPercent=Math.max(40,Math.min(180,value));
 try{localStorage.setItem(followSensitivityKey,String(followPercent))}catch{}
 syncCameraFollow();
 lastInkKey=null;
}
const followSensitivity=document.createElement('button');
followSensitivity.type='button';
followSensitivity.hidden=true;
followSensitivity.setAttribute('role','slider');
followSensitivity.setAttribute('aria-label','Camera follow sensitivity');
followSensitivity.setAttribute('aria-valuemin','40');
followSensitivity.setAttribute('aria-valuemax','180');
followSensitivity.onclick=event=>{
 if(!event.detail)return;
 const row=followSensitivity.getBoundingClientRect();
 setFollowPercent(followPercent+(event.clientX<row.left+row.width/2?-10:10));
};
const resetFollowSensitivity=document.createElement('button');
resetFollowSensitivity.type='button';
resetFollowSensitivity.hidden=true;
resetFollowSensitivity.textContent='Restore default sensitivity';
resetFollowSensitivity.onclick=()=>{setFollowPercent(100);followSensitivity.focus()};
const idleRecenterKey='theseus-idle-recenter';
let idleRecenter=true;
try{idleRecenter=localStorage.getItem(idleRecenterKey)!=='off'}catch{}
const idleRecenterButton=document.createElement('button');
idleRecenterButton.type='button';
idleRecenterButton.hidden=true;
idleRecenterButton.onclick=()=>{
 idleRecenter=!idleRecenter;
 idleCameraTime=0;
 try{localStorage.setItem(idleRecenterKey,idleRecenter?'on':'off')}catch{}
 syncCameraFollow();
};
cameraButton.after(followSensitivity,resetFollowSensitivity,idleRecenterButton);
function syncCameraFollow(){
 idleRecenterButton.textContent='Idle recenter · '+(idleRecenter?'On':'Off');
 idleRecenterButton.setAttribute('aria-pressed',String(idleRecenter));
 followSensitivity.textContent='‹  Follow sensitivity · '+followPercent+'%  ›';
 followSensitivity.setAttribute('aria-valuenow',String(followPercent));
 followSensitivity.setAttribute('aria-valuetext',followPercent+'%');
 cameraButton.textContent='Camera follow · '+(followHeading?'On':'Off');
 cameraButton.setAttribute('aria-pressed',String(followHeading));
}
cameraButton.onclick=()=>{
 followHeading=!followHeading;resetOrbit();syncCameraFollow();
 try{localStorage.setItem('theseus-camera-follow',followHeading?'on':'off')}catch{}
};
syncCameraFollow();
function syncPictureFormat(){
 document.documentElement.classList.toggle('wide-picture',widePicture);
 formatButton.textContent='Screen format · '+(widePicture?'Widescreen':'4:3');
}
syncPictureFormat();
formatButton.onclick=()=>{
 widePicture=!widePicture;
 try{localStorage.setItem(formatKey,widePicture?'wide':'4:3')}catch{}
 syncPictureFormat();resize();
};
// DOM controls and text ranges report window coordinates; the ink plane starts at the picture edge.
function screenRect(node){
 const b=node.getBoundingClientRect();
 return new DOMRect(b.x-frameBounds.x,b.y-frameBounds.y,b.width,b.height);
}
const rateButton=document.createElement('button');
rateButton.id='picture-rate';rateButton.type='button';rateButton.hidden=true;
document.getElementById('wander').after(rateButton);
function syncRateSwitch(){
 rateButton.hidden=!showRateSwitch||(overlay!=='title'&&overlay!=='pause');
 rateButton.textContent=uncapPicture?'Frame rate · Free':'Frame rate · '+cappedFrameRate;
 rateButton.setAttribute('aria-pressed',String(uncapPicture));
 rateButton.setAttribute('aria-label','Uncap frame rate');
}
function togglePictureRate(){
 uncapPicture=!uncapPicture;nextPicture=null;
 try{localStorage.setItem('mio-free-refresh',uncapPicture?'1':'0')}catch{}
 syncRateSwitch();
}
rateButton.onclick=togglePictureRate;
window.addEventListener('keydown',e=>{
 if(e.key!=='F8'||(overlay!=='title'&&overlay!=='pause'))return;
 e.preventDefault();e.stopImmediatePropagation();
 if(e.repeat)return;
 showRateSwitch=true;togglePictureRate();rateButton.focus();
});
function presentCartridge(now){
 if(!uncapPicture){
  if(nextPicture===null)nextPicture=now;
  // Carry the remainder across refreshes, including on 60 and 144 Hz displays.
  if(now+.5<nextPicture)return;
  nextPicture+=presentationPeriod*(1+Math.floor((now+.5-nextPicture)/presentationPeriod));
 }
 drawCartridge();
}
document.fonts.addEventListener('loadingdone',()=>inkRevision++);
screenIcons.onload=()=>inkRevision++;
function updateScreenInk(){
 const w=frameBounds.width,h=frameBounds.height;
 const key=[w,h,overlay,inkRevision,hudPlaneKey(),menuPlaneKey()].join('|');
 if(key===lastInkKey)return;
 // Typeset inside the active 4:3 television image, including on wide monitors.
 const fine=Boolean(overlay||yardTalk);
 const rows=fine?480:360,active=Math.min(w,h*4/3),left=(w-active)*.5;
 const height=Math.min(h,rows),width=Math.max(1,Math.round(active*height/h));
 if(screenInk.width!==width||screenInk.height!==height){inkTexture.dispose();screenInk.width=width;screenInk.height=height}
 displayMaterial.uniforms.beamRows.value=Math.min(h,240);
 displayMaterial.uniforms.inkSpan.value=active/w;
 displayMaterial.uniforms.titleMatte.value=overlay==='title'?1:0;
 inkContext.setTransform(width/active,0,0,height/h,-left*width/active,0);inkContext.clearRect(left,0,active,h);
 if(overlay==='intake-photo')paintIntakePhoto(inkContext,w,h);
 else {paintMenuPlane(inkContext,w,h);paintHudPlane(inkContext,w,h)}
 inkTexture.needsUpdate=true;lastInkKey=key;
}
const displayMaterial=new THREE.ShaderMaterial({
 uniforms:{rgb555:{value:window.fieldKernels?1:0},beamRows:{value:240},inkSpan:{value:1},titleMatte:{value:0},ink:{value:inkTexture},inPause:{value:0},wash:{value:0},frame:{value:cartridgeBuffer.texture},past:{value:sparePicture.texture},trail:{value:0},width:{value:640},rows:{value:360},outputRows:{value:720}},depthTest:false,depthWrite:false,
 vertexShader:'varying vec2 pixelUV; void main(){pixelUV=uv;gl_Position=vec4(position.xy,0.,1.);}',
 fragmentShader:`uniform sampler2D frame,past,ink;uniform float rgb555,trail,inPause,wash,inkSpan,titleMatte;uniform float width,rows,outputRows,beamRows;varying vec2 pixelUV;
 float bayer2(vec2 p){p=mod(p,2.);return p.x*2.+p.y*3.-4.*p.x*p.y;}
 void main(){
 vec2 grid=vec2(width,rows);
 vec2 texel=pixelUV*grid-.5;
 vec2 blend=smoothstep(vec2(.18,.26),vec2(.82,.74),fract(texel));
 vec2 tap=(floor(texel)+blend+.5)/grid;
 vec3 c=texture2D(frame,tap).rgb;
 if(trail>0.)c=mix(c,texture2D(past,tap).rgb,trail);
 float grey=dot(c,vec3(.25,.60,.15));
 c=mix(c,mix(c,grey*vec3(1.05,.96,.78),.59),inPause);
 c=mix(c,vec3(.67,.57,.40),wash);
 float inkX=(pixelUV.x-.5)/inkSpan+.5;
 vec4 letters=texture2D(ink,vec2(clamp(inkX,0.,1.),pixelUV.y));
 if(titleMatte>.5&&(inkX<0.||inkX>1.))letters=vec4(.003,.004,.007,1.);
 c=mix(c,letters.rgb,letters.a);
 c=mix(12.92*c,1.055*pow(max(c,vec3(0.)),vec3(1./2.4))-.055,step(vec3(.0031308),c));
 float t=(4.*bayer2(floor(pixelUV*grid))+bayer2(floor(pixelUV*grid/2.))+.5)/16.;
 vec3 color=mix(c,floor(clamp(c,0.,1.)*63.+t)/63.,.22);
 if(rgb555>.5)color=floor(clamp(c,0.,1.)*31.+.5)/31.;
 float luminance=dot(c,vec3(.2126,.7152,.0722));
 float trough=.5+.5*cos(6.2831853*pixelUV.y*beamRows);
 float resolved=smoothstep(1.45,2.8,outputRows/beamRows);
 // Bright phosphor broadens the beam. Fade the gaps before the output aliases.
 float beam=1.-resolved*mix(.14,.045,luminance)*trough*trough;
 gl_FragColor=vec4(color*beam,1.);
 }`
});
cartridgeBuffer.texture.colorSpace=THREE.SRGBColorSpace;
sparePicture.texture.colorSpace=THREE.SRGBColorSpace;
// The target stores sRGB. Sampling decodes it back to linear before the DAC pass.
displayScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2,2),displayMaterial));

const fieldScrollRows=new Int16Array(240);
const fieldScrollDirection=new THREE.Vector3(),fieldScrollPoint=new THREE.Vector3();
const fieldScrollReduced=window.matchMedia('(prefers-reduced-motion: reduce)');
let fieldScrollActive=false,aqueductFlashAt=-Infinity;

function fieldScrollBand(first,last,strength,time,wavelength){
 const start=Math.max(2,Math.ceil(first)),end=Math.min(238,Math.floor(last));
 if(end-start<9||strength<.5)return;
 for(let y=start;y<end;y++){
  const edge=Math.min(1,(y-start)/8,(end-y)/8);
  const wave=.77*Math.sin(y*wavelength-time)+.23*Math.sin(y*wavelength*.53+time*.68);
  fieldScrollRows[y]=Math.round(strength*edge*wave);
 }
}
function fieldScrollRow(x,y,z){
 return (1-fieldScrollPoint.set(x,y,z).project(camera).y)*120;
}
function uploadFieldScroll(){
 if(!window.fieldLineScroll)return;
 fieldScrollRows.fill(0);
 if(phase==='desert'&&!overlay&&!yardTalk&&!surveyLook&&!fieldScrollReduced.matches){
  const age=elapsed-aqueductFlashAt;
  if(age>=0&&age<.32){
   const retreat=age/.32,center=95+retreat*49;
   fieldScrollBand(center-32,center+32,3*(1-retreat)**1.5,elapsed*16,.25);
  }else{
   camera.getWorldDirection(fieldScrollDirection);
   const {x,z}=camera.position,d=fieldScrollDirection;
   const flat=Math.hypot(d.x,d.z);
   if(flat>.45&&ferry?.passenger&&ferry.moving){
    const rows=[];
    for(const range of [7,11,17,24,36,48]){
     const px=x+d.x*range/flat,pz=z+d.z*range/flat;
     if(lakeDistance(px,pz)<.95)rows.push(fieldScrollRow(px,.47,pz));
    }
    if(rows.length>=2)fieldScrollBand(Math.min(...rows)+2,Math.max(...rows)-1,1.65,elapsed*4.6,.22);
   }else if(flat>.68&&!ferry?.passenger){
    const p=hero.position,biome=groundBiome(p.x,p.z);
    if((biome==='sand'||biome==='dune'||biome==='badland')&&lakeDistance(p.x,p.z)>1.38){
     const minute=Math.floor(record.fieldMinutes),solar=Math.sin((minute%1440-360)*Math.PI/720);
     const weather=fieldWeatherAt(p.x,p.z,minute);
     const dry=1-blendAt(districtRain(p.x,p.z),.06,.31);
     const strength=1.8*blendAt(solar,.45,.96)*blendAt(weather.temperature+9*solar,15,32)*dry;
     if(strength>=.5){
      const groundRow=range=>{
       const px=x+d.x*range/flat,pz=z+d.z*range/flat;
       return fieldScrollRow(px,sandHeight(px,pz)+.18,pz);
      };
      const a=groundRow(26),b=groundRow(76);
      fieldScrollBand(Math.min(a,b)-3,Math.max(a,b)+9,strength,elapsed*3.9,.34);
     }
    }
   }
  }
 }
 const active=fieldScrollRows.some(offset=>offset!==0);
 if(active||fieldScrollActive)window.fieldLineScroll(active?fieldScrollRows:null);
 fieldScrollActive=active;
}

function fieldGroundMist(p,atmosphere){
 if(phase!=='desert'||!atmosphere?.visibility)return null;
 const {mist,steam}=atmosphere.visibility;
 const amount=Math.min(1,mist+.42*steam);
 if(amount<.12)return null;
 const wind=atmosphere.mistWind;
 const drift=fieldScrollReduced.matches?0:Math.sin(elapsed*.11)*Math.min(3,wind?.speed??0);
 const dx=(wind?.x??0)*drift,dz=(wind?.z??0)*drift;
 const height=.75+1.03*amount;
 const volume=(x,y,z,across,along,yaw,density)=>({
  x:x+dx,y:y+height*.60,z:z+dz,across,along,height,yaw,density
 });
 const density=amount*.103;
 if(lakeside){
  const center=lakeside.center,range=Math.hypot(p.x-center.x,p.z-center.z);
  const mass=1-blendAt(range,42,80);
  if(mass>.02)return {redistribute:.021*mist*mass,volumes:[
   volume(center.x,.48,center.z,24,30,lakeside.frame.rotation.y,density*mass)
  ]};
 }
 const tile=loadedTiles.get(Math.floor(p.x/tileSize+.5)+','+Math.floor(p.z/tileSize+.5));
 let nearest=null;
 for(const route of tile?.weirRoutes??[]){
  const d=Math.max(route.start+2,Math.min(route.end-2,(p.z-route.site.z)*route.direction));
  const point=weirPoint(route,d),range=Math.hypot(p.x-point.x,p.z-point.z);
  if(range<43&&(!nearest||range<nearest.range))nearest={route,d,range};
 }
 if(!nearest)return null;
 const {route,d,range}=nearest,mass=1-blendAt(range,17,43),volumes=[];
 const center=Math.round(d/20)*20;
 for(const at of [center-20,center,center+20]){
  if(at<=route.start||at>=route.end)continue;
  const point=weirPoint(route,at),level=streamSurface(route,at);
  if(level-sandHeight(point.x,point.z)>.02)
   volumes.push(volume(point.x,level,point.z,point.halfWidth+7,18,point.yaw,density*.76*mass));
 }
 return volumes.length?{redistribute:.012*mist*mass,volumes}:null;
}

function drawCartridge(){
 updatePictureMode();
 const fordSight=surveyLook?.ford;
 if(fordSight){
  const {width,height}=frameBounds,{offset}=fordSight.plate;
  const view=camera.view,offsetX=width*offset[0],offsetY=height*offset[1];
  if(!view?.enabled||view.width!==width||view.height!==height||view.offsetX!==offsetX||view.offsetY!==offsetY)
   camera.setViewOffset(width,height,offsetX,offsetY,width,height);
 }else if(camera.view?.enabled)camera.clearViewOffset();
 const farLandmarks=updateFarLandmarks();
 updateScreenInk();
 const frozen=overlay==='pause'||overlay==='chart';
 if(window.fieldSurface){
  const relief=fieldReliefFrame();
  const far=relief?212:180;
  if(camera.far!==far){camera.far=far;camera.updateProjectionMatrix()}
  uploadFieldScroll();
  const flash=document.getElementById('wash').getAnimations()[0];
  const wash=flash?Number((/** @type {KeyframeEffect} */ (flash.effect)).getKeyframes()[0].opacity)*(1-(flash.effect.getComputedTiming().progress??1)):0;
  const atmosphere=world?.userData.atmosphere;
  window.fieldSurface.picture(scene,camera,THREE,screenInk,{
   surfacePass:quarryWaterSpans,phase,overlay,widePicture,lakeHorizon,revision:lastInkKey,wash,elapsed,actor:hero,relief,
   farLandmarks,surveyLoupe:!overlay&&Boolean(surveyLook?.loupe),
   fieldSky:atmosphere?.uniforms,groundMist:fieldGroundMist(hero?.position,atmosphere),
   frameWidth:frameBounds.width,frameHeight:frameBounds.height
  });
  document.documentElement.classList.add('signal-ready');return;
 }
 // The station renderer returned above. Only WebGL renders these targets.
 const webgl=/** @type {THREE.WebGLRenderer} */ (renderer);
 const uniforms=displayMaterial.uniforms;
 uniforms.trail.value=0;
 if(!frozen||freezeActor!==hero){
  const old=currentPicture;
  currentPicture=old===cartridgeBuffer?sparePicture:cartridgeBuffer;
  const field=phase==='desert'&&!overlay&&!evaluationLand?.activeSight;
  const dt=elapsed-previousTime;
  if(field&&hero===previousActor&&dt>0&&dt<.085&&previousPosition.distanceTo(camera.position)<1.4){
   const pan=previousView.angleTo(camera.quaternion),turn=Math.abs(arcDelta(hero.rotation.y,previousYaw));
   if(pan<.25&&turn<.8){
    const motion=Math.max(pan/dt,turn/dt*.23);
    uniforms.trail.value=.105*THREE.MathUtils.smoothstep(motion,.9,2.7);
   }
  }
  previousActor=field?hero:null;previousYaw=hero?.rotation.y||0;previousTime=elapsed;
  previousView.copy(camera.quaternion);previousPosition.copy(camera.position);
  uniforms.frame.value=currentPicture.texture;uniforms.past.value=old.texture;
  webgl.setRenderTarget(currentPicture);webgl.render(scene,camera);
 }
 freezeActor=frozen?hero:null;
 displayMaterial.uniforms.inPause.value=frozen?1:0;
 const flash=document.getElementById('wash').getAnimations()[0];
 displayMaterial.uniforms.wash.value=flash?Number((/** @type {KeyframeEffect} */ (flash.effect)).getKeyframes()[0].opacity)*(1-(flash.effect.getComputedTiming().progress??1)):0;
 webgl.setRenderTarget(null);webgl.render(displayScene,displayCamera);
 if(!document.documentElement.classList.contains('signal-ready'))document.documentElement.classList.add('signal-ready');
}
let flameFrames;
function wickFrames(){
 if(!flameFrames)flameFrames=Array.from({length:4},(_,f)=>{
 const c=document.createElement('canvas');c.width=16;c.height=24;const ctx=c.getContext('2d');
 for(let y=1;y<23;y++){
 const t=(y-1)/21,width=Math.sin(Math.PI*Math.pow(t,1.7))*(4.3+f*.19)+.29;
 const mid=7.5+Math.sin(t*7+f*1.57)*(1-t)*2.5;
 for(let x=1;x<15;x++){const r=Math.abs(x-mid)/width;if(r>1)continue;
 ctx.fillStyle=r>.78?'#bd502b':t>.47&&r<.42?'#fff0a2':r<.71?'#ffb74b':'#e57a35';ctx.fillRect(x,y,1,1);
 }}
 const tex=new THREE.CanvasTexture(c);tex.magFilter=THREE.NearestFilter;tex.colorSpace=THREE.SRGBColorSpace;
 return new THREE.SpriteMaterial({map:tex,transparent:true,alphaTest:.45,depthWrite:false});
 });
 return flameFrames;
}
function flameSprite(){
 const f=new THREE.Sprite(wickFrames()[0]);f.scale.set(.73,1.12,1);return f;
}

// Axial flipbooks stand upright on the wick as the camera circles the pool.
let poolFlameFrames,poolGlintMaterial;
function poolFlame(){
 poolFlameFrames??=wickFrames().map(frame=>new THREE.MeshBasicMaterial({
  map:frame.map,side:THREE.DoubleSide,alphaTest:.45
 }));
 const card=geo('wick card',()=>new THREE.PlaneGeometry(.79,1.04).translate(0,.52,0));
 return new THREE.Mesh(card,poolFlameFrames[0]);
}
let wickSmokeWorld,wickSmokeMesh;
function paintWickSmoke(sources){
 if(wickSmokeWorld!==world){wickSmokeWorld=world;wickSmokeMesh=null}
 if(!sources.length){if(wickSmokeMesh)wickSmokeMesh.visible=false;return}
 if(!wickSmokeMesh){
  const g=new THREE.BufferGeometry();
  for(const [name,size] of /** @type {[string, number][]} */ ([['position',3],['color',4]]))
   g.setAttribute(name,new THREE.BufferAttribute(new Float32Array(18*3*size),size).setUsage(THREE.DynamicDrawUsage));
  wickSmokeMesh=new THREE.Mesh(g,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,transparent:true,depthWrite:false}));
  wickSmokeMesh.frustumCulled=false;wickSmokeMesh.renderOrder=3;world.add(wickSmokeMesh);
 }
 const g=wickSmokeMesh.geometry,{position,color}=g.attributes,m=camera.matrixWorld.elements;
 let n=0;
 for(const source of sources.slice(0,6))for(let i=0;i<3;i++){
  const t=(elapsed*.65+i/3+source.x*.023+Math.abs(source.z)*.013)%1,age=t<0?t+1:t;
  const spread=.13+.36*age,drift=age*age*.25*(source.wind.speed+.6*source.wind.gust);
  const x=source.x+drift*source.wind.x,y=source.y+.8+age*(1.9+.4*source.wind.shelter),z=source.z+drift*source.wind.z;
  const alpha=.24*Math.sin(age*Math.PI)*(1-.43*age)*(source.smoke??1);
  for(const [left,up] of [[-1,-.5],[1,-.5],[.16,1]]){
   position.setXYZ(n,x+spread*(m[0]*left+m[4]*up),y+spread*(m[1]*left+m[5]*up),z+spread*(m[2]*left+m[6]*up));
   color.setXYZW(n++,.39,.38,.34,alpha);
  }
 }
 g.setDrawRange(0,n);position.needsUpdate=color.needsUpdate=true;wickSmokeMesh.visible=true;
}
function facePoolFlames(){
 const sources=[];
 for(const tile of loadedTiles.values()){
  const lamps=tile.parts?.lamps;if(!lamps)continue;
  const site=tile.site;
  if(Math.hypot(camera.position.x-site.x,camera.position.z-site.z)>camera.far+8)continue;
  const c=Math.cos(site.angle),s=Math.sin(site.angle);
  for(let i=0;i<lamps.length;i++){
   const lamp=lamps[i],glint=tile.parts.glints[i];
   glint.visible=lamp.visible;if(!lamp.visible)continue;
   glint.scale.x=.78+.29*Math.sin(elapsed*5+i*2);
   glint.rotation.y=Math.atan2(camera.position.x-site.x,camera.position.z-site.z)-site.angle;
   const x=site.x+site.scale*(lamp.position.x*c+lamp.position.z*s);
   const z=site.z+site.scale*(lamp.position.z*c-lamp.position.x*s);
   const face=Math.atan2(camera.position.x-x,camera.position.z-z);
   const wind=fieldWindAt(x,z),air=wind.speed+wind.gust;
   const range=Math.hypot(x-camera.position.x,z-camera.position.z);
   if(range<46)sources.push({x,y:tile.parts.g.position.y+lamp.position.y*site.scale,z,range,wind});
   const bend=blendAt(air,.6,16)*(.8+.2*Math.sin(elapsed*11+i*1.7));
   const across=wind.x*Math.cos(face)-wind.z*Math.sin(face);
   lamp.rotation.set(0,face-site.angle,-.69*across*bend,'YXZ');
   lamp.scale.set(1+.16*bend,1-.32*bend,1);
   lamp.material=poolFlameFrames[(Math.floor(elapsed*(7+i%3+.48*Math.min(air,16)))+i)%4];
  }
 }
 const camp=frontierCampFireSource();
 if(camp)sources.push(camp);
 sources.sort((a,b)=>a.range-b.range);
 world.userData.wickSmokeSources=sources;
 paintWickSmoke(sources);
}
