'use strict';
// Disposable settings and invented acquisition receipts. No campaign records.
const assert=require('node:assert/strict'),lib=require('./spell-source-join.cjs');
const F=require('../campaign/dm-spell-planar.cjs'),A=require('../campaign/spell-access.cjs');
const X=require('../campaign/dm-spell-funding.cjs'),T=require('../campaign/dm-spell-traits.cjs');
const C=require('../game/spell-components.js'),L=require('../campaign/dm-spell-lists.cjs');
const {record,host}=require('./dm-spell-access.cjs'),{source}=require('./dm-spell-eligibility.cjs');
const {pilot}=require('./spell-engine/pilot.cjs');
const scion='feat-sato-scion-of-the-outer-planes',envoy='feat-sato-outlands-envoy';
const init='feat-dsotdq-initiate-of-high-sorcery',divine='feat-dsotdq-divinely-favored';
const robes=color=>'feat-dsotdq-adept-of-the-'+color+'-robes';
const peer=k=>k==='hero'?'ally':'hero',cold=x=>JSON.parse(JSON.stringify(x));
function settings(actor,cls,book,feats){
  const r=cls==='fighter'?record(actor,cls,4):source(actor,cls,5);
  r.policy.books.push(book);
  r.planarCampaign={actor,verified:true,setting:book==='sato'?'Planescape':'Dragonlance',sourceAllowed:true};
  r.planarFeats=feats.map(([group,since,attrs])=>({actor,group,since,verified:true,...attrs}));
  return r;
}
function run(){
  const rows=[];
  let refusals=0;
  const deny=fn=>{assert.throws(fn);refusals++};
  function reject(r,patch){
    const copy=cold(r);
    patch(copy,...copy.planarFeats);
    const before=cold(copy);
    deny(()=>X.rebuild(lib,copy));assert.deepEqual(copy,before);
  }
  function sample(r,stat,groups){
    const actor=r.policy.actor;
    const base=cold(r);delete base.planarFeats;delete base.planarCampaign;
    const p=X.rebuild(lib,r),plain=X.rebuild(lib,base);
    assert.deepEqual(p.grants.filter(g=>!F.supports(g.provider)),plain.grants);
    for(const [group,ids] of groups){
      const grants=p.grants.filter(g=>g.provider===group);
      assert.deepEqual(grants.filter(g=>g.mode!=='slot').map(g=>g.id),ids);
      const rights=[];
      for(const id of ids){
        const rank=lib.lookup(id).level,counter=rank?group+'-'+id:null;
        const grant=grants.find(g=>g.id===id&&g.mode!=='slot');
        assert.deepEqual([grant.stat,grant.attack,grant.dc,grant.mode,grant.pool,grant.rank],
          [stat,p.proficiency+r.mods[stat],8+p.proficiency+r.mods[stat],rank?'use':'cantrip',counter,rank]);
        const slots=grants.filter(g=>g.id===id&&g.mode==='slot').map(g=>g.pool);
        assert.deepEqual(slots,rank?Object.keys(plain.pools).filter(k=>plain.pools[k].rank>=rank):[]);
        if(counter)assert.deepEqual(p.pools[counter],{max:1,remaining:1,rank,reset:'long',spell:id});
        rights.push({id,rank,slots});
      }
      const row=rows.find(x=>x.actor===actor&&x.group===group);
      const example={stat,rights};
      if(row)row.samples.push(example);else rows.push({actor,group,samples:[example]});
    }
    return p;
  }
  const chaotic=settings('hero','fighter','sato',[[scion,1,{ability:'wis',option:'chaotic-outer-plane'}]]);
  const minor=sample(chaotic,'wis',[[scion,['minor-illusion']]]);
  const spec={somatic:true,material:{id:'fleece'}};
  assert.deepEqual(T.components(minor,minor.grants[0],spec),{somatic:true});
  deny(()=>T.components(minor,{...minor.grants[0],id:'light'},spec));
  for(const bad of [r=>delete r.planarCampaign,r=>r.planarCampaign.sourceAllowed=false,
    r=>r.planarCampaign.setting='Dragonlance',r=>r.policy.books=['tce'],(r,f)=>f.actor='ally',
    (r,f)=>f.verified=false,(r,f)=>f.since=5,(r,f)=>f.ability='con',(r,f)=>f.pools={},
    (r,f)=>r.planarFeats.push(f)])reject(chaotic,bad);
  const envoyRecord=settings('ally','bard','sato',[
    [scion,1,{ability:'int',option:'the-outlands'}],
    [envoy,4,{increase:{stat:'cha',before:13,after:14}}]]);
  const traveler=sample(envoyRecord,'int',[[scion,['mage-hand']],[envoy,['misty-step','tongues']]]);
  const grants=A.funding(traveler,'tongues').filter(t=>t.provider===envoy);
  const tongue={verbal:true,material:{id:'clay-ziggurat'}};
  assert.deepEqual(T.components(traveler,grants[0],tongue),{verbal:true});
  assert.deepEqual(F.components(traveler,grants[1],tongue),tongue);
  deny(()=>T.components(A.spend(traveler,grants[0]),grants[0],tongue));
  reject(envoyRecord,(r,f)=>f.option='good-outer-plane');
  reject(envoyRecord,(r,f,g)=>g.increase.after=21);
  reject(envoyRecord,(r,f,g)=>g.since=3);
  const paths=[
    ['hero','sorcerer','nuitari','black','wis',['false-life','hex'],'hold-person'],
    ['ally','warlock','lunitari','red','int',['disguise-self','longstrider'],'invisibility'],
    ['hero','wizard','solinari','white','cha',['comprehend-languages','shield'],'aid']
  ];
  for(const [actor,cls,option,color,ability,firsts,second] of paths){
    const mage=cls==='warlock'?{mage:{actor,verified:true,background:'Mage of High Sorcery',since:1}}:{};
    const r=settings(actor,cls,'dsotdq',[
      [init,1,{ability,option,cantrip:'mage-hand',firsts,...mage}],[robes(color),4,{second}]]);
    const p=sample(r,ability,[[init,['mage-hand',...firsts]],[robes(color),[second]]]);
    if(color==='black'){
      reject(r,(r,f)=>f.firsts=[firsts[0],firsts[0]]);
      reject(r,(r,f)=>f.firsts[1]='shield');
      reject(r,(r,f)=>f.cantrip='guidance');
      reject(r,(r,f,g)=>g.group=robes('white'));
      reject(r,(r,f,g)=>g.second='aid');
      reject(r,(r,f,g)=>g.second='wither-and-bloom');
      reject(r,(r,f,g)=>g.ability='int');
      reject(r,(r,f,g)=>r.planarFeats=[g,f]);
    }else if(color==='red'){
      reject(r,(r,f)=>delete f.mage);
      const cast=A.funding(p,second).find(g=>g.provider===robes(color)&&g.pool==='pact');
      assert.equal(cast.rank,3);
      assert.equal(A.spend(p,cast).pools.pact.remaining,p.pools.pact.remaining-1);
    }
  }
  const r=settings('hero','fighter','dsotdq',[[divine,4,{ability:'cha',cantrip:'guidance',
    first:'bless',alignment:{actor:'hero',verified:true,value:'NG',level:4}}]]);
  const p=sample(r,'cha',[[divine,['guidance','augury','bless']]]);
  reject(r,(r,f)=>f.alignment.value='NE');
  reject(r,(r,f)=>f.alignment.value='');
  const h=host({hero:r,ally:record('ally','fighter',4)});
  const offer=X.query(lib,h,'hero','bless').routes.find(g=>g.provider===divine);
  const profile=X.project(lib,cold(h),cold(offer));
  assert.deepEqual(profile,p);
  deny(()=>X.project(lib,h,{...offer,actor:peer(offer.actor)}));
  deny(()=>X.project(lib,h,{...offer,mode:'slot'}));
  const {state:s,choice,engine}=pilot('hero');
  const caster={...profile,components:{canSpeak:true,armorProficient:true,freeHands:1,focusTypes:[],
    items:[{id:'holy',type:'amulet',quantity:1,owner:'hero',held:true}]}};
  const focus=F.focus(caster,A.funding(caster,'bless')[0]);
  assert.deepEqual(caster.components.focusTypes,[]);
  const basic={verbal:true,somatic:true,material:{id:'holy-water'}};
  deny(()=>C.plan(caster,basic));
  assert.equal(C.plan(focus,basic).method,'focus');
  deny(()=>C.plan(focus,{...basic,material:{id:'bones',minCopper:2500}}));
  const q={...choice,provider:divine,mode:'use'};
  s.casters.hero=focus;s.casters.ally=X.restore(lib,h,'ally');
  Object.assign(s,{spellItems:[],spellAwards:[]});
  const plan=engine.plan(s,q),draw=()=>assert.fail('unexpected roll');
  const paid=engine.commit(s,q,plan.approval,null,draw),out=X.settle(lib,h,offer,s,paid,draw);
  const recovered=X.restore(lib,cold(out.host),'hero');
  assert.deepEqual(recovered,A.spend(p,offer));
  assert.equal(recovered.pools[divine+'-augury'].remaining,1);
  assert.deepEqual(out.host.balances.ally,h.balances.ally);
  deny(()=>X.project(lib,out.host,offer));
  const rested=X.recover(out.host,{id:'complete',kind:'long',outcome:'complete',actor:'hero',
    edition:lib.edition,revision:out.host.revision,serial:out.host.balances.hero.serial,verified:true});
  assert.deepEqual(X.restore(lib,rested,'hero'),p);
  return {edition:lib.edition,revision:L.digest,groups:new Set(rows.map(t=>t.group)).size,rows,
    refusals,settled:{group:divine,id:'bless',actor:'hero',method:'focus',restored:true}};
}
if(require.main===module)console.log(JSON.stringify(run(),null,2));
module.exports={run};
