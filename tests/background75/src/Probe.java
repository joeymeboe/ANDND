package io.joey.bgcheck;

import android.app.Activity;
import android.os.Bundle;
import android.view.Gravity;
import android.widget.TextView;
import io.joey.background.CheckInput;
import io.joey.background.CheckQueue;
import io.joey.background.CheckWork;
import io.joey.background.Boundaries;

public final class Probe extends Activity {
    private TraceApp state;
    private CheckQueue.Handle handle;
    private TextView label;
    private String profile;
    private int epoch;
    private int cursor;
    private boolean hide, warm, joined;
    private CheckInput changed;

    @Override public void onCreate(Bundle saved) {
        super.onCreate(saved);
        state = (TraceApp)getApplication();
        profile = getIntent().getStringExtra("profile");
        if ("r2".equals(profile)) return;
        if (!"away".equals(profile) && !"lock".equals(profile)
                && !"checkpoint".equals(profile) && !"recover".equals(profile)) profile = "control";
        hide = "away".equals(profile) && saved == null && !getIntent().getBooleanExtra("return",false);
        label = new TextView(this);
        label.setGravity(Gravity.CENTER);
        label.setText("Preparing a disposable receipt stream");
        setContentView(label);
    }

    @Override protected void onStart() {
        super.onStart();
        if ("r2".equals(profile)) {
            if (epoch++ == 0) Boundaries.run(state);
            return;
        }
        state.visible = true;
        state.mark("START_"+profile, cursor, false);
        int ticket = ++epoch;
        state.prepare.execute(() -> {
            CheckInput sample = state.sample("recover".equals(profile) ? "checkpoint" : profile);
            changed = new CheckInput(sample.slot, CheckInput.digest(new byte[0]),sample.from,
                    sample.first,sample.last,sample.count,sample.bytesHash);
            runOnUiThread(() -> {
                if (ticket != epoch) return;
                state.mark("ATTACH", cursor, false);
                attach(sample);
            });
        });
    }

    private void attach(CheckInput sample) {
        CheckQueue queue = CheckQueue.get(this);
        boolean race = "checkpoint".equals(profile);
        CheckWork work = CheckWork.receipts(sample, state::open, () -> true);
        CheckQueue.Handle prior = race ? queue.request(work, (p,n,t) -> {}) : null;
        CheckQueue.Handle sibling = race ? queue.request(work, (p,n,t) -> {}) : null;
        handle = queue.request(work, (phase, count, total) -> {
            cursor = count;
            label.setText(phase+"  "+count+" / "+total);
            if (race && !joined && phase == CheckQueue.Phase.PREPARING) {
                joined = true;
                prior.close();
                prior.cancel();
                sibling.cancel();
                state.mark("STALE_CANCEL", count, false);
            }
            if ("recover".equals(profile) && !joined) {
                joined = true;
                state.mark(phase == CheckQueue.Phase.CHECKING && count > 0 ? "RESTORED" : "ERROR", count, false);
            }
            if (phase == CheckQueue.Phase.CHECKING && hide) {
                hide = false;
                moveTaskToBack(true);
            }
            if (phase == CheckQueue.Phase.FAILED || phase == CheckQueue.Phase.UNSUPPORTED ||
                    phase == CheckQueue.Phase.WAITING || phase == CheckQueue.Phase.SUPERSEDED)
                state.mark("ERROR",count,false);
            if (phase != CheckQueue.Phase.PREPARED) return;
            if (!handle.preparedFor(sample) || handle.preparedFor(changed)) {
                state.mark("ERROR",count,false);
                return;
            }
            if ("recover".equals(profile)) {
                handle.close();
                state.mark(handle.preparedFor(sample) ? "ERROR" : "FENCED", count, false);
            }
            state.mark(warm?"WARM":"RETURN", count, false);
            if (!warm && "control".equals(profile)) {
                warm = true;
                handle.close();
                state.mark("REATTACH",count,false);
                attach(sample);
            }
        });
    }

    @Override protected void onStop() {
        ++epoch;
        if (handle != null) handle.close();
        handle = null;
        state.visible = false;
        state.mark("STOP",cursor,false);
        super.onStop();
    }
}
