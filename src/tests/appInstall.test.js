import { describe, it, expect } from "vitest"
import {
  ANDROID_APK_URL,
  ANDROID_RELEASES_URL,
  detectDevicePlatform,
  shouldShowInstallOption,
} from "../utils/appInstall.js"
import { isNewerVersion } from "../components/ApkUpdateBanner.jsx"

describe("appInstall platform detection & install options", () => {
  it("detects Android devices accurately", () => {
    expect(
      detectDevicePlatform(
        "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/125.0.0.0 Mobile Safari/537.36",
        5
      )
    ).toBe("android")
    expect(
      detectDevicePlatform(
        "Mozilla/5.0 (Linux; Android 13; SM-S918B) SamsungBrowser/23.0",
        5
      )
    ).toBe("android")
  })

  it("detects iOS devices including iPadOS desktop-mode UA", () => {
    expect(
      detectDevicePlatform(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1",
        5
      )
    ).toBe("ios")
    expect(
      detectDevicePlatform(
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15",
        5
      )
    ).toBe("ios")
  })

  it("detects Desktop browsers accurately", () => {
    expect(
      detectDevicePlatform(
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/125.0.0.0 Safari/537.36",
        0
      )
    ).toBe("desktop")
    expect(
      detectDevicePlatform(
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/125.0.0.0 Safari/537.36",
        0
      )
    ).toBe("desktop")
  })

  it("enforces Android APK+PWA choice and iOS PWA-only visibility rules", () => {
    // Android always has access so users can choose APK even if PWA is already installed or prompt hasn't fired
    expect(shouldShowInstallOption({ platform: "android", isInstallable: false, isInstalled: false })).toBe(true)
    expect(shouldShowInstallOption({ platform: "android", isInstallable: false, isInstalled: true })).toBe(true)

    // iOS shows Web App install guide only when not yet installed
    expect(shouldShowInstallOption({ platform: "ios", isInstallable: false, isInstalled: false })).toBe(true)
    expect(shouldShowInstallOption({ platform: "ios", isInstallable: false, isInstalled: true })).toBe(false)

    // Desktop shows only when installable and not installed
    expect(shouldShowInstallOption({ platform: "desktop", isInstallable: true, isInstalled: false })).toBe(true)
    expect(shouldShowInstallOption({ platform: "desktop", isInstallable: false, isInstalled: false })).toBe(false)
    expect(shouldShowInstallOption({ platform: "desktop", isInstallable: true, isInstalled: true })).toBe(false)
  })

  it("exposes direct same-origin download URL for Android APK", () => {
    expect(ANDROID_APK_URL).toBe("/api/download-apk")
    expect(ANDROID_RELEASES_URL).toContain("github.com/talibclub/talib-club/releases")
  })

  it("compares Android APK semver strings accurately", () => {
    expect(isNewerVersion("1.4.1", "1.4.0")).toBe(true)
    expect(isNewerVersion("v1.5.0", "1.4.9")).toBe(true)
    expect(isNewerVersion("1.4.1", "1.4.1")).toBe(false)
    expect(isNewerVersion("1.3.0", "1.4.1")).toBe(false)
  })
})
