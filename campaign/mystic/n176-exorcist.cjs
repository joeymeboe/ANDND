'use strict';
const {check,key,integer,fields}=require('../rules-expansion/record.cjs');
const Dead=require('../spell-levels/3/speak-with-dead.cjs');
const {display}=require('./n149-perception.cjs');
const {distance}=require('../spell-world/geometry.cjs');
const {orders}=require('../character-build/mystic/expansion/index.cjs');
const features=orders.find(x=>x.id==='exorcist').features;
const grant=id=>features.find(x=>x.id==='exp-'+id);
const ward=grant('spirit-ward'),contact=grant('spirit-communion'),summon=grant('spirit-coercion');
function owner(sheet){
  const p=sheet?.profile;
  check(p?.order==='exorcist'&&p.actor===sheet.actor&&p.orderBenefits.actor===p.actor&&
    sheet.learning.origins.some(x=>x.via==='bonus'));
  return p;
}
// Author-only eligibility diagnostic. With no statistics/placement
// contract there is no successful summon, debit, turn or client choice.
function roster(sheet,owned,available,payment,remaining){
  const p=owner(sheet),b=p.orderBenefits;
  check(p.level>=summon.level&&integer(remaining,0,sheet.maxPsi)&&typeof available==='boolean'&&
    ['daily','psi'].includes(payment)&&Array.isArray(owned)&&owned.every(x=>key(x.id)&&x.controller===sheet.actor)&&
    new Set(owned.map(x=>x.id)).size===owned.length&&owned.length<b.spiritLimit);
  const cost=payment==='daily'?0:summon.paidCost;
  check(cost?remaining>=cost:available);
  return {limit:b.spiritLimit,freePerDay:b.freePerDay,cost,roles:b.spirits.map(x=>x.id),executable:false};
}
function applyWard(s,o){
  const k=o.target,w=s.seats[k]?.spiritWard;
  if(!w||s.units[k].immune?.includes(o.type))return 0;
  check(s.seats[w.caster]&&integer(w.reduction,1,100));
  delete s.seats[k].spiritWard;
  return Math.min(w.reduction,o.amount);
}
function rest(s,o){
  if(!o.complete)return;
  const a=s.seats[o.actor];
  delete a.wardUsed;
  if(o.rest==='long')for(const t of Object.values(s.seats))
    if(t.spiritWard?.caster===o.actor)delete t.spiritWard;
}
function spatial(s,o,placement,feet){
  const k=o.actor,t=o.target,u=s.units[k],v=s.units[t];
  check(key(t)&&k!==t&&v&&v.place===u.place&&o.targetApproved===true&&o.clear===true&&
    placement.footprint(s,k,feet)?.creatures.includes(t));
  return v;
}
function action(s,o,sheet,placement){
  const p=owner(sheet),k=o.actor,a=s.seats[k],u=s.units[k],id=o.id,protect=id===ward.id;
  check(k===sheet.actor&&s.active===k&&!s.pending&&o.allowed===true&&u.hp&&!u.dead&&!u.incapacitated&&
    (protect||id===contact.id)&&p.features.includes(id));
  const timing=protect?ward.timing:contact.timing;
  check(!a.used.includes(timing));
  const v=spatial(s,o,placement,10);
  if(protect){
    check(s.seats[o.target]&&v.hp&&!v.dead&&!a.wardUsed&&o.inReach===true&&distance(u.position,v.position)<=5&&
      !s.seats[o.target].spiritWard&&p.orderBenefits.ward.reduction>0&&
      !Object.values(s.seats).some(b=>b.spiritWard?.caster===k));
  }else check(p.level>=contact.level&&contact.spellIds.includes(Dead.id)&&v.dead&&v.hp===0&&v.hasMouth===true&&
    key(v.type)&&v.type!=='undead'&&integer(v.diedAt,0,s.clock)&&o.canCast===true&&o.visible===true&&
    !u.blinded&&u.canSee!==false&&key(o.instance)&&!Object.hasOwn(s.resolvedWorld??{},o.instance));
  const quote={actor:k,id,mode:id,timing,paid:0,before:a.psi,after:a.psi,recovery:false,replacing:null};
  return {quote,apply(){
    a.used.push(timing);
    if(protect){
      a.wardUsed=true;
      s.seats[o.target].spiritWard={caster:k,reduction:p.orderBenefits.ward.reduction};
      return {quote,result:{ward:p.orderBenefits.ward.reduction}};
    }
    const stamp='communion-'+s.revision;
    const next=Dead.apply({...s,sceneStamp:stamp},{actor:k,targets:[o.target],kind:'resolved',spell:Dead.id,
      rank:Dead.level,instance:o.instance,revision:s.revision,stamp},
      {stamp,actor:k,target:o.target,clear:true,feet:distance(u.position,v.position)});
    for(const f of ['resolvedWorld','corpseAttempts','conversations'])if(next[f])s[f]=next[f];
    return {quote,result:{attempted:true}};
  }};
}
function ask(s,o,sheet,placement,book){
  fields(o,['actor','target','allowed','kind','event','verified','revision','instance','option','targetApproved','clear','canAsk','canHear']);
  const p=owner(sheet),k=o.actor,u=s.units[k],row=s.conversations?.[o.instance],v=spatial(s,o,placement,10);
  check(p.features.includes(contact.id)&&u.hp&&!u.dead&&!u.incapacitated&&!u.deafened&&o.canAsk===true&&
    o.allowed===true&&o.canHear===true&&row?.actor===k&&row.target===o.target&&key(o.option)&&
    v.dead&&v.hasMouth&&Array.isArray(v.languages)&&!s.pending);
  const stamp='ask-'+s.revision,view={...s,sceneStamp:stamp,units:{...s.units,[k]:{...u,languages:p.training.languages}}};
  const next=Dead.ask(view,{actor:k,instance:o.instance,option:o.option,stamp,revision:s.revision},book,
    {actor:k,target:o.target,canAsk:true,stamp,hearers:[k]});
  for(const line of next.witnesses?.[k]??[])if(!(s.witnesses?.[k]??[]).includes(line))check(display(s,{privateName:v.privateName},line));
  if(next.witnesses)s.witnesses=next.witnesses;
  s.conversations=next.conversations;
  return {asked:true};
}
module.exports={action,ask,rest,applyWard,roster};
