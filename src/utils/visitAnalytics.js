// src/utils/visitAnalytics.js
// Parse userAgent, classify activity paths in Thai, and export detailed visit logs.
import { addDoc, collection, serverTimestamp } from "firebase/firestore"
import { db, auth } from "../lib/firebase.js"

export function parseUserAgent(ua = "") {
  const s = String(ua || "")
  if (!s) {
    return { deviceType: "unknown", deviceLabel: "ไม่ทราบอุปกรณ์", os: "-", browser: "-", icon: "ti-device-desktop" }
  }

  let deviceType = "desktop"
  let deviceLabel = "คอมพิวเตอร์"
  let icon = "ti-device-desktop"

  if (/iPad|Tablet|PlayBook|Silk|(android(?!.*mobi))/i.test(s)) {
    deviceType = "tablet"
    deviceLabel = "แท็บเล็ต"
    icon = "ti-device-tablet"
  } else if (/Mobile|iPhone|iPod|Android.*Mobile|Windows Phone|BlackBerry/i.test(s)) {
    deviceType = "mobile"
    deviceLabel = "มือถือ"
    icon = "ti-device-mobile"
  }

  let os = "อื่นๆ"
  if (/iPhone|iPad|iPod/i.test(s)) os = "iOS"
  else if (/Android/i.test(s)) os = "Android"
  else if (/Windows/i.test(s)) os = "Windows"
  else if (/Mac OS X|Macintosh/i.test(s)) os = "macOS"
  else if (/Linux/i.test(s)) os = "Linux"

  let browser = "Browser"
  if (/Line\//i.test(s)) browser = "LINE"
  else if (/FBAN|FBAV|Facebook/i.test(s)) browser = "Facebook"
  else if (/Instagram/i.test(s)) browser = "Instagram"
  else if (/Edg\//i.test(s)) browser = "Edge"
  else if (/OPR\/|Opera/i.test(s)) browser = "Opera"
  else if (/Chrome\/|CriOS/i.test(s)) browser = "Chrome"
  else if (/Firefox\/|FxiOS/i.test(s)) browser = "Firefox"
  else if (/Safari\//i.test(s)) browser = "Safari"

  return { deviceType, deviceLabel, os, browser, icon }
}

export function safeDecodePath(rawPath = "/") {
  try {
    return decodeURIComponent(String(rawPath || "/"))
  } catch {
    return String(rawPath || "/")
  }
}

export function parseDownloadVisit(rawPath = "") {
  const s = String(rawPath || "")
  if (!s.startsWith("/download/")) return null
  const [pathname, queryStr = ""] = s.split("?")
  const parts = pathname.replace(/^\/download\//, "").split("/")
  const itemType = parts[0] || "book"
  const itemId = parts[1] || ""
  if (!itemId) return null
  const params = new URLSearchParams(queryStr)
  const title = params.get("title") || itemId
  return { itemType, itemId, title }
}

export function classifyVisitActivity(rawPath = "/") {
  const decoded = safeDecodePath(rawPath)
  const clean = decoded.split("?")[0] || "/"
  const seg = clean.replace(/^\//, "").split("/")[0] || ""

  const map = {
    "": { category: "home", label: "หน้าหลัก", icon: "ti-home", color: "var(--teal)" },
    "articles": { category: "articles", label: "ดูรายการบทความ", icon: "ti-file-text", color: "var(--teal)" },
    "article": { category: "articles", label: "อ่านบทความ", icon: "ti-book-2", color: "#0f6e56" },
    "library": { category: "library", label: "เข้าห้องสมุด", icon: "ti-books", color: "#d97706" },
    "library-detail": { category: "library", label: "ดูหนังสือ/PDF", icon: "ti-file-download", color: "#d97706" },
    "download": { category: "downloads", label: "ดาวน์โหลดไฟล์", icon: "ti-download", color: "#0f766e" },
    "outbound": {
      category: "outbound",
      label: clean.includes("almaktabah") ? "คลิกลิงก์ อัลมักตะบะฮ์ อัษรียะฮ์" : "คลิกลิงก์ภายนอก",
      icon: "ti-external-link",
      color: "#0f6e56",
    },
    "media": { category: "media", label: "เข้าคลังมีเดีย", icon: "ti-player-play", color: "#e05555" },
    "media-detail": { category: "media", label: "รับชมมีเดีย", icon: "ti-brand-youtube", color: "#e05555" },
    "video-search": { category: "media", label: "ค้นคลิปบรรยาย", icon: "ti-search", color: "#0f766e" },
    "scholars": { category: "scholars", label: "ดูทำเนียบบุคคล", icon: "ti-users", color: "#7c3aed" },
    "quran": { category: "quran", label: "อ่านอัลกุรอาน", icon: "ti-book", color: "#059669" },
    "reader": { category: "reader", label: "ห้องอ่าน & สมุดโน้ต", icon: "ti-notebook", color: "#2563eb" },
    "books": { category: "campaigns", label: "ดูแคมเปญแจกหนังสือ", icon: "ti-gift", color: "#db2777" },
    "book-register": { category: "campaigns", label: "ลงทะเบียนรับหนังสือ", icon: "ti-forms", color: "#db2777" },
    "openhouse": { category: "openhouse", label: "แหล่งเรียนรู้", icon: "ti-map", color: "#0891b2" },
    "openhouse-campus": { category: "openhouse", label: "ดูข้อมูลสถาบัน", icon: "ti-school", color: "#0891b2" },
    "search": { category: "search", label: "ค้นหาในเว็บ", icon: "ti-search", color: "#0284c7" },
    "donate": { category: "donate", label: "หน้าสมทบทุน", icon: "ti-heart", color: "#dc2626" },
    "tracking-system": { category: "tracking", label: "เช็กพัสดุ", icon: "ti-package", color: "#6366f1" },
    "member": { category: "member", label: "แดชบอร์ดสมาชิก", icon: "ti-layout-dashboard", color: "var(--teal)" },
    "auth": { category: "auth", label: "เข้าสู่ระบบ/สมัคร", icon: "ti-login", color: "#64748b" },
    "admin": { category: "admin", label: "Admin Panel", icon: "ti-shield-check", color: "#475569" },
    "staff": { category: "admin", label: "Staff Workspace", icon: "ti-briefcase", color: "#475569" },
    "staff-work": { category: "admin", label: "งานสตาฟ", icon: "ti-clipboard-check", color: "#475569" },
    "staff-translation": { category: "admin", label: "แอพแปลบทความ", icon: "ti-language", color: "#475569" },
    "staff-members": { category: "admin", label: "จัดการสมาชิก", icon: "ti-users-group", color: "#475569" },
  }

  return map[seg] || { category: "other", label: "เปิดหน้าเว็บ", icon: "ti-world", color: "var(--t2)" }
}

export function extractSearchQuery(rawPath = "") {
  try {
    const u = new URL(String(rawPath || "/"), "https://talibclub.org")
    const q = u.searchParams.get("q") || u.searchParams.get("search") || u.searchParams.get("searchPlaylist") || u.searchParams.get("searchClip")
    return q ? q.trim() : ""
  } catch {
    return ""
  }
}

export async function logSearchEvent(searchTerm) {
  const clean = String(searchTerm || "").trim()
  if (clean.length < 2) return
  try {
    const sessionCount = Number(sessionStorage.getItem("talib_visit_log_count") || "0")
    if (sessionCount >= 35) return
    sessionStorage.setItem("talib_visit_log_count", String(sessionCount + 1))

    const user = auth.currentUser
    await addDoc(collection(db, "site_visits"), {
      createdAt: serverTimestamp(),
      userAgent: String(navigator.userAgent || "").slice(0, 500),
      path: `/search?q=${encodeURIComponent(clean)}`.slice(0, 250),
      uid: String(user?.uid || "unknown").slice(0, 120),
      displayName: String(user?.displayName || "unknown").slice(0, 250),
      email: String(user?.email || "unknown").slice(0, 250),
    })
  } catch {
    // Non-critical analytics write
  }
}

function escapeCsvCell(val) {
  const s = String(val ?? "")
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s
  return `"${safe.replace(/"/g, '""')}"`
}

export function exportVisitsToCsv(visits) {
  const headers = ["เวลา", "ชื่อผู้ใช้", "อีเมล", "UID", "กิจกรรม", "เส้นทาง (Path)", "อุปกรณ์", "OS", "เบราว์เซอร์"]
  const rows = visits.map(v => [
    v.date ? v.date.toLocaleString("th-TH") : "",
    v.uid !== "unknown" ? v.displayName : "ผู้เยี่ยมชมทั่วไป",
    v.email && v.email !== "unknown" ? v.email : "",
    v.uid || "unknown",
    v.activity?.label || "",
    v.decodedPath || v.path || "/",
    v.uaInfo?.deviceLabel || "",
    v.uaInfo?.os || "",
    v.uaInfo?.browser || "",
  ])

  const csv = "\uFEFF" + [headers, ...rows].map(r => r.map(escapeCsvCell).join(",")).join("\n")
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" })
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = `talib-activity-log-${new Date().toISOString().slice(0, 10)}.csv`
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
