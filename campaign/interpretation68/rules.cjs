'use strict';
const {vocabulary,normalize,number,countPattern,abilities}=require('./vocabulary.cjs');
const {extract,ranges,ids,negative,conditional,alternative}=require('./facts.cjs');
const {segment,hash}=require('./source.cjs');

// Validate all words, including both sides of the check. Identifying an
// ammunition quantity next to a DC by itself can never authorize an effect.
const search='(?:searching|examining|inspecting) (?:the )?([a-z][a-z-]*(?: [a-z][a-z-]*){0,2})';
const attempt='(?:a |an )?DC\\s*(\\d+) ('+abilities+') check';
const reward='('+countPattern+') (?:rounds? of )?(?:ammo|ammunition)';
const checkedSearch=[
  new RegExp('^(?:if|when) (?:the active character|a character|the adventurer|you) (?:succeeds?|passes?) (?:on |at )?'+attempt+
    ' (?:while |when |by )'+search+', (?:they|you|the character) (?:find|gain|receive)s? '+reward+'$','i'),
  new RegExp('^'+search+' (?:with|on) a successful '+attempt+' (?:yields|grants|provides) '+reward+'$','i'),
  new RegExp('^a successful '+attempt+' (?:while |when |by )'+search+' (?:yields|grants|provides) '+reward+'$','i')
];
function natural(t,parts,row){
  if(row.negative||row.alternative)return;
  const checks=parts.filter(x=>x.f.kind==='check'),amounts=parts.filter(x=>x.f.kind==='quantity');
  if(checks.length!==1||amounts.length!==1)return;
  for(const [i,re] of checkedSearch.entries()){
    const m=t.match(re);
    if(!m)continue;
    const [,dc,ability,target,amount]=i===1?[null,m[2],m[3],m[1],m[4]]:m;
    const stat=ability.slice(0,3).toLowerCase(),ammo=number(amount);
    if(conditional.test(target)||/\b(?:and|but|requires?|only|except|each|every|per|using|with|without)\b/i.test(target))return;
    if(checks[0].f.dc!==+dc||checks[0].f.stat!==stat||amounts[0].f.value!==ammo||ammo<1||ammo>100||dc<1||dc>40)return;
    return {action:'search-'+row.id.slice(0,12),label:'Search',check:{stat,dc:+dc},effects:[{ammo}],failure:[],
      binding:{check:checks[0].f.id,amount:amounts[0].f.id,subject:target}};
  }
}
function recognize(input){
  const d=segment(input),byId=new Map(d.spans.map(s=>[s.id,s]));
  const extractPassage=extract(d);
  // A title that could itself be an instruction is unsafe to expose.
  // Keep the exact title spans reviewable even without a body boundary.
  for(const c of d.candidates){
    if(c.kind==='area'&&/\?|\b(?:DC\s*\d+|\d*d\d+|saving throw|damage|if|unless|grants?|reveals?|attacks?|requires?|checks?|triggers?)\b/i.test(c.title))
      d.hold('Separate possible mechanics from public title',c.refs.map(id=>byId.get(id)));
  }
  for(const s of d.spans)if(s.kind==='unreadable')d.hold('Supply native transcription for this page',[s]);
  for(const p of d.passages){
    const rows=extractPassage(p);

    if(p.role==='public'){
      const rs=ranges(p,0,p.text.length),lines=ids(rs).map(id=>byId.get(id));
      const c=d.add('description',lines,{area:p.area,section:p.section,text:p.text.replace(/\.$/,''),ranges:rs});
      for(const {row} of rows)row.candidate=c.id;
      continue;
    }
    for(const {row,body,parts} of rows){
      const lines=row.refs.map(id=>byId.get(id));
      const t=body.replace(/\.$/,'');
      const emit=(kind,data,fields=[])=>{
        const c=d.add(kind,lines,{area:p.area,section:p.section,ranges:row.ranges,clause:row.id,...data});
        row.candidate=c.id;
        for(const f of fields){f.candidate=c.id;if(f.status==='identified')f.status='linked-candidate'}
        return c;
      };
      const reject=(reason,choices=[],group)=>{
        d.hold(reason,lines,choices,group);
        row.status='held';
        Object.assign(d.issues.at(-1),{clause:row.id,ranges:row.ranges});
      };
      const action=(id,label,extra)=>emit('action',{action:id,label,actor:'active',repeat:'once',effects:[],...extra});
      // Keep the clause citation for context and the precise name and
      // count separately. A proposed identity never selects a visual variant.
      const evidence=(variantsOnly=false)=>{
        for(const {f,start,end} of parts){
          if(variantsOnly&&(!f.choices||/^an?\s/i.test(f.text)))continue;
          if(f.kind!=='entity'||!(f.count>0)||!f.countRanges.length||f.countDice||
             f.type==='actor'||f.type==='unknown'||!p.section)continue;
          const before=body.slice(0,start),after=body.slice(end);
          // Do not turn a quantity in a range, a hypothetical choice,
          // or a negated phrase into an exact count. An earlier independent
          // group remains evidence even with a disputed consequence.
          if(negative.test(before)||alternative.test(before)||conditional.test(before)||
             /^\s+(?:or|rather than|instead of)\b/i.test(after)||
             /\b(?:may|might|could|possible|perhaps|optional|choose|roll|like|resembles?)\b/i.test(before)||
             /\b(?:hundred|thousand|dozen|million)\b/i.test(f.modifier))continue;
          if((f.count>1&&!f.plural&&!f.name.endsWith('s'))||
             (f.count===1&&f.plural)||(!f.model&&!f.foe&&/^an?\s/i.test(f.text)&&
               !['creature','gear','furniture'].includes(f.type)))continue;
          emit('entity',{name:f.name,type:f.type,count:f.count,modifier:f.modifier,
            countRanges:f.countRanges,nameRanges:f.nameRanges,fact:f.id,
            ...(f.model?{model:f.model,revision:f.revision}:f.foe?{foe:f.foe}:f.choices?{choices:f.choices}:{}),
            evidenceOnly:true},[f]);
        }
      };
      // Group only repeated resolutions with the same scope and options.
      // Keep the individual clause citations in the question's claims.
      const scope=p.section||[lines[0].doc,lines[0].page,lines[0].column,lines[0].block];
      const decision=(...args)=>hash([scope,p.role,...args]);
      const wording=body.toLowerCase().replace(/\s+/g,' ').replace(/[.;]$/,'');
      if(p.role==='stat'){
        evidence();
        reject('Review stat block and encounter binding',[],decision(wording));continue;
      }
      let m;
      if((m=t.match(/^Door\s+([\w-]+)\s*:\s*(\S+)\s+or\s+(\S+)$/i))){
        const key=m[1].toLowerCase();
        reject('Which destination for door '+key+'?',[m[2],m[3]].sort(),decision('door',key));continue;
      }
      // Labels stripped for analysis do not convert a GM note into a
      // visible pickup, encounter, link or objective.
      const prefix=lines[0].text.slice(0,p.parts[0].offset);
      if(p.role==='gm'&&/\b(?:GM|DM|Game Master|Dungeon Master|Secret(?:s)?|Private)(?: only)?\s*:\s*$/i.test(prefix)){
        evidence();
        reject('Review private instruction before exposing a choice',[],decision('private',wording));continue;
      }
      const checked=natural(t,parts,row);
      if(checked){
        emit('action',{actor:'active',repeat:'once',...checked},
          parts.filter(x=>[checked.binding.check,checked.binding.amount].includes(x.f.id)).map(x=>x.f));continue;
      }
      if(!negative.test(t)&&!alternative.test(t)&&!conditional.test(t)){
        if((m=t.match(/^(?:Door|Exit|Passage)\s+(?:to|leads to)\s+(?:(?:room|area)\s+)?([\w-]+)(?:\s+requires\s+([\w-]+))?$/i))){
          const to=m[1].toLowerCase();
          emit('connection',{from:p.area,to,requires:m[2]?[m[2].toLowerCase()]:[]});
          if(!d.areas.has(to))reject('Missing destination '+to);
          continue;
        }
        if((m=t.match(/^Take (?:the )?([a-z][\w-]*) key$/i))&&!/^(?:a|an|the|any|each|every|some|all|this|that|hidden|secret|another|their|his|her)$/i.test(m[1])){
          action(m[1].toLowerCase()+'-key',m[1]+' key',{item:true});continue;
        }
        if((m=t.match(/^Search ([\w-]+) DC (\d+) (STR|DEX|CON|INT|WIS|CHA) reveals ([a-z][\w-]*)$/i))){
          action(m[1].toLowerCase(),'Search '+m[1],{check:{stat:m[3].toLowerCase(),dc:+m[2]},
            effects:[{fact:m[4].toLowerCase(),value:true}],failure:[]});continue;
        }
        if((m=t.match(/^Hidden ([a-z][\w-]+): (.+?) grants (\d+) ammo$/i))){
          const fact=m[1].toLowerCase();
          action('open-'+fact,m[2],{visible:{fact,eq:true},effects:[{ammo:+m[3]}]});continue;
        }
        if((m=t.match(/^Trap ([\w-]+): (\d+)d(\d+) (\w+) damage, DC (\d+) (STR|DEX|CON|INT|WIS|CHA) half$/i))){
          action(m[1].toLowerCase(),m[1],{effects:[{damage:[+m[2],+m[3]],type:m[4].toLowerCase(),target:'party',
            save:{stat:m[6].toLowerCase(),dc:+m[5]}}]});continue;
        }
        if((m=t.match(/^Goal:\s*(.+)$/i))){emit('goal',{label:m[1]});continue}
        const raw=t.replace(/^(?:furniture|furnishings|contents|inventory|encounter|monsters?)\s*:\s*/i,'')
          .replace(/^(?:\d+[.)]|[-*•])\s+/,'');
        if(!raw&&p.role==='furniture'){emit('list',{});continue}
        const items=raw.split(/\s*,\s*(?:and\s+)?|\s+and\s+/i).map(phrase=>{
          const m=phrase.match(new RegExp('^(?:('+countPattern+')\\s+)?([a-z][a-z -]*)$','i'));
          if(!m)return;
          const hit=vocabulary().get(normalize(m[2]));
          if(!hit||!(hit.model||hit.foe||hit.choices))return;
          return {...hit,count:m[1]?number(m[1]):hit.plural?null:1};
        });
        if(items.every(Boolean)){
          if(items.some(x=>x.choices))evidence(true);
          for(const {name,choices,model,revision,foe,count} of items){
            if(choices)reject('Which model for '+name+'?',choices,decision(name,wording));
            else if(!(count>0))reject('Resolve quantity of '+name,[],decision(name,wording));
            else emit('entity',{name,count,...(model?{model,revision}:{foe})},parts.filter(x=>x.f.name===name).map(x=>x.f));
          }
          continue;
        }
      }
      evidence();
      for(const {f} of parts){
        if(f.kind==='reference'&&f.to&&!row.negative&&!row.alternative&&parts.some(x=>x.f.verb==='lead'||x.f.verb==='connect'))
          emit('connection',{from:p.area,to:f.to,requires:null,evidenceOnly:true},[f]);
      }
      const open=parts.filter(x=>x.f.kind==='reference'&&x.f.status==='held');
      for(const {f} of open)reject('Resolve reference '+f.text,f.options,decision(wording,f.text));
      const variants=parts.filter(x=>x.f.choices);
      for(const {f} of variants)reject('Which model for '+f.name+'?',f.choices,decision(f.name,f.modifier,wording));
      const unknowns=parts.filter(x=>!x.f.choices&&x.f.kind==='entity'&&
        ['unresolved-only','held'].includes(x.f.status));
      const mechanic=row.conditional||/\b(?:DC\s*\d+|checks?|save|saving throw)\b/i.test(body)||parts.some(x=>['check','effect','damage','consequence','trigger','encounter'].includes(x.f.kind));
      const reason=row.negative||row.alternative?'Confirm exclusions and alternatives':
        row.conditional?'Bind conditional outcome':mechanic?'Review encounter or effect':null;
      if(reason)reject(reason,[],decision(wording));
      else if(!open.length&&!variants.length){
        if(unknowns.length){
          for(const {f} of unknowns)reject('Resolve identity or count of '+f.name,[],decision(wording,f.name));
        }else{
          const objects=parts.some(x=>['entity','reference','relation','state','quantity'].includes(x.f.kind));
          reject(objects?'Review object or placement':'Classify remaining description or behavior',[],
            decision(objects?wording:'description'));
        }
      }
    }
  }
  return d;
}
module.exports={recognize};
