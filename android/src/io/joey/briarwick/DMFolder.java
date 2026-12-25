package io.joey.briarwick;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.CancellationSignal;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.os.ParcelFileDescriptor;
import android.provider.DocumentsContract;
import android.provider.DocumentsContract.Document;
import android.system.ErrnoException;
import android.system.Os;
import android.system.OsConstants;
import android.system.StructStat;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

import java.io.FileDescriptor;
import java.io.FileNotFoundException;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import java.util.regex.Pattern;

/** Foreground-only opaque message transport. The game verifies the authenticated
 * request binding. Neither a path nor a provider result is passed to JavaScript. */
public final class DMFolder {
    private static final String AUTH = "com.android.externalstorage.documents";
    private static final String PRIMARY = "primary:";
    private static final String ASK = "ANDND-ask.txt", REPLY = "ANDND-reply.txt";
    private static final int MAX = 16384, FIRST = 2000, LAST = 3999;
    private static final Pattern ID = Pattern.compile("[a-z0-9]{1,48}");
    private static final Pattern BODY = Pattern.compile("[A-Za-z0-9_-]+");
    // UpdatePanel uses 501..503. AreaDocuments owns all codes from 4000 up.
    private static int nextCode = FIRST;
    private static final ThreadPoolExecutor IO = new ThreadPoolExecutor(0, 1, 30,
            TimeUnit.SECONDS, new ArrayBlockingQueue<>(1));
    private static final String[] COLUMNS = {Document.COLUMN_DOCUMENT_ID,
            Document.COLUMN_DISPLAY_NAME, Document.COLUMN_MIME_TYPE, Document.COLUMN_FLAGS};

    private final Activity host;
    private final WebView game;
    private final String page;
    private final Handler main = new Handler(Looper.getMainLooper());
    private boolean loaded, foreground;
    private Uri folder;
    private String oldReply;
    private Job pending;

    // The bridge exposes only fixed diagnostic categories, never exception
    // text, user-selected paths, document IDs or mailbox contents on failure.
    private enum Step {
        GRANT, FOLDER, EXTRA, DOCUMENT, TYPE, FLAGS, ASK_OPEN, REPLY_OPEN,
        FILE, LOCATION, CONTENT, WRITE, INTERRUPTED
    }

    private static final class Job {
        final int code;
        final String id, outgoing;
        final CancellationSignal signal = new CancellationSignal();
        Uri tree;
        String baseline, picked;
        boolean launched, started;
        Step step = Step.GRANT;
        boolean polling() { return code == 0 && outgoing == null; }

        Job(int code, String id, String outgoing) {
            this.code = code;
            this.id = id;
            this.outgoing = outgoing;
        }
    }

    DMFolder(Activity host, WebView game, String page) {
        this.host = host;
        this.game = game;
        this.page = page;
    }

    private static synchronized int allocate() {
        return nextCode > LAST ? 0 : nextCode++;
    }

    static boolean validBody(String value) {
        return value != null && value.length() >= 40 && value.length() <= MAX
                && BODY.matcher(value).matches();
    }

    @JavascriptInterface public synchronized boolean ready() {
        return loaded && foreground && folder != null;
    }

    @JavascriptInterface public synchronized void forget() {
        Job job = pending;
        pending = null;
        folder = null;
        oldReply = null;
        if (job != null) job.signal.cancel();
    }

    synchronized void invalidate() {
        loaded = false;
        forget();
    }

    synchronized void loaded(String url) {
        if (page.equals(url) && page.equals(game.getUrl())) loaded = true;
        else invalidate();
    }

    synchronized void pause() {
        foreground = false;
        // Starting the system picker pauses the activity. Keep its pending
        // result, but never let an in-flight file operation cross sessions.
        if (pending != null && (pending.code == 0 || !pending.launched || pending.started))
            pending.signal.cancel();
    }

    synchronized void resume() {
        foreground = true;
        if (pending == null) return;
        if (pending.signal.isCanceled()) finish(pending, "error", "");
        else if (pending.picked != null && !pending.started) completePicker(pending);
    }

    @JavascriptInterface public synchronized boolean choose() {
        if (!loaded || !foreground || pending != null) return false;
        int code = allocate();
        if (code == 0) return false;
        forget();
        Job job = new Job(code, null, null);
        pending = job;
        if (main.post(() -> launch(job))) return true;
        pending = null;
        return false;
    }

