package io.joey.briarwick;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.widget.LinearLayout;
import android.app.AlertDialog;
import android.graphics.Insets;
import android.os.Build;
import android.os.Bundle;
import android.view.DisplayCutout;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.window.OnBackInvokedDispatcher;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.Collections;

public final class MainActivity extends Activity {
    // Serve one bundled document from a stable origin so WebView can use localStorage.
    private static final String ASSET = "ANDND-Play.html";
    private static final String PAGE = "https://appassets.androidplatform.net/" + ASSET;
    private WebView game;
    private boolean backPending;
    private UpdatePanel updates;
    private AreaDocuments documents;
    private DMFolder dmFolder;
    private ZeroLink zeroLink;
    private AndndPerf perf;
    private SceneFocus sceneFocus;
    private ShakeRoll shakeRoll;
    private PortraitPicker portraits;

    @Override @SuppressLint("SetJavaScriptEnabled")
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (Build.VERSION.SDK_INT >= 30) getWindow().setDecorFitsSystemWindows(false);

        FrameLayout frame = new FrameLayout(this);
        frame.setBackgroundColor(0xff08141e);
        frame.setOnApplyWindowInsetsListener(MainActivity::protectEdges);
        game = new WebView(this);
        game.setBackgroundColor(0xff08141e);
        game.setOverScrollMode(View.OVER_SCROLL_NEVER);
        game.setVerticalScrollBarEnabled(false);
        game.setHorizontalScrollBarEnabled(false);
        LinearLayout column = new LinearLayout(this);
        column.setOrientation(LinearLayout.VERTICAL);
        updates = new UpdatePanel(this, game, this::traceHost);
        column.addView(updates.banner, -1, -2);
        column.addView(game, new LinearLayout.LayoutParams(-1, 0, 1));
        frame.addView(column, -1, -1);
        setContentView(frame);
        hideBars();

