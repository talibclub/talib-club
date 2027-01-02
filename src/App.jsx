import { Component, useCallback, useEffect, useState, lazy, Suspense, useRef, useMemo } from "react"
import { flushSync } from "react-dom"
import { useNavigate, useLocation, useNavigationType, useSearchParams, Routes, Route, Navigate } from "react-router-dom"
import { useTheme } from "./hooks/useTheme.js"
import { useAuth } from "./hooks/useAuth.js"
import Nav from "./components/Nav.jsx"
import SiteFooter from "./components/SiteFooter.jsx"
import MobileBottomNav from "./components/MobileBottomNav.jsx"
import GlobalSearchModal from "./components/GlobalSearchModal.jsx"
import FeedbackModal from "./components/FeedbackModal.jsx"
import ScrollMotionEnhancer from "./components/ScrollMotionEnhancer.jsx"
import AppInstallSheet from "./components/AppInstallSheet.jsx"
import ApkUpdateBanner from "./components/ApkUpdateBanner.jsx"
import "./styles/install-sheet.css"
import { useAudio } from "./context/AudioContext.jsx"
import QuranAmbientPlayer from "./components/QuranAmbientPlayer.jsx"
import AppSelect from "./components/AppSelect.jsx"
import AudioScrubBar from "./components/AudioScrubBar.jsx"
import { getPagePath } from "./utils/url.js"
import { addDoc, collection, serverTimestamp } from "firebase/firestore"
import { db } from "./lib/firebase.js"

const lazyWithRetry = (componentImport) => {
  return lazy(() =>
    componentImport()
      .then((component) => {
        window.sessionStorage.removeItem("chunk-reload");
        return component;
      })
      .catch((error) => {
        console.error("Chunk load failed, forcing page reload...", error);
        const hasReloaded = window.sessionStorage.getItem("chunk-reload");
        if (!hasReloaded) {
          window.sessionStorage.setItem("chunk-reload", "true");
          window.location.reload();
          return new Promise(() => {});
        }
        window.sessionStorage.removeItem("chunk-reload");
        throw error;
      })
  );
};

const Home = lazyWithRetry(() => import("./pages/Home.jsx"))
const Articles = lazyWithRetry(() => import("./pages/Articles.jsx"))
const ReadingApp = lazyWithRetry(() => import("./pages/ReadingApp.jsx"))
const ArticleDetail = lazyWithRetry(() => import("./pages/ArticleDetail.jsx"))
const Library = lazyWithRetry(() => import("./pages/Library.jsx"))
const LibraryDetail = lazyWithRetry(() => import("./pages/LibraryDetail.jsx"))
const Media = lazyWithRetry(() => import("./pages/Media.jsx"))
const MediaDetail = lazyWithRetry(() => import("./pages/MediaDetail.jsx"))
const VideoSearch = lazyWithRetry(() => import("./pages/VideoSearch.jsx"))
const Scholars = lazyWithRetry(() => import("./pages/Scholars.jsx"))
const Tracking = lazyWithRetry(() => import("./pages/Tracking.jsx"))
const NotFound = lazyWithRetry(() => import("./pages/NotFound.jsx"))
const Auth = lazyWithRetry(() => import("./pages/Auth.jsx"))
const MemberDashboard = lazyWithRetry(() => import("./pages/MemberDashboard.jsx"))
const StaffDashboard = lazyWithRetry(() => import("./pages/StaffDashboard.jsx"))
const StaffWork = lazyWithRetry(() => import("./pages/StaffWork.jsx"))
const StaffTranslation = lazyWithRetry(() => import("./pages/StaffTranslation.jsx"))
const Translations = lazyWithRetry(() => import("./pages/Translations.jsx"))
const TranslationDetail = lazyWithRetry(() => import("./pages/TranslationDetail.jsx"))
const Admin = lazyWithRetry(() => import("./pages/Admin.jsx"))
const StaffMembers = lazyWithRetry(() => import("./pages/StaffMembers.jsx"))
const Donation = lazyWithRetry(() => import("./pages/Donation.jsx"))
const OpenHouse = lazyWithRetry(() => import("./pages/OpenHouse.jsx"))
const OpenHouseCampus = lazyWithRetry(() => import("./pages/OpenHouseCampus.jsx"))
const BookCampaigns = lazyWithRetry(() => import("./pages/BookCampaigns.jsx"))
const BookRegistration = lazyWithRetry(() => import("./pages/BookRegistration.jsx"))
const Duas = lazyWithRetry(() => import("./pages/Duas.jsx"))
const Prayer = lazyWithRetry(() => import("./pages/Prayer.jsx"))
const Quran = lazyWithRetry(() => import("./pages/Quran.jsx"))
import { Toaster } from "react-hot-toast"
import PWAInstallBanner from "./components/PWAInstallBanner.jsx"
import "./styles/global.css"
import "./styles/article-reader.css"
import "./styles/navigation-chrome.css"
import "./styles/home-editorial.css"
import "./styles/dashboard.css"
import { useContentCollection } from "./lib/contentStore.js"
import { syncServerTime, safeDateNow } from "./utils/time.js"

import { getLocalDayKey } from "./utils/streak.js"
import { attemptStaleBundleRecovery } from "./utils/recovery.js"

const NAV_HIDDEN_PAGES = new Set(["duas"])
const FOOTER_HIDDEN_PAGES = new Set(["reader", "admin", "staff-work", "staff-translation", "staff-members", "quran", "duas"])
const BOTTOM_NAV_HIDDEN_PAGES = new Set(["reader", "admin", "staff-work", "staff-translation", "staff-members", "duas"])
const WIDE_PAGES = new Set(["quran", "member", "admin", "staff", "staff-work", "staff-translation", "staff-members"])

