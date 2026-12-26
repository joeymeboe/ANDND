package io.joey.background;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InterruptedIOException;
import io.joey.background.LocalChecks.Part;
import io.joey.background.LocalChecks.Plan;

/** Disposable owner boundary, Java 11. No Android dependencies or file grants. */
public final class LocalChecksTest {
    private static void require(boolean ok) {
        if (!ok) throw new AssertionError();
    }

    private static void refuse(String reason, RunnableIO operation) throws IOException {
        try { operation.run(); }
        catch (LocalChecks.Invalid | InterruptedIOException expected) {
            require(reason.equals(expected.getMessage()));
            return;
        }
        throw new AssertionError(reason);
    }

    private interface RunnableIO { void run() throws IOException; }

    public static void main(String[] args) throws IOException {
        byte[] a = {1, 2}, b = new byte[70_001];
        b[b.length - 1] = 3;
        String binding = CheckInput.digest(new byte[]{7});
        Part first = new Part(a.length, CheckInput.digest(a));
        Part second = new Part(b.length, CheckInput.digest(b));
        Part[] pins = {first, second};
        Plan plan = new Plan(binding, pins);
        pins[0] = second;
        long saved = plan.check(plan.key, 0, 0, () -> new ByteArrayInputStream(a), () -> true);
        require(saved == a.length && plan.offset(1) == saved);

        boolean[] open = {true};
        ByteArrayInputStream paused = new ByteArrayInputStream(b) {
            @Override public void close() { open[0] = false; }
        };
        refuse("local.paused", () -> plan.check(plan.key, 1, saved, () -> paused,
                () -> paused.available() == b.length));
        require(!open[0] && paused.available() > 0 && paused.available() < b.length);

        Plan fresh = new Plan(binding, first, second);
        CheckInput.Source never = () -> { throw new AssertionError("stale open"); };
        refuse("local.cursor", () -> fresh.check(plan.key, 1, saved + 1, never, () -> true));
        Plan changed = new Plan(CheckInput.digest(new byte[]{8}), first, second);
        refuse("local.cursor", () -> changed.check(plan.key, 1, saved, never, () -> true));
        long end = fresh.check(plan.key, 1, saved, () -> new ByteArrayInputStream(b), () -> true);
        require(end == a.length + b.length && end == fresh.size);

        for (byte[] damaged : new byte[][]{{1}, {1, 2, 3}, {2, 1}})
            refuse(damaged.length == a.length ? "local.digest" : "local.size",
                    () -> LocalChecks.verify(() -> new ByteArrayInputStream(damaged),
                            first.size, first.sha256, () -> true));
        System.out.println("Verified " + end + " bytes, resumed at " + saved +
                ". Cancelled, stale, misaligned and damaged inputs refused.");
    }
}
