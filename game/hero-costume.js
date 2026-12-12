'use strict';
// Cloth is cut around the joints. Rings are listed from hem to collar in model space.
function tailoredPiece(parent,key,rings,cloth,edge,count=12){
 const geometry=geo('hero-cloth/'+key,()=>{
  const pos=[],color=[];
  const light=new THREE.Color(cloth),shade=new THREE.Color(edge);
  const loops=rings.map(([y,w,d,offset],j)=>Array.from({length:count},(_,i)=>{
   const a=i*Math.PI*2/count,s=Math.sin(a),c=Math.cos(a);
   const fold=1+.015*Math.cos(4*a+.4)*(1-j/rings.length);
   return [w*s*fold,y,(offset||0)+d*c*fold];
  }));
  function triangle(a,b,c,tint){pos.push(...a,...b,...c);for(let i=0;i<3;i++)color.push(tint.r,tint.g,tint.b)}
  for(let j=0;j<loops.length-1;j++)for(let i=0;i<count;i++){
   const k=(i+1)%count,lo=loops[j],hi=loops[j+1];
   const tone=light.clone().multiplyScalar(.86+.14*(.5+.5*Math.cos(i*1.65+j*.34)));
   triangle(lo[i],lo[k],hi[i],tone);triangle(lo[k],hi[k],hi[i],tone);
  }
  for(let i=1;i<count-1;i++){
   triangle(loops[0][0],loops[0][i+1],loops[0][i],shade);
   const last=loops.at(-1);triangle(last[0],last[i],last[i+1],light);
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('color',new THREE.Float32BufferAttribute(color,3));g.computeVertexNormals();return g;
 });
 if(!materials.has('hero-cloth'))materials.set('hero-cloth',new THREE.MeshLambertMaterial({vertexColors:true}));
 const piece=new THREE.Mesh(geometry,materials.get('hero-cloth'));parent.add(piece);return piece;
}
function leatherStrap(chest){
 // A doubled baldric passes over the right clavicle, meets the hanger on the
 // opposite hip, and comes back across the shoulder blade. The open throat
 // sits where the sword hand can reach across and draw.
 const path=[
  [.185,.540,-.115],[.183,.476,-.185],[.087,.378,-.221],[-.088,.249,-.211],[-.218,.156,-.160],
  [-.298,.100,-.070],[-.309,.094,.029],[-.269,.123,.128],[-.159,.205,.200],
  [.008,.309,.228],[.141,.424,.200],[.212,.489,.155],[.221,.556,.073],[.204,.570,-.029]
 ];
 headPart(chest,'Waxed scabbard baldric',(tri,quad)=>{
  const points=path.map(v=>new THREE.Vector3(...v));
  const edges=points.map((v,i)=>{
   const tangent=points[(i+1)%points.length].clone().sub(points[(i+points.length-1)%points.length]).normalize();
   const normal=new THREE.Vector3(v.x*.62,Math.max(0,(v.y-.44)*6),v.z*1.5).normalize();
   const edge=new THREE.Vector3().crossVectors(tangent,normal).normalize();
   return [-.044,.032,.047].map(amount=>v.clone().addScaledVector(edge,amount).toArray());
  });
  for(let i=0;i<edges.length;i++){
   const next=(i+1)%edges.length,out=[path[i][0],Math.max(0,path[i][1]-.43),path[i][2]];
   for(let j=0;j<2;j++)quad(edges[i][j],edges[next][j],edges[next][j+1],edges[i][j+1],
    [0x956e49,0xb18a5a][j],out);
  }
 });
 const keeper=group(.067,.361,-.231,chest);keeper.rotation.z=-.91;
 headPart(keeper,'Baldric keeper',(tri,quad)=>{
  const rim=(w,h)=>[[-w,-h,-.011],[w,-h,-.011],[w,h,-.011],[-w,h,-.011]];
  const outer=rim(.051,.043),inner=rim(.035,.023);
  for(let i=0;i<4;i++){
   const n=(i+1)%4;quad(outer[i],outer[n],inner[n],inner[i],i%2?0xb49158:0xd0aa6a,[0,0,-1]);
  }
 });
}
function hangScabbard(body){
 const root=group(-.332,.075,-.035,body);root.rotation.set(-.85,0,-.12);
 root.name='Left hip scabbard';
 tailoredPiece(root,'empty blade scabbard',[[-.88,.025,.025],[-.824,.058,.037],[-.59,.081,.046],[-.075,.092,.052],[.003,.096,.056]],0x83533a,0x5d4232,6);
 // The steel is in the hand. A dark aperture under the metal lip keeps the
 // empty scabbard distinct from a second weapon in the side silhouette.
 const mouth=taper(root,0,.009,0,.097,.097,.045,.61,0xbaa16b,6);
 mouth.name='Scabbard throat';
 taper(root,0,.034,0,.075,.075,.006,.59,0x302e29,6);
 tailoredPiece(root,'worn brass chape',[[-.907,.014,.014],[-.864,.042,.027],[-.794,.060,.039],[-.779,.062,.041]],0xa38b60,0x786b4e,6);
 for(const y of [-.105,-.30]){
  taper(root,0,y,0,.098,.097,.047,.64,0x4d4031,6);
  const ring=mesh(geo('scabbard hanger ring',()=>new THREE.RingGeometry(.029,.048,6)),0xb39864,-.084,y,.016,root);ring.rotation.y=Math.PI*.44;
 }
 // Two different length leather drops brace the angled sheath against the belt.
 function drop(a,b){
  const start=new THREE.Vector3(...a),end=new THREE.Vector3(...b),diff=end.clone().sub(start);
  const at=start.clone().lerp(end,.5),strap=box(at.x,at.y,at.z,.043,diff.length(),.025,0x704e32,body);
  strap.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),diff.normalize());
 }
 body.updateMatrixWorld(true);
 for(const [y,anchor] of /** @type {[number, [number, number, number]][]} */ ([[-.105,[-.307,.088,-.057]],[-.30,[-.26,.09,.125]]])){
  const end=new THREE.Vector3(-.084,y+.025,.016).applyMatrix4(root.matrix);
  drop(anchor,end.toArray());
  rock(...anchor,.020,.021,.019,0xb99a63,body);
 }
 return root;
}
function makeWrapHem(hem,side){
 const panel=headPart(hem,'Wrap skirt '+side,(tri,quad)=>{
  const rows=[[.04,.292,.195],[-.12,.337,.223],[-.327,.382,.255],[-.355,.385,.258]];
  function corner(row,i){
   const [y,w,d]=rows[row],t=i/8;
   const angle=t*Math.PI+(1-t)*(.014+row*.013)+t*(side===1?.14:.035);
   return [side*w*Math.sin(angle),y+.043*Math.sin(t*Math.PI)**4,d*Math.cos(angle)-(side===1?.017*t**4:0)];
  }
  for(let row=0;row<3;row++)for(let i=0;i<8;i++){
   const a=(i+.5)*Math.PI/8;
   quad(corner(row,i),corner(row,i+1),corner(row+1,i+1),corner(row+1,i),
    row===2?0x405d37:[0x507c44,0x528047,0x558249,0x517d45][i%4],[side*Math.sin(a),0,Math.cos(a)]);
  }
 });
 const g=panel.geometry;
 if(!g.morphAttributes.position){
  const opened=g.attributes.position.clone();
  for(let i=0;i<opened.count;i++){
   const x=opened.getX(i),y=opened.getY(i),z=opened.getZ(i);
   const amount=THREE.MathUtils.smoothstep(-y,0,.355)*THREE.MathUtils.smoothstep(z,-.03,.23);
   opened.setXYZ(i,x+side*.133*amount,y+.049*amount,z+.114*amount);
  }
  g.morphAttributes.position=[opened];
 }
 panel.updateMorphTargets();
 return panel;
}
function makeFieldCoat(chest,body){
 tailoredPiece(chest,'moss tunic',[[-.032,.295,.196],[.083,.279,.183],[.31,.326,.213],[.47,.342,.187],[.556,.162,.116]],0x548448,0x394f32);
 const hem=group(0,.054,0,body);
 const panels=[makeWrapHem(hem,-1),makeWrapHem(hem,1)];
 tailoredPiece(body,'shorts waist',[[-.208,.251,.159],[-.127,.273,.173],[.052,.258,.166]],0x455158,0x39444b,8);
 headPart(chest,'Overlapping tunic front',(tri,quad)=>{
  const neck=[-.11,.532,-.133],lapel=[-.057,.388,-.213],mid=[.11,.235,-.208],tie=[.258,.108,-.119];
  tri(neck,lapel,[-.175,.419,-.174],0x639153,[0,0,-1]);
  quad(lapel,mid,[.030,.177,-.211],[-.175,.419,-.174],0x58894b,[0,0,-1]);
  tri(mid,tie,[.030,.177,-.211],0x58894b,[0,0,-1]);
  quad(lapel,mid,[.123,.242,-.209],[-.048,.398,-.213],0x405a38,[0,0,-1]);
  tri(mid,tie,[.123,.242,-.209],0x405a38,[0,0,-1]);
 });
 leatherStrap(chest);
 for(const side of [-1,1]){
  headPart(chest,'Turned tunic collar '+side,(tri)=>{
   tri([side*.157,.545,-.061],[side*.145,.496,-.151],[side*.039,.393,-.207],0x719760,[0,.25,-1]);
  });
 }
 tailoredPiece(body,'field belt',[[.042,.305,.215],[.055,.314,.220],[.124,.310,.216],[.139,.300,.207]],0x704f38,0x514031,10);
 const sheath=hangScabbard(body);
 const wallet=group(.283,-.006,.128,body);wallet.rotation.set(-.09,.89,-.08);
 box(0,0,0,.228,.222,.057,0x584735,wallet);
 box(.012,.101,.002,.182,.040,.028,0xc6b58a,wallet).rotation.z=-.046;
 box(-.008,.054,.031,.231,.114,.031,0x866949,wallet).rotation.z=.045;
 box(.044,.004,.048,.031,.075,.015,0x594832,wallet);
 return {hem,panels,sheath};
}
function forgedBlade(parent){
 const g=geo('field blade ridge',()=>{
  const ds=[],cs=[];
  const rings=[[-.28,.055],[-.37,.088],[-.88,.053],[-1.17,0]];
  for(let j=1;j<rings.length;j++){
   const [za,wa]=rings[j-1],[zb,wb]=rings[j];
   for(const side of [-1,1])for(const face of [-1,1]){
    const a=[0,face*.033,za],b=[side*wa,0,za],c=[side*wb,0,zb],d=[0,face*(wb?.028:0),zb];
    const col=new THREE.Color(side===face?0xd2d8c7:0x8c9a99);
    for(const pt of [a,b,c,a,c,d]){ds.push(...pt);cs.push(col.r,col.g,col.b)}
   }
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(ds,3));g.setAttribute('color',new THREE.Float32BufferAttribute(cs,3));g.computeVertexNormals();return g;
 });
 if(!materials.has('blade-ridge'))materials.set('blade-ridge',new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide}));
 parent.add(new THREE.Mesh(g,materials.get('blade-ridge')));
}
function paintReedShield(shield){
 const field=shield.children[1];
 if(!materials.has('shield metal'))materials.set('shield metal',new THREE.MeshLambertMaterial({color:0x59605b}));
 field.material=materials.get('shield metal');
 const key='retired sounding board';
 if(!materials.has(key)){
  const paper=document.createElement('canvas');paper.width=48;paper.height=56;
  const pen=paper.getContext('2d');
  // A retired sounding board: three riveted sheets, a graduated gauge and a copper splice.
  pen.fillStyle='#65706b';pen.fillRect(2,2,44,51);
  pen.fillStyle='#434a48';pen.fillRect(14,1,2,54);pen.fillRect(32,1,1,53);
  pen.fillStyle='#8b9285';pen.fillRect(12,7,1,37);pen.fillRect(34,6,1,39);
  pen.fillStyle='#cfc59d';pen.fillRect(21,10,2,27);
  for(let n=0;n<7;n++)pen.fillRect(22,10+4*n,n%2?4:8,1);
  pen.strokeStyle='#ad7757';pen.lineWidth=3;pen.beginPath();pen.moveTo(7,39);pen.lineTo(39,23);pen.stroke();
  pen.fillStyle='#49392d';for(const [x,y] of [[10,37],[17,34],[28,29],[36,25]])pen.fillRect(x,y,1,1);
  pen.globalCompositeOperation='destination-in';
  pen.beginPath();pen.moveTo(24,1);pen.lineTo(46,11);pen.lineTo(43,34);pen.quadraticCurveTo(39,46,24,54);pen.quadraticCurveTo(8,46,5,34);pen.lineTo(2,11);pen.closePath();pen.fill();
  const map=new THREE.CanvasTexture(paper);map.colorSpace=THREE.SRGBColorSpace;
  materials.set(key,new THREE.MeshLambertMaterial({map,transparent:true,depthWrite:false,alphaTest:.1}));
 }
 const badge=new THREE.Mesh(geo('reed badge',()=>new THREE.PlaneGeometry(.53,.64)),materials.get(key));
 badge.position.z=-.089;badge.rotation.y=Math.PI;shield.add(badge);
 for(const side of [-1,1]){
  rock(side*.212,.228,-.084,.022,.022,.013,0xb7a680,shield);
  box(side*.103,.025,.034,.055,.285,.037,0x654737,shield).rotation.z=side*.29;
 }
}
