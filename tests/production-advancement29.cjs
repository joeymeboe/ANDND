// The character, original file and all scores stay local. Emit totals only.
'use strict';
const a=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {spawnSync}=require('node:child_process');
const {calculate}=require('../campaign/player-advancement.cjs');
const read=name=>fs.readFileSync(name,'utf8');
const {P,C,A}=vm.runInNewContext(['area','spell-data','player-content','characters'].map(n=>read('game/'+n+'.js')).join('\n;\n')+'\n;({P:PlayerContent,C:Characters,A:Area})',{TextEncoder});
const file='private/player-content/Pugilist-3.5.json';
const clean=x=>JSON.parse(JSON.stringify(x));
function test(){
 const pack=P.read(read(file));
 const gains=[['str','str'],['con','str'],['str','con'],['con','con'],['con','wis']];
 const build={level:20,scores:{str:16,dex:14,con:15,int:9,wis:13,cha:11},
    improvements:[4,8,12,16,19].map((level,i)=>({level,gains:gains[i]}))};
 const compute=(b=build,cases=[],p=pack)=>calculate(A,P,p,{build:b,cases});
 const cases=[];
 const run=(level,event)=>{
    cases.push({level,event});
    return compute(build,[{level,event}]).results[0];
 };
 const steps=compute().steps;
 const prior=clean(build);
 for(let n=1;n<=20;n++){
    const step=steps[n-1];
    const sub={...build,level:n,improvements:build.improvements.filter(g=>g.level<=n)};
    a.deepEqual(compute(sub).steps,steps.slice(0,n));
    a.equal(step.die,n<5?6:n<11?8:n<17?10:12);
    a.equal(step.proficiency,2+Math.floor((n-1)/4));
    a.equal(step.maxMoxie,n===20?12:n===1?0:Math.floor(n/2)+1);
    a.equal(step.saves.dex,2+(n>=7?step.proficiency:0));
    a.equal(step.attacks,n<5?1:2);a.equal(step.magical,n>=6);
    a.equal(step.counterCost,n<3?null:2);a.equal(step.followCost,n<6?null:1);
    a.equal(step.psychicResistance,n>=10);a.equal(step.standingJumpMatchesRunning,n>=15);
    a.equal(step.capacityMultiplier,n<15?1:2);a.equal(step.objectDamageMultiplier,n<15?1:2);
    for(const ability of ['dex','str','con','wis','cha','int']){
       for(const effect of ['stunned','unconscious','other']){
          const r=run(n,{kind:'save',ability,effect});
          a.equal(r.advantage,(n>=10&&effect!=='other')||n>=14&&['dex','str','con'].includes(ability));
       }
    }
 }
 a.deepEqual(build,prior);
 a.deepEqual([steps[18].scores.str,steps[18].scores.con,steps[19].scores.str,steps[19].scores.con],[20,20,22,22]);
 a.deepEqual([steps[18].maxHp,steps[19].maxHp],[193,223]);
 const actor=C.create(C.defaults(pack.id,pack));
 for(const unit of [actor,C.levelUp(actor)]){
    const step=steps[unit.level-1],p=C.profile(unit);
    for(const key of ['maxHp','attack','damage','ac','die','saves','maxMoxie','magical','proficiency'])
       a.deepEqual(step[key],clean(p[key]));
 }
 const counter={kind:'counter',incoming:10,moxie:2,roll:4,hit:true};
 a.equal(run(3,counter).moxie,0);
 a.equal(run(10,counter).moxie,0);a.equal(run(11,counter).moxie,1);
 a.equal(run(11,{...counter,hit:false}).moxie,0);
 a.equal(run(11,{...counter,incoming:27,hit:null}).damage,8);
 const knockout={kind:'knockout',moxie:3,spend:2,rolls:[1,2,3,4,5],remainingHp:32};
 const result=run(17,knockout);
 a.equal(result.unconsciousMinutes,10);a.equal(result.moxie,1);a.equal(result.damage,0);
 const short=run(17,{...knockout,remainingHp:33});
 a.equal(short.unconsciousMinutes,0);a.equal(short.damage,0);a.equal(short.moxie,1);
 const rest={kind:'rest',duration:'long',hitDice:1,exhaustion:4};
 const rest19=run(19,rest),rest20=run(20,rest),quick=run(20,{...rest,duration:'short'});
 a.deepEqual([rest19.hitDice,rest19.exhaustion,rest20.hitDice,rest20.exhaustion,quick.hitDice,quick.exhaustion,quick.moxie],[10,3,20,2,1,4,12]);
 const shake={kind:'shake',effects:['other','charmed','frightened'],remove:1};
 a.deepEqual(run(7,shake).effects,['other','frightened']);
 const reroll={kind:'reroll',moxie:1,failed:true};
 a.equal(run(14,reroll).moxie,0);
 let refusals=0;
 function refuse(fn){a.throws(fn);refusals++}
 for(const [level,event] of [[2,counter],[3,{...counter,moxie:1}],[3,{...counter,incoming:11}],
   [11,{...counter,roll:11}],[6,shake],[7,{...shake,remove:0}],[13,reroll],[14,{...reroll,failed:false}],
   [14,{...reroll,moxie:0}],[16,knockout],[17,{...knockout,rolls:[12,12,12]}],
   [17,{...knockout,rolls:[0,1,2,3,4]}],[17,{...knockout,moxie:1}],[17,{...knockout,spend:0}],
   [20,{...rest,hitDice:21}],[20,{...rest,duration:'instant'}],[20,{kind:'unknown'}]])
    refuse(()=>compute(build,[{level,event}]));
 for(const change of [x=>x.level=0,x=>x.level=21,x=>x.scores.str=17,x=>x.scores.wis=2,
   x=>x.scores.extra=1,x=>x.improvements.pop(),x=>x.improvements.reverse(),
   x=>x.improvements[0].gains=['str'],x=>x.improvements[3].gains[0]='other',x=>x.subclass='other']){
    const b=clean(build);change(b);refuse(()=>compute(b));
 }
 refuse(()=>compute(build,[],P.read(read('examples/lantern-player.json'))));
 const changed=clean(pack);changed.options[0].progression[6][2]++;refuse(()=>compute(build,[],changed));
 // Use a restricted regular file so the same limits apply in the CLI.
 const dir=fs.mkdtempSync(require('node:path').join(require('node:os').tmpdir(),'andnd-training-'));
 const input=dir+'/input.json';
 try{
    const local=s=>{
      fs.writeFileSync(input,s,{mode:0o600});
      return spawnSync(process.execPath,['campaign/player-pack.cjs','--plan',file,input],{encoding:'utf8'});
    };
    const subset=cases.slice(-25),inputText=JSON.stringify({build,cases:subset});
    const report=local(inputText);
    a.equal(report.status,0);a.deepEqual(JSON.parse(report.stdout),compute(build,subset));
    const invalid=local('{"cases":[],'+inputText.slice(1));
    a.equal(invalid.status,1);a.equal(invalid.stdout,'');refusals++;
 }finally{if(fs.existsSync(input))fs.unlinkSync(input);fs.rmdirSync(dir)}
 console.log('PASS 20 prefixes, 5 explicit improvement choices, 360 saving throw combinations, both trial profiles match.');
 console.log('PASS single-effect removal, reroll, short and long rest, counter refund, knockout tie and miss. No actor created outside the trial.');
 console.log('PASS CLI round trip and',refusals,'denied cases. Private pack and choices stayed local.');
}
try{test()}catch(e){console.error('Failed offline class calculation',e.stack?.split('\n').filter(x=>x.includes('production-advancement29')).slice(0,1));process.exitCode=1}

