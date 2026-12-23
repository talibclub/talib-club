package org.talibclub.app.widgets;

import android.Manifest;
import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.widget.Button;
import android.widget.RadioButton;
import android.widget.RadioGroup;
import android.widget.Switch;
import android.widget.TextView;
import android.widget.Toast;

import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;

import org.talibclub.app.R;

/**
 * Native Android Widget Customization Activity:
 * Lets users customize widget theme (Alabaster / Emerald / Dark / Glass),
 * toggle Adhan notification sound, adjust Hijri date offset (-1 / 0 / +1),
 * and refresh GPS location.
 */
public class WidgetConfigActivity extends Activity {

    private static final int REQ_PERMS = 7501;
    private int appWidgetId = AppWidgetManager.INVALID_APPWIDGET_ID;
    private TextView locStatus;
    private TextView hijriPreview;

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

        RadioGroup themeGroup = findViewById(R.id.cfg_theme_group);
        String currentTheme = WidgetPrefs.getTheme(this);
        if (WidgetPrefs.THEME_EMERALD.equals(currentTheme)) {
            ((RadioButton) findViewById(R.id.cfg_theme_emerald)).setChecked(true);
        } else if (WidgetPrefs.THEME_DARK.equals(currentTheme)) {
            ((RadioButton) findViewById(R.id.cfg_theme_dark)).setChecked(true);
        } else if (WidgetPrefs.THEME_GLASS.equals(currentTheme)) {
            ((RadioButton) findViewById(R.id.cfg_theme_glass)).setChecked(true);
        } else {
            ((RadioButton) findViewById(R.id.cfg_theme_alabaster)).setChecked(true);
        }

        Switch adhanSwitch = findViewById(R.id.cfg_adhan_switch);
        adhanSwitch.setChecked(WidgetPrefs.isAdhanEnabled(this));

        hijriPreview = findViewById(R.id.cfg_hijri_preview);
        locStatus = findViewById(R.id.cfg_loc_status);
        refreshPreviews();

        findViewById(R.id.cfg_hijri_minus).setOnClickListener(v -> {
            WidgetPrefs.setHijriOffset(this, WidgetPrefs.getHijriOffset(this) - 1);
            refreshPreviews();
        });
        findViewById(R.id.cfg_hijri_plus).setOnClickListener(v -> {
            WidgetPrefs.setHijriOffset(this, WidgetPrefs.getHijriOffset(this) + 1);
            refreshPreviews();
        });

        findViewById(R.id.cfg_gps_btn).setOnClickListener(v -> requestLocationAndRefresh());

        Button saveBtn = findViewById(R.id.cfg_save_btn);
        saveBtn.setOnClickListener(v -> {
            int checked = themeGroup.getCheckedRadioButtonId();
            if (checked == R.id.cfg_theme_emerald) WidgetPrefs.setTheme(this, WidgetPrefs.THEME_EMERALD);
            else if (checked == R.id.cfg_theme_dark) WidgetPrefs.setTheme(this, WidgetPrefs.THEME_DARK);
            else if (checked == R.id.cfg_theme_glass) WidgetPrefs.setTheme(this, WidgetPrefs.THEME_GLASS);
            else WidgetPrefs.setTheme(this, WidgetPrefs.THEME_ALABASTER);

            WidgetPrefs.setAdhanEnabled(this, adhanSwitch.isChecked());
            WidgetPrefs.refreshFromLastKnownLocation(this);
            AdhanScheduler.scheduleNextPrayer(this);

            // Refresh all 4 widget types immediately
            PrayerWidgetWideProvider.updateAll(this);
            PrayerWidgetCompactProvider.updateAll(this);
            AdhkarWidgetProvider.updateAll(this);
            DuaWidgetProvider.updateAll(this);

            if (appWidgetId != AppWidgetManager.INVALID_APPWIDGET_ID) {
                Intent result = new Intent();
                result.putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, appWidgetId);
                setResult(RESULT_OK, result);
            }
            Toast.makeText(this, "บันทึกการตั้งค่าวิดเจ็ต Talib Club แล้ว", Toast.LENGTH_SHORT).show();
            finish();
        });
    }

    private void refreshPreviews() {
        int offset = WidgetPrefs.getHijriOffset(this);
        String offsetLabel = offset == 0 ? "ปกติ" : (offset > 0 ? "+" + offset + " วัน" : offset + " วัน");
        hijriPreview.setText(PrayerTimeCalculator.formatHijriDateTh(offset) + " (" + offsetLabel + ")");
        locStatus.setText("📍 " + WidgetPrefs.getCity(this) + " · กิบลัต " +
            PrayerTimeCalculator.calculateQiblaBearing(WidgetPrefs.getLat(this), WidgetPrefs.getLng(this)) + "°");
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
