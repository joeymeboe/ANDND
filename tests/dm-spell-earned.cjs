'use strict';
// Generate an earned and a refused profile from the same rule edition.
// These are independent disposable alternatives, never one all-knowing PC.
const assert=require('node:assert/strict'),{createHash}=require('node:crypto');
const L=require('../campaign/dm-spell-lists.cjs'),B=require('../campaign/dm-spell-background.cjs');
const K=require('../campaign/dm-spell-learning.cjs'),P=require('../campaign/spell-preparation.cjs');
const A=require('../campaign/spell-access.cjs'),lib=require('./spell-source-join.cjs');
const {pick}=require('./dm-spell-learning.cjs');
const {index}=require('./dm-spell-grants.cjs');
const all=index(),books=[...new Set(lib.entries.map(r=>r.source))];
const seats=['hero','ally'],cold=x=>JSON.parse(JSON.stringify(x));
const sha=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const mods={int:4,wis:4,cha:4};
const dimir='background-ggr-dimir-operative',school='subclass-egw-wizard-chronurgy';
const cache=new Map();
function plan(id){
  const row=lib.lookup(id);assert(row&&row.id===id);
  const policy={actor:'hero',cls:'wizard',level:13,books,optional:true};
  if(id==='encode-thoughts')return {cls:'wizard',extra:dimir};
  if(id==='linked-glyphs')return {cls:'wizard',extra:'discovery-wizard'};
  if(row.tags.includes('dunamancy'))return {cls:'wizard',extra:school};
  for(const cls of ['wizard','cleric','druid']){
    const list=L.lists(lib,{...policy,cls});
    if(list.options.includes(id)){
      const option=!L.lists(lib,{...policy,cls,optional:false}).options.includes(id);
      return {cls,extra:option?'tce-additions-'+cls:null};
    }
  }
  return {cls:'bard',extra:row.classes.includes('bard')?null:'class-phb-bard'};
}
function permission(actor){
  return {actor,revision:L.digest,edition:lib.edition,group:dimir,earned:true,sourceAllowed:true};
}
function views(actor,cls,extra,n){
  const key=[actor,cls,extra,n].join('/');
  if(cache.has(key))return cache.get(key);
  const opt=!!extra?.startsWith('tce-additions');
  const policy={actor,cls,books,level:n,optional:opt,discovery:extra==='discovery-wizard',
    subclass:extra===school&&n>=2?school:null};
  const view=extra===dimir?B.view(lib,policy,permission(actor)):L.view(lib,policy);
  const options=view.entries.filter(r=>r.classes.includes(cls)).map(r=>r.id);
  const result={policy,view,options};
  cache.set(key,result);return result;
}
function prepared(actor,id,{cls,extra}){
  const row=lib.lookup(id),wizard=cls==='wizard';let state,acquired;
  const skills=[];
  for(let n=1;n<=13;n++){
    const {view,options,policy}=views(actor,cls,extra,n);
    const max=Math.ceil(n/2);
    const cantrips=options.filter(x=>lib.lookup(x).level===0);
    const count=(cls==='druid'?2:3)+Number(n>=4)+Number(n>=10);
    if(skills.length<count){
      if(!row.level&&cantrips.includes(id)&&!skills.includes(id))skills.push(id);
      skills.push(...cantrips.filter(x=>!skills.includes(x)).slice(0,count-skills.length));
    }
    assert.equal(skills.length,count);
    const pool=options.filter(x=>lib.lookup(x).level>0&&lib.lookup(x).level<=max);
    if(pool.includes(id))pool.unshift(...pool.splice(pool.indexOf(id),1));
    const learned=wizard?pool.filter(x=>!state?.learned.flat().includes(x)).slice(0,n===1?6:2):[];
    if(!acquired&&(skills.includes(id)||(wizard?learned.includes(id):pool.includes(id))))acquired=n;
    const a={actor,cls,level:n,mods,optional:policy.optional,subclass:policy.subclass,cantrips:[...skills]};
    state=n===1?P.create(view,a,{prepared:pool.slice(0,5),...wizard?{learned}:{}}):P.advance(view,state,a,learned);
  }
  const {policy,view}=views(actor,cls,extra,13),window={kind:'long-rest',complete:true,bookAvailable:true,minutes:180};
  const eligible=P.input(view,state).learned;
  const others=eligible.filter(x=>x!==id);
  const chosen=row.level?[id,...others].slice(0,17):others.slice(0,17);
  const final=P.prepare(view,state,chosen,window).state;
  function build(s){
    if(wizard&&extra===dimir)return A.derive(lib,B.wizardCheck(lib,policy,permission(actor),s));
    if(wizard)L.wizardCheck(lib,policy,s.learned,s.copied);
    return A.derive(lib,P.input(view,s));
  }
  const p=build(final);
  if(row.level){
    const absent=build(P.prepare(view,final,others.slice(0,17),window).state);
    assert(!A.funding(absent,id).some(g=>g.mode==='slot'));
  }
  if(extra){
    const plain=views(actor,cls,null,13);
    assert(!plain.options.includes(id),id);
    assert.throws(()=>P.input(plain.view,final));
  }
  if(row.level>1)assert(acquired>=2*row.level-1);
  assert.deepEqual(build(cold(final)),p);
  return {p,history:sha(final),acquired};
}
function bard(actor,id,{extra}){
  const policy={actor,cls:'bard',level:13,books};
  const row=lib.lookup(id);
  const steps=[];let acquired;
  for(let level=1;level<=13;level++){
    const options=K.options(lib,policy,steps),step=pick(options);
    if(!extra&&!acquired){
      if(!row.level&&options.cantripCount&&options.cantripOptions.includes(id)){
        step.cantrips=[id,...step.cantrips.filter(k=>k!==id)].slice(0,options.cantripCount);acquired=level;
      }else if(row.level&&options.newCount&&options.any.includes(id)){
        step.learn=[id,...step.learn.filter(k=>k!==id)].slice(0,options.newCount);acquired=level;
      }
    }
    if(extra&&options.secrets){
      assert(options.secrets.options.includes(id),id);
      step.secrets=[id,...step.secrets.filter(k=>k!==id)].slice(0,2);acquired=level;
    }
    steps.push(step);
  }
  const earned=K.replay(lib,policy,steps,mods);
  if(extra){
    assert.equal(acquired,10);assert(earned.secrets.some(x=>x.id===id&&x.earned===10));
    const forged=cold(steps);forged[8].secrets=forged[9].secrets;
    assert.throws(()=>K.replay(lib,policy,forged,mods));
  }
  assert.deepEqual(K.replay(lib,policy,cold(steps),mods),earned);
  return {p:earned.caster,history:sha(steps),acquired};
}
function earned(actor,id){
  assert(seats.includes(actor));
  const path=plan(id),via=path.cls==='bard'?bard:prepared;
  const {p,history,acquired}=via(actor,id,path),r=lib.lookup(id);
  assert(acquired>=1&&acquired<=13,id);
  const group=path.extra&&all.bySpell[id].some(k=>k.startsWith(path.extra+'/'))?
    path.extra:'class-'+path.cls;
  const refs=all.bySpell[id].filter(k=>k.startsWith(group+'/')).filter(k=>{
    const t=all.groups.get(group).routes[Number(k.split('/')[1])-1];
    return t.min<=acquired&&(!t.count||t.min===acquired)&&
      (t.requiresList==='tce-additions')===!!path.extra?.startsWith('tce-additions');
  });
  assert(refs.length,id+' '+group);
  const grants=A.funding(p,id),modes=grants.filter(x=>x.mode!=='ritual');
  const ranks=r.level?Array.from({length:8-r.level},(_,i)=>i+r.level):[0];
  assert.deepEqual(modes.map(x=>x.rank),ranks);
  const ritual=grants.some(x=>x.mode==='ritual');
  assert.equal(ritual,r.tags.includes('ritual'));
  const blocked=A.derive(lib,{actor,level:13,cls:'fighter',mods});
  const ledger=sha(p);
  for(const g of grants){
    const changed=A.spend(p,g);
    if(g.pool)assert.equal(changed.pools[g.pool].remaining,p.pools[g.pool].remaining-1);
    else assert.deepEqual(changed,p);
    assert.throws(()=>A.spend(blocked,g));
  }
  assert.equal(sha(p),ledger);
  return {caster:p,record:{actor,id,ref:refs[0],cls:p.cls,acquired,ability:p.ability,ranks,ritual,history,ledger}};
}
module.exports={earned};
if(require.main===module){
 const upper=process.argv.includes('--upper');
 const spells=lib.entries.filter(r=>!upper||[4,5].includes(r.level));
 const rows=[];
 for(const d of spells)for(const actor of seats)rows.push(earned(actor,d.id).record);
 assert.equal(rows.length,upper?230:958);
 console.log(JSON.stringify({edition:lib.edition,revision:L.digest,rows}));
}
