'use strict';
const numbered=/^(\d+)[.):]\s*(.*)$/;
const procedure=/^(?:#{1,6}\s*)?(?:instructions?|procedures?|steps?|random|roll|tables?|contents|inventory|furniture|furnishings|directions|sequence|options|results?|events?|encounter table)\b/i;
const imperative=/^(?:roll|take|add|draw|make|choose|open|turn|go|move|read|pick|select|repeat|check|place|remove|use|wait|step|apply|set|resolve|subtract|count|determine|find|consult)\b/i;
const spatial=/\b(?:rooms?|areas?|halls?|chambers?|corridors?|passages?|floors?|doors?|walls?|ceilings?|entrances?|stairs?|exits?|tunnels?|archways?|caves?|vaults?|gates?|landings?|cellars?|galleries|gallery)\b/i;
const titleCase=/^\p{Lu}[\p{L}\p{M}'’–& -]{0,66}$/u;
const placeTitle=t=>titleCase.test(t)&&spatial.test(t)&&t.split(/\s+/).length<=5&&
  !imperative.test(t)&&!/\b(?:a|an|the|is|has|are|can|will|must|leads?|contains?|there|this|that|you|they|if|when)\b/i.test(t);
const titleLike=t=>placeTitle(t)||titleCase.test(t)&&t.split(/\s+/).length<=8&&!imperative.test(t)&&
  t.split(/\s+/).every(w=>/^(?:\p{Lu}|of$|the$|and$|in$|at$|on$|to$|&$)/u.test(w));
const split=/^(.{1,66}?)(?:\s*[:–—]|\s+-|[.])\s+(.+)$/;
function titleBody(s,key,rest,basis){
  const hint=s.layout?.title;
  if(hint&&rest.startsWith(hint))return {title:hint,body:rest.slice(hint.length).replace(/^\s*[.:–—-]?\s*/,'')};
  if(basis==='numbered description')return {title:key,body:rest};
  const m=rest.match(split);
  if(m&&titleCase.test(m[1])&&(titleLike(m[1])||!rest.startsWith(m[1]+'.')))return {title:m[1],body:m[2]};
  if(hint&&hint!==rest)return {title:hint,body:rest};
  return {title:rest,body:''};
}

function descriptiveSection(t){
  return /^(?:#{1,6}\s*)?(?:(?:room|area|location|site)\s+)?(?:contents\s*(?:&|and)\s*)?(?:(?:room|area|location|site)\s+)?descriptions?\s*:?$/i.test(t);
}
function fragment(s,next){
  if(!s.column||s.column!==next?.column||!s.layout||!next.layout||
    (s.block??null)!==(next.block??null)||!/^\p{Lu}/u.test(next.text.trim()))return false;
  const h=Math.max(s.box[3]-s.box[1],next.box[3]-next.box[1]),gap=next.box[0]-s.box[2];
  return Math.abs(s.box[1]-next.box[1])<h*.45&&gap>=-h*.1&&gap<h*2.5;
}

// Maintain a title series independently of intervening untitled rolls or
// resets. A consecutive numeric list without descriptive evidence stays held.
function series(lines){
  const fragments=new Map(),accepted=new Map(),blocked=new Set(),records=[];
  let group=0,steps=false;
  for(let i=0;i<lines.length;i++){
    const s=lines[i];
    if(!i||s.doc!==lines[i-1].doc){group++;steps=false}
    const t=s.text.trim(),m=t.match(numbered);
    if(!m){
      if(descriptiveSection(t)){steps=false;group++}
      else if(procedure.test(t)||/\b(?:procedure|instructions|steps|table|rolls?)\s*:?$/i.test(t)){
        steps=true;group++;
      }else if(/^(?:#{1,6}\s*|(?:room|area)\s+[\w-]+[:.]|keyed\b)/i.test(t)||/^[\p{Lu} ]{4,}$/u.test(t))steps=false;
      continue;
    }
    if(!m[2]&&fragment(s,lines[i+1])){
      const next=lines[++i];
      fragments.set(s,next);
      m[2]=next.text.trim();
      if(['marker','table','legend','caption'].includes(next.layout.role))s.layout.conflict=true;
    }
    if(steps||s.layout?.conflict||imperative.test(m[2])||/^0\d/.test(m[1]))blocked.add(s);
    const pair=m[2].match(split);
    const title=pair?.[1]||m[2];
    if(pair&&placeTitle(title)&&pair[2].length>=12&&!blocked.has(s))accepted.set(s,'location title');
    const row={s,i,start:i-Number(fragments.has(s)),group,key:+m[1],rest:m[2],pair,title};
    records.push(row);
  }
  for(const [n,r] of records.entries()){
    const trail=lines.slice(r.i+1,records[n+1]?.start).filter(l=>l.doc===r.s.doc&&l.page===r.s.page&&l.column===r.s.column);
    r.body=[titleLike(r.title)?r.pair?.[2]||'':r.rest,...trail.map(l=>l.text)].join(' ').trim();
    r.titled=titleLike(r.title)&&r.body.length>0;
    r.descriptive=!r.titled&&r.body.length>=95&&/[.!?]/.test(r.body)&&!imperative.test(r.body);
  }
  for(const type of ['titled','descriptive']){
    let run=[];
    function finish(){
      const spatialCount=run.filter(r=>spatial.test(r.body)).length;
      const inline=run.filter(r=>r.pair&&r.pair[2].length>=12&&/\s/.test(r.title)).length;
      const linked=run.some(r=>[...r.body.matchAll(/\b(?:room|area)\s+(\d+)\b/gi)].some(m=>run.some(o=>o!==r&&o.key===+m[1])));
      if(run.length>=2&&(linked||type==='titled'&&(inline>=2||spatialCount>=1)||
        type==='descriptive'&&run.length>=3&&spatialCount>=2)){
        for(const r of run)accepted.set(r.s,type==='titled'?'recurring title':'numbered description');
      }
      run=[];
    }
    for(const r of records){
      if(!r[type]||blocked.has(r.s))continue;
      const prev=run.at(-1);
      if(prev&&(r.group!==prev.group||r.key!==prev.key+1))finish();
      run.push(r);
    }
    finish();
  }
  return {accepted,blocked,fragments};
}

function adjacent(a,b){
  if(a.doc!==b.doc||a.page!==b.page||a.column!==b.column||
    (a.block??null)!==(b.block??null))return false;
  if(!a.column)return a.line+1===b.line&&b.text.search(/\S/)<=a.text.search(/\S/);
  const h=Math.max(a.box[3]-a.box[1],b.box[3]-b.box[1]);
  if(Math.abs(a.box[1]-b.box[1])<h*.45)return b.box[0]-a.box[2]<h*2.5;
  return b.box[1]-a.box[3]<h*.85&&b.box[0]-a.box[0]<h*.85;
}
const directive=/^(?:(?:Door|Exit|Passage|Search|Take|Hidden|Trap|Goal|Encounter|Monsters?|Furniture|Furnishings|Contents|Inventory|Treasure|Developments?|Creatures?)\b|(?:\d+[.)]|[-*•])\s+)/i;
const label=/^(Read[- ]aloud|Player|GM(?: only)?|DM(?: only)?|Game Master|Dungeon Master|Secret(?:s)?|Private)\s*:\s*/i;
const privateCue=/\b(?:traps?|secrets?|hidden|concealed|private|game master|dungeon master|treasure|DC\s*\d+|GM|DM|checks?|saving throw)\b/i;
function passages(lines){
  const result=[];
  let prev,last,continuing,pending;
  function append(s,text,role,start,force){
    const current=last?.text||'';
    const wrap=prev&&adjacent(prev,s)&&s.section===prev.section&&
      !/[.!?]["’”')\]]?$/.test(current)&&
      (s.column||/^[\p{Ll}\d]/u.test(text)||/\b(?:a|an|the|and|of|to|on|from|in|at|with|or)$|[,–—-]$/i.test(current));
    if(!force&&wrap&&continuing&&!(last.role==='public'&&privateCue.test(text))){
      role=last.role;
      last.text+=' ';
    }else{
      last={text:'',area:s.area,section:s.section,role,parts:[]};result.push(last);
    }
    s.role=role;
    const offset=s.text.indexOf(text,start);
    if(offset<0)throw Error('Lost source offset');
    last.parts.push({ref:s.id,start:last.text.length,end:last.text.length+text.length,offset});
    last.text+=text;
    continuing=role!=='stat'&&role!=='furniture';
    prev=s;
  }
  for(const s of lines){
    if(!['prose','heading','stat','furniture'].includes(s.kind)){
      prev=pending=null;continue;
    }
    let text=s.kind==='heading'?s.text.slice(s.bodyOffset??s.text.length).trim():s.text.trim();
    if(!text){prev=pending=null;continue}
    let role=['stat','furniture'].includes(s.kind)?s.kind:'prose';
    const m=text.match(label);
    const start=(s.bodyOffset??s.text.indexOf(text))+(m?.[0].length||0);
    if(m){
      role=/^(?:Read|Player)/i.test(m[1])?'public':'gm';
      text=text.slice(m[0].length);
      if(!text){pending={s,role};prev=null;continue}
    }else if(pending&&adjacent(pending.s,s))role=pending.role;
    if(!m&&role==='prose'&&privateCue.test(text))role='gm';
    pending=null;
    const publicWrap=prev&&last.role==='public'&&adjacent(prev,s)&&!m&&
      !/[.!?]$/.test(last.text)&&/^[\p{Ll}]/u.test(text);
    if((role==='public'||publicWrap)&&privateCue.test(text)){
      const boundary=text.search(/\b(?:(?:GM(?: only)?|DM(?: only)?|Game Master|Dungeon Master|Hidden|Secrets?|Trap|Private|Treasure)\s*:|Trap\s+\w+:)/i);
      if(boundary>0&&!privateCue.test(text.slice(0,boundary))){
        append(s,text.slice(0,boundary).trimEnd(),'public',start,!publicWrap);
        append(s,text.slice(boundary),'gm',start+boundary,true);
        continue;
      }
      role='gm';
    }
    append(s,text,role,start,!!m||s.kind!=='prose'||directive.test(text));
  }
  return result;
}
module.exports={series,titleBody,passages};
