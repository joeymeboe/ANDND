'use strict';
const assert=require('node:assert/strict'),lib=require('./spell-source-join.cjs');
const A=require('../campaign/spell-access.cjs'),X=require('../campaign/dm-spell-access.cjs');
const T=require('../campaign/dm-spell-traits.cjs');
const {record,host,known}=require('./dm-spell-access.cjs');
const {setup,point}=require('./dm-spell-instant.cjs');
const h=require('../campaign/spell-levels/2/misty-step.cjs');
const rows=[],paid=[],cold=x=>JSON.parse(JSON.stringify(x));let refusals=0;
function reject(f){assert.throws(f);refusals++}
const targets={
  aarakocra:[null,'gust-of-wind'],aasimar:['light'],
  'deep-gnome':[null,'disguise-self','nondetection'],fairy:['druidcraft','faerie-fire','enlarge-reduce'],
  firbolg:[['detect-magic','disguise-self']],githyanki:[null,'jump','misty-step'],
  githzerai:[null,'shield','detect-thoughts'],kobold:['fire-bolt'],
  triton:['fog-cloud','gust-of-wind','water-walk'],'yuan-ti':['poison-spray','suggestion'],
  'genasi-air':['shocking-grasp','feather-fall','levitate'],'genasi-earth':['blade-ward',null,'pass-without-trace'],
  'genasi-fire':['produce-flame','burning-hands','flame-blade'],
  'genasi-water':['acid-splash','create-or-destroy-water','water-walk']
};
function fixture(actor,key,level,cls='fighter'){
  const r=cls==='fighter'?record(actor,cls,level):known(actor,cls,level);
  r.policy.books=['mpmm','tce'];
  r.origins=[{actor,group:'race-mpmm-'+key,since:1,verified:true,ability:key==='aasimar'?'cha':'wis',
    ...(key==='kobold'?{legacy:'draconic-sorcery',picks:['fire-bolt']}:{})}];
  return r;
}
function compare(actor,key){
  const r=fixture(actor,key,5);
  for(const move of [z=>z.policy.books=[],z=>z.origins[0].actor='other',z=>z.origins[0].ability='str',
      z=>z.origins[0].since=3,z=>z.origins[0].verified=false,z=>z.origins[0].level=1,
      z=>z.origins.push({...r.origins[0]}),z=>z.ancestry='race-phb-elf-drow']){
    const z=cold(r);move(z);reject(()=>X.rebuild(lib,z));
  }
  if(key==='kobold')for(const variant of [{legacy:'craftiness'},{picks:['guidance']},{picks:[]}]){
    const z=cold(r);Object.assign(z.origins[0],variant);reject(()=>X.rebuild(lib,z));
  }
  if(key==='aasimar'){const z=cold(r);z.origins[0].ability='wis';reject(()=>X.rebuild(lib,z))}
  const {ability,group}=r.origins[0];
  const spec={verbal:true,somatic:true,material:{id:'sample'}};
  for(let level=1;level<=5;level++){
    r.policy.level=level;
    const expected=targets[key].slice(0,Math.ceil(level/2)).flat().filter(Boolean).sort();
    const p=X.rebuild(lib,r);
    assert.deepEqual(p.grants.map(g=>g.id).sort(),expected);
    for(const g of p.grants){
      assert.equal(g.stat,ability);assert.equal(g.rank,lib.lookup(g.id).level);
      if(g.rank){
        const after=A.spend(p,g);reject(()=>A.spend(after,g));
        assert.equal(p.pools[g.pool].reset,'long');assert.equal(p.pools[g.pool].max,1);
      }else assert.equal(g.mode,'cantrip');
    }
    rows.push({actor,group,level,expected});
  }
  for(const cls of ['sorcerer','warlock']){
    const z=fixture(actor,key,5,cls),p=X.rebuild(lib,cold(z));
    const granted=p.grants.filter(g=>g.provider===group);
    for(const g of granted.filter(t=>t.mode==='use')){
      const slots=granted.filter(t=>t.id===g.id&&t.mode==='slot');
      const expected=cls==='warlock'?[3]:[1,2,3].filter(n=>n>=g.rank);
      assert.deepEqual(slots.map(t=>t.rank),expected);
      for(const t of [g,...slots]){
        const out=T.components(p,t,spec),all=['githyanki','githzerai'].includes(key);
        const exempt=all||key==='aarakocra'||key==='deep-gnome'&&t.id==='nondetection'||
          key.startsWith('genasi-')&&['levitate','feather-fall','pass-without-trace','flame-blade','water-walk'].includes(t.id);
        assert.equal(!out.material,exempt);assert.equal(!out.verbal,all);assert.equal(!out.somatic,all);
        const after=A.spend(p,t);
        assert.equal(after.pools[t.pool].remaining,p.pools[t.pool].remaining-1);
        if(t!==g)assert.equal(after.pools[g.pool].remaining,1);
        if(exempt)reject(()=>T.components(p,{...t,stat:'con'},spec));
      }
    }
  }
}
function movement(actor,mode){
  const f=setup(h,actor,2,'room'),{other,q,s,engine}=f;
  const r=fixture(actor,'githyanki',5,'sorcerer');
  const state=host({[actor]:r,[other]:record(other,'fighter',1)});
  const grant=X.query(lib,state,actor,h.id).routes.find(t=>t.mode===mode&&t.rank===2&&t.provider===r.origins[0].group);
  assert(grant);
  const p=X.project(lib,state,grant);
  p.components={armorProficient:true,items:[],focusTypes:[],canSpeak:false,freeHands:0};
  s.casters[actor]=p;s.spellItems=[];s.spellAwards=[];
  Object.assign(q,{mode,provider:grant.provider,targets:[],decision:s.localChoice.token});
  Object.assign(s.localChoice,{kind:'destination',place:'room',position:point(6),landAllowed:true,arrivalReviewed:true});
  const approval=engine.quote(s,q),die=()=>assert.fail();
  const out=engine.commit(s,q,approval,null,die);
  assert.deepEqual(out,engine.commit(cold(s),cold(q),cold(approval),null,die));
  assert.deepEqual(out.units[actor].position,point(6));
  const next=X.settle(lib,state,grant,s,out,die).host;
  assert.deepEqual(next.balances[other],state.balances[other]);reject(()=>X.project(lib,next,grant));
  const remaining=X.query(lib,next,actor,h.id).routes;
  assert(remaining.some(t=>t.provider===grant.provider&&t.rank===2&&t.mode!==mode));
  paid.push({actor,mode,rank:2,instance:out.last.instance});
}
for(const actor of ['hero','ally']){
  if(process.argv.includes('--slot'))movement(actor,'slot');
  else{
    for(const key of Object.keys(targets))compare(actor,key);
    reject(()=>X.rebuild(lib,fixture(actor,'duergar',5)));
    movement(actor,'use');
  }
}
console.log(JSON.stringify({edition:lib.edition,groups:new Set(rows.map(t=>t.group)).size,profiles:rows.length,
  refusals,paid,rows},null,2));
