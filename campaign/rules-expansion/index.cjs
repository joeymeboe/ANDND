'use strict';
// Host-only 2014 d20 checks. Uses the game's validated totals exactly once.
// No random source, dialogue, state writes, attack rolls or effect application.
const { createHash } = require('node:crypto');

function requireValue(ok) {
  if (!ok) throw new Error('Unsupported check or inconsistent history.');
}
const integer=(value,min,max)=>Number.isSafeInteger(value)&&value>=min&&value<=max&&!Object.is(value,-0);
const id=value=>typeof value==='string' && /^[a-z][a-z0-9_-]{0,63}$/.test(value);
function fields(obj,required,optional=[]){
  requireValue(obj && typeof obj==='object' && !Array.isArray(obj) &&
    (Object.getPrototypeOf(obj)===Object.prototype || Object.getPrototypeOf(obj)===null));
  const keys=Reflect.ownKeys(obj);
  requireValue(keys.every(k=>{
    const d=Object.getOwnPropertyDescriptor(obj,k);
    return d.enumerable && Object.hasOwn(d,'value') && (required.includes(k)||optional.includes(k));
  }) && required.every(k=>Object.hasOwn(obj,k)));
}
function list(v,min,max){
  requireValue(Array.isArray(v) && integer(v.length,min,max) && Reflect.ownKeys(v).length===v.length+1);
  for(let i=0;i<v.length;i++){
    const d=Object.getOwnPropertyDescriptor(v,i);
    requireValue(d?.enumerable && Object.hasOwn(d,'value'));
  }
}
function validateCheck(spec){
  fields(spec,['kind','ability','dc'],['skill','advantage','disadvantage']);
  requireValue(['ability','skill','passive','save'].includes(spec.kind));
  requireValue(['str','dex','con','int','wis','cha'].includes(spec.ability));
  requireValue(integer(spec.dc,1,30));
  const skill=Object.hasOwn(spec,'skill');
  requireValue(spec.kind==='passive'||(spec.kind==='skill')===skill);
  if(skill) requireValue(typeof spec.skill==='string' && spec.skill.length<=24);
  for(const key of ['advantage','disadvantage'])
    if(Object.hasOwn(spec,key)) requireValue(integer(spec[key],0,20));
}

function createRules(C){
  function preview(actor,spec){
    validateCheck(spec);
    const p=C.profile(actor);
    requireValue(actor.hp>0); // This slice cannot resolve unconsciousness or death saves.
    const {kind,ability,dc}=spec;
    const skill=Object.hasOwn(spec,'skill')?spec.skill:null;
    if(skill!==null)requireValue(Object.hasOwn(C.skillAbilities,skill)&&C.skillAbilities[skill]===ability);
    const modifier=skill!==null?p.skills[skill]:kind==='save'?p.saves[ability]:p.mods[ability];
    requireValue(Number.isSafeInteger(modifier));
    // Only the old fighter presets imply chain mail.
    const armor=skill==='Stealth'&&(p.creator===2?p.stealthDisadvantage:p.cls==='fighter');
    const plus=Object.hasOwn(spec,'advantage')&&spec.advantage>0;
    const minus=armor||(Object.hasOwn(spec,'disadvantage')&&spec.disadvantage>0);
    const mode=plus===minus?'normal':plus?'advantage':'disadvantage';
    return {kind,ability,skill,dc,modifier,mode,dice:kind==='passive'?0:mode==='normal'?1:2};
  }
  function resolve(actor,spec,faces){
    const plan=preview(actor,spec);
    list(faces,plan.dice,plan.dice);
    requireValue(faces.every(d=>integer(d,1,20)));
    const selected=!plan.dice?null:plan.mode==='advantage'?Math.max(...faces):Math.min(...faces);
    const passive=10+(plan.mode==='normal'?0:plan.mode==='advantage'?5:-5);
    const total=(selected??passive)+plan.modifier;
    return {...plan,selected,total,success:total>=plan.dc};
  }
  return Object.freeze({preview,resolve,session:scope=>makeSession(C,scope,preview,resolve)});
}

