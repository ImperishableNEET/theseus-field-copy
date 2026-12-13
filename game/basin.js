// The basin is generated once per cartridge. Only completed visits reshape a ruin.
const basinKey=typeof serviceCartridge==='undefined'?'eye-cartridge-basin-v1':'mio-service-basin-v1';
const sites=[
 {id:'well',name:'The Mouth of Salt',x:-33,z:-12,ink:0x829f98},
 {id:'bells',name:'The Bell Foundry',x:29,z:-28,ink:0xad7153},
 {id:'tomb',name:'The Cartographer’s Tomb',x:-21,z:-59,ink:0xa28399}
];
const peak={x:24,z:-77};
let record, nightSky=false, ruins=[], visit=null,viewAngle=0,stairTravel=0,lastBearing=0;
const turn=Math.PI*2,stairLength=turn*1.5;
let fieldTales;
function loadBasin(){
 if(record)return;
 try{record=JSON.parse(localStorage.getItem(basinKey))}catch{}
 if(!record||!Number.isInteger(record.seed))record={seed:Math.floor(Math.random()*4294967296),ascents:0};
 if(!record.places||typeof record.places!=='object'||Array.isArray(record.places))record.places={};
 const defaults={west:0,east:0,flank:0,middle:0,read:0,lastSide:1};
 for(const {id} of sites){
  let place=record.places[id];
  if(!place||typeof place!=='object'||Array.isArray(place))place=record.places[id]={};
  for(const [key,value] of Object.entries(defaults)){
   if(!Number.isFinite(place[key]))place[key]=value;
  }
 }
 if(!Array.isArray(record.items))record.items=[];
 initFrontierSave();
 initFieldConfluences();
 initCrossingGalleries();
 initWorkedFords();
 const tales=new URLSearchParams(location.search).get('tales');
 const debug=window.fieldTaleDebug??(tales==='1');
 const mode=window.fieldTaleMode??tales;
 let battery=null;
 try{battery=window.localStorage}catch{}
 const guest=mode==='host'?null:window.makeFieldTaleGuest?.();
 fieldTales=new window.TaleRecorder(record.seed,battery,debug,guest);
 if(debug||mode==='host'||mode==='guest')window.installTalePanel(fieldTales,()=>conductor);
 saveBasin();
}
function saveBasin(){try{localStorage.setItem(basinKey,JSON.stringify(record))}catch{}}
function favored(m){return m.east===m.west?m.lastSide:m.east>m.west?1:-1}
function visits(m){return m.east+m.west}
// Shared, untextured field trees. Each face carries its own cut of light.
function datePalmGeometry(){
 return geo('well date palm',()=>{
  const positions=[],colors=[];
  function face(a,b,c,tint){
   const ink=new THREE.Color(tint);
   positions.push(...a,...b,...c);
   for(let n=0;n<3;n++)colors.push(ink.r,ink.g,ink.b);
  }
  function ring(x,y,z,r,n){
   return Array.from({length:n},(_,i)=>[x+r*Math.cos(turn*i/n),y,z+r*Math.sin(turn*i/n)]);
  }
  function join(lower,upper,tint){
   for(let i=0;i<lower.length;i++){
    const j=(i+1)%lower.length;
    face(lower[i],upper[i],lower[j],tint);face(lower[j],upper[i],upper[j],tint);
   }
  }
  const foot=ring(-.12,0,0,.25,5),knee=ring(.16,1.92,.07,.19,5);
  const bud=[-.48,3.95,.11];join(foot,knee,0x72583f);join(knee,ring(...bud,.15,5),0x937052);
  for(let i=0;i<9;i++){
   const angle=i*2.4,dx=Math.cos(angle),dz=Math.sin(angle),length=1.85+.49*Math.cos(i*2.7);
   const dried=i===3||i===7;
   function leaf(t,side,h){return [bud[0]+dx*length*t-dz*side,h,bud[2]+dz*length*t+dx*side]}
   const arch=dried?3.82:4.36+.30*Math.sin(i);
   const spine=leaf(.49,0,arch),left=leaf(.41,.30,arch-.16),right=leaf(.51,-.27,arch-.20);
   const tip=leaf(1.12,0,dried?2.52:3.36+.37*Math.sin(i*2));
   const light=dried?0x9d8451:0x83894d,shade=dried?0x786443:0x536742;
   face(bud,left,spine,light);face(bud,spine,right,shade);
   face(left,tip,spine,light);face(spine,tip,right,shade);
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.computeVertexNormals();return g;
 });
}
function palm(x,z,size){
 solid(x-.12*size,z,.44*size,.42*size);
 const key='well palm leaves';
 if(!materials.has(key))materials.set(key,new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide}));
 const tree=new THREE.Mesh(datePalmGeometry(),materials.get(key));tree.scale.setScalar(size);
 tree.rotation.y=Math.sin(x*.41+z)*.7;tree.position.set(x,sandHeight(x,z),z);world.add(tree);
}
const terrainAnchors=[...sites,peak,{x:0,z:12}];
function duneHeight(x,z){
 const seedPhase=(record.seed%4093)*.013;
 const wind=x*.86+z*.51,along=-x*.51+z*.86;
 const bend=6*Math.sin(along*.028+seedPhase)+3*Math.sin(along*.061+.7);
 const u=(wind+bend)*.092+seedPhase;
 // A long stoss slope climbs to a narrow slip face. Break each crest along its length.
 const ripple=.5+.5*Math.sin(u-.52*Math.cos(u));
 const length=.56+.44*Math.sin(along*.021+seedPhase*.4)**2;
 const dune=(1.5+6.8*ripple*ripple)*length;
 // The wadi crosses the prevailing wind and cuts through consecutive dune crests.
 const wash=Math.abs(32*Math.sin(z*.015+seedPhase)+12*Math.sin(z*.041)+48*Math.sin(x*.016+seedPhase*.3));
 const channel=blendAt(wash,2.8,15);
 const sand=.28+channel*dune;
 const v=latitude(x,z),wet=blendAt(v,300,405),chalk=blendAt(v,595,710);
 const hummock=.5+.5*Math.sin(x*.053+z*.082+1.5*Math.sin(z*.034+seedPhase));
 const marsh=-.04+2.7*hummock*hummock;
 // Chalk terraces have horizontal treads separated by rounded scarps.
 const rise=.5+.5*Math.sin(wind*.038+1.21*Math.sin(along*.023+seedPhase));
 const shelf=.66+2*blendAt(rise,.18,.37)+3.1*blendAt(rise,.48,.68)+3.6*blendAt(rise,.77,.96);
 let height=THREE.MathUtils.lerp(THREE.MathUtils.lerp(sand,marsh,wet),shelf,chalk);
 height=applyFrontierRelief(provinceRelief(x,z,wet,chalk,height),x,z);
 for(const s of terrainAnchors){
  const d=Math.max(Math.abs(x-s.x),Math.abs(z-s.z));
  if(d<30)height*=blendAt(d,12,30);
 }
 // A low bank with a western gap hides the oasis on the first approach.
 const bank=3.9*Math.exp(-(((x-1.8+.38*(z-16))/10)**2+((z-15)/3.2)**2));
 return height+bank;
}
const groundGrid=32,groundPitch=tileSize/groundGrid;
function localDuneHeight(x,z,gate){
 const raw=duneHeight(x,z),d=Math.hypot(x-gate.x,z-gate.z);
 return d<54?THREE.MathUtils.lerp(.12,raw,blendAt(d,24,54)):raw;
}
function lampBankHeight(site,gate){
 return evaluationRise(site.x,site.z,lakeBank(site.x,site.z,localDuneHeight(site.x,site.z,gate)));
}
const weirRoutes=new Map(),weirRouteTiles=new Map();
function weirCourse(route,d){
 if(route.parent)return tributaryCourse(route,d);
 return route.bend*(1-Math.cos(d*.063))+route.sway*Math.sin(d*.105);
}
function weirLevelAt(route,d){
 const fall=route.parent?THREE.MathUtils.lerp(route.parent.fall,route.fall,blendAt(-d,0,16)):route.fall;
 return route.level-fall*d;
}
function weirPoint(route,d,side=0){
 const dx=route.parent?(weirCourse(route,d+.35)-weirCourse(route,d-.35))/.7:
  route.bend*.063*Math.sin(d*.063)+route.sway*.105*Math.cos(d*.105);
 const yaw=Math.atan2(dx,route.direction);
 const halfWidth=route.parent?tributaryWidth(route,d):4.8+2.8*Math.exp(-((d-route.spring)**2)/42)-1.15*Math.exp(-((d-route.crossing)**2)/48)
  +1.05*Math.exp(-((d+3)**2)/64)+.5*Math.sin(d*.16+route.phase)+
  (route.tributary?.join!==undefined ? .74*blendAt(d,route.tributary.join-2,route.tributary.join+11) : 0);
 return {x:route.site.x+weirCourse(route,d)+side*Math.cos(yaw),z:route.site.z+route.direction*d-side*Math.sin(yaw),
  y:weirLevelAt(route,d),halfWidth,yaw};
}
function weirRoute(site){
 if(site?.kind!==8&&site?.kind!==13)return null;
 const key=record.seed+'/'+site.id;
 if(weirRoutes.has(key))return weirRoutes.get(key);
 const [,i,j]=site.id.split('/').map(Number);
 const gate=reedGate(),direction=site.z<gate.z-45?-1:1;
 const route={site,direction,start:-59,spring:-51,crossing:-26,end:61,fall:.022,
  bend:(tileNoise(i,j,431)-.5)*17,sway:(tileNoise(i,j,432)-.5)*8,phase:tileNoise(i,j,433)*turn};
 shapeFrontierWeir(route,gate);
 const grade=(d)=>{
  const p=weirPoint(route,d);
  return lampBankHeight(p,gate);
 };
 route.level=route.catchment?Math.min(grade(0)-.12,grade(route.spring)-.40+route.fall*route.spring,
  grade(43)+.43+route.fall*43):Math.min(grade(0)-.12,grade(-51)-.54,grade(43)+.58);
 const points=[route.start,route.end];
 for(let d=route.start;d<=route.end;d+=3)points.push(d);
 const xs=points.map(d=>site.x+weirCourse(route,d));
 const start=site.z+route.start*route.direction,end=site.z+route.end*route.direction;
 route.bounds=[Math.min(...xs)-30,Math.max(...xs)+30,Math.min(start,end)-6,Math.max(start,end)+6];
 route.tributary=planFieldTributary(route,i,j,gate);
 const fork=route.tributary?.bounds;
 if(fork)route.bounds=[Math.min(route.bounds[0],fork[0]),Math.max(route.bounds[1],fork[1]),
  Math.min(route.bounds[2],fork[2]),Math.max(route.bounds[3],fork[3])];
 weirRoutes.set(key,route);
 return route;
}
function tileWeirRoutes(i,j){
 const key=i+','+j;
 if(weirRouteTiles.has(key))return weirRouteTiles.get(key);
 const routes=[],x=i*tileSize,z=j*tileSize,pad=tileSize*.5+groundPitch;
 for(let a=i-1;a<=i+1;a++)for(let b=j-1;b<=j+1;b++){
  const route=weirRoute(remoteSite(a,b));
  if(route&&x+pad>=route.bounds[0]&&x-pad<=route.bounds[1]&&z+pad>=route.bounds[2]&&z-pad<=route.bounds[3])routes.push(route);
 }
 weirRouteTiles.set(key,routes);
 return routes;
}
function pruneWeirRoutes(i,j){
 for(const key of weirRouteTiles.keys()){
  const [a,b]=key.split(',').map(Number);
  if(Math.abs(a-i)>4||Math.abs(b-j)>4)weirRouteTiles.delete(key);
 }
 for(const key of weirRoutes.keys()){
  const [,,a,b]=key.split('/');
  if(Math.abs(a-i)>5||Math.abs(b-j)>5)weirRoutes.delete(key);
 }
}
function weirSection(route,x,z){
 const d=(z-route.site.z)*route.direction;
 if(d<route.start||d>route.end)return null;
 const p=weirPoint(route,d),side=(x-p.x)*Math.abs(Math.cos(p.yaw));
 const r=Math.abs(side),bank=p.halfWidth+(route.parent?5.5:11)+4*Math.exp(-((d-route.crossing)**2)/42);
 const reach=blendAt(d,route.start,route.start+6)*(route.parent?1-blendAt(d,-3,route.end):1-blendAt(d,route.end-15,route.end));
 if(r>=bank||reach===0)return null;
 const influence=reach*(1-blendAt(r,p.halfWidth+1,bank));
 return {d,side,r,bank,reach,influence,y:p.y,halfWidth:p.halfWidth,crossing:route.crossing,barSide:route.sway<0?-1:1};
}
function groundWeir(x,z,routes){
 let best=null;
 for(const route of terrainChannelRoutes(routes)){
  const s=weirSection(route,x,z);
  if(s&&(!best||s.influence>best.influence))best=s;
 }
 return best;
}
function channelGrade(stream,grade){
 const {d,r,halfWidth,influence,y}=stream;
 const shelf=blendAt(r,halfWidth*.57,halfWidth+1.6);
 const riffle=.06*Math.sin(d*.58+r*.34)+.045*Math.sin(d*.23-r*.73);
 return THREE.MathUtils.lerp(grade,y+THREE.MathUtils.lerp(-.55+riffle,.28,shelf),influence);
}
function terrainVertex(x,z,site,routes,stream){
 const gate=reedGate();
 const i=Math.floor(x/tileSize+.5),j=Math.floor(z/tileSize+.5);
 if(site===undefined)site=remoteSite(i,j);
 if(routes===undefined)routes=tileWeirRoutes(i,j);
 if(stream===undefined)stream=groundWeir(x,z,routes);
 let h=localDuneHeight(x,z,gate);
 if(site&&site.kind!==8&&site.kind!==13){
  const d=Math.hypot(x-site.x,z-site.z);
  if(d<28){
   const settled=localDuneHeight(site.x,site.z,gate);
   const tidal=frontierWeight(frontierLand(site.x,site.z),'tidal');
   const pad=tidal>.54?Math.max(.36,settled):settled;
   h=THREE.MathUtils.lerp(pad,h,blendAt(d,tidal>.54?11:16,tidal>.54?20:28));
  }
 }
 const grade=quarryGrade(x,z,freightEarthwork(x,z,evaluationRise(x,z,lakeBank(x,z,h))));
 if(stream){
  let bed=channelGrade(stream,grade),tributaryBed=Infinity;
  const channels=terrainChannelRoutes(routes);
  for(const route of channels)if(channels.length>1){
   const other=weirSection(route,x,z);
   if(!other)continue;
   const candidate=channelGrade(other,grade);
   bed=Math.min(bed,candidate);
   if(route.parent&&other.r<other.halfWidth+1)tributaryBed=Math.min(tributaryBed,candidate);
  }
  return Math.min(tributaryBed,fordGround(routes,x,z,bed));
 }
 if(site?.kind!==3||Math.abs(x-site.x)>19||Math.abs(z-site.z)>19)return fordGround(routes,x,z,grade);
 const dx=(x-site.x)/site.scale,dz=(z-site.z)/site.scale;
 const cs=Math.cos(site.angle),sn=Math.sin(site.angle);
 const r=Math.hypot((cs*dx-sn*dz)/6.4,(sn*dx+cs*dz)/4.9);
 if(r>=1.22)return grade;
 const center=lampBankHeight(site,gate);
 return THREE.MathUtils.lerp(center-.54,grade,blendAt(r,.37,1.22));
}
// Sample precisely the two rendered triangles under the surveyor and every grounded prop.
// The fallback uses the same lattice before the tile is streamed or after unloading.
function sandHeight(x,z){
 const i=Math.floor(x/tileSize+.5),j=Math.floor(z/tileSize+.5);
 const gx=(x-(i-.5)*tileSize)/groundPitch,gz=(z-(j-.5)*tileSize)/groundPitch;
 const ix=Math.min(groundGrid-1,Math.floor(gx)),iz=Math.min(groundGrid-1,Math.floor(gz)),fx=gx-ix,fz=gz-iz;
 const heights=loadedTiles.get(i+','+j)?.heights;
 function vertex(u,v){
  return heights?heights[(iz+v)*(groundGrid+1)+ix+u]:terrainVertex((i-.5)*tileSize+(ix+u)*groundPitch,(j-.5)*tileSize+(iz+v)*groundPitch);
 }
 const east=vertex(1,0),south=vertex(0,1);
 if(fx+fz<=1)return vertex(0,0)*(1-fx-fz)+east*fx+south*fz;
 return vertex(1,1)*(fx+fz-1)+east*(1-fz)+south*(1-fx);
}
let sandGrain;
function rippleTexture(){
 if(sandGrain)return sandGrain;
 const c=document.createElement('canvas');c.width=c.height=128;
 const ctx=c.getContext('2d'),data=ctx.createImageData(128,128);
 for(let y=0;y<128;y++)for(let x=0;x<128;x++){
 const wave=Math.sin(y*turn/16+.9*Math.sin(x*turn/128)+.25*Math.sin(x*turn/32));
 const shade=234+11*wave+3*Math.sin((x*47+y*31)*turn/128);
 const k=4*(y*128+x);data.data.set([shade,shade,shade,255],k);
 }
 ctx.putImageData(data,0,0);sandGrain=new THREE.CanvasTexture(c);sandGrain.wrapS=sandGrain.wrapT=THREE.RepeatWrapping;sandGrain.repeat.set(19,20);return sandGrain;
}
function ruin(site){
 const {x,z,ink}=site,m=record.places[site.id];
 const cut=(dx,y,dz,w,h,d,color,style=site.id)=>cutStone(x+dx,y,z+dz,w,h,d,color,world,style);
 const wallColor={well:0xb7ae91,bells:0xa48669,tomb:0x9f948a}[site.id];
 const wall=(dx,dz,w,h,d)=>{const block=cut(dx,h/2-.1,dz,w,h,d,wallColor);solid(x+dx,z+dz,w,d);return {block,body:obstacles.at(-1)}};
 wall(-8,0,.8,2.3,13);wall(8,0,.8,2.1,13);if(site.id==='tomb'){wall(-2.75,-6.2,10.5,2.5,.8);wall(7.1,-6.2,1.8,2.5,.8)}
 else wall(0,-6.2,16,2.5,.8);
 wall(-7,6,2,1.5,.9);wall(7,6,2,1.5,.9);
 const partition=wall(0,6,6.8,2,.9);
 for(const s of [-1,1]){const post=cut(s*6,1.25,6,.5,2.6,.72,ink,'monolith');post.rotation.z=s*.09;solid(x+s*6,z+6,.5,.72)}
 const nails=[];
 for(let i=0;i<9;i++)nails.push(cone(x+(i%3-1)*.58,.3,z+Math.floor(i/3)*.57,.18,1.45,0x51483f));
 const paving=box(x,-.5,z+.5,2.7,.19,4,ink);
 // The well has an open mouth. The other two inscriptions sit on solid altars.
 const altar=site.id==='well'?null:cut(0,.69,-3.8,2,1.42,1.35,ink,'monolith');
 if(altar)solid(x,z-3.8,2,1.35);
 if(site.id==='well'){
  const well=geo('salt well coping and arch',()=>{
   const pos=[],norm=[],colors=[];
   function wedge(a,b,outer,inner,depth,flat,tint){
    const path=new THREE.Shape();
    for(const [i,[r,t]] of [[outer,a],[outer,b],[inner,b],[inner,a]].entries()){
     const px=r*Math.cos(t),py=r*Math.sin(t);if(i)path.lineTo(px,py);else path.moveTo(px,py);
    }
    path.closePath();
    const part=new THREE.ExtrudeGeometry(path,{depth,bevelEnabled:true,bevelThickness:.032,bevelSize:.032,bevelSegments:1,curveSegments:1});
    if(flat){part.rotateX(-Math.PI/2);part.scale(1,1,.61);part.translate(0,.03,0)}
    else{part.scale(1,.95,1);part.translate(0,.52,-.66)}
    pos.push(...part.attributes.position.array);norm.push(...part.attributes.normal.array);
    const c=new THREE.Color(tint);for(let n=0;n<part.attributes.position.count;n++)colors.push(c.r,c.g,c.b);
    part.dispose();
   }
   const shades=[0xa8a489,0xbdb497,0x999981,0xc1b799,0xaca48a];
   for(let i=0;i<14;i++)wedge(i*turn/14+.017,(i+1)*turn/14-.017,2.54,1.95,.61+(i%3)*.025,true,shades[i%5]);
   for(let i=0;i<9;i++)wedge(i*Math.PI/9+.018,(i+1)*Math.PI/9-.018,i===4?2.65:2.51,2.04,.52,false,shades[(i+2)%5]);
   const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(norm,3));g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));return g;
  });
  if(!materials.has('salt coping'))materials.set('salt coping',new THREE.MeshLambertMaterial({vertexColors:true}));
  const ring=new THREE.Mesh(well,materials.get('salt coping'));ring.position.set(x,0,z-4.25);world.add(ring);
  // A compact stepped footprint follows the ellipse and leaves the front lip approachable.
  solid(x,z-4.25,3.5,2.68);solid(x,z-4.25,4.86,1.68);
  rock(x,.22,z-4.25,2.05,.07,1.19,0x42615a);palm(x-9.4,z-3,1.22);
 }else if(site.id==='bells'){
  for(const side of [-1,1]){
   const dx=side*3.4;
   cut(dx,.57,-4,1.28,1.25,1.14,0x896c57);solid(x+dx,z-4,1.28,1.14);
   cut(dx,3.33,-4,.78,4.8,.89,0xb79879);
   cut(dx,5.59,-4,1.4,.43,1.27,0x967758);
   const brace=cut(dx-side*.56,5.77,-4,1.75,.36,.71,0x685749,'monolith');brace.rotation.z=side*.68;
  }
  cut(0,6.28,-4,7.95,.59,1.06,0x796654,'monolith');
  const bellGeo=geo('foundry bell casting',()=>{
   const outline=[[.28,.23],[.38,.24],[.41,.12],[.40,.02],[.45,-.24],[.56,-.47],[.72,-.62],[.77,-.64],[.78,-.73],[.65,-.70],[.50,-.53],[.35,-.20]];
   return new THREE.LatheGeometry(outline.map(([r,y])=>new THREE.Vector2(r,y)),12);
  });
  for(const side of [-1,0,1]){
   const dx=side*1.99,drop=side===0?.26:side*.11;
   box(x+dx,5.71+drop/2,z-4,.17,1.15-drop,.22,0x51463c);
   const scale=side<0?.78:side>0?.96:1.20;
   const bell=mesh(bellGeo,side===0?0x92805a:0x737d69,x+dx,5.04+drop,z-4);bell.scale.setScalar(scale);
   rock(x+dx,4.95+drop-.71*scale,z-4,.14,.24,.14,0x4c443c);
  }
 }else{
  // A cut diamond pierces the central stele. The long split is visible against the sky.
  const seal=geo('chart stele',()=>{
   const face=new THREE.Shape();face.moveTo(-.76,0);face.lineTo(.76,0);face.lineTo(.69,2.93);face.lineTo(.35,3.30);face.lineTo(.08,3.91);face.lineTo(-.61,3.43);face.lineTo(-.73,2.59);face.closePath();
   const eye=new THREE.Path();eye.moveTo(0,3.42);eye.lineTo(.31,3.02);eye.lineTo(-.02,2.74);eye.lineTo(-.34,3.06);eye.closePath();face.holes.push(eye);
   const g=new THREE.ExtrudeGeometry(face,{depth:.52,bevelEnabled:true,bevelSegments:1,bevelSize:.065,bevelThickness:.065});g.translate(0,0,-.26);return g;
  });
  for(let i=0;i<3;i++){
   const dx=-3+i*2,height=[.91,1.57,1.24][i];
   const stela=mesh(seal,[0x8a7e83,0xb1a091,0x817984][i],x+dx,-.05,z-5.6);
   stela.scale.y=height;stela.rotation.z=(i-1)*.065;solid(x+dx,z-5.6,1.45,.65);
   // Thin mineral inlays climb the stones in a stair-shaped survey line.
   const run=box(-.10,2.35,.339,.74,.095,.025,0x65565a,stela);run.rotation.z=.28;
   box(.25,2.52,.34,.065,.24,.025,0xa0775f,stela);
  }
 }
 const stone=box(x,.025,z-1.95,2.4,.12,1.15,ink);
 const r={site,m,partition,paving,nails,altar,stone,armed:true,safe:false};ruins.push(r);if(site.id!=='tomb')buildBrushBell(r);shapeRuin(r);
 target(stone.position.x,z-2.3,'E · '+({well:'Listen at the well',bells:'Ring the hollow bell',tomb:'Read the map stone'}[site.id]),()=>{
 if(visit?.ruin===r)visit.read=true;
 tone({well:147,bells:294,tomb:196}[site.id],1.2);
 tell({well:'Through the water you see a ceiling. Sand falls upward against it.',bells:'Two bells answer from the north. The third answers from under your feet.',tomb:'Beyond the copper bells, the narrow end of a mountain touches the sand.'}[site.id],5);
 },2.4);r.inscription=targets.at(-1);
 placeRuinKit(site);
}
function placeRuinKit(site){
 const name={well:'Lantern',bells:'Charm'}[site.id];
 if(!name||inventory.includes(name))return;
 const x=site.x-4.8,z=site.z+.65;
 cutStone(x,.30,z,.74,.61,.72,0x928572,world,'monolith');solid(x,z,.74,.72);
 const kit=group(x,.65,z);
 if(name==='Lantern'){
  box(0,.20,0,.24,.31,.22,0xc8ae79,kit);
  for(const side of [-1,1])box(side*.132,.19,0,.034,.39,.23,0x514e42,kit);
  box(0,.39,0,.32,.08,.29,0x645d48,kit);
  mesh(geo('kit lamp bail',()=>new THREE.TorusGeometry(.103,.017,4,10)),0x82745a,0,.50,0,kit);
 }else{
  mesh(geo('kit charm loop',()=>new THREE.TorusGeometry(.13,.024,4,8)),0x9a7857,0,.10,0,kit).rotation.x=Math.PI/2;
  rock(0,.077,.177,.090,.067,.114,0x799694,kit);
 }
 target(x,z,'E · Take '+name,()=>{
  if(inventory.includes(name))return;
  inventory.push(name);record.items=inventory.slice();saveBasin();kit.visible=false;
  targets=targets.filter(t=>t!==pickup);slots();tone(360,.16);
  if(name==='Lantern')carryLantern();
 });
 const pickup=targets.at(-1);
}
function carryLantern(){
 if(!inventory.includes('Lantern'))return;
 const lamp=new THREE.PointLight(0xffba79,6,6);lamp.name='Carried lantern';lamp.visible=lanternLit;lamp.position.set(-.24,1.12,.12);hero.add(lamp);
}
function shapeRuin(r){
 const {site,m,partition,paving,nails,stone}=r,side=favored(m),n=visits(m);
 // Widen the favored opening and keep the other opening traversable.
 const w=n?5.4:6.8,offset=n?-side*1.2:0;
 partition.block.position.x=partition.body.x=site.x+offset;partition.block.scale.x=partition.body.w=w;
 r.safe=m.middle>0&&m.middle>=m.flank;
 paving.position.y=r.safe?.08:-.5;
 nails.forEach(t=>t.visible=!r.safe);
 stone.position.x=site.x+(n&&m.read?side*2.9:0);
 if(r.inscription)r.inscription.x=stone.position.x;
 // Someone who took the long way finds a worn, recessed side lane on return.
 if(!r.lane)r.lane=box(site.x,-.5,site.z+.5,2.2,.12,8.8,site.ink);
 r.lane.position.set(site.x+side*4,m.flank>m.middle?.012:-.5,site.z+.5);
 if(m.flank>m.middle){partition.block.scale.x=partition.body.w=4.4;partition.block.position.x=partition.body.x=site.x-side*1.8}
 if(r.bell)placeBrushBell(r);
}
function finishVisit(){
 if(!visit)return;
 const {ruin:r,side,route,read}=visit;
 r.m[side<0?'west':'east']++;r.m.lastSide=side;
 if(route)r.m[route]++;if(read)r.m.read++;
 saveBasin();shapeRuin(r);bakeRuinLight(r);visit=null;
}
function updateBasin(dt){
 const p=hero.position,ground=fieldStandingHeight(p.x,p.z);
 p.y+=ground+(riding&&!riding.jump&&!riding.iceExit?horseBuoyancy(horseDepth(p.x,p.z,ground)):0);
 groundFieldShadow();
 updateLandingBell(dt);
 for(const r of ruins){
 if(r.bell)touchBrushBell(r,dt);
 const dx=p.x-r.site.x,dz=p.z-r.site.z;
 if(visit?.ruin===r){
 if(Math.hypot(dx,dz)>24){finishVisit();$('area').textContent='The salt basin';continue}
 if(!visit.route&&dz<1.4&&Math.abs(dx)<7.55&&dz>-4)visit.route=Math.abs(dx)<1.55?'middle':'flank';
 }
 if(!visit&&Math.abs(dx)<7.55&&dz<5.1&&dz>-5.7){
 visit={ruin:r,side:dx<0?-1:1,route:null,read:false};$('area').textContent=r.site.name;
 }
 const up=Math.sin(elapsed*2.1+r.site.x);
 r.nails.forEach(n=>n.position.y=-.64+Math.max(0,up)*1.04);
 if(!r.safe&&Math.abs(dx)<1.3&&dz>-.35&&dz<1.65&&up>.54){
 if(visit)visit.route='middle';
 p.z=r.site.z+2.1;noise(.16,.034);
 }
 }
 updateFerry(dt);surveyDesert(p,dt);updateHorizon(p);viewLakeside(p);
}
let towerBody;
const farLandmarkPosition=new THREE.Vector3();
function registerFarLandmark(node,{radius,fadeStart=117,fadeEnd=161}){
 const materials=new Map();
 node.traverse(part=>{
  if(!part.isMesh||Array.isArray(part.material))return;
  const original=part.material;
  part.material=original.clone();
  part.userData.landmarkMaterial=true;
  materials.set(part.material,{opacity:original.opacity,transparent:original.transparent});
 });
 const entry={node,radius,fadeStart,fadeEnd,materials,opacity:1,visibleSince:null};
 (world.userData.farLandmarks??=[]).push(entry);
 return entry;
}
function unregisterFarLandmark(entry){
 const landmarks=world.userData.farLandmarks;
 const index=landmarks?.indexOf(entry)??-1;
 if(index>=0)landmarks.splice(index,1);
 for(const material of entry.materials.keys())material.dispose();
}
function landmarkLandLoaded(x,z,landX,landZ){
 const key=(x,z)=>Math.floor(x/tileSize+.5)+','+Math.floor(z/tileSize+.5);
 const steps=Math.ceil(Math.hypot(landX-x,landZ-z)/(tileSize*.4));
 if(!loadedTiles.has(key(landX,landZ)))return false;
 for(let i=0;i<steps;i++){
  const t=i/steps;
  if(!loadedTiles.has(key(x+(landX-x)*t,z+(landZ-z)*t)))return false;
 }
 return true;
}
function updateFarLandmarks(){
 const visible=[];
 const {x,z}=camera.position;
 for(const entry of world?.userData.farLandmarks??[]){
  const {node,fadeStart,fadeEnd,materials}=entry;
  const place=node.getWorldPosition(farLandmarkPosition);
  const distance=Math.hypot(x-place.x,z-place.z);
  const clear=distance<fadeEnd&&landmarkLandLoaded(x,z,place.x,place.z);
  if(clear)entry.visibleSince??=elapsed;
  else entry.visibleSince=null;
  // Keep distance fading independent of the fade that starts when the land loads.
  const distanceAlpha=1-blendAt(distance,fadeStart,fadeEnd);
  const arrivalAlpha=clear?blendAt(elapsed-entry.visibleSince,0,.42):0;
  const opacity=Math.round(64*distanceAlpha*arrivalAlpha)/64;
  node.visible=opacity>0;
  if(!node.visible)continue;
  visible.push(entry);
  if(entry.opacity===opacity)continue;
  entry.opacity=opacity;
  for(const [material,original] of materials){
   const translucent=original.transparent||opacity<1;
   if(material.transparent!==translucent){material.transparent=translucent;material.needsUpdate=true}
   material.opacity=original.opacity*opacity;
  }
 }
 return visible;
}
function invertedTower(){
 const baseHeight=sandHeight(peak.x,peak.z);
 const g=towerBody=group(peak.x,baseHeight,peak.z);
 g.name='Inverted pyramid';
 for(let tier=0;tier<3;tier++){
 const base=tier*14+2;
 for(let i=0;i<8;i++){
 const width=2.5+i*(tier*.11+1.65);
 box(0,base+i*1.55,0,width,1.56,width,i%2?0x736e64:0x857968,g,true);
 }
 }
 solid(peak.x,peak.z,2.35,2.35);
 for(const side of [-1,1]){
  const pier=sandHeight(peak.x+side*2.2,peak.z+3)-baseHeight;
  box(side*2.2,pier+1.23,3,.75,2.7,.9,0x776960,g,true);
  box(side*2.2,pier+.09,3,1.06,.28,1.12,0x64594f,g,true);
 }
 const threshold=sandHeight(peak.x,peak.z+3.4)-baseHeight;
 box(0,threshold-.025,3.4,2.6,.21,.76,0x827762,g,true);
 registerFarLandmark(g,{radius:12});
 target(peak.x,peak.z+3.4,'E · Enter the inverted pyramid',()=>{finishVisit();pyramid()},3);
}
function desert(night=false,spawn=null){
 const wasBasin=record!==undefined;
 loadBasin();record.items=inventory.slice();saveBasin();rememberShore(true);reset('desert');startFieldTime(night);nightSky=night;viewAngle=0;ruins=[];visit=null;
 seed=record.seed;lights(night?0xbac8e6:0xffe6bf,night?1.12:1.78);
 const sky=night?0x434c66:0xceb699;scene.background=new THREE.Color(sky);scene.fog=new THREE.FogExp2(sky,.0085);
 resetExpanse();conductor=null;
 prepareTerrainFrontier(Math.floor((spawn?.x??0)/tileSize+.5),Math.floor((spawn?.z??23)/tileSize+.5));
 makeLakeside();buildFerry();invertedTower();
 evaluationWest=ferry.docks[0].stop.x<ferry.docks[1].stop.x?0:1;
 buildEvaluationLandscape(evaluationWest);
 intakeShore=buildIntakeShore(enterIntake);buildLakeNavigation();
 for(const site of sites){
  const first=world.children.length;ruin(site);dressCourt(site);
  const built=ruins.at(-1);built.casters=world.children.slice(first);bakeRuinLight(built);
 }
 buildCrossingDoors();
 const oasisGrass=[];oasisSurface=rock(-6,.09,8.4,6.6,.18,3.6,0x466c6b);
 for(let i=0;i<17;i++){
 const a=2.45+i*.22,x=-6+5.6*Math.cos(a),z=8.4+3*Math.sin(a);
 rock(x,.13,z,.58,.32,.44,0x968567);
 oasisGrass.push({x,z,h:.95+(i%4)*.13});
 }
 rippleMaterial(oasisSurface.material);plantGrass(world,oasisGrass);
 palm(-8,8,1.3);palm(-10.7,11,.78);
 for(let i=0;i<95;i++){
 const x=random()*164-82,z=random()*156-98;
 if(sites.some(s=>Math.abs(x-s.x)<12&&Math.abs(z-s.z)<12)||Math.hypot(x,z-12)<10||Math.hypot(x-peak.x,z-peak.z)<9)continue;
 const h=.2+random()*.48;if(freightGroundWeight(x,z)>.69||quarryBed(x,z)||settlementReserve(x,z))continue;
 rock(x,sandHeight(x,z)-.18,z,h*2,h,h*1.36,0xa38968);
 }
 // Half-buried stelae give the bells and the pyramid a line of approach.
 for(let i=0;i<9;i++){
 const t=i/8,x=28+Math.sin(t*7)*4,z=-40-t*30;
 solid(x,z,.72,.6);const h=.95+random()*2.3;box(x,sandHeight(x,z)+h*.5-.15,z,.72,h,.6,0x92816b,world,true).rotation.z=.12*Math.sin(i)
 }
 masonry(2,1.15,8,1.1,2.6,.76,true);
 target(2,9,'E · Read the shore stone',()=>tell('West: the well. Northwest: the cartographer sleeps beneath the sand. Northeast: bells beneath the mountain.',6));
 if(spawn?.evaluation)spawn=evaluationSpawn();
 buildInlandRoad();buildQuarry();buildSettlements();buildAqueductOutfall();buildBrakeBench();buildFreightKitchen();buildFreightSurvey();buildFreightMemory();
 if(spawn?.randomField)spawn=randomFieldApproach();
 makeHero(spawn?.x??0,spawn?.z??23);streamTiles(hero.position);
 if(spawn?.landmark)settleFieldApproach(spawn.landmark);installFieldShadow();hopper=createHopper(-5,12.7);startDirector();addSettlementHitchPosts();saddleAtStart();hitchQuarryHorse();
 buildFieldEnemies();
 if(night){const moon=rock(-52,33,-105,4,4,2,0xe9dbba);moon.material.emissive.setHex(0xb6b6a0)}
 $('area').textContent='The salt basin';
 if(!wasBasin||!spawn){$('wash').animate([{opacity:.55},{opacity:0}],{duration:700});noise(.12,.035)}
}
function bearing(x,z){return Math.atan2(x,z)}
function arcDelta(a,b){return Math.atan2(Math.sin(a-b),Math.cos(a-b))}
function onStair(x,z){
 const radius=Math.hypot(x,z);
 if(radius<3.25||radius>6.85)return false;
 const next=stairTravel+arcDelta(bearing(x,z),lastBearing);
 return next>=-.17&&next<=stairLength+.17;
}
function updateStair(){
 const p=hero.position,a=bearing(p.x,p.z);
 stairTravel+=arcDelta(a,lastBearing);lastBearing=a;
 hero.position.y+=Math.max(0,Math.min(stairLength,stairTravel))*1.33+.16;
 targets=stairTravel<.42?[lowerExit]:stairTravel>stairLength-.44?[upperExit]:[];
 if(stairTravel>stairLength-.44)$('area').textContent='The false summit';
 else $('area').textContent='The inverted stair';
}
let lowerExit,upperExit;
function pyramid(){
 reset('pyramid');viewAngle=0;stairTravel=lastBearing=0;lights(0xcbac95,1.35);
 scene.background=new THREE.Color(0x201e25);scene.fog=new THREE.FogExp2(0x29272b,.033);
 for(let i=0;i<=78;i++){
 const a=stairLength*i/78,h=a*1.33;
 const slab=box(Math.sin(a)*5.04,h-.12,Math.cos(a)*5.04,1.12,.33,3.85,i%6?0x99917c:0xc3ab7b,world,true);slab.rotation.y=a;
 if(i%7===0){
 const x=Math.sin(a)*6.81,z=Math.cos(a)*6.81;
 box(x,h+.65,z,.32,1.5,.34,0x81765e);
 rock(x,h+1.47,z,.21,.32,.21,0xdb9c57).material.emissive.setHex(0xc3894d);
 }
 }
 for(let i=0;i<10;i++){
 const a=i*turn/10;const column=box(12*Math.sin(a),7,12*Math.cos(a),3.7,24,2.7,0x9b9184,world,true);column.rotation.y=a;
 }
 const needle=cone(0,5,0,2.6,15,0x675e5d,4);needle.rotation.z=Math.PI;
 const y=stairLength*1.33+.08;
 box(0,y,-5,3.4,.25,3.3,0xb69f79);
 box(-.1,y+.14,-5,1.8,.05,.24,0x292a29);
 for(const s of [-1,1])box(-.72,y+.15,-5+s*.23,.72,.05,.17,0x292a29).rotation.y=s*.65;
 makeHero(0,5);lowerExit={x:0,z:5,r:3,label:'E · Return to the basin',fn:()=>desert(nightSky,{x:peak.x,z:peak.z+6.5})};
 upperExit={x:0,z:-5,r:3,label:'E · Step off the arrow',fn:()=>{
 const learned=sites.filter(s=>visits(record.places[s.id])>0);
 learned.sort((a,b)=>visits(record.places[b.id])-visits(record.places[a.id]));
 const home=learned[0];record.ascents++;saveBasin();
 desert(nightSky,home?{x:home.x+4.5*favored(record.places[home.id]),z:home.z+9}:{x:0,z:16});
 $('wash').animate([{opacity:.77},{opacity:0}],{duration:850});
 }};
 updateStair();
}
