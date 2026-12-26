package io.joey.background;

import java.io.FileNotFoundException;
import java.io.IOException;
import java.io.InputStream;
import java.io.InterruptedIOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.function.BooleanSupplier;

/** Read-only checks of authorized, immutable local bytes. No grant, transfer or activation. */
public final class LocalChecks {
    private LocalChecks() {}

    public static final class Invalid extends IOException {
        private static final long serialVersionUID = 1L;
        private Invalid(String reason) { super(reason); }
    }

    public static final class Part {
        public final long size;
        public final String sha256;

        public Part(long size, String sha256) {
            if (size < 0 || !CheckInput.hash(sha256)) throw new IllegalArgumentException("local.part");
            this.size = size;
            this.sha256 = sha256;
        }
    }

    /**
     * The owner pins a generation of its source and permission in binding. Use one
     * part per independently trusted blob. A single file digest permits no suffix
     * shortcut, even when a partial read reported progress before interruption.
     */
    public static final class Plan {
        public final String binding, key;
        public final List<Part> parts;
        public final int count;
        public final long size;
        private final long[] ends;

        public Plan(String binding, Part... pins) {
            if (!CheckInput.hash(binding) || pins == null || pins.length == 0)
                throw new IllegalArgumentException("local.plan");
            this.binding = binding;
            parts = Collections.unmodifiableList(Arrays.asList(pins.clone()));
            count = parts.size();
            ends = new long[count];
            MessageDigest hash = CheckInput.sha();
            hash.update(("local/v1/" + binding + "/" + count).getBytes(StandardCharsets.US_ASCII));
            long total = 0;
            for (int i = 0; i < count; i++) {
                Part part = parts.get(i);
                if (part == null || part.size > Long.MAX_VALUE - total)
                    throw new IllegalArgumentException("local.plan");
                total += part.size;
                ends[i] = total;
                hash.update(("/" + part.size + "/" + part.sha256).getBytes(StandardCharsets.US_ASCII));
            }
            size = total;
            key = CheckInput.hex(hash.digest());
        }

        public long offset(int completed) {
            if (completed < 0 || completed > count) throw new IllegalArgumentException("local.cursor");
            return completed == 0 ? 0 : ends[completed - 1];
        }

        /**
         * The ticket owner authenticates the starting cursor and supplies exactly
         * the next local part. Recheck the lease and source under the writer before
         * committing (key, completed + 1, returned offset) in a single transaction.
         */
        public long check(String ticketKey, int completed, long verifiedBytes,
                          CheckInput.Source source, BooleanSupplier current) throws IOException {
            if (!key.equals(ticketKey) || completed < 0 || completed >= count ||
                    verifiedBytes != offset(completed)) throw new Invalid("local.cursor");
            Part part = parts.get(completed);
            verify(source, part.size, part.sha256, current);
            return ends[completed];
        }
    }

    private static void requireLease(BooleanSupplier current) throws InterruptedIOException {
        if (Thread.currentThread().isInterrupted() || !current.getAsBoolean())
            throw new InterruptedIOException("local.paused");
    }

    /** Opens once, reads at most size plus one byte, and closes on every exit. */
    public static void verify(CheckInput.Source source, long size, String sha256,
                              BooleanSupplier current) throws IOException {
        if (size < 0 || !CheckInput.hash(sha256)) throw new IllegalArgumentException("local.part");
        requireLease(current);
        MessageDigest digest = CheckInput.sha();
        try (InputStream in = source.open()) {
            if (in == null) throw new FileNotFoundException("local.unavailable");
            byte[] buffer = new byte[(int)Math.min(size, 64 * 1024)];
            long left = size;
            while (left > 0) {
                requireLease(current);
                int requested = (int)Math.min(left, buffer.length);
                int n = in.read(buffer, 0, requested);
                if (n < 0) throw new Invalid("local.size");
                if (n == 0 || n > requested) throw new IOException("local.read");
                digest.update(buffer, 0, n);
                left -= n;
            }
            requireLease(current);
            if (in.read() != -1) throw new Invalid("local.size");
        }
        requireLease(current);
        if (!sha256.equals(CheckInput.hex(digest.digest()))) throw new Invalid("local.digest");
    }
}
