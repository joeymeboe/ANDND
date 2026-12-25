'use strict';
// TCE pp. 106–107. One reviewed melee profile, one physical component,
// one hit packet. The spellcasting modifier belongs only to the jump.
const {isDeepStrictEqual:equal}=require('node:util');
const {check,choice,stamp,subject}=require('../spell-rulings/host.cjs');
const {action}=require('../spell-levels/5/destructive-wave.cjs');
const {key}=require('../spell-world/geometry.cjs');
const {bind}=require('../spell-world/targets.cjs');
const {retaliation}=require('../spell-rulings/strike.cjs');
const {count}=require('./cantrips.cjs');
const C=require('./conditions.cjs');
const A=require('./attacks.cjs');
const Z=require('../spell-levels/1/zephyr-strike.cjs');
const {dice}=require('./rolls.cjs');
const integer=Number.isSafeInteger;
const material={id:'melee-weapon',minCopper:10};
function blade({id,type,leap=false,follow}){
  const target={kind:'creature',range:5,sight:false,max:leap?2:1};
  if(leap)target.link={from:'first',range:5,sight:false};
  function handler(lookup){
    function measure(s,q,scene){
      const a=choice(lookup(s,q.actor),q.decision),u=subject(s,q.actor),m=u.melee;
      const [primary,second]=q.targets,p=s.casters[q.actor];
      check(q.rank===0&&q.mode==='cantrip'&&primary!==q.actor&&a.reviewed===true&&
        a.actor===q.actor&&a.spell===id&&a.rank===0&&a.revision===s.revision&&
        stamp(s.sceneStamp)&&a.stamp===s.sceneStamp&&a.place===u.place&&scene.id===u.place&&
        scene.revision===s.revision&&s.places?.[u.place]?.authorized===true&&
        equal(a.subjects,q.targets)&&integer(s.turnNo)&&s.turnNo>=0);
      // Only an ordinary, fully resolved host profile is eligible. Do not
      // infer an attack modifier from a grant or grant extra on-hit choices.
      const item=p.components.items.find(x=>x.id===a.item);
      check(m?.reviewed===true&&m.ordinary===true&&m.id===a.item&&stamp(a.instance)&&
        m.instance===a.instance&&item?.instance===a.instance&&item.type===material.id&&
        item.owner===q.actor&&item.held===true&&item.quantity===1&&item.copper>=10&&
        integer(m.attack)&&integer(m.flat)&&[4,6,8,10,12].includes(m.sides)&&
        integer(m.count)&&m.count>=1&&m.count<=10&&[5,10,15].includes(m.reach)&&
        ['bludgeoning','slashing','piercing'].includes(m.type)&&typeof m.magical==='boolean'&&
        ['str','dex','int','wis','cha'].includes(m.ability)&&integer(p.proficiency));
      const frame=bind(scene,q.actor,target,q.targets);
      for(const [i,k] of [q.actor,...q.targets].entries()){
        const v=subject(s,k);
        check(!v.dead&&v.place===u.place&&(v.width??1)===1&&v.kind!=='object'&&
          key(frame.positions[i])===key(v.position)&&integer(v.hp)&&integer(v.maxHp)&&
          v.hp>=0&&v.maxHp>0&&v.hp<=v.maxHp);
      }
      if(second){
        check(leap&&scene.ray(u.position,s.units[second].position,second)?.visible===true&&
          !C.traits(s,q.actor).blinded&&!C.list(s,q.actor).some(x=>x.kind==='blinded'||
            x.kind==='charmed'&&x.caster===second));
      }
      if(!leap)check(integer(a.nextCasterTurn)&&a.nextCasterTurn>s.turnNo);
      const selection={ids:[primary],cover:[frame.result.cover[0]]};
      A.validate(s,q,selection);
      const option={actor:q.actor,turn:s.turnNo,weaponAttack:true,verified:true,zephyr:a.zephyr??null};
      const advantage=Z.advantage(s,option);
      return {item:item.id,profile:m,copper:item.copper,selection,positions:frame.positions,
        count:count(p.characterLevel),proficiency:p.proficiency,option,advantage,
        expires:leap?null:a.nextCasterTurn,ac:s.units[primary].ac,
        modifiers:s.attackModifiers?.[q.actor]?.[primary]??null};
    }
    function apply(s,c,result,draw,link,scene){
      const d=result.detail,m=d.profile;
      const stage={...s,revision:scene.revision};
      const event=A.attackOnly(stage,s.last.choice,{...m,weaponAttack:true},d.selection,draw,d.advantage);
      const hit=event.attack.passes,critical=event.attack.crit;
      const bonus=Z.use(stage,{...d.option,hit,critical},draw);
      const events=[event];
      if(hit){
        const parts=[{type:m.type,...dice(draw,m.sides,m.count,m.flat,critical)}];
        if(d.count>1)parts.push({type,magical:true,...dice(draw,8,d.count-1,0,critical)});
        if(bonus)parts.push({...bonus,magical:true});
        A.damage(stage,event,parts,{crit:critical,magical:m.magical,auraScene:scene},draw);
        follow(stage,c,d,result.attack-d.proficiency,events,draw,scene);
        retaliation(stage,c.actor,event,draw,c.instance);
      }
      Object.assign(s,stage,{revision:c.instance});
      return events;
    }
    const base=action({id,level:0,components:'SM',range:['radius','feet',5],material,heldOnly:true,
      duration:leap?['instant',null,null]:['timed','round',1],target,measure,apply});
    function bindItem(s,q,scene,components,grant,debit){
      const value=base.bind(s,q,scene,components,grant,debit);
      check(components.itemId===value.result.detail.item);
      return value;
    }
    return Object.freeze({...base,bind:bindItem});
  }
  return {id,level:0,handler};
}
module.exports={blade};
