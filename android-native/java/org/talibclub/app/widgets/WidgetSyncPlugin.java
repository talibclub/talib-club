package org.talibclub.app.widgets;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Bridges user reading streak and active book progress from the web app
 * into Android SharedPreferences so the 2x2 Reading Streak Widget stays live.
 */
@CapacitorPlugin(name = "WidgetSync")
public class WidgetSyncPlugin extends Plugin {

    @PluginMethod
    public void syncReadingStats(PluginCall call) {
        int streak = call.getInt("streakCount", 0);
        String bookTitle = call.getString("bookTitle", "");
        int pageNum = call.getInt("pageNum", 0);

        WidgetPrefs.setReadingStats(getContext(), streak, bookTitle, pageNum);
        ReadingStreakWidgetProvider.updateAll(getContext());
        call.resolve();
    }
}
