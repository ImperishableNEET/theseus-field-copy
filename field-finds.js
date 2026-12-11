// Regional four-tile deal. Each entry has a different outcome in its home climate.
// The seed rotates and reverses the deal without consulting the order tiles streamed.
const fieldFindDecks={
 sand:[16,7,15,0],wood:[14,3,8,1],chalk:[15,9,14,2],orchard:[14,11,16,6],
 basalt:[16,10,15,5],copper:[14,12,16,15],frost:[15,13,14,16],
 needle:frontierCatalog.needle.finds,tidal:frontierCatalog.tidal.finds,canopy:frontierCatalog.canopy.finds
};
function dealFieldFind(i,j,biome){
 const a=Math.floor(i/2),b=Math.floor(j/2),slot=(i-a*2)+2*(j-b*2);
 const card=Math.floor(tileNoise(a,b,1733)*8);
 return (fieldFindDecks[biome]??frontierCatalog[biome]?.finds??fieldFindDecks.sand)[(card+(card<4?slot:-slot)+4)%4];
}
function clamImprint(){
 return geo('ribbed shell mould',()=>{
  const pts=[],colors=[],ink=new THREE.Color();
  for(let k=0;k<7;k++){
   const a=(k/7-.5)*2.5,b=((k+1)/7-.5)*2.5;
   pts.push(0,.08,0,Math.sin(b),0,Math.cos(b),Math.sin(a),0,Math.cos(a));
   ink.setHex(k%2?0x9a8065:0xdac79f);
   for(let v=0;v<3;v++)colors.push(ink.r,ink.g,ink.b);
  }
  const shell=new THREE.BufferGeometry();
  shell.setAttribute('position',new THREE.Float32BufferAttribute(pts,3));
  shell.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  shell.computeVertexNormals();return shell;
 });
}
function fieldWing(){
 return geo('sand martin wing',()=>{
  const geom=new THREE.BufferGeometry();
  geom.setAttribute('position',new THREE.Float32BufferAttribute([0,0,-.28,.76,.12,.15,.52,0,.23,0,0,-.28,.52,0,.23,0,.04,.18],3));
  geom.computeVertexNormals();return geom;
 });
}
function martinBluff(s,parts,bodies){
 const red=groundBiome(s.x,s.z)==='copper',faces=[],inks=[],tint=new THREE.Color(),roosts=[];
 const bag=red?[0x945e48,0xad7355,0xc79369,0xb79166]:[0x847056,0xa08862,0xb8a57c,0x92906b];
 const rows=[];
 for(let i=0;i<=s.count;i++){
  const x=(i-s.count*.5)*1.39,crest=2.48+.82*Math.sin(i*.83+s.angle);
  const z=.55+.47*Math.sin(i*1.38+s.angle);
  rows.push([[x,0,z+.54],[x,crest*.54,z-.1],[x,crest*.81,z+.21],[x,crest,z+.30],
   [x+.13,crest+.13,z-1.06],[x,.02,z-2.5]]);
 }
 function tri(a,b,c,col){
  faces.push(...a,...b,...c);tint.setHex(col);
  for(let i=0;i<3;i++)inks.push(tint.r,tint.g,tint.b);
 }
 for(let i=0;i<s.count;i++){
  const l=rows[i],r=rows[i+1];
  for(let j=0;j<5;j++){
   const col=bag[Math.min(j,3)];tri(l[j],r[j],l[j+1],col);tri(r[j],r[j+1],l[j+1],col);
  }
  const midpoint=l[2].map((v,j)=>(v+r[2][j])*.5);roosts.push(midpoint);
  const x=midpoint[0],z=midpoint[2]-.9,c=Math.cos(s.angle),sn=Math.sin(s.angle);
  bodies.push(solid(s.x+(x*c+z*sn)*s.scale,s.z+(z*c-x*sn)*s.scale,1.42*s.scale,2.5*s.scale,s.angle));
 }
 for(const row of [rows[0],rows.at(-1)])for(let i=1;i<5;i++)tri(row[0],row[i],row[i+1],bag[1]);
 const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(faces,3));
 geometry.setAttribute('color',new THREE.Float32BufferAttribute(inks,3));geometry.computeVertexNormals();
 const bluff=new THREE.Mesh(geometry,new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide,flatShading:true}));
 bluff.userData.temporary=true;parts.g.add(bluff);return roosts;
}
function buildFieldFind(s,parts,block,bodies){
 const g=parts.g;
 if(s.kind===14){
  parts.birds=[];
  for(const [x,y,z] of martinBluff(s,parts,bodies)){
   const bird=group(x,y,z+.14,g);
   rock(x,y,z+.07,.27,.16,.09,0x3e3029,g);
   rock(0,0,.12,.12,.11,.25,0x534e44,bird);
   const wings=[-1,1].map(side=>{
    const w=mesh(fieldWing(),0x483d34,side*.03,.035,.1,bird);
    w.scale.x=side;w.rotation.z=side*.95;return w;
   });
   parts.birds.push({bird,wings,x,y,z:z+.14});
  }
 }else if(s.kind===15){
  // The second face carries casts in relief. The hinge follows the seam between slabs.
  const seat=block(0,.32,0,3.0,1.0,1.85,0x867d71);seat.visible=false;
  rock(0,.3,0,2.32,.67,1.65,0x9a9283,g);
  rock(1.25,.22,-.52,1.5,.57,.98,0xa69885,g);
  parts.seam=group(0,.86,-1.03,g);
  const slab=geo('split shelly limestone',()=>{
   const rim=new THREE.Shape();
   for(const [i,[x,z]] of [[-1.56,.05],[-1.85,.82],[-1.42,1.84],[-.5,2.02],[1.51,1.85],[1.77,.79],[1.25,.04]].entries()){
    if(i)rim.lineTo(x,-z);else rim.moveTo(x,-z);
   }
   rim.closePath();const geo=new THREE.ExtrudeGeometry(rim,{depth:.30,bevelEnabled:false});
   return geo.rotateX(-Math.PI/2).translate(0,-.15,0);
  });
  mesh(slab,0xb7ad99,0,0,0,parts.seam);
  if(!materials.has('shell mould'))materials.set('shell mould',new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide}));
  for(let n=0;n<s.count;n++){
   const m=new THREE.Mesh(clamImprint(),materials.get('shell mould'));
   const r=.37+.10*(1+Math.sin(n*3.9+s.angle));m.scale.setScalar(r);
   m.rotation.y=n*2.4+s.angle;m.position.set((n%3-1)*.96,-.16,.47+Math.floor(n/3)*.57);
   m.rotation.z=Math.PI;parts.seam.add(m);
  }
  rock(-2,.21,-.6,1.26,.53,.89,0xaca08a,g);
 }else{
  const radius=1.18+s.count*.055;
  for(let k=0;k<8;k++){
   const a=k*Math.PI/4,m=block(radius*Math.sin(a),.52,radius*Math.cos(a),radius*.86,1.17,.38,k%3?0xaa977b:0x80796c);
   m.rotation.y=a;
  }
  const mouth=mesh(geo('shaft mouth',()=>new THREE.CircleGeometry(1,12)),0x393732,0,.33,0,g);
  mouth.scale.setScalar(radius);mouth.rotation.x=-Math.PI/2;
  for(const side of [-1,1])block(side*radius,1.38,0,.26,3.05,.3,0x685743);
  box(0,2.97,0,radius*2+.43,.23,.34,0x786751,g);
  parts.line=box(0,2.64,0,.064,.4,.064,0x89795d,g);
  parts.plumb=rock(0,2.4,0,.18,.25,.18,0x565861,g);
 }
}
function poseFieldFind(t,state,progress,ease){
 const {site:s,parts}=t;
 if(s.kind===14){
  for(const [i,{bird,wings,x,y,z}] of parts.birds.entries()){
   const fly=state?Math.max(0,Math.min(1,(progress-i*.034)*1.36)):0;
   bird.visible=fly<1;bird.position.set(x+Math.sin(i+s.angle)*fly*4,y+fly*fly*4.4,z+fly*(8+i*.8));
   for(let k=0;k<2;k++)wings[k].rotation.z=(k?1:-1)*(fly?Math.sin(fly*26+i)*.69:.95);
  }
 }else if(s.kind===15){
  parts.seam.rotation.x=-1.95*THREE.MathUtils.lerp(t.previous,state,ease);
 }else{
  const dropped=THREE.MathUtils.lerp(t.previous,state,state?progress*progress:ease);
  const length=.43+2.63*dropped;
  parts.line.position.y=2.86-length/2;parts.line.scale.y=length;
  parts.plumb.position.y=2.86-length;parts.plumb.visible=parts.plumb.position.y>.35;
 }
}
function soundWell(s){
 if(!audio||!soundOn)return;
 const delay=.36+.08*(s.count-4)+.085*Math.sin(s.angle);
 const signal=audio.createOscillator(),gain=audio.createGain(),when=audio.currentTime+delay;
 signal.type='sine';signal.frequency.setValueAtTime(435,when);signal.frequency.exponentialRampToValueAtTime(162,when+.12);
 gain.gain.setValueAtTime(.042,when);gain.gain.exponentialRampToValueAtTime(.0001,when+.18);
 signal.connect(gain).connect(audioMaster);signal.start(when);signal.stop(when+.19);
 signal.onended=()=>{signal.disconnect();gain.disconnect()};
}
