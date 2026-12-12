'use strict';

// Sample DOM layout only when repainting. Range rectangles carry the actual
// font metrics, wrapping, and positions of the live, accessible controls.
function menuLettering(ctx,element,tint){
 if(!element||!element.getClientRects().length)return;
 const walker=document.createTreeWalker(element,NodeFilter.SHOW_TEXT);
 const range=document.createRange();
 ctx.textBaseline='alphabetic';ctx.textAlign='left';
 for(let node=walker.nextNode();node;node=walker.nextNode()){
  const style=getComputedStyle(node.parentElement),size=parseFloat(style.fontSize);
  ctx.font=[style.fontStyle,style.fontWeight,size+'px',style.fontFamily].join(' ');
  const ink=tint||style.color;
  for(const match of node.textContent.matchAll(/[^\s]+/gu)){
   range.setStart(node,match.index);range.setEnd(node,match.index+match[0].length);
   const box=screenRect(range);if(!box.width||!box.height)continue;
   const text=match[0],measure=ctx.measureText(text);
   // Center the true font ascent/descent box on the browser's layout box.
   const ascent=measure.fontBoundingBoxAscent,descent=measure.fontBoundingBoxDescent;
   const baseline=box.y+box.height/2+(Number.isFinite(ascent)?(ascent-descent)/2:size*.32);
   ctx.textBaseline='alphabetic';
   if(style.textShadow!=='none')hudInk(ctx,text,box.x,baseline,ink);
   else{ctx.fillStyle=ink;ctx.fillText(text,box.x,baseline)}
  }
 }
}
function menuMarker(ctx,button,focus){
 const b=screenRect(button),y=b.y+b.height*.5,x=b.x+2;
 const r=Math.max(3,Math.round(Math.min(5,b.height*.13)));
 ctx.fillStyle=focus?'#f4d69b':'#c4a46a';
 ctx.beginPath();ctx.moveTo(x-r,y);ctx.lineTo(x,y-r);ctx.lineTo(x+r,y);ctx.lineTo(x,y+r);ctx.closePath();ctx.fill();
}
function menuRule(ctx,x,y,width){
 const pixel=1/ctx.getTransform().d;
 ctx.fillStyle='#8c795a';ctx.fillRect(x,y,width,pixel);
 ctx.fillStyle='#cdb787';ctx.fillRect(x+width*.25,y,width*.5,pixel);
}
function paintCartridgeMenu(ctx,w,h,menu){
 const heading=document.getElementById('heading'),title=heading.querySelector('img'),start=document.getElementById('start'),wander=document.getElementById('wander');
 const field=menu.dataset.screen==='pause';
 if(title){
  const side=Math.max(0,Math.round((w-h*4/3)*.5));
  ctx.fillStyle='#090e16';
  ctx.fillRect(0,0,side,h);ctx.fillRect(w-side,0,side,h);
  const top=screenRect(document.getElementById('level-select')).top-h*.025;
  ctx.fillRect(side,top,w-2*side,h-top);
 }else{ctx.fillStyle=field?'rgba(16,20,15,.64)':'rgba(8,16,8,.5)';ctx.fillRect(0,0,w,h)}
 menuLettering(ctx,menu.querySelector('.jp'),'#eeedd7');
 if(title){
  menuLettering(ctx,heading.querySelector('.legend'),'#eddaaf');
  const b=screenRect(title);
  if(title.complete&&title.naturalWidth){
   ctx.save();ctx.imageSmoothingEnabled=true;ctx.shadowColor='#242018';ctx.shadowOffsetY=2;
   ctx.drawImage(title,b.x,b.y,b.width,b.height);ctx.restore();
  }
 }else{
  menuLettering(ctx,heading,'#f2dfb2');
  const b=screenRect(heading),width=Math.min(b.width*.65,150);
  menuRule(ctx,b.x+(b.width-width)/2,b.bottom-1,width);
 }
 const choices=[...menu.querySelectorAll('button')].filter(b=>b.getClientRects().length);
 if(title){
  const selector=document.getElementById('level-select'),b=screenRect(selector);
  const label=selector.querySelector('.select-header');

  menuLettering(ctx,label,'#e2c779');

 }
 const marked=(title&&choices.includes(document.activeElement)?document.activeElement:null)||choices.find(b=>b.matches(':hover'))||choices.find(b=>b===document.activeElement)||choices[0];
 for(const b of choices){
  menuLettering(ctx,b,b===marked?'#fff1c9':'#eee1c5');
  if(title){
   const row=screenRect(b),mid=row.y+row.height*.5;
   ctx.textAlign='left';ctx.textBaseline='middle';ctx.font=(row.height*.55)+'px Register, sans-serif';
   ctx.fillStyle=b===marked?'#edd4a1':'#a2b1a5';
   ctx.fillText(b===start?'00':b===wander?'01':b.id==='scatter'?'02':'',row.x+row.height*.55,mid);
   if(b===marked){ctx.beginPath();ctx.moveTo(row.x,mid-row.height*.17);ctx.lineTo(row.x+row.height*.23,mid);ctx.lineTo(row.x,mid+row.height*.17);ctx.fill()}
  }else if(b===marked)menuMarker(ctx,b,b===document.activeElement);
 }
 const notes=document.getElementById('keys');
 if(menu.dataset.screen==='evaluated'){
  const b=screenRect(notes);
  ctx.fillStyle='#cbc9b1';ctx.fillRect(b.x,b.y,b.width,b.height);
  ctx.fillStyle='#aaa991';ctx.fillRect(b.x+13,b.y,1,b.height);
  ctx.fillStyle='#494b40';
  for(let y=b.y+8;y<b.bottom-3;y+=14){ctx.beginPath();ctx.arc(b.x+6,y,2.2,0,2*Math.PI);ctx.fill()}
 }
 menuLettering(ctx,notes);
 if(field||menu.dataset.screen==='camera')menuLettering(ctx,document.getElementById('pause-slip'));
 menuLettering(ctx,document.getElementById('credit'),'#b9b49d');
}
function paintCartridgeChart(ctx,w,h,dialog){
 const panel=screenRect(dialog),map=document.getElementById('mapcanvas'),select=document.getElementById('chartdest');
 ctx.fillStyle='rgba(8,13,10,.70)';ctx.fillRect(0,0,w,h);
 ctx.fillStyle='#1d231c';ctx.fillRect(panel.x,panel.y,panel.width,panel.height);
 ctx.strokeStyle='#a0916d';ctx.lineWidth=1;ctx.strokeRect(panel.x+.5,panel.y+.5,panel.width-1,panel.height-1);
 ctx.save();ctx.beginPath();ctx.rect(panel.x+2,panel.y+2,panel.width-4,panel.height-4);ctx.clip();
 const head=dialog.querySelector('header > span'),close=document.getElementById('closechart');
 menuLettering(ctx,head,'#f0e0b5');menuLettering(ctx,close,'#e2d8b5');
 if(document.activeElement===close||close.matches(':hover'))menuMarker(ctx,close,true);
 for(const tab of notebookTabs.querySelectorAll('button')){
  const p=screenRect(tab),selected=tab.getAttribute('aria-pressed')==='true';
  ctx.fillStyle=selected?'#514a34':'#30382c';ctx.fillRect(p.x,p.y,p.width,p.height);
  menuLettering(ctx,tab,selected?'#fff1c9':'#d7d2af');
  if(tab===document.activeElement||tab.matches(':hover'))menuMarker(ctx,tab,true);
 }
 if(select){
  const b=screenRect(select);
  ctx.fillStyle='#30382c';ctx.fillRect(b.x,b.y,b.width,b.height);
  ctx.fillStyle='#848067';ctx.fillRect(b.x,b.bottom-1,b.width,1);
  const name=document.getElementById('chartname');
  menuLettering(ctx,name,'#f2e4bf');
  for(const [i,button] of Array.from(select.querySelectorAll('button')).entries()){
   const box=screenRect(button),active=document.activeElement===button||button.matches(':hover');
   if(active){ctx.fillStyle='#56533b';ctx.fillRect(box.x,box.y,box.width,box.height)}
   const x=box.x+box.width/2,y=box.y+box.height/2,dir=i?1:-1,r=Math.min(6,box.height*.25);
   ctx.fillStyle=active?'#fff0bf':'#c7b985';ctx.beginPath();ctx.moveTo(x+dir*r,y);ctx.lineTo(x-dir*r*.6,y-r);ctx.lineTo(x-dir*r*.6,y+r);ctx.closePath();ctx.fill();
  }
 }
 const b=screenRect(map);ctx.drawImage(map,b.x,b.y,b.width,b.height);
 ctx.strokeStyle='#666e57';ctx.strokeRect(b.x+.5,b.y+.5,b.width-1,b.height-1);
 menuLettering(ctx,document.getElementById('maplegend'),'#e4d6ac');
 ctx.restore();
}
function paintMenuPlane(ctx,w,h){
 const menu=document.getElementById('menu'),chart=document.getElementById('chart');
 if(!chart.open&&menu.hidden)return;
 ctx.save();
 if(chart.open)paintCartridgeChart(ctx,w,h,chart);
 else paintCartridgeMenu(ctx,w,h,menu);
 ctx.restore();
}
function menuPlaneKey(){
 const menu=document.getElementById('menu'),chart=document.getElementById('chart');
 if(menu.hidden&&!chart.open)return '';
 const focus=document.activeElement?.id||'',hover=(chart.open?chart:menu).querySelector('button:hover,select:hover')?.id||'';
 if(chart.open){
  const name=document.getElementById('chartname');
  return ['chart',fieldNotebookOpen,fieldNotebookPage,name?.textContent,document.getElementById('maplegend').textContent,chart.scrollTop,focus,hover,innerWidth,innerHeight,document.fonts.status].join('|');
 }
 const title=menu.querySelector('#heading img');
 return [menu.dataset.screen,menu.textContent,title?.complete,title?.naturalWidth,focus,hover,innerWidth,innerHeight,document.fonts.status].join('|');
}
