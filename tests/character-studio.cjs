'use strict';
// Independent of renderer timing. Never touches real browser storage.
const A=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs'),vm=require('node:vm');
// Strings persisted before the studio. Keep their rendering and labels stable.
const defaults={fighter:'warrior',paladin:'warrior',druid:'ranger',sorcerer:'wizard',
 warlock:'wizard',pugilist:'monk',tarocchi:'wizard',mystic:'monk'};
const title=id=>id?id[0].toUpperCase()+id.slice(1):'Adventurer';
const file=require.resolve('../game/hero-appearance.js');
const spec={
  "catalog": {
    "build":["Original","Lean","Broad"],
    "face":["Original","Angular","Round"],
    "skin":["Original","Porcelain","Sand","Bronze","Umber","Ebony","Olive"],
    "hair":["Outfit","Crop","Bob","Topknot","Braids"],
    "hairColor":["Original","Ebony","Chestnut","Copper","Gold","Silver","Plum"],
    "cloth":["Original","Ruby","Saffron","Forest","Lagoon","Cobalt","Amethyst","Pearl","Onyx"]
  },
  "colors":{
    "skin":[null,"#f5cfb4","#dfa878","#b46c43","#804529","#512d24","#ada16a"],
    "hairColor":[null,"#2c2126","#743d27","#c6592a","#e6b659","#c6cad8","#753c6a"],
    "cloth":[null,"#b93542","#e29524","#388350","#167e84","#445bba","#8554a9","#ddd5be","#353344"]
  }
};
const legacy=require(file);
const seats=['hero','ally'],id='4'.repeat(32),other='5'.repeat(32);
const models=['rogue','warrior','cleric','wizard','ranger','barbarian','monk','bard'];
const classes=[...models,'fighter','paladin','druid','sorcerer','warlock','pugilist','tarocchi','mystic','other'];
const registry={v:1,styles:Object.freeze({wayfarer:'Wayfarer'}),items:Object.freeze({'sun-satchel':'Sun Satchel'})};
const imported=()=>{delete require.cache[file];return require(file)};
globalThis.HeroAssets=registry;
const H=imported();
A.deepEqual(Object.keys(legacy.choices),models);
A.deepEqual(H.choices,{...legacy.choices,...registry.styles});
for(const k of ['catalog','colors']){
 A.deepEqual(H[k],spec[k]);
 A(Object.isFrozen(H[k])&&Object.values(H[k]).every(Object.isFrozen));
}
A(Object.isFrozen(H.choices));
const original={v:1,style:'auto',build:0,face:0,skin:0,hair:0,hairColor:0,cloth:0};
const custom={v:1,style:'auto',build:2,face:1,skin:4,hair:3,hairColor:2,cloth:5};
const accessory={...custom,v:2,style:'wayfarer',item:'sun-satchel'};
for(const cls of classes)for(const pick of ['auto',...models]){
 const expected=pick!=='auto'?pick:models.includes(cls)?cls:defaults[cls]??null;
 A.equal(H.resolve(cls,pick),expected);
 A.equal(H.label(cls,pick),(pick==='auto'?'Auto · ':'')+title(expected));
 A.equal(H.value(H.describe(pick)),pick);
}
A.deepEqual(H.describe(),original);A.equal(H.value('wayfarer'),'wayfarer');
A.equal(H.resolve('fighter','wayfarer'),'wayfarer');
A.deepEqual(H.resolve('fighter',custom),{...custom,style:'warrior'});
A.deepEqual(H.resolve('no-class',custom),custom);
A.equal(H.resolve('no-class','auto'),null);
A.deepEqual(H.describe({...custom,hair:0}),{...custom,hair:0,hairColor:0});
A.equal(H.value({...original,hairColor:2}),'auto');
A.deepEqual(H.value(Object.freeze(accessory)),accessory);
A.deepEqual(H.value({...accessory,item:'missing'}),{...custom,style:'wayfarer'});
A.deepEqual(H.describe({...accessory,style:'removed'}),{...accessory,style:'auto'});
A.deepEqual(legacy.value(accessory),custom);
A.deepEqual(legacy.describe({...accessory,style:'wizard'}),{...custom,style:'wizard'});
A.deepEqual(H.describe({...custom,v:2}),custom);
A.equal(H.value({...original,v:2,item:''}),'auto');
A.deepEqual(H.value({...original,v:2,item:accessory.item}),{...original,v:2,item:accessory.item});
A.equal(H.value({...original,style:'__proto__'}),'auto');
const clone=H.describe(custom);clone.skin=2;A.equal(custom.skin,4);
A.equal(JSON.stringify(H.value(Object.fromEntries(Object.entries(accessory).reverse()))),JSON.stringify(accessory));
let getters=0;
const bad=[null,true,[],42,'missing',{},{...custom,extra:false},{...custom,v:3},{...custom,style:null},{...custom,item:''},
 {...custom,get cloth(){getters++;return 2}},Object.create(custom),{...custom,[Symbol('bogus')]:1}];
