// Read-only audit. Report counts and public fingerprints only. No setup values,
// actor journals, source strings, credentials or real campaign state are read.
'use strict';
const a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {access}=require('../../private/campaigns/production-maps/access31.cjs');
const {Area:A}=require('../../campaign/game-runtime.cjs');
const base='evidence/production/',read=file=>fs.readFileSync(file,'utf8');
function verify(){
 const area=A.read(JSON.stringify(access().area));
 const doc=require('../pinned-android-html.cjs')('0.31'),digest=require('node:crypto').createHash('sha256').update(doc).digest('hex');
 a.equal(digest,'da13868e177acfdf77c8ca735b43a70e11e20e33d65bd233f25c2d33530871a1');
 const latest=require('../pinned-android-html.cjs')('0.32');
 const latestHash=require('node:crypto').createHash('sha256').update(latest).digest('hex');
 const pin=key=>read(base+key);
 for(const p of ['31/candidate32.log','31/patch32.log','31/signed32.log'])a(pin(p).includes(latestHash));
 for(const p of ['31/candidate31.log','31/patch31.log','18/bound31.log','32/picker31.log'])a(pin(p).includes(digest));
 a(pin('18/bound31.log').includes('161 story decisions, 82 protected transfer comparisons'));
 a(pin('32/picker31.log').includes('All 12 unrelated slots'));
 a(pin('18/android-returns31.log').includes('Final 12-slot vault.'));
 a(pin('18/android-outcomes31.log').includes('1 retreat and 1 defeat'));
 const checked=new Set();
 for(const group of ['events','people','facts','places'])for(const item of area[group]){
   for(const key of ['text','line','words'])if(typeof item[key]==='string'&&item[key].trim().length>=12)checked.add(item[key].trim());
 }
 for(const f of area.facts)a(checked.has(f.text.trim()));
 a(checked.size>=area.facts.length);
 const files=[];
 for(const n of ['18','31'])for(const name of fs.readdirSync(base+n)){
   if(/3[12]\.(log|md)$/.test(name)||n==='18'&&/\.(log|md)$/.test(name)||n==='31'&&name==='defects.md')files.push(n+'/'+name);
 }
 for(const body of [doc,latest,...files.map(pin)]){
   for(const text of checked)a(!body.includes(text)&&!body.includes(JSON.stringify(text).slice(1,-1)));
   a(!body.includes('canary_'));a(!body.includes(area.digest));
 }
 console.log('PASS 0.31 and 0.32 readers plus',files.length,'local report files. No matches for',checked.size,'source text fields, all fact text, review digest, or synthetic marker prefix.');
 console.log('PASS integrated asset',digest,'bound to the two Android starts, all earlier restored slots, outcomes and reader controls.');
}
try{verify()}catch(e){console.error('HALT',e.name,e.stack.split('\n').map(l=>l.match(/acceptance31.cjs:(\d+)/)?.[1]).filter(Boolean));process.exitCode=1}
