"""#74 1.3. Static data contracts only. No runtime imports, graph traversal,
fixture loaders, archives, save inputs, migrations or authorization decisions.

python3 -I -B tools/universal_effects/formats.py --check
An initial --record writes a new review packet. A changed source requires
review of affected contracts before a fresh baseline in a new revision.
"""
from collections import Counter
from hashlib import sha256
from pathlib import Path
import base64
import json
import re
import sys

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'evidence/production/universal-effects/r1/1.3'
# Fixed current implementation surfaces only. Symbols anchor the relevant
# declarations. A reference here is NOT executable provenance approval.
INPUTS = {
    'client': ('game/build.cjs', 'function documentFor'),
    'bridge': ('game/zero-link44.js', 'bridge.send('),
    'activity': ('android/src/io/joey/briarwick/MainActivity.java', 'getAssets().open("house-worker.js")'),
    'channel': ('android/src/io/joey/briarwick/ZeroLink.java', 'boolean send(String id'),
    'dispatch': ('campaign/session-zero44.cjs', 'expeditionPeer!==peer()', 'syncPeer!==peer()'),
    'transport': ('campaign/offline/transport.cjs', 'function answer(q)', "state:'checking'"),
    'rehearsal': ('campaign/character-build/mystic/ledger.cjs', 'const book=journal('),
    'session': ('campaign/session-desktop40.cjs', 'function inspect(play,record', 'function verifyEffects', 'function openCampaigns'),
    'record': ('campaign/rules-expansion/record.cjs', 'const fingerprint='),
    'link': ('game/dm-link.js', 'const digest='),
    'stamp': ('campaign/decision-stamp.cjs', 'module.exports='),
    'journal': ('campaign/session-journal40.cjs', 'CREATE TABLE plays', 'function verify(db)', 'function publish(id'),
    'preferences': ('campaign/session-rule-preferences.cjs', 'CREATE TABLE prefs', 'function verify(db)', 'rule-preferences.expected'),
    'rules': ('game/optional-rules.js', 'function normalize(selection)'),
    'copy': ('campaign/session-backup40.cjs', 'function inspect(file)', 'const receipt='),
    'effects': ('campaign/session-effects43.cjs', 'const basis=', 'function record(work', 'function restore(saved'),
    'house': ('campaign/dm-house43.cjs', 'const readerVersion=', 'function published(', 'function restore(', 'function options(', 'function computeOffers', 'function choose('),
    'events': ('campaign/dm-house-events43.cjs', 'function member(', 'function start(', 'function die('),
    'survey': ('campaign/dm-house-crossings43.cjs', 'let surveyVersion='),
    'awards': ('campaign/dm-house-awards43.cjs', 'function initial('),
    'timers': ('campaign/dm-house-lifecycle43.cjs', 'function elapsed(', 's.concentrations??='),
    'rest': ('campaign/session-rest43.cjs', 's.restChoices={'),
    'encounter': ('campaign/dm-house-incidents43.cjs', 'const f=s.fight='),
    'board': ('campaign/dm-house-board43.cjs', 'f.board=engine', "p.kind==='wrath-type'"),
    'tactics': ('game/tactics.js', 'b={tactical:true', 'pending=null'),
    'battle': ('campaign/dm-house-battle43.cjs', 'f.reaction={', 'f.strikeChoice={k,i'),
    'volley': ('campaign/session-volley.cjs', 'f.volley={actor:'),
    'roll': ('campaign/roll-public.cjs', 'function observe(', 'function present('),
    'build': ('campaign/offline/build-worker.cjs', 'function policy(', 'const target='),
    'bundle': ('campaign/offline/runtime/bundle.cjs', 'const offline=', 'const ledger=dm.verifiedEffects'),
    'runtime': ('campaign/offline/runtime/entry.cjs', 'function capture(', 'function prime(', 'function receipt('),
    'install': ('campaign/offline/pack/install.js', 'const indexPin=', 'async function load()', 'function publishAt('),
    'pack': ('campaign/offline/pack/format.cjs', 'const identity=', 'const journalGeneration=', 'function encode('),
    'manifest': ('campaign/offline/pack/read.cjs', 'const generation=', 'function validate(', 'function* verify('),
    'loading': ('campaign/offline/loading.js', 'async function verify(', 'async function publish('),
    'worker': ('campaign/offline/worker.js', 'const database=', 'function pinPrevious(', 'async function journal(', 'function select(', 'async function command('),
    'ui': ('game/session-ui.js', 'const rollKey=', 'function list()', 'function resumeArea(', 'function send(review)'),
    'local': ('game/house-offline.js', 'const owner=play'),
    'reports': ('game/house-reports.js', 'function held(', 'function before('),
    'common': ('campaign/offline/sync/common.cjs', 'const chunk=', 'function packet('),
    'sync': ('campaign/offline/sync/engine.cjs', 'const scope=', 'function inspect(', 'function apply(', 'function entry(', 'const row={q,actor,'),
    'phone': ('campaign/offline/sync/phone.cjs', 'function load(play', 'function commit(', 'function acknowledge(', 'function resolve(', 'function prepareReceipt('),
    'peer': ('campaign/offline/sync/desktop.cjs', 'function current(', 'function publish(', 'function handle(q)'),
    'side': ('campaign/offline/sync/sqlite.cjs', 'CREATE TABLE IF NOT EXISTS copies'),
    'reportRows': ('campaign/offline/sync/reports.cjs', 'function validate(', 'function confirmed('),
    'flight': ('campaign/offline/sync/snapshot-worker.js', 'function SnapshotOutbox(', 'async function stage(', 'function preserve(', 'async function snapshot(', 'async function receive('),
    'receiver': ('campaign/offline/sync/snapshots.cjs', 'CREATE TABLE IF NOT EXISTS parts', 'const {cp,rows,parent,skip,play}', 'function writeHistory(', 'function confirmed('),
    'recovery': ('game/legacy-recovery.js', 'function slot(', 'function legacy(', 'async function readBackup('),
    'marker': ('game/party73-sync.js', 'const prefix=', 'function observe('),
    'archive': ('campaign/party73-sync.cjs', 'function envelope(', 'function extendsHead(', 'function open(dir)'),
    'draft': ('game/creator-ui.js', 'const draftKey=', 'function snapshot()', 'function decode(raw)'),
    'buildDraft': ('game/party-ledger.js', 'function decode(raw)'),
    'look': ('game/hero-appearance.js', 'function describe(pick)', 'function read(play)'),
    'portrait': ('android/src/io/joey/briarwick/PortraitStore.java', 'portraits-v1', 'private byte[][] load('),
    'attempts': ('campaign/chatgpt-store47.cjs', 'function attempts()', 'function saveAttempts('),
    'boundary': ('campaign/chatgpt47.cjs', 'function ledger()', 'const row={op,play:session,review'),
    'usage': ('campaign/dm-usage.cjs', 'function validateLimits(', 'function load(fd,config)'),
    'log': ('game/game-log.js', 'function extract('),
    'memory': ('game/room-memory.js', 'async function commit('),
    'catalog': ('game/content-packs/compat.js', 'function verifyManifest(', 'function verifyIndex('),
    'catalogStore': ('game/content-packs/install.js', 'function durable(', 'function pointers()', 'function decodeRow('),
    'offers': ('campaign/content-packs/transfer.cjs', 'CREATE TABLE IF NOT EXISTS packs'),
    'retention': ('campaign/content-packs/retention.cjs', 'function valid(pin)', 'function binding('),
    'retainedCopy': ('campaign/content-packs/retention-backup.cjs', 'const archive='),
    'ownerCopy': ('campaign/content-packs/owner-backup.cjs', 'function inspect(', 'const result={v:1'),
    'fieldStatus': ('campaign/content-packs/host.cjs', "return {state:'unavailable'}"),
    'segment': ('campaign/spell-journal.cjs', 'const origin=', 'function submit('),
    'segmentRows': ('campaign/spell-replay.cjs', 'function begin(', 'function append('),
    # Public inert evidence. Do not follow links to private records or tools.
    'owners': ('evidence/production/architecture-audit/5.1/receipt.md', 'The shared session owns'),
    'trip': ('evidence/production/architecture-audit/5.3/receipt.md', 'revision 482'),
    'audit': ('evidence/production/architecture-audit/5.4/receipt.md', 'Detached legacy decisions', 'Cancelling retained'),
    'cases': ('evidence/production/architecture-audit/5.4/inventory/receipt.md', 'two preserved Mine fixture shapes', 'lost run ID', 'Divergent valid heads', 'historical scene checksum'),
    'inventory': ('evidence/production/universal-effects/r1/1.1/inputs.json', '"campaign/offline/worker.js"'),
    'routes': ('evidence/production/universal-effects/r1/1.1/routes.json', '"recoveryOnly"', '"hosted-resume"'),
    'assembly': ('evidence/production/universal-effects/r1/coordination/assembly.json', '"excludedRecipes"', '"snapshot"'),
}

