package org.talibclub.app;

import android.Manifest;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.webkit.WebView;
import android.widget.Toast;

import androidx.activity.OnBackPressedCallback;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;

import com.getcapacitor.BridgeActivity;

import org.talibclub.app.auth.NativeGoogleAuthPlugin;
import org.talibclub.app.widgets.AdhanScheduler;
import org.talibclub.app.widgets.AdhkarWidgetProvider;
import org.talibclub.app.widgets.AppInfoPlugin;
import org.talibclub.app.widgets.DuaWidgetProvider;
import org.talibclub.app.widgets.HabitCounterWidgetProvider;
import org.talibclub.app.widgets.LatestFeedWidgetProvider;
import org.talibclub.app.widgets.PrayerWidgetCompactProvider;
import org.talibclub.app.widgets.PrayerWidgetWideProvider;
import org.talibclub.app.widgets.QuickDockWidgetProvider;
import org.talibclub.app.widgets.ReadingStreakWidgetProvider;
import org.talibclub.app.widgets.TasbihWidgetProvider;
import org.talibclub.app.widgets.WidgetPrefs;
import org.talibclub.app.widgets.WidgetSyncPlugin;

import java.util.ArrayList;
import java.util.List;

public class MainActivity extends BridgeActivity {

    private static final int REQ_STARTUP_PERMS = 7601;
    private long lastBackPressMs = 0L;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(NativeGoogleAuthPlugin.class);
        registerPlugin(WidgetSyncPlugin.class);
        registerPlugin(AppInfoPlugin.class);
        super.onCreate(savedInstanceState);

        setupBackNavigation();
        requestEssentialPermissions();
        syncWidgetsAndAlarms();
        navigateIfTargetPath(getIntent());
    }

    private void setupBackNavigation() {
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView webView = (bridge != null) ? bridge.getWebView() : null;
                if (webView == null) {
                    handleExitConfirmation();
                    return;
                }
                webView.evaluateJavascript(
                    "(function(){ try { return window.__talibHandleNativeBack ? window.__talibHandleNativeBack() : 'fallback'; } catch(e) { return 'fallback'; } })()",
                    value -> {
                        String clean = (value != null) ? value.replace("\"", "").trim() : "fallback";
                        if ("handled".equals(clean)) {
                            return;
                        }
                        if ("fallback".equals(clean) && webView.canGoBack()) {
                            webView.goBack();
                            return;
                        }
                        handleExitConfirmation();
                    }
                );
            }
        });
    }

    private void handleExitConfirmation() {
        long now = System.currentTimeMillis();
        if (now - lastBackPressMs < 2000L) {
            moveTaskToBack(true);
        } else {
            lastBackPressMs = now;
            Toast.makeText(this, "กดย้อนกลับอีกครั้งเพื่อออกจากแอป", Toast.LENGTH_SHORT).show();
        }
    }

    @Override
    protected void onNewIntent(android.content.Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        navigateIfTargetPath(intent);
    }

    private void navigateIfTargetPath(android.content.Intent intent) {
        if (intent == null) return;
        String targetPath = intent.getStringExtra("talib_target_path");
        if (targetPath != null && !targetPath.isEmpty() && this.bridge != null && this.bridge.getWebView() != null) {
            final String url = "https://talibclub.org" + (targetPath.startsWith("/") ? targetPath : "/" + targetPath);
            this.bridge.getWebView().post(() -> this.bridge.getWebView().loadUrl(url));
        }
    }

    private void requestEssentialPermissions() {
        List<String> needed = new ArrayList<>();
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_COARSE_LOCATION) != PackageManager.PERMISSION_GRANTED) {
            needed.add(Manifest.permission.ACCESS_COARSE_LOCATION);
        }
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED) {
            needed.add(Manifest.permission.ACCESS_FINE_LOCATION);
        }
        if (Build.VERSION.SDK_INT >= 33 &&
            ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            needed.add(Manifest.permission.POST_NOTIFICATIONS);
        }
        if (!needed.isEmpty()) {
            ActivityCompat.requestPermissions(this, needed.toArray(new String[0]), REQ_STARTUP_PERMS);
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQ_STARTUP_PERMS) {
            syncWidgetsAndAlarms();
        }
    }

    private void syncWidgetsAndAlarms() {
        WidgetPrefs.refreshFromLastKnownLocation(this);
        AdhanScheduler.scheduleNextPrayer(this);
        PrayerWidgetWideProvider.updateAll(this);
        PrayerWidgetCompactProvider.updateAll(this);
        AdhkarWidgetProvider.updateAll(this);
        DuaWidgetProvider.updateAll(this);
        QuickDockWidgetProvider.updateAll(this);
        LatestFeedWidgetProvider.updateAll(this);
        ReadingStreakWidgetProvider.updateAll(this);
        TasbihWidgetProvider.updateAll(this);
        HabitCounterWidgetProvider.updateAll(this);
    }
}
