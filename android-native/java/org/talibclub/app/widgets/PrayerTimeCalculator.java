package org.talibclub.app.widgets;

import java.util.Calendar;
import java.util.Locale;
import java.util.TimeZone;

/**
 * Offline astronomical Prayer Times calculator (Thailand Chularatchamontri / Singapore 20°/18°),
 * Qibla bearing calculator, and Thai Hijri Date formatter.
 */
public final class PrayerTimeCalculator {

    public static final double KAABA_LAT = 21.422487;
    public static final double KAABA_LNG = 39.826206;

    // Thailand / Singapore standard angles: Fajr 20°, Isha 18°, Shafi'i Asr (shadow factor = 1)
    private static final double FAJR_ANGLE = 20.0;
    private static final double ISHA_ANGLE = 18.0;

    private static final String[] HIJRI_MONTHS_TH = {
        "มุฮัรรอม", "เศาะฟัร", "เราะบีอุลเอาวัล", "เราะบีอุษษานี",
        "ญุมาดัลอูลา", "ญุมาดัลอาคิเราะฮ์", "เราะญับ", "ชะอ์บาน",
        "เราะมะฎอน", "เชาวาล", "ซุลกิอ์ดะฮ์", "ซุลฮิจญะฮ์"
    };

    public static final String[] PRAYER_NAMES_TH = {
        "ฟัจญ์ริ", "ซุฮ์ริ", "อัศริ", "มัฆริบ", "อิชาอ์"
    };

    public static final class DayTimes {
        public final int[] minutes; // 5 prayers in minutes since midnight [Fajr, Dhuhr, Asr, Maghrib, Isha]
        public final int nextIndex; // 0..4
        public final int minutesUntilNext;
        public final boolean nextIsTomorrow;

        public DayTimes(int[] minutes, int nextIndex, int minutesUntilNext, boolean nextIsTomorrow) {
            this.minutes = minutes;
            this.nextIndex = nextIndex;
            this.minutesUntilNext = minutesUntilNext;
            this.nextIsTomorrow = nextIsTomorrow;
        }
    }

    private PrayerTimeCalculator() {}

    public static DayTimes calculateForToday(double lat, double lng) {
        Calendar now = Calendar.getInstance();
        int[] mins = calculateMinutes(now, lat, lng);
        int currentMin = now.get(Calendar.HOUR_OF_DAY) * 60 + now.get(Calendar.MINUTE);

        int nextIdx = 0;
        int diff = 0;
        boolean tomorrow = false;

        boolean found = false;
        for (int i = 0; i < 5; i++) {
            if (mins[i] > currentMin) {
                nextIdx = i;
                diff = mins[i] - currentMin;
                found = true;
                break;
            }
        }
        if (!found) {
            nextIdx = 0;
            tomorrow = true;
            Calendar tom = (Calendar) now.clone();
            tom.add(Calendar.DAY_OF_YEAR, 1);
            int[] tomMins = calculateMinutes(tom, lat, lng);
            diff = (24 * 60 - currentMin) + tomMins[0];
        }
        return new DayTimes(mins, nextIdx, diff, tomorrow);
    }

    public static int[] calculateMinutes(Calendar cal, double lat, double lng) {
        int year = cal.get(Calendar.YEAR);
        int month = cal.get(Calendar.MONTH) + 1;
        int day = cal.get(Calendar.DAY_OF_MONTH);
        TimeZone tz = cal.getTimeZone();
        double tzHours = tz.getOffset(cal.getTimeInMillis()) / 3600000.0;

        double jd = julianDate(year, month, day) - lng / (15.0 * 24.0);
        double d = jd - 2451545.0;

        // Solar position
        double g = fixAngle(357.529 + 0.98560028 * d);
        double q = fixAngle(280.459 + 0.98564736 * d);
        double L = fixAngle(q + 1.915 * dsin(g) + 0.020 * dsin(2 * g));
        double e = 23.439 - 0.00000036 * d;
        double ra = darctan2(dcos(e) * dsin(L), dcos(L)) / 15.0;
        double decl = darcsin(dsin(e) * dsin(L));
        double eqt = q / 15.0 - fixHour(ra);

        double dhuhr = 12.0 + tzHours - lng / 15.0 - eqt + (2.0 / 60.0); // +2 min safety buffer
        double fajr = dhuhr - hourAngle(FAJR_ANGLE, lat, decl);
        double maghrib = dhuhr + hourAngle(0.833, lat, decl);
        double isha = dhuhr + hourAngle(ISHA_ANGLE, lat, decl);

        // Shafi'i Asr (shadow factor = 1)
        double asrAngle = -darccot(1.0 + dtan(Math.abs(lat - decl)));
        double asr = dhuhr + hourAngle(asrAngle, lat, decl);

        return new int[] {
            toMinutes(fajr),
            toMinutes(dhuhr),
            toMinutes(asr),
            toMinutes(maghrib),
            toMinutes(isha)
        };
    }

