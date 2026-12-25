// Deterministic, synthetic practice encounters only. No rendering, device or save files.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const R = require('../game/encounter.js');
const clone = value => JSON.parse(JSON.stringify(value));
const actor = (s,id='pc') => s.actors.find(a=>a.id===id);
const pick = (s,type,target) => {
  const command=R.choices(s).find(c=>c.type===type && (!target || c.target===target));
  assert(command,'Missing legal '+type+' for '+s.active);
  return command;
};
function act(s,...actions) {
  for(const type of actions) s=R.step(s,pick(s,type));
  return s;
}
function go(s,q,r) {
  return R.choices(s).find(c=>c.type==='move' && c.path.at(-1).q===q && c.path.at(-1).r===r);
}

test('classic browser script and CommonJS produce equivalent data without a clock or renderer',()=>{
  const script=fs.readFileSync(require.resolve('../game/encounter.js'),'utf8');
  const other=vm.runInNewContext(script+'\nEncounterRules');
  const options={heroes:2,foes:3,seed:91,pcName:'Juniper'};
  assert.deepEqual(clone(other.create(options)),R.create(options));
  const s=R.create(options);
  assert.equal(actor(s).name,'Juniper');
  assert.equal(s.cells.length,39);
  for(const bad of [{heroes:4},{foes:0},{pcMaxHp:0},{pcHp:11},{pcName:'<tag>'},
                    {rules:{speed:-1}},{draws:[21]},{draws:[0]}]) {
    assert.throws(()=>R.create(bad));
  }
});

test('d20 checks handle modifier, threshold ties, advantage, disadvantage and critical results',()=>{
  assert(R.check([8],3,11).success);
  assert(!R.check([8],2,11).success);
  assert(R.check([3,20],-5,21,'advantage').critical);
  assert(!R.check([20,1],20,1,'disadvantage').success);
  assert.throws(()=>R.check([8],0,10,'advantage'));
  assert.throws(()=>R.check([0],0,10));
  const s=act(R.create({draws:[20,1,20]}),'spark');
  assert.equal(actor(s,'foe1').hp,1);
  assert.equal(s.rolls.at(-1).critical,true);
});

test('initiative ties are stable, budgets spend once and illegal input leaves no changes',()=>{
  const s=R.create({heroes:2,foes:2,draws:[8,9,9,9]});
  assert.deepEqual(s.order,['pc','ally1','foe1','foe2']);
  const guard=pick(s,'guard'), dash=pick(s,'dash');
  const before=clone(s);
  assert.throws(()=>R.step(s,{...guard,actor:'foe1'}));
  assert.throws(()=>R.step(s,{...guard,type:'pulse',target:'foe1'}));
  assert.throws(()=>R.step(s,{...guard,rev:1}));
  assert.throws(()=>R.step(s,{...guard,hp:900}));
  assert.deepEqual(s,before);
  let next=R.step(s,guard);
  assert.equal(R.step(next,guard),next);
  assert.throws(()=>R.step(next,dash),/Conflicting/);
  assert.throws(()=>R.step(next,{...dash,id:'different'}),/Stale/);
  next=act(next,'dash');
  assert.deepEqual([actor(next).action,actor(next).bonus,actor(next).steps],[false,false,6]);
  assert(!R.choices(next).some(c=>['dash','guard','spark'].includes(c.type)));
  next=act(next,'end','end','end','end');
  assert.deepEqual([next.active,next.round,next.turns],['pc',2,5]);
  assert.deepEqual([actor(next).action,actor(next).bonus,actor(next).steps],[true,true,4]);
  assert.deepEqual(actor(next).effects,[]);
  assert.deepEqual(s,before);
});

test('movement previews leave state intact and cannot cross walls, occupied hexes or overspend',()=>{
  const s=R.create(), before=clone(s);
  const center=go(s,0,0);
  assert.equal(center.cost,3);
  assert(!go(s,0,1));
  assert(!go(s,2,0));
  assert(!go(s,0,3));
  assert.throws(()=>R.step(s,{...center,cost:1}));
  for(const path of [[{q:0,r:0}],[{q:0,r:1}],[{q:2,r:0}],[],[{q:1,r:1},{q:0,r:-2}]])
    assert.throws(()=>R.step(s,{...center,path}));
  assert.deepEqual(s,before);
  const next=R.step(s,center);
  assert.deepEqual([actor(next).q,actor(next).r,actor(next).steps],[0,0,1]);
  assert(pick(next,'pulse'));
  assert.equal(go(next,0,-2),undefined);
});

test('a blocked board denies casts and pursues no unseen target, then stops at the practice bell',()=>{
  const cells=R.arena();
  for(const c of cells) if(c.r===0)c.wall=true;
  let s=R.create({cells,rules:{rounds:2}});
  assert(!R.visible(s,actor(s),actor(s,'foe1')));
  assert(!R.choices(s).some(c=>['spark','pulse','negotiate'].includes(c.type)));
  assert.throws(()=>R.step(s,{...pick(s,'guard'),type:'spark',target:'foe1'}));
  for(let i=0;i<30&&!s.outcome;i++) {
    const cmd=R.ai(s);
    assert(!cmd.target);
    s=R.step(s,cmd);
  }
  assert.equal(s.outcome,'withdrawal');
  assert.equal(s.round,2);
  assert.equal(R.ai(s),null);
  assert.deepEqual(R.choices(s),[]);
});

