'use strict';
// The characters, orders, approach and every turn are real session choices.
// Fix the dice *expectations*, never the roller. The guardian saves at −5,
// Sage's DC is 13, and only a focused defeat restores INT (+3) HP.
const {isDeepStrictEqual:same}=require('node:util');
const {session}=require('./session.cjs');
const {Characters}=require('../../campaign/game-runtime.cjs');
const K=Characters.house43.creator;
const focus='exp-soul-reaper',power='exp-soul-harvest';
const scenarios=[
 {seat:'hero',seed:5,revision:23,hp:6,enemy:16,face:6,dice:[10,1],sides:12},
 {seat:'ally',seed:11,revision:19,hp:4,enemy:28,face:19,dice:[7,4],sides:8}
];
const lethal={seat:'ally',seed:5,revision:27,hp:5,enemy:5,face:6,dice:[6,7],sides:12};
const cast=a=>a.target?.mode===power&&a.target.cost===2&&a.target.target==='guardian';
const end=a=>a.label==='End Turn';
const concentrate=a=>a.target?.discipline===focus;
function setup(spec,steps,partnerFocus=true){
 const {seed,seat}=spec;
 const mystic=K.adjust({...K.defaults('mystic'),origin:'Elf',picks:{
   'mystic-order':['faceless'],'mystic-disciplines':[focus]}});
 const draft=seat==='hero'?K.party(mystic,{...mystic,name:'Testa'}):
   K.party(K.adjust({...K.defaults('paladin'),origin:'Elf'}),mystic);
 const f=session(seed,null,draft);
 steps.push('Follow and take the five confirmed routes to the guardian');
 f.choose(a=>a.op==='follow');
 for(const room of ['Portico','Foyer','Main hall','Upper hall','Third-floor landing'])f.go(room);
 const first=f.state;
 steps.push('Focus Soul Reaper, cast Soul Harvest for 2 psi, end turn');
 f.choose(concentrate);f.choose(cast);f.choose(end);
 if(seat==='hero'){
   if(partnerFocus){steps.push('Partner focuses Soul Reaper');f.choose(concentrate)}
   steps.push('Partner casts for 2 psi');
   f.choose(cast);
 }
 steps.push('Partner ends turn');
 f.choose(end);
 return {f,first};
}
function arithmetic(spec){
 const total=spec.face-5,saved=total>=13,rolled=spec.dice[0]+spec.dice[1];
 const loss=saved?Math.floor(rolled/2):rolled;
 return {total,saved,rolled,loss,left:Math.max(0,spec.enemy-loss)};
}
function expected(spec,focused=true){
 const {seat,face,sides,hp,dice}=spec,{left,total,saved,rolled,loss}=arithmetic(spec);
 const health=!left&&focused?Math.min(9,hp+3):hp;
 return {actor:seat,hp:health,psi:0,enemy:left,action:false,focus:focused?focus:null,
   peerUnchanged:true,synced:true,prone:!left,dead:!left,
   rolls:[['guardian','cha',20,face],...dice.map(n=>[seat,'damage',sides,n])],
   save:'CHA '+total+' vs DC 13 '+(saved?'saved':'failed')+' · '+rolled+' → '+loss+' necrotic',
   costs:[[seat,2,2,0]],pending:false};
}
function outcome(f,before){
 const p=f.state,b=p.fight.board,k=before.actor,other=k==='hero'?'ally':'hero';
 const active=b.units[k],a=p.sheets[k],enemy=b.units.guardian;
 const effects=f.dm.verifiedEffects(f.read().state).events.filter(r=>
   r.revision>before.revision&&['mystic.spend','mystic.refund'].includes(r.cause));
 return {actor:p.actor,hp:a.hp,psi:a.resources.psi,enemy:enemy.hp,action:active.action,
   focus:p.members[k].psychicFocus??null,peerUnchanged:same(before.sheets[other],p.sheets[other]),
   synced:active.hp===a.hp&&active.resources.psi===a.resources.psi&&p.fight.hp[0]===enemy.hp,
   prone:enemy.prone,dead:enemy.dead,
   rolls:b.rolls.slice(before.fight.board.rolls.length).map(r=>[r.actorId,r.kind,r.sides,r.value]),
   save:b.log.find(line=>line.includes('Soul Harvest · CHA '))?.split('Soul Harvest · ')[1]??null,
   costs:effects.map(({target,data})=>[target,data.amount,data.before,data.after]),pending:!!p.pending};
}
function request(f,match){
 const action=f.offers().find(match);
 if(!action)throw Error('Missing required offer at decision '+f.state.revision);
 return {op:'choose',stamp:f.read().stamp,choice:action.id,routine:0};
}
function refused(f,command){
 const before=f.raw;
 try{f.commit(command);return false}
 catch(error){
   if(error.message!=='Offline record unavailable.')throw error;
   return before===f.raw;
 }
}
function cancelled(f){
 const start=f.state;
 f.commit(request(f,cast));
 const pending=f.state;
 const confirm=request(f,a=>a.op==='confirm');
 f.commit(request(f,a=>a.op==='cancel'));
 const restored=before=>same(before.sheets,start.sheets)&&same(before.fight,start.fight)&&before.dice===start.dice;
 return {preview:!!pending.pending,uncharged:restored(pending),cancelled:!f.state.pending&&restored(f.state),
   staleRefused:refused(f,confirm),offered:f.offers().some(cast)};
}
function resolve(f,spec,focused,check){
 const before=f.state;
 check('eligible',{actor:spec.seat,hp:spec.hp,psi:2,enemy:spec.enemy,maxHp:9,focus:focused?focus:null,
   revision:spec.revision,prices:[1,2]},()=>{
   const k=before.actor,a=before.sheets[k];
   return {actor:k,hp:a.hp,psi:a.resources.psi,enemy:before.fight.hp[0],maxHp:before.fight.board.units[k].maxHp,
     focus:before.members[k].psychicFocus??null,revision:before.revision,
     prices:f.offers().filter(a=>a.target?.mode===power).map(a=>a.target.cost)};
 });
 const result=expected(spec,focused);
 f.commit(request(f,cast));
 const confirm=request(f,a=>a.op==='confirm');
 f.commit(confirm);
 check('cast',result,()=>outcome(f,before));
 check('repeat',{staleRefused:true,retryUnchanged:true},()=>{
   const first=f.raw;
   const staleRefused=refused(f,confirm);
   // Same operation is an idempotent retry. A new tap with the same expired
   // decision must fail even when the stored command still exists.
   f.phone.commit(JSON.parse(first).data.queue.at(-1).q);
   return {staleRefused,retryUnchanged:first===f.raw};
 });
 check('restore',{...result,identical:true},()=>{
   const cold=session(spec.seed,f.raw);
   return {...outcome(cold,before),identical:same(cold.read().cp,f.read().cp)};
 });
}
function runSession(spec,cases,starts,partnerFocus=true){
 const id='soul-'+spec.seat+(partnerFocus?'':'-unfocused');
 const steps=['Start synthetic party for '+spec.seat+' with seed '+spec.seed];
 let branch=id;
 function record(key,expected,observed,cause,meta){
   const passed=!cause&&same(expected,observed);
   cases.push({id:branch+'-'+key,layer:'session',seed:spec.seed,status:passed?'passed':'failed',
     expected,observed,steps:[...steps,key],...meta,...(!passed?{cause:cause||'Unexpected '+key+' result'}:{})});
 }
 function check(key,want,read,meta){
   try{record(key,want,read(),null,meta)}
   catch(error){record(key,want,null,error.message,meta)}
 }
 try{
   const {f,first}=setup(spec,steps,partnerFocus);
   if(partnerFocus){
     starts.push({spec,raw:f.raw,steps:[...steps],result:expected(spec)});
     check('cancel',{preview:true,uncharged:true,cancelled:true,staleRefused:true,offered:true},
       ()=>cancelled(session(spec.seed,f.raw)));
     require('./soul-variants.cjs').generate(f,first,spec,
       (key,want,read)=>check(key,want,read,{generated:true,boundary:'tactical'}));
   }
   steps.push('Choose 2 psi Soul Harvest on the guardian and confirm');
   if(partnerFocus)resolve(f,spec,true,check);
   else f.choose(cast);
   if(spec.seat==='hero'){
     branch=partnerFocus?'soul-defeat':'soul-defeat-unfocused';
     steps.push('End turn, then finish the guardian with the wounded partner');
     f.choose(end);
     resolve(f,{...lethal,revision:partnerFocus?27:25},partnerFocus,check);
   }
 }catch(error){record('journey',{completed:true},{completed:false},error.message)}
}
async function run({dir,controls=false}={}){
 const starts=[],cases=[];
 for(const spec of scenarios)runSession(spec,cases,starts);
 runSession(scenarios[0],cases,starts,false);
 if(controls===true&&starts.length){
   try{await require('./soul-controls.cjs').exercise({dir,cases,starts})}
   catch(error){
     cases.push({id:'soul-browser',layer:'controls',status:'failed',
       steps:['Assemble the client, open the offline browser and close it after both widths'],
       expected:{completed:true},observed:{completed:false},cause:error.message.split('\n')[0].slice(0,150)});
   }
 }
 return {id:'soul',cases};
}
module.exports={run};
