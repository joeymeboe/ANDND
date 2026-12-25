"""Compare isolated promotion stubs and catalog mutation without a game rebuild."""
from publish_results import *
import tempfile,subprocess
def run():
    inputs={}
    def take(path):
        meta=p.metadata(path)
        data=p.content(meta,provenance.audit_policy)
        inputs[path]=digest(data)
        return data
    result=[]
    def add(label,accepted,expected,method):
        result.append(dict(test=label,accepted=accepted,expected=expected,mismatch=accepted!=expected,method=method))
    with tempfile.TemporaryDirectory() as temp:
        d=Path(temp); root=d/'catalog'
        for name in ('death-house','mine'):
            target=root/name;target.mkdir(parents=True)
            (target/'manifest.json').write_bytes(take('campaign/adventures/'+name+'/manifest.json'))
        entry=root/'lantern';entry.mkdir()
        source=take('campaign/compiler64/control.notes').decode()
        (entry/'adventure.notes').write_text(source)
        manifest=dict(id='lantern',version=1,reader='standard-2014',summary='Synthetic data-only trial',credits='Local control')
        (entry/'manifest.json').write_text(json.dumps(manifest))
        take('campaign/catalog66/index.cjs')
        script="""const {catalog,script}=require('./campaign/catalog66/index.cjs'),fs=require('fs'),root=process.argv[1];
const file=root+'/lantern/adventure.notes',read=()=>catalog(root).find(p=>p.id==='lantern');
const base=read(),before=script(root),text=fs.readFileSync(file,'utf8');
fs.writeFileSync(file,text.replace('Last Light','Lamp Check'));
const changed=read(),after=script(root);
fs.writeFileSync(file,text+'\\nUnsupported power\\n');
let invalid=true;try{read()}catch(e){invalid=false}
fs.writeFileSync(file,text);
const file2=root+'/lantern/manifest.json',manifest=JSON.parse(fs.readFileSync(file2,'utf8'));
fs.writeFileSync(file2,JSON.stringify({...manifest,summary:'Simplified encounter preview, sample only.'}));
let partial=true;try{read()}catch(e){partial=false}
fs.writeFileSync(file2,JSON.stringify({...manifest,reader:'fork-reader'}));
let fork=true;try{read()}catch(e){fork=false}
console.log(JSON.stringify([changed.title==='Lamp Check'&&after!==before,invalid,partial,fork,base.reader,changed.reader]))"""
        change,invalid,partial,fork,reader,newReader=json.loads(subprocess.check_output(['node','-e',script,str(root)]))
        add('data-only update invalidates warm catalog',change,True,'catalog and script invoked twice on disposable inputs')
        add('unrecognized directive',invalid,False,'new line on mutable disposable source')
        add('unsupported reader',fork,False,'unknown manifest reader')
        add('self-described simplified preview',partial,False,'admitted to catalog. Manifest description alone cannot prove content deficient. Review required.')
        # The real source executes only in a synthetic directory with a stub resolver.
        # Neither the installed systemd unit nor any actual host paths are referenced.
        sourcePath='campaign/offline/release/unit.cjs'
        fixture=d/sourcePath;fixture.parent.mkdir(parents=True);fixture.write_bytes(take(sourcePath))
        helper=d/'campaign/mapmaking/v2/release/manage.cjs';helper.parent.mkdir(parents=True)
        helper.write_text("""const fs=require('fs'),path=require('path');module.exports={release:n=>path.resolve(n),liveName:()=>fs.readFileSync('campaign/andnd-zerotier.service','utf8').match(/release[12]/)[0]};""")
        unit=d/'campaign/andnd-zerotier.service'
        unit.write_text('ExecStart=node private/zerotier44/release1/campaign/session-zero44.cjs\n')
        link=d/'.config/systemd/user/andnd-zerotier.service';link.parent.mkdir(parents=True)
        link.write_bytes(unit.read_bytes())
        for name in ['release1','release2']:
            entry=d/name/'campaign/session-zero44.cjs';entry.parent.mkdir(parents=True)
            entry.write_text("// path.resolve(__dirname,'../../..')\n")
        # Process lookup is supplied by parent only; explicitly pin the Node executable.
        import shutil
        node=shutil.which('node')
        def call():
            return subprocess.run([node,str(fixture),'release1','release2','--write'],cwd=d,env=dict(HOME=temp,PATH='/usr/bin:/bin'),capture_output=True)
        r=call()
        assert r.returncode==0 and 'release2' in link.read_text() and unit.read_bytes()==link.read_bytes()
        add('desktop selection with marker-only stub and no candidate proof',True,False,'real unit selection code in isolated HOME, synthetic paths, no service or activation')
        unit.write_text('ExecStart=node private/zerotier44/release1/campaign/session-zero44.cjs\n')
        add('divergent synthetic external selection',call().returncode==0,False,'mismatched isolated definition')
    (base/'3.4/controls.json').write_text(json.dumps(dict(inputs=inputs,checks=result,reader=[reader,newReader],method='No service access, no rebuilding, signing, deployment or historical restore. Catalog generation and isolated text only.'),indent=1))
    print(len(result),sum(r['mismatch'] for r in result))
if __name__=='__main__':run()
