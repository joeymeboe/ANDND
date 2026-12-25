'use strict';
// Count reviewed names independently of the earned-spell adapters. The reverse
// spell lookup also contains disallowed alternatives, which must stay excluded.
const fs=require('node:fs');
const {isDeepStrictEqual:equal}=require('node:util');
const {digest}=require('../../rules-expansion/record.cjs');
const lists=require('../../dm-spell-lists.cjs');
const bytes=fs.readFileSync(require.resolve('../../../evidence/production/spells/1.6/r3/lists.json'));
const item20=fs.readFileSync(require.resolve('../../../ROADMAP.md'),'utf8').split('\n')
  .find(line=>line.includes('**20 · Nieb'));
if(digest(bytes)!=='f0282318f5169a21964e2cc6f07096ee4565eb0f68fb18a76c79f328ebccf869'||
   !item20||digest(item20)!=='71d99a1baa97e852e30d77cc77d624985a312fc88d9747e0b4ab4a5750533829')
  throw Error('Review the changed feat sources');
const {extra,delta}=JSON.parse(bytes);
const names=extra.filter(t=>t.id.startsWith('feat-'));
const durable='feat-phb-durable';
const gaps=[
  'PHB has no complete local feat list. Item 20 identifies Durable but supplies no approved effects.',
  'Expansion spell-provider indexes are partial. Complete feat lists, including noncasters, are absent.',
  'Nieb has no pinned comparison list or revision text. Only the Durable match is named. Homebrew examples are excluded.'
];
function key(id,revision='2014'){
  const source=id===durable?{edition:'2014',locator:'ROADMAP.md#item-20',digest:digest(item20)}:
    {edition:'2014',locator:'campaign/dm-spell-grants.json#'+id,digest:lists.digest};
  return {kind:'feat',id,revision,source};
}
function inventory(){
  return [...names.map(({id})=>key(id)),key(durable),key(durable,'nieb')];
}

// Only a reviewed match creates a new revision. Existing pins can never
// silently choose the revision. An absent comparison remains unresolved.
function durableRow(revision,reason){
  return {...key(durable,revision),parent:null,route:'held',handler:null,
    requires:[],choices:[],grants:[],holds:[reason],data:{book:'phb',name:'Durable',
      replacement:revision==='nieb'?'2014':null,comparison:'listed'},refs:[]};
}

