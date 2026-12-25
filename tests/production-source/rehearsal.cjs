'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const {Area:A,AreaPlay:P,Square:S,AreaStore:B,Characters:C,DMRules:R}=require('../../campaign/game-runtime.cjs');
const {rehearsal}=require('../../campaign/production-source/interactions.cjs');
const clone=structuredClone;
const totals={refusals:0,restores:0,checks:0,events:0,profiles:0,traits:0,actorMoves:0,
  gates:0,storySteps:0,boardSteps:0,records:0,independentTotals:0};
function denied(fn){assert.throws(fn);totals.refusals++;}
function reader(intro,area,journey,tests){
  const a=A.read(A.pack(area));
  const entered=new Set(),directions=new Set(),talked=new Set(),taken=new Set(),checks=new Set();
  const expected=intro.routes.flatMap(r=>[r.from+'>'+r.to,r.to+'>'+r.from]);
  const turns=new Set();
  for(const slot of [journey.end,...tests.map(x=>x.snapshot)]){
    B.inspect(clone(slot),true);
    const before=JSON.stringify(slot);
    totals.records++;
    const b=slot.area,s=slot.play;
    let state=P.create(b,{seed:s.seed,play:s.play,rng:s.rng});
    const bad=clone(slot);bad.play.history[0].audience.push('outsider');
    denied(()=>B.inspect(bad,true));
    const wrong=clone(slot);wrong.board.revision++;
    denied(()=>S.validate(b.encounter.map,wrong.board));
    for(const h of s.history){
      const actor=state.actor,from=state.at[actor];
      const cmd=P.request(b,state,h.action,h.id);
      entered.add(from);
      const visible=P.options(b,state);
      const hidden=intro.routes.find(r=>r.needs.length&&[r.from,r.to].includes(from)
        &&!state.sharedRoutes.includes(r.id)&&!r.needs.every(k=>state.known[actor].includes(k)));
      if(hidden){
        assert(!visible.some(x=>x.id===hidden.id));
        denied(()=>P.step(b,state,P.request(b,state,{verb:'go',id:hidden.id}),slot.board));
      }
      for(const other of b.people.filter(p=>p.at!==from))assert(!visible.some(x=>x.id===other.id));
      const next=P.step(b,state,cmd,slot.board);
      assert.deepEqual(next.history.at(-1),h);
      assert.deepEqual(P.step(b,next,cmd,slot.board),next);
      denied(()=>P.step(b,next,{...cmd,id:cmd.id+"x"},slot.board));
      if(h.action.verb==='go')directions.add(from+'>'+next.at[actor]);
      if(h.action.verb==='talk')talked.add(h.action.id);
      if(h.action.verb==='take'){
        taken.add(h.action.id);
        assert.equal(next.owners[h.action.id],actor);
        denied(()=>P.step(b,next,P.request(b,next,h.action),slot.board));
      }
      if(h.action.verb==='check'){
        checks.add(h.action.id);
        const cancel=P.step(b,next,P.request(b,next,{verb:'cancel'}),slot.board);
        assert.equal(next.rolls.length,cancel.rolls.length);
        assert.deepEqual(cancel.known,state.known);
        assert.deepEqual(P.options(b,cancel),visible);
      }
      state=next;
      totals.storySteps++;
    }
    assert.deepEqual(state,s);
    assert.deepEqual(P.view(b,state),P.view(b,s));
    S.validate(b.encounter.map,clone(slot.board));
    totals.boardSteps+=slot.board.history.length;
    turns.add(slot.board.outcome);
    assert.equal(before,JSON.stringify(slot));
  }
  assert.equal(entered.size,16);
  assert.deepEqual([...directions].sort(),expected.sort());
  assert.deepEqual([...turns].sort(),['defeat','victory','withdrawal']);
  assert.equal(taken.size,4);assert.equal(talked.size,2);assert.equal(checks.size,4);
  assert.equal(a.digest,tests[0].snapshot.area.digest);
  const untouched=P.create(a,{play:'fresh',seed:42,rng:2});
  assert.equal(untouched.known.hero.length,0);
  for(const r of intro.routes.filter(r=>r.from!==a.entry&&r.to!==a.entry)){
    denied(()=>P.step(a,untouched,P.request(a,untouched,{verb:'go',id:r.id})));
  }
  Object.assign(totals,{directions:directions.size,locations:entered.size,carried:taken.size,speakers:talked.size});
}

const hero=R.fromCharacter(C,C.intro('wizard','hero'),{tools:['trained-tools']});
const ally=R.fromCharacter(C,C.intro('fighter','ally'));
const command=(s,v,verb,extra={})=>({request:'op'+s.revision,revision:s.revision,verb,actor:v.actor,visit:v.id,...extra});
function run(scope,faces,expected){
  let api=rehearsal(scope),s=api.start();
  for(const [index,v] of scope.visits.entries()){
    const q=command(s,v,'prepare');
    denied(()=>api.send(s,{...q,actor:'ally'}));
    denied(()=>api.send(s,{...q,claim:'extra'}));
    let n=api.send(s,q);
    assert.deepEqual(api.send(n,q),n);
    const cancel=api.send(n,command(n,v,'cancel'));
    assert.deepEqual(cancel.knowledge,s.knowledge);
    assert.deepEqual(cancel.roster,s.roster);
    let cp=api.checkpoint(n);
    api=rehearsal(scope);
    n=api.restore(cp.text,cp.head);
    totals.restores++;
    denied(()=>api.restore(cp.text+' ',cp.head));
    const cmd=command(n,v,'resolve',{faces:faces[index]});
    denied(()=>api.send(n,{...cmd,faces:[30]}));
    s=api.send(n,cmd);
    assert.deepEqual(api.send(s,cmd),s);
    assert.equal(s.entries.at(-1).result.success,expected[index]);
    const cp2=api.checkpoint(s);
    assert.deepEqual(rehearsal(scope).restore(cp2.text,cp2.head),s);
    totals.restores++;
    const bad=clone(s);bad.outcomes.push({actor:'ally',fact:'tamper'});
    denied(()=>api.checkpoint(bad));
    denied(()=>rehearsal({...scope,play:'foreign'}).restore(cp2.text,cp2.head));
    assert.deepEqual(api.observations(s,'ally'),[]);
    totals.events++;
  }
  return s;
}

