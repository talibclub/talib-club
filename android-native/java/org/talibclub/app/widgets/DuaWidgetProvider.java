package org.talibclub.app.widgets;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.widget.RemoteViews;

import org.talibclub.app.R;

import java.util.List;

/**
 * 4x2 Full-Width Illuminated Mihrab Daily Dua Widget:
 * Scrollable ListView for long prophetic duas, subtle Mihrab Arch canvas watermark,
 * and monoline vector audio playback button (zero emojis).
 */
public class DuaWidgetProvider extends AppWidgetProvider {

    public static final String ACTION_NEXT_DUA = "org.talibclub.app.DUA_NEXT";
    public static final String ACTION_PLAY_DUA = "org.talibclub.app.DUA_PLAY_AUDIO";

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
        List<AdhkarDataStore.DuaItem> items = AdhkarDataStore.getDuasList(context);
        int total = Math.max(1, items.size());
        int idx = Math.floorMod(WidgetPrefs.getDuaIndex(context), total);

        if (ACTION_PLAY_DUA.equals(action)) {
            AdhkarDataStore.DuaItem item = items.get(idx);
            WidgetAudioPlayer.toggle(context, "dua:" + idx, item.audio, item.ar);
            updateAll(context);
        } else if (ACTION_NEXT_DUA.equals(action)) {
            WidgetAudioPlayer.stop(context);
            WidgetPrefs.setDuaIndex(context, (idx + 1) % total);
            updateAll(context);
        }
    }

    public static void updateAll(Context context) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(context);
        ComponentName cn = new ComponentName(context, DuaWidgetProvider.class);
        int[] ids = mgr.getAppWidgetIds(cn);
        for (int id : ids) {
            updateWidget(context, mgr, id);
        }
    }

    private static void updateWidget(Context ctx, AppWidgetManager mgr, int widgetId) {
        RemoteViews views = new RemoteViews(ctx.getPackageName(), R.layout.widget_dua);
        WidgetThemeHelper.Palette p = WidgetThemeHelper.resolve(ctx, widgetId);
        WidgetThemeHelper.applyRootBackground(views, R.id.dw_root, p);

        views.setImageViewBitmap(
            R.id.dw_arch_bg,
            WidgetCanvasRenderer.renderMihrabWatermark(840, 480, p.accent)
        );

        views.setInt(R.id.dw_cat, "setBackgroundResource", p.pillBgRes);
        views.setTextColor(R.id.dw_cat, p.accent);
        views.setInt(R.id.dw_play_btn, "setBackgroundResource", p.pillBgRes);
        views.setInt(R.id.dw_play_ico, "setColorFilter", p.accent);
        views.setTextColor(R.id.dw_play_txt, p.accent);

        List<AdhkarDataStore.DuaItem> items = AdhkarDataStore.getDuasList(ctx);
        int total = Math.max(1, items.size());
        int idx = Math.floorMod(WidgetPrefs.getDuaIndex(ctx), total);
        AdhkarDataStore.DuaItem item = items.get(idx);

        String titleLabel = (item.title != null && !item.title.isEmpty()) ? item.title : item.cat;
        views.setTextViewText(R.id.dw_cat, titleLabel);
        views.setTextViewText(R.id.dw_source, (idx + 1) + " / " + total);
        views.setTextColor(R.id.dw_source, p.textSecondary);

        boolean playing = WidgetAudioPlayer.isPlayingKey("dua:" + idx);
        views.setImageViewResource(R.id.dw_play_ico, playing ? R.drawable.ic_w_stop : R.drawable.ic_w_wave);
        views.setTextViewText(R.id.dw_play_txt, playing ? "หยุดเสียง" : "ฟังเสียงอ่าน");

        Intent svcIntent = new Intent(ctx, WidgetTextScrollService.class);
        svcIntent.putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId);
        svcIntent.putExtra(WidgetTextScrollService.EXTRA_KIND, WidgetTextScrollService.KIND_DUA);
        svcIntent.putExtra(WidgetTextScrollService.EXTRA_CENTERED, true);
        svcIntent.setData(Uri.parse("talib://scroll/dua/" + widgetId + "/" + idx));
        views.setRemoteAdapter(R.id.dw_list, svcIntent);
        views.setPendingIntentTemplate(R.id.dw_list, WidgetThemeHelper.openAppIntent(ctx, "/duas", 7430));

        views.setOnClickPendingIntent(R.id.dw_source, WidgetThemeHelper.openConfigIntent(ctx, widgetId, 7432));
        views.setOnClickPendingIntent(R.id.dw_play_btn, WidgetThemeHelper.broadcastIntent(ctx, DuaWidgetProvider.class, ACTION_PLAY_DUA, 7433));
        views.setOnClickPendingIntent(R.id.dw_next_btn, WidgetThemeHelper.broadcastIntent(ctx, DuaWidgetProvider.class, ACTION_NEXT_DUA, 7431));

        mgr.updateAppWidget(widgetId, views);
        mgr.notifyAppWidgetViewDataChanged(widgetId, R.id.dw_list);
    }
}
