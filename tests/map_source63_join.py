"""End-to-end controlled study, fresh and reused. Never needs campaign files."""
from pathlib import Path
from tempfile import TemporaryDirectory
import sys
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from reportlab.pdfgen.canvas import Canvas
from campaign.mapmaking.source63.runner import interpret


def check(work):
    plan,notes,out=work/'plan.pdf',work/'notes.txt',work/'cache-test'
    c=Canvas(str(plan),pagesize=(350,260))
    c.rect(30,45,270,180)
    c.drawString(60,180,'A12')
    c.drawString(150,140,'B3')
    c.drawString(50,235,'Map 1')
    c.drawString(50,23,'Key: X = Ladder')
    c.showPage()
    c.rect(30,45,270,180)
    c.drawString(50,23,'Figure 2. Docks')
    c.save()
    notes.write_text('A12. Docks\nA boat is moored here.\nB3. Ramp\nA path climbs.\n')
    result=interpret([plan,notes],out)
    assert result['permissions']==[] and result['authority']=='authoring-only'
    assert [loc['title'] for loc in sorted(result['locations'],key=lambda a:a['key'])]==['Docks','Ramp'], result['metrics']
    assert result['pages'][0]['legends'][0]['meaning']=='Ladder'
    assert result['illustrations'][0]['matches']==[dict(doc='d1',page=1,panel='p1',key='A12')]
    loc=result['locations'][0]
    exclude={k:loc[k] for k in ('doc','page','panel','key')}
    retry=interpret([plan,notes],out,feedback={'sourceSet':result['sourceSet'],'exclude':[dict(exclude,reason='conflicting evidence')]})
    assert retry['metrics']['counts']['cached']==2 and len(retry['locations'])==1 and retry['unresolved']
    notes.write_text('A12. Dockyard\nAn empty slip.\nB3. Ramp\nA path climbs.\n')
    newer=interpret([plan,notes],out)
    assert newer['metrics']['counts']['cached']==1 and newer['sourceSet']!=result['sourceSet']
    assert {loc['title'] for loc in newer['locations']}=={'Dockyard','Ramp'}
    assert newer['illustrations'][0]['state']=='unlinked'
    assert len(list((out/'runs').glob('*.json')))==3
    print('PASS map + separate key, scoped feedback, changed prose, cache and retained history')


if __name__=='__main__':
    with TemporaryDirectory() as tmp:
        check(Path(tmp))
