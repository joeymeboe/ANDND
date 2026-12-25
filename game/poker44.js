// Winning Hands in a tactical encounter. Preserve the rolled attack while
// choosing a reaction. Only the trusted board can price or resolve a spell.
const Poker44=(()=>{
  'use strict';
  const D=TarocchiDeck44;
  const haste=new Set(['cure-wounds','heroism','invisibility','fly']);
  const slow=new Set(['ray-of-frost','shocking-grasp','chill-touch','magic-missile',
    'chromatic-orb','ray-of-sickness','witch-bolt','scorching-ray','fireball','thunderwave']);
  const canFlush=(id,mode)=>mode==='haste'?haste.has(id):mode==='slow'&&slow.has(id);
  const hasted=u=>u.pokerTime?.mode==='haste';
  const slowed=u=>u.pokerTime?.mode==='slow';
  const ac=u=>hasted(u)?2:slowed(u)?-2:0;
  const speed=(u,base)=>u.pokerRest?0:hasted(u)?base*2:slowed(u)?Math.floor(base/2):base;
  const dex=u=>slowed(u)?-2:0;
  const status=u=>u.pokerRest?'Haste recovery':hasted(u)?'Haste'+(u.pokerTime.extra?' · extra action':''):slowed(u)?'Slow':'';
  const same=(a,b)=>Characters.creator2.sameRecord(a,b);
  const player=u=>u?.profile.creator===2&&u.cls==='tarocchi'&&u.profile.subclass==='poker'&&u.profile.level>=3;
  const three='three-of-a-kind';
  const multi=new Set(['magic-missile','scorching-ray']);
  const area=new Set(['fireball','thunderwave']);
  const elements=['acid','cold','fire','lightning','poison','thunder'];
  const ordered=b=>b.order.map(id=>b.units[id]);
  function create(api){
    const {M,enemy,check,log,preview,visible,primary,testRoll,blessing}=api;
    // Use the same targeting rules as an ordinary cast. Repeated rays or
    // darts choose one target in this menu, as in the paired board menu.
    function* aims(b,a,id,slot){
      const aim={action:id,slot};
      if(id==='light'){yield {aim,detail:''};return}
      if(id==='misty-step'||area.has(id)){
        for(const c of M.cells||[]){
          if(c.block||id==='misty-step'&&M.distance(a,c)>30)continue;
          // A second pending damage or movement choice would overwrite
          // the interrupted hit. Keep this projection to safe placements.
          if(id==='fireball'&&ordered(b).some(u=>!u.dead&&!enemy(u)&&M.distance(u,c)<=20))continue;
          yield {aim:{...aim,cell:{q:c.q,r:c.r}},detail:' to '+c.q+','+c.r};
        }
        return;
      }
      const friendly=haste.has(id)||id==='spare-the-dying';
      if(!friendly&&!slow.has(id))return;
      const us=[];
      for(const t of ordered(b)){
        if(t.dead||friendly===enemy(t)||!visible(b,t.id))continue;
        if(friendly)us.push(t.id);
        const detail=' → '+t.name;
        if(id==='chromatic-orb'){
          for(const element of elements)yield {aim:{...aim,target:t.id,element},detail:detail+' · '+element};
        }else yield {aim:{...aim,...(multi.has(id)?{targets:[t.id]}:{target:t.id})},detail};
      }
      if(us.length===2&&(id==='heroism'&&slot>=2||id==='invisibility'&&slot>=3))
        yield {aim:{...aim,targets:us},detail:' · Both adventurers'};
    }
    function* available(b,a,t){
      if(!player(a)||!a.hp||!a.reaction||a.disruptedBy||a.pokerRest||!a.cards||
        a.cards.box!=='intact'||a.cards.choice.length||M.distance(a,t)>60||
        b.active===a.id&&a.bonusCast||!D.winning(a.cards.hand).includes(three))return;
      const profile=ExpandedClasses44.profile(a.profile);
      for(const id of a.profile.prepared){
        const spell=SpellPractice.get(id,a.profile);
        if(!spell||!['Action','Bonus action'].includes(spell.action))continue;
        if(id==='thunderwave'&&t!==a&&t.reaction)continue;
        // The two discards are fixed by the triple, independent of which
        // card funded the spell. Equivalent ranks produce one choice.
        const seen=new Set();
        for(const card of a.cards.hand){
          const value=D.slot(card,profile.level);
          const slot=spell.level?value:0;
          if(value<spell.level||seen.has(slot))continue;
          seen.add(slot);
          const copy={...a,action:true,bonus:true,cardChoice:{card},bonusCast:false,levelCast:false};
          delete copy.cardMenu;delete copy.kittyFrom;
          const shadow={...b,active:a.id,pending:null,units:{...b.units,[a.id]:copy}};
          for(const {aim,detail} of aims(b,a,id,slot)){
            const p=preview(shadow,aim);
            if(p.reason)continue;
            if(area.has(id)&&(!p.affected.length||p.affected.some(k=>!enemy(b.units[k])||!visible(b,k))))continue;
            const intent={kind:'react',accept:true,card,aim};
            const label='Three of a Kind · '+spell.name+detail+(slot?' · Level '+slot:'')+' · Reaction';
            yield {intent,label,p,spell};
          }
        }
      }
    }
    function pending(a,w,t,hit,after){
      return {kind:'poker-three',actorId:a.id,target:w.id,protectedId:t.id,hit,
        ...(after?{after}:{}),text:a.name+' · Three of a Kind before '+t.name+' takes damage?'};
    }
    function next(b,w,t,hit,after){
      if(!w?.hp||!enemy(w)||!t?.hp||enemy(t)||!hit?.success||
         !hit.crit&&hit.total<api.ac(t)||M.distance(w,t)!==5)return null;
      let prior=null;
      for(const a of [t,...ordered(b).filter(u=>u!==t&&!enemy(u))]){
        if(available(b,a,t).next().done)continue;
        if(!after||prior===after)return pending(a,w,t,hit,after);
        prior=a.id;
      }
      return null;
    }
    function offer(b,w,t,hit,after){
      const choice=next(b,w,t,hit,after);
      if(!choice)return false;
      b.pending=choice;
      return true;
    }
    function validateReaction(b,advance=0){
      const p=b.pending,c=b.continuation,w=b.units[p.target],t=b.units[p.protectedId];
      check(c&&w&&t&&M.cell(b,c.from)&&Array.isArray(c.path)&&Array.isArray(c.edge)&&
        c.path.every(v=>M.cell(b,v)&&!M.cell(b,v).block)&&
        (c.stage==='end'&&w.id===b.active&&(c.target===t.id||w.cls==='armor'&&c.slams===0)||
         c.stage==='walk'&&t.id===b.active&&c.edge.includes(w.id)&&!w.reaction)&&
        same(p,next(b,w,t,p.hit,p.after)),'Invalid Three of a Kind trigger.');
      const last=b.rolls.findLast(r=>r.actorId===w.id&&r.kind==='attack');
      const hit=p.hit,sequence=b.sequence-advance-Number(!!p.after);
      check(last&&(last.command===sequence||last.command===sequence-1&&t.profile.prepared.includes('shield')),
        'Expired attack.');
      const dice=b.rolls.filter(r=>r.actorId===w.id&&r.command===last.command);
      const penalty=w.baned?dice.findLast(r=>r.kind==='bane')?.value:0;
      const total=hit.nat+w.profile.attack-penalty,crit=hit.nat===20;
      const i=dice.lastIndexOf(last),first=dice[i-1]?.kind==='attack'?i-1:i;
      check(dice.slice(first,i+1).some(r=>r.kind==='attack'&&r.sides===20&&r.value===hit.nat)&&
        (hit.defense===api.ac(t)||t.guard&&hit.defense+5===api.ac(t))&&
        (crit||hit.nat!==1&&total>=api.ac(t))&&
        same(hit,{nat:hit.nat,total,success:true,crit,defense:hit.defense}),'Invalid triggering hit.');
    }
    function options(b){
      if(b.pending?.kind!=='poker-three')return [];
      const {actorId,protectedId}=b.pending;
      return [...available(b,b.units[actorId],b.units[protectedId])].map(({intent,label})=>({intent,label}))
        .concat({intent:{kind:'react',accept:false},label:'Decline reaction'});
    }
    function react(b,intent){
      // Tactics increments sequence before dispatch, after the stored choice.
      validateReaction(b,1);
      const {actorId,target,protectedId,hit,after}=b.pending;
      const a=b.units[actorId],w=b.units[target],t=b.units[protectedId];
      if(same(intent,{kind:'react',accept:false})){
        b.pending=null;
        if(!after&&offer(b,w,t,hit,a.id))return;
      }else{
        const cast=[...available(b,a,t)].find(v=>same(v.intent,intent));
        check(cast,'That reaction is unavailable.');
        const {spell,p}=cast,{card,aim}=cast.intent;
        const paid=D.step(a.cards,ExpandedClasses44.profile(a.profile),{kind:'cast',card,poker:three,
          time:spell.action==='Bonus action'?'bonus':'action',slot:spell.level,reaction:true});
        check(paid.cost==='reaction'&&paid.effect.slot===aim.slot);
        a.cards=paid.state;a.reaction=false;b.pending=null;
        delete a.cardChoice;delete a.cardMenu;delete a.kittyFrom;
        if(a.id===b.active&&spell.level)a.levelCast=true;
        log(b,a.name+' · Three of a Kind · Reaction');
        api.spellEffect(b,a,{...aim,cantripLevel:paid.effect.cantripLevel},p,spell);
        if(aim.action==='misty-step'&&b.continuation.stage==='walk'&&b.active===a.id){
          b.continuation.path=[];b.continuation.from={q:a.q,r:a.r};
        }
      }
      api.enemyDamage(b,w,t,hit,null,true);
      if(!b.pending)api.resume(b);
    }

    // A Flush is attached to actual targets of an already-validated cast.
    // The current enemy AI has no bonus actions. Never grant Slow against
    // a spellcaster until delayed casting has its own continuation.
    function target(b,a,x,p){
      const choice=a.cardChoice;
      if(choice?.poker!=='flush'||!SpellPractice.get(x.action,a.profile))return '';
      const mode=choice.mode;
      if(!canFlush(x.action,mode)||!p.affected.length)return 'Choose a suitable spell for Flush.';
      for(const id of new Set(p.affected)){
        const t=b.units[id];
        if(!t?.hp||t.pokerTime||t.pokerRest)return 'Choose a conscious target without a time effect.';
        if(mode==='haste'?enemy(t)||t.profile.creator!==2:!enemy(t)||t.profile.missile||!visible(b,t.id))
          return 'Choose a supported target for Flush.';
      }
      p.text+=' · Flush · '+(mode==='haste'?'Haste, then a recovery turn':'Slow · WIS save');
      return '';
    }
    function saved(b,t,caster){
      const mod=t.profile.saves?.wis??t.profile.wisSave??({armor:-4,wolf:1})[t.cls];
      check(Number.isInteger(mod));
      const result=testRoll(b,t,'wis',mod,false,t.fatigue>=3).total+blessing(b,t);
      log(b,t.name+' · Slow · WIS '+result+' vs '+caster.profile.dc);
      return result>=caster.profile.dc;
    }
    function flush(b,a,p,mode){
      check(player(a)&&['haste','slow'].includes(mode)&&b.active===a.id);
      for(const id of new Set(p.affected)){
        const t=b.units[id];
        if(!t.hp)continue;
        const effect={mode,caster:a.id,until:b.round+1,pile:a.cards.poker.length-3,spent:a.cards.discard.length-2};
        if(mode==='haste'){
          const gain=api.speed(t);
          effect.extra=t===a;
          if(t===a)t.move+=gain;
        }else{
          if(saved(b,t,a))continue;
          effect.reaction=t.reaction;t.reaction=false;
        }
        t.pokerTime=effect;
        log(b,t.name+' · Flush · '+status(t));
      }
    }
    function begin(b,u){
      if(hasted(u))u.pokerTime.extra=true;
      if(slowed(u)){u.pokerTime.reaction=u.reaction;u.reaction=false}
      if(u.pokerRest){u.move=0;u.action=false;u.bonus=false;u.extra=0}
    }
    function end(b,u){
      if(u.pokerRest)delete u.pokerRest;
      for(const t of ordered(b)){
        const effect=t.pokerTime;
        if(!effect)continue;
        if(t===u&&hasted(t))effect.extra=false;
        const expired=effect.caster===u.id&&b.round>=effect.until;
        if(!expired&&!(t===u&&slowed(t)&&t.hp&&saved(b,t,b.units[effect.caster])))continue;
        if(slowed(t))t.reaction=effect.reaction;
        else if(!t.dead){
          t.pokerRest={caster:effect.caster,round:b.round,pile:effect.pile,spent:effect.spent};
          t.move=0;t.action=false;t.bonus=false;t.extra=0;
        }
        delete t.pokerTime;
        log(b,t.name+' · '+(t.pokerRest?'Haste ends · recovery turn':'Slow ends'));
      }
    }
    function actions(b,a,add){
      if(!hasted(a)||!a.pokerTime.extra)return;
      const price='Haste action',w=primary(a);
      if(w)add('poker-strike','Haste · '+w.name,'enemy',w.ammo&&!a.hasAmmo?'No ammunition.':'',{price,attackId:w.id});
      add('poker-dash','Haste · Dash','instant','',{price});
      add('poker-disengage','Haste · Disengage','instant','',{price});
    }
    function perform(b,a,x,p){
      if(!['poker-strike','poker-dash','poker-disengage'].includes(x.action))return false;
      check(hasted(a)&&a.pokerTime.extra);
      a.pokerTime.extra=false;
      if(x.action==='poker-strike')api.strike(b,a,b.units[p.affected[0]]);
      else if(x.action==='poker-dash')a.move+=api.speed(a);
      else a.disengaged=true;
      log(b,a.name+' · Haste · '+x.action.slice(6));
      return true;
    }
    // A time effect has to point back to a real payment by its owner.
    // Later hands can append cards, so validate the original offsets.
    function paid(b,e){
      if(!e||!player(b.units[e.caster]))return false;
      const {poker,discard}=b.units[e.caster].cards;
      if(!Number.isInteger(e.pile)||e.pile<0||e.pile>poker.length-3||
        !Number.isInteger(e.spent)||e.spent<0||e.spent>discard.length-2)return false;
      const cards=[...poker.slice(e.pile,e.pile+3),...discard.slice(e.spent,e.spent+2)];
      return cards.every((v,i)=>!i||cards[i-1]<v)&&D.winning(cards).includes('flush');
    }
    function validate(b){
      for(const t of Object.values(b.units)){
        const e=t.pokerTime,r=t.pokerRest;
        if(Object.hasOwn(t,'pokerTime')){
          check(!r&&paid(b,e)&&[b.round,b.round+1].includes(e.until),'Invalid Flush payment.');
          const base={caster:e.caster,until:e.until,pile:e.pile,spent:e.spent};
          check(hasted(t)?!enemy(t)&&t.profile.creator===2&&typeof e.extra==='boolean'&&
              (!e.extra||t.id===b.active)&&same(e,{...base,mode:'haste',extra:e.extra}):
              slowed(t)&&enemy(t)&&!t.profile.missile&&!t.reaction&&typeof e.reaction==='boolean'&&
              same(e,{...base,mode:'slow',reaction:e.reaction}),'Invalid Flush effect.');
        }
        if(Object.hasOwn(t,'pokerRest'))check(!e&&!enemy(t)&&paid(b,r)&&
          [b.round,b.round-1].includes(r.round)&&!t.action&&!t.bonus&&!t.move&&!t.extra&&
          same(r,{caster:r.caster,round:r.round,pile:r.pile,spent:r.spent}),'Invalid Haste recovery.');
      }
    }
    return {offer,options,react,validateReaction,begin,end,actions,perform,target,flush,validate,
      speed,hasted,ac,dex,status};
  }
  return Object.freeze({create,canFlush});
})();
