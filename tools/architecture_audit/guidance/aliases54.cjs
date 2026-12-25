'use strict';
const A=require('assert/strict'),fs=require('fs'),{hash}=require('./policy.cjs'),dir='private/architecture-audit/5.4/ui/';
const {fixture}=require('../code/journey54.cjs'),C=require('../../../campaign/game-runtime.cjs').Characters,K=C.house43.creator,all=Object.keys(K.classes);
const open=()=>require('../../../campaign/dm-house43.cjs').open(),dm=open(),cold=open();
const rows=JSON.parse(fs.readFileSync(dir+'earned.json')).rows;
const aliases={wind:'second-wind',missile:'magic-missile','cards-draw':'draw-cards','card-draw':'draw-cards','ring-persona':'pug-persona','psychic-focus':'focus','telepathy':'telepathy',light:'light','pair-shortsword':'pair-shortsword','cards-force-menu':'force-a-card','card-search':'force-a-card','cards-ace-menu':'ace-in-the-hole','card-ace':'ace-in-the-hole','aim-start':'magic-missile'};
const groups={},seen=new Set();
for(const [i,row] of rows.entries())for(const t of row.offers){
 const k=t.label==='Cast Light'?'light':t.id;
 if(!Object.hasOwn(aliases,k)||seen.has(row.phase+'/'+k))continue;
 seen.add(row.phase+'/'+k);(groups[i]??=[]).push([k,t.key]);
}
const samples=[],errors=[],menus=new Set(['aim-start','cards-force-menu','cards-ace-menu','card-search','card-ace']);
for(const [index,tests] of Object.entries(groups)){
 const r=rows[index],i=Math.floor(index/5);
 const partyBuild=K.party(K.defaults(all[i]),K.defaults(all[(i+1)%all.length]));
 const f=fixture({partyBuild},dm);
 if(r.level===5){f.act(f.offers().find(x=>x.op==='switch'));f.act(f.offers().find(x=>x.op==='switch'));f.train()}
 if(r.slot==='ally'||r.phase==='encounter')f.act(f.offers().find(x=>x.op==='switch'));
 if(r.phase==='encounter'){f.act(f.offers().find(x=>x.op==='switch'));f.reach('mine-den-patrol-charge')}
 A.equal(dm.head(f.state),r.head);
 for(const [key,id] of tests)try{
   const choice=dm.view(f.state).actions.find(a=>a.id===id);A(choice);
   let state=f.state,labels=[],choices=[];
   function apply(pick){
     const head=dm.head(state);labels.push(pick.label);choices.push(pick.id);
     state=dm.choose(state,{id:pick.id,head});
     A.throws(()=>dm.choose(state,{id:pick.id,head}));
   }
   apply(choice);
   if(state.play.pending)apply(dm.view(state).actions.find(a=>a.verb==='confirm'));
   const current=dm.view(state),head=dm.head(state);
   A.deepEqual(cold.restore(structuredClone(state),head),state);
   const read=s=>{const a=s.play.sheets[r.slot];return {resources:a.resources,slots:a.slots,wind:a.wind,light:s.play.members[r.slot].light}};
   samples.push({index,key,id:aliases[key],phase:r.phase,seat:r.slot,labels,choices,head,origin:r.head,stage:menus.has(key)?'menu':'committed',before:read(f.state),after:read(state),next:current.actions.slice(0,2).map(v=>v.label),restored:true});
 }catch(e){errors.push({index,key,error:e.message.slice(0,110)})}
}
fs.writeFileSync(dir+'aliases.json',JSON.stringify({source:hash(fs.readFileSync(dir+'earned.json')),samples,errors},null,1));
console.log(samples.length,errors);
