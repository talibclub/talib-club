package org.talibclub.app.widgets;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.util.TypedValue;
import android.view.View;
import android.widget.RemoteViews;

import org.talibclub.app.R;

import java.util.List;

/**
 * Style C — Full-Height Reader Adhkar Widget (4x2):
 * Dedicates ~80% of vertical card space to scrollable Arabic/Thai reading — ideal for Ayat al-Kursi.
 */
public class AdhkarReaderWidgetProvider extends AppWidgetProvider {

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
        ComponentName cn = new ComponentName(context, AdhkarReaderWidgetProvider.class);
        int[] ids = mgr.getAppWidgetIds(cn);
        for (int id : ids) {
            updateWidget(context, mgr, id);
        }
    }

    private static void updateWidget(Context ctx, AppWidgetManager mgr, int widgetId) {
        RemoteViews views = new RemoteViews(ctx.getPackageName(), R.layout.widget_adhkar_reader);
        WidgetThemeHelper.Palette p = WidgetThemeHelper.resolve(ctx, widgetId);
        WidgetThemeHelper.applyRootBackground(views, R.id.awf_root, p);

        views.setInt(R.id.awf_ctrl_group, "setBackgroundResource", p.pillBgRes);
        views.setInt(R.id.awf_prev_btn, "setColorFilter", p.textPrimary);
        views.setInt(R.id.awf_next_btn, "setColorFilter", p.textPrimary);
        views.setInt(R.id.awf_play_btn, "setColorFilter", p.accent);
        views.setTextColor(R.id.awf_title, p.textPrimary);
        views.setTextColor(R.id.awf_lang_btn, p.accent);
        views.setTextColor(R.id.awf_index, p.textSecondary);

        boolean morning = AdhkarWidgetProvider.isMorningNow();
        String edition = WidgetPrefs.getAdhkarEdition(ctx);
        List<AdhkarDataStore.AdhkarItem> items = AdhkarDataStore.getAdhkarList(ctx, morning, edition);

        int total = Math.max(1, items.size());
        int idx = Math.floorMod(WidgetPrefs.getAdhkarIndex(ctx), total);
        AdhkarDataStore.AdhkarItem item = items.get(idx);
        int count = WidgetPrefs.getAdhkarCount(ctx);
        boolean showThai = WidgetPrefs.isAdhkarShowThai(ctx);

        String titleText = (item.title != null && !item.title.isEmpty())
            ? item.title
            : (morning ? "อัซการ์ยามเช้า" : "อัซการ์ยามเย็น");
        views.setTextViewText(R.id.awf_title, titleText);
        views.setTextViewText(R.id.awf_index, (idx + 1) + "/" + total);
        views.setTextViewText(R.id.awf_lang_btn, showThai ? "ซ่อนแปล" : "แสดงแปล");

        String audioKey = "adhkar:" + (morning ? "m:" : "e:") + edition + ":" + idx;
        boolean playing = WidgetAudioPlayer.isPlayingKey(audioKey);
        views.setImageViewResource(R.id.awf_play_btn, playing ? R.drawable.ic_w_stop : R.drawable.ic_w_play);
        views.setTextViewText(R.id.awf_tap_btn, "นับ " + count + " / " + item.count);

        String arText = item.ar != null ? item.ar : "";
        boolean useCenteredDirect = !showThai && arText.length() <= 280;
        if (useCenteredDirect) {
            views.setViewVisibility(R.id.awf_list, View.GONE);
            views.setViewVisibility(R.id.awf_center_ar, View.VISIBLE);
            views.setTextViewText(R.id.awf_center_ar, arText);
            views.setTextColor(R.id.awf_center_ar, p.textPrimary);
            float centerSp = arText.length() > 200 ? 16.0f : (arText.length() > 130 ? 18.0f : (arText.length() > 80 ? 20.0f : 23.0f));
            views.setTextViewTextSize(R.id.awf_center_ar, TypedValue.COMPLEX_UNIT_SP, centerSp);
            views.setOnClickPendingIntent(R.id.awf_center_ar, WidgetThemeHelper.openAppIntent(ctx, "/duas", 7568));
        } else {
            views.setViewVisibility(R.id.awf_center_ar, View.GONE);
            views.setViewVisibility(R.id.awf_list, View.VISIBLE);
            Intent svcIntent = new Intent(ctx, WidgetTextScrollService.class);
            svcIntent.putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId);
            svcIntent.putExtra(WidgetTextScrollService.EXTRA_KIND, WidgetTextScrollService.KIND_ADHKAR);
            svcIntent.putExtra(WidgetTextScrollService.EXTRA_CENTERED, true);
            svcIntent.setData(Uri.parse("talib://scroll/adhkar/c/" + widgetId));
            views.setRemoteAdapter(R.id.awf_list, svcIntent);
            views.setPendingIntentTemplate(R.id.awf_list, WidgetThemeHelper.openAppIntent(ctx, "/duas", 7560));
        }

        views.setOnClickPendingIntent(R.id.awf_title, WidgetThemeHelper.broadcastIntent(ctx, AdhkarReaderWidgetProvider.class, AdhkarWidgetProvider.ACTION_CYCLE_EDITION, 7564));
        views.setOnClickPendingIntent(R.id.awf_index, WidgetThemeHelper.openConfigIntent(ctx, widgetId, 7565));
        views.setOnClickPendingIntent(R.id.awf_lang_btn, WidgetThemeHelper.broadcastIntent(ctx, AdhkarReaderWidgetProvider.class, AdhkarWidgetProvider.ACTION_TOGGLE_THAI, 7567));
        views.setOnClickPendingIntent(R.id.awf_prev_btn, WidgetThemeHelper.broadcastIntent(ctx, AdhkarReaderWidgetProvider.class, AdhkarWidgetProvider.ACTION_PREV, 7561));
        views.setOnClickPendingIntent(R.id.awf_next_btn, WidgetThemeHelper.broadcastIntent(ctx, AdhkarReaderWidgetProvider.class, AdhkarWidgetProvider.ACTION_NEXT, 7562));
        views.setOnClickPendingIntent(R.id.awf_play_btn, WidgetThemeHelper.broadcastIntent(ctx, AdhkarReaderWidgetProvider.class, AdhkarWidgetProvider.ACTION_PLAY_AUDIO, 7566));
        views.setOnClickPendingIntent(R.id.awf_tap_btn, WidgetThemeHelper.broadcastIntent(ctx, AdhkarReaderWidgetProvider.class, AdhkarWidgetProvider.ACTION_TAP, 7563));

        mgr.updateAppWidget(widgetId, views);
        mgr.notifyAppWidgetViewDataChanged(widgetId, R.id.awf_list);
    }
}
