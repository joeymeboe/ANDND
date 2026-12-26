// All writes originate in reduce(), for the phone and the independent local replica.
// The UI supplies intent only. A worker mints the seed and campaign ID at creation.
function Session74(data,edition){
 'use strict';
 const G=Grant74, {mark}=G, world=World74(data), pair=['hero','ally'];
 const focus=Catalog74.focus;
 const both=f=>Object.fromEntries(pair.map(k=>[k,f(k)]));
 const check=(ok,why='Invalid decision')=>{if(!ok)throw Error(why)};
 const same=(a,b)=>mark(a)===mark(b);
 const flip=k=>k==='hero'?'ally':'hero';
 const who=k=>k==='enemy'?'creature.enemy':'party.'+k;
 const match=(o,fields)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join()===fields.split(' ').sort().join();
 const cache=new Map();
 function team(s){
   let key=mark(s.draft);
   if(!cache.has(key)){
     cache.clear();
     const members=G.party(s.draft);
     cache.set(key,both(k=>({a:members[k],p:Characters.profile(members[k])})));
   }
   return cache.get(key);
 }
 const context=s=>G.context(s,both(k=>team(s)[k].a),world);
 function start({draft,id,seed}){
   check(/^play\.p[a-f0-9]{32}$/.test(id)&&/^[a-f0-9]{64}$/.test(seed),'Invalid new campaign');
   const actors=G.party(draft);
   const s={id,seed,draft,serial:0,rev:0,clock:0,actor:'hero',hp:both(k=>actors[k].hp),
     psi:both(k=>actors[k].resources.psi??0),pools:[],spent:[],focus:both(()=>null),pending:null,turn:null,ended:false,
     done:[],visited:[],facts:{...data.initial},witnesses:{},log:[],draws:0,format:'dev74.session.1',edition,
     lineage:mark({id,draft,seed,edition}),last:null};
   world.start(s);
   return s;
 }
 function validate(s){
   check(s?.format==='dev74.session.1' && same(s.edition,edition),'Unsupported development save. Kept unchanged.');
   const people=team(s),m=world.map(s.place);
   check(pair.includes(s.actor)&&s.visited.includes(s.place)&&s.serial>=s.rev&&s.serial>=0);
   check(match(s.focus,'hero ally')&&(!s.turn||[0,1].includes(s.turn.bonus)),'Invalid focus state');
   for(const k of pair){
     focus.active(s,people[k]);
     check(m.points.has(String(s.positions[k]))&&s.hp[k]>=0&&s.hp[k]<=people[k].p.maxHp);
     check(Number.isSafeInteger(s.psi[k])&&s.psi[k]>=0&&s.psi[k]<=(people[k].a.resources.psi??0),'Account mismatch');
   }
   check(String(s.positions.hero)!==String(s.positions.ally));
   if(s.turn)check(s.turn.order.includes(s.actor)&&s.turn.foe.hp>0&&m.points.has(String(s.positions.enemy)));
   if(s.pending)G.settle(context(s),s.pending,'resume');
   return s;
 }
 const pool=(s,k)=>s.pools.find(row=>row.effect.subject===who(k));
 const log=(s,line)=>{s.log.push(line)};
 function roll(s,faces){
   check(Number.isSafeInteger(faces)&&faces>0);
   let n;
   do{n=parseInt(Area.hash(s.seed+'.'+s.draws++).slice(0,8),16)}while(n>=Math.floor(4294967296/faces)*faces);
   return 1+n%faces;
 }
 const ordered=['begin','act','hit','harm','end'].map(op=>({id:'combat.'+op,op}));
 const frame=(s,observer=s.actor)=>Core74.records(Terms74.contract,{observer:who(observer),origin:'campaign.local',
   at:mark({id:s.id,rev:s.rev}),units:G.vocabulary,visible:[],entities:[...pair,'enemy'].map(k=>({
     id:who(k),family:'body.creature',origin:'campaign.local',active:true,visible:true}))});
 function event(s,op,k,t){
   return {id:'event.r'+s.rev+'-'+s.turn.sequence++,kind:'combat.'+op,phase:'phase.before',priority:0,
     order:s.rev,source:who(k),subject:who(t),cause:'turn.t'+s.rev,status:'committed'};
 }
 function apply(s,op,k,t,body){
   const b=s.turn;
   const out=Core74.bridge(frame(s),{initial:b.history,bindings:ordered,events:[{event:event(s,op,k,t),at:s.clock,body}]});
   b.history=out.state;
   for(const a of b.history.actors){
     if(a.side==='enemy')b.foe.hp=a.hp;
     else{
       const key=a.id.slice(6);
       s.hp[key]=a.hp;
       if(a.hp===0)s.focus[key]=null;
     }
   }
   return out.facts;
 }
 function near(s,k,t){
   return world.adjacent(s,s.positions[k],t);
 }
 function threshold(s,k,t,policy,bonus,dc){
   const e={...event(s,'act',k,t),status:'proposed'},request='draw.r'+s.draws, issuer='session.roll';
   const score=atoms=>({unit:'roll.point',atoms}),d20=roll(s,20);
   const ticket={event:e.id,request,issuer,proof:mark({e,request,d20,head:s.lineage})};
   const sample={id:'sample.r'+s.draws,request,issuer,result:{kind:'measure',value:score(d20)},proof:ticket.proof};
   const result=Core74.checks(frame(s),{policy,unit:'roll.point',event:e,
     side:{higher:0,lower:0,modifiers:[score(bonus)],rolls:[{ticket,sample}]},against:score(dc)},
     {values:Core74.values,policies:Terms74.policies});
   return {result,d20};
 }
 function actions(s){
   if(!s.turn||s.ended)return [];
   return immediateActions(s,team(s)[s.actor],world,frame(s),mark({id:s.id,rev:s.rev}));
 }
 function cast(s,k,q){
   const choice=actions(s).find(v=>v.id===q.id&&v.target===q.target&&v.types.includes(q.damage));
   check(choice,'This ability or target is no longer available.');
   const b=s.turn, t=q.target, enemy=b.foe;
   const bonus=DMRules.mod(enemy.scores[choice.save]);
   check(Number.isSafeInteger(bonus),'Missing save');
   b.actions--;
   const {d20,result}=threshold(s,k,t,choice.policy,bonus,choice.dc);
   apply(s,'act',k,t,{});
   const label=team(s)[k].a.name+' → '+enemy.name+' · '+choice.label+' · '+choice.save.toUpperCase()+
     ' save '+d20+(bonus<0?' − ':' + ')+Math.abs(bonus)+' = '+result.primary.total+' vs DC '+choice.dc;
   if(result.outcome==='pass'){log(s,label+' · Saved');return}
   check(result.outcome==='fail','Unsupported save');
   const rolls=Array.from({length:choice.count},()=>roll(s,choice.die));
   const amount=rolls.reduce((a,b)=>a+b,0);
   harm(s,k,t,amount,label+' · Failed · '+choice.count+'d'+choice.die+' ('+rolls.join(' + ')+')',q.damage,true);
 }
 function attack(s,k,t){
   const b=s.turn,players=team(s);
   check(b.actions>0&&near(s,k,t),'Move next to the target');
   const item=k==='enemy'?b.foe:players[k].p;
   const foe=t==='enemy'?b.foe:players[t].p;
   const weapon=k==='enemy'?item.weapon:item.weapon??item.primary?.name;
   const dice=k==='enemy'?/^(\d+)d(\d+)([+-]\d+)?$/.exec(item.damage):null;
   const [count,die,bonus]=dice?[Number(dice[1]),Number(dice[2]),Number(dice[3]||0)]:[item.dice,item.die,item.damage];
   check([item.attack,foe.ac,count,die,bonus].every(Number.isSafeInteger),'Unsupported weapon');
   b.actions--;
   const {d20,result}=threshold(s,k,t,'roll.attack',item.attack,foe.ac);
   const label=(k==='enemy'?item.name:players[k].a.name)+' → '+(t==='enemy'?foe.name:players[t].a.name)+
     ' · '+weapon+' · '+d20+' '+(item.attack>=0?'+ ':'− ')+Math.abs(item.attack)+' = '+result.primary.total;
   apply(s,'act',k,t,{});
   if(result.outcome==='fail'){log(s,label+' · Miss');return}
   const crit=result.outcome==='critical';
   const rolls=Array.from({length:count*(crit?2:1)},()=>roll(s,die));
   apply(s,'hit',k,t,{});
   harm(s,k,t,bonus+rolls.reduce((n,x)=>n+x,0),label+(crit?' · Critical':' · Hit'),item.damageType);
 }
 function harm(s,k,t,rolled,label,type='',talent=false){
   const b=s.turn, people=team(s);
   const {bonus,resist,total:damage}=focus.damage(s,people[k],people[t],type,rolled,talent);
   if(bonus)label+=' + '+bonus+' focus';
   if(resist)label+=' · Resisted';
   const shield=pool(s,t),absorbed=Math.min(shield?.remaining.atoms??0,damage);
   if(shield){
     shield.remaining.atoms-=absorbed;
     if(!shield.remaining.atoms)s.pools=s.pools.filter(p=>p!==shield);
   }
   if(damage>absorbed)apply(s,'harm',k,t,{amount:damage-absorbed});
   log(s,label+' · '+damage+(type?' '+type:'')+' damage'+(absorbed?' · '+absorbed+' absorbed':''));
   if(b.foe.hp===0){
     apply(s,'end',k,t,{id:b.id,award:true,side:'enemy'});
     s.actor=b.returnTo;
     if(!s.hp[s.actor])s.actor=flip(s.actor);
     delete s.positions.enemy;s.turn=null;
     log(s,'Victory · '+b.foe.name);
   }
 }
 function next(s){
   const b=s.turn;
   for(let n=0;n<7;n++){
     if(!s.hp.hero&&!s.hp.ally){s.ended=true;log(s,'Defeat');return}
     b.cursor=(b.cursor+1)%b.order.length;
     if(!b.cursor){b.round++;s.clock+=6}
     const k=b.order[b.cursor];
     b.actions=1;b.bonus=1;
     if(k!=='enemy'){
       if(!s.hp[k])continue;
       s.actor=k;b.feet=team(s)[k].p.speed*5;
       return;
     }
     const plan=world.meleeRoute(s,'enemy',pair);
     if(plan){
       for(const step of plan.route){
         if(step.total>b.foe.speed)break;
         s.positions.enemy=step.at;
       }
       if(near(s,'enemy',plan.target))attack(s,'enemy',plan.target);
     }
   }
   throw Error('No turn available');
 }
 function encounter(s,foe){
   const actors=team(s),m=world.map(s.place);
   const cells=m.steps(s.positions[s.actor]).filter(p=>!pair.some(k=>String(s.positions[k])===String(p)));
   cells.sort((a,b)=>distance(a)-distance(b));
   function distance(a){const q=s.positions[flip(s.actor)];return Math.max(Math.abs(a[0]-q[0]),Math.abs(a[1]-q[1]))}
   check(cells.length,'No free enemy space');
   s.positions.enemy=cells[0];
   const init=[...pair,'enemy'].map(k=>({k,n:roll(s,20)+(k==='enemy'?DMRules.mod(foe.scores.dex):actors[k].p.mods.dex)}));
   const order=init.sort((a,b)=>b.n-a.n).map(q=>q.k);
   const history={actors:[...pair.map(k=>({id:who(k),side:'party',hp:s.hp[k],max:actors[k].p.maxHp})),
     {id:who('enemy'),hp:foe.hp,max:foe.hp,side:'enemy'}],turn:null,tick:s.clock,effects:[],opened:[],awards:[],history:[]};
   s.turn={id:'encounter.r'+s.rev,sequence:0,history,order,foe,returnTo:s.actor,cursor:-1,round:0};
   apply(s,'begin',s.actor,'enemy',{id:s.turn.id,order:order.map(who)});
   next(s);
 }
 function head(s){return mark(s)}
 const shapes={use:'op id',walk:'op at',control:'op',select:'op price target',confirm:'op decision',cancel:'op decision',
   cast:'op id target damage',attack:'op',end:'op',rest:'op',focus:'op id'};
 // A route is a read, never a pre-execution of an encounter or a grant.
 function plan(s,at,q){
   check(at===head(s),'Stale campaign head');
   check(['use','walk'].includes(q?.op)&&match(q,shapes[q.op]),'Invalid destination');
   return world.approach(s,q);
 }
 function reduce(old,request){
   check(match(request,'at id action')&&/^input\.n[a-z0-9-]{1,72}$/.test(request.id),'Bad command');
   validate(old);
   check(request.at===head(old)&&!old.ended,'Stale campaign head');
   const q=request.action;
   check(Object.hasOwn(shapes,q?.op)&&match(q,shapes[q.op]),'Invalid intent');
   const s=structuredClone(old), k=s.actor;
   const paid={},before=s.log.length;
   let route=[],condition=null,owner=null;
   if(s.pending){
     check(['confirm','cancel'].includes(q.op)&&q.decision===s.pending.recovery.anchor.decision,'Answer the pending choice');
     const ctx=context(s),r=G.settle(ctx,s.pending,q.op);
     condition=r.condition;
     if(r.status==='replace'){
       const a=r.change, {transaction,receipt}=a.stored;
       check(receipt.revision===s.rev+1&&receipt.command===s.pending.stored.request.command.id);
       const amount=s.pending.stored.quote.benefit,price=s.pending.stored.quote.price;
       const recipient=transaction.request.command.options[2].slice(6);
       check(pair.includes(recipient)&&a.state.accounts[0].remaining.atoms===s.psi[k]-price);
       s.psi[k]=a.state.accounts[0].remaining.atoms;s.pools=a.state.pools;s.spent=a.spent;
       check(pool(s,recipient)?.remaining.atoms===amount);
       if(s.turn){s.turn.actions=a.state.actions;apply(s,'act',k,recipient,{})}
       else s.clock+=6;
       s.last=a;owner=ctx.owner;
       paid.row={transaction,receipt,outbox:a.outbox};
       log(s,team(s)[k].a.name+' → '+team(s)[recipient].a.name+' · Exaltation · '+amount+' temporary HP · '+price+' psi');
     }
     s.pending=null;
   }else if(q.op==='select'){
     check(pair.includes(q.target),'Unknown target');
     s.pending=G.select(context(s),q.price,who(q.target));
   }else if(q.op==='focus'){
     const pick=focus.choose(s,team(s)[k],q.id);
     if(s.turn)apply(s,'act',k,k,{});
     log(s,team(s)[k].a.name+' · Psychic Focus · '+pick.label+' · '+pick.effects);
   }else if(q.op==='walk'){
     route=world.walk(s,q.at);
     check(route.length,'Already there');
   }else if(s.turn){
     if(q.op==='cast')cast(s,k,q);
     else if(q.op==='attack')attack(s,k,'enemy');
     else{check(q.op==='end','In combat');next(s)}
   }else if(q.op==='use'){
     const row=world.use(s,q.id);route=row.route;log(s,row.line);
     if(row.foe)encounter(s,row.foe);
   }else if(q.op==='control'){
     check(s.hp[flip(k)]>0,'That character is unconscious');
     s.actor=flip(k);
   }else if(q.op==='rest'){
     const people=team(s);
     s.focus=both(()=>null);
     s.clock+=8*3600;s.pools=s.pools.filter(p=>p.effect.expiry!==Terms74.definition.expiry);
     for(const a of pair){s.hp[a]=people[a].p.maxHp;s.psi[a]=people[a].a.resources.psi??0}
     log(s,'Long rest · Psi restored and temporary protection expired.');
   }else throw Error('No matching action');
   if(q.op!=='select')s.rev++;
   s.serial++;s.lineage=mark([old.lineage,request]);
   const packet={id:request.id,parent:request.at,serial:s.serial,request,condition,
     after:head(s),row:paid.row??null,lines:s.log.slice(before)};
   return {state:validate(s),packet,route,owner};
 }
 function view(s){
   const k=s.actor,members=team(s),ctx=s.pending?null:context(s);
   const choices=G.menu(ctx).choices??[];
   const powers=choices.map(p=>({...p,targets:G.menu(ctx,p.choice).targets.map(t=>t.slice(6))}));
   const pending=s.pending && {decision:s.pending.recovery.anchor.decision,target:s.pending.stored.request.command.options[2].slice(6),
     price:s.pending.stored.quote.price,benefit:s.pending.stored.quote.benefit};
   const actors=both(id=>({id,name:members[id].a.name,cls:members[id].a.cls,hp:s.hp[id],max:members[id].p.maxHp,psi:s.psi[id],
     focus:focus.active(s,members[id]),role:members[id].a.cls,gear:members[id].a.inventory.filter(v=>v.equipped).map(v=>v.type),temp:pool(s,id)?.remaining.atoms??0}));
   const t=s.turn;
   return {head:head(s),id:s.id,rev:s.rev,serial:s.serial,actor:k,actors,place:s.place,name:world.name(s.place),
     positions:s.positions,options:world.visible(s),focus:focus.options(s,members[k]),instants:actions(s),powers,pending,earned:!!G.learned(members[k].a),log:s.log,ended:s.ended,
     turn:t&&{order:t.order,round:t.round,bonus:t.bonus,actions:t.actions,feet:t.feet,foe:t.foe,enemyMax:t.history.actors.at(-1).max,canHit:near(s,k,'enemy')}};
 }
 // Validate one effect row at its exact campaign boundary. Non-effect commands
 // also pass reduce() on the replica, so movement and the clock may intervene.
 function delivery(before,step,accepted=null,ack=null){
   const row=step.packet.row;
   if(!row)return null;
   const base=row.transaction.base,bytes=JSON.stringify(Core74.inputs.ordered([row]));
   const transfer={id:'sync.n'+step.packet.serial,session:base.session,origin:base.origin,base:base.digest,
     through:row.receipt.after,rows:[row.receipt.command],offset:bytes.length,bytes:bytes.length,digest:Area.hash(bytes)};
   return Core74.prefix(frame(before),{queue:[row],transfer,
     server:{base,verified:true,entries:[accepted?{accepted}:{owner:step.owner}]},ack});
 }
 function reproduce(before,packet){
   const step=reduce(before,packet.request);
   check(same(step.packet,packet),'Replica divergence');
   if(packet.row)check(delivery(before,step).status==='validated','Effect refused by replica');
   return step;
 }
 function accept(before,step,remotePacket){
   check(same(step.packet,remotePacket),'Invalid receipt');
   if(!step.packet.row)return null;
   const reply=delivery(before,step,remotePacket.row);
   check(reply.status==='resend'&&delivery(before,step,remotePacket.row,reply.ack).status==='acknowledged','Receipt mismatch');
   return reply.ack;
 }
 return Object.freeze({start,validate,head,plan,reduce,view,reproduce,accept});
}
