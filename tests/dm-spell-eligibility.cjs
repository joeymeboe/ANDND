'use strict';
// Public test builders only. These examples do not advance a campaign, grant
// play permissions, import a player sheet or exercise an effect handler.
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const fs=require('node:fs'),path=require('node:path');
const lib=require('./spell-source-join.cjs');
const X=require('../campaign/dm-spell-funding.cjs'),R=require('../campaign/dm-spell-rights.cjs');
const L=require('../campaign/dm-spell-lists.cjs'),K=require('../campaign/dm-spell-learning.cjs');
const P=require('../campaign/spell-preparation.cjs'),A=require('../campaign/spell-access.cjs');
const O=require('../campaign/dm-spell-objects.cjs'),Awards=require('../campaign/dm-spell-awards.cjs');
const {record,host}=require('./dm-spell-access.cjs'),{pick}=require('./dm-spell-learning.cjs');
const seats=['hero','ally'],cold=x=>JSON.parse(JSON.stringify(x));
const other=actor=>seats.find(x=>x!==actor);
const sha=x=>createHash('sha256').update(typeof x==='string'||Buffer.isBuffer(x)?x:JSON.stringify(x)).digest('hex');
const base=path.join(__dirname,'../evidence/production/spells');
const prior=file=>JSON.parse(fs.readFileSync(path.join(base,file)));
const first=prior('2.8/r3/boundaries.json');
// PHB class tables and TCE Artificer. These spell selections, unlocks and
// ability expectations are independent of the live list and slot readers.
const full=[1,1,3,5,7,9,11,13],half=[null,2,5,9,13,17],third=[3,3,7,13,19];
const paths={
  cleric:['wis',full,'guidance bless aid beacon-of-hope death-ward flame-strike heal divine-word'],
  druid:['wis',full,'druidcraft entangle barkskin call-lightning blight antilife-shell heal regenerate'],
  wizard:['int',full,'fire-bolt magic-missile blur fireball banishment cone-of-cold chain-lightning forcecage'],
  sorcerer:['cha',full,'acid-splash burning-hands blur blink confusion cone-of-cold disintegrate finger-of-death'],
  bard:['cha',full,'light bane calm-emotions fear compulsion dream eyebite forcecage'],
  warlock:['cha',full,'eldritch-blast armor-of-agathys darkness fly blight hold-monster circle-of-death plane-shift'],
  artificer:['int',[1,1,5,9,13,17],'fire-bolt cure-wounds aid fly arcane-eye creation'],
  ranger:['wis',half,'- goodberry darkvision lightning-arrow stoneskin swift-quiver'],
  paladin:['cha',half,'- bless aid daylight death-ward banishing-smite'],
  fighter:['int',third,'acid-splash magic-missile darkness fireball ice-storm','subclass-phb-fighter-eldritch-knight'],
  rogue:['int',third,'mage-hand sleep invisibility fear confusion','subclass-phb-rogue-arcane-trickster']
};
const cache=new Map();
function source(actor,cls,n){
  const [,levels,text,sub]=paths[cls],spells=text.split(' ');
  assert(seats.includes(actor)&&n>=1&&n<=levels.at(-1));
  const key=actor+'/'+cls+'/'+n;
  if(cache.has(key))return cold(cache.get(key));
  const prev=n>1?source(actor,cls,n-1):null,r=record(actor,cls,n,sub);
  const rank=levels.findIndex((x,i)=>x===n&&i>0);
  if(['bard','fighter','rogue','ranger','sorcerer','warlock'].includes(cls)){
    const steps=prev?.steps??[],p=K.options(lib,r.policy,steps),step=pick(p);
    if(levels[0]===n&&!p.auto.includes(spells[0])){
      assert(p.cantripOptions.includes(spells[0]),cls+' cantrip');
      step.cantrips=[spells[0],...step.cantrips.filter(x=>x!==spells[0])].slice(0,p.cantripCount);
    }
    if(rank>0){
      const id=spells[rank];
      if(p.arcanum){assert(p.arcanum.options.includes(id));step.arcanum=id}
      else{
        assert(p.newCount&&p.school.includes(id),[cls,n,id].join('/'));
        const choices=[id,...p.school.filter(x=>x!==id)].slice(0,p.newCount-p.free);
        step.learn=step.freeId?[...choices,step.freeId]:choices;
      }
    }
    r.steps=[...steps,step];
  }else{
    const a={actor,level:n,cls,mods:r.mods,cantrips:[...(prev?.book.actor.cantrips??[])]};
    const list=L.lists(lib,r.policy).options,v=L.view(lib,r.policy);
    const num=cls==='paladin'?0:({artificer:2,druid:2,wizard:3,cleric:3})[cls]+
      Number(n>=(cls==='artificer'?10:4))+Number(n>=(cls==='artificer'?14:10));
    const cantrips=list.filter(x=>!lib.lookup(x).level&&!a.cantrips.includes(x));
    if(!prev&&num){assert(cantrips.includes(spells[0]));a.cantrips.push(spells[0])}
    a.cantrips.push(...cantrips.filter(x=>!a.cantrips.includes(x)).slice(0,num-a.cantrips.length));
    const available=list.filter(x=>lib.lookup(x).level>0);
    const wanted=spells.filter((x,i)=>i>0&&levels[i]<=n);
    assert(wanted.every(id=>available.includes(id)),[cls,n,wanted].join('/'));
    const options=[...wanted,...available.filter(x=>!wanted.includes(x))];
    const learned=cls==='wizard'?options.filter(x=>!prev?.book.learned.flat().includes(x)).slice(0,prev?2:6):[];
    const count=cls==='paladin'&&n<2?0:r.mods[paths[cls][0]]+(['paladin','artificer'].includes(cls)?Math.floor(n/2):n);
    const prepared=options.slice(0,count);
    r.book=!prev?P.create(v,a,{prepared,...cls==='wizard'?{learned}:{}}):
      P.advance(v,prev.book,a,learned,cls==='paladin'&&n===2?prepared:undefined);
    if(rank>0&&n>1&&!(cls==='paladin'&&n===2)){
      const from=cls==='wizard'?[...wanted,...r.book.learned.flat().filter(x=>!wanted.includes(x))]:prepared;
      r.book=P.prepare(v,r.book,from.slice(0,count),{
        kind:'long-rest',complete:true,bookAvailable:true,minutes:180}).state;
    }
  }
  cache.set(key,cold(r));
  return cold(r);
}
function paired(r){
  const {actor,level}=r.policy,peer=other(actor);
  return host({[actor]:r,[peer]:record(peer,'fighter',level)});
}
// Same actor, one legal class level earlier. Where the unlock is at
// creation there is no level zero. Use an untrained peer and reject zero.
function fixture(actor,cls,rank){
  const [stat,levels,text]=paths[cls],at=levels[rank],id=text.split(' ')[rank];
  assert(at&&lib.lookup(id).level===rank);
  const r=source(actor,cls,at),positive=paired(r);
  const negative=paired(at>1?source(actor,cls,at-1):record(actor,'fighter',1));
  const query=X.query(lib,positive,actor,id);
  assert.equal(query.routes.length,1);
  const [route]=query.routes;
  return {actor,cls,stat,rank,at,id,positive,negative,route};
}
function boundaries(){
  const rows=[];
  for(const actor of seats)for(const [cls,[,levels,,sub]] of Object.entries(paths)){
    for(const [rank,n] of levels.entries()){
      if(!n)continue;
      const {stat,at,id,positive:h,negative,route:q}=fixture(actor,cls,rank);
      assert.equal(first.counts[cls][rank][0],n);
      const arc=cls==='warlock'&&rank>5;
      const pool=rank===0?null:arc?'arcanum-'+rank:cls==='warlock'?'pact':'slot-'+rank;
      const provider=arc?pool:'class',mode=arc?'use':rank?'slot':'cantrip';
      const count=!rank?null:arc?1:cls==='warlock'?(rank===1?1:2):rank<=3?2:1;
      const attack=h.records[actor].mods[stat]+2+Math.floor((n-1)/4);
      assert.deepEqual([q.actor,q.stat,q.attack,q.dc,q.mode,q.provider,q.rank,q.count],
        [actor,stat,attack,8+attack,mode,provider,rank,count]);
      const p=X.project(lib,cold(h),cold(q));
      assert.equal(A.funding(p,id)[0].pool,pool);
      assert.equal(X.query(lib,negative,actor,id).routes.length,0);
      if(n===1){
        const invalid=cold(h.records[actor]);invalid.policy.level=0;
        assert.throws(()=>X.rebuild(lib,invalid));
      }else{
        const before=X.restore(lib,negative,actor);
        assert(!before.grants.some(g=>g.rank===rank));
      }
      assert.equal(X.query(lib,h,other(actor),id).routes.length,0);
      assert.throws(()=>X.project(lib,h,{...q,actor:other(actor)}));
      assert.throws(()=>X.project(lib,h,{...q,rank:rank?rank-1:1}));
      const paid=A.spend(p,q);
      if(pool)assert.equal(paid.pools[pool].remaining,count-1);
      else assert.deepEqual(paid,p);
      const group=sub||'class-'+cls;
      const index=L.get(group).routes.findIndex(t=>t.min===n&&t.spells.includes(id));
      assert(index>=0,group+'/'+id);
      rows.push({actor,cls,at,rank,id,stat,mode,pool,count,origin:group+'/'+(index+1),
        before:n===1?'untrained':n-1,history:sha(h.records[actor])});
    }
  }
  assert.equal(rows.length,first.checks);
  return rows;
}

