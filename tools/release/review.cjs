'use strict';
// Manual and machine reviews have separate identities. Replays may finish an
// interrupted pin update, never replace a decision.
const fs=require('node:fs'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const gate=require('../architecture_audit/guidance/gate.cjs');
const policy=require('../architecture_audit/guidance/release.cjs');
const {hash,key,check}=require('../architecture_audit/guidance/policy.cjs');
const {folder}=require('./prep-common.cjs');
const format=value=>JSON.stringify(value,null,2)+'\n';
function save(file,bytes){
 const temp=file+'.'+process.pid;
 fs.writeFileSync(temp,bytes,{flag:'wx',flush:true,mode:0o600});
 fs.renameSync(temp,file);
}
function reviewedDraft(ctx,draft,sha,proposal){
 const reviewed=ctx.json(draft,sha);
 assert.deepEqual(reviewed,proposal,'Draft differs from current evidence');
 return reviewed;
}
module.exports={reviewedDraft};
function main(code,command,...args){
 process.umask(0o077);
 assert.equal(process.cwd(),gate.root);
 const n=Number(code),base=policy.directory(n),dir=base+'review/';
 policy.identity(n);
 assert.equal(code,String(n));
 const read=gate.read,json=file=>JSON.parse(read(file));
 if(command==='movement')return console.log(policy.movement(json(base+'delta.json')));
 check(process.env.ANDND_AUDIT_53!=='1','No diagnostic approval');
 const original=read(policy.trust),pins=JSON.parse(original),env={...gate,pins};
 const ctx=policy.context(env);
 const plan=json(base+'plan.json');
 check(plan.code===n,'Different release plan');
 if(['verify-build','verify-signed'].includes(command)){
  assert.equal(args.length,0);
  return policy.verify(command==='verify-build'?'build':'signed',{},env);
 }
 folder(dir.slice(0,-1));
 const auto=['auto-build','auto-signed'].includes(command);
 const signed=['approve-signed','auto-signed'].includes(command),kind=signed?'signed':'build';
 if(auto){
  check(args.length===1&&key(args[0]),'Provide only the draft SHA');
  policy.nativeBaseline(n,read);
 }
 const file=dir+kind+'.json',draft=dir+kind+'.draft.json';
 let proposal;
 function sourceScope(current){
  // Do not let an omitted client-only change suppress required evidence.
  const detector=require('./delta.cjs'),{delta}=current;
  const scope=detector.scope(detector.priorSources(plan),detector.snapshot(),delta.changes,current.catalog.inputs);
  for(const [k,value] of Object.entries(scope))assert.deepEqual(delta[k],value,'Stale source scope '+k);
 }
 if(signed){
  policy.verify('package',{},env);
  check(key(args[0]),'Provide the reviewed signing digest');
  execFileSync('python3',['-I','-B','tools/release/signed.py',code,'--inspect',args[0]],{stdio:'inherit'});
  proposal=ctx.json(draft,args[0]);
  if(auto){
   const build=ctx.json(dir+'build.json',pins.enrolled);
   const current=ctx.reconstruct(n,plan.priorSigned,build);
   sourceScope(current);
   check(proposal.build===pins.enrolled&&proposal.author===build.author&&
    proposal.dex===current.last.dex&&proposal.desktop===current.catalog.artifacts.desktop&&
    proposal.previous===build.predecessor&&proposal.html===build.html&&proposal.worker===build.worker,
    'Different signing review');
   ctx.pinned('ANDND-0.'+n+'.apk',proposal.apk);
  }
 }else{
  const current=ctx.reconstruct(n,plan.priorSigned);
  sourceScope(current);
  if(auto)ctx.automaticBuild(current);
  check(!current.selected,'Already selected');
  ctx.feedCheck(plan);
  proposal=current.draft;
 }
 const bytes=format(proposal);
 const exists=fs.lstatSync(file,{throwIfNoEntry:false});
 if(command==='build'){
  check(!args.length&&!exists&&pins.enrolledSigned===plan.priorSigned,'Unexpected build draft');
  check(ctx.baseline(plan.prior,plan.priorSigned).signed.build===pins.enrolled,'Different approved build');
  save(draft,bytes);
  return console.log(draft,hash(bytes));
 }
 const [sha,reason=auto?policy.reasons[kind]:null]=args;
 check(auto||command==='approve-'+kind&&args.length===2&&key(sha)&&reason.trim(),'Provide reviewed SHA and reason');
 const reviewed=reviewedDraft(ctx,draft,sha,proposal);
 const approved=policy.decision({...reviewed,approved:true,reviewer:auto?policy.machine:'chat1',reason},n);
 const output=format(approved),field=signed?'enrolledSigned':'enrolled';
 if(exists)assert.equal(read(file).toString(),output,'Existing decision differs');
 if(exists&&pins[field]===hash(output))return console.log(file,pins[field]);
 check(pins.enrolledSigned===plan.priorSigned,'Changed trust anchor');
 if(!signed)check(ctx.baseline(plan.prior,plan.priorSigned).signed.build===pins.enrolled,'Different approved build');
 if(!exists)fs.writeFileSync(file,output,{flag:'wx',mode:0o600,flush:true});
 assert.deepEqual(read(policy.trust),original,'Concurrent decision');
 pins[field]=hash(output);
 save(policy.trust,format(pins));
 console.log(file,pins[field]);
}
if(require.main===module){
 try{main(...process.argv.slice(2))}catch(e){console.error(e.message.slice(0,260));process.exitCode=1}
}
