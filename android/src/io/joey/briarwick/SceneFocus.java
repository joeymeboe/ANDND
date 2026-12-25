package io.joey.briarwick;

import android.content.Context;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.os.Handler;
import android.os.Looper;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

// A single focus owner for the score, ambience and optional narration.
// Focus callbacks from abandoned requests cannot restart a later session.
final class SceneFocus {
    private final AudioManager audio;
    private final WebView game;
    private final String page;
    private AudioFocusRequest active;
    private boolean loaded, resumed, focused, granted;
    private int generation;

    SceneFocus(WebView game, String page) {
        this.game = game;
        this.page = page;
        audio = (AudioManager)game.getContext().getSystemService(Context.AUDIO_SERVICE);
    }

    private boolean ready() { return loaded && resumed && focused && audio != null; }

    synchronized void loaded(String url) {
        loaded = page.equals(url) && page.equals(game.getUrl());
        refresh();
    }
    synchronized void resume(boolean value) { resumed = value; refresh(); }
    synchronized void focus(boolean value) { focused = value; refresh(); }

    private void refresh() {
        if (!ready()) release();
        if (loaded) game.evaluateJavascript("window.SceneSound?.host(" + ready() + ")", null);
    }
    private synchronized void changed(int token, int change) {
        if (token != generation || active == null || !ready()) return;
        granted = change == AudioManager.AUDIOFOCUS_GAIN;
        boolean lost = change == AudioManager.AUDIOFOCUS_LOSS;
        if (lost) release();
        game.evaluateJavascript("window.SceneSound?.focus(" + granted + "," + lost + ")", null);
    }
    @JavascriptInterface public synchronized boolean request() {
        if (!ready()) return false;
        if (active != null) return granted;
        int token = ++generation;
        AudioAttributes attrs = new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_GAME).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build();
        AudioFocusRequest req = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
            .setAudioAttributes(attrs).setWillPauseWhenDucked(true)
            .setOnAudioFocusChangeListener(change -> changed(token, change), new Handler(Looper.getMainLooper()))
            .build();
        try {
            if (audio.requestAudioFocus(req) != AudioManager.AUDIOFOCUS_REQUEST_GRANTED) return false;
            active = req;
            granted = true;
            return true;
        } catch (RuntimeException unavailable) { return false; }
    }
    @JavascriptInterface public synchronized void release() {
        ++generation;
        granted = false;
        if (active == null) return;
        try { audio.abandonAudioFocusRequest(active); }
        catch (RuntimeException unavailable) { /* The mixer has stopped. */ }
        active = null;
    }
}
