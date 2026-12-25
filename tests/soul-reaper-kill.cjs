const campaign=name=>require('../campaign/'+name+'.cjs'),dm=campaign('dm-house43').open(),engine=campaign('offline/sync/engine').bind(dm,'1'.repeat(64)),width=390,play='c'.repeat(32),assert=require('assert'),dining=true,library=true,combat=true,journal={commit(){},create(){}};
 const K=campaign('game-runtime').Characters.house43.creator;
 const elf=cls=>K.adjust({...K.defaults(cls),origin:'Elf'});
 const draft=K.party(K.adjust({...elf('mystic'),picks:{'mystic-order':['faceless'],'mystic-disciplines':['exp-soul-reaper']}}),elf('paladin'));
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
for(const [focus,hp,missing] of [[true,1,6],[true,1,1],[false,1,6],[true,33,6]]){
 const s=structuredClone(s0),f=s.fight,b=f.board,a=b.units.hero;
 if(focus)a.psychicFocus=s.members.hero.psychicFocus='exp-soul-reaper';
 a.hp=s.sheets.hero.hp=a.maxHp-missing;
 b.units.guardian.hp=f.hp[0]=hp;
 let cmd;board.options(s,(_,c)=>{if(c.mode==='exp-soul-harvest'&&c.cost===2)cmd=c});
 board.advance(s,cmd,[]);
 assert.equal(s.sheets.hero.hp,a.maxHp-missing+(focus&&hp===1?Math.min(missing,a.profile.mods.int):0));
}
console.log('PASS');
