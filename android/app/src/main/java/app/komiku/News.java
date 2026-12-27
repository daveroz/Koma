package app.komiku;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.time.Instant;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * Looks for new chapters of your favourites every six hours or so, with Komiroll closed, and says so in one notification.
 * The page hands over what to look for (watch); a chapter is told once, and not again after you open the title.
 */
public class News extends JobService {
    static final String PAGE = "page", CHANNEL = "chapters";
    private static final int JOB = 1, NOTE = 1, MOST = 200;
    private static final long EVERY = 6 * 3600_000L, PAUSE = 300; // MangaDex allows five requests a second
    private volatile boolean stopped;

    private static SharedPreferences kept(Context c) {
        return c.getSharedPreferences("news", MODE_PRIVATE);
    }

    /** `what`: { on, blocked: [group id], titles: [{ id, name, at }] }, `at` being when you last opened the title. */
    static void watch(Context c, String what) {
        boolean on;
        try {
            JSONObject o = new JSONObject(what);
            on = o.getBoolean("on") && o.getJSONArray("titles").length() > 0;
        } catch (JSONException e) {
            return;
        }
        kept(c).edit().putString("watch", what).apply();
        JobScheduler jobs = c.getSystemService(JobScheduler.class);
        if (!on) {
            jobs.cancel(JOB);
        } else if (jobs.getPendingJob(JOB) == null) { // scheduling it again would start its six hours over
            jobs.schedule(new JobInfo.Builder(JOB, new ComponentName(c, News.class)).setPeriodic(EVERY)
                    .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPersisted(true).build());
        }
    }

    @Override
    public boolean onStartJob(JobParameters p) {
        stopped = false;
        new Thread(() -> {
            try {
                look();
            } catch (JSONException | RuntimeException e) { /* the next time */ }
            jobFinished(p, false);
        }).start();
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters p) {
        stopped = true;
        return false;
    }

    private void look() throws JSONException {
        JSONObject o = new JSONObject(kept(this).getString("watch", "{}"));
        if (!o.optBoolean("on")) return;
        JSONArray titles = o.getJSONArray("titles");
        List<String> lines = new ArrayList<>();
        for (int i = 0; i < Math.min(MOST, titles.length()) && !stopped; i++) {
            JSONObject t = titles.getJSONObject(i);
            String id = t.getString("id"), told = "told:" + id;
            long now = System.currentTimeMillis(), since = Math.max(t.getLong("at"), kept(this).getLong(told, 0));
            Net.Answer a = Net.ask(address(id, since, o.optJSONArray("blocked")), "", "");
            if (a.status == 0 || a.status == 429) break; // no connection, or asked too much: the rest wait
            if (a.status == 200) {
                int n = count(a.body);
                kept(this).edit().putLong(told, now).apply();
                String name = t.getString("name");
                if (n > 0) lines.add(getString(n == 1 ? R.string.news_one : R.string.news_many, name.isEmpty() ? getString(R.string.a_grown_title) : name, n));
            }
            try {
                Thread.sleep(PAUSE);
            } catch (InterruptedException e) {
                break;
            }
        }
        if (!lines.isEmpty()) say(this, lines);
    }

    /** Where MangaDex lists a title's chapters since a moment, in Spanish and English, to read there. */
    static String address(String id, long since, JSONArray blocked) {
        StringBuilder url = new StringBuilder("https://api.mangadex.org/manga/").append(id.replaceAll("[^0-9a-f-]", ""))
                .append("/feed?limit=100&translatedLanguage[]=es-la&translatedLanguage[]=es&translatedLanguage[]=en&includeExternalUrl=0&order[publishAt]=desc")
                .append("&contentRating[]=safe&contentRating[]=suggestive&contentRating[]=erotica&contentRating[]=pornographic&publishAtSince=")
                .append(DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm:ss").withZone(ZoneOffset.UTC).format(Instant.ofEpochMilli(since)));
        for (int i = 0; blocked != null && i < blocked.length(); i++) url.append("&excludedGroups[]=").append(blocked.optString(i).replaceAll("[^0-9a-f-]", ""));
        return url.toString();
    }

    /** How many chapters an answer has; one in two languages or by two groups counts once. */
    static int count(String body) throws JSONException {
        JSONArray data = new JSONObject(body).getJSONArray("data");
        Set<String> all = new HashSet<>();
        for (int i = 0; i < data.length(); i++) {
            JSONObject a = data.getJSONObject(i).getJSONObject("attributes");
            all.add(a.isNull("chapter") ? "x:" + a.optString("title") : a.getString("chapter"));
        }
        return all.size();
    }

    /** One notification for all of them. With the app lock on it names none. */
    private static void say(Context c, List<String> lines) {
        NotificationManager m = c.getSystemService(NotificationManager.class);
        m.createNotificationChannel(new NotificationChannel(CHANNEL, c.getString(R.string.news_channel), NotificationManager.IMPORTANCE_DEFAULT));
        boolean locked = MainActivity.isLockOn(c);
        String text = locked ? c.getString(R.string.news_locked) : String.join("\n", lines.subList(0, Math.min(8, lines.size()))) + (lines.size() > 8 ? "\n" + c.getString(R.string.news_rest, lines.size() - 8) : "");
        PendingIntent open = PendingIntent.getActivity(c, 0, new Intent(c, MainActivity.class).putExtra(PAGE, "favourites"),
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        m.notify(NOTE, new Notification.Builder(c, CHANNEL).setSmallIcon(R.drawable.ic_news).setColor(0xFFDAAC90)
                .setContentTitle(lines.size() == 1 ? c.getString(R.string.news_title) : c.getString(R.string.news_titles, lines.size()))
                .setContentText(locked ? text : lines.get(0)).setStyle(new Notification.BigTextStyle().bigText(text))
                .setVisibility(Notification.VISIBILITY_PRIVATE).setContentIntent(open).setAutoCancel(true).build());
    }
}
