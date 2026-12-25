'use strict';
const {series,titleBody,passages}=require('./layout.cjs');
const {evidence,readingOrder}=require('./native.cjs');
const {sha}=require('../compiler64/verify.cjs');
const {scan}=require('../compiler64/expedition/intake.cjs');
const hash=x=>sha(JSON.stringify(x));
function read(input){
  const plain=typeof input==='string';
  const pages=plain?input.split('\f').map((p,i)=>({page:i+1,lines:p.split(/\r?\n/)})):input.pages;
  if(!pages?.length)throw Error('Expected pages');
  const spans=[],raw=[],seen=new Set(),documents=Object.fromEntries((input.sources||[]).map(s=>[s.doc||s.id,s.sha256]));
  for(const [i,p] of pages.entries()){
    const doc=p.doc||'s1',page=p.page??i+1;
    if(!Number.isSafeInteger(page)||page<1||seen.has(hash([doc,page])))throw Error('Invalid page index');
    seen.add(hash([doc,page]));
    const lines=[...(p.sourceLines||p.lines||[])];
    const blank=lines.every(l=>!(typeof l==='string'?l:l.text).trim());
    for(const label of p.labels||[])lines.push({...label,text:'Map: '+(label.text||label.key||'?'),region:label.id});
    if(blank||p.unreadable)lines.push({text:'[unreadable page]',unreadable:true});
    for(const [j,l] of lines.entries()){
      const text=typeof l==='string'?l:l.text;
      if(typeof text!=='string'||/[\r\n]/.test(text))throw Error('Expected one native text line');
      raw.push(text);
      if(!text.trim())continue;
      const region=l.region??l.id??'line-'+(j+1),box=l.box??null;
      const ref={doc,page,line:j+1,region,box,text};
      const layout=evidence(input,p,l);
      const block=l.block??l.boxId??l.paragraph??l.region;
      spans.push({...ref,...(block!=null?{block}:{}),...(layout?{layout}:{}),id:hash(ref),raw:raw.length,kind:l.unreadable?'unreadable':'prose'});
    }
  }
  const source=raw.join('\n'),intake=scan(source);
  const sha256=input.sha256||input.sourceSet||(plain?sha(input):hash(input));
  for(const s of spans)s.document=documents[s.doc]||sha256;
  return {source,sha256,spans,intake};
}
function segment(input){
  const draft=read(input),candidates=[],issues=[];
  const add=(kind,lines,data)=>{const refs=lines.map(s=>s.id),id=hash([kind,refs,data]);
    const c={id,kind,refs,...data};candidates.push(c);return c};
  const hold=(reason,lines,choices=[],group)=>issues.push({reason,refs:lines.map(s=>s.id),choices,group});
  let area,table,list,doc,keyed=false;
  const attachments=[],areas=new Map();
  for(const reason of input.holds||[]){
    const m=String(reason).match(/^(s\d+)p(\d+) /);
    hold(reason,m?draft.spans.filter(s=>s.doc===m[1]&&s.page===+m[2]):[]);
  }
  const lines=readingOrder(draft.spans);
  const {accepted,blocked,fragments}=series(lines);
  for(const [i,s] of lines.entries()){
    if(s.doc!==doc){area=table=list=null;keyed=false;doc=s.doc}
    const t=s.text.trim();
    let m;
    if(area){s.area=area.key;s.section=area.id}
    if(s.kind==='heading'||s.kind==='face'||s.kind==='table')continue;
    const next=lines[i+1];
    const aligned=next&&s.column&&s.column===next.column&&
      Math.abs(s.box[1]-next.box[1])<(s.box[3]-s.box[1])*.5;
    const separate=aligned&&/^\d+(?:\s*[-–—]\s*\d+)?[.):]?$/.test(t);
    if(table&&table.lines[0].page===s.page&&table.lines[0].column===s.column&&
       (m=(separate?t+' '+next.text:t).match(/^(\d+)(?:\s*[-–—]\s*(\d+))?(?:[.):]|\s)\s*(.+)$/))){
      const lo=+m[1],hi=+(m[2]||m[1]);
      if(lo<1||hi>table.sides||lo>hi)table.invalid=true;
      else for(let f=lo;f<=hi;f++)table.faces.push(f);
      const cells=separate?[s,next]:[s];
      for(const cell of cells)cell.kind='face';
      table.lines.push(...cells);
      table.rows.push({lo,hi,refs:cells.map(c=>c.id)});
      if(new Set(table.faces).size===table.sides)table=null;
      continue;
    }
    table=null;
    // Prefer explicit section markup over inferred heading runs.
    if(/^(?:#{1,6}\s*)?(?:keyed (?:rooms|areas|locations)|rooms|areas|room key|map key|area key|locations|key)\s*:?$/i.test(t)){
      keyed=true;list=false;area=null;delete s.area;delete s.section;
      s.kind='key';add('key',[s],{});continue;
    }
    if(/^(?:#{1,6}\s+[^0-9]|(?:instructions?|procedures?|steps?|random|roll|tables?|contents|inventory|furniture|furnishings)\b)|^[a-z][^:]*:$/i.test(t))keyed=false;
    // A leading die can quantify creatures or damage. Require a row
    // after a free-form die header, or a standalone die/table label.
    const row=aligned?lines[i+2]:next;
    const hasRow=row&&row.doc===s.doc&&row.page===s.page&&row.column===s.column&&
      /^\s*\d+(?:\s*[-–—]\s*\d+)?(?:[.):]|\s|$)/.test(row.text);
    if((m=t.match(/^(?:(?:random|roll|table)\b[^0-9]*?|[^0-9()]{1,60}\(\s*)?1?d(\d+)\b/i))&&+m[1]<=100&&
      (hasRow||/1?d\d+\s*\)?\s*:?$/i.test(t)||/^table\b/i.test(t))){
      s.kind='table';list=null;keyed=false;
      table={lines:[s],sides:+m[1],faces:[],rows:[]};
      if(aligned){next.kind='table';table.lines.push(next)}
      (draft.tables??=[]).push(table);
    }else if((m=t.match(/^(map|illustration|handout|figure)\s*:?\s*(?:room\s+)?([\w-]+)\b/i))){
      s.kind='attachment';attachments.push([s,m[1].toLowerCase(),m[2].toLowerCase()]);
      delete s.area;delete s.section;
    }else if(/^(?:furniture|furnishings|contents|inventory)\s*:/i.test(t)){
      list=true;s.kind='furniture';
    }else if(list&&/^(?:\d+[.)]|[-*•])\s/.test(t)){
      s.kind='furniture';
    }else if((m=t.match(/^(?:#{1,6}\s*)?(?:(?:room|area)\s+([\w-]+)(?:\s*[:.)–—-]|\s+)|([a-z]?\d+[a-z]?)[.):])\s*(.*)$/i))&&
             !/^(?:room|area)\s+(?:[\w-]+\s+)?(?:is|has|contains|with|to|leads|holds|connects|opens|requires|can|will|must)\b/i.test(t)){
      const basis=s.layout?.basis||accepted.get(s);
      const part=fragments.get(s),refs=part?[s,part]:[s];
      function uncertain(reason,choices){
        area=null;list=false;
        delete s.area;delete s.section;
        s.kind='numbered';hold(reason,refs,choices);
      }
      if(s.layout?.conflict){
        uncertain('Conflicting native heading evidence',['area','procedure','table','list']);continue;
      }
      if(!keyed&&!t.startsWith('#')&&(!basis||blocked.has(s)&&basis!=='exact map key')&&m[2]&&/^\d+$/.test(m[2])){
        uncertain('Identify numbered row',['area','procedure','table','list']);continue;
      }
      const key=(m[1]||m[2]).toLowerCase();
      list=false;s.kind='heading';s.area=key;
      const {title,body}=titleBody(s,key,part?part.text.trim():m[3],basis);
      const owner=part||s;
      if(body)owner.bodyOffset=owner.text.lastIndexOf(body);
      area=add('area',refs,{key,title:title||key,...(basis?{basis}:{})});s.section=area.id;
      if(part){part.kind='heading';part.area=key;part.section=area.id}
      if(!areas.has(key))areas.set(key,[]);
      areas.get(key).push(s);
    }else if((m=t.match(/^(?:stats?\s*:\s*)?(.{1,45}?)\s*[:(,; ]+\s*(?:AC|armor class)\s*:?\s*(\d+)\b.*?\b(?:HP|hit points)\s*:?\s*(\d+)\b/i))){
      s.kind='stat';add('stat',[s],{name:m[1],ac:+m[2],hp:+m[3],area:s.area});
    }else list=false;
  }
  for(const {lines,faces,sides,invalid,rows} of draft.tables||[]){
    add('table',lines,{faces,sides,rows,area:lines[0].area});
    if(invalid||!sides||faces.length!==sides||new Set(faces).size!==sides)hold('Check missing or repeated die faces',lines);
  }
  delete draft.tables;
  for(const [key,lines] of areas)if(lines.length>1)hold('Duplicate area '+key,lines);
  for(const [s,type,key] of attachments){
    const options=areas.get(key)||[];
    if(options.length===1){
      s.area=key;s.section=options[0].section;
      add('attachment',[s,...options],{type,key});
    }else hold('Locate '+type+' '+key,[s,...options],options.map(x=>x.section));
  }
  return {...draft,passages:passages(lines),candidates,issues,add,hold,areas};
}
module.exports={segment,hash};
