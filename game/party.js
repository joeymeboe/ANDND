// One authoritative actor record per member. The two old resource fields are
// compatibility projections for Bell Lane. Reject a snapshot if they disagree.
const Party=(()=>{
 'use strict';
 const C=Characters;
 const check=(ok,msg='Invalid party record.')=>{if(!ok)throw Error(msg)};
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const nat=x=>Number.isSafeInteger(x)&&x>=0;
 const copy=x=>JSON.parse(JSON.stringify(x));
 const ids=a=>Array.isArray(a)&&(same(a,['hero'])||same(a,['hero','ally']));
 const signed=n=>(n<0?'−':'+')+Math.abs(n);
 const clue='Mara keeps glancing at the wall. There’s a way around the wolf.';
 const miss='I couldn’t read her expression.';
 
 function project(s){
   const a=s.actors.hero;
   s.hp=a.hp;
   s.book={...s.book,slots:a.slots.slice()};
 }
 
 function attach(original,hero){
   const s=copy(original);
   check(s.version===1);
   if(!hero)hero={...C.legacy(),hp:s.hp,slots:s.book.slots.slice()};
   Object.assign(s,{version:2,actors:{hero},members:['hero'],invitation:'open',insight:null,
     camp:{hours:0,lastLong:null,history:[],healing:false},milestone:null});
   project(s);
   if(s.scene==='fight')Object.assign(s.battle.duel,{profile:C.profile(hero),wind:hero.wind,surge:hero.surge,extra:0});
   if(s.story===3)award(s);
   return s;
 }
 // Upgrade on a safe scene, never by rewriting either generation during load.
 function upgrade(original){
   if(original.version>=3||original.scene==='fight'||original.scene==='bypass')return original;
   check(original.version===2);
   const s=copy(original);
   s.version=3;
   for(const a of Object.values(s.actors)){
     a.potions=1;
     a.dead=a.hp===0;
   }
   // A v2 withdrawal can be pending acknowledgement or already on the street.
   // Conservatively keep the gate on a spent approach, even for an unhurt wolf.
   const gate=s.withdrawals>0||s.foe!==WolfRules.wolfMax;
   s.approach=gate?'gate':null;
   s.enemies=gate?{wolf:s.foe}:null;
   return s;
 }
 const canHeal=a=>a.hitDice>0&&a.hp<C.profile(a).maxHp;
 
 
 
 function validate(s){
   const a=s.actors.hero,c=s.camp;
   const current=s.version>=3, fighting=current&&s.scene==='fight';
   const fallen=current&&s.invitation==='fallen';
   check(ids(s.members)&&(fallen||['open','declined','joined','waiting'].includes(s.invitation)));
   check(s.members.includes('ally')===(s.invitation==='joined'));
   check(!!s.actors.ally===(fallen||['joined','waiting'].includes(s.invitation)));
   check(Object.keys(s.actors).length===(s.actors.ally?2:1));
   if(s.actors.ally){
     const ally=s.actors.ally;
     check(ally.cls!==a.cls&&!ally.legacy);
     if(!(fighting&&s.members.includes('ally'))&&s.result!=='defeat')
       check(fallen?ally.dead:ally.hp>0);
     if(fallen)check(ally.dead);
   }
   for(const [id,actor] of Object.entries(s.actors)){
     check(['hero','ally'].includes(id)&&actor.id===id);
     C.validate(actor);
     if(current){
       check([0,1].includes(actor.potions)&&typeof actor.dead==='boolean'&&(!actor.dead||actor.hp===0));
       if(actor.hp===0&&!actor.dead)check(fighting&&s.members.includes(id)||s.result==='defeat');
     }
     check(actor.level===(s.milestone?.claimed.includes(id)?6:5));
   }
   check(a.hp===s.hp&&same(a.slots,s.book.slots),'Sheet and quest disagree.');
   if(s.scene==='fight'&&!current){
     const d=s.battle.duel;
     check(same(d.profile,C.profile(a))&&d.wind===a.wind&&d.surge===a.surge,'Wrong actor or resources on the board.');
   }
   if(s.insight!==null){
     const r=s.insight;
     check(Object.hasOwn(s.actors,r.actorId)&&nat(r.die)&&r.die>=1&&r.die<=20&&r.dc===12&&
       r.bonus===C.skill(s.actors[r.actorId],'Insight')&&r.total===r.die+r.bonus&&r.passed===(r.total>=r.dc),
       'Invalid conversation check.');
   }
   check((s.milestone!==null)===(s.story===3));
   if(s.milestone){
     const m=s.milestone;
     // Eligibility is the roster at the report. A later patrol death cannot
     // revoke a level or make the earned milestone disappear on reload.
     check(m.id===s.run+'/report'&&ids(m.eligible)&&m.eligible.every(id=>Object.hasOwn(s.actors,id)&&(!s.actors[id].dead||s.world?.patrol))&&
       Array.isArray(m.claimed)&&new Set(m.claimed).size===m.claimed.length&&m.claimed.every(id=>m.eligible.includes(id)));
   }
   check(nat(c.hours)&&(c.lastLong===null||nat(c.lastLong)&&c.lastLong<=c.hours)&&
     Array.isArray(c.history)&&typeof c.healing==='boolean');
   let last=0;
   for(const r of c.history){
     check(ids(r.members)&&r.members.every(id=>Object.hasOwn(s.actors,id))&&nat(r.at)&&
       (r.at>last||s.version===4&&r.kind==='waitNight'&&r.at===last)&&r.at<=c.hours&&['shortRest','longRest','waitNight'].includes(r.kind));
     last=r.at;
     check(Array.isArray(r.dice)&&r.dice.every(d=>r.kind==='shortRest'&&r.members.includes(d.actorId)&&
       nat(d.die)&&d.die>0&&d.die<=C.profile(s.actors[d.actorId]).hitDie&&nat(d.healed)));
   }
   const latestLong=c.history.findLast(r=>r.kind==='longRest');
   if(latestLong)check(c.lastLong===latestLong.at);
   if(c.healing)check(s.scene==='street'&&!s.walk&&c.history.at(-1)?.kind==='shortRest'&&
     same(s.members,c.history.at(-1).members)&&s.members.some(id=>canHeal(s.actors[id])));
   check(s.receipts.every(r=>!Object.hasOwn(r,'actorId')||Object.hasOwn(s.actors,r.actorId)||r.run!==s.run||
     current&&r.kind==='tactic'&&['wolf','wolf2'].includes(r.actorId)));
 }
 return {attach,upgrade,validate,signed};
})();
