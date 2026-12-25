// Distributed test fixture only. Each storey is a new rectangle with a
// measured edge and a single internal column, unrelated to any source map.
'use strict';
function tower(n=12){
 const floors=[];
 for(let i=0;i<n;i++){
   const width=5+i,height=5+(7*i)%12;
   const span=d=>[d-1,(d-1)*(32+2*i),(d-1)*5];
   const rows=Array.from({length:height},(_,r)=>r===2?'..#'+'.'.repeat(width-3):'.'.repeat(width));
   const links=[];
   if(i)links.push({id:'down'+i,kind:'down',label:'Down to deck '+i,
     from:[0,0],via:[0,-1],to:'deck'+(i-1),back:'up'+(i-1)});
   if(i+1<n)links.push({id:'up'+i,kind:'up',label:'Up to deck '+(i+2),
     from:[0,height-1],via:[-1,height-1],to:'deck'+(i+1),back:'down'+(i+1)});
   floors.push({id:'deck'+i,name:'Deck '+(i+1),theme:'hall',links,rows,scale:{x:span(width),y:span(height),tolerance:0}});
 }
 return {format:'andnd.square.1',id:'tower',revision:1,feet:5,entry:'deck0',start:{hero:[0,0],ally:[1,0]},
   encounter:{floor:'deck'+(n-1),objective:'clear',template:'dire-wolf',at:[4,1],
     effects:{victory:'cleared',defeat:'lost',withdrawal:'left'}},floors};
}
module.exports={tower};
if(require.main===module){
 const {test}=require('node:test'),assert=require('node:assert/strict');
 const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
 const modules=['spell-data','spell-practice','characters','tactics-map','tactics','square-map','square','square-ui','area','dm-tactics'];
 const js=modules.map(n=>fs.readFileSync(path.resolve(__dirname,'../game/'+n+'.js'),'utf8')).join('\n;');
 const {S,D,surface}=vm.runInThisContext('(()=>{const TAU=Math.PI*2;'+js+';return {S:Square,D:DMTactics,surface:SquareSurface}})()');
 const copy=x=>JSON.parse(JSON.stringify(x)),c=(q,r)=>({q,r});
 const send=(d,s,...commands)=>commands.reduce((state,o)=>S.step(d,state,o),s);
 const passage=id=>({kind:'passage',id}),finish={kind:'finish'},wait={kind:'wait'},stop={kind:'stop'};
 const select=actorId=>({kind:'select',actorId});
 const materials=(d,s)=>{
   const m=S.map(d),v=S.view(m,s),sf=surface(m,s,v,null);
   const digest=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
   const front=sf.geometry([],{c:1}),cut=sf.geometry([],{c:-1});
   assert(front.length>cut.length);
   for(const mesh of [front,cut]){
     assert.equal(mesh.length%21,0);assert(mesh.every(Number.isFinite));
     let lo=Infinity,hi=-Infinity;
     for(let i=2;i<mesh.length;i+=7){lo=Math.min(lo,mesh[i]);hi=Math.max(hi,mesh[i])}
     assert(hi-lo>2);
   }
   for(const link of v.links){
     const anchor=sf.targets.find(p=>p.id===link.id);
     const from=sf.xy(c(...link.from)),via=sf.xy(c(...link.via));
     assert.deepEqual({x:anchor.x,y:anchor.y},via);
     assert(Math.abs(Math.hypot(from.x-via.x,from.y-via.y)-1.18)<1e-7);
   }
   return {targets:sf.targets,front:digest(front),cut:digest(cut)};
 };
 test('calibrated rectangles, perpendicular edges, diagonals, wall boundaries and overlapping local coordinates',()=>{
   const d=tower(),m=S.map(d);
   let cells=0;
   for(let i=0;i<12;i++){
     const f=m.get('deck'+i),w=5+i,h=5+(7*i)%12;
     cells+=w*h;
     assert.equal(f.columns,w);assert.equal(f.rows,h);
     assert.deepEqual(f.measurement,{pixelWidth:32+2*i,pixelHeight:32+2*i,residual:0});
     const world={units:{hero:{id:'hero',q:0,r:0,cls:'fighter',hp:12}}};
     assert.equal(f.route(world,'hero',c(w-1,0)).cost,5*(w-1));
     assert.equal(f.route(world,'hero',c(0,h-1)).cost,5*(h-1));
     assert.equal(f.route(world,'hero',c(1,1)).cost,5);
     assert.equal(f.route(world,'hero',c(2,2)),null);
     assert(!f.neighbors(c(1,2)).some(p=>p.q===2&&p.r===1));
     assert(!f.sight(world,c(0,2),c(4,2)).clear);
     assert(!f.sound(c(0,2),c(4,2),29));assert(f.sound(c(0,2),c(4,2),30));
   }
   console.log('Verified',cells,'cells across 12 planes. 24 independently specified scale edges.');
   for(const alter of [
      x=>delete x.floors[6].scale,x=>x.floors[3].scale.x[2]++,x=>x.floors[8].scale.y[1]++,
      x=>x.floors[5].links[0].back='up8',x=>x.floors[9].links[0].kind='up',
      x=>x.floors[8].links[0].from=[2,2],x=>x.floors[7].links[0].via=[1,-1],
      x=>x.floors[2].elevation=10,x=>x.feet=10,x=>x.floors[1].theme='unsupported'
   ]){
      const bad=copy(d);alter(bad);assert.throws(()=>S.map(bad));
   }
   assert.throws(()=>S.map(tower(13)));
 });
 test('all 22 stair directions with both leaders and solo, verified at every interrupted approach',()=>{
   let traversals=0,stopped=0,frames=0;
   const d=tower();
   for(const lead of ['hero','ally','solo']){
     let s=S.create(d,15,'wizard');
     const actor=lead==='solo'?'hero':lead,other=actor==='hero'?'ally':'hero';
     if(lead==='solo')s=send(d,s,wait);
     if(lead==='ally')s=send(d,s,select('ally'));
     for(const sign of [1,-1]){
       for(let i=sign>0?0:11;i>=0&&i<=11&&i+sign>=0&&i+sign<=11;i+=sign){
         const from='deck'+i,to='deck'+(i+sign),id=(sign>0?'up':'down')+i;
         const dest=sign>0?0:4+(7*(i-1))%12;
         assert.equal(s.floor,from);
         if(lead==='hero'&&sign>0){materials(d,s);frames+=2}
         const start=copy(s);
         const planned=send(d,s,passage(id));
         const byDM=D.propose(d,s,{play:'demo',actor,revision:s.revision},{text:sign>0?'Go upstairs':'Go downstairs'});
         assert.equal(byDM.kind,'proposal');
         assert.deepEqual(D.resolve(d,s,{play:'demo',actor,revision:s.revision},byDM,true).board,planned);
         if(planned.walk){
           const halted=send(copy(d),copy(planned),stop);
           stopped++;
           assert.equal(halted.floor,from);assert.equal(halted.arrivals,start.arrivals);
           assert.deepEqual(halted.positions,start.positions);assert.equal(halted.walk,null);
           const resumed=send(copy(d),copy(planned),finish);
           assert.deepEqual(resumed,send(d,planned,finish));
           s=resumed;
         }else s=planned;
         traversals++;
         assert.equal(s.floor,to);assert.equal(s.selected,actor);assert.equal(s.arrivals,start.arrivals+1);
         assert.deepEqual(s.positions[actor],c(0,dest));
         if(lead==='solo'){
           assert.equal(s.positions.ally,undefined);
           assert.deepEqual(s.waiting,{floor:'deck0',at:c(1,0)});
         }else assert.deepEqual(s.positions[other],c(1,dest));
         assert.throws(()=>send(d,s,finish));
         const v=S.view(S.map(d),s);
         assert.equal(!!v.units.guardian,to==='deck11');
         if(to==='deck11'){
           if(lead==='hero'){materials(d,s);frames+=2}
           const active=send(d,s,{kind:'engage'});
           assert.equal(active.battle.map,'deck11');assert.equal(active.battle.mapVersion,1);
           for(const id of s.members){
             const u=active.battle.units[id];assert.deepEqual(c(u.q,u.r),s.positions[id]);
           }
           S.validate(copy(d),copy(active));
         }
       }
     }
     if(lead==='solo')assert.deepEqual(send(d,s,{kind:'join'}).members,['hero','ally']);
   }
   console.log(traversals,'crossings,',stopped,'interrupted approaches,',frames,'static mesh checks, 3 top-deck encounter entries.');
 });
 test('no landing on a waiting ally or opponent, and no arrival without explicit use',()=>{
   const d=tower(2);d.start.ally=[0,4];
   d.floors[0].links.push({id:'second',kind:'up',label:'Alternative entrance',
     from:[4,4],via:[5,4],to:'deck1',back:'other'});
   d.floors[1].links.push({id:'other',kind:'down',label:'Alternative exit',
     from:[5,4],via:[6,4],to:'deck0',back:'second'});
   let s=send(d,S.create(d),select('ally'),passage('up0'),wait);
   assert.deepEqual(s.waiting.at,c(0,0));
   assert.throws(()=>send(d,s,passage('down1')));
   s=send(d,s,passage('other'),finish);
   assert.throws(()=>send(d,s,passage('up0')));
   const blocked=tower(2);blocked.encounter.at=[0,0];
   assert.throws(()=>send(blocked,S.create(blocked),passage('up0')));
   const narrow=tower(2);narrow.encounter.at=[4,4];
   narrow.floors[1].rows[0]='.#####';narrow.floors[1].rows[1]='######';
   assert.throws(()=>send(narrow,S.create(narrow),passage('up0')));
   const fresh=tower(2);
   let ordinary=S.create(fresh);
   for(let r=1;r<=4;r++)ordinary=send(fresh,ordinary,{kind:'step',cell:c(0,r)});
   assert.deepEqual(ordinary.positions.hero,c(0,4));assert.equal(ordinary.arrivals,0);
   assert.equal(send(fresh,ordinary,passage('up0')).arrivals,1);
 });
 test('hidden opening has no mesh or picking signal, visible openings and changed blockers alter geometry',()=>{
   const d=tower(2),hidden=copy(d),noExit=copy(d);
   hidden.floors[0].links[0].hidden=true;
   noExit.floors.pop();noExit.floors[0].links=[];noExit.encounter.floor='deck0';noExit.encounter.at=[4,4];
   const get=doc=>materials(doc,S.create(doc));
   const absent=get(noExit),suppressed=get(hidden);
   assert.deepEqual(suppressed,absent);assert(!suppressed.targets.length);
   assert.throws(()=>send(hidden,S.create(hidden),passage('up0')));
   const visible=get(d);assert.notEqual(visible.front,absent.front);
   assert.notEqual(visible.cut,absent.cut);assert.equal(visible.targets.length,1);
   const locked=copy(d);locked.floors[0].links[0].locked=true;
   const sealed=get(locked);
   assert.equal(visible.targets[0].locked,false);
   assert.equal(sealed.targets[0].locked,true);
   // Only the accessibility signal changes. Keep both meshes, target
   // transforms, labels and pick volume identical for a visible locked route.
   assert.deepEqual(sealed,{...visible,targets:[{...visible.targets[0],locked:true}]});
   assert.throws(()=>send(locked,S.create(locked),passage('up0')));
   const oneWay=copy(d);oneWay.floors[1].links[0].disabled=true;
   const s=send(oneWay,S.create(oneWay),passage('up0'),finish);
   assert.throws(()=>send(oneWay,s,passage('down1')));
   assert.equal(materials(oneWay,s).targets.length,0);
   const changed=copy(d);changed.revision=2;changed.floors[0].rows[2]='.....';
   assert.notEqual(get(changed).front,visible.front);
   const sees=x=>S.map(x).get('deck0').sight({units:{}},c(0,2),c(4,2)).visible;
   assert(sees(changed));assert(!sees(d));
   assert.throws(()=>S.validate(changed,S.create(d)));
 });
}