const urlToPage = {
  "": "home",
  "articles": "articles",
  "article": "article",
  "translations": "translations",
  "translation": "translation",
  "library": "library",
  "library-detail": "library-detail",
  "media": "media",
  "media-detail": "media-detail",
  "video-search": "video-search",
  "scholars": "scholars",
  "quran": "quran",
  "tracking-system": "tracking",
  "auth": "auth",
  "member": "member",
  "staff": "staff",
  "staff-work": "staff-work",
  "staff-translation": "staff-translation",
  "staff-members": "staff-members",
  "admin": "admin",
  "donate": "donate",
  "reader": "reader",
  "openhouse": "openhouse",
  "openhouse-campus": "openhouse-campus",
  "books": "books",
  "book-register": "book-register",
  "duas": "duas",
  "prayer": "prayer",
}

const PARENT_ROUTE_MAP = {
  article: "articles",
  translation: "translations",
  "library-detail": "library",
  "media-detail": "media",
  "openhouse-campus": "openhouse",
  "book-register": "books",
  admin: "staff",
  "staff-work": "staff",
  "staff-translation": "staff",
  "staff-members": "staff",
  tracking: "staff",
}

const TOP_LEVEL_TABS = new Set([
  "home",
  "articles",
  "translations",
  "library",
  "media",
  "video-search",
  "scholars",
  "openhouse",
  "quran",
  "member",
  "auth",
])

