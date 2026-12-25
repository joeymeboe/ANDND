package io.joey.briarwick;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.provider.DocumentsContract;
import android.provider.Settings;
import android.view.Gravity;
import android.view.View;
import android.webkit.WebView;
import android.widget.*;
import static android.content.Intent.*;

/** Native UI outside the offline document. Only a visible user action starts installation. */
final class UpdatePanel {
    private static final int ONE=502, PERMISSION=503;
    private static final long CHECK_INTERVAL_MS=90_000;
    private final Activity host;
    private final WebView game;
    private final UpdateStore store;
    final LinearLayout banner;
    private final TextView title;
    private final Button action;
    private final Handler main=new Handler(Looper.getMainLooper());
    private volatile boolean foreground;
    private boolean scanning,hidden,initialized,installing;
    private Uri selected;
    private boolean approved;
    private String message;
    private AlertDialog options;
    private TextView status;
    private Button checkNow,update,showBanner;
    private final Runnable check=this::scan;

    private final java.util.function.IntConsumer trace;
    UpdatePanel(Activity activity, WebView web, java.util.function.IntConsumer trace){
        this.trace=trace;
        host=activity;game=web;store=new UpdateStore(host);
        banner=new LinearLayout(host);
        banner.setBackgroundColor(0xff102531);
        banner.setPadding(dp(15),dp(5),dp(4),dp(5));
        banner.setGravity(Gravity.CENTER_VERTICAL);
        banner.setVisibility(View.GONE);
        title=new TextView(host);
        title.setTextColor(0xffffebc3);
        title.setTextSize(14);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        banner.addView(title,new LinearLayout.LayoutParams(0,-2,1));
        action=new Button(host);
        action.setAllCaps(false);
        action.setTextColor(0xff332111);
        action.setTextSize(14);
        GradientDrawable fill=new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM,
            new int[]{0xffffebb9,0xffe4ac5f});
        fill.setCornerRadius(dp(7));
        fill.setStroke(dp(1),0xffffe4ac);
        action.setBackground(fill);
        action.setText("Update");
        action.setOnClickListener(v->install());
        banner.addView(action,dp(89),dp(44));
        Button dismiss=new Button(host);
        dismiss.setText("×");dismiss.setTextSize(24);dismiss.setTextColor(0xfff4dbac);
        dismiss.setPadding(0,0,0,0);
        dismiss.setBackgroundColor(0);
        dismiss.setContentDescription("Dismiss update banner");
        dismiss.setOnClickListener(v->{trace.accept(6);hidden=true;render();});
        banner.addView(dismiss,dp(46),dp(44));
    }
    private int dp(int n){return Math.round(host.getResources().getDisplayMetrics().density*n);}
    private void note(String msg){trace.accept(14);Toast.makeText(host,msg,Toast.LENGTH_LONG).show();}
    private boolean active(){return foreground&&!host.isDestroyed()&&!host.isFinishing();}
    private void render(){
        String version=store.pending();
        boolean ready=version!=null,busy=scanning||installing;
        banner.setVisibility(ready&&!hidden?View.VISIBLE:View.GONE);
        if(ready)title.setText("ANDND "+version+" ready");
        action.setEnabled(!busy);
        action.setAlpha(busy?0.5f:1f);
        if(options==null||!options.isShowing())return;
        status.setText("Installed "+store.version()+"  ·  ZeroTier"+(message==null?"":"\n\n"+message));
        checkNow.setEnabled(!busy);
        update.setVisibility(ready?View.VISIBLE:View.GONE);
        if(ready)update.setText("Update to "+version);
        update.setEnabled(!busy);
        showBanner.setVisibility(ready&&hidden?View.VISIBLE:View.GONE);
    }
    void resume(){
        foreground=true;
        if(!initialized){
            initialized=true;
            UpdateStore.worker.execute(store::cleanup);
        }
        // The Android settings and document pickers can return before onResume.
        if(approved){
            approved=false;
            if(store.pending()!=null){install();return;}
        }
        scan();
    }
    void pause(){foreground=false;main.removeCallbacks(check);}
    private void scan(){
        if(!active()||scanning||installing)return;
        main.removeCallbacks(check);
        scanning=true;
        Uri one=selected;
        selected=null;
        String previous=store.pending();
        message=one==null?"Checking for updates…":"Verifying the selected APK…";
        render();
        UpdateStore.worker.execute(()->{
            // Cleanup or a previous activity can still be ahead of us on the worker.
            UpdateStore.Result result=!foreground?null:one==null?store.checkZero():store.scan(one,true);
            main.post(()->{
                scanning=false;
                if(host.isDestroyed()||host.isFinishing())return;
                if(result==null){
                    if(selected==null)selected=one;
                    scan();
                    return;
                }
                String current=store.pending();
                if(current!=null&&!current.equals(previous))hidden=false;
                message=explain(result,one!=null);
                if(!active())return;
                if(selected!=null){scan();return;}
                render();
                main.postDelayed(check,CHECK_INTERVAL_MS);
            });
        });
    }
    private String explain(UpdateStore.Result result,boolean single){
        switch(result){
            case READY:return "Update verified. Tap Update to install.";
            case OFFLINE:return "Can’t reach the desktop. Check ZeroTier on both devices.";
            case DENIED:return "The desktop declined the update check. Check this phone’s access.";
            case DAMAGED:return "The download failed verification. Check again for a fresh copy.";
            case CLEANED:return "Removed a duplicate of the installed APK.";
            case INVALID:return single?"Choose a signed ANDND update with its original ANDND-version.apk name."
                :"The desktop update didn’t pass verification.";
            case UNREADABLE:return "Couldn’t verify the file. Check that the transfer finished.";
            default:return single?"This file isn’t newer than the installed or pending version."
                :"No newer update available.";
        }
    }

    private Button item(LinearLayout list,String text,Runnable click){
        Button b=new Button(host,null,android.R.attr.borderlessButtonStyle);
        b.setText(text);b.setAllCaps(false);
        b.setGravity(Gravity.START|Gravity.CENTER_VERTICAL);
        b.setOnClickListener(v->{trace.accept(7);click.run();});
        list.addView(b,-1,-2);
        return b;
    }
    void settings(){
        if(!active()||(options!=null&&options.isShowing()))return;
        trace.accept(8);
        ScrollView scroll=new ScrollView(host);
        LinearLayout list=new LinearLayout(host);
        list.setOrientation(LinearLayout.VERTICAL);
        list.setPadding(dp(15),dp(7),dp(15),0);
        scroll.addView(list);
        status=new TextView(host);
        status.setPadding(dp(8),dp(7),dp(8),dp(10));
        status.setTextSize(15);
        list.addView(status);
        update=item(list,"Update",()->{options.dismiss();install();});
        showBanner=item(list,"Show banner",()->{options.dismiss();hidden=false;render();});
        checkNow=item(list,"Check now",()->{trace.accept(9);scan();});
        item(list,"Select one APK",this::choose);
        String tree=store.prefs.getString("tree",null);
        if(tree!=null)item(list,"Disconnect folder",()->{
            try{store.resolver.releasePersistableUriPermission(Uri.parse(tree),
                    FLAG_GRANT_READ_URI_PERMISSION|FLAG_GRANT_WRITE_URI_PERMISSION);}
            catch(RuntimeException ignored){}
            store.prefs.edit().remove("tree").remove("later").apply();
            options.dismiss();
        });
        options=new AlertDialog.Builder(host).setTitle("Updates").setView(scroll)
            .setNegativeButton("Close",null).show();
        render();
    }
    private void choose(){
        Intent intent=new Intent(ACTION_OPEN_DOCUMENT).putExtra(EXTRA_LOCAL_ONLY,true)
            .addFlags(FLAG_GRANT_READ_URI_PERMISSION|FLAG_GRANT_WRITE_URI_PERMISSION|FLAG_GRANT_PERSISTABLE_URI_PERMISSION)
            .addCategory(CATEGORY_OPENABLE).setType("*/*")
            .putExtra(EXTRA_MIME_TYPES,new String[]{UpdateStore.TYPE,"application/octet-stream"})
            .putExtra(DocumentsContract.EXTRA_INITIAL_URI,Inbox.downloads());
        try{host.startActivityForResult(intent,ONE);trace.accept(10);}
        catch(RuntimeException e){note("Android’s file picker is unavailable.");}
    }
    void result(int id,int result,Intent data){
        if(id==PERMISSION){
            approved=host.getPackageManager().canRequestPackageInstalls();
            if(approved&&active()){approved=false;install();}
            return;
        }
        if(id!=ONE||result!=Activity.RESULT_OK||data==null||data.getData()==null)return;
        Uri uri=data.getData();
        if(!"content".equals(uri.getScheme()))return;
        int flags=data.getFlags()&(FLAG_GRANT_READ_URI_PERMISSION|FLAG_GRANT_WRITE_URI_PERMISSION);
        try{store.resolver.takePersistableUriPermission(uri,flags);}
        catch(SecurityException transientOnly){ /* A one-time grant is enough to stage the APK. */ }
        selected=uri;
        scan();
    }
    private void install(){
        if(!active()||scanning||installing||store.pending()==null)return;
        trace.accept(11);
        if(!host.getPackageManager().canRequestPackageInstalls()){
            try{host.startActivityForResult(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:"+host.getPackageName())),PERMISSION);trace.accept(12);}
            catch(RuntimeException e){note("Allow ANDND to install apps in Android settings.");}
            return;
        }
        // Allow the local page to persist changes before Android replaces this process.
        installing=true;
        render();
        game.evaluateJavascript("if(typeof save==='function')save()", result->{
            installing=false;
            if(!active())return;
            render();
            main.removeCallbacks(check);
            main.postDelayed(check,CHECK_INTERVAL_MS);
            if(store.pending()==null)return;
            try{
                host.startActivity(new Intent(ACTION_VIEW).setDataAndType(UpdateFile.URI,UpdateStore.TYPE)
                    .addFlags(FLAG_GRANT_READ_URI_PERMISSION));
                trace.accept(13);
            }catch(RuntimeException e){note("Android could not start the package installer.");}
        });
    }
}
