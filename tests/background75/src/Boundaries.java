package io.joey.background;

import android.app.job.JobInfo;
import android.app.job.JobScheduler;
import android.content.Context;
import android.content.ContextWrapper;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicBoolean;
import static io.joey.background.CheckQueue.Phase.*;

/** Only the scheduler and immutable owners are supplied. Android owns files, main, keys and sandbox. */
public final class Boundaries extends ContextWrapper implements CheckQueue.Jobs,
        CheckQueue.Metrics, CheckWork.Resolver {
    private final Handler main = new Handler(Looper.getMainLooper());
    private final CheckQueue queue;
    private final CheckScreen screen;
    private final Object destination = new Object();
    private final String slot = pin(UUID.randomUUID().toString()), binding = pin("authority");
    private final BlockingQueue<String> events = new LinkedBlockingQueue<>();
    private final BlockingQueue<Boolean> fenced = new LinkedBlockingQueue<>();
    private volatile CheckWork allowed;
    private volatile boolean schedule, fenceAtCommit;
    private volatile Lease previous, live;
    private int priority, ordinary, opened, suffix, attempts;
    private final CheckScreen.View view = (stage,state,n,total) ->
            events.add(stage + "/" + state + "/" + n + "/" + total);

    private Boundaries(Context app) {
        super(app);
        queue = new CheckQueue(this,this);
        screen = new CheckScreen(queue);
    }

    public static void run(Context app) {
        new Thread(() -> {
            Boundaries test = new Boundaries(app);
            try {
                test.verify();
                Log.i("BG75","PASS fences staging suffix retry authority cleanup");
            } catch (Throwable e) {
                Log.e("BG75","ERROR " + e.getClass().getSimpleName(),e);
            }
        },"disposable-proof").start();
    }

    private static String pin(String word) { return CheckInput.digest(bytes(word)); }
    private static byte[] bytes(String text) { return text.getBytes(StandardCharsets.US_ASCII); }
    private static void need(boolean ok, String name) {
        if (!ok) throw new AssertionError(name);
    }
    private static void await(CountDownLatch latch) {
        try { need(latch.await(25,TimeUnit.SECONDS),"latch"); }
        catch (InterruptedException e) { throw new AssertionError(e); }
    }
    private void ui(Runnable action) throws Exception {
        FutureTask<Void> done = new FutureTask<>(action,null);
        main.post(done);
        done.get(25,TimeUnit.SECONDS);
    }
    private void event(String expected) throws Exception {
        String actual = events.poll(25,TimeUnit.SECONDS);
        need(expected.equals(actual),expected+" received "+actual);
    }
    private void show(CheckWork work) throws Exception {
        ui(() -> screen.show(destination,work,6,view));
    }
    private void acknowledge() throws Exception {
        need(Boolean.TRUE.equals(fenced.poll(25,TimeUnit.SECONDS)),"cancel");
    }
    private static final class Lease extends CheckQueue.Lease {
        final CountDownLatch ended = new CountDownLatch(1);
        Lease(JobInfo job) { super(job.getId(),job.getExtras()); }
        @Override void finish() { ended.countDown(); }
    }
    @Override public JobInfo getPendingJob(int job) { return null; }
    @Override public void cancel(int job) { throw new AssertionError("foreign job"); }
    @Override public int schedule(JobInfo job) {
        if (android.os.Build.VERSION.SDK_INT >= 31 && job.isExpedited()) {
            priority++;
            throw new IllegalStateException("quota");
        }
        ordinary++;
        previous = live;
        live = new Lease(job);
        if (!schedule) return JobScheduler.RESULT_FAILURE;
        need(!previous.matches(job.getId(),job.getExtras()),"old attempt");
        queue.start(live);
        previous.stopped = true;
        queue.stop(previous);
        return JobScheduler.RESULT_SUCCESS;
    }
    @Override public CheckWork reopen(CheckInput input) {
        return allowed != null && allowed.input.same(input) ? allowed : null;
    }
    @Override public void stage(CheckQueue.Phase phase, int n, int count, boolean scheduled) {
        if (phase == PREPARED && fenceAtCommit) {
            fenceAtCommit = false;
            // After durable publication, ahead of the main-thread result callback.
            main.post(() -> screen.cancel(fenced::add));
        }
        if (phase == PREPARED && scheduled) events.add("hidden/" + n);
    }

    private void verify() throws Exception {
        LocalChecks.Part a = new LocalChecks.Part(1,pin("a")), b = new LocalChecks.Part(1,pin("b"));
        LocalChecks.Plan first = new LocalChecks.Plan(binding,a), both = new LocalChecks.Plan(binding,a,b);
        CheckWork one = CheckWork.files(slot,first,i -> {
            opened++;
            return new ByteArrayInputStream(bytes("a"));
        },() -> true);
        fenceAtCommit = true;
        show(one);
        event("6/QUEUED/0/1");
        acknowledge();
        need(ordinary == 1 && priority == (android.os.Build.VERSION.SDK_INT >= 31 ? 1 : 0),"denial");
        show(one);
        event("6/QUEUED/0/1");
        event("6/PREPARED/1/1");
        need(opened == 2,"last cancellation");
        ui(() -> {
            need(!screen.take(new Object(),one.input),"destination");
            need(screen.take(destination,one.input) && !screen.take(destination,one.input),"once");
        });
        Log.i("BG75","DENIED final-cancel fresh-read single-consumption");

        CountDownLatch reading = new CountDownLatch(1), resume = new CountDownLatch(1);
        CheckWork extra = CheckWork.files(slot,both,i -> {
            need(i == 1 && ++suffix == 1,"reread");
            reading.countDown();
            await(resume);
            return new ByteArrayInputStream(bytes("b"));
        },() -> true).appendTo(one.input);
        schedule = true;
        allowed = extra;
        show(extra);
        event("6/CHECKING/1/2");
        await(reading);
        ui(screen::hide);
        resume.countDown();
        event("hidden/2");
        await(live.ended);
        schedule = false;
        show(extra);
        event("6/PREPARED/2/2");
        ui(() -> {
            need(!screen.take(destination,one.input),"wrong head");
            screen.close();
            need(!screen.wants(destination) && !screen.take(destination,extra.input),"back");
        });
        Log.i("BG75","APPEND verified=1+1 old-stop-ignored hidden-ready return-direct back-fenced");

        // Hold the writer inside an EOF read. Queue an immediate cancellation
        // of the completed file ticket before its attach can execute.
        String old = pin("old"), fresh = pin("new");
        String row = "{\"actor\":\"seat.one\",\"after\":\""+fresh+"\",\"before\":\""+old+
                "\",\"command\":\"order.n1\",\"outcome\":\"committed\",\"payload\":\""+pin("p")+
                "\",\"revision\":1,\"transaction\":\"change.n1\",\"writer\":\"session\"}\n";
        CheckInput receipt = new CheckInput(pin(slot),binding,0,old,fresh,1,pin(row));
        CountDownLatch seal = new CountDownLatch(1), release = new CountDownLatch(1);
        CheckWork stage = CheckWork.receipts(receipt,() -> {
            if (++attempts > 1) return new ByteArrayInputStream(bytes(row));
            return new ByteArrayInputStream(bytes(row)) {
                @Override public int read(byte[] buf,int off,int size) {
                    int n = super.read(buf,off,size);
                    if (n < 0) { seal.countDown(); await(release); }
                    return n;
                }
            };
        },() -> true);
        show(stage);
        event("6/PREPARING/0/1");
        await(seal);
        ui(() -> {
            queue.request(extra,(p,n,t) -> events.add("late")).cancel(fenced::add);
            screen.hide();
            screen.show(destination,stage,6,view);
        });
        release.countDown();
        acknowledge();
        event("6/PREPARING/0/1");
        event("6/QUEUED/0/1");
        event("6/PREPARED/1/1");
        need(attempts == 2 && new CheckStore(this).read(slot) == null,"incomplete or unfenced");
        need(!new File(getNoBackupFilesDir(),"checks75/"+receipt.slot+".input").exists(),"staging");
        Log.i("BG75","INTERRUPT unpublished-reopened count=2 immediate-cancel cleared staging-removed");

        AtomicBoolean authorized = new AtomicBoolean(true);
        CheckWork transientRead = CheckWork.files(slot,both,i -> {
            if (i == 1) throw new IOException();
            return new ByteArrayInputStream(bytes("a"));
        },authorized::get);
        show(transientRead);
        event("6/QUEUED/0/2");
        event("6/CHECKING/1/2");
        event("6/WAITING/1/2");
        CheckWork replaced = CheckWork.files(slot,both,i -> {
            need(i == 1,"lost prefix");
            authorized.set(false);
            return new ByteArrayInputStream(bytes("b"));
        },authorized::get);
        ui(() -> {
            need(screen.retry(destination,replaced,6,view),"retry");
            need(!screen.retry(destination,replaced,6,view),"duplicate retry");
        });
        // Revocation may beat the queued snapshot. Either a proven prefix or
        // immediate supersession is valid, never a stale ready result.
        String result = events.poll(25,TimeUnit.SECONDS);
        if ("6/CHECKING/1/2".equals(result)) result = events.poll(25,TimeUnit.SECONDS);
        need("6/SUPERSEDED/0/2".equals(result),"revoke");
        ui(() -> {
            need(!screen.take(destination,replaced.input),"stale");
            screen.cancel(fenced::add);
        });
        acknowledge();
        need(new CheckStore(this).read(slot) == null,"revoked");
        Log.i("BG75","RETRY prefix=1 duplicate-rejected stale-owner-rejected");
    }
}