export default function App() {
  const { theme, setTheme } = useTheme()
  const authState = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const navigationType = useNavigationType()
  const [searchParams] = useSearchParams()
  const [routeAnim, setRouteAnim] = useState("none")
  const navStackRef = useRef([location.pathname])
  const pendingDirRef = useRef(null)
  const vtHandledPathRef = useRef(null)
  const didMountRouteRef = useRef(false)

  const page = useMemo(() => {
    const path = location.pathname.replace(/^\//, "")
    const segment = path.split("/")[0]
    return urlToPage[path] || urlToPage[segment] || "home"
  }, [location.pathname])

  const searchString = searchParams.toString()
  const ctx = useMemo(() => {
    if (location.state && location.state.ctx) {
      return location.state.ctx
    }
    const parsed = {}
    for (const [key, val] of new URLSearchParams(searchString).entries()) {
      parsed[key] = val
    }
    return Object.keys(parsed).length > 0 ? parsed : null
  }, [location.state, searchString])
  const [countdownText, setCountdownText] = useState("")
  const [searchOpen, setSearchOpen] = useState(false)
  const [feedbackOpen, setFeedbackOpen] = useState(false)
  const {
    playingAudio,
    audioState,
    autoplayNext,
    setAutoplayNext,
    reciterId,
    setReciter,
    reciters,
    playbackRate,
    setPlaybackRate,
    currentTime,
    duration,
    seek,
    muted,
    toggleMute,
    ambientOpen,
    setAmbientOpen,
    nextTrack,
    prevTrack,
    pause,
    resume,
    stop,
  } = useAudio()

  // Global Cmd+K / Ctrl+K shortcut for search (uses e.code so Thai/Arabic keyboard layouts work too!)
  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && (e.code === "KeyK" || e.key?.toLowerCase() === "k")) {
        e.preventDefault()
        e.stopPropagation()
        setSearchOpen(prev => !prev)
      }
    }
    window.addEventListener("keydown", onKeyDown, true)
    return () => window.removeEventListener("keydown", onKeyDown, true)
  }, [])

    // Sync server time offset on mount
  useEffect(() => {
    syncServerTime()
  }, [])

  // Native Android / Capacitor back-button bridge (prevents exiting app when user can go back)
  useEffect(() => {
    window.__talibHandleNativeBack = () => {
      if (searchOpen) {
        setSearchOpen(false)
        return "handled"
      }
      if (feedbackOpen) {
        setFeedbackOpen(false)
        return "handled"
      }
      const openOverlay = document.querySelector(
        ".modal-overlay, .yts-modal-backdrop, .nav-drawer.open, .mobile-drawer.open, .adhkar-popover-panel"
      )
      if (openOverlay) {
        const closeBtn = openOverlay.querySelector("[aria-label*='ปิด'], .modal-close, .close-btn")
        if (closeBtn && typeof closeBtn.click === "function") {
          closeBtn.click()
        } else {
          window.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true }))
        }
        return "handled"
      }
      const hasHistory =
        (navStackRef.current && navStackRef.current.length > 1) ||
        (typeof window.history?.state?.idx === "number" && window.history.state.idx > 0)
      if (hasHistory) {
        pendingDirRef.current = "back"
        navigate(-1)
        return "handled"
      }
      if (page !== "home") {
        const parentPage = PARENT_ROUTE_MAP[page] || "home"
        const targetUrl = getPagePath(parentPage, null)
        pendingDirRef.current = "back"
        navigate(targetUrl, { state: { ctx: null } })
        window.scrollTo(0, 0)
        return "handled"
      }
      return "exit"
    }

    // iOS / iPadOS standalone PWA ("Add to Home Screen"): Safari disables native edge-swipe in standalone mode.
    // Enable left-edge swipe right (from x <= 24px, dx >= 68px) to smoothly go back like a native iOS app.
    const isStandalonePwa =
      typeof window !== "undefined" &&
      (window.navigator?.standalone === true ||
        window.matchMedia?.("(display-mode: standalone)")?.matches)
    const isAppleTouch =
      typeof navigator !== "undefined" &&
      (/iPhone|iPad|iPod/i.test(navigator.userAgent || "") ||
        (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1))

    let touchStartX = 0
    let touchStartY = 0
    let trackingEdge = false

    const onTouchStart = (e) => {
      if (!e.touches || e.touches.length !== 1) return
      const t = e.touches[0]
      if (t.clientX <= 24) {
        touchStartX = t.clientX
        touchStartY = t.clientY
        trackingEdge = true
      } else {
        trackingEdge = false
      }
    }

    const onTouchEnd = (e) => {
      if (!trackingEdge || !e.changedTouches || e.changedTouches.length === 0) return
      trackingEdge = false
      const t = e.changedTouches[0]
      const dx = t.clientX - touchStartX
      const dy = Math.abs(t.clientY - touchStartY)
      if (dx >= 68 && dy < 55 && typeof window.__talibHandleNativeBack === "function") {
        window.__talibHandleNativeBack()
      }
    }

    if (isStandalonePwa && isAppleTouch) {
      window.addEventListener("touchstart", onTouchStart, { passive: true })
      window.addEventListener("touchend", onTouchEnd, { passive: true })
    }

    return () => {
      delete window.__talibHandleNativeBack
      if (isStandalonePwa && isAppleTouch) {
        window.removeEventListener("touchstart", onTouchStart)
        window.removeEventListener("touchend", onTouchEnd)
      }
    }
  }, [searchOpen, feedbackOpen, page, navigate])

  // Track directional transitions on browser Back/Forward (POP) and history stack
  useEffect(() => {
    const stack = navStackRef.current
    const curPath = location.pathname
    let dir = pendingDirRef.current
    pendingDirRef.current = null

    if (!didMountRouteRef.current) {
      didMountRouteRef.current = true
      return
    }

    const handledByVt = vtHandledPathRef.current === curPath
    vtHandledPathRef.current = null

    if (!dir) {
      if (navigationType === "POP") {
        dir = "back"
        if (stack.length > 1 && stack[stack.length - 2] === curPath) {
          stack.pop()
        } else {
          stack.push(curPath)
        }
      } else {
        dir = "forward"
        if (stack[stack.length - 1] !== curPath) stack.push(curPath)
      }
    } else if (dir === "back") {
      if (stack.length > 1 && stack[stack.length - 2] === curPath) {
        stack.pop()
      } else {
        stack.push(curPath)
      }
    } else if (stack[stack.length - 1] !== curPath) {
      stack.push(curPath)
    }

    if (stack.length > 30) stack.splice(0, stack.length - 30)

    if (handledByVt) {
      setRouteAnim("vt")
    } else if (dir === "back") {
      setRouteAnim("fallback-back")
    } else if (dir === "tab") {
      setRouteAnim("fallback-tab")
    } else {
      setRouteAnim("fallback-forward")
    }

    window.scrollTo(0, 0)
  }, [location.pathname, navigationType])

  // Site Visit & Page Navigation Activity Tracker (logs each route visit, capped per session)
  const lastLoggedVisitRef = useRef({ key: "", ts: 0 })
  useEffect(() => {
    if (authState?.loading) return

    const fullPath = (location.pathname + location.search).slice(0, 250) || "/"
    const currentUid = authState?.user?.uid || "unknown"
    const dedupKey = `${currentUid}:${fullPath}`
    const nowMs = Date.now()

    // Avoid duplicate logs for the same path within 15 seconds
    if (lastLoggedVisitRef.current.key === dedupKey && nowMs - lastLoggedVisitRef.current.ts < 15000) {
      return
    }

    const sessionCount = Number(sessionStorage.getItem("talib_visit_log_count") || "0")
    if (sessionCount >= 30) return

    lastLoggedVisitRef.current = { key: dedupKey, ts: nowMs }

    const logVisit = async () => {
      try {
        sessionStorage.setItem("talib_visit_log_count", String(sessionCount + 1))
        await addDoc(collection(db, "site_visits"), {
          createdAt: serverTimestamp(),
          userAgent: String(navigator.userAgent || "").slice(0, 500),
          path: fullPath,
          uid: currentUid.slice(0, 120),
          displayName: String(authState?.profile?.displayName || authState?.user?.displayName || "unknown").slice(0, 250),
          email: String(authState?.user?.email || "unknown").slice(0, 250),
        })
      } catch (err) {
        if (import.meta.env.DEV) console.error("Failed to log visit:", err)
      }
    }
    logVisit()
  }, [authState?.loading, authState?.user, authState?.profile?.displayName, location.pathname, location.search])

  useEffect(() => {
    window.__isStaff = authState?.isStaff;
  }, [authState?.isStaff])

  const uid = authState?.user?.uid
  const readingSessionsQueryOptions = useMemo(() => ({ limit: 20, orderByField: "completedAt", orderDirection: "desc", live: false }), [])
  const { items: readingSessions } = useContentCollection("reading_sessions", [], uid, readingSessionsQueryOptions)
  const countdownNotifRef = useRef(null)

  // --- Preferred Time Notification (60s interval, gated by user toggle) ---
  useEffect(() => {
    if (!uid) return
    const interval = setInterval(() => {
      const isNotifEnabled = localStorage.getItem("talib_notif_enabled") === "true"
      if (!isNotifEnabled || typeof Notification === "undefined" || Notification.permission !== "granted") return
      const now = new Date(safeDateNow())
      const todayKey = getLocalDayKey(now.getTime())
      const notifTime = localStorage.getItem("talib_notif_time") || "20:00"
      const [prefHour, prefMin] = notifTime.split(":").map(Number)
      if (now.getHours() === prefHour && now.getMinutes() === prefMin) {
        const lastSent = localStorage.getItem("talib_last_pref_notif_sent")
        if (lastSent !== todayKey) {
          localStorage.setItem("talib_last_pref_notif_sent", todayKey)
          new Notification("ได้เวลาอ่านหนังสือแล้ว 📖", {
            body: "มาร่วมสร้างนิสัยการอ่านและสะสม streak วันนี้กันเถอะ!",
            tag: "preferred-time-notif"
          })
        }
      }
    }, 60000)
    return () => clearInterval(interval)
  }, [uid])

  // --- Realtime Countdown Banner (adaptive: 1s during 23:00 hour, 30s otherwise) ---
  useEffect(() => {
    if (!uid) {
      setCountdownText("")
      return
    }
    let timerId = null

    const scheduleNext = (delay) => {
      clearTimeout(timerId)
      if (!document.hidden) {
        timerId = setTimeout(tick, delay)
      }
    }

    const tick = () => {
      const now = new Date(safeDateNow())
      if (now.getHours() === 23) {
        const todayKey = getLocalDayKey(now.getTime())
        const todaySessions = readingSessions.filter(
          item =>
            item.uid === uid &&
            item.verified &&
            (item.dayKey || getLocalDayKey(item.completedAt || item.createdAt)) === todayKey
        )
        const todaySeconds = todaySessions.reduce((sum, item) => sum + Number(item.activeSeconds || 0), 0)
        if (todaySeconds < 600) {
          const secondsLeft = 3600 - (now.getMinutes() * 60 + now.getSeconds())
          const m = Math.floor(secondsLeft / 60)
          const s = secondsLeft % 60
          setCountdownText(`${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`)
          scheduleNext(1000)
          return
        } else {
          setCountdownText("")
          if (countdownNotifRef.current) {
            countdownNotifRef.current.close()
            countdownNotifRef.current = null
          }
          scheduleNext(30000)
          return
        }
      } else {
        setCountdownText(prev => (prev ? "" : prev))
        scheduleNext(30000)
      }
    }

    const onVisibility = () => {
      if (document.hidden) {
        clearTimeout(timerId)
        timerId = null
      } else {
        tick()
      }
    }

    document.addEventListener('visibilitychange', onVisibility)
    tick()

    return () => {
      clearTimeout(timerId)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [uid, readingSessions])

  const go = useCallback((p, data = null, options = {}) => {
    const urlPath = getPagePath(p, data);
    const targetPathname = urlPath.split("?")[0] || "/";
    const currentFull = location.pathname + location.search;
    const autoFrom = p === "auth" && location.pathname !== "/" && location.pathname !== "/auth" ? currentFull : undefined;
    const fromTarget = options.from || autoFrom;
    const navState = fromTarget ? { ctx: data, from: fromTarget } : { ctx: data };

    // Determine transition mode:
    // - "back": explicit back, returning to parent route (e.g. admin -> staff, article -> articles), or returning to previous visited non-tab page
    // - "tab": switching between peer top-level tabs (bottom nav / top nav) -> calm, crisp cross-fade
    // - "forward": drilling into a detail or sub-page -> clean forward slide
    const stack = navStackRef.current;
    const prevVisited = stack.length > 1 ? stack[stack.length - 2] : null;
    const isParentBack = PARENT_ROUTE_MAP[page] === p;
    const isPrevVisitedBack = !options.tab && targetPathname !== location.pathname && targetPathname === prevVisited;
    const isBack = Boolean(options.back) || isParentBack || isPrevVisitedBack;
    const isPeerTab = !isBack && (Boolean(options.tab) || (TOP_LEVEL_TABS.has(page) && TOP_LEVEL_TABS.has(p)));
    const dir = (options.replace || targetPathname === location.pathname)
      ? "none"
      : (isBack ? "back" : isPeerTab ? "tab" : "forward");

    if (dir !== "none") {
      pendingDirRef.current = dir;
    }

    const doNav = () => {
      if (options.replace) {
        navigate(urlPath, { replace: true, state: navState });
      } else {
        navigate(urlPath, { state: navState });
      }
      if (!options.noScroll) {
        window.scrollTo(0, 0);
      }
    };

    const reduceMotion = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    if (
      dir !== "none" &&
      targetPathname !== location.pathname &&
      !reduceMotion &&
      typeof document !== "undefined" &&
      typeof document.startViewTransition === "function"
    ) {
      vtHandledPathRef.current = targetPathname;
      document.documentElement.dataset.navDir = dir;
      try {
        const vt = document.startViewTransition(() => {
          flushSync(() => {
            setRouteAnim("vt");
            doNav();
          });
        });
        vt.finished.finally(() => {
          delete document.documentElement.dataset.navDir;
        });
        return;
      } catch {
        vtHandledPathRef.current = null;
        delete document.documentElement.dataset.navDir;
      }
    }

    doNav();
  }, [location.pathname, location.search, navigate, page])

  const [countdownDismissed, setCountdownDismissed] = useState(false)
  const showNav = !NAV_HIDDEN_PAGES.has(page)
  const showFooter = !FOOTER_HIDDEN_PAGES.has(page)
  const showBottomNav = !BOTTOM_NAV_HIDDEN_PAGES.has(page)

  return (
    <div className={`app ${theme} ${showBottomNav ? "has-bottom-nav" : ""}`}>
      <ScrollMotionEnhancer routeKey={location.pathname} />
      <Toaster position="top-right" toastOptions={{ style: { fontFamily: "'Prompt', sans-serif", fontSize: 14 } }} />
      
      {showNav && (
        <Nav
          page={page}
          go={go}
          theme={theme}
          setTheme={setTheme}
          authState={authState}
          readingSessions={readingSessions}
          countdownText={countdownText}
          onOpenSearch={() => setSearchOpen(true)}
          onOpenFeedback={() => setFeedbackOpen(true)}
        />
      )}
      <GlobalSearchModal open={searchOpen} onClose={() => setSearchOpen(false)} go={go} />
      <FeedbackModal open={feedbackOpen} onClose={() => setFeedbackOpen(false)} authState={authState} />
      {countdownText && showNav && !countdownDismissed && (
        <div
          className="countdown-banner"
          onClick={() => go("reader")}
          style={{
            background: "linear-gradient(135deg, #dc2626, #991b1b)",
            color: "#fff",
            padding: "8px 40px 8px 16px",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 8,
            cursor: "pointer",
            fontFamily: "'Prompt', sans-serif",
            fontSize: 13,
            fontWeight: 500,
            boxShadow: "0 4px 20px rgba(220, 38, 38, 0.25)",
            position: "sticky",
            top: 58,
            zIndex: 99,
          }}
        >
          <i className="ti ti-alert-triangle" style={{ fontSize: 16, animation: "countdown-pulse 1s infinite", flexShrink: 0 }} />
          <span>เหลือเวลาอีก <strong style={{ fontSize: 16, fontFamily: "monospace", letterSpacing: 1.5, margin: "0 4px" }}>{countdownText}</strong> รีบอ่านหนังสือเพื่อรักษา Streak!</span>
          <i className="ti ti-chevron-right" style={{ fontSize: 14, opacity: 0.75, flexShrink: 0 }} />
          <button
            type="button"
            aria-label="ซ่อนแถบแจ้งเตือน Streak"
            title="ซ่อนชั่วคราว"
            onClick={(e) => {
              e.stopPropagation()
              setCountdownDismissed(true)
            }}
            style={{
              position: "absolute",
              right: 10,
              top: "50%",
              transform: "translateY(-50%)",
              width: 26,
              height: 26,
              borderRadius: "50%",
              border: "none",
              background: "rgba(255,255,255,0.18)",
              color: "#fff",
              display: "grid",
              placeItems: "center",
              cursor: "pointer",
            }}
          >
            <i className="ti ti-x" style={{ fontSize: 14 }} />
          </button>
        </div>
      )}
      <main className={page === "duas" ? "sanctuary-main" : (WIDE_PAGES.has(page) ? "wide" : "")}>
        <PageErrorBoundary resetKey={`${page}:${JSON.stringify(ctx || {})}`} go={go}>
          <div key={location.pathname} className={`tc-route-view${routeAnim !== "none" ? ` nav-${routeAnim}` : ""}`}>
            <Suspense fallback={<LoadingState message="กำลังโหลดหน้าเว็บ..." />}>
              <Routes>
              <Route path="/" element={<Home go={go} authState={authState} readingSessions={readingSessions} onOpenSearch={() => setSearchOpen(true)} />} />
              <Route path="/articles" element={<Articles go={go} authState={authState} ctx={ctx} />} />
              <Route path="/article" element={<ArticleDetail item={ctx} go={go} authState={authState} />} />
              <Route path="/article/:id" element={<ArticleDetail item={ctx} go={go} authState={authState} />} />
              <Route path="/article/:id/:slug" element={<ArticleDetail item={ctx} go={go} authState={authState} />} />
              <Route path="/translations" element={<Translations go={go} ctx={ctx} authState={authState} />} />
              <Route path="/translation" element={<TranslationDetail item={ctx} go={go} authState={authState} />} />
              <Route path="/translation/:id" element={<TranslationDetail item={ctx} go={go} authState={authState} />} />
              <Route path="/library" element={<Library go={go} authState={authState} ctx={ctx} />} />
              <Route path="/library-detail" element={
                <RequireLogin authState={authState}>
                  <LibraryDetail item={ctx} go={go} authState={authState} />
                </RequireLogin>
              } />
              <Route path="/library-detail/:id" element={
                <RequireLogin authState={authState}>
                  <LibraryDetail item={ctx} go={go} authState={authState} />
                </RequireLogin>
              } />
              <Route path="/library-detail/:id/:slug" element={
                <RequireLogin authState={authState}>
                  <LibraryDetail item={ctx} go={go} authState={authState} />
                </RequireLogin>
              } />
              <Route path="/media" element={<Media go={go} ctx={ctx} />} />
              <Route path="/video-search" element={<VideoSearch go={go} ctx={ctx} authState={authState} />} />
              <Route path="/media-detail" element={<MediaDetail item={ctx} go={go} authState={authState} />} />
              <Route path="/media-detail/:id" element={<MediaDetail item={ctx} go={go} authState={authState} />} />
              <Route path="/media-detail/:id/:slug" element={<MediaDetail item={ctx} go={go} authState={authState} />} />
              <Route path="/scholars" element={<Scholars />} />
              <Route path="/quran" element={
                <Quran authState={authState} initialSura={ctx?.sura} initialAyah={ctx?.ayah} />
              } />
              <Route path="/tracking-system" element={<Tracking authState={authState} go={go} ctx={ctx} />} />
              <Route path="/auth" element={<Auth authState={authState} go={go} />} />
              <Route path="/member" element={
                <RequireLogin authState={authState}>
                  <MemberDashboard authState={authState} go={go} initialView={ctx?.view} ctx={ctx} theme={theme} />
                </RequireLogin>
              } />
              <Route path="/staff" element={
                <RequireLogin authState={authState}>
                  <StaffDashboard authState={authState} go={go} />
                </RequireLogin>
              } />
              <Route path="/staff-work" element={
                <RequireStaff authState={authState}>
                  <StaffWork authState={authState} go={go} />
                </RequireStaff>
              } />
              <Route path="/staff-translation" element={
                <RequireStaff authState={authState}>
                  <StaffTranslation authState={authState} go={go} />
                </RequireStaff>
              } />
              <Route path="/staff-members" element={
                <RequireOwner authState={authState}>
                  <StaffMembers authState={authState} go={go} />
                </RequireOwner>
              } />
              <Route path="/admin" element={
                <RequireStaff authState={authState}>
                  <Admin go={go} authState={authState} initialTab={ctx?.tab} />
                </RequireStaff>
              } />
              <Route path="/donate" element={<Donation />} />
              <Route path="/openhouse" element={<OpenHouse go={go} />} />
              <Route path="/openhouse-campus" element={<OpenHouseCampus go={go} ctx={ctx} />} />
              <Route path="/books" element={<BookCampaigns go={go} />} />
              <Route path="/book-register" element={<BookRegistration go={go} ctx={ctx} />} />
              <Route path="/duas" element={<Duas go={go} theme={theme} setTheme={setTheme} authState={authState} />} />
              <Route path="/prayer" element={<Prayer go={go} />} />
              <Route path="/reader" element={
                <RequireLogin authState={authState}>
                  <ReadingApp authState={authState} go={go} ctx={ctx} theme={theme} />
                </RequireLogin>
              } />
              <Route path="*" element={<NotFound go={go} />} />
              </Routes>
            </Suspense>
          </div>
        </PageErrorBoundary>
      </main>
      {showFooter && <SiteFooter go={go} onOpenFeedback={() => setFeedbackOpen(true)} />}
      {page !== "reader" && page !== "duas" && page !== "article" && page !== "quran" && !playingAudio && <ScrollToTopFab />}
      {showBottomNav && <MobileBottomNav page={page} go={go} isLoggedIn={!!authState?.user} />}
      {playingAudio && (
        <div
          className="floating-audio-player"
          style={{
            position: "fixed",
            bottom: showBottomNav ? 70 : 18,
            left: "50%",
            transform: "translateX(-50%)",
            zIndex: 9999,
            width: "min(680px, calc(100vw - 24px))",
            background: "color-mix(in srgb, var(--card) 94%, transparent)",
            backdropFilter: "blur(18px)",
            WebkitBackdropFilter: "blur(18px)",
            border: "0.5px solid var(--br)",
            borderRadius: 18,
            boxShadow: "0 16px 42px rgba(0, 0, 0, 0.16)",
            padding: "10px 16px 11px",
            display: "flex",
            flexDirection: "column",
            gap: 8,
            fontFamily: "'Prompt', sans-serif",
            boxSizing: "border-box",
          }}
        >
          {/* Top Row: YouTube / Spotify Interactive Timeline Scrub Bar */}
          <AudioScrubBar
            currentTime={currentTime}
            duration={duration}
            onSeek={seek}
            compact
          />

          {/* Bottom Row: 3-Zone International Media Dock */}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
            {/* Left: Track & Qari */}
            <div style={{ display: "flex", alignItems: "center", gap: 9, minWidth: 0, flex: "1 1 180px" }}>
              <div
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 10,
                  background: "var(--teal-bg)",
                  color: "var(--teal)",
                  display: "grid",
                  placeItems: "center",
                  fontSize: 16,
                  flexShrink: 0,
                }}
              >
                <i className="ti ti-wave-sine" />
              </div>
              <div style={{ minWidth: 0 }}>
                <strong
                  style={{
                    fontSize: 12.5,
                    fontWeight: 600,
                    color: "var(--text)",
                    whiteSpace: "nowrap",
                    display: "block",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    maxWidth: 190,
                  }}
                >
                  {playingAudio.suraName} [{playingAudio.sura}:{playingAudio.aya}]
                </strong>
                <AppSelect
                  value={reciterId}
                  onChange={setReciter}
                  ariaLabel="เลือกกอรีอัลกุรอาน"
                  size="sm"
                  variant="ghost"
                  preferUp
                  maxWidth={195}
                  minMenuWidth={270}
                  options={reciters.map((r) => ({
                    value: r.id,
                    label: r.nameTh,
                    sublabel: [r.countryTh, r.styleTh, r.name].filter(Boolean).join(" · "),
                  }))}
                />
              </div>
            </div>

            {/* Center: Core Transport Controls */}
            <div style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              <button
                type="button"
                onClick={prevTrack}
                title="อายะฮ์ก่อนหน้า"
                aria-label="อายะฮ์ก่อนหน้า"
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: "50%",
                  border: "none",
                  background: "transparent",
                  color: "var(--t2)",
                  display: "grid",
                  placeItems: "center",
                  cursor: "pointer",
                }}
              >
                <i className="ti ti-player-skip-back-filled" style={{ fontSize: 15 }} />
              </button>

              <button
                type="button"
                onClick={audioState === "playing" ? pause : resume}
                title={audioState === "playing" ? "หยุดชั่วคราว" : "เล่นต่อ"}
                aria-label={audioState === "playing" ? "หยุดชั่วคราว" : "เล่นต่อ"}
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: "50%",
                  border: "none",
                  background: "var(--teal)",
                  color: "#fff",
                  display: "grid",
                  placeItems: "center",
                  cursor: "pointer",
                  boxShadow: "0 4px 12px rgba(15, 110, 86, 0.28)",
                }}
              >
                <i
                  className={`ti ${
                    audioState === "playing" ? "ti-player-pause-filled" : "ti-player-play-filled"
                  }`}
                  style={{ fontSize: 16 }}
                />
              </button>

              <button
                type="button"
                onClick={nextTrack}
                title="อายะฮ์ถัดไป"
                aria-label="อายะฮ์ถัดไป"
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: "50%",
                  border: "none",
                  background: "transparent",
                  color: "var(--t2)",
                  display: "grid",
                  placeItems: "center",
                  cursor: "pointer",
                }}
              >
                <i className="ti ti-player-skip-forward-filled" style={{ fontSize: 15 }} />
              </button>
            </div>

            {/* Right: Speed, Repeat, Mute, Ambient, Close */}
            <div className="fap-utils" style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
              <button
                type="button"
                onClick={() => {
                  const rates = [0.85, 1, 1.15, 1.25, 1.5]
                  const idx = rates.indexOf(playbackRate)
                  setPlaybackRate(rates[(idx + 1) % rates.length])
                }}
                title="ปรับความเร็วเสียง"
                style={{
                  height: 28,
                  padding: "0 8px",
                  borderRadius: 999,
                  border: "0.5px solid var(--br)",
                  background: "var(--bg2)",
                  color: "var(--t2)",
                  fontSize: 11,
                  fontWeight: 600,
                  cursor: "pointer",
                  fontFamily: "inherit",
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                {playbackRate}x
              </button>

              <button
                type="button"
                onClick={() => setAutoplayNext(!autoplayNext)}
                title={autoplayNext ? "เล่นต่อเนื่อง: เปิด" : "เล่นต่อเนื่อง: ปิด"}
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: "50%",
                  border: "none",
                  background: autoplayNext ? "var(--teal-bg)" : "transparent",
                  color: autoplayNext ? "var(--teal)" : "var(--t3)",
                  display: "grid",
                  placeItems: "center",
                  cursor: "pointer",
                }}
              >
                <i className="ti ti-repeat" style={{ fontSize: 15 }} />
              </button>

              <button
                type="button"
                onClick={toggleMute}
                title={muted ? "เปิดเสียง" : "ปิดเสียง"}
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: "50%",
                  border: "none",
                  background: "transparent",
                  color: muted ? "var(--red)" : "var(--t2)",
                  display: "grid",
                  placeItems: "center",
                  cursor: "pointer",
                }}
              >
                <i className={`ti ${muted ? "ti-volume-off" : "ti-volume"}`} style={{ fontSize: 15 }} />
              </button>

              <button
                type="button"
                className="fap-ambient-btn"
                onClick={() => setAmbientOpen(true)}
                title="โหมดบรรยากาศ (วิดีโอธรรมชาติ)"
                style={{
                  height: 30,
                  padding: "0 10px",
                  borderRadius: 999,
                  border: "0.5px solid var(--br)",
                  background: "var(--bg2)",
                  color: "var(--teal)",
                  fontSize: 11.5,
                  fontWeight: 500,
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 4,
                  cursor: "pointer",
                  fontFamily: "inherit",
                  whiteSpace: "nowrap",
                }}
              >
                <i className="ti ti-movie" style={{ fontSize: 14 }} />
                <span>บรรยากาศ</span>
              </button>

              <button
                type="button"
                className="fap-close-btn"
                onClick={stop}
                title="ปิดเครื่องเล่น"
                aria-label="ปิดเครื่องเล่น"
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: "50%",
                  border: "none",
                  background: "transparent",
                  color: "var(--t3)",
                  display: "grid",
                  placeItems: "center",
                  cursor: "pointer",
                }}
              >
                <i className="ti ti-x" style={{ fontSize: 16 }} />
              </button>
            </div>
          </div>
        </div>
      )}
      <QuranAmbientPlayer open={ambientOpen} onClose={() => setAmbientOpen(false)} />
      <PWAInstallBanner />
      <ApkUpdateBanner />
      <AppInstallSheet />
    </div>
  )
}

class PageErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false, error: null, recovering: false }
  }

  static getDerivedStateFromError(error) {
    // If this looks like an old-bundle mismatch, self-heal (clear caches +
    // hard reload once) instead of stranding the user on an error card.
    const recovering = attemptStaleBundleRecovery(error)
    return { hasError: true, error, recovering }
  }

  componentDidUpdate(prevProps) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false, error: null, recovering: false })
    }
  }

  componentDidCatch(error, info) {
    console.error("Page render failed", error, info)
  }

  render() {
    if (!this.state.hasError) return this.props.children

    if (this.state.recovering) {
      return (
        <div className="card" style={{ maxWidth: 420, margin: "44px auto", padding: 24, textAlign: "center" }}>
          <i className="ti ti-loader-2 spin" style={{ fontSize: 28, color: "var(--teal)" }}></i>
          <p style={{ marginTop: 10 }}>กำลังอัปเดตเป็นเวอร์ชันล่าสุด กรุณารอสักครู่...</p>
        </div>
      )
    }

    return (
      <div className="card" style={{ maxWidth: 520, margin: "44px auto", padding: 24, textAlign: "center" }}>
        <i className="ti ti-alert-triangle" style={{ fontSize: 28, color: "var(--red)", marginBottom: 10 }}></i>
        <h2 style={{ fontSize: 18, marginBottom: 8 }}>เปิดหน้านี้ไม่สำเร็จ</h2>
        <p style={{ marginBottom: 16 }}>
          ระบบเจอข้อผิดพลาดระหว่างแสดงผลหน้า ลองโหลดใหม่ หรือกลับหน้าแรกเพื่อใช้งานต่อได้เลย
        </p>
        {import.meta.env.DEV && this.state.error && (
          <div style={{ textAlign: "left", background: "var(--bg3)", padding: 12, borderRadius: 8, marginBottom: 16, fontSize: 12, overflowX: "auto" }}>
            <strong style={{ color: "var(--red)" }}>{this.state.error.toString()}</strong>
            <pre style={{ margin: "8px 0 0", color: "var(--t2)", whiteSpace: "pre-wrap", wordBreak: "break-all" }}>
              {this.state.error.stack}
            </pre>
          </div>
        )}
        <div style={{ display: "flex", justifyContent: "center", gap: 10, flexWrap: "wrap" }}>
          <button className="btn btn-teal" onClick={() => window.location.reload()}>
            <i className="ti ti-refresh" style={{ marginRight: 6 }}></i>โหลดใหม่
          </button>
          <button className="btn btn-outline" onClick={() => this.props.go("home")}>
            <i className="ti ti-home" style={{ marginRight: 6 }}></i>กลับหน้าแรก
          </button>
        </div>
      </div>
    )
  }
}

