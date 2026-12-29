import fs from "node:fs"
import path from "node:path"
import { AUTHENTIC_DUAS, ADHKAR_EDITIONS, DUA_CATEGORIES, getAdhkarByEdition } from "../src/data/duas.js"
import { getDuaAudioUrl } from "../src/data/duaAudio.js"

/**
 * Copies android-native/ Java sources + XML resources into the generated Capacitor
 * android/ project and registers the 4 Home Screen Widgets, AdhanAlarmReceiver,
 * WidgetConfigActivity, and required permissions in AndroidManifest.xml.
 */
const ROOT = process.cwd()
const SRC_DIR = path.join(ROOT, "android-native")
const ANDROID_MAIN = path.join(ROOT, "android", "app", "src", "main")
const MANIFEST_PATH = path.join(ANDROID_MAIN, "AndroidManifest.xml")

function copyRecursive(src, dest) {
  if (!fs.existsSync(src)) return
  fs.mkdirSync(dest, { recursive: true })
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name)
    const d = path.join(dest, entry.name)
    if (entry.isDirectory()) {
      copyRecursive(s, d)
    } else {
      fs.copyFileSync(s, d)
    }
  }
}

if (!fs.existsSync(MANIFEST_PATH)) {
  console.error("AndroidManifest.xml not found at", MANIFEST_PATH)
  process.exit(1)
}

copyRecursive(path.join(SRC_DIR, "java"), path.join(ANDROID_MAIN, "java"))
copyRecursive(path.join(SRC_DIR, "res"), path.join(ANDROID_MAIN, "res"))

// Generate res/raw/adhkar_data.json directly from src/data/duas.js (all 5 editions + all Shamela duas)
const rawDir = path.join(ANDROID_MAIN, "res", "raw")
fs.mkdirSync(rawDir, { recursive: true })
const catLabels = Object.fromEntries(DUA_CATEGORIES.map((c) => [c.id, c.label]))
const editionsPayload = {}
for (const ed of ADHKAR_EDITIONS) {
  const mapList = (list) =>
    list.map((d) => ({
      title: d.title || "",
      ar: d.ar || "",
      th: d.th || "",
      count: Number(d.count || 1),
      audio: getDuaAudioUrl(d.id),
    }))
  editionsPayload[ed.id] = {
    label: ed.label,
    morning: mapList(getAdhkarByEdition("morning", ed.id)),
    evening: mapList(getAdhkarByEdition("evening", ed.id)),
  }
}
const duasPayload = AUTHENTIC_DUAS.filter((d) => d.category !== "morning_evening").map((d) => ({
  cat: catLabels[d.category] || "ดุอาอ์ศอเฮียะฮ์",
  title: d.title || "",
  ar: d.ar || "",
  th: d.th || "",
  source: d.source || d.grade || "ศอเฮียะฮ์",
  audio: getDuaAudioUrl(d.id),
}))
fs.writeFileSync(
  path.join(rawDir, "adhkar_data.json"),
  JSON.stringify({ editions: editionsPayload, duas: duasPayload }),
  "utf8"
)
console.log(
  `✓ Generated res/raw/adhkar_data.json (${Object.keys(editionsPayload).length} editions, ${duasPayload.length} authentic duas)`
)

let manifest = fs.readFileSync(MANIFEST_PATH, "utf8")

const PERMISSIONS = [
  "android.permission.ACCESS_COARSE_LOCATION",
  "android.permission.ACCESS_FINE_LOCATION",
  "android.permission.POST_NOTIFICATIONS",
  "android.permission.RECEIVE_BOOT_COMPLETED",
  "android.permission.SCHEDULE_EXACT_ALARM",
  "android.permission.USE_EXACT_ALARM",
  "android.permission.WAKE_LOCK",
  "android.permission.VIBRATE",
]

for (const perm of PERMISSIONS) {
  if (!manifest.includes(perm)) {
    manifest = manifest.replace(
      "<application",
      `    <uses-permission android:name="${perm}" />\n\n    <application`
    )
  }
}

