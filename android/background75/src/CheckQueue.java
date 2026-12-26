package io.joey.background;

import android.app.job.JobInfo;
import android.app.job.JobScheduler;
import android.content.ComponentName;
import android.content.Context;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.PersistableBundle;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.Set;
import java.util.WeakHashMap;
import java.io.EOFException;
import java.io.FileNotFoundException;
import java.io.InterruptedIOException;
import java.util.Objects;
import java.util.function.Consumer;
import java.util.concurrent.ThreadLocalRandom;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import static io.joey.background.CheckStore.Ticket;

/**
 * Screen subscriptions are disposable. A matching scheduled wake and a visible
 * request share a single serial executor and the same durable cursor.
 */
public final class CheckQueue {
    public enum Phase { PREPARING, QUEUED, CHECKING, PREPARED, WAITING, UNSUPPORTED, FAILED, SUPERSEDED }
    public interface Observer { void show(Phase phase, int verified, int total); }
    // Optional fixed-size stage telemetry. No slot, save, result or operation IDs.
    public interface Metrics { void stage(Phase phase, int verified, int total, boolean scheduled); }

    public final class Handle implements AutoCloseable {
        final CheckInput input;
        private final CheckWork work;
        private volatile Observer observer;
        private String attempt;
        private long sequence, delivered;
        private volatile Ticket proof;
        private volatile boolean prepared;
        private volatile boolean cancelled;
        private boolean lookupFailed;
        private volatile boolean revoked;
        Handle(CheckWork work, Observer observer) {
            this.input = work.input;
            this.work = work;
            this.observer = Objects.requireNonNull(observer);
        }
        private void invalidate() {
            if (revoked) return;
            revoked = true;
            proof = null;
            show(Phase.SUPERSEDED,0);
        }
        private void show(Phase phase, int n) {
            long event = ++sequence;
            main.post(() -> {
                Observer view = observer;
                if (view == null || event <= delivered || (revoked && phase != Phase.SUPERSEDED)) return;
                delivered = event;
                Phase state = work.current() ? phase : Phase.SUPERSEDED;
                if (state == Phase.PREPARED && !fresh()) state = Phase.SUPERSEDED;
                prepared = state == Phase.PREPARED;
                view.show(state, state == Phase.SUPERSEDED ? 0 : n, input.count);
            });
        }
        private boolean fresh() {
            Ticket t = proof;
            return !revoked && t != null && !t.expired() && t.ready() && attempt.equals(t.attempt);
        }
        // A freshness predicate only. The owner still checks the wanted screen and
        // performs any adoption inside its own serialized read of the durable head.
        public boolean preparedFor(CheckInput current) {
            return prepared && observer != null && input.same(current) && work.current() && fresh();
        }
        // Detaching a screen is distinct from cancelling the underlying operation.
        @Override public void close() { detach(false, null); }
        public void cancel() { detach(true, null); }
        /** Optional completion on the main thread after the last-writer fence. */
        public void cancel(Consumer<Boolean> finished) { detach(true, Objects.requireNonNull(finished)); }
        private synchronized void detach(boolean cancel, Consumer<Boolean> finished) {
            if (observer == null) return;
            cancelled = cancel;
            observer = null;
            lane.execute(() -> {
                boolean ok = withdrawn(cancel);
                if (finished != null) main.post(() -> finished.accept(ok));
            });
        }
        private boolean withdrawn(boolean cancel) {
            subscriptions.remove(this);
            if (attempt == null) return !lookupFailed;
            boolean last = cancel;
            for (Handle viewer : subscriptions)
                if (attempt.equals(viewer.attempt) && viewer.observer != null) last = false;
            Run run = active.get(input.slot);
            if (run != null) {
                if (!run.ticket.attempt.equals(attempt)) return true;
                run.views.remove(this);
                if (!last) { post(run); return true; }
                end(run, Phase.SUPERSEDED);
            }
            if (last) {
                // A final frame may have committed between the tap and this lane turn.
                try {
                    Ticket t = store.read(input.slot);
                    if (t != null && attempt.equals(t.attempt)) {
                        cancelPending(t);
                        store.remove(input.slot);
                    }
                } catch (Exception unreadable) {
                    metric(Phase.FAILED,0,input.count,false);
                    return false;
                }
            }
            return true;
        }
    }

