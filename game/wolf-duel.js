const WolfDuel=(()=>{
 const R=WolfRules;
 const features={
   strike:{id:'strike',name:'Attack',action:'Action'},
   wind:{id:'wind',name:'Second Wind',action:'Bonus action'},
   surge:{id:'surge',name:'Action Surge',action:'Class feature'}
 };
 
 const copy=value=>JSON.parse(JSON.stringify(value));
 const hex=c=>[c.q,c.r];
 // Board identity matters for occupancy, spell targeting and pathfinding.
 // Save only coordinates and rule state. Timers and visual callbacks stay local.
 function snapshot(b){
   const {phase,pop,aim,...duel}=b.duel;
   duel.aim=aim?{id:aim.s.id,slot:aim.slot,cell:aim.cell&&hex(aim.cell)}:null;
   return copy({turn:b.turn,budget:b.budget,current:hex(b.current),wolf:hex(b.wolf),
     route:b.route.map(hex),pins:b.pins.map(hex),locked:b.locked,duel});
 }
 function check(ok){
   if(!ok)throw Error('Invalid saved wolf encounter.');
 }
 const natural=(n,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=0&&n<=max;
 function checkBook(book,maximum=SpellPractice.maximum){
   const P=SpellPractice;
   check(book&&Array.isArray(book.slots)&&book.slots.length===3&&
     book.slots.every((n,i)=>natural(n,maximum[i]))&&Object.hasOwn(P.order,book.sort));
   check(book.filters&&typeof book.filters.available==='boolean');
   for(const f of P.fields){
     const choices=book.filters[f];
     check(Array.isArray(choices)&&new Set(choices).size===choices.length&&choices.every(x=>P.groups[f].includes(x)));
   }
   check(Array.isArray(book.uses)&&book.uses.every(P.get)&&new Set(book.uses).size===book.uses.length&&
     book.counts&&Object.entries(book.counts).every(([id,n])=>P.get(id)&&natural(n)));
 }
 function restore(b,raw){
   const s=copy(raw), d=s.duel;
   function cell(c){
     check(Array.isArray(c)&&c.length===2&&c.every(Number.isSafeInteger));
     const found=b.cellAt(...c);check(found);return found;
   }
   check(d?.wizard===true&&natural(s.turn)&&s.turn>0&&natural(d.hp,d.profile?.maxHp??R.heroMax)&&natural(d.foe,R.wolfMax));
   if(d.profile){
     const p=d.profile;
     check(p.id==='hero'&&['wizard','fighter'].includes(p.cls)&&[5,6].includes(p.level));
     check(natural(p.maxHp)&&p.maxHp&&natural(p.ac)&&p.ac>0&&p.speed===6);
     check(Array.isArray(p.prepared)&&p.prepared.every(SpellPractice.get));
     check(Array.isArray(p.maxSlots)&&p.maxSlots.length===3&&p.maxSlots.every((n,i)=>natural(n,[4,3,3][i])));
     if(d.extra===undefined)d.extra=0;
     const fighter=R.fighter(d);
     check([d.extra,d.wind,d.surge].every(n=>natural(n,fighter?1:0)));
     check(d.doubleDash===undefined||typeof d.doubleDash==='boolean');
     if(d.doubleDash)check(fighter&&!d.surge&&d.dashed&&!d.action);
     if(fighter){
       check(!p.prepared.length&&!p.maxSlots.some(Boolean)&&!d.focus&&!d.light&&!d.guard&&!d.pending&&
         !d.mainSlot&&!d.ownReaction&&!d.slow&&(!d.surge||!d.extra||!d.action)&&
         natural(p.die,10)&&p.die>0&&natural(p.dice,2)&&p.dice>0&&p.crit===19);
     }else{
       check(!d.guard||R.prepared(d,'shield'));
       check(!d.focus||R.prepared(d,d.focus));
     }
   }
   check(natural(d.seed,4294967295)&&natural(d.sequence)&&Array.isArray(d.rolls));
   let prev=0;
   for(const r of d.rolls){
     check(natural(r.command,d.sequence)&&r.command>=prev&&r.command>0&&typeof r.kind==='string'&&
       [4,6,8,10,20].includes(r.sides)&&natural(r.value,r.sides)&&r.value>0);
     prev=r.command;
   }
   checkBook(d.book,d.profile?.maxSlots);
   for(const name of ['action','bonus','reaction','wolfReaction','enemy','light','prone','disengaged',
                     'guard','dodge','dashed','slow','mainSlot','ownReaction'])check(typeof d[name]==='boolean');
   check(['','fly','invisibility'].includes(d.focus)&&(!d.focus||natural(d.expires)&&d.expires>s.turn));
   check(natural(s.budget,R.capacity(d)));
   check(typeof d.note==='string'&&Array.isArray(d.log)&&d.log.length<=100&&
     d.log.every(entry=>typeof entry==='string'&&!/[<>]/.test(entry)));
   const current=cell(s.current),wolf=cell(s.wolf);
   check(current!==wolf&&Array.isArray(s.route)&&Array.isArray(s.pins));
   const route=s.route.map(cell),pins=s.pins.map(cell);
   check(route.length*(d.prone?2:1)<=s.budget&&natural(s.locked,route.length));
   check(route.every((c,i)=>c!==wolf&&R.distance(c,i?route[i-1]:current)===1));
   let index=-1;
   for(const pin of pins){index=route.indexOf(pin,index+1);check(index>=0)}
   check(index+1===s.locked);
   for(const c of b.cells)c.block=c===wolf;
   Object.assign(b,{current,wolf,turn:s.turn,budget:s.budget,route,pins,locked:s.locked,goal:null,duel:d});
   d.phase=d.pop=null;
   check(!d.enemy||d.pending!==null||!d.hp);
   if(d.pending!==null){
     const p=d.pending,a=p.attack;
     check(d.hp&&d.foe&&p.kind==='reaction'&&d.aim===null&&R.distance(current,wolf)===1&&a?.hit===true&&
       typeof a.label==='string'&&!/[<>]/.test(a.label)&&natural(a.total,25)&&a.total>=R.ac(d)&&
       a.crit===(a.total===25)&&p.slot>0&&R.shieldSlot(b,a)===p.slot);
     check(d.enemy?!route.length&&!p.cost&&a.total<R.ac(d)+5:
       route.length&&!d.wolfReaction&&R.distance(route[0],wolf)>1&&p.cost===(d.prone?2:1));
     // Reconstruct the original attack from its recorded d20s, never by
     // consuming the die stream again. This also checks advantage and AC.
     const draws=d.rolls.filter(r=>r.command===d.sequence);
     const expected=R.attackRoll(b,()=>{
       const r=draws.shift();
       check(r?.sides===20&&r.kind===(d.enemy?'bite':'opportunity'));
       return r.value;
     });
     check(!draws.length&&Object.keys(expected).every(k=>expected[k]===a[k]));
     d.phase=reaction(d,p);
   }else if(d.aim!==null){
     const a=d.aim,feature=Object.hasOwn(features,a.id);
     const spell=feature?features[a.id]:SpellPractice.get(a.id);
     check(spell&&(feature?(a.slot===0&&!R.featureReason(b,a.id)):!R.ready(b,spell,a.slot)));
     const target=a.cell===null?null:cell(a.cell);
     check(target?R.target(b,spell,target):R.aimed(a.id));
     d.aim={s:spell,slot:a.slot,cell:target};
   }
   return b;
 }
 function validate(saved){restore(encounter(),saved);return true}
 function reaction(d,{attack,slot}){
   const blocks=!attack.crit&&attack.total<R.ac(d)+5;
   const hint=blocks?'Shield will block this hit.':'Shield helps later but this bite still hits.';
   return {kind:'reaction',duration:Infinity,elapsed:0,progress:0,slot,blocks,
     note:'Wolf rolled '+attack.total+'. '+hint};
 }
 
 
 
 
 
 return {snapshot,validate};
})();
