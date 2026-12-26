'use strict';
// Real, disposable Mine advance and combat. The second fixture starts the
// original landing with an earned sheet, without changing House awards.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const camp=id=>require('../campaign/'+id+'.cjs');
const C=camp('game-runtime').Characters,K=C.house43.creator;
const powers=camp('character-build/mystic/powers'),T=camp('encounter-turns');
const E=camp('dm-house-events43'),B=camp('dm-house-battle43');
const soul='exp-soul-reaper',bite='exp-souleater',harvest='exp-soul-harvest';
const draft=K.party(K.adjust({...K.defaults('mystic'),origin:'Elf',picks:{
  'mystic-order':['faceless'],'mystic-disciplines':[soul]}}),K.adjust({...K.defaults('paladin'),origin:'Elf'}));
const plain=x=>JSON.parse(JSON.stringify(x));
const tier=mode=>powers.tiers.find(t=>t.power===soul&&t.mode===mode);
const profile=(s,k='hero')=>C.profile(s.sheets[k]);
function journey(){
  const f=require('../tools/architecture_audit/code/journey54.cjs').fixture({partyBuild:draft,seed:2});
  f.train();
  f.reach('mine-den-patrol-charge');
  const s=f.state.play,g=s.fight,foe=camp('shared-world/index').catalog().profiles[g.id];
  assert.equal(s.actor,'hero');
  assert.equal(s.sheets.hero.level,5);
  assert(profile(s).mystic.powers.find(v=>v.id===soul).supported.includes(bite));
  const goblin=T.observer(g,foe,0);
  assert.deepEqual([goblin.chaSave,goblin.conSave],[-1,0]);
  const changed=structuredClone(g);changed.profiles[0].scores.cha++;
  assert.equal(T.observer(changed,foe,0).chaSave,undefined);
  assert(!f.offers().some(a=>a.target?.mode===bite));
  assert.deepEqual(f.offers().filter(a=>a.target?.mode===harvest&&a.target.key===0)
    .map(v=>v.target.cost),tier(harvest).levels[4]);
  const move=f.offers().find(x=>x.target?.action==='move'&&g.origins.some(q=>
    Math.max(Math.abs(q[1]-x.target.key[1]),Math.abs(q[2]-x.target.key[2]))===1));
  f.act(move);
  const offered=f.offers().find(v=>v.target?.mode===bite);
  assert(offered);
  assert.equal(T.feet(f.state.play,'hero',offered.target.key),5);
  return {f,foe,offered};
}
function transactions({f,offered}){
  const dm=f.dm,start=f.state,head=dm.head(start),initial=start.play;
  const choose=(state,action)=>dm.choose(state,{head:dm.head(state),id:action.id});
  const op=(state,kind)=>dm.scene(state).actions.find(v=>v.op===kind);
  const pending=choose(start,offered);
  assert.match(op(pending,'confirm').label,/Souleater .*13d4 necrotic .*5 psi.*Refunded on kill/);
  assert.equal(pending.play.dice,initial.dice);
  assert.equal(pending.play.sheets.hero.resources.psi,27);
  const resumed=dm.restore(plain(pending),dm.head(pending));
  const cancelled=choose(resumed,op(resumed,'cancel'));
  assert.deepEqual(cancelled.play.fight,initial.fight);
  assert.deepEqual(cancelled.play.sheets,initial.sheets);
  assert.equal(cancelled.play.dice,initial.dice);
  const confirm=op(resumed,'confirm'),result=choose(resumed,confirm);
  assert.equal(result.play.sheets.hero.resources.psi,27);
  assert.equal(result.play.fight.hp[offered.target.key],0);
  assert(result.play.fight.used);
  assert(!dm.scene(result).actions.some(a=>a.target?.mode===bite));
  const receipts=dm.verifiedEffects(result).events.filter(e=>e.revision===result.play.revision);
  assert.deepEqual(receipts.filter(e=>['mystic.spend','mystic.refund'].includes(e.cause))
    .map(e=>[e.cause,e.target,e.data.amount]),[['mystic.spend','hero',5],['mystic.refund','hero',5]]);
  assert.throws(()=>choose(result,confirm));
  const cold=camp('dm-house43').open();
  assert.deepEqual(cold.restore(plain(result),dm.head(result)),result);
  const altered=plain(result);altered.play.sheets.hero.resources.psi--;
  assert.throws(()=>cold.restore(altered,dm.head(result)));
  assert.equal(dm.head(start),head);
  console.log('PASS Mine · actual prepare, level 5, approach, preview, cancel, resume, defeat, one refund and refusal of stale or altered records');
}
function room({f,foe,offered}){
  const target=offered.target.key,base=f.state.play,action=offered.target;
  const options=s=>{const rows=[];B.options(s,foe,(_,c,label)=>{
    if([harvest,bite].includes(c.mode)&&c.key===target)rows.push({c,label})});return rows};
  const advance=(s,cmd)=>{const rows=[];B.advance(s,s.fight,foe,cmd,rows,()=>{});return rows};
  const make=()=>structuredClone(base);
  const refuse=(s,cmd=action)=>{
    const prior=structuredClone(s);
    assert.throws(()=>advance(s,cmd));assert.deepEqual(s,prior);
  };
  for(const edit of [
    s=>s.sheets.hero.resources.psi=4,s=>s.fight.used=true,s=>s.fight.effects.hero.frozen=1,
    s=>s.fight.hp[target]=0,s=>s.fight.effects.hero.charmedBy=target,
    s=>s.fight.effects[T.foeId(target)]={invisible:true},
    s=>s.sheets.hero=K.actor(K.defaults('mystic'),'hero')
  ]){
    const s=make();edit(s);
    assert(!options(s).some(v=>v.c.mode===bite));refuse(s);
  }
  for(const props of [{cost:4},{cost:6},{key:'ally'},{refund:5},{recover:true}])refuse(make(),{...action,...props});
  const mode=powers.preview({level:5,limit:5,profile:{scores:{int:18}},learning:{disciplines:[soul]}},
    {id:soul,mode:bite,cost:5}).info.effect;
  assert.deepEqual(mode,{attack:'melee-spell',damage:{type:'necrotic',count:13,sides:4},psiRefundIfZero:5});
  // Derive the damage from the untouched dice stream. No substitution of
  // the tactical resolver, attack function, authorizer or dice source.
  for(const [seed,trait] of [[1,'miss'],[2,'normal'],[29,'critical'],[2,'resist'],[2,'immune'],[2,'vulnerable'],[2,'shield']]){
    const s=make(),g=s.fight,p=g.profiles[target],a=s.sheets.hero;
    s.seed=seed;a.resources.psi=5;
    p.hp=g.hp[target]=100;
    if(['immune','resist','vulnerable'].includes(trait))p[trait]=['necrotic'];
    if(trait==='shield')g.tempHp={[target]:100};
    const probe=structuredClone(s),face=E.die(probe);
    assert.equal(face,trait==='miss'?1:trait==='critical'?20:16);
    const rolled=Array.from({length:face===1?0:face===20?26:13},()=>E.die(probe,4)).reduce((a,b)=>a+b,0);
    const loss=['immune','shield'].includes(trait)?0:trait==='resist'?Math.floor(rolled/2):trait==='vulnerable'?rolled*2:rolled;
    const rows=advance(s,action);
    assert.equal(s.dice,probe.dice);assert.equal(g.hp[target],100-loss);
    assert.equal(a.resources.psi,0);assert(!rows.some(e=>e.cause==='mystic.refund'));
    assert(g.used&&!g.bonus);refuse(s);
  }
  for(const [hp,sides] of [[4,8],[3,12]])for(const cost of [4,5]){
    const s=make();s.fight.hp[target]=hp;
    const row=options(s).find(v=>v.c.mode===harvest&&v.c.cost===cost);
    assert(row.label.includes(cost+'d'+sides+' necrotic'));
    const probe=structuredClone(s),total=E.die(probe)-1;
    const dice=Array.from({length:cost},()=>E.die(probe,sides));
    const out=advance(s,row.c).find(e=>e.cause==='mystic.time-soul');
    assert.deepEqual(out.data.dice,dice);assert.equal(out.data.total,total);
    assert.equal(s.sheets.hero.resources.psi,27-cost);
  }
  for(const seat of ['hero','ally']){
    const s=make(),other=seat==='hero'?'ally':'hero';
    if(seat==='ally'){
      const hero=s.sheets.hero;
      let peer=K.actor(K.adjust({...K.defaults('mystic'),origin:'Elf',picks:hero.picks}),'ally');
      for(const step of hero.advances)peer=C.growth.apply(peer,step,{level:peer.level,queue:[{level:step.level,cause:'fixture',actor:seat}]});
      s.sheets.ally=peer;
      [s.members.ally.position,s.members.hero.position]=[s.members.hero.position,s.members.ally.position];
      s.actor=seat;s.fight.index=s.fight.order.indexOf(seat);
    }
    const a=s.sheets[seat],max=profile(s,seat).maxHp;
    s.seed=2;a.resources.psi=5;a.hp=max-7;s.members[seat].psychicFocus=soul;
    const untouched=structuredClone(s.sheets[other]);
    const cmd=options(s).find(v=>v.c.mode===bite&&v.c.recover).c;
    const rows=advance(s,cmd);
    assert(s.fight.bonus&&s.fight.used);assert.equal(a.hp,max);assert.equal(a.resources.psi,5);
    assert.deepEqual(rows.filter(r=>r.cause==='soul-reaper').map(r=>r.data.hp),[2]);
    assert.deepEqual(s.sheets[other],untouched);
  }
  console.log('PASS Room · 2 seats, low balance, unlearned and hidden refusals, miss, hit, crit, resistance, immunity, vulnerability, temporary HP, d8/d12, Recovery and focus cap');
}
function landing(){
  const dm=camp('dm-house43').open(),play='c'.repeat(32);
  const B=camp('dm-house-board43').bind(camp('combat-space').read().x.profiles.profiles.armor);
  const rooms=camp('dm-house-sources43').sources().rules.rooms;
  let state=dm.start({play,seed:1,partyBuild:draft});
  const pick=match=>{const c=dm.scene(state).actions.find(match);assert(c);state=dm.choose(state,{head:dm.head(state),id:c.id})};
  pick(c=>c.verb==='follow');
  for(const name of ['Portico','Foyer','Main hall','Upper hall','Third-floor landing']){
    pick(c=>c.verb==='go'&&rooms[c.destination].name===name);pick(c=>c.verb==='confirm');
  }
  const original=structuredClone(state.play);
  const offers=s=>{const list=[];B.options(s,(_,c)=>{if([harvest,bite].includes(c.mode))list.push(c)});return list};
  const old=dm.scene(state).actions.find(c=>c.target?.mode===harvest&&c.target.cost===2);
  pick(c=>c.id===old.id);pick(c=>c.verb==='confirm');
  const fresh=camp('dm-house43').open();
  assert.deepEqual(fresh.restore(plain(state),dm.head(state)),state);
  for(const level of [1,2,3,4,5]){
    if(level>1){
      const a=original.sheets.hero,step={level,picks:C.house43.level(a,level).picks};
      original.sheets.hero=C.growth.apply(a,step,{level:level-1,queue:[{level,cause:'fixture',actor:'hero'}]});
    }
    const s=structuredClone(original),f=s.fight;
    delete f.board;s.spatial=2;s.dice--;B.create(s,f);
    const list=offers(s);
    for(const mode of [bite,harvest])assert.deepEqual(list.filter(v=>v.mode===mode).map(c=>c.cost),tier(mode).levels[level-1]);
    if(level!==5)continue;
    // Preserve the pre-change menu inside the persisted legacy board.
    assert.deepEqual(f.board.units.hero.profile.mystic.powers.find(r=>r.id===soul).held,[bite]);
    for(const hp of [16,17])for(const cost of [4,5]){
      const q=structuredClone(s),board=q.fight.board;
      q.fight.hp[0]=board.units.guardian.hp=hp;
      const c=offers(q).find(c=>c.mode===harvest&&c.cost===cost);
      const first=board.rolls.length;
      B.advance(q,c,[]);
      assert.equal(q.sheets.hero.resources.psi,27-cost);
      assert.deepEqual(q.fight.board.rolls.slice(first).filter(r=>r.kind==='damage').map(r=>r.sides),Array(cost).fill(hp===16?12:8));
    }
    const cmd=list.find(c=>c.mode===bite);
    assert.throws(()=>B.advance(structuredClone(s),{...cmd,cost:3},[]));
    const reduced=structuredClone(s);reduced.sheets.hero.resources.psi=reduced.fight.board.units.hero.resources.psi=4;
    assert(!offers(reduced).some(c=>c.mode===bite));
    assert.throws(()=>B.advance(reduced,cmd,[]));
    for(const shield of [false,true]){
      const q=structuredClone(s),a=q.fight.board.units.hero;
      const armor=camp('combat-space').read().x.profiles.profiles.armor;
      const board=shield?camp('dm-house-board43').bind({...armor,immune:[...armor.immune,'necrotic']}):B;
      a.psychicFocus=q.members.hero.psychicFocus=soul;
      a.hp=q.sheets.hero.hp=a.maxHp-1;
      const rows=[],out=board.advance(q,offers(q).find(c=>c.mode===bite&&!c.recover),rows);
      assert.equal(q.sheets.hero.resources.psi,shield?22:27);
      assert.equal(q.sheets.hero.hp,shield?a.maxHp-1:a.maxHp);
      assert.equal(rows.filter(r=>r.cause==='mystic.refund').length,shield?0:1);
      assert.equal(q.fight.board.rolls.filter(r=>r.kind==='damage'&&r.sides===4).length,13);
      assert.equal(out==='victory',!shield);
    }
  }
  console.log('PASS Landing · historical 2-psi choice, cold restore, all five levels against source prices, half HP threshold and refund only on defeat');
}
if(require.main===module){
  const sample=journey();
  if(process.argv.includes('--phone'))phone(sample).catch(e=>{console.error(e);process.exitCode=1});
  else{transactions(sample);room(sample);landing()}
}

