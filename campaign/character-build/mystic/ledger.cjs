'use strict';
// Disposable resource rehearsal. A host supplies approved scene decisions,
// including targets, turn boundaries and any recorded dice. A client can
// select one offer, never supply the price, the recipient or a roll.
const {journal,fields,key,integer}=require('../../rules-expansion/record.cjs');
const {plain,check}=require('../validate.cjs');
const {rebuild,revision}=require('./learning.cjs');
const {preview}=require('./powers.cjs');
const ua=require('./ua-powers/index.cjs');

function ledger(roster,decisions){
  plain(roster);plain(decisions);
  const offers=structuredClone(decisions);
  const seats={},initial={};
  for(const [actor,context] of Object.entries(roster)){
    const sheet=rebuild(context);
    check(sheet&&sheet.actor===actor,'Unknown Mystic');
    const hp=context.hp??sheet.profile.maxHp;
    check(integer(hp,0,sheet.profile.maxHp),'Invalid starting health');
    seats[actor]=sheet;
    initial[actor]={hp,psi:sheet.maxPsi,focus:null,concentration:null,turn:0,used:[]};
  }
  function step(out,cmd){
    fields(cmd,['actor','offer','revision','request']);
    const {actor,offer}=cmd;
    check(key(offer)&&Object.hasOwn(offers,offer)&&Object.hasOwn(seats,actor),'Unknown offer or actor');
    const o=offers[offer],s=out.seats[actor],sheet=seats[actor];
    check(o.actor===actor&&o.revision===out.revision&&o.verified===true,'Stale or foreign offer');
    const before=structuredClone(s);
    let direct=null;
    function replace(next){
      check((o.replacing??null)===s.concentration,'Confirm concentration replacement');
      s.concentration=next;
    }
    if(o.kind==='rest'){
      check(['long','short'].includes(o.rest)&&typeof o.complete==='boolean','Unknown rest');
      if(o.complete&&o.rest==='long')s.psi=sheet.maxPsi;
    }else if(o.kind==='incapacitated'){
      s.focus=null;
      s.concentration=null;
    }else if(o.kind==='concentration'){
      // Another subsystem reports its own confirmed start or end.
      check(o.spell===null||key(o.spell),'Unknown spell event');
      replace(o.spell===null?null:'spell/'+o.spell);
    }else{
      check(o.kind==='power'&&integer(o.turn,s.turn,99999)&&s.hp>0,'Invalid power turn');
      const p=preview(sheet,o);
      check(!p.reasons.length&&!p.requiresMode&&!p.requires.length&&!p.dependencies.length,
        'Separate power decision required');
      check(s.psi>=p.cost,'Insufficient psi');
      if(s.turn!==o.turn){s.turn=o.turn;s.used=[]}
      function consume(action){
        check(['action','bonus','reaction'].includes(action)&&!s.used.includes(action),'Unavailable action');
        s.used.push(action);
      }
      consume(p.timing);
      if(p.kind==='focus')s.focus=p.id;
      if(p.concentration)replace('psi/'+p.id+'/'+p.mode);
      s.psi-=p.cost;
      if(o.recovery){
        check(sheet.level>=2&&p.kind==='discipline'&&p.cost>0,'No Mystical Recovery');
        consume('bonus');
        s.hp=Math.min(sheet.profile.maxHp,s.hp+p.cost);
      }
      if(o.recipient){
        // Direct UA results are previews against one external snapshot.
        // The campaign alone can commit effects to a real recipient.
        check(key(o.recipient.id)&&Array.isArray(o.dice),'Missing direct outcome data');
        let i=0;
        const x=ua.resolve({id:p.id,mode:p.mode,cost:p.cost,level:sheet.level,intelligence:sheet.profile.scores.int},
          o.recipient,()=>o.dice[i++],{...o.options,focus:s.focus});
        check(i===o.dice.length,'Unexpected dice');
        const {record,...result}=x;
        direct={...result,dice:o.dice.slice()};
      }
    }
    return {actor,offer,before,after:structuredClone(s),direct};
  }
  const book=journal({revision,roster,offers},()=>({seats:structuredClone(initial)}),step);
  function quote(state,cmd){
    const {actor,offer,before,after}=book.send(state,cmd).entries.find(e=>e.command.request===cmd.request).result;
    // No recorded roll, recipient data or future outcome in the quote.
    return {actor,offer,psiBefore:before.psi,psiAfter:after.psi,
      focus:after.focus,concentration:after.concentration};
  }
  return Object.freeze({...book,quote});
}
module.exports={ledger};