function RequireLogin({ authState, children }) {
  const location = useLocation()
  if (authState.loading) return <LoadingState />
  if (!authState.user) {
    const fullPath = location.pathname + location.search
    return <Navigate to="/auth" replace state={{ from: fullPath }} />
  }
  return children
}

function RequireOwner({ authState, children }) {
  const location = useLocation()
  const navigate = useNavigate()
  if (authState.loading) return <LoadingState />
  if (!authState.user) {
    const fullPath = location.pathname + location.search
    return <Navigate to="/auth" replace state={{ from: fullPath }} />
  }
  if (authState.profile?.role !== "owner") {
    return (
      <div className="card" style={{ maxWidth: 520, margin: "44px auto", padding: 24, textAlign: "center" }}>
        <i className="ti ti-lock" style={{ fontSize: 28, color: "var(--red)", marginBottom: 10 }}></i>
        <h2 style={{ fontSize: 18, marginBottom: 8 }}>พื้นที่นี้สงวนสิทธิ์เฉพาะผู้ได้รับอนุญาต</h2>
        <p style={{ marginBottom: 16 }}>
          บัญชีของคุณไม่มีสิทธิ์เข้าถึงส่วนนี้ มีเพียงเจ้าของระบบเท่านั้นที่เข้าถึงได้
        </p>
        <button className="btn btn-teal" onClick={() => navigate("/")}>
          กลับหน้าหลัก
        </button>
      </div>
    )
  }
  return children
}

