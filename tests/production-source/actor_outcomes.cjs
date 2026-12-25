'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const source='../../campaign/production-source/';
const {review}=require(source+'actor_outcomes.cjs');
const {load:regional}=require(source+'regions-v2.cjs');
const {load:profiles}=require(source+'actor-specials.cjs');
const {digest,wire}=require('../../campaign/rules-expansion/record.cjs');
function read(name){
  const root=path.resolve(__dirname,'../../private/campaigns/production-source');
  const file=path.join(root,name+'.json');
  for(const p of new Set([path.resolve(root,'../..'),path.dirname(root),root,path.dirname(file),file])){
    const st=fs.lstatSync(p);
    assert(st.uid===process.getuid()&&!(st.mode&0o077));
    assert(file===p?st.isFile()&&st.nlink===1:st.isDirectory());
  }
  return fs.readFileSync(file,'utf8');
}
const count={saveTests:0,primaryCases:0,directions:0,missingOpposite:0,refusals:0,restores:0,
  unsupportedClockDomains:0,clockBoundaries:0,writerEdges:0,calendarHolds:0,repeatPass:0,repeatFail:0,early:0,expiryEdges:0,permissions:0};
function denied(fn){assert.throws(fn);count.refusals++;}
function result(z,status){
  assert.deepEqual(Object.keys(z).sort(),['permissions','reference','revision','status','terminal']);
  assert(!z.terminal);assert.deepEqual(z.permissions,[]);assert.equal(z.status,status);
  if(['unknown','unpositioned'].includes(status))assert.equal(z.reference,null);else assert.match(z.reference,/^[a-f0-9]{64}$/);
  count.restores++;
}
function saves(index,packet){
  const files={regional:read('regions-v2'),rules:read('rules'),cast:read('roster-v2')};
  const decisions=JSON.parse(files.regional).tests;
  const resolve=index.regionalReader(files),owner=regional(files);
  denied(()=>index.regionalReader({...files,regional:files.regional+' '}));
  const seen=new Set(),rows=packet.verdicts.filter(q=>q.binding);
  for(const decision of new Set(rows.map(q=>q.binding.decision))){
    const q=decisions.find(r=>r.id===decision),facts={},scene={};
    for(const t of q.requires)(t.subject==='scene'?scene:facts)[t.key]=t.is;
    if(q.options.advantage)facts[q.options.advantage]=false;
    if(q.options.modifier)facts[q.options.modifier.key]=!q.options.modifier.is;
    const id='actor',v={id:'visit',decision,region:q.region,variant:0,participants:[{actor:id,facts}],
      present:[id],witnesses:[id],trigger:q.options.trigger??null,place:q.options.place??null,scene,reports:[]};
    const party=[{id,level:1,scores:{str:10,dex:10,con:10,int:10,wis:10,cha:10},skills:[],saves:[],tools:[]}];
    const scope={id:'test',party,visits:[v]},writer=owner.tour(scope);
    const send=(s,verb,extra={})=>writer.send(s,{request:verb,revision:s.revision,actor:id,verb,visit:v.id,...extra},
      {play:scope.id,revision:s.revision,frame:verb==='cancel'?null:v});
    const restore=s=>{const {text,head}=writer.checkpoint(s);return resolve(scope,text,head);};
    const before=send(writer.start(),'prepare');
    denied(()=>restore(before));denied(()=>restore(send(before,'cancel')));
    const primary=rows.filter(m=>m.binding.decision===decision&&m.binding.stage!=='repeat');
    const dc=q.checks[0].dc;
    count.saveTests++;
    for(const face of [dc-1,dc]){
      const s=send(before,'confirm',{faces:[[face]]});
      const cp=writer.checkpoint(s);
      assert.equal(s.results.at(-1).success,face===dc);
      if(!primary.length){denied(()=>restore(s));continue;}
      const found=primary.find(t=>t.direction===(face===dc?'pass':'fail'));
      const out=restore(s);
      result(out,found?'compare':'unknown');
      assert.equal(out.revision,s.revision);
      if(found){seen.add(found.id);count.directions++;}else count.missingOpposite++;
      assert.deepEqual(restore(s),out);count.primaryCases++;
      denied(()=>resolve({...scope,id:'other'},cp.text,cp.head));
      denied(()=>resolve(scope,cp.text,cp.head+'a'));
      const edited=structuredClone(s);
      edited.results.at(-1).success=face!==dc;
      denied(()=>resolve(scope,wire(edited),digest(wire(edited))));
      denied(()=>restore(send(s,'archive')));
    }
  }
  assert.equal(seen.size,21);
}
function timed(index,packet){
  denied(()=>index.clock('other'));
  for(const z of packet.records){
    if(!z.clocks.length)continue;
    const token=z.clocks[0];
    if(!token.fixed){denied(()=>index.clock(z.id));count.unsupportedClockDomains++;continue;}
    const {api,observe}=index.clock(z.id),{clock,ticks}=token.fixed;
    const step=(s,verb,more)=>api.send(s,{verb,revision:s.revision,request:'a'+s.revision,...more});
    const inspect=s=>{const cp=api.checkpoint(s);return observe(cp.text,cp.head);};
    denied(()=>inspect(api.start()));
    const begin=step(api.start(),'begin',{id:token.id});
    denied(()=>inspect(step(begin,'cancel',{id:token.id})));
    const other=step(begin,'advance',{clock:clock==='second'?'round':'second',ticks});
    result(inspect(other),'before');
    const left=step(other,'advance',{clock,ticks:ticks-1});
    const cp=api.checkpoint(left);
    denied(()=>observe(cp.text,cp.head+'0'));
    const at=step(api.restore(cp.text,cp.head),'advance',{clock,ticks:1});
    const after=step(at,'advance',{clock,ticks:1});
    for(const s of [left,at,after]){
      const view=inspect(s);
      result(view,s===left?'before':'reached');count.clockBoundaries++;
      assert.equal(view.revision,s===left?null:at.revision);
      assert.deepEqual(view,inspect(s));
    }
  }
}
function writerEdges(index,packet){
  const w=require(source+'outcome-clock-writers.cjs');
  const {journal}=require('../shared-session-fixture.cjs');
  const extension=read('optical-v1/timing'),late=read('outcome-time-review');
  const rows=packet.records.filter(r=>r.clocks.length===1);
  const calendar=rows.find(r=>!r.clocks[0].fixed);
  const held=index.writerClock(calendar.id,extension,late);
  denied(()=>index.writerClock(calendar.id,extension+' ',late));
  denied(()=>index.writerClock(calendar.id,extension,late+' '));
  for(const r of rows.filter(r=>r.clocks[0].fixed)){
    const observe=index.writerClock(r.id,extension,late);
    const ticks=r.clocks[0].fixed.ticks;
    const j=journal(),readTrace=j.trace;
    const start=readTrace();
    const samples=[];
    for(let i=0;j.f.state.play.clock<=ticks;i++){
      assert(i<320);
      if(j.f.state.play.clock+3600<=ticks-1)j.short();else j.step();
      if(j.f.state.play.clock<ticks-1)continue;
      assert.equal(j.f.state.play.clock,ticks-1+samples.length);
      const trace=readTrace();
      samples.push(trace);
      const reply=observe(start,trace);
      result(reply,['before','at','after'][samples.length-1]);
      assert.equal(reply.revision,samples.length<2?null:samples[1].steps.length);
      count.writerEdges++;
      result(held(start,trace),'unpositioned');count.calendarHolds++;
      j.f.resume();
      assert.deepEqual(observe(start,readTrace()),reply);
      denied(()=>observe(trace,start));denied(()=>observe(start,{...trace}));
    }
    assert.equal(samples.length,3);
  }
}
function effect(index){
  const files={cast:read('roster-v2'),fields:read('actor-fields-v1'),profiles:read('profiles'),specials:read('actor-specials-v1')};
  const owner=profiles(files),inspect=index.actorReader(files);
  denied(()=>index.actorReader({...files,specials:files.specials+' '}));
  const special=JSON.parse(files.specials).cases.find(c=>c.result.kind==='repeat');
  const cases=JSON.parse(fs.readFileSync(0,'utf8')).samples;
  for(const {cfg,cp,command,expected} of cases){
    if(cfg.members[0].profile!==special.source)continue;
    const api=owner.open(cfg),original=api.restore(cp.text,cp.head);
    denied(()=>inspect(cfg,cp.text,cp.head));
    const s=api.send(original,command);
    const mark=api.checkpoint(s);
    assert.equal(mark.head,expected);
    const view=t=>{const p=api.checkpoint(t);return inspect(cfg,p.text,p.head);};
    if(!s.effects.length){denied(()=>view(s));continue;}
    denied(()=>inspect({...cfg,id:'elsewhere'},mark.text,mark.head));
    denied(()=>inspect(cfg,mark.text,cp.head));
    const edited=structuredClone(s);
    edited.effects[0].active=!edited.effects[0].active;
    denied(()=>inspect(cfg,wire(edited),digest(wire(edited))));
    if(s.rolls.length>1){
      const pass=s.rolls.at(-1).success;
      result(view(s),pass?'repeat':'ongoing');
      if(pass)count.repeatPass++;else count.repeatFail++;
    }else if(!s.effects[0].active){result(view(s),'early');count.early++;}
    else{
      const observe=view(s);
      assert.equal(observe.revision,s.revision);
      result(observe,'ongoing');
      const advance=(from,seconds)=>api.send(from,{verb:'elapsed',seconds,revision:from.revision,request:'t'+from.revision});
      const left=advance(s,special.result.duration-1);
      const at=advance(left,1),after=advance(at,1);
      for(const frame of [left,at,after]){
        const z=view(frame);
        result(z,frame===left?'ongoing':'elapsed');
        assert.equal(z.revision,frame===left?s.revision:at.revision);
        assert.deepEqual(view(frame),z);count.expiryEdges++;
      }
    }
    assert.deepEqual(api.send(s,command),s);
  }
}
if(process.argv.includes('--synthetic')){
  denied(()=>review('player','{}','{}'));denied(()=>review('editor','{}','{}'));
  assert.deepEqual(require('./shared-clock-test.cjs').exercise().seconds,[1,2,3]);
  console.log('Public boundary and role refusals passed. Private packet review not run.');
}else try{
  const src=read('outcome-sources'),raw=read('actor_outcomes-v1'),packet=JSON.parse(raw);
  denied(()=>review('player',raw,src));denied(()=>review('editor',raw+' ',src));
  denied(()=>review('editor',raw,src+' '));
  const index=review('editor',raw,src);
  saves(index,packet);timed(index,packet);writerEdges(index,packet);effect(index);
  for(const [k,n] of Object.entries({saveTests:13,primaryCases:24,directions:21,missingOpposite:3,
    unsupportedClockDomains:1,clockBoundaries:6,writerEdges:6,calendarHolds:6,
    repeatPass:1,repeatFail:1,early:1,expiryEdges:3}))assert.equal(count[k],n);
  console.log(wire(count));
}catch(err){
  const stack=String(err.stack).match(/(?:actor_outcomes|actor-specials|regions-v2|outcome-review|record)\.cjs:\d+/g)||[];
  console.error('Outcome review failed.',stack.slice(0,6).join(' '));process.exitCode=1;
}
