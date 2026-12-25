'use strict';
// Desktop-only bridge from a closed set of regional save receipts to a
// disposable health ledger. Only the coordinator supplies sheets and rolls.
const {check,fields,integer,key,plain,list,digest,journal,wire,fingerprint}=require('../rules-expansion/record.cjs');
const {load}=require('./regions-v2.cjs');
const {inspect}=require('./atlas-effects.cjs');

const types='acid bludgeoning cold fire force lightning necrotic piercing poison psychic radiant slashing thunder'.split(' ');
const defenses=['immune','resistant','vulnerable'];

function actor(entry){
  fields(entry,['id','maximum','current','temporary',...defenses]);
  check(key(entry.id)&&integer(entry.maximum,1,9999)&&integer(entry.current,1,entry.maximum)&&integer(entry.temporary,0,9999));
  for(const name of defenses){
    const values=entry[name];
    list(values,0,types.length);
    check(values.every(x=>types.includes(x))&&new Set(values).size===values.length);
  }
  return {id:entry.id,current:entry.current,temporary:entry.temporary,status:'awake',passes:0,failures:0};
}

function adjust(def,type,amount){
  check(integer(amount,0,9999)&&types.includes(type));
  if(def.immune.includes(type))return 0;
  // 2014 PHB pp. 197–198. The save was resolved before these modifiers.
  if(def.resistant.includes(type))amount=Math.floor(amount/2);
  if(def.vulnerable.includes(type))amount*=2;
  return amount;
}

function bind(files,raw,input){
  const comparisons=inspect(files,raw),world=load(files);
  plain(input);
  const {scope,sheets,restoration}=structuredClone(input);
  fields(input,['scope','sheets','restoration']);
  const tour=world.tour(scope);
  const cases=new Map(JSON.parse(raw).cases.map(r=>[r.decision,r]));
  list(sheets,scope.party.length,scope.party.length);
  const initial=sheets.map(actor);
  const members=new Map(sheets.map(r=>[r.id,r]));
  check(members.size===sheets.length&&scope.party.every(p=>members.has(p.id)));
  const permits=new Map();
  list(restoration,0,64);
  for(const grant of restoration){
    fields(grant,['grant','target','visit','points']);
    check(key(grant.grant)&&!permits.has(grant.grant)&&members.has(grant.target)&&integer(grant.points,1,9999));
    check(scope.visits.some(v=>v.id===grant.visit&&v.participants[0].actor===grant.target));
    permits.set(grant.grant,grant);
  }
  // Each entry is independently pinned by the host. A later regional history
  // must extend the exact previous one, including the boundary acknowledgement.
  function open(receipts){
    list(receipts,1,scope.visits.length);
    const stages=[];
    let previous=[];
    for(const [i,r] of receipts.entries()){
      fields(r,['regional','calculation']);
      const {regional,calculation}=r;
      for(const cp of [regional,calculation])fields(cp,['text','head']);
      const history=tour.restore(regional.text,regional.head);
      const visit=scope.visits[i];
      check(history.position===i+1&&history.current===visit.id&&history.boundary===visit.id);
      check(wire(history.entries.slice(0,previous.length))===wire(previous));
      if(i)check(history.entries[previous.length].command.verb==='archive');
      previous=history.entries;
      const api=comparisons.prepare(scope,regional.text,regional.head);
      const {outcome}=api.restore(calculation.text,calculation.head);
      check(outcome&&outcome.applied===false&&outcome.target===visit.participants[0].actor);
      const type=cases.get(visit.decision).payload.category;
      const subject=members.get(outcome.target);
      const total=adjust(subject,type,outcome.amount);
      const seal=fingerprint(['settle.1',regional.head,calculation.head,visit.id,subject,total]);
      stages.push({visit,target:subject.id,total,seal});
    }
    // Future receipts are not part of a saved prefix. Each admitted result is
    // separately bound to its position by its two history heads and seal.
    // Reserve an offer, acceptance, five possible death saves and an exit per
    // visit, plus all remaining one-use aids. A last cancellation can always
    // close the exercise without applying a result or requiring a retry.
    const budget=s=>8*(scope.visits.length-s.index)+permits.size-s.used.length;
    const proposal=(stage,s)=>fingerprint(['health-command.2',stage.seal,s]);
    const api=journal(['health-trial.2',digest(raw),scope,sheets,restoration],
      ()=>({index:0,closed:false,pending:null,active:null,members:structuredClone(initial),used:[],observations:[]}),
      (s,c)=>{
        const core=['revision','request','target','verb','seal'];
        const stage=stages[s.index];
        check(!s.closed&&stage&&c.target===stage.target&&c.seal===proposal(stage,s));
        const {visit,target,total}=stage;
        const def=members.get(target),m=s.members.find(v=>v.id===target);
        if(!s.active){
          fields(c,core);
          check(m.status==='awake'&&m.current>0);
          if(!s.pending){
            check(c.verb==='preview'&&s.revision+budget(s)<=512);
            s.pending=stage.seal;
            return null;
          }
          check(s.pending===stage.seal);
          s.pending=null;
          if(c.verb==='cancel'){
            s.closed=s.revision+1+budget(s)>512;
            return null;
          }
          check(c.verb==='confirm');
          const absorbed=Math.min(m.temporary,total);
          m.temporary-=absorbed;
          const overflow=total-absorbed-m.current;
          m.current=Math.max(0,-overflow);
          if(m.current===0)m.status=overflow>=def.maximum?'dead':'dying';
          s.active=stage.seal;
          s.observations.push({owner:target,visit:visit.id,total,absorbed,status:m.status});
          // A bystander can notice a fall, never a type, HP, die or hidden cause.
          if(!m.current)for(const owner of visit.witnesses){
            if(owner!==target)s.observations.push({owner,visit:visit.id,fallen:true});
          }
          return null;
        }
        check(!s.pending&&s.active===stage.seal&&m.status!=='dead');
        if(c.verb==='aid'){
          fields(c,[...core,'grant']);
          const grant=permits.get(c.grant);
          check(grant&&grant.target===target&&grant.visit===visit.id&&!s.used.includes(c.grant)&&m.current<def.maximum);
          s.used.push(c.grant);
          m.current=Math.min(def.maximum,m.current+grant.points);
          m.status='awake';m.passes=m.failures=0;
        }else if(c.verb==='deathSave'){
          fields(c,[...core,'face']);
          check(m.status==='dying'&&integer(c.face,1,20));
          if(c.face===20){m.current=1;m.status='awake';}
          else if(c.face>=10)m.passes++;
          else m.failures+=c.face===1?2:1;
          if(m.failures>=3)m.status='dead';
          if(m.passes===3)m.status='stable';
          if(m.status==='awake'||m.status==='stable')m.passes=m.failures=0;
        }else{
          fields(c,core);
          check(c.verb==='continue'&&m.status==='awake');
          s.active=null;s.index++;
          return null;
        }
        s.observations.push({owner:target,visit:visit.id,status:m.status});
        return null;
      });
    function restore(s){
      const cp=api.checkpoint(s);
      return api.restore(cp.text,cp.head);
    }
    function witness(s,id){
      check(members.has(id));
      return restore(s).observations.filter(x=>x.owner===id);
    }
    function plan(s){
      const known=restore(s);
      const stage=stages[known.index];
      if(!stage||known.closed||known.members.find(m=>m.id===stage.target).status==='dead')return null;
      return {seal:proposal(stage,known),target:stage.target};
    }
    return Object.freeze({...api,witness,plan});
  }
  return Object.freeze({open});
}
module.exports={bind};
