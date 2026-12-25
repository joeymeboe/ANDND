'use strict';
// Desktop Mystic proposal v1 over the existing version 2 journal. One open
// instance belongs to one trusted stream. The owner serializes writes and
// retains the independent journal head. Clients never receive host state.
const {check,key,integer,fields,plain,fingerprint}=require('../rules-expansion/record.cjs');
const M=require('../character-build/mystic/index.cjs');
const runtime=require('./index.cjs'),learning=require('./n101-learning.cjs'),targets=require('./n101-targets.cjs');
const reader='mystic-proposal.1';
function open(config){
  const cfg=structuredClone(config);
  for(const ctx of Object.values(cfg.roster))learning.audit(ctx);
  for(const o of Object.values(cfg.offers))if(o.kind==='earned-step')learning.audit(o.context);
  const host=runtime.open(cfg),pending=new Map();
  function command(c,event=false){
    plain(c);fields(c,['actor','offer','revision','request']);
    check(key(c.offer)&&Object.hasOwn(cfg.offers,c.offer)&&key(c.request)&&
      key(c.actor)&&Object.hasOwn(event?cfg.units:cfg.roster,c.actor)&&integer(c.revision,0,511));
    return {actor:c.actor,offer:c.offer,revision:c.revision,request:c.request};
  }
  function issue(state,c,quote,subject){
    // Different histories can arrive at the same revision and balance.
    // Bind the exact prefix so an approval cannot cross those branches.
    const branch=fingerprint([state.basis,state.entries.slice(0,c.revision)]);
    // The authority retains subject keys. An approved action can be
    // confirmed by its token without publishing the underlying unit ID.
    if(cfg.observations===true||cfg.ascetic===true||cfg.blade===true||cfg.soulKnife===true||cfg.wuJen===true||cfg.talents===true||cfg.avatarPowers===true)subject={...subject,refs:subject.refs.map(ref=>
      ['hero','ally'].includes(ref)?ref:'subject-'+fingerprint([branch,c.actor,c.offer,ref]).slice(0,24))};
    const terms={reader,pin:M.revision,...c,id:quote.id,mode:quote.mode,timing:quote.timing,
      funding:quote.paid?'psi':'free',cost:quote.paid,before:quote.before,after:quote.after,
      recovery:quote.recovery,replacing:quote.replacing,subject,...(quote.school?{school:quote.school}:{}),...(quote.talent?{talent:quote.talent}:{}),...(quote.attunement?{attunement:quote.attunement}:{}),...(quote.knife?{knife:quote.knife}:{}),...(quote.nomad?{nomad:quote.nomad}:{}),...(quote.blade?{blade:quote.blade}:{}),...(quote.strike?{strike:quote.strike}:{})};
    return {...terms,token:fingerprint([branch,terms])};
  }
  function subject(q){
    const o=cfg.offers[q.offer];
    if(cfg.wuPowers===true&&o.kind==='grasp-answer')
      return targets.describe('grappled-by-this-grasp',[o.target]);
    if(cfg.wuPowers===true&&o.kind==='power'&&o.event!==true){
      if(o.mode==='cloud-steps'&&o.targetApproved===true)
        return targets.describe('space',['point-'+fingerprint(o.corner).slice(0,16)]);
      if(o.mode==='fire-form')return targets.describe('self',[q.actor]);
      if(o.mode==='water-breathing')return targets.describe('creatures',[q.actor,...o.targets]);
      if(require('./n194-area.cjs').modes.includes(o.mode))return o.targets.length?
        targets.describe('creatures',o.targets):targets.describe('space',['point-'+fingerprint(o.center??o.corner??o.direction).slice(0,16)]);
    }
    if(cfg.nomadPowers===true&&o.kind==='power'){
      if(o.mode==='step-from-sight')return targets.describe('creatures',[q.actor,...o.targets]);
      if(o.destination&&o.id==='nomadic-step'&&o.travelApproved===true)
        return targets.describe('space',['point-'+fingerprint(o.destination).slice(0,16)]);
    }
    if(cfg.immortalPowers===true&&o.kind==='power'&&o.mode==='focus'&&o.id==='psionic-weapon'&&o.targetApproved===true)
      return targets.describe('item',[o.target]);
    if(cfg.awakenedPowers===true&&o.kind==='power'&&o.targetApproved===true&&
      ['read-moods','psychic-redoubt','charming-presence','mind-storm'].includes(o.mode))return targets.describe('creatures',o.targets);
    if(cfg.avatarPowers===true){
      if(o.kind==='power'&&o.mode==='acid-spray'&&o.targetApproved===true)
        return targets.describe('creatures',o.targets);
      if(o.kind==='school-answer')return o.against?
        targets.describe('enemy',[o.against]):targets.describe('self',[q.actor]);
      if(o.kind==='power'&&o.targetApproved===true&&['soothing-presence','comforting-aura','incite-courage','incite-fury'].includes(o.mode)&&o.targets)return targets.describe('creatures',o.targets);
      if(o.kind==='power'&&o.mode==='command-to-strike')return targets.describe('creatures',[o.target,o.against]);
      if(o.kind==='power'&&['aura-of-victory','unsettling-aura','aura-of-bloodletting','aura-of-jubilation'].includes(o.mode))
        return targets.describe('self',[q.actor]);
    }
    if(cfg.exorcist===true&&o.kind==='spirit'&&o.targetApproved===true)
      return targets.describe(o.id==='exp-spirit-ward'?'ally':'fallen-creature',[o.target]);
    if(cfg.wuJen===true&&o.kind==='wu-jen-answer')return targets.describe('self',[q.actor]);
    if(cfg.soulKnife===true&&o.kind==='knife'){
      if(o.target!==undefined){
        check(o.targetApproved===true);
        return targets.describe('enemy',[o.target]);
      }
      return targets.describe('self',[q.actor]);
    }
    if(cfg.nomad===true&&o.kind==='nomad-answer')return targets.describe('self',[q.actor]);
    if(cfg.blade===true&&o.event!==true){
      if(o.kind==='blade-style')return targets.describe('self',[q.actor]);
      if(o.kind==='blade-attack'&&o.targetApproved===true)return targets.describe('enemies',o.targets);
    }
    if(cfg.ascetic===true&&o.kind==='ascetic-strike'&&o.event!==true&&o.targetApproved===true)
      return targets.describe('enemy',[o.target]);
    check(o.kind==='power'&&o.event!==true);
    const d=M.powers.disciplines.find(x=>x.id===o.id);
    const def=d?(o.mode==='focus'?d.focus:d.modes.find(x=>x.id===o.mode)):M.powers.talents.find(x=>x.id===o.id);
    const kind=def?.target?.kind;
    if(kind==='self')return targets.describe(kind,[q.actor]);
    if(kind==='space')return targets.describe(kind,o.cells.map(({position,visible},i)=>{
      check(visible===true);
      return 'point-'+i+'-'+fingerprint(position).slice(0,16);
    }));
    check(o.targetApproved===true);
    return targets.describe(kind,[o.target]);
  }
  function preview(state,input){
    const c=command(input),quote=host.quote(state,c),ref=subject(c);
    const view=issue(state,c,quote,ref);
    pending.set(c.actor,view.token);
    return view;
  }
  function response(input){
    plain(input);fields(input,['actor','offer','revision','request','token']);
    const {token,...rest}=input;
    check(typeof token==='string'&&/^[0-9a-f]{64}$/.test(token));
    return {cmd:command(rest),token};
  }
  function cancel(state,input){
    const {cmd:c,token}=response(input);
    check(pending.get(c.actor)===token&&issue(state,c,host.quote(state,c),subject(c)).token===token);
    pending.delete(c.actor);
    return state;
  }
  function confirm(state,input){
    const {cmd:c,token}=response(input);
    const prior=state.entries.find(e=>e.command.request===c.request);
    if(!prior){
      check(pending.get(c.actor)===token);
      const quote=host.quote(state,c);
      check(issue(state,c,quote,subject(c)).token===token);
    }
    // send verifies the complete receipt chain and enforces byte-identical
    // duplicate commands. An exact retry after restore needs no pending UI.
    const next=host.send(state,c);
    const receipt=next.entries[c.revision].result;
    check(issue(next,c,receipt.quote,subject(c)).token===token);
    if(!prior)pending.clear();
    return {state:next,receipt:structuredClone(receipt),replayed:!!prior};
  }
  function observe(state,input){
    const next=host.observe(state,command(input,true));
    if(next.revision!==state.revision)pending.clear();
    return next;
  }
  return Object.freeze({start:host.start,checkpoint:host.checkpoint,restore:host.restore,
    ...(host.perception?{perception:host.perception}:{}),
    ...(host.common?{common:host.common}:{}),
    ...(host.memories?{memories:host.memories}:{}),
    ...(host.strikes?{strikes:host.strikes}:{}),
    ...(host.arsenal?{arsenal:host.arsenal}:{}),
    ...(host.nomad?{nomad:host.nomad}:{}),
    ...(host.body?{body:host.body}:{}),
    ...(host.light?{light:host.light,grasp:host.grasp}:{}),
    ...(host.auras?{auras:host.auras}:{}),
    ...(host.talents?{talents:host.talents}:{}),
    preview,cancel,confirm,observe});
}
module.exports={reader,open};
