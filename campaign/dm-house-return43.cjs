'use strict';
const omens=require('./mystic10/n134-omens.cjs');
const {luck:mysticLuck}=require('./mystic10/n127-orders.cjs');
const {isDeepStrictEqual:eq}=require('node:util');
const {Characters:C}=require('./game-runtime.cjs');
const {check}=require('./rules-expansion/record.cjs');
const E=require('./dm-house-events43.cjs');
const B=require('./dm-house-battle43.cjs');
const powers=require('./session-powers43.cjs');
const T=require('./dm-house-crossings43.cjs');

function bind(x,world,fixtures,losses){
  const inside=p=>['ground','second','third','attic'].includes(x.rules.rooms[p].level);
  const air=(s,p)=>s.world.returning&&fixtures.heat(p);
  const blade=(s,e)=>s.world.returning&&inside(e.origin)&&['door','panel'].includes(e.mode);
  function smoke(s,k,rows,turn){
    const m=s.members[k];
    if(!air(s,m.place))return 0;
    const save=E.test(s,k,'con',10,{save:true,rows});
    const damage=save.success?0:B.hurt(s,k,E.die(s,10),'poison',rows);
    E.effect(rows,'air.'+turn,k,[k],'Smoke · '+damage+' HP lost.',{save,damage});
    return damage;
  }
  // Time outside a tactical board is still committed time. Do not award
  // a rest or skip a subsequent environmental exposure while incapacitated.
  function settle(s,k,rows,pass=0,fail=0){
    const a=s.sheets[k],m=s.members[k];
    if(m.status!=='alive'||a.hp)return;
    const saves=[];
    let remaining=0;
    for(let turn=0;!a.hp&&fail<3&&m.status==='alive';turn++){
      check(turn<2406);
      if(pass>=3&&!remaining)remaining=E.die(s,4)*600;
      if(remaining&&!air(s,m.place)){
        E.tick(s,remaining*6,rows);
        a.hp=1;break;
      }
      E.tick(s,6,rows);
      if(smoke(s,k,rows,'down.'+turn)){
        if(remaining){pass=fail=remaining=0}
        fail++;
        if(fail>=3||m.status==='lost')break;
      }
      if(remaining){
        if(!--remaining)a.hp=1;
        continue;
      }
      if(omens.save(s,k,'death',10,E,rows)){pass++;continue}
      const raw=E.die(s),n=mysticLuck(a,raw);
      saves.push(raw);
      if(raw!==n)E.effect(rows,'mystic.luck',k,[k],'Incredible Luck · Death save 1 → 2.',{raw,face:n});
      if(n===20)a.hp=1;
      else if(s.psiAuras?require('./mystic10/n109-aura.cjs').death(s,k,n,E,rows,raw):n>=10)pass++;
      else fail+=n===1?2:1;
    }
    if(!a.hp)m.status='lost';
    E.effect(rows,'recovery',k,[k],a.hp?'You recover 1 HP.':'You do not recover.',{saves,pass,fail});
  }
  function live(s){
    return s.initiative.map(r=>r.actor).filter(k=>s.members[k].status==='alive'&&!s.members[k].emerged);
  }
  function begin(s,rows,who){
    s.world.returning=true;
    s.initiative=T.actors.filter(k=>s.members[k].status==='alive'&&!s.members[k].emerged)
      .map(k=>({actor:k,total:mysticLuck(s.sheets[k],E.die(s))+C.profile(s.sheets[k]).initiative+omens.value(s,k,'scroll')})).sort((a,b)=>b.total-a.total);
    s.world.smoke=Object.keys(x.rules.rooms).filter(p=>air(s,p));
    s.world.due=live(s);
    s.world.round=1;
    E.effect(rows,'escape','local',who,'The way back has changed. Roll initiative.',s.initiative,true);
  }
  function turn(s){return s.world.due?.[0]}
  function pass(s,rows,spent){
    if(!s.world.returning||s.fight||s.ending)return;
    s.world.due=s.world.due.filter(k=>live(s).includes(k)&&!spent.includes(k));
    if(!s.world.due.length){
      s.world.due=live(s);
      if(!s.world.due.length)return;
      E.tick(s,6,rows);
      s.world.round++;
    }
    s.actor=turn(s);
  }
  function first(s,rows,who){
    if(!s.world.returning)return true;
    check(who[0]===turn(s)&&who.every(k=>s.world.due.includes(k)));
    for(const k of who){
      smoke(s,k,rows,'start');
      if(!s.sheets[k].hp){
        settle(s,k,rows);
        if(!s.sheets[k].hp)losses(s,rows,[k]);
        return false;
      }
    }
    return true;
  }
  function study(s,t,rows){
    const k=s.actor,id=k+'.'+world.side(t).route,m=s.members[k];
    const n=m.study?.id===id?m.study.rounds+1:1;
    if(n===10){T.include(s.studied,id);delete m.study}
    else m.study={id,rounds:n};
    E.effect(rows,'study',k,[k],n===10?'You have studied the interval.':'Studying the interval · '+n+'/10.',{token:t,n});
  }
  function checkDoor(s,plan,rows){
    const e=world.side(plan.token);
    if(!blade(s,e))return;
    for(const id of plan.who){
      const learned=s.studied.includes(id+'.'+e.route);
      const skill=learned&&C.profile(s.sheets[id]).mods.int>=C.profile(s.sheets[id]).skills.Acrobatics?
        'int':'Acrobatics';
      const attempt=E.test(s,id,skill,15);
      const damage=attempt.success?0:B.hurt(s,id,B.total(s,2,10),'slashing',rows);
      E.effect(rows,'hazard',id,[id],'Doorway · '+damage+' HP lost.',{attempt,damage});
    }
  }
  function wall(s,id){
    const m=s.members[s.actor];
    if(!s.world.returning||s.grouped||!inside(m.place)||s.fight)return;
    return fixtures.spans(m.place).find(v=>v.id===id&&eq(m.position,v.at));
  }
  function actions(s,push){
    const k=s.actor,m=s.members[k];
    if(!s.world.returning)return;
    push('pass',null,'End turn · Wait here','use');
    if(s.grouped)return;
    for(const v of fixtures.spans(m.place)){
      if(!wall(s,v.id))continue;
      const dir=v.at[1]!==v.landing[1]?v.at[1]>v.landing[1]?'north':'south':v.at[2]>v.landing[2]?'east':'west';
      if(s.world.damage?.includes(v.id)){
        if(!T.here(s,v.b).some(w=>eq(s.members[w].position,v.landing)))
          push('wall',v.id,'Cross the opening · '+dir,'use','pass');
      }else{
        push('wall',v.id,'Breach wall · '+dir+' · Athletics','check','force');
        const p=C.profile(s.sheets[k]);
        if(p.primary?.kind==='melee')push('wall',v.id,'Damage wall · '+dir+' · Action'+
          (powers.buff(s,k,'sanctuary')?' · Ends Sanctuary':''),'tactic','damage');
      }
    }
  }
  function breach(s,c,rows,trigger,arrival){
    const v=wall(s,c.key),k=s.actor,m=s.members[k];
    check(v);
    if(c.mode==='pass'){
      check(s.world.damage?.includes(v.id)&&!T.here(s,v.b).some(w=>eq(s.members[w].position,v.landing)));
      T.locate(m,v.b,v.landing,null);m.last=null;m.steps++;s.crossings++;
      E.effect(rows,'wall.move',k,[k],'You pass through the opening.',{id:v.id});
      arrival(s,{from:v.a,to:v.b,who:[k],seats:[v.landing]},rows);
      return;
    }
    const remaining=s.world.sections??={};
    const profile=C.profile(s.sheets[k]);
    let hp=remaining[v.id]??5,roll;
    check(hp>0);
    if(c.mode==='force'){
      roll=E.test(s,k,'Athletics',10);
      if(roll.success)hp=0;
    }else{
      check(c.mode==='damage'&&profile.primary?.kind==='melee');
      B.endSanctuary(s,k,rows);
      let n=E.die(s);
      if(!E.canSee(s,k))n=Math.min(n,E.die(s));
      const raw=n;
      n=mysticLuck(s.sheets[k],raw);
      const critical=n>=20+omens.value(s,k,'slayer');
      const success=n!==1&&(critical||n+profile.attack+omens.value(s,k,'warrior')>=5);
      const loss=success?B.total(s,profile.dice*(critical?2:1),profile.die,profile.damage,false,s.sheets[k]):0;
      roll={n,success,loss,...(raw!==n?{raw}:{})};hp=Math.max(0,hp-loss);
    }
    remaining[v.id]=hp;
    E.effect(rows,'wall.test',k,T.here(s,v.a),hp?'Wall · '+hp+' HP left.':'The section gives way.',{id:v.id,roll});
    if(!hp){
      T.include(s.world.damage??=[],v.id);
      trigger(s,'rats',rows,v.id);
    }
  }
  return {first,pass,turn,begin,checkDoor,actions,breach,study,smoke,blade,settle,inside};
}
module.exports={bind};
