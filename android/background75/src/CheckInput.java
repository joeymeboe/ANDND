package io.joey.background;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.regex.Pattern;

/** Created by the save owner from a durable snapshot, never by a page or a job Intent. */
public final class CheckInput {
    static final String VERIFIER = "c0f0a4263d08ebb733b4a5d25dc319048690df1d9b22f5a135f1c5cce41183b8";
    private static final Pattern HASH = Pattern.compile("[0-9a-f]{64}");
    public interface Source { InputStream open() throws IOException; }
    public final String slot, binding, first, last, bytesHash, key;
    // Only the key is persisted. The owner must reauthorize the source on a cold wake.
    final String parts;
    public final long from;
    public final int count;

    // slot identifies a local operation. binding pins the account, campaign, actor,
    // durable head, content, options and implementation generation together.
    public CheckInput(String slot, String binding, long from, String first, String last,
                      int count, String bytesHash) {
        if (!hash(slot) || !hash(binding) || !hash(first) || !hash(last) || !hash(bytesHash)
                || count < 1 || from < 0 || from > 9007199254740991L - count)
            throw new IllegalArgumentException("check.input");
        this.slot = slot;
        this.binding = binding;
        this.first = first;
        this.last = last;
        this.bytesHash = bytesHash;
        parts = null;
        this.from = from;
        this.count = count;
        key = digest(("v1/" + VERIFIER + "/" + slot + "/" + binding + "/" + from + "/" +
                first + "/" + last + "/" + count + "/" + bytesHash).getBytes(StandardCharsets.US_ASCII));
    }

    public static CheckInput files(String slot, LocalChecks.Plan plan) {
        return new CheckInput(slot,plan.binding,plan.key,plan.count);
    }

    CheckInput(String slot, String binding, String plan, int count) {
        if (!hash(slot) || !hash(binding) || !hash(plan) || count < 1)
            throw new IllegalArgumentException("check.parts");
        this.slot = slot;
        this.binding = binding;
        this.parts = plan;
        this.count = count;
        first = last = bytesHash = null;
        from = 0;
        key = digest(("files/v1/" + slot + "/" + binding + "/" + plan + "/" + count)
                .getBytes(StandardCharsets.US_ASCII));
    }

    public boolean same(CheckInput other) { return other != null && key.equals(other.key); }
    public boolean localFiles() { return parts != null; }

    // The durable owner provides digests, never identifiers from a web page. A
    // separate namespace identifies the slot across compatible head extensions.
    public static String ownerBinding(String owner, String head, String content,
                                      String options, String authority, String generation) {
        MessageDigest digest = sha();
        digest.update("check-owner/1".getBytes(StandardCharsets.US_ASCII));
        for (String pin : new String[]{owner,head,content,options,authority,generation}) {
            if (!hash(pin)) throw new IllegalArgumentException("check.owner");
            digest.update(pin.getBytes(StandardCharsets.US_ASCII)); // fixed 64-byte fields
        }
        return hex(digest.digest());
    }

    static boolean hash(String value) { return value != null && HASH.matcher(value).matches(); }
    static MessageDigest sha() {
        try { return MessageDigest.getInstance("SHA-256"); }
        catch (NoSuchAlgorithmException impossible) { throw new IllegalStateException(impossible); }
    }
    static String hex(byte[] bytes) {
        StringBuilder out = new StringBuilder();
        for (byte b : bytes) out.append(Character.forDigit((b >>> 4) & 15, 16))
                .append(Character.forDigit(b & 15, 16));
        return out.toString();
    }
    public static String digest(byte[] bytes) { return hex(sha().digest(bytes)); }
}
