'use strict';

let fieldNotebookOpen=false,fieldNotebookPage=0;
const notebookLimit=96;

function fieldNote(id,note){
 const notes=record.fieldNotebook??=[];
 const index=notes.findIndex(entry=>entry.id===id);
 const previous=notes[index];
 if(note.sides!==undefined)note.sides|=previous?.sides??0;
 if(previous&&previous.text===note.text&&previous.sides===note.sides&&previous.tracing===note.tracing)return;
 if(previous)notes.splice(index,1);
 notes.unshift({id,...note});
 if(notes.length>notebookLimit){
  const incomplete=notes.findLastIndex(entry=>entry.sides&&entry.sides!==3);
  notes.splice(incomplete<0?notes.length-1:incomplete,1);
 }
 saveBasin();
}

function noteFieldBearing(id,title,angle,text){
 const degrees=(540-Math.round(angle*180/Math.PI))%360;
 const bearing=String(degrees).padStart(3,'0')+'° '+bearingDirection(angle);
 fieldNote('bearing/'+id,{title,kind:'Bearing',text:text+' '+bearing+'.'});
}

function noteFieldRoute(id,title,outbound,text){
 fieldNote('route/'+id,{title,kind:'Route',sides:outbound?1:2,text});
}

function fordReadingLevel({stage}){
 if(stage===0)return 'Level with the middle notch';
 return (Math.abs(stage)/100).toFixed(2)+' paces '+(stage>0?'above':'below')+' the middle notch';
}

function fordReadingDate({minute,bank}){
 return fieldDateAt(minute).label+' · '+fieldClockTime(minute)+' · '+bank+' bank';
}

function noteFieldFordReading(id,name,bank,time,stage){
 if(!Number.isFinite(time)||!Number.isFinite(stage))return null;
 const key='ford-reading/'+id,reading={minute:Math.floor(time),bank,stage:Math.round(stage*100)};
 const history=record.fieldNotebook?.find(note=>note.id===key)?.readings;
 const recent=history?.[0],sameVisit=recent?.minute===reading.minute&&recent.bank===reading.bank;
 if(sameVisit&&recent.stage===reading.stage)return reading;
 const previous=history?.[sameVisit?1:0];
 const text=fordReadingDate(reading)+' · '+fordReadingLevel(reading);
 fieldNote(key,{title:name+' ford',kind:'Water level',text,readings:previous?[reading,previous]:[reading]});
 return reading;
}

const notebookTabs=document.createElement('nav');
notebookTabs.id='notebook-tabs';
notebookTabs.setAttribute('aria-label','Field map pages');
for(const [id,label] of [['chart-map-tab','Map'],['chart-notebook-tab','Notebook']]){
 const button=document.createElement('button');
 button.id=id;button.textContent=label;
 button.setAttribute('aria-pressed',id==='chart-map-tab'?'true':'false');
 button.onclick=()=>{selectFieldNotebook(id==='chart-notebook-tab');drawChart()};
 notebookTabs.append(button);
}
document.getElementById('chartdest').before(notebookTabs);

function selectFieldNotebook(open){
 fieldNotebookOpen=open;
 document.getElementById('chart-map-tab').setAttribute('aria-pressed',String(!open));
 document.getElementById('chart-notebook-tab').setAttribute('aria-pressed',String(open));
}

function visibleFieldNotes(){
 return (record.fieldNotebook??[]).filter(note=>!note.sides||note.sides===3);
}

function drawFieldNotebook(){
 const c=$('mapcanvas'),ctx=c.getContext('2d'),w=c.width,h=c.height,notes=visibleFieldNotes();
 fieldNotebookPage=Math.min(fieldNotebookPage,Math.max(0,notes.length-1));
 const note=notes[fieldNotebookPage];
 $('chartname').textContent=notes.length?(fieldNotebookPage+1)+' / '+notes.length:'No entries';
 $('maplegend').textContent=note?note.kind+' · '+note.text:'Bearings taken, papers found, and passages walked both ways.';
 const prior=note?.readings?.[1];
 c.setAttribute('aria-label',note?note.title+'. '+note.text+(prior?'. Previous. '+fordReadingDate(prior)+' · '+fordReadingLevel(prior):''):'Empty field notebook');
 ctx.save();
 ctx.fillStyle='#34392d';ctx.fillRect(0,0,w,h);
 ctx.fillStyle='#999371';ctx.fillRect(48,0,2,h);
 ctx.strokeStyle='#565a45';ctx.lineWidth=1;
 ctx.beginPath();
 for(let y=113;y<h;y+=37){ctx.moveTo(48,y);ctx.lineTo(w-20,y)}
 ctx.stroke();
 ctx.fillStyle='#f0dfad';ctx.font='34px Survey, serif';
 ctx.fillText(note?.title??'Field notebook',72,72,w-92);
 if(note?.image==='intake'){
  const photo=intakePhotoCanvas(),scale=Math.min((w-106)/photo.width,(h-120)/photo.height);
  ctx.drawImage(photo,72,96,photo.width*scale,photo.height*scale);
 }else if(note?.readings?.length){
  ctx.font='23px Register, sans-serif';
  note.readings.forEach((reading,i)=>{
   const y=136+i*111;
   ctx.fillStyle='#c4b689';
   ctx.fillText(i===0?'Last reading':'Previous reading',72,y,w-100);
   ctx.fillStyle='#f0dfad';
   ctx.fillText(fordReadingDate(reading),72,y+37,w-100);
   ctx.fillText(fordReadingLevel(reading),72,y+74,w-100);
  });
 }else{
  ctx.font='23px Register, sans-serif';
  let line='',y=143;
  for(const word of (note?.text??'No field notes yet.').split(' ')){
   const next=line?line+' '+word:word;
   if(line&&ctx.measureText(next).width>w-108){ctx.fillText(line,72,y);line=word;y+=37}
   else line=next;
  }
  ctx.fillText(line,72,y);
  if(Number.isFinite(note?.tracing)){
   const x=w*.54,y=h*.68,r=60,angle=note.tracing;
   ctx.strokeStyle='#d4c397';ctx.lineWidth=2;
   ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.stroke();
   ctx.fillText('N',x-8,y-r-8);
   ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+Math.sin(angle)*r,y-Math.cos(angle)*r);ctx.stroke();
  }
 }
 ctx.restore();
}