H = r'[0-9a-f]{64}'


def require(ok, message):
    if not ok:
        raise ValueError(message)


def read(path):
    require(path.resolve(strict=True) == path and path.is_file() and path.stat().st_nlink == 1,
            'Unsafe source path ' + path.name)
    return path.read_bytes()


def digest(raw):
    return sha256(raw).hexdigest()


def sources():
    raw, pins = {}, {}
    paths = json.loads(read(ROOT / INPUTS['inventory'][0]))
    assembly = json.loads(read(ROOT / INPUTS['assembly'][0]))
    routes = json.loads(read(ROOT / INPUTS['routes'][0]))
    require(routes['staticOnly'] and routes['snapshot'] == assembly['snapshot']['baseline'],
            'Different opening snapshots')
    blocked = set(assembly['excludedRecipes']) | set(routes['roots']['provenanceOnly'])
    for name, (path, *anchors) in INPUTS.items():
        receipt = path.startswith('evidence/')
        require(receipt or (path in paths and path not in blocked), 'Unclassified or excluded ' + name)
        data = read(ROOT / path)
        require(receipt or digest(data) == paths[path], 'Different source from 1.1 ' + name)
        s = raw[name] = data.decode('utf-8')
        lines = []
        for anchor in anchors:
            n = s.find(anchor)
            require(n >= 0, f'Review {name} at {anchor}')
            lines.append(1 + s.count('\n', 0, n))
        kind = 'recovery-only' if path in routes['roots']['recoveryOnly'] else 'static-source'
        pins[name] = dict(path=path, sha256=digest(data), lines=sorted(set(lines)),
                          kind='public-receipt' if receipt else kind)
    return raw, pins


def values(raw):
    def one(key, regex):
        found = re.findall(regex, raw[key])
        require(len(found) == 1, 'Review pin ' + key + ' ' + regex)
        return found[0]

    def pin(key, name):
        return one(key, name + r"[:=]'(" + H + r")'")

    ident = {k: pin('pack', k) for k in ('rules', 'revision', 'catalog', 'worldRevision', 'journalGeneration')}
    ident.update(generation=pin('manifest', 'generation'), index=pin('install', 'indexPin'),
                 baseIndex=one('install', r"===\'(" + H + r")\'"), engine=one('pack', r"engine:'([^']+)'"),
                 reader=int(one('pack', r'reader:(\d+)')), schema=int(one('pack', r'schema:(\d+)')),
                 survey=int(one('survey', r'let surveyVersion=(\d+)')),
                 bytes=int(one('manifest', r'const size=(\d+)')), chunk=int(one('pack', r'const chunkSize=(\d+)')),
                 prefixBytes=int(one('manifest', r'const total=prior\?(\d+):size')))
    ident['cachePolicy'] = {k: pin('build', k) for k in ('target', 'previous', 'v2')}
    ident['chunks'] = (ident['bytes'] + ident['chunk'] - 1) // ident['chunk']
    parts = base64.b64decode(one('install', r"const pins=atob\('([a-z0-9A-Z+/=]+)'\)"), validate=True)
    require(len(parts) == ident['chunks'] * 32, 'Chunk table size')
    ident['chunkTableSha256'] = digest(parts)
    require(ident['reader'] == int(one('house', r'const readerVersion=(\d+)')) == 41 and
            (ident['engine'], ident['survey'], ident['schema']) == ('andnd.house.41', 6, 1) and
            (ident['bytes'], ident['prefixBytes'], ident['chunk']) == (14562916, 12424456, 32768) and
            ident['journalGeneration'] != ident['generation'], 'Review generation boundary')
    return ident


