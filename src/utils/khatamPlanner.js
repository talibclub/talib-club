export const TOTAL_MUSHAF_PAGES = 604
export const KHATAM_STORAGE_KEY = "talib_khatam_plan_v1"

export const KHATAM_PRESETS = [
  { days: 30, label: "30 วัน", sub: "1 ยุซอ์/วัน · แนะนำ" },
  { days: 60, label: "60 วัน", sub: "ครึ่งยุซอ์/วัน · สบายๆ" },
  { days: 90, label: "90 วัน", sub: "7 หน้า/วัน · ค่อยเป็นค่อยไป" },
]

function toLocalMidnight(dateInput) {
  const d = dateInput instanceof Date ? new Date(dateInput.getTime()) : new Date(dateInput || Date.now())
  if (Number.isNaN(d.getTime())) {
    const now = new Date()
    return new Date(now.getFullYear(), now.getMonth(), now.getDate())
  }
  return new Date(d.getFullYear(), d.getMonth(), d.getDate())
}

export function formatIsoDate(dateInput) {
  const d = toLocalMidnight(dateInput)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, "0")
  const day = String(d.getDate()).padStart(2, "0")
  return `${y}-${m}-${day}`
}

export function computeKhatamPlan({
  targetDays = 30,
  currentPage = 0,
  startDate = formatIsoDate(new Date()),
  today = new Date(),
} = {}) {
  const safeTargetDays = Math.max(1, Math.min(365, Math.round(Number(targetDays) || 30)))
  const safeCurrentPage = Math.max(0, Math.min(TOTAL_MUSHAF_PAGES, Math.round(Number(currentPage) || 0)))
  const startMidnight = toLocalMidnight(startDate)
  const todayMidnight = toLocalMidnight(today)

  const diffDays = Math.floor((todayMidnight.getTime() - startMidnight.getTime()) / 86400000)
  const daysElapsed = Math.max(0, diffDays)

  const remainingPages = TOTAL_MUSHAF_PAGES - safeCurrentPage
  const progressPct = Math.round((safeCurrentPage / TOTAL_MUSHAF_PAGES) * 100)
  const isCompleted = safeCurrentPage >= TOTAL_MUSHAF_PAGES

  const daysRemaining = isCompleted ? 0 : Math.max(1, safeTargetDays - daysElapsed)
  const dailyBaseline = Math.ceil(TOTAL_MUSHAF_PAGES / safeTargetDays)
  const pagesPerDay = isCompleted ? 0 : Math.ceil(remainingPages / daysRemaining)
  const pagesPerPrayer = pagesPerDay === 0 ? 0 : Math.max(1, Math.ceil(pagesPerDay / 5))

  const expectedPageToday = Math.min(
    TOTAL_MUSHAF_PAGES,
    Math.round(((daysElapsed + 1) / safeTargetDays) * TOTAL_MUSHAF_PAGES)
  )
  const deltaPages = safeCurrentPage - expectedPageToday

  let status = "on-track"
  if (isCompleted) {
    status = "completed"
  } else if (deltaPages > 2) {
    status = "ahead"
  } else if (deltaPages < -2) {
    status = "behind"
  }

  const finishDate = new Date(startMidnight.getTime())
  finishDate.setDate(finishDate.getDate() + Math.max(0, safeTargetDays - 1))

  return {
    targetDays: safeTargetDays,
    currentPage: safeCurrentPage,
    startDate: formatIsoDate(startMidnight),
    totalPages: TOTAL_MUSHAF_PAGES,
    remainingPages,
    progressPct,
    daysElapsed,
    daysRemaining,
    dailyBaseline,
    pagesPerDay,
    pagesPerPrayer,
    expectedPageToday,
    deltaPages,
    status,
    isCompleted,
    nextPage: isCompleted ? TOTAL_MUSHAF_PAGES : Math.min(TOTAL_MUSHAF_PAGES, safeCurrentPage + 1),
    estimatedFinishDate: formatIsoDate(finishDate),
  }
}

export function loadKhatamPlan() {
  try {
    const raw = localStorage.getItem(KHATAM_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== "object") return null
    return {
      targetDays: Math.max(1, Math.min(365, Math.round(Number(parsed.targetDays) || 30))),
      currentPage: Math.max(0, Math.min(TOTAL_MUSHAF_PAGES, Math.round(Number(parsed.currentPage) || 0))),
      startDate: typeof parsed.startDate === "string" ? parsed.startDate : formatIsoDate(new Date()),
      updatedAt: parsed.updatedAt || null,
    }
  } catch {
    return null
  }
}

export function saveKhatamPlan(plan) {
  const normalized = {
    targetDays: Math.max(1, Math.min(365, Math.round(Number(plan?.targetDays) || 30))),
    currentPage: Math.max(0, Math.min(TOTAL_MUSHAF_PAGES, Math.round(Number(plan?.currentPage) || 0))),
    startDate: typeof plan?.startDate === "string" ? plan.startDate : formatIsoDate(new Date()),
    updatedAt: new Date().toISOString(),
  }
  try {
    localStorage.setItem(KHATAM_STORAGE_KEY, JSON.stringify(normalized))
  } catch {
    /* ignore storage quota errors */
  }
  return normalized
}

export function resetKhatamPlan() {
  try {
    localStorage.removeItem(KHATAM_STORAGE_KEY)
  } catch {
    /* ignore */
  }
}
