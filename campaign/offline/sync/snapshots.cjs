'use strict';
// One owner-only file holds rescue material, in-progress parts, the last
// verified checkpoints and durable receipts. The three attached databases use
// SQLite's rollback super-journal. No partial configuration can be activated.
const fs=require('node:fs'),path=require('node:path'),{DatabaseSync}=require('node:sqlite');
const {gunzipSync}=require('node:zlib');
const {check,sha,token,integer,keys,packet,hash,digest}=require('./common.cjs');
const journal=require('../../session-journal40.cjs'),preferences=require('../../session-rule-preferences.cjs');
const rules=require('../../../game/optional-rules.js');
const stamp=require('../../decision-stamp.cjs'),{DMLink}=require('../../game-runtime.cjs');
const fail=(code,index)=>{throw Object.assign(Error('Backup held'),{reason:code,index})};
const same=(a,b)=>digest(a)===digest(b);
const present=(yes,reason,index)=>{if(!yes)fail(reason,index)};
function unpack(text,codec){
 const compressed=Buffer.from(text,'base64');
 check(compressed.toString('base64')===text);
 const bytes=codec==='gzip'?gunzipSync(compressed,{maxOutputLength:64*1024*1024}):compressed;
 return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
}
function open({directory,dm,engine,current}){
 const file=path.join(directory,'snapshots.sqlite3');
 journal.ownerOnly(directory,true);
 try{fs.closeSync(fs.openSync(file,'wx',0o600))}catch(e){if(e.code!=='EEXIST')throw e}
 journal.ownerOnly(file);
 const db=new DatabaseSync(file);
 const sql=(s,...args)=>db.prepare(s).run(...args);
 const one=(s,...args)=>db.prepare(s).get(...args);
 try{
   db.exec(`PRAGMA busy_timeout=3000; PRAGMA foreign_keys=ON; PRAGMA trusted_schema=OFF;
     PRAGMA temp_store=MEMORY;
     CREATE TABLE IF NOT EXISTS parts(play TEXT,kind TEXT,transfer TEXT,offset INTEGER,data TEXT,partHash TEXT,
        PRIMARY KEY(play,kind,offset)) STRICT;
     CREATE TABLE IF NOT EXISTS rescues(play TEXT,transfer TEXT,codec TEXT,body TEXT,
        PRIMARY KEY(play,transfer)) STRICT;
     CREATE TABLE IF NOT EXISTS backups(play TEXT,head TEXT,body TEXT,seal TEXT,
        PRIMARY KEY(play,head)) STRICT;
     CREATE TABLE IF NOT EXISTS commits(play TEXT,transfer TEXT,receipt TEXT,
        PRIMARY KEY(play,transfer)) STRICT;
     CREATE TABLE IF NOT EXISTS health(play TEXT PRIMARY KEY,phase TEXT,reason TEXT,position INTEGER,total INTEGER,updated INTEGER) STRICT;`);
   for(const [schema,name] of [['game','sessions'],['options','rule-preferences']]){
     const dbfile=path.join(directory,name+'.sqlite3');
     journal.ownerOnly(dbfile);sql('ATTACH DATABASE ? AS '+schema,dbfile);
   }
   for(const name of ['main','game','options']){
     check(one('PRAGMA '+name+'.journal_mode').journal_mode==='delete');
     db.exec('PRAGMA '+name+'.synchronous=FULL');
   }
 }catch(e){db.close();throw e}
 function atomic(fn){
   db.exec('BEGIN IMMEDIATE');
   try{const result=fn();db.exec('COMMIT');return result}
   catch(e){try{db.exec('ROLLBACK')}catch{}throw e}
 }
 function health(q,phase,reason='',position=0){
   sql('INSERT OR REPLACE INTO health VALUES(?,?,?,?,?,?)',q.play,phase,reason,position,q.total,Date.now());
 }
 function retain(cp){
   if(!cp)return;
   const body=JSON.stringify(cp);
   sql('INSERT OR IGNORE INTO backups VALUES(?,?,?,?)',cp.play,cp.digest,body,hash(body));
   const copy=one('SELECT body,seal FROM backups WHERE play=? AND head=?',cp.play,cp.digest);
   check(copy.body===body&&hash(copy.body)===copy.seal);
 }
 function archive(q,text){
   const data=unpack(text,q.codec);
   keys(data,['v','play','records']);
   check(data.v===1&&data.play===q.play&&Array.isArray(data.records)&&data.records.length===4&&
     data.records.some(x=>typeof x==='string')&&data.records.every(x=>x===null||typeof x==='string'));
   // The source may not be readable by the new game. Preserve even a bad
   // seal for detached diagnosis. Never install the archival envelope.
   sql('INSERT OR IGNORE INTO rescues VALUES(?,?,?,?)',q.play,q.transfer,q.codec,text);
   const held=one('SELECT codec,body FROM rescues WHERE play=? AND transfer=?',q.play,q.transfer);
   check(hash(held.body)===q.transfer&&same(unpack(held.body,held.codec),data));
   return {state:'rescued',play:q.play,transfer:q.transfer};
 }
 function validate(q,body,prior){
   const {cp,rows,parent,skip,play}=body;
   keys(body,['v','play','cp','parent','rows','skip']);
   check(body.v===1&&play===q.play&&cp.play===play&&engine.matches(cp)&&integer(skip)&&
     Array.isArray(rows)&&(parent===null||sha(parent)));
   if(prior?.legacy)fail('reader');
   if(skip){
     if(prior?.digest!==parent||prior.revision!==skip)return null;
     const p=cp.snapshot.state.play;
     p.history=prior.snapshot.state.play.history.concat(p.history);
   }
   // Only a known checkpoint or an exactly committed prefix can be extended.
   // A lost v2 receipt can leave a prefix committed on the desktop.
   let cursor=parent,cut=(prior?.digest??null)===parent?0:-1;
   const operations=new Set();
   for(const [i,row] of rows.entries()){
     const r=row.q;
     present((!Object.hasOwn(r,'campaign')||r.op==='new'&&r.campaign==='mine')&&
       (r.op!=='new'||r.campaign===cp.snapshot.state.play.campaign)&&
       row.base===cursor&&sha(row.after)&&r.play===play&&token(r.operation)&&
       !operations.has(r.operation)&&integer(row.revision)&&integer(row.ruleRevision)&&
       ['choose','new','rules'].includes(r.op),'chain',i);
     operations.add(r.operation);cursor=row.after;
     if(cursor===prior?.digest)cut=i+1;
   }
   present(cursor===cp.digest,'chain',rows.length);
   present(cut>=0,'conflict');
   if(prior){
     const old=prior.snapshot.state.play,next=cp.snapshot.state.play;
     present(old.campaign===next.campaign&&old.seed===next.seed&&same(prior.snapshot.draft,cp.snapshot.draft)&&
       same(prior.snapshot.initialRules??null,cp.snapshot.initialRules??null)&&
       same(old.history,next.history.slice(0,old.history.length)),'conflict');
   }
   for(let i=0;i<cut;i++){
     const row=rows[i],prefs=row.q.op==='rules';
     const rec=one('SELECT operation FROM '+(prefs?'options':'game')+'.receipts WHERE id=? AND revision=?',
       play,prefs?row.ruleRevision:row.revision);
     present(rec?.operation===(row.q.op==='new'?'':row.q.operation),'conflict',i);
   }
   // One cold validation of the candidate, including the reader's historical
   // surveys, effects ledger and derived characters. No per-action publication.
   let state;
   try{
     check(same(engine.wrap(play,cp,cp.prefs),cp));
     state=engine.inspect(cp).state;
   }catch{fail('restore')}
   const steps=dm.steps(state),p=cp.snapshot.state.play;
   const changes={game:[],options:[]};
   let revision=prior?.revision??-1,settings=prior?.prefs;
   let head=prior?.snapshot.head;
   for(let i=cut;i<rows.length;i++){
     const row=rows[i],r=row.q;
     if(r.op==='new'){
       present(revision===-1&&r.seed===p.seed&&same(r.draft,cp.snapshot.draft)&&
         same(r.optionalRules??null,cp.snapshot.initialRules??null),'origin',i);
       const initial=cp.snapshot.initialRules??rules.defaults();
       settings={v:1,revision:0,values:initial.values};
       changes.options.push({revision:0,operation:'',digest:digest(initial)});
       const creationRules=Object.fromEntries(Object.entries(initial.values).filter(([k])=>['carry','racialFeat'].includes(k)));
       head=dm.head(dm.start({play,seed:p.seed,partyBuild:r.draft,creationRules,...(r.campaign?{campaign:r.campaign}:{})}));
     }else{
       present(revision>=0&&r.stamp===stamp(DMLink.digest([play,revision,head]),settings.revision),'stamp',i);
       if(r.op==='rules'){
         const selection=rules.normalize({v:1,values:r.values});
         present(r.revision===settings.revision&&!same(settings.values,selection.values),'preferences',i);
         settings={v:1,revision:settings.revision+1,values:selection.values};
         changes.options.push({revision:settings.revision,operation:r.operation,digest:digest(selection)});
       }else{
         const step=p.history[revision];
         present(step?.id===r.choice&&same(step.advance??null,r.advance??null),'decision',i);
         head=steps[revision].head;
       }
     }
     if(r.op!=='rules'){
       revision++;
       // Historical receipts bind the verified reader head and operation.
       // The current receipt always seals the complete canonical snapshot.
       changes.game.push({revision,operation:r.op==='new'?'':r.operation,
         digest:revision===cp.revision?digest(cp.snapshot):digest(['snapshot-v1',play,revision,head,row.after])});
     }
     present(revision===row.revision&&settings.revision===row.ruleRevision,'revision',i);
   }
   present(cp.revision===revision&&cp.snapshot.head===head&&same(settings,cp.prefs),'state');
   return changes;
 }
 function writeHistory(schema,play,prior,changes,body){
   const game=schema==='game',table=game?'game.plays':'options.prefs';
   const prefix=game?'andnd.session.1':'andnd.optional-rules.1';
   const old=one('SELECT revision,body,seal FROM '+table+' WHERE id=?',play);
   present(prior?old&&old.revision===prior.revision&&old.body===JSON.stringify(prior.body):!old,'conflict');
   const text=JSON.stringify(body);
   if(!changes.length){check(old?.body===text);return}
   let seal=old?.seal??'',revision=old?.revision??-1;
   for(const r of changes){
     check(r.revision===++revision);
     seal=digest([prefix,play,revision,r.operation,r.digest,seal]);
   }
   check(hash(text)===changes.at(-1).digest);
   if(old)sql('UPDATE '+table+' SET revision=?,body=?,seal=? WHERE id=?',revision,text,seal,play);
   else sql('INSERT INTO '+table+' VALUES(?,?,?,?)',play,revision,text,seal);
   const append=db.prepare('INSERT INTO '+schema+'.receipts VALUES(?,?,?,?)');
   for(const r of changes)append.run(play,r.revision,r.operation,r.digest);
 }
 function publish(q,text){
   const body=unpack(text,q.codec),{play,transfer}=q;
   const prior=current(play),changes=validate(q,body,prior);
   if(!changes)return {state:'full',play,transfer};
   const {cp,rows,parent}=body;
   const receipt={state:'backed',play,transfer,parent,after:cp.digest,revision:cp.revision,
     ruleRevision:cp.prefs.revision,count:rows.length,proof:digest(rows)};
   atomic(()=>{
     retain(prior);retain(cp);
     writeHistory('game',play,prior&&{revision:prior.revision,body:prior.snapshot},changes.game,cp.snapshot);
     const prefs=p=>({v:1,values:p.prefs.values});
     writeHistory('options',play,prior&&{revision:prior.prefs.revision,body:prefs(prior)},changes.options,prefs(cp));
     sql('INSERT INTO commits VALUES(?,?,?)',play,transfer,JSON.stringify(receipt));
     // Keep the new and preceding verified generations. Rescue packages
     // are separate and never aged out with the rolling checkpoints.
     sql('DELETE FROM backups WHERE play=? AND head NOT IN (?,?)',play,cp.digest,prior?.digest??cp.digest);
     sql('DELETE FROM parts WHERE play=? AND kind=?',play,q.kind);
   });
   return confirmed(receipt);
 }
 function confirmed(receipt){
   const head=current(receipt.play);
   present(head?.digest===receipt.after,'conflict');
   const held=one('SELECT body,seal FROM backups WHERE play=? AND head=?',receipt.play,receipt.after);
   present(held&&hash(held.body)===held.seal&&held.body===JSON.stringify(head),'restore');
   return receipt;
 }
 function receive(q){
   const {play,kind,transfer}=q;
   check(['json','gzip'].includes(q.codec)&&q.page===40960);
   packet(q,q.page);
   if(kind==='snapshot'){
     const done=one('SELECT receipt FROM commits WHERE play=? AND transfer=?',play,transfer);
     if(done)return confirmed(JSON.parse(done.receipt));
   }else if(one('SELECT 1 FROM rescues WHERE play=? AND transfer=?',play,transfer)){
     return {state:'rescued',play,transfer};
   }
   // At most one partial object of each kind per campaign. A duplicate
   // part returns the durable cursor, even after a receiver restart.
   const active=one('SELECT transfer,offset+length(data) AS next FROM parts WHERE play=? AND kind=? ORDER BY offset DESC LIMIT 1',play,kind);
   const offset=active?.transfer===transfer?active.next:0;
   let next=offset;
   if(q.offset===offset){
     if(!offset)sql('DELETE FROM parts WHERE play=? AND kind=?',play,kind);
     sql('INSERT INTO parts VALUES(?,?,?,?,?,?)',play,kind,transfer,offset,q.data,q.partHash);
     next+=q.data.length;
   }
   if(next<q.total){
     health(q,kind,'',next);
     return {state:'more',play,transfer,offset:next};
   }
   const parts=db.prepare('SELECT data,partHash FROM parts WHERE play=? AND kind=? AND transfer=? ORDER BY offset').all(play,kind,transfer);
   const text=parts.map(p=>p.data).join('');
   if(next!==q.total||hash(text)!==transfer||parts.some(p=>hash(p.data)!==p.partHash)){
     sql('DELETE FROM parts WHERE play=? AND kind=?',play,kind);fail('bytes');
   }
   health(q,'validating','',next);
   const answer=kind==='rescue'?archive(q,text):publish(q,text);
   if(answer.state!=='backed')sql('DELETE FROM parts WHERE play=? AND kind=?',play,kind);
   return answer;
 }
 function handle(q){
   try{
     const result=receive(q);
     if(result.state!=='more')health(q,result.state,'',q.total);
     return result;
   }catch(e){
     const reason=e.reason??(e.code==='ERR_SQLITE_ERROR'?'storage':'invalid');
     const index=integer(e.index)?e.index:null;
     try{health(q,'held',reason,index??0)}catch{}
     return {state:'held',play:q.play,transfer:q.transfer,reason,index};
   }
 }
 return {handle,close:()=>db.close()};
}
module.exports={open,unpack};
