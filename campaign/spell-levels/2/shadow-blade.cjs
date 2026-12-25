'use strict';
// XGE p. 164. A conjured blade is an expiring effect. It occupies a
// hand but can never be sold, copied to a pack, or priced as a component.
const {isDeepStrictEqual:equal}=require('node:util');
const {agent,check,integer,unit,ray,follow,Conditions,Attacks,damage,distance}=require('../../dm-spell-agents.cjs');
const {retaliation}=require('../../spell-rulings/strike.cjs');
const id='shadow-blade';
function hand(s,k,where){
  const m=s.casters[k].components;
  check(['left','right'].includes(where)&&integer(m.freeHands)&&m.freeHands>0&&
    !s.effects.some(r=>r.target===k&&r.reservesHand&&!r.suppressed&&Conditions.inTime(s,r)&&
      (r.hand===where||m.freeHands<2)));
}
function blade(spell){
  const shadow=spell===id,seconds=shadow?60:600;
  check(shadow||spell==='flame-blade');
  function spec(row){
    check(row.id===spell&&row.level===2&&equal(row.casting,[[1,'bonus']])&&
      equal(row.range,['point','self',null])&&equal(row.duration,[['timed','minute',seconds/60]])&&
      row.tags.includes('concentration')&&equal(row.damageTypes,[shadow?'psychic':'fire'])&&
      row.components.join('')===(shadow?'VS':'VSM')&&!row.consumes&&!row.costCp&&
      (shadow||equal(row.attack,['M'])));
    const component={verbal:true,somatic:true};
    if(!shadow)component.material={id:'sumac-leaf'};
    return {local:true,component,target:{kind:'local'},focus:true,seconds};
  }
  function measure(s,q,scene,a){
    check(q.targets.length===0&&a.handFree===true&&integer(s.clock+seconds));
    hand(s,q.actor,a.hand);
    return {hand:a.hand};
  }
  function apply(s,scene,r,data){
    Object.assign(r,{hand:data.hand,reservesHand:true,until:s.clock+seconds});
    s.effects.push(r);return [];
  }
  function drop(s,e,scene,draw){
    return follow(s,e,scene,spell,'drop',null,draw,(n,r)=>{
      check(r.caster===e.actor&&r.reservesHand&&r.hand===e.hand);
      r.reservesHand=false;
      if(shadow)r.dissipates=e.turn;
      return [];
    });
  }
  function reform(s,e,scene,draw){
    return follow(s,e,scene,spell,'reform','bonus',draw,(n,r)=>{
      check(r.caster===e.actor&&!r.reservesHand&&e.handFree===true&&
        (!shadow||integer(r.dissipates)&&r.dissipates<e.turn));
      hand(n,e.actor,e.hand);
      r.hand=e.hand;r.reservesHand=true;delete r.dissipates;
      return [];
    });
  }
  function strike(s,e,scene,draw){
    return follow(s,e,scene,spell,'attack','action',draw,(n,r,map,die)=>{
      const k=e.actor,t=e.target;
      check(r.caster===k&&r.reservesHand&&r.hand===e.hand&&k!==t&&scene.known(k,t));
      const u=unit(n,scene,r.place,k),v=unit(n,scene,r.place,t);
      check(v.kind!=='object'&&(v.width??1)===1);
      const feet=distance(u.position,v.position),throwing=e.mode==='thrown';
      check(e.mode==='melee'&&feet<=5||shadow&&throwing&&feet<=60);
      const cover=ray(scene,u.position,v.position,t).cover;
      const sel={ids:[t],cover:[cover]},profile={attack:r.attack,ability:r.stat};
      let flat=0,advantage=0;
      if(shadow){
        check(['str','dex'].includes(e.ability)&&integer(u.mods?.[e.ability])&&
          integer(n.casters[k].proficiency)&&['bright','dim','dark'].includes(e.targetLight));
        profile.ability=e.ability;flat=u.mods[e.ability];
        profile.attack=n.casters[k].proficiency+flat;
        advantage=Number(e.targetLight!=='bright');
      }
      // The host supplies observer and nearby-enemy modifiers. Range is
      // temporary and must not pollute the next melee attack.
      const long=throwing&&feet>20;
      if(long){
        check(!Attacks.validate(n,{actor:k},sel));
        const pairs=(n.attackModifiers??={})[k]??={};
        const pair=pairs[t]??={};
        pair.disadvantage=(pair.disadvantage??0)+1;
      }
      const event=Attacks.attackOnly(n,{actor:k},{...profile,weaponAttack:true},sel,die,advantage);
      if(long){
        if(s.attackModifiers)n.attackModifiers=structuredClone(s.attackModifiers);
        else delete n.attackModifiers;
      }
      if(throwing){r.reservesHand=false;r.dissipates=e.turn}
      if(event.attack.passes){
        if(shadow)damage(n,scene,event,die,'psychic',8,2+Math.floor((r.rank-1)/2),flat);
        else damage(n,scene,event,die,'fire',6,3+Math.floor((r.rank-2)/2));
        if(!throwing)retaliation(n,k,event,die,n.revision+1);
      }
      return [event];
    });
  }
  return {...agent({id:spell,level:2,measure,apply}),spec,drop,reform,strike};
}
module.exports=Object.freeze({...blade(id),blade});
