'use strict';
// Desktop previews only. Every actor is synthetic. Keep approvals, receipts,
// histories and full projections in memory and export only inspection data.
const {createHash}=require('node:crypto');
const {templateCases,checkDenials}=require('./template-cases.cjs');
const {open}=require('../character-build/index.cjs');
const {keyOf}=require('../character-build/validate.cjs');
const {audit}=require('../character-build/audit.cjs');
const {library,resolve}=require('../character-build/spells.cjs');
const {sample}=require('../character-build/feats/fixtures.cjs');
const mystic=require('../character-build/mystic/index.cjs');
const {Characters:C}=require('../game-runtime.cjs');
const groups=new Map(require('../dm-spell-grants.json').groups.map(g=>[g.id,g]));
const {powers}=mystic;
const idOf=({kind,id,revision})=>kind+'/'+encodeURIComponent(id)+'@'+encodeURIComponent(revision);
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const unique=xs=>[...new Set(xs)].sort();

function issue(row,code,action,state='held'){
  if(row.state!=='held')row.state=state;
  if(!row.issues.some(t=>t.code===code))row.issues.push({code,action});
}
function holds(row,r,parent){
  if(parent?.route==='held')issue(row,'parent-held','Resolve the pinned parent before reviewing inherited content.');
  if(r.refs.some(ref=>resolve(r.kind,ref).review))
    issue(row,'source-review','Review the flagged spell source before binding this provider.');
  if(r.route==='held'){
    if(r.kind==='class'){
      if(r.data.entry!=null)issue(row,'historical-path','Keep this path replay-only under the current House policy.');
      else if(r.parent)issue(row,'subclass-reader','Review the subclass entry level, choices and growth against its parent.');
      else issue(row,'class-reader','Pin the starting kit, class choices and level progression before binding the class.');
    }else if(r.kind==='race'){
      if(r.id==='Variant Human')issue(row,'variant-start','Review the starting feat policy and variant reader.');
      else if(r.id==='race-dmg-gnome-deep')issue(row,'npc-only','Keep the NPC-only source outside the player creator.');
      else issue(row,'origin-reader','Review the origin traits and creator choices independently of the spell list.');
    }else if(r.data.book==='psk')issue(row,'setting-reader','Review the setting and its acquisition reader.');
    else if(r.id==='feat-scc-strixhaven-mascot')issue(row,'ritual-preflight','Require a separate approved form and ritual preflight.');
    else if(r.id==='feat-phb-durable')issue(row,'durable-source','Pin the specified Durable revision and compare the two definitions.');
    else issue(row,'definition-held','Resolve the recorded source holds before adding a preview.');
  }else if(r.kind==='feat'&&r.holds.length)
    issue(row,'feat-scope','Review the omitted benefits and exclusions before extending the earned preview.','review');
  else if(r.handler==='mystic.preview'&&powers.orderById.get(r.data.order)?.holds.length)
    issue(row,'order-scope','Resolve the recorded Order limits before extending its preview.','review');
}

function context(r,level,approved,actor='hero'){
  return {actor,seat:actor,level,pin:r.revision,approved,acquisition:'preview-'+level,spent:[]};
}
function example(row,evaluate,r,c,picks,out=evaluate(keyOf(r),c,picks)){
  const key=keyOf(r);
  if(!out.eligible||!out.grants.length)throw Error(c.actor+' level '+c.level+' '+out.reasons.join(', '));
  if(out.grants.some(g=>g.actor!==c.actor||g.acquisition!==c.acquisition||idOf(g.provider)!==idOf(r)))
    throw Error('Wrong preview owner or rule');
  const denied=evaluate(key,{...c,spent:[...c.spent,c.acquisition]},picks);
  if(denied.eligible||denied.grants.length||!denied.reasons.length)throw Error('Reused acquisition was not refused');
  const effects=out.grants.map(g=>g.effect);
  row.data.examples.push({level:c.level,picks,types:unique(effects.map(e=>e.type)),
    projectedSpells:unique(effects.filter(e=>e.type==='spell').map(e=>e.id)),result:digest(effects)});
  return effects;
}

