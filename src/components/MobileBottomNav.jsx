import { Link } from "react-router-dom"
import { getPagePath } from "../utils/url.js"
import { isPlainLeftClick } from "../utils/linkNavigation.js"

const HIDDEN_PAGES = new Set(["reader", "admin", "staff-work", "staff-translation", "staff-members"])

function isTabActive(page, tabId) {
  if (page === tabId) return true
  if (tabId === "articles" && page === "article") return true
  if (tabId === "library" && (page === "library-detail" || page === "books" || page === "book-register")) return true
  if (tabId === "member" && (page === "auth" || page === "staff")) return true
  return false
}

export default function MobileBottomNav({ page, go, isLoggedIn }) {
  if (HIDDEN_PAGES.has(page)) return null

  const tabs = [
    { id: "home", label: "หน้าหลัก", icon: "ti-home" },
    { id: "articles", label: "บทความ", icon: "ti-file-text" },
    { id: "library", label: "ห้องสมุด", icon: "ti-books" },
    { id: "quran", label: "อัลกุรอาน", icon: "ti-book-2" },
    {
      id: isLoggedIn ? "member" : "auth",
      matchId: "member",
      label: isLoggedIn ? "บัญชี" : "เข้าสู่ระบบ",
      icon: isLoggedIn ? "ti-user-circle" : "ti-login",
    },
  ]

  return (
    <nav className="mobile-bottom-nav" aria-label="แถบนำทางหลักบนมือถือ">
      {tabs.map(tab => {
        const active = isTabActive(page, tab.matchId || tab.id)
        const targetPath = getPagePath(tab.id)
        return (
          <Link
            key={tab.id}
            to={targetPath}
            className={`mobile-bottom-tab ${active ? "active" : ""}`}
            aria-current={active ? "page" : undefined}
            onClick={(e) => {
              if (!isPlainLeftClick(e)) return
              e.preventDefault()
              go(tab.id, null, { tab: true })
            }}
          >
            <span className="mobile-bottom-icon-wrap">
              <i className={`ti ${tab.icon}`} />
            </span>
            <span className="mobile-bottom-label">{tab.label}</span>
          </Link>
        )
      })}
    </nav>
  )
}
