// The same five-foot cells survive walking, joining initiative and returning.
// Rebuild from checked intents on cold import. No UI callback rolls dice.
const Square=(()=>{
 'use strict';
 const {at,pos,key,same,distance}=SquareMap;
 const check=(v,msg='Invalid square adventure.')=>{if(!v)throw Error(msg)};
 const copy=x=>JSON.parse(JSON.stringify(x));
 const canonical=x=>JSON.stringify(x,(_,o)=>o&&typeof o==='object'&&!Array.isArray(o)?
   Object.fromEntries(Object.keys(o).sort().map(k=>[k,o[k]])):o);
 const map=doc=>SquareMap.compile(doc);
 function initial(m,seed,cls,heroBuild){
   const d=m.doc,actors={},positions={},intro=d.startLevel===1;
   const party=intro&&heroBuild?.creator===2?Characters.creator2.members(heroBuild):
     intro&&heroBuild?.creator===1?Characters.creator.members(heroBuild):null;
   if(heroBuild&&!party){
     check(intro||d.encounters||d.id==='beacon'&&d.revision===1);
     Area.keys(heroBuild,'cls name origin background scores skills kit prepared',intro?'':'custom');
     check(cls===heroBuild.cls);
   }
   check(Number.isSafeInteger(seed)&&seed>=0&&seed<=0xffffffff&&(party?cls===party.hero.cls:
     ['fighter','wizard'].includes(cls)||!intro&&heroBuild&&cls==='pugilist'));
   for(const id of ['hero','ally']){
     const type=id==='hero'?cls:cls==='fighter'?'wizard':'fighter',draft=id==='hero'&&heroBuild;
     const person=party?party[id]:intro?(draft?Characters.starting(draft,id):Characters.intro(type,id)):
       Characters.create(draft||Characters.defaults(type),id);
     if(id==='ally'&&person.name===actors.hero.name)person.name='Nell';
     actors[id]={...person,potions:intro?0:1,dead:false};
     Characters.creator2?.seedPack?.(actors[id],seed);
     positions[id]=at(d.start[id]);
   }
   return {map:d.id,mapVersion:d.revision,revision:0,seed,startSeed:seed,heroClass:cls,...(heroBuild?{heroBuild:copy(heroBuild)}:{}),
     ...(d.encounters?{away:Object.fromEntries(d.encounters.map(e=>[e.floor,{
       foe:{...at(e.at),hp:m.profileAt(e.floor).maxHp},outcome:null
     }])),completedAt:null}:{}),
     floor:d.entry,members:['hero','ally'],actors,positions,selected:'hero',waiting:null,
     foe:{...at(d.encounter.at),hp:m.profile.maxHp},walk:null,itemOwner:null,
     doors:[],arrivals:0,book:SpellPractice.initial(),scene:'roam',battle:null,encounters:0,
     effects:[],outcome:null,history:[]};
 }
 // Keep the active opponent in s.foe for the same combat adapter on every
 // floor. Only inactive encounter floors have a record in away.
 function site(m,s,floor){
   if(!m.encounter(floor))return null;
   return !m.doc.encounters||floor===s.floor?s:s.away[floor];
 }
 function complete(doc,s){
   return !!s&&(doc.encounters?Number.isSafeInteger(s.completedAt)&&s.completedAt>0:s.outcome==='victory');
 }
 function markReturn(m,s){
   if(!m.doc.encounters||s.completedAt||s.floor!==m.doc.entry||s.walk||s.battle||
       (m.doc.item&&(!s.members.includes(s.itemOwner)||!s.actors[s.itemOwner].hp))||s.outcome!=='victory')return;
   if(m.doc.encounters.every(e=>s.away[e.floor]?.outcome==='victory'))s.completedAt=s.revision+1;
 }
 function visibleLinks(m,s){
   return m.get(s.floor).links.filter(l=>!l.hidden&&!l.disabled);
 }
 // Edition 2 can have one active spell per caster. Earlier parties retain
 // their exact single-record wire format, including partial-round seconds.
 const expanded=s=>s.actors.hero.creator===2;
 const focuses=s=>s.concentrations??(s.concentration?[s.concentration]:[]);
 const includesAlly=f=>f.caster==='ally'||f.targets.includes('ally');
 function units(m,s){
   const out={};
   for(const id of ['hero','ally']){
     const p=s.positions[id]||(id==='ally'&&s.waiting?.floor===s.floor?s.waiting.at:null);
     const a=s.actors[id];
     if(!p||a.dead)continue;
     out[id]={...p,id,stationary:!s.members.includes(id),hp:a.hp,maxHp:Characters.profile(a).maxHp,name:a.name,cls:a.cls};
   }
   for(const f of focuses(s)){
     const tag={fly:'fly',invisibility:'invisible',bless:'blessed','shield-of-faith':'faith',
       blur:'blurred',barkskin:'barkskin',heroism:'heroic','divine-favor':'divineFavor'}[f.spell];
     if(tag)for(const id of f.targets)if(out[id])out[id][tag]=true;
   }
   for(const f of s.buffs||[]){
     const u=out[f.target];
     if(!u)continue;
     if(f.spell==='longstrider')u.longstrider=true;
     else if(f.spell==='mage-armor')u.mageArmor=true;
     else if(f.hp)u.tempHp=f.hp;
   }
   const profile=m.profileAt(s.floor);
   if(profile&&s.foe.hp){
     out.guardian={id:'guardian',...s.foe,cls:profile.cls,name:profile.name,maxHp:profile.maxHp};
   }
   return out;
 }
 function view(m,s){
   const grid=m.adapter(s),all=units(m,s),visible={...all};
   if(all.guardian&&!s.members.some(id=>grid.sight({units:all},all[id],all.guardian).visible))
     delete visible.guardian;
   const i=m.doc.item;
   const item=i&&i.floor===s.floor&&!s.itemOwner&&
     s.members.some(id=>grid.sight({units:all},all[id],at(i.at)).visible)?i:null;
   const v={units:visible,links:visibleLinks(m,s),grid,item};
   const floor=m.doc.floors.find(f=>f.id===s.floor);
   if(Object.hasOwn(floor,'furnishings'))v.furnishings=floor.furnishings;
   return v;
 }
 // The tape is also the checkpoint for completed encounters, so a settled
 // effect cannot be resurrected by editing a snapshot. Keep only a bounded
 // per-document validation cache. Cache entries hold copies, never player refs.
 const recent=new WeakMap();
 // Derive discoveries from completed crossings only. The history already
 // persists those decisions, so old and new saves share exactly one format.
 
 function remember(doc,s,trail={floors:[doc.entry],links:[]}){
   const encoded=canonical(s);
   check(encoded.length<=225000,'This expedition has reached its save limit.');
   recent.set(doc,{doc:canonical(doc),encoded,state:copy(s),trail});
   return s;
 }
 function restore(doc,s){
   const m=map(doc);
   check(s.map===doc.id&&s.mapVersion===doc.revision&&s.revision===s.history?.length&&Array.isArray(s.history)&&
     s.history.length<=3500&&JSON.stringify(s).length<=225000);
   const previous=recent.get(doc);
   if(previous&&canonical(doc)===previous.doc&&canonical(s)===previous.encoded)return [m,copy(previous.state),previous.trail];
   const x=initial(m,s.startSeed,s.heroClass,s.heroBuild);
   let trail={floors:[doc.entry],links:[]};
   for(const c of s.history){
     check(JSON.stringify(c).length<=1500);
     trail=applyTracked(m,x,c,trail);markReturn(m,x);x.history.push(c);x.revision++;
   }
   check(canonical(x)===canonical(s),'Square adventure does not match its recorded choices.');
   return [m,remember(doc,x,trail),trail];
 }
 
 function validate(doc,s){restore(doc,s);return s}
 // Only a visited square board is shown in full by the exploration renderer.
 // Send no unvisited layout, inactive actor, hidden exit or quest information.
 function chart(doc,state){
   const [m,s,trail]=restore(doc,state);
   if(s.battle||s.outcome==='defeat')return null;
   const {units}=view(m,s),who=units[s.selected],other=units.guardian;
   if(!who)return null;
   const {name,q,r}=who;
   // Match the stationary exploration pose in Board3D.prepare.
   const facing=(other?Math.atan2(other.q-q,r-other.r):.28)*180/Math.PI;
   return {revision:s.revision,floor:s.floor,active:{name,q,r,facing},
     floors:trail.floors.map(id=>{
       const grid=m.get(id);
       const cells=grid.cells.map(({q,r,terrain,height})=>({q,r,wall:terrain==='wall',height:(height||0)/doc.feet}));
       const links=visibleLinks(m,{floor:id}).map(l=>({
         id:l.id,kind:l.kind,...at(l.from),locked:!!l.locked,
         ...(trail.links.includes(l.id)?{to:l.to}:{})
       }));
       return {id,name:grid.name,cells,links};
     })};
 }
 
 throw Error('Retired square gameplay');
})();
