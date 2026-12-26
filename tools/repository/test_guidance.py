"""Focused rule loss, competing edits and lookup checks for a staged or active layout."""
from pathlib import Path
import argparse
import json
import tempfile
import sys
sys.path.insert(0,str(Path(__file__).resolve().parent))
import guidance as g


def refused(test, fragment):
    try:
        test()
    except ValueError as exc:
        assert fragment in str(exc),str(exc)
        return
    raise AssertionError('Expected refusal '+fragment)


def test(repo, source):
    rows=g.layout(g.original(repo))[1]
    result=g.inspect(repo,source)
    assert len(rows)==112 and len(set(r['id'] for r in rows))==112
    assert len(set((r['file'],r['line']) for r in rows))==112
    assert [r['source'] for r in rows if r['source'] in (19,20,40)]==[19,20,40]
    with tempfile.TemporaryDirectory() as d:
        trial=Path(d).resolve()
        for file in result['files']:
            (trial/file).parent.mkdir(parents=True,exist_ok=True)
            (trial/file).write_bytes((source/file).read_bytes())
        for f,pattern,replace,error in [
            (g.ROOT,'    - **Never take over','    - **Take over','R04.40'),
            (g.guide('planning'),'#coordinator-usage','#lost','R10.94'),
            (g.ROOT,'Every role','Some roles','routing'),
            (g.ROOT,'## Desktop DM pairing','', 'R15.138')]:
            dest=trial/f
            before=dest.read_text()
            assert pattern in before
            dest.write_text(before.replace(pattern,replace,1))
            refused(lambda:g.inspect(repo,trial),error)
            dest.write_text(before)
        (trial/g.guide('campaign')).rename(trial/'absent')
        refused(lambda:g.inspect(repo,trial),'missing')
        refused(lambda:g.inspect(repo,source,budget=result['rootBytes']-1),'budget')
    # Roles are task-based, not path-based. Check the same mandatory routes from every entry.
    text=(source/g.ROOT).read_text()
    scenarios={'plan':['batch','planning'], 'resume after compaction':['batch'],
               'UI playtest':['batch','interaction','delivery'], 'campaign play':['batch','campaign'],
               'audit':['batch','audit'], 'roadmap UI':['batch','planning','roadmap','interaction']}
    for role,names in scenarios.items():
        for k in names:
            assert g.ROUTES[k][2] in text and g.guide(k) in text and (source/g.guide(k)).is_file()
    print(json.dumps(dict(rootBytes=result['rootBytes'],body=result['body'],rulesRebuilt=result['original'],
                          staticRoutes=scenarios,refusals=6,hostSessions='separate observation')))


if __name__=='__main__':
    cli=argparse.ArgumentParser()
    cli.add_argument('--root',type=Path,default=Path.cwd())
    test(Path.cwd(),cli.parse_args().root.resolve())