    private static CheckQueue instance;
    public static synchronized CheckQueue get(Context context) {
        if (instance == null) instance = new CheckQueue(context.getApplicationContext());
        return instance;
    }

    static abstract class Lease {
        final int job;
        final String slot, attempt;
        volatile boolean stopped;
        Lease(int job, PersistableBundle extras) {
            this.job = job;
            slot = extras.getString("slot");
            attempt = extras.getString("attempt");
        }
        boolean matches(int id, PersistableBundle extras) {
            return job == id && slot != null && attempt != null &&
                    slot.equals(extras.getString("slot")) && attempt.equals(extras.getString("attempt"));
        }
        abstract void finish();
    }

    private static final class Run {
        final Ticket ticket;
        final CheckWork work;
        final ArrayList<Handle> views = new ArrayList<>();
        Lease lease;
        CheckStore.Staging staging;
        boolean posted;
        Run(Ticket t, CheckWork work) { ticket = t; this.work = work; }
        boolean leased() {
            boolean cancel = false;
            for (Handle h : views) {
                if (h.observer != null) return true;
                cancel |= h.cancelled;
            }
            return !cancel && lease != null && !lease.stopped;
        }
        boolean current() { return leased() && work.current() && !ticket.expired(); }
        void closeStaging() {
            if (staging != null) { staging.close(); staging = null; }
        }
    }

    private final Context app;
    private final ExecutorService lane = Executors.newSingleThreadExecutor();
    private final Handler main = new Handler(Looper.getMainLooper());
    private final HashMap<String,Run> active = new HashMap<>();
    // Includes viewers of a just-completed task without retaining a dismissed Activity.
    private final Set<Handle> subscriptions = Collections.newSetFromMap(new WeakHashMap<>());
    private final CheckStore store;
    interface Jobs {
        JobInfo getPendingJob(int id);
        int schedule(JobInfo item);
        void cancel(int id);
    }
    private final Jobs jobs;
    private final ComponentName service;
    private ReceiptSandbox engine;

    private CheckQueue(Context app) {
        this(app, new Jobs() {
            private final JobScheduler os = app.getSystemService(JobScheduler.class);
            public JobInfo getPendingJob(int id) { return os.getPendingJob(id); }
            public int schedule(JobInfo item) { return os.schedule(item); }
            public void cancel(int id) { os.cancel(id); }
        });
    }

    CheckQueue(Context app, Jobs jobs) {
        this.app = app;
        store = new CheckStore(app);
        this.jobs = jobs;
        service = new ComponentName(app, CheckService.class);
    }

    /** Both the source and the revocation guard must be independent of the Activity. */
    public Handle request(CheckWork work, Observer observer) {
        Handle h = new Handle(work, observer);
        lane.execute(() -> attach(h));
        return h;
    }

    private int unusedJob() {
        // Distinct job ids keep a delayed stop for an old attempt out of a new run.
        return 0x75000000 | ThreadLocalRandom.current().nextInt(1 << 24);
    }
    private boolean sameJob(Ticket t) {
        JobInfo item = jobs.getPendingJob(t.job);
        return item != null && service.equals(item.getService())
                && t.input.slot.equals(item.getExtras().getString("slot"))
                && t.attempt.equals(item.getExtras().getString("attempt"));
    }
    private void cancelPending(Ticket t) {
        try { if (sameJob(t)) jobs.cancel(t.job); }
        catch (RuntimeException denied) { /* job must still match the saved attempt */ }
    }

    private void schedule(Ticket t) {
        // Extras are opaque lookup tokens only. The worker reopens the authenticated state.
        PersistableBundle args = new PersistableBundle();
        args.putString("slot", t.input.slot);
        args.putString("attempt", t.attempt);
        try {
            if (sameJob(t)) return;
            if (jobs.getPendingJob(t.job) != null) return; // never replace another task
            if (Build.VERSION.SDK_INT >= 31) {
                try {
                    JobInfo priority = new JobInfo.Builder(t.job, service).setExtras(args).setExpedited(true).build();
                    if (jobs.schedule(priority) == JobScheduler.RESULT_SUCCESS) return;
                } catch (RuntimeException quota) { /* try regular scheduling once */ }
                if (jobs.getPendingJob(t.job) != null) return;
            }
            JobInfo.Builder ordinary = new JobInfo.Builder(t.job, service).setExtras(args);
            // API 26–28 reject a job without a constraint. Zero adds no delay.
            if (Build.VERSION.SDK_INT < 29) ordinary.setMinimumLatency(0L);
            jobs.schedule(ordinary.build());
        } catch (RuntimeException unavailable) {
            // The foreground path stays usable, even with a restricted scheduler.
        }
    }

