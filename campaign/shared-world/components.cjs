'use strict';
// Content components extend the existing subject handler. All choices,
// costs, rolls, movement and encounter resolution belong to the session.
const E=require('../dm-house-events43.cjs'),T=require('../dm-house-crossings43.cjs');
const {Characters:C}=require('../game-runtime.cjs');
const {check}=require('../rules-expansion/record.cjs');
const magic=require('../session-powers43.cjs');
function describe(s,content,row){
 const a=s.sheets[s.actor],b=s.journey,g=b.flags,k=s.actor,place=s.members[k].place;
 const {components:c}=content.adventure.source.pack;
 const roster=b.rosters[place],cleared=!!s.cleared[roster],alarm=!!s.npc['active.'+roster];
 const op=row.op,lock=!g.unlocked&&(g.sneak||cleared||alarm||g.key);
 if(!op)return null;
 const vessel=/^(fill|empty|pour|place)(\d+)$/.exec(op);
 if(vessel){
  const i=c.water.capacities.indexOf(+vessel[2]),j=1-i;
  if(g.drained||!g.salvage||i<0)return null;
  if(vessel[1]==='fill'?b.water[i]===+vessel[2]:!b.water[i]||vessel[1]==='pour'&&b.water[j]===c.water.capacities[j])return null;
  return {verb:'inspect',label:row.name+' · '+b.water.join(' / ')+' gal',i,j,verbWater:vessel[1]};
 }
 const product=c.plans.products[op];
 if(product){
  const smith=T.here(s,place).find(id=>C.profile(s.sheets[id]).tools.some(v=>c.plans.tools.includes(v)));
  if(!g.plans||!smith||!(b.stock.parts>=c.plans.cost)||b.stock[k]?.[op])return null;
  return {verb:'inspect',label:row.name+' · '+s.sheets[smith].name+' for '+a.name,smith,product};
 }
 const open={
  inspect:true,sneak:!cleared&&!g.sneak&&!alarm,charge:!cleared,
  key:lock&&(cleared||g.key),pick:lock&&E.trained(s,k),force:lock,knock:lock&&magic.knockSlot(s,k)>0,
  search:row.prop.startsWith(c.powder.base)?!g.trap&&!g.burnt:!g[row.prop],
  disarm:g.trap&&!g.disarmed&&!g.burnt,move:!g.burnt,salvage:!g.salvage,
  plans:cleared&&!g.plans,disturb:!cleared,reach:!cleared,signal:!cleared,
  cache:!g.cache,open:!cleared,take:cleared&&!g.treasure,finish:g.treasure
 };
 if(!open[op])return null;
 let label=row.name;
 const ability={force:'Strength',pick:'Thieves’ tools',disarm:'Dexterity',...(op==='search'&&row.prop.startsWith(c.powder.base)?{search:'Wisdom'}:{})}[op];
 if(ability)label+=' · '+ability+' DC 15';
 if(op==='sneak')label+=' · Group Stealth DC 9';
 if(op==='knock')label+=' · Slot '+magic.knockSlot(s,k);
 if(op==='knock'||op==='force')label+=' · Loud';
 if(op==='move'&&!g.disarmed)label+=' · 1 in 10 ignition risk';
 return {verb:['charge','disturb','reach','signal','open'].includes(op)?'fight':ability?'check':'inspect',label};
}
function resolve(s,content,row,rows,trigger){
 const data=content.adventure.source,{components:c}=data.pack;
 const k=s.actor,place=s.members[k].place,present=T.here(s,place),b=s.journey,g=b.flags,a=s.sheets[k];
 const offer=describe(s,content,row);check(offer);
 const {op,prop}=row;
 let line=offer.label,seconds=row.cost,engage=false,ignite=false;
 const checkRoll=(actor,skill,dc)=>{
  const r=E.test(s,actor,skill,dc,{rows});
  E.effect(rows,'check.'+row.id,actor,present,s.sheets[actor].name+' · '+r.total+' against '+dc+(r.success?' · Success':' · Failure'),{check:r});
  return r.success;
 };
 const inventory=b.stock[k]??={};
 if(offer.verbWater){
  const {i,j,verbWater}=offer,w=b.water,cap=c.water.capacities;
  if(verbWater==='fill')w[i]=cap[i];
  if(verbWater==='empty')w[i]=0;
  if(verbWater==='pour'){const n=Math.min(w[i],cap[j]-w[j]);w[i]-=n;w[j]+=n}
  line='Copper jugs · '+w.join(' / ')+' gal.';
  if(verbWater==='place'){
   g.drained=w[i]===c.water.goal;
   line+=g.drained?' The basin drains, uncovering a stair.':' The weight is wrong. You lift the jug back off.';
  }
 }else if(offer.product){
  b.stock.parts-=c.plans.cost;inventory[op]={loaded:true};seconds=c.plans.seconds;
  line=s.sheets[offer.smith].name+' fits a loaded '+offer.product+' for '+a.name+'.';
 }else switch(op){
  case 'inspect':line=prop.startsWith('vein')?'The mineral deposits are bound in solid rock.':'The hides are still warm. Tracks lead to the vault.';break;
  case 'sneak':
   g.sneak=present.filter(id=>checkRoll(id,'Stealth',9)).length*2>=present.length;
   engage=!g.sneak;line=engage?'A guard spots you.':'Failure or a loud attempt will alert the guards.';break;
  case 'charge':case 'open':case 'reach':case 'signal':case 'disturb':engage=true;break;
  case 'key':case 'knock':case 'force':case 'pick':
   if(op==='knock'){magic.knock(s,k,E,rows);seconds=0}
   g.unlocked=op==='key'||op==='knock'||checkRoll(k,op==='pick'?'Thieves':'str',15);
   engage=!g.unlocked||op==='knock'||op==='force';
   line=g.unlocked?'The vault opens.':'The slab stays shut.';
   if(g.unlocked)g.method=op;
   break;
  case 'search':
   if(prop.startsWith(c.powder.base)){
    g.trap=checkRoll(k,'wis',c.powder.dc);
    line=g.trap?'A hairline fuse links the kegs to a striker.':'No striker found.';
   }else{
    inventory.ammo=(inventory.ammo??0)+6;g[prop]=true;line=a.name+' takes six cartridges.';
   }break;
  case 'disarm':
   g.disarmed=checkRoll(k,'dex',c.powder.dc);
   line=g.disarmed?'The striker is safe. Open flame still ignites the powder.':'The striker is still armed.';break;
  case 'move':{
   const die=g.disarmed?null:E.die(s,c.powder.trapDie);
   ignite=die===1;
   line=die?'Striker · d'+c.powder.trapDie+' · '+die+'. ':'';
   if(!ignite&&!g[prop]){g[prop]=true;inventory.ammo=(inventory.ammo??0)+2;line+='You uncover two paper cartridges.'}
   else if(!ignite)line+='The keg rolls against its neighbor.';
   break;
  }
  case 'salvage':g.salvage=true;b.stock.parts=2;line='Two sets of gun parts, two empty jugs. Rest exactly four gallons on the stone.';break;
  case 'plans':g.plans=true;line='Two firearm designs. A smith or tinker can assemble each at the anvil with a set of parts.';break;
  case 'cache':g.cache=true;b.stock.vials=c.brews.count;line='You find '+b.stock.vials+' unmarked potions.';break;
  case 'take':g.treasure=true;line='You secure the hoard. Finish the expedition here or keep exploring.';break;
  case 'finish':s.ending='The hoard is safe. The valley has its answer and you have a tale to tell.';line=s.ending;break;
  default:check(false);
 }
 if(E.affected(s,k,'golden')){
  const touched=s.members[k].conditions.golden.touched,object=place+'/'+prop;
  if(!touched.includes(object)&&!b.stock.gold?.includes(object)){
   touched.push(object);(b.stock.gold??=[]).push(object);line+=' The object turns to gold.';
   if(touched.length===7)delete s.members[k].conditions.golden;
  }
 }
 E.tick(s,seconds,rows);
 E.effect(rows,'subject.'+row.id,k,present,line);
 if(engage)trigger(b.rosters[place]);
 return {ignite};
}
function personal(s,source,push){
 const k=s.actor,{stock,flags}=s.journey,held=stock[k]??{};
 const offer=(id,label)=>push('cargo',id,label,'inspect');
 if(stock.vials>0)offer('drink','Drink unknown potion · '+stock.vials+' left');
 for(const [id,name] of Object.entries(source.pack.components.plans.products))
  if(held[id]&&!held[id].loaded&&held.ammo>0)offer(id,'Reload '+name+' · 1 cartridge');
 if(s.members[k].equipment.rations)offer('taste','Taste a travel ration');
 if(flags.treasure&&T.here(s,s.members[k].place).length===2){
  offer('truth','Tell your companion about the jewels');
  if(!E.affected(s,k,'truthful'))offer('lie','Lie about the jewels');
 }
}
function use(s,source,id,rows){
 const k=s.actor,b=s.journey,m=s.members[k],held=b.stock[k]??{},a=s.sheets[k];
 let line;
 if(id==='drink'){
  check(b.stock.vials>0);b.stock.vials--;
  const [kind,name,text]=source.potions[E.die(s,source.pack.components.brews.die)-1];
  if(kind==='restore')a.hp=C.profile(a).maxHp-(m.drain??0);
  else (m.conditions??={})[kind]={until:s.clock+86400,...(kind==='golden'?{touched:[]}:{} )};
  line=name+' · '+text;
 }else if(id==='truth'||id==='lie')line=id==='truth'?'The stones are cursed.':'The stones are harmless.';
 else if(id==='taste')line=E.affected(s,k,'mushroom')?'Every bite tastes of mushrooms.':'Honey and toasted oats.';
 else{
  check(held[id]&&!held[id].loaded&&held.ammo>0);
  held.ammo--;held[id].loaded=true;line='Loaded '+source.pack.components.plans.products[id]+'.';
 }
 E.effect(rows,'cargo.'+id,k,T.here(s,m.place),line);
 if(!s.fight)E.tick(s,6,rows);
}
function summary(s,source,k){
 const {stock,flags,water}=s.journey,held=stock[k]??{},cargo=[];
 const item=(name,quantity)=>{if(quantity>0)cargo.push({name,quantity})};
 item('Paper cartridges',held.ammo);
 item('Weapon kit',stock.parts);item('Unknown potion',stock.vials);
 if(flags.salvage)source.pack.components.water.capacities.forEach((cap,i)=>item('Copper jug · '+water[i]+'/'+cap+' gal',1));
 if(flags.key)item('Dwarven key',1);
 if(flags.plans)item('Firearm blueprints',1);
 for(const [id,name] of Object.entries(source.pack.components.plans.products))if(held[id])item(name+(held[id].loaded?' · Loaded':' · Empty'),1);
 if(flags.treasure)item('Gold and cursed jewels',1);
 item('Objects turned to gold',stock.gold?.length);
 const visualEffects=['inverted','smoke'].filter(id=>E.affected(s,k,id)).map(id=>id==='inverted'?'invert':id);
 return {cargo,visualEffects,conditions:source.potions.filter(([kind])=>E.affected(s,k,kind)).map(([kind,name])=>name+' · '+Math.ceil((s.members[k].conditions[kind].until-s.clock)/60)+' min')};
}
module.exports={personal,use,describe,resolve,summary};
