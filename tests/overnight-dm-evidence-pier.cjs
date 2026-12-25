'use strict';
// Disposable public policy. No synthetic nouns, event codes or suggested
// choices are installed on the ordinary House adapter.
const assert=require('node:assert/strict');
const {DMLink:L,Characters:C}=require('../campaign/game-runtime.cjs');
const E=require('../campaign/dm-house-events43.cjs');
const {bind}=require('../campaign/dm-reasoning/evidence-core.cjs');
const talk='Talk to the ferryman';
const api=bind({
  current({v}){
    const facts=[],actions=[];
    if(v.place!=='Practice pier')return {facts,actions};
    if(v.items.includes('Brass token'))facts.push({subject:'token',predicate:'material',
      value:'brass',text:'You see a brass token on the pier.'});
    if(v.people.includes('Ferryman')){
      facts.push({subject:'ferryman',predicate:'presence',value:true,text:'The ferryman is here.'});
      for(const a of v.actions)if(a.verb==='talk'&&a.label===talk)
        actions.push({subject:'ferryman',verb:a.verb,label:talk,choice:a.id});
    }
    return {facts,actions};
  },
  event(r,{scope}){
    const claim={subject:'ferryman',predicate:'accepts',related:['token'],kind:'report'};
    if(r.cause==='pier.return'||r.cause==='pier.depart'){
      const back=r.cause==='pier.return';
      return {subject:'ferryman',predicate:'presence',kind:'change',value:back,
        text:back?'You saw the ferryman return.':'You saw the ferryman leave.'};
    }
    if(r.cause==='pier.token')return {kind:'knowledge',subject:'token',predicate:'material',
      value:'brass',text:'You remember finding a brass token.'};
    if(r.cause==='pier.relay'&&r.target===scope.actor&&r.data?.from==='hero'&&r.target==='ally'&&
      r.audience.includes('hero')&&r.data?.material==='brass')
      return {...claim,speaker:'companion',value:'brass',text:'Your companion said the ferryman accepts brass.'};
    if(r.cause==='pier.report'&&r.target===scope.actor&&['brass','silver'].includes(r.data?.material))
      return {...claim,speaker:'ferryman',value:r.data.material,
        text:'The ferryman said he accepts '+r.data.material+'.'};
    if(r.cause==='pier.revoke')return {...claim,speaker:'ferryman',revoke:true};
  }
});
const actor='hero',play='a'.repeat(32),K=C.house43.creator;
const row=(cause,audience=[actor],data,target=audience[0])=>({kind:'repeat',cause,audience,target,data});
const report=material=>row('pier.report',['hero'],{material});
const heard=[row('pier.token'),report('brass'),row('pier.depart'),row('pier.return')];
const relay=row('pier.relay',['hero','ally'],{from:'hero',material:'brass'},'ally');
function open({who=actor,events=heard,here=true,light=true,smoke=false,present=false,
  token=true,company=false,hidden='private',offers=[],withdraw=false}={}){
  const draft=K.party(K.defaults('fighter'),{...K.defaults('fighter'),name:'Pip'});
  const s=E.start({inventory:{entry:'yard'}},{seed:3,play,partyBuild:draft});
  s.actor=who;s.revision=events.length;
  const m=s.members[who];m.position=[1,0,0];
  if(light)m.light={kind:'torch',until:60};
  if(smoke)s.world.smoke=['yard'];
  if(present)s.fight={party:[who]};
  const state={revision:L.digest(['pier',1]),play:s};
  const rules=L.digest(['public','pier']);
  let head=L.digest([play,who,here,light,smoke,present,token,company,hidden,offers,withdraw]);
  const steps=events.map((entry,i)=>{
    const revision=i+1;
    head=L.digest([head,revision,entry?.cause??null]);
    return {head,revision};
  });
  const actions=[{id:'internal:door',verb:'inspect',label:'Open the door'},
    ...(here&&!withdraw?[{id:'internal:talk',verb:'talk',label:talk}]:[]),...offers];
  const view={actor:who,head,actions,place:'Practice pier',together:company,
    text:'Synthetic scenery '+hidden,people:here?['Ferryman',hidden]:[hidden],
    items:token?['Brass token',hidden]:[hidden],facts:[hidden],bag:[hidden],journal:[{line:hidden}]};
  const dm={revision:state.revision,rules,head:q=>{assert.equal(q,state);return head},
    member:(q,k)=>q.play.sheets[k],view:()=>view,steps:()=>steps,
    resolve(q,h){
      assert.equal(q,state);
      assert.deepEqual(h,{play,edition:state.revision,rules,...steps[h.revision-1]});
      const event=events[h.revision-1];
      return event?[event]:[];
    }};
  const stamp=L.digest([play,s.revision,head]);
  return {api,dm,state,view,request:{play,actor:who,stamp},snapshot:api.snapshot(dm,state)};
}
module.exports={open,api,row,heard,relay,report,talk};
