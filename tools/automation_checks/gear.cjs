'use strict';
// Offline public character fixtures. The game still owns loadout eligibility,
// sheet order, label formatting, visible slots and the actual model.
const A=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {createRequire}=require('node:module');
const {Characters:C,Area,Tactics}=require('../../campaign/game-runtime.cjs');
const K=C.house43.creator,board=require('../../tests/class-board54.cjs');
const read=id=>fs.readFileSync(require.resolve(id),'utf8');
const play='5'.repeat(32);

// Run the existing private projection functions in memory. Only the member
// lookup is fixture-owned. Never open the desktop, a campaign or its journal.
function projection(){
 function extract(file,first,last,scope){
   const source=read(file),from=source.indexOf(first),to=source.indexOf(last,from);
   A(from>=0&&to>from&&from===source.lastIndexOf(first),'Review projection boundary in '+file);
   return vm.compileFunction("'use strict';return "+source.slice(from,to),Object.keys(scope),
     {filename:require.resolve(file)})(...Object.values(scope));
 }
 const member=(state,id)=>state.play.sheets[id];
 const carried=extract('../../campaign/dm-house43.cjs','function carried(state,k){','  // A read-only sheet',
   {member,rooms:require('../../campaign/dm-house-rooms43.cjs')});
 return extract('../../campaign/session-desktop40.cjs','function sheet(state,actor,shared=false){','  function showLoad(',
   {C,A:Area,valid:Area.valid,Tactics,dm:{member,carried,ruleEffects:1},growth:true,creator:2,
    kit:require('../../campaign/session-kit43.cjs'),powers:require('../../campaign/session-powers43.cjs'),
    require:createRequire(require.resolve('../../campaign/session-desktop40.cjs'))});
}
function client(){
 const source=['hero-assets','hero-equipment','hero-appearance'].map(id=>read('../../game/'+id+'.js')).join('\n;\n');
 const store=new Map();
 return vm.runInNewContext(source+'\n;({HeroEquipment,HeroAppearance,HeroAssets,parse:JSON.parse})',
   {localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)}});
}
const slotMap=rows=>Object.fromEntries(rows.map(({slot,id})=>[slot,id]));
function paired(){
 const {HeroEquipment:E,HeroAppearance:H,HeroAssets:assets,parse}=client(),sheet=projection();
 const map={...require('../../campaign/square.json'),startLevel:1,start:{hero:[2,1],ally:[2,2]}};
 const step=(s,action)=>board.roll(map,s,{revision:s.revision,actorId:'hero',intent:{kind:'act',aim:{action}}});
 const results=[];
 for(const [main,off] of [['shortsword','dagger'],['dagger','shortsword']]){
   const draft=K.defaults('rogue');
   draft.picks['gear-primary']=['shortsword'];draft.picks['gear-ready']=[main];
   const partyBuild=K.party(K.adjust(draft),{...K.defaults('fighter'),name:'Wren'});
   const sample=require('../../campaign/dm-house-events43.cjs').start({inventory:{entry:'fixture'}},
     {play,seed:1356,partyBuild});
   const initial=board.actors(map,sample.seed,draft.cls,partyBuild);
   const inventory=sample.sheets.hero.inventory;
   A(inventory.findIndex(r=>r.type==='shortsword')<inventory.findIndex(r=>r.type==='dagger'));
   const held=step(board.engage(map,{...initial,actors:sample.sheets}),'pair-'+off);
   const unit=held.battle.units.hero;
   A.equal(Tactics.primary(unit).id,main);A.equal(unit.secondWeapon,off);
   const left=step(held,'withdraw');A(left.battle.result);
   const returned=JSON.parse(JSON.stringify(left.actors));
   A.deepEqual(returned.hero.inventory,inventory);
   const fixture={main,off};
   for(const [mode,sheets,fight] of [['board',held.actors,{board:held.battle}],['room',returned,null]]){
     const state={play:{...sample,sheets,fight}},before=JSON.stringify(state);
     const hero={role:'rogue',sheet:sheet(state,'hero')},ally={role:'fighter',sheet:sheet(state,'ally',true)};
     const view={actor:'hero',...hero,companion:ally},reversed={actor:'ally',...ally,companion:hero};
     const [gear,peer]=E.party(view),expected={main,off,body:'leather'};
     A.deepEqual(slotMap(gear),expected);A.equal(gear.length,3);
     A.deepEqual(slotMap(peer),{body:'mail',main:'longsword',off:'shield'});
     A.deepEqual(E.party(reversed).reverse(),E.party(view));
     const prefs=H.read(play);
     // The strict preference decoder accepts plain data in the client realm.
     prefs.hero.pick=parse(JSON.stringify({...H.describe('rogue'),v:3,items:[],hidden:['main']}));
     A(H.write(play,prefs));
     const visible=E.compose(H.resolve('rogue','auto'),gear);
     const hidden=E.compose(H.resolve('rogue',H.read(play).hero.pick),gear);
     A.deepEqual(slotMap(visible.gear),expected);
     A.deepEqual(slotMap(hidden.gear),{off,body:'leather'});A.equal(hidden.gear.length,2);
     A.deepEqual(H.models(play,view)[0],hidden);
     A.deepEqual(H.models(play,reversed).reverse(),H.models(play,view));
     A.deepEqual(slotMap(H.models(play,view)[1].gear),slotMap(peer));
     A.equal(JSON.stringify(state),before);
     fixture[mode]=hero.sheet.equipment;
     if(mode==='room'){
       fixture.view={actor:view.actor,role:hero.role,sheet:{equipment:fixture.room},
         companion:{role:ally.role,sheet:{equipment:ally.sheet.equipment}}};
       fixture.hide=assets.gear[main].label;
     }
   }
   A.deepEqual(fixture.board,fixture.room);
   results.push(fixture);
 }
 return results;
}
module.exports={paired};
