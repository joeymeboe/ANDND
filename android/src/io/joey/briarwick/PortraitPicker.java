package io.joey.briarwick;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.media.ExifInterface;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Only the bundled WebView can use this bridge. Selection grants no
 * persistent read permission. The only outbound script is a status callback. */
final class PortraitPicker {
    private static final ExecutorService WORK=Executors.newSingleThreadExecutor();
    private static int next=1000;
    private static synchronized int requestCode() {return next>1999?0:next++;}
    private final Activity host;
    private final WebView game;
    private final String page;
    private final Handler main=new Handler(Looper.getMainLooper());
    private final PortraitStore store;
    private boolean loaded;
    private Job job;
    private static final class Job {
        final String id,actor,op;
        final int code;
        boolean launched,consumed;
        Job(String id,String actor,String op,int code) {
            this.id=id;this.actor=actor;this.op=op;this.code=code;
        }
    }

    PortraitPicker(Activity host,WebView game,String page) {
        this.host=host;this.game=game;this.page=page;
        store=new PortraitStore(host.getNoBackupFilesDir());
        store.clean();
    }
    synchronized void loaded(String url) {
        loaded=page.equals(url)&&page.equals(game.getUrl());
        if (!loaded) {job=null;store.clear();}
    }
    private boolean current(Job j) {
        return loaded&&job==j&&store.matches(j.id,j.actor,j.op);
    }
    private boolean present() {
        return !host.isDestroyed()&&!host.isFinishing()&&page.equals(game.getUrl());
    }
    private static String encode(byte[] b) {return b==null?"":Base64.encodeToString(b,Base64.NO_WRAP);}
    @JavascriptInterface public synchronized String begin(String edition,String digest) {
        return loaded?store.begin(edition,digest):"";
    }
    @JavascriptInterface public synchronized boolean save(String work,String id,String digest) {
        return loaded&&store.save(work,id,digest);
    }
    @JavascriptInterface public synchronized void discard(String work) {
        if (!loaded) return;
        if (job!=null&&job.id.equals(work)) job=null;
        store.discard(work);
    }
    @JavascriptInterface public synchronized boolean erase(String id) {
        if (!loaded) return false;
        if (job!=null&&job.id.equals(id)) job=null;
        return store.erase(id);
    }
    @JavascriptInterface public synchronized String read(String id,String actor) {
        return loaded?encode(store.read(id,actor)):"";
    }
    @JavascriptInterface public synchronized String preview(String id,String actor,String op) {
        return loaded?encode(store.preview(id,actor,op)):"";
    }
    @JavascriptInterface public synchronized boolean accept(String id,String actor,String op) {
        if (!loaded||job==null||!job.consumed||!store.matches(id,actor,op)||
                store.preview(id,actor,op)==null) return false;
        job=null;
        return store.commit(id,actor,op,false);
    }
    @JavascriptInterface public synchronized boolean remove(String id,String actor,String op) {
        return loaded&&job==null&&store.start(id,actor,op)&&store.commit(id,actor,op,true);
    }
    @JavascriptInterface public synchronized void cancel(String id,String actor,String op) {
        if (store.matches(id,actor,op)) {job=null;store.reset();}
    }
    @JavascriptInterface public synchronized boolean pick(String id,String actor,String op) {
        if (!loaded||job!=null||!store.start(id,actor,op)) return false;
        int code=requestCode();
        if (code==0) {store.reset();return false;}
        Job j=job=new Job(id,actor,op,code);
        main.post(()->launch(j));
        return true;
    }
    @SuppressWarnings("deprecation")
    private synchronized void launch(Job j) {
        if (!current(j)||!present()) return;
        Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
            .setType("image/*").putExtra(Intent.EXTRA_LOCAL_ONLY,true)
            .putExtra(Intent.EXTRA_ALLOW_MULTIPLE,false)
            .putExtra(Intent.EXTRA_MIME_TYPES,new String[]{"image/jpeg","image/png","image/webp"});
        try {j.launched=true;host.startActivityForResult(i,j.code);}
        catch (RuntimeException e) {finish(j,null,"unavailable");}
    }
    synchronized boolean result(int code,int result,Intent data) {
        if (code<1000||code>1999) return false;
        Job j=job;
        if (j==null||code!=j.code||!current(j)||!j.launched||j.consumed) return true;
        j.consumed=true;
        if (result!=Activity.RESULT_OK) {finish(j,null,"cancel");return true;}
        Uri uri=data==null?null:data.getData();
        if (uri==null||!ContentResolver.SCHEME_CONTENT.equals(uri.getScheme())||
                (data.getClipData()!=null&&data.getClipData().getItemCount()>1)) {
            finish(j,null,"invalid");return true;
        }
        WORK.execute(()->{
            byte[] jpg=null;
            try {jpg=decode(host.getContentResolver(),uri);}
            catch (IOException|RuntimeException|OutOfMemoryError ignored) {}
            final byte[] thumbnail=jpg;
            main.post(()->finish(j,thumbnail,"invalid"));
        });
        return true;
    }
    private synchronized void finish(Job j,byte[] jpg,String failure) {
        if (!current(j)||!present()) return;
        boolean preview=store.stage(j.id,j.actor,j.op,jpg);
        if (!preview) {job=null;store.reset();}
        // op is exactly 32 hex characters. No URI, name or data in script.
        game.evaluateJavascript("window.andndPortraitResult&&window.andndPortraitResult('"+
            j.op+"','"+(preview?"preview":failure)+"')",null);
    }
    private static byte[] decode(ContentResolver resolver,Uri uri) throws IOException {
        String mime=resolver.getType(uri);
        if (!PortraitRaster.supported(mime)) throw new IOException();
        byte[] bytes;
        try (InputStream stream=resolver.openInputStream(uri)) {bytes=PortraitRaster.read(stream);}
        BitmapFactory.Options options=new BitmapFactory.Options();
        options.inJustDecodeBounds=true;
        BitmapFactory.decodeByteArray(bytes,0,bytes.length,options);
        if (!mime.equals(options.outMimeType)) throw new IOException();
        options.inSampleSize=PortraitRaster.sample(options.outWidth,options.outHeight);
        int orientation=new ExifInterface(new ByteArrayInputStream(bytes))
            .getAttributeInt(ExifInterface.TAG_ORIENTATION,ExifInterface.ORIENTATION_NORMAL);
        if (orientation==ExifInterface.ORIENTATION_UNDEFINED) orientation=ExifInterface.ORIENTATION_NORMAL;
        options.inJustDecodeBounds=false;
        options.inScaled=false;
        options.inPreferredConfig=Bitmap.Config.ARGB_8888;
        Bitmap decoded=BitmapFactory.decodeByteArray(bytes,0,bytes.length,options);
        if (decoded==null) throw new IOException();
        int[] square;
        try {
            int w=decoded.getWidth(),h=decoded.getHeight();
            if (PortraitRaster.sample(w,h)!=1) throw new IOException();
            int[] pixels=new int[w*h];
            decoded.getPixels(pixels,0,w,0,0,w,h);
            square=PortraitRaster.crop(pixels,w,h,orientation);
        } finally {decoded.recycle();}
        Bitmap output=Bitmap.createBitmap(square,PortraitRaster.EDGE,PortraitRaster.EDGE,Bitmap.Config.ARGB_8888);
        try {
            ByteArrayOutputStream stream=new ByteArrayOutputStream();
            if (!output.compress(Bitmap.CompressFormat.JPEG,90,stream)) throw new IOException();
            return PortraitRaster.strip(stream.toByteArray());
        } finally {output.recycle();}
    }
}
