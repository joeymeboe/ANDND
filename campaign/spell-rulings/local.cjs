// Reviewed, per-caster world offers. A decision is an opaque table key,
// never player-supplied proof, coordinates, save DC, component or course.
// The engine pays, resolves reactions, then calls finish in the same event.
'use strict';
const {createHash}=require('node:crypto');
const {isDeepStrictEqual:equal}=require('node:util');
const {begin,check,choice,stamp,subject,valid}=require('./host.cjs');
const {completed}=require('../spell-engine/completion.cjs');
const W=require('../spell-world/targets.cjs');
const {key,distance}=require('../spell-world/geometry.cjs');
const tongues=require('../spell-levels/3/tongues.cjs');
const revive=require('../spell-levels/3/revivify.cjs');
const spirits=require('../spell-levels/3/spirit-guardians.cjs');
const seeing=require('../spell-levels/6/true-seeing.cjs');
const suggest=require('../spell-levels/6/mass-suggestion.cjs');
const scatter=require('../spell-levels/6/scatter.cjs');
const recall=require('../spell-levels/6/word-of-recall.cjs');
const plants=require('../spell-levels/6/transport-via-plants.cjs');
const spells=new Map([tongues,revive,spirits,seeing,suggest,scatter,recall,plants].map(h=>[h.id,h]));
const digest=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
function handler(id,lookup){
  check(spells.has(id)&&typeof lookup==='function');
  const h=spells.get(id),level=h.level,focus=h===spirits;
  const touch=h===tongues||h===revive||h===seeing;
  const needsDC=focus||h===suggest||h===scatter;
  function spec(row,grant){
    const rank=grant?.rank??level;
    check(row.id===id&&row.level===level&&equal(row.casting,[[1,'action']])&&
      row.tags.includes('concentration')===focus&&Number.isSafeInteger(rank)&&rank>=level&&rank<=7);
    const component={verbal:row.components.includes('V'),somatic:row.components.includes('S')};
    if(touch)component.material=h.spec({rank}).material;
    if(focus)component.material={id:'holy-symbol'};
    if(h===suggest)component.material={id:'suggestion-material'};
    check(row.components.includes('M')===!!component.material&&
      (component.material?.minCopper??0)===(row.costCp??0)&&!!component.material?.consume===!!row.consumes);
    return {local:true,component,target:{kind:'local'},focus,seconds:focus?600:0};
  }
  function inspect(s,q,scene,dc){
    check(s.sceneStamp&&stamp(s.sceneStamp)&&scene.revision===s.revision&&q.revision===s.revision&&
      q.id===id&&q.actor===s.turn.active&&valid(q.decision)&&!q.ready&&
      !Object.hasOwn(q,'point')&&!Object.hasOwn(q,'condition')&&Array.isArray(q.targets));
    const offer=choice(lookup(s,q.actor),q.decision);
    const actor=subject(s,q.actor),place=actor.place;
    check(offer.actor===q.actor&&offer.revision===s.revision&&offer.stamp===s.sceneStamp&&
      offer.spell===id&&offer.rank===q.rank&&offer.reviewed===true&&offer.place===place&&
      s.places?.[place]?.authorized===true&&equal(offer.subjects,q.targets)&&
      q.targets.every(k=>subject(s,k).place===place)&&(!needsDC||Number.isSafeInteger(dc)));
    const e={kind:'resolved',actor:q.actor,targets:q.targets,revision:s.revision,stamp:s.sceneStamp,
      instance:'world-'+(s.revision+1),spell:id,rank:q.rank,option:offer.option};
    const a={...offer,dc};
    let selection;
    if(touch){
      check(offer.subject===q.targets[0]&&offer.touch===true);
      const target=h.spec({rank:q.rank}).target;
      const {revision:_,...pick}=h.bind(scene,q.actor,target,q.targets);
      selection=pick;
      check(key(selection.positions[0])===key(actor.position)&&
        key(selection.positions[1])===key(subject(s,q.targets[0]).position));
      h.apply(s,e,a);
    }else if(h===suggest){
      const b=W.bind(scene,q.actor,{kind:'creature',range:60,sight:true,max:12},q.targets);
      for(const k of q.targets)check(a.observers?.[k]?.feet===distance(actor.position,s.units[k].position));
      selection=b.positions;
      h.inspect(s,e,a);
    }else if(h===scatter){
      check(Array.isArray(offer.ground)&&Array.isArray(offer.points));
      a.scene={...scene,isGround:p=>offer.ground.some(x=>key(x)===key(p))};
      h.inspect(s,e,a);
    }else if(focus){
      check(s.areas&&Number.isInteger(s.turnNo)&&offer.alignment===actor.alignment);
      const draft={...s,effects:[...s.effects,source(e,s.revision+1,s.clock,dc,actor.alignment)]};
      selection=spirits.register(draft,scene,e.instance,draft.effects.at(-1),q.targets).areas[e.instance].cells;
    }else{
      if(h===recall&&offer.option==='return'&&q.targets.length)
        W.bind(scene,q.actor,{kind:'creature',range:5,sight:false,max:5},q.targets);
      h.apply(s,e,a);
    }
    // Journal revisions can advance during a reaction. The selection, clock,
    // world facts and reviewed terms must stay the same through the reply.
    const {revision:_,...terms}=offer;
    const seal=digest([q.decision,terms,dc,s.clock,scene.id,s.units,s.walls,s.places,
      s.sanctuaries,s.plants,selection]);
    return {e,a,seal};
  }
  function source(e,instance,start,dc,alignment){
    return {spell:id,caster:e.actor,target:e.actor,rank:e.rank,instance,dc,alignment,
      concentration:true,start,until:start+600};
  }
  function bind(s,q,scene,components,grant,debit){
    check(grant.id===id&&grant.rank===q.rank&&debit.pool===grant.pool);
    const dc=needsDC?grant.dc:null;
    const {seal}=inspect(s,q,scene,dc);
    return {result:{ids:[...q.targets],dc,seal}};
  }
  function finish(before,after,scene,result,draw){
    const c=completed(before,after);
    if(!c)return after;
    check(c.id===id&&equal(result.ids,c.targets)&&!after.last.local&&equal(before.units,after.units)&&
      before.sceneStamp===after.sceneStamp&&before.clock===after.clock);
    const q={...after.last.choice,revision:before.revision};
    const {e,a,seal}=inspect(before,q,scene,result.dc);
    check(seal===result.seal);
    const paid={...after,revision:before.revision};
    const rolls=[...after.last.rolls];
    function die(sides){
      const value=draw(sides,rolls.length);
      check(Number.isSafeInteger(value)&&value>=1&&value<=sides);
      rolls.push({sides,value});return value;
    }
    let out;
    if(focus){
      const src=source(e,c.instance,after.clock,result.dc,a.alignment);
      const next=begin(paid,e,id,level,e.targets.length,0);
      next.effects.push(src);
      out=spirits.register(next,{...scene,revision:next.revision},e.instance,src,e.targets);
    }else out=h.apply(paid,e,a,die);
    check(out.revision===after.revision&&equal(out.casters,after.casters)&&equal(out.turn,after.turn));
    out.last.rolls=rolls;out.last.local={id,instance:c.instance};
    return out;
  }
  return Object.freeze({id,level,kind:'local-effect',spec,bind,finish});
}
module.exports={handler};
