'use strict';

// Paint the backdrop before rasterizing the world, then lay the cartridge's
// lettering over the completed framebuffer. Both passes write native RGB555.
class FieldOverlays {
 constructor(raster) {
  this.raster = raster;
  this.images = new WeakMap();
  this.horizons = new WeakMap();
  this.back = new Uint16Array(raster.pixels.length);
  this.linear = Float32Array.from({length:256}, (_,i) => {
   const s = i/255;
   return s <= .04045 ? s/12.92 : ((s+.055)/1.055)**2.4;
  });
  this.channel = Uint8Array.from({length:4097}, (_,i) => {
   const n = i/4096;
   return Math.round(31*(n <= .0031308 ? 12.92*n : 1.055*n**(1/2.4)-.055));
  });
 }

 washColor(i,level) {
  const f=level/31, base=this.linear[Math.round(i*255/31)]*(1-f);
  const channel=tint=>{
   const c=this.channel[Math.round(4096*(base+tint*f))];
   return (c<<3)|(c>>2);
  };
  return channel(.67)<<16 | channel(.57)<<8 | channel(.4);
 }

 readImage(image,width,height) {
  const canvas = document.createElement('canvas');
  canvas.width=width; canvas.height=height;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(image,0,0,width,height);
  return ctx.getImageData(0,0,width,height);
 }

 texture(texture) {
  const image=texture?.image;
  if(!image || image.complete===false || !(image.width && image.height)) return null;
  let cached=this.images.get(image);
  if(!cached || cached.version!==texture.version) {
   cached={version:texture.version,picture:this.readImage(image,image.width,image.height)};
   this.images.set(image,cached);
  }
  return cached.picture;
 }

 background(scene,camera,THREE,options={}) {
  let horizon=options.lakeHorizon || this.horizons.get(scene);
  let root=horizon;
  while(root?.parent) root=root.parent;
  if(root!==scene) {
   horizon=null;
   scene.traverseVisible?.(object=>{
    if(object.material?.uniforms?.inlet && object.material.uniforms.wood) horizon=object;
   });
   if(horizon) this.horizons.set(scene,horizon);
  }
  let visible=!!horizon;
  for(let obj=horizon;obj && visible;obj=obj.parent) visible=obj.visible!==false;
  const u=visible && horizon.material.uniforms;
  const strength=u?.strength?.value || 0;
  const wood=strength && this.texture(u.wood.value), inlet=strength && this.texture(u.inlet.value);
  const bg=scene.background;
  const sky=this.texture(bg);
  const color=bg?.isColor ? bg.getHex(THREE.SRGBColorSpace) : scene.fog?.color?.getHex(THREE.SRGBColorSpace) || 0;
  const m=camera.matrixWorld.elements,p=camera.projectionMatrix.elements;
  const tint=u?.tint?.value, bearing=u?.bearing?.value;
  const field=options.fieldSky;
  const key=[color,sky && bg.uuid,sky && bg.version,!!wood,!!inlet,wood && u.wood.value.uuid,inlet && u.inlet.value.uuid,
   strength,tint?.r,tint?.g,tint?.b,bearing?.x,bearing?.y,!!scene.fog,m[0],m[1],m[2],m[4],m[5],m[6],m[8],m[9],m[10],p[0],p[5],p[8],p[9],
   field?.plate.value.uuid,field?.light.value,field?.cover.value,field?.drift.value,field?.driftZ?.value,
   field?.solar.value.toArray().join(),field?.lunar.value.toArray().join(),field?.sidereal.value,
   field?.planets.value.map(v=>v.toArray().join()).join()].join('|');
  if(this.backKey!==key) {
   if(field&&!sky)this.paintFieldSky(field,m,p);
   else this.paintSky(sky,color,!!scene.fog,m,p);
   if(wood || inlet) this.paintShore(wood,inlet,tint,bearing,strength,m,p);
   this.backKey=key;
  }
  this.raster.pixels.set(this.back);
 }

