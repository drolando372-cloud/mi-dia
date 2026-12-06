package com.midia.app;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.text.SimpleDateFormat;
import java.util.Date;

/** Pantalla completa que suena y vibra hasta que el usuario elija una opción (o pasen 3 minutos). */
public class AlarmActivity extends Activity {
    private static final long MAX_MS = 3 * 60 * 1000L;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable timeout = new Runnable() {
        @Override
        public void run() {
            finish();
        }
    };
    private MediaPlayer player;
    private Vibrator vibrator;
    private String title = "Recordatorio";
    private String text = "";

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        if (Build.VERSION.SDK_INT >= 27) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
        }
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        Intent in = getIntent();
        if (in != null) {
            if (in.getStringExtra(Reminders.EXTRA_TITLE) != null) title = in.getStringExtra(Reminders.EXTRA_TITLE);
            if (in.getStringExtra(Reminders.EXTRA_TEXT) != null) text = in.getStringExtra(Reminders.EXTRA_TEXT);
        }
        setContentView(buildUi());
        startSound();
        startVibration();
        handler.postDelayed(timeout, MAX_MS);
    }

    private View buildUi() {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        root.setBackgroundColor(Color.parseColor("#15171b"));
        root.setPadding(64, 96, 64, 96);
        root.addView(label(new SimpleDateFormat("HH:mm").format(new Date()), 72f, "#ffffff"));
        root.addView(label(title, 30f, "#ffffff"));
        root.addView(label(text, 18f, "#979ba5"));
        root.addView(button("Listo", "#4f6bd8", () -> dismiss()));
        root.addView(button("Posponer 10 min", "#2b2e36", () -> snooze()));
        root.addView(button("Abrir la app", "#2b2e36", () -> openApp()));
        return root;
    }

    private TextView label(String s, float size, String color) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(size);
        t.setTextColor(Color.parseColor(color));
        t.setGravity(Gravity.CENTER);
        return t;
    }

    private Button button(String s, String color, Runnable action) {
        Button b = new Button(this);
        b.setText(s);
        b.setBackgroundColor(Color.parseColor(color));
        b.setTextColor(Color.WHITE);
        b.setOnClickListener(v -> action.run());
        return b;
    }

    private void dismiss() {
        stopAll();
        finish();
    }

    private void snooze() {
        Reminders.arm(this, Reminders.SNOOZE_SLOT, System.currentTimeMillis() + 10 * 60 * 1000L, title, text, true);
        dismiss();
    }

    private void openApp() {
        startActivity(new Intent(this, MainActivity.class));
        dismiss();
    }

    private void startSound() {
        Uri uri = Reminders.tone(this);
        if (uri == null) uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
        try {
            player = new MediaPlayer();
            player.setAudioAttributes(new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_ALARM)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build());
            player.setDataSource(this, uri);
            player.setLooping(true);
            player.prepare();
            player.start();
        } catch (Exception e) {
            android.util.Log.e("MiDia", "No pude reproducir el tono", e);
        }
    }

    private void startVibration() {
        vibrator = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
        if (vibrator == null) return;
        long[] pattern = {0, 800, 400};
        if (Build.VERSION.SDK_INT >= 26) vibrator.vibrate(VibrationEffect.createWaveform(pattern, 0));
        else vibrator.vibrate(pattern, 0);
    }

    private void stopAll() {
        handler.removeCallbacks(timeout);
        if (player != null) {
            try {
                player.stop();
            } catch (IllegalStateException ignored) {
            }
            player.release();
            player = null;
        }
        if (vibrator != null) vibrator.cancel();
    }

    @Override
    protected void onDestroy() {
        stopAll();
        super.onDestroy();
    }

    @Override
    public void onBackPressed() {
        // No se cierra con "atrás": hay que elegir una opción.
    }
}
