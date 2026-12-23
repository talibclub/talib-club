package org.talibclub.app.widgets;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;

import org.talibclub.app.R;

/**
 * 4x2 Authentic Prophetic Duas Widget (Shamela-verified).
 */
public class DuaWidgetProvider extends AppWidgetProvider {

    public static final String ACTION_NEXT_DUA = "org.talibclub.app.DUA_NEXT";

    private static final String[][] DUA_ITEMS = {
        {
            "กิจวัตร · ออกจากบ้าน",
            "بِسْمِ اللَّهِ، تَوَكَّلْتُ عَلَى اللَّهِ، وَلَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ",
            "ด้วยพระนามของอัลลอฮ์ ข้าพระองค์ขอมอบหมายต่ออัลลอฮ์ ไม่มีพลังอำนาจใดๆ นอกจากด้วยอัลลอฮ์",
            "อบูดาวูด 5095 · ศอเฮียะฮ์"
        },
        {
            "ทางนำ · ขอความมั่นคงในหัวใจ",
            "يَا مُقَلِّبَ الْقُلُوبِ ثَبِّتْ قَلْبِي عَلَى دِينِكَ",
            "โอ้ผู้ทรงพลิกผันหัวใจทั้งหลาย โปรดทำให้หัวใจของข้าพระองค์มั่นคงอยู่บนศาสนาของพระองค์",
            "อัต-ติรมิซีย์ 2140 · ศอเฮียะฮ์"
        },
        {
            "หลังละหมาด · ขอความช่วยเหลือในอิบาดะฮ์",
            "اللَّهُمَّ أَعِنِّي عَلَى ذِكْرِكَ، وَشُكْرِكَ، وَحُسْنِ عِبَادَتِكَ",
            "โอ้อัลลอฮ์ โปรดช่วยเหลือข้าพระองค์ในการรำลึก ขอบคุณ และทำอิบาดะฮ์ต่อพระองค์อย่างดียิ่ง",
            "อบูดาวูด 1522 · ศอเฮียะฮ์"
        },
        {
            "คลายทุกข์ · ขอความดีทั้งดุนยาและอาคิเราะฮ์",
            "رَبَّنَا آتِنَا فِي الدُّنْيَا حَسَنَةً وَفِي الْآخِرَةِ حَسَنَةً وَقِنَا عَذَابَ النَّارِ",
            "ข้าแต่พระเจ้าของเรา โปรดประทานความดีในดุนยาและอาคิเราะฮ์ และคุ้มครองเราให้พ้นจากไฟนรก",
            "อัล-บุคอรี 6389 · ศอเฮียะฮ์"
        },
        {
            "ก่อนนอน · มอบหมายชีวิตแก่อัลลอฮ์",
            "بِاسْمِكَ اللَّهُمَّ أَمُوتُ وَأَحْيَا",
            "ด้วยพระนามของพระองค์ โอ้อัลลอฮ์ ข้าพระองค์ตาย (หลับ) และมีชีวิตอยู่ (ตื่น)",
            "อัล-บุคอรี 6324 · ศอเฮียะฮ์"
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
        if (intent != null && ACTION_NEXT_DUA.equals(intent.getAction())) {
            int total = DUA_ITEMS.length;
            int idx = Math.floorMod(WidgetPrefs.getDuaIndex(context), total);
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
        WidgetThemeHelper.Palette p = WidgetThemeHelper.resolve(ctx);
        WidgetThemeHelper.applyRootBackground(views, R.id.dw_root, p);
        views.setInt(R.id.dw_body, "setBackgroundResource", p.innerCardRes);
        views.setInt(R.id.dw_cat, "setBackgroundResource", p.pillBgRes);

        int total = DUA_ITEMS.length;
        int idx = Math.floorMod(WidgetPrefs.getDuaIndex(ctx), total);
        String[] item = DUA_ITEMS[idx];

        views.setTextViewText(R.id.dw_cat, item[0]);
        views.setTextColor(R.id.dw_cat, p.accent);

        views.setTextViewText(R.id.dw_source, item[3]);
        views.setTextColor(R.id.dw_source, p.textSecondary);

        views.setTextViewText(R.id.dw_ar, item[1]);
        views.setTextColor(R.id.dw_ar, p.textPrimary);

        views.setTextViewText(R.id.dw_th, item[2]);
        views.setTextColor(R.id.dw_th, p.textSecondary);

        views.setOnClickPendingIntent(R.id.dw_body, WidgetThemeHelper.openAppIntent(ctx, "/duas", 7430));
        views.setOnClickPendingIntent(R.id.dw_next_btn, WidgetThemeHelper.broadcastIntent(ctx, DuaWidgetProvider.class, ACTION_NEXT_DUA, 7431));

        mgr.updateAppWidget(widgetId, views);
    }
}
