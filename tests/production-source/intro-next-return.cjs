'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {Area:A,AreaPlay:P}=require('../../campaign/game-runtime.cjs');
const {compile,same}=require('../../campaign/room-survey.cjs');
const {review}=require('../../campaign/production-source/intro-next.cjs');
const {reviewReturn}=require('../../campaign/production-source/intro-next-return.cjs');
const {digest}=require('../../campaign/rules-expansion/record.cjs');
const {build}=require('./route-matrix.cjs');
function read(name){
  const p=path.resolve(__dirname,'../../private/campaigns/production-maps',name),st=fs.lstatSync(p);
  assert(st.isFile()&&st.uid===process.getuid()&&!(st.mode&0o077)&&st.nlink===1&&fs.realpathSync(p)===p);
  return fs.readFileSync(p,'utf8');
}
const encode=x=>JSON.parse(JSON.stringify(x));
function run(){
  const raw=read('intro.andnd'),geometry=read('survey/geometry.json'),log=read('survey/controls.json');
  assert.equal(digest(log),'1978051b3d721fbd799640752afa1ca35bf32a88cd6e8e09bb17011072c9974a');
  const ledger=JSON.parse(log).ledger;
  const a=A.read(raw),scene=compile(JSON.parse(geometry).plan,a),matrix=build();
  const reader=review(raw,geometry),engine=reviewReturn(raw,geometry);
  const count={trials:0,pair:0,threshold:0,wait:0,switch:0,seat:0,commands:0,restore:0,deny:0,unavailable:0};
  const step=(s,x)=>P.step(a,s,P.request(a,s,x)),deny=fn=>{assert.throws(fn);count.deny++};
  for(const [idx,path] of matrix.plans.entries()){
    const actor=idx?'ally':'hero',other=idx?'hero':'ally';
    let s=P.create(a,{play:String(2+idx).repeat(24),seed:[0,19][idx],rng:2});
    if(idx)s=step(s,{verb:'switch'});
    s=step(s,{verb:'group'});
    for(const edge of path.steps){
      const route=edge.id,go={verb:'go',id:route};
      const rec=ledger.find(r=>r.idx===idx&&r.position.place===edge.from&&r.req.side.route===route);
      assert(rec&&rec.position.actor===actor&&s.at[actor]===edge.from);
      const {at}=rec.position,side=rec.req.side;
      assert.deepEqual(scene.approach(rec.position,route,new Set(rec.choices),{review:true}),rec.req);
      const gate=edge.needs.find(k=>!s.known[actor].includes(k));
      if(gate){
        const req=matrix.events.find(t=>t.on==='check'&&t.at===edge.from&&t.fact===gate);
        const pending=step(s,{verb:'check',id:req.id});
        const partner=scene.neighbors(at)[0];
        if(partner)for(const locked of [s,pending,step(pending,{verb:'cancel'})]){
          const lockedStart=reader.begin(locked,{[actor]:at,[other]:partner});
          for(const mode of ['pair','threshold','wait'])deny(()=>engine.begin(lockedStart.state,lockedStart.head,{mode,route,policy:'default'}));
        }
        s=step(pending,{verb:'confirm'});
      }
      const expected=step(s,go);
      if(['exterior','landing'].includes(side.kind)){s=expected;continue}
      for(const pos of scene.neighbors(at)){
        count.trials++;
        const original=reader.begin(s,{[actor]:at,[other]:pos});
        function tryMode(start,mode,policy){
          return engine.begin(start.state,start.head,{mode,policy,route});
        }
        function validate(start,mode,policy,state){
          const lead=start.state.play.actor,otherId=lead==='hero'?'ally':'hero';
          const together=mode==='pair';
          const events=[];
          let game=start.state.play,loc=structuredClone(start.state.positions);
          const initial=state;
          deny(()=>engine.advance(state.cursor,state.receipt,{...state.next,policy:'unknown'}));
          while(state.next){
            const {cursor,receipt,next}=state;
            assert.equal(next.leader,lead);
            assert.equal(next.before,state.view.head);
            assert.equal(next.mode,mode);
            assert.equal(next.policy,policy);
            assert.equal(next.route,route);
            events.push(next.verb);
            if(['split','regroup'].includes(next.verb)){
              assert(!together);
              game=step(game,{verb:'group'});
            }else if(['visit','return'].includes(next.verb)){
              const out=next.verb==='visit';
              assert.deepEqual(loc,next.from);
              assert.equal(game.grouped,together);
              assert.deepEqual(loc[lead],out?side.at:side.landing);
              assert.deepEqual(next.to[lead],out?side.landing:side.at);
              if(!together)assert.deepEqual(loc[otherId],next.to[otherId]);
              game=step(game,go);
              assert.deepEqual(game.history.at(-1).audience,together?[lead,otherId]:[lead]);
              loc=next.to;
              if(!out){
                const cold=reviewReturn(raw,geometry);
                assert.deepEqual(cold.reopen(encode(cursor),receipt),state);
                deny(()=>cold.advance(cursor,receipt,{...next,to:next.from}));
                count.restore++;
              }
            }else{
              assert(['approach','home'].includes(next.verb));
              assert.deepEqual(loc,next.path[0]);
              const feet={hero:0,ally:0};
              for(const end of next.path.slice(1)){
                const moved=['hero','ally'].filter(k=>!same(end[k],loc[k]));
                assert.equal(moved.length,1);
                assert(!same(end.ally,end.hero));
                if(mode==='wait')assert.equal(moved[0],lead);
                assert(scene.neighbors(loc[moved[0]]).some(t=>same(t,end[moved[0]])));
                feet[moved[0]]+=scene.input.feet;
                loc=end;
              }
              assert.deepEqual(next.feet,feet);
            }
            state=engine.advance(cursor,receipt,next);
            assert.equal(next.after,state.view.head);
            assert.deepEqual(state.view.state.positions,loc);
            assert.deepEqual(state.view.state.play,game);
            deny(()=>engine.reopen(cursor,state.receipt));
            count.commands++;
          }
          assert.deepEqual(events.filter(v=>!['home','approach'].includes(v)),
            together?['visit','return']:['split','visit','return','regroup']);
          assert.deepEqual(state.view.state.positions,start.state.positions);
          assert.deepEqual(state.view.state.play.at,start.state.play.at);
          assert.equal(state.view.state.play.actor,lead);
          assert(state.view.state.play.grouped);
          deny(()=>engine.advance(state.cursor,state.receipt,initial.next));
          deny(()=>engine.reopen({...state.cursor,i:0},state.receipt));
          deny(()=>engine.reopen({...state.cursor,current:start.head},state.receipt));
        }
        for(const mode of ['pair','wait','threshold']){
          let attempt;
          try{attempt=tryMode(original,mode,'default')}catch{}
          if(attempt){
            validate(original,mode,'default',attempt);count[mode]++;continue;
          }
          if(mode!=='pair'||!scene.neighbors(side.landing).length){
            count.unavailable++;
            if(mode==='pair')deny(()=>tryMode(original,mode,'restore-seat'));
            continue;
          }
          let outward;
          try{outward=reader.prepare(original.state,original.head,route)}catch{}
          if(outward){
            validate(original,mode,'restore-seat',tryMode(original,mode,'restore-seat'));
            count.seat++;
          }else{
            assert.deepEqual(pos,side.at);
            deny(()=>tryMode(original,mode,'restore-seat'));
            const switched=reader.update(original.state,original.head,{verb:'switch'});
            assert.deepEqual(switched.state.positions,original.state.positions);
            assert.equal(switched.state.play.actor,other);
            const trial=tryMode(switched,mode,'default');
            assert.equal(trial.next.verb,'visit');
            deny(()=>engine.reopen({...trial.cursor,head:original.head},trial.receipt));
            validate(switched,mode,'default',trial);count.switch++;
          }
        }
        assert.deepEqual(original.state.play,s);
      }
      s=expected;
    }
  }
  assert.deepEqual([count.trials,count.pair,count.wait,count.threshold,count.seat,count.switch,count.unavailable],[90,66,75,88,2,2,37]);
  assert.equal(count.restore,233);
  console.log('PASS 90 pinned formations. Current reader and reverse permissions admit 66 paired, 75 early waits and 88 threshold waits. 37 unavailable defaults left refused.');
  console.log('PASS 2 explicit leader switches without physical swaps and 2 separately selected immediate inverse seats. No fallback on refusal.');
  console.log('PASS',count.commands,'individually acknowledged decisions,',count.restore,'cold return previews,',count.deny,'altered, out-of-order, concealed or stale controls rejected.');
  console.log('LIMIT disposable grouped reader only. Every candidate requires independent positions and approved policies. No missing geometry or physical crossing admitted.');
}
try{run()}catch(e){console.error('STOP',String(e.stack).match(/intro-next-return\.cjs:\d+:/g)?.join(' '));process.exitCode=1}
