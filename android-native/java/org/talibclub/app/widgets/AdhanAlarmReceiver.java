package org.talibclub.app.widgets;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.Ringtone;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;

import androidx.core.app.NotificationCompat;

/**
 * Fires prayer time notifications (with sound ON or silent based on user toggle)
 * and re-schedules the next prayer alarm & refreshes home screen widgets.
 */
public class AdhanAlarmReceiver extends BroadcastReceiver {

    public static final String ACTION_PRAYER_ALERT = "org.talibclub.app.ACTION_PRAYER_ALERT";
    private static final String CHANNEL_ADHAN_SOUND = "talib_prayer_adhan_sound";
    private static final String CHANNEL_ADHAN_SILENT = "talib_prayer_adhan_silent";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();

        if (Intent.ACTION_BOOT_COMPLETED.equals(action) || Intent.ACTION_TIME_CHANGED.equals(action)) {
            WidgetPrefs.refreshFromLastKnownLocation(context);
            AdhanScheduler.scheduleNextPrayer(context);
            PrayerWidgetWideProvider.updateAll(context);
            PrayerWidgetCompactProvider.updateAll(context);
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
        r.showPrayerNotification(ctx, "ละหมาด (ทดสอบ)", "ตอนนี้");
    }

    private void showPrayerNotification(Context ctx, String prayerName, String timeStr) {
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        boolean soundOn = WidgetPrefs.isAdhanEnabled(ctx);
        String channelId = soundOn ? CHANNEL_ADHAN_SOUND : CHANNEL_ADHAN_SILENT;

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            if (soundOn) {
                NotificationChannel ch = new NotificationChannel(
                    CHANNEL_ADHAN_SOUND,
                    "แจ้งเตือนเวลาละหมาด (มีเสียง)",
                    NotificationManager.IMPORTANCE_HIGH
                );
                ch.setDescription("แจ้งเตือนเมื่อเข้าเวลาละหมาดพร้อมเสียงเตือน");
                Uri soundUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
                if (soundUri == null) {
                    soundUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
                }
                AudioAttributes attrs = new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_ALARM)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build();
                ch.setSound(soundUri, attrs);
                ch.enableVibration(true);
                nm.createNotificationChannel(ch);
            } else {
                NotificationChannel ch = new NotificationChannel(
                    CHANNEL_ADHAN_SILENT,
                    "แจ้งเตือนเวลาละหมาด (เงียบ)",
                    NotificationManager.IMPORTANCE_DEFAULT
                );
                ch.setSound(null, null);
                ch.enableVibration(false);
                nm.createNotificationChannel(ch);
            }
        }

        Intent openIntent = new Intent(Intent.ACTION_VIEW, Uri.parse("https://talibclub.org/duas"));
        openIntent.setPackage(ctx.getPackageName());
        openIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int piFlags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            piFlags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent contentIntent = PendingIntent.getActivity(ctx, 7200, openIntent, piFlags);

        String city = WidgetPrefs.getCity(ctx);
        String hijri = PrayerTimeCalculator.formatHijriDateTh(WidgetPrefs.getHijriOffset(ctx));
        String title = "ถึงเวลาละหมาด" + prayerName + (timeStr.isEmpty() ? "" : " (" + timeStr + ")");
        String body = city + " · " + hijri + " — หัยยะอะลัศเศาะลาฮ์ แตะเพื่อเปิดอัซการ์";

        NotificationCompat.Builder builder = new NotificationCompat.Builder(ctx, channelId)
            .setSmallIcon(ctx.getApplicationInfo().icon)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
            .setAutoCancel(true)
            .setPriority(soundOn ? NotificationCompat.PRIORITY_HIGH : NotificationCompat.PRIORITY_DEFAULT)
            .setContentIntent(contentIntent);

        nm.notify(7300, builder.build());

        // Play audible alert directly when sound is enabled so it is heard reliably across OEM ROMs
        if (soundOn) {
            try {
                Uri uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
                if (uri == null) uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
                final Ringtone ringtone = RingtoneManager.getRingtone(ctx.getApplicationContext(), uri);
                if (ringtone != null) {
                    ringtone.play();
                    new Handler(Looper.getMainLooper()).postDelayed(() -> {
                        try {
                            if (ringtone.isPlaying()) ringtone.stop();
                        } catch (Exception ignored) {}
                    }, 6000);
                }
            } catch (Exception ignored) {}
        }
    }
}
