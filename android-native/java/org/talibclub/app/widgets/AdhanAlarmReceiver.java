package org.talibclub.app.widgets;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;

import androidx.core.app.NotificationCompat;

import org.talibclub.app.R;

/**
 * Fires exact prayer time notifications with REAL bundled Adhan MP3 (res/raw/adhan.mp3),
 * provides a 1-tap "หยุดเสียงอะซาน" action button, and re-schedules the next prayer alarm.
 */
public class AdhanAlarmReceiver extends BroadcastReceiver {

    public static final String ACTION_PRAYER_ALERT = "org.talibclub.app.ACTION_PRAYER_ALERT";
    public static final String ACTION_PRE_PRAYER_ALERT = "org.talibclub.app.ACTION_PRE_PRAYER_ALERT";
    public static final String ACTION_STOP_ADHAN = "org.talibclub.app.ACTION_STOP_ADHAN";

    // Bumped channel ID so Android picks up the real Adhan channel cleanly (never plays default alarm sound)
    private static final String CHANNEL_ADHAN_V2 = "talib_prayer_adhan_v2";
    private static final String CHANNEL_ADHAN_SILENT = "talib_prayer_adhan_silent_v2";
    private static final String CHANNEL_PRE_REMINDER = "talib_prayer_pre_reminder_v2";
    private static final int NOTIF_ID = 7300;
    private static final int PRE_NOTIF_ID = 7301;

    private static MediaPlayer activePlayer;
    private static Runnable stopRunnable;
    private static final Handler mainHandler = new Handler(Looper.getMainLooper());
    private static final long ADHAN_OPENING_MS = 14_000L; // Opening "Allahu Akbar" takbir only

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();

