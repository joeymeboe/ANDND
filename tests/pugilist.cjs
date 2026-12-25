// Provide a reviewed private pack path. Test data stays outside the APK.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const files=['renderer','navigation','spell-data','spell-practice','dm-rules','player-content','characters',
 'combat','wolf-rules','wolf-duel','party-ledger','party','tactics-map','tactics','bell-save','bell-quest','area'];
const js=files.map(n=>fs.readFileSync(path.join(__dirname,'../game/'+n+'.js'),'utf8')).join('\n;\n');
const {P,C,T,S,Q,Party,L,Area}=vm.runInNewContext(js+'\n;({P:PlayerContent,C:Characters,T:Tactics,S:BellSave,Q:BellQuest,Party,L:PartyLedger,Area})',{TextEncoder});
const pack=P.read(fs.readFileSync(process.argv[2],'utf8')),draft=C.defaults(pack.id,pack);
const raw=Area.copy,eq=(x,y)=>assert.deepEqual(raw(x),raw(y));
const actor=C.create(draft),p=C.profile(actor);
eq([actor.hp,p.hitDie,p.ac,p.attack,p.die,p.maxMoxie,p.magical,actor.slots],[38,8,14,7,8,3,false,[0,0,0]]);
const six=C.levelUp({...actor,moxie:1,hp:28});
eq([six.hp,six.moxie,C.profile(six).maxMoxie,C.profile(six).magical],[35,2,4,true]);
eq([C.longRest(six).moxie,C.shortRest(six).moxie],[4,4]);
assert.throws(()=>C.create(C.defaults('pugilist')));
const corrupt=raw(pack);corrupt.options[0].progression[4][3]=7;
assert.throws(()=>P.read(JSON.stringify(corrupt)));
assert.throws(()=>C.validate({...actor,moxie:4}));assert.throws(()=>C.validate({...actor,wind:1}));
assert.throws(()=>C.create({...draft,cls:'fighter'}));
const spec={id:'bell',revision:1,level:5,classes:['pugilist'],capacity:2,packs:[L.pin(pack)]};
eq(L.actor(spec,draft,pack),actor);
assert.throws(()=>L.actor({...spec,packs:[]},draft,pack));
assert.throws(()=>L.actor({...spec,packs:[{...L.pin(pack),revision:36}]},draft,pack));
console.log('PASS source profile, level 5 and 6, rest, pin, denied revision and campaign, out-of-range and missing definitions.');
const init=(seed,a=actor)=>Party.upgrade(Party.attach(Q.create({story:1},null,seed),a));
const battle=(seed,a=actor)=>T.create(init(seed,a),'gate');
const heroTurn=(a=actor)=>{
 for(let seed=15;seed<3200;seed+=29){
   const b=battle(seed,a);
   if(b.active==='hero')return b;
 }
 throw Error('No eligible initiative');
};
const act=(b,action,other={})=>T.step(b,'hero',{kind:'act',aim:{action,...other}});
const attack=(b,action='strike')=>act(b,action,{target:'wolf'});
const near=b=>act(b,'move',{cell:{q:0,r:0}});
const b=heroTurn(),here=near(b);
assert(T.preview(b,{action:'strike',target:'wolf'}).reason);
assert.throws(()=>attack(here,'jab'));
assert.throws(()=>attack(here,'one-two'));
const braced=act(b,'brace'),h=braced.units.hero;
eq([h.bonus,h.moxie,h.tempHp,h.action],[false,2,braced.rolls.at(-1).value+7,true]);
assert.throws(()=>act(braced,'stick'));
assert.equal(act(b,'stick').units.hero.move,60);
assert.equal(act(b,'dig').units.hero.deep,10);
assert.equal(C.shortRest({...actor,deep:1}).fatigue,1);
const exhausted=heroTurn({...actor,moxie:0});
for(const k of ['stick','trip','brace'])assert(T.actions(exhausted).find(x=>x.id===k).reason);
const hit=attack(here);
eq([hit.units.hero.extra,hit.units.hero.action],[1,false]);
const jab=attack(hit,'jab');eq([jab.units.hero.bonus,jab.units.hero.moxie],[false,3]);
for(const move of ['grapple','shove','trip'])assert(attack(here,move).rolls.some(r=>r.kind==='athletics'));
assert(attack(hit,'clinch').rolls.some(r=>r.kind==='resist'));
const wild=attack(here,'haymaker');
assert.equal(wild.rolls.filter(r=>r.kind==='attack').length,2);
assert(!wild.rolls.some(r=>r.kind==='damage'));
assert(T.preview({...here,units:{...here.units,hero:{...here.units.hero,prone:true}}},{action:'haymaker',target:'wolf'}).reason);
const combo=act(hit,'one-two',{targets:['wolf']});
eq([combo.units.hero.moxie,combo.units.hero.bonus,combo.units.hero.follow],[2,false,null]);
const tape=combo.rolls.slice(hit.rolls.length);
const intent={kind:'act',aim:{action:'one-two',targets:['wolf']}};
eq(T.step(hit,'hero',intent,tape),combo);
assert.throws(()=>T.step(hit,'hero',intent,[{...tape[0],value:-1},...tape.slice(1)]));
let follow=false;
for(let i=1;i<900&&!follow;i+=11){
 const fight=battle(i,C.longRest(six));
 if(fight.active!=='hero')continue;
 const start=attack(near(fight)),c=act(start,'one-two',{targets:['wolf']});
 if(!c.units.hero.follow)continue;
 const end=attack(c,'floor');
 assert.equal(end.units.hero.moxie,2);assert(!end.units.hero.follow);
 assert.throws(()=>attack(end,'floor'));follow=true;
}
assert(follow);
console.log('PASS action economy, grapple and shove contests, temporary HP, movement, resistance, attack modes, follow-up and replay tampering.');
function next(s,kind,data={}){
 const cmd={kind,run:s.run,revision:s.revision,encounter:s.encounter,id:s.run+':'+s.revision,...data};
 const n=Q.step(s,cmd);
 assert.equal(Q.step(n,cmd),n);
 const disk=new Map(),storage={getItem:k=>disk.get(k)??null,setItem:(k,v)=>disk.set(k,v)};
 const body=JSON.stringify(s);disk.set(S.key+'.'+s.revision%2,JSON.stringify({body,sum:S.digest(body)}));
 S.save(storage,S.load(storage),n);
 eq(S.load(storage).state,n);
 return S.load(storage).state;
}
const step=(s,intent)=>next(s,'tactic',{actorId:T.owner(s.battle),intent});
const reply=(s,accept)=>step(s,{kind:'react',accept});
let blocked=false,bloodied=false,damage=false;
for(let seed=1;seed<1400&&(!blocked||!bloodied||!damage);seed+=17){
 const original=init(seed,{...actor,hp:20});
 if(T.create(original,'gate').active!=='wolf')continue;
 const s=next(next(original,'choice'),'engage',{map:'gate'});
 const pending=step(s,{kind:'auto'});
 if(pending.battle?.pending?.kind!=='counter')continue;
 const forged=raw(pending);forged.battle.pending.amount++;
 assert.throws(()=>S.validate(forged));
 const yes=reply(pending,true);
 assert.equal(yes.actors.hero.moxie,1);
 if(yes.battle?.pending?.kind==='return-blow'){
   blocked=true;assert.equal(yes.actors.hero.hp,20);
   const response=reply(yes,true);
   assert.equal(response.actors.hero.moxie,1);assert(response.battle.rolls.some(r=>r.kind==='attack'&&r.actorId==='hero'));
   assert.equal(reply(yes,false).actors.hero.hp,20);
 }else if(yes.actors.hero.hp<20)damage=true;
 const no=reply(pending,false);
 if(no.battle?.pending?.kind==='bloodied'){
   const accepted=reply(no,true);bloodied=true;
   eq([accepted.actors.hero.moxie,accepted.actors.hero.tempHp,accepted.actors.hero.bloodied],[3,7,0]);
   eq([reply(no,false).actors.hero.bloodied,reply(no,false).actors.hero.tempHp],[1,0]);
   const retreat=step(accepted,{kind:'act',aim:{action:'withdraw'}});
   const street=next(retreat,'ack'),rested=next(street,'shortRest');
   eq([rested.actors.hero.bloodied,rested.actors.hero.tempHp],[1,7]);
 }
}
assert(blocked&&bloodied&&damage);
console.log('PASS pending reactions survive the quest writer, full and partial reduction, optional counterstrike, threshold reaction, decline, withdrawal and recovery.');
