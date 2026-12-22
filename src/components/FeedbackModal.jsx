import { useEffect, useState } from "react"
import { createPortal } from "react-dom"
import { addDoc, collection, serverTimestamp } from "firebase/firestore"
import toast from "react-hot-toast"
import { db } from "../lib/firebase.js"

const FEEDBACK_TYPES = [
  { id: "feature", label: "เสนอฟีเจอร์ใหม่", icon: "ti-bulb", color: "var(--teal)" },
  { id: "bug", label: "แจ้งบั๊ก / ปัญหา", icon: "ti-bug", color: "#e05555" },
  { id: "ux", label: "ปรับปรุงหน้าตา / UX", icon: "ti-sparkles", color: "#f59e0b" },
  { id: "other", label: "ข้อเสนอแนะอื่นๆ", icon: "ti-message-circle", color: "#6366f1" },
]

export default function FeedbackModal({ open, onClose, authState }) {
  const [type, setType] = useState("feature")
  const [title, setTitle] = useState("")
  const [message, setMessage] = useState("")
  const [contact, setContact] = useState("")
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!open) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    const onKey = (e) => {
      if (e.key === "Escape") onClose?.()
    }
    window.addEventListener("keydown", onKey)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener("keydown", onKey)
    }
  }, [open, onClose])

  if (!open) return null

  const handleSubmit = async (e) => {
    e.preventDefault()
    const cleanTitle = title.trim()
    const cleanMsg = message.trim()
    if (!cleanTitle || cleanMsg.length < 10) {
      toast.error("กรุณากรอกหัวข้อและรายละเอียดอย่างน้อย 10 ตัวอักษร")
      return
    }

    setSubmitting(true)
    try {
      const user = authState?.user
      const profile = authState?.profile
      await addDoc(collection(db, "user_feedback"), {
        type,
        title: cleanTitle.slice(0, 160),
        message: cleanMsg.slice(0, 2000),
        pagePath: String(window.location.pathname + window.location.search).slice(0, 250),
        uid: String(user?.uid || "guest").slice(0, 120),
        displayName: String(profile?.displayName || user?.displayName || contact.trim() || "ผู้ใช้งานทั่วไป").slice(0, 160),
        email: String(user?.email || contact.trim() || "").slice(0, 160),
        status: "open",
        createdAt: serverTimestamp(),
      })
      toast.success("ส่งคำเรียกร้อง/ข้อเสนอแนะเรียบร้อยแล้ว ขอบคุณที่ช่วยพัฒนา Talib Club!")
      setTitle("")
      setMessage("")
      setContact("")
      onClose?.()
    } catch (err) {
      console.error("Failed to submit feedback:", err)
      toast.error("ส่งข้อเสนอแนะไม่สำเร็จ กรุณาลองใหม่อีกครั้ง")
    } finally {
      setSubmitting(false)
    }
  }

  return createPortal(
    <div
      className="gsearch-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="ส่งคำเรียกร้องหรือแจ้งปัญหา"
      onClick={(e) => { if (e.target === e.currentTarget) onClose?.() }}
    >
      <div className="gsearch-modal" style={{ maxWidth: 540 }}>
        <div className="gsearch-handle" aria-hidden="true" />
        <div style={{ padding: "16px 20px", borderBottom: "0.5px solid var(--br2)", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
          <div>
            <div style={{ fontSize: 16, fontWeight: 700, color: "var(--text)", display: "flex", alignItems: "center", gap: 8 }}>
              <i className="ti ti-message-plus" style={{ color: "var(--teal)", fontSize: 20 }} />
              เสนอฟีเจอร์ / แจ้งปัญหาเว็บ
            </div>
            <div style={{ fontSize: 12, color: "var(--t3)", marginTop: 2 }}>
              บอกทีมงานได้เลยว่าอยากให้ Talib Club เพิ่มฟีเจอร์อะไร หรือแก้บั๊กตรงไหน
            </div>
          </div>
          <button type="button" onClick={onClose} className="scholar-drawer-close" aria-label="ปิดหน้าต่าง">
            <i className="ti ti-x" style={{ fontSize: 16 }} />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ padding: "16px 20px 20px", display: "flex", flexDirection: "column", gap: 14, overflowY: "auto" }}>
          <div>
            <div style={{ fontSize: 12, fontWeight: 600, color: "var(--t2)", marginBottom: 8 }}>หมวดหมู่</div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8 }}>
              {FEEDBACK_TYPES.map(ft => {
                const active = type === ft.id
                return (
                  <button
                    key={ft.id}
                    type="button"
                    onClick={() => setType(ft.id)}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      padding: "10px 12px",
                      borderRadius: 12,
                      border: active ? "1.5px solid var(--teal)" : "0.5px solid var(--br)",
                      background: active ? "var(--teal-bg)" : "var(--bg2)",
                      color: active ? "var(--teal)" : "var(--text)",
                      fontSize: 12.5,
                      fontWeight: active ? 600 : 400,
                      cursor: "pointer",
                      textAlign: "left",
                    }}
                  >
                    <i className={`ti ${ft.icon}`} style={{ fontSize: 16, color: active ? "var(--teal)" : ft.color }} />
                    <span>{ft.label}</span>
                  </button>
                )
              })}
            </div>
          </div>

          <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <span style={{ fontSize: 12, fontWeight: 600, color: "var(--t2)" }}>หัวข้อสั้นๆ *</span>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="เช่น อยากให้เพิ่มโหมดกลางคืนใน PDF, ปุ่มหน้านี้กดไม่ติด..."
              maxLength={160}
              required
              style={{ padding: "10px 12px", borderRadius: 10, border: "0.5px solid var(--br)", background: "var(--inp)", color: "var(--text)", fontSize: 13.5 }}
            />
          </label>

          <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <span style={{ fontSize: 12, fontWeight: 600, color: "var(--t2)" }}>รายละเอียดเพิ่มเติม *</span>
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="อธิบายสิ่งที่อยากให้ปรับปรุง หรือขั้นตอนที่เจอปัญหาอย่างละเอียด..."
              rows={4}
              maxLength={2000}
              required
              style={{ padding: "10px 12px", borderRadius: 10, border: "0.5px solid var(--br)", background: "var(--inp)", color: "var(--text)", fontSize: 13.5, lineHeight: 1.6, resize: "vertical" }}
            />
          </label>

          {!authState?.user && (
            <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: "var(--t2)" }}>ชื่อหรืออีเมลติดต่อกลับ (ไม่บังคับ)</span>
              <input
                type="text"
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                placeholder="เช่น ชื่อเล่น หรือ อีเมลของคุณ"
                maxLength={160}
                style={{ padding: "10px 12px", borderRadius: 10, border: "0.5px solid var(--br)", background: "var(--inp)", color: "var(--text)", fontSize: 13 }}
              />
            </label>
          )}

          <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 4 }}>
            <button type="button" className="btn btn-outline" onClick={onClose} style={{ padding: "9px 18px" }}>ยกเลิก</button>
            <button type="submit" disabled={submitting} className="btn btn-teal" style={{ padding: "9px 20px" }}>
              <i className="ti ti-send" /> {submitting ? "กำลังส่ง..." : "ส่งคำเรียกร้อง"}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  )
}
