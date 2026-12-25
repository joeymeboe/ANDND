'use strict';
// Public N133 square fixture with actual board offers and pending client projection.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {compileFunction}=require('node:vm'),{createRequire}=require('node:module');
const root=path.resolve(__dirname,'..');
const {Characters:C,CreatorCasting43:casting,Tactics}=require('../campaign/game-runtime.cjs');
const K=C.house43.creator,E=require('../campaign/dm-house-events43.cjs');
const preview=require('../campaign/session-spell-preview.cjs');
const file=require.resolve('../campaign/session-desktop40.cjs'),src=fs.readFileSync(file,'utf8');
const focus=compileFunction(src.slice(src.indexOf('function boardFocus('),src.indexOf('// Preference changes'))+'return boardFocus;',['require','Tactics'])(createRequire(file),Tactics);
const at=src.indexOf('    if(growth&&v.pending){'),to=src.indexOf('    if(growth&&v.actions.some',at);
assert(at>0&&to>at);
const project=compileFunction(src.slice(at,to),
 ['state','result','require','boardFocus','growth','prior','v','active']);
const doc=structuredClone(require(path.join(root,'campaign/square.json'))),play='e'.repeat(32);
const floor=doc.floors[0];
floor.rows=['....','....','....'];floor.scale={x:[4,192,20],y:[3,144,15],tolerance:1};
floor.links[1].from=[3,2];floor.links[1].via=[4,2];
doc.start={hero:[0,1],ally:[0,0]};
doc.encounter.template='animated-armor';
function bind(at){
  doc.encounter.at=at;
const file=path.join(root,'campaign/dm-house-board43.cjs'),real=createRequire(file),mod={exports:{}};
compileFunction(fs.readFileSync(file,'utf8'),['require','module'],{filename:file})(
  id=>id==='./house-board-data.cjs'?{map:()=>doc}:real(id),mod);

  return mod.exports.bind({hp:33,immune:['psychic','poison'],resist:[]});
}
const menu=(B,s)=>{
  const rows=[];
  B.options(s,(op,key,label,verb)=>rows.push({op,key,label,verb,id:'choice'+rows.length}));
  return rows;
};
function character(cls,id,name,equipment){
  const d=K.defaults(cls);d.name=name;
  d.picks['class-cantrips'].splice(0,2,id,'true-strike');
  if(d.picks['gear-guard'])d.picks['gear-guard']=['none'];
  if(equipment==='shield')d.picks['gear-guard']=['wood-shield'];
  if(equipment==='empty')Object.assign(d.picks,K.rollFunds(cls,()=>4),{'gear-mode':['funds'],'gear-buy-1':['dagger']});
  return K.adjust(d);
}
function start(cls,id,seed,allySpell=id,equipment){
  const draft=K.party(character(cls,id,'Red',equipment),character(cls,allySpell,'Blue',equipment));
  const s=E.start({inventory:{entry:'lab'}},{play,seed,partyBuild:draft});
  for(const [i,k] of ['hero','ally'].entries()){
    s.members[k].position=[1,0,i];s.members[k].light={kind:'test',until:1200};
    const a=s.sheets[k];assert.equal(a.level,1);assert(!s.ending&&!s.awards.members[k].queue.length);
    assert(a.cantrips.includes(k==='ally'?allySpell:id));
  }
  return s;
}
function quote(s,raw,expect,overflow=false){
  const p={...s,pending:raw},before=structuredClone(p);
  const view={actor:s.actor,text:'Status',actions:preview.present(p,[
    {id:'yes',op:'confirm',verb:'confirm',label:'Confirm · '+raw.label},
    {id:'back',op:'cancel',verb:'cancel',label:'Cancel'}])};
  project({play:p},view,createRequire(file),focus,true,false,{pending:true},true);
  assert.deepEqual(p,before);
  const [yes,back]=view.actions;
  assert.deepEqual([yes.id,back.id],['yes','back']);
  assert.equal(back.label,expect?'Keep True Strike':'Cancel');
  assert(yes.label.startsWith(expect?'Replace True Strike · Cast ':'Confirm · '),yes.label);
  assert(Buffer.byteLength(yes.label)<=192);
  if(overflow)assert(view.text.includes(raw.label)&&view.text.includes('Hit chance unknown'));
  else assert(yes.label.includes(raw.label));
}
const rows=[];
for(const [id,target] of [['booming-blade',[1,2]],['green-flame-blade',[1,2]],['infestation',[2,1]],['mind-sliver',[2,1]]]){
 const B=bind(target),init=start('wizard',id,11);
 init.actor='hero';init.fight={place:'lab',id:'armor',party:['hero','ally'],hp:[33]};
 B.create(init,init.fight,[]);B.advance(init,null,[]);
 if(init.fight.board.pending?.kind==='tie')B.advance(init,{kind:'tie',target:'hero'},[]);
 for(const wait of [0,1]){
   const s=structuredClone(init),b=s.fight.board,k=s.actor,u=b.units[k];
   assert(u.profile.prepared.includes('true-strike'));
   casting.markFocus(u,'true-strike',[b.units.guardian],b.round+wait);
   const raw=menu(B,s).find(o=>o.key.aim?.action===id);
   assert(raw,id);
   const expected=!wait&&id.endsWith('-blade');
   quote(s,raw,expected);
   if(expected){
     // Exercise only the projection with a long label. Never submit the modified offer.
     const label=raw.label+' · '+'É'.repeat(Math.floor((178-Buffer.byteLength(raw.label))/2));
     quote(s,{...raw,label},true,true);
   }
   B.advance(s,raw.key,[]);
   assert.equal(s.fight.board.units[k].focus==='true-strike',!expected,id+' '+wait);
   rows.push([id,wait,expected]);
 }
}
console.log('PASS focus warnings and multibyte overflow',rows);
// Read each actual offered target and quoted hand before paying for it.
// The helper is shared with the five existing deterministic hand examples.
const {board,hands,m}=require('./classes-board-fixture.cjs');
const projectBoard=require('../campaign/dm-house-board43.cjs').project;
let checked=0;
for(const [seed,card,op,name,aim,n,pile] of hands()){
 const c=board('tarocchi',5,'poker',seed,'fighter',m,false,['heroism','thunderwave'].includes(name)?name:null);
 for(const id of ['draw','ready-'+card,op])c.act('card-'+id);
 const fight={party:c.s.members,board:c.b},s={actor:'hero',sheets:c.s.actors,fight},offers=[];
 projectBoard(fight,c.s.actors,c.map,c.T,(o,key,label,verb)=>{
   if(key.aim?.action===name)offers.push({op:o,key,label,verb});
 });
 assert(offers.length,op);
 const before=structuredClone(s);
 for(const raw of offers){
   const [choice]=preview.present(s,[raw]);
   const pending={...s,pending:raw};
   const view={actor:s.actor,text:'',actions:preview.present(pending,[
     {id:'yes',op:'confirm',verb:'confirm',label:'Confirm · '+raw.label},
     {id:'back',op:'cancel',verb:'cancel',label:'Cancel'}])};
   project({play:pending},view,createRequire(file),focus,true,false,{pending:true},true);
   assert.equal(view.actions[0].label,'Confirm · '+choice.label);
   assert(Buffer.byteLength(view.actions[0].label)<=192);
   const visible=choice.label+' '+view.text;
   assert(visible.includes(n===5?'Discard hand':op==='full-house'?'Discard three':'Discard '+n),visible);
   if(op==='straight'){
     assert.match(visible,/First save at disadvantage/);
     assert.match(visible,/15 ft cube/);
     const mismatched={...raw,label:raw.label.replace(/ to [0-9]+,[0-9]+/,' to 99,99')};
     assert.equal(preview.present(s,[mismatched])[0].label,mismatched.label);
   }
   checked++;
 }
 assert.deepEqual(s,before);
 c.act(name,aim);
 assert.equal(c.b.units.hero.cards.discard.length,n);
 assert.equal(c.b.units.hero.cards.poker.length,pile);
}
console.log('PASS projected card quotes, actual payment and stale point refusal',checked);
