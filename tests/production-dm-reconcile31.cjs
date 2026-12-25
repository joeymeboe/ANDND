// No device operations. Bind individual Android and browser observations to
// their real fixture identities. Never promote a candidate to the final release.
'use strict';
const a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const file=name=>fs.readFileSync(path.join(root,name),'utf8');
const read=name=>file('evidence/production/'+name+'.log');
const pins=require('./production-dm-releases.cjs'),pinned=require('./pinned-android-html.cjs');
const digest=bytes=>require('node:crypto').createHash('sha256').update(bytes).digest('hex');
const older='c7d18cf6dcc0fe1bd5bd7ddfec80ef9cb3d30e58d1b91b5f0bd64222adc363ff';
const focus='6561edb0d4a779cef9f777485732b6e48238f76b5b2eda7dd2f54c45e198fc4d';
const renderer='c3ad5df45f9e1fab49a9447ea386aef56cbb936bddb000cb19bea59feba592fe';
const dex='cf60ea85af6e6c4a2812606a6aea1036a64c4274194cdab2aa60b514736e3b8f';
const requireAll=(data,...terms)=>terms.forEach(v=>a(data.includes(v),'required marker '+v));
let negatives=0;
const deny=f=>{a.throws(f);negatives++};
function audit(name,html){
 const log=read(name);
 requireAll(log,'Game SHA-256 '+html,'DEX SHA-256 '+dex,'offline origin','same single pinned signer','exact ZIP allowlist');
 a.equal((log.match(/Game SHA-256/g)||[]).length,1);
 return log.match(/Signed APK SHA-256 ([0-9a-f]{64})/)[1];
}
const oldPackage=audit('31/upgrade-candidate31',older);
const focusPackage=audit('31/focus-candidate31',focus);
deny(()=>audit('31/upgrade-candidate31',focus));
deny(()=>audit('31/focus-candidate31',older));
const [apk30,html30]=pins['0.30'];
a.equal(audit('31/signed30',html30),apk30);
a.equal(digest(pinned('0.30')),html30);
requireAll(read('31/delivery30'),apk30,'VERIFIED');
function native(doc,ver,html){
 const found=Array.from(doc.matchAll(/Fixture (0\.\d+) APK ([0-9a-f]{64}) game HTML ([0-9a-f]{64})/g)).filter(r=>r[1]===ver);
 a.equal(found.length,1);
 a.equal(found[0][3],html);
 requireAll(doc,'offline API 35 emulator, disposable signer and installed byte match ANDND-'+ver+'.apk');
 return found[0][2];
}
const run=read('31/android31'),speech=read('26/spoken31'),reader=read('18/android-reader31');
a.notEqual(native(run,'0.30',html30),apk30);
a.notEqual(native(run,'0.31',older),oldPackage);
a.notEqual(native(speech,'0.31',focus),focusPackage);
a.equal(native(reader,'0.31',focus),native(speech,'0.31',focus));
deny(()=>native(run,'0.31',focus));deny(()=>native(speech,'0.31',older));
deny(()=>native(reader+reader,'0.31',focus));
requireAll(run,'airplane-mode','process restart read 1 slot hashes unchanged','process restart board 2 slot hashes unchanged',
 'process restart ask 4 slot hashes unchanged','no prior pairing retained','in-place replacement (30 to 31) succeeded',
 'matching draft and last acknowledged action after in-place upgrade, pairing blank','predicted story digest unchanged');
a.equal((run.match(/same single review with no words or operation retried/g)||[]).length,2);
requireAll(read('16/journal31'),older,'390x844 label taps, uninterrupted','340x740 object taps, stop, two aim restores',
 'market hero','spillway hero');
a.equal((read('16/journal31').match(/single grant, final reload, earlier slot unchanged, zero external requests/g)||[]).length,2);
requireAll(read('26/focus31'),focus,'Same pending decision, cost, HP, slots, positions and rolls','Cancel spent nothing','0 gaps');
requireAll(speech,'Move 5 ft','process restart board 4 slot hashes unchanged','coldVoice board cancel',
 'Leave 25 ft','cancelVoice board move','No roll or debit after cancellation');
requireAll(reader,'89 visible control activations with matching receipts','64 crossings, 10 process kills','4 independent control saves intact',
 'both pending checks','before and after direct reports');
requireAll(read('18/decisions31'),'89 acknowledged actions','64 directional arrivals','89 before and after checkpoints reopened',
 'zero remote recall until one explicit report');
