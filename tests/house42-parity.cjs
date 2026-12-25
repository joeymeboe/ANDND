'use strict';
// #42.4.4. Only these four synthetic Android recordings. Open the two
// connected journals read-only. Never import a phone database or a save.
const fs=require('node:fs'),path=require('node:path');
const {DatabaseSync}=require('node:sqlite');
const {createHash}=require('node:crypto');
const {isDeepStrictEqual:eq}=require('node:util');
const {route}=require('./house41-routes.cjs'),{compare}=require('./house41-compare.cjs');
const root=path.resolve(__dirname,'..');
const staged=id=>require(path.join(root,'private/zerotier44/release98a/campaign',id+'.cjs'));
const connected=path.join(root,'private/death-house-playthrough/r1');
const offline=path.join(root,'private/death-house-offline/r2');
const output=path.join(offline,'4.4');
const generation=require('../campaign/offline/pack/read.cjs').generation;
const runs={A:['A-android-a','A-android-first'],B:['B-android-b','B-android-second']};
const hash=x=>createHash('sha256').update(x).digest('hex');
const fingerprint=x=>hash(JSON.stringify(x));
const validHash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
let stage='setup',name='',revision=0;
class Mismatch extends Error {}
const check=(ok,what)=>{if(!ok)throw new Mismatch(what||'comparison')};
function owned(file,dir=false){
  check(fs.realpathSync(file)===file,'path');
  staged('session-journal40').ownerOnly(file,dir);
  return file;
}
const read=file=>fs.readFileSync(owned(file),'utf8');
const json=file=>JSON.parse(read(file));
function write(file,value){
  const next=file+'.'+process.pid;
  fs.writeFileSync(next,JSON.stringify(value,null,2)+'\n',{mode:0o600,flag:'wx'});
  fs.renameSync(next,file);
}
function records(directory,plan){
  stage='connected receipts';
  function inspect(table,reader){
    const plays=table==='plays';
    const file=path.join(directory,'journal',plays?'sessions.sqlite3':'rule-preferences.sqlite3');
    const db=new DatabaseSync(owned(file),{readOnly:true});
    try{
      db.exec('PRAGMA query_only=ON; PRAGMA trusted_schema=OFF; BEGIN');
      const rows=db.prepare('SELECT id,revision,body,seal FROM '+table).all();
      check(rows.length===1&&rows[0].id===plan.play,'not the reference journal');
      reader.verify(db);
      const receipts=db.prepare('SELECT revision,digest FROM receipts WHERE id=? ORDER BY revision').all(plan.play);
      return {...rows[0],receipts,body:JSON.parse(rows[0].body)};
    }finally{db.close()}
  }
  const saved=inspect('plays',staged('session-journal40')),rules=inspect('prefs',staged('session-rule-preferences'));
  const {state,draft,adapter}=saved.body;
  check(saved.receipts.length===saved.revision+1&&saved.revision===state.play.history.length&&
    saved.revision===plan.commands.at(-1).expected.revision&&adapter===plan.reader&&
    state.play.seed===plan.seed&&state.play.play===plan.play&&eq(draft,plan.draft),'connected fixture');
  check(rules.revision===0&&eq(rules.body.values,saved.body.initialRules?.values??{}),'rule revision');
  return {saved,prefs:{v:1,revision:rules.revision,values:rules.body.values}};
}
// #41 kept a SHA-256 receipt for every revision including creation. Rebuild
// ONLY from the recorded choices. Reject any byte difference, including
// field order, before deriving a v2 comparison digest for that revision.
function reference(directory,plan,onCheckpoint){
  const {saved,prefs}=records(directory,plan);
  const dm=staged('dm-house43').open(),{play,seed,reader,rules,draft}=plan;
  check(dm.revision===reader&&dm.rules===rules,'reader');
  const engine=require('../campaign/offline/sync/engine.cjs').bind(dm,generation);
  const before=saved.body,source=before.state.play;
  stage='replay';
  let state=dm.start({play,seed,partyBuild:draft,creationRules:source.creationRules});
  const ledger=staged('session-effects43').bind({play,edition:reader,rules},h=>dm.resolve(state,h));
  let effects=ledger.create(),snapshot;
  const witnesses=[],resources=[];
  const changes={sheets:0,equipment:0,knowledge:0,dice:0,awards:0};
  for(const receipt of saved.receipts){
    revision=receipt.revision;
    check(revision===witnesses.length,'receipt order');
    if(revision){
      const prior=state.play;
      state=dm.choose(state,{head:dm.head(state),...source.history[revision-1]});
      effects=ledger.append(effects,{revision,head:dm.head(state)});
      const now=state.play;
      // Check that even a grouped gesture did not conceal an unobserved
      // spend. Include active combat pools as well as the long-lived sheets.
      if(['hero','ally'].some(id=>{
        const a=prior.fight?.board?.units?.[id],b=now.fight?.board?.units?.[id];
        return !eq(prior.sheets[id],now.sheets[id])||
          !eq(prior.members[id].equipment,now.members[id].equipment)||
          !eq(a?.hp,b?.hp)||!eq(a?.slots,b?.slots);
      }))resources.push(revision);
      changes.sheets+=!eq(prior.sheets,now.sheets);
      changes.dice+=prior.dice!==now.dice;
      changes.awards+=!eq(prior.awards,now.awards);
      changes.equipment+=['hero','ally'].some(id=>!eq(prior.members[id].equipment,now.members[id].equipment));
      changes.knowledge+=['hero','ally'].some(id=>['seen','facts','lines','known','cells'].some(k=>
        !eq(prior.members[id][k],now.members[id][k])));
    }
    snapshot={...before,head:dm.head(state),state,effects};
    check(fingerprint(snapshot)===receipt.digest,'connected snapshot receipt');
    const cp=engine.wrap(play,{revision,snapshot},prefs);
    witnesses.push(cp.digest);
    onCheckpoint?.(cp);
  }
  const end=compare({revision,snapshot:before},{revision,snapshot});
  check(end.equal,'final journal');
  check(!!dm.view(state).outcome&&['hero','ally'].every(id=>state.play.sheets[id].level===3&&
    eq(effects.events.filter(e=>e.kind==='claim'&&e.target===id).map(e=>e.level),[2,3])),'level or outcome');
  return {witnesses,changes,resources,ending:fingerprint(state.play.resolution),endDigest:end.left};
}
function runLog(directory,key,plan,proofs,air,partial){
  stage=air?'offline evidence':'connected evidence';
  revision=0;
  const run=json(path.join(directory,'run.json'));
  const text=read(path.join(directory,'events.jsonl'));
  const rows=text.trim().split('\n').filter(Boolean).map(JSON.parse);
  const complete=run.phase==='done',width=name==='A'?320:390;
  check(run.android&&run.key===key&&run.width===width&&validHash(run.build)&&run.errors.length===0,'Android recording');
  if(air)check(run.generation===generation&&validHash(run.bundle),'generation');
  else check(json(path.join(connected,'1.1/build.json')).versions.some(v=>v.html===run.build),'connected build');
  const commands=plan.commands.filter(c=>c.auto!=='routine');
  const events=new Map(),resumes=[],auto={passage:0,dialogue:0};
  let cursor=0;
  for(const e of rows){
    revision=e.rev;
    check(Number.isSafeInteger(revision)&&revision>0&&revision<proofs.length&&e.width===width,'revision');
    if(air)check(e.proof===proofs[revision],'offline state or resource digest');
    const after=commands[revision-1].expected;
    if(e.resume){
      check(revision===cursor&&e.actor===after.actor,'resume');
      resumes.push(revision);continue;
    }
    const c=commands[cursor],delta=revision-cursor;
    check(c&&c.checkpoint===e.checkpoint&&e.actor===c.actor&&e.verb===c.verb,'action');
    check((delta===1||delta===2)&&!events.has(revision),'coverage');
    if(delta===2){
      check(commands[cursor+1]?.verb==='confirm','unexpected automatic action');
      if(c.verb==='go'&&e.passage)auto.passage++;
      else if(air&&c.verb==='talk'&&e.dialogue)auto.dialogue++;
      else check(false,'automatic confirmation');
    }else check(!e.passage&&!e.dialogue,'unexpected grouped input');
    check(after.revision===revision&&hash(after.place)===e.place&&after.encounter===e.battle&&
      after.level===e.level&&after.pending===e.pending&&after.complete===e.ended,'public state');
    if(air)check(e.pendingCount===revision+1,'outbox count');
    events.set(revision,e);cursor=revision;
  }
  if(complete){
    check(cursor===commands.length&&events.get(cursor)?.ended&&resumes.at(-1)===cursor&&
      resumes.length===run.resumes,'terminal and cold resume');
    if(air)check(run.revision===cursor&&run.proof===proofs[cursor],'last proof');
    else check(run.total===cursor+1,'connected count');
  }else check(air&&partial,'incomplete recording');
  return {events,auto,resumes,complete,cursor,build:run.build,bundle:run.bundle,logHash:hash(text)};
}
function pair(partial){
  const [left,right]=runs[name],plan=route(name);
  const live=path.join(connected,'runs',left),local=path.join(offline,'worker/runs',right);
  const ref=reference(live,plan);
  const a=runLog(live,left,plan,ref.witnesses,false,false);
  const entry={route:name,connected:left,offline:right,connectedBuild:a.build,connectedEvents:a.logHash,
    receipts:ref.witnesses.length,connectedFinal:ref.endDigest,connectedChanges:ref.changes,
    connectedReopens:a.resumes,connectedInputs:a.events.size};
  if(!fs.existsSync(path.join(local,'events.jsonl'))){
    check(partial,'missing recording');
    return {entry:{...entry,complete:false,observed:0},ending:ref.ending};
  }
  const b=runLog(local,right,plan,ref.witnesses,true,partial);
  stage='matching projections';
  const commands=plan.commands.filter(c=>c.auto!=='routine');
  for(const [rev,row] of b.events){
    revision=rev;
    const other=a.events.get(rev);
    check(other&&['actor','place','battle','level','pending','ended','width'].every(k=>other[k]===row[k]),'projected decision');
    if(row.dialogue){
      const prompt=a.events.get(rev-1);
      check(prompt?.checkpoint===row.checkpoint&&prompt.pending&&other.verb==='confirm','dialogue join');
    }else check(other.checkpoint===row.checkpoint&&other.verb===row.verb,'input join');
  }
  const marks=commands.filter(c=>c.milestone);
  const resourceProofs=ref.resources.filter(rev=>b.events.has(rev)).length;
  const observed=marks.filter(c=>b.events.has(c.expected.revision)).length;
  if(b.complete){
    check(observed===marks.length&&marks.length===8&&a.resumes.every(rev=>b.resumes.includes(rev)),'required checkpoints');
    check(resourceProofs===ref.resources.length,'missing direct resource proof');
    check(a.events.size===b.events.size+b.auto.dialogue,'coverage join');
  }
  return {entry:{...entry,complete:b.complete,offlineBuild:b.build,worker:b.bundle,offlineEvents:b.logHash,
    observed:b.events.size,through:b.cursor,offlineReopens:b.resumes,automatic:b.auto,
    directDigestChecks:b.events.size+b.resumes.length,milestones:observed,
    connectedResourceTransitions:ref.resources.length,offlineResourceProofs:resourceProofs,
    unobservedIntermediate:b.cursor-b.events.size,creationDigestObserved:false},ending:ref.ending};
}
function main(){
  const partial=process.argv.length===3&&process.argv[2]==='--partial';
  check(partial||process.argv.length===2,'arguments');
  const result=[];
  for(name of ['A','B']){
    revision=0;
    const row=pair(partial);result.push(row);
    const e=row.entry;
    console.log(e.complete?'PASS':'PARTIAL',name,e.receipts,'connected receipts,',e.observed,'offline inputs,',
      e.offlineReopens?.length??0,'resumes,',e.milestones??0,'milestones.');
  }
  const [a,b]=result;
  check(a.ending!==b.ending,'different conclusions');
  if(a.entry.complete&&b.entry.complete)check(a.entry.worker===b.entry.worker&&a.entry.offlineBuild===b.entry.offlineBuild,'mixed offline builds');
  const report={version:1,generation,complete:result.every(r=>r.entry.complete),
    check:hash(fs.readFileSync(__filename)),routes:result.map(r=>r.entry),
    method:'Replay the connected history. Match each connected receipt then wrap with the verified rule preferences and compare the full v2 digest.',
    limits:['No direct offline digest for creation or the first half of a two-commit gesture.',
      'Offline proofs cover committed state and effects. They do not compare pixels or every displayed label.']};
  fs.mkdirSync(output,{mode:0o700,recursive:true});owned(output,true);
  write(path.join(output,partial?'parity.partial.json':'parity.json'),report);
}
module.exports.eachCheckpoint=(key,visit)=>{
  check(Object.hasOwn(runs,key),'unknown route');
  return reference(path.join(connected,'runs',runs[key][0]),route(key),visit);
};
if(require.main===module)try{main()}catch(e){
  console.error('HOLD parity',name,stage,'revision',revision,e instanceof Mismatch?e.message:'storage or replay',
    e.stack?.match(/house42-parity\.cjs:\d+/g)?.slice(0,3));
  process.exitCode=1;
}
