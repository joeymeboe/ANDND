'use strict';
const assert=require('node:assert/strict');
const X=require('../campaign/dm-spell-access.cjs');
const T=require('../campaign/dm-spell-traits.cjs');
const A=require('../campaign/spell-access.cjs');
const R=require('../campaign/dm-spell-rights.cjs');
const C=require('../game/spell-components.js');
const {library:lib}=require('./spell-engine/pilot.cjs');
const {record,known,host}=require('./dm-spell-access.cjs');
const {setup,point}=require('./dm-spell-instant.cjs');
const mist=require('../campaign/spell-levels/2/misty-step.cjs');
const cold=x=>JSON.parse(JSON.stringify(x));
const moon='scag-half-elf-variant-moon-elf-or-sun-elf-descent';
const matrix={
  [moon]:['int',[[1,'fire-bolt',0]]],
  'scag-half-elf-variant-drow-descent':['cha',[[1,'dancing-lights',0],[3,'faerie-fire',1],[5,'darkness',2]]],
  'dmg-elf-eladrin':['cha',[[1,'misty-step',2,'short']]],
  'vgm-firbolg':['wis',[[1,'detect-magic',1,'short'],[1,'disguise-self',1,'short']]],
  'vgm-yuan-ti-pureblood':['cha',[[1,'poison-spray',0],[3,'suggestion',2]]],
  'mtf-gith-githyanki':['int',[[3,'jump',1],[5,'misty-step',2]]],
  'mtf-gith-githzerai':['wis',[[3,'shield',1],[5,'detect-thoughts',2]]],
  'egw-elf-pallid':['wis',[[3,'sleep',1]]],
  'egw-halfling-lotusden':['wis',[[1,'druidcraft',0],[3,'entangle',1],[5,'spike-growth',2]]],
  'wbtw-fairy':['int',[[1,'druidcraft',0],[3,'faerie-fire',1],[5,'enlarge-reduce',2]]],
  'vrgr-hexblood':['wis',[[1,'disguise-self',1],[1,'hex',1]]],
  'mot-triton':['cha',[[1,'fog-cloud',1],[3,'gust-of-wind',2],[5,'wall-of-water',3]]]
};
const flexible=['wbtw-fairy','vrgr-hexblood'];
const held=['vgm-aasimar','dmg-aasimar','dmg-gnome-deep','aag-astral-elf','mtf-dwarf-duergar',
  'scag-tiefling-variant-hellfire','scag-tiefling-variant-infernal-legacy'];
