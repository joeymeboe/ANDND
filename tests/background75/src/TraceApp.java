package io.joey.bgcheck;

import android.app.Application;
import android.os.PowerManager;
import android.os.SystemClock;
import android.util.Log;
import io.joey.background.CheckInput;
import io.joey.background.CheckQueue;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Synthetic fixture only. No Activity or subscription is required to observe a durable checkpoint. */
public final class TraceApp extends Application implements CheckQueue.Metrics {
    private static final int TOTAL = 12288;
    final ExecutorService prepare = Executors.newSingleThreadExecutor();
    volatile boolean visible;
    private byte[] stream;
    private String first, last;
    private int sourceOpens;
    private final static String PAYLOAD = digest("disposable");
    private static String digest(String value) {
        return CheckInput.digest(value.getBytes(StandardCharsets.US_ASCII));
    }

    void mark(String event, int done, boolean job) {
        boolean lit = getSystemService(PowerManager.class).isInteractive();
        Log.i("BG75",event+" "+SystemClock.elapsedRealtime()+" "+done+" "+(visible?1:0)+" "+(job?1:0)+" "+(lit?1:0));
    }

    CheckInput sample(String run) {
        if (stream == null) {
            first = digest("begin");
            String prior = first;
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            for (int i = 1; i <= TOTAL; i++) {
                String head = digest("head."+i);
                String row = "{\"actor\":\"seat.one\",\"after\":\""+head+"\",\"before\":\""+prior+
                    "\",\"command\":\"order.n"+i+"\",\"outcome\":\"committed\",\"payload\":\""+PAYLOAD+
                    "\",\"revision\":"+i+",\"transaction\":\"change.n"+i+"\",\"writer\":\"session\"}\n";
                byte[] bytes = row.getBytes(StandardCharsets.US_ASCII);
                out.write(bytes,0,bytes.length);
                prior = head;
            }
            last = prior;
            stream = out.toByteArray();
        }
        return new CheckInput(digest("same-slot"), digest("fixture."+run), 0, first, last, TOTAL,
                CheckInput.digest(stream));
    }

    ByteArrayInputStream open() {
        mark("SOURCE", ++sourceOpens, false);
        return new ByteArrayInputStream(stream);
    }

    @Override public void stage(CheckQueue.Phase phase, int done, int total, boolean job) {
        mark(phase.name(), done, job);
    }
}
