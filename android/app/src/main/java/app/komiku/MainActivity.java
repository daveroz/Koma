package app.komiku;

import android.accounts.AccountManager;
import android.app.Activity;
import android.app.KeyguardManager;
import android.app.NotificationManager;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.net.http.HttpResponseCache;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.Gravity;
import android.view.HapticFeedbackConstants;
import android.view.KeyEvent;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * KOMA, full screen. The web app at the root of the repository is bundled in the APK's assets and served from
 * https://appassets.androidplatform.net (the host Android sets aside for an app's own files). What it asks of the
 * services goes through Net, and the files you add are kept and opened by Files.
 */
public class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final int ADD_FILES = 1, SAVE_BACKUP = 2, OPEN_BACKUP = 3, UNLOCK = 4, LOCK_ON = 5, LOCK_OFF = 6, NOTIFY = 7,
            PICK_ACCOUNT = 8, GOOGLE_ASKS = 9;
    private static final long AWAY = 60_000; // out of KOMA for less than this, the lock doesn't ask again
    private static final int BACKUP_MOST = 20 << 20; // bytes; a backup is far smaller

    private WebView web;
    private Files files;
    private Kept kept;
    private volatile String backup = ""; // what is being saved while you pick where
    private final ExecutorService asking = Executors.newFixedThreadPool(4), adding = Executors.newSingleThreadExecutor(),
            keeping = Executors.newSingleThreadExecutor(), drives = Executors.newSingleThreadExecutor();
    private String waiting, waitingAccount; // what goes on once Google has your yes, and for whom

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        files = new Files(this);
        kept = new Kept(new File(getFilesDir(), "kept"));
        try {
            // covers, pages and answers seen lately, for as long as each service says they last
            HttpResponseCache.install(new File(getCacheDir(), "http"), 300L << 20);
        } catch (IOException e) { /* everything is simply fetched again */ }

        web = new WebView(this);
        web.setBackgroundColor(Color.BLACK);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        FrameLayout root = new FrameLayout(this);
        root.addView(web);
        root.addView(gate = gate());
        setContentView(root);
        cornerToCorner(root);
        locked = isLockOn(this);
        hideFromRecents(locked);
        showGate();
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
        DriveBackup.onChange = this::tellPage;
    }

    // the page goes under the bars at the top and the foot, which are see-through; what is in them it keeps clear itself
    private static final int BEHIND_BARS = View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION;
    private volatile String bars = "0,0"; // how tall the top one and the foot one are, in the page's pixels

    @SuppressWarnings("deprecation")
    private void cornerToCorner(View root) {
        getWindow().getDecorView().setSystemUiVisibility(BEHIND_BARS);
        if (Build.VERSION.SDK_INT >= 29) getWindow().setNavigationBarContrastEnforced(false);
        root.setOnApplyWindowInsetsListener((v, in) -> {
            int foot = in.getStableInsetBottom(), bottom = in.getSystemWindowInsetBottom(), keys = bottom > foot ? bottom : 0;
            float dp = getResources().getDisplayMetrics().density;
            v.setPadding(in.getSystemWindowInsetLeft(), 0, in.getSystemWindowInsetRight(), keys); // above the keyboard, never under it
            bars = Math.round(in.getSystemWindowInsetTop() / dp) + "," + (keys > 0 ? 0 : Math.round(bottom / dp));
            tell("window.Komiku && Komiku.bars('" + bars + "')");
            return in.consumeSystemWindowInsets();
        });
    }

    private void tellPage() {
        tell("window.Komiku && Komiku.driveChanged()");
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
        if (!locked && isLockOn(this) && left > 0 && SystemClock.elapsedRealtime() - left > AWAY) {
            locked = true;
            asked = false;
            showGate();
        }
        left = 0;
        if (locked && !asked) unlock();
    }

    @Override
    protected void onStop() {
        left = SystemClock.elapsedRealtime();
        super.onStop();
    }

    @Override
    protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        setIntent(i);
        if (i.hasExtra(News.PAGE)) tell("Komiku.arrivedAt()");
    }

    // ---------------------------------------------------------------- the lock: the phone's own fingerprint, PIN or pattern
    private View gate;
    private boolean locked, asked;
    private long left; // when KOMA went out of sight

    static boolean isLockOn(Context c) {
        return c.getSharedPreferences("lock", MODE_PRIVATE).getBoolean("on", false);
    }

    /** What covers KOMA while it's locked. */
    private View gate() {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER);
        box.setBackgroundColor(0xFF2E2935);
        box.setClickable(true);
        TextView words = new TextView(this);
        words.setText(getString(R.string.locked));
        words.setTextColor(0xFFE7EDE6);
        words.setTextSize(20);
        words.setPadding(0, 0, 0, 48);
        Button open = new Button(this);
        open.setText(getString(R.string.unlock));
        open.setOnClickListener((v) -> unlock());
        box.addView(words, new LinearLayout.LayoutParams(-2, -2));
        box.addView(open, new LinearLayout.LayoutParams(-2, -2));
        return box;
    }

    private void showGate() {
        gate.setVisibility(locked ? View.VISIBLE : View.GONE);
        web.setVisibility(locked ? View.INVISIBLE : View.VISIBLE);
    }

    private void unlock() {
        asked = true;
        if (confirm(getString(R.string.unlock_app), UNLOCK)) return;
        // the phone has no screen lock any more, so there is nothing to ask for
        setLock(false);
        locked = false;
        showGate();
        tell("Komiku.lockChanged(false, 'gone')");
    }

    /** Asks for the phone's own lock; false when it has none. */
    @SuppressWarnings("deprecation")
    private boolean confirm(String why, int request) {
        KeyguardManager k = getSystemService(KeyguardManager.class);
        Intent i = k.isDeviceSecure() ? k.createConfirmDeviceCredentialIntent("KOMA", why) : null;
        if (i == null) return false;
        startActivityForResult(i, request);
        return true;
    }

    private void setLock(boolean on) {
        getSharedPreferences("lock", MODE_PRIVATE).edit().putBoolean("on", on).apply();
        hideFromRecents(on);
    }

    /** Locked, KOMA shows no picture of itself among the recent apps. Before Android 13 that also stops screenshots. */
    private void hideFromRecents(boolean on) {
        if (Build.VERSION.SDK_INT >= 33) setRecentsScreenshotEnabled(!on);
        else if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
    }

    // ---------------------------------------------------------------- notifications
    private void toldAboutNews() {
        tell("Komiku.newsAllowed(" + getSystemService(NotificationManager.class).areNotificationsEnabled() + ")");
    }

    @Override
    public void onRequestPermissionsResult(int request, String[] names, int[] results) {
        super.onRequestPermissionsResult(request, names, results);
        if (request == NOTIFY) toldAboutNews();
    }

    @Override
    protected void onDestroy() {
        asking.shutdownNow();
        adding.shutdown();
        keeping.shutdownNow();
        web.destroy();
        super.onDestroy();
    }

    private volatile boolean volumeKeys;

    /** While you read, the volume keys turn pages if you asked for it. */
    @Override
    public boolean dispatchKeyEvent(KeyEvent e) {
        int k = e.getKeyCode();
        if (!volumeKeys || locked || (k != KeyEvent.KEYCODE_VOLUME_DOWN && k != KeyEvent.KEYCODE_VOLUME_UP)) return super.dispatchKeyEvent(e);
        if (e.getAction() == KeyEvent.ACTION_DOWN && e.getRepeatCount() % 6 == 0) tell("Reader.key(" + (k == KeyEvent.KEYCODE_VOLUME_DOWN ? 1 : -1) + ")");
        return true;
    }

    /** Back closes the dialog, then the reader, then the title, then returns to the catalog, then leaves the app. */
    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (locked) {
            super.onBackPressed();
            return;
        }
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
        if (request == UNLOCK && result == RESULT_OK) {
            locked = false;
            showGate();
        }
        if (request == LOCK_ON || request == LOCK_OFF) {
            if (result == RESULT_OK) setLock(request == LOCK_ON);
            tell("Komiku.lockChanged(" + isLockOn(this) + ", '')");
        }
        if (request == GOOGLE_ASKS) {
            String what = waiting, account = waitingAccount;
            waiting = waitingAccount = null;
            if (what == null) return;
            // Google's screen closed without a yes: cancelled, or, when it closes on its own, Google Cloud has no client
            // for this package and signing key yet. Said in Settings, with the two values to register.
            if (result == RESULT_OK) drive(what, account);
            else DriveBackup.failed(this, getString(R.string.err_consent), "connect".equals(what));
            return;
        }
        if (result != RESULT_OK || data == null) return;
        if (request == PICK_ACCOUNT) {
            String name = data.getStringExtra(AccountManager.KEY_ACCOUNT_NAME);
            if (name != null) drive("connect", name);
            return;
        }
        if (request == SAVE_BACKUP && data.getData() != null) saveBackup(data.getData());
        if (request == OPEN_BACKUP && data.getData() != null) openBackup(data.getData());
        if (request != ADD_FILES) return;
        List<Uri> picked = new ArrayList<>();
        if (data.getClipData() != null) {
            for (int i = 0; i < data.getClipData().getItemCount(); i++) picked.add(data.getClipData().getItemAt(i).getUri());
        } else if (data.getData() != null) {
            picked.add(data.getData());
        }
        tell("Komiku.filesChanged(" + JSONObject.quote(getString(R.string.adding)) + ")");
        adding.execute(() -> {
            String wrong = "";
            for (Uri u : picked) {
                try {
                    files.add(u);
                } catch (IOException | RuntimeException e) {
                    wrong = getString(R.string.cant_open, files.nameOf(u));
                }
            }
            tell("Komiku.filesChanged(" + JSONObject.quote(wrong) + ")");
        });
    }

    /**
     * Connects Drive, restores from it or backs up now, away from the screen's thread; when Google first wants the
     * user's say (which account, and that KOMA may keep its own files in it), shows its screen and carries on
     * after it.
     */
    private void drive(String what, String account) {
        DriveBackup.busy = true;
        tellPage();
        drives.execute(() -> {
            try {
                DriveBackup.token(this, account); // Google's yes, asked for once
                if ("connect".equals(what)) {
                    DriveBackup.prefs(this).edit().putString("account", account).remove("error").putBoolean("setup", false).apply();
                    // a new phone: what's in Drive is added to it first, before anything replaces it
                    DriveBackup.prefs(this).edit().putBoolean("hold", true).apply();
                    DriveBackup.schedule(this);
                    found(DriveBackup.download(this, account));
                } else if ("restore".equals(what)) {
                    found(DriveBackup.download(this, account));
                } else {
                    DriveBackup.run(this, true);
                }
            } catch (DriveBackup.NeedsUser e) {
                runOnUiThread(() -> {
                    waiting = what;
                    waitingAccount = account;
                    try {
                        startActivityForResult(e.intent, GOOGLE_ASKS);
                    } catch (ActivityNotFoundException x) {
                        DriveBackup.failed(this, getString(R.string.err_reconnect), false);
                    }
                });
            } catch (DriveBackup.Failed e) {
                DriveBackup.failed(this, e.getMessage(), e.setup);
            } catch (Exception e) {
                // neither Google's nor Drive's own answer (those arrive as Failed): name it, so it can be looked into
                String m = e.getMessage();
                DriveBackup.failed(this, getString(R.string.err_other, e.getClass().getSimpleName() + (m == null ? "" : ": " + m)), false);
            } finally {
                DriveBackup.busy = false;
                DriveBackup.changed();
            }
        });
    }

    /** What is in Drive, null when nothing is: the page adds it to what is here, then backs both up. */
    private void found(String text) {
        DriveBackup.busy = false;
        tell("Komiku.driveFound(" + (text == null ? "''" : JSONObject.quote(text)) + ")");
    }

    private void saveBackup(Uri to) {
        String text = backup;
        adding.execute(() -> {
            boolean ok = false;
            // "wt": a file picked to be replaced keeps nothing of its old, longer self
            try (OutputStream out = getContentResolver().openOutputStream(to, "wt")) {
                if (out != null && !text.isEmpty()) {
                    out.write(text.getBytes(StandardCharsets.UTF_8));
                    ok = true;
                }
            } catch (IOException | RuntimeException e) { /* said below */ }
            tell("Komiku.backupSaved(" + ok + ")");
        });
    }

    private void openBackup(Uri from) {
        adding.execute(() -> {
            String text = "";
            try (InputStream in = getContentResolver().openInputStream(from)) {
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                byte[] b = new byte[65536];
                for (int n; in != null && (n = in.read(b)) > 0 && out.size() < BACKUP_MOST; ) out.write(b, 0, n);
                text = new String(out.toByteArray(), StandardCharsets.UTF_8);
            } catch (IOException | RuntimeException e) { /* an empty text isn't a backup, and the page says so */ }
            tell("Komiku.backupOpened(" + JSONObject.quote(text) + ")");
        });
    }

    private void pick(Intent i, int request) {
        runOnUiThread(() -> {
            try {
                startActivityForResult(i.addCategory(Intent.CATEGORY_OPENABLE), request);
            } catch (ActivityNotFoundException e) {
                tell("Komiku.filesChanged(" + JSONObject.quote(getString(R.string.no_picker)) + ")");
            }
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

        /** Whether this build has Comic Vine's key in it. */
        @JavascriptInterface
        public boolean vine() {
            return !BuildConfig.VINE_KEY.isEmpty();
        }

        /** While you read, the status bar goes and the screen stays on. */
        @JavascriptInterface
        @SuppressWarnings("deprecation")
        public void reading(boolean on) {
            runOnUiThread(() -> {
                if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                getWindow().getDecorView().setSystemUiVisibility(!on ? BEHIND_BARS : BEHIND_BARS | View.SYSTEM_UI_FLAG_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
            });
        }

        /** The app's language: the phone's, or the one set there for KOMA. */
        @JavascriptInterface
        public String locale() {
            return getResources().getConfiguration().getLocales().get(0).toLanguageTag();
        }

        /** How tall the tab bar is, in the page's pixels: the scroll bar ends where it begins. The page itself ignores padding. */
        @JavascriptInterface
        public void tabs(int tall) {
            runOnUiThread(() -> web.setPadding(0, 0, 0, Math.round(tall * getResources().getDisplayMetrics().density)));
        }

        @JavascriptInterface
        public String bars() {
            return bars;
        }

        @JavascriptInterface
        public void volumeKeys(boolean on) {
            volumeKeys = on;
        }

        @JavascriptInterface
        public boolean lockOn() {
            return isLockOn(MainActivity.this);
        }

        /** Turns the lock on or off, once the phone's own is passed; the answer comes through Komiku.lockChanged. */
        @JavascriptInterface
        public void lock(boolean on) {
            runOnUiThread(() -> {
                if (!confirm(getString(on ? R.string.lock_on : R.string.lock_off), on ? LOCK_ON : LOCK_OFF)) tell("Komiku.lockChanged(false, 'none')");
            });
        }

        /** Asks to show notifications; the answer comes through Komiku.newsAllowed. */
        @JavascriptInterface
        public void askNews() {
            runOnUiThread(() -> {
                String may = "android.permission.POST_NOTIFICATIONS";
                if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(may) != PackageManager.PERMISSION_GRANTED) requestPermissions(new String[] {may}, NOTIFY);
                else toldAboutNews();
            });
        }

        @JavascriptInterface
        public void watch(String what) {
            News.watch(MainActivity.this, what);
        }

        /** The page a notification asked for, once; "" when KOMA was opened as usual. */
        @JavascriptInterface
        public String goingTo() {
            String to = getIntent().getStringExtra(News.PAGE);
            getIntent().removeExtra(News.PAGE);
            return to == null ? "" : to;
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
            pick(new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("*/*") // file managers rarely know a CBZ's type
                    .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true), ADD_FILES);
        }

        @JavascriptInterface
        public void removeFile(String id) {
            files.remove(id);
            tell("Komiku.filesChanged('')");
        }

        /** Keeps a chapter on the phone; how it goes comes back through Komiku.keeping and Komiku.kept. */
        @JavascriptInterface
        public void keep(String id, String urls, String cover) {
            keeping.execute(() -> {
                long bytes = 0; // it couldn't be kept
                try {
                    JSONArray a = new JSONArray(urls);
                    List<String> pages = new ArrayList<>();
                    for (int i = 0; i < a.length(); i++) pages.add(a.getString(i));
                    bytes = kept.keep(id, pages, cover, (n) -> tell("Komiku.keeping(" + JSONObject.quote(id) + "," + n + ")"));
                } catch (IOException | JSONException | RuntimeException e) { /* said by the 0 */ }
                tell("Komiku.kept(" + JSONObject.quote(id) + "," + bytes + ")");
            });
        }

        @JavascriptInterface
        public void drop(String id) {
            kept.drop(id);
        }

        /** The chapters the page knows of, as a JSON list of ids: anything else kept is deleted. */
        @JavascriptInterface
        public void keepOnly(String ids) {
            keeping.execute(() -> {
                try {
                    JSONArray a = new JSONArray(ids);
                    Set<String> known = new HashSet<>();
                    for (int i = 0; i < a.length(); i++) known.add(a.getString(i));
                    kept.only(known);
                } catch (JSONException e) { /* nothing is deleted */ }
            });
        }

        @JavascriptInterface
        public void saveBackup(String text, String name) {
            backup = text;
            pick(new Intent(Intent.ACTION_CREATE_DOCUMENT).setType("application/json").putExtra(Intent.EXTRA_TITLE, name), SAVE_BACKUP);
        }

        @JavascriptInterface
        public void openBackup() {
            pick(new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("*/*"), OPEN_BACKUP);
        }

        /** What goes to Drive at the next backup. */
        @JavascriptInterface
        public void keepBackup(String text) {
            try {
                DriveBackup.keep(MainActivity.this, text);
            } catch (IOException e) { /* the last one kept stays */ }
        }

        @JavascriptInterface
        public String backupState() {
            return DriveBackup.state(MainActivity.this);
        }

        /** The system's account picker, then Google's consent, then a first backup. */
        @JavascriptInterface
        public void backupConnect() {
            if (DriveBackup.busy) return;
            runOnUiThread(() -> {
                try {
                    startActivityForResult(AccountManager.newChooseAccountIntent(null, null, new String[] {"com.google"}, null, null, null, null), PICK_ACCOUNT);
                } catch (ActivityNotFoundException e) {
                    DriveBackup.failed(MainActivity.this, getString(R.string.err_reconnect), false);
                }
            });
        }

        /** How often ("off", "daily", "weekly", "monthly") and on which networks. */
        @JavascriptInterface
        public void backupSet(String frequency, boolean wifiOnly) {
            String f = frequency != null && frequency.matches("off|daily|weekly|monthly") ? frequency : "daily";
            DriveBackup.prefs(MainActivity.this).edit().putString("frequency", f).putBoolean("wifiOnly", wifiOnly).apply();
            DriveBackup.schedule(MainActivity.this);
            DriveBackup.changed();
        }

        /** Backs up now what was handed over last; `added`: what was found in Drive is in it. */
        @JavascriptInterface
        public void backupNow(boolean added) {
            if (added) DriveBackup.prefs(MainActivity.this).edit().remove("hold").apply();
            String account = DriveBackup.account(MainActivity.this);
            if (account != null && !DriveBackup.busy) runOnUiThread(() -> drive("now", account));
        }

        @JavascriptInterface
        public void backupRestore() {
            String account = DriveBackup.account(MainActivity.this);
            if (account != null && !DriveBackup.busy) runOnUiThread(() -> drive("restore", account));
        }

        /** Stops the backups and forgets the account here; what is already in Drive stays there. */
        @JavascriptInterface
        public void backupDisconnect() {
            DriveBackup.prefs(MainActivity.this).edit().remove("account").remove("error").remove("hold").putBoolean("setup", false)
                    .putLong("last", 0).putLong("lastSize", 0).apply();
            DriveBackup.schedule(MainActivity.this);
            DriveBackup.changed();
        }

        /** A light tick, the phone's own touch feedback: "tap", "switch" or "step". */
        @JavascriptInterface
        public void feel(String kind) {
            boolean fine = Build.VERSION.SDK_INT >= 34;
            int tick = "step".equals(kind) ? fine ? HapticFeedbackConstants.SEGMENT_FREQUENT_TICK : HapticFeedbackConstants.CLOCK_TICK
                    : "switch".equals(kind) && fine ? HapticFeedbackConstants.SEGMENT_TICK : HapticFeedbackConstants.CONTEXT_CLICK;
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
                if (path.size() == 3 && "kept".equals(path.get(0))) return picture(kept.page(path.get(1), path.get(2)));
                return asset(u.getPath());
            }
            // only covers and pages: the page itself asks for everything else through ask()
            return "GET".equals(req.getMethod()) ? picture(Net.picture(u.toString())) : null;
        }

        /** Android ends the page's process when memory runs out: KOMA opens again, its places kept. */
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

    /** A picture read as it's shown: the type is left to the WebView, which looks at the picture itself. Its colours may be read too (ink.js). */
    private static WebResourceResponse picture(InputStream in) {
        HashMap<String, String> may = new HashMap<>();
        may.put("Access-Control-Allow-Origin", "*");
        return new WebResourceResponse("image/jpeg", null, 200, "OK", may, in);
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
