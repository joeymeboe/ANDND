// Exact live profile keys rather than fuzzy label or metadata joins.
'use strict';
const A=require('assert/strict'),fs=require('fs'),{hash}=require('./policy.cjs');
const {fixture}=require('../code/journey54.cjs'),C=require('../../../campaign/game-runtime.cjs').Characters,K=C.house43.creator;
const dm=require('../../../campaign/dm-house43.cjs').open(),out='private/architecture-audit/5.4/ui/';
const file=out+'grants.json',g=JSON.parse(fs.readFileSync(file)),rows=[],classes=Object.keys(K.classes);
function inspect(f){
 const s=f.state.play,k=s.actor,a=s.sheets[k],p=C.profile(a),v=dm.view(f.state),old=g.runs[rows.length];
 A.equal(old.before,dm.head(f.state));A.equal(old.cls,a.cls);A.equal(old.seat,k);
 const offers=[],controls=v.actions.map(x=>x.id),seen=new Set();
 for(const t of f.offers()){
   const target=t.target;
   if(['step','go','subject','rest','stay','switch'].includes(t.op))continue;
   const id=target?.mode||target?.id||target?.action||null;
   const entry={id,op:t.op,verb:t.verb,control:controls.includes(t.id),key:t.id,label:t.label};
   if(!seen.has([id,t.op,t.verb].join('/')))offers.push(entry);
   seen.add([id,t.op,t.verb].join('/'));
 }
 const actions=[...new Set(p.actions||[])],features=[...new Set(p.features||[])];
 const held=[...new Set([...actions,...features])].filter(id=>C.house43.inactive(id,a.subclass));
 const psi=p.mystic?.powers.map(x=>({id:x.id,supported:x.supported,held:x.held}))||[];
 rows.push({cls:a.cls,slot:k,phase:old.phase,head:old.before,level:a.level,actions,features,held,offers,psi,rituals:p.rituals||[]});
}
for(let i=0;i<classes.length;i++){
 const partyBuild=K.party(K.defaults(classes[i]),K.defaults(classes[(i+1)%classes.length]));
 const f=fixture({partyBuild},dm);
 for(const level of [1,5]){
   if(level===5)f.train();
   for(const seat of ['hero','ally']){
     if(f.state.play.actor!==seat)f.act(f.offers().find(a=>a.op==='switch'));
     inspect(f);
   }
   f.act(f.offers().find(a=>a.op==='switch'));
 }
 f.reach('mine-den-patrol-charge');if(f.state.play.fight)inspect(f);
}
A.equal(rows.length,g.runs.length);
fs.writeFileSync(out+'earned.json',JSON.stringify({grants:hash(fs.readFileSync(file)),rows}));
console.log(rows.length);
