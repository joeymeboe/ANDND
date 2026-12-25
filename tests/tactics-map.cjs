// Standalone rules checks for the stage 3 combat boards.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {M,encounter}=vm.runInNewContext(['renderer','navigation','tactics-map'].map(file=>
  fs.readFileSync(path.join(__dirname,'..','game',file+'.js'),'utf8')).join('\n')+'\n({M:TacticsMap,encounter})');
const xy=(q,r)=>({q,r}),coord=({q,r})=>[q,r],key=c=>coord(c).join(',');
function make(map='gate',solo=false){
  const units={};
  for(const [id,p] of Object.entries(M.get(map).starts)){
    if(solo&&id==='ally')continue;
    units[id]={id,...p,hp:30,move:50,cls:id.startsWith('wolf')?'wolf':id==='hero'?'fighter':'wizard'};
  }
  return {map,units};
}

test('39 matching gate cells and original duel starts, independent bypass and validated yard',()=>{
  const old=encounter(), gate=M.get('gate');
  assert.deepEqual([...gate.cells].map(key),[...old.cells].map(key));
  assert.equal(key(gate.starts.hero),key(old.current));
  assert.equal(key(gate.starts.wolf),'0,1');
  assert(gate.cells.every(c=>!c.block)&&old.cells.some(c=>c.block));
  for(const map of ['gate','yard']){
    const m=M.get(map);
    assert.equal(m.feet,5);
    for(const c of m.cells){
      assert.equal(M.cell({map},c),c);
      assert.equal(key(old.near(old.cellAt(c.q,c.r))),key(c));
    }
    assert.throws(()=>M.get(map,2));
    for(const change of [m=>m.exits=[],m=>m.revision=2,m=>m.cells[0]=m.cells[1],
        m=>m.starts.ally=m.starts.hero,m=>m.starts.hero=xy(0,8),m=>m.cells[2].block=true]){
      const broken=structuredClone(m);
      change(broken);
      assert.throws(()=>M.validate(broken));
    }
    for(const solo of [true,false]){
      const b=make(map,solo);
      assert(M.route(b,'hero',m.exits[0]));
      assert(M.ai(b,'wolf').target);
    }
  }
  assert.throws(()=>M.get('attic'));
});

// Independent all-pairs shortest paths. No route/step data from the engine.
test('weighted paths equal an all-pairs reference for both boards',()=>{
  for(const map of ['gate','yard']){
    const cells=M.get(map).cells.filter(c=>!c.block), indices=cells.map((_,i)=>i);
    const dist=cells.map(a=>cells.map(p=>{
      const dq=p.q-a.q,dr=p.r-a.r;
      if(!dq&&!dr)return 0;
      return dq*dq+dr*dr+dq*dr===1?(p.terrain==='rough'?10:5):Infinity;
    }));
    for(const k of indices)for(const i of indices)for(const j of indices)
      dist[i][j]=Math.min(dist[i][j],dist[i][k]+dist[k][j]);
    for(const i of indices){
      const hero={id:'hero',cls:'wizard',hp:12,...cells[i]},b={map,units:{hero}};
      for(const j of indices){
        if(i===j)continue;
        const route=M.route(b,'hero',cells[j]);
        assert.equal(route.cost,dist[i][j]);
        assert.equal(key(route.path.at(-1)),key(cells[j]));
        let previous=hero,total=0;
        for(const p of route.path){
          assert.equal(M.distance(previous,p),5);
          total+=M.stepCost(b,'hero',p);
          previous=p;
        }
        assert.equal(total,route.cost);
      }
    }
    console.log(map,indices.length*(indices.length-1),'walkable ordered pairs checked');
  }
});

