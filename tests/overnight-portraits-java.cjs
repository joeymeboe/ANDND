'use strict';
// Android 35 type check first. Then run the actual picker, raster and disk
// with JVM stand-ins for Android callbacks, EXIF and bitmap codecs.
const fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process');
const {root,pkg,cleanup}=require('./overnight-portraits-stage.cjs')();
const bin=name=>path.join(process.env.JAVA_HOME,'bin',name);
const sources=fs.readdirSync(path.join(root,pkg)).filter(n=>n.endsWith('.java')).map(n=>path.join(root,pkg,n));
const compile=(name,...args)=>execFileSync(bin('javac'),['--release','11','-encoding','UTF-8','-d',path.join(root,name),...args],{stdio:'inherit'});
try{
 const pin=path.join(root,'ZeroTarget.java');
 fs.writeFileSync(pin,'package io.joey.briarwick;final class ZeroTarget{static final String PIN="",ADDRESS="";static final int PORT=0;}');
 compile('sdk','-classpath',path.join(process.env.ANDROID_HOME,'platforms/android-35/android.jar'),pin,...sources);
 const files=sources.filter(n=>path.basename(n).startsWith('Portrait'));
 function stub(pkg,name,src){
   const out=path.join(root,name+'.java');
   files.push(out);fs.writeFileSync(out,'package '+pkg+'; public '+src);
 }
 stub('android.webkit','JavascriptInterface','@interface JavascriptInterface {}');
 stub('android.webkit','WebView',`class WebView {
   public java.util.concurrent.BlockingQueue<String> callbacks=new java.util.concurrent.LinkedBlockingQueue<>();
   public String getUrl(){return "bundled";}
   public void evaluateJavascript(String s,Object ignored){callbacks.add(s);}
 }`);
 stub('android.os','Looper','class Looper {public static Looper getMainLooper(){return null;}}');
 stub('android.os','Handler','class Handler {public Handler(Looper l){} public void post(Runnable r){r.run();}}');
 stub('android.util','Base64','class Base64 {public static int NO_WRAP=2;public static String encodeToString(byte[] b,int flags){return java.util.Base64.getEncoder().encodeToString(b);}}');
 stub('android.net','Uri','class Uri {public String scheme="content";public String getScheme(){return scheme;}}');
 stub('android.content','ContentResolver',`class ContentResolver{
   public static String SCHEME_CONTENT="content"; public byte[] bytes;
   public String getType(android.net.Uri u){return "image/jpeg";}
   public java.io.InputStream openInputStream(android.net.Uri u){return new java.io.ByteArrayInputStream(bytes);}
 }`);
 stub('android.content','Intent',`class Intent {
   public static final String ACTION_OPEN_DOCUMENT="open", CATEGORY_OPENABLE="file",EXTRA_LOCAL_ONLY="local",EXTRA_ALLOW_MULTIPLE="many",EXTRA_MIME_TYPES="types";
   public boolean local,many=true;
   public android.net.Uri uri=new android.net.Uri();
   public Intent(String s){}public Intent addCategory(String s){return this;}
   public Intent setType(String s){return this;}
   public Intent putExtra(String k,Object o){if(k.equals("local"))local=(boolean)o;if(k.equals("many"))many=(boolean)o;return this;}
   public android.net.Uri getData(){return uri;}
   public Intent getClipData(){return null;}public int getItemCount(){return 1;}
 }`);
 stub('android.app','Activity',`class Activity{
   public static final int RESULT_OK=-1;public int code;public java.io.File dir;
   public android.content.ContentResolver cr=new android.content.ContentResolver();
   public java.io.File getNoBackupFilesDir(){return dir;}
   public android.content.ContentResolver getContentResolver(){return cr;}
   public boolean isDestroyed(){return false;}public boolean isFinishing(){return false;}
   public void startActivityForResult(android.content.Intent i,int c){if(!i.local||i.many)throw new AssertionError();code=c;}
 }`);
 stub('android.media','ExifInterface',`class ExifInterface{
   public static int ORIENTATION_NORMAL=1,ORIENTATION_UNDEFINED=0,orientation=6;
   public static String TAG_ORIENTATION="orientation";
   public ExifInterface(java.io.InputStream in){}public int getAttributeInt(String k,int fallback){return orientation;}
 }`);
 stub('android.graphics','Bitmap',`class Bitmap{
   public enum Config{ARGB_8888} public enum CompressFormat{JPEG}
   java.awt.image.BufferedImage image;
   Bitmap(java.awt.image.BufferedImage im){image=im;}
   public int getHeight(){return image.getHeight();}public int getWidth(){return image.getWidth();}
   public void getPixels(int[] a,int off,int stride,int x,int y,int w,int h){image.getRGB(x,y,w,h,a,off,stride);}
   public void recycle(){}
   public static Bitmap createBitmap(int[] a,int w,int h,Config config){
     java.awt.image.BufferedImage b=new java.awt.image.BufferedImage(w,h,1);b.setRGB(0,0,w,h,a,0,w);return new Bitmap(b);
   }
   public boolean compress(CompressFormat f,int q,java.io.OutputStream out) throws java.io.IOException{
     return javax.imageio.ImageIO.write(image,"jpeg",out);
   }
 }`);
 stub('android.graphics','BitmapFactory',`class BitmapFactory{
   public static class Options{public boolean inJustDecodeBounds,inScaled;public int inSampleSize,outWidth,outHeight;public String outMimeType;public Bitmap.Config inPreferredConfig;}
   public static Bitmap decodeByteArray(byte[] bytes,int off,int n,Options o) throws java.io.IOException{
     java.awt.image.BufferedImage b=javax.imageio.ImageIO.read(new java.io.ByteArrayInputStream(bytes));
     if(b==null)return null;
     o.outWidth=b.getWidth();o.outHeight=b.getHeight();o.outMimeType="image/jpeg";
     if(o.inJustDecodeBounds)return null;
     if(o.inSampleSize!=2)throw new AssertionError();
     java.awt.image.BufferedImage small=new java.awt.image.BufferedImage(b.getWidth()/2,b.getHeight()/2,1);
     small.createGraphics().drawImage(b,0,0,small.getWidth(),small.getHeight(),null);
     return new Bitmap(small);
   }
 }`);
 const trace=path.join(__dirname,'OvernightPortraitTrace.java');
 compile('jvm',...files,trace);
 execFileSync(bin('java'),['-Djava.awt.headless=true','-classpath',path.join(root,'jvm'),'io.joey.briarwick.OvernightPortraitTrace',root],{stdio:'inherit',timeout:14000});
}finally{cleanup()}
