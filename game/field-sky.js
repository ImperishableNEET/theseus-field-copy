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
 const override=fieldWinterOverride()?.wind;
 const outflow=override?0:fieldOutflowAt(x,z,minutes,phase);
 // Winds veer around a passing front. The broad flow carries the front itself.
 const turn=.46*slow+.43*Math.sin(pressureAngle)+.68*outflow;
 const c=Math.cos(turn),s=Math.sin(turn);
 const wx=base.x*c-base.z*s,wz=base.z*c+base.x*s;
 const solar=.5+.5*Math.sin((minutes-540)*Math.PI/720);
 const openSpeed=fieldWindBackground(pressureAngle,solar,slow)+5.4*outflow;
 const gustWave=Math.sin(1.22*minutes-(x*wx+z*wz)*.021)+.35*Math.sin(2.76*minutes+x*.047+z*.025);
 const openGust=blendAt(gustWave,.03,1.18)*(1.6+.69*openSpeed)+3.8*outflow;
 const downwind=override?.bearing!=null?override.bearing*Math.PI/180:null;
 const dx=downwind===null?wx:Math.sin(downwind),dz=downwind===null?wz:-Math.cos(downwind);
 const speed=override?.speed??(fieldWinterOverride()?.storm==='dust'?Math.max(openSpeed,13):openSpeed),gust=override?.speed!=null?openGust*blendAt(speed,0,12):openGust;
 const shelter=windShelterAt(x,z,dx,dz);
 return {x:dx,z:dz,speed:speed*shelter,gust:gust*shelter,openSpeed:speed,openGust:gust,shelter,outflow:outflow*shelter};
}
function fieldWindHeading(wind){
 // Meteorological bearing reports the direction wind comes from.
 return (Math.round(Math.atan2(-wind.x,wind.z)*180/Math.PI)+360)%360;
}
function fieldAirQuality(x,z,wind=fieldWindAt(x,z),rain=districtRain(x,z),weather){
 const season=fieldDateAt(record.fieldMinutes),biome=groundBiome(x,z);
 const clean=1-.86*rain;
 const override=fieldWinterOverride();
 let background=0,dustStorm=override?.storm==='dust'?1:0;
 const dustSoil=newFrontierBiomes[biome]?.dust??Number(biome==='sand'||biome==='chalk'||biome==='needle'||biome==='copper');
 if(dustSoil){
  const grit=blendAt(wind.speed+wind.gust,5,18);
  const lift=dustStorm?0:blendAt(wind.openSpeed+wind.openGust,10.5,16);
  if(grit||lift){
   const floor=groundWinterAt(x,z),dry=1-blendAt(floor.wet+floor.snow,0,.55);
   background=93*grit*dry*clean*dustSoil;
   if(lift)dustStorm=dry*clean*lift*blendAt(wind.shelter,.30,.87)*dustSoil;
  }
 }
 const dust=Math.max(background,128*dustStorm);
 const leafSpring=treeLeafStage(x,z,season).buds;
 const vegetation=biome==='wood'||biome==='canopy'||biome==='orchard'||biome==='frostwood'||
  biome==='meadow'||newFrontierBiomes[biome]?.wooded?1:.41;
 const pollen=53*vegetation*leafSpring*clean*(.45+.55*blendAt(wind.speed,0,6));
 let smoke=0;
 function plume(sx,sz,strength){
  const dx=x-sx,dz=z-sz;
  if(dx*dx+dz*dz>46*46)return 0;
  const distance=Math.hypot(dx,dz);
  const down=dx*wind.x+dz*wind.z,cross=Math.abs(dx*wind.z-dz*wind.x);
  const spread=1-blendAt(cross,2,5+.21*Math.max(0,down));
  const drift=wind.speed<1?1-blendAt(distance,3,18):spread*blendAt(down,-2,2)*(1-blendAt(distance,10,44));
  return strength*drift*(1-.65*rain);
 }
 if(quarrySettlements?.root.parent===world){
  const stove=quarryRailPoint(14,-14.6);
  smoke=plume(stove.x,stove.z,53);
 }
 const tile=loadedTiles.get(Math.floor(x/tileSize+.5)+','+Math.floor(z/tileSize+.5));
 if(tile?.site?.kind===5)smoke=Math.max(smoke,plume(tile.site.x,tile.site.z,37));
 for(const flame of world.userData.wickSmokeSources??[]){
  const dx=flame.x-x,dz=flame.z-z;
  if(dx*dx+dz*dz<13*13)smoke=Math.max(smoke,plume(flame.x,flame.z,14*(flame.smoke??1)));
 }
 const stagnant=1-blendAt(wind.speed+.3*wind.gust,1.1,4.6);
 const smog=override?.sky==='smog'?50*clean:smoke&&stagnant?
  smoke*stagnant*blendAt((weather??fieldWeatherAt(x,z,Math.floor(record.fieldMinutes))).humidity,50,91)*
   (.42+.58*(1-wind.shelter))*1.65:0;
 const amount=12+dust+pollen+smoke+smog;
 const source=dust>=Math.max(pollen,smoke,smog)&&dust>9?'dust':smog>12&&smog>=pollen?'smog':
  pollen>=smoke&&pollen>9?'pollen':smoke>9?'smoke':'clear';
 return {index:Math.round(amount/5)*5,source,dust,pollen,smoke,smog,dustStorm};
}
function fieldVisibility(p,rain,snow,wind,air,weather=fieldWeatherAt(p.x,p.z,Math.floor(record.fieldMinutes))){
 const saturation=blendAt(weather.humidity,76,96),still=1-blendAt(wind.speed,1.5,5.8);
 let natural=0;
 if(saturation&&still){
  const valley=Math.max(sandHeight(p.x-12,p.z+12),sandHeight(p.x+12,p.z-12))-p.y;
  const bank=(1-blendAt(lakeDistance(p.x,p.z),.8,2.5))*.56;
  const low=Math.max(bank,blendAt(valley,-.45,2.6));
  const minute=record.fieldMinutes%1440,cool=1-blendAt(Math.abs(minute-335),95,290);
  const wet=districtWetness(p.x,p.z),weatherRule=fieldWeatherRule(p.x,p.z);
  natural=saturation*still*(.28+.72*low)*(.37+.43*cool+.20*wet+(weatherRule?.mist??0)*cool);
 }
 const mist=Math.max(natural,fieldWinterOverride()?.sky==='fog'?.92*(1-rain*.35):0);
 const snowScreen=rain*snow*.008;
 const {steam,blizzard}=fieldSurfaceWeather(p,rain,wind,weather);
 const haze=mist*.030+air.smoke*.00013+air.smog*.00034+air.dust*.000095+air.dustStorm*.019+rain*.007+
  snowScreen+steam*.011+blizzard*.038;
 return {haze,mist,steam,blizzard,smog:blendAt(air.smog,8,52),paces:Math.round(1.53/(.0051+haze))};
}
function fieldFireWarmth(p,wind){
 let heat=0;
 for(const flame of world.userData.wickSmokeSources??[]){
  const distance=Math.hypot(flame.x-p.x,flame.z-p.z);
  if(distance>=3.5)continue;
  const down=(p.x-flame.x)*wind.x+(p.z-flame.z)*wind.z;
  heat=Math.max(heat,7.2*(flame.heat??1)*(1-blendAt(distance,.60,3.5))*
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
function fieldWeatherRule(x,z){
 const profile=frontierRecipes[frontierRecipeAt(x,z)?.id]?.weather;
 const {dry,rain}=fieldBiomeAir(x,z),weight=profile?frontierRecipeFade(x,z):0;
 if(!weight&&!dry&&!rain)return null;
 return {arrival:(profile?.arrival??0)*weight+rain,departure:(profile?.departure??0)*weight+rain,
  mist:(profile?.mist??0)*weight+Math.max(0,rain),dry};
}
function districtCloudRain(phase,minutes,rule=null){
 const weather=fieldWinterWeatherAt(minutes);
 if(weather?.storm==='dust')return 0;
 if(weather?.precipitation!=null)return weather.precipitation;
 if(weather?.storm)return .82;
 if(weather?.sky)return weather.sky==='shower'?.19:weather.sky==='virga'?.34:0;
 const angle=(phase-fieldFrontDistance(minutes))*Math.PI*2/740;
 const front=Math.cos(angle);
 const approach=rule ? .5+.5*Math.sin(angle) : 0;
 const shift=rule?(rule.departure+(rule.arrival-rule.departure)*approach)*(1-blendAt(front,.65,.96)):0;
 return blendAt(front+shift,.34,.87);
}
function districtPrecipitation(phase,minutes,rule=null){
 const aloft=districtCloudRain(phase,minutes,rule);
 return aloft<=.001?aloft:aloft*(1-fieldVirgaFraction(minutes,rule,aloft));
}
function districtRain(x,z,minutes=record.fieldMinutes){
 if(!Number.isFinite(minutes))return 0;
 return districtPrecipitation(districtFrontPhase(x,z),minutes,fieldWeatherRule(x,z));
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
 return districtRecentPrecipitation(districtFrontPhase(x,z),minutes,fieldWeatherRule(x,z));
}
function districtRecentPrecipitation(phase,minutes,rule){
 // Sample earlier rain so saturated ground and runoff outlast the downpour.
 // Rebuilding a tile or resuming a save reproduces the same local conditions.
 return .28*districtPrecipitation(phase,minutes-8,rule)+.46*districtPrecipitation(phase,minutes-16,rule)
  +.26*districtPrecipitation(phase,minutes-26,rule);
}
let fieldWeatherReading;
function fieldClimatePlace(x,z,height){
 const plot=frontierLand(x,z),woods=blendAt(latitude(x,z),245,410);
 const coast=frontierWeight(plot,'tidal'),canopy=frontierWeight(plot,'canopy');
 const dry=frontierWeight(plot,'needle'),upland=uplandMix(x,z),frost=Math.max(0,-upland);
 const cirque=frontierWeight(plot,'cirque'),frostwood=frontierWeight(plot,'frostwood');
 const orchard=Math.max(0,-frontierMix(x,z));
 const elevation=Math.max(0,height??sandHeight(x,z));
 let meanShift=0,annualShift=0,dailyShift=0,weightSum=0;
 for(const {cell,weight} of plot?.samples??[]){
  const mass=(weight/plot.first)**3;
  weightSum+=mass;
  const climate=newFrontierBiomes[cell.kind]?.climate;
  if(climate){meanShift+=climate[0]*mass;annualShift+=climate[1]*mass;dailyShift+=climate[2]*mass}
 }
 const influence=weightSum?plot.first/weightSum:0;
 const recipe=frontierRecipeAt(x,z),temperature=frontierRecipes[recipe?.id]?.temperature;
 const localChill=temperature?temperature*frontierRecipeFade(x,z,recipe):0;
 return {woods,coast,canopy,dry,elevation,cirque,frostwood,
  mean:11-3*woods-3*canopy-8*frost-7*cirque-5*frostwood+6*dry+orchard
   +1.5*Math.max(0,upland)-.085*elevation+meanShift*influence+localChill,
  annual:14-4*coast+3*dry+annualShift*influence,
  daily:6-2*coast-2*canopy+2*dry+dailyShift*influence,
  stormPhase:climateNoise(x/650,z/650,806)*4};
}
function fieldTemperature(place,minute,date,precipitation){
 const weather=fieldWinterWeatherAt(minute),override=weather?.temperature;
 if(Number.isFinite(override))return override;
 if(weather?.storm==='snow')return -5;
 if(weather?.storm==='sleet')return .2;
 if(weather?.storm==='snain')return .65;
 if(weather?.storm==='freezing-rain')return -1.5;
 if(weather?.storm==='rain')return 14;
 if(weather?.storm==='hail')return 11;
 const sun=Math.sin((minute-540)/1440*2*Math.PI);
 const storm=3.8*Math.sin(minute/(1440*4.6)*2*Math.PI+place.stormPhase);
 return place.mean+place.annual*date.warmth+place.daily*sun*(1-.55*precipitation)+storm-2.5*precipitation;
}
function fieldSleetFraction(temperature,precipitation,front){
 return .88*blendAt(temperature,-2.8,-.45)*(1-blendAt(temperature,.75,2.9))*
  blendAt(precipitation,.19,.73)*blendAt(front,.03,.81);
}
function fieldFreezingRainFraction(place,temperature,precipitation,front,face){
 // Ahead of a warm front, a shallow cold layer can persist under air warm
 // enough to melt the snow. Keep the freezing drops distinct from ice pellets.
 if(precipitation<=.12||temperature<=-5.5||temperature>=.12)return 0;
 const inversion=blendAt(Math.sin(face),.08,.76)*blendAt(front,.11,.73);
 const warmLayer=temperature+1.2+5.1*inversion+1.1*place.coast;
 const surfaceCold=blendAt(temperature,-5.5,-2.4)*(1-blendAt(temperature,-.35,.12));
 return .91*surfaceCold*blendAt(warmLayer,.25,2.65)*blendAt(precipitation,.12,.61);
}
function fieldLiquidFallFraction(storm){return Math.max(0,1-storm.snow-storm.hail-storm.sleet)}
function fieldRainFraction(storm){return Math.max(0,fieldLiquidFallFraction(storm)-(storm.freezing??0))}
function fieldStormAt(place,date,minute,phase,precipitation,temperature){
 const override=fieldWinterWeatherAt(minute)?.storm;
 const snowFraction=1-blendAt(temperature,-1.2,1.7);
 if(override&&override!=='dust')return {
  charge:precipitation*(override==='freezing-rain'?.12:override==='sleet'?.68:override==='snain'?.42:.94),
  snow:override==='snow'?1:override==='snain'?.49:0,
  hail:override==='hail'?.66:0,sleet:override==='sleet'?.85:0,freezing:override==='freezing-rain'?1:0
 };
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
 const face=(phase-fieldFrontDistance(minute))*Math.PI*2/740;
 const freezing=fieldFreezingRainFraction(place,temperature,precipitation,front,face)*(1-hail);
 const sleet=fieldSleetFraction(temperature,precipitation,front)*(1-hail-freezing);
 return {charge,snow:snowFraction*(1-hail-freezing-sleet),hail,sleet,freezing};
}
function fieldClimateAt(x,z,minute=record.fieldMinutes,height){
 const date=fieldDateAt(minute),place=fieldClimatePlace(x,z,height);
 const phase=districtFrontPhase(x,z),rule=fieldWeatherRule(x,z);
 const aloft=districtCloudRain(phase,minute,rule),virga=aloft*fieldVirgaFraction(minute,rule,aloft);
 const precipitation=aloft-virga;
 const temperature=fieldTemperature(place,minute,date,precipitation);
 const storm=fieldStormAt(place,date,minute,phase,precipitation,temperature);
 const leafOut=blendAt(date.warmth,-.73,-.06);
 const senescence=date.yearProgress>.57?1-blendAt(date.warmth,-.55,.33):0;
 return {season:date.season,year:date.year,yearProgress:date.yearProgress,temperature,
  aloft,virga,precipitation,snowfall:precipitation*storm.snow,hail:precipitation*storm.hail,sleet:precipitation*storm.sleet,
  rainfall:precipitation*fieldRainFraction(storm),freezingRainfall:precipitation*storm.freezing,electrical:storm.charge,
  growth:leafOut*(1-.75*senescence)*(1-.46*place.dry),autumn:senescence};
}
function fieldCloudState(x,z,t,humidity,precipitation,charge,air){
 const front=districtFrontValue(districtFrontPhase(x,z),t),sky=fieldWinterWeatherAt(t)?.sky;
 const biome=groundBiome(x,z),date=fieldDateAt(t);
 const maritime=biome==='tidal'||biome==='frostwood'||biome==='wood';
 const exposed=biome==='needle'||biome==='basalt'||biome==='copper';
 const family=frontierRecipes[frontierRecipeAt(x,z)?.id];
 const terrain=family?family.wet*frontierRecipeFade(x,z):0;
 const moist=blendAt(humidity,47,94);
 const anvil=blendAt(charge,.14,.55);
 const winter=1-blendAt(date.warmth,-.62,.08);
 const haze=blendAt((air?.smog??0)+(air?.dust??0)*.26,7,54);
 const lowBias=(maritime?.10:exposed?-.08:0)+.1*winter+terrain*.46+.05*haze*moist;
 let deck=blendAt(.61*front+.46*moist+lowBias,.27,.81)*(1-.60*anvil);
 let cover=.13+.64*blendAt(front,-.72,.36)+.15*moist+lowBias*.55;
 let high=(.19+(.57-.13*winter)*blendAt(Math.sin(t*.0019+x*.0021-z*.0014),-.62,.76))*(1-.53*haze);
 if(sky==='clear'){cover=.18;deck=0;high=.78}
 if(sky==='overcast'||sky==='fog'||sky==='smog'){cover=.98;deck=.99;high=0}
 if(sky==='shower'){cover=.47;deck=.20;high=.34}
 const weight=sky==='shower'?.35:1;
 cover=Math.min(1,Math.max(cover,weight*(.57+.43*precipitation)*blendAt(precipitation,0,.32)));
 const rain=blendAt(precipitation,.06,.82)*.82+anvil*.18;
 const type=anvil>.47?'Cumulonimbus':rain>.44&&deck>.48?'Nimbostratus':deck>.67?'Stratus':
  cover>.66?'Stratocumulus':cover>.43?'Cumulus':high>.45?'Cirrus':'Clear';
 const tower=blendAt(charge,.27,.49)*blendAt(precipitation,.25,.70);
 if(type==='Nimbostratus')deck=Math.max(deck,.84);
 return {cover:cover*(1-.25*tower),deck,high,rain,tower,type};
}
// A cold storm stores most of its water. A warm front releases part of a
// recent snowpack after a lag, independent of which tiles were streamed.
function districtRunoff(x,z,minute){
 const place=fieldClimatePlace(x,z),phase=districtFrontPhase(x,z),rule=fieldWeatherRule(x,z);
 let liquid=0;
 for(const [lag,weight] of [[8,.28],[16,.46],[26,.26]]){
  const at=minute-lag,date=fieldDateAt(at),precip=districtPrecipitation(phase,at,rule);
  const temperature=fieldTemperature(place,at,date,precip);
  const storm=fieldStormAt(place,date,at,phase,precip,temperature);
  liquid+=weight*precip*(fieldRainFraction(storm)+storm.hail*blendAt(temperature,.5,8)+
   storm.sleet*blendAt(temperature,-.45,2.4)+storm.freezing*blendAt(temperature,-.35,2.4));
 }
 const air=fieldTemperature(place,minute,fieldDateAt(minute),districtPrecipitation(phase,minute,rule));
 if(air>1.5){
  let stored=0;
  for(const lag of [80,180,360]){
   const at=minute-lag,date=fieldDateAt(at),precip=districtPrecipitation(phase,at,rule);
   const temperature=fieldTemperature(place,at,date,precip);
   if(temperature<1.7){
    const storm=fieldStormAt(place,date,at,phase,precip,temperature);
    stored+=precip*(storm.snow+.7*storm.sleet+.82*storm.freezing);
   }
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
 const rule=fieldWeatherRule(cellX,cellZ);
 const rain=districtPrecipitation(phase,minute,rule),wet=districtRecentPrecipitation(phase,minute,rule);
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
function fieldRimeDeposit(place,degrees,moisture,wet,front,sun,breeze,weather,rule){
 const cold=blendAt(degrees,-23,-9)*(1-blendAt(degrees,-.5,.25));
 if(!cold)return 0;
 const moisturePool=wet*.39+moisture*.49+place.coast*.19+place.woods*.19+place.canopy*.13+(rule?.mist??0);
 const fog=weather?.sky==='fog'?1:blendAt(moisturePool,.31,.66)*
  (1-blendAt(sun,.22,.62))*(1-blendAt(breeze,4,8))*(1-blendAt(moisture,.34,.79));
 const clearNight=1-blendAt(front,-.47,.43);
 const hoar=blendAt(moisturePool,.12,.39)*clearNight*(1-blendAt(sun,.12,.42))*(1-blendAt(breeze,1.5,4));
 return cold*Math.max(.68*fog,.27*hoar)*(1-.68*place.canopy);
}
function groundWinterCell(x,z,minute){
 const key=x+','+z;
 const cached=groundWinterCache.get(key);
 if(cached)return cached;
 const px=x*groundWinterPitch,pz=z*groundWinterPitch;
 const place=fieldClimatePlace(px,pz),date=fieldDateAt(minute),phase=districtFrontPhase(px,pz);
 const rule=fieldWeatherRule(px,pz),localPrecipitation=districtPrecipitation(phase,minute,rule);
 const temperature=fieldTemperature(place,minute,date,localPrecipitation);
 let snow=0,ice=0,wet=0,coating=0,rime=0;
 // Replay the recent weather from oldest to newest so fresh snow can cover ice
 // and meltwater can refreeze. The same date and seed reproduce the same ground.
 const trainer=fieldWinterOverride();
 if(trainer?.weatherHistory?.length||
    (trainer?.temperature??(place.mean+place.annual*date.warmth-place.daily))<11){
  const hour=60,first=Math.floor((minute-4320)/hour)*hour;
  for(let start=first;start<minute;start+=hour){
   const span=Math.min(hour,minute-start),at=start+span*.5,step=span/120;
   const moisture=(districtPrecipitation(phase,start+span*.15,rule)+districtPrecipitation(phase,at,rule)+
    districtPrecipitation(phase,start+span*.85,rule))/3;
   const degrees=fieldTemperature(place,at,fieldDateAt(at),moisture);
   const weather=fieldWinterWeatherAt(at),forced=weather?.storm;
   const face=(phase-fieldFrontDistance(at))*Math.PI*2/740,front=Math.cos(face);
   const coldSurface=1-blendAt(degrees,-.55,.55);
   const falling=forced==='freezing-rain'?1:forced?0:fieldFreezingRainFraction(place,degrees,moisture,front,face);
   const freezing=falling*coldSurface;
   const sleet=(forced==='sleet'?.85:forced?0:fieldSleetFraction(degrees,moisture,front))*(1-falling);
   const frozen=forced==='snow'?1:forced==='snain'?.49:forced?0:(1-blendAt(degrees,-1.2,1.7))*(1-sleet-falling);
   const melt=Math.min(snow,step*.29*blendAt(degrees,.1,10));
   snow=Math.min(1,snow-melt+step*.19*moisture*frozen*(1-.56*place.canopy-.22*place.dry));
   // Breezy, exposed ground dries sooner after a passing shower.
   const sun=.5+.5*Math.sin((at-540)*Math.PI/720);
   const breeze=fieldWindBackground(face,sun,Math.sin(at/166+px*.0023-pz*.0011));
   const sunBreak=1-.55*blendAt(front,.08,.80);
   const drying=step*.17*blendAt(breeze,3,9)*(1-.65*place.canopy)*(1-moisture)*blendAt(degrees,0,9)*sunBreak;
   const heldPellets=sleet*(1-blendAt(degrees,.05,1.4));
   const coatMelt=Math.min(coating,step*.31*blendAt(degrees,.05,6));
   coating=Math.min(1,coating-coatMelt+step*.71*moisture*freezing*(1-.67*place.canopy));
   rime=Math.max(0,Math.min(1,rime+step*(fieldRimeDeposit(place,degrees,moisture,wet,front,sun,breeze,weather,rule)
    -.51*blendAt(degrees,-.25,4.3)-.18*sun*sunBreak*blendAt(degrees,-12,0)-.04)));
   wet=Math.min(1,wet*((span===hour?.768:.876)-drying)+step*.40*moisture*(1-frozen-heldPellets-freezing)+melt+.65*coatMelt);
   const glaze=step*.29*wet*(1-blendAt(degrees,-3.2,.6));
   ice=Math.min(1,Math.max(0,ice-step*.23*blendAt(degrees,.2,7))+glaze+step*.21*moisture*heldPellets);
   wet-=glaze;
  }
 }
 const rainWet=districtRecentPrecipitation(phase,minute,rule)*blendAt(temperature,-1.2,1.7);
 const result={snow,ice:Math.max(ice,coating)*(1-.80*snow),glaze:coating,rime,wet:Math.max(wet,rainWet),
  temperature,elevation:place.elevation};
 if(groundWinterCache.size>=4096)groundWinterCache.delete(groundWinterCache.keys().next().value);
 groundWinterCache.set(key,result);
 return result;
}
function groundWinterAt(x,z,height){
 if(!Number.isFinite(record?.fieldMinutes))return {snow:0,ice:0,glaze:0,rime:0,wet:0,temperature:.5};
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
  glaze:cover==null?sample('glaze'):0,rime:cover==='clear'?0:sample('rime'),
  temperature:THREE.MathUtils.clamp(.5+temperature/80,0,1)};
}
function addFieldRimePost(post){
 const shell=geo('post rime',()=>{
  const g=new THREE.BufferGeometry(),positions=[];
  const strip=(a,b,c,d)=>positions.push(...a,...b,...c,...a,...c,...d);
  // Only two outward faces and the exposed end grain get a fringe.
  strip([-.51,.505,.51],[.51,.505,.51],[.51,.505,-.51],[-.51,.505,-.51]);
  strip([-.475,.5,.51],[-.475,.16,.51],[.51,-.03,.51],[.51,.5,.51]);
  strip([.51,.5,.51],[.51,-.03,.51],[.51,.19,-.43],[.51,.5,-.43]);
  g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  g.computeVertexNormals();
  return g;
 });
 const frost=mesh(shell,0xbecfd4,0,0,0,post);
 frost.visible=false;
 (world.userData.rimePosts??=new Set()).add(frost);
}
function updateFieldRimePosts(p,wind){
 const posts=world.userData.rimePosts;
 if(!posts?.size||elapsed<(world.userData.nextRimePost??0))return;
 world.userData.nextRimePost=elapsed+.36;
 const point=world.userData.rimePosition??=new THREE.Vector3();
 for(const frost of posts){
  let group=frost.parent;
  while(group&&group!==world)group=group.parent;
  if(!group){posts.delete(frost);continue}
  frost.parent.getWorldPosition(point);
  const near=Math.abs(point.x-p.x)<36&&Math.abs(point.z-p.z)<36;
  const cover=near?groundWinterAt(point.x,point.z):null;
  const amount=cover?Math.max(cover.rime,.72*cover.glaze):0;
  frost.visible=amount>.065;
  if(frost.visible){
   frost.scale.y=.26+.74*blendAt(amount,.065,.8);
   frost.position.y=(1-frost.scale.y)*.5;
   if(wind.speed>.35){
    const matrix=frost.parent.matrixWorld.elements;
    const yaw=Math.atan2(matrix[8],matrix[10]);
    const windFrom=Math.atan2(-wind.x,-wind.z);
    frost.rotation.y=Math.floor((windFrom-yaw)/(Math.PI/2))*Math.PI/2;
   }
  }
 }
}
const fieldRainDrops=Array.from({length:240},(_,i)=>({
 type:(i*.61803398875)%1,x:i*17.173,z:i*13.761,y:i*5.319,phase:i*4.73,
 snowSpeed:1.6+(i%7)*.12,hailSpeed:22+(i%4)*.8,checkCrown:i%4!==0
}));
const rainRoof=1,rainCrown=2;
function rainCoverNear(p,radius){
 // Canopy tests can reach into the next tile from nine paces off its edge.
 const half=radius+9;
 const west=Math.floor((p.x-half)/tileSize+.5),east=Math.floor((p.x+half)/tileSize+.5);
 const north=Math.floor((p.z-half)/tileSize+.5),south=Math.floor((p.z+half)/tileSize+.5);
 let cover=0;
 for(let i=west;i<=east;i++)for(let j=north;j<=south;j++){
  const tile=loadedTiles.get(i+','+j);
  if(tile?.fieldShelter)cover|=rainRoof;
  if(tile?.frontierCovers?.length)cover|=rainCrown;
 }
 return cover;
}
function makeFieldRain(group){
 const geometry=new THREE.BufferGeometry();
 geometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array(fieldRainDrops.length*9),3).setUsage(THREE.DynamicDrawUsage));
 const streaks=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({side:THREE.DoubleSide,color:0xc8d2d4,transparent:true,depthWrite:false}));
 streaks.frustumCulled=false;streaks.visible=false;streaks.userData.temporary=true;group.add(streaks);
 return streaks;
}
const weatherImpactLimit=32,weatherImpactLife=.46;
const weatherRing=Array.from({length:8},(_,i)=>[Math.cos(i*Math.PI/4),Math.sin(i*Math.PI/4)]);
function makeWeatherImpacts(group){
 const geometry=new THREE.BufferGeometry(),vertices=weatherImpactLimit*weatherRing.length*6;
 geometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array(vertices*3),3).setUsage(THREE.DynamicDrawUsage));
 geometry.setAttribute('color',new THREE.BufferAttribute(new Float32Array(vertices*4),4).setUsage(THREE.DynamicDrawUsage));
 const mesh=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({side:THREE.DoubleSide,transparent:true,
  depthWrite:false,vertexColors:true}));
 mesh.userData.temporary=true;mesh.frustumCulled=false;mesh.visible=false;mesh.renderOrder=2;
 group.add(mesh);
 return {mesh,marks:Array.from({length:weatherImpactLimit},()=>({start:-Infinity})),cursor:0,next:0};
}
function updateWeatherImpacts(impacts,p,precipitation,storm,light){
 const {mesh,marks}=impacts;
 const rain=precipitation*fieldLiquidFallFraction(storm),hail=precipitation*storm.hail,sleet=precipitation*storm.sleet;
 const impactRate=rain+.8*hail+.47*sleet;
 if(impactRate<=.035&&!mesh.visible)return;
 if(impactRate>.035&&elapsed>=impacts.next){
  impacts.next=elapsed+.072;
  const slot=Math.floor(elapsed/.072),cover=rainCoverNear(p,8.5);
  for(let i=0;i<5;i++){
   if(tileNoise(slot,i,4620)>impactRate)continue;
   const x=p.x+(tileNoise(slot,i,4621)-.5)*17;
   const z=p.z+(tileNoise(slot,i,4622)-.5)*17;
   if((cover&rainRoof)&&fieldShelterCover(x,z)!==null)continue;
   if((cover&rainCrown)&&i%3!==0&&frontierCanopyCover(x,z)!==null)continue;
   const ground=sandHeight(x,z),water={};
   const depth=fieldWaterBody(x,z,water,ground);
   const ice=depth>=.025?fieldIceAt(x,z,ground):null;
   const mark=marks[impacts.cursor++%marks.length];
   mark.x=x;mark.z=z;mark.start=elapsed;
   mark.liquid=depth>=.025&&water.kind!=='drain'&&!ice?.covered;
   const surface=ice?.covered?ice.level:mark.liquid?ground+depth:frontierSiteFloor(x,z,ground);
   mark.y=surface+.027;
   const type=tileNoise(slot,i,4623)*impactRate;
   mark.hail=type<.8*hail;
   mark.sleet=!mark.hail&&type<.8*hail+.47*sleet;
  }
 }
 const {position,color}=mesh.geometry.attributes;
 const tone=.59+.27*light;
 let count=0,alpha=0;
 function point(x,y,z,opacity=alpha){
  position.setXYZ(count,x,y,z);
  color.setXYZW(count,tone,tone+.06,tone+.08,opacity);
  count++;
 }
 for(const mark of marks){
  const age=(elapsed-mark.start)/weatherImpactLife;
  if(age<0||age>=1)continue;
  const {x,y,z}=mark;
  alpha=(1-age)*blendAt(age,0,.11)*(mark.hail?.75:mark.sleet?.60:.48);
  if(mark.liquid){
   const radius=(.06+.33*age)*(mark.hail?1.35:1);
   const inner=Math.max(.02,radius-.034);
   for(let i=0;i<weatherRing.length;i++){
    const [ax,az]=weatherRing[i],[bx,bz]=weatherRing[(i+1)%weatherRing.length];
    point(x+ax*inner,y,z+az*inner);point(x+ax*radius,y,z+az*radius);
    point(x+bx*radius,y,z+bz*radius);point(x+ax*inner,y,z+az*inner);
    point(x+bx*radius,y,z+bz*radius);point(x+bx*inner,y,z+bz*inner);
   }
  }else{
   const rise=(mark.hail?.22:mark.sleet?.085:.13)*Math.sin(Math.PI*age);
   const side=.045+age*.065,tip=y+rise;
   point(x-side,y,z);point(x+side,y,z);point(x,tip,z,alpha*.24);
   point(x,y,z-side);point(x,y,z+side);point(x,tip,z,alpha*.24);
  }
 }
 mesh.visible=count>0;
 if(!count)return;
 mesh.geometry.setDrawRange(0,count);
 position.needsUpdate=true;color.needsUpdate=true;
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
 const loose=newFrontierBiomes[kind]?.dust??Number(kind==='sand'||kind==='chalk'||kind==='copper'||kind==='needle');
 const blowingSnow=surface.snow>.30&&surface.temperature<.49;
 const powder=blowingSnow?blendAt(surface.snow,.30,.68)*(1-.70*surface.wet):0;
 const dry=loose*(1-blendAt(surface.wet+surface.snow,0,.50))*(1-.9*rain);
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
 const slant=(wind.openSpeed+wind.openGust*.55)/12,swayTime=time*1.6;
 const drops=Math.floor(positions.count/3*(.15+.85*precipitation)),span=22,height=13;
 const cover=rainCoverNear(p,span*.5),eye=camera.position;
 const hailLimit=snowFraction+storm.hail,pelletLimit=hailLimit+storm.sleet;
 // Reject offscreen drops before querying shelter and forest geometry. Keep a
 // generous border for a frame of camera travel and the length of a streak.
 const m=camera.matrixWorld.elements,proj=camera.projectionMatrix.elements;
 const halfX=(1.18+Math.abs(proj[8]))/proj[0],halfY=(1.18+Math.abs(proj[9]))/proj[5];
 let drawn=0;
 for(let i=0;i<drops;i++){
  const drop=fieldRainDrops[i],type=drop.type;
  const flake=type<snowFraction,hail=!flake&&type<hailLimit;
  const pellet=!flake&&!hail&&type<pelletLimit;
  const drift=flake?1.35:hail?.34:pellet?.48:.68;
  const sway=flake?Math.sin(swayTime+drop.phase)*.6:0;
  const x=p.x+wrapWeather(drop.x+flow.rainX*drift-p.x+sway,span)-span*.5;
  const z=p.z+wrapWeather(drop.z+flow.rainZ*drift-p.z-sway,span)-span*.5;
  const y=p.y+wrapWeather(drop.y-time*(flake?drop.snowSpeed:hail?drop.hailSpeed:pellet?10.8:17)-p.y,height)-1.2;
  const dx=x-eye.x,dy=y-eye.y,dz=z-eye.z;
  const depth=-(dx*m[8]+dy*m[9]+dz*m[10]);
  if(depth<1.55||Math.abs(dx*m[0]+dy*m[1]+dz*m[2])>depth*halfX+1||
     Math.abs(dx*m[4]+dy*m[5]+dz*m[6])>depth*halfY+1)continue;
  if(cover&rainRoof){
   const roof=fieldShelterCover(x,z);
   if(roof!==null&&y<roof)continue;
  }
  if((cover&rainCrown)&&drop.checkCrown){
   const crown=frontierCanopyCover(x,z);
   if(crown!==null&&y<crown)continue;
  }
  // Cap projected streak length near the rider so a drop cannot mask the reins.
  const w=flake?Math.min(.083,.010*depth):hail?Math.min(.054,.0085*depth):pellet?Math.min(.039,.006*depth):Math.min(.029,.0031*depth);
  const length=flake?w*1.6:hail?w*2.1:pellet?w*3.2:Math.min(.43,.064*depth);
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
function fieldStormBolt(p,angle,distance,beat,px,pz){
 const range=65+distance*13,x=p.x+Math.sin(angle)*range,z=p.z+Math.cos(angle)*range;
 const floor=sandHeight(x,z),height=23+distance*6,swayX=Math.cos(angle),swayZ=-Math.sin(angle);
 const points=[];
 for(let i=0;i<=9;i++){
  const f=i/9,lean=i===9?0:(tileNoise(px,pz,9731+beat*13+i)-.5)*10;
  points.push([x+swayX*lean,floor+.4+height*(1-f),z+swayZ*lean]);
 }
 const root=points[3],side=tileNoise(px,pz,9730+beat)<.5?-1:1;
 return {points,fork:[root,[root[0]+swayX*side*4,root[1]-5,root[2]+swayZ*side*4],
  [root[0]+swayX*side*9,root[1]-10,root[2]+swayZ*side*9]]};
}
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
   thunder.bolt=fieldReducedFlash.matches?null:fieldStormBolt(p,angle,distance,beat,px,pz);
   thunder.heardAt=elapsed+distance*.83;
   thunder.level=(.55+.45*storm.charge)/(1+.19*distance);
   thunder.pan=.62*(Math.sin(angle)*camera.matrixWorld.elements[0]+Math.cos(angle)*camera.matrixWorld.elements[2]);
   thunder.next=elapsed+9+7*distance;
  }
 }
 const age=elapsed-(thunder.started??-100);
 return fieldReducedFlash.matches||age>.46?0:thunder.level*.34*(1-blendAt(age,0,.46));
}
const fieldSkyRange=144,fieldSkyVertexLimit=480;
const fieldRainbowInk=[[.85,.24,.15],[.96,.57,.20],[.77,.82,.27],[.26,.67,.44],[.40,.48,.82]];
const fieldComets=[
 {period:786,first:56,days:8,azimuth:-.94,elevation:.27,drift:.045,ink:[.61,.81,.77],reach:.24},
 {period:2427,first:417,days:13,azimuth:1.46,elevation:.37,drift:-.032,ink:[.78,.67,.53],reach:.35}
];
function makeFieldSkyEvents(group){
 const geometry=new THREE.BufferGeometry();
 geometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array(fieldSkyVertexLimit*3),3).setUsage(THREE.DynamicDrawUsage));
 geometry.setAttribute('color',new THREE.BufferAttribute(new Float32Array(fieldSkyVertexLimit*4),4).setUsage(THREE.DynamicDrawUsage));
 const mesh=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({
  vertexColors:true,transparent:true,depthWrite:false,side:THREE.DoubleSide,fog:false
 }));
 mesh.visible=false;mesh.frustumCulled=false;mesh.renderOrder=-90;mesh.userData.temporary=true;group.add(mesh);
 return mesh;
}
function fieldCometAt(day){
 for(let previous=0;previous<4;previous++){
  const arrival=day-previous;
  if(tileNoise(arrival,0,9451)>=.000055)continue;
  return {age:previous,days:4,azimuth:(tileNoise(arrival,0,9452)-.5)*4.8,
   elevation:.39,drift:.06,ink:[.60,.74,.92],reach:.42,rare:true};
 }
 for(const comet of fieldComets){
  if(day<comet.first)continue;
  const age=(day-comet.first)%comet.period;
  if(age<comet.days)return {...comet,age};
 }
 return null;
}
function fieldNightEvents(t,date,light,cover,outer,visibility){
 const clear=(1-blendAt(cover,.37,.69))*(1-blendAt(light,.035,.18));
 const strength=clear*(1-blendAt(visibility.haze,.012,.026));
 const peak=Math.min(Math.abs(date.yearProgress-.612),Math.abs(date.yearProgress-.947));
 const shower=peak<.00165&&t%1440<325;
 const period=shower?3.4:18,slot=Math.floor(t/period),age=t-slot*period;
 const meteor=strength>.025&&age<1.05&&tileNoise(slot,0,9441)<(shower?.84:.26);
 const cold=frontierWeight(outer,'cirque')+.62*frontierWeight(outer,'frostwood');
 const hour=t%1440;
 const aurora=date.season==='winter'&&cold>.32&&tileNoise(date.day,0,9442)<.14
  ?strength*blendAt(hour,62,106)*(1-blendAt(hour,254,310))*blendAt(cold,.32,.75):0;
 const comet=strength>.025?fieldCometAt(date.day):null;
 return {slot,age,meteor,shower,strength,aurora,comet};
}
function fieldRainbowStrength(p,t,sun,cloud,visibility){
 if(sun.y<=.035||sun.y>=.66||visibility.mist>.57||visibility.smog>.53)return 0;
 const dx=sun.x*72,dz=sun.z*72;
 const shower=districtRain(p.x-dx,p.z-dz,t),sunward=districtRain(p.x+dx,p.z+dz,t);
 const lingering=districtWetness(p.x-dx,p.z-dz,t);
 const preview=fieldWinterWeatherAt(t)?.sky==='shower';
 const droplets=preview?.86:blendAt(Math.max(shower,.45*lingering),.17,.63);
 const gap=preview?1:(1-blendAt(sunward,.06,.40))*(1-blendAt(cloud.deck,.40,.89));
 return droplets*gap*blendAt(sun.y,.035,.15)*(1-blendAt(sun.y,.51,.66))*(1-visibility.smog)*.65;
}
function paintFieldSkyEvents(atmosphere,t,date,light,cover,outer,visibility,rainbow=0){
 const mesh=atmosphere.events,thunder=atmosphere.thunder;
 const age=elapsed-(thunder?.started??-100);
 const bolt=!fieldReducedFlash.matches&&age<.35?thunder?.bolt:null;
 const night=fieldNightEvents(t,date,light,cover,outer,visibility);
 if(!bolt&&!night.meteor&&!night.comet&&night.aurora<.012&&rainbow<.025){mesh.visible=false;return}
 const {position,color}=mesh.geometry.attributes;
 const eye=camera.position;
 let count=0;
 const vertex=(p,ink,alpha)=>{
  position.setXYZ(count,p[0],p[1],p[2]);
  color.setXYZW(count,...ink,alpha);count++;
 };
 function line(a,b,width,ink,fade,head=fade){
  const x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2];
  const ex=eye.x-a[0],ey=eye.y-a[1],ez=eye.z-a[2];
  const u=y*ez-z*ey,v=z*ex-x*ez,w=x*ey-y*ex,scale=width/(Math.hypot(u,v,w)||1);
  const delta=[u*scale,v*scale,w*scale];
  const side=(p,sign)=>p.map((q,i)=>q+delta[i]*sign);
  const aa=side(a,1),ab=side(a,-1),ba=side(b,1),bb=side(b,-1);
  vertex(aa,ink,fade);vertex(ab,ink,fade);vertex(ba,ink,head);
  vertex(ab,ink,fade);vertex(bb,ink,head);vertex(ba,ink,head);
 }
 function dome(azimuth,elevation){
  const run=fieldSkyRange*Math.cos(elevation);
  return [eye.x+Math.sin(azimuth)*run,eye.y+fieldSkyRange*Math.sin(elevation),eye.z-Math.cos(azimuth)*run];
 }
 if(!bolt&&rainbow>.025){
  const sun=atmosphere.uniforms.solar.value;
  const horizontal=Math.hypot(sun.x,sun.z);
  const sx=sun.x/horizontal,sz=sun.z/horizontal;
  function bowPoint(angle,radius){
   const sine=Math.sin(radius),along=-horizontal*Math.cos(radius)-sun.y*Math.sin(angle)*sine;
   const cross=Math.cos(angle)*sine,y=-sun.y*Math.cos(radius)+horizontal*Math.sin(angle)*sine;
   return [eye.x+(along*sx-sz*cross)*fieldSkyRange,eye.y+y*fieldSkyRange,eye.z+(along*sz+sx*cross)*fieldSkyRange];
  }
  for(let n=0;n<16;n++){
   const start=n*Math.PI/16,end=(n+1)*Math.PI/16;
   if(Math.max(Math.sin(start),Math.sin(end))<sun.y)continue;
   for(let band=0;band<fieldRainbowInk.length;band++){
    const outer=.739-band*.012,inner=outer-.012;
    const a=bowPoint(start,outer),b=bowPoint(end,outer),c=bowPoint(start,inner),d=bowPoint(end,inner);
    const ink=fieldRainbowInk[band];
    const edge=point=>rainbow*blendAt(point[1]-eye.y,-.3,8)*(.6+.4*Math.sin((start+end)*.5));
    vertex(a,ink,edge(a));vertex(c,ink,edge(c));vertex(b,ink,edge(b));
    vertex(b,ink,edge(b));vertex(c,ink,edge(c));vertex(d,ink,edge(d));
   }
  }
 }
 if(!bolt&&rainbow<=.025&&night.aurora>.012){
  for(let layer=0;layer<2;layer++){
   for(let i=0;i<10;i++){
    const curtain=index=>{
     const az=(index-5)*.145+layer*.24;
     const f=.31+.69*Math.sin(Math.PI*index/10)**2;
     const fold=Math.sin(index*.94+t*.021+layer*.6);
     const y=.11+.055*layer+.045*fold;
     return [dome(az,y),dome(az,y+.023),dome(az,y+.10+.06*f),night.aurora*f*(.30+fold*.11)];
    };
    const a=curtain(i),b=curtain(i+1);
    const lower=[.16,.54,.38],top=[.33,.37,.60];
    vertex(a[0],lower,0);vertex(a[1],lower,a[3]);vertex(b[0],lower,0);
    vertex(b[0],lower,0);vertex(a[1],lower,a[3]);vertex(b[1],lower,b[3]);
    vertex(a[1],lower,a[3]);vertex(a[2],top,0);vertex(b[1],lower,b[3]);
    vertex(b[1],lower,b[3]);vertex(a[2],top,0);vertex(b[2],top,0);
   }
  }
 }
 if(!bolt&&rainbow<=.025&&night.meteor){
  const {slot,age,shower,strength}=night,pass=age/1.05;
  const cluster=shower?tileNoise(date.day,0,9443):tileNoise(slot,0,9443);
  const a=cluster*Math.PI*2+(tileNoise(slot,0,9444)-.5)*(shower?.84:1);
  const y=.21+tileNoise(slot,0,9445)*.49;
  const slope=shower?.58:tileNoise(slot,0,9446)<.5?.64:-.64;
  const fade=strength*blendAt(pass,0,.14)*(1-blendAt(pass,.47,1));
  const head=dome(a+slope*pass*.35,y-pass*.18);
  const tail=dome(a+slope*Math.max(0,pass-.32)*.35,y-Math.max(0,pass-.32)*.18);
  line(tail,head,.24,[.61,.79,.94],0,fade*.84);
 }
 if(!bolt&&rainbow<=.025&&night.comet){
  const comet=night.comet,hour=t%1440;
  const midnight=(hour>720?hour-1440:hour)/360;
  const az=comet.azimuth+comet.age*comet.drift+midnight*.35;
  const y=comet.elevation+.033*Math.cos(midnight)-.009*comet.age;
  const fade=night.strength*(.48+.52*Math.sin(Math.PI*(comet.age+.5)/comet.days));
  const head=dome(az,y),end=dome(az-comet.reach,y+comet.reach*.38);
  line(end,head,.74,comet.ink,0,fade*.37);
  line(dome(az-comet.reach*.66,y+comet.reach*.29),head,.29,comet.ink,0,fade*.66);
  line(head,dome(az+.011,y-.005),.51,[.83,.88,.91],fade*.87,fade*.56);
 }
 if(bolt){
  const fade=.92*(1-blendAt(age,.045,.31));
  for(const path of [bolt.points,bolt.fork])for(let i=1;i<path.length;i++)
   line(path[i-1],path[i],path===bolt.points?.19:.095,[.77,.80,1],fade,fade*(path===bolt.fork?.68:1));
 }
 mesh.visible=count>0;
 mesh.geometry.setDrawRange(0,count);position.needsUpdate=color.needsUpdate=true;
}
const skyNightTint=new THREE.Color(0x788898),skyDayTint=new THREE.Color(0xd7e0d7);
const duskInk=new THREE.Color(0xd49576),weatherInk=new THREE.Color(0x929c9b),nightWeatherInk=new THREE.Color(0x48505e);
const clearHorizonInk=new THREE.Color(0x8cb8cf);
const fieldStarGroups=[
 [[21,42],[24,44],[28,43],[27,39],[24,38],[21,42]],
 [[64,39],[67,42],[70,45],[73,44],[76,46]],
 [[95,47],[96,43],[99,40],[101,43],[104,46],[100,47]]
];
let fieldAnvilPlate;
function fieldStormPlate(){
 if(fieldAnvilPlate)return fieldAnvilPlate;
 const size=64,data=new Uint8Array(size*size*4);
 // One small sky plate. R masks the billows, G shades them, B holds the shaft.
 const lobes=[
  [.42,.32,.21,.077],[.57,.35,.16,.105],[.30,.40,.115,.10],
  [.42,.46,.16,.14],[.55,.48,.13,.121],[.37,.57,.125,.15],
  [.48,.65,.145,.137],[.39,.73,.13,.12],[.43,.817,.104,.074],
  [.56,.765,.205,.074],[.73,.747,.20,.055],[.86,.726,.132,.037],[.946,.709,.042,.018]
 ];
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const u=(x+.5)/size,v=(y+.5)/size,k=(y*size+x)*4;
  let cloud=0,light=0;
  for(const [cx,cy,rx,ry] of lobes){
   const dx=(u-cx)/rx,dy=(v-cy)/ry;
   const shape=1-dx*dx-dy*dy;
   if(shape<=cloud)continue;
   cloud=shape;light=.26+.19*dy-.12*dx+.46*blendAt(v,.36,.81)+.12*shape;
  }
  const grain=tileNoise(x,y,9747)-.5;
  data[k]=255*blendAt(cloud,.01,.14);
  data[k+1]=255*Math.max(0,Math.min(1,light+grain*.11));
  const center=.48+(.33-v)*.27;
  const shaft=1-blendAt(Math.abs(u-center),.072+.12*(.34-v),.19+.15*(.34-v));
  const comb=.72+.28*Math.cos((u-v*.21)*151)**2;
  data[k+2]=255*shaft*comb*blendAt(v,.005,.09)*(1-blendAt(v,.27,.37));
  data[k+3]=255;
 }
 fieldAnvilPlate=new THREE.DataTexture(data,size,size);
 fieldAnvilPlate.magFilter=fieldAnvilPlate.minFilter=THREE.NearestFilter;
 fieldAnvilPlate.needsUpdate=true;
 return fieldAnvilPlate;
}
function makeStormCurtain(group){
 const geometry=new THREE.BufferGeometry();
 const position=new THREE.Float32BufferAttribute(new Float32Array(3*7*3),3).setUsage(THREE.DynamicDrawUsage);
 const color=new THREE.Float32BufferAttribute(new Float32Array(3*7*4),4).setUsage(THREE.DynamicDrawUsage);
 const triangles=[];
 for(let row=0;row<2;row++)for(let i=0;i<6;i++){
  const a=row*7+i;triangles.push(a,a+1,a+7,a+1,a+8,a+7);
 }
 geometry.setAttribute('position',position);geometry.setAttribute('color',color);geometry.setIndex(triangles);
 const mesh=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({
  vertexColors:true,transparent:true,depthWrite:false,side:THREE.DoubleSide,fog:false
 }));
 mesh.visible=false;mesh.frustumCulled=false;mesh.renderOrder=-70;mesh.userData.temporary=true;group.add(mesh);
 return mesh;
}
function poseStormCurtain(mesh,p,axis,tower,light,virga=0){
 mesh.visible=tower>.09;
 if(!mesh.visible)return;
 const {position,color}=mesh.geometry.attributes,range=125;
 const x=p.x+axis.x*range,z=p.z+axis.y*range,ground=sandHeight(x,z);
 const red=.039+.092*light,green=.049+.115*light,blue=.068+.128*light;
 const bottom=Math.min(ground+.9+virga*15,p.y+23);
 const heights=[bottom,Math.max(bottom+2,ground+14+virga*5),p.y+27],widths=[28-virga*6,25,20];
 for(let row=0;row<3;row++){
  const shadow=row===0?.035:row===1?.40:.13;
  for(let i=0;i<7;i++){
   const side=i/3-1,k=row*7+i,reach=side*widths[row]+(2-row)*3;
   position.setXYZ(k,x-axis.y*reach,heights[row],z+axis.x*reach);
   color.setXYZW(k,red,green,blue,tower*shadow*(1-Math.abs(side)**1.8)*(i%2?.72:1));
  }
 }
 position.needsUpdate=true;color.needsUpdate=true;
}
function makeFieldSky(group,hemi,sun){
 // One repeating plate stores puffs, stars, high wisps, and low sheets.
 const w=128,h=64,data=new Uint8Array(w*h*4);
 function octave(x,y,sx,sy,salt){
  const i=Math.floor(x/sx),j=Math.floor(y/sy),u=blendAt(x%sx,0,sx),v=blendAt(y%sy,0,sy);
  const point=(dx,dy)=>tileNoise((i+dx)%(w/sx),(j+dy)%(h/sy),salt);
  return THREE.MathUtils.lerp(THREE.MathUtils.lerp(point(0,0),point(1,0),u),THREE.MathUtils.lerp(point(0,1),point(1,1),u),v);
 }
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const k=(y*w+x)*4;
  data[k]=255*(.58*octave(x,y,16,8,51)+.33*octave(x,y,4,4,52)+.09*octave(x,y,2,2,53));
  data[k+1]=tileNoise(x,y,61)>.977?135+120*tileNoise(x,y,62):0;
  data[k+2]=255*(.72*octave((x+y*2)%w,y,32,4,54)+.28*octave(x,y,16,2,55));
  data[k+3]=255*(.65*octave(x,y,32,16,56)+.35*octave(x,y,16,8,57));
 }
 for(const group of fieldStarGroups)for(const [x,y] of group)data[(y*w+x)*4+1]=255;
 const chart=[];
 for(let y=h/2;y<h;y++)for(let x=0;x<w;x++){
  const brilliance=data[(y*w+x)*4+1];
  if(brilliance)chart.push([((x+.5)/w-.5)*2*Math.PI,((y+.5)/h-.5)*Math.PI,brilliance/255]);
 }
 const planets=[[31,29,22],[31,19,13]].map(ink=>Object.assign(new THREE.Vector3(),{ink}));
 const plate=new THREE.DataTexture(data,w,h);plate.wrapS=plate.wrapT=THREE.RepeatWrapping;
 plate.magFilter=plate.minFilter=THREE.LinearFilter;plate.needsUpdate=true;
 const uniforms={plate:{value:plate},horizon:{value:new THREE.Color()},solar:{value:new THREE.Vector3()},
  lunar:{value:new THREE.Vector3()},light:{value:1},cover:{value:.4},drift:{value:0},driftZ:{value:0},sidereal:{value:0},
  chart:{value:chart},planets:{value:planets},deck:{value:0},high:{value:0},rain:{value:0},highDrift:{value:new THREE.Vector2()},
  anvil:{value:fieldStormPlate()},towerAxis:{value:new THREE.Vector2(0,-1)},tower:{value:0},virga:{value:0}};
 const material=new THREE.ShaderMaterial({uniforms,depthTest:false,depthWrite:false,
 vertexShader:`varying vec3 ray;
 void main(){vec2 center=projectionMatrix[2].xy;
 ray=vec3((position.xy+center)/vec2(projectionMatrix[0][0],projectionMatrix[1][1]),-1.)*mat3(viewMatrix);
 gl_Position=vec4(position.xy,1.,1.);}`,
 fragmentShader:`varying vec3 ray;uniform sampler2D plate,anvil;uniform vec3 horizon,solar,lunar,planets[2];uniform float light,cover,drift,driftZ,sidereal,deck,high,rain,tower,virga;uniform vec2 highDrift,towerAxis;
 void main(){
 vec3 d=normalize(ray);float y=max(0.,d.y);
 vec2 uv=vec2(atan(d.z,d.x)/6.2831853+.5,asin(clamp(d.y,-1.,1.))/3.14159265+.5);
 vec3 sky=mix(horizon,mix(vec3(.016,.024,.055),vec3(.15,.31,.49),light),smoothstep(0.,.72,y));
 vec2 starUV=floor((uv-vec2(sidereal/6.2831853,0.))*vec2(128.,64.));
 float stars=texture2D(plate,(starUV+.5)/vec2(128.,64.)).g*(1.-smoothstep(.16,.54,light))*smoothstep(.015,.24,y);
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
 vec4 layers=texture2D(plate,cuv);
 float density=mix(layers.r,layers.a,deck);
 float threshold=.78-.36*cover-.35*deck;
 float cloud=smoothstep(threshold,threshold+.066+.09*deck,density)*smoothstep(.01,.13-.08*deck,y);
 float wisps=texture2D(plate,vec2(.3,.2)+highDrift+d.xz*vec2(.36,.61)/(.67+y)).b;
 float veil=.42*high*(1.-.74*deck)*smoothstep(.57,.82,wisps)*smoothstep(.09,.34,y);
 sky=mix(sky,mix(vec3(.042,.053,.083),vec3(.64,.71,.79),light),veil);
 vec3 ink=mix(vec3(.067,.081,.115),mix(vec3(.79,.81,.76),vec3(.24,.26,.29),rain),light);
 float trim=(1.-smoothstep(.03,.27,abs(solar.y)))*(1.-cover);
 float depth=density-threshold;
 if(depth<.11)ink=ink*(1.11-.08*rain)+vec3(.22,.085,.024)*trim*(1.-rain);
 else if(depth>.23)ink*=.87-.23*rain;
 sky=mix(sky,ink,cloud*(.91+.08*deck));
 if(tower>.02){
  float forward=dot(d.xz,towerAxis);
  if(forward>.04){
   vec2 uvTower=vec2(.5+dot(d.xz,vec2(-towerAxis.y,towerAxis.x))*.81/forward,.023+d.y*1.53/forward);
   if(all(greaterThanEqual(uvTower,vec2(0.)))&&all(lessThan(uvTower,vec2(1.)))){
    vec3 stamp=texture2D(anvil,uvTower).rgb;
    float fallY=(uvTower.y-.18*virga)/(1.-.46*virga);
    if(virga>.025)stamp.b=fallY<0.||fallY>.38?0.:texture2D(anvil,vec2(uvTower.x,fallY)).b;
    vec3 fall=mix(vec3(.035,.051,.077),vec3(.105,.155,.19),light);
    vec3 stormInk=mix(vec3(.038,.048,.077),vec3(.17,.218,.267)+vec3(.59,.58,.56)*stamp.g,light);
    sky=mix(sky,fall,stamp.b*tower*.69);
    sky=mix(sky,stormInk,stamp.r*tower);
   }
  }
 }
 gl_FragColor=vec4(sky,1.);
 #include <colorspace_fragment>
 }`});
 const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));
 const sky=new THREE.Mesh(geometry,material);sky.renderOrder=-100;sky.frustumCulled=false;
 sky.userData.temporary=true;sky.userData.titleSky=plate;sky.userData.fieldSky=true;group.add(sky);
 group.userData.atmosphere={uniforms,hemi,sun,nightColor:new THREE.Color(),mixDay:new THREE.Color(),
  mixNight:new THREE.Color(),light:1,cover:0,rain:makeFieldRain(group),
  impacts:makeWeatherImpacts(group),dust:makeFrontierDust(group),events:makeFieldSkyEvents(group),
  stormCurtain:makeStormCurtain(group),steam:makeFieldSteam(group)};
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
 const phase=districtFrontPhase(p.x,p.z),rule=fieldWeatherRule(p.x,p.z);
 const aloft=districtCloudRain(phase,t,rule),virga=fieldVirgaFraction(t,rule,aloft),rain=aloft*(1-virga);
 const reading=fieldWeatherAt(p.x,p.z,Math.floor(t));
 const storm=fieldStormAt(fieldClimatePlace(p.x,p.z,p.y),fieldDateAt(t),t,phase,rain,reading.temperature);
 const flash=tickFieldThunder(a,p,storm);
 const wind=fieldWindAt(p.x,p.z,t),air=fieldAirQuality(p.x,p.z,wind,rain,reading);
 const clouds=fieldCloudState(p.x,p.z,t,reading.humidity,aloft,storm.charge,air);
 clouds.virga=virga;
 if(virga>.14)clouds.tower=Math.max(clouds.tower,.80*virga);
 const cover=clouds.cover;
 a.clouds=clouds;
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
  (/** @type {THREE.Color} */ (scene.background)).lerp(day.multiplyScalar(1/total),outer.first*.90);
  a.nightColor.lerp(night.multiplyScalar(1/total),outer.first*.90);
 }
 (/** @type {THREE.Color} */ (scene.background)).lerp(weatherInk,cover*.24+clouds.rain*.40+clouds.deck*.12)
  .lerp(duskInk,(1-blendAt(Math.abs(elevation),.015,.27))*(1-cover*.6)*(1-clouds.rain))
  .lerp(a.nightColor.lerp(nightWeatherInk,cover*.25+clouds.rain*.18),1-light);
 if(flash>0)(/** @type {THREE.Color} */ (scene.background)).lerp(lightningInk,flash);
 const visibility=fieldVisibility(p,rain,storm.snow+.35*storm.sleet,wind,air,reading);
 a.visibility=visibility;a.mistWind=wind;
 // Strengthen clear light after the weather has had its say. Fog, smoke,
 // blowing snow, and solid cloud cover keep their quieter colour range.
 const filtered=Math.max(clouds.deck,clouds.rain,visibility.mist,visibility.smog,visibility.blizzard,air.dustStorm);
 const openAir=1-blendAt(filtered,.13,.77);
 const clear=light*openAir,clearNight=(1-light)*openAir;
 (/** @type {THREE.Color} */ (scene.background)).lerp(clearHorizonInk,.31*clear*blendAt(elevation,.12,.48));
 updateFieldRimePosts(p,wind);
 const rainbow=fieldRainbowStrength(p,t,u.solar.value,clouds,visibility);
 a.rainbow=rainbow;
 paintFieldSkyEvents(a,t,fieldDateAt(t),light,cover,outer,visibility,rainbow);
 const hazeInk=a.hazeInk??=new THREE.Color();
 if(visibility.mist>.02){
  hazeInk.setHex(light>.3?0xa1aca8:0x536876);
  (/** @type {THREE.Color} */ (scene.background)).lerp(hazeInk,visibility.mist*.61);
 }
 if(visibility.smog>.02){
  hazeInk.setHex(light>.3?0x9c8b69:0x544c45);
  (/** @type {THREE.Color} */ (scene.background)).lerp(hazeInk,visibility.smog*.58);
 }
 if(air.dustStorm>.02){
  hazeInk.setHex(0xc2a17b);
  (/** @type {THREE.Color} */ (scene.background)).lerp(hazeInk,air.dustStorm*.52);
 }
 if(visibility.blizzard>.035){
  hazeInk.setHex(light>.3?0xb8c0c3:0x6a7886);
  (/** @type {THREE.Color} */ (scene.background)).lerp(hazeInk,visibility.blizzard*.67);
 }
 u.horizon.value.copy(scene.background);u.light.value=a.light=light;u.cover.value=a.cover=cover;
 updateFieldOptics(a,p,reading,clouds,visibility,wind,air,light);
 u.deck.value=clouds.deck;u.rain.value=clouds.rain;u.high.value=clouds.high;
 u.virga.value=virga;
 u.tower.value=clouds.tower*(1-.64*visibility.mist-.36*visibility.smog);
 if(u.tower.value>.02){
  const angle=.52*Math.sin(t*.011-p.x*.002+p.z*.0016);
  const c=Math.cos(angle),s=Math.sin(angle);
  u.towerAxis.value.set(-wind.x*c+wind.z*s,-wind.z*c-wind.x*s);
 }
 poseStormCurtain(a.stormCurtain,p,u.towerAxis.value,u.tower.value,light,virga);
 const flow=a.airTravel??={clock:elapsed,cloudX:0,cloudZ:0,highX:0,highZ:0,rainX:0,rainZ:0,dustX:0,dustZ:0};
 const dt=Math.max(0,Math.min(.12,elapsed-flow.clock));
 flow.clock=elapsed;
 const loft=dt*(wind.openSpeed+.28*wind.openGust);
 const floor=dt*Math.max(air.dustStorm*6,wind.speed+.4*wind.gust);
 flow.cloudX=(flow.cloudX-wind.x*loft*.00018)%1;
 flow.cloudZ=(flow.cloudZ-wind.z*loft*.00031)%1;
 flow.highX=(flow.highX-(wind.x*.91+wind.z*.42)*loft*.00043)%1;
 flow.highZ=(flow.highZ-(wind.z*.91-wind.x*.42)*loft*.00052)%1;
 flow.rainX+=wind.x*loft;flow.rainZ+=wind.z*loft;
 flow.dustX+=wind.x*floor;flow.dustZ+=wind.z*floor;
 u.drift.value=flow.cloudX;
 u.driftZ.value=flow.cloudZ;
 u.highDrift.value.set(flow.highX,flow.highZ);
 const dispersal=blendAt(wind.openSpeed,4,14)*(1-rain);
 scene.fog.color.copy(/** @type {THREE.Color} */ (scene.background));(/** @type {THREE.FogExp2} */ (scene.fog)).density=visibility.haze+.0068-.0032*clear-.0026*clearNight+.0026*cover+.0016*wood+
  .0042*frontierWeight(outer,'tidal')*(1-.66*dispersal)+.0012*frontierWeight(outer,'canopy')-.0016*frontierWeight(outer,'needle')-.0016*dispersal;
 a.hemi.color.setRGB(.745-.055*clear-.13*clearNight,.737+.044*clear-.045*clearNight,
  .617+.237*clear+.16*clearNight);
 a.hemi.intensity=.86+.27*light-.20*clear+flash*.8;
 a.sun.intensity=(.74+1.34*light+.41*clear+.18*clearNight)*(1-.14*cover-.39*clouds.deck-.20*clouds.rain-.18*visibility.mist);
 a.sun.position.copy(elevation>=0?u.solar.value:u.lunar.value);a.sun.position.y=Math.max(.22,a.sun.position.y);
 a.sun.color.setRGB(.62+.38*light,.70+.14*light+.065*clear,.95-.29*light+.067*clear);
 updateFieldRain(a.rain,p,t,rain,light,storm,wind,flow);
 updateWeatherImpacts(a.impacts,p,rain,storm,light);
 updateFrontierDust(a.dust,p,rain,wind,flow,air.dustStorm);
 updateFieldSteam(a.steam,p,wind,reading,light);
 nightSky=elevation<-.10;
}
