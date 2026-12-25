'use strict';
// An isolated class turn. Builds are replayed before entering this adapter.
// Targets come from the current measured field, never from a UI-supplied
// point. Commands carry only a quoted ID, actor and journal envelope.
const assert=require('node:assert/strict');
const {fields,fingerprint,integer,journal}=require('../../rules-expansion/record.cjs');
const {plain}=require('../validate.cjs');
const {targets}=require('./targets.cjs');
const rolls=require('../../spell-engine/rolls.cjs');
const powers=require('../mystic/powers.cjs');
const ua=require('../mystic/ua-powers/index.cjs');
const rules=structuredClone(require('./actions.json'));

function declarations(book){
  plain(book);
  fields(book,['features']);
  const ids=new Set();
  for(const r of book.features){
    fields(r,['cls','feature','timing','target','range','payment','heal']);
    const id=r.cls+'/'+r.feature;
    assert(!ids.has(id)&&r.target.length&&new Set(r.target).size===r.target.length);
    ids.add(id);
    fields(r.heal,['count','sides','add']);
    assert(r.target.every(t=>['self','ally'].includes(t))&&['bonus','action'].includes(r.timing));
    assert(r.range==='touch'||integer(r.range,0,120));
    const {count,sides,add}=r.heal;
    assert(r.payment==='points'&&add==='spent'&&count===0&&sides===0||
      r.payment==='use'&&add==='level'&&integer(count,1,20)&&integer(sides,2,100));
  }
}
declarations(rules);

// Resolve activity from earned grants. This keeps removed features out of
// both the work list and the turn menu. A feature name alone isn't a handler.
function features({cls,steps,sheet}){
  if(cls==='mystic')return {earned:sheet.profile.features.slice(),inactive:[]};
  const known=new Map();
  for(const step of steps){
    const train=step.grants.find(g=>g.type==='training');
    for(const id of train.removedFeatures)known.delete(id);
    for(const id of train.features)known.set(id,true);
    for(const id of train.inactive)known.set(id,false);
  }
  const list=active=>[...known].filter(([,v])=>v===active).map(([id])=>id);
  return {earned:list(true),inactive:list(false)};
}

// Join the current learning list to exact costs, not whole disciplines.
// A held cost keeps its reason even before the character reaches its level.
function learned(build,rows){
  if(build.cls!=='mystic')return [];
  const {disciplines,talents}=build.sheet.learning;
  return rows.filter(r=>(r.kind==='talent'?talents:disciplines).includes(r.power)).map(r=>{
    const starts=r.runtimeMinimum??r.minimum;
    const state=build.level<starts?'later':r.status;
    return {...r,starts,state};
  });
}

// Infer direct cards from the verified source shapes instead of maintaining
// a second list of names, dice, prices and levels. Reject multi-target,
// durations, riders and dependencies until the host can resolve them.
function direct(sheet,r){
  if(r.state!=='supported'||r.kind==='focus'||r.source!=='UA')return [];
  const ref={id:r.power,mode:r.mode,cost:r.cost},q=powers.preview(sheet,ref);
  if(q.reasons.length||q.requiresMode||q.requires.length||q.dependencies.length||
    q.concentration||q.info.duration!=='instant'||!['bonus','action'].includes(q.timing))return [];
  const {effect,target:scope,name}=q.info;
  if(!effect||!(scope?.kind==='self'||scope?.kind==='creature'&&scope.max===1)||
    Object.keys(effect).some(k=>!['save','damage','onSave','heal','temp'].includes(k))||
    [effect.damage,effect.heal,effect.temp].filter(Boolean).length!==1)return [];
  if(effect.damage&&scope.kind!=='creature')return [];
  const target=effect.damage?['hostile']:scope.kind==='self'?['self']:['self','ally'];
  const types=Array.isArray(effect.damage?.type)?effect.damage.type:[null];
  return types.map(type=>({id:r.mode??r.power,name,timing:q.timing,target,
    range:scope.range??0,sight:!!scope.sight,pool:'psi',cost:r.cost,type,ref,
    save:effect.save??null,heal:!!effect.heal,temp:effect.temp??0}));
}

function plan(build,rows){
  const {cls,actor,sheet,steps,level}=build;
  const {earned,inactive}=features(build);
  const cards=[],pools={},powers=learned(build,rows);
  if(cls==='mystic'){
    pools.psi={max:sheet.maxPsi,remaining:sheet.maxPsi,reset:'long-rest'};
    for(const r of powers){
      const offers=direct(sheet,r);
      r.hasTurnAction=offers.length>0;
      cards.push(...offers);
    }
  }else{
    const {resources}=steps.at(-1).grants.find(g=>g.type==='level');
    for(const r of rules.features){
      if(r.cls!==cls||!earned.includes(r.feature))continue;
      const pool=resources[r.feature];
      assert(pool&&integer(pool.remaining,0,pool.max));
      pools[r.feature]=structuredClone(pool);
      const max=r.payment==='points'?pool.max:1;
      for(let cost=1;cost<=max;cost++)cards.push({id:r.feature,name:r.feature,timing:r.timing,target:r.target,
        range:r.range,pool:r.feature,cost,heal:true,formula:r.heal});
    }
  }
  return structuredClone({earned,inactive,powers,actions:{cls,actor,level,cards,pools}});
}