function visit(id,at,rule,unit=null){
  const evidence={actor:{},scene:{}};
  const conditions=unit?unit.template.effect.all:rule.all;
  for(const p of conditions){
    if(typeof p==='string')evidence.actor[p]=true;
    else evidence[p.subject][p.key]=p.is;
  }
  return {id,actor:'hero',at,source:unit?.id??null,case:rule,evidence,witnesses:[],transition:null};
}
function controls(scope){
  const v=scope.visits[0];
  const bad=badScope=>{
    const api=rehearsal(badScope);
    api.send(api.start(),command(api.start(),v,'prepare'));
  };
  for(const side of ['actor','scene'])for(const name of Object.keys(v.evidence[side])){
    for(const invalid of [undefined,0,!v.evidence[side][name]]){
      const copy=clone(scope),o=copy.visits[0].evidence[side];
      if(invalid===undefined)delete o[name];else o[name]=invalid;
      denied(()=>bad(copy));
    }
    totals.gates++;
  }
  const other=clone(scope);other.visits[0].at='wrong';
  denied(()=>bad(other));
}

function runCases(intro,profiles){
  for(const rule of intro.cases){
    const scope={play:'trial',revision:intro.revision,persons:[hero,ally],units:[],
      visits:[visit('event',rule.place,rule)]};
    controls(scope);
    if(rule.kind==='tool'){
      const raw=clone(scope);raw.persons[0].tools=[];
      const api=rehearsal(raw);
      denied(()=>api.send(api.start(),command(api.start(),raw.visits[0],'prepare')));
    }
    if(rule.check){
      const q=rule.check, sheet=C.profile(C.intro('wizard','hero'));
      const mod=rule.kind==='tool'?sheet.mods[q.ability]+sheet.proficiency:sheet.skills[q.skill];
      for(const pass of [false,true]){
        const face=q.dc-mod-(pass?0:1);
        const s=run(scope,[[face]],[pass]);
        assert.equal(s.entries.at(-1).result.total,pass?q.dc:q.dc-1);
        assert.equal(s.knowledge.length+s.outcomes.length,pass?1:0);
        totals.independentTotals++;
      }
      totals.checks++;
    }else run(scope,[[]],[true]);
  }
  for(const template of profiles.profiles){
    const u={id:'first',at:'near',template}, twin={id:'second',at:'near',template};
    const scope={play:'actors',revision:profiles.revision,persons:[hero,ally],units:[u,twin],visits:[]};
    const move=(id,from,to,remaining)=>({id,at:from,actor:'hero',source:null,case:null,
      evidence:{},witnesses:['second'],transition:{unit:'first',from,to,remaining}});
    const out=move('depart','near','far',template.hp-1),back=move('return','far','near',template.hp-1);
    back.witnesses=[];
    const s=run({...scope,visits:[out,back]},[[],[]],[true,true]);
    assert.equal(s.roster[0].hp,template.hp-1);
    assert.equal(s.roster[1].hp,template.hp);
    assert.equal(s.roster[0].at,'near');
    assert.equal(s.roster[1].memories.length,1);
    assert.equal(s.roster[0].memories.length,0);
    totals.actorMoves+=2;totals.profiles++;
    const duplicate=clone(scope);duplicate.units[1].id='first';duplicate.visits=[out];
    denied(()=>rehearsal(duplicate));
    const stopped={...scope,visits:[{...out,transition:{...out.transition,remaining:0}},back]};
    const api=rehearsal(stopped);
    let state=api.start();state=api.send(state,command(state,out,'prepare'));
    state=api.send(state,command(state,out,'resolve',{faces:[]}));
    denied(()=>api.send(state,command(state,back,'prepare')));
    if(template.effect){
      const v=visit('source','near',null,u);
      v.witnesses=['second'];
      scope.visits=[v];
      controls(scope);
      const q=template.effect.check,p=C.profile(C.intro('wizard','hero'));
      const mod=q.kind==='skill'?p.skills[q.skill]:p.saves[q.ability];
      for(const pass of [false,true]){
        const state=run(scope,[[q.dc-mod-(pass?0:1)]],[pass]);
        const branch=template.effect[pass?'onPass':'onFail'];
        assert.equal(state.outcomes[0]?.fact,branch?.fact);
        assert.equal(state.entries.at(-1).result.total,q.dc-(pass?0:1));
        assert.equal(state.knowledge.length,0);
        assert.deepEqual(state.roster[0].uses,['source']);
        assert.deepEqual(state.roster[1].uses,[]);
        totals.independentTotals++;
      }
      totals.traits++;
    }
  }
}
try{
  const {intro,profiles,area,journey,trials}=JSON.parse(fs.readFileSync(0,'utf8'));
  reader(intro,area,journey,trials);
  runCases(intro,profiles);
  console.log(JSON.stringify(totals));
}catch(error){
  const where=String(error.stack).match(/rehearsal\.cjs:(\d+):/g);
  console.error('Private rehearsal failed at test line '+(where?.join(",")??'unknown'));
  process.exitCode=1;
}
