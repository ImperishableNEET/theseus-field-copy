'use strict';

// Cartridge time advances with play. Weather is sampled from place, seed and date.
const fieldWeek=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
const fieldMonths=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const fieldEpoch=Date.UTC(1994,10,21),fieldDayMs=86400000;
const fieldDates=new Map();
function fieldDateAt(minutes){
 const day=Math.floor(minutes/1440);
 const cached=fieldDates.get(day);
 if(cached)return cached;
 const date=new Date(fieldEpoch+day*fieldDayMs),year=date.getUTCFullYear(),month=date.getUTCMonth();
 const yearStart=Date.UTC(year,0,1),yearLength=Date.UTC(year+1,0,1)-yearStart;
 const yearProgress=(date.getTime()-yearStart)/yearLength;
 const solarTilt=.17*Math.sin((yearProgress-.216)*2*Math.PI);
 const warmth=-Math.cos((yearProgress-.057)*2*Math.PI);
 const season=month<2||month===11?'winter':month<5?'spring':month<8?'summer':'autumn';
 const weekday=fieldWeek[((day%7)+7)%7];
 const result={day,year,yearProgress,season,solarTilt,warmth,weekday,label:weekday+' '+date.getUTCDate()+' '+fieldMonths[month]+' '+year};
 if(fieldDates.size>=8)fieldDates.delete(fieldDates.keys().next().value);
 fieldDates.set(day,result);
 return result;
}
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
 return fieldDateAt(minutes).weekday+'  '+fieldClockTime(minutes);
}
function fieldClockTime(minutes){
 return String(Math.floor(minutes/60)%24).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0');
}
let fieldWeather;
function fieldWind(){
 if(fieldWeather?.seed!==record.seed){
  const heading=tileNoise(0,0,804)*Math.PI*2;
  fieldWeather={seed:record.seed,x:Math.cos(heading),z:Math.sin(heading),offset:740*tileNoise(0,0,805)};
 }
 return fieldWeather;
}
function districtFrontPhase(x,z){
 const wind=fieldWind();
 const along=x*wind.x+z*wind.z,across=z*wind.x-x*wind.z;
 const bend=62*Math.sin(across/195)+35*Math.sin(across/79+wind.offset);
 return along+bend+wind.offset;
}
// Integrate the prevailing flow so fronts travel continuously across the map.
function fieldFrontDistance(minutes){
 return 8.5*minutes+102*Math.sin(minutes/62)+210*Math.sin(minutes/257);
}
function districtFrontValue(phase,minutes){
 return Math.cos((phase-fieldFrontDistance(minutes))*Math.PI*2/740);
}
const windShelterCache=new Map();
let windShelterSeed;
function windShelterAt(x,z,wx,wz){
 if(windShelterSeed!==record.seed){windShelterSeed=record.seed;windShelterCache.clear()}
 const ix=Math.floor(x/5),iz=Math.floor(z/5);
 const sector=Math.floor(Math.atan2(wx,wz)*8/Math.PI+.5);
 const tile=loadedTiles.get(Math.floor(x/tileSize+.5)+','+Math.floor(z/tileSize+.5));
 if(!tile)return 1;
 const key=ix+','+iz+','+sector;
 let shade=windShelterCache.get(key);
 if(shade?.tile!==tile){
  const sx=5*ix+2.5,sz=5*iz+2.5,y=sandHeight(sx,sz);
  const angle=sector*Math.PI/8,dx=Math.sin(angle),dz=Math.cos(angle);
  const near=sandHeight(sx-5*dx,sz-5*dz)-y;
  const far=sandHeight(sx-12*dx,sz-12*dz)-y;
  const lee=blendAt(Math.max(near,far*.58),.3,2.7);
  const forest=frontierCanopyCover(sx,sz)!==null;
  shade={tile,multiplier:(1-.57*lee)*(forest?.60:1)};
  if(windShelterCache.size>=384)windShelterCache.delete(windShelterCache.keys().next().value);
  windShelterCache.set(key,shade);
 }
 return shade.multiplier*(fieldShelterCover(x,z)===null?1:.30);
}
function fieldWindBackground(pressureAngle,solar,slow){
 return 1.1+1.8*solar+6.5*Math.abs(Math.sin(pressureAngle))*(.73+.27*slow);
}
function fieldWindAt(x,z,minutes=record.fieldMinutes){
 const base=fieldWind(),phase=districtFrontPhase(x,z);
 const pressureAngle=(phase-fieldFrontDistance(minutes))*Math.PI*2/740;
 const slow=Math.sin(minutes/166+x*.0023-z*.0011);
 // Winds veer around a passing front. The broad flow carries the front itself.
 const turn=.46*slow+.43*Math.sin(pressureAngle);
 const c=Math.cos(turn),s=Math.sin(turn);
 const wx=base.x*c-base.z*s,wz=base.z*c+base.x*s;
 const solar=.5+.5*Math.sin((minutes-540)*Math.PI/720);
 const openSpeed=fieldWindBackground(pressureAngle,solar,slow);
 const gustWave=Math.sin(1.22*minutes-(x*wx+z*wz)*.021)+.35*Math.sin(2.76*minutes+x*.047+z*.025);
 const openGust=blendAt(gustWave,.03,1.18)*(1.6+.69*openSpeed);
 const override=fieldWinterOverride()?.wind;
 const downwind=override?.bearing!=null?override.bearing*Math.PI/180:null;
 const dx=downwind===null?wx:Math.sin(downwind),dz=downwind===null?wz:-Math.cos(downwind);
 const speed=override?.speed??(fieldWinterOverride()?.storm==='dust'?Math.max(openSpeed,13):openSpeed),gust=override?.speed!=null?openGust*blendAt(speed,0,12):openGust;
 const shelter=windShelterAt(x,z,dx,dz);
 return {x:dx,z:dz,speed:speed*shelter,gust:gust*shelter,openSpeed:speed,openGust:gust,shelter};
}
function fieldWindHeading(wind){
 // Meteorological bearing reports the direction wind comes from.
 return (Math.round(Math.atan2(-wind.x,wind.z)*180/Math.PI)+360)%360;
}
function fieldAirQuality(x,z){
 const season=fieldDateAt(record.fieldMinutes),wind=fieldWindAt(x,z),biome=groundBiome(x,z);
 const rain=districtRain(x,z),floor=groundWinterAt(x,z);
 const clean=1-.86*rain;
 const loose=['sand','chalk','needle','copper'].includes(biome);
 const dry=1-blendAt(floor.wet+floor.snow,0,.55);
 const background=loose?93*blendAt(wind.speed+wind.gust,5,18)*dry*clean:0;
 const dustStorm=fieldWinterOverride()?.storm==='dust'?1:loose?dry*clean*
  blendAt(wind.openSpeed+wind.openGust,10.5,16)*blendAt(wind.shelter,.30,.87):0;
 const dust=Math.max(background,128*dustStorm);
 const leafSpring=treeLeafStage(x,z,season).buds;
 const vegetation=['wood','canopy','orchard','frostwood'].includes(biome)?1:.41;
 const pollen=53*vegetation*leafSpring*clean*(.45+.55*blendAt(wind.speed,0,6));
 let smoke=0;
 function plume(sx,sz,strength){
  const dx=x-sx,dz=z-sz,distance=Math.hypot(dx,dz);
  if(distance>46)return 0;
  const down=dx*wind.x+dz*wind.z,cross=Math.abs(dx*wind.z-dz*wind.x);
  const spread=1-blendAt(cross,2,5+.21*Math.max(0,down));
  const drift=wind.speed<1?1-blendAt(distance,3,18):spread*blendAt(down,-2,2)*(1-blendAt(distance,10,44));
  return strength*drift*(1-.65*rain);
 }
 const stove=quarryRailPoint(14,-14.6);
 if(quarrySettlements?.root.parent===world)smoke=plume(stove.x,stove.z,53);
 const tile=loadedTiles.get(Math.floor(x/tileSize+.5)+','+Math.floor(z/tileSize+.5));
 if(tile?.site?.kind===5)smoke=Math.max(smoke,plume(tile.site.x,tile.site.z,37));
 for(const flame of world.userData.wickSmokeSources??[])if(Math.hypot(flame.x-x,flame.z-z)<13)
  smoke=Math.max(smoke,plume(flame.x,flame.z,14));
 const amount=12+dust+pollen+smoke;
 const source=dust>=Math.max(pollen,smoke)&&dust>9?'dust':pollen>=smoke&&pollen>9?'pollen':smoke>9?'smoke':'clear';
 return {index:Math.round(amount/5)*5,source,dust,pollen,smoke,dustStorm};
}
function fieldVisibility(p,rain,snow,wind,air){
 const weather=fieldWeatherAt(p.x,p.z,Math.floor(record.fieldMinutes));
 const saturation=blendAt(weather.humidity,77,98),still=1-blendAt(wind.openSpeed,1.6,6);
 const mist=saturation*still*(1-blendAt(p.y,.4,4.5));
 const snowScreen=rain*snow*.008;
 const haze=mist*.012+air.smoke*.00016+air.dust*.000095+air.dustStorm*.019+snowScreen;
 return {haze,mist,paces:Math.round(2.75/(.008+haze+rain*.008))};
}
function fieldFireWarmth(p,wind){
 let heat=0;
 for(const flame of world.userData.wickSmokeSources??[]){
  const distance=Math.hypot(flame.x-p.x,flame.z-p.z);
  if(distance>=3.5)continue;
  const down=(p.x-flame.x)*wind.x+(p.z-flame.z)*wind.z;
  heat=Math.max(heat,7.2*(1-blendAt(distance,.60,3.5))*
   (1-.41*blendAt(wind.speed,3,14)+.12*blendAt(down,0,2)));
 }
 return heat;
}
function fieldExposure(p,weather,wind){
 const outside=phase==='desert';
 const liquid=outside&&!ferry?.passenger?fieldLiquidAt(p.x,p.z):dryFieldWater;
 const underRoof=outside&&fieldShelterCover(p.x,p.z)!==null;
 const treeCover=outside&&frontierCanopyCover(p.x,p.z)!==null;
 const precip=outside?districtRain(p.x,p.z):0;
 const snowMelt=.15+.85*blendAt(weather.temperature,-6,1.4);
 return {liquid,air:weather.temperature,humidity:weather.humidity,wind:outside?wind.speed:0,
  rain:precip*snowMelt*(underRoof?.08:treeCover?.49:1),fire:outside?fieldFireWarmth(p,wind):0};
}
function advanceBodyWetness(wet,exposure,dt,waterContact){
 const {rain,fire,air,humidity,wind}=exposure;
 // Water reaches lower layers first. The target caps soaking from shallow
 // crossings and lets a sustained shower accumulate even away from water.
 const moisture=Math.max(rain,waterContact);
 if(moisture>wet){
  const soaking=.37*rain+1.85*waterContact;
  wet+=(moisture-wet)*(1-Math.exp(-dt*soaking));
 }
 const evaporation=(.012+.0055*wind+.013*blendAt(air,5,30))*
  (1-.77*blendAt(humidity,50,100))*(1-.84*rain);
 const drying=evaporation+.044*fire;
 return THREE.MathUtils.clamp(wet*Math.exp(-dt*drying*(1-waterContact)),0,1);
}
function wetClothingChill(wet,air,wind){
 const cold=1-blendAt(air,6,25);
 const exposure=blendAt(wind,0,17);
 return wet*(1.7+5.8*cold+4.1*exposure);
}
function tickHeroWetness(dt){
 if(!dt||!record)return;
 const p=hero.position;
 const outside=phase==='desert';
 const weather=outside?fieldWeatherAt(p.x,p.z,Math.floor(record.fieldMinutes)):{temperature:15,humidity:62};
 const wind=outside?fieldWindAt(p.x,p.z):{speed:0,x:0,z:0};
 const exposure=fieldExposure(p,weather,wind);
 const depth=exposure.liquid.depth;
 const contact=riding?.46*blendAt(depth,.33,.84):blendAt(depth,.035,.63);
 record.heroWetness=advanceBodyWetness(Number.isFinite(record.heroWetness)?record.heroWetness:0,exposure,dt,contact);
}
function fieldFeelsLike(p,weather,wind){
 const air=weather.temperature;
 const chill=fieldWindChill(air,fieldWindExposure(wind,hero.rotation.y))??air;
 const humidHeat=8*blendAt(air,23,37)*blendAt(weather.humidity,52,96);
 const {liquid,fire}=fieldExposure(p,weather,wind);
 const immersion=blendAt(liquid.depth,.04,.95)*(riding?.52:1);
 const waterComfort=liquid.temperature===null?0:
  THREE.MathUtils.clamp((liquid.temperature-17)*.69,-13,5)*immersion;
 const dampChill=wetClothingChill(record.heroWetness??0,air,wind.speed)*(1-.54*immersion);
 return Math.min(54,Math.max(-65,chill+humidHeat+waterComfort+fire*(1-.53*immersion)-dampChill));
}
function fieldWindChill(celsius,speed){
 if(celsius>10||speed<=1.34)return null;
 const fahr=celsius*1.8+32,v=(speed*2.23694)**.16;
 return (35.74+.6215*fahr-35.75*v+.4275*fahr*v-32)/1.8;
}
// Approximate exposure of the face with a smooth angular falloff.
function fieldWindExposure(wind,yaw){
 const facingWind=wind.x*Math.sin(yaw)+wind.z*Math.cos(yaw);
 return wind.speed*(.55+.45*(.5+.5*facingWind));
}
function fieldWindPace(wind,dx,dz,braced){
 const load=blendAt(wind.speed+wind.gust,4,18);
 const along=wind.x*dx+wind.z*dz;
 return 1+load*along*(along<0?(braced?.035:.11):.024);
}
function districtFront(x,z,minutes){
 return districtFrontValue(districtFrontPhase(x,z),minutes);
}
function districtPrecipitation(phase,minutes){
 const weather=fieldWinterWeatherAt(minutes);
 return weather?.storm==='dust'?0:weather?.precipitation??(weather?.storm ? .82 :blendAt(districtFrontValue(phase,minutes),.34,.87));
}
function districtRain(x,z,minutes=record.fieldMinutes){
 if(!Number.isFinite(minutes))return 0;
 return districtPrecipitation(districtFrontPhase(x,z),minutes);
}
function fieldWinterOverride(){return typeof winterTrainer==='undefined'?null:winterTrainer}
function fieldWinterWeatherAt(minute){
 const trainer=fieldWinterOverride(),history=trainer?.weatherHistory;
 if(!history?.length)return trainer;
 for(let i=history.length-1;i>=0;i--)if(history[i].at<=minute)return history[i];
 return null;
}
function districtWetness(x,z,minutes=record.fieldMinutes){
 if(!Number.isFinite(minutes))return 0;
 return districtRecentPrecipitation(districtFrontPhase(x,z),minutes);
}
function districtRecentPrecipitation(phase,minutes){
 // Sample earlier rain so saturated ground and runoff outlast the downpour.
 // Rebuilding a tile or resuming a save reproduces the same local conditions.
 return .28*districtPrecipitation(phase,minutes-8)+.46*districtPrecipitation(phase,minutes-16)
  +.26*districtPrecipitation(phase,minutes-26);
}
let fieldWeatherReading;
function fieldClimatePlace(x,z,height){
 const plot=frontierLand(x,z),woods=blendAt(latitude(x,z),245,410);
 const coast=frontierWeight(plot,'tidal'),canopy=frontierWeight(plot,'canopy');
 const dry=frontierWeight(plot,'needle'),upland=uplandMix(x,z),frost=Math.max(0,-upland);
 const cirque=frontierWeight(plot,'cirque'),frostwood=frontierWeight(plot,'frostwood');
 const orchard=Math.max(0,-frontierMix(x,z));
 const elevation=Math.max(0,height??sandHeight(x,z));
 return {woods,coast,canopy,dry,elevation,cirque,frostwood,
  mean:11-3*woods-3*canopy-8*frost-7*cirque-5*frostwood+6*dry+orchard
   +1.5*Math.max(0,upland)-.085*elevation,
  annual:14-4*coast+3*dry,
  daily:6-2*coast-2*canopy+2*dry,
  stormPhase:climateNoise(x/650,z/650,806)*4};
}
function fieldTemperature(place,minute,date,precipitation){
 const weather=fieldWinterWeatherAt(minute),override=weather?.temperature;
 if(Number.isFinite(override))return override;
 if(weather?.storm==='snow')return -5;
 if(weather?.storm==='rain')return 14;
 if(weather?.storm==='hail')return 11;
 const sun=Math.sin((minute-540)/1440*2*Math.PI);
 const storm=3.8*Math.sin(minute/(1440*4.6)*2*Math.PI+place.stormPhase);
 return place.mean+place.annual*date.warmth+place.daily*sun*(1-.55*precipitation)+storm-2.5*precipitation;
}
function fieldStormAt(place,date,minute,phase,precipitation,temperature){
 const override=fieldWinterWeatherAt(minute)?.storm;
 const snowFraction=1-blendAt(temperature,-1.2,1.7);
 if(override&&override!=='dust')return {charge:precipitation*.94,snow:override==='snow'?1:0,hail:override==='hail'?.66:0};
 // Strong fronts can carry convection. Warm afternoons favor it, and
 // exposed uplands and coasts can occasionally sustain it below freezing.
 const front=districtFrontValue(phase,minute);
 const cell=.5+.5*Math.sin(minute/38+place.stormPhase+phase*.004);
 const afternoon=.5+.5*Math.sin((minute-640)*Math.PI/720);
 const unstable=blendAt(precipitation,.45,.96)*blendAt(cell,.50,.86);
 const warm=blendAt(temperature,7,21)*(.40+.43*afternoon+.17*blendAt(date.warmth,-.22,.55));
 const wintry=blendAt(place.cirque+.45*place.frostwood+.42*place.coast,.14,.78)*
  (1-blendAt(temperature,-.8,4))*blendAt(temperature,-14,-4)*.71;
 const frontal=blendAt(front,.30,.92);
 const charge=unstable*frontal*Math.max(warm,wintry);
 const coldAloft=1-blendAt(temperature,18,31);
 const hail=.62*blendAt(charge,.39,.76)*coldAloft*blendAt(temperature,-3,8);
 return {charge,snow:snowFraction*(1-hail),hail};
}
function fieldClimateAt(x,z,minute=record.fieldMinutes,height){
 const date=fieldDateAt(minute),place=fieldClimatePlace(x,z,height);
 const precipitation=districtRain(x,z,minute);
 const temperature=fieldTemperature(place,minute,date,precipitation);
 const storm=fieldStormAt(place,date,minute,districtFrontPhase(x,z),precipitation,temperature);
 const leafOut=blendAt(date.warmth,-.73,-.06);
 const senescence=date.yearProgress>.57?1-blendAt(date.warmth,-.55,.33):0;
 return {season:date.season,year:date.year,yearProgress:date.yearProgress,temperature,
  precipitation,snowfall:precipitation*storm.snow,hail:precipitation*storm.hail,
  rainfall:precipitation*(1-storm.snow-storm.hail),electrical:storm.charge,
  growth:leafOut*(1-.75*senescence)*(1-.46*place.dry),autumn:senescence};
}
// A cold storm stores most of its water. A warm front releases part of a
// recent snowpack after a lag, independent of which tiles were streamed.
function districtRunoff(x,z,minute){
 const place=fieldClimatePlace(x,z),phase=districtFrontPhase(x,z);
 let liquid=0;
 for(const [lag,weight] of [[8,.28],[16,.46],[26,.26]]){
  const at=minute-lag,date=fieldDateAt(at),precip=districtPrecipitation(phase,at);
  const temperature=fieldTemperature(place,at,date,precip);
  const storm=fieldStormAt(place,date,at,phase,precip,temperature);
  liquid+=weight*precip*(1-storm.snow-storm.hail*(1-blendAt(temperature,.5,8)));
 }
 const air=fieldTemperature(place,minute,fieldDateAt(minute),districtPrecipitation(phase,minute));
 if(air>1.5){
  let stored=0;
  for(const lag of [80,180,360]){
   const at=minute-lag,date=fieldDateAt(at),precip=districtPrecipitation(phase,at);
   const temperature=fieldTemperature(place,at,date,precip);
   if(temperature<1.7)stored+=precip*(1-blendAt(temperature,-1.2,1.7));
  }
  liquid+=.38*(stored/3)*blendAt(air,1.5,7);
 }
 return Math.min(1,liquid);
}
function fieldWeatherAt(x,z,minute){
 const cellX=Math.round(x/4)*4,cellZ=Math.round(z/4)*4;
 if(fieldWeatherReading?.seed===record.seed&&fieldWeatherReading.minute===minute&&
  fieldWeatherReading.x===cellX&&fieldWeatherReading.z===cellZ)return fieldWeatherReading;
 const place=fieldClimatePlace(cellX,cellZ);
 const at=Math.floor(record.fieldMinutes)===minute?record.fieldMinutes:minute;
 const phase=districtFrontPhase(cellX,cellZ),front=districtFrontValue(phase,at);
 const rain=districtPrecipitation(phase,minute),wet=districtRecentPrecipitation(phase,minute);
 const {woods,coast,canopy,dry,elevation}=place;
 const sun=Math.sin((minute-480)/1440*2*Math.PI);
 const temperature=fieldTemperature(place,at,fieldDateAt(at),rain);
 const humidity=Math.round(Math.max(15,Math.min(100,43+27*rain+18*wet+13*coast+14*canopy+8*woods-17*dry-8*sun)));
 const pressure=Math.round(1015-11*front-.12*elevation);
 return fieldWeatherReading={seed:record.seed,minute,x:cellX,z:cellZ,temperature,humidity,pressure};
}
const groundWinterPitch=16,groundWinterStep=30,groundWinterCache=new Map();
let groundWinterSeed,groundWinterPeriod;
function invalidateWinterClimate(){
 groundWinterCache.clear();
 fieldWeatherReading=undefined;
}
function groundWinterCell(x,z,minute){
 const key=x+','+z;
 const cached=groundWinterCache.get(key);
 if(cached)return cached;
 const px=x*groundWinterPitch,pz=z*groundWinterPitch;
 const place=fieldClimatePlace(px,pz),date=fieldDateAt(minute),phase=districtFrontPhase(px,pz);
 const localPrecipitation=districtPrecipitation(phase,minute);
 const temperature=fieldTemperature(place,minute,date,localPrecipitation);
 let snow=0,ice=0,wet=0;
 // Replay the recent weather from oldest to newest so fresh snow can cover ice
 // and meltwater can refreeze. The same date and seed reproduce the same ground.
 const trainer=fieldWinterOverride();
 if(trainer?.weatherHistory?.length||
    (trainer?.temperature??(place.mean+place.annual*date.warmth-place.daily))<11){
  const hour=60,first=Math.floor((minute-4320)/hour)*hour;
  for(let start=first;start<minute;start+=hour){
   const span=Math.min(hour,minute-start),at=start+span*.5,step=span/120;
   const moisture=(districtPrecipitation(phase,start+span*.15)+districtPrecipitation(phase,at)+
    districtPrecipitation(phase,start+span*.85))/3;
   const degrees=fieldTemperature(place,at,fieldDateAt(at),moisture);
   const forced=fieldWinterWeatherAt(at)?.storm;
   const frozen=forced==='snow'?1:forced?0:1-blendAt(degrees,-1.2,1.7);
   const melt=Math.min(snow,step*.29*blendAt(degrees,.1,10));
   snow=Math.min(1,snow-melt+step*.19*moisture*frozen*(1-.56*place.canopy-.22*place.dry));
   // Breezy, exposed ground dries sooner after a passing shower.
   const face=(phase-fieldFrontDistance(at))*Math.PI*2/740;
   const sun=.5+.5*Math.sin((at-540)*Math.PI/720);
   const breeze=fieldWindBackground(face,sun,Math.sin(at/166+px*.0023-pz*.0011));
   const drying=step*.17*blendAt(breeze,3,9)*(1-.65*place.canopy)*(1-moisture)*blendAt(degrees,0,9);
   wet=Math.min(1,wet*((span===hour?.768:.876)-drying)+step*.40*moisture*(1-frozen)+melt);
   const glaze=step*.29*wet*(1-blendAt(degrees,-3.2,.6));
   ice=Math.min(1,Math.max(0,ice-step*.23*blendAt(degrees,.2,7))+glaze);
   wet-=glaze;
  }
 }
 const rainWet=districtRecentPrecipitation(phase,minute)*blendAt(temperature,-1.2,1.7);
 const result={snow,ice:ice*(1-.80*snow),wet:Math.max(wet,rainWet),temperature,elevation:place.elevation};
 if(groundWinterCache.size>=4096)groundWinterCache.delete(groundWinterCache.keys().next().value);
 groundWinterCache.set(key,result);
 return result;
}
function groundWinterAt(x,z,height){
 if(!Number.isFinite(record?.fieldMinutes))return {snow:0,ice:0,wet:0,temperature:.5};
 const period=Math.floor(record.fieldMinutes/groundWinterStep);
 if(groundWinterSeed!==record.seed||groundWinterPeriod!==period){
  groundWinterSeed=record.seed;groundWinterPeriod=period;groundWinterCache.clear();
 }
 const gx=x/groundWinterPitch,gz=z/groundWinterPitch,ix=Math.floor(gx),iz=Math.floor(gz);
 const minute=period*groundWinterStep,tx=gx-ix,tz=gz-iz;
 const nw=groundWinterCell(ix,iz,minute),ne=groundWinterCell(ix+1,iz,minute);
 const sw=groundWinterCell(ix,iz+1,minute),se=groundWinterCell(ix+1,iz+1,minute);
 const lerp=THREE.MathUtils.lerp;
 const sample=key=>lerp(lerp(nw[key],ne[key],tx),lerp(sw[key],se[key],tx),tz);
 const lapse=Number.isFinite(height)?(Math.max(0,height)-sample('elevation'))*.085:0;
 const trainer=fieldWinterOverride(),temperature=trainer?.temperature??(sample('temperature')-lapse);
 const cover=trainer?.cover;
 return {snow:cover==null?sample('snow'):Number(cover==='snow'),
  ice:cover==null?sample('ice'):Number(cover==='ice'),wet:sample('wet'),
  temperature:THREE.MathUtils.clamp(.5+temperature/80,0,1)};
}
function makeFieldRain(group){
 const drops=240,geometry=new THREE.BufferGeometry();
 geometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array(drops*9),3).setUsage(THREE.DynamicDrawUsage));
 const streaks=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({side:THREE.DoubleSide,color:0xc8d2d4,transparent:true,depthWrite:false}));
 streaks.frustumCulled=false;streaks.visible=false;streaks.userData.temporary=true;group.add(streaks);
 return streaks;
}
function makeFrontierDust(group){
 const geom=new THREE.BufferGeometry();
 geom.setAttribute('position',new THREE.BufferAttribute(new Float32Array(24*9),3).setUsage(THREE.DynamicDrawUsage));
 const dust=new THREE.Mesh(geom,new THREE.MeshBasicMaterial({color:0xd4ba8c,side:THREE.DoubleSide,
  transparent:true,depthWrite:false}));
 dust.userData.temporary=true;dust.frustumCulled=false;dust.visible=false;group.add(dust);
 return dust;
}
function wrapWeather(v,span){return v-Math.floor(v/span)*span}
function updateFrontierDust(dust,p,rain,wind,flow,dustStorm){
 const kind=groundBiome(p.x,p.z);
 const surface=groundWinterAt(p.x,p.z,p.y);
 const loose=kind==='sand'||kind==='chalk'||kind==='copper'||kind==='needle';
 const blowingSnow=surface.snow>.30&&surface.temperature<.49;
 const powder=blowingSnow?blendAt(surface.snow,.30,.68)*(1-.70*surface.wet):0;
 const dry=loose?(1-blendAt(surface.wet+surface.snow,0,.50))*(1-.9*rain):0;
 const gust=Math.max(dustStorm*.93,blendAt(wind.speed+wind.gust,7,17)*Math.max(powder,dry));
 dust.visible=gust>.20;
 if(!dust.visible)return;
 const attr=dust.geometry.attributes.position,n=Math.ceil(gust*24);
 for(let i=0;i<n;i++){
  // Wrap around the observer but stay attached to the ground when riding past.
  const x=p.x+wrapWeather(flow.dustX+i*11.317-p.x,20)-10;
  const z=p.z+wrapWeather(flow.dustZ+i*17.215-p.z,20)-10;
  const y=sandHeight(x,z)+.15+(i%5)*.08;
  const length=.29+(i%7)*.068;
  attr.setXYZ(i*3,x-wind.z*.037,y,z+wind.x*.037);
  attr.setXYZ(i*3+1,x+wind.z*.037,y+.05,z-wind.x*.037);
  attr.setXYZ(i*3+2,x+wind.x*length,y+.027,z+wind.z*length);
 }
 dust.geometry.setDrawRange(0,n*3);attr.needsUpdate=true;
 dust.material.color.setHex(blowingSnow?0xd5dfe6:0xd4ba8c);
 dust.material.opacity=(gust-.16)*.56;
}
function updateFieldRain(streaks,p,minutes,precipitation,light,storm,wind,flow){
 const snowFraction=storm.snow;
 streaks.visible=precipitation>.035;
 if(!streaks.visible)return;
 const time=minutes/.75,positions=streaks.geometry.attributes.position;
 const slant=(wind.openSpeed+wind.openGust*.55)/12;
 const drops=Math.floor(positions.count/3*(.15+.85*precipitation)),span=22,height=13;
 // Reject offscreen drops before querying shelter and forest geometry. Keep a
 // generous border for a frame of camera travel and the length of a streak.
 const m=camera.matrixWorld.elements,proj=camera.projectionMatrix.elements;
 const halfX=(1.18+Math.abs(proj[8]))/proj[0],halfY=(1.18+Math.abs(proj[9]))/proj[5];
 let drawn=0;
 for(let i=0;i<drops;i++){
  const type=(i*.61803398875)%1;
  const flake=type<snowFraction,hail=!flake&&type<snowFraction+storm.hail;
  const drift=flake?1.35:hail?.34:.68;
  const sway=flake?Math.sin(time*1.6+i*4.73)*.6:0;
  const x=p.x+wrapWeather(i*17.173+flow.rainX*drift-p.x+sway,span)-span*.5;
  const z=p.z+wrapWeather(i*13.761+flow.rainZ*drift-p.z-sway,span)-span*.5;
  const y=p.y+wrapWeather(i*5.319-time*(flake?1.6+(i%7)*.12:hail?22+(i%4)*.8:17)-p.y,height)-1.2;
  const dx=x-camera.position.x,dy=y-camera.position.y,dz=z-camera.position.z;
  const depth=-(dx*m[8]+dy*m[9]+dz*m[10]);
  if(depth<1.55||Math.abs(dx*m[0]+dy*m[1]+dz*m[2])>depth*halfX+1||
     Math.abs(dx*m[4]+dy*m[5]+dz*m[6])>depth*halfY+1)continue;
  const cover=fieldShelterCover(x,z);
  if(cover!==null&&y<cover)continue;
  if(i%4!==0){
   const crown=frontierCanopyCover(x,z);
   if(crown!==null&&y<crown)continue;
  }
  // Cap projected streak length near the rider so a drop cannot mask the reins.
  const w=flake?Math.min(.083,.010*depth):hail?Math.min(.054,.0085*depth):Math.min(.029,.0031*depth);
  const length=flake?w*1.6:hail?w*2.1:Math.min(.43,.064*depth);
  positions.setXYZ(drawn*3,x-m[0]*w,y-m[1]*w,z-m[2]*w);
  positions.setXYZ(drawn*3+1,x+m[0]*w,y+m[1]*w,z+m[2]*w);
  positions.setXYZ(drawn*3+2,x-slant*length*wind.x,y+length,z-slant*length*wind.z);
  drawn++;
 }
 streaks.visible=drawn>0;
 if(!drawn)return;
 streaks.geometry.setDrawRange(0,drawn*3);
 streaks.material.color.setRGB(.58+.34*snowFraction,.64+.29*snowFraction,.66+.34*snowFraction);
 streaks.material.opacity=precipitation*(.31+.15*light+.43*snowFraction);
 positions.needsUpdate=true;
}
const fieldReducedFlash=window.matchMedia('(prefers-reduced-motion: reduce)');
const lightningInk=new THREE.Color(0xe1e7ff);
function tickFieldThunder(atmosphere,p,storm){
 const thunder=atmosphere.thunder??={probe:0,next:0,heardAt:Infinity};
 if(elapsed>=thunder.heardAt){
  thunder.heardAt=Infinity;
  thunder.lastHeard=elapsed;
  playFieldThunder(thunder.level,thunder.pan);
 }
 if(storm.charge>.26&&elapsed>=thunder.probe&&elapsed>=thunder.next){
  thunder.probe=elapsed+1.5;
  const beat=Math.floor(record.fieldMinutes/1.125);
  const px=Math.floor(p.x/96),pz=Math.floor(p.z/96);
  if(tileNoise(px,pz,8901+beat)<.17*storm.charge+.06){
   const angle=tileNoise(px,pz,9001+beat)*Math.PI*2;
   const distance=.6+3.5*tileNoise(px,pz,9211+beat);
   thunder.started=elapsed;
   thunder.heardAt=elapsed+distance*.83;
   thunder.level=(.55+.45*storm.charge)/(1+.19*distance);
   thunder.pan=.62*(Math.sin(angle)*camera.matrixWorld.elements[0]+Math.cos(angle)*camera.matrixWorld.elements[2]);
   thunder.next=elapsed+9+7*distance;
  }
 }
 const age=elapsed-(thunder.started??-100);
 return fieldReducedFlash.matches||age>.46?0:thunder.level*.34*(1-blendAt(age,0,.46));
}
const skyNightTint=new THREE.Color(0x788898),skyDayTint=new THREE.Color(0xd7e0d7);
const duskInk=new THREE.Color(0xc99079),weatherInk=new THREE.Color(0x929c9b),nightWeatherInk=new THREE.Color(0x48505e);
const fieldStarGroups=[
 [[21,42],[24,44],[28,43],[27,39],[24,38],[21,42]],
 [[64,39],[67,42],[70,45],[73,44],[76,46]],
 [[95,47],[96,43],[99,40],[101,43],[104,46],[100,47]]
];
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
  data[k]=255*(.61*octave(x,y,16,8,51)+.29*octave(x,y,4,4,52)+.10*octave(x,y,2,2,53));
  data[k+1]=tileNoise(x,y,61)>.977?135+120*tileNoise(x,y,62):0;data[k+3]=255;
 }
 for(const group of fieldStarGroups)for(const [x,y] of group)data[(y*w+x)*4+1]=255;
 const chart=[];
 for(let y=h/2;y<h;y++)for(let x=0;x<w;x++){
  const brilliance=data[(y*w+x)*4+1];
  if(brilliance)chart.push([((x+.5)/w-.5)*2*Math.PI,((y+.5)/h-.5)*Math.PI,brilliance/255]);
 }
 const planets=[[31,29,22],[31,19,13]].map(ink=>Object.assign(new THREE.Vector3(),{ink}));
 const plate=new THREE.DataTexture(data,w,h);plate.wrapS=plate.wrapT=THREE.RepeatWrapping;
 plate.magFilter=plate.minFilter=THREE.NearestFilter;plate.needsUpdate=true;
 const uniforms={plate:{value:plate},horizon:{value:new THREE.Color()},solar:{value:new THREE.Vector3()},
  lunar:{value:new THREE.Vector3()},light:{value:1},cover:{value:.4},drift:{value:0},driftZ:{value:0},sidereal:{value:0},
  chart:{value:chart},planets:{value:planets}};
 const material=new THREE.ShaderMaterial({uniforms,depthTest:false,depthWrite:false,
 vertexShader:`varying vec3 ray;
 void main(){vec2 center=projectionMatrix[2].xy;
 ray=vec3((position.xy+center)/vec2(projectionMatrix[0][0],projectionMatrix[1][1]),-1.)*mat3(viewMatrix);
 gl_Position=vec4(position.xy,1.,1.);}`,
 fragmentShader:`varying vec3 ray;uniform sampler2D plate;uniform vec3 horizon,solar,lunar,planets[2];uniform float light,cover,drift,driftZ,sidereal;
 void main(){
 vec3 d=normalize(ray);float y=max(0.,d.y);
 vec2 uv=vec2(atan(d.z,d.x)/6.2831853+.5,asin(clamp(d.y,-1.,1.))/3.14159265+.5);
 vec3 sky=mix(horizon,mix(vec3(.016,.024,.055),vec3(.15,.31,.49),light),smoothstep(0.,.72,y));
 float stars=texture2D(plate,uv-vec2(sidereal/6.2831853,0.)).g*(1.-smoothstep(.16,.54,light))*smoothstep(.015,.24,y);
 sky=mix(sky,vec3(.72,.75,.73),stars);
 float twilight=1.-smoothstep(.32,.70,light);
 sky=mix(sky,vec3(.94,.83,.46),smoothstep(.99996,.999985,dot(d,planets[0]))*twilight*smoothstep(.017,.11,y));
 sky=mix(sky,vec3(.92,.39,.21),smoothstep(.99996,.999985,dot(d,planets[1]))*twilight*smoothstep(.017,.11,y));
 float disc=dot(d,solar),moon=dot(d,lunar);
 sky=mix(sky,vec3(1.,.83,.49),smoothstep(.99925,.99945,disc)*
  (1.-smoothstep(.99955,.99964,moon))*smoothstep(-.035,.025,d.y));
 if(moon>.99955){
  vec3 limb=(d-lunar*moon)/.030;
  float lit=dot(limb,solar)-sqrt(max(0.,1.-dot(limb,limb)))*dot(lunar,solar);
  sky=mix(sky,vec3(.67,.73,.76),smoothstep(-.025,.025,lit)*smoothstep(.99955,.99964,moon)*smoothstep(-.035,.025,d.y));
 }
 // Project a drifting deck onto the dome without a pole at the zenith.
 vec2 cuv=vec2(.5+drift,.21+driftZ)+d.xz*vec2(.56,.96)/(.42+y);
 float density=texture2D(plate,cuv).r;
 float threshold=.77-.39*cover;
 // Two cuts in the cloud plate give a bright lip and a rain-dark belly.
 float cloud=smoothstep(threshold,threshold+.055,density)*smoothstep(.014,.145,y);
 vec3 ink=mix(vec3(.067,.081,.115),mix(vec3(.77,.76,.69),vec3(.45,.50,.52),cover),light);
 float trim=(1.-smoothstep(.03,.27,abs(solar.y)))*(1.-cover);
 float depth=density-threshold;
 if(depth<.11)ink=ink*1.14+vec3(.22,.085,.024)*trim;
 else if(depth>.23)ink*=.83-.10*cover;
 gl_FragColor=vec4(mix(sky,ink,cloud*.88),1.);
 #include <colorspace_fragment>
 }`});
 const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));
 const sky=new THREE.Mesh(geometry,material);sky.renderOrder=-100;sky.frustumCulled=false;
 sky.userData.temporary=true;sky.userData.titleSky=plate;sky.userData.fieldSky=true;group.add(sky);
 group.userData.atmosphere={uniforms,hemi,sun,nightColor:new THREE.Color(),mixDay:new THREE.Color(),
  mixNight:new THREE.Color(),light:1,cover:0,rain:makeFieldRain(group),dust:makeFrontierDust(group)};
}
function fieldOrbits(t,u){
 const angle=(t%1440/1440-.25)*2*Math.PI;
 // The tilted lunar track usually carries a new moon above or below the sun.
 const month=12.375*1440,moonAngle=angle-(t%month/month+.35)*2*Math.PI;
 const lunarNode=(t%(132*1440)/(132*1440)+.21)*2*Math.PI;
 const tilt=fieldDateAt(t).solarTilt;
 u.solar.value.set(Math.cos(angle),.69*Math.sin(angle)+tilt,-.50*Math.sin(angle)).normalize();
 u.lunar.value.set(Math.cos(moonAngle),.69*Math.sin(moonAngle)+tilt+.13*Math.sin(moonAngle-lunarNode),
  -.50*Math.sin(moonAngle)).normalize();
 u.sidereal.value=(t%(1440*365)/(1440*365))*2*Math.PI;
 const inner=angle+.43*Math.cos(t/(1440*18)*2*Math.PI),outerPlanet=angle-t/(1440*37)*2*Math.PI-2.4;
 u.planets.value[0].set(Math.cos(inner),.63*Math.sin(inner)+tilt+.043,-.54*Math.sin(inner)).normalize();
 u.planets.value[1].set(Math.cos(outerPlanet),.59*Math.sin(outerPlanet)+tilt+.10,-.56*Math.sin(outerPlanet)).normalize();
}
function updateFieldSky(p,v,fringe,upland,outer){
 const a=world.userData.atmosphere;if(!a)return;
 const u=a.uniforms,t=record.fieldMinutes;
 fieldOrbits(t,u);
 const elevation=u.solar.value.y;
 const eclipse=blendAt(u.solar.value.dot(u.lunar.value),.9977,.9999)*blendAt(elevation,.02,.12);
 const light=blendAt(elevation,-.19,.24)*(1-.33*eclipse);
 const wood=blendAt(v,300,405)*(1-blendAt(v,595,710))*(1-Math.abs(fringe))*(1-Math.abs(upland));
 const phase=districtFrontPhase(p.x,p.z),front=districtFrontValue(phase,t),rain=districtPrecipitation(phase,t);
 const reading=fieldWeatherAt(p.x,p.z,Math.floor(t));
 const storm=fieldStormAt(fieldClimatePlace(p.x,p.z,p.y),fieldDateAt(t),t,phase,rain,reading.temperature);
 const flash=tickFieldThunder(a,p,storm);
 const cover=THREE.MathUtils.clamp(.16+.74*blendAt(front,-.76,.72)+.16*wood-.09*Math.max(0,-upland),0,1);
 function tint(out,base,offset){
  return out.copy(base[0]).lerp(base[1],blendAt(v,300,405)).lerp(base[2],blendAt(v,595,710))
   .lerp(frontierSky[offset+Number(fringe<0)],Math.abs(fringe)*.88)
   .lerp(uplandSky[offset+Number(upland<0)],Math.abs(upland)*.88);
 }
 tint(scene.background,daylight,0);tint(a.nightColor,moonlight,2);
 if(outer){
  const day=a.mixDay.setRGB(0,0,0),night=a.mixNight.setRGB(0,0,0);
  let total=0;
  for(const {cell,weight} of outer.samples){
   const mass=(weight/outer.first)**3,palette=getFrontierColors(cell.kind);
   day.r+=palette.sky.r*mass;day.g+=palette.sky.g*mass;day.b+=palette.sky.b*mass;
   night.r+=palette.night.r*mass;night.g+=palette.night.g*mass;night.b+=palette.night.b*mass;
   total+=mass;
  }
  scene.background.lerp(day.multiplyScalar(1/total),outer.first*.90);
  a.nightColor.lerp(night.multiplyScalar(1/total),outer.first*.90);
 }
 scene.background.lerp(weatherInk,cover*.30).lerp(duskInk,(1-blendAt(Math.abs(elevation),.015,.27))*(1-cover*.6))
  .lerp(a.nightColor.lerp(nightWeatherInk,cover*.25),1-light);
 if(flash>0)scene.background.lerp(lightningInk,flash);
 u.horizon.value.copy(scene.background);u.light.value=a.light=light;u.cover.value=a.cover=cover;
 const wind=fieldWindAt(p.x,p.z,t),air=fieldAirQuality(p.x,p.z);
 const visibility=fieldVisibility(p,rain,storm.snow,wind,air);
 a.visibility=visibility;
 const hazeInk=a.hazeInk??=new THREE.Color();
 if(air.dustStorm>.02){
  hazeInk.setHex(0xc2a17b);
  scene.background.lerp(hazeInk,air.dustStorm*.52);
  u.horizon.value.copy(scene.background);
 }
 const flow=a.airTravel??={clock:elapsed,cloudX:0,cloudZ:0,rainX:0,rainZ:0,dustX:0,dustZ:0};
 const dt=Math.max(0,Math.min(.12,elapsed-flow.clock));
 flow.clock=elapsed;
 const loft=dt*(wind.openSpeed+.28*wind.openGust);
 const floor=dt*Math.max(air.dustStorm*6,wind.speed+.4*wind.gust);
 flow.cloudX=(flow.cloudX-wind.x*loft*.00018)%1;
 flow.cloudZ=(flow.cloudZ-wind.z*loft*.00031)%1;
 flow.rainX+=wind.x*loft;flow.rainZ+=wind.z*loft;
 flow.dustX+=wind.x*floor;flow.dustZ+=wind.z*floor;
 u.drift.value=flow.cloudX;
 u.driftZ.value=flow.cloudZ;
 const dispersal=blendAt(wind.openSpeed,4,14)*(1-rain);
 scene.fog.color.copy(scene.background);scene.fog.density=visibility.haze+.0068+.0026*cover+.0016*wood+.009*rain+
  .0042*frontierWeight(outer,'tidal')*(1-.66*dispersal)+.0012*frontierWeight(outer,'canopy')-.0016*frontierWeight(outer,'needle')-.0016*dispersal;
 a.hemi.intensity=.86+.27*light+flash*.8;a.sun.intensity=(.74+1.34*light)*(1-.25*cover);
 a.sun.position.copy(elevation>=0?u.solar.value:u.lunar.value);a.sun.position.y=Math.max(.22,a.sun.position.y);
 a.sun.color.setRGB(.62+.38*light,.70+.14*light,.95-.29*light);
 updateFieldRain(a.rain,p,t,rain,light,storm,wind,flow);
 updateFrontierDust(a.dust,p,rain,wind,flow,air.dustStorm);
 nightSky=elevation<-.10;
}