 paintFieldSky(field,m,p) {
  const {width,height}=this.raster,output=this.back,channel=this.channel;
  const nx=(width+1)>>1,ny=(height+1)>>1;
  const cloud=this.cloudInk??=new Uint8Array(nx*ny);
  const {data,width:tw,height:th}=field.plate.value.image;
  const horizon=field.horizon.value,light=field.light.value,cover=field.cover.value;
  const sun=field.solar.value,moon=field.lunar.value,drift=field.drift.value;
  const smooth=(v,a,b)=>{const t=Math.max(0,Math.min(1,(v-a)/(b-a)));return t*t*(3-2*t)};
  const pen=(r,g,b)=>(channel[Math.min(4096,Math.round(r*4096))]<<10)|
   (channel[Math.min(4096,Math.round(g*4096))]<<5)|channel[Math.min(4096,Math.round(b*4096))];
  const top=[.016+.134*light,.024+.286*light,.055+.435*light];
  const ink=[.067+(.703-.32*cover)*light,.081+(.679-.26*cover)*light,.115+(.575-.17*cover)*light];
  // Three inks from one density lookup, matching the cartridge preview.
  const trim=(1-smooth(Math.abs(sun.y),.03,.27))*(1-cover);
  const rim=[ink[0]*1.14+.22*trim,ink[1]*1.14+.085*trim,ink[2]*1.14+.024*trim];
  const shade=ink.map(v=>v*(.83-.10*cover)),driftZ=field.driftZ?.value??0;
  const threshold=.77-.39*cover,first=p[8]/p[0]-1/p[0],stride=4/(width*p[0]);
  const base=pen(horizon.r,horizon.g,horizon.b),slope=Math.abs(m[1]/p[0]);
  for(let j=0;j<ny;j++){
   const v=(1-2*(2*j+1)/height+p[9])/p[5],row=2*j*width;
   // Below the horizon a whole pair of scanlines is just one fog colour.
   if(m[1]*p[8]/p[0]+m[5]*v-m[9]+slope<=0){
    output.fill(base,row,row+2*width);
    cloud.fill(0,j*nx,(j+1)*nx);
    continue;
   }
   for(let i=0,u=first+stride*.5;i<nx;i++,u+=stride){
    const rx=m[0]*u+m[4]*v-m[8],ry=m[1]*u+m[5]*v-m[9],rz=m[2]*u+m[6]*v-m[10];
    const y=Math.max(0,ry/Math.sqrt(rx*rx+ry*ry+rz*rz)),f=smooth(y,0,.72);
    let c=0,paint=ink;
    if(y>.014){
     // Same curved cloud deck as the preview shader. The horizon stays finite.
     const scale=y/(ry*(.42+y));
     const uCloud=(.5+drift+.56*rx*scale)*tw-.5,vCloud=(.21+driftZ+.96*rz*scale)*th-.5;
     const u0=Math.floor(uCloud),v0=Math.floor(vCloud),fu=uCloud-u0,fv=vCloud-v0;
     const left=(u0&(tw-1))*4,right=((u0+1)&(tw-1))*4;
     const lower=(v0&(th-1))*tw*4,upper=((v0+1)&(th-1))*tw*4;
     const bottom=data[lower+left]*(1-fu)+data[lower+right]*fu;
     const top=data[upper+left]*(1-fu)+data[upper+right]*fu;
     const density=(bottom*(1-fv)+top*fv)/255;
     c=.88*smooth(density,threshold,threshold+.055)*smooth(y,.014,.145);
     if(density<threshold+.11)paint=rim;
     else if(density>threshold+.23)paint=shade;
    }
    cloud[j*nx+i]=Math.round(c*255);
    const color=pen((horizon.r+(top[0]-horizon.r)*f)*(1-c)+paint[0]*c,
     (horizon.g+(top[1]-horizon.g)*f)*(1-c)+paint[1]*c,
     (horizon.b+(top[2]-horizon.b)*f)*(1-c)+paint[2]*c);
    const at=row+2*i;
    output[at]=output[at+1]=output[at+width]=output[at+width+1]=color;
   }
  }
  const project=(x,y,z)=>{
   const depth=-(x*m[8]+y*m[9]+z*m[10]);
   if(depth<=.1)return null;
   return [width*.5*(1-p[8]+p[0]*(x*m[0]+y*m[1]+z*m[2])/depth),
    height*.5*(1+p[9]-p[5]*(x*m[4]+y*m[5]+z*m[6])/depth)];
  };
  const dab=(x,y,r,g,b,a)=>{
   if(x<0||x>=width||y<0||y>=height)return;
   const at=y*width+x,old=output[at],amount=a*(1-cloud[(y>>1)*nx+(x>>1)]/255),keep=1-amount;
   output[at]=(Math.round((old>>10)*keep+r*amount)<<10)|
    (Math.round((old>>5&31)*keep+g*amount)<<5)|Math.round((old&31)*keep+b*amount);
  };
  const stars=1-smooth(light,.16,.54),turn=field.sidereal.value;
  if(stars>.02){
   for(const star of field.chart.value){
    const lon=star[0]+turn,y=Math.sin(star[1]),h=Math.cos(star[1]);
    const pt=project(h*Math.cos(lon),y,h*Math.sin(lon));
    if(!pt)continue;
    const x=Math.floor(pt[0]),row=Math.floor(pt[1]);
    dab(x,row,27,28,29,stars*star[2]*smooth(y,.015,.24));
   }
  }
  for(const planet of field.planets.value){
   const {x,y,z}=planet,pt=project(x,y,z);
   const a=(1-smooth(light,.32,.70))*smooth(y,.017,.11);
   if(!pt||a<=0)continue;
   const [r,g,b]=planet.ink;
   dab(Math.floor(pt[0]),Math.floor(pt[1]),r,g,b,a);
  }
  const dot=sun.x*moon.x+sun.y*moon.y+sun.z*moon.z;
  for(const disc of [sun,moon]){
   const pt=project(disc.x,disc.y,disc.z);
   if(!pt||disc.y<-.04)continue;
   const reach=Math.ceil(height*p[5]*.025);
   for(let row=Math.max(0,Math.floor(pt[1])-reach);row<Math.min(height,pt[1]+reach);row++){
    const v=(1-2*(row+.5)/height+p[9])/p[5];
    for(let x=Math.max(0,Math.floor(pt[0])-reach);x<Math.min(width,pt[0]+reach);x++){
     const u=(2*(x+.5)/width-1+p[8])/p[0];
     let rx=m[0]*u+m[4]*v-m[8],ry=m[1]*u+m[5]*v-m[9],rz=m[2]*u+m[6]*v-m[10];
     const n=1/Math.sqrt(rx*rx+ry*ry+rz*rz);rx*=n;ry*=n;rz*=n;
     const horizonFade=smooth(ry,-.035,.025),l=rx*moon.x+ry*moon.y+rz*moon.z;
     if(disc===sun){
      const s=rx*sun.x+ry*sun.y+rz*sun.z;
      dab(x,row,31,28,21,smooth(s,.99925,.99945)*(1-smooth(l,.99955,.99964))*horizonFade);
     }else if(l>.99955){
      const incidence=(rx*sun.x+ry*sun.y+rz*sun.z-l*dot)/.030-Math.sqrt(Math.max(0,1-(1-l*l)/.0009))*dot;
      dab(x,row,27,28,29,smooth(incidence,-.025,.025)*smooth(l,.99955,.99964)*horizonFade);
     }
    }
   }
  }
 }

