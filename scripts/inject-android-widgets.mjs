import fs from "node:fs"
import path from "node:path"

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

let manifest = fs.readFileSync(MANIFEST_PATH, "utf8")

const PERMISSIONS = [
  "android.permission.ACCESS_COARSE_LOCATION",
  "android.permission.ACCESS_FINE_LOCATION",
  "android.permission.POST_NOTIFICATIONS",
  "android.permission.RECEIVE_BOOT_COMPLETED",
  "android.permission.SCHEDULE_EXACT_ALARM",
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
            </intent-filter>
            <meta-data
                android:name="android.appwidget.provider"
                android:resource="@xml/widget_dua_info" />
        </receiver>

        <receiver
            android:name=".widgets.AdhanAlarmReceiver"
            android:exported="true">
            <intent-filter>
                <action android:name="org.talibclub.app.ACTION_PRAYER_ALERT" />
                <action android:name="android.intent.action.BOOT_COMPLETED" />
                <action android:name="android.intent.action.TIME_SET" />
            </intent-filter>
        </receiver>
    </application>`

  manifest = manifest.replace("</application>", componentsXml)
}

fs.writeFileSync(MANIFEST_PATH, manifest, "utf8")
console.log("✓ Injected 4 Talib Club Android Native Widgets + AdhanAlarmReceiver into AndroidManifest.xml")

// Add Google Play Services Auth dependency for NativeGoogleAuthPlugin
const APP_GRADLE = path.join(ROOT, "android", "app", "build.gradle")
if (fs.existsSync(APP_GRADLE)) {
  let gradle = fs.readFileSync(APP_GRADLE, "utf8")
  const playAuthDep = "implementation 'com.google.android.gms:play-services-auth:21.2.0'"
  if (!gradle.includes("play-services-auth")) {
    gradle = gradle.replace(
      /dependencies\s*\{/,
      `dependencies {\n    ${playAuthDep}`
    )
    fs.writeFileSync(APP_GRADLE, gradle, "utf8")
    console.log("✓ Added play-services-auth:21.2.0 to android/app/build.gradle")
  }
}
