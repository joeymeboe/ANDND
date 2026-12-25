'use strict';
const A=require('./n184-avatar.cjs'),{X}=A;
const {check,key,integer,fields}=require('../rules-expansion/record.cjs');
const R=require('../spell-engine/rolls.cjs'),K=require('../spell-rulings/knowledge.cjs');
const {display}=require('./n149-perception.cjs'),{same}=require('./n147-footprint.cjs');
const mental=require('./n184-mental.cjs');
const readings=['assess-foe','read-moods','view-aura','forceful-query','exacting-query'];
const benefits=['precognitive-hunch','danger-sense','exp-introspection','psychic-redoubt'];
const assaults=['ego-whip','id-insinuation','distracting-haze','daze','hammer-of-inquisition',
  'distracting-figment','phantom-foe','exp-haunt'];
const focuses=['telepathic-contact','exp-phantasmal-mind','mantle-of-awe','precognition','psychic-inquisition','exp-mantle-of-insanity',
  'exp-psychic-distortion','exp-transcendent-form'];
const delirium=require('./n231-delirium.cjs');
const modes=[delirium.mode,...mental.modes,...readings,...benefits,...assaults,'psychic-parry'];
const senses=['charmed','frightened','prone','paralyzed','poisoned','incapacitated','blinded','deafened',
  'stunned','petrified','unconscious','exhaustion','grappled','restrained'];
const types=['acid','cold','fire','force','lightning','necrotic','poison','psychic','radiant','thunder',
  'bludgeoning','piercing','slashing'];
