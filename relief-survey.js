'use strict';

let reliefSurveyWorld=null,reliefSurveyKey='';
const reliefTileInk=new WeakMap();
function refreshReliefTileInk(tile,highColor){
 const state=tile.seasonAppearance;
 // Share the mesh tint and update at four points along its seasonal fade.
 const step=state?.from?Math.floor(blendAt(elapsed-state.started,0,1.1)*4):4;
 const prior=reliefTileInk.get(tile);
 if(prior&&prior.target===state?.target&&prior.step===step)return false;
 const pixels=prior?.pixels??new Uint16Array(groundGrid**2),rgb=new Uint8Array(3);
 for(let z=0;z<groundGrid;z++)for(let x=0;x<groundGrid;x++){
  terrainGroundInk(tile,x,z,rgb,0,state?.value);
  // A single blue step in RGB332 is large enough to turn pale snow green.
  const r=Math.sqrt(rgb[0]/255)*.87;
  const g=Math.sqrt(rgb[1]/255)*.87;
  const b=Math.sqrt(rgb[2]/255)*.87;
  pixels[x+z*groundGrid]=Math.max(1,highColor?
   (Math.round(31*r)<<10)|(Math.round(31*g)<<5)|Math.round(31*b):
   (Math.round(7*r)<<5)|(Math.round(7*g)<<2)|Math.round(3*b));
 }
 reliefTileInk.set(tile,{target:state?.target,step,pixels});
 return true;
}
function fieldReliefFrame(){
 const highColor=Boolean(window.fieldSurveyMap555);
 const upload=window.fieldSurveyMap555??window.fieldSurveyMap;
 if(!upload||phase!=='desert'||tileX==null)return 0;
 const ferryView=ferry?.passenger===true;
 if(!ferryView&&!frontierLand(hero.position.x,hero.position.z))return 0;
 const key=tileX+','+tileZ;
 let changed=reliefSurveyWorld!==world||reliefSurveyKey!==key;
 for(const tile of loadedTiles.values()){
  if(refreshReliefTileInk(tile,highColor))changed=true;
 }
 if(changed){
  reliefSurveyWorld=world;reliefSurveyKey=key;
  const pitch=3,originX=tileX*tileSize-384,originZ=tileZ*tileSize-384;
  const cellSize=highColor?3:2;
  upload(originX,originZ,pitch,bytes=>{
   bytes.fill(0);
   const stride=groundGrid+1;
   for(const tile of loadedTiles.values()){
    const inks=reliefTileInk.get(tile).pixels;
    const ox=Math.round(((tile.i-.5)*tileSize-originX)/pitch);
    const oz=Math.round(((tile.j-.5)*tileSize-originZ)/pitch);
    for(let z=0;z<groundGrid;z++)for(let x=0;x<groundGrid;x++){
     const xx=ox+x,zz=oz+z;
     if(xx<0||xx>255||zz<0||zz>255)continue;
     const at=(xx+zz*256)*cellSize;
     const h=tile.heights[x+z*stride];
     // The foreground water plane owns the open lake.
     if(h<-.27&&lakeDistance(originX+xx*pitch,originZ+zz*pitch)<1.10)continue;
     bytes[at]=Math.max(0,Math.min(255,Math.round(h*4)+24));
     const ink=inks[x+z*groundGrid];
     bytes[at+1]=ink&255;
     if(highColor)bytes[at+2]=ink>>8;
    }
   }
  });
 }
 return ferryView?2:1;
}
