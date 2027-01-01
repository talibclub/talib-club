package org.talibclub.app.widgets;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.media.Ringtone;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;

import androidx.core.app.NotificationCompat;

import org.talibclub.app.R;

/**
 * Fires exact prayer & pre-prayer notifications with user-selectable alert modes:
 * - adhan_soft: Sheikh Mansoor Az-Zahrani (warm, gentle) — complete "Allahu Akbar, Allahu Akbar" (11.3s + smooth fade)
 * - adhan_mishary: Sheikh Mishary Alafasy — complete "Allahu Akbar, Allahu Akbar" (17.0s + smooth fade)
 * - notification: Default Android notification chime
 * - vibrate: Gentle vibration only
 * - silent: Banner notification only
 */
public class AdhanAlarmReceiver extends BroadcastReceiver {

    public static final String ACTION_PRAYER_ALERT = "org.talibclub.app.ACTION_PRAYER_ALERT";
    public static final String ACTION_PRE_PRAYER_ALERT = "org.talibclub.app.ACTION_PRE_PRAYER_ALERT";
    public static final String ACTION_STOP_ADHAN = "org.talibclub.app.ACTION_STOP_ADHAN";

    private static final String CHANNEL_ADHAN_V2 = "talib_prayer_adhan_v2";
    private static final String CHANNEL_ADHAN_SILENT = "talib_prayer_adhan_silent_v2";
    private static final String CHANNEL_PRE_REMINDER = "talib_prayer_pre_reminder_v2";
    private static final int NOTIF_ID = 7300;
    private static final int PRE_NOTIF_ID = 7301;

    // Exact phrase-end timestamps measured right inside the silent breath pause after "Allahu Akbar, Allahu Akbar"
    private static final long SOFT_FADE_START_MS = 10_600L;
    private static final long MISHARY_FADE_START_MS = 16_300L;
    private static final long FADE_DURATION_MS = 900L;
    private static final int FADE_STEPS = 9;

