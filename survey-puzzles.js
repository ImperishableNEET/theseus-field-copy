'use strict';

const regionalLensSlots=['I','II','III','IV'];
function installSurveyPuzzle(room){
 const {spec,plan}=room;
 const state=regionalPuzzleRecord(room);
 const tower=Math.atan2(peak.x-spec.site.x,peak.z-spec.site.z);
 const source=(Math.round(tower/(Math.PI/2))+4)%4;
 const lens=room.surveyLens={
  source,receiver:plan.sideRoom.x>0?1:3,
  positions:[state.inlet??0,state.receiver??0],stands:[]
 };
 const points=[plan.works,plan.sideRoom];
 for(const [i,cell] of points.entries()){
  const stand=group(cell.x,.02,cell.z);
  box(0,.21,0,.63,.42,.63,0x686474,stand);
  mesh(geo('survey chamber plate',()=>new THREE.CylinderGeometry(.94,.94,.12,16)),0x706d77,0,.49,0,stand);
  const vane=group(0,.57,0,stand);
  box(0,0,.34,.10,.08,.77,0xb38b54,vane);
  box(0,.014,.74,.20,.12,.14,0xe1ad60,vane);
  const marks=[];
  for(let k=0;k<4;k++){
   const dir=k*Math.PI/2,x=Math.sin(dir),z=Math.cos(dir);
   const mark=group(x*.87,.57,z*.87,stand);
   mark.rotation.y=dir;
   for(let n=0;n<=k;n++)box((n-k/2)*.065,.01,.01,.035,.033,.11,0xdaceac,mark);
   const lit=box(0,.009,.16,.24,.027,.10,0xd0dfaa,mark);
   lit.visible=false;marks.push(lit);
  }
  lens.stands.push({vane,marks});
  target(cell.x+.88,cell.z+.50,()=>i===0?
   'E · Turn the inlet mirror · '+regionalLensSlots[lens.positions[i]]:
   'E · Turn the relay mirror · '+regionalLensSlots[lens.positions[i]],()=>{
    lens.positions[i]=(lens.positions[i]+1)%4;
    if(i===0)state.inlet=lens.positions[i];else state.receiver=lens.positions[i];
    saveBasin();
    regionalInteriorWorkSound('align');
    if(!room.exteriorReady)tell('No light reaches the plate. Set the surface instrument first.',3);
   },1.55);
  target(cell.x-.90,cell.z-.45,i===0?'E · Read inlet marks':'E · Read relay marks',()=>{
   if(!room.exteriorReady){
    explainRegionalWorks(room);
   }else if(i===0){
    tell('The incoming line strikes '+regionalLensSlots[lens.source]+'.',3.4);
   }else if(lens.positions[0]!==lens.source){
    tell('The relay plate is dark. The inlet mirror has to catch the line.',3.4);
   }else{
    tell('The shutter slot sits at '+regionalLensSlots[lens.receiver]+'.',3.4);
   }
  },1.42);
 }
}
function tickSurveyPuzzle(room){
 const {source,receiver,positions,stands}=room.surveyLens;
 const transmitted=room.exteriorReady&&positions[0]===source;
 for(const [i,stand] of stands.entries()){
  stand.vane.rotation.y=positions[i]*Math.PI/2;
  const light=i===0?room.exteriorReady:transmitted;
  for(const [slot,mark] of stand.marks.entries())mark.visible=light&&slot===(i===0?source:receiver);
 }
 room.shortcutReady=room.puzzleComplete||transmitted&&positions[1]===receiver;
}
function recordSurveyPlate(room){
 if(!room.shortcutReady){
  tell('The tracing is incomplete. Follow the line through both mirrors.',3.4);
  return;
 }
 const {spec}=room,{site}=spec;
 const entry=record.survey[site.id]??={name:site.name,x:site.x,z:site.z};
 const angle=Math.atan2(peak.x-site.x,peak.z-site.z);
 entry.copiedBearing=bearingDirection(angle);
 noteFieldBearing(site.id+'/plate',site.name,angle,'Tower through the aligned mirrors.');
 fieldNote('paper/'+spec.id,{kind:'Tracing',title:site.name,text:'Copied the plate in the survey chamber.',
  tracing:Math.atan2(peak.x-site.x,site.z-peak.z)});
 room.puzzleComplete=regionalPuzzleRecord(room).complete=true;
 noteRegionalInterior(spec);
 saveBasin();
 regionalInteriorWorkSound('complete');
 tell('The bearing is copied. The shutter is pinned open.',3.8);
}