// Select an actual path that reaches the advertised ceiling. This matters for
// Rogue, whose default path cannot continue to levels four and five.
function classExamples(row,r,parent,lookup,evaluate,actor){
  const base=parent??r,H=C.house43;
  const path=parent?r:lookup(r.grants.at(-1).seeSelectedPath[0]);
  const entry=base.data.pathEntry,approved=unique([base.source.digest,path.source.digest]);
  let sheet;
  for(const level of base.data.levels){
    if(level>r.data.levels.at(-1))break;
    const c=context(r,level,approved,actor);
    let picks;
    if(level===1){
      const d=H.creator.defaults(base.id);
      if(entry===1)d.picks['class-subclass']=[path.id];
      c.draft=H.creator.adjust(d);
      picks=c.draft.picks;
    }else{
      c.sheet=sheet;
      c.award={id:c.acquisition,actor,level,verified:true,kind:'level',source:'fixture'};
      picks=H.level(sheet,level,level===entry?{'growth-subclass':[path.id]}:{}).picks;
    }
    if(r.data.levels.includes(level)){
      const result=example(row,evaluate,r,c,picks).find(e=>e.type==='level');
      if(result?.level!==level||level>=entry&&result.subclass!==path.id)throw Error('Unexpected class progression');
      Object.assign(row.data.examples.at(-1),{path:result.subclass,hp:result.maxHp});
    }
    sheet=level===1?C.creator2.review(c.draft,actor).actor:C.growth.apply(sheet,{level,picks});
  }
}
function raceExamples(row,r,approved,evaluate){
  const K=C.creator2;
  const d=K.adjust({...K.defaults('fighter'),origin:r.parent??r.id,picks:r.parent?{'origin-subrace':[r.id]}:{}});
  const picks=Object.fromEntries(Object.entries(d.picks).filter(([id])=>id.startsWith('origin-')));
  const levels=new Set([1,r.data.levels.at(-1)]);
  for(const g of r.grants)if(g.type==='spell'&&g.min>1){levels.add(g.min-1);levels.add(g.min)}
  for(const n of [...levels].sort((a,b)=>a-b))example(row,evaluate,r,context(r,n,approved),picks);
}

