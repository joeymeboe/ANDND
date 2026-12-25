// Compare the existing reviewed edition with the actor, rest UI and Bell Lane
// writer. No player history is read. Use only synthetic, in-memory saves.
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),a=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const files='renderer navigation spell-data spell-practice dm-rules player-content characters area party-ledger party combat wolf-rules wolf-duel tactics-map tactics explore bell-save bell-quest character-ui';
const client=new vm.Script(files.split(' ').map(n=>read('game/'+n+'.js')).join('\n;\n')+
  '\n;({C:Characters,Q:BellQuest,S:BellSave,E:Explore,P:Party,U:CharacterUI,Pack:PlayerContent})');
let state,contents;
const ui={TextEncoder,game:{steps:[]},Bell:{get state(){return state}},icon:()=>'',button:()=>'',el:()=>null,
  panel(name,title,subtitle,body){ui.paused=name;contents=body}};
const {C,Q,S,E,P,U,Pack}=client.runInNewContext(ui);
const pack=Pack.read(read('private/player-content/Pugilist-3.5.json'));
const draft=C.defaults(pack.id,pack);
function open(actor){
  state=E.upgrade(P.upgrade(P.attach(Q.create(null,null,87),actor)));
  S.validate(state);
  U.open();
}
for(const [index,scores] of C.options(pack.id,draft.background,pack).scores.entries()){
  const actor=C.create({...draft,scores});
  open(actor);
  const gains=C.study.improvements[index];
  const base={str:16,dex:14,con:15,int:9,wis:13,cha:11};
  for(const key of new Set(gains)){
    const before=base[key],after=before+gains.filter(k=>key===k).length;
    const sign=n=>n>=0?'+'+n:'−'+Math.abs(n),mod=x=>Math.floor((x-10)/2);
    const label=key.toUpperCase()+' '+before+' → '+after+' · Modifier '+sign(mod(before))+
      (mod(before)===mod(after)?' unchanged':' → '+sign(mod(after)));
    a(contents.includes(label),'Ability change missing from sheet');
  }
}
const actor=C.create(draft);
for(const sheet of [actor,C.levelUp(actor)]){
  const half=Math.floor(C.profile(sheet).maxHp/2);
  for(const lost of [-1,0,1,5]){
    const before={...sheet,hp:half-lost,fatigue:3,deep:1,moxie:0,bloodied:0},saved=JSON.stringify(before);
    let rolls=0;
    const after=C.shortRest(before,{dice:3},sides=>{a.equal(sides,8);rolls++;return 8});
    a.equal(rolls,lost>0?1:0);
    a.equal(after.hitDice,sheet.hitDice-rolls);
    a.equal(after.hp,half);
    a.equal(after.fatigue,4);
    a.equal(after.bloodied,1);
    a.equal(after.moxie,sheet.moxie);
    a.equal(JSON.stringify(before),saved);
  }
}
function preview(condition,kind,expected){
  open({...actor,tempHp:3,moxie:0,bloodied:0,...condition});
  const stored=JSON.stringify(state);
  a(contents.includes('Speed 15 ft'));
  U.handle('rest');U.handle(kind);
  for(const label of expected)a(contents.includes(label),'Missing rest consequence');
  a(contents.includes('Bloodied · Spent → Ready'));
  const body=contents;
  U.handle('cancelRest');a.equal(ui.paused,'camp');
  a.equal(JSON.stringify(state),stored);
  U.handle(kind);a.equal(contents,body);
  const plan=P.restPlan(state,kind).roster[0].after;
  const next=Q.step(state,{kind,run:state.run,revision:state.revision,options:{}});
  const restored=S.validate(JSON.parse(JSON.stringify(next)));
  a.equal(JSON.stringify(restored.actors.hero),JSON.stringify(plan));
  a.equal(JSON.stringify(state),stored);
  return restored;
}
const short=preview({fatigue:3,deep:1},'shortRest',['38 / 38 → 19 / 19 HP','Exhaustion · 3 → 4','Dig Deep ends']);
a(!short.camp.healing);
const long=preview({fatigue:4,deep:0,hp:17},'longRest',['17 / 19 → 38 / 38 HP','Exhaustion · 4 → 3','Temporary HP · 3 → 0']);
a.equal(long.actors.hero.hp,38);
preview({fatigue:2,deep:0},'longRest',['Speed · 15 → 30 ft']);
console.log('PASS 21 improvement previews, 8 expiry and Hit Dice boundaries, 3 rest previews, cancel, commit and reopen.');
