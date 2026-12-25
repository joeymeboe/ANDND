'use strict';
// Cited notes are authoring data. Neither prose nor a placement authorizes a game effect.
const {pin,read}=require('../v2/generate/contents/source.cjs');
const {plain}=require('../runner/brief/index.cjs');
const words='zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen'.split(' ');
const nouns=new Map();
for(const noun of 'chest table chair rug desk bed cabinet wardrobe bench stool candle lamp cup book box shelf statue door window opening wall pillar guard goblin orc skeleton person crate barrel altar bell mirror portrait tapestry sofa armchair'.split(' ')){
  nouns.set(noun,noun);
  nouns.set(noun+(/(?:ch|x)$/.test(noun)?'es':'s'),noun);
}
for(const [name,kind] of Object.entries({seat:'chair',seats:'chair',shelves:'shelf',stairs:'stairs',staircase:'stairs',people:'person'}))nouns.set(name,kind);
const modifiers=new Set('red blue black green brown white gold golden silver iron bronze stone brass glass wooden wood oak pine metal leather wool woolen marble small large long short tall round square narrow low high north south east west left right'.split(' '));
const actor=new Set(['guard','goblin','orc','skeleton','person']);
const feature=new Set(['door','window','stairs','wall','opening']);
const scope=r=>[r.doc,r.floor,r.variant,r.room];
const same=(a,b)=>JSON.stringify(scope(a))===JSON.stringify(scope(b));
const key=(prefix,...values)=>prefix+'-'+pin(values).slice(0,16);
const rule='v2/unified/reader.cjs#act';
// This is the offline dispatch contract. Verb labels have no built-in effects.
const rules={rule,actor:'player',cost:0,verbs:['inspect','open','take'],
  requires:['current head','unused non-encounter action','in reach or named'],
  targets:{prop:'at or solid approach',at:'same cell',named:'named control'},
  effect:'hooks.action',visibility:'caller must establish eligibility'};
