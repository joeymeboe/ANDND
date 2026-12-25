"""Sample host and one Linux worker only during an explicit local job."""
import json
import os
from pathlib import Path
import shutil
import subprocess
from threading import Event,Thread
import time
from . import runtime as rt


def capacity():
    """Read-only preflight. A passing memory check never authorizes a second slot."""
    available=rt.available()
    swap={k: int(v.split()[0])//1024 for k,v in
          (line.split(":",1) for line in Path("/proc/meminfo").read_text().splitlines())
          if k in ("SwapFree","SwapTotal")}
    try:
        gpu=rt.gpu_free()
    except (OSError,subprocess.SubprocessError,ValueError,IndexError):
        gpu=None
    try:
        worker=json.loads(rt.INFO.read_bytes())
    except FileNotFoundError:
        worker={}
    sample=rt.STATE/"active-sample.json"
    result=dict(available_ram_mib=available,free_gpu_mib=gpu,free_swap_mib=swap["SwapFree"],
                swap_mib=swap["SwapTotal"],current_worker=worker.get("model"),
                one_slot_memory_check={m:rt.enough(m,available,gpu or 0) for m in rt.MODELS})
    if sample.exists():
        points=json.loads(sample.read_bytes())
        result["last_job_ranges"]={k:[min(p[k] for p in points),max(p[k] for p in points)]
                                   for k in ("gpu_free","available","RssFile","gpu","cpu","worker_cpu")}
    return result


def observe(fn):
    pid=json.loads(rt.INFO.read_text())["pid"]
    base=Path(f"/proc/{pid}")
    stop=Event()
    points=[]
    def cpu():
        ticks=list(map(int,Path("/proc/stat").read_text().splitlines()[0].split()[1:9]))
        t=(base/"stat").read_text().split()
        return sum(ticks),ticks[3]+ticks[4],int(t[13])+int(t[14])
    def sample():
        start=cpu()
        while not stop.wait(0.65):
            cmd=[] if shutil.which("nvidia-smi") else ["host-spawn"]
            gpu=list(map(int,subprocess.check_output(cmd+["nvidia-smi",
                     "--query-gpu=memory.free,utilization.gpu,utilization.memory",
                     "--format=csv,noheader,nounits"],timeout=4).decode().splitlines()[0].split(",")))
            end=cpu()
            elapsed=max(1,end[0]-start[0])
            mem={k.split(":")[0]:int(k.split()[1])//1024 for k in (base/"status").read_text().splitlines()
                 if k.startswith(("VmRSS:","RssFile:","VmSwap:"))}
            points.append(dict(gpu=gpu[1],gpu_mem_activity=gpu[2],gpu_free=gpu[0],
                          cpu=round(100*(1-(end[1]-start[1])/elapsed),1),
                          worker_cpu=round(100*(end[2]-start[2])/elapsed,1),
                          available=rt.available(),**mem))
            start=end
    thread=Thread(target=sample)
    thread.start()
    try:
        return fn()
    finally:
        stop.set()
        thread.join()
        if points:
            rt.save(rt.STATE/"active-sample.json",points)
            print(len(points),{k:(min(p[k] for p in points),max(p[k] for p in points)) for k in points[0]})


if __name__=="__main__":
    print(json.dumps(capacity(),indent=2))
