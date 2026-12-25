'use strict';
const assert=require('node:assert/strict'),eq=assert.deepStrictEqual;
const {fixture,batch,cold,confirm,noRoll,advance,denied}=require('./water-walk.cjs');
const rule=require('../../../campaign/spell-levels/3/nondetection.cjs');
function object(f,fields={}){
  const obj=f.geometry.objects.shift();
  f.state.units[obj.id]={...obj,kind:'object',place:f.proof.place,destroyed:false,
    occupies:false,conditions:[],...fields};
  f.q.targets=[obj.id];Object.assign(f.proof,{subjects:[obj.id],kind:'object',accessible:true});
  return f.state.units[obj.id];
}
function point(f,kind='point'){
  f.q.targets=[];
  Object.assign(f.proof,{subjects:[],kind,point:{q:2,r:4,z:0}});
}
function run(){
  const records=batch(rule,f=>f.proof.touch=true,({q,other},after)=>{
    eq(after.casters[q.actor].components.items[0].quantity,1);
    const request={reviewed:true,revision:after.revision,stamp:after.sceneStamp,
      subject:other,kind:'creature',permitted:true};
    const allows=(method,over={})=>rule.permits(after,{...request,method,...over});
    assert(!allows('divination-target'));assert(!allows('scrying-sensor'));
    assert(allows('ordinary'));assert(!allows('ordinary',{permitted:false}));
    assert(allows('scrying-sensor',{subject:q.actor}));
    after.effects[0].suppressed=true;assert(allows('scrying-sensor'));delete after.effects[0].suppressed;
    advance(after,28799);assert(!allows('scrying-sensor'));advance(after,1);assert(allows('scrying-sensor'));
  });
  for(const actor of ['hero','ally']){
    const get=()=>fixture(rule,actor,3,'field',{touch:true});
    const f=get(),{other,state,engine,q}=f;
    const approval=engine.quote(state,q);
    eq(approval.material,'dust');eq(state.casters[actor].components.items[0].quantity,2);
    denied(f,[s=>s.units[other].willing=false,s=>s.units[other].hidden=true,
      s=>s.casters[actor].components.items[0].copper=2499,s=>s.casters[actor].components.items[0].quantity=0,
      s=>s.casters[actor].components.items[0].owner=other,s=>s.casters[actor].grants=[],
      s=>s.units[other].place='elsewhere',s=>s.sceneStamp='trial.2']);
    f.proof.touch=false;assert.throws(()=>engine.commit(state,q,approval,null,noRoll));
    const x=get(),book=object(x,{extentFeet:[10,8,1]});
    const permit=(s,args)=>rule.permits(s,{stamp:s.sceneStamp,revision:s.revision,permitted:true,
      reviewed:true,method:'divination-target',...args});
    const covered=confirm(x);assert(!permit(covered,{subject:'book',kind:'object'}));
    book.extentFeet[0]=10.01;assert.throws(()=>x.engine.quote(x.state,x.q));
    const y=get();point(y,'place');
    Object.assign(y.proof,{extentFeet:[10,10,10],region:'desk'});
    const place=confirm(y);
    assert(!permit(place,{region:'desk',place:'waterfront',kind:'place'}));
    assert(permit(place,{region:'door',place:'waterfront',kind:'place'}));
    y.proof.extentFeet=[10,11,10];assert.throws(()=>y.engine.quote(y.state,y.q));
    const z=get(),snapshot=cold(z.state);
    z.state.casters[actor].components.items[0].type='components';
    assert.throws(()=>z.engine.quote(z.state,z.q));
    eq(snapshot.casters[actor].components.items[0].quantity,2);
  }
  return {id:rule.id,records,objects:2,places:2,spentDustPerCast:1,duration:28800};
}
module.exports={object,point,run};
if(require.main===module)console.log(JSON.stringify(run()));
