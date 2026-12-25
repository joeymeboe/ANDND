"""Exercise the real DMFolder bridge against an in-memory Android picker and filesystem.

Run with a local JDK on PATH. ANDROID_HOME optionally adds an SDK 35 type check.
No app build, device, external provider, credentials or player state is used.
"""
import os
from pathlib import Path
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / 'android/src/io/joey/briarwick'
STUBS = {
    'android.webkit.JavascriptInterface': 'public @interface JavascriptInterface {}',
    'android.webkit.WebView': '''
public class WebView {
    public String url="game", event;
    public String getUrl(){ return url; }
    public void evaluateJavascript(String js, Object cb){
        if(event!=null)throw new AssertionError("extra callback");
        event=js;
    }
}''',
    'android.os.Looper': 'public class Looper { public static Looper getMainLooper(){return null;} }',
    'android.os.Handler': '''
import java.util.concurrent.*;
public class Handler {
    public static BlockingQueue<Runnable> posted=new LinkedBlockingQueue<>();
    public Handler(Looper looper){}
    public boolean post(Runnable run){ return posted.offer(run); }
}''',
    'android.os.CancellationSignal': '''
public class CancellationSignal {
    volatile boolean canceled;
    public boolean isCanceled(){return canceled;}
    public void cancel(){canceled=true;}
    public void throwIfCanceled(){if(canceled)throw new RuntimeException();}
}''',
    'android.os.Environment': '''
public class Environment {
    public static boolean isExternalStorageEmulated(){return true;}
    public static java.io.File getExternalStorageDirectory(){return new java.io.File("/storage/emulated/0");}
}''',
    'android.net.Uri': '''
public class Uri {
    public String kind, authority="com.android.externalstorage.documents", id;
    public Uri(String kind,String id){this.kind=kind;this.id=id;}
    public String getScheme(){return "content";}
    public String getAuthority(){return authority;}
    public boolean equals(Object obj){
        if(!(obj instanceof Uri))return false;
        Uri that=(Uri)obj;
        return that.id.equals(id)&&that.kind.equals(kind)&&that.authority.equals(authority);
    }
    public int hashCode(){return id.hashCode();}
}''',
    'android.app.Activity': '''
import android.content.*;
public class Activity {
    public static final int RESULT_CANCELED=0, RESULT_OK=-1;
    public int code;
    public ContentResolver resolver=new ContentResolver();
    public ContentResolver getContentResolver(){return resolver;}
    public boolean isFinishing(){return false;}
    public boolean isDestroyed(){return false;}
    public void startActivityForResult(Intent request,int id){
        if(!request.local||request.flags!=3||!Intent.ACTION_OPEN_DOCUMENT_TREE.equals(request.action))
            throw new AssertionError("picker contract");
        code=id;
    }
}''',
    'android.content.Intent': '''
import android.net.Uri;
public class Intent {
    public static final int FLAG_GRANT_READ_URI_PERMISSION=1,FLAG_GRANT_WRITE_URI_PERMISSION=2;
    public static final String ACTION_OPEN_DOCUMENT_TREE="tree",EXTRA_LOCAL_ONLY="local";
    public String action; public Uri data; public boolean local; public int flags;
    public Intent(String name){action=name;}
    public Intent putExtra(String name,boolean v){local=v && "local".equals(name);return this;}
    public Intent addFlags(int mask){flags|=mask;return this;}
    public int getFlags(){return flags;}
    public Object getClipData(){return null;}
    public Uri getData(){return data;}
}''',
    'android.provider.DocumentsContract': '''
import android.net.Uri;
import android.content.ContentResolver;
public class DocumentsContract {
    public static final String EXTRA_LOADING="loading",EXTRA_ERROR="error";
    public static class Document {
        public static final String COLUMN_DOCUMENT_ID="id",COLUMN_DISPLAY_NAME="name",COLUMN_MIME_TYPE="mime",COLUMN_FLAGS="flags",MIME_TYPE_DIR="dir";
        public static final int FLAG_SUPPORTS_WRITE=2,FLAG_DIR_SUPPORTS_CREATE=8,FLAG_VIRTUAL_DOCUMENT=512,FLAG_PARTIAL=8192;
    }
    public static boolean isTreeUri(Uri u){return u.kind.equals("tree");}
    public static Uri buildTreeDocumentUri(String auth,String id){return new Uri("tree",id);}
    public static String getTreeDocumentId(Uri u){return u.id;}
    public static String getDocumentId(Uri u){return u.id;}
    public static Uri buildDocumentUriUsingTree(Uri u,String id){return new Uri("doc",id);}
    public static Uri buildChildDocumentsUriUsingTree(Uri u,String id){return new Uri("list",id);}
    public static Uri createDocument(ContentResolver r,Uri root,String mime,String name){
        if(!"text/plain".equals(mime)||!"ANDND-ask.txt".equals(name))throw new AssertionError();
        r.files.put(name,new byte[0]);
        return new Uri("doc",root.id+"/"+name);
    }
}''',
    'android.database.Cursor': '''
import java.util.*;
public class Cursor implements AutoCloseable {
    public final List<String[]> rows=new ArrayList<>();
    int index=-1;
    public boolean moveToFirst(){index=-1;return moveToNext();}
    public boolean moveToNext(){return ++index<rows.size();}
    public String getString(int i){return rows.get(index)[i];}
    public int getInt(int i){return Integer.parseInt(getString(i));}
    public boolean isNull(int i){return getString(i)==null;}
    public Cursor getExtras(){return this;}
    public boolean getBoolean(String key){return false;}
    public boolean containsKey(String key){return false;}
    public void close(){}
}''',
    'android.content.ContentResolver': '''
import android.database.Cursor;
import android.net.Uri;
import android.os.*;
import java.util.*;
public class ContentResolver {
    public static final String SCHEME_CONTENT="content";
    public boolean revoked,duplicate,subpath,alias,partial,vanished;
    public String replyMime="text/plain",replyRoot="/storage/emulated/0",writeRoot="/storage/emulated/0";
    public Map<String,byte[]> files=new HashMap<>();
    public Cursor query(Uri u,String[] columns,String a,String[] b,String c,CancellationSignal signal){
        if(revoked)throw new SecurityException();
        Cursor cr=new Cursor();
        if(u.kind.equals("doc"))cr.rows.add(new String[]{u.id,"Link","dir","8"});
        else for(String name:files.keySet()){
            String flags=partial&&name.equals("ANDND-reply.txt")?"8194":"2";
            cr.rows.add(new String[]{u.id+(subpath?"/other/":"/")+name,name,
                    name.equals("ANDND-reply.txt")?replyMime:"text/plain",flags});
            if(duplicate)cr.rows.add(cr.rows.get(0));
        }
        return cr;
    }
    public ParcelFileDescriptor openFileDescriptor(Uri u,String mode,CancellationSignal signal) throws java.io.FileNotFoundException {
        String name=u.id.substring(u.id.lastIndexOf('/')+1);
        if(vanished&&name.equals("ANDND-reply.txt"))throw new java.io.FileNotFoundException();
        if(!files.containsKey(name) || (!mode.equals("r")&&(!mode.equals("rw")||!name.equals("ANDND-ask.txt"))))
            throw new AssertionError("unexpected file access");
        String base=mode.equals("rw")?writeRoot:name.equals("ANDND-reply.txt")?replyRoot:"/storage/emulated/0";
        return new ParcelFileDescriptor(this,name,alias?"/elsewhere":base+"/"+u.id.substring(8));
    }
}''',
    'android.os.ParcelFileDescriptor': '''
import java.io.FileDescriptor;
import android.content.ContentResolver;
public class ParcelFileDescriptor implements AutoCloseable {
    public static ParcelFileDescriptor active;
    final FileDescriptor fd=new FileDescriptor();
    public ContentResolver resolver; public String name,path; public int position;
    public ParcelFileDescriptor(ContentResolver r,String name,String path){
        this.resolver=r;this.name=name;this.path=path;active=this;
    }
    public FileDescriptor getFileDescriptor(){return fd;}
    public int getFd(){return 5;}
    public byte[] bytes(){return resolver.files.get(name);}
    public void resize(int n){resolver.files.put(name,java.util.Arrays.copyOf(bytes(),n));}
    public void close(){active=null;}
}''',
    'android.system.StructStat': '''
public class StructStat { public int st_mode,st_nlink=1;public long st_size; }''',
    'android.system.OsConstants': '''
public class OsConstants {
    public static final int SEEK_SET=0;
    public static boolean S_ISREG(int mode){return mode==0;}
}''',
    'android.system.ErrnoException': 'public class ErrnoException extends Exception {}',
    'android.system.Os': '''
import java.io.FileDescriptor;
import static android.os.ParcelFileDescriptor.active;
public class Os {
    public static String readlink(String p){return active.path;}
    public static StructStat fstat(FileDescriptor fd){StructStat s=new StructStat();s.st_size=active.bytes().length;return s;}
    public static void lseek(FileDescriptor fd,int offset,int kind){active.position=offset;}
    public static void ftruncate(FileDescriptor fd,int n){active.resize(n);}
    public static void fsync(FileDescriptor fd){}
    public static int read(FileDescriptor fd,byte[] bytes,int off,int len){
        int size=Math.min(19,Math.min(len,active.bytes().length-active.position));
        System.arraycopy(active.bytes(),active.position,bytes,off,size);
        active.position+=size;return size;
    }
    public static int write(FileDescriptor fd,byte[] bytes,int off,int len){
        int size=Math.min(13,len);
        if(active.bytes().length<active.position+size)active.resize(active.position+size);
        System.arraycopy(bytes,off,active.bytes(),active.position,size);
        active.position+=size;return size;
    }
}'''
}