function RequireStaff({ authState, children }) {
  const location = useLocation()
  if (authState.loading) return <LoadingState />
  if (!authState.user) {
    const fullPath = location.pathname + location.search
    return <Navigate to="/auth" replace state={{ from: fullPath }} />
  }
  if (!authState.isStaff) return <UnauthorizedState />
  return children
}

function ScrollToTopFab() {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const onScroll = () => {
      setVisible(window.scrollY > 360)
    }
    window.addEventListener("scroll", onScroll, { passive: true })
    onScroll()
    return () => window.removeEventListener("scroll", onScroll)
  }, [])

  return (
    <button
      type="button"
      className={`scroll-top-fab ${visible ? "visible" : ""}`}
      onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
      aria-label="กลับขึ้นด้านบน"
      title="กลับขึ้นด้านบน"
      tabIndex={visible ? 0 : -1}
    >
      <i className="ti ti-arrow-up" style={{ fontSize: 18 }} />
    </button>
  )
}

function LoadingState({ message = "กำลังตรวจสอบสถานะผู้ใช้..." }) {
  return (
    <div className="card" style={{ maxWidth: 420, margin: "44px auto", padding: 24, textAlign: "center" }}>
      <i className="ti ti-loader-2 spin" style={{ fontSize: 28, color: "var(--teal)" }}></i>
      <p style={{ marginTop: 10 }}>{message}</p>
    </div>
  )
}

