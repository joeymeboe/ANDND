'use strict';
// Desktop fixture builder, never a grant source for a campaign. The caller
// owns context, award receipts, clock, raw roll tapes and current head.
const M=require('../character-build/mystic/index.cjs');
const {journal,check,fields,key,plain}=require('../rules-expansion/record.cjs');
const {isDeepStrictEqual:same}=require('node:util');
const powers=['psionic-restoration','psychic-assault','corrosive-metabolism','mastery-of-ice'];
const talents=['energy-beam','mind-thrust'];
const titles=Object.fromEntries([...M.powers.talents,...M.powers.disciplines].map(r=>[r.id,r.name]));
const select=(id,label,ids)=>({id,label,count:1,options:Object.fromEntries(ids.map(k=>[k,titles[k]??k]))});
function create(config){
  plain(config);
  const {order,actor,awards}=structuredClone(config);
  check(['clairvoyant','unbound'].includes(order)&&['hero','ally'].includes(actor)&&Array.isArray(awards));
  const first=M.sample(order,actor);
  const fixed=M.powers.orderById.get(order).fixed;
  function menu(s,input={}){
    plain(input);
    const level=s.history.length+1;
    if(level>5)return null;
    const f=M.sample(order,actor,s.history),p=f.picks;
    const prior=M.rebuild(f.context),taken=new Set([...fixed,...prior?.learning.disciplines??[],...prior?.learning.talents??[]]);
    const fields=[],picks={};
    function one(id,label,values){
      const ids=values.filter(k=>!taken.has(k));
      check(ids.length>0);
      fields.push(select(id,label,ids));
      const choice=ids.includes(input[id]?.[0])?input[id][0]:ids[0];
      picks[id]=[choice];taken.add(choice);
      return [choice];
    }
    if(level===1&&order==='clairvoyant')p.bonus=one('mystic-bonus','Bonus discipline',powers.slice(0,3));
    if(p.disciplines.length)p.disciplines=one('mystic-disciplines',level===1?'Starting discipline':'New discipline',
      level===1?powers.slice(0,3):powers);
    if(p.talents.length)p.talents=one('mystic-talents','Talent',talents);
    if(level===4){
      const scores={...prior.profile.scores};
      p.build.asi=['one','two'].map((suffix,i)=>{
        const key='growth-asi-'+suffix;
        const available=Object.keys(scores).filter(k=>scores[k]<20);
        fields.push(select(key,i?'Second point':'First point',available));
        const choice=available.includes(input[key]?.[0])?input[key][0]:available.includes('int')?'int':available[0];
        picks[key]=[choice];scores[choice]++;return choice;
      });
    }
    return {level,fields,picks,fixed:[...fixed],candidate:f};
  }
  const initial=()=>({history:[]});
  const book=journal({version:1,actor,order,awards,pin:M.revision,approved:first.context.approved},initial,(s,cmd)=>{
    fields(cmd,['request','actor','revision','picks']);
    const {level,candidate:f,picks}=menu(s,cmd.picks);
    check(actor===cmd.actor&&same(cmd.picks,picks));
    if(level>1){
      const award=awards[level-2];
      check(award?.source==='fixture'&&key(award.id));
      f.context.award=award;f.context.acquisition=award.id;
    }
    const r=M.bindings['mystic.preview']({row:{id:'mystic-'+order,parent:'mystic'},...f});
    check(r.eligible);
    s.history=r.grants[0].history;
    const sheet=M.rebuild({...f.context,history:s.history});
    return {actor,order,level,maxPsi:sheet.maxPsi,limit:sheet.limit,features:sheet.profile.features};
  });
  function context(s){
    book.checkpoint(s);check(s.history.length);
    const history=structuredClone(s.history),last=history.at(-1);
    return {...structuredClone(first.context),level:history.length,history,acquisition:last.acquisition,
      award:last.award,spent:history.slice(0,-1).map(h=>h.acquisition)};
  }
  return Object.freeze({...book,context,options(s,picks){
    book.checkpoint(s);
    const row=menu(s,picks);if(!row)return null;
    const {candidate,...view}=row;return view;
  }});
}
// Control IDs are for the encounter host to bind to fresh, verified offers.
// Do not expose the outcome tape, invent a redraw, or remove unknown cards.
function choices(s,actor){
  const u=s.units[actor];
  if(s.owner!==actor||!s.active||!u?.hp||u.incapacitated)return [];
  if(!Object.hasOwn(s,'omens'))return [];
  const {extraCards,find}=require('./n54-events.cjs');
  const supported=new Set([...extraCards,...['scroll','warrior','warden','oracle','slayer','moon','sun','wanderer'].map(id=>'exp-card-'+id)]);
  const out=[];
  if(s.bonus){
    if(s.omens>0)out.push({kind:'draw',pay:'omen',cost:1,timing:'bonus'});
    if(s.psi>=2&&!find(s,actor,'card-archwizard'))out.push({kind:'draw',pay:'psi',cost:2,timing:'bonus'});
  }
  const immediate=s.held?.next===s.revision;
  if(immediate)out.push({kind:'keep',timing:'free'});
  if(s.held&&supported.has(s.held.id)&&(s.bonus||immediate))
    out.push({kind:'play',card:s.held.id,timing:immediate?'free':'bonus'});
  const spells=require('./n61-card-spells.cjs');
  if(spells.current(s))return out.filter(c=>c.kind!=='play');
  if(s.held&&(s.bonus||immediate)){
    if(spells.names.includes(s.held.id)&&!s.buffs.length)
      out.push({kind:'play',card:s.held.id,timing:immediate?'free':'bonus',requires:'verified-card-focus'});
    if(s.held.id==='exp-card-reaper')out.push({kind:'play',card:s.held.id,timing:immediate?'free':'bonus'});
    if(s.held.id==='exp-card-coin'){
      const play=out.find(x=>x.kind==='play');play.redraw=false;
      out.push({...play,redraw:true});
    }
  }
  return out;
}
module.exports={create,choices};