// Narrow witnesses for the special readers in character-build/feats. Unknown
// prereqs stay untested until a matching public example is available.
const featPicks={
  'phb-magic-initiate':{list:'cleric',picks:['guidance','light'],first:'bless'},
  'phb-ritual-caster':{list:'wizard',picks:['alarm','identify']},
  'phb-spell-sniper':{list:'wizard',picks:['fire-bolt']},
  'tce-fey-touched':{ability:'wis',selected:'bless'},
  'tce-shadow-touched':{ability:'cha',selected:'false-life'},
  'tce-artificer-initiate':{cantrip:'fire-bolt',first:'cure-wounds',tool:'smith'},
  'tce-telekinetic':{stat:'int'},'tce-telepathic':{stat:'cha'},
  'ftd-gift-of-the-metallic-dragon':{ability:'int'},
  'scc-strixhaven-initiate':{ability:'cha',option:'lorehold-1',first:'bless'},
  'xge-wood-elf-magic':{cantrip:'produce-flame'},'xge-drow-high-magic':{},'xge-fey-teleportation':{stat:'cha'},
  'mtf-svirfneblin-magic':{},'bmt-cartomancer':{},'bgg-rune-shaper':{ability:'int',runes:['dragon']},
  'erlw-aberrant-dragonmark':{stat:'con',cantrip:'fire-bolt',first:'shield'},
  'sato-scion-of-the-outer-planes':{ability:'wis',option:'the-outlands'},
  'sato-outlands-envoy':{stat:'cha'},
  'dsotdq-initiate-of-high-sorcery':{option:'nuitari',ability:'wis',cantrip:'mage-hand',firsts:['false-life','hex']},
  'dsotdq-adept-of-the-black-robes':{second:'hold-person'},
  'dsotdq-adept-of-the-red-robes':{second:'invisibility'},
  'dsotdq-adept-of-the-white-robes':{second:'aid'},
  'dsotdq-divinely-favored':{ability:'cha',cantrip:'guidance',first:'bless'}
};
function featExample(row,r,evaluate){
  const id=r.id.slice(5),picks=structuredClone(featPicks[id]);
  if(!picks||r.revision!=='2014')throw Error('Missing public feat example');
  const {context:c}=sample(r.id,picks),{record,level,actor}=c;
  const original={actor,since:1,verified:true},now={actor,level,verified:true};
  const mage={...original,background:'Mage of High Sorcery'};
  const prior=(key,extras={})=>{
    const group='feat-'+key;
    c.owned.push(group);
    record.planarFeats=[{...original,group,...featPicks[key],...extras}];
  };
  if(r.data.racial)c.lineage={...original,...r.requires.find(t=>t.lineage).lineage};
  if(r.handler==='feat.planarFeats')record.planarCampaign={actor,verified:true,sourceAllowed:true,
    setting:r.data.book==='sato'?'Planescape':'Dragonlance'};
  switch(id){
    case 'phb-ritual-caster':c.ritualBook={actor,group:r.id,instance:'folio',present:true,inHand:true};break;
    case 'phb-spell-sniper':c.priorCasting=now;break;
    case 'tce-artificer-initiate':c.tools=[];break;
    case 'tce-telekinetic':c.prior={...now,provider:null};break;
    case 'xge-drow-high-magic':record.ancestry='race-phb-elf-drow';break;
    case 'xge-fey-teleportation':record.origins=[{...original,group:'race-phb-elf-high',picks:['ray-of-frost']}];break;
    case 'erlw-aberrant-dragonmark':c.unmarked=true;break;
    case 'bgg-rune-shaper':c.carver={...original,background:'Rune Carver'};break;
    case 'bmt-cartomancer':{
      // Reconstruct a real spellcasting prerequisite from a disposable Bard.
      const learning=require('../dm-spell-learning.cjs');
      record.policy.cls='bard';record.steps=[];
      for(let n=1;n<=level;n++){
        const p=learning.options(library,record.policy,record.steps);
        record.steps.push({level:n,cantrips:p.cantripOptions.slice(0,p.cantripCount),learn:p.school.slice(0,p.newCount)});
      }
      break;
    }
    case 'sato-outlands-envoy':prior('sato-scion-of-the-outer-planes');break;
    case 'dsotdq-initiate-of-high-sorcery':c.mage=mage;break;
    case 'dsotdq-divinely-favored':c.alignment={...now,value:'NG'};break;
    case 'dsotdq-adept-of-the-black-robes':prior('dsotdq-initiate-of-high-sorcery',{mage});break;
    case 'dsotdq-adept-of-the-red-robes':prior('dsotdq-initiate-of-high-sorcery',
      {mage,option:'lunitari',firsts:['disguise-self','longstrider']});break;
    case 'dsotdq-adept-of-the-white-robes':prior('dsotdq-initiate-of-high-sorcery',
      {mage,option:'solinari',firsts:['comprehend-languages','shield']});break;
  }
  example(row,evaluate,r,c,picks);
}

function mysticExamples(row,r,evaluate,actor){
  let history=[];
  const order=r.data.order??r.data.orders[0];
  for(const level of r.data.levels){
    const {context:c,picks}=mystic.sample(order,actor,history);
    const [sheet,,psi]=example(row,evaluate,r,c,picks);
    if(sheet.order!==order||sheet.level!==level||psi.limit!==powers.limits[level-1])throw Error('Unexpected Mystic progression');
    history=sheet.history;
    Object.assign(row.data.examples.at(-1),{path:order,hp:sheet.profile.maxHp,limit:psi.limit,maxPsi:psi.maxPsi});
  }
}

