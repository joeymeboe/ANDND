'use strict';
const {fixture,act,enemy,assert,eq,copy,C,K,cold}=require('./pugilist44-board.cjs');
const P=require('../game/pugilist44.js'),bad=fn=>assert.throws(fn);
const end=act('end'),auto={kind:'auto'},answer=accept=>({kind:'react',accept});
const one=id=>act('pug-'+id),aim=id=>enemy('pug-'+id);
const multi=(k,n=1)=>({kind:'act',aim:{action:'pug-'+k,targets:Array(n).fill('guardian')}});
const rolls=(a,b,k)=>b.rolls.slice(a.rolls.length).filter(r=>r.kind===k);
const at=(b,k='hero')=>b.units[k];
const has=(T,b,id)=>T.actions(b).some(c=>c.id==='pug-'+id&&!c.reason);
for(const [id,seed] of [['hero',1356],['ally',123]]){
 const {T,b,step,validate}=fixture('arena-royale',5,{seed,id}),a=at(b,id);
 eq(T.owner(b),id);
 bad(()=>step(b,aim('jab')));bad(()=>step(b,multi('one-two')));
 const plan=step(b,{...one('brace'),kind:'aim'});
 const cancel=step(plan,{kind:'cancel'});eq(at(cancel,id).resources,a.resources);
 eq(at(cancel,id).pugilist.tempHp,0);
 const brace=step(plan,{kind:'confirm'}),u=at(brace,id);
 eq(u.resources.moxie,2);assert(!u.bonus&&u.action);
 const [die]=rolls(b,brace,'brace-up');
 eq(die.sides,8);eq(u.pugilist.tempHp,die.value+5+a.profile.mods.con);
 bad(()=>step(brace,one('brace')));
 const over=copy(brace);at(over,id).resources.moxie=4;bad(()=>validate(over));
 const dash=step(b,one('dash'));
 eq(at(dash,id).move,2*a.move);eq(at(dash,id).resources.moxie,2);
 const first=step(b,enemy('strike')),next=step(first,enemy('strike'));
 eq([at(first,id).extra,at(next,id).extra],[1,0]);
 bad(()=>step(next,enemy('strike')));
 const strike=step(next,aim('jab'));assert(!at(strike,id).bonus);
 eq(at(strike,id).resources.moxie,3);
 const pair=step(next,multi('one-two'));
 eq(rolls(next,pair,'attack').length,2);eq(at(pair,id).resources.moxie,2);
 bad(()=>step(next,multi('one-two',3)));
 eq(at(step(next,aim('clinch')),id).resources.moxie,3);
 const actAs=step(b,one('persona'));
 assert(at(actAs,id).pugilist.persona&&!at(actAs,id).bonus);
 const deep=step(b,one('dig'));
 eq(at(deep,id).pugilist.deep,60);
 eq(at(deep,id).pugilist.exhaustion,0);
}
{
 const {b,T,step}=fixture('sweet-science',1);
 assert(!has(T,b,'brace')&&!has(T,b,'dig')&&!has(T,b,'haymaker'));
 const regular=step(b,enemy('strike'));assert(has(T,regular,'jab'));
 bad(()=>step(regular,enemy('strike')));
 const heavy=fixture('sweet-science',5,{kit:{'gear-primary':['greatclub'],'gear-ready':['greatclub']}});
 const regularHit=heavy.step(heavy.b,enemy('strike'));
 for(const id of ['jab','clinch','grapple'])bad(()=>heavy.step(regularHit,aim(id)));
 assert(has(heavy.T,regularHit,'one-two'));
 const empty=fixture('sweet-science',2,{edit:a=>a.resources.moxie=0});
 bad(()=>empty.step(empty.b,one('dash')));
 bad(()=>empty.step(empty.b,one('brace')));
 const stunned=copy(b);stunned.units.hero.pugHaymaker=true;
 bad(()=>P.create({}).validate(stunned,stunned.units.hero));
}
{
 const {b,T,step}=fixture('sweet-science',5,{seed:1358});
 const result=step(b,aim('haymaker'));
 eq(rolls(b,result,'attack').length,2);eq(rolls(b,result,'damage').length,0);
 eq(b.units.guardian.hp-result.units.guardian.hp,8+at(b).profile.mods.str);
 assert(at(result).pugHaymaker);bad(()=>step(result,aim('haymaker')));
 const follow=step(result,enemy('strike'));
 eq(rolls(result,follow,'attack').length,2);
 assert(!at(step(follow,end)).pugHaymaker);
 const disadvantage=copy(b);at(disadvantage).prone=true;
 assert(T.preview(disadvantage,aim('haymaker').aim).reason);bad(()=>step(disadvantage,aim('haymaker')));
}
{
 const {b,step}=fixture('arena-royale',5,{edit:a=>{a.pugilist.persona=true;a.resources.moxie=0}});
 const used=step(b,one('brace-persona'));
 eq(at(used).resources.persona,at(b).resources.persona-1);
 eq(at(used).resources.moxie,0);bad(()=>step(b,one('brace')));
 const pair=step(step(b,enemy('strike')),multi('one-two-persona',2));
 eq(at(pair).resources.persona,at(b).resources.persona-1);
 const u=copy(at(b)),before=copy(u.resources);
 assert(!P.checkBoost(u,'cha','Deception',true,true));
 eq(P.checkBoost(u,'cha','Deception').bonus,u.profile.mods.str);eq(u.resources,before);
 P.checkBoost(u,'cha','Deception',false,true);
 eq(u.resources.persona,before.persona-1);
 assert(!P.knowsPersona({}));assert(P.knowsPersona({wasTold:true}));assert(P.knowsPersona({sawAdoption:true}));
 const who=copy(fixture('arena-royale',3).s.actors.hero);
 who.resources.persona=0;who.resources.moxie=0;who.resources['bloodied-but-unbowed']=0;
 K.refresh(who,false);eq(who.resources,{persona:0,moxie:2,'bloodied-but-unbowed':1});
 K.refresh(who,true);eq(who.resources.persona,C.profile(who).resourceLimits.persona.max);
}
{
 const {b,step}=fixture('bloodhound-bruisers',5,{seed:1700});
 eq(b.rolls.filter(r=>r.actorId==='hero'&&r.kind==='initiative').length,2);
 eq(rolls(b,step(b,enemy('strike')),'attack').length,2);
 const u=copy(at(b)),v=copy(b);
 const hooks=P.create({});
 const before=copy(v);eq(hooks.advantage(v,v.units.hero,v.units.guardian),true);eq(v,before);
 v.round=2;assert(!hooks.advantage(v,v.units.hero,v.units.guardian));
 assert(!P.checkBoost(u,'wis','Investigation',false,true));
 assert(!P.checkBoost(u,'wis','Perception',true,true));
 for(const [ability,skill] of [['int','Investigation'],['wis','Insight'],['wis','Perception']])
   assert(P.checkBoost(u,ability,skill,false,true).advantage);
 eq(u.resources.moxie,0);assert(!P.checkBoost(u,'wis','Insight'));
 eq(P.streetSmart(u,'carousing',true,28800),{light:true,orientation:true,publicPlaces:true});
 assert(!P.streetSmart(u,'carousing',true,28799).publicPlaces);
 assert(!P.streetSmart(u,'carousing',true,28800,true).orientation);
 assert(!P.streetSmart(u,'sparring',true,28800).publicPlaces);
}
{
 const {b,T,step}=fixture('hand-of-dread',5);
 const cast=step(b,one('dread'));eq(at(cast).resources['dread-hand'],0);
 eq(at(cast).pugilist.dread,60);bad(()=>step(cast,one('dread')));
 const active=fixture('hand-of-dread',5,{seed:1360,edit:a=>{a.pugilist.dread=54;a.resources['dread-hand']=0}});
 const forged=copy(active.b);at(forged).pugRetry=true;bad(()=>active.validate(forged));
 const first=active.step(active.b,enemy('strike'));
 assert(has(T,first,'retry'));
 const retry=active.step(first,aim('retry'));
 assert(!at(retry).pugRetry);eq(at(retry).extra,1);
 bad(()=>active.step(retry,aim('retry')));
 const triple=active.step(retry,multi('three',3));
 eq(at(triple).resources.moxie,1);eq(rolls(retry,triple,'attack').length,3);
 const dice=[1,1,1,6,1];
 const hooks=P.create({roll:()=>dice.shift()});
 const u=at(cast),w=u.profile.primary;
 eq(hooks.damageDie(cast,u,w,8),1);eq(hooks.damageDie(cast,u,w,8),6);
 const kept=step(cast,one('keep-ones'));
 eq(hooks.damageDie(kept,at(kept),w,8),1);eq(dice,[]);
 assert(!at(step(kept,one('reroll-ones'))).pugKeep);
 const timed=copy(kept);for(let i=0;i<10;i++)hooks.round(timed);
 eq(at(timed).pugilist.dread,0);assert(!at(timed).pugKeep);
}
{
 const {b,step}=fixture('piss-and-vinegar',5,{seed:1360});
 const r=step(b,aim('salute'));
 assert(!at(r).bonus&&at(r).action);
 eq(r.units.guardian.hp,b.units.guardian.hp-7);
 const hooks=P.create({});assert(hooks.disadvantage(r,r.units.guardian,r.units.ally));
 assert(!hooks.disadvantage(r,r.units.guardian,r.units.hero));
 const skipped=copy(r);skipped.round++;skipped.active='guardian';
 hooks.begin(skipped,skipped.units.guardian);assert(!skipped.units.guardian.pugSalute);
 hooks.begin(r,at(r));assert(!r.units.guardian.pugSalute);
 const success=fixture('piss-and-vinegar',3);
 assert(!success.step(success.b,aim('salute')).units.guardian.pugSalute);
}
{
 const {b,step}=fixture('squared-circle',5);
 const mat=step(b,aim('mat')),t=mat.units.guardian,u=at(mat);
 assert(t.prone&&t.grabbedBy===u.id);eq(u.resources.moxie,2);
 const hooks=P.create({M:{distance:()=>5,sight:()=>({visible:true})},primary:a=>a.profile.primary,
    enemy:t=>t.cls==='wolf',contest:(b,a,t)=>{t.grabbedBy=a.id;t.move=0}});
 assert(hooks.compression(mat,u,t,true,false));eq(u.resources.moxie,2);
 bad(()=>hooks.compression(mat,u,t,false,true));hooks.compression(mat,u,t,true,true);
 assert(!u.reaction);eq(u.resources.moxie,1);
 bad(()=>hooks.compression(mat,u,t,true,true));
 const v=at(b);bad(()=>hooks.quickPin(b,v,b.units.guardian,false,true));
 const tooLarge=copy(b);tooLarge.units.guardian.profile.size='Gargantuan';
 bad(()=>hooks.quickPin(tooLarge,at(tooLarge),tooLarge.units.guardian,true,true));
 eq(at(tooLarge).resources.moxie,3);assert(at(tooLarge).reaction);
 hooks.quickPin(b,v,b.units.guardian,true,true);
 eq(b.units.guardian.grabbedBy,'hero');assert(!v.reaction);eq(v.resources.moxie,2);
 bad(()=>hooks.quickPin(b,v,b.units.guardian,true,true));
}
{
 const {b,step}=fixture('sweet-science',5,{solo:true,seed:1357});
 const pending=step(step(b,end),auto);eq(pending.pending.kind,'pug-counter');
 const no=step(pending,answer(false)),yes=step(pending,answer(true));
 eq(at(no).resources.moxie,3);eq(at(yes).resources.moxie,1);
 eq(yes.pending.kind,'return-blow');assert(!at(yes).reaction);
 eq(rolls(pending,yes,'cross-counter').length,1);
 const reply=step(yes,answer(true));
 eq(rolls(yes,reply,'attack').length,1);bad(()=>step(reply,answer(true)));
 const u=at(b),hooks=P.create({roll:()=>2});
 bad(()=>hooks.counter(b,copy(u),21,true,true));
 bad(()=>hooks.counter(b,u,0,true,true));
 bad(()=>hooks.counter(b,u,21,false,true));eq(u.resources.moxie,3);
 eq(hooks.counter(b,u,21,true,true),{eligible:true,damage:10,riposte:false});
 bad(()=>hooks.counter(b,u,21,true,true));
}
{
 const {b,step}=fixture('piss-and-vinegar',5,{solo:true,seed:1357,edit:a=>{
  a.hp=Math.floor(C.profile(a).maxHp*.55);a.resources.moxie=0;
 }});
 const paused=step(step(b,end),auto);eq(paused.pending.kind,'pug-bloodied');
 const no=step(paused,answer(false)),yes=step(paused,answer(true));
 eq(at(no).resources.moxie,0);eq(at(no).resources['bloodied-but-unbowed'],1);
 eq(at(yes).resources.moxie,3);eq(at(yes).resources['bloodied-but-unbowed'],0);
 const u=copy(at(yes)),hooks=P.create({});
 eq(u.pugilist.tempHp,u.profile.level+u.profile.mods.con);
 bad(()=>hooks.bloodied(u,u.hp+1,true));
 eq(hooks.absorb(u,u.pugilist.tempHp+3),3);eq(u.pugilist.tempHp,0);
 u.pugilist.deep=60;
 assert(hooks.resists(u,'piercing')&&!hooks.resists(u,'cold'));
 P.elapsed(u.pugilist,59);eq(u.pugilist.exhaustion,0);
 P.elapsed(u.pugilist,1);P.elapsed(u.pugilist,60);eq(u.pugilist.exhaustion,1);
 assert(!hooks.resists(u,'piercing'));
 P.rest(u.pugilist,'short');eq(u.pugilist.exhaustion,1);
 P.rest(u.pugilist,'long',false);eq(u.pugilist.exhaustion,1);
 P.rest(u.pugilist,'long',true);eq(u.pugilist.exhaustion,0);
}
{
 const {b,step,T}=fixture('arena-royale',5,{solo:true,edit:a=>{
   a.pugilist.exhaustion=3;a.pugilist.deep=1;
 }});
 const next=step(step(b,end),auto);
 eq(next.round,2);eq(at(next).pugilist.deep,0);
 eq(at(next).fatigue,4);
 eq(at(next).maxHp,Math.floor(at(b).maxHp/2));assert(at(next).hp<=at(next).maxHp);
 assert(!has(T,next,'dig'));bad(()=>step(next,one('dig')));
}
{
 // Additional response choices use only the currently equipped eligible
 // weapon or bare hands. Exercise the rules adapter without advancing AI.
 const kit={'gear-primary':['quarterstaff'],'gear-ready':['quarterstaff']};
 const {b,step,map:M}=fixture('sweet-science',5,{solo:true,seed:1357,kit});
 const yes=step(step(step(b,end),auto),answer(true));
 const strikes=[];
 const hooks=P.create({M,enemy:t=>t.id==='guardian',primary:a=>a.profile.primary,
   attackRow:(a,id)=>a.profile.attacks.find(w=>w.id===id),
   strike:(s,u,t,carried,plain,w,reroll,off,follow)=>{assert(follow&&!s.pending);strikes.push([u.id,t.id,w.id])}});
 const unarmed={target:'guardian',attackId:'unarmed'},staff={target:'guardian',attackId:'quarterstaff'};
 eq(hooks.followUps(yes,at(yes)),[unarmed,staff]);
 for(const change of [{target:'hero'},{attackId:'mace'},{bonus:true}])
   bad(()=>hooks.takeFollowUp(yes,at(yes),{...staff,...change}));
 hooks.takeFollowUp(yes,at(yes),staff);
 bad(()=>hooks.takeFollowUp(yes,at(yes),unarmed));
 const active=fixture('hand-of-dread',5,{solo:true,kit,edit:a=>{a.pugilist.dread=54;a.resources['dread-hand']=0}});
 const r=active.step(active.b,end),u=at(r),fist=u.profile.attacks.find(w=>w.id==='unarmed');
 u.reaction=false;assert(hooks.missed(r,u,r.units.guardian,fist));
 eq(hooks.followUps(r,u),[]);
 r.pending={kind:'pug-retry',actorId:u.id,target:'guardian'};
 eq(hooks.followUps(r,u),[unarmed]);bad(()=>hooks.takeFollowUp(r,u,staff));
 hooks.takeFollowUp(r,u,unarmed);assert(!hooks.missed(r,u,r.units.guardian,fist));
 eq(strikes,[['hero','guardian','quarterstaff'],['hero','guardian','unarmed']]);
}
{
 // The board owns forced movement. Neither transmitted target coordinates
 // nor a stale preview can supply or retain a landing.
 const {b,map:M}=fixture('arena-royale',5,{edit:a=>{a.pugilist.persona=true}});
 const landing={q:2,r:0},calls=[];
 let approved=true;
 const services={M,enemy:t=>t.id==='guardian',primary:u=>u.profile.primary,
   attackRow:(u,id)=>u.profile.attacks.find(w=>w.id===id),
   displacement:()=>approved?{to:landing,fall:0}:null,
   contest:(s,u,t,grab,p)=>{assert(!grab);calls.push(p);if(p.landing)Object.assign(t,p.landing)}};
 const hooks=P.create(services);
 for(const id of ['push','drive','drive-persona']){
   const a=copy(b),u=at(a),p={};
   const choice=aim(id).aim;
   assert(!hooks.target(a,u,choice.action,a.units.guardian,p));eq(p,{landing,drop:0});
   approved=false;bad(()=>hooks.perform(a,u,choice,p));eq(a,b);
   approved=true;
   hooks.perform(a,u,choice,{landing:{q:99,r:99},drop:200});
   eq(calls.pop(),{landing,drop:0});
   eq(u.resources.moxie,3-Number(id==='drive'));
   eq(u.resources.persona,at(b).resources.persona-Number(id==='drive-persona'));
   eq(u.bonus,id==='push');eq(u.action,id!=='push');eq(u.extra,Number(id==='push'));
 }
 const other=copy(b);
 hooks.perform(other,at(other),aim('shove').aim,{landing,drop:30});eq(calls.pop(),{});
 const withheld=P.create({...services,displacement:undefined});
 bad(()=>withheld.perform(b,at(b),aim('drive').aim));
}
console.log('PASS Pugilist · shared board, costs, six individual clubs, turn and reaction gates, timing, cold replay');
