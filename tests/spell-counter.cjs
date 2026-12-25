// The two public casters deliberately respond to each other. Each opportunity
// is a host fact. Never generalize to an unobserved cast or hostile intent.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createHash}=require('node:crypto');
const {open}=require('../campaign/session-journal40.cjs');
const {bind}=require('../campaign/spell-journal.cjs');
const {create}=require('../campaign/spell-session.cjs');
const {derive}=require('../campaign/spell-access.cjs');
const {library}=require('./spell-engine/pilot.cjs');
const {setup}=require('./spell-world/cast.cjs');
const fly=require('../campaign/spell-levels/3/fly.cjs');
const counter=require('../campaign/spell-levels/3/counterspell.cjs');
const play='b'.repeat(32),handlers=[fly,counter];
const hash=createHash('sha256').update(library.edition);
for(const f of [__filename,'../campaign/spell-session.cjs','../campaign/spell-engine/reactions.cjs',
  '../campaign/spell-world/scene.cjs','../campaign/spell-decision.cjs','../campaign/spell-journal.cjs',
  '../campaign/spell-replay.cjs','../campaign/spell-levels/3/fly.cjs','../campaign/spell-levels/3/counterspell.cjs'])
  hash.update(fs.readFileSync(require.resolve(f)));
const rules=hash.digest('hex');
function fixture(dir,actor,observed=true){
  const {state:initial,geometry,other}=setup('board',actor);
  initial.counterOffers={[actor]:[other],[other]:observed?[actor]:[]};
  for(const seat of [actor,other]){
    const book=['counterspell','fly'];
    geometry.permitted[seat]=book;
    const p=derive(library,{actor:seat,cls:'wizard',level:13,mods:{int:4},learned:book,prepared:book});
    p.components={canSpeak:true,armorProficient:true,freeHands:1,focusTypes:[],
      items:[{id:'satchel',type:'components',quantity:1,owner:seat}]};
    initial.casters[seat]=p;
  }
  const session=create({library,handlers,geometryFor:()=>geometry,candidates:s=>[{
    choice:{schema:1,id:'fly',revision:s.revision,actor,targets:[actor],rank:6,mode:'slot',provider:'class',trigger:null},
    target:'Self'}]});
  let store,writer,snapshot;
  function restart(){
    store?.close();store=open(dir);
    writer=bind({store,play,library,initial,session,rules});
  }
  restart();snapshot=writer.start();
  const rolls=[];
  function view(){
    const {state:s,revision}=snapshot;
    const {actions,stamp,actor:seat=s.turn.active}=session.menu(snapshot,play);
    const name=seat==='hero'?'Elara':'Aster';
    const v={actor:seat,name,actions,stamp,revision,pending:!!(s.review||s.interrupt),role:'Wizard',encounter:true,
      sheet:{creator:2,level:13,effects:[]},journal:[],place:'Practice yard',
      text:name+(s.interrupt?' can react. Earlier casts are already paid.':s.last?
        s.last.countered?' · The spell was stopped.':' · Fly is active.':' · Choose a spell.')};
    assert.doesNotMatch(JSON.stringify(v),/binding|approval|counterOffers|frames|interrupt|unseen/);
    return v;
  }
  function resume(){
    const before=view();restart();const result=writer.resume();
    assert.deepEqual(result,snapshot);snapshot=result;assert.deepEqual(before,view());return before;
  }
  function submit(command,op=String(snapshot.revision+1).padStart(32,'0')){
    const rev=snapshot.revision;
    snapshot=writer.submit(rev,op,command,sides=>{assert.equal(sides,20);rolls.push(10);return 10});
    assert.deepEqual(writer.submit(rev,op,command,()=>assert.fail('duplicate draw')),snapshot);
    return command;
  }
  function choose(stamp,id,op){return submit(session.menu(snapshot,play).resolve(stamp,id),op)}
  function tap(label){
    const m=view(),action=m.actions.find(a=>a.label.startsWith(label));
    assert(action,JSON.stringify(m.actions));return choose(m.stamp,action.id);
  }
  function expire(){
    const s=snapshot.state;
    return submit({actor:view().actor,kind:'expire',event:s.turn.event+1,revision:s.revision});
  }
  return {view,choose,state:()=>snapshot.state,resume,tap,expire,other,rolls,close:()=>store.close()};
}
if(require.main===module){
  for(const seat of ['hero','ally'])for(const mode of ['decline','expire','counter','chain','unseen']){
    const dir=fs.mkdtempSync(path.join(os.tmpdir(),'spell-counter-'));
    let f;
    try{
      f=fixture(dir,seat,mode!=='unseen');
      const {tap,view,state,other,resume}=f;
      tap('Fly');tap('Confirm');resume();
      assert.equal(state().casters[seat].pools['slot-6'].remaining,0);
      if(mode!=='unseen'){
        assert.equal(view().actor,other);
        assert.equal(state().turn.active,seat);
        const old=view();
        assert(old.actions.every(a=>['reaction','pass'].includes(a.verb)));
        tap('Counterspell · Slot 4');resume();
        assert.equal(state().casters[other].pools['slot-4'].remaining,3);
        assert.throws(()=>f.choose(old.stamp,old.actions[0].id));
        if(mode==='expire')f.expire();
        else{
          tap('Back');resume();
          if(mode==='decline')tap('Decline');
          else{
            tap('Counterspell · Slot 4');tap('Confirm');resume();
            assert.equal(view().actor,seat);
            if(mode==='chain'){tap('Counterspell · Slot 3');resume();tap('Confirm')}
            else tap('Decline');
          }
        }
      }
      resume();
      const second=mode==='chain'||mode==='counter';
      assert(!state().interrupt&&!state().counterReview);
      assert.equal(view().actor,seat);
      assert.equal(state().turn.actions,0);
      assert.equal(state().casters[seat].pools['slot-3'].remaining,mode==='chain'?2:3);
      assert.equal(state().casters[other].pools['slot-4'].remaining,second?2:3);
      assert.deepEqual(f.rolls,second?[10]:[]);
      assert.equal(fly.airborne(state(),seat),true);
      console.log('PASS',seat,mode,'paid once and resumed');
    }finally{f?.close();fs.rmSync(dir,{recursive:true,force:true})}
  }
}
module.exports={fixture,play};
