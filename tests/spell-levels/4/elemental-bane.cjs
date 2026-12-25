// A3 · earned Wizard, actual paid reader, independent damage and timer boundaries.
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {setup}=require('../../spell-world/cast.cjs');
const {earned}=require('../../dm-spell-earned.cjs');
const {pilot,library,scene}=require('../../spell-engine/pilot.cjs');
const {create}=require('../../../campaign/spell-decision.cjs');
const {segment}=require('../../../campaign/spell-replay.cjs');
const {damage}=require('../../../campaign/spell-engine/attacks.cjs');
const {advance}=require('../../../campaign/spell-support.cjs');
const focus=require('../../../campaign/spell-focus.cjs');
const bane=require('../../../campaign/spell-levels/4/elemental-bane.cjs');
const cold=x=>JSON.parse(JSON.stringify(x));
const no=()=>assert.fail('unexpected draw');
function tape(...dice){
  return n=>{const [sides,value]=dice.shift()??[];assert.equal(n,sides);return value};
}
function hit(s,id,type,sum,draw=no,options={}){
  const e={id};damage(s,e,{type,sum},options,draw);
  return e;
}
for(const actor of ['hero','ally']){
  const {caster,record}=earned(actor,bane.id);
  assert.equal(record.cls,'wizard');
  assert.deepEqual(record.ranks,[4,5,6,7]);
  function fixture(rank,type,context){
    const f=context?setup(context,actor):pilot(actor),s=f.state;
    if(context)f.geometry.permitted[actor]=[bane.id];
    s.turnNo=1;
    s.casters[actor]={...cold(caster),components:{freeHands:1,armorProficient:true,canSpeak:true,items:[],focusTypes:[]}};
    for(const u of Object.values(s.units))Object.assign(u,{saves:{con:2},hp:200,maxHp:200,temp:0,resist:[type]});
    const q={...f.choice,id:bane.id,rank,targets:[f.other],decision:type};
    return {s,q,view:f.scene??scene,other:f.other,engine:create(library,f.scene??scene,[bane])};
  }
  for(const context of ['board','room','field'])for(const rank of record.ranks){
    const type=bane.choices[(rank+(context==='room'?1:0))%5];
    test(actor+' '+context+' rank '+rank+' · resisted type '+type+' once per turn',()=>{
      const {s,q,engine,view,other}=fixture(rank,type,context);
      const old=cold(s),quote=engine.quote(s,q);
      const journal=segment(library,view,s,[bane]);
      const cmd={kind:'confirm',choice:q,quote,replace:null};
      const saved=journal.append(journal.begin(),cmd,tape([20,14]));
      const out=journal.restore(cold(saved));
      assert.deepEqual(s,old);assert.deepEqual(out,saved.state);
      assert.equal(out.last.events[0].save.total,16);
      assert.equal(out.turn.actions,0);
      assert.equal(out.casters[actor].pools[quote.pool].remaining,s.casters[actor].pools[quote.pool].remaining-1);
      assert.equal(out.units[other].hp,200);
      assert.equal(out.effects[0].decision,type);
      assert.equal(hit(out,other,'psychic',2).delta.damage,2);
      const first=hit(out,other,type,11,tape([6,2],[6,4]),{savedHalf:true});
      assert.equal(first.delta.damage,11);
      assert.deepEqual(first.bane.values,[2,4]);
      const next=cold(out);
      assert.equal(hit(next,other,type,8).delta.damage,8);
      next.turnNo++;
      assert.equal(hit(next,other,type,8,tape([6,2],[6,3])).delta.damage,13);
      next.effects[0].suppressed=true;
      assert.equal(hit(next,other,type,8).delta.damage,4);
      next.effects[0].suppressed=false;
      assert.equal(hit(next,other,type,8).delta.damage,8);
      advance(next,60);
      assert.equal(focus.current(next,actor),null);
      assert.equal(hit(next,other,type,8).delta.damage,4);
      assert.deepEqual(next.units[other].resist,[type]);
      const escaped=engine.commit(s,q,quote,null,tape([20,15]));
      assert.deepEqual(escaped.effects,[]);
      assert.deepEqual(escaped.casters,out.casters);
    });
  }
  test(actor+' · every pair within 30 feet and all ranks scale the target limit',()=>{
    for(const rank of record.ranks){
      const {s,q,engine,other}=fixture(rank,'fire');
      s.units.first={...cold(s.units[other]),position:{q:6,r:0}};
      s.units.last={...cold(s.units[other]),position:{q:8,r:0}};
      const ids=[other,'guardian','first','last'];
      q.targets=ids.slice(0,rank-3);
      const sealed=engine.quote(s,q);
      assert.throws(()=>engine.quote(s,{...q,targets:[...q.targets,actor]}));
      for(const patch of [{decision:'psychic'},{decision:'acid'},{decision:null},{condition:'own'}])
        assert.throws(()=>engine.commit(s,{...q,...patch},sealed,null,no));
      for(const patch of [{hidden:true},{dead:true},{kind:'object'},{position:{q:19,r:0}},{position:{q:3,r:0}}]){
        const bad=cold(s);Object.assign(bad.units[other],patch);
        assert.throws(()=>engine.commit(bad,q,sealed,null,no));
      }
      const out=engine.commit(s,q,sealed,null,()=>14);
      assert.deepEqual(out.effects.map(e=>e.target),q.targets);
      for(const id of q.targets)assert.equal(hit(out,id,'fire',7,tape([6,3],[6,1])).delta.damage,11);
      if(rank===7){
        q.targets=['guardian',other,'last'];
        s.units.last.position.q=9;
        assert.throws(()=>engine.quote(s,q)); // 2 and 9 are 35 feet apart, both close to 4.
      }
    }
  });
  test(actor+' · immunity, zero damage, vulnerability, concentration and release',()=>{
    const {s,q,engine,other}=fixture(4,'acid');
    const out=engine.commit(s,q,engine.quote(s,q),null,tape([20,8]));
    const u=out.units[other];u.immune=['acid'];
    assert.equal(hit(out,other,'acid',6).delta.damage,0);
    u.immune=[];
    assert.equal(hit(out,other,'acid',1,no,{savedHalf:true}).delta.damage,0);
    out.effects.push({spell:'bless',caster:other,target:actor,instance:55,rank:1,concentration:true,start:0,until:60});
    u.vulnerable=['acid'];
    const e=hit(out,other,'acid',9,tape([6,1],[6,4],[20,16]));
    assert.equal(e.delta.damage,28);assert.equal(e.focus.dc,14);
    assert.equal(e.focus.rolls.length,1);
    const ended=focus.resolve(out,{actor,revision:out.revision,instance:2,reason:'release'},no);
    assert.equal(hit(ended,other,'acid',8,tape([20,18])).delta.damage,8);
    assert.equal(focus.current(ended,other).instance,55);
  });
}
