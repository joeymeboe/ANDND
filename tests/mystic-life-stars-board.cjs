const campaign=name=>require('../campaign/'+name+'.cjs'),dm=campaign('dm-house43').open(),engine=campaign('offline/sync/engine').bind(dm,'1'.repeat(64)),width=390,play='c'.repeat(32),assert=require('assert'),dining=true,library=true,combat=true,journal={commit(){},create(){}};
 const K=campaign('game-runtime').Characters.house43.creator;
 const elf=cls=>K.adjust({...K.defaults(cls),origin:'Elf'});
 const draft=K.party(K.adjust({...elf('mystic'),picks:{'mystic-bonus':['exp-mastery-of-stars'],'mystic-order':['faceless'],'mystic-disciplines':['exp-mastery-of-life-and-death']}}),elf('paladin'));
 const seed=1;
 const input=(n,q)=>({play,width,operation:n.toString(16).padStart(32,'0'),...q});
 let cp=engine.entry(null,input(0,{op:'new',draft,seed})).next;
 journal.create(play,cp.snapshot);
 function choose(match,index=0){
   const {view,stamp}=engine.inspect(cp);
   const choice=view.actions.filter(match)[index]?.id;
   assert(choice,'Missing fixture offer');
   const q=input(cp.revision+1,{op:'choose',choice,stamp,...(dining?{routine:0}:{})});
   cp=engine.entry(cp,q).next;
   journal.commit(play,cp.revision-1,q.operation,cp.snapshot);
 }
 if(dining){
   const rooms=campaign('dm-house-sources43').sources().rules.rooms;
   if(library)choose(a=>a.verb==='follow');
   for(const name of ['Portico','Foyer','Main hall',library?'Upper hall':'Dining room','Third-floor landing']){
     const id=dm.scene(engine.inspect(cp).state).actions.find(a=>a.verb==='go'&&rooms[a.destination].name===name).id;
     choose(a=>a.id===id);choose(a=>a.verb==='confirm');
   }
}
const s0=engine.inspect(cp).state.play,armor=campaign('combat-space').read().x.profiles.profiles.armor,board=campaign('dm-house-board43').bind(armor);
for(const mode of ['exp-energy-drain','exp-astral-mote']){
 const s=structuredClone(s0);let cmd;board.options(s,(_,c)=>{if(c.mode===mode&&c.cost===2)cmd=c});
 assert(cmd,mode);board.advance(s,cmd,[]);assert.equal(s.sheets.hero.resources.psi,2);
}
const high=structuredClone(s0),C=campaign('game-runtime').Characters;
for(let level=2;level<=5;level++){
 const a=high.sheets.hero;
 high.sheets.hero=C.growth.apply(a,{level,picks:C.house43.level(a,level).picks},{level:level-1,queue:[{level,cause:'fixture',actor:'hero'}]});
}
delete high.fight.board;high.spatial=2;high.dice--;
board.create(high,high.fight);
for(const mode of ['exp-energy-drain','exp-astral-mote','exp-moonlight','exp-vitality-transfer','exp-energy-burst-positive','exp-energy-burst-negative','exp-solar-flare']){
 const s=structuredClone(high);let cmd;board.options(s,(_,c)=>{if(c.mode===mode)cmd=c});
 assert(cmd,mode);board.advance(s,cmd,[]);assert.equal(s.sheets.hero.resources.psi,27-cmd.cost);
}
