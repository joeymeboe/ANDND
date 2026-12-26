package io.joey.andnd.test74;

import android.app.Activity;
import android.app.Instrumentation;
import android.content.Intent;
import android.os.Bundle;
import android.os.Process;
import android.os.SystemClock;
import android.graphics.Insets;
import android.view.MotionEvent;
import android.view.WindowInsets;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.WebView;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.TimeUnit;
import org.json.JSONObject;

// Installed separately on the disposable test AVD. No debug port or JS bridge.
public final class Checkpoint extends Instrumentation {
    private Bundle params;
    private WebView web;
    private final int[] padding = new int[4];

    private void checkInsets() {
        runOnMainSync(() -> {
            View root = web.getRootView();
            Insets safe = root.getRootWindowInsets().getInsets(
                WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
            int[] pos = new int[2];
            web.getLocationInWindow(pos);
            padding[0] = pos[0] - safe.left;
            padding[1] = pos[1] - safe.top;
            padding[2] = root.getWidth() - safe.right - pos[0] - web.getWidth();
            padding[3] = root.getHeight() - safe.bottom - pos[1] - web.getHeight();
        });
    }

    // Android touch delivery, using a point on the visible model inside the WebView.
    private void touch(JSONObject point) throws Exception {
        double u = point.getDouble("u"), v = point.getDouble("v");
        if (!(u > 0 && u < 1 && v > 0 && v < 1)) throw new Exception("Offscreen figure");
        long down = SystemClock.uptimeMillis();
        for (int action : new int[]{MotionEvent.ACTION_DOWN, MotionEvent.ACTION_UP}) {
            runOnMainSync(() -> {
                MotionEvent event = MotionEvent.obtain(down, SystemClock.uptimeMillis(), action,
                    (float)(u * web.getWidth()), (float)(v * web.getHeight()), 0);
                web.dispatchTouchEvent(event);
                event.recycle();
            });
            SystemClock.sleep(60);
        }
    }

    @Override public void onCreate(Bundle args) {
        super.onCreate(args);
        params = args;
        start();
    }

    private WebView find(View v) {
        if (v instanceof WebView) return (WebView) v;
        if (v instanceof ViewGroup) {
            ViewGroup group = (ViewGroup) v;
            for (int i = 0; i < group.getChildCount(); i++) {
                WebView child = find(group.getChildAt(i));
                if (child != null) return child;
            }
        }
        return null;
    }

    private String eval(String script) throws Exception {
        ArrayBlockingQueue<String> result = new ArrayBlockingQueue<>(1);
        runOnMainSync(() -> web.evaluateJavascript(script, val -> result.offer(val == null ? "null" : val)));
        String value = result.poll(8, TimeUnit.SECONDS);
        if (value == null) throw new Exception("WebView callback timed out");
        return value;
    }

    @Override public void onStart() {
        Bundle answer = new Bundle();
        try {
            final String pkg = "io.joey.andnd.dev74";
            if (!pkg.equals(getTargetContext().getPackageName())) throw new Exception("Wrong target");
            ByteArrayOutputStream bytes = new ByteArrayOutputStream();
            try (InputStream input = getContext().getAssets().open("probe.js")) {
                byte[] buf = new byte[4096];
                for (int n; (n = input.read(buf)) > 0; ) bytes.write(buf, 0, n);
            }
            Activity activity = startActivitySync(new Intent(Intent.ACTION_MAIN)
                .setClassName(pkg, pkg + ".DevelopmentActivity").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            runOnMainSync(() -> web = find(activity.getWindow().getDecorView()));
            if (web == null) throw new Exception("Expected application WebView");
            long start = SystemClock.elapsedRealtime();
            while (!eval("location.href === 'https://dev74.andnd.invalid/index.html' && document.readyState === 'complete'").equals("true")) {
                if (SystemClock.elapsedRealtime()-start > 25000) throw new Exception("Embedded page failed to load");
                SystemClock.sleep(100);
            }
            String[] fields = {"phase","seat","recipient","width"};
            JSONObject config = new JSONObject();
            for (String k : fields) config.put(k, params.getString(k));
            eval("("+bytes.toString("UTF-8")+")("+config+");void 0");
            for (;;) {
                String value = eval("window.__restart74 || window.__tap74 || null");
                if (!value.equals("null")) {
                    JSONObject observed = new JSONObject(value);
                    if (observed.has("u")) {
                        eval("delete window.__tap74");
                        touch(observed);
                        continue;
                    }
                    checkInsets();
                    observed.put("clearance",new org.json.JSONArray(padding));
                    observed.put("pid",Process.myPid());
                    observed.put("webview",WebView.getCurrentWebViewPackage().versionName);
                    answer.putString("restart74",observed.toString());
                    sendStatus(1,answer);
                    // The host captures the frame and force-stops the live PID.
                    SystemClock.sleep(40000);
                    break;
                }
                if (SystemClock.elapsedRealtime()-start > 90000) throw new Exception("No checkpoint signal");
                SystemClock.sleep(100);
            }
        } catch (Exception error) {
            answer.putString("failure74",error.toString());
        }
        finish(Activity.RESULT_CANCELED,answer);
    }
}
