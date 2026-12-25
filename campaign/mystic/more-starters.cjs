'use strict';
// Offline-only authoring. Reuse the reviewed five-level builder and the
// pre-registration creator hooks, then emit ordinary static reader data.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const assert=require('node:assert/strict');
const base=path.resolve(__dirname,'../..');
const M=require('../character-build/mystic/index.cjs');
const opts={
  awakened:{bonus:['psychic-assault','intellect-fortress'],note:'Two extra trained skills and Psionic Blast. Investigation is unavailable.'},
  immortal:{bonus:['psionic-restoration','corrosive-metabolism'],note:'One extra HP per level, Mend Wounds and Corrosive Touch. Resilience applies in room fights at level 3.'},
  nomad:{bonus:['exp-nomadic-legend','nomadic-mind'],note:'Restore Memory can refill a spent ally slot. Temporary training and reaction travel are unavailable.'},
  'soul-knife':{note:'Medium armor and martial training. Soul knives and honing are unavailable.'},
  'wu-jen':{bonus:['mastery-of-ice','mastery-of-fire'],note:'Two extra trained skills. At level 3, Frozen Sanctuary and resistance bypass on eligible disciplines.'},
  ascetic:{note:'Unarmored Defence and the fixed Brute Force discipline. Special strikes and resonance are unavailable.'},
  exorcist:{bonus:['exp-mantle-of-pride'],note:'Includes a bonus ward discipline. Spirit summoning and Spirit Ward are unavailable.'},
  unbound:{hold:'The compulsory surge table and ongoing world effects do not have complete handlers.'},
  clairvoyant:{bonus:['exp-mantle-of-pride'],hold:'Card outcomes and the mandatory roll floor at level 3 lack complete adjudication.'}
};
const titles={'intellect-fortress':'Intellect Fortress','nomadic-mind':'Nomadic Mind',
  'mastery-of-fire':'Mastery of Fire','brute-force':'Brute Force'};
function author(){
  // Only the three pre-registration hook sites are supplied by the pinned
  // public JS in release62b. All other game modules use the shared checkout.
  const source=fs.readFileSync(require.resolve('./builder-stage.cjs'),'utf8');
  const m={exports:{}},read=(f,...args)=>{
    const rel=path.relative(base,f);
    if(['campaign/game-runtime.cjs','game/creator-rules.js','game/creator-growth43.js'].includes(rel))
      f=path.join(base,'private/zerotier44/release62b',rel);
    return fs.readFileSync(f,...args);
  };
  const load=id=>id==='node:fs'?{readFileSync:read}:require(id);
  load.resolve=require.resolve;
  vm.compileFunction(source,['module','require','__dirname'])(m,load,__dirname);
  return m.exports.stage({fixtures:true});
}
function starter(host,order,seat='hero'){
  const {C}=host,K=C.house43.creator,d=K.defaults('mystic'),spec=opts[order];
  const picks={...d.picks,'mystic-order':[order],'mystic-bonus':spec.bonus??[],
    'mystic-talents':['energy-beam'],'mystic-disciplines':[order==='immortal'?'psychic-assault':'psionic-restoration'],
    ...(order==='ascetic'?{'gear-wear':['none']}:{})};
  const draft=K.adjust({...d,name:'Sage',picks});
  const row=K.review(draft,seat);
  const m=row.profile.mystic;
  assert.equal(m.order,order);
  assert.deepEqual(draft.picks['mystic-bonus']??[],spec.bonus??[]);
  assert.deepEqual(m.learning.talents,['energy-beam']);
  assert.deepEqual(draft.picks['mystic-disciplines'],picks['mystic-disciplines']);
  assert.equal(m.learning.disciplines.length,M.powers.orderById.get(order).bonus+1);
  return {draft,row};
}
function levels(host,start){
  const {C}=host;
  let a=start,awards=require('../dm-house-awards43.cjs').initial();
  const steps=[];
  for(let n=1;n<=5;n++){
    if(n>1){
      const p=C.profile(a).mystic.learning;
      const newId=['mastery-of-ice','psychic-assault','corrosive-metabolism','psionic-restoration']
        .find(k=>!p.disciplines.includes(k));
      const input=n===3||n===5?{'mystic-disciplines':[newId]}:{};
      const step={level:n,picks:C.house43.level(a,n,input).picks};
      const authority=n<=3?awards:{kind:'fixture',level:n,actor:a.id,id:'sample-'+n};
      if(n<=3)awards.members[a.id].queue.push({level:n,cause:'fixture-'+n});
      const claim=host.claim(a,step,authority);
      a=claim.actor;
      if(n<=3)awards=claim.awards;
    }
    const p=C.profile(a),m=p.mystic;
    assert.equal(a.level,n);assert.equal(m.maxPsi,[4,6,14,17,27][n-1]);
    assert.equal(m.limit,[2,2,3,3,5][n-1]);
    assert.equal(m.learning.disciplines.length,M.powers.orderById.get(a.subclass).bonus+[1,1,2,2,3][n-1]);
    steps.push({hp:p.maxHp,psi:m.maxPsi,limit:m.limit,features:m.features,dc:m.dc,ac:p.ac});
  }
  return {steps,actor:a};
}
module.exports={author,starter,levels,opts,titles};
