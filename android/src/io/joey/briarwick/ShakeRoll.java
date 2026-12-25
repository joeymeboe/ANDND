package io.joey.briarwick;

import android.content.Context;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.os.SystemClock;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

// Only a one-use gesture receipt crosses the bridge, never sensor readings,
// game credentials or a roll value. All listener operations run on the UI thread.
final class ShakeRoll {
    private final WebView game;
    private final String page;
    private final SensorManager manager;
    private final Sensor sensor;
    private boolean loaded, resumed, focused;
    private String ticket;
    private long fired;
    private SensorEventListener listener;

    ShakeRoll(WebView game, String page) {
        this.game = game;
        this.page = page;
        manager = (SensorManager) game.getContext().getSystemService(Context.SENSOR_SERVICE);
        sensor = manager == null ? null : manager.getDefaultSensor(Sensor.TYPE_ACCELEROMETER);
    }

    synchronized void loaded(String url) {
        loaded = page.equals(url) && page.equals(game.getUrl());
        lifecycle();
    }
    synchronized void resume(boolean value) {
        resumed = value;
        lifecycle();
    }
    synchronized void focus(boolean value) {
        focused = value;
        lifecycle();
    }
    private void lifecycle() {
        ticket = null;
        stop();
        if (ready()) game.evaluateJavascript("window.RollPrompt?.refresh()", null);
    }
    private boolean ready() { return loaded && resumed && focused && sensor != null; }
    private void stop() {
        if (listener != null) manager.unregisterListener(listener);
        listener = null;
    }
    @JavascriptInterface public boolean available() { return sensor != null; }

    @JavascriptInterface public synchronized boolean arm(String id) {
        if (!ready() || id == null || !id.matches("[0-9a-f]{32}")) return false;
        ticket = id;
        fired = 0;
        return game.post(() -> start(id));
    }
    @JavascriptInterface public synchronized void disarm(String id) {
        if (id != null && id.equals(ticket)) {
            ticket = null;
            game.post(() -> {
                synchronized (ShakeRoll.this) { if (ticket == null) stop(); }
            });
        }
    }
    // A posted WebView callback might survive a pause. Validate the ticket
    // again synchronously when JS actually handles the gesture.
    @JavascriptInterface public synchronized boolean consume(String id) {
        if (!ready() || id == null || !id.equals(ticket) || fired == 0) return false;
        ticket = null;
        return SystemClock.elapsedRealtime() - fired <= 700;
    }
    private synchronized void start(String id) {
        if (!id.equals(ticket)) return;
        stop();
        if (!ready() || !page.equals(game.getUrl()) || !game.isShown()) {
            failed(id);
            return;
        }
        final Detector detector = new Detector();
        final long start = SystemClock.elapsedRealtimeNanos();
        listener = new SensorEventListener() {
            public void onAccuracyChanged(Sensor sensor, int accuracy) {}
            public void onSensorChanged(SensorEvent e) {
                synchronized (ShakeRoll.this) {
                    if (this != listener || !id.equals(ticket) || e.timestamp < start) return;
                    if (!ready() || !game.isShown() || !page.equals(game.getUrl())) {
                        failed(id);
                        return;
                    }
                    if (SystemClock.elapsedRealtimeNanos() - e.timestamp > 150000000L) return;
                    float[] a = e.values;
                    if (detector.sample(e.timestamp / 1000000L, a[0], a[1], a[2])) {
                        stop();
                        fired = SystemClock.elapsedRealtime();
                        game.evaluateJavascript("window.RollPrompt?.shake('" + id + "')", null);
                    }
                }
            }
        };
        try {
            if (!manager.registerListener(listener, sensor, SensorManager.SENSOR_DELAY_GAME)) failed(id);
        } catch (RuntimeException unavailable) {
            failed(id);
        }
    }
    private void failed(String id) {
        ticket = null;
        stop();
        game.evaluateJavascript("window.RollPrompt?.unavailable('" + id + "')", null);
    }

    // Fresh detector per registration. Require stillness, then two peaks
    // with a trough. A long sample gap or one isolated jolt resets the gate.
    static final class Detector {
        private long last = -1, quiet = -1, first = -1;
        private boolean armed, valley, done;
        boolean sample(long ms, float x, float y, float z) {
            if (done || ms <= last) return false;
            double g = Math.sqrt(x*x + y*y + z*z) / 9.80665;
            if (ms - last > 120 || !Double.isFinite(g) || first >= 0 && ms - first > 400) {
                armed = false;
                quiet = first = -1;
            }
            last = ms;
            if (!armed) {
                if (!(g >= .85 && g <= 1.15)) quiet = -1;
                else if (quiet < 0) quiet = ms;
                else if (ms - quiet >= 650) armed = true;
                return false;
            }
            if (first >= 0 && g < 1.3) valley = true;
            if (g >= 2.2 && Double.isFinite(g)) {
                if (first < 0) {
                    first = ms;
                    valley = false;
                } else if (valley && ms - first >= 80) done = true;
            }
            return done;
        }
    }
}