    private void attach(Handle handle) {
        CheckInput input = handle.input;
        CheckWork work = handle.work;
        String slot = input.slot;
        Run run = active.get(slot);
        if (handle.cancelled) {
            // A tap can beat attach on the lane. Bind the matching existing attempt
            // now, so withdrawal can fence it without ever creating a new one.
            try {
                Ticket t = run == null ? store.read(slot) : run.ticket;
                if (t != null && t.input.same(input)) handle.attempt = t.attempt;
            } catch (Exception missing) { handle.lookupFailed = true; }
            return;
        }
        if (!work.current()) { handle.invalidate(); return; }
        for (Handle older : subscriptions) {
            if (older.input.slot.equals(slot) && !input.same(older.input)) older.invalidate();
        }
        if (run != null && (!run.ticket.input.same(input) || !run.work.current() || run.ticket.expired())) {
            end(run, Phase.SUPERSEDED);
            run = null;
        }
        try {
            if (run == null) {
                Ticket t;
                store.prune(active.keySet());
                try { t = store.read(slot); }
                catch (CheckStore.Invalid | EOFException | FileNotFoundException damaged) {
                    store.remove(slot); // only a replaceable check cache
                    t = null;
                }
                if (handle.cancelled) {
                    if (t != null && t.input.same(input)) handle.attempt = t.attempt;
                    return;
                }
                if (!work.current()) { handle.invalidate(); return; }
                Ticket previous = null;
                if (t != null && !t.input.same(input)) {
                    cancelPending(t);
                    if (t.input.same(work.previous)) previous = t;
                    else store.remove(slot);
                    t = null;
                }
                if (t == null) t = store.intent(input, unusedJob(), previous, work.plan);
                checkCursor(t,work);
                handle.attempt = t.attempt;
                subscriptions.add(handle);
                for (Handle old : subscriptions) if (old.input.slot.equals(slot)
                        && !t.attempt.equals(old.attempt)) old.invalidate();
                if (t.ready()) {
                    handle.proof = t;
                    handle.show(Phase.PREPARED, t.done);
                    return;
                }
                run = new Run(t,work);
                active.put(slot, run);
                run.views.add(handle);
                schedule(t);
                if (!t.staged) {
                    emit(run, Phase.PREPARING);
                    run.staging = store.new Staging(t, work.source);
                }
            } else {
                handle.attempt = run.ticket.attempt;
                subscriptions.add(handle);
                run.views.add(handle);
            }
            if (run.ticket.staged) handle.show(run.ticket.done == 0 ? Phase.QUEUED : Phase.CHECKING, run.ticket.done);
            else if (run.views.size() > 1) handle.show(Phase.PREPARING, 0);
            post(run);
        } catch (Exception error) {
            handle.lookupFailed = true;
            if (run != null) end(run, Phase.WAITING);
            else handle.show(Phase.WAITING, 0);
        }
    }

    private static void checkCursor(Ticket t, CheckWork work) throws CheckStore.Invalid {
        if (!t.input.same(work.input) || (work.plan != null && work.plan.offset(t.done) != t.offset))
            throw new CheckStore.Invalid("check.cursor");
    }

    void start(Lease lease) {
        lane.execute(() -> {
            String slot = lease.slot, attempt = lease.attempt;
            try {
                if (lease.stopped || !CheckInput.hash(slot)) { lease.finish(); return; }
                Run run = active.get(slot);
                Ticket t = run == null ? store.read(slot) : run.ticket;
                if (t == null || !t.attempt.equals(attempt) || t.job != lease.job
                        || t.ready()) { lease.finish(); return; }
                if (run == null) {
                    CheckWork work = app instanceof CheckWork.Resolver
                            ? ((CheckWork.Resolver)app).reopen(t.input) : null;
                    if (work == null || !t.input.same(work.input) || !work.current() || lease.stopped) {
                        lease.finish();
                        return;
                    }
                    checkCursor(t,work);
                    run = new Run(t,work);
                    if (!t.staged) run.staging = store.new Staging(t,work.source);
                    active.put(slot, run);
                }
                run.lease = lease;
                post(run);
            } catch (Exception failure) { lease.finish(); }
        });
    }

