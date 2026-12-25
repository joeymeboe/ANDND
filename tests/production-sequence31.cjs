'use strict';
// The approved class stays on disk. Report aggregate edge counts only.
const fs=require('node:fs'),vm=require('node:vm'),a=require('node:assert/strict');
const {calculate}=require('../campaign/player-advancement.cjs');
const read=f=>fs.readFileSync(f,'utf8');
function run(){
  const {A,P}=vm.runInNewContext(['area','player-content'].map(n=>read('game/'+n+'.js')).join('\n;\n')+
    '\n;({A:Area,P:PlayerContent})',{TextEncoder});
  const pack=P.read(read('private/player-content/Pugilist-3.5.json'));
  const build={level:20,scores:{str:16,dex:14,con:15,int:9,wis:13,cha:11},
    improvements:[4,8,12,16,19].map((level,i)=>({level,gains:i<2?['str','str']:['dex','dex']}))};
  let accepted=0,denials=0;
  function compare(level,event){
    const input={build,cases:[{level,event}]},before=structuredClone(input);
    const result=calculate(A,P,pack,input).results[0];
    a.deepEqual(input,before);accepted++;return result;
  }
  function deny(level,event){
    a.throws(()=>compare(level,event),/Ineligible class|unsupported field|Unknown class/);denials++;
  }
  const seq=(...events)=>({kind:'sequence',events});
  const trace=(level,...events)=>compare(level,seq(...events)).history;
  const last=(level,...events)=>trace(level,...events).at(-1);
  const no=(level,...events)=>deny(level,seq(...events));
  const kit={kind:'loadout',armor:'light',shield:false,finesse:false,hands:[]};
  for(const armor of ['none','light','other'])for(const shield of [true,false])for(const finesse of [true,false]){
    const classes=[[],['simple-melee'],['improvised'],['whip'],['simple-two-handed'],
      ['simple-ranged'],['hand-crossbow'],['other'],['whip','other']];
    for(const [i,hands] of classes.entries()){
      const b=compare(1,{...kit,armor,shield,finesse,hands});
      const legal=armor!=='other'&&!shield;
      a.equal(b.classAc,legal?14:null);
      a.equal(b.classDie,legal&&!finesse&&i<4?6:null);
      a.equal(b.bonusAfterUnarmedAttack,!!b.classDie);
      a.deepEqual(b.trained,hands.map(k=>k!=='other'));
    }
  }
  deny(4,{...kit,hands:['new']});
  deny(4,{...kit,hands:['whip','whip','whip']});
  const exert={kind:'exertion',standing:7,running:14,capacity:270,damage:13};
  for(const level of [14,15])for(const target of ['object','creature'])for(const source of ['unarmed','melee','other']){
    const r=compare(level,{...exert,target,source});
    a.equal(r.capacity,level===14?270:540);a.equal(r.standing,level===14?7:14);
    a.equal(r.damage,level===15&&target==='object'&&source!=='other'?26:13);
  }
  const strike={kind:'strike',hit:true,critical:false,haymaker:false,disadvantaged:false,rolls:[5],target:'creature'};
  const jab={...strike,kind:'jab'},clinch={kind:'clinch'},round={kind:'round'};
  const hit=(amount,extra={})=>({kind:'incoming',type:'bludgeoning',amount,...extra});
  const short={kind:'rest',duration:'short'},long={kind:'rest',duration:'long'};
  const deep={kind:'deep'},brace={kind:'brace',roll:4};
  const rounds=n=>Array(n).fill(round);
  a.equal(last(1,strike,jab).damage,8);
  a(last(1,{...strike,hit:false,rolls:[]},clinch).grappleAttempt);
  no(1,jab);no(1,clinch);no(1,strike,jab,clinch);no(1,strike,round,clinch);
  for(const action of ['dash','shove']){
    const stick={kind:'stick',action};
    no(1,stick);
    a.equal(last(2,stick).state.moxie,1);no(2,stick,brace);
    no(2,stick,round,stick,round,stick);
    a.equal(last(2,stick,round,stick,short,stick).state.moxie,1);
  }
  no(4,strike,strike);
  a.equal(last(5,strike,strike).state.attacks,0);no(5,strike,strike,strike);
  const wild={...strike,haymaker:true,rolls:[]};
  no(4,wild);no(5,{...wild,disadvantaged:true});no(5,wild,wild);no(5,wild,jab);
  const withCrit=trace(5,wild,{...strike,critical:true,rolls:[]},{...jab,rolls:[]},round,strike);
  a.deepEqual(withCrit.map(x=>x.damage),[12,20,12,undefined,9]);
  a.deepEqual(withCrit.map(x=>x.disadvantageSource),[true,true,true,undefined,false]);
  for(const target of ['immune','resistant']){
    const sample={...strike,target};
    a.equal(last(5,sample).damage,target==='immune'?0:4);
    a.equal(last(6,sample).damage,9);
  }
  const combo={kind:'combination',sameTarget:true,hits:[true,true],followHit:true};
  no(5,strike,combo);no(6,strike,round,combo);no(6,strike,hit(1),combo);
  const linked=last(6,strike,strike,combo);
  a.deepEqual([linked.strikes,linked.prone,linked.state.moxie],[3,true,2]);
  no(6,strike,combo,jab);
  const counter=hit(5,{counter:{melee:true,roll:3,hit:true}});
  no(2,counter);no(6,counter,counter);no(6,{...counter,type:'psychic'});
  no(6,{...counter,counter:{...counter.counter,melee:false}});
  no(6,{...counter,amount:30});
  a.equal(last(3,counter).state.moxie,0);
  a.equal(last(10,counter).state.moxie,4);a.equal(last(11,counter).state.moxie,5);
  const bloodied=hit(33,{bloodied:{boost:true}});
  no(8,bloodied);no(9,hit(32,{bloodied:{boost:true}}));
  const started=last(9,bloodied);
  a.deepEqual([started.state.hp,started.state.tempHp,started.state.boost],[33,11,60]);
  a.equal(last(9,bloodied,...rounds(9),strike).damage,14);
  a.equal(last(9,bloodied,...rounds(10),strike).damage,10);
  no(9,bloodied,short,hit(12,{bloodied:{boost:true}}));
  const restore=last(9,bloodied,short,hit(12,{bloodied:{boost:false}}));
  a.deepEqual(restore.state.spent,['down-but-not-out','bloodied']);
  a.deepEqual(last(9,bloodied,long,bloodied),startedWithFreshRound(started));
  function startedWithFreshRound(x){return {...x,state:{...x.state,round:2}}}
  no(3,deep);no(4,deep,round,deep);
  a.equal(last(4,deep,...rounds(9),hit(9)).damage,4);
  a.equal(last(4,deep,...rounds(10),hit(9)).damage,9);
  a.equal(last(4,deep,short).state.exhaustion,1);
  a.equal(last(4,deep,long).state.exhaustion,0);
  const cycles=n=>Array.from({length:n},()=>[deep,...rounds(10)]).flat();
  no(5,...cycles(3),wild);
  const exhausted=last(5,...cycles(4)).state;
  a.deepEqual([exhausted.maxHp,exhausted.hp,exhausted.exhaustion],[19,19,4]);
  a.equal(last(5,...cycles(6)).state.hp,0);no(5,...cycles(6),long);
  a.equal(last(19,...cycles(4),long).state.exhaustion,3);
  a.equal(last(20,...cycles(4),long).state.exhaustion,2);
  a.equal(last(17,hit(122)).state.hp,0);
  const spirit=last(18,hit(129));a.equal(spirit.state.hp,64);
  a.deepEqual(spirit.state.spent,['spirit']);
  a.equal(last(18,hit(129),short,hit(64)).state.hp,0);
  a.equal(last(18,hit(129),long,hit(129)).state.hp,64);
  a.equal(last(18,...cycles(5),hit(64)).state.hp,0);
  no(18,hit(258));no(4,deep,hit(5,{moxie:9}));no(6,strike,{kind:'other'});no(9);no(9,...rounds(129));
  const route=[brace,hit(9),round,wild,{...strike,rolls:[]},combo,short,deep,...rounds(10),long,strike];
  const proof=trace(6,...route);
  for(let n=1;n<=route.length;n++)a.deepEqual(trace(6,...JSON.parse(JSON.stringify(route.slice(0,n)))),proof.slice(0,n));
  a.equal(proof[1].absorbed,9);a.equal(proof[1].damage,0);
  a.equal(proof.at(-1).state.moxie,4);
  console.log('PASS',accepted,'class examples and',denials,'denials. Equipment, ability gates, actions, reaction, linked costs, damage modifiers and rest.');
  console.log('PASS repeated non-overlapping resistance, exhaustion thresholds, zero HP and recovery. All',proof.length,'prefixes reproduced. No actor or campaign modifications.');
}
try{run()}catch(e){
  console.error('Sequence check failed',e.name,e.stack?.split('\n').filter(x=>x.includes('production-sequence31.cjs')).slice(0,3));
  process.exitCode=1;
}
