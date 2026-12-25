"""Preserve authoring and historic facts, retire alternate launch instructions."""
from recheck import *
def run():
    doc={x['path']:x for x in json.loads((base/'1.5/recovery.json').read_text())['items']}
    path=base/'4.1/projected-precedent.jsonl'
    edits=collections.defaultdict(list)
    def sub(pth,n,text=None,old=None,new=None,end=None):
        lines=current(pth)[1].decode().splitlines()
        if old is not None:
            assert old in lines[n-1]
            text=lines[n-1].replace(old,new)
        edits[pth].append((n,end or n,text))
    a='campaign/production-world.md'
    sub(a,3,old='Open [the offline story](production-world.html) directly in a local browser.',new='The browser story is retired. Keep the fixture for deterministic authoring checks only.')
    sub(a,5,'The former preview compared what Mira and Ison knew. Its private remark review supported Back, Discard and Confirm. Binding promises required confirmation. The journal tracked cargo and progress for each traveler. Changes of leader and time came from explicit decisions.')
    sub(a,7,'Preserve historical browser slots under `andnd.lantern.preview`. They used two different fixed seeds and stored typed remarks in plain text. Clearing local storage can erase these records. They were separate from app saves.')
    sub(a,13,old='The owner initializes a game with',new='The authoring check evaluates fixture data with')
    sub(a,18,old='Call `reopen()` after an uncertain write and retry the same command. The local preview uses Web Locks where available.',new='The retired preview used Web Locks where available. Do not resume play through this authoring interface.')
    sub(a,25,old='For an approved release candidate, the trusted desktop owner may use',new='Only for input validation, the trusted desktop owner may exercise')
    sub(a,31,'Use `node tests/production-world.cjs` for the original scenario and `node tests/production-world-import.cjs` for grant checks. The historical browser test exercised a retired preview and cannot certify gameplay. Rerun only affected checks. See the [production index](../design/production/README.md).')
    sub(a,35,'The historical phrasing selector chose between two approved lines without question or claim text. Both paths offered the same choices. Changing the speaker cancelled delayed answers. The journal recorded recent replies for the active traveler.')
    sub(a,37,old='This preview stores',new='The retired preview stored')
    sub(a,41,old='Use '+chr(96)+'node tests/production-world-post.cjs'+chr(96)+' for the',new='The historical '+chr(96)+'tests/production-world-post.cjs'+chr(96)+' exercise covered the')
    sub(a,43,'The retired adapter took a synthetic play name and a positive seed. Only its projected view was public. A pending journey used the reader’s confirmation and cost. The selected traveler stayed with the party. The one-way lift required a route home.')
    sub(a,47,old='Call `restore(text,head)` to replay both projections.',new='The historical restore exercised both projections. Preserve those records for compatibility review.')
    sub(a,53,old='In Lantern Watch, ask',new='The historical Lantern Watch fixture tested')
    a='campaign/production-market.md'
    sub(a,3,old='[The desktop writer](production-market.cjs) combines',new='[The historical desktop writer](production-market.cjs) combined')
    sub(a,5,'## Historical authoring exercise\n\nThe shop exercised purchases, equipping and binding boots, ticket use, salvage, resale and quest rewards. The separate desktop writer is retired. Preserve the catalog and expected results as authoring fixtures.',end=17)
    sub(a,31,'## Historical checkpoint contract')
    sub(a,33,old=current(a)[1].decode().splitlines()[32].split('The outer revision')[0],new='The retired writer combined a trusted story and catalog. Preserve the original checkpoints and source documents. ')
    sub(a,35,'The historical upgrade read a checkpoint from the same scenario up to 1 MiB, replayed decisions and compared original facts. It skipped the opening purse and initialized only shop stock and cash. Preserve original saves separately. A changed catalog requires independent migration review. The old limits were 4,095 outer commands, 4,096 total and an 8 MiB checkpoint.')
    sub('design/production/12.md',13,old='[The Lantern Watch](../../campaign/production-world.html) is a playable offline control.',new='The Lantern Watch was a separate offline fixture. Its retired browser client cannot establish shared gameplay.')
    sub('design/production/dm-handoff.md',346,old='[Lantern Watch](../../campaign/production-world.html) is the separate browser preview for deeper personality, charisma, witness history, timed events, persistent quests and conversation journaling. Use invented remarks in these local slots.',new='The retired Lantern Watch preview exercised personality, charisma, witness history, timed events, persistent quests and conversation journaling. Preserve its local records as history only.')
    with path.open('w') as dest:
        for name,changes in edits.items():
            m,b=current(name);assert digest(b)==doc[name]['sha256']
            lines=b.splitlines(True);after=b;ranges=[]
            for start,end,text in sorted(changes,reverse=True):
                l,r=len(b''.join(lines[:start-1])),len(b''.join(lines[:end]))
                rep=text+'\n';after=after[:l]+rep.encode()+after[r:]
                ranges.append(dict(start=l,end=r,line=start,endLine=end,unit='byte',sha256=digest(b[l:r]),operation='replace',replacement=rep,symbol='Retired browser or merchant scenario described as active gameplay or handoff'))
            rows(dest,dict(path=name,id=m['id'],dev=m['dev'],ino=m['ino'],mode=m['mode']&0o777,before=digest(b),after=digest(after),ranges=ranges,kind='mixed',group='guidance',rules=['3','22','32','34'],preserve='Authoring CLI, validators, original records, storage protections, existing milestones.',risk='Keep links and evidence for historical fixtures, never promote the retired writer.',approval=False))
    print(pin(path),sum(map(len,edits.values())))
if __name__=='__main__':run()
