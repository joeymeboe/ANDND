// Compare activation and expiry on each side of a room change. The public
// report contains counts and digests only. No hidden fixture label escapes.
'use strict';
const assert=require('node:assert/strict');
const {setup,cold,hash}=require('./knowledge.cjs');
const K=require('../../campaign/spell-rulings/knowledge.cjs');
const S=require('../../campaign/spell-rulings/senses.cjs');
const Fly=require('../../campaign/spell-levels/3/fly.cjs');
const Suggest=require('../../campaign/spell-levels/6/mass-suggestion.cjs');
const {stage,settle}=require('../../campaign/spell-world/falling.cjs');
const {transfer}=require('../../campaign/spell-world/transition.cjs');
const {advance}=require('../../campaign/spell-support.cjs');
const {p}=require('./geometry.cjs');
const rows=[];
for(const actor of ['hero','ally']){
  const {s,other}=setup(actor);
  const e={caster:actor,target:actor,start:105,until:112};
  s.effects=['tongues','true-seeing','detect-magic'].map((spell,i)=>({...e,instance:i+1,spell}));
  s.effects.push({...e,instance:4,spell:'mass-suggestion',target:'guardian',course:'wait'},
    {...e,instance:5,spell:'beast-sense',target:'guardian',concentration:true,listening:true});
  const evidence=x=>({actor,stamp:x.sceneStamp,revision:x.revision,facts:[
    {kind:'heard',actor,speaker:'guardian',audible:true,language:'elvish',permitted:true,feet:10,spoken:'Hello.'},
    {kind:'appearance',actor,permitted:true,visible:true,truesightApplies:true,feet:15,actual:'Cloth.',apparent:'Rock.'},
    {kind:'magic',actor,permitted:true,feet:25,visible:false,publicLabel:'withheld'},
    {kind:'heard',actor,permitted:false,language:'common',feet:1,audible:true,spoken:'withheld'}]});
  const result=(x,active)=>{
    const heard=K.perceive(x,actor,evidence(x));
    assert.deepEqual(heard,active?['Hello.','Cloth.','You sense magic nearby.']:['Rock.']);
    assert.deepEqual(Suggest.active(x,'guardian'),active?['wait']:[]);
    const sense=()=>S.observe(x,actor,5,{actor,stamp:x.sceneStamp,revision:x.revision,origin:'guardian',
      observations:[{permitted:true,live:true,origin:'guardian',kind:'sound',sensed:true,words:'Steps.'}]});
    if(active)assert.deepEqual(sense().additional,['Steps.']);else assert.throws(sense);
    assert.deepEqual(K.view(x,other).memories,[]);
    return heard.length;
  };
  const hop=(x,mode,to,seconds)=>{
    const anchors={[actor]:p(0,0),[other]:p(1,0),guardian:p(2,0)};
    return transfer(cold(x),{allowed:true,from:x.sceneStamp,to,mode,next:actor,seconds,anchors,cells:Object.values(anchors)});
  };
  const before=hop(s,'field','field',4),counts=[result(before,false)];
  const arrived=hop(before,'room','inside',1);counts.push(result(arrived,true));
  const saved=K.observe(arrived,actor,evidence(arrived));
  const move=hop(saved,'board','board',6);counts.push(result(move,true));
  const freeze=cold(move);for(const x of freeze.effects)x.suppressed=true;
  counts.push(result(freeze,false));
  const expired=hop(move,'field','return',1);counts.push(result(expired,false));
  assert.deepEqual(K.view(expired,actor),K.view(saved,actor));
  assert.deepEqual(expired.effects,[]);assert(!JSON.stringify(K.view(expired,actor)).includes('withheld'));
  const f=cold(s);
  f.units[actor].position=p(5,0,4);
  f.effects=[{...e,spell:'fly',instance:6},{...e,start:115,until:175,spell:'feather-fall',instance:7}];
  assert(!Fly.airborne(f,actor));advance(f,5);assert(Fly.airborne(f,actor));
  const next=cold(f);advance(next,7);next.revision++;
  const floor=()=>p(5,0);
  const pending=stage(f,next,floor);assert.equal(pending.pendingFall.length,1);
  const impact=settle(cold(pending),pending.revision,floor,()=>true,()=>2);
  assert.equal(impact.units[actor].hp,11);assert.equal(impact.effects[0].instance,7);
  rows.push({actor,counts,remembered:hash(K.view(expired,actor)),hp:impact.units[actor].hp,
    boundaries:[before.clock,arrived.clock,move.clock,expired.clock]});
}
console.log(JSON.stringify(rows));
