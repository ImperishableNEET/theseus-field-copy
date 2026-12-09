'use strict';

// Cartridge time advances with play. Weather is sampled from place, seed and date.
const fieldWeek=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
function startFieldTime(night){
 if(!Number.isFinite(record.fieldMinutes)||record.fieldMinutes<0)record.fieldMinutes=night?1260:510;
}
function advanceFieldTime(dt){
 if(!record||!Number.isFinite(record.fieldMinutes))return;
 const before=record.fieldMinutes;
 record.fieldMinutes+=dt*.75;
 if(Math.floor(before/30)!==Math.floor(record.fieldMinutes/30))saveBasin();
}
addEventListener('pagehide',()=>{if(record&&Number.isFinite(record.fieldMinutes))saveBasin()});
function fieldAlmanac(){
 const minutes=Math.floor(record.fieldMinutes);
 return fieldWeek[Math.floor(minutes/1440)%7]+'  '+String(Math.floor(minutes/60)%24).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0');
}
const skyNightTint=new THREE.Color(0x788898),skyDayTint=new THREE.Color(0xd7e0d7);
const duskInk=new THREE.Color(0xc99079),weatherInk=new THREE.Color(0x929c9b),nightWeatherInk=new THREE.Color(0x48505e);
function makeFieldSky(group,hemi,sun){
 // A repeating 128 x 64 cloud plate with a separate fixed star channel.
 const w=128,h=64,data=new Uint8Array(w*h*4);
 function octave(x,y,sx,sy,salt){
  const i=Math.floor(x/sx),j=Math.floor(y/sy),u=blendAt(x%sx,0,sx),v=blendAt(y%sy,0,sy);
  const point=(dx,dy)=>tileNoise((i+dx)%(w/sx),(j+dy)%(h/sy),salt);
  return THREE.MathUtils.lerp(THREE.MathUtils.lerp(point(0,0),point(1,0),u),THREE.MathUtils.lerp(point(0,1),point(1,1),u),v);
 }
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const k=(y*w+x)*4;
  data[k]=255*(.64*octave(x,y,16,8,51)+.36*octave(x,y,4,4,52));
  data[k+1]=tileNoise(x,y,61)>.994?180+75*tileNoise(x,y,62):0;data[k+3]=255;
 }
 const plate=new THREE.DataTexture(data,w,h);plate.wrapS=plate.wrapT=THREE.RepeatWrapping;
 plate.magFilter=plate.minFilter=THREE.NearestFilter;plate.needsUpdate=true;
 const uniforms={plate:{value:plate},horizon:{value:new THREE.Color()},solar:{value:new THREE.Vector3()},light:{value:1},cover:{value:.4},drift:{value:0}};
 const material=new THREE.ShaderMaterial({uniforms,depthTest:false,depthWrite:false,
 vertexShader:`varying vec3 ray;
 void main(){ray=vec3(position.xy/vec2(projectionMatrix[0][0],projectionMatrix[1][1]),-1.)*mat3(viewMatrix);
 gl_Position=vec4(position.xy,1.,1.);}`,
 fragmentShader:`varying vec3 ray;uniform sampler2D plate;uniform vec3 horizon,solar;uniform float light,cover,drift;
 void main(){
 vec3 d=normalize(ray);float y=max(0.,d.y);
 vec2 uv=vec2(atan(d.z,d.x)/6.2831853+.5,asin(clamp(d.y,-1.,1.))/3.14159265+.5);
 vec3 sky=mix(horizon,mix(vec3(.016,.024,.055),vec3(.15,.31,.49),light),smoothstep(0.,.72,y));
 float stars=texture2D(plate,uv*vec2(2.,2.)).g*(1.-light)*smoothstep(.02,.24,y);
 sky=mix(sky,vec3(.72,.75,.73),stars);
 float disc=dot(d,solar),moon=dot(d,-solar);
 sky=mix(sky,vec3(1.,.83,.49),smoothstep(.9987,.9991,disc)*smoothstep(-.035,.025,d.y));
 sky=mix(sky,vec3(.67,.73,.76),smoothstep(.9990,.9993,moon)*smoothstep(-.035,.025,d.y));
 vec2 cuv=vec2(uv.x*2.+drift,.21+sqrt(y)*.9);
 float density=texture2D(plate,cuv).r;
 float threshold=.77-.39*cover;
 float cloud=smoothstep(threshold,threshold+.07,density)*smoothstep(.008,.105,y);
 vec3 ink=mix(vec3(.067,.081,.115),mix(vec3(.77,.76,.69),vec3(.45,.50,.52),cover),light);
 gl_FragColor=vec4(mix(sky,ink,cloud*.88),1.);
 #include <colorspace_fragment>
 }`});
 const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));
 const sky=new THREE.Mesh(geometry,material);sky.renderOrder=-100;sky.frustumCulled=false;
 sky.userData.temporary=true;sky.userData.titleSky=plate;group.add(sky);
 group.userData.atmosphere={uniforms,hemi,sun,nightColor:new THREE.Color(),light:1,cover:0};
}
function updateFieldSky(p,v,fringe,upland){
 const a=world.userData.atmosphere;if(!a)return;
 const u=a.uniforms,t=record.fieldMinutes,angle=(t%1440/1440-.25)*2*Math.PI;
 u.solar.value.set(Math.cos(angle),.76*Math.sin(angle),-.42*Math.sin(angle)).normalize();
 const elevation=u.solar.value.y,light=blendAt(elevation,-.19,.24);
 const wood=blendAt(v,300,405)*(1-blendAt(v,595,710))*(1-Math.abs(fringe))*(1-Math.abs(upland));
 const front=climateNoise(p.x/1850+t/355,p.z/1850+t/880,806);
 const cover=THREE.MathUtils.clamp(.07+.80*front+.22*wood-.13*Math.max(0,-upland),0,1);
 function tint(out,base,offset){
  return out.copy(base[0]).lerp(base[1],blendAt(v,300,405)).lerp(base[2],blendAt(v,595,710))
   .lerp(frontierSky[offset+Number(fringe<0)],Math.abs(fringe)*.88)
   .lerp(uplandSky[offset+Number(upland<0)],Math.abs(upland)*.88);
 }
 tint(scene.background,daylight,0);tint(a.nightColor,moonlight,2);
 scene.background.lerp(weatherInk,cover*.30).lerp(duskInk,(1-blendAt(Math.abs(elevation),.015,.27))*(1-cover*.6))
  .lerp(a.nightColor.lerp(nightWeatherInk,cover*.25),1-light);
 u.horizon.value.copy(scene.background);u.light.value=a.light=light;u.cover.value=a.cover=cover;u.drift.value=(t/1420)%1;
 scene.fog.color.copy(scene.background);scene.fog.density=.0068+.0026*cover+.0016*wood;
 a.hemi.intensity=.86+.27*light;a.sun.intensity=(.74+1.34*light)*(1-.25*cover);
 a.sun.position.copy(u.solar.value).multiplyScalar(elevation>=0?1:-1);a.sun.position.y=Math.max(.22,a.sun.position.y);
 a.sun.color.setRGB(.62+.38*light,.70+.14*light,.95-.29*light);
 nightSky=elevation<-.10;
}
