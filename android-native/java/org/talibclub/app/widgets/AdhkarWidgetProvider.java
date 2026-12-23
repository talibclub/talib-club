package org.talibclub.app.widgets;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;

import org.talibclub.app.R;

import java.util.Calendar;

/**
 * 4x2 Morning & Evening Adhkar Widget with interactive Tap-to-Count & Prev/Next controls.
 */
public class AdhkarWidgetProvider extends AppWidgetProvider {

    public static final String ACTION_NEXT = "org.talibclub.app.ADHKAR_NEXT";
    public static final String ACTION_PREV = "org.talibclub.app.ADHKAR_PREV";
    public static final String ACTION_TAP = "org.talibclub.app.ADHKAR_TAP";

    private static final String[][] ADHKAR_ITEMS = {
        {
            "บิสมิลลาฮิลละซี (คุ้มครองจากทุกภยันตราย)",
            "بِسْمِ اللَّهِ الَّذِي لَا يَضُرُّ مَعَ اسْمِهِ شَيْءٌ فِي الْأَرْضِ وَلَا فِي السَّمَاءِ وَهُوَ السَّمِيعُ الْعَلِيمُ",
            "ด้วยพระนามของอัลลอฮ์ ซึ่งไม่มีสิ่งใดในแผ่นดินและชั้นฟ้าจะทำอันตรายได้",
            "3"
        },
        {
            "เราะฎีตุ บิลลาฮิ ร็อบบา",
            "رَضِيتُ بِاللَّهِ رَبًّا، وَبِالْإِسْلَامِ دِينًا، وَبِمُحَمَّدٍ ﷺ نَبِيًّا",
            "ข้าพระองค์พึงพอใจต่ออัลลอฮ์เป็นพระเจ้า อิสลามเป็นศาสนา และมุฮัมมัด ﷺ เป็นนบี",
            "3"
        },
        {
            "ซัยยิดุลอิสติฆฟาร (สุดยอดบทขออภัยโทษ)",
            "اللَّهُمَّ أَنْتَ رَبِّي لَا إِلَهَ إِلَّا أَنْتَ، خَلَقْتَنِي وَأَنَا عَبْدُكَ، وَأَنَا عَلَى عَهْدِكَ وَوَعْدِكَ مَا اسْتَطَعْتُ",
            "โอ้อัลลอฮ์ พระองค์คือพระเจ้าของข้าพระองค์ ไม่มีพระเจ้าอื่นใดนอกจากพระองค์",
            "1"
        },
        {
            "ดุอาอ์ขอความรู้ที่เป็นประโยชน์",
            "اللَّهُمَّ إِنِّي أَسْأَلُكَ عِلْمًا نَافِعًا، وَرِزْقًا طَيِّبًا، وَعَمَلًا مُتَقَبَّلًا",
            "โอ้อัลลอฮ์ ข้าพระองค์ขอความรู้ที่เป็นประโยชน์ ริสกีที่ดีงาม และการงานที่ถูกตอบรับ",
            "1"
        },
        {
            "หัสบิยัลลอฮุ (พอเพียงแล้วซึ่งอัลลอฮ์)",
            "حَسْبِيَ اللَّهُ لَا إِلَهَ إِلَّا هُوَ عَلَيْهِ تَوَكَّلْتُ وَهُوَ رَبُّ الْعَرْشِ الْعَظِيمِ",
            "อัลลอฮ์ทรงพอเพียงแก่ข้าพระองค์แล้ว ข้าพระองค์มอบหมายต่อพระองค์",
            "7"
        },
        {
            "อะอูซุ บิกะลิมาติลลาฮ์ (คุ้มครองยามเย็น)",
            "أَعُوذُ بِكَلِمَاتِ اللَّهِ التَّامَّاتِ مِنْ شَرِّ مَا خَلَقَ",
            "ข้าพระองค์ขอความคุ้มครองด้วยพระดำรัสอันสมบูรณ์ของอัลลอฮ์ จากความชั่วร้ายทั้งปวง",
            "3"
        }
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
        int total = ADHKAR_ITEMS.length;
        int idx = Math.floorMod(WidgetPrefs.getAdhkarIndex(context), total);

        if (ACTION_NEXT.equals(action)) {
            WidgetPrefs.setAdhkarIndex(context, (idx + 1) % total);
            updateAll(context);
        } else if (ACTION_PREV.equals(action)) {
            WidgetPrefs.setAdhkarIndex(context, (idx - 1 + total) % total);
            updateAll(context);
        } else if (ACTION_TAP.equals(action)) {
            int target = Integer.parseInt(ADHKAR_ITEMS[idx][3]);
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
        WidgetThemeHelper.Palette p = WidgetThemeHelper.resolve(ctx);
        WidgetThemeHelper.applyRootBackground(views, R.id.aw_root, p);
        views.setInt(R.id.aw_body, "setBackgroundResource", p.innerCardRes);
        views.setInt(R.id.aw_period, "setBackgroundResource", p.pillBgRes);
        views.setInt(R.id.aw_prev_btn, "setBackgroundResource", p.pillBgRes);
        views.setInt(R.id.aw_next_btn, "setBackgroundResource", p.pillBgRes);
        views.setTextColor(R.id.aw_prev_btn, p.accent);
        views.setTextColor(R.id.aw_next_btn, p.accent);

        int hour = Calendar.getInstance().get(Calendar.HOUR_OF_DAY);
        String period = (hour >= 4 && hour < 15) ? "อัซการ์ยามเช้า" : "อัซการ์ยามเย็น";

        int total = ADHKAR_ITEMS.length;
        int idx = Math.floorMod(WidgetPrefs.getAdhkarIndex(ctx), total);
        String[] item = ADHKAR_ITEMS[idx];
        int count = WidgetPrefs.getAdhkarCount(ctx);
        int target = Integer.parseInt(item[3]);

        views.setTextViewText(R.id.aw_period, period);
        views.setTextColor(R.id.aw_period, p.accent);

        views.setTextViewText(R.id.aw_index, "บทที่ " + (idx + 1) + "/" + total);
        views.setTextColor(R.id.aw_index, p.textSecondary);

        views.setTextViewText(R.id.aw_ar, item[1]);
        views.setTextColor(R.id.aw_ar, p.textPrimary);

        views.setTextViewText(R.id.aw_th, item[2]);
        views.setTextColor(R.id.aw_th, p.textSecondary);

        views.setTextViewText(R.id.aw_tap_btn, "แตะนับ " + count + " / " + target);

        views.setOnClickPendingIntent(R.id.aw_body, WidgetThemeHelper.openAppIntent(ctx, "/duas", 7420));
        views.setOnClickPendingIntent(R.id.aw_prev_btn, WidgetThemeHelper.broadcastIntent(ctx, AdhkarWidgetProvider.class, ACTION_PREV, 7421));
        views.setOnClickPendingIntent(R.id.aw_next_btn, WidgetThemeHelper.broadcastIntent(ctx, AdhkarWidgetProvider.class, ACTION_NEXT, 7422));
        views.setOnClickPendingIntent(R.id.aw_tap_btn, WidgetThemeHelper.broadcastIntent(ctx, AdhkarWidgetProvider.class, ACTION_TAP, 7423));

        mgr.updateAppWidget(widgetId, views);
    }
}
