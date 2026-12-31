import { describe, it, expect, vi, beforeEach } from "vitest"
import { matchCuratedQuranTopic, QURAN_SMART_TOPICS, verifyReferencesWithQuranEnc } from "../data/quranSmartTopics.js"

describe("quranSmartTopics", () => {
  beforeEach(() => {
    vi.unstubAllGlobals()
  })

  it("matches natural Thai questions accurately for pork prohibition and human categories", () => {
    const pork = matchCuratedQuranTopic("จำไม่ได้ว่าอายะฮ์ไหนนะที่อัลลอฮ์ห้ามกินหมู")
    expect(pork?.id).toBe("pork-prohibition")
    expect(pork.references.some((r) => r.sura === 2 && r.aya === 173)).toBe(true)
    expect(pork.references.some((r) => r.sura === 5 && r.aya === 3)).toBe(true)

    const people = matchCuratedQuranTopic("อายะฮ์ไหนที่อัลลอฮ์แบ่งประเภทของคน")
    expect(people?.id).toBe("human-categories")
    expect(people.references.some((r) => r.sura === 2 && r.aya === 2)).toBe(true)
    expect(people.references.some((r) => r.sura === 2 && r.aya === 8)).toBe(true)
  })

  it("has valid surah (1..114) and ayah (>=1) numbers in every curated topic", () => {
    for (const topic of QURAN_SMART_TOPICS) {
      expect(topic.references.length).toBeGreaterThan(0)
      for (const ref of topic.references) {
        expect(ref.sura).toBeGreaterThanOrEqual(1)
        expect(ref.sura).toBeLessThanOrEqual(114)
        expect(ref.aya).toBeGreaterThanOrEqual(1)
      }
    }
  })

  it("drops unverified or failed QuranEnc responses (Zero-Hallucination guarantee)", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url) => {
        if (String(url).endsWith("/2/173")) {
          return {
            ok: true,
            json: async () => ({
              result: {
                arabic_text: "إِنَّمَا حَرَّمَ عَلَيْكُمُ الْمَيْتَةَ",
                translation: "แท้จริงที่พระองค์ทรงห้ามพวกเจ้านั้นคือซากสัตว์...",
              },
            }),
          }
        }
        return { ok: false, json: async () => ({}) }
      })
    )

    const verified = await verifyReferencesWithQuranEnc([
      { sura: 2, aya: 173, reason: "ข้อห้ามกินหมู" },
      { sura: 114, aya: 999, reason: "invalid ayah" },
    ])
    expect(verified).toHaveLength(1)
    expect(verified[0].sura).toBe(2)
    expect(verified[0].aya).toBe(173)
    expect(verified[0].verified).toBe(true)
  })
})
