package org.talibclub.app.widgets;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.widget.RemoteViews;

import org.talibclub.app.R;

/**
 * 2x2 Adaptive Segmented Arc Habit / Qada Fasting / Quran Juz Counter Widget.
 */
public class HabitCounterWidgetProvider extends AppWidgetProvider {

    public static final String ACTION_HABIT_INC = "org.talibclub.app.HABIT_INC";
    public static final String ACTION_HABIT_DEC = "org.talibclub.app.HABIT_DEC";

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
        if (ACTION_HABIT_INC.equals(action)) {
            WidgetPrefs.setHabitCount(context, WidgetPrefs.getHabitCount(context) + 1);
            updateAll(context);
        } else if (ACTION_HABIT_DEC.equals(action)) {
            WidgetPrefs.setHabitCount(context, Math.max(0, WidgetPrefs.getHabitCount(context) - 1));
            updateAll(context);
        }
    }

    public static void updateAll(Context context) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(context);
        ComponentName cn = new ComponentName(context, HabitCounterWidgetProvider.class);
        int[] ids = mgr.getAppWidgetIds(cn);
        for (int id : ids) {
            updateWidget(context, mgr, id);
        }
    }

    private static void updateWidget(Context ctx, AppWidgetManager mgr, int widgetId) {
        RemoteViews views = new RemoteViews(ctx.getPackageName(), R.layout.widget_habit_counter);
        WidgetThemeHelper.Palette p = WidgetThemeHelper.resolve(ctx, widgetId);
        WidgetThemeHelper.applyRootBackground(views, R.id.hb_root, p);

        views.setTextColor(R.id.hb_edit_pill, p.textSecondary);
        views.setInt(R.id.hb_minus_btn, "setBackgroundResource", p.isDark ? R.drawable.widget_circle_dark : R.drawable.widget_circle_light);
        views.setInt(R.id.hb_minus_btn, "setColorFilter", p.textPrimary);
        views.setInt(R.id.hb_plus_btn, "setColorFilter", Color.WHITE);

        String title = WidgetPrefs.getHabitTitle(ctx);
        int count = WidgetPrefs.getHabitCount(ctx);
        int target = WidgetPrefs.getHabitTarget(ctx);

        int arcOff = p.isDark ? Color.argb(46, 255, 255, 255) : Color.argb(36, 24, 23, 20);
        views.setImageViewBitmap(
            R.id.hb_arc_img,
            WidgetCanvasRenderer.renderHabitArc(320, count, target > 0 ? target : 10, p.accent, arcOff)
        );

        views.setTextViewText(R.id.hb_title, title);
        views.setTextColor(R.id.hb_title, p.textPrimary);

        views.setTextViewText(R.id.hb_value, String.valueOf(count));
        views.setTextColor(R.id.hb_value, p.textPrimary);

        if (target > 0) {
            views.setTextViewText(R.id.hb_target_lbl, "จาก " + target);
            int remain = Math.max(0, target - count);
            views.setTextViewText(R.id.hb_status, remain == 0 ? "ครบเป้าแล้ว ✓" : ("เหลือ " + remain));
        } else {
            views.setTextViewText(R.id.hb_target_lbl, "สะสมต่อเนื่อง");
            views.setTextViewText(R.id.hb_status, "กด + เพื่อบันทึก");
        }
        views.setTextColor(R.id.hb_target_lbl, p.textSecondary);
        views.setTextColor(R.id.hb_status, p.accent);

        views.setOnClickPendingIntent(R.id.hb_edit_pill, WidgetThemeHelper.openConfigIntent(ctx, widgetId, 7480));
        views.setOnClickPendingIntent(R.id.hb_center_card, WidgetThemeHelper.broadcastIntent(ctx, HabitCounterWidgetProvider.class, ACTION_HABIT_INC, 7483));
        views.setOnClickPendingIntent(R.id.hb_minus_btn, WidgetThemeHelper.broadcastIntent(ctx, HabitCounterWidgetProvider.class, ACTION_HABIT_DEC, 7481));
        views.setOnClickPendingIntent(R.id.hb_plus_btn, WidgetThemeHelper.broadcastIntent(ctx, HabitCounterWidgetProvider.class, ACTION_HABIT_INC, 7482));

        mgr.updateAppWidget(widgetId, views);
    }
}
