
// The current creator and its approved grant are the only setup path.
{
 const K=Characters.house43.creator, G=Grant74;
 const check=(v,msg)=>{if(!v)throw Error(msg)};
 const results=[],profiles=[],talents=[],focuses=[];
 const box=n=>({low:[n,0,0],high:[n,0,0]});
 const view=(feet=30,line=true)=>({trace(){return {source:box(0),destination:box(feet),visible:true,line,cover:line?'none':'full'}}});
 for(const actor of ['hero','ally']){
   const other=actor==='hero'?'ally':'hero';
   const wizard=K.defaults('mystic'),guard=K.defaults('fighter');
   const pick=K.adjust({...wizard,name:'Iris',picks:{...wizard.picks,'mystic-order':['avatar'],'mystic-bonus':['exp-mantle-of-pride'],
     'mystic-disciplines':['psionic-restoration']}});
   const draft=actor==='hero'?K.party(pick,guard):K.party(guard,pick);
   const party=G.party(draft);
   // Compare the actual generated Fighter at both party positions. Only change
   // choices accepted by the shared creator, never a manufactured actor grant.
   const fighter=(style,more={})=>{
     const f=K.adjust({...guard,picks:{...guard.picks,'class-style':[style],...more}});
     const a=G.party(actor==='hero'?K.party(pick,f):K.party(f,pick))[other];
     const p=Characters.profile(a);
     check(a.id===other&&p.style===style,'unissued fighting style');
     return p;
   };
   const base=fighter('protection'),defense=fighter('defense'),archery=fighter('archery'),dueling=fighter('dueling');
   const ranged=p=>p.attacks.find(a=>a.kind==='ranged'),bare=p=>p.attacks.find(a=>a.id==='unarmed');
   const kit=K.adjust({...guard,picks:{...guard.picks,'class-style':['dueling'],'gear-extra':['handaxe'],
       'gear-offhand':['shield'],'gear-guard':['shield'],'gear-ready':['handaxe']}});
   const bearer=G.party(actor==='hero'?K.party(pick,kit):K.party(kit,pick))[other];
   const one=Characters.profile(bearer);
   const stowed=Characters.profile({...bearer,loadout:{shieldWorn:false}});
   const paired=Characters.profile({...bearer,loadout:{shieldWorn:false,secondWeapon:'handaxe'}});
   check(one.shield&&one.primary.id==='handaxe'&&one.primary.copies===2&&one.primary.dueling&&
     one.damage===stowed.damage&&stowed.primary.dueling&&!paired.primary.dueling&&
     one.ac===stowed.ac+2&&paired.ac===stowed.ac&&one.damage===paired.damage+2,'shield or second weapon');
   const unarmored={'gear-wear':['none']};
   const hands={'gear-grip':['two']};
   const two=fighter('dueling',hands),twoBase=fighter('protection',hands);
   check(defense.ac===base.ac+1&&fighter('defense',unarmored).ac===fighter('protection',unarmored).ac,
     'armored style projection');
   check(ranged(archery)?.bonus===ranged(base)?.bonus+2&&archery.attack===base.attack&&
     ranged(archery).damage===ranged(base).damage,'ranged weapon projection');
   check(dueling.damage===base.damage+2&&dueling.primary.dueling&&
     bare(dueling).damage===bare(base).damage&&two.primary.twoHanded&&two.damage===twoBase.damage&&
     ranged(dueling).damage===ranged(base).damage,'one-hand projection');
   check(Catalog74.equipment('dueling',true,false,true,true,true)['damage.bonus']===undefined,
     'offhand exemption');
   profiles.push({holder:other,armor:defense.ac-base.ac,ranged:ranged(archery).bonus-ranged(base).bonus,
     damage:dueling.damage-base.damage,twoHands:two.damage-twoBase.damage,shield:one.ac-stowed.ac,offhand:paired.damage-stowed.damage});
   const s={actor,id:'session.disposable',clock:0,place:'entry',rev:0,draft,spent:[],turn:null,pools:[],
     hp:{hero:party.hero.hp,ally:party.ally.hp},psi:{[actor]:party[actor].resources.psi},positions:{hero:[0,1],ally:[0,7]}};
   check(G.context({...s,actor:other},party,view())===null,'unearned');
   for(const [key,range,die,save] of [['mind-thrust',120,10,'int'],['energy-beam',90,8,'dex']]){
     const pupil=K.adjust({...pick,picks:{...pick.picks,'mystic-talents':[key]}});
     const who=G.party(actor==='hero'?K.party(pupil,guard):K.party(guard,pupil))[actor];
     const member={a:who,p:Characters.profile(who)},at=G.mark([key,actor]);
     const records=Core74.records(Terms74.contract,{observer:'party.'+actor,at,origin:'campaign.local',
       units:G.vocabulary,visible:[],entities:['party.'+actor,'creature.enemy'].map(id=>({
         id,family:'body.creature',origin:'campaign.local',active:true,visible:true}))});
     const offered=(distance,line=true,actions=1)=>immediateActions({...s,lineage:at,
       turn:{actions,foe:{hp:11}}},member,view(distance,line),records,at);
     const options=offered(range),d=options[0];
     check(options.length===1&&d.id===key&&d.save===save&&d.die===die&&d.count===1&&
       d.dc===8+member.p.proficiency+member.p.mods.int,'earned '+key);
     check(!offered(range+5).length&&!offered(5,false).length&&!offered(5,true,0).length,'eligibility '+key);
     const kinds=key==='mind-thrust'?'psychic':'acid,cold,fire,lightning,thunder';
     check(d.types.join()===kinds,'damage types');
     talents.push({actor,...d});
   }
   const focus=Catalog74.focus;
   const kitByOrder=[
     ['wu-jen','mastery-of-fire','mastery-of-ice'],
     ['awakened','psychic-assault','intellect-fortress'],
     ['immortal','corrosive-metabolism','psychic-assault']
   ];
   for(const [order,first,second] of kitByOrder){
     const core=order==='immortal'?'psychic-assault':'psionic-restoration';
     const pupil=K.adjust({...wizard,picks:{...wizard.picks,'mystic-order':[order],
       'mystic-disciplines':[core]}});
     const a=G.party(actor==='hero'?K.party(pupil,guard):K.party(guard,pupil))[actor];
     const member={a,p:Characters.profile(a)},t={...s,focus:{hero:null,ally:null},turn:{actions:1,bonus:1}};
     const grant=focus.options(t,member).map(d=>d.id);
     check(a.subclass===order&&grant.includes(first)&&grant.includes(second),'issued disciplines '+order+' '+grant);
     const bonus=(k,talent=true)=>focus.damage(t,member,null,k,7,talent).total;
     const resist=k=>focus.damage(t,null,member,k,7,false).total;
     const selected=focus.choose(t,member,first);
     check(!focus.options(t,member).length&&t.turn.actions===1&&t.turn.bonus===0&&!t.focus[other],'one focus this turn');
     let denied=false;
     try{focus.choose(t,member,second)}catch{denied=true}
     check(denied&&t.focus[actor]===first,'spent bonus');
     const fire=bonus('fire'),mind=bonus('psychic'),physical=bonus('psychic',false);
     const wards=['fire','cold','acid','poison','psychic','slashing'].map(resist);
     check(fire===(first==='mastery-of-fire'?9:7)&&mind===(first==='psychic-assault'?9:7)&&
       physical===7&&wards.join()===({'wu-jen':'3,7,7,7,7,7',immortal:'7,7,3,3,7,7',awakened:'7,7,7,7,7,7'})[order],
       'wrong focus filter '+order);
     t.turn.bonus=1;
     focus.choose(t,member,second);
     const now=['fire','cold','acid','poison','psychic','slashing'].map(resist);
     check(now.join()===({'wu-jen':'7,3,7,7,7,7',immortal:'7,7,7,7,7,7',awakened:'7,7,7,7,3,7'})[order]&&
       bonus('fire')===7&&bonus('psychic')===(order==='immortal'?9:7),'stale focus');
     focuses.push({actor,order,grant,first:selected.id,fire,mind,physical,wards,second,now,denied});
   }
   const ctx=G.context(s,party,view());
   check(ctx && ctx.owner.choice.field==='mystic-bonus','creator binding');
   const prices=G.menu(ctx).choices;
   check(prices?.map(q=>q.amount).join()==='1,2','level limit');
   const id='party.'+other;
   check(G.menu(ctx,'price.p1').targets.includes(id),'inclusive 30 ft');
   for(const w of [view(35),view(20,false)])check(!G.menu(G.context(s,party,w),'price.p1').targets.includes(id),'ineligible');
   const pending=JSON.parse(JSON.stringify(G.select(ctx,'price.p1',id)));
   check(G.settle(ctx,pending,'resume').status==='unpaid' && G.settle(ctx,pending,'cancel').status==='discard','unpaid');
   let held=false;
   try{G.settle(G.context({...s,rev:1},party,view()),pending,'confirm')}catch{held=true}
   check(held,'stale');
   const paid=G.settle(ctx,pending,'confirm').change;
   check(paid.state.pools[0].remaining.atoms===6 && paid.state.accounts[0].remaining.atoms===3 &&
     paid.stored.transaction.payments.length===1 && paid.state.actions===0,'settlement');
   const follow={...s,rev:2,turn:{actions:1},pools:paid.state.pools,spent:paid.spent,psi:{[actor]:3}};
   const later=G.context(follow,party,view());
   check(!G.menu(later,'price.p1').targets.includes(id)&&G.menu(later,'price.p2').targets.includes(id),'equal vs higher');
   const second=G.settle(later,G.select(later,'price.p2',id),'confirm').change;
   const defended=G.context({...follow,rev:3,turn:{actions:1},pools:second.state.pools,
     spent:second.spent,psi:{[actor]:1}},party,view());
   check(!G.menu(defended,'price.p1').targets.includes(id),'weaker replacement');
   const low=structuredClone(second.state.pools);
   low[0].remaining.atoms=5;
   const depleted=G.context({...follow,rev:4,turn:{actions:1},pools:low,spent:second.spent,psi:{[actor]:1}},party,view());
   check(G.menu(depleted,'price.p1').targets.includes(id),'depleted replacement');
   check(second.state.accounts[0].remaining.atoms===1 && second.state.pools[0].remaining.atoms===12,'upgrade');
   results.push({actor,field:ctx.owner.choice.field,prices:prices.map(p=>p.amount),
     psi:[s.psi[actor],paid.state.accounts[0].remaining.atoms,second.state.accounts[0].remaining.atoms],
     temporary:[paid,second].map(x=>x.state.pools[0].remaining.atoms),recipient:second.state.pools[0].effect.subject});
 }
 console.log(JSON.stringify({binding:G.binding,results,profiles,talents,focuses,catalog:Catalog74.generation}));
}