const COMPONENTS_MARKER = "<!-- TALIB_NATIVE_WIDGETS -->"
if (!manifest.includes(COMPONENTS_MARKER)) {
  const componentsXml = `
        ${COMPONENTS_MARKER}
        <activity
            android:name=".widgets.WidgetConfigActivity"
            android:exported="true"
            android:label="ตั้งค่าวิดเจ็ต Talib Club"
            android:theme="@android:style/Theme.Material.Light.NoActionBar">
            <intent-filter>
                <action android:name="android.appwidget.action.APPWIDGET_CONFIGURE" />
            </intent-filter>
        </activity>

        <activity
            android:name=".widgets.QiblaCompassActivity"
            android:exported="true"
            android:label="เข็มทิศกิบลัต Talib Club"
            android:screenOrientation="portrait"
            android:theme="@android:style/Theme.Material.Light.NoActionBar" />

        <receiver
            android:name=".widgets.PrayerWidgetWideProvider"
            android:exported="true"
            android:label="Talib · เวลาละหมาด &amp; กิบลัต (4×2)">
            <intent-filter>
                <action android:name="android.appwidget.action.APPWIDGET_UPDATE" />
                <action android:name="org.talibclub.app.WIDGET_TOGGLE_ADHAN" />
                <action android:name="org.talibclub.app.WIDGET_REFRESH_LOC" />
            </intent-filter>
            <meta-data
                android:name="android.appwidget.provider"
                android:resource="@xml/widget_prayer_wide_info" />
        </receiver>

        <receiver
            android:name=".widgets.PrayerWidgetCompactProvider"
            android:exported="true"
            android:label="Talib · เวลาละหมาดมินิมอล (2×2)">
            <intent-filter>
                <action android:name="android.appwidget.action.APPWIDGET_UPDATE" />
            </intent-filter>
            <meta-data
                android:name="android.appwidget.provider"
                android:resource="@xml/widget_prayer_compact_info" />
        </receiver>

        <receiver
            android:name=".widgets.AdhkarWidgetProvider"
            android:exported="true"
            android:label="Talib · อัซการ์เช้า–เย็น (4×2)">
            <intent-filter>
                <action android:name="android.appwidget.action.APPWIDGET_UPDATE" />
                <action android:name="org.talibclub.app.ADHKAR_NEXT" />
                <action android:name="org.talibclub.app.ADHKAR_PREV" />
                <action android:name="org.talibclub.app.ADHKAR_TAP" />
                <action android:name="org.talibclub.app.ADHKAR_CYCLE_EDITION" />
                <action android:name="org.talibclub.app.ADHKAR_PLAY_AUDIO" />
            </intent-filter>
            <meta-data
                android:name="android.appwidget.provider"
                android:resource="@xml/widget_adhkar_info" />
        </receiver>

        <receiver
            android:name=".widgets.DuaWidgetProvider"
            android:exported="true"
            android:label="Talib · ดุอาอ์ศอเฮียะฮ์ประจำวัน (4×2)">
            <intent-filter>
                <action android:name="android.appwidget.action.APPWIDGET_UPDATE" />
                <action android:name="org.talibclub.app.DUA_NEXT" />
                <action android:name="org.talibclub.app.DUA_PLAY_AUDIO" />
            </intent-filter>
            <meta-data
                android:name="android.appwidget.provider"
                android:resource="@xml/widget_dua_info" />
        </receiver>

        <receiver
            android:name=".widgets.QuickDockWidgetProvider"
            android:exported="true"
            android:label="Talib · ทางลัดคลังความรู้ (4×1)">
            <intent-filter>
                <action android:name="android.appwidget.action.APPWIDGET_UPDATE" />
            </intent-filter>
            <meta-data
                android:name="android.appwidget.provider"
                android:resource="@xml/widget_quick_dock_info" />
        </receiver>

        <receiver
            android:name=".widgets.LatestFeedWidgetProvider"
            android:exported="true"
            android:label="Talib · บทความ &amp; วารสารล่าสุด (4×2)">
            <intent-filter>
                <action android:name="android.appwidget.action.APPWIDGET_UPDATE" />
                <action android:name="org.talibclub.app.FEED_REFRESH" />
            </intent-filter>
            <meta-data
                android:name="android.appwidget.provider"
                android:resource="@xml/widget_latest_feed_info" />
        </receiver>

        <receiver
            android:name=".widgets.ReadingStreakWidgetProvider"
            android:exported="true"
            android:label="Talib · สตรีคการอ่าน &amp; อ่านต่อ (2×2)">
            <intent-filter>
                <action android:name="android.appwidget.action.APPWIDGET_UPDATE" />
            </intent-filter>
            <meta-data
                android:name="android.appwidget.provider"
                android:resource="@xml/widget_reading_streak_info" />
        </receiver>

        <receiver
            android:name=".widgets.TasbihWidgetProvider"
            android:exported="true"
            android:label="Talib · ซิกรุลลอฮ์ / ตัสบีฮ์ (2×2)">
            <intent-filter>
                <action android:name="android.appwidget.action.APPWIDGET_UPDATE" />
                <action android:name="org.talibclub.app.TASBIH_TAP" />
                <action android:name="org.talibclub.app.TASBIH_RESET" />
                <action android:name="org.talibclub.app.TASBIH_CYCLE" />
            </intent-filter>
            <meta-data
                android:name="android.appwidget.provider"
                android:resource="@xml/widget_tasbih_info" />
        </receiver>

        <receiver
            android:name=".widgets.HabitCounterWidgetProvider"
            android:exported="true"
            android:label="Talib · นับอิบาดะฮ์ / ถือศีลอดชด (2×2)">
            <intent-filter>
                <action android:name="android.appwidget.action.APPWIDGET_UPDATE" />
                <action android:name="org.talibclub.app.HABIT_INC" />
                <action android:name="org.talibclub.app.HABIT_DEC" />
            </intent-filter>
            <meta-data
                android:name="android.appwidget.provider"
                android:resource="@xml/widget_habit_counter_info" />
        </receiver>

        <receiver
            android:name=".widgets.AdhanAlarmReceiver"
            android:exported="true">
            <intent-filter>
                <action android:name="org.talibclub.app.ACTION_PRAYER_ALERT" />
                <action android:name="org.talibclub.app.ACTION_PRE_PRAYER_ALERT" />
                <action android:name="org.talibclub.app.ACTION_STOP_ADHAN" />
                <action android:name="android.intent.action.BOOT_COMPLETED" />
                <action android:name="android.intent.action.TIME_SET" />
            </intent-filter>
        </receiver>
    </application>`

  manifest = manifest.replace("</application>", componentsXml)
}

