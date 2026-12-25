'use strict';
const assert=require('node:assert/strict');
const {start,scene}=require('../../dm-spell-mage.cjs');
const {cold,seats,confirm}=require('../../dm-spell-upper.cjs');
const ray=require('../../../campaign/spell-levels/6/disintegrate.cjs');
const shape=require('../../../campaign/spell-levels/4/polymorph.cjs');
const {finish}=require('../../../campaign/dm-spell-reversion.cjs');
const sample={type:'beast',cr:1,maxHp:10,ac:12,saves:{dex:0},conditions:[]};
const rows=[];
for(const actor of seats)for(const rank of [6,7])for(const kind of ['ward','overflow','temp','one','protected','success']){
  const f=start(ray,actor,rank,'room'),{other,state:s,q}=f;
  const amount=40+(rank===6?20:26),key='guardian';
  const hp=amount-10+Number(kind==='one');
  Object.assign(s.units[key],{willing:true,level:2,hp,maxHp:100,shapechanger:false,gear:[{magic:true},{magic:false}]});
  const form=shape.begin(s,{revision:s.revision,actor:other,rank:4,id:shape.id,target:key,form:'sample'},
    scene(s),{sample},null).state;
  const link=form.transforms[key];
  form.effects.push({spell:shape.id,instance:link.instance,target:key,caster:other,start:0,until:link.until,concentration:true});
  if(kind==='temp')form.units[key].temp=3;
  if(kind==='protected')form.units[key].resist=['force'];
  if(kind==='ward')form.effects.push({spell:'death-ward',target:key,caster:actor,start:0,until:600});
  q.revision=form.revision;q.targets=[key];f.state=form;
  const after=confirm(f,d=>d===6?2:kind==='success'?20:1);
  const proof={actor,target:key,formInstance:link.instance,instance:after.revision,equipmentComplete:true};
  const result=finish(cold(form),cold(after),proof),u=result.units[key];
  assert.deepEqual(result,finish(form,after,cold(proof)));
  assert.equal(result.revision,after.revision);
  if(kind==='ward'||kind==='success'){
    assert(result.transforms[key]);assert(!u.dust&&!u.dead);
    assert.equal(u.hp,kind==='ward'?1:10);assert(!result.effects.some(e=>e.spell==='death-ward'));
    assert.equal(result.last.reversion,undefined);
  }else{
    assert(!result.transforms&&!result.effects.length);
    const spent=(kind==='protected'?amount/2:amount)-10-(kind==='temp'?3:0);
    assert.equal(result.last.reversion.excess,spent);
    assert.equal(u.hp,hp-spent);
    assert.equal(!!u.dust,kind==='overflow');assert.equal(u.gear.length,kind==='overflow'?1:2);
    assert.throws(()=>finish(form,after,{...proof,formInstance:55}));
    assert.throws(()=>finish(form,after,{...proof,equipmentComplete:false}));
    const detached=cold(form);detached.effects=[];
    assert.throws(()=>finish(detached,after,proof));
    const busy=cold(form);busy.effects.push({caster:key,concentration:true});
    assert.throws(()=>finish(busy,after,proof));
    assert.throws(()=>finish(form,result,proof));
  }
  rows.push({actor,rank,kind,hp:u.hp,dust:!!u.dust,form:!!result.transforms});
}
console.log(JSON.stringify(rows));
