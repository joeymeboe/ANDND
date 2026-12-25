"""Read-only import of a closed format-1 Starts store into an empty slot.

The host supplies the latest acknowledged receipt, writer, policy, reader basis
and grant independently. Only the same integrity domain can import. The source
connection lives entirely in memory and is never attached to the destination.
"""
from contextlib import closing
from hashlib import sha256
from pathlib import Path
import os
import sqlite3
import stat
from starts import Starts, fields, require, token, wire, hash_of
from start_reader import StartReader


def _snapshot(folder):
    root=Path(folder)
    st=root.lstat()
    require(stat.S_ISDIR(st.st_mode) and st.st_uid==os.getuid() and st.st_mode&0o077==0)
    path=root/'starts.sqlite'
    def closed():
        for suffix in ('-wal','-shm','-journal'):
            require(not os.path.lexists(str(path)+suffix))
    closed()
    fd=os.open(path,os.O_RDONLY|os.O_NOFOLLOW|os.O_NONBLOCK)
    with os.fdopen(fd,'rb') as stream:
        before=os.fstat(fd)
        require(stat.S_ISREG(before.st_mode) and before.st_uid==os.getuid() and before.st_nlink==1
                and before.st_mode&0o077==0 and 512<=before.st_size<=64*1024**2)
        content=stream.read(before.st_size+1)
        after=os.fstat(fd)
        require(len(content)==before.st_size and content.startswith(b'SQLite format 3\0'))
        require(before.st_ino==path.lstat().st_ino and before.st_mtime_ns==after.st_mtime_ns
                and before.st_ctime_ns==after.st_ctime_ns)
    closed()
    return content


def _validate(data,receipt,reader):
    fields(data,'schema','play','revision','origin','admission','phase','choices','events','migrations')
    fields(receipt,'play','head','grant')
    origin=data['origin']
    fields(origin,'campaign','play','revision','request','writer','mode')
    require(all(token(x) for x in origin.values()) and origin['mode'] in ('inherit','new'))
    require(origin['play']==data['play']==receipt['play'] and origin['campaign']==reader.campaign
            and origin['writer']==reader.writer and data['revision']==reader.revision)
    expected=None
    if origin['mode']=='inherit':
        source=reader.db.inherited(reader.campaign,data['play'],origin['revision'],reader.policy,data['choices'])
        expected=hash_of(source)
    require(data['admission']==dict(request=hash_of(origin),policy=hash_of(reader.policy),inherited=expected))
    revision=origin['revision']
    for old,new in data['migrations']:
        require(old==revision and token(new) and new!=old)
        revision=new
    require(revision==data['revision'])
    used=set()
    for event in data['events']:
        fields(event,'request','slot','audience','writer')
        require(token(event['request']) and event['request'] not in used and
                event['writer']==reader.writer and event['slot'] in data['choices'])
        people=event['audience']
        require(type(people) is list and 1<=len(people)<=16 and all(token(x) for x in people)
                and len(people)==len(set(people)))
        used.add(event['request'])


def recover_store(folder,reader,receipt,grant):
    """Import a verified setup plus its precise cold reader checkpoint.

    Replaying the host checkpoint must not emit any new grant. Validate every
    input before obtaining a write lock. A conflict cannot replace a newer slot.
    """
    fields(receipt,'play','head','grant')
    require(isinstance(reader,StartReader) and hash_of(grant)==receipt['grant'])
    play,head=receipt['play'],receipt['head']
    require(token(play) and isinstance(head,str) and grant['play']==play and grant['setup']==head)
    src=Starts.__new__(Starts)
    src.key=reader.db.key
    try:
        snapshot=_snapshot(folder)
        dest=Path(reader.db.db.execute('PRAGMA database_list').fetchone()[2])
        require(dest and not dest.samefile(Path(folder)/'starts.sqlite'))
        with closing(sqlite3.connect(':memory:',isolation_level=None)) as connection:
            src.db=connection
            connection.deserialize(snapshot)
            connection.execute('PRAGMA trusted_schema=OFF')
            connection.execute('PRAGMA query_only=ON')
            require(connection.execute('PRAGMA quick_check').fetchall()==[('ok',)])
            schema=connection.execute("SELECT type,name FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' ORDER BY name").fetchall()
            require(schema==[('table','issued'),('table','starts')])
            data=src._load(play,head)
            _validate(data,receipt,reader)
            cold=StartReader(src,reader.policy,reader.revision,reader.reader,campaign=reader.campaign,
                             writer=reader.writer,basis=reader.basis)
            restored,view=cold.project(play,head,previous=grant)
            require(wire(restored)==wire(grant))
            require(sha256(snapshot).digest()==sha256(_snapshot(folder)).digest())
    except (sqlite3.Error,OSError,TypeError,KeyError,AttributeError,IndexError) as exc:
        raise ValueError('Sealed start unavailable') from None
    def install():
        target=reader.db
        occupied=target.db.execute('SELECT head FROM issued WHERE play=?',(play,)).fetchone()
        present=target.db.execute('SELECT head FROM starts WHERE play=?',(play,)).fetchone()
        if occupied is not None or present is not None:
            require(present==occupied==(head,) and wire(target._load(play,head))==wire(data))
        else:
            require(target._save(data)==head)
        require(reader.project(play,head,previous=grant)==(restored,view))
        return restored,view
    return reader.db._transaction(install)
