'use strict';
const assert=require('node:assert/strict');
const {setup,cold}=require('./knowledge.cjs');
const {p}=require('./geometry.cjs');
const {mend,knock,speak,ward,dispel,difficulty,canOpen}=require('../../campaign/spell-world/objects.cjs');
const trace=[];
function objects(actor){
  const {s,other}=setup(actor);
  s.units[actor].place=s.units[other].place='room';
  s.units.door={kind:'object',place:'room',position:p(1,0),closable:true,closed:true,
    wornBy:null,carriedBy:null,fasteners:[{id:'left',kind:'lock',engaged:true},{id:'right',kind:'bar',engaged:true}]};
  s.units.flag={kind:'object',place:'room',position:p(1,0),repairable:true,magicLost:true,carriedBy:other,
    damageSites:['first','second'].map(id=>({id,kind:'tear',partsPresent:true,inches:[12,1,0]}))};
  const cmd=(state,spell,target,instance,rank=2)=>({stamp:'room',revision:state.revision,actor,
    kind:'resolved',spell,targets:[target],instance,rank});
  const proof=(event,extra={})=>({stamp:event.stamp,revision:event.revision,place:'room',actor,target:event.targets[0],
    authorized:true,clear:true,visible:true,accessible:true,touch:true,...extra});
  return {s,other,cmd,proof};
}
function test(){
  for(const actor of ['hero','ally']){
    const {s,other,cmd,proof}=objects(actor);
    const m=cmd(s,'mending','flag','mend',0),work=proof(m,{seconds:60,site:'first'});
    assert.throws(()=>mend(s,m,{...work,accessible:false}));
    for(const change of [r=>r.partsPresent=false,r=>r.inches[2]=13]){
      const bad=cold(s);change(bad.units.flag.damageSites[0]);assert.throws(()=>mend(bad,m,work));
    }
    const fixed=mend(s,m,work);
    assert.equal(fixed.units.flag.magicLost,true);assert.equal(fixed.units.flag.carriedBy,other);
    assert.deepEqual(fixed.units.flag.damageSites.map(x=>x.id),['second']);
    assert.throws(()=>mend(fixed,m,work));
    const l=cmd(fixed,'arcane-lock','door','ward'),authority=proof(l,{allow:[],passwordRef:'phrase',paidDust:true});
    assert.throws(()=>ward(fixed,l,{...authority,paidDust:false}));
    const secured=ward(fixed,l,authority);assert.equal(difficulty(secured,'door',15),25);
    const unseal=(state,lock)=>{
      const k=cmd(state,'knock','door','knock-'+lock);
      const request=proof(k,{lock});
      assert.throws(()=>knock(state,k,{...request,visible:false}));
      const r=knock(state,k,request);assert.equal(r.sound.feet,300);
      assert.equal(r.state.units.door.closed,true);return r.state;
    };
    const half=unseal(secured,'left');assert(!canOpen(half,actor,'door'));
    const barred=unseal(half,'right');
    assert(canOpen(barred,actor,'door'));assert(!canOpen(barred,other,'door'));
    const magic=unseal(barred,'arcane');
    assert(canOpen(magic,other,'door'));assert.equal(difficulty(magic,'door',15),15);
    const expired=cold(magic);expired.clock+=600;
    assert(!canOpen(expired,other,'door'));assert(canOpen(expired,actor,'door'));
    const word={actor:other,stamp:'room',target:'door',revision:expired.revision};
    assert.throws(()=>speak(expired,word,{...word,matched:'other',audible:true}));
    const password=speak(expired,word,{...word,matched:'phrase',audible:true});
    assert(canOpen(password,other,'door'));assert(!canOpen({...password,clock:760},other,'door'));
    assert.deepEqual(password.units[actor],s.units[actor]);assert.deepEqual(password.units[other],s.units[other]);
    const unwarded=dispel(expired,word,{...word,instance:'ward',resolved:true});
    assert(canOpen(unwarded,other,'door'));assert.equal(unwarded.units.door.closed,true);
    assert.throws(()=>dispel(unwarded,{...word,revision:unwarded.revision},{...word,instance:'ward',resolved:true}));
    trace.push({actor,stillClosed:true,repairedSites:1,fasteners:2,knockSeconds:600,passwordSeconds:60,sound:300});
  }
  console.log(JSON.stringify(trace));
}
if(require.main===module)test();
module.exports={objects};
