package io.github.soldierinwhite.mabamba;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.Base64;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.OutputStream;

/** One full-screen window on the game's own page, and nowhere else. The page keeps itself for offline play. */
public class MainActivity extends Activity {
    private static final String HOST = "soldierinwhite.github.io", PATH = "/mabamba/", HOME = "https://" + HOST + PATH;
    private static final int OPEN = 1, SAVE = 2;
    private WebView web;
    private ValueCallback<Uri[]> picking;
    private byte[] saving;
    private boolean tv;
    private Pad pad;

    @Override protected void onCreate(Bundle state) { super.onCreate(state); tv = getPackageManager().hasSystemFeature("android.software.leanback"); pad = new Pad(this, tv); open(); }

    private void open() {
        web = new WebView(this);
        web.setBackgroundColor(0xff10251b);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(true); // only for a trip file the player picks
        s.setSupportZoom(false);
        s.setTextZoom(100);
        s.setUseWideViewPort(true); // the page may ask for its own width, as it does on a television
        s.setLoadWithOverviewMode(true); // and is then shown whole, not cut off at the right and the bottom
        web.addJavascriptInterface(new Bridge(), "MabambaApp");
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return !ours(r.getUrl()); } // true: go nowhere
            @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) { if (r.isForMainFrame()) sorry(); }
            @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { v.destroy(); if (v == web) { web = null; if (!isFinishing()) open(); } return true; }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> done, FileChooserParams p) {
                if (picking != null) picking.onReceiveValue(null);
                picking = done;
                try { startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"), OPEN); return true; }
                catch (Exception e) { picking = null; return false; }
            }
        });
        setContentView(web);
        web.requestFocus();
        web.loadUrl(HOME);
        hideBars();
    }

    private static boolean ours(Uri u) { return "https".equals(u.getScheme()) && HOST.equals(u.getHost()) && u.getPath() != null && u.getPath().startsWith(PATH); }

    private void sorry() {
        String page = "<meta name=viewport content='width=device-width'><style>body{margin:0;height:100vh;display:grid;place-content:center;justify-items:center;gap:20px;background:#10251b;color:#e8f1ea;font:22px/1.5 sans-serif;text-align:center;padding:0 8vw}a{background:#ffc933;color:#10251b;font-weight:700;padding:14px 34px;border-radius:12px;text-decoration:none}</style>"
            + "<div>Mabamba could not load.<br>The first time, it needs the internet. After that it also works without.</div><a autofocus href='" + HOME + "'>Try again</a>";
        web.loadDataWithBaseURL(HOME, page, "text/html", "utf-8", HOME);
    }

    /** What the page may ask of the tablet: save a file where the player chooses, and keep the screen on while playing. */
    private class Bridge {
        @JavascriptInterface public void save(String name, String type, String base64) {
            final byte[] data = Base64.decode(base64, Base64.DEFAULT);
            runOnUiThread(() -> {
                if (saving != null) { saved(false); return; }
                saving = data;
                try { startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(type).putExtra(Intent.EXTRA_TITLE, name), SAVE); }
                catch (Exception e) { saving = null; saved(false); }
            });
        }
        /** Tells the page that Back comes to it as a question, so it need not add to the history. */
        @JavascriptInterface public boolean tv() { return tv; }
        /** The controller or remote as it is now, see Pad.state. The page asks once a frame. */
        @JavascriptInterface public String pad() { return pad.state(); }
        @JavascriptInterface public String padName() { return pad.name(); }
        @JavascriptInterface public boolean asksBack() { return true; }
        @JavascriptInterface public void awake(boolean on) {
            runOnUiThread(() -> { if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); });
        }
    }

    private void saved(boolean ok) { if (web != null) web.evaluateJavascript("window.onMabambaSaved?.(" + ok + ")", null); }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        Uri at = result == RESULT_OK && data != null ? data.getData() : null;
        if (request == OPEN && picking != null) { picking.onReceiveValue(at == null ? null : new Uri[] { at }); picking = null; }
        if (request == SAVE && saving != null) {
            boolean ok = false;
            if (at != null) try (OutputStream o = getContentResolver().openOutputStream(at)) { o.write(saving); ok = true; } catch (Exception e) { ok = false; }
            saving = null;
            saved(ok);
        }
    }

    // Buttons and sticks go to the page as a state it can read, not as key presses: that is quicker, and works the same for every controller.
    @Override public boolean dispatchKeyEvent(KeyEvent e) { return pad.key(e) || super.dispatchKeyEvent(e); }
    @Override public boolean dispatchGenericMotionEvent(MotionEvent e) { return pad.motion(e) || super.dispatchGenericMotionEvent(e); }

    // The page answers Back itself while there is something to close: it lowers the camera or shuts the notebook.
    @SuppressWarnings("deprecation") @Override public void onBackPressed() { if (web == null) moveTaskToBack(true); else web.evaluateJavascript("!!(window.mabambaBack && mabambaBack())", shut -> { if (!"true".equals(shut)) moveTaskToBack(true); }); }

    @SuppressWarnings("deprecation") private void hideBars() {
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            WindowInsetsController c = getWindow().getDecorView().getWindowInsetsController();
            if (c != null) { c.hide(WindowInsets.Type.systemBars()); c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE); }
        } else getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
    }

    @Override public void onWindowFocusChanged(boolean has) { super.onWindowFocusChanged(has); if (has) hideBars(); else pad.reset(); }
    @Override protected void onPause() { pad.reset(); if (web != null) web.onPause(); super.onPause(); } // the page saves the trip and goes quiet
    @Override protected void onResume() { super.onResume(); if (web != null) web.onResume(); }
    @Override protected void onDestroy() { pad.close(); if (web != null) { web.destroy(); web = null; } super.onDestroy(); }
}
