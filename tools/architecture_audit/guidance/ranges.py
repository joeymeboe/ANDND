"""Proposed conflicting ranges only. No general tester or status reader removal."""
from pathlib import Path
def scope(edits,edit,note,reasons):
    def replace(path,n,old,new):
        line=Path(path).read_text().splitlines(keepends=True)[n-1]
        assert line.count(old)==1,(path,n,old)
        edit(path,n,n,line.replace(old,new))
    for path in list(edits):
        if path in ('ROADMAP.md','TODO.md'):del edits[path]
        elif all(a>b for a,b,_ in edits[path]) and not path.startswith('evidence/'):del edits[path]
    # History, not a withdrawal of a verified narrow milestone.
    replace('TODO.md',213,'After the earned escape and level choices, the same campaign continues into the Village of Barovia. One way, within the current three-site preview.','Historical result only. The one-way preview after ending and advancement did not verify lawful exit, return or shared capabilities. See [architecture review](design/production/architecture-audit.md).')
    replace('ROADMAP.md',337,'carries the surviving party and earned state into the Village through the verified ending.','tested post-ending transfer only. [Exit, return and action parity remain open](design/production/architecture-audit.md).')
    replace('campaign/content-packs/OPERATIONS.md',3,'Existing Death House saves and class awards stay with their original reader.','Preserve the identities, permissions, data and class awards of existing saves.')
    edit('campaign/content-packs/OPERATIONS.md',10,10,'Historical pilot coverage was limited to an open area and sample party. Its grant cannot authorize imports into the House or a separate gameplay runtime.\n')
    path='campaign/catalog66/README.md'
    replace(path,3,'The signed phone client includes every valid folder under `campaign/adventures/`.','A valid folder establishes data format only. Keep experimental folders outside playable releases.')
    path='design/production/world75.md'
    edit(path,13,13,'**Superseded interface.** '+reasons['travel']+' Preserve source history, recovery, private state boundaries and idempotent updates.\n')
    for n,brief in [(25,'Check every lawful crossing independently of ending and pending decisions. Preserve any real active interaction lock.'),(35,'Inventory every saved capability and verify a usable equivalent through the same action owner.'),(36,'Verify earned abilities, resources, conditions, equipment, awards and party state during both directions of travel.'),(45,'Check resume and stable run identity before and after every lawful crossing.')]:
        line=Path(path).read_text().splitlines(keepends=True)[n-1].split('|')
        line[2]=' '+brief+' '
        if n==35:line[3]=' Compare every capability, duration and spent resource through both directions and offline restore. '
        edit(path,n,n,'|'.join(line))
    edit(path,51,51,'## Root · historical completion of the limited transfer check\n')
    edit(path,53,53,'The released transfer was checked separately from delivery. Reuse only the recorded scope. Further work follows the [current architecture audit](architecture-audit.md).\n')
    path='design/production/campaign-loader66.md'
    edit(path,15,15,'**Superseded routing contract.** '+reasons['catalog']+' Retain folder and manifest validation, stable IDs and previous save formats as data.\n')
    replace(path,31,'to the expedition screen using existing rules','to the shared game interface and rules')
    path='design/production/expedition65.md'
    edit(path,13,17,'**Superseded execution contract.** The historical expedition had separate world, combat and client modules. Preserve the authored adventure, verified encounter facts, replay evidence and saved fields. The [current architecture audit](architecture-audit.md) covers ownership, offline play and migration.\n')
    path='design/production/campaign-runtime64.md'
    replace(path,16,'2 owns campaign/runtime64 and its trusted game adapter.','The prior desktop runtime is superseded as an integration target.')
    replace(path,17,'Temporary packaging is allowed.','Require the actual packaged game for acceptance.')
    replace(path,31,'Complete. Local ANDND campaign entry uses RoomOrbit, CombatTracker and visible touch choices.','The desktop test used an injected panel with RoomOrbit, CombatTracker and visible choices. Packaged gameplay remains unverified.')
    replace(path,32,'[Launcher guide](../../tools/campaign64/README.md).','This is a desktop-only result.')
    path='design/production/world73.md'
    for n in range(71,80):
        line=Path(path).read_text().splitlines(keepends=True)[n-1]
        if 'game/expedition65' in line:
            cells=line.split('|')
            cells[4]=' Original execution used the expedition reader. Check current gameplay against the shared rules and the [audit](architecture-audit.md). '
            cells[5]=' Historical selected-case evidence only. '
            edit(path,n,n,'|'.join(cells))
    path='game/BUILD.md'
    for n in (5,7,17,39,59):
        edit(path,n,n,'Historical demo reference removed from current build directions. Preserve its recorded data and migration requirements. See the [architecture review](../design/production/architecture-audit.md).\n' if n==5 else '')
    # Retire missing-feature assertions only, retaining spell costs, physical locks,
    # blocked ongoing decisions, team checks, activation grants and decoder coverage.
    for path,n in [('tests/world73-party.cjs',79),('tests/world73-pugilist.cjs',132),('tests/world75-journey.cjs',95)]:
        edit(path,n,n,'')
    edit('tests/world75-house.cjs',35,35,'')
    edit('tests/world75-house.cjs',49,49,"console.log('Defeat refused',defeat.revision);\n")
    # Test captures retain independent grant and download validation.
    edit('tests/overnight-packs-field.cjs',58,73,'')
    edit('tests/overnight-packs-field.cjs',75,75,"     console.log('Permit, download and unchanged client only',frozen);\n")
    edit('tests/expedition.sh',7,9,'')
    # No replacement gameplay. Explicit hold prevents a successful status after
    # losing an acceptance condition or release sink. Preserve all unrelated checks.
    edit('tests/world73-accept.cjs',62,62," const pass=false; // Scope retired. A selected suite cannot approve cross-campaign gameplay.\n")
    # Remove delivery edges, leave package verification and dry-run checks intact.
    edit('android/build.sh',68,68,'  --publish) echo "Publication held for architecture review" >&2; exit 1 ;;\n')
    edit('android/publish.py',76,80,"    raise SystemExit('Publication held for architecture review.')\n")
    edit('android/release.sh',16,29,'node game/build.cjs\n')
    edit('android/release.sh',31,39,'if [[ "$mode" == --publish ]]; then echo "Publication held for architecture review" >&2; exit 1; fi\nbash android/build.sh "$mode"\n')
    edit('draft/rebuild02/android/release.sh',22,22,'echo "Historical delivery retired" >&2; exit 1\n')
    for path,a,b in [('android/push.py',163,255),('draft/rebuild02/android/push.py',130,197)]:
        edit(path,a,b,'')
        n=258 if path=='android/push.py' else 200
        src=Path(path).read_text().splitlines()
        marker=next(i for i,line in enumerate(src,1) if i>n and 'args = parser.parse_args' in line)
        edit(path,marker+1,marker,"    if not args.dry_run:\n        raise SystemExit('Historical delivery retired.')\n")
        for i,line in enumerate(src,1):
            if i>marker and 'if not args.dry_run and not shutil.which' in line:
                last=next(j for j,l in enumerate(src,1) if j>i and 'subprocess.run([' in l)
                edit(path,i,last,'')
            if i>marker and 'deliver(peer, apk, expected)' in line:
                edit(path,i-1,i,'')
    # Resolve mixed lines while keeping safety, achievement and data contracts.
    edits['game/BUILD.md']=[]
    path='game/BUILD.md'
    replace(path,5,'`node game/build.cjs` builds the single HTML.','Those demo inputs no longer belong to the release. Consult the [architecture audit](../design/production/architecture-audit.md).')
    replace(path,7,'[Play](area-play.js) owns authoritative actions.','AreaPlay was a demo writer. Its control path is retired.')
    replace(path,17,'[Quest transitions](bell-quest.js), [save validation](bell-save.js) and [the controller](bell-ui.js) coordinate','The retired Bell Lane demo coordinated')
    replace(path,39,'[BellQuest](bell-quest.js) commits','The retired Bell Lane writer committed')
    replace(path,59,'A pre-0.10 fight opens [the wolf controller](wolf-duel.js).','A pre-0.10 save may contain an old wolf encounter. Preserve its data without restoring the demo.')
    path='design/production/world75.md'
    edits[path]=[(a,b,repl.replace('This is a one-way continuation, no charge or additional milestone for switching readers and no revival of a lost member.','The one-way handoff was a past implementation limit. Never duplicate an award, charge for a reader switch or revive a lost member.')) for a,b,repl in edits[path]]
    path='tests/world75-house.cjs'
    edits[path]=[(a,b,'assert.equal(departure(dm,engine,partial.get(213)),null); // Active award choice.\n' if a==35 else repl) for a,b,repl in edits[path]]
    # Retain all individual test outcomes. Remove only the inference of acceptance.
    path='tests/world73-accept.cjs'
    edits[path]=[]
    replace(path,64,'{pass,completeRun:!args.length,rows}',"{checksPassed:pass,allListedChecksRun:!args.length,rows}")
    # Keep eligibility and safety checks on callers, including private wrapper.
    # Do not change unrelated task status or data-only map approvals.
    path='design/production/world73.md'
    replace(path,122,'Use `node tests/world73-accept.cjs` for integrated release evidence or the `campaign` mode for a new standard pack.','The earlier suite checked selected features and a disposable pack. It cannot authorize a new release or prove parity.')
    edit('campaign/offline/release/unit.cjs',38,52,"  throw Error('Desktop selection held for architecture review');\n")
    edit('campaign/offline/release/README.md',38,45,'Host selection is on hold until the [architecture audit](../../../design/production/architecture-audit.md) verifies the exact candidate. Keep the ownership, idle, expected-selection and readiness checks. A running listener alone does not prove rule compatibility.\n')
    edit('campaign/offline/release/README.md',49,56,'If interrupted, compare the selected and running unit identities before another change. A rollback requires the same independent release proof, verified save compatibility and an idle window. Never restore an unapproved old executable to read a save.\n')
    replace('campaign/zero44.md',9,'The prepared unit points to `private/zerotier44/release54`. It takes effect when the unit is reloaded and the host restarted.','The previous example used release54. Verify the current selection independently and preserve its identity.')
    replace('campaign/zero44.md',10,'and check a disposable visit before switching the unit.','and verify the same candidate decision as Android before switching the unit. The prior disposable visit alone is insufficient.')
    replace('android/README.md',28,'Increment both Android versions and run','Only after the [architecture review](../design/production/architecture-audit.md) authorizes a release, increment both Android versions and run')
    replace('tests/review64.cjs',1,'Independent read-only acceptance of a saved browser run.','Read-only consistency check of a historical desktop trace. No package or visual approval.')
    edit('evidence/production/campaign-runtime64/receipt.md',27,31,'The earlier desktop launch used an injected game panel and an isolated save. Preserve its source and results for reference only.\n')
    edit('evidence/production/campaign-runtime64/operator/receipt.md',28,39,'The historical benchmark used two compiler passes, a desktop-only replay and an isolated launcher. Its commands have been retired from active examples. See the [current architecture audit](../../../../design/production/architecture-audit.md).\n')
    replace('evidence/production/campaign-runtime64/client/receipt.md',3,'Launch and driver instructions','Superseded desktop test context')
    # Do not leave a second direct invocation of an injected desktop client.
    edit('tests/client64.cjs',5,5,"const serve=()=>{throw Error('Injected desktop client retired')};\n")
