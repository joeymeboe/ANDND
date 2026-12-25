'use strict';
// Additional scenery is opt-in. Closed containers, opaque wall faces and
// empty displays have no contents, cuts, switches, actions or travel data.
const stock=require('../../../stock/index.cjs');
const {fromModels}=require('../../../../room-build/assets/catalog/index.cjs');
const {make,top}=require('../../../../room-build/assets/models/parts.cjs');
const {withDetail}=require('../../../../room-build/assets/models/finish.cjs');
const {expand:expandGroups}=require('../../../../room-build/authoring/groups/groups.cjs');
const {hash,lock}=require('../../../../room-build/assets/catalog/compile.cjs');
const sides=[-1,1];
function pieces(){
  function prop(kind,support,draw,patch=[],id=kind){
    return withDetail(make('study-'+id,kind,support,draw,patch,{source:{type:'original',design:'contents-1'}}));
  }
  return [
    prop('shelf','floor',({box})=>{
      for(const s of sides)box(s*3.66,0,0,.36,2.8,4.96,'oak-dark');
      for(const h of [.32,2.45,4.68]){
        box(0,0,h,8,3,.32,'oak-mid');
        box(0,1.43,h,.98*8,.14,.17,'oak-light');
      }
      box(0,-1.29,.32,7.62,.18,4.44,'oak-shadow');
    },top(5,8,3),'open-shelf'),
    prop('pantry-set','top',({lathe,box,orb})=>{
      box(0,0,0,5,1.92,.16,'oak-dark');
      for(let j=-1;j<=1;j++){
        const x=1.58*j, h=1.33+.39*j;
        lathe(x,0,.16,.51,h,['amber','teal','umber'][j+1],.68);
        lathe(x,0,h+.16,.68,.25,'linen',.42);
        lathe(x,0,h+.41,.45,.18,'oak-light');
        orb(x,.63,h*.61,.29,.05,.23,'parchment');
      }
    }),
    prop('coat-rack','floor',({lathe,rod,orb})=>{
      lathe(0,0,0,1.73,.43,'oak-dark',1.02);
      lathe(0,0,.41,.44,10.41,'oak',.24);
      for(const s of sides)for(const t of sides){
        const k=1.19*s,l=1.19*t;
        rod([0,0,8],[k,l,9.44],.14,'oak-mid');
        orb(k,l,9.44,.23,.23,.25,'brass');
      }
      orb(0,0,10.91,.43,.43,.54,'oak-light');
    }),
    prop('linens','wall',({box,rod})=>{
      rod([-2.8,0,5.1],[2.8,0,5.1],.18,'oak');
      for(const s of sides){
        box(s*1.17,0,.25,2.16,.56,5.16,'linen');
        box(s*1.17,.23,.68,2.12,.15,.28,'teal');
        box(s*1.17,.18,.01,2.16,.17,.32,'ivory');
      }
    }),
    prop('niche','wall',({box})=>{
      box(0,-.25,0,4,.42,5,'mortar');
      box(0,.02,.43,3.27,.15,4.16,'charcoal');
      for(const s of sides)box(1.79*s,0,0,.42,.86,5,'stone');
      for(const z of [0,4.62])box(0,0,z,4,1,.38,'stone-light');
    }),
    prop('statue','floor',({lathe,box,orb,rod})=>{
      box(0,0,0,5.8,3.98,.62,'oak-dark');
      lathe(0,0,.61,1.92,5.8,'oak',1.02);
      lathe(0,0,6.32,1.04,2.35,'oak-mid',1.42);
      orb(0,-.21,9.73,1.14,1.02,1.19,'oak-light');
      for(const s of sides){
        rod([s*1.09,0,8.32],[s*2.32,.19,10.1],.48,'oak',.31);
        rod([s*2.32,.19,10.1],[s*1.13,.19,11.73],.31,'oak-mid');
      }
      box(0,0,11.61,2.94,2.32,.39,'oak-light');
    },top(12,2,2)),
    prop('crystal','top',({orb})=>orb(0,0,1,.98,.98,1,'slate',12)),
    // A plain place mat and plate stay put when separate items are removed.
    prop('service-place','top',({box,lathe})=>{
      box(0,0,0,2,2,.06,'linen');
      lathe(0,0,.06,.54,.15,'brass',.86);
      lathe(0,0,.21,.81,.04,'ivory');
    },[],'plate'),
    prop('chain','ceiling',({rod,box})=>{
      box(0,0,6.64,.98,.98,.32,'iron');
      for(let i=0;i<7;i++)for(const s of sides){
        const x=i%2?.3*s:0,y=i%2?0:.3*s;
        rod([x,y,i*.86+.1],[x,y,i*.86+1.48],.105,'iron');
        rod([-x,-y,i*.86+.1],[x,y,i*.86+.1],.105,'iron');
      }
    },[],'suspended'),
    prop('sconce','wall',({rod,box,lathe})=>{
      box(0,-.76,0,.72,.23,3.1,'iron');
      rod([0,-.76,.38],[0,.12,.65],.14,'bronze');
      lathe(0,.16,.6,.52,.62,'brass',.71);
      lathe(0,.16,1.22,.62,1.28,'glass',.47);
      lathe(0,.16,2.5,.71,.39,'iron',.26);
    },[],'unlit')
  ];
}
const opened=new WeakMap();
let extra;
function open(options={}){
  const base=stock.open(options);
  if(opened.has(base))return opened.get(base);
  extra??=fromModels(pieces());
  const catalog={...base.catalog,models:[...base.catalog.models,...extra.catalog.models],
    variants:{...base.catalog.variants}};
  const owns=new Set(extra.catalog.models.map(m=>m.id));
  for(const [k,v] of Object.entries(extra.catalog.variants))
    catalog.variants[k]=[...catalog.variants[k]??[],...v];
  catalog.revision=hash([base.catalog.revision,extra.catalog.revision]);
  const route=key=>(id,...args)=>(owns.has(id)?extra:base)[key](id,...args);
  const lib=Object.freeze({catalog:lock(catalog),get:route('get'),piece:route('piece'),pose:route('pose'),
    candidates:q=>[...base.candidates(q),...extra.candidates(q)],
    byKind:(...args)=>[...base.byKind(...args),...extra.byKind(...args)]});
  opened.set(base,lib);
  return lib;
}
// New packets contain only concrete markers. Keep the original expander
// for templates, overrides and all previous authoring formats.
function expand(intent,policy={}){
  const packet=intent.entry?.packet;
  if(!packet||packet.recipe.groups.length||Object.keys(intent.overrides??{}).length||
     !packet.context.sources.includes('population-study'))return stock.expand(intent,policy);
  const {file,context,recipe}=packet;
  const {objects}=expandGroups(file,context,recipe).file;
  const lib=open(policy.options),variants={},requirements=[];
  for(const m of objects){
    const support=typeof m.support==='string'?m.support:'top';
    variants[m.id]=lib.byKind(m.kind,support).map(v=>v.id);
    if(!variants[m.id].length)return {version:1,value:null,findings:[{
      severity:'hold',code:'missing-required-model',subject:m.id,owner:2,evidenceRef:'population'}]};
    requirements.push({id:m.id,kind:m.kind,support,required:m.required});
  }
  return {version:1,value:{markers:objects,requirements,variants,components:[],omissions:[]},findings:[]};
}
module.exports={open,expand};
