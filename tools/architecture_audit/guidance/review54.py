"""Public source selector review, no imports of game code or recovery data."""
import subprocess,json,hashlib
from pathlib import Path
root=Path('private/architecture-audit/4.1')
plan=root/'projected-remnants54-v2.jsonl'
pin=lambda path:hashlib.sha256(Path(path).read_bytes()).hexdigest()
pattern=r'AreaPlay|AreaStore|expedition(-clock|-demo)?\.cjs|Square\.(create|step|view|replayStep|map)\('
paths=set(subprocess.check_output(['rg','-l',pattern,'campaign','game','tools','-g','*.{js,cjs,mjs,ts,py,sh}','-g','!tools/architecture_audit/**'],text=True).splitlines())
review={}
def record(path,status,why):
 assert path not in review
 review[path]={'status':status,'why':why,'sha256':pin(path)}
def group(names,status,why,prefix='campaign/',ext='.cjs'):
 for n in names.split():record(prefix+n+ext,status,why)
for r in map(json.loads,plan.read_text().splitlines()):
 assert r['before']==pin(r['path'])
 record(r['path'],'proposed',[x['symbol'] for x in reversed(r['ranges'])])
group('dm-house43 game-runtime session-desktop40','canonical','Runtime/reader integration with House members, not a parallel story command writer.')
group('house-members area dm-link','shared','Shared member validation, area format or authenticated transfer protocol.','game/','.js')
group('area-store','recovery','Preserve legacy storage checks and backups. No new launch.','game/','.js')
group('autoplay autoplay-linked npc-agency-example engine-batch/overnight-routes','consumer repair','Isolated synthetic proof relies on absent legacy commands. No autonomous state settlement. Replace the exercised behavior and keep negative checks.')
group('dm-bridge','consumer repair','record 13–40 requires authorized handoff and accepted turn before deriving history and witness messages. Missing step cannot commit.')
group('dm-decisions','consumer repair','155 cost preview asserts original unchanged. Explicit confirmations delegate, no independent transition.')
group('dm-host','consumer repair','172–178 checks acknowledgements then delegates transfer to request/vault. Keep ownership and transport guards.')
group('dm-clock dm-crossing dm-discovery dm-map-access dm-scene dm-witness intro-witness39 npc-agency return37 room-checkpoint31 room-crossing38 room-discovery35 room-package37 scene-audit session-return40','evidence dependency','Map, timeline, witness, checkpoint or receipt comparisons. Missing Area APIs require separate migration before reuse. No independent play authorization.')
group('world3d expedition-example compiler64/expedition/index compiler64/expedition/intake compiler64/expedition/mine player-training','data','Public map, authored scenario, compiler or character input validation. Keep data checks independent from play.')
group('production-world-post','sibling review','World.compile projection and unavailable reader step. code76 covering World adapters.')
group('room-exceptions31','consumer repair','Forwards commit to room-decision31. Keep preview refusals. No owned turn.')
group('intro-next-handoff intro-next-return actor_cluster31 outcome-ledger','consumer repair','Archived rehearsal comparisons and proposals delegate to disabled readers. Require replacement before use.','campaign/production-source/')
group('connection-obligations outcome-clock-writers actor_outcomes regions-v2 actor-cast introductory-boundaries outcome-boundary','evidence dependency','Source observation, repeat/clock classification and boundary evidence. No independent player grants. Preserve negative assertions.','campaign/production-source/')
group('client world combat','recovery','Legacy digest, bookmark checks, inert remnants and credits. No start or step surface.','game/expedition65/','.js')
group('scene data','data','Authored Mine geometry or content. No command writer.','game/expedition65/','.js')
group('production-source/first-witness40','consumer repair','Existing 0.40 journal restore needs the missing start, choices and advance references. Keep envelope checks, require independent recovery proof before promotion. Also applies to session-return40.')
group('offline/release/stage','held staging','Preexisting package hold. Exclude retired staged readers before resuming any managed packaging.')
assert not paths-review.keys(),sorted(paths-review.keys())
out=root/'remnants54-review.json'
out.write_text(json.dumps(dict(proposal=pin(plan),pattern=pattern,roots=['campaign','game','tools except audit implementation'],matched=len(paths),review=review,limitations='Source classification only. Does not assert compatibility, live status or removal. No private play, service, or release access.'),indent=2)+'\n')
print(len(paths),len(review),pin(out))
