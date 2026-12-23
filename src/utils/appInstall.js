/**
 * Device platform detection & App Install helpers (Android APK vs PWA / iOS PWA-only).
 */

export const ANDROID_APK_URL =
  import.meta.env?.VITE_ANDROID_APK_URL ||
  "https://github.com/talibclub/talib-club/releases/latest/download/talib-club.apk"

export const ANDROID_RELEASES_URL =
  import.meta.env?.VITE_ANDROID_RELEASES_URL ||
  "https://github.com/talibclub/talib-club/releases/latest"

export const INSTALL_PICKER_EVENT = "talib:open-install-picker"

/**
 * Pure platform detector for testability and consistent install UI.
 * @param {string} [ua]
 * @param {number} [maxTouchPoints]
 * @returns {"android" | "ios" | "desktop"}
 */
export function detectDevicePlatform(
  ua = typeof navigator !== "undefined" ? navigator.userAgent : "",
  maxTouchPoints = typeof navigator !== "undefined" ? navigator.maxTouchPoints || 0 : 0
) {
  const s = String(ua || "")
  if (/android/i.test(s)) return "android"
  if (/iphone|ipad|ipod/i.test(s)) return "ios"
  // iPadOS 13+ reports Macintosh with touch points > 1
  if (/macintosh/i.test(s) && maxTouchPoints > 1) return "ios"
  return "desktop"
}

/**
 * Determine whether the "ติดตั้งแอป Talib" menu button should be visible.
 * @param {{ platform: "android" | "ios" | "desktop", isInstallable: boolean, isInstalled: boolean }} opts
 * @returns {boolean}
 */
export function shouldShowInstallOption({ platform, isInstallable, isInstalled }) {
  if (platform === "android") return true
  if (platform === "ios") return !isInstalled
  return !isInstalled && isInstallable
}

/**
 * Trigger the global AppInstallSheet picker.
 * @param {{ source?: string }} [detail]
 */
export function openInstallPicker(detail = {}) {
  if (typeof window === "undefined") return
  window.dispatchEvent(new CustomEvent(INSTALL_PICKER_EVENT, { detail }))
}