const outcomes=read('18/android-outcomes31'),returns=read('18/android-returns31');
a.equal(native(outcomes,'0.31',focus),native(speech,'0.31',focus));
a.notEqual(native(returns,'0.31',renderer),native(outcomes,'0.31',focus));
deny(()=>native(returns,'0.31',focus));
const cases=Array.from(outcomes.matchAll(/PASS case (\d+) (\d+) reference commands, effects, positions, initiative outcome, spent resources, authorized knowledge, journal, ending and controls matched./g));
a.deepEqual(cases.map(r=>+r[1]),[1,2,3,4,5]);
a.equal(cases.reduce((n,r)=>n+Number(r[2]),0),131);
requireAll(run,'Debug APK pair signed by one disposable certificate.');
const fixtures=[speech,reader,outcomes,returns].map(q=>q.match(/Disposable SHA-256 ([0-9a-f]{64})/)?.[1]);
a(fixtures.every(s=>s && s===fixtures[0]));
requireAll(outcomes,'3 wins with one credit each, 1 retreat and 1 defeat without credit','Earlier saves unchanged');
const harness=file('tests/production-source/android-outcomes31.cjs');
requireAll(harness,"'seed','members'","a.deepEqual(b[k],expected.board[k],k)",
  "await stop();a.deepEqual(await hashes(),prior)",'a.deepEqual(final.play[k],expected.play[k])',"'actor','rolls'");
requireAll(returns,'three distinct reader resolutions',
  'two failed checks and no earned reward repeated','Last process log contains no fact text.',
  '"hidden":1009,"labels":2234,"journals":47,"viewports":54','Final 12-slot vault.');
const hashes=name=>read('30/'+name).match(/\b[a-f0-9]{64}\b/g);
const desktop=hashes('history31'),bridge=hashes('atomic31');
a.equal(desktop.length,2);a.notEqual(...desktop);a.deepEqual(desktop,bridge);
requireAll(read('30/atomic31'),'515 story receipts','encrypted restore, three incompatible inputs','generation 2','generation 3');
requireAll(read('10/training31'),'"decisions":39','"restores":18','"refused":126');
console.log('PASS identified three distinct 0.31 Android fixture documents, 0.30 baseline and unchanged release DEX. Rejected',negatives,'mismatched or duplicate observations.');
console.log('PASS before focus fix',older,'Two browser journeys, native story and combat, review and four-slot replacement.');
console.log('PASS after focus fix',focus,'Browser and Android movement cancellation. Same fixture verified 89 visible actions, 64 crossings and ten process stops.');
console.log('PASS five reference encounters on the second fixture. 131 commands with matching final seed and roll history. Three reader resolutions on the third fixture',renderer,'with 12 independent slots.');
console.log('PASS two desktop walk hashes match before and after JVM publication. This is separate from Android hardware and backup-picker verification.');
if(process.argv.includes('--release')){
 const [apk,html]=pins['0.31'];
 const doc=pinned('0.31');
 a.equal(audit('31/signed31',html),apk);
 a.notEqual(apk,oldPackage);a.notEqual(apk,focusPackage);
 requireAll(read('31/delivery31'),apk,'VERIFIED');
 a.notEqual(audit('31/returns-candidate31',renderer),apk);
 requireAll(read('31/patch31'),'PASS signed '+html,'focus-candidate31 '+focus,'returns-candidate31 '+renderer);
 const parts=['area','area-store','area-play','area-dm','dm-narrator','dm-link','dm-rules','dm-tactics','characters','square','tactics'];
 for(const n of parts)a(doc.includes(file('game/'+n+'.js').trim()));
 for(const n of ['dm-tactics','characters','square','tactics'])
   requireAll(read('10/final-hazards31'),n+' '+digest(file('game/'+n+'.js')),'102 refusals');
 const picker=read('32/picker31'),bound=read('18/bound31'),store=read('28/storage31');
 const integrated=native(picker,'0.31',html);
 a.notEqual(integrated,apk);
 const prior=negatives;
 for(const r of [picker,bound,store]){
   a.equal(native(r,'0.31',html),integrated);
   requireAll(r,'Disposable SHA-256 '+fixtures[0]);
   for(const other of [older,focus,renderer])deny(()=>native(r,'0.31',other));
 }
 requireAll(picker,'previous twelve-slot fixture unchanged','All 12 unrelated slots remained byte-equivalent after canonicalization');
 requireAll(bound,'161 story decisions, 82 protected transfer comparisons','10 Android cold reopens');
 requireAll(store,'ACTION_CREATE_DOCUMENT','format 3','ACTION_OPEN_DOCUMENT','alongside newer choice','Both unrelated slots unchanged',
   'over 2 MiB refused','Critical memory notification and cold restart retained all slots, selection and exact next action');
 requireAll(read('28/handoff31'),'two cold acknowledgement retries, 12 stale combinations refused','zero inherited or recovery draws');
 requireAll(read('31/recovery31'),html,'cold re-entry, unchanged wounds','320x568','two combats, four crossings','final reload, earlier slot unchanged, zero external requests');
 a.deepEqual(hashes('signed-history31'),[apk30,html30,apk,html,...desktop]);
 requireAll(read('30/signed-history31'),'515 receipts','three refused imports','one landing, cold reopen','Zero external requests');
 console.log('PASS final released APK',apk,'HTML',html,'includes eleven tested source inputs. Earlier observations keep their original identifiers.');
 console.log('PASS fourth native fixture',integrated,'matches final HTML. Twelve prior slots, 161 decisions, 82 comparisons, ten cold reopens, native backup restored separately. Rejected',negatives-prior,'stale fixture joins.');
 console.log('PASS signed HTML upgrade matched both 515-receipt desktop and JVM digests. Checked browser recovery, current assisted actions, twelve stale host cases and release delivery receipt.');
}