HARNESS = '''
package io.joey.briarwick;
import android.app.Activity;
import android.content.*;
import android.net.Uri;
import android.os.Handler;
import android.webkit.WebView;
import java.util.concurrent.TimeUnit;

public class Test {
    static final Activity host=new Activity();
    static final WebView view=new WebView();
    static final ContentResolver disk=host.resolver;
    static final DMFolder api=new DMFolder(host,view,"game");
    static final String path="primary:Documents/Link",ask="ANDND-ask.txt",reply="ANDND-reply.txt";
    static final String first="aB9_".repeat(15),shorter="Y-".repeat(20),body="Qd".repeat(8192);
    static void check(boolean pass){if(!pass)throw new AssertionError();}
    static void pump() throws Exception {
        Runnable next=Handler.posted.poll(3,TimeUnit.SECONDS);
        check(next!=null);next.run();
    }
    static void event(String expected){
        if(!expected.equals(view.event))throw new AssertionError("callback mismatch");
        view.event=null;
    }
    static void done(String id,String status,String value)throws Exception{
        pump();event("window.dmFolderDone?.('"+id+"','"+status+"','"+value+"')");
    }
    static void pick(String name,String status)throws Exception{
        check(api.choose()&&!api.choose());pump();api.pause();
        int code=host.code;
        check(code>=2000&&code<4000&&!api.ready());
        Intent intent=new Intent("").addFlags(3);
        intent.data=new Uri("tree",name);
        if(name.equals("other")){intent.data.id=path;intent.data.authority="other";}
        check(api.result(code-1,Activity.RESULT_OK,intent)||code==2000);
        check(api.result(code,name.equals("cancel")?Activity.RESULT_CANCELED:Activity.RESULT_OK,intent));
        check(api.result(code,Activity.RESULT_CANCELED,null));
        check(view.event==null);api.resume();
        if(view.event==null)pump();
        event("window.dmFolderPicked?.('"+status+"')");
        check(api.ready()==status.equals("ok"));
    }
    public static void main(String[] args)throws Exception {
        try {
            check(!api.choose()&&!api.ready());
            api.loaded("game");api.resume();
            check(!api.result(501,0,null)&&!api.result(4000,0,null));
            pick("cancel","cancel");pick("other","GRANT");pick("primary:","GRANT");
            pick("primary:docs/../Link","GRANT");pick("primary:docs//Link","GRANT");
            pick(path,"ok");
            for(String id:new String[]{null,"","UPPER","a'","a-","a".repeat(49)})check(!api.read(id));
            for(String value:new String[]{null,"","a".repeat(39),body+"a",first+"'",first+"=",first+"\u00e9"})check(!api.write("abc",value));
            check(api.read("a")&&!api.read("a")&&!api.choose());done("a","empty","");
            check(api.write("one",first));done("one","ok","");
            check(new String(disk.files.get(ask)).equals(first));
            disk.files.put(reply,first.getBytes());
            check(api.write("two",shorter));done("two","ok","");
            check(new String(disk.files.get(ask)).equals(shorter));
            check(api.read("stale"));done("stale","empty","");
            String scratch=".andnd-"+"f".repeat(40);
            disk.files.put(scratch,shorter.getBytes());
            check(api.read("duringrename"));done("duringrename","empty","");
            disk.files.remove(scratch);
            disk.files.put(reply,new byte[0]);
            check(api.read("publishing"));done("publishing","empty","");
            disk.partial=true;
            check(api.read("partial"));done("partial","empty","");
            disk.partial=false;disk.vanished=true;
            check(api.read("renamed"));done("renamed","empty","");
            disk.vanished=false;
            disk.files.put(reply,body.getBytes());
            check(api.read("reply1"));done("reply1","ok",body);
            check(new String(disk.files.get(ask)).equals(shorter));
            api.pause();check(!api.ready()&&!api.read("b"));api.resume();check(api.ready());
            check(api.read("c"));api.forget();pump();check(view.event==null&&!api.ready());
            pick(path,"ok");check(api.read("d"));api.invalidate();pump();
            check(!api.ready()&&view.event==null&&!api.choose());api.loaded("game");
            disk.duplicate=true;pick(path,"FLAGS");disk.duplicate=false;
            disk.subpath=true;pick(path,"DOCUMENT");disk.subpath=false;
            disk.alias=true;pick(path,"LOCATION");disk.alias=false;
            disk.files.put("other.txt",first.getBytes());pick(path,"EXTRA");disk.files.remove("other.txt");
            disk.replyMime="text/html";pick(path,"TYPE");
            disk.replyMime="application/octet-stream";
            disk.files.put(ask,"A".repeat(138).getBytes());
            disk.files.put(reply,"B".repeat(254).getBytes());
            for(String root:new String[]{"/mnt/user/0/emulated/0","/mnt/pass_through/0/emulated/0",
                    "/mnt/runtime/read/emulated/0","/mnt/runtime/default/emulated/0","/data/media/0"}){
                disk.replyRoot=root;pick(path,"ok");
                check(api.write("probe",first));done("probe","ok","");
                check(api.read("old"));done("old","empty","");
                disk.files.put(reply,shorter.getBytes());
                check(api.read("fresh"));done("fresh","ok",shorter);
                disk.files.put(reply,"B".repeat(254).getBytes());
            }
            for(String root:new String[]{"/mnt/user/1/emulated/0","/mnt/pass_through/0/emulated/1",
                    "/data/media/10","/data/media/0/other","/elsewhere/storage/emulated/0"}){
                disk.replyRoot=root;pick(path,"LOCATION");
            }
            disk.replyRoot="/storage/emulated/0";disk.replyMime="text/plain";
            pick(path,"ok");disk.writeRoot="/data/media/0";
            check(api.write("strict",shorter));done("strict","LOCATION","");
            check(new String(disk.files.get(ask)).equals(first));
            disk.writeRoot="/storage/emulated/0";disk.files.put(ask,shorter.getBytes());
            System.out.println("PASS prefilled folder, binary reply metadata, same-user read mounts, stale exclusion, wrong roots and noncanonical writes refused");
            pick(path,"ok");disk.revoked=true;check(api.read("e"));done("e","FOLDER","");
            check(!api.ready());disk.revoked=false;
            pick(path,"ok");disk.files.put(reply,(first+"';").getBytes());check(api.read("f"));done("f","CONTENT","");
            disk.files.put(reply,(body+"Z").getBytes());pick(path,"FILE");
            disk.files.remove(reply);pick(path,"ok");
            disk.alias=true;check(api.write("g",first));done("g","LOCATION","");
            check(new String(disk.files.get(ask)).equals(shorter));disk.alias=false;
            pick(path,"ok");check(api.read("h"));api.pause();pump();check(view.event==null);
            api.resume();event("window.dmFolderDone?.('h','INTERRUPTED','')");
            check(!api.ready());
            check(api.choose());pump();int previous=host.code;api.pause();api.invalidate();
            api.result(previous,Activity.RESULT_CANCELED,null);api.resume();check(view.event==null);
            System.out.println("PASS local picker, replay boundaries, fixed-file I/O and refusal cases");
            System.exit(0);
        } catch(Throwable failure){failure.printStackTrace();System.exit(1);}
    }
}
'''


def run():
    with tempfile.TemporaryDirectory() as name:
        root = Path(name)
        if os.getenv('ANDROID_HOME'):
            sdk = Path(os.environ['ANDROID_HOME']) / 'platforms/android-35/android.jar'
            subprocess.run(['javac', '--release', '11', '-classpath', str(sdk),
                            '-sourcepath', str(ROOT/'android/src'), '-d', str(root/'sdk'),
                            str(SRC/'DMFolder.java'), str(SRC/'MainActivity.java')], check=True)
        for key, source in STUBS.items():
            package, cls = key.rsplit('.', 1)
            (root / (cls + '.java')).write_text(f'package {package};\n{source}')
        (root/'Test.java').write_text(HARNESS)
        subprocess.run(['javac', '--release', '11', '-d', str(root), str(SRC/'DMFolder.java'),
                        *map(str,root.glob('*.java'))], check=True)
        subprocess.run(['java','-cp',str(root),'io.joey.briarwick.Test'], timeout=20,check=True)


if __name__ == '__main__':
    run()
