package com.midia.app;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.text.SimpleDateFormat;
import java.util.Date;

/** Pantalla de la alarma. El sonido lo maneja AlarmService; aquí solo se elige qué hacer. */
public class AlarmActivity extends Activity {
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable poll = new Runnable() {
        @Override
        public void run() {
            if (!AlarmService.active) {
                finish();
                return;
            }
            handler.postDelayed(this, 500);
        }
    };
    private String title = "Recordatorio";
    private String text = "";

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        if (!AlarmService.active) {
            finish();
            return;
        }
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
        handler.postDelayed(poll, 500);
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
        root.addView(button("Listo", "#4f6bd8", () -> send(AlarmService.ACTION_STOP)));
        root.addView(button("Posponer 10 min", "#2b2e36", () -> send(AlarmService.ACTION_SNOOZE)));
        root.addView(button("Abrir la app", "#2b2e36", () -> {
            startActivity(new Intent(this, MainActivity.class));
            send(AlarmService.ACTION_STOP);
        }));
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

    private void send(String action) {
        Intent i = new Intent(this, AlarmService.class);
        i.setAction(action);
        i.putExtra(Reminders.EXTRA_TITLE, title);
        i.putExtra(Reminders.EXTRA_TEXT, text);
        startService(i);
        finish();
    }

    @Override
    protected void onDestroy() {
        handler.removeCallbacks(poll);
        super.onDestroy();
    }

    @Override
    public void onBackPressed() {
        // No se cierra con "atrás": hay que elegir una opción.
    }
}
