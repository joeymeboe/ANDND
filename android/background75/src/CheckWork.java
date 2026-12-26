package io.joey.background;

import java.io.IOException;
import java.io.InputStream;
import java.util.Objects;
import java.util.function.BooleanSupplier;

/** App-owned capabilities. Only the key and cursor enter the scheduler's private store. */
public final class CheckWork {
    public interface Parts { InputStream open(int index) throws IOException; }
    // On a cold start the Application may resolve a still-authorized immutable source.
    // Return null if the owner needs a foreground decision first.
    public interface Resolver { CheckWork reopen(CheckInput sealed); }

    public final CheckInput input;
    final LocalChecks.Plan plan;
    final CheckInput.Source source;
    final Parts parts;
    final CheckInput previous;
    private final BooleanSupplier valid;

    private CheckWork(CheckInput input, CheckInput.Source source, LocalChecks.Plan plan,
                      Parts parts, CheckInput previous, BooleanSupplier valid) {
        this.input = input;
        this.source = source;
        this.plan = plan;
        this.parts = parts;
        this.previous = previous;
        this.valid = Objects.requireNonNull(valid);
    }

    public static CheckWork receipts(CheckInput input, CheckInput.Source source, BooleanSupplier valid) {
        if (input.localFiles()) throw new IllegalArgumentException("check.kind");
        return new CheckWork(input, Objects.requireNonNull(source), null, null, null, valid);
    }

    public static CheckWork files(String slot, LocalChecks.Plan plan, Parts parts, BooleanSupplier valid) {
        return new CheckWork(CheckInput.files(slot,plan), null, plan, Objects.requireNonNull(parts), null, valid);
    }

    // A trusted owner opts in only after establishing that the previous generation
    // is immutable and conflict-free. The store independently checks every pin.
    public CheckWork appendTo(CheckInput ancestor) {
        if (plan == null || !ancestor.localFiles() || !input.slot.equals(ancestor.slot)
                || !input.binding.equals(ancestor.binding) || ancestor.count >= input.count)
            throw new IllegalArgumentException("check.ancestry");
        return new CheckWork(input, null, plan, parts, ancestor, valid);
    }

    // Cheap revocation / authorization signal readable from either thread.
    // Final consumption also requires a fresh snapshot under the owner's writer.
    public boolean current() {
        try { return valid.getAsBoolean(); }
        catch (RuntimeException unavailable) { return false; }
    }
}