for(const [field,labels] of Object.entries(spec.catalog)){
 for(const n of [-1,labels.length,.5,NaN,Infinity,true,null,'2'])bad.push({...custom,[field]:n});
 for(const n of labels.keys())A.equal(H.describe({...custom,[field]:n})[field],n);
}
for(const p of bad)A.equal(H.value(p),'auto');
A.equal(getters,0);
let writeFails=false,readFails=false;
const data=new Map();
globalThis.localStorage={
 getItem(k){if(readFails)throw Error('Blocked');return data.get(k)??null},
 removeItem(k){data.delete(k)},
 setItem(k,v){if(writeFails)throw Error('Quota');data.set(k,String(v))}
};
const view={actor:'hero',role:'fighter',companion:{role:'paladin'}};
const initial=()=>({hero:{base:'warrior',pick:custom},ally:{base:'wizard',pick:accessory}});
writeFails=true;A.equal(H.reserve(id,initial()),null);writeFails=false;
readFails=true;A.equal(H.reserve(id,initial()),null);readFails=false;
const rollback=H.reserve(id,initial());
A.equal(typeof rollback,'function');A.equal(H.reserve(id,initial()),null);
rollback();A.equal(data.size,0);
const oldRollback=H.reserve(other,initial());
const edited=H.read(other);edited.hero.pick='monk';A(H.write(other,edited));
oldRollback();A.equal(H.read(other).hero.pick,'monk');
data.clear();
const fresh=H.read(id);
A.deepEqual(H.models(id,view),['warrior','warrior']);
fresh.hero.pick=custom;A(H.write(id,fresh));
const cancelled=H.describe(H.read(id).ally.pick);cancelled.cloth=8;
A.deepEqual(H.models(id,view),[{...custom,style:'warrior'},'warrior']);
const stale=H.read(id),committed=H.read(id);
committed.ally.pick=accessory;A(H.write(id,committed));
stale.hero.pick='wizard';A.equal(H.write(id,stale),false);
A.equal(H.write(other,committed),false);
for(const k of seats){
 const rows=H.read(id);rows[k].pick='ranger';
 writeFails=true;A.equal(H.write(id,rows),false);writeFails=false;
 A.deepEqual(H.read(id),committed);
}
readFails=true;const unreadable=H.read(id);readFails=false;
A.equal(H.write(id,unreadable),false);
H.observe(id,view);H.observe(id,{...view,actor:'ally',role:'paladin'});
const cold=imported(),pair=[{...custom,style:'warrior'},accessory];
A.deepEqual(cold.models(id,view),pair);
A.deepEqual(cold.models(id,{actor:'ally'}),[pair[1],pair[0]]);
A.deepEqual(cold.models(other,view),['warrior','warrior']);
A.deepEqual(cold.models(id,{actor:'enemy'}),[]);
A.equal(data.size,1);A.equal([...data.keys()][0],'andnd.appearance.1.'+id);
A.deepEqual(JSON.parse([...data.values()][0]),{hero:{base:'warrior',pick:custom},ally:{base:'warrior',pick:accessory}});
const script=fs.readFileSync(path.join(__dirname,'../game/object-session.js'),'utf8');
let draws=0,opened=0,closed=0,lost=0;
const context={HeroAppearance:H,localStorage,Image:class{},RoomHero:{create(){opened++;return {
 draw(cam,poses){A.equal(poses.length,1);draws++},dispose(){closed++}}}},
 document:{createElement(){return {getContext:()=>({viewport(){},clearColor(){},enable(){},depthFunc(){},clear(){},getExtension(){return{loseContext(){lost++}}}}),toDataURL:()=>'mock:'+draws}}}};
const api=vm.runInNewContext(script+'\nObjectSession',context);
const paint=(...models)=>{
 const faces=models.map(model=>({model,face:{isConnected:true,replaceChildren(img){this.firstElementChild=img}}}));
 api.illustrate(faces);return faces.map(f=>f.face.firstElementChild.src);
};
const first=paint(pair[0],structuredClone(pair[0]),pair[1]);
A.equal(draws,2);A.equal(first[0],first[1]);A.notEqual(first[0],first[2]);
A.deepEqual(paint(...cold.models(id,view)),[first[0],first[2]]);A.equal(draws,2);
const variant={...pair[1],item:''};
A.notEqual(paint(variant)[0],first[2]);
const oldest={...pair[0],skin:1,hair:1,cloth:1};
const before=paint(oldest)[0];
const batch=Array.from({length:16},(_,i)=>({...oldest,cloth:1+i%8,hair:2+(i>>3)}));
const all=paint(...batch);
A.equal(new Set(all).size,16);
A.notEqual(paint(oldest)[0],before);
A.equal(paint(batch.at(-1))[0],all.at(-1));
A(opened===closed&&closed===lost);
console.log(JSON.stringify({originalComparisons:classes.length*9,catalogMatch:true,invalid:bad.length,unchangedStrings:9,newStrings:1,versions:[1,2],sameClass:true,cancel:true,availabilityFallback:true,accessoryOnly:true,staleAndCrossRefused:true,readFailure:true,failedWrites:2,coldSwap:true,syntheticThumbnailCheck:{distinct:16,eviction:true,reuse:true,disposed:closed}}));
