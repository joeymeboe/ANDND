'use strict';
// Exercise the class planner with the local pack. No live actor or play data.
const a=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {calculate}=require('../campaign/player-advancement.cjs');
const read=file=>fs.readFileSync(file,'utf8');
function test(){
  const {P,A}=vm.runInNewContext(['area','player-content'].map(n=>read('game/'+n+'.js')).join('\n;\n')+
    '\n;({P:PlayerContent,A:Area})',{TextEncoder});
  const pack=P.read(read('private/player-content/Pugilist-3.5.json'));
  const build={level:20,scores:{str:16,dex:14,con:15,int:9,wis:13,cha:11},
    improvements:[4,8,12,16,19].map((level,i)=>({level,gains:i<2?['str','str']:['dex','dex']}))};
  let passed=0,refused=0;
  function run(level,event){
    const input={build,cases:[{level,event}]},copy=structuredClone(input);
    const result=calculate(A,P,pack,input).results[0];
    a.deepEqual(input,copy);
    passed++;return result;
  }
  function deny(level,event){
    a.throws(()=>run(level,event),/Ineligible class calculation|unsupported field|expected an object|required/);
    refused++;
  }
  const reaction={kind:'bloodied',maxHp:24,before:13,after:12,reaction:true,boost:false,spent:[]};
  deny(2,{...reaction,maxHp:17,before:9,after:8});
  const early=run(3,reaction);
  a.deepEqual(early,{kind:'bloodied',level:3,spent:['bloodied'],reaction:1,moxie:2,tempHpOffered:5});
  for(const change of [{after:13,before:14},{after:0},{before:12},{reaction:false},{maxHp:25},
                       {spent:early.spent},{spent:['unknown']},{spent:['spirit']},{boost:1}]){
    deny(3,{...reaction,...change});
  }
  const boosted={...reaction,before:12,after:11,boost:true};
  deny(8,boosted);
  const first=run(9,boosted);
  a.equal(first.strikeBonus,4);a.equal(first.seconds,60);
  const rest={kind:'rest',duration:'short',exhaustion:0,hitDice:1};
  const partial=run(9,{...rest,spent:first.spent});
  a.deepEqual(partial.spent,['down-but-not-out']);
  deny(9,{...boosted,spent:partial.spent});
  const normal=run(9,{...reaction,spent:partial.spent});
  a(!Object.hasOwn(normal,'strikeBonus'));
  a.deepEqual(normal.spent,['down-but-not-out','bloodied']);
  const restored=run(9,{...rest,duration:'long',spent:normal.spent});
  a.deepEqual(restored.spent,[]);
  a.deepEqual(run(9,{...boosted,spent:restored.spent}),first);
  const drop={kind:'spirit',before:1,after:0,maxHp:129,moxie:1,exhaustion:0,spent:[]};
  deny(17,{...drop,maxHp:122});
  const recovered=run(18,drop);
  a.deepEqual(recovered,{level:18,kind:'spirit',hp:64,moxie:6,exhaustion:1,spent:['spirit']});
  const exhausted=run(18,{...drop,maxHp:64,moxie:9,exhaustion:4,spent:first.spent});
  a.equal(exhausted.hp,32);a.equal(exhausted.exhaustion,5);a.equal(exhausted.moxie,10);
  const pause=run(18,{...rest,exhaustion:exhausted.exhaustion,spent:exhausted.spent});
  a.equal(pause.exhaustion,5);a.deepEqual(pause.spent,['down-but-not-out','spirit']);
  const overnight=run(18,{...rest,duration:'long',exhaustion:pause.exhaustion,spent:pause.spent});
  a.deepEqual(overnight.spent,[]);a.equal(overnight.exhaustion,4);
  a.equal(run(18,{...drop,maxHp:64,exhaustion:overnight.exhaustion,spent:overnight.spent}).exhaustion,5);
  for(const change of [{spent:pause.spent},{spent:recovered.spent},{exhaustion:5},{exhaustion:-1},
                       {before:0},{before:2,after:1},{moxie:11},{maxHp:130},{spent:null}]){
    deny(18,{...drop,...change});
  }
  for(const spent of [['spirit','spirit'],['bad'],[[]]])deny(20,{...rest,spent});
  const peak=run(20,{...rest,duration:'long',exhaustion:5,spent:exhausted.spent});
  a.deepEqual([peak.hitDice,peak.exhaustion,peak.spent],[20,3,[]]);
  a.equal(run(20,{...drop,maxHp:163,moxie:0}).moxie,6);
  a.deepEqual(run(6,rest),{level:6,kind:'rest',moxie:4,hitDice:1,exhaustion:0});
  console.log('PASS',passed,'eligible cases and',refused,'refusals. Both rest durations and all three spend records checked.');
  console.log('PASS threshold, effective maximum, rounding, resource cap, exhaustion and recharge checks. Inputs unchanged.');
}
try{test()}catch(e){
  console.error('Offline resource check failed',e.stack.split('\n').find(s=>s.includes('production-training30.cjs')));
  process.exitCode=1;
}
