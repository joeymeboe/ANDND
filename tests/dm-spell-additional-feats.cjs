'use strict';
// Public, disposable 2014 class and origin records. No campaign acquisitions.
const assert=require('node:assert/strict'),lib=require('./spell-source-join.cjs');
const X=require('../campaign/dm-spell-funding.cjs'),A=require('../campaign/spell-access.cjs');
const L=require('../campaign/dm-spell-lists.cjs'),R=require('../campaign/dm-spell-rights.cjs');
const T=require('../campaign/dm-spell-traits.cjs'),F=require('../campaign/dm-spell-additional-feats.cjs');
const {record,host}=require('./dm-spell-access.cjs'),{source}=require('./dm-spell-eligibility.cjs');
const {pilot}=require('./spell-engine/pilot.cjs');
const art='feat-tce-artificer-initiate',mind='feat-tce-telepathic',gift='feat-ftd-gift-of-the-metallic-dragon';
const student='feat-scc-strixhaven-initiate',dark='feat-xge-drow-high-magic';
const fey='feat-xge-fey-teleportation',wood='feat-xge-wood-elf-magic';
const seats=['hero','ally'],cold=x=>JSON.parse(JSON.stringify(x)),peer=k=>seats.find(t=>t!==k);
const craft={cantrip:'fire-bolt',first:'cure-wounds',tool:'smith'};
const increase={stat:'cha',before:13,after:14};
const study={option:'lorehold-1',first:'bless',ability:'cha'};
const elf=actor=>({actor,verified:true,since:1,race:'Elf',subrace:'Wood'});
const plain=actor=>record(actor,'fighter',4);
function receipt(actor,group,choices={}){
  return {actor,group,since:4,verified:true,...choices};
}
function example(actor,group,choices,cls='fighter',level=4){
  const r=cls==='fighter'?record(actor,cls,level):source(actor,cls,level);
  const book=L.get(group).source;
  if(!r.policy.books.includes(book))r.policy.books.push(book);
  if(group===dark)r.ancestry='race-phb-elf-drow';
  if(group===fey)r.origins=[{group:'race-phb-elf-high',actor,verified:true,since:1,picks:['ray-of-frost']}];
  r.additionalFeats=[receipt(actor,group,choices)];
  return r;
}
function paired(r){
  const k=r.policy.actor,b=peer(k);
  return host({[k]:r,[b]:plain(b)});
}
function run(){
  const rows=[],choices=[],recovery=[],commits=[];
  let refusals=0;
  const reject=fn=>{assert.throws(fn);refusals++};
  const deny=(r,change)=>{
    const v=cold(r);
    change(v,v.additionalFeats[0]);
    const before=cold(v);reject(()=>X.rebuild(lib,v));assert.deepEqual(v,before);
  };
  for(const actor of seats){
    const other=peer(actor);
    const woodChoice={lineage:elf(actor),cantrip:'produce-flame'};
    const defaults=[
      [art,craft,'int',[['fire-bolt',0],['cure-wounds',1]]],
      [dark,{},'cha',[['detect-magic',1,'will'],['levitate',2],['dispel-magic',3]]],
      [fey,{increase},'int',[['misty-step',2,'short']]],
      [wood,woodChoice,'wis',[['produce-flame',0],['longstrider',1],['pass-without-trace',2]]],
      [gift,{ability:'wis'},'wis',[['cure-wounds',1]]],
      [student,study,'cha',[['light',0],['sacred-flame',0],['bless',1]]],
      [mind,{increase},'cha',[['detect-thoughts',2]]]
    ];
    for(const [group,picks,stat,expect] of defaults){
      const r=example(actor,group,picks),baseline=cold(r);
      delete baseline.additionalFeats;
      const before=X.rebuild(lib,baseline),p=X.rebuild(lib,r);
      assert.deepEqual(F.bind(lib,before,baseline),before);
      assert.deepEqual(F.bind(lib,before,r),p);
      assert.deepEqual(X.rebuild(lib,cold(r)),p);
      assert.deepEqual(X.rebuild(lib,{...r,additionalFeats:[]}),before);
      assert.deepEqual(p.grants.filter(t=>t.provider!==group),before.grants);
      assert.equal(p.grants.filter(t=>t.provider===group).length,expect.length);
      reject(()=>F.bind(lib,p,r));
      reject(()=>F.bind(lib,before,{...r,features:{learned:[{group}]}}));
      for(const invalid of [
        (v,f)=>f.actor=other,(v,f)=>f.verified=false,(v,f)=>f.since=5,(v,f)=>f.since=0,
        (v,f)=>f.group='feat-invalid',(v,f)=>f.stat='cha',(v,f)=>f.remaining=5,
        v=>v.policy.books=[],v=>v.additionalFeats.push(cold(v.additionalFeats[0])),
        v=>v.additionalFeats=null,v=>v.edition='old',v=>v.revision='old',v=>v.policy.actor=other
      ])deny(r,invalid);
      const h=paired(r),unearned=paired(baseline),history=R.begin(p);
      let current=p;
      for(const [id,rank,reset='long'] of expect){
        const mode=rank?'use':'cantrip',pool=rank&&reset!=='will'?group+'-'+id:null;
        const [offer]=X.query(lib,h,actor,id).routes.filter(q=>q.provider===group);
        const attack=p.proficiency+r.mods[stat];
        assert.deepEqual([offer.stat,offer.attack,offer.dc,offer.mode,offer.rank,offer.count,offer.cost],
          [stat,attack,8+attack,mode,rank,pool?1:null,Number(!!pool)]);
        assert.deepEqual(X.project(lib,cold(h),cold(offer)),p);
        reject(()=>X.project(lib,unearned,offer));reject(()=>X.project(lib,h,{...offer,actor:other}));
        const [g]=A.funding(p,id).filter(t=>t.provider===group);
        assert.equal(g.pool,pool);
        const paid=A.spend(current,offer);
        if(pool){
          assert.deepEqual(paid.pools[pool],{max:1,remaining:0,rank,spell:id,reset});
          reject(()=>A.spend(paid,offer));
        }else assert.deepEqual(current,paid);
        current=paid;
        rows.push({actor,group,id,rank,stat,mode,pool,reset:pool?reset:null});
      }
      const debited=R.record(history,current,0),long=(id,kind,serial)=>({
        actor,edition:lib.edition,id,kind,serial,outcome:'complete'});
      const missing=R.record(debited,R.restore(before,debited),1);
      assert.deepEqual(R.restore(p,missing),current);
      const short=R.recover(missing,long('brief','short',2));
      const after=R.restore(p,cold(short));
      assert.deepEqual(after,group===fey?p:current);
      const rested=R.recover(short,long('sleep','long',3));
      assert.deepEqual(R.restore(p,rested),p);
      recovery.push({actor,group,spent:debited.used,short:short.used,long:rested.used});
      if([dark,wood,fey].includes(group)){
        const mark={actor,group:'race-erlw-elf-mark-of-shadow',since:1,sourceAllowed:true,verified:true};
        const foreign=cold(r);foreign.policy.mark=mark;
        reject(()=>F.bind(lib,before,foreign));
        deny(r,v=>{v.policy.books.push('erlw');v.policy.mark=mark});
      }
    }
    deny(example(actor,dark),v=>delete v.ancestry);
    deny(example(actor,dark),v=>v.ancestry='race-phb-tiefling');
    deny(example(actor,fey,{increase}),v=>delete v.origins);
    deny(example(actor,fey,{increase}),(_,f)=>f.increase.stat='wis');
    for(const change of [
      (_,f)=>delete f.lineage,(_,f)=>f.lineage.actor=other,(_,f)=>f.lineage.verified=false,
      (_,f)=>f.lineage.subrace='High',(_,f)=>f.lineage.race='HalfElf',v=>v.ancestry='race-phb-elf-drow',
      (_,f)=>f.cantrip='fire-bolt',(_,f)=>f.cantrip='entangle'
    ])deny(example(actor,wood,woodChoice),change);
    for(const change of [(_,f)=>f.tool='arcane',(_,f)=>f.cantrip='sacred-flame',
      (_,f)=>f.first='aid',(_,f)=>f.first='bless',(_,f)=>f.first='absorb-elements'])
      deny(example(actor,art,craft),change);
    for(const change of [(_,f)=>f.increase.before=14,(_,f)=>f.increase.stat='dex',
      (_,f)=>f.increase={stat:'int',before:19,after:20},(_,f)=>f.increase.after=21])
      deny(example(actor,mind,{increase}),change);
    deny(example(actor,gift,{ability:'int'}),(_,f)=>f.ability='con');
    for(const change of [(_,f)=>f.option='lorehold-4',(_,f)=>f.option='prismari-1',
      (_,f)=>f.first='aid',(_,f)=>f.ability='str',(_,f)=>f.cantrips=['light','fire-bolt']])
      deny(example(actor,student,study),change);
    for(const group of ['feat-scc-strixhaven-mascot','feat-tce-telekinetic'])
      deny(example(actor,student,study),(_,f)=>f.group=group);
    const schools=[
      ['lorehold',['light','sacred-flame','thaumaturgy'],'bless'],
      ['prismari',['fire-bolt','prestidigitation','ray-of-frost'],'sleep'],
      ['quandrix',['druidcraft','guidance','mage-hand'],'entangle'],
      ['silverquill',['sacred-flame','thaumaturgy','vicious-mockery'],'bane'],
      ['witherbloom',['chill-touch','druidcraft','spare-the-dying'],'entangle']
    ];
    for(const [name,cantrips,first] of schools)for(const [i,ability] of ['int','wis','cha'].entries()){
      const option=name+'-'+(i+1),r=example(actor,student,{option,ability,first});
      const p=X.rebuild(lib,r);
      assert.deepEqual(p.grants.map(x=>x.id),[...cantrips.filter((_,n)=>n!==2-i),first]);
      assert(p.grants.every(x=>x.stat===ability));
      choices.push({actor,option,first,ability,cantrips:p.grants.slice(0,2).map(x=>x.id)});
    }
    for(const ability of ['int','wis','cha']){
      const p=X.rebuild(lib,example(actor,gift,{ability}));
      assert.deepEqual(p.grants.map(g=>g.stat),[ability]);
    }
    const advanced=example(actor,art,{...craft,first:'absorb-elements'});
    advanced.policy.books.push('xge');
    assert(X.rebuild(lib,advanced).grants.some(g=>g.id==='absorb-elements'));
    const marked=example(actor,gift,{ability:'wis'});
    marked.policy.books.push('erlw');
    marked.policy.mark={actor,group:'race-erlw-elf-mark-of-shadow',since:1,sourceAllowed:true,verified:true};
    const eligible=X.rebuild(lib,marked);
    assert(eligible.grants.some(g=>g.provider===marked.policy.mark.group));
    assert(eligible.grants.some(g=>g.provider===gift));
    const overlap=example(actor,art,craft,'wizard',5);
    overlap.policy.books.push('ftd');
    overlap.additionalFeats[0].since=1;
    overlap.additionalFeats.push(receipt(actor,gift,{ability:'wis'}));
    const dual=X.rebuild(lib,overlap),rights=A.funding(dual,'cure-wounds');
    assert.deepEqual(rights.map(g=>[g.stat,g.rank,g.mode]),['int','wis'].flatMap(stat=>
      [[stat,1,'use'],[stat,1,'slot'],[stat,2,'slot'],[stat,3,'slot']]));
    const spent=A.spend(dual,rights[0]);
    assert.equal(A.funding(spent,'cure-wounds').length,7);
    assert.equal(spent.pools[gift+'-cure-wounds'].remaining,1);
    assert.equal(A.spend(spent,rights[3]).pools['slot-3'].remaining,1);
    const warlock=example(actor,gift,{ability:'cha'},'warlock',13);
    const pact=A.funding(X.rebuild(lib,warlock),'cure-wounds');
    assert.deepEqual(pact.map(g=>g.pool),[gift+'-cure-wounds','pact']);
    assert.deepEqual(pact.map(g=>g.rank),[1,5]);
    const psychic=example(actor,mind,{increase},'wizard',5);
    const ps=X.rebuild(lib,psychic),grants=A.funding(ps,'detect-thoughts').filter(g=>g.provider===mind);
    assert.deepEqual(grants.map(g=>g.rank),[2,2,3]);
    const components={verbal:true,somatic:true,material:{id:'copper-piece'}};
    assert.deepEqual(T.components(ps,grants[0],components),{verbal:false,somatic:false});
    assert.deepEqual(F.components(ps,grants[1],components),components);
    assert.deepEqual(T.components(ps,grants[1],components),components);
    reject(()=>T.components(A.spend(ps,grants[0]),grants[0],components));
    reject(()=>T.components(ps,{...grants[0],rank:1},components));
    const elfCaster=example(actor,wood,woodChoice,'wizard');
    assert.deepEqual(A.funding(X.rebuild(lib,elfCaster),'pass-without-trace').map(g=>g.mode),['use']);
    for(const [mode,rank] of [['use',1],['slot',1],['slot',2]]){
      const sheet=example(actor,student,study,'cleric'),h=paired(sheet);
      const opts=X.query(lib,h,actor,'bless').routes;
      assert.equal(opts.length,5);
      const offer=opts.find(g=>g.provider===student&&g.mode===mode&&g.rank===rank);
      const {engine,state:s,choice}=pilot(actor),q={...choice,provider:student,mode,rank};
      s.casters[actor]={...X.project(lib,h,offer),components:{items:[{id:'pouch',owner:actor,
        type:'components',quantity:1}],freeHands:1,canSpeak:true,armorProficient:true,focusTypes:[]}};
      s.casters[other]={...X.restore(lib,h,other),components:s.casters[other].components};
      Object.assign(s,{spellItems:[],spellAwards:[]});
      const plan=engine.plan(s,q),draw=()=>assert.fail('unexpected roll');
      const paid=engine.commit(s,q,plan.approval,null,draw),out=X.settle(lib,h,offer,s,paid,draw);
      assert.deepEqual(X.settle(lib,cold(h),cold(offer),cold(s),cold(paid),draw),out);
      reject(()=>X.settle(lib,out.host,offer,s,paid,draw));
      assert.deepEqual(out.host.balances[other],h.balances[other]);
      const result=X.restore(lib,out.host,actor),balances=['slot-1','slot-2',student+'-bless']
        .map(k=>result.pools[k].remaining);
      assert.deepEqual(balances,[4-Number(mode==='slot'&&rank===1),3-Number(rank===2),Number(mode!=='use')]);
      commits.push({actor,mode,rank,stat:offer.stat,balances});
    }
  }
  assert.equal(new Set(rows.map(r=>r.group)).size,7);
  return {edition:lib.edition,revision:L.digest,groups:7,refusals,rows,choices,recovery,commits};
}
if(require.main===module){
  const result=run(),data=JSON.stringify(result)+'\n';
  if(process.argv.includes('--write')){
    const dir=__dirname+'/../evidence/production/spells/2.6/r28',fs=require('node:fs');
    fs.mkdirSync(dir,{recursive:true});
    fs.writeFileSync(dir+'/grants.json',data,{flag:'wx'});
  }
  console.log(JSON.stringify({groups:result.groups,rows:result.rows.length,colleges:result.choices.length,
    recoveries:result.recovery.length,commits:result.commits.length,refusals:result.refusals}));
}
module.exports={run,example};
