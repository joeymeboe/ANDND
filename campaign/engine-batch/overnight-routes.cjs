'use strict';
// Offline comparisons only. Inventory describes approved modes, not menu
// coverage for a particular hero. Probe label enrichment separately.
const assert=require('node:assert/strict');
const {Characters:C,Square,createTactics,SpellPractice}=require('../game-runtime.cjs');
const K=C.creator2,E=require('../dm-house-events43.cjs');
const {inventory}=require('../magic-spells-readers.cjs');
const {present}=require('../session-spell-preview.cjs');
const Battle=require('../dm-house-battle43.cjs');
const Room=require('../session-room-attacks.cjs');
const {project}=require('../dm-house-board43.cjs');
function menu(fn){
  const out=[];
  fn((op,key,label,verb)=>out.push({op,key,label,verb}));
  return out;
}
function party(d){return K.party(d,{...K.defaults('fighter'),name:'Pip'})}
function room(d){
  const s=E.start({inventory:{entry:'road'}},{partyBuild:party(d),seed:248,play:'a'.repeat(32)});
  s.members.hero.position=[1,0,0];s.members.hero.light={kind:'torch',until:3600};
  // No opponent origins, so the real geometry loader is never invoked.
  s.fight={party:['hero'],effects:{hero:{},ally:{}},hp:[10],order:['hero','enemies'],index:0};
  return s;
}
function probes(){
  const s=room(K.defaults('wizard'));
  for(const level of [2,3]){
    const a=s.sheets.hero;
    s.sheets.hero=C.growth.apply(a,{level,picks:C.growth.options(a,level).picks});
  }
  const a=s.sheets.hero;
  assert(a.prepared.includes('magic-missile')&&a.prepared.includes('shield')&&a.slots[1]>0);
  const moves=s=>menu(push=>Battle.options(s,{label:'Opponent'},push));
  const missiles=()=>moves(s).filter(x=>x.key.action==='missile').map(x=>x.label);
  const both=missiles();
  a.slots[0]=0;
  const higherOnly=missiles();
  const d=K.adjust({...K.defaults('fighter'),origin:'Elf'});
  d.picks['origin-cantrip']=['fire-bolt'];
  const elf=K.adjust(d),e=room(elf),p=C.profile(e.sheets.hero);
  assert(p.innate.includes('fire-bolt')&&!e.sheets.hero.cantrips.includes('fire-bolt'));
  const doc={...require('../square.json'),startLevel:1};
  doc.encounter={...doc.encounter,at:[2,4]};
  const m=Square.create(doc,1832,'fighter',party(elf)),map=Square.map(doc);
  const t=createTactics(map.adapter(m)),board=t.create(m,m.floor);
  assert.equal(board.active,'hero');
  const boardMenu=menu(push=>project({board,party:m.members},m.actors,map.get(m.floor),t,push));
  d.picks['origin-cantrip']=['light'];
  d.picks['gear-mode']=['funds'];d.picks['gear-buy-1']=['components'];
  const lamp=room(K.adjust(d));
  lamp.fight=null;lamp.members.hero.light=null;
  assert(lamp.sheets.hero.inventory.some(i=>i.type==='components'&&i.quantity));
  const highElfLight={innate:C.profile(lamp.sheets.hero).innate.includes('light'),
    field:E.lights(lamp,'hero').some(([kind])=>kind==='magic')};
  return {highElfLight,magicMissile:{both,higherOnly},elfFireBolt:{
    board:boardMenu.some(o=>o.key.aim?.action==='fire-bolt'),
    room:moves(e).some(o=>o.key.action==='fire-bolt')}};
}
function report(){
  const hero=K.actor(K.defaults('wizard'),'hero'),profile=C.profile(hero);
  const s={actor:'hero',sheets:{hero},fight:{board:{units:{hero:{profile}}}}};
  const inv=inventory().filter(r=>r.status==='playable');
  const routes={};
  for(const mode of ['field','room','board']){
    const rows=inv.filter(r=>r.mode.startsWith(mode+'/'));
    const all=[...new Set(rows.map(r=>r.id))].sort();
    const primary=all.filter(id=>rows.some(r=>r.id===id&&
      !['follow','end','reaction','delegated'].includes(r.event)));
    const enriched=primary.filter(id=>{
      const slot=SpellPractice.get(id,profile)?.level||0;
      const choice=mode==='board'?{op:'board',key:{kind:'act',aim:{action:id,slot,element:'acid'}}}:
        mode==='room'?{op:'battle',key:{action:id==='magic-missile'?'missile':id}}:
        {op:'ability',key:{id,amount:slot}};
      const offer={...choice,label:'Synthetic'};
      const [shown]=present(s,[offer]);
      const [confirm]=present({...s,pending:offer},[{op:'confirm',label:'Confirm · Synthetic'}]);
      assert.equal(confirm.label,'Confirm · '+shown.label);
      return shown.label!==offer.label;
    });
    routes[mode]={all:all.length,primary:primary.length,enriched,
      nativeLabel:primary.filter(id=>!enriched.includes(id)),otherOnly:all.filter(id=>!primary.includes(id))};
  }
  return {unique:new Set(inv.map(x=>x.id)).size,routes,roomInline:[...Room.ids],probes:probes()};
}
module.exports={report,probes};
if(require.main===module)console.log(JSON.stringify(report(),null,2));