    void stop(Lease lease) {
        lane.execute(() -> {
            Run run = active.get(lease.slot);
            if (run == null || run.lease != lease) return;
            run.lease = null;
            post(run);
        });
    }

    private void post(Run run) {
        if (run.posted) return;
        run.posted = true;
        lane.execute(() -> step(run));
    }
    private void park(Run run) {
        // Never retry a partially consumed stream, even if a new subscription is
        // already in the lane. Only a sealed ticket can outlive this writer.
        run.closeStaging();
        active.remove(run.ticket.input.slot);
        if (run.lease != null && !run.lease.stopped) run.lease.finish();
        closeIfIdle();
    }
    private void step(Run run) {
        run.posted = false;
        Ticket t = run.ticket;
        if (active.get(t.input.slot) != run) return;
        // Do not race the queued detach by forgetting a cancellation here.
        for (Handle h : run.views) if (h.observer == null) return; // detach will post once
        if (!run.leased()) {
            // A later scheduled start or visible attach reopens the last verified block.
            park(run);
            return;
        }
        try {
            if (!run.current()) { discard(run); return; }
            if (run.staging != null) {
                run.staging.next(run::current);
                if (!run.work.current()) { discard(run); return; }
                if (t.staged) {
                    run.closeStaging();
                    for (Handle view : run.views) view.show(Phase.QUEUED,0);
                }
                post(run);
                return;
            }
            if (run.work.plan != null) {
                int ordinal = t.done;
                store.checkPart(t,run.work.plan,() -> run.work.parts.open(ordinal),run::current);
            } else {
                if (engine == null) engine = new ReceiptSandbox(app);
                store.advance(t, engine, run::current);
            }
            if (!run.work.current()) { discard(run); return; }
            if (t.ready()) end(run, Phase.PREPARED);
            else {
                emit(run, Phase.CHECKING);
                post(run);
            }
        } catch (InterruptedIOException paused) {
            if (!run.work.current() || t.expired()) discard(run);
            else if (!run.leased()) park(run);
            else end(run,Phase.WAITING);
        } catch (UnsupportedOperationException absent) {
            end(run, Phase.UNSUPPORTED);
        } catch (CheckStore.Invalid | LocalChecks.Invalid | EOFException bad) {
            end(run, Phase.FAILED);
        } catch (FileNotFoundException missing) {
            end(run, t.input.localFiles() ? Phase.WAITING : Phase.FAILED);
        } catch (Exception transientFailure) {
            end(run, Phase.WAITING);
        }
    }

    private void discard(Run run) {
        end(run, Phase.SUPERSEDED);
        try { store.remove(run.ticket.input.slot); }
        catch (Exception failure) { metric(Phase.FAILED, 0, run.ticket.input.count, false); }
    }

    private void metric(Phase phase, int n, int total, boolean scheduled) {
        if (app instanceof Metrics) ((Metrics)app).stage(phase, n, total, scheduled);
    }
    private void emit(Run run, Phase phase) {
        Ticket t = run.ticket;
        metric(phase, t.done, t.input.count, run.lease != null && !run.lease.stopped);
        for (Handle h : run.views) {
            if (phase == Phase.PREPARED) h.proof = t;
            if (phase == Phase.SUPERSEDED) h.invalidate();
            else h.show(phase,t.done);
        }
    }
    private void end(Run run, Phase phase) {
        Ticket t = run.ticket;
        run.closeStaging();
        active.remove(t.input.slot);
        emit(run, phase);
        if (run.lease != null && !run.lease.stopped) run.lease.finish();
        else cancelPending(t);
        if (phase == Phase.FAILED) {
            try { store.remove(t.input.slot); } catch (Exception ignored) { }
        }
        closeIfIdle();
    }
    private void closeIfIdle() {
        if (active.isEmpty() && engine != null) {
            engine.close();
            engine = null;
        }
    }
}
