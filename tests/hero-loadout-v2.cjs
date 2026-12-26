'use strict';
// Production creator and browser models, in memory. Never use a player save.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const K=require('../campaign/game-runtime.cjs').Characters.house43.creator;
const {catalog}=require('../tools/character-assets/catalog.cjs');
const rows=catalog().items.filter(x=>x.armor||x.shield||x.attack);
const src=['hero-assets','hero-equipment','hero-appearance'].map(id=>
 fs.readFileSync(require.resolve('../game/'+id+'.js'),'utf8')).join('\n;\n');
const store=new Map();
const {e,a,assets}=vm.runInNewContext(src+'\n;({e:HeroEquipment,a:HeroAppearance,assets:HeroAssets})',
 {localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)}});
const plain=x=>JSON.parse(JSON.stringify(x));
const summary=gear=>Array.from(gear,g=>g.slot+'='+g.id).sort();
const worn=equipment=>({sheet:{equipment}});
const slots=equipment=>summary(e.party(worn(equipment))[0]);
for(const row of rows){
 const id=row.type,slot=row.armor?'body':row.shield?'off':'main';
 assert.deepEqual(slots([row.name]),[slot+'='+id],id);
 assert.deepEqual(summary(e.inventory([{type:id,equipped:true}])),[slot+'='+id]);
}
const classes=Object.keys(K.classes);
for(const cls of classes){
 const d=K.defaults(cls),{gear}=K.review({...d,name:'Traveler'},'hero');
 const model=e.inventory(gear.inventory);
 const expected=gear.inventory.filter(x=>x.equipped).map(x=>x.type).sort();
 assert.deepEqual(Array.from(model,g=>g.id).sort(),expected,cls);
 assert.deepEqual(slots(gear.inventory.filter(x=>x.equipped).map(x=>x.name)),summary(model),cls);
}
assert.deepEqual(slots(['Dagger × 2']),['main=dagger','off=dagger']);
assert.deepEqual(slots(['Shortsword','Dagger']),['main=shortsword','off=dagger']);
const rooms=require('../campaign/dm-house-rooms43.cjs');
const inventory=Object.freeze(['dagger','leather','shortsword'].map(type=>({id:'hero-'+type,...rows.find(x=>x.type===type)})));
const playState={sheets:{hero:{inventory,loadout:{readyWeapon:'shortsword',secondWeapon:'dagger'}}},members:{hero:{}}};
const held=unit=>slots(rooms.sheetInventory(playState,'hero',unit).map(x=>x.name));
assert.deepEqual(held(),['body=leather','main=shortsword','off=dagger']);
assert.deepEqual(held({profile:{primary:{id:'dagger'}},secondWeapon:'shortsword'}),['body=leather','main=dagger','off=shortsword']);
assert.deepEqual(held({readyWeapon:'shortsword',secondWeapon:'dagger'}),held());
assert.deepEqual(rooms.carried(playState,'hero'),inventory);
assert.deepEqual(summary(e.inventory([{type:'custom',name:'Shield',equipped:true}])),[]);
assert.deepEqual(summary(e.inventory([{type:'sword',equipped:true}])),['main=longsword']);
assert.deepEqual(slots(['Unarmed strike','Unknown shield','constructor']),[]);
assert.deepEqual(summary(e.inventory([{type:'dagger',quantity:2,equipped:true},{type:'shield',equipped:false}])),['main=dagger']);
assert.deepEqual(summary(e.party({sheet:{carried:['Dagger'],equipment:[]}})[0]),[]);
const play='c'.repeat(32),key='andnd.appearance.1.'+play;
const hero={role:'fighter',...worn(['Chain mail','Shield','Longsword'])};
const ally={role:'wizard',...worn(['Quarterstaff'])};
const base=plain(a.describe('wayfarer'));
store.set(key,JSON.stringify({hero:{base:'warrior',pick:{...base,v:2,item:'sun-satchel'}},
 ally:{base:'wizard',pick:{...base,v:3,items:['sun-satchel','wayfinder-belt','trail-pack'],hidden:['main']}}}));
const before=store.get(key),v={...hero,actor:'hero',companion:ally};
const pair=plain(a.models(play,v));
assert.deepEqual(pair,plain(a.models(play,{...ally,actor:'ally',companion:hero})).reverse());
assert.deepEqual(summary(pair[0].gear),['body=mail','main=longsword','off=shield']);
assert.deepEqual(pair[0].items,['sun-satchel']);
assert.equal(pair[1].items.length,3);
assert.equal(pair[1].gear?.length??0,0);
const swapped=plain(a.models(play,{...v,...worn(['Chain mail','Longbow'])}))[0];
assert.deepEqual(summary(swapped.gear),['body=mail','main=longbow']);
assert.deepEqual(summary(a.models(play,{...v,...worn(['Chain mail'])})[0].gear),['body=mail']);
assert.equal(store.get(key),before);
assert.equal(assets.gear.longsword.label,'Longsword');
console.log(JSON.stringify({items:rows.length,classes:classes.length,swapped:true,multi:true,preserved:true}));
