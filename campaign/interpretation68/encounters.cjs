'use strict';
const {hash}=require('./source.cjs');

// Keep the noun as evidence even when it cannot denote a local population.
// Work in the same joined, cited text as the clause facts.
function offset(row,f){
  let n=0;
  for(const r of row.ranges){
    if(r.ref===f.ranges[0].ref)return n+f.ranges[0].start-r.start;
    n+=r.end-r.start+1;
  }
  throw Error('Missing participant citation');
}
function exclusion(before,after,f){
  const left=before.split(/[,;]|\b(?:but|while|whereas)\b/i).at(-1);
  if(/\b(?:each|every|per|apiece)\b/i.test(left)||/^\s+(?:per|each(?=\s*[.,;!?]|$)|apiece|for (?:each|every))\b/i.test(after))return 'distributed';
  if(/\b(?:seats?|accommodates?|fits?|space for|room for|enough for|capacity(?: of| for)?|can hold|can house|can carry|up to)\s*$/i.test(left)||
    /^\s*(?:-\s*)?(?:capacity|seater|person|foot|feet|ft|inch|pound)\b/i.test(after))return 'capacity';
  if(/\b(?:depicts?|depicting|portrays?|portraying|shows?|showing|representing|represents?|resembles?|shaped like|looks? like|(?:murals?|statues?|images?|portraits?|paintings?|pictures?|figurines?|carvings?|reliefs?|frescoes?|tapestr(?:y|ies)|drawings?|illusions?|effig(?:y|ies)|sculptures?|mosaics?|corpses?|bodies|remains|bones|skulls?) of)\s+(?:the\s+)?$/i.test(before)||
    /^\s*(?:-\s*)?(?:statues?|images?|figurines?|paintings?|portraits?|carvings?|sculptures?|masks?|corpses?|skulls?|shaped)\b/i.test(after)||
    f.type==='creature'&&/\b(?:painted|carved|sculpted|depicted|dead|illusory)\b/i.test(f.modifier))return 'representation';
  if(/\b(?:hundred|thousand|million)\b/i.test(f.modifier)||/\b(?:between \w+ and|at least|at most|about|roughly|approximately|more than|less than)\s*$/i.test(before))return 'estimate';
}
// A noun mention alone cannot introduce an encounter. Require a counted
// subject, an explicit roster, or a coordinated continuation of one.
// Ambiguous readings stay in the original clause and its review packet.
function introduction(before,after,f,prior){
  const left=before.trim(),right=after.trim();
  if(!f.count&&!f.countOptions&&!f.countDice&&!f.countRanges?.length)return false;
  if(f.count===0||f.count===1&&f.plural||f.count>1&&!f.plural&&!f.name.endsWith('s'))return false;
  if(/\b(?:like|as|than|except|excluding|without|never|no|not|neither|between)\b/i.test(left))return false;
  if(/\b(?:depicts?|portrays?|shows?|images?|paintings?|portraits?|pictures?|frescoes?|tapestr(?:y|ies)|murals?|statues?|carvings?|sculptures?)\b/i.test(left))return false;
  const subject=/^(?:(?:encounters?|monsters?|creatures?|guards?)\s*:\s*|(?:there (?:are|is)|either|here (?:are|is))\s*|[-*•])?$/i.test(left);
  const conditional=/^(?:if|when|unless|once|after|upon|whenever|should)\b[^,]*,\s*(?:then)?$/i.test(left);
  const coordinated=prior&&/(?:\b(?:or|and)|,)$/.test(left);
  if(!subject&&!conditional&&!coordinated)return false;
  if(/^(?:['’]s?\b|[-–—]|to\s+\d)/i.test(right))return false;
  // A singular size word or profession in front of an unparsed noun
  // is particularly ambiguous. Require a predicate or a list boundary.
  if(!f.plural&&right&&!/^(?:[.,;:(!?]|(?:and|or|is|has|stands?|sits?|sleeps?|waits?|lies?|lurks?|watches|attacks?|appears?|arrives?|approaches|guards|patrols?|defends?|carries|holds|blocks|hides|can|will|may|does|in|at|on|near|beside|behind|under|with|named|called|if|when|unless)\b)/i.test(right))return false;
  return true;
}
function disposition(text){
  if(/\b(?:never|not|no|cannot|won't|don't|might|may|could)\b/i.test(text))return 'unresolved';
  if(/\b(?:friendly|peaceful|non[- ]hostile)\b/i.test(text))return 'friendly';
  if(/\b(?:asleep|sleep(?:s|ing)?|passive|dormant|neutral|indifferent)\b/i.test(text))return 'passive';
  if(/\b(?:hostile|attacks?|ambush(?:es)?)\b/i.test(text))return 'hostile';
  return 'unspecified';
}
function apply(d){
  const spans=new Map(d.spans.map(s=>[s.id,s])),parts=new Map(),byClause=new Map(),held=new Set();
  const append=(map,key,f)=>{if(!map.has(key))map.set(key,[]);map.get(key).push(f)};
  for(const f of d.facts)if(f.clause)append(parts,f.clause,f);
  for(const c of d.candidates)if(c.clause)append(byClause,c.clause,c);
  for(const i of d.issues)if(i.clause)held.add(i.clause);
  const discard=new Set();
  for(const row of d.facts){
    if(row.kind!=='clause'||row.role==='public')continue;
    const lines=row.refs.map(id=>spans.get(id));
    if(lines.some(s=>s.schema))continue;
    const facts=parts.get(row.id)||[],records=byClause.get(row.id)||[];
    const nouns=facts.filter(f=>f.kind==='entity').sort((a,b)=>offset(row,a)-offset(row,b));
    const conditions=facts.filter(f=>f.kind==='condition'),alternatives=facts.filter(f=>f.kind==='alternative');
    const behavior=facts.filter(f=>f.kind==='encounter');
    const hold=reason=>{
      if(held.has(row.id))return;
      d.hold(reason,lines,[],hash([row.section||row.refs, row.role,row.text.toLowerCase().replace(/\s+/g,' ')]));
      Object.assign(d.issues.at(-1),{clause:row.id,ranges:row.ranges});
      held.add(row.id);
      row.status='held';
    };
    // Repeated names in a list can share a fact link. Check every original
    // record, including those superseded by another mention in the list.
    for(const c of records)if(c.kind==='entity'&&c.foe&&!c.evidenceOnly&&
       (c.count!==1||nouns.length!==1||row.role!=='prose'||!row.section||
        !/^(?:encounter|monsters?)\s*:\s*(?:(?:a|one|1) )?(?:goblin|(?:wharf )?rat)\.?$/i.test(row.text))){
      c.evidenceOnly=true;
      hold('Review encounter size, identity and intent');
    }
    const attributes=new Map();
    let prior=false;
    for(const [i,f] of nouns.entries()){
      const start=offset(row,f),end=start+f.text.length;
      // The noun pass stores two endpoints for both ranges and choices.
      // Inspect only the cited quantity, never adjacent stats or modifiers.
      if(f.type==='creature'&&f.countOptions){
        const quantity=f.countRanges.map(r=>spans.get(r.ref).text.slice(r.start,r.end)).join(' ');
        if(/\bto\b|[-–—]/i.test(quantity)){
          const [lo,hi]=f.countOptions;
          if(Number.isSafeInteger(lo)&&Number.isSafeInteger(hi)&&lo<=hi)f.countInterval=[lo,hi];
          delete f.countOptions;
        }
      }
      const before=row.text.slice(0,start),after=row.text.slice(end);
      const legacy=records.find(c=>c.kind==='entity'&&c.fact===f.id);
      const nextNoun=nouns[i+1];
      if(['giant','human','dwarf','elf','orc','goblin'].includes(f.name)&&!f.plural&&nextNoun?.type==='creature'&&
        (nextNoun.name!=='guard'||!!nextNoun.plural===(f.count>1))&&
        /^\s+$/.test(row.text.slice(end,offset(row,nextNoun)))){
        attributes.set(nextNoun.id,f);
        f.attributeOf=nextNoun.id;
        if(legacy)discard.add(legacy.id);
        continue;
      }
      const attribute=attributes.get(f.id);
      const amount=attribute||f;
      const excluded=exclusion(attribute?row.text.slice(0,offset(row,attribute)):before,after,amount);
      if(excluded){
        f.populationExcluded=excluded;
        if(legacy)discard.add(legacy.id);
        continue;
      }
      if(f.type!=='creature'&&!(f.type==='unknown'&&behavior.some(b=>b.actor===f.id)))continue;
      const prefix=attribute?row.text.slice(0,offset(row,attribute)):before;
      const subject=attribute?{...amount,name:f.name,plural:f.plural}:f;
      const roster=records.some(c=>c.foe&&c.id===f.candidate&&!c.evidenceOnly);
      if(!roster&&!introduction(prefix,after,subject,prior)){
        f.populationExcluded='uncertain role';
        if(legacy)discard.add(legacy.id);
        continue;
      }
      prior=true;
      const next=nouns.slice(i+1).find(n=>n.type==='creature');
      const local=row.text.slice(start,next?offset(row,next):undefined).split(/\b(?:if|unless|when|otherwise|but|or)\b/i)[0];
      const dice=facts.find(x=>x.id===amount.countDice);
      const variable=dice||amount.countOptions||!amount.count||!Number.isSafeInteger(amount.count);
      const modifier=attribute?[attribute.modifier,attribute.name].filter(Boolean).join(' '):dice?f.text.slice(dice.text.length,f.text.length-f.nameRanges.reduce((s,r)=>s+r.end-r.start,0)).trim():f.modifier;
      const binding={
        participant:f.id,modifier,...(attribute?{attribute:attribute.id}:{}),quantity:dice?{dice:dice.id}:
          amount.countInterval?{interval:amount.countInterval}:amount.countOptions?{options:amount.countOptions}:
          variable?{unresolved:true}:{exact:amount.count},
        disposition:disposition(local),conditions:conditions.map(x=>x.id),
        alternatives:alternatives.map(x=>x.id),behavior:behavior.filter(b=>b.actor===f.id).map(b=>b.id),
        negative:row.negative,conditional:row.conditional
      };
      f.encounter=binding;
      const record=legacy||records.find(c=>c.kind==='entity'&&c.id===f.candidate&&c.foe);
      if(record)record.encounter=binding;
      // Only an explicit, complete single-foe instruction may select a
      // basic profile. Every other new reading remains author evidence.
      const direct=row.role==='prose'&&row.section&&row.area&&f.foe&&f.count===1&&!f.plural&&
        !dice&&!f.countOptions&&/^(?:encounter|monster)\s*:\s*(?:a |one |1 )?(?:single |hostile )?(?:goblin|wharf rat)\.?$/i.test(row.text);
      if(direct&&legacy&&nouns.length===1){
        const issues=d.issues.filter(x=>x.clause===row.id);
        if(issues.length===1&&issues[0].reason==='Review object or placement'){
          d.issues.splice(d.issues.indexOf(issues[0]),1);
          delete legacy.evidenceOnly;
          row.status='identified';
        }
      }
      if(record)continue;
      if(attribute&&!variable&&f.plural&&amount.count>1&&row.section&&!row.conditional&&!row.negative&&!row.alternative&&
         !/\b(?:may|might|could|possible|perhaps|optional|choose|roll)\b/i.test(before)){
        hold('Review encounter participants and conditions');
        const c=d.add('entity',lines,{area:row.area,section:row.section,clause:row.id,ranges:row.ranges,
          fact:f.id,name:f.name,type:f.type,nameRanges:f.nameRanges,countRanges:amount.countRanges,
          modifier,count:amount.count,encounter:binding,evidenceOnly:true});
        f.candidate=c.id;
        continue;
      }
      // Preserve conditional, alternative and rolled quantities outside
      // placement labels. Never expose an unqualified profile for them.
      if(!row.section||row.role==='stat'||records.some(c=>c.kind==='action'||c.kind==='goal'))continue;
      hold('Review encounter participants and conditions');
      const proposal=d.add('encounter',lines,{area:row.area,section:row.section,clause:row.id,ranges:row.ranges,
        fact:f.id,name:f.name,nameRanges:f.nameRanges,countRanges:dice?.ranges||amount.countRanges,
        encounter:binding,evidenceOnly:true});
      f.candidate=proposal.id;
    }
  }
  if(discard.size){
    for(let i=d.candidates.length-1;i>=0;i--)if(discard.has(d.candidates[i].id))d.candidates.splice(i,1);
    for(const f of d.facts)if(discard.has(f.candidate)){delete f.candidate;f.status='held'}
  }
  return d;
}
module.exports={apply};
