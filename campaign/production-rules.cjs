'use strict';
// One desktop boundary for reviewed checks. The game writer is responsible
// for authorizing the scenario, retaining its trusted head and applying costs.
const R=require('../game/dm-rules.js');
const {createModifiers}=require('./rules-expansion/modifiers.cjs');
const {session:grantSession}=require('./rules-expansion/grants.cjs');
const {check,fields,key,list,plain,fingerprint}=require('./rules-expansion/record.cjs');

function createRules(C){
  const legacy=createModifiers(C);
  const sheet=(actor,traits)=>R.fromCharacter(C,actor,traits);
  const fatigue=actor=>actor.cls==='pugilist'&&actor.fatigue?{exhaustion:actor.fatigue}:{};

  // Preserve old adjudication and reader arithmetic as independent checks.
  function compare(actor,request,faces,traits={}){
    plain(request);plain(faces);plain(traits);
    const {effects={},version,tool,helper,combat,...base}=request;
    const p=C.profile(actor);
    const result=R.resolve(sheet(actor,traits),request,faces);
    // Reconstruct inherent training from the selected profile independently.
    // R.resolve above has already required an exact trained tool or legal skill.
    const jack=p.jack&&base.kind!=='save'&&!tool&&!p.trained.includes(base.skill);
    const doubled=(p.cls==='rogue'||p.creator===2)&&p.expertise.includes(tool??base.skill);
    const before=legacy.resolve(actor,base,{...effects,...(jack?{jack:true}:{}),...(tool?{trainedTool:true}:{}),...(doubled&&tool?{toolId:tool}:{}),...(doubled?{expertise:true}:{})},
      Array.isArray(faces)?{faces}:faces);
    for(const name of ['kind','ability','skill','dc','modifier','mode','dice','autoFail','selected','total','success'])
      check(result[name]===before[name]);
    check(fingerprint(result.used)===fingerprint(before.used));
    return result;
  }
  function reader(actor,event,roll){
    plain(event);plain(roll);
    fields(roll,['id','actor','event','sides','value','add','success'],['second','chosen']);
    check(typeof roll.id==='string'&&roll.id.length>0&&roll.id.length<=128);
    check(Object.hasOwn(roll,'second')===Object.hasOwn(roll,'chosen'));
    check(event.on==='check'&&roll.actor===actor.id&&roll.event===event.id&&roll.sides===20);
    check(typeof event.id==='string'&&event.id.length>0);
    check(['Perception','Insight','Investigation','Survival','Stealth','Persuasion','Deception'].includes(event.skill));
    const request={kind:'skill',skill:event.skill,ability:R.skills[event.skill],dc:event.dc,effects:fatigue(actor)};
    const faces='second' in roll?[roll.value,roll.second]:[roll.value];
    const r=compare(actor,request,faces);
    check(r.modifier===roll.add&&r.selected===(Object.hasOwn(roll,'chosen')?roll.chosen:roll.value)&&r.success===roll.success);
    return r;
  }
  function tactical(actor,request,faces){
    check(request.kind==='save');
    const r=compare(actor,request,faces);
    check(C.profile(actor).saves[request.ability]===r.modifier);
    return r;
  }
  // Check party receipts from the active tactical controller. The board owns
  // scene geometry, damage after mitigation, triggers and the source command.
  // A caller passes a living actor immediately before the relevant check.
  function battle(actor,event,rolls){
    const required={initiative:[],concentration:['damage'],dex:['dc','cover','dodge'],medicine:[],knockdown:[]};
    plain(event);plain(rolls);
    check(typeof event.kind==='string'&&Object.hasOwn(required,event.kind));
    fields(event,['kind','command',...required[event.kind]]);
    check(Number.isSafeInteger(event.command)&&event.command>0);
    list(rolls,1,2);
    const faces=rolls.map(r=>{
      fields(r,['actorId','command','kind','sides','value']);
      check(r.actorId===actor.id&&r.command===event.command&&r.kind===event.kind&&r.sides===20);
      check(Number.isInteger(r.value)&&r.value>=1&&r.value<=20);
      return r.value;
    });
    const effects=fatigue(actor);
    if(event.kind==='initiative'){
      check(faces.length===(effects.exhaustion?2:1)&&!(effects.exhaustion>=6));
      // Initiative is a Dexterity check. Only the modifier is used for ordering.
      const a=sheet(actor),p=C.profile(actor);
      const modifier=R.preview(a,{kind:'ability',ability:'dex',dc:10}).modifier;
      check((p.creator===2?p.initiative:p.mods.dex)===modifier);
      const selected=Math.min(...faces);
      return {version:R.version,actor:a.id,kind:event.kind,modifier,selected,total:selected+modifier};
    }
    if(event.kind==='medicine')
      return compare(actor,{kind:'skill',ability:'wis',skill:'Medicine',dc:10,effects},faces);
    if(event.kind==='knockdown')
      return tactical(actor,{kind:'save',ability:'str',dc:13,effects},faces);
    if(event.kind==='concentration'){
      check(Number.isSafeInteger(event.damage)&&event.damage>0);
      return tactical(actor,{kind:'save',ability:'con',dc:Math.max(10,Math.floor(event.damage/2)),effects},faces);
    }
    check([0,2,5].includes(event.cover)&&typeof event.dodge==='boolean');
    if(event.dodge)effects.dodge=true;
    const r=tactical(actor,{kind:'save',ability:'dex',dc:event.dc,effects},faces);
    const total=r.total+event.cover;
    return {...r,cover:event.cover,modifier:r.modifier+event.cover,total,success:total>=event.dc};
  }
  function session(source){
    fields(source,['id','version','actors','decisions','grants'],['traits']);
    check(source.version===R.version&&key(source.id));
    list(source.actors,1,8);
    list(source.decisions,1,128);
    plain(source.decisions);
    const traits=source.traits??{};
    fields(traits,[],source.actors.map(a=>a.id));
    plain(traits);
    const actors=source.actors.map(a=>sheet(a,traits[a.id]));
    const roster=new Map(actors.map(a=>[a.id,a]));
    const decisions=source.decisions.map(d=>{
      fields(d,['id','actor','request','grants']);
      const {effects={},...spec}=d.request;
      if(Object.hasOwn(spec,'helper')){
        const helper=spec.helper;
        check(roster.has(helper.actor));
        spec.helper={...helper,actor:roster.get(helper.actor)};
      }
      return {id:d.id,actor:d.actor,grants:d.grants,check:spec,effects};
    });
    // Include the full selected pack definitions so even a same-ID edit
    // cannot resume a decision under changed source rules.
    const id='v'+fingerprint([source.id,R.version,source.actors.map(a=>a.custom??null)]);
    const api={
      preview:(a,q,effects)=>R.preview(a,{...q,effects}),
      resolve:(a,q,effects,roll)=>R.resolve(a,{...q,effects},roll)
    };
    const journal=grantSession({validate:a=>check(roster.has(a.id))},api,
      {id,actors,decisions,grants:source.grants});
    function verifyActions(state){
      const spent=new Set();
      function charge(costs){
        for(const cost of costs){
          const k=JSON.stringify([cost.actor,cost.id]);
          check(!spent.has(k));
          spent.add(k);
        }
      }
      for(const entry of state.entries)if(entry.result)charge(entry.result.costs);
      if(state.pending)charge(state.pending.plan.costs);
      return state;
    }
    return Object.freeze({
      start:journal.start,
      send:(state,cmd)=>verifyActions(journal.send(state,cmd)),
      checkpoint(state){
        const cp=journal.checkpoint(state);
        verifyActions(state);
        return cp;
      },
      restore:(text,head)=>verifyActions(journal.restore(text,head))
    });
  }
  const collective=(source,rounds)=>require('./production-rules-joint.cjs').collective(session,sheet,source,rounds);
  return Object.freeze({version:R.version,sheet,reader,tactical,battle,compare,session,collective});
}
module.exports={createRules};