    public static int calculateQiblaBearing(double lat, double lng) {
        double phi1 = Math.toRadians(lat);
        double phi2 = Math.toRadians(KAABA_LAT);
        double dLambda = Math.toRadians(KAABA_LNG - lng);
        double y = Math.sin(dLambda);
        double x = Math.cos(phi1) * Math.tan(phi2) - Math.sin(phi1) * Math.cos(dLambda);
        double deg = Math.toDegrees(Math.atan2(y, x));
        return (int) Math.round((deg + 360.0) % 360.0);
    }

    public static String formatMinutes(int totalMinutes) {
        int m = ((totalMinutes % 1440) + 1440) % 1440;
        return String.format(Locale.US, "%02d:%02d", m / 60, m % 60);
    }

    public static String formatCountdownTh(int diffMinutes) {
        int h = diffMinutes / 60;
        int m = diffMinutes % 60;
        if (h > 0 && m > 0) return "อีก " + h + " ชม. " + m + " นาที";
        if (h > 0) return "อีก " + h + " ชม.";
        return "อีก " + Math.max(1, m) + " นาที";
    }

    /**
     * Kuwaity/Tabular Hijri conversion with user-configurable +/- day offset.
     * Overload accepts lat/lng so the Hijri day rolls over at Maghrib (sunset), not midnight.
     */
    public static String formatHijriDateTh(int dayOffset) {
        return formatHijriDateTh(dayOffset, Double.NaN, Double.NaN);
    }

    public static String formatHijriDateTh(int dayOffset, double lat, double lng) {
        Calendar cal = Calendar.getInstance();
        int maghribShift = 0;
        if (!Double.isNaN(lat) && !Double.isNaN(lng)) {
            int[] mins = calculateMinutes(cal, lat, lng);
            int curMin = cal.get(Calendar.HOUR_OF_DAY) * 60 + cal.get(Calendar.MINUTE);
            if (curMin >= mins[3]) {
                maghribShift = 1;
            }
        }
        cal.add(Calendar.DAY_OF_MONTH, dayOffset + maghribShift);
        int year = cal.get(Calendar.YEAR);
        int month = cal.get(Calendar.MONTH) + 1;
        int day = cal.get(Calendar.DAY_OF_MONTH);

        int jd = (int) Math.floor(julianDate(year, month, day) + 0.5);
        int l = jd - 1948440 + 10632;
        int n = (l - 1) / 10631;
        l = l - 10631 * n + 354;
        int j = ((10985 - l) / 5316) * ((50 * l) / 17719) + (l / 5670) * ((43 * l) / 15238);
        l = l - ((30 - j) / 15) * ((17719 * j) / 50) - (j / 16) * ((15238 * j) / 43) + 29;
        int hMonth = (24 * l) / 709;
        int hDay = l - (709 * hMonth) / 24;
        int hYear = 30 * n + j - 30;

        String monthName = (hMonth >= 1 && hMonth <= 12) ? HIJRI_MONTHS_TH[hMonth - 1] : "";
        return hDay + " " + monthName + " " + hYear + " ฮ.ศ.";
    }

    private static int toMinutes(double hours) {
        if (Double.isNaN(hours) || Double.isInfinite(hours)) return 0;
        int total = (int) Math.round(fixHour(hours) * 60.0);
        return ((total % 1440) + 1440) % 1440;
    }

    private static double hourAngle(double angle, double lat, double decl) {
        double cosH = (-dsin(angle) - dsin(lat) * dsin(decl)) / (dcos(lat) * dcos(decl));
        cosH = Math.max(-1.0, Math.min(1.0, cosH));
        return Math.toDegrees(Math.acos(cosH)) / 15.0;
    }

    private static double julianDate(int y, int m, int d) {
        if (m <= 2) {
            y -= 1;
            m += 12;
        }
        int A = y / 100;
        int B = 2 - A + A / 4;
        return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + B - 1524.5;
    }

    private static double dsin(double d) { return Math.sin(Math.toRadians(d)); }
    private static double dcos(double d) { return Math.cos(Math.toRadians(d)); }
    private static double dtan(double d) { return Math.tan(Math.toRadians(d)); }
    private static double darcsin(double x) { return Math.toDegrees(Math.asin(x)); }
    private static double darctan2(double y, double x) { return Math.toDegrees(Math.atan2(y, x)); }
    private static double darccot(double x) { return Math.toDegrees(Math.atan(1.0 / x)); }
    private static double fixAngle(double a) { a = a - 360.0 * Math.floor(a / 360.0); return a < 0 ? a + 360.0 : a; }
    private static double fixHour(double a) { a = a - 24.0 * Math.floor(a / 24.0); return a < 0 ? a + 24.0 : a; }
}
