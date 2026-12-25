'use strict';
// Additional ordinal checks where the staged reader needs an encounter or
// a specific prerequisite supplied without the other available conditions.
const assert=require('node:assert/strict');
const {AreaPlay:P,AreaStore:V,Square:S}=require('../../campaign/game-runtime.cjs');
const {digest}=require('../../campaign/rules-expansion/record.cjs');
const {compile}=require('../../campaign/production-source/placement.cjs');
const {signature:tag}=require('../../campaign/production-source/connection-obligations.cjs');
const {load}=require('../../campaign/production-source/outcome-ledger.cjs');
const eq=assert.deepEqual;

module.exports=function verify({a,staged,read,create,row,stats,slots,expected}){
 const source=read('production-source/intro.json');
 const review=JSON.parse(source),defs=JSON.parse(read('production-source/introductory-review.json'));
 const placement=compile({source:read('stage7/interior/outcome.json'),staged,review,
   manifest:JSON.parse(read('production-maps/intro.json'))},JSON.parse(read('production-maps/landmarks.json')),
   '68061f65e1511289e778294969f107cef10eca5248a64634a606b43e8b0a4c2f');
 const {catalog}=placement;
 const ledger=load({staged,review:source});
 Object.assign(stats,{eventProbes:0,eventMisses:0,termHolds:0,termMatches:0,boards:0,omissions:0,events:0,ends:0,discards:0});
 // The independent placement contract verifies completeness, never
 // activation. Seven procedures additionally have a live rehearsal check
 // in the regional verifier. Ten only have external condition attestations.
 for(const c of review.cases){
   const handle=placement.owner('cases',c.place,c.id);
   const ref=catalog.rows.find(q=>q.handle===handle);
   const inspect=supplied=>placement.examine({scope:catalog.scope,owner:ref.owner,handle,supplied});
   const gates=c.all.map(key=>tag([catalog.scope,'condition',handle,key]));
   eq(gates,ref.gates);
   eq(inspect(gates),{complete:true,activation:false});
   for(const pass of c.check?[true,false]:[true]){
     const p=row('condition',[c.id,pass]);
     eq(p.terms,c.all);eq(p.threshold,c.check);eq(p.at,c.place);
     eq(p.method,defs.actions.find(x=>x.id===c.id).method);
     eq(p.gain,pass?c.fact:null);
     if(pass)eq(ref.facts,[tag([catalog.scope,'fact',p.gain])]);
     if(c.check){
       const q=row('verdict',['intro-'+c.id,0,0,pass]);
       eq(q.dc,p.threshold.dc);
       eq(q.branch.type,pass?'discovery':'unspecified');
     }
     stats.termMatches++;
   }
   for(const j of gates.keys()){
     eq(inspect(gates.filter((_,i)=>i!==j)),{complete:false,activation:false});
     eq(row('missing-condition',[c.id,j]).action,'deny');
     if(c.check)eq(row('missing-term',['intro-'+c.id,0,0,j]).action,'deny');
     stats.termHolds++;
   }
   assert.throws(()=>inspect([...gates,'foreign']));
 }
 const archive=read('stage7/interior/consequence.json');
 eq(digest(archive),'cd5476f68aacf1fbc47e63b4807fabf470d91eaeb1b5a70789786e0d99dc35bf');
 const tapes=JSON.parse(archive).map(t=>t.snapshot.board);
 const first=result=>tapes.find(t=>t.outcome===result);
 const trial=a.encounter.victoryFact,gate=a.routes.find(r=>r.needs?.length);
 const at=e=>e.at??a.people.find(p=>p.id===e.person).at;
 const event=f=>a.events.find(t=>t.fact===f);
 function stage(seed){
   let s=create(seed),board=null;
   const slot=()=>({area:a,play:s,board,draft:''});
   function use(verb,id=null,preserve=false){
     const x=id?{verb,id}:{verb};
     if(verb!=='group')assert(P.options(a,s).some(o=>o.verb===verb&&(o.id??null)===id));
     const cmd=P.request(a,s,x);
     const prior=s;
     s=P.step(a,s,cmd,board);
     if(preserve){
       slots.push({slot:prior,board,head:tag([prior,board]),c:cmd});
       expected.push(tag([s,P.options(a,s),P.view(a,s)]));stats.reader++;
     }
   }
   function reach(dest){
     const from=s.at.hero;
     const paths=new Map([[from,[]]]);
     for(const [node,path] of paths){
       for(const r of a.routes){
         if(!r.needs?.every(f=>s.known.hero.includes(f))&&r.needs?.length)continue;
         const to=r.from===node?r.to:r.to===node&&r.back?r.from:null;
         if(to&&!paths.has(to))paths.set(to,[...path,r.id]);
       }
     }
     assert(paths.has(dest));
     for(const id of paths.get(dest))use('go',id);
     eq(s.at.hero,dest);
   }
   function fight(tape){
     reach(a.encounter.at);eq(s.at.hero,s.at.ally);
     const map=a.encounter.map;
     board=S.create(map,s.seed,'wizard');
     for(const intent of tape.history){
       const next=S.step(map,board,intent);
       s=V.advanceBoard(slot(),next).play;board=next;
     }
     eq(board,tape);V.inspect(slot(),true);
     const key=tape.outcome==='victory'?'win':tape.outcome==='withdrawal'?'withdraw':'loss';
     const p=row('encounter',key);eq(p.at,s.at.hero);eq(s.cleared,p.credit);eq(V.readerLocked(slot()),p.locked);
     if(p.locked)eq(ledger.open(slot(),tag(slot())).phase,'defeat');
     if(key==='withdraw')assert(P.options(a,s).some(o=>o.verb==='go'));
     stats.boards++;
     return s.known.hero.includes(trial);
   }
   function learn(f){
     if(s.known.hero.includes(f))return true;
     if(f===trial)return fight(first('victory'));
     const e=event(f);
     if(!e||!(e.needs||[]).every(learn))return false;
     if(at(e)===gate.to&&!learn(gate.needs[0]))return false;
     reach(at(e));
     use(e.on,e.person||e.id);
     if(e.on==='check')use('confirm');
     return s.known.hero.includes(f);
   }
   function verify(e,missing){
     const deps=e.needs||[];
     if(!deps.every((f,j)=>j===missing||learn(f)))return false;
     if(at(e)===gate.to&&!learn(gate.needs[0]))return false;
     reach(at(e));
     V.inspect(slot(),true);
     if(missing!==null){
       eq(deps.map(f=>s.known.hero.includes(f)),deps.map((_,j)=>j!==missing));
       const p=row('missing-event',[e.id,missing]);
       eq(p.exceptAt,missing);eq(p.requires,deps);eq(p.at,s.at.hero);
       const before=tag(slot());
       assert(!P.options(a,s).some(o=>o.id===e.id));
       assert.throws(()=>P.step(a,s,P.request(a,s,{verb:e.on,id:e.id}),board));
       eq(tag(slot()),before);stats.omissions++;return true;
     }
     if(e.on==='finish'){
       const p=row('terminal',e.id);eq(s.at.hero,p.at);eq(p.requires,deps);
       const before=s;
       use('finish',e.id,true);use('cancel',null,true);
       eq(row('cancel-stop',e.id),'unchanged');
       for(const f of ['owners','known','ending','tick','random','attempts','pending','at'])eq(before[f],s[f]);
       stats.discards++;
       use('finish',e.id,true);use('confirm',null,true);
       eq(s.ending,e.id);
       const result=ledger.open(slot(),tag(slot()));
       eq(result.phase,'closed');
       slots.push({slot:s,board,head:tag([s,board]),closed:true,c:slots.at(-1).c});
       expected.push(tag([s,result.receipt]));stats.reader++;stats.ends++;
     }else{
       const p=row('local-event',e.id);eq(p.fact,e.fact);eq(p.kind,e.on);eq(p.at,s.at.hero);
       assert(!s.known.hero.includes(e.fact));
       use(e.on,e.person||e.id,true);
       assert(s.known.hero.includes(e.fact)&&!s.known.ally.includes(e.fact));
       stats.events++;
     }
     return true;
   }
   use('group');
   return {fight,verify};
 }
 for(const v of ['defeat','withdrawal'])stage(first(v).startSeed).fight(first(v));
 for(const e of a.events.filter(e=>e.on!=='check')){
   const critical=(e.needs||[]).some(n=>n===trial||event(n)?.needs?.includes(trial));
   for(const omit of [null,...(e.needs||[]).keys()]){
     let done=false;
     for(let i=0;!done&&i<(critical?1:2048);i++){
       done=stage(critical?first('victory').startSeed:i).verify(e,omit);
       stats.eventProbes++;if(!done)stats.eventMisses++;
     }
     assert(done);
   }
 }
 eq(stats.ends,3);eq(stats.omissions,10);eq(stats.events,16);
};