test('longer route saves movement, allied transit costs extra, no illegal endpoint or forced movement',()=>{
  const b=make('yard'),{hero,ally,wolf,wolf2}=b.units;
  const p=xy(1,1),walk=M.route(b,'hero',p);
  assert.equal(walk.path.length,5);
  assert.equal(walk.cost,25);
  hero.fly=true;
  const direct=M.route(b,'hero',p);
  assert.equal(direct.cost,20);
  hero.fly=false;
  assert.equal(direct.path.reduce((sum,c)=>sum+M.stepCost(b,'hero',c),0),30);
  assert.equal(M.route(b,'hero',ally),null);
  assert.equal(M.route(b,'hero',wolf),null);
  assert.equal(M.route(b,'hero',xy(-1,0)),null);
  assert.equal(M.route(b,'hero',xy(4,4)),null);
  Object.assign(ally,xy(0,-1));
  assert.equal(M.stepCost(b,'hero',ally),10);
  assert.equal(M.stepCost(b,'hero',wolf),Infinity);
  Object.assign(ally,xy(0,0));
  assert.equal(M.stepCost(b,'hero',ally),10);
  hero.prone=true;
  assert.equal(M.stepCost(b,'hero',ally),15);
  Object.assign(hero,xy(-4,3));Object.assign(wolf,xy(-3,3));
  assert.equal(M.route(b,'hero',p),null);
  wolf.hp=0;
  assert(M.route(b,'hero',p));
  Object.assign(wolf2,xy(-4,3));
  Object.assign(hero,xy(-3,3));
  hero.invisible=ally.invisible=true;
  assert.equal(M.ai(b,'wolf2').target,null);
  console.log('Movement',JSON.stringify({walk,direct}));
});

test('directional cover, creatures, an opaque corner, independent observers and invisible targets',()=>{
  const b=make('yard'),{hero,ally,wolf,wolf2}=b.units;
  assert.equal(M.sight(b,hero,wolf).cover,2);
  assert.equal(M.sight(b,hero,wolf2).cover,5);
  assert.equal(M.sight(b,ally,wolf).cover,0);
  assert.equal(M.sight(b,xy(-2,0),xy(2,0)).cover,5);
  assert.equal(M.sight(b,xy(-2,0),wolf).clear,false);
  Object.assign(ally,xy(0,-1));
  assert.equal(M.sight(b,hero,xy(0,1)).cover,2);
  ally.dead=true;
  assert.equal(M.sight(b,hero,xy(0,1)).cover,0);
  hero.invisible=true;
  assert.equal(M.sight(b,wolf,hero).visible,false);
  assert.equal(M.sight(b,wolf,hero).clear,true);
  assert.equal(M.sight(b,hero,wolf).visible,true);
  const cells=M.get('yard').cells.filter(c=>!c.block),restored=structuredClone(b);
  const counts={};
  for(const a of cells)for(const c of cells){
    const {cover}=M.sight(b,a,c);
    counts[cover]=(counts[cover]||0)+1;
    assert.equal(M.sight(restored,c,a).cover,cover);
  }
  console.log('Yard cover frequencies',counts);
});

test('wolves choose a visible adjacent target, respect move limits and never share an endpoint',()=>{
  for(const map of ['gate','yard'])for(const solo of [true,false]){
    const b=make(map,solo);
    for(const id of ['wolf','wolf2']){
      const wolf=b.units[id];
      if(!wolf)continue;
      const plan=M.ai(b,id);
      assert.deepEqual(M.ai(structuredClone(b),id),plan);
      assert(plan.target);
      const cost=plan.path.reduce((sum,p)=>sum+M.stepCost(b,id,p),0);
      wolf.move=cost-5;
      assert.equal(M.ai(b,id).target,null);
      wolf.move=cost;
      assert.deepEqual(M.ai(b,id),plan);
      assert(!M.occupied(b,plan.path.at(-1),id));
      Object.assign(wolf,plan.path.at(-1));
      assert.equal(M.distance(wolf,b.units[plan.target]),5);
      console.log(map,solo?'solo':'party',id,JSON.stringify(plan));
      wolf.dead=true;
      assert.equal(M.ai(b,id).target,null);
      wolf.dead=false;
    }
  }
});

test('hidden actors neither steer pursuit nor give away a new position, last-known search stops',()=>{
  const b=make('gate',true),{hero,wolf}=b.units;
  const known=M.ai(b,'wolf');
  hero.invisible=true;
  assert.equal(M.ai(b,'wolf').path.length,0);
  wolf.memory=known.memory;
  Object.assign(hero,xy(3,-2));
  const search=M.ai(b,'wolf');
  assert.equal(search.target,null);
  assert.equal(key(search.path.at(-1)),key(known.memory));
  assert.equal(search.memory,null);
  Object.assign(hero,xy(-2,-1));
  assert.deepEqual(M.ai(b,'wolf'),search);
  Object.assign(hero,xy(0,0));
  assert.equal(M.ai(b,'wolf').path.length,0);
});
