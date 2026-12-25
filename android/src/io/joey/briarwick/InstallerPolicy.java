package io.joey.briarwick;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Eligibility for updates and obsolete installers. Only the dedicated inbox permits pruning. */
final class InstallerPolicy {
    private static final Pattern NAME = Pattern.compile(
            "ANDND-([0-9]+(?:\\.[0-9]+){1,3})(?: ?\\([0-9]+\\))?\\.apk");

    enum Decision { KEEP, REMOVE_OLD, STAGE, RETRY, REJECT }

    private InstallerPolicy() {}

    static String label(String name) {
        if (name == null) return null;
        Matcher file = NAME.matcher(name);
        return file.matches() ? file.group(1) : null;
    }

    static boolean dedicatedInbox(String authority, String treeId) {
        return "com.android.externalstorage.documents".equals(authority)
                && "primary:Documents/ANDND".equals(treeId);
    }

    static boolean documentsParent(String authority, String treeId) {
        return "com.android.externalstorage.documents".equals(authority)
                && "primary:Documents".equals(treeId);
    }

    static Decision decide(String name, String version, long candidate, long installed,
                           long pending, boolean sameAppAndSigner, boolean canPrune) {
        if (!sameAppAndSigner || version == null || !version.equals(label(name)) || candidate < 1)
            return Decision.KEEP;
        if (candidate < installed && canPrune) return Decision.REMOVE_OLD;
        // Same-code builds require a full byte match against the installed app.
        if (candidate <= installed || candidate <= pending) return Decision.KEEP;
        return Decision.STAGE;
    }
}
