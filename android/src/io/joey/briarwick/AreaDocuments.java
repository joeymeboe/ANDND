package io.joey.briarwick;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.Intent;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.provider.DocumentsContract;
import android.webkit.WebView;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** A single, local JSON document per picker. Only the validated game may
 * commit a preview. Results live in memory and are discarded on reload. */
final class AreaDocuments {
    private static final int FIRST = 4000;
    private static final ExecutorService WORKER = Executors.newSingleThreadExecutor();
    private final Activity host;
    private final WebView game;
    private final String page;
    private final Handler main = new Handler(Looper.getMainLooper());
    private int nextCode = FIRST;
    private Request pending;

    private static final class Request {
        final int code;
        final String id;
        final String export;
        boolean consumed;
        String staged;
        Request(int code, String id, String export) {
            this.code = code;
            this.id = id;
            this.export = export;
        }
    }

    AreaDocuments(Activity activity, WebView game, String page) {
        this.host = activity;
        this.game = game;
        this.page = page;
    }

    synchronized void invalidate() { pending = null; }

    synchronized boolean start(String id, String export) {
        if (pending != null || nextCode > 65535 || id == null || !id.matches("[A-Za-z0-9_-]{1,80}"))
            return false;
        Request request = new Request(nextCode++, id, export);
        pending = request;
        main.post(() -> choose(request));
        return true;
    }

    private synchronized boolean active(Request request) {
        return pending == request && !host.isDestroyed() && !host.isFinishing() && page.equals(game.getUrl());
    }

    @SuppressWarnings("deprecation")
    private void choose(Request request) {
        if (!active(request)) return;
        boolean save = request.export != null;
        Intent intent = new Intent(save ? Intent.ACTION_CREATE_DOCUMENT : Intent.ACTION_OPEN_DOCUMENT)
            .setType("application/json")
            .addCategory(Intent.CATEGORY_OPENABLE)
            .putExtra(Intent.EXTRA_LOCAL_ONLY, true);
        if (save) intent.putExtra(Intent.EXTRA_TITLE, "ANDND-play.json");
        try {
            host.startActivityForResult(intent, request.code);
        } catch (RuntimeException e) {
            finish(request, "error", "");
        }
    }

    boolean result(int code, int result, Intent data) {
        if (code < FIRST) return false;
        final Request request;
        synchronized (this) {
            request = pending;
            if (request == null || code != request.code || request.consumed) return true;
            request.consumed = true;
        }
        if (result == Activity.RESULT_CANCELED) {
            finish(request, "cancel", "");
        } else if (result != Activity.RESULT_OK || data == null
                || data.getData() == null || data.getClipData() != null) {
            finish(request, "error", "");
        } else {
            Uri uri = data.getData();
            WORKER.execute(() -> transfer(request, uri));
        }
        return true;
    }

    private void transfer(Request request, Uri uri) {
        try {
            if (!ContentResolver.SCHEME_CONTENT.equals(uri.getScheme()) || uri.getAuthority() == null
                    || DocumentsContract.isTreeUri(uri) || !DocumentsContract.isDocumentUri(host, uri))
                throw new IOException();
            ContentResolver resolver = host.getContentResolver();
            if (request.export != null) {
                try (OutputStream out = resolver.openOutputStream(uri, "wt")) {
                    if (out == null) throw new IOException();
                    out.write(request.export.getBytes(StandardCharsets.UTF_8));
                }
            }
            String value;
            try (InputStream in = resolver.openInputStream(uri)) {
                value = AreaDisk.decode(in);
            }
            if (value.isEmpty() || (request.export != null && !request.export.equals(value)))
                throw new IOException();
            main.post(() -> finish(request, "ok", request.export == null ? value : ""));
        } catch (IOException | RuntimeException e) {
            main.post(() -> finish(request, "error", ""));
        }
    }

    // File bytes are data. Never paste a document or a URI into JavaScript.
    private void finish(Request request, String status, String value) {
        if (!active(request)) return;
        synchronized (this) {
            request.staged = value;
        }
        String callback = "window.areaDocument?.('" + request.id + "','" + status
                + "',AreaDisk.take(" + request.code + "))";
        game.evaluateJavascript(callback, result -> discard(request));
    }

    private synchronized void discard(Request request) {
        if (pending == request) pending = null;
    }

    synchronized String take(int code) {
        if (pending == null || pending.code != code || pending.staged == null) return null;
        String result = pending.staged;
        pending = null;
        return result;
    }
}
