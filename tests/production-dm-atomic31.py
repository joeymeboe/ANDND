"""JVM interruption around a genuine AreaDisk write. No Android process or APK."""
from pathlib import Path
from tempfile import TemporaryDirectory
from runpy import run_path
import subprocess
here=Path(__file__).resolve().parent
native=run_path(str(here/'production-native.py'))
ATOMIC="""
package android.util;
import java.io.*;
import java.nio.file.*;
public class AtomicFile {
 private final File file,part;
 public AtomicFile(File value){file=value;part=new File(file.getPath()+".new");}
 public File getBaseFile(){return file;}
 public FileInputStream openRead() throws IOException{return new FileInputStream(file);}
 public FileOutputStream startWrite() throws IOException{return new FileOutputStream(part);}
 public void failWrite(FileOutputStream out)throws IOException {out.close();part.delete();}
 public void finishWrite(FileOutputStream out)throws IOException{
  out.close();
  if("before".equals(System.getProperty("stop")))Runtime.getRuntime().halt(71);
  Files.move(part.toPath(),file.toPath(),StandardCopyOption.ATOMIC_MOVE,StandardCopyOption.REPLACE_EXISTING);
  if("after".equals(System.getProperty("stop")))Runtime.getRuntime().halt(72);
 }
}
"""
BRIDGE="""
package io.joey.briarwick;
import java.io.*;
import java.nio.file.*;
import java.nio.charset.StandardCharsets;
public class DiskTrial {
 public static void main(String[] args)throws Exception{
  AreaDisk disk=new AreaDisk(new File("."),null);
  String key="andnd.area.v1";
  int index=Integer.parseInt(args[1]);
  if(args[0].equals("read")){
   String a=disk.read(key,index);
   if(a==null)throw new IOException();
   System.out.write(a.getBytes(StandardCharsets.UTF_8));
  }else{
   var in=new DataInputStream(System.in);
   String[] fields=new String[3];
   for(int i=0;i<3;i++){
    int n=in.readInt();
    if(n<0||n>AreaDisk.LIMIT)throw new IOException();
    byte[] b=in.readNBytes(n);
    if(n!=b.length)throw new IOException();
    fields[i]=new String(b,StandardCharsets.UTF_8);
   }
   System.out.print(disk.write(key,index,fields[0],fields[1],fields[2])?"ok":"refuse");
  }
 }
}
"""
def run():
    j=native['BIN']
    with TemporaryDirectory(prefix='andnd-dm-atomic-') as td:
        cwd=Path(td)
        def invoke(*args):
            subprocess.run(args,cwd=cwd,check=True,timeout=90)
        (cwd/'AtomicFile.java').write_text(ATOMIC)
        (cwd/'DiskTrial.java').write_text(BRIDGE)
        # Real bytecode is compiled against the Android descriptor before the
        # deliberately interruptible filesystem double is introduced.
        invoke(j/'javac','-J-XX:-UseContainerSupport','--release','11','-classpath',native['PLATFORM'],'-d','.',*native['PRODUCTION'])
        invoke(j/'javac','-J-XX:-UseContainerSupport','--release','11','-classpath','.', '-d','.', 'AtomicFile.java','DiskTrial.java')
        invoke('node',here/'production-dm-atomic31.cjs',j/'java')
if __name__=='__main__':run()
