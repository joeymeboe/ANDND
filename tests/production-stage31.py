"""Exercise actual UpdateStore under a per-process single-file limit.

Only the child JVM gets a file ceiling. No volume is filled. Archives are
pinned read-only inputs. The framework, installed version and signing match
are test doubles. Temporary files include real synthetic vault generations.
"""
from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory
import os
import resource
import signal
import subprocess

ROOT = Path(__file__).resolve().parents[1]
BASE = ROOT / 'android/src/io/joey/briarwick'
JDK = Path(os.environ['JAVA_HOME']) / 'bin'
API = Path(os.environ['ANDROID_HOME']) / 'platforms/android-35/android.jar'
PACKAGES = {30:'d5214bafbd48fd1c79a87639872b670968d754e6b5fbcfb7301cd98b3625cb55',
            31:'dcf2c9d40940bdcd34e3ce4921921d3d7875d5e69a8e51dbe0d680550d7c7b9b'}

# Compile the unmodified production classes against API 35 first. These doubles
# provide only the descriptors reached by the single-document staging path.
DOUBLES = {
'android.content.ContentProvider':'''public class ContentProvider {
 public Context context;
 public Context getContext(){return context;}
}''',
'android.content.ContentValues':'public class ContentValues {}',
'android.os.ParcelFileDescriptor':'''public class ParcelFileDescriptor {
 public java.io.File opened;
 public static ParcelFileDescriptor open(java.io.File f,int flags){
   if(flags!=0x10000000 || !f.isFile())throw new AssertionError();
   ParcelFileDescriptor fd=new ParcelFileDescriptor(); fd.opened=f; return fd;
 }
}''',
'android.database.MatrixCursor':'''public class MatrixCursor implements Cursor {
 public final java.util.ArrayList<Object> row=new java.util.ArrayList<>();
 public MatrixCursor(String[] columns){}
 public class RowBuilder {public RowBuilder add(Object obj){row.add(obj);return this;}}
 public RowBuilder newRow(){return new RowBuilder();}
 public void close(){}
 public boolean moveToNext(){return true;}
 public String getString(int i){return (String)row.get(i);}
 public long getLong(int i){return (long)row.get(i);}
 public int getInt(int i){return (int)row.get(i);}
 public boolean isNull(int i){return row.get(i)==null;}
}''',
'android.os.Build': 'public class Build {public static class VERSION {public static int SDK_INT=35;}}',
'android.net.Uri': '''public class Uri {
 public final java.io.File f;
 public Uri(String path){f=new java.io.File(path);}
 public static Uri parse(String s){return new Uri(s);}
 public String getAuthority(){return "fixture";}
 public String toString(){return "content://fixture/"+f.getName();}
}''',
'android.util.Base64': '''public class Base64 {
 public static String encodeToString(byte[] data,int flags){return java.util.Base64.getEncoder().encodeToString(data);}
}''',
'android.content.pm.Signature':'public class Signature {}',
'android.content.pm.SigningInfo':'''public class SigningInfo {
 static final Signature same=new Signature();
 public Signature[] getApkContentsSigners(){return new Signature[]{same};}
}''',
'android.content.pm.PackageInfo':'''public class PackageInfo {
 public String packageName="io.joey.briarwick", versionName;
 public SigningInfo signingInfo=new SigningInfo();
 public int versionCode;
 public PackageInfo(int n){versionCode=n;versionName="0."+n;}
 public long getLongVersionCode(){return versionCode;}
}''',
'android.content.pm.PackageManager':'''public class PackageManager {
 public static class NameNotFoundException extends Exception {}
 public PackageInfo getPackageInfo(String app,int flags){return new PackageInfo(29);}
 public long prior, latest;
 public int inspected;
 public PackageInfo getPackageArchiveInfo(String p,int flags){
   inspected++;
   long n=new java.io.File(p).length();
   if(n==prior)return new PackageInfo(30);
   if(n==latest)return new PackageInfo(31);
   throw new AssertionError("inspection of torn data");
 }
}''',
'android.content.SharedPreferences':'''public interface SharedPreferences {
 boolean getBoolean(String k,boolean v);
 long getLong(String k,long v);
 String getString(String k,String v);
 Editor edit();
 interface Editor {Editor putBoolean(String k,boolean v); Editor remove(String k); Editor putString(String k,String v); Editor putLong(String k,long n); boolean commit();}
}''',
'android.database.Cursor':'''public interface Cursor extends java.io.Closeable {
 boolean moveToNext(); String getString(int i); boolean isNull(int i); long getLong(int i); int getInt(int i);
}''',
'android.content.ContentResolver':'''import java.io.*;
import android.database.Cursor;
import android.net.Uri;
public class ContentResolver {
 public long written;
 public File part;
 public InputStream openInputStream(Uri u)throws IOException{
   return new FileInputStream(u.f){
     public void close()throws IOException{written=part.length();super.close();}
   };
 }
 public Cursor query(Uri u,String[] columns,String selection,String[] args,String order){
   return new Cursor(){
     boolean once=true;
     public boolean moveToNext(){boolean yes=once;once=false;return yes;}
     public int getInt(int i){return 0;}
     public String getString(int i){return u.f.getName();}
     public long getLong(int i){return i==2?u.f.length():1;}
     public boolean isNull(int i){return false;}
     public void close(){}
   };
 }
}''',
'android.content.Context':'''import android.content.pm.PackageManager;
public class Context {
 public PackageManager pm=new PackageManager();
 public ContentResolver resolver=new ContentResolver();
 public SharedPreferences prefs;
 public java.io.File dir;
 public Context getApplicationContext(){return this;}
 public SharedPreferences getSharedPreferences(String s,int mode){return prefs;}
 public ContentResolver getContentResolver(){return resolver;}
 public java.io.File getNoBackupFilesDir(){return dir;}
 public PackageManager getPackageManager(){return pm;}
 public String getPackageName(){return "io.joey.briarwick";}
}'''
}

