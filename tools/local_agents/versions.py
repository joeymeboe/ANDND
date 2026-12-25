"""Freeze an exact reviewed set for a run or roll the entire set back between jobs."""
import argparse
import json
import re
from . import runtime as rt
from .proposals import digest, approved


def manifest(key):
    if not re.fullmatch("[a-f0-9]{64}", key):
        raise ValueError("invalid release ID")
    value=json.loads((rt.STATE/"bundles"/(key+".json")).read_text())
    if digest(value)!=key:
        raise ValueError("changed bundle")
    return value


def freeze(keys):
    with rt.lock("promotion"):
        rows={}
        for k in keys:
            if not re.fullmatch("[1-4][.][1-4]",k):
                raise ValueError("unknown task")
            src=approved(k)
            pin=json.loads((rt.STATE/"accepted"/(k+".json")).read_text())
            if digest(src)!=pin["hash"]:
                raise ValueError("source mismatch")
            rows[k]=pin
        for k,pin in rows.items():
            if any(rows.get(dep,{}).get("hash")!=v for dep,v in pin["helpers"].items()):
                raise ValueError("missing or stale helper")
        key=digest(rows)
        rt.save(rt.STATE/"bundles"/(key+".json"),rows)
        return key


def pinned(key,task):
    row=manifest(key)[task]
    source=(rt.STATE/"objects"/row["hash"]).read_text()
    if digest(source)!=row["hash"]:
        raise ValueError("pinned bytes changed")
    return source


def select(key):
    with rt.lock("job"),rt.lock("promotion"):
        rows=manifest(key)
        for task in rows:
            pinned(key,task)
        dest=rt.STATE/"active.json"
        old=json.loads(dest.read_text())["current"] if dest.exists() else None
        if old!=key:
            rt.save(dest,dict(current=key,previous=old))
        return key


def rollback():
    return select(json.loads((rt.STATE/"active.json").read_text())["previous"])


if __name__=="__main__":
    p=argparse.ArgumentParser()
    g=p.add_mutually_exclusive_group(required=True)
    g.add_argument("--freeze",nargs="+")
    g.add_argument("--use")
    g.add_argument("--rollback",action="store_true")
    a=p.parse_args()
    print(freeze(a.freeze) if a.freeze else select(a.use) if a.use else rollback())
