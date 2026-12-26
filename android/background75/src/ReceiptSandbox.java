package io.joey.background;

import android.content.Context;
import androidx.javascriptengine.JavaScriptSandbox;
import androidx.javascriptengine.JavaScriptIsolate;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.TimeUnit;

/** Installed code only. Input crosses the sandbox as data, never as source text. */
final class ReceiptSandbox implements AutoCloseable {
    private final JavaScriptSandbox engine;
    private JavaScriptIsolate isolate;
    private int serial;

    ReceiptSandbox(Context context) throws Exception {
        if (!JavaScriptSandbox.isSupported()) throw new UnsupportedOperationException();
        var opening = JavaScriptSandbox.createConnectedInstanceAsync(context);
        try {
            engine = opening.get(15, TimeUnit.SECONDS);
        } catch (Exception problem) {
            opening.addListener(() -> {
                try { opening.get().close(); } catch (Exception ignored) { }
            }, Runnable::run);
            throw problem;
        }
        try (InputStream stream = context.getAssets().open("receipt-slice.js")) {
            if (!engine.isFeatureSupported(JavaScriptSandbox.JS_FEATURE_PROVIDE_CONSUME_ARRAY_BUFFER)
                    || !engine.isFeatureSupported(JavaScriptSandbox.JS_FEATURE_PROMISE_RETURN))
                throw new UnsupportedOperationException();
            ByteArrayOutputStream bytes = new ByteArrayOutputStream();
            byte[] buf = new byte[4096];
            for (int n; (n = stream.read(buf)) != -1;) bytes.write(buf, 0, n);
            if (!CheckInput.VERIFIER.equals(CheckInput.digest(bytes.toByteArray()))) throw new IOException();
            isolate = engine.createIsolate();
            String source = new String(bytes.toByteArray(), StandardCharsets.UTF_8);
            if (!"ready".equals(isolate.evaluateJavaScriptAsync(source).get(10, TimeUnit.SECONDS)))
                throw new IOException();
        } catch (Exception failure) {
            close();
            throw failure;
        }
    }

    String check(long from, String before, byte[] block) throws Exception {
        byte[] prefix = ("[" + from + ",\"" + before + "\"]\n").getBytes(StandardCharsets.US_ASCII);
        byte[] frame = new byte[prefix.length + block.length];
        System.arraycopy(prefix, 0, frame, 0, prefix.length);
        System.arraycopy(block, 0, frame, prefix.length, block.length);
        String name = "frame" + (++serial);
        isolate.provideNamedData(name, frame);
        return isolate.evaluateJavaScriptAsync("android.consumeNamedDataAsArrayBuffer('" + name +
            "').then(verifyReceipts)").get(15, TimeUnit.SECONDS);
    }

    @Override public void close() {
        try { if (isolate != null) isolate.close(); }
        finally { engine.close(); }
    }
}
