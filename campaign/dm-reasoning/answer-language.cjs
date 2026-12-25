'use strict';
// Closed grammar over host-reviewed meanings. No word from a question or an
// unchecked result is used to fill a noun, number, contact or qualification.
const relations=['describe','reported','sequence','contrast','cause'];
const lower=s=>s[0].toLowerCase()+s.slice(1);
const root=r=>r.text.replace(/^Earlier, (.)/,(_,c)=>c.toUpperCase());
const sight=r=>r.kind==='sight'&&r.time==='current';
const change=r=>r.kind==='change'&&r.time==='past';
const report=r=>r.kind==='report'&&r.time==='past'&&!!r.speaker;
const visibility=r=>sight(r)&&r.subject==='light'&&r.predicate==='visibility'&&
  (r.value==='smoke'&&r.text==='Smoke blocks your view.'||
   r.value==='dark'&&r.text==='It is too dark to see details.');
const variants=new Map([
  ['Smoke blocks your view.','Smoke obscures your view.'],
  ['It is too dark to see details.','The darkness keeps you from making out details.'],
  ['Your companion is here.','Your companion is with you.'],
  ['A door is within reach.','You can reach a door.'],
  ['You can go through a door.','A door offers a way through.'],
  ['Stairs are available.','You can take the stairs.'],
  ['You can take a passage.','A passage is available.'],
  ['You can examine an open passage.','An open passage is available to examine.'],
  ['The younger child is holding a doll.','The younger child has a doll in hand.'],
  ['Your light is on.','Your light is lit.'],
  ['Your light went out.','Your light stopped shining.'],
  ['A light came on nearby.','A light appeared nearby.'],
  ['You heard a bell ring.','You heard the sound of a bell.'],
  ['An encounter is under way.','An encounter is in progress.'],
  ['An encounter began.','An encounter started.'],
  ['An encounter ended.','An encounter came to an end.'],
  ['You previously found a five-foot gap in the floor.','You remember finding a five-foot gap in the floor.'],
  ['Your companion told you they needed healing.','Your companion said they needed healing.'],
  ['Your companion asked about staying together.','Your companion asked about keeping together.']
]);
function forms(r){
  const text=root(r);
  let alt=variants.get(text);
  if(sight(r)&&r.predicate==='material'&&text.startsWith('You see '))
    alt='You can see '+text.slice(8);
  if(sight(r)&&r.predicate==='presence'&&text==='The '+r.subject+' is here.')
    alt='You can see the '+r.subject+' here.';
  if(change(r)&&text.startsWith('You saw '))alt='You witnessed '+text.slice(8);
  if(report(r)&&text.includes(' said '))alt=text.replace(' said ',' said that ');
  if(!alt)return [r.text];
  return [r.text,text===r.text?alt:'Earlier, '+lower(alt)];
}
function explicitCause(r){
  return r.value==='smoke'?
    ['You cannot see clearly because smoke blocks your view.','Smoke obscures your view, so you cannot see clearly.']:
    ['You cannot make out details because it is too dark.','It is too dark, so you cannot make out details.'];
}
function context(refs){
  const subjects=new Set(refs.map(r=>r.subject));
  const reports=refs.filter(report);
  const [first,last]=refs;
  const pair=refs.length===2&&subjects.size===1&&change(first)&&first.revision<=last.revision;
  const sequence=pair&&change(last)&&first.revision<last.revision;
  const contrast=pair&&sight(last)&&first.predicate===last.predicate&&typeof first.value==='boolean'&&
    typeof last.value==='boolean'&&first.value!==last.value;
  let match=null;
  if(reports.length===1){
    const r=reports[0];
    // Only an explicit relation and matching material support a possible
    // use. A reported preference never proves ownership or the outcome.
    const item=refs.find(f=>f.predicate==='material'&&r.related?.includes(f.subject)&&
      (sight(f)||f.kind==='knowledge')&&f.value===r.value&&/^[a-z]+$/.test(f.subject));
    if(r.predicate==='accepts'&&item&&refs.every(f=>f===item||f.subject===r.subject))match=item.subject;
  }
  return {subjects,reports,sequence,contrast,match};
}
function infer(refs){
  const {reports,sequence,contrast}=context(refs);
  return reports.length?'reported':sequence?'sequence':contrast?'contrast':'describe';
}
function accepts(refs,relation,ctx){
  if(!relations.includes(relation)||!refs.length)return false;
  switch(relation){
    case 'reported':return ctx.reports.length===1&&(ctx.subjects.size===1||!!ctx.match);
    case 'sequence':return ctx.sequence;
    case 'contrast':return ctx.contrast;
    case 'cause':return refs.length===1&&visibility(refs[0]);
    case 'describe':return !ctx.reports.length&&ctx.subjects.size===1&&refs.filter(change).length<=1;
  }
}
function compose(parts,refs,relation,ctx){
  const source=parts.join(' '),[a,b]=parts;
  switch(relation){
    case 'cause':return explicitCause(refs[0]);
    case 'sequence':return [a+' Later, '+lower(b),a+' After that, '+lower(b)];
    case 'contrast':return [a+' Now, '+lower(b),a.slice(0,-1)+', but now '+lower(b)];
    case 'reported':{
      if(ctx.match)return [source+' The '+ctx.match+' might be useful.',
        source+' That makes the '+ctx.match+' a possible match.'];
      if(parts.length===1)return [a];
      const i=refs.findIndex(report),claim=parts[i],others=parts.filter((_,j)=>j!==i).join(' ');
      return [others+' You also recall that '+lower(claim),claim+' '+others];
    }
    case 'describe':{
      if(parts.length===2&&refs.every(sight)&&!a.slice(0,-1).includes('.'))
        return [a.slice(0,-1)+', and '+lower(b),a+' '+b];
      return [source];
    }
  }
}
// Compare the complete phrase to the small product of allowed alternatives.
// An exact list of cited sentences can also serve as a draft. In that case
// supply the connector and any required uncertainty locally.
function explain(refs,relation,draft,question){
  if(!refs.length||refs.length>4||refs.some(r=>!r))return null;
  const ctx=context(refs);
  if(!accepts(refs,relation,ctx))return null;
  if(/\bkeep\b/i.test(question)&&!ctx.match)return null;
  if(/\bwhy\b/i.test(question)&&!ctx.match&&!refs.some(visibility))return null;
  if(/\b(?:said|say|told|asked|report)\b/i.test(question)&&!ctx.reports.length)return null;
  if(/\b(?:changed|happened|recently)\b/i.test(question)&&!refs.some(change))return null;
  if(/\b(?:here now|currently|still here|is .* here)\b/i.test(question)&&!refs.some(sight))return null;
  if(draft!==undefined&&(typeof draft!=='string'||!draft||draft.length>512))return null;
  let possibilities=[[]];
  for(const ref of refs)possibilities=possibilities.flatMap(p=>forms(ref).map(s=>[...p,s]));
  for(const parts of possibilities){
    const options=compose(parts,refs,relation,ctx).filter(t=>t.length<=512);
    if(!options.length)continue;
    if(draft===undefined||draft===parts.join(' '))return options[0];
    if(options.includes(draft))return draft;
  }
  return null;
}
module.exports=Object.freeze({explain,infer,sight,report,visibility});