// Exercise resource history with real class changes in the test records.
// No rest permission is inferred. These events come from a synthetic owner.
function changes(){
  const rows=[];
  for(const actor of seats)for(const [cls,[,levels,text]] of Object.entries(paths)){
    for(const rank of cls==='warlock'?[1,6]:[1]){
      const id=text.split(' ')[rank],peer=other(actor);
      let h=paired(source(actor,cls,levels[rank]));
      const pool=rank===6?'arcanum-6':cls==='warlock'?'pact':'slot-1';
      const seen=h.balances[peer],read=()=>X.restore(lib,cold(h),actor);
      const trace=[],snapshot=()=>{
        const p=read(),{rank,max,remaining}=p.pools[pool];
        assert(remaining>=0&&remaining<=max);
        assert.deepEqual(h.balances[peer],seen);
        trace.push([rank,max,remaining]);return p;
      };
      const debit=()=>{
        const before=read(),q=A.funding(before,id).find(g=>g.pool===pool);
        assert(q);
        const ledger=h.balances[actor],used=R.record(ledger,A.spend(before,q),ledger.serial);
        assert.throws(()=>R.record(used,before,ledger.serial));
        h={...h,revision:h.revision+1,balances:{...h.balances,[actor]:used}};
      };
      const rest=(id,outcome)=>({actor,revision:h.revision,id,outcome,kind:pool==='pact'?'short':'long',
        serial:h.balances[actor].serial,verified:true,edition:lib.edition});
      snapshot();debit();snapshot();
      h.records[actor]=source(actor,cls,levels[rank+1]);h.revision++;
      const high=snapshot();
      if(rank===6){
        assert.equal(high.pools['arcanum-7'].remaining,1);
        assert.deepEqual(A.funding(high,id),[]);
      }
      assert.throws(()=>R.record(h.balances[actor],X.rebuild(lib,h.records[actor]),h.balances[actor].serial));
      h=X.recover(h,rest('interrupted','cancel'));snapshot();
      const valid=rest('night','complete');
      h=X.recover(h,valid);snapshot();debit();snapshot();
      const replay=X.recover(cold(h),cold(valid));
      assert.deepEqual(replay,h);h=replay;snapshot();
      const [start,end]=rank===6?[[6,1],[6,1]]:pool==='pact'?[[1,1],[2,2]]:[[1,2],[1,4]];
      assert.deepEqual(trace,[start,start,end,end,end,end,end].map(([r,max],i)=>[r,max,max-Number(![0,4].includes(i))]));
      rows.push({actor,cls,pool,id,level:[levels[rank],levels[rank+1]],trace});
    }
  }
  return rows;
}
function scrolls(){
  const rows=[];
  for(const actor of seats)for(const [rank,id] of paths.wizard[2].split(' ').entries()){
    const {positive,negative}=fixture(actor,'wizard',rank);
    for(const eligible of [true,false]){
      const h=eligible?positive:negative;
      const item={instance:'scroll',group:'item-spell-scroll',quantity:1,owner:actor,
        identified:true,held:true,ref:lib.reference(id)};
      h.spellItems.push(item);
      const {external, routes}=X.query(lib,h,actor,id);
      const peer=X.query(lib,h,other(actor),id);
      assert.deepEqual(peer.external,[]);
      if(!eligible){
        assert.deepEqual(routes,[]);
        if(rank<=1){assert.deepEqual(external,[]);continue}
      }
      const policy=h.records[actor].policy,dc=eligible?null:10+rank;
      assert.equal(external.length,1);
      const offer=external[0].offer;
      assert.deepEqual([offer.id,offer.ability,offer.rank,offer.checkDC,offer.dc],
        [id,'int',rank,dc,[13,13,13,15,15,17,17,18][rank]]);
      const state={item,revision:h.revision,policy};
      const result=O.readScroll(lib,X.restore(lib,h,actor),state,cold(offer),d=>{
        assert.equal(d,20);assert(!eligible);return dc-offer.modifier-1;
      });
      assert.equal(result.success,eligible);assert.equal(result.item.quantity,0);
      rows.push({actor,group:item.group,id,rank,level:policy.level,checkDC:dc,success:result.success});
    }
  }
  return rows;
}
function draw(actor,level,rank){
  const runtime=require('../campaign/game-runtime.cjs');
  const {Characters:C,ExpandedClasses44:E,TarocchiDeck44:D}=runtime;
  let a=C.creator2.actor(C.creator2.defaults('tarocchi'),actor);
  for(let n=2;n<=level;n++){
    const {picks}=C.growth.options(a,n,{});
    a=C.growth.apply(a,{level:n,picks});
  }
  const p=E.profile(C.profile(a));
  for(let seed=1;seed<=100;seed++){
    a.cards=D.step(D.create(seed,actor),p,{kind:'draw',count:5}).state;
    const card=D.view(a.cards,p).hand.find(c=>D.slot(c,level)===rank);
    if(card!==undefined)return {sheet:a,card,seed};
  }
  throw Error('no legal card in public draw');
}
function cards(){
  const runtime=require('../campaign/game-runtime.cjs'),rows=[];
  for(const actor of seats)for(const [rank,id] of ['light','magic-missile','misty-step','fireball'].entries()){
    const at=[1,1,3,5][rank],{sheet,card,seed}=draw(actor,at,rank);
    const offer=O.card(lib,runtime,sheet,1,id,card);
    assert.deepEqual([offer.rank,offer.actor,offer.ability],[rank,actor,'cha']);
    const paid=O.playCard(lib,runtime,cold(sheet),1,cold(offer));
    assert.throws(()=>O.playCard(lib,runtime,paid,1,offer));
    const wrong=draw(other(actor),at,rank);
    assert.throws(()=>O.playCard(lib,runtime,wrong.sheet,1,offer));
    if(at>1){
      const below=draw(actor,at-1,rank-1);
      assert.throws(()=>O.card(lib,runtime,below.sheet,1,id,below.card));
    }
    rows.push({actor,group:'andnd-tarocchi',id,rank,level:at,seed,stat:offer.ability,channel:'card'});
  }
  return rows;
}

