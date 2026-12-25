from recheck import *
import subprocess
def run():
    original=next(x for x in p.read(base/'4.1/projected-drafts.jsonl') if x['path']=='draft/rebuild02/game/travel.js')
    proof=json.loads((d/'absence-guidance.json').read_text())
    rows2=[x for x in proof['aliases'] if x[2]==original['path']]
    assert len(rows2)==101
    wanted={x[0] for x in rows2};edits=[];aliases=[]
    for m in p.read(p.entries):
        if m['id'] not in wanted:continue
        path=m['path'];assert path=='game/travel.js' or re.fullmatch('private/zerotier44/release[0-9]+[a-z]?/game/travel.js',path)
        assert not re.search('release(153a|146a)/',path)
        b=p.content(m,provenance.audit_policy);assert digest(b)==original['before']
        x=dict(original,path=path,id=m['id'],dev=m['dev'],ino=m['ino'],mode=m['mode']&0o777,producer='draft/rebuild02/game/build.cjs:19. Identical window.Travel registration and standalone route execution. Separate from game/room-travel.js.')
        if not path.startswith('private/'):
            subprocess.run(['node','--check'],input=cut(b,x),check=True)
            edits.append(x)
        else:aliases.append(dict(path=path,id=x['id'],source='game/travel.js',match='exact',sha256=x['before']))
    assert len(edits)==1 and len(aliases)==100
    (d/'travel-aliases.json').write_text(json.dumps(aliases))
    f=base/'4.1/projected-travel.jsonl'
    with f.open('w') as dest:rows(dest,edits[0])
    print(pin(f),pin(d/'travel-aliases.json'))
if __name__=='__main__':run()
