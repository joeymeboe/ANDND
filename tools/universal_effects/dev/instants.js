// Current sheet, learned choice, actual encounter and line of sight are the
// only inputs. This projection is also called when committing each action.
function immediateActions(s,member,world,records,at){
  'use strict';
  const {a,p}=member, sheet=p.mystic;
  if(!sheet||s.pending||s.ended||!s.turn?.actions||s.actor!==a.id||
     s.hp[s.actor]<1||s.turn.foe.hp<1||!Number.isSafeInteger(sheet.dc))return [];
  const actor='party.'+a.id,opponent='creature.enemy';
  const observed=world.trace(s,a.id,'enemy');
  if(!observed?.visible)return [];
  const measurement=Grant74.measurement(at,actor,opponent,s.lineage,observed);
  const options=[];
  for(const d of Terms74.instants){
    const route=sheet.learning.origins.find(r=>r.id===d.id&&r.via===d.via);
    if(!route||route.level!==1||a.level<route.level||!a.picks[d.field]?.includes(d.id)||
       !sheet.learning.talents.includes(d.id)||
       !sheet.powers.some(v=>v.id===d.id&&v.supported.includes(d.id)))continue;
    const reach={unit:'space.foot',atoms:d.target.range};
    const proof=Core74.measure(records,{actor,target:opponent,measurement,reach,
      metric:'axial',requireLine:true});
    if(proof.shown.status!=='eligible')continue;
    const count=d.dice.filter(([level])=>level<=a.level).at(-1)[1];
    options.push({id:d.id,label:d.label,target:'enemy',save:d.save,dc:sheet.dc,policy:d.policy,
      types:d.types,die:d.die,count,feet:d.target.range});
  }
  return options;
}
