'use strict';
const assert=require('node:assert/strict');
const T=require('../campaign/dm-spell-traits.cjs');
const R=require('../campaign/dm-spell-rights.cjs');
const L=require('../campaign/dm-spell-lists.cjs');
const A=require('../campaign/spell-access.cjs');
const C=require('../game/spell-components.js');
const {library:lib,pilot}=require('./spell-engine/pilot.cjs');
const cold=o=>JSON.parse(JSON.stringify(o));
const rows=[],groups=new Set();
let denials=0;
const deny=f=>{assert.throws(f);denials++};
for(const actor of ['hero','ally']){
  const other=actor==='hero'?'ally':'hero';
  const mods={cha:4,wis:3,int:2,con:1};
  const h={edition:lib.edition,actor,mods,revision:L.digest,books:['tce','eepc']};
  const p=(cls='fighter',level=5,patch={})=>A.derive(lib,{actor,cls,level,mods,...patch});
  const origin=(group,extra={})=>({group,actor,verified:true,since:1,...extra});
  const book=(group,extra={})=>({actor,group,instance:'leaf',present:true,...extra});
  function bind(o,b=p(),patch={}){
    const policy={...h,origins:[o],...patch};
    const before=cold(b);
    const result=T.bind(lib,b,policy);
    assert.deepEqual(b,before);assert.deepEqual(result,T.bind(lib,cold(b),cold(policy)));
    groups.add(o.group);return result;
  }
  const elf=origin('race-phb-elf-high',{picks:['fire-bolt']});
  const active=bind(elf,p('sorcerer',5,{cantrips:['fire-bolt']}));
  assert.deepEqual(A.funding(active,'fire-bolt').map(g=>g.attack),[7,5]);
  const gnome=origin('race-phb-gnome-forest');
  assert.equal(bind(gnome).grants[0].id,'minor-illusion');
  deny(()=>bind(gnome,active));deny(()=>bind(elf,active));
  for(const x of [{picks:['bless']},{picks:[]},{picks:['guidance']},{picks:['mind-sliver','light']},
    {actor:other},{since:2},{verified:false},{group:'race-invalid'}])deny(()=>bind({...elf,...x}));
  deny(()=>bind({...elf,picks:['mind-sliver']},p(),{books:[]}));
  deny(()=>bind(elf,p(),{edition:'old'}));deny(()=>bind(elf,p(),{revision:'old'}));
  for(const [key,id,rank,first] of [['air','levitate',2,1],['earth','pass-without-trace',2,1],
    ['fire','burning-hands',1,3],['water','create-or-destroy-water',2,3]]){
    const o=origin('race-eepc-genasi-'+key);
    deny(()=>bind(o,p(),{books:[]}));
    for(const n of [1,2,3,5]){
      const a=bind(o,p('fighter',n));
      const uses=A.funding(a,id);
      assert.equal(uses.length,Number(n>=first));
      if(n<first)continue;
      const [g]=uses;
      assert.deepEqual([g.mode,g.rank,g.stat,g.dc],['use',rank,'con',9+a.proficiency]);
      const spent=A.spend(a,g);assert.equal(A.funding(spent,id).length,0);
      deny(()=>A.spend(spent,g));
      const spec={verbal:true,somatic:true,material:{id:'stone'}};
      if(first===1){
        const result=T.components(a,g,spec);
        assert.deepEqual(result,{verbal:true,somatic:true});
        a.components={armorProficient:true,canSpeak:true,freeHands:1,focusTypes:[],items:[]};
        C.plan(a,result);
        deny(()=>C.plan(a,spec));deny(()=>T.components(spent,g,spec));
        a.components.canSpeak=false;deny(()=>C.plan(a,result));
      }else assert.equal(T.components(a,g,spec),spec);
      rows.push({actor,key,n,rank,stat:g.stat});
    }
  }
  for(const [cls,name,picks,stat] of [['paladin','blessed',['light','guidance'],'cha'],
    ['ranger','druidic',['produce-flame','druidcraft'],'wis']]){
    const o=origin('optionalfeature-tce-'+name+'-warrior',{since:2,picks});
    const a=bind(o,p(cls,2));
    assert.deepEqual(a.grants.map(g=>g.stat),[stat,stat]);
    deny(()=>bind(o,p(cls,1)));deny(()=>bind(o,p(cls,2),{books:[]}));
    deny(()=>bind({...o,since:1},p(cls,2)));deny(()=>bind(o,p()));
    deny(()=>bind({...o,picks:[picks[0],picks[0]]},p(cls,2)));
  }
  const name='optionalfeature-phb-pact-of-the-tome';
  const t=origin(name,{since:3,picks:['guidance','fire-bolt','druidcraft'],book:book(name)});
  assert.equal(bind(t,p('warlock',3)).grants.length,3);
  assert.equal(bind({...t,book:book(name,{present:false})},p('warlock',3)).grants.length,0);
  deny(()=>bind(t,p('warlock',2)));deny(()=>bind({...t,book:book(name,{actor:other})},p('warlock')));
  const rc='feat-phb-ritual-caster';
  const r=origin(rc,{scores:{int:14},book:book(rc,{inHand:true}),list:'wizard',picks:['alarm','detect-magic']});
  const ritual=bind(r);assert.equal(ritual.grants.length,2);
  for(const g of ritual.grants){
    assert.deepEqual([g.mode,g.pool,g.rank,g.stat],['ritual',null,1,'int']);
    assert.equal(A.spend(ritual,g),ritual);assert.equal(A.spend(ritual,g),ritual);
  }
  for(const patch of [{book:book(rc)},{book:book(rc,{inHand:true,actor:other})},{scores:{int:12}},
    {list:'cleric'},{picks:['fireball','alarm']},{picks:['alarm','alarm']}])deny(()=>bind({...r,...patch}));
  const sn=origin('feat-phb-spell-sniper',{list:'wizard',priorCasting:true,picks:['fire-bolt']});
  assert.equal(bind(sn,p('sorcerer')).grants[0].stat,'int');
  deny(()=>bind({...sn,priorCasting:false}));deny(()=>bind({...sn,picks:['light']}));
  deny(()=>bind({...sn,list:'druid',picks:['produce-flame']}));
  const k='feat-phb-magic-initiate';
  const mi=origin(k,{list:'cleric',picks:['light','guidance'],first:'bless'});
  const a=bind(mi),[paid]=A.funding(a,'bless');
  assert.deepEqual([paid.mode,paid.rank,paid.stat],['use',1,'wis']);
  const learned=bind(mi,p('cleric',5,{learned:['bless']}));
  assert.deepEqual(A.funding(learned,'bless').map(g=>g.mode),['use']);
  const known=bind(mi,p('cleric',5,{learned:['bless'],prepared:['bless']}));
  assert.deepEqual(A.funding(known,'bless').map(g=>g.mode),['slot','slot','slot','use']);
  const m={...mi,list:'warlock',first:'hex',picks:['chill-touch','eldritch-blast']};
  assert.deepEqual(A.funding(bind(m,p('warlock')),'hex').map(g=>g.rank),[1,3]);
  assert.deepEqual(A.funding(bind(m,p('warlock',5,{learned:['hex']})),'hex').map(g=>g.rank),[3,1]);
  assert.deepEqual(A.funding(bind(m,p('sorcerer')),'hex').map(g=>g.rank),[1]);
  for(const bad of [{first:'hex'},{picks:['light']},{picks:['light','light']},{list:'wizard'}])
    deny(()=>bind({...mi,...bad}));
  const {engine,state:s,choice}=pilot(actor),q={...choice,provider:k,mode:'use'};
  a.components={canSpeak:true,freeHands:1,armorProficient:true,focusTypes:[],
    items:[{type:'components',id:'pouch',owner:actor,quantity:1}]};
  s.casters[actor]=a;
  const approval=engine.quote(s,q),draw=()=>assert.fail('no draw');
  const commit=x=>engine.commit(x,q,approval,null,draw);
  const after=commit(s);assert.deepEqual(commit(cold(s)),after);
  assert.equal(after.turn.actions,0);assert.equal(after.effects.length,2);
  const result=after.casters[actor];assert.equal(result.pools[paid.pool].remaining,0);
  deny(()=>commit(after));deny(()=>commit({...s,casters:{...s.casters,[actor]:p()}}));
  const history=R.record(R.begin(a),result,0);
  const removed=R.record(history,R.restore(p(),history),1);
  const renewed=bind(mi,p('fighter',6));
  const event={actor,edition:h.edition,serial:removed.serial,id:'rest',kind:'short',outcome:'complete'};
  for(const e of [event,{...event,kind:'long',outcome:'cancel'},{...event,kind:'long'}]){
    const next=R.recover(cold(removed),e);
    assert.deepEqual(R.recover(next,e),next);
    assert.equal(A.funding(R.restore(renewed,next),'bless').length,Number(e.kind==='long'&&e.outcome==='complete'));
  }
}
console.log(JSON.stringify({groups:groups.size,denials,rows,paid:2}));
