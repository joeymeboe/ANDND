'use strict';
// Offline reader for trusted, edition-bound policy. Never import a grant from
// a request. Only these route kinds are enabled for list construction.
const fs=require('node:fs'),{createHash}=require('node:crypto');
const source=fs.readFileSync(require.resolve('./dm-spell-grants.json'));
const digest=createHash('sha256').update(source).digest('hex');
if(digest!=='b12bce505b5f547cdfa044bd424e5e85693c07aa1cdb22f68ca7255d3c0954bd')throw Error('Spell lists: stale rights revision');
const doc=JSON.parse(source);
const printings=fs.readFileSync(require.resolve('./dm-spell-printings.json'));
if(createHash('sha256').update(printings).digest('hex')!=='27a07dd58d946de5fa2111caa10698b22275036dbc53b7e611b9b2cf572b3775')throw Error('Spell lists: stale printing supplement');
const denied=new Set(JSON.parse(printings).rows.filter(r=>r.kind!=='spell').map(r=>r.id+'/'+r.book));
function hasSource(s,books){
  return s.source==='phb'||books.includes(s.source)||
    s.reprints.some(p=>books.includes(p)&&!denied.has(s.id+'/'+p));
}
const groups=new Map(doc.groups.map(g=>[g.id,g]));
const check=(ok,why)=>{if(!ok)throw Error('Spell lists: '+why)};
const union=a=>[...new Set(a)];
const keyList=['actor','level','cls','subclass','choice','books','optional','discovery','mark'];
const full=new Set(['wizard','druid','cleric','sorcerer','bard']);
function get(id){
  const g=groups.get(id);
  check(g&&!g.review,'unknown or held origin');
  return structuredClone(g);
}
function lists(lib,h){
  check(lib.hash===doc.baseSha256&&lib.edition==='6d41e6897a3c92b87ca28814f474dbaa4b77927757e1885e8fa2b22e1dc73a8f','edition');
  check(h&&Object.keys(h).every(k=>keyList.includes(k))&&['hero','ally'].includes(h.actor),'owner');
  const {cls,level,books=[],optional=false,discovery=false,choice=null,subclass=null}=h;
  check(Number.isSafeInteger(level)&&level>0&&level<=20&&typeof optional==='boolean'&&typeof discovery==='boolean','class level');
  check(Array.isArray(books)&&books.every(t=>typeof t==='string')&&union(books).length===books.length,'book policy');
  const sub=subclass&&get(subclass);
  check(subclass===null||sub&&sub.kind==='subclass'&&sub.class===cls&&
    (sub.source==='phb'||books.includes(sub.source)),'subclass');
  const partial=cls==='fighter'||cls==='rogue';
  if(partial)check(sub?.schools,'partial path');
  const name=partial?'wizard':cls,base=get('class-'+name);
  check(base.source==='phb'||books.includes(base.source),'class book');
  const source=id=>hasSource(lib.lookup(id),books);
  const allowed=new Set(),always=[],bonus=[],auto=[],rank=full.has(cls)?Math.ceil(level/2):null;
  const add=(t,dest=allowed)=>{
    if(t.min>level)return;
    if(t.requiresList==='tce-additions'&&(!optional||!books.includes('tce')))return;
    if(t.requiresList&&!['base','tce-additions'].includes(t.requiresList)&&!books.includes(t.requiresList))return;
    for(const id of t.spells){
      if(dest===allowed){if(source(id))allowed.add(id)}
      else dest.push(id);
    }
  };
  if(partial){
    const rows=sub.routes.filter(t=>t.min<=level);
    const unrestricted=new Set(base.routes.filter(t=>!t.requiresList||t.requiresList==='base'||
      t.requiresList!=='tce-additions'&&books.includes(t.requiresList)).flatMap(t=>t.spells));
    // A partial caster does not gain the Wizard optional feature by default.
    for(const t of rows)for(const id of t.spells)if(unrestricted.has(id)&&source(id))allowed.add(id);
  }else{
    for(const t of base.routes)add(t);
    if(optional){
      check(books.includes('tce'),'optional book');
      for(const t of groups.get('tce-additions-'+name)?.routes||[])add(t);
    }
    if(discovery){
      check(books.includes('aitfr-avt'),'discovery book');
      get('discovery-'+name).routes.forEach(t=>add(t));
    }
    if(sub){
      const alternatives=union(sub.routes.filter(t=>t.set).map(t=>t.option));
      check(alternatives.length?alternatives.includes(choice):choice===null,'subclass choice');
      for(const t of sub.routes){
        if(t.min>level||t.set&&choice!==t.option||t.count)continue;
        if(t.access==='always-prepared')add(t,always);
        else if(t.access==='known'&&['sorcerer','ranger','warlock','cleric','druid','bard'].includes(cls)){
          for(const id of t.spells)(lib.lookup(id).level?bonus:auto).push(id);
        }else if(t.access==='expanded-choice'&&['warlock','wizard','sorcerer'].includes(cls)){
          for(const id of t.spells){
            const s=lib.lookup(id);
            if(cls==='sorcerer'&&s.source!=='phb'&&!books.includes(s.source))continue;
            if(!rank||s.level<=rank)allowed.add(id);
          }
        }
      }
    }else check(choice===null,'unearned choice');
  }
  if(h.mark!==undefined)for(const id of require('./dm-spell-marks.cjs').expand(lib,h))allowed.add(id);
  const sorted=a=>union(a).sort();
  return {actor:h.actor,level,cls,subclass,edition:lib.edition,revision:digest,options:sorted([...allowed]),
    always:sorted(always),bonus:sorted(bonus),cantrips:sorted(auto)};
}
// A view changes only eligibility during the host's replay. Never pass a
// modified row to the actual caster, storage, reference writer or UI.
function view(lib,h){
  const name=['fighter','rogue'].includes(h.cls)?'wizard':h.cls;
  const allowed=new Set(lists(lib,h).options);
  const entries=lib.entries.map(s=>Object.freeze({...s,
    classes:allowed.has(s.id)?[name]:[],optionalClasses:[],
    tags:allowed.has(s.id)?s.tags.filter(t=>t!=='restricted'):s.tags}));
  const byId=new Map(entries.map(s=>[s.id,s]));
  return Object.freeze({...lib,entries:Object.freeze(entries),lookup:id=>byId.get(id)});
}
function wizardCheck(lib,h,learned,copied){
  check(h.cls==='wizard'&&h.level===learned.length,'wizard history');
  for(const [i,ids] of learned.entries()){
    const level=i+1;
    const list=lists(lib,{...h,level,subclass:level===1?null:h.subclass});
    check(ids.every(id=>list.options.includes(id)),'unearned wizard selection');
  }
  for(const entry of copied){
    const level=entry.level;
    check(level<=h.level&&lists(lib,{...h,level,subclass:level===1?null:h.subclass}).options
      .includes(lib.resolve(entry.source.ref).id),'unearned transcription');
  }
}
module.exports=Object.freeze({digest,get,lists,view,wizardCheck,hasSource});
