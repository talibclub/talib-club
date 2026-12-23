package org.talibclub.app.widgets;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.widget.RemoteViews;

import org.talibclub.app.R;

/**
 * 2x2 Minimalist Square Prayer & Qibla Widget for clean aesthetic home screens.
 */
public class PrayerWidgetCompactProvider extends AppWidgetProvider {

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        WidgetPrefs.refreshFromLastKnownLocation(context);
        AdhanScheduler.scheduleNextPrayer(context);
        for (int id : appWidgetIds) {
            updateWidget(context, appWidgetManager, id);
        }
    }

    public static void updateAll(Context context) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(context);
        ComponentName cn = new ComponentName(context, PrayerWidgetCompactProvider.class);
        int[] ids = mgr.getAppWidgetIds(cn);
        for (int id : ids) {
            updateWidget(context, mgr, id);
        }
    }

    private static void updateWidget(Context ctx, AppWidgetManager mgr, int widgetId) {
        RemoteViews views = new RemoteViews(ctx.getPackageName(), R.layout.widget_prayer_compact);
        WidgetThemeHelper.Palette p = WidgetThemeHelper.resolve(ctx);
        WidgetThemeHelper.applyRootBackground(views, R.id.pc_root, p);
        views.setInt(R.id.pc_hijri, "setBackgroundResource", p.pillBgRes);

        double lat = WidgetPrefs.getLat(ctx);
        double lng = WidgetPrefs.getLng(ctx);
        String hijri = PrayerTimeCalculator.formatHijriDateTh(WidgetPrefs.getHijriOffset(ctx));
        int qibla = PrayerTimeCalculator.calculateQiblaBearing(lat, lng);
        PrayerTimeCalculator.DayTimes dt = PrayerTimeCalculator.calculateForToday(lat, lng);

        views.setTextViewText(R.id.pc_hijri, hijri);
        views.setTextColor(R.id.pc_hijri, p.accent);

        views.setTextViewText(R.id.pc_name, "ละหมาด" + PrayerTimeCalculator.PRAYER_NAMES_TH[dt.nextIndex]);
        views.setTextColor(R.id.pc_name, p.textSecondary);

        views.setTextViewText(R.id.pc_time, PrayerTimeCalculator.formatMinutes(dt.minutes[dt.nextIndex]));
        views.setTextColor(R.id.pc_time, p.textPrimary);

        views.setTextViewText(R.id.pc_countdown, PrayerTimeCalculator.formatCountdownTh(dt.minutesUntilNext));
        views.setTextColor(R.id.pc_countdown, p.accent);

        views.setTextViewText(R.id.pc_qibla, "กิบลัต " + qibla + "°");
        views.setTextColor(R.id.pc_qibla, p.textSecondary);

        views.setOnClickPendingIntent(R.id.pc_root, WidgetThemeHelper.openAppIntent(ctx, "/prayer", 7410));
        mgr.updateAppWidget(widgetId, views);
    }
}
