'use strict';
const shieldContact=new THREE.Vector3();
function buildBrushBell(r){
 const {x,z}=r.site;
 const base=box(x,.012,z+6,1.65,.04,1.15,0x77684d);
 const head=group(x,2.65,z+6.72);
 box(0,.04,-.32,.3,.17,1.45,0x634f36,head);
 const swing=group(0,0,.35,head);
 box(0,-.25,0,.1,.55,.1,0x624f39,swing);
 taper(swing,0,-.91,0,.39,1.33,.88,.76,0x88744e);
 taper(swing,0,-1.37,0,1.32,1.4,.12,.77,0xa58e60);
 rock(0,-1.52,0,.16,.2,.16,0x4c4132,swing);
 const fissure=box(x,.99,z+6.47,.07,1.48,.035,0x464238);fissure.rotation.z=.19;
 r.bell={base,head,swing,fissure,velocity:0,angle:0,touching:false};
}
function placeBrushBell(r){
 const {m,site,partition,bell}=r;
 const learned=Math.max(m.west,m.east)>=2;
 const x=site.x-(learned?favored(m)*1.72:0);
 partition.block.position.x=partition.body.x=x;partition.block.scale.x=partition.body.w=1.62;
 partition.block.scale.y=2.63;partition.block.position.y=1.21;
 bell.head.position.x=bell.fissure.position.x=x;
 bell.base.visible=learned;
}
function touchBrushBell(r,dt){
 const b=r.bell;
 if(Math.abs(hero.position.x-r.site.x)>16||Math.abs(hero.position.z-r.site.z)>17){b.touching=false;return}
 rig.shield.getWorldPosition(shieldContact);
 const dx=shieldContact.x-b.head.position.x,dz=shieldContact.z-(b.head.position.z+.35);
 // The shield's outer edge meets the flared rim just in front of the pillar.
 const touching=dx*dx/(1.65**2)+dz*dz/(1.31**2)<1&&Math.abs(shieldContact.y-1.25)<.85;
 if(touching&&!b.touching){
 b.velocity+=dx<0?-2.4:2.4;
 const hz=r.site.id==='well'?676:548;
 tone(hz,.26,'triangle');tone(hz*2.63,.13);noise(.035,.018);
 }
 b.touching=touching;b.velocity+=(-24*b.angle-2.5*b.velocity)*dt;b.angle+=b.velocity*dt;b.swing.rotation.z=.105+b.angle;
}
