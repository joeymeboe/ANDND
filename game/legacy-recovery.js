// Explicit, local, read-only access to earlier expedition generations.
// An intact envelope does not authenticate the state or authorize play.
const LegacyRecovery=(()=>{
 'use strict';
 const pattern=/^(andnd\.expedition65|andnd\.adventure\.1\.([a-z][a-z0-9_-]{0,63}))\.run\.1\.([0-9a-f]{32})(\.previous)?$/;
 function slot(key){
   const m=typeof key==='string'&&pattern.exec(key);
   if(!m)throw Error('Unknown original save');
   return m;
 }
 function exportSlot(key,storage=localStorage){
   slot(key);
   const raw=storage.getItem(key);
   if(typeof raw!=='string')throw Error('Original save unavailable');
   return raw;
 }
 function legacy(storage=localStorage){
   const rows=[];
   for(let i=0;i<storage.length;i++){
     const key=storage.key(i);
     const marker=/^andnd\.backup\.73\.(andnd\.expedition65|andnd\.adventure\.1\.[a-z][a-z0-9_-]{0,63})\.([a-f0-9]{32})$/.exec(key);
     if(marker&&/^[spc]:[a-f0-9]{64}$/.test(storage.getItem(key))){
       const name=marker[1]+'.run.1.'+marker[2];
       if(storage.getItem(name)===null&&storage.getItem(name+'.previous')===null)
         rows.push(Object.freeze({key:name,id:marker[2],kind:marker[1]==='andnd.expedition65'?'Mine':'Adventure',
           missing:true,backupEligible:true,reason:'Local data missing. The backup reference remains.'}));
     }
     if(!key||!pattern.test(key))continue;
     const [,prefix,pack,id,prev]=slot(key);
     const raw=exportSlot(key,storage);
     let link=null,valid=false,reason='Unreadable original. Keep both copies.',backup=null;
     try{
       const {world,looks,digest}=JSON.parse(raw);
       const match=pack?world.pack===pack&&[1,2].includes(world.version):
         world.revision==='mine-2014-v1'&&world.version===1&&!world.pack;
       valid=!!(match&&typeof world.revision==='string'&&Array.isArray(world.commands)&&
         Array.isArray(world.party)&&world.party.length===2&&Number.isSafeInteger(world.seed)&&
         typeof world.expected==='string'&&raw===JSON.stringify({world,looks,digest})&&
         Area.hash(JSON.stringify({world,looks}))===digest);
       if(valid){
         const h=world.house75;
         if(h){
           if(pack==='pool-road-preview'&&id===Area.hash(JSON.stringify(['andnd.world75',pack,h.play])).slice(0,32)&&
             h.version===1&&/^[a-f0-9]{32}$/.test(h.play)&&Number.isSafeInteger(h.revision)&&h.revision>=0&&
             [h.digest,h.head,h.stamp].every(x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x))&&
             typeof h.ending==='string'&&h.ending.length>0&&h.ending.length<=64){
             link=Object.freeze(Object.fromEntries(['version','play','revision','head','digest','stamp','ending'].map(k=>[k,h[k]])));
           }
           reason=link?'Linked expedition. Check the original House save before resuming.':'Incomplete link to the original House save. Both copies kept.';
         }else if(world.party.some(a=>!a?.sheet)){
           reason='Missing original character sheets. The saved party cannot be verified.';
         }else if(world.commands.length){
           reason='These expedition decisions cannot be replayed by the current rules. Original party and history kept.';
         }else{
           reason='The original starting choices and awards cannot be verified. Character sheets kept.';
         }
         const mark=storage.getItem('andnd.backup.73.'+prefix+'.'+id);
         if(!prev&&mark?.slice(2)===digest&&mark[1]===':')backup=({p:'pending',s:'stored',c:'conflict'})[mark[0]]||null;
       }else if(!match)reason='Different adventure or version. Both copies kept.';
     }catch{/* Preserve even malformed bytes for owner-directed recovery. */}
     const backupEligible=!prev||storage.getItem(key.slice(0,-9))===null;
     rows.push(Object.freeze({key,backupEligible,original:link?Area.hash(raw):null,kind:pack?'Adventure':'Mine',id,previous:!!prev,reason,valid,backup,link}));
   }
   return rows.sort((a,b)=>a.key.localeCompare(b.key));
 }
 async function readBackup(key,branch,send,local=localStorage){
   const [,storage,,run]=slot(key),size=21*1024;
   const check=ok=>{if(!ok)throw Error('Unverified desktop copy')};
   check(['current','previous'].includes(branch)&&legacy(local).some(r=>r.key===key&&r.backupEligible));
   const original=local.getItem(key);
   let sha=null,offset=0,bytes;
   do{
     const r=await send({op:'expedition-backup',v:1,storage,run,branch,sha,offset});
     check(r?.status==='expedition-backup'&&r.v===1&&r.storage===storage&&r.run===run&&r.branch===branch&&
       r.offset===offset&&Number.isSafeInteger(r.total)&&r.total>offset&&r.total<=16*1024*1024&&
       typeof r.sha==='string'&&/^[a-f0-9]{64}$/.test(r.sha)&&typeof r.chunk==='string'&&r.chunk.length<=size*4/3);
     if(!offset){sha=r.sha;bytes=new Uint8Array(r.total)}
     check(sha===r.sha&&bytes.length===r.total);
     const chunk=atob(r.chunk);
     check(chunk.length===Math.min(size,bytes.length-offset)&&btoa(chunk)===r.chunk);
     for(let i=0;i<chunk.length;i++)bytes[offset++]=chunk.charCodeAt(i);
   }while(offset<bytes.length);
   const raw=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
   const remote=legacy({length:1,key:()=>key,getItem:k=>k===key?raw:null})[0];
   check(Area.hash(raw)===sha&&remote?.valid&&original===local.getItem(key));
   return Object.freeze({raw,digest:sha,relation:original===raw?'Same as this phone.':
    original===null?'No readable local copy.':'Different copy. Kept separate.'});
 }
 function unchanged(row,local=localStorage){
   try{return !!row?.link&&Area.hash(exportSlot(row.key,local))===row.original}catch{return false}
 }
 return Object.freeze({legacy,exportSlot,readBackup,unchanged});
})();
if(typeof module!=='undefined')module.exports=LegacyRecovery;
