'use strict';
// One offline joined character build. The fixtures are disposable. Neither
// the personal campaign nor any private spell lookup participates here.
const {run}=require('../campaign/character-build/run.cjs');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const m=require('../campaign/character-build/mystic/index.cjs');
const {library}=require('../campaign/character-build/spells.cjs');
const spells=require('../campaign/spell-build/bind.cjs');
const {tiers,disciplines,talents,preview,links,limits,orderById}=m.powers;
const prices=[4,6,14,17,27];
function walk(evaluate,order,actor,visit,custom=()=>{}){
  let history=[];
  for(let level=1;level<=5;level++){
    const f=m.sample(order,actor,history);
    if(level===2||level===3)f.context.award.source='house';
    custom(f,level);
    const {key,context,picks}=f;
    const r=evaluate(key,context,picks);
    assert(r.eligible,[actor,order,level,...r.reasons].join(' '));
    assert.equal(r.grants.length,3);
    assert(r.grants.every(g=>g.actor===actor&&g.acquisition===context.acquisition));
    const [s,l,p]=r.grants.map(g=>g.effect);
    assert.equal(s.level,level);
    assert.equal(s.order,order);
    assert.equal(p.maxPsi,prices[level-1]);
    assert.equal(p.limit,limits[level-1]);
    assert.equal(l.talents.length,level<3?1:2);
    assert.equal(l.disciplines.length,Math.ceil(level/2)+orderById.get(order).bonus);
    history=JSON.parse(JSON.stringify(s.history));
    const after={...context,history};
    const sheet=m.rebuild(after);
    assert.deepEqual(sheet.profile,s.profile);
    assert.deepEqual(sheet.learning.origins,l.origins);
    visit(f,sheet,after);
  }
  assert.throws(()=>m.sample(order,actor,history),/levels/);
}
function verifyBuilds(evaluate){
  const results=[],seats={};
  function denied({key,context,picks}){
    const r=evaluate(key,context,picks);
    assert(!r.eligible&&r.reasons.length);
    assert.deepEqual(r.grants,[]);
  }
  for(const order of m.orderIds)for(const actor of ['hero','ally']){
    walk(evaluate,order,actor,(f,s,after)=>{
      const {level,profile,learning,maxPsi,limit}=s;
      results.push({order,actor,level,maxPsi,limit,hp:profile.maxHp,dc:profile.dc,
        features:profile.features,talents:learning.talents,disciplines:learning.disciplines});
      if(actor==='hero'&&order==='avatar'){
        const bad=edit=>{const b=structuredClone(f);edit(b);denied(b)};
        if(level===1){
          bad(b=>b.context.seat='ally');
          bad(b=>b.context.spent=[b.context.acquisition]);
          bad(b=>b.picks.bonus[0]='psychic-assault');
          bad(b=>b.picks.disciplines[0]=b.picks.bonus[0]);
          bad(b=>b.picks.disciplines[0]='unknown');
          assert(evaluate(m.key(),f.context,f.picks).eligible);
        }
        if(level===2){
          bad(b=>b.context.history[0].actor='ally');
          bad(b=>b.context.award.verified=false);
          const from=f.context.history[0].picks.bonus[0];
          const replaced=evaluate(f.key,f.context,{...f.picks,replace:{from,to:'psychic-assault'}});
          assert(replaced.eligible);
          assert(!replaced.grants[1].effect.disciplines.includes(from));
        }
        if(level===4)bad(b=>b.context.award.source='house');
        if(level===5){
          bad(b=>b.picks.build.asi=['str','str']);
          bad(b=>b.context.level=6);
        }
      }
      if(order==='unbound'&&level===2){
        denied({...f,picks:{...f.picks,replace:{from:'exp-mastery-of-time',to:'psychic-assault'}}});
        denied({...f,context:{...f.context,approved:f.context.approved.slice(0,1)}});
      }
      if(order==='soul-knife'&&level===5)seats[actor]={...after,hp:profile.maxHp-7};
    },({picks},level)=>{
      if(order!=='soul-knife')return;
      if(level===1){picks.talents=['mind-thrust'];picks.disciplines=['psychic-assault']}
      if(level===3)picks.disciplines=['crown-of-despair'];
      if(level===5)picks.disciplines=['nomadic-mind'];
    });
  }
  assert.equal(results.length,120);
  const blade=m.sample('blade');
  const gear={mode:'funds',dice:[1,1,1,1,1],purchases:[{type:'ring-mail',quantity:1}],
    wear:'ring-mail',guard:'none'};
  blade.picks.build.gear=gear;
  denied(blade);
  blade.context.startingRolls={gear:gear.dice};
  const bought=evaluate(blade.key,blade.context,blade.picks);
  assert(bought.eligible,bought.reasons.join(' '));
  assert.equal(bought.grants[0].effect.profile.equipment.armor,'ring-mail');
  return {results,seats};
}
function verifyPowers(){
  const counts=limits.map((limit,i)=>({level:i+1,limit,talents:0,focuses:0,modes:0,prices:0}));
  const index=[];
  // A separate learned history for each discipline, no all-knowing actor.
  for(const [i,d] of disciplines.entries()){
    const t=talents[i],rows=tiers.filter(r=>r.power===d.id);
    let history=[];
    for(const n of counts){
      const {context,picks}=m.sample('soul-knife','hero',history);
      const {actor,acquisition,award}=context;
      if(n.level===1){
        picks.disciplines=[d.id];
        if(t)picks.talents=[t.id];
      }
      history.push({actor,acquisition,award,picks});
      const s=m.rebuild({...context,history});
      assert.equal(preview(s,{id:d.id,mode:'focus'}).kind,'focus');
      n.focuses++;
      if(t){
        const a=preview(s,{id:t.id});
        assert.equal(a.cost,0);assert.equal(a.kind,'talent');
        n.talents++;
      }
      for(const row of rows){
        const costs=row.levels[n.level-1];
        if(costs.length)n.modes++;
        let sample;
        for(const cost of costs){
          sample=preview(s,{id:d.id,mode:row.mode,cost});
          assert.equal(sample.cost,cost);
          assert.equal(sample.kind,'discipline');
          n.prices++;
        }
        if(n.level===5)index.push({id:d.id,family:d.family,mode:row.mode,costs,
          levels:row.levels,excluded:row.excluded,holds:sample?.reasons??row.holds,
          prerequisite:sample?.requiresMode??null,dependencies:sample?.dependencies.map(l=>l.id)??[]});
      }
    }
  }
  assert.deepEqual(counts.map(n=>[n.focuses,n.talents]),limits.map(()=>[71,12]));
  assert.equal(index.length,325);
  assert.equal(counts[4].prices,509);
  assert.equal(counts[4].modes,260);
  const ids=[...new Set(links.filter(l=>!['held','missing'].includes(l.route)).map(l=>l.id))];
  const handlers=spells.bind(library,ids,new Map(ids.map(id=>[id,{lookup(){throw Error('No scene')}}])));
  assert.deepEqual(handlers.map(h=>h.id).sort(),ids.sort());
  assert(links.every(l=>l.grant===false));
  return {counts,links,handlers:ids,index};
}
function resources(seats){
  const assault={kind:'power',id:'psychic-assault',mode:'psionic-blast',cost:5};
  const focus={kind:'power',id:'psychic-assault',mode:'focus'};
  const recipient={id:'subject',hp:30,maxHp:30,temp:3};
  const active='psi/crown-of-despair/call-to-inaction';
  const decisions={
    focus:{...focus,turn:1},
    blast:{...assault,turn:1,recipient,dice:[1,2,3,4,5]},
    recover:{...assault,turn:2,recovery:true},
    concentrate:{kind:'power',turn:3,id:'crown-of-despair',mode:'call-to-inaction',cost:2},
    spell:{kind:'concentration',spell:'haste',replacing:active},
    ally:{...assault,turn:1,actor:'ally'},
    short:{kind:'rest',rest:'short',complete:true},
    interrupted:{kind:'rest',rest:'long',complete:false},
    incapacitated:{kind:'incapacitated'},
    long:{kind:'rest',rest:'long',complete:true}
  };
  const sequence=Object.keys(decisions);
  Object.assign(decisions,{
    invalid_recovery:{...assault,turn:1,recovery:true,revision:1},
    duplicate_action:{...assault,turn:1,revision:2},
    no_consent:{kind:'concentration',spell:'haste',revision:4},
    bad_cost:{...assault,turn:1,cost:6,revision:0},
    held:{kind:'power',id:'nomadic-mind',mode:'item-lore',cost:3,turn:1,revision:0},
    unknown:{kind:'power',id:'brute-force',mode:'focus',turn:1,revision:0},
    talent_recovery:{kind:'power',turn:1,id:'mind-thrust',recovery:true,revision:0}
  });
  for(const [offer,details] of Object.entries(decisions))
    decisions[offer]={verified:true,actor:'hero',revision:sequence.indexOf(offer),...details};
  const book=m.ledger(seats,decisions);
  let state=book.start();
  const cmd=offer=>({offer,request:'test-'+offer,revision:state.revision,actor:decisions[offer].actor});
  const expected={bad_cost:/cost/,held:/Separate/,unknown:/unlearned/,talent_recovery:/Recovery/,
    invalid_recovery:/action/,duplicate_action:/action/,no_consent:/replacement/};
  const decline=offer=>assert.throws(()=>book.send(state,cmd(offer)),expected[offer]);
  const fail={0:['bad_cost','held','unknown','talent_recovery'],1:['invalid_recovery'],2:['duplicate_action'],4:['no_consent']};
  assert.throws(()=>book.send(state,{...cmd('focus'),actor:'ally'}));
  assert.throws(()=>book.send(state,{...cmd('focus'),cost:0}));
  for(const offer of sequence){
    for(const invalid of fail[state.revision]??[])decline(invalid);
    const before=structuredClone(state),command=cmd(offer);
    const pending=book.quote(state,command);
    assert.deepEqual(state,before);
    state=book.send(state,command);
    assert.equal(state.entries.at(-1).result.after.psi,pending.psiAfter);
    assert(!Object.hasOwn(pending,'direct'));
    assert.deepEqual(book.send(state,command),state);
    const {hero,ally}=state.seats;
    if(offer==='blast'){assert.equal(state.entries.at(-1).result.direct.target.hp,18);assert.equal(hero.psi,22)}
    if(offer==='recover'){assert.equal(hero.hp,seats.hero.hp+5);assert.equal(hero.psi,17)}
    if(offer==='concentrate'){assert.equal(hero.concentration,active);assert.equal(hero.focus,focus.id)}
    if(offer==='spell'){assert.equal(hero.concentration,'spell/haste');assert.equal(hero.focus,focus.id)}
    if(offer==='ally'){assert.equal(hero.psi,15);assert.equal(ally.psi,22);assert.equal(ally.focus,null)}
    if(['short','interrupted'].includes(offer))assert.equal(hero.psi,15);
    if(offer==='incapacitated'){assert.equal(hero.focus,null);assert.equal(hero.concentration,null)}
    if(offer==='long'){assert.equal(hero.psi,27);assert.equal(ally.psi,22)}
  }
  const {text,head}=book.checkpoint(state);
  assert.deepEqual(book.restore(text,head),state);
  assert.throws(()=>book.restore(text+' ',head));
  assert.throws(()=>book.send({...state,revision:1},cmd('focus')));
  return {entries:state.entries,head};
}
function houseExample(seats){
  const party=Object.fromEntries(Object.entries(seats).map(([actor,s])=>[actor,
    {actor,seat:actor,pin:s.pin,approved:s.approved,history:s.history.slice(0,3)}]));
  const base={actor:'hero',revision:0,verified:true};
  const blast={...base,kind:'power',turn:1,id:'psychic-assault',mode:'psionic-blast'};
  const book=m.ledger(party,{blast:{...blast,cost:3},expensive:{...blast,cost:4},
    rest:{...base,revision:1,kind:'rest',rest:'long',complete:true}});
  const start=book.start(),cmd={actor:'hero',request:'blast',revision:0,offer:'blast'};
  assert.throws(()=>book.send(start,{...cmd,offer:'expensive'}),/cost/);
  const quote=book.quote(start,cmd);
  assert.equal(start.seats.hero.psi,14);
  const {text,head}=book.checkpoint(book.send(start,cmd));
  const restored=book.restore(text,head);
  assert.equal(restored.seats.hero.psi,11);
  assert.equal(restored.seats.ally.psi,14);
  const rested=book.send(restored,{actor:'hero',request:'rest',revision:1,offer:'rest'});
  assert.equal(rested.seats.hero.psi,14);
  return {quote,restored:restored.seats,rested:rested.seats,aboveLimitDeclined:true};
}
function verify({rows,evaluate},report){
  const prior=fs.readFileSync(require.resolve('../evidence/production/character-engines/v1/catalog.ndjson'),'utf8')
    .trimEnd().split('\n');
  const untouched=new Set(rows.map(row=>JSON.stringify(row)));
  assert(prior.every(row=>untouched.has(row)),'Earlier character catalog changed');
  assert.equal(rows.filter(r=>r.revision===m.revision).length,13);
  const {results,seats}=verifyBuilds(evaluate);
  const payments=resources(seats),levelThree=houseExample(seats);
  const powers=verifyPowers();
  const summary={earlierKeys:prior.length,catalog:report.total,builds:results.length,levels:powers.counts,
    heldModes:powers.index.filter(r=>r.costs.length&&r.holds.length).length,
    excludedModes:powers.index.filter(r=>!r.costs.length).length,linkedSpells:powers.handlers,events:payments.entries.length};
  console.log(JSON.stringify(summary));
  return {summary,builds:results,powers,payments,levelThree};
}
if(require.main===module)run(process.argv[2],verify);
