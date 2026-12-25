'use strict';
// Isolated candidate registry for offline comparison. The production registry,
// its existing rights readers and its original held keys are left intact.
const {Characters:C}=require('../../game-runtime.cjs');
const {create}=require('../engine.cjs');
const {check,keyOf,fields,plain}=require('../validate.cjs');
const {build,denial}=require('../templates.cjs');
const {crosswalk,page,handbook,hash}=require('./nieb-sources.cjs');
const {integer}=require('../../rules-expansion/record.cjs');
const stats=['str','dex','con','int','wis','cha'];
const revisions=['2014','nieb'];
const index=crosswalk();
const ability={type:'ability',amount:1};
function specification(slug,revision){
  const revised=revision==='nieb';
  if(slug==='resilient')return {
    choices:[{id:'stat',count:1,options:stats}],
    grants:[{...ability,pick:'stat'},{type:'proficiency',category:'save',pick:'stat'}]
  };
  check(slug==='durable','Unknown feat');
  const grants=[{...ability,id:'con'},{type:'hit-die-minimum',multiplier:2,min:2}];
  if(revised)grants.push({type:'resist-exhaustion',optional:true,stat:'con',dc:15},
    {type:'death-save',advantage:true},{type:'replace-instant-death',hp:0,failures:1});
  return {choices:[],grants};
}
function compile(revision){
  check(revisions.includes(revision),'Missing feat comparison revision');
  return index.collection.filter(x=>x.id).map(({id,slug,disposition,revision:variant})=>{
    const ready=disposition==='comparison',revised=revision==='nieb';
    const locator=revised?(ready?page(slug):'https://dndncc.wikidot.com/feats'):handbook;
    const marker=revised?variant:'2014';
    const spec=ready?specification(slug,revision):{choices:[],grants:[]};
    return {kind:'feat',id,revision,source:{edition:'2014',locator,
      digest:hash([locator,id,marker,spec])},parent:null,route:ready?'custom':'held',
      handler:ready?'feat.compare':null,requires:[{award:'feat'},{switch:'feats'}],
      ...spec,holds:ready?[]:['Pair identified, rule comparison pending.'],
      data:{book:'phb',slug,variant:marker,comparison:disposition},refs:[]};
  });
}
function compare({row,context:c,picks}){
  const actor=c.sheet;
  check(actor?.creator===2&&actor.id===c.actor&&actor.level===c.level,'Expected original class sheet');
  C.validate(actor);
  fields(c.award,['verified','id','actor','level','kind']);
  // The common template checks the earned award, switch, repeat, cap and picks.
  const result=build({...row,grants:[row.grants[0]]})({context:{...c,scores:actor.scores},picks});
  if(!result.eligible)return result;
  const profile=C.profile(actor),up=result.grants[0],stat=up.id;
  const modifier=Math.floor((up.after-10)/2);
  up.modifier=modifier;
  if(row.data.slug==='resilient'){
    const prior=profile.saveProficiencies.includes(stat);
    result.grants.push({type:'proficiency',category:'save',id:stat,added:!prior,
      before:profile.saves[stat],after:modifier+profile.proficiency});
  }else{
    for(const grant of row.grants.slice(1)){
      const effect={...grant};
      if(effect.type==='hit-die-minimum'){
        effect.floor=Math.max(effect.min,effect.multiplier*modifier);
        effect.sides=profile.hitDie;
      }
      result.grants.push(effect);
    }
  }
  return result;
}
// These pure deltas run only against a successful acquisition preview. The
// caller supplies authoritative events, already resolved modifiers and rolls.
// No dice, HP writes, save mutations or new opportunities are produced here.
function durable(effects,event){
  plain(event);
  const effect=type=>effects.find(e=>e.type===type);
  const die=effect('hit-die-minimum');
  check(die,'Expected Durable');
  switch(event.kind){
    case 'hit-die':{
      fields(event,['kind','face','missing']);
      check(integer(event.face,1,die.sides)&&integer(event.missing,1,1000000),'Invalid healing roll');
      return {healed:Math.min(event.missing,Math.max(die.floor,event.face+effect('ability').modifier))};
    }
    case 'exhaustion':{
      fields(event,['kind','total']);
      const resistance=effect('resist-exhaustion');
      check(event.total===null||resistance&&Number.isSafeInteger(event.total),'Unavailable save');
      return {gain:resistance&&event.total!==null&&event.total>=resistance.dc?0:1};
    }
    case 'death-save':{
      fields(event,['kind','advantage','disadvantage']);
      check(typeof event.advantage==='boolean'&&typeof event.disadvantage==='boolean','Bad save flags');
      return {mode:Number(event.advantage||!!effect('death-save'))-Number(event.disadvantage)};
    }
    case 'instant-death':{
      fields(event,['kind','failures']);
      check(integer(event.failures,0,2),'Bad prior failures');
      const replacement=effect('replace-instant-death');
      if(!replacement)return {dead:true};
      const failures=event.failures+replacement.failures;
      return {hp:replacement.hp,failures,dead:failures>=3};
    }
    default:throw Error('Unsupported Durable event');
  }
}
function open(revision,pin){
  const rows=compile(revision),digest=hash([index.digest,rows]);
  check(pin===digest,'Unavailable comparison pin');
  const engine=create([{inventory:()=>rows.map(({source,...r})=>({...keyOf(r),source})),
    compile:()=>rows,bindings:{'feat.compare':compare}}]);
  const event=(key,context,picks,trigger)=>{
    const preview=engine.evaluate(key,context,picks);
    if(!preview.eligible)return preview;
    try{return {eligible:true,delta:durable(preview.grants.map(g=>g.effect),trigger)}}
    catch{return denial('Unsupported feat event')}
  };
  return Object.freeze({...engine,event,digest});
}
const pins=Object.freeze(Object.fromEntries(revisions.map(r=>[r,hash([index.digest,compile(r)])])));
module.exports=Object.freeze({open,pins});
