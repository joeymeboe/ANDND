// Synthetic player choices only. The campaign test uses the installed edition
// in a scratch journal and reports aggregate outcomes without scene contents.
'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {Characters:C,DMRules:R,Area:A,AreaPlay:P,Square:S}=require('../campaign/game-runtime.cjs');
const K=C.creator;
const manual=n=>({method:'manual',base:Object.fromEntries(C.abilities.map(k=>[k,n])),rolls:[]});
const qualify=(d,change)=>K.adjust({...d,...change});
const fixture={format:1,campaign:'harbor',area:'dock',revision:1,rules:'5e-2014',title:'Harbor',
  startLevel:1,entry:'jetty',places:[{id:'jetty',name:'Jetty',text:'Two sails.'}],
  clock:null,people:[],items:[],routes:[],facts:[{id:'clue',text:'A gull.',knows:[]}],
  events:[{on:'check',skill:'Perception',id:'listen',at:'jetty',dc:12,label:'Listen',fact:'clue'}]};
const area=(classes=Object.keys(K.classes))=>A.read(A.pack({...fixture,heroes:{creator:1,classes,packs:[]}}));
const map={...require('../campaign/square.json'),startLevel:1};
const wire=(hero,ally)=>K.party(K.defaults(hero),{...K.defaults(ally),name:'Etta'});

test('catalog witnesses carry actual proficiencies, choices, scores and resources through both roster slots',()=>{
  const a=area(),groups=new Set(),options=new Set(),index=new Map();
  let count=0;
  function verify(d,option){
    for(const id of ['hero','ally']){
      const other={...K.defaults('fighter'),name:'Sam'};
      const partyBuild=id==='hero'?K.party(d,other):K.party(other,d);
      const s=P.create(a,{seed:2,play:'tester',partyBuild});
      const actor=P.character(a,id,s),sheet=C.profile(actor),dm=R.fromCharacter(C,actor);
      assert.deepEqual(actor,K.actor(d,id));
      assert.deepEqual(sheet.trained,[...K.training(d.background),...d.skills]);
      assert.deepEqual(sheet.languages.slice(0,2),['Common',d.language]);
      assert.deepEqual(actor.prepared,d.prepared);
      assert.equal(sheet.kit,d.kit);
      for(const skill of sheet.trained){
        const ability=C.skillAbilities[skill],modifier=sheet.mods[ability]+(d.expertise.includes(skill)?4:2);
        assert.equal(sheet.skills[skill],modifier);
        assert.equal(R.preview(dm,{kind:'skill',ability,skill,dc:12}).modifier,modifier);
      }
      if(d.cls==='rogue')assert.equal(R.preview(dm,{kind:'ability',tool:'thieves',ability:'dex',dc:14}).modifier,
        sheet.mods.dex+(d.expertise.includes('thieves')?4:2));
      count++;
    }
    // The same public draft was built as both actors. One representative
    // suffices for a value shared between several backgrounds.
    for(const id of [d.cls+'/background/'+d.background,option]){
      if(!index.has(id))index.set(id,d);
    }
  }
  for(const cls of Object.keys(K.classes)){
    const d=K.defaults(cls);
    for(const background of Object.keys(K.options(d).backgrounds)){
      const base=qualify(d,{background}),o=K.options(base);
      groups.add(cls+'/'+background);
      for(const [key,dict] of [['kit','kits'],['language','languages'],['prepared','spells'],['skills','skills']]){
        for(const v of Object.keys(o[dict])){
          const x=qualify(base,{[key]:Array.isArray(base[key])?[v,...base[key]]:v});
          assert.equal(Array.isArray(x[key])?x[key][0]:x[key],v);
          const id=cls+'/'+key+'/'+v;
          verify(x,id);
          options.add(id);
          if(key==='skills'&&cls==='rogue'){
            for(const e of Object.keys(K.options(x).expertise)){
              const y=qualify(x,{expertise:[e,...x.expertise]});
              assert.equal(y.expertise[0],e);
              const stamp=cls+'/expertise/'+e;
              verify(y,stamp);
              options.add(stamp);
            }
          }
        }
      }
    }
  }
  assert.equal(groups.size,21);
  if(process.argv.includes('--index'))fs.writeFileSync(path.join(__dirname,'../evidence/production/01/options41.json'),
    JSON.stringify(Object.fromEntries(index),null,2)+'\n');
  console.log('PASS',groups.size,'class/background pairs,',options.size,'class-specific field values,',count,'actor checks.');
});

