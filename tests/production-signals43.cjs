// Public two-cell fixtures. Recreate the reader's offer, reserve, confirm and
// control switch boundaries without loading adventure source data or saves.
'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {Characters:C}=require('../campaign/game-runtime.cjs');
const E=require('../campaign/dm-house-events43.cjs');
const signals=require('../campaign/session-signals43.cjs');
const powers=require('../campaign/session-powers43.cjs').create(E);
const K=C.creator2,copy=structuredClone;
function speaker(cls='wizard',material=true,innate=false){
  let d=K.defaults(cls);
  if(innate)d=K.adjust({...d,origin:'Elf'});
  d.picks[innate?'origin-cantrip':'class-cantrips'][0]='message';
  if(!material||innate){
    d.picks['gear-mode']=['funds'];
    d.picks['gear-buy-1']=[material?'components':'wand'];
  }
  return K.adjust(d);
}
function scene(hero,ally='fighter'){
  const get=d=>typeof d==='string'?K.defaults(d):d;
  const partyBuild=K.party(get(hero),{...get(ally),name:'Pip'});
  const s=E.start({inventory:{entry:'fixture'}},{play:'public-signals',seed:9,partyBuild});
  s.members.hero.position=[1,0,0];s.members.ally.position=[1,0,1];
  s.members.ally.light={kind:'torch',until:900};
  return s;
}
function offers(s,api=powers,material=true){
  const before=copy(s),out=[];
  api.options(s,(op,key,label,verb)=>{
    if(key.signal)out.push({op,key,label,verb,mode:null});
  },material);
  assert.deepEqual(s,before);
  for(const c of out){
    assert.equal(c.op,'ability');assert.equal(c.verb,'ability');assert(c.label.length<120);
  }
  return out;
}
function pick(s,id,signal='together'){
  const c=offers(s).find(x=>x.key.id===id&&x.key.signal===signal);
  assert(c,id+' '+signal);
  return c;
}
function reject(s,c,api=powers){
  const before=copy(s),rows=[];
  assert.throws(()=>api.perform(s,c,rows));
  assert.deepEqual(before,s);assert.deepEqual(rows,[]);
}
function confirm(s,c){
  const {history,...body}=copy(s),rows=[],other=[];
  body.revision++;
  assert(offers(body).some(entry=>require('node:util').isDeepStrictEqual(entry,c)));
  const again=JSON.parse(JSON.stringify(body));
  powers.perform(body,c,rows);
  powers.perform(again,JSON.parse(JSON.stringify(c)),other);
  assert.deepEqual(again,body);assert.deepEqual(other,rows);
  assert.deepEqual(body.sheets,s.sheets);assert.equal(body.grouped,s.grouped);
  assert.deepEqual(body.dice,s.dice);assert.equal(body.actor,s.actor);
  assert.equal(rows.length,1);assert.deepEqual(rows[0].audience,[s.actor,c.key.target]);
  assert.equal(rows[0].target,c.key.target);
  assert.equal(rows[0].cause,'personal.'+c.key.id);
  E.saveLines(body,rows);
  for(const k of ['hero','ally'])assert.equal(body.members[k].lines.at(-1),rows[0].line);
  for(const key of Object.keys(s))if(!Object.hasOwn(body,key))delete s[key];
  Object.assign(s,body,{history:history.concat([{},{}]),revision:body.revision+1});
  return rows[0];
}
function transfer(s){
  s.actor=s.actor==='hero'?'ally':'hero';s.revision++;s.history.push({});
}
test('Message opens exactly one voluntary whispered answer for the other character',()=>{
  const s=scene(speaker('bard'));
  const c=pick(s,'message');assert.match(c.label,/Pip.*6s.*Switch next to reply/);
  const sent=confirm(s,c);
  assert.equal(s.clock,6);assert.match(sent.line,/Shall we stay together/);
  assert.equal(offers(s).some(a=>a.key.id==='message-reply'),false);
  reject(s,c);
  transfer(s);
  assert.deepEqual(offers(s).map(a=>a.key.signal),['agree','later']);
  const chosen=pick(s,'message-reply','later'),other=pick(s,'message-reply','agree');
  assert.match(chosen.label,/Same round · 0s/);
  const reply=confirm(s,chosen);
  assert.match(reply.line,/Pip.*decide later/);
  assert.equal(s.clock,6);assert(!s.whisper);assert.deepEqual(offers(s),[]);
  reject(s,other);reject(s,chosen);
});
test('injury requests account for reduced maximum HP and a reply never grants healing',()=>{
  const s=scene('fighter',speaker());
  transfer(s);s.sheets.ally.hp--;s.members.ally.drain=1;
  assert.deepEqual(offers(s).map(x=>x.key.signal),['together']);
  s.members.ally.drain=0;
  const c=pick(s,'message','healing'),hp=s.sheets.ally.hp;
  assert.equal(c.key.target,'hero');
  s.sheets.ally.hp++;reject(s,c);s.sheets.ally.hp--;
  confirm(s,c);transfer(s);
  assert.deepEqual(offers(s).map(a=>a.key.signal),['heard','moment']);
  confirm(s,pick(s,'message-reply','heard'));
  assert.equal(s.sheets.ally.hp,hp);
});
test('reply closes on elapsed time, other decisions, position change, cancellation or an invalid party',()=>{
  const start=scene(speaker());
  confirm(start,pick(start,'message'));transfer(start);
  const reply=pick(start,'message-reply','agree');
  for(const edit of [
    s=>s.clock++,s=>s.revision++,s=>s.revision+=2,
    s=>s.members.hero.position=[1,1,1],s=>s.members.ally.position=[1,1,0],
    s=>s.members.hero.place='next',s=>s.members.ally.position=[2,0,1],
    s=>s.members.hero.status='dead',s=>s.sheets.ally.hp=0,s=>s.members.hero.fallen='prone',
    s=>s.members.ally.emerged=true,s=>s.world.smoke=['fixture'],s=>s.fight={},
    s=>s.world.returning=true,s=>s.pursuit={},s=>s.pending=reply
  ]){
    const s=copy(start);edit(s);assert.deepEqual(offers(s),[]);reject(s,reply);
  }
  const s=copy(start);transfer(s);transfer(s);assert.deepEqual(offers(s),[]);reject(s,reply);
});
test('actual actor, adjacency, visibility, grant and material checked before speaking',()=>{
  const s=scene(speaker()),c=pick(s,'message');
  const api=signals.create(E,()=>true);
  for(const bad of [
    {...c,label:'invented'}, {...c,op:'give'}, {...c,verb:'step'}, {...c,mode:'free'},
    ...[{target:'hero'},{target:'npc'},{signal:'unauthorized'},{at:99},{turn:7},
      {id:'message-reply'},{amount:1}].map(edit=>({...c,key:{...c.key,...edit}}))
  ])reject(s,bad,api);
  assert.deepEqual(offers(s,api,false),[]);
  for(const denied of [signals.create(E,()=>false),...['hero','ally'].map(seat=>
    signals.create({...E,canSee:(_,k)=>k!==seat},()=>true))]){
    assert.deepEqual(offers(s,denied),[]);reject(s,c,denied);
  }
  const shifted=copy(s);shifted.members.ally.position=[1,1,1];reject(shifted,c);
  const spent=copy(s);
  spent.members.hero.spentGrant=s.sheets.hero.inventory.find(i=>i.type==='components').id;
  assert.deepEqual(offers(spent),[]);reject(spent,c,api);
  assert.deepEqual(offers(scene('wizard')),[]);
  assert.deepEqual(offers(scene(speaker('wizard',false,true))),[]);
  for(const cls of ['fighter','wizard']){
    const innate=scene(speaker(cls,true,true));
    confirm(innate,pick(innate,'message'));
  }
});
test('Awakened Mind is one-way and specific to the Great Old One',()=>{
  const d=K.defaults('warlock');d.picks['class-subclass']=['great-old-one'];
  const s=scene(K.adjust(d));
  const c=pick(s,'awakened-mind');
  assert.equal(offers(s,signals.create(E,()=>true),false).length,1);
  confirm(s,c);transfer(s);
  assert.equal(s.clock,6);assert(!s.whisper);assert.deepEqual(offers(s),[]);
  reject(scene('warlock'),c);
});
test('only matching secret languages can convey a phrase, Cant requires four speech beats',()=>{
  for(const [cls,id,seconds] of [['rogue','thieves-cant',24],['druid','druidic',6]]){
    const s=scene(cls,cls),c=pick(s,id);
    assert(c.label.endsWith(seconds+'s'));
    confirm(s,c);assert.equal(s.clock,seconds);assert(!s.whisper);
    transfer(s);confirm(s,pick(s,id));assert.equal(s.clock,2*seconds);
    for(const mixed of [scene(cls),scene('fighter',cls)]){
      assert.deepEqual(offers(mixed),[]);reject(mixed,c);
    }
  }
});