// Deterministic test acquisitions. The reader is never asked to grant an
// ancestry, item or feat merely because the character reaches this level.
function personal(){
  const rows=[];
  for(const actor of seats){
    function check(r,group,spells,below){
      const h=paired(r),q=id=>X.query(lib,h,actor,id).routes.filter(t=>t.provider===group);
      const grants=X.restore(lib,h,actor).grants.filter(g=>g.provider===group);
      assert.deepEqual(grants.map(g=>[g.id,g.rank,g.stat,g.mode]).sort(),spells.slice().sort());
      for(const [id,rank,stat,mode] of spells){
        const [choice]=q(id).filter(t=>t.rank===rank&&t.mode===mode);
        assert(choice);
        assert.equal(choice.stat,stat);
        assert.equal(choice.cost,Number(mode==='use'));
        assert.equal(X.query(lib,below,actor,id).routes.filter(t=>t.provider===group).length,0);
        assert.throws(()=>X.project(lib,below,choice));
        const p=X.project(lib,cold(h),cold(choice));
        if(choice.mode==='use')
          assert(!A.funding(A.spend(p,choice),id).some(x=>x.provider===group));
        rows.push({actor,group,id,rank,stat,mode,level:r.policy.level,cls:r.policy.cls});
      }
    }
    for(const [group,stat,unlock] of [
      ['race-phb-tiefling','cha',[[1,'thaumaturgy',0],[3,'hellish-rebuke',2],[5,'darkness',2]]],
      ['race-phb-elf-drow','cha',[[1,'dancing-lights',0],[3,'faerie-fire',1],[5,'darkness',2]]],
      ['race-phb-gnome-forest','int',[[1,'minor-illusion',0]]],
      ['race-phb-elf-high','int',[[1,'fire-bolt',0]]],
      ['race-eepc-genasi-air','con',[[1,'levitate',2]]],
      ['race-eepc-genasi-earth','con',[[1,'pass-without-trace',2]]],
      ['race-eepc-genasi-fire','con',[[1,'produce-flame',0],[3,'burning-hands',1]]],
      ['race-eepc-genasi-water','con',[[1,'shape-water',0],[3,'create-or-destroy-water',2]]]
    ]){
      function make(n,enabled){
        const r=record(actor,'fighter',n);r.policy.books.push('eepc');
        if(enabled){
          if(group.endsWith('tiefling')||group.endsWith('drow'))r.ancestry=group;
          else r.origins=[{actor,group,verified:true,since:1,...group.endsWith('high')?{picks:['fire-bolt']}:{}}];
        }
        return r;
      }
      for(const [n,id,rank] of unlock){
        const h=paired(make(n,true)),before=paired(make(Math.max(1,n-1),n>1));
        const [q]=X.query(lib,h,actor,id).routes;
        assert.deepEqual([q.provider,q.stat,q.rank,q.mode],[group,stat,rank,rank?'use':'cantrip']);
        assert.equal(X.query(lib,before,actor,id).routes.length,0);
        assert.throws(()=>X.project(lib,before,q));
        rows.push({actor,group,id,rank,stat,mode:q.mode,level:n,cls:'fighter'});
      }
    }
    for(const [cls,n,group,stat,picks] of [
      ['paladin',2,'optionalfeature-tce-blessed-warrior','cha',['guidance','light']],
      ['ranger',2,'optionalfeature-tce-druidic-warrior','wis',['produce-flame','druidcraft']],
      ['warlock',3,'optionalfeature-phb-pact-of-the-tome','cha',['guidance','fire-bolt','druidcraft']]
    ]){
      const r=source(actor,cls,n),o={actor,group,verified:true,since:n,picks};
      if(cls==='warlock')o.book={group,actor,present:true,instance:'tome'};
      r.origins=[o];
      check(r,group,picks.map(id=>[id,0,stat,'cantrip']),paired(source(actor,cls,n-1)));
    }
    const pugilist=record(actor,'pugilist',3);
    pugilist.club='hand-of-dread';
    check(pugilist,'andnd-pugilist-hand-of-dread',['blade-ward','eldritch-blast','prestidigitation']
      .map(id=>[id,0,'con','cantrip']),paired(record(actor,'pugilist',2)));
    for(const [group,stat,lvl1,lvl2] of [
      ['feat-tce-fey-touched','wis','bless','misty-step'],
      ['feat-tce-shadow-touched','cha','disguise-self','invisibility']
    ]){
      const r=record(actor,'fighter',4);
      r.feats=[{group,actor,verified:true,since:4,ability:stat,selected:lvl1}];
      check(r,group,[[lvl1,1,stat,'use'],[lvl2,2,stat,'use']],paired(record(actor,'fighter',3)));
    }
    for(const [group,cls,details,spells] of [
      ['feat-phb-ritual-caster','fighter',{scores:{int:16},list:'wizard',picks:['alarm','detect-magic']},
        [['alarm',1,'int','ritual'],['detect-magic',1,'int','ritual']]],
      ['feat-phb-spell-sniper','cleric',{priorCasting:true,list:'wizard',picks:['fire-bolt']},
        [['fire-bolt',0,'int','cantrip']]],
      ['feat-phb-magic-initiate','fighter',{list:'cleric',picks:['guidance','light'],first:'bless'},
        [['guidance',0,'wis','cantrip'],['light',0,'wis','cantrip'],['bless',1,'wis','use']]]
    ]){
      const base=n=>cls==='fighter'?record(actor,cls,n):source(actor,cls,n);
      const r=base(4);
      if(group.endsWith('ritual-caster'))details.book={actor,group,present:true,inHand:true,instance:'ritual'};
      r.origins=[{actor,group,since:4,verified:true,...details}];
      check(r,group,spells,paired(base(3)));
    }
  }
  return rows;
}
// R10 already checked minimum levels and invalid subjects. Here compare
// authorized feature offers to the merged query with no subject supplied.
function features(){
  const {fixture:feature}=require('./dm-spell-special.cjs');
  const saved=prior('2.6/r10/eligibility.json'),rows=[];
  assert.equal(saved.groups,38);
  for(const {actor,group,id,level,rank,mode,ki,pact,daily} of saved.rows){
    const {r}=feature(actor,group,level);
    r.features.active=true;
    const h=paired(r),q=X.query(lib,h,actor,id);
    const own=q.routes.filter(g=>g.provider===group);
    const outside=q.external.filter(g=>g.offer.provider===group);
    const scope=group.endsWith('far-scribe')||group.endsWith('chains-of-carceri');
    if(scope){
      assert.equal(own.length+outside.length,0);
      rows.push({actor,group,id,level,rank,mode,channel:'requires-subject'});continue;
    }
    const same=x=>x.rank===rank&&x.mode===mode;
    const option=own.find(same),offer=option?.offer||outside.map(t=>t.offer).find(same);
    assert(offer,group);
    assert.deepEqual([offer.ki,offer.pact,offer.daily],[ki,pact,daily]);
    if(option){
      assert(!outside.length);
      const caster=X.project(lib,cold(h),cold(option));
      assert(caster.grants.some(t=>t.provider===group&&t.id===id&&same(t)));
    }
    h.records[actor].features.active=false;
    const off=X.query(lib,h,actor,id);
    assert(!off.routes.some(g=>g.provider===group)&&!off.external.some(g=>g.offer.provider===group));
    rows.push({actor,group,id,level,rank,mode,channel:option?'host':'external',ki,pact,daily});
  }
  return rows;
}

