import { describe, it, expect } from "vitest"
import {
  calculatePrayerMinutes,
  calculateQiblaBearing,
  formatCountdownTh,
  formatHijriDateTh,
  formatMinutes,
} from "../utils/prayerTimes.js"

describe("prayerTimes astronomical & Hijri utilities", () => {
  it("computes accurate Qibla bearing for Bangkok (~287°) and Pattani (~291°)", () => {
    const bkk = calculateQiblaBearing(13.7563, 100.5018)
    const ptn = calculateQiblaBearing(6.8695, 101.2505)
    expect(bkk).toBeGreaterThanOrEqual(285)
    expect(bkk).toBeLessThanOrEqual(289)
    expect(ptn).toBeGreaterThanOrEqual(289)
    expect(ptn).toBeLessThanOrEqual(293)
  })

  it("computes 5 ordered prayer times for Bangkok (UTC+7)", () => {
    const d = new Date(2026, 5, 15, 12, 0, 0)
    const mins = calculatePrayerMinutes(d, 13.7563, 100.5018, 7)
    expect(mins).toHaveLength(5)
    // Strictly increasing throughout the day: Fajr < Dhuhr < Asr < Maghrib < Isha
    for (let i = 1; i < 5; i++) {
      expect(mins[i]).toBeGreaterThan(mins[i - 1])
    }
    // Fajr around 04:00-05:15, Dhuhr around 12:00-12:40, Maghrib around 18:15-19:15
    expect(mins[0]).toBeGreaterThanOrEqual(230)
    expect(mins[0]).toBeLessThanOrEqual(330)
    expect(mins[1]).toBeGreaterThanOrEqual(710)
    expect(mins[1]).toBeLessThanOrEqual(770)
    expect(mins[3]).toBeGreaterThanOrEqual(1080)
    expect(mins[3]).toBeLessThanOrEqual(1160)
  })

  it("formats HH:MM, Thai countdown, and Thai Hijri date", () => {
    expect(formatMinutes(4 * 60 + 41)).toBe("04:41")
    expect(formatCountdownTh(42)).toBe("อีก 42 นาที")
    expect(formatCountdownTh(125)).toBe("อีก 2 ชม. 5 นาที")
    const hijri = formatHijriDateTh(new Date(2026, 11, 23), 0)
    expect(hijri).toContain("ฮ.ศ.")
  })

  it("rolls over Hijri day at Maghrib instead of midnight", () => {
    const maghribMin = 18 * 60 + 5 // 18:05
    const beforeMaghrib = new Date(2026, 11, 23, 18, 4, 0)
    const atMaghrib = new Date(2026, 11, 23, 18, 5, 0)
    const afterMaghrib = new Date(2026, 11, 23, 21, 30, 0)

    const dayBase = formatHijriDateTh(beforeMaghrib, 0, maghribMin)
    const dayNextExpected = formatHijriDateTh(new Date(2026, 11, 24, 10, 0, 0), 0, maghribMin)

    expect(dayBase).not.toBe(dayNextExpected)
    expect(formatHijriDateTh(atMaghrib, 0, maghribMin)).toBe(dayNextExpected)
    expect(formatHijriDateTh(afterMaghrib, 0, maghribMin)).toBe(dayNextExpected)
  })
})
