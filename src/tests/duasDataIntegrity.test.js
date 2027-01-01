import fs from "node:fs"
import path from "node:path"
import { describe, it, expect } from "vitest"
import { DUA_CATEGORIES, AUTHENTIC_DUAS, getAfterPrayerWird, getSleepAdhkar } from "../data/duas.js"
import { getDuaAudioUrl, MORNING_ONLY_AUDIO_IDS } from "../data/duaAudio.js"

describe("Authentic Duas & Adhkar dataset integrity", () => {
  it("contains all required categories and unique IDs", () => {
    const categoryIds = DUA_CATEGORIES.map((c) => c.id)
    expect(new Set(categoryIds).size).toBe(categoryIds.length)
    expect(categoryIds).toContain("morning_evening")
    expect(categoryIds).toContain("in_prayer")
    expect(categoryIds).toContain("prayer")

    const duaIds = AUTHENTIC_DUAS.map((d) => d.id)
    expect(new Set(duaIds).size).toBe(duaIds.length)
    expect(AUTHENTIC_DUAS.length).toBeGreaterThanOrEqual(70)
  })

  it("plays dedicated evening MP3s (never morning Hisn recordings) when mode is evening", () => {
    const eveningVariantDuas = AUTHENTIC_DUAS.filter((d) => Boolean(d.arEvening))
    expect(eveningVariantDuas.length).toBeGreaterThanOrEqual(6)
    for (const dua of eveningVariantDuas) {
      expect(MORNING_ONLY_AUDIO_IDS.has(dua.id)).toBe(true)
      const morningUrl = getDuaAudioUrl(dua.id, "morning")
      const eveningUrl = getDuaAudioUrl(dua.id, "evening")
      expect(morningUrl).toMatch(/^https:\/\//)
      expect(eveningUrl).toMatch(/^\/audio\/adhkar\/evening-.*\.mp3$/)
      expect(eveningUrl).not.toBe(morningUrl)
      const localPath = path.join(process.cwd(), "public", eveningUrl.replace(/^\//, ""))
      expect(fs.existsSync(localPath)).toBe(true)
    }
    // Shared adhkar without morning/evening wording change still return their MP3 in both modes
    expect(getDuaAudioUrl("sayyid-al-istighfar", "evening")).toMatch(/79\.mp3$/)
    expect(getDuaAudioUrl("ayat-al-kursi", "evening")).toMatch(/100\.mp3$/)
  })

  it("provides a real MP3 audio file for 100% of authentic duas (no TTS fallback needed)", () => {
    for (const dua of AUTHENTIC_DUAS) {
      const url = getDuaAudioUrl(dua.id, "morning")
      expect(url, `Missing MP3 for ${dua.id}`).toBeTruthy()
      if (url.startsWith("/audio/")) {
        const localPath = path.join(process.cwd(), "public", url.replace(/^\//, ""))
        expect(fs.existsSync(localPath), `Missing local file ${localPath}`).toBe(true)
      } else {
        expect(url).toMatch(/^https:\/\//)
      }
    }
  })

  it("ensures every entry has Arabic text, Thai translation, valid category, and safe Shamela URL", () => {
    const validCats = new Set(DUA_CATEGORIES.map((c) => c.id))
    for (const dua of AUTHENTIC_DUAS) {
      expect(dua.id).toBeTruthy()
      expect(dua.title).toBeTruthy()
      expect(dua.ar?.trim().length).toBeGreaterThan(5)
      expect(dua.th?.trim().length).toBeGreaterThan(5)
      expect(validCats.has(dua.category)).toBe(true)
      if (dua.count != null) {
        expect(dua.count).toBeGreaterThanOrEqual(1)
      }
      if (dua.shamelaUrl) {
        expect(dua.shamelaUrl.startsWith("https://shamela.ws/")).toBe(true)
      }
    }
  })

  it("provides complete Shamela-verified Post-Prayer Wird and Bedtime Adhkar collections with real MP3s", () => {
    const afterPrayer = getAfterPrayerWird()
    const sleep = getSleepAdhkar()
    expect(afterPrayer.length).toBe(9)
    expect(sleep.length).toBe(13)
    for (const dua of [...afterPrayer, ...sleep]) {
      expect(dua.ar?.trim().length).toBeGreaterThan(5)
      expect(dua.shamelaUrl).toMatch(/^https:\/\/shamela\.ws\/book\/\d+\/\d+/)
      expect(getDuaAudioUrl(dua.id, "morning")).toMatch(/^https:\/\//)
    }
  })
})