function nounPhrase(text){
  const parts=text.replace(/^(?:the|a|an) /,'').split(' ');
  const kind=nouns.get(parts.pop());
  if(kind&&parts.every(w=>modifiers.has(w)))return {kind,details:parts};
}
function parse(pages){
  plain(pages);
  const objects=[],occupants=[],features=[],actions=[],approaches=[],holds=[],evidence=[],obligations=[],regions=[];
  const pending=[],relations=[],seen=new Set();
  const hold=(o,reason)=>{
    o.status='held';o.reason=reason;
    holds.push(reason+' '+o.id);
  };
  let floor=null,room=null,previous;
  for(const page of pages){
    const {doc,variant=null}=page;
    const group=JSON.stringify([doc,variant]);
    if(previous!==group){floor=null;room=null;previous=group}
    if(page.floor!=null&&floor!==page.floor){floor=page.floor;room=null}
    if(!page.lines?.length)holds.push('missing page text '+key('page',doc,page.page,variant));
    for(const [i,line] of (page.lines??[]).entries()){
      const text=line.text.trim().replace(/\s+/g,' ');
      const source=key('line',doc,page.page,variant,line.id??i);
      if(seen.has(source)){
        if(evidence.find(e=>e.id===source).text!==line.text)holds.push('conflicting source '+source);
        continue;
      }
      seen.add(source);
      const citation={id:source,doc,page:page.page,line:i+1,box:line.box??null,text:line.text,
        original:line.id??null,hash:page.hash??page.sha256??null,panel:page.panel??null};
      evidence.push(citation);
      const level=text.match(/^floor\s+([\w-]+):?$/i);
      if(level){floor=level[1];room=null}
      const header=text.match(/^room\s+([\w-]+)(?:\s*[:.]\s*(.*)|$)/i);
      if(header)room=header[1];
      const context={doc,variant,floor,room,source};
      Object.assign(citation,context);
      if(level||!text)continue;
      if(header)regions.push({...context,id:key('region',source)});
      if(!floor||!room){holds.push('unscoped text '+source);continue}
      const body=header?header[2]??'':text;
      let serial=0;
      function record(type,clause,extra={}){
        const o={...context,id:key('claim',source,serial++),type,clause,status:'supported',...extra};
        obligations.push(o);return o;
      }
      for(const clause of body.toLowerCase().split(/[.;]/).map(c=>c.trim()).filter(Boolean)){
        if(/^(?:(?:the )?room is )?(?:empty|intentionally empty)$/.test(clause)){
          record('empty',clause,{count:0});continue;
        }
        if(/^(?:keep|leave|reserve) (?:the |a |an )?(?:[\d-]+(?: foot|-foot) )?(?:aisle|path|passage|approach)(?: clear)?$/.test(clause)){
          record('clearance',clause);continue;
        }
        const action=clause.match(/^(inspect|open|take) (.+)$/);
        if(action){
          pending.push(record('action',clause,{verb:action[1],target:action[2]}));continue;
        }
        const statement=clause.replace(/^(?:(?:the )?room (?:contains|has)|there (?:is|are)) /,'');
        for(const part of statement.split(/,\s*(?:and )?| and /)){
          const rel=part.match(/^(.+?) (?:(?:is|are|sit|sits|stand|stands) )?(on|around|near|beside|next to) (.+)$/);
          const phrase=rel?rel[1]:part;
          const quantity=phrase.match(/^(a pair of|pair of|\d+|\w+) (.+)$/);
          const n=quantity?.[1];
          const count=n==='no'?0:n?.endsWith('pair of')?2:/^\d+$/.test(n)?Number(n):words.indexOf(n);
          const label=count>=0?quantity[2]:phrase;
          const desc=nounPhrase(label);
          const reference=phrase.startsWith('the ');
          if(!desc||count>64||count<0&&!reference&&!/^an? /.test(phrase)&&!['stairs'].includes(phrase)){
            hold(record('unparsed',part), 'unparsed clause');continue;
          }
          const type=count===0?'absence':reference?'reference':actor.has(desc.kind)?'occupant':feature.has(desc.kind)?'feature':'object';
          const o=record(type,part,{...desc,count:count<0?1:count});
          if(type==='absence')continue;
          if(!reference){
            const list=type==='object'?objects:type==='feature'?features:occupants;
            o.instances=Array.from({length:o.count},(_,j)=>key(desc.kind,o.id,j));
            for(const id of o.instances)list.push({...context,id,...desc,obligation:o.id});
          }
          if(rel||reference)relations.push({o,reference,relation:rel?.[2],target:rel?.[3]});
        }
      }
    }
  }
  const inventory=[...objects,...occupants,...features];
  function matches(o,desc){
    return desc?inventory.filter(x=>same(o,x)&&x.kind===desc.kind&&desc.details.every(d=>x.details.includes(d))):[];
  }
  for(const r of regions){
    const claims=obligations.filter(o=>same(r,o));
    if(!claims.some(o=>['object','empty','occupant','feature'].includes(o.type)))hold(r,'missing inventory');
    if(regions.some(other=>same(r,other)&&r!==other))hold(r,'duplicate room');
  }
  if(!regions.length)holds.push('missing rooms');
  for(const o of obligations){
    if(o.type==='absence'&&matches(o,o).length||o.type==='empty'&&inventory.some(x=>same(x,o)&&!features.includes(x)))hold(o,'contradictory inventory');
  }
  for(const {o,reference,relation,target} of relations){
    const subjects=reference?matches(o,o):inventory.filter(x=>x.obligation===o.id);
    if(reference&&subjects.length!==1){hold(o,'ambiguous reference');continue}
    o.instances=subjects.map(x=>x.id);
    if(!relation)continue;
    const targets=matches(o,nounPhrase(target));
    if(targets.length!==1){hold(o,'unresolved support');continue}
    const field=['on','around'].includes(relation)?relation:'near';
    o[field]=targets[0].id;
    const ancestors=new Set();
    for(let x=targets[0];x&&!ancestors.has(x.id);x=inventory.find(v=>v.id===x.on)){
      ancestors.add(x.id);
    }
    if(subjects.some(x=>ancestors.has(x.id)||['on','around','near'].some(k=>x[k]&&(k!==field||x[k]!==o[field])))){
      hold(o,'contradictory support');continue;
    }
    for(const x of subjects)x[field]=o[field];
  }
  for(const o of pending){
    const {doc,floor,room,variant,source,verb,target}=o;
    const a={id:key('act',o.id),doc,floor,room,variant,source,verb,rule,obligation:o.id};
    if(target==='here'||target==='the room')a.area=room;
    else if(/^control [a-z][\w-]*$/.test(target)){a.named=true;a.control=target.slice(8)}
    else{
      const found=matches(o,nounPhrase(target));
      o.candidates=found.map(x=>x.id);
      if(found.length!==1){hold(o,'unresolved action target');continue}
      const x=found[0];
      if(features.includes(x)){hold(o,'requires structural handler');continue}
      if(occupants.includes(x))a.person=x.id;
      else a.prop=x.id;
    }
    if(actions.some(b=>same(a,b)&&b.verb===verb&&b.prop===a.prop&&b.area===a.area&&b.control===a.control&&b.person===a.person)){
      hold(o,'duplicate action');continue;
    }
    actions.push(a);
    if(!a.named)approaches.push({action:a.id,target:a.prop??a.person??a.area,mode:a.prop?'front':a.person?'adjacent':'at'});
  }
  return {version:1,objects,features,occupants,actions,approaches,rules:structuredClone(rules),regions,obligations,holds,evidence};
}

// Compare against the original source obligations, never a recount of the proposal.
function compare(brief,proposed){
  const remaining=[...proposed],missing=[];
  for(const o of brief.obligations.filter(o=>o.type==='object')){
    for(const id of o.instances){
      const i=remaining.findIndex(x=>x.id===id&&x.kind===o.kind&&same(o,x));
      if(i<0)missing.push(id);else remaining.splice(i,1);
    }
  }
  return {missing,extra:remaining.map(x=>x.id)};
}
function generatorInput(brief,region){
  if(!brief.regions.some(r=>r.id===region.id&&same(r,region)))throw Error('unknown region');
  const objects=brief.objects.filter(x=>same(x,region)).map(({id,kind,on,near,around})=>({
    id,kind,...on&&{on},...near&&{near},...around&&{around},
    ...brief.approaches.some(a=>a.target===id)&&{clearance:'front'}
  }));
  const context={archive:false,brief:{objects}};
  read({id:region.id},{id:region.id},context);
  return context;
}
module.exports={parse,compare,generatorInput};
