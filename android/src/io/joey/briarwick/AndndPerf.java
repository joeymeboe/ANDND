package io.joey.briarwick;

import android.app.Activity;
import android.app.ActivityManager;
import android.os.Build;
import android.os.Debug;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.PowerManager;
import android.view.FrameMetrics;
import android.view.Window;
import android.webkit.JavascriptInterface;
import java.io.File;
import java.util.Arrays;
import java.util.function.LongSupplier;

/** App process and host Window only. No identifiers, content or transport. */
final class AndndPerf {
    private final Activity host;
    private boolean visible, requested;
    private volatile boolean active;
    private HandlerThread worker;
    private volatile Frames frames;
    private HandlerThread sampler;
    private volatile Poll poll;

    private final class Poll implements Runnable {
        final Handler handler;
        final int refresh;
        volatile int[] latest;
        Poll(Handler handler) {
            this.handler = handler;
            refresh = read(() -> Math.round(host.getWindowManager().getDefaultDisplay().getRefreshRate()));
        }
        @Override public void run() {
            if (poll != this) return;
            latest = measure(refresh);
            if (poll == this) handler.postDelayed(this, 1000);
        }
    }

    AndndPerf(Activity activity) { host = activity; }

    // Lifecycle and subscription changes are serialized by the UI thread.
    boolean recording() { return requested; }
    void foreground(boolean value) { visible = value; update(); }
    void reset() { requested = false; update(); }

    @JavascriptInterface public void enabled(boolean value) {
        host.runOnUiThread(() -> { requested = value; update(); });
    }

    private void update() {
        if (active == (visible && requested)) return;
        Window window = host.getWindow();
        if (!active) {
            sampler = new HandlerThread("AndndProcess");
            sampler.start();
            poll = new Poll(new Handler(sampler.getLooper()));
            poll.handler.post(poll);
            if (window.getDecorView().isHardwareAccelerated()) {
                worker = new HandlerThread("AndndFrames");
                worker.start();
                Frames next = new Frames();
                try {
                    window.addOnFrameMetricsAvailableListener(next, new Handler(worker.getLooper()));
                    frames = next;
                } catch (RuntimeException unsupported) {
                    worker.quit();
                    worker = null;
                }
            }
            active = true;
        } else {
            active = false;
            poll = null;
            sampler.quit();
            sampler = null;
            Frames old = frames;
            frames = null;
            if (old != null) {
                try { window.removeOnFrameMetricsAvailableListener(old); }
                catch (RuntimeException detached) { /* Window already gone. */ }
                worker.quit();
                worker = null;
            }
        }
    }

    private static int bound(long n) { return n < 0 ? -1 : (int)Math.min(Integer.MAX_VALUE, n); }
    private static int read(LongSupplier source) {
        try { return bound(source.getAsLong()); }
        catch (RuntimeException unavailable) { return -1; }
    }

    private static final class Frames implements Window.OnFrameMetricsAvailableListener {
        private int count, slow, longest = -1, gpu = -1, drops;
        @Override public synchronized void onFrameMetricsAvailable(Window w, FrameMetrics m, int lost) {
            drops = bound((long)drops + lost);
            long duration = m.getMetric(FrameMetrics.TOTAL_DURATION);
            if (duration >= 0) {
                count = bound(count + 1L);
                if (duration > 32000000L) slow = bound(slow + 1L);
                longest = Math.max(longest, bound(duration / 1000));
            }
            if (Build.VERSION.SDK_INT >= 31) {
                long ns = m.getMetric(FrameMetrics.GPU_DURATION);
                if (ns >= 0) gpu = Math.max(gpu, bound(ns / 1000));
            }
        }
        synchronized void drain(int[] a) {
            if (count == 0 && drops == 0) return;
            a[14] = count; a[15] = slow; a[16] = longest; a[17] = gpu; a[18] = drops;
            count = slow = drops = 0;
            longest = gpu = -1;
        }
    }

    // Fixed v1 vector, sampled on the WebView bridge thread at low frequency.
    @JavascriptInterface public String sample() {
        Poll current = poll;
        int[] latest = current == null ? null : current.latest;
        if (active && latest != null) {
            int[] result = latest.clone();
            Frames snapshot = frames;
            if (snapshot != null) snapshot.drain(result);
            if (current == poll) return Arrays.toString(result);
        }
        return Arrays.toString(empty());
    }

    private static int[] empty() {
        int[] a = new int[20];
        Arrays.fill(a, -1);
        return a;
    }

    private int[] measure(int refresh) {
        int[] a = empty();
        ActivityManager am = host.getSystemService(ActivityManager.class);
        PowerManager pm = host.getSystemService(PowerManager.class);
        Runtime rt = Runtime.getRuntime();
        a[0] = Build.VERSION.SDK_INT;
        a[1] = rt.availableProcessors();
        a[2] = read(() -> am.getMemoryClass());
        a[3] = read(() -> am.isLowRamDevice() ? 1 : 0);
        a[4] = bound(android.os.Process.getElapsedCpuTime());
        a[5] = read(() -> new File("/proc/self/task").list().length);
        a[6] = read(() -> Long.parseLong(Debug.getRuntimeStat("art.gc.gc-count")));
        a[7] = read(() -> Long.parseLong(Debug.getRuntimeStat("art.gc.gc-time")));
        a[8] = bound((rt.totalMemory() - rt.freeMemory()) / 1024);
        a[9] = bound(rt.maxMemory() / 1024);
        a[10] = read(() -> Debug.getNativeHeapAllocatedSize() / 1024);
        a[11] = read(() -> {
            ActivityManager.MemoryInfo memory = new ActivityManager.MemoryInfo();
            am.getMemoryInfo(memory);
            return memory.availMem / 1048576;
        });
        if (Build.VERSION.SDK_INT >= 29) a[12] = read(() -> pm.getCurrentThermalStatus());
        a[13] = read(() -> pm.isPowerSaveMode() ? 1 : 0);
        a[19] = refresh;
        return a;
    }
}
