'use strict';
// PHB (2014) pp. 80–81 and 107–111. XGE pp. 56–57 and TCE pp. 71–72.
// A trusted class owner supplies current choices and the shared ki balance.
// No level awards, auto-picks, new items, rest permissions or player data.
const {isDeepStrictEqual:equal}=require('node:util');
const L=require('./dm-spell-lists.cjs'),Access=require('./spell-access.cjs');
const need=(v,t)=>{if(!v)throw Error('Class feature: '+t)};
const integer=(v,lo,hi)=>Number.isSafeInteger(v)&&v>=lo&&v<=hi;
const seats=['hero','ally'];
const self=new Set(['mist-stance','ride-the-wind','eternal-mountain-defense','armor-of-shadows',
  'ascendant-step','fiendish-vigor','otherworldly-leap','tricksters-escape']);
const exempt=new Set(['armor-of-shadows','ascendant-step','fiendish-vigor','misty-visions','otherworldly-leap',
  'chains-of-carceri','far-scribe']);
const invocationLimit=l=>l<2?0:l<5?2:l<7?3:l<9?4:l<12?5:l<15?6:l<18?7:8;
const elementalLimit=l=>l<3?0:l<6?1:l<11?2:l<17?3:4;
const kiLimit=l=>l<5?2:l<9?3:l<13?4:l<17?5:6;
const shadow='subclass-phb-monk-shadow';
const token=v=>typeof v==='string'&&/^[a-z][a-z0-9-]{0,64}$/.test(v);
const label=g=>g.id.replace(/^optionalfeature-(phb|xge|tce)-/,'');
function inspect(p,record){
  const {policy:h,edition,revision,features:f,mods}=record;
  const {cls,actor,level}=p;
  need(seats.includes(actor)&&h.actor===actor&&f.actor===actor&&cls===h.cls&&level===h.level&&
    p.characterLevel===level&&edition===p.edition&&revision===L.digest&&f.verified===true,'authority');
  const monk=cls==='monk',stat=monk?'wis':'cha';
  need((monk||cls==='warlock')&&integer(mods[stat],-5,10)&&Array.isArray(f.learned),'class');
  const ids=new Set();
  const records=f.learned.map(t=>{
    const g=L.get(t.group),first=g.routes[0];
    need(!ids.has(g.id)&&g.class===cls&&integer(t.since,first.min,level)&&
      (g.source==='phb'||h.books?.includes(g.source)),'grant');
    ids.add(g.id);
    if(monk){
      need(f.path==='four-elements'&&g.feature==='ED'||f.path==='shadow'&&g.id===shadow,'tradition');
      need((g.id!==shadow||t.since===3)&&[3,6,11,17].includes(t.since),'discipline level');
    }else{
      need(g.feature==='EI'&&(!g.requires||g.requires.every(x=>!x.pact||
        x.pact===f.pact&&t.since>=3)),'invocation');
    }
    return {g,since:t.since,choices:t.choices??[]};
  });
  if(monk)need(['four-elements','shadow'].includes(f.path)&&integer(f.ki,0,level)&&level>=3,'ki');
  for(let i=1;i<=level;i++){
    const n=records.filter(r=>r.since<=i).length;
    need(n<=(monk?elementalLimit(i):invocationLimit(i)),'acquisition limit');
  }
  return {records,stat,attack:p.proficiency+mods[stat]};
}
function load(f,actor){
  need(f&&actor===f.actor&&Array.isArray(f.used)&&new Set(f.used).size===f.used.length&&
    f.used.every(token)&&Array.isArray(f.blocked)&&new Set(f.blocked).size===f.blocked.length&&
    f.blocked.every(token)&&integer(f.serial,0,Number.MAX_SAFE_INTEGER-1),'balances');
}
// Per-target uses need an independently approved private subject, including
// a stable identity across a form change. Never enumerate unseen targets.
function offers(lib,p,record,id,subject=null){
  const {features:f}=record,{records,stat,attack}=inspect(p,record),row=lib.lookup(id);
  load(f,p.actor);
  need(row?.id===id&&record.edition===lib.edition,'spell');
  const output=[];
  for(const {g,choices} of records){
    const key=label(g),pact=g.gate==='invocation-and-warlock-slot-and-use';
    const ancient=key==='book-of-ancient-secrets',chain=key==='chains-of-carceri',scribe=key==='far-scribe';
    if(ancient){
      const list=g.routes[0];
      need(choices.length===list.count&&new Set(choices).size===list.count&&choices.every(
        x=>list.spells.includes(x)&&L.hasSource(lib.lookup(x),record.policy.books||[])),'ritual selection');
    }else need(!choices.length,'unexpected selection');
    const t=g.routes.find(t=>t.spells.includes(id));
    if(!t&&!ancient||!L.hasSource(row,record.policy.books||[]))continue;
    const daily=t?.usage?.[0]==='daily'&&!chain;
    if(daily&&f.used.includes(g.id))continue;
    if(ancient||scribe){
      const b=f.book;
      if(!b?.present||!b.inHand||b.owner!==p.actor||!token(b.instance))continue;
      if(ancient&&(!row.tags.includes('ritual')||!choices.includes(id)&&!p.lists.learned.includes(id)))continue;
    }
    if(chain||scribe){
      if(!subject?.verified||!token(subject.key))continue;
      if(chain&&(!['celestial','fiend','elemental'].includes(subject.type)||f.blocked.includes(subject.key)))continue;
      if(scribe){
        const names=f.book.names;
        need(Array.isArray(names)&&names.every(token)&&new Set(names).size===names.length&&
          names.length<=p.proficiency,'registration');
        if(!names.includes(subject.key)||subject.canWrite!==true)continue;
      }
    }
    if(pact&&(!p.pools.pact?.remaining||p.pactRank<row.level))continue;
    const elemental=g.feature==='ED',ki=Number(t?.usage?.[0]==='resource'?t.usage[1]:0);
    need(!ki||p.cls==='monk'&&integer(ki,2,6),'ki cost');
    if(!row.level&&p.grants.some(r=>r.id===id&&r.mode==='cantrip'))continue;
    const first=pact?p.pactRank:row.level;
    const scale=elemental&&p.level>=5&&row.tags.includes('higher-slot');
    const cap=scale?Math.min(7,first+kiLimit(p.level)-ki):first;
    for(let rank=first;rank<=cap;rank++){
      const units=ki?ki+rank-first:0;
      if(units>0&&units>f.ki)continue;
      output.push({actor:p.actor,id,provider:g.id,rank,mode:ancient?'ritual':rank?'use':'cantrip',
        stat,attack,dc:attack+8,serial:f.serial,pact,daily,ki:units,remaining:ki?f.ki:null,
        target:self.has(key)?p.actor:chain||scribe?subject.key:null,chain,
        waive:elemental||g.id===shadow&&rank>0||exempt.has(key),
        book:scribe||ancient?f.book.instance:null,scribe});
    }
  }
  return output;
}
function project(lib,p,record,offer,subject=null){
  need(offers(lib,p,record,offer.id,subject).some(r=>equal(r,offer)),'stale selection');
  need(!p.grants.some(g=>g.special),'one projection');
  const out=structuredClone(p),{provider,id,mode,rank,stat,attack,dc,pact}=offer;
  out.grants.push({id,provider,rank,mode,stat,attack,dc,pool:pact?'pact':null,special:structuredClone(offer)});
  return out;
}
// This function is called at quote AND commit by the trusted reader.
// Never treat a general lack of materials as a feature permission.
function bind(p,g,q,spec){
  const o=g.special;
  need(o&&q.actor===p.actor&&p.actor===o.actor&&q.targets&&
    ['id','mode','rank','provider'].every(k=>q[k]===o[k]&&g[k]===o[k])&&
    Access.funding(p,o.id).some(t=>equal(t,g)),'grant');
  const source=L.get(o.provider),key=label(source);
  need(p.cls===source.class&&source.routes.some(t=>t.spells.includes(o.id)&&t.min<=p.level)&&
    (source.feature==='ED'||source.feature==='EI'||source.id===shadow)&&
    (o.pact?g.pool==='pact':g.pool===null)&&g.stat===o.stat&&g.dc===o.dc,'origin');
  if(o.target!==null)need(equal(q.targets,[o.target])||
    o.target===p.actor&&o.id==='false-life'&&q.targets.length===0,'recipient');
  need(!o.scribe&&o.mode==='use','needs separate writing or timing');
  const out=structuredClone(spec);
  if(o.waive){
    need(source.feature==='ED'||source.id===shadow||exempt.has(key),'material');
    delete out.material;
  }
  return out;
}
// The class record and any paid Pact slot commit atomically, even on a
// counter. The invocation cooldown survives retraining and short rests.
function settle(lib,p,after,record,offer,choice,subject=null){
  const projected=project(lib,p,record,offer,subject),grant=projected.grants.at(-1);
  need(offer.mode==='use','instant only');
  bind(projected,grant,choice,{});
  const expected=Access.spend(projected,choice);
  need(equal(expected.grants,after.grants)&&equal(expected.pools,after.pools)&&p.actor===after.actor,'paid profile');
  const updated=structuredClone(record),next=updated.features;
  if(offer.ki)next.ki-=offer.ki;
  if(offer.daily)next.used.push(offer.provider);
  if(offer.chain)next.blocked.push(offer.target);
  next.serial++;
  const caster=structuredClone(after);
  caster.grants.pop();
  return {record:updated,caster};
}
function recover(record,e){
  const f=record.features;
  load(f,e.actor);
  need(e.verified===true&&e.outcome==='complete'&&['long','short'].includes(e.kind)&&
    e.actor===record.policy.actor&&e.featureSerial===f.serial&&e.edition===record.edition,'rest');
  const out=structuredClone(record),n=out.features;
  if(record.policy.cls==='monk'&&e.meditatedMinutes>=30&&Number.isSafeInteger(e.meditatedMinutes))n.ki=record.policy.level;
  if(e.kind==='long'){n.used=[];n.blocked=[]}
  n.serial++;
  return out;
}
module.exports=Object.freeze({offers,project,bind,settle,recover});