test('abilities affect HP, prepared count, movement and finesse, including low-score builds',()=>{
  const hero=(cls,n)=>qualify(K.defaults(cls),{ability:manual(n)});
  const fighter=K.actor(hero('fighter',3)),wizard=K.actor(hero('wizard',3));
  assert.deepEqual([fighter.hp,C.profile(fighter).speed,wizard.hp,wizard.prepared.length],[7,4,3,1]);
  const high=K.actor(hero('wizard',18));
  assert.equal(high.prepared.length,5);
  const d=hero('rogue',3);
  d.ability.base.str=18;
  const p=C.profile(K.actor(d));
  assert.deepEqual([p.attack,p.damage,p.ac,p.maxHp],[6,4,8,5]);
  const r=K.actor(d);
  r.scores.str=20;assert.throws(()=>C.validate(r));
  for(const cls of ['fighter','wizard']){
    const original=C.defaults(cls);
    const converted=K.actor(K.fromDraft(original));
    assert.equal(converted.level,1);
    assert.deepEqual(converted.skills,original.skills);
    assert.equal(converted.inventory.some(x=>x.type==='wand'),false);
  }
  const src=K.defaults('wizard');
  const changed=qualify(src,{background:'Acolyte'});
  assert(!changed.skills.includes('Insight')&&changed.skills.includes('Investigation'));
  assert(src.skills.includes('Insight'));
});

test('separate identities and permissions, invalid edits refused before a new save',()=>{
  const a=area(),limited=area(['fighter','wizard']);
  const d=wire('rogue','wizard'),clone=structuredClone;
  assert(!P.canBuild(limited,d));
  assert(!P.canBuild(a,C.defaults('fighter')));
  assert.throws(()=>K.party(K.defaults('wizard'),{...K.defaults('wizard'),name:'Sam'}));
  assert.throws(()=>K.party(K.defaults('fighter'),{...K.defaults('wizard'),name:'ROWAN'}));
  for(const breakIt of [
    q=>q.hp=200, q=>q.ally.hp=200,q=>q.ally.cls='pugilist',q=>q.ally.ally={},
    q=>q.ally.prepared[1]='unknown',q=>q.ally.skills[0]='Perception',q=>q.name='<x>',
    q=>q.ability.base.dex=16,q=>q.background='toString',q=>q.language='All',
    q=>q.expertise=['Arcana','thieves'],q=>q.expertise=['Stealth','Stealth'],
    q=>q.kit='wand',q=>q.origin='__proto__',q=>q.creator=2
  ]){
    const bad=clone(d);breakIt(bad);
    assert.equal(P.canBuild(a,bad),false);
    assert.throws(()=>S.create(map,1,'rogue',bad));
  }
  d.expertise=['Perception','thieves'];
  let s=P.create(a,{seed:3,play:'demo',partyBuild:d});
  const send=action=>s=P.step(a,s,P.request(a,s,action));
  send({verb:'check',id:'listen'});send({verb:'confirm'});
  assert.equal(s.rolls[0].add,5);
  assert.deepEqual(P.character(a,'hero',s),K.actor({...K.defaults('rogue'),expertise:d.expertise}));
});

test('legacy and 0.41 parties share a journal and preserve both characters on cold reads',()=>{
  const desktop=require('../campaign/session-desktop40.cjs');
  const openDM=require('../campaign/dm-session40.cjs').open;
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-drafts41-'));
  const launch=()=>desktop.open(dir,openDM(),null,[{dm:openDM({creator:true})}]);
  let api;
  try{
    api=launch();
    const checks=[];
    function enter(draft){
      const play=(checks.length+1).toString(16).padStart(32,'0');
      const view=api.handle({op:'new',play,width:320,draft});
      const choice=view.actions.find(x=>x.verb==='switch')?.id;
      assert(choice);
      const result=api.handle({op:'choose',play,width:320,choice,stamp:view.stamp,operation:play});
      assert.equal(result.actor,'ally');
      if(draft.creator){
        assert.equal(result.name,draft.ally.name);
        assert.equal(result.role,draft.ally.cls);
        assert.deepEqual(result.sheet.scores,K.actor(draft.ally,'ally').scores);
      }
      checks.push({play,stamp:result.stamp});
    }
    enter(C.defaults('wizard'));
    for(const lead of Object.keys(K.classes))for(const ally of Object.keys(K.classes)){
      if(lead==='wizard'&&ally===lead)continue;
      const d=wire(lead,ally);
      d.ally=qualify(d.ally,{ability:K.rollAbilities(()=>4)});
      const actors=K.members(d);
      const board=S.create(map,14,lead,d);
      for(const id of ['hero','ally'])assert.deepEqual(board.actors[id],{...actors[id],potions:0,dead:false});
      enter(d);
    }
    assert.equal(checks.length,9);
    const bad=wire('fighter','rogue');bad.ally.slots=[4,0,0];
    assert.throws(()=>api.handle({op:'new',play:'f'.repeat(32),width:320,draft:bad}));
    assert.equal(api.bookmarks().length,9);
    api.close();api=launch();
    for(const {play,stamp} of checks)assert.equal(api.handle({op:'resume',play,width:390}).stamp,stamp);
  }finally{api?.close();fs.rmSync(dir,{recursive:true,force:true})}
});
