'use strict';

let reliefSurveyWorld=null,reliefSurveyKey='';
function fieldReliefFrame(){
 if(!window.fieldSurveyMap||phase!=='desert'||tileX==null||surveyLook)return 0;
 const ferryView=ferry?.passenger===true;
 if(!ferryView&&!frontierLand(hero.position.x,hero.position.z))return 0;
 const key=tileX+','+tileZ;
 if(reliefSurveyWorld!==world||reliefSurveyKey!==key){
  reliefSurveyWorld=world;reliefSurveyKey=key;
  const pitch=3,originX=tileX*tileSize-384,originZ=tileZ*tileSize-384;
  window.fieldSurveyMap(originX,originZ,pitch,bytes=>{
   bytes.fill(0);
   const stride=groundGrid+1;
   for(const tile of loadedTiles.values()){
    const ox=Math.round(((tile.i-.5)*tileSize-originX)/pitch);
    const oz=Math.round(((tile.j-.5)*tileSize-originZ)/pitch);
    for(let z=0;z<groundGrid;z++)for(let x=0;x<groundGrid;x++){
     const xx=ox+x,zz=oz+z;
     if(xx<0||xx>255||zz<0||zz>255)continue;
     const k=x+z*stride,at=(xx+zz*256)*2,src=k*3;
     const h=tile.heights[k];
     // The foreground water plane owns the open lake.
     if(h<-.27&&lakeDistance(originX+xx*pitch,originZ+zz*pitch)<1.10)continue;
     const r=Math.round(7*Math.sqrt(tile.tint[src]/255)*.87);
     const g=Math.round(7*Math.sqrt(tile.tint[src+1]/255)*.87);
     const b=Math.round(3*Math.sqrt(tile.tint[src+2]/255)*.87);
     bytes[at]=Math.max(0,Math.min(255,Math.round(h*4)+24));
     bytes[at+1]=Math.max(1,(r<<5)|(g<<2)|b);
    }
   }
  });
 }
 return ferryView?2:1;
}
