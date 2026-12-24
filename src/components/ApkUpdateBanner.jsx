import { useEffect, useState } from "react"
import { triggerApkDownload } from "../utils/appInstall.js"

/**
 * Pure semver comparison: returns true if `latest` > `current`.
 * E.g. isNewerVersion("1.4.1", "1.4.0") === true.
 */
export function isNewerVersion(latest, current) {
  const parse = (v) =>
    String(v || "")
      .replace(/^v/i, "")
      .split(".")
      .map((n) => parseInt(n, 10) || 0)

  const a = parse(latest)
  const b = parse(current)
  const len = Math.max(a.length, b.length, 3)
  for (let i = 0; i < len; i++) {
    const av = a[i] || 0
    const bv = b[i] || 0
    if (av > bv) return true
    if (av < bv) return false
  }
  return false
}

/**
 * In-app Android APK update banner.
 * Only activates when running inside the Talib Club Android Capacitor APK.
 */
export default function ApkUpdateBanner() {
  const [updateInfo, setUpdateInfo] = useState(null)

  useEffect(() => {
    const cap = typeof window !== "undefined" ? window.Capacitor : null
    const isAndroidWebView =
      typeof navigator !== "undefined" &&
      /; wv\)/i.test(navigator.userAgent) &&
      /android/i.test(navigator.userAgent)
    if (!cap?.isNativePlatform?.() && !isAndroidWebView) return

    let cancelled = false
    const checkUpdate = async () => {
      try {
        let installedVersion = "1.0.0"
        if (cap.Plugins?.AppInfo?.getVersion) {
          const info = await cap.Plugins.AppInfo.getVersion()
          if (info?.versionName) installedVersion = String(info.versionName)
        }

        const res = await fetch("/api/app-version")
        if (!res.ok) return
        const data = await res.json()
        const latest = String(data?.latestVersion || "").trim()
        if (!latest || cancelled) return

        const dismissedFor = localStorage.getItem("talib_apk_dismissed_version")
        if (dismissedFor === latest) return

        if (isNewerVersion(latest, installedVersion)) {
          setUpdateInfo({ latest, tagName: data.tagName || `v${latest}` })
        }
      } catch {
        /* ignore offline errors */
      }
    }

    checkUpdate()
    return () => {
      cancelled = true
    }
  }, [])

  if (!updateInfo) return null

  const dismiss = () => {
    try {
      localStorage.setItem("talib_apk_dismissed_version", updateInfo.latest)
    } catch { /* ignore */ }
    setUpdateInfo(null)
  }

  return (
    <div
      role="status"
      style={{
        position: "fixed",
        bottom: 76,
        left: 14,
        right: 14,
        zIndex: 9998,
        maxWidth: 440,
        margin: "0 auto",
        background: "linear-gradient(135deg, #0f6e56 0%, #094a3a 100%)",
        color: "#ffffff",
        borderRadius: 18,
        padding: "12px 14px",
        boxShadow: "0 12px 32px rgba(0, 0, 0, 0.28)",
        border: "1px solid rgba(255,255,255,0.16)",
        display: "flex",
        alignItems: "center",
        gap: 10,
        fontFamily: "'Prompt', sans-serif",
      }}
    >
      <div
        style={{
          width: 36,
          height: 36,
          borderRadius: 11,
          background: "rgba(255,255,255,0.16)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
        }}
      >
        <i className="ti ti-sparkles" style={{ fontSize: 18, color: "#fde68a" }} />
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 13, fontWeight: 600, lineHeight: 1.3 }}>
          มีอัปเดตแอป {updateInfo.tagName}
        </div>
        <div style={{ fontSize: 11, opacity: 0.88, marginTop: 2 }}>
          แตะเพื่อดาวน์โหลดและติดตั้งทับได้เลย
        </div>
      </div>
      <button
        type="button"
        onClick={() => {
          triggerApkDownload()
          setUpdateInfo(null)
        }}
        style={{
          background: "#ffffff",
          color: "#0f6e56",
          border: "none",
          borderRadius: 999,
          padding: "7px 14px",
          fontSize: 12,
          fontWeight: 700,
          cursor: "pointer",
          fontFamily: "'Prompt', sans-serif",
          flexShrink: 0,
        }}
      >
        อัปเดตเลย
      </button>
      <button
        type="button"
        onClick={dismiss}
        aria-label="ปิดการแจ้งเตือนอัปเดต"
        style={{
          background: "rgba(255,255,255,0.14)",
          color: "#ffffff",
          border: "none",
          borderRadius: "50%",
          width: 24,
          height: 24,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          cursor: "pointer",
          flexShrink: 0,
        }}
      >
        <i className="ti ti-x" style={{ fontSize: 12 }} />
      </button>
    </div>
  )
}
