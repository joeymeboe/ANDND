'use strict';
// #56. Public harness, disposable adventurers. Reuse the pinned map QA
// itinerary, never the fixture writer, a deployed reader or a saved run.
const A=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const hash=bytes=>require('node:crypto').createHash('sha256').update(bytes).digest('hex');
const campaign=n=>require('../campaign/'+n+'.cjs');
const root=path.resolve(__dirname,'../private/campaigns/production-source/house');
function pinned(name,pin){
 const file=path.join(root,name);
 A.equal(fs.realpathSync(file),file);
 const text=fs.readFileSync(file,'utf8');A.equal(hash(text),pin);return text;
}
function bedroom(){
 pinned('checks43.cjs','a6997721d57a57bb4f87f9b7ee6f9291b05ae6c96a25ecd436c6cf09236e5372');
 const f=require(path.join(root,'checks43.cjs'));
 const route=pinned('visits43.cjs','222964eb10f0ca6779845ebc26f63347d1c060d067b2c2bf91273c60d8f4997e')
    .split('\n').find(l=>l.includes("record('den',a)"));
 const K=f.R.Characters.house43.creator;
 const player=seed=>{
   const a=f.player(seed,K.party(K.defaults('fighter'),K.defaults('wizard')));
   a.advance=()=>{
     const s=a.s(),who=a.d.member(s,s.play.actor),level=who.level+1;
     a.send(a.find('advance'),{advance:{level,picks:f.R.Characters.house43.level(who,level).picks}});
   };
   return a;
 };
 // Stop on the first visit before any further decisions. Use the live
 // reader for every choice, including the earned advancement.
 const cut=route.indexOf('a.visit(34,');A(cut>0);
 const a=vm.compileFunction("'use strict';"+route.slice(0,cut)+'a.go(34);return a}',['f'])({...f,player});
 A(a.find('interact','locker'));
 return a;
}
function project(a,width=390){
 const state=a.s(),room=campaign('room-house43').open(a.d);
 const h=room.present(state,{width,orbit:true},campaign('reply-limits').zeroTier);
 const v={...a.d.view(state),revision:state.play.revision,chart:h.chart};
 const frame=room.furnished(state,h,v,width,2);
 A(frame?.walk&&frame.orbit);
 const {chart}=h.chart;
 return {frame,view:v,floor:chart.floors.find(f=>f.id===chart.floor).name};
}
function bootstrap(a,generation){
 const state=a.s(),dm=a.d,{play,revision,partyBuild:draft}=state.play;
 const engine=campaign('offline/sync/engine').bind(dm,generation);
 const snapshot={play,adapter:dm.revision,draft,head:dm.head(state),state,effects:a.journal().ledger};
 const cp=engine.wrap(play,{revision,snapshot},{v:1,revision:0,values:{}});
 engine.inspect(cp);
 const {encode,slice}=campaign('offline/sync/common'),text=encode(cp);
 let raw=null;
 const phone=campaign('offline/sync/phone').open({dm,generation,store:{read:()=>raw,write:(id,old,next)=>{
   A.equal(id,play);A.equal(raw,old);raw=next;
 }}});
 for(let more=true;more;){
   const q=phone.request(play);
   more=phone.receive(q,{state:'checkpoint',...slice(text,q.offset,q.page)});
 }
 return raw;
}
function linked(a,keys){
 const {frame,view,floor}=project(a);
 const ids=keys.map(k=>a.find('interact',k).id);
 for(const id of ids)A(view.actions.some(a=>a.id===id));
 const group=frame.picks?.find(g=>g.portals.some(i=>ids.includes(frame.portals[i].choice)));
 const links=group?.portals.map(i=>frame.portals[i])||[];
 const points=frame.orbit.points,actor=points[frame.actors[0]];
 const distances=links.map(p=>Math.hypot(...[0,1].map(i=>Math.floor(actor[i])-Math.floor(points[p.point][i]))));
 A(links.every(p=>p.at===null&&p.available&&!p.disabled));
 return {floor,revision:view.revision,offers:ids.length,linked:links.filter(p=>ids.includes(p.choice)).length,
   distances:[...new Set(distances)],doors:frame.portals.filter(p=>p.at!=null).length};
}
function follows(a){
 const {actions}=campaign('dm-house-sources43').sources().rules;
 return a.offers().filter(c=>c.op==='interact'&&c.verb==='take'&&
   actions[c.target]?.needs==='locker').map(c=>c.target);
}
module.exports={bedroom,project,bootstrap,linked,follows};
if(require.main===module){
 const a=bedroom(),before=linked(a,['locker']);a.action('locker');
 const after=linked(a,follows(a));
 console.log(JSON.stringify({before,after}));
 A.equal(before.linked,1);A.equal(after.offers,8);A.equal(after.linked,8);
 A.deepEqual(after.distances,before.distances);A.equal(after.doors,before.doors);
}