// The host binds one immutable revision of the complete scenario and keeps a
// separate trusted head for each play. A hash alone is not authentication.
const wire=JSON.stringify;
const hash=value=>createHash('sha256').update(wire(value)).digest('hex');
function makeSession(C,scope,preview,resolve){
  fields(scope,['id','actors','decisions']);
  requireValue(id(scope.id));
  list(scope.actors,1,8);
  list(scope.decisions,1,128);
  const actors=new Map(),decisions=new Map();
  for(const original of scope.actors){
    const a=structuredClone(original);
    C.validate(a);
    requireValue(id(a.id)&&!actors.has(a.id));
    actors.set(a.id,a);
  }
  for(const d of scope.decisions){
    fields(d,['id','check']);
    requireValue(id(d.id)&&!decisions.has(d.id));
    for(const a of actors.values())preview(a,d.check);
    decisions.set(d.id,structuredClone(d.check));
  }
  const basis=hash(['andnd.check.1',scope.id,[...actors],[...decisions]]);
  const start=()=>({format:1,basis,revision:0,entries:[],pending:null});
  function normalize(cmd){
    const common=['request','revision','verb','actor','decision'];
    fields(cmd,common,['faces']);
    requireValue(['prepare','cancel','confirm'].includes(cmd.verb)&&
      Object.hasOwn(cmd,'faces')===(cmd.verb==='confirm'));
    const {request,revision,verb,actor,decision}=cmd;
    requireValue(id(request)&&integer(revision,0,511)&&actors.has(actor)&&decisions.has(decision));
    const out={request,revision,verb,actor,decision};
    if(verb==='confirm'){
      list(cmd.faces,0,2);
      requireValue(cmd.faces.every(d=>integer(d,1,20)));
      out.faces=cmd.faces.slice();
    }
    return out;
  }
  // All changes are made to a reconstruction. Client-authored outcomes,
  // revision counters and pending previews must agree with recomputation.
  function perform(state,cmd){
    const old=state.entries.find(e=>e.command.request===cmd.request);
    if(old){
      requireValue(wire(old.command)===wire(cmd));
      return;
    }
    const {actor,decision,verb}=cmd;
    requireValue(cmd.revision===state.revision&&state.revision<512);
    const check=decisions.get(decision),a=actors.get(actor);
    let result=null;
    if(verb==='prepare'){
      requireValue(!state.pending&&!state.entries.some(e=>e.result&&e.command.decision===decision));
      state.pending={actor,decision,plan:preview(a,check)};
    }else{
      requireValue(state.pending?.actor===actor&&state.pending.decision===decision);
      if(verb==='confirm') result=resolve(a,check,cmd.faces);
      state.pending=null;
    }
    state.entries.push({command:cmd,result});
    state.revision++;
  }
  function rebuild(input){
    fields(input,['format','basis','revision','entries','pending']);
    requireValue(input.format===1&&input.basis===basis&&integer(input.revision,0,512));
    list(input.entries,input.revision,input.revision);
    const out=start();
    for(const e of input.entries){
      fields(e,['command','result']);
      perform(out,normalize(e.command));
    }
    requireValue(wire(input)===wire(out));
    return out;
  }
  function send(state,command){
    const out=rebuild(state);
    perform(out,normalize(command));
    return out;
  }
  function checkpoint(state){
    const clean=rebuild(state);
    return {text:wire(clean),head:hash(clean)};
  }
  function restore(text,expectedHead){
    requireValue(typeof text==='string'&&text.length<=524288);
    let parsed;
    try{parsed=JSON.parse(text);}catch{requireValue(false);}
    const clean=rebuild(parsed);
    requireValue(wire(clean)===text&&hash(clean)===expectedHead);
    return clean;
  }
  return Object.freeze({start,send,checkpoint,restore});
}
module.exports={createRules};
