import { useEffect, useRef, useState, useMemo } from "react"
import { Link } from "react-router-dom"

import { getPagePath } from "../utils/url.js"
import { isPlainLeftClick } from "../utils/linkNavigation.js"
import toast from "react-hot-toast"
import { confirmAction } from "../utils/feedback.jsx"
import { useUserDoc, invalidateContentCache } from "../lib/contentStore.js"
import { usePWA } from "../hooks/usePWA.js"
import { detectDevicePlatform, openInstallPicker, shouldShowInstallOption } from "../utils/appInstall.js"
import { AccountDropdown, AccountDrawer } from "./nav/AccountComponents.jsx"
import { NotificationDropdown, NotificationDrawer } from "./nav/NotificationComponents.jsx"
import DuaIcon from "./DuaIcon.jsx"
import { getLocalDayKey } from "../utils/streak.js"
import { safeDateNow } from "../utils/time.js"
import { isJournal, getTimestampMs } from "../utils/library.js"
import { collection, query, orderBy, limit, onSnapshot } from "firebase/firestore"
import { db } from "../lib/firebase.js"

function parseNotifDateMs(dateStr) {
  if (!dateStr || typeof dateStr !== "string") return 0
  const match = dateStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (match) {
    let year = parseInt(match[1], 10)
    const month = parseInt(match[2], 10) - 1
    const day = parseInt(match[3], 10)
    if (year > 2400) year -= 543
    return new Date(year, month, day).getTime()
  }
  const parsed = Date.parse(dateStr)
  return Number.isNaN(parsed) ? 0 : parsed
}

function getNotifDocTime(doc, preferPublishDate = false) {
  if (preferPublishDate) {
    return parseNotifDateMs(doc?.date) || getTimestampMs(doc?.createdAt) || getTimestampMs(doc?.updatedAt) || 0
  }
  return getTimestampMs(doc?.createdAt) || parseNotifDateMs(doc?.date) || getTimestampMs(doc?.updatedAt) || 0
}

function sortBookDocsForNotif(items) {
  return [...items].sort((a, b) => {
    const isJA = isJournal(a.type)
    const isJB = isJournal(b.type)
    if (isJA && isJB) {
      const issA = Number(a.issueNumber) || 0
      const issB = Number(b.issueNumber) || 0
      if (issA !== issB) return issB - issA
    }
    const tA = getTimestampMs(a.createdAt)
    const tB = getTimestampMs(b.createdAt)
    if (tA !== tB) return tB - tA
    let yA = Number(a.year) || 0
    if (yA > 2400) yA -= 543
    let yB = Number(b.year) || 0
    if (yB > 2400) yB -= 543
    if (yA !== yB) return yB - yA
    return getTimestampMs(b.updatedAt) - getTimestampMs(a.updatedAt)
  })
}




function normalizeStreakSettings(settings, uid) {
  const protectedDays = Array.isArray(settings?.protectedDays) ? settings.protectedDays : []
  const reminderTimes = Array.isArray(settings?.reminderTimes) ? settings.reminderTimes : []
  return {
    id: uid,
    uid,
    protectedDays,
    remindersEnabled: settings?.remindersEnabled ?? false,
    reminderTimes,
  }
}


const SEARCH_SHORTCUT_LABEL =
  typeof navigator !== "undefined" && /Mac|iPhone|iPad|iPod/i.test(navigator.userAgent || "")
    ? "⌘K"
    : "Ctrl+K"

const NAV_LINKS = [
  { id: "home", label: "หน้าหลัก", icon: "ti-home" },
  { id: "articles", label: "บทความ", icon: "ti-file-text" },
  { id: "library", label: "ห้องสมุด", icon: "ti-books" },
  { id: "media", label: "มีเดีย", icon: "ti-player-play" },
  { id: "video-search", label: "ค้นคลิปบรรยาย", icon: "ti-search" },
  { id: "scholars", label: "ทำเนียบบุคคล", icon: "ti-users" },
  { id: "openhouse", label: "แหล่งเรียนรู้", icon: "ti-map" },
]