PROBE = r'''import android.content.*;
import android.net.Uri;
import java.nio.file.*;
import java.util.*;
import java.security.MessageDigest;
class StageProbe {
 static class Prefs implements SharedPreferences {
   Map<String,Object> disk=new HashMap<>(), live=new HashMap<>();
   boolean fail,apply;
   public boolean getBoolean(String k,boolean v){return (boolean)live.getOrDefault(k,v);}
   public long getLong(String s,long d){return (long)live.getOrDefault(s,d);}
   public String getString(String s,String d){return (String)live.getOrDefault(s,d);}
   public Editor edit(){
     return new Editor(){
       final Map<String,Object> next=new HashMap<>();
       public Editor remove(String k){next.put(k,null);return this;}
       public Editor putBoolean(String k,boolean v){next.put(k,v);return this;}
       public Editor putString(String k,String v){next.put(k,v);return this;}
       public Editor putLong(String k,long v){next.put(k,v);return this;}
       public boolean commit(){
         if(!fail||apply)next.forEach((k,v)->{if(v==null)live.remove(k);else live.put(k,v);});
         if(fail)return false;
         disk=new HashMap<>(live);return true;
       }
     };
   }
   void restart(){live=new HashMap<>(disk);fail=false;}
 }
 static void orphan(Path file)throws Exception{
   if(!Files.exists(file))Files.writeString(file,"abandoned");
   check(file.toFile().setReadOnly());
 }
 static void cleanup(UpdateStore u)throws Exception{
   Path dir=u.app.dir.toPath(),a=dir.resolve("ready.apk"),b=dir.resolve("ready-other.apk");
   Path active=UpdateStore.readyFile(u.app).toPath();
   boolean empty=u.pending()==null;
   if(empty||!active.equals(a))orphan(a);
   if(empty||!active.equals(b))orphan(b);
   orphan(u.resolver.part.toPath());
   u.cleanup();
   check(!u.resolver.part.exists()&&Files.readString(dir.resolve("other.apk")).equals("leave"));
   check(Files.exists(a)==(!empty&&active.equals(a))&&Files.exists(b)==(!empty&&active.equals(b)));
 }
 static void check(boolean ok){if(!ok)throw new AssertionError();}
 static void equal(UpdateStore u,Uri src)throws Exception{
   check(Arrays.equals(Files.readAllBytes(UpdateStore.readyFile(u.app).toPath()),Files.readAllBytes(src.f.toPath())));
   check(!u.resolver.part.exists());
 }
 static void verify(UpdateStore u,Uri src,String version)throws Exception{
   equal(u,src);
   check(version.equals(u.pending()));
   UpdateFile provider=new UpdateFile();provider.context=u.app;
   check(provider.openFile(UpdateFile.URI,"r").opened.equals(UpdateStore.readyFile(u.app)));
   try(android.database.Cursor row=provider.query(UpdateFile.URI,null,null,null,null)){
     check(row.moveToNext()&&row.getLong(1)==src.f.length()&&row.getString(0).equals("ANDND.apk"));
   }
   String hash=Base64.getEncoder().encodeToString(MessageDigest.getInstance("SHA-256").digest(Files.readAllBytes(UpdateStore.readyFile(u.app).toPath())));
   check(hash.equals(u.prefs.getString("digest","")));
   check(src.toString().equals(u.prefs.getString("source","")));
 }
 public static void main(String[] arg)throws Exception {
   Uri old=new Uri(arg[0]), candidate=new Uri(arg[1]);
   boolean metadata=!arg[2].equals("stage");
   Context c=new Context(); Prefs p=new Prefs(); c.prefs=p;
   c.dir=Files.createDirectory(Path.of(arg[2])).toFile();
   c.resolver.part=Path.of(arg[2],"checking.apk").toFile();
   c.pm.prior=old.f.length(); c.pm.latest=candidate.f.length();
   UpdateStore u=new UpdateStore(c);
   Files.writeString(c.dir.toPath().resolve("other.apk"),"leave");
   cleanup(u);
   check(p.edit().putString("unrelated","keep").commit());
   check(u.scan(old,false)==UpdateStore.Result.READY);
   check(UpdateStore.readyFile(c).getName().equals("ready.apk"));
   check(p.edit().remove("alternate").commit()); // Legacy receipt
   p.restart();u=new UpdateStore(c);cleanup(u);
   verify(u,old,"0.30");
   if(metadata){
     p.fail=true;p.apply=arg[2].equals("applied");
     check(u.scan(candidate,false)==UpdateStore.Result.UNREADABLE);
     verify(u,old,"0.30");
     p.restart();u=new UpdateStore(c);cleanup(u);
     verify(u,old,"0.30");
     System.out.println("PASS False preferences commit ("+arg[2]+" in memory), rollback persistence unavailable. Live and cold label, bytes, digest, provider and size agree with 0.30.");
   }else{
     Map<String,Object> before=new HashMap<>(p.disk);
     check(u.scan(candidate,false)==UpdateStore.Result.UNREADABLE);
     check(c.resolver.written==c.pm.latest-1 && c.pm.inspected==1);
     verify(u,old,"0.30");check(p.disk.equals(before));
     System.out.println("LIMIT");System.out.flush();
     check(System.in.read()=='y');
   }
   check(u.scan(candidate,false)==UpdateStore.Result.READY);
   check(c.resolver.written==c.pm.latest);
   p.restart();
   u=new UpdateStore(c);verify(u,candidate,"0.31");
   check(UpdateStore.readyFile(c).getName().equals("ready-other.apk"));
   check(!Files.exists(c.dir.toPath().resolve("ready.apk")));
   cleanup(u);verify(u,candidate,"0.31");
   check(p.getString("unrelated","").equals("keep"));
   try(var files=Files.list(c.dir.toPath())){check(files.count()==2);}
   System.out.println("PASS "+arg[2]+" retry committed 0.31 exactly once. Cold bytes, digest, source and label agree. No checking file.");
 }
}'''

