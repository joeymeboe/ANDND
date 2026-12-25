'use strict';
// Actual desktop edition, fresh disposable builds. Only aggregate output.
const fs=require('node:fs'),path=require('node:path');
const {Area:A,AreaPlay:P,Characters:C}=require('../campaign/game-runtime.cjs');
const K=C.creator,{check,digest}=require('../campaign/rules-expansion/record.cjs');
const {bind}=require('../campaign/production-source/first-witness40.cjs');
const {open}=require('../campaign/dm-session40.cjs');
const {fresh,story}=require('./production-dm-session40.cjs');
const source=fs.readFileSync(path.resolve(__dirname,'../private/campaigns/production-source/introductory-review.json'),'utf8');
const options={creator:true},old=open(),dm=open(options),area=dm.catalog();
const audit=bind('editor',source,dm.revision),previous=bind('editor',source);
const totals={pairs:0,roles:0,expertise:0,intervals:0,rolls:0,boards:0,stops:0,rejected:0};
const hash=x=>digest(A.canonical(x));
const compare=(x,y)=>{
  const heads={before:dm.head(x),after:dm.head(y)};
  const r=audit.compare(x,y,heads);
  const checkAgain=bind('editor',source,dm.revision);
  checkAgain.accept(structuredClone(x),structuredClone(y),heads,r);
  check(!r.permissions.length&&r.faction===null&&r.clock===null&&r.continuation===null);
  deny(()=>previous.compare(x,y,heads));
  deny(()=>audit.accept(x,y,heads,{...r,continuation:true}));
  totals.intervals++;
  return r;
};
function deny(fn){try{fn()}catch{totals.rejected++;return}throw Error('accepted')}
function make(cls,name){
  const d={...K.defaults(cls),name};
  if(cls==='rogue'){
    for(const e of area.events.filter(e=>e.on==='check')){
      const o=K.options(d);
      if(!Object.hasOwn(o.skills,e.skill)&&!Object.hasOwn(o.expertise,e.skill))continue;
      const changed=Object.hasOwn(o.expertise,e.skill)?d:
        K.adjust({...d,skills:[e.skill,...d.skills.filter(s=>s!==e.skill)]});
      changed.expertise=[e.skill,...changed.skills.filter(s=>s!==e.skill)].slice(0,2);
      return changed;
    }
  }
  return d;
}
function run(hero,ally){
  const draft=K.party(make(hero,'Aster'),make(ally,'Rue'));
  const t=fresh(2,draft,options),start=t.s;
  const {pick,travel,view}=t;
  const expected=K.members(draft);
  deny(()=>old.restore(start,dm.head(start)));
  pick('group');
  for(const id of ['hero','ally']){
    check(view().actor===id&&view().role===expected[id].cls&&view().name===expected[id].name);
    check(!view().facts.length);
    const before=t.s;
    pick('talk');
    check(!compare(before,t.s).delta.length);
    pick('confirm');
    const report=compare(before,t.s);
    check(report.delta.length===1&&report.delta[0].audience.join()===id);
    const events=area.events.filter(x=>x.on==='check');
    const chosen=events.find(e=>expected[id].expertise?.includes(e.skill))||events[0];
    travel(chosen.at);
    const prior=t.s;
    pick('check',o=>o.target===chosen.id);t.reopen();
    check(view().pending&&t.s.play.random===prior.play.random);
    pick('confirm');
    const roll=t.s.play.rolls.at(-1);
    const obs=compare(prior,t.s).delta.filter(x=>x.kind==='observation');
    check(roll.actor===id&&roll.add===C.skill(expected[id],chosen.skill));
    check(obs.length===Number(roll.success)&&obs.every(x=>x.audience.join()===id));
    if(expected[id].expertise?.includes(chosen.skill)){
      check(roll.add===C.profile(expected[id]).mods[C.skillAbilities[chosen.skill]]+4);
      totals.expertise++;
    }
    totals.rolls++;
    check(view().actions.every(x=>x.verb!=='report')&&!t.scene().actions.some(x=>x.mode==='discovery-required'));
    travel(area.entry);
    totals.roles++;
    if(id==='hero')pick('switch');
  }
  travel(area.encounter.at);
  pick('encounter');pick('tactic');pick('stop');t.reopen();
  for(const id of ['hero','ally']){
    const unit=t.s.battle.board.actors[id];
    check(unit.cls===expected[id].cls&&unit.name===expected[id].name&&unit.hp===expected[id].hp);
  }
  pick('leave');totals.boards++;
  const target=area.events.find(x=>x.on==='finish'&&x.at===area.entry&&x.needs.length===2);
  story(t,target);
  const stop=compare(start,t.s);
  check(stop.status==='local'&&stop.delta.at(-1).owner==='ally');
  check(stop.delta.at(-1).present.length===2&&stop.delta.at(-1).audience.length===2);
  for(const id of ['hero','ally'])check(P.character(area,id,t.s.play).level===1);
  totals.stops++;
  const corrupt=structuredClone(t.s);corrupt.play.partyBuild.ally.name='Etta';
  deny(()=>audit.compare(start,corrupt,{before:dm.head(start),after:hash(corrupt)}));
  totals.pairs++;
}
try{
  deny(()=>bind('editor',source,'0'.repeat(64)));
  deny(()=>bind('app',source,dm.revision));
  const past=fresh().s;
  const heads={before:old.head(past),after:old.head(past)};
  check(!previous.compare(past,past,heads).delta.length);
  deny(()=>audit.compare(past,past,heads));
  for(const h of ['rogue','wizard','fighter'])for(const k of ['rogue','wizard','fighter']){
    if(h==='wizard'&&k==='wizard')continue;
    run(h,k);
  }
  check(totals.pairs===8&&totals.roles===16&&totals.expertise===6&&totals.stops===8);
  console.log('PASS authenticated edition',dm.revision,JSON.stringify(totals));
}catch(e){
  console.error('FAIL',totals,String(e.stack).match(/[\w-]+\.cjs:\d+/g)?.slice(0,7));
  process.exitCode=1;
}
