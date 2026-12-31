import { describe, it, expect, beforeEach, afterEach } from "vitest"
import {
  TOTAL_MUSHAF_PAGES,
  computeKhatamPlan,
  loadKhatamPlan,
  saveKhatamPlan,
  resetKhatamPlan,
} from "../utils/khatamPlanner.js"

describe("khatamPlanner", () => {
  const originalLocalStorage = globalThis.localStorage

  beforeEach(() => {
    const store = new Map()
    globalThis.localStorage = {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => { store.set(k, String(v)) },
      removeItem: (k) => { store.delete(k) },
      clear: () => { store.clear() },
    }
    resetKhatamPlan()
  })

  afterEach(() => {
    globalThis.localStorage = originalLocalStorage
  })

  it("computes accurate daily and per-prayer targets for 30, 60, and 90 day plans", () => {
    const today = new Date("2026-03-01T10:00:00")
    const p30 = computeKhatamPlan({ targetDays: 30, currentPage: 0, startDate: "2026-03-01", today })
    expect(p30.totalPages).toBe(604)
    expect(p30.pagesPerDay).toBe(21) // ceil(604/30)
    expect(p30.pagesPerPrayer).toBe(5) // ceil(21/5)
    expect(p30.nextPage).toBe(1)
    expect(p30.progressPct).toBe(0)

    const p60 = computeKhatamPlan({ targetDays: 60, currentPage: 0, startDate: "2026-03-01", today })
    expect(p60.pagesPerDay).toBe(11)
    expect(p60.pagesPerPrayer).toBe(3)

    const p90 = computeKhatamPlan({ targetDays: 90, currentPage: 0, startDate: "2026-03-01", today })
    expect(p90.pagesPerDay).toBe(7)
    expect(p90.pagesPerPrayer).toBe(2)
  })

  it("classifies ahead, on-track, behind, and completed states accurately", () => {
    const today = new Date("2026-03-10T10:00:00") // 9 days elapsed -> day 10 of 30 (~201 pages expected)

    const ahead = computeKhatamPlan({ targetDays: 30, currentPage: 250, startDate: "2026-03-01", today })
    expect(ahead.status).toBe("ahead")

    const onTrack = computeKhatamPlan({ targetDays: 30, currentPage: 201, startDate: "2026-03-01", today })
    expect(onTrack.status).toBe("on-track")

    const behind = computeKhatamPlan({ targetDays: 30, currentPage: 100, startDate: "2026-03-01", today })
    expect(behind.status).toBe("behind")
    expect(behind.pagesPerDay).toBe(Math.ceil((604 - 100) / 21))

    const completed = computeKhatamPlan({ targetDays: 30, currentPage: 604, startDate: "2026-03-01", today })
    expect(completed.status).toBe("completed")
    expect(completed.isCompleted).toBe(true)
    expect(completed.remainingPages).toBe(0)
    expect(completed.pagesPerDay).toBe(0)
    expect(completed.progressPct).toBe(100)
  })

  it("clamps invalid pages and target days safely", () => {
    const low = computeKhatamPlan({ targetDays: -10, currentPage: -5 })
    expect(low.targetDays).toBe(1)
    expect(low.currentPage).toBe(0)

    const high = computeKhatamPlan({ targetDays: 999, currentPage: 9999 })
    expect(high.targetDays).toBe(365)
    expect(high.currentPage).toBe(TOTAL_MUSHAF_PAGES)
    expect(high.isCompleted).toBe(true)
  })

  it("saves, loads, and resets plan in localStorage", () => {
    expect(loadKhatamPlan()).toBeNull()
    saveKhatamPlan({ targetDays: 60, currentPage: 42, startDate: "2026-03-01" })
    const loaded = loadKhatamPlan()
    expect(loaded).not.toBeNull()
    expect(loaded.targetDays).toBe(60)
    expect(loaded.currentPage).toBe(42)
    expect(loaded.startDate).toBe("2026-03-01")

    resetKhatamPlan()
    expect(loadKhatamPlan()).toBeNull()
  })
})