export default function Nav({ page, go, theme, setTheme, authState, readingSessions: readingSessionsProp, countdownText = "", onOpenSearch, onOpenFeedback }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [accountOpen, setAccountOpen] = useState(false)
  const [notificationOpen, setNotificationOpen] = useState(false)
  const [isMobile, setIsMobile] = useState(() => window.innerWidth < 1024)
  const [isCompactDesktop, setIsCompactDesktop] = useState(() => window.innerWidth >= 1024 && window.innerWidth < 1360)
  const [dynamicNotifications, setDynamicNotifications] = useState([])
  const accountRef = useRef(null)
  const notificationRef = useRef(null)
  const goRef = useRef(go)
  const uid = authState?.user?.uid

  useEffect(() => { goRef.current = go }, [go])

  // True Realtime Firestore listeners (onSnapshot) for logged-in users with live toast alerts
  useEffect(() => {
    if (!uid) {
      setDynamicNotifications([])
      return
    }
    let cancelled = false
    const unsubs = []
    const latestDocs = { announcement: null, article: null, media: null, journal: null, book: null, campaign: null }
    const initialized = { announcement: false, article: false, media: false, journal: false, book: false, campaign: false }
    const prevIds = { announcement: null, article: null, media: null, journal: null, book: null, campaign: null }

    const buildNotifs = () => {
      const list = []
      const { announcement, article, media, journal, book, campaign } = latestDocs

      if (announcement) {
        const targetUrl = typeof announcement.url === "string" && announcement.url.startsWith("/") ? announcement.url : "/"
        list.push({
          id: `ann-${announcement.id}`,
          title: `📢 ${announcement.title || "ประกาศจาก Talib Club"}`,
          desc: announcement.body || "",
          time: "ประกาศด่วน",
          icon: "ti-speakerphone",
          color: "#f59e0b",
          onClick: () => {
            const seg = targetUrl.replace(/^\//, "").split("/")[0] || "home"
            goRef.current(seg === "" ? "home" : seg)
            setMenuOpen(false); setAccountOpen(false); setNotificationOpen(false)
          }
        })
      }

      if (article) {
        list.push({
          id: `art-${article.id}`,
          title: "บทความวิชาการใหม่",
          desc: `อ่านบทความล่าสุด: "${article.title}" โดย ${article.author || "Talib Club"}`,
          time: article.date || "เมื่อเร็วๆ นี้",
          icon: "ti-file-text",
          color: "var(--teal)",
          onClick: () => { goRef.current("article", article); setMenuOpen(false); setAccountOpen(false); setNotificationOpen(false) }
        })
      }

      if (media) {
        list.push({
          id: `media-${media.id}`,
          title: "คลิปวิดีโอใหม่",
          desc: `รับชม: "${media.title}"`,
          time: media.date || "เมื่อเร็วๆ นี้",
          icon: "ti-brand-youtube",
          color: "#e05555",
          onClick: () => { goRef.current("media-detail", media); setMenuOpen(false); setAccountOpen(false); setNotificationOpen(false) }
        })
      }

      if (journal) {
        list.push({
          id: `journal-${journal.id}`,
          title: "วารสารฉบับใหม่",
          desc: `วารสารล่าสุด: "${journal.title}"${journal.issueNumber !== undefined && journal.issueNumber !== "" ? ` เล่มที่ ${journal.issueNumber}` : ""}`,
          time: "เมื่อเร็วๆ นี้",
          icon: "ti-news",
          color: "rgb(255, 179, 0)",
          onClick: () => { goRef.current("library-detail", journal); setMenuOpen(false); setAccountOpen(false); setNotificationOpen(false) }
        })
      }

      if (book && book.id !== journal?.id) {
        const isJr = isJournal(book.type)
        list.push({
          id: `book-${book.id}`,
          title: isJr ? "วารสารฉบับใหม่" : "หนังสือและตำราใหม่",
          desc: isJr
            ? `วารสารล่าสุด: "${book.title}"${book.issueNumber !== undefined && book.issueNumber !== "" ? ` เล่มที่ ${book.issueNumber}` : ""}`
            : `ดาวน์โหลดผลงานล่าสุด: "${book.title}"${book.category ? ` หมวดหมู่ ${book.category}` : ""}`,
          time: "เมื่อเร็วๆ นี้",
          icon: isJr ? "ti-news" : "ti-book",
          color: "rgb(255, 179, 0)",
          onClick: () => { goRef.current("library-detail", book); setMenuOpen(false); setAccountOpen(false); setNotificationOpen(false) }
        })
      }

      if (campaign) {
        list.push({
          id: `camp-${campaign.id}`,
          title: "แจกหนังสือ/ตำราใหม่",
          desc: `แคมเปญใหม่: "${campaign.title || campaign.items?.[0]?.name || "แจกหนังสือฟรี"}" มารับได้เลย!`,
          time: "เมื่อเร็วๆ นี้",
          icon: "ti-gift",
          color: "var(--teal)",
          onClick: () => { goRef.current("books"); setMenuOpen(false); setAccountOpen(false); setNotificationOpen(false) }
        })
      }

      return list
    }

    const notifyLiveArrival = (key, doc) => {
      if (!doc) return
      const labelMap = {
        announcement: `📢 ${doc.title || "ประกาศใหม่"}: ${doc.body || ""}`,
        article: `บทความใหม่: "${doc.title}"`,
        media: `มีเดียใหม่: "${doc.title}"`,
        journal: `วารสารใหม่: "${doc.title}"${doc.issueNumber ? ` เล่มที่ ${doc.issueNumber}` : ""}`,
        book: `${isJournal(doc.type) ? "วารสารใหม่" : "หนังสือใหม่"}: "${doc.title}"`,
        campaign: `แคมเปญแจกหนังสือใหม่: "${doc.title || doc.items?.[0]?.name || "แจกหนังสือฟรี"}"`,
      }
      const cacheKeyMap = { article: "articles", media: "media", journal: "books", book: "books" }
      if (cacheKeyMap[key]) invalidateContentCache(cacheKeyMap[key])

      toast(labelMap[key] || "มีการอัปเดตเนื้อหาใหม่", {
        icon: "🔔",
        duration: 5000,
      })
    }

    async function setupRealtimeNotifications() {
      try {
        if (cancelled) return

        const watchLatest = (colName, orderField, key, pickLatest, maxDocs = 15) => {
          const q = query(collection(db, colName), orderBy(orderField, "desc"), limit(maxDocs))
          const unsub = onSnapshot(q, (snap) => {
            if (cancelled) return
            const docs = snap.empty ? [] : snap.docs.map(d => ({ id: d.id, ...d.data() })).filter(d => d.deleted !== true)
            const picked = pickLatest(docs)
            latestDocs[key] = picked || null

            if (!initialized[key]) {
              initialized[key] = true
              prevIds[key] = picked?.id || null
            } else if (picked?.id && picked.id !== prevIds[key]) {
              prevIds[key] = picked.id
              notifyLiveArrival(key, picked)
            }

            setDynamicNotifications(buildNotifs())
          }, (err) => console.error(`Error watching realtime notifications (${colName}):`, err))
          unsubs.push(unsub)
        }

        watchLatest("announcements", "createdAt", "announcement", (docs) =>
          [...docs].sort((a, b) => getNotifDocTime(b) - getNotifDocTime(a))[0],
          5
        )
        watchLatest("content_articles", "date", "article", (docs) =>
          [...docs].sort((a, b) => getNotifDocTime(b, true) - getNotifDocTime(a, true))[0],
          15
        )
        watchLatest("content_media", "date", "media", (docs) =>
          [...docs].sort((a, b) => getNotifDocTime(b, true) - getNotifDocTime(a, true))[0],
          15
        )
        // Dedicated query for latest Journal by issueNumber desc (fetch up to 50 so numeric sort handles string/number issueNumbers)
        watchLatest("content_books", "issueNumber", "journal", (docs) =>
          sortBookDocsForNotif(docs.filter(d => isJournal(d.type)))[0],
          50
        )
        // Dedicated query for latest Book/PDF by createdAt desc
        watchLatest("content_books", "createdAt", "book", (docs) =>
          sortBookDocsForNotif(docs.filter(d => !isJournal(d.type)))[0],
          15
        )
        watchLatest("book_campaigns", "createdAt", "campaign", (docs) =>
          docs
            .filter(d => d.status !== "closed" && d.status !== "inactive")
            .sort((a, b) => getNotifDocTime(b) - getNotifDocTime(a))[0],
          10
        )
      } catch (e) {
        console.error("Failed to setup realtime notifications:", e)
      }
    }

    // Defer opening 6 background Firestore realtime listeners until after initial paint & hydration
    let idleId = null
    const startTimer = window.setTimeout(() => {
      if (cancelled) return
      if (typeof window.requestIdleCallback === "function") {
        idleId = window.requestIdleCallback(() => {
          if (!cancelled) setupRealtimeNotifications()
        }, { timeout: 1500 })
      } else {
        setupRealtimeNotifications()
      }
    }, 1600)

    return () => {
      cancelled = true
      window.clearTimeout(startTimer)
      if (idleId !== null && typeof window.cancelIdleCallback === "function") {
        window.cancelIdleCallback(idleId)
      }
      unsubs.forEach(unsub => unsub && unsub())
    }
  }, [uid])

  useEffect(() => {
    document.body.classList.toggle("menu-open", menuOpen)
    return () => document.body.classList.remove("menu-open")
  }, [menuOpen])

  const {
    isInstallable,
    isInstalled,
    pushState,
    togglePushSubscription
  } = usePWA(authState?.user, authState?.isStaff)

  const devicePlatform = useMemo(() => detectDevicePlatform(), [])
  const showInstallOption = shouldShowInstallOption({
    platform: devicePlatform,
    isInstallable,
    isInstalled,
  })
  const handleOpenInstall = () => {
    setAccountOpen(false)
    openInstallPicker({ source: "nav" })
  }

  const readingSessions = useMemo(() => readingSessionsProp ?? [], [readingSessionsProp])
  const { item: streakRecord } = useUserDoc("reading_streaks", uid, uid, null)

  const userSettings = useMemo(() => {
    if (!uid) return null
    return normalizeStreakSettings(streakRecord, uid)
  }, [streakRecord, uid])

  const hasReadToday = useMemo(() => {
    if (!uid || !readingSessions.length) return false
    const today = getLocalDayKey(safeDateNow())
    return readingSessions.some(
      session => session.uid === uid && 
      session.verified && 
      (session.dayKey || getLocalDayKey(session.completedAt || session.createdAt)) === today
    )
  }, [readingSessions, uid])

  // Record times we've alerted today to prevent duplicate alerts in the same minute
  const alertedTimesRef = useRef({ date: "", times: new Set() })

  // Custom reading reminders: check every 30s (instead of every 1s)
  useEffect(() => {
    if (!uid || !userSettings?.remindersEnabled || hasReadToday) return
    let timer = null
    const tick = () => {
      const now = new Date(safeDateNow())
      const todayStr = getLocalDayKey(now.getTime())
      if (alertedTimesRef.current.date !== todayStr) {
        alertedTimesRef.current = { date: todayStr, times: new Set() }
      }
      const hm = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`
      if (userSettings.reminderTimes.includes(hm) && !alertedTimesRef.current.times.has(hm)) {
        alertedTimesRef.current.times.add(hm)
        toast("📚 ได้เวลาอ่านหนังสือรายวันแล้ว! ช่วยรักษา Streak ของคุณด้วยการอ่านหนังสือสักนิด", {
          icon: "🔔",
          duration: 6000
        })
        if (typeof Notification !== "undefined" && Notification.permission === "granted") {
          new Notification("📚 ได้เวลาอ่านหนังสือแล้ว!", {
            body: "รักษา Streak ต่อเนื่องของท่านด้วยการอ่านบทความหรือหนังสืออย่างน้อย 10 นาทีวันนี้",
            icon: "/icon-192.png"
          })
        }
      }
    }

    const start = () => { if (!timer) { tick(); timer = setInterval(tick, 30000) } }
    const stop = () => { if (timer) { clearInterval(timer); timer = null } }
    const onVis = () => (document.hidden ? stop() : start())

    document.addEventListener("visibilitychange", onVis)
    start()

    return () => {
      stop()
      document.removeEventListener("visibilitychange", onVis)
    }
  }, [uid, userSettings, hasReadToday])


  const notifications = useMemo(() => {
    const list = []
    
    // 1. Welcome Notification
    list.push({
      id: "welcome",
      title: "ยินดีต้อนรับสู่ Talib Club!",
      desc: `ขอให้อัลลอฮฺทรงเพิ่มพูนความรู้ที่เป็นประโยชน์แก่ท่านในการศึกษาอิสลาม`,
      time: "ระบบ",
      icon: "ti-gift",
      color: "var(--teal)",
      onClick: () => nav("member", { view: "profile" })
    })

    // 2. Dynamic Latest Content Notifications
    list.push(...dynamicNotifications)

    // 4. Feature Announcement
    list.push({
      id: "sync-feature",
      title: "ซิงก์ข้อมูลระหว่างอุปกรณ์",
      desc: "ประวัติการอ่านและอายะฮ์ที่ท่านบันทึกไว้จะเชื่อมโยงกับบัญชีของท่านโดยอัตโนมัติ เพื่อการเข้าใช้งานจากทุกอุปกรณ์",
      time: "ระบบ",
      icon: "ti-cloud-upload",
      color: "#3b73c4",
      onClick: () => nav("member", { view: "profile" })
    })

    // 5. Mandatory 23:00 Countdown (uses countdownText from App)
    if (uid && !hasReadToday && countdownText) {
      list.unshift({
        id: "streak-countdown",
        title: "⚠️ วันนี้คุณยังไม่ได้อ่านหนังสือ!",
        desc: `กรุณาเข้ามาอ่านหนังสือเพื่อรักษา Streak ของคุณ! เวลาคงเหลือ: ${countdownText} นาที`,
        time: "ด่วนที่สุด",
        icon: "ti-alert-triangle",
        color: "#ff4444",
        onClick: () => nav("reader")
      })
    }

    // 6. Daily Reading Reminders (gated by remindersEnabled)
    if (uid && userSettings?.remindersEnabled && !hasReadToday) {
      const nowMs = safeDateNow()
      userSettings.reminderTimes.forEach(timeStr => {
        const [h, m] = timeStr.split(":").map(Number)
        const remDate = new Date(nowMs)
        remDate.setHours(h, m, 0, 0)
        
        if (nowMs >= remDate.getTime()) {
          list.push({
            id: `reminder-${timeStr}`,
            title: "🔔 แจ้งเตือนเวลาอ่านหนังสือ",
            desc: `ถึงเวลาที่คุณตั้งค่าไว้เพื่ออ่านหนังสือแล้ว (${timeStr} น.) เข้ามาอ่านเพื่อรักษา Streak กันเถอะ`,
            time: `${timeStr} น.`,
            icon: "ti-alarm",
            color: "var(--teal)",
            onClick: () => nav("reader")
          })
        }
      })
    }

    return list
  }, [dynamicNotifications, uid, userSettings, hasReadToday, countdownText])

  const [seenIds, setSeenIds] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("talib_seen_notifications") || "[]")
    } catch {
      return []
    }
  })

  const [dismissedIds, setDismissedIds] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("talib_dismissed_notifications") || "[]")
    } catch {
      return []
    }
  })

  const [unreadCount, setUnreadCount] = useState(0)

  // Sync read/dismissed notifications across open tabs in realtime
  useEffect(() => {
    const onStorage = (e) => {
      if (e.key === "talib_seen_notifications") {
        try { setSeenIds(JSON.parse(e.newValue || "[]")) } catch { /* ignore */ }
      } else if (e.key === "talib_dismissed_notifications") {
        try { setDismissedIds(JSON.parse(e.newValue || "[]")) } catch { /* ignore */ }
      }
    }
    window.addEventListener("storage", onStorage)
    return () => window.removeEventListener("storage", onStorage)
  }, [])

  // Filter visible (non-dismissed) notifications
  const visibleNotifications = notifications.filter(n => !dismissedIds.includes(n.id))

  useEffect(() => {
    const unseen = visibleNotifications.filter(n => !seenIds.includes(n.id))
    setUnreadCount(unseen.length)
  }, [notifications, dismissedIds, seenIds])

  const markAllAsRead = () => {
    try {
      const ids = visibleNotifications.map(n => n.id)
      const merged = Array.from(new Set([...seenIds, ...ids]))
      localStorage.setItem("talib_seen_notifications", JSON.stringify(merged))
      setSeenIds(merged)
      setUnreadCount(0)
    } catch (e) {
      console.error(e)
    }
  }

  const markAsRead = (id) => {
    try {
      const merged = Array.from(new Set([...seenIds, id]))
      localStorage.setItem("talib_seen_notifications", JSON.stringify(merged))
      setSeenIds(merged)
    } catch (e) {
      console.error(e)
    }
  }

  const handleDismissNotification = (id, e) => {
    e.stopPropagation()
    const next = [...dismissedIds, id]
    setDismissedIds(next)
    localStorage.setItem("talib_dismissed_notifications", JSON.stringify(next))
  }

  const toggleNotifications = () => {
    setNotificationOpen(!notificationOpen)
    setAccountOpen(false)
  }

  useEffect(() => {
    const fn = () => {
      const w = window.innerWidth
      const mobile = w < 1024
      setIsMobile(mobile)
      setIsCompactDesktop(w >= 1024 && w < 1360)
      if (!mobile) setMenuOpen(false)
    }
    window.addEventListener("resize", fn)
    return () => window.removeEventListener("resize", fn)
  }, [])

  useEffect(() => {
    function closeDropdowns(e) {
      if (e.target.closest(".account-drawer") || e.target.closest(".notification-drawer")) {
        return
      }
      if (accountRef.current && !accountRef.current.contains(e.target)) setAccountOpen(false)
      if (notificationRef.current && !notificationRef.current.contains(e.target)) setNotificationOpen(false)
    }
    function closeOnEsc(e) {
      if (e.key === "Escape") {
        setMenuOpen(false)
        setAccountOpen(false)
        setNotificationOpen(false)
      }
    }
    document.addEventListener("mousedown", closeDropdowns)
    document.addEventListener("keydown", closeOnEsc)
    return () => {
      document.removeEventListener("mousedown", closeDropdowns)
      document.removeEventListener("keydown", closeOnEsc)
    }
  }, [])

  function nav(id, data = null, isLink = false, options = {}) {
    if (!isLink) {
      go(id, data, options)
    }
    setMenuOpen(false)
    setAccountOpen(false)
    setNotificationOpen(false)
  }

  // แก้ไขระบบออกจากระบบให้สมูทขึ้น
  async function logout() {
    const ok = await confirmAction({
      title: "ออกจากระบบ?",
      message: "คุณต้องการออกจากระบบหรือไม่?",
      confirmText: "ออกจากระบบ",
      danger: true
    });
    if (!ok) return;

    const toastId = toast.loading("กำลังออกจากระบบ...");

    setTimeout(async () => {
      try {
        invalidateContentCache();
        if (authState?.logout) await authState.logout();
        toast.success("ออกจากระบบสำเร็จ", { id: toastId });
        nav("home"); // เปลี่ยนหน้าแบบ SPA ลื่นๆ โดยไม่ต้องรีโหลดหน้าเว็บใหม่
      } catch {
        toast.error("เกิดข้อผิดพลาดในการออกจากระบบ", { id: toastId });
      }
    }, 400);
  }

  const userName = authState?.profile?.displayName || authState?.user?.displayName || authState?.user?.email || "บัญชีของฉัน"
  const userInitial = (userName.trim()[0] || "U").toUpperCase()
  const [avatarBroken, setAvatarBroken] = useState(false)
  const photoURL = avatarBroken ? "" : authState?.user?.photoURL

  return (
    <>
      <nav className="tc-top-nav" style={{
        display: "flex", alignItems: "center", justifyContent: "space-between",
        gap: isCompactDesktop ? 8 : 14,
        padding: isCompactDesktop ? "10px 16px" : "11px 20px",
        borderBottom: ".5px solid var(--br2)",
        position: "sticky", top: 0, zIndex: 100,
        background: "var(--nav-bg)", backdropFilter: "blur(14px)",
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 15 }}>
          {isMobile && (
            <button onClick={() => setMenuOpen(!menuOpen)} style={iconButtonStyle} aria-label={menuOpen ? "Close menu" : "Open menu"}>
              <i className={`ti ${menuOpen ? "ti-x" : "ti-menu-2"}`}></i>
            </button>
          )}
          <div style={{ fontWeight: 600, cursor: "pointer", fontSize: 16 }} onClick={() => nav("home", null, false, { tab: true })}>
          <span style={{ 
  fontFamily: '"Times New Roman", Times, serif', 
  color: "var(--text)", /* <-- เปลี่ยนเป็น var(--text) */
  fontSize: "24px",                              
  fontWeight: "bold",                            
  letterSpacing: "1px",                          
  textTransform: "uppercase"                     
}}>
  Talib
</span>
          </div>
        </div>

        {!isMobile && (
          <div style={{ display: "flex", alignItems: "center", gap: isCompactDesktop ? 2 : 6, minWidth: 0 }}>
            {NAV_LINKS.map(l => <DesktopNavButton key={l.id} item={l} page={page} nav={nav} compact={isCompactDesktop} />)}
          </div>
        )}

        <div style={{ display: "flex", alignItems: "center", gap: isCompactDesktop ? 6 : 8, flexShrink: 0 }}>
          {onOpenSearch && (
            <button
              type="button"
              onClick={onOpenSearch}
              className="nav-search-btn"
              style={isCompactDesktop ? { width: 34, height: 34, padding: 0, justifyContent: "center", borderRadius: 999 } : undefined}
              title={`ค้นหาทั้งเว็บ (${SEARCH_SHORTCUT_LABEL})`}
              aria-label="ค้นหาทั้งเว็บไซต์"
            >
              <i className="ti ti-search" style={{ fontSize: 16 }} />
              {!isMobile && !isCompactDesktop && (
                <>
                  <span className="nav-search-text">ค้นหา...</span>
                  <kbd className="nav-search-kbd">{SEARCH_SHORTCUT_LABEL}</kbd>
                </>
              )}
            </button>
          )}
          {onOpenFeedback && (
            <button
              type="button"
              onClick={onOpenFeedback}
              style={{
                background: "var(--teal-bg)",
                border: "0.5px solid rgba(15, 110, 86, 0.25)",
                cursor: "pointer",
                color: "var(--teal)",
                padding: isMobile || isCompactDesktop ? 0 : "0 11px",
                borderRadius: 20,
                width: isMobile || isCompactDesktop ? 34 : "auto",
                height: 34,
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 5,
                fontSize: 12,
                fontWeight: 500,
                fontFamily: "'Prompt', sans-serif",
                whiteSpace: "nowrap",
              }}
              title="เสนอฟีเจอร์ / แจ้งปัญหา"
              aria-label="เสนอฟีเจอร์หรือแจ้งปัญหา"
            >
              <i className="ti ti-message-plus" style={{ fontSize: 16 }} />
              {!isMobile && !isCompactDesktop && <span>แจ้งปัญหา</span>}
            </button>
          )}
          {authState?.user && (
            <div ref={notificationRef} style={{ position: "relative" }}>
              <button
                onClick={toggleNotifications}
                style={{
                  background: notificationOpen ? "var(--teal-bg)" : "var(--bg2)",
                  border: "none", cursor: "pointer",
                  color: notificationOpen ? "var(--teal)" : "var(--t3)",
                  padding: 0,
                  borderRadius: 20, width: 34, height: 34,
                  display: "flex", alignItems: "center", justifyContent: "center",
                  position: "relative"
                }}
                title="การแจ้งเตือน"
                aria-label="เมนูการแจ้งเตือน"
                aria-expanded={notificationOpen}
              >
                <i className="ti ti-bell" style={{ fontSize: 18 }}></i>
                {unreadCount > 0 && (
                  <span style={{
                    position: "absolute",
                    top: -2,
                    right: -2,
                    minWidth: 16,
                    height: 16,
                    padding: "0 4px",
                    borderRadius: 99,
                    background: "#e05555",
                    color: "#fff",
                    fontSize: 9.5,
                    fontWeight: 700,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    border: "1.5px solid var(--nav-bg)",
                    lineHeight: 1,
                  }}>
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </span>
                )}
              </button>

              {notificationOpen && !isMobile && (
                <NotificationDropdown
                  notifications={visibleNotifications}
                  seenIds={seenIds}
                  markAsRead={markAsRead}
                  onDismiss={handleDismissNotification}
                  onClose={() => setNotificationOpen(false)}
                  pushState={pushState}
                  togglePushSubscription={togglePushSubscription}
                  unreadCount={unreadCount}
                  markAllAsRead={markAllAsRead}
                />
              )}
            </div>
          )}

          <div ref={accountRef} style={{ position: "relative" }}>
            <button
              onClick={() => authState?.user ? setAccountOpen(open => !open) : nav("auth")}
              style={{
                background: authState?.user ? "var(--teal-bg)" : "var(--bg2)",
                border: "none", cursor: "pointer",
                color: authState?.user ? "var(--teal)" : "var(--t3)",
                padding: authState?.user ? 0 : "6px 14px", // ปรับ padding
                borderRadius: 20, width: authState?.user ? 34 : "auto",
                height: authState?.user ? 34 : "auto",
                display: "flex", alignItems: "center", justifyContent: "center",
                gap: "6px", // เพิ่มช่องไฟระหว่างไอคอนและข้อความ
                fontFamily: "'Prompt',sans-serif", fontWeight: 600,
                whiteSpace: "nowrap",
              }}
              title={authState?.user ? "บัญชีของฉัน" : "เข้าสู่ระบบ"}
              aria-label={authState?.user ? "เมนูบัญชี" : "เข้าสู่ระบบ"}
              aria-expanded={accountOpen}
            >
              {authState?.user ? (
                photoURL
                  ? <img src={photoURL} alt="" onError={() => setAvatarBroken(true)} style={{ width: "100%", height: "100%", objectFit: "cover", borderRadius: "50%" }} />
                  : userInitial
              ) : (
                <>
                  <i className="ti ti-login" style={{ fontSize: 16 }}></i>
                  <span style={{ fontSize: 13, fontWeight: 500 }}>เข้าสู่ระบบ</span>
                </>
              )}
            </button>

            {authState?.user && accountOpen && !isMobile && (
              <AccountDropdown
                name={userName}
                email={authState.user?.email}
                photoURL={photoURL}
                isStaff={authState.isStaff}
                nav={nav}
                logout={logout}
                isInstallable={showInstallOption}
                installApp={handleOpenInstall}
              />
            )}
          </div>
          <button onClick={() => setTheme(theme === "light" ? "dark" : "light")} style={{
            background: "var(--bg2)", border: "0.5px solid var(--br)", cursor: "pointer",
            color: theme === "dark" ? "var(--acc)" : "var(--t2)", width: 34, height: 34, borderRadius: "50%",
            display: "flex", alignItems: "center", justifyContent: "center"
          }} title="เปลี่ยนธีม" aria-label={theme === "light" ? "Switch to dark theme" : "Switch to light theme"}>
            <i className={`ti ${theme === "light" ? "ti-moon" : "ti-sun"}`} style={{ fontSize: 16 }}></i>
          </button>
        </div>
      </nav>

      {authState?.user && accountOpen && isMobile && (
        <AccountDrawer
          name={userName}
          email={authState.user?.email}
          photoURL={photoURL}
          isStaff={authState.isStaff}
          nav={nav}
          logout={logout}
          onClose={() => setAccountOpen(false)}
          page={page}
          isInstallable={showInstallOption}
          installApp={handleOpenInstall}
        />
      )}

      {authState?.user && notificationOpen && isMobile && (
        <NotificationDrawer
          notifications={visibleNotifications}
          seenIds={seenIds}
          markAsRead={markAsRead}
          onDismiss={handleDismissNotification}
          onClose={() => setNotificationOpen(false)}
          pushState={pushState}
          togglePushSubscription={togglePushSubscription}
          unreadCount={unreadCount}
          markAllAsRead={markAllAsRead}
        />
      )}

      {isMobile && menuOpen && (
        <div style={{ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, zIndex: 999 }}>
          <div onClick={() => setMenuOpen(false)} style={{
            position: "absolute", inset: 0, background: "rgba(0,0,0,0.5)", backdropFilter: "blur(2px)",
          }} />
          <div style={{
            position: "absolute", top: 0, left: 0, bottom: 0, width: "280px",
            background: "var(--bg)", padding: "20px",
            borderRight: "1px solid var(--br2)", boxShadow: "5px 0 15px rgba(0,0,0,0.1)",
            overflowY: "auto",
          }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", paddingBottom: 16, marginBottom: 8, borderBottom: "0.5px solid var(--br2)" }}>
              <span style={{ fontFamily: '"Times New Roman", Times, serif', color: "var(--text)", fontSize: "22px", fontWeight: "bold", letterSpacing: "1px", textTransform: "uppercase" }}>
                Talib
              </span>
              <button onClick={() => setMenuOpen(false)} style={iconButtonStyle} aria-label="ปิดเมนู">
                <i className="ti ti-x"></i>
              </button>
            </div>
            {NAV_LINKS.map(l => (
              <Link key={l.id} to={getPagePath(l.id)} onClick={() => nav(l.id, null, true)} style={mobileButtonStyle(page, l.id)}>
                <i className={`ti ${l.icon}`} style={{ marginRight: 15 }}></i>
                {l.label}
              </Link>
            ))}
            <div style={{ height: 1, background: "var(--br2)", margin: "8px 0" }} />
            <Link to={getPagePath("quran")} onClick={() => nav("quran", null, true)} style={mobileButtonStyle(page, "quran")}>
              <i className="ti ti-book-2" style={{ marginRight: 15 }}></i>
              อัลกุรอาน
            </Link>
            <Link to={getPagePath("duas")} onClick={() => nav("duas", null, true)} style={mobileButtonStyle(page, "duas")}>
              <DuaIcon size={18} style={{ marginRight: 15 }} />
              คลังดุอาอ์ศอเฮียะฮ์
            </Link>
            <Link to={getPagePath("reader")} onClick={() => nav("reader", null, true)} style={mobileButtonStyle(page, "reader")}>
              <i className="ti ti-notebook" style={{ marginRight: 15 }}></i>
              ห้องอ่าน &amp; สมุดโน้ต
            </Link>
            <Link to={getPagePath("books")} onClick={() => nav("books", null, true)} style={mobileButtonStyle(page, "books")}>
              <i className="ti ti-gift" style={{ marginRight: 15 }}></i>
              แคมเปญแจกหนังสือ
            </Link>
            <Link to={getPagePath("donate")} onClick={() => nav("donate", null, true)} style={mobileButtonStyle(page, "donate")}>
              <i className="ti ti-heart" style={{ marginRight: 15 }}></i>
              ร่วมสมทบทุน
            </Link>
            {onOpenFeedback && (
              <button
                type="button"
                onClick={() => { setMenuOpen(false); onOpenFeedback() }}
                style={mobileButtonStyle(page, "feedback")}
              >
                <i className="ti ti-message-plus" style={{ marginRight: 15 }}></i>
                เสนอฟีเจอร์ / แจ้งปัญหา
              </button>
            )}
            <div style={{ height: 1, background: "var(--br2)", margin: "8px 0" }} />
            <Link to={getPagePath(authState?.user ? "member" : "auth")} onClick={() => nav(authState?.user ? "member" : "auth", null, true)} style={mobileButtonStyle(page, authState?.user ? "member" : "auth")}>
              <i className={`ti ${authState?.user ? "ti-user-circle" : "ti-login"}`} style={{ marginRight: 15 }}></i>
              {authState?.user ? "บัญชีของฉัน" : "เข้าสู่ระบบ"}
            </Link>
          </div>
        </div>
      )}
    </>
  )
}

function isNavActive(page, id) {
  if (page === id) return true
  if (id === "articles" && (page === "article" || page === "translations" || page === "translation")) return true
  if (id === "library" && page === "library-detail") return true
  if (id === "media" && page === "media-detail") return true
  if (id === "openhouse" && page === "openhouse-campus") return true
  return false
}

function DesktopNavButton({ item, page, nav, compact = false }) {
  const active = isNavActive(page, item.id)
  return (
    <Link
      to={getPagePath(item.id)}
      onClick={(e) => {
        if (!isPlainLeftClick(e)) return
        e.preventDefault()
        nav(item.id, null, false, { tab: true })
      }}
      style={{
      background: active ? "var(--bg2)" : "transparent",
      border: "none", cursor: "pointer", padding: compact ? "6px 8px" : "6px 11px",
      borderRadius: 8, fontSize: compact ? 12.5 : 13,
      color: active ? "var(--text)" : "var(--t2)",
      fontWeight: active ? 500 : 400,
      fontFamily: "'Prompt',sans-serif",
      textDecoration: "none",
      display: "inline-block",
      whiteSpace: "nowrap"
    }}>
      {item.label}
    </Link>
  )
}

function mobileButtonStyle(page, id) {
  const active = isNavActive(page, id)
  return {
    display: "block", width: "100%", textAlign: "left", padding: "16px 10px",
    fontSize: 16, background: "transparent", border: "none",
    color: active ? "var(--teal)" : "var(--text)", cursor: "pointer",
    fontWeight: active ? 500 : 400,
    fontFamily: "'Prompt',sans-serif",
    textDecoration: "none",
    boxSizing: "border-box"
  }
}

const iconButtonStyle = {
  background: "transparent",
  border: "none",
  fontSize: 20,
  cursor: "pointer",
  color: "var(--text)",
}
