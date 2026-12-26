// 2014 encounter transitions. Only create/step draw dice and only on a fresh
// snapshot. BellQuest commits the snapshot and its owner's receipt together.
// The map adapter is local to one encounter. Imported squares never alter
// the Bell Lane map registry or convert its legacy hex coordinates.
function createTactics(M,observeMagic,makePsi,field){
 'use strict';
 const copy=x=>JSON.parse(JSON.stringify(x)),eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const check=(ok,msg='Invalid encounter state.')=>{if(!ok)throw Error(msg)};
 const values=b=>Object.values(b.units),enemy=u=>field?!!u.hostile:u.cls==='wolf'||u.cls==='armor',party=b=>values(b).filter(u=>!enemy(u));
 const owner=b=>b.pending?.actorId??b.active,active=b=>b.units[b.active],pos=u=>({q:u.q,r:u.r});
 // The responder owns the view during a reaction. Never borrow a
 // companion's perception. Legacy adapters keep their party-wide view.
 const perceives=(b,a,t)=>M.perceives?M.perceives(b,a,t):M.sight(b,a,t).visible;
 const visible=(b,id)=>M.perceives?perceives(b,b.units[owner(b)],b.units[id]):!enemy(b.units[id])||party(b).some(p=>p.hp&&M.sight(b,p,b.units[id]).visible);
 // Collect only a single confirmed step. The presentation trail is scoped
 // to this engine call and never changes the command, board or roll tape.
 let report;
 function reportedStep(state,actorId,intent){
   const events=[];
   report=(b,event)=>events.push({...event,at:b.rolls.length});
   try{
     const board=step(state,actorId,intent);
     return {board,events:heldImpact(board.pending)?[]:events};
   }finally{report=null}
 }
 // Optional desktop presentation. A witness must individually see both
 // ends. Only primitive facts leave the engine, never a mutable unit, a
 // coordinate, a roll or a command. Nothing here enters the replay.
 function witness(b,source,target,spell,phase,mode){
   if(!observeMagic||!source||!target)return;
   try{
     for(const who of party(b)){
       if(!who.hp||who.dead)continue;
       if(who!==source&&!perceives(b,who,source))continue;
       if(who!==target&&!perceives(b,who,target))continue;
       observeMagic(who.id,source.id,target.id,spell,phase,mode);
     }
   }catch{/* A visual must not invalidate a turn. */}
 }
 const shieldOn=u=>u.shieldWorn??u.profile.shield;
 const fate=(u,id,n)=>u.profile?.mystic?.order==='clairvoyant'&&u.fate?.until?.[id]>u.fateClock?n:0;
 // A ward from a waiting caster and a local one never stack. A separate
 // source lets either expire without stripping the other's protection.
 const ac=u=>Math.max(u.barkskin||u.fieldWard==='barkskin'?16:0,
   (F?.ac(u)||0)+fate(u,'warden',5)+(u.guard?5:0)+(u.faith||u.fieldWard==='shield-of-faith'?2:0)+Math.max(
   u.profile.ac+(u.shieldWorn===undefined?0:u.shieldWorn?2:-2),
   casting43?.has(u,'mage-armor')?13+u.profile.mods.dex+(shieldOn(u)?2:0):0));
 const initiativeBonus=p=>p.creator===2?p.initiative:p.mods.dex;
 const ancestry=(u,id)=>u.profile.creator===2&&u.profile.features.includes(id);
 // Spell saves only. The damage resistance on a dragonborn or tiefling
 // never grants advantage by itself. Gnome Cunning requires magic.
 function ancestryAdvantage(u,stat,effect,magic=true){
   return magic&&['int','wis','cha'].includes(stat)&&ancestry(u,'gnome-cunning')||
     effect==='poison'&&(ancestry(u,'dwarven-resilience')||ancestry(u,'stout-resilience'))||
     effect==='fear'&&ancestry(u,'brave')||effect==='charm'&&ancestry(u,'fey-ancestry');
 }
 // Only the edition 2 desktop loads the expanded spell resolver.
 const casting43=typeof CreatorCasting43==='undefined'?null:CreatorCasting43;
 // The caster owns duration. Multiple casters may protect the same target,
 // but identical spells never add their bonuses twice (2014 spellcasting).
 const barbs='silvery-barbs';
 const brew='tashas-caustic-brew',frost='frost-fingers';
 const duration={[brew]:10,'compelled-duel':10,'zephyr-strike':10,entangle:10,fly:100,invisibility:600,bless:10,'shield-of-faith':100,'expeditious-retreat':100,
   blur:10,barkskin:600,heroism:10,'divine-favor':10,'hail-of-thorns':10,'thunderous-smite':10,'searing-smite':10,'ensnaring-strike':10,bane:10,'faerie-fire':10,'witch-bolt':10,hex:600,'hunters-mark':600,
   'true-strike':1};
 // Only a new concentration cast replaces focus. Sustaining a spell,
 // transferring a mark and ending concentration are separate actions.
 const fieldNames={'shield-of-faith':'Shield of Faith',barkskin:'Barkskin',
   'protection-from-evil-and-good':'Protection from Evil and Good','silent-image':'Silent Image','dancing-lights':'Dancing Lights','comforting-aura':'Comforting Aura',guidance:'Guidance',resistance:'Resistance','detect-magic':'Detect Magic',
   'detect-poison-and-disease':'Detect Poison and Disease','detect-evil-and-good':'Detect Evil and Good'};
 const replacedFocus=(u,id)=>u.profile.creator!==2||!Object.hasOwn(duration,id)?null:
   u.focus?SpellPractice.get(u.focus,u.profile).name:u.fieldFocus?fieldNames[u.fieldFocus.id]:null;
 const effect={fly:'fly',invisibility:'invisible',bless:'blessed','shield-of-faith':'faith',
   blur:'blurred',barkskin:'barkskin',heroism:'heroic','divine-favor':'divineFavor','hail-of-thorns':'thornsReady','thunderous-smite':'thunderReady',
   'searing-smite':'seared','ensnaring-strike':'ensnared'};
 const sustained=(b,spell,id)=>party(b).some(c=>c.focus===spell&&(c.focusTarget===id||c.focusSecond===id));
 const eligibleFocus=(u,id)=>u?.hp&&Object.hasOwn(duration,id)&&(u.focusCard?.spell===id||u.profile.prepared.includes(id)||id==='true-strike'&&casting43?.innate(u,id))&&
   (u.profile.creator===2||id==='fly'||id==='invisibility');
 const secondTarget=id=>id==='bless'||id==='invisibility'||id==='heroism';
 const lasting=id=>id==='searing-smite'||id==='ensnaring-strike';
 const selfFocus=id=>id===zephyr||lasting(id)||id==='expeditious-retreat'||id==='blur'||id==='divine-favor'||id==='hail-of-thorns'||id==='thunderous-smite';
 const materialFocus={
   bard:['bagpipes','drum','dulcimer','flute','lute','lyre','horn','panflute','shawm','viol'],
   cleric:['amulet','emblem','reliquary'],paladin:['amulet','emblem','reliquary'],
   druid:['mistletoe','totem','wooden-staff','yew-wand']
 };
 const arcane=['crystal','orb','rod','staff','wand'];
 const woodMaterial=a=>['thorn-whip','shillelagh','infestation'].includes(a.racialAward?.cantrip);
 const pouch=a=>a.inventory.some(i=>i.type==='components'&&i.quantity>0);
 function hasFocus(actor){
   const ids=materialFocus[actor.cls]||(['wizard','sorcerer','warlock'].includes(actor.cls)?arcane:[]);
   return actor.inventory.some(item=>item.quantity>0&&(item.type==='components'||ids.includes(item.type)));
 }
 const pug=u=>u.cls==='pugilist'&&u.profile.creator!==2;
 const cards=typeof TarocchiCombat44==='undefined'?null:TarocchiCombat44;
 // Edition 2 uses the owning sheet's primary action. The two columns are
 // normal and maximum board distance in 2014 game feet (5 per tile).
 const rawRow=(u,id)=>u.profile.attacks?.find(w=>w.id===id);
 const attackRow=(u,id)=>{
   const row=rawRow(u,id);
   return u.pugilist&&row?CreatorGear.pugilistAttack(row,u.readyWeapon?rawRow(u,u.readyWeapon):u.profile.primary,
     rawRow(u,u.secondWeapon),shieldOn(u)):row;
 };
 function primary(u){
   if(u.profile.creator!==2)return null;
   const w=u.readyWeapon?attackRow(u,u.readyWeapon):u.profile.primary;
   return casting43?.enchanted(u,w)??w;
 }
 const ranges={crossbow:[80,320],dart:[20,60],shortbow:[80,320],sling:[30,120],
   blowgun:[25,100],'hand-crossbow':[30,120],'heavy-crossbow':[100,400],longbow:[150,600]};
 const strikeAction=id=>/^(?:plain-)?(?:strike(?:-|$)|offhand-)|^reroll-/.test(id);
 const ranged=w=>w?.kind==='ranged';
 function canSneak(u,w=primary(u)){
   return w?ranged(w)||w.finesse:u.profile.weapon==='Rapier';
 }
 const availableAmmo=(u,type)=>(u.ammo??u.profile.ammoMax)[type];
 function updateAmmo(u){
   const type=primary(u).ammo;
   if(type)u.hasAmmo=availableAmmo(u,type)>0;else delete u.hasAmmo;
 }
 function spendAmmo(u,type){
   check(availableAmmo(u,type)>0,'No ammunition.');
   u.ammo??={...u.profile.ammoMax};
   u.ammo[type]--;
   u.ammoSpent??={};
   u.ammoSpent[type]=(u.ammoSpent[type]||0)+1;
   u.profile.loadHundredths=CreatorGear.carriedLoad(u.profile,u.ammo);
   updateAmmo(u);
 }
 function weaponDamage(b,a,d,count,reroll,off){
   let amount=d.damage;
   if(d.dueling&&a.secondWeapon)amount-=2;
   if(off&&a.profile.style!=='two-weapon-fighting')amount-=Math.max(0,a.profile.mods[d.ability]);
   if(a.pugilist&&d.fisticuffs&&P){
     while(count-->0)amount+=P.damageDie(b,a,d,d.die);
     return amount;
   }
   if(!reroll)return amount+(a.haymaker?d.die*count:dice(b,a,'damage',count,d.die));
   // The player chooses this mode before the roll. Replace each low die
   // once. Sneak Attack and other bonus damage have their own rolls.
   while(count-->0){
     const n=roll(b,a,'damage',d.die);
     amount+=n<=2?roll(b,a,'great-weapon-fighting',d.die):n;
   }
   return amount;
 }
 const lightMelee=w=>w?.kind==='melee'&&w.light;
 const canPair=(u,w)=>!shieldOn(u)&&lightMelee(primary(u))&&lightMelee(w)&&
   (w.id!==primary(u).id||w.copies>=2);
 const needsBoth=w=>w.twoHanded||!!w.ammo;
 function loadoutActions(u,add,spent,bonus){
   const held=primary(u),second=u.secondWeapon,shield=shieldOn(u),empty=held.id==='unarmed';
   const interaction=(id,label,change,gear,swap=false)=>{
     const price=swap?'Action + free interaction':u.loadoutUsed?'Action':'Free interaction';
     const reason=swap&&u.loadoutUsed?'Free interaction spent.':(swap||u.loadoutUsed)&&spent;
     add(id,label,'instant',reason,{price,change,gear});
   };
   if(second)interaction('stow-second','Stow second item','second',second);
   else if(!empty)interaction('stow-gear','Stow '+held.name,'ready','unarmed');
   if(u.profile.canShield&&!second&&!needsBoth(held)){
     add(shield?'stow-shield':'wear-shield',shield?'Stow shield':'Equip shield','instant',spent,
       {price:'Action',change:'shield'});
   }
   for(const w of u.profile.attacks){
     const bare=w.id==='unarmed',current=w.id===held.id,other=second===w.id;
     if(shield&&needsBoth(w))continue;
     if(!second&&canPair(u,w))
       interaction('pair-'+w.id,'Ready second · '+w.name,'pair',w.id);
     if(!current&&!second&&!bare)
       interaction('ready-'+w.id,'Ready · '+w.name,'ready',w.id,!empty);
     const price=w.ammo?' · '+availableAmmo(u,w.ammo)+' '+w.ammo:'';
     const blocked=w.ammo&&!availableAmmo(u,w.ammo)?'No ammunition.':spent;
     const draw=empty&&!bare;
     const selectable=current||other||bare||draw&&!u.loadoutUsed;
     const options={attackId:w.id,...(draw?{draw,price:'Action + free interaction'}:{})};
     if(!current&&selectable){
       add('strike-'+w.id,'Attack · '+w.name+price,'enemy',blocked,options);
       if(u.cls==='rogue'&&canSneak(u,w))add('plain-strike-'+w.id,
         'Attack without Sneak Attack · '+w.name+price,'enemy',blocked,options);
     }
     // A lance's special rule does not grant the Two-Handed property.
     if(selectable&&w.kind==='melee'&&w.twoHanded&&w.id!=='lance'&&u.profile.style==='great-weapon-fighting')
       add('reroll-'+w.id,'Great Weapon Fighting · '+w.name,'enemy',blocked,{...options,reroll:true});
     if(second&&u.offhandFor===w.id){
       const choice={attackId:w.id,offhand:true,price:'Bonus action'};
       add('offhand-'+w.id,'Off-hand attack · '+w.name,'enemy',bonus,choice);
       if(u.cls==='rogue'&&canSneak(u,w))add('plain-offhand-'+w.id,
         'Off-hand attack without Sneak Attack · '+w.name,'enemy',bonus,choice);
     }
   }
 }
 function readyWeapon(u,id){
   if(id===u.profile.primary.id)delete u.readyWeapon;else u.readyWeapon=id;
   casting43?.released(u);
   updateAmmo(u);
 }
 function useLoadout(b,u,t,item,wind=false){
   if(item.change){
     delete u.offhandFor;
     if(item.change==='shield'){
       u.action=false;
       if(u.shieldWorn===undefined)u.shieldWorn=!u.profile.shield;else delete u.shieldWorn;
     }else{
       if(u.loadoutUsed||item.price==='Action + free interaction')u.action=false;
       u.loadoutUsed=true;
       if(item.change==='pair')u.secondWeapon=item.gear;
       else if(item.change==='second')delete u.secondWeapon;
       else readyWeapon(u,item.gear);
     }
     log(b,u.name+' · '+item.label);return;
   }
   const w=item.attackId?attackRow(u,item.attackId):primary(u);
   if(item.offhand){
     u.bonus=false;delete u.offhandFor;
   }else{
     if(item.draw){readyWeapon(u,w.id);u.loadoutUsed=true}
     if(u.extra)u.extra--;
     else{
       u.action=false;
       if(u.profile.features?.includes('extra-attack'))u.extra=1;
     }
     if(u.secondWeapon&&lightMelee(w))u.offhandFor=w.id===primary(u).id?u.secondWeapon:primary(u).id;
   }
   strike(b,u,t,false,item.id.startsWith('plain-'),w,!!item.reroll,!!item.offhand,false,wind);
 }
 function leavingReach(b,u,t,dest){
   const w=primary(u);
   if(!dest||ranged(w)||!w&&u.cls==='wizard')return false;
   const reach=w?.reach??5,d=M.distance(u,t);
   return (w?d<=reach:d===5)&&M.distance(u,dest)>reach&&M.sight(b,u,t).visible;
 }
 const carry=u=>pug(u)&&Characters.study.classItem(u.profile.kit);
 const carriedAttack=id=>id==='kit-strike'||id==='kit-haymaker';
 const knowsStep=u=>u.cls==='mystic'&&u.profile.mystic?.learning.talents.includes('light-step');
 const baseSpeed=u=>u.fatigue>=5||u.grabbedBy?0:Math.max(0,Math.floor(((u.fly?60:5*u.profile.speed+(u.lightStep||0))+
   (u.zephyrBoost?30:0)+(casting43?.has(u,'longstrider')?10:0)+fate(u,'wave',15)-(u.fateReaper?15:0)-(u.slow?10:0))/(u.fatigue>=2?2:1)));
 const speed=u=>u.vines||u.ensnared||u.psiRooted?0:F?F.speed(u,baseSpeed(u)):baseSpeed(u);
 // The 2014 round-down rule applies to the cost. A 35 ft speed pays 17 ft.
 const freeStand=u=>u.lightStep&&!u.lightStood&&speed(u)>0;
 const standCost=u=>freeStand(u)?0:Math.floor(speed(u)/2);
 const services={contest,displacement,disadvantage,attack,
   M,check,log,roll,heal,breakFocus,strike,speed,attackRow,primary,party,enemy,testRoll,ac,finishAttack,finishStrike,
   hurt:(b,t,n,crit,source=active(b))=>hurt(b,t,n,crit,source),
   dice,useLoadout,casting43,enemyAttack,blessing:(b,u)=>blessing(b,u),
   ancestryAdvantage,elemental,resisted:(u,n,type)=>resisted(u,n,type),visible,offerRebuke
 };
 const H=typeof Hound44==='undefined'?null:Hound44.create(services);
 if(H){M=H.map;Object.assign(services,{M,hound:H.hound,commandHound:H.commandHound})}
 // Only the House writer supplies this adapter. Decisions execute on
 // the same copied state and replay tape as other tactical operations.
 const psi=makePsi?.({...services,stable,
   meleePower:(b,a,t,id)=>attack(b,a,t,id,null,false,false,false,true),
   powerSave:(b,a,t,name,stat,total,dc)=>report?.(b,{kind:'save',source:a.id,target:t.id,name,stat,total,dc}),
   powerDamage:(b,t,type,raw,net,immune)=>report?.(b,{kind:'amount',target:t.id,type,raw,net,immune})
 });
 if(psi?.oracle)testRoll.oracle=psi.oracle;
 const classCombat=typeof CreatorCombat43==='undefined'?null:CreatorCombat43.create(services);
 const F=typeof Poker44==='undefined'?null:Poker44.create({...services,preview,spellEffect,enemyDamage,resume});
 const P=typeof Pugilist44==='undefined'?null:Pugilist44.create?.(services);
 const R=typeof Mastermind44==='undefined'?null:Mastermind44.create(services);
 const status=u=>[F?.status(u)||'',u.dead?'Dead':!u.hp?u.stable?'Stable':'Death saves '+u.successes+'✓ '+u.failures+'×':'',
   u.rageUntil?'Raging':'',u.reckless?'Reckless':'',u.inspiration?'Bardic Inspiration · d6':'',u.vow?'Vow of Enmity':'',
   u.sacred?'Sacred Weapon':'',u.distracted?'Distracted':'',u.goaded?'Goaded':'',
   u.fey?.id==='fey-charm'?'Charmed':u.fey?'Frightened':'',u.disruptedBy?'Cannot react':'',
   u.fateReaper?'The Reaper · No healing · −15 ft':'',   u.absorbed?(u.absorbed.phase==='resist'?'Resist ':'Next melee hit +'+u.absorbed.slot+'d6 ')+u.absorbed.element:'',
u.seared?'Burning':'',u.vines||u.ensnared?'Restrained':'',u.prone&&!u.dead?'Prone':'',u.dodge?'Dodging':'',u.guard?'Shield':'',u.slow?'Slowed':'',
   u.cards?'Hand · '+(u.cards.hand.map(TarocchiDeck44.label).join(' ')||'empty')+' · '+u.cards.deck.length+' left':'',
   u.pugilist&&u.resources?.moxie!==undefined?u.resources.moxie+'/'+u.profile.resourceLimits.moxie.max+' Moxie':'',
   pug(u)?u.moxie+'/'+u.profile.maxMoxie+' Moxie':'',u.tempHp?u.tempHp+' temp HP':'',u.deep?'Resist · '+u.deep:'',
   u.held?Characters.study.starters[u.held]:'',u.fatigue?'Exhaustion '+u.fatigue:'',u.grabbedBy?'Grappled':'',u.haymaker?'Haymaker':'',
   u.disengaged?'Disengaged':'',u.invisible?'Invisible':'',u.fly?'Flying':'',u.blessed?'Blessed':'',
   u.faith?'Shield of Faith':'',u.focus?'Concentrating':'',u.light?'Light':'',
   u.tidesPlan==='attack'?'Tides · Attack':u.tidesPlan==='save'?'Tides · Check or save':'',
   ...(casting43?.status(u)??[])].filter(Boolean);
 function log(b,text){b.log.unshift('R'+b.round+' · '+text);b.log.length=Math.min(80,b.log.length)}
 const nextSeed=seed=>(Math.imul(seed,1664525)+1013904223)>>>0;
 const die=(seed,sides)=>1+Math.floor(seed/4294967296*sides);
 // A test replayer can supply a tape. Consume it in order, checking the
 // command, receiver, die size and recorded result before using its value.
 const tapes=new WeakMap(),legacyHazards=new WeakSet();
 const mysticLuck=(u,n)=>u.cls==='mystic'&&u.profile.mystic?.order==='clairvoyant'&&
   u.profile.level===3&&n===1?2:n;
 function roll(b,u,kind,sides=20){
   b.seed=nextSeed(b.seed);
   let r={command:b.sequence,actorId:u.id,kind,sides,value:field?field.die(sides):die(b.seed,sides)};
   const tape=tapes.get(b);
   if(tape){
     const saved=tape.shift();
     check(saved&&Object.keys(saved).length===5&&Object.keys(r).every(k=>Object.hasOwn(saved,k)&&saved[k]===r[k]),
       'Divergent roll #'+(b.rolls.length+1));
   }
   b.rolls.push(r);
   // Preserve the original face for the seed validator and replay tape.
   return ['damage','energy-beam','mind-thrust','psionic-blast','corrosive-touch'].includes(kind)?
     mysticLuck(u,r.value):r.value;
 }
 function done(b){check(!tapes.get(b)?.length,'Unused replay dice.');tapes.delete(b);return b}
 function dice(b,u,kind,count,sides){
   if(b.pokerMax===u.id&&kind!=='attack')return count*sides;
   let total=0;
   while(count-->0)total+=roll(b,u,kind,sides);
   return total;
 }
 function unit(id,cell,profile,hp){
   return {id,...pos(cell),profile,name:profile.name,cls:profile.cls,maxHp:profile.maxHp,hp,
     slots:[0,0,0],wind:0,surge:0,potions:0,initiative:0,dead:hp===0,stable:false,successes:0,failures:0,
     move:0,extra:0,action:false,bonus:false,reaction:true,dodge:false,guard:false,disengaged:false,slow:false,
     fly:false,invisible:false,light:false,focus:'',focusTarget:null,expires:0,prone:false,levelCast:false,bonusCast:false};
 }
 // Keep the initially issued kit as the board's immutable baseline so a
 // player can switch back to it with the usual action and interaction.
 function initialProfile(a){
   const p=a.creator===2&&Object.hasOwn(a,'loadout')?
     Characters.creator2.tacticalProfile(a):Characters.profile(a);
   return p.mystic&&typeof MysticBuilder!=='undefined'?MysticBuilder.boardProfile(p):p;
 }
 // A carried Aid increases actual current and maximum HP. The permanent
 // profile remains unchanged for equipment checks and sheet validation.
 const aidBonus=row=>row?Math.max(0,...row.sources.map(r=>5*(r.rank-1))):0;
 const aidedMax=(base,row)=>Math.max(0,base+aidBonus(row)-(row?.drain||0));
 function fieldAid(s,id,round){
   const row=s.fieldAid?.[id];
   if(!row)return;
   const {drain,extra,sources}=row;
   check(s.members.includes(id)&&s.actors[id].creator===2&&
     Number.isSafeInteger(drain)&&drain>=0&&Number.isSafeInteger(extra)&&extra>=0&&
     Array.isArray(sources)&&sources.length>0&&sources.length<=6&&
     new Set(sources.map(r=>r.rank)).size===sources.length);
   const active=sources.map(({rank,seconds})=>{
     check(Number.isInteger(rank)&&rank>=2&&rank<=7&&
       Number.isInteger(seconds)&&seconds>0&&seconds<=28800);
     return {rank,expires:1+Math.ceil(seconds/6)};
   }).filter(r=>r.expires>round);
   if(active.length||drain)return {drain,sources:active};
 }
 function expireAid(b,u){
   const row=u.fieldAid;
   if(!row||!row.sources.some(r=>r.expires<=b.round))return;
   const prior=aidBonus(row);
   row.sources=row.sources.filter(r=>r.expires>b.round);
   const drop=prior-aidBonus(row);
   if(!row.sources.length&&!row.drain)delete u.fieldAid;
   if(!drop)return;
   const before=u.hp;
   u.maxHp=aidedMax(u.profile.maxHp,row);
   u.hp=Math.max(0,u.hp-drop);
   if(!u.maxHp){u.dead=true;u.stable=false}
   // No damage roll, concentration save, temporary HP or Endurance.
   if(before&&!u.hp){
     breakFocus(b,u);releaseGrips(b);
     u.dodge=false;u.prone=true;u.stable=false;
     log(b,u.name+' · Aid expires · '+(u.dead?'fell.':'is down.'));
   }
 }
 // Only the trusted House reader supplies these paid effects. Unlike board
 // spells their recipient or owner may be absent. Never create a unit for
 // someone waiting outside. House retains the exact deadline in seconds.
 const armorWard=id=>id==='shield-of-faith'||id==='barkskin';
 function paidWard(s,caster,target,id,slot){
   const a=s.actors[caster];
   check(armorWard(id)&&['hero','ally'].includes(caster)&&a?.creator===2&&a.id===caster&&a.hp>0&&!a.cards&&
     target===(caster==='hero'?'ally':'hero')&&s.actors[target]?.creator===2&&s.actors[target].id===target&&
     Number.isSafeInteger(slot)&&slot>=(id==='barkskin'?2:1)&&slot<=a.slots.length);
   const p=Characters.profile(a);
   const balance=a.slots[slot-1];
   check(p.prepared.includes(id)&&Number.isSafeInteger(balance)&&balance>=0&&balance<p.maxSlots[slot-1]);
 }
 function expireWaiting(b){
   const row=b.waitingAid;
   if(row.wardSlot)delete b.units[row.target].fieldWard;
   delete b.waitingAid;
 }
 function fieldSources(s){
   const source=s.fieldFocus??[];
   check(Array.isArray(source)&&source.length<=2&&new Set(source.map(r=>r.caster)).size===source.length);
   return source.map(({caster,id,target,targets,seconds,wardSlot})=>{
     if(armorWard(id)||wardSlot!==undefined){
       paidWard(s,caster,target,id,wardSlot);
       check(targets===undefined&&s.members.includes(caster)!==s.members.includes(target)&&
         Number.isSafeInteger(seconds)&&seconds>0&&seconds<=duration[id]*6);
       return {caster,id,target,wardSlot,expires:1+Math.ceil(seconds/6)};
     }
     if(id==='comforting-aura'){
       check(['hero','ally'].includes(caster)&&s.actors[caster]?.cls==='mystic'&&
         Characters.profile(s.actors[caster]).mystic.learning.disciplines.includes('mantle-of-joy')&&
         Array.isArray(targets)&&targets.length>=1&&targets.length<=2&&new Set(targets).size===targets.length&&
         targets.every(k=>['hero','ally'].includes(k)&&s.actors[k]?.creator===2)&&
         (s.members.includes(caster)||targets.some(k=>s.members.includes(k)))&&
         Number.isSafeInteger(seconds)&&seconds>0&&seconds<=60);
       return {caster,id,targets:[...targets],expires:1+Math.ceil(seconds/6)};
     }
     const aid=id==='guidance'||id==='resistance';
     check(Object.hasOwn(fieldNames,id)&&['hero','ally'].includes(caster)&&s.actors[caster]?.creator===2&&
       (aid?['hero','ally'].includes(target)&&s.actors[target]?.creator===2:target===undefined)&&
       (s.members.includes(caster)||s.members.includes(target))&&
       Number.isSafeInteger(seconds)&&seconds>0&&seconds<=(aid||id==='dancing-lights'?60:600)&&
       (!aid||source.filter(r=>r.target===target&&r.id===id).length===1));
     return {caster,id,...(aid?{target}:{}),expires:1+Math.ceil(seconds/6)};
   });
 }
 function fieldDie(b,u,id){
   const row=[b.units.hero?.fieldFocus,b.units.ally?.fieldFocus,b.waitingAid]
     .find(r=>r?.id===id&&r.target===u.id);
   if(!row)return 0;
   const n=roll(b,u,id,4);
   if(row===b.waitingAid)delete b.waitingAid;
   else delete b.units[row.caster].fieldFocus;
   log(b,u.name+' · '+fieldNames[id]+' +'+n);
   return n;
 }
 function participant(a,id,at,s,legacyInitiative){
     const u=unit(id,at,initialProfile(a),a.hp);
     if(s.fieldAid?.[id]){
       u.fieldAid=fieldAid(s,id,1);
       u.maxHp=aidedMax(u.profile.maxHp,u.fieldAid);
       const extra=s.fieldAid[id].extra;
       check((!extra||a.hp===u.profile.maxHp)&&a.hp+extra<=u.maxHp);
       u.hp+=extra;
     }
     Object.assign(u,{slots:[...a.slots],wind:a.wind,surge:a.surge,potions:a.potions??1});
     if(a.creator===2){
       classCombat?.init(u,a);
       if(a.cards){
         u.cards=copy(a.cards);
         if(a.cardTemp)u.cardTemp=a.cardTemp;
         if(a.cardFatigue)u.fatigue=a.cardFatigue;
       }
       if(a.pugilist){
         if(P)P.init(u,a);else u.pugilist=JSON.parse(JSON.stringify(a.pugilist));
         if(u.pugilist.exhaustion)u.fatigue=u.pugilist.exhaustion;
       }
       u.hasFocus=hasFocus(a);
       if(woodMaterial(a))u.woodPouch=pouch(a);
       if(Object.hasOwn(a,'loadout'))Object.assign(u,a.loadout);
       if(a.ammo)u.ammo={...a.ammo};
       updateAmmo(u);
     }
     if(pug(u))Object.assign(u,{moxie:a.moxie,bloodied:a.bloodied,tempHp:a.tempHp,deep:a.deep,fatigue:a.fatigue,
       attacked:false,haymaker:false,follow:null,justAttacked:false});
     if(u.fatigue&&!legacyInitiative)u.tiredStart=true;
     return u;
 }
 function create(s,map='gate',foes=null,tape,legacyInitiative=false){
   const layout=M.get(map),b={tactical:true,map,mapVersion:layout.revision,units:{},order:[],round:1,active:'',sequence:1,
     initialSeed:s.seed,seed:s.seed,rolls:[],log:[],aim:null,pending:null,continuation:null,result:null,castId:null,recoveryHours:0};
   if(tape)tapes.set(b,tape.slice());
   if(Object.hasOwn(s,'barbsReady'))check(Array.isArray(s.barbsReady)&&
     s.barbsReady.every(id=>s.members.includes(id))&&new Set(s.barbsReady).size===s.barbsReady.length);
   if(Object.hasOwn(s,'tidesReady'))check(Array.isArray(s.tidesReady)&&
     s.tidesReady.every(id=>s.members.includes(id))&&new Set(s.tidesReady).size===s.tidesReady.length);
   if(s.fieldAid)check(Object.keys(s.fieldAid).every(id=>s.members.includes(id)&&s.fieldAid[id]));
   const avatar=new Map(s.members.map(id=>[id,psi?.avatar?.(id)??0]));
   for(const id of s.members){
     const a=s.actors[id];check(a.hp>0&&!a.dead);
     const u=participant(a,id,layout.starts[id],s,legacyInitiative);
     // A room reservation covers initiative, an active Dexterity check.
     // Debit the unit before the first turn or any tie decision.
     if(s.barbsReady?.includes(id)){
       check(!s.tidesReady?.includes(id)&&M.tileName==='square'&&M.measurement);
       u.barbsStart=true;
       log(b,u.name+' · Silvery Barbs · Initiative');
     }
     if(s.tidesReady?.includes(id)){
       check(!u.tiredStart&&ancestry(u,'tides-of-chaos')&&u.resources['tides-of-chaos']===1);
       u.tidesStart=true;
       u.resources['tides-of-chaos']=0;
       log(b,u.name+' · Tides of Chaos · Initiative');
     }
     psi?.enterFate?.(u);
     if(fate(u,'scroll',10))u.fateInitiative=10;
     const face=testRoll(b,u,'initiative',0,!!u.barbsStart||!!u.tidesStart||!!P?.initiative(u),u.tiredStart).nat;
     u.initiative=face+initiativeBonus(u.profile)+(u.fateInitiative||0)+avatar.get(id);
     if(avatar.get(id))log(b,u.name+' · Avatar of Battle · +2 initiative');
     b.units[id]=u;
   }
   if(s.fieldFocus){
     for(const row of fieldSources(s)){
       check(s.actors[row.caster].hp>0&&!s.actors[row.caster].dead);
       if(b.units[row.caster])b.units[row.caster].fieldFocus=row;
       else{
         b.waitingAid=row;
         if(row.wardSlot)b.units[row.target].fieldWard=row.id;
       }
     }
     for(const u of party(b))u.initiative+=fieldDie(b,u,'guidance');
   }
   classCombat?.resume(b,s);
   casting43?.resume(b,s);
   // Square maps supply only effects earned on the replayed board. Restore
   // them before the first turn calculates movement and initiative options.
   for(const {caster,spell,targets,left,seconds,focusCard,pokerFocus,wardSlot} of s.concentrations??(s.concentration?[s.concentration]:[])){
     const u=b.units[caster];
     if(focusCard){u.focusCard=copy(focusCard);check(cards.focusValid(u,s,spell))}
     if(pokerFocus){check(u.profile.subclass==='poker'&&pokerFocus===spell);u.pokerFocus=pokerFocus}
     check(!footwork(spell)&&spell!==brew&&spell!=='entangle'&&eligibleFocus(u,spell)&&!casting43?.offensive(spell)&&!u.focus&&!u.fieldFocus&&s.members.includes(caster));
     check(Number.isInteger(left)&&left>0&&left<=duration[spell]);
     check(targets.length>=1&&targets.length<=(secondTarget(spell)?2:1)&&new Set(targets).size===targets.length);
     if(wardSlot!==undefined){
       paidWard(s,caster,targets[0],spell,wardSlot);
       check(!focusCard&&!pokerFocus);
       u.wardSlot=wardSlot;
     }
     if(selfFocus(spell))check(targets[0]===caster);
     if(seconds&&u.profile.creator===2){
       check(Number.isInteger(seconds)&&seconds>0&&seconds<6);
       u.focusSeconds=seconds;
     }
     u.focus=spell;u.focusTarget=targets[0];u.expires=b.round+left;
     if(targets.length===2)u.focusSecond=targets[1];
     for(const id of targets){
       check(s.members.includes(id)&&b.units[id]?.hp);
       if(effect[spell]&&!lasting(spell))b.units[id][effect[spell]]=true;
     }
   }
   let group;
   for(const id of layout.enemies?Object.keys(layout.enemies):['wolf','wolf2']){
     if(!layout.starts[id])continue;
     const name=map==='gate'?'Wolf':id==='wolf'?'Ash wolf':'Grey wolf';
     const profile=layout.enemies?.[id]??{name,cls:'wolf',ac:14,maxHp:37,speed:10,dexSave:2,strSave:3,attack:5};
     const u=unit(id,layout.starts[id],profile,foes?.[id]??profile.maxHp);
     if(!u.dead)u.initiative=group??(group=roll(b,u,'initiative')+profile.dexSave);
     b.units[id]=u;
   }
   check(group!==undefined,'No enemies left on this route.');
   if(layout.loot)b.loot=copy(layout.loot);
   if(layout.enemies?.guardian?.missile&&s.foe?.missileSpent)b.units.guardian.missileSpent=true;
   for(const id of layout.surprised||[]){
     const t=b.units[id];
     if(t?.hp){t.surprised=true;t.reaction=false}
   }
   H?.start(b);
   const queue=values(b).filter(u=>!u.dead).sort((a,c)=>c.initiative-a.initiative);
   b.order=queue.map(u=>u.id);
   log(b,'Initiative · '+queue.map(u=>u.name+' '+u.initiative).join(' · '));
   b.active=b.order[0];
   if(s.grease?.length){
     check(s.grease.every(r=>r.id==='grease'));
     b.ground=copy(s.grease);validateGround(b);
   }
   if(b.units.ally?.initiative===b.units.hero.initiative)
     b.pending={kind:'tie',actorId:'hero',target:'ally',text:'Initiative tied. Who goes first?'};
   else begin(b);
   return done(b);
 }
 function breakFocus(b,u){
   delete u.energyDrain;
   if(u.fieldFocus){
     delete u.fieldFocus;
     log(b,u.name+' ends concentration.');
     return;
   }
   if(!u.focus)return;
   delete u.pokerFocus;delete u.focusCard;delete u.wardSlot;
   const t=b.units[u.focusTarget],before=speed(t),spell=u.focus,other=u.focusSecond;
   u.focus='';u.focusTarget=null;u.expires=0;
   delete u.focusSecond;
   delete u.focusSeconds;
   if(spell===brew)for(const target of values(b))if(target.brew?.by===u.id)delete target.brew;
   if(spell===zephyr){delete u.zephyrBoost;delete u.zephyrUsed}
   if(spell==='entangle'){
     clearVines(b,u);
     log(b,u.name+' ends concentration.');return;
   }
   if(casting43?.offensive(spell))casting43.clearFocus(b,u,spell);
   if(effect[spell]&&(!lasting(spell)||t!==u)){
     t[effect[spell]]=sustained(b,spell,t.id);
     if(other)b.units[other][effect[spell]]=sustained(b,spell,other);
     if(spell==='heroism')for(const target of [t,b.units[other]])
       if(target?.heroBuffer?.caster===u.id)delete target.heroBuffer;
   }
   if(t.id===b.active)t.move=Math.max(0,t.move+speed(t)-before);
   log(b,u.name+' ends concentration.');
 }
 function reveal(b,u){
   if(!u.invisible)return;
   for(const c of party(b)){
     if(c.focus!=='invisibility'||(c.focusTarget!==u.id&&c.focusSecond!==u.id))continue;
     if(!c.focusSecond)breakFocus(b,c);
     else{
       // Each target can reveal itself separately. Collapse the surviving
       // target to the original one-recipient save shape without recasting.
       if(c.focusTarget===u.id)c.focusTarget=c.focusSecond;
       delete c.focusSecond;
       u.invisible=false;
       log(b,u.name+' becomes visible.');
     }
   }
 }
 const paired=x=>x.action==='green-flame-blade'||x.action==='invisibility'&&x.slot===3||x.action==='bless'||x.action==='acid-splash'||x.action==='bane'||
   (x.action==='heroism'||x.action==='longstrider')&&x.slot>=2;
 function begin(b){
   const u=active(b);
   if(u===b.units.guardian)for(const v of party(b))if(v.barbs?.until<=b.round)delete v.barbs;
   expireGround(b,u);
   if(u.vines)delete u.vines.left;
   if(u.absorbed?.phase==='resist')u.absorbed.phase='hit';
   classCombat?.begin(b,u);H?.begin(b,u);P?.begin(b,u);R?.begin(b,u);
   // A rogue's opportunity attack can qualify on another creature's turn.
   for(const t of party(b))if(t.sneakUsed)delete t.sneakUsed;
   if(primary(u)||u.profile.creator===2){delete u.loadoutUsed;delete u.offhandFor}
   if(pug(u)){
     delete u.interacted;u.attacked=false;u.justAttacked=false;u.haymaker=false;u.follow=null;
     if(u.deep&&b.round>1&&!--u.deep){
       u.fatigue++;
       if(u.fatigue===4){
         u.maxHp=Math.floor(u.maxHp/2);u.hp=Math.min(u.maxHp,u.hp);
         u.profile={...u.profile,maxHp:u.maxHp};
       }
       log(b,u.name+' · Dig Deep ends. Exhaustion '+u.fatigue+'.');
     }
   }
   releaseGrips(b);
   for(const t of values(b))if(t.slowSource===u.id){t.slow=false;t.slowSource=null}
   casting43?.begin(b);
   if(u.ensnared||u.seared){
     riderStart(b,u);
     if(!u.hp){advance(b);return}
   }
   if(u.focus&&b.round>=u.expires&&u.focus!=='true-strike')breakFocus(b,u);
   casting43?.grant(b,u);
   Object.assign(u,{action:true,bonus:true,reaction:true,extra:0,levelCast:false,bonusCast:false,guard:false,
     dodge:false,disengaged:false,move:speed(u)});
   F?.begin(b,u);
   if(u.brew){
     const standing=!!u.hp;
     acidStart(b,u);
     if(settle(b))return;
     if(standing&&!u.hp){advance(b);return}
   }
   if(u.surprised){
     // 2014 surprise expires at the end of this creature's own first turn.
     delete u.surprised;u.action=false;u.bonus=false;u.move=0;
     log(b,u.name+' is surprised and misses this turn.');
     advance(b);return;
   }
   log(b,u.name+(!u.hp?' · Death save':' to act'));
 }
 function releaseGrips(b){
   for(const u of values(b))if(u.grabbedBy){
     const holder=b.units[u.grabbedBy];
     if(!holder?.hp||!u.hp||M.distance(u,holder)>5)delete u.grabbedBy;
   }
 }
 function heal(b,t,n){
   check(!t.dead);
   if(t.fateReaper){log(b,t.name+' cannot recover HP during The Reaper.');return}
   if(t.chilled){log(b,t.name+' cannot recover HP during Chill Touch.');return}
   const amount=Math.min(t.maxHp-t.hp,n);
   report?.(b,{kind:'heal',target:t.id,source:active(b)?.id,amount,n});
   t.hp+=amount;t.failures=t.successes=0;t.stable=false;
   log(b,t.name+' recovers '+amount+' HP.');
 }
 const absorb='absorb-elements',elements=['acid','cold','fire','lightning','thunder'];
 const heldImpact=p=>p?.kind==='relentless-endurance'||p?.kind===absorb;
 // As with Endurance, resume the exact held command before committing
 // shields, damage or concentration. Never re-roll an area or a save.
 function elemental(b,u,n,element){
   if(!n||enemy(u)||!elements.includes(element))return n;
   if(u.absorbed?.phase==='resist'&&u.absorbed.element===element)return Math.floor(n/2);
   if(M.tileName!=='square'||!M.measurement||b.units.guardian?.cls!=='armor'||
      b.units.guardian.profile.missile||u.profile.creator!==2||u.profile.level>5||
      !['sorcerer','wizard','ranger','druid'].includes(u.cls)||b.active===u.id&&u.bonusCast)return n;
   const slot=spellSlot(b,u,absorb);
   // Current reactions may interrupt a formerly uninterrupted hit.
   // Preserve the recorded continuation on pre-extension replay.
   if(!slot||slot>3||((u.profile.level>3||slot>2)&&M.currentReactions?.()===false))return n;
   const answer=enduranceAnswers.get(b)?.shift();
   if(!answer)throw {pauseEndurance,actorId:u.id,amount:n,element,slot};
   check(answer.actorId===u.id&&answer.amount===n&&answer.element===element&&
     answer.slot===slot&&typeof answer.accept==='boolean','Invalid elemental response.');
   b.sequence++;
   if(!answer.accept)return n;
   interrupt(b,u,absorb,slot);
   u.reaction=false;
   u.absorbed={phase:'resist',element,slot};
   return Math.floor(n/2);
 }
 function charged(b,a,t,crit){
   const v=a.absorbed;
   if(v?.phase!=='hit'||b.active!==a.id)return 0;
   delete a.absorbed;
   if(v.element==='thunder'&&M.cell(b,t)?.silence)return 0;
   const extra=resisted(t,dice(b,a,absorb,v.slot*(crit?2:1),6),v.element);
   log(b,a.name+' releases '+extra+' '+v.element+'.');
   return extra;
 }
 const endurance='relentless-endurance',enduranceAnswers=new WeakMap(),pauseEndurance=Symbol();
 function survive(b,t,n){
   // The optional trait costs no reaction. Damage at 0 HP or enough
   // for instant death never qualifies (2014 Half-Orc, Combat).
   if(!t.hp||n<t.hp||n-t.hp>=t.maxHp||!ancestry(t,endurance)||!t.resources?.[endurance])return false;
   const answer=enduranceAnswers.get(b)?.shift();
   if(!answer)throw {pauseEndurance,actorId:t.id,amount:n};
   check(!answer.element&&answer.actorId===t.id&&answer.amount===n&&typeof answer.accept==='boolean','Invalid endurance decision.');
   b.sequence++;
   if(!answer.accept)return false;
   t.resources[endurance]=0;
   return true;
 }
 function hurt(b,t,n,crit=false,source){
   if(field)return field.hurt(b,t,n,crit,source);
   if(t.dead||n<=0)return;
   const dealt=n;
   if(enemy(t))upsetDuel(b,source,t);
   if(source&&source!==t)casting43?.endSanctuary(b,source,log);
   if(pug(t)&&t.tempHp){
     const absorbed=Math.min(n,t.tempHp);
     t.tempHp-=absorbed;n-=absorbed;log(b,t.name+' · '+absorbed+' temporary HP absorbed.');
     if(!n){report?.(b,{kind:'hurt',source:source?.id,target:t.id,dealt,n});return}
   }
   const before=t.hp,damage=n;
   if(t.pugilist&&P)n=P.absorb(t,n);
   if(t.cardTemp){
     if(t.heroBuffer||casting43?.pool(t))delete t.cardTemp;
     else{const blocked=Math.min(t.cardTemp,n);n-=blocked;t.cardTemp-=blocked;if(!t.cardTemp)delete t.cardTemp}
   }
   if(t.heroBuffer||casting43?.pool(t)){
     const blocked=casting43.absorb(t,n);
     n-=blocked;
     log(b,t.name+' · '+blocked+' temporary HP absorbed.');
   }
   const endured=survive(b,t,n);
   report?.(b,{kind:'hurt',source:source?.id,target:t.id,dealt,n,endured});
   t.hp=endured?1:Math.max(0,t.hp-n);
   classCombat?.damage(b,t,source);
   log(b,t.name+' −'+n+' HP'+(crit?' · Critical':''));
   if(endured)log(b,t.name+' · Relentless Endurance · 1 HP remains.');
   if(!t.hp){
     if(t.psychicFocus==='exp-mastery-of-life-and-death')t.lifeFocus=true;
     delete t.booming;
     releaseGrips(b);breakFocus(b,t);t.dodge=false;t.prone=true;t.stable=false;
     if(!before)t.failures+=crit?2:1;
     if(enemy(t)||n-before>=t.maxHp||t.failures>=3)t.dead=true;
     log(b,t.name+(t.dead?' fell.':' is down.'));
     if(before>0&&enemy(t)&&source)psi?.defeat?.(b,source);
   }else if(t.energyDrain?.until>b.round||t.fieldFocus||t.focus&&t.pokerFocus!==t.focus){
     const dc=Math.max(10,Math.floor(damage/2));
     if(testRoll.oracle?.(b,t,'Concentration',dc))return;
     const total=testRoll(b,t,'concentration',t.profile.conSave,false,false).total+blessing(b,t);
     report?.(b,{kind:'save',target:t.id,total,dc,name:'Concentration'});
     log(b,'Concentration '+total+' vs '+dc);
     if(total<dc)breakFocus(b,t);
   }
 }
 function stable(b,u){
   u.stable=true;u.successes=u.failures=0;log(b,u.name+' is stable.');
 }
 function death(b,u){
   if(testRoll.oracle?.(b,u,'Death save',10)){
     if(++u.successes>=3)stable(b,u);
     return;
   }
   const {nat}=testRoll(b,u,'death',0,u.psychicFocus==='exp-mastery-of-life-and-death'||!!u.lifeFocus,u.fatigue>=3);
   const total=nat+fieldDie(b,u,'resistance')+comfort(b,u)+blessing(b,u);
   report?.(b,{kind:'save',target:u.id,total,dc:10,name:'Death save'});
   log(b,u.name+' · Death save '+total);
   if(nat===20)heal(b,u,1);
   else if(total>=10){if(++u.successes>=3)stable(b,u)}
   else{u.failures+=nat===1?2:1;if(u.failures>=3){u.dead=true;log(b,u.name+' died.')}}
 }
 const dying=u=>!u.hp&&!u.dead&&!u.stable;
 const hostiles=b=>values(b).filter(u=>enemy(u)&&u.hp);
 function settle(b){
   if(!b.pending&&(b.units.guardian?.ensnared||b.units.guardian?.seared))
     for(const a of party(b))if(lasting(a.focus)&&a.focusTarget!==a.id&&
        (b.result||!b.units[a.focusTarget].hp))breakFocus(b,a);
   if(!b.pending&&!b.units.guardian?.hp&&challenge(b))breakFocus(b,challenge(b));
   if(!b.pending){
     for(const t of values(b))if(t.dead&&t.brew)delete t.brew;
     releaseBrew(b);
   }
   if(b.result||b.pending)return !!b.result;
   const group=party(b);
   if(b.units.hero.dead)b.result='defeat';
   else if(group.some(dying))return false;
   else if(!hostiles(b).length){
     for(const t of group)if(t.stable){
       b.recoveryHours=Math.max(b.recoveryHours,roll(b,t,'recovery',4));heal(b,t,1);
     }
     b.result='victory';
   }else if(!group.some(u=>u.hp))b.result='defeat';
   if(b.result)for(const u of party(b))if(footwork(u.focus)||u.focus===brew)breakFocus(b,u);
   if(b.result&&surface(b,'entangle'))breakFocus(b,b.units[surface(b,'entangle').by]);
   return !!b.result;
 }
 function fatigueChange(b,u,prior){
   if(prior<4&&u.fatigue>=4){
     const cap=Characters.creator2.fatigueMax(u.fieldAid?u.profile.maxHp:u.maxHp,u.fatigue);
     u.maxHp=aidedMax(cap,u.fieldAid);
     u.hp=Math.min(u.hp,u.maxHp);
     u.profile={...u.profile,maxHp:cap};
     if(u.fieldAid&&!u.maxHp){
       u.dead=true;u.stable=false;
       breakFocus(b,u);releaseGrips(b);
     }
   }
   if(prior<5&&u.fatigue>=5)u.move=0;
 }
 function commitCard(b,u,spell,slot,reaction=false){
   const prior=u.fatigue??0,effect=cards.commit(u,spell,slot,reaction);
   if(effect.exhaustion)fatigueChange(b,u,prior);
   return effect;
 }
 function advance(b){
   if(active(b).zephyrBoost)delete active(b).zephyrBoost;
   if(b.ground)endGround(b);
   if(active(b).absorbed?.phase==='hit')delete active(b).absorbed;
   const dyingMark=observeMagic&&active(b).acidArrow;
   if(dyingMark&&!active(b).dead)
     witness(b,b.units[dyingMark.caster],active(b),'melfs-acid-arrow','hit','delayed');
   casting43?.end(b,active(b),dice,hurt);
   if(active(b).focus==='true-strike'&&b.round>=active(b).expires)breakFocus(b,active(b));
   if(settle(b))return;
   const a=active(b);a.extra=0;
   psi?.end(a);
   classCombat?.end(b,a);P?.end(b,a);R?.end(b,a);F?.end(b,a);
   delete a.cardChoice;delete a.cardMenu;delete a.kittyFrom;
   if(pug(a)){a.haymaker=false;a.follow=null;a.attacked=false;a.justAttacked=false}
   for(let i=0;i<b.order.length;i++){
     const next=(b.order.indexOf(b.active)+1)%b.order.length;
     if(!next){
       b.round++;classCombat?.round(b);casting43?.tick(b);P?.round(b);
       const armor=b.units.guardian;
       if(armor?.fateReaper?.expires<=b.round){
         delete armor.fateReaper;
         log(b,'The Reaper ends.');
       }
       if(b.waitingAid?.expires<=b.round)expireWaiting(b);
       for(const t of party(b)){
         if(t.fate)t.fateClock+=6;
         if(t.fieldFocus?.expires<=b.round)breakFocus(b,t);
         if(t.fieldAid)expireAid(b,t);
         if(t.pugilist){
           const prior=t.fatigue??0;
           t.fatigue=t.pugilist.exhaustion;
           fatigueChange(b,t,prior);
         }
         if(t.cards?.blackjack){
           t.cards=TarocchiDeck44.step(t.cards,ExpandedClasses44.profile(t.profile),{kind:'tick',seconds:6}).state;
           if(!t.cards.blackjack)delete t.blackjackReady;
         }
       }
       if(party(b).some(t=>t.dead&&!t.maxHp)&&settle(b))return;
     }
     b.active=b.order[next];
     for(const t of hostiles(b))if(t.booming?.includes(b.active)){
       t.booming=t.booming.filter(k=>k!==b.active);
       if(!t.booming.length)delete t.booming;
     }
     const u=active(b);
     // A stable creature still takes start damage. A new wound can restart death saves.
     if(u.stable&&u.brew&&!u.dead){
       acidStart(b,u);
       if(settle(b))return;
       if(!u.stable&&!u.dead)return;
     }
     if(u.dead||u.stable){delete u.absorbed;H?.begin(b,u);F?.end(b,u)}
     if(u.dead||u.stable||enemy(u)&&!party(b).some(p=>p.hp))continue;
     begin(b);return;
   }
   throw Error('No eligible turn.');
 }
 // All supported wizard kits leave a hand free. Each validated loadout
 // supplies a focus or wand for ordinary, nonconsumed material components.
 const needsFocus=new Set([brew,'ice-knife','aganazzars-scorcher','snillocs-snowball-swarm','word-of-radiance','light','feather-fall','invisibility','fly','fireball','bless','shield-of-faith','sanctuary',
   'hex','shillelagh','bane','witch-bolt','shatter','thorn-whip','barkskin','melfs-acid-arrow','mage-armor','longstrider','false-life','armor-of-agathys']);
 function castingBlock(b,u,id){
   if(lasting(id)||id==='thunderous-smite'||id==='hail-of-thorns'){
     const hail=id==='hail-of-thorns';
     if(u.profile.creator!==2||u.profile.level<2||u.profile.level>5||u.cls!==(hail||id==='ensnaring-strike'?'ranger':'paladin')||
        M.tileName!=='square'||!M.measurement||b.units.guardian?.cls!=='armor'||b.units.guardian.profile.missile||hostiles(b).length!==1)
       return 'Requires the measured House encounter and an eligible caster.';
     if(lasting(id)&&party(b).some(v=>v!==u&&v.focus===id))return 'A companion is concentrating on this spell.';
     if(hail&&party(b).some(v=>v.pugilist?.hound))return 'Hound burst saves are unavailable.';
   }
   if(id==='booming-blade'||id==='green-flame-blade'){
     if(u.profile.creator!==2||u.profile.level>5||M.tileName!=='square'||!M.measurement)
       return 'Requires a measured board and a level 1–5 caster.';
     const weapon=primary(u);
     if(weapon?.kind!=='melee'||!CreatorGear.pricedMelee(weapon.id))return 'Equip a melee weapon worth at least 1 sp.';
   }
   if(id==='jims-magic-missile'){
     if(u.cls!=='wizard'||u.profile.creator!==2||u.cards||u.kittyFrom||u.cardChoice||
        M.tileName!=='square'||!M.measurement||b.units.guardian?.cls!=='armor'||
        !Number.isSafeInteger(u.jimPaid)||u.jimPaid<0||u.jimPaid%100||
        !Number.isSafeInteger(u.profile.copper)||u.profile.copper-u.jimPaid<100)
       return 'Needs the measured encounter and 1 gp.';
     if(u.secondWeapon||shieldOn(u)&&primary(u)?.id!=='unarmed')return 'Free a hand first.';
   }
   if(id==='infestation'&&!casting43?.innate(u,id)&&!u.hasFocus)return 'Carry a suitable focus or component pouch.';
   if(['infestation','thunderclap','chaos-bolt','ice-knife','aganazzars-scorcher','snillocs-snowball-swarm','primal-savagery','gust','frostbite','toll-the-dead'].includes(id)&&
      !casting43?.innate(u,id)&&(u.secondWeapon||shieldOn(u)&&primary(u)?.id!=='unarmed'))
     return 'Free a hand for the somatic component.';
   if(id==='chromatic-orb'&&!u.profile.orbDiamond)return 'Carry a diamond worth at least 50 gp.';
   if(id==='shillelagh'&&!casting43?.wooden(u))return 'Hold a club or quarterstaff first.';
   if(classCombat?.raging(u))return 'End Rage before casting.';
   if(footwork(id)){
     if(!tacticalFootwork(b,u,id))return 'Requires the measured House board and an eligible caster.';
     if(id===duel&&challenge(b))return 'A duel is already in progress.';
     if(id===zephyr&&u.focus===zephyr&&!u.zephyrUsed)return 'Your attack boost is already ready.';
   }
   if(id===frost||id===brew){
     if(!sprayCaster(b,u,id))return 'Requires a supported measured encounter.';
     if(u.secondWeapon||shieldOn(u)&&primary(u)?.id!=='unarmed')return 'Free a hand for casting.';
   }
   if(groundSpell(id)){
     if(!floorSpellBoard(b)||u.profile.creator!==2||u.profile.level>5||u.cards||
        u.cls!==(id==='grease'?'wizard':'druid')||!u.profile.prepared.includes(id)||
        party(b).some(v=>v.pugilist?.hound))return 'Requires a supported measured encounter.';
     if(u.secondWeapon||shieldOn(u)&&primary(u)?.id!=='unarmed')return 'Free a hand for casting.';
     if(id==='grease'&&!u.hasFocus)return 'Carry a focus or component pouch.';
   }
   if(id==='absorb-elements')return u.secondWeapon||shieldOn(u)&&primary(u)?.id!=='unarmed'?'Free a hand for the somatic component.':'';
   if(id==='thunderclap'&&M.cell(b,u)?.silence)return 'Silence prevents the burst.';
   if(id!=='green-flame-blade'&&id!=='booming-blade'&&id!=='counterspell'&&id!=='true-strike'&&id!=='primal-savagery'&&id!=='ice-knife'&&M.cell(b,u)?.silence)return 'Silence prevents verbal components.';
   if(['thorn-whip','shillelagh','infestation','primal-savagery','frostbite','gust'].includes(id)&&
       casting43?.innate(u,id)&&u.profile.features.includes('feat-xge-wood-elf-magic')&&
       (u.secondWeapon||shieldOn(u)&&primary(u).id!=='unarmed'))return 'Free one hand for Wood Elf Magic.';
   if(['thorn-whip','shillelagh','infestation'].includes(id)&&casting43?.innate(u,id)&&
       u.profile.features.includes('feat-xge-wood-elf-magic')&&!u.woodPouch)return 'Carry a component pouch for Wood Elf Magic.';
   if(needsFocus.has(id)&&!casting43?.invocation(u,id)){
     if(u.profile.creator===2)return u.hasFocus||cards?.owned(u,id)?'':'Carry a suitable focus or component pouch.';
     if(!['focus','cloak','wand'].includes(u.profile.kit))return 'Equip an arcane focus.';
   }
   return '';
 }
 function actions(b){
   const a=active(b),out=[];
   if(b.pending||b.result||!a?.hp||enemy(a))return out;
   const add=(id,label,mode='instant',reason='',opts={})=>out.push({id,label,mode,reason:reason||'',...opts});
   const spent=a.action?'':'Action spent.',bonus=a.bonus?'':'Bonus action spent.';
   if(a.pokerRest){add('end','End turn · Haste recovery');return out}
   cards?.controls(a,add,b,M);
   const kitty=a.kittyFrom&&cards.kitty(b,a);
   if(a.cards?.choice.length||a.cardMenu)return out;
   if(party(b).some(t=>t.brew))add('scrape-acid','Scrape off acid','ally',spent);
   if(b.units.guardian?.brew)add('scrape-foe','Scrape off acid','enemy',spent);
   if(a.vines)add('escape-vines','Escape Entangle · STR check DC '+surface(b,'entangle').dc,'instant',spent);
   add('move','Move','move',a.vines?'Restrained.':!a.move&&'No movement left.');
   const foe=b.units.guardian;
   if(foe?.hp&&(foe.seared||foe.ensnared)&&M.distance(a,foe)<=5&&M.sight(b,a,foe).visible){
     if(foe.seared)add('douse-foe','Douse '+foe.name+' · End fire','instant',spent);
     if(foe.ensnared)add('free-foe','Free '+foe.name+' · STR check DC '+riderOwner(b,foe,'ensnaring-strike').profile.dc,'instant',spent);
   }
   if(a.prone)add('stand','Stand','instant',!speed(a)?'Cannot stand at zero speed.':a.move<standCost(a)&&'Need half your speed.',
     freeStand(a)?{price:'Light Step · 0 ft'}:{});
   if(pug(a)){
     const noPoint=!a.moxie&&'No Moxie left.',needAttack=!a.attacked&&'Use Attack first.';
     add('strike',a.extra?'Extra Attack':'Unarmed strike','enemy',!a.extra&&spent);
     add('haymaker','Haymaker','enemy',!a.extra&&spent||a.haymaker&&'Already in effect.');
     add('grapple','Grapple','enemy',!a.extra&&spent);
     add('shove','Shove prone','enemy',!a.extra&&spent);
     add('jab','Bonus strike','enemy',bonus||needAttack);
     add('clinch','Bonus grapple','enemy',bonus||needAttack);
     add('one-two','The Old One-Two','multi',bonus||noPoint||(!a.justAttacked&&'Use immediately after Attack.'),{count:2});
     if(a.follow)add('floor','One, Two, Three, Floor','enemy',noPoint);
     add('brace','Brace Up','instant',bonus||noPoint);
     add('stick','Stick and Move · Dash','instant',bonus||noPoint);
     add('trip','Stick and Move · Shove','enemy',bonus||noPoint);
     add('dig','Dig Deep','instant',bonus||a.deep&&'Already resisting damage.'||a.fatigue>=4&&'This adventure cannot carry an immobile hero. Rest before using Dig Deep again.');
   }else if(primary(a)||a.cls==='fighter'||a.cls==='rogue'){
     const w=primary(a),blocked=w?.ammo&&!a.hasAmmo?'No ammunition.':a.extra&&a.cls!=='rogue'?'':spent;
     const stock=w?.ammo?' · '+availableAmmo(a,w.ammo)+' '+w.ammo:'';
     add('strike',w?'Attack · '+w.name+stock:a.extra?'Extra Attack':'Attack','enemy',blocked);
     if(a.cls==='fighter'){
       add('wind',a.profile.secondWind?'Second Wind (+'+a.profile.secondWind+' HP)':'Second Wind','instant',!a.wind?'Spent until rest.':bonus||(a.hp===a.maxHp&&'Already at full HP.'));
       if(a.profile.level>=2)add('surge','Action Surge','instant',!a.surge?'Spent until rest.':a.action&&'Spend your action first.');
     }else if(a.cls==='rogue'&&(!w||canSneak(a))){
       add('plain-strike','Attack without Sneak Attack','enemy',blocked);
     }
     if(w)loadoutActions(a,add,spent,bonus);
   }
   // Spellcasting paths keep the same combat actions as their parent class.
   if(a.profile.creator===2||!pug(a)&&a.cls!=='fighter'&&a.cls!=='rogue')for(const spell of SpellPractice.catalog(a.profile)){
     const id=spell.id;
     if(spell.mode&&!casting43||id===barbs||id==='absorb-elements')continue;
     const atWill=casting43?.invocation(a,id);
     const fey=id==='misty-step'&&typeof RacialFeat10!=='undefined'&&a.profile.creator===2&&
       a.profile.features.includes(RacialFeat10.high)&&a.resources[RacialFeat10.step]===1;
     if(kitty?id!==kitty.spell:!atWill&&!fey&&!a.profile.prepared.includes(id)&&!(spell.level===0&&casting43?.innate(a,id)))continue;
     const byCard=!kitty&&cards?.owned(a,id),payment=byCard?cards.payment(a,spell):null;
     if(byCard&&!payment)continue;
     const available=kitty?[kitty.slot]:payment?[payment.effect.slot]:atWill?[0]:
       fey?[0,...(a.profile.prepared.includes(id)?SpellPractice.slotsFor(a,spell):[])]:SpellPractice.slotsFor(a,spell);
     const slots=id==='jims-magic-missile'||footwork(id)||lasting(id)||id==='hail-of-thorns'||id==='thunderous-smite'?available.filter(rank=>rank===1):available;
     const multi=['magic-missile','scorching-ray'].includes(id);
     const four=payment?.effect.extraTargets===3;
     const mode=four?'multi':spell.mode||(multi?'multi':['light','expeditious-retreat'].includes(id)?'instant':
       ['invisibility','fly','bless','shield-of-faith'].includes(id)?'ally':
       ['fireball','misty-step'].includes(id)?'cell':'enemy');
     const blocked=(kitty?classCombat?.raging(a)&&'End Rage before casting.':castingBlock(b,a,id))||{shield:'Offered when an attack hits.',counterspell:hostiles(b).some(x=>x.profile.missile&&!x.missileSpent)?'Offered when a visible foe casts.':'No enemy spellcaster.',
       'hellish-rebuke':'Offered after a visible enemy damages you.',
       'feather-fall':'Nobody is falling.','mage-hand':'No loose objects on this board.'}[id];
     const cost=kitty?spent:payment?.cost==='action'?spent||a.bonusCast&&spell.level&&'Only an action cantrip after a bonus action spell.':spell.action==='Bonus action'?bonus||(a.levelCast&&'Already cast a leveled spell.'):
       spent||(a.bonusCast&&spell.level>0&&(a.profile.creator===2?'Only an action cantrip after a bonus action spell.':
         'Only an action cantrip after Misty Step.'));
     const funding=kitty?' · Kitty · '+TarocchiDeck44.label(kitty.card):payment?' · '+TarocchiDeck44.label(payment.card)+(payment.effect.exhaustion?' · +1 exhaustion':''):'';
     add(id,spell.name+funding,mode,blocked||(!slots.length&&'No suitable slot left.')||cost,{slots,...(payment||kitty?{byCard:true}:{}),...(kitty||payment?.cost==='action'?{price:'Action'}:{}),...(four?{count:4,four}:multi?{count:3}:{})});
   }
   for(const id of ['dash','dodge','disengage'])if(id!=='dash'||!a.psiRooted)add(id,id[0].toUpperCase()+id.slice(1),'instant',spent);
   add('potion','Healing potion','ally',!a.potions?'No potion left.':spent);
   add('stabilize','Stabilize','ally',spent||(!party(b).some(dying)&&'Nobody needs first aid.'));
   if(b.loot&&party(b).some(u=>u.hp&&M.sight(b,u,b.loot.at).visible)){
     const close=M.distance(a,b.loot.at)<=5&&M.sight(b,a,b.loot.at).clear;
     add('pick-up','Take '+b.loot.name,'instant',a.interacted||a.loadoutUsed?'Free interaction spent.':close?'':'Move within reach first.');
   }
   if(a.profile.creator===2&&(a.focus||a.fieldFocus)){
     if(!a.psiRooted&&a.focus==='expeditious-retreat')add('quick-dash','Dash · Bonus action','instant',bonus);
     if(a.focus==='witch-bolt'&&b.units[a.focusTarget])add('sustain-witch-bolt','Witch Bolt · 1d12 lightning → '+b.units[a.focusTarget].name,'instant',spent);
     if(casting43?.canTransfer(b,a))add('transfer-mark','Transfer '+SpellPractice.get(a.focus,a.profile).name,'enemy',bonus,{price:'Bonus action'});
     add('end-focus','End concentration');
   }
   add('end','End Turn');
   add('withdraw','Withdraw','instant',party(b).some(p=>!p.dead&&!p.hp)?'Help your companion first.':
     !hostiles(b).length?'The fight is over.':'');
   classCombat?.actions(b,a,add,spent,bonus);
   F?.actions(b,a,add);H?.actions(b,a,add);P?.actions(b,a,add,spent,bonus);R?.actions(b,a,add,spent,bonus);
   if(a.vines)for(const item of out){
     if(['dash','quick-dash','cunning-dash','eagle-dash','step-of-the-wind','dodge','patient-defense'].includes(item.id))
       item.reason='Restrained. Escape the vines first.';
   }
   // Append to keep existing suggested-action ordinals stable.
   if(pug(a)){
     const choice=carry(a);
     if(choice){
       const name=Characters.study.starters[choice];
       const why=!a.extra&&spent||!a.held&&a.interacted&&'Free interaction spent.';
       add('kit-strike',name+(a.extra?' · Extra Attack':' · Attack'),'enemy',why);
       add('kit-haymaker',name+' · Haymaker','enemy',why||a.haymaker&&'Already in effect.');
     }
     add('push','Shove back 5 ft','enemy',!a.extra&&spent);
     add('drive','Stick and Move · Push 5 ft','enemy',bonus||!a.moxie&&'No Moxie left.');
   }
   return kitty?out.filter(item=>item.cardOp||item.id===kitty.spell):a.cardChoice?out.filter(item=>item.cardOp||item.slots):out;
 }
 // Project one square or one axial hex straight away. This displacement
 // spends no movement and cannot pass a corner, unit or higher ledge.
 function displacement(b,a,t){
   const to={q:2*t.q-a.q,r:2*t.r-a.r};
   if(!M.cell(b,to)||M.cell(b,to).block||M.occupied(b,to))return null;
   if(M.neighbors&&!M.neighbors(t).some(p=>p.q===to.q&&p.r===to.r))return null;
   const fall=drop(t,t,to);
   if(fall<0)return null;
   return {to,fall};
 }
 function preview(b,x){
   const a=active(b),item=actions(b).find(o=>o.id===x?.action);
   const p={reason:'',text:'',affected:[],path:[],risk:false,cost:0};
   const no=reason=>({...p,reason});
   if(!item||item.reason)return no(item?.reason||'Unavailable now.');
   const {id,mode}=item,spell=SpellPractice.get(id,a.profile);
   if(x.zephyr!==undefined&&(x.zephyr!==true||!zephyrReady(a,id)))return no('Choose a ready Zephyr attack.');
   if(x.ability!==undefined&&(id!=='hex'||!casting43.ability(x.ability)))return no('Choose a valid ability for Hex.');
   if(id==='chaos-bolt'?!['low','high'].includes(x.chaosOrder)||hostiles(b).length!==1:x.chaosOrder!==undefined)
     return no('Choose a damage preference for one opponent.');
   if(x.pull!==undefined&&(!['thorn-whip','lightning-lure'].includes(id)||![0,5,10].includes(x.pull)))return no('Choose a valid pull distance.');
   if(id==='chromatic-orb'?!casting43.element(x.element):x.element!==undefined)return no('Choose a valid damage type for Chromatic Orb.');
   if(spell&&!item.slots.includes(x.slot??0))return no('Choose a usable spell slot.');
   if(mode==='instant'){
     p.text=item.label;
     if((id==='false-life'||id==='armor-of-agathys')&&(a.heroBuffer||casting43.pool(a)))
       p.text+=' · Replaces current temporary HP';
     if(id==='arms-of-hadar'||id==='sword-burst'||id==='thunderclap'){
       const reason=casting43.area(M,b,a,x,p,enemy,visible);
       if(reason)return no(reason);
     }
     if(id==='stand'){
       p.cost=standCost(a);
       p.text='Stand · '+p.cost+' ft · '+(a.move-p.cost)+' ft left';
     }
     if(id==='dig')p.text='Bonus action · Resist physical damage for 1 minute. Then '+[
       'disadvantage on checks.','speed halves.','disadvantage on attacks and saves.','maximum HP halves to '+Math.floor(a.maxHp/2)+'.'
     ][a.fatigue];
     if(id==='pick-up')p.text=item.label+' · Free interaction';
     if(item.change)p.text+=' · '+item.price;
     if(id==='withdraw')p.text='Leave with your party? Wounds and spent resources carry over.';
   }else if(id==='hound-move')return H.preview(b,a,x,p);
   else if(mode==='move'){
     if(!x.cell)return no('Choose a reachable '+(M.tileName||'hex')+'.');
     const route=M.route(b,a.id,x.cell);
     if(!route)return no('No clear path to that space.');
     p.path=route.path;p.cost=route.cost;
     p.slip=(b.ground||[]).some(r=>r.id==='grease'&&!a.fly&&p.path.some((v,i)=>
       covers(r,v)&&!covers(r,i?p.path[i-1]:a)));
     p.rough=(b.ground||[]).some(r=>!a.fly&&p.path.some(v=>covers(r,v)));
     const fall=drop(a,p.path.at(-2)??a,x.cell);
     if(fall>=10)p.drop=fall;
     if(p.cost>a.move)return no('Needs '+p.cost+' ft. Only '+a.move+' ft left.');
     p.risk=!!p.drop||a.focus!==zephyr&&!a.disengaged&&(!a.invisible||a.outlined)&&hostiles(b).some(t=>t.reaction&&!t.disruptedBy&&
       !classCombat?.charmed(t,a)&&p.path.some((c,i)=>
       M.distance(t,i?p.path[i-1]:a)===5&&M.distance(t,c)>5));
     p.text='Move '+p.cost+' ft'+(p.drop?' · Drop '+fall+' ft · risk of '+Math.floor(fall/10)+'d6 damage and falling prone.':p.risk?' · May provoke a reaction.':'');
   }else if(mode==='cell'){
     if(!x.cell)return no('Choose a destination.');
     const c=M.cell(b,x.cell);
     if(!c||c.block)return no('Choose an unobstructed '+(M.tileName||'hex')+'.');
     if(!M.sight(b,a,c).visible)return no('That space is out of sight.');
     if(id==='breath-weapon'){
       const reason=classCombat.previewBreath(b,a,c,p);
       if(reason)return no(reason);
     }else if(M.distance(a,c)>(id==='misty-step'?30:parseInt(spell.range,10)))return no('Beyond spell range.');
     else if(groundSpell(id)){
       const reason=placeGround(b,a,x,p);
       if(reason)return no(reason);
     }else if(spell.mode==='cell'){
       p.text=item.label;
       const reason=casting43.area(M,b,a,x,p,enemy,visible);
       if(id===brew&&p.affected.some(k=>b.units[k].brew&&b.units[k].brew.by!==a.id))
         return no('Another caster already coats that target.');
       if(reason)return no(reason);
     }else if(id==='misty-step'){
       if(M.occupied(b,c))return no('Choose an empty '+(M.tileName||'hex')+'.');
       p.text='Teleport without spending movement.';
     }else{
       for(const t of values(b)){
         if(t.dead||M.distance(t,c)>20)continue;
         if(a.cls==='wizard'&&a.profile.level>=2&&!enemy(t)&&a.id!==t.id&&M.sight(b,a,t).visible)continue; // Sculpt Spells
         p.affected.push(t.id);if(!enemy(t))p.risk=true;
       }
       const targets=p.affected.filter(k=>visible(b,k)).map(k=>b.units[k].name);
       p.text='Fireball · '+(targets.join(', ')||'No visible targets')+(p.risk?' · Party at risk!':'');
     }
   }else{
     const pair=paired(x);
     if(x.targets!==undefined&&mode!=='multi'&&(!pair||x.target!==undefined))return no('Choose a valid target list.');
     const list=pair&&x.targets!==undefined?x.targets:mode==='multi'?(x.targets??[x.target]):[x.target];
     const count=id==='bane'?2+x.slot:pair?2:mode==='multi'?item.count+(spell?x.slot-spell.level:0):1;
     if(!Array.isArray(list)||!list.length||list.length>count)return no('Choose up to '+count+' targets.');
     if((pair||item.four)&&new Set(list).size!==list.length)return no(mode==='enemy'?'Choose distinct opponents.':'Choose two different party members.');
     const labels=[];
     for(const tid of list){
       const t=typeof tid==='string'&&Object.hasOwn(b.units,tid)&&b.units[tid];
       if(id==='green-flame-blade'&&p.affected.length){
         const first=b.units[p.affected[0]];
         if(!t||!t.hp||t===a||M.distance(first,t)>5||!M.sight(b,a,t).visible||
            !M.sight(b,first,t).clear||(a.profile.level<5&&casting43.attackMod(a,id)<=a.profile.proficiency))
           return no('Choose a visible second creature within 5 ft of the foe, or no leap.');
         p.affected.push(tid);p.risk=!enemy(t);
         labels.push('Fire leap to '+t.name+(p.risk?' · Party at risk!':''));
         continue;
       }
       if(id==='jims-magic-missile'&&(tid!=='guardian'||!t?.hp||a.blinded||t.mirrorImages))
         return no('Requires a visible opponent without duplicates.');
       if(!t||t.dead||enemy(t)!==(mode!=='ally'))return no(mode==='ally'?'Select a party member.':'Select an opponent.');
       const d=M.distance(a,t),line=M.sight(b,a,t);
       if(!line.clear||(enemy(t)&&!line.visible))return no('No clear target.');
       const w=item.attackId?attackRow(a,item.attackId):strikeAction(id)?primary(a):null;
       if(a.absorbed?.phase==='hit'&&(w?.kind==='melee'||casting43?.melee(id)||id==='green-flame-blade'||id==='booming-blade'))
         p.elemental=' · First hit +'+a.absorbed.slot+'d6 '+a.absorbed.element;
       if(w&&zephyrReady(a,id)){
         p.zephyrChoice=true;
         p.zephyrEdge=disadvantage(b,a,t,null,w)?'Cancels disadvantage':
           advantage(b,a,t,w)?'Already advantaged':'Advantage';
       }
       if(w&&armed(a,w)){
         p.rider=a.focus;
         if(a.focus==='hail-of-thorns')p.partyRisk=burstTargets(b,t).some(u=>!enemy(u));
       }
       const range=id==='transfer-mark'?90:id==='eldritch-blast'&&a.profile.features.includes('eldritch-spear')?300:
         P?.range(a,id)??R?.range(a,id)??classCombat?.range(a,id)??(spell?parseInt(spell.range,10)||5:ranged(w)?ranges[w.id][1]:w?.reach??5);
       if(d>range)return no('Move within '+range+' ft.');
       if(spell?.mode){
         if(id==='acid-splash'&&p.affected.length&&M.distance(t,b.units[p.affected[0]])>5)
           return no('Choose opponents within 5 ft of each other.');
         const reason=casting43.target(M,b,a,t,id,line,x.pull,x.element);
         if(reason)return no(reason);
       }
       const refused=P?.target(b,a,id,t,p)||R?.target(b,a,id,t,p)||classCombat?.target(b,a,id,t,p);
       if(refused)return no(refused);
       if(id==='tides-of-chaos'&&advantage(b,a,t,w))
         return no('Already have advantage. Use the regular attack to keep Tides of Chaos.');
       if(a.cls==='rogue'&&strikeAction(id)){
         const extra=sneakDice(b,a,t,w),plain=id.startsWith('plain-');
         if(plain&&!extra)return no('Use the regular attack.');
         if(!plain&&extra)p.sneak=extra;
       }
       if((id==='haymaker'||id==='kit-haymaker')&&disadvantage(b,a,t,null))return no('Cannot start Haymaker with disadvantage.');
       if(id==='floor'&&a.follow!==tid)return no('Choose the same opponent.');
       if(['clinch','grapple'].includes(id)&&t.grabbedBy)return no('Already grappled.');
       if(['shove','trip'].includes(id)&&t.prone)return no('Already prone.');
       if(id==='push'||id==='drive'){
         const plan=displacement(b,a,t);
         if(!plan)return no('No open landing behind that opponent.');
         p.landing=plan.to;p.drop=plan.fall;
       }
       if((id==='scrape-acid'||id==='scrape-foe')&&(!t.brew||d>5))return no('Choose a coated creature within reach.');
       if(id==='stabilize'&&!dying(t))return no('Choose a dying companion.');
       if(id==='potion'&&t.hp>=t.maxHp)return no('Already at full HP.');
       if(id==='fly'&&!t.hp)return no('Choose a conscious ally.');
       p.affected.push(tid);
       let edge='';
       if(w){
         const adv=!!x.zephyr||!!item.advantage||a.tidesPlan==='attack'||!!advantage(b,a,t,w),dis=!!disadvantage(b,a,t,null,w);
         if(adv!==dis)edge=adv?' · Advantage':' · Disadvantage';
         if(classCombat?.rageBonus(a,w))edge+=' · Rage +2 damage';
         if(classCombat?.sacred(a,w))edge+=' · Sacred Weapon +'+classCombat.sacred(a,w)+' to hit';
         if(classCombat?.slayer(a,t))edge+=' · Colossus Slayer +1d8 on hit';
         if(classCombat?.assassinate(a,t))edge+=' · Assassinate critical on hit';
       }
       labels.push(t.name+(line.cover&&mode!=='ally'&&id!=='magic-missile'&&!casting43?.noCover(id)?' · Cover +'+line.cover:'')+edge);
     }
     if(!pair&&!item.four)while(p.affected.length<count)p.affected.push(list.at(-1));
     if(a.cardChoice?.poker==='two-pair'&&spell){
       if(new Set(list).size!==1)return no('Choose a single target for both spells.');
       const q=a.cardChoice,second=SpellPractice.get(q.secondSpell,a.profile);
       const checkBoard={...b,units:{...b.units,[a.id]:{...a,cardChoice:{card:q.second}}}};
       const other={action:q.secondSpell,slot:second.level?TarocchiDeck44.slot(q.second,a.profile.level):0,
         ...(['magic-missile','scorching-ray'].includes(q.secondSpell)?{targets:[list[0]]}:{target:list[0]})};
       const next=preview(checkBoard,other);
       if(next.reason)return no('Second spell · '+next.reason);
       p.pair={aim:other,affected:next.affected};
     }
     p.text=item.label+' → '+labels.join(', ')+(!pair&&!item.four&&count>list.length?' (remaining '+(count-list.length)+' here)':'');
   }
   if(id==='ice-knife'){
     // Keep the attack target first. Conjuration does not grant Sculpt Spells.
     for(const key of b.order){
       const u=b.units[key];
       if(!u||u.dead||key===x.target||!casting43.areaCell(M,b,a,x,u))continue;
       p.affected.push(key);
       if(!enemy(u))p.risk=true;
     }
     p.text+=' · Hit or miss, 5 ft burst'+(p.risk?' · Party at risk!':'');
   }
   if(id==='hex'||id==='transfer-mark'&&a.focus==='hex')p.text+=' · Disadvantage on '+(x.ability??(id==='hex'?'str':a.hexAbility)).toUpperCase()+' checks';
   if(id==='lightning-lure'){
     const d=M.distance(a,b.units[x.target])-x.pull;
     p.lureDetail=' · STR DC '+(8+casting43.attackMod(a,id))+' negates · '+(x.pull?'Pull '+x.pull+' ft':'No pull')+
       (d<=5?' · 1d8 lightning':' · Movement only');
     p.text+=p.lureDetail;
   }
   if(id==='thorn-whip'&&x.pull)p.text+=' · Pull '+x.pull+' ft';
   if(id==='chromatic-orb')p.text+=' · '+x.element+' damage';
   if(x.zephyr&&!p.zephyrChoice)return no('Choose a weapon attack.');
   if(x.zephyr)p.text+=' · Zephyr Strike · +1d8 force on hit · +30 ft speed this turn';
   if(id==='tides-attack'||id==='tides-save')p.text+=' · Advantage · 1 use on roll · This fight only';
   if(id==='sanctuary')p.text+=' · Bonus action · Level '+x.slot+' slot · WIS DC '+a.profile.dc+' · 1 minute · No area protection';
   if(casting43?.has(a,'sanctuary')&&(strikeAction(id)||spell&&p.affected.some(k=>enemy(b.units[k])&&visible(b,k))))
     p.text+=' · Ends Sanctuary';
   const replaced=replacedFocus(a,id);
   if(replaced)p.text+=' · Ends '+replaced;
   if(p.sneak)p.text+=' · Sneak Attack +'+p.sneak+'d6 on hit';
   classCombat?.describe(b,a,id,p);
   if(item.reroll)p.text+=' · Reroll each damage die of 1 or 2 once';
   if(item.offhand||item.draw)p.text+=' · '+item.price;
   if(carriedAttack(id)){
     p.text+=(a.held?'':' · Draw with free interaction')+' · '+(a.extra?'Extra attack':'Attack')+
        (a.haymaker||id==='kit-haymaker'?' · Disadvantage, maximum die':'')+' · Nonmagical';
   }
   if(p.landing){
     const {q,r}=p.landing;
     p.text+=(M.neighbors?' · Column '+(q+1)+', row '+(r+1):' · Hex '+q+', '+r)+
       (p.drop>=10?' · Drop '+p.drop+' ft · '+Math.min(20,Math.floor(p.drop/10))+'d6 and prone':'');
   }
   const reason=F?.target(b,a,x,p);
   if(reason)return no(reason);
   return p;
 }
 function comfort(b,u){
   const active=[b.units.hero?.fieldFocus,b.units.ally?.fieldFocus,b.waitingAid]
     .some(f=>f?.id==='comforting-aura'&&f.expires>b.round&&f.targets.includes(u.id));
   if(!active)return 0;
   const n=roll(b,u,'comforting-aura',4);
   log(b,u.name+' · Comforting Aura +'+n);
   return n;
 }
 const blessing=(b,u)=>casting43?.blessing(u,id=>roll(b,u,id,4))??0;
 function sliverPenalty(b,u){
   if(!u.sliver)return 0;
   delete u.sliver;
   const n=roll(b,u,'mind-sliver-penalty',4);
   log(b,u.name+' · Mind Sliver −'+n+' on save.');
   return n;
 }
 function testRoll(b,u,tag,mod,adv,dis,category='save'){
   const start=b.rolls.length;
   // Initiative and skill checks share the d20 routine. A carried
   // Resistance applies only to the first saving throw, after Lucky.
   const bonus=()=>category==='save'&&!['initiative','athletics','resist','medicine','death'].includes(tag)?
     fieldDie(b,u,'resistance')+comfort(b,u)-sliverPenalty(b,u):0;
   if(category==='save'&&(['dex','open-hand'].includes(tag)||tag==='breath-save'&&active(b)?.profile?.breath?.save==='dex')){
     if(u.ensnared||u.vines)dis=true;
     mod+=F?.dex(u)||0;adv||=F?.hasted(u);
   }
   if(u.barbs){
     delete u.barbs;adv=true;
     log(b,u.name+' · Silvery Barbs · '+tag);
   }
   if(u.blackjackReady&&u.cards?.blackjack&&tag!=='initiative'){
     u.cards=TarocchiDeck44.step(u.cards,ExpandedClasses44.profile(u.profile),{kind:'blackjack'}).state;
     delete u.blackjackReady;
     log(b,u.name+' · Blackjack · 20 + 1');
     report?.(b,{kind:'test',user:u.id,tag,nat:20,start,blackjack:true,category});
     return {nat:20,total:21+mod+bonus()};
   }
   if(category==='save'&&b.pokerSave?.includes(u.id)){dis=true;b.pokerSave=b.pokerSave.filter(id=>u.id!==id)}
   // Only active checks/saves and actual attack rolls reach this path.
   // Advantage never stacks. A reservation stays armed if redundant.
   if(u.tidesPlan===category&&u.hp&&!adv&&tag!=='initiative'){
     check(ancestry(u,'tides-of-chaos')&&u.resources['tides-of-chaos']===1);
     u.resources['tides-of-chaos']=0;
     delete u.tidesPlan;
     adv=true;
     log(b,u.name+' · Tides of Chaos · '+tag);
   }
   // 2014 Basic Rules, Advantage and Disadvantage. Lucky replaces only
   // one 1 per test, before choosing the higher/lower d20. Never recurse.
   const pair=!!adv!==!!dis;
   let first=roll(b,u,tag),other=pair?roll(b,u,tag):null;
   if((first===1||other===1)&&ancestry(u,'lucky')){
     const replacement=roll(b,u,'lucky');
     if(first===1)first=replacement;else other=replacement;
     log(b,u.name+' · Lucky · 1 → '+replacement);
   }
   if(['medicine','athletics','resist'].includes(tag))mod+=fate(u,'scroll',10);
   const nat=mysticLuck(u,!pair?first:adv?Math.max(first,other):Math.min(first,other));
   report?.(b,{kind:'test',user:u.id,tag,nat,start,category,mode:pair?(adv?'Advantage':'Disadvantage'):''});
   return {nat,total:nat+mod+bonus()};
 }
 function disadvantage(b,a,t,spell,w=primary(a),meleePower=false){
   if(a===b.units.guardian&&challenge(b)&&challenge(b)!==t)return true;
   if(a.solarBlind>b.round||a.vines||a.ensnared||P?.disadvantage(b,a,t,w)||classCombat?.afraid(b,a))return true;
   if(a.goaded&&a.goaded.caster!==t.id)return true;
   if(t.blurred&&a.cls!=='armor')return true;
   if(classCombat?.eagle(t)&&b.active===t.id&&enemy(a))return true;
   if(spell)w=null;
   const threatened=(spell&&!meleePower&&!casting43?.melee(spell)||ranged(w))&&hostiles(b).some(u=>M.distance(u,a)<=5&&M.sight(b,u,a).visible);
   const gear=w&&(w.heavy&&a.profile.size==='Small'||ranged(w)&&M.distance(a,t)>ranges[w.id][0]||
     w.id==='lance'&&M.distance(a,t)<=5);
   return !!(a.mocked||a.poisoned||!spell&&a.frostbitten)||a.haymaker||a.fatigue>=3||a.prone||t.prone&&M.distance(a,t)>5||t.dodge&&(!a.invisible||a.outlined)||threatened||gear||t.invisible&&!t.outlined&&a.cls!=='armor';
 }
 function advantage(b,a,t,w=primary(a)){
   if(a.barbs||t.vines||t.ensnared||casting43?.studied(b,a,t))return true;
   if(H?.advantage(b,a,t)||R?.advantage(b,a,t,w)||P?.advantage(b,a,t,w)||classCombat?.advantage(b,a,t,w))return true;
   const pack=a.cls==='wolf'&&hostiles(b).some(w=>w.id!==a.id&&M.distance(w,t)<=5);
   return t.solarBlind>b.round||!!t.guided||t.outlined&&M.sight(b,a,t).visible||a.invisible&&!a.outlined&&t.cls!=='armor'||pack||t.prone&&M.distance(a,t)<=5||!t.hp;
 }
 function sneakDice(b,a,t,w=primary(a)){
   if(a.cls!=='rogue'||!canSneak(a,w)||a.sneakUsed||!a.hp||!t.hp||!enemy(t))return 0;
   // The 2014 rules cancel advantage and disadvantage before checking
   // whether a second, conscious enemy of the target is within five feet.
   const adv=!!advantage(b,a,t,w),dis=!!disadvantage(b,a,t,null,w);
   return CreatorCombat43.stance.sneak(a,t,w,adv,dis,
     ()=>H?.near(b,t)||party(b).some(u=>u.id!==a.id&&u.hp&&M.distance(u,t)<=5));
 }
 function attack(b,a,t,spell=null,w=primary(a),guarded=false,hold=false,wind=false,meleePower=false){
   casting43?.endSanctuary(b,a,log);
   if(enemy(t))classCombat?.attempt(a);
   if(spell)w=null;
   const line=M.sight(b,a,t),adv=wind||advantage(b,a,t,w);
   const dis=guarded||disadvantage(b,a,t,spell,w,meleePower);
   const mod=meleePower?a.profile.mystic.attack:spell?casting43?.attackMod(a,spell)??a.profile.spellAttack:w?.bonus??a.profile.attack;
   const hit=testRoll(b,a,spell||'attack',mod,adv,dis,'attack');
   H?.consume(b,a,t);R?.consume(b,a,t);delete a.mocked;delete t.guided;
   if(!spell)delete a.frostbitten;
   if(casting43?.studied(b,a,t))breakFocus(b,a);
   hit.total+=classCombat?.attackBonus(b,a,t,w)??0;
   hit.total+=fate(a,'warrior',5);
   hit.total+=blessing(b,a);
   if(wind)hit.zephyr=true;
   return hold?hit:finishAttack(b,a,t,hit,spell,line);
 }
 function finishAttack(b,a,t,hit,spell=null,line=M.sight(b,a,t)){
   const natural=hit.nat>=(spell?20:a.profile.crit??20)+fate(a,'slayer',-3),defense=ac(t)+line.cover;
   const success=natural||hit.nat!==1&&hit.total>=defense;
   const crit=natural||!!(success&&classCombat?.assassinate(a,t));
   if(spell)report?.(b,{kind:'attack',source:a.id,target:t.id,spell,nat:hit.nat,total:hit.total,success,crit});
   log(b,a.name+' → '+t.name+' · '+hit.total+' vs '+defense+(success?' hit':' miss'));
   if(spell)witness(b,a,t,spell,success?'hit':'miss','attack');
   reveal(b,a);
   return {...hit,crit,success,defense};
 }
 function receive(b,w,t,n,crit){
   if(t.deep)n=Math.floor(n/2);
   const before=t.hp;
   hurt(b,t,n,crit);
   if(w.cls==='wolf'&&t.hp){
     if(testRoll.oracle?.(b,t,'Knockdown',13))return bloodied(b,t,w,before);
     const save=testRoll(b,t,'knockdown',t.profile.strSave,false,t.fatigue>=3).total;
     if(save<13)t.prone=true;
     log(b,t.name+' · STR '+save+' vs 13'+(save<13?' · Prone':''));
   }
   bloodied(b,t,w,before);
 }
 function bloodied(b,t,w,before,source){
   if(source&&legacyHazards.has(b))return false;
   if(P?.bloodied(t,before)){
     if(source)b.continuation={stage:'recover',source};
     b.pending={kind:'pug-bloodied',actorId:t.id,target:w.id,before,
       text:'Bloodied but Unbowed · Reaction · Refill Moxie and gain temporary HP?'};
     return true;
   }
   if(pug(t)&&t.hp&&before>t.hp&&t.hp*2<=t.maxHp&&t.reaction&&t.bloodied){
     if(source)b.continuation={stage:'recover',source};
     b.pending={kind:'bloodied',actorId:t.id,target:w.id,
       text:'Bloodied but Unbowed · Restore Moxie and gain '+(t.profile.level+t.profile.mods.con)+' temporary HP?'};
     return true;
   }
   return false;
 }
 const resisted=(u,n,type)=>u.profile.resistances?.includes(type)||P?.resists(u,type)||psi?.resists(u,type)?Math.floor(n/2):classCombat?.resist(u,n,type)??n;
 function enemyDamage(b,w,t,hit,decision=null,skipPoker=false){
   let incoming=decision?.amount;
   const lands=hit.success&&(hit.crit||hit.total>=ac(t));
   if(lands&&!decision){
     if(!skipPoker&&F?.offer(b,w,t,hit))return;
     if(t.cards)cards?.hit(b,t,w);
     if(w.hp&&(t.pugilist||t.profile.features?.includes('uncanny-dodge'))){
       const slam=w.cls==='armor',amount=dice(b,w,slam?'slam':'bite',(slam?1:2)*(hit.crit?2:1),6)+(slam?2:3);
       const dodge=R?.canDodge(t,M.sight(b,t,w).visible,true);
       const counter=P?.counter(b,t,amount,true).eligible;
       if(dodge||counter){
         b.pending={kind:dodge?'uncanny-dodge':'pug-counter',actorId:t.id,target:w.id,amount,hit,
           text:(dodge?'Uncanny Dodge · Halve ':'Cross Counter · 2 Moxie · Reduce ')+amount+' damage? · Reaction'};
         return;
       }
       incoming=amount;
     }
   }
   report?.(b,{kind:'attack',source:w.id,target:t.id,name:w.cls==='armor'?'Slam':'Bite',
     nat:hit.nat,total:hit.total,success:lands,crit:hit.crit});
   const weapon=(n,type)=>{
     const net=t.warded?Math.floor(n/2):resisted(t,n,type);
     report?.(b,{kind:'amount',target:t.id,type,raw:n,net});
     return net;
   };
   const previous=t.hp;
   function meleeDamage(n){
     const frost=casting43?.has(t,'armor-of-agathys');
     hurt(b,t,n,hit.crit);
     if(frost){
       log(b,t.name+' · Armor of Agathys');
       witness(b,t,w,'armor-of-agathys','hit','retaliate');
       hurt(b,w,resisted(w,frost.slot*5,'cold'),false,t);
     }
     if(w.hp&&n>0&&!bloodied(b,t,w,previous))offerRebuke(b,t,w);
   }
   if(pug(t)&&hit.success){
     const slam=w.cls==='armor',amount=dice(b,w,slam?'slam':'bite',(slam?1:2)*(hit.crit?2:1),6)+(slam?2:3);
     if(t.hp&&t.reaction&&t.moxie>=t.profile.counterCost){
       b.pending={kind:'counter',actorId:t.id,target:w.id,amount,hit,
         text:'Cross Counter · Spend 2 Moxie to reduce '+amount+' damage? A full block allows a counterstrike.'};
     }else receive(b,w,t,amount,hit.crit);
     return;
   }
   if(w.cls==='armor'){
     if(hit.success&&(hit.crit||hit.total>=ac(t))){
       meleeDamage(weapon(incoming??(dice(b,w,'slam',hit.crit?2:1,6)+2),'bludgeoning'));
       if(w.hp)classCombat?.offerWrath(b,w,t);
     }
     else log(b,t.name+' avoids the slam.');
     return;
   }
   if(!hit.success||!hit.crit&&hit.total<ac(t)){log(b,t.name+' avoids the bite.');return}
   meleeDamage(weapon(incoming??(dice(b,w,'bite',hit.crit?4:2,6)+3),'piercing'));
   if(!t.hp)return;
   if(testRoll.oracle?.(b,t,'Knockdown',13)){
     if(w.hp)classCombat?.offerWrath(b,w,t);
     return;
   }
   const save=testRoll(b,t,'knockdown',t.profile.strSave,classCombat?.raging(t),false).total+blessing(b,t);
   if(save<13)t.prone=true;
   log(b,t.name+' · STR '+save+' vs 13'+(save<13?' · Prone':''));
   if(w.hp)classCombat?.offerWrath(b,w,t);
 }
 // Protection is decided before the attack roll. An accepted or declined
 // prompt continues the same attack and may still lead to a Shield prompt.
 function protector(b,w,t){
   return party(b).find(u=>u!==t&&u.hp&&u.reaction&&u.profile.creator===2&&
     u.profile.style==='protection'&&shieldOn(u)&&M.distance(u,t)<=5&&M.sight(b,u,w).visible);
 }
 // PHB (2014) p. 273. One save per attempted target. Never redirect a
 // reaction away from the mover, take extra movement or loop between two
 // protected allies. https://rpg.stackexchange.com/questions/101776/
 function hostileTarget(b,w,first,others,kind){
   if(!casting43?.has(first,'sanctuary'))return first;
   for(const u of [first,...others.filter(u=>u!==first)]){
     const passes=casting43.permitsTarget(b,w,u,testRoll,blessing,log);
     if(observeMagic&&casting43.has(u,'sanctuary'))
       witness(b,u,u,'sanctuary',passes?'cast':'block','save');
     if(!passes)continue;
     if(u!==first)log(b,w.name+' redirects '+kind+' to '+u.name+'.');
     return u;
   }
   log(b,w.name+' loses '+kind+'.');
 }
 function enemyAttack(b,w,t,guarded=null,flared=false){
   if(H?.incoming(b,w,t))return;
   // The saving throw precedes Protection, Warding Flare and Shield.
   // A resumed reaction keeps its selected target and completed save.
   if(guarded===null&&casting43?.has(t,'sanctuary')){
     const c=b.continuation;
     const others=c.stage==='walk'?[]:party(b).filter(u=>u.hp&&M.distance(w,u)===5&&
       M.sight(b,w,u).visible&&!classCombat?.charmed(w,u));
     t=hostileTarget(b,w,t,others,'the attack');
     if(!t)return;
     if(c.stage==='end')c.target=t.id;
   }
   const r=guarded===null&&protector(b,w,t);
   if(r){
     b.pending={kind:'protection',actorId:r.id,target:w.id,protectedId:t.id,
       text:r.name+' · Use Protection for '+t.name+'? Reaction · Disadvantage on this attack.'};
     return;
   }
   if(!guarded&&!flared&&classCombat?.offerFlare(b,w,t))return;
   const hit=attack(b,w,t,null,null,guarded===true);
   const offer=barbsOffer(b,t,w,hit);
   if(offer){b.pending=offer;return}
   afterBarbs(b,w,t,hit);
 }
 // SCC 38. Suspend a successful visible sentinel slam before damage
 // or Shield. The defender has first refusal. Never stack two rerolls.
 function barbsSlot(b,u,w){
   if(!floorSpellBoard(b)||w!==b.units.guardian||w.id!==b.active||b.continuation?.stage!=='end'||
      !u.hp||!u.reaction||u.cards||u.profile.creator!==2||u.profile.level>5||
      !['wizard','bard','sorcerer'].includes(u.cls)||!M.sight(b,u,w).visible||
      M.distance(u,w)>60)return 0;
   const slot=spellSlot(b,u,barbs);
   if(!slot||slot>3||((u.profile.level>3||slot>2)&&M.currentReactions?.()===false))return 0;
   return slot;
 }
 function redirects(b,u){
   return [b.units.hero,b.units.ally].filter(v=>v?.hp&&!v.cards&&!v.barbs&&v.profile.creator===2&&
     v.cls!=='mystic'&&v.profile.level<=5&&(v.profile.level<=3||M.currentReactions?.()!==false)&&
     (v===u||(!v.invisible||v.outlined)&&M.distance(u,v)<=60&&M.sight(b,u,v).visible)).map(v=>v.id);
 }
 function barbsOffer(b,t,w,hit){
   if(!hit.success||!floorSpellBoard(b)||!t?.hp||t.cards||t.profile.creator!==2||
      M.distance(t,w)!==5||M.sight(b,w,t).cover||!M.sight(b,w,t).visible)return;
   let u=t,slot=barbsSlot(b,u,w);
   if(!slot){
     // No second responder window when the defender can use Shield.
     if(spellSlot(b,t,'shield')||t.invisible&&!t.outlined||b.continuation?.target!==t.id)return;
     u=party(b).find(v=>v!==t&&barbsSlot(b,v,w)&&M.sight(b,v,t).visible);
     if(!u)return;
     slot=barbsSlot(b,u,w);
   }
   return {kind:barbs,actorId:u.id,defender:t.id,target:w.id,slot,hit,choices:redirects(b,u),
     text:'Silvery Barbs · Reroll '+(u===t?'your':'ally’s')+' incoming slam '+hit.total+' · Keep lower · Reaction · Slot '+slot};
 }
 function answerBarbs(b,x){
   const p=b.pending,u=b.units[p.actorId],w=b.units[p.target],t=b.units[p.defender],hit=p.hit;
   check(x.kind==='react'&&typeof x.accept==='boolean'&&
     Object.keys(x).every(k=>['kind','accept','recipient'].includes(k))&&
     (!Object.hasOwn(x,'recipient')||x.accept&&p.choices.includes(x.recipient)));
   check(p.slot&&Characters.creator2.sameRecord(p,barbsOffer(b,t,w,hit)));
   b.pending=null;
   if(!x.accept)afterBarbs(b,w,t,hit,true);
   else{
     u.reaction=false;
     casting43.endSanctuary(b,u,log);
     interrupt(b,u,barbs,p.slot);
     const result=roll(b,w,barbs),nat=Math.min(result,hit.nat);
     const total=hit.total-hit.nat+nat,crit=nat===20;
     const success=crit||nat!==1&&total>=hit.defense;
     log(b,'Slam · Reroll '+result+' · Kept '+nat+' · '+total+(success?' hits.':' misses.'));
     if(x.recipient){
       const v=b.units[x.recipient];
       v.barbs={by:u.id,slot:p.slot,until:b.round+10,command:b.sequence};
       log(b,v.name+' · Advantage on next attack, check or save for 1 min.');
     }
     enemyDamage(b,w,t,{...hit,nat,total,crit,success});
   }
   if(!b.pending)resume(b);
 }
 function afterBarbs(b,w,t,hit,passed=false){
   const slot=spellSlot(b,t,'shield');
   if(hit.success&&t.reaction&&t.profile.prepared.includes('shield')&&!castingBlock(b,t,'shield')&&slot&&!(t.id===b.active&&t.bonusCast)){
     b.pending={kind:'shield',actorId:t.id,target:w.id,slot,hit,...(passed?{afterBarbs:true}:{}),
       text:t.name+' · '+w.name+' rolled '+hit.total+'. Cast Shield with '+funding(t,'shield',slot)+'? '+
       (!hit.crit&&hit.total<hit.defense+5?w.cls==='armor'?'This blocks the slam.':'This blocks the bite.':'This hit will still land.')};
   }else enemyDamage(b,w,t,hit);
 }
 function strike(b,a,t,carried=false,plain=false,w=primary(a),reroll=false,off=false,follow=false,wind=false){
   // Evaluate before attack() drops invisibility. The command cannot
   // prescribe extra dice, and a miss never spends the use.
   if(psi&&w&&a.cls==='mystic')w=psi.trained(b,a,w,off,follow);
   const sneak=plain?0:sneakDice(b,a,t,w);
   if(wind)spendZephyr(b,a);
   if(w?.ammo)spendAmmo(a,w.ammo);
   if(w&&a.id===b.active&&!off&&!follow){classCombat?.attacked(a,w);P?.attacked(a,w)}
   if(w&&a.id===b.active&&!off&&!follow&&classCombat?.eligible(a,w)){
     const hit=attack(b,a,t,null,w,false,true,wind);
     return classCombat.choose(b,a,t,w,hit,sneak,reroll);
   }
   return finishStrike(b,a,t,attack(b,a,t,null,w,false,false,wind),w,sneak,reroll,off,carried);
 }
 // PHB 249, 282. A miss or the other attack type retains the charge.
 const armed=(a,w)=>a.focusTarget===a.id&&(
   a.focus==='ensnaring-strike'?ranged(w)||w?.kind==='melee':
   a.focus==='hail-of-thorns'?ranged(w):['searing-smite','thunderous-smite'].includes(a.focus)&&w?.kind==='melee');
 // PHB 224 and XGE 171. This reader has a single possible opponent.
 // Only offer the duel when every possible walk stays within its radius.
 const duel='compelled-duel',zephyr='zephyr-strike';
 const challenge=b=>party(b).find(u=>u.focus===duel);
 const footwork=id=>id===duel||id===zephyr;
 function tacticalFootwork(b,u,id){
   if(!floorSpellBoard(b)||!u.hp||u.cards||u.profile.creator!==2||
      u.profile.level<2||u.profile.level>5||u.cls!==(id===duel?'paladin':'ranger')||
      !u.profile.prepared.includes(id)||hostiles(b).length!==1)return false;
   if(id===zephyr)return true;
   return !party(b).some(v=>v.pugilist?.hound)&&M.cells.every(p=>p.block||
     M.cells.every(q=>q.block||M.distance(p,q)<=30));
 }
 function castFootwork(b,a,id,t){
   breakFocus(b,a);
   if(id===duel){
     check(t===b.units.guardian&&t.hp&&M.distance(a,t)<=30&&M.sight(b,a,t).visible&&!challenge(b));
     if(riderSave(b,a,t,'wis',a)){
       log(b,t.name+' resists the challenge.');return;
     }
     log(b,t.name+' has disadvantage against anyone but '+a.name+'.');
   }
   a.focus=id;a.focusTarget=id===zephyr?a.id:t.id;a.expires=b.round+10;
 }
 function upsetDuel(b,a,t){
   if(!a||a===t||t!==b.units.guardian||enemy(a))return;
   const owner=challenge(b);
   if(owner&&a!==owner){
     log(b,a.name+' intervenes in the duel.');
     breakFocus(b,owner);
   }
 }
 function zephyrReady(a,id){
   return a.focus===zephyr&&!a.zephyrUsed&&strikeAction(id);
 }
 function spendZephyr(b,a){
   check(b.active===a.id&&a.focus===zephyr&&!a.zephyrUsed);
   const before=speed(a);
   a.zephyrUsed=true;a.zephyrBoost=true;
   a.move+=speed(a)-before;
   log(b,a.name+' uses Zephyr Strike · +30 ft speed this turn.');
 }
 // IDRotF 318 and TCE 115. The measured sentinel scene contains no
 // exposed water. Do not infer liquid or line geometry on other maps.
 const sprayCaster=(b,u,id)=>floorSpellBoard(b)&&!b.loot&&!u.cards&&u.profile.creator===2&&
   u.profile.level<=5&&(u.cls==='wizard'||id===brew&&u.cls==='sorcerer')&&
   u.profile.prepared.includes(id)&&!party(b).some(t=>t.pugilist?.hound);
 function castBrew(b,a,targets,slot){
   check([1,2,3].includes(slot));
   breakFocus(b,a);reveal(b,a);
   for(const t of targets){
     if(riderSave(b,a,t,'dex',a))continue;
     t.brew={by:a.id,slot};
     log(b,t.name+' · Coated in acid.');
   }
   if(targets.some(t=>t.brew)){
     a.focus=brew;a.focusTarget=a.id;a.expires=b.round+duration[brew];
   }
 }
 function releaseBrew(b){
   for(const u of party(b))if(u.focus===brew&&!values(b).some(t=>t.brew?.by===u.id))breakFocus(b,u);
 }
 function acidStart(b,u){
   const {by,slot}=u.brew,a=b.units[by];
   check(a.focus===brew);
   const n=dice(b,a,brew,2*slot,4),amount=resisted(u,n,'acid');
   log(b,u.name+' · Acid at turn start.');
   hurt(b,u,amount===n?elemental(b,u,n,'acid'):amount,false,a);
 }
 function scrape(b,a,t){
   check(a.action&&t?.brew&&M.distance(a,t)<=5&&M.sight(b,a,t).clear);
   a.action=false;delete t.brew;
   log(b,a.name+' removes the acid from '+t.name+'.');
   releaseBrew(b);
 }
 function validateBrew(b){
   for(const t of values(b)){
     if(t.focus===brew)check(t.focusTarget===t.id&&sprayCaster(b,t,brew)&&
       !Object.hasOwn(t,'focusSecond')&&!Object.hasOwn(t,'focusSeconds')&&values(b).some(v=>v.brew?.by===t.id));
     if(!Object.hasOwn(t,'brew'))continue;
     const a=b.units[t.brew?.by],slot=t.brew?.slot;
     check(a?.focus===brew&&a!==t&&!t.dead&&[1,2,3].includes(slot)&&
       a.slots[slot-1]<a.profile.maxSlots[slot-1]&&Object.keys(t.brew).length===2&&
       values(b).every(v=>v.brew?.by!==a.id||v.brew.slot===slot));
   }
 }
 // PHB 2014 pp. 238 and 246. The board and placement display use the
 // same clipped ground cells. Neither an occupant nor a wall is a target.
 const groundSpell=id=>id==='grease'||id==='entangle';
 const groundKey=p=>p.q+','+p.r;
 const covers=(row,p)=>!p.fly&&row.cells.includes(groundKey(p));
 const surface=(b,id)=>(b.ground||[]).find(r=>r.id===id);
 const floorSpellBoard=b=>M.tileName==='square'&&M.measurement&&(M.connected===true||M.columns===4&&M.rows===3)&&
   b.units.guardian?.cls==='armor'&&!b.units.guardian.profile.missile;
 function footprint(b,x){
   return M.cells.filter(t=>!t.block&&casting43.areaCell(M,b,null,x,t)).map(groundKey);
 }
 function placeGround(b,a,x,p){
   const id=x.action,cells=footprint(b,x);
   if(!cells.length||!cells.includes(groundKey(x.cell)))return 'Choose measured ground.';
   if((b.ground||[]).some(r=>r.id===id&&!(id==='entangle'&&r.by===a.id)&&
       (id==='entangle'||r.cells.some(key=>cells.includes(key)))))
     return 'Avoid another patch of the same spell.';
   const row={id,by:a.id,slot:x.slot,dc:a.profile.dc,anchor:pos(x.cell),cells,expires:b.round+10};
   p.surface=row;
   p.affected=b.order.filter(k=>!b.units[k].dead&&covers(row,b.units[k]));
   p.risk=p.affected.some(k=>!enemy(b.units[k]));
   p.text=id==='grease'?'Grease · 10 ft square · DEX or prone':'Entangle · 20 ft square · STR or restrained';
   p.text+=' · Difficult ground'+(p.risk?' · Party at risk!':'');
 }
 function removeSurface(b,r){
   const keep=b.ground.filter(x=>x!==r);
   if(keep.length)b.ground=keep;else delete b.ground;
 }
 function releaseVines(b,u){
   const {left}=u.vines;
   delete u.vines;
   if(u.id===b.active)u.move=speed(u)?Math.max(0,left??speed(u)):0;
 }
 function clearVines(b,a){
   const r=surface(b,'entangle');
   check(r&&r.by===a.id);
   for(const u of values(b))if(u.vines)releaseVines(b,u);
   removeSurface(b,r);
 }
 function escapeVines(b,u){
   const r=surface(b,'entangle');
   check(u.action&&u.vines?.by===r.by);
   u.action=false;
   const mod=u.profile.mods?.str??u.profile.strCheck??u.profile.strSave;
   const dis=!!u.fatigue||!!u.poisoned||casting43.hinder(b,u,'str')||!!classCombat?.afraid(b,u);
   const n=testRoll(b,u,'escape-vines',mod,!!u.rageUntil,dis,'check').total+fieldDie(b,u,'guidance');
   log(b,u.name+' · STR check '+n+' vs '+r.dc);
   if(n>=r.dc)releaseVines(b,u);
 }
 function groundSave(b,u,r){
   if(u.dead||u.fly)return;
   const oil=r.id==='grease',stat=oil?'dex':'str';
   const adv=oil?!!u.dodge||!!u.profile.features?.includes('danger-sense')&&M.sight(b,u,r.anchor).visible:!!u.rageUntil;
   if(u.hp){
     if(testRoll.oracle?.(b,u,stat.toUpperCase(),r.dc))return;
     const mod=casting43.saveModifier(u,stat,M.armorIntSave);
     check(Number.isFinite(mod));
     const n=testRoll(b,u,stat,mod,adv,u.fatigue>=3).total+blessing(b,u);
     report?.(b,{kind:'save',target:u.id,total:n,dc:r.dc,stat,spell:r.id,source:r.by});
     log(b,u.name+' · '+stat.toUpperCase()+' '+n+' vs '+r.dc);
     if(n>=r.dc)return;
   }
   if(oil){
     u.prone=true;
     if(enemy(u))u.slipped=true;
   }
   else{
     u.vines={by:r.by,...(b.active===u.id?{left:u.move}:{})};
     u.dodge=false;u.move=0;
   }
   log(b,u.name+(oil?' falls prone.':' is restrained.'));
 }
 function castGround(b,a,p){
   const r=p.surface;
   if(r.id==='entangle'){
     breakFocus(b,a);
     a.focus=r.id;a.focusTarget=a.id;a.expires=r.expires;
   }
   (b.ground??=[]).push(r);
   for(const k of p.affected)groundSave(b,b.units[k],r);
 }
 // Observe real steps only. Re-entering after leaving is a new event.
 // Forced moves use their own intermediate steps. A teleport has no path.
 const lastGround=new WeakMap();
 function groundPositions(b){
   if(surface(b,'grease'))lastGround.set(b,Object.fromEntries(values(b).map(u=>[u.id,pos(u)])));
 }
 function groundStep(b){
   const seen=lastGround.get(b);
   if(!seen)return;
   for(const k of b.order){
     const u=b.units[k],from=seen[k];
     if(from.q===u.q&&from.r===u.r)continue;
     for(const r of b.ground||[])if(r.id==='grease'&&covers(r,u)&&!covers(r,from))groundSave(b,u,r);
     seen[k]=pos(u);
   }
 }
 function endGround(b){
   groundStep(b);
   const u=active(b);
   for(const r of b.ground||[])if(r.id==='grease'&&covers(r,u))groundSave(b,u,r);
 }
 function expireGround(b,u){
   for(const r of b.ground||[])if(r.expires<=b.round&&(r.by===u.id||!b.units[r.by]||b.units[r.by].dead||b.units[r.by].stable)){
     if(r.id==='entangle')breakFocus(b,b.units[r.by]);else removeSurface(b,r);
   }
 }
 function validateGround(b){
   const visited=new Set();
   if(b.ground)check(floorSpellBoard(b)&&Array.isArray(b.ground)&&b.ground.length>0&&b.ground.length<=13);
   for(const r of b.ground||[]){
     const a=b.units[r.by],x={action:r.id,cell:r.anchor};
     check(groundSpell(r.id)&&['hero','ally'].includes(r.by)&&M.cell(b,r.anchor)&&!M.cell(b,r.anchor).block&&
       Number.isSafeInteger(r.dc)&&r.dc>=8&&r.dc<=22&&Number.isSafeInteger(r.expires)&&r.expires>=b.round&&r.expires<=b.round+10&&
       eq(r.cells,footprint(b,x))&&r.cells.length);
     check([1,2,3].includes(r.slot));
     if(r.partial===undefined){
       check(a?.cls===(r.id==='grease'?'wizard':'druid')&&a.profile.prepared.includes(r.id)&&
         a.profile.dc===r.dc&&a.slots[r.slot-1]<a.profile.maxSlots[r.slot-1]);
     }else check(r.id==='grease'&&Number.isInteger(r.partial)&&r.partial>=0&&r.partial<6);
     if(r.id==='entangle')check(a?.focus===r.id&&a.focusTarget===a.id&&a.expires===r.expires&&a.profile.dc===r.dc&&r===surface(b,r.id));
     for(const key of r.cells){
       check(!visited.has(r.id+key));visited.add(r.id+key);
     }
   }
   for(const u of values(b)){
     if(u.focus==='entangle')check(surface(b,'entangle')?.by===u.id);
     if(u.slipped!==undefined)check(enemy(u)&&u.prone&&u.slipped===true);
     if(u.vines)check(surface(b,'entangle')?.by===u.vines.by&&u.vines.by&&
       (u.vines.left===undefined||Number.isSafeInteger(u.vines.left)&&u.vines.left>=0&&u.vines.left<=900));
   }
 }
 const burstTargets=(b,t)=>values(b).filter(u=>!u.dead&&M.distance(t,u)<=5&&(u===t||M.sight(b,t,u).clear));
 function riderSave(b,a,u,stat,origin){
   if(!u.hp)return false;
   const dex=stat==='dex',dc=a.profile.dc;
   const mod=casting43.saveModifier(u,stat,M.armorIntSave);
   const cover=dex&&origin!==u?M.sight(b,origin,u).cover:0;
   const adv=dex&&(u.dodge||u.profile.features?.includes('danger-sense'))&&M.sight(b,u,origin).visible;
   const tag=stat.toUpperCase();
   if(testRoll.oracle?.(b,u,tag,dc))return true;
   const total=testRoll(b,u,stat,mod+cover,adv,u.fatigue>=3).total+blessing(b,u);
   report?.(b,{kind:'save',target:u.id,total,dc,stat,spell:a.focus||b.castId,source:a.id});
   log(b,u.name+' · '+tag+' '+total+' vs '+dc);
   return total>=dc;
 }
 // 2014 PHB 237, 274. Keep the same owner and deadline when the charge
 // attaches. Only an unspent self charge may leave with the party.
 const riderOwner=(b,t,id)=>party(b).find(u=>u.focus===id&&u.focusTarget===t.id);
 function riderStart(b,t){
   for(const id of ['searing-smite','ensnaring-strike']){
     const a=riderOwner(b,t,id);
     if(!a||!t.hp)continue;
     const flame=id==='searing-smite';
     if(flame&&riderSave(b,a,t,'con',t)){breakFocus(b,a);continue}
     hurt(b,t,resisted(t,dice(b,a,id,1,6),flame?'fire':'piercing'),false,a);
   }
 }
 function removeRider(b,u,t,id){
   const a=riderOwner(b,t,id);
   check(a&&u.action);
   u.action=false;
   if(id==='ensnaring-strike'){
     // This is an ability check. No Bless, Bane, Resistance or Mind Sliver.
     const mod=u.profile.mods?.str??u.profile.strCheck??u.profile.strSave;
     const hindered=!!u.fatigue||!!u.poisoned||casting43.hinder(b,u,'str');
     const total=testRoll(b,u,'free-vines',mod,!!u.rageUntil,hindered,'check').total;
     log(b,u.name+' · STR check '+total+' vs '+a.profile.dc);
     if(total<a.profile.dc)return;
   }else log(b,u.name+' douses the flames.');
   breakFocus(b,a);
 }
 function discharge(b,a,t,id){
   if(lasting(id)){
     if(!t.hp||id==='ensnaring-strike'&&riderSave(b,a,t,'str',a)){breakFocus(b,a);return}
     a.focusTarget=t.id;t[effect[id]]=true;
     if(id==='ensnaring-strike')t.move=0;
     log(b,t.name+(id==='searing-smite'?' is burning.':' is restrained.'));
     return;
   }
   breakFocus(b,a);
   if(id==='thunderous-smite'){
     if(!M.cell(b,a)?.silence)log(b,'Thunderous Smite · Audible 300 ft.');
     if(t.hp&&!riderSave(b,a,t,'str',a)){
       casting43.push(M,b,a,t,falling,groundStep);
       if(t.hp)t.prone=true;
       releaseGrips(b);
     }
     return;
   }
   // The burst is a separate shared roll, even if the arrow felled its target.
   const targets=burstTargets(b,t);
   if(!targets.length)return;
   const n=dice(b,a,id,1,10);
   for(const u of targets){
     const damage=riderSave(b,a,u,'dex',t)?Math.floor(n/2):n;
     hurt(b,u,resisted(u,damage,'piercing'),false,a);
   }
 }
 function finishStrike(b,a,t,h,w,sneak,reroll,off=false,carried=false,smite=0){
   const p=a.profile;
   report?.(b,{kind:'attack',source:a.id,target:t.id,name:w?.name||p.weapon,
     ability:w?.ability,proficient:w?.proficient,nat:h.nat,total:h.total,success:h.success,crit:h.crit,
     spell:['booming-blade','green-flame-blade'].includes(b.castId)?b.castId:undefined});
   const maneuver=classCombat?.maneuverDamage(b,a,t,h)??0;
   if(h.success){
     const d=w||p;
     const savage=h.crit&&w?.kind==='melee'&&w.id!=='unarmed'&&d.dice>0&&p.features.includes('savage-attacks');
     const count=d.dice*(h.crit?2:1)+Number(!!savage);
     let amount=weaponDamage(b,a,d,count,reroll,off)+(classCombat?.rageBonus(a,w)??0)+maneuver;
     if(psi&&a.cls==='mystic'&&w?.kind==='melee')amount=psi.melee(b,a,w,h,amount);
     if(w)amount+=classCombat?.hunterDamage(b,a,t,h.crit)??0;
     if(sneak){
       const extra=CreatorCombat43.stance.riderDamage(a,'sneak-attack',sneak,h.crit,d=>roll(b,a,'sneak',d));
       amount+=extra;
       log(b,a.name+' · Sneak Attack +'+extra);
     }
     const baseDamage=amount;
     if(w&&!w.enchanted&&!p.magical&&!classCombat?.sacred(a,w)||a.cls==='rogue'||pug(a)&&(carried||!p.magical)){
       if(t.profile.immuneNonmagical)amount=0;
       else if(t.profile.resistNonmagical)amount=Math.floor(amount/2);
     }
     const radiant=a.divineFavor?dice(b,a,'divine-favor',h.crit?2:1,4):0;
     const marked=casting43?.markDice(b,a,t,h.crit,dice,true)??0;
     const fire=psi?.flame?.(b,a,t,w,h.crit)??0;
     const rider=armed(a,w)?a.focus:null;
     const thunder=rider==='thunderous-smite'&&!M.cell(b,t)?.silence?
       resisted(t,dice(b,a,rider,h.crit?4:2,6),'thunder'):0;
     const sear=rider==='searing-smite'?resisted(t,dice(b,a,rider,h.crit?2:1,6),'fire'):0;
     if(h.zephyr)check(a.zephyrBoost&&a.zephyrUsed&&a.focus===zephyr&&a.id===b.active);
     const force=h.zephyr?resisted(t,dice(b,a,zephyr,h.crit?2:1,8),'force'):0;
     const bladeType=b.castId==='booming-blade'?'thunder':b.castId==='green-flame-blade'?'fire':null;
     const blade=p.level>=5&&bladeType&&!(bladeType==='thunder'&&M.cell(b,t)?.silence)?
       resisted(t,dice(b,a,b.castId,h.crit?2:1,8),bladeType):0;
     const absorbed=w?.kind==='melee'?charged(b,a,t,h.crit):0;
     report?.(b,{kind:'amount',target:t.id,type:w?.damageType,raw:baseDamage,net:amount,
       additional:smite+radiant+marked+fire+thunder+sear+absorbed+force+blade,immune:!!t.profile.immuneNonmagical&&amount<baseDamage});
     hurt(b,t,Math.max(0,amount)+smite+radiant+marked+fire+thunder+sear+absorbed+force+blade,h.crit,a);
     if(rider&&a.focus===rider)discharge(b,a,t,rider);
   }
   if(!h.success&&a.pugilist&&P?.missed(b,a,t,w)&&a.id!==b.active&&!a.reaction&&b.continuation){
     b.pending={kind:'pug-retry',actorId:a.id,target:t.id,text:'Dread Hand · Make an unarmed follow-up?'};
     if(!P.followUps(b,a).length)b.pending=null;
   }
   return h.success;
 }
 function contest(b,a,t,grab,p){
   casting43?.endSanctuary(b,a,log);
   reveal(b,a);
   const total=testRoll(b,a,'athletics',a.profile.skills.Athletics,false,!!a.fatigue).total;
   const str=t.profile.strCheck??t.profile.strSave,dex=t.profile.dexCheck??t.profile.dexSave;
   const hindered=casting43?.hinder(b,t,str>=dex?'str':'dex');
   const opposed=testRoll(b,t,'resist',Math.max(str,dex),false,!!t.poisoned||hindered).total;
   log(b,a.name+' · Athletics '+total+' vs '+opposed);
   if(total>opposed){
     if(p?.landing){
       Object.assign(t,p.landing);releaseGrips(b);
       log(b,t.name+' is pushed 5 ft.');
       if(p.drop>=10)falling(b,t,p.drop,a);
     }else if(grab){t.grabbedBy=a.id;t.move=0}else t.prone=true;
   }
 }
 function resolve43(b,a,x,targets,level){
   return casting43.cast(M,b,a,x,targets,{level,speed,attack,dice,heal,stable,reveal,log,blessing,testRoll,ancestryAdvantage,report,
     hurt:(b,t,n,crit)=>hurt(b,t,n,crit,a),falling:(b,t,n)=>falling(b,t,n,a),
     resists:(t,type)=>classCombat?.resists(t,type),elemental,charged,groundStep});
 }
 function cast(b,a,x,p){
   const id=x.action,slot=x.slot??0,spell=SpellPractice.get(id,a.profile);
   const ace=!!a.cardChoice?.ace;
   const funded=!a.kittyFrom&&cards?.owned(a,id);
   if(a.kittyFrom){
     const k=cards.activate(b,a,id),original=a.profile;
     const casting=original.casting||'cha';
     a.action=false;
     try{
       a.profile={...original,casting,dc:k.dc,spellAttack:k.attack,
         prepared:[...original.prepared,id],mods:{...original.mods,[casting]:k.attack-2-Math.floor((k.level-1)/4)}};
       spellEffect(b,a,{...x,cantripLevel:k.level},p,spell);
       if(['witch-bolt','ray-of-sickness','chill-touch','shocking-grasp'].includes(id))
         (a.cardReceipts??={})[id]=k;
       if(a.focus===id)a.focusCard=k;
       return;
     }finally{a.profile=original}
   }
   let ignore=false,flush;
   if(funded){
     const effect=commitCard(b,a,spell,slot);
     x={...x,cantripLevel:effect.cantripLevel};
     ignore=effect.ignoreDamageConcentration;flush=effect.untilNextTurn;
     if(effect.firstSaveDisadvantage)b.pokerSave=p.affected.slice();
     if(effect.second)check(p.pair?.aim.slot===effect.second.slot);
     if(effect.extraTargets)p.four=true;
     if(effect.maximizeNonAttack)b.pokerMax=a.id;
   }else if(slot)a.slots[slot-1]--;
   else if(id==='misty-step'){
     check(x.slot===0&&a.profile.features.includes(RacialFeat10.high)&&a.resources[RacialFeat10.step]===1);
     a.resources[RacialFeat10.step]--;
   }
   if(spell.level)a.levelCast=true;
   if(!ace&&spell.action==='Bonus action'){a.bonus=false;a.bonusCast=true}else a.action=false;
   if(p.four)for(const tid of p.affected)spellEffect(b,a,x,{affected:[tid]},spell);
   else spellEffect(b,a,x,p,spell);
   if(p.pair&&b.units[p.pair.affected[0]]?.hp){
     const second=SpellPractice.get(p.pair.aim.action,a.profile);
     if(second.level)a.levelCast=true;
     spellEffect(b,a,p.pair.aim,p.pair,second);
   }
   if(flush)F.flush(b,a,p,flush);
   if(ignore&&a.focus===id)a.pokerFocus=id;
 }
 function spellEffect(b,a,x,p,spell){
   const id=x.action,slot=x.slot??0;
   report?.(b,{kind:'cast',source:a.id,spell:id,targets:p.affected?.slice()});
   b.castId=id;
   log(b,a.name+' casts '+spell.name+'.');
   const targets=p.affected.map(k=>b.units[k]),first=targets[0];
   if(targets.some(enemy))casting43?.endSanctuary(b,a,log);
   // AI 76. Commit the royalty alongside the slot on the fresh step.
   // Use kept d20s. An early crit cannot damage the target until the last
   // attack is known. Hold success cues as well as all damage dice.
   if(id==='jims-magic-missile'){
     check(slot===1&&targets.length===1&&first===b.units.guardian&&
       !castingBlock(b,a,id)&&a.profile.prepared.includes(id));
     a.jimPaid+=100;
     const hits=[];
     for(let i=0;i<3;i++){
       hits.push(attack(b,a,first,id,null,false,true));
       reveal(b,a);
     }
     if(hits.some(h=>h.nat===1)){
       log(b,'Jim’s Magic Missile backfires · 3 force to '+a.name);
       witness(b,a,first,id,'miss','attack');
       hurt(b,a,3,false,a);
       return;
     }
     for(const h of hits){
       const result=finishAttack(b,a,first,h,id);
       if(result.success&&!first.dead)
         hurt(b,first,dice(b,a,id,result.crit?5:2,4),result.crit,a);
     }
     return;
   }
   if(footwork(id)){castFootwork(b,a,id,first);return}
   if(a.focus===duel&&targets.some(u=>u!==a&&!enemy(u))&&
      (targets.some(enemy)||['green-flame-blade','thunderclap','sword-burst','arms-of-hadar','burning-hands','thunderwave','ice-knife','shatter','grease','entangle'].includes(id)))
     breakFocus(b,a);
   if(targets.some(enemy)&&id!=='true-strike')upsetDuel(b,a,b.units.guardian);
   if(id===brew){castBrew(b,a,targets,slot);return}
   if(groundSpell(id)){castGround(b,a,p);return}
   if(id==='booming-blade'||id==='green-flame-blade'){
     // TCE 106–107. One equipped weapon roll, no Attack
     // action, Extra Attack or offhand setup. Level 5 adds its impact die.
     const w=primary(a);
     const sneak=sneakDice(b,a,first,w);
     const hit=finishStrike(b,a,first,attack(b,a,first,null,w),w,sneak,false);
     if(id==='green-flame-blade'){
       const other=targets[1];
       if(hit&&other){
         // The leap is not a second attack. Only the primary hit can crit.
         const n=Math.max(0,casting43.attackMod(a,id)-a.profile.proficiency+(a.profile.level>=5?dice(b,a,id,1,8):0));
         const reduced=resisted(other,n,'fire');
         const fire=reduced===n?elemental(b,other,n,'fire'):reduced;
         log(b,'Green-Flame Blade · '+other.name+' · '+fire+' fire.');
         hurt(b,other,fire,false,a);
       }
     }else if(hit&&first.hp){
       first.booming=[...(first.booming||[]).filter(k=>k!==a.id),a.id];
       log(b,first.name+' · '+(a.profile.level>=5?2:1)+'d8 thunder on voluntary movement before '+a.name+'’s next turn.');
     }
     return;
   }
   if(casting43?.offensive(id)){
     breakFocus(b,a);
     const affected=resolve43(b,a,x,targets,spell.level);
     casting43.markFocus(a,id,affected,b.round+duration[id],x.ability);
     return;
   }
   if(spell.mode&&!Object.hasOwn(duration,id)){
     resolve43(b,a,x,targets,spell.level);
     return;
   }
   if(spell===a.profile.bonusSpell){
     const hit=attack(b,a,first,id);
     if(hit.success)hurt(b,first,dice(b,a,id,spell.dice*(hit.crit?2:1),spell.die)+(casting43?.markDice(b,a,first,hit.crit,dice)??0),hit.crit,a);
     return;
   }
   if(['ray-of-frost','fire-bolt','scorching-ray'].includes(id)){
     for(const t of targets){
       if(t.dead)continue;
       const hit=attack(b,a,t,id);
       if(!hit.success)continue;
       const count=spell.level===0?1+[5,11,17].filter(l=>(x.cantripLevel??a.profile.level)>=l).length:2;
       const base=dice(b,a,id,hit.crit?count*2:count,{'fire-bolt':10,'ray-of-frost':8,'scorching-ray':6}[id]);
       hurt(b,t,base+(casting43?.markDice(b,a,t,hit.crit,dice)??0),hit.crit,a);
       if(id==='ray-of-frost'){t.slow=true;t.slowSource=a.id}
     }
     return;
   }
   reveal(b,a);
   if(id==='magic-missile'){
     const amount=b.pokerMax===a.id?5:roll(b,a,id,4)+1;
     for(const t of new Set(targets)){
       const count=targets.filter(v=>v===t).length;
       report?.(b,{kind:'amount',target:t.id,raw:amount,net:amount*count,count,type:'force'});
       hurt(b,t,amount*count,false,a);
     }
   }else if(id==='fireball'){
     const n=dice(b,a,id,8,6);
     for(const t of targets){
       const cover=M.sight(b,x.cell,t).cover;
       const danger=t.hp&&t.profile.creator===2&&t.profile.features.includes('danger-sense')&&M.sight(b,t,x.cell).visible;
       if(testRoll.oracle?.(b,t,'DEX',a.profile.dc)){
         hurt(b,t,resisted(t,Math.floor(n/2),'fire'),false,a);
         continue;
       }
       const total=testRoll(b,t,'dex',t.profile.dexSave+(Number.isFinite(cover)?cover:0),t.dodge||danger,t.fatigue>=3).total+blessing(b,t);
       report?.(b,{kind:'save',source:a.id,target:t.id,stat:'dex',spell:id,total,dc:a.profile.dc});
       log(b,t.name+' · DEX '+total+' vs '+a.profile.dc);
       const raw=total>=a.profile.dc?Math.floor(n/2):n,net=resisted(t,raw,'fire');
       report?.(b,{kind:'amount',target:t.id,raw,net,type:'fire'});
       hurt(b,t,net,false,a);
     }
   }else if(id==='light')a.light=true;
   else if(id==='misty-step')Object.assign(a,pos(x.cell));
   else if(Object.hasOwn(duration,id)){
     breakFocus(b,a);
     a.focus=id;a.focusTarget=first?.id??a.id;a.expires=b.round+duration[id];
     if(id==='expeditious-retreat'){a.move+=speed(a);return}
     if(selfFocus(id)){if(!lasting(id))a[effect[id]]=true;return}
     const old=speed(first);
     for(const target of targets)target[effect[id]]=true;
     if(targets.length===2)a.focusSecond=targets[1].id;
     if(first===a)a.move+=speed(first)-old;
   }else throw Error('Missing spell effect.');
 }
 // A continuation is plain data. In particular, a pending Shield choice
 // restores the already rolled attack, never an animation callback.
 const drop=(u,from,to)=>M.height&&!u.fly?M.height(from)-M.height(to):0;
 function spellSlot(b,u,id,min=1){
   if(u?.cards&&u.hp&&u.reaction&&cards.owned(u,id)&&!castingBlock(b,u,id)){
     const result=cards.payment(u,SpellPractice.get(id,u.profile),true);
     return result&&result.effect.slot>=min?result.effect.slot:0;
   }
   return u?.hp&&u.reaction&&(u.cls==='wizard'||u.profile.creator===2)&&u.profile.prepared.includes(id)&&!castingBlock(b,u,id)?
     u.slots.findIndex((n,i)=>n>0&&i>=min-1)+1:0;
 }
 function funding(u,id,slot){
   const pay=cards?.owned(u,id)&&cards.payment(u,SpellPractice.get(id,u.profile),true);
   return pay?TarocchiDeck44.label(pay.card)+(pay.effect.exhaustion?' · +1 exhaustion':''):'a level '+slot+' slot';
 }
 function interrupt(b,u,spell,slot){
   if(cards?.owned(u,spell))commitCard(b,u,SpellPractice.get(spell,u.profile),slot,true);
   else{check(u.slots[slot-1]>0);u.slots[slot-1]--}
   b.castId=spell;
   if(b.active===u.id)u.levelCast=true;
   reveal(b,u);log(b,u.name+' casts '+SpellPractice.get(spell,u.profile).name+'.');
 }
 function falling(b,t,feet,source){
   const n=dice(b,t,'fall',Math.min(20,Math.floor(feet/10)),6);
   log(b,t.name+' falls '+feet+' ft.');
   const before=t.hp;
   hurt(b,t,t.deep&&!legacyHazards.has(b)?Math.floor(n/2):resisted(t,n,'bludgeoning'),false,source);t.prone=true;
   return bloodied(b,t,t,before,'fall');
 }
 function rescuer(b,t,after){
   const ready=party(b).filter(u=>spellSlot(b,u,'feather-fall')&&M.distance(u,t)<=60&&!(b.active===u.id&&u.bonusCast));
   if(after===undefined)return ready[0];
   // A reaction pass is the first caster's decision only.
   if(ready[0]?.id===after&&ready[0].profile.creator===2)return ready[1];
 }
 function offerFall(b,t,feet,after){
   const u=rescuer(b,t,after);
   if(!u)return false;
   const slot=spellSlot(b,u,'feather-fall');
   b.pending={kind:'feather-fall',actorId:u.id,target:t.id,slot,feet,
     text:(u.profile.creator===2?u.name+' · ':'')+t.name+' is falling '+feet+' ft. Cast Feather Fall with '+funding(u,'feather-fall',slot)+'?',
     ...(after?{after}:{})};
   return true;
 }
 function counterCaster(b,w){
   return party(b).find(u=>spellSlot(b,u,'counterspell',3)&&M.distance(u,w)<=60&&M.sight(b,u,w).visible);
 }
 // The damaging attack is already resolved. Declining a reaction leaves
 // the slot intact and resumes the remaining movement or multiattack.
 // 2014 PHB p. 43. Infernal Legacy is a separate once-per-long-rest
 // second-level casting. A warlock may decline it and spend a slot.
 function rebukeChoice(b,t,w,after){
   const kind='hellish-rebuke';
   if(!casting43||t?.profile.creator!==2||!t.hp||!t.reaction||!w?.hp||!enemy(w)||
     b.active===t.id&&t.bonusCast||M.distance(t,w)>60||!M.sight(b,t,w).visible||castingBlock(b,t,kind))return;
   const legacy=t.resources['infernal-legacy']>0&&t.profile.innate.includes(kind);
   if(after!==undefined&&(!legacy||!['innate','wrath'].includes(after)||
     after==='wrath'&&!t.resources['wrath-of-the-storm']))return;
   const innate=legacy&&after!=='innate';
   const slot=innate?2:spellSlot(b,t,kind);
   if(!slot)return;
   const price=innate?'Infernal Legacy · Level 2 · No slot':'Level '+slot+' slot';
   return {kind,actorId:t.id,target:w.id,slot,...innate&&{innate:true},...after&&{after},
     text:t.name+' · Cast Hellish Rebuke at '+w.name+'? '+price+' · '+(slot+1)+'d10 fire · DEX save for half.'};
 }
 function offerRebuke(b,t,w,after){
   const choice=rebukeChoice(b,t,w,after);
   if(!choice)return false;
   b.pending=choice;
   return true;
 }
 function missile(b,allowShield){
   const w=active(b),t=b.units[b.continuation.target],slot=spellSlot(b,t,'shield');
   if(allowShield&&!t.guard&&slot){
     b.pending={kind:'missile-shield',actorId:t.id,target:w.id,slot,
       text:t.name+' · Block all three darts of Magic Missile with Shield? '+funding(t,'shield',slot)+'.'};
     return;
   }
   if(t.guard)log(b,'Shield blocks all three darts.');
   else{
     const before=t.hp,hit=roll(b,w,'magic-missile',4)+1;
     for(let i=0;i<3&&!t.dead;i++)hurt(b,t,resisted(t,hit,'force'));
     // All three darts arrive together. Offer a single reaction only after
     // applying the damage, including temporary HP and any death failures.
     if(bloodied(b,t,w,before,'missile')||offerRebuke(b,t,w))return;
   }
   b.continuation=null;advance(b);
 }
 function castMissile(b,w){
   if(!w.profile.missile||w.missileSpent||M.cell(b,w)?.silence)return false;
   const targets=party(b).filter(u=>u.hp&&M.distance(w,u)<=120&&M.sight(b,w,u).visible&&!classCombat?.charmed(w,u));
   const first=targets.find(u=>u.cls==='wizard')||targets[0];
   if(!first)return false;
   w.missileSpent=true;w.action=false;
   const t=hostileTarget(b,w,first,targets,'Magic Missile');
   if(!t){advance(b);return true}
   b.continuation={stage:'missile',target:t.id};
   log(b,w.name+' casts Magic Missile at '+t.name+'.');
   const caster=counterCaster(b,w);
   if(caster)b.pending={kind:'counterspell',actorId:caster.id,target:w.id,slot:3,
     text:caster.name+' · Stop Magic Missile against '+t.name+' with Counterspell? '+funding(caster,'counterspell',3)+'.'};
   else missile(b,true);
   return true;
 }
 function walk(b,path,target=null){
   const a=active(b);
   b.continuation={path:copy(path),target,from:pos(a),prone:a.prone,fly:a.fly,edge:[],stage:'walk'};
   resume(b);
 }
 function resume(b){
   const a=active(b),c=b.continuation;
   while(c.path.length&&a.hp&&c.stage==='walk'){
     const dest=c.path[0];
     if(enemy(a)){H?.opportunity(b,a,dest);if(!a.hp)break}
     if(a.focus!==zephyr&&!a.disengaged&&!fate(a,'wave',1)&&(!a.invisible||a.outlined)){
       const r=values(b).find(t=>t.hp&&t.reaction&&!t.disruptedBy&&!classCombat?.charmed(t,a)&&enemy(t)!==enemy(a)&&!c.edge.includes(t.id)&&
         leavingReach(b,t,a,dest));
       if(r){
         c.edge.push(r.id);
         if(!enemy(r)){
           b.pending={kind:'opportunity',actorId:r.id,target:a.id,text:r.name+' · '+a.name+' is leaving reach. Use your reaction?'};
           if(P?.quickPin(b,r,a,true))b.pending.pin=true;
           const sneak=sneakDice(b,r,a);
           if(sneak){
             b.pending.sneak=sneak;
             b.pending.text+=' Sneak Attack +'+sneak+'d6 on hit.';
           }
           return;
         }
         r.reaction=false;
         enemyAttack(b,r,a);
         if(b.pending)return;
         continue;
       }
     }
     // A knockdown or lost flight changes the prepaid path preview. Give
     // control back instead of silently spending extra movement to crawl.
     if(a.prone!==c.prone||a.fly!==c.fly)break;
     const cost=M.stepCost(b,a.id,dest);
     if(cost>a.move)break;
     c.edge=[];c.path.shift();
     const feet=drop(a,a,dest),from=pos(a);
     a.move-=cost;Object.assign(a,pos(dest));groundStep(b);
     // Only the walking continuation passes here. Measure displacement,
     // not movement spent on terrain. Equal effects never stack damage.
     if(a.booming&&M.distance(from,a)>=5){
       const source=b.units[a.booming.at(-1)];
       delete a.booming;
       if(!M.cell(b,a)?.silence){
         let n=dice(b,source,'booming-blade',source.profile.level>=5?2:1,8);
         if(classCombat?.resists(a,'thunder')||a.profile.resistances?.includes('thunder'))n=Math.floor(n/2);
         log(b,a.name+' · Booming Blade · '+n+' thunder.');
         hurt(b,a,n,false,source);
         if(!a.hp)break;
       }
     }
     if(psi&&a.cls==='mystic'&&a.profile.mystic?.learning.disciplines.includes('nomadic-step'))a.psiWalked=true;
     casting43?.checkLinks(M,b,breakFocus);
     if(feet>=10){
       if(offerFall(b,a,feet)){c.stage='fall';c.from=from;return}
       if(falling(b,a,feet))return;
     }
     if(!M.occupied(b,a,a.id))c.from=pos(a);
     // A slip interrupts the remaining route before its next opportunity.
     if(a.prone!==c.prone&&surface(b,'grease'))break;
   }
   if(M.occupied(b,a,a.id))Object.assign(a,c.from);
   if(c.stage==='walk'&&enemy(a)&&a.hp){
     c.stage='end';
     if(a.cls==='armor')c.slams=a.pokerTime?.mode==='slow'?1:2;
     const target=b.units[c.target]||H?.find(b,c.target);
     if(target?.hp&&M.distance(a,target)===5&&M.sight(b,a,target).visible){
       if(a.cls==='armor')c.slams--;
       enemyAttack(b,a,target);
       if(b.pending)return;
     }else log(b,a.name+' watches the trail.');
   }
   // Multiattack continues after (and never repeats) a pending Shield decision.
   if(c.slams===1&&a.hp){
     const near=t=>t?.hp&&M.distance(a,t)===5&&M.sight(b,a,t).visible;
     const next=b.units[c.target]||H?.find(b,c.target);
     const target=near(next)?next:party(b).find(near);
     c.slams=0;
     if(target){enemyAttack(b,a,target);if(b.pending)return}
   }
   b.continuation=null;
   if(enemy(a)||!a.hp)advance(b);
   else if(a.profile.creator===2)settle(b); // The last enemy can die during its opportunity attack.
 }
 function followUps(b){
   const actor=b.units[b.pending?.actorId];
   return actor?.pugilist?P.followUps(b,actor).map(o=>({...o,label:attackRow(actor,o.attackId)?.name||o.attackId})):[];
 }
 function react(b,yes,plain,pin,follow){
   const p=b.pending,t=b.units[p.actorId],other=b.units[p.target];
   if(t.pugilist&&['pug-retry','return-blow'].includes(p.kind)){
     check(typeof yes==='boolean'&&plain===undefined&&pin===undefined&&(!follow||yes)&&!t.reaction&&t.hp);
     if(yes)P.takeFollowUp(b,t,follow??{target:p.target,attackId:'unarmed'});
     else b.pending=null;
     if(!b.pending)resume(b);
     return;
   }
   check(follow===undefined&&typeof yes==='boolean'&&(t.reaction||p.kind==='return-blow')&&t.hp);
   if(p.kind==='hellish-rebuke')check(Characters.creator2.sameRecord(p,rebukeChoice(b,t,other,p.after)));
   if(plain!==undefined)check(plain===true&&yes&&p.kind==='opportunity'&&sneakDice(b,t,other));
   if(pin!==undefined){
     check(pin===true&&yes&&plain===undefined&&p.kind==='opportunity'&&P?.quickPin(b,t,other,true));
     b.pending=null;P.quickPin(b,t,other,true,true);
     if(other.grabbedBy)b.continuation.path=[];
     resume(b);return;
   }
   b.pending=null;
   if(p.kind==='uncanny-dodge'||p.kind==='pug-counter'){
     const outcome=p.kind==='uncanny-dodge'?
       {damage:R.dodge(t,p.amount,M.sight(b,t,other).visible,p.hit.success,yes)}:P.counter(b,t,p.amount,true,yes);
     enemyDamage(b,other,t,p.hit,{amount:outcome.damage});
     if(outcome.riposte&&t.hp&&other.hp)b.pending={kind:'return-blow',actorId:t.id,target:other.id,
       text:'Fully blocked · Strike back at '+other.name+'?'};
     if(!b.pending)resume(b);
     return;
   }
   if(p.kind==='pug-bloodied'){
     check(P.bloodied(t,p.before,yes));
     if(b.continuation?.stage==='recover'){
       const from=b.continuation.source;b.continuation=null;if(from==='missile')advance(b);
     }else resume(b);
     return;
   }
   if(yes)t.reaction=false;
   if(p.kind==='protection'){
     enemyAttack(b,other,b.units[p.protectedId],yes);
     if(!b.pending)resume(b);
     return;
   }
   if(p.kind==='counterspell'){
     if(yes){casting43?.endSanctuary(b,t,log);interrupt(b,t,p.kind,p.slot);b.continuation=null;advance(b)}
     else missile(b,true);
     return;
   }
   if(p.kind==='hellish-rebuke'){
     if(yes){
       casting43.endSanctuary(b,t,log);
       if(p.innate){
         t.resources['infernal-legacy']--;b.castId=p.kind;
         if(b.active===t.id)t.levelCast=true;
         reveal(b,t);log(b,t.name+' casts Hellish Rebuke · Infernal Legacy.');
       }else interrupt(b,t,p.kind,p.slot);
       resolve43(b,t,{action:p.kind,slot:p.slot},[other],1);
     }else if(p.innate&&offerRebuke(b,t,other,'innate'))return;
     if(b.continuation.stage==='missile'){b.continuation=null;advance(b)}
     else resume(b);
     return;
   }
   if(p.kind==='missile-shield'){
     if(yes){interrupt(b,t,'shield',p.slot);t.guard=true}
     missile(b,false);return;
   }
   if(p.kind==='feather-fall'){
     if(yes)interrupt(b,t,p.kind,p.slot);
     else if(offerFall(b,other,p.feet,t.id)||falling(b,other,p.feet))return;
     b.continuation=null;
     if(!other.hp)advance(b);
     return;
   }
   if(p.kind==='counter'){
     let n=p.amount;
     if(yes){
       check(t.moxie>=t.profile.counterCost);
       t.moxie-=t.profile.counterCost;
       const reduction=roll(b,t,'counter',10)+t.profile.mods.str+t.profile.level;
       n=Math.max(0,n-reduction);log(b,'Cross Counter · '+n+' damage left.');
     }
     receive(b,other,t,n,p.hit.crit);
     if(!n&&t.hp&&other.hp)b.pending={kind:'return-blow',actorId:t.id,target:other.id,text:'Fully blocked. Strike back at '+other.name+'?'};
   }else if(p.kind==='bloodied'){
     if(yes){
       t.bloodied=0;t.moxie=t.profile.maxMoxie;t.tempHp=Math.max(t.tempHp,t.profile.level+t.profile.mods.con);
       log(b,'Bloodied but Unbowed · Moxie restored.');
     }
     if(b.continuation?.stage==='recover'){
       const from=b.continuation.source;b.continuation=null;
       if(from==='missile')advance(b);
       return;
     }
   }else if(p.kind==='shield'){
     if(yes){
       interrupt(b,t,'shield',p.slot);t.guard=true;
     }
     enemyDamage(b,other,t,p.hit);
   }else if(yes)strike(b,t,other,false,plain);
   if(!b.pending)resume(b);
 }
 function perform(b,x,legacyMedicine){
   const a=active(b),p=preview(b,x);
   check(!p.reason,p.reason);
   b.aim=null;
   if(psi&&a.bonus&&!a.lightStep&&['dash','poker-dash'].includes(x.action)&&knowsStep(a))
     a.lightDashes=(a.lightDashes||0)+1;
   const loseArc=a.focus==='witch-bolt'&&a.action&&x.action!=='sustain-witch-bolt'&&x.action!=='witch-bolt';
   if(F?.perform(b,a,x,p)||H?.perform(b,a,x,p)||P?.perform(b,a,x,p)||R?.perform(b,a,x,p)||cards?.act(b,a,x,log,M)||classCombat?.perform(b,a,x,p)){
     if(loseArc&&!a.action&&a.focus==='witch-bolt')breakFocus(b,a);
     if(!settle(b)&&!b.pending&&active(b)===a&&!a.hp)advance(b);
     return;
   }
   const t=b.units[x.target];
   if(pug(a)){
     a.justAttacked=false;a.follow=null;
     if(['brace','one-two','trip','drive','stick','floor'].includes(x.action))a.moxie--;
     if(['jab','clinch','brace','trip','drive','stick','one-two','dig'].includes(x.action))a.bonus=false;
   }
   const item=primary(a)&&actions(b).find(o=>o.id===x.action);
   if(item&&(item.change||strikeAction(item.id)))useLoadout(b,a,t,item,!!x.zephyr);
   else switch(x.action){
     case 'pick-up':if(carry(a))a.interacted=true;if(primary(a))a.loadoutUsed=true;
       b.itemOwner=a.id;log(b,a.name+' takes '+b.loot.name+'.');b.loot=null;break;
     case 'move':walk(b,p.path);break;
     case 'kit-strike':case 'kit-haymaker':case 'haymaker':case 'push':case 'shove':case 'grapple':case 'strike':case 'plain-strike':
       if(a.extra)a.extra--;else{a.action=false;a.extra=Number(a.profile.creator===2?a.profile.features.includes('extra-attack'):a.cls!=='rogue'&&a.profile.level>=5)}
       if(x.action==='haymaker'||x.action==='kit-haymaker')a.haymaker=true;
       if(carriedAttack(x.action)&&!a.held){
         a.held=carry(a);a.interacted=true;log(b,a.name+' · '+Characters.study.starters[a.held]+' ready.');
       }
       if(['grapple','shove','push'].includes(x.action))contest(b,a,t,x.action==='grapple',p);
       else{
         if(pug(a)){a.attacked=true;a.justAttacked=true}
         strike(b,a,t,carriedAttack(x.action),x.action==='plain-strike');
       }
       break;
     case 'jab':strike(b,a,t);break;
     case 'clinch':case 'trip':case 'drive':contest(b,a,t,x.action==='clinch',p);break;
     case 'one-two':{
       const hits=p.affected.map(id=>b.units[id].hp>0&&strike(b,a,b.units[id]));
       const first=b.units[p.affected[0]];
       if(a.profile.level>=6&&hits.every(Boolean)&&p.affected[1]===first.id&&first.hp)a.follow=first.id;
       break;
     }
     case 'floor':if(strike(b,a,t)&&t.hp)t.prone=true;break;
     case 'brace':{
       const n=roll(b,a,'brace',a.profile.die)+a.profile.level+a.profile.mods.con;
       a.tempHp=Math.max(a.tempHp,n);log(b,'Brace Up · '+a.tempHp+' temporary HP.');break;
     }
     case 'stick':a.move+=speed(a);break;
     case 'dig':a.deep=10;log(b,'Dig Deep · Physical damage halved for 1 minute.');break;
     case 'free-foe':removeRider(b,a,b.units.guardian,'ensnaring-strike');break;
     case 'douse-foe':removeRider(b,a,b.units.guardian,'searing-smite');break;
     case 'scrape-acid':case 'scrape-foe':scrape(b,a,t);break;
     case 'escape-vines':escapeVines(b,a);break;
     case 'end-focus':breakFocus(b,a);break;
     case 'sustain-witch-bolt':casting43.sustain(b,a,dice,hurt,log);break;
     case 'transfer-mark':casting43.transfer(b,a,t,log);break;
     case 'quick-dash':a.move+=speed(a);a.bonus=false;break;
     case 'dash':a.move+=speed(a);a.action=false;break;
     case 'stand':
       if(psi&&knowsStep(a))a.lightStood=true;
       a.move-=p.cost;a.prone=false;break;
     case 'dodge':a.dodge=true;a.action=false;break;
     case 'disengage':a.disengaged=true;a.action=false;break;
     case 'surge':a.surge=0;a.action=true;break;
     case 'wind':a.wind=0;a.bonus=false;heal(b,a,roll(b,a,'wind',10)+a.profile.level+(a.profile.secondWind||0));break;
     case 'potion':a.potions--;a.action=false;heal(b,t,dice(b,a,'potion',2,4)+2);break;
     case 'stabilize':{
       a.action=false;
       const total=testRoll(b,a,'medicine',a.profile.skills.Medicine,false,!!a.fatigue&&!legacyMedicine).total;
       log(b,'Medicine '+total+' vs 10');
       if(total>=10)stable(b,t);
       break;
     }
     case 'withdraw':
       for(const c of party(b))if(c.focus==='entangle'||c.focus===brew||footwork(c.focus))breakFocus(b,c);
       b.result='withdrawal';break;
     case 'end':advance(b);return;
     default:cast(b,a,x,p);delete b.pokerSave;delete b.pokerMax;
   }
   if(loseArc&&!a.action&&a.focus==='witch-bolt')breakFocus(b,a);
   if(!settle(b)&&!b.pending&&active(b)===a&&!a.hp)advance(b);
 }
 function selected(b,x){
   const item=actions(b).find(o=>o.id===x?.action);
   check(item&&!item.reason,'Unavailable action.');
   const aim={action:item.id};
   if(x.zephyr!==undefined){check(x.zephyr===true&&zephyrReady(active(b),item.id));aim.zephyr=true}
   if(x.ability!==undefined){check(item.id==='hex'&&casting43.ability(x.ability));aim.ability=x.ability}
   if(x.chaosOrder!==undefined){
     check(item.id==='chaos-bolt'&&['low','high'].includes(x.chaosOrder));aim.chaosOrder=x.chaosOrder;
   }
   if(x.pull!==undefined){check(['thorn-whip','lightning-lure'].includes(item.id)&&[0,5,10].includes(x.pull));aim.pull=x.pull}
   if(x.element!==undefined){check(item.id==='chromatic-orb'&&casting43.element(x.element));aim.element=x.element}
   if(item.slots){aim.slot=x.slot??0;check(item.slots.includes(aim.slot))}
   if(x.cell!==undefined){check(['move','cell'].includes(item.mode));aim.cell=pos(x.cell)}
   if(x.target!==undefined){check(['ally','enemy'].includes(item.mode));aim.target=x.target}
   if(x.targets!==undefined){check((item.mode==='multi'||paired(x))&&Array.isArray(x.targets));aim.targets=x.targets.slice()}
   if(aim.cell||aim.target!==undefined||aim.targets){
     const p=preview(b,aim);check(!p.reason,p.reason);
     if(item.mode==='move')aim.path=p.path;
   }
   return aim;
 }
 // A single command can inflict several hits, move combatants, break
 // concentration or catch both adventurers in an area. Keep the original
 // board while paused and commit its dice once. Reperform that one command
 // with those dice and the owner's choice, never a nested board snapshot.
 function enduranceStep(state,answer,tape){
   const p=state.pending,{previous,aim,intent,answers,seed}=p;
   check(!heldImpact(previous)&&Array.isArray(answers)&&answers.length<4&&
     Number.isSafeInteger(seed)&&seed>=0&&seed<=0xffffffff&&
     ['auto','act','confirm','react'].includes(intent?.kind),'Invalid endurance prompt.');
   const sequence=state.sequence-answers.length-1;
   check(sequence>0);
   const prior=state.rolls.filter(r=>r.command<=sequence);
   const held=state.rolls.slice(prior.length);
   const source={...state,seed,sequence,rolls:prior,pending:previous,aim};
   const decisions=answer===undefined?answers:[...answers,{actorId:p.actorId,amount:p.amount,accept:answer,
     ...(p.kind===absorb?{element:p.element,slot:p.slot}:{})}];
   const result=transition(source,intent,tape?[...held,...tape]:undefined,false,false,decisions);
   check(Characters.creator2.sameRecord(held,result.rolls.slice(prior.length,state.rolls.length)),
     'Divergent endurance roll.');
   return result;
 }
 function step(state,actorId,intent,tape,legacyMedicine=false,oldHazards=false){
   check(!state.result&&actorId===owner(state),'That turn has ended.');
   if(heldImpact(state.pending)){
     check(intent?.kind==='react'&&typeof intent.accept==='boolean'&&intent.plain===undefined);
     return enduranceStep(state,intent.accept,tape);
   }
   return transition(state,intent,tape,legacyMedicine,oldHazards,[]);
 }
 function transition(state,intent,tape,legacyMedicine,oldHazards,answers){
   const b=copy(state);
   if(answers.length)enduranceAnswers.set(b,answers.slice());
   if(tape)tapes.set(b,tape.slice());
   if(oldHazards)legacyHazards.add(b);
   b.castId=null;b.sequence++;
   if(b.ground)groundPositions(b);
   try{run(b,intent,legacyMedicine);groundStep(b);casting43?.checkLinks(M,b,breakFocus)}
   catch(e){
     if(e?.pauseEndurance!==pauseEndurance)throw e;
     check(!enduranceAnswers.get(b)?.length&&answers.length<4);
     done(b);
     const paused=copy(state),id=e.actorId;
     paused.pending={kind:e.element?absorb:endurance,actorId:id,target:id,amount:e.amount,seed:state.seed,
       ...(e.element?{element:e.element,slot:e.slot}:{}),
       previous:paused.pending,aim:paused.aim,intent:copy(intent),answers:copy(answers),
       text:e.element?'Absorb Elements · Reaction · Slot '+e.slot+' · '+e.amount+' → '+Math.floor(e.amount/2)+' '+e.element+
         ' · Resist until next turn · First melee hit then +'+e.slot+'d6':
       b.units[id].name+' · '+e.amount+' damage would drop you to 0 HP. Use Relentless Endurance to stay at 1 HP? Once per long rest.'};
     paused.aim=null;paused.castId=null;
     paused.sequence=b.sequence;paused.seed=b.seed;paused.rolls=b.rolls;
     return paused;
   }
   check(!enduranceAnswers.get(b)?.length);
   // A downed recipient can still make a death save. Only actual death
   // removes an unspent bonus without that roll.
   for(const source of party(b))if(source.moonlight>b.round){
     for(const u of values(b))if(u.invisible&&M.distance(source,u)<=30)reveal(b,u);
   }
   if(b.waitingAid&&b.units[b.waitingAid.target]?.dead)expireWaiting(b);
   for(const u of party(b))if(b.units[u.fieldFocus?.target]?.dead)breakFocus(b,u);
   return done(b);
 }
 function run(b,intent,legacyMedicine){
   const a=active(b),kind=intent?.kind;
   if(b.pending?.kind==='tie'){
     check(kind==='tie'&&['hero','ally'].includes(intent.target));
     const idx=b.order.indexOf(intent.target),other=b.order.indexOf(intent.target==='hero'?'ally':'hero');
     if(idx>other)[b.order[other],b.order[idx]]=[b.order[idx],b.order[other]];
     b.pending=null;b.active=b.order[0];begin(b);
   }else if(b.pending?.kind===barbs)answerBarbs(b,intent);
   else if(b.pending?.kind==='poker-three')F.react(b,intent);
   else if(classCombat?.attackChoice(b.pending?.kind)){
     check(kind==='react'&&intent.plain===undefined);
     classCombat.resolve(b,intent.accept);
     settle(b);
   }else if(classCombat?.clericChoice(b.pending?.kind)){
     check(kind==='react'&&intent.plain===undefined);
     classCombat.reaction(b,intent.accept);
     if(!b.pending)resume(b);
   }else if(b.pending){
     check(kind==='react');react(b,intent.accept,intent.plain,intent.pin,intent.follow);
   }else if(!a.hp){
     check(kind==='auto'&&dying(a));death(b,a);
     if(!settle(b)&&!a.hp)advance(b);
   }else if(enemy(a)){
     check(kind==='auto');
     // Journal key sorting must not switch the first target of a tied
     // AI decision (or roll against the wrong Sanctuary). Match creation.
     if(b.units.hero?.profile.creator===2&&b.units.ally)
       b.units={hero:b.units.hero,ally:b.units.ally,...b.units};
     if(a.brew){scrape(b,a,a);advance(b);return}
     if(castMissile(b,a))return;
     if(a.prone&&speed(a)&&a.move>=standCost(a)&&a.slipped){
       a.move-=standCost(a);a.prone=false;delete a.slipped;log(b,a.name+' stands up.');
     }
     const plan=classCombat?.feyPlan(b,a)??M.ai(b,a.id);
     // Spend the action on escape when unable to strike this turn.
     // At reach the sentinel keeps attacking, at disadvantage if restrained.
     if(a.vines&&!plan.target){escapeVines(b,a);advance(b);return}
     if((a.ensnared||a.seared)&&!plan.target){
       removeRider(b,a,a,a.ensnared?'ensnaring-strike':'searing-smite');
       advance(b);return;
     }
     a.memory=plan.memory;
     walk(b,a.grabbedBy?[]:plan.path,plan.target);
   }else if(kind==='psi'&&psi){
     check(!b.aim);
     psi.perform(b,intent);
     settle(b);
   }else if(kind==='aim')b.aim=selected(b,intent.aim);
   else if(kind==='cancel'){check(b.aim);b.aim=null}
   else if(kind==='confirm'){check(b.aim);perform(b,b.aim,legacyMedicine)}
   else if(kind==='act'){check(!b.aim);perform(b,selected(b,intent.aim),legacyMedicine)}
   else throw Error('Unknown decision.');
   releaseGrips(b);
 }
 function validate(b,s){
   F?.validate(b);
   const nat=n=>Number.isSafeInteger(n)&&n>=0;
   // The desktop journal sorts record keys, including nested board data.
   const same=s.members.some(id=>s.actors[id].creator===2)?Characters.creator2.sameRecord:eq;
   const layout=M.get(b.map,b.mapVersion);
   check(b.tactical===true&&b.mapVersion===layout.revision&&b.result===null&&nat(b.round)&&b.round>0&&
     nat(b.sequence)&&b.sequence>0&&nat(b.initialSeed)&&b.initialSeed<=0xffffffff&&
     Array.isArray(b.log)&&b.log.every(l=>typeof l==='string')&&Array.isArray(b.rolls));
   const ids=[...s.members,...(layout.enemies?Object.keys(layout.enemies):Object.keys(layout.starts).filter(id=>id.startsWith('wolf')))];
   check(ids.length===values(b).length&&ids.every(id=>b.units[id]?.id===id&&layout.starts[id]));
   check(Array.isArray(b.order)&&b.order.every(id=>ids.includes(id))&&new Set(b.order).size===b.order.length&&
     b.order.includes(b.active)&&!active(b).dead&&!active(b).stable);
   validateGround(b);
   validateBrew(b);
   const field=fieldSources(s);
   const held=[...values(b).map(u=>u.fieldFocus),b.waitingAid].filter(Boolean);
   if(b.waitingAid)check(!s.members.includes(b.waitingAid.caster)&&s.members.includes(b.waitingAid.target));
   for(const row of held)check(row.expires>b.round&&field.some(r=>same(r,row)));
   for(const u of values(b)){
     const remote=b.waitingAid?.wardSlot&&b.waitingAid.target===u.id?b.waitingAid.id:undefined;
     check(u.fieldWard===remote);
     if(u.wardSlot!==undefined){
       paidWard(s,u.id,u.focusTarget,u.focus,u.wardSlot);
       check(s.concentrations?.some(r=>r.caster===u.id&&r.spell===u.focus&&r.wardSlot===u.wardSlot&&
         r.targets.length===1&&r.targets[0]===u.focusTarget));
     }
   }
   const aids=b.rolls.filter(r=>r.kind==='guidance'||r.kind==='resistance');
   for(const r of aids){
     const row=field.find(x=>x.id===r.kind&&x.target===r.actorId);
     check(row&&r.sides===4&&(r.kind==='guidance'?r.command===1:r.command>1)&&
       aids.filter(x=>x.kind===r.kind&&x.actorId===r.actorId).length===1&&
       (!held.some(x=>x.caster===row.caster)||heldImpact(b.pending)));
   }
   for(const u of values(b)){
     if(u.absorbed){
       const {element,slot,phase}=u.absorbed;
       check(elements.includes(element)&&[1,2,3].includes(slot)&&u.profile.creator===2&&
         u.profile.prepared.includes(absorb)&&u.slots[slot-1]<u.profile.maxSlots[slot-1]&&
         (phase==='resist'?!u.reaction:phase==='hit'&&b.active===u.id),'Invalid elemental charge.');
     }
     if(u.fieldFocus)check(u.hp&&u.id===u.fieldFocus.caster&&!u.focus&&!u.rageUntil);
     check((u.dead||b.order.includes(u.id))&&M.cell(b,u)&&!M.cell(b,u).block&&nat(u.hp)&&u.hp<=u.maxHp&&
       nat(u.move)&&u.move<=(F?.hasted(u)?900:180)&&nat(u.extra)&&u.extra<=Number(u.profile.level>=5)&&nat(u.successes)&&u.successes<=2&&
       nat(u.failures)&&u.failures<=4&&Number.isInteger(u.initiative)&&
       (!u.dead||!u.hp)&&(!u.stable||!u.hp&&!u.dead));
     for(const k of ['dead','stable','action','bonus','reaction','prone','fly','invisible','slow','guard','dodge','disengaged','light','bonusCast','levelCast'])
       check(typeof u[k]==='boolean');
     if(Object.hasOwn(u,'booming'))check(enemy(u)&&u.hp&&Array.isArray(u.booming)&&u.booming.length&&
       new Set(u.booming).size===u.booming.length&&u.booming.every(k=>s.members.includes(k)&&
         b.units[k].profile.prepared.includes('booming-blade')));
     if(Object.hasOwn(u,'held'))check(!!carry(u)&&u.held===carry(u));
     if(Object.hasOwn(u,'sneakUsed'))check(u.cls==='rogue'&&u.sneakUsed===true);
     if(u.lightStep!==undefined||u.lightStood!==undefined||u.lightDashes!==undefined){
       check(knowsStep(u)&&(u.id===b.active||b.result));
       if(u.lightStep!==undefined)check(u.lightStep===10&&!u.bonus&&u.lightDashes===undefined);
       if(u.lightStood!==undefined)check(u.lightStood===true);
       if(u.lightDashes!==undefined)check(nat(u.lightDashes)&&u.lightDashes>0&&u.lightDashes<=(F?.hasted(u)?2:1));
     }
     classCombat?.checkMarks(b,u);R?.validate(b,u);P?.validate(b,u);H?.validate(b,u);
     if(u.disruptedBy!==undefined||u.disruptionRound!==undefined)check(enemy(u)&&
       b.units[u.disruptedBy]?.profile.features?.includes('open-hand-technique')&&
       [b.round,b.round+1].includes(u.disruptionRound));
     if(Object.hasOwn(u,'interacted'))check(!!carry(u)&&u.interacted===true&&(u.held||b.itemOwner===u.id));
     const other=!u.dead&&M.occupied(b,u,u.id);
     if(other){
       const move=b.continuation,mover=active(b),through=mover===u?other:u;
       check(move&&[u.id,other.id].includes(b.active)&&
         (enemy(u)===enemy(other)||move.stage==='walk'&&move.path?.length&&M.canCross?.(b,mover,through)));
     }
     if(s.members.includes(u.id)){
       const a=s.actors[u.id],p=initialProfile(a);
       classCombat?.validate(b,u,a,s,same);
       cards?.validate(u,a,same,b,s);
       if(a.pugilist)check(same(u.pugilist,a.pugilist),'Fighter state mismatch.');
       if(a.cards||a.pugilist)check((u.fatigue??0)===(a.pugilist?.exhaustion??a.cardFatigue??0),
         'Exhaustion differs from sheet.');
       if(a.creator===2)check(u.hasFocus===hasFocus(a)&&
         (woodMaterial(a)?u.woodPouch===pouch(a):!Object.hasOwn(u,'woodPouch')),'Incorrect spellcasting equipment.');
       if(p.creator===2){
         const w=primary(u);
         check(Characters.creator2.matchesLoadout(a,u),'Encounter loadout differs from sheet.');
         check(w&&(!shieldOn(u)||p.canShield&&!needsBoth(w))&&
           (u.shieldWorn===undefined||u.shieldWorn===!p.shield)&&
           (u.readyWeapon===undefined||u.readyWeapon!==p.primary.id&&!!attackRow(u,u.readyWeapon))&&
           (u.secondWeapon===undefined||canPair(u,attackRow(u,u.secondWeapon)))&&
           (u.offhandFor===undefined||u.secondWeapon&&[w.id,u.secondWeapon].includes(u.offhandFor))&&
           (u.loadoutUsed===undefined||u.loadoutUsed===true),'Invalid active equipment.');
         check(same(u.ammo,a.ammo)&&
           (w.ammo?u.hasAmmo===(availableAmmo(u,w.ammo)>0):u.hasAmmo===undefined),'Incorrect ammunition.');
         if(u.ammoSpent!==undefined){
           check(u.ammo&&u.ammoSpent&&typeof u.ammoSpent==='object'&&!Array.isArray(u.ammoSpent)&&Object.keys(u.ammoSpent).length&&
             Object.entries(u.ammoSpent).every(([type,n])=>Object.hasOwn(p.ammoMax,type)&&nat(n)&&n>0&&
               n+u.ammo[type]<=p.ammoMax[type]),'Invalid ammunition expenditure.');
         }
       }
       if(pug(u)){
         check(['moxie','bloodied','tempHp','fatigue','deep'].every(k=>a[k]===u[k])&&
           ['attacked','haymaker','justAttacked'].every(k=>typeof u[k]==='boolean')&&
           (u.follow===null||u.profile.level>=6&&!u.bonus&&b.units[u.follow]?.hp&&enemy(b.units[u.follow])));
       }
       const matches=same(u.profile,p),aid=fieldAid(s,u.id,b.round),extra=s.fieldAid?.[u.id]?.extra??0;
       check((!aid&&!u.fieldAid||aid&&u.fieldAid&&same(aid,u.fieldAid))&&(!extra||a.hp===p.maxHp));
       check(matches&&u.name===p.name&&u.maxHp===aidedMax(p.maxHp,aid)&&u.cls===p.cls&&
         u.hp===a.hp+extra&&eq(u.slots,a.slots)&&u.wind===a.wind&&u.surge===a.surge&&
         u.potions===(a.potions??1)&&u.dead===!!a.dead,'Encounter actor differs from sheet.');
     }else if(layout.enemies){
       const expected=layout.enemies[u.id];
       check(same(u.profile,expected)&&u.cls===expected.cls&&u.name===expected.name&&u.maxHp===expected.maxHp&&u.dead===!u.hp);
     }else check(enemy(u)&&u.maxHp===37&&u.profile.ac===14&&u.profile.attack===5&&u.dead===!u.hp);
     if(casting43)check(casting43.valid(b,u,s),'Invalid spell duration or owner.');
     for(const id of ['searing-smite','ensnaring-strike']){
       const flag=u[effect[id]];
       if(flag!==undefined)check(typeof flag==='boolean'&&u.id==='guardian'&&flag===sustained(b,id,u.id));
     }
     if(Object.hasOwn(u,'barbs')){
       const r=u.barbs,caster=b.units[r?.by];
       check(floorSpellBoard(b)&&s.members.includes(u.id)&&s.members.includes(r?.by)&&
         [1,2,3].includes(r.slot)&&caster.profile.prepared.includes(barbs)&&
         caster.slots[r.slot-1]<caster.profile.maxSlots[r.slot-1]&&nat(r.until)&&
         r.until>=b.round&&r.until<=b.round+10&&
         b.rolls.some(d=>d.command===r.command&&d.actorId==='guardian'&&d.kind===barbs&&d.sides===20)&&
         party(b).every(v=>v===u||v.barbs?.command!==r.command));
     }
     if(footwork(u.focus)){
       check(tacticalFootwork(b,u,u.focus)&&u.slots[0]<u.profile.maxSlots[0]);
       if(u.focus===duel)check(u.focusTarget==='guardian'&&challenge(b)===u);
       else check(u.focusTarget===u.id);
     }
     if(u.zephyrUsed!==undefined)check(u.focus===zephyr&&u.zephyrUsed===true);
     if(u.zephyrBoost!==undefined)check(u.zephyrUsed&&u.zephyrBoost===true&&b.active===u.id);
     if(lasting(u.focus)){
       check(u.cls===(u.focus==='searing-smite'?'paladin':'ranger')&&u.profile.level>=2&&u.profile.level<=5);
       check(u.focusTarget===u.id||u.focusTarget==='guardian'&&b.units.guardian?.hp&&b.units.guardian[effect[u.focus]]===true);
     }else if(selfFocus(u.focus))check(u.focusTarget===u.id);
     if(casting43)check(casting43.validFocus(M,b,u,enemy),'Invalid spell target group.');
     if(u.focusCard)check(cards.focusValid(u,s,u.focus));
     if(u.pokerFocus)check(u.profile.subclass==='poker'&&u.focus===u.pokerFocus);
     if(u.focus)check(eligibleFocus(u,u.focus)&&s.members.includes(u.id)&&
       (footwork(u.focus)||u.focus===brew||u.focus==='entangle'||lasting(u.focus)||casting43?.offensive(u.focus)||s.members.includes(u.focusTarget)&&
       (u.focus==='expeditious-retreat'?u.focusTarget===u.id:b.units[u.focusTarget]?.[effect[u.focus]]))&&
       nat(u.expires)&&u.expires>=b.round&&u.expires<=b.round+duration[u.focus]);
     if(Object.hasOwn(u,'focusSeconds'))check(u.profile.creator===2&&u.focus&&nat(u.focusSeconds)&&u.focusSeconds>0&&u.focusSeconds<6);
     if(Object.hasOwn(u,'focusSecond'))check(secondTarget(u.focus)&&s.members.includes(u.focusSecond)&&
       u.focusSecond!==u.focusTarget&&b.units[u.focusSecond][effect[u.focus]]&&
       (u.cards||u.focusCard?.slot>=(u.focus==='heroism'?2:3)||u.focus==='bless'||u.focus==='heroism'&&u.slots[1]<u.profile.maxSlots[1]||u.slots[2]<u.profile.maxSlots[2]),
       'Invalid second recipient.');
     for(const id of ['thunderous-smite','hail-of-thorns','blur','divine-favor','heroism','barkskin'])
       if(u[effect[id]])check(u.profile.creator===2&&sustained(b,id,u.id),'Missing spell source.');
     if(u.blessed||u.faith)check(u.profile.creator===2&&!!u.blessed===sustained(b,'bless',u.id)&&
       !!u.faith===sustained(b,'shield-of-faith',u.id),'Missing concentration source.');
     if(u.invisible)check(party(b).some(c=>c.focus==='invisibility'&&(c.focusTarget===u.id||c.focusSecond===u.id)),
       'Missing Invisibility source.');
   }
   const opening=b.rolls.filter(r=>r.kind==='initiative'||r.command===1&&r.kind==='lucky');
   check(opening.every(r=>r.command===1&&r.sides===20));
   let cursor=0;
   for(const id of s.members){
     const u=b.units[id],first=opening[cursor++];
     check(first?.actorId===id&&first.kind==='initiative');
     const started=Object.hasOwn(u,'tidesStart');
     if(started)check(u.tidesStart===true&&ancestry(u,'tides-of-chaos')&&
       !Object.hasOwn(u,'tiredStart')&&u.resources['tides-of-chaos']===0);
     let face=first.value,other=null;
     if(Object.hasOwn(u,'barbsStart'))check(!started&&u.barbsStart===true&&floorSpellBoard(b));
     const advantaged=!!u.barbsStart||started||!!P?.initiative(u);
     if(advantaged!==Object.hasOwn(u,'tiredStart')){
       const second=opening[cursor++];
       check(second?.actorId===id&&second.kind==='initiative');
       other=second.value;
     }
     if((face===1||other===1)&&ancestry(u,'lucky')){
       const reroll=opening[cursor++];
       check(reroll?.actorId===id&&reroll.kind==='lucky');
       if(face===1)face=reroll.value;else other=reroll.value;
     }
     if(advantaged&&other!==null)face=Math.max(face,other);
     // A saved turn started by an older writer has already rolled. It
     // cannot be rerolled, even if fatigue was earned later in the fight.
     if(Object.hasOwn(u,'tiredStart')){
       check(u.tiredStart===true&&u.fatigue>0);
       if(other!==null)face=Math.min(face,other);
     }
     const guidance=aids.find(r=>r.kind==='guidance'&&r.actorId===id);
     check(!!guidance===field.some(r=>r.id==='guidance'&&r.target===id));
     if(Object.hasOwn(u,'fateInitiative'))check(psi&&u.profile.mystic?.order==='clairvoyant'&&u.fateInitiative===10);
     check(u.initiative===mysticLuck(u,face)+initiativeBonus(u.profile)+(guidance?.value||0)+(u.fateInitiative||0)+(psi?.avatar?.(id)??0));
   }
   check(opening.length===cursor+1&&enemy(b.units[opening[cursor].actorId]));
   const order=b.order.map(id=>b.units[id]);
   check(order.every((u,i)=>(!enemy(u)||u.initiative===opening.at(-1).value+u.profile.dexSave)&&
     (!i||order[i-1].initiative>=u.initiative)));
   let seed=b.initialSeed,last=0,prev,before,harvest;
   for(const r of b.rolls){
     seed=nextSeed(seed);
     // Soul Harvest's wound bonus uses d12s after the guardian's CHA save.
     // Preserve the original damage tag and constrain the count to the tier.
     if(psi&&r.actorId==='guardian'&&r.kind==='cha'&&r.sides===20)harvest={command:r.command,dice:0};
     const soul=r.sides===12&&r.kind==='damage'&&harvest?.command===r.command&&
       b.units[r.actorId]?.profile.mystic;
     check(nat(r.command)&&r.command>=last&&r.command<=b.sequence&&typeof r.kind==='string'&&
       ids.includes(r.actorId)&&([4,6,8,10,20].includes(r.sides)||
         soul&&soul.learning.disciplines.includes('exp-soul-reaper')&&++harvest.dice<=soul.limit||
         r.sides===12&&['poison-spray','witch-bolt'].includes(r.kind)&&b.units[r.actorId].profile.creator===2&&
           (b.units[r.actorId].profile.prepared.includes(r.kind)||b.units[r.actorId].cardReceipts?.[r.kind]||casting43?.innate(b.units[r.actorId],r.kind))||
         r.sides===12&&['damage','great-weapon-fighting'].includes(r.kind)&&
         b.units[r.actorId].profile.creator===2&&b.units[r.actorId].profile.attacks.some(w=>w.die===12))&&
         r.value===die(seed,r.sides),'Invalid dice.');
     if(r.kind==='lucky'){
       const eligible=x=>x?.command===r.command&&x.actorId===r.actorId&&x.sides===20&&x.kind!=='lucky';
       check(ancestry(b.units[r.actorId],'lucky')&&r.sides===20&&eligible(prev)&&
         (prev.value===1||eligible(before)&&before.kind===prev.kind&&before.value===1),'Invalid Lucky reroll.');
     }
     before=prev;prev=r;last=r.command;
   }
   check(seed===b.seed);
   if(b.aim)check(!b.pending&&same(b.aim,selected(b,b.aim)),'Invalid selection.');
   if(b.loot)check(same(b.loot,layout.loot)&&!b.itemOwner);
   if(b.itemOwner)check(b.itemOwner===s.itemOwner&&s.members.includes(b.itemOwner)&&!b.loot);
   for(const u of values(b))if(u.surprised)check(layout.surprised?.includes(u.id)&&b.round===1&&!u.reaction&&!u.action);
   const p=b.pending,c=b.continuation;
   if(p?.kind==='tie')check(!c&&p.actorId==='hero'&&b.units.hero.initiative===b.units.ally?.initiative&&b.sequence===1);
   else if(heldImpact(p)){
     const u=b.units[p.actorId];
     check(u?.hp&&(p.kind===absorb||u.resources?.[endurance])&&p.target===p.actorId&&!b.aim&&
       same(enduranceStep(b),b),'Invalid endurance choice.');
   }
   else if(p?.kind==='poker-three')F.validateReaction(b);
   else if(classCombat?.attackChoice(p?.kind))classCombat.validateChoice(b);
   else if(classCombat?.clericChoice(p?.kind))classCombat.validateReaction(b);
   else if(p?.kind==='protection'){
     const w=b.units[p.target],victim=b.units[p.protectedId];
     check(c&&w?.hp&&enemy(w)&&victim?.hp&&!enemy(victim)&&M.distance(w,victim)===5&&
       (c.stage==='end'&&w.id===b.active&&(c.target===victim.id||w.cls==='armor'&&c.slams===0)||
        c.stage==='walk'&&victim.id===b.active&&c.edge.includes(w.id)&&!w.reaction)&&
       protector(b,w,victim)?.id===p.actorId,'Invalid Protection reaction.');
   }else if(p?.kind==='feather-fall'){
     const r=b.units[p.actorId],t=active(b);
     check(c?.stage==='fall'&&c.path.length===0&&p.target===t.id&&t.hp&&M.cell(b,c.from)&&
       p.feet===drop(t,c.from,t)&&p.feet>=10&&r&&rescuer(b,t,p.after)===r&&spellSlot(b,r,p.kind)===p.slot);
   }else if(p?.kind==='hellish-rebuke'){
     const t=b.units[p.actorId],w=b.units[p.target],dart=c?.stage==='missile';
     const command=b.sequence-(p.after?1:0);
     check(c&&same(p,rebukeChoice(b,t,w,p.after))&&
       (dart?w.id===b.active&&w.profile.missile&&w.missileSpent&&!w.action&&t.id===c.target&&!t.guard:
        M.distance(w,t)===5&&Array.isArray(c.path)&&M.cell(b,c.from)&&Array.isArray(c.edge)&&
          (c.stage==='end'&&w.id===b.active&&(c.target===t.id||w.cls==='armor'&&c.slams===0)||
           c.stage==='walk'&&t.id===b.active&&c.edge.includes(w.id)&&!w.reaction))&&
       b.rolls.some(r=>r.actorId===w.id&&r.kind===(dart?'magic-missile':w.cls==='armor'?'slam':'bite')&&
         (r.command===command||r.command===command-1&&t.resources?.[endurance]===0&&t.hp===1)),
       'Invalid Hellish Rebuke reaction.');
   }else if(p?.kind==='counterspell'||p?.kind==='missile-shield'){
     const w=active(b),t=b.units[c?.target],r=b.units[p.actorId];
     check(c?.stage==='missile'&&w.profile.missile&&w.missileSpent&&w.id===p.target&&!w.action&&
       t?.hp&&!enemy(t)&&M.distance(w,t)<=120&&M.sight(b,w,t).visible&&r?.hp&&
       (p.kind==='counterspell'?counterCaster(b,w)===r&&p.slot===3:t===r&&!t.guard&&spellSlot(b,t,'shield')===p.slot&&p.slot>0));
   }else if(p?.kind==='pug-bloodied'){
     const r=b.units[p.actorId],w=b.units[p.target];
     check(c&&w&&P?.bloodied(r,p.before)&&
       (c.stage==='recover'&&['fall','missile'].includes(c.source)||enemy(w)&&['walk','end'].includes(c.stage)&&M.distance(r,w)===5));
   }else if(p?.kind==='bloodied'&&c?.stage==='recover'){
     const r=b.units[p.actorId],w=active(b),d=b.rolls.at(-1);
     check(r?.hp&&pug(r)&&r.hp*2<=r.maxHp&&r.reaction&&r.bloodied&&p.target===w.id&&
       d?.command===b.sequence&&d.actorId===w.id&&Object.keys(c).length===2);
     if(c.source==='missile')check(enemy(w)&&w.profile.missile&&w.missileSpent&&!w.action&&
       !r.guard&&d.kind==='magic-missile'&&d.sides===4&&M.distance(w,r)<=120&&M.sight(b,w,r).visible);
     else check(c.source==='fall'&&r===w&&w.prone&&d.kind==='fall'&&d.sides===6);
   }else if(p){
     const r=b.units[p.kind===barbs?p.defender:p.actorId],t=b.units[p.target];
     check(c&&r?.hp&&(p.kind===barbs||(['return-blow','pug-retry'].includes(p.kind)?!r.reaction:r.reaction))&&!enemy(r)&&t?.hp&&enemy(t)&&
       (p.kind==='opportunity'&&primary(r)?leavingReach(b,r,t,c.path?.[0]):M.distance(r,t)===5)&&
       Array.isArray(c.path)&&c.path.every(tile=>M.cell(b,tile)&&!M.cell(b,tile).block)&&
       M.cell(b,c.from)&&['walk','end'].includes(c.stage)&&Array.isArray(c.edge));
     if(['counter','pug-counter','uncanny-dodge'].includes(p.kind)){
       const rolls=b.rolls.filter(d=>d.command===b.sequence&&d.actorId===t.id&&d.kind===(t.cls==='armor'?'slam':'bite'));
       const count=(t.cls==='armor'?1:2)*(p.hit.crit?2:1);
       const eligible=p.kind==='counter'?pug(r)&&r.moxie>=r.profile.counterCost:
         p.kind==='pug-counter'?P?.counter(b,r,p.amount,true).eligible:R?.canDodge(r,M.sight(b,r,t).visible,p.hit.success);
       check(eligible&&p.hit.success&&rolls.length>=count&&
         p.amount===rolls.slice(-count).reduce((sum,d)=>sum+d.value,t.cls==='armor'?2:3));
     }else if(p.kind==='pug-retry'){
       check(c.stage==='walk'&&c.edge.includes(r.id)&&p.target===b.active&&followUps(b).length&&
         b.rolls.some(d=>d.command===b.sequence&&d.actorId===r.id&&d.kind==='attack'));
     }else if(p.kind==='return-blow'){
       check(b.rolls.some(d=>d.command===b.sequence&&d.actorId===r.id&&
         (pug(r)&&d.kind==='counter'||r.pugilist&&r.profile.subclass==='sweet-science'&&d.kind==='cross-counter')));
     }else if(p.kind==='bloodied'){
       check(pug(r)&&r.hp*2<=r.maxHp&&r.bloodied);
     }else if(p.kind===barbs||p.kind==='shield'){
       if(t.cls==='armor'&&c.stage==='end')check(c.slams===1||c.slams===0);
       const hit=p.hit,command=b.sequence-(p.afterBarbs?1:0);
       if(p.kind===barbs)check(p.slot>0&&same(p,barbsOffer(b,r,t,hit)));
       else{
         check(spellSlot(b,r,'shield')===p.slot&&p.slot>0&&(r.cards||r.slots[p.slot-1]>0));
         if(p.afterBarbs)check(p.afterBarbs===true&&barbsSlot(b,r,t)&&!b.rolls.some(d=>d.command===b.sequence));
       }
       const draws=b.rolls.filter(d=>d.command===command&&d.kind==='attack'&&d.actorId===p.target);
       const penalty=t.baned?b.rolls.findLast(d=>d.command===command&&d.kind==='bane'&&d.actorId===t.id)?.value:0;
       check(draws.some(d=>d.value===hit.nat)&&
         hit.total===hit.nat+t.profile.attack-penalty&&hit.crit===(hit.nat===20)&&hit.success&&hit.defense===ac(r)&&
         (hit.crit||hit.nat!==1&&hit.total>=hit.defense));
     }else check(p.kind==='opportunity'&&p.target===b.active&&c.edge.includes(r.id)&&
       p.sneak===(sneakDice(b,r,t)||undefined)&&p.pin===(P?.quickPin(b,r,t,true)||undefined));
   }else check(!c);
   return b;
 }
 // Field engagements project the current sheets without a second initiative
 // roll. Only the owning encounter can debit dice and apply a confirmed cast.
 const projected=field?{participant,unit,duration,effect,cast:(b,x)=>{
   const p=preview(b,x);check(!p.reason,p.reason);
   if(x.action==='end-focus')breakFocus(b,active(b));
   else if(/^(pug-|flurry-)/.test(x.action)||x.action==='quick-dash'||actions(b).some(row=>row.id===x.action&&row.change))perform(b,x);
   else cast(b,active(b),x,p);
   return p;
 }}:null;
 return {...(field?{projected}:{}),create,step,reportedStep,validate,owner,actions,psiOptions:psi?.options,preview,replacedFocus,status,visible,ac,primary,ancestryAdvantage,followUps,pokerOptions:F?.options,buffs:b=>casting43?.buffs(b)??[]};
}
const Tactics=createTactics(TacticsMap);
