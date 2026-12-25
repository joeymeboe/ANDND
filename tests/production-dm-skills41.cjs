'use strict';
// Synthetic actions exercise the desktop review boundary on the new roster.
const {Area:A,Characters:C,DMRules:R}=require('../campaign/game-runtime.cjs');
const dm=require('../campaign/dm-house43.cjs').open();
const E=require('../campaign/dm-house-events43.cjs');
const {check}=require('../campaign/rules-expansion/record.cjs');
const shared=process.argv.includes('--shared');
const rules=shared?require('../campaign/production-rules.cjs').createRules(C):null;
const K=C.house43.creator,classes=['fighter','wizard','rogue'];
const a=A.read(A.pack({format:1,campaign:'harbor',area:'dock',revision:1,rules:'5e-2014',title:'Harbor',
  startLevel:1,entry:'jetty',places:[{id:'jetty',name:'Jetty',text:'Two sails.'}],
  clock:null,people:[],items:[],routes:[],facts:[{id:'clue',text:'A gull.',knows:[]}],
  heroes:{creator:1,classes,packs:[]},
  events:[{on:'check',skill:'Stealth',id:'hide',at:'jetty',dc:13,label:'Hide',fact:'clue'}]}));
const results={reviews:0,replays:0,disadvantage:0,expertise:0,refused:0};
function deny(fn){try{fn()}catch{results.refused++;return}throw Error('expected refusal')}
function test(hero,ally,id){
  const partyBuild=K.party(K.defaults(hero),{...K.defaults(ally),name:'Sam'});
  const before=dm.start({play:'b'.repeat(32),seed:7,campaign:'mine',partyBuild});
  const begin=dm.scene(before).actions.find(v=>v.target==='mine-den-patrol-sneak');
  check(begin.label.endsWith('Stealth DC 9'));
  const choose=(state,action,head=dm.head(state))=>dm.choose(state,{id:action.id,head});
  const review=choose(before,begin);
  check(review.play.pending&&review.play.dice===before.play.dice);
  const confirm=dm.scene(review).actions.find(v=>v.op==='confirm');
  deny(()=>choose(review,confirm,dm.head(before)));
  const after=choose(review,confirm);
  deny(()=>choose(after,confirm,dm.head(review)));
  check(after.play.dice>before.play.dice&&!after.play.pending);
  check(dm.head(dm.restore(structuredClone(after),dm.head(after)))===dm.head(after));
  // Same rule engine, original public DC and receipt shape. The live group
  // action above has its own DC and is never assigned the fixture's DC.
  const actor=before.play.sheets[id],trained=C.skill(actor,'Stealth');
  const sample=E.test(structuredClone(before.play),id,'Stealth',13);
  const [value,second]=sample.faces;
  const roll={actor:id,id:'test',event:'hide',sides:20,value,add:trained,success:sample.success,
    ...(second===undefined?{}:{second,chosen:Math.min(value,second)})};
  check(sample.total===(roll.chosen??value)+trained);
  check(roll.actor===id&&roll.add===trained&&('second'in roll)===(actor.cls==='fighter'));
  results.reviews++;
  if('second'in roll)results.disadvantage++;
  if(actor.cls==='rogue')results.expertise++;
  const verdict=shared?rules.reader(actor,a.events[0],roll):
    R.resolve(R.fromCharacter(C,actor),{kind:'skill',skill:'Stealth',ability:'dex',dc:13},
      'second'in roll?[roll.value,roll.second]:[roll.value]);
  check(verdict.modifier===trained&&verdict.success===roll.success);
  if(shared)deny(()=>rules.reader(actor,a.events[0],{...roll,add:trained+1}));
  results.replays++;
}
for(const hero of classes)for(const ally of classes)if(hero!=='wizard'||hero!==ally){
  for(const id of ['hero','ally'])test(hero,ally,id);
}
check(results.reviews===16&&results.replays===16&&results.disadvantage===6&&results.expertise===6);
if(shared){
  const K=C.creator; // Keep the original actor schema for tool and passive receipt comparison.
  for(const tools of [false,true]){
    const d=K.defaults('rogue');
    if(tools)d.expertise[1]='thieves';
    const actor=K.actor(d,'ally');
    for(const ability of ['int','dex']){
      const q={kind:'ability',ability,tool:'thieves',dc:14};
      const mod=rules.compare(actor,q,[12]).modifier;
      check(mod===C.profile(actor).mods[ability]+(tools?4:2));
      if(tools)check(rules.compare(actor,{...q,effects:{expertise:true}},[12]).modifier===mod);
      else deny(()=>rules.compare(actor,{...q,effects:{expertise:true}},[12]));
    }
    for(const skill of ['Stealth','Investigation','Acrobatics']){
      const q={kind:'passive',ability:C.skillAbilities[skill],skill,dc:14};
      check(rules.compare(actor,q,[]).modifier===C.skill(actor,skill));
    }
  }
}
console.log('PASS independent party skill decisions',shared?'shared comparator':'desktop',results);
