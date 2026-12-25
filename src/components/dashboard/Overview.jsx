import { visibleShelf } from '../../utils/bookshelf.js'
import { getEffectiveStreakCount } from '../../utils/streak.js'
import { BOOKS } from '../../data/books.js'
import { useState, useEffect, useMemo, useCallback } from "react"
import { collection, query, where, getCountFromServer, getDocs } from "firebase/firestore"
import { db } from "../../lib/firebase.js"
import { useContentCollection, useUserCollection, useUserDoc } from "../../lib/contentStore.js"
import DashboardNav from "../DashboardNav.jsx"
import QuranWidgetCard from "../QuranWidgetCard.jsx"

// Module-level cache to persist data across unmount/remount when switching tabs in Dashboard
let cachedOverviewCounts = null
let cachedOverviewTimestamp = 0
let cachedOverviewUid = null
let inFlightOverviewPromise = null
const OVERVIEW_CACHE_TTL = 60 * 1000 // 1 minute

export default function Overview({ authState, go, setView, onOpenQuran, onOpenSavedVerses }) {
  const [lastRead, setLastRead] = useState(null)

  const uid = authState?.user?.uid
  const shelfOptions = useMemo(() => ({ live: true }), [])
  const bookOptions = useMemo(() => ({ live: false }), [])
  const { items: shelfItems } = useContentCollection("bookshelf", [], uid, shelfOptions)
  const { items: books } = useContentCollection("books", BOOKS, null, bookOptions)
  const resolvedShelf = useMemo(() => visibleShelf(shelfItems, books, uid), [shelfItems, books, uid])
  const { item: remoteLastRead } = useUserDoc("quran_last_read", uid, uid ? `${uid}_last_read` : null)
  const { item: remoteStreak } = useUserDoc("reading_streaks", uid, uid, null)
  const { items: savedVerses } = useUserCollection("quran_bookmarks", uid)

  const [counts, setCounts] = useState({
    activeBooks: 0,
    finishedBooks: 0,
    sessionCount: 0,
  })
  const [loadingCounts, setLoadingCounts] = useState(true)

  // Memoize fetch function to prevent duplicate queries on re-render
  const fetchOverviewData = useCallback(async (userId, forceRefresh = false) => {
    if (!userId) return

    const now = Date.now()
    if (
      !forceRefresh &&
      cachedOverviewUid === userId &&
      cachedOverviewCounts &&
      now - cachedOverviewTimestamp < OVERVIEW_CACHE_TTL
    ) {
      setCounts(cachedOverviewCounts)
      setLoadingCounts(false)
      return
    }

    if (inFlightOverviewPromise && !forceRefresh) {
      try {
        await inFlightOverviewPromise
        if (cachedOverviewUid === userId) {
           setCounts(cachedOverviewCounts)
           setLoadingCounts(false)
        }
      } catch {
         setLoadingCounts(false)
      }
      return
    }

    setLoadingCounts(true)

    const loadSessionCount = async () => {
      try {
        const snap = await getCountFromServer(
          query(collection(db, "content_reading_sessions"), where("uid", "==", userId), where("verified", "==", true))
        )
        return snap.data().count
      } catch {
        // Fallback to uid-only query if composite index is unavailable
        const snap = await getDocs(query(collection(db, "content_reading_sessions"), where("uid", "==", userId)))
        return snap.docs.filter((d) => d.data()?.verified !== false).length
      }
    }

    inFlightOverviewPromise = loadSessionCount()

    try {
      const sessionCountVal = await inFlightOverviewPromise

      const newCounts = {
        sessionCount: sessionCountVal,
      }

      // Update cache
      cachedOverviewCounts = newCounts
      cachedOverviewTimestamp = now
      cachedOverviewUid = userId

      setCounts(newCounts)
    } catch (err) {
      if (import.meta.env.DEV) {
        console.error("Failed to load overview counts:", err)
      }
    } finally {
      inFlightOverviewPromise = null
      setLoadingCounts(false)
    }
  }, [])

  useEffect(() => {
    if (!uid) {
      setLoadingCounts(false)
      return
    }
    fetchOverviewData(uid)
    const onStatsChanged = () => {
      cachedOverviewTimestamp = 0
      fetchOverviewData(uid, true)
    }
    window.addEventListener("talib:user-stats-changed", onStatsChanged)
    return () => window.removeEventListener("talib:user-stats-changed", onStatsChanged)
  }, [uid, fetchOverviewData])

  const streakCount = getEffectiveStreakCount({
    streakCount: remoteStreak?.streakCount,
    lastActiveDay: remoteStreak?.lastActiveDay,
    updatedAt: remoteStreak?.updatedAt,
    protectedDays: remoteStreak?.protectedDays,
  })
  const streakSettings = { streakCount }
  const sessionCount = counts.sessionCount
  const finishedCount = resolvedShelf.filter(item => item.status === "finished").length
  const bookmarkCount = savedVerses.length
  const activeBooksCount = resolvedShelf.filter(item => item.status !== "finished").length
  const userSavedVersesCount = bookmarkCount

  // Sync live reading streak & current book to Android Native Reading Streak Widget when inside APK
  useEffect(() => {
    const syncPlugin = typeof window !== "undefined" ? window.Capacitor?.Plugins?.WidgetSync : null
    if (!syncPlugin) return
    const activeBook = resolvedShelf.find((item) => item.status !== "finished") || resolvedShelf[0]
    syncPlugin.syncReadingStats({
      streakCount,
      bookTitle: activeBook?.title || activeBook?.book?.title || "",
      pageNum: Number(activeBook?.currentPage || activeBook?.lastPage || 0),
    }).catch(() => {})
  }, [streakCount, resolvedShelf])
  const [sharedCount, setSharedCount] = useState(() => Number(localStorage.getItem("talib_shared_articles_count") || 0))

  useEffect(() => {
    const handleStorage = () => setSharedCount(Number(localStorage.getItem("talib_shared_articles_count") || 0))
    window.addEventListener("storage", handleStorage)
    return () => window.removeEventListener("storage", handleStorage)
  }, [])

  const achievements = useMemo(() => [
    {
      id: "first_step",
      name: "ผู้เริ่มเดินทาง (First Step)",
      desc: "สะสมชั่วโมงการอ่านครบ 1 ครั้งแรกสำเร็จ",
      unlocked: sessionCount >= 1,
      icon: "ti ti-shoe",
      color: "#0d9488",
    },
    {
      id: "streak_master",
      name: "ผู้รักษาวินัย (Streak Master)",
      desc: "รักษาสถิติการอ่านต่อเนื่องตั้งแต่ 7 วันขึ้นไป",
      unlocked: (streakSettings?.streakCount || 0) >= 7,
      icon: "ti ti-flame",
      color: "#f97316",
    },
    {
      id: "quran_lover",
      name: "รักอัลกุรอาน (Quran Lover)",
      desc: "บันทึกข้อคิดอายะฮ์อัลกุรอานครบ 5 อายะฮ์",
      unlocked: bookmarkCount >= 5,
      icon: "ti ti-heart",
      color: "#ec4899",
    },
    {
      id: "bookworm",
      name: "หนอนหนังสือ (Bookworm)",
      desc: "อ่านหนังสือบนชั้นวางจบเล่มครบ 3 เล่ม",
      unlocked: finishedCount >= 3,
      icon: "ti ti-book",
      color: "#a855f7",
    },
    {
      id: "wisdom_spreader",
      name: "ผู้ส่งต่อความรู้ (Wisdom Spreader)",
      desc: "แชร์บทความความรู้ให้ผู้อื่นอย่างน้อย 1 ครั้ง",
      unlocked: sharedCount >= 1,
      icon: "ti ti-share",
      color: "#3b82f6",
    }
  ], [sessionCount, streakSettings?.streakCount, bookmarkCount, finishedCount, sharedCount])

  useEffect(() => {
    if (uid && remoteLastRead) {
      setLastRead(remoteLastRead)
      localStorage.setItem("quran-last-read", JSON.stringify(remoteLastRead))
      return
    }

    try {
      const local = localStorage.getItem("quran-last-read")
      if (local) {
        setLastRead(JSON.parse(local))
      }
    } catch (err) {
      if (import.meta.env.DEV) {
        console.error(err)
      }
    }
  }, [remoteLastRead, uid])

  if (loadingCounts) {
    return (
      <div style={{ textAlign: "center", padding: "60px 20px" }}>
        <i className="ti ti-loader-2 spin" style={{ fontSize: 24, color: "var(--teal)", marginBottom: 8 }}></i>
        <p style={{ fontSize: 13, color: "var(--t3)", fontFamily: "'Prompt', sans-serif" }}>กำลังโหลดสถิติของคุณ...</p>
      </div>
    )
  }

  const unlockedCount = achievements.filter(a => a.unlocked).length
  const achievementPct = Math.round((unlockedCount / achievements.length) * 100)

  return (
    <div>
      {/* Member Personal Progress Summary (4-col desktop / 2x2 tablet & mobile) */}
      <div className="metrics-container member-summary-strip">
        <button type="button" className="card member-metric-card" onClick={() => go("reader")}>
          <span className="member-metric-icon" style={{ background: "rgba(249,115,22,0.12)", color: "#f97316" }}>
            <i className="ti ti-flame" />
          </span>
          <div>
            <div className="member-metric-val">{streakCount} วัน</div>
            <div className="member-metric-label">Streak ต่อเนื่อง</div>
          </div>
        </button>

        <button type="button" className="card member-metric-card" onClick={() => go("reader")}>
          <span className="member-metric-icon" style={{ background: "var(--teal-bg)", color: "var(--teal)" }}>
            <i className="ti ti-clock-check" />
          </span>
          <div>
            <div className="member-metric-val">{sessionCount} รอบ</div>
            <div className="member-metric-label">บันทึกการอ่าน</div>
          </div>
        </button>

        <button type="button" className="card member-metric-card" onClick={() => go("reader")}>
          <span className="member-metric-icon" style={{ background: "rgba(168,85,247,0.12)", color: "#a855f7" }}>
            <i className="ti ti-books" />
          </span>
          <div>
            <div className="member-metric-val">{activeBooksCount} / {finishedCount}</div>
            <div className="member-metric-label">กำลังอ่าน / จบแล้ว</div>
          </div>
        </button>

        <button type="button" className="card member-metric-card" onClick={() => onOpenSavedVerses ? onOpenSavedVerses() : setView("saved-verses")}>
          <span className="member-metric-icon" style={{ background: "rgba(96,165,250,0.12)", color: "#3b82f6" }}>
            <i className="ti ti-bookmark" />
          </span>
          <div>
            <div className="member-metric-val">{bookmarkCount} อายะฮ์</div>
            <div className="member-metric-label">อายะฮ์ที่บันทึก</div>
          </div>
        </button>
      </div>

      {lastRead && (
        <div className="card" style={{
          padding: "16px 20px",
          marginBottom: 20,
          background: "var(--teal-bg)",
          borderColor: "rgba(45, 190, 160, 0.2)",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 12,
          textAlign: "left"
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div style={{ width: 38, height: 38, borderRadius: "50%", background: "var(--card)", display: "flex", alignItems: "center", justifyContent: "center", border: "1px solid var(--br)", flexShrink: 0 }}>
              <i className="ti ti-flag-2" style={{ color: "var(--teal)", fontSize: 16 }}></i>
            </div>
            <div>
              <strong style={{ fontSize: 13, color: "var(--text)", display: "block" }}>อ่านต่อล่าสุด</strong>
              <span style={{ fontSize: 11, color: "var(--t2)" }}>ซูเราะฮ์ {lastRead.suraName || lastRead.sura} อายะฮ์ {lastRead.aya}</span>
            </div>
          </div>
          <button className="btn btn-teal" onClick={() => onOpenQuran(lastRead.sura, lastRead.aya)} style={{ padding: "6px 14px", fontSize: 11 }}>
            อ่านต่อล่าสุด <i className="ti ti-arrow-right" style={{ marginLeft: 4 }}></i>
          </button>
        </div>
      )}

      <DashboardNav 
        setView={setView} 
        go={go} 
        lastRead={lastRead} 
        onOpenQuran={onOpenQuran} 
        activeBooksCount={activeBooksCount} 
        userSavedVersesCount={userSavedVersesCount} 
      />

      {/* Achievements Section */}
      <div style={{ marginTop: 32, textAlign: "left" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10, marginBottom: 8 }}>
          <h2 style={{ fontSize: 18, fontWeight: 600, margin: 0, color: "var(--text)", display: "flex", alignItems: "center", gap: 8 }}>
            <i className="ti ti-award" style={{ color: "var(--teal)", fontSize: 22 }}></i> ความสำเร็จและเหรียญตรา (Achievements)
          </h2>
          <span className="badge badge-teal" style={{ fontSize: 11 }}>
            ปลดล็อกแล้ว {unlockedCount} / {achievements.length} ({achievementPct}%)
          </span>
        </div>
        <div style={{ width: "100%", height: 6, borderRadius: 99, background: "var(--bg2)", overflow: "hidden", marginBottom: 10 }}>
          <div style={{ width: `${achievementPct}%`, height: "100%", background: "var(--teal)", borderRadius: 99, transition: "width 0.35s ease" }} />
        </div>
        <p style={{ fontSize: 12, color: "var(--t2)", marginBottom: 18 }}>สะสมชั่วโมงการอ่าน ศึกษาพระพจนารถ และรักษาวินัยการเรียนรู้เพื่อปลดล็อครางวัล</p>

        <div className="grid3" style={{ gap: 16 }}>
          {achievements.map(badge => (
            <div
              key={badge.id}
              className={`achievement-row ${badge.unlocked ? "unlocked" : "locked"}`}
              style={{
                borderColor: badge.unlocked ? badge.color : "var(--br)",
                boxShadow: badge.unlocked ? `0 4px 14px ${badge.color}15` : "none"
              }}
              onMouseEnter={(e) => {
                if (badge.unlocked) {
                  e.currentTarget.style.transform = "translateY(-4px)"
                  e.currentTarget.style.boxShadow = `0 8px 24px ${badge.color}25`
                }
              }}
              onMouseLeave={(e) => {
                if (badge.unlocked) {
                  e.currentTarget.style.transform = "translateY(0px)"
                  e.currentTarget.style.boxShadow = `0 4px 14px ${badge.color}15`
                }
              }}
            >
              <div
                className="achievement-row-icon"
                style={{
                  background: badge.unlocked ? badge.color + "15" : "var(--br2)",
                  color: badge.unlocked ? badge.color : "var(--t3)",
                  filter: badge.unlocked ? "none" : "grayscale(100%)",
                }}
              >
                <i className={badge.icon} />
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <strong style={{ fontSize: 13, color: badge.unlocked ? "var(--text)" : "var(--t2)" }}>{badge.name}</strong>
                  {badge.unlocked ? (
                    <i className="ti ti-circle-check" style={{ color: "var(--teal)", fontSize: 14 }}></i>
                  ) : (
                    <i className="ti ti-lock" style={{ color: "var(--t3)", fontSize: 12 }}></i>
                  )}
                </div>
                <p style={{ fontSize: 11, color: "var(--t2)", marginTop: 4, lineHeight: 1.4 }}>{badge.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Dedicated Quran Widget Card */}
      <QuranWidgetCard go={go} />
    </div>
  )
}
