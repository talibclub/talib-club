package org.talibclub.app.widgets;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.util.TypedValue;
import android.view.View;
import android.widget.RemoteViews;

import org.talibclub.app.R;

import java.util.List;

/**
 * Style B — Counter Ring Focus Adhkar Widget (4x2):
 * Pairs with Tasbih & Habit rings with a circular Canvas progress ring button in the bottom-right.
 */
public class AdhkarRingWidgetProvider extends AppWidgetProvider {

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int id : appWidgetIds) {
            updateWidget(context, appWidgetManager, id);
        }
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        if (intent != null) {
            AdhkarWidgetProvider.handleSharedAction(context, intent.getAction());
        }
    }

    public static void updateAll(Context context) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(context);
        ComponentName cn = new ComponentName(context, AdhkarRingWidgetProvider.class);
        int[] ids = mgr.getAppWidgetIds(cn);
        for (int id : ids) {
            updateWidget(context, mgr, id);
        }
    }

    private static void updateWidget(Context ctx, AppWidgetManager mgr, int widgetId) {
        RemoteViews views = new RemoteViews(ctx.getPackageName(), R.layout.widget_adhkar_ring);
        WidgetThemeHelper.Palette p = WidgetThemeHelper.resolve(ctx, widgetId);
        WidgetThemeHelper.applyRootBackground(views, R.id.awr_root, p);

        int circleBg = p.isDark ? R.drawable.widget_circle_dark : R.drawable.widget_circle_light;
        views.setInt(R.id.awr_period, "setBackgroundResource", p.pillBgRes);
        views.setTextColor(R.id.awr_period, p.accent);
        views.setTextColor(R.id.awr_index, p.textSecondary);
        views.setInt(R.id.awr_prev_btn, "setBackgroundResource", circleBg);
        views.setInt(R.id.awr_next_btn, "setBackgroundResource", circleBg);
        views.setInt(R.id.awr_play_btn, "setBackgroundResource", circleBg);
        views.setInt(R.id.awr_prev_btn, "setColorFilter", p.textPrimary);
        views.setInt(R.id.awr_next_btn, "setColorFilter", p.textPrimary);
        views.setInt(R.id.awr_play_btn, "setColorFilter", p.accent);
        views.setInt(R.id.awr_lang_btn, "setBackgroundResource", p.pillBgRes);
        views.setTextColor(R.id.awr_lang_btn, p.accent);

        boolean morning = AdhkarWidgetProvider.isMorningNow();
        String edition = WidgetPrefs.getAdhkarEdition(ctx);
        String editionLabel = AdhkarDataStore.getEditionLabel(ctx, edition);
        List<AdhkarDataStore.AdhkarItem> items = AdhkarDataStore.getAdhkarList(ctx, morning, edition);

        int total = Math.max(1, items.size());
        int idx = Math.floorMod(WidgetPrefs.getAdhkarIndex(ctx), total);
        AdhkarDataStore.AdhkarItem item = items.get(idx);
        int count = WidgetPrefs.getAdhkarCount(ctx);
        boolean showThai = WidgetPrefs.isAdhkarShowThai(ctx);

        String periodPrefix = AdhkarDataStore.isSpecialMode(edition) ? "" : (morning ? "เช้า · " : "เย็น · ");
        views.setTextViewText(R.id.awr_period, periodPrefix + editionLabel + " ▾");
        views.setTextViewText(R.id.awr_index, (idx + 1) + " / " + total);
        views.setTextViewText(R.id.awr_lang_btn, showThai ? "ซ่อนแปล" : "แสดงแปล");

        boolean playing = WidgetAudioPlayer.isAdhkarPlaying();
        views.setImageViewResource(R.id.awr_play_btn, playing ? R.drawable.ic_w_stop : R.drawable.ic_w_play);

        int trackColor = p.isDark ? Color.argb(46, 255, 255, 255) : Color.argb(36, 24, 23, 20);
        views.setImageViewBitmap(
            R.id.awr_ring_img,
            WidgetCanvasRenderer.renderProgressRing(132, count, item.count, p.accent, trackColor)
        );
        views.setTextViewText(R.id.awr_ring_txt, count + "/" + item.count);
        views.setTextColor(R.id.awr_ring_txt, p.textPrimary);

        String arText = item.ar != null ? item.ar : "";
        int baseLen = arText.replaceAll("[\\u064B-\\u065F\\u0670]", "").length();
        boolean useCenteredDirect = !showThai && baseLen <= 210;
        if (useCenteredDirect) {
            views.setViewVisibility(R.id.awr_list, View.GONE);
            views.setViewVisibility(R.id.awr_center_ar, View.VISIBLE);
            views.setTextViewText(R.id.awr_center_ar, arText);
            views.setTextColor(R.id.awr_center_ar, p.textPrimary);
            float centerSp = baseLen > 150 ? 14.5f : (baseLen > 100 ? 16.5f : (baseLen > 60 ? 19.0f : 22.0f));
            views.setTextViewTextSize(R.id.awr_center_ar, TypedValue.COMPLEX_UNIT_SP, centerSp);
            views.setOnClickPendingIntent(R.id.awr_center_ar, WidgetThemeHelper.openAppIntent(ctx, "/duas", 7528));
        } else {
            views.setViewVisibility(R.id.awr_center_ar, View.GONE);
            views.setViewVisibility(R.id.awr_list, View.VISIBLE);
            Intent svcIntent = new Intent(ctx, WidgetTextScrollService.class);
            svcIntent.putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId);
            svcIntent.putExtra(WidgetTextScrollService.EXTRA_KIND, WidgetTextScrollService.KIND_ADHKAR);
            svcIntent.putExtra(WidgetTextScrollService.EXTRA_CENTERED, true);
            svcIntent.setData(Uri.parse("talib://scroll/adhkar/b/" + widgetId));
            views.setRemoteAdapter(R.id.awr_list, svcIntent);
            views.setPendingIntentTemplate(R.id.awr_list, WidgetThemeHelper.openAppIntent(ctx, "/duas", 7520));
        }

        views.setOnClickPendingIntent(R.id.awr_period, WidgetThemeHelper.broadcastIntent(ctx, AdhkarRingWidgetProvider.class, AdhkarWidgetProvider.ACTION_CYCLE_EDITION, 7524));
        views.setOnClickPendingIntent(R.id.awr_index, WidgetThemeHelper.openConfigIntent(ctx, widgetId, 7525));
        views.setOnClickPendingIntent(R.id.awr_lang_btn, WidgetThemeHelper.broadcastIntent(ctx, AdhkarRingWidgetProvider.class, AdhkarWidgetProvider.ACTION_TOGGLE_THAI, 7527));
        views.setOnClickPendingIntent(R.id.awr_prev_btn, WidgetThemeHelper.broadcastIntent(ctx, AdhkarRingWidgetProvider.class, AdhkarWidgetProvider.ACTION_PREV, 7521));
        views.setOnClickPendingIntent(R.id.awr_next_btn, WidgetThemeHelper.broadcastIntent(ctx, AdhkarRingWidgetProvider.class, AdhkarWidgetProvider.ACTION_NEXT, 7522));
        views.setOnClickPendingIntent(R.id.awr_play_btn, WidgetThemeHelper.broadcastIntent(ctx, AdhkarRingWidgetProvider.class, AdhkarWidgetProvider.ACTION_PLAY_AUDIO, 7526));
        views.setOnClickPendingIntent(R.id.awr_tap_btn, WidgetThemeHelper.broadcastIntent(ctx, AdhkarRingWidgetProvider.class, AdhkarWidgetProvider.ACTION_TAP, 7523));

        mgr.updateAppWidget(widgetId, views);
        mgr.notifyAppWidgetViewDataChanged(widgetId, R.id.awr_list);
    }
}
