'use strict';
let lakeside=null,lakeHorizon=null,paintTexture=null;
function makeLakeside(){
 const gate=reedGate(),yaw=Math.atan2(gate.x-peak.x,gate.z-peak.z);
 const frame=group(gate.x,0,gate.z);frame.rotation.y=yaw;
 lakeside=/** @type {{frame: typeof frame, gate: typeof gate, center: FieldMotion, cosYaw: number, sinYaw: number, house?: THREE.Group, position?: FieldMotion, chop?: ReturnType<typeof buildLakeChop>}} */ ({frame,gate,center:passagePoint(frame,3,-27),cosYaw:Math.cos(yaw),sinYaw:Math.sin(yaw)});
 const house=group(-6.5,-.28,-48.8,frame);house.rotation.y=.3;
 const reflectionPieces=[];
 function timber(x,y,z,w,h,d,color=0x665642,blocking=false){
 const m=box(x,y,z,w,h,d,color,house);
 if(blocking){const l=passagePoint(house,x,z),p=passagePoint(frame,l.x,l.z);solid(p.x,p.z,w,d,yaw+house.rotation.y)}
 return m;
 }
 function silhouetteTimber(...args){const m=timber(...args);reflectionPieces.push(m);return m}
 // The eastern gable is broken; its forked rafters are visible across the lake.
 for(const side of [-1,1]){
 const roof=silhouetteTimber(0,3.09,side*1.70,12,.24,3.81,side===1?0x844e3c:0x64443b);
 roof.rotation.x=side*.55;
 for(let i=0;i<4;i++){
 const z=side*(.35+i*.83),y=4.30-Math.abs(z)*.615;
 timber(-.15,y,z,11.9,.1,.14,i%2?0xa16e52:0x674234).rotation.x=side*.55;
 }
 for(let i=0;i<3;i++)silhouetteTimber(-4.8+i*4.8,1.04,side*2.65,.32,3.05,.32,0x52473a,true);
 }
 for(let k=0;k<13;k++){
 const x=-5.5+k*.83;
 timber(x,2.0,2.98,.53,.095,.68,k%3?0x795542:0x554536).rotation.x=.56;
 }
 silhouetteTimber(0,4.24,0,12.65,.22,.28,0x493d36);
 silhouetteTimber(-2.8,3.88,.85,.86,2.95,.94,0x8e7967);silhouetteTimber(-2.8,5.33,.85,1.14,.28,1.16,0x66584b);
 for(const side of [-1,1]){
 silhouetteTimber(side*4.95,1.06,0,.28,3.15,4.94,0xaca083,true);
 const brace=timber(side*5.23,1.18,.08,.11,.17,4.63,0x4c463a);brace.rotation.x=side*.32;
 for(let k=0;k<4;k++)timber(side*5.12,1.6,-1.8+k*1.2,.11,1.97,.12);
 }
 // Front opening and rear breach let the player enter, see daylight, and exit behind it.
 for(const side of [-1,1]){
 silhouetteTimber(side*3.32,.78,2.65,2.62,2.42,.25,0x97896b,true);
 silhouetteTimber(side*3.04,.74,-2.65,3.18,2.27,.25,0x8e856f,true);
 for(const z of [-2.82,2.82])timber(side*3.3,.66,z,2.8,.13,.12,0x4d5a4e);
 }
 for(let n=0;n<6;n++)timber(-2.3+n*.9,.17,.1,.86,.14,4.95,0x77674e);
 timber(2.7,1.2,-1.9,1.17,.53,.68,0x51443b);
 const bell=cone(-.85,2.45,1.1,.39,.62,0x716a4d,7,house);bell.rotation.z=.16;
 timber(-.85,3.08,1.1,.065,.8,.065);
 for(let k=0;k<6;k++)timber(.9,.26-k*.027,3.35+k*.73,1.56,.12,.66,0x8e7c61);
 const p=passagePoint(frame,-6.5,-48.8);
 lakeside.house=house;lakeside.position=p;
 makeWaterImage(house,.48,.67,null,reflectionPieces);
 const rushes=[];
 for(let i=0;i<68;i++){
 const a=i*2.39996,rad=1+.065*Math.sin(i*1.73);
 const q=passagePoint(frame,3+19.5*rad*Math.cos(a),-27+23.3*rad*Math.sin(a));
 if(Math.hypot(q.x-p.x,q.z-p.z)>6&&Math.hypot(q.x-gate.x,q.z-gate.z)>7)rushes.push({x:q.x,z:q.z,h:.83+.47*Math.cos(i*.7)**2});
 }
 plantGrass(group(),rushes);
 // The painted inlet has a compass bearing, but occupies no walkable space.
 const a=passagePoint(frame,13,-8.4),b=passagePoint(frame,-10.6,-43.8);
 const toward=new THREE.Vector2(b.x-a.x,b.z-a.z).normalize();
 if(a.x>b.x)toward.negate();
 buildPaintedHorizon(toward);
 lakeside.chop=buildLakeChop();
}