function inventory(){
  const rows=[];
  const staves=require('../campaign/dm-spell-staff.json').rows;
  for(const actor of seats){
    function check(cls,group,kind,max,expected){
      const h=paired(source(actor,cls,1));
      const item={instance:'relic',group,holder:actor,held:true,attunedTo:actor,remaining:max,
        propertiesActive:true,attunementVerified:true,spellcasterVerified:true};
      h.spellItems.push(item);h.specialActivations=true;
      const routeRows=(state,id)=>X.query(lib,state,actor,id).routes.filter(t=>t.kind===kind);
      for(const id of new Set(expected.map(t=>t[0]))){
        const found=routeRows(h,id);
        assert.deepEqual(found.map(x=>[x.id,x.rank,x.cost]),expected.filter(t=>t[0]===id));
        const removed=cold(h);removed.spellItems[0].holder=other(actor);
        assert.deepEqual(routeRows(removed,id),[]);
        const empty=cold(h);empty.spellItems[0].remaining=0;
        assert.deepEqual(routeRows(empty,id).map(t=>t.rank),found.filter(t=>!t.cost).map(t=>t.rank));
        for(const choice of found){
          const {rank,cost,stat,dc}=choice;
          const p=X.project(lib,cold(h),cold(choice));
          const g=A.funding(p,id).find(t=>t.provider===choice.provider&&t.rank===rank);
          const paid=A.spend(p,choice);
          assert.equal(g.pool?paid.pools[g.pool].remaining:max,max-cost);
          assert.equal(X.restore(lib,h,actor).pools['slot-1'].remaining,2);
          rows.push({actor,group,id,rank,cost,stat,dc,cls,kind});
        }
      }
    }
    for(const staff of staves)check(staff.classes[0],staff.id,'staff',staff.max,staff.bindings.map(t=>t.slice(1)));
    for(const [n,opts] of [
      [276,[['hold-person',2,2],['hold-monster',5,5]]],
      [279,Array.from({length:5},(_,i)=>['fireball',3+i,1+i])],
      [280,Array.from({length:5},(_,i)=>['lightning-bolt',3+i,1+i])],
      [281,[['detect-magic',1,1]]],
      [282,Array.from({length:7},(_,i)=>['magic-missile',1+i,1+i])],
      [284,[['polymorph',4,1]]],[285,[['web',2,1]]]
    ])check('wizard','dmg-item-'+n,'wand',n===281?3:7,opts);
    for(const [n,id,rank,cost] of [
      [468,'misty-step',2,1],[469,'burning-hands',1,0],[470,'thunderwave',1,0],
      [473,'conjure-animals',3,1],[475,'darkvision',2,1],[481,'greater-restoration',5,4],
      [481,'lesser-restoration',2,2]
    ]){
      const h=paired(record(actor,'fighter',1)),group='dmg-reward-'+n;
      const proof={actor,group,instance:'gift',revision:L.digest,verified:true};
      h.spellAwards.push({proof,state:Awards.issued(proof)});h.specialActivations=true;
      const [q]=X.query(lib,h,actor,id).routes;
      assert.deepEqual([q.actor,q.rank,q.mode,q.cost,q.kind],[actor,rank,'use',cost,'award']);
      assert.deepEqual(X.query(lib,h,other(actor),id).routes,[]);
      assert.equal(A.funding(X.project(lib,h,q),id).length,1);
      h.awardsActive=false;assert.throws(()=>X.project(lib,h,q));
      rows.push({actor,group,id,rank,cost,stat:q.stat,dc:q.dc,cls:'fighter',kind:'award'});
    }
  }
  return rows;
}

