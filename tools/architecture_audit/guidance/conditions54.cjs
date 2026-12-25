'use strict';
// Generate legal histories to expose controls that require adjacency, prior
// spending, a wounded party, a hand of cards or a specific reaction window.
const A=require('node:assert/strict'),fs=require('node:fs'),{fixture}=require('../code/journey54.cjs');
const C=require('../../../campaign/game-runtime.cjs').Characters,K=C.house43.creator;
const dir='private/architecture-audit/5.4/ui/',dm=require('../../../campaign/dm-house43.cjs').open(),cold=require('../../../campaign/dm-house43.cjs').open();
const left=new Set(Object.values(require('../../../'+dir+'remaining.json').groups).slice(1).flat());
const aliases={'card-force':'force-a-card',surge:'action-surge','cards-discard':'discard-card','card-discard':'discard-card'};
const key=a=>a.target?.action??a.op;
const id=a=>a.target?.id==='create-or-destroy-water'?a.target.id:a.target?.method==='ritual'?'ritual-'+a.target.id:aliases[key(a)]||a.target?.spell||a.target?.mode||a.target?.id||key(a);
if(process.env.WOUND)for(const r of require('../../../'+dir+'conditions-pugilist.json').runs)left.delete(r.id);
const runs=[],errors=[],states=[],seen=new Set();
function snap(st,actor){
 const s=st.play,k=actor??s.actor,a=s.sheets[k],f=s.fight;
 return {k,cards:a.cards&&{force:a.cards.force,hand:a.cards.hand},hp:Object.values(s.sheets).map(a=>a.hp),slots:a.slots,res:a.resources,surge:a.surge,used:f?.used,bonus:f?.bonus,time:s.clock,at:s.members[k].position};
}
function choose(st,a){
 const head=dm.head(st),opts=dm.view(st).actions;
 A(opts.some(v=>v.id===a.id),'missing projected control '+a.label);
 let next=dm.choose(st,{head,id:a.id}),confirm;
 if(next.play.pending){
   const yes=dm.scene(next).actions.find(a=>a.op==='confirm');A(yes);
   confirm=dm.view(next).actions.find(v=>v.id===yes.id).label;
   next=dm.choose(next,{head:dm.head(next),id:yes.id});
 }
 A(!next.play.pending);const after=dm.head(next);A.notEqual(after,head);
 A.deepEqual(cold.restore(JSON.parse(JSON.stringify(next)),after),next);
 A.throws(()=>dm.choose(next,{head,id:a.id}));A.equal(dm.head(st),head);
 return {next,entry:{id:id(a),choice:a.id,label:a.label,head,after,confirm,before:snap(st),result:snap(next,st.play.actor)}};
}
function probe(st,tag){
 const s=st.play,f=s.fight,k=s.actor,cls=s.sheets[k].cls,opts=dm.scene(st).actions;
 const tags=[...new Set(opts.map(id))];states.push({tag,cls,head:dm.head(st),tags,...snap(st),foes:f?.origins});
 for(const a of opts){
   const code=id(a);if(!left.has(code)||seen.has(code))continue;
   seen.add(code);
   try{
     const {entry}=choose(st,a);
     runs.push({...entry,cls,tag});
   }catch(e){errors.push({tag,cls,code,error:e.message.slice(0,140),line:e.stack.split('\n')[1]?.slice(-110)})}
 }
 return opts;
}
function test(cls,partner){
 const wound=process.env.WOUND==='1';
 const f=fixture({partyBuild:K.party(K.defaults(cls),K.defaults(process.env.HEALER||partner))},dm);f.train();
 probe(f.state,'trained');
 if(process.env.CARDS&&cls==='tarocchi'){
   let state=f.state;
   const pick=(kind,n=0)=>{const opts=dm.scene(state).actions.filter(a=>a.target?.id===kind);A(opts.length,kind);state=choose(state,opts.at(n)).next};
   pick('cards-force-menu');pick('cards-rank',10);pick('cards-force',-1);pick('cards-select');
   probe(state,'charged-card');
   pick('cards-cancel');
   const used=dm.scene(state).actions.find(a=>a.target==='mine-den-patrol-charge');A(used);
   state=choose(state,used).next;
   probe(state,'card-battle');
   return;
 }
 f.reach('mine-den-patrol-charge');
 let state=f.state;
 for(let i=0;i<9&&state.play.fight;i++){
   const s=state.play,g=s.fight,k=s.actor,opts=probe(state,cls+'-'+i);
   const dist=p=>Math.min(...g.origins.filter(Boolean).map(q=>Math.max(Math.abs(q[1]-p[1]),Math.abs(q[2]-p[2]))));
   const moves=opts.filter(a=>key(a)==='move').sort((a,b)=>dist(a.target.key)-dist(b.target.key));
   const by=k=>opts.find(a=>key(a)===k);
   const move=moves[0]&&dist(moves[0].target.key)<dist(s.members[k].position)?moves[0]:null;
   if(cls==='tarocchi'&&by('card-search')&&!seen.has('force-a-card')){
     const menu=choose(state,by('card-search')).next;
     const rank=dm.scene(menu).actions.find(a=>key(a)==='card-rank');A(rank);
     const named=choose(menu,rank).next;
     probe(named,'selected-rank');
   }
   const a=process.env.FREE_HAND&&i===0&&cls==='warlock'&&opts.find(a=>id(a)==='ready-dagger')||process.env.VULNERABLE&&s.fight.round<=1&&(by('end')||by('decline'))||wound&&s.fight.round<=1&&(by('end')||by('decline'))||by('rage')||by('card-draw')||move||by('strike')||by('strike-unarmed')||by('dodge')||by('end')||by('decline')||opts[0];
   if(!a)break;
   state=choose(state,a).next;
   if(i>(wound||process.env.VULNERABLE?7:3)&&state.play.fight?.round>1&&state.play.actor==='hero') {probe(state,cls+'-return');break}
 }
}
const pairs={warlock:'cleric',sorcerer:'cleric',bard:'wizard',druid:'paladin',cleric:'mystic',paladin:'cleric',mystic:'fighter',pugilist:'cleric',barbarian:'bard',fighter:'paladin',monk:'mystic',tarocchi:'wizard',ranger:'druid',rogue:'warlock'};
for(const cls of process.argv.slice(2)){
 try{test(cls,pairs[cls])}catch(e){errors.push({cls,error:e.message.slice(0,180),line:e.stack.split('\n')[1]})}
 fs.writeFileSync(dir+'conditions-'+process.argv.slice(2).join('-')+'.json',JSON.stringify({states,runs,errors},null,1));console.log(cls,runs.map(r=>r.id),errors.slice(-1));
}
