'use strict';
// Synthetic policy only. No provider, speech logs, saves or sessions.
const {test}=require('node:test'),assert=require('node:assert/strict');
const {create}=require('../campaign/dm-reasoning/answer.cjs');
const F=require('./overnight-dm-evidence-pier.cjs');
const {bind}=require('../campaign/dm-reasoning/evidence-core.cjs');
const peer='local-a',cfg={peer,expires:2000},clarify={kind:'clarify'};
const local=()=>create({evidence:F.api,now:()=>1000});
const fact=(...indices)=>({kind:'facts',indices});
const idx=(p,subject,kind,value)=>p.refs.findIndex(r=>r.subject===subject&&r.kind===kind&&(value===undefined||value===r.value));
const item=p=>idx(p,'token','sight'),report=p=>idx(p,'ferryman','report');
const draft=(p,relation,indices)=>({kind:'explain',relation,indices,text:indices.map(i=>p.refs[i].text).join(' ')});
const reason=p=>draft(p,'reported',[item(p),idx(p,'ferryman','change',true),report(p)]);
const get=(a,s,q,follow)=>a.prepare(s,q,{peer,follow});
test('personal exchange, display-only handles, rechecking and zero gameplay writes',()=>{
  const a=local(),{state,snapshot:s}=F.open(),before=structuredClone(state);
  const p=get(a,s,'What can I see?');
  const description=a.resolve(p,fact(item(p)),s);
  assert.equal(description.text,p.refs[item(p)].text);
  assert.equal(get(a,s,'Why?'),null);
  assert.equal(a.remember(p,{...description,text:'altered'},cfg),null);
  const h=a.remember(p,description,cfg);
  assert.match(h,/^[0-9a-f]{32}$/);
  assert.equal(h,a.remember(p,description,cfg));
  assert(get(a,s,'Which one?',h));
  const next=get(a,s,'Why keep it?',h);
  assert.equal(next.packet.question,'Why keep it?');
  assert.deepEqual(Object.keys(next.packet),['question','facts','actions']);
  assert(!JSON.stringify(next.packet).includes(h));
  const explanation=a.resolve(next,reason(next),s);
  assert.match(explanation.text,/return\..*said.*brass.*might/);
  assert(a.recheck(next,explanation,s));
  const link=a.remember(next,explanation,cfg);
  assert(link&&link!==h);
  assert(a.recheck(next,explanation,s));
  assert.equal(get(a,s,'Why?',h),null);
  const advice=get(a,s,'Can I ask him?',link);
  assert.deepEqual(advice.packet.actions,[F.talk]);
  const offer=a.resolve(advice,{kind:'action',index:0},s);
  assert.equal(offer.label,F.talk);assert.equal(offer.choice,'internal:talk');
  assert.match(offer.text,/here.*recall.*said/);
  assert(a.recheck(advice,offer,F.open().snapshot));
  assert(!a.recheck(advice,{...offer,label:'Changed'},s));
  assert.deepEqual(state,before);
});
test('ambiguous references, actor, peer, expiry, restart, explicit corrections and changed authorization',()=>{
  const s=F.open().snapshot;let t=1000;
  const a=create({evidence:F.api,now:()=>t});
  const p=get(a,s,'What can I see?'),result=a.resolve(p,fact(item(p)),s),h=a.remember(p,result,cfg);
  assert.equal(a.prepare(s,'Why?',{peer:'other',follow:h}),null);
  assert.equal(get(a,F.open({who:'ally'}).snapshot,'Why?',h),null);
  assert.equal(get(a,F.open({token:false}).snapshot,'Which one?',h),null);
  assert.equal(get(local(),s,'Why?',h),null);
  assert.equal(get(a,s,'Why did he return?',h),null);
  const correction=get(a,s,'No, I meant the door.',h);
  assert(correction.refs.every(r=>r.subject==='door'));
  assert.equal(get(a,s,'I meant the counterweight.',h),null);
  const different=get(a,s,'Why?',h);
  const joined=a.resolve(different,reason(different),s);
  assert.match(joined.text,/might/);
  // A generic description of separate topics cannot force a single anchor.
  assert.deepEqual(a.resolve(p,fact(item(p),idx(p,'ferryman','sight')),s),clarify);
  const both=get(a,s,'What is around here?'),mix=a.resolve(both,reason(both),s);
  assert.equal(mix.kind,'explain');assert.equal(a.remember(both,mix,cfg),null);
  assert.equal(get(a,s,'Which one?',h),null);
  const again=get(a,s,'Which token?'),link=a.remember(again,a.resolve(again,fact(item(again)),s),cfg);
  assert(get(a,s,'Why?',link));t=2000;
  assert.equal(get(a,s,'Why?',link),null);
  a.clear();assert.equal(get(a,s,'Why?',link),null);
});
test('two full compositions, exact attribution and defensive rejection of unsupported clauses',()=>{
  const a=local(),s=F.open().snapshot,p=get(a,s,'Why keep the token?'),proposed=reason(p);
  const one=a.resolve(p,proposed,s);
  const two=a.resolve(p,{...proposed,text:proposed.text.replace('You see','You can see')
    .replace('said he','said that he')+' That makes the token a possible match.',action:null},s);
  assert(one.text&&two.text&&one.text!==two.text);
  assert(!one.choice&&!two.choice&&two.text.length<=512);
  for(const text of [one.text.replace('The ferryman said','Your companion said'),
    one.text.replace('accepts','does not accept'),one.text.replace('a brass token','three brass tokens'),
    one.text.replace('might be','is'),one.text+' Passage is free.',one.text+'\u200b',one.text+' '.repeat(512)]){
    assert.deepEqual(a.resolve(p,{...proposed,text},s),clarify);
  }
  for(const altered of [{indices:[0,0]},{indices:[0,100]},{indices:[-1]},{indices:new Array(2)},
    {relation:'cause'},{relation:'describe'},{action:0},{action:undefined},{extra:true}]){
    assert.deepEqual(a.resolve(p,{...proposed,...altered},s),clarify);
  }
  assert.deepEqual(a.resolve(p,{kind:'clarify'},s),clarify);
  assert.deepEqual(a.resolve(structuredClone(p),proposed,s),clarify);
  assert.deepEqual(a.resolve(p,proposed,F.open({who:'ally'}).snapshot),clarify);
});
test('speaker changes, corrections, absent reports and departure preserve uncertainty',()=>{
  for(const options of [{who:'ally'},{events:[...F.heard,F.report('silver')]},
    {events:[...F.heard,F.row('pier.revoke')]},{events:[]}]){
    const a=local(),s=F.open(options).snapshot,p=get(a,s,'Why keep the token?');
    assert.deepEqual(a.resolve(p,fact(item(p),report(p)),s),clarify);
  }
  const a=local(),s=F.open({who:'ally',events:[...F.heard,F.relay]}).snapshot,p=get(a,s,'Why keep the token?');
  const relay=draft(p,'reported',[item(p),report(p)]);
  assert.match(a.resolve(p,relay,s).text,/Your companion said/);
  assert.deepEqual(a.resolve(p,{...relay,text:relay.text.replace('Your companion said the ferryman','The ferryman said he')},s),clarify);
  const away=F.open({here:false,events:[...F.heard,F.row('pier.depart')]}).snapshot;
  const past=get(a,away,'What did the ferryman say?');
  assert.match(a.resolve(past,fact(report(past)),away).text,/said/);
  const now=get(a,away,'Is the ferryman still here?');
  assert.deepEqual(a.resolve(now,fact(report(now)),away),clarify);
});
test('chronology, contrast and explicit visibility cause are separate meanings',()=>{
  const a=local(),s=F.open().snapshot,p=get(a,s,'What changed?');
  const seq=draft(p,'sequence',[idx(p,'ferryman','change',false),idx(p,'ferryman','change',true)]);
  assert.match(a.resolve(p,seq,s).text,/Earlier.*Later/);
  assert.match(a.resolve(p,fact(...seq.indices.slice().reverse()),s).text,/Earlier.*Later/);
  assert.deepEqual(a.resolve(p,{...seq,relation:'cause'},s),clarify);
  assert.deepEqual(a.resolve(p,{...seq,indices:seq.indices.slice().reverse()},s),clarify);
  const light=F.open({events:[F.row('light.expired',undefined,{at:5})]}).snapshot;
  const q=get(a,light,'What changed about the light?');
  const pair=draft(q,'contrast',[idx(q,'light','change'),idx(q,'light','sight')]);
  assert.match(a.resolve(q,pair,light).text,/went out.*Now/);
  for(const opt of [{smoke:true},{light:false}]){
    const fog=F.open(opt).snapshot,why=get(a,fog,'Why can I not see?');
    const cause=draft(why,'cause',[idx(why,'light','sight')]);
    assert.match(a.resolve(why,cause,fog).text,/because/);
  }
});
test('display and selection refuse ambiguous, unavailable, stale-price and unrelated actions',()=>{
  const a=local(),s=F.open().snapshot,p=get(a,s,'Can I ask the ferryman?');
  const ask={...draft(p,'describe',[idx(p,'ferryman','sight')]),action:0};
  const result=a.resolve(p,ask,s);
  assert.equal(result.label,F.talk);
  for(const change of [{withdraw:true},{here:false},{who:'ally'},{offers:[{id:'other',verb:'talk',label:F.talk}]}]){
    const fresh=F.open(change).snapshot;
    assert(!a.recheck(p,result,fresh));
    assert.deepEqual(a.resolve(p,ask,fresh),clarify);
    const next=get(a,fresh,'Can I ask the ferryman?');
    if(!change.who)assert(!next?.packet.actions.length);
  }
  for(const q of ['What can I see?','Why did he return?','What happened?','Can I open the ferryman?']){
    const selection=get(a,s,q);
    assert.deepEqual(a.resolve(selection,{kind:'action',index:0},s),clarify);
  }
  const ineligible=F.open();
  ineligible.state.play.members.hero.status='lost';
  assert.deepEqual(a.resolve(p,ask,F.api.snapshot(ineligible.dm,ineligible.state)),clarify);
  const door=get(a,s,'Can I open the door?');
  assert.equal(a.resolve(door,{kind:'action',index:0},s).label,'Open the door');
  const atPrice=bind({current({v}){
    const x=v.actions.find(a=>a.verb==='talk');
    return {facts:[{subject:'guide',predicate:'presence',value:true,text:'The guide is here.'}],
      actions:[{subject:'guide',choice:x.id,verb:x.verb,label:x.label}]};
  }});
  const price=create({evidence:atPrice}),sample=F.open();
  const capture=()=>atPrice.snapshot(sample.dm,sample.state);
  sample.view.actions[1].label='Ask the guide · 1 coin';
  const first=capture(),choice=get(price,first,'Can I ask the guide?');
  const suggestion=price.resolve(choice,{kind:'action',index:0},first);
  assert.equal(suggestion.label,'Ask the guide · 1 coin');
  sample.view.actions[1].label='Ask the guide · 2 coins';
  const changed=capture();
  assert.deepEqual(first.scope,changed.scope);
  assert(!price.recheck(choice,suggestion,changed));
  assert.deepEqual(price.resolve(choice,{kind:'action',index:0},changed),clarify);
});
