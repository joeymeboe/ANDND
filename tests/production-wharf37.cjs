// A separate public adventure, disposable storage and a locally approved
// class passed on stdin. Never print player data, even on assertion failures.
'use strict';
const a=require('node:assert/strict'),fs=require('node:fs');
const {Area:A,AreaPlay:P,AreaStore:V,Square:S,Characters:C}=require('../campaign/game-runtime.cjs');
const {memory}=require('../campaign/autoplay-linked.cjs');
const wharf=A.read(fs.readFileSync('examples/The-Mill-Bell-Wharf.andnd','utf8'));
const original=require('../campaign/mill-bell.cjs');
const slot=(area,partyBuild)=>({area,play:P.create(area,{seed:1410,play:'7'.repeat(24),partyBuild,rng:2}),board:null,draft:''});
function edit(change){
  const {digest,...body}=A.copy(wharf);
  change(body.journey.settlements);
  return A.read(A.pack(body));
}
function start(area,draft){
  const disk=memory(),map=area.encounter.map;
  let v=V.open(disk);
  v.commit(V.add(v.data,slot(area,draft)));
  const run={
    get b(){return v.current},get s(){return v.current.play},
    get local(){return P.view(area,this.s).local},
    act(verb,id){
      const cmd=P.request(area,this.s,id?{verb,id}:{verb});
      v.send(cmd);
      const revision=v.revision;
      v.send(cmd);a.equal(v.revision,revision);
    },
    reopen(){
      const old=v.data;
      v=V.open(disk);a(!v.recovered);a.deepEqual(v.data,old);V.inspect(v.current,true);
    },
    async move(){
      const raw=await V.backup(this.b);
      await a.rejects(()=>V.restore(raw,undefined,[original]));
      const saved=await V.restore(raw,undefined,[area]);
      a.deepEqual(saved,this.b);v=V.open(memory());v.commit(V.add(v.data,saved));
      V.inspect(v.current,true);
    },
    go(){
      this.act('go','link.1');this.act('confirm');
      if(this.s.trip)this.act('resume','link.1');
    },
    withdraw(){
      this.act('group');this.act('take','north.ticket');this.act('go','north.climb');
      this.act('go','link.2');this.act('confirm');this.act('go','south.path');
      const board=S.create(map,this.s.seed,draft.cls,draft);
      v.commit(V.update(v.data,{...this.b,board},'board'));
      const send=cmd=>{
        const next=S.step(map,this.b.board,{...cmd,revision:this.b.board.revision});
        v.commit(V.update(v.data,V.advanceBoard(this.b,next),'board'));
      };
      send({kind:'engage'});if(this.b.board.walk)send({kind:'finish'});
      const action=(action,args={})=>send({kind:'tactic',actorId:'hero',intent:{kind:'act',aim:{action,...args}}});
      action('dig');action('move',{cell:{q:2,r:3}});action('withdraw');
      a(!this.b.board.battle);v.commit({...v.data,mode:'read'});
      a(this.b.board.actors.hero.deep>0);
    }
  };
  return run;
}
async function verify(){
  const pack=JSON.parse(fs.readFileSync(0,'utf8')),draft=C.defaults('pugilist',pack);
  a.deepEqual(wharf,require('../campaign/mill-wharf.cjs'));a(P.canBuild(wharf,draft));
  a.throws(()=>edit(t=>t.push({...t[0],id:'overlap'})));
  a.throws(()=>edit(t=>t[0].places.push('missing')));
  a.throws(()=>edit(t=>t[0].public.push('missing')));
  a.throws(()=>edit(t=>t[0].public.push(t[0].public[0])));
  a.throws(()=>edit(t=>t[0].places=[]));
  a.throws(()=>slot(wharf,{...draft,custom:{...pack,revision:pack.revision+1}}));
  for(const r of [start(original,draft),start(wharf,undefined)]){
    a(!r.local);a.throws(()=>r.act('carouse','finish'));
  }
  const source=require('./pinned-android-html.cjs')('0.36').split('\n;\n');
  const prior=Function([1,2,10,11,12,14,15,20,21,34,35,36,37,38,40].map(i=>source[i]).join('\n;')+';return AreaStore')();
  const disk=memory(),old=prior.open(disk);
  old.commit(prior.add(old.data,slot(original,draft)));
  const oldRaw=disk.read(0),now=V.open(disk);
  a.deepEqual(now.data,old.data);a.equal(disk.read(0),oldRaw);
  const extra=V.fresh(wharf,draft);
  now.commit(V.add(now.data,extra));a.equal(JSON.parse(disk.read(1)).payload.version,6);
  a.throws(()=>prior.open(disk),e=>!!e.newer);a.equal(disk.read(0),oldRaw);a.deepEqual(V.open(disk).data,now.data);
  console.log('PASS original party and original edition unchanged, invalid boundaries rejected, 0.36 → 0.37 reopen, older writer declined v6.');
  const r=start(wharf,draft);
  a(!r.local.familiar);a.deepEqual(r.local.places,[]);
  r.act('carouse','hour');r.act('cancel');a.equal(r.s.elapsed,0);a(!r.s.carousing);
  r.act('carouse','finish');r.act('confirm');r.reopen();
  a.equal(r.s.elapsed,60);a.equal(r.s.trip.left,28740);a.equal(r.local.progress,'1 m');
  a.throws(()=>r.act('switch'));a.throws(()=>r.act('resumeActivity','hour'));
  await r.move();r.act('stopActivity','finish');a.equal(r.s.elapsed,60);
  r.act('carouse','hour');r.act('confirm');a.equal(r.s.elapsed,3660);
  r.act('carouse','finish');r.act('confirm');a.equal(r.s.elapsed,28800);
  a(r.local.familiar&&r.local.preventsGettingLost);a.equal(r.local.places.length,3);
  const hidden=wharf.places.find(p=>p.id==='north.loft').name;
  a(!JSON.stringify(r.local).includes(hidden));a(r.local.directions.length>0);
  const magic=P.wayfinding(wharf,r.s,true);a(!magic.preventsGettingLost);a.deepEqual(magic.directions,[]);
  a.throws(()=>r.act('carouse','finish'));
  r.act('switch');a(!r.local);a.throws(()=>r.act('carouse','hour'));r.act('switch');
  const forged=structuredClone(r.b);forged.play.carousing[0].seconds--;
  a.throws(()=>V.inspect(forged,true));
  r.act('group');r.go();r.act('talk','pip');r.go();
  r.act('finish','crew');r.act('confirm');a.equal(r.s.ending,'crew');await r.move();
  const split=edit(t=>{
    t[0].places=['north.start','north.loft'];t[0].public=['north.start'];
    t.push({id:'other',name:'Other Wharf',places:['south.start','south.porch'],public:['south.start']});
  });
  const q=start(split,draft);
  q.act('carouse','finish');q.act('confirm');q.reopen();q.act('resumeActivity','finish');
  a(q.local.familiar);q.go();a(!q.local.familiar);a.equal(q.local.progress,'0 s');
  q.act('carouse','hour');q.act('confirm');q.go();q.reopen();a(q.local.familiar);a.equal(q.local.progress,'8 h');
  console.log('PASS cancellation, interrupted time, portable resume/stop, eight hours, allowed directions only, magical exception, two towns, return and saved ending.');
  for(const rest of ['long','short']){
    const t=start(wharf,draft);t.withdraw();
    const before=t.s.elapsed;
    t.act('socialRest',rest);t.act('confirm');t.reopen();
    a.equal(t.s.elapsed,60);a.equal(t.s.carousing[0].seconds,60-before);
    await t.move();t.act('resumeCamp',rest);
    a.equal(t.s.carousing[0].seconds,rest==='long'?7200:3600);
    a.equal(t.s.elapsed-before,rest==='long'?28800:3600);V.inspect(t.b,true);
    if(rest==='long')a.equal(t.b.board.actors.hero.deep,0);
  }
  const interrupted=start(wharf,draft);interrupted.withdraw();
  interrupted.act('socialRest','long');interrupted.act('confirm');
  const earned=interrupted.s.carousing[0].seconds;
  interrupted.act('breakCamp','long');interrupted.reopen();a(interrupted.b.board.actors.hero.deep>0);
  interrupted.act('camp','long');interrupted.act('confirm');interrupted.reopen();
  a.equal(interrupted.s.carousing[0].seconds,earned);
  console.log('PASS interrupted short and long rests, exact recovery, broken rest retains only time spent, ordinary rest grants no familiarity.');
  for(const verb of ['sparRest','shadowRest']){
    const practice=start(wharf,draft);practice.withdraw();
    const before=practice.s.elapsed;
    practice.act(verb,'short');practice.act('cancel');a.equal(practice.s.elapsed,before);
    practice.act(verb,'long');practice.act('confirm');practice.reopen();
    a.equal(practice.s.trip.practice,verb);
    await practice.move();practice.act('resumeCamp','long');
    a.equal(practice.s.elapsed,before+28800);a(!practice.s.carousing);
    a(!P.options(wharf,practice.s).some(o=>P.lightRest(o.verb)&&o.id==='long'));
    const choices=P.options(wharf,{...practice.s,lostAlly:true});
    a(choices.some(c=>c.verb==='shadowRest')&&!choices.some(c=>c.verb==='sparRest'));
    V.inspect(practice.b,true);
  }
  console.log('PASS two further light activities, shared recovery limits and partner requirement, no settlement credit for practice.');
}
module.exports={start,wharf};
if(require.main===module)verify().catch(e=>{console.error('FAIL',e.name,e.stack.split('\n').filter(l=>l.includes(' at ')).slice(0,7).join('\n'));process.exitCode=1});
