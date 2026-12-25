'use strict';
// Trusted view projection over the host journal. A power's target, a
// social roll or an apparent form alone never supplies a witness statement.
const {check,integer,key}=require('../rules-expansion/record.cjs');
const K=require('../spell-rulings/knowledge.cjs');
const {active}=require('../spell-rulings/routes.cjs');
const {appearance}=require('./effects.cjs').appearance;
const {same}=require('./n147-footprint.cjs');
const seats=['hero','ally'];
const base=['kind','actor','subject','revision','place','at','until','permitted','reviewed','channel'];
const surface=[...base,'instance','ref','visible','publicAppearance'];
const speech=[...base,'speaker','medium','language','audible','publicWords'];
const exact=(row,keys)=>Object.keys(row).length===keys.length&&keys.every(k=>Object.hasOwn(row,k));
// These are already reviewed display strings. Never interpolate names,
// dossier identifiers or an unreviewed fallback into the response.
function display(s,row,words){
  if(typeof words!=='string'||!words||words.trim()!==words||words.length>400||
     /[\p{Cc}\p{Cf}]/u.test(words))return false;
  const tokens=new Set(words.toLowerCase().split(/[^a-z0-9_-]+/));
  const privateKeys=Object.keys(s.units).filter(k=>!seats.includes(k));
  if([...privateKeys,row.instance,row.ref].some(k=>k&&tokens.has(k.toLowerCase())))return false;
  return typeof row.privateName!=='string'||!words.toLowerCase().includes(row.privateName.toLowerCase());
}
function project(s,k,spatial,placement){
  check(seats.includes(k)&&Object.hasOwn(s.seats,k));
  const result={appearances:[],testimony:[]};
  const footprint=placement.footprint(s,k,10000);
  if(!footprint||!K.present(s,k))return result;
  const observer=s.units[k],room=spatial.rooms.find(r=>r.id===observer.place);
  const view=room.views.find(v=>v.actor===k&&v.revision===s.revision&&same(v.from,observer.position));
  const senses=K.localSenses(s,k);
  if(!Array.isArray(view.facts)||senses.remote)return result;
  const unique=(out,line)=>{if(!out.includes(line))out.push(line)};
  for(const f of view.facts){
    if(!f||f.actor!==k||f.revision!==s.revision||f.place!==room.id||!key(f.subject)||f.subject===k||
       !footprint.creatures.includes(f.subject)||!K.present(s,f.subject)||f.permitted!==true||
       f.reviewed!==true||!integer(f.at,0,s.clock)||!integer(f.until,s.clock+1,1000000000))continue;
    const t=s.units[f.subject];
    if(t.dead||!t.hp||t.incapacitated)continue;
    if(f.kind==='appearance'&&exact(f,surface)&&f.visible===true&&f.channel==='sight'&&!senses.blinded){
      const row=active(s,f.subject,'disguise-self');
      if(!row||row.ref!==f.ref||row.instance!==f.instance||!display(s,f,f.publicAppearance))continue;
      // Delegate awareness, duration and true sight to the original effect.
      const scene={id:room.id,revision:s.revision,
        entities:[k,f.subject].map(id=>({id,kind:'creature',position:s.units[id].position})),
        known:(a,b)=>a===k&&b===f.subject,
        ray:(a,b,id)=>({visible:id===f.subject&&same(a,observer.position)&&same(b,t.position)})};
      if(appearance(s,f.subject,k,scene)===f.ref)unique(result.appearances,f.publicAppearance);
    }
    if(f.kind==='testimony'&&exact(f,speech)&&f.channel==='sound'&&f.medium==='speech'&&
       f.audible===true&&f.speaker===f.subject&&f.at===s.clock&&!senses.deafened&&
       !observer.deafened&&!t.silenced&&Array.isArray(observer.languages)&&
       K.comprehends(s,k,f,'sound')&&display(s,f,f.publicWords))
      unique(result.testimony,f.publicWords);
  }
  return result;
}
module.exports={project,display};
