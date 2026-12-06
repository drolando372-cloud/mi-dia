package com.midia.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Recibe el disparo de AlarmManager: las alarmas arrancan AlarmService, lo demás es una notificación. */
public class AlarmReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent intent) {
        String title = intent.getStringExtra(Reminders.EXTRA_TITLE);
        String text = intent.getStringExtra(Reminders.EXTRA_TEXT);
        if (intent.getBooleanExtra(Reminders.EXTRA_ALARM, false)) {
            Intent s = new Intent(c, AlarmService.class);
            s.putExtra(Reminders.EXTRA_TITLE, title);
            s.putExtra(Reminders.EXTRA_TEXT, text);
            c.startForegroundService(s);
            return;
        }
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        nm.createNotificationChannel(new NotificationChannel("avisos", "Avisos", NotificationManager.IMPORTANCE_HIGH));
        PendingIntent open = PendingIntent.getActivity(c, 0, new Intent(c, MainActivity.class),
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification n = new Notification.Builder(c, "avisos")
                .setSmallIcon(R.drawable.ic_stat)
                .setContentTitle(title)
                .setContentText(text)
                .setContentIntent(open)
                .setAutoCancel(true)
                .build();
        nm.notify((int) (System.currentTimeMillis() & 0x7fffffff), n);
    }
}
