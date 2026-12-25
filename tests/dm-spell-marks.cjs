'use strict';
const assert=require('node:assert/strict'),lib=require('./spell-source-join.cjs');
const X=require('../campaign/dm-spell-access.cjs'),K=require('../campaign/dm-spell-learning.cjs');
const L=require('../campaign/dm-spell-lists.cjs'),T=require('../campaign/dm-spell-traits.cjs');
const A=require('../campaign/spell-access.cjs'),R=require('../campaign/dm-spell-rights.cjs');
const {record,wizard}=require('./dm-spell-access.cjs'),cold=x=>JSON.parse(JSON.stringify(x));
const groups=require('../campaign/dm-spell-grants.json').groups.filter(g=>g.id.startsWith('race-erlw-'));
const rows=[],selection=[];
let refused=0;const reject=f=>{assert.throws(f);refused++};
function attach(r,group){
  r.policy.mark={group,actor:r.policy.actor,since:1,verified:true,sourceAllowed:true};
  r.policy.books=['erlw','xge'];
  r.mods={...r.mods,dex:2};
  if(r.book)r.book.actor.mods=r.mods;
  return r;
}
function origin(actor,g){
  const group=g.id,key=group.split('-').at(-1);
  const school=g.routes.filter(t=>t.access==='expanded-choice');
  const direct=g.routes.filter(t=>t.access!=='expanded-choice');
  const r=attach(record(actor,'fighter',1),group);
  const bad=mutate=>{const c=cold(r);mutate(c);reject(()=>X.rebuild(lib,c))};
  bad(c=>{c.policy.mark.actor='wrong'});
  bad(c=>{c.policy.mark.since=2});
  bad(c=>{c.policy.mark.sourceAllowed=false});
  bad(c=>{c.policy.books=[]});
  bad(c=>{c.ancestry='race-phb-elf-drow'});
  bad(c=>{c.origins=[{actor,group:'race-phb-gnome-forest',verified:true,since:1}]});
  const expected=[];
  let ledger;
  for(const level of [1,2,3]){
    r.policy.level=level;
    const p=X.rebuild(lib,cold(r));
    const powers=direct.filter(t=>t.min<=level).flatMap(t=>t.spells).filter(id=>id!=='magic-weapon');
    if(level===3&&['warding','storm'].includes(key))powers.push(key==='warding'?'arcane-lock':'gust-of-wind');
    assert.deepEqual(p.grants.map(t=>t.id).sort(),powers.sort());
    assert.equal(p.ability,null);
    if(level===1)ledger=R.begin(p);
    let current=R.restore(p,ledger);
    for(const t of p.grants){
      const id=t.id,base=lib.lookup(id).level;
      assert.equal(t.provider,group);assert.equal(t.rank,base);
      assert.equal(t.stat,key==='detection'?'wis':direct[0].ability);
      if(base===0){assert.equal(t.mode,'cantrip');continue}
      const b=p.pools[t.pool];
      assert.equal(t.mode,'use');assert.equal(b.max,1);
      const reset=key==='handling'||id==='comprehend-languages'?'short':'long';
      assert.equal(b.reset,reset);
      const spec={verbal:true,somatic:true,material:{id:'control'}};
      const waived=['warding','detection','handling'].includes(key);
      const before=T.components(p,t,spec);
      assert.equal(!before.material,waived);
      if(!A.funding(current,id).length){assert(level>1&&direct.some(x=>x.spells.includes(id)&&x.min===1));continue}
      current=A.spend(current,t);
      reject(()=>A.spend(current,t));
      if(waived)reject(()=>T.components(current,t,spec));
    }
    ledger=R.record(ledger,current,ledger.serial);
    expected.push({level,rights:p.grants.map(({id,rank,stat,pool})=>[id,rank,stat,pool?p.pools[pool].reset:null])});
  }
  const p=X.rebuild(lib,r);
  for(const kind of ['short','long']){
    const event={actor,id:'recovery-'+kind,kind,outcome:'complete',serial:ledger.serial,edition:lib.edition};
    const recovered=R.recover(ledger,event);
    assert.deepEqual(R.recover(recovered,event),recovered);
    const restored=R.restore(p,recovered);
    for(const b of Object.values(restored.pools))assert.equal(b.remaining,Number(kind==='long'||b.reset==='short'));
  }
  const lists=[];
  for(const [cls,steps] of [['cleric',[1,3,5,7,9]],['warlock',[1,3,5,7,9]],['paladin',[2,5,9,13,17]]]){
    for(const [i,n] of steps.entries())for(const level of n===1?[1]:[n-1,n]){
      const h={...r.policy,cls,level},plain={...h};delete plain.mark;
      const base=L.lists(lib,plain).options;
      const marked=L.lists(lib,h).options;
      const extra=school.filter(t=>t.rank<=i+Number(n===level)).flatMap(t=>t.spells);
      assert.deepEqual(marked,[...new Set([...base,...extra])].sort());
      if(n===level)lists.push({cls,level,rank:i+1,ids:extra.filter(id=>!base.includes(id))});
    }
  }
  rows.push({actor,group,expected,lists});
}
for(const actor of ['hero','ally']){
  for(const g of groups)origin(actor,g);
  const group='race-erlw-halfling-mark-of-healing';
  const w=attach(wizard(actor),group);w.book.learned[0][0]='cure-wounds';w.book.prepared[0]='cure-wounds';
  const k=attach(record(actor,'sorcerer',1),group);
  k.steps=[{level:1,cantrips:['acid-splash','fire-bolt','light','minor-illusion'],learn:['cure-wounds','sleep']}];
  for(const r of [w,k]){
    const p=X.rebuild(lib,r),t=A.funding(p,'cure-wounds');
    assert.equal(t.length,2);
    assert.deepEqual(t.map(g=>g.stat),[r.policy.cls==='wizard'?'int':'cha','wis']);
    for(const grant of t)assert.equal(A.funding(A.spend(p,grant),'cure-wounds').find(x=>x.provider!==grant.provider).id,'cure-wounds');
    const gone=cold(r);delete gone.policy.mark;reject(()=>X.rebuild(lib,gone));
    selection.push({actor,cls:r.policy.cls,routes:t});
  }
  const low=attach(record(actor,'sorcerer',1),group);
  assert(!K.options(lib,low.policy,[]).any.includes('lesser-restoration'));
}
assert.equal(groups.length,13);
console.log(JSON.stringify({edition:lib.edition,revision:L.digest,groups:groups.length,seats:rows.length,
  refused,selection,rows},null,2));
