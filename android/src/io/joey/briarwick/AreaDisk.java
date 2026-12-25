package io.joey.briarwick;

import android.util.AtomicFile;
import android.webkit.JavascriptInterface;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.ByteBuffer;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;

/** Two app-private generations per key. The game owns checksums, revisions
 * and the choice of which older or damaged generation may be replaced. */
public final class AreaDisk {
    private static final Object LOCK = new Object();
    static final int LIMIT = 2 * 1024 * 1024;
    private final File directory;
    private final AreaDocuments documents;

    AreaDisk(File root, AreaDocuments documents) {
        directory = new File(root, "campaign-v1");
        this.documents = documents;
    }

    // Opaque identifiers, never document names, paths or picker URIs.
    private AtomicFile slot(String key, int index) {
        if (index < 0 || index > 1 || key == null || key.isEmpty() || key.length() > 512
                || !StandardCharsets.UTF_8.newEncoder().canEncode(key)) return null;
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(key.getBytes(StandardCharsets.UTF_8));
            StringBuilder name = new StringBuilder();
            for (byte b : digest) {
                name.append(Character.forDigit((b & 255) >>> 4, 16));
                name.append(Character.forDigit(b & 15, 16));
            }
            return new AtomicFile(new File(directory, name + "-" + index + ".json"));
        } catch (NoSuchAlgorithmException impossible) {
            throw new AssertionError(impossible);
        }
    }

    static byte[] encode(String body) {
        if (body == null || body.isEmpty() || body.length() > LIMIT
                || !StandardCharsets.UTF_8.newEncoder().canEncode(body)) return null;
        byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
        return bytes.length <= LIMIT ? bytes : null;
    }

    static String decode(InputStream stream) throws IOException {
        if (stream == null) throw new IOException();
        byte[] block = new byte[16384];
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        int n;
        while ((n = stream.read(block)) != -1) {
            if (n == 0 || n > LIMIT - bytes.size()) throw new IOException();
            bytes.write(block, 0, n);
        }
        return StandardCharsets.UTF_8.newDecoder().decode(ByteBuffer.wrap(bytes.toByteArray())).toString();
    }

    // Empty means absent. A damaged file must not silently create a new play.
    private String load(AtomicFile file) throws IOException {
        File base = file.getBaseFile();
        try (InputStream in = file.openRead()) {
            if (base.length() > LIMIT) return "damaged";
            String body = decode(in);
            return body.isEmpty() ? "damaged" : body;
        } catch (FileNotFoundException e) {
            if (!base.exists() && !new File(base.getPath() + ".bak").exists()
                    && (!directory.exists() || directory.isDirectory() && directory.canRead())) return "";
            throw e;
        } catch (CharacterCodingException e) {
            return "damaged";
        }
    }

    @JavascriptInterface public String read(String key, int index) {
        synchronized (LOCK) {
            AtomicFile file = slot(key, index);
            if (file == null) return null;
            try {
                return load(file);
            } catch (IOException | SecurityException e) {
                return null;
            }
        }
    }

    @JavascriptInterface public boolean write(String key, int index, String old0, String old1, String body) {
        byte[] bytes = encode(body);
        if (bytes == null || old0 == null || old1 == null) return false;
        synchronized (LOCK) {
            AtomicFile file = slot(key, index);
            if (file == null) return false;
            FileOutputStream out = null;
            try {
                if (!old0.equals(load(slot(key, 0))) || !old1.equals(load(slot(key, 1)))) return false;
                if (!directory.isDirectory() && !directory.mkdirs()) return false;
                out = file.startWrite();
                out.write(bytes);
                out.getFD().sync();
                file.finishWrite(out);
                out = null;
                return body.equals(load(file));
            } catch (IOException | SecurityException e) {
                if (out != null) file.failWrite(out);
                return false;
            }
        }
    }

    @JavascriptInterface public boolean pick(String id) {
        return documents.start(id, null);
    }
    @JavascriptInterface public boolean exportPlay(String id, String body) {
        return encode(body) != null && documents.start(id, body);
    }
    @JavascriptInterface public String take(int code) {
        return documents.take(code);
    }
}
