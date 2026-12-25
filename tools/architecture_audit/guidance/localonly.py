"""Remove dispatch alternatives. Test only these source functions with all dependencies synthetic."""
from recheck import *
import subprocess
P=base/'4.1'
def run():
    edits={
    'game/session-ui.js':{53:(' const playable=id=>!!link.playable?.(id);','No transport may infer gameplay readiness from pairing alone.')},
    'game/creator-ui.js':{1055:('   const linked=!!DMConnect.playable?.();','Never reserve a new party using only connectivity.')},
    'game/house-offline.js':{436:("   if(command.op!=='resume'||!legacy.has(play))throw Error('IMPORT_INTERRUPTED');",'Only an explicit previous-reader resume after verified incompatibility may reach the host. A missing manifest, prior remote session or a linked desktop is not local ownership.')},
    'game/zero-link44.js':{46:(" function playable(id){return !!local&&(!!local.local(id)||!!id&&linked())}",'A connection alone must not allow new start, bookmark reservation and portrait writes before phone readiness.'),149:("   if(!local)throw Error('LOCAL_SAVE');\n   return local.route(request,signal,()=>host(request,signal,longWait));",'Remove direct host fallback when origin, IndexedDB or worker is unavailable.')},
    'game/dm-link-ui.js':{67:("   if(!linked()||dialog||job||!['resume','rules-capability'].includes(request.op))fail();",'Older folder transport must not run new games, movement, choices or preference mutations. Keep explicit old reader resume and capability negotiation.'),240:(current('game/dm-link-ui.js')[1].decode().splitlines()[239].replace('linked,play,','linked,playable:id=>!!id&&linked(),play,'),'Do not offer a fresh game on the legacy bridge or reserve a new bookmark.')}
    }
    rowsOut=[];suite={}
    for path,changes in edits.items():
        m,b=current(path);lines=b.splitlines(keepends=True);z=b;ranges=[]
        for i,(text,why) in sorted(changes.items(),reverse=True):
            a,c=len(b''.join(lines[:i-1])),len(b''.join(lines[:i]))
            rep=text+'\n';assert rep.encode()!=lines[i-1]
            z=z[:a]+rep.encode()+z[c:]
            ranges.append(dict(start=a,end=c,line=i,endLine=i,unit='byte',sha256=digest(b[a:c]),operation='replace',replacement=rep,symbol=why))
        subprocess.run(['node','--check'],input=z,check=True)
        rowsOut.append(dict(path=path,id=m['id'],dev=m['dev'],ino=m['ino'],mode=m['mode']&0o777,before=digest(b),after=digest(z),ranges=ranges,kind='mixed',group='guidance',rules=['3','7','8'],preserve='Worker, local storage, reserved and conflict guards, old-save recovery, explicit imports, pairing, optional content, Ask DM and background sync.',risk='Remote-only prior views can no longer perform gameplay. Until local support exists the action must remain unavailable. No-worker devices cannot use ZeroTier gameplay. Older folder resume and capability query remain.',approval=False))
        suite[path]=[b.decode(),z.decode()]
    test=Path(__file__).with_name('localonly.cjs')
    result=json.loads(subprocess.run(['node',str(test)],input=json.dumps(suite).encode(),check=True,capture_output=True).stdout)
    f=P/'projected-local-v2.jsonl'
    with f.open('w') as dest:
        for x in rowsOut:rows(dest,x)
    (P/'projected-local-v2-proof.json').write_text(json.dumps(dict(ledger=pin(f),test=pin(test),checks=result,limitations='Actual extracted dispatch code in isolated function harness with synthetic hooks. No host, app, provider, player, persistence, package or worker executed. Earlier recovery guarded at house-offline.js:365 after receive.',breakage=[x['risk'] for x in rowsOut],followup=['New game unavailable until local readiness. Reconnect text and old journal actions can still appear.','Unverified host-only recovery must wait for an explicit trusted older reader. Original data and reserved-save checks stay intact.']),indent=1))
    print(pin(f),len(result))
if __name__=='__main__':run()
