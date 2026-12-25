'use strict';
// An adjudicated comparison. No campaign consequences or client-facing output.
// Only the trusted host may provide these predicate observations and die faces.
const {fields,plain,list,key,check,digest,fingerprint,parse}=require('../rules-expansion/record.cjs');
const {createModifiers}=require('../rules-expansion/modifiers.cjs');

function controls(C,text,head){
  check(typeof text==='string'&&text.length<65536&&text.endsWith('\n')&&digest(text)===head);
  const data=parse(text.slice(0,-1));
  fields(data,['format','scope','items']);
  check(data.format==='andnd.private.variants.1'&&data.scope==='control-only');
  list(data.items,3,3);
  const items=new Map(),rules=createModifiers(C);
  for(const item of data.items){
    fields(item,['id','proof','trigger','policy','check','all','modifier']);
    check(key(item.id)&&!items.has(item.id)&&key(item.trigger)&&/^[0-9a-f]{64}$/.test(item.proof));
    fields(item.check,['kind','ability','dc']);
    check(['trained','fixed','equipment'].includes(item.policy));
    check(item.check.kind===(item.policy==='trained'?'ability':'save'));
    fields(item.modifier,['mode','key','subject','is']);
    const m=item.modifier;
    check(m.subject==='actor'&&m.mode==='disadvantage'&&m.is===true&&key(m.key));
    const names=new Set([m.subject+':'+m.key]);
    list(item.all,1,7);
    for(const p of item.all){
      fields(p,['subject','key','is']);
      const name=p.subject+':'+p.key;
      check(['actor','scene'].includes(p.subject)&&key(p.key)&&typeof p.is==='boolean'&&!names.has(name));
      names.add(name);
    }
    items.set(item.id,item);
  }
  function open(ctx){
    plain(ctx);
    fields(ctx,['play','task','trigger','proof','actor','facts','support']);
    const item=items.get(ctx.task);
    check(item&&key(ctx.play)&&item.trigger===ctx.trigger&&ctx.proof===item.proof);
    const {actor,support}=ctx;
    list(ctx.facts,item.all.length+1,item.all.length+1);
    const expected=[...item.all,item.modifier],seen=new Set();
    let active;
    for(const f of ctx.facts){
      fields(f,['subject','key','value','id']);
      check(f.id===(f.subject==='actor'?actor:ctx.play)&&typeof f.value==='boolean');
      const p=expected.find(t=>t.subject===f.subject&&t.key===f.key);
      check(p&&!seen.has(p));
      if(p===item.modifier)active=f.value===p.is;
      else check(f.value===p.is);
      seen.add(p);
    }
    // The two sheet fixtures have different equipment. Only the third
    // comparison needs that distinction. A tool claim is a separate overlay.
    check(actor===(item.policy==='equipment'&&active?'guard':'mage'));
    const sheet=C.intro(actor==='guard'?'fighter':'wizard',actor);
    const effects={};
    if(item.policy==='trained'){
      effects.trainedTool=true;
      if(support!==null){
        fields(support,['helper','qualified','access','productive','available']);
        check(support.helper==='guard'&&support.helper!==actor&&support.qualified===true&&
          support.access===true&&support.productive===true&&support.available===true);
        effects.help=true;
      }
    }else if(support!==null){
      fields(support,['bless']);
      check(support.bless===true);
      effects.bless=true;
    }
    const spec=active?{...item.check,disadvantage:1}:item.check;
    return rules.session({id:'v'+fingerprint([head,ctx]),actors:[sheet],grants:[],
      decisions:[{id:item.id,actor,check:spec,effects,grants:[]}]});
  }
  return Object.freeze({open});
}
module.exports={controls};
