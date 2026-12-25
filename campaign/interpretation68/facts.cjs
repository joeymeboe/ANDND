'use strict';
const {vocabulary,normalize,number,countPattern,abilities}=require('./vocabulary.cjs');
const {hash}=require('./source.cjs');
const {associate}=require('./meaning.cjs');
const negative=/\b(?:no|not|never|without|cannot|none|nothing|unless|except|neither|nor|forbidden|zero|fails?|failed|failure|instead)\b|n['’]t\b/i;
const alternative=/\b(?:or|either|otherwise|alternatively|instead|rather than)\b/i;
const conditional=/\b(?:if|when(?:ever)?|unless|after|before|until|while|once|upon|as soon as|only|provided|should|on (?:a |the )?(?:failure|success|failed|successful)|as long as)\b/i;
const dice=/\b(\d*)d(\d+)(?:\s*([+−-])\s*(\d+))?\b/gi;
const units='gp|sp|cp|pp|ep|xp|hp|feet|foot|ft|miles?|yards?|rounds?(?: of (?:ammo|ammunition))?|seconds?|minutes?|hours?|days?|turns?|ammo|ammunition|coins?|(?:gold|silver|copper|electrum|platinum) (?:pieces?|coins?)|points?(?: of \\w+ damage)?|(?:\\w+ )?damage|hit points?|percent|times?';
const quantity=new RegExp('\\b('+countPattern+')\\s*('+units+')\\b','gi');
const check=new RegExp('\\b(?:DC\\s*[:=]?\\s*(\\d+)\\s*(?:('+abilities+')\\b)?|('+abilities+')\\b(?=\\s*(?:\\(|check|save|saving throw|DC)))(?:\\s*\\(([\\w ’\\x27-]{1,40})\\))?(?:\\s+(check|saving throw|save))?(?:\\s*[:,(]?\\s*DC\\s*(\\d+))?','gi');
const skillNames='acrobatics|animal handling|arcana|athletics|deception|history|insight|intimidation|investigation|medicine|nature|perception|performance|persuasion|religion|sleight of hand|stealth|survival';
const skillCheck=new RegExp('\\b(?:DC\\s*(\\d+)\\s+('+skillNames+')(?: check)?|('+skillNames+')(?: check)?\\s*\\(?DC\\s*(\\d+))\\b','gi');
const countPrefix=new RegExp('\\b(a pair of|a dozen|a few|a handful of|'+countPattern+'|the|this|that|these|those)\\s+((?:[\\p{L}-]+\\s+){0,3})$','iu');
// A measure or capacity before a noun does not count that noun.
const dimension=/\b(?:seats?|seaters?|persons?|people|men|man|passengers?|occupants?|gallons?|lit(?:er|re)s?|pounds?|lbs?|tons?|ounces?|inches?|inch|foot|feet|ft|yards?|sides?|sided|deep|wide|tall|high|long|capacity)\b/i;
const stop=/\b(?:can|could|will|would|that|this|these|those|then|must|may|should|to|on|or|as|and|of|if|at|in|by|with|from|for|is|was|are|has|their|it|each|the|a|an|under|behind|near|opens?|finds?|hold[s]?|leads?|contains?|attacks?|guards?|takes?|worth|lies?|stands?|dc|hp|gp|per)\b/i;
function ranges(p,start,end){
  const out=[];
  for(const part of p.parts){
    const a=Math.max(part.start,start),b=Math.min(part.end,end);
    if(b>a)out.push({ref:part.ref,start:a-part.start+part.offset,end:b-part.start+part.offset});
  }
  return out;
}
const ids=rs=>[...new Set(rs.map(x=>x.ref))];
function clauses(text){
  const rows=[];
  let from=0;
  for(const m of text.matchAll(/[.!?;]+(?=\s|$)|$/g)){
    if(m[0]==='.'&&/\b(?:ft|mr|dr|mrs|ms|e\.g|i\.e|vs|no|p|pp)$/i.test(text.slice(0,m.index)))continue;
    const end=m.index+m[0].length,body=text.slice(from,end).trim();
    if(body)rows.push({body,offset:text.indexOf(body,from)});
    from=end;
  }
  return rows;
}
function extract(d){
  const facts=d.facts=[],seen=new Map(),lex=vocabulary();
  const spans=new Map(d.spans.map(s=>[s.id,s]));
  function emit(p,kind,start,end,fields={},links=[]){
    const rs=ranges(p,start,end),refs=ids(rs);
    if(!refs.length)throw Error('Empty '+kind+' citation');
    const text=rs.map(r=>spans.get(r.ref).text.slice(r.start,r.end)).join(' ');
    const id=hash([kind,rs,fields]);
    const row={id,kind,refs,ranges:rs,area:p.area,section:p.section,role:p.role,text,
      status:'identified',...fields,links:[...new Set(links)]};
    facts.push(row);
    return row;
  }
  function passage(p){
    const rows=[];
    const doc=spans.get(p.parts[0].ref).doc;
    const scope=p.section||doc;
    if(!seen.has(scope))seen.set(scope,[]);
    const history=seen.get(scope);
    for(const {body,offset} of clauses(p.text)){
      const flags={negative:negative.test(body),alternative:alternative.test(body),conditional:conditional.test(body)};
      const row=emit(p,'clause',offset,offset+body.length,flags);
      const parts=[];
      rows.push({row,parts,body,offset});
      function add(kind,start,end,data,links=[]){
        const f=emit(p,kind,offset+start,offset+end,{clause:row.id,...data},links);
        row.links.push(f.id);
        parts.push({start,end,f});
        return f;
      }
      function capture(re,kind,fn){
        for(const m of body.matchAll(re))add(kind,m.index,m.index+m[0].length,fn(m));
      }
      capture(dice,'dice',m=>({count:+(m[1]||1),sides:+m[2],bonus:(m[3]==='+'?1:-1)*+(m[4]||0)}));
      const skills=[...body.matchAll(skillCheck)];
      for(const m of body.matchAll(check)){
        if(!m[2]&&!m[3]&&skills.some(x=>x.index<=m.index&&x.index+x[0].length>m.index))continue;
        add('check',m.index,m.index+m[0].length,{dc:+(m[1]||m[6])||null,stat:(m[2]||m[3])?.slice(0,3).toLowerCase()||null,
          skill:m[4]?.toLowerCase(),test:/sav/i.test(m[5])?'save':'check'});
      }
      for(const m of skills){
        if(parts.some(x=>x.f.kind==='check'&&x.start<m.index+m[0].length&&x.end>m.index))continue;
        add('check',m.index,m.index+m[0].length,{dc:+(m[1]||m[4]),skill:normalize(m[2]||m[3]),stat:null,test:'check'});
      }
      for(const m of body.matchAll(quantity)){
        if(parts.some(x=>x.start<=m.index&&x.end>m.index))continue;
        if(/[a-z]/i.test(m[1])&&!/\s/.test(m[0][m[1].length]))continue;
        // 'a round mirror' describes a shape. Preserve the article
        // for the noun parser, but don't infer combat time.
        if(/^round$/i.test(m[2])&&/^an?$/i.test(m[1])&&
           /^\s+(?!(?:of|and|or|to|in|for|after|before|later|each|per|when|while|until|passes)\b)\p{L}/iu.test(body.slice(m.index+m[0].length)))continue;
        add('quantity',m.index,m.index+m[0].length,{value:number(m[1]),unit:normalize(m[2])});
      }
      for(const m of body.matchAll(/\b(?:acid|bludgeoning|cold|fire|force|lightning|necrotic|piercing|poison|psychic|radiant|slashing|thunder)?\s*damage\b/gi)){
        const value=parts.findLast(x=>['dice','quantity'].includes(x.f.kind)&&x.start<m.index&&x.end>=m.index-2);
        const label=m[0].trim().toLowerCase();
        add('damage',value?.start??m.index,m.index+m[0].length,{type:label.split(' ')[0]==='damage'?null:label.split(' ')[0]},value?[value.f.id]:[]);
      }
      capture(/\b(?:no|never|not|none|cannot|neither|nor|without|unless|except|instead|fails?|failure|failed|nothing)\b|n['’]t\b/gi,'negation',()=>({}));
      capture(/\b(?:or|otherwise|alternatively|either|instead|rather than)\b/gi,'alternative',()=>({}));
      capture(/\b(?:AC|HP|HD|armor class|hit points|speed|level|CR|XP)\s*:?\s*\d+\b/gi,'stat',m=>({value:+m[0].match(/\d+/)[0]}));
      for(const m of body.matchAll(/\b(?:room|area|location|chamber|section|level)\s+#?([a-z]?\d+[a-z]?|[a-z](?!\w)|[\w-]+)\b/gi)){
        const to=m[1].toLowerCase();
        if(!d.areas.has(to)&&!/^\w?\d+\w?$|^[a-z]$/i.test(to))continue;
        const options=(d.areas.get(to)||[]).filter(x=>x.doc===doc).map(x=>x.section);
        add('reference',m.index,m.index+m[0].length,{to,status:options.length===1?'linked-candidate':'held',options},
          options.length===1?options:[]);
      }
      const tokens=[...body.matchAll(/[\p{L}]+(?:[-’'][\p{L}]+)*/gu)];
      const entities=[];
      for(let i=0;i<tokens.length;i++){
        const start=tokens[i].index;
        let hit,end;
        for(let j=Math.min(i+5,tokens.length);j>i;j--){
          end=tokens[j-1].index+tokens[j-1][0].length;
          hit=lex.get(normalize(body.slice(start,end)));
          if(hit){i=j-1;break}
        }
        if(!hit||parts.some(x=>x.start<=start&&x.end>start))continue;
        const prefix=body.slice(0,start);
        let m=prefix.match(countPrefix);
        // A previous determiner may span a coordinated noun phrase.
        while(m&&(dimension.test(m[2])||stop.test(m[2])||m[2].trim().split(/\s+/).some(w=>lex.has(normalize(w))))){
          const skip=m.index+m[1].length;
          m=prefix.slice(skip).match(countPrefix);
          if(m)m.index+=skip;
        }
        if(m&&parts.some(x=>x.end>m.index&&x.start<=m.index))m=null;
        if(m&&(/(?:\d[./]|[+−]|(?:^|\s)-)$/.test(prefix.slice(0,m.index))||
               /\b(?:up to|at most|at least|about|roughly|approximately|more than|less than|capacity of|room for|space for)\s*$/i.test(prefix.slice(0,m.index))))m=null;
        const definite=m&&/^(the|this|that|these|those)$/i.test(m[1]);
        const quality=m?.[2].trim().toLowerCase()||'';
        const room=parts.find(x=>x.f.to&&x.start>start&&/^(?: from| in| at| of) $/i.test(body.slice(end,x.start)));
        const nearby=room?(seen.get(room.f.links[0])||[]):history;
        const prior=nearby.filter(x=>x.name===hit.name&&(!quality||x.modifier===quality));
        if(definite&&prior.length){
          add('reference',m.index,end,{name:hit.name,status:prior.length===1?'linked-candidate':'held',
            options:prior.map(x=>x.id)},prior.length===1?[prior[0].id,...(room?.f.links||[])]:[]);
          continue;
        }
        const previous=m&&body.slice(0,m.index).match(new RegExp('\\b('+countPattern+')\\s*(?:or|to|[–—-])\\s*$','i'));
        const count=previous?null:m&&!definite?number(m[1]):definite&&!hit.plural?1:null;
        const amount=parts.findLast(x=>x.f.kind==='dice'&&x.end<=start&&
          /^\s+(?:[\p{L}-]+\s+){0,2}$/u.test(body.slice(x.end,start))&&!stop.test(body.slice(x.end,start)));
        const base=previous?.index??m?.index??amount?.start??start;
        const entity=add('entity',base,end,{...hit,count,modifier:quality,...(amount?{countDice:amount.f.id}:{}),
          ...(previous?{countOptions:[number(previous[1]),number(m[1])]}:{}),
          nameRanges:ranges(p,offset+start,offset+end),
          countRanges:m&&!definite?ranges(p,offset+base,offset+m.index+m[1].length):[],
          ...(hit.choices||previous||count===null&&hit.plural&&!amount?{status:'held'}:{})},amount?[amount.f.id]:[]);
        entities.push({start,end,f:entity});
      }
      // A count with an unfamiliar head noun is evidence even when no model matches.
      const unknown=new RegExp('\\b('+countPattern+')\\s+([\\p{L}-]+)\\b','giu');
      for(const m of body.matchAll(unknown)){
        if(/^(a|an|no)$/i.test(m[1])||dimension.test(m[2])||stop.test(m[2])||/^(?:nearby|more|less|other|additional|successful|failed|dc)$/i.test(m[2]))continue;
        const end=m.index+m[0].length;
        if(parts.some(x=>x.start<end&&x.end>m.index))continue;
        const tail=body.slice(end).match(/^\s+([\p{L}-]+)(?=\s*(?:[,.!?;(]|$)|\s+(?:attack|wait|watch|patrol|are|run|block|guard|lurk|lie|stand|hang|sleep|sit|move|approach)\b)/iu);
        const name=tail&&!stop.test(tail[1])&&!/^(?:nearby|here|there|each|away|inside|outside|total|attack|guard|wait|sleep|lurk|watch|lie|remain|stand|run|sit|hang)$/i.test(tail[1])?tail[1]:m[2];
        const limit=name===m[2]?end:end+tail[0].length;
        const f=add('entity',m.index,limit,{count:number(m[1]),name:normalize(name),type:'unknown',status:'unresolved-only',
          countRanges:ranges(p,offset+m.index,offset+m.index+m[1].length),nameRanges:ranges(p,offset+limit-name.length,offset+limit)});
        entities.push({start:m.index,end:limit,f});
      }
      // Resolve personal references only when the previous sentence has one
      // compatible subject. A plural group does not stand for one member.
      for(const m of body.matchAll(/\b(it|they|them|he|she|him|her)\b/gi)){
        const plural=/^(they|them)$/i.test(m[1]);
        const options=history.filter(x=>plural?(x.plural||x.count>1||x.type==='actor'):!x.plural&&!(x.count>1))
          .filter(x=>/^it$/i.test(m[1])||plural||['actor','creature'].includes(x.type));
        const local=entities.filter(x=>x.end<=m.index&&(plural?x.f.plural||x.f.count>1||x.f.type==='actor':!x.f.plural&&!(x.f.count>1)))
          .map(x=>x.f).filter(x=>/^it$/i.test(m[1])?!['actor','creature'].includes(x.type):plural||['actor','creature'].includes(x.type));
        const candidates=(local.length?local:options.filter(x=>x.clause===history.at(-1)?.clause)).map(x=>x.id);
        add('reference',m.index,m.index+m[0].length,{options:candidates,status:candidates.length===1?'linked-candidate':'held'},
          candidates.length===1?candidates:[]);
      }
      for(const m of body.matchAll(/\b(?:concealed|hidden|secret|invisible|disguised|camouflaged|locked|unlocked|barred|sealed|trapped|broken|empty|lit|unlit|dark|dimly lit|brightly lit)\b/gi)){
        const before=entities.findLast(x=>x.end<=m.index),after=entities.find(x=>x.start>=m.index+m[0].length);
        const subject=before&&/^\s+(?:is|are|remains?|was|were)\s+$/i.test(body.slice(before.end,m.index))?before:after;
        add('state',m.index,m.index+m[0].length,{state:normalize(m[0]),target:subject?.f.id,negative:row.negative},subject?[subject.f.id]:[]);
      }
      history.push(...entities.map(x=>x.f));
      associate({body,row,parts,add});
    }
    return rows;
  }
  return passage;
}
module.exports={extract,ranges,ids,negative,conditional,alternative};