def inventory():
    records = []

    def group(family, role):
        def add(id_, generation, inputs, location, fields, identity, witness, refuse, joins=''):
            # Required fields are for this node. A '?' suffix marks a context-dependent
            # field, never permission to discard it. Nested data is preserved intact.
            names = fields.split()
            records.append(dict(id=id_, family=family, role=role, generation=generation,
                                sources=inputs.split(), location=location,
                                required=[n for n in names if not n.endswith('?')],
                                conditional=[n[:-1] for n in names if n.endswith('?')],
                                identity=identity.split(), witness=witness, refuse=refuse, joins=joins.split()))
        return add

    session = group('session', 'commit-evidence')
    session('journal', 'SQLite user_version 1', 'journal session owners',
            'sessions.sqlite3 / plays', 'id revision body seal', 'id revision seal',
            'Play ID is 32 lower hex. Original lossless JSON body, strict schema, integrity and foreign key checks, contiguous receipts and matching terminal digest.',
            'Absent row, malformed data, broken sequence or seal, detached companion preferences when expected.', 'receipt snapshot')
    session('receipt', 'andnd.session.1', 'journal receiver peer',
            'sessions.sqlite3 / receipts', 'id revision operation digest', 'id revision operation',
            'Revision zero has empty operation. Later operations are unique 32 hex per play. Link JSON [domain,id,revision,operation,digest,previousSeal] starting empty. Final digest covers the snapshot bytes. Intermediate snapshot uploads can instead bind [snapshot-v1,play,revision,head,row.after].',
            'Never interpret an intermediate receipt as a stored full snapshot or infer an exact command from a digest alone.')
    session('rules-db', 'SQLite user_version 1', 'preferences rules stamp',
            'rule-preferences.sqlite3 / prefs, rule-preferences.expected', 'id revision body seal', 'id revision seal',
            'Independent optional rules revision, normalized v1 body {v,values}, matching marker and verified receipts. Absence of both files needs independent original preference evidence.',
            'Marker and database disagree, missing active settings, unknown keys, changed defaults or unbound party.', 'rules-receipt')
    session('rules-receipt', 'andnd.optional-rules.1', 'preferences receiver',
            'rule-preferences.sqlite3 / receipts', 'id revision operation digest', 'id revision operation',
            'Same sequence and link rule as gameplay using the preference domain. Body digest is of normalized selection without revision.',
            'Missing preference step, game seal substituted, or interpreting preference changes as game turns.')
    session('snapshot', 'active reader 41 / creator 2', 'session sync house effects',
            'journal.body or checkpoint.snapshot', 'play adapter head state draft effects initialRules?', 'play adapter head',
            'Adapter equals pinned revision and state.revision. Draft equals original partyBuild, creationRules match starting carry and racialFeat. Party metadata and ledger claims agree for both roles. Initial rules if present are normalized.',
            'Unknown adapter, detached build, actor swap, revised claims or preferences from another play.', 'state ledger')
    session('state', 'house.1.reader.41', 'house events survey trip',
            'snapshot.state', 'revision play', 'revision play.play play.revision',
            'State revision is an edition hash. Numeric play.revision equals history length. Head binds edition, predecessor, command, whole payload excluding history and ordered effect rows. Check every intermediate link and terminal state independently.',
            'A matching terminal count or seed alone cannot prove history, ownership or outcomes.', 'play')
    session('play', 'shared reader 41', 'events house encounter awards',
            'snapshot.state.play',
            'play seed partyBuild actor sheets members revision history grouped pending ending withdrawn fight clock dice crossings doors support enabled completed owners world npc cleared counts awards delays resolution spirits cancelled pursuit started studied initiative creationRules campaign? journey? following? parked? restChoices? concentrations? buffs? inspirations? senses? aid? trip?',
            'play actor seed revision',
            'Preserve all actual payload fields including nested extension state. Start with exact two-role draft and unsigned 32-bit seed. Check dice cursor and resolved results, time, actor, active encounter, clocks, rewards, progress and each location. Presence of campaign=mine is a separate start, not a House crossing.',
            'Do not fill missing decisions, position, resource or story state from a visible view. No fresh seed, defaults or inferred arrival.',
            'history member awards pending clocks encounter journey')
    session('member', 'creator 2 / hero and ally', 'events session timers',
            'play.members[role] and play.sheets[role]',
            'place status known visited seen cells steps position facing last prepared discoveries attempts facts lines equipment light bound rested inspired exhaustion immune strain drain injured',
            'role play sheet.id',
            'Join each member to the same sheet and creator draft. Preserve granted sources, advances, level, HP, inventory counts and equipment custody, money, cards, slots, uses, class pools, debt, injuries, waits, inspiration and personal observations independently.',
            'Missing sheet, switched seat, mismatched equipment, debt reset or another witness supplied as own memory.')
    session('history', 'reader 41, survey 1–6', 'house survey events sync',
            'play.history[ordinal]', 'id advance? routine? spatial? carry? quickRitual? extendedBuffs? houseLevels? triplePsi? tripleMoxie? survey? worldRevision? stance? rosterCon? rosterTargets? economy58? returnTogether?',
            'play ordinal priorHead id',
            'ID binds an issued choice to its preceding head. Preserve absence and order of each marker. Survey transitions 2 through 6 increase, spatial is absent, 1 or 2. World revision binds crossing content. Also prove actor, rule revision and outcomes from trusted evidence.',
            'An unmarked survey, spatial or policy decision may be ambiguous. Never choose a resolver by digest, infer hidden targets or replay a superseded branch.')
    session('journey', 'reader 41 world extension', 'house pack manifest trip',
            'play.journey when present', 'revision geography? state? outcome? done? used? flags? stock? water? restInterval? rosters?',
            'play campaign revision geography',
            'Retain journey origin and exact world revision, geography when applicable, encounter roster, consequence time and both locations. Preserve independent entry and crossing as distinct origins.',
            'House prefix alone cannot validate expanded geography, party placement or a different campaign start.')
    session('ledger', 'andnd.effects format 1', 'effects record session sync',
            'snapshot.effects', 'format play edition rules revision chain events actors', 'play edition rules revision chain',
            'Seed fingerprint covers domain and ordered basis {format,play,edition,rules}. Chain folds previous chain, revision, head and event slice, including decisions with empty slices. Both actors start level 1 with null pending. Claims must match sheet advances.',
            'Require independent per-head causes and authorized event rows. Stored chain or event list alone cannot confer grants.', 'event awards')
    session('event', 'effect event 1', 'effects record',
            'snapshot.effects.events[]', 'id revision kind cause target audience line level? data?', 'play revision id cause target',
            'ID binds seed, revision, head, kind, cause and target. Unique audience of at most two sorted roles. No audience requires null line. Preserve scoped data and level exactly. Once, repeat and award events have distinct duplicate rules.',
            'Repeated once, reordered claim, extra witness, hidden disclosure, changed detail or missing outcome.')
    session('awards', 'reader 41 and ledger 1', 'awards effects session',
            'play.awards and snapshot.effects.actors[role]', 'level pending', 'play role cause level',
            'Join awards.stage and members[role].level/queue to personal ledger pending null or {cause,level}. Earn before claim or explicit decline. A claim alone increments earned level and carries the exact advance.',
            'An unclaimed entitlement cannot disappear on cancellation, transfer to the companion or be charged again.')

    choice = group('continuation', 'embedded-in-state')
    choice('pending', 'reader 41 staged choice', 'house session sync audit',
           'play.pending when non-null', 'op key mode verb label roller?', 'play actor priorHead pendingChoice stamp ruleRevision',
           'The staged action omits the offered ID. The accepted history binds it. The current head makes a fresh confirm or cancel choice. Recover the precise actor, any delegate, original price, legal targets, and whether spending already occurred. Preserve routine decisions without an invented prompt.',
           'Missing approval, stale quote, wrong actor or unexplained debit. Never silently confirm a preview or roll for a second time.', 'history roll-marker')
    choice('encounter', 'reader 41 room, field or measured board', 'encounter battle board',
           'play.fight when non-null', 'id slot lead place party hp present origins returnable board? field? order? round? index? reaction? strikeChoice? volley? effects?',
           'play id slot place party actor',
           'Preserve exact participant subset, map registration and positions, waiting actors, visibility, initiative order, turn budget, paid uses, reservations, conditions, outcomes, exit and time. Preserve every variant-specific field.',
           'Ambiguous initiative, assumed map or owner, earlier damage/fees without a receipt, missing reaction source or partial return.', 'board response targets')
    choice('board', 'tactical state in reader 41', 'tactics board session',
           'fight.board', 'tactical map mapVersion units order round active sequence initialSeed seed rolls log aim pending continuation result castId recoveryHours',
           'play map mapVersion round sequence active pending.actorId',
           'Bind map and exact units, positions, HP, equipment, resources, caster, concentration and action costs to recorded commands, roll stream, pending kind and payload. Keep continuation and aim. A reacting owner can differ from active. Tie ordering and paid follow-up selection need separate evidence.',
           'Never spend again on an already paid type selection. Decline, target, interrupt and follow-up are distinct operations. Missing branch payload blocks conversion.')
    choice('response', 'room reaction or strike', 'battle encounter',
           'fight.reaction or fight.strikeChoice', 'k i roll? attacks? hits? n? spell? after? loss? cold? protect? weapon? kind? action? total? rider? precision?',
           'play revision fight.slot k i',
           'Preserve variant, source and interrupted action, attacker, target, prior roll and modifiers, attack and hit indices, defenses, retained damage and exact remaining options. Required variant payload must be proved by the issuing decision.',
           'Cannot infer a rolled result from HP delta, use an active actor in place of the reactor, or turn a paid continuation into a fresh attack.')
    choice('targets', 'volley', 'volley house', 'fight.volley', 'actor spell slot targets', 'play actor spell slot',
           'Keep ordered selections including repeated legal targets. Check the next allowed choice, cost status and confirming command separately.',
           'Incomplete selection, changed eligibility or missing confirmation cannot authorize spending.')
    choice('rest', 'reader 41 recovery selection', 'rest house', 'play.restChoices',
           'first place at turn step kind? rest? ranks?', 'play place at first turn',
           'Keep rest kind, actor, place, recovery stage, prior ranks and elapsed clock, including a paid recovery still waiting for input.',
           'Unknown interruption, resource state or stage. Never silently start or finish a rest.')
    choice('clocks', 'reader 41 ongoing effects', 'timers events house board',
           'play and party/unit effect records', 'clock dice delays buffs? concentrations? inspirations? senses? aid?',
           'play source caster target cause instance',
           'Retain real effect records, ownership and target arrays, granted origin, elapsed clock, expiry or permanent status, HP pools, spell/rank and remaining rounds plus fractional seconds. Check focus, paired costs, pending removal, deck references, waiting actors and delayed consequences at transition.',
           'Missing source or clock origin, missing cancellation evidence, mixed time units or unknown duration. A missing expiry is not a zero duration.')
    choice('roll-marker', 'roll.pending.1', 'ui runtime roll sync phone',
           'andnd.roll.pending.1.<play>', 'operation', 'play operation revision actor stamp',
           '32 hex operation hint. Match the last confirmed choice, previous head, rule revision, exact input hash and recorded outcome. Preserve deterministic seed, dice cursor and resolved evidence even when no presentation sidecar exists.',
           'A marker, log or seen hash cannot reconstruct a missing result. No reroll or second debit.')

    local = group('phone', 'durable-local')
    local('checkpoint', 'sync v2', 'sync common phone stamp link rules',
          'envelope.data.local, base, conflict or downloaded checkpoint', 'v reader rules generation play revision snapshot prefs digest',
          'play reader rules generation revision prefs.revision digest',
          'Reader is the adapter hash. Use the journal generation for the current full pack. Hash ordered core fields excluding digest. Require valid snapshot, prefs v1 with revision and normalized values. At rule revision zero match initial rules. Stamp uses play, game revision, head and a separate nonzero rules revision.',
          'Unknown generation, missing data extension, incompatible reader or rules, digest mismatch or mismatched origin.', 'snapshot rules-db')
    local('envelope', 'house.saves.2, IndexedDB 1', 'worker phone common',
          'andnd.house.saves.2 / plays / play and [play,1]', 'data seal', 'play data.play seal',
          'Seal is SHA-256 over exact JSON of data. Two identical durable copies or exactly one usable survivor, then independent checkpoint validation. Compare both old bytes in one strict transaction. Dirty, projected and unreached steps are outside the durable head.',
          'Two divergent valid heads, neither usable, write race or no heads with any surviving history. Do not silently use previous or initialize a replacement.', 'outbox preservation')
    local('outbox', 'house.saves.2', 'phone worker flight reportRows',
          'envelope.data', 'play local base queue offset part seen reports backups conflict confirmed? synced? incompatible? keepLocal? lastBackup?',
          'play base.digest confirmed.tail.after local.digest',
          'Preserve every ordered confirmed prefix, unsent suffix, partial downloads, upload offsets, seen keys, obligations, receipt frontier, conflicting checkpoint and archived branches. Null base is possible at creation. Acknowledgement consumes only the exact durable prefix and preserves newer accepted operations.',
          'Broken base link, missing suffix, conflict, wrong or newer receipt, offset without a transfer, or using synced as proof.', 'checkpoint row seen partial branches report')
    local('row', 'sync v2 operation', 'sync phone peer receiver',
          'queue[], confirmed[], uploaded rows[]', 'q actor base after revision ruleRevision', 'q.play q.operation base after actor revision ruleRevision',
          'Base is null only for creation. Join by ordered checkpoint digests, initiating actor and operation. New starts at game revision 0. Choose increments game only. Rules increments rule revision only. Derive the lawful actor before each decision independently.',
          'A snapshot row label or digest is insufficient witness for actor, command flags or intermediate outcome. A mismatch holds the entire dependent suffix.', 'new choose rules-change')
    for name, fields, witness in (
        ('new', 'draft seed optionalRules? campaign?', '32-bit issued seed, creator 2 build and immutable starting selections. No existing parent. Optional explicit campaign must be mine. Preserve creation identity even though journal revision zero uses an empty operation.'),
        ('choose', 'stamp choice advance? routine?', 'The direct choice or approved routine ID must be uniquely issued under the prior stamp. Advance exists exactly on a claim. Preserve explicit routine flag including zero.'),
        ('rules', 'stamp values revision', 'Revision is the expected prior preference revision. Preserve normalized changes and decision stamp. No change through a pending, paused or fighting boundary.'),
    ):
        local('rules-change' if name == 'rules' else name, 'sync v2 ' + name, 'sync worker phone',
              'row.q where op=' + name, 'op play width operation ' + fields, 'play operation actor priorHead',
              'Width 320 or 390. ' + witness, 'Unissued intent, stale stamp, changed input or duplicate operation with unequal bytes.')
    local('seen', 'house.saves.2 idempotency', 'phone worker runtime',
          'data.seen[]', 'operation key', 'play operation key',
          'The key is the digest of the original input, potentially before a seed was added. Creation may derive operation from the random play bookmark. Bind the actual operation and issued row first.',
          'Missing original input, actor mismatch or a different use of the same operation. A retry never creates another event.')
    local('partial', 'sync v2 download', 'phone common peer',
          'data.part when non-null', 'page transfer total text', 'play page transfer total',
          'Keep the exact verified contiguous base64 prefix and page size. The separate data.offset belongs to the first outgoing row. Verify all bytes, canonical encoding, checkpoint and ancestry before adoption.',
          'Partial, mixed transfer or incompatible pages cannot replace a local head.')
    local('branches', 'house.saves.2 conflict preservation', 'phone flight worker',
          'data.backups[]', 'local remote common queue seen', 'play local.digest remote.digest common.digest',
          'Retain both histories, common ancestor or null, unsent work and operation keys. A live downloaded extension that would replace an active view requires branch choice. Local selection is not overwrite authority.',
          'Missing branch, unverified remote digest, auto-merge or uncertain choice. Retain outer reports, flight and snapshots separately.')
    local('preservation', 'rotating and immutable keys', 'worker flight',
          'plays / [play,2], [play,before-144], [play,before-shared-world-1], [play,before-save-engine-v2]',
          'play key value', 'play key',
          'Previous is the prior intact envelope at last write, not necessarily a different game revision. Immutable keys keep exact originals. Save-engine marker may be raw, {v:2,ref} to an identical immutable original or {v:2,created:true} for a fresh slot.',
          'Missing target, reference cycle, changed pinned bytes or interpreting a creation marker as a backup.', 'rescue')
    local('report', 'house.saves.2 obligations', 'reportRows reports',
          'data.reports[]', 'op set? indexDigest? installed? installedHash? staged? stagedHash? play? actor? stamp? operation? review?',
          'play op payloadDigest',
          'content-receipt needs set and indexDigest. update-receipt needs installed/hash plus staged/hash together when present. dm-status and dm-cancel require play, actor, stamp, operation and review. Only a matching terminal response clears its obligation.',
          'No question, provider payload or permission to retry spending. Staged and installed are distinct.')

    peer = group('sync', 'transport-evidence')
    for kind, extra, evidence in (
            ('get', 'have', 'Have digest or null, transfer pin or null. Continue only a matching partial checkpoint. Check campaign, seed, draft, initial rules, history prefix and preferences before taking an inactive clean extension.'),
            ('put', 'operation total data partHash', 'One exact ordered row encoded as canonical base64 JSON. A returned checkpoint is a competing history, never an acknowledgement.'),
            ('batch', 'count total data partHash', '2–16 ordered rows in one page. Confirm only the matching nonempty returned prefix, verifying each operation and encoded row separately.'),
            ('snapshot', 'codec total data partHash', 'Use 40960-character pages and json or gzip. Bind immutable queue proof to full checkpoint or an attested prefix delta.'),
            ('rescue', 'codec total data partHash', 'Use 40960-character pages and json or gzip. Archival only, never a confirmed gameplay backup.')):
        peer('wire-'+kind, 'sync v2 '+kind, 'common peer phone flight receiver bridge channel dispatch transport routes',
             'op=sync, kind='+kind, 'op v play kind page reader rules generation offset transfer '+extra,
             'peer play reader rules generation kind transfer offset',
             'Same enrollment, scope and aligned offsets. Page multiple of four between 1024 and 40960, encoded body at most 64 MiB. Validate part and complete transfer digests where present. '+evidence,
             'Wrong scope, missing predecessor, interleaved transfers, unverified checkpoint or conflict. Keep pending bytes and both copies.')
    peer('sidecar', 'SQLite user_version 2', 'side peer', 'offline-v2.sqlite3 / copies',
         'id slot body seal', 'id slot',
         'Current slots 0 and 1 agree when both valid. Slot 2 is previous only. Seal binds ID, slot and exact body separated by vertical bars. Upload key per play holds {page,transfer,text} or serialized null.',
         'Missing or divergent valid current slots, copied seal or orphaned page. Keep old and new rows separate.', 'intent')
    peer('intent', 'sync v2 precommit', 'peer side', 'receipt/<play>/<operation>',
         'state play operation transfer after revision ruleRevision op published', 'play operation transfer',
         'Prepared before publication. Require corresponding game or rules database receipt with matching operation and published digest. Creation maps operation to empty journal operation.',
         'Intent alone proves no commit. Do not repeat a possibly committed operation.', 'receipt rules-receipt')
    peer('ack', 'sync v2 single or batch member', 'phone peer',
         'ack or batch.receipts[]', 'state play operation transfer after revision ruleRevision',
         'play operation transfer after revision ruleRevision',
         'Exact ordered queued row, verified peer commit and parent. Batch additionally binds its own play and transfer. Keep newer suffix on atomic local acknowledgement.',
         'Stale reply, consumed or reordered prefix, missing durable head or no matching commit.', 'intent row')
    peer('rescue', 'rescue-146 v1', 'flight receiver worker', '[play,rescue-146] and decoded rescue body',
         'v play records', 'play transfer',
         'Exactly four original values in primary, mirror, previous, before-144 order. Strings or null, at least one string. Preserve even damaged seals. Only an exact rescued receipt writes the rescued-146 transfer marker.',
         'Never treat an opaque rescue as a verified snapshot or infer a missing sibling.')
    peer('flight-inline', 'snapshot-1 inline', 'flight', '[play,snapshot-1] inline',
         'kind codec transfer offset text after? revision? ruleRevision? parent? count? proof?', 'play kind transfer offset',
         'Preserve exact base64 bytes, verified contiguous offset, and complete snapshot metadata when kind=snapshot. Rescue carries no game frontier.',
         'A partial text or missing queue proof cannot establish backup or authority.', 'snapshot-body rescue')
    peer('flight-paged', 'snapshot-1 paged', 'flight worker', '[play,snapshot-1] cursor',
         'kind codec transfer offset total after? revision? ruleRevision? parent? count? proof?', 'play kind transfer offset',
         'Immutable page records {data,partHash} at [play,snapshot-page,transfer,offset]. For snapshots require after, both revisions, parent, count and proof. Preserve full-146 request and rescued-146 separately. Remove only in matching transaction.',
         'Torn cursor, extra or missing bytes, mismatched page digest, stale prefix or wrong transfer. Never truncate the durable journal to match.', 'snapshot-body rescue')
    peer('snapshot-body', 'snapshot v1', 'receiver flight',
         'decoded snapshot transfer', 'v play cp parent rows skip', 'play parent cp.digest',
         'Parent is last confirmed after, else base digest or null. Skip zero means full history. A delta needs exact prior digest and prefix length equal to prior revision. Attest the full same-origin history, unique operation chain, known prior or already committed prefix, both revisions, decisions and complete terminal state.',
         'Missing prefix warrants a full transfer only, no inferred ancestry. A recognized commit prefix must still prove original actor, payload and outcomes for conversion.', 'checkpoint row')
    peer('backed', 'snapshot v1 receipt', 'receiver flight', 'commits.receipt and backed response',
         'state play transfer parent after revision ruleRevision count proof', 'play transfer parent after proof',
         'Bind count and digest of exact sent queue prefix to both revisions and endpoint. Revalidate desktop current head and retained body. Match current local branch and proof before durable prefix removal together with flight cleanup.',
         'More, full, held, missing, rescued, conflict or a stored response for another head cannot clear unpaid or unsent work.', 'snapshot-body remote-copy')
    for name, columns, identity, witness in (
            ('parts', 'play kind transfer offset data partHash', 'play kind offset', 'One active transfer per play and kind, contiguous pages scoped to the exact transfer.'),
            ('rescues', 'play transfer codec body', 'play transfer', 'Preserve complete opaque bytes and their transfer hash independently from game heads.'),
            ('commits', 'play transfer receipt', 'play transfer', 'Stored response still requires proof against current play and retained sealed checkpoint.'),
            ('health', 'play phase reason position total updated', 'play', 'Operational status only, without content or mutation authority.')):
        peer('remote-'+name, 'snapshot v1', 'receiver', 'snapshots.sqlite3 / '+name,
             columns, identity, witness, 'Partial transfer, stale status or unrelated record cannot establish game state or durable completion.')
    peer('remote-copy', 'snapshot v1 retained head', 'receiver', 'snapshots.sqlite3 / backups',
         'play head body seal', 'play head',
         'Head here is the checkpoint digest. Body is the complete checkpoint and seal hashes its exact JSON. Match the current or retained predecessor, game journal and preference receipts.',
         'Do not substitute the inner state head or use a copy to roll back a newer committed play.', 'checkpoint')
    backup = group('desktop-backup', 'independent-copy')
    for version in (1, 2):
        backup('copy-'+str(version), 'receipt format '+str(version), 'copy journal preferences',
               'snapshot.sqlite3 and receipt.json', 'format label plays bytes sha256'+(' preferences' if version == 2 else ''),
               'label sha256',
               'Exact receipt bytes including newline, independent schema and receipt-chain validation. '+(
                   'No marker or preference file. Require proof that no committed rule revisions are omitted.' if version == 1 else
                   'Require preferences.sqlite3, matching rule-preferences.expected marker and preferences {bytes,sha256}. Verify both databases at one coherent boundary.'),
               'Mismatched counts, source bytes, missing preferences, existing destination or absent sync/party lineage. A session backup alone omits outboxes and transfer sidecars.',
               'journal'+(' rules-db' if version == 2 else ''))

    content = group('content', 'data-only')
    for generation, count, size in (('base', 69, 12424456), ('full', 70, 14562916)):
        content('pack-'+generation, 'schema 1, reader 41, '+generation, 'pack manifest install',
                'andnd.house.packs.2 / packs / [generation,verified]',
                'bytes manifest manifest.schema manifest.engine manifest.reader manifest.revision manifest.rules manifest.catalog manifest.generation manifest.size manifest.chunkSize manifest.files',
                'generation revision rules catalog index',
                f'Bind exact {size} bytes and {count} contiguous newline records, ordered unique {{key,offset,size,sha256}}, signed index, catalog and 65 ordered room digests. '+(
                    'Journal generation is the digest of this base. No world extension.' if count == 69 else
                    'Full digest plus exact journal prefix and final world catalog revision. Require both pins for an expanded journey.'),
                'Mixed generation, missing table, wrong order or incomplete coverage. Pack identity cannot select code or issue permissions.')
    content('pack-progress', 'house.packs.2 IndexedDB 1', 'install pack',
            '[generation,progress] and [generation,part,offset]', 'offset stamp', 'generation offset stamp',
            'Strict cursor compare. Recheck each immutable binary part against its 32768-byte slot and pinned digest, final part exact. Wire chunk fields generation, total, offset, data, sha256.',
            'Do not activate incomplete transfers, unsigned chunks or a cursor lacking exact parts.', 'pack-full')
    content('catalog-ticket', 'content format 1', 'catalog offers',
            'manifest and externally approved catalog ticket', 'format publisher namespace id source revision campaigns client host dependencies limits files',
            'publisher namespace id revision campaign set indexDigest',
            'Verify approval, requirements, ordered files, hashes, capability and policy pins. Index {format,campaign,set,entries} binds id, kind, name, source, page, levels, revision, bytes, sha256. Definition bodies are inert.',
            'Unrecognized operation or origin, mixed versions, unapproved or revoked set, missing grant or receipt. No pack may select a handler.')
    content('catalog-cache', 'content.v1 / installs.1', 'catalogStore catalog',
            'andnd.content.v1, .stage, .<set>.<indexDigest> and andnd.content.installs.1 / verified / sets',
            'active previous pending', 'campaign set indexDigest',
            'Each pointer null or {set,indexDigest,campaign}. Each row {index,data,checksum,complete} needs independent index, canonical base64, checksum and all object hashes. Installed store {state,rows,version,checksum} commits under version check and binds sorted row keys. Partial local staging remains separate.',
            'The metadata checksum does not cover the payload. An earlier cached set never changes an existing play’s bindings.', 'catalog-ticket')
    content('offers', 'catalog v1', 'offers ownerCopy', 'offers.sqlite',
            'packs revisions current permits receipts previous?', 'peer id idx',
            'Track exact bundle, policy, withdrawn flag, revision hashes, active and previous set, independent permission data, receipts keyed by peer, set ID and index digest.',
            'Missing enrollment evidence, changed approval or invented peer receipt cannot authorize use.', 'catalog-ticket')
    content('content-binding', 'retained binding v1', 'retention ownerCopy fieldStatus',
            'content-play-v1 session.snapshot.content', 'v campaign set reader', 'campaign set reader pilot.owner',
            'Keep exact set, independent source policy and rule identity plus original owner proof. Require journal and pilot owner bound to peer installation of this index. Current field host reports unavailable.',
            'Hold unbound and detached field history. Never reopen through another reader, infer ownership or adopt a new default.', 'offers journal')
    content('content-archive', 'retention archive v1', 'retainedCopy retention',
            'data archive and its receipt', 'v journal bundles', 'journal digest',
            'Join ordered play/revision/snapshot hashes, active and prior defaults, draft and backup pins. Receipt {digest,pins,sets,objects,manifests} binds all retained sets.',
            'Incomplete referenced set, stale journal, detached draft or changed archive.', 'content-binding')
    content('field-backup', 'owner receipt v1', 'ownerCopy fieldStatus',
            'field backup including offers, journal and refs', 'v digests refs plays active previous sets objects manifests pins receipts legacy recovered',
            'digests refs pins',
            'Independently retain exact inputs, default history, permits, peers, legacy count and recovered-view proof. Gameplay for this host is unavailable.',
            'A valid file copy does not establish playable recovery. Hold any unresolved source, permit or pilot binding.', 'content-binding')

    hints = group('client', 'reference-only')
    hints('bookmarks', 'campaign.bookmarks.1 and house.local.2', 'client ui local worker activity',
          'andnd.campaign.bookmarks.1 and andnd.house.local.2.<play>', 'play', 'play',
          'Ordered unique list of 32 hex play IDs. The per-play owner value 1 reserves the local writer. Cross-check durable keys even if a bookmark was lost.',
          'No new play or remote takeover from an absent bookmark, pending local fault or missing mirror.')
    hints('aim', 'aim.1', 'ui', 'andnd.aim.1.<play>', 'actor stamp from ids', 'play actor stamp',
          'Between one and twelve ordered point IDs in a current group. Origin aim, action, compare or journal. Projection only.',
          'A stale selection cannot confirm an offer, authorize a target or change actor.')
    hints('ask', 'ask.47 and house.reports.2', 'reports ui reportRows',
          'andnd.ask.47.<play> and andnd.house.reports.2.<play>', 'actor stamp operation review',
          'play actor stamp operation review',
          'Review handle only. Separate report record {checked,cancel} retains checked operation or null and exact cancellation handles. Keep ownership through interruption.',
          'Never infer a provider reply, authorization, spend or gameplay effect from status or retry markers.')
    hints('log', 'game-log.1', 'log effects house', 'andnd.game-log.1 / rows', 'play revision index row',
          'play revision index',
          'Projected strings with line or title and optional outcomes. Match the underlying verified event audience and position.',
          'Partial logs cannot restore hidden facts, prove payment or substitute for the ledger.')
    hints('memory', 'room-memory.41.1', 'memory house', 'andnd.room-memory.41.1 / history',
          'revision actor rules parent book slot image', 'play stamp actor rules floor',
          'Hashed owner, witnessed head, exact parent, actor/floor index and immutable tile references. Preserve separation of witnesses and current visibility.',
          'Stale geometry, wrong seat, missing index or unobserved area confers no visibility, travel or interaction rights.')
    for version in (1, 2):
        hints('draft-'+str(version), 'creator draft '+str(version), 'draft client',
              'andnd.campaign.creator.draft.'+str(version), 'body digest body.edition body.who body.hero body.ally body.models? body.optionalRules?',
              'edition who digest',
              'Canonical body digest. Both seat records have value, method, methods, unfinished, corrections, invalidNotes, funds and tab. Bind each build to its edition. Preserve editing state independently from final party.',
              'Neither edition is a campaign checkpoint. Earlier edition or detached expedition draft cannot assign earned levels or replace the saved party.')
    hints('build-draft', 'build.bell.1', 'buildDraft client', 'andnd.player.build.bell.1',
          'body digest body.config body.draft body.pack', 'config.id config.revision digest',
          'Canonical body hash and exact draft/pack/config binding. Draft reference only, even if character data validates.',
          'No attached campaign, history or award proof. Hold import into active progress.')
    for version, extra in ((1, ''), (2, ' item?'), (3, ' items hidden')):
        hints('appearance-'+str(version), 'appearance.1 pick v'+str(version), 'look',
              'andnd.appearance.1.<play> / hero or ally / {base,pick}',
              'v style build face skin hair hairColor cloth'+extra, 'play seat',
              'Keep both base and exact pick, including simple preset strings and automatic selection. Distinguish optional single item from slotted preferences. Preserve both seats atomically.',
              'Never infer equipment, inventory or entitlement from cosmetic settings. Unsupported style mappings need review before conversion.')
    hints('portrait', 'portraits-v1', 'portrait', 'application-private native portrait pair',
          'bindingDigest heroLength allyLength heroChecksumAndBytes? allyChecksumAndBytes?', 'draftOrPlay digest seat',
          'Draft d1/d2 or p plus play, exact binding and two ordered lengths. Nonempty thumbnails have individual checksums. Preserve locally only.',
          'No private image belongs in any backup transfer or witness report.')
    cache = group('cache', 'acceleration-only')
    for version in ('previous', 'v2', 'current'):
        cache('cache-'+version, 'loading.1 / '+version, 'build loading runtime bundle worker',
              'andnd.house.loading.1 / points / play or [play,previous]',
              'build text mac state links'+('' if version == 'previous' else ' ledger dice'),
              'build generation play revision head',
              'Record contains build, text, mac. Signed text embeds [schema,build,generation,play,point]. Point contains state and revision+1 ordered links [head,survey,rows,feedback?]. '+(
                  'First-generation point lacks ledger and dice. No combat, pending, roll recovery or event sidecars.' if version == 'previous'
                  else 'Require ledger and dice. Check all causal links and sidecars.')+' Previous and v2 issuers are conditional on exactly the target build in cachePolicy. Current build must be independently witnessed.',
              'Do not trust an unsigned build tag, reuse across pack boundaries, use the cache as authority, transfer its device key or load any former reader.')

    detached = group('detached', 'preserve-only')
    for id_, prefix, version in (('mine-1', 'andnd.expedition65', 1),
                                 ('adventure-1', 'andnd.adventure.1.<pack>', 1),
                                 ('adventure-2', 'andnd.adventure.1.<pack>', 2)):
        detached(id_, 'world.version '+str(version), 'recovery marker archive cases',
                 prefix+'.run.1.<run>[.previous]',
                 'world looks digest world.revision world.version world.commands world.party world.seed world.expected'+
                 (' world.pack world.house75?' if id_ != 'mine-1' else ''),
                 'storage run branch digest',
                 'Exact serialized envelope and digest over world and looks. Two seats, commands and seed. '+(
                     'Mine revision mine-2014-v1 with no pack.' if id_ == 'mine-1' else 'Pack must match namespace.')+
                 ' Each current and previous branch is independent. Preserve even malformed bytes.',
                 'Missing original sheets, unproved start choices, missing awards or detached commands. Neither an expected hash nor possession of the file proves playable lineage.')
    detached('original-link', 'house75 version 1', 'recovery phone cases',
             'adventure.world.house75', 'version play revision head digest stamp ending', 'storage pack run play head digest stamp',
             'Require the exact eligible pack, run derived from original play, unchanged local slot and verified original full checkpoint. Match completion, actor context and stamp without conflict. Explicit confirmation may reopen only that original.',
             'No adoption of later detached commands. A partial, missing or stale link cannot establish equivalent progress.', 'checkpoint')
    detached('archive-marker', 'backup.73 marker', 'marker recovery cases',
             'andnd.backup.73.<storage>.<run>', 'state digest', 'storage run digest',
             'p, s or c followed by colon and envelope digest. Only an exact pending slot can be acknowledged. Marker alone may identify the run for owner-directed export.',
             'No run or surviving marker means no lookup by peer alone. A marker does not grant resume.')
    detached('archive-page', 'expedition-backup v1', 'archive marker recovery',
             'peer-specific immutable current and previous copies', 'v storage run sha offset branch? total? chunk?',
             'peer storage run branch sha',
             'Owner, storage and run bind the file. Read additionally requires exact current/previous branch and fixed total. Upload uses total and chunk. 21 KiB decoded pages, 16 MiB cap. Verify full raw hash independently of inner digest and version. Append requires an unchanged command prefix and immutable origin.',
             'Missing owner, version, branch, changed head, incomplete or different copy is not permission to merge. Readback is export only.')
    isolated = group('separate-ledger', 'outside-play')
    isolated('rehearsal', 'disposable resource fixture format 2', 'record rehearsal',
             'isolated resource proof', 'format basis revision entries seats', 'basis revision head',
             'Basis binds revision, roster and offers. Ordered command/result pairs include actor, request and expected revision. Independent checkpoint head covers the exact text.',
             'A rehearsal balance or quote cannot stand in for a character grant or save.')
    for name in ('spell-journal', 'spell-session'):
        isolated(name, name+'/1', 'segment segmentRows', 'isolated host journal snapshot only',
                 'origin operations record record.schema record.edition record.events record.state', 'play rules edition origin revision',
                 'Origin binds domain, play, rules, library edition and trusted initial state. Schema 1. One distinct operation per event in order. Each event retains command, ordered rolls {sides,value} and resolved intent when prepared.',
                 'No automatic attachment to a party journal. Missing original authority, payment, resolution, roll sequence, state or edition blocks any mapping.')
    for v in (1, 2):
        isolated('attempts-'+str(v), 'attempt ledger v'+str(v), 'attempts boundary',
                 'desktop attempt metadata', 'version host rows'+(' previous' if v == 2 else ''), 'host op play review',
                 'Rows retain distinct operation, play and review hashes and status. '+(
                     'Single head without previous link.' if v == 1 else
                     'Head has 1–128 rows. Prior pages of 128 rows bind the same host and prior digest through a null root.'),
                 'Lost response, stale host, unresolved dispatch or missing page cannot justify a resend or recreate an answer.')
    isolated('usage', 'usage ledger with separate limits', 'usage', 'desktop reservation metadata',
             'session operation input output status inputTokens outputTokens', 'session operation',
             'Keep distinct operation digests, original limits, reserved amounts and recorded counts. An unresolved pending row is terminal in order with zero recorded counts.',
             'No new allowance, automatic retry or gameplay authority from an absent or interrupted record.')
    return records