function registration(r,index,evaluate){
  const lookup=id=>index.get(idOf({...r,id})),parent=r.parent?lookup(r.parent):null;
  const deps=r.refs.flatMap(ref=>groups.get(ref.group).routes[ref.index].spells);
  if(r.data.order)deps.push(...powers.links.filter(l=>l.owner.startsWith(r.data.order+'/')).map(l=>l.id));
  const data={...keyOf(r),source:r.source,route:r.route,parent:r.parent,parentKey:parent?idOf(parent):null,
    handler:r.handler,holds:r.holds,requires:r.requires,refs:r.refs,spells:unique(deps),
    levels:r.data.levels??null,minLevel:r.data.minLevel??null,examples:[]};
  const row={id:idOf(r),group:r.revision===mystic.revision?'mystic':r.kind,state:'ready',issues:[],data};
  holds(row,r,parent);
  if(r.kind==='class'){
    data.entry=r.data.entry??(r.handler==='mystic.preview'?1:null);
    data.houseAwards=r.data.houseAwards??[];
    data.historyCapacity=r.data.historyCapacity??null;
    data.allyThrough=null;
  }
  if(r.route!=='held'){
    try{
      if(r.route==='template'){
        const fixture=templateCases(r,lookup);
        const out=fixture&&evaluate(keyOf(r),fixture.context,fixture.picks);
        if(!out?.eligible){
          data.templateReview=out?.reasons??['No compatible level, prerequisite or set of choices found.'];
          issue(row,'template-example','Review the template prerequisites and supply a valid public example.','review');
          return row;
        }
        example(row,evaluate,r,fixture.context,fixture.picks,out);
        data.denials=checkDenials(r,fixture.denied,evaluate);
      }else if(r.kind==='class'){
        const walk=(target,seat)=>r.handler==='mystic.preview'?mysticExamples(target,r,evaluate,seat):
          classExamples(target,r,parent,lookup,evaluate,seat);
        walk(row,'hero');
        const ally={data:{examples:[]}};
        walk(ally,'ally');
        const progress=xs=>xs.map(e=>[e.level,e.path,e.hp,e.types,e.maxPsi??null,e.limit??null]);
        if(digest(progress(data.examples))!==digest(progress(ally.data.examples)))throw Error('Seat progression differs');
        data.allyThrough=ally.data.examples.at(-1).level;
        data.allyResult=digest(ally.data.examples);
      }
      else if(r.kind==='feat')featExample(row,r,evaluate);
      else raceExamples(row,r,unique([r.source.digest,(parent??r).source.digest]),evaluate);
      if(!data.examples.length)throw Error('No eligible example');
    }catch(e){
      data.failure=e.message;
      issue(row,'preview-failed','Inspect the rejected example against its pinned reader and prerequisites.');
    }
  }
  return row;
}

