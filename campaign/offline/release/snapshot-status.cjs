'use strict';
// Read-only. Never print save contents, IDs, receipts, or historical choices.
// Use --diagnose only on a detached recovery set for a failing legacy queue.
const path=require('node:path'),fs=require('node:fs'),{DatabaseSync}=require('node:sqlite');
const {hash,digest}=require('../sync/common.cjs'),{unpack}=require('../sync/snapshots.cjs');
const root=path.resolve(__dirname,'../../../private');
const check=ok=>{if(!ok)throw Error('Review backup state')};
function report(frozen,diagnose){
 check(!diagnose||frozen&&/^[a-z0-9]+$/i.test(frozen));
 const dir=frozen?path.join(root,'recovery-146',frozen):path.join(root,'phone-campaigns');
 if(!fs.existsSync(path.join(dir,'snapshots.sqlite3')))return {status:'awaiting first upload'};
 const db=name=>new DatabaseSync(path.join(dir,name+'.sqlite3'),{readOnly:true});
 const vault=db('snapshots'),game=db('sessions'),prefs=db('rule-preferences');
 const reader=()=>require('../../dm-house43.cjs').open();
 const engine=()=>require('../sync/engine.cjs').bind(reader(),require('../pack/index.cjs').generation);
 try{
   const list=[];
   for(const {play,phase,reason,position,total} of vault.prepare('SELECT * FROM health ORDER BY rowid').all()){
     const result={phase,reason:reason||undefined,progress:phase==='held'?undefined:[position,total]};
     if(phase==='held'&&['decision','chain','revision','stamp','preferences'].includes(reason))result.firstAffected=position+1;
     const backup=vault.prepare('SELECT * FROM rescues WHERE play=? ORDER BY rowid DESC LIMIT 1').get(play);
     let data;
     if(backup){
       check(hash(backup.body)===backup.transfer);
       const rescue=unpack(backup.body,backup.codec);check(rescue.play===play);
       for(const raw of rescue.records.slice(0,2)){
         try{
           const parsed=JSON.parse(raw);
           if(parsed.data.play===play&&parsed.seal===digest(parsed.data)){data=parsed.data;break}
         }catch{/* Bad mirror remains available in the rescue archive. */}
       }
       result.original=data?'verified envelope':'preserved raw';
     }
     if(data){
       result.captured={decisions:data.queue.length,confirmed:data.confirmed?.length||0,reports:data.reports.length};
       if(diagnose&&phase==='held'){
         const e=engine();let base=data.base;
         let index=0;
         for(const row of [...(data.confirmed??[]),...data.queue]){
           try{
             check(row.base===(base?.digest??null));
             const next=e.entry(base,row.q,row.after);
             check(digest(row)===digest(next.row));
             base=next.next;
             index++;
           }catch{result.firstReplayMismatch=index+1;break}
         }
         result.legacyMatches=base?.digest===data.local?.digest;
       }
     }
     const rows=vault.prepare('SELECT receipt FROM commits WHERE play=? ORDER BY rowid DESC').all(play);
     result.confirmations=rows.length;
     if(rows.length){
       const ack=JSON.parse(rows[0].receipt);
       const prior=vault.prepare('SELECT * FROM backups WHERE play=? ORDER BY rowid DESC').all(play);
       const saved=game.prepare('SELECT revision,body FROM plays WHERE id=?').get(play);
       const opts=prefs.prepare('SELECT revision,body FROM prefs WHERE id=?').get(play);
       const e=engine();
       const cp=e.wrap(play,{revision:saved.revision,snapshot:JSON.parse(saved.body)},
         {v:1,revision:opts.revision,values:JSON.parse(opts.body).values});
       result.matchesDesktop=cp.digest===ack.after&&prior.some(r=>r.head===cp.digest&&r.seal===hash(r.body)&&r.body===JSON.stringify(cp));
       result.retained=prior.length;
       if(data?.local){
         const a=data.local.snapshot.state.play,b=cp.snapshot.state.play;
         result.capturedHistoryPresent=a.seed===b.seed&&digest(a.history)===digest(b.history.slice(0,a.history.length))&&
           digest(data.local.snapshot.draft)===digest(cp.snapshot.draft)&&
           (data.local.prefs.revision<cp.prefs.revision||digest(data.local.prefs)===digest(cp.prefs));
       }
       if(frozen){
         check(result.matchesDesktop);
         for(const entry of prior){
           check(hash(entry.body)===entry.seal);
           engine().inspect(JSON.parse(entry.body));
         }
         result.coldRestored=true;
       }
     }
     list.push(result);
   }
   return list.length?list:{status:'awaiting first upload'};
 }finally{game.close();prefs.close();vault.close()}
}
if(require.main===module){
 const [set,mode]=process.argv.slice(2);
 try{
   check(!set||/^[a-z0-9]+$/i.test(set));
   console.log(JSON.stringify(report(set,mode==='--diagnose')));
 }catch{console.error('Backup evidence incomplete. Preserve both copies.');process.exitCode=1}
}
