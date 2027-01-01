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
} from "../../utils/visitAnalytics.js"
import DownloadAnalyticsPanel from "./components/DownloadAnalyticsPanel.jsx"
import AppSelect from "../../components/AppSelect.jsx"

const ACTIVITY_FILTER_OPTIONS = [
  { id: "all", label: "ทุกกิจกรรม" },
  { id: "downloads", label: "ดาวน์โหลดไฟล์" },
  { id: "outbound", label: "คลิกลิงก์อัลมักตะบะฮ์" },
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
  const [visibleLogs, setVisibleLogs] = useState(25)
  const [selectedVisitor, setSelectedVisitor] = useState(null)
  const [chartData, setChartData] = useState([])
  const [allVisitors, setAllVisitors] = useState([])
  const [maktabahClicks, setMaktabahClicks] = useState([])
  const [loadingMaktabah, setLoadingMaktabah] = useState(true)
  const [loading, setLoading] = useState(true)
  const [timeRange, setTimeRange] = useState("12h")

  // Fetch all-time click logs for Al-Maktabah Al-Athariyah link
  useEffect(() => {
    let active = true
    async function fetchMaktabahClicks() {
      setLoadingMaktabah(true)
      try {
        const snap = await getDocs(
          query(
            collection(db, "site_visits"),
            where("path", ">=", "/outbound/almaktabah"),
            where("path", "<", "/outbound/almaktabah\uf8ff")
          )
        )
        if (!active) return
        const rows = snap.docs
          .map((d) => {
            const data = d.data()
            const date = data.createdAt?.toDate ? data.createdAt.toDate() : new Date(data.createdAt || 0)
            return {
              id: d.id,
              date,
              uid: data.uid || "unknown",
              displayName: data.displayName || "ผู้เยี่ยมชมทั่วไป",
              email: data.email || "-",
              path: data.path || "/outbound/almaktabah",
              uaInfo: parseUserAgent(data.userAgent || ""),
            }
          })
          .sort((a, b) => b.date - a.date)
        setMaktabahClicks(rows)
      } catch (err) {
        console.error("Failed to fetch Al-Maktabah click logs:", err)
      } finally {
        if (active) setLoadingMaktabah(false)
      }
    }
    fetchMaktabahClicks()
    return () => { active = false }
  }, [])

  const maktabahByMember = useMemo(() => {
    const map = new Map()
    for (const row of maktabahClicks) {
      const isMember = row.uid && row.uid !== "unknown"
      const key = isMember ? row.uid : `guest:${row.uaInfo.os}:${row.uaInfo.browser}`
      const prev = map.get(key)
      if (prev) {
        prev.count += 1
        if (row.date > prev.lastDate) prev.lastDate = row.date
      } else {
        map.set(key, {
          key,
          isMember,
          uid: row.uid,
          displayName: isMember ? row.displayName : "ผู้เยี่ยมชมทั่วไป (ไม่ได้ล็อกอิน)",
          email: isMember && row.email !== "-" && row.email !== "unknown" ? row.email : "",
          count: 1,
          lastDate: row.date,
          uaInfo: row.uaInfo,
        })
      }
    }
    return Array.from(map.values()).sort((a, b) => b.lastDate - a.lastDate)
  }, [maktabahClicks])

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

        if (timeRange === "today") {
          startDate = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate(), 0, 0, 0, 0)
          formatKey = (d) => `${d.getHours().toString().padStart(2, "0")}:00`
          intervals = Math.max(1, new Date().getHours() + 1)
          intervalMs = 60 * 60 * 1000
        } else if (timeRange === "12h") {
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

  useEffect(() => {
    setVisibleLogs(25)
  }, [visitorFilter, audienceFilter, activityFilter, timeRange])

  const selectedVisitorTimeline = useMemo(() => {
    if (!selectedVisitor) return []
    if (selectedVisitor.uid && selectedVisitor.uid !== "unknown") {
      return allVisitors.filter(v => v.uid === selectedVisitor.uid)
    }
    return allVisitors.filter(v => v.uid === "unknown" && v.userAgent === selectedVisitor.userAgent)
  }, [selectedVisitor, allVisitors])

  const timeRangeLabel = {
    "today": "วันนี้ (ตั้งแต่ 00:00)",
    "12h": "12 ชั่วโมงย้อนหลัง (รายชั่วโมง)",
    "1d": "24 ชั่วโมงย้อนหลัง (รายชั่วโมง)",
    "7d": "7 วันย้อนหลัง (รายวัน)",
    "30d": "30 วันย้อนหลัง (รายวัน)",
    "1y": "1 ปีเต็ม (รายเดือน)",
  }[timeRange]

  const shortRangeLabel = {
    "today": "วันนี้",
    "12h": "12 ชม. ล่าสุด",
    "1d": "24 ชม. ล่าสุด",
    "7d": "7 วันล่าสุด",
    "30d": "30 วันล่าสุด",
    "1y": "1 ปีล่าสุด",
  }[timeRange] || "ช่วงที่เลือก"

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
      <div className="admin-section-header">
        <div>
          <h2 className="admin-section-title">
            <i className="ti ti-chart-bar" style={{ color: "var(--teal)" }}></i>
            <span>ภาพรวมระบบ</span>
          </h2>
          <p className="admin-section-desc">สถิติผู้ใช้งาน พฤติกรรมการเข้าชม และการดาวน์โหลดทั้งหมด</p>
        </div>
        <button
          type="button"
          onClick={fixDb}
          disabled={fixing}
          className="btn btn-outline admin-maintenance-btn"
          title="ลบข้อมูลที่ถูกซ่อน (soft delete) เพื่อซ่อมตัวเลขสถิติให้ตรงความจริง"
        >
          <i className={`ti ${fixing ? "ti-loader-2 spin" : "ti-tool"}`} />
          <span>{fixing ? "กำลังเคลียร์..." : "ซ่อมแซมตัวเลขสถิติ"}</span>
        </button>
      </div>

      <div className="admin-stats-grid">
        {[
          { label: "ผู้ใช้งานทั้งหมด", sub: "สมาชิกสะสมในระบบ", value: stats.users, icon: "ti-users" },
          { label: "สมาชิกใหม่", sub: shortRangeLabel, value: stats.newUsers, icon: "ti-user-plus" },
          { label: "การเปิดหน้าเว็บ", sub: shortRangeLabel, value: stats.sessions, icon: "ti-activity" },
          { label: "ลงทะเบียนรับหนังสือ", sub: "ยอดแคมเปญสะสม", value: stats.campaigns, icon: "ti-gift" },
        ].map((kpi) => (
          <div key={kpi.label} className="card admin-kpi-card">
            <div className="admin-kpi-top">
              <span className="admin-kpi-icon">
                <i className={`ti ${kpi.icon}`} />
              </span>
              <span className="admin-kpi-sub">{kpi.sub}</span>
            </div>
            <div className="admin-kpi-val">{loading ? "..." : kpi.value.toLocaleString("th-TH")}</div>
            <div className="admin-kpi-label">{kpi.label}</div>
          </div>
        ))}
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
          <div style={{ minWidth: 185 }}>
            <AppSelect
              value={timeRange}
              onChange={(val) => !loading && setTimeRange(val)}
              ariaLabel="เลือกช่วงเวลาสถิติ"
              icon="ti-calendar"
              size="md"
              radius={10}
              fullWidth
              minMenuWidth={195}
              align="right"
              options={[
                { value: "today", label: "วันนี้ (ตั้งแต่ 00:00)" },
                { value: "12h", label: "12 ชั่วโมงย้อนหลัง" },
                { value: "1d", label: "24 ชั่วโมงย้อนหลัง" },
                { value: "7d", label: "7 วันล่าสุด" },
                { value: "30d", label: "30 วันล่าสุด" },
                { value: "1y", label: "1 ปีล่าสุด" },
              ]}
            />
          </div>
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
                <Bar dataKey="users" name="สมาชิกใหม่" fill="#c8963e" radius={[4, 4, 0, 0]} barSize={20} />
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
      <DownloadAnalyticsPanel allVisitors={allVisitors} />

      {/* Al-Maktabah Al-Athariyah Outbound Click Analytics */}
      <div className="card act-log-card" style={{ marginTop: 18 }}>
        <div className="act-log-header" style={{ marginBottom: 12 }}>
          <div className="dl-analytics-title-wrap">
            <h3 className="dl-analytics-title">
              <i className="ti ti-books" style={{ color: "var(--teal)" }} />
              <span>สถิติการคลิกลิงก์ อัลมักตะบะฮ์ อัษรียะฮ์</span>
              <span className="dl-analytics-count-badge">{maktabahClicks.length.toLocaleString("th-TH")} ครั้ง</span>
            </h3>
            <p className="dl-analytics-subtitle">
              แสดงรายชื่อสมาชิกและจำนวนครั้งที่กดเข้าลิงก์คลังเพิ่มเติม อัลมักตะบะฮ์ อัษรียะฮ์ (สะสมทั้งหมด · สมาชิก {maktabahByMember.filter(m => m.isMember).length} คน)
            </p>
          </div>
        </div>

        {loadingMaktabah ? (
          <div className="dl-empty-state">
            <i className="ti ti-loader-2 spin" style={{ fontSize: 18, color: "var(--teal)" }} />
            <span>กำลังโหลดสถิติการคลิกลิงก์...</span>
          </div>
        ) : maktabahByMember.length === 0 ? (
          <div className="dl-empty-state">ยังไม่มีบันทึกการคลิกลิงก์อัลมักตะบะฮ์ อัษรียะฮ์ (เริ่มเก็บข้อมูลทันทีเมื่อมีสมาชิกกดลิงก์)</div>
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 8 }}>
            {maktabahByMember.slice(0, 30).map((m) => (
              <div
                key={m.key}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 10,
                  flexWrap: "wrap",
                  padding: "10px 12px",
                  borderRadius: 12,
                  background: "var(--bg2)",
                  border: "0.5px solid var(--br)",
                  minWidth: 0,
                }}
              >
                <div style={{ minWidth: 0, flex: "1 1 180px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13.5, fontWeight: 600, color: m.isMember ? "var(--teal)" : "var(--text)" }}>
                    <i className={`ti ${m.isMember ? "ti-user-check" : "ti-user"}`} style={{ flexShrink: 0 }} />
                    <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{m.displayName}</span>
                  </div>
                  {m.email && (
                    <div style={{ fontSize: 11.5, color: "var(--t3)", marginTop: 2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {m.email}
                    </div>
                  )}
                </div>
                <div style={{ display: "inline-flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
                  <span className="badge badge-teal" style={{ fontSize: 11.5, padding: "2px 9px" }}>{m.count} ครั้ง</span>
                  <span style={{ fontSize: 11, color: "var(--t3)", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>
                    ล่าสุด {m.lastDate.toLocaleString("th-TH", { dateStyle: "short", timeStyle: "short" })}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Detailed Activity Log */}
      <div className="card act-log-card">
        <div className="act-log-header">
          <div className="dl-analytics-title-wrap">
            <h3 className="dl-analytics-title">
              <i className="ti ti-activity" style={{ color: "var(--teal)" }} />
              <span>ประวัติการใช้งานแบบละเอียด</span>
              <span className="dl-analytics-count-badge">{filteredVisitors.length.toLocaleString("th-TH")} รายการ</span>
            </h3>
            <p className="dl-analytics-subtitle">
              แตะรายการใดก็ได้เพื่อดูไทม์ไลน์เส้นทางการใช้งานทั้งหมดของคนนั้น
            </p>
          </div>
          <button
            type="button"
            className="btn btn-outline btn-sm act-export-btn"
            disabled={filteredVisitors.length === 0}
            onClick={() => exportVisitsToCsv(filteredVisitors)}
          >
            <i className="ti ti-download" />
            <span>Export CSV</span>
          </button>
        </div>

        {/* Modern Balanced Filter Toolbar */}
        <div className="act-toolbar">
          <div className="dl-search-wrap">
            <i className="ti ti-search dl-search-icon" aria-hidden="true" />
            <input
              type="text"
              value={visitorFilter}
              onChange={(e) => setVisitorFilter(e.target.value)}
              placeholder="ค้นหาชื่อ, อีเมล, URL, OS หรือเบราว์เซอร์..."
              aria-label="ค้นหาประวัติการใช้งาน"
              className="dl-search-input"
            />
            {visitorFilter && (
              <button
                type="button"
                onClick={() => setVisitorFilter("")}
                className="dl-search-clear"
                aria-label="ล้างคำค้นหา"
              >
                <i className="ti ti-x" />
              </button>
            )}
          </div>

          <div className="act-filter-controls">
            <div className="act-audience-seg" role="tablist" aria-label="กรองกลุ่มผู้ใช้งาน">
              {[
                { id: "all", label: "ทั้งหมด" },
                { id: "member", label: "สมาชิก" },
                { id: "guest", label: "ทั่วไป" },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  role="tab"
                  aria-selected={audienceFilter === opt.id}
                  onClick={() => setAudienceFilter(opt.id)}
                  className={`dl-seg-btn ${audienceFilter === opt.id ? "active" : ""}`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="act-activity-select">
              <AppSelect
                value={activityFilter}
                onChange={(val) => setActivityFilter(val)}
                ariaLabel="กรองประเภทกิจกรรม"
                icon="ti-filter"
                size="md"
                radius={10}
                fullWidth
                minMenuWidth={185}
                align="right"
                options={ACTIVITY_FILTER_OPTIONS.map((opt) => ({ value: opt.id, label: opt.label }))}
              />
            </div>
          </div>
        </div>

        {loading ? (
          <div className="dl-empty-state">
            <i className="ti ti-loader-2 spin" style={{ fontSize: 18, color: "var(--teal)" }} />
            <span>กำลังโหลดประวัติการใช้งาน...</span>
          </div>
        ) : filteredVisitors.length === 0 ? (
          <div className="dl-empty-state">ไม่พบประวัติการใช้งานที่ตรงเงื่อนไข</div>
        ) : (
          <>
            {/* Desktop Clean Table (> 760px) */}
            <div className="act-desktop-table-wrap">
              <table className="act-table">
                <thead>
                  <tr>
                    <th>เวลา</th>
                    <th>ผู้ใช้งาน</th>
                    <th>กิจกรรม &amp; หน้าเว็บ</th>
                    <th>อุปกรณ์ / เบราว์เซอร์</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredVisitors.slice(0, visibleLogs).map(v => {
                    const isMember = v.uid !== "unknown"
                    return (
                      <tr key={v.id} onClick={() => setSelectedVisitor(v)}>
                        <td className="act-cell-time">
                          {v.date.toLocaleString("th-TH", { dateStyle: "short", timeStyle: "short" })}
                        </td>
                        <td>
                          <div className={`act-user-name ${isMember ? "is-member" : ""}`}>
                            <i className={`ti ${isMember ? "ti-user-check" : "ti-user"}`} />
                            <span>{isMember ? v.displayName : "ผู้เยี่ยมชมทั่วไป"}</span>
                          </div>
                          {isMember && v.email && v.email !== "unknown" && (
                            <div className="act-user-email">{v.email}</div>
                          )}
                        </td>
                        <td>
                          <div className="act-activity-cell">
                            <span className="act-badge" style={{ color: v.activity.color }}>
                              <i className={`ti ${v.activity.icon}`} />
                              <span>{v.activity.label}</span>
                            </span>
                            <span className="act-path">{v.decodedPath}</span>
                          </div>
                        </td>
                        <td className="act-cell-device">
                          <span className="act-device-pill">
                            <i className={`ti ${v.uaInfo.icon}`} />
                            <span>{v.uaInfo.os} · {v.uaInfo.browser}</span>
                          </span>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile & Narrow Card Feed (<= 760px — zero clipping) */}
            <div className="act-mobile-cards">
              {filteredVisitors.slice(0, visibleLogs).map(v => {
                const isMember = v.uid !== "unknown"
                return (
                  <button
                    key={v.id}
                    type="button"
                    className="act-card"
                    onClick={() => setSelectedVisitor(v)}
                  >
                    <div className="act-card-top">
                      <span className="act-badge" style={{ color: v.activity.color }}>
                        <i className={`ti ${v.activity.icon}`} />
                        <span>{v.activity.label}</span>
                      </span>
                      <span className="act-card-time">
                        {v.date.toLocaleString("th-TH", { dateStyle: "short", timeStyle: "short" })}
                      </span>
                    </div>

                    <div className="act-card-user">
                      <div className={`act-user-name ${isMember ? "is-member" : ""}`}>
                        <i className={`ti ${isMember ? "ti-user-check" : "ti-user"}`} />
                        <span>{isMember ? v.displayName : "ผู้เยี่ยมชมทั่วไป"}</span>
                      </div>
                      {isMember && v.email && v.email !== "unknown" && (
                        <div className="act-user-email">{v.email}</div>
                      )}
                    </div>

                    <div className="act-card-footer">
                      <span className="act-card-path">{v.decodedPath}</span>
                      <span className="act-device-pill">
                        <i className={`ti ${v.uaInfo.icon}`} />
                        <span>{v.uaInfo.os} · {v.uaInfo.browser}</span>
                      </span>
                    </div>
                  </button>
                )
              })}
            </div>

            {filteredVisitors.length > visibleLogs && (
              <div className="act-load-more">
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setVisibleLogs((prev) => prev + 25)}
                  style={{ height: 36, padding: "0 18px", borderRadius: 10, fontSize: 12.5 }}
                >
                  แสดงเพิ่มอีก {Math.min(25, filteredVisitors.length - visibleLogs)} รายการ (เหลือ {(filteredVisitors.length - visibleLogs).toLocaleString("th-TH")} รายการ)
                </button>
              </div>
            )}
          </>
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
