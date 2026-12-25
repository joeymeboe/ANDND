'use strict';
const fs=require('node:fs'),a=require('node:assert/strict'),vm=require('node:vm');
const {calculate}=require('../campaign/player-advancement.cjs');
const read=f=>fs.readFileSync(f,'utf8');
function run(){
  const {P,A}=vm.runInNewContext(['area','player-content'].map(k=>read('game/'+k+'.js')).join('\n;\n')+
    '\n;({P:PlayerContent,A:Area})',{TextEncoder});
  const pack=P.read(read('private/player-content/Pugilist-3.5.json'));
  const build={level:20,scores:{str:16,dex:14,con:15,int:9,wis:13,cha:11},
    improvements:[4,8,12,16,19].map((level,i)=>({level,gains:i<2?['str','str']:['dex','dex']}))};
  let pass=0,denied=0;
  function once(level,event){
    const input={build,cases:[{level,event}]},before=structuredClone(input);
    const r=calculate(A,P,pack,input).results[0];
    a.deepEqual(input,before);pass++;return r;
  }
  function no(level,event){
    a.throws(()=>once(level,event),/Ineligible class calculation|unsupported field/);denied++;
  }
  const brace={kind:'brace',roll:6,moxie:2};
  no(1,{...brace,moxie:0});
  a.equal(once(2,brace).tempHpOffered,10);
  no(4,{...brace,roll:7});
  a.equal(once(5,{...brace,roll:8}).tempHpOffered,15);
  no(5,{...brace,moxie:0});
  const combo={kind:'combination',moxie:2,immediatelyAfterAttack:true,sameTarget:true,hits:[true,true],followHit:null};
  no(1,{...combo,moxie:0});
  a.equal(once(2,combo).moxie,1);
  no(2,{...combo,immediatelyAfterAttack:false});
  no(5,{...combo,followHit:true});
  for(const sameTarget of [true,false])for(const hits of [[false,false],[true,false],[false,true],[true,true]])
    for(const moxie of [1,2,4]){
      const input={...combo,sameTarget,hits,moxie},r=once(6,input);
      const eligible=moxie>=2&&sameTarget&&hits[0]&&hits[1];
      a.equal(r.canFollow,eligible);a.equal(r.attacks,2);a.equal(r.moxie,moxie-1);
      for(const followHit of [true,false]){
        const take={...input,followHit};
        if(!eligible){no(6,take);continue}
        const resolved=once(6,take);
        a.deepEqual([resolved.moxie,resolved.bonusAction,resolved.attacks,resolved.prone],[moxie-2,1,3,followHit]);
      }
    }
  no(3,{kind:'deep'});
  const start=once(4,{kind:'deep'});
  a.deepEqual([start.bonusAction,start.remaining],[1,60]);
  const harm={kind:'resistance',remaining:60,elapsed:59,exhaustion:2,type:'piercing',damage:9};
  no(3,harm);no(4,{...harm,remaining:61});no(4,{...harm,elapsed:-1});
  for(const type of ['bludgeoning','piercing','slashing']){
    const early=once(4,{...harm,type});
    a.deepEqual([early.exhaustion,early.remaining,early.damage],[2,1,4]);
    const expired=once(4,{...harm,type,elapsed:1,remaining:early.remaining});
    a.deepEqual([expired.exhaustion,expired.remaining,expired.damage],[3,0,9]);
    const next=once(4,{...harm,type,remaining:expired.remaining,exhaustion:expired.exhaustion});
    a.equal(next.exhaustion,3);
  }
  a.equal(once(4,{...harm,elapsed:60,exhaustion:5}).exhaustion,6);
  a.equal(once(9,{...harm,type:'psychic'}).damage,9);
  a.equal(once(10,{...harm,type:'psychic',remaining:0}).damage,4);
  a.equal(once(10,{...harm,type:'other'}).damage,9);
  for(const action of ['carouse','shadowbox','spar']){
    a.equal(once(1,{kind:'activity',action}).countsAsLight,false);
    a.equal(once(2,{kind:'activity',action}).countsAsLight,true);
  }
  const town={kind:'settlement',place:'a',current:'a',residentOf:'a',carousingSeconds:28800,restedCarousing:true,
    magical:false,ability:'cha',skill:'Persuasion'};
  a(!once(1,town).knowsPublicLocations);a(!once(2,{...town,carousingSeconds:28799}).knowsPublicLocations);
  a(once(2,town).preventsGettingLost);
  a(!once(2,{...town,magical:true}).preventsGettingLost);
  a(!once(2,{...town,current:'b'}).preventsGettingLost);
  a(!once(12,town).advantage);a(once(13,town).advantage);
  a(once(13,{...town,skill:'Intimidation',current:null}).advantage);
  for(const change of [{restedCarousing:false},{residentOf:'b'},{residentOf:null},{skill:'other'},{ability:'str'}])
    a(!once(13,{...town,...change}).advantage);
  no(13,{...town,grants:['hidden']});
  console.log('PASS',pass,'resolved and',denied,'denied cases. Training gates, bonus costs, follow-up branches, damage thresholds and one-time expiry.');
  console.log('PASS three rest activities and settlement eligibility by elapsed time, residency, scope and magic. No campaign facts or routes modified.');
}
try{run()}catch(e){
  console.error('Offline class effects failed',e.stack?.split('\n').filter(s=>s.includes('production-effects31.cjs')).slice(0,2));
  process.exitCode=1;
}
