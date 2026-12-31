import toast from "react-hot-toast"
import { confirmAction } from "../utils/feedback.jsx"
import { invalidateContentCache } from "../lib/contentStore.js"

const STAFF_TOOLS = [
  {
    title: "งานสตาฟ",
    desc: "ส่งงาน ตรวจงาน ติดตามกำหนดลง และดูคิววารสารของทีม",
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
      <div className="card animate-fade-in-up" style={{ maxWidth: 560, margin: "44px auto", padding: 24, textAlign: "center" }}>
        <i className="ti ti-lock" style={{ fontSize: 34, color: "var(--t3)" }}></i>
        <h1 style={{ fontSize: 24, marginTop: 12 }}>พื้นที่นี้สำหรับสตาฟ</h1>
        <p style={{ marginTop: 8 }}>บัญชีของคุณยังเป็นสมาชิกทั่วไป หากต้องการสิทธิ์สตาฟ ให้ผู้ดูแลเพิ่ม role เป็น staff ใน Firestore</p>
        <button className="btn btn-main" style={{ marginTop: 18 }} onClick={() => go(authState.user ? "member" : "auth")}>กลับ</button>
      </div>
    )
  }

  return (
    <div>
      <div className="animate-fade-in-up" style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center", marginBottom: 24, flexWrap: "wrap", animationDelay: "0ms" }}>
        <div>
          <span className="badge badge-teal">Staff</span>
          <h1 style={{ marginTop: 10, fontSize: 28 }}>Staff Workspace</h1>
          <p style={{ marginTop: 6 }}>จัดการเนื้อหา ตรวจงาน และใช้เครื่องมือทำงานของทีม Talib Club</p>
        </div>
        <button
          className="btn btn-outline"
          style={{ borderRadius: 999, height: 36, padding: "0 16px" }}
          onClick={async () => {
            const ok = await confirmAction({
              title: "ออกจากระบบ?",
              message: "คุณต้องการออกจากระบบบัญชีสตาฟใช่หรือไม่?",
              confirmText: "ออกจากระบบ",
              danger: true,
            })
            if (!ok) return
            await authState.logout?.()
            invalidateContentCache()
            toast.success("ออกจากระบบแล้ว")
            go("home")
          }}
        >
          <i className="ti ti-logout" style={{ marginRight: 6 }}></i>ออกจากระบบ
        </button>
      </div>

      <div className="grid3 animate-fade-in-up" style={{ animationDelay: "50ms" }}>
        <ActionCard icon="ti-file-text" title="จัดการเนื้อหา" text="เพิ่ม/แก้บทความ หนังสือ มีเดีย อุลามาอฺ และข้อมูลเว็บ" onClick={() => go("admin")} />
        <ActionCard icon="ti-package" title="Tracking" text="ตรวจสอบและจัดการข้อมูลการจัดส่ง" onClick={() => go("admin", { tab: "tracking" })} />
        <ActionCard icon="ti-users" title="สมาชิก" text="ดูแลสมาชิก สิทธิ์ผู้ใช้งาน และตรวจสอบสถิติการเรียนรู้สะสม" onClick={() => go("staff-members")} />
      </div>

      <h2 className="animate-fade-in-up" style={{ marginTop: 28, marginBottom: 12, fontSize: 16, fontWeight: 600, animationDelay: "100ms" }}>เครื่องมือของสตาฟ</h2>
      <div className="grid2 staff-tool-grid animate-fade-in-up" style={{ animationDelay: "150ms" }}>
        {STAFF_TOOLS.map(tool => (
          <button key={tool.title} className="card dashboard-card" onClick={() => tool.page && go(tool.page)} style={{
            padding: 20,
            borderRadius: 18,
            border: "0.5px solid var(--br)",
            textAlign: "left",
            cursor: tool.page ? "pointer" : "default",
            color: "var(--text)",
            fontFamily: "'Prompt',sans-serif",
          }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
              <span style={{ width: 42, height: 42, borderRadius: 12, background: "var(--teal-bg)", color: "var(--teal)", display: "grid", placeItems: "center", fontSize: 20 }}>
                <i className={`ti ${tool.icon}`} />
              </span>
              <span className="badge badge-teal">{tool.status}</span>
            </div>
            <h2 style={{ marginTop: 14, fontSize: 16, fontWeight: 600 }}>{tool.title}</h2>
            <p style={{ marginTop: 6, fontSize: 13 }}>{tool.desc}</p>
          </button>
        ))}
      </div>
    </div>
  )
}

function ActionCard({ icon, title, text, onClick, disabled }) {
  return (
    <button type="button" onClick={disabled ? undefined : onClick} disabled={disabled} className="card dashboard-card" style={{
      padding: 20,
      minHeight: 152,
      borderRadius: 18,
      border: "0.5px solid var(--br)",
      textAlign: "left",
      cursor: onClick && !disabled ? "pointer" : "default",
      opacity: disabled ? 0.65 : 1,
      color: "var(--text)",
      fontFamily: "'Prompt',sans-serif",
    }}>
      <span style={{ width: 42, height: 42, borderRadius: 12, background: "var(--teal-bg)", color: "var(--teal)", display: "grid", placeItems: "center", fontSize: 20 }}>
        <i className={`ti ${icon}`} />
      </span>
      <h2 style={{ marginTop: 14, fontSize: 16, fontWeight: 600 }}>{title}</h2>
      <p style={{ marginTop: 6, fontSize: 13 }}>{text}</p>
    </button>
  )
}

