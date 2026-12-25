'use strict';
// Read-only host adapter. A preview is not a journal command. Always resolve
// against the current authenticated play, operation stamp and actor first.
const {createHash}=require('node:crypto');
const {isDeepStrictEqual:equal}=require('node:util');
const Access=require('../../dm-spell-funding.cjs');
const {ledger}=require('./knowledge-eligibility.cjs');
const {options}=require('../../spell-options.cjs');
const {describe}=require('../../spell-preview.cjs');
const encounter=require('../../spell-world/continuity.cjs');
const field=require('../../spell-world/field.cjs');
const arrivals=require('../../spell-world/arrivals.cjs');
const check=ok=>{if(!ok)throw Error('Spell preview unavailable.')};
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const ranks=rows=>[...new Set(rows.map(x=>x.rank))].sort((a,b)=>a-b);
const references=new Map();
// Counts include conditional, alias and held references. Never use as rights.
for(const group of require('../../dm-spell-grants.json').groups)
  for(const route of group.routes)for(const id of route.spells)
    references.set(id,(references.get(id)||0)+1);

function hostFor(s,actor){
  check(['hero','ally'].includes(actor)&&s.turn.active===actor&&
    Number.isSafeInteger(s.revision)&&s.revision>=0);
  const {revision,spellItems,spellAwards,awardsActive}=s;
  const {records,balances}=s.spellLedger;
  return {revision,spellItems,spellAwards,awardsActive,records,balances};
}
// No lookup into a creature's actual AC, saves, hidden conditions or roll.
// Only a separate, reviewed observation of this exact roll can refine odds.
function witness(fn,s,a,effect){
  if(!fn||a.targets.length!==1||effect.target?.area||effect.target?.repeat||
    (!effect.hit&&!effect.save))return null;
  const scope={actor:a.actor,revision:a.revision,stamp:s.sceneStamp,id:a.id,
    rank:a.rank,mode:a.mode,provider:a.provider,target:a.targets[0]};
  try{
    const proof=fn(s,Object.freeze(scope));
    if(proof?.reviewed!==true||!equal(proof.scope,scope))return null;
    const fact=proof.known;
    if(effect.hit?fact?.kind!=='attack'||!Number.isSafeInteger(fact.ac):
      fact?.kind!=='save'||proof.ability!==effect.save.ability||!Number.isSafeInteger(fact.modifier))return null;
    return fact;
  }catch{return null}
}
// The original House reader has no spellLedger. Authenticate its own
// creator sheets and current balances only inside the explicit view join.
// Missing ledger data must never select this mode implicitly.
function sheets(s,actor,library){
  const {Characters}=require('../../game-runtime.cjs');
  const {fromSheet}=require('../../spell-access.cjs');
  const h=s.roomHost??s.fieldHost;
  check(!s.spellLedger&&h.actor===actor&&h.clock===s.clock&&!h.pending&&
    ['hero','ally'].includes(actor)&&s.turn.active===actor&&
    (s.context==='room'?h.fight&&s.roomHost===h:s.context==='field'&&!h.fight&&s.fieldHost===h));
  for(const k of ['hero','ally']){
    const a=h.sheets[k],m=h.members[k],u=s.units[k];
    const {components,...profile}=s.casters[k];
    check(components&&a.id===k&&u.hp===a.hp&&a.hp>0&&m.status==='alive'&&!m.fallen&&!m.emerged&&
      u.place===m.place&&m.place===h.members[actor].place&&equal(fromSheet(library,Characters,a),profile));
  }
  return h;
}
function build(config,house){
  const {library,geometryFor,eligibleIds,plans,witnessFor}=config;
  check(typeof plans==='function'&&(!witnessFor||typeof witnessFor==='function'));
  const inventory=house?undefined:ledger(library,geometryFor,eligibleIds);
  const ids=new Set(eligibleIds);
  const selector=options({...config,inventory});
  function candidates(s){
    const actor=s.turn.active,g=geometryFor(s,actor);
    // Some geometry owners pin both the scene and a decision revision.
    // A matching scene alone cannot revive an earlier observation.
    if(g.stamp!==s.sceneStamp||g.mode!==s.context||
      g.revision!==undefined&&g.revision!==s.revision)return [];
    const seen=new Set(g.observers[actor].ids);
    return selector.candidates(s).filter(({choice:q})=>(house||ids.has(q.id))&&!q.ready&&
      !arrivals.route(q.id)&&!['misty-step','steel-wind-strike'].includes(q.id)&&
      q.targets.every(k=>seen.has(k)&&!s.units[k]?.hidden));
  }
  function inspect(s,actor,view,play){
    const h=house?sheets(s,actor,library):hostFor(s,actor);
    if(s.pending||s.interrupt||s.review||s.focusSave||s.counterReview||s.pendingFall||
      s.steelWind||s.turn.prompt||s.pendingContacts||s.travelPending||s.spellPath)return [];
    const battle=['board','room'].includes(s.context);
    check(battle?s.encounter&&!s.fieldHost:s.fieldHost&&!s.encounter);
    const quotes=new Map();
    function present(staged,plan,target){
      const {approval:a,parameters:effect}=plan;
      const {name,level}=library.lookup(a.id);
      check(a.actor===actor&&a.revision===s.revision&&(house||ids.has(a.id)));
      // Keep the reader's exact label and all payment/material warnings. Only
      // remove its fixed title, estimate and warning from the cost field.
      const label=selector.present(staged,plan,target);
      const prefix=name+' · '+target+' · ';
      const plain=describe({...effect,id:a.id})||
        (a.healing&&'Heal '+a.healing.min+'–'+a.healing.max+' HP');
      const concentration=a.replace!==null;
      const suffix=(plain?' · '+plain:'')+(concentration?' · Ends current concentration':'');
      check(label.startsWith(prefix)&&label.endsWith(suffix));
      const cost=label.slice(prefix.length,label.length-suffix.length);
      check(cost);
      const estimate=require('./overnight-access-outcomes.cjs').estimate(staged.casters[actor],a,effect,
        packet=>witness(witnessFor,s,a,packet));
      const row={id:a.id,name,level,rank:a.rank,mode:a.mode,action:plan.start.action,
        cost,target,estimate,label,concentration};
      if(!plan.debit.linked)quotes.set(label,{row,approval:a});
      return label;
    }
    // Use the real menu to check each quote, including its second approval,
    // current resources, components, timing, collisions and host alignment.
    const opts={...config,worldArrivals:false,inventory,candidates,present};
    const reader=battle?encounter.reader(opts):field.reader(opts);
    const page=view&&config.spellPages?(s.spellPage??0):undefined;
    const menu=reader.menu({state:s,revision:view?.revision??s.revision,page},play??'preview');
    if(view)check(!view.pending&&view.actor===actor&&view.stamp===menu.stamp&&equal(view.actions,menu.actions));
    const results=[];
    for(const action of menu.actions){
      if(action.verb!=='ability'||!quotes.has(action.label))continue;
      const cmd=menu.resolve(menu.stamp,action.id);
      if(cmd.kind!=='review'||!cmd.choice)continue;
      const {row,approval}=quotes.get(action.label);
      check(equal(cmd.ticket.approval,approval));
      if(view){
        results.push({button:action.id,...row});
        continue;
      }
      // Never fingerprint private approval facts or the mutable world.
      const key=hash(['preview-1',library.edition,actor,s.context,s.revision,
        s.sceneStamp,h.balances[actor].serial,menu.stamp,action.id,cmd.choice,row]);
      results.push({public:{key,...row},choice:cmd.choice,target:row.target});
    }
    return results;
  }
  if(house)return (s,view,play)=>{
    try{return inspect(s,view.actor,view,play)}catch{return []}
  };
  function available(s,actor){
    try{return inspect(s,actor)}catch{return []}
  }
  function preview(s,actor){return available(s,actor).map(x=>x.public)}
  function resolve(s,actor,key){
    check(typeof key==='string'&&/^[a-f0-9]{64}$/.test(key));
    const matches=available(s,actor).filter(x=>x.public.key===key);
    check(matches.length===1);
    const {choice,target}=matches[0];
    return {choice,target};
  }
  // Private diagnostics. A personally earned rank may be exhausted. Other
  // paid routes (including items) remain distinct from earned class spells.
  function audit(s,actor){
    const host=hostFor(s,actor),p=Access.restore(library,host,actor);
    const {components,...current}=s.casters[actor];
    check(components&&equal(p,current));
    const offered=inspect(s,actor);
    return [...ids].map(id=>{
      const {level,source}=library.lookup(id);
      const earned=p.grants.filter(x=>x.id===id);
      const funded=s.pending||s.interrupt?[]:Access.query(library,host,actor,id).routes;
      const quoted=offered.filter(x=>x.choice.id===id).map(x=>x.choice);
      return {id,level,source,references:references.get(id)||0,
        earnedRanks:ranks(earned),fundedRanks:ranks(funded),offeredRanks:ranks(quoted),
        routes:funded.map(({kind,rank,mode,provider})=>({kind,rank,mode,provider,
          quoted:quoted.some(q=>q.rank===rank&&q.mode===mode&&q.provider===provider)}))};
    });
  }
  return Object.freeze({preview,resolve,audit});
}
function create(config){return build(config,false)}
// Optional final adapter immediately before spell-reader.connect(). Bind only
// to the exact current page. No edits to menus, identity, commands or costs.
function join(config,{witnessFor}={}){
  const {options:o,play}=config;
  const projection=o.houseProjection;
  check(projection&&typeof projection.view==='function'&&typeof play==='string'&&
    !config.ledger&&!o.inventory&&!o.eligibleIds&&!o.worldArrivals);
  const inspect=build({...o,witnessFor},true);
  return {...config,options:{...o,houseProjection:{...projection,view(s,v){
    const out=projection.view(s,v);
    if(out.pending||!out.actions.some(x=>x.verb==='ability'))return out;
    const previews=inspect(s,out,play);
    return previews.length&&Buffer.byteLength(JSON.stringify({...out,previews}))<=192000?
      {...out,previews}:out;
  }}}};
}
module.exports=Object.freeze({create,join,funded:require('./overnight-access-funding.cjs').funded});
