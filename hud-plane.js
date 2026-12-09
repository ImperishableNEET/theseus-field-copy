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
function hudPlaneKey(){
 const deck=hudNode('hud'),sense=hudNode('compass'),hint=hudNode('hint'),sound=hudNode('sound');
 const menu=!hudNode('menu').hidden;
 return [innerWidth,innerHeight,document.fonts.status,fieldConditionKey(),yardTalk?.id,yardTalk?.index,yardTalk?.visible,deck.hidden,menu,overlay,
  borderCaption.ink,borderCaption.ink?borderCaption.name:'',hudNode('slots').textContent,sense.hidden?'':hudBearing(),
  hint.hidden?'':hint.textContent,hudNode('notice').textContent,
  menu?soundOn:'',menu&&sound.matches(':hover,:focus-visible'),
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
 ctx.save();ctx.translate(rect.left+rect.width/2,rect.top+rect.height/2);
 // Enamel pocket dial, scaled in instrument units so the rim survives at 240 lines.
 ctx.scale(r/12,r/12);
 function disc(radius,color){ctx.fillStyle=color;ctx.beginPath();ctx.arc(0,0,radius,0,Math.PI*2);ctx.fill()}
 disc(11.9,'#302920');disc(10.8,'#b48448');disc(9.2,'#38372e');disc(8.3,'#eee2b5');
 ctx.beginPath();ctx.arc(0,0,10.2,Math.PI*.93,Math.PI*1.78);ctx.lineWidth=1.1;ctx.strokeStyle='#ffe5a0';ctx.stroke();
 ctx.rotate(hudBearing()*Math.PI/36);
 for(let i=0;i<4;i++){ctx.fillStyle='#655f48';ctx.fillRect(-.55,-8.3,1.1,1.65);ctx.rotate(Math.PI/2)}
 function needle(y,light,shade){
  ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(-2.7,0);ctx.lineTo(0,1);ctx.fillStyle=light;ctx.fill();
  ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(2.7,0);ctx.lineTo(0,1);ctx.fillStyle=shade;ctx.fill();
 }
 needle(6.8,'#596455','#39483f');needle(-8,'#ec7148','#a94434');disc(1.25,'#564130');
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
function paintHudPlane(ctx,w,h){
 ctx.save();
 const menu=!hudNode('menu').hidden;
 if(!menu&&overlay!=='chart'&&!hudNode('hud').hidden){
  if(borderCaption.ink){ctx.save();ctx.globalAlpha*=borderCaption.ink/16;hudCaption(ctx,hudNode('area'),false,w*.72,'Survey',borderCaption.name);ctx.restore()}
  const compass=hudNode('compass');if(!compass.hidden)hudCompass(ctx,compass);
  for(const item of hudNode('slots').children){
   const r=screenRect(item),size=hudType(ctx,item,'Register'),icon=size*1.70;
   if(item.dataset.item==='Winding handle'){
    ctx.save();ctx.translate(r.left,r.top+(r.height-icon)/2);ctx.scale(icon/16,icon/16);
    ctx.fillStyle='#38392e';ctx.fillRect(1,8,6,6);ctx.fillRect(5,4,6,8);ctx.fillRect(8,2,7,5);
    ctx.fillStyle='#d5ac69';ctx.fillRect(2,9,4,3);ctx.fillRect(6,5,3,6);ctx.fillRect(8,4,5,2);
    ctx.fillStyle='#a18460';ctx.fillRect(12,2,3,5);ctx.restore();
   }else if(typeof screenIcons!=='undefined'&&screenIcons.naturalWidth){
    const tile=screenIcons.naturalWidth/2;
    ctx.imageSmoothingEnabled=false;
    ctx.drawImage(screenIcons,item.dataset.item==='Charm'?tile:0,0,tile,screenIcons.naturalHeight,r.left,r.top+(r.height-icon)/2,icon,icon);
   }
   ctx.textAlign='left';ctx.textBaseline='middle';
   hudInk(ctx,item.textContent,r.left+icon+size*.18,r.top+r.height/2,'#f1e2bd');
  }
  const hint=hudNode('hint');
  if(!yardTalk&&!hint.hidden&&hint.textContent)paintActionLine(ctx,hint,w);
  paintFieldCondition(ctx,w,h);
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
