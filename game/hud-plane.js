'use strict';
const hudNode=id=>document.getElementById(id);
// Sample the final area after movement has resolved overlapping site and biome labels.
const borderCaption={candidate:'',name:'',since:0,entered:-Infinity,exit:null,ink:0};
function updateBorderCaption(){
 if(overlay)return;
 const node=hudNode('area'),name=node.textContent,c=borderCaption;
 if(name!==c.candidate){c.candidate=name;c.since=elapsed}
 const stable=elapsed-c.since>=.14;
 if(name===c.name)c.exit=null;
 if(stable&&name!==c.name&&c.exit===null)c.exit={at:elapsed,ink:c.ink};
 let strength=Math.max(0,Math.min(1,(elapsed-c.entered)/.085,(3.6-(elapsed-c.entered))/.85));
 if(c.exit){
  strength=Math.min(strength,c.exit.ink/16*Math.max(0,1-(elapsed-c.exit.at)/.18));
  if(strength<=0&&stable){
   c.name=name;c.entered=elapsed;c.exit=null;strength=0;
  }
 }
 c.ink=c.name?Math.round(strength*16):0;
 const opacity=String(name===c.name?c.ink/16:0);
 if(node.style.opacity!==opacity)node.style.opacity=opacity;
}
function hudBearing(){
 const e=camera.matrix.elements;
 return Math.round(Math.atan2(e[8],e[10])*72/(Math.PI*2));
}
function fieldClockMinute(){
 return Number.isFinite(record?.fieldMinutes)&&phase!=='title'?Math.floor(record.fieldMinutes):null;
}
let hudWeatherSource,hudWeatherUnit,hudWeatherTick,hudWeatherKey,hudWeatherBearing,hudWeatherText,hudWeatherDamp;
function formatFieldTemperature(degrees){
 const value=Math.round(temperatureUnit==='F'?degrees*9/5+32:degrees);
 return String(value).replace('-','−')+'°'+temperatureUnit;
}
function fieldHudWeather(minute){
 if(minute===null||phase!=='desert'||!hero)return null;
 const reading=fieldWeatherAt(hero.position.x,hero.position.z,minute);
 const tick=Math.floor(record.fieldMinutes*3),override=winterTrainer.wind;
 const bearing=Math.round(hero.rotation.y*12),damp=Math.round((record.heroWetness??0)*50);
 if(reading===hudWeatherSource&&temperatureUnit===hudWeatherUnit&&tick===hudWeatherTick&&override===hudWeatherKey&&bearing===hudWeatherBearing&&damp===hudWeatherDamp)return hudWeatherText;
 hudWeatherSource=reading;hudWeatherUnit=temperatureUnit;hudWeatherTick=tick;hudWeatherKey=override;hudWeatherBearing=bearing;hudWeatherDamp=damp;
 const {temperature}=reading,wind=fieldWindAt(hero.position.x,hero.position.z);
 const feels=fieldFeelsLike(hero.position,reading,wind);
 const air=formatFieldTemperature(temperature);
 return hudWeatherText=Math.abs(feels-temperature)>=2?air+'   Feels '+formatFieldTemperature(feels):air;
}
let hudBiomeProbe=null;
function fieldHudBiome(){
 if(!showFieldBiome||phase!=='desert'||!hero)return '';
 const {x,z}=hero.position,cellX=Math.floor(x/2),cellZ=Math.floor(z/2);
 if(hudBiomeProbe?.world===world&&hudBiomeProbe.x===cellX&&hudBiomeProbe.z===cellZ)return hudBiomeProbe.label;
 const kind=groundBiome(x,z);
 const name=frontierCatalog[kind]?.name??districtNames[kind]??'Salt basin';
 const label='Biome · '+name.replace(/^The /i,'');
 hudBiomeProbe={world,x:cellX,z:cellZ,label};
 return label;
}
function paintFieldClock(ctx,w,h,minute,weather,biome){
 if(minute===null)return;
 const date=fieldDateAt(minute),active=Math.min(w,h*4/3),line=Math.min(h/240,active/240);
 const x=Math.round((w+active)*.5-active*.055),left=x-94*line;
 ctx.save();ctx.textAlign='left';ctx.textBaseline='middle';
 ctx.font=(9*line)+'px Register, sans-serif';
 hudInk(ctx,date.label.toUpperCase(),left,18*line,'#f6e8c4');
 ctx.textAlign='right';
 hudInk(ctx,fieldClockTime(minute),x,18*line,'#f6e8c4');
 if(weather){
  ctx.font=(7.75*line)+'px Register, sans-serif';
  hudInk(ctx,weather,x,29*line,'#f3e3bc');
 }
 if(biome){
  ctx.font=(7.75*line)+'px Register, sans-serif';
  hudInk(ctx,biome,x,39*line,'#dbcaa3',112*line);
 }
 ctx.restore();
}
function hudPlaneKey(){
 // Paused and chart frames never draw the field instruments.
 if(overlay==='chart')return 'chart';
 if(!hudNode('menu').hidden){
  const sound=hudNode('sound');
  return 'menu|'+soundOn+'|'+sound.matches(':hover,:focus-visible');
 }
 if(hudNode('hud').hidden)return 'hidden';
 const sense=hudNode('compass'),hint=hudNode('hint'),minute=fieldClockMinute();
 return [innerWidth,innerHeight,horseGaugeState(),document.fonts.status,fieldConditionKey(),minute,fieldHudWeather(minute),fieldHudBiome(),yardTalk?.id,yardTalk?.index,yardTalk?.visible,
  borderCaption.ink,borderCaption.ink?borderCaption.name:'',hudNode('slots').textContent,sense.hidden?'':hudBearing(),
  hint.hidden?'':hint.textContent,hudNode('notice').textContent,surveyLook?.ford?.key,
  typeof screenIcons!=='undefined'&&screenIcons.complete].join('|');
}
// All measurements stay in CSS pixels. The caller supplies the transform into cartridge scanlines.
function hudType(ctx,node,family){
 const size=parseFloat(getComputedStyle(node).fontSize);
 ctx.font=size+'px '+family+', '+(family==='Survey'?'serif':'sans-serif');
 return size;
}
function hudInk(ctx,text,x,y,color,maxWidth){
 // The edge travels with the typeset ink at either cartridge resolution.
 const scale=ctx.getTransform();
 ctx.fillStyle='#28251c';ctx.fillText(text,x+.75/scale.a,y+1/scale.d,maxWidth);
 ctx.fillStyle=color;ctx.fillText(text,x,y,maxWidth);
}
function hudCaption(ctx,node,centered,maxWidth,family='Survey',value=node.textContent.trim()){
 const r=screenRect(node);if(!value||!r.width)return;
 const size=hudType(ctx,node,family),lines=[''];
 for(const word of value.split(/\s+/)){
  const last=lines.length-1,next=lines[last]?lines[last]+' '+word:word;
  if(lines[last]&&ctx.measureText(next).width>maxWidth)lines.push(word);else lines[last]=next;
 }
 ctx.textAlign=centered?'center':'left';ctx.textBaseline='middle';
 const x=centered?r.left+r.width/2:r.left,mid=r.top+r.height/2,height=size*1.2;
 lines.forEach((line,i)=>hudInk(ctx,line,x,mid+(i-(lines.length-1)/2)*height,'#f6e8c4'));
}
function hudCompass(ctx,node){
 const rect=screenRect(node),r=Math.min(rect.width,rect.height)/2;
 if(!r)return;
 const tick=hudBearing(),degrees=(-tick*5+360)%360;
 const cardinal=['N','NE','E','SE','S','SW','W','NW'][Math.round(degrees/45)%8];
 ctx.save();ctx.translate(rect.left+rect.width/2,rect.top+rect.height/2);
 // Enamel pocket dial, scaled in instrument units so the rim survives at 240 lines.
 ctx.scale(r/12,r/12);
 function disc(radius,color){ctx.fillStyle=color;ctx.beginPath();ctx.arc(0,0,radius,0,Math.PI*2);ctx.fill()}
 disc(11.9,'#302920');disc(10.8,'#b48448');disc(9.2,'#38372e');disc(8.3,'#eee2b5');
 ctx.beginPath();ctx.arc(0,0,10.2,Math.PI*.93,Math.PI*1.78);ctx.lineWidth=1.1;ctx.strokeStyle='#ffe5a0';ctx.stroke();
 ctx.rotate(tick*Math.PI/36);
 for(let i=0;i<4;i++){ctx.fillStyle='#655f48';ctx.fillRect(-.55,-8.3,1.1,1.65);ctx.rotate(Math.PI/2)}
 function needle(y,light,shade){
  ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(-2.7,0);ctx.lineTo(0,1);ctx.fillStyle=light;ctx.fill();
  ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(2.7,0);ctx.lineTo(0,1);ctx.fillStyle=shade;ctx.fill();
 }
 needle(6.8,'#596455','#39483f');needle(-8,'#ec7148','#a94434');disc(1.25,'#564130');
 ctx.restore();
 ctx.save();ctx.textAlign='center';ctx.textBaseline='middle';
 ctx.font=(r*.72)+'px Register, sans-serif';
 hudInk(ctx,String(degrees).padStart(3,'0')+'° '+cardinal,
  rect.left+rect.width/2,rect.bottom+r*.55,'#e8d49e');
 ctx.restore();
}
function paintActionLine(ctx,node,w){
 const r=screenRect(node),size=hudType(ctx,node,'Survey');
 const commands=node.textContent.trim().split(/\s{2,}/);
 const rows=commands.map(line=>{
  const match=line.match(/^((?:Hold )?(?:[A-Z]|Space|Click|Q \/ R|START|C-\w+(?: \/ C-\w+)?|D-pad \w+)) · (.+)$/);
  return match?{key:match[1],text:match[2]}:{text:line.replace(/ · /g,'  ·  ')};
 });
 const lineHeight=size*1.43;
 rows.forEach(({key,text},i)=>{
  const y=Math.round(r.top+r.height/2+(i-(rows.length-1)/2)*lineHeight);
  // Small brass input stamp beside a hand-set, variable-width verb.
  ctx.font=(size*.73)+'px Register, sans-serif';
  const stamp=key?Math.ceil(ctx.measureText(key).width)+size*.65:0;
  ctx.font='italic '+size+'px Survey, serif';
  const width=Math.min(ctx.measureText(text).width,Math.min(w,frameBounds.height*4/3)*.88-stamp),gap=key?size*.36:0;
  const left=Math.round((w-width-gap-stamp)*.5);
  ctx.save();ctx.translate(left,y);
  ctx.textBaseline='middle';ctx.textAlign='left';
  if(key){
   const h=Math.round(size*.50),bevel=3;
   ctx.beginPath();ctx.moveTo(0,-h+bevel);ctx.lineTo(bevel,-h);ctx.lineTo(stamp,-h);
   ctx.lineTo(stamp,h-bevel);ctx.lineTo(stamp-bevel,h);ctx.lineTo(0,h);ctx.closePath();
   ctx.fillStyle='#393529';ctx.fill();ctx.strokeStyle='#c3ac79';ctx.lineWidth=1;ctx.stroke();
   ctx.font=(size*.73)+'px Register, sans-serif';ctx.textAlign='center';ctx.fillStyle='#f1ddb3';
   ctx.fillText(key,stamp/2,0);ctx.textAlign='left';
  }
  ctx.font='italic '+size+'px Survey, serif';
  hudInk(ctx,text,stamp+gap,0,'#f3dfb2',width);
  ctx.restore();
 });
}
function horsePauseBindings(){
 const pad=fieldPad.usingPad(),cap=fieldPad.cap;
 const cut=pad?cap('b'):'L click',horse=riding.traits;
 const sex=horse.sex==='female'?'mare':horse.gelded?'gelding':'stallion';
 return [
  [pad?'Stick':'W A D','Ride / steer'],[pad?'Pull back':'S','Brake / reverse'],
  [pad?cap('a'):'F','Spur on beat'],[pad?cap('lock'):'Space','Jump'],
  [pad?cap('shield'):'Shift','Walk / pace cart'],[pad?cap('upC'):'E','Dismount'],
  [cut,'Cut to side'],[cut+' again','Return cut'],
  [pad?cap('leftC')+' / '+cap('rightC'):'Q / R','Turn view'],[pad?cap('downC'):'C','Recenter'],
  [horse.age+' yr',sex],[horse.nature,horse.breed.name]
 ];
}
// Quantize recharge and pulse only the next usable shoe. The HUD stays cached
// between changes instead of uploading a texture for every frame of a stride.
function horseGaugeState(){
 const h=riding;
 if(!h||yardTalk)return -1;
 const beat=h.stamina>=1&&!h.transfer&&!h.jump&&!h.refusal&&!h.cooldown&&!shieldHeld()&&horseSpurBeat(h);
 return Math.floor(h.stamina*4)+(beat?32:0)+(h.flash>0?64:0);
}
let horseShoeStrip;
function paintHorseGauge(ctx,w,h){
 if(!horseShoeStrip){
  const strip=document.createElement('canvas');strip.width=63;strip.height=9;
  const ink=strip.getContext('2d');
  const die=['..#####..','.##+++##.','##+ooo+##','#+o###o+#','#oo#.#oo#','#oo#.#oo#','#o+#.#+o#','#oo#.#oo#','####.####'];
  // Four recovery stages, ready, leading hoof and spent.
  for(let n=0;n<7;n++)for(let y=0;y<9;y++)for(let x=0;x<9;x++){
   const mark=die[y][x];if(mark==='.')continue;
   const lit=y>=8-2*n;
   ink.fillStyle=mark==='#'?'#31261d':n===6?'#f39352':n===5?'#fff9d6':
    lit?(mark==='+'?'#ffe7a1':'#e4a24c'):(mark==='+'?'#998571':'#635546');
   ink.fillRect(n*9+x,y,1,1);
  }
  horseShoeStrip=strip;
 }
 const state=horseGaugeState(),full=(state&31)>>2,unit=h/240;
 ctx.save();ctx.imageSmoothingEnabled=false;
 ctx.translate(w/2-26.5*unit,38*unit);ctx.scale(unit,unit);
 for(let i=0;i<5;i++){
  const tile=i<full?(i===full-1&&(state&32)?5:4):i===full?((state&64)?6:state&3):0;
  ctx.drawImage(horseShoeStrip,tile*9,0,9,9,i*11,0,9,9);
 }
 ctx.restore();
}
function paintFordSight(ctx,w,h,ford){
 const projected=new THREE.Vector3(),edge=Math.max(0,(w-h*4/3)/2)+16;
 const size=Math.max(10,Math.min(h/54,16));
 function point(mark){
  if(!mark)return null;
  projected.set(mark.x,mark.y,mark.z).project(camera);
  const x=(1+projected.x)*w*.5,y=(1-projected.y)*h*.5;
  return Math.abs(projected.z)<1&&x>edge&&x<w-edge&&y>16&&y<h-16?{x,y}:null;
 }
 function mark(at,color,label){
  if(!at)return;
  const {x,y}=at;
  ctx.beginPath();ctx.moveTo(x-9,y);ctx.lineTo(x-3,y);ctx.moveTo(x+3,y);ctx.lineTo(x+9,y);
  ctx.moveTo(x,y-9);ctx.lineTo(x,y-3);ctx.moveTo(x,y+3);ctx.lineTo(x,y+9);
  ctx.strokeStyle='#30291c';ctx.lineWidth=3;ctx.stroke();
  ctx.strokeStyle=color;ctx.lineWidth=1;ctx.stroke();
  if(label){
   ctx.textAlign=x>w*.55?'right':'left';
   hudInk(ctx,label,x+(ctx.textAlign==='right'?-13:13),y-size*.72,color,Math.min(115,w*.19));
  }
 }
 ctx.save();ctx.font=size+'px Register, sans-serif';ctx.textBaseline='middle';
 const bank=point(ford.bank),bed=point(ford.bed);
 if(bank&&bed&&Math.abs(bank.y-bed.y)>3){
  ctx.beginPath();ctx.setLineDash([2,4]);ctx.moveTo(bank.x,bank.y);ctx.lineTo(bed.x,bed.y);
  ctx.strokeStyle='#ebcd86';ctx.lineWidth=1;ctx.stroke();ctx.setLineDash([]);
 }
 for(const post of ford.plate.posts)mark(point(post),'#e6cf9d','Datum');
 mark(bank,'#f3c471',ford.bed?'Old bank':'Bank');
 mark(bed,'#c0e6d5','Bed today');
 ctx.restore();
}
function paintHudPlane(ctx,w,h){
 ctx.save();
 const menu=!hudNode('menu').hidden;
 if(!menu&&overlay!=='chart'&&!hudNode('hud').hidden){
  if(surveyLook?.ford)paintFordSight(ctx,w,h,surveyLook.ford);
  if(borderCaption.ink){ctx.save();ctx.globalAlpha*=borderCaption.ink/16;hudCaption(ctx,hudNode('area'),false,w*.72,'Survey',borderCaption.name);ctx.restore()}
  const compass=hudNode('compass');if(!compass.hidden)hudCompass(ctx,compass);
  for(const item of hudNode('slots').children){
   const r=screenRect(item),size=hudType(ctx,item,'Register'),icon=size*1.70;
   if((/** @type {HTMLElement} */ (item)).dataset.item==='Winding handle'){
    ctx.save();ctx.translate(r.left,r.top+(r.height-icon)/2);ctx.scale(icon/16,icon/16);
    ctx.fillStyle='#38392e';ctx.fillRect(1,8,6,6);ctx.fillRect(5,4,6,8);ctx.fillRect(8,2,7,5);
    ctx.fillStyle='#d5ac69';ctx.fillRect(2,9,4,3);ctx.fillRect(6,5,3,6);ctx.fillRect(8,4,5,2);
    ctx.fillStyle='#a18460';ctx.fillRect(12,2,3,5);ctx.restore();
   }else if(typeof screenIcons!=='undefined'&&screenIcons.naturalWidth){
    const tile=screenIcons.naturalWidth/2;
    ctx.imageSmoothingEnabled=false;
    ctx.drawImage(screenIcons,(/** @type {HTMLElement} */ (item)).dataset.item==='Charm'?tile:0,0,tile,screenIcons.naturalHeight,r.left,r.top+(r.height-icon)/2,icon,icon);
   }
   ctx.textAlign='left';ctx.textBaseline='middle';
   hudInk(ctx,item.textContent,r.left+icon+size*.18,r.top+r.height/2,'#f1e2bd');
  }
  const hint=hudNode('hint');
  if(!yardTalk&&!hint.hidden&&hint.textContent)paintActionLine(ctx,hint,w);
  const minute=fieldClockMinute();
  paintFieldClock(ctx,w,h,minute,fieldHudWeather(minute),fieldHudBiome());
  paintFieldCondition(ctx,w,h);
  if(riding&&!yardTalk)paintHorseGauge(ctx,w,h);
  if(yardTalk)paintYardTalk(ctx,w,h);else hudCaption(ctx,hudNode('notice'),true,Math.min(w,h*4/3)*.88);
 }
 if(menu&&overlay!=='chart'){
  const node=hudNode('sound'),r=screenRect(node),hot=node.matches(':hover,:focus-visible');
  if(r.width&&r.height){
   // A stamped brass speaker horn: square driver, flared bell and dark rolled lip.
   ctx.save();ctx.translate(r.x+r.width/2,r.y+r.height/2);
   const scale=Math.min(r.width,r.height)*.89/32;ctx.scale(scale,scale);
   ctx.lineJoin='round';ctx.lineCap='round';
   ctx.strokeStyle='#342c26';ctx.lineWidth=1.7;
   ctx.beginPath();ctx.moveTo(-14,-4);ctx.lineTo(-8,-4);ctx.lineTo(2,-11);
   ctx.bezierCurveTo(4,-13,7,-7,7,0);ctx.bezierCurveTo(7,7,5,12,3,11);
   ctx.lineTo(-8,5);ctx.lineTo(-14,5);ctx.closePath();
   ctx.fillStyle=soundOn?'#d9a74e':'#b5aa8e';ctx.fill();ctx.stroke();
   ctx.fillStyle=soundOn?'#fff0ac':'#e6dec5';
   ctx.beginPath();ctx.moveTo(-12,-3);ctx.lineTo(-7,-3);ctx.lineTo(1,-9);
   ctx.lineTo(1,-6);ctx.lineTo(-7,-1);ctx.lineTo(-12,-1);ctx.closePath();ctx.fill();
   ctx.beginPath();ctx.ellipse(3.7,0,2.7,10,-.07,0,Math.PI*2);
   ctx.fillStyle='#554234';ctx.fill();ctx.strokeStyle=hot?'#fff3c2':'#edca87';ctx.lineWidth=1.4;ctx.stroke();
   ctx.beginPath();
   if(soundOn){
    ctx.moveTo(9,-4);ctx.quadraticCurveTo(12,0,9,4);
    ctx.moveTo(12,-8);ctx.quadraticCurveTo(18,0,12,8);
   }else{
    ctx.moveTo(-11,10);ctx.lineTo(13,-11);
   }
   ctx.lineWidth=soundOn?3.9:5;ctx.strokeStyle='#38332c';ctx.stroke();
   ctx.lineWidth=soundOn?1.9:2.9;ctx.strokeStyle=soundOn?'#ffedb9':'#ff9376';ctx.stroke();
   if(hot){
    ctx.strokeStyle='#eee1b8';ctx.lineWidth=1.4;ctx.strokeRect(-17,-14,35,28);
   }
   ctx.restore();
  }
 }
 ctx.restore();
}
