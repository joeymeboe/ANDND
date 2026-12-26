package io.joey.background;

import android.os.Looper;
import java.util.Objects;
import java.util.function.Consumer;

/**
 * One main-thread controller per navigation owner. Use an opaque destination
 * object per entry, retained across Home, and a fresh view on each attach.
 * A job has no reference to the destination or permission to navigate.
 */
public final class CheckScreen implements AutoCloseable {
    public interface View {
        void update(int stage, CheckQueue.Phase state, int verified, int total);
    }
    private final CheckQueue queue;
    private CheckQueue.Handle handle;
    private Object wanted;
    private CheckInput input;
    private long generation;
    private boolean consumed;
    private CheckQueue.Phase last;

    public CheckScreen(CheckQueue queue) { this.queue = Objects.requireNonNull(queue); }

    private static void main() {
        if (Looper.myLooper() != Looper.getMainLooper()) throw new IllegalStateException("check.thread");
    }

    // #62. These checks can describe local progress but cannot count replayed
    // game decisions (11) or claim that the game is open (12).
    private static boolean supported(int stage) {
        return stage == 4 || stage == 6 || stage == 7 || stage == 8 ||
                stage == 9 || stage == 10 || stage == 23;
    }

    /** For first entry, a change of destination, or onStart with a fresh capability. */
    public void show(Object destination, CheckWork work, int stage, View view) {
        main();
        Objects.requireNonNull(destination);
        Objects.requireNonNull(view);
        if (!supported(stage)) throw new IllegalArgumentException("check.stage");
        boolean same = wanted == destination && work.input.same(input);
        if (same && consumed) return;
        hide();
        wanted = destination;
        input = work.input;
        consumed = false;
        long subscription = generation;
        // Do not draw a new empty cover. The first event is the serialized
        // snapshot, including a possible immediate PREPARED on warm return.
        handle = queue.request(work, (phase,n,total) -> {
            if (generation != subscription || wanted != destination || consumed) return;
            last = phase;
            view.update(stage,phase,n,total);
        });
    }

    /** Called by the visible owner under its current-head guard, before presenting once. */
    public boolean take(Object destination, CheckInput fresh) {
        main();
        if (wanted != destination || handle == null || consumed ||
                last != CheckQueue.Phase.PREPARED || !handle.preparedFor(fresh)) return false;
        consumed = true;
        hide();
        return true;
    }

    /** Home or screen off. Release the view while keeping only the requested route. */
    public void hide() {
        main();
        generation++;
        last = null;
        if (handle != null) handle.close();
        handle = null;
    }

    /** Back or a different route. A later onStart may only reattach a wanted entry. */
    @Override public void close() {
        hide();
        wanted = null;
        input = null;
        consumed = false;
    }

    public boolean wants(Object destination) {
        main();
        return destination != null && destination == wanted && !consumed;
    }

    /** Withdraw immediately. Acknowledge cache cleanup separately from screen intent. */
    public void cancel(Consumer<Boolean> finished) {
        main();
        Objects.requireNonNull(finished);
        CheckQueue.Handle previous = handle;
        handle = null;
        close();
        if (previous == null) { finished.accept(false); return; }
        long withdrawn = generation;
        previous.cancel(ok -> {
            if (withdrawn == generation) finished.accept(ok);
        });
    }

    /** A retry is a new explicit request, never a callback from an old screen. */
    public boolean retry(Object destination, CheckWork fresh, int stage, View view) {
        main();
        if (!wants(destination) || !fresh.input.same(input) ||
                (last != CheckQueue.Phase.WAITING && last != CheckQueue.Phase.FAILED
                && last != CheckQueue.Phase.UNSUPPORTED)) return false;
        // WAITING and UNSUPPORTED may retain a verified prefix. Reattach once to
        // that durable job. FAILED has already invalidated its cache.
        show(destination,fresh,stage,view);
        return true;
    }
}
