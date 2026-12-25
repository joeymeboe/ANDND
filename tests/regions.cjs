'use strict';
const {compose}=require('../campaign/regions.cjs');
const {Area:A}=require('./area-lib.cjs');
const assert=require('node:assert/strict');
const template={format:1,campaign:'windward',area:'jetty',revision:1,title:'Jetty',entry:'port',rules:'5e-2014',
 clock:null,places:[{id:'port',name:'Jetty',text:'The sun is setting.'}],routes:[],
 people:[{id:'keeper',name:'Ada',at:'port',text:'The crane is idle.'}],items:[{id:'coin',name:'Copper',at:'port'}],
 facts:[{id:'pass',text:'The key is brass.',knows:['keeper']}],events:[{id:'speak',on:'talk',person:'keeper',fact:'pass'}]};
const a=A.pack({...template,encounter:{at:'port',label:'Visit',map:require('../campaign/square.json')}});
const b=A.pack({...template,area:'bank',title:'Bank',places:[{id:'port',name:'Bank',text:'The pontoon sways.'}],
 people:[{id:'keeper',name:'Mira',at:'port',text:'The pontoon is stable.'}],
 facts:[{id:'pass',text:'The token is silver.',knows:['keeper']}],
 events:template.events.concat({id:'done',on:'finish',at:'port',label:'Leave',text:'Safe passage.',needs:['pass']})});
const edge={from:['a','port'],to:['b','port'],label:'Board',back:'Disembark',needs:[['a','pass']]};
const spec={campaign:'windward',area:'river',title:'The river',entry:'a',revision:1,bridges:[edge]};
const raw=compose(spec,{a,b});assert.equal(raw,compose(spec,{b,a}));
const doc=A.read(raw);
assert.throws(()=>compose(spec,{a,b:a}));
for(const change of [{to:['a','pass']},{from:['a','missing']},{from:['c','port']},{needs:[['b','pass']]},{cost:5}])
 assert.throws(()=>compose({...spec,bridges:[{...edge,...change}]},{a,b}));
assert.throws(()=>compose({...spec,bridges:[edge,edge]},{a,b}));
if(process.argv.includes('--compiler-only')){
  console.log('Compiler checks only. Historical play, restore and rendering assertions are not covered.');
}else{
const {AreaPlay:P,AreaStore:S,disk}=require('./area-lib.cjs');
const d=disk(),v=S.open(d);
v.commit(S.add(v.data,S.fresh(doc)));
const slot=()=>S.open(d).current;
const cmd=(verb,id)=>{
 const w=S.open(d),m=P.request(doc,w.current.play,{verb,...(id?{id}:{})});
 const h=w.send(m);assert.deepEqual(h,S.open(d).send(m));
};
assert.throws(()=>cmd('go','link.1'));
cmd('group');cmd('take','a.coin');cmd('talk','a.keeper');cmd('go','link.1');
assert.equal(slot().play.at.ally,'b.port');
assert.equal(slot().play.owners['a.coin'],'hero');assert.equal(slot().play.owners['b.coin'],'b.port');
cmd('group');cmd('switch');assert.deepEqual(P.view(doc,slot().play).facts,[]);
cmd('go','link.1');cmd('go','link.1');cmd('talk','b.keeper');cmd('switch');
assert.deepEqual(P.view(doc,slot().play).facts,['The key is brass.']);
cmd('switch');
const w=S.open(d);w.send(P.request(doc,w.current.play,{verb:'report',fact:'b.pass'}));
cmd('switch');cmd('finish','b.done');cmd('confirm');assert.equal(slot().play.ending,'b.done');
assert.throws(()=>cmd('finish','b.done'));S.inspect(slot(),true);
console.log('PASS linked fixtures, stable compilation, personal reports, witnessed return, independent custody, party crossing, replay and one terminal event');
console.log('PASS duplicate, missing, internal, cyclic, invented cost and unregistered boundary refused');


}
