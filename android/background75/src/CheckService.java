package io.joey.background;

import android.app.job.JobParameters;
import android.app.job.JobService;
import java.util.HashMap;

/** Android callbacks stay on the main thread. Only the queue owns execution. */
public final class CheckService extends JobService {
    private final HashMap<Integer, Lease> live = new HashMap<>();

    final class Lease extends CheckQueue.Lease {
        final JobParameters params;
        Lease(JobParameters params) {
            super(params.getJobId(),params.getExtras());
            this.params = params;
        }
        @Override void finish() {
            getMainLooperHandler().post(() -> {
                int job = params.getJobId();
                if (live.get(job) != this) return;
                live.remove(job);
                jobFinished(params, false);
            });
        }
    }

    private android.os.Handler getMainLooperHandler() {
        return new android.os.Handler(getMainLooper());
    }

    @Override public boolean onStartJob(JobParameters params) {
        Lease lease = new Lease(params);
        Lease old = live.put(params.getJobId(), lease);
        if (old != null) old.stopped = true;
        CheckQueue.get(this).start(lease);
        return true;
    }

    @Override public boolean onStopJob(JobParameters params) {
        Lease lease = live.get(params.getJobId());
        if (lease == null || !lease.matches(params.getJobId(),params.getExtras())) return false;
        live.remove(params.getJobId());
        lease.stopped = true;
        CheckQueue.get(this).stop(lease);
        return true;
    }
}
