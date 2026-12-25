'use strict';
const assert=require('node:assert/strict'),lib=require('./spell-source-join.cjs');
const X=require('../campaign/dm-spell-access.cjs'),T=require('../campaign/dm-spell-traits.cjs');
const {record,known}=require('./dm-spell-access.cjs');
const A=require('../campaign/spell-access.cjs'),R=require('../campaign/dm-spell-rights.cjs');
const {site,commit}=require('./dm-spell-ceremony.cjs');
const nature=require('../campaign/spell-levels/5/commune-with-nature.cjs');
const cold=x=>JSON.parse(JSON.stringify(x)),rows=[],payments=[];
const groups=[
  ['optionalfeature-phb-pact-of-the-chain','warlock',3,['find-familiar']],
  ['xml-primal-awareness','ranger',3,['speak-with-animals','beast-sense','speak-with-plants','locate-creature','commune-with-nature']],
  ['subclass-phb-barbarian-totem-warrior','barbarian',3,['beast-sense','speak-with-animals','commune-with-nature']],
  ['subclass-xge-barbarian-ancestral-guardian','barbarian',10,['augury','clairvoyance'],true],
  ['subclass-bgg-barbarian-giant','barbarian',3,['druidcraft','thaumaturgy'],true],
  ['subclass-xge-fighter-arcane-archer','fighter',3,['prestidigitation','druidcraft'],true],
  ['subclass-tce-fighter-psi-warrior','fighter',18,['telekinesis']]
];
let refused=0;
function fail(f){assert.throws(f);refused++}
function attach(actor,g,level,selection){
  const [group,cls,since]=g;
  const r=['warlock','ranger'].includes(cls)?known(actor,cls,level):record(actor,cls,level);
  r.policy.books=['tce','xge','bgg'];
  r.pathGrants={actor,group,verified:true,earned:true,since,
    ...(cls==='barbarian'?{raging:false}:{}),...(selection?{selection}:{}),
    ...(cls==='warlock'?{pact:'chain'}:cls==='ranger'?{replaces:'primeval-awareness'}:{})};
  return r;
}
for(const actor of ['hero','ally'])for(const g of groups){
  const [group,cls,since,ids,single]=g;
  const primal=cls==='ranger',totem=group.endsWith('totem-warrior');
  const steps=primal?[3,4,5,8,9,12,13,16,17]:totem?[3,9,10]:[since];
  for(const selection of single?ids:[undefined])for(const level of steps){
    const r=attach(actor,g,level,selection),before=cold(r);
    const p=X.rebuild(lib,r);assert.deepEqual(r,before);
    assert.deepEqual(X.rebuild(lib,cold(r)),p);
    const offers=p.grants.filter(t=>t.provider===group);
    const selected=single?[selection]:primal?ids.slice(0,[3,5,9,13,17].filter(n=>n<=level).length):
      totem&&level<10?ids.slice(0,2):ids;
    assert.deepEqual([...new Set(offers.map(t=>t.id))].sort(),selected.slice().sort());
    if(totem)assert(offers.every(t=>t.mode==='ritual'&&t.stat===null&&t.pool===null));
    if(cls==='warlock'){
      assert.deepEqual(offers.map(t=>t.mode),['ritual','slot']);
      assert.equal(offers[1].pool,'pact');
    }
    if(primal)for(const id of selected){
      assert.equal(offers.filter(t=>t.id===id&&t.mode==='use').length,1);
      assert(A.funding(p,id).some(t=>t.mode==='slot'));
    }
    for(const t of offers.filter(t=>t.mode==='use')){
      const paid=A.spend(p,t);fail(()=>A.spend(paid,t));
      const receipt=R.record(R.begin(p),paid,0);
      if(!primal){
        const spec={verbal:true,somatic:true,material:{id:'test'}};
        const parts=T.components(p,t,spec);
        assert.equal(!parts.material,true);assert.equal(!parts.verbal,cls==='fighter');
        fail(()=>T.components(paid,t,spec));
      }
      if(group.endsWith('ancestral-guardian')){
        const other=attach(actor,g,level,ids.find(id=>id!==selection));
        const alternate=X.rebuild(lib,other);
        assert(!A.funding(R.restore(alternate,receipt),other.pathGrants.selection).length);
        const refreshed=R.recover(receipt,{actor,edition:p.edition,kind:'short',id:'rest',
          outcome:'complete',serial:receipt.serial});
        assert.equal(A.funding(R.restore(alternate,refreshed),other.pathGrants.selection).length,1);
      }
    }
    if(level===since){
      const bad=mutate=>{const z=cold(r);mutate(z);fail(()=>X.rebuild(lib,z))};
      bad(z=>z.pathGrants.earned=false);bad(z=>z.pathGrants.verified=false);
      bad(z=>z.pathGrants.actor='wrong');bad(z=>z.pathGrants.selection='lightning-bolt');
      bad(z=>z.pathGrants.since--);
      fail(()=>X.rebuild(lib,attach(actor,g,since-1,selection)));
      if(cls==='barbarian')bad(z=>z.pathGrants.raging=true);
      if(cls==='warlock')bad(z=>z.pathGrants.pact='tome');
      if(primal)bad(z=>z.pathGrants.replaces=null);
    }
    if(totem&&level===10||primal&&level===17){
      const f=site(nature,actor);
      const t=offers.find(o=>o.id===nature.id&&o.mode!=='slot');
      Object.assign(f.q,{mode:t.mode,provider:group});
      f.s.casters[actor]={...p,components:f.s.casters[actor].components};
      Object.assign(f.a,{environment:'outdoors',measured:true,facts:[{key:'landmark',topic:'land',
        selected:true,permitted:true,witness:actor,accurate:true,feet:100,words:'A low hill'}]});
      const after=commit(f);
      const seconds=after.clock-f.s.clock;
      assert.equal(seconds,totem?660:60);
      assert.deepEqual(after.casters[actor].pools,A.spend(p,t).pools);
      payments.push({actor,group,seconds,mode:t.mode});
    }
    rows.push({actor,group,level,selection,grants:offers});
  }
}
console.log(JSON.stringify({edition:lib.edition,groups:groups.length,refused,payments,rows},null,2));
