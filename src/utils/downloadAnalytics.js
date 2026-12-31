// src/utils/downloadAnalytics.js
// Pure helpers for filtering and aggregating file download events across date ranges.
import { parseDownloadVisit } from "./visitAnalytics.js"

export const DOWNLOAD_RANGE_OPTIONS = [
  { id: "all", label: "ทั้งหมด" },
  { id: "today", label: "วันนี้" },
  { id: "7d", label: "7 วันล่าสุด" },
  { id: "30d", label: "30 วันล่าสุด" },
  { id: "custom", label: "เลือกวันที่" },
]

export function toDateInputValue(date) {
  const d = date instanceof Date ? date : new Date(date)
  if (Number.isNaN(d.getTime())) return ""
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, "0")
  const day = String(d.getDate()).padStart(2, "0")
  return `${y}-${m}-${day}`
}

export function getDownloadRangeBounds(range, { now = new Date(), customStart = "", customEnd = "" } = {}) {
  const ref = now instanceof Date ? new Date(now.getTime()) : new Date(now)

  if (range === "all") {
    return { start: null, end: null }
  }

  if (range === "today") {
    const start = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate(), 0, 0, 0, 0)
    const end = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate(), 23, 59, 59, 999)
    return { start, end }
  }

  if (range === "7d") {
    const start = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate() - 6, 0, 0, 0, 0)
    return { start, end: null }
  }

  if (range === "30d") {
    const start = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate() - 29, 0, 0, 0, 0)
    return { start, end: null }
  }

  if (range === "custom") {
    let start = null
    let end = null
    if (customStart) {
      const [y, m, d] = String(customStart).split("-").map(Number)
      if (y && m && d) start = new Date(y, m - 1, d, 0, 0, 0, 0)
    }
    if (customEnd) {
      const [y, m, d] = String(customEnd).split("-").map(Number)
      if (y && m && d) end = new Date(y, m - 1, d, 23, 59, 59, 999)
    }
    if (start && end && start > end) {
      const tmp = start
      start = new Date(end.getFullYear(), end.getMonth(), end.getDate(), 0, 0, 0, 0)
      end = new Date(tmp.getFullYear(), tmp.getMonth(), tmp.getDate(), 23, 59, 59, 999)
    }
    return { start, end }
  }

  return { start: null, end: null }
}

export function normalizeDownloadDate(record) {
  const raw = record?.date || record?.rawDate || record?.createdAt || null
  if (!raw) return null
  if (raw instanceof Date) return Number.isNaN(raw.getTime()) ? null : raw
  if (typeof raw.toDate === "function") {
    const d = raw.toDate()
    return Number.isNaN(d?.getTime?.()) ? null : d
  }
  const d = new Date(raw)
  return Number.isNaN(d.getTime()) ? null : d
}

