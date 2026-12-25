"""Reproduce #3.3 only on two pinned, disposable proposals. Run from project root."""
from pathlib import Path
import json, subprocess, tempfile

def read(file):
    return json.loads(file.read_bytes())

def run(root, prefix, path, key, before, after):
    def invoke(step,source,*answers):
        out = root / (prefix+step)
        p = subprocess.run(['node','campaign/import63r/index.cjs',source,out,root/(prefix+'history'),*answers])
        if p.returncode not in (0,2):
            raise RuntimeError(step)
        result = read(out/'result.json')
        assert (out/'pack.json').exists() == (result['status']=='staged') == (p.returncode==0)
        return result
    initial = root / (prefix+'first/result.json')
    first = read(initial) if initial.exists() else invoke('first',path)
    packet, = first['decisions']['packets']
    assert packet['key']==key and not packet['protected'] and not packet['conflict']
    assert first['status']=='held' and len(first['holds'])==1
    answer = root/(prefix+'answer.json')
    answer.write_text(json.dumps([dict(key=key,choice='approve',reviewer='scorejoinr-disposable')]))
    reviewed = invoke('reviewed',path,answer)
    repeat = invoke('repeat',path)
    source = read(path)
    assert source['source'].count(before)==1
    source['source']=source['source'].replace(before,after)
    change = root/(prefix+'change.json')
    change.write_text(json.dumps(source))
    changed = invoke('changed',change)
    assert reviewed['decisions']['counts']['fresh']==repeat['decisions']['counts']['reused']==1
    assert reviewed['status']==repeat['status'] and reviewed.get('coverage')==repeat.get('coverage')
    assert changed['status']=='held' and changed['decisions']['counts']['reused']==0

def verify(root):
    for prefix,expected in [('',(184,0)),('mill-',None),('aligned-',(300,26))]:
        first,review,repeat,change = [read(root/(prefix+step)/'result.json')
                                      for step in ('first','reviewed','repeat','changed')]
        for result in (first,change):
            assert result['holds']==[{'reason':'Batch approval required'}]
            assert result['history']['open']['counts']['queued']==1
            assert not result['decisions']['counts']['reused']
        assert first['decisions']['packets'][0]['key']!=change['decisions']['packets'][0]['key']
        assert review['decisions']['counts']['fresh']==repeat['decisions']['counts']['reused']==1
        assert repeat['decisions']['counts']['fresh']==0
        assert repeat['history']['checks']['counts']['decisions']==1
        for step,result in [('reviewed',review),('repeat',repeat)]:
            pack=root/(prefix+step)/'pack.json'
            if expected is None:
                assert not pack.exists() and 'coverage' not in result
                assert result['holds']==[dict(stage='compile-play',reason='Unified geometry failed outside mill 0,2')]
                continue
            assert result['status']=='staged' and not result['holds']
            coverage=result['coverage']
            assert (coverage['actions'],result['unexplored'])==expected
            assert not any(coverage['missing'].values()) and not coverage['regressions']
            assert pack.read_bytes()==(root/(prefix+'reviewed/pack.json')).read_bytes()
            if prefix=='aligned-':
                game=read(pack)
                assert [(l['at'],l['arrival'],l['requires']) for l in game['links']]==[
                    ([0,2],[0,0],['brass-key']),([0,0],[0,2],[])]
                assert game['items'][0]['at']==game['objective']['at']==[0,1]
                action,=game['gameplay']['actions']
                assert action['check']==dict(stat='int',dc=2) and action['effects']==[dict(ammo=2)]
        if expected:
            assert repeat['history']['checks']['counts']['reused']==1

def score(root):
    run(root,'',Path('tests/join63r-input.json'),'7ab07f123e94d3f2de8767bdd35aac5d3b7f379f1c2181fab61c533d785e0ab9','3 ammo','4 ammo')
    run(root,'mill-',Path('tests/scorejoinr-input.json'),'1992b59691d057e579c256be8c8b0dee543c82e6ae48b7bd3928d532cc4f428f','2 ammo','1 ammo')
    run(root,'aligned-',Path('tests/scorejoinr-aligned.json'),'afafb7b9dac91522a531b397fcc97ec3231b4f84a42d06ce1d3d652e0aa8e793','2 ammo','1 ammo')

    verify(root)

if __name__=='__main__':
    if not __debug__: raise RuntimeError('Assertions required')
    score(Path(tempfile.mkdtemp(dir='private/import-upgrade/b/scorejoinr')))
