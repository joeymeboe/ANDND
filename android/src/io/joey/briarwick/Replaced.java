package io.joey.briarwick;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

public final class Replaced extends BroadcastReceiver {
    @Override public void onReceive(Context context, Intent intent) {
        if (!Intent.ACTION_MY_PACKAGE_REPLACED.equals(intent.getAction())) return;
        PendingResult pending = goAsync();
        UpdateStore.worker.execute(() -> {
            try { new UpdateStore(context).cleanup(); }
            finally { pending.finish(); }
        });
    }
}