 paintSky(sky,color,fog,m,p) {
  const {width,height}=this.raster, output=this.back;
  const r=color>>16,g=color>>8&255,b=color&255;
  for(let y=0;y<height;y++) {
   if(sky) {
    const row=Math.min(sky.height-1,Math.floor((y+.5)*sky.height/height))*sky.width;
    for(let x=0;x<width;x++) {
     const i=4*(row+Math.floor((x+.5)*sky.width/width));
     output[y*width+x]=(sky.data[i]>>3)<<10 | (sky.data[i+1]>>3)<<5 | sky.data[i+2]>>3;
    }
   } else {
    // Keep the fog join at eye level; cool only the upper sky.
    const elevation=m[5]*((1-2*(y+.5)/height+p[9])/p[5])-m[9];
    const f=fog ? Math.min(1,Math.max(0,elevation))*0.13 : 0;
    const pixel=(Math.round(r*(1-f))>>3)<<10 | (Math.round(g*(1-.65*f))>>3)<<5 | Math.round(b*(1-.24*f))>>3;
    output.fill(pixel,y*width,(y+1)*width);
   }
  }
 }

 paintShore(wood,inlet,tint,bearing,strength,m,p) {
  const {width,height}=this.raster,output=this.back;
  const smooth=(a,b,v)=>{const t=Math.min(1,Math.max(0,(v-a)/(b-a)));return t*t*(3-2*t);};
  const firstX=(-1+1/width+p[8])/p[0],step=2/(width*p[0]);
  const dx=step*m[0],dy=step*m[1],dz=step*m[2];
  const linear=this.linear,channel=this.channel;
  for(let y=0;y<height;y++) {
   const up=(1-2*(y+.5)/height+p[9])/p[5];
   let rx=m[0]*firstX+m[4]*up-m[8], ry=m[1]*firstX+m[5]*up-m[9], rz=m[2]*firstX+m[6]*up-m[10];
   const maxHorizontal=Math.max(Math.abs(rx),Math.abs(rx+dx*width))+Math.max(Math.abs(rz),Math.abs(rz+dz*width));
   if(Math.max(ry,ry+dy*width)<-.03*maxHorizontal || Math.min(ry,ry+dy*width)>.30*maxHorizontal) continue;
   for(let x=0;x<width;x++,rx+=dx,ry+=dy,rz+=dz) {
    const elevation=ry/Math.sqrt(rx*rx+rz*rz);
    if(!(elevation>-.03 && elevation<.30)) continue;
    let woodAlpha=0,bankAlpha=0,wi=0,bi=0;
    if(wood) {
     let s=Math.abs(2*Math.atan2(rx,rz)/Math.PI)%2;
     if(s>1) s=2-s;
     wi=4*(Math.min(wood.width-1,s*wood.width|0)+wood.width*Math.max(0,Math.min(wood.height-1,(.60-2.6*elevation)*wood.height|0)));
     woodAlpha=.74*smooth(-.03,.09,elevation)*(1-smooth(.17,.28,elevation));
    }
    const forward=rx*bearing.x+rz*bearing.y;
    if(inlet && forward>.01) {
     const s=.5+(-rx*bearing.y+rz*bearing.x)/(1.8*forward),t=(elevation+.025)/.32;
     if(s>0 && s<1 && t<1) {
      bi=4*((s*inlet.width|0)+inlet.width*Math.max(0,Math.min(inlet.height-1,(1-t)*inlet.height|0)));
      bankAlpha=(inlet.data[bi+3]/255)*smooth(0,.065,s)*(1-smooth(.935,1,s))*smooth(-.008,.036,elevation)*(1-smooth(.96,1,t));
     }
    }
    const a=bankAlpha*strength,b=woodAlpha*(1-bankAlpha)*strength,c=1-a-b;
    const index=y*width+x, base=output[index];
    let pixel=0;
    for(let k=0;k<3;k++) {
     const shift=10-k*5, background=(base>>shift)&31, tintChannel=k===0?tint.r:k===1?tint.g:tint.b;
     const value=c*linear[(background<<3)|(background>>2)]+tintChannel*((inlet?a*linear[inlet.data[bi+k]]:0)+(wood?b*linear[wood.data[wi+k]]:0));
     pixel|=channel[Math.min(4096,Math.max(0,Math.round(value*4096)))]<<shift;
    }
    output[index]=pixel;
   }
  }
 }

