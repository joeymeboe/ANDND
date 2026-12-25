package io.joey.briarwick;

import android.app.Activity;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Handler;
import android.os.Looper;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.security.cert.CertificateException;
import java.security.cert.X509Certificate;
import java.util.Arrays;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import java.util.regex.Pattern;

import javax.net.ssl.SSLContext;
import javax.net.ssl.SSLSocket;
import javax.net.ssl.TrustManager;
import javax.net.ssl.X509TrustManager;

/** One foreground exchange with the pinned desktop. The page never chooses
 * the destination or handles the persistent phone credential. */
public final class ZeroLink {
    private static final Pattern ID = Pattern.compile("[0-9a-fA-F]{32}");
    private static final int MAX = 8 * 1024 * 1024;
    private static final int MAX_REQUEST = 65536; // Entire UTF-8 envelope including LF.
    private static final ThreadPoolExecutor IO = new ThreadPoolExecutor(0, 1, 30,
            TimeUnit.SECONDS, new ArrayBlockingQueue<>(1));
    private final Handler main = new Handler(Looper.getMainLooper());
    private final Activity host;
    private final WebView game;
    private final String page;
    private boolean loaded, foreground;
    private Job pending;

    ZeroLink(Activity host, WebView game, String page) {
        this.host = host;
        this.game = game;
        this.page = page;
    }

    synchronized void loaded(String url) {
        if (page.equals(url) && page.equals(game.getUrl())) loaded = true;
        else invalidate();
    }

    synchronized void invalidate() {
        loaded = false;
        cancel();
    }

    synchronized void pause() {
        foreground = false;
        if (pending != null) pending.stop();
    }

    synchronized void resume() {
        if (foreground) return;
        foreground = true;
        // A move may already have reached the desktop. Never retry it here.
        if (pending != null) finish(pending, "''");
    }

    @JavascriptInterface public synchronized boolean ready() {
        return loaded && foreground;
    }

    @JavascriptInterface public synchronized void cancel() {
        if (pending != null) pending.stop();
        pending = null;
    }

    @JavascriptInterface public synchronized boolean send(String id, String json) {
        if (!ready() || pending != null || id == null || !ID.matcher(id).matches()
                || json == null || json.isEmpty() || json.length() > MAX_REQUEST) return false;
        pending = new Job(id, json);
        try {
            IO.execute(pending);
            return true;
        } catch (RejectedExecutionException busy) {
            cancel();
            return false;
        }
    }

    private final class Job implements Runnable {
        final String id, json;
        final Socket socket = new Socket();

        Job(String id, String json) {
            this.id = id;
            this.json = json;
        }

        void stop() {
            IO.remove(this);
            // Close the underlying socket to interrupt connect, TLS and read.
            // Keep TLS shutdown and all application data off the UI thread.
            try { socket.close(); } catch (IOException ignored) {}
        }

        @Override public void run() {
            try {
                String quoted = JSONObject.quote(exchange(this))
                        .replace("\u2028", "\\u2028").replace("\u2029", "\\u2029");
                main.post(() -> finish(this, quoted));
            } catch (IOException | GeneralSecurityException | JSONException | RuntimeException failed) {
                main.post(() -> finish(this, "''"));
            }
        }
    }

    // Only the UI thread accesses WebView. Compare jobs by identity in case
    // a page reload or a manual reconnect reuses the same request ID.
    private synchronized void finish(Job job, String quoted) {
        if (pending != job || !ready() || host.isDestroyed() || host.isFinishing()
                || !page.equals(game.getUrl())) return;
        pending = null;
        game.evaluateJavascript("window.andndZeroReply?.('" + job.id + "'," + quoted + ")", null);
    }

    static String hex(byte[] bytes) {
        StringBuilder result = new StringBuilder(2 * bytes.length);
        for (byte b : bytes) {
            result.append(Character.forDigit((b & 255) >>> 4, 16));
            result.append(Character.forDigit(b & 15, 16));
        }
        return result.toString();
    }

    // Shared between game and update workers, including across activity recreation.
    private static synchronized String token(Context host) throws IOException {
        SharedPreferences prefs = host.getSharedPreferences("zero-link", Activity.MODE_PRIVATE);
        String value = prefs.getString("client", null);
        if (value == null) {
            byte[] random = new byte[32];
            new SecureRandom().nextBytes(random);
            value = hex(random);
            if (!prefs.edit().putString("client", value).commit()) throw new IOException();
        }
        if (!value.matches("[0-9a-f]{64}")) throw new IOException();
        return value;
    }

