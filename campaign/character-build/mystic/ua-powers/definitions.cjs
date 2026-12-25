'use strict';

// Desktop authoring inputs for UA Mystic 3, pp. 4, 9–28. Distances in feet,
// numeric durations in seconds. Only the level 1–5 bands are offered.
const idOf=name=>name.toLowerCase().replace(/['’]/g,'').replace(/[^a-z0-9]+/g,'-');
const all=[1,2,3,4,5],from2=all.slice(1),from3=all.slice(2);
const element=['acid','cold','fire','lightning','thunder'];
const mental=['int','wis','cha'];
const perPsi=(n=1,offset=0)=>({perPsi:n,offset});
const byPsi=tiers=>({byPsi:tiers});
const dice=(sides,count=perPsi())=>({sides,count});
const damage=(type,sides,count)=>({damage:{type,...dice(sides,count)}});
const save=(ability,extra={})=>({save:ability,...extra});
const half=(ability,type,sides,count,extra)=>save(ability,{...damage(type,sides,count),onSave:'half',...extra});
const mind=(ability,sides,count,extra)=>half(ability,'psychic',sides,count,extra);
const seen=(range=60,max=1,kind='creature')=>({kind,range,max,sight:true});
const aura=(range,kind)=>({kind,range,area:'aura'});
const sphere=(range,radius=20)=>({...seen(range,1,'point'),area:'sphere',radius});
const line=length=>({kind:'creatures',area:'line',length,width:5});
const self={kind:'self'},touch={kind:'creature',range:'touch',max:1};
const conc=duration=>({duration,concentration:true});
const turn='turn-end',next='next-turn-end',their='target-next-turn-end';
const bonus='bonus',action='action',reaction='reaction',unspecified='unspecified';
const noTiming='Activation action unspecified in UA';
function power(page,name,price,timing,target,effect,duration='instant',extra={}){
  const time=typeof duration==='object'?duration:{duration,concentration:false};
  const costs=Array.isArray(price)?price:[price];
  const minLevel=costs[0]<=2?1:costs[0]===3?3:5;
  return {id:idOf(name),name,page,costs,minLevel,
    timing,target,effect,...time,holds:timing===unspecified?[noTiming]:[],...extra};
}
const over=(page,name,minimumPsi=7)=>({page,id:idOf(name),name,costs:[],minimumPsi,excluded:'above-level-5-limit'});
function discipline(family,page,name,effect,modes){
  return {id:idOf(name),family,name,page,modes,focus:{page,timing:bonus,concentration:false,target:self,
    duration:'focus',end:['incapacitated','focus-changed'],effect}};
}
const family=id=>(...args)=>discipline(id,...args);
module.exports={all,from2,from3,element,mental,perPsi,byPsi,dice,damage,save,half,mind,seen,aura,sphere,line,self,
  touch,conc,turn,next,their,bonus,action,reaction,unspecified,power,over,family};
