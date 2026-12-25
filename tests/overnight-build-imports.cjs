'use strict';
// Original illustrations, NOT exports or an acceptance set.
const assert=require('node:assert/strict');
const {inspect}=require('../game/build-imports.js');
const {Characters:C}=require('../campaign/game-runtime.cjs');
const K=C.house43?.creator||C.creator2;
const fixture=cls=>{
 const wizard=cls==='wizard';
 const scores=wizard?[9,15,14,16,13,11]:[16,14,15,9,13,11];
 const spell=(identifier,prepared)=>({type:'spell',system:{identifier,level:1,preparation:{mode:'prepared',prepared}}});
 return {type:'character',name:wizard?'Elara':'Rowan',
   _stats:{systemId:'dnd5e',coreVersion:'12.331',systemVersion:'3.3.1'},
   system:{details:{race:'raceid',background:wizard?'Sage':'Soldier'},
     abilities:Object.fromEntries(['str','dex','con','int','wis','cha'].map((k,i)=>[k,{value:scores[i]}])),
     skills:wizard?{}:{ath:{value:1},itm:{value:1}}},
   items:[{type:'class',system:{levels:1,identifier:cls}},{_id:'raceid',name:'Human',type:'race',system:{}},
     ...(wizard?[spell('shield',true),spell('burning-hands',false),spell('unknown-pack',true)]:[])],
   flags:{foreign:'Do not transmit this'},img:'https://invalid.example/hidden',
   effects:[{changes:[{value:'<script>unsafe()</script>'}]}]};
};
const pathfinder={success:true,build:{name:'Private',class:'Fighter',ancestry:'Human',level:1}};
function run(){
 const row=(r,key)=>r.rows.find(x=>x.field===key);
 const user=K.defaults('fighter'),other=K.defaults('wizard'),pair=K.party(user,other);
 const before=structuredClone(pair);
 for(const [seat,d] of [['hero',user],['ally',other]]){
   const panel=K.review(d,seat),source=fixture(d.cls);
   const report=inspect(JSON.stringify(source),panel);
   assert.equal(report.canApply,false);
   assert.match(report.message,/unverified/);
   assert.doesNotMatch(JSON.stringify(report),/script>|unsafe|example|unknown-pack|transmit|raceid/);
   for(const key of ['Class item','Name','STR','DEX','CON','INT','WIS','CHA',
     ...(seat==='hero'?['Athletics','Intimidation']:['shield','burning hands'])])
      assert.equal(row(report,key).state,'Matches',key);
   assert.equal(row(report,'Base scores').state,'Review');
   assert.equal(row(report,'Race').state,'Review');
   if(seat==='ally')assert.equal(row(report,'Spell list').state,'Review');
 }
 const sheet=K.review(user,'hero');
 function compare(change){
   const d=fixture('fighter');change(d);
   return inspect(JSON.stringify(d),sheet);
 }
 for(const change of [d=>d._stats.coreVersion='13.1',d=>d._stats.systemVersion='4.0.0',
   d=>delete d._stats,d=>d._stats.systemId='other',d=>d._stats.exportSource={systemId:'other'},
   d=>d.system.source={rules:'2024'},d=>d.items[1].system.rules='2024',d=>d.items.push(d.items[0]),
   d=>d.items.push(d.items[1]),d=>d.items[0].system.levels=3,d=>d.items=Array(257).fill(d.items[0]),
   d=>d.type='npc',d=>d.items=null]){
     assert.equal(compare(change).rows.length,0);
 }
 const missing=compare(d=>{d.items.pop();d.system.abilities.str.value=17;d.system.skills.ath.value=2});
 assert.match(row(missing,'Race').reason,/Missing/);
 assert.equal(row(missing,'STR').state,'Review');
 assert.equal(row(missing,'Athletics').state,'Unsupported');
 for(const raw of ['','{}','[]','%PDF-1.7','123456','"123456"',JSON.stringify(pathfinder),
   '{"a":0,"\\u0061":1}','{"__proto__":{}}','['.repeat(17)+'0'+']'.repeat(17),
   ' '.repeat(131073),'"'+'é'.repeat(66000)+'"']){
   const r=inspect(raw,sheet);assert.equal(r.canApply,false);assert.deepEqual(r.rows,[]);
 }
 assert.match(inspect(JSON.stringify(pathfinder),sheet).message,/Pathfinder 2e/);
 assert.match(inspect('1234',sheet).message,/lookup/);
 assert.equal(Object.hasOwn(Object.prototype,'polluted'),false);
 assert.deepEqual(K.party(user,other),before);
 console.log('PASS N42 two illustrative comparisons, invalid/mixed/oversized/unsafe/foreign inputs, neither seat changed, 0 admitted formats');
}
if(require.main===module)run();
module.exports={fixture,pathfinder};
