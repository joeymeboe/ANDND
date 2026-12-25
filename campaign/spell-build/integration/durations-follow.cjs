'use strict';
const {check,sync,subject}=require('../../spell-rulings/host.cjs');
const {ordinary}=require('../../spell-world/pending.cjs');
const {key}=require('../../spell-world/geometry.cjs');
const C=require('../../spell-engine/conditions.cjs');
const E=require('./durations-events.cjs');
const int=Number.isSafeInteger;

function transition(id){
  return (s,e,draw,scene)=>{
    sync(s,e);
    const k=e.actor,u=subject(s,k),entities=scene.entities.filter(t=>t.id===k);
    check(e.verified===true&&int(e.instance)&&e.instance>0&&s.turn.active===k&&!u.dead&&
      scene.revision===s.revision&&scene.id===u.place&&s.places?.[scene.id]?.authorized===true&&
      entities.length===1&&key(entities[0].position)===key(u.position)&&
      !s.review&&!s.interrupt&&!s.pending&&!s.turn.prompt&&!s.focusSave&&!s.pendingFortune&&
      !s.pendingContacts&&!s.pendingFall&&!s.spellPath&&ordinary(s));
    const n=structuredClone(s),target=id==='mage-armor'?e.target:k;
    const links=n.effects.filter(r=>r.spell===id&&r.instance===e.instance&&r.caster===e.caster&&
      r.target===target&&!r.suppressed&&C.inTime(s,r));
    check(links.length===1);
    const r=links[0],result={actor:k,target,spell:id,instance:r.instance};
    E.audit(s,r);
    if(id==='heroism'){
      check(e.phase==='start'&&e.turnNo===s.turnNo&&int(s.turnNo)&&s.turnNo>r.lastTurn);
      r.lastTurn=s.turnNo;
      result.amount=r.amount;
      if(r.amount){
        const own=u.tempSource?.spell===id&&u.tempSource.caster===r.caster&&u.tempSource.instance===r.instance;
        const {choice}=E.pool(s,k,own?'take':e.temp);
        if(choice==='take')E.grant(n,r,r.amount);
        result.choice=choice;
      }
    }else{
      check(r.caster===k&&C.traits(s,k).canAct);
      if(id==='mage-armor'){
        check(e.kind==='dismiss'&&int(n.turn.actions)&&n.turn.actions>0);
        n.turn.actions--;
        n.effects.splice(n.effects.indexOf(r),1);
        result.dismissed=true;
      }else{
        check(id==='expeditious-retreat'&&e.kind==='dash'&&n.turn.bonus===true);
        n.turn.bonus=false;
        result.dash=E.dash(n,k);
      }
    }
    n.lastDuration=result;
    n.revision++;
    return require('../../spell-engine/links.cjs').reconcile(s,n);
  };
}
// Overlay the existing reviewed Strength profile on each use. Leave the
// physical implement and its ordinary bonuses untouched.
function profile(s,e,m){
  sync(s,e);
  const r=E.active(s,'shillelagh',e.actor),strength=subject(s,e.actor).scores?.str;
  check(r&&e.reviewed===true&&r.instance===e.instance&&m.reviewed===true&&m.ordinary===true&&
    m.id===r.item&&m.instance===r.serial&&m.type==='bludgeoning'&&m.count===1&&
    m.ability==='str'&&int(m.attack)&&int(m.flat)&&int(strength)&&strength>=1&&strength<=30&&
    typeof e.useCasting==='boolean');
  const delta=e.useCasting?r.mod-Math.floor((strength-10)/2):0;
  return {...m,attack:m.attack+delta,flat:m.flat+delta,sides:8,magical:true,
    ability:e.useCasting?r.ability:m.ability};
}
function hooks({id}){
  const active=(s,k)=>E.active(s,id,k);
  const extras={
    'blade-ward':{resist:E.resist},
    shillelagh:{profile},
    'true-strike':{modifiers:E.modifiers,spend:E.spend},
    'expeditious-retreat':{act:transition(id)},
    heroism:{start:transition(id),fearless:E.fearless},
    longstrider:{speed:E.speed},
    'mage-armor':{act:transition(id),armor:E.armor},
    'protection-from-evil-and-good':{modifiers:E.modifiers,prevents:E.prevents,saveAdvantage:E.saveAdvantage}
  };
  return {active,...extras[id]};
}
module.exports=Object.freeze({hooks});
