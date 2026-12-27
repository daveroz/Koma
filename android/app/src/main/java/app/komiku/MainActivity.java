package app.komiku;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.net.http.HttpResponseCache;
import android.os.Build;
import android.os.Bundle;
import android.view.HapticFeedbackConstants;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Komiku, full screen. The web app at the root of the repository is bundled in the APK's assets and served from
 * https://appassets.androidplatform.net (the host Android sets aside for an app's own files). What it asks of the
 * services goes through Net, and the files you add are kept and opened by Files.
 */
public class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final int ADD_FILES = 1;

    private WebView web;
    private Files files;
    private final ExecutorService asking = Executors.newFixedThreadPool(4), adding = Executors.newSingleThreadExecutor();

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        files = new Files(this);
        try {
            // covers, pages and answers seen lately, for as long as each service says they last
            HttpResponseCache.install(new File(getCacheDir(), "http"), 300L << 20);
        } catch (IOException e) { /* everything is simply fetched again */ }

        web = new WebView(this);
        web.setBackgroundColor(Color.BLACK);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        setContentView(web);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true); // favourites and where you are (localStorage)
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setSupportZoom(false);
        s.setTextZoom(100); // Nova's type is set to the pixel
        web.addJavascriptInterface(new Bridge(), "KomikuAndroid");
        web.setWebViewClient(new Client());
        web.loadUrl("https://" + HOST + "/index.html");
    }

    @Override
    protected void onPause() {
        web.onPause();
        HttpResponseCache cache = HttpResponseCache.getInstalled();
        if (cache != null) cache.flush();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
    }

    @Override
    protected void onDestroy() {
        asking.shutdownNow();
        adding.shutdown();
        web.destroy();
        super.onDestroy();
    }

    /** Back closes the dialog, then the reader, then the title, then returns to the catalog, then leaves the app. */
    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        web.evaluateJavascript("window.Komiku ? Komiku.back() : false", (handled) -> {
            if (!"true".equals(handled)) super.onBackPressed();
        });
    }

    private void tell(String js) {
        runOnUiThread(() -> { if (!isDestroyed()) web.evaluateJavascript(js, null); });
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request != ADD_FILES || result != RESULT_OK || data == null) return;
        List<Uri> picked = new ArrayList<>();
        if (data.getClipData() != null) {
            for (int i = 0; i < data.getClipData().getItemCount(); i++) picked.add(data.getClipData().getItemAt(i).getUri());
        } else if (data.getData() != null) {
            picked.add(data.getData());
        }
        tell("Komiku.filesChanged('Adding. A big file takes a moment.')");
        adding.execute(() -> {
            String wrong = "";
            for (Uri u : picked) {
                try {
                    files.add(u);
                } catch (IOException | RuntimeException e) {
                    wrong = files.nameOf(u) + " can't be opened. Komiku reads CBZ, ZIP and PDF.";
                }
            }
            tell("Komiku.filesChanged(" + JSONObject.quote(wrong) + ")");
        });
    }

    /** What the page can ask of the app: window.KomikuAndroid. */
    private class Bridge {
        /** Asks a service; its answer comes back through Komiku.arrived. */
        @JavascriptInterface
        public void ask(String id, String url, String post, String auth) {
            asking.execute(() -> {
                Net.Answer a = Net.ask(url, post, auth);
                tell("Komiku.arrived(" + JSONObject.quote(id) + "," + a.status + "," + JSONObject.quote(a.body) + ")");
            });
        }

        /** While you read, the status bar goes and the screen stays on. */
        @JavascriptInterface
        @SuppressWarnings("deprecation")
        public void reading(boolean on) {
            runOnUiThread(() -> {
                if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                getWindow().getDecorView().setSystemUiVisibility(!on ? 0 : View.SYSTEM_UI_FLAG_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
            });
        }

        /** An official site, in the browser or its own app. */
        @JavascriptInterface
        public void open(String url) {
            Uri u = Uri.parse(url);
            if (!"https".equals(u.getScheme()) && !"http".equals(u.getScheme())) return;
            runOnUiThread(() -> {
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, u));
                } catch (ActivityNotFoundException e) { /* nothing can open it */ }
            });
        }

        @JavascriptInterface
        public String files() {
            return files.list();
        }

        @JavascriptInterface
        public void addFiles() {
            runOnUiThread(() -> {
                Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                        .setType("*/*") // file managers rarely know a CBZ's type
                        .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                try {
                    startActivityForResult(i, ADD_FILES);
                } catch (ActivityNotFoundException e) {
                    tell("Komiku.filesChanged('This phone has no file picker.')");
                }
            });
        }

        @JavascriptInterface
        public void removeFile(String id) {
            files.remove(id);
            tell("Komiku.filesChanged('')");
        }

        /** A light tick, the phone's own touch feedback: "tap", "switch" or "step". */
        @JavascriptInterface
        public void feel(String kind) {
            boolean ticks = Build.VERSION.SDK_INT >= 34 && !"tap".equals(kind);
            int tick = ticks ? HapticFeedbackConstants.SEGMENT_TICK : HapticFeedbackConstants.CONTEXT_CLICK;
            web.post(() -> web.performHapticFeedback(tick));
        }
    }

    private class Client extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
            Uri u = req.getUrl();
            if (HOST.equals(u.getHost())) {
                List<String> path = u.getPathSegments();
                if (path.size() == 3 && "my".equals(path.get(0))) return picture(files.page(path.get(1), path.get(2)));
                return asset(u.getPath());
            }
            // only covers and pages: the page itself asks for everything else through ask()
            return "GET".equals(req.getMethod()) ? picture(Net.picture(u.toString())) : null;
        }

        /** Android ends the page's process when memory runs out: Komiku opens again, its places kept. */
        @Override
        public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            if (detail.didCrash()) finish(); // opening again could crash again, on and on
            else recreate();
            return true;
        }

        /** Nothing but the app itself opens in here. */
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
            return !HOST.equals(req.getUrl().getHost());
        }
    }

    /** A picture read as it's shown: the type is left to the WebView, which looks at the picture itself. */
    private static WebResourceResponse picture(InputStream in) {
        return new WebResourceResponse("image/jpeg", null, in);
    }

    private WebResourceResponse asset(String path) {
        String p = path == null || path.equals("/") ? "index.html" : path.replaceFirst("^/+", "");
        String type = typeOf(p);
        try {
            return new WebResourceResponse(type, type.startsWith("text/") ? "UTF-8" : null, getAssets().open(p));
        } catch (IOException e) {
            return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", new HashMap<>(), new ByteArrayInputStream(new byte[0]));
        }
    }

    private static String typeOf(String path) {
        String p = path.toLowerCase(Locale.ROOT);
        if (p.endsWith(".html")) return "text/html";
        if (p.endsWith(".css")) return "text/css";
        if (p.endsWith(".js")) return "text/javascript";
        if (p.endsWith(".png")) return "image/png";
        if (p.endsWith(".woff2")) return "font/woff2";
        return "application/octet-stream";
    }
}
