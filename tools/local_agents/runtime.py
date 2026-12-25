"""One foreground, private, offline llama.cpp slot. Never connect to an existing TCP service."""
import argparse
from contextlib import contextmanager
import fcntl
import hashlib
import http.client
import json
import os
from pathlib import Path
import shutil
import socket
import struct
import subprocess
import sys
import tempfile
import time

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "private/local-agents"
STATE = DATA / "v1"
RUNTIME = ROOT.parent / "Infinite Money/.local-evolution"
MODELS = {
    # file, hash, minimum available RAM and free VRAM in MiB, GPU layers
    "small": (DATA / "models/qwen2.5-coder-1.5b-instruct-q4_k_m.gguf",
              "cc324af070c2ecbfd324a30884d2f951a7ff756aba85cb811a6ec436933bb046", 2300, 0, "0"),
    "8b": (RUNTIME / "models/Qwen3-8B-Q4_K_M.gguf",
           "d98cdcbd03e17ce47681435b5150e34c1417f50b5c0019dd560e4882c5745785", 2400, 6450, "all"),
    "9b": (DATA / "models/Qwen3.5-9B-Q4_K_M.gguf",
           "03b74727a860a56338e042c4420bb3f04b2fec5734175f4cb9fa853daf52b7e8", 2500, 7150, "all"),
    "30b": (DATA / "models/Qwen3-Coder-30B-A3B-Instruct-UD-Q3_K_XL.gguf",
            "69cd7578d77dffc0b17e34bad9ef998d08ae0e20ccceef21bad4e7eb3d8c553b", 10300, 7150, "20"),
}
SOCK = STATE / "worker.sock"
INFO = STATE / "worker.json"


def save(dest, data):
    dest.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=dest.parent, mode="w", delete=False) as f:
        json.dump(data, f, ensure_ascii=False, sort_keys=True, allow_nan=False)
        f.flush()
        os.fsync(f.fileno())
    os.replace(f.name, dest)


@contextmanager
def lock(key):
    STATE.mkdir(mode=0o700, parents=True, exist_ok=True)
    with (STATE / (key + ".lock")).open("a") as file:
        fcntl.flock(file, fcntl.LOCK_EX | fcntl.LOCK_NB)
        yield


def available():
    for line in Path("/proc/meminfo").read_text().splitlines():
        if line.startswith("MemAvailable:"):
            return int(line.split()[1]) // 1024
    return 0


def gpu_free():
    cmd = [] if shutil.which("nvidia-smi") else ["host-spawn"]
    out = subprocess.check_output([*cmd,"nvidia-smi","--query-gpu=memory.free",
                                   "--format=csv,noheader,nounits"], timeout=5)
    return int(out.splitlines()[0])


def enough(alias, ram, gpu):
    return ram >= MODELS[alias][2] and gpu >= MODELS[alias][3]


def placement(alias, gpu):
    """Return GPU layers, CPU expert layers and threads for this desktop."""
    if alias != "30b":
        return MODELS[alias][4], 0, 4
    # Keep attention on CUDA. Accommodate the live desktop and the 4096-token KV cache.
    if gpu >= 8100:
        return "all", 25, 10
    if gpu >= 7350:
        return "all", 28, 8
    return "20", 0, 8


def verify_weights(alias):
    """Only reuse a successful hash for unchanged, owner-private ANDND weights."""
    path, expected, *_ = MODELS[alias]
    stamp=STATE/("verified-"+alias+".json")
    with path.open("rb") as file:
        stat=os.fstat(file.fileno())
        # The sibling training project's files always take the full verification path.
        local=(path.parent==DATA/"models" and not path.is_symlink() and
               stat.st_uid==os.getuid() and stat.st_mode & 0o077==0)
        def identity(s):
            return [s.st_dev,s.st_ino,s.st_size,s.st_mtime_ns,s.st_ctime_ns,expected]
        key=identity(stat)
        if local and stamp.is_file() and not stamp.is_symlink():
            try:
                if json.loads(stamp.read_bytes())==key:
                    return "unchanged"
            except ValueError:
                pass
        if hashlib.file_digest(file, "sha256").hexdigest()!=expected or identity(path.stat())!=key:
            raise RuntimeError("weight hash mismatch")
        if local:
            save(stamp,key)
        return "full"


