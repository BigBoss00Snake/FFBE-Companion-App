package io.github.bigboss00snake.ffbecompanion;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/**
 * Checks GitHub for a newer release when the app is opened.
 *  - At most once every 6 hours (opening the app again sooner re-uses the last answer, with no network call).
 *  - If a newer version exists, a dialog offers Download (opens the release APK in the browser), Later, or Skip.
 *  - Only this class touches the network; the WebView still can't reach the internet.
 * The repository comes from BuildConfig.UPDATE_REPO (set in build.gradle, from the CI repository).
 */
final class UpdateChecker {
    private static final long INTERVAL_MS = 6L * 60 * 60 * 1000;
    private static final int MAX_BYTES = 1024 * 1024;

    private final Activity activity;
    private final SharedPreferences prefs;
    private final String installed;

    UpdateChecker(Activity activity, String installedVersion) {
        this.activity = activity;
        this.prefs = activity.getSharedPreferences("updates", Activity.MODE_PRIVATE);
        this.installed = installedVersion;
    }

    void checkOnLaunch() {
        long now = System.currentTimeMillis();
        if (now - prefs.getLong("lastCheck", 0) < INTERVAL_MS) {
            // checked recently: remind about an update we already know of, without asking GitHub again
            offer(prefs.getString("latest", null), prefs.getString("url", null));
            return;
        }
        new Thread(() -> {
            try {
                JSONObject rel = fetchLatest();
                String tag = rel.optString("tag_name", "");
                String url = apkUrl(rel);
                prefs.edit().putLong("lastCheck", System.currentTimeMillis()).putString("latest", tag).putString("url", url).apply();
                new Handler(Looper.getMainLooper()).post(() -> offer(tag, url));
            } catch (Exception ignored) {
                // offline or GitHub unreachable: try again on the next launch
            }
        }, "update-check").start();
    }

    private JSONObject fetchLatest() throws Exception {
        URL u = new URL("https://api.github.com/repos/" + BuildConfig.UPDATE_REPO + "/releases/latest");
        HttpURLConnection c = (HttpURLConnection) u.openConnection();
        c.setConnectTimeout(8000);
        c.setReadTimeout(8000);
        c.setInstanceFollowRedirects(true);
        c.setRequestProperty("Accept", "application/vnd.github+json");
        c.setRequestProperty("User-Agent", "FFBE-Companion-Android/" + installed);
        try {
            if (c.getResponseCode() != 200) throw new Exception("HTTP " + c.getResponseCode());
            try (InputStream in = c.getInputStream()) {
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                byte[] buf = new byte[8192];
                int n, total = 0;
                while ((n = in.read(buf)) > 0) {
                    total += n;
                    if (total > MAX_BYTES) throw new Exception("response too large");
                    out.write(buf, 0, n);
                }
                return new JSONObject(new String(out.toByteArray(), StandardCharsets.UTF_8));
            }
        } finally {
            c.disconnect();
        }
    }

    /** The release's .apk download, or its release page; only https links on github.com are accepted. */
    private static String apkUrl(JSONObject rel) {
        JSONArray assets = rel.optJSONArray("assets");
        if (assets != null) {
            for (int i = 0; i < assets.length(); i++) {
                JSONObject a = assets.optJSONObject(i);
                if (a != null && a.optString("name").endsWith(".apk") && safe(a.optString("browser_download_url"))) return a.optString("browser_download_url");
            }
        }
        String page = rel.optString("html_url");
        return safe(page) ? page : null;
    }

    private static boolean safe(String url) {
        if (url == null || url.isEmpty()) return false;
        Uri u = Uri.parse(url);
        return "https".equals(u.getScheme()) && "github.com".equals(u.getHost());
    }

    private void offer(String tag, String url) {
        if (tag == null || url == null || !safe(url)) return;
        if (compare(tag, installed) <= 0) return;                    // not newer
        if (tag.equals(prefs.getString("skipped", null))) return;  // the user chose to skip this one
        if (activity.isFinishing() || activity.isDestroyed()) return;
        String latest = tag.replaceFirst("^[vV]", "");
        new AlertDialog.Builder(activity, android.R.style.Theme_DeviceDefault_Dialog_Alert)
                .setTitle("Update available")
                .setMessage("FFBE Companion v" + latest + " is out (you have v" + installed + ").\n\n"
                        + "Download it now? Open the downloaded file to install it over this one. Your box, teams and saves are kept.")
                .setPositiveButton("Download", (d, w) -> {
                    try {
                        activity.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)).addCategory(Intent.CATEGORY_BROWSABLE));
                    } catch (Exception ignored) { }
                })
                .setNegativeButton("Later", null)
                .setNeutralButton("Skip this version", (d, w) -> prefs.edit().putString("skipped", tag).apply())
                .show();
    }

    /** Compares versions like "v1.2.10" and "1.2.3" number by number. */
    static int compare(String a, String b) {
        String[] x = a.replaceFirst("^[vV]", "").split("[^0-9]+"), y = b.replaceFirst("^[vV]", "").split("[^0-9]+");
        for (int i = 0; i < Math.max(x.length, y.length); i++) {
            long p = part(x, i), q = part(y, i);
            if (p != q) return p < q ? -1 : 1;
        }
        return 0;
    }

    private static long part(String[] v, int i) {
        if (i >= v.length || v[i].isEmpty() || v[i].length() > 9) return 0; // a malformed tag never crashes the app
        return Long.parseLong(v[i]);
    }
}
