// Read only the reviewed derived JSON on stdin. No input fields, identifiers,
// saved histories or raw diagnostics leave this process.
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const {Area:A,AreaPlay:P,AreaStore:V,Square:S,Characters:C,DMTactics:D,DMLink:L,
  createTactics}=require('../campaign/game-runtime.cjs');
const {open}=require('../campaign/dm-decisions.cjs');
const map=require('../campaign/square.json');
const area=A.read(A.pack({format:1,campaign:'beacon-watch',area:'quay',revision:1,rules:'5e-2014',
  title:'Beacon Watch',entry:'quay',places:[{id:'quay',name:'Watch post',text:'Look around.'}],
  items:[],people:[],routes:[],events:[],facts:[],clock:null,
  encounter:{at:'quay',label:'Explore the watch',map}}));
const play='ca'.repeat(12),seed=10804;
const slot=board=>({area,board,draft:'',play:P.create(area,{play,seed:board.startSeed,rng:2})});
const ctx=board=>({play,actor:D.owner(board),revision:board.revision});
const propose=read=>open({mode:'board',read,text:'Inspect the field'});
const count={typed:0,denied:0,advanced:0};
let stage='definition validation';
function reject(fn){assert.throws(fn);count.denied++}
function choose(c,label){
  const rows=c.packet.choices.filter(r=>r.label===label);
  assert.equal(rows.length,1);
  return c.review(JSON.stringify({version:1,nonce:c.packet.nonce,mode:'board',index:rows[0].index}));
}
const step=(b,c)=>S.step(map,b,c);
const activate=b=>step(b,{kind:'engage'});
const direct=(b,intent)=>step(b,{kind:'tactic',actorId:'hero',intent});
const pick=(b,aim)=>direct(b,{kind:'aim',aim});
const shot={target:'guardian'},combo={targets:['guardian']},move={cell:{q:3,r:2}};
const targeted=x=>Object.hasOwn(x,'target')||Object.hasOwn(x,'targets');
function compare(board,action,x,label,cost,points){
  stage='typed selection '+(count.typed+1);
  const snapshot=A.canonical(board),c=ctx(board);
  assert.equal(c.actor,'hero');
  const controller=createTactics(S.map(map).adapter(board));
  const preview=controller.preview(board.battle,{action,...x});
  assert(!preview.reason);
  let current=slot(board);
  const channel=propose(()=>current);
  assert(!channel.packet.choices.some(o=>/^(End Turn|Confirm|Cancel)$/i.test(o.label)));
  const review=choose(channel,label),abandoned=choose(channel,label),stale=choose(channel,label);
  assert.equal(review.preview.actor,c.actor);
  assert.equal(review.preview.cost,cost);
  assert.equal(review.preview.detail,preview.text);
  abandoned.cancel();reject(()=>abandoned.confirm());
  const text=D.propose(map,board,c,{text:label});
  assert.equal(text.kind,'proposal');assert.equal(text.cost,cost);
  assert.equal(text.preview,preview.text);
  assert(text.confirm);
  const decline=D.resolve(map,board,c,text,false);
  assert.equal(decline.board,board);assert.equal(decline.receipt,null);
  assert.equal(A.canonical(board),snapshot);
  const base=targeted(x)?pick(board,{action}):board;
  const staged=pick(base,{action,...x});
  const result=direct(staged,{kind:'confirm'});
  const typed=D.resolve(map,board,c,text,true),approved=review.confirm();
  assert.deepEqual(typed.board,result);
  assert.deepEqual(approved.board,result);
  assert.deepEqual(approved.receipt,typed.receipt);
  assert.equal(typed.receipt.cost,cost);
  assert.equal(typed.evidence.input.text,label);
  assert.equal(approved.evidence.input.guided.label,label);
  assert.equal(approved.evidence.input.guided.text,'Inspect the field');
  assert.equal(result.actors.hero.moxie,board.actors.hero.moxie-points);
  assert.equal(result.actors.ally.hp,board.actors.ally.hp);
  if(cost.startsWith('Bonus action')){
    assert(board.battle.units.hero.bonus);
    assert(!result.battle.units.hero.bonus);
    assert.equal(result.battle.units.hero.action,board.battle.units.hero.action);
  }else if(cost==='Action'){
    assert(board.battle.units.hero.action);assert(!result.battle.units.hero.action);
  }else if(cost==='Extra attack'){
    assert.equal(result.battle.units.hero.extra,board.battle.units.hero.extra-1);
  }else if(action==='move'){
    assert.equal(board.battle.units.hero.move-result.battle.units.hero.move,preview.cost);
  }
  stage='replay and revalidation';
  reject(()=>review.confirm());
  reject(()=>D.resolve(map,board,{...c,actor:'ally'},text,true));
  reject(()=>D.resolve(map,board,c,{...text,cost:'Free'},true));
  current=V.advanceBoard(current,result,approved.evidence);
  V.inspect(structuredClone(current),true);
  reject(()=>stale.confirm());
  reject(()=>D.resolve(map,result,ctx(result),text,true));
  assert.equal(A.canonical(board),snapshot);
  count.typed++;
  return result;
}
function checkBoard(draft){
  const b=S.create(map,seed,draft.cls,draft);
  assert.equal(b.actors.hero.level,5);
  stage='actor and host restrictions';
  let selected=slot(b);
  const old=choose(propose(()=>selected),'Go upstairs');
  selected=slot(step(b,{kind:'select',actorId:'ally'}));
  assert.equal(D.owner(selected.board),'ally');
  reject(()=>old.confirm());
  const remote=s=>L.task(slot(s),'Go challenge the beast',[area.digest],'tactical');
  assert(remote(S.create(map,seed,'wizard')).request.choices.length>=2);
  reject(()=>remote(b));
  reject(()=>open({mode:'story',read:()=>slot(b),text:'Inspect the field'}));
  const battle=activate(b);
  reject(()=>remote(battle));
  const bonus='Bonus action',spent=bonus+' · 1 Moxie';
  const dash=compare(battle,'stick',{},'Stick and Move · Dash',spent,1);
  assert.equal(dash.battle.units.hero.move,2*battle.battle.units.hero.move);
  compare(battle,'dig',{},'Dig Deep',bonus,0);
  const boosted=compare(battle,'brace',{},'Brace Up',spent,1);
  assert(boosted.actors.hero.tempHp>0);
  const price=createTactics(S.map(map).adapter(battle)).preview(battle.battle,{action:'move',...move}).cost;
  const near=compare(battle,'move',move,'Move to 3,2',price+' ft',0);
  const shove='Stick and Move · Shove Dire wolf';
  compare(near,'trip',shot,shove,spent,1);
  for(const phrase of [shove+' and attack','Stick and Move','Stick and Move · Dash now']){
    assert.equal(D.propose(map,near,ctx(near),{text:phrase}).kind,'clarify');
  }
  for(const [action,label] of [['grapple','Grapple'],['shove','Shove prone'],['haymaker','Haymaker']])
    compare(near,action,shot,label+' Dire wolf','Action',0);
  const first=compare(near,'strike',shot,'Attack Dire wolf','Action',0);
  compare(first,'strike',shot,'Attack Dire wolf','Extra attack',0);
  compare(first,'jab',shot,'Bonus strike Dire wolf',bonus,0);
  compare(first,'clinch',shot,'Bonus grapple Dire wolf',bonus,0);
  const end=compare(first,'one-two',combo,'The Old One-Two Dire wolf',spent,1);
  assert.equal(end.battle.units.hero.follow,null);
  assert(!D.view(map,end,ctx(end)).choices.some(o=>o.label.startsWith('One, Two, Three, Floor')));
  return b;
}
function linked(draft){
  stage='linked reader checks';
  const {createRules}=require('../campaign/production-rules.cjs');
  const rules=createRules(C),pack=draft.custom;
  const {digest,...base}=require('../campaign/autoplay-linked.cjs').floodgate();
  const allow={id:pack.id,revision:pack.revision,digest:A.hash(A.canonical(pack))};
  const test={id:'test',on:'check',skill:'Stealth',at:base.entry,label:'Avoid detection',dc:14,fact:'clue'};
  const fixture=ref=>A.read(A.pack({...base,heroes:{classes:[draft.cls],packs:[ref]},
    facts:[...base.facts,{id:'clue',text:'A mark on the door.',knows:[]}],events:[...base.events,test]}));
  const init=area=>P.create(area,{play,seed,rng:2,partyBuild:draft});
  reject(()=>init(fixture({...allow,revision:allow.revision+1})));
  reject(()=>init(fixture({...allow,digest:'0'.repeat(64)})));
  const area=fixture(allow),map=area.encounter.map;
  const board=S.create(map,seed,draft.cls,draft);
  for(const who of ['hero','ally']){
    let state=init(area);
    const act=(p,action)=>P.step(area,p,P.request(area,p,action),board);
    if(who==='ally')state=act(state,{verb:'switch'});
    const slot={area,play:state,board,draft:''};
    reject(()=>L.task(slot,'Inspect the door',[area.digest]));
    const ch=open({mode:'story',read:()=>slot,text:'Inspect the room'});
    const {mode,nonce,choices}=ch.packet;
    const row=choices.find(c=>c.label===test.label);
    const r=ch.review(JSON.stringify({mode,nonce,version:1,index:row.index}));
    assert.equal(r.preview.actor,who);
    const pending=P.step(area,state,r.confirm(),board);
    assert.deepEqual(pending.pending,act(state,{verb:'check',id:'test'}).pending);
    const done=act(pending,{verb:'confirm'});
    const receipt=rules.reader(board.actors[who],test,done.rolls[0]);
    assert.equal(receipt.dice,who==='hero'?1:2);
    assert.equal(receipt.success,done.known[who].includes('clue'));
    V.inspect({...slot,play:done},true);
    reject(()=>r.confirm());
  }
}
function prompts(draft){
  stage='triggering a real reaction';
  const found=new Set();
  function confirm(b,label,cost,accept){
    const c=ctx(b),p=b.battle.pending;
    assert.equal(c.actor,'hero');
    const before=A.canonical(b);
    const aim={kind:'react',accept};
    const directResult=direct(b,aim);
    const typed=D.propose(map,b,c,{text:label});
    assert.equal(typed.kind,'proposal');
    assert.equal(typed.cost,cost);
    assert.equal(D.resolve(map,b,c,typed,false).board,b);
    const answer=D.resolve(map,b,c,typed,true);
    assert.deepEqual(answer.board,directResult);
    let current=slot(b);
    const review=propose(()=>current);
    const result=choose(review,label),old=choose(review,label),cancel=choose(review,label);
    cancel.cancel();reject(()=>cancel.confirm());
    assert.equal(result.preview.actor,p.actorId);
    assert.equal(result.preview.cost,cost);
    assert.equal(result.preview.detail,typed.preview);
    reject(()=>D.resolve(map,b,{...c,actor:'ally'},typed,true));
    const done=result.confirm();
    assert.deepEqual(done.board,directResult);
    assert.deepEqual(done.receipt,answer.receipt);
    assert.equal(done.receipt.cost,cost);
    assert.equal(A.canonical(b),before);
    current=V.advanceBoard(current,done.board,done.evidence);
    V.inspect(structuredClone(current),true);
    reject(()=>result.confirm());reject(()=>old.confirm());
    reject(()=>D.resolve(map,done.board,ctx(done.board),typed,true));
    count.typed++;
    return done.board;
  }
  const terms={counter:['Cross Counter','Reaction · 2 Moxie'],
    'return-blow':['Strike back','Part of Cross Counter'],
    bloodied:['Bloodied but Unbowed','Reaction · Once per rest']};
  function comparePrompt(b){
    const key=b.battle.pending.kind;
    if(found.has(key))return;
    stage='reaction '+(found.size+1);
    const a=b.actors.hero;
    const no=confirm(b,'Pass','',false),yes=confirm(b,...terms[key],true);
    assert.equal(no.actors.hero.moxie,a.moxie);
    assert.equal(no.actors.hero.bloodied,a.bloodied);
    // Finishing the hostile turn may advance directly to this hero's turn.
    assert.equal(yes.battle.units.hero.reaction,yes.battle.active==='hero');
    if(key==='bloodied'){
      assert.equal(yes.actors.hero.bloodied,0);
      assert.equal(yes.actors.hero.moxie,C.profile(a).maxMoxie);
    }else assert.equal(yes.actors.hero.moxie,a.moxie-(key==='counter'?2:0));
    found.add(key);
  }
  for(let i=1;i<=24&&found.size<3;i++){
    let b=activate(step(S.create(map,i,draft.cls,draft),{kind:'wait'}));
    for(let n=0;n<32&&b.battle&&found.size<3;n++){
      const p=b.battle.pending;
      if(p){
        assert(Object.hasOwn(terms,p.kind));
        comparePrompt(b);
        if(p.kind==='counter'&&!found.has('return-blow')){
          const next=direct(b,{kind:'react',accept:true});
          if(next.battle?.pending?.kind==='return-blow')comparePrompt(next);
        }
        b=direct(b,{kind:'react',accept:false});
      }else{
        const actorId=b.battle.active;
        const intent=D.owner(b)?{kind:'act',aim:{action:'end'}}:{kind:'auto'};
        b=step(b,{kind:'tactic',actorId,intent});
      }
    }
  }
  assert.equal(found.size,3);
}
// Square only creates level 5 custom heroes. Exercise the actual advanced
// character through the ordinary higher-level controller without fabricating
// a board history, changing the loader or enabling a new proposal route.
function advanced(board,draft){
  stage='advanced actor';
  const hero=C.levelUp(board.actors.hero);
  assert.equal(hero.level,6);
  const profile=C.profile(hero);
  assert.equal(profile.followCost,1);
  reject(()=>S.create(map,seed,draft.cls,{...draft,level:6}));
  reject(()=>propose(()=>slot({...board,actors:{...board.actors,hero}})));
  const T=createTactics(S.map(map).adapter(board)),actors={...board.actors,hero};
  function drive(s,action,x,kind='act'){
    return T.step(s,'hero',{kind,aim:{action,...x}});
  }
  function checked(s,action,x,cost){
    const aim={action,...x},p=T.preview(s,aim);
    assert(!p.reason);
    const direct=drive(s,action,x);
    const selection=targeted(x)?drive(s,action,{},'aim'):s;
    const staged=drive(selection,action,x,'aim');
    assert.deepEqual(staged.rolls,s.rolls);
    assert.equal(staged.units.hero.moxie,s.units.hero.moxie);
    const cancelled=T.step(staged,'hero',{kind:'cancel'});
    assert.equal(cancelled.aim,null);
    assert.deepEqual(cancelled.units,s.units);
    const done=T.step(staged,'hero',{kind:'confirm'});
    assert.deepEqual(done.units,direct.units);
    assert.equal(done.seed,direct.seed);
    assert.equal(done.units.hero.moxie,s.units.hero.moxie-cost);
    assert.deepEqual(done.rolls.map(({command,...d})=>d),direct.rolls.map(({command,...d})=>d));
    reject(()=>T.step(done,'hero',{kind:'confirm'}));
    count.advanced++;
    return done;
  }
  stage='advanced follow-up';
  for(let n=seed;n<seed+500;n++){
    const start=T.create({...board,seed:n,actors},board.floor,{guardian:board.foe.hp});
    if(T.owner(start)!=='hero'||start.pending)continue;
    const close=drive(start,'move',move),hit=drive(close,'strike',shot);
    const test=drive(hit,'one-two',combo);
    if(!test.units.hero.follow)continue;
    const pair=checked(hit,'one-two',combo,1);
    assert.equal(pair.units.hero.follow,'guardian');
    reject(()=>drive(pair,'floor',{target:'ally'}));
    const last=checked(pair,'floor',shot,profile.followCost);
    assert.equal(last.units.hero.follow,null);
    reject(()=>drive(last,'floor',shot));
    return;
  }
  assert.fail('No eligible case');
}
try{
  const pack=A.parse(fs.readFileSync(0,'utf8'),65536,8);
  assert.equal(pack.format,'andnd-class-2');
  const original=A.canonical(pack),draft=C.defaults(pack.id,pack);
  C.validate(C.create(draft));
  for(const mutate of [p=>p.revision++,p=>p.options[0].name='Synthetic change']){
    const changed=structuredClone(draft);
    mutate(changed.custom);
    reject(()=>C.create(changed));
    reject(()=>S.create(map,seed,draft.cls,changed));
  }
  const board=checkBoard(draft);
  linked(draft);
  prompts(draft);
  advanced(board,draft);
  assert.equal(A.canonical(pack),original);
  console.log('PASS reviewed level 5 custom board,',count.typed,'exact label, direct aim and confirm, and one-use local review comparisons.');
  console.log('PASS each preview, cost, draw, owner and replayed board agrees. Changed definition or revision, actor swap, stale, cancelled, altered price and duplicate confirmations refused.');
  console.log('PASS only the public control permits a hosted action packet. No dispatch. Exact two typed conjunction labels accepted, compound and incomplete text declined.');
  console.log('PASS actual level 6 advancement,',count.advanced,'ordinary controller comparisons for the combination and its paid follow-up, with cancellation and wrong target controls.');
  console.log('PASS',count.denied,'negative assertions. All states synthetic and in memory.');
  console.log('LIMIT the custom square entry and typed review accept level 5 only. An injected advanced board is refused. Level 6 is verified only through the combat controller.');
  console.log('PASS all three triggered class prompts plus declines. Resource, actor and timing checked from authentic combat progress. Separate sheets and reaction controls under items 02 and 03.');
  console.log('PASS both linked actors with explicit policy, real reader, typed confirmation and shared receipt comparison. Mismatched policy and hosted export refused.');
}catch{
  console.error('FAIL reviewed trial during',stage);
  process.exitCode=1;
}
