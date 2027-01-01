import SEOHead from "../components/SEOHead.jsx"

const STAFF_PRIMARY_MODULES = [
  {
    icon: "ti-shield-check",
    title: "จัดการเนื้อหา (Admin Panel)",
    desc: "เพิ่ม/แก้ไขบทความ หนังสือ PDF คลังมีเดีย ทำเนียบอุลามาอฺ และตั้งค่าเว็บ",
    tag: "ศูนย์หลัก",
    action: (go) => go("admin"),
  },
  {
    icon: "ti-package",
    title: "ติดตามพัสดุ (Tracking)",
    desc: "ตรวจสอบรายชื่อผู้รับ อัปเดตสถานะ และจัดการข้อมูลการจัดส่งหนังสือ",
    tag: "จัดส่ง",
    action: (go) => go("tracking", { mode: "admin" }),
  },
  {
    icon: "ti-users",
    title: "ดูแลสมาชิก & สถิติ",
    desc: "จัดการสิทธิ์ผู้ใช้งาน ตรวจสอบประวัติ Streak และความคืบหน้าการอ่านของสมาชิก",
    tag: "สมาชิก",
    action: (go) => go("staff-members"),
  },
]

const STAFF_TOOLS = [
  {
    title: "งานสตาฟ & คิววารสาร",
    desc: "ส่งงาน ตรวจงาน ติดตามกำหนดลง และดูคิววารสารของทีมแบบเรียลไทม์",
    icon: "ti-clipboard-check",
    status: "พร้อมใช้งาน",
    page: "staff-work",
  },
  {
    title: "แอพแปลบทความ",
    desc: "กวาดบทความจาก abuiyaad.com เข้าฐานข้อมูล และติดตามสถานะงานแปลของทีม",
    icon: "ti-language",
    status: "พร้อมสแกน/ติดตาม",
    page: "staff-translation",
  },
]

export default function StaffDashboard({ authState, go }) {
  if (!authState.isStaff) {
    return (
      <div className="card animate-fade-in-up" style={{ maxWidth: 520, margin: "44px auto", padding: 28, textAlign: "center" }}>
        <span className="workspace-hero-icon" style={{ margin: "0 auto 14px", width: 48, height: 48 }}>
          <i className="ti ti-lock" style={{ fontSize: 22 }} />
        </span>
        <h1 style={{ fontSize: 22, margin: 0 }}>พื้นที่นี้สำหรับทีมงานสตาฟ</h1>
        <p style={{ marginTop: 8, fontSize: 13.5, color: "var(--t2)" }}>
          บัญชีของคุณยังเป็นสมาชิกทั่วไป หากต้องการสิทธิ์สตาฟ ให้ผู้ดูแลเพิ่ม role เป็น staff ใน Firestore
        </p>
        <button
          type="button"
          className="btn btn-teal"
          style={{ marginTop: 18, height: 38, padding: "0 22px", borderRadius: 10 }}
          onClick={() => go(authState.user ? "member" : "auth")}
        >
          กลับหน้าสมาชิก
        </button>
      </div>
    )
  }

  const displayName = authState?.profile?.displayName || authState?.user?.displayName || "ทีมงาน"
  const roleLabel = authState?.profile?.role
    ? authState.profile.role.charAt(0).toUpperCase() + authState.profile.role.slice(1)
    : "Staff"

  return (
    <div className="workspace-shell">
      <SEOHead title="Staff Workspace | Talib Club" description="พื้นที่ปฏิบัติงานของทีมงาน Talib Club" noIndex />
      <header className="workspace-hero-bar animate-fade-in-up" style={{ animationDelay: "0ms" }}>
        <div className="admin-header-info">
          <div style={{ display: "inline-flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
            <span className="badge badge-teal" style={{ padding: "3px 10px", fontSize: 11.5 }}>{roleLabel}</span>
            <span style={{ fontSize: 12, color: "var(--t3)" }}>{displayName}</span>
          </div>
          <h1 className="admin-header-title">
            <span className="workspace-hero-icon">
              <i className="ti ti-briefcase" />
            </span>
            <span>Staff Workspace</span>
          </h1>
          <p className="admin-header-desc">ศูนย์จัดการเนื้อหา ตรวจงาน และเครื่องมือปฏิบัติงานของทีม Talib Club</p>
        </div>

        <div className="workspace-action-pair">
          <button
            type="button"
            className="btn btn-outline workspace-action-btn"
            onClick={() => go("member", { view: "overview" })}
          >
            <i className="ti ti-user" />
            <span>มุมมองสมาชิก</span>
          </button>
          <button
            type="button"
            className="btn btn-teal workspace-action-btn"
            onClick={() => go("admin")}
          >
            <i className="ti ti-shield-check" />
            <span>เปิด Admin Panel</span>
          </button>
        </div>
      </header>

      <section className="workspace-section animate-fade-in-up" style={{ animationDelay: "40ms" }}>
        <h2 className="workspace-section-label">ระบบจัดการหลัก</h2>
        <div className="workspace-grid-3">
          {STAFF_PRIMARY_MODULES.map((mod) => (
            <button
              key={mod.title}
              type="button"
              onClick={() => mod.action(go)}
              className="card workspace-tile"
            >
              <div className="workspace-tile-top">
                <span className="workspace-tile-icon">
                  <i className={`ti ${mod.icon}`} />
                </span>
                <span className="workspace-tile-tag">{mod.tag}</span>
              </div>
              <div className="workspace-tile-body">
                <h3>{mod.title}</h3>
                <p>{mod.desc}</p>
              </div>
              <div className="workspace-tile-footer">
                <span>เข้าใช้งาน</span>
                <i className="ti ti-arrow-right" />
              </div>
            </button>
          ))}
        </div>
      </section>

      <section className="workspace-section animate-fade-in-up" style={{ animationDelay: "90ms" }}>
        <h2 className="workspace-section-label">เครื่องมือทำงานของทีม</h2>
        <div className="workspace-grid-2">
          {STAFF_TOOLS.map((tool) => (
            <button
              key={tool.title}
              type="button"
              className="card workspace-tile"
              onClick={() => tool.page && go(tool.page)}
            >
              <div className="workspace-tile-top">
                <span className="workspace-tile-icon">
                  <i className={`ti ${tool.icon}`} />
                </span>
                <span className="badge badge-teal" style={{ fontSize: 11 }}>{tool.status}</span>
              </div>
              <div className="workspace-tile-body">
                <h3>{tool.title}</h3>
                <p>{tool.desc}</p>
              </div>
              <div className="workspace-tile-footer">
                <span>เปิดเครื่องมือ</span>
                <i className="ti ti-arrow-right" />
              </div>
            </button>
          ))}
        </div>
      </section>
    </div>
  )
}
