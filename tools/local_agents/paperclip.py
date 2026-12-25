"""Supervised local process adapter for the private ANDND Paperclip instance only."""
import argparse
import http.client
import json
import sys
import time

from . import runtime as rt, dispatch

PORT=41719
NAME="ANDND isolated rehearsal"


def api(method,path,body=None):
    conn=http.client.HTTPConnection("127.0.0.1",PORT,timeout=30)
    try:
        conn.request(method,"/api/"+path,json.dumps(body) if body is not None else None,
                     {"Content-Type":"application/json","Origin":"http://127.0.0.1:"+str(PORT)})
        res=conn.getresponse()
        data=json.loads(res.read())
        if not 200<=res.status<300:
            raise RuntimeError(f"Paperclip refused {method} {res.status}: "+str(data.get("error",""))[:140])
        return data
    finally:
        conn.close()


def run(revision):
    dest=dispatch.directory("paperclip",revision)
    doc=json.loads((dest/"task.json").read_text())
    if dispatch.digest(doc)!=revision:
        raise ValueError("stale work")
    state=rt.DATA/"paperclip/state/instances/default"
    if not (state/"config.json").exists():
        raise RuntimeError("private instance missing")
    with rt.lock("board"):
        registry=state/"andnd-pilot.json"
        saved=json.loads(registry.read_text()) if registry.exists() else {}
        if "company" not in saved:
            saved["company"]=api("POST","companies",{"name":NAME})["id"]
            rt.save(registry,saved)
        company="companies/"+saved["company"]
        if api("GET",company)["name"]!=NAME:
            raise RuntimeError("wrong instance")
        conf=dict(command="/usr/bin/env",cwd=str(rt.ROOT),
                  args=["-i","PATH=/usr/bin:/bin",sys.executable,"-B","-m",
                        "tools.local_agents.dispatch","--entry","paperclip","--run",revision],
                  timeoutSec=400)
        if revision not in saved:
            result=api("POST",company+"/agent-hires",
                dict(name="Review "+revision[:10],role="general",adapterType="process",
                     adapterConfig=conf,runtimeConfig={"heartbeat":{"enabled":False}}))
            saved[revision]=dict(agent=result["agent"]["id"],approval=(result.get("approval") or {}).get("id"))
            rt.save(registry,saved)
        worker=saved[revision]
        live=api("GET","agents/"+worker["agent"])
        if (live["companyId"]!=saved["company"] or live["adapterType"]!="process"
            or live["adapterConfig"]!=conf):
            raise RuntimeError("wrong worker")
        if live["status"]=="pending_approval":
            print("Test agent pending board review. No work submitted.")
            return
        if (dest/"paperclip.json").exists() or ((dest/"result.json").exists() and not worker.get("run")):
            print("Previous submission found, no wake-up sent.")
            return
        if not worker.get("run"):
            if worker.get("invoking"):
                raise RuntimeError("Interrupted submission, inspect the previous invocation first")
            worker["invoking"]=True
            rt.save(registry,saved)
            reply=api("POST","agents/"+worker["agent"]+"/heartbeat/invoke",{})
            worker["run"]=reply["id"]
            worker.pop("invoking")
            rt.save(registry,saved)
        for _ in range(210):
            status=api("GET","heartbeat-runs/"+worker["run"])
            if status["status"] not in ("running","queued","pending"):
                print("Adapter status:",status["status"],"exit:",status.get("exitCode"))
                if status["status"]!="succeeded":
                    print("Reason:",str(status.get("error",""))[:140])
                    return
                result=json.loads((dest/"result.json").read_text())
                print(json.dumps(result["summary"]))
                rt.save(dest/"paperclip.json",{"status":"succeeded","exit":status.get("exitCode"),
                                            "revision":revision,"hash":result["hash"]})
                return
            time.sleep(2)
        raise RuntimeError("run pending, inspect saved run before further action")


if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("revision")
    run(parser.parse_args().revision)