function supplements(){
  const B=require('../campaign/dm-spell-background.cjs');
  const books=[...new Set(lib.entries.map(s=>s.source))],rows=[];
  const grants=require('../campaign/dm-spell-grants.json').groups;
  const groups=grants.filter(g=>['exception','background'].includes(g.kind)&&!g.review);
  for(const actor of seats)for(const g of groups)for(const [i,t] of g.routes.entries()){
    const {rank}=t,group=g.id,background=g.kind==='background',option=group.startsWith('tce-additions-');
    let cls,id,level;
    // Pick a genuinely added candidate rather than one already on the list.
    for(const name of background?['cleric','druid','artificer']:[g.class]){
      cls=name;level=paths[cls][1][rank];
      const plain=L.lists(lib,{cls,actor,books,level}).options;
      id=t.spells.find(x=>!plain.includes(x));
      if(id)break;
    }
    assert(id&&lib.lookup(id).level===rank&&level>=t.min,group+'/'+i);
    const r=source(actor,cls,level),h=r.policy;
    h.books=books;
    if(background)r.background={actor,group,edition:lib.edition,revision:L.digest,earned:true,sourceAllowed:true};
    else if(option)h.optional=true;
    else h.discovery=true;
    const view=n=>background?B.view(lib,{...h,level:n},r.background):L.view(lib,{...h,level:n});
    if(level>1)assert(!view(level-1).lookup(id).classes.includes(cls));
    if(r.steps){
      const last=r.steps.pop(),p=K.options(lib,h,r.steps);
      assert(p.any.includes(id)&&last.learn.length);
      last.learn[0]=id;
      r.steps.push(last);
    }else{
      const v=view(level),a={...r.book.actor,optional:option};
      if(!rank)a.cantrips[0]=id;
      const chosen=r.book.prepared.slice();
      if(rank)chosen[0]=id;
      if(cls==='wizard'){
        // Keep the earned batches intact up to the first eligible level.
        // Rebuild with the optional source from the beginning.
        let book;
        for(let n=1;n<=level;n++){
          const earned=r.book.learned[n-1];
          if(n===level)earned[0]=id;
          const old=source(actor,cls,n),data={...old.book.actor,optional:option};
          book=n===1?P.create(view(n),data,{learned:earned,prepared:old.book.prepared}):
            P.advance(view(n),book,data,earned);
        }
        r.book=P.prepare(v,book,[id,...book.learned.flat().filter(x=>x!==id)].slice(0,chosen.length),
          {kind:'long-rest',complete:true,bookAvailable:true,minutes:180}).state;
      }else{
        r.book=P.create(v,a,{prepared:chosen});
      }
    }
    const approved=paired(r),routes=X.query(lib,cold(approved),actor,id).routes;
    const q=routes.find(z=>z.rank===rank&&z.mode===(rank?'slot':'cantrip'));
    assert(q&&q.stat===paths[cls][0],group+'/'+id);
    const revoked=cold(r);
    if(background)delete revoked.background;
    else if(option){
      revoked.policy.optional=false;
      if(revoked.book)revoked.book.actor.optional=false;
    }else revoked.policy.discovery=false;
    assert.throws(()=>X.rebuild(lib,revoked));
    rows.push({actor,group,route:i+1,level,id,rank,stat:q.stat,cls,history:sha(r)});
  }
  return rows;
}

