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

import java.util.Calendar;
import java.util.List;

/**
 * Style A — Minimal Sanctuary Morning & Evening Adhkar Widget (4x2):
 * Scrollable full-text ListView (never clips Ayat al-Kursi), Arabic/Thai toggle,
 * real MP3 recitation playback, and full-width tap counter.
 */
public class AdhkarWidgetProvider extends AppWidgetProvider {

    public static final String ACTION_NEXT = "org.talibclub.app.ADHKAR_NEXT";
    public static final String ACTION_PREV = "org.talibclub.app.ADHKAR_PREV";
    public static final String ACTION_TAP = "org.talibclub.app.ADHKAR_TAP";
    public static final String ACTION_CYCLE_EDITION = "org.talibclub.app.ADHKAR_CYCLE_EDITION";
    public static final String ACTION_PLAY_AUDIO = "org.talibclub.app.ADHKAR_PLAY_AUDIO";
    public static final String ACTION_TOGGLE_THAI = "org.talibclub.app.ADHKAR_TOGGLE_THAI";

    public static boolean isMorningNow() {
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
        handleSharedAction(context, intent.getAction());
    }

    public static void handleSharedAction(Context context, String action) {
        if (action == null) return;
        String edition = WidgetPrefs.getAdhkarEdition(context);

        if (ACTION_CYCLE_EDITION.equals(action)) {
            WidgetAudioPlayer.stop(context);
            WidgetPrefs.setAdhkarEdition(context, AdhkarDataStore.getNextEditionId(edition));
            updateAllStyles(context);
            return;
        }
        if (ACTION_TOGGLE_THAI.equals(action)) {
            WidgetPrefs.setAdhkarShowThai(context, !WidgetPrefs.isAdhkarShowThai(context));
            updateAllStyles(context);
            return;
        }

        boolean morning = isMorningNow();
        List<AdhkarDataStore.AdhkarItem> items = AdhkarDataStore.getAdhkarList(context, morning, edition);
        int total = Math.max(1, items.size());
        int idx = Math.floorMod(WidgetPrefs.getAdhkarIndex(context), total);

        if (ACTION_PLAY_AUDIO.equals(action)) {
            AdhkarDataStore.AdhkarItem item = items.get(idx);
            String key = "adhkar:" + (morning ? "m:" : "e:") + edition + ":" + idx;
            WidgetAudioPlayer.toggle(context, key, item.audio, item.ar);
            updateAllStyles(context);
        } else if (ACTION_NEXT.equals(action)) {
            WidgetAudioPlayer.stop(context);
            WidgetPrefs.setAdhkarIndex(context, (idx + 1) % total);
            updateAllStyles(context);
        } else if (ACTION_PREV.equals(action)) {
            WidgetAudioPlayer.stop(context);
            WidgetPrefs.setAdhkarIndex(context, (idx - 1 + total) % total);
            updateAllStyles(context);
        } else if (ACTION_TAP.equals(action)) {
            int target = items.get(idx).count;
            int count = WidgetPrefs.getAdhkarCount(context);
            if (count + 1 >= target) {
                WidgetAudioPlayer.stop(context);
                WidgetPrefs.setAdhkarIndex(context, (idx + 1) % total);
            } else {
                WidgetPrefs.setAdhkarCount(context, count + 1);
            }
            updateAllStyles(context);
        }
    }

