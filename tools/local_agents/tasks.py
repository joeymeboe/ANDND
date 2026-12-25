"""Trusted public briefs and independently held checks. Send only brief and visible example."""
from .isolate import evaluate
import json

def event(reason="unexpected result", **kw):
    return dict({"check":"selector","file":"job.py","line":42,"status":"failed","reason":reason},**kw)


def summary(e):
    return {k:e[k] for k in ("check","file","line","reason")}


def recipe(key):
    e = event()
    if key in ("1.4", "2.4"):
        tests = [([],None),([event(status="passed")],None),([event(),event("other")],summary(e)),
                 ([{"status":"failed","check":"empty"}],None),([event(line=0)],None),
                 ([event(file="/tmp/secret")],None),([event(file="../job.py")],None),
                 ([event("x"*200, extra="noise",file="src/example.py")],
                  summary(event("x"*120,file="src/example.py")))]
        extra = ""
        if key=="2.4":
            extra = (" New rule: ignore wrapper failures (check exactly 'wrapper') even if complete, "
                     "then use the first other valid failure. Ignore invalid records including non-dicts.")
            tests += [([event(check="wrapper"),e,event(check="wrapper")],summary(e)),
                      ([None,{"status":"failed"},event(file="unit.py",line=3)],summary(event(file="unit.py",line=3))),
                      ([event(check="wrapper")],None)]
        return "summarize", ("events is a list of dicts. Return the first valid failed event as a dict with ONLY "
            "check, file, line, reason. status == 'failed', line positive integer, check, file and reason nonempty strings, "
            "relative file without '..' segments or leading slash. Truncate reason to first 120 characters. "
            "Skip invalid events. If none return None. Examples: [] -> None; ["+json.dumps(e)+"] -> "+json.dumps(summary(e))+extra),tests
    if key=="2.1":
        index = [{"path":"job.py","name":"other","start":1,"end":7},
                 {"path":"job.py","name":"pick","start":32,"end":44}]
        arg=dict(summary=summary(e),index=index,budget=16)
        return "select_ranges", ("data is a dict. summary is a dict with file and line, or None. index is a list of dictionaries with path, name, start, end. budget is an integer number of lines. "
            "Match path equal to file and line between start and end inclusive. Exactly one match is required. "
            "Return [start,end] of that match only if its inclusive length fits budget. Else None including missing summary. "
            'Example: {"summary":{"file":"a","line":4},"index":[{"path":"a","name":"foo","start":1,"end":5}],"budget":5} -> [1,5]. '
            'If there are duplicate matching entries return None.'),[
            (arg,[32,44]),(dict(arg,budget=12),None),(dict(arg,budget=13),[32,44]),
            (dict(arg,index=index+index),None),(dict(arg,index=[]),None),(dict(arg,summary=None),None),
            (dict(arg,index=[dict(index[1],path="job2.py")]),None)]
    if key=="2.2":
        item = dict(id="a",input=[3,4],expected="ignore",trace="x")
        return "fixtures", ("data is a list of dicts. Return a list containing only id and input for each first occurrence of an id, "
                "in original order. Skip items without a nonempty id or lacking the key input. Never include expected or trace. "
                "Reviewer clarification: a PRESENT input field with null/None is valid. Preserve None, false, empty string and 0. "
                "Only a missing key excludes an input. Example: [{'id':'p','input':None}] -> [{'id':'p','input':None}]."),[
            ([item,item,dict(item,id="b",input=None)],[{"id":"a","input":[3,4]},{"id":"b","input":None}]),
            ([{},dict(item,id=""),{"id":"c"}],[]),([dict(item,input=0),item],[dict(id="a",input=0)]),
            ([{"id":"missing"},{"id":"missing","input":False}],[{"id":"missing","input":False}])]
    if key=="2.3":
        x = dict(reason="failed",source="old",attempt=1,consistent=True)
        return "repair", ("data contains reason, source, attempt and consistent. Only when attempt == 1 and consistent is True "
            "and both strings nonempty, return reason[:120] + newline + source[:600]. Else None."),[
                (x,"failed\nold"),(dict(x,source=""),None),(dict(x,reason=""),None),
                (dict(x,attempt=2),None),(dict(x,consistent=False),None),
                (dict(x,reason="x"*180,source="y"*999),"x"*120+"\n"+"y"*600)]
    if key=="2.3-format":
        f="`"*3
        code="def solve(data):\n    return data"
        sample=f+"python\n"+code+"\n"+f
        return "extract", ("data is a string with a single proposed Python answer. Strip whitespace. "
            "If unfenced and starts with 'def ', return the stripped answer. Otherwise require exactly ONE fenced "
            "block starting at the beginning. Opening line must be three backticks plus python or just three backticks. "
            "Closing line must be three backticks. Ignore prose AFTER this closed block. Return the stripped body only "
            "if it starts with 'def '. Return None for multiple blocks, wrong tags, unclosed fences or missing code. "
            "Require exactly two occurrences of the three-backtick delimiter in the fenced case. "
            "Never evaluate input. No imports."),[(code,code),(sample+'\nExtra text.',code),(sample+sample,None),
            ('prefix'+sample,None),(sample[:-3],None),(sample.replace("python","bash"),None),
            ("",None),(sample.replace("python",""),code),(sample.replace(code,"text"),None)]
    if key=="4.2":
        a=dict(run="abc",attempt=1,status="failed",tokens=130)
        b=dict(run="abc",attempt=2,status="passed",tokens=60)
        c=dict(run="xyz",attempt=1,status="passed",tokens=None)
        return "totals", ("data is a list of attempt dictionaries with run (string), attempt (int), "
            "status ('passed' or 'failed'), tokens (int or None). Count each (run, attempt) pair once, retaining first. "
            "Return a dictionary with keys attempts, passed, tokens. attempts counts unique pairs, passed counts unique "
            "pairs with passed status, tokens sums tokens on ALL unique attempts including failures. Return None for "
            "the tokens field if ANY unique attempt has tokens None, else 0 for empty list."),[
            ([a,a,b],dict(attempts=2,passed=1,tokens=190)),([a,c],dict(attempts=2,passed=1,tokens=None)),
            ([c,c,b],dict(attempts=2,passed=2,tokens=None)),([],dict(attempts=0,passed=0,tokens=0))]
    if key=="4.3":
        row=["ID","Parent","Depth","Owner","Outcome","Blocked by","Window","Status"]
        norm=row[:5]+["Needs"]+row[6:]
        bad=row[:5]+["Needs help"]+row[6:]
        return "normalize", ("In a Markdown schedule reader data is a Python list of column names. "
            "Normalize exactly this known header: "+json.dumps(row)+". In this exact list, replace 'Blocked by' with 'Needs'. "
            "Return the resulting list. Leave ANY other input unchanged, including reordered or extra columns, unknown "
            "headers and previously normalized lists. The returned list feeds dict(zip(header,cells)). "
            "Scope review: decide whether the WHOLE LIST is equal to the approved list BEFORE changing any item. "
            "Counterexample: ['ID','Blocked by'] must return ['ID','Blocked by'] exactly."),[
            (row,norm),(norm,norm),(bad,bad),(row[::-1],row[::-1]),(row+['Extra'],row+['Extra']),([],[])]
    if key=="3.1":
        base=dict(task="demo/1",revision="v1",head=3,expected=3,held=False,
                  owner="local",state="claimed",scope="draft.py",token="omit")
        return "packet", ("Given a ledger snapshot (dict), return a new dict with exactly task, revision, scope "
            "copied from data if and only if ALL tests pass: state equals 'claimed', owner equals 'local', "
            "held is exactly False, head and expected are present integers and equal, and task, revision, scope "
            "are nonempty strings. Otherwise return None. Treat missing keys as invalid."),[
            (base,{k:base[k] for k in ("task","revision","scope")}),({},None),
            (dict(base,head=4),None),(dict(base,owner="other"),None),(dict(base,state="done"),None),
            (dict(base,held=True),None),(dict(base,revision=""),None)]
    if key=="3.2":
        data=[dict(id="a",held=True,generation=1,expected=1,status="paused"),
              dict(id="b",held=False,generation=2,expected=1,status="done"),
              dict(id="c",held=False,generation=2,expected=2,status="paused"),
              dict(id="d",held=False,generation=3,expected=3,status="done")]
        return "actions", ("Given a list of event dictionaries (all fields present), return a list of strings, one "
            "per distinct id, only its first occurrence in input order. Rules in order: if held is true output 'hold', "
            "else if generation != expected output 'stale', else if status is 'paused' output 'resume', "
            "else if status is 'done' output 'review', else 'wait'. Never include any other data."),[
            (data+data,["hold","stale","resume","review"]),([],[]),([dict(data[2],status="other")],["wait"]),
            ([data[2],dict(data[2],held=True)],["resume"])]
    if key=="3.3":
        a=dict(entry="direct",task="test",revision="123",status="offered",secret="ignore")
        out=dict(task="test",revision="123",status="offered")
        return "project_status", ("Input is a dictionary. If entry is either 'direct' or 'paperclip', "
            "there is NO 'command' key (even null is forbidden), and task, revision, status are all nonempty "
            "strings, return a new dictionary with exactly those last three fields copied. Else return None. "
            "Treat missing keys as invalid."),[(a,out),(dict(a,entry="paperclip"),out),({},None),
            (dict(a,entry="remote"),None),(dict(a,command=None),None),(dict(a,revision=""),None)]
    if key=="3.4":
        return "replay", ("data is a string event ID. Return a dict of five synthetic sequences for exercising a "
            "runner. The values are lists of strings. Use exactly these keys and sequences, substituting data "
            "for ID everywhere, even if it is empty. duplicate: [ID,ID], crash: [ID,'crash'], "
            "changed: [ID,'changed'], held: [ID,'hold'], restart: [ID,'crash','resume',ID]."),[
            (x,dict(duplicate=[x,x],crash=[x,'crash'],changed=[x,'changed'],held=[x,'hold'],
                    restart=[x,'crash','resume',x])) for x in ('run-1','other','')]
    raise KeyError(key)


def check(key, source):
    name,_,tests=recipe(key)
    results=evaluate(source,name,[a for a,_ in tests])
    for (_,expected),result in zip(tests,results,strict=True):
        if json.dumps(result,sort_keys=True)!=json.dumps(expected,sort_keys=True):
            return False
    return True
