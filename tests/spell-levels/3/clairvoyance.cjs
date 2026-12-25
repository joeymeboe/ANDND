'use strict';
const assert=require('node:assert/strict'),eq=assert.deepStrictEqual;
const {fixture,event,interval,advance,cold,p,seats,one,noRoll}=require('./plant-growth.cjs');
const {view}=require('../../../campaign/spell-rulings/knowledge.cjs');
const Focus=require('../../../campaign/spell-focus.cjs');
const rule=require('../../../campaign/spell-levels/3/clairvoyance.cjs');
const items={seeing:'glass-eye',hearing:'jeweled-horn'};
function make(k,rank,sense){
  const f=fixture(rule,k,rank),{proof:o,site,state:s}=f;
  const at=p(s.units[k].position.q+1056,5);
  site.cells.push(at);
  site.sensors={post:{at,approved:true,available:true,region:'north',
    familiar:sense==='seeing'?[k]:[],obvious:sense==='hearing'?[k]:[]}};
  s.casters[k].components.items=Object.values(items).map(type=>({id:type,type,quantity:1,copper:10000,owner:k}));
  Object.assign(o,{location:'post',at,sense,focus:items[sense]});
  return f;
}
function observe(s,k,sense){
  const e=event(s,k,{sense,location:'post'});
  const known={actor:k,revision:s.revision,stamp:s.sceneStamp,observed:true,location:e.location,
    sense,words:'A visitor.',permitted:true,kind:'creature',subject:'guardian'};
  e.facts=[known,{...known,words:'A bell.',kind:'place',region:'north'},
    { ...known,sense:'wrong',words:'Other sense.'},{...known,actor:'other',words:'Other recipient.'},
    {...known,revision:0,words:'Stale.'},{...known,observed:false,words:'Concealed.'},
    {...known,permitted:false,words:'Withheld.'}];
  return rule.observe(s,e);
}
function run(){
  const records=[];
  for(const k of seats)for(const rank of one(rule.id).castRanks)for(const sense of Object.keys(items)){
    const f=make(k,rank,sense),x=interval(f,600,s=>s.places.garden.sensors.post.available=false);
    eq(x.units,f.state.units);eq(x.effects[0].until,1200);assert(Focus.current(x,k));
    const lines=s=>view(observe(s,k,sense),k).memories;
    eq(lines(x),['A visitor.','A bell.']);eq(view(observe(x,k,sense),f.other).memories,[]);
    const masked=cold(x);
    const ward={spell:'nondetection',caster:f.other,instance:90,target:'guardian',wardKind:'creature',
      until:1200,start:590,rank:3,concentration:false};
    masked.effects.push(ward);eq(lines(masked),['A bell.']);
    masked.effects.push({...ward,instance:91,target:'@garden/north',wardKind:'place'});eq(lines(masked),[]);
    const see=event(x,k,{viewer:f.other,location:'post',visible:true});
    eq(rule.appearance(x,see),null);assert(rule.appearance(x,{...see,seesInvisible:true}).intangible);
    const other=sense==='seeing'?'hearing':'seeing';
    assert.throws(()=>observe(x,k,other));
    const flip=event(x,k,{sense:other}),changed=rule.switchSense(x,flip);
    eq(changed,rule.switchSense(cold(x),flip));eq(changed.turn.actions,0);
    eq(view(observe(changed,k,other),k).memories.length,2);
    assert.throws(()=>rule.switchSense(changed,event(changed,k,{sense})));
    changed.turn.actions++;eq(rule.switchSense(changed,event(changed,k,{sense})).effects,x.effects);
    const released=Focus.resolve(x,{actor:k,revision:x.revision,reason:'release',instance:x.effects[0].instance},noRoll);
    assert.throws(()=>lines(released));advance(x,599);eq(lines(x).length,2);advance(x,1);assert.throws(()=>lines(x));
    records.push([k,rank,'field',sense]);
  }
  for(const k of seats)for(const sense of Object.keys(items)){
    const {state:s,q,proof,engine}=make(k,3,sense);
    const selected=x=>x.casters[k].components.items.find(a=>a.type===items[sense]);
    for(const mutate of [x=>selected(x).copper--,x=>selected(x).owner='stranger',
      x=>x.casters[k].grants=[],x=>x.casters[k].components.items=[],
      x=>Object.assign(x.places.garden.sensors.post,{obvious:[],familiar:[]})]){
      const bad=cold(s);mutate(bad);assert.throws(()=>engine.quote(bad,q));
    }
    const accepted=engine.quote(s,q);proof.at.q++;assert.throws(()=>engine.quote(s,q));
    proof.at.q--;
    const held=engine.commit(s,q,accepted,null,noRoll);
    proof.sense=sense==='seeing'?'hearing':'seeing';proof.focus=items[proof.sense];
    assert.throws(()=>engine.progress(held,held.revision,600,false,noRoll));
  }
  return {id:rule.id,records,retainedCp:10000,duration:600,rangeFeet:5280};
}
module.exports={run};
if(require.main===module)console.log(JSON.stringify(run()));
