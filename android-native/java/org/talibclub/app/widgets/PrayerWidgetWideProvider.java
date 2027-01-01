package org.talibclub.app.widgets;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.os.Build;
import android.os.SystemClock;
import android.widget.RemoteViews;

import java.util.Calendar;

import org.talibclub.app.R;

/**
 * 4x2 Celestial Horizon Prayer Times Widget:
 * Dynamic 5-prayer atmospheric sky backdrop (solar/lunar orbit + dunes),
 * Maghrib-accurate Hijri date, giant time, countdown pill, Qibla bearing, and glass 5-prayer dock.
 */
public class PrayerWidgetWideProvider extends AppWidgetProvider {

    public static final String ACTION_TOGGLE_ADHAN = "org.talibclub.app.WIDGET_TOGGLE_ADHAN";
    public static final String ACTION_REFRESH_LOC = "org.talibclub.app.WIDGET_REFRESH_LOC";

    public static final String[] PRAYER_NAMES_AR = {
        "الفَجْر", "الظُّهْر", "العَصْر", "المَغْرِب", "العِشَاء"
    };

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        WidgetPrefs.refreshFromLastKnownLocation(context);
        AdhanScheduler.scheduleNextPrayer(context);
        for (int id : appWidgetIds) {
            updateWidget(context, appWidgetManager, id);
        }
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        if (intent == null) return;
        String action = intent.getAction();
        if (ACTION_TOGGLE_ADHAN.equals(action)) {
            WidgetPrefs.setAdhanEnabled(context, !WidgetPrefs.isAdhanEnabled(context));
            AdhanScheduler.scheduleNextPrayer(context);
            updateAll(context);
            PrayerWidgetCompactProvider.updateAll(context);
        } else if (ACTION_REFRESH_LOC.equals(action)) {
            WidgetPrefs.refreshFromLastKnownLocation(context);
            AdhanScheduler.scheduleNextPrayer(context);
            updateAll(context);
            PrayerWidgetCompactProvider.updateAll(context);
        }
    }

    public static void updateAll(Context context) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(context);
        ComponentName cn = new ComponentName(context, PrayerWidgetWideProvider.class);
        int[] ids = mgr.getAppWidgetIds(cn);
        for (int id : ids) {
            updateWidget(context, mgr, id);
        }
    }

    /** Current active prayer phase (0=Fajr..4=Isha) for celestial sky tinting. */
    public static int currentPhaseIndex(PrayerTimeCalculator.DayTimes dt) {
        Calendar now = Calendar.getInstance();
        int curMin = now.get(Calendar.HOUR_OF_DAY) * 60 + now.get(Calendar.MINUTE);
        if (curMin >= dt.minutes[4] || curMin < dt.minutes[0]) return 4; // Isha / night
        if (curMin >= dt.minutes[3]) return 3; // Maghrib sunset
        if (curMin >= dt.minutes[2]) return 2; // Asr warm golden
        if (curMin >= dt.minutes[1]) return 1; // Dhuhr emerald day
        return 0; // Fajr dawn
    }

    private static void updateWidget(Context ctx, AppWidgetManager mgr, int widgetId) {
        RemoteViews views = new RemoteViews(ctx.getPackageName(), R.layout.widget_prayer_wide);

        double lat = WidgetPrefs.getLat(ctx);
        double lng = WidgetPrefs.getLng(ctx);
        String city = WidgetPrefs.getCity(ctx);
        String hijri = PrayerTimeCalculator.formatHijriDateTh(WidgetPrefs.getHijriOffset(ctx), lat, lng);
        PrayerTimeCalculator.DayTimes dt = PrayerTimeCalculator.calculateForToday(lat, lng);
        int phase = currentPhaseIndex(dt);

        views.setImageViewBitmap(
            R.id.pw_sky_bg,
            WidgetCanvasRenderer.renderCelestialBackdrop(880, 444, phase, 56f)
        );

        String shortHijri = hijri.replace(" ฮ.ศ.", "");
        views.setTextViewText(R.id.pw_hijri, shortHijri + " · " + city);

        String nextName = PrayerTimeCalculator.PRAYER_NAMES_TH[dt.nextIndex];
        String nextTime = PrayerTimeCalculator.formatMinutes(dt.minutes[dt.nextIndex]);
        views.setTextViewText(R.id.pw_next_label, "ละหมาดถัดไป · " + nextName);
        views.setTextViewText(R.id.pw_next_time, nextTime);
        views.setTextViewText(R.id.pw_ar_name, PRAYER_NAMES_AR[dt.nextIndex]);

        long millisUntilNext = computeMillisUntilNext(dt);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            views.setChronometerCountDown(R.id.pw_countdown, true);
        }
        views.setChronometer(R.id.pw_countdown, SystemClock.elapsedRealtime() + millisUntilNext, "อีก %s", true);

        boolean adhanOn = WidgetPrefs.isAdhanEnabled(ctx);
        views.setInt(R.id.pw_adhan_btn, "setColorFilter", adhanOn ? Color.WHITE : Color.argb(120, 255, 255, 255));

        int qiblaDeg = PrayerTimeCalculator.calculateQiblaBearing(lat, lng);
        views.setTextViewText(R.id.pw_qibla_txt, qiblaDeg + "°");

        int[] slotIds = { R.id.pw_slot0, R.id.pw_slot1, R.id.pw_slot2, R.id.pw_slot3, R.id.pw_slot4 };
        int[] timeIds = { R.id.pw_t0, R.id.pw_t1, R.id.pw_t2, R.id.pw_t3, R.id.pw_t4 };
        int[] labelIds = { R.id.pw_l0, R.id.pw_l1, R.id.pw_l2, R.id.pw_l3, R.id.pw_l4 };
        for (int i = 0; i < 5; i++) {
            boolean isNext = (i == dt.nextIndex);
            views.setInt(slotIds[i], "setBackgroundResource", isNext ? R.drawable.widget_glass_slot_active : android.R.color.transparent);
            views.setTextViewText(labelIds[i], PrayerTimeCalculator.PRAYER_NAMES_TH[i]);
            views.setTextViewText(timeIds[i], PrayerTimeCalculator.formatMinutes(dt.minutes[i]));
            views.setTextColor(labelIds[i], isNext ? Color.WHITE : Color.argb(175, 255, 255, 255));
            views.setTextColor(timeIds[i], isNext ? Color.WHITE : Color.argb(230, 255, 255, 255));
        }

        views.setOnClickPendingIntent(R.id.pw_root, WidgetThemeHelper.openQiblaIntent(ctx, 7401));
        views.setOnClickPendingIntent(R.id.pw_qibla_btn, WidgetThemeHelper.openQiblaIntent(ctx, 7402));
        views.setOnClickPendingIntent(R.id.pw_adhan_btn, WidgetThemeHelper.broadcastIntent(ctx, PrayerWidgetWideProvider.class, ACTION_TOGGLE_ADHAN, 7403));
        views.setOnClickPendingIntent(R.id.pw_theme_btn, WidgetThemeHelper.openConfigIntent(ctx, widgetId, 7404));

        mgr.updateAppWidget(widgetId, views);
    }

    static long computeMillisUntilNext(PrayerTimeCalculator.DayTimes dt) {
        Calendar now = Calendar.getInstance();
        int curSec = now.get(Calendar.HOUR_OF_DAY) * 3600 + now.get(Calendar.MINUTE) * 60 + now.get(Calendar.SECOND);
        int targetSec = dt.minutes[dt.nextIndex] * 60;
        int diffSec = targetSec - curSec;
        if (diffSec <= 0) diffSec += 24 * 3600;
        return diffSec * 1000L;
    }
}
