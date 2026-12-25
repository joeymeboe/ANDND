// Recovery choices in the authoring tool compared with the actual trial
// class in memory. Emit only counts. No character or campaign file is opened.
'use strict';
const fs=require('node:fs'),a=require('node:assert/strict'),vm=require('node:vm');
const {calculate}=require('../campaign/player-advancement.cjs');
const read=f=>fs.readFileSync(f,'utf8');
function run(){
  const {P,A,C}=vm.runInNewContext(['area','player-content','spell-data','characters']
    .map(k=>read('game/'+k+'.js')).join('\n;\n')+'\n;({P:PlayerContent,A:Area,C:Characters})',{TextEncoder});
  const pack=P.read(read('private/player-content/Pugilist-3.5.json'));
  const build={level:20,scores:{str:16,dex:14,con:15,int:9,wis:13,cha:11},
    improvements:[4,8,12,16,19].map((level,i)=>({level,gains:i<2?['str','str']:['dex','dex']}))};
  const plan=(change,cases=[])=>calculate(A,P,pack,{build:{...build,...change},cases});
  const fixed=plan({}).steps;
  a.deepEqual(plan({hpRolls:Array(19).fill(null)}).steps,fixed);
  const explicit={level:4,hpRolls:[8,1,null],improvements:[{level:4,gains:['con','wis']}]};
  a.deepEqual(plan(explicit).steps.map(x=>x.maxHp),[10,20,23,34]);
  for(const roll of [1,8]){
    const levels=plan({hpRolls:Array(19).fill(roll)}).steps;
    for(const s of levels)a.equal(s.maxHp,8+roll*(s.level-1)+s.level*(s.level===20?3:2));
  }
  const short=rolls=>({kind:'rest',duration:'short',rolls}),long={kind:'rest',duration:'long'};
  const harm=amount=>({kind:'incoming',type:'other',amount});
  const series=(level,...events)=>plan({},[{level,event:{kind:'sequence',events}}]).results[0].history
    .map(r=>[r.state.hp,r.state.hitDice]);
  let checks=0;
  const start=C.create(C.defaults(pack.id,pack));
  for(const actor of [start,C.levelUp(start)]){
    const top=C.profile(actor).maxHp;
    for(const hurt of [1,7,top-1])for(const value of [1,4,8]){
      const rolls=Array(actor.level).fill(value);
      const initial={...actor,hp:top-hurt};
      const rested=C.shortRest(initial,{dice:rolls.length},n=>{a.equal(n,8);return value});
      const after=C.longRest(rested);
      a.deepEqual(series(actor.level,harm(hurt),short(rolls),long),
        [initial,rested,after].map(s=>[s.hp,s.hitDice]));
      checks++;
    }
  }
  for(const level of [19,20]){
    const n=fixed[level-1].maxHp;
    const history=series(level,harm(n-1),short(Array(level).fill(1)),long);
    a.deepEqual(history.at(-1),[n,level===19?9:20]);
    a.equal(history[1][1],0);
  }
  let refusals=0;
  for(const hpRolls of [null,[],[8,5,0],[9,2,2],[1,'1',2],[8,8,1,1]]){
    a.throws(()=>plan({...explicit,hpRolls}));refusals++;
  }
  for(const e of [short([0]),short([9]),short([1,2,3]),{...long,rolls:[1]},short(null)]){
    a.throws(()=>series(2,harm(15),e));refusals++;
  }
  a.throws(()=>series(2,harm(15),short([1,1]),short([1])));refusals++;
  console.log('PASS mixed fixed and rolled HP, Constitution change, minimum and maximum roll through 20. Default fixed progression preserved.');
  console.log('PASS',checks,'short and long recovery comparisons at both playable levels. Full recovery at 20, retained early stop at full HP and',refusals,'invalid choices refused.');
}
try{run()}catch(e){
  console.error('Class health check failed',e.name,e.stack?.split('\n').filter(x=>x.includes('production-class-health31')).slice(0,2));
  process.exitCode=1;
}
