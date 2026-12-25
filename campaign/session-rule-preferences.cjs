'use strict';
// Per-campaign menu preferences. These values are never used as game rules.
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');
const {DatabaseSync}=require('node:sqlite');
const {isDeepStrictEqual}=require('node:util');
const {ownerOnly}=require('./session-journal40.cjs');
const Rules=require('../game/optional-rules.js');

const schema=[
  `CREATE TABLE prefs (
    id TEXT PRIMARY KEY, revision INTEGER NOT NULL, body TEXT NOT NULL, seal TEXT NOT NULL
  ) STRICT`,
  `CREATE TABLE receipts (
    id TEXT NOT NULL REFERENCES prefs(id), revision INTEGER NOT NULL,
    operation TEXT NOT NULL, digest TEXT NOT NULL,
    PRIMARY KEY (id, revision), UNIQUE (id, operation)
  ) STRICT`
];
const failure=()=>new Error('Rule preferences unavailable.');
function check(ok){if(!ok)throw failure()}
const token=x=>typeof x==='string'&&/^[a-f0-9]{32}$/.test(x);
const hash=value=>createHash('sha256').update(value).digest('hex');
const seal=(id,revision,operation,digest,previous)=>
  hash(JSON.stringify(['andnd.optional-rules.1',id,revision,operation,digest,previous]));
function encode(value){
  const normalized=Rules.normalize(value);
  return JSON.stringify(normalized);
}
function verify(db){
  check(db.prepare('PRAGMA user_version').get().user_version===1);
  const definitions=db.prepare('SELECT sql FROM sqlite_schema WHERE sql IS NOT NULL ORDER BY name').all();
  check(isDeepStrictEqual(definitions.map(row=>row.sql),schema));
  check(db.prepare('PRAGMA integrity_check').get().integrity_check==='ok');
  check(!db.prepare('PRAGMA foreign_key_check').get());
  const receipts=db.prepare('SELECT * FROM receipts WHERE id=? ORDER BY revision');
  for(const row of db.prepare('SELECT * FROM prefs').iterate()){
    check(token(row.id)&&encode(JSON.parse(row.body))===row.body);
    let head='',next=0,last;
    for(const receipt of receipts.iterate(row.id)){
      check(receipt.revision===next++&&(receipt.revision===0?
        receipt.operation==='':token(receipt.operation)));
      last=receipt.digest;
      head=seal(row.id,receipt.revision,receipt.operation,last,head);
    }
    check(next===row.revision+1&&head===row.seal&&last===hash(row.body));
  }
}
function open(directory){
  let db;
  try{
    check(typeof directory==='string'&&directory.length);
    const dir=path.resolve(directory),file=path.join(dir,'rule-preferences.sqlite3'),
      marker=path.join(dir,'rule-preferences.expected'),markerText='andnd.optional-rules.1\n';
    fs.mkdirSync(dir,{mode:0o700,recursive:true});
    ownerOnly(dir,true);
    let guarded=false;
    try{
      ownerOnly(marker);
      check(fs.readFileSync(marker,'utf8')===markerText);
      guarded=true;
    }catch(error){
      if(error.code!=='ENOENT')throw error;
    }
    let fresh=false;
    if(!guarded){
      try{fs.closeSync(fs.openSync(file,'wx',0o600));fresh=true}
      catch(error){if(error.code!=='EEXIST')throw error}
    }
    const identity=ownerOnly(file);
    check(fresh||identity.size>0);
    db=new DatabaseSync(file);
    db.exec('PRAGMA busy_timeout=3000; PRAGMA trusted_schema=OFF; PRAGMA foreign_keys=ON; PRAGMA synchronous=FULL; PRAGMA temp_store=MEMORY;');
    let version,stamp;
    function transact(write,run){
      try{
        ownerOnly(dir,true);
        if(guarded){ownerOnly(marker);check(fs.readFileSync(marker,'utf8')===markerText)}
        const stat=ownerOnly(file);
        check(stat.dev===identity.dev&&stat.ino===identity.ino);
        if(stamp!==stat.ctimeNs){db.exec('PRAGMA shrink_memory');version=undefined}
        db.exec(write?'BEGIN IMMEDIATE':'BEGIN');
        const next=db.prepare('PRAGMA data_version').get().data_version;
        if(fresh){for(const sql of schema)db.exec(sql);db.exec('PRAGMA user_version=1');fresh=false}
        if(version!==next)verify(db);
        const value=run();
        db.exec('COMMIT');
        version=next;stamp=ownerOnly(file).ctimeNs;
        return value;
      }catch{
        stamp=undefined;
        try{db.exec('ROLLBACK')}catch{}
        throw failure();
      }
    }
    transact(fresh,()=>{});
    if(!guarded){
      try{fs.writeFileSync(marker,markerText,{flag:'wx',mode:0o600,flush:true})}
      catch(error){
        if(error.code!=='EEXIST')throw error;
        ownerOnly(marker);check(fs.readFileSync(marker,'utf8')===markerText);
      }
      guarded=true;
    }
    const current=db.prepare('SELECT * FROM prefs WHERE id=?');
    const receipt=db.prepare('SELECT operation FROM receipts WHERE id=? AND revision=?');
    const insert=db.prepare('INSERT INTO prefs VALUES(?,?,?,?)');
    const update=db.prepare('UPDATE prefs SET revision=?,body=?,seal=? WHERE id=? AND revision=?');
    const append=db.prepare('INSERT INTO receipts VALUES(?,?,?,?)');
    const result=row=>({v:1,revision:row.revision,values:JSON.parse(row.body).values});
    function ensure(id,baseline,starting=false){
      return transact(true,()=>{
        check(token(id));
        const body=encode(baseline),row=current.get(id);
        if(row){
          if(starting)check(row.revision===0&&row.body===body);
          return result(row);
        }
        const digest=hash(body);
        insert.run(id,0,body,seal(id,0,'',digest,''));
        append.run(id,0,'',digest);
        return result({revision:0,body});
      });
    }
    function change(id,expected,operation,selection){
      return transact(true,()=>{
        check(token(id)&&token(operation)&&Number.isSafeInteger(expected)&&expected>=0&&
          !Object.is(expected,-0)&&expected<Number.MAX_SAFE_INTEGER);
        const body=encode(selection),row=current.get(id),revision=expected+1;
        check(row);
        if(row.revision===revision){
          check(receipt.get(id,revision)?.operation===operation&&row.body===body);
          return result(row);
        }
        check(row.revision===expected&&body!==row.body);
        const digest=hash(body);
        check(update.run(revision,body,seal(id,revision,operation,digest,row.seal),id,expected).changes===1);
        append.run(id,revision,operation,digest);
        return result({revision,body});
      });
    }
    return {ensure,prepare:(id,baseline)=>ensure(id,baseline,true),change,
      close(){if(db){try{db.close()}finally{db=null}}}};
  }catch{
    try{db?.close()}catch{}
    throw failure();
  }
}
module.exports={open,verify};