VAULT = r'''const {Area:A,AreaStore:V,AreaPlay:P,area,disk}=require(process.argv[1]);
const fs=require('node:fs'),a=require('node:assert/strict');
const key=require('node:crypto').createHash('sha256').update(V.key).digest('hex');
const names=[0,1].map(i=>'campaign-v1/'+key+'-'+i+'.json'),out='ANDND-play.json';
(async()=>{
 const d=disk();
 if(process.argv[2]==='prepare'){
   const v=V.open(d);
   v.commit(V.add(V.add(v.data,V.fresh(area)),V.fresh(area)));
   v.send(P.request(area,v.current.play,{verb:'switch'}));
   fs.mkdirSync('campaign-v1');
   names.forEach((p,i)=>fs.writeFileSync(p,d.rows[i]));
   fs.writeFileSync(out,await V.backup(v.current));
 }else names.forEach((p,i)=>d.rows[i]=fs.readFileSync(p,'utf8'));
 const v=V.open(d);
 a.equal(v.data.slots.length,2);a.equal(v.current.play.revision,1);
 a.deepEqual(await V.restore(fs.readFileSync(out,'utf8'),undefined,[area]),v.current);
})().catch(e=>{console.error(e.name);process.exitCode=1});'''


def fingerprint(files):
    return [sha256(f.read_bytes()).hexdigest() for f in files]


