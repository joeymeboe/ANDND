'use strict';
const fs=require('node:fs'),path=require('node:path');
const {Area:A,Characters:C}=require('../../campaign/game-runtime.cjs');
const {digest,check}=require('../../campaign/rules-expansion/record.cjs');
const {a,dm,fresh,battle,survivor,story}=require('../production-dm-session40.cjs');
const {bind}=require('../../campaign/production-source/first-witness40.cjs');
const source=fs.readFileSync(path.resolve(__dirname,'../../private/campaigns/production-source/introductory-review.json'),'utf8');
const audit=bind('editor',source);
const totals={intervals:0,refused:0,local:0,signal:0,deferred:0};
const tag=x=>digest(A.canonical(x));
function deny(fn){try{fn()}catch{totals.refused++;return}throw Error('accepted')}
function compare(x,y){
  const heads={before:dm.head(x),after:dm.head(y)};
  const result=audit.compare(x,y,heads);
  check(!result.permissions.length&&['clock','report','faction','continuation'].every(k=>result[k]===null));
  const cold=bind('editor',source);
  cold.accept(structuredClone(x),structuredClone(y),heads,structuredClone(result));
  check(!audit.compare(y,y,{before:heads.after,after:heads.after}).delta.length);
  deny(()=>audit.accept(x,y,heads,{...result,report:true}));
  deny(()=>audit.compare(y,x,{before:heads.after,after:heads.before}));
  deny(()=>audit.compare(x,y,{...heads,after:heads.before}));
  totals.intervals++;
  return result;
}
function opening(){
  deny(()=>bind('app',source));deny(()=>bind('editor',source+' '));
  for(const joint of [false,true]){
    const t=fresh(),start=t.s;
    t.pick('talk');const pending=t.s;t.pick('cancel');const canceled=t.s;
    check(!compare(start,pending).delta.length&&!compare(pending,canceled).delta.length);
    t.pick('talk');t.pick('confirm');const observed=t.s;
    const notice=compare(canceled,observed).delta;
    check(notice.length===1&&notice[0].kind==='observation'&&tag(notice[0].audience)===tag(['hero']));
    t.pick('talk');t.pick('confirm');check(!compare(observed,t.s).delta.length);
    if(joint)t.pick('group');
    t.pick('go');const crossing=t.s;
    const signal=compare(observed,crossing).delta;
    check(signal.length===1&&signal[0].kind==='signal');
    check(tag(signal[0].audience)===tag(joint?['hero','ally']:['hero']));
    totals.signal++;
    t.travel(a.entry);t.pick('switch');t.pick('go');check(!compare(crossing,t.s).delta.length);
    check(!t.s.play.known.ally.length&&t.s.play.known.hero.length===1);
    const bad=structuredClone(t.s);bad.play.history[1].audience.push('ally');
    deny(()=>audit.compare(start,bad,{before:dm.head(start),after:tag(bad)}));
    const alt=fresh();alt.pick('talk');alt.pick('confirm');
    deny(()=>audit.compare(alt.s,t.s,{before:dm.head(alt.s),after:dm.head(t.s)}));
    const other=fresh(1);
    deny(()=>audit.compare(other.s,t.s,{before:dm.head(other.s),after:dm.head(t.s)}));
  }
  const t=fresh(),start=t.s;t.pick('group');const item=a.items.find(i=>{
    const r=a.routes.find(x=>x.needs?.length);
    return r.to!==i.at&&r.from!==i.at;
  });
  t.travel(item.at);t.pick('take',o=>o.target===item.id);
  const picked=t.s;t.pick('give',o=>o.target===item.id);t.pick('cancel');
  check(!compare(picked,t.s).delta.length);
  t.pick('give',o=>o.target===item.id);t.pick('confirm');
  const moves=compare(start,t.s).delta.filter(t=>t.kind==='transfer');
  check(moves.length===2&&moves.every(x=>x.audience.length===2));
}
function stops(){
  const endings=a.events.filter(e=>e.on==='finish');
  for(const mode of ['solo','joint','survivor']){
    const t=mode==='survivor'?survivor():fresh();
    if(mode==='joint'){t.pick('group');t.pick('switch')}
    const initial=t.s,trace=[];
    const target=endings.find(x=>x.needs.length===2&&(mode==='solo'?x.at!==a.entry:x.at===a.entry));
    story(t,target,s=>trace.push(s));
    const [prior,pending,canceled,renewed,confirmed]=trace;
    const one=compare(prior,pending);
    check(one.status==='proposed'&&!one.delta.length);
    check(!compare(pending,canceled).delta.length);
    check(compare(canceled,renewed).status==='proposed');
    const last=compare(renewed,confirmed);
    check(last.status==='local'&&last.delta.length===1);
    const [stop]=last.delta;
    check(stop.owner===prior.play.actor&&stop.kind==='local');
    check(stop.present.length===(mode==='joint'?2:1)&&stop.audience.length===(mode==='survivor'?1:2));
    check(tag(compare(initial,confirmed).delta.at(-1))===tag(stop));
    const changed=structuredClone(confirmed);changed.play.history.at(-1).audience=[];
    deny(()=>audit.compare(prior,changed,{before:dm.head(prior),after:tag(changed)}));
    if(mode==='survivor'){
      check(confirmed.play.history.at(-1).action.version===2);
      for(const version of [null,1,3]){
        const copy=structuredClone(confirmed),action=copy.play.history.at(-1).action;
        if(version===null)delete action.version;else action.version=version;
        deny(()=>dm.restore(copy,tag(copy)));
      }
    }
    totals.local++;
  }
  for(const [mode,status,seed] of [['victory','local',0],['defeat','defeat',0],['withdraw','withdrawal',1]]){
    const start=fresh(seed).s,t=battle(mode);
    const result=compare(start,t.s);
    check(result.status===status&&result.delta.filter(x=>x.kind==='local').length===(status==='local'?1:0));
    if(status==='local')totals.local++;else totals.deferred++;
    const altered=structuredClone(t.s);altered.battle.commands.pop();
    deny(()=>audit.compare(start,altered,{before:dm.head(start),after:tag(altered)}));
  }
}
try{
  opening();stops();
  console.log('PASS cold interval review',JSON.stringify(totals));
  console.log('PASS direct observation and one-shot signal, absent and late travelers, interrupted transfer, three local stops, companion loss, withdrawal and defeat. No regional authority.');
}catch(e){console.error('FAIL',String(e.stack).match(/(witness40|session40|record).cjs:\d+/g)?.slice(0,6));process.exitCode=1}