function fixture(actor,key,level=5,character=record(actor,'fighter',level)){
  const group='race-'+key,books=[key.split('-')[0]];
  if(key==='mot-triton')books.push('vgm');
  const r=cold(character);
  r.policy.books.push(...books);
  r.origins=[{actor,group,verified:true,since:1}];
  if(flexible.includes(key))r.origins[0].ability=matrix[key][0];
  if(key===moon)Object.assign(r.origins[0],{choice:'cantrip',descent:'sun',picks:['fire-bolt']});
  return r;
}
function verify(){
  const rows=[],slots=[],casts=[];
  let profiles=0,denials=0;
  const deny=f=>{assert.throws(f);denials++};
  for(const actor of ['hero','ally']){
    const other=actor==='hero'?'ally':'hero';
    for(const [key,[stat,expected]] of Object.entries(matrix)){
      const group='race-'+key;
      for(const level of [1,2,3,4,5]){
        const r=fixture(actor,key,level),saved=cold(r);
        const p=X.rebuild(lib,r);profiles++;
        assert.deepEqual(p,X.rebuild(lib,cold(r)));assert.deepEqual(r,saved);
        const available=expected.filter(([min])=>level>=min);
        assert.deepEqual(p.grants.map(t=>[t.id,t.rank]),available.map(([,id,rank])=>[id,rank]));
        for(const [i,g] of p.grants.entries()){
          const [minimum,id,rank,reset='long']=available[i],attack=p.proficiency+r.mods[stat];
          assert.deepEqual([g.provider,g.stat,g.attack,g.dc,g.mode],[group,stat,attack,attack+8,rank?'use':'cantrip']);
          if(level!==minimum)continue;
          rows.push({actor,group,id,level,rank,stat,reset:rank?reset:null});
          if(!rank){
            assert.equal(g.pool,null);assert.equal(A.spend(p,g),p);continue;
          }
          assert.deepEqual(p.pools[g.pool],{rank,spell:id,reset,remaining:1,max:1});
          const paid=A.spend(p,g);
          deny(()=>A.spend(paid,g));deny(()=>A.spend(p,{...g,rank:rank+1}));
          for(const t of p.grants)if(t.id!==id)
            assert.deepEqual(A.funding(paid,t.id),A.funding(p,t.id));
          const before=R.record(R.begin(p),paid,0);
          for(const [kind,outcome] of [['long','cancel'],['short','complete'],['long','complete']]){
            const e={kind,outcome,actor,edition:p.edition,id:'rest',serial:1};
            const after=R.recover(before,e);
            assert.deepEqual(R.recover(cold(after),e),after);
            assert.equal(A.funding(R.restore(p,after),id).length,
              Number(outcome==='complete'&&(kind==='long'||reset==='short')));
          }
          const spec={verbal:true,somatic:true,material:{id:'test'}};
          const result=T.components(p,g,spec);
          if(key.startsWith('mtf-')||key.startsWith('egw-')){
            const all=key.startsWith('mtf-');
            assert.deepEqual(result,all?{}:{verbal:true,somatic:true});
            deny(()=>T.components(paid,g,spec));
            deny(()=>T.components(p,{...g,stat:'con'},spec));
            deny(()=>T.components(p,{...g,attack:99},spec));
            const signer={...p,components:{armorProficient:true,items:[],focusTypes:[],
              canSpeak:!all,freeHands:all?0:1}};
            C.plan(signer,result);deny(()=>C.plan(signer,spec));
            if(!all){
              signer.components.canSpeak=false;deny(()=>C.plan(signer,result));
            }
          }else assert.equal(result,spec);
        }
      }
      for(const patch of [{actor:other},{since:2},{verified:false},{rank:3},{picks:['bless']},{ability:'str'}]){
        const r=fixture(actor,key);
        Object.assign(r.origins[0],patch);deny(()=>X.rebuild(lib,r));
      }
      const r=fixture(actor,key);
      deny(()=>X.rebuild(lib,{...r,ancestry:'race-phb-tiefling'}));
      deny(()=>X.rebuild(lib,{...r,origins:[...r.origins,...r.origins]}));
      deny(()=>X.rebuild(lib,{...r,policy:{...r.policy,books:[]}}));
    }
    for(const key of held)deny(()=>X.rebuild(lib,fixture(actor,key)));
    const alias=fixture(actor,'mot-triton');
    alias.policy.books=['mot'];deny(()=>X.rebuild(lib,alias));
    alias.policy.books=['vgm'];deny(()=>X.rebuild(lib,alias));
    const moonElf=fixture(actor,moon);
    moonElf.origins[0].descent='moon';
    assert.equal(X.rebuild(lib,moonElf).grants[0].id,'fire-bolt');
    for(const patch of [{descent:'drow'},{choice:'weapon'},{picks:['guidance']},
      {picks:[]},{picks:['light','fire-bolt']}]){
      const bad=cold(moonElf);Object.assign(bad.origins[0],patch);deny(()=>X.rebuild(lib,bad));
    }
    moonElf.origins[0].picks=['mind-sliver'];
    assert.equal(X.rebuild(lib,moonElf).grants[0].stat,'int');
    moonElf.policy.books=['scag'];deny(()=>X.rebuild(lib,moonElf));
    for(const [cls,n] of [['sorcerer',5],['warlock',11]]){
      const base=known(actor,cls,n);
      for(const key of flexible)for(const stat of ['int','wis','cha']){
        const r=fixture(actor,key,n,base);r.origins[0].ability=stat;
        const p=X.rebuild(lib,r),group=r.origins[0].group;
        for(const [,id,rank] of matrix[key][1]){
          if(!rank)continue;
          const offers=A.funding(p,id).filter(o=>o.provider===group);
          const list=cls==='warlock'?[5]:[1,2,3].filter(n=>n>=rank);
          assert.deepEqual(offers.map(o=>o.rank),[rank,...list]);
          assert.deepEqual(offers.map(o=>o.mode),['use',...list.map(()=>'slot')]);
          assert(offers.every(o=>o.stat===stat));
          const [one,...extra]=offers;
          const exhausted=A.spend(p,one);
          assert.deepEqual(A.funding(exhausted,id).filter(o=>o.provider===group),extra);
          for(const t of extra){
            assert.equal(t.pool,cls==='warlock'?'pact':'slot-'+t.rank);
            const after=A.spend(p,t);assert.deepEqual(after.pools[one.pool],p.pools[one.pool]);
            assert.equal(after.pools[t.pool].remaining,p.pools[t.pool].remaining-1);
            deny(()=>A.spend(p,{...t,rank:6}));
          }
          slots.push({actor,group,stat,id,cls,uses:one.rank,slotRanks:list});
        }
      }
      const restricted=fixture(actor,'mtf-gith-githyanki',n,base);
      assert(X.rebuild(lib,restricted).grants.filter(g=>g.provider===restricted.origins[0].group)
        .every(g=>g.mode==='use'));
    }
    // One spell, two rules for speech and recovery. Pay using the host
    // and the actual movement handler, retaining the other actor's balance.
    for(const key of ['dmg-elf-eladrin','mtf-gith-githyanki']){
      const silent=key.startsWith('mtf-'),r=fixture(actor,key);
      const h=host({[actor]:r,[other]:record(other,'fighter',1)});
      const {s,q,engine}=setup(mist,actor,2,'room');
      s.spellItems=[];s.spellAwards=[];
      const [offer]=X.query(lib,h,actor,mist.id).routes;
      const p=X.project(lib,h,offer);
      p.components={armorProficient:true,items:[],focusTypes:[],canSpeak:false,freeHands:0};
      s.casters[actor]=p;
      Object.assign(q,{mode:'use',provider:offer.provider,targets:[],decision:s.localChoice.token});
      Object.assign(s.localChoice,{kind:'destination',place:'room',position:point(6),landAllowed:true,arrivalReviewed:true});
      if(!silent){deny(()=>engine.quote(s,q));p.components.canSpeak=true}
      const quote=engine.quote(s,q),draw=()=>assert.fail('unexpected draw');
      const commit=s=>engine.commit(s,q,quote,null,draw);
      const result=commit(s);assert.deepEqual(result,commit(cold(s)));
      assert.deepEqual(result.units[actor].position,point(6));
      assert.equal(result.turn.actions,1);assert.equal(result.turn.bonus,false);
      const settled=X.settle(lib,h,offer,s,result,draw).host;
      assert.equal(X.query(lib,settled,actor,mist.id).routes.length,0);
      assert.deepEqual(settled.balances[other],h.balances[other]);
      deny(()=>X.project(lib,settled,offer));
      const blocked=cold(s);blocked.localChoice.landAllowed=false;deny(()=>commit(blocked));
      casts.push({actor,group:offer.provider,id:offer.id,silent,reset:p.pools[quote.pool].reset});
    }
  }
  return {revision:29,edition:lib.edition,groups:Object.keys(matrix).length,profiles,denials,rows,slots,casts};
}
if(require.main===module)console.log(JSON.stringify(verify(),null,2));
module.exports={verify};
