'use strict';
// Every request in this test terminates in a public synthetic stream, including
// fake identity setup. No live network, keyring, account or player data.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {setImmediate:turn}=require('node:timers/promises');
const R=process.env.SNAPSHOT?path.resolve(process.env.SNAPSHOT):path.resolve(__dirname,'..');
const read=name=>require(path.join(R,'campaign',name+'.cjs'));
const fixture=require('./overnight-dm-evidence-pier.cjs'),{fake}=require('./chatgpt-auth47.cjs');
const f=fake();
const pkt=(p,indices,relation='describe',action=null)=>({kind:'explain',indices,relation,
  text:indices.map(i=>p.facts[i]).join(' '),action});
const peer='synthetic-peer',logs=[];
let respond,context,service,adapter,auth,active,device;
function wireText(text){
  const response={status:'completed',output:[{type:'message',role:'assistant',status:'completed',
    content:[{type:'output_text',text}]}]};
  return new Response(JSON.stringify(response),{headers:{'content-type':'application/json'}});
}
function open(){
  adapter=read('chatgpt47').open({root:f.root,vault:f.options.vault,now:f.options.now,
    fetcher:async(url,opts)=>{
      if(url!=='https://api.openai.com/v1/responses')return f.options.fetcher(url,opts);
      const body=JSON.parse(opts.body);
      assert.equal(body.model,'gpt-6-luna');
      const prompt=JSON.parse(body.input[0].content);logs.push(prompt);
      assert.deepEqual(Object.keys(prompt),['question','facts','actions']);
      assert.equal(body.store,false);
      assert.equal(body.text.format.name,'scene_explanation');
      const answer=respond(prompt);
      return wireText(typeof answer==='string'?answer:JSON.stringify({answer}));
    }});
  service=read('ask-dm47').create(device,adapter,{now:f.options.now,evidence:context?.api});
  assert.equal(service.reasoning,1);
}
const direct=(op,data={},who=peer)=>service.handle(who,{op,...auth,...data});
async function submit(question,reply,follow){
  const before=logs.length;
  const start=direct('dm-review',{typed:true,question,reasoning:1,...(follow?{follow}:{})});
  assert.equal(start.state,'reviewed');
  const {operation,review}=start;
  active={operation,review};
  respond=reply;
  assert.equal(logs.length,before);
  assert.equal(direct('dm-send',active).state,'pending');
  assert.equal(direct('dm-send',active).state,'pending');
  let done;
  for(let i=0;i<30;i++){
    await turn();
    done=direct('dm-status',active);
    if(done.state!=='pending')break;
  }
  assert.equal(logs.length,before+1);
  assert.equal(logs.at(-1).question,question);
  assert.deepEqual(direct('dm-status',active),done);
  if(done.state==='complete')assert.deepEqual(direct('dm-send',active),done);
  assert.equal(logs.length,before+1);
  return done;
}
(async()=>{
 try{
   const login=f.start();
   await login.finish(login.params);
   context=fixture.open({hidden:'OMITTED-CANARY'});
   device={dmSnapshot:()=>context.snapshot};
   auth=context.request;
   open();
   const before=structuredClone(context.state);
   const seen=await submit('What can I see?',p=>pkt(p,[p.facts.findIndex(x=>x.includes('on the pier'))]));
   assert.equal(seen.result.kind,'explain');
   assert.match(seen.follow,/^[a-f0-9]{32}$/);
   const followUp={typed:true,reasoning:1,question:'Why keep it?',follow:seen.follow};
   assert.equal(direct('dm-review',followUp,'another-peer').state,'stale');
   assert.equal(direct('dm-review',{...followUp,follow:'f'.repeat(32)}).state,'stale');
   const why=await submit(followUp.question,p=>pkt(p,['on the pier','return','accepts'].map(word=>
     p.facts.findIndex(f=>f.includes(word))),'reported'),seen.follow);
   assert.match(why.result.text,/might/);
   const advice=await submit('Can I ask him?',()=>({kind:'action',indices:[0],relation:'describe',text:'',action:null}),why.follow);
   assert.equal(advice.result.label,fixture.talk);
   assert(!JSON.stringify(logs[2]).includes('Why keep it?'));
   assert(!JSON.stringify(logs).includes('OMITTED-CANARY'));
   assert.deepEqual(context.state,before);
   context=fixture.open({who:'ally'});
   assert.equal(direct('dm-status',active).state,'stale');
   context=fixture.open({hidden:'OMITTED-CANARY'});
   const forged=await submit('What can I see?',p=>({...pkt(p,[0]),text:'There are secret doors here.'}));
   assert.deepEqual(forged.result,{kind:'clarify'});
   const dup=await submit('What can I see?',p=>JSON.stringify({answer:pkt(p,[0])}).replace('"indices":','"indices":[1],"indices":'));
   assert.equal(dup.state,'invalid');
   const wait=direct('dm-review',{question:'What can I see?',typed:true,reasoning:1});
   const handle={operation:wait.operation,review:wait.review};
   assert.equal(direct('dm-cancel',handle).state,'cancelled');
   assert.equal(direct('dm-send',handle).state,'cancelled');
   f.time+=300001;
   assert.equal(direct('dm-status',active).state,'expired');
   assert.equal(logs.length,5);
   service.close();open();
   assert.equal(direct('dm-status',active).state,'unknown');
   assert.equal(direct('dm-review',followUp).state,'stale');
   assert.equal(logs.length,5);
   assert(!/ferryman|brass|OMITTED|What can I/i.test(JSON.stringify(f.store.attempts())));
   service.close();context=null;
   const K=read('game-runtime').Characters.house43.creator;
   const draft=K.party(K.defaults('wizard'),{...K.defaults('cleric'),name:'Mira'});
   const dir=path.join(f.root,'play'),play='5'.repeat(32),width=320;
   device=read('session-desktop40').openPlaytest(dir);
   const view=device.handle({op:'new',play,width,draft});
   auth={play,actor:view.actor,stamp:view.stamp};
   open();
   const opening=await submit('What do the kids look like?',p=>pkt(p,[p.facts.findIndex(x=>x.includes('children'))]));
   assert.equal(opening.result.kind,'explain');
   assert.match(opening.result.text,/children/i);
   assert.deepEqual(device.handle({op:'resume',play,width}),view);
   assert.equal(f.store.attempts().rows.length,6);
   console.log('PASS 6 synthetic responses, linked conversation, forged and stale refusals, restart, redacted attempts and ordinary House view unchanged.');
 }finally{service?.close();device?.close?.();f.cleanup()}
})().catch(err=>{console.error(err);process.exitCode=1});
