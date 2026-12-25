'use strict';
// Owner-only desktop storage. Keep one current snapshot per play plus compact
// receipts so retrying a past command can never advance a later decision.
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');
const {DatabaseSync}=require('node:sqlite');
const {isDeepStrictEqual}=require('node:util');

const schema=[
  `CREATE TABLE plays (
    id TEXT PRIMARY KEY, revision INTEGER NOT NULL, body TEXT NOT NULL, seal TEXT NOT NULL
  ) STRICT`,
  `CREATE TABLE receipts (
    id TEXT NOT NULL REFERENCES plays(id), revision INTEGER NOT NULL,
    operation TEXT NOT NULL, digest TEXT NOT NULL,
    PRIMARY KEY (id, revision), UNIQUE (id, operation)
  ) STRICT`
];
const failure=()=>new Error('Campaign journal unavailable.');
function check(ok){if(!ok)throw failure()}
const token=x=>typeof x==='string'&&/^[a-f0-9]{32}$/.test(x);
const hash=data=>createHash('sha256').update(data).digest('hex');
const link=(id,revision,operation,digest,previous)=>
  hash(JSON.stringify(['andnd.session.1',id,revision,operation,digest,previous]));

// JSON.stringify alone would silently drop a field, replace NaN, or invoke
// toJSON. Preserve the host's field order on disk, including across a retry.
function encode(snapshot){
  function visit(value){
    if(value===null||typeof value==='string'||typeof value==='boolean')return;
    if(typeof value==='number')return check(Number.isFinite(value)&&!Object.is(value,-0));
    check(typeof value==='object');
    const array=Array.isArray(value),keys=Object.keys(value);
    check(array?Object.getPrototypeOf(value)===Array.prototype&&keys.length===value.length:
      [Object.prototype,null].includes(Object.getPrototypeOf(value)));
    check(Reflect.ownKeys(value).length===keys.length+Number(array));
    for(const [i,k] of keys.entries()){
      if(array)check(k===String(i));
      const field=Object.getOwnPropertyDescriptor(value,k);
      check(Object.hasOwn(field,'value'));
      visit(field.value);
    }
  }
  check(snapshot&&typeof snapshot==='object'&&!Array.isArray(snapshot));
  visit(snapshot);
  return JSON.stringify(snapshot);
}

function ownerOnly(file,directory=false){
  const info=fs.lstatSync(file,{bigint:true});
  check(info.uid===BigInt(process.getuid())&&!(info.mode&0o077n));
  check(directory?info.isDirectory():info.isFile()&&info.nlink===1n);
  return info;
}

// Detect missing receipts, changed snapshots, truncation and crossed plays.
// As with local backups, a complete replacement with an older, internally
// consistent file cannot be detected without a separately retained anchor.
function verify(db){
  check(db.prepare('PRAGMA user_version').get().user_version===1);
  const definitions=db.prepare('SELECT sql FROM sqlite_schema WHERE sql IS NOT NULL ORDER BY name').all();
  check(isDeepStrictEqual(definitions.map(row=>row.sql),schema));
  check(db.prepare('PRAGMA integrity_check').get().integrity_check==='ok');
  check(!db.prepare('PRAGMA foreign_key_check').get());
  const receipts=db.prepare('SELECT * FROM receipts WHERE id=? ORDER BY revision');
  let count=0;
  for(const {id,revision,body,seal} of db.prepare('SELECT * FROM plays').iterate()){
    check(token(id)&&encode(JSON.parse(body))===body);
    let head='',next=0,last;
    for(const row of receipts.iterate(id)){
      check(row.revision===next++&&(row.revision===0?row.operation==='':token(row.operation)));
      last=row.digest;
      head=link(id,row.revision,row.operation,last,head);
    }
    check(next===revision+1&&head===seal&&last===hash(body));
    count++;
  }
  return count;
}