export function aggregateDownloadAnalytics(
  records = [],
  { range = "all", customStart = "", customEnd = "", search = "", now = new Date() } = {}
) {
  const { start, end } = getDownloadRangeBounds(range, { now, customStart, customEnd })
  const byMemberMap = new Map()
  const byFileMap = new Map()
  const events = []
  let totalDownloads = 0

  records.forEach((v, idx) => {
    const parsed = parseDownloadVisit(v?.path)
    if (!parsed) return

    const eventDate = normalizeDownloadDate(v)
    if (start && (!eventDate || eventDate < start)) return
    if (end && (!eventDate || eventDate > end)) return

    totalDownloads += 1

    const isMember = Boolean(v.uid && v.uid !== "unknown")
    const memberKey = isMember ? v.uid : `guest:${v.email && v.email !== "-" && v.email !== "unknown" ? v.email : "anonymous"}`
    const memberLabel = isMember
      ? (v.displayName && v.displayName !== "unknown" ? v.displayName : (v.email && v.email !== "unknown" ? v.email : "สมาชิก"))
      : "ผู้เยี่ยมชมทั่วไป (ยังไม่ล็อกอิน)"
    const memberEmail = isMember && v.email && v.email !== "unknown" ? v.email : "-"

    events.push({
      id: v.id || `dl-${idx}`,
      uid: v.uid || "unknown",
      isMember,
      displayName: memberLabel,
      email: memberEmail,
      itemId: parsed.itemId,
      itemType: parsed.itemType,
      title: parsed.title,
      date: eventDate,
    })

    let memberEntry = byMemberMap.get(memberKey)
    if (!memberEntry) {
      memberEntry = {
        key: memberKey,
        uid: v.uid,
        isMember,
        displayName: memberLabel,
        email: memberEmail,
        totalCount: 0,
        lastAt: eventDate,
        files: new Map(),
      }
      byMemberMap.set(memberKey, memberEntry)
    }
    memberEntry.totalCount += 1
    if (eventDate && (!memberEntry.lastAt || eventDate > memberEntry.lastAt)) {
      memberEntry.lastAt = eventDate
    }
    const prevFile = memberEntry.files.get(parsed.itemId)
    if (prevFile) {
      prevFile.count += 1
      if (eventDate && (!prevFile.lastAt || eventDate > prevFile.lastAt)) {
        prevFile.lastAt = eventDate
      }
    } else {
      memberEntry.files.set(parsed.itemId, {
        id: parsed.itemId,
        title: parsed.title,
        count: 1,
        lastAt: eventDate,
      })
    }

    let fileEntry = byFileMap.get(parsed.itemId)
    if (!fileEntry) {
      fileEntry = {
        id: parsed.itemId,
        title: parsed.title,
        count: 0,
        lastAt: eventDate,
        downloaders: new Set(),
      }
      byFileMap.set(parsed.itemId, fileEntry)
    }
    fileEntry.count += 1
    if (eventDate && (!fileEntry.lastAt || eventDate > fileEntry.lastAt)) {
      fileEntry.lastAt = eventDate
    }
    fileEntry.downloaders.add(memberKey)
  })

  const q = String(search || "").trim().toLowerCase()

  const byMember = Array.from(byMemberMap.values())
    .map(m => ({
      ...m,
      fileList: Array.from(m.files.values()).sort((a, b) => b.count - a.count),
    }))
    .filter(m => {
      if (!q) return true
      return (
        m.displayName.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q) ||
        m.fileList.some(f => f.title.toLowerCase().includes(q))
      )
    })
    .sort((a, b) => {
      if (b.totalCount !== a.totalCount) return b.totalCount - a.totalCount
      return (b.lastAt?.getTime?.() || 0) - (a.lastAt?.getTime?.() || 0)
    })

  const byFile = Array.from(byFileMap.values())
    .map(f => ({
      id: f.id,
      title: f.title,
      count: f.count,
      uniqueUsers: f.downloaders.size,
      lastAt: f.lastAt,
    }))
    .filter(f => !q || f.title.toLowerCase().includes(q))
    .sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count
      return (b.lastAt?.getTime?.() || 0) - (a.lastAt?.getTime?.() || 0)
    })

  const filteredEvents = events
    .filter(ev => {
      if (!q) return true
      return (
        ev.displayName.toLowerCase().includes(q) ||
        ev.email.toLowerCase().includes(q) ||
        ev.title.toLowerCase().includes(q)
      )
    })
    .sort((a, b) => (b.date?.getTime?.() || 0) - (a.date?.getTime?.() || 0))

  return {
    totalDownloads,
    filteredTotal: filteredEvents.length,
    byMember,
    byFile,
    events: filteredEvents,
  }
}

export function formatDownloadRangeSubtitle(range, { customStart = "", customEnd = "" } = {}) {
  if (range === "all") return "แสดงสถิติสะสมทั้งหมดทุกวัน (ตั้งแต่เริ่มบันทึก)"
  if (range === "today") return "แสดงเฉพาะรายการดาวน์โหลดของวันนี้"
  if (range === "7d") return "แสดงรายการดาวน์โหลด 7 วันล่าสุด"
  if (range === "30d") return "แสดงรายการดาวน์โหลด 30 วันล่าสุด"
  if (range === "custom") {
    if (customStart && customEnd) return `ช่วงวันที่ ${customStart} ถึง ${customEnd}`
    if (customStart) return `ตั้งแต่วันที่ ${customStart} เป็นต้นไป`
    if (customEnd) return `จนถึงวันที่ ${customEnd}`
    return "เลือกช่วงวันที่ที่ต้องการดูข้อมูล"
  }
  return "แสดงว่าสมาชิกคนไหนดาวน์โหลดไฟล์อะไรไปแล้วบ้าง"
}