# Individual recovery dispositions. Examples are inert observations or named
# schema boundaries. A family ID never stands for an inspected player record.
def gaps():
    rows = []

    def hold(key, witness, subjects, reason, missing):
        rows.append(dict(id=key, sources=witness.split(), formats=subjects.split(),
                         reason=reason, requires=missing, disposition='preserve-and-hold'))

    hold('unmapped-edition', 'session audit inventory', 'snapshot checkpoint',
         'Historical adapters cannot be made executable by their saved version.',
         'Verified origin, definition mapping, unchanged command and effect evidence on the sole current implementation.')
    hold('ambiguous-history', 'house survey sync audit', 'history journey clocks',
         'Unmarked survey, spatial, world, stance, roster, target, action economy and return variants may not be distinguishable by command ID.',
         'Per-decision facts, affected actor, intended labels and results with original version boundaries. No probing alternate implementations.')
    hold('missing-actor-proof', 'receiver peer sync', 'row snapshot-body backed',
         'The snapshot receiver does not independently compare row.actor for every step. A final valid checkpoint does not attribute every debit.',
         'Verify each original actor, command, cost and continuation against its actual pre-state, including skipped prefixes.')
    hold('missing-intermediate-outcome', 'receiver journal effects events', 'receipt event roll-marker',
         'An intermediate snapshot-v1 digest is not an archived payload. The seed, advancing dice cursor and decision hashes do not supply all witnessed die faces.',
         'Independent step and outcome witnesses, with exact draw order and effect audiences, before claiming historical equivalence.')
    hold('pre-seed-operation', 'worker phone', 'new seen',
         'An original new input can omit the generated seed while its queued row includes it.',
         'Keep original key, exact issued row and origin independently. Never regenerate a paid request or seed to fit a hash.')
    hold('unsettled-intent', 'side peer receiver phone', 'intent ack backed',
         'Lost reply may leave a prepared receipt or a committed row. Exact request identity alone does not tell them apart.',
         'Both durable revision chains, verified peer copy and matching operation proof before trimming a queue.')
    hold('no-surviving-head', 'worker flight cases', 'envelope rescue',
         'Neither live copy verifies but a previous, rescue, flight or pin remains.',
         'Preserve all bytes. An explicit compatible recovery decision is needed, no empty replacement.')
    hold('two-heads', 'worker cases', 'envelope branches',
         'Two valid local copies disagree, or an active view has a different remote extension.',
         'Keep both and identify verified common state before any owner-directed selection. No highest-revision default.')
    hold('rules-detached', 'copy preferences', 'copy-1 copy-2 rules-db',
         'A separate rules history can be omitted or from a different boundary.',
         'A common cut with initial and subsequent preference revisions and matching play. Also preserve all unbundled sync stores.')
    hold('cache-issuer', 'build loading runtime', 'cache-previous cache-v2 cache-current',
         'Issuer policy is build-dependent. No current admitted worker build or device signature was obtained here.',
         'A separately approved current issuer and same signed generation. Otherwise derive only from proven current journal data.')
    hold('world-without-pack', 'pack manifest house', 'pack-base pack-full journey',
         'The compatible journal prefix cannot distinguish the bytes required by every later crossing.',
         'Bind the full world identity and exact previous data generation for every affected state.')
    hold('field-unbound', 'ownerCopy fieldStatus retention cases', 'field-backup content-binding',
         'A retained field journal lacking content has no proven rule owner.',
         'Approved original data, default history, entitlement and peer proof. A current field handler is unavailable.')
    hold('field-pilot', 'ownerCopy fieldStatus retention', 'content-binding offers',
         'Even a matching pin does not prove pilot ownership or a supported field continuation.',
         'Exact peer, set/index receipt, independent permit and proven current semantics including restore.')
    hold('isolated-cast', 'assembly segment segmentRows', 'spell-journal spell-session',
         'An isolated cast has a separate origin. Excluded spell rewrites prevent deriving production funding equivalence.',
         'An independent rules decision and payment, custody, queued action, clock, roll and result witnesses bound to the actual party.')
    # The public review enumerates two originals but does not distinguish
    # their names, order, storage IDs or private payloads.
    for label in ('a', 'b'):
        hold('mine-no-sheet-'+label, 'cases recovery', 'mine-1',
             'Anonymous preserved Mine fixture '+label+' lacks original sheets.',
             'Both verified seat builds and matching source history. Label is only a public counting slot.')
    hold('mine-sheet-only', 'cases recovery', 'mine-1',
         'Sheet-bearing synthetic variants still lack authenticated starting choices or replay evidence.',
         'Exact original creation, grants and ordered decisions, including all paid and unfinished steps.')
    for ident in ('adventure-1', 'adventure-2'):
        hold('detached-'+ident, 'cases recovery', ident,
             'Matching pack and world version cannot bind standalone commands to the original party.',
             'A certified source-to-party chain and event mapping. Preserve current and previous independently.')
    hold('link-stale', 'cases recovery phone', 'original-link',
         'An otherwise valid reference can name a stale or different original.',
         'Unchanged source slot, derived run, original verified ending, matching stamp/head/receipt and explicit choice.')
    hold('link-suffix', 'cases recovery', 'original-link adventure-1 adventure-2',
         'Reopening the exact original does not import the detached suffix.',
         'Authenticated decisions, costs and effects for the suffix itself.')
    hold('marker-only', 'cases recovery marker', 'archive-marker',
         'A marker can identify a missing local run, not its progress.',
         'Independently verified owner, key and branch for export only.')
    hold('run-lost', 'cases archive audit', 'archive-page',
         'No run ID or surviving marker. Peer alone does not identify a file.',
         'Recover an independently attributable run and branch. No broad peer search.')
    hold('bad-envelope', 'cases recovery', 'mine-1 adventure-1 adventure-2',
         'Malformed, unsupported or wrong-branch copies may still exist.',
         'Preserve raw current and previous originals separately, no silent substitution.')
    for label in ('scene-checksum', 'area', 'board', 'draft', 'vault-a', 'vault-b'):
        hold('historical-'+label, 'cases', '',
             'Detached historical '+label+' has no publicly proved complete shared history.',
             'An approved inert schema, custody link and actor/effect history. No vault, runner or historical file was opened.')
    return rows