function turn(build,env,rows){
  const {actor:k,sheet}=build,{actions:{cards,pools}}=plan(build,rows);
  // All scene and roll inputs are supplied by the authoring host. Do not
  // keep references to external mutable party sheets or a mutable RNG.
  const {scene:s,units,balances={},draws=[],projectLevel=false}=structuredClone(env);
  const f=s.fight;
  assert(f?.field&&!f.board&&s.actor===k&&f.party.includes(k)&&f.order[f.index]===k);
  assert(!s.pending&&!s.ending&&!f.reaction&&!f.strikeChoice&&!f.turns?.intercept&&!f.effects?.[k]?.frozen);
  const body=s.sheets[k];
  // A higher-level developer fixture can use the observed positions of a
  // lower-level character. Keep the surveyed sight and current wounds. Never
  // install a hypothetical level in the room reader or refill an old pool.
  assert(body.id===k&&body.cls===build.cls&&
    (body.level===build.level||projectLevel===true&&body.level<build.level)&&
    s.sheets[k].subclass===(build.cls==='mystic'?sheet.order:sheet.subclass));
  const owner=units[k];
  assert(owner&&owner.hp>0&&!owner.dead&&owner.maxHp===(build.cls==='mystic'?sheet.profile.maxHp:
    build.steps.at(-1).grants.find(g=>g.type==='level').maxHp));
  for(const [id,u] of Object.entries(units)){
    const hp=f.party.includes(id)?s.sheets[id].hp:/^foe[1-9]\d*$/.test(id)?f.hp[Number(id.slice(3))-1]:null;
    assert(hp===u.hp&&integer(hp,0,u.maxHp)&&Number.isSafeInteger(u.maxHp));
  }
  for(const pool of Object.keys(balances))assert(Object.hasOwn(pools,pool));
  const left={};
  for(const [id,pool] of Object.entries(pools)){
    const actual=id==='second-wind'?s.sheets[k].wind:s.sheets[k].resources?.[id];
    const value=balances[id]??actual;
    assert(integer(value,0,pool.max)&&value<=pool.remaining&&
      (actual===undefined||value<=actual),'Invalid class balance');
    left[id]=value;
  }
  const initial={left,units,spent:{action:!!f.used,bonus:!!f.bonus},cursor:0};
  const scope={engine:'class-turn.1',build:fingerprint(build),initial,draws,cards,
    scene:fingerprint(s)};
  const cache=new Map();
  function menu(state){
    const out=[];
    const prefix=fingerprint([state.basis,state.entries]);
    for(const c of cards){
      if(state.spent[c.timing]||state.left[c.pool]<c.cost)continue;
      for(const kind of c.target){
        const spec={kind,range:c.range,sight:c.sight??false};
        const key=JSON.stringify(spec);
        if(!cache.has(key))cache.set(key,targets(s,spec));
        for(const t of cache.get(key)){
          const u=state.units[t.id];
          if(!u||u.hp<=0||u.dead||c.save&&!Number.isSafeInteger(u.saves?.[c.save]))continue;
          if(c.heal&&(u.noHealing||u.hp>=u.maxHp||c.formula?.add==='spent'&&c.cost>u.maxHp-u.hp))continue;
          if(c.temp&&c.temp<=(u.temp??0))continue;
          const offer='a'+fingerprint([prefix,k,c,t.id]);
          out.push({offer,c,t});
        }
      }
    }
    return out;
  }
  const j=journal(scope,()=>structuredClone(initial),(state,cmd)=>{
    fields(cmd,['actor','request','revision','offer']);
    assert.equal(cmd.actor,k);
    const option=menu(state).find(v=>v.offer===cmd.offer);
    assert(option,'Unavailable class action');
    const {c,t}=option,u=state.units[t.id];
    const draw=()=>draws[state.cursor++];
    const result={feature:c.id,actor:k,target:t.id,spent:c.cost,pool:c.pool};
    if(c.ref){
      const defense=structuredClone(u);
      if(c.save==='dex')defense.saves.dex+=t.cover;
      const direct=ua.resolve({...c.ref,level:sheet.level,intelligence:sheet.profile.scores.int},
        defense,draw,c.type?{type:c.type}:{});
      if(direct.save)result.save=direct.save;
      if(direct.roll)result.roll=direct.roll;
      if(direct.damage)result.damage=direct.damage;
      if(direct.healed!==undefined)result.healed=direct.healed;
      u.hp=direct.target.hp;
      if(direct.target.temp!==undefined){
        if(c.temp)result.temporaryGain=direct.target.temp-(u.temp??0);
        u.temp=direct.target.temp;
      }
    }else{
      const {sides,count}=c.formula;
      result.roll=count?rolls.dice(draw,sides,count,build.level):{values:[],sum:c.cost};
      result.healed=rolls.heal(u,result.roll.sum);
    }
    state.spent[c.timing]=true;
    state.left[c.pool]-=c.cost;
    return result;
  });
  function options(state){
    j.checkpoint(state);
    return menu(state).map(({offer,c,t})=>({offer,actor:k,feature:c.id,type:c.type??null,
      target:t.id,feet:t.feet,pool:c.pool,cost:c.cost,timing:c.timing}));
  }
  return Object.freeze({...j,options});
}
module.exports={plan,turn};
