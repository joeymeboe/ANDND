'use strict';
// PHB 2014. The private choice reader seals the selection across clock
// changes, then remeasures the cast before payment. Nothing here grants it.
const {isDeepStrictEqual:equal}=require('node:util');
const {check,choice,subject,stamp,valid}=require('../../spell-rulings/host.cjs');
const {handler,bindWorld}=require('../../spell-rulings/routes.cjs');
const {has,same,active}=require('../../spell-world/surfaces.cjs');
const {mend}=require('../../spell-world/objects.cjs');
const {reconcile:flames}=require('../../spell-levels/0/control-flames.cjs');
const Motion=require('./world-objects-motion.cjs');
const definitions=Object.freeze([
  {id:'mage-hand',level:0,page:256,template:'remote-hand',range:30,seconds:60},
  {id:'mending',level:0,page:259,template:'repair-site',range:'touch',material:'paired-lodestones'},
  {id:'create-or-destroy-water',level:1,page:229,template:'water-volume',range:30,material:'water-and-sand'},
  {id:'purify-food-and-drink',level:1,page:270,template:'provision-sphere',range:10,ritual:true},
  {id:'tensers-floating-disk',level:1,page:282,template:'following-disk',range:30,
    material:'mercury-drop',ritual:true,seconds:3600}
].map(d=>Object.freeze({...d,source:'phb'})));

function repair(s,q,o,key){
  const event={actor:q.actor,targets:q.targets,rank:0,spell:'mending',kind:'resolved',
    instance:'mend-'+key,stamp:s.sceneStamp,revision:s.revision};
  return mend(s,event,{...event,place:o.place,target:q.targets[0],authorized:true,clear:true,
    touch:o.touch,accessible:o.accessible,seconds:60,site:o.site});
}
function damageSite(input){
  const {s,q,o}=input,frame=bindWorld(input,{kind:'object',range:5,sight:false});
  const u=subject(s,q.targets[0]);
  check(valid(o.site)&&q.targets.length===1&&stamp(o.object)&&u.instance===o.object&&
    same(u.position,frame.positions[1])&&Object.values(s.units).filter(v=>v.instance===o.object).length===1);
  // The canonical validator rejects missing parts and dimensions over one foot.
  repair(s,q,o,'preview');
  return {position:u.position,sites:u.damageSites};
}
function mendOne(s,{q,o},facts,c){
  const repaired=repair(s,q,o,c.instance);
  s.units[q.targets[0]]=repaired.units[q.targets[0]];
  s.resolvedWorld=repaired.resolvedWorld;
}