def exercise(folder):
    def run(*args):
        subprocess.run(args, cwd=folder, check=True, timeout=35)
    def vault(step):
        run('node', '-e', VAULT, ROOT/'tests/area-lib.cjs', step)

    archives = [ROOT/f'ANDND-0.{code}.apk' for code in PACKAGES]
    assert fingerprint(archives) == list(PACKAGES.values())
    old, new = [f.stat().st_size for f in archives]
    native = folder/'native'
    stubs = folder/'fixtures'
    flags = ['-J-XX:-UseContainerSupport','--release','11','-encoding','UTF-8']
    production = [BASE/'UpdateStore.java',BASE/'InstallerPolicy.java',BASE/'UpdateFile.java']
    run(JDK/'javac', *flags, '-cp', API, '-d', native, *production)
    sources = []
    for name, text in {**DOUBLES, 'io.joey.briarwick.StageProbe':PROBE}.items():
        path = folder/(name.replace('.','/')+'.java')
        path.parent.mkdir(parents=True,exist_ok=True)
        path.write_text('package '+name.rpartition('.')[0]+';\n'+text)
        sources.append(path)
    run(JDK/'javac', *flags, '-cp', native, '-d', stubs, *sources)
    vault('prepare')
    marker = folder/'unrelated.txt'
    marker.write_bytes(b'leave in place')
    keep = [marker, *archives, *sorted((folder/'campaign-v1').glob('*.json')), folder/'ANDND-play.json']
    before = fingerprint(keep)
    assert len(keep) == 6
    java = [JDK/'java','-XX:-UseContainerSupport','-XX:-UsePerfData','-cp',os.pathsep.join(map(str,(native,stubs))),
            'io.joey.briarwick.StageProbe', *archives]

    def constrain():
        signal.signal(signal.SIGXFSZ, signal.SIG_IGN)
        resource.setrlimit(resource.RLIMIT_FSIZE, (new-1,new+1))
    print('API 35 compile. UpdateStore InstallerPolicy UpdateFile SHA256', *fingerprint(production), flush=True)
    with subprocess.Popen([*java,'stage'], cwd=folder, text=True, stdout=subprocess.PIPE,
                          stdin=subprocess.PIPE, preexec_fn=constrain) as child:
        if child.stdout.readline().strip() != 'LIMIT':
            child.kill()
            raise RuntimeError('partial write not observed')
        try:
            assert fingerprint(keep)==before
            print(f'PASS {new-1} bytes written. UNREADABLE preserved full {old}-byte 0.30 and metadata, removed partial copy.')
            assert resource.prlimit(child.pid, resource.RLIMIT_FSIZE, (new+1,new+1))==(new-1,new+1)
            text,_=child.communicate('y',timeout=20)
            assert child.returncode==0
            print(f'CAP {new+1} for {new}-byte candidate.',text.strip(),flush=True)
        finally:
            if child.poll() is None:
                child.kill()
    assert fingerprint(keep)==before
    run(*java,'applied')
    assert fingerprint(keep)==before
    run(*java,'unchanged')
    assert fingerprint(keep)==before
    vault('verify')
    print('PASS Both real input files unchanged. Synthetic generations, two plays, restored export and unrelated file unchanged.')
    print('SCOPE JVM per-file ceiling. No volume fill, install, real framework, device, provider or live save.')


if __name__ == '__main__':
    if not __debug__:
        raise RuntimeError('enable checks')
    with TemporaryDirectory() as folder:
        exercise(Path(folder))
