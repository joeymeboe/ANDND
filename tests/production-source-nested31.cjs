// Independent first-level boundary for every nested source option. This is
// arithmetic review only. Publishing grants is a separate decision.
'use strict';
const a=require('node:assert/strict');
const calc=require('../campaign/club-lab31.cjs').local();
const t=require('../private/player-content/pugilist-35-source-trace.json');
const pack=require('../private/player-content/Pugilist-3.5.json');
const {Area:A}=require('../campaign/game-runtime.cjs');
const {calculate}=require('../campaign/player-advancement.cjs');
const P=require('node:vm').runInNewContext(require('node:fs').readFileSync('game/player-content.js','utf8')+'\n;PlayerContent',{Area:A});
const build=level=>({level,scores:{str:16,dex:10,con:14,int:11,wis:12,cha:16},improvements:[4,8,12,16,19].filter(n=>n<=level).map(level=>({level,gains:['dex','dex']}))});
const rows=t.rows.filter(x=>x.id.startsWith('option-')),seen=new Set();
const hit={kind:'attack',source:'unarmed',target:'a',hit:true,damage:6},miss={...hit,hit:false,damage:0};
const form={kind:'form',expand:false,room:true};
function option(line,branch,n,events,expected){
 const row=rows.find(r=>r.id==='option-'+line);
 a(row&&!seen.has(line));seen.add(line);
 a.equal(row.firstLevel,n);
 const parent=t.rows.find(x=>x.id===row.requires);
 a.equal(parent.firstLevel,n);a.equal(parent.requires,'club-'+branch);
 const effect=level=>calc({branch,build:build(level),events}).history.at(-1).effect;
 a.throws(()=>effect(n-1));
 const outcome=effect(n);
 for(const [k,v] of Object.entries(expected))a.deepEqual(outcome[k],v);
}
function suite(){
 const local=[{kind:'rest',duration:'long'},{kind:'settle',place:'town'},
  {kind:'local',place:'town',skill:'insight',proficient:true,combat:false}];
 for(const [n,result] of [[18,{initiative:4,surpriseBlocked:true}],[20,{darkvision:120}],[21,{extra:4}],[25,{lostBlocked:true}],[26,{travel:2}]]){
   option('5-'+n,2,11,local,result);
 }
 option('5-73',3,3,[{kind:'guard',die:4,pool:'moxie'}],{points:9,shared:9});
 option('5-76',3,3,[hit,{kind:'share',count:1}],{self:1,partner:1});
 option('5-79',3,3,[{kind:'quickMove',choice:'shove',pool:'moxie'}],{partnerDash:true});
 option('6-9',4,3,[form,hit,{kind:'reroll',source:'unarmed',rolls:[1,2],replace:[1,null]}],{rolls:[1,2]});
 option('6-12',4,3,[form,miss],{repeat:true});
 option('6-15',4,3,[form,{kind:'next',turns:1},hit,{kind:'flurry'}],{unarmed:3});
 for(const [n,effect,ability,duration] of [[88,'slow','dex','minute'],[93,'fall','str',null],[98,'blind','con','targetNextEnd']]){
   const x={kind:'trick',effect,target:'a',distance:n===98?5:null,saves:[10]};
   option('6-'+n,5,6,n===98?[x]:[hit,x],{effect,ability,duration});
 }
 // Page 7 begins with the sixth branch and ends with the retained seventh branch.
 option('7-12',6,3,[{kind:'escape',held:true,first:true,second:false}],{escaped:false});
 option('7-16',6,3,[{kind:'intercept',hostile:true,movement:true,provokes:true}],{grapple:1,opportunityReplaced:true});
 option('7-20',6,3,[{kind:'pin',inRange:true,success:true}],{held:true,prone:true});
 const counter=(result,earlier)=>{
   const slot=(level,moxie)=>calculate(A,P,pack,{build:build(level),cases:[{level,event:{kind:'counter',incoming:4,roll:5,moxie,hit:result}}]}).results[0];
   a.throws(()=>slot(2,0));a.equal(slot(3,2).moxie,0);
   a.equal(slot(10,2).moxie,0);a.equal(slot(11,2).moxie,earlier);
 };
 counter(true,1);counter(false,0);
 const total=t.rows.filter(r=>!r.id.startsWith('option-'));
 a.equal(total.length,67);a.equal(rows.length,17);a.equal(seen.size,17);
 a.equal(total.filter(r=>!r.id.startsWith('club-')).length,32);
 a.equal(total.filter(r=>r.requires==='club-7').length,4);
 console.log('PASS 17 nested options at first and prior levels, each associated with the indexed parent. 32 core + 4 retained club + 31 other grants + 17 nested = 84 distinct rows.');
 console.log('PASS core counter and refund boundaries. No authorization of an excluded path.');
}
try{suite()}catch(e){console.error('HOLD',seen.size,e.name,e.stack.split('\n').map(l=>l.match(/nested31.cjs:(\d+)/)?.[1]).filter(Boolean));process.exitCode=1}