def serve(alias):
    model, sha, _, min_gpu, _ = MODELS[alias]
    binary = RUNTIME / "runtime" / ("cuda-b12973" if min_gpu else "cpu-b12973")
    with lock("server"):
        if not model.is_file():
            raise RuntimeError("model unavailable")
        verified=verify_weights(alias)
        gpu = gpu_free() if min_gpu else 0
        ram = available()
        if not enough(alias, ram, gpu):
            raise RuntimeError(f"deferred for memory: {ram} RAM, {gpu} GPU MiB available")
        layers, cpu_experts, threads = placement(alias, gpu)
        if SOCK.exists() and not SOCK.is_socket():
            raise RuntimeError("unexpected socket path")
        SOCK.unlink(missing_ok=True)
        INFO.unlink(missing_ok=True)
        libs = str(binary) + ":" + str(binary.parent / "host-nvidia")
        env = {"HOME":str(STATE), "XDG_CACHE_HOME":str(STATE/"cache"),
               "LD_LIBRARY_PATH":libs, "CUDA_CACHE_PATH":str(STATE/"cuda"),
               "PATH":"/usr/bin:/bin", "LC_ALL":"C.UTF-8"}
        args = [str(binary/"llama-server"), "--host", str(SOCK), "-m", str(model),
                "--alias", alias, "--parallel", "1", "--ctx-size", "4096",
                "--ubatch-size", "128", "-b", "256", "--threads", str(threads),
                "--device", "CUDA0" if min_gpu else "none", "-ngl", layers,
                "--offline", "--no-ui", "--no-slots", "--cache-ram", "0",
                "--jinja", "--reasoning", "off"]
        if cpu_experts:
            args.extend(["--n-cpu-moe",str(cpu_experts),"--load-mode","none",
                         "--flash-attn","on","--fit","off"])
        with (STATE / f"{alias}.log").open("w") as log:
            proc = subprocess.Popen(args, cwd=STATE, env=env, stdout=log, stderr=log)
            try:
                start = time.monotonic()
                while not SOCK.is_socket() or b"model loaded" not in Path(log.name).read_bytes():
                    if proc.poll() is not None or time.monotonic()-start>180:
                        raise RuntimeError("could not start isolated local model")
                    time.sleep(.2)
                meta = dict(pid=proc.pid, owner=os.getpid(), model=alias, sha=sha, initial_ram=ram,
                            initial_gpu=gpu, gpu_layers=layers, cpu_expert_layers=cpu_experts,
                            threads=threads, context=4096, verification=verified)
                save(INFO,meta)
                print("Private socket ready", alias, ram, gpu, flush=True)
                idle = time.monotonic()
                peak = 0
                low = gpu
                marker = STATE / "requested"
                last = marker.stat().st_mtime_ns if marker.exists() else 0
                while proc.poll() is None and INFO.exists():
                    if marker.exists() and marker.stat().st_mtime_ns != last:
                        last = marker.stat().st_mtime_ns
                        idle = time.monotonic()
                    if time.monotonic()-idle > 600 or available()<900:
                        break
                    status = Path(f"/proc/{proc.pid}/status")
                    if status.exists():
                        for row in status.read_text().splitlines():
                            if row.startswith("VmHWM:"):
                                peak=max(peak,int(row.split()[1])//1024)
                    if min_gpu:
                        low=min(low,gpu_free())
                        if low < 360:
                            break
                    time.sleep(3)
                save(STATE/f"{alias}-resources.json",dict(meta, peak_rss_mib=peak,
                                                          min_free_gpu_mib=low))
            finally:
                if proc.poll() is None:
                    proc.terminate()
                    try:
                        proc.wait(10)
                    except subprocess.TimeoutExpired:
                        proc.kill()
                        proc.wait()
                INFO.unlink(missing_ok=True)
                SOCK.unlink(missing_ok=True)


class _Local(http.client.HTTPConnection):
    def __init__(self, pid):
        super().__init__("localhost", timeout=170)
        self.pid = pid

    def connect(self):
        self.sock = socket.socket(socket.AF_UNIX)
        self.sock.settimeout(self.timeout)
        self.sock.connect(str(SOCK))
        pid, uid, _ = struct.unpack("3i", self.sock.getsockopt(socket.SOL_SOCKET, socket.SO_PEERCRED, 12))
        if pid != self.pid or uid != os.getuid():
            raise RuntimeError("wrong inference peer")


def infer(alias, prompt, maximum=360):
    if type(maximum) is not int or not 1 <= maximum <= 640 or len(prompt.encode()) > 8000:
        raise ValueError("request budget")
    with lock("inference"):
        info = json.loads(INFO.read_text())
        if available() < 1000 or info["model"] != alias or info["sha"] != MODELS[alias][1]:
            raise RuntimeError("wrong model or insufficient memory")
        conn = _Local(info["pid"])
        request = dict(model=alias, messages=[{"role":"user","content":prompt}],
                       stream=False, temperature=0, seed=42, max_tokens=maximum,
                       chat_template_kwargs={"enable_thinking":False})
        before = time.monotonic()
        (STATE/"requested").touch()
        try:
            conn.request("POST","/v1/chat/completions",json.dumps(request).encode(),
                         {"Content-Type":"application/json"})
            response=conn.getresponse()
            if response.status != 200:
                raise RuntimeError(f"local runner returned {response.status}")
            body=json.loads(response.read(65537))
            choice=body["choices"][0]
            content=choice["message"]["content"]
            if not isinstance(content,str) or len(content.encode()) > 16384:
                raise ValueError("response budget")
            return content,dict(model=alias, sha=info["sha"], seconds=round(time.monotonic()-before,3),
                                finish=choice["finish_reason"], usage=body.get("usage"))
        finally:
            conn.close()


if __name__ == "__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("model",choices=[*MODELS,"stop"])
    args=parser.parse_args()
    os.umask(0o077)
    if args.model=="stop":
        with lock("inference"):
            INFO.unlink(missing_ok=True)
    else:
        serve(args.model)
