'use strict';
const assert=require('node:assert/strict'),eq=assert.deepStrictEqual;
const {fixture,event,immediate,interval,advance,cold,p,seats,one}=require('../spell-levels/3/plant-growth.cjs');
const {handler}=require('../../campaign/spell-rulings/utility.cjs');
const Food=require('../../campaign/spell-levels/3/create-food-and-water.cjs');
const Hut=require('../../campaign/spell-levels/3/leomunds-tiny-hut.cjs');
const local=({id,level})=>({id,level,handler:lookup=>handler(id,lookup)});
function stock(f){
  const {state:s,proof:o}=f;
  const flags={access:seats,viewers:[o.actor],place:o.place,clear:true,position:p(2,4)};
  s.stores={
    field:{...flags,kind:'ground'},
    flask:{...flags,kind:'container',accepts:'water',free:15,carriedBy:null},
    sack:{...flags,kind:'container',accepts:'food',free:20,carriedBy:null}};
  o.portions=[{kind:'food',site:'field',amount:45},{kind:'water',site:'flask',amount:15},
    {kind:'water',site:'field',amount:15}];
  return f;
}
function food(){
  const rule=local(Food),records=immediate(rule,stock,({other,q},out)=>{
    const k=q.actor,instance=out.last.worldInstance;
    eq(out.stores.flask.free,0);eq(Food.contents(out,other),[]);
    eq(Food.contents(out,k).map(x=>x.amount),[45,15,15]);
    const use=(s,index,kind,amount)=>event(s,k,{instance,index,kind,amount,destination:'sack'});
    const move=use(out,0,'transfer',20);
    const x=Food.remove(cold(out),move);
    eq(x.stores.sack.free,0);eq(x.provisions[instance][0].amount,25);
    assert.throws(()=>Food.remove(x,move));
    advance(x,86399);eq(Food.contents(x,k)[0].spoiled,false);
    advance(x,1);eq(Food.contents(x,k).map(v=>v.spoiled),[true,false,false,true]);
    assert.throws(()=>Food.remove(x,use(x,3,'consume',1)));
    eq(Food.remove(x,use(x,1,'consume',3)).stores.flask.free,3);
  });
  for(const k of seats){
    const {state:s,engine,q,proof}=stock(fixture(rule,k));
    const quote=engine.quote(s,q);
    for(const change of [x=>x.stores.flask.free--,x=>x.stores.field.clear=false,
      x=>x.stores.field.access=[],x=>x.casters[k].grants=[]]){
      const bad=cold(s);change(bad);assert.throws(()=>engine.quote(bad,q));
    }
    s.stores.flask.free++;assert.throws(()=>engine.commit(s,q,quote,null,assert.fail));
    proof.portions[0].amount--;assert.throws(()=>engine.quote(s,q));
  }
  return {id:rule.id,records,foodLb:45,waterGal:30,spoils:86400};
}
function dome(f){
  const {state:s,site,proof,q}=f;
  site.dome={reviewed:true,static:true,complete:true,flatFloor:true,colorChoices:['gray','green']};
  for(const u of Object.values(s.units))u.largerThanMedium=false;
  s.casters[q.actor].components.items.push({type:'book',id:'manual',owner:q.actor,quantity:1,copper:0});
  proof.color='green';return f;
}
function hut(){
  const rule=local(Hut),records=[],stale=x=>x.places.garden.dome.complete=false;
  for(const k of seats)for(const rank of one(rule.id).castRanks){
    const f=dome(fixture(rule,k,rank)),out=interval(f,60,stale);
    const instance=out.last.worldInstance,place='garden';
    const from=out.units[k].position,to=out.units.guardian.position;
    eq(out.shelters[instance].color,'green');
    assert(Hut.permits(out,place,from,to,'vision'));assert(!Hut.permits(out,place,to,from,'vision'));
    assert(Hut.permits(out,place,from,to,'creature',f.other));
    assert(!Hut.permits(out,place,to,from,'creature','guardian'));assert(!Hut.permits(out,place,from,to,'magic'));
    const lit=Hut.light(out,event(out,k,{instance,light:'dim'}));
    eq(lit.shelters[instance].light,'dim');assert.throws(()=>Hut.light(out,event(out,f.other,{instance,light:'dim'})));
    lit.units[k].position=to;eq(Hut.reconcile(lit).shelters,{});
    advance(out,28799);assert(!Hut.permits(out,place,from,to,'magic'));
    advance(out,1);eq(Hut.reconcile(out).shelters,{});
    records.push([k,rank,'field','slot']);
  }
  for(const k of seats){
    const f=dome(fixture(rule,k));f.q.mode='ritual';const s=interval(f,660,stale);
    eq(s.shelters[s.last.worldInstance].until,29460);eq(s.casters,f.state.casters);
    const g=dome(fixture(rule,k)),{state:x,engine,q,proof}=g;
    const accepted=engine.quote(x,q);x.units[g.other].largerThanMedium=true;
    eq(engine.quote(x,q),accepted);
    const failed=interval(g,60,stale);assert(failed.last.failed&&!failed.shelters);
    x.casters[k].components.items.pop();assert.throws(()=>engine.quote(x,{...q,mode:'ritual'}));
    proof.color='unlisted';assert.throws(()=>engine.quote(x,q));
  }
  return {id:rule.id,records,rituals:2,paidFailures:2,seconds:28800};
}
function run(){return [food(),hut()]}
module.exports={run,food,hut};
if(require.main===module)console.log(JSON.stringify(run()));
