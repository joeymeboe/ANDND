"""Isolated, content-addressed files for the local handoff ledger.

The caller owns the generation check and publication lock. Only private
attempt directories are editable. Never share their inodes with snapshots.
"""
from contextlib import contextmanager
from functools import wraps
import hashlib
import os
from pathlib import Path
import re
import secrets
import stat


_DIR = os.O_DIRECTORY | os.O_NOFOLLOW | os.O_RDONLY
_PROTECTED = {"private", "draft", ".git", ".hg", ".svn", ".aws", ".ssh",
              ".agents", ".codex", ".codex-attachments", ".gnupg", ".env"}


def _guard(fn):
    @wraps(fn)
    def guarded(*args, **kwargs):
        try:
            return fn(*args, **kwargs)
        except OSError as exc:
            # Keep absolute paths and private storage details out of receipts.
            raise ValueError(f"Handoff filesystem error: {exc.strerror}") from None
    return guarded


def _path(name):
    if not isinstance(name, str) or not name.isprintable() or name.startswith("/") or "\\" in name:
        raise ValueError("Expected a relative project path")
    parts = Path(name).parts
    if not parts or ".." in parts or name.endswith("/."):
        raise ValueError("Invalid path component")
    if any(p.lower() in _PROTECTED or p.lower().startswith(".env.") for p in parts):
        raise ValueError("Protected project path")
    if parts[-1].lower().endswith((".p12", ".jks", ".keystore", ".pem", ".key")):
        raise ValueError("Private credentials cannot be staged")
    return "/".join(parts) + ("/" if name.endswith("/") else "")


def _scope(paths):
    if not isinstance(paths, (list, tuple, set, frozenset)):
        raise ValueError("Scope must be a list")
    result = []
    names = {_path(p) for p in paths}
    for name in sorted(names):
        parents = [str(p) for p in Path(name).parents if p.parts]
        if (name.endswith("/") and name[:-1] in names) or any(p in names for p in parents):
            raise ValueError("A file cannot also be a directory")
        if not any(p + "/" in names for p in parents):
            result.append(name)
    return result


@contextmanager
def _directory(fd, path, create=False, optional=False):
    """Walk only relative to an open directory, without following links."""
    here = os.dup(fd)
    try:
        for part in Path(path).parts:
            if create:
                try:
                    os.mkdir(part, 0o700, dir_fd=here)
                except FileExistsError:
                    pass
                else:
                    os.fsync(here)
            try:
                child = os.open(part, _DIR, dir_fd=here)
            except FileNotFoundError:
                if optional:
                    yield None
                    return
                raise
            os.close(here)
            here = child
        yield here
    finally:
        os.close(here)


def _entry(fd, name):
    try:
        info = os.stat(name, dir_fd=fd, follow_symlinks=False)
    except FileNotFoundError:
        return None
    if stat.S_ISDIR(info.st_mode):
        return info
    if not stat.S_ISREG(info.st_mode) or info.st_nlink != 1 or info.st_mode & 0o7000:
        raise ValueError("Refused a link, special file or privileged mode")
    return info


def _fingerprint(s):
    return s.st_dev, s.st_ino, s.st_size, s.st_mode, s.st_ctime_ns, s.st_mtime_ns


def _read(fd, name):
    before = _entry(fd, name)
    if before is None:
        return None
    if stat.S_ISDIR(before.st_mode):
        raise ValueError("Expected a file")
    handle = os.open(name, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK, dir_fd=fd)
    with os.fdopen(handle, "rb") as f:
        if _fingerprint(before) != _fingerprint(os.fstat(handle)):
            raise ValueError("File replaced before capture")
        data = f.read()
        after = _entry(fd, name)
        if after is None or _fingerprint(before) != _fingerprint(after):
            raise ValueError("File changed during capture")
    return stat.S_IMODE(before.st_mode), data


def _digest(contents):
    if contents is None:
        return None
    mode, data = contents
    h = hashlib.sha256(mode.to_bytes(2, "big"))
    h.update(data)
    return h.hexdigest()


def _write(fd, name, mode, data, expected=None):
    """Publish a complete file atomically within one directory and sync it."""
    temp = ".handoff-" + secrets.token_hex(12)
    handle = os.open(temp, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600, dir_fd=fd)
    try:
        with os.fdopen(handle, "wb") as f:
            f.write(data)
            f.flush()
            os.fchmod(handle, mode)
            os.fsync(handle)
        # Recheck under the caller's lock immediately before replacement.
        if _digest(_read(fd, name)) != expected:
            raise ValueError("Destination changed during publication")
        os.replace(temp, name, src_dir_fd=fd, dst_dir_fd=fd)
        os.fsync(fd)
    finally:
        try:
            os.unlink(temp, dir_fd=fd)
        except FileNotFoundError:
            pass


def _blob(fd, token):
    if not isinstance(token, str) or not re.fullmatch("[0-9a-f]{64}", token):
        raise ValueError("Malformed snapshot digest")
    stored = _read(fd, token)
    if stored is None:
        raise ValueError("Missing snapshot blob")
    raw = stored[1]
    contents = int.from_bytes(raw[:2], "big"), raw[2:]
    if len(raw) < 2 or contents[0] > 0o777 or _digest(contents) != token:
        raise ValueError("Corrupt snapshot blob")
    return contents


