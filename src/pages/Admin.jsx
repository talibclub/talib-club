import { useEffect, useState } from "react"
import SEOHead from "../components/SEOHead.jsx"
import AdminArticles from "./admin/AdminArticles.jsx"
import AdminLibrary from "./admin/AdminLibrary.jsx"
import AdminMedia from "./admin/AdminMedia.jsx"
import AdminScholars from "./admin/AdminScholars.jsx"
import AdminTracking from "./admin/AdminTracking.jsx"
import AdminSite from "./admin/AdminSite.jsx"
import AdminTaxonomy from "./admin/AdminTaxonomy.jsx"
import AdminOpenHouse from "./admin/AdminOpenHouse.jsx"
import AdminBookCampaigns from "./admin/AdminBookCampaigns.jsx"
import AdminDashboard from "./admin/AdminDashboard.jsx"
import AdminFeedback from "./admin/AdminFeedback.jsx"

const TABS = [
  { id: "dashboard", label: "ภาพรวม", icon: "ti-chart-bar" },
  { id: "feedback", label: "ข้อเสนอแนะ", icon: "ti-message-plus" },
  { id: "articles", label: "บทความ", icon: "ti-file-text" },
  { id: "library", label: "หนังสือ/PDF", icon: "ti-books" },
  { id: "media", label: "มีเดีย", icon: "ti-player-play" },
  { id: "scholars", label: "อุลามาอฺ", icon: "ti-users" },
  { id: "book_campaigns", label: "แจกหนังสือ", icon: "ti-book" },
  { id: "openhouse", label: "นิทรรศการ", icon: "ti-map" },
  { id: "taxonomy", label: "หมวด/ตัวเลือก", icon: "ti-tags" },
  { id: "tracking", label: "Tracking", icon: "ti-package" },
  { id: "site", label: "ตั้งค่าเว็บ", icon: "ti-settings" },
]

export default function Admin({ go, authState, initialTab = "dashboard" }) {
  const [tab, setTab] = useState(initialTab || "dashboard")
  const currentUser = authState?.profile?.displayName || authState?.user?.displayName || ""
  const roleLabel = authState?.profile?.role
    ? authState.profile.role.charAt(0).toUpperCase() + authState.profile.role.slice(1)
    : "Staff"

  const handleClearCache = () => {
    Object.keys(localStorage).forEach(key => {
      if (key.startsWith("talib_cache_")) {
        localStorage.removeItem(key)
      }
    })
    window.location.reload()
  }

  useEffect(() => {
    if (initialTab && TABS.some(item => item.id === initialTab)) setTab(initialTab)
  }, [initialTab])

  return (
    <div className="admin-page-shell">
      <SEOHead title="Admin Panel | Talib Club" description="ศูนย์จัดการเนื้อหาและสถิติระบบ Talib Club" noIndex />
      <div className="admin-header workspace-hero-bar" style={{ flexDirection: "column", alignItems: "stretch", gap: 14 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            style={{ borderRadius: 999, padding: "6px 14px", height: 34, display: "inline-flex", alignItems: "center", gap: 6 }}
            onClick={() => go("staff", null, { back: true })}
          >
            <i className="ti ti-arrow-left"></i>
            <span>กลับพื้นที่สตาฟ</span>
          </button>

          <button
            type="button"
            className="btn btn-outline btn-sm"
            style={{ borderRadius: 999, padding: "6px 14px", height: 34, display: "inline-flex", alignItems: "center", gap: 6 }}
            onClick={handleClearCache}
            title="ล้างแคชเพื่อดึงข้อมูลใหม่ล่าสุด"
          >
            <i className="ti ti-refresh"></i>
            <span>ล้างแคช</span>
          </button>
        </div>

        <div className="admin-header-info">
          <div style={{ display: "inline-flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
            <span className="badge badge-teal" style={{ padding: "3px 10px", fontSize: 11.5 }}>{roleLabel}</span>
            {currentUser && (
              <span style={{ fontSize: 12, color: "var(--t3)" }}>{currentUser}</span>
            )}
          </div>
          <div className="admin-header-title">
            <span className="workspace-hero-icon">
              <i className="ti ti-shield-check"></i>
            </span>
            <span>Admin Panel</span>
          </div>
          <p className="admin-header-desc">ศูนย์จัดการเนื้อหา สถิติการใช้งาน และตั้งค่าระบบของ Talib Club</p>
        </div>
      </div>

      <div className="admin-mobile-tabs" role="tablist" aria-label="เมนูผู้ดูแลระบบ">
        {TABS.map(t => {
          const isActive = tab === t.id
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => go("admin", { tab: t.id }, { replace: true, noScroll: true })}
              className={`admin-mobile-pill ${isActive ? "active" : ""}`}
            >
              <i className={`ti ${t.icon}`} style={{ fontSize: 15 }}></i>
              <span>{t.label}</span>
            </button>
          )
        })}
      </div>

      <div className="admin-layout-wrapper">
        <aside className="admin-sidebar">
          <div className="admin-sidebar-card">
            <div className="admin-sidebar-heading">
              เมนูผู้ดูแลระบบ
            </div>
            {TABS.map(t => {
              const isActive = tab === t.id
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => go("admin", { tab: t.id }, { replace: true, noScroll: true })}
                  className={`admin-side-btn ${isActive ? "active" : ""}`}
                >
                  <i className={`ti ${t.icon}`} style={{
                    fontSize: 16,
                    color: isActive ? "var(--teal)" : "var(--t3)",
                    transition: "color 0.2s ease"
                  }}></i>
                  <span>{t.label}</span>
                </button>
              )
            })}
          </div>
        </aside>

        <div className="admin-content-area" style={{ flex: 1, minWidth: 0 }}>
          {tab === "dashboard" && <AdminDashboard onNavigateTab={(nextTab) => go("admin", { tab: nextTab }, { replace: true, noScroll: true })} />}
          {tab === "feedback" && <AdminFeedback />}
          {tab === "articles" && <AdminArticles />}
          {tab === "library" && <AdminLibrary go={go} currentUser={currentUser} />}
          {tab === "media" && <AdminMedia go={go} currentUser={currentUser} />}
          {tab === "scholars" && <AdminScholars go={go} currentUser={currentUser} />}
          {tab === "openhouse" && <AdminOpenHouse go={go} />}
          {tab === "taxonomy" && <AdminTaxonomy />}
          {tab === "tracking" && <AdminTracking />}
          {tab === "book_campaigns" && <AdminBookCampaigns />}
          {tab === "site" && <AdminSite />}
        </div>
      </div>
    </div>
  )
}
