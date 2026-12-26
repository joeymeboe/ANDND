package io.joey.background;

import android.content.Context;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.AtomicFile;
import java.io.*;
import java.security.*;
import java.util.Arrays;
import java.util.UUID;
import java.util.Set;
import java.util.concurrent.TimeUnit;
import java.util.function.BooleanSupplier;
import javax.crypto.KeyGenerator;
import javax.crypto.Mac;
import javax.crypto.SecretKey;

/** One serialized writer, in the app process. This cache has no game database handle. */
final class CheckStore {
    static final int ROWS = 128, FRAME_BYTES = 192 * 1024;
    private static final long LIFE_MS = TimeUnit.DAYS.toMillis(1);
    private static final String ALIAS = "andnd.background.receipts.1";
    private final File directory;
    private SecretKey key;

    static final class Invalid extends IOException {
        Invalid(String cause) { super(cause); }
    }

    CheckStore(Context context) {
        directory = new File(context.getNoBackupFilesDir(), "checks75");
    }

    static final class Ticket {
        final CheckInput input;
        final String attempt;
        final int job;
        int done;
        long offset;
        long written;
        String head;
        boolean staged;
        Ticket(CheckInput input, String attempt, int job) {
            this.input = input;
            this.attempt = attempt;
            this.job = job;
            head = input.first;
            staged = input.localFiles();
        }
        boolean ready() { return staged && done == input.count && (input.localFiles() || head.equals(input.last)); }
        boolean expired() {
            long now = System.currentTimeMillis();
            return written > now || now - written >= LIFE_MS;
        }
    }

