'use strict';
// Comparison adapter for the signed introductory authoring group. All actions
// still belong to the original reader, its host and the tactical writer.
const {Area:A,Square:B}=require('../game-runtime.cjs');
const {prepare}=require('./introductory.cjs');
const {compile}=require('./placement.cjs');
const {check,digest,fields}=require('../rules-expansion/record.cjs');
const PIN='27fe207eb3ef8135b450173fffb56b99308cd329ade5410da8b9922921d6202d';
const sorted=x=>JSON.stringify(x,(_key,v)=>v&&typeof v==='object'&&!Array.isArray(v)?
  Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
const signed=x=>digest(sorted(x).replace(/[\x7f-\uffff]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'))+'\n');
const stamp=x=>digest(A.canonical(x));
function bind(role,register,files){
  check(role==='editor'&&typeof register==='string'&&digest(register)===PIN);
  const catalog=JSON.parse(register);
  fields(files,Object.keys(catalog.files));
  for(const [k,pin] of Object.entries(catalog.files))check(typeof files[k]==='string'&&digest(files[k])===pin);
  const read=k=>JSON.parse(files[k]);
  const {source,staged}=files;
  const input={source,staged,manifest:read('manifest'),review:read('review')},marks=read('marks');
  const fingerprint=digest(sorted([input,marks]));
  const registry=compile(input,marks,fingerprint),intro=prepare(input,marks,fingerprint,files.raw,
      catalog.files.raw,files.extra,catalog.files.extra);
  const group=read('raw'),cast=read('cast'),spec=group.actors,area=A.read(staged);
  check(!catalog.permissions.length&&catalog.revision===group.revision&&catalog.physicalPlacement===null);
  const speakers=catalog.actors.map(z=>{
    const voice=cast.speakers.find(p=>p.actor===z.id);
    const member=area.people.find(p=>signed(p.id)===voice.reader);
    const response=spec.responses.find(r=>r.id===member.id);
    check(voice.other===z.aliasExcluded&&signed(voice)===z.voice&&signed(member.text)===z.reply);
    check(signed(response.known)===z.knowledge&&signed(member)===voice.source);
    const handle=registry.owner('people',member.at,member.id);
    check(signed(['people',member.id,member.at])===z.initial);
    return {member,response,identity:z.id,handle};
  });
  const handles=[registry.owner('roles',spec.initial,spec.entryRole),registry.owner('roles',spec.waiting,spec.waitRole)];
  const map=area.encounter.map,template=map.encounter.template,profile=B.map(map).profile;
  const foe=registry.owner('encounters',area.encounter.at,template);
  check(catalog.tactical.source===signed(area.encounter)&&catalog.tactical.map===signed(map));
  check(new Set([...speakers.map(p=>p.handle),...handles,foe]).size===5);
  const trials=read('trials');
  check(trials.length===catalog.cases.length&&trials.every((t,i)=>signed(t)===catalog.cases[i].reference));
  function session(config){
    const api=intro.open(config);
    const id=key=>stamp([PIN,config.play,key]);
    function state(input,expected){
      fields(input,['text','head']);
      check(typeof expected==='string'&&input.head===expected);
      const s=api.restore(input);
      const visitor=s.reader.actor;
      const at=s.reader.at[visitor];
      const position=s.pair===spec.initial?0:s.pair===spec.waiting?1:-1;
      check(position>=0||s.pair===null);
      const identities=speakers.map(({member,identity,response})=>{
        const contacts=s.contacts.filter(c=>c.speaker===member.id);
        const history=contacts.map(c=>{
          const command=s.entries.find(e=>e.id===c.id);
          check(command.actor===c.actor);
          const room=command.at===spec.initial?0:command.at===spec.waiting?1:-1;
          check(room>=0);
          return [c.id,c.actor,handles[room],signed(response.event)];
        });
        return {id:id(identity),role:position<0?null:handles[position],seen:position>=0&&s.pair===at,
          status:position<0?'removed':position===1?'waiting':'initial',history:stamp(history),
          contacts:history.filter(h=>h[1]===visitor).length};
      });
      const templateId=id(catalog.tactical.id),b=s.board;
      let combat=null;
      if(b){
        const starts=s.uses.filter(v=>v.action===group.rules.encounter);
        check(starts.length===b.encounters&&b.encounters<=1);
        const result=b.outcome||null;
        const awards=s.reader.history.filter(h=>h.action.verb==='victory');
        check(awards.length===Number(result==='victory'));
        const receipts=b.effects.map(stamp);
        const enemy=b.battle?.units.guardian;
        combat={id:templateId,profile:stamp(profile),status:result??(b.battle?'active':'approach'),
          instances:1,revision:b.revision,alive:enemy?enemy.hp>0:b.foe.hp>0,
          effect:stamp(receipts),credit:awards.length,audience:stamp(awards.map(q=>q.audience)),
          triggerCount:starts.length,resource:stamp([b.actors,b.foe,b.seed,b.battle?.units??null])};
      }
      const projection={identities,combat,revision:s.entries.length,reader:stamp(api.view(s)),permissions:[]};
      return A.freeze({...projection,basis:stamp([PIN,expected,projection])});
    }
    function verify(input,head,claim){
      const projected=state(input,head);
      check(A.canonical(projected)===A.canonical(claim));
      return projected;
    }
    return Object.freeze({api,state,verify});
  }
  return Object.freeze({session});
}
module.exports=Object.freeze({bind});
