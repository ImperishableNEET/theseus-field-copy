'use strict';

let freightSurvey=null;

function paintFreightReceipt(pen,width,height){
 const image=pen.createImageData(width,height);
 // One channel advances per step. Sixteen warm paper tones occupy five RGB555
 // steps per channel and survive the unlit texture path without dithering.
 const palette=Array.from({length:16},(_,i)=>[22+Math.floor((i+2)/3),19+Math.floor((i+1)/3),14+Math.floor(i/3)]
  .map(channel=>Math.round(channel*255/31)));
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const edge=Math.min(x,width-1-x,y,height-1-y);
  const fold=x-width*.65+.09*y;
  const crease=2.9*Math.exp(-((fold-1.4)**2)/2.7)-3.9*Math.exp(-((fold+1)**2)/3.6);
  // Broad sizing stains and the fold carry more contrast than the paper fibres.
  const sizing=2.4*Math.sin(x*.087+y*.12)+1.8*Math.sin(y*.24-x*.13);
  const fibre=1.5*Math.sin(x*.42+y*2.5)*Math.sin(x*.14-y*.22);
  const tone=Math.max(0,Math.min(15,Math.round(10+sizing+fibre+crease-5*Math.exp(-edge/3))));
  const [r,g,b]=palette[tone],i=(y*width+x)*4;
  image.data[i]=r;image.data[i+1]=g;image.data[i+2]=b;image.data[i+3]=255;
 }
 pen.putImageData(image,0,0);
}

function buildFreightSurvey(){
 if(freightSurvey?.parent===world)return;
 const foundry=sites.find(site=>site.id==='bells');
 if(!foundry)return;
 const parent=world;
 const chestX=54.85,chestZ=4.52;
 const bedX=foundry.x+4.65,bedZ=foundry.z+1.83;
 const wood=0x765842,red=0xa74634,steel=0x777567,dark=0x49473d,iron=0x454844;
 const chest=group(chestX,sandHeight(chestX,chestZ),chestZ);
 const bed=group(bedX,sandHeight(bedX,bedZ),bedZ);

 function inscription(parent,x,y,z,width,height,lines,paper,ink){
  const card=document.createElement('canvas');
  card.width=paper?160:128;card.height=64;
  const pen=card.getContext('2d');
  if(paper){pen.fillStyle=paper;pen.fillRect(0,0,card.width,card.height)}
  else paintFreightReceipt(pen,card.width,card.height);
  pen.font='bold 16px Register, serif';pen.fillStyle=ink;
  for(const [i,line] of lines.entries())pen.fillText(line,7,i*18+17,card.width-14);
  const map=new THREE.CanvasTexture(card);
  map.colorSpace=THREE.SRGBColorSpace;
  map.magFilter=THREE.NearestFilter;
  if(!paper){map.minFilter=THREE.NearestFilter;map.generateMipmaps=false}
  const label=new THREE.Mesh(new THREE.PlaneGeometry(width,height),new THREE.MeshBasicMaterial({map}));
  label.position.set(x,y,z);
  label.rotation.x=-Math.PI/2;
  label.userData.ruinPlate=true;
  parent.add(label);
  return label;
 }

 function rule(parent,x,y,z,open){
  const instrument=group(x,y,z,parent);
  // The three red-painted strips project from the same brass hinge.
  for(const [index,angle] of (open?[0,-.04,.11]:[0,.06,-.075]).entries()){
   const pivot=group(index===0?0:open?index*.29:0,index*.012,0,instrument);
   pivot.rotation.y=angle;
   const finish=index===1?0xb0573d:red;
   box(.156,0,0,.40,.037,.105,finish,pivot);
   box(.33,.022,0,.061,.012,.09,0xd4a65f,pivot);
   box(-.012,.022,0,.033,.014,.09,0xc79957,pivot);
   for(let i=0;i<5;i++)box(.049+i*.044,.021,-.032,.009,.006,i%2?.028:.043,0xd6b17b,pivot);
  }
  // A fork filed through the painted maker's bar fits the two short bed pins.
  for(const side of [-1,1]){
   box(-.047,0,side*.038,.09,.036,.03,red,instrument).rotation.y=side*.23;
  }
  return instrument;
 }

 // The empty sack is distinct from the two full sacks on the receiving shelf.
 box(0,.29,0,1.05,.53,.75,wood,chest);
 for(const side of [-1,1])box(side*.414,.31,0,.085,.51,.78,iron,chest);
 for(let slat=0;slat<4;slat++)box(0,.572,(slat-1.5)*.17,1.1,.072,.157,slat%2?0x93704b:0xa78558,chest);
 solid(chestX,chestZ,1.05,.75);
 const sack=group(0,.608,0,chest);
 rock(-.17,.043,-.059,.47,.070,.27,0xb79c71,sack).rotation.y=-.26;
 rock(.09,.04,-.183,.29,.056,.11,0x987a59,sack).rotation.y=.37;
 rock(.27,.035,-.035,.11,.055,.15,0xc8af83,sack).rotation.y=-.22;
 const receipt=inscription(sack,.20,.083,.133,.40,.173,['EMPTY SACK 2','M. FEN’S RULE','BELL FOUNDRY'],null,'#4e3b30');
 receipt.rotation.z=.17;
 const looseRule=rule(sack,-.25,.1,-.105,false);
 looseRule.rotation.y=-.72;
 const receiptText='Returned sack 2. Red rule, M. Fen. Bell Foundry.';
 const matchedText='M. FEN · PEG 17. District sheet ends here. Continued north on foot.';
 target(54.65,4.28,()=>record.freightSurveyRule?'E · Read the returned receipt':'E · Take the red folding rule',()=>{
  if(!record.liftFreightDelivered)return;
  if(!record.freightSurveyRule){
   record.freightSurveyRule=true;
   saveBasin();
  }
  tell(record.freightSurveyBedSeen&&!record.freightSurveyMatched
   ?'M. Fen, Bell Foundry. The fork in the rule matches the nick you saw on the casting bed.'
   :receiptText,6);
 },record.liftFreightDelivered?1.23:0);
 const sackTarget=targets.at(-1);sackTarget.attention=true;

 // A low, fixed bench lies in the dry eastern lane, off the old central reach.
 for(const x of [-.64,.64]){
  box(x,.29,0,.44,.68,.80,0x9c876e,bed);
  box(x,.035,0,.52,.17,.86,0x675d50,bed);
 }
 box(0,.66,0,1.91,.21,.96,0x91806a,bed);
 box(0,.782,-.06,1.73,.049,.71,steel,bed);
 box(-.35,.814,.167,.89,.026,.13,dark,bed);
 for(const side of [-1,1]){
  box(-.794,.818,.167+side*.048,.129,.018,.024,0xc0a26b,bed).rotation.y=side*.31;
  box(-.746,.825,.167+side*.037,.046,.028,.028,iron,bed);
 }
 for(const x of [-.62,-.42,-.22])box(x,.811,-.12,.014,.012,.09,dark,bed);
 inscription(bed,.42,.822,-.04,.61,.317,['M. FEN · PEG 17','DIST. SHEET ENDS','WALKED ON NORTH'],'#9b8c6c','#3b362e');
 const cover=group(.42,.836,-.041,bed);
 box(0,.021,0,.669,.037,.36,iron,cover);
 for(const x of [-.28,.28])box(x,.045,0,.039,.021,.29,steel,cover);
 box(0,.064,-.124,.104,.041,.06,wood,cover);
 box(.76,.775,-.35,.026,.063,.42,iron,bed);
 box(.76,.729,-.55,.026,.143,.025,iron,bed);
 box(.76,.66,-.57,.086,.11,.055,steel,bed);
 const seatedRule=rule(bed,-.71,.836,.167,true);
 solid(bedX,bedZ,1.91,.96);
 target(bedX,bedZ+1.22,()=>{
  if(record.freightSurveyMatched)return 'E · Read the maker’s mark';
  if(record.freightSurveyRule)return 'E · Lay the rule in the casting bed';
  return 'E · Inspect the casting bed';
 },()=>{
  if(record.freightSurveyMatched){
   tell(matchedText,6);
   return;
  }
  if(!record.freightSurveyRule){
   if(!record.freightSurveyBedSeen){record.freightSurveyBedSeen=true;saveBasin()}
   tell('A forked nick in the casting bed. The plate beside it is still shut.',5);
   return;
  }
  record.freightSurveyBedSeen=true;
  record.freightSurveyMatched=true;
  freightSurvey.reveal=0;
  freightSurvey.responseStep=0;
  saveBasin();
  tell(matchedText,6);
 },1.48);
 targets.at(-1).attention=true;

 // Use two existing, physically hung bells. Their ordinary examination stays independent.
 const bellCast=geometries.get('foundry bell casting');
 const bells=world.children.filter(node=>node.isMesh&&node.geometry===bellCast&&Math.abs(node.position.z-(foundry.z-4))<.05);
 const bellNear=bells.find(node=>node.position.x>foundry.x);
 const bellFar=bells.find(node=>node.position.x<foundry.x);
 freightSurvey={parent,sack,sackTarget,looseRule,seatedRule,cover,bellNear,bellFar,
  reveal:record.freightSurveyMatched?1.75:0,responseStep:2};
 tickFreightSurvey(0);
}