    // The key only authenticates disposable work. It is independent of Web Crypto and save keys.
    private byte[] seal(byte[] bytes) throws Exception {
        if (key == null) {
            KeyStore store = KeyStore.getInstance("AndroidKeyStore");
            store.load(null);
            key = (SecretKey)store.getKey(ALIAS, null);
            if (key == null) {
                KeyGenerator maker = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_HMAC_SHA256, "AndroidKeyStore");
                maker.init(new KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_SIGN)
                        .setDigests(KeyProperties.DIGEST_SHA256).build());
                key = maker.generateKey();
            }
        }
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(key);
        return mac.doFinal(bytes);
    }

    private AtomicFile state(String slot) {
        if (!CheckInput.hash(slot)) throw new IllegalArgumentException("check.slot");
        return new AtomicFile(new File(directory, slot + ".state"));
    }
    private File data(String slot) { return new File(directory, slot + ".input"); }

    void remove(String slot) throws IOException {
        AtomicFile record = state(slot);
        record.delete();
        File file = data(slot);
        if (record.getBaseFile().exists() || (file.exists() && !file.delete()))
            throw new IOException("check.storage");
    }

    // Never wake periodically. Remove only our own inactive cache files, on demand.
    void prune(Set<String> busy) {
        File[] files = directory.listFiles();
        if (files == null) return;
        long now = System.currentTimeMillis();
        for (File file : files) {
            String name = file.getName();
            if (!name.matches("[a-f0-9]{64}\\.(input|state(\\.bak|\\.new)?)")) continue;
            String slot = name.substring(0,64);
            if (busy.contains(slot)) continue;
            long stamp = Math.max(state(slot).getBaseFile().lastModified(),
                    new File(state(slot).getBaseFile() + ".bak").lastModified());
            if (stamp > now || now-stamp >= LIFE_MS || name.endsWith(".new")) file.delete();
        }
    }

    Ticket read(String slot) throws Exception {
        AtomicFile file = state(slot);
        if (!file.getBaseFile().exists() && !new File(file.getBaseFile() + ".bak").exists()) return null;
        byte[] body, tag = new byte[32];
        try (DataInputStream stream = new DataInputStream(file.openRead())) {
            int size = stream.readInt();
            if (size < 1 || size > 2048) throw new Invalid("check.size");
            body = new byte[size];
            stream.readFully(body);
            stream.readFully(tag);
            if (stream.read() != -1 || !MessageDigest.isEqual(tag, seal(body))) throw new Invalid("check.seal");
        }
        DataInputStream fields = new DataInputStream(new ByteArrayInputStream(body));
        String id = fields.readUTF();
        // Leave the original, unprefixed receipt format byte-compatible.
        boolean files = id.startsWith("parts/");
        CheckInput input = files ? new CheckInput(slot,fields.readUTF(),fields.readUTF(),fields.readInt())
                : new CheckInput(slot, fields.readUTF(), fields.readLong(), fields.readUTF(),
                    fields.readUTF(), fields.readInt(), fields.readUTF());
        if (!id.equals((files ? "parts/" : "") + input.key)) throw new Invalid("check.binding");
        Ticket ticket = new Ticket(input, fields.readUTF(), fields.readInt());
        ticket.staged = fields.readBoolean();
        ticket.done = fields.readInt();
        ticket.offset = fields.readLong();
        if (!files) ticket.head = fields.readUTF();
        ticket.written = fields.readLong();
        if (ticket.expired()) throw new Invalid("check.expired");
        if (fields.available() != 0 || ticket.done < 0 || ticket.done > input.count ||
                ticket.offset < 0 || (files ? !ticket.staged : !CheckInput.hash(ticket.head)) ||
                (ticket.done == input.count && !ticket.ready())) throw new Invalid("check.cursor");
        if (!ticket.staged || files || ticket.ready()) data(slot).delete();
        return ticket;
    }

    private void save(Ticket t) throws Exception {
        CheckInput i = t.input;
        ByteArrayOutputStream body = new ByteArrayOutputStream();
        DataOutputStream fields = new DataOutputStream(body);
        fields.writeUTF((i.localFiles() ? "parts/" : "") + i.key);
        fields.writeUTF(i.binding);
        if (i.localFiles()) fields.writeUTF(i.parts);
        else {
            fields.writeLong(i.from);
            fields.writeUTF(i.first);
            fields.writeUTF(i.last);
        }
        fields.writeInt(i.count);
        if (!i.localFiles()) fields.writeUTF(i.bytesHash);
        fields.writeUTF(t.attempt);
        fields.writeInt(t.job);
        fields.writeBoolean(t.staged);
        fields.writeInt(t.done);
        fields.writeLong(t.offset);
        if (!i.localFiles()) fields.writeUTF(t.head);
        t.written = System.currentTimeMillis();
        fields.writeLong(t.written);
        byte[] bytes = body.toByteArray(), tag = seal(bytes);
        AtomicFile file = state(i.slot);
        FileOutputStream stream = file.startWrite();
        try {
            DataOutputStream out = new DataOutputStream(stream);
            out.writeInt(bytes.length);
            out.write(bytes);
            out.write(tag);
            out.flush();
            file.finishWrite(stream);
        } catch (Exception error) {
            file.failWrite(stream);
            throw error;
        }
        // AtomicFile can report a failed final rename via Log only. Publish nothing
        // until the committed bytes and their seal can actually be reopened.
        try (DataInputStream check = new DataInputStream(file.openRead())) {
            byte[] stored = new byte[bytes.length], storedTag = new byte[tag.length];
            if (check.readInt() != bytes.length) throw new IOException("check.commit");
            check.readFully(stored);
            check.readFully(storedTag);
            if (check.read()!=-1 || !MessageDigest.isEqual(stored, bytes) ||
                    !MessageDigest.isEqual(storedTag, tag)) throw new IOException("check.commit");
        }
    }

    Ticket intent(CheckInput input, int job, Ticket prior, LocalChecks.Plan plan) throws Exception {
        if (!directory.isDirectory() && !directory.mkdirs()) throw new IOException("check.directory");
        Ticket t = new Ticket(input, UUID.randomUUID().toString(), job);
        // Only an explicitly approved append of immutable parts can reuse a prefix.
        // Re-derive every previous pin under the same authorizing generation.
        if (prior != null && plan != null && prior.input.localFiles() && !prior.expired()
                && prior.input.slot.equals(input.slot) && prior.input.binding.equals(plan.binding)
                && input.same(CheckInput.files(input.slot,plan)) && prior.input.count < plan.count
                && prior.offset == plan.offset(prior.done)) {
            LocalChecks.Part[] prefix = plan.parts.subList(0,prior.input.count).toArray(new LocalChecks.Part[0]);
            if (prior.input.parts.equals(new LocalChecks.Plan(plan.binding,prefix).key)) {
                t.done = prior.done;
                t.offset = prior.offset;
            }
        }
        save(t);
        return t;
    }

    private static void requireCurrent(BooleanSupplier current) throws InterruptedIOException {
        if (!current.getAsBoolean()) throw new InterruptedIOException("check.withdrawn");
    }

    private byte[] blockTag(Ticket t, int start, byte[] block) throws Exception {
        ByteArrayOutputStream message = new ByteArrayOutputStream();
        DataOutputStream out = new DataOutputStream(message);
        out.writeUTF("frame");
        out.writeUTF(t.attempt);
        out.writeUTF(t.input.key);
        out.writeInt(start);
        out.write(CheckInput.sha().digest(block));
        return seal(message.toByteArray());
    }

    // A crash before the final atomic write leaves only a request for the save owner.
    // Frame tags allow resuming without reading the entire input again.
    final class Staging implements AutoCloseable {
        private final MessageDigest bytes = CheckInput.sha();
        private final byte[] frame = new byte[FRAME_BYTES];
        private final Ticket t;
        private final BufferedInputStream input;
        private final FileOutputStream raw;
        private final DataOutputStream output;
        private int done;

        Staging(Ticket t, CheckInput.Source source) throws IOException {
            if (t.staged) throw new IllegalStateException("check.staged");
            this.t = t;
            input = new BufferedInputStream(source.open());
            try {
                raw = new FileOutputStream(data(t.input.slot));
                output = new DataOutputStream(new BufferedOutputStream(raw));
            } catch (IOException e) {
                input.close();
                throw e;
            }
        }

        // One bounded block per turn, so detach, cancel, stop and replacement can run.
        void next(BooleanSupplier current) throws Exception {
            requireCurrent(current);
            int length = 0, rows = 0, target = Math.min(ROWS, t.input.count - done);
            while (rows < target) {
                int b = input.read();
                if (b == -1 || length >= FRAME_BYTES) throw new Invalid("check.frame");
                frame[length++] = (byte)b;
                if (b == '\n') rows++;
            }
            byte[] body = Arrays.copyOf(frame, length);
            bytes.update(body);
            output.writeInt(length);
            output.write(blockTag(t, done, body));
            output.write(body);
            done += target;
            if (done < t.input.count) return;
            if (input.read() != -1 || !CheckInput.hex(bytes.digest()).equals(t.input.bytesHash))
                throw new Invalid("check.source");
            output.flush();
            raw.getFD().sync();
            requireCurrent(current);
            t.staged = true;
            try { save(t); }
            catch (Exception e) { t.staged = false; throw e; }
        }
        @Override public void close() {
            try { output.close(); } catch (IOException ignored) { }
            try { input.close(); } catch (IOException ignored) { }
            if (!t.staged) data(t.input.slot).delete();
        }
    }

    void advance(Ticket t, ReceiptSandbox verifier, BooleanSupplier current) throws Exception {
        if (!t.staged || t.done >= t.input.count) throw new IOException("check.state");
        byte[] body, tag = new byte[32];
        long next;
        try (RandomAccessFile file = new RandomAccessFile(data(t.input.slot), "r")) {
            file.seek(t.offset);
            int length = file.readInt();
            if (length < 1 || length > FRAME_BYTES) throw new Invalid("check.size");
            file.readFully(tag);
            body = new byte[length];
            file.readFully(body);
            next = file.getFilePointer();
            if (!MessageDigest.isEqual(blockTag(t, t.done, body), tag)) throw new Invalid("check.block");
        }
        String head = verifier.check(t.input.from + t.done, t.head, body);
        int done = t.done + Math.min(ROWS, t.input.count - t.done);
        if (!CheckInput.hash(head) || (done == t.input.count && !head.equals(t.input.last)))
            throw new Invalid("check.chain");
        commit(t,done,head,next,current);
    }

    void checkPart(Ticket t, LocalChecks.Plan plan, CheckInput.Source source, BooleanSupplier current)
            throws Exception {
        long next = plan.check(t.input.parts, t.done, t.offset, source, current);
        commit(t,t.done+1,null,next,current);
    }

    private void commit(Ticket t, int done, String head, long next, BooleanSupplier current) throws Exception {
        requireCurrent(current);
        Ticket boundary = new Ticket(t.input,t.attempt,t.job);
        boundary.staged = true;
        boundary.done = done;
        boundary.head = head;
        boundary.offset = next;
        publish(t,boundary,this::save);
        if (t.ready()) data(t.input.slot).delete();
    }

    interface Publisher { void save(Ticket next) throws Exception; }

    static void publish(Ticket t, Ticket boundary, Publisher writer) throws Exception {
        // The queue rejects missing or truncated *input*. A failed output open
        // or short commit readback must instead retain the last verified point.
        try { writer.save(boundary); }
        catch (FileNotFoundException | EOFException failed) {
            throw new IOException("check.commit",failed);
        }
        t.done = boundary.done;
        t.head = boundary.head;
        t.offset = boundary.offset;
        t.written = boundary.written;
    }
}
