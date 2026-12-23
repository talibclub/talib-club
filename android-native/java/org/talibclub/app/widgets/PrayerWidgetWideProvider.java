package org.talibclub.app.widgets;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;

import org.talibclub.app.R;

/**
 * 4x2 Full Prayer Times Widget:
 * Hijri date + GPS location + Next prayer & countdown + Qibla bearing + Adhan toggle + 5 prayer times.
 */
public class PrayerWidgetWideProvider extends AppWidgetProvider {

    public static final String ACTION_TOGGLE_ADHAN = "org.talibclub.app.WIDGET_TOGGLE_ADHAN";
    public static final String ACTION_REFRESH_LOC = "org.talibclub.app.WIDGET_REFRESH_LOC";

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

    private static void updateWidget(Context ctx, AppWidgetManager mgr, int widgetId) {
        RemoteViews views = new RemoteViews(ctx.getPackageName(), R.layout.widget_prayer_wide);
        WidgetThemeHelper.Palette p = WidgetThemeHelper.resolve(ctx);
        WidgetThemeHelper.applyRootBackground(views, R.id.pw_root, p);

        double lat = WidgetPrefs.getLat(ctx);
        double lng = WidgetPrefs.getLng(ctx);
        String city = WidgetPrefs.getCity(ctx);
        String hijri = PrayerTimeCalculator.formatHijriDateTh(WidgetPrefs.getHijriOffset(ctx));
        int qibla = PrayerTimeCalculator.calculateQiblaBearing(lat, lng);
        PrayerTimeCalculator.DayTimes dt = PrayerTimeCalculator.calculateForToday(lat, lng);

        views.setTextViewText(R.id.pw_hijri, hijri);
        views.setTextColor(R.id.pw_hijri, p.accent);

        views.setTextViewText(R.id.pw_city, "📍 " + city);
        views.setTextColor(R.id.pw_city, p.textSecondary);

        String nextName = PrayerTimeCalculator.PRAYER_NAMES_TH[dt.nextIndex];
        String nextTime = PrayerTimeCalculator.formatMinutes(dt.minutes[dt.nextIndex]);
        views.setTextViewText(R.id.pw_next_title, nextName + " · " + nextTime);
        views.setTextColor(R.id.pw_next_title, p.textPrimary);

        views.setTextViewText(R.id.pw_countdown, PrayerTimeCalculator.formatCountdownTh(dt.minutesUntilNext));
        views.setTextColor(R.id.pw_countdown, p.accent);

        views.setTextViewText(R.id.pw_qibla, "🧭 กิบลัต " + qibla + "°");
        views.setTextColor(R.id.pw_qibla, p.textPrimary);

        boolean adhanOn = WidgetPrefs.isAdhanEnabled(ctx);
        views.setTextViewText(R.id.pw_adhan_btn, adhanOn ? "🔊 อะซาน" : "🔕 เงียบ");
        views.setTextColor(R.id.pw_adhan_btn, adhanOn ? p.accent : p.textSecondary);

        int[] timeIds = { R.id.pw_t0, R.id.pw_t1, R.id.pw_t2, R.id.pw_t3, R.id.pw_t4 };
        int[] labelIds = { R.id.pw_l0, R.id.pw_l1, R.id.pw_l2, R.id.pw_l3, R.id.pw_l4 };
        for (int i = 0; i < 5; i++) {
            boolean isNext = (i == dt.nextIndex);
            views.setTextViewText(labelIds[i], PrayerTimeCalculator.PRAYER_NAMES_TH[i]);
            views.setTextViewText(timeIds[i], PrayerTimeCalculator.formatMinutes(dt.minutes[i]));
            views.setTextColor(labelIds[i], isNext ? p.accent : p.textSecondary);
            views.setTextColor(timeIds[i], isNext ? p.accent : p.textPrimary);
        }

        // Click handlers
        views.setOnClickPendingIntent(R.id.pw_root, WidgetThemeHelper.openAppIntent(ctx, "/prayer", 7401));
        views.setOnClickPendingIntent(R.id.pw_qibla, WidgetThemeHelper.openAppIntent(ctx, "/prayer", 7402));
        views.setOnClickPendingIntent(R.id.pw_adhan_btn, WidgetThemeHelper.broadcastIntent(ctx, PrayerWidgetWideProvider.class, ACTION_TOGGLE_ADHAN, 7403));
        views.setOnClickPendingIntent(R.id.pw_theme_btn, WidgetThemeHelper.openConfigIntent(ctx, 7404));

        mgr.updateAppWidget(widgetId, views);
    }
}
