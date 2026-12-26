package io.joey.background;

import java.io.EOFException;
import java.io.FileNotFoundException;
import java.io.IOException;
import io.joey.background.CheckStore.Ticket;

/** Only the publication boundary. No Android service, file access or gameplay. */
public final class CommitTest {
    public static void main(String[] args) throws Exception {
        String pin=CheckInput.digest(new byte[]{1}), end=CheckInput.digest(new byte[]{2});
        CheckInput input=new CheckInput(pin,pin,0,pin,end,129,pin);
        Ticket prior=new Ticket(input,"fixture",1), last=new Ticket(input,"fixture",1);
        prior.staged=last.staged=true;
        prior.done=128;prior.offset=400;prior.written=10;
        last.done=129;last.offset=418;last.head=end;last.written=11;
        for (IOException fault : new IOException[]{new FileNotFoundException(),new EOFException()}) {
            try {
                CheckStore.publish(prior,last,t->{throw fault;});
                throw new AssertionError("published after failure");
            } catch (FileNotFoundException | EOFException misclassified) {
                throw new AssertionError("source incorrectly discarded");
            } catch (IOException recoverable) {
                if (recoverable.getCause()!=fault || prior.ready() || prior.done!=128 ||
                        prior.offset!=400 || prior.written!=10 || !prior.head.equals(pin))
                    throw new AssertionError("cursor changed");
            }
        }
        CheckStore.publish(prior,last,t->{});
        if (!prior.ready() || prior.offset!=418 || prior.written!=11)
            throw new AssertionError("final publication");
        System.out.println("PASS output open + short readback retain 128, confirmed publication reaches 129");
    }
}