// A separate legal learning history per discipline, pairing one talent where
// possible. No omniscient fixture, invented costs or scene assumptions.
function histories(d,t){
  const actor='hero',history=[],sheets=[];
  for(let n=1;n<=powers.limits.length;n++){
    const {context:c,picks}=mystic.sample('soul-knife',actor,history);
    if(n===1){
      if(d)picks.disciplines=[d.id];
      if(t)picks.talents=[t.id];
    }
    history.push({actor,acquisition:c.acquisition,award:c.award,picks});
    sheets.push(mystic.rebuild({...c,history}));
  }
  return sheets;
}
function modeRow(t,family,sheets){
  const {power,mode,kind,levels,excluded}=t;
  const data={power,mode,kind,revision:mystic.revision,levels:structuredClone(levels),excluded,
    holds:[...t.holds],spells:[],probes:0};
  const row={id:'mystic-'+kind+'/'+power+(mode?'/'+mode:'')+'@'+mystic.revision,
    group:'mystic-'+family,state:'ready',issues:[],data};
  if(excluded)issue(row,'psi-ceiling','Keep excluded until the reviewed progression permits the required psi cost.');
  try{
    const results=[];
    for(const [i,costs] of levels.entries())for(const cost of costs){
      const out=powers.preview(sheets[i],{id:power,mode,cost});
      if(out.kind!==kind||out.cost!==cost||cost>powers.limits[i])throw Error('Unexpected power or price');
      results.push(out);
      data.probes++;
    }
    if(!results.length&&!excluded)throw Error('No previewable price');
    if(results.length){
      data.result=digest(results);
      const last=results.at(-1);
      Object.assign(data,{timing:last.timing,requires:last.requires,requiresMode:last.requiresMode,
        concentration:last.concentration,spells:unique(last.dependencies.map(l=>l.id))});
      data.holds=unique([...t.holds,...results.flatMap(o=>o.reasons)]);
      if(last.dependencies.some(l=>['held','missing'].includes(l.route)))
        issue(row,'power-spell','Resolve the missing spell binding before previewing the linked effect.');
      if(last.requiresMode)data.prerequisiteKey='mystic-discipline/'+power+'/'+last.requiresMode+'@'+mystic.revision;
    }
    if(data.holds.length)issue(row,'power-rule','Resolve the recorded timing, targeting or effect limits for this mode.','review');
  }catch(e){
    data.failure=e.message;
    issue(row,'power-preview','Check the first rejected price against the learning history and level limit.');
  }
  return row;
}
function powerRows(){
  const rows=[],byPower=new Map();
  for(const t of powers.tiers){
    if(!byPower.has(t.power))byPower.set(t.power,[]);
    byPower.get(t.power).push(t);
  }
  for(let i=0;i<Math.max(powers.disciplines.length,powers.talents.length);i++){
    const d=powers.disciplines[i],t=powers.talents[i],sheets=histories(d,t);
    if(d){
      const focus={power:d.id,mode:'focus',kind:'focus',levels:powers.limits.map(()=>[0]),excluded:null,holds:[]};
      for(const tier of [focus,...byPower.get(d.id)])rows.push(modeRow(tier,d.family,sheets));
    }
    if(t)for(const tier of byPower.get(t.id))rows.push(modeRow(tier,'talent',sheets));
  }
  const index=new Map(rows.map(r=>[r.id,r]));
  for(const row of rows){
    const seen=new Set([row.id]);
    let key=row.data.prerequisiteKey;
    while(key){
      const prior=index.get(key);
      if(!prior||prior.state!=='ready'||seen.has(key)){
        issue(row,'power-prerequisite','Resolve the required prior mode before reviewing the dependent effect.');
        break;
      }
      seen.add(key);
      key=prior.data.prerequisiteKey;
    }
  }
  return rows;
}
function build(){
  const registry=open();
  audit(registry); // Includes independent coverage of every spell route and revision.
  const index=new Map(registry.rows.map(r=>[idOf(r),r]));
  const definitions=registry.rows.map(r=>registration(r,index,registry.evaluate)),modes=powerRows();
  const rows=[...definitions,...modes],summary={registrations:definitions.length,modeRows:modes.length,
    classes:0,races:0,feats:0,mystic:0,previewed:0,examples:0,allyExamples:0,reuseDenials:0,powerProbes:0,
    failures:0,ready:0,review:0,held:0};
  for(const row of definitions){
    summary[({class:'classes',race:'races',feat:'feats',mystic:'mystic'})[row.group]]++;
    if(row.data.examples.length&&!row.data.failure)summary.previewed++;
    summary.examples+=row.data.examples.length;
    if(row.data.allyThrough)summary.allyExamples+=row.data.examples.length;
  }
  summary.reuseDenials=summary.examples+summary.allyExamples;
  for(const row of modes)summary.powerProbes+=row.data.probes;
  for(const row of rows){
    summary[row.state]++;
    if(row.data.failure)summary.failures++;
  }
  return {rows,summary};
}
// Isolated comparison only. The ordinary build and registry are unchanged.
function compareHandbook(request){
  return require('../character-build/feats/nieb-next.cjs').select(request);
}
module.exports={build,compareHandbook};
