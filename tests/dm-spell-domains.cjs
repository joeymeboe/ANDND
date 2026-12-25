'use strict';
// Compare the approved routes directly with the grants on a cold host.
const assert=require('node:assert/strict'),lib=require('./spell-source-join.cjs');
const X=require('../campaign/dm-spell-access.cjs'),A=require('../campaign/spell-access.cjs');
const L=require('../campaign/dm-spell-lists.cjs'),P=require('../campaign/spell-preparation.cjs');
const K=require('../campaign/dm-spell-learning.cjs'),R=require('../campaign/dm-spell-rights.cjs');
const {record,wizard}=require('./dm-spell-access.cjs'),{pick}=require('./dm-spell-learning.cjs');
const groups=require('../campaign/dm-spell-grants.json').groups.filter(t=>t.kind==='subclass');
const books=require('../campaign/dm-spell-sources.json').sources.filter(t=>t.edition==='2014').map(t=>t.id);
const cold=x=>JSON.parse(JSON.stringify(x)),rows=[],excluded=[],checks=[];
const sorted=ids=>[...new Set(ids)].sort();
let refused=0;
function refuse(fn){assert.throws(fn);refused++}
function wrong(r,change){
  const c=cold(r);change(c);const baseline=cold(c);
  refuse(()=>X.rebuild(lib,c));assert.deepEqual(c,baseline);
}
function powers(p,id){return A.funding(p,id)}
function divine(g,actor,choice){
  const r=record(actor,g.class,3,g.id),h=Object.assign(r.policy,{choice,books});
  const origin=g.routes.find(t=>t.option===choice&&t.access==='known').spells[0];
  r.steps=[{level:1,learn:['shield','magic-missile'],cantrips:['fire-bolt','light','guidance','mage-hand']},
    {level:2,learn:['sleep'],cantrips:[]}];
  const p=K.options(lib,h,r.steps);
  const choices=p.replaceBonus[0].choices;
  const expected=g.routes.filter(t=>t.option===choice&&t.access==='expanded-choice'&&[1,3].includes(t.min))
    .flatMap(t=>t.spells).filter(id=>lib.lookup(id).level&&lib.lookup(id).classes.includes('cleric')&&
      ![origin,'shield','magic-missile','sleep'].includes(id));
  assert.deepEqual(choices,expected);
  const swapBonus={from:origin,to:'spiritual-weapon'};
  const last={level:3,learn:['misty-step'],cantrips:[],swapBonus};
  for(const invalid of [{swap:{from:'sleep',to:'invisibility'}},
    ...['fireball','invisibility','guidance','shield',origin].map(to=>({swapBonus:{from:origin,to}})),
    {learn:['spiritual-weapon']},{swapBonus:{from:'sleep',to:'spiritual-weapon'}}]){
    const before=cold(r.steps);
    refuse(()=>K.advance(lib,h,r.steps,{...last,...invalid}));assert.deepEqual(r.steps,before);
  }
  r.steps.push(last);
  const caster=X.rebuild(lib,cold(r));
  assert(!powers(caster,origin).length);
  assert.equal(powers(caster,'spiritual-weapon')[0].stat,'cha');
  assert.equal(powers(caster,'guidance')[0].stat,'cha');
  const state=K.replay(lib,h,r.steps,r.mods);
  assert.deepEqual(state.featureSlots,[{id:'spiritual-weapon',origin,earned:1,rank:2}]);
  const next=K.options(lib,{...h,level:4},r.steps);
  assert.equal(next.replaceBonus[0].from,'spiritual-weapon');
  wrong(r,t=>{t.policy.choice=null});
  checks.push({actor,origin,choice,choices,retained:state.featureSlots});
}
function featureBook(actor,school,id,at){
  const r=wizard(actor),libView=L.view(lib,{...r.policy,level:at}),current=r.book.actor;
  const skip=new Set([...r.book.learned[0],id]);
  const subclass='school-of-'+school;
  r.school={actor,verified:true,id:subclass};
  for(let level=2;level<=at;level++){
    const cantrips=current.cantrips.concat(level>=4?['ray-of-frost']:[],level>=10?['prestidigitation']:[]);
    const available=libView.entries.filter(s=>s.classes.includes('wizard')&&s.level>=1&&
      s.level<=Math.ceil(level/2)&&!skip.has(s.id)).slice(0,2).map(s=>s.id);
    available.forEach(x=>skip.add(x));
    r.book=P.advance(libView,r.book,{...current,level,subclass,cantrips},available);
    r.policy.level=level;
    if(level===at-1)assert(!X.rebuild(lib,r).lists.learned.includes(id));
  }
  const p=X.rebuild(lib,r);assert(p.lists.learned.includes(id));assert(!powers(p,id).length);
  assert.deepEqual(p,X.rebuild(lib,cold(r)));
  const ref=lib.reference(id);
  refuse(()=>P.copy(libView,r.book,{kind:'spellbook',ref},{bookAvailable:true,copper:50000,minutes:5000}));
  const prepared=[id,...p.lists.learned.filter(x=>x!==id)].slice(0,at+3);
  const {state,minutes}=P.prepare(libView,r.book,prepared,{kind:'long-rest',complete:true,bookAvailable:true,minutes:200});
  const q=X.rebuild(lib,{...r,book:state});assert(powers(q,id).every(g=>g.mode==='slot'));
  assert(powers(q,id).length);
  const earlier=cold(r);earlier.book.learned[at-2][0]=id;
  assert.equal(X.rebuild(lib,earlier).lists.learned.filter(x=>x===id).length,1);
  checks.push({actor,school,level:at,id,book:p.lists.learned.length,minutes,slots:powers(q,id).map(t=>t.rank)});
}
function prepare(r,active){
  const {policy:h,mods}=r;
  const {actor,cls,level,subclass}=h;
  const choices=active.filter(t=>t.access==='known'&&t.count);
  const bonus=active.filter(t=>t.access==='known'&&!t.count).flatMap(t=>t.spells);
  const always=active.filter(t=>t.access==='always-prepared'&&!t.count).flatMap(t=>t.spells);
  const extras=r.bonusCantrips=choices.map(t=>t.spells.slice(0,t.count));
  if(subclass==='subclass-scag-cleric-arcana'){
    r.mastery={actor,verified:true,earned:17,picks:['chain-lightning','forcecage']};
    always.push(...r.mastery.picks);
  }
  if(subclass==='subclass-tce-druid-stars')r.starMap={actor,verified:true,held:true,instance:'chart-one'};
  const skip=new Set([...extras.flat(),...bonus,...always]);
  const view=L.view(lib,h),eligible=view.entries.filter(s=>s.classes.includes(cls)&&!skip.has(s.id));
  const cantrips=eligible.filter(t=>!t.level).slice(0,{cleric:5,druid:4,artificer:4,paladin:0}[cls]).map(t=>t.id);
  const cap=Math.floor(level/(['artificer','paladin'].includes(cls)?2:1))+
    mods[cls==='paladin'?'cha':cls==='artificer'?'int':'wis'];
  const prepared=eligible.filter(t=>t.level>=1&&t.level<=5).slice(0,cap).map(t=>t.id);
  assert.equal(prepared.length,cap);
  assert.deepEqual(X.mandatory(lib,h,r.mastery),sorted(always));
  r.book=P.create(view,{actor,cls,level,subclass,mods,always,cantrips},{prepared});
  const p=X.rebuild(lib,cold(r));
  assert.deepEqual(sorted(p.lists.always),sorted(always));
  for(const id of [...extras.flat(),...bonus,...always]){
    assert(powers(p,id).length,subclass+' '+id);
    assert(powers(p,id).every(g=>g.stat===p.ability));
  }
  if(always.length)wrong(r,c=>c.book.actor.always.pop());
  if(extras.length)wrong(r,c=>c.bonusCantrips[0].push('acid-splash'));
  if(r.mastery){
    wrong(r,c=>{delete c.mastery});
    wrong(r,c=>{c.mastery.actor='moved'});
    for(const id of ['light','blade-barrier','forcecage','dispel-magic']){
      wrong(r,c=>{c.book.actor.always.splice(-2,1,id);c.mastery.picks[0]=id});
    }
    wrong(r,c=>{c.mastery.earned=16});
    wrong(r,c=>{c.book.prepared[0]='chain-lightning'});
  }
  if(r.starMap){
    wrong(r,c=>{delete c.starMap});wrong(r,c=>{c.starMap.actor='other'});
    const grant=powers(p,'guiding-bolt').find(t=>t.mode==='use');
    let used=p;
    for(let i=0;i<p.proficiency;i++)used=A.spend(used,grant);
    refuse(()=>A.spend(used,grant));
    assert(powers(used,'guiding-bolt').some(g=>g.mode==='slot'));
    const balances=R.record(R.begin(p),used,0);
    const down=cold(r);down.starMap.held=false;
    const absent=R.restore(X.rebuild(lib,down),balances);
    for(const id of ['guiding-bolt','guidance'])assert(!powers(absent,id).length);
    const restored=R.restore(p,R.record(balances,absent,1));
    assert.equal(restored.pools[grant.pool].remaining,0);
  }
  if(subclass==='subclass-phb-druid-moon'){
    const grant=powers(p,'alter-self');assert.equal(grant.length,1);
    assert.equal(grant[0].pool,null);assert.equal(grant[0].rank,2);
    assert.deepEqual(A.spend(p,grant[0]),p);
  }
  return {always,extra:[...extras.flat(),...bonus],limit:cap};
}
function compare(actor,g,choice){
  const routes=g.routes.filter(t=>!t.set||t.option===choice);
  const r=record(actor,g.class,Math.max(1,...routes.map(t=>t.min)),g.id);
  const h=Object.assign(r.policy,{choice,books});
  const known=['bard','sorcerer','warlock','ranger'].includes(g.class);
  if(!known)h.level=17;
  const steps=sorted(routes.map(t=>t.min).flatMap(n=>n>1?[n-1,n]:[n]));
  for(const level of steps){
    const actual=L.lists(lib,{...h,level}),rows=routes.filter(t=>!t.count&&t.min<=level);
    for(const key of ['always','bonus','cantrips']){
      const ids=rows.filter(t=>t.access===(key==='always'?'always-prepared':'known')).flatMap(t=>t.spells)
        .filter(id=>key==='always'||(key==='cantrips')===(lib.lookup(id).level===0));
      assert.deepEqual(actual[key],sorted(ids),h.subclass+' '+level+' '+key);
    }
    for(const t of rows.filter(t=>t.access==='expanded-choice'))for(const id of t.spells)
      assert(actual.options.includes(id),g.id+' '+id);
  }
  let detail;
  if(known){
    const reserved=routes.filter(t=>t.access==='known'&&!t.count).flatMap(t=>t.spells);
    const optionSets=[];
    for(let i=1,history=r.steps=[];i<=h.level;i++){
      const p=K.options(lib,h,history),skip=ids=>ids.filter(id=>!reserved.includes(id));
      const k=pick({...p,school:skip(p.school),cantripOptions:skip(p.cantripOptions)});
      if(p.secrets)k.secrets=skip(p.secrets.options).filter(id=>!lib.lookup(id).classes.includes('bard')).slice(0,2);
      history.push(k);
      if(steps.includes(i))optionSets.push({level:i,bonus:p.bonus,cantrips:p.bonusCantrips,
        expanded:routes.filter(t=>t.min===i&&t.access==='expanded-choice').flatMap(t=>t.spells)});
    }
    const q=X.rebuild(lib,cold(r));
    for(const id of reserved)assert(powers(q,id).length,id);
    detail={optionSets};
    if(g.id==='subclass-xge-sorcerer-divine-soul')divine(g,actor,choice);
  }else detail=prepare(r,routes);
  if(g.source!=='phb')wrong(r,c=>{c.policy.books=books.filter(b=>b!==g.source)});
  if(choice)wrong(r,c=>{c.policy.choice='no-such-choice'});
  rows.push({actor,id:g.id,choice,steps:steps.sort((a,b)=>a-b),...detail});
}
for(const g of groups){
  if(g.review||!['bard','sorcerer','ranger','warlock','paladin','artificer','druid','cleric'].includes(g.class)||
    g.routes.some(t=>t.access==='special-use')){
    excluded.push({id:g.id,reason:g.review??'separate school, special use or noncaster'});continue;
  }
  const choices=sorted(g.routes.filter(t=>t.set).map(t=>t.option));
  for(const actor of ['hero','ally'])for(const choice of choices.length?choices:[null]){
    try{compare(actor,g,choice)}catch(err){console.error(g.id,actor,choice);throw err}
  }
}
for(const actor of ['hero','ally']){
  featureBook(actor,'necromancy','animate-dead',6);
  featureBook(actor,'transmutation','polymorph',10);
}
console.log(JSON.stringify({edition:lib.edition,revision:L.digest,groups:new Set(rows.map(t=>t.id)).size,
  variants:rows.length/2,refused,excluded,rows,checks},null,2));
