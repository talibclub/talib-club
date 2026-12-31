import { describe, it, expect } from "vitest"
import {
  aggregateDownloadAnalytics,
  getDownloadRangeBounds,
  toDateInputValue,
} from "../utils/downloadAnalytics.js"

describe("downloadAnalytics", () => {
  const now = new Date(2026, 11, 31, 21, 0, 0) // 2026-12-31 21:00 local

  const sampleRecords = [
    {
      id: "d1",
      path: "/download/book/b1?title=%E0%B8%AB%E0%B8%99%E0%B8%B1%E0%B8%87%E0%B8%AA%E0%B8%B7%E0%B8%AD%20A",
      uid: "u1",
      displayName: "Amina",
      email: "amina@example.com",
      date: new Date(2026, 11, 31, 14, 0, 0), // today
    },
    {
      id: "d2",
      path: "/download/book/b1?title=%E0%B8%AB%E0%B8%99%E0%B8%B1%E0%B8%87%E0%B8%AA%E0%B8%B7%E0%B8%AD%20A",
      uid: "u1",
      displayName: "Amina",
      email: "amina@example.com",
      date: new Date(2026, 11, 28, 10, 0, 0), // 3 days ago
    },
    {
      id: "d3",
      path: "/download/book/b2?title=%E0%B8%AB%E0%B8%99%E0%B8%B1%E0%B8%87%E0%B8%AA%E0%B8%B7%E0%B8%AD%20B",
      uid: "u2",
      displayName: "Bilal",
      email: "bilal@example.com",
      date: new Date(2026, 11, 10, 9, 30, 0), // 21 days ago
    },
    {
      id: "d4",
      path: "/download/book/b3?title=%E0%B8%AB%E0%B8%99%E0%B8%B1%E0%B8%87%E0%B8%AA%E0%B8%B7%E0%B8%AD%20C",
      uid: "unknown",
      displayName: "unknown",
      email: "unknown",
      date: new Date(2026, 9, 1, 8, 0, 0), // ~91 days ago
    },
    {
      id: "v1",
      path: "/library",
      uid: "u1",
      displayName: "Amina",
      email: "amina@example.com",
      date: new Date(2026, 11, 31, 15, 0, 0), // not a download
    },
  ]

  it("includes all days when range is 'all'", () => {
    const res = aggregateDownloadAnalytics(sampleRecords, { range: "all", now })
    expect(res.totalDownloads).toBe(4)
    expect(res.byMember).toHaveLength(3)
    expect(res.byFile).toHaveLength(3)
    expect(res.events).toHaveLength(4)
    // Sorted newest first
    expect(res.events[0].id).toBe("d1")
    expect(res.events[3].id).toBe("d4")
    // Captures latest download date per member
    const amina = res.byMember.find(m => m.uid === "u1")
    expect(amina.totalCount).toBe(2)
    expect(amina.lastAt).toEqual(new Date(2026, 11, 31, 14, 0, 0))
  })

  it("filters accurately for today, 7d, 30d, and custom ranges", () => {
    expect(aggregateDownloadAnalytics(sampleRecords, { range: "today", now }).totalDownloads).toBe(1)
    expect(aggregateDownloadAnalytics(sampleRecords, { range: "7d", now }).totalDownloads).toBe(2)
    expect(aggregateDownloadAnalytics(sampleRecords, { range: "30d", now }).totalDownloads).toBe(3)

    const custom = aggregateDownloadAnalytics(sampleRecords, {
      range: "custom",
      customStart: "2026-12-01",
      customEnd: "2026-12-29",
      now,
    })
    expect(custom.totalDownloads).toBe(2)
    expect(custom.events.map(e => e.id)).toEqual(["d2", "d3"])
  })

  it("swaps inverted custom start/end dates gracefully", () => {
    const { start, end } = getDownloadRangeBounds("custom", {
      customStart: "2026-12-29",
      customEnd: "2026-12-01",
      now,
    })
    expect(toDateInputValue(start)).toBe("2026-12-01")
    expect(toDateInputValue(end)).toBe("2026-12-29")
  })

  it("filters by member name, email, or file title", () => {
    const byName = aggregateDownloadAnalytics(sampleRecords, { range: "all", search: "bilal", now })
    expect(byName.byMember).toHaveLength(1)
    expect(byName.events).toHaveLength(1)

    const byFile = aggregateDownloadAnalytics(sampleRecords, { range: "all", search: "หนังสือ A", now })
    expect(byFile.byFile).toHaveLength(1)
    expect(byFile.byFile[0].count).toBe(2)
  })
})
