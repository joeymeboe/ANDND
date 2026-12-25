"""One offline host-bridge test. Requires the local API 35 platform, JDK and Node.

Compile the actual native classes against android.jar. Run those class files on
the desktop with in-memory framework doubles. There is no APK, signing, Android
device, emulator, provider network, production save or real document picker.
"""
from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory
import os
import subprocess

ROOT = Path(__file__).resolve().parents[1]
ANDROID = ROOT / 'android/src/io/joey/briarwick'
PLATFORM = Path(os.environ['ANDROID_HOME']) / 'platforms/android-35/android.jar'
BIN = Path(os.environ['JAVA_HOME']) / 'bin'
PRODUCTION = [ANDROID / name for name in ('AreaDisk.java', 'AreaDocuments.java')]

# These doubles supply the Android method descriptors consumed by the compiled
# classes. Android's filesystem implementation is deliberately never exercised.
DOUBLES = {
    'android.app.Activity': """
public class Activity extends android.content.Context {
 public static final int RESULT_OK=-1, RESULT_CANCELED=0;
 public int code;
 public android.content.Intent last;
 public boolean isFinishing(){return false;}
 public boolean isDestroyed(){return false;}
 public void startActivityForResult(android.content.Intent intent, int code){
   this.code=code; this.last=intent;
 }
}
""",
    'android.content.Context': """
public class Context {
 public final ContentResolver resolver=new ContentResolver();
 public ContentResolver getContentResolver(){return resolver;}
}
""",
    'android.content.ContentResolver': """
import java.io.*;
public class ContentResolver {
 public byte[] data;
 public boolean damage;
 public InputStream openInputStream(android.net.Uri uri){return new ByteArrayInputStream(data);}
 public OutputStream openOutputStream(android.net.Uri uri, String mode){
   if(!"wt".equals(mode))throw new AssertionError();
   return new ByteArrayOutputStream(){
     public void close(){
       data=toByteArray();
       if(damage)data[0]^=1;
     }
   };
 }
}
""",
    'android.content.Intent': """
public class Intent {
 public String action, type, category;
 public boolean local;
 public Intent(String action){this.action=action;}
 public Intent setType(String type){this.type=type; return this;}
 public Intent addCategory(String category){this.category=category; return this;}
 public Intent putExtra(String k, boolean v){local=k.equals("android.intent.extra.LOCAL_ONLY")&&v; return this;}
 public Intent putExtra(String k, String v){return this;}
 public android.net.Uri getData(){return new android.net.Uri();}
 public ClipData getClipData(){return null;}
}
""",
    'android.content.ClipData': 'public class ClipData {}',
    'android.net.Uri': """
public class Uri {
 public String getScheme(){return "content";}
 public String getAuthority(){return "isolated.local";}
}
""",
    'android.provider.DocumentsContract': """
public class DocumentsContract {
 public static boolean isTreeUri(android.net.Uri uri){return false;}
 public static boolean isDocumentUri(android.content.Context c,android.net.Uri uri){return true;}
}
""",
    'android.os.Looper': 'public class Looper {public static Looper getMainLooper(){return new Looper();}}',
    'android.os.Handler': """
public class Handler {
 public Handler(Looper l){}
 public boolean post(Runnable task){task.run();return true;}
}
""",
    'android.util.AtomicFile': 'public class AtomicFile {}',
    'android.webkit.ValueCallback': 'public interface ValueCallback<T> {void onReceiveValue(T val);}',
    'android.webkit.WebView': """
import java.util.concurrent.LinkedBlockingQueue;
public class WebView {
 public final LinkedBlockingQueue<String> scripts=new LinkedBlockingQueue<>();
 public ValueCallback<String> finished;
 public String getUrl(){return "https://appassets.androidplatform.net/ANDND-Play.html";}
 public void evaluateJavascript(String script, ValueCallback<String> done){
   finished=done;scripts.add(script);
 }
}
"""
}

