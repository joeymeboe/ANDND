'use strict';
const omens=require('./n134-omens.cjs');
const expansion=require('./n127-orders.cjs');
// House-only adapter. The member owns persistent focus and resonance. During
// a fight the tactical copy owns those values, HP, turns, rolls and payments.
const {isDeepStrictEqual:equal}=require('node:util');
const {Characters:C}=require('../game-runtime.cjs');
const E=require('../dm-house-events43.cjs');
const {integer}=require('../rules-expansion/record.cjs');
const rules=require('./powers-rules.cjs'),focus=require('./n75-focus.cjs'),stacks=require('./n61-resonance.cjs');
const learned=(u,id)=>u?.cls==='mystic'&&focus.has(id)&&u.profile.mystic?.learning.disciplines.includes(id);
const current=u=>u?.hp&&!u.dead&&learned(u,u.psychicFocus)?u.psychicFocus:null;
function enter(s,f){
  for(const k of f.party){
    const u=f.board.units[k],m=s.members[k];
    if(u.cls!=='mystic')continue;
    omens.enter(s,u);
    if(m.moonUntil>s.clock)u.moonlight=f.board.round+Math.ceil((m.moonUntil-s.clock)/6);
    if(learned(u,m.psychicFocus))u.psychicFocus=m.psychicFocus;
    const count=stacks.current(s.sheets[k],m);
    if(count)u.resonance=count;
  }
}
function sync(s,k,u){
  if(u.cls!=='mystic')return;
  omens.sync(s,k,u);
  const m=s.members[k],id=current(u),count=stacks.current(s.sheets[k],u);
  if(id)m.psychicFocus=id;
  else{delete u.psychicFocus;focus.clear(s,k)}
  if(count)m.resonance=count;else delete m.resonance;
}
function status(s){
  const u=s.fight.board.units[s.actor],id=current(u);
  return u?.cls==='mystic'?' · '+u.resources.psi+' psi'+(id?' · Focus '+focus.grants[id].name:''):'';
}
function bind(s,armor){
  const f=s.fight;
  if(f?.id!=='armor'||!f.party.some(k=>s.sheets[k].cls==='mystic'))return;
  return ({check,M,stable,speed,strike,meleePower,powerSave,powerDamage,breakFocus,roll,testRoll,blessing,dice,heal,hurt,casting43,log})=>{
    // Measure the two registered opening cells before the first die.
    function avatar(k){
      return require('./n158-avatar.cjs').bonus(s,f,k,C,E,(ally,source)=>{
        const from=f.start?.[ally],to=f.start?.[source];
        if(!from||!to||!M.sight({units:{}},from,to).visible)return 0;
        return M.distance(from,to);
      });
    }
    const resists=(u,type)=>focus.resists(current(u),type);
    function trained(b,a,w,off,follow){
      if(w.psiType)return w;
      const row=stacks.weapon(s.sheets[a.id],{...a.profile,shield:a.shieldWorn??a.profile.shield},w,s.members[a.id]);
      if(row&&b.active===a.id&&!off&&!follow)a.psiFists=true;
      return row??w;
    }
    function end(a){
      omens.end(a);delete a.psiKnock;delete a.psiFists;delete a.psiBrute;delete a.psiRooted;delete a.psiWalked;delete a.inertChecked;
      delete a.lightStep;delete a.lightStood;delete a.lightDashes;
    }
    function modify(n,type){
      if(armor.immune.includes(type))return 0;
      if(armor.resist.includes(type))n=Math.floor(n/2);
      return armor.vulnerable?.includes(type)?n*2:n;
    }
    function flame(b,a,t,w,critical){
      if(t!==b.units.guardian||!w?.id||w.id==='unarmed'||w.psiType||
         !(a.fate?.until?.flame>a.fateClock))return 0;
      const luck=expansion.luck;
      const raw=Array.from({length:critical?2:1},()=>roll(b,a,'fate-flame',8));
      const fire=modify(raw.reduce((sum,n)=>sum+luck(s.sheets[a.id],n),0),'fire');
      log(b,a.name+' · The Flame · '+fire+' fire.');
      return fire;
    }
    function oracle(b,u,skill,dc){
      if(u.profile?.mystic?.order!=='clairvoyant'||!omens.oracle(u,u.fateClock,skill,dc))return false;
      log(b,u.name+' · The Oracle · '+skill+' DC '+dc+' · Automatic success.');
      return true;
    }
    function melee(b,a,w,hit,amount){
      // Called only after a successful native strike, including reactions.
      if(a.psiBrute&&b.active===a.id){
        amount+=dice(b,a,'brute-strike',a.psiBrute*(hit.crit?2:1),6);
        delete a.psiBrute;
      }
      if(w.id==='unarmed'){
        const count=stacks.current(s.sheets[a.id],a);
        if(count){
          delete a.resonance;
          log(b,a.name+' · Psionic Resonance +'+count+' damage.');
          heal(b,a,count);
          amount+=count;
        }
      }
      return w.psiType?modify(Math.max(0,amount),w.psiType):amount;
    }
    function plans(b,sequence=b.sequence){
      const k=b.active,a=b.units[k],record=s.sheets[k],member=s.members[k];
      if(b.pending||b.result||b.aim||b.continuation||s.actor!==k||s.pending||s.ending||s.withdrawn||
         f.reaction||!f.party.includes(k)||a?.cls!=='mystic'||!a.hp||a.dead||a.pokerRest||a.surprised||
         !record.hp||record.dead||!integer(record.level,1,require('./n109-pools.cjs').levelCap(record))||
         member.status!=='alive'||member.fallen||member.emerged||member.place!==f.place||
         f.effects?.[k]?.frozen||a.resources.psi!==record.resources.psi)return [];
      const sheet=rules.profile(C,record),known=sheet.learning,prior=current(a);
      if(sheet.dc!==a.profile.mystic.dc||!equal(known,a.profile.mystic.learning)||prior!==(member.psychicFocus??null))return [];
      const free=omens.turns(s,k)>0,out=[],available=free?sheet.limit:Math.min(sheet.limit,a.resources.psi);
      const room={...s,fight:{...f,used:!a.action,bonus:!a.bonus},
        buffs:f.party.flatMap(t=>b.units[t].buffs??[])};
      const eligible=t=>t&&f.party.includes(t.id)&&!t.dead&&s.members[t.id].status==='alive'&&
        s.members[t.id].place===f.place&&!s.members[t.id].fallen&&!s.members[t.id].emerged;
      const lit=()=>!s.world.smoke?.includes(member.place)&&
        (E.canSee(s,k)||casting43.has(a,'darkvision')||f.party.some(id=>b.units[id].light));
      // A dark destination still needs terrain sight. Creature offers
      // check their own line and distance against the live tactical copy.
      const sees=(_s,_k,target)=>M.perceives?
        M.perceives(b,a,target?b.units[target]:{}):lit();
      const touch=t=>a===t||M.distance(a,t)===5&&M.sight(b,a,t).visible;
      function add(mode,target,cost,timing,label,apply,extra={}){
        if((timing!=='free'&&!a[timing])||cost>available)return;
        if(free&&cost&&!extra.fate){
          extra={...extra,tier:cost,waiver:'archwizard'};
          label=omens.waive(cost,label);
          cost=0;
        }
        const control=expansion.control(record,cost);
        if(!control)return;
        if(control.chaos){extra={...extra,...control};label='Inert · '+label}
        const canRecover=a.bonus&&!a.chilled&&!a.fieldAid&&rules.recovery(C,room,timing,cost,mode,target);
        for(const recover of canRecover?[false,true]:[false]){
          const intent={kind:'psi',actor:k,sequence,mode,target,cost,...extra,...(recover?{recover:true}:{})};
          out.push({intent,label:label+(recover?' · Bonus action to recover up to '+cost+' HP':''),run(){
            if(expansion.checkUse(record,cost,intent.chaos)&&!a.inertChecked){
              roll(b,a,'wild-psionics',20);
              a.inertChecked=true;
              log(b,a.name+' · Chaos Control · Inert. No surge.');
            }
            if(timing!=='free')a[timing]=false;
            a.resources.psi=require('./n109-pools.cjs').price(record.level,a.resources.psi,cost,record).after;
            stacks.spend(record,a,cost);
            if(recover){a.bonus=false;heal(b,a,cost)}
            apply();
          }});
        }
      }
      if(known.disciplines.some(id=>['exp-mastery-of-stars','exp-mastery-of-life-and-death'].includes(id))){
        const targets=[];
        for(const unit of [...f.party.map(id=>b.units[id]),b.units.guardian]){
          if(!unit||unit.dead)continue;
          const friend=unit.id!=='guardian',line=unit===a?{visible:true,cover:0}:M.sight(b,a,unit);
          targets.push({id:unit.id,name:unit.name,unit,friend,construct:!friend,max:unit.maxHp,
            hp:()=>unit.hp,set:n=>unit.hp=n,near:v=>M.distance(unit,v.unit)<=10,
            inRange:unit===a||(M.perceives||lit())&&line.visible&&M.distance(a,unit)<=60,
            heal(n){const before=unit.hp;heal(b,unit,n);return unit.hp-before},
            blind(until){if(friend)unit.solarBlind=until},
            mark(){unit.guided=true},
            save(stat,dc){
              const dex=stat==='dex',mod=dex?unit.profile.dexSave:friend?unit.profile.conSave:armor.conSave??casting43.saveModifier(unit,'con');
              const total=testRoll(b,unit,stat,mod,dex&&unit.dodge,unit.fatigue>=3).total+blessing(b,unit);
              log(b,unit.name+' · '+stat.toUpperCase()+' '+total+' vs DC '+dc);
              return total>=dc;
            },
            attack(){
              const hit=testRoll(b,a,'attack',sheet.dc-8,!!unit.guided,M.distance(a,unit)<=5||a.solarBlind>b.round,'attack');
              delete unit.guided;
              const total=hit.total+blessing(b,a);
              log(b,'Astral Mote · Attack '+total);
              return hit.nat===20?2:hit.nat!==1&&total>=armor.ac+line.cover?1:0;
            },
            damage(n,type){
              const amount=friend?(unit.profile.resistances?.includes(type)||resists(unit,type)?Math.floor(n/2):n):modify(n,type);
              if(amount)hurt(b,unit,amount,false,a);
              return amount;
            }});
        }
        rules.celestial({known:known.disciplines,limit:available,action:a.action,bonus:a.bonus,
          round:b.round,dc:sheet.dc,roll:(n,d)=>dice(b,a,'damage',n,d),log:(_,line)=>log(b,line),
          targets,self:targets.find(t=>t.id===k),offer:(id,t,n,label,time,fn)=>add(id,t,n,time,label,fn),
          begin:()=>casting43.endSanctuary(b,a,log),
          drain:{...a.energyDrain,start(tier,until){breakFocus(b,a);a.energyDrain={tier,until}}},
          moon(){a.moonlight=b.round+10}});
      }
      omens.board({s,b,a,speed,record,sequence,M,eligible,lit,add,roll,heal,log,hurt,modify,armor,testRoll,blessing,casting43});
      if(a.bonus){
        rules.beacons(sheet,s,k,(choice,timing,label)=>
          add('beacon',k,0,timing,label,()=>log(b,a.name+' · Beacon · '+(choice.color||'Dismissed')+'.'),choice));
        if(known.talents.includes('light-step')&&!a.lightStep&&!a.fly&&speed(a)>0){
          const {bonus,timing,label}=rules.lightStep(sheet,a.name,a.lightStood);
          add('light-step',k,0,timing,label,()=>{
            const before=speed(a);
            a.lightStep=bonus;
            a.move+=(1+(a.lightDashes||0))*(speed(a)-before);
            delete a.lightDashes;
            log(b,'Light Step · '+a.name+' · '+speed(a)+' ft speed this turn.');
          });
        }
        if(known.disciplines.includes('nomadic-step')&&(M.perceives||lit())){
          const space=require('./n117-space.cjs'),peer=b.units[k==='hero'?'ally':'hero'];
          if(sheet.level>=3&&eligible(peer)&&!f.effects?.[peer.id]?.frozen)
            space.exchange(M,b,a,peer,available,add,log);
          if(lit())space.offer(M,b,a,available,add,log);
        }
        const aura=require('./n109-aura.cjs'),priorSpell=a.focus||a.fieldFocus?.id||null;
        if(sees())aura.list(C,s,k,f.party,id=>eligible(b.units[id])&&M.sight(b,a,b.units[id]).visible,priorSpell,
          ({target,targets,label,replacing})=>add(aura.id,target,aura.cost,'bonus',label,()=>{
            breakFocus(b,a);
            a.fieldFocus={caster:k,id:aura.id,targets,expires:b.round+10};
            log(b,a.name+' · Comforting Aura.');
          },{replacing}));
        for(const id of known.disciplines){
          if(!focus.has(id)||id===prior)continue;
          const {name,description}=focus.grants[id];
          const label='Psychic Focus · '+name+' · '+description+(prior?' · Replaces '+focus.grants[prior].name:'');
          add('psychic-focus',k,0,'bonus',label+' · Bonus action · 0 psi',()=>{
            a.psychicFocus=id;log(b,a.name+' · '+name+' focus.');
          },{discipline:id});
        }
        if(prior==='psionic-restoration')for(const id of f.party){
          const t=b.units[id];
          if(id!==k&&eligible(t)&&!t.hp&&!t.stable&&touch(t))
            add('focus-stabilize',id,0,'bonus','Stabilize · '+t.name+' · Bonus action · 0 psi',()=>stable(b,t));
        }
      }
      // Share the room's learned, prepared, wounded and rank filters. Only
      // borrow proposals, never call a room writer or transfer its rolls.
      const adjacent=(_s,_k,id)=>eligible(b.units[id])&&touch(b.units[id]);
      rules.support(C,{canSee:sees},room,adjacent,true,(mode,target,cost,label,timing,_field,replacing={})=>{
        const group=target==='both'?[a,b.units[k==='hero'?'ally':'hero']]:[b.units[target]];
        if(!group.every(t=>eligible(t)&&touch(t)))return;
        const t=group[0];
        if(mode==='mend-wounds'){
          if(t.chilled||t.fieldAid||t.hp>=t.maxHp)return;
          const {count,sides}=rules.power(sheet,'psionic-restoration',mode,cost).info.effect.heal;
          add(mode,target,cost,timing,label,()=>heal(b,t,dice(b,a,mode,count,sides)));
        }else if(mode==='exp-restore-memory'){
          const rank=rules.power(sheet,'exp-nomadic-legend',mode,cost).info.effect.restoreSlot;
          if(!integer(t.slots[rank-1],0,t.profile.maxSlots[rank-1]-1))return;
          add(mode,target,cost,timing,label,()=>{
            t.slots[rank-1]++;log(b,t.name+' · Level '+rank+' slot restored.');
          });
        }else{
          const id={'exp-exaltation':'exp-mantle-of-pride','soothing-presence':'mantle-of-joy',
            'frozen-sanctuary':'mastery-of-ice'}[mode];
          if(!id||group.some(u=>u.cardTemp||u.pugilist?.tempHp||u.tempHp||u.heroic||u.heroBuffer||
              (!replacing.replaceWard&&(casting43.pool(u)||(u.buffs?.length??0)>=7))))return;
          const hp=rules.power(sheet,id,mode,cost).info.effect.temp;
          const rows=group.map(u=>[...(u.buffs||[]).filter(row=>!row.hp),{spell:mode,caster:k,target:u.id,psi:cost,hp}]);
          if(!group.every((u,i)=>casting43.valid(b,{...u,buffs:rows[i]},{actors:s.sheets})))return;
          add(mode,target,cost,timing,label,()=>group.forEach((u,i)=>{
            u.buffs=rows[i];log(b,u.name+' · '+hp+' temporary HP.');
          }),replacing);
        }
      });
      const t=b.units.guardian;
      if(!t?.hp||t.dead||t.cls!=='armor'||!sees(s,k,t.id)||!integer(armor?.hp,1,1000000)||
         !integer(t.hp,1,armor.hp)||!Array.isArray(armor.immune)||!Array.isArray(armor.resist))return out;
      const line=M.sight(b,a,t),range=M.distance(a,t);
      if(!line.visible||!Number.isFinite(line.cover))return out;
      if(record.subclass==='ascetic'&&known.disciplines.includes('brute-force')){
        require('./n206-knock.cjs').board({M,b,a,t,sequence,available,dc:sheet.dc,add,log,blessing,hurt,modify,dice,testRoll});
        const base=a.profile.attacks.find(w=>w.id==='unarmed');
        const fist=base&&stacks.weapon(record,{...a.profile,shield:a.shieldWorn??a.profile.shield},base,member);
        if(fist){
          if(a.action&&a.bonus&&!a.psiBrute)for(let cost=1;cost<=available;cost++){
            add('brute-strike',k,cost,'bonus','Brute Strike · Next melee hit this turn +'+cost+'d6 · '+
              cost+' psi · Bonus action',()=>{a.psiBrute=cost;log(b,a.name+' readies Brute Strike.')});
          }
          const follow=!a.action&&a.psiFists&&a.bonus;
          if(range===5&&(a.action||follow))for(const type of ['bludgeoning','force','psychic']){
            if(armor.immune.includes(type))continue;
            const label='Psionic Fists · '+t.name+' · 1d'+fist.die+' + '+fist.damage+' '+type+
              (a.resonance?' · +'+a.resonance+' damage and heal up to '+a.resonance+' HP':'')+
              (a.psiBrute?' · +'+a.psiBrute+'d6':'')+' · 0 psi · '+(follow?'Bonus action':'Action')+
              (casting43.has(a,'sanctuary')?' · Ends Sanctuary':'');
            add('exp-psionic-fists',t.id,0,follow?'bonus':'action',label,()=>{
              if(!follow)a.psiFists=true;
              const hit=strike(b,a,t,false,false,{...fist,psiType:type},false,false,!!follow);
              if(hit&&a.reaction&&t.hp&&!t.dead&&!b.pending)
                a.psiKnock={sequence:b.sequence,target:t.id,q:t.q,r:t.r,fromQ:a.q,fromR:a.r};
              else delete a.psiKnock;
            },{element:type,...(follow?{follow:true}:{})});
          }
        }
      }
      if(!a.action)return out;
      // Animated armor has CHA 1 (-5), the same save as the room resolver.
      rules.soulActions({sheet,budget:available,range,hp:t.hp,max:armor.hp,name:t.name,ward:casting43.has(a,'sanctuary'),
        harvest(cost,sides){
          const label='Soul Harvest · '+t.name+' · '+cost+'d'+sides+' necrotic · CHA save for half · '+cost+' psi · Action'+
            (casting43.has(a,'sanctuary')?' · Ends Sanctuary':'');
          add('exp-soul-harvest',t.id,cost,'action',label,()=>{
            casting43.endSanctuary(b,a,log);
            const save=testRoll(b,t,'cha',-5,false,t.fatigue>=3);
            const total=save.total+blessing(b,t),saved=total>=sheet.dc;
            powerSave(b,a,t,'Soul Harvest','cha',total,sheet.dc);
            const rolled=dice(b,a,'damage',cost,sides);
            const raw=saved?Math.floor(rolled/2):rolled,amount=modify(raw,'necrotic');
            powerDamage(b,t,'necrotic',raw,amount,armor.immune.includes('necrotic'));
            log(b,'Soul Harvest · CHA '+total+' vs DC '+sheet.dc+(saved?' saved':' failed')+' · '+rolled+' → '+amount+' necrotic');
            if(amount)hurt(b,t,amount,false,a);
          });
        },
        melee(mode,cost,label,{count,sides,type}){
          add(mode,t.id,cost,'action',label,()=>{
            const before=t.hp,hit=meleePower(b,a,t,mode.slice(4));
            if(!hit.success)return;
            const raw=dice(b,a,'damage',hit.crit?2*count:count,sides),amount=modify(raw,type);
            powerDamage(b,t,type,raw,amount,armor.immune.includes(type));
            if(amount)hurt(b,t,amount,hit.crit,a);
            a.resources.psi+=rules.soulRefund({mode,cost},before,t.hp);
          });
        }
      });
      function attack(id,mode,cost,element){
        const {timing,info}=rules.power(sheet,id,mode,cost);
        const {target,effect,dc,name}=info,{save,damage}=effect;
        const type=element??damage.type,mod=save==='dex'?t.profile.dexSave:save==='int'?armor.intSave:
          save==='con'?armor.conSave??casting43.saveModifier(t,'con'):null;
        // This board's only enemy is the registered animated armor. Its
        // perception supplement is not copied into historical unit profiles.
        const knock=effect.prone?rules.knockdown({size:'medium',proneImmune:false,...armor}):false;
        if(knock===undefined)return;
        if(!integer(range,1,target.range==='reach'?5:target.range)||armor.immune.includes(type)||
           save&&!Number.isSafeInteger(mod))return;
        const bonus=focus.extra(prior,type,mode===null);
        const label=name+' · '+t.name+' · '+damage.count+'d'+damage.sides+(bonus?' + '+bonus:'')+' '+type+
          (knock&&!t.prone?' · Prone on damage':'')+
          (save?' · '+save.toUpperCase()+' save':'')+' · '+cost+' psi · Action'+
          (casting43.has(a,'sanctuary')?' · Ends Sanctuary':'');
        add(mode??id,t.id,cost,timing,label,()=>{
          casting43.endSanctuary(b,a,log);
          const dex=save==='dex';
          const saved=save&&testRoll(b,t,save,mod+(dex?line.cover:0),dex&&t.dodge,t.fatigue>=3).total+blessing(b,t)>=dc;
          if(saved)log(b,t.name+' saves against '+name+'.');
          if(saved&&effect.onSave!=='half')return;
          let n=dice(b,a,mode??id,damage.count,damage.sides)+bonus;
          if(saved)n=Math.floor(n/2);
          const amount=modify(n,type);
          hurt(b,t,amount,false,a);
          if(knock&&amount>0&&t.hp&&!t.prone){
            // The existing enemy stand queue charges half movement.
            t.prone=true;t.slipped=true;
            log(b,t.name+' falls prone.');
          }
        },element?{element}:{});
      }
      if(known.talents.includes('energy-beam'))
        for(const type of rules.power(sheet,'energy-beam',null,0).info.effect.damage.type)attack('energy-beam',null,0,type);
      if(known.talents.includes('mind-thrust'))attack('mind-thrust',null,0);
      if(known.talents.includes('mind-slam'))attack('mind-slam',null,0);
      for(let cost=1;cost<=available;cost++){
        if(known.disciplines.includes('psychic-assault'))attack('psychic-assault','psionic-blast',cost);
        if(known.disciplines.includes('corrosive-metabolism'))attack('corrosive-metabolism','corrosive-touch',cost);
      }
      return out;
    }
    function perform(b,intent){
      // Tactics already copied the state and advanced the command number.
      const row=plans(b,b.sequence-1).find(r=>equal(r.intent,intent));
      check(row,'Unavailable Mystic action.');
      row.run();
    }
    function defeat(b,source){
      const u=b.units[source.id];
      if(!u||!f.party.includes(u.id)||current(u)!=='exp-soul-reaper')return;
      const amount=Math.min(u.maxHp-u.hp,u.profile.mods.int);
      if(amount>0)heal(b,u,amount);
    }
    return {avatar,resists,trained,end,melee,oracle,flame,perform,defeat,enterFate:u=>omens.enter(s,u),options:b=>plans(b).map(({intent,label})=>({intent,label}))};
  };
}
module.exports={bind,enter,sync,status};
