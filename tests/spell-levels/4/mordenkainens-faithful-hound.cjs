'use strict';
const h=require('../../../campaign/spell-levels/4/mordenkainens-faithful-hound.cjs');
const {run,assert,cold,point,next,refuse,follow,Links}=require('../../dm-spell-agents.cjs');
run(h,({a,s,actor},rank)=>{
  a.origin=point(6);a.passwordRef='approved';
  if(rank===4)s.units.guardian.hidden=true;
  if(rank===5)s.units.guardian.ethereal=true;
  if(rank===7)s.effects.push({spell:'bless',caster:actor,target:actor,concentration:true,
    rank:1,start:0,until:60,instance:1});
},({actor,other},s,rank)=>{
  const r=s.effects.at(-1);
  assert(!r.concentration&&r.until===28800);
  if(rank===4){
    assert(!h.traits(s,actor,r.instance,actor).invisible);
    const data=h.traits(s,actor,r.instance,other);assert(data.invisible&&!data.canBeHarmed);
    const e={actor:'guardian',crossing:1,from:point(13),spokenFirst:false};
    const bark=follow(h.approach,s,'approach',e);
    assert(bark.effects[0].barking&&!bark.lastAgent.events[0].id);
    refuse(()=>follow(h.approach,bark,'approach',e));
    const out=next(bark,actor);out.units.guardian.position=point(5);
    const attack={target:'guardian',defenseReviewed:true,seesHound:false,advantage:0,disadvantage:0};
    refuse(()=>follow(h.start,out,'start-turn',{...attack,target:other}));
    const hit=follow(h.start,out,'start-turn',attack,n=>n===20?14:3);
    assert.equal(hit.lastAgent.events[0].attack.die.length,2);
    assert.equal(hit.units.guardian.hp,108);assert.equal(hit.turn.actions,1);
    refuse(()=>follow(h.start,hit,'start-turn',attack));return hit;
  }
  if(rank===5){
    const e={actor:'guardian',crossing:1,from:point(13),spokenFirst:true,passwordRef:r.passwordRef};
    refuse(()=>follow(h.approach,s,'approach',e));
    const quiet=follow(h.approach,s,'approach',{...e,etherealReviewed:true});
    assert(!quiet.effects[0].barking);
    quiet.units.guardian.position=point(5);
    const turn=next(quiet,actor),idle=follow(h.start,turn,'start-turn',{target:null});
    assert(!idle.lastAgent.events.length);
    const dismissed=follow(h.dismiss,idle,'dismiss');
    assert(!dismissed.effects.length&&dismissed.turn.actions===0);return dismissed;
  }
  if(rank===6){
    s.units[actor].position=point(26);
    const inRange=follow(h.reconcile,s,'distance');
    assert.equal(inRange.effects.length,1);
    inRange.units[actor].position=point(27);
    const off=follow(h.reconcile,inRange,'distance');assert(!off.effects.length);return off;
  }
  assert.equal(s.effects[0].spell,'bless');
  assert(!Links.advance(cold(s),28800).effects.length);
  return s;
});
