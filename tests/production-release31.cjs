// Compare a public test release with its predecessor, including exactly
// which modules differ from the three Android rehearsal documents.
'use strict';
const a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const pinned=require('./pinned-android-html.cjs');
const hash=s=>require('node:crypto').createHash('sha256').update(s).digest('hex');
const read=f=>fs.readFileSync(f,'utf8');
const final=process.argv.includes('--signed')?pinned('0.31'):read('ANDND-Play.html');
const pin='da13868e177acfdf77c8ca735b43a70e11e20e33d65bd233f25c2d33530871a1';
a.equal(hash(final),pin);
const parts=final.split('\n;\n'),kit=[10,12,18,21,22,26,27,29,37],differences=[];
function compare(note,earlier,indices){
 const b=earlier.split('\n;\n');a.equal(b.length,parts.length);
 const observed=b.map((x,i)=>x===parts[i]?null:i).filter(i=>i!==null);
 a.deepEqual(observed,indices.slice().sort((x,y)=>x-y));
 console.log('PASS',note,hash(earlier),'changed segments',observed.join(','));
}
compare('0.30',pinned('0.30'),[0,6,19,32,42,44,45,...kit]);
const scripts=['renderer','icons','navigation','combat','dm-rules','player-content','characters','party-ledger','party','wolf-rules','wolf-duel','tactics-map','tactics','board3d','square-map','square','explore','bell-quest','bell-save','bell-ui','character-ui','tactics-ui','interiors','explore-ui','joystick','street-party','square-ui','area','area-dm','dm-narrator','area-play','dm-tactics','dm-tactics-ui','area-store','dm-link','dm-link-ui','area-art','atlas','area-ui'];
scripts.forEach((name,i)=>{
 const input=read('game/'+name+'.js').replace('__AREA_VERSION__','0.31');a.equal(parts[i+6],input,name);
 if(kit.includes(i+6))differences.push(name);
});
console.log('PASS integrated scripts, last series of changes limited to',differences.join(', '));
if(process.env.AVD31){
 for(const [name,note,indices] of [
   ['first','upgrade-candidate31',[0,6,44,45,...kit]],
   ['second','focus-candidate31',[0,6,...kit]],
   ['final-doc31','returns-candidate31',kit]]){
   const doc=read(path.join(process.env.AVD31,name+'.html'));
   a(read('evidence/production/31/'+note+'.log').includes('Game SHA-256 '+hash(doc)));
   compare(note,doc,indices);
 }
}
console.log('PASS',process.argv.includes('--signed')?'signed':'candidate',pin);
