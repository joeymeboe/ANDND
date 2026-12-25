'use strict';
// Public lab, disposable casters, no saved profile or service.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const ui=fs.readFileSync(require.resolve('../game/session-ui.js'),'utf8');
const show=Function(ui.slice(ui.indexOf(' function focusChoice('),ui.indexOf(' function carryNote('))+'\nreturn focusChoice;')();
const K=require('../campaign/game-runtime.cjs').Characters.house43.creator;
const E=require('../campaign/dm-house-events43.cjs');
const P=require('../campaign/session-powers43.cjs');
const {sensory}=require('../campaign/dm-house-subjects43.cjs');
const id='dancing-lights',pos=n=>[1,0,n];
const cells=[0,1].map(i=>({at:pos(i),neighbors:[pos(1-i)]}));
const geo={floors:{lab:{fit:{feet:5}}},places:{lab:{status:'measured',floor:'lab',barriers:[],cells}}};
const power=P.create(E,{targets:()=>[],adjacent:()=>false,sensory:(...args)=>sensory(geo,...args)});
function caster(name){
  const d=K.defaults('wizard');
  d.name=name;d.picks['class-cantrips'][0]=id;
  return K.adjust(d);
}
for(const [k,t] of [['hero','ally'],['ally','hero']]){
 const s=E.start({inventory:{entry:'lab'}},{seed:11,play:'e'.repeat(32),partyBuild:K.party(caster('Red'),caster('Blue'))});
 s.actor=k;
 for(const [i,key] of [k,t].entries()){
   s.members[key].position=pos(i);s.members[key].light=null;
 }
 // The prior concentration in this controlled state belongs to each caster.
 s.senses=[k,t].map(caster=>({caster,id:'detect-magic',until:600}));
 const menu=()=>{const o=[];power.options(s,(op,key,label,verb)=>{if(key.id===id)o.push({op,key,label,verb})});return o};
 const before=structuredClone(s);
 const [offer]=menu();assert(offer);
 const confirm={label:'Confirm · '+offer.label},effects=P.describe(s,k);
 const prompts=show({sheet:{creator:2,effects}},{confirm});
 assert.equal(prompts.cancel,'Keep Detect Magic');
 assert.equal(prompts.confirm,'Replace Detect Magic · Cast '+offer.label.replace(' · Ends current concentration',''));
 assert(prompts.confirm.includes('Action (6s)')&&prompts.confirm.includes('Dim 10 ft'));
 assert(!show({sheet:{creator:2,effects:[]}}, {confirm}));
 assert(!show({sheet:{creator:2,effects:effects.concat(effects)}},{confirm}));
 assert(!show({sheet:{creator:2,effects},encounter:true},{confirm}));
 assert.deepEqual(s,before);
 power.perform(s,offer,[]);
 assert.equal(s.clock,6);assert(!menu().length);
 assert(P.describe(s,k).includes('Dancing Lights · concentrating · 54s left'));
 assert.deepEqual(s.senses.find(row=>row.caster===t),before.senses[1]);
 assert.deepEqual(s.sheets[k].slots,before.sheets[k].slots);
}
console.log('PASS field light replacement prompt, both actors, cost, declined and ambiguous display guards');
// Match the writer's actual held card and aura captions. No synthetic target
// or price may be introduced by the phone when naming a replacement.
const holders=require('../evidence/production/spells/overnight/mystic-concentration-join/holder-result.json');
for(const {spell,labels} of holders){
  const prior=spell==='resistance'?'Resistance':'Detect Magic';
  for(const [index,label] of labels.entries()){
    const old=index?prior:'Comforting Aura';
    const run=(name,text=label)=>show({sheet:{creator:2,effects:[name+' · concentrating · 24s left']}},
        {confirm:{label:'Confirm · '+text}});
    const quote=run(old);
    assert.equal(quote.cancel,'Keep '+old);
    assert.equal(quote.confirm,'Replace '+old+' · '+(index?'Use ':'Cast ')+
      label.split(' · ').filter(x=>!x.startsWith('Ends ')).join(' · '));
    assert(!run('Invisibility'));
    assert(!run(old,label+' · Ends current concentration'));
  }
}
console.log('PASS named aura and card replacements, mismatches and ambiguous warnings');
