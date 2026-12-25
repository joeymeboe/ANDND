'use strict';
// Use only the owner's pre-existing reviewed class pack in memory.
// Failures must never print actor objects, pack fields, player documents or page text.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const {isDeepStrictEqual}=require('node:util');
const root=path.resolve(__dirname,'..'),read=(...parts)=>fs.readFileSync(path.join(root,...parts));
const sha=data=>crypto.createHash('sha256').update(data).digest('hex');
const copy=x=>JSON.parse(JSON.stringify(x));
let stage='initial';
function check(value){if(!value)throw Error('boundary')}
const eq=(a,b)=>check(isDeepStrictEqual(copy(a),copy(b)));
const refuses=f=>{try{f();return false}catch{return true}};
const denied=f=>check(refuses(f));
function release(version='0.25'){
 const html=require('./pinned-android-html.cjs')(version);
 const start=html.indexOf('const SpellData = ['),end=html.indexOf('const CharacterUI=',start);
 const area=html.indexOf('const Area=(()=>{'),after=html.indexOf('const AreaDM=',area);
 check(start>=0&&end>start&&area>end&&after>area);
 return html.slice(start,end)+'\n;'+html.slice(area,after);
}
function source(){
 return ['renderer','navigation','spell-data','spell-practice','dm-rules','player-content','characters','party-ledger','party','combat',
  'wolf-rules','wolf-duel','tactics-map','tactics','explore','bell-save','bell-quest','area']
  .map(n=>read('game',n+'.js').toString()).join('\n;\n');
}
function test(mode,js){
 stage='sandbox';
 const {C,L,P,K,Q,T}=vm.runInNewContext(js+'\n;({C:Characters,L:PartyLedger,P:Party,K:PlayerContent,Q:BellQuest,T:Tactics})',
   {window:{},hero:{},game:{steps:[]},story:0,paused:'',TextEncoder});
 const raw=read('private','player-content','Pugilist-3.5.json');
 check(sha(raw)==='7d6d83c6126c720ef2ae2f8b2732bdf8f5c939c9a96524e06748c13a052a9acc');
 const pack=K.read(raw.toString()),draft=C.defaults('pugilist',pack),actor=C.create(draft);
 const cfg={id:'bell',revision:1,level:5,classes:['pugilist'],capacity:2,packs:[L.pin(pack)]};
 stage='profile';
 eq(L.actor(cfg,draft,pack),actor);
 eq(pack.options[0].progression.slice(3,6),[[4,2,6,3],[5,3,8,3],[6,3,8,4]]);
 eq(C.options(actor.cls,actor.background,pack).skills,pack.options[0].skills.filter(s=>!C.backgrounds[actor.background].includes(s)));
 const six=C.levelUp({...actor,hp:28,moxie:1}),ready=C.longRest(six);
 eq([six.hp,six.moxie,six.hitDice,ready.hp,ready.moxie],[35,2,6,45,4]);
 for(const [a,level,cap,points] of [[actor,5,38,3],[six,6,45,4]]){
  const p=C.profile(a);
  eq([p.cls,p.level,p.hitDie,p.maxHp,p.proficiency,p.attack,p.die,p.damage,p.ac,p.strSave,p.conSave,
      p.magical,p.maxMoxie,p.counterCost,p.followCost],
     ['pugilist',level,8,cap,3,7,8,4,14,7,5,level===6,points,2,1]);
  eq([a.wind,a.surge,a.recovery,a.slots,a.prepared,a.learned],[0,0,0,[0,0,0],[],[]]);
  eq([a.inventory.map(i=>i.type),a.inventory.filter(i=>i.equipped).map(i=>i.type)],
     [['leather','pack','tools'],['leather']]);
  const spent={...a,bloodied:0,moxie:0};
  eq([C.shortRest(spent).moxie,C.longRest(spent).moxie,C.shortRest(spent).bloodied],[points,points,1]);
 }
 stage='eligibility';
 for(let level=1;level<=20;level++){
   if(level!==5)denied(()=>L.actor({...cfg,level},draft,pack));
   if(level!==5&&level!==6)denied(()=>C.validate({...actor,level,hp:1,hitDice:1}));
 }
 denied(()=>C.intro('pugilist'));denied(()=>C.levelUp(six));denied(()=>C.levelUp(actor,'str'));
 const four={...actor,level:4,hp:31,hitDice:4};
 denied(()=>C.profile(four));denied(()=>T.create({seed:15,members:['hero'],actors:{hero:four}},'gate'));
 denied(()=>C.levelUp({...actor,hp:0}));denied(()=>C.create(draft,'ally'));
 denied(()=>L.actor(cfg,{...draft,level:4},pack));denied(()=>L.actor(cfg,{...draft,level:6},pack));
 denied(()=>C.validate({...actor,moxie:4}));denied(()=>C.create({...draft,kit:'guard'}));
 denied(()=>C.create({...draft,skills:['Athletics','Athletics']}));
 denied(()=>C.create(C.defaults('pugilist')));
 for(const cls of ['wizard','fighter']){
   denied(()=>C.create({...draft,cls}));check(K.select(pack,cls,{})===undefined);
   denied(()=>L.actor({...cfg,classes:[cls]},draft,pack));
 }
 for(const mutate of [p=>p.revision++,p=>p.options.pop(),p=>p.options[1].id='other',
    p=>p.options[0].progression[4][3]++,p=>p.options[1].counterCost=0]){
   const bad=copy(pack);mutate(bad);
   denied(()=>K.read(JSON.stringify(bad)));denied(()=>C.create({...draft,custom:bad}));
 }
 eq(K.select(pack,draft.cls,{class:'pugilist',subclass:'sweet-science'}),pack);
 console.log('PASS',mode,'skills and kit, level 5→6, damage and spending retained, rest, cap, no preset grants. 18 actor levels and 19 campaign starting levels refused. No foreign build or changed pack admitted.');
 stage='direct helpers';
 const strict=mode!=='0.25';
 for(const level of [4,6]){
   const create=()=>C.create({...draft,level});
   if(strict)denied(create);else eq(create(),actor);
 }
 if(strict)eq(C.create({...draft,level:5}),actor);
 for(const choices of [{subclass:'other'},{class:'fighter'},{spell:'unsupported'}]){
   const select=()=>K.select(pack,draft.cls,choices);
   if(strict)denied(select);else eq(select(),pack);
 }
 console.log(strict?'PASS '+mode+' rejects explicit levels 4/6 and conflicting class, subclass or spell.':
  'GAP 0.25 direct helpers ignore conflicting level and pick arguments. Campaign input checks remain enforced.');
 stage='combat';
 const battle=(seed,a)=>T.create(P.upgrade(P.attach(Q.create({story:1},null,seed),a)),'gate');
 const act=(b,action,fields={})=>T.step(b,'hero',{kind:'act',aim:{action,...fields}});
 const attack=(b,action='strike')=>act(b,action,{target:'wolf'});
 const near=b=>act(b,'move',{cell:{q:0,r:0}});
 const ids=b=>T.actions(b).map(x=>x.id);
 const combo=b=>act(attack(near(b)),'one-two',{targets:['wolf']});
 let pair=null,miss=null;
 for(let seed=1;seed<1200&&(!pair||!miss);seed+=11){
   const b=battle(seed,ready);
   if(b.active!=='hero'||b.pending)continue;
   const c=combo(b);
   if(c.units.hero.follow&&!pair)pair=seed;
   if(!c.units.hero.follow&&c.units.wolf.hp>0&&!miss)miss=seed;
 }
 check(pair&&miss);
 const five=battle(pair,actor),sixth=battle(pair,ready);
 for(const [b,points] of [[five,3],[sixth,4]]){
   const start=near(b);
   for(const action of ['wind','surge','floor','jab','clinch','one-two'])denied(()=>attack(start,action));
   const one=attack(start),two=attack(one);
   eq([one.units.hero.extra,two.units.hero.extra],[1,0]);denied(()=>attack(two));
   const drive=attack(start,'haymaker');
   eq(drive.rolls.filter(r=>r.kind==='attack').length,2);
   check(!drive.rolls.some(r=>r.kind==='damage'));
   const blocked=copy(start);blocked.units.hero.prone=true;
   denied(()=>attack(blocked,'haymaker'));
   const brace=act(b,'brace');
   eq([brace.units.hero.moxie,brace.units.hero.tempHp],[points-1,brace.rolls.at(-1).value+(points===3?7:8)]);
   check(!ids(b).some(x=>['floor','wind','surge','street-smart'].includes(x)));
 }
 stage='follow-up';
 const f=combo(five),s=combo(sixth);
 eq(f.rolls,s.rolls);
 eq([f.units.hero.follow,s.units.hero.follow,f.units.hero.moxie,s.units.hero.moxie],[null,'wolf',2,3]);
 denied(()=>attack(f,'floor'));check(!ids(f).includes('floor'));
 const spent=attack(s,'floor');eq([spent.units.hero.follow,spent.units.hero.moxie],[null,2]);
 if(spent.units.wolf.hp&&spent.units.wolf.hp<s.units.wolf.hp)check(spent.units.wolf.prone);
 denied(()=>attack(spent,'floor'));denied(()=>attack(combo(battle(miss,ready)),'floor'));
 denied(()=>attack(combo(battle(pair,{...ready,moxie:1})),'floor'));
 stage='resistance';
 let hit=false,maximum=false;
 for(let seed=1;seed<100&&(!hit||!maximum);seed++){
   const b=battle(seed,actor);if(b.active!=='hero'||b.pending)continue;
   const initial=near(b),normal=attack(initial);
   const power=attack(initial,'haymaker');
   if(power.units.wolf.hp<initial.units.wolf.hp){
     const critical=power.rolls.filter(r=>r.kind==='attack').every(r=>r.value===20);
     eq(initial.units.wolf.hp-power.units.wolf.hp,critical?20:12);
     maximum=true;
   }
   const full=initial.units.wolf.hp-normal.units.wolf.hp;
   if(!full)continue;
   for(const a of [actor,ready]){
     // Existing encounters have no such wolf. Change only its physical
     // resistance in a detached tactical copy to expose the class boundary.
     const opposed=copy(near(battle(seed,a)));opposed.units.wolf.profile.resistNonmagical=true;
     const result=attack(opposed);eq(normal.rolls,result.rolls);
     eq(opposed.units.wolf.hp-result.units.wolf.hp,a.level===5?Math.floor(full/2):full);
   }
   hit=true;
 }
 check(hit&&maximum);
 console.log('PASS',mode,'level 4 profile and encounter denied. Level 5 dual strike and maximum damage mode. Matched rolls deny follow-up at 5, allow once at 6, refuse after miss or resource exhaustion. Synthetic resistance halves damage at 5 and permits full damage at 6.');
}
module.exports={test,release};
if(require.main===module)try{
 test('0.25',release());
 test('source',source());
}catch(e){
 const location=String(e.stack).match(/production-source-eligibility\.cjs:(\d+)/);
 console.error('FAIL redacted check',stage,'test line',location?.[1]||'?');process.exitCode=1;
}