// Run with ANDND_AUDIT_53=1, the local Playwright runtime and --phone.
// The unmodified page and worker read an offline, disposable checkpoint.
async function phone({f,offered}){
  const {prepare}=require('../tools/architecture_audit/journey/fixture53.cjs');
  const {chromium}=require('playwright'),kit=await prepare();
  const {generation}=kit.pack.manifest,{play,seed,campaign}=f.input;
  const dm=f.dm,engine=camp('offline/sync/engine').bind(dm,generation);
  let raw=null;
  const store={read:()=>raw,write(id,prior,value){assert.equal(id,play);assert.equal(prior,raw);raw=value}};
  const client=camp('offline/sync/phone').open({dm,generation,store});
  const operation=n=>n.toString(16).padStart(32,'0');
  let cp=client.commit({op:'new',play,seed,campaign,draft,width:390,operation:operation(1)});
  for(const [n,choice] of f.commands.entries()){
    const {advance}=f.state.play.history[n],{stamp}=engine.inspect(cp);
    cp=client.commit({op:'choose',play,width:390,stamp,choice,routine:0,operation:operation(n+2),...(advance?{advance}:{})});
  }
  assert.equal(cp.snapshot.head,dm.head(f.state));
  const out=process.env.MYSTIC_SHOTS;
  if(out)fs.mkdirSync(out,{recursive:true,mode:0o700});
  const browser=await chromium.launch({executablePath:process.env.CHROME,
    args:['--disable-background-networking','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    for(const width of [320,390]){
      const {page:p,context}=await kit.install(browser,{raw,width,height:width===320?700:844,setup:c=>c.addInitScript(()=>{
        window.ZeroLink={ready:()=>true,cancel(){},send(){return false}};
        const Native=window.Worker;
        window.Worker=class extends Native{constructor(...args){
          super(...args);this.addEventListener('message',({data})=>{if(data.value?.actions)window.soulView=data.value});
        }};
      })});
      const errors=[];p.on('pageerror',e=>errors.push(e.message));
      const shot=async label=>{
        if(out)await p.screenshot({path:path.join(out,width+'-'+label+'.png')});
        assert.deepEqual(errors,[]);
      };
      p.setDefaultTimeout(16000);
      const tap=s=>p.locator(s).first().tap();
      const stats=()=>p.evaluate(()=>[soulView.revision,soulView.sheet.counters.find(v=>v.id==='psi').left,soulView.pending]);
      const ready=async revision=>{
        await p.waitForFunction(n=>window.soulView?.revision===n,revision);
        await p.locator('.ch-hud').waitFor();
      };
      try{
        let n=cp.revision;
        await tap('#session-resume-0');await ready(n);
        assert.deepEqual(await stats(),[n,27,false]);
        await tap('.ch-main');
        await p.locator('.ch-pick').filter({hasText:/^Soul Harvest/}).first().tap();
        const prices=p.locator('.ch-specific button').filter({hasText:/psi/});
        assert.equal(await prices.count(),5);
        await shot('prices');
        await prices.filter({hasText:/5 psi/}).tap();
        await tap('.ch-cancel');assert.deepEqual(await stats(),[n,27,false]);
        await tap('.ch-main');
        const strike=p.locator('.ch-pick').filter({hasText:/^Souleater/}).first();
        await strike.scrollIntoViewIfNeeded();
        assert.match(await strike.innerText(),/13d4 necrotic.*5 psi.*Refunded on kill/);
        await shot('action');
        await strike.tap();
        const unit=T.foeId(offered.target.key);
        await shot('target');
        await tap('.ct-card[data-unit="'+unit+'"].ch-legal');await ready(++n);
        assert.deepEqual(await stats(),[n,27,true]);
        await shot('confirm');
        await tap('.roll-prompt .ar-main:visible,.ch-options .ar-main:visible');await ready(++n);
        assert.deepEqual(await stats(),[n,27,false]);
        assert(!await p.evaluate(id=>soulView.combat.units.some(u=>u.id===id),unit));
        await shot('result');
        await p.reload();await tap('#session-resume-0');await ready(n);
        assert.deepEqual(await stats(),[n,27,false]);
        assert(!await p.evaluate(id=>soulView.combat.units.some(u=>u.id===id),unit));
        await shot('resumed');
        console.log('PASS '+width+' px · worker, 5 prices, cancel, reach, confirmation, defeat and reload');
      }catch(error){
        await shot('failure');
        console.error('Last surface:',await p.locator('body').innerText().then(v=>v.slice(0,400)));throw error;
      }finally{await context.close()}
    }
  }finally{await browser.close()}
}
