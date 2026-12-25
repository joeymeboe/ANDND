'use strict';
const assert=require('node:assert/strict');
const {grid,rail,p}=require('../../spell-world/geometry.cjs');
const {unit}=require('../../spell-world/scenes.cjs');
const W=require('../../../campaign/spell-world/targets.cjs');
const spell=require('../../../campaign/spell-levels/3/fireball.cjs');
const at=p(0,0),wall={clear:false,visible:false,cover:Infinity},clear={clear:true,visible:true,cover:0};
function field({sealed=false,hidden=true,impact=false}={}){
  const caster=p(-30,0);
  const g=grid([[caster],[p(-1,0)],rail(6),rail(3,1),[p(0,2)]]);
  if(!sealed)g.connect(p(2,0),p(2,1));
  g.connect(p(0,1),p(0,2));
  const b=unit('book',p(3,0),'neutral','object');
  Object.assign(b,{flammable:true,wornBy:null,carriedBy:null,burning:false});
  const entries=[unit('hero',caster,'ally'),unit('edge',p(4,0)),unit('outside',p(5,0)),
    unit('bent',p(1,1)),unit('long',p(0,1)),b,{...b,id:'packed',carriedBy:'hero'}];
  if(hidden)entries.push(unit('unseen',p(3,0)));
  return {id:'fixture',revision:1,entities:entries,cells:g.cells,links:g.links,
    known:(_,id)=>id!=='unseen',knownPoint:(_,c)=>c.r!==2,
    ray:(a,b)=>a.q===-30&&b.q===0&&impact||a.q===0&&b.r===1?wall:clear,
    bentCover:()=>0,impact:()=>p(-1,0)};
}
function verify(){
  for(const rank of [3,4,5,6,7]){
    const spec=spell.spec({rank});
    assert.deepEqual(spec.damage,{type:'fire',count:8+rank-3,sides:6});
    const choose=(s,c=at)=>spell.bind(s,'hero',spec.target,[],c);
    const b=choose(field());
    assert.deepEqual(b.result.ids,['edge','bent','unseen']);
    assert.deepEqual(b.result.cover,[0,0,0]);assert.deepEqual(b.result.ignite,['book']);
    assert.deepEqual(b.result.cells,[...rail(5),p(1,1),p(2,1)]);
    assert.deepEqual(choose(field({sealed:true})).result.ids,['edge','unseen']);
    assert.deepEqual(spell.preview(field(),'hero',spec.target,at),spell.preview(field({hidden:false}),'hero',spec.target,at));
    assert.deepEqual(choose(field({impact:true})).result.cells,[p(-1,0)]);
    assert.throws(()=>choose(field(),p(1,0)));
    assert.throws(()=>choose({...field(),links:undefined}));
    assert.throws(()=>choose({...field(),bentCover:undefined}));
    assert.throws(()=>choose(field(),{...at,ids:['edge']}));
    assert.throws(()=>spell.bind(field(),'hero',spec.target,['edge'],at));
  }
  assert.throws(()=>spell.spec({rank:2}));assert.throws(()=>spell.spec({rank:8}));
  console.log('PASS Fireball 3–7. Ordered burst, exactly 150/20 feet, bent path, sealed and long route exclusions, hidden observer, loose vs carried and impact.');
}
if(require.main===module)verify();
module.exports={field,spell,at};
