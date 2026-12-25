// Observe the public writer boundary in this disposable Node process. Do
// not copy the implementation or alter any input to the normal verifier.
'use strict';
const {Area:A,Square:S,AreaStore:V,DMTactics:T}=require('../campaign/game-runtime.cjs');
const {check,digest}=require('../campaign/rules-expansion/record.cjs');
const {battle,survivor,fresh,a,dm}=require('./production-dm-session40.cjs');
const tag=x=>digest(A.canonical(x));
const saved=V.advanceBoard,propose=T.propose;
const trace=[];
let map,writers=new Set(),receipts=0,steps=0,refused=0;
function deny(fn){try{fn()}catch{refused++;return}throw Error('accepted')}
try{
  const current=tag(a);
  T.propose=function(doc,...args){map=doc;return propose(doc,...args)};
  V.advanceBoard=function(input,next,evidence){
    const old=tag(input.board),area=input.area;
    check(current===tag(area)&&Object.isFrozen(area.encounter.map));
    writers.add(area.encounter.map);
    const result=saved(input,next,evidence);
    if(evidence){
      receipts++;
      if(receipts===1){
        const edited=structuredClone(evidence);edited.receipt.draws++;
        deny(()=>saved(input,next,edited));
        const forged=structuredClone(next);forged.revision++;
        deny(()=>saved(input,forged,evidence));
      }
    }else steps++;
    check(tag(input.board)===old);
    trace.push(tag([old,tag(input.play),next,evidence??null,tag(result.play)]));
    return result;
  };
  const t=fresh();
  t.pick('group');t.travel(a.encounter.at);t.pick('encounter');
  const site=t.s,act=(s,verb)=>dm.choose(s,{head:dm.head(s),id:dm.scene(s).actions.find(o=>o.verb===verb).id});
  const walking=act(site,'tactic'),stopped=act(walking,'stop'),continued=act(walking,'continue');
  check(dm.head(continued)!==dm.head(stopped));
  for(const s of [stopped,continued,walking,stopped]){
    const cold=require('../campaign/dm-session40.cjs').open();
    check(tag(cold.restore(structuredClone(s),dm.head(s)))===tag(s));
    S.validate(a.encounter.map,s.battle.board);
    const clone=structuredClone(s);
    clone.battle.board.history[0].kind='invalid';
    deny(()=>cold.restore(clone,tag(clone)));
  }
  survivor();
  for(const mode of ['withdraw','defeat','victory'])battle(mode);
  const hash=tag(trace);
  console.log('writer digest',hash,'receipts',receipts,'other steps',steps,'refused',refused,'distinct maps',!writers.has(map));
  check(receipts===330&&steps===280&&refused===6&&!writers.has(map));
  check(hash==='324ffbbf92c9355ddb99bf9d59f9c293b85c84da09b0550070300e9cde873768');
} catch(e){
  console.error('FAIL',String(e.stack).match(/(verification40|session40).cjs:\d+/g)?.slice(0,5));
  process.exitCode=1;
} finally{V.advanceBoard=saved;T.propose=propose}