test('Guard spends one reaction on a hit, interrupts the spell and refreshes on the next own turn',()=>{
  let s=R.create({foes:2,draws:[20,15,8,19,20,19]});
  s=act(s,'guard','end','spark');
  assert.equal(s.rolls.at(-1).mode,'disadvantage');
  assert.equal(actor(s).hp,10);
  assert.equal(actor(s,'foe1').hp,7);
  assert(!actor(s).reaction);
  assert.deepEqual(actor(s).effects,[]);
  s=act(s,'end');
  s=R.step(s,go(s,-1,1));
  s=act(s,'spark');
  assert.equal(s.rolls.at(-1).mode,'normal');
  assert.equal(actor(s).hp,6);
  s=act(s,'end');
  assert(actor(s).reaction);
});

test('Pulse limits movement only for one activation. A teammate benefits from a pending slow',()=>{
  let s=R.create({heroes:2,draws:[20,14,7,12,1,13]});
  s=R.step(s,go(s,0,0));
  s=act(s,'pulse','end');
  assert.deepEqual(actor(s,'foe1').effects,['slow']);
  s=R.step(s,go(s,-1,-1));
  s=act(s,'spark');
  assert.equal(s.rolls.at(-1).mode,'advantage');
  assert.equal(s.rolls.at(-1).natural,13);
  assert.equal(s.outcome,'victory');
  s=R.create({draws:[20,1,12]});
  s=act(R.step(s,go(s,0,0)),'pulse','end');
  assert.equal(actor(s,'foe1').steps,2);
  assert.deepEqual(actor(s,'foe1').effects,[]);
  s=act(s,'end','end');
  assert.equal(actor(s,'foe1').steps,4);
});

test('a fallen actor is skipped and a Guard counter can end the active turn',()=>{
  let s=R.create({foes:2,draws:[20,13,5,20]});
  s=R.step(s,go(s,0,0));
  s=R.step(s,pick(s,'pulse','foe1'));
  assert.equal(actor(s,'foe1').hp,0);
  assert.equal(act(s,'end').active,'foe2');
  s=R.create({heroes:2,pcHp:1,safeguard:false,draws:[8,1,20,17,19]});
  s=act(s,'guard','end','spark');
  assert.equal(actor(s).hp,0);
  assert.equal(s.active,'ally1');
  assert.equal(s.outcome,null);
});

test('safeguard, healing, defeat and voluntary endings have independent outcomes',()=>{
  for(const safeguard of [true,false]) {
    let s=R.create({safeguard,pcHp:1,draws:[1,20,20,20]});
    s=act(s,'spark');
    assert.equal(actor(s).safeguard,0);
    assert.equal(actor(s).hp,safeguard?1:0);
    if(safeguard) {
      s=act(s,'end','mend');
      assert.equal(actor(s).hp,5);
      assert.equal(actor(s).mends,0);
      assert(!R.choices(s).some(c=>['dash','mend'].includes(c.type)));
      s=act(s,'end','spark');
    }
    assert.equal(s.outcome,'defeat');
    assert.equal(s.active,null);
  }
  assert.equal(actor(act(R.create({pcHp:9}),'mend')).hp,10);
  assert.equal(act(R.create(),'withdraw').outcome,'withdrawal');
  assert.equal(act(R.create({draws:[20,5,12]}),'negotiate').outcome,'negotiated');
  const failed=act(R.create({draws:[20,5,11]}),'negotiate');
  assert.equal(failed.outcome,null);
  assert(!actor(failed).action);
});

test('replay at differing render rates, with save/reload and repeated requests, preserves every outcome',()=>{
  const options={seed:71,heroes:2,foes:3};
  let expected=R.create(options);
  while(!expected.outcome && expected.rev<500) expected=R.step(expected,R.ai(expected));
  assert(expected.outcome);
  for(const fps of [24,60,120]) {
    let result=R.create({...options,draws:expected.rolls.flatMap(r=>r.dice)});
    let cursor=0;
    // Commands become due at fixed times. Frame count is external to the rules.
    for(let frame=0;cursor<expected.history.length;frame++) {
      if(frame/fps<cursor*.117)continue;
      const command=expected.history[cursor++];
      result=R.restore(clone(result));
      const after=R.restore(clone(R.step(result,command)));
      assert.equal(R.step(after,command),after);
      result=after;
    }
    assert.deepEqual(result,expected);
  }
  for(const mutate of [s=>s.order.reverse(),s=>s.actors[0].hp=-1,s=>s.actors[0].q=99,
    s=>s.rolls[0].total++,s=>s.history.pop(),s=>s.actors[0].effects.push('bogus'),
    s=>s.actors[0].steps=Number(!s.actors[0].steps),s=>s.log.push('Invented outcome')]) {
    const copy=clone(expected);
    mutate(copy);
    assert.throws(()=>R.restore(copy));
  }
});

test('seeded practice balance and engine timing sample',()=>{
  const rows=[];
  for(const [heroes,foes,safeguard] of [[1,1,false],[1,1,true],[1,2,true],[2,2,true],[3,3,true]]) {
    const runs=100;
    const results={victory:0,defeat:0,withdrawal:0,negotiated:0,stalls:0};
    const times=[];
    let turns=0,mends=0,saves=0;
    for(let seed=1;seed<=runs;seed++) {
      let s=R.create({seed,heroes,foes,safeguard});
      while(!s.outcome && s.rev<600) {
        const start=performance.now();
        s=R.step(s,R.ai(s));
        times.push(performance.now()-start);
      }
      if(s.outcome) results[s.outcome]++;
      else results.stalls++;
      turns+=s.turns;
      mends+=1-actor(s).mends;
      saves+=Number(safeguard)-actor(s).safeguard;
    }
    assert.equal(results.stalls,0);
    assert.equal(results.victory+results.defeat+results.withdrawal,runs);
    times.sort((a,b)=>a-b);
    rows.push({heroes,foes,safeguard,runs,...results,meanTurns:turns/runs,mends,saves,
      p95DecisionMs:Number(times[Math.floor(times.length*.95)].toFixed(3))});
  }
  console.table(rows);
});