class Files:
    def __init__(self, root, storage):
        self.root = Path(root).absolute()
        self.storage = Path(storage).absolute()
        self.private = self.storage.relative_to(self.root)
        if len(self.private.parts) < 2 or self.private.parts[0] != "private" or ".." in self.private.parts:
            raise ValueError("Expected private handoff storage")

    def _stage(self, stage):
        rel = Path(stage).relative_to(self.storage)
        if not rel.parts or ".." in rel.parts or rel.parts[0] == "blobs":
            raise ValueError("Expected an isolated stage directory")
        return self.private / rel

    @contextmanager
    def _root(self):
        fd = os.open(self.root, _DIR)
        try:
            yield fd
        finally:
            os.close(fd)

    @_guard
    def scope(self, paths):
        """Validate existing parents and collapse covered descendants."""
        result = _scope(paths)
        with self._root() as root:
            for path in result:
                parent, _, name = path.rstrip("/").rpartition("/")
                with _directory(root, parent, optional=True) as folder:
                    info = None if folder is None else _entry(folder, name)
                    if info and stat.S_ISDIR(info.st_mode) != path.endswith("/"):
                        raise ValueError("Use a trailing slash only for directory scopes")
        return result

    @_guard
    def capture(self, paths, stage=None):
        """Take a snapshot of project inputs or the entire declared attempt."""
        scope = _scope(paths)
        result = {}
        files = set(scope)
        trees = tuple(p for p in scope if p.endswith("/"))
        with self._root() as root, _directory(root, self.private / "blobs", create=True) as blobs:
            def collect(fd, name, path, directory=None):
                info = _entry(fd, name)
                if info is None:
                    if directory is None:
                        raise ValueError("Directory changed during capture")
                    return
                isdir = stat.S_ISDIR(info.st_mode)
                if directory is not None and directory != isdir:
                    raise ValueError("Scope type changed")
                if _path(path) != path:
                    raise ValueError("Noncanonical file name")
                if isdir:
                    prefix = path + "/"
                    if not prefix.startswith(trees) and not any(p.startswith(prefix) for p in scope):
                        raise ValueError("Undeclared directory in staging area")
                    with _directory(fd, name) as child:
                        for leaf in sorted(os.listdir(child)):
                            collect(child, leaf, prefix + leaf)
                        if _fingerprint(os.fstat(child)) != _fingerprint(info):
                            raise ValueError("Directory changed during capture")
                else:
                    if path not in files and not path.startswith(trees):
                        raise ValueError("Undeclared file in staging area")
                    item = _read(fd, name)
                    if item is None:
                        raise ValueError("Missing file during capture")
                    token = _digest(item)
                    if _entry(blobs, token):
                        _blob(blobs, token)
                    else:
                        _write(blobs, token, 0o400, item[0].to_bytes(2, "big") + item[1])
                    result[path] = token

            if stage is None:
                for path in scope:
                    parent, _, name = path.rstrip("/").rpartition("/")
                    with _directory(root, parent, optional=True) as fd:
                        if fd is not None:
                            collect(fd, name, path.rstrip("/"), path.endswith("/"))
            else:
                with _directory(root, self._stage(stage)) as fd:
                    before = os.fstat(fd)
                    for leaf in sorted(os.listdir(fd)):
                        collect(fd, leaf, leaf)
                    if _fingerprint(os.fstat(fd)) != _fingerprint(before):
                        raise ValueError("Stage changed during capture")
        return result

    @_guard
    def verify(self, manifest):
        if not isinstance(manifest, dict) or any(_path(p) != p or p.endswith("/") for p in manifest):
            raise ValueError("Invalid snapshot manifest")
        _scope(list(manifest))
        with self._root() as root, _directory(root, self.private / "blobs", create=True) as blobs:
            for token in manifest.values():
                _blob(blobs, token)
        return True

    @_guard
    def materialize(self, manifest, stage, paths=()):
        """Restore to a new attempt, never to a prior writer's directory."""
        self.verify(manifest)
        rel = self._stage(stage)
        roots = _scope(paths)
        if roots:
            trees = tuple(p for p in roots if p.endswith("/"))
            if any(p not in roots and not p.startswith(trees) for p in manifest):
                raise ValueError("Snapshot exceeds the authorized scope")
        with self._root() as root, _directory(root, rel.parent, create=True) as parent:
            os.mkdir(rel.name, 0o700, dir_fd=parent)
            os.fsync(parent)
            with _directory(parent, rel.name) as folder, _directory(root, self.private / "blobs") as blobs:
                for path in roots:
                    container = path if path.endswith("/") else path.rpartition("/")[0]
                    with _directory(folder, container, create=True):
                        pass
                for path, token in sorted(manifest.items()):
                    parent_path, _, leaf = path.rpartition("/")
                    with _directory(folder, parent_path, create=True) as dest:
                        _write(dest, leaf, *_blob(blobs, token))

    @_guard
    def apply(self, path, old, new):
        """Compare and publish one journal entry. False means already applied."""
        if _path(path) != path or path.endswith("/"):
            raise ValueError("Expected a canonical file path")
        with self._root() as root:
            if new is not None:
                with _directory(root, self.private / "blobs") as blobs:
                    desired = _blob(blobs, new)
            parent, _, name = path.rpartition("/")
            create = old is None and new is not None
            with _directory(root, parent, create=create, optional=not create) as fd:
                current = None if fd is None else _digest(_read(fd, name))
                if current == new:
                    return False
                if current != old:
                    raise ValueError(f"Publication conflict in {path}")
                if new is None:
                    os.unlink(name, dir_fd=fd)
                    os.fsync(fd)
                else:
                    _write(fd, name, *desired, expected=old)
                return True
