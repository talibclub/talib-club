package org.talibclub.app.widgets;

import android.content.Context;

import org.json.JSONArray;
import org.json.JSONObject;
import org.talibclub.app.R;

import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

/**
 * Loads the complete Shamela-verified Adhkar (5 editions x Morning/Evening)
 * and Authentic Duas library generated from src/data/duas.js at build time.
 */
public final class AdhkarDataStore {

    public static final String EDITION_AFTER_PRAYER = "after_prayer";
    public static final String EDITION_SLEEP = "sleep";
    public static final String[] EDITION_IDS = { "hisn", EDITION_AFTER_PRAYER, EDITION_SLEEP, "albani", "tarifi", "extended", "short" };

    public static boolean isSpecialMode(String editionId) {
        return EDITION_AFTER_PRAYER.equals(editionId) || EDITION_SLEEP.equals(editionId);
    }

    public static final class AdhkarItem {
        public final String title;
        public final String ar;
        public final String th;
        public final int count;
        public final String audio;

        public AdhkarItem(String title, String ar, String th, int count, String audio) {
            this.title = title;
            this.ar = ar;
            this.th = th;
            this.count = Math.max(1, count);
            this.audio = audio != null ? audio : "";
        }
    }

    public static final class DuaItem {
        public final String cat;
        public final String title;
        public final String ar;
        public final String th;
        public final String source;
        public final String audio;

        public DuaItem(String cat, String title, String ar, String th, String source, String audio) {
            this.cat = cat;
            this.title = title;
            this.ar = ar;
            this.th = th;
            this.source = source;
            this.audio = audio != null ? audio : "";
        }
    }

    private static JSONObject cachedRoot;

    private AdhkarDataStore() {}

    private static synchronized JSONObject loadRoot(Context ctx) {
        if (cachedRoot != null) return cachedRoot;
        try {
            InputStream is = ctx.getResources().openRawResource(R.raw.adhkar_data);
            BufferedReader br = new BufferedReader(new InputStreamReader(is, StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder();
            String line;
            while ((line = br.readLine()) != null) {
                sb.append(line);
            }
            br.close();
            cachedRoot = new JSONObject(sb.toString());
        } catch (Exception ignored) {
            cachedRoot = new JSONObject();
        }
        return cachedRoot;
    }

    public static String getEditionLabel(Context ctx, String editionId) {
        if (EDITION_AFTER_PRAYER.equals(editionId)) return "วิริดหลังละหมาด";
        if (EDITION_SLEEP.equals(editionId)) return "อัซการ์ก่อนนอน";
        try {
            JSONObject root = loadRoot(ctx);
            JSONObject editions = root.optJSONObject("editions");
            if (editions != null) {
                JSONObject ed = editions.optJSONObject(editionId);
                if (ed != null) {
                    String label = ed.optString("label", "");
                    if (!label.isEmpty()) return label;
                }
            }
        } catch (Exception ignored) {}
        return "หิสนุลมุสลิม";
    }

    public static String getNextEditionId(String currentId) {
        for (int i = 0; i < EDITION_IDS.length; i++) {
            if (EDITION_IDS[i].equals(currentId)) {
                return EDITION_IDS[(i + 1) % EDITION_IDS.length];
            }
        }
        return EDITION_IDS[0];
    }

    public static List<AdhkarItem> getAdhkarList(Context ctx, boolean isMorning, String editionId) {
        List<AdhkarItem> list = new ArrayList<>();
        try {
            JSONObject root = loadRoot(ctx);
            JSONArray arr = null;
            if (EDITION_AFTER_PRAYER.equals(editionId)) {
                arr = root.optJSONArray("after_prayer");
            } else if (EDITION_SLEEP.equals(editionId)) {
                arr = root.optJSONArray("sleep");
            } else {
                JSONObject editions = root.optJSONObject("editions");
                if (editions != null) {
                    JSONObject ed = editions.optJSONObject(editionId);
                    if (ed == null) ed = editions.optJSONObject("hisn");
                    if (ed != null) {
                        arr = ed.optJSONArray(isMorning ? "morning" : "evening");
                    }
                }
            }
            if (arr != null) {
                for (int i = 0; i < arr.length(); i++) {
                    JSONObject o = arr.optJSONObject(i);
                    if (o == null) continue;
                    list.add(new AdhkarItem(
                        o.optString("title", ""),
                        o.optString("ar", ""),
                        o.optString("th", ""),
                        o.optInt("count", 1),
                        o.optString("audio", "")
                    ));
                }
            }
        } catch (Exception ignored) {}

        if (list.isEmpty()) {
            list.add(new AdhkarItem(
                "บิสมิลลาฮิลละซี",
                "بِسْمِ اللَّهِ الَّذِي لَا يَضُرُّ مَعَ اسْمِهِ شَيْءٌ فِي الْأَرْضِ وَلَا فِي السَّمَاءِ وَهُوَ السَّمِيعُ الْعَلِيمُ",
                "ด้วยพระนามของอัลลอฮ์ ซึ่งไม่มีสิ่งใดในแผ่นดินและชั้นฟ้าจะทำอันตรายได้",
                3,
                "https://www.hisnmuslim.com/audio/ar/86.mp3"
            ));
        }
        return list;
    }

    public static List<DuaItem> getDuasList(Context ctx) {
        List<DuaItem> list = new ArrayList<>();
        try {
            JSONObject root = loadRoot(ctx);
            JSONArray arr = root.optJSONArray("duas");
            if (arr != null) {
                for (int i = 0; i < arr.length(); i++) {
                    JSONObject o = arr.optJSONObject(i);
                    if (o == null) continue;
                    list.add(new DuaItem(
                        o.optString("cat", "ดุอาอ์ศอเฮียะฮ์"),
                        o.optString("title", ""),
                        o.optString("ar", ""),
                        o.optString("th", ""),
                        o.optString("source", "ศอเฮียะฮ์"),
                        o.optString("audio", "")
                    ));
                }
            }
        } catch (Exception ignored) {}

        if (list.isEmpty()) {
            list.add(new DuaItem(
                "กิจวัตรประจำวัน",
                "ดุอาอ์ออกจากบ้าน",
                "بِسْمِ اللَّهِ، تَوَكَّلْتُ عَلَى اللَّهِ، وَلَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ",
                "ด้วยพระนามของอัลลอฮ์ ข้าพระองค์ขอมอบหมายต่ออัลลอฮ์",
                "อบูดาวูด 5095 · ศอเฮียะฮ์",
                "https://www.hisnmuslim.com/audio/ar/16.mp3"
            ));
        }
        return list;
    }
}