PROBE = r"""
package io.joey.briarwick;
import java.nio.file.*;
import java.util.concurrent.TimeUnit;
import android.app.Activity;
import android.content.Intent;
import android.webkit.WebView;
public class Probe {
 static final Activity host=new Activity();
 static final WebView web=new WebView();
 static final AreaDocuments picker=new AreaDocuments(host,web,web.getUrl());
 static final AreaDisk disk=new AreaDisk(Path.of(".").toFile(),picker);
 static void ok(boolean x){if(!x)throw new AssertionError();}
 static String exchange(String id,String outgoing,String status)throws Exception{
   ok(outgoing==null?disk.pick(id):disk.exportPlay(id,outgoing));
   ok(host.last.action.equals("android.intent.action."+(outgoing==null?"OPEN":"CREATE")+"_DOCUMENT"));
   ok(host.last.local&&host.last.type.equals("application/json")&&
     host.last.category.equals("android.intent.category.OPENABLE"));
   int code=host.code;
   ok(!disk.pick("concurrent"));
   ok(picker.result(code,Activity.RESULT_OK,new Intent("result")));
   String callback=web.scripts.poll(10,TimeUnit.SECONDS);
   if(!("window.areaDocument?.('"+id+"','"+status+"',AreaDisk.take("+code+"))").equals(callback))
     throw new AssertionError("Unexpected picker result for "+id);
   ok(disk.take(code+1)==null);
   String value=disk.take(code);
   ok(value!=null&&disk.take(code)==null);
   web.finished.onReceiveValue(null);
   ok(picker.result(code,Activity.RESULT_OK,new Intent("stale"))&&web.scripts.isEmpty());
   Files.writeString(Path.of(id+".script"),callback);
   return value;
 }
 static void run()throws Exception{
   host.resolver.data=Files.readAllBytes(Path.of("pack.json"));
   Files.writeString(Path.of("picked.json"),exchange("pack",null,"ok"));
   String backup=Files.readString(Path.of("backup.json"));
   ok(exchange("backup",backup,"ok").isEmpty());
   Files.writeString(Path.of("returned.json"),exchange("restore",null,"ok"));
   host.resolver.damage=true;
   ok(exchange("corrupt",backup,"error").isEmpty());
   host.resolver.data=new byte[AreaDisk.LIMIT+1];
   ok(exchange("large",null,"error").isEmpty());
   host.resolver.data=new byte[]{(byte)0xc3,0x28};
   ok(exchange("utf8",null,"error").isEmpty());
   System.out.println("PASS local-only document intent, callback IDs, single consumption, stale result, export readback, damaged export, oversized input and malformed UTF-8.");
 }
 public static void main(String[] args){
   try{run();System.exit(0);}catch(Throwable t){t.printStackTrace();System.exit(1);}
 }
}
"""


def main():
    with TemporaryDirectory(prefix='andnd-documents-') as folder:
        tmp = Path(folder)
        runner = ROOT / 'tests/production-native.cjs'

        def run(*args):
            subprocess.run(args, cwd=tmp, check=True, timeout=40)

        native, fixtures = tmp / 'native', tmp / 'fixtures'
        native.mkdir()
        fixtures.mkdir()
        flags = ['-J-XX:-UseContainerSupport', '--release', '11', '-encoding', 'UTF-8']
        run(BIN/'javac', *flags, '-d', native, '-cp', PLATFORM, *PRODUCTION)
        print('PASS native API 35 compilation with local JDK. JVM framework doubles below.', flush=True)
        for file in PRODUCTION:
            print(file.name, sha256(file.read_bytes()).hexdigest(), flush=True)
        java = {'io.joey.briarwick.Probe': PROBE, **DOUBLES}
        sources = []
        for name, body in java.items():
            path = tmp / (name.replace('.', '/') + '.java')
            path.parent.mkdir(exist_ok=True, parents=True)
            package = '' if name.endswith('.Probe') else 'package ' + name.rpartition('.')[0] + ';\n'
            path.write_text(package + body)
            sources.append(path)
        run(BIN/'javac', *flags, '-cp', native, '-d', fixtures, *sources)
        run('node', runner, 'prepare')
        run(BIN/'java', '-XX:-UseContainerSupport', '-cp', os.pathsep.join(map(str, (native, fixtures))),
            'io.joey.briarwick.Probe')
        run('node', runner, 'verify')


if __name__ == '__main__':
    main()
