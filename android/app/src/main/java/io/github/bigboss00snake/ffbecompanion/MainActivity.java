package io.github.bigboss00snake.ffbecompanion;

import android.app.Activity;
import android.content.ContentValues;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.provider.MediaStore;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import androidx.webkit.WebViewAssetLoader;

import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/**
 * The whole companion runs from the APK's assets/www folder. WebViewAssetLoader serves it at
 * https://appassets.androidplatform.net/assets/www/, a secure origin, so the site's fetch() calls, ES modules
 * and localStorage behave as they do on the web. Nothing is fetched from the internet.
 */
public class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String START = "https://" + HOST + "/assets/www/index.html";
    private static final int PICK_FILE = 7;

    private static final int MAX_SAVE = 16 * 1024 * 1024;

    private WebView web;
    private ValueCallback<Uri[]> pendingPick;
    /** The page currently shown (kept on the UI thread, read by the bridge, which runs on another thread). */
    private volatile String currentUrl = "";

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        web.setBackgroundColor(0xFF070B1C);
        setContentView(web);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);          // My Box, teams and imported saves live in localStorage
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setGeolocationEnabled(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setSafeBrowsingEnabled(true);
        s.setSupportMultipleWindows(false);    // target="_blank" links come through shouldOverrideUrlLoading

        final WebViewAssetLoader loader = new WebViewAssetLoader.Builder()
                .setDomain(HOST)
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();

        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
                return loader.shouldInterceptRequest(req.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                Uri u = req.getUrl();
                String scheme = u.getScheme() == null ? "" : u.getScheme().toLowerCase();
                if ("https".equals(scheme) && HOST.equals(u.getHost())) return false;
                // only ordinary web links leave the app, opened in the phone's browser; intent:, file:, content:,
                // javascript: and every other scheme are refused, so a link can never start another app's screen
                if ("https".equals(scheme) || "http".equals(scheme)) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW, u).addCategory(Intent.CATEGORY_BROWSABLE)); } catch (Exception ignored) { }
                }
                return true;
            }

            @Override
            public void doUpdateVisitedHistory(WebView view, String url, boolean isReload) {
                currentUrl = url == null ? "" : url;
            }

            @Override
            public void onPageStarted(WebView view, String url, android.graphics.Bitmap favicon) {
                currentUrl = url == null ? "" : url;
            }
        });

        // the Campaign page's "Choose a file" (save import) and My Box's Import
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (pendingPick != null) pendingPick.onReceiveValue(null);
                pendingPick = callback;
                Intent pick = new Intent(Intent.ACTION_GET_CONTENT);
                pick.addCategory(Intent.CATEGORY_OPENABLE);
                pick.setType("*/*");
                try {
                    startActivityForResult(Intent.createChooser(pick, "Choose a file"), PICK_FILE);
                } catch (Exception e) {
                    pendingPick = null;
                    return false;
                }
                return true;
            }
        });

        web.addJavascriptInterface(new Bridge(), "AndroidBridge");

        if (state != null) web.restoreState(state);
        else web.loadUrl(START);
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        if (request == PICK_FILE && pendingPick != null) {
            pendingPick.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
            pendingPick = null;
            return;
        }
        super.onActivityResult(request, result, data);
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    /** window.AndroidBridge.saveFile(name, text): My Box export, saved to Downloads/FFBE Companion. */
    private class Bridge {
        @JavascriptInterface
        public String saveFile(String name, String text) {
            // only the app's own pages may use the bridge, only for a JSON file of a sensible size, only into
            // Downloads/FFBE Companion (through Android's MediaStore: no storage permission, no other folders)
            Uri page = Uri.parse(currentUrl);
            if (!"https".equals(page.getScheme()) || !HOST.equals(page.getHost())) return "Not allowed.";
            if (name == null || text == null || text.length() > MAX_SAVE) return "Could not save the file.";
            String safe = name.replaceAll("[^A-Za-z0-9._-]+", "_").replaceAll("^\\.+", "");
            if (safe.length() > 80) safe = safe.substring(0, 80);
            if (!safe.endsWith(".json")) safe = safe + ".json";
            byte[] bytes = text.getBytes(StandardCharsets.UTF_8);
            try {
                ContentValues v = new ContentValues();
                v.put(MediaStore.MediaColumns.DISPLAY_NAME, safe);
                v.put(MediaStore.MediaColumns.MIME_TYPE, "application/json");
                v.put(MediaStore.MediaColumns.RELATIVE_PATH, "Download/FFBE Companion");
                Uri uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                if (uri == null) return "Could not save the file.";
                try (OutputStream o = getContentResolver().openOutputStream(uri)) { o.write(bytes); }
                return "Saved to Downloads/FFBE Companion/" + safe;
            } catch (Exception e) {
                return "Could not save the file.";
            }
        }
    }
}
