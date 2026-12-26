'use strict';
const assert=require('node:assert/strict');
const {api,fixture,list,step,risk}=require('./action-economy58-fixture.cjs'),G=api('unified-combat').ActionEconomy;
const clone=o=>JSON.parse(JSON.stringify(o));
function find(s,name,grant=false){
 const choices=list(s);
 const c=choices.find(r=>r.key.action===name&&!!r.key.granted===grant);
 assert(c,'No '+(grant?'granted ':'')+name);
 return c;
}
function cast(s,k='ally'){
 const price=s.sheets.hero.resources.psi;
 const choice=list(s).find(c=>G.isGrant(c.key)&&c.key.key===k);
 assert(choice);step(s,choice,true);
 assert.equal(s.sheets.hero.resources.psi,price-1);
}
const act=(s,name,grant)=>step(s,find(s,name,grant));
function journey(observe=()=>{}){
 const s=fixture(),trace=[];
 function see(name,action,bonus,attacks,granted){
  const before=structuredClone(s);
  const value=G.budget(s);
  assert.deepEqual(value,{v:1,action,bonus,attacks,granted},name);
  const choices=list(s);
  assert.deepEqual(s,before,'previews must not change state');
  assert(!choices.some(c=>c.key.granted&&!['strike','dash','disengage','unarmed'].includes(c.key.action)));
  const actor=s.actor;
  const visible=G.project({active:actor,end:'end'},s,{actor});
  assert.deepEqual(visible.economy,value);
  assert(!G.project({active:actor,end:'end'},s,{actor,pending:true}).economy);
  assert(!G.project({active:actor,end:'end'},s,{actor:actor==='hero'?'ally':'hero'}).economy);
  trace.push({name,actor,...value});observe(name,s,choices);
 }
 see('before',1,1,0,0);
 cast(s);see('grant',1,0,0,0);
 assert(!list(s).some(c=>c.key.granted));
 act(s,'end');see('recipient',1,1,0,1);
 const start=clone(s);
 act(s,'strike');see('normal',0,1,1,1);
 const withExtra=clone(s);
 act(s,'pug-one-two');see('bonus',0,0,1,1);
 act(s,'pug-extra');see('extra',0,0,0,1);
 const cold=clone(s),offer=find(s,'strike',true);
 const result=step(s,offer);
 assert.equal(result.filter(r=>r.cause.startsWith('attack')).length,1);
 assert.deepEqual(step(cold,clone(offer)),result);
 assert.deepEqual(cold,s);
 see('granted',0,0,0,0);
 assert(!list(s).some(c=>c.key.granted||c.key.action==='pug-extra'));
 const before=clone(s);
 assert.throws(()=>step(s,offer));
 assert.deepEqual(s,before);
 return {trace,start,withExtra,after:s};
}
function checks(){
 const {trace,start,withExtra,after}=journey();
 const held=clone(withExtra);
 for(const k of ['reaction','strikeChoice','volley']){
  held.fight[k]={};
  assert.equal(G.budget(held),null);delete held.fight[k];
 }
 const invalid=clone(withExtra);
 assert.throws(()=>risk.perform(invalid,{op:'battle',key:{action:'dodge',key:'ally',granted:1}},[]));
 assert.deepEqual(invalid,withExtra);
 act(withExtra,'strike',true);
 assert.equal(G.budget(withExtra).attacks,1);
 assert.equal(G.budget(withExtra).granted,0);
 act(withExtra,'pug-extra');assert.equal(G.budget(withExtra).attacks,0);
 const early=clone(start);
 act(early,'dash',true);
 assert.deepEqual(G.budget(early),{v:1,action:1,bonus:1,attacks:0,granted:0});
 assert(early.fight.turns.extra>0);
 for(const x of [start,after]){
  const rows=act(x,'end');
  assert(!x.fight.effects.ally.extraTime&&!x.fight.effects.ally.borrowed);
  assert(!list(x).some(c=>c.key.granted));
  while(x.fight.reaction){
   assert.equal(G.budget(x),null);
   const decline=list(x).find(c=>c.key.action==='decline');
   assert(decline,'require an approved reaction choice');
   rows.push(...step(x,decline));
  }
  assert(rows.some(r=>r.cause==='mystic.lethargy'),'caster owes next turn');
  assert(!x.fight.effects.hero.debt);
 }
 const self=fixture();
 act(self,'dodge');cast(self,'hero');
 assert.equal(G.budget(self).action,0);
 assert.equal(G.budget(self).granted,1);
 act(self,'disengage',true);
 assert.equal(G.budget(self).granted,0);
 assert(self.fight.turns.disengaged);
 console.log(JSON.stringify({trace,restored:'identical',grantFirst:true,expired:2,blocked:true,self:'disengage'}));
}
if(require.main===module)checks();
module.exports={journey};
