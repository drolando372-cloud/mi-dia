package com.midia.app;

import android.Manifest;
import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.PowerManager;
import android.provider.Settings;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebView;
import android.webkit.WebViewClient;

public class MainActivity extends Activity {
    private static final int REQ_TONE = 42;
    private WebView web;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.setWebViewClient(new WebViewClient());
        web.setWebChromeClient(new WebChromeClient());
        web.addJavascriptInterface(new Bridge(), "Android");
        setContentView(web);
        web.loadUrl("file:///android_asset/index.html");
        if (Build.VERSION.SDK_INT >= 33
                && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 1);
        }
    }

    @Override
    public void onBackPressed() {
        web.evaluateJavascript("window.onBack && window.onBack()", handled -> {
            if (!"true".equals(handled)) finish();
        });
    }

    void pickTone() {
        Intent i = new Intent(RingtoneManager.ACTION_RINGTONE_PICKER);
        i.putExtra(RingtoneManager.EXTRA_RINGTONE_TYPE, RingtoneManager.TYPE_ALARM);
        i.putExtra(RingtoneManager.EXTRA_RINGTONE_SHOW_DEFAULT, true);
        i.putExtra(RingtoneManager.EXTRA_RINGTONE_SHOW_SILENT, false);
        i.putExtra(RingtoneManager.EXTRA_RINGTONE_EXISTING_URI, Reminders.tone(this));
        startActivityForResult(i, REQ_TONE);
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        if (req != REQ_TONE || res != RESULT_OK || data == null) return;
        Uri picked = data.getParcelableExtra(RingtoneManager.EXTRA_RINGTONE_PICKED_URI);
        Reminders.saveTone(this, picked);
        web.evaluateJavascript("window.setTone && setTone("
                + org.json.JSONObject.quote(Reminders.toneName(this)) + ")", null);
    }

    private class Bridge {
        @JavascriptInterface
        public void schedule(String json) {
            Reminders.replace(getApplicationContext(), json);
        }

        @JavascriptInterface
        public void share(String text) {
            Intent send = new Intent(Intent.ACTION_SEND);
            send.setType("text/plain");
            send.putExtra(Intent.EXTRA_TEXT, text);
            startActivity(Intent.createChooser(send, "Guardar copia"));
        }

        @JavascriptInterface
        public void askNotifications() {
            Intent open = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
            open.putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName());
            startActivity(open);
        }

        @JavascriptInterface
        public void pickTone() {
            runOnUiThread(() -> MainActivity.this.pickTone());
        }

        @JavascriptInterface
        public void testAlarm() {
            Reminders.arm(getApplicationContext(), Reminders.TEST_SLOT,
                    System.currentTimeMillis() + 5000L, "Prueba de alarma", "Así suena tu alarma", true);
        }

        @JavascriptInterface
        public boolean needsBattery() {
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            return pm != null && !pm.isIgnoringBatteryOptimizations(getPackageName());
        }

        @JavascriptInterface
        public void battery() {
            runOnUiThread(() -> startActivity(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,
                    Uri.parse("package:" + getPackageName()))));
        }

        @JavascriptInterface
        public String toneName() {
            return Reminders.toneName(MainActivity.this);
        }
    }
}