 hud(canvas,options={}) {
  const {width,height,pixels}=this.raster;
  const span=options.inkSpan ?? Math.min(1,(4/3)/((options.frameWidth || width)/(options.frameHeight || height)));
  const w=Math.max(1,Math.min(width,Math.round(span*width))),left=(width-w)>>1;
  const pause=options.inPause ?? (options.overlay==='pause' || options.overlay==='chart');
  const wash=Math.min(1,Math.max(0,options.wash || 0));
  const title=options.titleMatte ?? (options.overlay==='title');
  if(pause || wash) {
   const level=Math.round(wash*31),key=(pause?32:0)+level;
   if(this.filterKey!==key) {
    const table=this.filter || new Uint16Array(32768);
    const f=level/31;
    for(let i=0;i<table.length;i++) {
     const r=this.linear[Math.round((i>>10)*255/31)],g=this.linear[Math.round((i>>5&31)*255/31)],b=this.linear[Math.round((i&31)*255/31)];
     const gray=.25*r+.60*g+.15*b;
     const rr=pause ? .41*r+.59*gray*1.05 : r;
     const gg=pause ? .41*g+.59*gray*.96 : g;
     const bb=pause ? .41*b+.59*gray*.78 : b;
     table[i]=this.channel[Math.min(4096,Math.round(4096*(rr*(1-f)+.67*f)))]<<10 | this.channel[Math.round(4096*(gg*(1-f)+.57*f))]<<5 | this.channel[Math.round(4096*(bb*(1-f)+.4*f))];
    }
    this.filter=table; this.filterKey=key;
   }
   for(let i=0;i<pixels.length;i++) pixels[i]=this.filter[pixels[i]&32767];
  }
  if(!canvas?.width || !canvas.height) return;
  const revision=options.revision ?? options.inkVersion;
  if(revision==null || this.inkRevision!==revision || this.inkSource!==canvas || this.ink?.width!==w || this.ink?.height!==height) {
   this.ink=this.readImage(canvas,w,height);
   this.inkRevision=revision;this.inkSource=canvas;
  }
  const data=this.ink.data;
  for(let y=0;y<height;y++) {
   const row=y*width;
   if(title && w<width) {
    pixels.fill(0x0422,row,row+left); pixels.fill(0x0422,row+left+w,row+width);
   }
   for(let x=pause&&!title?0:left;x<(pause&&!title?width:left+w);x++) {
    const i=4*(y*w+Math.max(0,Math.min(w-1,x-left))),alpha=data[i+3];
    if(!alpha) continue;
    const fg=(data[i]>>3)<<10 | (data[i+1]>>3)<<5 | data[i+2]>>3;
    if(alpha===255) {pixels[row+x]=fg;continue;}
    const bg=pixels[row+x],complement=255-alpha;
    pixels[row+x]=Math.round(((fg>>10)*alpha+(bg>>10)*complement)/255)<<10 |
     Math.round(((fg>>5&31)*alpha+(bg>>5&31)*complement)/255)<<5 |
     Math.round(((fg&31)*alpha+(bg&31)*complement)/255);
   }
  }
 }
}
if(typeof module!=='undefined' && module.exports) module.exports={FieldOverlays};
if(typeof globalThis!=='undefined') globalThis.FieldOverlays=FieldOverlays;