        WebSettings settings = game.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setBlockNetworkLoads(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
        settings.setSupportZoom(false);
        // Only the bundled, offline document is served. Keep the quest bridge
        // limited to two generations in the app's own files directory.
        game.addJavascriptInterface(new BellDisk(getFilesDir()), "BellDisk");
        documents = new AreaDocuments(this, game, PAGE);
        game.addJavascriptInterface(new AreaDisk(getNoBackupFilesDir(), documents), "AreaDisk");
        dmFolder = new DMFolder(this, game, PAGE);
        game.addJavascriptInterface(dmFolder, "DMFolder");
        portraits = new PortraitPicker(this, game, PAGE);
        game.addJavascriptInterface(portraits, "PortraitPicker");
        sceneFocus = new SceneFocus(game, PAGE);
        game.addJavascriptInterface(sceneFocus, "SceneFocus");
        shakeRoll = new ShakeRoll(game, PAGE);
        game.addJavascriptInterface(shakeRoll, "ShakeRoll");
        zeroLink = new ZeroLink(this, game, PAGE);
        game.addJavascriptInterface(zeroLink, "ZeroLink");
        perf = new AndndPerf(this);
        game.addJavascriptInterface(perf, "AndndPerf");
        game.setWebViewClient(new WebViewClient() {
            @Override public void onPageStarted(WebView view, String url, android.graphics.Bitmap icon) {
                documents.invalidate();
                dmFolder.invalidate();
                portraits.loaded(null);
                sceneFocus.loaded(null);
                shakeRoll.loaded(null);
                perf.reset();
                zeroLink.invalidate();
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                if (request.isForMainFrame() && request.hasGesture() && PAGE.equals(view.getUrl())
                        && "andnd://updates".equals(request.getUrl().toString())) {
                    updates.settings();
                }
                return !PAGE.equals(request.getUrl().toString());
            }

            @Override public void onPageFinished(WebView view, String url) {
                dmFolder.loaded(url);
                portraits.loaded(url);
                sceneFocus.loaded(url);
                shakeRoll.loaded(url);
                zeroLink.loaded(url);
                if (PAGE.equals(url)) view.evaluateJavascript("window.localAndroid=true;window.AppTrace?.host(1)", null);
            }

            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                if (!request.isForMainFrame() && "GET".equals(request.getMethod())
                        && "https://appassets.androidplatform.net/house-worker.js".equals(request.getUrl().toString())) {
                    try {
                        return new WebResourceResponse("application/javascript", "UTF-8", 200, "OK",
                            // Only the identical packaged reader can prepare a doorway.
                            // Network, imports, blob workers and all other URLs stay blocked.
                            Collections.singletonMap("Content-Security-Policy",
                                "default-src 'none'; worker-src https://appassets.androidplatform.net/house-worker.js"),
                            getAssets().open("house-worker.js"));
                    } catch (IOException e) {
                        return error(500, "Campaign engine unavailable");
                    }
                }
                if (request.isForMainFrame() && PAGE.equals(request.getUrl().toString())
                        && "GET".equals(request.getMethod())) {
                    try {
                        return new WebResourceResponse("text/html", "UTF-8", 200, "OK",
                            Collections.singletonMap("Content-Security-Policy",
                                "frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'"),
                            getAssets().open(ASSET));
                    } catch (IOException e) {
                        // The package verifier checks for this asset before installation.
                        return error(500, "Game file unavailable");
                    }
                }
                return error(403, "Offline");
            }

            private WebResourceResponse error(int code, String reason) {
                return new WebResourceResponse("text/plain", "UTF-8", code, reason,
                    Collections.emptyMap(), new ByteArrayInputStream(reason.getBytes()));
            }
        });
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::handleBack);
        }
        game.loadUrl(PAGE);
    }

    // Apply safe margins outside the WebView, so both WebGL and HTML controls resize together.
    private static WindowInsets protectEdges(View frame, WindowInsets insets) {
        if (Build.VERSION.SDK_INT >= 30) {
            Insets edges = insets.getInsets(WindowInsets.Type.displayCutout()
                | WindowInsets.Type.mandatorySystemGestures() | WindowInsets.Type.ime());
            frame.setPadding(edges.left, edges.top, edges.right, edges.bottom);
            return WindowInsets.CONSUMED;
        }
        if (Build.VERSION.SDK_INT >= 28) {
            DisplayCutout cutout = insets.getDisplayCutout();
            int left = cutout == null ? 0 : cutout.getSafeInsetLeft();
            int top = cutout == null ? 0 : cutout.getSafeInsetTop();
            int right = cutout == null ? 0 : cutout.getSafeInsetRight();
            int bottom = cutout == null ? 0 : cutout.getSafeInsetBottom();
            if (Build.VERSION.SDK_INT == 29) {
                Insets edges = insets.getMandatorySystemGestureInsets();
                left = Math.max(left, edges.left);
                right = Math.max(right, edges.right);
                top = Math.max(top, edges.top);
                bottom = Math.max(bottom, edges.bottom);
            }
            frame.setPadding(left, top, right, bottom);
        }
        return insets;
    }

    @SuppressWarnings("deprecation")
    private void hideBars() {
        Window window = getWindow();
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController bars = window.getInsetsController();
            if (bars == null) return;
            bars.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            bars.hide(WindowInsets.Type.systemBars());
        } else {
            window.getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION);
        }
    }

    @Override public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (sceneFocus != null) sceneFocus.focus(focused);
        if (shakeRoll != null) shakeRoll.focus(focused);
        if (focused) hideBars();
    }

    @Override @SuppressWarnings("deprecation")
    public void onBackPressed() { handleBack(); }

    private void handleBack() {
        if (backPending || isFinishing()) return;
        backPending = true;
        game.evaluateJavascript("window.briarBack?.() === true", handled -> {
            if ("true".equals(handled) || isFinishing() || isDestroyed()) {
                backPending = false;
                return;
            }
            new AlertDialog.Builder(this)
                .setTitle("Leave ANDND?")
                .setNegativeButton("Keep playing", null)
                .setPositiveButton("Exit", (dialog, button) -> finish())
                .setOnDismissListener(dialog -> backPending = false)
                .show();
        });
    }

    // UI thread, fixed codes only. Never pass result payloads or request identifiers.
    private void traceHost(int event) {
        if (perf == null || !perf.recording() || event < 1 || event > 14) return;
        try {
            if (PAGE.equals(game.getUrl()))
                game.evaluateJavascript("window.AppTrace?.host(" + event + ")", null);
        } catch (RuntimeException ignored) { /* A disappearing WebView cannot accept diagnostics. */ }
    }

    @Override protected void onResume() {
        super.onResume();
        game.onResume();
        sceneFocus.resume(true);
        shakeRoll.resume(true);
        dmFolder.resume();
        zeroLink.resume();
        perf.foreground(true);
        traceHost(2);
        updates.resume();
    }

    @Override protected void onPause() {
        sceneFocus.resume(false);
        shakeRoll.resume(false);
        traceHost(3);
        perf.foreground(false);
        zeroLink.pause();
        dmFolder.pause();
        updates.pause();
        game.onPause();
        super.onPause();
    }

    @Override protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code, result, data);
        traceHost(result == RESULT_OK ? 4 : 5);
        if (portraits.result(code, result, data)) return;
        if (!dmFolder.result(code, result, data) && !documents.result(code, result, data))
            updates.result(code, result, data);
    }

    @Override protected void onDestroy() {
        portraits.loaded(null);
        sceneFocus.loaded(null);
        shakeRoll.loaded(null);
        perf.reset();
        zeroLink.invalidate();
        dmFolder.invalidate();
        documents.invalidate();
        ((LinearLayout) game.getParent()).removeView(game);
        game.destroy();
        super.onDestroy();
    }
}
