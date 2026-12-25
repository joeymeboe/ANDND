'use strict';
const assert=require('node:assert/strict');
const {room,scene,cell,piece,lookup}=require('./world-fixture.cjs');
const W=require('../../campaign/spell-build/integration/world-objects.cjs');
const Timing=require('../../game/spell-timing.js');
const clone=x=>JSON.parse(JSON.stringify(x));
const item=(q,instance,weightLb)=>piece(q,{instance,weightLb,destroyed:false,airborne:false});
const next=s=>({...s,turn:Timing.next(s.turn,'hero'),revision:s.revision+1,turnNo:s.turnNo+1});
const request=s=>({actor:'hero',stamp:s.sceneStamp,instance:s.effects[0].instance,revision:s.revision,decision:'pick'});
function command(s,props){
  const n=next(clone(s)),e=request(n);
  Object.assign(n.offer,props,{instance:e.instance,accessible:true});
  return n.offer.spell==='mage-hand'?W.hand(n,e,lookup,scene(n,e.actor)):W.cargo(n,e,lookup);
}
const cases=['mending','hand','disk','water','purify'];
const run=id=>!process.argv[2]||process.argv[2]===id;
if(process.argv[2])assert(cases.includes(process.argv[2]));
if(run('mending')){
  const f=room(W,'mending',0,['pot'],{touch:true,accessible:true,object:'pot-1',site:'seam'},{context:'field'});
  const seam={id:'seam',kind:'break',partsPresent:true,inches:[12,1,2]};
  f.s.units.pot={...item(1,'pot-1',4),repairable:true,damageSites:[seam,{...seam,id:'other'}],magicLost:true};
  const n=f.cast([],s=>s.units.pot.damageSites[0].inches[0]=13);
  assert.equal(n.clock,f.s.clock+60);
  assert.deepEqual(n.units.pot.damageSites.map(x=>x.id),['other']);
  assert(n.units.pot.magicLost);
}
if(run('hand')){
  const f=room(W,'mage-hand',0,[],{center:cell(2),clearance:true});
  f.s.units.folio=item(2,'book-1',10);
  f.s.units.chest={...item(4,'chest-1',15),closable:true,closed:true,fasteners:[],contents:[]};
  const initial=f.cast(),move={clearance:true,contactFree:true,path:[],item:'folio',serial:'book-1'};
  const heavy=clone(initial);heavy.units.folio.weightLb=11;
  assert.throws(()=>command(heavy,{...move,mode:'take'}));
  let n=command(initial,{...move,mode:'take'});
  n=command(n,{...move,mode:'move',path:[3,4].map(q=>cell(q))});
  assert.equal(n.units.folio.position.q,4);assert(n.units.folio.carriedBy);
  const drop=command(n,{mode:'dismiss'});
  assert(!drop.effects.length&&!drop.units.folio.carriedBy&&!drop.units.folio.airborne);
  assert.equal(drop.turn.actions,0);
  const released=W.reconcile(n,{...next(n),effects:[]});
  assert(!released.units.folio.carriedBy&&!released.units.folio.airborne);
  const open={...move,mode:'open',item:'chest',serial:'chest-1',unlocked:true};
  const locked=clone(initial);locked.units.chest.fasteners=[{engaged:true}];
  assert.throws(()=>command(locked,{...open,path:[cell(3),cell(4)]}));
  const opened=command(initial,{...open,path:[cell(3),cell(4)]});
  assert(!opened.units.chest.closed);
  const storage={...move,container:'chest',containerSerial:'chest-1',fits:true};
  const returned=command(opened,{...move,path:[cell(3),cell(2)],mode:'take'});
  const stored=command(returned,{...storage,path:[cell(3),cell(4)],mode:'stow'});
  assert.deepEqual(stored.units.chest.contents,['folio']);
  const retrieved=command(stored,{...storage,mode:'retrieve'});
  assert(!retrieved.units.chest.contents.length&&retrieved.units.folio.airborne);
}
if(run('disk')){
  const f=room(W,'tensers-floating-disk',1,[],{center:cell(0),clearance:true,ground:true,unoccupied:true},
    {mode:'ritual',context:'field'});
  f.s.units.hero.position=cell(1);f.s.units.ally.position=cell(2);
  f.s.units.load=item(0,'load-1',500);f.s.units.extra=item(0,'extra-1',1);
  const n=f.cast();assert.equal(n.clock-f.s.clock,606);
  const load={mode:'load',handlingReviewed:true,safeDrop:true,item:'load',serial:'load-1'};
  const full=command(n,load),gone=command(full,{...load,item:'extra',serial:'extra-1'});
  assert(!gone.effects.length&&!gone.units.load.airborne&&!gone.units.extra.airborne);
  const far=next(clone(full));
  far.units.hero.position=cell(6);
  const moved=W.moved(full,far,(a,b,r)=>({actor:r.caster,stamp:a.sceneStamp,instance:r.instance,
    revision:a.revision,reviewed:true,blocked:false,clearance:true,contactFree:true,path:[cell(1),cell(2)]}));
  assert.equal(moved.units.load.position.q,2);
  const apart=next(clone(moved));apart.units.hero.position=cell(24);
  const fallen=W.moved(moved,apart);
  assert(!fallen.units.load.airborne&&!fallen.effects.length);
}
if(run('water')){
  const f=room(W,'create-or-destroy-water',2,[],{mode:'create',store:'barrel',amount:20});
  f.s.stores={barrel:{kind:'container',place:'room',position:cell(2),open:true,clear:true,
    carriedBy:null,access:['hero'],accepts:'water',free:20}};
  const n=f.cast([],x=>x.offer.amount=21);
  assert.equal(n.stores.barrel.free,0);
  Object.assign(f.s,{stores:n.stores,provisions:n.provisions});
  Object.assign(f.s.offer,{mode:'destroy',amount:4,contentsReviewed:true});
  const out=f.cast();
  assert.equal(out.stores.barrel.free,4);assert.equal(out.provisions['water-2'][0].amount,16);
  f.s.units.candle={...item(1,'wax',1),burning:true,normalFlame:true,exposed:true};
  Object.assign(f.s.offer,{mode:'rain',exposureReviewed:true,center:cell(0),direction:{q:1,r:0},includeOrigin:false});
  assert(!f.cast().units.candle.burning);
  f.s.offer.mode='fog';f.s.offer.naturalOnly=true;
  f.s.places.room.naturalFog=[cell(7),cell(8)];
  assert.deepEqual(f.cast().places.room.naturalFog,[cell(8)]);
}
if(run('purify')){
  const f=room(W,'purify-food-and-drink',1,[],{center:cell(2),provisionsReviewed:true});
  f.s.stores={a:{place:'room',position:cell(3)},b:{place:'room',position:cell(4)}};
  const food={kind:'food',site:'a',amount:1,magical:false,poisons:['p'],diseases:['d'],spoils:150};
  f.s.provisions={meal:[food,{...food,magical:true},{...food,site:'b'}]};
  const [clean,magic,outside]=f.cast().provisions.meal;
  assert(!clean.poisons.length&&!clean.diseases.length&&clean.spoils===150);
  assert(magic.poisons.length&&outside.diseases.length);
}
console.log('PASS world objects',cases.filter(run).join(', '));
