// A small baked ground plate for each courtyard. Project the actual carved silhouettes
// along the outdoor key light; moving ruin partitions rebake only on a completed visit.
function bakeRuinLight(ruin){
 const {site,casters}=ruin;if(!casters)return;
 const span=36,res=128,px=res/span;
 if(!ruin.lightPlate){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=res;
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
  const material=new THREE.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  const geo=new THREE.PlaneGeometry(span,span,12,12);geo.rotateX(-Math.PI/2);
  const verts=geo.attributes.position;
  for(let i=0;i<verts.count;i++)verts.setY(i,sandHeight(site.x+verts.getX(i),site.z+verts.getZ(i))+.012);
  geo.computeBoundingSphere();const plate=new THREE.Mesh(geo,material);
  plate.position.set(site.x,0,site.z);plate.userData.ruinPlate=true;world.add(plate);
  ruin.lightPlate=plate;
 }
 const texture=ruin.lightPlate.material.map,ctx=texture.image.getContext('2d');
 ctx.clearRect(0,0,res,res);ctx.save();ctx.translate(res/2,res/2);ctx.scale(px,px);
 const mask=new Path2D(),point=new THREE.Vector3(),ground=sandHeight(site.x,site.z);
 for(const root of casters){
  root.updateWorldMatrix(true,true);
  root.traverseVisible(mesh=>{
   if(!mesh.isMesh||!mesh.material||mesh.userData.grass)return;
   const materials=mesh.material,grouped=Array.isArray(materials);
   const casts=m=>m&&m.visible!==false&&!m.transparent;
   if(!(grouped?materials.some(casts):casts(materials)))return;
   const pos=mesh.geometry.attributes.position,index=mesh.geometry.index,proj=new Float32Array(pos.count*2);
   for(let i=0;i<pos.count;i++){
    point.fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld);
    const rise=Math.max(0,point.y-ground);
    proj[2*i]=point.x-site.x+rise*.9;proj[2*i+1]=point.z-site.z+rise*.55;
   }
   const count=index?index.count:pos.count;
   const draw=(start,end)=>{
    for(let i=start;i+2<end;i+=3){
     const a=(index?index.getX(i):i)*2,b=(index?index.getX(i+1):i+1)*2,c=(index?index.getX(i+2):i+2)*2;
     if((proj[b]-proj[a])*(proj[c+1]-proj[a+1])-(proj[b+1]-proj[a+1])*(proj[c]-proj[a])<=0)continue;
     mask.moveTo(proj[a],proj[a+1]);mask.lineTo(proj[b],proj[b+1]);mask.lineTo(proj[c],proj[c+1]);mask.closePath();
    }
   };
   const {start,count:drawCount}=mesh.geometry.drawRange,end=Math.min(count,start+drawCount);
   if(grouped){
    for(const group of mesh.geometry.groups)
     if(casts(materials[group.materialIndex]))draw(Math.max(start,group.start),Math.min(end,group.start+group.count));
   }else draw(start,end);
  });
 }
 ctx.fillStyle=nightSky?'rgba(30,34,54,.28)':'rgba(48,38,46,.40)';
 ctx.fill(mask);ctx.restore();texture.needsUpdate=true;
}
function shadeRuinGround(color,x,z){
 for(const site of sites){
  const dx=x-site.x,dz=z-site.z;
  if(Math.abs(dx)>15||Math.abs(dz)>15)continue;
  const edge=Math.max(Math.abs(dx)/10,Math.abs(dz)/8)+.11*Math.sin(z*1.3+x*.47);
  const courtyard=1-blendAt(edge,.62,1.33);
  const ash=site.id==='bells'?foundryAsh:site.id==='well'?wellClay:tombDust;
  color.lerp(ash,courtyard*(.46+.12*Math.cos(dx*.7+dz*.31)));
 }
}
const foundryAsh=new THREE.Color(0x91765e),wellClay=new THREE.Color(0xa69b78),tombDust=new THREE.Color(0xc3b297);
const ruinBands=new Map();
// Faded mineral paint. Each strip was laid out for one particular wall.
function wallBand(site){
 const c=document.createElement('canvas');c.width=192;c.height=32;
 const p=c.getContext('2d'),rng=stoneRandom(({well:47,bells:173,tomb:291})[site.id]);
 const ink={well:'#47776f',bells:'#a85339',tomb:'#75748c'}[site.id];
 p.fillStyle=ink;p.fillRect(0,4,192,3);p.fillRect(0,26,192,2);
 p.strokeStyle=ink;p.lineWidth=3;p.beginPath();
 if(site.id==='bells'){
  for(let x=-8;x<200;x+=24){p.moveTo(x,23);p.lineTo(x+6,13);p.lineTo(x+10,18);p.lineTo(x+17,8);p.lineTo(x+22,23);p.closePath()}
 }else if(site.id==='well'){
  for(let x=-4;x<194;x+=32){p.moveTo(x,19);p.bezierCurveTo(x+9,19,x+12,8,x+18,11);p.bezierCurveTo(x+27,16,x+14,23,x+16,15);p.moveTo(x+18,20);p.lineTo(x+32,20)}
 }else{
  p.moveTo(-2,21);
  for(let x=0;x<200;x+=14)p.lineTo(x,10+Math.round(11*rng()));
 }
 p.stroke();
 p.globalCompositeOperation='destination-out';
 for(let i=0;i<420;i++){p.fillStyle='rgba(0,0,0,'+(.12+rng()*.8)+')';p.fillRect(rng()*192,rng()*32,1+rng()*6,1+rng()*2)}
 for(const x of [18,64,101,145,182])p.fillRect(x,0,2,32);
 const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;
 const mat=new THREE.MeshLambertMaterial({map:t,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2});
 ruinBands.set(site.id,mat);return mat;
}
function dressCourt(site){
 const mat=ruinBands.get(site.id)||wallBand(site);
 // Paint is inset between the wall's shoulders. Its loss at the mortar seams breaks the contour.
 const g=geo('court mineral frieze',()=>new THREE.PlaneGeometry(9.8,.74));
 const band=new THREE.Mesh(g,mat);band.rotation.y=Math.PI*.5;
 band.position.set(site.x-7.59,1.31,site.z-.65);world.add(band);
 // The high end of one surviving wall breaks down into the regular lower courses.
 const n=site.id==='well'?3:site.id==='bells'?5:4;
 for(let i=0;i<n;i++){
  const y=.32-(i/(n-1))*.16;
  const cap=cutStone(site.x-8,2.19+y*.5,site.z-5.64+i*1.38,1.0,y,1.38,0xb6a389,world,'monolith');
  cap.rotation.z=(i===n-1?.10:.018)*Math.sin(3*i+1);
 }
}
