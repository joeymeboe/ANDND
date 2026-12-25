package io.joey.briarwick;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.DocumentsContract;
import android.provider.MediaStore;

import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/** Creates a local handoff folder. Only the system picker grants access to incoming APKs. */
final class Inbox {
    private static final String FOLDER = Environment.DIRECTORY_DOCUMENTS + "/ANDND";
    private static final String NOTE = "ANDND updates.txt";
    private static final String TEXT =
            "ANDND updates\n\n"
            + "In KDE Connect, select your computer and open Plugin settings. "
            + "Under Share and receive, customize the destination directory to Documents/ANDND. "
            + "This moves all new KDE Connect transfers here.\n\n"
            + "In ANDND, use Pause > Local updates to select this same folder. "
            + "For a file already in Downloads, use Select one APK. "
            + "Choose Update and confirm the installation in Android.\n";

    private Inbox() {}

    static Uri initial() {
        return DocumentsContract.buildDocumentUri(
                "com.android.externalstorage.documents", "primary:" + FOLDER);
    }

    static Uri downloads() {
        return DocumentsContract.buildDocumentUri(
                "com.android.externalstorage.documents", "primary:" + Environment.DIRECTORY_DOWNLOADS);
    }

    static String displayPath(String tree) {
        if (tree == null) return "No folder connected";
        try {
            Uri uri = Uri.parse(tree);
            String id = DocumentsContract.getTreeDocumentId(uri);
            if ("com.android.externalstorage.documents".equals(uri.getAuthority())) {
                if (InstallerPolicy.documentsParent(uri.getAuthority(), id)) return "Documents and Documents/ANDND";
                if (id.startsWith("primary:")) return id.substring(8);
                return id;
            }
            // Do not show the opaque content URI or provider credentials.
            return "Folder from " + uri.getAuthority();
        } catch (RuntimeException missing) {
            return "Reconnect your update folder";
        }
    }

    static synchronized boolean ensure(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return false;
        ContentResolver resolver = context.getContentResolver();
        Uri pending = null;
        try {
            Uri files = MediaStore.Files.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);
            // A visible, published item already establishes that the folder exists.
            // This also handles provider-renamed notes without touching prior files.
            try (Cursor cursor = resolver.query(files,
                    new String[]{MediaStore.MediaColumns._ID},
                    MediaStore.MediaColumns.RELATIVE_PATH + " = ? AND "
                            + MediaStore.MediaColumns.IS_PENDING + " = 0",
                    new String[]{FOLDER + "/"}, null)) {
                if (cursor == null) return false;
                if (cursor.moveToFirst()) return true;
            }
            ContentValues values = new ContentValues();
            values.put(MediaStore.MediaColumns.RELATIVE_PATH, FOLDER + "/");
            values.put(MediaStore.MediaColumns.DISPLAY_NAME, NOTE);
            values.put(MediaStore.MediaColumns.MIME_TYPE, "text/plain");
            values.put(MediaStore.MediaColumns.IS_PENDING, 1);
            pending = resolver.insert(files, values);
            if (pending == null) return false;
            try (OutputStream stream = resolver.openOutputStream(pending, "w")) {
                if (stream == null) return false;
                stream.write(TEXT.getBytes(StandardCharsets.UTF_8));
            }
            values.clear();
            values.put(MediaStore.MediaColumns.IS_PENDING, 0);
            if (resolver.update(pending, values, null, null) != 1) return false;
            pending = null;
            return true;
        } catch (IOException | RuntimeException unavailable) {
            // A missing volume or restricted provider can still use the picker.
            return false;
        } finally {
            if (pending != null) {
                try {
                    resolver.delete(pending, null, null);
                } catch (RuntimeException ignored) {
                    // MediaStore expires abandoned pending rows.
                }
            }
        }
    }
}