const mental=['int','wis','cha'];
// Trusted fields such as prior knowledge, lineage and earned increases are
// supplied separately from selections. All families use the checked host replay.
const providers={
  'feat-phb-magic-initiate':{fields:['list','picks','first']},
  'feat-phb-ritual-caster':{fields:['list','picks'],facts:['ritualBook'],
    hold:'Copying requires independent written-source, payment and study receipts.'},
  'feat-phb-spell-sniper':{fields:['list','picks'],facts:['priorCasting'],
    hold:'Only reviewed immediate attack cantrips. Range and cover changes require separate adjudication.'},
  'feat-tce-fey-touched':{fields:['ability','selected'],hold:'Only spell rights. No approved score receipt in the rights reader.'},
  'feat-tce-shadow-touched':{fields:['ability','selected'],hold:'Only spell rights. No approved score receipt in the rights reader.'},
  'feat-tce-artificer-initiate':{fields:['cantrip','first','tool'],
    hold:'Tool training does not supply equipment or authorize a focus.'},
  'feat-tce-telepathic':{fields:['stat'],stats:mental,hold:'Telepathic speech needs a separate reader.'},
  'feat-ftd-gift-of-the-metallic-dragon':{fields:['ability'],hold:'Protective Wings reaction needs a separate reader.'},
  'feat-scc-strixhaven-initiate':{fields:['option','first','ability']},
  'feat-xge-drow-high-magic':{fields:[],lineage:['Elf','Drow']},
  'feat-xge-wood-elf-magic':{fields:['cantrip'],lineage:['Elf','Wood']},
  'feat-xge-fey-teleportation':{fields:['stat'],lineage:['Elf','High'],stats:['int','cha'],
    language:'Sylvan'},
  'feat-sato-scion-of-the-outer-planes':{fields:['ability','option'],hold:'Non-spell planar traits need separate review.'},
  'feat-sato-outlands-envoy':{fields:['stat'],stats:[...mental,'str','dex','con']},
  'feat-dsotdq-initiate-of-high-sorcery':{fields:['ability','option','cantrip','firsts'],facts:['mageIfRequired']},
  'feat-dsotdq-divinely-favored':{fields:['ability','cantrip','first'],facts:['alignment'],
    hold:'Focus and component permissions stay with the casting reader.'},
  'feat-dsotdq-adept-of-the-black-robes':{fields:['second'],hold:'Only the matching moon spell grant is approved.'},
  'feat-dsotdq-adept-of-the-red-robes':{fields:['second'],hold:'Only the matching moon spell grant is approved.'},
  'feat-dsotdq-adept-of-the-white-robes':{fields:['second'],hold:'Only the matching moon spell grant is approved.'},
  'feat-erlw-aberrant-dragonmark':{fields:['stat','cantrip','first'],facts:['unmarked'],stats:['con'],
    hold:'Hit Die, boon and flaw effects need separate review.'},
  'feat-bmt-cartomancer':{fields:[],hold:'Deck focus, concealment and Hidden Ace require separate adjudication.'},
  'feat-bgg-rune-shaper':{fields:['ability','runes'],facts:['carverIfRequired'],
    hold:'A rune spell requires a verified temporary inscription. No automatic inscription.'},
  'feat-mtf-svirfneblin-magic':{fields:[],lineage:['Gnome','Deep']},
  'feat-tce-telekinetic':{fields:['stat'],facts:['prior'],stats:mental,
    hold:'Hand movement, invisibility and shove require separate adjudication.'},
  'feat-scc-strixhaven-mascot':{held:'No permanent spell right. Requires a separate dm-spell-insignia.ritual preflight for an approved form.'},
  'feat-psk-quicksmithing':{held:'Setting material is under review. Needs an approved PSK acquisition reader.'},
  'feat-psk-servo-crafting':{held:'Setting material is under review. Needs an approved PSK acquisition reader.'}
};
function family(g){
  if(g.source==='phb')return 'origins';
  if(g.gate==='feat-selected-ability-and-daily-or-slot')return 'feats';
  if(['dsotdq','sato'].includes(g.source))return 'planarFeats';
  if(['erlw','bmt','bgg','mtf'].includes(g.source)||g.id==='feat-tce-telekinetic')return 'insignia';
  return 'additionalFeats';
}
const refsFor=g=>g.routes.map((_,index)=>({group:g.id,index}));
function compile(){
  const {groups}=require('../../dm-spell-grants.json');
  const rows=groups.filter(g=>g.kind==='feat').map(g=>{
    const {id,source:book,owner:name}=g,spec=providers[id];
    const opposite=names.find(t=>t.id===id),diff=delta.find(t=>t.id===id);
    if(!opposite||!spec||g.review&&!spec.held)throw Error('Unreviewed feat '+id);
    const spells=new Set(g.routes.flatMap(t=>t.spells));
    const excluded=opposite.spells.filter(s=>!spells.has(s));
    if(!equal(excluded,diff?.less??[])||[...spells].some(s=>!opposite.spells.includes(s)))
      throw Error('Unreviewed feat spell difference '+id);
    if(!g.review&&!equal(lists.get(id),g))throw Error('Changed feat provider '+id);
    const refs=refsFor(g);
    if(id==='feat-phb-ritual-caster')refs.push(...refsFor(lists.get('ritual-caster-copy')));
    const owner=spec.held?null:family(g);
    const route=!owner?'held':['origins','feats'].includes(owner)?'native':'custom';
    const requires=[{award:'feat',repeatable:false},{book},{anyOf:g.requires??[]}];
    if(spec.lineage)requires.push({lineage:{race:spec.lineage[0],subrace:spec.lineage[1]}});
    const choices=(spec.fields??[]).map(field=>{
      if(field==='stat')return {id:field,count:1,options:spec.stats};
      if(field==='runes')return {id:field,count:'floor(proficiency / 2)'};
      const count=field==='picks'&&id!=='feat-phb-spell-sniper'||field==='firsts'?2:1;
      return {id:field,count};
    });
    const grants=owner?[{type:'spell',reader:owner}]:[];
    if(spec.language)grants.push({type:'language',id:spec.language});
    if(spec.stats)grants.push({type:'ability',pick:'stat',amount:1,cap:20});
    if(spec.fields?.includes('tool'))grants.push({type:'proficiency',category:'tool',pick:'tool'});
    const holds=[spec.held,spec.hold,...excluded.map(id=>'Excluded by the 1.6 review: '+id)].filter(Boolean);
    const data={book,page:g.page,name,gate:g.gate,comparison:book==='phb'?'unresolved':'outside-base',
      facts:spec.facts??[],scope:'Only the listed effects',racial:!!spec.lineage,
      minLevel:Math.min(...g.routes.map(t=>t.min))};
    return {...key(id),parent:null,route,handler:owner?'feat.'+owner:null,requires,choices,grants,holds,data,refs};
  });
  return structuredClone([...rows,
    durableRow('2014','Original Durable requires a pinned PHB definition.'),
    durableRow('nieb','Listed replacement requires the reviewed Nieb Durable revision.')]);
}
module.exports={inventory,compile,gaps};
