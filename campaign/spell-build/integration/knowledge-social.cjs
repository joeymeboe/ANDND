'use strict';
// PHB 2014 pp. 212, 221, 233, 244 and 290. These queries are private
// inputs to an adjudicated interaction. They grant no command or dialogue.
const {check,subject,choice,stamp}=require('../../spell-rulings/host.cjs');
const {reviewed}=require('../../spell-rulings/influence.cjs');
const {effect,active}=require('../../spell-rulings/routes.cjs');
const K=require('../../spell-rulings/knowledge.cjs');
const C=require('../../spell-engine/conditions.cjs');
const {bind}=require('../../spell-world/targets.cjs');
const {key,distance}=require('../../spell-world/geometry.cjs');
const {save}=require('../../spell-levels/5/circle-of-power.cjs');
const {abilityCheck}=require('../../spell-support.cjs');
const {series}=require('../../dm-spell-instant.cjs');
const int=Number.isSafeInteger;
const friends='friends',disguise='disguise-self',person='charm-person',animal='animal-friendship';

// Suppression removes a benefit but does not complete the spell.
function ended(s,w){
  return !s.effects.some(r=>r.spell===w.spell&&r.caster===w.caster&&r.instance===w.instance&&
    (w.spell===friends?r.recipient:r.target)===w.observer&&C.inTime(s,r));
}
function remembered(s,spell,observer){
  subject(s,observer);
  return (s.socialWitnesses??[]).filter(w=>w.observer===observer&&w.spell===spell&&ended(s,w))
    .map(({caster,instance})=>({caster,instance}));
}
function hostile(s,target,caster){
  return !!subject(s,target).hostileTo?.includes(caster)||(s.socialWitnesses??[]).some(w=>
    w.spell===friends&&w.observer===target&&w.caster===caster&&!w.settled&&ended(s,w));
}
// The host may later change the disposition through a different decision.
// Consume this transition once, without granting any retaliatory action.
function reconcile(before,after){
  check(after.revision===before.revision+1&&after.clock>=before.clock);
  const pending=(after.socialWitnesses??[]).filter(w=>w.spell===friends&&!w.settled&&
    ended(after,w)&&K.present(after,w.observer));
  if(!pending.length)return after;
  const out=structuredClone(after);
  for(const w of pending){
    const row=out.socialWitnesses[after.socialWitnesses.indexOf(w)];
    row.settled=true;
    const list=subject(out,row.observer).hostileTo??=[];
    if(!list.includes(row.caster))list.push(row.caster);
  }
  return out;
}
function local(s,k,scene){
  const u=subject(s,k),entity=scene.entities.find(x=>x.id===k);
  check(K.present(s,k)&&!u.dead&&u.kind!=='object'&&int(u.hp)&&u.hp>=0&&u.place===scene.id&&
    entity?.kind==='creature'&&key(entity.position)===key(u.position));
  return u;
}
function inspect(d,{s,q,a,scene,stats}){
  const id=d.id,k=q.actor,origin=local(s,k,scene),dc=stats.dc;
  check(scene.revision===s.revision&&scene.id===a.place&&int(dc)&&dc>0);
  if(id===friends||id===disguise){
    bind(scene,k,{kind:'self',range:0},q.targets);
    if(id===friends){
      const u=local(s,a.recipient,scene);
      check(k!==a.recipient&&a.hostile===false&&scene.known(k,a.recipient)===true&&
        !hostile(s,a.recipient,k)&&!s.effects.some(r=>r.spell===friends&&r.caster===k&&
          r.recipient===a.recipient&&C.inTime(s,r)));
      return {recipient:a.recipient,position:u.position};
    }
    check(a.appearanceReviewed===true&&stamp(a.appearance)&&stamp(a.bodyPlan)&&
      a.bodyPlan===origin.bodyPlan&&Number.isFinite(a.heightDeltaInches)&&Math.abs(a.heightDeltaInches)<=12&&
      !s.effects.some(r=>r.target===k&&[disguise,'seeming'].includes(r.spell)&&C.inTime(s,r)));
    return {ref:a.appearance,bodyPlan:a.bodyPlan,deltaInches:a.heightDeltaInches,dc};
  }
  const beast=id===animal;
  check((beast||id===person)&&!K.localSenses(s,k).blinded&&int(q.rank)&&q.rank>=1&&q.rank<=7);
  const {positions}=bind(scene,k,{kind:'creature',sight:true,range:30,max:q.rank},q.targets);
  const facts=q.targets.map((target,i)=>{
    const u=local(s,target,scene);
    check(u.type===(beast?'beast':'humanoid')&&Array.isArray(u.conditionImmunities)&&
      !s.effects.some(r=>r.spell===id&&r.target===target&&C.inTime(s,r)));
    let fighting=false;
    if(beast){
      const senses=K.localSenses(s,target);
      check(int(u.scores?.int)&&u.scores.int>0&&u.scores.int<=30&&u.hp>0&&
        !C.list(s,target).some(x=>x.kind==='unconscious')&&!senses.deafened&&!senses.blinded&&
        choice(a.hears,target)===true&&scene.ray(u.position,origin.position,k)?.visible===true);
      if(u.scores.int>=4)return {id:target,tooIntelligent:true};
    }else{
      fighting=choice(a.fighting,target);
      check(typeof fighting==='boolean'&&positions.slice(i+2).every(p=>distance(positions[i+1],p)<=30));
    }
    check(int(u.saves?.wis));
    return {id:target,fighting,mod:u.saves.wis,immune:C.immunities(s,target).has('charmed')||
      C.prevents(s,target,'charmed',true)};
  });
  return {facts,positions,dc};
}
function apply(d,s,c,data,die,scene){
  const caster=c.actor,instance=c.instance,spell=d.id;
  const witness=observer=>(s.socialWitnesses??=[]).push({spell,caster,instance,observer});
  if(spell===friends){
    effect(s,c,caster,d.seconds,{concentration:true,recipient:data.recipient});
    witness(data.recipient);
    return [];
  }
  if(spell===disguise){
    effect(s,c,caster,d.seconds,{...data,aware:[]});
    return [];
  }
  // A situational advantage is local to this roll and combines with auras
  // and disadvantage in the shared save resolver.
  const events=data.facts.map(({id,tooIntelligent,immune,fighting})=>{
    if(tooIntelligent)return {id,failed:true};
    const u=s.units[id],wis=u.saveModifiers?.wis??{};
    const modifiers={...u.saveModifiers,wis:{...wis,advantage:(wis.advantage??0)+1}};
    const view=fighting?{...s,units:{...s.units,[id]:{...u,saveModifiers:modifiers}}}:s;
    const roll=save(view,scene,id,{key:'wis',dc:data.dc,cover:0,magical:true,half:false,causes:['charmed']},die);
    return {id,save:roll.save,immune};
  });
  for(const e of events){
    if(e.failed||e.save.passes||e.immune)continue;
    const conditionId=spell+'-'+instance+'-'+e.id;
    effect(s,c,e.id,d.seconds,{conditionId,condition:'charmed'});
    check(C.unique(s,e.id,conditionId));
    e.conditionId=conditionId;
    if(spell===person)witness(e.id);
  }
  return events;
}
function charmed(s,spell,target,caster){
  const r=active(s,target,spell);
  return !!r&&r.caster===caster&&C.list(s,target).some(c=>c.id===r.conditionId&&c.kind==='charmed');
}
function harm(s,e,spell){
  reviewed(s,e);
  const r=s.effects.find(x=>x.spell===spell&&x.target===e.target&&x.instance===e.instance&&
    x.caster===e.caster&&C.inTime(s,x));
  check(r&&e.kind==='harm'&&typeof e.harmful==='boolean'&&typeof e.companion==='boolean'&&
    !s.focusSave&&!s.pendingFortune);
  const out=structuredClone(s);
  if(e.harmful&&(e.actor===e.caster||e.companion))C.remove(out,e.target,r.conditionId);
  out.revision++;
  return require('../../spell-engine/links.cjs').reconcile(s,out);
}
function visible(s,k,observer,scene){
  const u=local(s,k,scene),v=local(s,observer,scene);
  return scene.revision===s.revision&&scene.known(observer,k)===true&&!K.localSenses(s,observer).blinded&&
    scene.ray(v.position,u.position,k)?.visible===true;
}
function appearance(s,k,observer,scene){
  const r=active(s,k,disguise);
  if(!r||!visible(s,k,observer,scene)||r.aware.includes(observer))return null;
  const feet=distance(s.units[k].position,s.units[observer].position);
  return K.live(s,observer,'true-seeing')&&feet<=120?null:r.ref;
}
function stage(s,e,cost=true){
  reviewed(s,e);
  const r=active(s,e.caster,disguise);
  check(r&&r.instance===e.instance&&!s.pendingFortune&&!s.focusSave);
  const out=structuredClone(s);
  if(cost){
    check(s.turn.active===e.actor&&int(s.turn.actions)&&s.turn.actions>0&&C.traits(s,e.actor).canAct);
    out.turn.actions--;
  }
  out.revision++;
  return {out,row:out.effects[s.effects.indexOf(r)]};
}
function examine(s,e,draw,scene){
  const {out,row}=stage(s,e),u=s.units[e.actor];
  check(e.actor!==e.caster&&appearance(s,e.caster,e.actor,scene)&&int(u.investigation)&&
    (!C.traits(s,e.actor).frightened||typeof e.fearInSight==='boolean'));
  const rolls=[],result=abilityCheck(out,e.actor,{ability:'int',dc:row.dc,mod:u.investigation,
    fearInSight:e.fearInSight,guidance:e.guidance},series(rolls,draw));
  if(result.passes)row.aware.push(e.actor);
  out.lastInspection={actor:e.actor,instance:e.instance,rolls,check:result};
  return out;
}
function contact(s,e,scene){
  const {out,row}=stage(s,e,false);
  const a=local(s,e.actor,scene),b=local(s,e.caster,scene);
  check(scene.revision===s.revision&&e.actor!==e.caster&&e.witnessed===true&&e.mismatch===true&&
    e.touch===true&&distance(a.position,b.position)<=5&&scene.ray(a.position,b.position,e.caster)?.clear===true&&
    !row.aware.includes(e.actor));
  row.aware.push(e.actor);
  return out;
}
function dismiss(s,e){
  const {out,row}=stage(s,e);
  check(e.actor===e.caster);
  out.effects.splice(out.effects.indexOf(row),1);
  return require('../../spell-engine/links.cjs').reconcile(s,out);
}
function hooks({id}){
  if(id===disguise)return {examine,appearance,contact,dismiss};
  const history=(s,k)=>remembered(s,id,k);
  if(id===friends)return {reconcile,hostile,remembered:history,advantage:(s,k,target)=>
    Number(active(s,k,id)?.recipient===target&&K.present(s,target))};
  check(id===animal||id===person);
  const friendly=(s,target,caster)=>charmed(s,id,target,caster);
  return {harm:(s,e)=>harm(s,e,id),advantage:(s,k,target)=>Number(friendly(s,target,k)),
    ...(id===person?{friendly,remembered:history}:{})};
}
module.exports=Object.freeze({inspect,apply,hooks});
