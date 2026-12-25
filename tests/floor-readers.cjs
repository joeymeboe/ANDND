'use strict';
// Offline regression. Derive both restored flanks from the old and current
// Storage surveys. Only aggregate counts leave the disposable session.
const A=require('node:assert/strict'),{chromium}=require('playwright');
const R=require('../campaign/mapmaking/v2/floor-readers.cjs');
const {diff}=require('../campaign/mapmaking/v2/floor-coverage.cjs');
const {Characters:{creator2:K},DMLink:L}=require('../campaign/game-runtime.cjs');
const P=require('../campaign/encounter-placement.cjs'),B=require('../campaign/dm-house-battle43.cjs');
const T=require('../campaign/dm-house-crossings43.cjs'),E=require('../campaign/dm-house-events43.cjs');
const {project}=require('../campaign/encounter-projection.cjs');
const {x,geo}=require('../campaign/combat-space.cjs').read();
const lookup=require('../campaign/mapmaking/v2/release/catalog.cjs').lookup();
const {id,slot,place}=P.inventory().find(r=>r.id==='spirit'&&!r.reason&&
  T.withSurvey(1,()=>require('../campaign/combat-space.cjs').read().geo.places[r.place].cells.length)
  <geo.places[r.place].cells.length);
const record=lookup(place),before=T.withSurvey(1,()=>R.compare(record)),after=R.compare(record);
A.equal(after.issues.length,0);
A(after.entries.length>0);
const changes=mode=>diff(after.modes[mode].nodes,before.modes[mode].nodes).missing;
const added=changes('registered');
A.equal(added.length,2);
for(const mode of ['exploration','combat','encounter'])A.deepEqual(changes(mode),added);
const [a,b,c,d]=[[1,0,0],[1,0,1],[1,0,2],[2,0,2]];
const entrances=[{id:'west',at:a},{id:'east',at:c}];
const line=R.topology([a,b,c,d]);
A.equal(line[3].neighbors.length,0);
const wall=R.topology([a,b,c,d],[[b.slice(1),c.slice(1)]]);
A.equal(diff(wall,wall,entrances).entries[0].expected.length,2);
const directed=[{at:a,neighbors:[b]},{at:b,neighbors:[c]},{at:c,neighbors:[]}];
const cut=diff(directed,[...directed.slice(0,1),...wall.slice(1,3).map(({at})=>({at,neighbors:[]}))],entrances);
A.deepEqual(cut.entries[0].witnesses,[{reason:'unreachable',at:c,path:[a,b,c]}]);
A.deepEqual(cut.entries[1].witnesses,[]);
const reversed=diff(directed,[directed[0],{at:b,neighbors:[]},{at:c,neighbors:[b]}],entrances);
A.deepEqual(reversed.entries.map(e=>[e.missing,e.extra]),[[[c],[]],[[],[b]]]);

const profile=x.profiles.profiles[id],cells=geo.places[place].cells;
const s=E.start(x,{play:'e'.repeat(32),seed:17,partyBuild:K.party(K.defaults('mystic'),{...K.defaults('pugilist'),name:'Pip'})});
s.actor='ally';
const target=added.at(-1);
const pos=delta=>target.map((n,i)=>i===1?n+delta:i===2?n+1:n);
for(const k of ['hero','ally'])Object.assign(s.members[k],{place,position:pos(k==='hero'?-1:0),
  light:{kind:'test',until:600},cells:cells.map(c=>c.at),seen:[place],visited:[place]});
const f=s.fight={id,slot,place,party:['hero','ally'],hp:[profile.hp],returnable:true};
A(P.begin(s,f,profile));
B.create(s,f,profile);f.index=f.order.indexOf(s.actor);
const baseline=R.turn(s);
A.equal(baseline.issues.length,0);
const row=state=>R.turn(state).rows.find(r=>String(r.at)===String(target));
A(row(s).offered);A.equal(row(s).cost,5);
const tired=structuredClone(s);
tired.fight.turns.spent=baseline.remaining;
A.equal(row(tired).reason,'budget');A(!row(tired).offered);
const occupied=structuredClone(s);
occupied.members.hero.position=target;
A.equal(row(occupied).reason,'occupied');A(!row(occupied).offered);
const excluded=structuredClone(s);
excluded.fight.field.blocked.push(target);
A.equal(row(excluded).reason,'encounter');A(!row(excluded).offered);
A.deepEqual(R.turn(s),baseline);
A.deepEqual(R.compare(record),after);

const base=s.members.ally.cells[0],layer=Object.keys(geo.floors).find(k=>geo.floors[k].layer===base[0]);
const key=require('node:crypto').createHash('sha256').update(JSON.stringify([s.play,s.actor,layer,base])).digest('hex').slice(0,24);
const orbit={v:1,xyz:[[0,0,0],[1,0,0],[0,1,0]],rgb:[[10,20,30]],tri:[[0,1,2,0,-1]],cuts:[],lights:[],points:[]};
const actions=[];
B.options(s,profile,(op,target,label,verb)=>actions.push({op,target,label,verb,id:L.digest([op,target])}));
const combat=project(s,{actions},{frame:{floor:{key,offset:[0,0]},orbit},actor:s.actor,place:'Encounter',
  sheet:{hp:10,max:12},revision:1,actions:actions.map(({id,verb,label})=>({id,verb,label}))});
const move=actions.find(a=>a.target.action==='move'&&String(a.target.key)===String(target));
A(move&&combat.moves.some(m=>m.id===move.id));
async function taps(){
  const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
    args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-networking']});
  try{
    const page=await browser.newPage({offline:true,isMobile:true,hasTouch:true});
    for(const name of ['room-orbit','combat-markers','combat-overlay'])
      await page.addScriptTag({path:require.resolve('../game/'+name+'.js')});
    for(const width of [320,390]){
      await page.setViewportSize({width,height:640});
      const input={combat,orbit,width,id:move.id};
      const missed=await page.evaluate(R.pick,{...input,suppress:true});
      A.equal(missed.reason,'input-loss');A(!missed.highlighted);
      const hit=await page.evaluate(R.pick,input);
      A.equal(hit.reason,null);A(hit.highlighted);
      const state=structuredClone(s);
      B.advance(state,state.fight,profile,actions.find(a=>a.id===hit.choice).target,[],()=>{});
      A.deepEqual(state.members.ally.position,target);
    }
  }finally{await browser.close()}
  console.log('PASS 4 readers, 2 restored squares, directed routes, 3 temporary exclusions, suppressed and committed picks at 320 and 390');
}
taps().catch(error=>{console.error(error);process.exitCode=1});
