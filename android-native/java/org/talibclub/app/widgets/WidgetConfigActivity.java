package org.talibclub.app.widgets;

import android.Manifest;
import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.widget.EditText;
import android.widget.Switch;
import android.widget.TextView;
import android.widget.Toast;

import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;

import org.talibclub.app.R;

/**
 * Modern visual customization screen for Talib Club Android Home Screen Widgets:
 * Live preview card + 5 aesthetic theme swatch cards + Adhan toggle + Hijri offset + GPS.
 */
public class WidgetConfigActivity extends Activity {

    private static final int REQ_PERMS = 7501;
    private int appWidgetId = AppWidgetManager.INVALID_APPWIDGET_ID;
    private String selectedTheme;

    private TextView locStatus;
    private TextView hijriPreview;
    private TextView alarmStatus;
    private TextView pre0, pre5, pre10, pre15, pre30;
    private TextView sndSoft, sndMishary, sndNotif, sndVibrate, sndSilent;
    private TextView tbAuto, tb33, tb100, tb500;
    private View previewBox;
    private View previewInner;
    private TextView prevHijri;
    private TextView prevCity;
    private TextView prevNext;
    private TextView prevSub;
    private TextView prevBadge;
    private Switch adhanSwitch;
    private EditText tasbihTargetInput;
    private EditText habitTitleInput;
    private EditText habitTargetInput;

