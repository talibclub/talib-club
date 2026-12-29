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

  // 2. Global Scroll-Triggered Spring Reveal for below-the-fold cards & sections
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
          target.style.setProperty("--tc-reveal-delay", `${Math.min(batchIdx * 55, 220)}ms`)
          target.classList.add("tc-revealed")
          target.classList.remove("tc-reveal-pending")
          io.unobserve(target)
          batchIdx += 1
        }
      },
      { threshold: 0.06, rootMargin: "0px 0px -24px 0px" }
    )

    const scan = () => {
      const vh = window.innerHeight || 800
      const nodes = document.querySelectorAll(REVEAL_SELECTOR)
      nodes.forEach((node) => {
        if (observed.has(node)) return
        observed.add(node)
        const rect = node.getBoundingClientRect()
        // Only hide elements that are genuinely below the current fold
        if (rect.top > vh * 0.94) {
          node.classList.add("tc-reveal-pending")
          io.observe(node)
        }
      })
    }

    const t1 = window.setTimeout(scan, 60)
    const mo = new window.MutationObserver(() => scan())
    mo.observe(document.body, { childList: true, subtree: true })

    // Safety net: never leave any element hidden if observer didn't fire
    const safetyTimer = window.setInterval(() => {
      const vh = window.innerHeight || 800
      document.querySelectorAll(".tc-reveal-pending").forEach((node) => {
        const rect = node.getBoundingClientRect()
        if (rect.top < vh * 1.05) {
          node.classList.add("tc-revealed")
          node.classList.remove("tc-reveal-pending")
          io.unobserve(node)
        }
      })
    }, 800)

    return () => {
      window.clearTimeout(t1)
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
