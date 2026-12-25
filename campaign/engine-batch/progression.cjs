'use strict';
// A history ceiling, a held provider or one successful subclass cannot fill a
// missing level. Reuse the two-seat examples instead of simulating growth again.
const assert=require('node:assert/strict');

function through(data,start){
  if(data.failure||data.route==='held'||!Number.isInteger(data.allyThrough))return 0;
  let n=start;
  for(const example of data.examples){
    if(example.level!==n||!data.levels.includes(n)||n>data.allyThrough)break;
    n++;
  }
  return n===start?0:n-1;
}

function progression(rows,target=5){
  assert([5,12,20].includes(target),'Choose a level target of 5, 12 or 20');
  const classes=rows.filter(r=>r.data.kind==='class'&&r.data.route!=='template');
  const groups=[],sources=[],checks=[];
  const summary={target,classes:0,completePreviews:0,availablePaths:0,pathsAtTarget:0,
    disabledPaths:0,sourceOnly:0,previewOnlyClasses:[],firstMissing:{}};
  for(const {id:key,data:base} of classes.filter(r=>!r.data.parent)){
    if(base.route==='held'){sources.push(key);continue}
    const parentDepth=through(base,1);
    const paths=[],disabled=[];
    for(const row of classes.filter(r=>r.data.parentKey===key)){
      const d=row.data;
      if(d.entry===null){sources.push(row.id);continue}
      if(d.route==='held'){disabled.push(d.id);continue}
      // Parent examples establish levels before the specialization is offered.
      const depth=parentDepth<d.entry-1?parentDepth:Math.max(d.entry-1,through(d,d.entry));
      paths.push({id:d.id,entry:d.entry,bothSeats:depth,readerRow:row.id});
    }
    const best=Math.max(0,...paths.map(p=>p.bothSeats));
    const depth=Math.min(parentDepth,...paths.map(p=>p.bothSeats));
    const firstMissing=depth<target?depth+1:null;
    if(firstMissing){
      const affected=paths.filter(p=>p.bothSeats<target);
      // One plan per parent and contiguous gap. The path list prevents
      // reassigning a finished subclass when only its siblings need work.
      const gaps=new Map();
      for(const p of affected){
        const from=p.bothSeats+1;
        if(!gaps.has(from))gaps.set(from,[]);
        gaps.get(from).push(p.id);
      }
      if(!gaps.size||paths.length&&parentDepth<Math.min(...paths.map(p=>p.bothSeats)))
        gaps.set(parentDepth+1,gaps.get(parentDepth+1)??[]);
      for(const [from,ids] of gaps){
        checks.push({id:key,from,through:target,paths:ids,firstStep:from===1?
          'Review the starting choices and class reader.':'Check the previous sheet and implement the first missing level.',
          cases:Array.from({length:target-from+1},(_,i)=>({level:from+i,previous:from+i-1,
            seats:['hero','ally'],award:'fixture',check:['advance','rebuild','reject repeated award']}))});
      }
      (summary.firstMissing[firstMissing]??=[]).push(base.id);
    }
    const previewOnly=base.handler==='mystic.preview';
    if(previewOnly)summary.previewOnlyClasses.push(base.id);
    groups.push({id:base.id,revision:base.revision,through:depth,best:paths.length?best:parentDepth,
      firstMissing,previewOnly,houseAwards:base.houseAwards,paths,disabled});
    summary.classes++;
    summary.availablePaths+=paths.length;
    summary.disabledPaths+=disabled.length;
    summary.pathsAtTarget+=paths.filter(p=>p.bothSeats>=target).length;
    if(firstMissing===null)summary.completePreviews++;
  }
  // Supplement paths can be held even when the parent itself has no reader.
  for(const row of classes)if(row.data.parent&&row.data.entry===null&&!sources.includes(row.id))sources.push(row.id);
  summary.sourceOnly=sources.length;
  return {scope:'Two-seat advancement previews. No proof of effects, campaign awards or phone play.',
    summary,groups,checks,sources};
}
module.exports={progression};
