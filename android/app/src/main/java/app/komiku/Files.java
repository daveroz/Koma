package app.komiku;

import android.content.Context;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.pdf.PdfRenderer;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Enumeration;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import java.util.zip.ZipEntry;
import java.util.zip.ZipFile;

/**
 * Your own comics: a copy of each CBZ, ZIP or PDF you add, in the app's private storage, and its pages as pictures. The
 * list (id, name, pages) is one entry in the app's preferences.
 */
final class Files {
    private static final int WIDTH = 1400; // px, a PDF's page as a picture

    private final Context app;
    private final File dir;
    private final SharedPreferences prefs;

    Files(Context c) {
        app = c.getApplicationContext();
        dir = new File(app.getFilesDir(), "comics");
        prefs = app.getSharedPreferences("files", Context.MODE_PRIVATE);
    }

    String list() {
        return prefs.getString("list", "[]");
    }

    String nameOf(Uri u) {
        try (Cursor c = app.getContentResolver().query(u, new String[] {OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (c != null && c.moveToFirst() && c.getString(0) != null) return c.getString(0);
        } catch (RuntimeException e) { /* a picker that doesn't say */ }
        return app.getString(R.string.this_file);
    }

    void add(Uri u) throws IOException {
        if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException("no folder");
        String id = UUID.randomUUID().toString();
        File f = file(id);
        try {
            try (InputStream in = app.getContentResolver().openInputStream(u); OutputStream out = new FileOutputStream(f)) {
                if (in == null) throw new IOException("no stream");
                byte[] b = new byte[65536];
                for (int n; (n = in.read(b)) > 0; ) out.write(b, 0, n);
            }
            int pages = count(f);
            if (pages == 0) throw new IOException("no pages");
            String name = nameOf(u).replaceFirst("(?i)\\.(cbz|zip|pdf)$", "").replace('_', ' ');
            synchronized (this) {
                save(new JSONArray(list()).put(new JSONObject().put("id", id).put("name", name).put("count", pages)));
            }
        } catch (IOException | JSONException | RuntimeException e) {
            f.delete();
            throw new IOException(e);
        }
    }

    synchronized void remove(String id) {
        try {
            JSONArray old = new JSONArray(list()), left = new JSONArray();
            for (int i = 0; i < old.length(); i++) if (!id.equals(old.getJSONObject(i).getString("id"))) left.put(old.get(i));
            if (left.length() == old.length()) return;
            save(left);
            file(id).delete();
        } catch (JSONException e) { /* nothing listed */ }
    }

    private void save(JSONArray list) {
        prefs.edit().putString("list", list.toString()).commit();
    }

    /** The id is one of ours: it never names a path. */
    private File file(String id) {
        return new File(dir, UUID.fromString(id).toString());
    }

    private static boolean isPdf(File f) throws IOException {
        try (InputStream in = new FileInputStream(f)) {
            return in.read() == '%' && in.read() == 'P' && in.read() == 'D' && in.read() == 'F';
        }
    }

    private static int count(File f) throws IOException {
        if (!isPdf(f)) {
            try (ZipFile z = new ZipFile(f)) {
                return pictures(z).size();
            }
        }
        try (ParcelFileDescriptor fd = ParcelFileDescriptor.open(f, ParcelFileDescriptor.MODE_READ_ONLY); PdfRenderer pdf = new PdfRenderer(fd)) {
            return pdf.getPageCount();
        }
    }

    /** A zip's pictures, in the order their names read: page 2 before page 10. */
    private static List<ZipEntry> pictures(ZipFile z) {
        List<ZipEntry> out = new ArrayList<>();
        for (Enumeration<? extends ZipEntry> e = z.entries(); e.hasMoreElements(); ) {
            ZipEntry x = e.nextElement();
            String n = x.getName().toLowerCase(Locale.ROOT);
            if (!x.isDirectory() && !n.startsWith("__macosx") && n.matches(".*\\.(jpe?g|png|webp|gif|avif|bmp)")) out.add(x);
        }
        Collections.sort(out, (a, b) -> natural(a.getName(), b.getName()));
        return out;
    }

    static int natural(String a, String b) {
        int i = 0, j = 0;
        while (i < a.length() && j < b.length()) {
            char x = a.charAt(i), y = b.charAt(j);
            if (isDigit(x) && isDigit(y)) {
                int p = i, q = j;
                while (i < a.length() && isDigit(a.charAt(i))) i++;
                while (j < b.length() && isDigit(b.charAt(j))) j++;
                String m = a.substring(p, i).replaceFirst("^0+(?=.)", ""), n = b.substring(q, j).replaceFirst("^0+(?=.)", "");
                int d = m.length() != n.length() ? m.length() - n.length() : m.compareTo(n);
                if (d != 0) return d;
            } else {
                int d = Character.toLowerCase(x) - Character.toLowerCase(y);
                if (d != 0) return d;
                i++;
                j++;
            }
        }
        return (a.length() - i) - (b.length() - j);
    }

    private static boolean isDigit(char c) {
        return c >= '0' && c <= '9';
    }

    InputStream page(String id, String number) {
        return new Net.Lazy(() -> {
            try {
                File f = file(id);
                int n = Integer.parseInt(number);
                return new ByteArrayInputStream(isPdf(f) ? pdfPage(f, n) : zipPage(f, n));
            } catch (RuntimeException e) {
                throw new IOException(e);
            }
        });
    }

    private static byte[] zipPage(File f, int n) throws IOException {
        try (ZipFile z = new ZipFile(f); InputStream in = z.getInputStream(pictures(z).get(n))) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] b = new byte[65536];
            for (int k; (k = in.read(b)) > 0; ) out.write(b, 0, k);
            return out.toByteArray();
        }
    }

    /** One at a time: Android draws a single PDF page at once in an app. */
    private static synchronized byte[] pdfPage(File f, int n) throws IOException {
        try (ParcelFileDescriptor fd = ParcelFileDescriptor.open(f, ParcelFileDescriptor.MODE_READ_ONLY);
             PdfRenderer pdf = new PdfRenderer(fd); PdfRenderer.Page p = pdf.openPage(n)) {
            Bitmap m = Bitmap.createBitmap(WIDTH, Math.max(1, Math.min(4 * WIDTH, WIDTH * p.getHeight() / p.getWidth())), Bitmap.Config.ARGB_8888);
            m.eraseColor(Color.WHITE);
            p.render(m, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY);
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            m.compress(Bitmap.CompressFormat.JPEG, 88, out);
            m.recycle();
            return out.toByteArray();
        }
    }
}
