// Load exactly the public pack contract, no saved campaigns or desktop services.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const files=['renderer','navigation','spell-data','spell-practice','player-content','characters','combat',
 'wolf-rules','wolf-duel','party','tactics-map','tactics','bell-save','bell-quest','area'];
const src=files.map(n=>fs.readFileSync(path.join(__dirname,'../game/'+n+'.js'),'utf8')).join('\n;\n');
const {P,C,T,B,Q,Party,SP}=vm.runInNewContext(src+'\n;({P:PlayerContent,C:Characters,T:Tactics,B:BellSave,Q:BellQuest,Party,SP:SpellPractice})',{TextEncoder});
const raw=fs.readFileSync(path.join(__dirname,'../examples/lantern-player.json'),'utf8');
const pack=P.read(raw),copy=o=>JSON.parse(JSON.stringify(o));
for(const change of [p=>p.revision=0,p=>p.options[0].page=0,p=>p.options.push(p.options[0]),p=>p.options[0].name='<bad>',
 p=>p.options[4].parent='courier',p=>p.options[0].traits[0].stat='unknown',p=>p.options[0].traits[0].script='unsupported',
 p=>p.options.at(-1).die=12,p=>p.options.at(-1).level=4,p=>p.options.at(-1).range=123,p=>p.options[5].skills=['Insight','Insight']]){
 const v=copy(pack);change(v);assert.throws(()=>P.read(JSON.stringify(v)));
}
assert.throws(()=>P.read(raw.replace('"id": "lantern"','"id":"other","id":"lantern"')));
assert.throws(()=>P.read(' '.repeat(65537)));
assert.equal(P.select(pack,'wizard',{subrace:'reedhill',subclass:'lens'}),undefined);
console.log('PASS rejected malformed, unsupported, duplicate and oversized content. Missing parent hides dependent options.');
const choices=Object.fromEntries(pack.options.map(o=>[o.kind,o.id]));
const wiz=P.select(pack,'wizard',{...choices,class:'keeper'});
const draft={...C.defaults(),custom:wiz,skills:['Investigation','History']};
const w=C.create(draft),p=C.profile(w),id=p.bonusSpell.id;
assert.equal(p.className,'Lantern Keeper');
assert.deepEqual([p.maxHp,p.ac,p.spellAttack,p.speed,p.skills.Stealth,p.skills.Insight],[37,14,7,7,5,5]);
assert.equal(C.equip(w,'wand').inventory.at(-1).name,'Rain Mantle');
assert.equal(C.profile(C.equip(w,'wand')).spellAttack,8);
assert.equal(C.profile(C.levelUp(w)).ac,15);
assert.throws(()=>C.create({...draft,cls:'fighter'}));
assert.throws(()=>C.create({...draft,custom:{...wiz,options:[...wiz.options,wiz.options[0]]}}));
assert.throws(()=>C.create({...draft,skills:['Insight','History']}));
assert.equal(C.profile(C.create(C.defaults())).bonusSpell,undefined);
assert.equal(SP.get(id),undefined);
assert.equal(SP.results(SP.initial(),SP.clean(),p.prepared,p).filter(s=>s.id===id).length,1);
pack.revision=2;wiz.options[0].name='New Name';
assert.equal(w.custom.revision,1);assert.equal(C.profile(w).className,'Lantern Keeper');
console.log('PASS eight categories, normal builds unchanged, character-bound definitions survive kit and level changes.');
const f=C.create({...C.defaults('fighter'),custom:P.select(pack,'fighter',choices)});
assert.equal(C.profile(f).bonusSpell,undefined);assert.equal(C.profile(f).className,'Dawn Marshal');
assert.equal(C.levelUp(f,'str').hp-f.hp,12);
function opening(actor){
 for(let seed=45;seed<3200;seed++){
   const s=Party.upgrade(Party.attach(Q.create({story:1},null,seed),actor));
   const b=T.create(s,'gate');
   if(!b.pending&&b.active==='hero')return s;
 }
 throw Error('Expected one starting hero');
}
const bytes=new Map(),storage={getItem:k=>bytes.get(k)??null,setItem:(k,v)=>bytes.set(k,v)};
let frame=B.save(storage,null,opening(w));
function send(kind,fields={}){
 const s=frame.state,r={kind,run:s.run,revision:s.revision,encounter:s.encounter,id:s.run+':'+s.revision,...fields};
 const next=Q.step(s,r);
 assert.equal(Q.step(next,r),next);
 B.save(storage,frame,next);frame=B.load(storage);assert.deepEqual(copy(frame.state),copy(next));
}
send('choice');send('engage',{map:'gate'});
const aim={action:id,target:'wolf',slot:1};
const act=(kind,aim)=>send('tactic',{actorId:'hero',intent:{kind,aim}});
assert.throws(()=>act('act',{...aim,slot:0}));
act('aim',aim);
assert.equal(frame.state.actors.hero.slots[0],4);
act('confirm');
assert.equal(frame.state.book.counts[id],1);assert.equal(frame.state.actors.hero.slots[0],3);
assert.equal(frame.state.battle.units.hero.action,false);
assert.throws(()=>act('act',aim));
const recovered=C.longRest(frame.state.actors.hero);
assert.equal(recovered.slots[0],4);assert.equal(C.profile(recovered).bonusSpell.id,id);
assert.equal(C.levelUp(recovered).custom.revision,1);
const wounded={...f,hp:2},b=T.create(opening(wounded),'gate');
const healed=T.step(b,'hero',{kind:'act',aim:{action:'wind'}});
const u=healed.units.hero;
assert.equal(u.hp,2+healed.rolls.at(-1).value+5+2);
assert.equal(u.wind,0);assert.equal(u.bonus,false);
assert.equal(C.shortRest({...f,hp:u.hp,wind:0}).wind,1);
console.log('PASS custom spell preview, slot cost, duplicate rejection, combat save, rest and advancement. Fighter gains exactly +2 on Second Wind and recharges.');