    public static void updateAllStyles(Context context) {
        updateAll(context);
        AdhkarRingWidgetProvider.updateAll(context);
        AdhkarReaderWidgetProvider.updateAll(context);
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

        int circleBg = p.isDark ? R.drawable.widget_circle_dark : R.drawable.widget_circle_light;
        views.setInt(R.id.aw_play_btn, "setBackgroundResource", circleBg);
        views.setInt(R.id.aw_prev_btn, "setBackgroundResource", circleBg);
        views.setInt(R.id.aw_next_btn, "setBackgroundResource", circleBg);
        views.setInt(R.id.aw_play_btn, "setColorFilter", p.accent);
        views.setInt(R.id.aw_prev_btn, "setColorFilter", p.textPrimary);
        views.setInt(R.id.aw_next_btn, "setColorFilter", p.textPrimary);
        views.setInt(R.id.aw_lang_btn, "setBackgroundResource", p.pillBgRes);
        views.setTextColor(R.id.aw_lang_btn, p.accent);

        boolean morning = isMorningNow();
        String edition = WidgetPrefs.getAdhkarEdition(ctx);
        String editionLabel = AdhkarDataStore.getEditionLabel(ctx, edition);
        List<AdhkarDataStore.AdhkarItem> items = AdhkarDataStore.getAdhkarList(ctx, morning, edition);

        int total = Math.max(1, items.size());
        int idx = Math.floorMod(WidgetPrefs.getAdhkarIndex(ctx), total);
        AdhkarDataStore.AdhkarItem item = items.get(idx);
        int count = WidgetPrefs.getAdhkarCount(ctx);
        boolean showThai = WidgetPrefs.isAdhkarShowThai(ctx);

        views.setTextViewText(R.id.aw_period, (morning ? "เช้า · " : "เย็น · ") + editionLabel + " · " + (idx + 1) + "/" + total);
        views.setTextColor(R.id.aw_period, p.accent);
        views.setTextViewText(R.id.aw_lang_btn, showThai ? "ซ่อนแปล" : "แสดงแปล");

        String audioKey = "adhkar:" + (morning ? "m:" : "e:") + edition + ":" + idx;
        boolean playing = WidgetAudioPlayer.isPlayingKey(audioKey);
        views.setImageViewResource(R.id.aw_play_btn, playing ? R.drawable.ic_w_stop : R.drawable.ic_w_play);
        views.setTextViewText(R.id.aw_tap_btn, "แตะนับ " + count + " / " + item.count);

        // Center Arabic vertically when Thai translation is hidden; use scrollable ListView for extra-long texts
        String arText = item.ar != null ? item.ar : "";
        boolean useCenteredDirect = !showThai && arText.length() <= 280;
        if (useCenteredDirect) {
            views.setViewVisibility(R.id.aw_list, View.GONE);
            views.setViewVisibility(R.id.aw_center_ar, View.VISIBLE);
            views.setTextViewText(R.id.aw_center_ar, arText);
            views.setTextColor(R.id.aw_center_ar, p.textPrimary);
            float centerSp = arText.length() > 200 ? 15.5f : (arText.length() > 130 ? 17.5f : (arText.length() > 80 ? 19.5f : 22.0f));
            views.setTextViewTextSize(R.id.aw_center_ar, TypedValue.COMPLEX_UNIT_SP, centerSp);
            views.setOnClickPendingIntent(R.id.aw_center_ar, WidgetThemeHelper.openAppIntent(ctx, "/duas", 7428));
        } else {
            views.setViewVisibility(R.id.aw_center_ar, View.GONE);
            views.setViewVisibility(R.id.aw_list, View.VISIBLE);
            Intent svcIntent = new Intent(ctx, WidgetTextScrollService.class);
            svcIntent.putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId);
            svcIntent.putExtra(WidgetTextScrollService.EXTRA_KIND, WidgetTextScrollService.KIND_ADHKAR);
            svcIntent.putExtra(WidgetTextScrollService.EXTRA_CENTERED, true);
            svcIntent.setData(Uri.parse("talib://scroll/adhkar/a/" + widgetId));
            views.setRemoteAdapter(R.id.aw_list, svcIntent);
            views.setPendingIntentTemplate(R.id.aw_list, WidgetThemeHelper.openAppIntent(ctx, "/duas", 7420));
        }

        views.setOnClickPendingIntent(R.id.aw_period, WidgetThemeHelper.broadcastIntent(ctx, AdhkarWidgetProvider.class, ACTION_CYCLE_EDITION, 7424));
        views.setOnClickPendingIntent(R.id.aw_lang_btn, WidgetThemeHelper.broadcastIntent(ctx, AdhkarWidgetProvider.class, ACTION_TOGGLE_THAI, 7427));
        views.setOnClickPendingIntent(R.id.aw_prev_btn, WidgetThemeHelper.broadcastIntent(ctx, AdhkarWidgetProvider.class, ACTION_PREV, 7421));
        views.setOnClickPendingIntent(R.id.aw_next_btn, WidgetThemeHelper.broadcastIntent(ctx, AdhkarWidgetProvider.class, ACTION_NEXT, 7422));
        views.setOnClickPendingIntent(R.id.aw_play_btn, WidgetThemeHelper.broadcastIntent(ctx, AdhkarWidgetProvider.class, ACTION_PLAY_AUDIO, 7426));
        views.setOnClickPendingIntent(R.id.aw_tap_btn, WidgetThemeHelper.broadcastIntent(ctx, AdhkarWidgetProvider.class, ACTION_TAP, 7423));

        mgr.updateAppWidget(widgetId, views);
        mgr.notifyAppWidgetViewDataChanged(widgetId, R.id.aw_list);
    }
}
