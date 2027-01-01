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

  // 2. Global Staggered Entrance + Scroll-Triggered Spring Reveal on EVERY page
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.IntersectionObserver === "undefined") return
    const prefersReduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches
    if (prefersReduced) return

    const observed = new WeakSet()

    const io = new window.IntersectionObserver(
      (entries) => {
        let batchIdx = 0
        for (const entry of entries) {
          if (!entry.isIntersecting) continue
          const target = entry.target
          target.style.setProperty("--tc-reveal-delay", `${Math.min(batchIdx * 55, 240)}ms`)
          target.classList.add("tc-revealed")
          target.classList.remove("tc-reveal-pending")
          io.unobserve(target)
          batchIdx += 1
        }
      },
      { threshold: 0.05, rootMargin: "0px 0px -20px 0px" }
    )

    let scanScheduled = false
    let cooldownTimer = 0
    let pendingCount = 0

    const scan = () => {
      scanScheduled = false
      const vh = window.innerHeight || 800
      const nodes = document.querySelectorAll(REVEAL_SELECTOR)
      const isVtRoute = Boolean(
        document.documentElement.dataset.navDir ||
        document.querySelector(".tc-route-view.nav-vt")
      )
      let aboveFoldIdx = 0
      nodes.forEach((node) => {
        if (observed.has(node)) return
        // Skip modals, popovers, or huge table containers
        if (node.closest(".modal-content, .modal-overlay, .yts-modal, .adhkar-popover-panel, nav")) return
        if (node.classList.contains("translation-table")) return
        observed.add(node)

        const rect = node.getBoundingClientRect()
        if (rect.top > vh * 0.94) {
          node.classList.add("tc-reveal-pending")
          io.observe(node)
          pendingCount += 1
        } else if (!isVtRoute && rect.height < vh * 1.2) {
          // Above-the-fold cards cascade in cleanly on initial load/non-VT routes
          node.style.setProperty("--tc-enter-delay", `${Math.min(aboveFoldIdx * 55, 320)}ms`)
          node.classList.add("tc-enter-cascade")
          aboveFoldIdx += 1
        }
      })
    }

    const scheduleScan = () => {
      if (scanScheduled) return
      scanScheduled = true
      cooldownTimer = window.setTimeout(() => {
        window.requestAnimationFrame(scan)
      }, 140)
    }

    const t1 = window.setTimeout(scan, 40)
    const mo = new window.MutationObserver((mutations) => {
      // Ignore pure text/attribute churn; only re-scan when element nodes are actually added
      for (let i = 0; i < mutations.length; i++) {
        if (mutations[i].addedNodes && mutations[i].addedNodes.length > 0) {
          scheduleScan()
          return
        }
      }
    })
    mo.observe(document.body, { childList: true, subtree: true })

    // Safety net: only runs work when elements are actually pending reveal
    const safetyTimer = window.setInterval(() => {
      if (pendingCount <= 0) return
      const pending = document.querySelectorAll(".tc-reveal-pending")
      pendingCount = pending.length
      if (pendingCount === 0) return
      const vh = window.innerHeight || 800
      pending.forEach((node) => {
        const rect = node.getBoundingClientRect()
        if (rect.top < vh * 1.08) {
          node.classList.add("tc-revealed")
          node.classList.remove("tc-reveal-pending")
          io.unobserve(node)
          pendingCount = Math.max(0, pendingCount - 1)
        }
      })
    }, 900)

    return () => {
      window.clearTimeout(t1)
      window.clearTimeout(cooldownTimer)
      window.clearInterval(safetyTimer)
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
