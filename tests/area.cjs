'use strict';
const {Area:A,AreaPlay:P,AreaStore:S,AreaDM:D,Square,area:a,disk}=require('./area-lib.cjs');
const {test}=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {pkg,source,ferry}=require('../campaign/export-area.cjs');
const square=require('../campaign/square.json');
const event=(id,on,extra)=>({id,on,...extra});
const sample=()=>({format:1,campaign:'sample',area:'bay',revision:1,rules:'5e-2014',title:'Bay',entry:'bay',
 places:[{id:'bay',name:'Bay',text:'Watch the waves.'}],events:[],items:[],routes:[],people:[],facts:[],clock:null});
const pack=x=>A.read(A.pack(x));
const create=(area=a,seed=1)=>P.create(area,{play:'test',seed});
function play(area=a,seed=1){
 let s=create(area,seed);
 const send=x=>{
   const cmd=P.request(area,s,x);
   const next=P.step(area,s,cmd);
   assert.equal(P.step(area,next,cmd),next);
   s=A.parse(JSON.stringify(next),2097152,55);
   return s;
 };
 return {get s(){return s},send,do:(verb,id,...other)=>send({verb,...(id?{id}:{}),...other[0]}),
   act:verb=>{const {id}=P.options(area,s).find(o=>o.verb===verb);return send({verb,...(id?{id}:{})})},
   read:()=>P.view(area,s)};
}
test('source and edition approval, stable bytes, hashes, IDs, links and review-only exclusions',()=>{
 const p=pkg(),raw=ferry(p);
 assert.equal(raw,A.canonical(a));p.records.reverse();assert.equal(ferry(p),raw);
 assert.throws(()=>ferry(p,source()+' '));assert.throws(()=>ferry({...p,units:p.units.slice(1)}));
 p.sources[1].enabled=true;assert.throws(()=>ferry(p));
 assert(!/fingerprint|locator|supplement|Reed|Lantern Guild|height|distance|feet/i.test(raw));
 const {digest,...body}=A.copy(a);
 assert.equal(digest,crypto.createHash('sha256').update(A.canonical(body)).digest('hex'));
 for(const s of ['','a','🕯'.repeat(500),'x'.repeat(55),' '.repeat(120)])assert.equal(A.hash(s),crypto.createHash('sha256').update(s).digest('hex'));
 assert.equal(A.pack({...body,places:body.places.reverse()}),raw);
 body.clock.limit=4;assert.notEqual(pack(body).digest,digest);
 const g=A.index(body);assert(g.into.get('npc.tess').includes('event.show'));
 for(const to of ['deleted','item.token'])assert.throws(()=>A.pack({...body,routes:[{...body.routes[0],to}]}),/route.ladder.to/);
 assert.throws(()=>A.pack({...body,places:body.places.slice(1)}));
 assert(Object.isFrozen(a.routes[0]));assert.throws(()=>{a.title='change'});
});
test('bounded parsing, closed schema, unreachable gates and unsupported grids never activate',()=>{
 const x=sample(),good=pack(x);
 for(const doc of ['{"a":1,"a":2}','{"a":1,"\\u0061":2}','{"a":1e999}','["\\uD800"]',
   '['.repeat(22)+']'.repeat(22),' '.repeat(524289),'{"__proto__":{}}'])assert.throws(()=>A.parse(doc));
 for(const change of [{format:2},{rules:'unknown'},{places:[]},{clock:{limit:3}},{grid:'hex'},{events:[event('e','eval',{})]},
   {encounter:{at:'bay',label:'Gate',map:{...square,feet:0}}}])assert.throws(()=>pack({...x,...change}));
 assert.throws(()=>A.read(JSON.stringify({...good,title:'changed'})));
 const gated={...x,places:[...x.places,{id:'other',name:'Beyond',text:'Beyond.'}],
    routes:[{id:'way',from:'bay',to:'other',label:'Veiled gate',back:null,needs:['secret']}],
    events:[event('look','inspect',{at:'other',label:'Search',fact:'secret'})],facts:[{id:'secret',text:'Code',knows:[]}]};
 assert.throws(()=>pack(gated),/Unreachable/);gated.events[0].at='bay';const b=pack(gated),run=play(b);
 assert(!JSON.stringify(run.read()).includes('Veiled gate'));run.act('inspect');
 assert(JSON.stringify(run.read()).includes('Veiled gate'));assert(!('clock' in run.read()));
});
test('private teaching, manual guesses, exclusive custody, party reports, both directions and endings',()=>{
 const r=play();assert.equal(P.speaker(a,r.s,'npc.tess').knowledge.length,1);
 r.act('take');r.do('switch');assert(!r.read().actions.some(o=>o.verb==='take'));
 const before=r.read();r.do('switch');r.act('show');assert.equal(r.read().facts.length,1);
 r.do('switch');assert.deepEqual(r.read(),before);
 assert(!/twice|short|fact.signal|Reed|ring/i.test(JSON.stringify(r.read())));
 r.act('go');assert(!r.read().people.length);r.do('advance',null,{amount:2});
 r.do('ring','event.ring',{pattern:'l'});assert.equal(r.s.ending,null);
 r.do('ring','event.ring',{pattern:'ss'});assert.equal(r.s.ending,'event.ring');
 r.act('go');r.do('advance',null,{amount:6});assert.equal(r.s.ending,'event.ring');assert.equal(r.s.tick,8);
 r.do('switch');r.do('report',null,{fact:'fact.signal'});r.do('switch');assert.equal(r.read().facts.length,1);
 for(const amount of [3,7]){
   const lost=play();lost.act('take');lost.do('advance',null,{amount});lost.act('go');
   assert.equal(lost.s.ending,'event.divert');assert.equal(lost.s.ended,3);
   assert.throws(()=>lost.do('ring','event.ring',{pattern:'ss'}));assert.throws(()=>lost.do('advance',null,{amount:0}));
 }
});
test('verified write, stale client, denied write, conflict, previous generation, corrupted pair and isolation',()=>{
 const d=disk(),v=S.open(d);v.commit(S.add(v.data,S.fresh(a)));
 const old=S.open(d),cmd=P.request(a,v.current.play,{verb:'take',id:'item.token'}),h=v.send(cmd);
 const again=S.open(d);assert.deepEqual(again.send(cmd),h);assert.equal(again.revision,2);
 assert.throws(()=>old.send(cmd));const after=d.rows.slice();
 for(const q of [{actor:'ally'},{head:1},{play:'other'},{action:{verb:'switch'}}])assert.throws(()=>again.send({...cmd,...q}));
 assert.deepEqual(d.rows,after);
 const denied=S.open({...d,write:()=>false});assert.throws(()=>denied.send(P.request(a,denied.current.play,{verb:'show',id:'event.show'})));
 assert.deepEqual(d.rows,after);
 v.commit(S.add(v.data,S.fresh(pack(sample()))));assert.equal(v.data.slots[0].play.revision,1);
 assert.equal(v.current.play.revision,0);d.rows[0]='broken';assert(S.open(d).recovered);assert.equal(S.open(d).revision,2);
 d.rows[1]='broken';assert.throws(()=>S.open(d));
});
test('5e check modifiers, equality, both results and die replay, unsupported skill, draw and payment',()=>{
 const x=sample();
 x.facts=[{id:'f',text:'A trail.',knows:[]},{id:'g',text:'No trail.',knows:[]}];
 x.items=[{id:'fare',name:'Coin',at:'bay'}];
 x.events=[event('spot','check',{label:'Search',at:'bay',skill:'Perception',dc:10,fact:'f'}),
  event('table','draw',{at:'bay',label:'Choose',results:['f','g']}),event('cost','pay',{at:'bay',label:'Spend',item:'fare',fact:'g'})];
 const b=pack(x);let seen=new Set(),table=new Set();
 for(const seed of [0,1,2,9713,9716]){
   const r=play(b,seed);r.act('check');assert.equal(r.s.rolls.length,0);r.act('cancel');
   r.act('check');r.act('confirm');const {value,success,add}=r.s.rolls[0];
   assert.equal(add,5);assert.equal(success,value+add>=10);seen.add(Math.sign(value+add-10));
   assert.throws(()=>r.do('check','spot'));r.act('draw');r.act('confirm');table.add(r.s.rolls[1].value);
 }
 assert.equal(seen.size,3);assert.equal(table.size,2);
 const r=play(b);r.act('take');r.act('pay');r.act('confirm');assert.equal(r.s.owners.fare,null);assert.equal(r.s.tick,0);
 x.events[0].skill='Unknown';assert.throws(()=>pack(x));
});
test('content pinning and explicit compatible rename retain receipts, incompatible clock or route refused',()=>{
 const slot=S.fresh(a);slot.play=P.step(a,slot.play,P.request(a,slot.play,{verb:'take',id:'item.token'}));
 const {digest,...doc}=A.copy(a);doc.revision++;doc.title='The Crossing';
 const upgrade=S.upgrade(slot,pack(doc));assert.deepEqual(upgrade.play.owners,slot.play.owners);
 assert.equal(upgrade.play.history[0].line,slot.play.history[0].line);
 assert.throws(()=>S.upgrade(slot,a));doc.clock.limit++;assert.throws(()=>S.upgrade(slot,pack(doc)));
});
test('offline DM separates questions, ambiguity, actions, speech, private exact recall and writer handoff',()=>{
 const r=play(),ask=text=>r.send({verb:'ask',text});
 for(const q of ['Can I climb?','“I climb”','I take it']){ask(q);assert(!r.s.pending);assert.equal(r.s.at.hero,a.entry)}
 ask('I climb');assert(r.s.pending);r.act('confirm');const direct=play();direct.act('go');assert.deepEqual(r.s.at,direct.s.at);
 r.act('go');ask('I promise to return at dawn.');r.act('confirm');
 const old=P.request(a,r.s,{verb:'switch'});
 r.send({verb:'handoff',writer:'chat'});assert.throws(()=>P.step(a,r.s,old));
 for(let n=0;n<33;n++)ask('What can I see?');
 r.send({verb:'handoff',writer:'app'});r.act('talk');assert(r.read().journal.at(-1).line.includes('at dawn'));
 assert.equal(P.speaker(a,r.s,'npc.tess').memories[0].words,'I promise to return at dawn.');
 r.do('switch');assert(!JSON.stringify(r.read()).includes('at dawn'));
 assert.throws(()=>P.step(a,r.s,old));assert.equal(r.s.tick,0);assert(!r.s.rolls.length);
 const packet=D.packet(r.read(),'once','I climb');
 for(const body of [{token:'old',index:1},{token:'once',index:500},{token:'once',index:0,effect:'award'}])
   assert.throws(()=>D.proposal(packet,JSON.stringify(body),'once'));
 assert.equal(D.proposal(packet,'{"token":"once","index":0}','once'),r.read().actions[0].label);
});
test('portable encrypted restore preserves a pending decision, rejects tampering and wrong content',async()=>{
 const b=S.fresh(a);b.play=P.step(a,b.play,P.request(a,b.play,{verb:'ask',text:'I climb'}));
 const pass='test fixture only';const bytes=await S.backup(b,pass);
 assert(!/Tess|climb|Pier/.test(bytes));assert.deepEqual(await S.restore(bytes,pass,[a]),b);
 await assert.rejects(S.restore(bytes,pass+'x',[a]));await assert.rejects(S.restore(bytes,pass,[]));
 const wire=JSON.parse(bytes);wire.data=(wire.data[0]==='A'?'B':'A')+wire.data.slice(1);
 await assert.rejects(S.restore(JSON.stringify(wire),pass,[a]));
});
test('a measured expedition resumes the same initiative and cells and rejects a changed topology',()=>{
 const b=pack({...sample(),encounter:{at:'bay',label:'To the watch',map:square}});
 const d=disk(),v=S.open(d),slot=S.fresh(b);
 slot.play.seed=slot.play.random=1;
 slot.board=Square.step(square,Square.create(square,1,'wizard'),{kind:'engage'});
 v.commit(S.add(v.data,slot,'board'));assert.deepEqual(S.open(d).current.board,slot.board);
 const altered=A.copy(slot);altered.board.positions.hero.q+=1;
 assert.throws(()=>S.inspect(altered));
});
