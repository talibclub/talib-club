import { describe, it, expect } from "vitest"
import { buildUpstreamPayload, checkRateLimit } from "../../api/_yt-search.js"
import {
  computeResultCounts,
  formatSeconds,
  getItemResultType,
  getYouTubeWatchUrl,
  getYouTubeEmbedUrl,
  getMatchBadgeInfo,
  resolveSuggestedMode,
  splitHighlightParts,
} from "../pages/media/ytSearchApi.js"

describe("YouTube transcript search proxy helpers", () => {
  it("builds allowlisted search payloads across all 3 modes", () => {
    for (const mode of ["exact", "smart", "ai"]) {
      const res = buildUpstreamPayload("search", {
        query: "  ซุนนะฮ์  ",
        mode,
        page: 2,
        page_size: 20,
        video_ids: ["dQw4w9WgXcQ", "bad id!"],
        extraForbiddenField: true,
      })
      expect(res.error).toBeUndefined()
      expect(res.path).toBe("/api/search")
      expect(res.bucket).toBe(`search:${mode}`)
      expect(res.payload.query).toBe("ซุนนะฮ์")
      expect(res.payload.mode).toBe(mode)
      expect(res.payload.channel_name).toBe("all")
      expect(res.payload.video_ids).toEqual(["dQw4w9WgXcQ"])
      expect(res.payload.extraForbiddenField).toBeUndefined()
    }
    const specificCh = buildUpstreamPayload("search", {
      query: "ซุนนะฮ์",
      mode: "exact",
      channel_name: "@MuslimsFriendFoundation",
    })
    expect(specificCh.payload.channel_name).toBe("@MuslimsFriendFoundation")
  })

  it("rejects empty queries and unsupported actions", () => {
    expect(buildUpstreamPayload("search", { query: "   " }).error).toBeTruthy()
    expect(buildUpstreamPayload("chat", { query: "hi" }).error).toBeTruthy()
    expect(buildUpstreamPayload("summarize-video", { video_id: "dQw4w9WgXcQ" }).error).toBeTruthy()
  })

  it("enforces stricter rate limit for ai mode than exact mode", () => {
    const ip = `test-ip-${Date.now()}`
    for (let i = 0; i < 8; i++) {
      expect(checkRateLimit(ip, "search:ai").allowed).toBe(true)
    }
    expect(checkRateLimit(ip, "search:ai").allowed).toBe(false)
    // exact bucket is still independent and open
    expect(checkRateLimit(ip, "search:exact").allowed).toBe(true)
  })
})

describe("YouTube transcript search client helpers", () => {
  it("formats seconds cleanly for minutes and hours", () => {
    expect(formatSeconds(0)).toBe("00:00")
    expect(formatSeconds(75)).toBe("01:15")
    expect(formatSeconds(3665)).toBe("01:01:05")
  })

  it("builds watch and embed URLs with start timestamp", () => {
    expect(getYouTubeWatchUrl("abcDEF12345", 92)).toBe("https://youtu.be/abcDEF12345?t=92")
    const embed = getYouTubeEmbedUrl("abcDEF12345", 92)
    expect(embed).toContain("https://www.youtube.com/embed/abcDEF12345?")
    expect(embed).toContain("start=92")
    expect(embed).toContain("autoplay=1")
  })

  it("splits text into highlighted and non-highlighted segments", () => {
    const parts = splitHighlightParts("การปฏิบัติตามซุนนะฮ์ของท่านนบี", ["ซุนนะฮ์"])
    expect(parts.some((p) => p.match && p.text === "ซุนนะฮ์")).toBe(true)
    expect(parts.map((p) => p.text).join("")).toBe("การปฏิบัติตามซุนนะฮ์ของท่านนบี")
  })

  it("maps known and unknown match types defensively", () => {
    expect(getMatchBadgeInfo("exact").label).toBe("ตรงคำ")
    expect(getMatchBadgeInfo("semantic").label).toBe("ความหมาย")
    expect(getMatchBadgeInfo("new_future_type").label).toBe("ตรงบริบท")
  })

  it("classifies result_type and computes counts from API or fallback", () => {
    const items = [
      { video_id: "a", result_type: "title", matches: [] },
      { video_id: "b", result_type: "both", matches: [{ start: 10 }] },
      { video_id: "c", result_type: "transcript", matches: [{ start: 20 }] },
      { video_id: "d", title_matched: true, matches: [] },
    ]
    expect(getItemResultType(items[0])).toBe("title")
    expect(getItemResultType(items[1])).toBe("both")
    expect(getItemResultType(items[3])).toBe("title")
    expect(computeResultCounts(items)).toEqual({ all: 4, title: 3, transcript: 2 })
    expect(computeResultCounts(items, { all: 50, title: 10, transcript: 45 })).toEqual({
      all: 50,
      title: 10,
      transcript: 45,
    })
  })

  it("uses API suggested_mode and suggested_reason before falling back", () => {
    expect(
      resolveSuggestedMode({
        currentMode: "exact",
        suggestedMode: "ai",
        suggestedReason: "คำค้นนี้มีลักษณะเล่าเหตุการณ์ ลองใช้โหมด AI จะแม่นยำกว่า",
      })
    ).toEqual({
      mode: "ai",
      reason: "คำค้นนี้มีลักษณะเล่าเหตุการณ์ ลองใช้โหมด AI จะแม่นยำกว่า",
    })

    // Falls back gracefully when API returns null
    expect(resolveSuggestedMode({ currentMode: "exact", suggestedMode: null, suggestedReason: null })).toEqual({
      mode: "smart",
      reason: null,
    })
    expect(resolveSuggestedMode({ currentMode: "ai", suggestedMode: null, suggestedReason: null })).toEqual({
      mode: null,
      reason: null,
    })
  })
})
