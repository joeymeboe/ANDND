// The world is part of the current Bell Lane revision. No timers, UI state or
// independent save keys can change an object's owner or finish a journey.
const Explore=(()=>{
 'use strict';
 const M=TacticsMap, copy=x=>JSON.parse(JSON.stringify(x)), eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const check=(ok,msg='Invalid exploration record.')=>{if(!ok)throw Error(msg)};
 const nat=n=>Number.isSafeInteger(n)&&n>=0;
 const cell=(q,r)=>({q,r}), pos=p=>cell(p.q,p.r), same=(a,b)=>a?.q===b?.q&&a?.r===b?.r;
 const room=p=>Number.isInteger(p?.q)&&Number.isInteger(p.r)&&Math.abs(p.q)<=2&&p.r>=-1&&p.r<=2;
 const board=p=>p==='gate'||p==='yard';
 // A patrol has its own opponent. The quest route, defeated or bypassed
 // wolves and the witnessed report remain exactly as the player left them.
 const patrolling=s=>s.story===3&&s.world.place==='gate'&&!!s.world.patrol;
 const enemies=s=>patrolling(s)?{wolf:s.world.patrol.hp}:s.enemies;
 const opponent=(s,id)=>patrolling(s)?s.world.patrol.cell:s.world.foes[id];
 const floors=['lane','bakery','loft','gate','yard','tower'];
 const sockets={door:cell(0,-1),exit:cell(0,-1),up:cell(2,2),down:cell(2,2),counter:cell(-2,1),box:cell(-2,0),shutter:cell(0,2)};
 const sign=n=>Party.signed(n);
 const bag=(a,copper=0)=>({copper,goods:0,potions:a.potions});
 // One copper balance per owner. A price can use mixed denominations, but
 // conversion and settlement always use exact integral copper amounts.
 const coins={cp:1,sp:10,ep:50,gp:100,pp:1000};
 function copper(values){
   check(values&&typeof values==='object'&&!Array.isArray(values));
   let total=0;
   for(const [kind,n] of Object.entries(values)){
     check(Object.hasOwn(coins,kind)&&nat(n)&&nat(total+n*coins[kind]),'Invalid coin amount.');
     total+=n*coins[kind];
   }
   return total;
 }
 const stock=['copper','goods','potions'];
 const prices={buy:{goods:copper({sp:2,cp:5}),potions:copper({sp:5})},sell:{goods:copper({sp:1,cp:2})}};
 const emptyStash=()=>({copper:0,goods:0,potions:0});
 const cart=w=>w.deadline!==null&&w.clock<w.deadline;
 // A public consumer gets transaction facts, never bag contents, hidden
 // stock or other events. Earlier saves can lack detailed line items.
 function transactions(s,observer){
   if(!Object.hasOwn(s.actors,observer)&&!['merchant','mara'].includes(observer))return [];
   return s.world.events.flatMap(e=>{
     if(!['loot','give','store','retrieve','buy','sell','potion','merchant','mara'].includes(e.what)||
       ![e.actorId,...e.recipients,...e.witnesses].includes(observer))return [];
     const delivery=['merchant','mara'].includes(e.what);
     const item=delivery?'tally':e.what==='potion'?'potions':e.item==='coins'?'copper':e.item;
     if(!['copper','potions','goods','tally'].includes(item))return [];
     const from=delivery?e.actorId:e.from,to=delivery?e.what:e.to;
     if(typeof from!=='string'||typeof to!=='string'||!nat(e.count??1)||!nat(e.price??0))return [];
     return [{id:e.id,at:e.at,kind:delivery?'deliver':e.what,actorId:e.actorId,
       item,from,to,count:e.count??1,price:e.price??0}];
   });
 }
 
 function lane(s){
   const w=s.world,p=s.player;
   const old=w.place==='lane'?w.positions:null;
   w.positions={hero:{...p}};
   if(s.members.includes('ally'))w.positions.ally=laneFollower(p,old?.hero,old?.ally);
   w.place='lane';s.scene='street';
 }
 function upgrade(original){
   if(original.version!==3||!['street','dialogue','choice'].includes(original.scene)||original.camp.healing)return original;
   const s=copy(original),clock=3600*s.camp.hours;
   s.version=4;
   const bags={hero:bag(s.actors.hero,50)};
   if(s.actors.ally)bags.ally=bag(s.actors.ally);
   const w=s.world={revision:1,place:'lane',clock,longAt:s.camp.lastLong===null?null:3600*s.camp.lastLong,
     deadline:s.story===0?null:s.story===1?clock+1800:clock,door:false,shutter:false,known:false,box:false,
     tally:'box',coins:true,bags,shop:{copper:50,goods:2,potions:1},doses:1+Object.values(bags).reduce((n,b)=>n+b.potions,0),
     spent:0,trust:0,told:false,crossing:null,checkedBy:null,positions:{},foes:{},formation:{},walk:null,
     notes:[],events:[],serial:0,facing:{},waiting:null};
   lane(s);s.scene=original.scene;
   if(s.approach)for(const id of Object.keys(s.enemies))w.foes[id]=pos(M.get(s.approach).starts[id]);
   address(s);
   return s;
 }
 function address(s){
   const w=s.world;
   if(w.place==='lane'){
     const scene=s.scene;lane(s);s.scene=scene;
   }
   w.waiting=s.invitation==='waiting'?bakeryWait(s.player,w.waiting):null;
   w.facing=Object.fromEntries(s.members.map(id=>[id,w.place==='lane'?w.positions[id].yaw:w.facing[id]??0]));
 }
 function boardView(s){
   const w=s.world,layout=M.get(w.place),units={};
   for(const id of s.members){
     const a=s.actors[id],p=Characters.profile(a);
     units[id]={id,...pos(w.positions[id]),cls:a.cls,hp:a.hp,name:a.name,profile:p,maxHp:p.maxHp,dead:a.dead,move:10};
   }
   for(const [id,hp] of Object.entries(enemies(s))){
     if(hp)units[id]={id,...pos(opponent(s,id)),name:w.place==='gate'?'Wolf':id==='wolf'?'Ash wolf':'Grey wolf',cls:'wolf',hp,maxHp:37,dead:false};
   }
   return {map:w.place,units,active:'hero',explore:true,goal:!patrolling(s)&&s.route==='clear'?layout.exits[0]:null};
 }
 
 // Room movement uses a four-way grid. A companion standing on a socket
 // yields to the previous cell when the hero reaches it.
 function path(s,id,to,through=false){
   const w=s.world,from=w.positions[id];
   if(board(w.place)){
     const b=boardView(s);
     if(through&&same(b.units.ally,to))delete b.units.ally;
     if((patrolling(s)||s.route!=='clear')&&M.distance(w.formation[id],to)>10)return null;
     return M.route(b,id,to)?.path??null;
   }
   if(!room(to)||!['bakery','loft'].includes(w.place))return null;
   const cells=[];let {q,r}=from;
   while(q!==to.q){q+=Math.sign(to.q-q);cells.push(cell(q,r))}
   while(r!==to.r){r+=Math.sign(to.r-r);cells.push(cell(q,r))}
   return cells;
 }
 function destination(s,i){
   const w=s.world;
   if(i.kind==='walk')return i.cell;
   if(i.kind==='tower')return M.get(w.place).exits[0];
   if(w.place==='bakery'||w.place==='loft')return sockets[i.kind];
 }
 // This quotation contains no mutable bag or hidden location data. Recompute
 // after every edit and again on the current world revision before settlement.
 function quote(s,i){
   const w=s.world,id=i.actorId??'hero',bag=w.bags[id],item=i.item,k=i.kind;
   const other=id==='hero'?'ally':'hero';
   const reject=why=>({why});
   if(!bag||!s.members.includes(id))return reject('Choose a present party member.');
   const trade=k==='buy'||k==='sell',chest=k==='store'||k==='retrieve';
   let from=id,to=other,n=1,unit=0;
   if(trade){
     if(w.place!=='tower'||!cart(w))return reject('The cart is unavailable.');
     if(!['goods','potions'].includes(item)||!Object.hasOwn(prices[k],item))return reject('Only cloth can be sold.');
     const buying=k==='buy';
     from=buying?'merchant':id;to=buying?id:'merchant';
     unit=prices[k][item];
     n=(buying?w.shop:bag)[item];
     if(!n)return reject(buying?'Out of stock.':'No cloth to sell.');
     n=Math.min(n,Math.floor((buying?bag:w.shop).copper/unit));
     if(!n)return reject(buying?'Not enough copper.':'The merchant needs more coin.');
   }else if(chest){
     if(w.place!=='loft'||!w.box||!same(w.positions.hero,sockets.box))return reject('Open the chest first.');
     if(!stock.includes(item))return reject('Keep that item with the party.');
     if(k==='store'){to='box';n=bag[item]}
     else{from='box';to=id;n=(w.stash??emptyStash())[item]}
   }else if(k==='give'){
     if(!s.members.includes(other))return reject('Your companion needs to be here.');
     if(item==='tally'){
       if(w.tally!==id)return reject('Choose the carrier.');
     }else n=stock.includes(item)?bag[item]:0;
   }else return reject('That exchange is unavailable.');
   if(!n)return reject('None available.');
   if(item==='potions'&&w.bags[to]){
     if(w.bags[to].potions)return reject('Only one potion fits in each bag.');
     n=1;
   }
   const count=i.count===undefined?(k==='give'&&item==='copper'?n:1):i.count;
   if(!nat(count)||count<1||count>n)return reject('Choose a quantity from 1 to '+n+'.');
   return {from,to,item,count,max:n,price:unit*count,why:''};
 }
 // Independent of the encounter stream, so a voluntary tool check cannot
 // redraw an enemy turn. Persist only the latest result and its sequence.
 function toolFaces(run,number,dice){
   let seed=BellSave.digest('tools/'+number+'/'+run);
   return Array.from({length:dice},()=>{
     seed=(Math.imul(seed,1664525)+1013904223)>>>0;
     return 1+Math.floor(seed/4294967296*20);
   });
 }
 function checkToolRecord(s,r){
   const a=s.actors.hero,p=Characters.profile(a),set=Characters.toolSet(a);
   // A recorded check survives a later rest, level gain or incapacitation.
   // The supported 5→6 award changes neither these scores nor proficiency.
   check(r&&r.actorId==='hero'&&set?.trained&&r.tool===set.tool&&
     Characters.abilities.includes(r.ability)&&nat(r.dc)&&r.dc>=1&&r.dc<=30&&
     nat(r.number)&&r.number>0&&r.number<=s.revision&&Array.isArray(r.faces)&&
     [1,2].includes(r.faces.length)&&eq(r.faces,toolFaces(s.run,r.number,r.faces.length))&&
     r.bonus===p.mods[r.ability]+p.proficiency&&r.total===Math.min(...r.faces)+r.bonus&&
     Object.keys(r).length===8,'Invalid tool check.');
 }
 function reason(s,i){
   const w=s.world,k=i?.kind,p=w.place,id=i?.actorId??'hero',item=i?.item;
   const no='That action is unavailable here.';
   if(s.scene!=="explore"||s.camp.healing||s.walk)return no;
   if(!s.members.includes(id)||!s.actors[id].hp)return 'Choose a present party member.';
   switch(k){
     case 'door':return ['lane','bakery'].includes(p)?'':no;
     case 'exit':return p==='bakery'?'':no;
     case 'up':case 'counter':return p==='bakery'?'':no;
     case 'down':case 'shutter':case 'box':return p==='loft'?'':no;
     case 'walk':
       if(!Number.isInteger(i.cell?.q)||!Number.isInteger(i.cell?.r)||same(w.positions[id],i.cell))return no;
       return path(s,id,i.cell)?.length?'':board(p)?'Choose a free cell within 10 ft of your starting point.':'Choose a floor tile.';
     case 'tower':return board(p)&&!patrolling(s)&&s.route==='clear'?'':'Clear the trail first.';
     default:return no;
   }
 }
 
 
 
 
 
 
 
 function validate(s){
   const w=s.world;
   check(w?.revision===1&&floors.includes(w.place)&&nat(w.clock)&&Math.floor(w.clock/3600)===s.camp.hours);
   check((w.longAt===null?s.camp.lastLong===null:nat(w.longAt)&&w.longAt<=w.clock&&Math.floor(w.longAt/3600)===s.camp.lastLong));
   check(s.story===0?w.deadline===null:nat(w.deadline)&&w.deadline<=w.clock+1800);
   check(['door','shutter','known','coins','box','told'].every(k=>typeof w[k]==='boolean')&&(!w.shutter||w.known));
   check(s.scene==='explore'?w.place!=='lane':s.scene==='fight'?board(w.place):s.scene==='result'?
     (s.result==='withdrawal'||s.story===3&&s.result==='victory'?w.place==='lane':s.result==='bypass'?w.place==='tower':board(w.place)):w.place==='lane');
   check(w.place!=='tower'||s.story>=2);
   check(w.place!=='loft'||!w.box||same(w.positions.hero,sockets.box));
   check((s.invitation==='waiting')===(w.waiting!==null)&&(!w.waiting||w.waiting.place==='lane'));
   check(Object.keys(w.positions).length===s.members.length&&s.members.every(id=>{
     const a=w.positions[id];
     if(!a||!Number.isFinite(w.facing[id]))return false;
     if(w.place==='lane')return id==='hero'?eq(a,s.player):Number.isFinite(a.x)&&Number.isFinite(a.y);
     if(board(w.place))return M.cell({map:w.place},a)?.block===false&&
       (s.scene!=='fight'||same(s.battle.units[id],a));
     return room(a);
   }));
   const b=board(w.place),patrol=patrolling(s);
   if(w.patrol!==undefined){
     const f=w.patrol;
     check(s.story===3&&s.milestone?.claimed.length&&f&&nat(f.hp)&&f.hp<=WolfRules.wolfMax&&
       M.cell({map:'gate'},f.cell)?.block===false,'Invalid patrol opponent.');
     if(patrol){
       check(s.members.some(k=>s.milestone.claimed.includes(k))||s.scene==='result');
       check(s.scene==='fight'?same(f.cell,s.battle.units.wolf):s.scene==='result'?s.result==='defeat':f.hp>0);
       if(f.hp)check(!s.members.some(id=>!s.actors[id].dead&&same(w.positions[id],f.cell)));
     }
   }
   if(b){
     check((patrol||s.story===1&&s.approach===w.place)&&s.members.every(id=>M.cell({map:w.place},w.formation[id])?.block===false));
   }
   if(!s.battle?.continuation&&w.place!=='lane'&&s.members.length===2&&!s.actors.ally.dead&&!s.actors.hero.dead)check(!same(w.positions.hero,w.positions.ally));
   check(Object.keys(w.foes).length===Object.keys(s.enemies??{}).length);
   for(const [id,hp] of Object.entries(s.enemies??{})){
     const p=w.foes[id];
     check(M.cell({map:s.approach},p)?.block===false&&(patrol||s.scene!=='fight'||same(p,s.battle.units[id])));
     if(b&&!patrol&&hp)check(!s.members.some(a=>!s.actors[a].dead&&same(w.positions[a],p)));
   }
   if(w.walk!==null){
     const {actorId:id,path:cells,target}=w.walk;
     check(s.scene==='explore'&&s.members.includes(id)&&Array.isArray(cells)&&cells.length&&cells.length<=39);
     const i={kind:target,actorId:id,cell:cells.at(-1)};
     const pending={...s,world:{...w,walk:null}};
     check(!reason(pending,i)&&same(destination(s,i),i.cell)&&eq(cells,path(s,id,i.cell,target==='tower')),'Invalid pending path.');
   }
   check(['box','merchant','mara',...Object.keys(s.actors)].includes(w.tally)&&!(s.invitation==='fallen'&&w.tally==='ally'));
   check(w.trust===(w.told?1:0)&&(w.tally==='mara'?w.told:w.tally==='merchant'||!w.told));
   check(Object.keys(w.bags).length===Object.keys(s.actors).length&&Object.entries(s.actors).every(([id,a])=>a.potions===w.bags[id]?.potions));
   const stash=w.stash===undefined?emptyStash():w.stash;
   check(stash&&Object.keys(stash).length===3&&stock.every(k=>nat(stash[k])));
   const all=[w.shop,...Object.values(w.bags)],sum=k=>all.reduce((n,x)=>n+x[k],stash[k]);
   check(all.every(x=>nat(x.copper)&&nat(x.goods)&&[0,1].includes(x.potions))&&sum('goods')===2&&sum('copper')+(w.coins?25:0)===125);
   check(nat(w.spent)&&nat(w.doses)&&w.doses<=1+Object.keys(s.actors).length&&sum('potions')+w.spent===w.doses);
   check([null,'passed','failed','safe'].includes(w.crossing));
   const r=w.checkedBy;
   if(['passed','failed'].includes(w.crossing))check(Object.hasOwn(s.actors,r.actorId)&&nat(r.die)&&r.die>=1&&r.die<=20&&Number.isInteger(r.bonus)&&
     r.total===r.die+r.bonus&&(r.total>=12)===(w.crossing==='passed'));
   else check(r===null);
   check(nat(w.serial)&&Array.isArray(w.notes)&&w.notes.length<=8&&w.notes.every(t=>typeof t==='string')&&
     Array.isArray(w.events)&&w.events.length<=100&&new Set(w.events.map(e=>e.id)).size===w.events.length&&w.events.every(e=>
       typeof e.id==='string'&&typeof e.what==='string'&&nat(e.at)&&e.at<=w.clock&&floors.includes(e.place)&&Array.isArray(e.witnesses)&&Array.isArray(e.recipients)));
   check(w.events.filter(e=>e.what==='bell').length<=1);
   check(w.events.filter(e=>e.what==='discovery').length<=1);
   check(w.events.filter(e=>e.what==='merchant'||e.what==='mara').length===Number(['merchant','mara'].includes(w.tally)));
   if(w.tally==='merchant'||w.tally==='mara')check(w.events.some(e=>e.what===w.tally&&e.recipients.includes(w.tally)));
   check(!w.known||w.events.some(e=>e.what==='landmark'));
   check(!w.checkedBy||w.events.some(e=>e.what==='check'&&e.actorId===w.checkedBy.actorId));
   if(Object.hasOwn(w,'toolCheck'))checkToolRecord(s,w.toolCheck);
   check(!w.told||w.events.some(e=>['mara','tell'].includes(e.what)&&e.recipients.includes('mara')));
   return s;
 }
 return {upgrade,validate,copper,transactions};
})();