def encoded(value):
    return (json.dumps(value, indent=2, sort_keys=True, ensure_ascii=False) + '\n').encode()


def review(raw, pins, records, holds):
    by_id = {r['id']: r for r in records}
    require(len(records) == len(by_id), 'Duplicate format')
    require(len(holds) == len({h['id'] for h in holds}), 'Duplicate hold')
    for r in records:
        fields = r['required'] + r['conditional']
        require(r['identity'] and r['generation'] and r['required'] and r['refuse'] and r['witness']
                and len(fields) == len(set(fields)), 'Incomplete ' + r['id'])
        require(set(r['joins']) <= by_id.keys(), 'Unbound format ' + r['id'])
    for h in holds:
        require(h['requires'] and h['reason'] and set(h['formats']) <= by_id.keys(), 'Orphan hold ' + h['id'])
        require(h['formats'] or h['id'].startswith('historical-'), 'Missing affected format')
    used = {s for r in records+holds for s in r['sources']}
    require(used == pins.keys(), 'Review evidence links ' + str(sorted(used ^ pins.keys())))
    # Join the reviewed static paths only. A source identity is not a proof
    # that a transformed worker, package or host runs that implementation.
    routes = json.loads(raw['routes'])
    by_path = {p['path']: key for key, p in pins.items()}
    recovery = sorted(p['path'] for p in pins.values() if p['kind'] == 'recovery-only')
    require(sorted(routes['roots']['recoveryOnly']) == recovery and len(recovery) == 5,
            'Changed recovery-only scope')
    journey = {}
    for k in ('local-input', 'resume', 'hosted-resume', 'write', 'sync'):
        steps = routes['journeys'][k]['steps']
        journey[k] = [by_path[step['file']] for step in steps]
        for step in steps:
            lines = raw[by_path[step['file']]].splitlines()
            require(step['anchor'] in lines[step['line']-1], 'Review route ' + k + ' ' + step['file'])
    comparisons = []
    # Compare actual column declarations and closed field lists, not the
    # presence of an unrelated occurrence of the same word in the file.
    def match(id_, fields, optional=False):
        kind = 'conditional' if optional else 'required'
        require(fields == by_id[id_][kind], 'Field drift ' + id_ + ' ' + kind)
        comparisons.append(id_+'.'+kind)

    for source, table, id_ in (
        ('journal', 'plays', 'journal'), ('journal', 'receipts', 'receipt'),
        ('preferences', 'prefs', 'rules-db'), ('preferences', 'receipts', 'rules-receipt'),
        ('side', 'copies', 'sidecar'), ('receiver', 'parts', 'remote-parts'),
        ('receiver', 'health', 'remote-health'), ('receiver', 'rescues', 'remote-rescues'),
        ('receiver', 'commits', 'remote-commits'), ('receiver', 'backups', 'remote-copy')):
        body = re.findall(r'CREATE TABLE (?:IF NOT EXISTS )?'+table+r'\s*\((.*?)\) STRICT', raw[source], re.S)
        require(len(body) == 1, 'SQL table changed ' + table)
        match(id_, re.findall(r'\b([a-zA-Z]+) (?:TEXT|INTEGER)\b', body[0]))
    for source, prefix, id_ in [
        ('sync', 'keys(s,', 'snapshot'), ('receiver', 'keys(data,', 'rescue'),
        ('receiver', 'keys(body,', 'snapshot-body'), ('peer', 'keys(row,', 'row')]:
        groups = re.findall(re.escape(prefix) + r'\[([^]]+)\](?:,\[([^]]+)\])?\)', raw[source])
        require(groups, 'Missing field list ' + source)
        for main, extra in groups:
            declared = re.findall(r"'(\w+)'", main)
            # A key allowlist checks membership. The row hash uses producer order.
            if id_ == 'row':
                require(sorted(declared) == sorted(by_id[id_]['required']), 'Mismatch in row membership')
                comparisons.append('row.allowed')
            else:
                match(id_, declared)
            if extra:
                match(id_, re.findall(r"'(\w+)'", extra), True)
    emitted = re.findall(r'const row=\{(q,actor,[^}]+)\}', raw['sync'])
    require(len(emitted) == 1, 'Changed row writer')
    match('row', [field.split(':')[0] for field in emitted[0].split(',')])
    # Associate all actor/effect, content, queue and preservation checks with
    # the independent evidence axes required by 1.6 and 7.1–7.4.
    axes = {
        'identity': 'journal snapshot state checkpoint member rules-db',
        'balances': 'member awards ledger event clocks',
        'time': 'clocks rest encounter board',
        'random': 'play history response board roll-marker spell-session',
        'effects': 'ledger event awards clocks pending response targets',
        'witness': 'event member memory log',
        'content': 'pack-base pack-full pack-progress catalog-cache content-binding journey',
        'queue': 'outbox row seen partial sidecar intent ack flight-inline flight-paged backed report',
        'recovery': 'preservation rescue remote-copy branches copy-1 copy-2 original-link archive-page',
    }
    require(all(set(ids.split()) <= by_id.keys() for ids in axes.values()), 'Incomplete R5 evidence')
    return dict(routeAnchors=journey, fieldComparisons=comparisons, recoveryOnly=recovery,
                axes={k: v.split() for k, v in axes.items()})