function books(){
  const rows=[];
  // The EGW list arrives at level 2. Without optional retraining the first
  // additional cantrip choice is level 4. The book's rituals need no slot.
  for(const actor of seats)for(const school of ['chronurgy','graviturgy']){
    const group='subclass-egw-wizard-'+school;
    const r=source(actor,'wizard',1);r.policy.books=['egw'];
    const picks={2:'gift-of-alacrity',3:'immovable-object',5:'pulse-wave',7:'gravity-sinkhole',
      9:'temporal-shunt',11:'gravity-fissure',13:'tether-essence'};
    const rituals={1:'alarm',3:'gentle-repose',5:'water-breathing',9:'rarys-telepathic-bond',
      11:'drawmijs-instant-summons'};
    for(let n=1;n<=13;n++){
      const id=picks[n],ritual=rituals[n],prev=paired(cold(r));
      if(n>1){
        r.policy.level=n;r.policy.subclass=group;
        const v=L.view(lib,r.policy),data=cold(r.book.actor);
        data.level=n;data.subclass=group;
        if(n===4)data.cantrips.push('sapping-sting');
        if(n===10)data.cantrips.push('chill-touch');
        const learned=[id,ritual].filter(Boolean);
        const rest=v.entries.filter(t=>t.classes.includes('wizard')&&t.level&&!learned.includes(t.id)&&
          !r.book.learned.flat().includes(t.id)).map(t=>t.id);
        r.book=P.advance(v,r.book,data,[...learned,...rest].slice(0,2));
      }
      if(id||n===1){
        const learned=r.book.learned.flat(),v=L.view(lib,r.policy);
        const priorities=learned.filter(k=>k!==ritual&&k!==id);
        r.book=P.prepare(v,r.book,[id,...priorities].filter(Boolean).slice(0,n+r.mods.int),
          {kind:'long-rest',complete:true,bookAvailable:true,minutes:180}).state;
      }
      const h=paired(r);
      if(n===2||n===3){
        const bad=cold(r);bad.book.actor.cantrips[0]='sapping-sting';
        assert.throws(()=>X.rebuild(lib,bad));
        bad.policy.books.push('tce');assert.throws(()=>X.rebuild(lib,bad));
        const Training=require('../campaign/dm-spell-training.cjs');
        const input=cold(r);input.policy.books.push('tce');
        const e={kind:'long-rest',actor,cls:'wizard',level:n,edition:lib.edition,complete:true,
          serial:1,authorized:true,consulted:true,formulas:true,bookAvailable:true};
        const selection={from:input.book.actor.cantrips[0],to:'sapping-sting'};
        if(n===2)assert.throws(()=>Training.practice(lib,input,e,selection));
        else{
          const active=Training.practice(lib,input,e,selection);
          const [choice]=X.query(lib,paired(cold(active)),actor,selection.to).routes;
          assert.deepEqual([choice.stat,choice.rank,choice.mode],['int',0,'cantrip']);
          assert.equal(active.practice.formula,selection.to);
          assert.throws(()=>Training.practice(lib,input,{...e,complete:false},selection));
          assert.throws(()=>Training.practice(lib,active,e,selection));
          for(const patch of [{serial:0},{kind:'advance'},{formula:'light'},{level:2}]){
            assert.throws(()=>X.rebuild(lib,{...active,practice:{...active.practice,...patch}}));
          }
          rows.push({actor,group,id:selection.to,level:n,rank:0,mode:'cantrip',
            training:'formulas',history:sha(active)});
        }
      }
      for(const spell of [id,ritual,n===4?'sapping-sting':null].filter(Boolean)){
        const rank=lib.lookup(spell).level,mode=spell===ritual?'ritual':rank?'slot':'cantrip';
        const cost=Number(mode==='slot');
        const [q,...rest]=X.query(lib,h,actor,spell).routes;
        assert.deepEqual([q.rank,q.mode,q.stat,q.cost,rest.length],[rank,mode,'int',cost,0]);
        const profile=X.project(lib,cold(h),cold(q));
        if(!cost)assert.deepEqual(A.spend(profile,q),profile);
        if(n>1)assert.deepEqual(X.query(lib,prev,actor,spell).routes,[]);
        if(mode!=='ritual'||school==='chronurgy')rows.push({
          actor,group:mode==='ritual'?'ritual-wizard':group,id:spell,level:n,rank,mode,history:sha(r)});
      }
    }
  }
  return rows;
}