    private static MediaPlayer activePlayer;
    private static Ringtone activeRingtone;
    private static final Handler mainHandler = new Handler(Looper.getMainLooper());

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
            AdhkarWidgetProvider.updateAllStyles(context);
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
            AdhkarWidgetProvider.updateAllStyles(context);
        }
    }

    public static void triggerTestAlert(Context ctx) {
        AdhanAlarmReceiver r = new AdhanAlarmReceiver();
        r.showPrayerNotification(ctx, "มัฆริบ (ทดสอบเสียง)", "ตอนนี้");
    }

    public static synchronized void stopAdhanAudio() {
        mainHandler.removeCallbacksAndMessages(null);
        if (activePlayer != null) {
            try {
                if (activePlayer.isPlaying()) activePlayer.stop();
                activePlayer.release();
            } catch (Exception ignored) {}
            activePlayer = null;
        }
        if (activeRingtone != null) {
            try {
                if (activeRingtone.isPlaying()) activeRingtone.stop();
            } catch (Exception ignored) {}
            activeRingtone = null;
        }
    }

    private static synchronized void playConfiguredAlert(Context ctx) {
        stopAdhanAudio();
        String mode = WidgetPrefs.getAlertSoundMode(ctx);
        if (WidgetPrefs.SOUND_SILENT.equals(mode)) return;

        if (WidgetPrefs.SOUND_VIBRATE.equals(mode)) {
            triggerGentleVibration(ctx);
            return;
        }

        if (WidgetPrefs.SOUND_NOTIFICATION.equals(mode)) {
            try {
                Uri notifUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
                if (notifUri != null) {
                    Ringtone rt = RingtoneManager.getRingtone(ctx.getApplicationContext(), notifUri);
                    if (rt != null) {
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                            rt.setLooping(false);
                        }
                        rt.play();
                        activeRingtone = rt;
                    }
                }
            } catch (Exception ignored) {}
            return;
        }

        // Adhan modes: soft (Mansoor Az-Zahrani) or Mishary Alafasy with exact phrase-end fade-out
        boolean isMishary = WidgetPrefs.SOUND_ADHAN_MISHARY.equals(mode);
        int rawRes = isMishary ? R.raw.adhan : R.raw.adhan_soft;
        long fadeStartMs = isMishary ? MISHARY_FADE_START_MS : SOFT_FADE_START_MS;

        try {
            MediaPlayer mp = MediaPlayer.create(ctx.getApplicationContext(), rawRes);
            if (mp == null) return;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                mp.setAudioAttributes(
                    new AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_ALARM)
                        .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                        .build()
                );
            }
            mp.setVolume(1.0f, 1.0f);
            mp.setOnCompletionListener(player -> stopAdhanAudio());
            mp.start();
            activePlayer = mp;

            // Smooth studio fade-out right in the natural breath pause after "Allahu Akbar, Allahu Akbar"
            mainHandler.postDelayed(() -> startSmoothFadeOut(mp, 0), fadeStartMs);
        } catch (Exception ignored) {}
    }

    private static synchronized void startSmoothFadeOut(MediaPlayer mp, int step) {
        if (activePlayer != mp) return;
        if (step >= FADE_STEPS) {
            stopAdhanAudio();
            return;
        }
        float vol = Math.max(0f, 1.0f - ((step + 1f) / (float) FADE_STEPS));
        try {
            mp.setVolume(vol, vol);
        } catch (Exception ignored) {
            stopAdhanAudio();
            return;
        }
        long stepDelay = FADE_DURATION_MS / FADE_STEPS;
        mainHandler.postDelayed(() -> startSmoothFadeOut(mp, step + 1), stepDelay);
    }

    private static void triggerGentleVibration(Context ctx) {
        try {
            Vibrator vib = (Vibrator) ctx.getSystemService(Context.VIBRATOR_SERVICE);
            if (vib == null || !vib.hasVibrator()) return;
            long[] pattern = { 0, 180, 120, 180 };
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                vib.vibrate(VibrationEffect.createWaveform(pattern, -1));
            } else {
                vib.vibrate(pattern, -1);
            }
        } catch (Exception ignored) {}
    }

    private void showPrayerNotification(Context ctx, String prayerName, String timeStr) {
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        String mode = WidgetPrefs.getAlertSoundMode(ctx);
        boolean active = !WidgetPrefs.SOUND_SILENT.equals(mode);
        boolean isAdhan = WidgetPrefs.SOUND_ADHAN_SOFT.equals(mode) || WidgetPrefs.SOUND_ADHAN_MISHARY.equals(mode);
        String channelId = active ? CHANNEL_ADHAN_V2 : CHANNEL_ADHAN_SILENT;

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel ch = new NotificationChannel(
                channelId,
                active ? "แจ้งเตือนเวลาละหมาด (เสียงอะซาน/แจ้งเตือน)" : "แจ้งเตือนเวลาละหมาด (เงียบ)",
                active ? NotificationManager.IMPORTANCE_HIGH : NotificationManager.IMPORTANCE_DEFAULT
            );
            ch.setSound(null, null);
            ch.enableVibration(active);
            nm.createNotificationChannel(ch);
        }

        int piFlags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            piFlags |= PendingIntent.FLAG_IMMUTABLE;
        }

        Intent openIntent = new Intent(ctx, QiblaCompassActivity.class);
        openIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent contentIntent = PendingIntent.getActivity(ctx, 7200, openIntent, piFlags);

        Intent stopIntent = new Intent(ctx, AdhanAlarmReceiver.class);
        stopIntent.setAction(ACTION_STOP_ADHAN);
        PendingIntent stopPi = PendingIntent.getBroadcast(ctx, 7201, stopIntent, piFlags);

        String city = WidgetPrefs.getCity(ctx);
        String hijri = PrayerTimeCalculator.formatHijriDateTh(
            WidgetPrefs.getHijriOffset(ctx),
            WidgetPrefs.getLat(ctx),
            WidgetPrefs.getLng(ctx)
        );
        String title = "ถึงเวลาละหมาด" + prayerName + (timeStr.isEmpty() ? "" : " (" + timeStr + ")");
        String body = city + " · " + hijri + " — หัยยะอะลัศเศาะลาฮ์";

        NotificationCompat.Builder builder = new NotificationCompat.Builder(ctx, channelId)
            .setSmallIcon(ctx.getApplicationInfo().icon)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
            .setAutoCancel(true)
            .setDeleteIntent(stopPi)
            .setPriority(active ? NotificationCompat.PRIORITY_HIGH : NotificationCompat.PRIORITY_DEFAULT)
            .setContentIntent(contentIntent);

        if (isAdhan) {
            builder.addAction(0, "หยุดเสียงอะซาน", stopPi);
        }

        nm.notify(NOTIF_ID, builder.build());

        if (active) {
            playConfiguredAlert(ctx);
        }
    }

    private void showPrePrayerNotification(Context ctx, String prayerName, String timeStr, int preMins) {
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        String mode = WidgetPrefs.getAlertSoundMode(ctx);
        boolean active = !WidgetPrefs.SOUND_SILENT.equals(mode);
        boolean isAdhan = WidgetPrefs.SOUND_ADHAN_SOFT.equals(mode) || WidgetPrefs.SOUND_ADHAN_MISHARY.equals(mode);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel ch = new NotificationChannel(
                CHANNEL_PRE_REMINDER,
                "แจ้งเตือนล่วงหน้าก่อนละหมาด",
                NotificationManager.IMPORTANCE_HIGH
            );
            ch.setSound(null, null);
            ch.enableVibration(active);
            nm.createNotificationChannel(ch);
        }

        int piFlags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            piFlags |= PendingIntent.FLAG_IMMUTABLE;
        }
        Intent openIntent = new Intent(ctx, QiblaCompassActivity.class);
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

        if (isAdhan) {
            builder.addAction(0, "หยุดเสียงอะซาน", stopPi);
        }

        nm.notify(PRE_NOTIF_ID, builder.build());

        if (active) {
            playConfiguredAlert(ctx);
        }
    }
}
