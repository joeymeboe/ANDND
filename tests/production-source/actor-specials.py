"""Verify profile effect lifecycles from independent source readings and isolated continuations."""
from pathlib import Path
from hashlib import sha256
from collections import Counter
from subprocess import PIPE,Popen,run
import argparse,json,os,re,sys,traceback

ROOT=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(ROOT),str(ROOT/'campaign'/'production-source')]
import actor_specials as S
from actor_specials import L,res,opt,pin,g,require
from roster_v2 import private
PIN='0406055783efd3b44b1fcf047bbf8c27bc1a545531b9b3717726a891303c7d6c'

def independent():
    path=g.WORK/S.RECORD
    private(path.parent,True);private(path)
    raw=path.read_bytes()
    require(sha256(raw).hexdigest()==PIN)
    packet=json.loads(raw)
    require(packet==S.build() and not packet['permissions'] and packet['authority']=='rehearsal-only')
    rules=S.trusted('atlas',S.ATLAS)
    units,layout,_=L.inputs()
    prior=res.verified()
    original={q['id']:q for q in S.trusted('roster-v2',S.ROSTER)['profiles']}
    index=opt.readings(units,layout)
    stats=Counter()
    bound={p['binding'] for p in S.trusted('profiles',S.PROFILE)['profiles'] if p.get('binding')}
    saves={r['id']:r for r in rules['rules'] if r['id'] in bound and r['checks'][0]['kind']=='save'}
    for q in packet['cases']:
        row=saves.pop(q['decision'])
        profile=original[q['source']]
        require(q['unit']==profile['unit']==row['unit'] and q['record']==row['record'] and
                q['profile']==S.seal(profile) and profile['trait']==q['decision'])
        if q['prior']:
            require(q['prior']==S.seal(prior['branches'][q['decision']]))
            stats['extendedReferences']+=1
        else:
            require(q['decision'] in prior['held'])
            stats['additionalPrimary']+=1
        k=q['unit'];u=units[k];words=index[k]['layers'][0]['words']
        require(u['pin']==q['position'] and q['spans'][0]['span'][0]==row['offset'])
        previous=0
        literals=[]
        for span in q['spans']:
            a,b=span['span'];literal=u['text'][a:b]
            require(profile['evidence']['start']<=a<b<=profile['evidence']['end'] and a>=previous)
            previous=b
            require(pin(literal)==span['raw'])
            lines=[]
            for proof in span['lines']:
                picked=[words[i] for i in proof['indices']]
                require(picked and all(w[4]>=60 for w in picked))
                require(all(w[4]>=80 for w in picked if re.search('[0-9]',w[5])))
                require(len(proof['secondary'])==64)
                lines.append(''.join(w[5] for w in picked))
                stats['renderedLines']+=1
            text=''.join(line[:-1] if line.endswith('-') else line for line in lines)
            require(pin(text)==span['reading'])
            literals.append((literal,text))
            stats['spans']+=1
        mode=q['result']['kind'];effect=q['result']
        if mode=='fraction':
            raw,shown=literals[-1]
            n,sides=map(int,re.findall(r'\(([1-9]\d?)d(\d+)\)',shown)[0])
            formula=effect['formula']
            mean=int(re.findall(r'\d+',raw)[0])
            require(sum(range(1,sides+1))*n//sides==formula['mean']==mean)
            require(formula['number']==n and formula['sides']==sides)
            require(formula['passDivisor']==2 and formula['failDivisor']==1)
            require(shown.endswith('damageonafailedsave,orhalfasmuchdamageonasuccessfulone.'))
        elif mode=='lasting':
            require(q['prior'] and len(literals)==4)
            require(effect['condition']==pin(literals[1][0]) and effect['until']==pin(literals[2][0]))
            after=effect['aftermath']
            require(after['recipient']==profile['id'])
            die=str(after['number'])+'d'+str(after['sides'])
            require('takes'+die+after['category']+'damage.' in literals[3][1])
            require(all(w in literals[1][0].split() or w+'.' in literals[1][0].split() for w in effect['statuses']))
        else:
            require(mode=='repeat' and effect['condition'] in literals[0][0])
            require(pin(literals[1][0].split(', it can repeat')[0])==effect['retry'])
            require(pin(literals[2][0].split(' or until ')[1][:-1])==effect['early'])
            hours,=re.findall(r'([0-9]+) hours',literals[2][0])
            require(effect['duration']==int(hours)*3600)
    require(not saves and stats['extendedReferences']==stats['additionalPrimary']==2)
    return dict(stats)

def journals():
    js=str(Path(__file__).with_suffix('.cjs'))
    read,write=os.pipe()
    try:
        with Popen(['node',js,'--produce',str(write)],pass_fds=(write,),stdout=PIPE,stderr=PIPE) as producer:
            os.close(write);write=None
            with os.fdopen(read,'rb') as src:
                read=None
                consume=run(['node',js,'--verify'],stdin=src,capture_output=True,timeout=60)
            out,err=producer.communicate(timeout=30)
            require(not producer.returncode and not out and not err and not consume.returncode and not consume.stderr)
            stats=json.loads(consume.stdout)
            require(all(type(n) is int and 0<=n<=100000 for n in stats.values()))
            require(stats['verified']==stats['cancelled']==17 and stats['profiles']==18 and
                    stats['checks']==12 and stats['endAmounts']==2 and stats['applied']==0)
            return stats
    finally:
        if read is not None:os.close(read)
        if write is not None:os.close(write)

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--evidence',action='store_true')
    args=parser.parse_args()
    try:
        report=dict(independent=independent(),journal=journals())
        text=json.dumps(report,indent=2,sort_keys=True)+'\n'
        if args.evidence:
            target=ROOT/'evidence'/'production'/'21'/'actor-specials.log'
            if target.exists():require(target.read_text()==text)
            else:target.write_text(text)
        print(text,end='')
    except Exception as err:
        location=[(f.name,f.lineno) for f in traceback.extract_tb(err.__traceback__)]
        raise SystemExit('Actor special failed: '+type(err).__name__+' '+str(location)) from None
