'use strict';
const assert=require('node:assert/strict'),eq=assert.deepStrictEqual;
const {setup,cold,hash,view}=require('./knowledge.cjs');
const {observe:remember}=require('../../campaign/spell-rulings/knowledge.cjs');
const {observe:sense}=require('../../campaign/spell-rulings/senses.cjs');
const {fixture,event,interval,p}=require('../spell-levels/3/plant-growth.cjs');
const sensor=require('../../campaign/spell-levels/3/clairvoyance.cjs');
const speech={medium:'speech',speaker:'guardian',language:'elvish',words:'Wait.'};
const writing={medium:'writing',language:'common',words:'South.'};
function setupTongues(s,k){
  Object.assign(s.units[k],{languages:['common'],reads:['common']});
  s.effects.push({target:k,spell:'tongues',instance:'words',caster:k,start:s.clock,until:s.clock+60});
}
function local(k){
  const {s,other}=setup(k);
  const e={actor:k,revision:s.revision,stamp:s.sceneStamp};
  const fact={actor:k,permitted:true,visible:true,feet:5,kind:'written',...writing};
  const localFacts=[fact,{...fact,language:'elvish',words:'Unknown.'},{...fact,visible:false,words:'Hidden.'},
    {...fact,medium:'speech',speaker:'guardian',words:'Wrong sense.'}];
  const read=x=>remember(x,k,{...e,facts:localFacts});
  const vision=read(s);eq(view(vision,k).memories,[]);
  setupTongues(s,k);
  const a=read(s);eq(view(a,k).memories,['South.']);eq(view(a,other).memories,[]);
  assert.throws(()=>read(a));
  for(const beast of [true,false]){
    const n=cold(s),origin=beast?'guardian':'sensor',position=p(1,1);
    n.effects.push({caster:k,instance:'sensor',concentration:true,spell:beast?'beast-sense':'arcane-eye',
      target:'guardian',listening:true,until:160,position,plane:'a'});
    const base={origin,permitted:true,live:true,sensed:true,lit:true,clear:true};
    const audio={...base,...speech,kind:'sound'},visual={...base,...writing,kind:'sight'};
    const facts=[audio,visual,{...audio,silence:true,words:'Silent.'},{...audio,speaker:'absent'},
      {...audio,language:undefined,words:'Missing.'},{...audio,kind:'sight',words:'Wrong.'},
      {...visual,language:'elvish',words:'Private.'},{...visual,medium:undefined,words:'Missing.'},
      {...base,kind:'sight',words:'Light.'}];
    const see=(x,observations=facts)=>sense(cold(x),k,'sensor',{...e,position,plane:'a',origin,observations});
    const before=hash(n);
    eq(see(n),{personal:!beast,additional:beast?['Wait.','South.','Light.']:['South.','Light.']});
    eq(see(n),see(n,[audio,visual,facts.at(-1)]));eq(hash(n),before);
    n.effects[0].suppressed=true;
    eq(see(n).additional,['South.','Light.']);
    n.units[k].conditions=[{kind:'other-plane-insanity',id:'plane-2',instance:2,magical:true}];
    eq(see(n).additional,['Light.']);eq(view(read(n),k).memories,[]);
  }
  return {actor:k,local:true,eye:true,beast:true};
}
function remote(k,mode){
  const f=fixture(sensor,k,3),{proof,site,state:s}=f,at=p(s.units[k].position.q+1,5);
  const focus=mode==='seeing'?'glass-eye':'jeweled-horn';
  site.sensors={post:{at,approved:true,available:true,region:'north',familiar:[k]}};
  s.casters[k].components.items=[{id:focus,type:focus,quantity:1,copper:10000,owner:k}];
  Object.assign(proof,{location:'post',at,sense:mode,focus});
  const x=interval(f,600,v=>v.places.garden.sensors.post.available=false);
  const e=event(x,k,{sense:mode,location:'post'});
  const base={actor:k,revision:x.revision,stamp:x.sceneStamp,observed:true,location:'post',
    sense:mode,permitted:true,kind:'creature',subject:'guardian'};
  const facts=[{...base,...speech},{...base,...writing},{...base,...speech,kind:'place',region:'north',words:'Bypass.'},
    {...base,...speech,subject:f.other,words:'Different.'},{...base,...writing,language:'elvish',words:'Unknown.'},
    {...base,...speech,language:'',words:'Invalid.'},{...base,words:'Movement.'}];
  const see=(v,list=facts)=>sensor.observe(cold(v),{...e,facts:list});
  const memories=v=>view(v,k).memories;
  setupTongues(x,k);
  const a=see(x);
  eq(memories(a),[mode==='seeing'?'South.':'Wait.','Movement.']);
  eq(view(a,f.other).memories,[]);eq(a,see(x,[facts[0],facts[1],facts.at(-1)]));
  assert.throws(()=>see(a));
  const y=cold(x);y.clock+=60;
  eq(memories(see(y)),mode==='seeing'?['South.','Movement.']:['Movement.']);
  x.effects.push({spell:'nondetection',target:'guardian',wardKind:'creature',caster:f.other,until:1300});
  eq(memories(see(x)),[]);
  return {actor:k,mode,approved:true,warded:true,afterExpiry:true,privateTwin:true};
}
const rows=['hero','ally'].flatMap(k=>[local(k),remote(k,'seeing'),remote(k,'hearing')]);
console.log(JSON.stringify(rows));

