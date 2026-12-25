package io.joey.briarwick;

import android.util.AtomicFile;
import android.webkit.JavascriptInterface;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;

/** Acknowledge the quest decision only once its bytes are on disk. */
public final class BellDisk {
    private static final Object LOCK = new Object();
    private final AtomicFile[] saves = new AtomicFile[2];

    BellDisk(File dir) {
        for (int i = 0; i < saves.length; i++) {
            saves[i] = new AtomicFile(new File(dir, "bell-lane-" + i + ".json"));
        }
    }

    // Empty means absent. A failed read is distinct so it can never create
    // a new game on top of an existing quest.
    private String readSlot(int slot) throws IOException {
        AtomicFile file = saves[slot];
        File base = file.getBaseFile();
        if (!base.exists() && !new File(base.getPath() + ".bak").exists()) return "";
        String body = new String(file.readFully(), StandardCharsets.UTF_8);
        return body.isEmpty() ? "damaged" : body;
    }

    @JavascriptInterface
    public String read(int slot) {
        if (slot < 0 || slot > 1) return null;
        synchronized (LOCK) {
            try {
                return readSlot(slot);
            } catch (IOException e) {
                return null;
            }
        }
    }

    @JavascriptInterface
    public boolean write(int slot, String old0, String old1, String body) {
        if (slot < 0 || slot > 1 || body == null || body.isEmpty()) return false;
        synchronized (LOCK) {
            AtomicFile file = saves[slot];
            FileOutputStream out = null;
            try {
                if (!readSlot(0).equals(old0) || !readSlot(1).equals(old1)) return false;
                out = file.startWrite();
                out.write(body.getBytes(StandardCharsets.UTF_8));
                out.getFD().sync();
                file.finishWrite(out);
                out = null;
                return body.equals(readSlot(slot));
            } catch (IOException e) {
                if (out != null) file.failWrite(out);
                return false;
            }
        }
    }
}
