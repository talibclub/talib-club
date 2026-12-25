import React, { useState, useEffect, useMemo } from "react"
import { createPortal } from "react-dom"
import { collection, getDocs, query, orderBy, where, getCountFromServer, writeBatch } from "firebase/firestore"
import { db } from "../../lib/firebase.js"
import toast from "react-hot-toast"
import { confirmAction } from "../../utils/feedback.jsx"
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts"
import {
  parseUserAgent,
  safeDecodePath,
  classifyVisitActivity,
  extractSearchQuery,
  exportVisitsToCsv,
  parseDownloadVisit,
} from "../../utils/visitAnalytics.js"

const ACTIVITY_FILTER_OPTIONS = [
  { id: "all", label: "ทุกกิจกรรม" },
  { id: "downloads", label: "ดาวน์โหลดไฟล์" },
  { id: "articles", label: "บทความ" },
  { id: "library", label: "ห้องสมุด" },
  { id: "quran", label: "อัลกุรอาน" },
  { id: "reader", label: "ห้องอ่าน/โน้ต" },
  { id: "media", label: "มีเดีย" },
  { id: "search", label: "ค้นหาในเว็บ" },
  { id: "scholars", label: "ทำเนียบบุคคล" },
  { id: "campaigns", label: "แจกหนังสือ" },
  { id: "member", label: "แดชบอร์ดสมาชิก" },
]