// One fixed batch of short crosswind crests. They sit on the existing water
// instead of moving its collision surface or the reflection plane.
function buildLakeChop(){
 const count=28,positions=new Float32Array(count*12),vertices=new THREE.BufferAttribute(positions,3);
 const indices=new Uint16Array(count*6);
 for(let i=0;i<count;i++){
  const first=i*4;
  indices.set([first,first+1,first+2,first,first+2,first+3],i*6);
 }
 const geometry=new THREE.BufferGeometry();
 geometry.setAttribute('position',vertices.setUsage(THREE.DynamicDrawUsage));
 geometry.setIndex(new THREE.BufferAttribute(indices,1));
 const material=new THREE.MeshBasicMaterial({color:0xa2c3bc,side:THREE.DoubleSide,
  transparent:true,depthWrite:false,opacity:0});
 const mesh=new THREE.Mesh(geometry,material);
 mesh.userData.temporary=true;mesh.frustumCulled=false;mesh.renderOrder=3;
 world.add(mesh);
 const patches=Array.from({length:count},(_,i)=>({
  x:48*(tileNoise(i,0,1741)-.5),z:53*(tileNoise(i,0,1742)-.5),
  phase:tileNoise(i,0,1743),reach:.28+.94*tileNoise(i,0,1744)
 }));
 return {mesh,vertices,patches,x:0,z:0,phase:0,clock:elapsed};
}