function open(directory){
  let db;
  try{
    check(typeof directory==='string'&&directory.length);
    const dir=path.resolve(directory),file=path.join(dir,'sessions.sqlite3');
    fs.mkdirSync(dir,{mode:0o700,recursive:true});
    ownerOnly(dir,true);
    let fresh=false;
    try{
      fs.closeSync(fs.openSync(file,'wx',0o600));
      fresh=true;
    }catch(error){if(error.code!=='EEXIST')throw error}
    const identity=ownerOnly(file);
    check(fresh||identity.size>0);
    db=new DatabaseSync(file);
    db.exec(`PRAGMA busy_timeout=3000; PRAGMA trusted_schema=OFF;
      PRAGMA foreign_keys=ON; PRAGMA synchronous=FULL; PRAGMA temp_store=MEMORY;`);
    let verifiedVersion,stamp;
    function transact(write,run){
      try{
        ownerOnly(dir,true);
        const stat=ownerOnly(file);
        check(stat.dev===identity.dev&&stat.ino===identity.ino);
        // An external byte change can bypass SQLite's data_version counter.
        // Release old cached pages before checking the on-disk transaction.
        if(stamp!==stat.ctimeNs){
          db.exec('PRAGMA shrink_memory');
          verifiedVersion=undefined;
        }
        db.exec(write?'BEGIN IMMEDIATE':'BEGIN');
        const version=db.prepare('PRAGMA data_version').get().data_version;
        if(fresh){
          for(const sql of schema)db.exec(sql);
          db.exec('PRAGMA user_version=1');
          fresh=false;
        }
        // Only reuse a verified prefix if no other connection has committed.
        if(verifiedVersion!==version)verify(db);
        const value=run();
        db.exec('COMMIT');
        verifiedVersion=version;
        stamp=ownerOnly(file).ctimeNs;
        return value;
      }catch{
        stamp=undefined;
        try{db.exec('ROLLBACK')}catch{}
        throw failure();
      }
    }
    transact(fresh,()=>{});
    const current=db.prepare('SELECT * FROM plays WHERE id=?');
    const receipt=db.prepare('SELECT operation FROM receipts WHERE id=? AND revision=?');
    const create=db.prepare('INSERT INTO plays VALUES(?,?,?,?)');
    const update=db.prepare('UPDATE plays SET revision=?,body=?,seal=? WHERE id=? AND revision=?');
    const append=db.prepare('INSERT INTO receipts VALUES(?,?,?,?)');
    const result=row=>({revision:row.revision,snapshot:JSON.parse(row.body)});
    function publish(id,expected,operation,snapshot,beforeCreate){
      return transact(true,()=>{
        check(token(id));
        const initial=operation==='';
        check(beforeCreate===undefined||typeof beforeCreate==='function');
        if(!initial)check(token(operation)&&Number.isSafeInteger(expected)&&expected>=0&&
          !Object.is(expected,-0)&&expected<Number.MAX_SAFE_INTEGER);
        const revision=expected+1,body=encode(snapshot),row=current.get(id);
        if(row?.revision===revision){
          check(receipt.get(id,revision).operation===operation&&
            isDeepStrictEqual(JSON.parse(row.body),JSON.parse(body)));
          return result(row);
        }
        check(initial?!row:row?.revision===expected);
        // Keep this check and preparation under the same gameplay lock so a
        // duplicate start cannot create settings for an existing campaign.
        if(beforeCreate)beforeCreate();
        const digest=hash(body),seal=link(id,revision,operation,digest,row?.seal??'');
        if(initial)create.run(id,revision,body,seal);
        else check(update.run(revision,body,seal,id,expected).changes===1);
        // The unique operation constraint rolls back the head update on reuse.
        append.run(id,revision,operation,digest);
        return result({revision,body});
      });
    }
    return {
      // Only the local owner can select a single bookmark for re-pairing.
      bookmarks:()=>transact(false,()=>db.prepare('SELECT id,revision FROM plays ORDER BY rowid').all()),
      create:(id,snapshot,beforeCreate)=>publish(id,-1,'',snapshot,beforeCreate),
      read:id=>transact(false,()=>{check(token(id));return result(current.get(id))}),
      // Keep a separate preference commit under the current gameplay lock.
      // The callback cannot alter the schema or the gameplay receipt chain.
      withCurrent(id,run){
        check(token(id)&&typeof run==='function');
        return transact(true,()=>{const row=current.get(id);check(row);return run(result(row))});
      },
      // A trusted adapter can resume its own interrupted two-choice action.
      // This predicate never discloses another operation's identifier.
      hasReceipt:(id,revision,operation)=>transact(false,()=>{
        check(token(id)&&Number.isSafeInteger(revision)&&revision>0&&token(operation));
        return receipt.get(id,revision)?.operation===operation;
      }),
      commit(id,expected,operation,snapshot,guard){
        check(token(operation));
        return publish(id,expected,operation,snapshot,guard);
      },
      close(){if(db){try{db.close()}catch{throw failure()}finally{db=null}}}
    };
  }catch{
    try{db?.close()}catch{}
    throw failure();
  }
}
module.exports={open,verify,ownerOnly};
