package io.joey.briarwick;

import android.app.Activity;
import android.content.Intent;
import android.view.View;
import android.webkit.WebView;
import android.widget.Toast;
import java.util.function.IntConsumer;

/** Studio builds are installed by the IDE. Never scan or prune a shared update folder. */
final class UpdatePanel {
    final View banner;

    UpdatePanel(Activity host, WebView web, IntConsumer trace) {
        banner = new View(host);
        banner.setVisibility(View.GONE);
    }

    void settings() {
        Toast.makeText(banner.getContext(), "Update this debug build from Android Studio.",
                Toast.LENGTH_LONG).show();
    }

    void resume() {}
    void pause() {}
    void result(int id, int result, Intent data) {}
}
