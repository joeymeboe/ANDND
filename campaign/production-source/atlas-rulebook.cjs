'use strict';
// Private source adjudication. The caller supplies the observations. No scene
// change, item award, sight line, narrative or passage is issued by this reader.
const {check,fields,list,key,integer,plain,journal,fingerprint,digest}=require('../rules-expansion/record.cjs');
const {open}=require('./atlas-branchbook.cjs');
const PIN='38f3f561dd992b7b88c77e796990b00310d75aad7c4a210a61237ca8aae5e187';
function openBook(files,branches,raw){
  check(typeof raw==='string'&&raw.length<200000&&digest(raw)===PIN);
  const book=JSON.parse(raw),compare=open(files,branches);
  check(book.inputs[2]===digest(branches)&&book.inputs[3]===digest(files.regional)&&!book.permissions.length);
  function lookup(name){
    check(key(name)&&Object.hasOwn(book.rules,name));
    return book.rules[name];
  }
  function rule(request,scope,cp){
    plain(request);fields(request,['name','site','condition','observed','visit']);
    const {name,site,condition,observed,visit}=request;
    const r=lookup(name);
    check(!r.issues.length&&['site-match','single-comparison'].includes(r.status));
    check(r.sites.length?r.sites.includes(site):site===null);
    check((r.condition??null)===condition&&[null,true,false].includes(observed));
    const hits=r.alternatives.filter(a=>r.status==='site-match'?a.place===site:a.place===null||a.place===site);
    check(hits.length===1);
    if(observed!==true){
      check(cp===null&&scope===null&&visit===null);
      return {verdict:observed===null?'unknown':'not-eligible',permissions:[]};
    }
    const answer=compare.review(scope,cp,visit);
    const state=JSON.parse(cp.text);
    const frame=scope.visits[state.position-1];
    check(frame.decision===hits[0].id&&state.results.at(-1).record===hits[0].record);
    // A matching threshold or site never discharges the inferred gate.
    return {verdict:state.results.at(-1).success?'met':'missed',directions:answer.directions,
      receipt:fingerprint([PIN,request,answer.review]),permissions:[]};
  }
  function measure(name,width,load){
    const r=lookup(name);
    check(['width','capacity'].includes(r.type)&&integer(width,1,10000));
    check(r.type==='width'?load===null:integer(load,0,1000000));
    return {width:Math.sign(width-r.width),weight:load===null?null:Math.sign(load-r.limit),
      unresolved:r.issues.length>0,permissions:[]};
  }
  // Locations in these observations are supplied by an independent editor.
  // No other observer inherits a discovery or the right to move an object.
  function custody(id,actors){
    plain(actors);list(actors,1,8);
    check(key(id)&&actors.every(key)&&new Set(actors).size===actors.length);
    const party=new Set(actors);
    return journal({id,actors,edition:PIN},()=>({seen:[],held:[],returned:[]}), (s,c)=>{
      const {verb,item,actor,at}=c;
      fields(c,['verb','request','revision','item','actor','at','proof']);
      check(key(item)&&Object.hasOwn(book.items,item)&&party.has(actor));
      const row=book.items[item];
      check(row.scope==='unique'&&row.quantity===1&&!row.issues.length);
      const proof=fingerprint([PIN,row.citation,row.search,item,at,actor,verb]);
      check(c.proof===proof&&!s.returned.includes(item));
      const holder=s.held.find(x=>x.item===item);
      if(verb==='observe'){
        check(at===row.at&&!holder&&!s.seen.some(x=>x.actor===actor&&x.item===item));
        s.seen.push({actor,item});
      }else if(verb==='carry'){
        check(at===row.at&&!holder&&s.seen.some(x=>x.actor===actor&&x.item===item));
        s.held.push({actor,item});
      }else if(verb==='return'){
        check(row.rest&&row.child&&row.rest===at&&holder?.actor===actor);
        s.held.splice(s.held.indexOf(holder),1);s.returned.push(item);
      }else if(verb==='compare'){
        check(row.opens&&row.opens===at&&holder?.actor===actor);
      }else check(false);
      return {claim:fingerprint([proof,c.request,c.revision]),permissions:[]};
    });
  }
  return Object.freeze({rule,measure,custody});
}
module.exports={openBook};