// Read one explicit permission for this revision. The receiver never sees
// the underlying dossier, subject key, rejected facts or an inferred truth.
function permission(ctx,s,k,t,m){
  const u=s.units[k];
  const room=ctx.layout.rooms.find(r=>r.id===u.place);
  const view=room.views.find(r=>r.actor===k&&r.revision===s.revision&&same(r.from,u.position)&&r.verified===true);
  const rows=(view?.readings??[]).filter(r=>r.subject===t&&r.mode===m&&r.actor===k&&r.revision===s.revision);
  check(rows.length===1&&rows[0].reviewed===true&&rows[0].permitted===true&&
    rows[0].at===s.clock&&rows[0].place===u.place&&X.seeing(s,ctx.P,k,t));
  return rows[0];
}
function line(ctx,s,k,t,m){
  const v=s.units[t],f=permission(ctx,s,k,t,m);
  if(m==='assess-foe'){
    check(f.defensesComplete===true&&integer(v.hp,1,v.maxHp));
    const list=(arr,allowed)=>{
      check(Array.isArray(arr)&&arr.every(n=>allowed.includes(n)));
      return arr.join(', ')||'none';
    };
    const conditions=[...new Set([...(v.conditionImmune??[]),...(v.conditionImmunities??[])])];
    check(!v.nonmagicalResist&&!s.seats[t]?.focus&&!X.rows(s,t).length);
    return 'HP '+v.hp+'. Immune '+list(v.immune,types)+'. Conditions immune '+list(conditions,senses)+
      '. Resistant '+list(v.resist,types)+'. Vulnerable '+list(v.vulnerable,types)+'.';
  }
  if(m==='read-moods'||m==='view-aura'){
    check(typeof f.emotion==='string'&&/^[A-Za-z]{1,30}$/.test(f.emotion)&&display(s,f,f.emotion));
    if(m==='read-moods')return f.emotion;
    check(typeof f.magicOrPsi==='boolean');
    return 'HP '+v.hp+'. '+f.emotion+'. Magic or psionics '+(f.magicOrPsi?'present.':'absent.');
  }
  check(f.truthVerified===true&&display(s,f,f.publicWords)&&display(s,f,f.question));
  if(m==='forceful-query'){
    check(['Yes','No'].includes(f.publicWords)&&f.binary===true&&f.hearsCaster===true&&f.seesCaster===true&&
      !v.deafened&&!v.blinded&&v.canSee!==false&&v.canHear!==false&&!s.units[k].silenced);
  }else{
    check(f.linkActive===true&&f.linkApproved===true&&
      !s.school.blocks.some(r=>r.owner===k&&r.target===t));
  }
  return f.publicWords;
}
function aura(ctx,s,k){
  const out=[];
  for(const r of s.school.rows)if(r.mode==='view-aura'&&r.owner===k&&X.active(s,k)){
    try{out.push(line(ctx,s,k,r.targets[0],r.mode))}catch{/* No current witnessed fact. */}
  }
  return out;
}
function prepare(ctx,s,o,p){
  const m=p.mode,k=o.actor,e=p.info.effect,focus=p.kind==='focus',spec=p.info.target;
  if(!(focus?focuses.includes(p.id):modes.includes(m)))return A.prepare(ctx,s,o,p);
  if(mental.modes.includes(m))return mental.prepare(ctx,s,o,p);
  const self=focus||spec.kind==='self',group=['read-moods','psychic-redoubt'].includes(m);
  const base=['verified','allowed','actor','kind','revision','id','mode','cost'];
  if(!self){
    base.push('targetApproved','visible','clear',group?'targets':'target');
    if(spec.range===undefined)base.push('rangeApproved');
  }
  if(m==='psychic-parry')base.push('trigger');
  fields(o,base,['event','replacing','recovery','recoveryAllowed','dice']);
  if(focus)check(s.seats[k].focus!==p.id);
  const ids=self?[k]:A.targets(ctx,s,o,m==='psychic-redoubt'?{...p,info:{...p.info,target:{...spec,max:64}}}:p,group);
  const t=ids[0],v=s.units[t],read=readings.includes(m),query=['forceful-query','exacting-query'].includes(m);
  if(m===delirium.mode)return delirium.prepare(ctx,s,o,p,t);
  const lines=read?ids.map(subject=>line(ctx,s,k,subject,m)):[];
  if(read)check(lines.every(words=>display(s,{},words)));
  const choice={count:ids.length};
  if(query){
    const f=permission(ctx,s,k,t,m);choice.question=f.question;
    check(X.active(s,t));
  }
  if(m==='psychic-parry'){
    const g=o.trigger;
    fields(g,['id','pending','actor','ability','dc','approved','revision']);
    check(g.actor===k&&g.revision===s.revision&&g.pending===true&&g.approved===true&&
      key(g.id)&&!s.school.parries.includes(g.id)&&integer(g.dc,1,100)&&e.abilities.includes(g.ability)&&X.available(s,k));
    choice.ability=g.ability;choice.bonus=e.saveBonus;
  }
  return {choice,run(draw){
    if(focus){s.seats[k].focus=p.id;return {focus:p.id}}
    if(m==='psychic-parry'){
      const g=o.trigger;s.school.parries.push(g.id);
      return {save:X.roll(s,k,{kind:'save',mod:s.units[k].saves[g.ability]+e.saveBonus,dc:g.dc},g.ability,ctx.P,draw)};
    }
    if(benefits.includes(m)){A.record(s,k,p,ids);return {affected:ids.length}}
    if(read&&!query){
      if(m==='view-aura')A.record(s,k,p,ids);
      else for(const words of lines)K.remember(s,k,words);
      return {readings:lines.length};
    }
    if(e.immuneIf&&X.immune(s,t,e.immuneIf))return {immune:true};
    const save=A.saving(ctx,s,k,t,e.save,draw),result={save};
    if(query){
      if(!save.passes)K.remember(s,k,lines[0]);
      else if(m==='exacting-query')s.school.blocks.push({owner:k,target:t});
      return result;
    }
    if(e.damage){
      const {sides,count,type}=e.damage;
      const max=m==='exp-haunt'&&(v.charmed===true||v.frightened===true||
        s.talentEffects?.some(x=>x.id==='mystic-charm'&&x.target===t));
      const roll=max?{values:[],sum:count*sides,maximized:true}:R.dice(draw,sides,count);
      Object.assign(result,{roll},X.harm(s,k,t,type,roll.sum,save.passes,draw,ctx.checkFocus));
    }
    if(!save.passes&&v.hp&&m!=='exp-haunt'&&!(e.condition&&X.immune(s,t,e.condition))){
      A.record(s,k,p,ids,{stat:e.save,dc:s.seats[k].dc});result.rider=m;
      if(m==='daze'){ctx.end(s,t);if(s.seats[t])s.seats[t].focus=null}
    }else if(p.concentration)ctx.end(s,k);
    return result;
  }};
}
function guard(s,o){
  A.guard(s,o);
  if(X.has(s,o.actor,delirium.mode))check(o.event===true&&['start','end','incapacity'].includes(o.kind));
  if(o.event!==true||['school-attack','damage'].includes(o.kind)){
    const targets=o.targets??[o.target];
    check(!X.rows(s,o.actor).some(r=>r.mode==='charming-presence'&&targets.includes(r.owner)));
  }
  if(o.event!==true||['nomad-step','school-attack','school-step'].includes(o.kind)){
    const k=o.actor;
    check(!X.has(s,k,'daze'));
    if(s.active===k&&!['school-step','nomad-step'].includes(o.kind)){
      for(const r of X.rows(s,k))if(r.serial<s.serial){
        if(r.mode==='ego-whip')check(false);
        if(r.mode==='id-insinuation')check(o.kind==='school-attack');
      }
    }
  }
}
function finish(ctx,s,o,result,draw){
  A.finish(ctx,s,o,result,draw);
  const k=o.actor;
  if(o.kind==='rest'&&o.rest==='long'&&o.complete)s.school.blocks=s.school.blocks.filter(r=>r.owner!==k);
  const hit=result.result?.damage??result.damage;
  const struck=o.target??(o.kind==='school-answer'?o.against:undefined);
  s.school.rows=s.school.rows.filter(r=>{
    const t=r.targets[0],a=s.seats[r.owner];
    if(r.mode==='daze'&&struck===t&&hit?.damage)return false;
    if(r.duration==='target-next-turn'&&o.kind==='end'&&t===k&&r.serial<s.serial)return false;
    if(r.mode!=='phantom-foe'||t!==k)return true;
    if(!s.units[t].hp){ctx.end(s,r.owner);return false}
    if(o.kind==='start'){
      const roll=R.dice(draw,8,r.cost-2);
      result.phantom={roll,...X.harm(s,r.owner,t,'psychic',roll.sum,false,draw,ctx.checkFocus)};
      if(!s.units[t].hp){ctx.end(s,r.owner);return false}
    }
    if(o.kind==='end'){
      result.phantomSave=A.saving(ctx,s,r.owner,t,r.stat,draw,r.dc);
      if(result.phantomSave.passes){ctx.end(s,r.owner);return false}
    }
    return a.concentration?.school===r.link;
  });
}
function witness(ctx,s,o,draw){
  if(o.kind==='school-contact')return mental.contact(ctx,s,o);
  if(o.kind==='school-incoming'){
    check(o.allowed===true&&o.ordinary===true&&o.trigger?.source===o.actor&&s.seats[o.target]);
    return mental.incoming(ctx,s,o.target,o.trigger,null)(draw);
  }
  if(o.kind==='school-initiative'){
    const k=o.actor;
    check(!s.active&&s.seats[k]&&X.active(s,k)&&o.ordinary===true&&o.allowed===true&&
      o.combatApproved===true&&key(o.encounter)&&!s.school.initiative.some(r=>r.actor===k&&r.encounter===o.encounter));
    const mod=ctx.learned(s,k).profile.mods.dex+(X.has(s,k,'danger-sense')?10:0);
    const roll=X.roll(s,k,{kind:'check',dc:1,mod,advantage:Number(X.focus(s,k)==='precognition')},'initiative',ctx.P,draw);
    s.school.initiative.push({actor:k,encounter:o.encounter});return {initiative:roll.total,roll};
  }
  if(o.kind==='school-truth'){
    check(o.allowed===true&&o.reviewed===true&&o.telepathic===true&&o.truthApproved===true&&
      X.focus(s,o.actor)==='psychic-inquisition'&&X.active(s,o.actor)&&typeof o.lie==='boolean'&&
      o.subject!==o.actor&&X.active(s,o.subject)&&o.addressedTo===o.actor);
    K.remember(s,o.actor,o.lie?'A telepathic lie.':'No telepathic lie.');return {observed:true};
  }
  return A.witness(ctx,s,o,draw);
}
module.exports={...A,focuses:[...A.focuses,...focuses],modes:[...A.modes,...modes],prepare,guard,finish,witness,aura};