def packet():
    raw, pins = sources()
    ident = values(raw)
    rows = inventory()
    holds = gaps()
    checks = review(raw, pins, rows, holds)
    assembly = json.loads(raw['assembly'])
    header = dict(task='1.3', version=1, snapshot=assembly['snapshot']['baseline'], staticOnly=True,
                  approved=False, authority='data inventory for review only')
    catalog = dict(**header, generations=ident, formats=rows, ambiguities=holds,
                   policy={
                       'required': 'Field names or nested data paths for the stated record. Identity can also name external witnesses. Require each conditional field whenever applicable. Preserve every actual field. This inventory is not a parser or a drop list.',
                       'unknown': 'Preserve original and last verified data. Hold the affected conversion and promotion pending independent proof. No execution, reset, retarget, merge or silent replacement.',
                       'binding': 'Prove source and data generations, immutable origin, both revision chains, ordered commands, actual issuer and pre/post outcome for each paid stage. Unaccepted inputs never select executable code.',
                       'integrity': 'SHA-256 identifiers refer to the original byte encoding. Ordered JSON, canonical JSON, binary and base64 text hashes are not interchangeable. A hash is not provenance.',
                       'recoveryOnly': 'Five source paths in checks have no reviewed desktop membership. Preserve data descriptions only.',
                       'detached': 'Public case labels are schema or evidence references, never keys into private data. Two anonymous Mine originals and two native vault generations have no disclosed record IDs.',
                   })
    checks.update(header)
    checks['counts'] = dict(formats=len(rows), holds=len(holds), roles=dict(Counter(r['role'] for r in rows)),
                            inputs=dict(Counter(p['kind'] for p in pins.values())),
                            anchors=sum(map(len, checks['routeAnchors'].values())),
                            declarations=len(checks['fieldComparisons']))
    checks['excludedRecipeCount'] = len(assembly['excludedRecipes'])
    files = {'formats.json': encoded(catalog), 'checks.json': encoded(checks)}
    files['pins.json'] = encoded(dict(**header, sources=pins,
                                     tool={'path': 'tools/universal_effects/formats.py',
                                           'sha256': digest(read(Path(__file__).resolve()))},
                                     outputs={k: digest(v) for k, v in files.items()}))
    return files, checks['counts']


def main(args):
    require(args in ([], ['--record'], ['--check']), 'Use --record once, or --check.')
    require(OUT.resolve(strict=True) == OUT and OUT.is_dir(), 'Invalid evidence directory')
    result, counts = packet()
    if args == ['--record']:
        require(all(not (OUT / name).exists() for name in result), 'Do not overwrite a prior review')
        for name, data in result.items():
            with (OUT / name).open('xb') as stream:
                stream.write(data)
    changed = [name for name, data in result.items() if read(OUT / name) != data]
    require(not changed, 'Review changed evidence: ' + ', '.join(changed))
    print(json.dumps(counts, sort_keys=True))
    print('1.3 static comparison passed. No save or gameplay authority.')


if __name__ == '__main__':
    try:
        main(sys.argv[1:])
    except (ValueError, KeyError, OSError, IndexError) as exc:
        sys.exit('1.3 held: ' + str(exc))
