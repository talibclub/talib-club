import { useEffect, useState } from "react"
import toast from "react-hot-toast"
import { confirmAction } from "../utils/feedback.jsx"
import { invalidateContentCache } from "../lib/contentStore.js"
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
  { id: "openhouse", label: "นิทรรศการ (Open House)", icon: "ti-map" },
  { id: "taxonomy", label: "หมวด/ตัวเลือก", icon: "ti-tags" },
  { id: "tracking", label: "Tracking", icon: "ti-package" },
  { id: "site", label: "ตั้งค่าเว็บ", icon: "ti-settings" },
]

export default function Admin({ go, authState, initialTab = "dashboard" }) {
  const [tab, setTab] = useState(initialTab || "dashboard")
  const currentUser = authState?.profile?.displayName || authState?.user?.displayName || ""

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
      <div className="admin-header">
        <div className="admin-header-info">
          <span className="badge badge-teal" style={{ marginBottom: 10, display: "inline-block", padding: "4px 10px", fontSize: 12 }}>Staff only</span>
          <div className="admin-header-title">
            <i className="ti ti-shield-check" style={{ color: "var(--teal)", padding: 8, background: "var(--teal-bg)", borderRadius: 12 }}></i>
            Admin Panel
          </div>
          <p className="admin-header-desc">จัดการเนื้อหาและข้อมูลหลักของ Talib Club</p>
        </div>
        <div className="admin-header-actions">
          <button className="btn btn-outline" onClick={handleClearCache} style={{ display: "inline-flex", alignItems: "center", gap: 6, height: 36, padding: "0 14px", borderRadius: 999 }} title="ล้างแคชเพื่อดึงข้อมูลใหม่ล่าสุด">
            <i className="ti ti-refresh"></i> ล้างแคช
          </button>
          <button className="btn btn-outline" onClick={() => go("staff")} style={{ display: "inline-flex", alignItems: "center", gap: 6, height: 36, padding: "0 14px", borderRadius: 999 }}>
            <i className="ti ti-arrow-left"></i> Staff
          </button>
          <button
            className="btn btn-outline"
            onClick={async () => {
              const ok = await confirmAction({
                title: "ออกจากระบบ?",
                message: "คุณต้องการออกจากระบบบัญชีผู้ดูแลระบบใช่หรือไม่?",
                confirmText: "ออกจากระบบ",
                danger: true,
              })
              if (!ok) return
              await authState?.logout?.()
              invalidateContentCache()
              toast.success("ออกจากระบบแล้ว")
              go("home")
            }}
            style={{ display: "inline-flex", alignItems: "center", gap: 6, height: 36, padding: "0 14px", borderRadius: 999, color: "var(--red)", borderColor: "var(--red2)" }}
          >
            <i className="ti ti-logout"></i> ออกจากระบบ
          </button>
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
