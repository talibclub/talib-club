package org.talibclub.app.widgets;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;

import org.talibclub.app.R;

import java.util.Calendar;
import java.util.List;

/**
 * 4x2 Morning & Evening Adhkar Widget backed by all 5 scholarly editions
 * (Hisn al-Muslim 24, al-Kalim al-Tayyib, Strict Sahih, Extended, Short)
 * generated directly from src/data/duas.js.
 */
public class AdhkarWidgetProvider extends AppWidgetProvider {

    public static final String ACTION_NEXT = "org.talibclub.app.ADHKAR_NEXT";
    public static final String ACTION_PREV = "org.talibclub.app.ADHKAR_PREV";
    public static final String ACTION_TAP = "org.talibclub.app.ADHKAR_TAP";
    public static final String ACTION_CYCLE_EDITION = "org.talibclub.app.ADHKAR_CYCLE_EDITION";

    private static boolean isMorningNow() {
        int hour = Calendar.getInstance().get(Calendar.HOUR_OF_DAY);
        return hour >= 4 && hour < 15;
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int id : appWidgetIds) {
            updateWidget(context, appWidgetManager, id);
        }
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        if (intent == null) return;
        String action = intent.getAction();
        String edition = WidgetPrefs.getAdhkarEdition(context);

        if (ACTION_CYCLE_EDITION.equals(action)) {
            WidgetPrefs.setAdhkarEdition(context, AdhkarDataStore.getNextEditionId(edition));
            updateAll(context);
            return;
        }

        List<AdhkarDataStore.AdhkarItem> items = AdhkarDataStore.getAdhkarList(context, isMorningNow(), edition);
        int total = items.size();
        int idx = Math.floorMod(WidgetPrefs.getAdhkarIndex(context), total);

        if (ACTION_NEXT.equals(action)) {
            WidgetPrefs.setAdhkarIndex(context, (idx + 1) % total);
            updateAll(context);
        } else if (ACTION_PREV.equals(action)) {
            WidgetPrefs.setAdhkarIndex(context, (idx - 1 + total) % total);
            updateAll(context);
        } else if (ACTION_TAP.equals(action)) {
            int target = items.get(idx).count;
            int count = WidgetPrefs.getAdhkarCount(context);
            if (count + 1 >= target) {
                WidgetPrefs.setAdhkarIndex(context, (idx + 1) % total);
            } else {
                WidgetPrefs.setAdhkarCount(context, count + 1);
            }
            updateAll(context);
        }
    }

    public static void updateAll(Context context) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(context);
        ComponentName cn = new ComponentName(context, AdhkarWidgetProvider.class);
        int[] ids = mgr.getAppWidgetIds(cn);
        for (int id : ids) {
            updateWidget(context, mgr, id);
        }
    }

    private static void updateWidget(Context ctx, AppWidgetManager mgr, int widgetId) {
        RemoteViews views = new RemoteViews(ctx.getPackageName(), R.layout.widget_adhkar);
        WidgetThemeHelper.Palette p = WidgetThemeHelper.resolve(ctx, widgetId);
        WidgetThemeHelper.applyRootBackground(views, R.id.aw_root, p);
        views.setInt(R.id.aw_body, "setBackgroundResource", p.innerCardRes);
        views.setInt(R.id.aw_period, "setBackgroundResource", p.pillBgRes);
        views.setInt(R.id.aw_prev_btn, "setBackgroundResource", p.pillBgRes);
        views.setInt(R.id.aw_next_btn, "setBackgroundResource", p.pillBgRes);
        views.setTextColor(R.id.aw_prev_btn, p.accent);
        views.setTextColor(R.id.aw_next_btn, p.accent);

        boolean morning = isMorningNow();
        String edition = WidgetPrefs.getAdhkarEdition(ctx);
        String editionLabel = AdhkarDataStore.getEditionLabel(ctx, edition);
        List<AdhkarDataStore.AdhkarItem> items = AdhkarDataStore.getAdhkarList(ctx, morning, edition);

        int total = items.size();
        int idx = Math.floorMod(WidgetPrefs.getAdhkarIndex(ctx), total);
        AdhkarDataStore.AdhkarItem item = items.get(idx);
        int count = WidgetPrefs.getAdhkarCount(ctx);

        views.setTextViewText(R.id.aw_period, (morning ? "เช้า · " : "เย็น · ") + editionLabel + " ▾");
        views.setTextColor(R.id.aw_period, p.accent);

        views.setTextViewText(R.id.aw_index, (idx + 1) + " / " + total);
        views.setTextColor(R.id.aw_index, p.textSecondary);

        views.setTextViewText(R.id.aw_ar, item.ar);
        views.setTextColor(R.id.aw_ar, p.textPrimary);
        // Auto-scale Arabic font so long adhkar (Ayat al-Kursi / 3 Qul) display completely!
        float arSizeSp = item.ar.length() > 260 ? 13.5f : (item.ar.length() > 140 ? 15.5f : 18.0f);
        views.setTextViewTextSize(R.id.aw_ar, android.util.TypedValue.COMPLEX_UNIT_SP, arSizeSp);

        views.setTextViewText(R.id.aw_th, item.th);
        views.setTextColor(R.id.aw_th, p.textSecondary);

        views.setTextViewText(R.id.aw_tap_btn, "แตะนับ " + count + " / " + item.count);

        views.setOnClickPendingIntent(R.id.aw_period, WidgetThemeHelper.broadcastIntent(ctx, AdhkarWidgetProvider.class, ACTION_CYCLE_EDITION, 7424));
        views.setOnClickPendingIntent(R.id.aw_index, WidgetThemeHelper.openConfigIntent(ctx, widgetId, 7425));
        views.setOnClickPendingIntent(R.id.aw_body, WidgetThemeHelper.openAppIntent(ctx, "/duas", 7420));
        views.setOnClickPendingIntent(R.id.aw_prev_btn, WidgetThemeHelper.broadcastIntent(ctx, AdhkarWidgetProvider.class, ACTION_PREV, 7421));
        views.setOnClickPendingIntent(R.id.aw_next_btn, WidgetThemeHelper.broadcastIntent(ctx, AdhkarWidgetProvider.class, ACTION_NEXT, 7422));
        views.setOnClickPendingIntent(R.id.aw_tap_btn, WidgetThemeHelper.broadcastIntent(ctx, AdhkarWidgetProvider.class, ACTION_TAP, 7423));

        mgr.updateAppWidget(widgetId, views);
    }
}
