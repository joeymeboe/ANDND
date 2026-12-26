'use strict';
// A paid board state and its real offers, with a disposable identity for
// the room boundary. Do not bypass the actual board's receipt or owner.
const A=require('node:assert/strict'),path=require('node:path');
const api=name=>require(path.resolve('campaign/'+name+'.cjs'));
const G=api('unified-combat').ActionEconomy;
const {DMLink:L}=api('game-runtime');
module.exports=function otherTurn(s,b,T,grid){
 const party=s.members,actor='hero',revision=3;
 const core={actor,revision,sheets:s.actors,members:{hero:{status:'alive'}},fight:{party,board:b}};
 const choices=[];
 api('dm-house-board43').project(core.fight,s.actors,grid,T,(op,key,label,verb)=>{
  choices.push({op,key,label,verb,id:L.digest([op,key])});
 });
 const end=choices.find(r=>r.key?.aim?.action==='end').id;
 const turn=G.otherTurn(core,{actor},choices);
 A.equal(turn.actor,actor);A.equal(turn.end,end);A.equal(turn.economy.granted,1);
 for(const key of ['paused','outcome','pending','aiming','rollPrompt'])
  A.equal(G.otherTurn(core,{actor,[key]:true},choices),null,key);
 A.equal(G.otherTurn(core,{actor:'ally'},choices),null);
 A.equal(G.otherTurn(core,{actor},choices.filter(c=>c.id!==end)),null);
 A.equal(G.otherTurn(core,{actor},[...choices,...choices]),null);
 for(const blocked of [{active:'ally'},{pending:{kind:'reaction'}},{result:'won'}])
  A.equal(G.otherTurn({...core,fight:{party,board:{...b,...blocked}}},{actor},choices),null);
 const state={play:core},head=()=>L.digest([revision,actor]);
 const world=api('room-house43').open({...api('dm-house43').open(),head,
  boardTurn:input=>{A.equal(input,state);return G.otherTurn(input.play,{actor},choices)}});
 const room={actor,head:head(),chart:{revision}},view={actor,encounter:true,revision,
  actions:choices.map(({id,label,verb})=>({id,label,verb}))};
 const original=structuredClone(room);
 const check=(over={},stamp={})=>{
  const result={...view,...over};world.quoteTurn(state,{...room,...stamp},result);
  A.deepEqual(room,original);
  return result.turn;
 };
 A.deepEqual(check(),{revision,...turn});
 const refusals=[{actor:'ally'},{revision:2},{pending:true},{rollPrompt:true},{paused:true},
  {aiming:true},{outcome:true},{encounter:false},{actions:view.actions.filter(c=>c.id!==end)}];
 for(const q of refusals)A.equal(check(q),undefined);
 for(const q of [{actor:'ally'},{head:'bad'},{chart:{revision:4}}])A.equal(check({},q),undefined);
 A.deepEqual(Object.keys(check().economy),['v','action','bonus','attacks','granted']);
 console.log(JSON.stringify({paid:true,authority:11,projection:12,chartUnchanged:true}));
};
