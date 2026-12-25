'use strict';
// Desktop-only authoring rehearsal. A citation can schedule a synthetic visit
// in this fixture. It never grants movement, knowledge or a turn in the game.
const {check,fields,integer,key,list,plain,journal,digest}=require('../rules-expansion/record.cjs');
const rules=require('../../game/dm-rules.js');
const pins=Object.freeze({
  cast:'c763de72a8cbd84ba88fb50f2889a1467cd784df364b852e35cd6dda3b027357',
  data:'6351945ec7439bda9a289a5b8c19ffdf950f7a5e7563795961a7e9204fae7ff9',
  sites:'6942bf769e38aec26ae8602f52ce4f76e534f26c51e43b02ded700abe0ecc1a8'
});
const linePin='22a5ee45fd93cb7bd399781d10508636bdf38659a66ae860c42a32ce10733bb2';
function load(input){
  fields(input,Object.keys(pins),['lines']);
  const evidence=Object.hasOwn(input,'lines')?{...pins,lines:linePin}:pins;
  const trusted=k=>{
    const item=input[k];
    check(Buffer.isBuffer(item)&&item.length<8388608);
    const raw=Buffer.from(item);
    check(digest(raw)===evidence[k]);
    return JSON.parse(raw.toString('utf8'));
  };
  const cast=trusted('cast'),dataset=trusted('data'),manifest=trusted('sites');
  check(dataset.parent===pins.cast&&dataset.permissions.length===0&&dataset.authority==='rehearsal-only');
  check(manifest.reading===dataset.readings&&manifest.permissions.length===0&&manifest.authority==='authoring-only');
  if(evidence.lines){
    const extra=trusted('lines');
    check(extra.parent===pins.data&&extra.purpose==='isolated-rehearsal'&&!extra.permissions.length&&
      extra.reading===dataset.readings);
    for(const row of extra.records){
      const item=dataset.profiles.find(p=>p.owner===row.owner),prior=cast.profiles.find(p=>p.id===row.owner);
      check(item&&prior&&item.source===row.profile&&item.unit===row.unit);
      check(!item.features.some(f=>f.kind===row.kind));
      for(const f of row.additions){
        if(f.kind==='passive'){
          check(!prior.passive&&row.kind==='sense'&&integer(f.value,1,30));
          prior.passive={value:f.value};
        }else{
          check(f.kind===row.kind);
          item.features.push(f);
        }
      }
    }
  }
  const defs=new Map(),sites=new Map();
  for(const data of dataset.profiles){
    const original=cast.profiles.find(p=>p.id===data.owner);
    check(original&&original.category===data.category&&original.unit===data.unit&&!defs.has(data.owner));
    const scores=Object.fromEntries(data.scores.map(x=>[x.ability,x.value]));
    for(const q of original.scores){
      check(integer(scores[q.ability],1,30));
      check(q.score===null?data.scores.find(x=>x.ability===q.ability).confirmed:q.score===scores[q.ability]);
    }
    const filter=k=>data.features.filter(f=>f.kind===k);
    const one=k=>filter(k)[0];
    const band=one('rating')?.band;
    const profile={original,scores,filter,one,band};
    if(band){
      // CR and level use the same proficiency bands for this bounded set.
      // No creature is assigned a player class or progression.
      const sheet={id:'fixture',scores,level:band,
        skills:filter('skill').map(f=>f.name),saves:filter('save').map(f=>f.name),
        expertise:filter('skill').filter(f=>f.multiple===2).map(f=>f.name)};
      for(const f of [...filter('save'),...filter('skill')]){
        const q=request(f,10);
        check(rules.preview(sheet,q).modifier===f.total);
      }
      const t=one('threshold');
      if(t)check(t.dc===8+rules.mod(scores[t.ability])+rules.proficiency(band));
      profile.sheet=sheet;
    }
    defs.set(data.owner,profile);
  }
  for(const [area,pages] of Object.entries(manifest.groups)){
    for(const page of pages)for(const row of page.sites){
      if(!row.lexical||row.context==='heading')continue;
      check(!sites.has(row.id)&&row.visual.status==='supported'&&defs.has(row.lexical));
      sites.set(row.id,{area,definition:row.lexical});
    }
  }
  return Object.freeze({rehearse:scope=>rehearse(scope,defs,sites,evidence)});
}

function request(f,dc){
  const q={kind:f.kind,ability:f.ability,dc};
  if(f.kind==='skill'){
    q.skill=f.name;
    if(f.multiple===2)q.effects={expertise:true};
  }
  return q;
}

