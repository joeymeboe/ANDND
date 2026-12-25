'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {Area:A,AreaPlay:P}=require('../../campaign/game-runtime.cjs');
const {compile,same}=require('../../campaign/room-survey.cjs');
const {planner,review}=require('../../campaign/production-source/intro-next.cjs');
const {build}=require('./route-matrix.cjs');
const copy=structuredClone;
function read(name){
  const f=path.resolve(__dirname,'../../private/campaigns/production-maps',name);
  const st=fs.lstatSync(f);
  assert(fs.realpathSync(f)===f&&st.isFile()&&st.uid===process.getuid()&&st.nlink===1&&!(st.mode&0o077));
  return fs.readFileSync(f,'utf8');
}
const input=()=>[read('intro.andnd'),read('survey/geometry.json')];
const held=l=>['exterior','landing'].includes(l.kind);
// Independent reverse reachability over the product of open seats. The
// oracle uses the floor's own barriers and never calls the movement planner.
function audit(scene){
  const p=planner(scene);
  let paired=0,solo=0,rejected=0,through=0,blocked=0,moves=0;
  const key=(i,j)=>i+':'+j;
  for(const [name,room] of scene.places){
    const all=room.open;
    if(!all.length)continue;
    const adj=all.map(a=>all.map((b,i)=>Math.abs(a[1]-b[1])+Math.abs(a[2]-b[2])===1&&
      !scene.fences.has([a.join(','),b.join(',')].sort().join('|'))?i:-1).filter(i=>i>=0));
    for(const link of room.links){
      const open=new Set([link.route]);
      const index=all.findIndex(a=>same(a,link.at));
      assert(index>=0);
      for(const grouped of [false,true]){
        const queue=[],dist=new Map();
        const add=(i,j,d)=>{
          if(i===j||dist.has(key(i,j)))return;
          dist.set(key(i,j),d);
          queue.push([i,j,d]);
        };
        if(!(held(link)||(grouped&&scene.places.get(link.to).open.length<2))){
          for(const j of grouped?adj[index]:all.keys())add(index,j,0);
        }
        for(const [i,j,d] of queue){
          for(const n of adj[i])add(n,j,d+1);
          if(grouped)for(const n of adj[j])add(i,n,d+1);
        }
        for(const i of all.keys())for(const j of all.keys())if(i!==j){
          const positions={hero:all[i],ally:all[j]};
          const s={revision:3,actor:'hero',grouped,positions};
          const want=dist.get(key(i,j)),before=copy(s);
          if(want===undefined){
            assert.throws(()=>p.approach(s,link.route,open));
            assert.deepEqual(s,before);
            if(held(link))blocked++;else rejected++;
            continue;
          }
          const q=p.approach(s,link.route,open);
          assert.deepEqual(s,before);
          assert.equal(q.steps.length,want);
          assert.equal(q.feet.hero+q.feet.ally,5*want);
          const loc=copy(positions);
          for(const move of q.steps){
            if(!grouped)assert.equal(move.actor,'hero');
            assert.deepEqual(move.from,loc[move.actor]);
            const k=all.findIndex(x=>same(x,move.from)),l=all.findIndex(x=>same(x,move.to));
            assert(adj[k].includes(l));
            loc[move.actor]=move.to;
            assert.notDeepEqual(loc.hero,loc.ally);
            moves++;
          }
          assert.deepEqual(loc,q.crossing.before.positions);
          assert.deepEqual(loc.hero,link.at);
          assert.deepEqual(q.crossing.after.positions.hero,link.landing);
          if(!grouped)assert.deepEqual(q.crossing.after.positions.ally,positions.ally);
          if(grouped)paired++;else solo++;
          if(q.feet.ally>0)through++;
        }
      }
    }
  }
  assert(through&&rejected&&paired&&solo&&moves&&blocked);
  console.log('PASS reverse-distance oracle for',paired,'grouped and',solo,'solo minimum-step approaches including',through,'with a moving partner.',moves,'vacant cardinal steps.');
  console.log('PASS',rejected,'occupied, constrained or insufficient-seat approaches and',blocked,'held approaches refused. No seat swaps, clipping through blocked edges or inferred portal distance.');
}
function run(){
  const [raw,geometry]=input(),a=A.read(raw),scene=compile(JSON.parse(geometry).plan,a);
  const engine=review(raw,geometry),m=build(),rooms=scene.places;
  assert.throws(()=>review(raw+' ',geometry));assert.throws(()=>review(raw,geometry+' '));
  audit(scene);
  const dirs=m.plans[0].steps;
  // Reach one holding room in each component through legal story-only
  // controls. These movements are not admitted as surveyed crossings.
  const paths=new Map([[a.entry,[]]]);
  for(const [from,prefix] of paths){
    for(const d of dirs.filter(r=>r.from===from&&!r.needs.length)){
      if(!paths.has(d.to))paths.set(d.to,[...prefix,d.id]);
    }
  }
  const components=[];
  for(const [k,r] of rooms){
    if(!r.open.length||components.some(c=>c.has(k)))continue;
    const c=new Set([k]);
    for(const id of c)for(const l of rooms.get(id).links)if(!held(l))c.add(l.to);
    components.push(c);
  }
  assert.equal(components.length,2);
  const step=(s,x)=>P.step(a,s,P.request(a,s,x));
  const go=id=>({verb:'go',id});
  let n=0,chains=0,steps=0,cold=0,items=0,gates=0,rejected=0,grouped=0,denied=0,split=0;
  const origins=new Set(),coverage=new Set();
  function refuse(fn){assert.throws(fn);rejected++}
  for(const [j,plan] of m.plans.entries()){
    const actor=j?'ally':'hero',other=j?'hero':'ally';
    for(const [ci,component] of components.entries()){
      const waiting=[...components[1-ci]].find(id=>paths.has(id));
      assert(waiting);
      let s=P.create(a,{play:(j?'a':'b').repeat(24),seed:[0,19][j],rng:2});
      if(!j)s=step(s,{verb:'switch'});
      for(const id of paths.get(waiting))s=step(s,go(id));
      s=step(s,{verb:'switch'});
      assert.equal(s.actor,actor);assert.equal(s.at[other],waiting);
      const fixed=rooms.get(waiting).open[0];
      let snapshot=null,entry=null;
      const update=action=>{
        if(snapshot){
          snapshot=engine.update(snapshot.state,snapshot.head,action);
          s=snapshot.state.play;
        }else s=step(s,action);
      };
      const visited=new Set();
      for(const e of plan.steps){
        const side=rooms.get(e.from).links.find(x=>x.route===e.id);
        assert.equal(s.at[actor],e.from);
        const active=component.has(e.from)&&!held(side);
        if(active&&!snapshot){
          assert(entry&&scene.get(entry).place===e.from);
          snapshot=engine.begin(s,{[actor]:entry,[other]:fixed});
          chains++;
        }
        if(active&&!visited.has(e.from)){
          visited.add(e.from);
          for(const i of m.items.filter(t=>t.at===e.from)){
            update({verb:'take',id:i.id});items++;
          }
        }
        const gate=e.needs.find(k=>!s.known[actor].includes(k));
        if(gate){
          const block=()=>{if(snapshot)refuse(()=>engine.prepare(snapshot.state,snapshot.head,e.id))};
          block();
          const check=m.events.find(t=>t.at===e.from&&t.fact===gate&&t.on==='check');
          update({verb:'check',id:check.id});block();
          update({verb:'cancel'});block();
          update({verb:'check',id:check.id});
          update({verb:'confirm'});assert(s.known[actor].includes(gate));
          if(active)gates++;
        }
        const expected=step(s,go(e.id));
        if(!active){
          if(snapshot){
            assert(held(side));
            refuse(()=>engine.prepare(snapshot.state,snapshot.head,e.id));
          }
          snapshot=null;
          entry=side.landing;
          s=expected;
          continue;
        }
        const {state,head}=snapshot,start=copy(state);
        const q=engine.prepare(state,head,e.id);
        origins.add(e.from);
        assert.deepEqual(state,start);
        assert.equal(q.feet.ally+q.feet.hero,q.steps.length*5);
        assert.equal(q.feet[other],0);
        assert.deepEqual(q.crossing.before.positions[actor],side.at);
        assert.deepEqual(q.crossing.after.positions[other],fixed);
        steps+=q.steps.length;
        const changed=copy(q);changed.feet[other]=5;
        refuse(()=>engine.settle(state,head,changed));
        refuse(()=>engine.settle(state,head,{...q,steps:[...q.steps,{}]}));
        refuse(()=>engine.settle(state,head,{...q,crossing:{...q.crossing,after:q.crossing.before}}));
        refuse(()=>engine.settle({...state,play:expected},head,q));
        refuse(()=>engine.update(state,head,go(e.id)));
        refuse(()=>engine.begin(s,{[actor]:fixed,[other]:fixed}));
        const {state:again,head:receipt}=JSON.parse(JSON.stringify(snapshot));
        const otherRuntime=review(raw,geometry);
        const after=otherRuntime.settle(again,receipt,JSON.parse(JSON.stringify(q)));cold++;
        assert.deepEqual(after,engine.settle(state,head,q));
        assert.deepEqual(after.state.play,expected);
        assert.deepEqual(after.state.play.history.at(-1).audience,[actor]);
        assert.deepEqual(after.state.positions[other],fixed);
        assert.deepEqual(after.state.positions[actor],side.landing);
        refuse(()=>engine.settle(after.state,after.head,q));
        assert.deepEqual(state,start);
        s=expected;snapshot=after;entry=side.landing;n++;
        coverage.add([actor,e.id,e.from].join('/'));
      }
      for(const i of m.items.filter(x=>component.has(x.at)))assert.equal(s.owners[i.id],actor);
    }
    // Carry both actors continuously while the approach and both seats are
    // proved. A logical-only step breaks the measured chain on every refusal.
    let s=P.create(a,{play:(j?'c':'d').repeat(24),seed:[0,19][j],rng:2});
    if(j)s=step(s,{verb:'switch'});
    s=step(s,{verb:'group'});
    let prior=null;
    for(const e of plan.steps){
      const side=rooms.get(e.from).links.find(x=>x.route===e.id);
      const k=e.needs.find(f=>!s.known[actor].includes(f));
      if(k){
        const check=m.events.find(t=>t.at===e.from&&t.fact===k&&t.on==='check');
        s=step(step(s,{verb:'check',id:check.id}),{verb:'confirm'});
        if(prior)prior=engine.begin(s,prior.state.positions);
      }
      const next=step(s,go(e.id));
      if(!held(side)&&rooms.get(e.from).open.length>1&&rooms.get(e.to).open.length===1){
        const group=engine.begin(s,{[actor]:side.at,[other]:scene.neighbors(side.at)[0]});
        refuse(()=>engine.prepare(group.state,group.head,e.id));
        const alone=engine.update(group.state,group.head,{verb:'group'});
        assert.equal(alone.state.play.grouped,false);
        const visit=engine.prepare(alone.state,alone.head,e.id);
        refuse(()=>engine.settle(group.state,group.head,visit));
        const inside=engine.settle(alone.state,alone.head,visit);
        refuse(()=>engine.update(inside.state,inside.head,{verb:'group'}));
        const back=engine.prepare(inside.state,inside.head,e.id);
        const returned=engine.settle(inside.state,inside.head,back);
        assert.deepEqual(returned.state.positions,group.state.positions);
        const pair=engine.update(returned.state,returned.head,{verb:'group'});
        assert(pair.state.play.grouped);
        assert.deepEqual(pair.state.play.at,s.at);
        split++;
      }
      if(!held(side)&&rooms.get(e.from).open.length>1&&rooms.get(e.to).open.length>1){
        if(!prior)prior=engine.begin(s,{[actor]:side.at,[other]:scene.neighbors(side.at)[0]});
        const {state,head}=prior;
        let q;
        try{q=engine.prepare(state,head,e.id)}catch{
          const pair=state.positions;
          const seen=new Set([JSON.stringify([pair[actor],pair[other]])]);
          for(const row of seen){
            const [x,y]=JSON.parse(row);
            assert(!same(x,side.at)||!scene.neighbors(x).some(p=>same(p,y)));
            for(const t of scene.neighbors(x))if(!same(t,y))seen.add(JSON.stringify([t,y]));
            for(const t of scene.neighbors(y))if(!same(t,x))seen.add(JSON.stringify([x,t]));
          }
          denied++;
        }
        if(q){
          prior=engine.settle(state,head,q);grouped++;
          assert.deepEqual(prior.state.play,next);
          assert.deepEqual(prior.state.play.history.at(-1).audience,[actor,other]);
        }else prior=null;
      }else prior=null;
      s=next;
    }
  }
  assert.equal(coverage.size,56);assert.equal(n,56);assert.equal(origins.size,15);
  assert.equal(gates,2);assert.equal(grouped+denied,36);assert.equal(split,10);
  console.log('PASS',n,'solo crossings across',chains,'uninterrupted survey segments for two leaders,',origins.size,'interiors,',steps,'approach steps,',items,'item acquisitions,',gates,'gates and',cold,'cold reconstructions.');
  console.log('PASS',grouped,'paired approaches with reader settlement,',split,'explicit split, return and regroup trials,',rejected,'altered, stale or unearned requests refused.');
  console.log('LIMIT staged reader and private candidate grid only. No physical admission, exterior crossing, held landing, forced split or approval for actual play.');
}
try{run()}catch(e){console.error('STOP',String(e.stack).match(/intro-next\.cjs:\d+:/g)?.join(' '));process.exitCode=1}
