// Simulate an upgrade at the start of a 0.9 duel in the disposable web profile.
// The ordinary quest offers new fights only. Resume archived fights through
// the real reader so the solo UI, costs and interruption checks remain useful.
const assert=require('node:assert/strict');
module.exports=async function resumeLegacyDuel(page){
  const fixture=await page.evaluate(()=>{
    const s=structuredClone(Bell.state);
    if(s.scene!=='choice'||s.approach==='yard')throw Error('Expected the gate choice.');
    s.version=2;
    delete s.approach;
    delete s.world;
    delete s.enemies;
    for(const a of Object.values(s.actors)){
      delete a.dead;
      delete a.potions;
    }
    const board=encounter();
    board.quest=true;
    WolfDuel.setup(board);
    const candidate=BellQuest.step(s,{kind:'fight',run:s.run,revision:s.revision,
      id:s.run+':'+s.revision,battle:WolfDuel.snapshot(board)});
    return BellSave.save(localStorage,BellSave.load(localStorage),candidate).state;
  });
  await page.reload();
  await page.waitForFunction(()=>document.getElementById('opening').hidden&&game.battle?.duel);
  assert.deepEqual(await page.evaluate(()=>Bell.state),fixture,'Legacy quest must resume before any upgrade write');
  console.log('Resumed legacy v2 duel',fixture.actors.hero.cls,'at revision',fixture.revision);
};
