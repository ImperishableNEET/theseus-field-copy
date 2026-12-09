function aqueductBay(s){
 return (Math.max(0,Math.floor(s.count/2)-2)+.5-s.count/2)*3.2;
}
let aqueductOutfall;
function aqueductMouth(parent,x,z,yaw,scale,bodies){
 const g=group(x,sandHeight(x,z)-.06,z,parent);g.rotation.y=yaw;
 for(const sign of [-1,1]){
  const side=sign*1.29*scale;
  cutStone(side,1.14*scale,-1.14*scale,.38*scale,2.4*scale,2.5*scale,0x8a826b,g,'monolith');
  box(side*.91,.91*scale,.13*scale,.19*scale,.24*scale,.09*scale,0x729183,g);
  const p=passagePoint(g,side,-1.14*scale);
  bodies.push(solid(p.x,p.z,.38*scale,2.5*scale,yaw));
 }
 cutStone(0,2.37*scale,-1.14*scale,2.98*scale,.37*scale,2.5*scale,0x8a826b,g,'monolith');
 for(const x of [-.63,.63])box(x*scale,.07,-1.14*scale,.07,.08,2.5*scale,0xb19056,g);
 const end=passagePoint(g,0,-2.4*scale);
 const plate=box(0,1.05*scale,-2.4*scale,2.25*scale,2.1*scale,.18*scale,0x514d42,g,true);
 const body=solid(end.x,end.z,2.25*scale,.18*scale,yaw);bodies.push(body);
 return {g,plate,body,open:false};
}
function setAqueductMouth(mouth,open){
 if(mouth.open===open)return;
 mouth.open=open;mouth.plate.visible=!open;
 if(open)obstacles=obstacles.filter(o=>o!==mouth.body);
 else obstacles.push(mouth.body);
}
function buildAqueductOutfall(){
 aqueductOutfall=aqueductMouth(world,21,46.5,Math.PI,1,[]);
 const root=aqueductOutfall.g;
 for(const x of [-.63,.63]){
  const points=[.25,1.65,3.25,5].map(z=>{
   const p=passagePoint(root,x+Math.max(0,z-2)*.25,z);
   return [p.x,p.z];
  });
  quarryStrip(world,points,0,.11,0x94784e);
 }
}
function tickAqueductRoute(oldX,oldZ){
 const out=aqueductOutfall,id=record.aqueductLink,e=record.survey[id];
 const open=Boolean(e?.bearingShift&&e.mechanism);
 setAqueductMouth(out,open);
 if(!open||ferry?.passenger)return;
 const [,i,j]=id.split('/');
 const t=loadedTiles.get(i+','+j),mouth=t?.parts?.bores?.[1];
 const cross=(frame,scale)=>{
  const p=hero.position,a=localPoint(frame,oldX,oldZ),b=localPoint(frame,p.x,p.z),seam=-1.94*scale;
  return Math.abs(b.x)<.83*scale&&a.z>=seam&&b.z<seam;
 };
 if(cross(out.g,1)){
  const s=t?.site??remoteSite(Number(i),Number(j));
  if(!s||s.kind!==0)return;
  const frame={position:s,rotation:{y:s.angle}};
  const at=passagePoint(frame,(aqueductBay(s)+3.2)*s.scale,0);
  crossAqueduct(out.g,{position:at,rotation:frame.rotation},s.scale);
 }else if(mouth?.open&&t.parts.open&&cross(mouth.g,t.site.scale)){
  crossAqueduct(mouth.g,out.g,1);
 }
}
function crossAqueduct(from,to,scale){
 const dest=passagePoint(to,0,2.65*scale),yaw=to.rotation.y-from.rotation.y+Math.PI;
 hero.position.set(dest.x,sandHeight(dest.x,dest.z),dest.z);
 viewAngle+=yaw;hero.rotation.y+=yaw;rig.lastFacing+=yaw;
 resetOrbit();resetCombat();locomotion.actor=null;
}