function tally(rows,select){
  const result={};
  for(const row of rows){const id=select(row);result[id]=(result[id]||0)+1}
  return result;
}
function compare(results){
  const index=prior('1.6/r8/origins.json'),groups=require('../campaign/dm-spell-grants.json').groups;
  const sources=new Map(index.rows.map(row=>[row.id,{class:row.kind,review:row.routes[0].kind,records:[]}]));
  assert.equal(index.edition,lib.edition);assert.equal(index.inputs['campaign/dm-spell-grants.json'],L.digest);
  assert.equal(sources.size,649);assert.equal(sources.size,groups.length);
  const keys=new Map(groups.map(g=>[g.id,g]));
  function join(group,record){
    const entry=sources.get(group);
    assert(entry&&['candidates','conditional'].includes(entry.review),group);
    if(!entry.records.includes(record))entry.records.push(record);
  }
  function pair(rows,fields){
    const keys=rows.map(t=>JSON.stringify([t.actor,...fields.map(k=>t[k])]));
    assert.equal(new Set(keys).size,rows.length,fields.join('/'));
    const bySeat=seats.map(a=>rows.filter(t=>t.actor===a)
      .map(t=>JSON.stringify(fields.map(k=>t[k]))).sort());
    assert.equal(bySeat[0].length*2,rows.length);
    assert.deepEqual(bySeat[0],bySeat[1]);
  }
  for(const [table,rows] of Object.entries(results)){
    if(table==='balances'){
      pair(rows,['cls','pool','id','level','trace']);continue;
    }
    pair(rows,['group','origin','id','at','cls','rank','stat','mode','level','cost','training','channel']);
    for(const row of rows){
      const group=row.group||row.origin.split('/')[0];
      const t=keys.get(group).routes;
      assert(t.some(x=>x.spells.includes(row.id)),group+'/'+row.id);
      join(group,table+(row.channel?'/'+row.channel:''));
    }
  }
  const lists=prior('2.4/r21/sets.json'),lineage=prior('2.6/r23/results.json'),
    earned=prior('1.6/r6/earned.json'),swaps=prior('2.4/r13/swaps.json'),illusion=prior('2.5/r13/books.json');
  for(const doc of [lists,lineage,earned]){
    assert.equal(doc.edition,lib.edition);
    assert.equal(doc.grants||doc.revision,L.digest);
  }
  pair(earned.rows,['id','ref','acquired','cls','ranks','ritual']);
  assert.equal(earned.rows.length,958);
  let grants=0;
  for(const row of earned.rows){
    const [g,n]=row.ref.split('/'),r=keys.get(g).routes[Number(n)-1],s=lib.lookup(row.id);
    assert(r.spells.includes(row.id)&&r.min<=row.acquired);
    assert.deepEqual(row.ranks,s.level?Array.from({length:8-s.level},(_,i)=>i+s.level):[0]);
    assert.equal(row.ritual,s.tags.includes('ritual'));
    grants+=row.ranks.length+Number(row.ritual);
    join(g,'earned-r6');
  }
  assert.equal(new Set(earned.rows.map(x=>x.id)).size,479);assert.equal(grants,4116);
  pair(lineage.rows,['group','id','level','rank','ability']);
  assert.equal(lineage.rows.length,lineage.routeCount);
  for(const x of lineage.rows)join(x.group,'lineage-r23');
  pair(lists.rows,['id','choice','steps']);
  assert.equal(lists.rows.length,lists.variants*2);
  for(const x of lists.rows)join(x.id,'sets-r21');
  const books=lists.checks.filter(t=>t.school);
  pair(books,['school','level','id']);
  for(const x of books)join('xml-'+x.school,'school-r21');
  pair(swaps,['name','from','to']);
  for(const x of swaps)join('sorcerer-swap-'+x.name,'swaps-r13');
  pair(illusion,['prior','choice']);
  assert(illusion.every(r=>r.choice==='minor-illusion'||r.prior));
  join('subclass-phb-wizard-illusion','books-r13');
  for(const [file,key] of [['2.7/r3/balances.json',null],['2.7/r12/paid.json',null],['2/r9/access.json','rows']]){
    const table=prior(file),rows=key?table[key]:table;
    const actors=tally(rows,x=>x.actor);
    assert.equal(actors.hero,actors.ally);assert(actors.hero);
  }
  const joined=[...sources].map(([id,t])=>({id,...t,status:t.records.length?'sampled':
    t.review==='held'?'held':t.review==='aliases'?'alias':'no-sample'}));
  const missing=joined.filter(t=>t.status==='no-sample');
  return {totalsByOrigin:tally(joined,x=>x.status),missing:tally(missing,x=>x.class),origins:joined,
    prior:{earned:earned.rows.length,spellCount:479,fundingChoices:grants,sets:lists.rows.length,
      lineage:lineage.rows.length,school:books.length,swaps:swaps.length,illusion:illusion.length}};
}
function run(){
  const results={boundaries:boundaries(),balances:changes(),supplements:supplements(),books:books(),
    personal:personal(),features:features(),inventory:inventory(),scrolls:scrolls(),cards:cards()};
  const joined=compare(results);
  const inputs={};
  for(const f of ['1.6/r8/origins.json','1.6/r6/earned.json','2.4/r13/swaps.json','2.5/r13/books.json',
    '2.4/r21/sets.json','2.6/r10/eligibility.json','2.6/r23/results.json','2.7/r3/balances.json',
    '2.7/r12/paid.json','2/r9/access.json','2.8/r3/boundaries.json']){
    inputs[f]=sha(fs.readFileSync(path.join(base,f)));
  }
  return {revision:24,edition:lib.edition,grants:L.digest,inputs,
    totals:Object.fromEntries(Object.entries(results).map(([t,rows])=>[t,rows.length])),
    featureChannels:tally(results.features,t=>t.channel),...joined,results};
}
module.exports={source,fixture,draw,run};
if(require.main===module){
  const result=run(),json=JSON.stringify(result)+'\n';
  if(process.argv.includes('--write')){
    const dest=path.join(base,'2.8/r24');
    fs.mkdirSync(dest,{recursive:true});
    fs.writeFileSync(path.join(dest,'eligibility.json'),json,{flag:'wx'});
  }
  console.log(JSON.stringify({tables:result.totals,features:result.featureChannels,
    origins:result.totalsByOrigin,missing:result.missing,sha256:sha(json)}));
}
