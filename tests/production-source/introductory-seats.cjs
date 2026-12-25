'use strict';
// Cross-check staged reader permissions against independent measured seats.
// Each departure is an isolated rehearsal. No survey is installed in the reader.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {Area:A,AreaPlay:P,AreaStore:S}=require('../../campaign/game-runtime.cjs');
const {compile}=require('../../campaign/room-survey.cjs');
const {staging}=require('../../campaign/room-seating.cjs');
const {build}=require('./route-matrix.cjs');
function read(file,pin){
  const root=path.resolve(__dirname,'../../private/campaigns/production-maps');
  const p=path.join(root,file),st=fs.lstatSync(p);
  assert(fs.realpathSync(p)===p&&st.isFile()&&st.nlink===1&&!(st.mode&0o077));
  const raw=fs.readFileSync(p,'utf8');
  assert.equal(crypto.createHash('sha256').update(raw).digest('hex'),pin);
  return raw;
}
function run(){
  const a=A.read(read('intro.andnd','71708ff021b7e86f8613cea86a08163a9d6711ff83fc523b50bd7ad76dee8c8a'));
  const survey=JSON.parse(read('survey/geometry.json','1a986afb5ab10e79fa2d6bb683212cee2be2ef3eddf02cb49536c01ddc521801'));
  const scene=compile(survey.plan,a),seat=staging(scene),m=build();
  const places=scene.places;
  assert.deepEqual(new Set(places.keys()),new Set(m.visibility.map(x=>x.id)));
  const single=new Set([...places].filter(([,r])=>r.open.length===1).map(([k])=>k));
  const go=id=>({verb:'go',id});
  const step=(s,x)=>P.step(a,s,P.request(a,s,x));
  const allow=s=>new Set(P.options(a,s).filter(x=>x.verb==='go').map(x=>x.id));
  const slot=play=>({area:a,play,board:null,draft:''});
  const n={directions:0,group:0,solo:0,oneIn:0,oneOut:0,exterior:0,landing:0,
    hidden:0,stale:0,restored:0,injected:0};
  function restore(s){
    const rows=['',''];
    const disk={read:i=>rows[i],write(i,old,body){
      assert.deepEqual(rows,old);rows[i]=body;return true;
    }};
    const v=S.open(disk);
    v.commit(S.add(v.data,slot(s)));
    assert([1,2].includes(JSON.parse(rows[0]).payload.version));
    const b=S.open(disk).current;
    assert.deepEqual(S.inspect(b,true),slot(s));
    assert(!b.play.history.some(h=>Object.hasOwn(h,'checkAt')));
    n.restored++;
    return b.play;
  }
  for(const [i,plan] of m.plans.entries()){
    const who=i?'ally':'hero',other=i?'hero':'ally';
    let s=P.create(a,{play:(i?'b':'a').repeat(24),seed:[0,19][i],rng:2});
    if(i)s=step(s,{verb:'switch'});
    s=step(s,{verb:'group'});
    const soloRoutes=new Set(),key=(id,from)=>JSON.stringify([id,from]);
    for(const e of plan.steps){
      assert.equal(s.actor,who);
      assert(s.grouped&&s.at[who]===e.from&&s.at[other]===e.from);
      const side=places.get(e.from).links.find(l=>l.route===e.id);
      assert(side&&side.to===e.to);
      const near=side.at&&seat.adjacent(side.at)[0];
      // A missing exterior position stays null. A one-seat source can
      // represent an invalid paired attempt only by overlapping its seats.
      const pose=state=>({revision:state.revision,actor:who,grouped:state.grouped,
        positions:{[who]:side.at,[other]:near||side.at}});
      const deny=state=>{
        const before=pose(state),copy=structuredClone(before);
        assert.throws(()=>seat.prepare(before,e.id,allow(state)));
        assert.deepEqual(before,copy);
      };
      const gate=e.needs.find(k=>!s.known[who].includes(k));
      if(gate){
        assert(!allow(s).has(e.id));
        deny(s);assert.throws(()=>step(s,go(e.id)));
        const check=m.events.find(v=>v.at===e.from&&v.fact===gate&&v.on==='check');
        const pending=step(s,{verb:'check',id:check.id});
        deny(pending);deny(step(pending,{verb:'cancel'}));
        const bad={...slot(pending),reserved:{command:P.request(a,pending,{verb:'confirm'}),result:null,checkAt:1}};
        assert.throws(()=>S.inspect(bad,true));n.injected++;
        s=step(restore(pending),{verb:'confirm'});
        const changed=structuredClone(s);
        changed.history.at(-1).checkAt=1;
        assert.throws(()=>S.inspect(slot(changed),true));n.injected++;
        assert(s.known[who].includes(gate));n.hidden++;
      }
      assert(allow(s).has(e.id));n.directions++;
      // This copy advances only the original room-level control. It never
      // licenses a measured move, including after a refused seat check.
      const control=step(s,go(e.id));
      assert.equal(control.at[who],e.to);assert.equal(control.at[other],e.to);
      if(['exterior','landing'].includes(side.kind)){
        deny(s);deny(step(s,{verb:'group'}));n[side.kind]++;
      }else if(single.has(e.from)){
        deny(s);n.oneOut++;
      }else{
        assert(near);
        const attempt=initial=>{
          let logical=initial,physical=pose(initial);
          const from=structuredClone(physical);
          for(const returning of [false,true]){
            const permitted=allow(logical);
            assert(permitted.has(e.id));
            const q=seat.prepare(physical,e.id,permitted);
            const old=structuredClone(physical);
            for(const action of [
              ()=>seat.settle({...physical,revision:physical.revision+1},q,permitted),
              ()=>seat.settle({...physical,grouped:!physical.grouped},q,permitted),
              ()=>seat.settle(physical,q,new Set()),
              ()=>seat.settle(physical,{...q,after:q.before},permitted),
              ()=>seat.prepare({...physical,positions:{...physical.positions,
                      [other]:q.after.positions[who]}},e.id,permitted)
            ]){assert.throws(action);n.stale++}
            assert.deepEqual(physical,old);
            const after=seat.settle(physical,q,permitted);
            assert.throws(()=>seat.settle(after,q,permitted));n.stale++;
            logical=step(logical,go(e.id));
            assert.equal(after.revision,logical.revision);
            assert.deepEqual(after.positions[who],returning?side.at:side.landing);
            assert.notDeepEqual(after.positions[who],after.positions[other]);
            for(const k of [who,other]){
              assert.equal(scene.get(after.positions[k]).place,logical.at[k]);
              assert(!scene.get(after.positions[k]).solid);
            }
            if(!initial.grouped){
              assert.deepEqual(after.positions[other],from.positions[other]);
              assert.deepEqual(logical.history.at(-1).audience,[who]);
              soloRoutes.add(key(e.id,q.from));
            }
            if(!returning)logical=restore(logical);
            physical=after;
          }
          assert.deepEqual(physical.positions,from.positions);
          assert.deepEqual(logical.at,initial.at);
          assert.equal(logical.grouped,initial.grouped);
          if(!initial.grouped)assert(step(logical,{verb:'group'}).grouped);
        };
        if(single.has(e.to)){
          deny(s);n.oneIn++;
        }else{
          attempt(s);n.group++;
        }
        assert(s.grouped);
        // Split only by issuing the explicit player command on a fresh fork.
        const split=step(s,{verb:'group'});
        assert(!split.grouped);attempt(split);n.solo++;
      }
      s=control;
    }
    const ordinary=plan.steps.filter(e=>!['exterior','landing'].includes(
      places.get(e.from).links.find(l=>l.route===e.id).kind));
    assert.deepEqual(soloRoutes,new Set(ordinary.map(e=>key(e.id,e.from))));
    assert.equal(restore(s).at[who],m.entry);
  }
  assert.equal(single.size,3);
  assert.deepEqual([n.directions,n.group,n.solo,n.oneIn,n.oneOut,n.exterior,n.landing],[64,36,46,10,10,4,4]);
  assert(n.hidden>0&&n.injected===n.hidden*2);
  console.log('PASS 16 location owners and',n.directions,'directed reader checks with both leaders.');
  console.log('PASS',n.group,'paired and',n.solo,'explicit solo round trips. All 56 ordinary directed cases covered solo. Every waiting partner stayed in place.');
  console.log('PASS',n.hidden,'concealed entries blocked before discovery, while pending and after cancellation.',n.stale,'invalid seat attempts refused.');
  console.log('PASS',n.restored,'in-memory reader restores under the current codec.',n.injected,'invalid condition boundaries rejected. No upgrade forced.');
  console.log('HELD',n.oneIn,'group entries into three single-seat spaces and',n.oneOut,'paired origins.',n.exterior,'exterior and',n.landing,'restricted landing records refused in both modes.');
  console.log('LIMIT Isolated endpoint trials only. Zero physical admissions and zero production changes.');
}
try{run()}catch(e){
  console.error('STOP seat rehearsal at',String(e.stack).match(/introductory-seats\.cjs:\d+:/g)?.join(' ')||'input');
  process.exitCode=1;
}
