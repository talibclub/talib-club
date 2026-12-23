import { describe, it, expect } from "vitest"
import { DUA_CATEGORIES, AUTHENTIC_DUAS } from "../data/duas.js"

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
})
