"""Drive the existing developer activity using a separate instrumentation package."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import hashlib
import json
import os
import secrets
import select
import subprocess
import time

HERE = Path(__file__).resolve().parent
RUNNER = 'io.joey.andnd.test74'


def require(ok, message):
    if not ok:
        raise ValueError(message)


def sha(b):
    return hashlib.sha256(b).hexdigest()


def sign_pair(wd, kit):
    java,b,jar,source=(kit[k] for k in ('java','build','jar','apk'))
    env = dict(JAVA_HOME=str(java),PATH=str(java/'bin')+':/usr/bin:/bin',HOME=str(wd),TMPDIR=str(wd/'tmp'),
               ANDROID_USER_HOME=str(wd/'.android'),LANG='C.UTF-8',JAVA_TOOL_OPTIONS='-Duser.home='+str(wd))
    password=secrets.token_hex(24)
    def call(tool,*args,key=False):
        run=subprocess.run([tool,*map(str,args)],cwd=wd,env=dict(env,TEMP_PASS=password) if key else env,
                           capture_output=True,timeout=75)
        if run.returncode:
            raise RuntimeError('disposable signing error' if key else tool.name+' '+run.stderr.decode()[-640:])
        return run.stdout.decode()
    (wd/'assets').mkdir()
    (wd/'assets/probe.js').write_bytes((HERE/'probe.js').read_bytes())
    call(java/'bin/javac','-proc:none','--release','8','-classpath',jar,'-d','.',HERE/'Checkpoint.java')
    call(b/'d8','--min-api','26','--lib',jar,'--output','.',*sorted((wd/'io').rglob('*.class')))
    call(b/'aapt2','link','-I',jar,'--manifest',HERE/'AndroidManifest.xml','-A','assets','-o','unsigned.apk')
    with ZipFile(wd/'unsigned.apk','a',ZIP_DEFLATED) as z:
        z.write(wd/'classes.dex','classes.dex')
    call(b/'zipalign','-f','4','unsigned.apk','test.apk')
    call(java/'bin/keytool','-genkeypair','-storetype','PKCS12','-keystore','test.p12',
         '-storepass:env','TEMP_PASS','-keypass:env','TEMP_PASS','-alias','temporary','-keyalg','RSA',
         '-keysize','2048','-validity','365','-dname','CN=Disposable Restart Test',key=True)
    for src,name,pkg in ((source,'target.apk',kit['app']),('test.apk','controller.apk',RUNNER)):
        call(b/'apksigner','sign','--ks','test.p12','--ks-pass','env:TEMP_PASS','--out',name,src,key=True)
        call(b/'apksigner','verify','--verbose',name)
        call(b/'zipalign','-c','4',name)
        meta=call(b/'aapt','dump','badging',name)
        require("package: name='"+pkg+"'" in meta and 'uses-permission' not in meta,'wrong test identity')
    def entries(file):
        with ZipFile(file) as z:
            require(len(z.namelist())==len(set(z.namelist())),'duplicate entry')
            return {k:sha(z.read(k)) for k in z.namelist() if not k.startswith('META-INF/')}
    original=entries(source)
    require(original==entries(wd/'target.apk') and len([k for k in original if k.startswith('assets/')])==10,
            'Android code, manifest or assets changed')
    return dict(parent=sha(source.read_bytes()),sameEntries=original,temporarySigning=True)


def checkpoint(em,out,phase,seat,recipient,width):
    app='io.joey.andnd.dev74'
    require(not em.shell('pidof',app,'||','true'), 'target process still running')
    cmd=['shell','am','instrument','-w','-r','-e','phase',phase,'-e','seat',seat,'-e','recipient',recipient,
         '-e','width',str(width),RUNNER+'/.Checkpoint']
    proc = em.adb(*cmd,wait=False)
    try:
        deadline=time.monotonic()+115
        buf=b''
        prefix=b'INSTRUMENTATION_STATUS: restart74='
        while time.monotonic()<deadline:
            if not select.select([proc.stdout],[],[],1)[0]:
                continue
            chunk=os.read(proc.stdout.fileno(),65536)
            if not chunk:
                break
            buf+=chunk
            require(len(buf)<131072,'oversized test report')
            if prefix in buf and b'\n' in buf.split(prefix,1)[1]:
                break
        require(prefix in buf, 'instrumentation did not report: '+buf[-430:].decode(errors='replace'))
        checkpoint_time=time.monotonic()
        step=json.loads(buf.split(prefix,1)[1].splitlines()[0])
        pid=em.shell('pidof',app)
        require(str(step['pid'])==pid and step['phase']==phase,'wrong running target')
        frame=em.adb('exec-out','screencap','-p',timeout=8)
        require(frame.startswith(b'\x89PNG\r\n\x1a\n'),'not a device screenshot')
        name=f'{width}-{seat}-{phase}.png'
        with (out/name).open('xb') as capture:
            capture.write(frame)
        step['frame']=sha(frame)
        require('error' not in step, str(step.get('error'))+' '+str(step.get('detail','')))
        require(len(step['clearance'])==4 and min(step['clearance'])>=0,'app overlaps system controls')
        require((step['seat'],step['recipient'],step['width'])==(seat,recipient,width),'wrong test case')
        require(em.shell('pidof',app)==pid and proc.poll() is None,'unexpected exit')
        em.shell('am','force-stop','--user','0',app)
        require(not em.shell('pidof',app,'||','true'),'process survived force-stop')
        if step['blocked']:
            elapsed=int((time.monotonic()-checkpoint_time)*1000)
            require(elapsed+1000 < step['barrierMsLeft'],'interruption outside measured read barrier')
            step['stopAfterReportMs']=elapsed
        step['stopped']=True
        return step
    finally:
        if proc.poll() is None:
            proc.terminate()
        proc.wait(timeout=10)


def compare(em,wd,out,result,kit):
    print('Building an isolated instrumentation pair',flush=True)
    result['pair']=sign_pair(wd,kit)
    for name,pkg in [('target.apk',kit['app']),('controller.apk',RUNNER)]:
        print('Installing on verified blank AVD',pkg,flush=True)
        msg=em.adb('install','--no-streaming',wd/name,timeout=50).decode()
        require('Success' in msg,'isolated install failed '+msg[-240:])
        paths=em.shell('pm','path',pkg).splitlines()
        require(len(paths)==1 and paths[0].startswith('package:/data/app/') and paths[0].endswith('/base.apk'),
                'unexpected package location')
        installed=em.shell('sha256sum',paths[0].split(':',1)[1]).split()[0]
        require(installed==sha((wd/name).read_bytes()),'installed package differs')
        result['pair'][pkg]=installed
    evidence=result['journeys']=[]
    cases=[(390,'hero','ally')]
    phases=['pending','blocked','paid','reopen']
    if result['profile']=='walkpay':
        for width,seat,recipient in [*cases,(320,'ally','hero')]:
            em.shell('wm','size',str(2*width)+'x'+('1688' if width==390 else '1400'))
            steps=[]
            evidence.append(steps)
            verify_interruptions(em,out,steps,width,seat,recipient)
        return
    if result['profile']=='journey':
        cases.extend([(320,'ally','hero'),(390,'ally','ally'),(320,'hero','hero')])
        phases.extend(['battle','home','ack','drain','final'])
    for width,seat,recipient in cases:
        em.shell('wm','size',str(2*width)+'x'+('1688' if width==390 else '1400'))
        steps=[]
        evidence.append(steps)
        last=None
        for phase in phases:
            now=checkpoint(em,out,phase,seat,recipient,width)
            require(not steps or steps[-1]['pid']!=now['pid'],'same application process')
            steps.append(now)
            before,after=now['before'],now['after']
            if phase=='pending':
                require([x['route'] for x in now['observations']]==['label','figure','panel'],
                        'targeting matrix incomplete')
            if phase=='battle':
                previews=[x for x in now['observations'] if 'preview' in x]
                require([x['preview'] for x in previews]==['foyer','village-1','interior-e2','camp-1']
                        and all(x['price']==2 and x['temporary']==12 and x['targets']==previews[0]['targets']
                                for x in previews),'offer changed across legal locations')
                require({'denied':'enter-e4'} in now['observations'],'missing locked passage')
            if last is not None:
                if phase=='drain':
                    require(before['seen']==before['remoteSerial']==1 and before['mail']==before['serial']
                            and before['replica']!=last['replica'],'no lost acknowledgement observed')
                    require(all(before[k]==v for k,v in last.items()
                                if k not in {'seen','ack','remoteSerial','replica'}),'changed local state at lost ack')
                else:
                    require(last==before,'restart changed '+phase+' '+str([k for k in before if last.get(k)!=before[k]]))
            require(now['blocked']==(phase in ('blocked','ack')) and now['blocked']==(after is None),'barrier')
            if after is not None:
                last=after
            require(last['serial']==last['ops'] and last['paid']==last['spent'],'journal mismatch')
            if phase in ('pending','blocked'):
                require(last['choice'] and last['actor']==seat and last['place']=='foyer'
                        and last['psi']==4 and not last['pools'] and last['paid']==0,'unpaid preview changed balances')
            elif phase in ('paid','reopen'):
                require(last['paid']==1 and last['psi']==3 and last['pools']==[['party.'+recipient,6]]
                        and last['choice'] is None and last['place']=='foyer','payment was lost or repeated')
                require(last['serial']==before['serial']+int(phase=='paid'),'unexpected additional operations')
            else:
                require(last['psi']==1 and last['paid']==2 and last['choice'] is None,
                        'combat payment changed')
                if phase=='battle':
                    require(last['combat'] and last['actor']==seat and last['actions']==0 and last['draws']>=3
                            and last['pools']==[['party.'+recipient,12]],'combat action or target changed')
                else:
                    require(not last['combat'] and last['place']=='foyer','return failed')
                    if phase=='home':
                        outcome,=now['observations']
                        left=12-outcome['absorbed']
                        require(outcome['victory'] and 0<=left<=12 and
                                last['pools']==([['party.'+recipient,left]] if left else []),'unaccounted damage')
            if phase in ('drain','final'):
                require(last['mail']==0 and last['seen']==last['serial'] and last['head']==last['replica']
                        and before['record']==last['record'] and before['receipts']==last['receipts'],'replay mismatch')
            else:
                require(last['mail']==last['serial'] and last['seen']==0,'offline queue changed')
            print('Checked',width,seat,phase,'psi',last['psi'],'decisions',last['serial'],flush=True)


def verify_interruptions(em,out,steps,width,seat,recipient):
    last=None
    for phase in ('walking','halt','unpaid','blocked','paid','lost','resend','expire','rested'):
        step=checkpoint(em,out,phase,seat,recipient,width)
        require(all(row['pid']!=step['pid'] for row in steps),'process reused')
        before,after=step['before'],step['after']
        if phase=='resend':
            require(all(before[k]==v for k,v in last.items() if k not in {'ack','replica','remoteSerial','seen'})
                    and before['mail']==1 and before['replica']==before['head']
                    and before['seen']==before['remoteSerial']==before['serial']
                    and step['observations']==steps[-1]['observations'],'paid acknowledgement gap')
        elif last is not None:
            require(before==last,'restart drift '+phase)
        steps.append(step)
        require(step['blocked']==(phase in ('blocked','lost')) and step['blocked']==(after is None),'missing barrier')
        last=after or before
        require(last['place']=='village-1' and last['actor']==seat and not last['combat']
                and last['ops']==last['serial']==last['seen']+last['mail'],'actor, crossing or journal changed')
        if phase in ('walking','halt'):
            observed=step['observations'][0]
            require(observed['unchanged']==before['head'] and observed['steps']>=2,'missing walking frame')
            if phase=='walking':
                require(before==after,'premature write')
            else:
                require(last['serial']==before['serial']+1 and last['clock']>=before['clock']+observed['steps']
                        and last['positions'][seat]!=before['positions'][seat],'prefix missing')
        elif phase!='resend':
            require(last['positions']==before['positions'],'moved without intent')
        if phase in ('walking','halt','unpaid','blocked'):
            require(last['paid']==last['spent']==0 and last['psi']==4 and not last['pools']
                    and bool(last['choice'])==(phase in ('unpaid','blocked')),'premature charge')
            if last['choice']:
                require(last['mail']==0 and last['replica']==last['head'],'unpaid replica mismatch')
        else:
            expired=phase in ('expire','rested')
            require(last['paid']==last['spent']==1 and not last['choice'] and last['psi']==(4 if expired else 3)
                    and last['pools']==([] if expired else [['party.'+recipient,6]]),'payment or expiry mismatch')
            if phase=='resend':
                require(last['mail']==0 and last['replica']==last['head'] and
                        all(last[k]==v for k,v in before.items() if k not in {'mail','outbox'}),'duplicate payment')
            else:
                require(last['mail']==1 and last['remoteSerial']==last['serial']-1,'expected one queued action')
        print('Checked',width,seat,phase,'psi',last['psi'],'decisions',last['serial'],flush=True)