function viewLakeChop(chop,p){
 const {mesh,vertices,patches}=chop,{x,z}=lakeside.center;
 const dt=Math.max(0,Math.min(.1,elapsed-chop.clock));
 chop.clock=elapsed;
 if(Math.abs(p.x-x)>62||Math.abs(p.z-z)>62){mesh.visible=false;return}
 const wind=fieldWindAt(x,z),speed=wind.speed+.46*wind.gust,strength=blendAt(speed,1.2,10.5);
 mesh.visible=strength>.01;
 if(!mesh.visible)return;
 const travel=.23+.37*speed;
 chop.x+=wind.x*travel*dt;
 chop.z+=wind.z*travel*dt;
 chop.phase=(chop.phase+dt*(.30+speed*.034))%1;
 const wrap=(q,span)=>q-Math.floor((q+span*.5)/span)*span;
 chop.x=wrap(chop.x,48);chop.z=wrap(chop.z,53);
 let count=0;
 for(const patch of patches){
  const a=x+wrap(patch.x+chop.x,48),b=z+wrap(patch.z+chop.z,53);
  if(lakeDistance(a,b)>.85)continue;
  const cycle=(chop.phase+patch.phase)%1;
  const crest=Math.sin(Math.PI*cycle),half=patch.reach*(.33+.73*strength)*crest;
  if(half<.19)continue;
  const width=(.041+.036*strength)*crest,dx=wind.z*half,dz=-wind.x*half;
  const u=wind.x*width,v=wind.z*width,h=.486;
  vertices.setXYZ(count++,a-dx,h,b-dz);
  vertices.setXYZ(count++,a+u,h,b+v);
  vertices.setXYZ(count++,a+dx,h,b+dz);
  vertices.setXYZ(count++,a-u,h,b-v);
 }
 mesh.geometry.setDrawRange(0,count*1.5);
 if(count){
  vertices.clearUpdateRanges();
  vertices.addUpdateRange(0,count*3);
  vertices.needsUpdate=true;
 }
 mesh.material.opacity=strength*.45;
}
// Project the mirrored silhouette onto the water, where a single depth-tested
// ink layer can meet pilings cleanly. Use the source mesh only above water.
function makeWaterImage(source,level,stretch,skip,pieces){
 source.updateWorldMatrix(true,true);
 const inverse=source.matrixWorld.clone().invert(),positions=[],indices=[];
 const point=new THREE.Vector3(),relative=new THREE.Matrix4();
 function collect(node){
  if(node===skip)return;
  if(node.isMesh){
   relative.multiplyMatrices(inverse,node.matrixWorld);
   const attr=node.geometry.attributes.position,offset=positions.length/3;
   for(let i=0;i<attr.count;i++){
    point.fromBufferAttribute(attr,i).applyMatrix4(relative);
    positions.push(point.x,point.y,point.z);
   }
   const ix=node.geometry.index;
   for(let i=0;i<(ix?ix.count:attr.count);i++)indices.push(offset+(ix?ix.getX(i):i));
  }
  for(const child of node.children)collect(child);
 }
 if(pieces)pieces.forEach(collect);else collect(source);
 const shape=new THREE.BufferGeometry();
 shape.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));shape.setIndex(indices);
 const mat=new THREE.ShaderMaterial({side:THREE.DoubleSide,uniforms:{level:{value:level},stretch:{value:stretch},
  ink:{value:new THREE.Color(0x364e4e)}},
  vertexShader:`uniform float level,stretch;varying float height;
   void main(){
    vec3 p=(modelMatrix*vec4(position,1.)).xyz;
    height=p.y-level;
    float eye=max(.001,cameraPosition.y-level);
    float k=eye/(eye+max(0.,height)*stretch);
    vec2 surface=mix(cameraPosition.xz,p.xz,k);
    gl_Position=projectionMatrix*viewMatrix*vec4(surface.x,level-.012,surface.y,1.);
   }`,
  fragmentShader:`uniform vec3 ink;varying float height;void main(){
   if(height<.008)discard;
   gl_FragColor=vec4(ink,1.);
   #include <colorspace_fragment>
  }`
 });
 const image=new THREE.Mesh(shape,mat);
 image.frustumCulled=false;image.userData.temporary=true;image.raycast=()=>{};
 source.add(image);
 return image;
}
function lakeDistance(x,z){
 if(!lakeside||Math.abs(x-lakeside.center.x)>60||Math.abs(z-lakeside.center.z)>60)return 4;
 const {frame,cosYaw,sinYaw}=lakeside;
 const dx=x-frame.position.x,dz=z-frame.position.z;
 const localX=cosYaw*dx-sinYaw*dz,localZ=sinYaw*dx+cosYaw*dz;
 return Math.hypot((localX-3+.95*Math.sin(localZ*.16))/19.5,(localZ+27)/23.3);
}
// Keep the wading shelf intact. Only the basin below the walkable bank drops away.
function lakeBed(radius){
 return THREE.MathUtils.lerp(-2.05,-.25,blendAt(radius,.48,.74))+1.40*blendAt(radius,.78,1.14);
}
function lakeBank(x,z,height){
 const r=lakeDistance(x,z);
 if(r>1.55)return height;
 const basin=lakeBed(r);
 return THREE.MathUtils.lerp(basin,height,blendAt(r,1.16,1.54));
}
function buildPaintedHorizon(toward){
 paintTexture??=new THREE.TextureLoader().load(woodPainting);
 paintTexture.colorSpace=THREE.SRGBColorSpace;paintTexture.wrapS=THREE.MirroredRepeatWrapping;
 const mat=new THREE.ShaderMaterial({
  transparent:true,depthWrite:false,side:THREE.FrontSide,
  uniforms:{wood:{value:paintTexture},inlet:{value:inletTexture()},bearing:{value:toward},
   strength:{value:1},tint:{value:new THREE.Color(nightSky?0x788898:0xd7e0d7)}},
  vertexShader:`varying vec3 ray;
   void main(){
    vec2 center=vec2(projectionMatrix[2][0],projectionMatrix[2][1]);
    vec2 lens=vec2(projectionMatrix[0][0],projectionMatrix[1][1]);
    ray=vec3((position.xy+center)/lens,-1.)*mat3(viewMatrix);
    gl_Position=vec4(position.xy,1.,1.);
   }`,
  fragmentShader:`varying vec3 ray;
   uniform sampler2D wood,inlet;
   uniform vec2 bearing;
   uniform vec3 tint;
   uniform float strength;
   void main(){
    vec3 dir=normalize(ray);
    float elevation=dir.y/max(length(dir.xz),.001);
    if(elevation<=-.03||elevation>=.30)discard;
    float u=atan(dir.x,dir.z)/6.2831853;
    vec3 forest=texture2D(wood,vec2(4.*u,.40+2.6*elevation)).rgb;
    float woodAlpha=.74*smoothstep(-.03,.09,elevation)*(1.-smoothstep(.17,.28,elevation));
    float forward=dot(dir.xz,bearing);
    float across=dot(dir.xz,vec2(-bearing.y,bearing.x));
    vec2 uv=vec2(.5+across/(1.80*max(forward,.001)),(elevation+.025)/.32);
    vec4 brush=texture2D(inlet,clamp(uv,0.,1.));
    float rim=smoothstep(0.,.065,uv.x)*(1.-smoothstep(.935,1.,uv.x));
    float bankAlpha=brush.a*rim*step(.01,forward)*smoothstep(-.008,.036,elevation)*(1.-smoothstep(.96,1.,uv.y));
    float alpha=bankAlpha+woodAlpha*(1.-bankAlpha);
    if(alpha<.001)discard;
    vec3 color=(brush.rgb*bankAlpha+forest*woodAlpha*(1.-bankAlpha))/alpha;
    gl_FragColor=vec4(color*tint,alpha*strength);
    #include <colorspace_fragment>
   }`
 });
 lakeHorizon=new THREE.Mesh(geo('painted sky triangle',()=>{
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));
  return g;
 }),mat);
 lakeHorizon.frustumCulled=false;lakeHorizon.renderOrder=-5;lakeHorizon.userData.passageWater=true;world.add(lakeHorizon);
}
function viewLakeside(p){
 viewLakeChop(lakeside.chop,p);
 const d=Math.hypot(p.x-lakeside.center.x,p.z-lakeside.center.z);
 lakeHorizon.visible=d<106;
 if(!lakeHorizon.visible)return;
 lakeHorizon.material.uniforms.tint.value.copy(skyNightTint).lerp(skyDayTint,world.userData.atmosphere.light);
 lakeHorizon.material.uniforms.strength.value=1-blendAt(d,60,106);
 const home=lakeside.position;
 if(Math.hypot(p.x-home.x,p.z-home.z)<8&&!record.survey.boathouse){
 record.survey.boathouse={name:'Flooded boathouse',x:Math.round(home.x),z:Math.round(home.z)};saveBasin();
 }
}
