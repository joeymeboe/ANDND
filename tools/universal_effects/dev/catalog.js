// Bind only clauses with an accepted owner. The catalog never grants itself.
// No choice, pack-supplied price, external record or new save field is used.
const Catalog74=(()=>{
  'use strict';
  const {inputs,compiler,rules}=Core74,{package:issued,features,story}=Sources74;
  const {requireValue:check,ordered,index}=inputs;
  const wire=x=>JSON.stringify(ordered(x));
  const mark=x=>Area.hash(wire(x));
  const members=['party.hero','party.ally','party.preview'];
  const origin='campaign.contribution';
  const records=Core74.records(Terms74.contract,{origin,observer:'party.preview',at:issued.output,visible:[],
    units:[{id:'clock.second',dimension:'time.duration',perWhole:1},{id:'roll.point',dimension:'roll.score',perWhole:1}],
    entities:members.map(id=>({id,origin,family:'body.creature',visible:true,active:true}))});
  const compiled=compiler(records,issued.packet,{digestText:Area.hash,registry:issued.registry,rules});
  check(compiled.manifest.output===issued.output,'Unverified catalog');
  const definitions=index(compiled.artifact.definitions,'binding');
  const api=Contributions74(Core74,records);
  const styles=new Map(Object.entries(features));
  const stories=new Map(story.map(row=>[row.id,row]));
  const ready=[...styles.values(),...story.map(r=>r.definition),...Sources74.focus.flatMap(r=>r.handles)];
  check(new Set(ready).size===ready.length&&ready.length===definitions.size&&
    ready.every(k=>definitions.has(k))&&stories.size===story.length,'Unbound contribution');

  function calculate(key,kind,type,subject,at,cause,values){
    const source='grant.'+key;
    const id='event.h'+mark([cause,source,subject,at]);
    const facts=new Map(Object.entries(values).map(([k,value])=>[k,{at,event:id,subject,source,value}]));
    const result=api.apply({subject,now:at,pages:[]},definitions.get(key),{
      actor:subject,subject,started:at,at,event:{id,type,at},facts,
      grant:{source,holder:subject,subject,kind,active:true,definition:key}
    });
    if(result.reason==='condition')return null;
    check(result.status==='applied','Unresolved contribution '+String(result.reason));
    return new Map(result.book.pages.map(p=>[p.ledger.channel,p.value]));
  }

  // A preview projects current equipment and validated creator choices only.
  // Fixed truth combinations are memoized, never a character or a campaign.
  const cache=new Map();
  function equipment(style,armored,ranged=false,melee=false,oneHand=false,paired=false){
    if(!styles.has(style))return {};
    const key=styles.get(style);
    const facts={'wearer.armored':armored,'weapon.ranged':ranged,'weapon.melee':melee,
      'weapon.one-hand':oneHand,'weapon.no-other':!paired};
    const identity=wire([key,facts]);
    if(cache.has(identity))return cache.get(identity);
    const result=calculate(key,'grant.feature','event.equipment','party.preview',0,identity,facts);
    const changes={};
    for(const [channel,value] of result??[]){
      check(value.kind==='measure'&&value.value.unit==='roll.point'&&
        ['defense.armor','attack.bonus','damage.bonus'].includes(channel),'Unexpected equipment change');
      changes[channel]=value.value.atoms;
    }
    cache.set(identity,Object.freeze(changes));
    return changes;
  }
  function pairedWeapon(p,held){
    const damage=paired=>equipment(p.style,!!p.armor,false,true,true,paired)['damage.bonus']??0;
    const solo=damage(false),both=damage(true);
    check(solo&&both===0,'Unexpected second weapon');
    return {...held,damage:held.damage-solo+both,dueling:false};
  }

  // Only reachable after the current map owner checked prerequisites, user
  // selection and arrival. Validate the complete outcome before any write.
  function consequences(data,s,row){
    const actions=data.actions.filter(a=>a.id===row.id);
    const effects=[...row.effects??[],...actions.flatMap(a=>a.effects)];
    const grant=stories.get(row.id);
    if(!grant&&!effects.length)return [];
    check(grant?.clause===row.source&&s.place===row.area&&!s.done.includes(row.id)&&
      row.requires.every(id=>s.done.includes(id))&&(!row.when||s.facts[row.when.fact]===row.when.eq)&&
      actions.every(a=>a.actor==='active'&&a.repeat==='once'),'Unregistered story');
    const channels=Object.entries(grant.channels);
    const expected=channels.map(([,value])=>wire(value)).sort();
    check(wire(effects.map(wire).sort())===wire(expected),'Changed story outcome');
    const actor='party.'+s.actor;
    const result=calculate(grant.definition,'grant.quest','event.story',actor,s.clock,
      [s.id,s.rev,row.source],{'actor.active':s.hp[s.actor]>0,'host.present':row.area===s.place&&
      String(s.positions[s.actor])===String(row.at),'story.heard':s.facts.heard,'story.unheard':s.facts.heard===false});
    check(result?.size===channels.length&&channels.every(([key,effect])=>result.get(key)?.value===true&&
      Object.hasOwn(s.facts,effect.fact)),'Unverified story');
    return channels.map(([,value])=>structuredClone(value));
  }
  return Object.freeze({equipment,pairedWeapon,consequences,focus:Focus74(Sources74.focus,calculate),generation:issued.output});
})();