function rehearse(raw,defs,sites,evidence){
  plain(raw);
  const spec=structuredClone(raw);
  fields(spec,['scenario','members','visits','events']);
  check(key(spec.scenario));
  list(spec.members,1,8);
  list(spec.visits,1,32);
  list(spec.events,0,128);
  const members=new Map(),singles=new Set(),visits=new Map(),events=new Map();
  for(const m of spec.members){
    fields(m,['id','definition']);
    const def=defs.get(m.definition);
    check(def&&key(m.id)&&!members.has(m.id));
    if(def.original.category==='individual'){
      check(!singles.has(m.definition));singles.add(m.definition);
    }else check(def.original.category==='template');
    members.set(m.id,def);
  }
  for(const v of spec.visits){
    fields(v,['id','participants']);
    check(key(v.id)&&!visits.has(v.id));
    list(v.participants,1,members.size);
    const assigned=new Set();
    let area;
    for(const entry of v.participants){
      fields(entry,['actor','site']);
      const site=sites.get(entry.site);
      check(members.has(entry.actor)&&!assigned.has(entry.actor));
      check(site&&site.definition===members.get(entry.actor).original.id);
      if(area===undefined)area=site.area;
      check(area===site.area);
      assigned.add(entry.actor);
    }
    visits.set(v.id,{area,assigned});
  }
  for(const e of spec.events){
    fields(e,['id','visit','present','shareable']);
    const v=visits.get(e.visit);
    check(v&&key(e.id)&&!events.has(e.id)&&typeof e.shareable==='boolean');
    list(e.present,1,v.assigned.size);
    check(new Set(e.present).size===e.present.length&&e.present.every(id=>v.assigned.has(id)));
    events.set(e.id,e);
  }
  const initial=()=>({index:0,round:0,visit:null,pending:null,observed:[],memory:[],
    members:[...members].map(([id,p])=>({id,visit:null,spent:0,used:false,stationary:false,retired:false,
      reserve:p.original.resistance?.value??0,
      slots:p.filter('slot').map(f=>({level:f.level,left:f.count}))}))});
  const core=['revision','request','verb','visit'];
  const byActor=[...core,'actor'];
  const api=journal(['actor-rehearsal-v1',rules.version,evidence,spec],initial,(s,c)=>{
    const v=visits.get(c.visit);
    check(v);
    if(c.verb==='arrive'){
      fields(c,core);
      check(!s.pending&&spec.visits[s.index]?.id===c.visit);
      s.visit=c.visit;s.index++;s.round=0;
      for(const state of s.members){
        state.visit=v.assigned.has(state.id)&&!state.retired?c.visit:null;
        state.stationary=false;state.spent=0;state.used=false;
      }
      check(s.members.some(m=>m.visit!==null));
      return null;
    }
    check(c.visit===s.visit);
    const who=id=>s.members.find(m=>m.id===id&&m.visit===s.visit&&!m.retired);
    if(c.verb==='round'){
      fields(c,core);
      check(!s.pending);
      s.round++;
      for(const m of s.members){m.spent=0;m.used=false;}
      return null;
    }
    if(c.verb==='observe'){
      fields(c,[...core,'event']);
      const e=events.get(c.event);
      check(!s.pending&&e&&e.visit===s.visit&&!s.observed.includes(e.id)&&e.present.every(who));
      s.observed.push(e.id);
      for(const owner of e.present)s.memory.push({owner,event:e.id,source:'witness',by:null});
      return null;
    }
    const actor=who(c.actor),p=members.get(c.actor);
    check(actor&&p);
    if(s.pending){
      fields(c,[...byActor,'proposal']);
      const q=s.pending;
      check(q.actor===actor.id&&q.proposal===c.proposal&&['accept','decline'].includes(c.verb));
      const accepted=c.verb==='accept';
      if(q.kind==='slot'){
        const slot=actor.slots.find(t=>t.level===q.level);
        check(slot&&slot.left>0);
        if(accepted){slot.left--;actor.used=true;actor.stationary=false;}
      }else{
        check(q.kind==='resist'&&actor.reserve>0);
        if(accepted)actor.reserve--;
      }
      s.pending=null;
      // This confirms only a debit or a change to the isolated failed save.
      // A resource receipt never applies an unimplemented spell or effect.
      return {kind:q.kind,accepted,amount:accepted?1:0};
    }
    if(c.verb==='report'){
      fields(c,[...byActor,'event','to']);
      const e=events.get(c.event);
      check(e?.shareable&&who(c.to)&&c.to!==actor.id);
      check(s.memory.some(m=>m.owner===c.actor&&m.event===c.event&&m.source==='witness'));
      check(!s.memory.some(m=>m.owner===c.to&&m.event===c.event));
      s.memory.push({owner:c.to,event:e.id,source:'report',by:c.actor});
      return null;
    }
    if(c.verb==='retire'){
      fields(c,byActor);
      check(s.members.some(m=>m.id!==c.actor&&who(m.id)));
      actor.retired=true;actor.visit=null;
      return null;
    }
    if(c.verb==='ward'){
      fields(c,[...byActor,'condition']);
      // A missing or qualified line cannot establish susceptibility.
      check(p.one('ward')?.conditions.includes(c.condition));
      return {immune:true};
    }
    if(c.verb==='range'){
      fields(c,[...byActor,'sense','feet']);
      const rule=p.one('sense');
      check(rule&&rule.sense===c.sense&&integer(c.feet,0,2000));
      const within=c.feet<=rule.feet;
      return rule.limit==='blind-beyond'?{within,blindBeyond:!within}:{within};
    }
    if(c.verb==='perception'){
      fields(c,[...byActor,'sense','dc']);
      check(p.original.passive&&integer(c.dc,1,30));
      const advantage=p.one('keen')?.senses.includes(c.sense);
      check(advantage||c.sense==='ordinary');
      const total=p.original.passive.value+(advantage?5:0);
      return {total,success:total>=c.dc};
    }
    check(s.round>=1);
    if(c.verb==='move'){
      fields(c,[...byActor,'mode','feet']);
      const limit=c.mode==='walk'?p.original.speed:p.filter('speed').find(m=>m.mode===c.mode)?.feet;
      check(integer(limit,1,500)&&integer(c.feet,1,limit-actor.spent));
      actor.spent+=c.feet;actor.stationary=false;
      return null;
    }
    if(c.verb==='stationary'){
      fields(c,byActor);
      check(p.one('still')&&actor.spent===0&&!actor.used&&!actor.stationary);
      actor.stationary=true;
      return {appearance:true};
    }
    if(c.verb==='reserve'){
      fields(c,[...byActor,'level']);
      check(p.one('threshold')&&!actor.used&&s.revision<511);
      const slot=actor.slots.find(t=>t.level===c.level);
      check(slot&&slot.left>0);
      s.pending={proposal:c.request,kind:'slot',actor:c.actor,level:c.level};
      return null;
    }
    fields(c,[...byActor,'kind','name','dc','face']);
    check(integer(c.dc,1,30)&&integer(c.face,1,20)&&!actor.used);
    let total;
    if(c.kind==='ability'){
      check(Object.hasOwn(p.scores,c.name));
      total=c.face+rules.mod(p.scores[c.name]);
    }else{
      check(['skill','save'].includes(c.kind)&&p.sheet);
      const f=p.filter(c.kind).find(f=>f.name===c.name);
      check(f);
      const checkResult=rules.resolve(p.sheet,request(f,c.dc),[c.face]);
      check(checkResult.modifier===f.total);
      total=checkResult.total;
    }
    check(c.verb==='check');
    // One check per synthetic round limits this rehearsal. It does not define
    // the cost or cadence of a saving throw in actual play.
    actor.used=true;actor.stationary=false;
    if(c.kind==='save'&&total<c.dc&&actor.reserve>0){
      check(s.revision<511);
      s.pending={proposal:c.request,kind:'resist',actor:c.actor};
    }
    return {total,success:total>=c.dc};
  });
  function view(state,id){
    const s=JSON.parse(api.checkpoint(state).text);
    const actor=s.members.find(m=>m.id===id);
    check(actor&&actor.visit&&!actor.retired);
    return {actor,pending:s.pending?.actor===id?s.pending:null,memory:s.memory.filter(m=>m.owner===id)};
  }
  // Preserve the original roll and the effective outcome separately. The
  // verified receipt is the only way to turn a failed save into a success.
  function saveOutcome(state,id,request){
    const s=JSON.parse(api.checkpoint(state).text);
    check(s.members.some(m=>m.id===id&&m.visit&&!m.retired));
    const index=s.entries.findIndex(e=>e.command.request===request);
    check(index>=0);
    const {command:c,result:r}=s.entries[index];
    check(c.actor===id&&c.verb==='check'&&c.kind==='save');
    if(s.pending?.proposal===request)return {rolled:r.success,effective:null};
    const receipt=s.entries[index+1];
    const used=receipt?.command.proposal===request&&receipt.result?.kind==='resist'&&receipt.result.accepted;
    return {rolled:r.success,effective:r.success||used};
  }
  return Object.freeze({...api,view,saveOutcome});
}
module.exports=Object.freeze({load});
