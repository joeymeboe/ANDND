'use strict';
// Read-only desktop data. The digest pins the reviewed, normalized source
// projection. It is not a hash of the Nexus page or any downloaded mod.
const {createHash}=require('node:crypto');
const {check,fields,plain,unique}=require('../../validate.cjs');
const {orders,threshold}=require('./orders.cjs');
const disciplines=[...require('./mental.cjs'),...require('./physical.cjs'),...require('./elements.cjs')];
const talents=[];
const locator='https://www.nexusmods.com/baldursgate3/articles/390 + https://www.nexusmods.com/baldursgate3/articles/1925 (1.7.0.19)';
const gaps=[
  'Expansion data reconciles indexed article 390 sections with the author changelog through 1.7.0.19. The complete article body was unavailable as one document.',
  'No additional standalone talent was identified. Unspecified ranges, targeting geometry and cross-effect permissions require review before execution.'
];
const source={edition:'2014',locator,digest:createHash('sha256').update(JSON.stringify({locator,orders,disciplines,talents})).digest('hex')};

function checkTables(definitions){
  plain(definitions);
  const counts=[['unbound','surges',50],['clairvoyant','cards',20],['exorcist','spirits',8],
    ['faceless','forms',5],['blade','techniques',4]];
  for(const [order,key,count] of counts){
    const entries=definitions.find(o=>o.id===order)?.features.flatMap(f=>f[key]??[])??[];
    check(entries.length===count&&unique(entries.map(item=>item.id))&&entries.every(item=>item.id),
      'Incomplete expansion table '+key);
    if(key==='surges')check(entries.every((item,i)=>item.roll===i+1),'Incomplete surge roll index');
    if(key==='forms'){
      check(entries.every((f,i)=>f.level===(i<3?3:5)&&f.actions?.length===[2,2,3,4,3][i]),
        'Incomplete form or action list');
    }
  }
}
checkTables(orders);

function definition(order,level){
  const found=orders.find(item=>item.id===order);
  check(found&&Number.isSafeInteger(level)&&level>=1&&level<=5,'Unsupported expansion Order or level');
  return found;
}
function defaults(order,level=1){
  definition(order,level);
  // Order-specific choices occur during play. The parent owns the starting
  // and bonus discipline slots, including the two preset choices.
  return {};
}
function profile({actor,order,level,picks}){
  check(actor==='hero'||actor==='ally','Unknown expansion actor');
  plain(picks);
  fields(picks,[]);
  const grants=definition(order,level).features.filter(f=>f.level<=level);
  const values=key=>grants.flatMap(f=>f[key]??[]);
  const training={skills:values('skills'),weapons:values('weapons'),armor:values('armor')};
  const out={actor,order,level,training};
  switch(order){
    case 'ascetic':
      out.unarmed={die:values('die').at(-1),types:values('unarmedTypes'),bonus:true};
      if(level>=3)out.resonanceCap=7;
      break;
    case 'blade':
      out.styles=values('styles');
      out.techniques=values('techniques');
      break;
    case 'unbound':
      out.minimumD20ByState=level>=3?threshold:{stable:threshold.stable};
      out.psiPerSurge=level>=3?1:0;
      break;
    case 'exorcist':
      out.ward={uses:1,reset:'short-or-long-rest'};
      out.spiritLimit=values('maximum').at(-1)??0;
      out.spiritsPerDay=values('freePerDay').at(-1)??0;
      out.spirits=values('spirits');
      break;
    case 'faceless':
      out.charismaCheckAbility='int';
      out.forms=values('forms');
      break;
    case 'clairvoyant':
      out.omensPerDay=level>=5?3:2;
      out.cards=values('cards').map(card=>card.id);
      if(level>=3)out.dieFloor=2;
      break;
  }
  return structuredClone(out);
}
// The caller supplies a freshly reconstructed core sheet. This adds the
// earned proficiencies before presenting the build. No inventory is created.
function apply(sheet){
  const {actor,order,level,mods,training,equipment,proficiency,orderBenefits:b}=sheet;
  check(b.actor===actor&&b.order===order&&b.level===level,'Foreign expansion profile');
  for(const key of ['armor','weapons','skills']){
    training[key]=[...new Set([...training[key],...b.training[key]])];
  }
  sheet.skills=training.skills;
  if(order==='ascetic'){
    if(!equipment.armor&&!equipment.shield)sheet.ac=equipment.ac=10+mods.dex+mods.int;
    const ability=mods.str>mods.dex?'str':'dex';
    Object.assign(b.unarmed,{ability,attack:proficiency+mods[ability],damageModifier:mods[ability]});
  }
  if(order==='faceless'){
    for(const skill of ['Deception','Intimidation','Performance','Persuasion']){
      sheet.skillBonuses[skill]=mods.int+(training.skills.includes(skill)?proficiency:0);
    }
  }
  if(order==='exorcist')b.ward.reduction=proficiency+mods.int;
  return sheet;
}
module.exports={source,orders,disciplines,talents,gaps,checkTables,defaults,profile,apply};