const amount=n=>Number.isSafeInteger(n*8)&&n>=0;
function lots(s,select){
  const out=[];
  for(const [instance,rows] of Object.entries(s.provisions??{}))for(const [index,row] of rows.entries()){
    if(row.amount===0)continue;
    const site=choice(s.stores,row.site);
    if(select(row,site)){
      check(valid(instance)&&amount(row.amount));
      out.push({instance,index,row});
    }
  }
  return out;
}
function provision(input){
  const {s,q,o,scene}=input;
  const cells=bindWorld(input,{kind:'point',range:10,sight:false,area:{shape:'sphere',size:5}},o.center).result.cells;
  check(o.provisionsReviewed===true);
  const rows=lots(s,(r,v)=>v.place===scene.id&&has(cells,v.position));
  for(const {row} of rows){
    check(['water','food','drink'].includes(row.kind)&&typeof row.magical==='boolean');
    if(!row.magical)check(Array.isArray(row.poisons)&&Array.isArray(row.diseases));
  }
  return {cells,rows};
}
function purify(s,input,facts){
  for(const {instance,index,row} of facts.rows)if(!row.magical){
    const target=s.provisions[instance][index];
    target.poisons=[];target.diseases=[];
  }
}
function volume(input){
  const {s,q,o}=input,v=choice(s.stores,o.store);
  check(v.kind==='container'&&v.accepts==='water'&&v.open===true&&v.clear===true&&v.place===o.place&&
    v.access.includes(q.actor)&&(v.carriedBy===null||v.carriedBy===q.actor)&&amount(v.free)&&
    amount(o.amount)&&o.amount>0&&o.amount<=10*q.rank);
  bindWorld(input,{kind:'point',range:30,sight:false},v.position);
  const rows=lots(s,r=>r.site===o.store);
  check(rows.every(x=>x.row.kind==='water'));
  if(o.mode==='create')check(v.free>=o.amount);
  else{
    check(o.mode==='destroy'&&o.contentsReviewed===true&&
      rows.reduce((n,x)=>n+x.row.amount,0)>=o.amount);
  }
  return {mode:o.mode,rows,container:v};
}
function water(input){
  const {o,s,q,scene,site}=input;
  if(o.mode==='create'||o.mode==='destroy')return volume(input);
  const cells=bindWorld(input,{kind:'point',range:30,sight:false,
    area:{shape:'front-cube',size:30+5*(q.rank-1),direction:o.direction,includeOrigin:o.includeOrigin}},o.center).result.cells;
  check(typeof o.includeOrigin==='boolean'&&o.exposureReviewed===true);
  if(o.mode==='rain'){
    const extinguish=[];
    for(const e of scene.entities)if(e.kind==='object'&&has(cells,e.position))
      check(s.units[e.id]?.kind==='object'&&same(s.units[e.id].position,e.position));
    for(const [id,u] of Object.entries(s.units)){
      if(u.kind!=='object'||u.place!==o.place||u.destroyed||!has(cells,u.position))continue;
      check(typeof u.burning==='boolean');
      if(!u.burning)continue;
      check(typeof u.exposed==='boolean');
      if(u.exposed){
        check(u.normalFlame===true);
        extinguish.push({id,serial:u.flameSerial??null,position:u.position});
      }
    }
    return {mode:o.mode,cells,extinguish};
  }
  check(o.mode==='fog'&&Array.isArray(site.naturalFog)&&o.naturalOnly===true&&
    !active(s,o.place).some(r=>['fog-cloud','cloudkill'].includes(r.spell)&&
      r.surface.cells.some(p=>has(cells,p))));
  return {mode:o.mode,cells,fog:site.naturalFog};
}
function changeWater(s,{o},facts,c){
  if(facts.mode==='rain'){
    for(const {id} of facts.extinguish){
      s.units[id].burning=false;
      delete s.units[id].flameSerial;
    }
    s.effects=flames(s).effects;
  }else if(facts.mode==='fog'){
    s.places[o.place].naturalFog=facts.fog.filter(p=>!has(facts.cells,p));
  }else{
    const v=s.stores[o.store];
    if(facts.mode==='create'){
      const id='water-'+c.instance;
      check(!Object.hasOwn(s.provisions??={},id));
      v.free-=o.amount;
      s.provisions[id]=[{site:o.store,kind:'water',amount:o.amount,magical:false,poisons:[],diseases:[]}];
    }else{
      let left=o.amount;
      for(const {instance,index} of facts.rows){
        const row=s.provisions[instance][index],take=Math.min(left,row.amount);
        row.amount-=take;left-=take;
      }
      check(!left);v.free+=o.amount;
    }
  }
}

const behavior={
  'mage-hand':[Motion.inspect,Motion.summon],
  'mending':[damageSite,mendOne],
  'create-or-destroy-water':[water,changeWater],
  'purify-food-and-drink':[provision,purify],
  'tensers-floating-disk':[Motion.inspect,Motion.summon]
};
function build(definition,lookup){
  const d=definitions.find(x=>equal(x,definition));
  check(d&&typeof lookup==='function');
  const [inspect,apply]=behavior[d.id];
  const rule={...d,casting:[[1,d.id==='mending'?'minute':'action']],
    range:d.range==='touch'?['point','touch',null]:['point','feet',d.range],
    duration:d.seconds?['timed',d.seconds===60?'minute':'hour',1]:['instant',null,null],
    material:d.material?{id:d.material}:undefined,
    inspect(input){
      const {q,o,scene}=input;
      check(o.complete===true&&scene.id===o.place&&q.targets.length===Number(d.id==='mending')&&
        (d.level||q.rank===0));
      return inspect(input);
    },apply};
  return handler(rule,lookup);
}
const {hand,cargo,moved,reconcile}=Motion;
module.exports=Object.freeze({definitions,build,hand,cargo,moved,reconcile});
