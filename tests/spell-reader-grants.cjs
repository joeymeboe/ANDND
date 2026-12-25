'use strict';
// One unprojected cleric, one target, three independent ways to pay. Exercise
// only the public reader choices and inspect the host's disposable journal.
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {open}=require('../campaign/session-journal40.cjs');
const {connect}=require('../campaign/spell-reader.cjs');
const inventory=require('../campaign/spell-inventory.cjs');
const {digest}=require('../campaign/dm-spell-lists.cjs');
const {issued}=require('../campaign/dm-spell-awards.cjs');
const counter=require('../campaign/spell-levels/3/counterspell.cjs');
const {library}=require('./spell-engine/pilot.cjs');
const {build}=require('./spell-world/encounter.cjs');
const {start}=require('./dm-spell-upper.cjs');
const {caster}=require('./dm-spell-mage.cjs');
const actor='hero',id='lesser-restoration',play='b'.repeat(32),rules='a'.repeat(64);
const prices={staff:'Staff · 2 charges · 6 left',charm:'Charm · 2 charges · 6 left',class:'Slot 2 · 2 left'};
function trial(route,response){
  const {initial,frame,g}=build('board',actor,2);
  const {encounter,...state}=initial;
  const {state:base,other}=start(actor,id,2,'board');
  state.casters[actor]=base.casters[actor];
  state.units[other].conditions=[{id:'toxin',kind:'poisoned'}];
  g.permitted[actor]=[id];
  if(response){
    state.casters[other]=caster(other,counter.id);
    g.permitted[other]=[counter.id];
    state.counterOffers={[other]:[actor]};
  }
  // Sharing an instance name must never let the two ledgers pay for one another.
  const proof={actor,group:'dmg-reward-481',instance:'source',verified:true,revision:digest};
  state.awardsActive=true;
  state.spellAwards=[{proof,state:issued(proof)}];
  state.spellItems=[{group:'dmg-item-236',instance:'source',remaining:6,holder:actor,
    held:true,attunedTo:actor,attunementVerified:true,propertiesActive:true}];
  const options={library,inventory,handlers:[counter],geometryFor:()=>g,
    features:{'item-source':'Staff','award-source':'Charm'},
    plans:()=>[{id,targets:[other],condition:'toxin',target:'Ally'}]};
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-grants-'));
  let store,reader,view;
  function reopen(){
    store?.close();store=open(dir);
    reader=connect({store,play,rules,state,frame,options,draw:()=>assert.fail('unexpected draw')});
  }
  function action(verb,text=''){
    const rows=view.actions.filter(a=>a.verb===verb&&a.label.includes(text));
    assert.equal(rows.length,1,verb+' '+text+' in '+JSON.stringify(view.actions));
    return rows[0];
  }
  function tap(verb,text=''){
    const {revision,actor,stamp}=view;
    const q={revision,actor,stamp,id:action(verb,text).id,operation:String(revision+1).padStart(32,'0')};
    view=reader.choose(q);
    assert.doesNotMatch(JSON.stringify(view),/item-source|award-source|spellItems|spellAwards|toxin|binding|provider/);
    if(verb==='confirm'||verb==='pass'){
      reopen();
      assert.deepEqual(reader.view(),view);
      assert.deepEqual(reader.choose(q),view);
      assert.equal(view.revision,revision+1);
    }
  }
  try{
    reopen();view=reader.start();
    const original=reader.snapshot().state;
    assert.equal(view.actions.length,3);
    for(const price of Object.values(prices))assert.match(action('ability',price).label,/Ally · End poisoning/);
    const price=prices[route],label=action('ability',price).label;
    tap('ability',price);
    assert.equal(action('confirm').label,'Confirm · '+label);
    tap('cancel');
    assert.deepEqual(reader.snapshot().state,original);
    tap('ability',price);tap('confirm');
    const expected=structuredClone(original);
    if(route==='staff')expected.spellItems[0].remaining=4;
    if(route==='charm')Object.assign(expected.spellAwards[0].state,{remaining:4,serial:1});
    if(route==='class')expected.casters[actor].pools['slot-2'].remaining--;
    function paid(){
      const {state:s}=reader.snapshot();
      assert.deepEqual(s.spellItems,expected.spellItems);
      assert.deepEqual(s.spellAwards,expected.spellAwards);
      assert.deepEqual(s.casters,expected.casters);
      assert.equal(s.turn.actions,0);
      return s;
    }
    if(response){
      const pending=paid();
      assert.ok(pending.interrupt);
      assert.equal(view.actor,other);
      assert.deepEqual(pending.units[other].conditions,original.units[other].conditions);
      if(response==='counter'){
        tap('reaction','Counterspell · Slot 3');tap('confirm');
        expected.casters[other].pools['slot-3'].remaining--;
      }else tap('pass');
    }
    const done=paid();
    assert.equal(view.pending,false);
    assert.equal(view.actor,actor);
    assert.equal(!!done.last.countered,response==='counter');
    assert.deepEqual(done.units[other].conditions,response==='counter'?original.units[other].conditions:[]);
    const {events}=store.read(play).snapshot.record;
    assert.equal(events.filter(e=>e.resolved.kind==='cast').length,1);
  }finally{store?.close();fs.rmSync(dir,{recursive:true,force:true})}
}
trial('staff','counter');
trial('charm','pass');
trial('class');
console.log('PASS reader grants, cancellation, payment before counter or pass, and journal retry.');