function UnauthorizedState() {
  const navigate = useNavigate()
  return (
    <div className="card" style={{ maxWidth: 520, margin: "44px auto", padding: 24, textAlign: "center" }}>
      <i className="ti ti-shield-lock" style={{ fontSize: 28, color: "var(--teal)", marginBottom: 10 }}></i>
      <h2 style={{ fontSize: 18, marginBottom: 8 }}>หน้านี้สำหรับเจ้าหน้าที่เท่านั้น</h2>
      <p style={{ marginBottom: 16 }}>
        บัญชีของคุณยังไม่มีสิทธิ์เข้าถึงส่วนนี้ หากต้องการใช้งานพื้นที่ staff หรือ admin ให้ใช้บัญชีที่กำหนดสิทธิ์ไว้ก่อน
      </p>
      <div style={{ display: "flex", justifyContent: "center", gap: 10, flexWrap: "wrap" }}>
        <button className="btn btn-teal" onClick={() => navigate("/")}>
          <i className="ti ti-home" style={{ marginRight: 6 }}></i>กลับหน้าหลัก
        </button>
        <button className="btn btn-outline" onClick={() => navigate("/member?view=overview")}>
          <i className="ti ti-layout-dashboard" style={{ marginRight: 6 }}></i>ไปแดชบอร์ดสมาชิก
        </button>
      </div>
    </div>
  )
}
