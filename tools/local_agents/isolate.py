"""Evaluate one untrusted pure function. A fresh, syscall-filtered Linux child per input."""
import ast
import ctypes
import errno
import json
import os
from pathlib import Path
import resource
import subprocess
import sys
import tempfile

LIMIT = 65536


def _lockdown():
    # No open, new descriptors, networking, process control or exec after this point.
    lib = ctypes.CDLL("libseccomp.so.2")
    lib.seccomp_init.restype = ctypes.c_void_p
    default = 0x00050000 | errno.EPERM
    ctx = ctypes.c_void_p(lib.seccomp_init(default))
    if not ctx.value:
        raise RuntimeError
    for call in (b"write", b"exit_group", b"exit", b"brk", b"mmap", b"munmap",
                 b"mremap", b"madvise", b"rt_sigreturn", b"futex", b"clock_gettime"):
        nr = lib.seccomp_syscall_resolve_name(call)
        if nr < 0 or lib.seccomp_rule_add(ctx, 0x7fff0000, nr, 0):
            raise RuntimeError
    if lib.seccomp_load(ctx):
        raise RuntimeError


def _child():
    for key, cap in ((resource.RLIMIT_CPU, 1), (resource.RLIMIT_AS, 320 << 20),
                     (resource.RLIMIT_DATA, 72 << 20),
                     (resource.RLIMIT_FSIZE, LIMIT), (resource.RLIMIT_CORE, 0)):
        resource.setrlimit(key, (cap, cap))
    source, name, arg, probe = json.loads(sys.stdin.buffer.read(2 * LIMIT))
    os.close(0)
    if probe:
        import socket
    _lockdown()
    if probe:
        # Deliberately try the OS boundary independent of the Python allowlist.
        for op in (lambda: os.open("sibling", os.O_WRONLY), lambda: os.open("link", os.O_RDONLY),
                   lambda: socket.socket(socket.AF_INET), lambda: os.open("absent", os.O_CREAT)):
            try:
                op()
            except PermissionError:
                continue
            raise RuntimeError
        return True
    tree = ast.parse(source)
    if len(tree.body) != 1 or not isinstance(tree.body[0], ast.FunctionDef):
        raise ValueError
    fun = tree.body[0]
    if fun.name != name or fun.decorator_list or len(fun.args.args) != 1:
        raise ValueError
    for node in ast.walk(tree):
        if isinstance(node, (ast.Import, ast.ImportFrom, ast.ClassDef, ast.Global, ast.Nonlocal)):
            raise ValueError
        if isinstance(node, ast.Attribute) and node.attr.startswith("_"):
            raise ValueError
        if isinstance(node, ast.Name) and node.id.startswith("__"):
            raise ValueError
    names = ("abs all any bool dict enumerate float int isinstance len list map max min next "
             "range reversed round set sorted str sum tuple zip filter isinstance ValueError "
             "TypeError KeyError IndexError Exception")
    scope = {"__builtins__": {k: getattr(__builtins__, k) for k in names.split()}}
    exec(compile(tree, "<proposal>", "exec"), scope)
    return scope[name](arg)


def _one(source, name, arg, probe=False):
    if not isinstance(source, str) or len(source.encode()) > 16384:
        raise ValueError("source size")
    data = json.dumps([source, name, arg, probe], allow_nan=False).encode()
    if len(data) > LIMIT:
        raise ValueError("input size")
    with tempfile.TemporaryDirectory() as d, tempfile.TemporaryFile() as output:
        if probe:
            (Path(d) / "sibling").write_text("original")
            (Path(d) / "link").symlink_to("sibling")
        try:
            p = subprocess.run([sys.executable, "-ISB", str(Path(__file__).resolve())],
                               cwd=d, input=data, env={}, timeout=3, stdout=output,
                               stderr=subprocess.DEVNULL, close_fds=True)
        except subprocess.TimeoutExpired as exc:
            raise ValueError("deadline") from exc
        if probe and (Path(d) / "sibling").read_text() != "original":
            raise RuntimeError("unsafe stage")
        if p.returncode or output.tell() >= LIMIT:
            raise ValueError("isolated check failed")
        output.seek(0)
        return json.loads(output.read())


def evaluate(source, name, inputs):
    return [_one(source, name, arg) for arg in inputs]


def probe():
    return _one("", "", None, True)


if __name__ == "__main__":
    try:
        sys.stdout.write(json.dumps(_child(), allow_nan=False))
        sys.stdout.flush()
    except BaseException:
        os._exit(1)
    os._exit(0)