function tickFreightSurvey(dt){
 const survey=freightSurvey;
 if(!survey||survey.parent!==world||phase!=='desert')return;
 survey.sack.visible=!!record.liftFreightDelivered;
 survey.sackTarget.r=survey.sack.visible?1.23:0;
 survey.looseRule.visible=!record.freightSurveyRule;
 survey.seatedRule.visible=!!record.freightSurveyMatched;
 if(!record.freightSurveyMatched)return;
 survey.reveal=Math.min(1.75,survey.reveal+dt);
 survey.cover.position.x=.42-THREE.MathUtils.smoothstep(survey.reveal,.08,.62)*.695;
 const strikes=[.39,.86],pitches=[362.7,541.4],pans=[.29,-.24];
 if(survey.responseStep<2&&survey.reveal>=strikes[survey.responseStep]){
  const index=survey.responseStep++;
  if(audio?.state==='running'&&soundOn&&!overlay&&scoreBus){
   const now=audio.currentTime;
   playStem('block',now,pitches[index]*.63,.055,pans[index]);
   playStem('bronze',now+.017,pitches[index],index===0?.20:.11,pans[index]);
  }
 }
 if(survey.bellNear)survey.bellNear.rotation.z=freightBellSwing(survey.reveal-strikes[0],1);
 if(survey.bellFar)survey.bellFar.rotation.z=freightBellSwing(survey.reveal-strikes[1],-1);
}

function freightBellSwing(time,side){
 if(time<=0||time>=.8)return 0;
 return side*.09*Math.sin(time*17)*(1-time/.8)**2;
}
