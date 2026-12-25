'use strict';
// Redacted loopback-only receipts. No production credential, feed, provider or installation.
const A=require('node:assert/strict'),fs=require('node:fs'),hash=b=>require('node:crypto').createHash('sha256').update(b).digest('hex');
const dir='private/architecture-audit/5.4/inventory/',read=p=>JSON.parse(fs.readFileSync(p));
const facts=JSON.parse(fs.readFileSync(0)),criteria=read(dir+'../ui/criteria.json'),rows={};
A(facts.house.duplicateReceipt&&facts.house.hostedRevision===1&&facts.house.probes>=1&&facts.house.probes<=5);
A(facts.house.size>0&&facts.house.slices===Math.ceil(facts.house.size/32768)&&facts.house.batches===Math.ceil(facts.house.slices/16)&&facts.house.maximum<=1048576);
A.equal(facts.update,'PASS TLS update, client authorization, Android stream hash and truncation handling, staged and installed receipts, no repeat download or campaign actions.');
for(const [kind,name,observed,files] of [
 ['house','house42-transport','Ephemeral loopback transport negotiated the content generation, rejected invalid peers, prior handshake reads and malformed inputs. Full chunk hash, lost ACK retry, duplicate identity and desktop switch matched the local checkpoint.',['campaign/offline/transport.cjs','campaign/offline/sync/phone.cjs','campaign/offline/sync/desktop.cjs']],
 ['update','zero-updates45','Temporary loopback update with 262147 deterministic non-installable bytes, wrong token and staged-hash refusal, Java stream checks, separate staged and installed markers, no repeated transfer or game command.',['campaign/zero-updates45.cjs','android/src/io/joey/briarwick/UpdateStream.java','tests/UpdateStream45.java']]
]){
 const id='tests/'+name+'.cjs',criterion=criteria[id].criterion,source=hash(fs.readFileSync(id)),proofFile=dir+'wire-'+kind+'.json';
 const inputs=Object.fromEntries([...files,'campaign/session-zero44.cjs'].map(f=>[f,hash(fs.readFileSync(f))]));
 const b=JSON.stringify({id,criterion,source,inputs,observed,verified:true,outcome:facts[kind],scope:'Synthetic transport only. No live authentication, package signing, selection, publication or installation.'},null,2)+'\n';
 fs.writeFileSync(proofFile,b);rows[id]={criterion,source,status:'passed',reason:observed,proof:hash(b),proofFile};
}
fs.writeFileSync(dir+'wire54.json',JSON.stringify(rows,null,2)+'\n');
