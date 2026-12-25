'use strict';
const {plain,finding}=require('../brief/index.cjs');
const {expand}=require('../../../room-build/authoring/groups/groups.cjs');
function requireState(ok){if(!ok)throw Error('invalid-observation')}
function ids(list){
  requireState(Array.isArray(list)&&list.every(id=>typeof id==='string'&&id.length>0));
  const unique=new Set(list);
  requireState(unique.size===list.length);
  return unique;
}
// observation is a trusted snapshot from the reader. Offers are exact
// current choices, never a list inferred from the room inventory.
function observe(intent,observation){
 try{
  plain(observation);
  requireState(intent.version===1&&observation.version===1&&intent.room===observation.room);
  const {visible,revealed=[],removed=[],choices=[],bindings=[],parts=[]}=observation;
  const seen=ids(visible),known=ids(revealed),gone=ids(removed);
  const {room,packet}=intent.entry;
  const {file}=expand(packet.file,packet.context,packet.recipe);
  const registered=new Set(room.actions.filter(a=>a.visual).map(a=>a.key));
  const byId=new Map(file.objects.map(o=>[o.id,o]));
  const present=new Set();
  function show(id){
    const m=byId.get(id);
    if(!m||!seen.has(id)||gone.has(id)||(m.visibility==='when-revealed'&&!known.has(id)))return false;
    return !m.support?.parent||show(m.support.parent);
  }
  for(const id of byId.keys())if(show(id))present.add(id);
  const targets=new Map();
  function bind(key,id){
    if(!registered.has(key)||!present.has(id))return;
    if(targets.has(key)&&targets.get(key)!==id)targets.set(key,null);
    else targets.set(key,id);
  }
  for(const m of byId.values())bind(m.action,m.id);
  for(const b of bindings)bind(b.key,b.object);
  ids(choices.map(c=>c.id));
  const offers=choices.map(({id,key,label})=>{
    requireState(typeof key==='string'&&typeof label==='string');
    return {id,label,object:targets.get(key)??null};
  });
  const objects=file.objects.filter(m=>present.has(m.id)).map(({id,kind})=>{
    const components=parts.filter(p=>p.object===id&&p.visible===true&&p.removed!==true).map(p=>p.id);
    ids(components);
    return {id,kind,parts:components,choices:offers.filter(c=>c.object===id).map(c=>c.id)};
  });
  return {version:1,value:{room:intent.room,objects,offers},findings:[]};
 }catch{return {version:1,value:null,findings:[finding('invalid-observation','observer','Refresh reader choices and visible IDs.')]}}
}
// Both label and mesh hits route through this single resolver. The caller
// still commits through the reader and re-observes after any state change.
function resolve(snapshot,object,id){
  return snapshot?.value?.offers.find(c=>c.object===object&&c.id===id)?.id??null;
}
// One gate per displayed snapshot, shared by every mesh and label.
function bindDispatch(snapshot,commit){
  let submitted=false;
  return (object,id)=>{
    if(submitted||resolve(snapshot,object,id)===null)return false;
    submitted=true;
    commit(id);
    return true;
  };
}
module.exports={observe,resolve,bindDispatch};
