'use strict';
// Earned 2014 ancestries, independently enumerated from acquisition records.
// Tests the access and debit boundary only. No effect or world permissions.
const assert=require('node:assert/strict');
const T=require('../campaign/dm-spell-traits.cjs');
const L=require('../campaign/dm-spell-lists.cjs');
const H=require('../campaign/dm-spell-lineage.cjs');
const A=require('../campaign/spell-access.cjs');
const X=require('../campaign/dm-spell-access.cjs');
const C=require('../game/spell-components.js');
const {record,host}=require('./dm-spell-access.cjs');
const {library:lib}=require('./spell-engine/pilot.cjs');
const matrix={
  'mtf-tiefling-asmodeus':[['thaumaturgy',0],['hellish-rebuke',2],['darkness',2]],
  'mtf-tiefling-baalzebul':[['thaumaturgy',0],['ray-of-sickness',2],['crown-of-madness',2]],
  'mtf-tiefling-dispater':[['thaumaturgy',0],['disguise-self',1],['detect-thoughts',2]],
  'mtf-tiefling-fierna':[['friends',0],['charm-person',2],['suggestion',2]],
  'mtf-tiefling-glasya':[['minor-illusion',0],['disguise-self',1],['invisibility',2]],
  'mtf-tiefling-levistus':[['ray-of-frost',0],['armor-of-agathys',2],['darkness',2]],
  'mtf-tiefling-mammon':[['mage-hand',0],['tensers-floating-disk',1],['arcane-lock',2]],
  'mtf-tiefling-mephistopheles':[['mage-hand',0],['burning-hands',2],['flame-blade',2]],
  'mtf-tiefling-zariel':[['thaumaturgy',0],['searing-smite',2],['branding-smite',2]],
  'scag-tiefling-variant-devils-tongue':[['vicious-mockery',0],['charm-person',2],['enthrall',2]],
  'vgm-triton':[['fog-cloud',1],['gust-of-wind',2],['wall-of-water',3]],
  'vgm-aasimar-protector':[['light',0]],
  'vgm-aasimar-fallen':[['light',0]],
  'vgm-aasimar-scourge':[['light',0]]
};
const cold=o=>JSON.parse(JSON.stringify(o));
function fixture(actor,id,level=5){
  const r=record(actor,'fighter',level);
  r.policy.books=[id.split('-')[0]];
  r.origins=[{group:'race-'+id,actor,verified:true,since:1}];
  return r;
}
function verify(){
  const rows=[],recovery=[];
  let denials=0,profiles=0;
  const deny=f=>{assert.throws(f);denials++};
  for(const actor of ['hero','ally']){
    const other=actor==='hero'?'ally':'hero';
    for(const [id,spells] of Object.entries(matrix)){
      const k='race-'+id;
      for(let level=1;level<=5;level++){
        const r=fixture(actor,id,level),snapshot=cold(r);
        const p=X.rebuild(lib,r);
        assert.deepEqual(r,snapshot);assert.deepEqual(p,X.rebuild(lib,cold(r)));profiles++;
        const expected=spells.filter((_,i)=>level>=1+i*2);
        assert.deepEqual(p.grants.map(g=>[g.id,g.rank]),expected);
        assert.equal(Object.keys(p.pools).length,expected.filter(([,rank])=>rank).length);
        for(const [i,g] of p.grants.entries()){
          const attack=p.proficiency+r.mods.cha;
          assert.deepEqual([g.stat,g.provider,g.attack,g.dc,g.mode],['cha',k,attack,attack+8,g.rank?'use':'cantrip']);
          if(!g.rank){
            assert.equal(g.pool,null);
            assert.equal(A.spend(p,g),p);
          }else{
            assert.equal(g.pool,k+'-'+g.id);
            assert.deepEqual(p.pools[g.pool],{spell:g.id,max:1,remaining:1,rank:g.rank,
              reset:g.id==='tensers-floating-disk'?'short':'long'});
          }
          if(level!==1+2*i)continue;
          const paid=A.spend(p,g);
          if(g.rank){
            assert.equal(A.funding(paid,g.id).length,0);
            deny(()=>A.spend(paid,g));
            deny(()=>A.spend(p,{...g,rank:g.rank===1?2:1}));
            deny(()=>A.spend(p,{...g,mode:'slot'}));
          }
          for(const t of p.grants)if(t.id!==g.id)
            assert.deepEqual(A.funding(paid,t.id),A.funding(p,t.id));
          rows.push({actor,group:k,level,id:g.id,rank:g.rank,ability:g.stat,reset:p.pools[g.pool]?.reset??null});
        }
      }
      for(const patch of [{actor:other},{since:2},{verified:false},{picks:[]},{rank:7},{ability:'int'}]){
        const r=fixture(actor,id);
        Object.assign(r.origins[0],patch);deny(()=>X.rebuild(lib,r));
      }
      const r=fixture(actor,id);
      deny(()=>X.rebuild(lib,{...r,ancestry:'race-phb-elf-drow'}));
      deny(()=>X.rebuild(lib,{...r,origins:[...r.origins,...fixture(actor,'vgm-triton').origins]}));
      deny(()=>X.rebuild(lib,{...r,policy:{...r.policy,books:[]}}));
      const forged=L.get(k);forged.routes[0].ability='int';
      assert.throws(()=>H.apply(forged,r.origins[0],5,{}),/Lineage access: fixed selection/);denials++;
    }
    // A parent is not a variant. Similar spell lists cannot silently migrate.
    for(const unearned of ['vgm-aasimar','mpmm-triton','mot-triton','scag-tiefling-variant-infernal-legacy',
      'scag-tiefling-variant-hellfire','mtf-tiefling-baalzebub']){
      const r=fixture(actor,unearned);deny(()=>X.rebuild(lib,r));
    }
    // One spell has two legitimate origins with distinct DCs and costs.
    const fierce=fixture(actor,'mtf-tiefling-fierna');
    const b=A.derive(lib,{actor,level:5,cls:'wizard',mods:fierce.mods,learned:['charm-person'],prepared:['charm-person']});
    const joined=T.bind(lib,b,{...fierce,...fierce.policy}),fund=A.funding(joined,'charm-person');
    assert.deepEqual(fund.map(g=>[g.stat,g.rank,g.mode,g.dc]),[
      ['int',1,'slot',14],['int',2,'slot',14],['int',3,'slot',14],['cha',2,'use',13]]);
    assert.deepEqual(A.funding(A.spend(joined,fund[3]),'charm-person'),fund.slice(0,3));
    assert.deepEqual(A.funding(A.spend(joined,fund[1]),'charm-person').at(-1),fund[3]);
    const r=fixture(actor,'mtf-tiefling-mammon');
    const records={[actor]:r,[other]:fixture(other,'vgm-triton')};
    const h=host(records),waiting=cold(h.balances[other]);
    const disk='tensers-floating-disk',lock='arcane-lock';
    const route=(h,id)=>X.query(lib,h,actor,id).routes[0];
    const first=route(h,disk);
    const p=X.project(lib,h,route(h,lock));
    const [g]=A.funding(p,lock);
    const raw={verbal:true,somatic:true,material:{id:'gold-dust',minCopper:2500,consume:true}};
    const exempt=T.components(p,g,raw);
    assert.deepEqual(exempt,{verbal:true,somatic:true});
    assert.equal(T.components(p,A.funding(p,disk)[0],raw),raw);
    assert.equal(T.components(p,{...g,provider:'class'},raw),raw);
    p.components={armorProficient:true,canSpeak:true,freeHands:1,focusTypes:[],items:[]};
    C.plan(p,exempt);deny(()=>C.plan(p,raw));
    for(const patch of [{freeHands:0},{canSpeak:false}]){
      deny(()=>C.plan({...p,components:{...p.components,...patch}},exempt));
    }
    deny(()=>T.components(A.spend(p,g),g,raw));
    deny(()=>T.components(p,{...g,rank:3},raw));
    deny(()=>T.components(p,{...g,attack:99},raw));
    deny(()=>X.project(lib,h,{...first,rank:2}));
    deny(()=>X.project(lib,h,{...first,actor:other}));
    const lost=cold(h);lost.records[actor].origins=[];
    deny(()=>X.project(lib,lost,first));
    // Supply a simulated post-debit receipt at the actual host boundary.
    function spend(h,choice){
      const profile=X.project(lib,h,choice);
      const state={revision:h.revision,spellAwards:[],spellItems:[],casters:{[actor]:profile}};
      const paid={...state,revision:state.revision+1,casters:{[actor]:A.spend(profile,choice)},last:{choice}};
      return X.settle(lib,h,choice,state,paid).host;
    }
    const one=spend(h,first);deny(()=>X.project(lib,one,first));
    const both=spend(one,route(one,lock));
    const read=h=>[disk,lock].map(id=>route(h,id)?.count??0);
    assert.deepEqual(read(both),[0,0]);assert.deepEqual(read(h),[1,1]);
    const raised=cold(both);raised.records[actor].policy.level=6;
    assert.deepEqual(read(raised),[0,0]);
    function rest(h,id,kind,outcome){
      const e={actor,id,kind,outcome,serial:h.balances[actor].serial,edition:lib.edition,
        revision:h.revision,verified:true};
      const n=X.recover(cold(h),e);
      assert.deepEqual(X.recover(n,e),n);
      assert.deepEqual(n.balances[other],waiting);
      deny(()=>X.recover(n,{...e,kind:kind==='short'?'long':'short'}));
      return n;
    }
    const cancelled=rest(raised,'abort','long','cancel');
    const short=rest(cancelled,'brief','short','complete');
    const again=spend(short,route(short,disk));
    const long=rest(again,'overnight','long','complete');
    assert.deepEqual([read(cancelled),read(short),read(again),read(long)],[[0,0],[1,0],[0,0],[1,1]]);
    recovery.push({actor,spells:[disk,lock],start:read(h),spent:read(both),advanced:read(raised),
      cancelled:read(cancelled),short:read(short),spentAgain:read(again),long:read(long)});
  }
  return {revision:23,edition:lib.edition,grants:L.digest,groups:Object.keys(matrix).length,profiles,denials,
    routeCount:rows.length,rows,recovery};
}
if(require.main===module)console.log(JSON.stringify(verify(),null,2));
module.exports={verify};