        if (ACTION_STOP_ADHAN.equals(action)) {
            stopAdhanAudio();
            NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) nm.cancel(NOTIF_ID);
            return;
        }

        if (Intent.ACTION_BOOT_COMPLETED.equals(action) || Intent.ACTION_TIME_CHANGED.equals(action)) {
            WidgetPrefs.refreshFromLastKnownLocation(context);
            AdhanScheduler.scheduleNextPrayer(context);
            PrayerWidgetWideProvider.updateAll(context);
            PrayerWidgetCompactProvider.updateAll(context);
            return;
        }

        if (ACTION_PRE_PRAYER_ALERT.equals(action)) {
            int idx = intent.getIntExtra("prayer_index", 0);
            String timeStr = intent.getStringExtra("prayer_time");
            int preMins = intent.getIntExtra("pre_minutes", 10);
            String prayerName = (idx >= 0 && idx < PrayerTimeCalculator.PRAYER_NAMES_TH.length)
                ? PrayerTimeCalculator.PRAYER_NAMES_TH[idx]
                : "ละหมาด";
            showPrePrayerNotification(context, prayerName, timeStr != null ? timeStr : "", preMins);
            return;
        }

        if (ACTION_PRAYER_ALERT.equals(action)) {
            int idx = intent.getIntExtra("prayer_index", 0);
            String timeStr = intent.getStringExtra("prayer_time");
            String prayerName = (idx >= 0 && idx < PrayerTimeCalculator.PRAYER_NAMES_TH.length)
                ? PrayerTimeCalculator.PRAYER_NAMES_TH[idx]
                : "ละหมาด";

            showPrayerNotification(context, prayerName, timeStr != null ? timeStr : "");
            AdhanScheduler.scheduleNextPrayer(context);
            PrayerWidgetWideProvider.updateAll(context);
            PrayerWidgetCompactProvider.updateAll(context);
        }
    }

    public static void triggerTestAlert(Context ctx) {
        AdhanAlarmReceiver r = new AdhanAlarmReceiver();
        r.showPrayerNotification(ctx, "มัฆริบ (ทดสอบอะซาน)", "ตอนนี้");
    }

    public static synchronized void stopAdhanAudio() {
        if (stopRunnable != null) {
            mainHandler.removeCallbacks(stopRunnable);
            stopRunnable = null;
        }
        if (activePlayer != null) {
            try {
                if (activePlayer.isPlaying()) activePlayer.stop();
                activePlayer.release();
            } catch (Exception ignored) {}
            activePlayer = null;
        }
    }

    private static synchronized void playAdhanAudio(Context ctx) {
        stopAdhanAudio();
        try {
            MediaPlayer mp = MediaPlayer.create(ctx.getApplicationContext(), R.raw.adhan);
            if (mp == null) return;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                mp.setAudioAttributes(
                    new AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_ALARM)
                        .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                        .build()
                );
            }
            mp.setOnCompletionListener(player -> stopAdhanAudio());
            mp.start();
            activePlayer = mp;
            stopRunnable = AdhanAlarmReceiver::stopAdhanAudio;
            mainHandler.postDelayed(stopRunnable, ADHAN_OPENING_MS);
        } catch (Exception ignored) {}
    }

    private void showPrayerNotification(Context ctx, String prayerName, String timeStr) {
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        boolean soundOn = WidgetPrefs.isAdhanEnabled(ctx);
        String channelId = soundOn ? CHANNEL_ADHAN_V2 : CHANNEL_ADHAN_SILENT;

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            // Keep channel sound silent because MediaPlayer plays the full real Adhan MP3 cleanly
            // without overlapping the phone's default alarm beep!
            NotificationChannel ch = new NotificationChannel(
                channelId,
                soundOn ? "แจ้งเตือนเวลาละหมาด (เสียงอะซาน)" : "แจ้งเตือนเวลาละหมาด (เงียบ)",
                soundOn ? NotificationManager.IMPORTANCE_HIGH : NotificationManager.IMPORTANCE_DEFAULT
            );
            ch.setSound(null, null);
            ch.enableVibration(soundOn);
            nm.createNotificationChannel(ch);
        }

        int piFlags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            piFlags |= PendingIntent.FLAG_IMMUTABLE;
        }

        Intent openIntent = new Intent(Intent.ACTION_VIEW, Uri.parse("https://talibclub.org/duas"));
        openIntent.setPackage(ctx.getPackageName());
        openIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent contentIntent = PendingIntent.getActivity(ctx, 7200, openIntent, piFlags);

        Intent stopIntent = new Intent(ctx, AdhanAlarmReceiver.class);
        stopIntent.setAction(ACTION_STOP_ADHAN);
        PendingIntent stopPi = PendingIntent.getBroadcast(ctx, 7201, stopIntent, piFlags);

        String city = WidgetPrefs.getCity(ctx);
        String hijri = PrayerTimeCalculator.formatHijriDateTh(WidgetPrefs.getHijriOffset(ctx));
        String title = "ถึงเวลาละหมาด" + prayerName + (timeStr.isEmpty() ? "" : " (" + timeStr + ")");
        String body = city + " · " + hijri + " — หัยยะอะลัศเศาะลาฮ์";

        NotificationCompat.Builder builder = new NotificationCompat.Builder(ctx, channelId)
            .setSmallIcon(ctx.getApplicationInfo().icon)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
            .setAutoCancel(true)
            .setDeleteIntent(stopPi)
            .setPriority(soundOn ? NotificationCompat.PRIORITY_HIGH : NotificationCompat.PRIORITY_DEFAULT)
            .setContentIntent(contentIntent);

        if (soundOn) {
            builder.addAction(0, "หยุดเสียงอะซาน", stopPi);
        }

        nm.notify(NOTIF_ID, builder.build());

        if (soundOn) {
            playAdhanAudio(ctx);
        }
    }

    private void showPrePrayerNotification(Context ctx, String prayerName, String timeStr, int preMins) {
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        boolean soundOn = WidgetPrefs.isAdhanEnabled(ctx);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            // Keep channel sound silent so the phone's default chime never overlaps the real Adhan MP3
            NotificationChannel ch = new NotificationChannel(
                CHANNEL_PRE_REMINDER,
                "แจ้งเตือนล่วงหน้าก่อนละหมาด (เสียงอะซาน)",
                NotificationManager.IMPORTANCE_HIGH
            );
            ch.setSound(null, null);
            ch.enableVibration(soundOn);
            nm.createNotificationChannel(ch);
        }

        int piFlags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            piFlags |= PendingIntent.FLAG_IMMUTABLE;
        }
        Intent openIntent = new Intent(Intent.ACTION_VIEW, Uri.parse("https://talibclub.org/prayer"));
        openIntent.setPackage(ctx.getPackageName());
        openIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent contentIntent = PendingIntent.getActivity(ctx, 7205, openIntent, piFlags);

        Intent stopIntent = new Intent(ctx, AdhanAlarmReceiver.class);
        stopIntent.setAction(ACTION_STOP_ADHAN);
        PendingIntent stopPi = PendingIntent.getBroadcast(ctx, 7206, stopIntent, piFlags);

        String title = "อีก " + preMins + " นาที จะเข้าเวลาละหมาด" + prayerName + (timeStr.isEmpty() ? "" : " (" + timeStr + ")");
        String body = WidgetPrefs.getCity(ctx) + " · เตรียมตัวอาบน้ำละหมาดกันครับ";

        NotificationCompat.Builder builder = new NotificationCompat.Builder(ctx, CHANNEL_PRE_REMINDER)
            .setSmallIcon(ctx.getApplicationInfo().icon)
            .setContentTitle(title)
            .setContentText(body)
            .setAutoCancel(true)
            .setDeleteIntent(stopPi)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setContentIntent(contentIntent);

        if (soundOn) {
            builder.addAction(0, "หยุดเสียงอะซาน", stopPi);
        }

        nm.notify(PRE_NOTIF_ID, builder.build());

        if (soundOn) {
            playAdhanAudio(ctx);
        }
    }
}
