'use strict';
const {Area:A,AreaPlay:P,AreaStore:S,area:a,disk}=require('./area-lib.cjs');
const {test}=require('node:test'),assert=require('node:assert/strict');
const blank=()=>{const {digest,...body}=A.copy(a);return body};
const play=(area=a)=>{
 const d=disk(),start=S.open(d);
 start.commit(S.add(start.data,S.fresh(area)));
 return {d,get s(){return S.open(d).current.play},send(action){
   const v=S.open(d),c=P.request(area,v.current.play,action);
   const receipt=v.send(c);
   const after=d.rows.slice();
   assert.deepEqual(S.open(d).send(c),receipt);
   assert.deepEqual(d.rows,after);
   return receipt;
 }};
};
test('story clock accepts only explicit ticks, resolves ties once, cancels scheduled effects and bounds recurrence',()=>{
 const body=blank(),clock=body.clock;
 clock.limit=7;
 clock.schedule=['wave','gull'].map(id=>({id,at:1,interval:2,until:5,text:'You hear a '+id+'.',cancelOn:id==='wave'?'fact.signal':null}));
 const area=A.read(A.pack(body)),r=play(area);
 assert.equal(r.s.tick,0);assert.deepEqual(r.s.scheduled,[]);
 r.send({verb:'advance',amount:1});
 assert.deepEqual(r.s.scheduled.map(x=>x.id),['gull','wave']);
 r.send({verb:'take',id:'item.token'});r.send({verb:'show',id:'event.show'});
 r.send({verb:'advance',amount:9});
 assert.equal(r.s.ended,7);assert.equal(r.s.tick,10);
 assert.deepEqual(r.s.scheduled.map(x=>[x.id,x.at]),[['gull',1],['wave',1],['gull',3],['gull',5]]);
 assert.throws(()=>r.send({verb:'advance',amount:1,unit:'seconds'}));
 const x=clock.schedule[0];
 for(const change of [{interval:0},{interval:-1},{trigger:'wave'},{at:8},{cancelOn:'wave'}]){
   Object.assign(clock.schedule,{0:{...x,...change}});assert.throws(()=>A.pack(body));
 }
 clock.limit=9999;clock.schedule=[{...x,until:9000}];assert.throws(()=>A.pack(body));
});
test('refusal leaves no partial transfer or private disclosure and repeat after 40 intervening commits returns exact reply',()=>{
 const r=play(),d=r.d;
 r.send({verb:'take',id:'item.token'});
 const c=P.request(a,r.s,{verb:'show',id:'event.show'}),original=d.rows.slice();
 for(const fault of ['throw','deny']){
   const v=S.open({...d,write(){if(fault==='throw')throw Error('simulated capacity');return false}});
   assert.throws(()=>v.send(c));assert.deepEqual(d.rows,original);
 }
 const interrupted=S.open({...d,write(i,old,text){d.write(i,old,text);throw Error('simulated exit after commit')}});
 assert.throws(()=>interrupted.send(c));
 const delivered=S.open(d).send(c);
 assert.equal(r.s.known.hero.length,1);assert.equal(r.s.known.ally.length,0);
 for(let i=0;i<40;i++)r.send({verb:'ask',text:'Where am I?'});
 assert.deepEqual(S.open(d).send(c),delivered);
 assert.throws(()=>S.open(d).send({...c,id:'stale'}));assert.equal(r.s.revision,42);
 const both=d.rows.slice();
 const other=play();other.send({verb:'switch'});
 d.rows[0]=other.d.rows[0];assert.throws(()=>S.open(d));
 d.rows[0]=both[0];assert.equal(S.open(d).current.play.revision,42);
});
test('one-way crossing, observer stays behind, private speaker, no fabricated time or unsupported action',()=>{
 const body=blank();body.clock=null;body.events=body.events.filter(e=>e.on!=='deadline');
 body.routes[0].back=null;
 const b=A.read(A.pack(body)),r=play(b);
 r.send({verb:'ask',text:'I promise to ask before I leave.'});r.send({verb:'confirm'});
 r.send({verb:'go',id:'route.ladder'});
 assert.throws(()=>r.send({verb:'go',id:'route.ladder'}));
 assert.throws(()=>r.send({verb:'advance',amount:1}));assert.equal(r.s.tick,0);
 r.send({verb:'switch'});r.send({verb:'talk',id:'npc.tess'});
 assert(!JSON.stringify(P.view(b,r.s)).includes('promise to ask'));
 assert.equal(P.speaker(b,r.s,'npc.tess').memories.length,1);
});
test('failure after chosen draw can be retried once and backup preserves the exact pending choice',async()=>{
 const body=blank();body.events.push({id:'check.look',at:body.entry,on:'check',fact:'fact.signal',skill:'Insight',dc:14,label:'Study the keeper'});
 const scene=A.read(A.pack(body)),r=play(scene);
 r.send({verb:'check',id:'check.look'});
 const saved=S.open(r.d).current,pass='disposable recovery';
 assert.equal(saved.play.rolls.length,0);
 const restored=await S.restore(await S.backup(saved,pass),pass,[scene]);
 const d=disk(),v=S.open(d);v.commit(S.add(v.data,restored));
 const cmd=P.request(scene,restored.play,{verb:'confirm'});
 const x=v.send(cmd),y=r.send(cmd.action);
 assert.deepEqual(x,y);assert.deepEqual(r.s.rolls,v.current.play.rolls);
 assert.deepEqual(S.open(d).send(cmd),y);assert.equal(S.open(d).current.play.rolls.length,1);
});
