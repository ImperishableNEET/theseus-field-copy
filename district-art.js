'use strict';

function districtHouse(root,x,z,y,yaw,style,ruined,lot){
 const house=group(x,y,z,root);
 house.rotation.y=yaw;
 const clay=style==='clay',timber=style==='timber';
 const shade=Math.abs(Math.trunc(lot||0))%3;
 const wall=clay?[0xa96f51,0xba7e58,0xad7759][shade]:timber?[0x9c9174,0xa3987a,0xb09c7a][shade]:[0xbcb19a,0xccc1a3,0xb9b39a][shade];
 const trim=clay?0x825740:timber?0x54483b:0x918672;
 const roof=clay?0x86634c:timber?0x63533f:0x59615c;
 const dark=0x484238;
 const part=(x,y,z,w,h,d,color)=>box(x,y,z,w,h,d,color,house);
 const sill=1.5;

 if(ruined){
  // A low rear wall and standing door jambs leave the former room open to view.
  part(0,-.10,0,3.6,.17,3,trim);
  part(0,.67,-1.37,3.6,1.62,.26,wall);
  part(-1.66,.69,-.05,.28,1.58,2.64,wall);
  part(1.66,.21,-.05,.28,.62,2.64,wall);
  part(-1.16,.65,1.37,1.28,1.5,.26,wall);
  part(.56,.14,1.37,2.48,.48,.26,wall);
  part(-.62,1.04,1.38,.21,.96,.29,trim);
  if(clay){
   part(.28,.26,-.91,1.13,.58,.62,wall);
   part(.26,.19,.06,1.85,.16,.84,roof).rotation.y=.24;
  }else if(timber){
   part(.27,.65,-1.20,.21,1.53,.25,trim).rotation.z=-.27;
   part(.26,.15,0,1.85,.13,.20,roof).rotation.y=.44;
  }else{
   part(.27,.87,-.91,.53,1.91,.62,trim);
   part(.26,.14,.24,1.56,.18,.39,roof).rotation.y=.29;
  }
  part(1.24,.13,.96,.54,.23,.44,wall).rotation.y=-.28;
  return house;
 }

 const h=(clay?1.72:timber?2.13:2.47)+shade*.075;
 part(0,(h-.34)/2,0,3.6,h+.34,3,wall);
 if(clay){
  // Flat earth roof with a raised edge and exposed beam ends.
  part(0,h,0,3.84,.20,3.22,roof);
  part(0,h+.20,1.46,3.72,.28,.23,wall);
  for(const x of [-1.26,0,1.26])part(x,h-.16,1.55,.13,.13,.27,trim);
  part(-1.04,.25,1.63,.99,.35,.39,wall);
 }else{
  const gable=geo(timber?'district saltbox':'district pitched roof',()=>{
   const section=new THREE.Shape();
   section.moveTo(-.5,0);section.lineTo(timber?-.22:0,1);section.lineTo(.5,0);section.closePath();
   return new THREE.ExtrudeGeometry(section,{depth:1,bevelEnabled:false}).translate(0,0,-.5);
  });
  const cap=mesh(gable,roof,0,h,0,house);
  if(timber){
   cap.scale.set(4.04,1.07+shade*.11,3.48);
   for(const x of [-1.65,0,1.65])part(x,h*.49,1.51,.13,h,.13,trim);
   part(-.83,h*.53,1.53,1.78,.14,.13,trim).rotation.z=.81;
   part(0,.33,0,3.63,.19,3.03,trim);
  }else{
   cap.rotation.y=Math.PI*.5;
   cap.scale.set(3.29,.79+shade*.11,3.88);
   part(0,.26,0,3.64,.21,3.04,trim);
   part(-1.14,h+.54,-.57,.52,1.15,.54,trim);
   part(-1.14,h+1.10,-.57,.65,.125,.66,roof);
   part(0,h-.08,1.50,3.75,.15,.25,trim);
  }
 }
 part(.56,.72,sill+.03,.72,1.44,.084,dark);
 part(-.83,1.22,sill+.037,clay?.54:.75,clay?.28:.53,.096,dark);
 if(!clay)part(-.83,.93,sill+.08,.89,.11,.23,trim);
 return house;
}
