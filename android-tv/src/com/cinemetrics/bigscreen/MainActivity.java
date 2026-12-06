package com.cinemetrics.bigscreen;

import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

/**
 * Cinemetrics TV: a fullscreen WebView pointed at the /big-screen route.
 *
 * Deliberately tiny:
 *  - No JavaScript bridge. The page and the app talk through one DOM event
 *    (`tvback`), so nothing native is exposed to web content.
 *  - Only the configured origin loads inside the app. Every other link
 *    (news articles, etc.) is handed to TV Bro / the system browser.
 *  - BACK goes to the page first; only if the page doesn't handle it does
 *    the app go back in history or exit.
 */
public class MainActivity extends Activity {
    private static final String PREFS = "cinemetrics";
    private static final String TV_BRO = "com.phlox.tvwebbrowser";
    private static final String BACK_JS =
        "(function(){var e=new Event('tvback',{cancelable:true});"
            + "window.dispatchEvent(e);return e.defaultPrevented;})()";

    private FrameLayout root;
    private WebView web;
    private String origin;
    private View customView;
    private WebChromeClient.CustomViewCallback customCallback;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        root = new FrameLayout(this);
        root.setBackgroundColor(Color.rgb(5, 6, 10));
        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(5, 6, 10));
        root.addView(web, new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(root);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false); // trailer autoplay after OK
        s.setUserAgentString(s.getUserAgentString() + " CinemetricsTV/" + versionName());

        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                Uri u = req.getUrl();
                if (sameOrigin(u)) return false;
                openExternally(u);
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            // YouTube's own fullscreen button.
            @Override
            public void onShowCustomView(View view, CustomViewCallback callback) {
                if (customView != null) { callback.onCustomViewHidden(); return; }
                customView = view;
                customCallback = callback;
                root.addView(view, new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
                web.setVisibility(View.GONE);
            }

            @Override
            public void onHideCustomView() {
                exitCustomView();
            }
        });

        immersive();
        load(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        if (intent.hasExtra("url")) load(intent);
    }

    /** `-e url X` sets (and remembers) the start URL; `--ez reset true` forgets it. */
    private void load(Intent intent) {
        SharedPreferences prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
        if (intent != null && intent.getBooleanExtra("reset", false)) {
            prefs.edit().remove("url").apply();
        }
        String url = intent == null ? null : intent.getStringExtra("url");
        if (url != null && (url.startsWith("https://") || url.startsWith("http://localhost")
                || url.startsWith("http://127.0.0.1"))) {
            prefs.edit().putString("url", url).apply();
        } else {
            url = prefs.getString("url", getString(R.string.default_url));
        }
        origin = originOf(Uri.parse(url));
        web.loadUrl(url);
    }

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        if (keyCode == KeyEvent.KEYCODE_BACK) {
            if (customView != null) { exitCustomView(); return true; }
            web.evaluateJavascript(BACK_JS, handled -> {
                if ("true".equals(handled)) return;
                if (web.canGoBack()) web.goBack();
                else finish();
            });
            return true;
        }
        return super.onKeyDown(keyCode, event);
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) immersive();
    }

    @Override
    protected void onPause() {
        super.onPause();
        web.onPause(); // stops trailer audio when you leave for HDMI / another app
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
    }

    @Override
    protected void onDestroy() {
        root.removeView(web);
        web.destroy();
        super.onDestroy();
    }

    private void exitCustomView() {
        if (customView == null) return;
        root.removeView(customView);
        customView = null;
        web.setVisibility(View.VISIBLE);
        if (customCallback != null) customCallback.onCustomViewHidden();
        customCallback = null;
        web.requestFocus();
    }

    private boolean sameOrigin(Uri u) {
        return origin != null && origin.equals(originOf(u));
    }

    private static String originOf(Uri u) {
        if (u == null || u.getScheme() == null || u.getHost() == null) return null;
        return u.getScheme() + "://" + u.getHost() + (u.getPort() > 0 ? ":" + u.getPort() : "");
    }

    private void openExternally(Uri u) {
        Intent i = new Intent(Intent.ACTION_VIEW, u);
        i.setPackage(TV_BRO);
        try {
            startActivity(i);
        } catch (Exception noTvBro) {
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, u));
            } catch (Exception ignored) {
                // No browser at all — stay put rather than crash.
            }
        }
    }

    @SuppressWarnings("deprecation")
    private void immersive() {
        getWindow().getDecorView().setSystemUiVisibility(
            View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN
                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
    }

    private String versionName() {
        try {
            return getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
        } catch (Exception e) {
            return "0";
        }
    }
}
