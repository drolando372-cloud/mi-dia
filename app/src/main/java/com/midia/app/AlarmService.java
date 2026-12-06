package com.midia.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.VibrationEffect;
import android.os.Vibrator;

/**
 * Servicio en primer plano: reproduce el tono, vibra y muestra una notificación con pantalla completa.
 * No depende de que Android deje abrir una pantalla desde segundo plano.
 */
public class AlarmService extends Service {
    static final String ACTION_STOP = "com.midia.app.STOP";
    static final String ACTION_SNOOZE = "com.midia.app.SNOOZE";
    static volatile boolean active;

    private static final String CHANNEL = "alarmas";
    private static final int NOTIF_ID = 77;
    private static final long MAX_MS = 3 * 60 * 1000L;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable timeout = new Runnable() {
        @Override
        public void run() {
            shutdown();
        }
    };
    private MediaPlayer player;
    private Vibrator vibrator;

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent == null ? null : intent.getAction();
        String title = intent == null ? null : intent.getStringExtra(Reminders.EXTRA_TITLE);
        String text = intent == null ? null : intent.getStringExtra(Reminders.EXTRA_TEXT);
        if (title == null) title = "Recordatorio";
        if (text == null) text = "";

        if (ACTION_STOP.equals(action)) {
            shutdown();
            return START_NOT_STICKY;
        }
        if (ACTION_SNOOZE.equals(action)) {
            Reminders.arm(this, Reminders.SNOOZE_SLOT, System.currentTimeMillis() + 10 * 60 * 1000L, title, text, true);
            shutdown();
            return START_NOT_STICKY;
        }

        // Alarma nueva (si ya había una sonando, se reemplaza)
        stopMedia();
        active = true;
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        NotificationChannel ch = new NotificationChannel(CHANNEL, "Alarmas", NotificationManager.IMPORTANCE_HIGH);
        ch.setSound(null, null);
        nm.createNotificationChannel(ch);

        Intent screen = new Intent(this, AlarmActivity.class);
        screen.putExtra(Reminders.EXTRA_TITLE, title);
        screen.putExtra(Reminders.EXTRA_TEXT, text);
        screen.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        int imm = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        PendingIntent screenPi = PendingIntent.getActivity(this, 1, screen, imm);
        Intent stop = new Intent(this, AlarmService.class);
        stop.setAction(ACTION_STOP);
        Intent snooze = new Intent(this, AlarmService.class);
        snooze.setAction(ACTION_SNOOZE);
        snooze.putExtra(Reminders.EXTRA_TITLE, title);
        snooze.putExtra(Reminders.EXTRA_TEXT, text);

        Notification n = new Notification.Builder(this, CHANNEL)
                .setSmallIcon(R.drawable.ic_stat)
                .setContentTitle(title)
                .setContentText(text.isEmpty() ? "Toca para abrir" : text)
                .setCategory(Notification.CATEGORY_ALARM)
                .setOngoing(true)
                .setContentIntent(screenPi)
                .setFullScreenIntent(screenPi, true)
                .addAction(0, "Listo", PendingIntent.getService(this, 2, stop, imm))
                .addAction(0, "Posponer 10 min", PendingIntent.getService(this, 3, snooze, imm))
                .build();
        if (Build.VERSION.SDK_INT >= 29) {
            startForeground(NOTIF_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        } else {
            startForeground(NOTIF_ID, n);
        }

        startSound();
        startVibration();
        try {
            startActivity(screen);
        } catch (Exception e) {
            android.util.Log.w("MiDia", "Pantalla no abierta; queda la notificación", e);
        }
        handler.removeCallbacks(timeout);
        handler.postDelayed(timeout, MAX_MS);
        return START_NOT_STICKY;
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
            player.setWakeMode(this, PowerManager.PARTIAL_WAKE_LOCK);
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

    private void stopMedia() {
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

    private void shutdown() {
        active = false;
        handler.removeCallbacks(timeout);
        stopMedia();
        stopForeground(true);
        stopSelf();
    }

    @Override
    public void onDestroy() {
        active = false;
        stopMedia();
        super.onDestroy();
    }
}
