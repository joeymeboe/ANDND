'use strict';
// Public, disposable staged comparison. No campaign input or real grant.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const root=path.resolve(__dirname,'..'),tmp=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-five-'));
const folder='evidence/production/spells/overnight/class-five';
const load=id=>require(path.join(tmp,'campaign',id+'.cjs'));
function setup(){
  for(const id of ['campaign','game','evidence/production/classes44/verified.md','evidence/production/classes44/inputs.sha256',
    'evidence/production/death-house/classes43-options.json','android/AndroidManifest.xml'])
    fs.cpSync(path.join(root,id),path.join(tmp,id),{recursive:true});
  fs.cpSync(path.join(root,folder,'stage'),tmp,{recursive:true});
}
function costs(C,a){
  const actor=a.id,cls=a.cls,level=a.level;
  const turn={kind:'turn'},other=actor==='hero'?'ally':'hero';
  const options={
    rogue:[{kind:'uncanny-dodge',attackHit:true,visible:true,damage:9},{kind:'uncanny-dodge',attackHit:true,visible:true,damage:9}],
    monk:level===4?[{kind:'slow-fall',falling:true,damage:23}]:[{kind:'stunning-strike',target:'foe',meleeWeaponHit:true,immune:false,d20:1,conSave:0},
      {kind:'stunning-strike',target:'foe',meleeWeaponHit:true,immune:false,d20:20,conSave:0}],
    bard:[{kind:'bardic-inspiration',target:other,bonusAvailable:true,hears:true,feet:60}],
    wizard:[{kind:'slot',spell:'fireball',rank:3},{kind:'slot',spell:'fireball',rank:2}],
    warlock:[{kind:'slot',spell:a.learned[0],rank:3},{kind:'slot',spell:a.learned[0],rank:3}]
  };
  if(!options[cls]||level===4&&cls!=='monk')return;
  const offers=Object.fromEntries([turn,...options[cls]].map((o,i)=>['o'+i,
    {confirmed:true,eligible:true,revision:i,actor,event:'event-'+i,turn:1,...o}]));
  const book=load('character-build/class-five/costs').open({sheet:a,offers});
  const cmd=i=>({offer:'o'+i,revision:i,request:'r'+i,actor});
  let state=book.observe(book.start(),cmd(0));
  assert.throws(()=>book.send(state,{...cmd(1),rank:1}));
  if(cls==='wizard'&&!a.prepared.includes('fireball')){
    assert.throws(()=>book.send(state,cmd(1)));return;
  }
  state=book.send(state,cmd(1));
  assert.deepEqual(book.send(state,cmd(1)),state);
  const out=state.entries.at(-1).result;
  if(cls==='bard'){
    assert.equal(out.die,8);
    assert.equal(C.shortRest(state.actor).resources['bardic-inspiration'],C.profile(a).resourceLimits['bardic-inspiration'].max);
  }
  if(cls==='monk'&&level===4)assert.equal(out.damage,3);
  if(cls==='monk'&&level===5){
    assert.equal(out.stunnedUntil.turn,2);assert.equal(out.remaining,a.resources.ki-1);
    const saved=book.send(state,cmd(2)).entries.at(-1).result;
    assert.equal(saved.remaining,a.resources.ki-2);assert.equal(saved.stunnedUntil,null);
  }
  if(cls==='rogue')assert.equal(out.damage,4);
  if(['wizard','warlock'].includes(cls))assert.equal(state.actor.slots[2],a.slots[2]-1);
  if(['wizard','warlock','rogue'].includes(cls))assert.throws(()=>book.send(state,cmd(2)));
  const {text,head}=book.checkpoint(state);
  assert.deepEqual(book.restore(text,head),state);
}
function check(){
  const {Characters:C}=load('game-runtime'),H=C.house43,K=H.creator,G=C.growth;
  const {keyOf}=load('character-build/validate');
  const {rows,evaluate}=load('character-build/engine').create([load('character-build/classes/index')]);
  const approved=[...new Set(rows.filter(r=>r.route!=='held').map(r=>r.source.digest))];
  const core=rows.filter(r=>r.parent&&r.route!=='held'&&!['tarocchi','pugilist'].includes(r.parent)&&r.id!=='mastermind');
  assert.equal(core.length,25);
  assert(core.every(r=>r.data.levels.includes(5)&&r.data.heldLevels.includes(6)&&r.data.houseAwardLimit===3));
  assert(rows.filter(r=>r.route==='held').every(r=>!r.data.levels.length));
  if(process.argv[2]==='peer'){
    const prior=JSON.parse(fs.readFileSync(path.join(root,folder,'coverage.json')));
    for(const r of core){
      const line=prior.find(x=>x.id===r.id),actor=line.actor==='hero'?'ally':'hero';
      const parent=rows.find(q=>q.id===r.parent),d=K.defaults(r.parent);
      if(r.data.entry===1)d.picks['class-subclass']=[r.id];
      let a=K.actor(K.adjust(d),actor);
      for(const level of [2,3,4,5]){
        const req=level===r.data.entry?{'growth-subclass':[r.id]}:
          level===4?{'growth-asi-one':['con'],'growth-asi-two':['con']}:{};
        const picks=H.level(a,level,req).picks;
        if(level>3){
          const acquisition='peer-'+level;
          const ctx={actor,seat:actor,level,sheet:a,approved:[...new Set([r.source.digest,parent.source.digest])],
            acquisition,spent:[],pin:r.revision,award:{verified:true,id:acquisition,actor,level,kind:'level',source:'fixture'}};
          const offer=evaluate(keyOf(parent),ctx,picks);
          assert(offer.eligible,r.id+' '+offer.reasons);
          const grant=offer.grants.find(t=>t.effect.type==='level').effect;
          assert.equal(grant.subclass,r.id);
          assert.equal(grant.maxHp,line.levels[level-4].hp);
          assert.deepEqual(offer.grants.find(t=>t.effect.type==='training').effect.inactive,line.levels[level-4].inactive);
        }
        a=G.apply(a,{level,picks});
      }
    }
    console.log('Opposite seat parent-row grants and HP agree on all 25 changed paths.');
    return;
  }
  const proof=[];
  for(const [i,r] of core.entries()){
    const cls=r.parent,id=r.id,actor=i%2?'ally':'hero';
    if(process.argv[2]==='costs'){
      if(!['assassin','college-of-lore','way-of-the-open-hand','school-of-evocation','fiend'].includes(id))continue;
    }else if(process.argv[2]&&cls!==process.argv[2])continue;
    const d=K.defaults(cls),pathKey='growth-subclass';
    if(r.data.entry===1)d.picks['class-subclass']=[id];
    let a=K.actor(K.adjust(d),actor);
    for(const n of [2,3]){
      const picks=H.level(a,n,r.data.entry===n?{[pathKey]:[id]}:{}).picks;
      a=G.apply(a,{level:n,picks});
    }
    assert.equal(a.subclass,id);
    const prior=C.profile(a),spent=Object.keys(a.resources).find(k=>a.resources[k]>0);
    if(spent)a.resources[spent]--;
    if(cls==='fighter')a.wind=a.surge=0;
    const slot=a.slots.findIndex(n=>n>0);
    if(slot>=0)a.slots[slot]--;
    a.hp--;a.hitDice--;
    const line={cls,id,actor,levels:[]};
    for(const level of [4,5]){
      const acquisition='advance-'+level,award={id:acquisition,actor,level,kind:'level',source:'fixture',verified:true};
      const ctx={actor,seat:actor,sheet:a,approved,level,pin:r.revision,spent:[],acquisition,award};
      const req=level===4?{'growth-asi-one':['con'],'growth-asi-two':['con']}:{};
      if(level===4&&cls==='ranger')req['growth-spell-replace']=[a.learned[0]];
      if(level===5&&cls==='wizard'){
        req['growth-spell-book']=['fireball','counterspell'];
        req['growth-spell-prepared']=['fireball'];
      }
      const picks=H.level(a,level,req).picks;
      const run=(changes={},values=picks)=>evaluate(keyOf(r),{...ctx,...changes},values);
      if(!i){
        assert(!run({award:{...award,source:'house'}}).eligible);
        assert(!run({spent:[acquisition]}).eligible);
        assert(!run({seat:actor==='hero'?'ally':'hero'}).eligible);
        assert(!run({}, {...picks,extra:['free']}).eligible);
        if(level===4)assert(!run({level:5}).eligible);
      }
      const result=run();
      assert(result.eligible,id+' '+level+' '+result.reasons);
      const grants=Object.fromEntries(result.grants.map(g=>[g.effect.type,g.effect]));
      const before=a;
      a=G.apply(a,{level,picks});
      const p=C.profile(JSON.parse(JSON.stringify(a)));
      assert.equal(a.scores.con,prior.mods.con*2+10+(before.scores.con%2)+2);
      assert.equal(p.maxHp,prior.maxHp+3+(level-3)*(1+p.hitDie/2+p.mods.con+(id==='draconic-bloodline'?1:0)));
      assert.equal(grants.level.maxHp,p.maxHp);
      assert.equal(grants.level.proficiency,level===4?2:3);
      assert.equal(a.hp,p.maxHp-1);assert.equal(a.hitDice,level-1);
      if(spent)assert.equal(a.resources[spent],p.resourceLimits[spent].max-1);
      if(cls==='fighter')assert.equal(a.wind+a.surge,0);
      if(slot>=0){
        const expected=cls==='warlock'?level===4?[0,2,0]:[0,0,2]:
          cls==='fighter'?[3,0,0]:['paladin','ranger'].includes(cls)?level===4?[3,0,0]:[4,2,0]:level===4?[4,3,0]:[4,3,2];
        assert.deepEqual(p.maxSlots,expected);
        assert.equal(a.slots.reduce((s,n)=>s+n),expected.reduce((s,n)=>s+n)-1);
        assert.deepEqual(grants.casting.nextPrepared,a.nextPrepared);
        if(cls==='wizard')assert.equal(a.learned.length,10+(level-3)*2);
        if(cls==='warlock')assert.equal(picks['growth-invocations'].length,level-2);
        if(cls==='paladin')assert.equal(p.resourceLimits['lay-on-hands'].max,5*level);
        if(cls==='ranger'&&level===4)assert(!a.learned.includes(before.learned[0]));
      }
      if(cls==='monk')assert.equal(p.resourceLimits.ki.max,level);
      if(cls==='sorcerer')assert.equal(p.resourceLimits['sorcery-points'].max,level);
      if(process.argv[2]==='costs')costs(C,a);
      if(level===5){
        assert.equal(p.features.includes('extra-attack'),['barbarian','fighter','paladin','monk','ranger'].includes(cls));
        if(cls==='monk'){assert.equal(p.speed,prior.speed);assert.equal(p.attacks.find(w=>w.id==='unarmed').die,6)}
        if(cls==='barbarian')assert.equal(p.speed,prior.speed+2);
        if(cls==='rogue'){assert(grants.training.inactive.includes('uncanny-dodge'));assert.equal(p.sneakDice,3);assert(p.features.includes('uncanny-dodge'))}
        if(cls==='bard')assert.equal(p.resourceLimits['bardic-inspiration'].reset,'short-rest');
        if(['cleric','druid','paladin'].includes(cls))assert.equal(a.alwaysPrepared.length,before.alwaysPrepared.length+2);
        assert.throws(()=>G.options(a,6));
        if(['wizard','cleric','druid','paladin'].includes(cls)){
          const rested=C.longRest(a);
          assert.deepEqual(rested.prepared,a.nextPrepared);
          if(cls==='wizard'){
            assert(!a.prepared.includes('fireball'));assert(rested.prepared.includes('fireball'));
            if(process.argv[2]==='costs')costs(C,rested);
          }
        }
      }
      line.levels.push({level,hp:p.maxHp,choices:Object.keys(picks),slots:p.maxSlots,grants:grants.training.features,
        inactive:grants.training.inactive,resources:p.resourceLimits,prepared:a.prepared.length,next:a.nextPrepared.length});
    }
    proof.push(line);
  }
  if(process.argv[2]==='costs'){
    const file=path.join(root,folder,'coverage.json');
    const prior=JSON.parse(fs.readFileSync(file));
    for(const line of proof)prior[prior.findIndex(q=>q.id===line.id)]=line;
    fs.writeFileSync(file,JSON.stringify(prior,null,2)+'\n');
    console.log('Paid slot, pact cap, pending preparation, reaction, inspiration, ki and replay checks passed.');
  }
  if(!process.argv[2])fs.writeFileSync(path.join(root,folder,'coverage.json'),JSON.stringify(proof,null,2)+'\n');
  console.log('Staged ordinary paths with two advances each:',proof.length);
}
try{setup();check()}finally{fs.rmSync(tmp,{force:true,recursive:true})}
