'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {wire,digest}=require('../../campaign/rules-expansion/record.cjs');
const {review}=require('../../campaign/production-source/outcome-chain.cjs');
const {load}=require('../../campaign/production-source/actor-cast.cjs');
const folder=path.resolve(__dirname,'../../private/campaigns/production-source');
function read(name){
  const f=path.join(folder,name+'.json');
  for(const x of [path.resolve(folder,'../..'),path.dirname(folder),folder,f]){
    const s=fs.lstatSync(x);
    assert(s.uid===process.getuid()&&!(s.mode&0o077));
    assert(x===f?s.isFile()&&s.nlink===1:s.isDirectory());
  }
  return fs.readFileSync(f,'utf8');
}
function run(){
  const raw={cast:read('actor-cast-v1'),rules:read('rules'),outcomes:read('outcome-program')};
  const data=JSON.parse(raw.cast),events=JSON.parse(raw.outcomes);
  const host=review(raw.outcomes,raw.cast),desk=load(raw);
  const stats={reviewed:0,absent:0,roles:0,branches:0,privateObservations:0,membership:0,
    distinctService:0,denied:0,uncommitted:0,placements:0};
  const deny=f=>{assert.throws(f);stats.denied++;};
  for(const option of events.quest.choices){
    const selected=events.records[option];
    const permits=[];
    function add(event,at,claims,data){
      permits.push({id:'case'+permits.length,at,actor:'hero',audience:['hero'],event,
        source:events.records[event].source,testimony:claims.map(claim=>({claim,value:true})),data});
    }
    const {access,decision}=events;
    add(access.id,access.search,[...access.conditions,access.onceEnabled],{item:access.anyOf[0],custodian:'hero'});
    add(decision.id,decision.at,[decision.trigger],{});
    add(option,decision.at,[selected.terms.trigger],{});
    const program={play:'audit',permits};
    const writer=host.open(program);
    let s=writer.start();
    const inspect=(id,state=s)=>({role:'editor',identity:id,play:program.play,program,
      checkpoint:{state,head:writer.checkpoint(state).head}});
    const owners=new Map();
    for(const p of data.actors){
      const context=inspect(p.id);
      if(p.absent){deny(()=>desk.role(context));stats.absent++;continue;}
      const view=desk.role(context);
      assert.equal(view.identity,p.id);assert.equal(view.attendance,null);
      assert.deepEqual(view.awareness,[]);assert.deepEqual(view.permissions,[]);
      assert(Object.keys(view.traits).length>0);
      for(const f of ['unknown','actual','creator','represents','knowledge','at','triggers','parents']){
        assert(!Object.hasOwn(view.traits,f));
      }
      assert.equal(view.member,events.memberships.find(m=>m.subject===p.id)?.membership??null);
      if(view.member)stats.membership++;
      assert.equal(view.serves,p.links.advancesAimsOf??null);
      if(view.serves){assert.equal(view.member,null);stats.distinctService++;}
      owners.set(p.id,view);stats.roles++;
      deny(()=>desk.role({...context,role:'player'}));
      deny(()=>desk.role({...context,play:'different'}));
      deny(()=>desk.role({...context,extras:[]}));
    }
    stats.reviewed+=data.actors.length;
    function step(verb,permit){
      s=writer.send(s,{verb,request:'s'+s.revision,revision:s.revision,permit});
    }
    for(const p of permits){
      step('propose',p.id);
      for(const id of owners.keys()){
        assert.deepEqual(desk.role(inspect(id)).awareness,[]);
        stats.uncommitted++;
      }
      if(p.event===option){step('cancel',p.id);step('propose',p.id);}
      step('confirm',p.id);
    }
    for(const [id,initial] of owners){
      const context=inspect(id);
      const view=desk.role(context);
      const expected=selected.terms.awareness===id?[selected.source]:[];
      assert.deepEqual(view,{...initial,awareness:expected});
      stats.privateObservations+=expected.length;
      const state=structuredClone(context.checkpoint.state);
      state.awareness.push({actor:id,claim:selected.source});
      deny(()=>desk.role({...context,checkpoint:{state,head:digest(wire(state))}}));
    }
    assert.deepEqual(writer.witness(s,'ally'),[]);
    stats.branches++;
  }
  assert.equal(stats.privateObservations,1);
  assert.equal(stats.roles+stats.absent,stats.reviewed);
  assert.equal(stats.reviewed,22);
  return stats;
}
try{
  const text=JSON.stringify(run(),null,2)+'\n';
  if(process.argv.includes('--evidence')){
    const file=path.resolve(__dirname,'../../evidence/production/21/actor-perspectives.log');
    if(fs.existsSync(file))assert.equal(fs.readFileSync(file,'utf8'),text);
    else fs.writeFileSync(file,text,{flag:'wx'});
  }
  process.stdout.write(text);
}catch(e){
  const lines=String(e.stack).split('\n').flatMap(t=>t.match(/(?:actor-perspectives|actor-cast|record|outcome-chain)\.cjs:\d+/g)||[]);
  console.error('Perspective verification failed.',lines.slice(0,5).join(' '));process.exitCode=1;
}
