'use strict';
// This pass proposes source relations. It cannot grant an item, add a route,
// reveal a secret or select a model. Use IDs rather than recopying context.
const conditions=/\b(?:only if|if|when(?:ever)?|unless|after|before|until|while|once|upon|as soon as|provided|should|on (?:a |the )?(?:failure|success|failed|successful)|as long as|otherwise)\b/gi;
const verbs={
  encounter:'attack|ambush|fight|pursue|flee|retreat|appear|arrive|emerge|awaken|spawn|summon|patrol|guard|wait|lurk|hide|defend|watch|rush|reinforce|occupy|sleep',
  relation:'open|unlock|lock|lead|connect|reach|return|descend|ascend|require|allow|bar|block|close|seal|contain|hold|cover|conceal|hide|carry|wear|keep|protect',
  consequence:'find|found|reveal|notice|discover|detect|spot|see|take|took|suffer|inflict|deal|receive|gain|grant|yield|give|lose|fall|trigger|release|explode|sound|alert|wake|become|cause|die|heal|poison|stun|restore|reduce|increase|save|kill|destroy|break|escape|drop|offer|award|earn|pay|cost|worth|provide',
  trigger:'enter|leave|touch|pull|push|press|remove|move|lift|disturb|step|cross|turn|read|drink|eat|attempt|check|search|inspect|examine|investigate|approach|interact|try|fail|succeed|pass|cast|roll|activate|disarm|use|choose'
};
const dictionary=new Map();
for(const [kind,list] of Object.entries(verbs))for(const verb of list.split('|')){
  const stem=verb.replace(/e$/,'');
  for(const form of [verb,verb+'s',verb+'es',verb.replace(/y$/,'ies'),stem+'ed',stem+'ing'])
    if(!dictionary.has(form))dictionary.set(form,{verb,kind});
}
for(const [form,root] of Object.entries({hidden:'conceal',opens:'open',taken:'take',dealt:'deal',fell:'fall',
  worn:'wear',carried:'carry',stunned:'stun',trapped:'trigger',dropped:'drop',led:'lead',stepped:'step',found:'find'}))
  dictionary.set(form,dictionary.get(root));
function associate({body,row,parts,add}){
  const fields=parts.slice();
  const within=(lo,hi)=>fields.filter(x=>x.start>=lo&&x.end<=hi);
  const terms=fields.filter(x=>['entity','reference'].includes(x.f.kind)).sort((a,b)=>a.start-b.start);
  const cues=[];
  for(const m of body.matchAll(conditions)){
    const start=m.index,comma=body.indexOf(',',start);
    const end=comma<0||body.slice(0,start).trim()&&!/^(?:and|or|but)$/i.test(body.slice(0,start).trim())?body.length:comma;
    const cue=add('condition',start,end,{marker:m[0].toLowerCase(),negative:/unless|fail|not|never/i.test(body.slice(start,end))},
      within(start,end).map(x=>x.f.id));
    cues.push({start,end,f:cue});
  }
  const context=cues.map(x=>x.f.id);
  const mentions=[...body.matchAll(/\b[a-z]+\b/gi)].filter(m=>dictionary.has(m[0].toLowerCase())&&
    !fields.some(x=>x.start<=m.index&&x.end>m.index&&['entity','check','reference'].includes(x.f.kind)));
  const edges=[];
  for(const [i,m] of mentions.entries()){
    const at=m.index;
    const {verb,kind}=dictionary.get(m[0].toLowerCase());
    const before=terms.filter(x=>x.end<=at),after=terms.filter(x=>x.start>at);
    const inCue=cues.find(x=>x.start<=at&&x.end>at);
    const actor=verb==='open'||verb==='unlock'?before.findLast(x=>x.f.name==='key')||before.at(-1):
      kind==='encounter'?before.findLast(x=>['actor','creature','unknown'].includes(x.f.type))||before.at(-1):before.at(-1);
    const next=mentions[i+1]?.index??body.length;
    const target=after.find(x=>x.start<next&&(!inCue||x.end<=inCue.end)&&
      !cues.some(c=>c.start>at&&x.start>=c.start));
    const attached=within(at,next).filter(x=>['dice','quantity','check','stat','damage'].includes(x.f.kind));
    const links=[...context,...[actor,target,...attached].filter(Boolean).map(x=>x.f.id)];
    const event=add(inCue?'trigger':kind,at,at+m[0].length,{verb,actor:actor?.f.id,target:target?.f.id,
      conditions:context,negative:row.negative,alternative:row.alternative,
      values:attached.map(x=>x.f.id)},links);
    if(inCue)inCue.f.links.push(event.id);
    edges.push(event);
  }
  for(const m of body.matchAll(/\b(?:beneath|under(?:neath)?|above|behind|inside|within|beside|near|atop|against|between|in|on|next to|in front of|south of|north of|east of|west of)\b/gi)){
    const before=terms.filter(x=>x.end<=m.index).at(-1),after=terms.find(x=>x.start>m.index);
    if(before&&after)add('relation',m.index,m.index+m[0].length,{verb:m[0].toLowerCase(),actor:before.f.id,target:after.f.id},
      [before.f.id,after.f.id]);
  }
  const checks=fields.filter(x=>x.f.kind==='check').map(x=>x.f.id);
  // Keep the complete effect phrase, including qualifiers absent from the
  // normalized verb, so the handoff can distinguish a roll from a reward.
  if(cues.length||checks.length){
    const first=cues[0];
    const start=first&&first.end<body.length?first.end+1:0;
    const end=first&&first.end===body.length?body.slice(0,first.start).trimEnd().length:body.length;
    if(end>start&&body.slice(start,end).trim()){
      const from=start+body.slice(start,end).search(/\S/);
      add('effect',from,end,{conditions:context,checks,negative:row.negative,alternative:row.alternative},
        [...context,...checks,...edges.map(e=>e.id),...within(from,end).map(x=>x.f.id)]);
    }
  }
}
module.exports={associate};
