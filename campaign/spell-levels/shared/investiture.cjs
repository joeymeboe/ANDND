'use strict';
// XGE pp. 159–160. Cast once on self. Later actions spend an action,
// retaining the approved source and DC even when cast with a higher slot.
const {isDeepStrictEqual:equal}=require('node:util');
const {completed}=require('../../spell-engine/completion.cjs');
const Conditions=require('../../spell-engine/conditions.cjs');
const Saves=require('../../spell-engine/saves.cjs');
const World=require('../../spell-world/targets.cjs');
const {measured}=require('../4/aura-of-life.cjs');
const {ledger}=require('./bonus.cjs');
const Timing=require('../../../game/spell-timing.js');
const check=ok=>{if(!ok)throw Error('Unavailable Investiture.')};
const target=Object.freeze({kind:'self',range:0});
function investiture({id,title,shape,ability,damage,include,prepare,apply}){
  const level=6,seconds=600;
  function spec(row){
    check(row.id===id&&row.level===level&&equal(row.casting,[[1,'action']])&&
      equal(row.range,['point','self',null])&&row.components.join('')==='VS'&&
      row.tags.includes('concentration')&&equal(row.duration,[['timed','minute',10]])&&
      equal(row.saves,[ability==='dex'?'dexterity':'constitution'])&&
      equal(row.damageTypes,damage?[damage.type]:undefined)&&!row.consumes&&!row.costCp);
    return {local:true,component:{verbal:true,somatic:true},target,focus:true,seconds};
  }
  function inspect(s,q,scene,dc){
    check(q.id===id&&q.actor===s.turn.active&&[6,7].includes(q.rank)&&
      !['decision','condition','point'].some(k=>Object.hasOwn(q,k))&&
      Number.isSafeInteger(dc)&&dc>0&&Number.isSafeInteger(s.clock)&&s.clock>=0&&
      Number.isSafeInteger(s.clock+seconds));
    const frame=World.bind(scene,q.actor,target,q.targets);
    frame.result={ids:[],origin:{...measured(s,scene,q.actor).position},start:s.clock,dc,stamp:s.sceneStamp??null};
    return frame;
  }
  function bind(s,q,scene,components,grant,debit){
    check(q.revision===s.revision&&grant.id===id&&grant.rank===q.rank&&grant.pool===debit.pool);
    return inspect(s,q,scene,grant.dc);
  }
  function finish(before,after,scene,result){
    const c=completed(before,after);
    check(c?.id===id&&!after.last.local&&before.clock===after.clock&&
      equal(result,inspect(before,after.last.choice,scene,result.dc).result)&&
      !after.effects.some(e=>e.caster===c.actor&&e.concentration&&Conditions.inTime(after,e)));
    const e={spell:id,caster:c.actor,target:c.actor,instance:c.instance,rank:c.rank,dc:result.dc,
      concentration:true,start:after.clock,until:after.clock+seconds};
    return {...after,effects:[...after.effects,e],last:{...after.last,local:{id,instance:c.instance}}};
  }
  function active(s,actor){
    return s.effects.find(e=>e.spell===id&&e.caster===actor&&e.target===actor&&
      e.concentration&&!e.suppressed&&Conditions.inTime(s,e));
  }
  // Private preflight only. Shape derives all victims, including any unseen
  // occupants. Neither the list nor the cover values belong in a phone view.
  function aim(s,scene,event){
    const {actor,instance,revision,stamp,point}=event,e=active(s,actor);
    check(e&&e.instance===instance&&actor===s.turn.active&&s.turn.actions>0&&
      s.revision===revision&&stamp&&stamp===s.sceneStamp&&Conditions.traits(s,actor).canAct&&
      !s.pending&&!s.review&&!s.interrupt&&!s.turn.prompt&&!s.pendingFall&&!s.travelPending&&
      !s.pendingContacts&&!s.spellPath&&Number.isSafeInteger(s.turnNo)&&
      Object.keys(event).every(k=>['actor','instance','revision','stamp','point'].includes(k)));
    const origin=measured(s,scene,actor).position,area={shape,size:15};
    if(shape==='line'||shape==='cone'){
      const marker=World.bind(scene,actor,{kind:'point',range:5,sight:false},[],point).point;
      const q=marker.q-origin.q,r=marker.r-origin.r;
      check(marker.z===(origin.z??0)&&Math.abs(q)+Math.abs(r)===1);
      area.direction={q,r};
    }else if(shape==='sphere')check(!Object.hasOwn(event,'point'));
    const cube=shape==='cube';
    const raw=World.bind(scene,actor,{kind:'point',range:cube?60:0,sight:cube,area},[],cube?point:origin).result;
    const result={ids:[],cover:[],cells:raw.cells};
    for(const [i,key] of raw.ids.entries()){
      measured(s,scene,key);
      if(s.units[key].dead||include&&!include(s,actor,key))continue;
      result.ids.push(key);result.cover.push(raw.cover[i]);
    }
    const effect={save:{ability,half:!!damage},dc:e.dc,...(damage?{damage:{...damage}}:{})};
    Saves.validate(s,{id,actor},effect,result);
    const details=prepare?prepare(s,scene,event,result.ids):null;
    return {result,effect,details};
  }
  function use(s,scene,event,draw){
    const {result,effect,details}=aim(s,scene,event);
    const {actor,instance}=event,next=structuredClone(s),link=active(next,actor);
    next.turn=Timing.use(next.turn,actor,'action',0);
    const {rolls,die}=ledger(draw);
    const hits=damage&&result.ids.length?
      Saves.apply(next,{id,actor,rank:link.rank},effect,result,die,scene):
      result.ids.map((key,i)=>{
        const cover=result.cover[i];
        if(Saves.hasAuras(next))return {id:key,...require('../5/circle-of-power.cjs').save(next,scene,key,
          {key:ability,dc:link.dc,cover,half:false,magical:true,causes:['prone']},die)};
        return {id:key,save:Saves.save(next,key,ability,link.dc,cover,die)};
      });
    if(apply)apply(next,link,hits,details,scene);
    next.lastInvestiture={id,actor,instance,rolls,hits};
    next.revision++;
    return next;
  }
  return {id,level,kind:'local-effect',spec,bind,finish,active,title,aim,use};
}
module.exports={investiture,check};
