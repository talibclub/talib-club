import { useEffect, useRef } from "react"

const REVEAL_SELECTOR = [
  ".home-section",
  ".home-featured-card",
  ".home-stat-card",
  ".home-feature-tile",
  ".reading-shortcuts-card",
  ".article-card",
  ".book-card",
  ".media-card",
  ".scholar-card",
  ".tc-motion-card",
  ".dua-ed-card",
  ".yts-video-card",
  ".yts-starter-card",
  ".surah-card",
  ".donate-hero-card",
  ".donate-info-grid > section",
  ".st-row",
  "main .card",
].join(", ")

const HEAVY_ROUTES = ["/reader", "/admin"]

export default function ScrollMotionEnhancer({ routeKey }) {
  const barRef = useRef(null)

  // 1. 60fps Top Emerald-Gold Scroll Progress Bar
  useEffect(() => {
    let rafId = 0
    const updateBar = () => {
      rafId = 0
      const el = barRef.current
      if (!el) return
      const doc = document.documentElement
      const maxScroll = Math.max(0, doc.scrollHeight - window.innerHeight)
      const progress = maxScroll > 20 ? Math.min(1, Math.max(0, window.scrollY / maxScroll)) : 0
      el.style.transform = `scaleX(${progress})`
      el.style.opacity = progress > 0.01 ? "1" : "0"
    }
    const onScroll = () => {
      if (!rafId) rafId = window.requestAnimationFrame(updateBar)
    }
    updateBar()
    window.addEventListener("scroll", onScroll, { passive: true })
    window.addEventListener("resize", onScroll, { passive: true })
    return () => {
      window.removeEventListener("scroll", onScroll)
      window.removeEventListener("resize", onScroll)
      if (rafId) window.cancelAnimationFrame(rafId)
    }
  }, [routeKey])

  // 2. Throttled Staggered Entrance + Scroll-Triggered Reveal (disabled on heavy canvas/editor routes)
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.IntersectionObserver === "undefined") return
    const prefersReduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches
    if (prefersReduced) return
    if (HEAVY_ROUTES.some((prefix) => String(routeKey || "").startsWith(prefix))) return

    const observed = new WeakSet()
    let pendingCount = 0
    let safetyTimer = null
    let scanTimer = null
    let scanRaf = 0

    const stopSafetyTimerIfIdle = () => {
      if (pendingCount <= 0 && safetyTimer !== null) {
        window.clearInterval(safetyTimer)
        safetyTimer = null
      }
    }

    const revealNode = (target, delayMs = 0) => {
      target.style.setProperty("--tc-reveal-delay", `${delayMs}ms`)
      target.classList.add("tc-revealed")
      if (target.classList.contains("tc-reveal-pending")) {
        target.classList.remove("tc-reveal-pending")
        pendingCount = Math.max(0, pendingCount - 1)
      }
      stopSafetyTimerIfIdle()
    }

    const io = new window.IntersectionObserver(
      (entries) => {
        let batchIdx = 0
        for (const entry of entries) {
          if (!entry.isIntersecting) continue
          revealNode(entry.target, Math.min(batchIdx * 55, 240))
          io.unobserve(entry.target)
          batchIdx += 1
        }
      },
      { threshold: 0.05, rootMargin: "0px 0px -20px 0px" }
    )

    const ensureSafetyTimer = () => {
      if (safetyTimer !== null || pendingCount <= 0) return
      safetyTimer = window.setInterval(() => {
        const vh = window.innerHeight || 800
        const pendingNodes = document.querySelectorAll(".tc-reveal-pending")
        if (pendingNodes.length === 0) {
          pendingCount = 0
          stopSafetyTimerIfIdle()
          return
        }
        pendingNodes.forEach((node) => {
          const rect = node.getBoundingClientRect()
          if (rect.top < vh * 1.08) {
            revealNode(node, 0)
            io.unobserve(node)
          }
        })
      }, 750)
    }

    const runScan = () => {
      scanRaf = 0
      const root = document.querySelector("main") || document.body
      const vh = window.innerHeight || 800
      const nodes = root.querySelectorAll(REVEAL_SELECTOR)
      let aboveFoldIdx = 0
      nodes.forEach((node) => {
        if (observed.has(node)) return
        if (node.closest(".modal-content, .modal-overlay, .yts-modal, .adhkar-popover-panel, nav")) return
        if (node.classList.contains("translation-table")) return
        observed.add(node)

        const rect = node.getBoundingClientRect()
        if (rect.top > vh * 0.94) {
          node.classList.add("tc-reveal-pending")
          pendingCount += 1
          io.observe(node)
        } else if (rect.height < vh * 1.2) {
          node.style.setProperty("--tc-enter-delay", `${Math.min(aboveFoldIdx * 55, 320)}ms`)
          node.classList.add("tc-enter-cascade")
          aboveFoldIdx += 1
        }
      })
      ensureSafetyTimer()
    }

    // Debounce + rAF throttle so rapid DOM updates (typing, audio timer, Quran highlight) never cause layout thrash
    const scheduleScan = () => {
      if (scanTimer !== null) return
      scanTimer = window.setTimeout(() => {
        scanTimer = null
        if (!scanRaf) scanRaf = window.requestAnimationFrame(runScan)
      }, 120)
    }

    const t1 = window.setTimeout(runScan, 50)
    const targetRoot = document.querySelector("main") || document.body
    const mo = new window.MutationObserver(scheduleScan)
    mo.observe(targetRoot, { childList: true, subtree: true })

    return () => {
      window.clearTimeout(t1)
      if (scanTimer !== null) window.clearTimeout(scanTimer)
      if (scanRaf) window.cancelAnimationFrame(scanRaf)
      if (safetyTimer !== null) window.clearInterval(safetyTimer)
      mo.disconnect()
      io.disconnect()
    }
  }, [routeKey])

  return (
    <div className="tc-scroll-progress-track" aria-hidden="true">
      <div ref={barRef} className="tc-scroll-progress-bar" />
    </div>
  )
}