export default function AdminDashboard({ onNavigateTab }) {
  const [stats, setStats] = useState({ users: 0, sessions: 0, newUsers: 0, campaigns: 0 })
  const [contentStats, setContentStats] = useState({ articles: 0, books: 0, media: 0, scholars: 0 })
  const [visitorFilter, setVisitorFilter] = useState("")
  const [audienceFilter, setAudienceFilter] = useState("all") // all | member | guest
  const [activityFilter, setActivityFilter] = useState("all")
  const [selectedVisitor, setSelectedVisitor] = useState(null)
  const [chartData, setChartData] = useState([])
  const [allVisitors, setAllVisitors] = useState([])
  const [loading, setLoading] = useState(true)
  const [timeRange, setTimeRange] = useState("12h")
  const [downloadViewMode, setDownloadViewMode] = useState("members") // "members" | "files"
  const [downloadSearch, setDownloadSearch] = useState("")

  useEffect(() => {
    async function fetchData() {
      setLoading(true)
      try {
        const [usersSnap, campaignsSnap, artSnap, bookSnap, externalBookSnap, mediaSnap, scholarSnap] = await Promise.all([
          getCountFromServer(collection(db, "users")),
          getCountFromServer(collection(db, "book_registrations")),
          getCountFromServer(collection(db, "content_articles")).catch(() => null),
          getCountFromServer(collection(db, "content_books")).catch(() => null),
          getCountFromServer(query(collection(db, "content_books"), where("source", "==", "อัลมักตะบะฮ์ อัษรียะฮ์"))).catch(() => null),
          getCountFromServer(collection(db, "content_media")).catch(() => null),
          getCountFromServer(collection(db, "content_scholars")).catch(() => null),
        ])

        const totalBooks = bookSnap ? bookSnap.data().count : 0
        const externalBooks = externalBookSnap ? externalBookSnap.data().count : 0
        setContentStats({
          articles: artSnap ? artSnap.data().count : 0,
          books: Math.max(0, totalBooks - externalBooks),
          media: mediaSnap ? mediaSnap.data().count : 0,
          scholars: scholarSnap ? scholarSnap.data().count : 0,
        })

        let startDate = new Date()
        let formatKey = (d) => `${d.getHours().toString().padStart(2, "0")}:00`
        let intervals = 12
        let intervalMs = 60 * 60 * 1000

        if (timeRange === "12h") {
          startDate = new Date(startDate.getTime() - 12 * 60 * 60 * 1000)
          formatKey = (d) => `${d.getHours().toString().padStart(2, "0")}:00`
          intervals = 12
          intervalMs = 60 * 60 * 1000
        } else if (timeRange === "1d") {
          startDate = new Date(startDate.getTime() - 24 * 60 * 60 * 1000)
          formatKey = (d) => `${d.getHours().toString().padStart(2, "0")}:00`
          intervals = 24
          intervalMs = 60 * 60 * 1000
        } else if (timeRange === "7d") {
          startDate = new Date(startDate.getTime() - 7 * 24 * 60 * 60 * 1000)
          formatKey = (d) => `${d.getDate()}/${d.getMonth() + 1}`
          intervals = 7
          intervalMs = 24 * 60 * 60 * 1000
        } else if (timeRange === "30d") {
          startDate = new Date(startDate.getTime() - 30 * 24 * 60 * 60 * 1000)
          formatKey = (d) => `${d.getDate()}/${d.getMonth() + 1}`
          intervals = 30
          intervalMs = 24 * 60 * 60 * 1000
        } else if (timeRange === "1y") {
          startDate = new Date(startDate.getTime() - 365 * 24 * 60 * 60 * 1000)
          formatKey = (d) => `${d.getMonth() + 1}/${d.getFullYear().toString().slice(2)}`
        }

        const counts = {}
        const now = new Date()

        if (timeRange === "1y") {
          for (let i = 11; i >= 0; i--) {
            const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
            counts[`${d.getMonth() + 1}/${d.getFullYear().toString().slice(2)}`] = { reads: 0, users: 0 }
          }
        } else {
          for (let i = intervals - 1; i >= 0; i--) {
            const d = new Date(now.getTime() - i * intervalMs)
            counts[formatKey(d)] = { reads: 0, users: 0 }
          }
        }

        const sessionsSnap = await getDocs(query(collection(db, "site_visits"), where("createdAt", ">=", startDate), orderBy("createdAt", "asc")))
        const usersSnapList = await getDocs(query(collection(db, "users"), where("createdAt", ">=", startDate), orderBy("createdAt", "asc")))

        const visitorsList = []

        sessionsSnap.forEach(docSnap => {
          const data = docSnap.data()
          if (data.createdAt) {
            const date = data.createdAt.toDate ? data.createdAt.toDate() : new Date(data.createdAt)
            const key = timeRange === "1y" ? `${date.getMonth() + 1}/${date.getFullYear().toString().slice(2)}` : formatKey(date)
            if (counts[key] !== undefined) {
              counts[key].reads++
            }
            const rawPath = data.path || "/"
            visitorsList.push({
              id: docSnap.id,
              date,
              path: rawPath,
              decodedPath: safeDecodePath(rawPath),
              activity: classifyVisitActivity(rawPath),
              displayName: data.displayName || "unknown",
              email: data.email || "unknown",
              uid: data.uid || "unknown",
              userAgent: data.userAgent || "",
              uaInfo: parseUserAgent(data.userAgent || ""),
            })
          }
        })

        usersSnapList.forEach(docSnap => {
          const data = docSnap.data()
          if (data.createdAt) {
            const date = data.createdAt.toDate ? data.createdAt.toDate() : new Date(data.createdAt)
            const key = timeRange === "1y" ? `${date.getMonth() + 1}/${date.getFullYear().toString().slice(2)}` : formatKey(date)
            if (counts[key] !== undefined) {
              counts[key].users++
            }
          }
        })

        const formattedData = Object.keys(counts).map(k => ({
          name: k,
          reads: counts[k].reads,
          users: counts[k].users
        }))

        setStats({
          users: usersSnap.data().count,
          sessions: sessionsSnap.size,
          newUsers: usersSnapList.size,
          campaigns: campaignsSnap.data().count
        })

        visitorsList.sort((a, b) => b.date - a.date)
        setAllVisitors(visitorsList)
        setChartData(formattedData)
      } catch (err) {
        console.error("Dashboard error:", err)
      } finally {
        setLoading(false)
      }
    }
    fetchData()
  }, [timeRange])

  // Download Analytics: who downloaded which file and how many times (in selected timeRange)
  const downloadAnalytics = useMemo(() => {
    const byMemberMap = new Map()
    const byFileMap = new Map()
    let totalDownloads = 0

    allVisitors.forEach(v => {
      const parsed = parseDownloadVisit(v.path)
      if (!parsed) return
      totalDownloads += 1

      const isMember = Boolean(v.uid && v.uid !== "unknown")
      const memberKey = isMember ? v.uid : `guest:${v.email || "anonymous"}`
      const memberLabel = isMember ? (v.displayName || v.email || "สมาชิก") : "ผู้เยี่ยมชมทั่วไป (ยังไม่ล็อกอิน)"

      let memberEntry = byMemberMap.get(memberKey)
      if (!memberEntry) {
        memberEntry = {
          key: memberKey,
          uid: v.uid,
          isMember,
          displayName: memberLabel,
          email: isMember ? (v.email || "-") : "-",
          totalCount: 0,
          lastAt: v.rawDate || null,
          files: new Map(),
        }
        byMemberMap.set(memberKey, memberEntry)
      }
      memberEntry.totalCount += 1
      if (v.rawDate && (!memberEntry.lastAt || v.rawDate > memberEntry.lastAt)) {
        memberEntry.lastAt = v.rawDate
      }
      const prevFile = memberEntry.files.get(parsed.itemId)
      if (prevFile) {
        prevFile.count += 1
      } else {
        memberEntry.files.set(parsed.itemId, { id: parsed.itemId, title: parsed.title, count: 1 })
      }

      let fileEntry = byFileMap.get(parsed.itemId)
      if (!fileEntry) {
        fileEntry = {
          id: parsed.itemId,
          title: parsed.title,
          count: 0,
          downloaders: new Set(),
        }
        byFileMap.set(parsed.itemId, fileEntry)
      }
      fileEntry.count += 1
      fileEntry.downloaders.add(memberKey)
    })

    const q = downloadSearch.trim().toLowerCase()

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
      .sort((a, b) => b.totalCount - a.totalCount)

    const byFile = Array.from(byFileMap.values())
      .map(f => ({
        id: f.id,
        title: f.title,
        count: f.count,
        uniqueUsers: f.downloaders.size,
      }))
      .filter(f => !q || f.title.toLowerCase().includes(q))
      .sort((a, b) => b.count - a.count)

    return { totalDownloads, byMember, byFile }
  }, [allVisitors, downloadSearch])

  // Behavioral Insights: Member vs Guest, Device breakdown, Top Pages
  const insights = useMemo(() => {
    const total = allVisitors.length
    let memberHits = 0
    let mobileHits = 0
    let tabletHits = 0
    let desktopHits = 0
    const pageCounts = new Map()
    const searchCounts = new Map()
    const uniqueMemberUids = new Set()

    allVisitors.forEach(v => {
      if (v.uid && v.uid !== "unknown") {
        memberHits++
        uniqueMemberUids.add(v.uid)
      }
      if (v.uaInfo.deviceType === "mobile") mobileHits++
      else if (v.uaInfo.deviceType === "tablet") tabletHits++
      else desktopHits++

      const qTerm = extractSearchQuery(v.path)
      if (qTerm) {
        const lower = qTerm.toLowerCase()
        const prevQ = searchCounts.get(lower)
        if (prevQ) prevQ.count++
        else searchCounts.set(lower, { term: qTerm, count: 1 })
      }

      const key = v.decodedPath || "/"
      const prev = pageCounts.get(key)
      if (prev) prev.count++
      else pageCounts.set(key, { path: key, label: v.activity.label, icon: v.activity.icon, color: v.activity.color, count: 1 })
    })

    const topPages = Array.from(pageCounts.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 6)

    const topSearches = Array.from(searchCounts.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 10)

    return {
      total,
      memberHits,
      guestHits: total - memberHits,
      uniqueMembers: uniqueMemberUids.size,
      mobileHits,
      tabletHits,
      desktopHits,
      topPages,
      topSearches,
    }
  }, [allVisitors])

  const filteredVisitors = useMemo(() => {
    const q = visitorFilter.trim().toLowerCase()
    return allVisitors.filter(v => {
      if (audienceFilter === "member" && v.uid === "unknown") return false
      if (audienceFilter === "guest" && v.uid !== "unknown") return false
      if (activityFilter !== "all" && v.activity.category !== activityFilter) return false
      if (!q) return true
      return (
        String(v.displayName || "").toLowerCase().includes(q) ||
        String(v.email || "").toLowerCase().includes(q) ||
        String(v.decodedPath || "").toLowerCase().includes(q) ||
        String(v.activity.label || "").toLowerCase().includes(q) ||
        String(v.uaInfo.os || "").toLowerCase().includes(q) ||
        String(v.uaInfo.browser || "").toLowerCase().includes(q)
      )
    })
  }, [allVisitors, visitorFilter, audienceFilter, activityFilter])

  const selectedVisitorTimeline = useMemo(() => {
    if (!selectedVisitor) return []
    if (selectedVisitor.uid && selectedVisitor.uid !== "unknown") {
      return allVisitors.filter(v => v.uid === selectedVisitor.uid)
    }
    return allVisitors.filter(v => v.uid === "unknown" && v.userAgent === selectedVisitor.userAgent)
  }, [selectedVisitor, allVisitors])

  const timeRangeLabel = {
    "12h": "12 ชั่วโมงย้อนหลัง (รายชั่วโมง)",
    "1d": "24 ชั่วโมงย้อนหลัง (รายชั่วโมง)",
    "7d": "7 วันย้อนหลัง (รายวัน)",
    "30d": "30 วันย้อนหลัง (รายวัน)",
    "1y": "1 ปีเต็ม (รายเดือน)",
  }[timeRange]

  const [fixing, setFixing] = useState(false)
  const fixDb = async () => {
    const ok = await confirmAction({
      title: "ซ่อมแซมตัวเลขสถิติ?",
      message: "ฟังก์ชันนี้จะทำความสะอาดข้อมูลที่ถูกลบซ่อนอยู่ (soft delete) ออกจากฐานข้อมูลทั้งหมด เพื่อให้ตัวเลขนับรวมตรงกับความจริง ยืนยันการทำงาน?",
      confirmText: "ยืนยัน",
      danger: true,
    })
    if (!ok) return
    setFixing(true)
    try {
      const collections = ["content_articles", "content_books", "content_media", "content_scholars"]
      let totalDeleted = 0
      for (const col of collections) {
        const snap = await getDocs(collection(db, col))
        const toDelete = snap.docs.filter(d => d.data().deleted === true)
        for (let i = 0; i < toDelete.length; i += 450) {
          const batch = writeBatch(db)
          const chunk = toDelete.slice(i, i + 450)
          chunk.forEach(docSnap => batch.delete(docSnap.ref))
          await batch.commit()
          totalDeleted += chunk.length
        }
      }
      toast.success(`ลบข้อมูลที่ตกค้างสำเร็จทั้งหมด ${totalDeleted} รายการ`)
    } catch (e) {
      toast.error("เกิดข้อผิดพลาด: " + e.message)
    }
    setFixing(false)
  }

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12, marginBottom: 24 }}>
        <div>
          <h2><i className="ti ti-chart-bar" style={{ color: "var(--teal)", marginRight: 8 }}></i> ภาพรวมระบบ (Dashboard)</h2>
          <p style={{ marginTop: 6 }}>สถิติการใช้งาน พฤติกรรมการเข้าชม และข้อมูลทั้งหมดในระบบ</p>
        </div>
        <button onClick={fixDb} disabled={fixing} className="btn btn-sm" style={{ background: "var(--red)", color: "white", padding: "8px 16px", borderRadius: 10, border: "none", cursor: "pointer" }}>
          {fixing ? "กำลังเคลียร์..." : "ซ่อมแซมตัวเลขสถิติ"}
        </button>
      </div>

      <div className="admin-stats-grid">
        <div className="card" style={{ padding: 20, textAlign: "center", borderTop: "4px solid var(--teal)" }}>
          <div style={{ fontSize: 13, color: "var(--t2)", marginBottom: 8 }}>ผู้ใช้งานทั้งหมด</div>
          <div style={{ fontSize: 32, fontWeight: 700, color: "var(--text)" }}>{loading ? "..." : stats.users}</div>
        </div>
        <div className="card" style={{ padding: 20, textAlign: "center", borderTop: "4px solid #f5a623" }}>
          <div style={{ fontSize: 13, color: "var(--t2)", marginBottom: 8 }}>สมาชิกใหม่ ({timeRangeLabel})</div>
          <div style={{ fontSize: 32, fontWeight: 700, color: "var(--text)" }}>{loading ? "..." : stats.newUsers}</div>
        </div>
        <div className="card" style={{ padding: 20, textAlign: "center", borderTop: "4px solid #8e44ad" }}>
          <div style={{ fontSize: 13, color: "var(--t2)", marginBottom: 8 }}>กิจกรรม/การเปิดหน้า ({timeRangeLabel})</div>
          <div style={{ fontSize: 32, fontWeight: 700, color: "var(--text)" }}>{loading ? "..." : stats.sessions}</div>
        </div>
        <div className="card" style={{ padding: 20, textAlign: "center", borderTop: "4px solid #e05555" }}>
          <div style={{ fontSize: 13, color: "var(--t2)", marginBottom: 8 }}>ยอดลงทะเบียนรับหนังสือ</div>
          <div style={{ fontSize: 32, fontWeight: 700, color: "var(--text)" }}>{loading ? "..." : stats.campaigns}</div>
        </div>
      </div>

      {/* Quick Content Jump Cards */}
      <div className="admin-quick-grid">
        {[
          { tab: "articles", label: "บทความทั้งหมด", count: contentStats.articles, icon: "ti-file-text" },
          { tab: "library", label: "หนังสือ & PDF", count: contentStats.books, icon: "ti-books" },
          { tab: "media", label: "คลังมีเดีย", count: contentStats.media, icon: "ti-player-play" },
          { tab: "scholars", label: "ทำเนียบอุลามาอฺ", count: contentStats.scholars, icon: "ti-users" },
        ].map(c => (
          <button
            key={c.tab}
            type="button"
            className="card admin-quick-card"
            onClick={() => onNavigateTab?.(c.tab)}
          >
            <span className="admin-quick-icon"><i className={`ti ${c.icon}`} /></span>
            <div style={{ flex: 1, minWidth: 0, textAlign: "left" }}>
              <div style={{ fontSize: 18, fontWeight: 700, color: "var(--text)", lineHeight: 1.1 }}>{loading ? "..." : c.count}</div>
              <div style={{ fontSize: 11.5, color: "var(--t2)", marginTop: 2 }}>{c.label}</div>
            </div>
            <i className="ti ti-chevron-right" style={{ color: "var(--t3)", opacity: 0.6 }} />
          </button>
        ))}
      </div>

      {/* Chart */}
      <div className="card" style={{ padding: 20, position: "relative" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20, flexWrap: "wrap", gap: 10 }}>
          <h3 style={{ fontSize: 16, margin: 0 }}>สถิติการใช้งาน และ สมาชิกใหม่</h3>
          <select
            value={timeRange}
            onChange={e => setTimeRange(e.target.value)}
            disabled={loading}
            style={{
              padding: "6px 12px",
              borderRadius: 8,
              border: "1px solid var(--br)",
              background: "var(--bg2)",
              fontSize: 13,
              color: "var(--text)",
              cursor: loading ? "not-allowed" : "pointer"
            }}
          >
            <option value="12h">12 ชั่วโมงย้อนหลัง</option>
            <option value="1d">24 ชั่วโมงย้อนหลัง</option>
            <option value="7d">7 วันล่าสุด</option>
            <option value="30d">30 วันล่าสุด</option>
            <option value="1y">1 ปีล่าสุด</option>
          </select>
        </div>

        {loading && (
          <div style={{ position: "absolute", inset: 0, background: "var(--nav-bg)", zIndex: 10, display: "flex", alignItems: "center", justifyContent: "center", borderRadius: 16 }}>
            <i className="ti ti-loader-2 spin" style={{ fontSize: 32, color: "var(--teal)" }}></i>
          </div>
        )}

        <div style={{ height: 280, width: "100%" }}>
          {chartData.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--br2)" />
                <XAxis dataKey="name" tick={{ fill: "var(--t2)", fontSize: 12 }} axisLine={{ stroke: "var(--br)" }} tickLine={false} />
                <YAxis tick={{ fill: "var(--t2)", fontSize: 12 }} axisLine={false} tickLine={false} />
                <Tooltip
                  cursor={{ fill: "var(--bg2)" }}
                  contentStyle={{ background: "var(--card)", border: "1px solid var(--br)", borderRadius: 8, boxShadow: "0 4px 12px rgba(0,0,0,0.1)" }}
                  itemStyle={{ fontWeight: 600 }}
                  formatter={(value, name) => {
                    if (name === "สมาชิกใหม่") return [value + " คน", name]
                    if (name === "การเข้าชมเว็บ") return [value + " ครั้ง", name]
                    return [value, name]
                  }}
                />
                <Bar dataKey="users" name="สมาชิกใหม่" fill="#f5a623" radius={[4, 4, 0, 0]} barSize={20} />
                <Bar dataKey="reads" name="การเข้าชมเว็บ" fill="var(--teal)" radius={[4, 4, 0, 0]} barSize={20} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div style={{ height: "100%", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--t3)", fontSize: 14 }}>
              ยังไม่มีข้อมูลการใช้งานในช่วงเวลานี้
            </div>
          )}
        </div>
      </div>

      {/* Audience + Device + Top Pages Insights */}
      {!loading && insights.total > 0 && (
        <div className="grid2" style={{ marginTop: 20, gap: 16 }}>
          <div className="card" style={{ padding: 20 }}>
            <h3 style={{ fontSize: 15, margin: "0 0 14px 0", display: "flex", alignItems: "center", gap: 8 }}>
              <i className="ti ti-device-analytics" style={{ color: "var(--teal)" }} />
              สัดส่วนผู้ใช้งาน &amp; อุปกรณ์
            </h3>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10, marginBottom: 14 }}>
              <div style={{ padding: 12, borderRadius: 12, background: "var(--bg2)" }}>
                <div style={{ fontSize: 11.5, color: "var(--t3)" }}>สมาชิกที่ใช้งาน</div>
                <div style={{ fontSize: 20, fontWeight: 700, color: "var(--teal)" }}>
                  {insights.memberHits} <span style={{ fontSize: 11, fontWeight: 400, color: "var(--t2)" }}>ครั้ง ({insights.uniqueMembers} คน)</span>
                </div>
              </div>
              <div style={{ padding: 12, borderRadius: 12, background: "var(--bg2)" }}>
                <div style={{ fontSize: 11.5, color: "var(--t3)" }}>ผู้เยี่ยมชมทั่วไป</div>
                <div style={{ fontSize: 20, fontWeight: 700, color: "var(--text)" }}>
                  {insights.guestHits} <span style={{ fontSize: 11, fontWeight: 400, color: "var(--t2)" }}>ครั้ง</span>
                </div>
              </div>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8 }}>
              {[
                { label: "มือถือ", count: insights.mobileHits, icon: "ti-device-mobile" },
                { label: "แท็บเล็ต", count: insights.tabletHits, icon: "ti-device-tablet" },
                { label: "คอมพิวเตอร์", count: insights.desktopHits, icon: "ti-device-desktop" },
              ].map(d => {
                const pct = insights.total ? Math.round((d.count / insights.total) * 100) : 0
                return (
                  <div key={d.label} style={{ padding: "10px 8px", borderRadius: 10, border: "0.5px solid var(--br)", textAlign: "center" }}>
                    <i className={`ti ${d.icon}`} style={{ fontSize: 18, color: "var(--teal)", display: "block", marginBottom: 4 }} />
                    <div style={{ fontSize: 14, fontWeight: 700, color: "var(--text)" }}>{pct}%</div>
                    <div style={{ fontSize: 11, color: "var(--t3)" }}>{d.label} ({d.count})</div>
                  </div>
                )
              })}
            </div>
          </div>

          <div className="card" style={{ padding: 20 }}>
            <h3 style={{ fontSize: 15, margin: "0 0 14px 0", display: "flex", alignItems: "center", gap: 8 }}>
              <i className="ti ti-flame" style={{ color: "#f59e0b" }} />
              หน้าที่ถูกเข้าชมมากที่สุด
            </h3>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {insights.topPages.map((p, idx) => {
                const pct = Math.round((p.count / insights.total) * 100)
                return (
                  <div key={p.path + idx} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, fontSize: 12.5 }}>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 6, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        <i className={`ti ${p.icon}`} style={{ color: p.color, flexShrink: 0 }} />
                        <strong style={{ color: "var(--text)", fontWeight: 500 }}>{p.label}</strong>
                        <span style={{ color: "var(--t3)", fontSize: 11.5 }}>{p.path}</span>
                      </span>
                      <span style={{ fontWeight: 600, color: "var(--teal)", flexShrink: 0 }}>{p.count} ({pct}%)</span>
                    </div>
                    <div style={{ height: 5, borderRadius: 99, background: "var(--bg2)", overflow: "hidden" }}>
                      <div style={{ width: `${Math.max(4, pct)}%`, height: "100%", background: "var(--teal)", borderRadius: 99 }} />
                    </div>
                  </div>
                )
              })}
            </div>
            {insights.topSearches.length > 0 && (
              <div style={{ marginTop: 16, paddingTop: 14, borderTop: "0.5px solid var(--br2)" }}>
                <div style={{ fontSize: 12.5, fontWeight: 600, color: "var(--text)", marginBottom: 8, display: "flex", alignItems: "center", gap: 6 }}>
                  <i className="ti ti-search" style={{ color: "var(--teal)" }} />
                  คำค้นหายอดนิยม
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                  {insights.topSearches.map(s => (
                    <button
                      key={s.term}
                      type="button"
                      onClick={() => setVisitorFilter(s.term)}
                      className="tag tag-teal"
                      style={{ border: "none", cursor: "pointer", padding: "4px 10px", fontSize: 11.5 }}
                    >
                      {s.term} ({s.count})
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* File Download Analytics Panel */}
      <div className="card" style={{ padding: 20, marginTop: 20 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 14 }}>
          <div>
            <h3 style={{ fontSize: 16, margin: 0, display: "flex", alignItems: "center", gap: 8 }}>
              <i className="ti ti-file-download" style={{ color: "var(--teal)" }} />
              สถิติการดาวน์โหลดไฟล์ ({downloadAnalytics.totalDownloads} ครั้ง)
            </h3>
            <p style={{ fontSize: 12, color: "var(--t3)", margin: "4px 0 0" }}>
              แสดงว่าสมาชิกคนไหนดาวน์โหลดไฟล์อะไรไปแล้วบ้าง ในช่วงเวลาที่เลือกด้านบน
            </p>
          </div>
          <div style={{ display: "inline-flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
            <input
              type="text"
              value={downloadSearch}
              onChange={(e) => setDownloadSearch(e.target.value)}
              placeholder="ค้นหาชื่อสมาชิกหรือชื่อไฟล์..."
              style={{ padding: "6px 12px", borderRadius: 10, border: "1px solid var(--br)", background: "var(--bg2)", fontSize: 12.5, minWidth: 190 }}
            />
            <button
              type="button"
              onClick={() => setDownloadViewMode("members")}
              className={`btn btn-sm ${downloadViewMode === "members" ? "btn-teal" : "btn-outline"}`}
              style={{ padding: "6px 12px", fontSize: 12, borderRadius: 10 }}
            >
              แยกตามสมาชิก ({downloadAnalytics.byMember.length})
            </button>
            <button
              type="button"
              onClick={() => setDownloadViewMode("files")}
              className={`btn btn-sm ${downloadViewMode === "files" ? "btn-teal" : "btn-outline"}`}
              style={{ padding: "6px 12px", fontSize: 12, borderRadius: 10 }}
            >
              แยกตามไฟล์ ({downloadAnalytics.byFile.length})
            </button>
          </div>
        </div>

        {downloadAnalytics.totalDownloads === 0 ? (
          <div style={{ padding: "24px 12px", textAlign: "center", color: "var(--t3)", fontSize: 13 }}>
            ยังไม่มีประวัติการดาวน์โหลดไฟล์ในช่วงเวลานี้ (ระบบจะเริ่มบันทึกทุกครั้งที่มีการกดดาวน์โหลด PDF)
          </div>
        ) : downloadViewMode === "members" ? (
          <div style={{ display: "grid", gap: 10, maxHeight: 340, overflowY: "auto" }}>
            {downloadAnalytics.byMember.map(m => (
              <div
                key={m.key}
                style={{
                  padding: "12px 14px",
                  borderRadius: 12,
                  background: "var(--bg2)",
                  border: "0.5px solid var(--br)",
                  display: "flex",
                  flexDirection: "column",
                  gap: 8,
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <div>
                    <strong style={{ fontSize: 13.5, color: "var(--text)" }}>{m.displayName}</strong>
                    {m.isMember && m.email !== "-" && (
                      <span style={{ fontSize: 11.5, color: "var(--t3)", marginLeft: 8 }}>{m.email}</span>
                    )}
                  </div>
                  <span className="tag tag-teal" style={{ fontSize: 11.5, fontWeight: 600 }}>
                    รวม {m.totalCount} ครั้ง ({m.fileList.length} ไฟล์)
                  </span>
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                  {m.fileList.map(f => (
                    <span
                      key={f.id}
                      style={{
                        fontSize: 12,
                        padding: "4px 10px",
                        borderRadius: 8,
                        background: "var(--card)",
                        border: "0.5px solid var(--br)",
                        color: "var(--text)",
                      }}
                    >
                      📄 {f.title} <strong style={{ color: "var(--teal)" }}>×{f.count}</strong>
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div style={{ display: "grid", gap: 8, maxHeight: 340, overflowY: "auto" }}>
            {downloadAnalytics.byFile.map(f => (
              <div
                key={f.id}
                style={{
                  padding: "10px 14px",
                  borderRadius: 10,
                  background: "var(--bg2)",
                  border: "0.5px solid var(--br)",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 10,
                  flexWrap: "wrap",
                }}
              >
                <span style={{ fontSize: 13, fontWeight: 500, color: "var(--text)" }}>📄 {f.title}</span>
                <span style={{ fontSize: 12, color: "var(--t2)" }}>
                  <strong style={{ color: "var(--teal)" }}>{f.count} ครั้ง</strong> · {f.uniqueUsers} คน
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Detailed Activity Log */}
      <div className="card" style={{ padding: 20, marginTop: 20 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 14 }}>
          <div>
            <h3 style={{ fontSize: 16, margin: 0, display: "flex", alignItems: "center", gap: 8 }}>
              <i className="ti ti-activity" style={{ color: "var(--teal)" }} />
              ประวัติการใช้งานแบบละเอียด ({filteredVisitors.length} รายการ)
            </h3>
            <p style={{ fontSize: 12, color: "var(--t3)", margin: "4px 0 0" }}>
              คลิกที่แถวใดก็ได้เพื่อดูไทม์ไลน์เส้นทางการใช้งานทั้งหมดของคนนั้น
            </p>
          </div>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            disabled={filteredVisitors.length === 0}
            onClick={() => exportVisitsToCsv(filteredVisitors)}
            style={{ padding: "7px 14px", fontSize: 12, borderRadius: 10 }}
          >
            <i className="ti ti-download" /> Export CSV
          </button>
        </div>

        {/* Filter Bar */}
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 16 }}>
          <input
            type="text"
            value={visitorFilter}
            onChange={(e) => setVisitorFilter(e.target.value)}
            placeholder="ค้นหาชื่อ, อีเมล, URL, OS หรือเบราว์เซอร์..."
            aria-label="ค้นหาประวัติการใช้งาน"
            style={{
              flex: "1 1 220px",
              padding: "8px 12px",
              borderRadius: 10,
              border: "0.5px solid var(--br)",
              background: "var(--bg2)",
              color: "var(--text)",
              fontSize: 13,
            }}
          />
          <select
            value={audienceFilter}
            onChange={(e) => setAudienceFilter(e.target.value)}
            aria-label="กรองกลุ่มผู้ใช้งาน"
            style={{ padding: "8px 12px", borderRadius: 10, border: "0.5px solid var(--br)", background: "var(--bg2)", color: "var(--text)", fontSize: 13 }}
          >
            <option value="all">ผู้ใช้ทั้งหมด</option>
            <option value="member">เฉพาะสมาชิก</option>
            <option value="guest">ผู้เยี่ยมชมทั่วไป</option>
          </select>
          <select
            value={activityFilter}
            onChange={(e) => setActivityFilter(e.target.value)}
            aria-label="กรองประเภทกิจกรรม"
            style={{ padding: "8px 12px", borderRadius: 10, border: "0.5px solid var(--br)", background: "var(--bg2)", color: "var(--text)", fontSize: 13 }}
          >
            {ACTIVITY_FILTER_OPTIONS.map(opt => (
              <option key={opt.id} value={opt.id}>{opt.label}</option>
            ))}
          </select>
        </div>

        {loading ? (
          <div style={{ color: "var(--t2)", fontSize: 14, padding: "20px 0" }}>กำลังโหลดข้อมูล...</div>
        ) : filteredVisitors.length === 0 ? (
          <div style={{ color: "var(--t3)", fontSize: 14, padding: "24px 0", textAlign: "center" }}>ไม่พบประวัติการใช้งานที่ตรงเงื่อนไข</div>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
              <thead>
                <tr style={{ borderBottom: "1px solid var(--br)", color: "var(--t2)", textAlign: "left" }}>
                  <th style={{ padding: "10px 8px", fontWeight: 600 }}>เวลา</th>
                  <th style={{ padding: "10px 8px", fontWeight: 600 }}>ผู้ใช้งาน</th>
                  <th style={{ padding: "10px 8px", fontWeight: 600 }}>กิจกรรม &amp; หน้าเว็บ</th>
                  <th style={{ padding: "10px 8px", fontWeight: 600 }}>อุปกรณ์ / เบราว์เซอร์</th>
                </tr>
              </thead>
              <tbody>
                {filteredVisitors.slice(0, 200).map(v => {
                  const isMember = v.uid !== "unknown"
                  return (
                    <tr
                      key={v.id}
                      onClick={() => setSelectedVisitor(v)}
                      style={{ borderBottom: "0.5px solid var(--br2)", cursor: "pointer", transition: "background 0.14s" }}
                      onMouseEnter={(e) => { e.currentTarget.style.background = "var(--bg2)" }}
                      onMouseLeave={(e) => { e.currentTarget.style.background = "transparent" }}
                    >
                      <td style={{ padding: "10px 8px", color: "var(--t2)", whiteSpace: "nowrap", fontSize: 12 }}>
                        {v.date.toLocaleString("th-TH", { dateStyle: "short", timeStyle: "medium" })}
                      </td>
                      <td style={{ padding: "10px 8px" }}>
                        <div style={{ fontWeight: 500, color: isMember ? "var(--teal)" : "var(--t2)", display: "flex", alignItems: "center", gap: 5 }}>
                          <i className={`ti ${isMember ? "ti-user-check" : "ti-user"}`} style={{ fontSize: 14 }} />
                          <span>{isMember ? v.displayName : "ผู้เยี่ยมชมทั่วไป"}</span>
                        </div>
                        {isMember && v.email && v.email !== "unknown" && (
                          <div style={{ fontSize: 11, color: "var(--t3)", marginTop: 1 }}>{v.email}</div>
                        )}
                      </td>
                      <td style={{ padding: "10px 8px", maxWidth: 340 }}>
                        <div style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 11.5, fontWeight: 600, color: v.activity.color, background: "var(--bg2)", padding: "2px 8px", borderRadius: 99, marginBottom: 3 }}>
                          <i className={`ti ${v.activity.icon}`} style={{ fontSize: 12 }} />
                          {v.activity.label}
                        </div>
                        <div style={{ fontSize: 12, color: "var(--text)", wordBreak: "break-all" }}>
                          {v.decodedPath}
                        </div>
                      </td>
                      <td style={{ padding: "10px 8px", whiteSpace: "nowrap", fontSize: 12, color: "var(--t2)" }}>
                        <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                          <i className={`ti ${v.uaInfo.icon}`} style={{ color: "var(--teal)", fontSize: 14 }} />
                          {v.uaInfo.os} · {v.uaInfo.browser}
                        </span>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* User Activity Journey Modal */}
      {selectedVisitor && createPortal(
        <div
          className="gsearch-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="รายละเอียดประวัติการใช้งาน"
          onClick={(e) => { if (e.target === e.currentTarget) setSelectedVisitor(null) }}
        >
          <div className="gsearch-modal" style={{ maxWidth: 640 }}>
            <div className="gsearch-handle" aria-hidden="true" />
            <div style={{ padding: "16px 20px", borderBottom: "0.5px solid var(--br2)", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 15, fontWeight: 700, color: "var(--text)" }}>
                  {selectedVisitor.uid !== "unknown" ? selectedVisitor.displayName : "ผู้เยี่ยมชมทั่วไป (Guest)"}
                </div>
                <div style={{ fontSize: 12, color: "var(--t3)", marginTop: 2 }}>
                  {selectedVisitor.email !== "unknown" ? `${selectedVisitor.email} · ` : ""}
                  {selectedVisitor.uaInfo.deviceLabel} ({selectedVisitor.uaInfo.os} · {selectedVisitor.uaInfo.browser})
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedVisitor(null)}
                className="scholar-drawer-close"
                aria-label="ปิดหน้าต่าง"
              >
                <i className="ti ti-x" style={{ fontSize: 16 }} />
              </button>
            </div>

            <div style={{ padding: "14px 20px", overflowY: "auto", flex: 1 }}>
              <div style={{ fontSize: 12, fontWeight: 600, color: "var(--teal)", marginBottom: 12 }}>
                ไทม์ไลน์กิจกรรมในช่วงเวลานี้ ({selectedVisitorTimeline.length} รายการ)
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {selectedVisitorTimeline.map(ev => (
                  <div key={ev.id} style={{ padding: "10px 12px", borderRadius: 12, background: "var(--bg2)", border: "0.5px solid var(--br2)", display: "flex", flexDirection: "column", gap: 4 }}>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12.5, fontWeight: 600, color: ev.activity.color }}>
                        <i className={`ti ${ev.activity.icon}`} />
                        {ev.activity.label}
                      </span>
                      <span style={{ fontSize: 11, color: "var(--t3)" }}>
                        {ev.date.toLocaleString("th-TH", { dateStyle: "short", timeStyle: "medium" })}
                      </span>
                    </div>
                    <a href={ev.path} target="_blank" rel="noreferrer" style={{ fontSize: 12, color: "var(--text)", wordBreak: "break-all", textDecoration: "none" }}>
                      {ev.decodedPath}
                    </a>
                  </div>
                ))}
              </div>

              {selectedVisitor.userAgent && (
                <div style={{ marginTop: 16, padding: 10, borderRadius: 10, background: "var(--surface)", fontSize: 11, color: "var(--t3)", wordBreak: "break-all" }}>
                  <strong>User-Agent:</strong> {selectedVisitor.userAgent}
                </div>
              )}
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  )
}
