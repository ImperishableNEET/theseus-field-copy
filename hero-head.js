'use strict';

// Painted facets share one material; only the lids, pupils and two cloth pivots
// need independent draws. The surveyor looks along -Z.
const carvedHeadCache=new Map();
let carvedHeadMaterial;
function headPart(parent,name,build){
 let geometry=carvedHeadCache.get(name);
 if(!geometry){
  const positions=[],colors=[];
  const paint=new THREE.Color(),ab=new THREE.Vector3(),ac=new THREE.Vector3();
  function tri(a,b,c,color,out){
   ab.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]);ac.set(c[0]-a[0],c[1]-a[1],c[2]-a[2]);
   ab.cross(ac);if(out&&ab.x*out[0]+ab.y*out[1]+ab.z*out[2]<0)[b,c]=[c,b];
   paint.setHex(color);
   for(const v of [a,b,c]){positions.push(...v);colors.push(paint.r,paint.g,paint.b)}
  }
  function quad(a,b,c,d,color,out){tri(a,b,c,color,out);tri(a,c,d,color,out)}
  build(tri,quad);
  geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geometry.computeVertexNormals();geometry.computeBoundingSphere();carvedHeadCache.set(name,geometry);
 }
 carvedHeadMaterial??=new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide,flatShading:true});
 const m=new THREE.Mesh(geometry,carvedHeadMaterial);m.name=name;parent.add(m);return m;
}
function makeCarvedHead(head){
 const eyes=[],tau=Math.PI*2;
 headPart(head,'Cheeks, jaw and ear cartilage',(tri,quad)=>{
  // Twelve planes across the brow and cheekbones, narrowing abruptly at the chin.
  const cross=[[0,-1],[.52,-.98],[.85,-.68],[1,-.1],[.92,.56],[.52,.88],[0,1],[-.52,.88],[-.92,.56],[-1,-.1],[-.85,-.68],[-.52,-.98]];
  const rows=[[-.206,.106,.114,-.06],[-.139,.19,.177,-.038],[-.041,.247,.225,-.011],[.061,.276,.244,0],[.168,.248,.221,.006],[.248,.186,.15,.02]];
  const rings=rows.map(([y,w,d,z])=>cross.map(([x,f])=>{
   // The chin hangs below the ear. Behind it the jaw turns up into the nape.
   const back=Math.max(0,f),jaw=1-THREE.MathUtils.smoothstep(y,-.18,.025);
   // Leave clearance beneath the side locks all the way around the temples.
   const temple=THREE.MathUtils.smoothstep(f,-.98,-.24)*THREE.MathUtils.smoothstep(y,.010,.145);
   return [x*w*(1-.14*jaw*back-.19*temple),y+.103*jaw*back,f*d*(1-.12*temple)+z-.038*jaw*back];
  }));
  const front=[0xc38c67,0xe4ab7e,0xedba8a,0xe3ab82,0xefc59d];
  const side=[0xae785c,0xd09a71,0xda9e75,0xc88b67,0xd9a380];
  for(let j=0;j<rings.length-1;j++)for(let i=0;i<12;i++){
   const n=(i+1)%12;const c=i===0||i===11?front[j]:side[j];
   quad(rings[j][i],rings[j][n],rings[j+1][n],rings[j+1][i],c,[cross[i][0]+cross[n][0],0,cross[i][1]+cross[n][1]]);
  }
  // A narrow ridge, tapered nostril planes and a closed mouth.
  const bridge=[0,.115,-.247],nose=[0,-.007,-.322],base=[0,-.041,-.26];
  for(const s of [-1,1]){
   const wing=[s*.047,-.023,-.262];
   tri(bridge,nose,wing,s<0?0xeac097:0xdca384,[s*.3,0,-1]);
   tri(nose,base,wing,0xb77d63,[0,-.5,-1]);
   tri([0,-.088,-.225],[s*.071,-.084,-.215],[s*.036,-.098,-.220],0xa77564,[0,0,-1]);
   // The upper edge disappears under the lock. Only the lobe and fold catch light.
   const ear=[[.270,.093,-.042],[.288,.111,.038],[.296,.083,.064],
    [.289,.011,.036],[.274,-.009,-.001],[.266,.033,-.043]].map(([x,y,z])=>[s*x,y,z]);
   const fold=[s*.299,.046,.002];
   for(let j=0;j<ear.length;j++)tri(ear[j],ear[(j+1)%ear.length],fold,
    [0xc38f6c,0xc38f6c,0xbb896a,0xd7a57e,0xd7a57e,0xc59572][j],[s,0,0]);
   const browA=[s*.047,.145,-.244],browB=[s*.184,.157,-.217],browC=[s*.208,.139,-.200],browD=[s*.060,.126,-.243];
   quad(browA,browB,browC,browD,0x514441,[s*.2,0,-1]);
  }
 });
 const hair=headPart(head,'Swept hair and cut nape',(tri,quad)=>{
  const n=14,stagger=[.03,-.01,.02,-.04,0,.036,-.018,.02,-.01,.012,-.034,.015,-.02,.01];
  // Comb the roots into the offset cap opening, leaving the ends at full volume.
  function underBrim([x,y,z]){
   const tuck=THREE.MathUtils.smoothstep(y,.12,.245);
   return [x*(1-.20*tuck)-.028*tuck,y-.018*tuck,z*(1-.22*tuck)+.018*tuck];
  }
  const hairRing=(i,y,w,d,z)=>underBrim([Math.sin(tau*i/n)*w,y,-Math.cos(tau*i/n)*d+z]);
  for(let i=0;i<n;i++){
   const j=(i+1)%n;
   const lower=k=>{
    const a=tau*k/n,rear=(1-Math.cos(a))/2;
    return hairRing(k,.18-.325*rear-.034*Math.sin(a)**2+stagger[k]*.58,.271,.237,.024);
   };
   const root=k=>hairRing(k,.263,.272,.242,.025);
   const tint=[0x44382f,0x514134,0x49392f,0x3c312b][i%4];
   const outward=[Math.sin(tau*(i+.5)/n),0,-Math.cos(tau*(i+.5)/n)];
   // Follow the curve behind the ear before narrowing into the cap.
   const middle=k=>{
    const rear=Math.max(0,-Math.cos(tau*k/n));
    const y=Math.max(.079,lower(k)[1]+.028);
    return hairRing(k,y,.287+.016*rear,.258,.024);
   };
   const temple=k=>hairRing(k,Math.max(.184,middle(k)[1]+.014),.294,.259,.021);
   quad(root(i),root(j),temple(j),temple(i),tint,outward);
   quad(temple(i),temple(j),middle(j),middle(i),tint,outward);
   quad(middle(i),middle(j),lower(j),lower(i),tint,outward);
  }
  // Locks are swept strips with one long, light-catching ridge, broad at the
  // parting and pointed at the chin or nape. These read in three-quarter view.
  function lock(a,b,r,tip,out,c1,c2){
   a=underBrim(a);b=underBrim(b);r=underBrim(r);tip=underBrim(tip);
   tri(a,b,r,c1,out);tri(a,r,tip,c2,out);tri(r,b,tip,c1,out);
  }
  lock([-.208,.222,-.188],[.035,.235,-.223],[-.056,.134,-.271],[-.047,.070,-.258],[0,0,-1],0x77583d,0x4e392c);
  lock([.004,.230,-.227],[.194,.214,-.197],[.126,.131,-.264],[.181,.083,-.238],[0,0,-1],0x846246,0x58402e);
  lock([.117,.248,-.201],[.23,.206,-.16],[.204,.15,-.214],[.229,.075,-.177],[.4,0,-1],0x65503c,0x423329);
  for(const s of [-1,1]){
   lock([s*.218,.201,-.154],[s*.278,.176,-.039],[s*.273,.076,-.123],[s*.226,-.102,-.132],[s,0,-.5],0x5c4739,0x423329);
   lock([s*.260,.144,.024],[s*.279,.112,.132],[s*.273,.044,.095],[s*.257,-.112,.115],[s,0,.2],0x40332b,0x594538);
   lock([s*.281,.167,-.068],[s*.286,.164,.128],[s*.311,.079,.026],
    [s*.294,-.012,.051],[s,0,.1],0x544133,0x45362c);
  }
  for(let i=-2;i<=2;i++){
   const x=i*.089,z=.280-.016*i*i,y=-.155+.012*i*i;
   lock([x-.057,.15,z-.012],[x+.049,.14,z+.003],[x+.012,.018,z+.021],[x-.022,y+(i%2)*.011,z-.035],[x,0,1],i%2?0x49392e:0x514034,0x41332a);
  }
 });
 const geometry=hair.geometry;
 if(!geometry.morphAttributes.position){
  const p=geometry.attributes.position,side=new Float32Array(p.count*3),fore=new Float32Array(p.count*3);
  for(let i=0;i<p.count;i++){
   // Ends lift in the breeze while the upper part stays tucked into the brim.
   const loose=1-THREE.MathUtils.smoothstep(p.getY(i),-.13,.15);
   side[i*3]=.11*loose*loose;
   fore[i*3+2]=.095*loose*loose;
  }
  geometry.morphTargetsRelative=true;
  geometry.morphAttributes.position=[new THREE.BufferAttribute(side,3),new THREE.BufferAttribute(fore,3)];
 }
 hair.updateMorphTargets();
 for(const s of [-1,1]){
  const socket=group(s*.114,.072,-.244,head);socket.rotation.y=-s*.19;
  headPart(socket,'Almond eye '+s,(tri,quad)=>{
   const inner=[-s*.073,-.002,.002],upper=[s*.009,.038,-.008],outer=[s*.077,.017,.004],lower=[s*.024,-.033,-.005];
   quad(inner,upper,outer,lower,0xe8dfbe,[0,0,-1]);
   tri(inner,[s*.01,.047,-.01],upper,0x78583c,[0,0,-1]);tri(upper,[s*.01,.047,-.01],outer,0x78583c,[0,0,-1]);
  });
  const iris=group(0,0,-.019,socket);
  headPart(iris,'Iris and pupil',(tri,quad)=>{
   quad([-.018,.031,0],[.019,.028,0],[.023,-.016,0],[-.014,-.026,0],0x4e777e,[0,0,-1]);
   quad([-.008,.022,-.003],[.009,.021,-.003],[.010,-.015,-.003],[-.007,-.019,-.003],0x30434a,[0,0,-1]);
  });
  eyes.push({socket,iris});
 }

 const hat=group(-.009,.224,.008,head);
 headPart(hat,'Flared kettle brim',(tri,quad)=>{
  const n=12;
  function edge(i,outer,under){
   const t=tau*i/n,x=Math.sin(t),z=Math.cos(t),front=Math.max(0,-z);
   const rise=front*front*.084;
   return [x*(outer?.408:.277),.050+(outer?-.095+rise:0)-(under?.012:0),
    z*(outer?.367+.052*front:.246)];
  }
  for(let i=0;i<n;i++){
   const j=(i+1)%n,a=edge(i,false,false),b=edge(j,false,false),c=edge(j,true,false),d=edge(i,true,false);
   quad(a,b,c,d,[0x465d3f,0x4a6342,0x506848,0x486040][Math.floor(i/3)%4],[0,1,0]);
   quad(d,c,edge(j,true,true),edge(i,true,true),0x35472f,[d[0],0,d[2]]);
   quad(edge(i,false,true),edge(j,false,true),edge(j,true,true),edge(i,true,true),0x2d3a28,[0,-1,0]);
  }
 });
 const pin=group(-.303,.061,-.07,hat);pin.name='Brass pin pivot';
 headPart(pin,'Stamped brass survey pin',(tri,quad)=>{
  // A small pear-shaped disc with a hanging tab; its axis of rotation is the tack.
  const rim=i=>{const a=tau*i/10;return [-.019*Math.cos(a),-.025+.049*Math.sin(a),.039*Math.cos(a)]};
  for(let i=0;i<10;i++)tri([-.014,-.015,-.005],rim(i),rim(i+1),i<5?0xdec181:0xad8644,[-.90,.17,-.52]);
  quad([-.003,-.056,-.012],[.003,-.054,.013],[.003,-.088,.010],[-.004,-.092,-.008],0xc79d58,[-1,0,-.1]);
 });
 headPart(hat,'Rear-set kettle crown',(tri,quad)=>{
  // Only the upper rear panels project beyond the lower bowl.
  const rings=[
   [.021,.297,.259,0],[.075,.296,.259,0],[.135,.276,.239,.026],
   [.207,.217,.186,.127],[.245,.122,.100,.132]
  ];
  const n=12;
  function point(j,i){
   const t=tau*i/n,x=Math.sin(t),z=Math.cos(t),[h,w,d,sweep]=rings[j];
   return [x*w,h-.011*x,z*d+sweep*Math.max(z,0)**2];
  }
  const dyes=[0x34482f,0x455f3e,0x4d6844,0x57744c];
  for(let j=0;j<rings.length-1;j++)for(let i=0;i<n;i++){
   const k=(i+1)%n,t=tau*(i+.5)/n;
   quad(point(j,i),point(j,k),point(j+1,k),point(j+1,i),dyes[j],[Math.sin(t),.45,Math.cos(t)]);
  }
  for(let i=0;i<n;i++)tri(point(4,i),point(4,(i+1)%n),[0,.255,.035],0x57744c,[0,1,0]);
 });
 return {eyes,hat,pin,hair};
}
