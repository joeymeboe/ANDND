'use strict';
// Compile the real adapter against Android 35, then supply only the Android
// callbacks it uses for a deterministic lifecycle test. No APK or device.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {execFileSync}=require('node:child_process');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'roll-sensor-'));
const bin=name=>path.join(process.env.JAVA_HOME,'bin',name);
const source='android/src/io/joey/briarwick/ShakeRoll.java';
const platform=path.join(process.env.ANDROID_HOME,'platforms/android-35/android.jar');
const compile=(...args)=>execFileSync(bin('javac'),['--release','11','-d',tmp,...args],{stdio:'inherit'});
try{
 compile('-classpath',platform,source);
 const files=[];
 function stub(pkg,name,code){
   const out=path.join(tmp,name+'.java');
   files.push(out);fs.writeFileSync(out,'package '+pkg+'; public '+code);
 }
 stub('android.os','SystemClock',`class SystemClock {
   public static long ms=100;
   public static long elapsedRealtime(){return ms;}
   public static long elapsedRealtimeNanos(){return ms*1000000;}
 }`);
 stub('android.hardware','Sensor','class Sensor {public static final int TYPE_ACCELEROMETER=1;}');
 stub('android.hardware','SensorEvent','class SensorEvent {public long timestamp; public float[] values;}');
 stub('android.hardware','SensorEventListener','interface SensorEventListener {void onSensorChanged(SensorEvent e);void onAccuracyChanged(Sensor s,int a);}');
 stub('android.hardware','SensorManager',`class SensorManager {
   public static final int SENSOR_DELAY_GAME=1;
   public Sensor sensor=new Sensor();
   public SensorEventListener listener;
   public boolean allow=true;
   public Sensor getDefaultSensor(int mode){return sensor;}
   public boolean registerListener(SensorEventListener l,Sensor s,int rate){
     if(listener!=null)throw new AssertionError();
     if(allow)listener=l;
     return allow;
   }
   public void unregisterListener(SensorEventListener l){if(listener==l)listener=null;}
 }`);
 stub('android.content','Context',`class Context {
   public static final String SENSOR_SERVICE="sensor";
   public android.hardware.SensorManager sensors=new android.hardware.SensorManager();
   public Object getSystemService(String key){return sensors;}
 }`);
 stub('android.webkit','JavascriptInterface','@interface JavascriptInterface {}');
 stub('android.webkit','WebView',`class WebView {
   public android.content.Context context=new android.content.Context();
   public android.content.Context getContext(){return context;}
   public int shakes=0;
   public boolean isShown(){return true;}
   public String getUrl(){return "bundled";}
   public boolean post(Runnable task){task.run();return true;}
   public void evaluateJavascript(String script,Object cb){if(script.contains(".shake("))shakes++;}
 }`);
 stub('io.joey.briarwick','Trace',`class Trace {
   static android.webkit.WebView view=new android.webkit.WebView();
   static android.hardware.SensorManager sm=view.context.sensors;
   static ShakeRoll bridge=new ShakeRoll(view,"bundled");
   static String one="1".repeat(32),two="2".repeat(32);
   static void samples(int n,double... trace) {
     for(int i=0;i<n;i++) {
       android.os.SystemClock.ms+=20;
       if(sm.listener==null)continue;
       android.hardware.SensorEvent e=new android.hardware.SensorEvent();
       e.values=new float[]{0,0,(float)(9.80665*trace[i%trace.length])};
       e.timestamp=android.os.SystemClock.elapsedRealtimeNanos();
       sm.listener.onSensorChanged(e);
     }
   }
   static void shake(){samples(32,2.5,2.3,1,.8,.8,1);}
   static void rest(){samples(40,.96,1.01);}
   public static void main(String[] args) {
     bridge.resume(true);bridge.focus(true);
     assert !bridge.arm(one);
     bridge.loaded("bundled");
     assert !bridge.arm("bad") && bridge.arm(one);
     rest();samples(500,1.03,1.7,1.3,.55,.8);
     assert view.shakes==0;
     samples(8,2.6);rest();rest();assert view.shakes==0;
     shake();assert view.shakes==1 && sm.listener==null;
     assert bridge.consume(one) && !bridge.consume(one);
     assert bridge.arm(two);
     for(int i=0;i<4;i++)shake();
     assert view.shakes==1;
     rest();shake();assert view.shakes==2;
     bridge.resume(false);assert !bridge.consume(two) && sm.listener==null;
     bridge.resume(true);assert sm.listener==null && bridge.arm(one);
     rest();bridge.focus(false);assert sm.listener==null;
     bridge.focus(true);assert bridge.arm(two);
     shake();assert view.shakes==2;
     rest();shake();assert view.shakes==3;
     samples(40,1);assert !bridge.consume(two);
     assert bridge.arm(one);bridge.disarm(one);assert sm.listener==null;
     assert bridge.arm(two);bridge.loaded(null);assert sm.listener==null;
     bridge.loaded("bundled");sm.allow=false;
     bridge.arm(one);assert sm.listener==null;
     sm.sensor=null;assert !new ShakeRoll(view,"bundled").available();
     System.out.println("quiet/walk/isolated/held=0 deliberate=1 carryover=0 afterRest=1 afterFocusAndRest=1 consumed=1 listeners=0");
   }
 }`);
 compile(source,...files);
 execFileSync(bin('java'),['-ea','-cp',tmp,'io.joey.briarwick.Trace'],{stdio:'inherit'});
}finally{fs.rmSync(tmp,{force:true,recursive:true})}