    private View cardAlabaster, cardEmerald, cardSand, cardDark, cardGlass;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_widget_config);

        setResult(RESULT_CANCELED);
        Intent intent = getIntent();
        Bundle extras = intent != null ? intent.getExtras() : null;
        if (extras != null) {
            appWidgetId = extras.getInt(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID);
        }

        selectedTheme = WidgetPrefs.getThemeForWidget(this, appWidgetId);

        previewBox = findViewById(R.id.cfg_preview_box);
        previewInner = findViewById(R.id.cfg_prev_inner);
        prevHijri = findViewById(R.id.cfg_prev_hijri);
        prevCity = findViewById(R.id.cfg_prev_city);
        prevNext = findViewById(R.id.cfg_prev_next);
        prevSub = findViewById(R.id.cfg_prev_sub);
        prevBadge = findViewById(R.id.cfg_prev_badge);

        cardAlabaster = findViewById(R.id.cfg_card_alabaster);
        cardEmerald = findViewById(R.id.cfg_card_emerald);
        cardSand = findViewById(R.id.cfg_card_sand);
        cardDark = findViewById(R.id.cfg_card_dark);
        cardGlass = findViewById(R.id.cfg_card_glass);

        cardAlabaster.setOnClickListener(v -> selectTheme(WidgetPrefs.THEME_ALABASTER));
        cardEmerald.setOnClickListener(v -> selectTheme(WidgetPrefs.THEME_EMERALD));
        cardSand.setOnClickListener(v -> selectTheme(WidgetPrefs.THEME_SAND));
        cardDark.setOnClickListener(v -> selectTheme(WidgetPrefs.THEME_DARK));
        cardGlass.setOnClickListener(v -> selectTheme(WidgetPrefs.THEME_GLASS));

        adhanSwitch = findViewById(R.id.cfg_adhan_switch);
        adhanSwitch.setChecked(WidgetPrefs.isAdhanEnabled(this));
        adhanSwitch.setOnCheckedChangeListener((btn, checked) -> {
            WidgetPrefs.setAdhanEnabled(this, checked);
            updateSoundModePillStyles();
            refreshPreviews();
        });

        sndSoft = findViewById(R.id.cfg_snd_soft);
        sndMishary = findViewById(R.id.cfg_snd_mishary);
        sndNotif = findViewById(R.id.cfg_snd_notif);
        sndVibrate = findViewById(R.id.cfg_snd_vibrate);
        sndSilent = findViewById(R.id.cfg_snd_silent);
        sndSoft.setOnClickListener(v -> selectSoundMode(WidgetPrefs.SOUND_ADHAN_SOFT));
        sndMishary.setOnClickListener(v -> selectSoundMode(WidgetPrefs.SOUND_ADHAN_MISHARY));
        sndNotif.setOnClickListener(v -> selectSoundMode(WidgetPrefs.SOUND_NOTIFICATION));
        sndVibrate.setOnClickListener(v -> selectSoundMode(WidgetPrefs.SOUND_VIBRATE));
        sndSilent.setOnClickListener(v -> selectSoundMode(WidgetPrefs.SOUND_SILENT));

        findViewById(R.id.cfg_test_alert_btn).setOnClickListener(v -> {
            WidgetPrefs.setAdhanEnabled(this, adhanSwitch.isChecked());
            if (Build.VERSION.SDK_INT >= 33 &&
                ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                ActivityCompat.requestPermissions(this, new String[] { Manifest.permission.POST_NOTIFICATIONS }, REQ_PERMS);
                Toast.makeText(this, "กรุณากดอนุญาตการแจ้งเตือน แล้วกดทดสอบอีกครั้ง", Toast.LENGTH_SHORT).show();
                return;
            }
            AdhanAlarmReceiver.triggerTestAlert(this);
        });

        hijriPreview = findViewById(R.id.cfg_hijri_preview);
        locStatus = findViewById(R.id.cfg_loc_status);
        alarmStatus = findViewById(R.id.cfg_alarm_status);
        pre0 = findViewById(R.id.cfg_pre_0);
        pre5 = findViewById(R.id.cfg_pre_5);
        pre10 = findViewById(R.id.cfg_pre_10);
        pre15 = findViewById(R.id.cfg_pre_15);
        pre30 = findViewById(R.id.cfg_pre_30);
        pre0.setOnClickListener(v -> selectPreMinutes(0));
        pre5.setOnClickListener(v -> selectPreMinutes(5));
        pre10.setOnClickListener(v -> selectPreMinutes(10));
        pre15.setOnClickListener(v -> selectPreMinutes(15));
        pre30.setOnClickListener(v -> selectPreMinutes(30));

        tbAuto = findViewById(R.id.cfg_tb_auto);
        tb33 = findViewById(R.id.cfg_tb_33);
        tb100 = findViewById(R.id.cfg_tb_100);
        tb500 = findViewById(R.id.cfg_tb_500);
        tasbihTargetInput = findViewById(R.id.cfg_tasbih_target);
        int curTbTarget = WidgetPrefs.getTasbihCustomTarget(this);
        tasbihTargetInput.setText(curTbTarget > 0 ? String.valueOf(curTbTarget) : "");
        tbAuto.setOnClickListener(v -> selectTasbihTarget(0));
        tb33.setOnClickListener(v -> selectTasbihTarget(33));
        tb100.setOnClickListener(v -> selectTasbihTarget(100));
        tb500.setOnClickListener(v -> selectTasbihTarget(500));

        habitTitleInput = findViewById(R.id.cfg_habit_title);
        habitTargetInput = findViewById(R.id.cfg_habit_target);
        habitTitleInput.setText(WidgetPrefs.getHabitTitle(this));
        habitTargetInput.setText(String.valueOf(WidgetPrefs.getHabitTarget(this)));

        findViewById(R.id.cfg_hijri_minus).setOnClickListener(v -> {
            WidgetPrefs.setHijriOffset(this, WidgetPrefs.getHijriOffset(this) - 1);
            refreshPreviews();
        });
        findViewById(R.id.cfg_hijri_plus).setOnClickListener(v -> {
            WidgetPrefs.setHijriOffset(this, WidgetPrefs.getHijriOffset(this) + 1);
            refreshPreviews();
        });
        findViewById(R.id.cfg_gps_btn).setOnClickListener(v -> requestLocationAndRefresh());

        TextView saveBtn = findViewById(R.id.cfg_save_btn);
        TextView saveAllBtn = findViewById(R.id.cfg_save_all_btn);
        if (appWidgetId == AppWidgetManager.INVALID_APPWIDGET_ID) {
            saveBtn.setText("บันทึกธีมให้ทุกวิดเจ็ต");
            saveAllBtn.setVisibility(View.GONE);
        }

        saveBtn.setOnClickListener(v -> saveAndFinish(false));
        saveAllBtn.setOnClickListener(v -> saveAndFinish(true));

        selectTheme(selectedTheme);
        updatePrePillStyles();
        updateSoundModePillStyles();
        updateTasbihPillStyles(curTbTarget);
    }

    private void selectTasbihTarget(int target) {
        WidgetPrefs.setTasbihCustomTarget(this, target);
        tasbihTargetInput.setText(target > 0 ? String.valueOf(target) : "");
        updateTasbihPillStyles(target);
    }

    private void updateTasbihPillStyles(int target) {
        int[] vals = { 0, 33, 100, 500 };
        TextView[] views = { tbAuto, tb33, tb100, tb500 };
        for (int i = 0; i < vals.length; i++) {
            boolean active = (vals[i] == target);
            views[i].setBackgroundResource(active ? R.drawable.widget_btn_primary : R.drawable.cfg_btn_outline);
            views[i].setTextColor(active ? Color.WHITE : Color.parseColor("#1B2622"));
        }
    }

    private void selectSoundMode(String mode) {
        WidgetPrefs.setAlertSoundMode(this, mode);
        adhanSwitch.setChecked(!WidgetPrefs.SOUND_SILENT.equals(mode));
        updateSoundModePillStyles();
        refreshPreviews();
    }

    private void updateSoundModePillStyles() {
        String cur = WidgetPrefs.getAlertSoundMode(this);
        String[] modes = {
            WidgetPrefs.SOUND_ADHAN_SOFT,
            WidgetPrefs.SOUND_ADHAN_MISHARY,
            WidgetPrefs.SOUND_NOTIFICATION,
            WidgetPrefs.SOUND_VIBRATE,
            WidgetPrefs.SOUND_SILENT
        };
        TextView[] views = { sndSoft, sndMishary, sndNotif, sndVibrate, sndSilent };
        for (int i = 0; i < modes.length; i++) {
            boolean active = modes[i].equals(cur);
            views[i].setBackgroundResource(active ? R.drawable.widget_btn_primary : R.drawable.cfg_btn_outline);
            views[i].setTextColor(active ? Color.WHITE : Color.parseColor("#1B2622"));
        }
    }

    private void saveAndFinish(boolean applyAll) {
        if (applyAll || appWidgetId == AppWidgetManager.INVALID_APPWIDGET_ID) {
            WidgetPrefs.setThemeForAllWidgets(this, selectedTheme);
        } else {
            WidgetPrefs.setThemeForWidget(this, appWidgetId, selectedTheme);
        }
        WidgetPrefs.setAdhanEnabled(this, adhanSwitch.isChecked());
        int parsedTbTarget = 0;
        try {
            String tbStr = tasbihTargetInput.getText().toString().trim();
            if (!tbStr.isEmpty()) parsedTbTarget = Integer.parseInt(tbStr);
        } catch (Exception ignored) {}
        WidgetPrefs.setTasbihCustomTarget(this, parsedTbTarget);

        int parsedTarget = 0;
        try {
            String tStr = habitTargetInput.getText().toString().trim();
            if (!tStr.isEmpty()) parsedTarget = Integer.parseInt(tStr);
        } catch (Exception ignored) {}
        WidgetPrefs.setHabitConfig(this, habitTitleInput.getText().toString(), parsedTarget);
        WidgetPrefs.refreshFromLastKnownLocation(this);
        AdhanScheduler.scheduleNextPrayer(this);

        PrayerWidgetWideProvider.updateAll(this);
        PrayerWidgetCompactProvider.updateAll(this);
        AdhkarWidgetProvider.updateAllStyles(this);
        DuaWidgetProvider.updateAll(this);
        QuickDockWidgetProvider.updateAll(this);
        QuickDockFiveWidgetProvider.updateAll(this);
        LatestFeedWidgetProvider.updateAll(this);
        ReadingStreakWidgetProvider.updateAll(this);
        TasbihWidgetProvider.updateAll(this);
        HabitCounterWidgetProvider.updateAll(this);

        if (appWidgetId != AppWidgetManager.INVALID_APPWIDGET_ID) {
            Intent result = new Intent();
            result.putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, appWidgetId);
            setResult(RESULT_OK, result);
        }
        String msg = (applyAll || appWidgetId == AppWidgetManager.INVALID_APPWIDGET_ID)
            ? "ใช้ธีมนี้กับทุกวิดเจ็ตแล้ว"
            : "บันทึกธีมเฉพาะวิดเจ็ตนี้แล้ว";
        Toast.makeText(this, msg, Toast.LENGTH_SHORT).show();
        finish();
    }

    private void selectPreMinutes(int mins) {
        WidgetPrefs.setPreAlertMinutes(this, mins);
        AdhanScheduler.scheduleNextPrayer(this);
        updatePrePillStyles();
        refreshPreviews();
    }

    private void updatePrePillStyles() {
        int cur = WidgetPrefs.getPreAlertMinutes(this);
        int[] vals = { 0, 5, 10, 15, 30 };
        TextView[] views = { pre0, pre5, pre10, pre15, pre30 };
        for (int i = 0; i < vals.length; i++) {
            boolean active = (vals[i] == cur);
            views[i].setBackgroundResource(active ? R.drawable.widget_btn_primary : R.drawable.cfg_btn_outline);
            views[i].setTextColor(active ? Color.WHITE : Color.parseColor("#1B2622"));
        }
    }

    private void selectTheme(String theme) {
        selectedTheme = theme;
        cardAlabaster.setBackgroundResource(WidgetPrefs.THEME_ALABASTER.equals(theme) ? R.drawable.cfg_swatch_selected : R.drawable.cfg_card);
        cardEmerald.setBackgroundResource(WidgetPrefs.THEME_EMERALD.equals(theme) ? R.drawable.cfg_swatch_selected : R.drawable.cfg_card);
        cardSand.setBackgroundResource(WidgetPrefs.THEME_SAND.equals(theme) ? R.drawable.cfg_swatch_selected : R.drawable.cfg_card);
        cardDark.setBackgroundResource(WidgetPrefs.THEME_DARK.equals(theme) ? R.drawable.cfg_swatch_selected : R.drawable.cfg_card);
        cardGlass.setBackgroundResource(WidgetPrefs.THEME_GLASS.equals(theme) ? R.drawable.cfg_swatch_selected : R.drawable.cfg_card);
        refreshPreviews();
    }

    private void refreshPreviews() {
        WidgetThemeHelper.Palette p = WidgetThemeHelper.resolveForTheme(selectedTheme);
        previewBox.setBackgroundResource(p.bgRes);
        previewInner.setBackgroundResource(p.innerCardRes);

        double lat = WidgetPrefs.getLat(this);
        double lng = WidgetPrefs.getLng(this);
        int offset = WidgetPrefs.getHijriOffset(this);
        String hijri = PrayerTimeCalculator.formatHijriDateTh(offset, lat, lng);
        String offsetLabel = offset == 0 ? "ปกติ" : (offset > 0 ? "+" + offset + " วัน" : offset + " วัน");
        hijriPreview.setText(hijri + " (" + offsetLabel + ")");

        String city = WidgetPrefs.getCity(this);
        int qibla = PrayerTimeCalculator.calculateQiblaBearing(lat, lng);
        PrayerTimeCalculator.DayTimes dt = PrayerTimeCalculator.calculateForToday(lat, lng);

        locStatus.setText(city);
        if (alarmStatus != null) {
            alarmStatus.setText(AdhanScheduler.getScheduledStatusTh(this));
        }

        prevHijri.setText(hijri);
        prevHijri.setTextColor(p.accent);
        prevCity.setText(city);
        prevCity.setTextColor(p.textSecondary);
        prevNext.setText(PrayerTimeCalculator.PRAYER_NAMES_TH[dt.nextIndex] + " · " + PrayerTimeCalculator.formatMinutes(dt.minutes[dt.nextIndex]));
        prevNext.setTextColor(p.textPrimary);
        prevSub.setText(PrayerTimeCalculator.formatCountdownTh(dt.minutesUntilNext));
        prevSub.setTextColor(p.accent);

        boolean soundOn = adhanSwitch.isChecked();
        prevBadge.setText(soundOn ? "เสียง: เปิด" : "เสียง: ปิด");
        prevBadge.setBackgroundResource(soundOn ? R.drawable.widget_btn_primary : p.pillBgRes);
        prevBadge.setTextColor(soundOn ? Color.WHITE : p.textSecondary);
    }

    private void requestLocationAndRefresh() {
        boolean hasLoc = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
        boolean needNotif = Build.VERSION.SDK_INT >= 33 &&
            ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED;

        if (!hasLoc || needNotif) {
            if (Build.VERSION.SDK_INT >= 33) {
                ActivityCompat.requestPermissions(this, new String[] {
                    Manifest.permission.ACCESS_COARSE_LOCATION,
                    Manifest.permission.ACCESS_FINE_LOCATION,
                    Manifest.permission.POST_NOTIFICATIONS
                }, REQ_PERMS);
            } else {
                ActivityCompat.requestPermissions(this, new String[] {
                    Manifest.permission.ACCESS_COARSE_LOCATION,
                    Manifest.permission.ACCESS_FINE_LOCATION
                }, REQ_PERMS);
            }
            return;
        }
        boolean ok = WidgetPrefs.refreshFromLastKnownLocation(this);
        refreshPreviews();
        Toast.makeText(this, ok ? "อัปเดตตำแหน่ง GPS เรียบร้อย" : "ใช้ตำแหน่งล่าสุดที่มีอยู่", Toast.LENGTH_SHORT).show();
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQ_PERMS) {
            WidgetPrefs.refreshFromLastKnownLocation(this);
            refreshPreviews();
        }
    }
}
