package io.joey.briarwick;

import static io.joey.briarwick.InstallerPolicy.Decision.*;
import static io.joey.briarwick.InstallerPolicy.*;

/** Host JVM checks. Requires only the production InstallerPolicy source. */
public final class InstallerPolicyTest {
    private static void check(boolean result, String message) {
        if (!result) throw new AssertionError(message);
    }

    public static void main(String[] args) {
        String local = "com.android.externalstorage.documents";
        String inbox = "primary:Documents/ANDND";
        check(dedicatedInbox(local, inbox), "standard handoff folder");
        check(!dedicatedInbox("other.provider", inbox), "unrelated provider");
        check(!dedicatedInbox(local, "primary:Download"), "Downloads");
        check(!dedicatedInbox(local, inbox + "/Backup"), "nested backup");
        check(!dedicatedInbox(local, "primary:Documents"), "parent folder");
        check(documentsParent(local, "primary:Documents"), "look for the known child of Documents");
        check(!documentsParent(local, inbox), "no recursion into the inbox");
        check(!documentsParent(local, "primary:Download"), "no scanning Downloads");
        check(!documentsParent(local, "primary:Documents/Other"), "no other children");
        check(!documentsParent("other.provider", "primary:Documents"), "no cross-provider search");
        check(!documentsParent(local, null) && !dedicatedInbox(local, null), "single APK stays isolated");

        for (String file : new String[] {null, "ANDND.apk", "OTHER-0.4.apk",
                "ANDND-0.4.apk.partial", "ANDND-0.4.copy.apk", "ANDND-0.4.apk.bak"}) {
            check(label(file) == null, "ignored filename " + file);
        }
        for (String file : new String[]{"ANDND-0.4.apk", "ANDND-0.4 (1).apk", "ANDND-0.4(2).apk"}) {
            check(decide(file, "0.4", 4, 5, 0, true, true) == REMOVE_OLD, "obsolete signed installer");
            check(decide(file, "0.4", 4, 5, 0, true, false) == KEEP, "ungranted or outside inbox");
            check(decide(file, "0.4", 4, 5, 0, false, true) == KEEP, "wrong app or signer");
            check(decide(file, "0.2", 2, 5, 0, true, true) == KEEP, "incorrect version label");
            check(decide(file, "0.4", 4, 4, 0, true, true) == KEEP, "same code needs byte comparison");
            check(decide(file, "0.4", 4, 3, 4, true, true) == KEEP, "cancelled install");
            check(decide(file, "0.4", 4, 3, 5, true, true) == KEEP, "newer copy already staged");
            check(decide(file, "0.4", 4, 3, 0, false, true) == KEEP, "foreign update");
            check(decide(file, "0.4", 4, 3, 0, true, false) == STAGE, "read-only newer APK");
            check(decide(file, "0.4", 4, 2, 3, true, true) == STAGE, "supersedes pending build");
        }
        System.out.println("PASS update selection and Android inbox retention rules");
    }
}
