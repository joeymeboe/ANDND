package io.joey.briarwick;

import java.io.ByteArrayOutputStream;
import java.io.EOFException;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.concurrent.TimeUnit;

/** Single bounded metadata line followed by exactly one APK, with no redirects. */
final class UpdateStream {
    static final long LIMIT = 128L * 1024 * 1024;
    private UpdateStream() {}

    static String header(InputStream in) throws IOException {
        ByteArrayOutputStream line = new ByteArrayOutputStream();
        while (line.size() < 2048) {
            int n = in.read();
            if (n == -1) throw new EOFException();
            if (n == 10) return line.toString(StandardCharsets.UTF_8.name());
            if (n < 32 || n > 126) throw new IOException();
            line.write(n);
        }
        throw new IOException();
    }

    static byte[] receive(InputStream in, OutputStream out, long size)
            throws IOException, NoSuchAlgorithmException {
        if (size < 1 || size > LIMIT) throw new IOException();
        long start = System.nanoTime();
        MessageDigest hash = MessageDigest.getInstance("SHA-256");
        byte[] buf = new byte[65536];
        while (size > 0) {
            if (System.nanoTime() - start > TimeUnit.MINUTES.toNanos(3)) throw new IOException();
            int n = in.read(buf, 0, (int)Math.min(size, buf.length));
            if (n <= 0) throw new EOFException();
            size -= n;
            out.write(buf, 0, n);
            hash.update(buf, 0, n);
        }
        if (in.read() != -1) throw new IOException();
        return hash.digest();
    }
}