    @SuppressWarnings("deprecation")
    private synchronized void launch(Job job) {
        if (!current(job)) return;
        try {
            job.launched = true;
            host.startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE)
                    .putExtra(Intent.EXTRA_LOCAL_ONLY, true)
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION
                            | Intent.FLAG_GRANT_WRITE_URI_PERMISSION), job.code);
        } catch (RuntimeException failed) {
            finish(job, "error", "");
        }
    }

    synchronized boolean result(int code, int result, Intent data) {
        if (code < FIRST || code > LAST) return false;
        Job job = pending;
        if (job == null || job.code != code || !job.launched || job.picked != null) return true;
        job.picked = result == Activity.RESULT_CANCELED ? "cancel" : "error";
        int rw = Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION;
        try {
            if (result == Activity.RESULT_OK && data != null && data.getClipData() == null
                    && (data.getFlags() & rw) == rw && validTree(data.getData())) {
                job.tree = data.getData();
                job.picked = "ok";
            }
        } catch (RuntimeException malformed) {
            job.picked = "error";
        }
        // Android normally delivers the result before onResume.
        if (foreground) completePicker(job);
        return true;
    }

    private void completePicker(Job job) {
        if (!"ok".equals(job.picked) || !submit(job)) {
            finish(job, "cancel".equals(job.picked) ? "cancel" : "error", "");
        }
    }

    @JavascriptInterface public boolean write(String id, String body) {
        return validBody(body) && start(id, body);
    }

    @JavascriptInterface public boolean read(String id) {
        return start(id, null);
    }

    private synchronized boolean start(String id, String body) {
        if (!ready() || pending != null || id == null || !ID.matcher(id).matches()) return false;
        Job job = new Job(0, id, body);
        job.tree = folder;
        job.baseline = oldReply;
        pending = job;
        if (submit(job)) return true;
        pending = null;
        return false;
    }

    private boolean submit(Job job) {
        try {
            job.started = true;
            IO.execute(() -> exchange(job));
            return true;
        } catch (RejectedExecutionException busy) {
            return false;
        }
    }

    // All WebView access is on the main thread. Job identity excludes stale
    // completions even if a new page reuses the same JavaScript request ID.
    private boolean current(Job job) {
        return pending == job && loaded && foreground && !host.isDestroyed()
                && !host.isFinishing() && page.equals(game.getUrl());
    }

    private synchronized void finish(Job job, String status, String body) {
        if (!current(job)) return;
        pending = null;
        if (job.signal.isCanceled()) {
            status = "error";
            job.step = Step.INTERRUPTED;
        }
        if ("error".equals(status)) {
            folder = null;
            oldReply = null;
            status = job.step.name();
        }
        if (job.code != 0) {
            if ("ok".equals(status)) folder = job.tree;
            game.evaluateJavascript("window.dmFolderPicked?.('" + status + "')", null);
        } else {
            if (job.outgoing != null && "ok".equals(status)) oldReply = job.baseline;
            // Both interpolated inputs are restricted to ASCII tokens.
            String safe = "ok".equals(status) && job.outgoing == null && validBody(body) ? body : "";
            game.evaluateJavascript("window.dmFolderDone?.('" + job.id + "','" + status
                    + "','" + safe + "')", null);
        }
    }

    private static boolean validTree(Uri tree) {
        if (tree == null || !ContentResolver.SCHEME_CONTENT.equals(tree.getScheme())
                || !AUTH.equals(tree.getAuthority()) || !DocumentsContract.isTreeUri(tree)
                || !Environment.isExternalStorageEmulated()) return false;
        String id = DocumentsContract.getTreeDocumentId(tree);
        if (!id.startsWith(PRIMARY) || id.length() > 1024
                || !tree.equals(DocumentsContract.buildTreeDocumentUri(AUTH, id))) return false;
        for (String part : id.substring(PRIMARY.length()).split("/", -1)) {
            if (part.isEmpty() || ".".equals(part) || "..".equals(part)
                    || part.indexOf(':') >= 0 || part.indexOf('\\') >= 0) return false;
            for (int i = 0; i < part.length(); i++) if (Character.isISOControl(part.charAt(i))) return false;
        }
        return true;
    }

    private static void require(boolean condition) throws IOException {
        if (!condition) throw new IOException();
    }

    private static final class Files {
        Uri ask, reply;
        boolean publishing;
    }

    private Cursor query(Job job, Uri uri) throws IOException {
        job.signal.throwIfCanceled();
        Cursor cursor = host.getContentResolver().query(uri, COLUMNS, null, null, null, job.signal);
        require(cursor != null);
        return cursor;
    }

    private static void complete(Cursor cursor) throws IOException {
        require(!cursor.getExtras().getBoolean(DocumentsContract.EXTRA_LOADING)
                && !cursor.getExtras().containsKey(DocumentsContract.EXTRA_ERROR));
    }

    private static int flags(Cursor cursor) throws IOException {
        require(!cursor.isNull(3));
        int flags = cursor.getInt(3);
        require((flags & (Document.FLAG_VIRTUAL_DOCUMENT | Document.FLAG_PARTIAL)) == 0);
        return flags;
    }

    private Files scan(Job job) throws IOException {
        job.step = Step.FOLDER;
        String parent = DocumentsContract.getTreeDocumentId(job.tree);
        Uri root = DocumentsContract.buildDocumentUriUsingTree(job.tree, parent);
        try (Cursor cursor = query(job, root)) {
            complete(cursor);
            require(cursor.moveToFirst() && parent.equals(cursor.getString(0))
                    && Document.MIME_TYPE_DIR.equals(cursor.getString(2))
                    && (flags(cursor) & Document.FLAG_DIR_SUPPORTS_CREATE) != 0
                    && !cursor.moveToNext());
        }
        Files files = new Files();
        try (Cursor cursor = query(job, DocumentsContract.buildChildDocumentsUriUsingTree(job.tree, parent))) {
            complete(cursor);
            while (cursor.moveToNext()) {
                String name = cursor.getString(1);
                String id = cursor.getString(0);
                // During a poll the desktop may still be publishing the
                // encrypted reply by rename. Never open its scratch file.
                if (job.code == 0 && name != null && name.matches("\\.andnd-[0-9a-f]{40}")) {
                    files.publishing = true;
                    continue;
                }
                job.step = Step.EXTRA;
                require(ASK.equals(name) || REPLY.equals(name));
                job.step = Step.DOCUMENT;
                require((parent + "/" + name).equals(id));
                Uri child = DocumentsContract.buildDocumentUriUsingTree(job.tree, id);
                // A desktop reply is published by renaming an extensionless
                // file. Some providers retain its generic binary MIME type.
                job.step = Step.TYPE;
                String type = cursor.getString(2);
                require("text/plain".equals(type)
                        || (REPLY.equals(name) && "application/octet-stream".equals(type)));
                job.step = Step.FLAGS;
                if (ASK.equals(name)) {
                    require(files.ask == null && (flags(cursor) & Document.FLAG_SUPPORTS_WRITE) != 0);
                    files.ask = child;
                } else {
                    require(files.reply == null && !cursor.isNull(3));
                    int bits = cursor.getInt(3);
                    require((bits & Document.FLAG_VIRTUAL_DOCUMENT) == 0);
                    if ((bits & Document.FLAG_PARTIAL) != 0) {
                        require(job.polling());
                        files.publishing = true;
                    }
                    files.reply = child;
                }
                job.step = Step.FOLDER;
            }
        }
        return files;
    }

    // Read-only descriptors can expose the backing mount of the system
    // DocumentsProvider. Match the entire relative path AND Android user.
    // Never open a path from readlink, or use a backing path for writes.
    private static boolean readMount(String root, String relative, String opened) {
        if (!root.matches("/storage/emulated/[0-9]+")) return false;
        String user = root.substring(root.lastIndexOf('/') + 1);
        String suffix = "/emulated/" + user + "/" + relative;
        return ("/mnt/user/" + user + suffix).equals(opened)
                || ("/mnt/pass_through/" + user + suffix).equals(opened)
                || ("/mnt/runtime/read" + suffix).equals(opened)
                || ("/mnt/runtime/default" + suffix).equals(opened)
                || ("/data/media/" + user + "/" + relative).equals(opened);
    }

    @SuppressWarnings("deprecation")
    private static int size(Job job, ParcelFileDescriptor handle, Uri uri, boolean readOnly)
            throws IOException, ErrnoException {
        require(handle != null);
        job.step = Step.FILE;
        StructStat stat = Os.fstat(handle.getFileDescriptor());
        require(OsConstants.S_ISREG(stat.st_mode) && stat.st_nlink == 1
                && stat.st_size >= 0 && stat.st_size <= MAX);
        String path = DocumentsContract.getDocumentId(uri).substring(PRIMARY.length());
        job.step = Step.LOCATION;
        String root = Environment.getExternalStorageDirectory().getAbsolutePath();
        String opened = Os.readlink("/proc/self/fd/" + handle.getFd());
        require((root + "/" + path).equals(opened) || (readOnly && readMount(root, path, opened)));
        job.step = Step.CONTENT;
        return (int) stat.st_size;
    }

    private static String contents(FileDescriptor fd, int length) throws IOException, ErrnoException {
        require(length >= 40 && length <= MAX);
        byte[] bytes = new byte[length];
        Os.lseek(fd, 0, OsConstants.SEEK_SET);
        for (int offset = 0; offset < length;) {
            int count = Os.read(fd, bytes, offset, length - offset);
            require(count > 0);
            offset += count;
        }
        require(Os.read(fd, new byte[1], 0, 1) == 0);
        String result = new String(bytes, StandardCharsets.US_ASCII);
        require(validBody(result));
        return result;
    }

    private String readFile(Job job, Uri uri) throws IOException, ErrnoException {
        job.signal.throwIfCanceled();
        if (uri == null) return null;
        job.step = DocumentsContract.getDocumentId(uri).endsWith("/" + ASK)
                ? Step.ASK_OPEN : Step.REPLY_OPEN;
        try (ParcelFileDescriptor handle = host.getContentResolver().openFileDescriptor(uri, "r", job.signal)) {
            int length = size(job, handle, uri, true);
            // A shared provider can expose the destination before the rename
            // finishes. Only an existing read poll may wait for publication.
            if (job.polling() && length == 0) return null;
            return contents(handle.getFileDescriptor(), length);
        } catch (FileNotFoundException missing) {
            if (job.polling()) return null;
            throw missing;
        }
    }

    private void replace(Job job, Files files) throws IOException, ErrnoException {
        ContentResolver resolver = host.getContentResolver();
        Uri out = files.ask;
        job.signal.throwIfCanceled();
        job.step = Step.WRITE;
        if (out == null) {
            String parent = DocumentsContract.getTreeDocumentId(job.tree);
            Uri root = DocumentsContract.buildDocumentUriUsingTree(job.tree, parent);
            out = DocumentsContract.createDocument(resolver, root, "text/plain", ASK);
            require(out != null && out.equals(scan(job).ask));
        }
        job.step = Step.WRITE;
        try (ParcelFileDescriptor handle = resolver.openFileDescriptor(out, "rw", job.signal)) {
            int length = size(job, handle, out, false);
            FileDescriptor fd = handle.getFileDescriptor();
            if (files.ask == null) require(length == 0);
            else contents(fd, length);
            byte[] bytes = job.outgoing.getBytes(StandardCharsets.US_ASCII);
            job.signal.throwIfCanceled();
            job.step = Step.WRITE;
            Os.lseek(fd, 0, OsConstants.SEEK_SET);
            for (int offset = 0; offset < bytes.length;) {
                int count = Os.write(fd, bytes, offset, bytes.length - offset);
                require(count > 0);
                offset += count;
            }
            Os.ftruncate(fd, bytes.length);
            Os.fsync(fd);
            require(job.outgoing.equals(contents(fd, size(job, handle, out, false))));
        }
    }

    private void exchange(Job job) {
        try {
            Files files = scan(job);
            String incoming = job.polling() && files.publishing ? null : readFile(job, files.reply);
            if (job.code != 0) {
                readFile(job, files.ask); // Reconnect only to an empty or valid dedicated folder.
            } else if (job.outgoing != null) {
                job.baseline = incoming;
                replace(job, files);
            } else if (incoming == null || incoming.equals(job.baseline)) {
                main.post(() -> finish(job, "empty", ""));
                return;
            }
            String value = job.outgoing == null && job.code == 0 ? incoming : "";
            main.post(() -> finish(job, "ok", value));
        } catch (IOException | ErrnoException | RuntimeException failed) {
            main.post(() -> finish(job, "error", ""));
        }
    }
}
