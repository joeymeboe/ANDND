'use strict';
// Calibrated instance turns in an isolated scene. A ward or target-specific
// mitigation must be resolved by its owner before any actual HP can change.
const {journal,check,key,list,fields,plain,integer,wire,digest}=require('../rules-expansion/record.cjs');
const {rehearsal}=require('./interactions.cjs');
const R=require('../../game/dm-rules.js');
const PINS={
  cast:'c763de72a8cbd84ba88fb50f2889a1467cd784df364b852e35cd6dda3b027357',
  fields:'6351945ec7439bda9a289a5b8c19ffdf950f7a5e7563795961a7e9204fae7ff9',
  profiles:'8958fa24191fb997b162774525c59ea1f432b41c004060a6e503077efd5cd804',
  specials:'0406055783efd3b44b1fcf047bbf8c27bc1a545531b9b3717726a891303c7d6c'
};
function amount(plan,faces){
  list(faces,plan.number,plan.number);
  check(faces.every(v=>integer(v,1,plan.sides)));
  return faces.reduce((a,b)=>a+b,0);
}
function load(files){
  fields(files,Object.keys(PINS));
  const source={};
  for(const [name,pin] of Object.entries(PINS)){
    check(typeof files[name]==='string'&&files[name].length<8e6&&digest(files[name])===pin);
    source[name]=JSON.parse(files[name]);
  }
  check(source.specials.authority==='rehearsal-only'&&!source.specials.permissions.length);
  function open(raw){
    plain(raw);fields(raw,['id','party','members','events','releases']);
    const cfg=structuredClone(raw);
    list(cfg.party,1,8);list(cfg.members,1,8);list(cfg.events,0,32);list(cfg.releases,0,32);
    const named=new Set(),members=new Map(),party=new Map(),events=new Map(),releases=new Map();
    const groups=new Map();
    check(key(cfg.id));
    for(const a of cfg.party){
      check(key(a.id)&&!party.has(a.id));R.preview(a,{kind:'ability',ability:'dex',dc:10});party.set(a.id,a);
    }
    for(const q of cfg.members){
      fields(q,['id','profile','hp']);
      const t=source.profiles.profiles.find(p=>p.id===q.profile);
      const p=source.cast.profiles.find(p=>p.id===q.profile);
      check(p&&t&&key(q.id)&&!members.has(q.id)&&!party.has(q.id));
      check(t.id===p.id&&t.ac===p.ac&&t.hp===p.hp&&t.speed===p.speed&&t.binding===p.trait);
      check(integer(q.hp,0,t.hp));
      if(p.category==='individual'){check(!named.has(t.id));named.add(t.id);}
      else check(p.category==='template');
      const scores=source.fields.profiles.find(x=>x.owner===p.id);
      const dex=scores.scores.find(x=>x.ability==='dex').value;
      members.set(q.id,t);
      if(q.hp>0&&!groups.has(t.id))groups.set(t.id,R.mod(dex));
    }
    check(groups.size>0);
    for(const row of cfg.events){
      fields(row,['id','actor','source','trigger','evidence']);
      const t=members.get(row.source),p=party.get(row.actor);
      check(key(row.id)&&!events.has(row.id)&&p&&t?.effect&&row.trigger===t.effect.trigger);
      const policy=source.specials.cases.find(v=>v.source===t.id);
      check(policy?policy.decision===t.binding&&t.effect.check.kind==='save':t.effect.check.kind==='skill');
      const api=rehearsal({play:cfg.id,revision:source.profiles.revision,persons:[p],
        units:[{id:row.source,at:'scene',template:t}],
        visits:[{id:row.id,actor:p.id,at:'scene',source:row.source,case:null,
          evidence:row.evidence,witnesses:[row.source],transition:null}]});
      const pending=api.send(api.start(),{request:'offer',revision:0,actor:p.id,visit:row.id,verb:'prepare'});
      events.set(row.id,{row,t,p,policy:policy?.result,api,pending});
    }
    for(const grant of cfg.releases){
      fields(grant,['id','event','actor','source','cue']);
      const event=events.get(grant.event);
      check(event?.policy&&event.row.source===grant.source&&event.row.actor===grant.actor);
      const effect=event.policy;
      check(key(grant.id)&&!releases.has(grant.id));
      check(effect.kind==='lasting'?grant.cue===effect.until:
        effect.kind==='repeat'&&[effect.retry,effect.early].includes(grant.cue));
      releases.set(grant.id,grant);
    }
    const start=()=>({clock:0,round:0,index:0,order:[],pending:null,used:[],effects:[],amounts:[],rolls:[],
      actors:cfg.members.map(q=>({id:q.id,hp:q.hp,spent:0,used:false,initiative:null}))});
    const core=['request','revision','verb'];
    function current(s){return s.actors.find(x=>x.id===s.order[s.index]);}
    function effect(s,id){return s.effects.find(x=>x.event===id&&x.active);}
    const api=journal(['actor-specials.1',PINS,R.version,cfg],start,(s,c)=>{
      if(c.verb==='initiative'){
        fields(c,[...core,'faces']);
        check(!s.round);list(c.faces,groups.size,groups.size);
        const totals=new Map();
        let i=0;
        for(const [group,modifier] of groups){
          const face=c.faces[i++];
          check(integer(face,1,20));totals.set(group,face+modifier);
        }
        const active=s.actors.filter(m=>m.hp);
        for(const m of active)m.initiative=totals.get(members.get(m.id).id);
        // Stable host seat order breaks equal initiative in this fixture.
        s.order=active.sort((a,b)=>b.initiative-a.initiative).map(m=>m.id);
        s.round=1;
        return null;
      }
      check(s.round>0);
      if(s.pending){
        const {id,owner,proposal,kind}=s.pending;
        const command=[...core,'owner','proposal'];
        check(c.owner===owner&&c.proposal===proposal);
        if(c.verb==='cancel'){fields(c,command);s.pending=null;return null;}
        check(c.verb==='confirm');
        fields(c,[...command,'faces']);
        const release=kind==='release'?releases.get(id):null;
        const ev=events.get(release?.event??id);
        const {row,t,p,policy,api:writer,pending}=ev;
        s.pending=null;s.used.push(kind+'/'+id);
        if(release){
          const active=effect(s,row.id);
          check(active);
          if(policy.kind==='lasting'){
            const total=amount(policy.aftermath,c.faces);
            check(t.id===policy.aftermath.recipient);
            s.amounts.push({event:row.id,recipient:row.source,total,applied:false});
          }else if(release.cue===policy.retry){
            const result=R.resolve(p,t.effect.check,c.faces);
            s.rolls.push({event:row.id,total:result.total,success:result.success});
            if(!result.success)return {ended:false};
          }else list(c.faces,0,0);
          active.active=false;active.ended=s.clock;
          return {ended:true};
        }
        fields(c.faces,['check','amount']);
        const resolved=writer.send(pending,{actor:p.id,visit:id,revision:1,request:'finish',verb:'resolve',faces:c.faces.check});
        const verdict=resolved.entries.at(-1).result;
        current(s).used=true;
        s.rolls.push({event:id,total:verdict.total,success:verdict.success});
        const spec=policy?.kind==='fraction'?policy.formula:null;
        if(spec){
          const total=amount(spec,c.faces.amount);
          const divisor=verdict.success?spec.passDivisor:spec.failDivisor;
          s.amounts.push({event:id,recipient:p.id,total:Math.floor(total/divisor),applied:false});
        }else{
          list(c.faces.amount,0,0);
          if(policy&&!verdict.success)s.effects.push({event:id,source:row.source,recipient:p.id,active:true,
            condition:policy.condition,statuses:policy.statuses??[policy.condition],
            end:policy.kind==='repeat'?s.clock+policy.duration:null,ended:null});
        }
        return verdict;
      }
      if(c.verb==='elapsed'){
        fields(c,[...core,'seconds']);
        check(integer(c.seconds,1,1e8));
        s.clock+=c.seconds;
        for(const item of s.effects){
          if(item.active&&item.end!==null&&s.clock>=item.end){item.active=false;item.ended=item.end;}
        }
        return null;
      }
      if(c.verb==='release'){
        fields(c,[...core,'id','owner']);
        const r=releases.get(c.id);
        check(r&&c.owner===r.actor&&effect(s,r.event)&&!s.used.includes('release/'+c.id)&&s.revision<511);
        s.pending={kind:c.verb,id:c.id,owner:c.owner,proposal:c.request};
        return null;
      }
      const actor=current(s);
      check(actor?.hp&&c.owner===actor.id);
      if(c.verb==='move'){
        fields(c,[...core,'owner','feet']);
        check(integer(c.feet,1,members.get(actor.id).speed-actor.spent));actor.spent+=c.feet;
      }else if(c.verb==='end'){
        fields(c,[...core,'owner']);
        s.index=(s.index+1)%s.order.length;
        if(!s.index)s.round++;
        const next=current(s);next.used=false;next.spent=0;
      }else{
        fields(c,[...core,'owner','id']);
        const ev=events.get(c.id);
        check(c.verb==='offer'&&ev?.row.source===actor.id&&!actor.used&&!s.used.includes('offer/'+c.id)&&s.revision<511);
        check(!s.effects.some(x=>x.active&&x.recipient===ev.row.actor&&x.condition===ev.policy?.condition));
        s.pending={kind:c.verb,id:c.id,owner:c.owner,proposal:c.request};
      }
      return null;
    });
    return api;
  }
  return Object.freeze({open});
}
module.exports=Object.freeze({load});
