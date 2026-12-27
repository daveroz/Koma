package app.komiku;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Everything that goes online. The services are asked under KOMA's own name, as MangaDex wants, and only they are
 * asked: an address the page makes up from what a service sent can't reach anywhere else with your key.
 */
final class Net {
    private static final String NAME = "KOMA/1.0 (Android)";
    private static final Set<String> SERVICES = new HashSet<>(Arrays.asList("api.mangadex.org", "archive.org",
            "graphql.anilist.co", "api.jikan.moe", "kitsu.io", "api.mangaupdates.com", "api.mangabaka.org", "www.peppercarrot.com", "comicvine.gamespot.com", "metron.cloud"));
    private static final ExecutorService REPORTS = Executors.newSingleThreadExecutor();

    static final class Answer {
        final int status;
        final String body;

        Answer(int status, String body) {
            this.status = status;
            this.body = body;
        }
    }

    private static HttpURLConnection connect(String url) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(15000);
        c.setReadTimeout(30000);
        c.setRequestProperty("User-Agent", NAME);
        return c;
    }

    /** A service's answer; status 0 when there was none. `post` is a JSON body or "", `auth` a header's value or "". */
    static Answer ask(String url, String post, String auth) {
        HttpURLConnection c = null;
        try {
            URL u = new URL(url);
            if (!"https".equals(u.getProtocol()) || !SERVICES.contains(u.getHost())) return new Answer(0, "");
            // the app's own Comic Vine key goes on here, so the page never holds it; one typed in Settings comes first
            if ("comicvine.gamespot.com".equals(u.getHost()) && u.getQuery() != null && !u.getQuery().contains("api_key=")) url += "&api_key=" + BuildConfig.VINE_KEY;
            c = connect(url);
            c.setRequestProperty("Accept", "kitsu.io".equals(u.getHost()) ? "application/vnd.api+json" : "application/json");
            if (!auth.isEmpty() && "metron.cloud".equals(u.getHost())) c.setRequestProperty("Authorization", auth);
            if (!post.isEmpty()) send(c, post);
            int status = c.getResponseCode();
            try (InputStream in = status < 400 ? c.getInputStream() : c.getErrorStream()) {
                return new Answer(status, in == null ? "" : text(in));
            }
        } catch (IOException | RuntimeException e) {
            return new Answer(0, "");
        } finally {
            if (c != null) c.disconnect();
        }
    }

    private static void send(HttpURLConnection c, String json) throws IOException {
        c.setRequestMethod("POST");
        c.setDoOutput(true);
        c.setRequestProperty("Content-Type", "application/json");
        try (OutputStream out = c.getOutputStream()) {
            out.write(json.getBytes(StandardCharsets.UTF_8));
        }
    }

    private static String text(InputStream in) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] b = new byte[16384];
        for (int n; (n = in.read(b)) > 0; ) out.write(b, 0, n);
        return new String(out.toByteArray(), StandardCharsets.UTF_8);
    }

    static InputStream picture(String url) {
        return new Lazy(() -> {
            if (!url.startsWith("https://")) throw new IOException("not https");
            HttpURLConnection c = connect(url);
            int status;
            try {
                status = c.getResponseCode();
            } catch (IOException e) {
                report(url, false, 0, 0, false);
                throw e;
            }
            if (status != 200) {
                c.disconnect();
                report(url, false, 0, 0, false);
                throw new IOException("status " + status);
            }
            String cached = c.getHeaderField("X-Cache");
            return new Counted(c.getInputStream(), url, cached != null && cached.startsWith("HIT"));
        });
    }

    /** MangaDex's pages come from volunteers' servers; it asks every reader to say how each picture went. */
    private static void report(String url, boolean ok, long bytes, long ms, boolean cached) {
        try {
            if (!new URL(url).getHost().endsWith(".mangadex.network")) return;
        } catch (IOException e) {
            return;
        }
        REPORTS.execute(() -> {
            HttpURLConnection c = null;
            try {
                c = connect("https://api.mangadex.network/report");
                send(c, new JSONObject().put("url", url).put("success", ok).put("bytes", bytes).put("duration", ms).put("cached", cached).toString());
                c.getResponseCode();
            } catch (IOException | JSONException e) {
                // a report lost costs nothing
            } finally {
                if (c != null) c.disconnect();
            }
        });
    }

    /** A picture being read, counted for the report. */
    private static final class Counted extends java.io.FilterInputStream {
        private final String url;
        private final boolean cached;
        private final long from = System.currentTimeMillis();
        private long bytes;
        private boolean told;

        Counted(InputStream in, String url, boolean cached) {
            super(in);
            this.url = url;
            this.cached = cached;
        }

        private void tell(boolean ok) {
            if (told) return;
            told = true;
            report(url, ok, bytes, System.currentTimeMillis() - from, cached);
        }

        @Override
        public int read() throws IOException {
            byte[] one = new byte[1];
            return read(one, 0, 1) < 0 ? -1 : one[0] & 0xFF;
        }

        @Override
        public int read(byte[] b, int off, int len) throws IOException {
            try {
                int n = super.read(b, off, len);
                if (n < 0) tell(true);
                else bytes += n;
                return n;
            } catch (IOException e) {
                tell(false);
                throw e;
            }
        }
    }

    interface Opener {
        InputStream open() throws IOException;
    }

    /**
     * Opens when first read. The WebView asks for its pictures one after another on one thread, and waits there; it reads
     * them on others, so opening them then lets several load at once.
     */
    static final class Lazy extends InputStream {
        private final Opener opener;
        private InputStream in;
        private boolean closed;

        Lazy(Opener opener) {
            this.opener = opener;
        }

        private InputStream in() throws IOException {
            if (closed) throw new IOException("closed");
            if (in == null) in = opener.open();
            return in;
        }

        @Override
        public int read() throws IOException {
            return in().read();
        }

        @Override
        public int read(byte[] b, int off, int len) throws IOException {
            return in().read(b, off, len);
        }

        @Override
        public void close() throws IOException {
            closed = true;
            if (in != null) in.close();
        }
    }

    private Net() { }
}
