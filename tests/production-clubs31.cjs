// Local source review. Numeric identifiers and aggregate outcomes only.
// The sample builds are independent inputs and never stored as actors.
'use strict';
const a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {local,prepare}=require('../campaign/club-lab31.cjs');
let stage='source';
function run(){
 const apply=local(),read=id=>fs.readFileSync(path.join(__dirname,'../private/player-content',id),'utf8');
 const raw={text:read('Pugilist-3.5.json'),index:read('pugilist-35-source-trace.json'),
   pages:Array.from({length:11},(_,i)=>read('p'+String(i+1).padStart(2,'0')+'.txt'))};
 const changed=edit=>{const trial=structuredClone(raw);edit(trial);a.throws(()=>prepare(trial))};
 changed(x=>x.text+=' ');changed(x=>x.pages[3]+=' ');
 changed(x=>{const y=JSON.parse(x.index);y.clubs[0].enabled=true;x.index=JSON.stringify(y)});
 changed(x=>{const y=JSON.parse(x.index);y.rows.at(-1).firstLevel=1;x.index=JSON.stringify(y)});
 const build=level=>({level,scores:{str:16,dex:10,con:14,int:11,wis:12,cha:16},
   improvements:[4,8,12,16,19].filter(v=>v<=level).map(level=>({level,gains:['dex','dex']}))});
 let accept=0,reject=0;
 const checked=input=>{
   const initial=structuredClone(input),actual=apply(input);
   a.deepEqual(input,initial);a.equal(actual.playable,false);
   a.deepEqual(apply(JSON.stringify(initial)),actual);
   accept++;return actual.history;
 };
 const final=(branch,level,...events)=>checked({branch,build:build(level),events}).at(-1);
 const e=(...args)=>final(...args).effect,s=(...args)=>final(...args).state;
 const no=(branch,level,...events)=>{a.throws(()=>apply({branch,build:build(level),events}));reject++};
 const next=(turns=1)=>({kind:'next',turns}),rest=duration=>({kind:'rest',duration});
 const short=rest('short'),long=rest('long');
 const hit={kind:'attack',source:'unarmed',target:'a',hit:true,damage:6};
 const miss={...hit,hit:false,damage:0};
 const trainer=(existing,select)=>({kind:'training',existing,select});
 const toggle={kind:'toggle'},presence={kind:'presence',ability:'cha',timing:'before'};
 const target=(id,distance,save)=>({id,distance,sees:true,save});
 const crowd={kind:'audience',condition:'fear',targets:[target('a',30,13),target('b',5,14),target('c',31,null)]};
 const repeat={kind:'repeatSave',id:'a',trigger:'allyDamage',total:14};
 const mobility={kind:'mobility',base:30,jump:12,dash:true};
 const finisher={kind:'signature',source:'class',distance:40,speed:40,inReach:true,hit:true};
 const opening={kind:'opening',targetActed:false},test={kind:'investigate',ability:'wis',skill:'insight'};
 const focus={kind:'focus',target:'foe',visible:true,enemy:true,distance:30};
 const focusEffect={kind:'focusEffect',target:'foe',type:'weapon'};
 const settle={kind:'settle',place:'town'},familiar={kind:'local',place:'town',skill:'perception',proficient:true,combat:false};
 const senses={kind:'senses'},blind={kind:'perception',condition:'blind'};
 const partner={kind:'companion'},command={kind:'command',order:'help',vocal:true};
 const share={kind:'share',count:2},coordinate={kind:'coordinate',visible:true};
 const protect={kind:'protect',attack:true,damage:1,inRange:true};
 const magic={kind:'magic',language:'sylvan'},form={kind:'form',expand:false,room:true};
 const grow={...form,expand:true},flurry={kind:'flurry'},budget={kind:'invocationBudget',onLevelGain:true};
 const reroll={kind:'reroll',source:'unarmed',rolls:[1,2,1],replace:[1,null,3]};
 const cap={kind:'capstone',inReach:true,hp:100,total:16,targets:[target('a',30,16)]};
 const victim=(id,saves,die)=>({id,distance:60,sees:false,hears:true,saves,die});
 const taunt={kind:'provoke',mass:false,targets:[victim('a',[12],2)]};
 const trick={kind:'trick',effect:'slow',target:'a',distance:null,saves:[13]};
 const threat={kind:'threat',ability:'cha',skill:'intimidation'};
 const mass={...taunt,mass:true,targets:[victim('a',[20],null),victim('b',[11],1)]};
 const refund={kind:'markedHit',attacker:'a',hit:true};
 const escape={kind:'escape',held:true,first:true,second:false};
 const intercept={kind:'intercept',hostile:true,movement:true,provokes:true};
 const pin={kind:'pin',inRange:true,success:true};
 const cover={kind:'cover',holdingEnemy:true,attackerHeld:false,missed:true,type:'weapon',redirect:true};
 const carry={kind:'carry',relativeSize:0,held:true},grip={kind:'grip',source:'unarmed',natural:19,held:true};
 stage='grants';
 // Independent examples in source order. One feature can have several
 // subchoices. Its level is looked up in the reviewed dependency index.
 const families=[
   [[3,trainer([],['performance'])],[3,toggle],[6,toggle,crowd],[11,mobility],[17,toggle,finisher]],
   [[3,opening],[3,test],[6,focus],[11,long,settle],[17,senses]],
   [[3,trainer([],['animal-handling'])],[3,command],[3,hit,share],[6,partner],[6,hit,coordinate],[11,protect],[17,partner]],
   [[3,magic],[3,form],[6,budget],[11,grow],[17,cap]],
   [[3,trainer([],['intimidation'])],[3,taunt],[6,hit,trick],[11,threat],[17,mass]],
   [[3,escape],[6,cover],[11,carry],[17,grip]]
 ];
 let grants=0;
 for(const [i,list] of families.entries()){
   const branch=i+1;
   for(const [level,...events] of list){
     const result=e(branch,level,...events);grants++;
     if(i===2&&events[0]===partner){
       a.equal(result.magical,true);a.equal(result.advanced,level===17);
       const before=e(branch,level-1,partner);
       a.equal(level===17?before.advanced:before.magical,false);
     }else no(branch,level-1,...events);
     for(let other=1;other<=6;other++)if(other!==branch)no(other,20,...events);
   }
 }
 a.equal(grants,31);
 for(const branch of [0,7,'1',null])no(branch,5,next());
 no(1,5,{...toggle,level:20});no(1,5,{kind:'counter'});no(2,5,{kind:'unknown'});
 no(1,5,...Array(129).fill(toggle));no(1,5);
 a.throws(()=>apply({branch:1,build:build(5),events:[toggle],actor:{}}));
 stage='training';
 for(const [branch,skill,alt] of [[1,'performance',['intimidation','persuasion']],[3,'animal-handling',['survival','perception']],[5,'intimidation',[]]]){
   for(const choice of alt){
     a.deepEqual(e(branch,3,trainer([skill],[choice])).added,[choice]);
     no(branch,3,trainer([],[choice]));no(branch,3,trainer([skill,choice],[choice]));
   }
   no(branch,3,trainer([skill],[skill]));no(branch,3,trainer([],[skill]),trainer([],[skill]));
 }
 a.deepEqual(e(5,3,trainer(['intimidation'],[])).added,[]);
 for(const pair of [['insight','investigation'],['insight','perception'],['investigation','perception']])
   a.deepEqual(e(2,3,trainer([],pair)).added,pair);
 no(2,3,trainer([],['insight','insight']));no(2,3,trainer([],['insight','arcana']));
 stage='one';
 const guard={kind:'guard',die:4,pool:'reserve'};
 a.equal(e(1,3,toggle,presence).modifier,3);no(1,3,presence);no(1,3,toggle,{...presence,timing:'after'});
 no(1,3,toggle,toggle);no(1,3,toggle,next(),toggle,presence);no(1,3,toggle,guard);
 const reserved=final(1,3,toggle,next(),guard);
 a.deepEqual([reserved.state.moxie,reserved.state.reserve,reserved.effect.points],[2,5,9]);
 a.equal(s(1,3,toggle,presence,short).reserve,5);a.equal(s(1,3,toggle,presence,long).reserve,6);
 const low=build(3);low.scores.cha=3;
 a.equal(checked({branch:1,build:low,events:[toggle,presence]}).at(-1).state.reserve,0);
 no(1,3,toggle,...Array(7).fill(presence));
 a.deepEqual(e(1,6,toggle,crowd),{condition:'fear',dc:14,failed:['a'],turns:10});
 a(e(1,6,toggle,crowd,repeat).ended);
 no(1,6,toggle,crowd,repeat,repeat);no(1,6,toggle,crowd,next(10),repeat);
 no(1,6,toggle,crowd,short,crowd);e(1,6,toggle,crowd,long,crowd);
 no(1,6,toggle,hit,crowd);no(1,6,toggle,crowd,hit);
 a.deepEqual(e(1,11,mobility),{speed:40,jump:24,dash:true});
 no(1,17,finisher);no(1,17,toggle,{...finisher,distance:41});
 no(1,17,toggle,finisher,short,finisher);
 a.equal(e(1,17,toggle,finisher,long,finisher).critical,true);
 const failed={...finisher,hit:false};no(1,17,toggle,failed,next(9),finisher);
 a.equal(e(1,17,toggle,failed,next(10),finisher).stunThrough,12);
 for(const action of [{kind:'pair',pool:'reserve'},{kind:'quickMove',choice:'shove',pool:'reserve'}]){
   const charged=s(1,6,toggle,next(),hit,action);
   a.equal(charged.reserve,5);a.equal(charged.moxie,4);a(!charged.bonus);
   no(1,6,hit,action);no(2,6,hit,action);
 }
 no(1,6,toggle,next(),{kind:'pair',pool:'reserve'});
 stage='two';
 a(e(2,3,opening).attackAdvantage);a(!e(2,3,next(),opening).attackAdvantage);
 a(!e(2,3,{...opening,targetActed:true}).attackAdvantage);
 no(2,3,{...test,ability:'int'});no(2,3,test,test,test);
 a.equal(s(2,3,test,test,short).moxie,2);
 a.deepEqual(e(2,6,focus,focusEffect),{defense:3,advantage:true});
 a.deepEqual(e(2,6,focus,{...focusEffect,type:'other'}),{defense:3,advantage:false});
 for(const fields of [{distance:31},{enemy:false},{visible:false}])no(2,6,{...focus,...fields});
 a.equal(e(2,6,focus,next(),{...focus,target:'new'},focusEffect).defense,0);
 a.equal(e(2,6,focus,next(10),focusEffect).defense,0);no(2,6,focus,focus);
 no(2,11,short,settle);a.equal(e(2,11,long,settle,familiar).extra,4);
 a.equal(e(2,11,long,settle,{...familiar,combat:true}).travel,1);
 a.equal(e(2,11,long,settle,long,{...settle,place:'other'},familiar).initiative,0);
 a.deepEqual(e(2,17,senses,blind),{advantage:true,range:30});
 a.equal(e(2,17,senses,next(10),blind).range,0);
 a(!e(2,17,senses,{...blind,condition:'other'}).advantage);
 stage='three';
 for(const level of [3,5,6,11,16,17,20]){
   const v=e(3,level,partner);
   a.deepEqual(v,{advanced:level>=17,size:'medium',extraD8:level-3,modifier:2+Math.floor((level-1)/4),magical:level>=6});
 }
 for(const order of ['attack','dash','disengage','dodge','help'])
   a.equal(e(3,3,{...command,order}).order,order);
 no(3,3,{...command,vocal:false});no(3,3,command,command);
 a(e(3,3,{kind:'autonomy',absent:false,incapacitated:true}).autonomous);
 const bond={kind:'replacement',hours:8,dead:true,hostile:false};
 a(e(3,3,bond).eligible);no(3,3,{...bond,hours:7});no(3,3,{...bond,hostile:true});
 const brace=e(3,3,{...guard,pool:'moxie'});a.equal(brace.shared,brace.points);a.equal(brace.shared,9);
 no(3,3,share);no(3,3,hit,{...share,count:3});
 a.deepEqual(e(3,3,hit,{...share,count:1}),{self:1,partner:1});
 a(e(3,3,{kind:'quickMove',pool:'moxie',choice:'dash'}).partnerDash);
 a.equal(e(3,6,hit,coordinate,share).partner,2);
 no(3,6,hit,{...coordinate,visible:false});no(3,6,hit,coordinate,hit,coordinate);
 const reactions=s(3,11,hit,coordinate,protect);a(!reactions.reaction&&!reactions.partnerReaction);
 for(const fields of [{inRange:false},{damage:0},{attack:false}])no(3,11,{...protect,...fields});
 stage='four';
 a.equal(e(4,3,magic).modifier,2);no(4,3,{...magic,language:'unknown'});
 no(4,3,form,form);no(4,3,form,next(10),form);
 a(e(4,3,form,miss).repeat);a(!e(4,5,form,miss,miss).repeat);a(e(4,3,form,miss,next(),miss).repeat);
 a(!e(4,3,form,{...miss,source:'other'}).repeat);
 const retry={...hit,kind:'retry'};
 a.equal(s(4,3,form,miss,retry).moves,0);
 no(4,3,form,hit,retry);no(4,3,form,miss,retry,retry);no(4,3,form,miss,next(),retry);
 a.equal(e(4,3,form,next(),miss,retry,flurry).unarmed,3);
 no(4,3,form,next(),miss,{...retry,source:'other'});
 a.deepEqual(e(4,3,form,hit,reroll).rolls,[1,2,3]);
 no(4,3,form,hit,reroll,reroll);no(4,3,form,hit,{...reroll,replace:[1,3,1]});
 no(4,3,form,hit,flurry);no(4,3,form,next(10),hit,flurry);
 a.equal(s(4,3,form,next(),hit,flurry).moxie,0);
 a.equal(e(4,3,form,short,form).rounds,10);
 a.deepEqual(e(4,6,budget),{slots:2,swapLimit:0,canGrant:false});
 a.equal(e(4,7,budget).swapLimit,1);no(4,7,{...budget,grant:true});
 no(4,11,{...grow,room:false});a.equal(e(4,11,grow).reach,10);
 a.equal(s(4,11,grow,next(9)).exhaustion,0);a.equal(s(4,11,grow,next(10),next()).exhaustion,1);
 a.equal(s(4,11,grow,short,grow,short).exhaustion,2);
 const exhausted=Array.from({length:6},()=>[grow,short]).flat();
 a.equal(s(4,11,...exhausted).exhaustion,6);no(4,11,...exhausted,grow);
 const kill=e(4,17,cap);a(kill.down);a.equal(kill.dc,17);a.deepEqual(kill.nearby.failed,['a']);
 a(e(4,17,cap,{...repeat,trigger:'targetEnd',total:17}).ended);
 const reduced={...cap,total:17,targets:null};
 a.equal(e(4,17,reduced).damage,50);a(!e(4,17,reduced).down);
 no(4,17,cap,short,cap);no(4,17,{...cap,inReach:false});no(4,17,hit,cap);
 a.equal(s(4,17,cap,long,cap).moxie,3);
 stage='five';
 a.equal(e(5,3,taunt).results[0].damage,5);
 no(5,3,{...taunt,targets:[{...taunt.targets[0],hears:false}]});
 no(5,3,{...taunt,targets:[{...taunt.targets[0],distance:61}]});
 a(!e(5,3,{...taunt,targets:[victim('a',[13],null)]}).results[0].penaltyAgainstOthers);
 no(5,6,trick);no(5,6,miss,trick);no(5,6,hit,{...trick,target:'other'});no(5,6,{...hit,source:'other'},trick);
 a.equal(e(5,6,hit,trick).duration,'minute');
 const fall={...trick,effect:'fall'},dust={...trick,effect:'blind',distance:5};
 a.equal(e(5,6,hit,fall).ability,'str');
 a.equal(e(5,6,hit,fall,trick).ability,'dex');no(5,6,hit,dust,trick);
 no(5,6,hit,trick,next(),hit,trick);no(5,6,{...dust,distance:6});no(5,6,taunt,dust);
 a.equal(e(5,6,hit,trick,hit,fall,dust).duration,'targetNextEnd');
 a.equal(s(5,6,hit,trick,short,hit,trick).moxie,4);
 const reduce={...trick,saves:[18,14]};
 no(5,10,hit,reduce);a.equal(e(5,11,hit,reduce).effect,'slow');
 no(5,11,threat,hit,reduce);no(5,11,{...threat,ability:'str'});
 a.equal(s(5,11,threat,hit,trick).moxie,6);
 no(5,17,mass,refund,refund);no(5,17,mass,next(),refund);
 no(5,17,mass,short,mass);no(5,17,{...mass,targets:[mass.targets[0],mass.targets[0]]});
 no(5,17,{...mass,targets:Array.from({length:18},(_,i)=>victim('a'+i,[18],null))});
 a.equal(s(5,17,threat,mass,refund,{...refund,attacker:'b'}).moxie,9);
 a.equal(s(5,17,mass,long,mass).returned.length,0);
 stage='six';
 a(!e(6,3,escape).escaped);no(6,3,{...escape,first:false});no(6,3,escape,intercept);
 for(const fields of [{hostile:false},{movement:false},{provokes:false}])no(6,3,{...intercept,...fields});
 no(6,3,{...pin,inRange:false});a(!e(6,3,{...pin,success:false}).prone);
 a.equal(s(6,3,pin,escape).moxie,0);no(6,3,pin,escape,next(),pin);
 a.deepEqual(e(6,6,cover),{halfCover:true,newRoll:true});
 no(6,6,{...cover,attackerHeld:true});no(6,6,{...cover,missed:false});no(6,6,{...cover,type:'other'});
 a(!e(6,6,{...cover,attackerHeld:true,redirect:false}).halfCover);
 a(e(6,11,carry).fullSpeed);a(!e(6,11,{...carry,relativeSize:1}).fullSpeed);
 a.equal(e(6,11,{...carry,held:false}).grappleSizeBonus,1);
 for(const source of ['class','unarmed','other'])for(const natural of [18,19,20])for(const held of [true,false]){
   const v=e(6,17,{...grip,held,source,natural});
   a.equal(v.advantage,held);a.equal(v.expandedCritical,held&&source!=='other'&&natural>=19);
 }
 stage='replay';
 const chain=[toggle,presence,next(),guard,next(),crowd,repeat,next(10),short,long,toggle];
 const whole=checked({branch:1,build:build(17),events:chain});
 for(let n=1;n<chain.length;n++){
   const partial=checked({branch:1,build:build(17),events:chain.slice(0,n)});
   a.deepEqual(partial,whole.slice(0,n));
 }
 console.log('PASS verified edition, pack, extraction and grants. Four altered source bundles refused.');
 console.log('PASS',grants,'additional source rows exercised on 6 offline branches. Each first level and prior boundary checked, 155 cross-path examples refused.');
 console.log('PASS',accept,'accepted event sequences and',reject,'denied. Accepted inputs replayed from JSON, ten chronological prefixes matched.');
 console.log('No active grant, app edit, campaign save or source prose in the output.');
}
try{run()}catch(e){
 console.error('Branch check failed at',stage,e.name,e.stack?.split('\n').filter(line=>line.includes('production-clubs31.cjs')).slice(0,2));
 process.exitCode=1;
}