    private static final X509TrustManager DESKTOP = new X509TrustManager() {
        @Override public X509Certificate[] getAcceptedIssuers() { return new X509Certificate[0]; }

        @Override public void checkClientTrusted(X509Certificate[] chain, String authType)
                throws CertificateException {
            throw new CertificateException();
        }

        @Override public void checkServerTrusted(X509Certificate[] chain, String authType)
                throws CertificateException {
            if (chain == null || chain.length == 0) throw new CertificateException();
            chain[0].checkValidity();
            try {
                byte[] hash = MessageDigest.getInstance("SHA-256").digest(chain[0].getEncoded());
                if (!ZeroTarget.PIN.equals(hex(hash))) throw new CertificateException();
            } catch (java.security.NoSuchAlgorithmException unavailable) {
                throw new CertificateException(unavailable);
            }
        }
    };

    private String exchange(Job job) throws IOException, GeneralSecurityException, JSONException {
        try (Socket raw = job.socket) {
            JSONObject request = new JSONObject(job.json);
            String op = request.optString("op");
            boolean offline = ("house-read".equals(op) || "sync".equals(op))
                    && Integer.valueOf(2).equals(request.opt("v"));
            if (!("hello".equals(op) || "new".equals(op) || "choose".equals(op) || "resume".equals(op) || "rules".equals(op)
                    || ("expedition-backup".equals(op) && Integer.valueOf(1).equals(request.opt("v")))
                    || ("performance".equals(op) && Integer.valueOf(1).equals(request.opt("v")))
                    || "content-index".equals(op) || "content-read".equals(op)
                    || "content-receipt".equals(op) || "content-status".equals(op)
                    || "dm-review".equals(op) || "dm-send".equals(op)
                    || "dm-status".equals(op) || "dm-cancel".equals(op) || offline))
                throw new IOException();
            try (SSLSocket tls = connect(host, raw, job.id, request)) {
                return readLine(tls.getInputStream());
            }
        }
    }

    // Called only by the two native workers. No JS-controlled URL or download path.
    static SSLSocket connect(Context app, Socket raw, String id, JSONObject request)
            throws IOException, GeneralSecurityException, JSONException {
        SSLContext context = SSLContext.getInstance("TLS");
        context.init(null, new TrustManager[]{DESKTOP}, null);
        raw.connect(new InetSocketAddress(ZeroTarget.ADDRESS, ZeroTarget.PORT), 4000);
        SSLSocket tls = (SSLSocket) context.getSocketFactory().createSocket(
                raw, ZeroTarget.ADDRESS, ZeroTarget.PORT, true);
        tls.setEnabledProtocols(Arrays.asList(tls.getSupportedProtocols()).contains("TLSv1.3")
                ? new String[]{"TLSv1.3", "TLSv1.2"} : new String[]{"TLSv1.2"});
        tls.setSoTimeout(6000);
        tls.startHandshake();
        tls.setSoTimeout(45000);
        JSONObject envelope = new JSONObject().put("token", token(app)).put("id", id)
                .put("request", request);
        // Android may escape every slash in a base64 chunk. JSON allows the
        // literal slash and the host counts bytes before decoding the line.
        String json = envelope.toString();
        if ("sync".equals(request.optString("op"))) json = json.replace("\\/", "/");
        byte[] line = (json + "\n").getBytes(StandardCharsets.UTF_8);
        if (line.length > MAX_REQUEST) throw new IOException();
        OutputStream out = tls.getOutputStream();
        out.write(line);
        out.flush();
        return tls;
    }

    private static String readLine(InputStream in) throws IOException {
        ByteArrayOutputStream line = new ByteArrayOutputStream();
        byte[] buffer = new byte[8192];
        for (int n; (n = in.read(buffer)) != -1;) {
            int end = 0;
            while (end < n && buffer[end] != '\n') end++;
            if (line.size() + end > MAX) throw new IOException();
            line.write(buffer, 0, end);
            if (end < n) {
                return StandardCharsets.UTF_8.newDecoder()
                        .decode(ByteBuffer.wrap(line.toByteArray())).toString();
            }
        }
        throw new IOException(); // Never pass a truncated reply to the game.
    }
}
