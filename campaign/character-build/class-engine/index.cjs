'use strict';
// Use the real catalog internally. Every operation below is an isolated
// developer rehearsal, including advances past a campaign's last award.
const growth=require('./growth.cjs');
const actions=require('./actions.cjs');
const {targets}=require('./targets.cjs');
const {check}=require('../validate.cjs');
function open(){
  const catalog=require('../index.cjs').open();
  const paths=catalog.rows.filter(r=>r.kind==='class'&&r.parent&&['native','custom'].includes(r.route))
    .map(r=>({cls:r.parent,path:r.id,revision:r.revision,entry:r.data.levels[0],through:r.data.levels.at(-1)}));
  const replay=preview=>growth.replay(catalog,preview);
  let evidence;
  const coverage=()=>evidence??=require('./mystic-coverage.cjs').coverage();
  const rows=build=>build.cls==='mystic'?coverage().rows:[];
  function plan(preview){
    const build=replay(preview);
    return actions.plan(build,rows(build));
  }
  // Generate a repeatable power case using an ordinary choice slot. Respect
  // powers already granted by an Order. A case for a held row is diagnostic.
  function example(id,{actor='hero',path='mystic-soul-knife',level}={}){
    const row=coverage().rows.find(r=>r.id===id);
    check(row,'Unknown power case');
    const spec={cls:'mystic',actor,path,level:1};
    const start=growth.build(catalog,spec);
    const slot=row.kind==='talent'?'talents':'disciplines';
    const picks=start.steps[0].picks;
    if(!start.sheet.learning[slot].includes(row.power)){
      check(picks[slot].length>0,'No free learning slot');
      picks[slot][0]=row.power;
    }
    const build=growth.build(catalog,{...spec,level:level??row.runtimeMinimum??row.minimum,picks:{1:picks}});
    const result=actions.plan(build,rows(build));
    const selected=result.powers.find(r=>r.id===id);
    check(selected,'Power absent after advancement');
    const cards=result.actions.cards.filter(c=>c.ref.id===row.power&&c.ref.mode===row.mode&&c.ref.cost===row.cost);
    return {build,selected,cards};
  }
  return Object.freeze({
    paths:()=>structuredClone(paths),
    build:request=>growth.build(catalog,request),
    replay,
    advance(preview,picks){
      const {cls,path,actor,level,steps}=replay(preview);
      const selected=Object.fromEntries(steps.map(s=>[s.level,s.picks]));
      if(picks!==undefined)selected[level+1]=picks;
      return growth.build(catalog,{cls,path,actor,level:level+1,picks:selected});
    },
    plan,
    example,
    actions:preview=>plan(preview).actions,
    turn(preview,host){
      const build=replay(preview);
      return actions.turn(build,host,rows(build));
    },
    targets,
    coverage:()=>structuredClone(coverage())
  });
}
module.exports={open};
