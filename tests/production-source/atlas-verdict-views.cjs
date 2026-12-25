'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const {bind}=require('../../campaign/production-source/atlas_verdict_views.cjs');
const {sample}=require('../../campaign/production-source/atlas_verdict.cjs');
const {fixture}=require('./regions-v2.cjs');
const {load:regional}=require('../../campaign/production-source/regions-v2.cjs');
const {load:profiles}=require('../../campaign/production-source/actor-specials.cjs');
function run(){
  const {index,offers,files,actors,verdict,outcomes,source,branches}=JSON.parse(fs.readFileSync(0,'utf8'));
  const doc=JSON.parse(index),newer=JSON.parse(verdict),revision=doc.revision;
  const stats={paired:0,independent:0,repeat:0,hostDenials:0};
  const deny=f=>{assert.throws(f);stats.hostDenials++};
  const old={role:'editor',files,outcomes,source};
  const rows=Object.values(doc.entries);
  function use(row,host,role='story'){
    const scope={role,revision,group:row.group};
    const offer=offers[row.views[role].comparison];
    deny(()=>bind(index,{...scope,role:'player'},offer,host));
    deny(()=>bind(index,{...scope,group:(scope.group+1)%25},offer,host));
    deny(()=>bind(index,scope,{...offer,permissions:['read']},host));
    deny(()=>bind(index,scope,{...offer,token:'other'},host));
    deny(()=>bind(index,scope,row.views[role==='story'?'source':'story'],host));
    deny(()=>bind(index+' ',scope,offer,host));
    return bind(index,scope,offer,host);
  }
  function check(out,match=true){
    assert(!out.permissions.length&&!out.terminal);
    assert.equal(out.status,match?'compare':'outside');
    if(match)assert.match(out.reference,/^[0-9a-f]{64}$/);else assert.equal(out.reference,null);
  }
  function send(writer,command){
    return (s,verb,more={})=>writer.send(s,{request:'v'+s.revision,revision:s.revision,verb,...more},command?.(s));
  }
  const hero={id:'hero',level:3,skills:[],saves:[],scores:{str:12,dex:12,con:12,int:12,wis:12,cha:12}};
  for(const [i,extra] of Object.entries(newer.rows)){
    const row=doc.entries[i];
    const access={revision,group:row.group,role:'rule',entry:extra.entry};
    const sampleInput={play:'comparison',actor:'hero',visit:'edge',sheet:hero};
    const host={files,branches,verdict,access,sample:sampleInput};
    deny(()=>bind(index,{revision,role:'story',group:row.group},row.views.story,{...host,access:{...access,role:'story'}}));
    if(row.lane!=='regional'){
      const reader=use(row,host,'source'),api=sample(verdict,access,sampleInput);
      const step=send(api),args={actor:'hero',visit:'edge'},s=step(api.start(),'prepare',args);
      const done=step(s,'confirm',{...args,face:row.passes?20:1});
      const cp=api.checkpoint(done);
      const held={...args,play:'comparison',head:cp.head};
      deny(()=>reader.inspect(cp,{...held,visit:'elsewhere'}));
      check(reader.inspect(cp,held));stats.independent++;continue;
    }
    const earlier=rows.find(q=>q.decision===row.decision&&!q.extended);
    assert(earlier.passes&&!row.passes);
    const before=use(earlier,old),after=use(row,host);
    const q=JSON.parse(files.regional).tests.find(q=>q.id===row.decision);
    const {scope,v}=fixture(q,{id:'edge'}),api=regional(files).tour(scope);
    const step=send(api,s=>({play:scope.id,revision:s.revision,frame:v}));
    const args={visit:v.id,actor:'hero'},prepared=step(api.start(),'prepare',args);
    for(const pass of [false,true]){
      const done=step(prepared,'confirm',{...args,faces:[[pass?20:1]]}),cp=api.checkpoint(done);
      const held={...args,play:scope.id,head:cp.head};
      const previous=before.inspect(scope,cp,held),current=after.inspect(scope,cp,held);
      check(previous,pass);check(current,!pass);
      assert.equal([previous,current].filter(r=>r.reference).length,1);
      for(const reader of [before,after])deny(()=>reader.inspect(scope,cp,{...held,actor:'other'}));
      stats.paired++;
    }
  }
  const row=rows.find(q=>q.lane==='repeat');
  const reader=use(row,{...old,files:actors});
  const spec=JSON.parse(actors.specials).cases.find(s=>s.decision===row.decision);
  const p=JSON.parse(actors.cast).profiles.find(q=>q.id===spec.source);
  const effect=JSON.parse(actors.profiles).profiles.find(q=>q.id===p.id).effect;
  const evidence={scene:{},actor:{}};
  for(const t of effect.all)evidence[t.subject][t.key]=t.is;
  const event={id:'decision',actor:'hero',source:'lead',trigger:effect.trigger,evidence};
  const cfg={id:'effect',members:[{id:'lead',profile:p.id,hp:p.hp}],party:[hero],events:[event],
    releases:[{id:'retry',actor:'hero',source:'lead',event:'decision',cue:spec.result.retry}]};
  const api=profiles(actors).open(cfg),step=send(api);
  let s=step(api.start(),'initiative',{faces:[11]});
  s=step(s,'end',{owner:'lead'});
  for(const [verb,owner,id,faces] of [['offer','lead','decision',{check:[1],amount:[]}],
    ['release','hero','retry',[20]]]){
    const prepared=step(s,verb,{owner,id});
    s=step(prepared,'confirm',{owner,proposal:prepared.pending.proposal,faces});
    const cp=api.checkpoint(s),held={play:cfg.id,visit:event.id,head:cp.head,actor:'hero'};
    deny(()=>reader.inspect(cfg,cp,{...held,actor:'lead'}));
    check(reader.inspect(cfg,cp,held),verb==='release');
  }
  stats.repeat++;
  return stats;
}
try{process.stdout.write(JSON.stringify(run()))}
catch(e){
  console.error(String(e.stack).match(/atlas[_-]verdict[_-]views\.cjs:\d+/g));process.exitCode=1;
}
