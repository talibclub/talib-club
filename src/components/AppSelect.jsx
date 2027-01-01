import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"

/**
 * Modern minimalist popover dropdown replacing native browser <select>.
 * Renders its menu in a portal so it is never clipped by overflow:hidden cards
 * or floating bottom bars, and auto-flips upward when near the viewport bottom.
 */
export default function AppSelect({
  value,
  options = [],
  onChange,
  ariaLabel,
  title,
  icon,
  placeholder = "เลือก...",
  size = "md", // "sm" | "md"
  variant = "surface", // "surface" | "ghost" | "glass"
  align = "left", // "left" | "right"
  preferUp = false,
  fullWidth = false,
  disabled = false,
  radius = 999,
  maxWidth,
  minMenuWidth = 180,
  className = "",
  style,
}) {
  const [open, setOpen] = useState(false)
  const [menuPos, setMenuPos] = useState(null)
  const triggerRef = useRef(null)
  const menuRef = useRef(null)

  const selected = options.find((o) => String(o.value) === String(value ?? "")) || null

  const computePosition = () => {
    const el = triggerRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const viewportH = window.innerHeight
    const viewportW = window.innerWidth
    const spaceBelow = viewportH - rect.bottom
    const spaceAbove = rect.top
    const estMenuH = Math.min(280, options.length * 40 + 16)
    const openUp = preferUp ? spaceAbove > 140 : spaceBelow < estMenuH && spaceAbove > spaceBelow
    const width = Math.min(viewportW - 24, Math.max(rect.width, minMenuWidth))

    let left = align === "right" ? rect.right - width : rect.left
    if (left + width > viewportW - 12) left = viewportW - width - 12
    if (left < 12) left = 12

    setMenuPos({
      left,
      width,
      top: openUp ? undefined : rect.bottom + 6,
      bottom: openUp ? viewportH - rect.top + 6 : undefined,
      maxHeight: Math.max(140, Math.min(280, (openUp ? spaceAbove : spaceBelow) - 18)),
    })
  }

  useLayoutEffect(() => {
    if (!open) return
    computePosition()
  }, [open, options.length])

  useEffect(() => {
    if (!open) return
    const onOutside = (e) => {
      if (triggerRef.current?.contains(e.target) || menuRef.current?.contains(e.target)) return
      setOpen(false)
    }
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false)
    }
    const onReposition = () => computePosition()
    document.addEventListener("mousedown", onOutside)
    document.addEventListener("keydown", onKey)
    window.addEventListener("resize", onReposition)
    window.addEventListener("scroll", onReposition, true)
    return () => {
      document.removeEventListener("mousedown", onOutside)
      document.removeEventListener("keydown", onKey)
      window.removeEventListener("resize", onReposition)
      window.removeEventListener("scroll", onReposition, true)
    }
  }, [open])

  const isGlass = variant === "glass"
  const isGhost = variant === "ghost"
  const height = size === "sm" ? 32 : 38

  const triggerStyle = {
    height,
    padding: size === "sm" ? "0 10px" : "0 12px",
    borderRadius: radius,
    border: isGlass
      ? "1px solid rgba(255,255,255,0.18)"
      : isGhost
        ? "1px solid transparent"
        : open
          ? "1px solid var(--teal)"
          : "1px solid var(--br)",
    background: isGlass
      ? "rgba(255,255,255,0.10)"
      : isGhost
        ? open
          ? "var(--bg2)"
          : "transparent"
        : open
          ? "var(--card)"
          : "var(--bg2)",
    color: isGlass ? "#f8fafc" : "var(--text)",
    fontFamily: "'Prompt', sans-serif",
    fontSize: size === "sm" ? 12 : 13,
    fontWeight: 500,
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 7,
    cursor: disabled ? "not-allowed" : "pointer",
    opacity: disabled ? 0.55 : 1,
    width: fullWidth ? "100%" : "auto",
    maxWidth: maxWidth || "100%",
    minWidth: 0,
    boxShadow: open && !isGlass ? "0 0 0 3px var(--teal-bg)" : "none",
    transition: "border-color 0.16s ease, background-color 0.16s ease, box-shadow 0.16s ease",
    ...(style || {}),
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        className={className}
        aria-label={ariaLabel}
        title={title}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation()
          if (!disabled) setOpen((v) => !v)
        }}
        style={triggerStyle}
      >
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6, minWidth: 0, flex: 1 }}>
          {icon && (
            <i
              className={`ti ${icon}`}
              style={{ fontSize: size === "sm" ? 13 : 15, opacity: 0.72, flexShrink: 0 }}
            />
          )}
          <span
            style={{
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
              display: "block",
              textAlign: "left",
            }}
          >
            {selected?.label || placeholder}
          </span>
        </span>
        <i
          className="ti ti-chevron-down"
          style={{
            fontSize: size === "sm" ? 13 : 14,
            opacity: 0.7,
            flexShrink: 0,
            transform: open ? "rotate(180deg)" : "rotate(0deg)",
            transition: "transform 0.18s ease",
          }}
        />
      </button>

      {open &&
        menuPos &&
        createPortal(
          <ul
            ref={menuRef}
            role="listbox"
            aria-label={ariaLabel}
            style={{
              position: "fixed",
              left: menuPos.left,
              top: menuPos.top,
              bottom: menuPos.bottom,
              width: menuPos.width,
              maxHeight: menuPos.maxHeight,
              overflowY: "auto",
              zIndex: 100040,
              listStyle: "none",
              margin: 0,
              padding: 6,
              borderRadius: 14,
              background: isGlass ? "rgba(15, 22, 24, 0.92)" : "var(--card)",
              backdropFilter: "blur(18px)",
              WebkitBackdropFilter: "blur(18px)",
              border: isGlass ? "1px solid rgba(255,255,255,0.15)" : "1px solid var(--br)",
              boxShadow: isGlass
                ? "0 18px 44px rgba(0, 0, 0, 0.55)"
                : "0 16px 40px rgba(0, 0, 0, 0.16)",
              fontFamily: "'Prompt', sans-serif",
            }}
          >
            {options.map((opt) => {
              const active = String(opt.value) === String(value)
              return (
                <li key={opt.value} role="option" aria-selected={active}>
                  <button
                    type="button"
                    onClick={() => {
                      onChange?.(opt.value)
                      setOpen(false)
                    }}
                    style={{
                      width: "100%",
                      border: "none",
                      borderRadius: 10,
                      padding: "8px 10px",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 10,
                      cursor: "pointer",
                      textAlign: "left",
                      fontFamily: "inherit",
                      fontSize: 13,
                      fontWeight: active ? 600 : 400,
                      background: active
                        ? isGlass
                          ? "rgba(45, 190, 160, 0.22)"
                          : "var(--teal-bg)"
                        : "transparent",
                      color: active
                        ? isGlass
                          ? "#5eead4"
                          : "var(--teal)"
                        : isGlass
                          ? "#f1f5f9"
                          : "var(--text)",
                      transition: "background-color 0.12s ease",
                    }}
                    onMouseEnter={(e) => {
                      if (!active) {
                        e.currentTarget.style.background = isGlass
                          ? "rgba(255,255,255,0.08)"
                          : "var(--bg2)"
                      }
                    }}
                    onMouseLeave={(e) => {
                      if (!active) e.currentTarget.style.background = "transparent"
                    }}
                  >
                    <span style={{ minWidth: 0, flex: 1 }}>
                      <span
                        style={{
                          display: "block",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {opt.label}
                      </span>
                      {opt.sublabel && (
                        <span
                          style={{
                            display: "block",
                            fontSize: 11,
                            opacity: 0.62,
                            fontWeight: 400,
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {opt.sublabel}
                        </span>
                      )}
                    </span>
                    {active && (
                      <i
                        className="ti ti-check"
                        style={{ fontSize: 15, flexShrink: 0 }}
                      />
                    )}
                  </button>
                </li>
              )
            })}
          </ul>,
          document.body
        )}
    </>
  )
}
