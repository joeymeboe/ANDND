'use strict';
// PHB 2014 pp. 53–55, 75, 90, 98, 100 and 106–108. Only the host owns the
// earned policy and history. The command contains at most one level step.
const L=require('./dm-spell-lists.cjs'),K=require('./spell-known.cjs'),A=require('./spell-access.cjs');
const Training=require('./dm-spell-training.cjs');
const check=(v,msg)=>{if(!v)throw Error('Spell history: '+msg)};
const arcane={fighter:'eldritch-knight',rogue:'arcane-trickster'};
const valid=(q,fields)=>check(q&&Object.getPrototypeOf(q)===Object.prototype&&
  Object.keys(q).every(k=>fields.includes(k)),'invalid command');
function start(lib,host,training,background){
  const {cls,actor,level,subclass=null,books=[]}=host;
  L.lists(lib,host);
  if(arcane[cls])check(subclass==='subclass-phb-'+cls+'-'+arcane[cls],'school path');
  const header=K.start(lib,{cls,actor,subclass:arcane[cls]??subclass});
  return {header,cls,actor,level,subclass,books,slots:[],cantrips:[],secrets:[],arcanum:{},n:0,
    training:Training.grants(host,training),background};
}
// TCE pp. 66, 68. Preserve the original source and rank when a bonus
// spell is replaced. A subclass swap never consumes the ordinary swap.
function bonusHistory(lib,state,level){
  // XGE p. 50. The affinity spell stays a separate known entry even after
  // replacing it. It shares the ordinary once-per-level swap allowance.
  if(state.subclass==='subclass-xge-sorcerer-divine-soul'){
    const path=L.get(state.subclass).routes.filter(t=>t.option===state.affinity);
    const origin=path.find(t=>t.access==='known').spells[0];
    const rows=(state.featureSlots??[{origin,earned:1,rank:1,id:origin}]).map(x=>({...x}));
    const known=new Set([...state.slots,...rows].map(x=>x.id));
    const choices=path.filter(t=>t.access==='expanded-choice'&&t.min<=level).flatMap(t=>t.spells).filter(id=>{
      const r=lib.lookup(id);
      return !known.has(id)&&r.level>0&&r.classes.includes('cleric')&&!r.tags.includes('restricted')&&
        L.hasSource(r,state.books);
    });
    return {rows,replace:level===1?[]:[{from:rows[0].id,choices}]};
  }
  const paths={
    'subclass-tce-sorcerer-aberrant-mind':['aberrant-mind','divination','enchantment'],
    'subclass-tce-sorcerer-clockwork-soul':['clockwork-soul','abjuration','transmutation']
  };
  if(!Object.hasOwn(paths,state.subclass))return null;
  const [name,...schools]=paths[state.subclass],granted=L.get(state.subclass);
  const rules=L.get('sorcerer-swap-'+name);
  const rows=(state.featureSlots??[]).map(x=>({...x}));
  for(const t of granted.routes.filter(t=>t.min===level))
    for(const id of t.spells)rows.push({origin:id,earned:level,rank:lib.lookup(id).level,id});
  const known=new Set([...state.slots,...rows].map(x=>x.id).concat(state.cantrips));
  // No replacement at character creation. First-level timing is disputed.
  const replace=level===1?[]:rows.map(({id:from,rank})=>{
    const t=rules.routes.find(t=>t.rank===rank&&t.min<=level);
    check(t,'missing replacement list');
    const choices=t.spells.filter(id=>{
      const r=lib.lookup(id);
      return !known.has(id)&&r.level===rank&&schools.includes(r.school)&&
        r.classes.some(cls=>['sorcerer','wizard','warlock'].includes(cls))&&
        !r.tags.includes('restricted')&&L.hasSource(r,state.books);
    });
    return {from,rank,choices};
  });
  return {rows,replace};
}
function plan(lib,host,state){
  const level=state.n+1,{cls,subclass,books}=state;
  check(level<=host.level,'unearned level');
  const h={...host,level};
  // A guild or college may expand a particular actor's class list at
  // this step. It does not add a known slot, a Secret or a free grant.
  const list=L.lists(lib,h),view=state.background===undefined?L.view(lib,h):
    require('./dm-spell-background.cjs').view(lib,h,state.background);
  const p=K.plan(view,state.header,{level:state.n,slots:state.slots,cantrips:state.cantrips});
  const history=bonusHistory(lib,{...state,affinity:h.choice},level);
  const bonus=history?history.rows.filter(x=>x.rank).map(x=>x.id).sort():list.bonus;
  const auto=history?history.rows.filter(x=>!x.rank).map(x=>x.id).sort():list.cantrips;
  const known=[...state.slots.map(x=>x.id),...state.cantrips,...state.secrets.map(x=>x.id),
    ...Object.values(state.arcanum),...auto,...bonus];
  const newIds=ids=>ids.filter(id=>!known.includes(id));
  const path=cls==='bard'?(level===6&&subclass==='subclass-phb-bard-lore'?subclass:'class-phb-bard'):null;
  const route=path&&L.get(path).routes.find(t=>t.min===level);
  const picks=route?route.spells.filter(id=>{
    const row=lib.lookup(id);
    return !row.tags.includes('restricted')&&row.classes.length&&row.level<=p.maxLearnedRank&&
      L.hasSource(row,books);
  }):[];
  const arcanum=cls==='warlock'&&[11,13].includes(level)?(level+1)/2:null;
  return {level,cantripCount:p.cantripCount,cantripOptions:newIds(p.cantripOptions),auto:p.auto,bonus,bonusCantrips:auto,
    ...(state.training.includes(level)?{training:Training.routes(lib,h,state.cantrips,state.arcanum,known,state.background)}:{}),
    ...(history?{featureSlots:history.rows,replaceBonus:history.replace}:{}),
    newCount:p.newCount,free:p.free,school:newIds(p.school),any:newIds(p.any),
    replace:p.replace.map(t=>({...t,choices:newIds(t.choices)})),
    secrets:route?{path,count:route.count,options:newIds(picks)}:null,
    replaceSecrets:state.secrets.filter(t=>lib.lookup(t.id).level>0).map(t=>({from:t.id,choices:newIds(p.any)})),
    arcanum:arcanum?{rank:arcanum,options:newIds(list.options.filter(id=>{
      const row=lib.lookup(id);return row.level===arcanum&&row.classes.includes('warlock');
    }))}:null,known:p.known,reserved:p.reserved,maxLearnedRank:p.maxLearnedRank};
}
function accept(lib,host,s,step){
  valid(step,['level','cantrips','learn','swap','freeId','secrets','swapSecret','arcanum','swapBonus','training']);
  const p=plan(lib,host,s),{secrets=[],swapSecret,arcanum,swapBonus,training,...ordinary}=step;
  if(Object.hasOwn(step,'swapBonus')){
    valid(swapBonus,['from','to']);
    const {from,to}=swapBonus;
    check(p.replaceBonus?.some(t=>t.from===from&&t.choices.includes(to)),'bonus replacement');
    const slot=p.featureSlots.find(t=>t.id===from);
    slot.id=to;
    if(s.subclass==='subclass-xge-sorcerer-divine-soul'){
      check(!Object.hasOwn(step,'swap'),'ordinary swap already spent');
      slot.rank=lib.lookup(to).level;
    }
    const ids=slot.rank?p.bonus:p.bonusCantrips;
    ids[ids.indexOf(from)]=to;
    ids.sort();
  }
  const current={level:s.n,slots:s.slots,cantrips:s.cantrips};
  check(Array.isArray(secrets)&&secrets.length===(p.secrets?.count??0),'secret count');
  const selected=s.secrets.map(x=>({...x})),pact={...s.arcanum};
  if(Object.hasOwn(step,'swapSecret')){
    valid(swapSecret,['from','to']);
    check(!Object.hasOwn(step,'swap')&&p.replaceSecrets.some(t=>t.from===swapSecret.from&&
      t.choices.includes(swapSecret.to)),'secrets replacement');
    selected.find(t=>t.id===swapSecret.from).id=swapSecret.to;
  }
  for(const id of secrets){
    check(p.secrets.options.includes(id),'unearned secret');
    selected.push({id,earned:p.level,origin:p.secrets.path});
  }
  if(p.arcanum){
    check(p.arcanum.options.includes(arcanum),'unearned arcanum');
    pact[p.arcanum.rank]=arcanum;
  }else check(!Object.hasOwn(step,'arcanum'),'unexpected arcanum');
  const learned=K.apply(current,p,ordinary);
  if(Object.hasOwn(step,'training')){
    const rank=Training.choose(p.training,training);
    if(rank)pact[rank]=training.to;
    else learned.cantrips[learned.cantrips.indexOf(training.from)]=training.to;
  }
  const combined=[...learned.cantrips,...learned.slots.map(x=>x.id),...p.bonus,...p.bonusCantrips,
    ...selected.map(x=>x.id),...Object.values(pact)];
  check(new Set(combined).size===combined.length,'duplicate selection');
  check(selected.filter(t=>t.origin==='class-phb-bard').length===p.reserved,'secret capacity');
  return {...s,...learned,n:p.level,secrets:selected,arcanum:pact,bonus:p.bonus,bonusCantrips:p.bonusCantrips,
    ...(p.featureSlots?{featureSlots:p.featureSlots}:{})};
}
function rebuild(lib,host,steps,training,background){
  check(Array.isArray(steps)&&steps.length<=host.level,'step count');
  let state=start(lib,host,training,background);
  for(const step of steps)state=accept(lib,host,state,step);
  return state;
}
function options(lib,host,steps,training,background){return plan(lib,host,rebuild(lib,host,steps,training,background))}
function advance(lib,host,steps,step,training,background){
  accept(lib,host,rebuild(lib,host,steps,training,background),step);
  return structuredClone([...steps,step]);
}
function replay(lib,host,steps,mods,spent={},training,background){
  const s=rebuild(lib,host,steps,training,background);
  check(s.n===host.level,'missing levels');
  const all=[...s.slots.map(x=>x.id),...s.bonus,...s.bonusCantrips,...s.cantrips,...s.secrets.map(x=>x.id)];
  const learned=all.filter(id=>lib.lookup(id).level);
  const cantrips=all.filter(id=>!lib.lookup(id).level);
  const rituals=s.cls==='bard'?learned.filter(id=>lib.lookup(id).tags.includes('ritual')):[];
  const caster=A.derive(lib,{actor:s.actor,cls:s.cls,level:s.n,subclass:s.header.subclass,learned,cantrips,
    arcanum:s.arcanum,mods,rituals},spent);
  return {edition:lib.edition,revision:L.digest,caster,slots:s.slots,secrets:s.secrets,arcanum:s.arcanum,
    ...(s.featureSlots?{featureSlots:s.featureSlots}:{})};
}
module.exports=Object.freeze({options,advance,replay});
