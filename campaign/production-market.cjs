// Desktop composition for trusted, original scenarios. Only view() is public.
// The script reads catalog data and local game code. No app saves or services.
'use strict';
const fs=require('node:fs'),vm=require('node:vm');
const A=require('../game/area.js'),DM=require('../game/dm-world.js');
const ledger=vm.runInNewContext(fs.readFileSync(require.resolve('../game/party-ledger.js'),'utf8')+
  '\n;PartyLedger',{Area:A});
const {freeze,canonical,copy,integer,keys,hash}=A;
const digest=value=>hash(canonical(value));
const check=(ok,message='Market decision unavailable.')=>A.valid(ok,message);
const catalog=(file=require.resolve('./production-market.json'))=>A.parse(fs.readFileSync(file,'utf8'),32768,8);
const usable=(i,d)=>i.worn&&(!d.bind||i.bound);
const account=(kind,copper,capacity)=>({kind,copper,capacity});
function compile(story,spec){
  const d=A.parse(canonical(story)),base=DM.compile(d);
  const m=freeze(A.parse(canonical(spec),32768,8));
  keys(m,'format campaign revision wearers startingCopper bagCapacity merchant stock');
  check(m.format===1&&m.campaign===d.id&&m.revision===d.revision,'Wrong world revision.');
  check(integer(m.startingCopper,0,1000)&&integer(m.bagCapacity,1,64));
  const vendor=m.merchant,person=d.people.find(p=>p.id===vendor.person);
  keys(vendor,'person copper opens closes');
  check(person&&!person.travels&&integer(vendor.copper,0)&&integer(vendor.opens,0,23)&&
    integer(vendor.closes,vendor.opens+1,24),'Expected a stationary merchant and valid hours.');
  const owners=d.actors.map(a=>a.id),wearers={};
  keys(m.wearers,owners.join(' '));
  for(const id of owners){
    const o=m.wearers[id];
    keys(o,'cls hp');
    check(['hero','ally'].includes(id)&&A.id(o.cls)&&integer(o.hp,1,100000));
    wearers[id]={id,...o};
  }
  check(Array.isArray(m.stock)&&m.stock.length>0&&m.stock.length<=16);
  const market={...account('merchant',vendor.copper,m.stock.length),buy:{},sell:{}};
  const goods={},defs={},items=[],routes=new Map(d.links.map(l=>[l.id,l])),rides=new Map();
  // Keep currency and time in DMWorld. Generated operations never appear as
  // direct player requests. The outer writer checks stock, ownership and price.
  const internal=id=>'market.'+id;
  check([...d.actions,...d.links].every(a=>!a.id.startsWith('market.')));
  function action(id,cost,amount){
    d.actions.push({id:internal(id),cost,label:'Market',when:[],effects:amount?[['money',amount]]:[]});
  }
  action('grant',0,m.startingCopper);
  action('hour',1,0);
  for(const row of m.stock){
    keys(row,'id name description sell buy slots classes bind passage charges','discount');
    const {id,name,description,sell,buy,slots,classes,bind,passage,charges,discount}=row;
    check(A.id(id)&&id.length<=32&&!goods[id]&&!d.items.some(i=>i.id===id)&&
      A.plain(name,60)&&A.plain(description,240)&&!/[<>\r\n]/.test(name+description),'Invalid or repeated item.');
    check(integer(sell,1,1000)&&integer(buy,1,sell)&&integer(charges,1,99));
    check(Array.isArray(classes)&&classes.length&&new Set(classes).size===classes.length&&
      classes.every(c=>owners.some(k=>wearers[k].cls===c)),'No eligible wearer.');
    check(Array.isArray(slots)&&typeof bind==='boolean'&&(slots.length||!bind&&!discount&&charges===1));
    check(!Object.hasOwn(row,'discount')||discount!==passage&&routes.has(discount));
    for(const k of discount?[passage,discount]:[passage]){
      const link=routes.get(k);
      check(link&&link.cost>0,'Expected a journey with a cost.');
      if(!rides.has(k)){
        const uid=internal('route.'+rides.size);
        rides.set(k,uid);
        // A one-watch saving on this direction only. Keep the original gates.
        d.links.push({...link,id:uid,pair:null,cost:link.cost-1});
      }
    }
    goods[id]=row;
    market.buy[id]=buy;market.sell[id]=sell;
    action('buy.'+id,0,-sell);action('sell.'+id,0,buy);
    defs[id]={slots,classes,bind,charges,effect:'passage',...(slots.length?{renewal:'dawn'}:{})};
    items.push({id,type:id,owner:'market',worn:false,bound:false,charges});
  }
  const initial=ledger.gear(defs,{revision:0,items});
  const game=DM.compile(d),basis=digest([1,base.basis,game.basis,m]);
  const trusted=new WeakSet(),valid=s=>check(trusted.has(s));
  function seal(state){
    const {world,gear,copper,history,pending,receipts}=state;
    const head=digest([basis,state.origin?.head??null,world.head,gear,copper,pending,history.at(-1)??null,receipts.at(-1)??null]);
    const out=freeze({...state,head,play:world.play,seed:world.seed,revision:history.length});
    trusted.add(out);
    return out;
  }
  
  // Import only the exact pre-market revision. Never award a second opening
  // purse or derive an actor's possessions from a displayed inventory list.
  function upgrade(text,head){
    check(typeof text==='string'&&A.size(text)<=1048576);
    const old=base.restore(text,head);
    throw Error('Market decision unavailable.');
  }
  const floor=w=>'ground-'+d.regions.findIndex(r=>r.id===w.place);
  const open=w=>!w.ending&&person.at===w.place&&vendor.opens<=w.time%24&&w.time%24<vendor.closes;
  function describe(i){
    const {id,name,description,slots,classes,bind,charges:maxCharges}=goods[i.id];
    return {id,name,description,slots,classes,bind,maxCharges,worn:i.worn,bound:i.bound,charges:i.charges};
  }
  
  
  
  
  function packet(s,person,options={}){
    valid(s);
    const {revision=s.revision,...rest}=options;
    check(revision===s.revision);
    return freeze({...game.packet(s.world,person,rest),revision:s.revision});
  }
  
  function save(s){
    valid(s);
    const text=canonical({version:1,basis,play:s.play,seed:s.seed,history:s.history,head:s.head,origin:s.origin});
    return {text,head:hash(text)};
  }
  function restore(text,head){
    check(typeof text==='string'&&text.length<=8388608&&hash(text)===head);
    const v=A.parse(text,8388608,6);
    check(v.version===1&&v.basis===basis&&Array.isArray(v.history)&&v.history.length<=4095);
    throw Error('Market decision unavailable.');
  }
  throw Error('Market decision unavailable.');
}
module.exports={catalog,compile};
