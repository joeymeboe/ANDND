// Desktop authoring preview only. Host supplies approvals, class facts,
// existing entitlements, and the current opportunity. Nothing here spends
// the opportunity or turns a list option into a learned or prepared spell.
'use strict';
const {library}=require('../spells.cjs');
const {check,fields,strings,unique}=require('../validate.cjs');
const L=require('../../dm-spell-lists.cjs'),traits=require('../../dm-spell-traits.cjs');
const special=require('../../dm-spell-special.cjs'),access=require('../../spell-access.cjs');
const edition='2014.expansion-spells.1';
const additions=['bard','cleric','druid','paladin','ranger','sorcerer','warlock','wizard'].map(c=>'tce-additions-'+c);
const styles=['blessed-warrior','druidic-warrior'].map(k=>'optionalfeature-tce-'+k);
const invocations=['xge-gift-of-the-depths','xge-shroud-of-shadow','xge-tricksters-escape',
 'tce-far-scribe','tce-undying-servitude'].map(k=>'optionalfeature-'+k);
const replacement='xml-primal-awareness';
const approved=[...additions,...styles,...invocations,replacement];
const source=id=>({edition:'2014',locator:'campaign/dm-spell-grants.json#'+id,digest:L.digest});
const identity=id=>({kind:'class',id,revision:edition,source:source(id)});
const inventory=()=>approved.map(identity);
function pointers(g){
 const refs=[];
 const include=(o,select)=>o.routes.forEach((t,index)=>{if(select(t))refs.push({group:o.id,index})});
 include(g,()=>true);
 if(additions.includes(g.id))include(L.get('class-'+g.class),t=>t.requiresList==='tce-additions');
 return refs;
}
function compile(){
 return approved.map(id=>{
   const g=L.get(id),refs=pointers(g);
   const form=id===replacement?'replace-feature':additions.includes(id)?'augment-list':styles.includes(id)?'style-choice':'earned-invocation';
   const minLevel=Math.min(...refs.map(r=>L.get(r.group).routes[r.index].min));
   const list=form==='augment-list',style=form==='style-choice';
   return {...identity(id),parent:null,route:'custom',handler:'expansion-spell-preview',
     requires:[{class:g.class,book:g.source,minLevel}],
     choices:style?[{id:'cantrips',count:g.routes[0].count}]:[],
     grants:list?[]:[{type:'spell-preview'}],
     data:{form,cls:g.class,book:g.source,page:g.page??null,minLevel,
       ...(style||id===replacement?{levels:[minLevel]}:{}),...(id===replacement?{replaces:'primeval-awareness'}:{})},
     holds:[list?'Options only. Learning or preparation requires the normal class reader.':
       'Spell portion only. No class advancement, resource reset, or campaign grant.'],refs};
 });
}
function preview({row,context:c,picks}){
 const {id,data:{cls,book,form}}=row,actor=c.actor;
 check(strings(c.enabled)&&unique(c.enabled)&&c.enabled.includes(id),'feature disabled');
 check(strings(c.books)&&unique(c.books)&&c.books.includes(book),'missing book');
 check(c.cls===cls&&c.award?.actor===actor&&c.award.id===c.acquisition&&
   c.award.feature===id&&c.award.verified===true&&c.award.level===c.level,'unverified opportunity');
 const {level,books}=c,policy={actor,cls,level,books};
 const g=L.get(id);
 if(form==='augment-list'){
   fields(picks,[]);
   check(c.award.slot==='class-list','wrong list approval');
   const baseline=new Set(L.lists(library,policy).options);
   const allowed=L.lists(library,{...policy,optional:true}).options.filter(k=>!baseline.has(k));
   const options=[];
   for(const {group,index} of row.refs){
     const route=L.get(group).routes[index];
     check(route.requiresList==='tce-additions','unrelated class edge');
     if(route.min>level)continue;
     for(const spell of route.spells)if(allowed.includes(spell))
       options.push({spell,access:route.access,rank:route.rank,min:route.min,group,index});
   }
   check(allowed.length&&options.length===allowed.length&&unique(options.map(o=>o.spell)),'unaccounted list');
   return {eligible:true,options,grants:[],reasons:[]};
 }
 if(form==='replace-feature'){
   // A preview of the initial level-three exchange only. The existing path
   // owner retains ordinary learning and all live usage balances.
   fields(picks,['replace']);
   const replaces=row.data.replaces;
   check(level===row.data.minLevel&&picks.replace===replaces&&c.award.slot===replaces&&
     c.award.open===true&&strings(c.known)&&unique(c.known),'replacement unavailable');
   const list=L.lists(library,policy);
   check(c.known.every(k=>list.options.includes(k)),'foreign class list');
   const input=access.derive(library,{actor,cls,level,mods:c.mods,learned:c.known});
   const result=require('../../dm-spell-paths.cjs').bind(library,input,{mods:c.mods,policy,
     pathGrants:{actor,group:id,verified:true,earned:true,since:level,replaces}});
   const grants=result.grants.filter(g=>g.provider===id);
   check(grants.length,'missing replacement');
   return {eligible:true,options:[],grants:[{replaces,spells:grants}],reasons:[]};
 }
 const mods=c.mods;
 const base=access.derive(library,{actor,cls,level,mods});
 const trusted={actor,edition:library.edition,revision:L.digest,mods,books};
 if(form==='style-choice'){
   const route=g.routes[0];
   check(level===row.data.minLevel&&c.award.slot==='fighting-style'&&c.award.open===true,'style already committed');
   const options=route.spells.filter(k=>L.hasSource(library.lookup(k),books));
   if(!Object.keys(picks).length)return {eligible:true,options,grants:[],reasons:[]};
   fields(picks,['cantrips']);
   const origins=[{actor,group:id,verified:true,since:level,picks:picks.cantrips}];
   const grants=traits.bind(library,base,{...trusted,origins}).grants.filter(t=>t.provider===id);
   check(grants.length===route.count,'wrong count');
   return {eligible:true,options,grants,reasons:[]};
 }
 fields(picks,[]);
 const {features,subject}=c;
 check(c.award.slot==='invocation'&&features?.learned?.some(t=>t.group===id),'not learned');
 const record={...trusted,features,policy};
 const grants=g.routes.flatMap(r=>r.spells.flatMap(k=>special.offers(library,base,record,k,subject)
   .filter(o=>o.provider===id).map(o=>special.project(library,base,record,o,subject).grants.at(-1))));
 check(grants.length,'no current use');
 return {eligible:true,options:[],grants,reasons:[]};
}
const branch={inventory,compile,bindings:{'expansion-spell-preview':preview}};
function open(){return require('../engine.cjs').create([branch])}
module.exports={branch,open};
