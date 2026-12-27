package app.komiku;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Chapters kept on the phone to read with no connection: a folder each, a file a page, named by its number. The page
 * (js/store.js) knows which chapter each folder holds. A folder only gets its final name once every page is in it.
 */
final class Kept {
    interface Progress {
        void page(int done);
    }

    private static final String COVER = "cover";

    private final File dir;
    private final Set<String> dropped = ConcurrentHashMap.newKeySet();

    Kept(File dir) {
        this.dir = dir;
    }

    /** The id is one the page made: it never names a path. */
    private File folder(String id) {
        return new File(dir, UUID.fromString(id).toString());
    }

    private File part(String id) {
        return new File(dir, UUID.fromString(id) + ".part");
    }

    /** Fetches a chapter's pages, and its title's cover if it can. How many bytes it takes; -1 when dropped meanwhile. */
    long keep(String id, List<String> pages, String cover, Progress progress) throws IOException {
        File to = folder(id), part = part(id);
        dropped.remove(id);
        delete(part);
        if (pages.isEmpty() || !part.mkdirs()) throw new IOException("no folder");
        try {
            long bytes = 0;
            for (int n = 0; n < pages.size(); n++) {
                if (dropped.contains(id)) return -1;
                bytes += twice(pages.get(n), new File(part, String.valueOf(n)));
                progress.page(n + 1);
            }
            if (!cover.isEmpty()) {
                try {
                    bytes += fetch(cover, new File(part, COVER));
                } catch (IOException e) { /* its name shows instead */ }
            }
            if (dropped.contains(id)) return -1;
            delete(to);
            if (!part.renameTo(to)) throw new IOException("can't rename");
            return bytes;
        } finally {
            delete(part);
        }
    }

    private static long twice(String url, File f) throws IOException {
        try {
            return fetch(url, f);
        } catch (IOException e) {
            return fetch(url, f);
        }
    }

    private static long fetch(String url, File f) throws IOException {
        long bytes = 0;
        try (InputStream in = Net.picture(url); OutputStream out = new FileOutputStream(f)) {
            byte[] b = new byte[65536];
            for (int n; (n = in.read(b)) > 0; bytes += n) out.write(b, 0, n);
        }
        if (bytes == 0) throw new IOException("empty");
        return bytes;
    }

    InputStream page(String id, String name) {
        return new Net.Lazy(() -> {
            try {
                return new FileInputStream(new File(folder(id), COVER.equals(name) ? COVER : String.valueOf(Integer.parseInt(name))));
            } catch (IllegalArgumentException e) {
                throw new IOException(e);
            }
        });
    }

    /** Deletes a chapter, or stops it on its way here. */
    void drop(String id) {
        dropped.add(id);
        delete(folder(id));
    }

    /** Deletes what the page no longer knows of, such as a chapter cut short when the app closed. */
    void only(Set<String> ids) {
        File[] all = dir.listFiles();
        if (all != null) for (File f : all) if (!ids.contains(f.getName())) delete(f);
    }

    private static void delete(File f) {
        File[] in = f.listFiles();
        if (in != null) for (File x : in) x.delete();
        f.delete();
    }
}
