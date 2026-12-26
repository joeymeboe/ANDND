// Trusted current-creator adapter. Only the session supplies s, sheets and sight.
// Neither the client nor a saved grant can supply an account, capability or price.
const Grant74=(()=>{
 'use strict';
 const {definition:d,registry,contract,policies}=Terms74;
 const [entry]=registry;
 const unit=d.priceUnit, origin='campaign.local', grant='grant.power';
 const roles=['hero','ally'], ref=k=>'party.'+k;
 function check(v,why){if(!v)throw Error(why)}
 const mark=value=>Area.hash(JSON.stringify(Core74.inputs.ordered(value)));
 function party(draft,values={}){
   check(draft?.creator===2 && draft.ally?.creator===2,'Current creator required');
   Characters.house43.checkParty(draft);
   const team=Characters.creator2.members(draft,values);
   for(const k of roles)check(team[k]?.id===k && team[k].level===1,'Unknown party member');
   return team;
 }
 function learned(a){
   if(a.cls!=='mystic')return null;
   const profile=Characters.profile(a), sheet=profile.mystic;
   const row=sheet.learning.origins.find(t=>t.id===entry.parent);
   const field=row && (row.via==='replacement'?'mystic-to':'mystic-'+row.via);
   if(!row||row.level>a.level||!entry.fields.includes(field)||!sheet.learning.disciplines.includes(entry.parent)||
      !sheet.powers.some(p=>p.id===entry.parent&&p.supported.includes(entry.mode))||
      a.subclass==='unbound'&&a.level<3)return null;
   const source=row.level===1?a:a.advances?.[row.level-2];
   if(!source?.picks?.[field]?.includes(entry.parent))return null;
   return {field,limit:sheet.limit,total:profile.resourceLimits.psi.max};
 }
 const vocabulary=[{id:d.unit,dimension:'body.health',perWhole:1},{id:'roll.point',dimension:'roll.score',perWhole:1},
   {id:unit,dimension:'mind.effort',perWhole:1},{id:'space.foot',dimension:'space.distance',perWhole:1}];
 const binding={rules:mark(policies),vocabulary:mark({vocabulary,contract}),definitions:mark(registry),
   contentGeneration:mark({pack:Terms74.content,instants:Terms74.instants,catalog:Sources74}),journalGeneration:Terms74.generation};
 function measurement(at,actor,id,stamp,observed){
   const {source,destination,line,cover}=observed;
   const query={id:'query.view',at,observer:actor,capability:actor,subject:id,fact:'space.visible',
     sort:{domain:'type.boolean',shape:'flag'}};
   const proof={id:'witness.view',at,observer:actor,authority:'world',visibility:'observed',proof:mark({stamp,query,observed})};
   const fact={query:query.id,witness:proof.id,answer:{kind:'known',value:{kind:'flag',value:true}}};
   return {at,observer:actor,from:actor,to:id,unit:'space.foot',source,destination,line,cover,
     sight:{query,witness:proof,fact}};
 }
 function context(s,team,world){
   const k=s.actor,a=team[k],actor=ref(k),learn=learned(a);
   if(!learn||s.hp[k]<1||s.ended)return null;
   const remaining=s.psi[k], actions=s.turn?.actions??1;
   const state={accounts:[{id:d.currency,owner:actor,remaining:{atoms:remaining,unit}}],
     actions,pools:s.pools,timers:[]};
   const at=mark(state),session=s.id,head={binding,origin,digest:at,session,revision:s.rev};
   const scope={actor,origin,session,head,authorized:true,spent:s.spent,windows:[]};
   const choice={holder:actor,issuer:entry.issuer,edition:entry.edition,field:learn.field,parent:entry.parent,
     mode:entry.mode,at,effective:true};
   const record={id:grant,definition:d.id,holder:actor,source:d.source,witness:'proof.option'};
   const witness={id:record.witness,observer:actor,at,authority:'rules',visibility:'observed',
     proof:mark({head,choice,grant:record,level:a.level})};
   const roster={actor,level:a.level,tick:s.clock,rest:null,inventory:[],
     grants:[{active:true,id:grant,record,until:null}],
     earned:[{actor,id:'grant.learned',present:true,source:d.source}],
     accounts:[{id:d.currency,limit:learn.limit,total:learn.total,remaining,unit,owner:actor,lastRest:null,recover:'rest.full'}]};
   const stamp=mark({session,actor,rev:s.rev,clock:s.clock,location:s.place,positions:s.positions,binding,
     balances:s.psi,hp:s.hp,at,turn:s.turn,party:s.draft});
   const tag='r'+stamp.slice(0,32), offer='offer.'+tag;
   const control={action:{actor,at,available:actions>0,id:offer,instance:'effect.'+tag,kind:d.timing},
     turn:{id:offer,actor,remaining:actions,apply:'benefit.apply',debit:'pool.debit',milestone:'stage.cost',spend:'turn.spend'},
     occurrence:{id:'event.'+tag,kind:'event.benefit',order:s.rev+1,phase:'phase.before',priority:0}};
   const targets=[], entities=[];
   for(const slot of roles){
     const id=ref(slot),self=slot===k, observed=self?null:world.trace(s,k,slot);
     const visible=self||observed?.visible===true;
     entities.push({active:true,family:'body.creature',id,origin,visible});
     if(!visible)continue;
     const target={id,type:d.target,eligible:true};
     if(!self){
       target.measurement=measurement(at,actor,id,stamp,observed);
     }
     targets.push(target);
   }
   const codec={contract,scope:{observer:actor,at,origin,entities,units:vocabulary,visible:[]}};
   const owner={scope,codec,state,roster,choice,grant,witness,registry,definition:d,policies,control,targets,previous:null};
   return {owner,stamp,select:{at,offer,id:'cmd.'+tag,price:null,target:null,back:false}};
 }
 function menu(ctx,price=null,target=null){
   return ctx?Core74.controls(null,{owner:ctx.owner,selection:{...ctx.select,price,target}}):{status:'unavailable'};
 }
 function select(ctx,price,target){
   const row=menu(ctx,price,target);
   check(row.status==='selected','That choice is unavailable');
   const request={kind:'decision',command:{...row.command,reply:'select'}};
   const result=Core74.journal(null,{owner:ctx.owner,request,stored:null});
   check(result.status==='unpaid','Could not prepare this choice');
   return {stamp:ctx.stamp,stored:result.stored,recovery:result.recovery};
 }
 function settle(ctx,pending,answer){
   check(ctx && pending && pending.stamp===ctx.stamp,'Choice expired');
   const {stored,recovery}=pending,owner={...ctx.owner,recovery};
   check(['confirm','cancel','resume'].includes(answer),'Unexpected answer');
   const reply=answer==='resume'?null:{kind:'decision',command:{...stored.request.command,reply:answer}};
   const r=Core74.finishchoice(null,{owner,stored,reply});
   check(r.status===({confirm:'replace',cancel:'discard',resume:'unpaid'})[answer],'Decision not current');
   if(answer!=='resume')check(mark(r.condition)===mark({head:owner.scope.head,anchor:recovery.anchor}),'Wrong payment condition');
   return r;
 }
 return Object.freeze({party,learned,mark,context,menu,select,settle,binding,vocabulary,measurement});
})();
