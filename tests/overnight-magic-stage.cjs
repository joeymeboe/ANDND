'use strict';
// Check the integrated desktop directly, on disposable journals only.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {isDeepStrictEqual:eq}=require('node:util');
const root=path.resolve(__dirname,'..');
const work=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-stage-'));
const check=(ok,msg)=>{if(!ok)throw Error(msg)};
const load=k=>require(path.join(root,'campaign',k+'.cjs'));
function draft(){
  const K=load('game-runtime').Characters.house43.creator;
  const d=K.defaults('wizard');
  Object.assign(d.picks,{'class-book':['mage-armor','identify','shield','detect-magic','magic-missile','feather-fall'],
    'class-prepared':['mage-armor','shield','detect-magic','magic-missile']});
  return K.party(K.adjust(d),{...K.defaults('cleric'),name:'Iris'});
}
function scenario(ongoing=false){
  // Only the native final exchange is exercised here. A synthetic reader
  // seeds its own disposable journal. No real reader accepts this fixture.
  const E=load('dm-house-events43'),G=load('room-geometry43'),geo=G.load(G.full);
  const x=load('dm-house-sources43').sources(),travel=load('dm-house-crossings43').bind(x,geo);
  const incidents=load('dm-house-incidents43').bind(x,travel);
  const lookup=load('mapmaking/v2/release/catalog').lookup();
  const [id,p]=Object.entries(G.proximity().records).find(([,p])=>!p.hold&&p.marks.some(m=>m.role==='printed-X'));
  const place=p.places[0],area=geo.places[place],r=lookup(place).registered;
  const here=r.samples.find(x=>eq(x.at,p.trigger)),origins=p.marks.filter(m=>m.role==='printed-X').map(m=>m.at);
  const index=origins.findIndex(q=>here.neighbors.some(v=>eq(q,v)));
  const revision=E.tag(['stage-illustration']),rules=E.tag(['stage-rules']);
  const actor='hero',head=s=>E.tag([revision,s.play,s.rows]);
  function start(input){
    const s=E.start(x,input),m=s.members[actor];
    m.place=place;m.position=origins[index];m.light={kind:'torch',until:600};
    travel.notice(s,actor,E.canSee(s,actor));
    travel.step(s,here.at,E.canSee);
    const f=s.fight={id,place,slot:id,party:[actor],lead:actor,present:[],origins,
      hp:origins.map((_,i)=>Number(i===index||ongoing&&i===(index+1)%origins.length))};
    load('dm-house-battle43').create(s,f,x.profiles.profiles[id]);
    f.index=f.order.indexOf(actor);
    const choices=[];
    incidents.options(s,(op,key,label,verb)=>choices.push({op,key,label,verb}));
    s.pending=choices.find(c=>c.key.action==='missile'&&c.key.key===index&&!c.key.slot);
    check(s.pending,'No prepared offer');
    return {revision,play:s,rows:[]};
  }
  const confirm=E.tag(['review']);
  function choose(state,q){
    check(q.head===head(state)&&q.id===confirm&&state.play.pending,'Invalid review');
    const s=structuredClone(state.play),c=s.pending,rows=[];
    s.pending=null;
    incidents.perform(s,c,rows);
    check(ongoing?!!s.fight&&s.fight.hp[index]===0:!s.fight&&s.cleared[id],'Unexpected fight outcome');
    s.revision++;s.history.push({id:confirm});
    return {revision,play:s,rows};
  }
  function observe(state){
    const s=state.play,m=s.members[actor];
    return {play:s.play,head:head(state),actor,place,edition:geo.edition,floor:area.floor,
      position:m.position,facing:m.facing,cells:m.cells,known:m.known,visited:m.visited,exits:[],
      trail:{visits:{[place]:'Test'},exits:{}},combat:!!s.fight,paused:false,pending:!!s.pending,concluded:false};
  }
  function view(state){
    const pending=!!state.play.pending;
    return {head:head(state),actor,place:'Test',name:'Mage',other:'Iris',pending,paused:false,
      people:[],facts:[],items:[],bag:[],journal:[],outcome:null,text:'Test',
      actions:pending?[{id:confirm,verb:'confirm',label:'Confirm'}]:[]};
  }
  return {revision,rules,start,choose,observe,head,view,catalog:load('dm-house43').open().catalog,
    restore(state,h){check(head(state)===h,'Invalid fixture');return state},
    member:(s,k)=>s.play.sheets[k],
    steps:s=>s.play.revision?[{revision:1,head:head(s)}]:[],
    resolve(s,h){check(h.head===head(s),'Wrong receipt');return s.rows},
    scene:s=>({...observe(s),actions:[],at:{hero:place},positions:{hero:s.play.members.hero.position}}),
    walkGraph:()=>({cells:area.cells})};
}
function run(){
  const desktop=load('session-desktop40'),wire=load('session-zero44').playReply;
  const {read}=load('magic-map'),room=load('room-house43');
  const prefs={magicMap:1,magic:1,orbit:1,floor:1},play='2'.repeat(32);
  let db,serial=0;
  const send=q=>JSON.parse(wire(db,'c'.repeat(32),{play,width:320,...prefs,...q})).view;
  function choose(v,a){
    check(a,'No legal action');
    return send({op:'choose',stamp:v.stamp,choice:a.id,operation:(++serial).toString(16).padStart(32,'0')});
  }
  try{
    if(process.argv.includes('--ongoing')){
      const dm=scenario(true);
      db=desktop.open(path.join(work,'ongoing'),dm,room.open(dm));
      const pending=send({op:'new',draft:draft()});
      const hit=choose(pending,pending.actions[0]);
      check(hit.encounter&&!hit.pending&&hit.magic?.events[0]?.phase==='hit'&&hit.magic.events[0].count===3,
        'Missing ongoing hit');
      check(!hit.frame&&!hit.chart&&!hit.magicMap&&hit.sheet.slots[0]===pending.sheet.slots[0]-1,
        'Unexpected active geometry or payment');
      const resumed=send({op:'resume'});
      check(resumed.encounter&&!resumed.magicMap&&!resumed.magic?.events?.length,'Replay during combat');
      console.log('PASS separate ongoing hit stayed compact, one payment, no frame or chart, no replay');
      return;
    }
    const ordinary=load('dm-house43').open();
    db=desktop.open(path.join(work,'ordinary'),ordinary,room.open(ordinary));
    let v=send({op:'new',draft:draft()});
    v=choose(v,v.actions.find(a=>a.label.startsWith('Mage Armor')));
    check(v.pending&&!v.magicMap,'Preview disclosed');
    v=choose(v,v.actions.find(a=>a.verb==='cancel'));
    check(!v.pending&&!v.magicMap&&eq(v,send({op:'resume',magicMap:0})),'Cancellation changed view');
    db.close();db=null;
    const dm=scenario();
    db=desktop.open(path.join(work,'disposable'),dm,room.open(dm));
    const pending=send({op:'new',draft:draft()});
    check(pending.encounter&&pending.pending&&!pending.magicMap,'Combat preview exposed');
    v=choose(pending,pending.actions[0]);
    check(v.frame?.walk&&v.frame?.orbit&&v.magic?.events.length===1,'Session projection missing');
    const item=read(v)?.items[0];
    check(item?.legs?.length===3&&item.legs.every(([a,b])=>a===v.frame.actors[0]&&b===v.frame.orbit.points.length-1),
      'No verified endpoint');
    const resumed=send({op:'resume'});
    check(!resumed.magicMap&&!resumed.magic?.events?.length,'Replayed impact');
    const {magic,magicMap,...normal}=structuredClone(v);
    normal.frame.orbit.points.pop();
    for(const image of normal.frame.views)image.points.pop();
    check(eq(normal,resumed)&&!normal.actions.length&&!normal.frame.portals.length&&
      !normal.frame.walk.routes.length,'Ordinary view or controls changed');
    check(v.sheet.slots[0]===pending.sheet.slots[0]-1,'Incorrect debit');
    console.log('PASS ordinary cancellation and legacy parity, native synthetic finishing exchange, three legs, one debit, no controls or repeated impact');
  }finally{db?.close()}
}
try{run()}catch(e){
  const publicError=String(e.stack).includes('at check ('+__filename);
  console.error(publicError?e.message:'Stage unavailable',
    [...String(e.stack).matchAll(/\/(?!private)([a-z0-9-]+\.cjs):(\d+):/gi)].slice(0,5).map(m=>m[1]+':'+m[2]).join(' '));
  process.exitCode=1;
}finally{fs.rmSync(work,{recursive:true,force:true})}
