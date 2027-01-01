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
 * 2x2 33-Bead Radial Chronograph Misbaha (Tasbih) Widget:
 * Tapping anywhere on the bead circle increments +1 and auto-advances across
 * the Sunnah 33x3 cycle (Subhanallah -> Alhamdulillah -> Allahu Akbar).
 */
public class TasbihWidgetProvider extends AppWidgetProvider {

    public static final String ACTION_TASBIH_TAP = "org.talibclub.app.TASBIH_TAP";
    public static final String ACTION_TASBIH_RESET = "org.talibclub.app.TASBIH_RESET";
    public static final String ACTION_TASBIH_CYCLE = "org.talibclub.app.TASBIH_CYCLE";

    private static final String[][] PHRASES = {
        { "สุบหานัลลอฮ์", "سُبْحَانَ اللَّهِ", "33" },
        { "อัลฮัมดุลิลลาฮ์", "الْحَمْدُ لِلَّهِ", "33" },
        { "อัลลอฮุอักบัร", "اللَّهُ أَكْبَرُ", "33" },
        { "อัสตัฆฟิรุลลอฮ์", "أَسْتَغْفِرُ اللَّهَ", "100" },
        { "ลาอิลาฮะอิลลัลลอฮ์", "لَا إِلَهَ إِلَّا اللَّهُ", "100" },
        { "ศอลาวาตนบี ﷺ", "اللَّهُمَّ صَلِّ عَلَى مُحَمَّدٍ", "100" }
    };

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
        int total = PHRASES.length;
        int idx = Math.floorMod(WidgetPrefs.getTasbihPhraseIndex(context), total);
        int customTarget = WidgetPrefs.getTasbihCustomTarget(context);
        int target = customTarget > 0 ? customTarget : Integer.parseInt(PHRASES[idx][2]);

        if (ACTION_TASBIH_TAP.equals(action)) {
            int next = WidgetPrefs.getTasbihCount(context) + 1;
            if (next >= target) {
                WidgetPrefs.setTasbihCount(context, 0);
                WidgetPrefs.setTasbihRounds(context, WidgetPrefs.getTasbihRounds(context) + 1);
                // Smart Sunnah 33x3 auto-advance when using default 33 target across Subhanallah -> Alhamdulillah -> Allahu Akbar
                if (customTarget == 0 && idx < 3) {
                    WidgetPrefs.setTasbihPhraseIndex(context, (idx + 1) % 3);
                }
            } else {
                WidgetPrefs.setTasbihCount(context, next);
            }
            updateAll(context);
        } else if (ACTION_TASBIH_RESET.equals(action)) {
            WidgetPrefs.setTasbihCount(context, 0);
            WidgetPrefs.setTasbihRounds(context, 0);
            updateAll(context);
        } else if (ACTION_TASBIH_CYCLE.equals(action)) {
            WidgetPrefs.setTasbihPhraseIndex(context, (idx + 1) % total);
            updateAll(context);
        }
    }

    public static void updateAll(Context context) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(context);
        ComponentName cn = new ComponentName(context, TasbihWidgetProvider.class);
        int[] ids = mgr.getAppWidgetIds(cn);
        for (int id : ids) {
            updateWidget(context, mgr, id);
        }
    }

    private static void updateWidget(Context ctx, AppWidgetManager mgr, int widgetId) {
        RemoteViews views = new RemoteViews(ctx.getPackageName(), R.layout.widget_tasbih);
        WidgetThemeHelper.Palette p = WidgetThemeHelper.resolve(ctx, widgetId);
        WidgetThemeHelper.applyRootBackground(views, R.id.tb_root, p);

        views.setTextColor(R.id.tb_phrase_pill, p.accent);
        views.setInt(R.id.tb_reset_btn, "setBackgroundResource", p.isDark ? R.drawable.widget_circle_dark : R.drawable.widget_circle_light);
        views.setInt(R.id.tb_reset_btn, "setColorFilter", p.textSecondary);

        int idx = Math.floorMod(WidgetPrefs.getTasbihPhraseIndex(ctx), PHRASES.length);
        String[] item = PHRASES[idx];
        int count = WidgetPrefs.getTasbihCount(ctx);
        int customTarget = WidgetPrefs.getTasbihCustomTarget(ctx);
        int target = customTarget > 0 ? customTarget : Integer.parseInt(item[2]);
        int rounds = WidgetPrefs.getTasbihRounds(ctx);

        int beadOff = p.isDark ? Color.argb(46, 255, 255, 255) : Color.argb(38, 24, 23, 20);
        views.setImageViewBitmap(
            R.id.tb_beads_img,
            WidgetCanvasRenderer.renderTasbihBeads(340, count, target, p.accent, beadOff)
        );

        views.setTextViewText(R.id.tb_phrase_pill, item[0] + " ▾");
        views.setTextViewText(R.id.tb_ar, item[1]);
        views.setTextColor(R.id.tb_ar, p.textSecondary);
        views.setTextViewText(R.id.tb_count, String.valueOf(count));
        views.setTextColor(R.id.tb_count, p.textPrimary);

        String sub = (customTarget > 0)
            ? ("เป้า " + target + " · กำหนดเอง")
            : (idx < 3 ? ("บท " + (idx + 1) + "/3 · /" + target) : ("/" + target));
        views.setTextViewText(R.id.tb_sub, sub);
        views.setTextColor(R.id.tb_sub, p.accent);

        views.setTextViewText(R.id.tb_rounds, rounds > 0 ? ("ครบ " + rounds + " รอบ · ตั้งเป้า") : "แตะวงลูกปัด +1 · แตะนี่ตั้งเป้า");
        views.setTextColor(R.id.tb_rounds, p.textSecondary);

        views.setOnClickPendingIntent(R.id.tb_phrase_pill, WidgetThemeHelper.broadcastIntent(ctx, TasbihWidgetProvider.class, ACTION_TASBIH_CYCLE, 7470));
        views.setOnClickPendingIntent(R.id.tb_center_card, WidgetThemeHelper.broadcastIntent(ctx, TasbihWidgetProvider.class, ACTION_TASBIH_TAP, 7471));
        views.setOnClickPendingIntent(R.id.tb_reset_btn, WidgetThemeHelper.broadcastIntent(ctx, TasbihWidgetProvider.class, ACTION_TASBIH_RESET, 7473));
        views.setOnClickPendingIntent(R.id.tb_rounds, WidgetThemeHelper.openConfigIntent(ctx, widgetId, 7474));

        mgr.updateAppWidget(widgetId, views);
    }
}
