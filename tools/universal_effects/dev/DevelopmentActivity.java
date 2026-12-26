package io.joey.andnd.dev74;

import android.app.Activity;
import android.graphics.Insets;
import android.os.Build;
import android.os.Bundle;
import android.view.WindowInsets;
import android.widget.FrameLayout;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.IOException;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;

// This process has no networking, storage permission or bridge to the game.
public final class DevelopmentActivity extends Activity {
    private static final String ROOT = "https://dev74.andnd.invalid/";
    private static final Set<String> FILES = new HashSet<>(Arrays.asList(
        "index.html", "creator.js", "draw.js", "effects.js", "app.css",
        "app.js", "storage.js", "session.js", "worker.js", "map.json"));
    private WebView screen;
    private final class OnlyEmbedded extends WebViewClient {
        @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest r) {
            return true;
        }
        @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest r) {
            String url = r.getUrl().toString();
            if ("GET".equals(r.getMethod()) && url.startsWith(ROOT)) {
                String file = url.substring(ROOT.length());
                if (FILES.contains(file)) {
                    String type = file.endsWith(".js") ? "application/javascript" :
                        file.endsWith(".css") ? "text/css" :
                        file.endsWith(".json") ? "application/json" : "text/html";
                    try {
                        return new WebResourceResponse(type, "utf-8", getAssets().open(file));
                    } catch (IOException absent) {
                        // No network fallback even for missing assets.
                    }
                }
            }
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", null, null);
        }
    }
    @Override protected void onCreate(Bundle bundle) {
        super.onCreate(bundle);
        WebView.setWebContentsDebuggingEnabled(false);
        screen = new WebView(this);
        screen.setBackgroundColor(0xff081721);
        screen.setSaveEnabled(false);
        screen.setWebViewClient(new OnlyEmbedded());
        WebSettings settings = screen.getSettings();
        settings.setBlockNetworkLoads(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setDomStorageEnabled(true);
        settings.setJavaScriptEnabled(true);
        if (Build.VERSION.SDK_INT >= 30) {
            // Keep the WebView's coordinates, taps and canvas inside the same safe rectangle.
            getWindow().setDecorFitsSystemWindows(false);
            FrameLayout frame = new FrameLayout(this);
            frame.setBackgroundColor(0xff081721);
            frame.setOnApplyWindowInsetsListener((view, window) -> {
                Insets safe = window.getInsets(WindowInsets.Type.systemBars()
                        | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                view.setPadding(safe.left, safe.top, safe.right, safe.bottom);
                return WindowInsets.CONSUMED;
            });
            frame.addView(screen, new FrameLayout.LayoutParams(-1, -1));
            setContentView(frame);
            frame.requestApplyInsets();
        } else {
            setContentView(screen);
        }
        screen.loadUrl(ROOT + "index.html");
    }
    @Override public void onBackPressed() {
        screen.evaluateJavascript("window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))", null);
    }
    @Override protected void onDestroy() {
        screen.destroy();
        super.onDestroy();
    }
}