fs.writeFileSync(MANIFEST_PATH, manifest, "utf8")
console.log("✓ Injected 4 Talib Club Android Native Widgets + AdhanAlarmReceiver into AndroidManifest.xml")

// Add Google Play Services Auth dependency & stamp semantic versionName/versionCode
const APP_GRADLE = path.join(ROOT, "android", "app", "build.gradle")
if (fs.existsSync(APP_GRADLE)) {
  let gradle = fs.readFileSync(APP_GRADLE, "utf8")
  const playAuthDep = "implementation 'com.google.android.gms:play-services-auth:21.2.0'"
  if (!gradle.includes("play-services-auth")) {
    gradle = gradle.replace(
      /dependencies\s*\{/,
      `dependencies {\n    ${playAuthDep}`
    )
    console.log("✓ Added play-services-auth:21.2.0 to android/app/build.gradle")
  }

  const rawVer = String(process.env.APP_VERSION_NAME || "").replace(/^v/i, "").trim()
  if (/^\d+\.\d+(\.\d+)?$/.test(rawVer)) {
    const parts = rawVer.split(".").map((n) => parseInt(n, 10) || 0)
    const versionCode = (parts[0] || 1) * 10000 + (parts[1] || 0) * 100 + (parts[2] || 0)
    gradle = gradle.replace(/versionCode\s+\d+/, `versionCode ${versionCode}`)
    gradle = gradle.replace(/versionName\s+"[^"]*"/, `versionName "${rawVer}"`)
    console.log(`✓ Stamped Android versionName=${rawVer} versionCode=${versionCode}`)
  }

  fs.writeFileSync(APP_GRADLE, gradle, "utf8")
}
