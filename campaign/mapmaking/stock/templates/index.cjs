'use strict';
// Templates suggest visual dressing. Only explicit requests or an enabled
// dressing policy add optional markers. All actions remain with the source.
const templates=Object.freeze({
 dining:{parent:'table',parts:['pitcher','taper'],seats:2},
 tabletop:{parent:'table',parts:['pitcher','taper']},
 fireplace:{parent:'hearth',parts:['taper','art']},
 'writing-desk':{parent:'desk',parts:['seat','books','scroll']},
 bedroom:{parent:'bed',parts:['nightstand','wardrobe']},
 'reading-area':{parent:'chair',parts:['table','books']},
 shelving:{parent:'shelf',parts:['books','scroll']},
 'kitchen-station':{parent:'stove',parts:['worktable','service']},
 study:{parent:'desk',parts:['seat','books','scroll']},
 booth:{parent:'table',parts:['seat','pitcher'],seats:2}
});
const parts=Object.freeze({
 pitcher:{kind:'pitcher',support:'top'},taper:{kind:'taper',support:'top'},
 books:{kind:'book-stack',support:'top'},scroll:{kind:'scroll',support:'top'},
 art:{kind:'wall-art',support:'wall'},seat:{kind:'chair',support:'floor',side:'south'},
 nightstand:{kind:'nightstand',support:'floor',side:'east'},
 wardrobe:{kind:'wardrobe',support:'floor',side:'west'},
 table:{kind:'table',support:'floor',side:'east'},
 worktable:{kind:'table',support:'floor',side:'east'},
 service:{kind:'service',support:'top'}
});
const sides=['east','west','north','south'];
const opposite={east:'west',west:'east',north:'south',south:'north'};
const check=(ok,code)=>{if(!ok)throw Object.assign(new RangeError(code),{code});};
const token=s=>typeof s==='string'&&s.length<=96&&/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(s)&&s!=='constructor';
const record=x=>x&&typeof x==='object'&&!Array.isArray(x)&&[Object.prototype,null].includes(Object.getPrototypeOf(x));
function fields(x,allowed){check(record(x)&&Object.keys(x).every(k=>allowed.includes(k)),'fields');}
function list(xs,allowed){check(Array.isArray(xs)&&new Set(xs).size===xs.length&&xs.every(x=>allowed.includes(x)),'roles');return xs;}
function safe(x,depth=0){
 check(depth<32,'depth');
 if(x===null||typeof x==='string'||typeof x==='boolean'||Number.isFinite(x))return;
 check(Array.isArray(x)||record(x),'data');
 for(const k of Reflect.ownKeys(x)){
   if(Array.isArray(x)&&k==='length')continue;
   const d=Object.getOwnPropertyDescriptor(x,k);
   check(typeof k==='string'&&!['__proto__','constructor','prototype'].includes(k)&&Object.hasOwn(d,'value'),'data');
   safe(d.value,depth+1);
 }
}
function band(r,side,index=0,count=1){
 const [x,y,w,d]=r;
 check([x,y,w,d].every(Number.isSafeInteger)&&w>0&&d>0,'region');
 if(side==='east'||side==='west'){
   const n=Math.min(5,Math.floor(w/3)),span=Math.floor(d/count);
   check(n>=2&&span>=2,'seat-region');
   return [side==='east'?x+w-n:x,y+index*span,n,span];
 }
 const n=Math.min(5,Math.floor(d/3)),span=Math.floor(w/count);
 check(n>=2&&span>=2,'seat-region');
 return [x+index*span,side==='south'?y+d-n:y,span,n];
}
function expand(intent,policy={}){
 try{
   safe(intent); // Policy is trusted local data, never executable input.
   fields(intent,['version','room','objects','groups','overrides','environment']);
   check(intent.version===1&&token(intent.room)&&Array.isArray(intent.objects)&&Array.isArray(intent.groups),'intent');
   const {catalog,dressing=false}=policy;
   check(catalog?.version===1&&Array.isArray(catalog.models)&&typeof dressing==='boolean','catalog');
   const overrides=intent.overrides??{};
   check(record(overrides),'overrides');
   const markers=structuredClone(intent.objects),byId=new Map(),components=[],requirements=[],variants={},omissions=[];
   for(const m of markers){check(token(m.id)&&!byId.has(m.id)&&token(m.kind)&&Array.isArray(m.region),'marker');byId.set(m.id,m);}
   const used=new Set(),generated=new Set();
   function add(root,role,spec,position,required){
     const id=root.id+'-'+role;
     check(token(id)&&!byId.has(id),'collision');generated.add(id);
     const override=overrides[id]??{};
     fields(override,['omit','size','model']);
     check(override.omit===undefined||typeof override.omit==='boolean','override');
     check(!required||!override.omit,'required-omission');
     if(override.omit){omissions.push({id,reason:'override'});return null;}
     const support=spec.support==='top'?{parent:position.parent??root.id,surface:'top'}:spec.support;
     const parent=byId.get(position.parent??root.id);
     check(parent&&(!required||parent.required),'parent');
     if(spec.support==='wall')check(root.wall,'wall');
     let region;
     try{region=position.side?band(root.region,position.side,position.index??0,position.count??1):[...parent.region];}
     catch(e){if(required)throw e;omissions.push({id,reason:'seat-region'});return null;}
     const m={id,kind:spec.kind,region,...(spec.support==='wall'?{wall:root.wall}:{}),
       facing:position.side?opposite[position.side]:spec.support==='wall'?'inward':'any',
       support,clearance:spec.support==='floor'?'front':'none',required,source:root.source,
       certainty:'artistic',action:null,visibility:root.visibility};
     let choices=catalog.models.filter(v=>v.kind===spec.kind&&v.support===spec.support);
     if(override.size!==undefined){
       check(Array.isArray(override.size)&&override.size.length===3&&override.size.every(n=>Number.isFinite(n)&&n>0),'size');
       choices=choices.filter(v=>v.size.every((n,i)=>n===override.size[i]));
     }
     if(override.model!==undefined){check(token(override.model),'model');choices=choices.filter(v=>v.id===override.model);}
     if(!choices.length){
       check(!required,'missing-required-model');
       omissions.push({id,reason:'missing-model'});return null;
     }
     if(spec.support==='top'){
       const pSupport=typeof parent.support==='string'?parent.support:'top';
       const parents=catalog.models.filter(v=>v.kind===parent.kind&&v.support===pSupport&&
         (!Object.hasOwn(variants,parent.id)||variants[parent.id].includes(v.id)));
       const fits=(p,c)=>p.surfaces.some(t=>t.id==='top'&&
         ((c.footprint[0]<=t.size[0]&&c.footprint[1]<=t.size[1])||
          (c.footprint[1]<=t.size[0]&&c.footprint[0]<=t.size[1])));
       const viable=parents.filter(p=>choices.some(c=>fits(p,c)));
       if(!viable.length){check(!required,'missing-required-top');omissions.push({id,reason:'missing-top'});return null;}
       choices=choices.filter(c=>viable.some(p=>fits(p,c)));
       variants[parent.id]=viable.map(p=>p.id).sort();
     }
     markers.push(m);byId.set(id,m);
     variants[id]=choices.map(v=>v.id).sort();
     components.push({id,parent:parent.id,relation:spec.support==='top'?'on':spec.support==='wall'?'above':
       role.startsWith('seat-')?'seat':'beside',...(position.side?{side:position.side,index:position.index??0,count:position.count??1}:{})});
     return m;
   }
   for(const group of [...intent.groups].sort((a,b)=>a.parent.localeCompare(b.parent))){
     fields(group,['parent','template','seats','surface','art','parts','required']);
     const root=byId.get(group.parent),spec=templates[group.template];
     check(root&&Object.hasOwn(templates,group.template)&&root.kind===spec.parent&&root.support==='floor'&&!used.has(root.id),'group');
     used.add(root.id);
     const allowed=spec.parts.filter(p=>p!=='seat');
     const explicit=group.parts!==undefined||group.surface!==undefined||group.art!==undefined||group.seats!==undefined;
     let requested=group.parts===undefined?(explicit?[]:dressing?spec.parts.filter(p=>p!=='seat'):[]):list(group.parts,allowed);
     if(group.surface!==undefined)requested=[...requested,...list(group.surface,allowed.filter(p=>parts[p].support==='top'))];
     if(group.art!==undefined){check(typeof group.art==='boolean'&&allowed.includes('art'),'art');if(group.art)requested.push('art');}
     check(new Set(requested).size===requested.length,'roles');
     let seatCount=group.seats??(!explicit&&dressing?spec.seats??(spec.parts.includes('seat')?1:0):0);
     let seatSides=[];
     if(Array.isArray(seatCount)){seatSides=list(seatCount,sides);}
     else{
       check(Number.isSafeInteger(seatCount)&&seatCount>=0&&seatCount<=8,'seats');
       for(let i=0;i<seatCount;i++)seatSides.push(spec.parent==='table'?(i%2?'west':'east'):'south');
     }
     check(!seatSides.length||spec.parts.includes('seat')||spec.seats!==undefined,'seats');
     const required=new Set(group.required??[]);
     check(Array.isArray(group.required??[])&&required.size===(group.required??[]).length,'required');
     const roles=[];
     const totals=Object.fromEntries(sides.map(s=>[s,seatSides.filter(t=>t===s).length])),seen={};
     for(const side of seatSides){
       const index=seen[side]??0;seen[side]=index+1;
       roles.push({role:'seat-'+side+'-'+(index+1),spec:parts.seat,
         position:{side,index,count:totals[side]}});
     }
     // Place floor parents before their supported accessories.
     const order=spec.parts.filter(p=>requested.includes(p));
     for(const name of order){
       const parent=spec.parent==='chair'&&name==='books'?root.id+'-table':root.id;
       roles.push({role:name,spec:parts[name],position:{parent,side:parts[name].side}});
     }
     check([...required].every(r=>roles.some(p=>p.role===r)),'required-role');
     for(const r of roles){
       const parent=r.position.parent&&byId.get(r.position.parent);
       const must=required.has(r.role);
       check(!must||root.required,'optional-parent');
       if(r.position.parent&&!parent){check(!must,'missing-required-parent');continue;}
       add(root,r.role,r.spec,r.position,must);
     }
   }
   check(Object.keys(overrides).every(id=>generated.has(id)),'unknown-override');
   for(const m of markers){
     const support=typeof m.support==='string'?m.support:'top';
     requirements.push({id:m.id,kind:m.kind,support,required:!!m.required});
     if(!Object.hasOwn(variants,m.id)){
       const ids=catalog.models.filter(v=>v.kind===m.kind&&v.support===support).map(v=>v.id).sort();
       check(ids.length||!m.required,'missing-required-model');variants[m.id]=ids;
     }
   }
   return {version:1,value:{markers,requirements,variants,components,omissions},findings:[]};
 }catch(e){
   return {version:1,value:null,findings:[{code:e.code??'invalid-template',owner:'stock',severity:'hold',
     subject:'templates',cause:e.code??'invalid-template',suggestedChange:'Check the template, roles and available models.',evidenceRef:null}]};
 }
}
module.exports={templates,expand};
